# Adding avatar characters, items, slots and worlds

Everything about avatars is data. The game code has no character or item ids, slots, worlds or rarities in it.

## Files
- `avatars/characters.json`, `avatars/items.json`, `avatars/rig.json`: the data (checked in).
- Master PNGs: in the art folder passed with `--src` (default `/workspace/aria-chess-avatars/full`, or `$ARIA_AVATAR_SRC`). Paths in the JSON are relative to it.
- `assets/avatars/`: generated output (WebP layers `hd/` 2048 and `sd/` 1024, `mini/` 256 head-and-torso crops, `icons/` and `icons/locked/` silhouettes, `avatars.json`). Don't edit by hand.

## Art rules
- Every character / item layer is a 2048x2048 RGBA PNG on the shared rig (`rig.json` anchors), straight alpha, transparent pixels (0,0,0,0). No per-character offsets: an item drawn once fits every character.
- Icons are 256x256 RGBA. Name files after the id: `items/<id>.png`, `icons/item-<id>.png`, `characters/<id>.png`, `icons/char-<id>.png`.
- Layers are stacked by `z` (slot z from `rig.json` slots). A character's `frontOverlay` (e.g. the unicorn horn) is always drawn last and its z must be above every slot.

## JSON fields
- Character: `id`, `name`, `world`, `file`, `icon`, `z` (20), optional `frontOverlay: {file, z}`.
- Item: `id`, `name`, `slot`, `z` (= the slot's z), `rarity`, `world`, `file`, `icon`, optional `starter: true` (free for new players) and `grantToExisting: true` (also give a new starter to existing players).
- `rig.json`: `slots` (`[{id, label, emoji, z}]`, in tray order), `rarities` (`{id: {weight, label}}`, weight per locked item), `worlds` (`{id: {name, theme}}`), `unlocks.starsPerUnlock`, `defaults` (`character`, `equipped`), `miniCrop`, `outputs` (sizes and WebP quality).

## Build
```
python3 tools/build-avatars.py --check   # validate only
python3 tools/build-avatars.py           # validate + write assets/avatars (only changed layers are re-encoded)
node src/build.js                         # rebuild index.html (inlines assets/avatars/avatars.json)
node test-avatars.js                      # data, unlock and fixture tests
```
The build stops with one line per problem: missing file, unknown slot / rarity / world, z not matching its slot, duplicate id, wrong size or no real alpha.

## Add a slot or a world
- Slot: add `{id, label, emoji, z}` to `rig.json` `slots` where it should sit in the tray, then use it in items.
- World: add `{id: {name, theme}}` to `rig.json` `worlds`.
New items start locked for existing players and join the unlock pool; saved ids that no longer exist are ignored.
