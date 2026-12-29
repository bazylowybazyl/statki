// Tylko obraz. Numery części i środki w P0 pochodzą z tego samego zestawu co płyty.
import { RODZAJE_MODULOW } from '../../okrety-szkielet/wnetrznosci/moduly.js';
import { MAX_MOC, wagiSkory } from '../../okrety-szkielet/plyty/mocowania.js';
import { POZA_FLOAT } from '../../okrety-szkielet/plyty/plyty.js';

export const REAKTOR = RODZAJE_MODULOW.indexOf('reaktor'), KONDENSATOR = RODZAJE_MODULOW.indexOf('kondensator');
export const PALIWO = RODZAJE_MODULOW.indexOf('paliwo'), TEMPEST = RODZAJE_MODULOW.indexOf('tempest');
export const RAKIETY = RODZAJE_MODULOW.indexOf('rakiety'), TUNEL = RODZAJE_MODULOW.indexOf('tunel');
export const LIMIT_MODULOW = 6, LUKI_MODULU = 3, ODCINKI_LUKU = 9;

function wyczysc(m) {
  m.traf = m.utrata = m.wypalenie = Infinity;
  m.nastepna = 0;
  m.czeka = m.trwa = false;
  m.ile = m.odpalone = 0;
  m.dx = m.dy = m.dz = 0;
  m.x = m.x0; m.y = m.y0; m.z = m.z0;
}

// Środek podąża za skórą. Po oderwaniu zostaje ostatnie miejsce mocowania
// w ramie M, więc struga nie rusza za koziołkującym odłamkiem.
export function srodekModulu(m, st) {
  const b = POZA_FLOAT * m.o, P = st.poza;
  if (st.stan[m.o] || P[b + 15] || P[b] ** 2 + P[b + 1] ** 2 + P[b + 2] ** 2 < 0.5) return false;
  let x = m.x0, y = m.y0, z = m.z0;
  for (let k = 0; k < MAX_MOC; k++) {
    const w = m.wagi[k], q = b + 12 + 4 * k;
    x += w * P[q]; y += w * P[q + 1]; z += w * P[q + 2];
  }
  m.x = P[b] * x + P[b + 1] * y + P[b + 2] * z + P[b + 3];
  m.y = P[b + 4] * x + P[b + 5] * y + P[b + 6] * z + P[b + 7];
  m.z = P[b + 8] * x + P[b + 9] * y + P[b + 10] * z + P[b + 11];
  return true;
}

export class ModulyOkretu {
  constructor(ok) {
    const D = ok.d.moduly, M = ok.stan.M;
    this.poObiekcie = new Int32Array(M.n).fill(-1);
    this.grodzieOd = M.klasa.indexOf('grodz');
    this.lista = [];
    this.reaktor = null;
    for (let i = 0; i < D.n; i++) {
      const o = D.obiekt[i], a = 3 * i, C = D.srodek, W = D.wymiary;
      const m = { o, rodzaj: D.rodzaj[i], x0: C[a], y0: C[a+1], z0: C[a+2],
        rx: W[a] / 2, ry: W[a+1] / 2, rz: W[a+2] / 2, wagi: new Float32Array(MAX_MOC),
        p: new Float64Array(6), zebra: new Int32Array(4), koszt: new Float64Array(4), mgla: 0, porcje: 0,
        wiek: 0, czas: 0, dt: 0, ostatni: 0, poczatek: 0, ziarno: 0, strzaly: 0, sila: 0, pierwsza: false };
      if (M.nMoc?.[o]) wagiSkory(M, o, m.x0, m.y0, m.z0, m.wagi);
      if (m.rodzaj === REAKTOR) this.reaktor = m;
      this.poObiekcie[o] = i;
      this.lista.push(m);
    }
    this.reset();
  }

  reset() {
    this.czynne = this.wl = false;
    this.liczba = 0;
    this.uszkodzone = 0;
    for (let i = 0; i < this.lista.length; i++) wyczysc(this.lista[i]);
  }

  napraw(o) {
    const m = this.lista[this.poObiekcie[o]];
    if (!m || m.traf === Infinity) return;
    this.uszkodzone--;
    wyczysc(m);
  }

  trafienie(o, p, t) {
    const i = this.poObiekcie[o];
    if (!(i >= 0)) return;
    const m = this.lista[i];
    if (m.traf !== Infinity) return;
    this.uszkodzone++;
    m.traf = t;
    m.czeka = true;
    // Wejście pocisku jest punktem odniesienia również przy długim tunelu.
    if (p) {
      m.dx = Math.max(-m.rx, Math.min(m.rx, p[0] - m.x));
      m.dy = Math.max(-m.ry, Math.min(m.ry, p[1] - m.y));
      m.dz = Math.max(-m.rz, Math.min(m.rz, p[2] - m.z));
    }
  }

  // Lustro zawiera też oderwania po zderzeniu, bez rekordu ZD_TRAF.
  stan(st, t) {
    for (let i = 0; i < this.lista.length; i++) {
      const m = this.lista[i];
      if (!st.stan[m.o]) {
        if (m.utrata !== Infinity) this.napraw(m.o);
      } else if (m.utrata === Infinity) {
        this.trafienie(m.o, null, t);
        m.utrata = t;
        // Utrata kończy łuk jednym rozładowaniem, także po wygaśnięciu zwarcia.
        if (m.rodzaj === KONDENSATOR) m.czeka = true;
      }
    }
  }
}
