const fs=require('fs');
const html=fs.readFileSync(__dirname+'/index.html','utf8');
const m=html.match(/<script id="engine">([\s\S]*?)<\/script>/);
const Chess=new Function('module', m[1]+'; return Chess;')(undefined);
let fail=0;
function check(name,got,exp){const ok=got===exp;if(!ok)fail++;console.log((ok?'PASS ':'FAIL ')+name+': '+got+(ok?'':' (expected '+exp+')'));}
const suites=[
 ['Start position',Chess.START_FEN,[20,400,8902,197281]],
 ['Kiwipete','r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1',[48,2039,97862]],
 ['Position 3 (ep/pins)','8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1',[14,191,2812,43238]],
 ['Position 4 (promo/castle)','r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1',[6,264,9467]],
 ['Position 5','rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8',[44,1486,62379]],
];
for(const [name,fen,exp] of suites){const st=Chess.parseFEN(fen);exp.forEach((e,i)=>{const t=Date.now();check(name+' d'+(i+1),Chess.perft(st,i+1),e);});}
// FEN round trip
check('FEN roundtrip',Chess.toFEN(Chess.parseFEN(Chess.START_FEN)),Chess.START_FEN);
// status tests
const S=(f)=>Chess.gameStatus(Chess.parseFEN(f));
check('fool mate',S('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3').status,'checkmate');
check('stalemate',S('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1').status,'stalemate');
check('K v K draw',S('8/8/4k3/8/8/3K4/8/8 w - - 0 1').reason,'insufficient');
check('K+B v K draw',S('8/8/4k3/8/8/3KB3/8/8 w - - 0 1').reason,'insufficient');
check('K+N v K draw',S('8/8/4k3/8/8/3KN3/8/8 w - - 0 1').reason,'insufficient');
check('K+R v K not draw',S('8/8/4k3/8/8/3KR3/8/8 w - - 0 1').status,'playing');
check('K+P v K not draw',S('8/8/4k3/8/8/3KP3/8/8 w - - 0 1').status,'playing');
check('K+B v K+B same colour draw',S('8/8/4kb2/8/8/3KB3/8/8 w - - 0 1').reason,'insufficient');
check('K+B v K+B opp colour not draw',S('8/8/4k1b1/8/8/3KB3/8/8 w - - 0 1').status,'playing');
check('50-move (100 plies)',S('8/8/4k3/8/8/3KR3/8/8 w - - 100 80').reason,'fifty');
check('49 moves not yet',S('8/8/4k3/8/8/3KR3/8/8 w - - 98 80').status,'playing');
// castling rules
const mv=(f)=>Chess.legalMoves(Chess.parseFEN(f)).filter(m=>m.flag.startsWith('castle')).map(m=>Chess.moveToUCI(m)).sort().join(',');
check('castle both',mv('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'),'e1c1,e1g1');
check('no castle in check',mv('r3k2r/8/8/8/8/8/4r3/R3K2R w KQkq - 0 1'),'');
check('no castle through attack (f1)',mv('r3k2r/8/8/8/8/8/5r2/R3K2R w KQkq - 0 1'),'e1c1');
check('no castle into attack (g1)',mv('r3k2r/8/8/8/8/8/6r1/R3K2R w KQkq - 0 1'),'e1c1');
check('queenside ok when b1 attacked',mv('r3k2r/8/8/8/8/8/1r6/R3K2R w KQkq - 0 1'),'e1c1,e1g1');
check('no castle rights',mv('r3k2r/8/8/8/8/8/8/R3K2R w - - 0 1'),'');
check('no castle blocked',mv('r3k2r/8/8/8/8/8/8/R2QK2R w KQkq - 0 1'),'e1g1');
// en passant only immediately after double step
let st=Chess.newGame();
const play=(u)=>{const m=Chess.moveFromUCI(st,u);if(!m)throw new Error('illegal '+u);st=Chess.makeMove(st,m);};
['e2e4','a7a6','e4e5','d7d5'].forEach(play);
check('ep available right after double',Chess.legalMoves(st).some(m=>m.flag==='ep'&&Chess.moveToUCI(m)==='e5d6'),true);
['h2h3','h7h6'].forEach(play);
check('ep gone after a delay',Chess.legalMoves(st).some(m=>m.flag==='ep'),false);
// promotion
const pm=Chess.legalMoves(Chess.parseFEN('8/P6k/8/8/8/8/8/K7 w - - 0 1')).filter(m=>m.from===8).map(m=>Chess.moveToUCI(m)).sort().join(',');
check('promotion 4 choices',pm,'a7a8b,a7a8n,a7a8q,a7a8r');
// purity
const s0=Chess.newGame();const f0=Chess.toFEN(s0);Chess.makeMove(s0,Chess.legalMoves(s0)[0]);check('makeMove is pure',Chess.toFEN(s0),f0);
console.log(fail?('\n'+fail+' FAILED'):'\nALL PASSED');process.exit(fail?1:0);
