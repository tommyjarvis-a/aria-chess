// Hard vs Easy: Hard should win >= 8 of 10 games (alternating colours, move cap).
const fs=require('fs'), path=require('path');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const close='<'+'/script>';
const grab=(id)=>{const a='<script id="'+id+'">';const i=html.indexOf(a)+a.length;return html.slice(i,html.indexOf(close,i));};
const { Chess, AriaAI } = new Function('module', grab('engine')+'\n'+grab('ai')+'\n;return {Chess,AriaAI};')(undefined);
const MS=Number(process.env.HARD_MS||150), CAP=240, GAMES=10;
let hardWins=0, easyWins=0, draws=0, fails=0;
const ok=(n,c)=>{console.log((c?'PASS ':'FAIL ')+n);if(!c)fails++;};
// quick sanity: each level returns a legal move from the start position, and Hard finds mate in 1 and wins free material
for (const lv of ['beginner','easy','medium','hard']) { const u=AriaAI.choose(Chess.START_FEN,lv,100); ok(lv+' returns a legal move at start ('+u+')', !!Chess.moveFromUCI(Chess.newGame(),u)); }
ok('medium takes a free queen', AriaAI.choose('4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1','medium')==='d1d5');
ok('medium does not hang its queen (no Qxd5? defended by e6)', AriaAI.choose('4k3/8/4p3/3p4/8/8/3Q4/4K3 w - - 0 1','medium')!=='d2d5');
ok('medium finds mate in 1', AriaAI.choose('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1','medium')==='a1a8');
ok('hard finds mate in 1', AriaAI.choose('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1','hard',300)==='a1a8');
ok('hard takes free queen', AriaAI.choose('4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1','hard',300)==='d1d5');
const t0=Date.now(); AriaAI.choose(Chess.START_FEN,'hard',1000); const dt=Date.now()-t0; ok('hard respects ~1s cap ('+dt+' ms)', dt<1400);
// ---- Beginner: gentle bot for a child who is just learning ----
const seeded=(seed)=>{let a=seed>>>0;return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};};
{ const MATE1='6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 ', ONLY='k7/q3Q3/K7/8/1r6/2b5/8/8 w - - 0 ';
  const play=(fen,n)=>{const c={};for(let i=0;i<n;i++){const u=AriaAI.choose(fen,'beginner');c[u]=(c[u]||0)+1;}return c;};
  ok('beginner: mate in 1 exists in the test position (a1a8) and other moves too',Chess.legalMoves(Chess.parseFEN(MATE1+'5')).length>5);
  ok('beginner NEVER plays mate in 1 before move 20 when other moves exist (move 5, 19: 600 trials each)',!play(MATE1+'5',600)['a1a8']&&!play(MATE1+'19',600)['a1a8']);
  const late=play(MATE1+'20',800)['a1a8']||0; ok('beginner may play mate in 1 from move 20 on (it is not scared of it: '+late+' of 800)',late>0);
  const only=play(ONLY+'5',100); ok('beginner plays the mating move when it is the only legal move (move 5, 100 of 100)',only['e7a7']===100);
  const HANG='rnb1kbnr/pppp1ppp/8/3q4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 3', T=4000; const cap=play(HANG,T)['e4d5']||0, rate=cap/T;
  console.log('beginner capture rate on a hanging queen: '+(rate*100).toFixed(1)+'% ('+cap+' of '+T+')');
  ok('beginner takes a hanging piece about 30% of the time (26-34%)',rate>0.26&&rate<0.34);
  const SAFE='rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 3', sc=play(SAFE,2000); ok('beginner plays only legal moves and a wide variety of them in a quiet position ('+Object.keys(sc).length+' different moves in 2000 tries)',Object.keys(sc).length>=12&&Object.keys(sc).every(u=>!!Chess.moveFromUCI(Chess.parseFEN(SAFE),u)));
  // Beginner vs Easy: Easy should win nearly always (checkmate, or at game end / move cap the side with more material)
  const MV={p:1,n:3,b:3,r:5,q:9}, matDiff=(st,begWhite)=>{let d=0;for(const p of st.board){if(!p||p.toLowerCase()==='k')continue;d+=(p===p.toUpperCase()?1:-1)*MV[p.toLowerCase()];}return d*(begWhite?1:-1);};
  let mateBefore20=0, begMateCount=0;
  const bgame=(begWhite,capPlies)=>{ let st=Chess.newGame();
    for(let ply=0;ply<capPlies;ply++){ const s=Chess.gameStatus(st);
      if(s.status==='checkmate') return {r:(s.winner==='w')===begWhite?'beginner':'easy',how:'mate'};
      if(s.status!=='playing'){const d=matDiff(st,begWhite);return {r:d<0?'easy':d>0?'beginner':'draw',how:s.status};}
      const begTurn=(st.turn==='w')===begWhite, u=AriaAI.choose(Chess.toFEN(st),begTurn?'beginner':'easy',100), mv=Chess.moveFromUCI(st,u), ns=Chess.makeMove(st,mv);
      if(begTurn&&Chess.gameStatus(ns).status==='checkmate'){begMateCount++;if(st.fullmove<20)mateBefore20++;}
      st=ns; }
    const d=matDiff(st,begWhite); return {r:d<0?'easy':d>0?'beginner':'draw',how:'material '+d}; };
  const realRandom=Math.random; Math.random=seeded(20261210);
  const tally={beginner:0,easy:0,draw:0}, mates={easy:0,beginner:0}; const lines=[];
  for(let g=0;g<10;g++){const x=bgame(g%2===0,160); tally[x.r]++; if(x.how==='mate')mates[x.r]++; lines.push('game '+(g+1)+' (beginner '+(g%2===0?'white':'black')+'): '+x.r+' ('+x.how+')');}
  console.log(lines.join('\n')); console.log('Beginner vs Easy (10 games, seeded): Easy wins '+tally.easy+', Beginner wins '+tally.beginner+', draws '+tally.draw+'  [checkmates: Easy '+mates.easy+', Beginner '+mates.beginner+'; the rest on material at the game end / move 80]');
  ok('Beginner loses to Easy in at least 8 of 10 games and wins at most 1',tally.easy>=8&&tally.beginner<=1);
  const big={beginner:0,easy:0,draw:0}; for(let g=0;g<200;g++) big[bgame(g%2===0,160).r]++;
  console.log('Beginner vs Easy (200 games, seeded): Easy '+big.easy+' ('+(big.easy/2).toFixed(0)+'%), Beginner '+big.beginner+', draws '+big.draw);
  ok('over 200 games Easy beats Beginner at least 80% of the time',big.easy>=160);
  ok('in all those games Beginner never delivered checkmate before move 20 ('+begMateCount+' mates in total, all later)',mateBefore20===0);
  Math.random=realRandom; }
function game(hardIsWhite){
  let st=Chess.newGame();
  for(let ply=0;ply<CAP;ply++){
    const s=Chess.gameStatus(st);
    if(s.status==='checkmate') return s.winner===(hardIsWhite?'w':'b')?'hard':'easy';
    if(s.status!=='playing') return 'draw';
    const hardTurn=(st.turn==='w')===hardIsWhite;
    const u=AriaAI.choose(Chess.toFEN(st),hardTurn?'hard':'easy',MS);
    st=Chess.makeMove(st,Chess.moveFromUCI(st,u));
  }
  return 'draw';
}
for(let g=0;g<GAMES;g++){const res=game(g%2===0); if(res==='hard')hardWins++; else if(res==='easy')easyWins++; else draws++; console.log('game '+(g+1)+' (hard '+(g%2===0?'white':'black')+'): '+res);}
console.log('Hard wins '+hardWins+', Easy wins '+easyWins+', draws/cap '+draws+' (hard think time '+MS+' ms, cap '+CAP+' plies)');
ok('Hard beats Easy in at least 8 of 10',hardWins>=8);
console.log(fails?fails+' FAILED':'ALL PASSED'); process.exit(fails?1:0);
