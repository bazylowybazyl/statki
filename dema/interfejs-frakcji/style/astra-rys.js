import { naTekst } from '../dane.js';

// Zapis skrócony tylko w źródle arkusza. Wynik skaluje się razem z planszą.
export const miary = css => css.replace(/(-?\d+(?:\.\d+)?)u\b/g, 'calc($1 * var(--u))');
export const u = n => `calc(${n} * var(--u))`;
export const ogranicz = (n, a, b) => Math.max(a, Math.min(b, n));
export const procent = v => Math.round(v * 100) + '%';
export const km = n => naTekst(n, 2) + ' km';
export const PI = Math.PI, TAU = 2 * PI;
export const tusz = '#061222', biel = '#fffdf5', zloto = '#ffda89', lod = '#9fefff';
export const strony = { swoj:'#64ffa7', wrog:'#ff3024', neutralny:'#63baff', wrak:'#c6cfd9' };
export const nazwyStron = { wrog:'Wróg', swoj:'Swój', neutralny:'Neutralny' };

export function pisz(el, s) {
  if (el.textContent !== s) el.textContent = s;
}
export function plotno(P, c, u, w = P.W / u, h = P.H / u) {
  const g = P.plotno(c, w * u, h * u);
  g.scale(u,u);
  g.lineJoin = 'round';
  return g;
}
export function tekst(g, s, x, y, h = 16, kolor = biel, os = 'left', waga = 700, max = 2000) {
  g.font = `${waga} ${h}px "Segoe UI",system-ui,sans-serif`;
  g.textBaseline = 'middle';
  g.textAlign = os;
  g.lineJoin = 'round';
  g.strokeStyle = '#020b18';
  g.lineWidth = Math.max(3.8, h * .24);
  g.strokeText(s,x,y,max);
  g.fillStyle = kolor;
  g.fillText(s,x,y,max);
}
export function sciezka(g, punkty) {
  g.beginPath();
  for (let i=0; i<punkty.length; i+=2) g.lineTo(punkty[i], punkty[i+1]);
}
export function kreska(g, kolor, gr = 2, cien = 2.5) {
  if (cien) {
    g.strokeStyle = tusz;
    g.lineWidth = gr + cien;
    g.stroke();
  }
  g.strokeStyle = kolor;
  g.lineWidth = gr;
  g.stroke();
}
export function linia(g, punkty, ...styl) {
  sciezka(g, punkty);
  kreska(g,...styl);
}
export function bryla(g, punkty, kolor, cien = 2.5) {
  sciezka(g,punkty);
  g.closePath();
  if (cien) kreska(g,tusz,cien,0);
  g.fillStyle = kolor;
  g.fill();
}
export function luk(g,x,y,r,a,b,...styl) {
  g.beginPath();
  g.arc(x,y,r,a,b);
  kreska(g,...styl);
}
export function pas(g,x,y,w,v,kolor,h=4) {
  bryla(g,[x,y, x+w+4,y, x+w,y+h, x,y+h], '#344359', 2);
  if (v>0) bryla(g,[x,y, x+w*v+4,y, x+w*v,y+h, x,y+h],kolor,0);
}

// Dwubarwny grot oznacza własny okręt na dysku i na mapie.
export function grot(g,x,y,r,kat=0) {
  g.save();
  g.translate(x,y);
  g.rotate(kat);
  g.scale(r/12,r/12);
  bryla(g,[0,-14,10,10,0,6,-10,10],biel,4);
  bryla(g,[0,-10,7,7,0,4],zloto,0);
  linia(g,[-4,12,4,12],lod,2,2);
  g.restore();
}
export function lotki(g,x,y,r,kat,kolor=zloto) {
  g.save();
  g.translate(x,y);
  g.rotate(kat);
  g.scale(r/16,r/16);
  for (let i=-1; i<=1; i++) {
    g.save();
    g.translate(0,i*6);
    bryla(g,[0,0, i ? 14 : 22, i*3, 5,4,0,3],kolor,2.4);
    g.restore();
  }
  g.restore();
}
export function znak(g,strona,x,y,r,cel=false,daleko=false) {
  const kolor = strony[strona];
  g.save();
  g.translate(x,y);
  const gr = r < 11 ? 2.5 : 3.6;
  if (strona === 'wrak') {
    linia(g,[-r,-r,r,r],kolor,gr);
    linia(g,[r,-r,-r,r],kolor,gr);
  } else {
    g.beginPath();
    if (strona==='wrog') sciezka(g,[0,-r*1.14,r,0,0,r*1.14,-r,0]);
    else if (strona==='swoj') g.arc(0,0,r*.91,0,TAU);
    else g.rect(-r*.91,-r*.91,r*1.82,r*1.82);
    g.closePath();
    g.fillStyle = daleko ? kolor : tusz;
    g.fill();
    kreska(g,kolor,gr,r<11?3:4);
    if (!daleko && r>=8) {
      const a = r*.44;
      if (strona==='wrog') bryla(g,[-a,-a*.5,a,-a*.5,0,a],kolor,0);
      else if (strona==='swoj') luk(g,0,0,a,-PI,0,kolor,2,0);
      else linia(g,[-a,0,a,0],kolor,2,0);
    }
  }
  if (cel) for (const d of [-1,1]) {
    g.save();
    g.scale(d,1);
    const a=r+5,b=a+5;
    linia(g,[b,-r*.76,a,-r*.44,a,r*.44,b,r*.76],zloto,r<11?2.6:3.6,3);
    g.restore();
  }
  g.restore();
}
export function mysliwiec(g,x,y,r,kat,strona) {
  g.save();
  g.translate(x,y);
  g.rotate(kat);
  const k=strony[strona], a=r*.77;
  if(strona==='swoj') luk(g,-r*.4,0,a,-1.47,1.47,k,r*.45,2.4);
  else if(strona==='neutralny') linia(g,[-a,-a,a*.65,-a,a*.65,a,-a,a],k,r*.45,2.4);
  else linia(g,[-a,-a,r*.86,0,-a,a],k,r*.5,2.4);
  g.restore();
}
export function stacja(g,x,y,r) {
  znak(g,'neutralny',x,y,r);
  for (const d of [-1,1]) linia(g,[x-r*.5,y+d*r*1.4,x+r*.5,y+d*r*1.4],strony.neutralny,2);
}
export function flota(g,f,x,y,r=10) {
  znak(g,f.strona,x,y,r);
  tekst(g,String(f.ile),x+r+7,y,17,biel);
}
export function pozaKadrem(g,x,y,strona,kat) {
  g.save();
  g.translate(x,y);
  g.rotate(kat);
  bryla(g,[22,-11,39,0,22,11,26,0],strony[strona],4);
  g.restore();
}
export const kolizja = (a,b,odst=5) => a.x < b.x+b.w+odst && a.x+a.w+odst > b.x && a.y < b.y+b.h+odst && a.y+a.h+odst > b.y;
export const wewnatrz = (x,y,r) => x>=r.x && x<=r.x+r.w && y>=r.y && y<=r.y+r.h;
