"""Previa 64x64 dos herois recortados (reducao suave + saturacao). Uso: python tools/preview_herois_64.py"""
from pathlib import Path
from PIL import Image, ImageEnhance
import numpy as np
R=Path('assets/src/herois_recortes'); N=64; Z=4
ANIMS=['parado_a','andar_frente','andar_tras','andar_esquerda','andar_direita','corrida','pulo','ataque','dano','vitoria','item']
def load(who):
    fr={a:sorted(R.glob(f'{who}/{a}_*.png'),key=lambda p:int(p.stem.split('_')[-1])) for a in ANIMS}
    REF={'parado_a':'parado_a','andar_frente':'andar_frente','andar_tras':'andar_frente','andar_esquerda':'andar_frente','andar_direita':'andar_frente',
         'corrida':'corrida','pulo':'corrida','ataque':'ataque','dano':'ataque','vitoria':'vitoria','item':'vitoria'}
    hs={a:np.median([Image.open(p).height for p in fr[a]]) for a in ('parado_a','andar_frente','corrida')}
    hs['ataque']=Image.open(fr['ataque'][3]).height; hs['vitoria']=Image.open(fr['vitoria'][1]).height
    # paleta comum do personagem
    big=Image.new('RGB',(1,1))
    imgs={}
    for a,ps in fr.items():
        sc=(58 if REF[a]!='corrida' else 54)/hs[REF[a]]
        ims=[Image.open(q) for q in ps]
        sc=min(sc,63/max(i.height for i in ims),63/max(i.width for i in ims))
        out=[]
        for p in ps:
            im=Image.open(p).convert('RGBA')
            a_=im.split()[3]; im=ImageEnhance.Color(im.convert('RGB')).enhance(1.35); im.putalpha(a_)
            w,h=max(1,round(im.width*sc)),max(1,round(im.height*sc))
            s=im.resize((w,h),Image.BOX)
            al=np.array(s)[:,:,3]
            out.append((s,al))
        imgs[a]=out
    allpx=np.concatenate([np.array(s)[al>128][:,:3] for v in imgs.values() for s,al in v])
    pal=Image.fromarray(allpx.reshape(1,-1,3).astype(np.uint8)).quantize(24,method=Image.MEDIANCUT)
    res={}
    for a,v in imgs.items():
        L=[]
        for s,al in v:
            q=np.array(s.convert('RGB').quantize(palette=pal,dither=Image.NONE).convert('RGB'))
            rgba=np.dstack([q,np.where(al>128,255,0)]).astype(np.uint8)
            c=Image.new('RGBA',(N,N))
            t=Image.fromarray(rgba).crop((0,0,min(N,rgba.shape[1]),min(N,rgba.shape[0])))
            c.alpha_composite(t,((N-t.width)//2,N-1-t.height))
            L.append(c)
        res[a]=L
    return res
def main():
    J,S=load('jose'),load('sakura')
    Path('docs/arte').mkdir(exist_ok=True)
    cols=len(ANIMS); W=cols*N*Z; H=2*N*Z
    frames=[]
    for t in range(12):
        f=Image.new('RGBA',(W,H),(95,140,90,255))
        for r,ch in enumerate((J,S)):
            for c,a in enumerate(ANIMS):
                L=ch[a]; im=L[t%len(L)].resize((N*Z,N*Z),Image.NEAREST)
                f.alpha_composite(im,(c*N*Z,r*N*Z))
        frames.append(f.convert('RGB'))
    frames[0].save('docs/arte/herois-64-preview.gif',save_all=True,append_images=frames[1:],duration=150,loop=0)


if __name__=='__main__':
    main()
