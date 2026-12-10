// Assembles src/*.{css,html,js} into the single-file ../index.html
const fs=require('fs'),path=require('path');
const rd=(f)=>fs.readFileSync(path.join(__dirname,f),'utf8');
// Fredoka (SIL OFL 1.1, see assets/ui/fonts/OFL.txt), Latin subset, inlined so the single-file game works offline and from file://
const FONT='@font-face{font-family:"AriaCandy";src:url(data:font/woff2;base64,'+fs.readFileSync(path.join(__dirname,'..','assets','ui','fonts','fredoka-latin.woff2')).toString('base64')+') format("woff2");font-weight:400 700;font-style:normal;font-display:block}\n';
const C='<'+'/script>';
// Sound pack manifest -> compact table inlined into audio.js (keys: sfx name, or music_<theme>/music_title)
const AM=JSON.parse(fs.readFileSync(path.join(__dirname,'..','assets','audio','manifest.json'),'utf8')).sounds, AMAN={};
Object.keys(AM).forEach((k)=>{const s=AM[k],e={p:s.m4a.replace(/\.m4a$/,''),v:s.suggested_volume,t:s.type};if(s.loop){e.loop=true;e.s=s.loop_start_s;e.e=s.loop_end_s;}AMAN[k]=e;});
const head='<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n'+
'<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">\n'+
'<meta name="apple-mobile-web-app-capable" content="yes">\n<meta name="mobile-web-app-capable" content="yes">\n'+
'<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">\n<meta name="apple-mobile-web-app-title" content="Aria Chess">\n'+
'<meta name="format-detection" content="telephone=no">\n<meta name="theme-color" content="#dcd6ff">\n'+
'<link rel="apple-touch-icon" sizes="180x180" href="assets/apple-touch-icon.png">\n<link rel="icon" type="image/png" sizes="32x32" href="assets/favicon-32.png">\n'+
'<link rel="icon" type="image/png" sizes="192x192" href="assets/favicon-192.png">\n<link rel="icon" type="image/png" sizes="512x512" href="assets/favicon-512.png">\n'+
'<script id="apph">(function(){var d=document.documentElement;function s(){var h=window.innerHeight;if(h>0)d.style.setProperty("--app-h",h+"px");}window.AriaAppH=s;s();window.addEventListener("resize",s);window.addEventListener("orientationchange",function(){s();setTimeout(s,150);setTimeout(s,500);});window.addEventListener("pageshow",s);window.addEventListener("load",s);document.addEventListener("DOMContentLoaded",s);if(window.visualViewport)window.visualViewport.addEventListener("resize",s);})();'+C+'\n'+
'<title>Aria Chess</title>\n<style>'+FONT+rd('style.css')+'</style>\n</head>\n<body>\n';
const sc=(id,f,note)=>'<script id="'+id+'">\n'+(note||'')+rd(f)+C+'\n';
const out=head+rd('body.html')+
 '\n<!-- ENGINE: pure functions over a plain state object, no DOM. State: {board:Array(64), turn:"w"|"b", castling:"KQkq" subset, ep:square|-1, halfmove, fullmove}. Squares: 0=a8 ... 63=h1. Pieces: PNBRQK white, pnbrqk black, 0 empty. -->\n'+
 sc('engine','engine.js')+
 '<!-- AI: easy / medium / hard. Runs in a Web Worker built from the engine + this source. -->\n'+sc('ai','ai.js')+
 '<!-- PIECE ART (placeholders): one inline SVG per piece. Real art goes in THEMES[x].pieces (see themes script). -->\n'+sc('art','art.js')+
 sc('sfx','sfx.js')+sc('unlocks','unlocks.js')+sc('avatars','avatar.js','const ARIA_AVATARS='+JSON.stringify(JSON.parse(fs.readFileSync(path.join(__dirname,'..','assets','avatars','avatars.json'),'utf8')))+';\n')+sc('audio','audio.js','const ARIA_AUDIO_MANIFEST='+JSON.stringify(AMAN)+';\n')+sc('pieceboxes','piece-boxes.js')+sc('themes','themes.js')+sc('lite','lite.js')+sc('fx','fx.js')+sc('titlefx','title.js')+sc('ui','ui.js')+'</body>\n</html>\n';
fs.writeFileSync(path.join(__dirname,'..','index.html'),out);
console.log('built index.html',out.length,'bytes');
