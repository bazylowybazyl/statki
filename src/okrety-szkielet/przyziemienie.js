// Prześwit liczony w workerze w metrach, względem statycznej powierzchni
// (grzbiety pojedynczych fal są wyłącznie w obrazie). Kadłub w ramie P0.
import { CIALA_LOTU, geografia, ORBITA, tarcieStop } from '../game/planeta21/uklad.js';
import { teren } from '../game/planeta21/teren.js';
import { SKRZYDLO, polozenieSkrzydla, dlugoscKlapy, poczatekKlapy } from './skrzydlaAtlasa.js';

const DEG = Math.PI / 180;
const NX = 13, NY = 5;
// Kierunki podparcia dla nurkowania, zadzierania dziobu i przechyłu.
// Sektory oparte wyłącznie na min Z pomijają skraje burty i dziób.
const SKRAJE = [4,0, -4,0, 1,0, -1,0, 0,0.65, 0,-0.65];
const sat = x => Math.max(0, Math.min(1, x));

export function utworzPodwozie() {
  return { opadanie: 0, ugiecie: 0, dno: Infinity, obrys: null, punkty: new Float32Array(3 * (NX * NY + SKRAJE.length/2)), n: 0,
    podpory: new Float64Array(12), stopy: new Float64Array(4), probka: {},
    x: 0, y: 0, z: 0, wx: 0, wy: 0, wz: 0, noga: -1, woda: false };
}

// Definicja wspólna dla podpór obrazu i fizyki. Ostatnie 42 m dają skok
// zawieszenia na nierównościach. Nad wodą sterujemy do dna kadłuba.
export function rozstawPodpor(ob, out) {
  for (let i = 0; i < 4; i++) {
    out[3*i] = i < 2 ? ob.x0*0.59 : ob.x1*0.52;
    out[3*i+1] = (i%2 ? ob.y1 : ob.y0) * (i < 2 ? 0.53 : 0.37);
    out[3*i+2] = ob.z0 - 42;
  }
  return out;
}

// Po jednym najniższym punkcie dna z każdego zajętego sektora rzutu GLB.
// Nie ma narożników prostokąta wiszących w powietrzu obok wąskiego dziobu.
function obrysKadluba(u, d) {
  u.obrys = d.obrys;
  rozstawPodpor(d.obrys, u.podpory);
  const m = d.mapa, t = u.punkty;
  u.n = 0;
  if (!m) {
    const o = d.obrys;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      t[u.n++] = i === 1 ? 0 : i === 0 ? o.x0 : o.x1;
      t[u.n++] = j === 1 ? 0 : j === 0 ? o.y0 : o.y1;
      t[u.n++] = o.z0;
    }
    return;
  }
  const offset = NX * NY * 3;
  for (let i=offset+2; i<t.length; i+=3) t[i]=Infinity;
  for (let ix = 0; ix < NX; ix++) for (let iy = 0; iy < NY; iy++) {
    let z = Infinity, px = 0, py = 0;
    const i1 = Math.floor((ix + 1)*m.W/NX), j1 = Math.floor((iy + 1)*m.H/NY);
    for (let j = Math.floor(iy*m.H/NY); j < j1; j++) {
      for (let i = Math.floor(ix*m.W/NX); i < i1; i++) {
        const h = m.bot[j*m.W+i];
        if (!Number.isFinite(h)) continue;
        if (h < z) { z = h; px = i; py = j; }
        const x = m.x0 + (i+0.5)*m.cell, y = m.y0 + (j+0.5)*m.cell;
        for (let k=0, o=offset; k<SKRAJE.length; k+=2, o+=3) {
          if (h-t[o+2] < SKRAJE[k]*(x-t[o])+SKRAJE[k+1]*(y-t[o+1])) {
            t[o]=x; t[o+1]=y; t[o+2]=h;
          }
        }
      }
    }
    if (Number.isFinite(z)) {
      t[u.n++] = m.x0 + (px+0.5)*m.cell;
      t[u.n++] = m.y0 + (py+0.5)*m.cell;
      t[u.n++] = z;
    }
  }
  if (Number.isFinite(t[offset+2])) {
    t.copyWithin(u.n,offset);
    u.n+=t.length-offset;
  }
}

// Położenie naroży wychylonych klap i obu końcówek skrzydeł.
function skrzydla(p, x, y, z, R, k) {
  const nasada = polozenieSkrzydla(k);
  const c = Math.cos(k*SKRZYDLO.kat), s = Math.sin(k*SKRZYDLO.kat);
  for (let znak=-1; znak<=1; znak+=2) {
    przeswit(p,x,y,z,R,-340,znak*(nasada+SKRZYDLO.koniec),SKRZYDLO.poziom-14.5,-3);
    for (let i=0;i<3;i++) {
      const dl=dlugoscKlapy(i);
      const dx=SKRZYDLO.zawias-dl*c+SKRZYDLO.gruboscKlapy*s;
      const dz=SKRZYDLO.poziom-dl*s-SKRZYDLO.gruboscKlapy*c;
      przeswit(p,x,y,z,R,dx,znak*(nasada+poczatekKlapy(i)),dz,-3);
    }
  }
}

// W gryzie Ziemi dno leży setki kilometrów pod zerem i jest suche. `sucho` ma grunt ciał bez cieczy.
export const czyWoda = g => !g.gryz && !g.sucho && ((g.teren <= 0 && g.h <= 0) || (g.brt < 0 && g.lodowiec < 0.1 && g.goraLodowa < 0.1));
function grunt(p, x, y, z) {
  geografia(x, y, z, p.geo);
  const g = teren(p.pole, p.geo.lon, p.geo.lat, p.podwozie.probka);
  // Wykop i wał po zderzeniu (`osrodek/`); na wodzie liczy się lustro.
  return p.osrodek?.jest && !czyWoda(g) ? g.h + p.osrodek.zmiana(x, y, z) : g.h;
}

function przeswit(p, x, y, z, R, dx, dy, dz, noga) {
  const u = p.podwozie;
  const wx = x + dx*R[0] + dy*R[1] + dz*R[2];
  const wy = y + dx*R[3] + dy*R[4] + dz*R[5];
  const wz = z + dx*R[6] + dy*R[7] + dz*R[8];
  const h = grunt(p, wx, wy, wz);
  const d = Math.sqrt(wx*wx + wy*wy + wz*wz) - p.k.R - h;
  if (noga === -1 || noga === -3) u.dno = Math.min(u.dno, d + Math.max(0, h - u.probka.teren));
  if (noga !== -2 && d < p.stan.zapas) {
    p.stan.zapas = d;
    u.x = dx; u.y = dy; u.z = dz;
    u.wx = wx; u.wy = wy; u.wz = wz;
    u.woda = czyWoda(u.probka); u.noga = noga;
  }
  return d;
}

export function zmierzGrunt(p, g, x, y, z, R) {
  const a = p.stan, u = p.podwozie, ob = g.d.obrys;
  if (ob !== u.obrys) obrysKadluba(u, g.d);
  // Na planetach z pomiarem dodajemy do najwyższego szczytu zapas na
  // hamowanie z dopalaczem. Prześwit podpór nadal liczymy dopiero przy ziemi.
  const blisko = a.h < (CIALA_LOTU[p.k.id] ? ORBITA : 18000);
  const gr = blisko ? teren(p.pole, a.lon, a.lat, p.grunt) : null;
  a.otwor = !!gr?.gryz;                                        // pod okrętem jest dziura, na każdej wysokości
  a.wGryzie = a.otwor && a.h < 0;
  a.nad = a.h - (gr ? gr.h : 0);
  a.teren = a.h - a.nad;                                       // powierzchnia bez wykopu [m n.p.m.] — dla obrazu
  a.woda = gr ? czyWoda(gr) : false;
  a.piasek = gr ? Math.max(gr.piasek, gr.susza) : 0;
  a.snieg = gr ? Math.max(gr.snieg, gr.kra) : 0;
  a.zapas = a.nad + ob.z0;
  a.podwozie = 0;
  a.stok = 0; a.miejsce = false; a.podStepka=0;
  if (!blisko || a.nad > 4500) return;
  // Rozkładanie automatyczne tylko do podejścia. Po wysunięciu stopy
  // kompensują nierówną wysokość czterech stanowisk.
  const pion = sat((0.42 - Math.abs(a.kat)) / 0.24);
  const v = Math.sqrt(a.vx*a.vx + a.vy*a.vy);
  const pod = a.podwozie = a.woda ? 0 : sat((1100 - a.nad)/580) * sat((235 - v)/125) * pion;
  u.dno = a.zapas = Infinity;
  const t = u.punkty;
  for (let i = 0; i < u.n; i += 3) przeswit(p, x, y, z, R, t[i], t[i+1], t[i+2], -1);
  if (a.klapy > 0.001) skrzydla(p,x,y,z,R,a.klapy);
  const zapasDna = a.zapas, n = u.podpory, st = u.stopy;
  let min = Infinity, max = -Infinity;
  for (let i = 0; i < 4; i++) {
    const base = n[i*3+2] * pod;
    const d = przeswit(p, x, y, z, R, n[i*3], n[i*3+1], base, -2);
    st[i] = d;
    min = Math.min(min, d); max = Math.max(max, d);
  }
  const przod = (st[0]+st[1]-st[2]-st[3]) / (2*(n[6]-n[0]));
  const bok = (st[0]-st[1]+st[2]-st[3]) / (n[4]-n[1]+n[10]-n[7]);
  const dx = przod + p.dz, dy = bok + p.lz;
  a.stok = Math.atan(Math.sqrt(dx*dx + dy*dy));
  // Na wydmie garb może leżeć między podporami. Wysuwamy cały komplet
  // nieco niżej, o ile po wyrównaniu różnicy nóg jest jeszcze zapas skoku.
  const dodatkowy = Math.min(Math.max(0, 100 - (max-min)), Math.max(0, min-zapasDna+18));
  a.miejsce = a.stok < 7*DEG && (a.woda || max-min < 100 && zapasDna > min-dodatkowy);
  const k = pod * sat((285 - min)/185);
  if (!a.naGruncie && a.zapas>12) u.ugiecie=0;
  const skok = Math.min(u.ugiecie, Math.max(0,zapasDna-min+dodatkowy-1));
  for (let i=0; i<4; i++) {
    const wydluzenie = Math.min(100, st[i]-min+dodatkowy)*k - skok*pod;
    if (pod > 0) przeswit(p, x, y, z, R, n[3*i], n[3*i+1], n[3*i+2]*pod - wydluzenie, i);
    st[i] = wydluzenie;
  }
  a.noga0 = st[0]; a.noga1 = st[1]; a.noga2 = st[2]; a.noga3 = st[3];
  if (a.woda) a.podStepka=Math.max(0,u.dno);
}

/** Granice zarycia, które okręt może przeżyć [m/s, rad]. Dalej jest rozbicie (`wrakPlanety.js`). */
export const WBICIE = { pion: 60, poslizg: 230, przechyl: 40*DEG };

// Prędkość w punkcie przyłożenia: v + ω × r. Normalna stoku z dwóch
// centralnych różnic w płaszczyźnie lokalnej (nie tylko składowa pionowa).
function zderzenie(p, b, s) {
  const a = p.stan, u = p.podwozie, m = p.baza;
  const x = u.wx, y = u.wy, z = u.wz, d = 13;
  const nx = (grunt(p,x-d*m[0],y-d*m[1],z-d*m[2]) - grunt(p,x+d*m[0],y+d*m[1],z+d*m[2])) / (2*d);
  const ny = (grunt(p,x-d*m[3],y-d*m[4],z-d*m[5]) - grunt(p,x+d*m[3],y+d*m[4],z+d*m[5])) / (2*d);
  const dx = x - (b.pos.x-p.k.x), dy = y - (b.pos.y-p.k.y), dz = z - b.pos.z;
  const w = b.angVel;
  const vx = w.y*dz - w.z*dy, vy = w.z*dx - w.x*dz, vz = w.x*dy - w.y*dx;
  const tx = s.vx + m[0]*vx + m[1]*vy + m[2]*vz;
  const ty = s.vy + m[3]*vx + m[4]*vy + m[5]*vz;
  const tz = s.vz + m[6]*vx + m[7]*vy + m[8]*vz;
  const vn = (nx*tx + ny*ty + tz) / Math.sqrt(1 + nx*nx + ny*ny);
  a.uderzenie = Math.max(0, -vn);
  a.poslizg = Math.sqrt(Math.max(0, tx*tx + ty*ty + tz*tz - vn*vn));
  const przechyl = Math.max(Math.abs(a.kat), Math.abs(a.przechyl));
  const wodowanie = a.woda && u.woda;
  // Granice dla gry. Energia normalna obciąża amortyzatory, boczna ścina
  // podpory. Na wodzie dopuszczamy dłuższy ślizg, ale mniejszy udar pionowy.
  const pion = a.uderzenie / (wodowanie ? 12 : 16), bok = a.poslizg / (wodowanie ? 64 : 32);
  const k = pion*pion + bok*bok;
  a.rozbity = k >= 1 || przechyl > 13*DEG || a.stok > 12*DEG ||
    (!wodowanie && (a.podwozie < 0.95 || u.noga < 0 || !a.miejsce) && k > 0.08);
  // W ustępującym gruncie o losie okrętu decyduje konstrukcja, nie próg prędkości: przy umiarkowanym uderzeniu kadłub ryje
  // ziemię (albo wodę) i, jeśli wytrzyma, może z niej wystartować.
  a.wbity = a.rozbity && p.ustepuje && a.uderzenie < WBICIE.pion && a.poslizg < WBICIE.poslizg && przechyl < WBICIE.przechyl;
  if (a.wbity) a.rozbity = false;
  a.twardo = !a.rozbity && (a.wbity || k > 0.14 || przechyl > 6*DEG || !a.miejsce);
  // Przyczynę utrwalamy w chwili pierwszego kontaktu. Po obrocie
  // wraku jego prędkość i kąt nie opisują już tego uderzenia.
  a.powod = !a.rozbity && !a.twardo ? '' :
    u.noga === -3 ? 'skrzydlo' :
    k >= 1 ? (pion >= bok ? 'opadanie' : 'poslizg') :
    przechyl > 6*DEG ? (Math.abs(a.kat) > Math.abs(a.przechyl) ? 'pochylenie' : 'przechyl') :
    a.stok > 12*DEG || !a.miejsce ? 'stok' :
    !wodowanie && u.noga < 0 ? 'kadlub' :
    pion >= bok ? 'opadanie' : 'poslizg';
  a.naGruncie = !a.rozbity && !a.wbity;
  a.reczny = a.klapyWl = false;
  a.zadanyKat = a.ciagDol = a.zar = 0;
  p.pion = 0;
}

function przesunPoPionie(p,b,dh) {
  const m = p.baza, a = p.stan;
  b.pos.x += m[6]*dh; b.pos.y += m[7]*dh; b.pos.z += m[8]*dh;
  b._hashTick = -1;
  a.h += dh; a.nad += dh; a.zapas = 0;
  if (a.woda) {
    p.podwozie.dno+=dh;
    a.podStepka=Math.max(0,p.podwozie.dno);
  }
}

// Wypór przybliżony tłumioną sprężyną. Równowaga zależy od obrysu,
// na płyciźnie osiadanie ogranicza najbliższy fragment dna pod stępką.
// Rozwiązanie analityczne, żeby czas zanurzania nie zależał od PHYS_HZ.
function osiadaj(p,b,dt) {
  const a = p.stan, u = p.podwozie;
  const granica = Math.max(0,u.dno-a.zapas);
  const cel = Math.min(granica,-0.58*u.obrys.z0);
  const d = -a.zapas-cel, w = 0.68, e = Math.exp(-w*dt);
  const v = u.opadanie + w*d;
  const z = Math.min(granica,Math.max(0,cel + (d + v*dt)*e));
  u.opadanie = z >= granica ? 0 : (u.opadanie-w*v*dt)*e;
  a.zanurzenie = Math.abs(z-cel)<0.001 && Math.abs(u.opadanie)<0.001 ? cel : z;
  przesunPoPionie(p,b,-a.zapas-a.zanurzenie);
}

// Podparcie po uderzeniu. Tłumik pochłania łagodny kontakt, nadwyżka
// prędkości ściska cztery amortyzatory. Zmiana długości podpór wchodzi
// do następnej próbki prześwitu i pozy goleni w tej samej migawce.
function podparcie(p,b,dt) {
  const a=p.stan, u=p.podwozie;
  if (a.woda && u.woda) {
    osiadaj(p,b,dt);
    return;
  }
  a.zanurzenie=0;
  if (a.zapas>1.2) {
    // Poślizg może wynieść podpory poza krawędź. Nie przyklejamy
    // wtedy okrętu do nowej wysokości terenu.
    a.naGruncie=false;
    a.twardo=false;
    a.powod='';
    return;
  }
  przesunPoPionie(p,b,-a.zapas);
  const w=1.5, e=Math.exp(-w*dt), v=u.opadanie+w*u.ugiecie;
  u.ugiecie=Math.min(6,Math.max(0,(u.ugiecie+v*dt)*e));
  u.opadanie=(u.opadanie-w*v*dt)*e;
  if (u.ugiecie<0.001 && Math.abs(u.opadanie)<0.001) u.ugiecie=u.opadanie=0;
}

export function stykZGruntem(p, b, s, dt) {
  const a = p.stan;
  const u = p.podwozie;
  if (a.wbity) return;                      // opór daje ośrodek (`krokWbity`)
  if (a.naGruncie) {
    podparcie(p,b,dt);
    return;
  }
  if (a.zanurzenie > 0) {
    // Po oderwaniu silniki muszą wyprowadzić stępkę ponad wodę.
    // Przerwanie startu przywraca wypór bez drugiego uderzenia.
    if (a.zapas < 0 && a.woda && u.woda && u.dno >= -0.02) {
      a.zanurzenie = -a.zapas;
      a.zapas = 0;
      if (s.vz <= 0) {
        a.naGruncie = true;
        u.opadanie = 0;
        p.pion = 0;
      }
      return;
    }
    a.zanurzenie = 0;
  }
  if (a.zapas > 0.02 || a.naGruncie || a.rozbity || (s.vz > 0 && a.zapas >= -0.02)) return;
  zderzenie(p,b,s);
  if (a.wbity) { p.nowaKolizja = true; return; }
  u.opadanie = a.woda ? a.uderzenie : Math.max(0,a.uderzenie-2);
  // Korekta tylko penetracji po ostatnim kroku. Przed uderzeniem nie ma
  // żadnego teleportu ani obcięcia prędkości.
  przesunPoPionie(p,b,-a.zapas);
  p.nowaKolizja = true;
}

// Poszycie i grunt odbierają pęd w skończonym czasie. Okręt po
// wodowaniu hamuje oporem wody, na lądzie tarciem stóp. Po kontakcie
// do startu pod R nie można rozpędzić pojazdu przytrzymanym W.
export function dobieg(p, s, b, dt) {
  const a=p.stan;
  const x=p.nowaKolizja?s.vx:a.vx, y=p.nowaKolizja?s.vy:a.vy;
  const v=Math.sqrt(x*x+y*y), hamulec=s.hamulec ? 4.5*s.ciag : 0;
  a.udar=sat((Math.min(a.uderzenie,p.podwozie.opadanie)-2)/11);
  const tarcie=a.woda ? 0.84+v*(0.29+0.019*v) : (6.3-1.6*a.piasek-2.9*a.snieg)*tarcieStop(p.k);
  const k=v>0 ? Math.max(0,1-(tarcie+hamulec)*dt/v) : 0;
  s.vx=x*k; s.vy=y*k;
  s.vz=s.omega=s.ciagGlowny=0;
  s.dopalacz=false;
  // Po pierwszym kontakcie środek masy nadal opada, aż oprze się na
  // pozostałych stopach lub wyrówna zanurzenie. Obracamy wokół poziomej
  // osi góra kadłuba × pion planety. Podparcie pilnuje punktu styku.
  const nachylenie=Math.sqrt(p.ux*p.ux+p.uy*p.uy);
  const wsp=nachylenie<1e-5 ? 0 : Math.min(1.45,(a.woda ? 0.024 : 0.016)/nachylenie);
  const wx=wsp*p.uy, wy=-wsp*p.ux, m=p.baza;
  b.angVel.x=m[0]*wx+m[3]*wy;
  b.angVel.y=m[1]*wx+m[4]*wy;
  b.angVel.z=m[2]*wx+m[5]*wy;
  s.obrotZ=0;
}
