// Regenerates CREDITS.md from the per-world music manifests (assets/audio/music/<world>.json). Usage: node tools/build-credits.js
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..', 'assets', 'audio', 'music'), worlds = ['candy', 'forest', 'sea', 'space', 'meadow'];
const by = [], zero = [];
worlds.forEach((w) => {
  const m = JSON.parse(fs.readFileSync(path.join(dir, w + '.json'), 'utf8'));
  m.tracks.forEach((t) => (t.credit_required ? by : zero).push({ w: m.world_name, t: t }));
});
const L = ['# Aria Chess music credits', '', 'Background music for the five Aria Chess worlds. The in-game Credits screen shows the same list, read from assets/audio/music/<world>.json.', '',
  '## Music under Creative Commons Attribution 4.0 (' + by.length + ' tracks)', ''];
by.forEach((x) => { L.push('*World: ' + x.w + '*  '); L.push(x.t.attribution.split('\n').join('  \n')); L.push(''); });
L.push('## Music dedicated to the public domain under CC0 1.0 (' + zero.length + ' tracks)', '', 'CC0 needs no credit; the authors are listed here to thank them.', '');
zero.forEach((x) => L.push('- *' + x.w + '*: ' + x.t.title + ' by ' + x.t.author + '. Source: ' + x.t.source_url));
L.push('', 'CC0 1.0: https://creativecommons.org/publicdomain/zero/1.0/', '', 'Quinklette is offered by its author under CC BY 4.0, OGA-BY 3.0 and CC0; it is used here under CC0 1.0.', '',
  'The sound effects, the title jingle and the fallback loops (assets/audio/) were made for Aria Chess by Game Sound and are CC0 1.0.', '');
fs.writeFileSync(path.join(__dirname, '..', 'CREDITS.md'), L.join('\n'));
console.log('CREDITS.md written:', by.length, 'CC BY +', zero.length, 'CC0');
