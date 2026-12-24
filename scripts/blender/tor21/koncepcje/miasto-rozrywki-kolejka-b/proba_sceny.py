import sys; sys.path.insert(0,'.'); sys.stdout.reconfigure(encoding='utf-8')
import time, numpy as np, miasto_numpy as M; M.atrapy()
import bpy
import scena as S, uklad as U, golfsztrom as F
t=time.time(); S.podmien_uklad(); print('układ', time.time()-t)
x,g=np.meshgrid(np.arange(16900,20300,400.),np.arange(800,2300,300.)); print(U.wysokosc(x,g).round()); print(U.lad(x,g).round())
import wzory
S.postaw_stale(lambda *a: print(*a, round(time.time()-t,1)))
S.postaw_ruch(100.0, print); 
for n,(f,t1,tp) in S.KADRY().items():
    try: k=f(); print(n, k['oko'].round(), k['przod'].round(2), round(t1))
    except Exception as e: print(n,'!!',repr(e))
