#!/usr/bin/env python3
"""Rebuild the 60 theme piece sprites from the raw generated art. Mode "true" = uniform scale only (what the game ships); mode "stretch" = the old pipeline with the 1.0-1.45x horizontal widening (kept for reproducibility; it reproduces the old sprites pixel for pixel).
Needs the raw generations in /workspace/aria-*-work/ (not part of the repo). Usage: python3 tools/rebuild-pieces.py true <outdir>   then save as lossless WebP into assets/themes/<theme>/ and run tools/measure-pieces.py + node src/build.js."""
import sys, os, numpy as np
from PIL import Image
from scipy import ndimage
W='/workspace/'
CODES=['wK','wQ','wR','wB','wN','wP','bK','bQ','bR','bB','bN','bP']
S=512; M=12; BASE=S-M
def key(path):
    a=np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    R,G,B=a[...,0],a[...,1],a[...,2]
    gd=G-np.maximum(R,B)
    border=np.concatenate([gd[:8].ravel(),gd[-8:].ravel(),gd[:,:8].ravel(),gd[:,-8:].ravel()])
    bgd=np.median(border)
    lo,hi=25.0,bgd*0.75
    alpha=np.clip((hi-gd)/(hi-lo),0,1)
    mask=alpha>0.5
    lab,nl=ndimage.label(mask)
    sizes=ndimage.sum(mask,lab,range(1,nl+1))
    keep=np.zeros_like(mask)
    for i,s in enumerate(sizes):
        if s>=0.01*sizes.max(): keep|=lab==(i+1)
    keep=ndimage.binary_fill_holes(keep)
    near=ndimage.binary_dilation(keep,iterations=4)
    alpha=np.where(near,alpha,0)
    alpha[keep & ndimage.binary_erosion(keep,iterations=3)]=1.0
    alpha[alpha<0.03]=0
    mx=np.maximum(R,B)
    G2=np.minimum(G,mx+4)
    out=np.dstack([R,G2,B,alpha*255]).clip(0,255).astype(np.uint8)
    return Image.fromarray(out,'RGBA')

TH0={'K':S-2*M,'Q':468,'B':440,'N':430,'R':380,'P':312}
THEMES={
 'candy-castle':dict(D='aria-candy-work/',src={n:'h_'+n for n in CODES},TH=TH0,TW={'K':385,'Q':365,'B':320,'N':312,'R':355,'P':305},MAXS={k:1.3 for k in TH0},MINS=1.0),
 'enchanted-forest':dict(D='aria-enchanted-forest-work/',src={n:'raw_'+n for n in CODES},TH=TH0,TW={'K':385,'Q':345,'B':320,'N':300,'R':355,'P':375},MAXS={'K':1.3,'Q':1.4,'B':1.3,'N':1.45,'R':1.3,'P':1.4},MINS=0.9,dark_b=True),
 'rainbow-unicorn-meadow':dict(D='aria-rainbow-unicorn-meadow-work/',src={n:'h_'+n for n in CODES},TH=dict(TH0,P=310),TW={'K':400,'Q':390,'B':345,'N':335,'R':360,'P':375},MAXS={k:1.3 for k in TH0},MINS=0.8),
 'starry-night-space':dict(D='aria-starry-night-space-work/',src={'wK':'i_wK','wQ':'j3_wQ','wR':'i_wR','wB':'j4_wB','wN':'j3_wN','wP':'j3_wP','bK':'j4_bK','bQ':'j3_bQ','bR':'i_bR','bB':'j4_bB','bN':'k3_bN','bP':'q0_bP'},TH=dict(TH0,P=340),TW={'K':385,'Q':365,'B':320,'N':312,'R':355,'P':375},MAXS={k:1.3 for k in TH0},MINS=1.0,rim=True),
 'under-the-sea':dict(D='aria-under-the-sea-work/',src={n:n+'_raw'+({'wP':'6','bP':'7','bQ':'7','bB':'7'}.get(n,'1')) for n in CODES},TH=TH0,TW={'K':385,'Q':370,'B':345,'N':320,'R':360,'P':375},MAXS={k:1.3 for k in TH0},MINS=0.9,clean=True),
}
def rim(arr):
    al=arr[...,3]>=250
    d=ndimage.distance_transform_edt(al)
    w=np.clip(1-(d-1)/4.0,0,1)*al*0.55
    w=ndimage.gaussian_filter(w,0.8)*al
    r=np.array([176,168,236],np.float32)
    rgb=arr[...,:3].astype(np.float32)
    rgb=rgb*(1-w[...,None])+r*w[...,None]
    arr[...,:3]=rgb.clip(0,255).astype(np.uint8)
    return arr
def clean(arr):
    al=arr[...,3]
    arr[al<=3]=0
    m=(al>0)&(al<255)
    mx=np.maximum(arr[...,0],arr[...,2]).astype(int)
    g=np.minimum(arr[...,1].astype(int),mx+2)
    arr[...,1]=np.where(m,g,arr[...,1])
    return arr
def build(slug,mode,outdir,maxw=S-2*M):
    c=THEMES[slug]; os.makedirs(outdir,exist_ok=True); info={}
    for n in CODES:
        k=n[1]
        im=key(W+c['D']+c['src'][n]+'.jpg')
        al=np.asarray(im)[...,3]
        ys,xs=np.where(al>8)
        cr=im.crop((xs.min(),ys.min(),xs.max()+1,ys.max()+1))
        sc=c['TH'][k]/cr.height
        if mode=='stretch':
            sx=min(c['MAXS'][k],max(c['MINS'],c['TW'][k]/(cr.width*sc)))
        else:
            sx=1.0
            if cr.width*sc>maxw: sc=maxw/cr.width   # uniform down-scale if too wide for the canvas
        nw,nh=round(cr.width*sc*sx),round(cr.height*sc)
        cc=cr.convert('RGBa').resize((nw,nh),Image.LANCZOS).convert('RGBA')
        canvas=Image.new('RGBA',(S,S),(0,0,0,0))
        canvas.paste(cc,((S-nw)//2,BASE-nh),cc)
        arr=np.asarray(canvas).copy()
        if c.get('dark_b') and n[0]=='b':
            f=arr[...,:3].astype(np.float32); mx=f.max(-1); mn=f.min(-1); L=f.mean(-1)
            sat=(mx-mn)/np.maximum(mx,1)
            w=np.clip((170-L)/60,0,1)*np.clip((sat-0.2)/0.2,0,1)
            arr[...,:3]=(f*(1-0.22*w[...,None])).clip(0,255).astype(np.uint8)
        arr[arr[...,3]==0]=0
        if c.get('rim') and n[0]=='b': arr=rim(arr)
        if c.get('clean'): arr=clean(arr)
        arr[arr[...,3]==0]=0
        Image.fromarray(arr,'RGBA').save(outdir+'/'+n+'.png')
        info[n]=(cr.width,cr.height,round(cr.width/cr.height,3),nw,nh,round(sx,2))
    return info
if __name__=='__main__':
    mode=sys.argv[1]; out=sys.argv[2]
    for slug in THEMES:
        info=build(slug,mode,out+'/'+slug)
        print(slug)
        for n,v in info.items(): print(' ',n,'raw %dx%d asp %.3f -> %dx%d sx %.2f'%v if False else ' '.join(map(str,(n,)+v)))
