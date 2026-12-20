// Tor w metrach, w stałej bazie stycznej do globu unoszonej z wiatrem.
// Stan efektu nie wpływa na fizykę okrętu. Jeden punkt na wysokość jak
// przy locie Cytadeli zgubiłby zakręty, lot w poziomie i kolejne przeloty.
import { calkaImpulsu, rozmycieSladu, ZANIK } from '../../../dema/planeta-seamless/pedChmur.js';
import { SKRZYDLO, polozenieSkrzydla } from '../../okrety-szkielet/skrzydlaAtlasa.js';

const MAKS = 1024;
const sq = x => x * x;
const odleglosc2 = (a,b) => sq(a.x-b.x) + sq(a.y-b.y) + sq(a.z-b.z);

function przekroj() {
  return { x: 0, y: 0, z: 0, R: new Float64Array(9), t: 0, laczy: false,
    a: 0, b: 0, c: 0, promien: 0, ped: 0, klapy: 0, rx: 0, ry: 0, rz: 0 };
}

function napor(n, zespol, glowna) {
  if (n.plyta >= 0 && zespol.okret.stan.stan[n.plyta] !== 0) return 0;
  if (glowna) return Math.max(0, n.stan.power - 0.085);
  if (zespol.zasilanie && !zespol.zasilanie.sterowanie) return 0;
  return Math.max(n.stan.power, n.ster * 0.85);
}

// Wyloty w P0. Na boki rozchodzi się część strumienia pędu dyszy.
// Długość strugi rośnie z promieniem gardzieli oraz prędkością wylotową.
export function aktywneDysze(dysze, emit, m, wyslij) {
  if (!dysze) return 0;
  let ped = 0;
  for (let j = 0; j < 2; j++) {
    const lista = j ? dysze.glowne : dysze.lista;
    for (let i = 0; i < lista.length; i++) {
      const n = lista[i], moc = napor(n, dysze, j);
      if (moc <= 0.025) continue;
      const v = (j ? 1450 : 880) * Math.sqrt(moc);
      ped += n.r * n.r * v * 0.32;
      if (emit) emit(n, v, Math.min(1400,n.r*42)*Math.sqrt(moc), m, wyslij);
    }
  }
  return ped;
}

function wUkladzieSladu(n, predkosc, dl, m, wyslij) {
  const p = n.p, d = n.d;
  wyslij(m[12]+m[0]*p[0]+m[4]*p[1]+m[8]*p[2], m[13]+m[1]*p[0]+m[5]*p[1]+m[9]*p[2],
    m[14]+m[2]*p[0]+m[6]*p[1]+m[10]*p[2],
    (m[0]*d[0]+m[4]*d[1]+m[8]*d[2])*dl, (m[1]*d[0]+m[5]*d[1]+m[9]*d[2])*dl,
    (m[2]*d[0]+m[6]*d[1]+m[10]*d[2])*dl, n.r, dl);
}

function zapisz(p, t, m, ob, s, wyloty) {
  const x = (ob.x0+ob.x1)/2, y = (ob.y0+ob.y1)/2, z = (ob.z0+ob.z1)/2;
  for (let i = 0; i < 9; i++) p.R[i] = m[i + Math.floor(i/3)];
  p.x = m[12]+m[0]*x+m[4]*y+m[8]*z;
  p.y = m[13]+m[1]*x+m[5]*y+m[9]*z;
  p.z = m[14]+m[2]*x+m[6]*y+m[10]*z;
  p.t = t;
  // Rzut elipsoidy kadłuba na płaszczyznę normalną do napływu. Używamy
  // rzeczywistego rozstawu skrzydeł i współczynnika oporu z fizyki.
  const a = p.a = (ob.x1-ob.x0)/2;
  const b = p.b = Math.max((ob.y1-ob.y0)/2, polozenieSkrzydla(s.klapy) + SKRZYDLO.koniec);
  const c = p.c = (ob.z1-ob.z0)/2;
  const pole = a*b*c*Math.sqrt(sq(s.przeplywX/a)+sq(s.przeplywY/b)+sq(s.przeplywZ/c));
  p.promien = Math.sqrt(Math.max(pole, b*c));
  p.klapy = s.klapy;
  // F/(πρv) = Cd · A/π · v/2, z częścią pędu rozproszoną do tyłu.
  const v = s.rho > 0 ? Math.sqrt(2*s.q/s.rho) : 0;
  p.ped = 0.38*s.cd*pole*v + wyloty;
}

function rozszerz(p, t) {
  const wiek = Math.max(0, t-p.t);
  const r = p.promien;
  const dr = Math.min(1110, Math.cbrt(r*r*r + 3*p.ped*calkaImpulsu(wiek)) - r);
  const u = rozmycieSladu(wiek);
  p.rx = (p.a+dr)*u;
  p.ry = (p.b+dr)*u;
  p.rz = (p.c+dr)*u;
}

export function torAtlasa() {
  const punkty = Array.from({ length: MAKS }, przekroj);
  let n = 0, i = 0, leci = false;
  const odKonca = j => punkty[(i-j+MAKS) % MAKS];
  function wyczysc() { n = i = 0; leci = false; }

  // Bieżące zakończenie pozostaje na interpolowanym kadłubie. Poprzednie
  // utrwalamy według pokonanej drogi i obrotu, niezależnie od liczby klatek.
  function aktualizuj(t, m, ob, s, dysze) {
    if (n && t < punkty[i].t-0.1) wyczysc();
    else if (n && t <= punkty[i].t) return n; // wyjście z pauzy może cofnąć interpolację o krok
    while (n && t - odKonca(n - 1).t >= ZANIK) n--;
    if (!m || !s || s.naGruncie || s.rozbity || s.h < 320 || s.h > 13300) {
      leci = false;
      return n;
    }
    // Nawet w zawisie boczny impuls albo podmuch silnika może przesunąć
    // krople. Wyłączamy siatkę tylko przy wygaszonych strugach.
    const wyloty = aktywneDysze(dysze);
    if (s.predkosc < 12 && s.ciagDol < 0.25 && !wyloty) {
      leci = false;
      return n;
    }
    const p = punkty[i];
    let laczy = !!(leci && n);
    if (laczy) {
      const dt = t-p.t;
      // Narzędzia pomiarowe i reset mogą przenieść okręt w jednej klatce.
      if (dt > 1 || sq(m[12]-p.x)+sq(m[13]-p.y)+sq(m[14]-p.z) > sq(520+dt*(s.predkosc+700))) laczy = false;
    }
    const a = odKonca(1);
    if (!laczy || !p.laczy || n === 1 || odleglosc2(p,a) >= 380**2 ||
        t-a.t > 2 || Math.abs(p.klapy-a.klapy) > 0.18 ||
        p.R[0]*a.R[0]+p.R[1]*a.R[1]+p.R[2]*a.R[2] < 0.992) {
      i = (i+1) % MAKS;
      n = Math.min(MAKS, n+1);
    }
    leci = true;
    punkty[i].laczy = laczy;
    zapisz(punkty[i], t, m, ob, s, wyloty);
    return n;
  }

  // Gdy pęd się wyrówna, kilometry prostego lotu można liczyć jako jeden
  // odcinek. Sprawdzamy każdy pomijany przekrój (tolerancja < 1/5 komórki).
  function lacz(j, k, b) {
    const a = odKonca(k), d2 = odleglosc2(a,b);
    if (d2 > 3600**2 || d2 < 1) return false;
    const dx = a.x-b.x, dy = a.y-b.y, dz = a.z-b.z;
    for (let l=j+1; l<k; l++) {
      const p = odKonca(l);
      if (p.R[0]*b.R[0]+p.R[1]*b.R[1]+p.R[2]*b.R[2] < 0.999 ||
          p.R[3]*b.R[3]+p.R[4]*b.R[4]+p.R[5]*b.R[5] < 0.999) return false;
      const x = p.x-b.x, y = p.y-b.y, z = p.z-b.z;
      const u = (dx*x+dy*y+dz*z)/d2;
      if (u < 0 || u > 1 || sq(x-dx*u)+sq(y-dy*u)+sq(z-dz*u) > 16**2 ||
          Math.abs(p.rx-b.rx-(a.rx-b.rx)*u) > 19 || Math.abs(p.ry-b.ry-(a.ry-b.ry)*u) > 19 ||
          Math.abs(p.rz-b.rz-(a.rz-b.rz)*u) > 19) return false;
    }
    return true;
  }

  function przekroje(t, odcinek, dysza, m, dysze) {
    if (leci && dysza) aktywneDysze(dysze, wUkladzieSladu, m, dysza);
    for (let j = 0; j < n; j++) rozszerz(odKonca(j),t);
    for (let j = 0; j < n;) {
      const b = odKonca(j);
      if (b.rx <= 40) break;
      if (!b.laczy || j+1 === n) {
        if (!j || !odKonca(j-1).laczy) odcinek(b,b);
        j++;
        continue;
      }
      let k = j+1;
      while (k+1 < n && k-j < 24 && odKonca(k).laczy && lacz(j,k+1,b)) k++;
      odcinek(odKonca(k), b);
      j = k;
    }
  }

  function zmienBaze(m) {
    for (let j = 0; j < n; j++) {
      const p = odKonca(j), R = p.R, x = p.x, y = p.y, z = p.z;
      p.x = m[0]*x + m[4]*y + m[8]*z + m[12];
      p.y = m[1]*x + m[5]*y + m[9]*z + m[13];
      p.z = m[2]*x + m[6]*y + m[10]*z + m[14];
      for (let k=0; k<9; k+=3) {
        const a = R[k], b = R[k+1], c = R[k+2];
        R[k] = m[0]*a + m[4]*b + m[8]*c;
        R[k+1] = m[1]*a + m[5]*b + m[9]*c;
        R[k+2] = m[2]*a + m[6]*b + m[10]*c;
      }
    }
  }

  return { aktualizuj, przekroje, wyczysc, odKonca, zmienBaze,
    get liczba() { return n; }, get leci() { return leci; } };
}
