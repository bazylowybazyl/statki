import sys; from PIL import Image, ImageChops; import numpy as np
a=Image.open(sys.argv[1]).convert('RGB'); b=Image.open(sys.argv[2]).convert('RGB'); A=np.asarray(a).astype(int); B=np.asarray(b).astype(int); d=np.abs(A-B).max(2)
print('ponad 8: %.2f%%, ponad 32: %.2f%%, średnio %.2f'%((d>8).mean()*100,(d>32).mean()*100,(B-A).mean()))
K=64; h,w=d.shape; k=[(abs((B-A)[y:y+K,x:x+K].mean((0,1))).max(),x,y) for y in range(0,h,K) for x in range(0,w,K)]; k.sort(reverse=True); print('kafelki',[(round(float(v),1),x,y) for v,x,y in k[:6]])
Image.fromarray(np.clip(d*3,0,255).astype('uint8')).resize((1280,720)).save(sys.argv[3]+'-roznica.png')
v,x,y=k[0]; x=min(max(0,x-150),w-480); y=min(max(0,y-100),h-360); c=Image.new('RGB',(960*1,360)); c.paste(a.crop((x,y,x+480,y+360)),(0,0)); c.paste(b.crop((x,y,x+480,y+360)),(480,0)); c.resize((1440,540),Image.NEAREST).save(sys.argv[3]+'-wycinek.png')
