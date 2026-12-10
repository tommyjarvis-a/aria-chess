#!/usr/bin/env python3
"""Validates the avatar data and builds the game's avatar assets. Everything is data-driven: see ADDING-AVATARS.md.

  python3 tools/build-avatars.py [--src DIR] [--data avatars] [--out assets/avatars] [--check]

--src   folder with the master PNGs named in the JSON (default: $ARIA_AVATAR_SRC or /workspace/aria-chess-avatars/full)
--data  folder with characters.json, items.json, rig.json (default: avatars)
--out   output folder (default: assets/avatars)
--check validate only, write nothing
Idempotent: a layer is re-encoded only when its master PNG or the output settings change (out/build-cache.json).
Exits 1 with one line per problem when the data is wrong.
"""
import json, os, sys, hashlib, argparse

ap = argparse.ArgumentParser()
ap.add_argument('--src', default=os.environ.get('ARIA_AVATAR_SRC', '/workspace/aria-chess-avatars/full'))
ap.add_argument('--data', default='avatars'); ap.add_argument('--out', default='assets/avatars'); ap.add_argument('--check', action='store_true')
A = ap.parse_args()
errs = []
def err(m): errs.append(m)
def load(n):
    try: return json.load(open(os.path.join(A.data, n)))
    except Exception as e: err(f'{n}: cannot read ({e})'); return {}
rig, CH, IT = load('rig.json'), load('characters.json'), load('items.json')
if errs: print('\n'.join('ERROR ' + e for e in errs)); sys.exit(1)
size = rig.get('canvas', {}).get('width', 2048)
slots = rig.get('slots') or []; slot_z = {s['id']: s['z'] for s in slots}
rar, worlds = rig.get('rarities') or {}, rig.get('worlds') or {}
if not slots: err('rig.json: "slots" is missing (list of {id,label,emoji,z} in tray order)')
if not rar: err('rig.json: "rarities" is missing ({id:{weight,label}})')
for s in slots:
    for k in ('id', 'label', 'z'):
        if k not in s: err(f'rig.json slot {s}: missing "{k}"')
if len(slot_z) != len(slots): err('rig.json: duplicate slot id')
for r, v in rar.items():
    if not isinstance(v.get('weight'), (int, float)) or v['weight'] <= 0: err(f'rig.json rarity "{r}": weight must be a positive number')
ids = {}
def uniq(i, where):
    if not i or not isinstance(i, str): err(f'{where}: missing id'); return
    if i in ids: err(f'{where}: duplicate id "{i}" (also in {ids[i]})')
    ids[i] = where
def need_file(rel, where):
    if not rel: err(f'{where}: missing file name'); return False
    if not os.path.isfile(os.path.join(A.src, rel)): err(f'{where}: file not found: {rel}'); return False
    return True
chars = CH.get('characters') or []; items = IT.get('items') or []
if not chars: err('characters.json: no characters')
for c in chars:
    w = f'characters.json "{c.get("id")}"'; uniq(c.get('id'), w)
    if c.get('world') not in worlds: err(f'{w}: unknown world "{c.get("world")}" (add it to rig.json "worlds")')
    if not isinstance(c.get('z'), (int, float)): err(f'{w}: z must be a number')
    need_file(c.get('file'), w); need_file(c.get('icon'), w)
    fo = c.get('frontOverlay')
    if fo:
        fid = os.path.splitext(os.path.basename(fo.get('file', '')))[0]; uniq(fid, w + ' frontOverlay'); need_file(fo.get('file'), w + ' frontOverlay')
        if not isinstance(fo.get('z'), (int, float)) or fo['z'] <= max(slot_z.values() or [0]): err(f'{w}: frontOverlay z must be above every slot z')
for i in items:
    w = f'items.json "{i.get("id")}"'; uniq(i.get('id'), w)
    if i.get('slot') not in slot_z: err(f'{w}: unknown slot "{i.get("slot")}" (slots: {", ".join(slot_z)})')
    elif i.get('z') != slot_z[i['slot']]: err(f'{w}: z {i.get("z")} does not match slot "{i["slot"]}" z {slot_z[i["slot"]]}')
    if i.get('rarity') not in rar: err(f'{w}: unknown rarity "{i.get("rarity")}"')
    if i.get('world') not in worlds: err(f'{w}: unknown world "{i.get("world")}"')
    if not i.get('name'): err(f'{w}: missing name')
    need_file(i.get('file'), w); need_file(i.get('icon'), w)
d = rig.get('defaults', {})
if d.get('character') not in [c.get('id') for c in chars]: err(f'rig.json defaults.character "{d.get("character")}" is not a character')
for s, iid in (d.get('equipped') or {}).items():
    it = next((x for x in items if x.get('id') == iid), None)
    if not it or it.get('slot') != s or not it.get('starter'): err(f'rig.json defaults.equipped {s}: "{iid}" must be a starter item in that slot')
if not any(i.get('starter') for i in items): err('items.json: no starter items ("starter": true)')
from PIL import Image
def check_img(rel, w, layer=True):
    try: im = Image.open(os.path.join(A.src, rel))
    except Exception as e: err(f'{w}: cannot open {rel} ({e})'); return
    if im.mode != 'RGBA': err(f'{w}: {rel} is {im.mode}, needs RGBA with real alpha')
    elif layer and im.size != (size, size): err(f'{w}: {rel} is {im.size[0]}x{im.size[1]}, the rig is {size}x{size}')
    elif im.getchannel('A').getextrema()[0] != 0 or not im.getchannel('A').getbbox(): err(f'{w}: {rel} has no real transparency')
if not errs:
    for c in chars:
        check_img(c['file'], f'characters.json "{c["id"]}"'); check_img(c['icon'], f'characters.json "{c["id"]}" icon', False)
        if c.get('frontOverlay'): check_img(c['frontOverlay']['file'], f'characters.json "{c["id"]}" frontOverlay')
    for i in items: check_img(i['file'], f'items.json "{i["id"]}"'); check_img(i['icon'], f'items.json "{i["id"]}" icon', False)
if errs: print('\n'.join('ERROR ' + e for e in errs)); print(f'{len(errs)} problem(s); nothing was built.'); sys.exit(1)
print(f'data OK: {len(chars)} characters, {len(items)} items, {len(slots)} slots, {len(worlds)} worlds')
if A.check: sys.exit(0)

O = rig.get('outputs', {}); AL = O.get('align', 16); MC = rig['miniCrop']
settings = json.dumps([O, MC, size], sort_keys=True)
cache_p = os.path.join(A.out, 'build-cache.json')
try: cache = json.load(open(cache_p))
except Exception: cache = {}
built = skipped = 0
def save(im, p, q): os.makedirs(os.path.dirname(p), exist_ok=True); im.save(p, 'WEBP', quality=q, method=6)
def stamp(rel): st = os.stat(os.path.join(A.src, rel)); return hashlib.md5(f'{st.st_size}:{int(st.st_mtime)}:{settings}'.encode()).hexdigest()
def layer(kind, lid, rel):
    global built, skipped
    key = f'{kind}/{lid}'; sg = stamp(rel); c = cache.get(key)
    outs = [f'{A.out}/hd/{kind}/{lid}.webp', f'{A.out}/sd/{kind}/{lid}.webp']
    if c and c['sig'] == sg and all(os.path.exists(p) for p in outs) and (not c['mini'] or os.path.exists(f'{A.out}/mini/{kind}/{lid}.webp')):
        skipped += 1; return {'box': c['box'], 'mini': c['mini']}
    im = Image.open(os.path.join(A.src, rel)).convert('RGBA'); bb = im.getchannel('A').getbbox()
    b = (bb[0] // AL * AL, bb[1] // AL * AL, min(size, -(-bb[2] // AL) * AL), min(size, -(-bb[3] // AL) * AL))
    hd = im.crop(b); save(hd, outs[0], O['hd']['quality'])
    sc = O['sd']['scale']; save(hd.resize((round(hd.width * sc), round(hd.height * sc)), Image.LANCZOS), outs[1], O['sd']['quality'])
    m = im.crop((MC['x'], MC['y'], MC['x'] + MC['size'], MC['y'] + MC['size'])); has = m.getchannel('A').getbbox() is not None
    if has: save(m.resize((MC['px'], MC['px']), Image.LANCZOS), f'{A.out}/mini/{kind}/{lid}.webp', O['icon']['quality'])
    cache[key] = {'sig': sg, 'box': [b[0], b[1], b[2] - b[0], b[3] - b[1]], 'mini': has}; built += 1
    return {'box': cache[key]['box'], 'mini': has}
def icon(kind, lid, rel, locked=False):
    global built, skipped
    key = f'icon/{kind}/{lid}'; sg = stamp(rel); p = f'{A.out}/icons/{kind}/{lid}.webp'; pl = f'{A.out}/icons/locked/{lid}.webp'
    if cache.get(key) == sg and os.path.exists(p) and (not locked or os.path.exists(pl)): skipped += 1; return
    im = Image.open(os.path.join(A.src, rel)).convert('RGBA'); save(im, p, O['icon']['quality'])
    if locked:
        L = O['lockedIcon']; s = Image.new('RGBA', im.size, tuple(L['rgb']) + (0,)); s.putalpha(im.getchannel('A')); save(s, pl, L['quality'])
    cache[key] = sg; built += 1
out = {'v': 1, 'canvas': size, 'mini': [MC['x'], MC['y'], MC['size']], 'slots': slots, 'rarities': rar, 'worlds': worlds,
       'starsPerUnlock': rig['unlocks']['starsPerUnlock'], 'defaults': d, 'characters': [], 'items': []}
for c in chars:
    e = {'id': c['id'], 'name': c['name'], 'world': c['world'], 'z': c['z']}; e.update(layer('c', c['id'], c['file'])); icon('c', c['id'], c['icon'])
    if c.get('frontOverlay'):
        fo = c['frontOverlay']; fid = os.path.splitext(os.path.basename(fo['file']))[0]; f = {'id': fid, 'z': fo['z']}; f.update(layer('c', fid, fo['file'])); e['front'] = f
    out['characters'].append(e)
for i in items:
    e = {k: i[k] for k in ('id', 'name', 'slot', 'z', 'rarity', 'world')}
    for k in ('starter', 'grantToExisting'):
        if i.get(k): e[k] = True
    e.update(layer('i', i['id'], i['file'])); icon('i', i['id'], i['icon'], True); out['items'].append(e)
os.makedirs(A.out, exist_ok=True)
json.dump(out, open(os.path.join(A.out, 'avatars.json'), 'w'), indent=1, ensure_ascii=False)
json.dump(cache, open(cache_p, 'w'), indent=0, sort_keys=True)
print(f'built {built}, up to date {skipped}; wrote {A.out}/avatars.json')
