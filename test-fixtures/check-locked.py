# prints how many locked-silhouette icons exist and how many are not one flat colour
import glob, json, sys
from PIL import Image
bad = n = 0
for f in glob.glob(sys.argv[1] + '/icons/locked/*.webp'):
    im = Image.open(f).convert('RGBA'); n += 1
    if len({p[:3] for p in im.getdata() if p[3] > 200}) > 1: bad += 1
print(json.dumps({'n': n, 'bad': bad}))
