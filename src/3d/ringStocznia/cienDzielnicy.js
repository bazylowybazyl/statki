// Wspólne pole wysokości TN. Wygładzenie rośnie z długością rzutu.
// Jedna mapa dla gruntu, fasad z Blendera, małych kamienic i dalekich LOD.
// Kod 180 = 120 m. Wysokie dominanty mają rzadszy krok zapisu.
import { If, abs, clamp, dFdx, dFdy, dot, float, fract, fwidth, length, max, min, smoothstep, texture, vec2 } from 'three/tsl';
import { PLAN_TN as P } from '../../game/ringStocznia/dzielnice21.js';

export function wysokoscDachu(a) {
  const x = a.mul(255).toVar();
  return x.mul(2/3).add(max(0,x.sub(180)).mul(7.6-2/3));
}

const KROKI_BLISKO=[10,21,36,55,83,127,185,276,408,610], KROKI=[18,44,86,180,360];
// `kiedy` — warunek, przy którym cień coś zmienia na obrazie (jest dzień, powierzchnia patrzy ku Słońcu); poza nim próbki
// odpadają, a wynik to `poza`. `uv` podaj jako zmienną: wyrażenie policzone pierwszy raz w gałęzi zostałoby w niej.
export function cienDzielnicy(mapa,uv,L,X,Y,Z,h,blisko,kiedy,poza=0) {
  const dx=vec2(0).toVar(), dy=vec2(0).toVar(), cien=float(0).toVar();
  dx.assign(dFdx(uv)); dy.assign(dFdy(uv)); cien.assign(poza);
  If(kiedy,()=>{ cien.assign(marszCienia(mapa,uv,L,X,Y,Z,h,blisko?KROKI_BLISKO:KROKI,p=>p.grad(dx,dy))); });
  return cien;
}
// Ten sam cień z jawnym poziomem mipmapy, do wierzchołka (tam nie ma pochodnych ekranowych). `punkt` — (s, t, h) w metrach planu.
export function cienDzielnicyPoziom(mapa,punkt,L,X,Y,Z,poziom=0) {
  return marszCienia(mapa,punkt.xy.div(vec2(P.L,P.W)),L,X,Y,Z,punkt.z,KROKI,p=>p.level(poziom));
}
function marszCienia(mapa,uv,L,X,Y,Z,h,kroki,filtr) {
  const kierunek=vec2(dot(L,X),dot(L,Y).negate()).toVar();
  const dl=max(.085,length(kierunek)).toVar();
  const krok=kierunek.div(dl).div(vec2(P.L,P.W)).toVar();
  const kat=dot(L,Z).toVar();
  const wzrost=max(.001,kat).div(dl).toVar();
  const f=texture(mapa,vec2(0));
  const wynik=float(0).toVar();
  for (const m of kroki) {
    const v=filtr(f.sample(uv.add(krok.mul(m))));
    const przeszkoda=wysokoscDachu(v.a).sub(wzrost.mul(m)).sub(h);
    wynik.assign(max(wynik,smoothstep(1.7,7.5+.082*m,przeszkoda)));
  }
  return wynik.mul(smoothstep(-.03,.12,kat));
}

// Szyna, szczelina, krawędź lampy. Pokrycie piksela bez migotania.
export function pasekTN(x,okres,szer) {
  const d=abs(fract(x.div(okres).add(.5)).sub(.5)).mul(okres);
  const px=max(.01,fwidth(x));
  return clamp(float(szer*.5).sub(d).div(px).add(.5),0,min(1,float(szer).div(px)));
}
