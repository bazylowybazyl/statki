# szybkie szukanie kadru z fotela: python szukaj.py znacznik d1,d2,… pochyl
import sys, numpy as np
import rysunek as RY, miasto_numpy as M, szybki as SZ, scena as S, podglad_b as PB, bryly_kolejki as K, bryly_parku as BP, golfsztrom as F
from PIL import Image, ImageDraw
zn, ds, po = sys.argv[1], [float(q) for q in sys.argv[2].split(',')], float(sys.argv[3]); P0,C0=PB.grunt(); kl=M.klocki(); c=(kl['c'][:,:3]/255.)**2; C1=(c*np.where(kl['c'][:,3]>200,1.3,.8)[:,None]).astype(np.float32); W,H=640,360
L=[SZ.trojkaty(q()) for q in (K.struny,K.kolumny,K.belka_golfsztromu,BP.siatka_wysp)]; im0=Image.new('RGB',(W*3,H*(-(-len(ds)//3))))
for i,d in enumerate(ds):
    k=S.fotel(F.s_zn(zn)+d,0,pochyl=po); o=RY.Oko(k,W,H); im=np.zeros((W*H,3),np.float32); o.plamki(P0,13.0,C0,im); o.plamki(kl['p'],9.0,C1,im)
    for T,C in L:
        p,n,s=RY.probki(T.astype(float),o)
        if len(p): o.plamki(p,np.maximum(s,.05),RY.cieniuj(T.astype(float),C.astype(float))[n].astype(np.float32),im)
    r=RY.tonuj(im).reshape(H,W,3); r[(o.zb>1e8).reshape(H,W)]=(.02,.025,.05); q=Image.fromarray((r*255).astype(np.uint8)); ImageDraw.Draw(q).text((8,6),f'{zn}+{d:.0f}',(255,255,255)); im0.paste(q,((i%3)*W,(i//3)*H))
im0.save(M.ROB/f'szukaj_{zn}.png')
