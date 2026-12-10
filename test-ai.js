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
for (const lv of ['easy','medium','hard']) { const u=AriaAI.choose(Chess.START_FEN,lv,100); ok(lv+' returns a legal move at start ('+u+')', !!Chess.moveFromUCI(Chess.newGame(),u)); }
ok('medium takes a free queen', AriaAI.choose('4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1','medium')==='d1d5');
ok('medium does not hang its queen (no Qxd5? defended by e6)', AriaAI.choose('4k3/8/4p3/3p4/8/8/3Q4/4K3 w - - 0 1','medium')!=='d2d5');
ok('medium finds mate in 1', AriaAI.choose('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1','medium')==='a1a8');
ok('hard finds mate in 1', AriaAI.choose('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1','hard',300)==='a1a8');
ok('hard takes free queen', AriaAI.choose('4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1','hard',300)==='d1d5');
const t0=Date.now(); AriaAI.choose(Chess.START_FEN,'hard',1000); const dt=Date.now()-t0; ok('hard respects ~1s cap ('+dt+' ms)', dt<1400);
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
