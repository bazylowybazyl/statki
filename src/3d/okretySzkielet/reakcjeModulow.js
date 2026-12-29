// Wspólny reżyser skutków trafień. Trwające reakcje mają pierwszeństwo, nadmiar
// nowych przepada. Czas z obrazu płyt, bez naliczania kolejnych emisji w pauzie.
import { fxRandom } from '../fx/fxRandom.js';
import { MODEL_LIGHT_OWNER, OMNI_WYRWA } from '../fx/lightGrid.js';
import { WYRWY, odblask, zywaBelka } from './swiatloWyrw.js';
import { REAKTOR, KONDENSATOR, PALIWO, TEMPEST, RAKIETY, TUNEL,
  LIMIT_MODULOW, LUKI_MODULU, ODCINKI_LUKU, srodekModulu } from './modulyOkretu.js';
import { struga } from './strugiModulow.js';

const SCENA = { originX: 0, originY: 0 };
const ODSTEP_RAKIET = 0.68, CZAS_WYBUCHU = 0.65;

function otwor(S, m) {
  let naj = null, min = Infinity;
  for (let j = 0; j < S.lista.length; j++) {
    const w = S.lista[j];
    if (!w.n) continue;
    const d = (w.x - m.x - m.dx) ** 2 + (w.y - m.y - m.dy) ** 2 + (w.z - m.z - m.dz) ** 2;
    if (d < min && d > 1) { min = d; naj = w; }
  }
  return naj;
}

// Cztery różne punkty na żywej konstrukcji. Raz przy zapłonie, potem końce
// łuku czytają aktualne węzły i omijają belki zerwane już podczas zwarcia.
function wybierzZebra(ob, m) {
  const ok = ob.okret, X = ok.X, S = ok.sz, kol = ob.bryly.get(S).kol;
  m.zebra.fill(-1); m.koszt.fill(Infinity);
  for (let e = 0; e < S.a.length; e++) {
    if (!zywaBelka(ok, e, kol)) continue;
    const a = 3 * S.a[e], b = 3 * S.b[e];
    const x = (X[a] + X[b]) / 2 - m.x, y = (X[a+1] + X[b+1]) / 2 - m.y, z = (X[a+2] + X[b+2]) / 2 - m.z;
    const d = x*x + y*y + z*z;
    if (d < 36 || d > 115 ** 2 || d >= m.koszt[3]) continue;
    let j = 3;
    while (j > 0 && d < m.koszt[j-1]) {
      m.koszt[j] = m.koszt[j-1]; m.zebra[j] = m.zebra[j-1]; j--;
    }
    m.zebra[j] = e; m.koszt[j] = d;
  }
}

function zacznij(ob, m) {
  const k = m.rodzaj;
  m.trwa = m.pierwsza = true;
  m.ziarno = fxRandom.next() * 6.28;
  m.poczatek = k === KONDENSATOR && m.utrata !== Infinity ? m.utrata : m.traf;
  m.ostatni = m.poczatek;
  m.mgla = m.porcje = 0;
  if (k === KONDENSATOR) {
    m.czas = m.utrata !== Infinity ? 0.64 : 3.35;
    m.wypalenie = m.utrata;
    wybierzZebra(ob, m);
  } else if (k === REAKTOR) m.czas = 3.8;
  else if (k === PALIWO) {
    m.czas = 8 + 4 * fxRandom.next();
    m.wypalenie = m.poczatek + m.czas;
  } else if (k === TUNEL) m.czas = 4.14;
  else if (k === TEMPEST) {
    m.ile = 4 + Math.floor(5 * fxRandom.next());
    m.czas = 1.65;
    m.wypalenie = m.poczatek + 1.42;
  } else {
    m.ile = 3 + Math.floor(2 * fxRandom.next());
    m.czas = Infinity; // ostatnia rakieta wyznacza koniec serii
  }
}

// Początek w miejscu trafienia. Kierunek do otworu w płytach, przy braku
// otworu (np. zderzenie) przez trafioną ściankę albo najbliższą burtę.
function ustawZrodlo(ob, S, m, punkt) {
  const w = otwor(S, m), p = m.p, M = ob.partie.grupa.matrixWorld.elements;
  p[0] = m.x + m.dx; p[1] = m.y + m.dy; p[2] = m.z + m.dz;
  let x = w ? w.x - p[0] : m.dx, y = w ? w.y - p[1] : m.dy, z = w ? w.z - p[2] : m.dz;
  if (x*x + y*y + z*z < 0.01) { x = 0; y = Math.sign(m.y); z = y ? 0 : 1; }
  const d = Math.sqrt(x*x + y*y + z*z);
  // Iskry i odłamki lecą do wyrwy. Sama detonacja pozostaje na module.
  punkt(p, ob, SCENA);
  p[3] = (M[0]*x + M[4]*y + M[8]*z) / d;
  p[4] = (M[1]*x + M[5]*y + M[9]*z) / d;
  p[5] = (M[2]*x + M[6]*y + M[10]*z) / d;
}

export class ReakcjeModulow {
  constructor(punkt) {
    this.punkt = punkt;
    this.wl = true;
    this.fx = null;
    this.zajete = 0;
    this.koniec = new Float64Array(3);
    this.wybuch = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 22, profile: 'fighter', przyZrodle: true };
  }

  spawn(swiat, t) {
    const A = swiat.obrazy;
    this.zajete = 0;
    for (let i = 0; i < A.length; i++) {
      const ob = A[i], S = ob.partie.slady?.swiatlo, R = S?.moduly;
      if (!R || !ob.okret) continue;
      const ok = ob.okret, Z = ob.partie.zasilanie, U = ob.partie.u.moduly.value;
      R.stan(ok.stan, t);
      R.liczba = 0;
      R.czynne = !!(swiat.grupa.visible && ob.partie.grupa.visible && (S.ile || R.uszkodzone)
        && S.zasilanie(ok, ok === swiat.fiz.gracz, Z, t));
      R.wl = this.wl && R.czynne;
      U.set(0, 0, 0, -1);
      if (!R.uszkodzone && !R.wl) continue;
      let tunel = Infinity;
      for (let j = 0; j < R.lista.length; j++) {
        const m = R.lista[j];
        if (m.traf === Infinity) continue;
        if (!R.czynne || ok.zniszczony) m.trwa = m.czeka = false;
        if (m.trwa && t >= m.wypalenie) {
          if (R.wl) {
            srodekModulu(m, ok.stan);
            ob.partie.slady.wypalModul(ok, m);
          }
          m.wypalenie = Infinity;
        }
        if (m.trwa && t >= m.poczatek + m.czas) m.trwa = false;
        if (m.trwa) { R.liczba++; this.zajete++; }
        if (m.rodzaj === TUNEL && m.traf < tunel) {
          tunel = m.traf;
          U.z = m.x0 + m.dx;
          U.w = Math.max(0, t - tunel) * 142;
        }
      }
      if (!R.wl) continue;
      const r = R.reaktor;
      U.y = ok.zniszczony ? Math.max(0, 1 - (t - S.smierc) / WYRWY.gaszenie) : Z.kanaly.level;
      if (!r || ok.zniszczony || ok.wnStan?.rdzenZniszczony || !srodekModulu(r, ok.stan)) continue;
      const nerwy = t >= r.traf || ok.wnStan?.rdzen < 1;
      U.x = Z.kanaly.reactor * (nerwy
        ? 1.15 + 0.68 * Math.sin(35*t) + 0.4 * Math.sin(71*t)
        : 0.87 + 0.13 * Math.sin(2.1*t));
    }
    for (let i = 0; i < A.length; i++) {
      const ob = A[i], S = ob.partie.slady?.swiatlo, R = S?.moduly;
      if (!R?.czynne || !R.uszkodzone || !ob.okret || ob.okret.zniszczony) continue;
      for (let j = 0; j < R.lista.length; j++) {
        const m = R.lista[j];
        if (m.czeka && t >= m.traf) {
          m.czeka = false;
          if (!m.trwa) {
            if (R.liczba >= 2 || this.zajete >= LIMIT_MODULOW) continue;
            R.liczba++; this.zajete++;
          }
          srodekModulu(m, ob.okret.stan);
          zacznij(ob, m);
        }
        if (!m.trwa) continue;
        m.wiek = t - m.poczatek;
        m.dt = Math.min(0.1, t - m.ostatni);
        if (!m.pierwsza && m.dt <= 0) continue;
        m.ostatni = t;
        srodekModulu(m, ob.okret.stan);
        ustawZrodlo(ob, S, m, this.punkt);
        this.emituj(ob, m);
        m.pierwsza = false;
      }
    }
  }

  emituj(ob, m) {
    // F2 wycisza emisję. Czas serii biegnie, więc powrót nie odpala zaległych pocisków.
    const fx = this.wl ? this.fx : null, p = m.p, b = ob.okret.model.bodies[0], e = this.wybuch;
    const M = ob.partie.grupa.matrixWorld.elements, omega = b.angVel;
    const x = p[0] - M[12], y = p[1] - M[13], z = p[2] - M[14];
    e.vx = b.vel.x + omega.y*z - omega.z*y;
    e.vy = -(b.vel.y + omega.z*x - omega.x*z);
    e.vz = b.vel.z + omega.x*y - omega.y*x;
    m.strzaly = 0;
    if (m.ile) {
      if (m.rodzaj === RAKIETY) {
        if (m.odpalone < m.ile && m.wiek + 1e-8 >= m.nastepna) {
          fx?.rakieta(m, e);
          m.strzaly = 1;
          m.odpalone++;
          // Po długiej klatce rozsuń resztę serii, żeby nie nałożyć kul ognia.
          m.nastepna = Math.max(m.nastepna + ODSTEP_RAKIET, m.wiek + CZAS_WYBUCHU);
          if (m.odpalone === m.ile) {
            m.wypalenie = m.ostatni;
            m.czas = m.wiek + CZAS_WYBUCHU;
          }
        }
      } else {
        e.x = p[0]; e.y = -p[1]; e.z = p[2];
        const odstep = 1.42 / (m.ile - 1);
        while (m.odpalone < m.ile && m.wiek >= m.odpalone * odstep) {
          fx?.wybuch(e);
          m.strzaly++; m.odpalone++;
        }
      }
    }
    if (!fx?.gaz.ctx) return;
    fx.nosnik(e);
    try { struga(fx.gaz.ctx, m); } finally { fx.wyczysc(); }
  }

  // Lokalne źródła mają ten sam filtr pancerza i limit co lampy. Światło
  // reaktora powstaje przy wkładzie z GLB, po stronie najbliższej wyrwy.
  swiatla(ob, S, grid, fx, t) {
    const R = S.moduly, U = ob.partie.u.moduly.value, r = R.reaktor, L = fx.zrodlo, st = fx.stat;
    const wolne = WYRWY.zrodla - st.lampy - st.odblaski - st.blyski;
    let n = 0;
    L[11] = OMNI_WYRWA; L[15] = MODEL_LIGHT_OWNER;
    if (r && U.x > 0 && wolne > 0) {
      const w = otwor(S, r);
      const dx = w ? w.x - r.x : 0, dy = w ? w.y - r.y : 0, dz = w ? w.z - r.z : 0;
      const d = Math.sqrt(dx*dx + dy*dy + dz*dz);
      if (d < 118 && (w || r.traf <= t)) {
        const u = Math.min(1, Math.max(r.rx, r.ry, r.rz) / Math.max(0.1, d));
        L[0] = r.x + dx*u; L[1] = r.y + dy*u; L[2] = r.z + dz*u;
        this.punkt(L, ob, grid);
        const k = odblask(ob.okret.wnStan, t) * U.x;
        if (k > 0) {
          L[3] = Math.min(135, Math.max(82, 1.35*d));
          L[4] = k*0.1; L[5] = k*0.85; L[6] = k*0.9; L[7] = 0.12;
          grid.addPacked(L); st.odblaski++; n++;
        }
      }
    }
    if (!R.liczba) return;
    for (let j = 0; j < R.lista.length; j++) {
      const m = R.lista[j];
      if (!m.trwa || (m.rodzaj !== KONDENSATOR && m.rodzaj !== PALIWO)) continue;
      const p = m.p, a = m.wiek, luk = m.rodzaj === KONDENSATOR;
      L[0] = p[0] - grid.originX; L[1] = p[1] - grid.originY; L[2] = p[2];
      if (luk) {
        const sila = m.utrata === Infinity ? 0.72 + 0.26*Math.sin(51*a) : 2.6*Math.exp(-4*a);
        m.sila = sila;
        this.luk(ob, m, grid, fx.luki);
        L[3] = 76; L[4] = 5*sila; L[5] = 0.83*sila; L[6] = 12*sila;
      } else {
        if (a <= 0.18) continue;
        const k = Math.min(1, (a - 0.18)*4, (m.czas - a)/2.4) * (1 + 0.23*Math.sin(18*a));
        L[3] = 72; L[4] = 12*k; L[5] = 3.9*k; L[6] = 0.46*k;
      }
      if (n >= wolne) continue;
      L[7] = 0.07;
      grid.addPacked(L); st.blyski++; n++;
    }
  }

  luk(ob, m, grid, partia) {
    const sila = m.sila;
    const ok = ob.okret, S = ok.sz, X = ok.X, kol = ob.bryly.get(S).kol;
    const p = m.p, q = this.koniec, skok = Math.floor(m.wiek * 13);
    const x = p[0] - grid.originX, y = p[1] - grid.originY, z = p[2];
    let ile = m.utrata === Infinity ? 1 : LUKI_MODULU;
    for (let j = 0; j < m.zebra.length && ile; j++) {
      const e = m.zebra[(skok + j) % m.zebra.length];
      if (e < 0 || !zywaBelka(ok, e, kol)) continue;
      const a = 3 * S.a[e], b = 3 * S.b[e];
      for (let h = 0; h < 3; h++) q[h] = (X[a+h] + X[b+h]) * 0.5;
      this.punkt(q, ob, grid);
      let px = x, py = y, pz = z;
      for (let i = 1; i <= ODCINKI_LUKU; i++) {
        const f = i / ODCINKI_LUKU, u = f * Math.min(1, m.wiek * 19);
        const r = 5.3 * Math.sin(Math.PI * u), k = m.ziarno + i*2.7 + skok*7 + j*1.6;
        const vx = x + (q[0]-x)*u + r*Math.cos(k);
        const vy = y + (q[1]-y)*u + r*Math.sin(k);
        const vz = z + (q[2]-z)*u + r*Math.cos(2.6*k);
        partia.wpis(px, py, pz, -3.2, vx, vy, vz, sila);
        px = vx; py = vy; pz = vz;
      }
      ile--;
    }
  }
}
