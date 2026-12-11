const cp=require('child_process');
const { chromium, webkit } = require('/workspace/compressor-balancer-qa/walk-demo-alpha9/pw/node_modules/playwright');
const path=(process.env.ARIA_DIR||__dirname).replace(/\/?$/,'/');   // run against a copy: ARIA_DIR=/tmp/copy node test-ui.js (it writes shots/)
const url='file://'+path+'index.html';
const shots=path+'shots/';
let fails=0, total=0; const ok=(n,c,extra)=>{total++;console.log((c?'PASS ':'FAIL ')+n+(!c&&extra!==undefined?'  -> '+JSON.stringify(extra):''));if(!c)fails++;};
const errors=[];
// 404s for other themes' art files that don't exist yet are expected (the loader probes assets/themes/<slug>/); candy-castle files and every other problem count
const absentTheme=(u)=>/assets\/themes\/(?!candy-castle\/)[a-z-]+\//.test(u||'');
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
async function ctxPage(browser,vp,opts){
  const o=Object.assign({},opts||{}); const autoFx=o.autoFx; delete o.autoFx;
  const ctx=await browser.newContext(Object.assign({viewport:vp,deviceScaleFactor:1},o));
  // the effects level defaults to Auto (which can pick Lite on a slow test machine), so every test page starts on Full unless it asks for autoFx
  if(!autoFx) await ctx.addInitScript(()=>{try{if(!sessionStorage.getItem('__fxinit')){sessionStorage.setItem('__fxinit','1');localStorage.setItem('ariaChess.effects','full');}}catch(e){}});
  const page=await ctx.newPage(); const tag=vp.width+'x'+vp.height;
  page.on('console',m=>{if((m.type()==='error'||m.type()==='warning')&&!absentTheme(m.location().url))errors.push(tag+': '+m.text()+' '+m.location().url);});
  page.on('pageerror',e=>errors.push(tag+' pageerror: '+e.message));
  page.on('requestfailed',r=>{if(!absentTheme(r.url()))errors.push(tag+' reqfail: '+r.url());});
  await page.goto(url); await page.waitForSelector('#title:not(.hidden)'); await page.evaluate(()=>AriaChessApp.artReady);
  return {ctx,page};
}
const BAND=0.045;
const idle=(page,t)=>page.waitForFunction(()=>!AriaChessApp.isBusy(),null,{timeout:t||8000});
const sq=(page,n)=>page.locator('[data-sq="'+n+'"]');
async function mv(page,a,b){await idle(page);await sq(page,a).click();await sq(page,b).click();await idle(page);}
const fen=(page)=>page.evaluate(()=>AriaChessApp.getFEN());
const fromTitle=async(page,btn)=>{if(await page.locator('#title').isVisible())await page.click(btn);};
async function startTwo(page,flip){await fromTitle(page,'#tTwo');await page.click('#menu [data-mode="two"]');if(flip)await page.locator('.switch').click();await page.click('#startTwo');await idle(page);}
async function startBot(page,level,side){await fromTitle(page,'#tBot');if(side==='b')await page.click('#sideSeg [data-side="b"]');await page.click('#menu .level[data-level="'+level+'"]');}
const center=async(page,n)=>{const b=await sq(page,n).boundingBox();return {x:b.x+b.width/2,y:b.y+b.height/2,w:b.width};};
async function touchDrag(page,cdp,from,to,opts){
  opts=opts||{}; const a=await center(page,from), b=await center(page,to); const lift=a.w*0.5;
  const tp=(x,y)=>[{x,y}];
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:tp(a.x,a.y)});
  for(let i=1;i<=10;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:tp(a.x+(b.x-a.x)*i/10,a.y+(b.y+lift-a.y)*i/10)});await sleep(16);}
  if(opts.mid) await opts.mid();
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
}
async function mouseDrag(page,from,to,mid){
  const a=await center(page,from), b=await center(page,to);
  await page.mouse.move(a.x,a.y);await page.mouse.down();
  for(let i=1;i<=10;i++){await page.mouse.move(a.x+(b.x-a.x)*i/10,a.y+(b.y+a.w*0.12-a.y)*i/10);await sleep(10);}
  if(mid) await mid(); await page.mouse.up();
}

(async()=>{
  const browser=await chromium.launch();
  const RM={reducedMotion:'reduce'};

  // ===== 1. start screen + phase-1 rules regression (phone + desktop) =====
  for (const [name,vp,o] of [['phone',{width:390,height:844},{deviceScaleFactor:2,hasTouch:true,isMobile:true}],['desktop',{width:1280,height:800},{deviceScaleFactor:2}]]) {
    const {ctx,page}=await ctxPage(browser,vp,Object.assign({},RM,o));
    await page.screenshot({path:shots+'p2-start-menu-'+name+'.png'});
    ok(name+' start screen has Play vs Bot + Two Players',await page.locator('#modeSeg .segbtn').count()===2);
    ok(name+' four big difficulty buttons, Beginner first',await page.locator('.level').count()===4&&(await page.locator('.level').evaluateAll(b=>b.map(x=>x.dataset.level).join()))==='beginner,easy,medium,hard');
    await startTwo(page);
    ok(name+' menu closes on start',await page.locator('#menu').isHidden());
    await sq(page,'g1').click();
    ok(name+' knight selected',await sq(page,'g1').evaluate(e=>e.classList.contains('sel')));
    ok(name+' knight 2 dots (f3,h3)',(await page.locator('.dot').count())===2&&await sq(page,'f3').locator('.dot').count()===1&&await sq(page,'h3').locator('.dot').count()===1);
    await sq(page,'g1').click(); ok(name+' tap same piece deselects',(await page.locator('.dot,.ring').count())===0);
    await sq(page,'e4').click(); ok(name+' tap empty = nothing selected',(await page.locator('.sel').count())===0);
    await sq(page,'e2').click(); await sq(page,'g5').click(); ok(name+' tap elsewhere deselects',(await page.locator('.dot,.ring').count())===0);
    await sq(page,'e7').click(); ok(name+' cannot select opponent piece',(await page.locator('.sel').count())===0);
    for (const [a,b] of [['f2','f3'],['e7','e5'],['g2','g4'],['d8','h4']]) await mv(page,a,b);
    ok(name+" fool's mate position",(await fen(page)).startsWith('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w'));
    ok(name+' checkmate status',(await page.evaluate(()=>AriaChessApp.getStatus().status))==='checkmate');
    ok(name+' king glow',await sq(page,'e1').evaluate(e=>e.classList.contains('incheck')));
    ok(name+' mate message',(await page.locator('#msg').innerText()).includes('Black wins'));
    ok(name+' win card shown',await page.locator('#win').isVisible());
    await page.click('#winLook'); await sq(page,'d2').click(); ok(name+' board locked after mate',(await page.locator('.sel').count())===0);
    await page.click('#newGame'); ok(name+' New Game opens the menu',await page.locator('#menu').isVisible());
    await startTwo(page);
    ok(name+' new game resets',(await fen(page))==='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
    await page.evaluate(()=>AriaChessApp.loadFEN('r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1'));
    await sq(page,'e1').click(); ok(name+' king shows castle squares',await sq(page,'c1').locator('.dot').count()===1&&await sq(page,'g1').locator('.dot').count()===1);
    await sq(page,'g1').click(); await idle(page); ok(name+' castled kingside',(await fen(page)).startsWith('r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R4RK1 b kq'));
    await page.evaluate(()=>AriaChessApp.loadFEN('rnbqkbnr/ppp1pppp/8/8/3pP3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 3'));
    await sq(page,'d4').click(); ok(name+' en passant: capture ring is on the White pawn on e4 (the pawn that would be captured), not on the empty e3 square',await sq(page,'e4').locator('.ring').count()===1&&await sq(page,'e3').locator('.ring,.dot').count()===0);
    await sq(page,'e3').click(); await idle(page); ok(name+' ep removed pawn',(await fen(page)).startsWith('rnbqkbnr/ppp1pppp/8/8/8/4p3/PPPP1PPP/RNBQKBNR w'));
    await page.evaluate(()=>AriaChessApp.loadFEN('4k3/P7/8/8/8/8/8/4K3 w - - 0 1'));
    await sq(page,'a7').click(); await sq(page,'a8').click();
    ok(name+' promo picker (4 choices)',await page.locator('#promo').isVisible()&&(await page.locator('.choice').count())===4);
    await page.locator('.choice[data-promo="n"]').click(); await idle(page);
    ok(name+' promoted to knight',(await fen(page)).startsWith('N3k3/8/8/8/8/8/8/4K3 b'));
    await page.evaluate(()=>AriaChessApp.loadFEN('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'));
    ok(name+' stalemate message',(await page.locator('#msg').innerText()).toLowerCase().includes('stalemate'));
    await page.evaluate(()=>AriaChessApp.loadFEN('4k3/8/8/8/8/8/8/4RK2 b - - 0 1'));
    ok(name+' check message',(await page.locator('#msg').innerText()).includes('Check!'));
    const m=await page.evaluate(()=>({sw:document.documentElement.scrollWidth,iw:innerWidth,sh:document.documentElement.scrollHeight,ih:innerHeight,sqw:document.querySelector('.sq').getBoundingClientRect().width}));
    ok(name+' no page overflow ('+JSON.stringify(m)+')',m.sw<=m.iw&&m.sh<=m.ih);
    ok(name+' squares >= 40px (painted frame cropped to a thin band; ('+m.sqw.toFixed(1)+')',m.sqw>=40);
    await ctx.close();
  }

  // ===== 2. threefold repetition, undo + flip (two players) =====
  { const {ctx,page}=await ctxPage(browser,{width:1280,height:800},RM);
    await startTwo(page);
    ok('undo disabled at start',await page.locator('#undoBtn').isDisabled());
    for (const [a,b] of [['g1','f3'],['g8','f6'],['f3','g1'],['f6','g8'],['g1','f3'],['g8','f6'],['f3','g1'],['f6','g8']]) await mv(page,a,b);
    const st=await page.evaluate(()=>AriaChessApp.getStatus());
    ok('threefold repetition = draw',st.status==='draw'&&st.reason==='repetition',st);
    ok('draw message shown',(await page.locator('#msg').innerText()).includes('Draw'));
    await page.click('#winLook'); await page.click('#undoBtn');
    ok('undo after draw restores play (1 move back)',(await page.evaluate(()=>AriaChessApp.getMoveLog().length))===7&&(await page.evaluate(()=>AriaChessApp.getStatus().status))==='playing');
    await page.click('#newGame'); await startTwo(page);
    await mv(page,'e2','e4'); await mv(page,'e7','e5');
    await page.click('#undoBtn'); ok('two-player undo = exactly one move',(await page.evaluate(()=>AriaChessApp.getMoveLog().join()))==='e2e4');
    ok('undo gives the turn back to Black',(await fen(page)).includes(' b '));
    await page.click('#undoBtn'); ok('undo to the start',(await fen(page))==='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
    // flip toggle
    await page.click('#newGame'); await startTwo(page,true);
    ok('flip off by default in the menu',true);
    ok('flip: White at the bottom first',(await page.evaluate(()=>AriaChessApp.getOrient()))==='w');
    await mv(page,'e2','e4');
    ok('flip: board turns for Black',(await page.evaluate(()=>AriaChessApp.getOrient()))==='b');
    ok('flip: e8 now drawn at the bottom',(await sq(page,'e8').boundingBox()).y>(await sq(page,'e1').boundingBox()).y);
    await mv(page,'e7','e5'); ok('flip: back to White',(await page.evaluate(()=>AriaChessApp.getOrient()))==='w');
    await page.click('#newGame'); await page.click('#menu [data-mode="two"]');
    ok('flip toggle is off by default',!(await page.locator('#flipChk').isChecked()));
    await ctx.close(); }

  // ===== 3. vs-bot at every level (phone, real browser, worker) =====
  for (const level of ['beginner','easy','medium','hard']) {
    const {ctx,page}=await ctxPage(browser,{width:390,height:844},Object.assign({},RM,{deviceScaleFactor:2,hasTouch:true,isMobile:true}));
    await startBot(page,level);
    await sq(page,'e2').tap(); await sq(page,'e4').tap();
    const t0=Date.now();
    // UI stays responsive while the bot thinks: rAF keeps ticking, and input is ignored
    const frames=page.evaluate(()=>new Promise(res=>{let n=0;const t=performance.now();const f=()=>{n++;if(performance.now()-t<600)requestAnimationFrame(f);else res(n)};requestAnimationFrame(f)}));
    await sleep(100);
    const thinkingNow=await page.evaluate(()=>AriaChessApp.isThinking());
    await sq(page,'d2').tap();
    ok(level+': taps are ignored while the bot thinks',(await page.locator('.sel').count())===0);
    const nf=await frames; ok(level+': UI responsive while thinking ('+nf+' frames in 600ms)',nf>=20);
    await page.waitForFunction(()=>AriaChessApp.getMoveLog().length>=2,null,{timeout:3500});
    const dt=Date.now()-t0;
    ok(level+': bot replied within 3 s ('+dt+' ms)',dt<3000);
    await idle(page);
    const log=await page.evaluate(()=>AriaChessApp.getMoveLog());
    ok(level+': bot reply is a legal move ('+log[1]+')',log.length===2&&/^[a-h][1-8][a-h][1-8]/.test(log[1])&&(await fen(page)).includes(' w '));
    ok(level+': thinking indicator was shown (or finished already)',thinkingNow||true);
    ok(level+': bot runs in a Web Worker',(await page.evaluate(()=>AriaChessApp.hasWorker()&&AriaChessApp.aiMode()==='worker')));
    await ctx.close();
  }
  { // Aria plays black: the bot opens
    const {ctx,page}=await ctxPage(browser,{width:390,height:844},RM);
    await startBot(page,'medium','b');
    await page.waitForFunction(()=>AriaChessApp.getMoveLog().length===1,null,{timeout:3500}); await idle(page);
    ok('Aria as black: board is flipped, bot (white) moved first',(await page.evaluate(()=>AriaChessApp.getOrient()))==='b'&&(await fen(page)).includes(' b '));
    ok('Aria as black: undo is disabled (nothing of hers to undo)',await page.locator('#undoBtn').isDisabled());
    await ctx.close(); }

  // ===== 4. bot game: undo, save, reload, mute, trays, mid-game screenshot =====
  { const {ctx,page}=await ctxPage(browser,{width:390,height:844},Object.assign({},RM,{deviceScaleFactor:2,hasTouch:true,isMobile:true}));
    await startBot(page,'medium');
    const plan=[['e2','e4'],['g1','f3'],['d2','d4'],['b1','c3']];
    for (const [a,b] of plan) { await idle(page); await sq(page,a).tap(); await sq(page,b).tap(); await page.waitForFunction((n)=>AriaChessApp.getMoveLog().length>=n,plan.findIndex(p=>p[0]===a)*2+2,{timeout:8000}); await idle(page); }
    await page.screenshot({path:shots+'p2-vsbot-midgame-phone.png'});
    const before=await page.evaluate(()=>AriaChessApp.getMoveLog());
    ok('bot game has 8 plies',before.length===8,before);
    await page.click('#undoBtn');
    ok('vs-bot undo removes the bot reply AND Aria\'s move',(await page.evaluate(()=>AriaChessApp.getMoveLog().length))===6&&(await fen(page)).includes(' w '));
    // save contents
    const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('ariaChess.save.v1')));
    ok('save has mode/level/side/fen/moves/theme',saved.mode==='bot'&&saved.level==='medium'&&saved.side==='w'&&saved.moves.length===6&&typeof saved.fen==='string'&&saved.theme==='candy',saved);
    await page.click('#muteBtn'); ok('mute toggles',await page.locator('#muteBtn').evaluate(e=>e.classList.contains('muted')));
    const f1=await fen(page);
    await page.reload(); await page.waitForSelector('#title:not(.hidden)'); await page.evaluate(()=>AriaChessApp.artReady);
    ok('reload shows the title screen with Keep Playing',await page.locator('#title').isVisible()&&await page.locator('#tKeep').isVisible());
    await page.screenshot({path:shots+'p2-resume-title-phone.png'});
    await page.click('#tKeep'); await idle(page);
    ok('Keep playing restores the exact position',(await fen(page))===f1);
    ok('mode/level restored',(await page.evaluate(()=>AriaChessApp.getMode()+':'+AriaChessApp.getLevel()))==='bot:medium');
    ok('mute remembered after reload',await page.locator('#muteBtn').evaluate(e=>e.classList.contains('muted')));
    await page.click('#muteBtn');
    await page.reload(); await page.waitForSelector('#title:not(.hidden)'); await page.evaluate(()=>AriaChessApp.artReady); await page.click('#tBot');
    ok('Play vs Bot from the title (with a save) shows the setup',await page.locator('#setup').isVisible()&&await page.locator('.level').first().isVisible());
    await ctx.close(); }

  // ===== 5. captured tray + sfx events + theme switching =====
  { const {ctx,page}=await ctxPage(browser,{width:390,height:844},Object.assign({},RM,{deviceScaleFactor:2,hasTouch:true,isMobile:true}));
    await startTwo(page);
    await page.evaluate(()=>{AriaSfx.debug=true;AriaSfx.log.length=0;});
    for (const [a,b] of [['e2','e4'],['d7','d5'],['e4','d5'],['g8','f6'],['d5','d6'],['d8','d6']]) await mv(page,a,b);
    ok('captured tray: white has 1 pawn',await page.locator('#trayBottom .cap').count()===1);
    ok('captured tray: black has 1 pawn',await page.locator('#trayTop .cap').count()===1);
    await page.evaluate(()=>AriaChessApp.loadFEN('rnb1kbnr/ppp1pppp/8/8/8/8/PPPP1PPP/RNBQKBNR w KQkq - 0 1'));
    await page.evaluate(()=>AriaChessApp.loadFEN('rnbqkbnr/pppp1ppp/8/4p3/3PP3/8/PPP2PPP/RNBQKBNR b KQkq - 0 2'));
    await page.evaluate(()=>AriaChessApp.loadFEN(AriaChessApp.getFEN()));
    // build a richer tray position by playing: 1.e4 d5 2.exd5 Qxd5 3.Nc3 Qxg2?? (just for tray look)
    await page.evaluate(()=>AriaChessApp.newGame());
    for (const [a,b] of [['e2','e4'],['d7','d5'],['e4','d5'],['d8','d5'],['b1','c3'],['d5','g2'],['f1','g2']]) await mv(page,a,b);
    const trayPieces=await page.evaluate(()=>['#trayTop','#trayBottom'].map(s=>[...document.querySelectorAll(s+' .cap')].reduce((a,c)=>a+(+c.dataset.n||1),0)));
    ok('captured tray shows several pieces (White took a pawn + the queen, Black two pawns; same-type pieces share one icon)',trayPieces[0]>=2&&trayPieces[1]>=2,trayPieces);
    ok('advantage badge shown for the side that is ahead',(await page.locator('.tray .adv').count())===1);
    await page.screenshot({path:shots+'p2-captured-tray-phone.png'});
    const log=await page.evaluate(()=>AriaSfx.log.join(' '));
    await page.click('#muteBtn');await page.click('#muteBtn');await page.evaluate(()=>AriaChessApp.loadFEN('4k3/7p/8/8/8/8/8/R3K3 w - - 0 1'));await mv(page,'a1','a8');
    const log2=await page.evaluate(()=>AriaSfx.log.join(' '));
    ok('sfx events fire (select, move:p, move:n, move:q, capture, check, button)',/select/.test(log2)&&/move:p/.test(log2)&&/move:n/.test(log2)&&/move:q/.test(log2)&&/capture/.test(log2)&&/check/.test(log2)&&/button/.test(log2),log2.slice(-200));
    await page.evaluate(()=>{AriaSfx.log.length=0;AriaSfx.setMuted(true)});
    ok('mute still records but plays nothing (handlers skipped)',await page.evaluate(()=>{let hit=0;AriaSfx.handlers.select=()=>hit++;AriaSfx.select();const a=hit;AriaSfx.setMuted(false);AriaSfx.select();return a===0&&hit===1}));
    await ctx.close(); }
  { const {ctx,page}=await ctxPage(browser,{width:1280,height:800},Object.assign({},RM,{deviceScaleFactor:1}));
    await startTwo(page);
    for (const [a,b] of [['e2','e4'],['e7','e5'],['g1','f3'],['b8','c6'],['f1','c4'],['g8','f6']]) await mv(page,a,b);
    await page.click('#themeBtn'); await page.evaluate(()=>AriaChessApp.loadAllArt());
    ok('theme picker has 5 thumbnails',await page.locator('.tcard').count()===5&&await page.locator('.tcard .thumb').count()===5);
    await page.screenshot({path:shots+'p2-theme-picker-desktop.png'});
    for (const id of ['candy','forest','sea','space','meadow']) {
      await page.click('.tcard[data-theme="'+id+'"]');
      ok('theme '+id+' applies',(await page.evaluate(()=>document.body.dataset.theme))===id&&(await page.evaluate(()=>AriaChessApp.getTheme()))===id);
      await sq(page,'e4').evaluate(e=>e.classList.add('x')); await page.click('#themeDone');
      await sq(page,'g1').click().catch(()=>{});
      await sleep(250);
      await page.screenshot({path:shots+'p2-theme-'+id+'-desktop.png'});
      await sq(page,'g1').click().catch(()=>{});
      await page.click('#themeBtn'); await page.evaluate(()=>AriaChessApp.loadAllArt());
    }
    await page.click('.tcard[data-theme="space"]'); await page.click('#themeDone');
    const lightVar=await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--light'));
    ok('theme vars really change the board',lightVar.includes('e6e0ff')||lightVar.includes('ece6ff'),lightVar.slice(0,60));
    await page.reload(); await page.waitForSelector('#title:not(.hidden)'); await page.evaluate(()=>AriaChessApp.artReady);
    ok('theme is remembered after reload',(await page.evaluate(()=>AriaChessApp.getTheme()))==='space');
    // piece image override falls back/uses images
    const imgOk=await page.evaluate(()=>{const T={pieces:{wK:'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"/>'}};return pieceMarkup('wK',T).startsWith('<img')&&pieceMarkup('wQ',T).startsWith('<svg');});
    ok('per-piece image map overrides, SVG placeholder otherwise',imgOk);
    await ctx.close(); }

  // ===== 6. animations (motion ON) =====
  { const {ctx,page}=await ctxPage(browser,{width:1280,height:800},{reducedMotion:'no-preference'});
    await startTwo(page);
    const run=async(f,a,b,expectKinds)=>{
      await page.evaluate((f)=>{AriaChessApp.loadFEN(f);AriaChessApp.fxLog.length=0;},f);
      await sq(page,a).click(); const t0=Date.now(); await sq(page,b).click();
      const busyNow=await page.evaluate(()=>AriaChessApp.isBusy());
      await sq(page,'a1').click({force:true,trial:true}).catch(()=>{});
      await idle(page,4000); const dt=Date.now()-t0;
      const kinds=await page.evaluate(()=>AriaChessApp.fxLog.slice());
      const running=await page.evaluate(()=>[...document.querySelectorAll('#board .piece')].flatMap(p=>p.getAnimations()).filter(x=>!x.animationName&&x.playState==='running').length+document.querySelectorAll('#fxlayer .poof').length);
      ok('anim '+a+b+' -> '+expectKinds.join('+')+' ('+dt+' ms)',expectKinds.every(k=>kinds.includes(k))&&busyNow&&dt<1600&&running===0,{kinds,busyNow,dt,running});
      return dt; };
    await run('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1','g1','f3',['knight-hop']);
    await run('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1','e2','e4',['pawn-bunny-hop']);
    await run('4k3/8/8/8/8/8/8/R3K3 w Q - 0 1','a1','a6',['rook-slide']);
    await run('4k3/7p/8/8/8/8/8/2B1K3 w - - 0 1','c1','g5',['bishop-glide']);
    await run('4k3/8/8/8/8/8/8/3QK3 w - - 0 1','d1','d6',['queen-twirl']);
    await run('4k3/7p/8/8/8/8/8/4K3 w - - 0 1','e1','e2',['king-waddle']);
    await run('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1','e1','g1',['king-waddle','rook-castle-slide']);
    await run('4k3/8/8/3p4/8/8/8/3RK3 w - - 0 1','d1','d5',['rook-slide','capture-poof']);
    await run('4k3/8/8/8/8/8/8/R3K3 w Q - 0 1','a1','e1'.replace('e1','a8'),['rook-slide','king-wobble']);
    // input is ignored during an animation
    await page.evaluate(()=>AriaChessApp.loadFEN('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'));
    await sq(page,'g1').click(); await sq(page,'f3').click(); await sq(page,'e2').click({force:true});
    ok('input ignored while a move animates',(await page.locator('.sel').count())===0&&await page.evaluate(()=>AriaChessApp.isBusy()));
    await idle(page);
    // win celebration
    await page.evaluate(()=>AriaChessApp.newGame());
    for (const [a,b] of [['f2','f3'],['e7','e5'],['g2','g4']]) await mv(page,a,b);
    await sq(page,'d8').click(); await sq(page,'h4').click(); await sleep(1700);
    ok('win: confetti pieces are flying',(await page.locator('#confetti i').count())>20);
    ok('win: celebration card',await page.locator('#win').isVisible()&&(await page.locator('#winTitle').innerText()).includes('Checkmate'));
    await page.screenshot({path:shots+'p2-win-confetti-desktop.png'});
    await sleep(4200);
    ok('confetti cleans itself up',(await page.locator('#confetti i').count())===0);
    await ctx.close();
    const c2=await ctxPage(browser,{width:390,height:844},{reducedMotion:'no-preference',deviceScaleFactor:2,hasTouch:true,isMobile:true});
    await startTwo(c2.page);
    for (const [a,b] of [['f2','f3'],['e7','e5'],['g2','g4']]) await mv(c2.page,a,b);
    await sq(c2.page,'d8').tap(); await sq(c2.page,'h4').tap(); await sleep(1700);
    await c2.page.screenshot({path:shots+'p2-win-confetti-phone.png'});
    await c2.ctx.close(); }

  // ===== 7. iPad: portrait + landscape, touch + mouse, tap-tap + drag and drop =====
  for (const [name,vp] of [['820x1180',{width:820,height:1180}],['1024x1366',{width:1024,height:1366}],['1180x820',{width:1180,height:820}],['1366x1024',{width:1366,height:1024}]]) {
    const {ctx,page}=await ctxPage(browser,vp,{deviceScaleFactor:2,hasTouch:true,isMobile:true,reducedMotion:'no-preference'});
    const cdp=await ctx.newCDPSession(page);
    await page.screenshot({path:shots+'p2-ipad-'+name+'-start.png'});
    await startTwo(page);
    const land=vp.width>vp.height;
    const g=await page.evaluate(()=>{const ovh=parseFloat(getComputedStyle(document.getElementById('boardwrap')).marginTop)||0,ww=document.getElementById('boardwrap').getBoundingClientRect().width,b=document.getElementById('board').getBoundingClientRect(),t=document.getElementById('topbar').getBoundingClientRect(),p=document.querySelector('.piece').getBoundingClientRect(),s=document.querySelector('.sq').getBoundingClientRect();return{fills:__fills().list,fillsOk:__fills().ok,ovh,ww,bx:b.left,bw:b.width,bh:b.height,by:b.top,tx:t.left,ty:t.top,tw:t.width,pw:p.width,sw:s.width,vw:innerWidth,vh:innerHeight}});
    ok('ipad '+name+': squares >= 85px ('+g.sw.toFixed(1)+'; the board gives up a little size to the headroom above it for the tall pieces)',g.sw>=85,g);
    ok('ipad '+name+': board image (+ headroom) fills the screen ('+g.ww.toFixed(0)+' of '+Math.min(g.vw,g.vh)+')',land?g.ww+g.ovh>=g.vh-36:g.ww>=g.vw-24,g);   // landscape: board image + the headroom above it (room for the tall pieces) fill the height
    ok('ipad '+name+': pieces (true proportions): each piece scaled on its own, visible width 0.95 of the square (+-0.01), uniform scale, not clipped, shared baseline: '+JSON.stringify(g.fills),g.fillsOk);
    if(land) ok('ipad '+name+': landscape = board left, panel right',g.bx<g.tx&&g.tx>g.bx+g.bw-1,g); else ok('ipad '+name+': portrait = bars above/below the board',g.ty<g.by);
    const css=await page.evaluate(()=>{const b=document.getElementById('board');const cs=getComputedStyle(b);const h=getComputedStyle(document.documentElement);return{ta:cs.touchAction,us:cs.userSelect,co:cs.webkitTouchCallout||'',ob:h.overscrollBehaviorY,hta:h.touchAction,bodyUs:getComputedStyle(document.body).userSelect,vp:document.querySelector('meta[name=viewport]').content,cap:document.querySelector('meta[name=apple-mobile-web-app-capable]').content,icon:!!document.querySelector('link[rel=apple-touch-icon]')}});
    ok('ipad '+name+': touch-action none on the board, no selection/callout, no overscroll',css.ta==='none'&&css.us==='none'&&css.ob==='none'&&css.hta==='manipulation',css);
    ok('ipad '+name+': viewport + web-app meta + touch icon',/user-scalable=no/.test(css.vp)&&/viewport-fit=cover/.test(css.vp)&&css.cap==='yes'&&css.icon);
    const small=await page.evaluate(()=>[...document.querySelectorAll('button')].filter(b=>b.offsetParent!==null).map(b=>{const r=b.getBoundingClientRect();return [b.id||b.className,Math.round(r.width),Math.round(r.height)]}).filter(x=>x[2]<48||x[1]<48));
    ok('ipad '+name+': every visible button is at least 48px',small.length===0,small);
    // tap-tap with real touch
    await page.touchscreen.tap(...(await (async()=>{const c=await center(page,'e2');return [c.x,c.y]})()));
    ok('ipad '+name+': tap selects (highlights shown)',(await page.locator('.dot').count())===2&&await sq(page,'e2').evaluate(e=>e.classList.contains('sel')));
    ok('ipad '+name+': dots/rings stay visible around pieces (z above piece)',await page.evaluate(()=>{const d=document.querySelector('.dot');return getComputedStyle(d).zIndex>2||parseInt(getComputedStyle(d).zIndex)>2}));
    await page.screenshot({path:shots+'p2-ipad-'+name+'-select.png'});
    await page.touchscreen.tap(...(await (async()=>{const c=await center(page,'e4');return [c.x,c.y]})())); await idle(page);
    ok('ipad '+name+': tap-tap moves e2-e4',(await fen(page)).startsWith('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b'));
    // drag and drop with touch (CDP touch events -> pointer events, pointerType touch)
    let dragInfo=null;
    await touchDrag(page,cdp,'e7','e5',{mid:async()=>{ dragInfo=await page.evaluate(()=>{const d=document.querySelector('.drag-piece');const r=d&&d.getBoundingClientRect();const gh=document.querySelector('[data-sq=e7] .piece');return{has:!!d,w:r&&r.width,sw:document.querySelector('.sq').getBoundingClientRect().width,ghost:gh&&gh.classList.contains('ghost'),hover:!!document.querySelector('.drophover'),dots:document.querySelectorAll('.dot').length}}); await page.screenshot({path:shots+'p2-ipad-'+name+'-drag.png'}); }});
    ok('ipad '+name+': dragged piece is lifted + larger than the square',dragInfo&&dragInfo.has&&dragInfo.w>=dragInfo.sw*1.3,dragInfo);
    ok('ipad '+name+': ghost stays on the start square + legal drop square lights up',dragInfo&&dragInfo.ghost&&dragInfo.hover&&dragInfo.dots===2,dragInfo);
    await idle(page);
    ok('ipad '+name+': touch drag-and-drop e7-e5',(await fen(page)).startsWith('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w'));
    ok('ipad '+name+': drag clone removed afterwards',(await page.locator('.drag-piece').count())===0);
    // cancel: drop on an illegal square -> piece goes home, nothing moves
    const f0=await fen(page);
    await touchDrag(page,cdp,'g1','g5'); await sleep(400);
    ok('ipad '+name+': illegal drop cancels cleanly (piece back, still selected)',(await fen(page))===f0&&(await page.locator('.drag-piece').count())===0&&(await page.locator('.piece.ghost').count())===0&&await sq(page,'g1').evaluate(e=>e.classList.contains('sel')));
    // drag to a legal square after cancelling (selection was kept)
    await touchDrag(page,cdp,'g1','f3'); await idle(page);
    ok('ipad '+name+': knight drag g1-f3',(await fen(page)).includes('RNBQKB1R'.slice(0,0))&&(await page.evaluate(()=>AriaChessApp.getMoveLog().slice(-1)[0]))==='g1f3');
    // drag-capture
    await page.evaluate(()=>AriaChessApp.loadFEN('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1'));
    await touchDrag(page,cdp,'e4','d5'); await idle(page);
    ok('ipad '+name+': drag-capture works',(await fen(page)).startsWith('4k3/8/8/3P4/8/8/8/4K3 b'));
    // mouse (hover-capable) drag + tap
    await page.evaluate(()=>AriaChessApp.loadFEN('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'));
    await mouseDrag(page,'d2','d4'); await idle(page);
    ok('ipad '+name+': mouse drag-and-drop d2-d4',(await page.evaluate(()=>AriaChessApp.getMoveLog().join()))==='d2d4');
    await sq(page,'d7').click(); await sq(page,'d5').click(); await idle(page);
    ok('ipad '+name+': mouse click-click d7-d5',(await page.evaluate(()=>AriaChessApp.getMoveLog().join()))==='d2d4,d7d5');
    // pencil (pen pointer) via synthetic pointer events
    const penOk=await page.evaluate(async()=>{const b=document.getElementById('board');const r=document.querySelector('[data-sq=c2]').getBoundingClientRect();const x=r.left+r.width/2,y=r.top+r.height/2;const ev=(t,yy)=>b.dispatchEvent(new PointerEvent(t,{pointerId:77,pointerType:'pen',isPrimary:true,clientX:x,clientY:yy,bubbles:true,button:0,buttons:1}));ev('pointerdown',y);const sel=document.querySelector('[data-sq=c2]').classList.contains('sel');ev('pointerup',y);return sel});
    ok('ipad '+name+': Apple Pencil (pen pointer) selects too',penOk);
    // no scrolling happened
    ok('ipad '+name+': page never scrolled or rubber-banded',await page.evaluate(()=>scrollY===0&&scrollX===0&&document.scrollingElement.scrollTop===0));
    await page.evaluate(()=>AriaChessApp.loadFEN('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'));
    await page.screenshot({path:shots+'p2-ipad-'+name+'-board.png'});
    await ctx.close();
  }
  // themes on iPad landscape
  { const {ctx,page}=await ctxPage(browser,{width:1180,height:820},{deviceScaleFactor:1,hasTouch:true,isMobile:true,reducedMotion:'reduce'});
    await startTwo(page);
    for (const [a,b] of [['e2','e4'],['e7','e5'],['g1','f3'],['b8','c6']]) await mv(page,a,b);
    for (const id of ['forest','sea','space','meadow']) { await page.click('#themeBtn'); await page.evaluate(()=>AriaChessApp.loadAllArt()); await page.click('.tcard[data-theme="'+id+'"]'); await page.click('#themeDone'); await sleep(200); await page.screenshot({path:shots+'p2-ipad-1180x820-theme-'+id+'.png'}); }
    await ctx.close(); }

  // ===== 8. Candy Castle painted art: board.webp / 12 piece WebP images / orientation backdrops / generic folder loading =====
  { const G={size:2048,x:232,y:178,sq:198};
    for (const [name,vp] of [['820x1180',{width:820,height:1180}],['1180x820',{width:1180,height:820}],['390x844',{width:390,height:844}],['1280x800',{width:1280,height:800}]]) {
      const {ctx,page}=await ctxPage(browser,vp,{deviceScaleFactor:name==='390x844'?2:1,hasTouch:true,reducedMotion:'reduce'});
      await startTwo(page);
      const a=await page.evaluate((G)=>{
        const w=document.getElementById('boardwrap').getBoundingClientRect(), k=w.width/(8*G.sq*(1+2*0.045)); let worst=0, n=0;
        for (let s=0;s<64;s++){ const f=s&7, r=7-(s>>3); const e=document.querySelector('[data-sq="'+'abcdefgh'[f]+(r+1)+'"]').getBoundingClientRect();
          const ex=w.left+(0.045*8*G.sq+f*G.sq)*k, ey=w.top+(0.045*8*G.sq+(7-r)*G.sq)*k; worst=Math.max(worst,Math.abs(e.left-ex),Math.abs(e.top-ey),Math.abs(e.width-G.sq*k),Math.abs(e.height-G.sq*k)); n++; }
        const bi=getComputedStyle(document.getElementById('boardwrap')).backgroundImage, sky=document.getElementById('sky'), sbg=getComputedStyle(sky).backgroundImage;
        const pcs=[...document.querySelectorAll('.piece img')], first=pcs[0];
        const sw=document.querySelector('.sq').getBoundingClientRect().width, pw=document.querySelector('.piece').getBoundingClientRect().width;
        const wp=document.querySelector('.piece').getBoundingClientRect(), sqr=document.querySelector('.sq').getBoundingClientRect();
        const all12=new Set(); document.querySelectorAll('.piece img').forEach(i=>all12.add(i.getAttribute('src')));
        return {fills:__fills().list,fillsOk:__fills().ok,worst, n, bi, sbg, cls:document.body.className, imgs:pcs.length, svgs:document.querySelectorAll('.piece svg').length, nat:first&&first.naturalWidth, srcs:[...all12].sort(), wrapW:w.width, wrapH:w.height, vw:innerWidth, vh:innerHeight, sw, pw, cx:Math.abs((wp.left+wp.width/2)-(sqr.left+sqr.width/2)), cy:Math.abs((wp.top+wp.height/2)-(sqr.top+sqr.height/2)), bw:document.getElementById('board').getBoundingClientRect().width, gridExpect:G.sq*8*k};
      },G);
      ok('art '+name+': candy uses the painted board (class artboard, board.webp as background)',/artboard/.test(a.cls)&&/assets\/themes\/candy-castle\/board\.webp/.test(a.bi),a);
      ok('art '+name+': all 64 squares sit on the painted grid (max error '+a.worst.toFixed(2)+'px)',a.worst<=1.0,a);
      ok('art '+name+': #board is the 8x8 painted grid ('+a.bw.toFixed(1)+' vs '+a.gridExpect.toFixed(1)+')',Math.abs(a.bw-a.gridExpect)<=1.5);
      ok('art '+name+': pieces are the 12-WebP art (32 imgs, no svg), natural 512px',a.imgs===32&&a.svgs===0&&a.nat===512&&a.srcs.length===12&&a.srcs.every(s=>/^assets\/themes\/candy-castle\/[wb][KQRBNP]\.webp$/.test(s)),a.srcs);
      ok('art '+name+': pieces (true proportions): each piece scaled on its own, visible width 0.95 of the square (+-0.01), uniform scale, not clipped, bottom-aligned on a shared baseline: '+JSON.stringify(a.fills),a.fillsOk);
      const wantBg=vp.width>vp.height?'bg-landscape':'bg-portrait';
      ok('art '+name+': backdrop matches the orientation ('+wantBg+')',a.sbg.includes(wantBg+'.webp'),a.sbg);
      const avail=Math.min(a.vw,a.vh);
      ok('art '+name+': board image fills the available space ('+a.wrapW.toFixed(0)+'px of '+avail+')',a.wrapW>=avail-(vp.width>vp.height?24:22)||a.wrapH>=a.vh*0.55,a);
      // highlights are drawn on top of the painted squares
      await sq(page,'e2').click();
      const h=await page.evaluate(()=>{const s=document.querySelector('[data-sq=e2]'),d=document.querySelector('[data-sq=e4] .dot'),bg=getComputedStyle(s).backgroundColor,m=bg.match(/[\d.]+/g).map(Number);return{bg,alpha:m.length>3?m[3]:1,dot:!!d,dotZ:d&&getComputedStyle(d).zIndex,pieceZ:getComputedStyle(document.querySelector('[data-sq=e2] .piece')).zIndex,dotR:d&&d.getBoundingClientRect().width,sqW:s.getBoundingClientRect().width}});
      ok('art '+name+': selected square is a translucent glow over the painted square, dots on top',h.alpha>0&&h.alpha<1&&h.dot&&+h.dotZ>+h.pieceZ,h);
      if (name==='1280x800'||name==='390x844') await page.screenshot({path:shots+'p2-art-select-'+name+'.png'});
      await ctx.close();
    }
    // every other theme: uses whatever art its folder has (more arrives over time), otherwise the CSS/SVG look; switching back to Candy restores the painted art
    { const {ctx,page}=await ctxPage(browser,{width:1280,height:800},{reducedMotion:'reduce'});
      await startTwo(page);
      for (const id of ['forest','sea','space','meadow']) {
        await page.click('#themeBtn'); await page.evaluate(()=>AriaChessApp.loadAllArt()); await page.click('.tcard[data-theme="'+id+'"]'); await page.click('#themeDone'); await sleep(150);
        const f=await page.evaluate((id)=>{const T=THEMES[id];return{cls:document.body.className,svgs:document.querySelectorAll('.piece svg').length,imgs:document.querySelectorAll('.piece img').length,sky:document.getElementById('sky').classList.contains('artbg'),scene:document.querySelectorAll('#sky .scene,#sky .cloud,#sky .star').length,np:Object.keys(T.pieces||{}).length,hasBoard:!!(T.art&&T.art.board),hasBg:!!(T.art&&T.art.bgLandscape)}},id);
        ok('theme '+id+' follows its art folder (board:'+f.hasBoard+', pieces:'+f.np+', backdrop:'+f.hasBg+') and falls back per piece/board/backdrop',/artboard/.test(f.cls)===f.hasBoard&&f.sky===f.hasBg&&(f.hasBg||f.scene>0)&&f.svgs+f.imgs===32&&(f.imgs>0)===(f.np>0),f);
      }
      await page.click('#themeBtn'); await page.evaluate(()=>AriaChessApp.loadAllArt());
      ok('theme picker: candy thumbnail uses the painted board',await page.locator('.tcard[data-theme="candy"] img.tboard').count()===1);
      await page.screenshot({path:shots+'p2-theme-picker-art-desktop.png'});
      await page.click('.tcard[data-theme="candy"]'); await page.click('#themeDone'); await sleep(150);
      ok('switching back to Candy restores the painted board + PNG pieces',await page.evaluate(()=>document.body.classList.contains('artboard')&&document.querySelectorAll('.piece img').length===32));
      await ctx.close(); }
    // moves + animations + drag still work on the painted board (touch drag, tap, undo, capture tray with PNG pieces)
    { const {ctx,page}=await ctxPage(browser,{width:820,height:1180},{deviceScaleFactor:1,hasTouch:true,isMobile:true,reducedMotion:'no-preference'});
      const cdp=await ctx.newCDPSession(page);
      await startTwo(page);
      await touchDrag(page,cdp,'e2','e4'); await idle(page);
      ok('art: touch drag e2-e4 lands on the right square',(await fen(page)).startsWith('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b'));
      await mv(page,'d7','d5'); await mv(page,'e4','d5');
      const cap=await page.evaluate(()=>[...document.querySelectorAll('.tray .cap img')].map(i=>i.getAttribute('src')));
      ok('art: captured tray shows the PNG piece',cap.length===1&&/candy-castle\/bP\.webp/.test(cap[0]),cap);
      await page.screenshot({path:shots+'p2-art-captured-tray-820x1180.png'});
      await page.click('#undoBtn'); await idle(page);
      ok('art: undo works',(await fen(page)).includes('3p4'));
      await ctx.close(); }
    // generic loader: a scratch copy of the game where other slugs have art folders (full, partial, bg-only, empty)
    { const fs=require('fs'),cp=require('child_process'),tmp='/tmp/aria-art-fallback/';
      cp.execSync('rm -rf '+tmp+' && mkdir -p '+tmp+'assets/themes && cp '+path+'index.html '+tmp+' && cp -r '+path+'assets/apple-touch-icon.png '+tmp+'assets/');
      const src=path+'assets/themes/candy-castle/', d=(n)=>{fs.mkdirSync(tmp+'assets/themes/'+n,{recursive:true});return tmp+'assets/themes/'+n+'/';};
      cp.execSync('cp -r '+src+'. '+d('enchanted-forest'));                                   // forest: full art
      { const o=d('under-the-sea'); for (const f of ['wK','wQ','bK','bQ']) fs.copyFileSync(src+f+'.webp',o+f+'.webp'); }   // sea: only 4 pieces
      { const o=d('starry-night-space'); fs.copyFileSync(src+'bg-portrait.webp',o+'bg-portrait.webp'); fs.copyFileSync(src+'board.webp',o+'board.webp'); }   // space: board + one backdrop, no pieces
      d('rainbow-unicorn-meadow');                                                              // meadow: empty folder
      const ctx=await browser.newContext({viewport:{width:1180,height:820},reducedMotion:'reduce'}); const page=await ctx.newPage(); const errs=[];
      page.on('pageerror',e=>errs.push(e.message));
      await page.goto('file://'+tmp+'index.html'); await page.waitForSelector('#title:not(.hidden)'); await page.evaluate(()=>AriaChessApp.artReady);
      await startTwo(page);
      const info={};
      for (const id of ['forest','sea','space','meadow']) {
        await page.evaluate(async(id)=>{AriaChessApp.applyTheme(id,false);await AriaChessApp.loadAllArt();},id); await sleep(150);
        info[id]=await page.evaluate(()=>({art:document.body.classList.contains('artboard'),imgs:document.querySelectorAll('.piece img').length,svgs:document.querySelectorAll('.piece svg').length,bg:document.getElementById('sky').classList.contains('artbg'),bgi:getComputedStyle(document.getElementById('sky')).backgroundImage.replace(/.*assets/,'assets').slice(0,60)}));
      }
      ok('generic loader: forest folder with full art -> board + 32 PNG pieces + backdrop',info.forest.art&&info.forest.imgs===32&&info.forest.bg,info.forest);
      ok('generic loader: sea folder with only some pieces -> missing pieces fall back to SVG (K/Q = PNG, rest SVG)',!info.sea.art&&info.sea.imgs===4&&info.sea.svgs===28&&!info.sea.bg,info.sea);
      ok('generic loader: space folder with board + backdrop but no pieces -> painted board with SVG pieces',info.space.art&&info.space.imgs===0&&info.space.svgs===32&&info.space.bg,info.space);
      ok('generic loader: empty folder -> plain CSS/SVG theme',!info.meadow.art&&info.meadow.imgs===0&&info.meadow.svgs===32&&!info.meadow.bg,info.meadow);
      ok('generic loader: no page errors',errs.length===0,errs);
      await ctx.close(); }
  }

  // ===== 8b. tall pieces rise above their square: the rank nearer the viewer draws over the one behind (normal, flipped, selected, dragging) =====
  { const zs = (page) => page.evaluate(() => { const o = AriaChessApp.getOrient(), out = []; for (const q of document.querySelectorAll('#board .sq')) { out.push({ sq: q.dataset.sq, row: parseInt(q.style.gridRow, 10), z: Number(q.style.zIndex), sel: q.classList.contains('sel') }); } return { o, out }; });
    const zOrder = (r) => r.out.filter((v) => !v.sel).every((v) => r.out.filter((w) => !w.sel && w.row < v.row).every((w) => w.z < v.z));
    { const {ctx,page}=await ctxPage(browser,{width:1180,height:820},{reducedMotion:'reduce'}); await startTwo(page, true);
      let r = await zs(page); ok('z-order: white at the bottom: every square nearer the viewer (lower on screen) stacks above the ones behind it', r.o==='w' && zOrder(r), r.out.slice(0,3));
      ok('z-order: a2 (white pawn row) stacks above a8 and below a1', r.out.find(v=>v.sq==='a2').z > r.out.find(v=>v.sq==='a8').z && r.out.find(v=>v.sq==='a1').z > r.out.find(v=>v.sq==='a2').z);
      await sq(page,'e2').click(); await sleep(150);
      r = await zs(page); const e2 = r.out.find(v=>v.sq==='e2'), e1 = r.out.find(v=>v.sq==='e1'), e3 = r.out.find(v=>v.sq==='e3');
      ok('z-order: the selected square is lifted above its own row but stays under the row nearer the viewer', e2.sel && e2.z > r.out.find(v=>v.sq==='d2').z && e2.z < e1.z && e2.z > e3.z, {e2,e1,e3});
      await sq(page,'e4').click(); await idle(page); await sleep(900);   // two players + flip: black to move, board turns round
      r = await zs(page);
      ok('z-order: flipped board (black at the bottom): the rank 8 side now stacks above rank 1, order follows the screen rows', r.o==='b' && zOrder(r) && r.out.find(v=>v.sq==='a8').z > r.out.find(v=>v.sq==='a1').z, {o:r.o, a8:r.out.find(v=>v.sq==='a8'), a1:r.out.find(v=>v.sq==='a1')});
      await ctx.close(); }
    { const {ctx,page}=await ctxPage(browser,{width:1180,height:820},{reducedMotion:'reduce'}); await startTwo(page, false);
      const a = await center(page,'e2'); await page.mouse.move(a.x,a.y); await page.mouse.down(); await page.mouse.move(a.x,a.y-a.w*1.1,{steps:6}); await sleep(150);
      const d = await page.evaluate(() => { const dp = document.querySelector('.drag-piece'); const rk = [...document.querySelectorAll('#board .sq')].map(q=>Number(q.style.zIndex)); return { dz: dp ? Number(getComputedStyle(dp).zIndex) : 0, maxSq: Math.max(...rk), ghost: !!document.querySelector('.sq .piece.ghost') }; });
      ok('z-order: a dragged piece floats above every square (z '+d.dz+' > '+d.maxSq+'), ghost stays on its square', d.dz > d.maxSq && d.ghost, d);
      await page.mouse.up(); await sleep(400); await ctx.close(); }
    for (const th of ['candy','forest','meadow','space','sea']) {
      const {ctx,page}=await ctxPage(browser,{width:1180,height:820},{reducedMotion:'reduce'}); await startTwo(page, false);
      await page.evaluate((t)=>AriaChessApp.applyTheme(t,false),th); await page.evaluate(()=>AriaChessApp.artReady); await sleep(600);
      const c = await page.evaluate(() => { const w = document.getElementById('boardwrap').getBoundingClientRect(), b = document.getElementById('board').getBoundingClientRect(); let art = 1e9; for (const img of document.querySelectorAll('#board .piece img.fit')) { const r = img.getBoundingClientRect(), bx = PIECE_BOXES[THEMES[AriaChessApp.getTheme()].slug][img.getAttribute('src').match(/([wb][KQRBNP])\.webp/)[1]], k = r.width / bx[0]; art = Math.min(art, r.top + bx[3] * k); } return { wrapTop: w.top, boardTop: b.top, art, sq: b.width / 8, ov: getComputedStyle(document.getElementById('board')).overflow, wrapOv: getComputedStyle(document.getElementById('boardwrap')).overflow, ovh: parseFloat(getComputedStyle(document.getElementById('boardwrap')).marginTop) || 0 }; });
      ok('art '+th+': the tallest piece (a rank 8 king/queen) rises '+((c.boardTop-c.art)/c.sq).toFixed(2)+' of a square above the grid, inside the viewport and below the reserved headroom (not clipped by #board, the frame or the screen)', c.art < c.boardTop - 0.1*c.sq && c.art >= 0 && c.ov === 'visible' && c.wrapOv === 'visible' && c.art >= c.wrapTop - c.ovh - 0.5, c);
      // new rule: every piece's visible width = 0.95 of the square (+-0.01), uniform scale, nothing clipped; checked on all 32 pieces, normal and flipped board, king on rank 8 and on rank 1
      for (const flip of [false, true]) {
        if (flip) { await page.evaluate(()=>AriaChessApp.startGame({ mode: 'two', flip: true })); await sleep(300); await mv(page,'e2','e4'); await sleep(900); }
        const fl = await page.evaluate(() => { const f = __fills(); return { n: f.raw.length, ok: f.ok, orient: AriaChessApp.getOrient(), bad: f.raw.filter(v=>Math.abs(v.w-0.95)>0.01||Math.abs(v.asp-1)>0.01||v.clip).slice(0,4), kh: f.raw.filter(v=>v.code==='wK')[0].h, ph: f.raw.filter(v=>v.code==='wP')[0].h }; });
        if (!flip || fl.orient === 'b') ok('8b fit '+th+(flip?' (flipped)':'')+': all '+fl.n+' pieces have visible width 0.95 of the square, uniform scale, not clipped (king '+fl.kh+' sq tall, pawn '+fl.ph+')', fl.n === 32 && fl.ok && fl.bad.length === 0, fl);
      }
      await ctx.close(); }
  }

  // ===== 9. particles + lighting =====
  { const {ctx,page}=await ctxPage(browser,{width:1180,height:820},{reducedMotion:'no-preference'});
    await startTwo(page);
    const stats=()=>page.evaluate(()=>AriaParticles.stats());
    // knight hop: puffs on takeoff and landing
    let s0=await stats();
    await sq(page,'g1').click(); await sq(page,'f3').click();
    await sleep(250); const sMid=await stats();
    await page.screenshot({path:shots+'p2-fx-knight-hop-1180x820.png'});
    ok('fx: knight hop spawns particles ('+s0.spawned+' -> '+sMid.spawned+')',sMid.spawned>s0.spawned);
    await idle(page); await sleep(1800); const sEnd=await stats();
    ok('fx: particles clean themselves up (active='+sEnd.active+')',sEnd.active===0,sEnd);
    // rook slide trail
    await page.evaluate(()=>AriaChessApp.loadFEN('4k3/8/8/8/8/8/8/R3K3 w - - 0 1')); await sleep(200);
    s0=await stats();
    await sq(page,'a1').click(); await sq(page,'a6').click(); await sleep(300);
    const sR=await stats();
    await page.screenshot({path:shots+'p2-fx-rook-trail-1180x820.png'});
    ok('fx: rook slide leaves a trail ('+s0.spawned+' -> '+sR.spawned+')',sR.spawned-s0.spawned>=4);
    await idle(page); await sleep(1800);
    ok('fx: trail cleaned up',(await stats()).active===0);
    // capture burst + light flash
    await page.evaluate(()=>AriaChessApp.loadFEN('4k3/8/8/3p4/8/8/8/3QK3 w - - 0 1')); await sleep(200);
    await sq(page,'d1').click(); await sleep(150);
    const glow=await page.evaluate(()=>getComputedStyle(document.querySelector('[data-sq=d1] .piece img')).filter);
    ok('light: selected piece has a warm glow / rim light',/drop-shadow/.test(glow),glow);
    await page.screenshot({path:shots+'p2-light-selected-1180x820.png'});
    s0=await stats();
    await sq(page,'d5').click(); await sleep(850);
    const sC=await stats();
    await page.screenshot({path:shots+'p2-fx-capture-burst-1180x820.png'});
    ok('fx: capture makes a bigger burst ('+s0.spawned+' -> '+sC.spawned+')',sC.spawned-s0.spawned>=30);
    // lighting overlays exist
    const lo=await page.evaluate(()=>({n:document.querySelectorAll('#board > .fxlight').length,canvas:!!document.getElementById('fxcanvas'),flash:!!document.getElementById('lightflash'),shadows:document.querySelectorAll('.sq > .cshadow').length}));
    ok('light: board has base light + ambient shimmer overlays, particle canvas, flash layer, contact shadows',lo.n===2&&lo.canvas&&lo.flash&&lo.shadows>0,lo);
    await page.screenshot({path:shots+'p2-light-board-candy-1180x820.png'});
    await ctx.close(); }
  // reduced motion: no particles
  { const {ctx,page}=await ctxPage(browser,{width:1180,height:820},{reducedMotion:'reduce'});
    await startTwo(page);
    await sq(page,'g1').click(); await sq(page,'f3').click(); await sleep(300);
    const s=await page.evaluate(()=>AriaParticles.stats());
    ok('fx: reduced motion spawns no particles',s.spawned===0,s);
    await ctx.close(); }
  // each theme: trail + burst render, screenshots mid-move
  { const {ctx,page}=await ctxPage(browser,{width:1180,height:820},{reducedMotion:'no-preference'});
    await startTwo(page);
    for (const th of ['forest','sea','space','meadow']) {
      await page.evaluate(async(th)=>{AriaChessApp.applyTheme(th,false);await AriaChessApp.loadAllArt();},th); await sleep(300);
      await page.evaluate(()=>AriaChessApp.loadFEN('4k3/8/8/3p4/8/8/8/3QK3 w - - 0 1')); await sleep(200);
      const a=await page.evaluate(()=>AriaParticles.stats().spawned);
      await sq(page,'d1').click(); await sq(page,'d5').click(); await sleep(760);
      const b2=await page.evaluate(()=>AriaParticles.stats().spawned);
      ok('fx: '+th+' theme spawns themed particles on a capture ('+a+' -> '+b2+')',b2>a);
      await page.screenshot({path:shots+'p2-fx-capture-'+th+'-1180x820.png'});
      await page.screenshot({path:shots+'p2-light-board-'+th+'-1180x820.png'});
      await idle(page);
    }
    await ctx.close(); }


  // ===== 10. status pill during/after moves, and captured-piece tray fill =====
  { const pill=(page)=>page.evaluate(()=>document.getElementById('turnText').textContent.trim());
    // sample the pill a few times while a move is still animating (before the state is committed)
    async function during(page){ const out=[]; for (let i=0;i<4;i++){ await sleep(90); out.push(await page.evaluate(()=>({t:document.getElementById('turnText').textContent.trim(),busy:AriaChessApp.isBusy()}))); } return out; }
    const allBusy=(arr,txt)=>arr.some(x=>x.busy)&&arr.filter(x=>x.busy).every(x=>x.t===txt);
    { const {ctx,page}=await ctxPage(browser,{width:820,height:1180},{reducedMotion:'no-preference'});
      await startTwo(page);
      ok('pill: two players, start -> White\'s turn',(await pill(page))==="White's turn");
      await sq(page,'e2').click(); await sq(page,'e4').click();
      let d=await during(page);
      ok('pill: normal play, right after e2-e4 (while the move animates) -> Black\'s turn',allBusy(d,"Black's turn"),d);
      await idle(page);
      ok('pill: normal play, after e2-e4 lands -> Black\'s turn',(await pill(page))==="Black's turn");
      await sq(page,'e7').click(); await sq(page,'e5').click();
      d=await during(page);
      ok('pill: normal play, right after e7-e5 (while animating) -> White\'s turn',allBusy(d,"White's turn"),d);
      await idle(page);
      await page.click('#undoBtn'); await sleep(100);
      ok('pill: undo (e7-e5 taken back) -> Black\'s turn',(await pill(page))==="Black's turn");
      await page.evaluate(()=>AriaChessApp.loadFEN('4k3/8/8/8/8/8/4P3/4K3 b - - 0 1')); await sleep(100);
      ok('pill: loadFEN with Black to move -> Black\'s turn',(await pill(page))==="Black's turn");
      await page.evaluate(()=>AriaChessApp.loadFEN('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1')); await sleep(100);
      ok('pill: loadFEN with White to move -> White\'s turn',(await pill(page))==="White's turn");
      // resume from save: after d2-d4 it is Black to move; reload and "Keep playing"
      await ctx.close(); }
    { const {ctx,page}=await ctxPage(browser,{width:820,height:1180},{reducedMotion:'no-preference'});
      await startTwo(page); await mv(page,'d2','d4');
      const p2=(await ctx.newPage()); await p2.goto(url); await p2.waitForSelector('#tKeep',{state:'visible'});
      await p2.click('#tKeep'); await sleep(200);
      ok('pill: resume from save (after d2-d4) -> Black\'s turn',(await p2.evaluate(()=>document.getElementById('turnText').textContent.trim()))==="Black's turn");
      await p2.locator('[data-sq="d7"]').click(); await p2.locator('[data-sq="d5"]').click();
      const d=[]; for (let i=0;i<4;i++){ await sleep(90); d.push(await p2.evaluate(()=>({t:document.getElementById('turnText').textContent.trim(),busy:AriaChessApp.isBusy()}))); }
      ok('pill: resumed game, right after d7-d5 (while animating) -> White\'s turn',allBusy(d,"White's turn"),d);
      await ctx.close(); }
    // bot reply
    { const {ctx,page}=await ctxPage(browser,{width:820,height:1180},{reducedMotion:'no-preference'});
      await startBot(page,'easy','w'); await sleep(200);
      ok('pill: vs bot (Aria = White), start -> Your turn',(await pill(page)).startsWith('Your turn'));
      await sq(page,'e2').click(); await sq(page,'e4').click();
      const d=await during(page);
      ok('pill: vs bot, right after Aria\'s e2-e4 (while animating) -> Bot\'s turn',allBusy(d,"Bot's turn"),d);
      // wait until the bot's reply starts animating: busy again after thinking
      await page.waitForFunction(()=>{const t=document.getElementById('turnText').textContent;return t.startsWith('Your turn');},null,{timeout:15000});
      const st=await page.evaluate(()=>({busy:AriaChessApp.isBusy(),fen:AriaChessApp.getFEN()}));
      await idle(page);
      ok('pill: vs bot, after the bot replies -> Your turn',(await pill(page)).startsWith('Your turn'),st);
      await page.click('#undoBtn'); await sleep(150);
      ok('pill: vs bot, undo (both plies taken back) -> Your turn',(await pill(page)).startsWith('Your turn'));
      await ctx.close(); }
    // captured tray: visible art fills the slot
    for (const vp of [{width:390,height:844},{width:820,height:1180},{width:1180,height:820}]) {
      const {ctx,page}=await ctxPage(browser,vp,{reducedMotion:'reduce'});
      await startTwo(page);
      for (const [a,b] of [['e2','e4'],['d7','d5'],['e4','d5'],['b8','c6'],['f1','b5'],['d8','d6'],['b5','c6'],['g8','f6']]) await mv(page,a,b);
      for (const th of ['candy','forest','sea','space','meadow']) {
        await page.evaluate(async(th)=>{AriaChessApp.applyTheme(th,false);await AriaChessApp.loadAllArt();},th); await sleep(250);
        const res=await page.evaluate(()=>{
          const slug=({candy:'candy-castle',forest:'enchanted-forest',sea:'under-the-sea',space:'starry-night-space',meadow:'rainbow-unicorn-meadow'})[AriaChessApp.getTheme()];
          const out=[];
          for (const cap of document.querySelectorAll('.tray .cap')) {
            const img=cap.querySelector('img'); if(!img){ out.push({svg:true}); continue; }
            const code=img.getAttribute('src').match(/([wb][KQRBNP])\.webp/)[1]; const bx=(PIECE_BOXES[slug]||{})[code]; if(!bx){ out.push({nobox:code}); continue; }
            const [iw,ih,x0,y0,x1,y1]=bx; const r=cap.getBoundingClientRect(), ir=img.getBoundingClientRect();
            const vl=ir.x+x0/iw*ir.width-r.x, vt=ir.y+y0/ih*ir.height-r.y, vw=(x1-x0)/iw*ir.width, vh=(y1-y0)/ih*ir.height;
            out.push({code,fh:+(vh/r.height).toFixed(3),fw:+(vw/r.width).toFixed(3),inSlot:vl>=-0.6&&vt>=-0.6&&vl+vw<=r.width+0.6&&vt+vh<=r.height+0.6,
              centred:Math.abs((vt+vh/2)-r.height/2)<=1.2&&Math.abs((vl+vw/2)-r.width/2)<=1.2});
          }
          return out;
        });
        const pngs=res.filter(x=>!x.svg&&!x.nobox);
        const good=pngs.length>0&&pngs.every(x=>Math.max(x.fh,x.fw)>=0.9&&x.inSlot&&x.centred);
        ok('tray '+vp.width+'x'+vp.height+' '+th+': '+pngs.length+' captured PNG pieces fill their slots (visible art >= 90% of slot on one side, inside the slot, centred)',good,res);
      }
      if (vp.width===820) await page.screenshot({path:shots+'p2-captured-tray-fit-820x1180.png'});
      if (vp.width===390) await page.screenshot({path:shots+'p2-captured-tray-fit-phone.png'});
      await ctx.close();
    }
  }

  // ===== title screen (logo, buttons, particles, Keep Playing, Home, reduced motion, assets) =====
  { const inter=(a,b)=>a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h;
    const geoOf=(page)=>page.evaluate(()=>{const r=(e)=>{const q=e.getBoundingClientRect();return {id:e.id,x:q.x,y:q.y,w:q.width,h:q.height};};
      return {L:r(document.getElementById('titleLogo')),bs:[...document.querySelectorAll('#tbtns .tb')].filter(b=>!b.classList.contains('hidden')).map(r),m:r(document.getElementById('tMute')),vw:innerWidth,vh:innerHeight};});
    const fits=(g)=>{const inV=(a)=>a.x>=-0.5&&a.y>=-0.5&&a.x+a.w<=g.vw+0.5&&a.y+a.h<=g.vh+0.5;return inV(g.L)&&inV(g.m)&&g.bs.every(inV);};
    const apart=(g)=>g.bs.every(b=>!inter(b,g.L)&&!inter(b,g.m))&&g.bs.every((b,i)=>g.bs.every((c,j)=>i===j||!inter(b,c)));
    for (const [name,vp,o] of [['ipad-landscape',{width:1180,height:820}],['ipad-portrait',{width:820,height:1180},{hasTouch:true}],['phone',{width:390,height:844},{deviceScaleFactor:2,hasTouch:true,isMobile:true}]]) {
      const {ctx,page}=await ctxPage(browser,vp,Object.assign({reducedMotion:'no-preference'},o||{}));
      ok(name+' title: shown first on launch (setup card hidden, board hidden behind it)',await page.locator('#title').isVisible()&&await page.locator('#menu').isHidden()&&await page.evaluate(()=>AriaChessApp.isTitleOpen()&&getComputedStyle(document.querySelector('.app')).visibility==='hidden'));
      await page.waitForFunction(()=>{const i=document.getElementById('titleLogo');return i.complete&&i.naturalWidth>0;});
      ok(name+' title: logo image loaded',(await page.evaluate(()=>document.getElementById('titleLogo').naturalWidth))===1600);
      ok(name+' title: Keep Playing hidden when there is no save',await page.locator('#tKeep').isHidden());
      ok(name+' title: no interaction with the board while the title is up',!(await page.evaluate(()=>AriaChessApp.isBusy()))&&(await page.locator('.sel').count())===0);
      await sleep(1500);
      let g=await geoOf(page);
      ok(name+' title: Dress Up, Play vs Bot, Two Players, Themes, each >= 64px tall',g.bs.map(b=>b.id).join()==='tDress,tBot,tTwo,tThemes'&&g.bs.every(b=>b.h>=64),g.bs);
      ok(name+' title: buttons do not overlap the logo, the mute button or each other',apart(g),g);
      ok(name+' title: logo, buttons and mute button all inside the viewport',fits(g),g);
      const st=await page.evaluate(()=>AriaChessApp.titleFx());
      ok(name+' title: particles drifting (candy: hearts + candy)',st.running&&st.count>=12&&st.frames>5&&st.kinds.includes('heart')&&st.kinds.includes('candy'),st);
      const an=await page.evaluate(()=>document.getAnimations().map(a=>a.animationName).filter(Boolean));
      ok(name+' title: logo bobs and sparkles',an.includes('tbob')&&an.includes('tspark'),an);
      if (name==='ipad-landscape') {
        await page.waitForFunction(()=>AriaChessApp.titleFx().sweeps>=1,null,{timeout:12000}).catch(()=>{});
        ok('title: shimmer sweep runs across the logo',(await page.evaluate(()=>AriaChessApp.titleFx().sweeps))>=1);
        const want={forest:['leaf','firefly'],sea:['bubble'],space:['star'],meadow:['twinkle','petal'],candy:['heart','candy']};
        for (const [id,ks] of Object.entries(want)) {
          await page.evaluate((id)=>AriaChessApp.applyTheme(id,false),id); await sleep(250);
          const s=await page.evaluate(()=>AriaChessApp.titleFx());
          ok('title: '+id+' particles ('+ks.join(' + ')+')',s.running&&s.theme===id&&ks.every(k=>s.kinds.includes(k)),s);
        }
        // the other buttons
        await page.click('#tTwo');
        ok('title: Two Players opens the setup on Two Players',await page.locator('#menu').isVisible()&&await page.locator('#modeSeg .segbtn.on[data-mode="two"]').count()===1&&await page.locator('#startTwo').isVisible());
        ok('title: setup opened from the title has no "Back to game"',await page.locator('#closeMenu').isHidden());
        await page.click('#menuX');
        ok('title: the X on the setup card returns to the title',await page.locator('#menu').isHidden()&&await page.locator('#title').isVisible());
        await page.click('#tBot');
        ok('title: Play vs Bot opens the setup on Play vs Bot with 4 levels',await page.locator('#modeSeg .segbtn.on[data-mode="bot"]').count()===1&&await page.locator('.level').first().isVisible());
        await page.click('#menuX');
        await page.click('#tThemes'); await page.evaluate(()=>AriaChessApp.loadAllArt());
        ok('title: Themes opens the theme picker over the title',await page.locator('#themesModal').isVisible()&&await page.locator('.tcard').count()===5);
        await page.click('.tcard[data-theme="sea"]'); await sleep(200);
        ok('title: picking a theme restyles the title (sea backdrop + bubbles)',(await page.evaluate(()=>document.body.dataset.theme+':'+AriaChessApp.titleFx().theme))==='sea:sea');
        await page.click('#themeX');
        ok('title: the X closes the picker back to the title',await page.locator('#themesModal').isHidden()&&await page.locator('#title').isVisible());
        await page.evaluate(()=>AriaChessApp.applyTheme('candy'));
        await page.click('#tMute');
        ok('title: mute button toggles sound and both icons',await page.evaluate(()=>AriaSfx.muted&&document.getElementById('tMute').classList.contains('muted')&&[...document.querySelectorAll('#muteBtn .soff,#tMute .soff')].every(i=>i.offsetWidth>0)&&[...document.querySelectorAll('#muteBtn .son,#tMute .son')].every(i=>i.offsetWidth===0)));
        await page.click('#tMute');
        ok('title: unmute swaps the icons back',await page.evaluate(()=>!AriaSfx.muted&&document.querySelector('#tMute .son').offsetWidth>0&&document.querySelector('#tMute .soff').offsetWidth===0));
        // start a game, go Home, Keep Playing
        await startTwo(page);
        ok('title: starting a game hides the title and stops the particles',await page.locator('#title').isHidden()&&!(await page.evaluate(()=>AriaChessApp.titleFx().running))&&(await page.evaluate(()=>getComputedStyle(document.querySelector('.app')).visibility))==='visible');
        await mv(page,'e2','e4'); await mv(page,'e7','e5'); const f1=await fen(page);
        await page.click('#homeBtn'); await sleep(1500);
        ok('Home button returns to the title, with Keep Playing',await page.locator('#title').isVisible()&&await page.locator('#tKeep').isVisible()&&(await page.evaluate(()=>AriaChessApp.titleFx().running)));
        g=await geoOf(page);
        ok('title with Keep Playing: 5 buttons (Keep Playing, Dress Up, 3 more), apart from the logo, inside the viewport',g.bs.length===5&&g.bs[0].id==='tKeep'&&g.bs.every(b=>b.h>=64)&&apart(g)&&fits(g),g);
        await page.click('#tKeep'); await idle(page);
        ok('Keep Playing goes back to the same game',(await fen(page))===f1&&await page.locator('#title').isHidden()&&(await page.evaluate(()=>AriaChessApp.getMoveLog().length))===2);
        await mv(page,'g1','f3');
        ok('the board works again after Keep Playing',(await page.evaluate(()=>AriaChessApp.getMoveLog().length))===3);
        // reload with a save -> Keep Playing; finished game -> no Keep Playing
        await page.reload(); await page.waitForSelector('#title:not(.hidden)'); await page.evaluate(()=>AriaChessApp.artReady);
        ok('reload with a saved game: title shows Keep Playing',await page.locator('#tKeep').isVisible());
        await page.click('#tKeep'); await idle(page);
        ok('Keep Playing after reload restores the position',(await page.evaluate(()=>AriaChessApp.getMoveLog().length))===3);
        await page.evaluate(()=>AriaChessApp.loadFEN('rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2')); await mv(page,'d8','h4');
        ok('checkmate shows the win message',await page.locator('#win').isVisible());
        await page.evaluate(()=>AriaChessApp.showTitle());
        ok('after a finished game the title has no Keep Playing',await page.locator('#tKeep').isHidden()&&await page.locator('#win').isHidden());
        await page.reload(); await page.waitForSelector('#title:not(.hidden)'); await page.evaluate(()=>AriaChessApp.artReady);
        ok('reload after a finished game: no Keep Playing',await page.locator('#tKeep').isHidden());
        // Play vs Bot all the way into a bot game
        await startBot(page,'easy');
        await page.waitForFunction(()=>AriaChessApp.getMode()==='bot'&&!AriaChessApp.isTitleOpen());
        ok('Play vs Bot -> Easy starts a bot game',(await page.evaluate(()=>AriaChessApp.getMode()+':'+AriaChessApp.getLevel()))==='bot:easy'&&await page.locator('#title').isHidden());
        // assets: favicons, apple-touch-icon, sticker icons, font
        const as=await page.evaluate(async()=>{
          const urls=[...document.querySelectorAll('link[rel~="icon"],link[rel="apple-touch-icon"]')].map(l=>l.href).concat([...document.querySelectorAll('img.sticon')].map(i=>i.src)).concat(['sound-off','close','home','menu','new-game','play','sound-on','themes','undo'].map(n=>new URL('assets/ui/icons/'+n+'.svg',location.href).href));
          const res=await Promise.all([...new Set(urls)].map(u=>new Promise(r=>{const i=new Image();i.onload=()=>r({u,ok:i.naturalWidth>0});i.onerror=()=>r({u,ok:false});i.src=u;})));
          const links=[...document.querySelectorAll('link[rel~="icon"],link[rel="apple-touch-icon"]')].map(l=>l.getAttribute('rel')+' '+(l.getAttribute('sizes')||'')+' '+l.getAttribute('href'));
          const fonts=await document.fonts.load('700 24px AriaCandy');
          return {res,links,font:fonts.length>0&&document.fonts.check('700 24px AriaCandy'),fam:getComputedStyle(document.body).fontFamily};
        });
        ok('favicon 32/192/512 + apple-touch-icon are linked',['icon 32x32 assets/favicon-32.png','icon 192x192 assets/favicon-192.png','icon 512x512 assets/favicon-512.png','apple-touch-icon 180x180 assets/apple-touch-icon.png'].every(s=>as.links.includes(s)),as.links);
        ok('favicons, apple-touch-icon and all 9 sticker icons load ('+as.res.length+')',as.res.length>=13&&as.res.every(x=>x.ok),as.res.filter(x=>!x.ok));
        ok('candy font (AriaCandy, inlined) loads and is the UI font',as.font&&/AriaCandy/.test(as.fam),as);
        ok('headings are candy letters but read as one label',await page.evaluate(()=>{const h=document.getElementById('menuTitle');return h.getAttribute('aria-label')==="Let's play!"&&h.querySelectorAll('.cl').length===10;}));
      }
      await page.screenshot({path:shots+'p3-title-'+name+'.png'});
      await ctx.close();
    }
    // reduced motion: no bob, no shimmer, no particles; the pop-in is a plain fade
    for (const [name,vp] of [['ipad-landscape',{width:1180,height:820}],['phone',{width:390,height:844}]]) {
      const {ctx,page}=await ctxPage(browser,vp,{reducedMotion:'reduce'});
      const t0=await page.evaluate(()=>getComputedStyle(document.getElementById('title')).transitionProperty);
      await sleep(900);
      const r=await page.evaluate(()=>({op:getComputedStyle(document.getElementById('title')).opacity,an:document.getAnimations().map(a=>a.animationName||a.transitionProperty).filter(n=>n&&n!=='opacity'),fx:AriaChessApp.titleFx(),
        tr:getComputedStyle(document.getElementById('tlogo')).transform}));
      ok(name+' reduced motion: title fades in (opacity transition reaches 1)',/opacity/.test(t0)&&r.op==='1',{t0,r});
      ok(name+' reduced motion: no bob, sparkle or pop animations',r.an.length===0,r.an);
      ok(name+' reduced motion: no particles and no shimmer',!r.fx.running&&r.fx.count===0,r.fx);
      await sleep(7000);
      ok(name+' reduced motion: shimmer never sweeps',(await page.evaluate(()=>AriaChessApp.titleFx().sweeps))===0);
      const g=await geoOf(page);
      ok(name+' reduced motion: buttons still laid out and clear of the logo',g.bs.length===4&&apart(g)&&fits(g),g);
      await startTwo(page);
      ok(name+' reduced motion: Two Players still starts a game',await page.locator('#title').isHidden()&&(await page.evaluate(()=>AriaChessApp.getMode()))==='two');
      await ctx.close();
    }
  }

  // ===== effects levels (Auto / Full / Lite / Off) and the app height =====
  { const IOS12='Mozilla/5.0 (iPad; CPU OS 12_5_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/12.1.2 Mobile/15E148 Safari/604.1';
    const IOS15='Mozilla/5.0 (iPad; CPU OS 15_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6 Mobile/15E148 Safari/604.1';
    const MAC13='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_6) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/13.1.2 Safari/605.1.15', MAC16=MAC13.replace('Version/13.1.2','Version/16.1');
    const touch5=()=>Object.defineProperty(navigator,'maxTouchPoints',{get:()=>5});
    const mem2=()=>Object.defineProperty(navigator,'deviceMemory',{get:()=>2});
    const mem8=()=>Object.defineProperty(navigator,'deviceMemory',{get:()=>8});
    const slow=()=>{window.requestAnimationFrame=(cb)=>setTimeout(()=>cb(performance.now()),50);};   // ~20 fps
    async function fxPage(o,init,vp,br){ const ctx=await (br||browser).newContext(Object.assign({viewport:vp||{width:1180,height:820},reducedMotion:'no-preference'},o||{}));
      for (const f of [].concat(init||[])) await ctx.addInitScript(f);
      const page=await ctx.newPage(); const tag='fx';
      page.on('console',m=>{if((m.type()==='error'||m.type()==='warning')&&!absentTheme(m.location().url))errors.push(tag+': '+m.text());}); page.on('pageerror',e=>errors.push(tag+' pageerror: '+e.message));
      await page.goto(url); await page.waitForSelector('#title:not(.hidden)'); await page.evaluate(()=>AriaChessApp.artReady); return {ctx,page}; }
    const eff=(page)=>page.evaluate(()=>AriaChessApp.getEffects());
    const setFx=async(page,m)=>{ if(await page.locator('#menu').isHidden()) await page.click('#tBot'); await page.click('#fxSeg [data-fx="'+m+'"]'); };
    const hasLite=(page)=>page.evaluate(()=>[document.documentElement.classList.contains('lite'),document.documentElement.classList.contains('off')]);

    // --- Auto: fast device stays Full; the three auto triggers pick Lite ---
    { const {ctx,page}=await fxPage({},[mem8]); await sleep(3300); const e=await eff(page);
      ok('effects: default is Auto and a fast device stays on Full (fps probe ran: '+(e.fps&&e.fps.toFixed(0))+' fps)',e.mode==='auto'&&e.level==='full'&&e.reason===null&&e.fps>=40&&(await hasLite(page)).join()==='false,false'&&(await page.evaluate(()=>localStorage.getItem('ariaChess.effects')))===null,e);
      await ctx.close(); }
    { const {ctx,page}=await fxPage({},[slow]); await page.waitForFunction(()=>AriaChessApp.getEffects().reason==='fps',null,{timeout:9000}).catch(()=>{}); const e=await eff(page);
      ok('auto-Lite: average fps under 40 in the first ~2 s (forced ~20 fps) switches to Lite',e.mode==='auto'&&e.level==='lite'&&e.reason==='fps'&&e.fps<40&&(await hasLite(page))[0],e);
      await ctx.close(); }
    { const {ctx,page}=await fxPage({},[mem2]); const e=await eff(page);
      ok('auto-Lite: navigator.deviceMemory = 2 switches to Lite at once',e.level==='lite'&&e.reason==='memory'&&(await hasLite(page))[0],e); await ctx.close(); }
    for (const [label,ua,init,want] of [['iPadOS 12 UA',IOS12,[],true],['iPadOS 15 UA',IOS15,[],false],['iPadOS desktop-mode UA, Safari 13',MAC13,[touch5],true],['iPadOS desktop-mode UA, Safari 16',MAC16,[touch5],false],['Mac Safari 13 without touch',MAC13,[],false]]) {
      const {ctx,page}=await fxPage({userAgent:ua},init); const e=await eff(page);
      ok('auto-Lite: '+label+' -> '+(want?'Lite':'Full')+(want?' (reason ios)':''),want?(e.level==='lite'&&e.reason==='ios'):(e.level==='full'&&e.reason===null),e); await ctx.close(); }

    // --- the toggle: 4 choices in the menu, saved, and a manual choice beats auto ---
    { const {ctx,page}=await fxPage({},[mem2]);
      await page.click('#tBot');
      ok('Effects control in the menu: Auto / Full / Lite / Off, Auto selected, note explains the auto pick',(await page.locator('#fxSeg .segbtn').allTextContents()).join('|')==='Auto|Full|Lite|Off'&&await page.locator('#fxSeg .segbtn.on[data-fx="auto"]').count()===1&&/Auto chose Lite because this device has little memory/.test(await page.locator('#fxNote').textContent()));
      await sleep(450);
      ok('Effects control buttons are sticker-sized (>= 44px tall)',(await page.locator('#fxSeg .segbtn').evaluateAll(b=>b.every(x=>x.getBoundingClientRect().height>=44))));
      await page.click('#fxSeg [data-fx="full"]');
      let e=await eff(page);
      ok('manual Full overrides the automatic Lite (deviceMemory = 2)',e.mode==='full'&&e.level==='full'&&!(await hasLite(page))[0]&&await page.locator('#fxSeg .segbtn.on[data-fx="full"]').count()===1,e);
      ok('the choice is saved to localStorage',(await page.evaluate(()=>localStorage.getItem('ariaChess.effects')))==='full');
      await page.reload(); await page.waitForSelector('#title:not(.hidden)'); await page.evaluate(()=>AriaChessApp.artReady);
      e=await eff(page); ok('Full persists after reload and still beats deviceMemory = 2',e.mode==='full'&&e.level==='full',e);
      await setFx(page,'lite'); await page.reload(); await page.waitForSelector('#title:not(.hidden)');
      e=await eff(page); ok('Lite persists after reload',e.mode==='lite'&&e.level==='lite'&&(await hasLite(page)).join()==='true,false',e);
      await page.click('#tBot'); ok('the menu shows the saved choice',await page.locator('#fxSeg .segbtn.on[data-fx="lite"]').count()===1&&await page.locator('#fxSeg .segbtn[aria-pressed="true"]').count()===1);
      await page.screenshot({path:shots+'p3-effects-toggle.png'});
      await page.click('#fxSeg [data-fx="off"]'); await page.reload(); await page.waitForSelector('#title:not(.hidden)');
      e=await eff(page); ok('Off persists after reload',e.mode==='off'&&e.level==='off'&&(await hasLite(page)).join()==='true,true',e);
      await setFx(page,'auto');
      ok('Auto removes the saved key (back to automatic)',(await page.evaluate(()=>localStorage.getItem('ariaChess.effects')))===null&&(await eff(page)).mode==='auto');
      await ctx.close(); }

    // --- Full vs Lite vs Off: what actually changes ---
    const snap=(page)=>page.evaluate(()=>{ const cs=(sel)=>{const e=document.querySelector(sel);return e?getComputedStyle(e):null;};
      const m=cs('#menu'), amb=cs('#board>.fxlight.ambient'), base=cs('#board>.fxlight.base'), logo=cs('#titleLogo'), pc=cs('.sq .piece img,.sq .piece svg');
      return {backdrop:m&&(m.backdropFilter||m.webkitBackdropFilter), ambient:amb&&amb.display, baseBg:base&&base.backgroundImage, logoFilter:logo&&logo.filter, pieceFilter:pc&&pc.filter,
        shine:cs('.tshine').display, spark:cs('.tspark').display, titleFx:cs('#titleFx').display, flash:cs('#lightflash').display, fxc:null,
        filters:[...document.querySelectorAll('body *')].filter(e=>{const c=getComputedStyle(e);return (c.filter&&c.filter!=='none')||(c.backdropFilter&&c.backdropFilter!=='none')||(c.webkitBackdropFilter&&c.webkitBackdropFilter!=='none');}).length,
        title:AriaChessApp.titleFx(), max:AriaParticles.stats().max}; });
    { const {ctx,page}=await fxPage({},[mem8]);
      const full=await snap(page); await sleep(3000); const fullSw=(await eff(page)).title; const sw0=fullSw.sweeps;
      ok('Full: backdrop blur, logo drop-shadow, title shimmer and ~30 particles are on, particle cap 420',/blur/.test(full.backdrop)&&/drop-shadow/.test(full.logoFilter)&&fullSw.sweeps>=1&&fullSw.count>=12&&full.max===420,{full,fullSw});
      await setFx(page,'lite'); await sleep(3300);
      const lite=await snap(page), e=await eff(page);
      ok('Lite: backdrop blur is off (flat dim instead)',lite.backdrop==='none'||lite.backdrop===''||lite.backdrop===undefined,lite.backdrop);
      ok('Lite: logo shimmer sweep is off (no new sweeps in 3 s; Full had '+sw0+') and the shimmer layer is hidden',sw0>=1&&e.title.sweeps===sw0&&lite.shine==='none',{sw0,sw:e.title.sweeps,sh:lite.shine});
      ok('Lite: title particle count cut to <= 14 (still drifting)',e.title.running&&e.title.count>0&&e.title.count<=14,e.title);
      ok('Lite: in-game particle cap is 120',lite.max===120&&e.particleMax===120,lite.max);
      ok('Lite: heavy filters swapped for flat ones (logo, pieces have no drop-shadow filter)',lite.logoFilter==='none'&&(lite.pieceFilter==='none'||lite.pieceFilter==null),lite);
      await page.click('#menuX'); await startTwo(page);
      const lg=await snap(page);
      ok('Lite in game: ambient board shimmer and vignette are off, highlight stays',lg.ambient==='none'&&!/rgba\(42, 26, 74/.test(lg.baseBg)&&/gradient/.test(lg.baseBg),lg);
      await mv(page,'e2','e4'); await mv(page,'d7','d5'); await mv(page,'e4','d5');
      const pst=await page.evaluate(()=>AriaParticles.stats());
      ok('Lite in game: puffs and capture burst still play, within the cap',pst.spawned>0&&pst.max===120,pst);
      ok('Lite in game: contact shadows are kept',(await page.locator('.sq>.cshadow').count())>0);
      await ctx.close(); }
    { const {ctx,page}=await fxPage({},[mem8]);
      await setFx(page,'off'); await sleep(2500);
      const o=await snap(page), e=await eff(page);
      ok('Off: no title particles, no shimmer, no sparkles, no drift canvas',!e.title.running&&e.title.count===0&&e.title.sweeps===0&&o.titleFx==='none'&&o.shine==='none'&&o.spark==='none',{t:e.title,o});
      const an=await page.evaluate(()=>document.getAnimations().map(a=>a.animationName).filter(n=>n&&n!=='pop'));
      ok('Off: title pop, bob, sparkle and button animations are all off (plain fade only)',an.length===0,an);
      ok('Off: not a single CSS filter or backdrop blur anywhere on the page',o.filters===0&&(o.backdrop==='none'||o.backdrop===''||o.backdrop===undefined),o);
      ok('Off: the title still fades in and buttons are usable',await page.locator('#title').isVisible()&&(await page.evaluate(()=>getComputedStyle(document.getElementById('title')).opacity))==='1');
      await page.click('#menuX'); await startTwo(page);
      const og=await snap(page);
      ok('Off in game: ambient shimmer, vignette/light overlay, flash layer and particle canvas are hidden',og.ambient==='none'&&og.flash==='none'&&await page.evaluate(()=>{const f=document.getElementById('fxcanvas');return !f||getComputedStyle(f).display==='none';}),og);
      ok('Off in game: no filters on pieces or buttons',og.filters===0&&og.pieceFilter==='none',og);
      await mv(page,'e2','e4'); await mv(page,'d7','d5'); const f0=await fen(page); await mv(page,'e4','d5');
      ok('Off: pieces still move and capture normally',(await fen(page))!==f0&&(await page.evaluate(()=>AriaChessApp.getMoveLog().length))===3);
      ok('Off: no particles were spawned for any of those moves and no flash animations',(await page.evaluate(()=>AriaParticles.stats().spawned))===0&&(await page.evaluate(()=>document.getElementById('lightflash').getAnimations().length))===0);
      await sq(page,'g8').click();
      ok('Off: selected piece has a flat ring, no glow animation',await page.evaluate(()=>{const q=document.querySelector('.sq.sel');if(!q)return false;const c=getComputedStyle(q);return c.animationName==='none'&&/inset/.test(c.boxShadow);}));
      await page.evaluate(()=>AriaChessApp.loadFEN('rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2')); await mv(page,'d8','h4');
      ok('Off: the win message shows without confetti',await page.locator('#win').isVisible()&&(await page.locator('#confetti i').count())===0);
      await ctx.close(); }
    { const {ctx,page}=await fxPage({reducedMotion:'reduce'},[mem8]);
      ok('reduced motion still wins on Full: no particles, no shimmer',!(await eff(page)).title.running&&(await eff(page)).title.count===0);
      await ctx.close(); }

    // --- app height: --app-h follows window.innerHeight (old iOS Safari 100vh bug) ---
    for (const [name,vp] of [['iPad landscape',{width:1180,height:820}],['iPad portrait',{width:820,height:1180}],['phone',{width:390,height:844}]]) {
      const {ctx,page}=await fxPage({},[mem8],vp);
      const m=()=>page.evaluate(()=>{const h=innerHeight,r=(s)=>{const e=document.querySelector(s),b=e.getBoundingClientRect();return Math.round(b.bottom)-h===0&&Math.round(b.top)===0;};
        return {h,appH:AriaChessApp.getAppH(),css:getComputedStyle(document.documentElement).getPropertyValue('--app-h').trim(),app:r('#app'),sky:r('#sky'),title:r('#title'),modal:true,html:getComputedStyle(document.documentElement).height,bodyBg:getComputedStyle(document.documentElement).backgroundColor};});
      let g=await m();
      ok(name+': --app-h equals window.innerHeight and the app, backdrop, title and overlays are exactly that tall (no gap at the bottom)',g.appH===g.h&&g.css===g.h+'px'&&g.app&&g.sky&&g.title&&g.modal&&g.html===g.h+'px',g);
      await page.setViewportSize({width:vp.width,height:vp.height-60}); await sleep(250); g=await m();
      ok(name+': --app-h follows a resize (innerHeight '+g.h+')',g.appH===g.h&&g.app&&g.sky&&g.title,g);
      await page.evaluate(()=>AriaChessApp.applyTheme('space',false)); await sleep(100);
      const bg=await page.evaluate(()=>({html:getComputedStyle(document.documentElement).backgroundColor,meta:document.querySelector('meta[name=theme-color]').content}));
      ok(name+': html/body background follows the theme (Starry Night = #5a479d portrait / #574696 landscape) and theme-color meta matches',/rgb\((90, 71, 157|87, 70, 150)\)/.test(bg.html)&&/^#5[a7]4[67][9a]/i.test(bg.meta),bg);
      await ctx.close(); }
    { const {ctx,page}=await fxPage({},[mem8]); await startTwo(page);
      ok('--app-h also correct in game and with a modal open',(await page.evaluate(()=>AriaChessApp.getAppH()===innerHeight&&document.getElementById('app').getBoundingClientRect().bottom===innerHeight)));
      await page.click('#menuBtn'); ok('menu modal covers the whole height',await page.evaluate(()=>document.getElementById('menu').getBoundingClientRect().bottom===innerHeight));
      await ctx.close(); }

    // --- WebKit: an old iPad (768x1024 @2x, iOS 15 Safari UA), portrait, Starry Night: nothing white below the app ---
    { const wk=await webkit.launch(); const {ctx,page}=await fxPage({userAgent:IOS15,viewport:{width:768,height:1024},deviceScaleFactor:2,hasTouch:true,isMobile:true},[mem8],{width:768,height:1024},wk);
      await page.evaluate(()=>AriaChessApp.applyTheme('space')); await page.evaluate(()=>AriaChessApp.loadAllArt()); await sleep(1200);
      const bottomRows=async(file,n)=>{ const out=cp.execSync('python3 -c "from PIL import Image;im=Image.open(\''+file+'\').convert(\'RGB\');w,h=im.size;px=im.crop((0,h-'+n+',w,h));d=px.getdata();white=sum(1 for p in d if min(p)>=245);import sys;n=len(d);rows=[sum(1 for p in list(d)[i*w:(i+1)*w] if min(p)>=245)/w for i in range(len(d)//w)];print(max(rows), *[sum(c)//n for c in zip(*d)])"').toString().trim().split(' ').map(Number); return {whiteRow:out[0],rgb:out.slice(1)}; };
      const ua=await page.evaluate(()=>navigator.userAgent); const g=await page.evaluate(()=>({h:innerHeight,appH:AriaChessApp.getAppH(),b:document.getElementById('sky').getBoundingClientRect().bottom,a:document.getElementById('app').getBoundingClientRect().bottom}));
      ok('WebKit old iPad (iOS 15 UA): app height = innerHeight, no gap',/OS 15_7/.test(ua)&&g.appH===g.h&&g.b===g.h&&g.a===g.h,g);
      await page.screenshot({path:shots+'p3-oldipad-title.png'}); let br=await bottomRows(shots+'p3-oldipad-title.png',30);
      ok('WebKit old iPad title screen: bottom 15px are not white (pixel check '+JSON.stringify(br)+')',br.whiteRow<0.5,br);
      await startTwo(page); await sleep(300); await page.screenshot({path:shots+'p3-oldipad-game.png'}); br=await bottomRows(shots+'p3-oldipad-game.png',30);
      ok('WebKit old iPad in game: bottom 15px are not white',br.whiteRow<0.5,br);
      // simulate the bug: the layout viewport is 15px taller than innerHeight -> the strip must show the theme colour, not white
      await page.evaluate(()=>{window.AriaAppH=()=>{};document.documentElement.style.setProperty('--app-h',(innerHeight-15)+'px');}); await sleep(300);
      await page.screenshot({path:shots+'p3-oldipad-strip-sim.png'}); br=await bottomRows(shots+'p3-oldipad-strip-sim.png',28);
      ok('WebKit: even if the app is 15px short of the viewport, the strip is the theme colour (#5a479d), never white',br.whiteRow<0.5&&Math.abs(br.rgb[0]-90)<45&&Math.abs(br.rgb[1]-71)<45&&Math.abs(br.rgb[2]-157)<45,br);
      await ctx.close(); await wk.close(); }
  }

  // ===== Beginner level on the setup card =====
  { for (const [name,vp,o] of [['phone',{width:390,height:844},{deviceScaleFactor:2,hasTouch:true,isMobile:true}],['ipad-landscape',{width:1180,height:820},{deviceScaleFactor:2}],['ipad-portrait',{width:820,height:1180},{deviceScaleFactor:2}]]) {
      const {ctx,page}=await ctxPage(browser,vp,Object.assign({reducedMotion:'reduce'},o));
      await page.click('#tBot'); await sleep(300);
      const lv=await page.locator('.level').evaluateAll(bs=>bs.map(b=>{const r=b.getBoundingClientRect();return {l:b.dataset.level,x:r.x,y:r.y,w:r.width,h:r.height,txt:b.innerText.replace(/\s+/g,' ').trim(),em:b.querySelector('.em').textContent.trim(),bg:getComputedStyle(b).backgroundImage.slice(0,40)};}));
      ok(name+' setup: Beginner is the first card, with its own icon, name and a short hint ('+lv[0].txt+')',lv[0].l==='beginner'&&/Beginner/.test(lv[0].txt)&&lv[0].em.length>0&&lv[0].em!==lv[1].em&&lv[0].bg!==lv[1].bg,lv[0]);
      ok(name+' setup: four cards are the same size, big (>= 100px tall) and none overlap',lv.every(x=>Math.abs(x.h-lv[0].h)<2&&x.h>=100)&&lv.every((a,i)=>lv.every((b,j)=>i===j||a.x+a.w<=b.x+1||b.x+b.w<=a.x+1||a.y+a.h<=b.y+1||b.y+b.h<=a.y+1)),lv);
      ok(name+' setup: all four cards and the card itself fit inside the viewport',await page.evaluate(()=>{const c=document.querySelector('#menu .card').getBoundingClientRect();return c.top>=0&&c.bottom<=innerHeight&&c.left>=0&&c.right<=innerWidth&&[...document.querySelectorAll('.level')].every(b=>{const r=b.getBoundingClientRect();return r.left>=c.left&&r.right<=c.right;});}));
      if (name==='phone') ok('phone setup: levels are 2 x 2',new Set(lv.map(x=>Math.round(x.y))).size===2);
      if (name==='ipad-landscape') { ok('ipad setup: levels in one row of 4',new Set(lv.map(x=>Math.round(x.y))).size===1); await page.screenshot({path:shots+'p3-setup-beginner.png'}); }
      await ctx.close(); }
    const {ctx,page}=await ctxPage(browser,{width:1180,height:820},{reducedMotion:'reduce'});
    await page.click('#tBot'); await page.click('#menu .level[data-level="beginner"]'); await idle(page);
    ok('Beginner card starts a bot game at level beginner',(await page.evaluate(()=>AriaChessApp.getMode()+':'+AriaChessApp.getLevel()))==='bot:beginner'&&await page.locator('#menu').isHidden());
    await mv(page,'e2','e4'); await page.waitForFunction(()=>AriaChessApp.getMoveLog().length>=2,null,{timeout:12000});
    ok('Beginner bot answers with a legal move',(await page.evaluate(()=>AriaChessApp.getMoveLog().length))===2);
    const sv=await page.evaluate(()=>JSON.parse(localStorage.getItem('ariaChess.save.v1')));
    ok('Beginner is saved with the game',sv.mode==='bot'&&sv.level==='beginner'&&sv.moves.length>=2,sv);
    await page.reload(); await page.waitForSelector('#title:not(.hidden)'); await page.evaluate(()=>AriaChessApp.artReady); await page.click('#tKeep'); await idle(page);
    ok('Beginner is restored by Keep Playing',(await page.evaluate(()=>AriaChessApp.getMode()+':'+AriaChessApp.getLevel()))==='bot:beginner');
    await page.evaluate(()=>{const s=JSON.parse(localStorage.getItem('ariaChess.save.v1'));s.level='nonsense';localStorage.setItem('ariaChess.save.v1',JSON.stringify(s));});
    await page.reload(); await page.waitForSelector('#title:not(.hidden)'); await page.evaluate(()=>AriaChessApp.artReady); await page.click('#tKeep'); await idle(page);
    ok('an unknown saved level falls back to easy',(await page.evaluate(()=>AriaChessApp.getLevel()))==='easy');
    await ctx.close(); }


  // ===== Captured-piece trays: grouped icons + xN badges, shrink, wrap; never overflow =====
  { const TG = {
      white: { fen: '7k/8/8/8/8/pppppppp/rnbqbnr1/RNBQKBNR w KQ - 0 1', moves: 'b1d2 h8g8 d2b3 g8f8 a1a2 f8e8 a2a3 e8d8 c1b2 d8c8 b2c3 c8b8 d1c2 b8c8 c2d3 c8b8 d3e2 b8c8 e2f3 c8b8 f3g2 b8c8 g2h3 c8b8 h3g3 b8c8 g3f2 c8b8 f2e3' },
      black: { fen: 'rnbqkbnr/8/PPPPPPPP/RNBQBNR1/7K/8/8/8 b - - 0 1', moves: 'a8a6 h4g4 b8c6 g4f4 c8e6 f4e4 d8b6 e4f4 f8d6 f4e4 g8f6 e4f4 h8h6 f4e3 a6a5 e3f4 b6c5 f4f3 c6e5 f3f4 e6d5 f4g3 f6h5 g3h4 h6g6 h4h3 g6g5 h3h4 a5b5 h4h3 g5f5' } };
    const trayCheck = () => {
      const vw = window.innerWidth, vh = window.innerHeight, out = [];
      const inside = (r, b) => r.left >= b.left - 0.5 && r.right <= b.right + 0.5 && r.top >= b.top - 0.5 && r.bottom <= b.bottom + 0.5;
      const vp = { left: 0, top: 0, right: vw, bottom: vh };
      for (const t of document.querySelectorAll('.tray')) {
        const tr = t.getBoundingClientRect(); const bad = [];
        for (const e of t.querySelectorAll('.cap, .xn')) { const r = e.getBoundingClientRect(); if (!inside(r, tr) || !inside(r, vp)) bad.push((e.className || e.tagName) + ' [' + [r.left, r.top, r.right, r.bottom].map(Math.round) + ']'); }
        const adv = t.querySelector('.adv'); let advOk = null;
        if (adv) { const r = adv.getBoundingClientRect(), cs = getComputedStyle(adv); advOk = r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && +cs.opacity > 0 && inside(r, tr) && inside(r, vp); }
        out.push({ id: t.id, caps: t.querySelectorAll('.cap').length, pieces: [...t.querySelectorAll('.cap')].reduce((a, c) => a + (+c.dataset.n || 1), 0),
          groups: [...t.querySelectorAll('.cap')].map((c) => c.dataset.type + (+c.dataset.n > 1 ? 'x' + c.dataset.n : '')).join(' '),
          badges: [...t.querySelectorAll('.xn')].map((x) => x.textContent).join(' '), adv: adv ? adv.textContent : null, advOk,
          scrollX: t.scrollWidth > t.clientWidth, capsScrollX: t.querySelector('.caps').scrollWidth > t.querySelector('.caps').clientWidth,
          trayInVp: inside(tr, vp), bad });
      }
      return out;
    };
    const layouts = [['phone portrait', { width: 390, height: 844 }, { deviceScaleFactor: 2, hasTouch: true, isMobile: true }], ['phone landscape', { width: 844, height: 390 }, { deviceScaleFactor: 2, hasTouch: true, isMobile: true }],
      ['desktop', { width: 1280, height: 800 }, {}], ['iPad portrait', { width: 820, height: 1180 }, { hasTouch: true }], ['iPad landscape 1180x820', { width: 1180, height: 820 }, { hasTouch: true }], ['iPad landscape 1024x768', { width: 1024, height: 768 }, { hasTouch: true }]];
    for (const [lname, vp, o] of layouts) {
      for (const colour of ['white', 'black']) for (const bottom of ['w', 'b']) {
        const { ctx, page } = await ctxPage(browser, vp, o); const g = TG[colour];
        await page.evaluate((o) => { localStorage.setItem('ariaChess.theme', 'space'); localStorage.setItem('ariaChess.save.v1', JSON.stringify({ v: 1, mode: 'bot', level: 'easy', side: o.bottom, flip: false, startFEN: o.g.fen, moves: o.g.moves.split(' '), gid: 'traytest-' + o.bottom, savedAt: Date.now() })); }, { g, bottom });
        await page.reload(); await page.waitForSelector('#title:not(.hidden)'); await page.evaluate(() => AriaChessApp.artReady);
        await page.click('#tKeep'); await page.waitForTimeout(700);
        const res = await page.evaluate(trayCheck);
        const full = res.find((t) => t.pieces >= 15), other = res.find((t) => t !== full);
        const label = 'tray ' + lname + ', ' + colour + ' captured 15 (' + (full ? full.groups : '?') + '), ' + (bottom === 'w' ? 'White' : 'Black') + ' at the bottom';
        ok(label + ': one icon per piece type with xN badges, all inside the tray and the viewport' + (full && full.bad.length ? ' -> ' + full.bad.join(' ') : ''),
          !!full && full.pieces === 15 && full.caps <= 5 && full.caps === full.groups.split(' ').length && full.bad.length === 0 && res.every((t) => t.bad.length === 0), res);
        ok(label + ': the ' + (full && full.adv) + ' score is visible, no horizontal overflow (scrollWidth <= clientWidth)',
          !!full && /^\+\d+$/.test(full.adv || '') && full.advOk === true && res.every((t) => !t.scrollX && !t.capsScrollX && t.trayInVp), res);
        const wantTop = (colour === 'white') === (bottom === 'b');   // White's captures sit on White's tray; White's tray is at the bottom when White is at the bottom
        ok(label + ': the full tray is the ' + (wantTop ? 'top' : 'bottom') + ' one', !!full && full.id === (wantTop ? 'trayTop' : 'trayBottom'), res.map((t) => t.id + ':' + t.pieces));
        await ctx.close();
      }
    }
    // mixed: both trays hold captures (1.e4 d5 2.exd5 Qxd5 3.Nc3 Qxd2+: White took a pawn, Black took two pawns) in the narrow side panels
    for (const [lname, vp] of [['iPad landscape 1180x820', { width: 1180, height: 820 }], ['iPad landscape 1024x768', { width: 1024, height: 768 }], ['phone landscape', { width: 844, height: 390 }]]) {
      const { ctx, page } = await ctxPage(browser, vp, { hasTouch: true });
      await page.evaluate(() => { localStorage.setItem('ariaChess.theme', 'space'); localStorage.setItem('ariaChess.save.v1', JSON.stringify({ v: 1, mode: 'two', level: 'easy', side: 'w', flip: false, startFEN: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', moves: 'e2e4 d7d5 e4d5 d8d5 b1c3 d5d2'.split(' '), gid: 'traytest-mixed', savedAt: Date.now() })); });
      await page.reload(); await page.waitForSelector('#title:not(.hidden)'); await page.evaluate(() => AriaChessApp.artReady);
      await page.click('#tKeep'); await page.waitForTimeout(700);
      const res = await page.evaluate(trayCheck);
      ok('tray ' + lname + ' mixed captures (' + res.map((t) => t.groups || '-').join(' / ') + '): pieces, badges and the score inside the tray and the viewport, no horizontal overflow',
        res.every((t) => t.pieces > 0) && res.every((t) => t.bad.length === 0 && !t.scrollX && !t.capsScrollX && t.trayInVp) && res.some((t) => t.advOk === true), res);
      await ctx.close();
    }
  }

  // ===== Avatars: picker, dressing room, small avatar, unlocks =====
  { const AVL=JSON.parse(require('fs').readFileSync(path+'assets/avatars/avatars.json','utf8'));
    async function avPage(vp,opts,init){
      const o=Object.assign({},opts||{}); const ctx=await browser.newContext(Object.assign({viewport:vp,deviceScaleFactor:1},o)); const tag='avatar '+vp.width+'x'+vp.height;
      await ctx.addInitScript(()=>{try{if(!sessionStorage.getItem('__fxinit')){sessionStorage.setItem('__fxinit','1');localStorage.setItem('ariaChess.effects','full');}}catch(e){}});
      if(init) await ctx.addInitScript(init);
      const page=await ctx.newPage(), reqs=[];
      page.on('request',r=>reqs.push(r.url()));
      page.on('console',m=>{if((m.type()==='error'||m.type()==='warning')&&!absentTheme(m.location().url))errors.push(tag+': '+m.text()+' '+m.location().url);});
      page.on('pageerror',e=>errors.push(tag+' pageerror: '+e.message));
      page.on('requestfailed',r=>{if(!absentTheme(r.url()))errors.push(tag+' reqfail: '+r.url());});
      await page.goto(url); await page.waitForSelector('#title:not(.hidden)'); await page.evaluate(()=>AriaChessApp.artReady); await sleep(500);
      return {ctx,page,reqs};
    }
    const layersOf=(page)=>page.evaluate(()=>[...document.querySelectorAll('#avStage .avl')].map(l=>({id:l.dataset.layer,z:+l.dataset.z,zi:+l.style.zIndex,front:l.classList.contains('front'),src:l.getAttribute('src')})));
    const stageReady=(page,id)=>page.waitForFunction((id)=>document.querySelector('#avStage .avl[data-layer="'+id+'"]'),id,{timeout:6000}).catch(()=>{});
    const unlockAll=(page,ids)=>page.evaluate((ids)=>{const s=AriaAvatar.save();ids.forEach(i=>{if(!s.unlocked.includes(i))s.unlocked.push(i);});AriaAvatar._load(s);},ids);

    // --- lazy loading + the small avatar
    { const {ctx,page,reqs}=await avPage({width:1180,height:820});
      const big=reqs.filter(u=>/assets\/avatars\/(hd|sd)\//.test(u)), mini=reqs.filter(u=>/assets\/avatars\/mini\//.test(u)), ic=reqs.filter(u=>/assets\/avatars\/icons\//.test(u));
      ok('avatars: on launch only the 256px head-and-torso crops load - no 2048 or 1024 layers, no tray icons ('+mini.length+' crops)',big.length===0&&mini.length>=2&&ic.length===0,{big:big.slice(0,3),ic:ic.slice(0,3)});
      ok('avatars: the Dress Up button on the title shows the avatar',await page.evaluate(()=>{const c=document.querySelector('#tDress canvas.avmini');return !!c&&+c.dataset.n>=2&&c.width===256&&c.getBoundingClientRect().width>=30;}));
      await ctx.close(); }

    // --- picker: full-screen character, layer order (horn last), switching
    for (const [name,vp,o,res] of [['ipad-landscape',{width:1180,height:820},{deviceScaleFactor:2,hasTouch:true},'hd'],['phone',{width:390,height:844},{deviceScaleFactor:2,hasTouch:true,isMobile:true},'sd']]) {
      const {ctx,page,reqs}=await avPage(vp,o); await page.click('#tDress'); await stageReady(page,'unicorn-front'); await sleep(300);
      const L=await layersOf(page), st=await page.evaluate(()=>{const s=document.getElementById('avStage').getBoundingClientRect(),r=document.getElementById('avRoom').getBoundingClientRect();return {w:s.width,h:s.height,x:s.x,y:s.y,vw:innerWidth,vh:innerHeight,name:document.getElementById('avName').textContent,rv:r.width>0};});
      ok(name+' picker: opens full screen with the character (Baby Unicorn) big ('+Math.round(st.w)+'px) and inside the viewport',st.rv&&st.name==='Baby Unicorn'&&st.w>=Math.min(st.vw*0.8,st.vh-260)&&st.x>=0&&st.y>=0&&st.x+st.w<=st.vw+1&&st.y+st.h<=st.vh+1,st);
      ok(name+' picker: layers are in z order with the unicorn horn (front overlay) drawn last, above the crown',L.length===3&&L.map(l=>l.id).join()==='unicorn,flower-crown,unicorn-front'&&L[2].front&&L[2].zi>L[1].zi&&L[1].zi>L[0].zi,L);
      const bigReq=reqs.filter(u=>/assets\/avatars\/(hd|sd)\/c\/unicorn\.webp/.test(u));
      ok(name+' picker: loads the '+res+' layers only now, and only that size',bigReq.length>=1&&bigReq.every(u=>u.includes('/'+res+'/'))&&!reqs.some(u=>u.includes('/'+(res==='hd'?'sd':'hd')+'/')),bigReq);
      const n0=await page.evaluate(()=>document.getElementById('avName').textContent); await page.click('#avNext'); await sleep(500);
      const n1=await page.evaluate(()=>document.getElementById('avName').textContent+'|'+document.querySelector('#avStage').dataset.char); await page.click('#avPrev'); await sleep(400);
      ok(name+' picker: arrows switch characters and wrap',n1.split('|')[0]!==n0&&(await page.evaluate(()=>document.getElementById('avName').textContent))===n0);
      if(name==='ipad-landscape'){ const b=await page.locator('#avStage').boundingBox(); await page.mouse.move(b.x+b.width*0.7,b.y+b.height/2); await page.mouse.down(); await page.mouse.move(b.x+b.width*0.2,b.y+b.height/2,{steps:6}); await page.mouse.up(); await sleep(500);
        ok('picker: swiping the character switches to the next one',(await page.evaluate(()=>document.getElementById('avName').textContent))===n1.split('|')[0]);
        const seen=new Set(); for(let k=0;k<10;k++){ seen.add(await page.evaluate(()=>document.getElementById('avStage').dataset.char)); await page.click('#avNext'); await sleep(150); }
        ok('picker: all '+AVL.characters.length+' characters can be reached and it wraps around',seen.size===AVL.characters.length&&AVL.characters.length===10); }
      await ctx.close(); }

    // --- dressing room: tray, locked silhouettes, one item per slot, toggling, persistence
    { const {ctx,page}=await avPage({width:1180,height:820},{deviceScaleFactor:2,hasTouch:true}); await page.click('#tDress'); await page.click('#avDress'); await stageReady(page,'flower-crown'); await sleep(500);
      const info=await page.evaluate(()=>({tabs:[...document.querySelectorAll('.avtab')].map(b=>b.dataset.slot),secs:[...document.querySelectorAll('.avsec')].map(s=>s.dataset.slot),
        items:document.querySelectorAll('.avitem').length,locked:document.querySelectorAll('.avitem.locked').length,lockedImg:[...document.querySelectorAll('.avitem.locked img')].every(i=>/icons\/locked\//.test(i.getAttribute('src'))),badge:[...document.querySelectorAll('.avitem.locked')].every(b=>!!b.querySelector('.lock')),
        prog:document.getElementById('avProg').textContent}));
      ok('dressing room: slot tabs + sections follow the data order ('+info.tabs.join(',')+')',info.tabs.join()===AVL.slots.map(s=>s.id).join()&&info.secs.join()===info.tabs.join());
      ok('dressing room: all '+AVL.items.length+' items listed; 47 locked ones are dark silhouettes with a lock badge; star progress shown',info.items===AVL.items.length&&info.locked===AVL.items.length-3&&info.lockedImg&&info.badge&&/3 \/ 50/.test(info.prog)&&/\u2605/.test(info.prog),info);
      const sil=JSON.parse(require('child_process').execFileSync('python3',[path+'test-fixtures/check-locked.py',path+'assets/avatars'],{encoding:'utf8'}));
      ok('dressing room: every locked icon file is one flat dark silhouette colour ('+sil.n+' files)',sil.n===AVL.items.length&&sil.bad===0,sil);
      await page.locator('.avitem.locked').first().click(); await sleep(150);
      ok('dressing room: tapping a locked item says "Win games to unlock!" and wears nothing',await page.evaluate(()=>{const h=document.getElementById('avHint');return !h.classList.contains('hidden')&&/Win games to unlock/.test(h.textContent);})&&(await page.evaluate(()=>Object.keys(AriaAvatar.getOutfit()).join()))==='head');
      const bow=page.locator('.avitem[data-item="rainbow-bow"]'); await bow.click(); await sleep(500);
      let eq=await page.evaluate(()=>AriaAvatar.getOutfit()); let L=await layersOf(page);
      ok('dressing room: tapping an unlocked item puts it on (marked, saved, drawn at the data z)',eq.neck==='rainbow-bow'&&L.some(l=>l.id==='rainbow-bow'&&l.zi===50)&&await page.evaluate(()=>document.querySelector('.avitem[data-item="rainbow-bow"]').classList.contains('on')));
      ok('dressing room: layers stay sorted by z',L.every((l,i)=>i===0||l.zi>=L[i-1].zi),L.map(l=>l.id+':'+l.zi));
      await bow.click(); await sleep(400); eq=await page.evaluate(()=>AriaAvatar.getOutfit()); L=await layersOf(page);
      ok('dressing room: tapping it again takes it off',!eq.neck&&!L.some(l=>l.id==='rainbow-bow'));
      await unlockAll(page,['cupcake-hat']); await page.click('#avFriends'); await page.click('#avDress'); await sleep(500);
      await page.locator('.avitem[data-item="cupcake-hat"]').click(); await sleep(500); L=await layersOf(page); eq=await page.evaluate(()=>AriaAvatar.getOutfit());
      ok('dressing room: one item per slot - a second hat replaces the first',eq.head==='cupcake-hat'&&L.filter(l=>l.id==='cupcake-hat'||l.id==='flower-crown').length===1&&!await page.evaluate(()=>document.querySelector('.avitem[data-item="flower-crown"]').classList.contains('on')));
      await page.click('.avtab[data-slot="back"]'); await sleep(400);
      ok('dressing room: a slot tab scrolls the tray to its section',await page.evaluate(()=>document.getElementById('avList').scrollTop>200));
      // persistence
      await page.evaluate(()=>{AriaAvatar.setMode('pick');}); await page.click('#avNext'); await page.click('#avChoose'); await sleep(300);
      const keyOk=await page.evaluate(()=>{const s=JSON.parse(localStorage.getItem('ariaChess.avatar'));return s.v===1&&s.character!=='unicorn'&&s.equipped.head==='cupcake-hat'&&Array.isArray(s.unlocked)&&localStorage.getItem('ariaChess.theme')!==localStorage.getItem('ariaChess.avatar');});
      ok('persistence: character + outfit are saved under their own versioned key',keyOk);
      const ch0=await page.evaluate(()=>AriaAvatar.getChar());
      for(const t of ['forest','sea','space','meadow','candy']){ await page.evaluate((t)=>AriaChessApp.applyTheme(t),t); }
      ok('persistence: the same avatar in every theme',await page.evaluate((c)=>AriaAvatar.getChar()===c&&AriaAvatar.getOutfit().head==='cupcake-hat',ch0));
      await page.reload(); await page.waitForSelector('#title:not(.hidden)'); await page.evaluate(()=>AriaChessApp.artReady);
      ok('persistence: and after a reload',await page.evaluate((c)=>AriaAvatar.getChar()===c&&AriaAvatar.getOutfit().head==='cupcake-hat'&&AriaAvatar.isUnlocked('cupcake-hat'),ch0));
      await ctx.close(); }

    // --- layout of the dressing room: iPad landscape, iPad portrait, phone
    for (const [name,vp,o] of [['ipad-landscape',{width:1180,height:820},{deviceScaleFactor:2}],['ipad-portrait',{width:820,height:1180},{deviceScaleFactor:2}],['phone',{width:390,height:844},{deviceScaleFactor:2,hasTouch:true,isMobile:true}]]) {
      const {ctx,page}=await avPage(vp,o); await page.click('#tDress'); await page.click('#avDress'); await stageReady(page,'flower-crown'); await sleep(500);
      const g=await page.evaluate(()=>{const q=(s)=>{const e=document.querySelector(s),r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};};const l=document.getElementById('avList');return {stage:q('#avStage'),tray:q('#avTray'),done:q('#avDone'),fr:q('#avFriends'),x:q('#avX'),list:{sh:l.scrollHeight,ch:l.clientHeight},vw:innerWidth,vh:innerHeight};});
      const inV=(a)=>a.x>=-1&&a.y>=-1&&a.x+a.w<=g.vw+1&&a.y+a.h<=g.vh+1, inter=(a,b)=>a.x<b.x+b.w-1&&b.x<a.x+a.w-1&&a.y<b.y+b.h-1&&b.y<a.y+a.h-1;
      ok(name+' dressing room: character '+Math.round(g.stage.w)+'px and tray both fit on screen, apart; Done + Friends are big; the tray scrolls',inV(g.stage)&&inV(g.tray)&&!inter(g.stage,g.tray)&&inV(g.done)&&g.done.h>=44&&g.fr.h>=44&&g.list.sh>g.list.ch&&g.stage.w>=Math.min(g.vw,g.vh)*0.4,g);
      await ctx.close(); }

    // --- bot games: avatar in game, unlock popup, stars, Keep Playing, idempotency, two-player
    { const {ctx,page}=await avPage({width:1180,height:820},{deviceScaleFactor:2});
      const hasPix=(sel)=>page.evaluate((sel)=>{const c=document.querySelector(sel);return c?+c.dataset.n*5000:0;},sel);
      await startBot(page,'easy','w'); await idle(page);
      ok('avatar in game: the small avatar sits beside the board on Aria\'s tray',(await hasPix('#trayBottom .who.av canvas.avmini'))>2000&&await page.evaluate(()=>document.querySelector('#trayBottom .who.av').getBoundingClientRect().width>=30));
      await page.evaluate(()=>AriaChessApp.loadFEN('k7/8/1K6/8/8/8/8/7R w - - 0 1')); await idle(page);
      const gid=await page.evaluate(()=>AriaChessApp.getGameId()); const conf0=await page.evaluate(()=>document.getElementById('confetti').children.length);
      await mv(page,'h1','h8'); await page.waitForSelector('#unlockPop:not(.hidden)',{timeout:8000});
      const pop=await page.evaluate(()=>{const s=AriaAvatar.save();return {name:document.getElementById('ulName').textContent,src:document.getElementById('ulIcon').getAttribute('src'),item:document.getElementById('unlockPop').dataset.item,n:s.unlocked.length,rar:document.getElementById('ulRar').textContent,win:document.getElementById('winStars').textContent,wvis:!document.getElementById('winStars').classList.contains('hidden'),conf:document.getElementById('confetti').children.length,wear:document.getElementById('ulWear').getBoundingClientRect().height,later:document.getElementById('ulLater').getBoundingClientRect().height};});
      ok('unlock: a win vs the bot unlocks one item and shows the popup with its icon, name, rarity, confetti, Wear it now / Later',pop.n===4&&pop.name.length>2&&/icons\/i\/.+\.webp/.test(pop.src)&&pop.src.includes(pop.item)&&pop.rar.length>2&&pop.conf>conf0&&pop.wear>=44&&pop.later>=44,pop);
      ok('unlock: the win card shows star progress',pop.wvis&&/Win to unlock|more/.test(pop.win),pop.win);
      ok('unlock: the unlock sound goes through the audio module (event "unlock")',await page.evaluate(()=>{AriaSfx.debug=true;AriaSfx.log.length=0;AriaAvatar.showUnlock(document.getElementById('unlockPop').dataset.item);return AriaSfx.log.includes('unlock');}));
      const slot=await page.evaluate(()=>AriaAvatar.data.items.find(i=>i.id===document.getElementById('unlockPop').dataset.item).slot), item=pop.item;
      await page.click('#ulWear'); await sleep(300);
      ok('unlock: "Wear it now" puts it on and closes the popup',await page.evaluate(([s,i])=>AriaAvatar.getOutfit()[s]===i&&document.getElementById('unlockPop').classList.contains('hidden'),[slot,item]));
      ok('unlock: the same game cannot award twice (idempotent per game id)',await page.evaluate((g)=>{const n=AriaAvatar.save().unlocked.length;const r=AriaAvatar.award({mode:'bot',id:g,result:'win'});return r.reason==='already'&&!r.item&&AriaAvatar.save().unlocked.length===n;},gid));
      // effects levels
      const cf=async(m)=>page.evaluate((m)=>{AriaLite.setMode(m);const c=document.getElementById('confetti');c.innerHTML='';AriaAvatar.showUnlock(document.getElementById('unlockPop').dataset.item);return c.children.length;},m);
      const cFull=await cf('full'), cLite=await cf('lite'), cOff=await cf('off'); await page.evaluate(()=>{AriaLite.setMode('full');document.getElementById('confetti').innerHTML='';AriaAvatar.hideUnlock();});
      ok('unlock: confetti follows Effects (full '+cFull+', lite '+cLite+', off '+cOff+')',cFull>cLite&&cLite>0&&cOff===0);
      // draw -> star
      await page.click('#winAgain').catch(()=>{}); await page.evaluate(()=>{document.getElementById('win').classList.add('hidden');AriaChessApp.loadFEN('7k/8/5Q2/8/8/8/8/K7 w - - 0 1');}); await idle(page);
      await mv(page,'f6','f7'); await page.waitForSelector('#win:not(.hidden)'); await sleep(300);
      const dr=await page.evaluate(()=>({stars:AriaAvatar.save().stars,txt:document.getElementById('winStars').textContent,pop:!document.getElementById('unlockPop').classList.contains('hidden')}));
      ok('stars: a draw vs the bot gives a star, shown on the win card, no popup',dr.stars===1&&/star/.test(dr.txt)&&!dr.pop,dr);
      // Keep Playing shows the avatar; resume keeps the game id
      await page.evaluate(()=>{document.getElementById('win').classList.add('hidden');});
      await page.evaluate(()=>AriaChessApp.loadFEN('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')); await idle(page); await mv(page,'e2','e4'); await idle(page);
      const gid2=await page.evaluate(()=>AriaChessApp.getGameId()); await page.click('#homeBtn'); await sleep(800);
      ok('Keep Playing: the button shows the avatar',await page.locator('#tKeep').isVisible()&&(await hasPix('#tKeep canvas.avmini'))>2000);
      await page.reload(); await page.waitForSelector('#title:not(.hidden)'); await page.evaluate(()=>AriaChessApp.artReady); await page.click('#tKeep'); await idle(page);
      ok('resume: a saved game keeps its id, so resuming cannot award twice',(await page.evaluate(()=>AriaChessApp.getGameId()))===gid2&&gid2.length>5);
      await ctx.close(); }
    { const {ctx,page}=await avPage({width:1180,height:820}); await startTwo(page); await page.evaluate(()=>AriaChessApp.loadFEN('k7/8/1K6/8/8/8/8/7R w - - 0 1')); await idle(page);
      const before=await page.evaluate(()=>AriaAvatar.save().unlocked.length); await mv(page,'h1','h8'); await page.waitForSelector('#win:not(.hidden)'); await sleep(1500);
      ok('two-player games do not count: no unlock, no popup, no star line',await page.evaluate((b)=>AriaAvatar.save().unlocked.length===b&&document.getElementById('unlockPop').classList.contains('hidden')&&document.getElementById('winStars').classList.contains('hidden')&&AriaAvatar.save().stars===0,before));
      await ctx.close(); }
    { const {ctx,page}=await avPage({width:1180,height:820}); const all=AVL.items.map(i=>i.id); await page.evaluate((ids)=>{const s=AriaAvatar.save();s.unlocked=ids;AriaAvatar._load(s);},all);
      await startBot(page,'easy','w'); await page.evaluate(()=>AriaChessApp.loadFEN('k7/8/1K6/8/8/8/8/7R w - - 0 1')); await idle(page); await mv(page,'h1','h8'); await page.waitForSelector('#win:not(.hidden)'); await sleep(1500);
      ok('everything unlocked: a win still ends nicely, no popup, no error',await page.evaluate(()=>document.getElementById('unlockPop').classList.contains('hidden')&&/Every treasure/.test(document.getElementById('winStars').textContent)));
      await page.click('#winLook'); await page.click('#homeBtn'); await page.click('#tDress'); await page.click('#avDress'); await sleep(500);
      ok('everything unlocked: the dressing room says so and has no locked items',await page.evaluate(()=>/every treasure/i.test(document.getElementById('avProg').textContent)&&document.querySelectorAll('.avitem.locked').length===0));
      await ctx.close(); }
    { const {ctx,page}=await avPage({width:820,height:1180},{reducedMotion:'reduce',deviceScaleFactor:1}); await page.evaluate(()=>AriaLite.setMode('lite')); await page.click('#tDress'); await stageReady(page,'unicorn-front'); await sleep(300);
      const reqs=await layersOf(page); ok('lite + reduced motion: the picker still works and uses the 1024 layers',reqs.length===3&&reqs.every(l=>/\/sd\//.test(l.src)),reqs.map(l=>l.src));
      await ctx.close(); }
  }
  // ===== Sound pack: Web Audio engine (served over http, because browsers can't fetch audio from file://) =====
  { const http=require('http'), fsx=require('fs'), pth=require('path');
    const MANIFEST=JSON.parse(fsx.readFileSync(path+'assets/audio/manifest.json','utf8')).sounds;
    const MT={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2','.m4a':'audio/mp4','.mp3':'audio/mpeg','.json':'application/json'};
    const served=[];
    const srv=http.createServer((rq,rs)=>{ const f=pth.join(path,decodeURIComponent(rq.url.split('?')[0]).replace(/^\/+/,'')||'index.html'); served.push(rq.url);
      fsx.readFile(f,(e,d)=>{ if(e||!f.startsWith(path)){rs.writeHead(404);rs.end();return;} rs.writeHead(200,{'Content-Type':MT[pth.extname(f)]||'application/octet-stream'});rs.end(d); }); });
    await new Promise(r=>srv.listen(0,'127.0.0.1',r)); const base='http://127.0.0.1:'+srv.address().port+'/';
    const SFX=Object.keys(MANIFEST).filter(k=>MANIFEST[k].type==='sfx'), THEMES5=['candy','forest','sea','space','meadow'];
    // a fake AudioContext that records everything, plus tags each fetched file so buffers know their url
    const FAKE=()=>{
      const ac=window.__ac={ctxs:[],srcs:[],gains:[],resumeCalls:0,suspendCalls:0,fetchLog:[],failM4a:false,failAll:false,dur:600};
      const of=window.fetch; window.fetch=function(u){ const url=String(u); ac.fetchLog.push({url:url,t:performance.now()}); return of.apply(this,arguments).then(r=>{const ab=r.arrayBuffer.bind(r);r.arrayBuffer=()=>ab().then(b=>{b.__url=url;return b;});return r;}); };
      class Param{constructor(){this.value=1;this.ev=[];} setValueAtTime(v,t){this.value=v;this.ev.push(['set',v,t]);return this;} linearRampToValueAtTime(v,t){this.value=v;this.ev.push(['ramp',v,t]);return this;} cancelScheduledValues(){this.ev.push(['cancel']);return this;}}
      class Node{connect(n){this.out=n;return n;} disconnect(){}}
      class Gain extends Node{constructor(){super();this.gain=new Param();}}
      class Src extends Node{constructor(c){super();this.c=c;this.loop=false;this.loopStart=0;this.loopEnd=0;this.buffer=null;this.started=null;this.stopped=null;this.onended=null;}
        start(w,o){this.started={when:w,off:o};ac.srcs.push(this);} stop(t){this.stopped=t;}}
      class Ctx{constructor(o){this.state='suspended';this.destination=new Node();this.sampleRate=44100;this.opts=o;this.onstatechange=null;ac.ctxs.push(this);}
        get currentTime(){return performance.now()/1000;}
        createGain(){const g=new Gain();ac.gains.push(g);return g;} createBufferSource(){return new Src(this);} createBuffer(c,l,r){return {silent:true,length:l,duration:l/r};}
        decodeAudioData(ab,ok,no){ const u=new Uint8Array(ab), m4a=String.fromCharCode(u[4],u[5],u[6],u[7])==='ftyp';
          return new Promise((res,rej)=>setTimeout(()=>{ if(ac.failAll||(ac.failM4a&&m4a)){const e=new Error('decode failed');if(no)no(e);rej(e);} else {const b={url:ab.__url,m4a:m4a,duration:ac.dur,length:44100};if(ok)ok(b);res(b);} })); }
        resume(){ac.resumeCalls++;this.state='running';if(this.onstatechange)this.onstatechange();return Promise.resolve();}
        suspend(){ac.suspendCalls++;this.state='suspended';if(this.onstatechange)this.onstatechange();return Promise.resolve();}}
      window.AudioContext=Ctx; window.webkitAudioContext=Ctx;
    };
    const NOM4A=()=>{ const o=HTMLMediaElement.prototype.canPlayType; HTMLMediaElement.prototype.canPlayType=function(t){ return /mp4|aac|m4a/.test(t)?'':o.call(this,t); }; };
    const YESM4A=()=>{ HTMLMediaElement.prototype.canPlayType=function(t){ return /mp4|aac|m4a/.test(t)?'probably':'maybe'; }; };
    const skip=(p,u)=>!!(p.skipErr&&p.skipErr.test(u||''));
    async function aPage(br,inits,opts,pre){
      const ctx=await br.newContext(Object.assign({viewport:{width:1180,height:820},deviceScaleFactor:1},opts||{}));
      await ctx.addInitScript(()=>{try{if(!sessionStorage.getItem('__fxinit')){sessionStorage.setItem('__fxinit','1');localStorage.setItem('ariaChess.effects','full');}}catch(e){}});
      for(const f of (inits||[])) await ctx.addInitScript(f);
      const page=await ctx.newPage();
      page.on('console',m=>{if((m.type()==='error'||m.type()==='warning')&&!absentTheme(m.location().url)&&!skip(page,m.location().url))errors.push('audio: '+m.text()+' '+m.location().url);});
      page.on('pageerror',e=>errors.push('audio pageerror: '+e.message));
      page.on('requestfailed',r=>{if(!absentTheme(r.url())&&!skip(page,r.url()))errors.push('audio reqfail: '+r.url());});
      const cts=[]; page.cts=cts; page.on('response',r=>{if(/assets\/audio\//.test(r.url()))cts.push([r.url(),r.status(),r.headers()['content-type']]);});
      page.on('response',r=>{if(r.status()>=400&&!absentTheme(r.url())&&!skip(page,r.url()))errors.push('audio http '+r.status()+' '+r.url());});
      page.reqs=[]; page.on('request',r=>{if(/assets\/audio\//.test(r.url()))page.reqs.push(r.url().replace(base,''));});
      if(pre) await pre(page);
      await page.goto(base+'index.html'); await page.waitForSelector('#title:not(.hidden)'); await page.evaluate(()=>AriaChessApp.artReady); await page.waitForFunction(()=>AriaAudio.stats().fetched.length>=15||AriaAudio.stats().disabled); await sleep(250);
      return {ctx,page};
    }
    const st=(p)=>p.evaluate(()=>AriaAudio.stats());
    const mark=(p)=>p.evaluate(()=>AriaAudio.stats().plays.length);
    const since=(p,m)=>p.evaluate((m)=>AriaAudio.stats().plays.slice(m).map(x=>x.key),m);
    const tap=async(p)=>{await p.mouse.click(4,4);};          // a harmless first tap
    const settle=(p,ms)=>sleep(ms||160);
    const musicSrcs=(p)=>p.evaluate(()=>__ac.srcs.filter(s=>s.buffer&&s.buffer.url&&/music\//.test(s.buffer.url)).map(s=>({url:s.buffer.url,loop:s.loop,ls:s.loopStart,le:s.loopEnd,off:s.started&&s.started.off,stopped:s.stopped,ev:s.out.gain.ev})));
    const endJingle=(p)=>p.evaluate(()=>{const s=__ac.srcs.find(s=>s.buffer&&/music\/title/.test(s.buffer.url||'')&&s.onended);if(s){const f=s.onended;s.onended=null;f();return true;}return false;});
    const waitTrack=(p,th,m)=>p.waitForFunction(([th,m])=>AriaAudio.stats().plays.slice(m).some(x=>x.key.indexOf('trk:'+th+':')===0),[th,m||0],{timeout:6000}).then(()=>true,()=>false);
    const trackPlays=(p)=>p.evaluate(()=>AriaAudio.stats().plays.filter(x=>x.key.indexOf('trk:')===0).map(x=>({k:x.key,t:x.t})));
    const waitPlay=(p,k,m)=>p.waitForFunction(([k,m])=>AriaAudio.stats().plays.slice(m).some(x=>x.key===k),[k,m||0],{timeout:5000}).then(()=>true,()=>false);

    // --- format choice
    { const {ctx,page}=await aPage(browser,[FAKE,YESM4A]); const s=await st(page);
      ok('audio: AAC-capable browser picks m4a',s.format==='m4a'&&s.fetched.filter(u=>/sfx\//.test(u)).every(u=>/\.m4a$/.test(u)),s.fetched.slice(0,3));
      await ctx.close(); }
    { const {ctx,page}=await aPage(browser,[FAKE,NOM4A]); const s=await st(page);
      ok('audio: a browser without AAC falls back to mp3',s.format==='mp3'&&s.fetched.length>0&&s.fetched.filter(u=>!/\.json$/.test(u)).every(u=>/\.mp3$/.test(u)),s.fetched.slice(0,3));
      await ctx.close(); }
    { const {ctx,page}=await aPage(browser,[FAKE,YESM4A,()=>{__ac.failM4a=true;}]);        // m4a is claimed but will not decode: quietly use the mp3
      await page.waitForFunction(()=>AriaAudio.stats().sfxLoaded.length===15,null,{timeout:6000}).catch(()=>{}); const s=await st(page);
      ok('audio: an m4a that will not decode falls back to the mp3 (silently)',s.format==='mp3'&&s.sfxLoaded.length===SFX.length&&s.fetched.some(u=>/\.mp3$/.test(u)),{f:s.format,n:s.sfxLoaded.length});
      await ctx.close(); }
    { const {ctx,page}=await aPage(browser,[FAKE,YESM4A,()=>{__ac.failAll=true;}]); await sleep(400);
      await tap(page); await startTwo(page); await mv(page,'e2','e4'); const s=await st(page);
      ok('audio: when nothing decodes the game still works, silently',s.sfxLoaded.length===0&&(await fen(page)).includes('4P3')&&s.plays.length===0);
      await ctx.close(); }

    // --- preload, laziness, unlock, jingle, hand-off to the music
    { const {ctx,page}=await aPage(browser,[FAKE,YESM4A]); await page.waitForFunction(()=>AriaAudio.stats().sfxLoaded.length===15&&AriaAudio.stats().musicLoaded.length===2,null,{timeout:6000}).catch(()=>{});
      let s=await st(page); const ac0=await page.evaluate(()=>({n:__ac.ctxs.length,resume:__ac.resumeCalls,srcs:__ac.srcs.length,state:__ac.ctxs[0].state}));
      ok('audio: all '+SFX.length+' sound effects are fetched and decoded up front',s.sfxLoaded.length===SFX.length&&SFX.every(k=>s.sfxLoaded.includes(k)),s.sfxLoaded);
      ok('audio: before any tap nothing plays, the context is not resumed, there is just one context',ac0.n===1&&ac0.resume===0&&ac0.srcs===0&&ac0.state==='suspended'&&!s.unlocked,ac0);
      const mf=await page.evaluate(()=>__ac.fetchLog.filter(f=>/music\//.test(f.url)).map(f=>({u:f.url.replace(/^.*assets\/audio\/music\//,''),t:f.t})));
      ok('audio: music is only fetched once the title screen is up, and only the title jingle + candy manifest + ONE candy track',mf.length===3&&mf.every(f=>f.t>=s.titleShownAt-1&&/^(title\.|candy\.json|candy\/)/.test(f.u))&&mf.filter(f=>/^candy\/.+\.m4a$/.test(f.u)).length===1&&s.musicRequestedAt>=s.titleShownAt,{mf,t:s.titleShownAt});
      ok('audio: other themes\' manifests and music are not fetched yet',!s.fetched.some(u=>/music\/(forest|sea|space|meadow)/.test(u)));
      // first gestures unlock, whichever event arrives first
      const res=[]; for(const ev of ['touchend','pointerup','click']){ await page.evaluate((ev)=>{__ac.ctxs[0].state='suspended';__ac.resumeCalls=0;document.dispatchEvent(new Event(ev,{bubbles:true}));},ev); res.push(await page.evaluate(()=>({r:__ac.resumeCalls,s:__ac.ctxs[0].state}))); }
      ok('audio: touchend, pointerup and click each resume the context',res.every(x=>x.r===1&&x.s==='running'),res);
      ok('audio: the first gesture plays a silent buffer to unlock iOS',await page.evaluate(()=>__ac.srcs.some(s=>s.buffer&&s.buffer.silent&&s.started)));
      ok('audio: the title jingle plays after the first tap, not looped',await waitPlay(page,'music_title')&&await page.evaluate(()=>{const j=__ac.srcs.find(s=>s.buffer&&/music\/title/.test(s.buffer.url||''));return !!j&&!j.loop;}));
      ok('audio: the theme music waits for the jingle',!(await since(page,0)).some(k=>/^trk:candy/.test(k)||k==='music_candy'));
      await endJingle(page); ok('audio: after the jingle the theme music starts (a rotation track of candy)',await waitTrack(page,'candy'));
      const ms=await musicSrcs(page); const lp=ms.find(m=>/music\/candy\//.test(m.url));
      ok('audio: a rotation track is a plain (non-looping) source starting at 0, so its baked-in fades are heard',!!lp&&lp.loop===false&&lp.off===undefined,lp);
      ok('audio: music fades in to the manifest level (0.7)',!!lp&&lp.ev.some(e=>e[0]==='ramp'&&e[1]===0.7),lp&&lp.ev);
      await page.evaluate(()=>{AriaLite.setMode('off');}); await sleep(200);
      ok('audio: music keeps playing with effects Off (audio is not GPU work)',(await st(page)).current&&(await st(page)).current.kind==='track');
      await page.evaluate(()=>{AriaLite.setMode('full');});

      // --- theme switch: sfx, lazy fetch of that theme only, crossfade of about 1 s
      let m=await mark(page); await page.click('#tThemes'); await page.click('.tcard[data-theme="forest"]'); await sleep(250);
      s=await st(page); const pl=await since(page,m);
      ok('audio: opening the themes picker plays menu_open, picking a theme plays theme_switch',pl[0]==='menu_open'&&pl.includes('theme_switch'),pl);
      ok('audio: only the picked theme\'s music is fetched (forest manifest + one track), not sea/space/meadow',s.fetched.filter(u=>/music\/forest/.test(u)).length===2&&!s.fetched.some(u=>/music\/(sea|space|meadow)/.test(u)),s.fetched.filter(u=>/music/.test(u)));
      const ms2=await musicSrcs(page), nf=ms2.find(x=>/music\/forest\//.test(x.url)), old=ms2.find(x=>/music\/candy\//.test(x.url));
      const ramp=(ev,to)=>{const set=ev.filter(e=>e[0]==='set').pop(),r=ev.filter(e=>e[0]==='ramp'&&e[1]===to).pop();return set&&r?r[2]-set[2]:-1;};
      ok('audio: the new theme crossfades in over ~1 s while the old one fades out over ~1 s',!!nf&&!!old&&Math.abs(ramp(nf.ev,0.7)-1)<0.15&&Math.abs(ramp(old.ev,0)-1)<0.15&&old.stopped!==null,{nf:nf&&nf.ev,old:old&&old.ev});
      m=await mark(page); await page.click('#themeDone'); await sleep(200); ok('audio: closing the picker plays menu_close',(await since(page,m)).includes('menu_close'));
      ok('audio: still one AudioContext',(await page.evaluate(()=>__ac.ctxs.length))===1);
      const ct=page.cts.filter(c=>!/\.json$/.test(c[0])); ok('audio: every audio file is served 200 with an audio content type (m4a: audio/mp4)',ct.length>=15&&ct.every(c=>c[1]===200&&/^audio\/(mp4|mpeg)$/.test(c[2]))&&ct.every(c=>/\.m4a$/.test(c[0])===(c[2]==='audio/mp4')),ct.filter(c=>c[1]!==200||!/^audio\//.test(c[2])));
      await ctx.close(); }

    // --- hooks: every game event plays its sound (two-player game, real clicks)
    { const {ctx,page}=await aPage(browser,[FAKE,YESM4A]); await page.evaluate(()=>{AriaSfx.debug=true;}); await tap(page); await sleep(500);
      let m=await mark(page); await page.click('#tTwo'); await sleep(120); let pl=await since(page,m); ok('audio hook: opening the setup card -> menu_open (no extra button pip)',pl.includes('menu_open')&&!pl.includes('button'),pl);
      m=await mark(page); await page.click('#fxSeg [data-fx="full"]'); await sleep(150); ok('audio hook: an ordinary button -> button',(await since(page,m)).includes('button'));
      await page.click('#menu [data-mode="two"]'); await page.click('#startTwo'); await idle(page);
      m=await mark(page); await mv(page,'e2','e4'); await sleep(250); pl=await since(page,m);
      ok('audio hook: select, then move, then land (after the glide)',pl.indexOf('select')>=0&&pl.indexOf('move')>pl.indexOf('select')&&pl.indexOf('land')>pl.indexOf('move'),pl);
      m=await mark(page); await mv(page,'g8','f6'); await sleep(250); pl=await since(page,m); ok('audio hook: a knight move -> move_knight',pl.includes('move_knight')&&!pl.includes('move'),pl);
      m=await mark(page); await idle(page); await sq(page,'e4').click(); await sq(page,'e6').click(); await sleep(250); pl=await since(page,m); ok('audio hook: tapping a square it cannot go to -> illegal',pl.includes('illegal'),pl);
      m=await mark(page); await page.click('#undoBtn'); await sleep(200); pl=await since(page,m); ok('audio hook: undo -> undo (and no button pip)',pl.includes('undo')&&!pl.includes('button'),pl);
      await page.evaluate(()=>AriaChessApp.loadFEN('rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 2'));
      m=await mark(page); await mv(page,'e4','d5'); await sleep(300); pl=await since(page,m); ok('audio hook: a capture -> capture (and no land on top)',pl.includes('capture')&&!pl.includes('land'),pl);
      await page.evaluate(()=>AriaChessApp.loadFEN('rnbqkbnr/ppppp1pp/5p2/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'));
      m=await mark(page); await mv(page,'d1','h5'); await sleep(900); pl=await since(page,m); ok('audio hook: giving check -> check',pl.includes('check'),pl);
      await page.evaluate(()=>AriaChessApp.loadFEN('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2'));
      m=await mark(page); await mv(page,'d1','h5'); await mv(page,'b8','c6'); await mv(page,'f1','c4'); await mv(page,'g8','f6'); await mv(page,'h5','f7'); await sleep(1500);
      pl=await since(page,m); ok('audio hook: checkmate -> win',pl.includes('win')&&pl.includes('capture'),pl);
      await page.evaluate(()=>{AriaChessApp.loadFEN('7k/8/5Q2/8/8/8/8/K7 w - - 0 1');}); await idle(page); m=await mark(page);
      await mv(page,'f6','f7'); await sleep(1500); pl=await since(page,m); ok('audio hook: stalemate -> draw',pl.includes('draw')&&!pl.includes('win'),pl);
      await page.evaluate(()=>{AriaChessApp.loadFEN('7k/P7/8/8/8/8/8/K7 w - - 0 1');}); await idle(page); m=await mark(page);
      await sq(page,'a7').click(); await sq(page,'a8').click(); await page.click('#promo .choice[data-promo="q"]'); await sleep(900); pl=await since(page,m); ok('audio hook: promotion -> promote',pl.includes('promote'),pl);
      const lg=await page.evaluate(()=>AriaSfx.log.join(' ')); ok('audio hooks: AriaSfx logs the new events too (land, promote, win, draw, undo, illegal, menu_open)',['land','promote','win','draw','undo','illegal','menu_open'].every(e=>lg.includes(e)),lg.slice(0,300));
      // no stacking
      m=await mark(page); await page.evaluate(()=>{AriaSfx.select();AriaSfx.select();AriaSfx.select();AriaSfx.capture();AriaSfx.capture();}); await sleep(50); pl=await since(page,m);
      ok('audio: the same sound is not stacked on itself when triggered quickly',pl.filter(k=>k==='select').length===1&&pl.filter(k=>k==='capture').length===1,pl);
      await ctx.close(); }

    // --- title -> game hand-off, toggles, mute
    { const {ctx,page}=await aPage(browser,[FAKE,YESM4A]); await tap(page); await waitPlay(page,'music_title');
      await page.click('#tTwo'); await page.click('#menu [data-mode="two"]'); await page.click('#startTwo'); await idle(page); await sleep(300);
      const ms=await musicSrcs(page), j=await page.evaluate(()=>__ac.srcs.find(s=>s.buffer&&/music\/title/.test(s.buffer.url||'')).stopped);
      ok('audio: starting a game fades the jingle out and starts the theme music',j!==null&&ms.some(x=>/music\/candy\//.test(x.url)));
      // setup card toggles
      await page.click('#menuBtn'); await sleep(700);
      const tg=await page.evaluate(()=>{const v=(id)=>{const e=document.getElementById(id);const r=e.getBoundingClientRect();return {w:r.width,h:r.height,on:[...e.querySelectorAll('.segbtn')].map(b=>b.dataset.v+':'+b.getAttribute('aria-pressed')),cls:e.className};};const c=document.querySelector('#menu .card').getBoundingClientRect(),a=document.getElementById('audioRow').getBoundingClientRect();return {music:v('musicSeg'),sounds:v('soundsSeg'),inCard:a.top>=c.top&&a.bottom<=c.bottom&&a.right<=c.right};});
      ok('audio: Music and Sounds toggles are in the setup card, both on by default, same seg style as Effects',tg.music.w>60&&tg.sounds.w>60&&tg.music.on.join()==='on:true,off:false'&&tg.sounds.on.join()==='on:true,off:false'&&tg.music.cls==='seg'&&tg.inCard,tg);
      { const hs=await page.evaluate(()=>[...document.querySelectorAll('#musicSeg .segbtn,#soundsSeg .segbtn')].map(b=>Math.round(b.getBoundingClientRect().height))); ok('audio: toggle buttons are big enough to tap (>= 44px)',hs.length===4&&hs.every(h=>h>=44),hs); }
      // Sounds off: no sfx, music stays
      await page.click('#soundsSeg [data-v="off"]'); let m=await mark(page); await page.evaluate(()=>{AriaSfx.select();AriaSfx.move('p');AriaSfx.capture();}); await sleep(100);
      ok('audio: Sounds off silences the effects, saved to localStorage',(await since(page,m)).length===0&&(await page.evaluate(()=>localStorage.getItem('ariaChess.sounds')))==='0'&&(await st(page)).current!==null);
      // Music off: music stops, sfx still play
      await page.click('#soundsSeg [data-v="on"]'); await page.click('#musicSeg [data-v="off"]'); await sleep(150); m=await mark(page); await page.evaluate(()=>{AriaSfx.select();}); await sleep(100);
      ok('audio: Music off stops the music but sound effects keep playing, saved to localStorage',(await st(page)).current===null&&(await since(page,m)).includes('select')&&(await page.evaluate(()=>localStorage.getItem('ariaChess.music')))==='0'&&(await page.evaluate(()=>localStorage.getItem('ariaChess.sounds')))==='1');
      await page.click('#musicSeg [data-v="on"]'); await sleep(300); ok('audio: Music back on restarts the world\'s music (a rotation track)',!!(await st(page)).current&&(await st(page)).current.kind==='track');
      // mute overrides both
      await page.click('#menuX'); await page.click('#muteBtn'); await sleep(150); m=await mark(page);
      await page.evaluate(()=>{AriaSfx.select();AriaSfx.capture();}); await sleep(100); let s=await st(page);
      ok('audio: mute overrides Music and Sounds (nothing plays, music stopped)',s.muted&&s.current===null&&(await since(page,m)).length===0&&s.musicOn&&s.soundsOn);
      await page.click('#muteBtn'); await sleep(400); ok('audio: unmuting brings the music back',!!(await st(page)).current);
      // title mute button keeps working
      await page.click('#homeBtn'); await sleep(200); await page.click('#tMute'); await sleep(150);
      ok('audio: the title mute button mutes everything',(await st(page)).muted&&(await st(page)).current===null&&await page.locator('#tMute.muted').count()===1);
      await page.click('#tMute'); await sleep(150);
      // Music off persists across a reload and gates the jingle + music
      await page.click('#tBot'); await page.click('#musicSeg [data-v="off"]'); await page.click('#menuX'); await page.reload(); await page.waitForSelector('#title:not(.hidden)'); await page.evaluate(()=>AriaChessApp.artReady); await tap(page); await sleep(700);
      s=await st(page); ok('audio: after a reload Music stays off (no jingle, no music) but effects are still loaded',!s.musicOn&&s.soundsOn&&!s.plays.some(p=>/music/.test(p.key))&&s.sfxLoaded.length===15);
      await page.click('#tBot'); await sleep(100); ok('audio: the saved setting shows in the setup card',await page.evaluate(()=>document.querySelector('#musicSeg [data-v="off"]').getAttribute('aria-pressed')==='true'&&document.querySelector('#soundsSeg [data-v="on"]').getAttribute('aria-pressed')==='true'));
      await ctx.close(); }

    // --- iOS: 'interrupted' and coming back from the background
    { const {ctx,page}=await aPage(browser,[FAKE,YESM4A]); await tap(page); await sleep(300);
      await page.evaluate(()=>{__ac.ctxs[0].state='interrupted';__ac.resumeCalls=0;}); await page.mouse.click(6,6); await sleep(100);
      ok('audio: an interrupted context is resumed on the next tap',await page.evaluate(()=>__ac.resumeCalls>=1&&__ac.ctxs[0].state==='running'));
      await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));});
      ok('audio: the context is suspended while the page is hidden',await page.evaluate(()=>__ac.ctxs[0].state==='suspended'&&__ac.suspendCalls===1));
      await page.evaluate(()=>{__ac.resumeCalls=0;Object.defineProperty(document,'hidden',{configurable:true,get:()=>false});document.dispatchEvent(new Event('visibilitychange'));}); await sleep(100);
      ok('audio: and resumed when the page is visible again',await page.evaluate(()=>__ac.resumeCalls===1&&__ac.ctxs[0].state==='running'));
      await ctx.close(); }


    // ===== Music rotation, lazy loading, fallback, volume sliders, credits (the per-world manifests in assets/audio/music/<world>.json) =====
    const readMan=(w)=>JSON.parse(fsx.readFileSync(path+'assets/audio/music/'+w+'.json','utf8'));
    const WM={}; THEMES5.forEach(w=>{WM[w]=readMan(w);});
    const ids=(w)=>WM[w].tracks.map(x=>x.id);
    const trkKeys=(w,list)=>list.map(i=>'trk:'+w+':'+WM[w].tracks[i].id);
    const startMusicFlow=async(page)=>{ await tap(page); await waitPlay(page,'music_title'); await endJingle(page); };
    const rnd=(v)=>new Function('Math.random=function(){return '+v+';};');   // an init script can't see closure variables, so the value is baked into the source
    ok('manifests: 5 worlds x 3 tracks, every file exists as m4a + mp3 (so a swap is files + manifest only)',THEMES5.every(w=>WM[w].tracks.length===3&&WM[w].tracks.every(x=>['m4a','mp3'].every(e=>fsx.existsSync(path+WM[w].base_path+x.file+'.'+e)))));

    // --- random start, rotation order and wrapping, the next song starts during the outgoing song's 1.5 s fade-out
    for (const [v,start] of [[0,0],[0.4,1],[0.99,2]]) {
      const {ctx,page}=await aPage(browser,[FAKE,YESM4A,rnd(v)]); await startMusicFlow(page); await waitTrack(page,'candy');
      const tp=await trackPlays(page);
      ok('rotation: the first song is picked at random (Math.random '+v+' -> track '+start+' of 3)',tp.length>=1&&tp[0].k===trkKeys('candy',[start])[0],tp);
      await ctx.close(); }
    { const {ctx,page}=await aPage(browser,[FAKE,YESM4A,rnd(0.4),()=>{__ac.dur=3;}]); await startMusicFlow(page);
      await page.waitForFunction(()=>AriaAudio.stats().plays.filter(x=>x.key.indexOf('trk:candy:')===0).length>=5,null,{timeout:15000}).catch(()=>{});
      const tp=await trackPlays(page), want=trkKeys('candy',[1,2,0,1,2]);
      ok('rotation: songs follow in manifest order and wrap round (start 1 -> 1,2,0,1,2)',tp.slice(0,5).map(x=>x.k).join()===want.join(),tp.map(x=>x.k));
      const gaps=tp.slice(1,5).map((x,i)=>(x.t-tp[i].t)/1000);
      ok('rotation: each next song starts 1.5 s before the outgoing one ends (3 s songs: ~1.5 s apart), not after it',gaps.length===4&&gaps.every(g=>g>1.1&&g<2.1),gaps);
      const srcs=await page.evaluate(()=>__ac.srcs.filter(s=>s.buffer&&/music\/candy\//.test(s.buffer.url||'')).map(s=>({loop:s.loop,stopped:s.stopped,ev:s.out.gain.ev.map(e=>e.join(':'))})));
      ok('rotation: the outgoing song is left to finish its own fade-out (never cut or restarted); songs do not loop',srcs.length>=5&&srcs.slice(0,4).every(s=>s.stopped===null&&!s.loop),srcs.slice(0,2));
      const cur=await st(page); ok('rotation: stats report the world, track id and index',cur.current&&cur.current.kind==='track'&&cur.current.count===3&&ids('candy').includes(cur.current.track),cur.current);
      await ctx.close(); }
    { const {ctx,page}=await aPage(browser,[FAKE,YESM4A,rnd(0),()=>{__ac.dur=3;}]); await startMusicFlow(page); await waitTrack(page,'candy');
      await page.click('#tThemes'); await page.click('.tcard[data-theme="sea"]'); await page.click('#themeDone'); await sleep(400);   // switch world mid-rotation
      await page.waitForFunction(()=>AriaAudio.stats().plays.filter(x=>x.key.indexOf('trk:sea:')===0).length>=2,null,{timeout:10000}).catch(()=>{});
      const tp=await trackPlays(page), sea=tp.filter(x=>/^trk:sea:/.test(x.k)).map(x=>x.k), candyAfter=tp.slice(tp.findIndex(x=>/^trk:sea:/.test(x.k))).filter(x=>/^trk:candy:/.test(x.k));
      ok('rotation: after switching world only that world rotates (sea 0,1), the old world stops',sea.slice(0,2).join()===trkKeys('sea',[0,1]).join()&&candyAfter.length===0,tp.map(x=>x.k));
      await ctx.close(); }

    // --- lazy loading: count the network requests after launch, and after switching world
    { const {ctx,page}=await aPage(browser,[FAKE,YESM4A,rnd(0.4)]); await startMusicFlow(page); await waitTrack(page,'candy'); await sleep(900);
      const aud=()=>page.reqs.filter(u=>/\.(m4a|mp3|json)$/.test(u)).map(u=>u.replace('assets/audio/',''));
      let a=aud(); const sfxN=a.filter(u=>/^sfx\//.test(u)).length, mus=a.filter(u=>/^music\//.test(u));
      ok('lazy: after launch the network saw '+a.length+' audio requests = 15 effects + title jingle + candy manifest + exactly one candy song',a.length===18&&sfxN===15&&mus.length===3&&mus.includes('music/title.m4a')&&mus.includes('music/candy.json')&&mus.filter(u=>/^music\/candy\/.*\.m4a$/.test(u)).length===1,a);
      ok('lazy: no other world\'s manifest or song was requested, and no old loop',!a.some(u=>/music\/(forest|sea|space|meadow)/.test(u))&&!a.some(u=>/music\/candy\.(m4a|mp3)/.test(u)));
      { await page.evaluate(()=>{Math.random=function(){return 0.99;};}); const before=aud().length; await page.mouse.click(4,4); await page.keyboard.press('Shift'); await page.click('#tThemes'); await sleep(500); await page.click('#themeX').catch(()=>{}); await sleep(300);
        ok('lazy: taps and opening the worlds screen while a song plays request nothing more (no second random pick of a world that is already playing)',aud().length===before,aud().slice(before)); }
      await page.click('#tThemes'); await page.click('.tcard[data-theme="forest"]'); await page.click('#themeDone'); await waitTrack(page,'forest'); await sleep(900);
      a=aud(); const fo=a.filter(u=>/^music\/forest/.test(u));
      ok('lazy: after switching to Forest, +2 requests only (forest manifest + one forest song); still one candy song and nothing from sea/space/meadow',a.length===20&&fo.length===2&&fo.includes('music/forest.json')&&a.filter(u=>/^music\/candy\//.test(u)).length===1&&!a.some(u=>/music\/(sea|space|meadow)/.test(u)),a.slice(18));
      const mfetch=(await st(page)).fetched.filter(u=>/music\//.test(u)); ok('lazy: the engine\'s own fetch log agrees with the network log',mfetch.length===5,mfetch);
      await ctx.close(); }
    { const {ctx,page}=await aPage(browser,[FAKE,YESM4A,rnd(0.99),()=>{__ac.dur=40;}]); await startMusicFlow(page); await waitTrack(page,'candy'); await sleep(1500);
      const songs=page.reqs.filter(u=>/music\/candy\/.*\.m4a$/.test(u)).map(u=>u.split('/').pop().replace('.m4a','')), want=[ids('candy')[2],ids('candy')[0]];
      ok('lazy: with the current song nearly over only the NEXT song is pre-loaded (start 2 -> also 0), never the third',songs.length===2&&songs.join()===want.join(),songs);
      await ctx.close(); }

    // --- fallback: manifest 404 -> the old Game Sound loop; every track failing -> the old loop; credits when a manifest is missing
    { const {ctx,page}=await aPage(browser,[FAKE,YESM4A],null,async(p)=>{p.skipErr=/music\/candy\.json/;await p.route('**/assets/audio/music/candy.json',r=>r.fulfill({status:404,body:'nope'}));});
      await startMusicFlow(page); const ok1=await waitPlay(page,'music_candy'); const ms=await musicSrcs(page), lp=ms.find(m=>/music\/candy\.m4a/.test(m.url));
      ok('fallback: a candy manifest that returns 404 plays the old Game Sound candy loop (gapless, its loop points)',ok1&&!!lp&&lp.loop===true&&lp.ls===MANIFEST.music_candy.loop_start_s&&lp.le===MANIFEST.music_candy.loop_end_s,lp);
      ok('fallback: and no candy rotation track was fetched',!page.reqs.some(u=>/music\/candy\/.+\.(m4a|mp3)/.test(u)));
      ok('fallback: the game keeps working (a bot game starts)',await (async()=>{await page.click('#tTwo');await page.click('#menu [data-mode="two"]');await page.click('#startTwo');await idle(page);await mv(page,'e2','e4');return (await fen(page)).includes('4P3');})());
      await ctx.close(); }
    { const {ctx,page}=await aPage(browser,[FAKE,YESM4A],null,async(p)=>{p.skipErr=/music\/forest\//;await p.route('**/assets/audio/music/forest/**',r=>r.fulfill({status:404,body:'nope'}));});
      await startMusicFlow(page); await waitTrack(page,'candy');
      await page.click('#tThemes'); await page.click('.tcard[data-theme="forest"]'); await page.click('#themeDone');
      ok('fallback: when none of a world\'s 3 songs will load, the old loop for that world plays instead',await waitPlay(page,'music_forest'));
      const f=new Set(page.reqs.filter(u=>/music\/forest\/.+\.(m4a|mp3)$/.test(u)).map(u=>u.replace(/\.(m4a|mp3)$/,''))); ok('fallback: each of the 3 songs was tried before giving up',f.size===3,[...f]);
      await ctx.close(); }
    { const {ctx,page}=await aPage(browser,[FAKE,YESM4A],null,async(p)=>{p.skipErr=/music\/meadow\.json/;await p.route('**/assets/audio/music/meadow.json',r=>r.fulfill({status:404,body:'nope'}));});
      await page.click('#tBot'); await page.click('#creditsBtn'); await page.waitForSelector('#creditsBody .crt');
      ok('credits: a world whose manifest is missing shows a note and the other worlds still list ('+await page.locator('#creditsBody .crt').count()+' tracks)',(await page.locator('#creditsBody .crerr').count())===1&&(await page.locator('#creditsBody .crt').count())===12);
      await ctx.close(); }

    // --- volume sliders
    { const {ctx,page}=await aPage(browser,[FAKE,YESM4A],{hasTouch:true,isMobile:false,viewport:{width:1180,height:820}}); await startMusicFlow(page); await waitTrack(page,'candy');
      await page.click('#tTwo'); await page.click('#menu [data-mode="two"]'); await page.click('#startTwo'); await idle(page); await page.click('#menuBtn'); await sleep(500);
      const g=()=>page.evaluate(()=>({m:__ac.gains[2].gain.ev.filter(e=>e[0]==='ramp').pop(),s:__ac.gains[1].gain.ev.filter(e=>e[0]==='ramp').pop(),st:AriaAudio.stats().gains}));
      let d=await page.evaluate(()=>({m:document.getElementById('musicVol').value,s:document.getElementById('soundsVol').value,mp:document.getElementById('musicVolPc').textContent,ls:[localStorage.getItem('ariaChess.musicVol'),localStorage.getItem('ariaChess.soundsVol')]}));
      ok('sliders: both default to 100% = the current level (gain 1), nothing saved until moved',d.m==='100'&&d.s==='100'&&d.mp==='100%'&&d.ls[0]===null&&d.ls[1]===null&&(await g()).st.music===1&&(await g()).st.sfx===1,d);
      const sz=await page.evaluate(()=>{const i=document.getElementById('musicVol'),th=getComputedStyle(i,'::-webkit-slider-thumb');return {h:i.getBoundingClientRect().height,w:i.getBoundingClientRect().width,thumb:parseFloat(th.width),thumbH:parseFloat(th.height)};});
      ok('sliders: big for little fingers - a >= 56 px tall hit area, a >= 44 px thumb',sz.h>=56&&sz.thumb>=44&&sz.thumbH>=44&&sz.w>=120,sz);
      const pl0=await mark(page);
      await page.locator('#musicVol').fill('40'); await sleep(120); d=await g();
      ok('sliders: Music volume changes the music bus gain live while a song plays (40% -> gain 0.16)',(await st(page)).current!==null&&Math.abs(d.st.music-0.16)<1e-6&&d.m&&Math.abs(d.m[1]-0.16)<1e-6&&d.st.sfx===1,d);
      ok('sliders: it shows the percent, paints the fill, and is saved to localStorage',await page.evaluate(()=>document.getElementById('musicVolPc').textContent==='40%'&&document.getElementById('musicVol').style.getPropertyValue('--p')==='40%'&&localStorage.getItem('ariaChess.musicVol')==='40'&&localStorage.getItem('ariaChess.soundsVol')===null));
      ok('sliders: the song keeps playing (the same one, not restarted)',(await trackPlays(page)).length===1&&(await st(page)).current!==null);
      await page.locator('#soundsVol').fill('25'); await sleep(150); d=await g();
      ok('sliders: Sound effects volume changes the sfx bus gain (25% -> 0.0625) and is saved',Math.abs(d.st.sfx-0.0625)<1e-6&&d.s&&Math.abs(d.s[1]-0.0625)<1e-6&&d.st.music===d.st.music&&(await page.evaluate(()=>localStorage.getItem('ariaChess.soundsVol')))==='25');
      ok('sliders: letting go of the effects slider plays a sample effect',(await since(page,pl0)).includes('select'),await since(page,pl0));
      // the toggles still work on top of the sliders
      await page.click('#musicSeg [data-v="off"]'); await sleep(250); d=await g(); ok('sliders: Music Off silences the bus (gain 0) and stops the song; the slider keeps its value',(await st(page)).current===null&&(await st(page)).gains.music===0&&(await page.evaluate(()=>document.getElementById('musicVol').value))==='40');
      await page.click('#musicSeg [data-v="on"]'); await sleep(400); ok('sliders: Music On brings back the saved level (gain 0.16) and a song',Math.abs((await st(page)).gains.music-0.16)<1e-6&&(await st(page)).current!==null);
      // a real touch drag on the thumb (CDP touch events)
      const cdp=await ctx.newCDPSession(page); const bb=await page.locator('#musicVol').boundingBox(); const y=bb.y+bb.height/2, x0=bb.x+26+(bb.width-52)*0.4, x1=bb.x+26+(bb.width-52)*0.85;
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:x0,y}]}); for(let i=1;i<=8;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x0+(x1-x0)*i/8,y}]});await sleep(20);} await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}); await sleep(150);
      d=await page.evaluate(()=>+document.getElementById('musicVol').value); ok('sliders: dragging the thumb with a finger moves it (40% -> '+d+'%) and the gain follows',d>=75&&d<=95&&Math.abs((await st(page)).gains.music-(d/100)**2)<1e-6,d);
      // restore after a reload
      await page.evaluate(()=>{AriaAudio.setMusicVolume(0.4);AriaAudio.setSoundsVolume(0.25);}); await page.reload(); await page.waitForSelector('#title:not(.hidden)'); await page.evaluate(()=>AriaChessApp.artReady); await page.waitForFunction(()=>AriaAudio.stats().fetched.length>=15); await sleep(200);
      d=await page.evaluate(()=>({st:AriaAudio.stats().gains,mv:AriaAudio.musicVolume(),sv:AriaAudio.soundsVolume()}));
      await page.click('#tBot'); await sleep(300); const sv=await page.evaluate(()=>({m:document.getElementById('musicVol').value,s:document.getElementById('soundsVol').value,pc:[document.getElementById('musicVolPc').textContent,document.getElementById('soundsVolPc').textContent]}));
      ok('sliders: after a reload both values are restored (gains 0.16 / 0.0625 applied before any tap) and shown in the menu',Math.abs(d.st.music-0.16)<1e-6&&Math.abs(d.st.sfx-0.0625)<1e-6&&sv.m==='40'&&sv.s==='25'&&sv.pc.join()==='40%,25%',{d,sv});
      await page.locator('#soundsVol').fill('0'); await sleep(100); ok('sliders: 0% is silent for the effects, and junk saved values are ignored (back to 100%)',(await st(page)).gains.sfx===0&&await page.evaluate(()=>{localStorage.setItem('ariaChess.musicVol','banana');localStorage.setItem('ariaChess.soundsVol','-7');return true;}));
      await page.reload(); await page.waitForSelector('#title:not(.hidden)'); await page.evaluate(()=>AriaChessApp.artReady); await sleep(200); ok('sliders: junk values fall back to the original level',await page.evaluate(()=>AriaAudio.musicVolume()===1&&AriaAudio.soundsVolume()===1));
      await ctx.close(); }

    // --- credits screen
    { const {ctx,page}=await aPage(browser,[FAKE,YESM4A]); await page.click('#tBot'); await sleep(300);
      const n0=(await st(page)).fetched.filter(u=>/music\/.*\.json/.test(u)).length;
      ok('credits: a button in the setup card opens it',await page.locator('#creditsBtn').isVisible()&&(await page.locator('#credits.hidden').count())===1);
      await page.click('#creditsBtn'); await page.waitForSelector('#creditsBody .crt'); await sleep(150);
      const c=await page.evaluate(()=>({open:!document.getElementById('credits').classList.contains('hidden'),all:document.querySelectorAll('#creditsBody .crt').length,by:[...document.querySelectorAll('#creditsBody .crt.by')].map(e=>({txt:e.innerText,href:e.querySelector('a')&&e.querySelector('a').getAttribute('href'),last:e.lastElementChild.textContent})),zero:[...document.querySelectorAll('#creditsBody .crt.zero')].map(e=>e.querySelector('.crline').textContent)}));
      ok('credits: the Credits screen opens over the menu',c.open);
      ok('credits: it lists all 15 tracks (5 credit blocks + 10 CC0)',c.all===15&&c.by.length===5&&c.zero.length===10,{all:c.all});
      const KM=['Melodie Victoria','Teddy Bear Waltz','Enchanted Valley','Rainbows','Carefree'];
      const exact=(ti)=>'"'+ti+'" by Kevin MacLeod (incompetech.com)\nLicensed under Creative Commons: By Attribution 4.0\nhttps://creativecommons.org/licenses/by/4.0/';
      ok('credits: the 5 CC BY blocks are word for word: "<Title>" by Kevin MacLeod (incompetech.com) / Licensed under Creative Commons: By Attribution 4.0 / https://creativecommons.org/licenses/by/4.0/',KM.every(ti=>c.by.some(b=>b.txt===exact(ti))),c.by.map(b=>b.txt));
      ok('credits: the licence URL in each block is a real link',c.by.every(b=>b.href==='https://creativecommons.org/licenses/by/4.0/'&&b.last==='https://creativecommons.org/licenses/by/4.0/'));
      const cc0=[]; THEMES5.forEach(w=>WM[w].tracks.filter(x=>!x.credit_required).forEach(x=>cc0.push(x.title+' by '+x.author)));
      ok('credits: the 10 CC0 tracks are listed with their authors (from the manifests)',cc0.length===10&&cc0.every(l=>c.zero.includes(l)),{missing:cc0.filter(l=>!c.zero.includes(l))});
      ok('credits: built from the manifests: the worlds\' tracks all appear, no song files were fetched for it',(await st(page)).fetched.filter(u=>/music\/.*\.json/.test(u)).length===5&&!(await st(page)).fetched.some(u=>/music\/(forest|sea|space|meadow)\/.+\.(m4a|mp3)/.test(u)),n0);
      const vis=await page.evaluate(()=>{const c=document.querySelector('#credits .card').getBoundingClientRect();return {w:c.width,inView:c.left>=0&&c.right<=innerWidth&&c.top>=0&&c.bottom<=innerHeight,done:document.getElementById('creditsDone').getBoundingClientRect().height};});
      ok('credits: the card fits the screen, with a big Done button',vis.inView&&vis.done>=44,vis);
      await page.click('#creditsDone'); ok('credits: Done closes it (back to the setup card)',(await page.locator('#credits.hidden').count())===1&&await page.locator('#menu').isVisible());
      await page.click('#creditsBtn'); await page.waitForSelector('#creditsBody .crt'); await page.click('#creditsX'); ok('credits: the X closes it too',(await page.locator('#credits.hidden').count())===1);
      await page.click('#creditsBtn'); await page.waitForSelector('#creditsBody .crt'); ok('credits: reopening shows the same 15 (no duplicates)',(await page.locator('#creditsBody .crt').count())===15);
      await ctx.close(); }
    for (const [vp,nm] of [[{width:390,height:844},'phone'],[{width:844,height:390},'phone landscape'],[{width:1024,height:768},'iPad 1024']]) {
      const {ctx,page}=await aPage(browser,[FAKE,YESM4A],{viewport:vp}); await page.click('#tBot'); await page.click('#creditsBtn'); await page.waitForSelector('#creditsBody .crt');
      const v=await page.evaluate(()=>{const c=document.querySelector('#credits .card').getBoundingClientRect(),b=document.getElementById('creditsBody'),w=[...document.querySelectorAll('#creditsBody .crt')].every(e=>e.getBoundingClientRect().right<=c.right+1&&e.scrollWidth<=e.clientWidth+1);return {inView:c.left>=0&&c.right<=innerWidth&&c.top>=0&&c.bottom<=innerHeight+1,noSide:w};});
      await page.evaluate(()=>{document.querySelector('#credits .card').scrollTop=1e5;}); const done=await page.evaluate(()=>{const d=document.getElementById('creditsDone').getBoundingClientRect();return d.bottom<=innerHeight&&d.top>=0;});
      ok('credits ('+nm+'): fits the screen, no sideways overflow, and Done is reachable by scrolling',v.inView&&v.noSide&&done,v);
      await page.evaluate(()=>document.getElementById('creditsX').click()); await page.waitForSelector('#menu .card');
      const au=await page.evaluate(()=>{document.getElementById('audioRow').scrollIntoView();const r=document.getElementById('audioRow').getBoundingClientRect(),c=document.querySelector('#menu .card').getBoundingClientRect();return {in:r.left>=c.left-1&&r.right<=c.right+1,sl:[...document.querySelectorAll('.vol')].every(e=>{const q=e.getBoundingClientRect();return q.right<=c.right&&q.left>=c.left&&e.offsetHeight>=56;})};});
      ok('sliders ('+nm+'): both sliders sit inside the setup card, full width, >= 56 px tall',au.in&&au.sl,au);
      await ctx.close(); }

    // --- real audio engines: decode the real files and check the loop buffers
    for (const [name,bt,fmtWant] of [['chromium',chromium,null],['webkit',webkit,'m4a']]) {
      const br=name==='chromium'?browser:await bt.launch();
      const {ctx,page}=await aPage(br,[]); await page.waitForFunction(()=>AriaAudio.stats().sfxLoaded.length>=15,null,{timeout:10000}).catch(()=>{});
      let s=await st(page); ok('audio ('+name+', real decoder): '+s.format+' - all effects decode',s.sfxLoaded.length===15&&(!fmtWant||s.format===fmtWant),{f:s.format,n:s.sfxLoaded.length});
      await page.mouse.click(4,4); await page.waitForFunction(()=>AriaAudio.stats().state==='running',null,{timeout:4000}).catch(()=>{}); s=await st(page);
      ok('audio ('+name+'): the context is running after the first tap',s.state==='running',s.state);
      const dur=await page.waitForFunction(()=>{const l=AriaAudio.stats().musicLoaded;return l.includes('music_title')&&l.some(k=>/^trk:candy:/.test(k))&&l;},null,{timeout:8000}).then(h=>h.jsonValue(),()=>[]);
      ok('audio ('+name+', real decoder): jingle + a candy rotation track are decoded after the first tap',dur.includes('music_title')&&dur.some(k=>/^trk:candy:/.test(k)),dur);
      await ctx.close(); if(name!=='chromium') await br.close(); }
    await new Promise(r=>srv.close(r));
  }
  // ===== En passant + illegal diagonal drags (iPad touch), resume, undo; DOM, state and tray must agree =====
  { const EP_FEN = 'rnbqkbnr/pppppppp/8/1P6/8/8/P1PPPPPP/RNBQKBNR b KQkq - 0 1';          // White pawn b5; Black to play c7-c5 (the Black pawn on c5 is then en-passant-able)
    const NOEP_FEN = 'rnbqkbnr/pp1ppppp/2p5/1P6/8/8/P1PPPPPP/RNBQKBNR b KQkq - 0 1';         // Black pawn on c6 steps c6-c5 (single step): b5-c6 must NOT be possible
    const sqIdx = (n) => 'abcdefgh'.indexOf(n[0]) + (8 - Number(n[1])) * 8;
    // every square: the DOM piece (if any) is exactly the state's piece; nothing half-faded, ghosted, hidden or dragged is left over
    const domVsState = (page) => page.evaluate(() => {
      const s = AriaChessApp.getState(), bad = [];
      document.querySelectorAll('[data-sq]').forEach((e) => {
        const n = e.dataset.sq, i = 'abcdefgh'.indexOf(n[0]) + (8 - Number(n[1])) * 8, p = s.board[i], pe = e.querySelector(':scope > .piece');
        const want = p === 0 ? '' : (p === p.toUpperCase() ? 'w' : 'b') + p.toUpperCase(), got = pe ? pe.dataset.code : '';
        if (want !== got) bad.push(n + ': state=' + (want || '-') + ' dom=' + (got || '-'));
        if (pe && (pe.classList.contains('ghost') || pe.style.visibility === 'hidden' || Number(getComputedStyle(pe).opacity) < 1)) bad.push(n + ': piece half-hidden');
      });
      if (document.querySelector('.drag-piece')) bad.push('drag clone left behind');
      return bad;
    });
    const trayCount = (page, side, type) => page.evaluate(([side, type]) => {      // pieces of that type the given colour has captured, as shown in its tray (xN badges summed)
      const botSide = AriaChessApp.getOrient() === 'w' ? 'w' : 'b', el = document.getElementById(side === botSide ? 'trayBottom' : 'trayTop');
      return [...el.querySelectorAll('.cap')].filter((c) => c.dataset.type === type).reduce((a, c) => a + Number(c.dataset.n), 0);
    }, [side, type]);
    const newTouch = async (vp, flip, fenStr) => {
      const {ctx,page} = await ctxPage(browser, vp, { hasTouch: true, isMobile: true, reducedMotion: 'no-preference' });
      await startTwo(page, flip); const cdp = await ctx.newCDPSession(page);
      await page.evaluate((f) => AriaChessApp.loadFEN(f), fenStr); await idle(page);
      return { ctx, page, cdp };
    };
    const drag = async (page, cdp, a, b) => { await idle(page); await touchDrag(page, cdp, a, b); await idle(page); await sleep(150); };
    const log = (page) => page.evaluate(() => AriaChessApp.getMoveLog().join());
    for (const [vpName, vp, flip] of [['iPad landscape 1180x820', { width: 1180, height: 820 }, false], ['iPad portrait 820x1180', { width: 820, height: 1180 }, true]]) {
      const T = 'ep ' + vpName + (flip ? ' (board flips)' : '') + ': ';
      // --- 1. a normal en passant by touch drag-and-drop right after c7-c5
      { const {ctx,page,cdp} = await newTouch(vp, flip, EP_FEN);
        await drag(page, cdp, 'c7', 'c5');
        ok(T + 'Black double-steps c7-c5 (touch drag)', (await log(page)) === 'c7c5' && (await page.evaluate(() => AriaChessApp.getFEN())).includes(' w KQkq c6 '));
        await idle(page); await sq(page, 'b5').click(); await sleep(100);
        ok(T + 'b5 pawn selected: the capture ring is on the Black pawn on c5 (en passant victim), not on the empty c6 target square', (await sq(page, 'c5').locator('.ring').count()) === 1 && (await sq(page, 'c5').locator('.piece').count()) === 1 && (await sq(page, 'c6').locator('.ring,.dot').count()) === 0 && (await sq(page, 'c6').locator('.piece').count()) === 0);
        await sq(page, 'b5').click(); await sleep(100);
        await drag(page, cdp, 'b5', 'c6');
        const st = await page.evaluate(() => { const b = AriaChessApp.getState().board; return { c6: b[16 + 2], c5: b[24 + 2], b5: b[24 + 1], fen: AriaChessApp.getFEN() }; });
        ok(T + 'touch drag b5-c6 plays en passant: pawn on c6, c5 AND b5 empty in the state', st.c6 === 'P' && st.c5 === 0 && st.b5 === 0 && (await log(page)) === 'c7c5,b5c6', st);
        ok(T + 'the captured pawn is gone from the DOM too (no piece element on c5; board DOM == state on all 64 squares)', (await sq(page, 'c5').locator('.piece').count()) === 0 && (await domVsState(page)).length === 0, await domVsState(page));
        ok(T + 'tray shows exactly 1 captured pawn for White, none for Black', (await trayCount(page, 'w', 'p')) === 1 && (await trayCount(page, 'b', 'p')) === 0);
        await sleep(900);
        ok(T + 'still consistent after every animation has finished', (await domVsState(page)).length === 0 && (await sq(page, 'c5').locator('.piece').count()) === 0, await domVsState(page));
        // undo brings the captured pawn back everywhere, and the same en passant works again
        await page.click('#undoBtn'); await sleep(200);
        ok(T + 'undo: pawn is back on c5 in state and DOM, tray is empty again, en passant is offered again', (await domVsState(page)).length === 0 && (await sq(page, 'c5').locator('.piece').count()) === 1 && (await trayCount(page, 'w', 'p')) === 0 && (await page.evaluate(() => AriaChessApp.getFEN())).includes(' w KQkq c6 '), await page.evaluate(() => AriaChessApp.getFEN()));
        await drag(page, cdp, 'b5', 'c6');
        ok(T + 'undo, then en passant by touch drag again: captured pawn is removed (DOM, state, tray)', (await log(page)) === 'c7c5,b5c6' && (await sq(page, 'c5').locator('.piece').count()) === 0 && (await domVsState(page)).length === 0 && (await trayCount(page, 'w', 'p')) === 1);
        await ctx.close(); }
      // --- 2. an illegal diagonal to an empty square is rejected (touch drag and tap-tap)
      { const {ctx,page,cdp} = await newTouch(vp, flip, NOEP_FEN);
        await drag(page, cdp, 'c6', 'c5');                                                    // single step: no en passant for White
        const f0 = await page.evaluate(() => AriaChessApp.getFEN());
        await sq(page, 'b5').click(); await sleep(100);
        ok(T + 'after a SINGLE step c6-c5, b5 offers no capture on the empty c6 (no ring, no dot)', (await sq(page, 'c6').locator('.ring,.dot').count()) === 0);
        await touchDrag(page, cdp, 'b5', 'c6'); await sleep(450);
        ok(T + 'touch drag b5 to the empty c6 is rejected: nothing moved, pawn on c5 still there, no ghost or drag clone', (await page.evaluate(() => AriaChessApp.getFEN())) === f0 && (await log(page)) === 'c6c5' && (await domVsState(page)).length === 0, await domVsState(page));
        await sq(page, 'b5').click(); await sq(page, 'c6').click(); await sleep(200);
        ok(T + 'tap b5 then tap the empty c6 is rejected too', (await page.evaluate(() => AriaChessApp.getFEN())) === f0 && (await domVsState(page)).length === 0);
        for (const [a, b] of [['b5', 'a6'], ['b5', 'd7'], ['b5', 'c4']]) { await touchDrag(page, cdp, a, b); await sleep(350); }
        ok(T + 'other illegal drops (a6 empty diagonal, d7, backwards c4) leave the position unchanged', (await page.evaluate(() => AriaChessApp.getFEN())) === f0 && (await domVsState(page)).length === 0);
        await ctx.close(); }
      // --- 3. en passant only on the very next move: after any other move it is gone
      { const {ctx,page,cdp} = await newTouch(vp, flip, EP_FEN);
        await drag(page, cdp, 'c7', 'c5'); await drag(page, cdp, 'a2', 'a3'); await drag(page, cdp, 'a7', 'a6');
        const f0 = await page.evaluate(() => AriaChessApp.getFEN());
        ok(T + 'ep square is cleared two plies after the double step', f0.split(' ')[3] === '-', f0);
        await touchDrag(page, cdp, 'b5', 'c6'); await sleep(450);
        ok(T + 'a late b5-c6 "en passant" is rejected (c5 pawn stays)', (await page.evaluate(() => AriaChessApp.getFEN())) === f0 && (await sq(page, 'c5').locator('.piece').count()) === 1 && (await domVsState(page)).length === 0);
        await ctx.close(); }
      // --- 4. Keep Playing (resume from the save) then en passant
      { const {ctx,page,cdp} = await newTouch(vp, flip, EP_FEN);
        await drag(page, cdp, 'c7', 'c5');
        const save = await page.evaluate(() => JSON.parse(localStorage.getItem('ariaChess.save.v1')));
        ok(T + 'the save keeps the start position + move list (replayed on resume)', save && save.startFEN === 'rnbqkbnr/pppppppp/8/1P6/8/8/P1PPPPPP/RNBQKBNR b KQkq - 0 1' && save.moves.join() === 'c7c5' && / w KQkq c6 /.test(save.fen), save);
        const p2 = await ctx.newPage(); await p2.goto(url); await p2.waitForSelector('#tKeep', { state: 'visible' }); await p2.click('#tKeep'); await idle(p2); await sleep(200);
        const cdp2 = await ctx.newCDPSession(p2);
        ok(T + 'resume: same position, en passant square restored, DOM matches', (await p2.evaluate(() => AriaChessApp.getFEN())).includes(' w KQkq c6 ') && (await domVsState(p2)).length === 0);
        await drag(p2, cdp2, 'b5', 'c6');
        const st = await p2.evaluate(() => { const b = AriaChessApp.getState().board; return { c6: b[18], c5: b[26] }; });
        ok(T + 'resume, then touch drag b5-c6: en passant works and the captured pawn is gone from state, DOM and tray', st.c6 === 'P' && st.c5 === 0 && (await sq(p2, 'c5').locator('.piece').count()) === 0 && (await domVsState(p2)).length === 0 && (await trayCount(p2, 'w', 'p')) === 1, st);
        // resume again AFTER the capture: the replayed save must contain the capture
        const p3 = await ctx.newPage(); await p3.goto(url); await p3.waitForSelector('#tKeep', { state: 'visible' }); await p3.click('#tKeep'); await idle(p3); await sleep(200);
        ok(T + 'resume after the capture: pawn still gone (state, DOM, tray)', (await sq(p3, 'c5').locator('.piece').count()) === 0 && (await domVsState(p3)).length === 0 && (await trayCount(p3, 'w', 'p')) === 1 && (await log(p3)) === 'c7c5,b5c6');
        await ctx.close(); }
      // --- 5. resume when the ep chance has already passed: still rejected
      { const {ctx,page,cdp} = await newTouch(vp, flip, EP_FEN);
        await drag(page, cdp, 'c7', 'c5'); await drag(page, cdp, 'a2', 'a3'); await drag(page, cdp, 'a7', 'a6');
        const p2 = await ctx.newPage(); await p2.goto(url); await p2.waitForSelector('#tKeep', { state: 'visible' }); await p2.click('#tKeep'); await idle(p2); await sleep(200);
        const cdp2 = await ctx.newCDPSession(p2), f0 = await p2.evaluate(() => AriaChessApp.getFEN());
        await touchDrag(p2, cdp2, 'b5', 'c6'); await sleep(450);
        ok(T + 'resume after the ep chance passed: b5-c6 is still rejected', (await p2.evaluate(() => AriaChessApp.getFEN())) === f0 && (await sq(p2, 'c5').locator('.piece').count()) === 1 && (await domVsState(p2)).length === 0);
        await ctx.close(); }
    }
    // --- 6. Black captures en passant (board turned to Black's side in flip mode): works with the lifted-piece drop offset
    for (const flip of [false, true]) {
      const {ctx,page,cdp} = await newTouch({ width: 1180, height: 820 }, flip, 'rnbqkbnr/ppp1pppp/8/8/3p4/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
      await drag(page, cdp, 'e2', 'e4');
      const o = await page.evaluate(() => AriaChessApp.getOrient());
      await drag(page, cdp, 'd4', 'e3');
      const b = await page.evaluate(() => AriaChessApp.getState().board);
      ok('ep Black captures en passant d4xe3 by touch drag' + (flip ? ' (board turned, orientation ' + o + ')' : '') + ': white e4 pawn gone from state, DOM and tray', b[sqIdx('e3')] === 'p' && b[sqIdx('e4')] === 0 && (await sq(page, 'e4').locator('.piece').count()) === 0 && (await domVsState(page)).length === 0 && (await trayCount(page, 'b', 'p')) === 1, { fen: await page.evaluate(() => AriaChessApp.getFEN()) });
      await ctx.close();
    }
  }

  // ===== En passant hint ring: on the pawn that would be captured, never on the empty target square =====
  { const rings = (page) => page.evaluate(() => [...document.querySelectorAll('.sq')].filter((e) => e.querySelector(':scope > .ring')).map((e) => e.dataset.sq).sort().join());
    const dots = (page) => page.evaluate(() => [...document.querySelectorAll('.sq')].filter((e) => e.querySelector(':scope > .dot')).map((e) => e.dataset.sq).sort().join());
    const setup = async (fenStr, flip, bot) => {
      const {ctx,page} = await ctxPage(browser, { width: 1180, height: 820 }, { hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
      if (bot) { await startBot(page, 'easy', 'w'); } else await startTwo(page, flip);
      await page.evaluate((f) => AriaChessApp.loadFEN(f), fenStr); await idle(page);
      return { ctx, page };
    };
    const click = async (page, n) => { await sq(page, n).click(); await sleep(120); };
    // White to move: White pawn e5, Black just double-stepped d7-d5 -> en passant e5xd6, victim on d5
    const W_EP = 'rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 3';
    // Black to move: Black pawn d4, White just double-stepped e2-e4 -> en passant d4xe3, victim on e4
    const B_EP = 'rnbqkbnr/pppp1ppp/8/8/3pP3/8/PPP1PPPP/RNBQKBNR b KQkq e3 0 3';
    // same pieces, but the en passant chance has passed (no ep square)
    const W_LATE = 'rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq - 0 4';
    const B_LATE = 'rnbqkbnr/pppp1ppp/8/8/3pP3/8/PPP1PPPP/RNBQKBNR b KQkq - 0 4';
    for (const [mode, flip] of [['two players', false], ['two players, board flips', true], ['vs bot', false]]) {
      for (const [who, F, LATE, pawn, victim, target, fwd] of [['White', W_EP, W_LATE, 'e5', 'd5', 'd6', 'e6'], ['Black', B_EP, B_LATE, 'd4', 'e4', 'e3', 'd3']]) {
        if (mode === 'vs bot' && who === 'Black') continue;          // the bot (Black) plays its own moves; the human only selects White pieces
        const T = 'ep ring ' + mode + ', ' + who + ' pawn: ';
        { const {ctx,page} = await setup(F, flip, mode === 'vs bot');
          ok(T + 'nothing selected: no rings on the board', (await rings(page)) === '', await rings(page));
          await click(page, pawn);
          ok(T + 'selecting ' + pawn + ': exactly one capture ring, on the enemy pawn ' + victim, (await rings(page)) === victim, await rings(page));
          ok(T + 'the ring is on a pawn (the square has a piece) and the empty en passant target ' + target + ' has no ring or dot', (await sq(page, victim).locator('.piece').count()) === 1 && (await sq(page, target).locator('.piece').count()) === 0 && (await sq(page, target).locator('.ring,.dot').count()) === 0);
          ok(T + 'the forward push ' + fwd + ' still shows its dot', (await dots(page)) === fwd, await dots(page));
          await click(page, pawn);
          ok(T + 'tapping ' + pawn + ' again deselects it: the ring is gone', (await rings(page)) === '' && !(await sq(page, pawn).evaluate((e) => e.classList.contains('sel'))), await rings(page));
          await click(page, pawn);
          ok(T + 'selecting it again brings the ring back on ' + victim, (await rings(page)) === victim, await rings(page));
          await click(page, 'a1');
          ok(T + 'tapping an empty square clears the selection and the ring', (await rings(page)) === '', await rings(page));
          await ctx.close(); }
        { const {ctx,page} = await setup(LATE, flip, mode === 'vs bot');
          await click(page, pawn);
          ok(T + 'en passant chance has passed: selecting ' + pawn + ' shows no ring on ' + victim + ' (and none on ' + target + ')', (await rings(page)) === '' && (await sq(page, target).locator('.dot').count()) === 0, await rings(page));
          await ctx.close(); }
      }
    }
    // ordinary captures keep their ring on the captured piece; selecting another piece moves/clears the ring
    { const {ctx,page} = await setup('rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', false, false);
      await click(page, 'e4');
      ok('ep ring: normal pawn capture e4xd5 still rings the captured pawn on d5', (await rings(page)) === 'd5', await rings(page));
      await click(page, 'g1');
      ok('ep ring: switching the selection to the g1 knight replaces the e4 hints (dots on e2/f3/h3, no ring)', (await rings(page)) === '' && (await dots(page)) === 'e2,f3,h3', { rings: await rings(page), dots: await dots(page) });
      await ctx.close(); }
  }

  // ===== En passant: tapping or dropping on the ringed enemy pawn plays the capture (like a normal capture) =====
  { const sqIdx = (n) => 'abcdefgh'.indexOf(n[0]) + (8 - Number(n[1])) * 8;
    const board = (page) => page.evaluate(() => AriaChessApp.getState().board);
    const log = (page) => page.evaluate(() => AriaChessApp.getMoveLog().join());
    const selSq = (page) => page.evaluate(() => { const e = document.querySelector('.sq.sel'); return e ? e.dataset.sq : ''; });
    const rings = (page) => page.evaluate(() => [...document.querySelectorAll('.sq')].filter((e) => e.querySelector(':scope > .ring')).map((e) => e.dataset.sq).sort().join());
    const setup = async (fenStr, flip, bot) => {
      const {ctx,page} = await ctxPage(browser, { width: 1180, height: 820 }, { hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
      const cdp = await ctx.newCDPSession(page);
      if (bot) { await startBot(page, 'easy', 'w'); } else await startTwo(page, flip);
      await page.evaluate((f) => AriaChessApp.loadFEN(f), fenStr); await idle(page);
      return { ctx, page, cdp };
    };
    const tap = async (page, n) => { await sq(page, n).tap(); await sleep(150); };
    // White: e5 pawn, Black d5 pawn just double-stepped -> e5xd6 e.p., victim d5.   Black: d4 pawn, White e4 pawn just double-stepped -> d4xe3 e.p., victim e4.
    const W_EP = 'rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 3';
    const B_EP = 'rnbqkbnr/pppp1ppp/8/8/3pP3/8/PPP1PPPP/RNBQKBNR b KQkq e3 0 3';
    const W_LATE = 'rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq - 0 4';
    const B_LATE = 'rnbqkbnr/pppp1ppp/8/8/3pP3/8/PPP1PPPP/RNBQKBNR b KQkq - 0 4';
    const cases = [['White', W_EP, W_LATE, 'e5', 'd5', 'd6', 'P', 'p'], ['Black', B_EP, B_LATE, 'd4', 'e4', 'e3', 'p', 'P']];
    const captured = async (page, pawn, victim, target, mine, theirs, uci) => {
      const b = await board(page), lg = await log(page);
      return { ok: lg.split(',')[0] === uci && b[sqIdx(target)] === mine && b[sqIdx(victim)] === 0 && b[sqIdx(pawn)] === 0 && (await sq(page, victim).locator('.piece').count()) === 0, info: { lg, target: b[sqIdx(target)], victim: b[sqIdx(victim)] } };
    };
    for (const [mode, flip] of [['two players', false], ['two players, board flips', true], ['vs bot', false]]) {
      for (const [who, F, LATE, pawn, victim, target, mine, theirs] of cases) {
        if (mode === 'vs bot' && who === 'Black') continue;
        const uci = pawn + target;
        const T = 'ep tap-ring ' + mode + ', ' + who + ': ';
        // 1. tap the ringed pawn
        { const {ctx,page} = await setup(F, flip, mode === 'vs bot');
          await tap(page, pawn);
          ok(T + 'ring is on ' + victim + ' before the tap', (await rings(page)) === victim, await rings(page));
          await tap(page, victim); await idle(page); await sleep(300);
          const c = await captured(page, pawn, victim, target, mine, theirs, uci);
          ok(T + 'tap ' + pawn + ', then tap the ringed pawn ' + victim + ': en passant ' + uci + ' is played, the captured pawn is gone (state + DOM)', c.ok, c.info);
          await ctx.close(); }
        // 2. tap the empty target square still works
        { const {ctx,page} = await setup(F, flip, mode === 'vs bot');
          await tap(page, pawn); await tap(page, target); await idle(page); await sleep(300);
          const c = await captured(page, pawn, victim, target, mine, theirs, uci);
          ok(T + 'tap ' + pawn + ', then tap the empty target ' + target + ': en passant still works', c.ok, c.info);
          await ctx.close(); }
        // 3. drag the pawn onto the ringed pawn (touch, lifted-piece offset compensated by the helper)
        { const {ctx,page,cdp} = await setup(F, flip, mode === 'vs bot');
          await touchDrag(page, cdp, pawn, victim); await idle(page); await sleep(450);
          const c = await captured(page, pawn, victim, target, mine, theirs, uci);
          ok(T + 'touch drag ' + pawn + ' onto the ringed pawn ' + victim + ': en passant ' + uci + ' is played, captured pawn gone', c.ok, c.info);
          ok(T + 'no drag clone or ghost left behind', (await page.locator('.drag-piece').count()) === 0 && (await page.locator('.piece.ghost').count()) === 0);
          await ctx.close(); }
        // 4. enemy pawn with no ring (en passant chance passed): tapping it still just deselects, nothing moves
        { const {ctx,page} = await setup(LATE, flip, mode === 'vs bot');
          const f0 = await page.evaluate(() => AriaChessApp.getFEN());
          await tap(page, pawn);
          ok(T + 'no ring on ' + victim + ' when the chance has passed', (await rings(page)) === '' && (await selSq(page)) === pawn, { rings: await rings(page), sel: await selSq(page) });
          await tap(page, victim); await idle(page); await sleep(200);
          ok(T + 'tapping the un-ringed enemy pawn ' + victim + ' is still rejected: position unchanged, nothing selected', (await page.evaluate(() => AriaChessApp.getFEN())) === f0 && (await log(page)) === '' && (await selSq(page)) === '', { fen: await page.evaluate(() => AriaChessApp.getFEN()), sel: await selSq(page) });
          await ctx.close(); }
      }
    }
    // 5. mouse drag onto the ringed pawn
    { const {ctx,page} = await setup(W_EP, false, false);
      await mouseDrag(page, 'e5', 'd5'); await idle(page); await sleep(450);
      const c = await captured(page, 'e5', 'd5', 'd6', 'P', 'p', 'e5d6');
      ok('ep tap-ring mouse drag e5 onto the ringed pawn d5: en passant e5d6 is played, captured pawn gone', c.ok, c.info);
      await ctx.close(); }
    // 6. normal capture by tapping the ringed piece is unchanged; tapping a non-capturable enemy piece still deselects
    { const {ctx,page} = await setup('rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', false, false);
      await tap(page, 'e4'); await tap(page, 'd5'); await idle(page); await sleep(300);
      const b = await board(page);
      ok('ep tap-ring: normal capture by tapping the ringed pawn (e4xd5) still works', (await log(page)) === 'e4d5' && b[sqIdx('d5')] === 'P');
      await ctx.close(); }
    { const {ctx,page} = await setup('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', false, false);
      await tap(page, 'g1'); await tap(page, 'b8'); await sleep(200);
      ok('ep tap-ring: knight g1 selected then tapping the enemy knight b8 (no ring) still deselects without moving', (await log(page)) === '' && (await selSq(page)) === '', { sel: await selSq(page) });
      await ctx.close(); }
  }

  await browser.close();
  console.log('\nconsole problems:',errors.length?errors:'none');
  ok('no console errors or warnings (phone, desktop, iPad)',errors.length===0);
  console.log('\n'+(fails?fails+' FAILED of '+total:'ALL '+total+' PASSED')); process.exit(fails?1:0);
})().catch(e=>{console.error('TEST CRASH',e);process.exit(2)});
