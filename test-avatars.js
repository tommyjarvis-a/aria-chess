// Avatar data + unlock tests: unlock rules and the versioned save (pure), the data build/validation with test fixtures,
// and a fixture character + item + slot showing up in the game. Run: node test-avatars.js   (needs python3 + Pillow, Playwright)
const fs=require('fs'), path=require('path'), cp=require('child_process'), os=require('os');
const U=require('./src/unlocks.js'); const D=require('./assets/avatars/avatars.json');
let fails=0,total=0; const ok=(n,c,x)=>{total++;console.log((c?'PASS ':'FAIL ')+n+(!c&&x!==undefined?'  -> '+JSON.stringify(x).slice(0,400):''));if(!c)fails++;};
let seed=12345; const rnd=()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};
const clone=(o)=>JSON.parse(JSON.stringify(o));
(async()=>{
  // ===== unlock rules + save =====
  const s0=U.fresh(D), st=U.starters(D);
  ok('a new save gets the starter items ('+st.join(', ')+') and the default character + outfit from the data',s0.v===1&&st.length>0&&s0.unlocked.join()===st.join()&&s0.character===D.defaults.character&&s0.equipped.head===D.defaults.equipped.head);
  let r=U.award(s0,{mode:'bot',id:'g1',result:'win'},D,rnd);
  ok('a win vs the bot unlocks exactly 1 locked item',!!r.item&&r.state.unlocked.length===st.length+1&&st.indexOf(r.item)<0&&r.reason==='win');
  ok('the previous state is left untouched',s0.unlocked.length===st.length&&s0.awardedGames.length===0);
  ok('the same game id never awards twice (resume / undo + replay)',U.award(r.state,{mode:'bot',id:'g1',result:'win'},D,rnd).reason==='already');
  ok('two-player games do not count',U.award(s0,{mode:'two',id:'g2',result:'win'},D,rnd).state===s0);
  let s=s0; const res=[]; ['a','b','c'].forEach((g)=>{ const x=U.award(s,{mode:'bot',id:g,result:g==='b'?'draw':'loss'},D,rnd); res.push(x); s=x.state; });
  ok('a loss or draw gives a star; '+D.starsPerUnlock+' stars unlock an item and reset the count',res[0].star&&!res[0].item&&res[1].state.stars===2&&!!res[2].item&&res[2].state.stars===0&&res[2].reason==='stars');
  const cnt={},N=40000; Object.keys(D.rarities).forEach(k=>cnt[k]=0); const IT={}; D.items.forEach(i=>IT[i.id]=i);
  for(let k=0;k<N;k++){ cnt[IT[U.pick(s0,D,rnd)].rarity]++; }
  const pool=U.locked(s0,D), tot=pool.reduce((a,i)=>a+U.weight(i,D),0), exp={}; Object.keys(cnt).forEach(k=>{exp[k]=pool.filter(i=>i.rarity===k).length*U.weight({rarity:k},D)/tot;});
  ok('rarity odds match the data weights within 1.5% ('+Object.keys(cnt).map(k=>k+' '+(100*cnt[k]/N).toFixed(1)+'% vs '+(100*exp[k]).toFixed(1)+'%').join(', ')+')',Object.keys(cnt).every(k=>Math.abs(cnt[k]/N-exp[k])<0.015));
  ok('legendaries are rarest, commons most likely',cnt.legendary<cnt.epic&&cnt.epic<cnt.rare&&cnt.rare<cnt.common);
  const onlyLeg=Object.assign(U.fresh(D),{unlocked:D.items.filter(i=>i.rarity!=='legendary').map(i=>i.id)});
  const rl=U.award(onlyLeg,{mode:'bot',id:'L',result:'win'},D,rnd); ok('with only legendaries left a win still unlocks one',!!rl.item&&IT[rl.item].rarity==='legendary');
  const all=Object.assign(U.fresh(D),{unlocked:D.items.map(i=>i.id),stars:2}); const ra=U.award(all,{mode:'bot',id:'z',result:'win'},D,rnd), rb=U.award(all,{mode:'bot',id:'y',result:'loss'},D,rnd);
  ok('everything unlocked: stops awarding gracefully (no item, no star)',!ra.item&&ra.reason==='all-unlocked'&&!rb.item&&!rb.star&&rb.state.stars===0);
  s=U.fresh(D); for(let g=0;g<300;g++) s=U.award(s,{mode:'bot',id:'m'+g,result:g%3?'win':'loss'},D,rnd).state;
  ok('after many games every item is unlocked exactly once',s.unlocked.length===D.items.length&&new Set(s.unlocked).size===D.items.length);
  const L=U.load({v:1,character:'nobody',equipped:{head:'nope',eyes:'galaxy-visor',feet:'star-booties'},unlocked:['nope','galaxy-visor','star-booties'],stars:99,awardedGames:['x']},D);
  ok('loading a save drops unknown ids safely, keeps known progress, clamps stars',L.unlocked.join()==='galaxy-visor,star-booties'&&L.equipped.eyes==='galaxy-visor'&&!L.equipped.head&&L.character===D.defaults.character&&L.stars===D.starsPerUnlock-1&&L.awardedGames[0]==='x',L);
  ok('junk or missing saves start fresh',U.load('{bad json',D).unlocked.length===st.length&&U.load(null,D).v===1&&U.load({v:0},D).unlocked.length===st.length);

  // ===== data build + validation with fixtures =====
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'aria-av-')), X=JSON.parse(fs.readFileSync('test-fixtures/avatars/extra.json','utf8'));
  const realSrc=process.env.ARIA_AVATAR_SRC||'/workspace/aria-chess-avatars/full', src=tmp+'/src', data=tmp+'/data', out=tmp+'/out';
  fs.mkdirSync(src+'/test',{recursive:true}); for(const d of ['characters','items','icons']) fs.symlinkSync(path.join(realSrc,d),path.join(src,d));
  cp.execFileSync('python3',['-c',"from PIL import Image,ImageDraw\nimport sys\nd=sys.argv[1]\nfor n,s,box,col in [('bunny',2048,(700,500,1350,1900),(255,190,220,255)),('char-bunny',256,(40,30,216,240),(255,190,220,255)),('tail-bow',2048,(1250,1500,1500,1700),(255,80,150,255)),('item-tail-bow',256,(30,60,226,200),(255,80,150,255))]:\n  im=Image.new('RGBA',(s,s),(0,0,0,0)); ImageDraw.Draw(im).ellipse(box,fill=col); im.save(d+'/'+n+'.png')",src+'/test']);
  const mk=(f)=>{ fs.rmSync(data,{recursive:true,force:true}); fs.mkdirSync(data); const rig=JSON.parse(fs.readFileSync('avatars/rig.json')), ch=JSON.parse(fs.readFileSync('avatars/characters.json')), it=JSON.parse(fs.readFileSync('avatars/items.json'));
    rig.slots.push(clone(X.slot)); ch.characters.push(clone(X.character)); it.items.push(clone(X.item)); if(f) f(rig,ch,it);
    fs.writeFileSync(data+'/rig.json',JSON.stringify(rig)); fs.writeFileSync(data+'/characters.json',JSON.stringify(ch)); fs.writeFileSync(data+'/items.json',JSON.stringify(it)); };
  const run=(extra)=>{ try { return {code:0,out:cp.execFileSync('python3',['tools/build-avatars.py','--src',src,'--data',data,'--out',out].concat(extra||[]),{encoding:'utf8',stdio:['ignore','pipe','pipe']})}; } catch(e){ return {code:e.status,out:(e.stdout||'')+(e.stderr||'')}; } };
  mk(); let b=run(['--check']); ok('fixture data (a new character, a new item, a new slot) validates',b.code===0&&/11 characters, 51 items, 9 slots/.test(b.out),b.out);
  mk((rig,ch,it)=>{it.items[it.items.length-1].file='test/missing.png';}); b=run(['--check']); ok('validation rejects a missing file',b.code===1&&/file not found: test\/missing\.png/.test(b.out),b.out);
  mk((rig,ch,it)=>{it.items[it.items.length-1].slot='nose';}); b=run(['--check']); ok('validation rejects a bad slot',b.code===1&&/unknown slot "nose"/.test(b.out),b.out);
  mk((rig,ch,it)=>{it.items[it.items.length-1].id='candy-crown';}); b=run(['--check']); ok('validation rejects a duplicate id',b.code===1&&/duplicate id "candy-crown"/.test(b.out),b.out);
  mk((rig,ch,it)=>{it.items[it.items.length-1].rarity='mythic';}); b=run(['--check']); ok('validation rejects an unknown rarity',b.code===1&&/unknown rarity "mythic"/.test(b.out),b.out);
  mk((rig,ch,it)=>{it.items[it.items.length-1].icon='test/bunny.png'; it.items[it.items.length-1].file='test/char-bunny.png';}); b=run(['--check']); ok('validation rejects a layer that is not on the 2048 rig',b.code===1&&/is 256x256, the rig is 2048x2048/.test(b.out),b.out);
  // build: copy the real outputs (with their cache) so only the fixtures are encoded
  mk(); cp.execFileSync('cp',['-r','assets/avatars',out]); b=run(); const b2=run();
  const OD=JSON.parse(fs.readFileSync(out+'/avatars.json','utf8'));
  ok('the build encodes only the new fixture layers ('+(b.out.match(/built \d+, up to date \d+/)||[''])[0]+')',b.code===0&&/built 4, up to date/.test(b.out)&&fs.existsSync(out+'/hd/c/test-bunny.webp')&&fs.existsSync(out+'/icons/locked/test-tail-bow.webp'),b.out);
  ok('running the build again changes nothing (idempotent)',b2.code===0&&/built 0,/.test(b2.out),b2.out);
  ok('fixture entries are in the built data',OD.characters.some(c=>c.id==='test-bunny')&&OD.items.some(i=>i.id==='test-tail-bow'&&i.slot==='tail')&&OD.slots.some(x=>x.id==='tail'));
  const old=U.award(U.fresh(D),{mode:'bot',id:'o1',result:'win'},D,rnd).state; old.stars=1; const migrated=U.load(clone(old),OD);
  ok('an existing save is intact with the new data, and the new item joins the locked pool',migrated.unlocked.join()===old.unlocked.join()&&migrated.stars===1&&U.locked(migrated,OD).some(i=>i.id==='test-tail-bow'));
  const OD2=clone(OD); OD2.items.find(i=>i.id==='test-tail-bow').starter=true; const OD3=clone(OD2); OD3.items.find(i=>i.id==='test-tail-bow').grantToExisting=true;
  ok('a new starter goes to new saves only, unless grantToExisting',U.fresh(OD2).unlocked.includes('test-tail-bow')&&!U.load(clone(old),OD2).unlocked.includes('test-tail-bow')&&U.load(clone(old),OD3).unlocked.includes('test-tail-bow'));
  ok('fixtures are not in the shipped assets',!fs.existsSync('assets/avatars/hd/c/test-bunny.webp')&&!JSON.stringify(D).includes('test-'));

  // ===== the fixture character / item / slot show up in the game =====
  const game=tmp+'/game'; fs.mkdirSync(game); cp.execFileSync('cp',['-r','src','assets','index.html',game]); fs.rmSync(game+'/assets/avatars',{recursive:true}); cp.execFileSync('cp',['-r',out,game+'/assets/avatars']);
  cp.execFileSync('node',[game+'/src/build.js']);
  const { chromium } = require('/workspace/compressor-balancer-qa/walk-demo-alpha9/pw/node_modules/playwright');
  const br=await chromium.launch(), pg=await (await br.newContext({viewport:{width:1180,height:820}})).newPage(), errs=[];
  pg.on('console',m=>{if(m.type()==='error'||m.type()==='warning')errs.push(m.text());}); pg.on('pageerror',e=>errs.push(e.message));
  await pg.addInitScript((o)=>{ if(!sessionStorage.getItem('x')){sessionStorage.setItem('x','1'); localStorage.setItem('ariaChess.avatar',JSON.stringify(o));} },old);
  await pg.goto('file://'+game+'/index.html'); await pg.waitForSelector('#title:not(.hidden)');
  ok('the existing save loads unchanged in the game with the new data',await pg.evaluate((o)=>{const s=AriaAvatar.save();return s.unlocked.join()===o.unlocked.join()&&s.stars===1;},old));
  await pg.click('#tDress'); for(let k=0;k<12;k++){ if(await pg.evaluate(()=>document.getElementById('avStage').dataset.char==='test-bunny')) break; await pg.click('#avNext'); await pg.waitForTimeout(250); }
  await pg.waitForFunction(()=>document.querySelector('#avStage .avl[data-layer="test-bunny"]'),null,{timeout:5000}).catch(()=>{});
  ok('the fixture character shows in the picker',await pg.evaluate(()=>!!document.querySelector('#avStage .avl[data-layer="test-bunny"]')));
  await pg.click('#avDress'); await pg.waitForTimeout(500);
  ok('the new slot has its tab and section, with the new item locked (silhouette)',await pg.evaluate(()=>!!document.querySelector('.avtab[data-slot="tail"]')&&!!document.querySelector('.avsec[data-slot="tail"] .avitem.locked[data-item="test-tail-bow"] img[src*="icons/locked/test-tail-bow"]')));
  const k=await pg.evaluate(()=>{const s=AriaAvatar.save();s.unlocked.push('test-tail-bow');AriaAvatar._load(s);AriaAvatar.setMode('dress');AriaAvatar.toggle('test-tail-bow');return AriaAvatar.getOutfit().tail;});
  await pg.waitForTimeout(600);
  ok('once unlocked, the new item can be worn and is layered by its slot z',k==='test-tail-bow'&&await pg.evaluate(()=>{const l=[...document.querySelectorAll('#avStage .avl')];const t=l.find(x=>x.dataset.layer==='test-tail-bow');return !!t&&t.style.zIndex==='35';}));
  ok('fixture game: no console errors',errs.length===0,errs);
  await br.close(); fs.rmSync(tmp,{recursive:true,force:true});
  console.log('\n'+(fails?fails+' FAILED of '+total:'ALL '+total+' PASSED')); process.exit(fails?1:0);
})().catch(e=>{console.error('TEST CRASH',e);process.exit(2);});
