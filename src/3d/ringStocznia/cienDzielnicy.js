// Wspólne pole wysokości TN. Wygładzenie rośnie z długością rzutu.
// Jedna mapa dla gruntu, fasad z Blendera, małych kamienic i dalekich LOD.
// Kod 180 = 120 m. Wysokie dominanty mają rzadszy krok zapisu.
import { abs, clamp, dFdx, dFdy, dot, float, fract, fwidth, length, max, min, smoothstep, texture, vec2 } from 'three/tsl';
import { PLAN_TN as P } from '../../game/ringStocznia/dzielnice21.js';

export function wysokoscDachu(a) {
  const x = a.mul(255).toVar();
  return x.mul(2/3).add(max(0,x.sub(180)).mul(7.6-2/3));
}

export function cienDzielnicy(mapa,uv,L,X,Y,Z,h,blisko=true) {
  const kierunek=vec2(dot(L,X),dot(L,Y).negate()).toVar();
  const dl=max(.085,length(kierunek)).toVar();
  const krok=kierunek.div(dl).div(vec2(P.L,P.W)).toVar();
  const kat=dot(L,Z).toVar();
  const wzrost=max(.001,kat).div(dl).toVar();
  const f=texture(mapa,vec2(0));
  const dx=dFdx(uv).toVar(),dy=dFdy(uv).toVar();
  const wynik=float(0).toVar();
  for (const m of (blisko?[10,21,36,55,83,127,185,276,408,610]:[18,44,86,180,360])) {
    const v=f.sample(uv.add(krok.mul(m))).grad(dx,dy);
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
