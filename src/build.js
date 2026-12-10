// Assembles src/*.{css,html,js} into the single-file ../index.html
const fs=require('fs'),path=require('path');
const rd=(f)=>fs.readFileSync(path.join(__dirname,f),'utf8');
const C='<'+'/script>';
const head='<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n'+
'<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">\n'+
'<meta name="apple-mobile-web-app-capable" content="yes">\n<meta name="mobile-web-app-capable" content="yes">\n'+
'<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">\n<meta name="apple-mobile-web-app-title" content="Aria Chess">\n'+
'<meta name="format-detection" content="telephone=no">\n<meta name="theme-color" content="#dcd6ff">\n'+
'<link rel="apple-touch-icon" href="assets/apple-touch-icon.png">\n<link rel="icon" href="assets/apple-touch-icon.png">\n'+
'<title>Aria Chess</title>\n<style>'+rd('style.css')+'</style>\n</head>\n<body>\n';
const sc=(id,f,note)=>'<script id="'+id+'">\n'+(note||'')+rd(f)+C+'\n';
const out=head+rd('body.html')+
 '\n<!-- ENGINE: pure functions over a plain state object, no DOM. State: {board:Array(64), turn:"w"|"b", castling:"KQkq" subset, ep:square|-1, halfmove, fullmove}. Squares: 0=a8 ... 63=h1. Pieces: PNBRQK white, pnbrqk black, 0 empty. -->\n'+
 sc('engine','engine.js')+
 '<!-- AI: easy / medium / hard. Runs in a Web Worker built from the engine + this source. -->\n'+sc('ai','ai.js')+
 '<!-- PIECE ART (placeholders): one inline SVG per piece. Real art goes in THEMES[x].pieces (see themes script). -->\n'+sc('art','art.js')+
 sc('sfx','sfx.js')+sc('pieceboxes','piece-boxes.js')+sc('themes','themes.js')+sc('fx','fx.js')+sc('ui','ui.js')+'</body>\n</html>\n';
fs.writeFileSync(path.join(__dirname,'..','index.html'),out);
console.log('built index.html',out.length,'bytes');
