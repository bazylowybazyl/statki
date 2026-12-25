// ============================================================
// PODGLĄD ŚWIATEŁ OKRĘTÓW — FLOTA: prawdziwe okręty nowej gry (`assets/statki-szkielet`, szkielet rzadki jak w grze) bez workera
// i bez kroków fizyki. Scena rdzenia (`ScenaSzkieletu`) stoi, pozy wpisuje scena podglądu, a zasilanie idzie automatem gry
// (`shipPower.js`). Dzięki temu strona wstaje szybko, a każdy zrzut wychodzi tak samo.
// Moduł bez three i DOM: test w Node czyta te same pliki z dysku przez `pobierz`.
// ============================================================
import { daneModelu, ScenaSzkieletu } from '../../src/okrety-szkielet/scena.js';
import { MODELE_SZKIELETU, plikiModelu } from '../../src/okrety-szkielet/modele.js';
import { parsujGlb } from '../../src/okrety-szkielet/obraz/glb.js';
import { PRZYCZYNA } from '../../src/okrety-szkielet/plyty/mocowania.js';
import { POWER_OFF, POWER_ON, powerDownShip, powerUpShip, setShipPowerState, stepShipPower } from '../../src/game/shipPower.js';
import { FLOTA, MIEJSCE_WRAKU, macierzPozy } from './sceny.js';

async function zSieci(url, typ) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return typ === 'json' ? r.json() : r.arrayBuffer();
}

/** Dane modeli floty: { klucz: daneModelu }. `pobierz(url, 'json' | 'bin')` — z sieci albo (test) z dysku. */
export async function wczytajModele(pobierz = zSieci, klucze = [...new Set(FLOTA.map((o) => o.model))]) {
  const modele = {};
  await Promise.all(klucze.map(async (k) => {
    const f = plikiModelu(k), m = MODELE_SZKIELETU[k];
    const [sj, pj, ab, sjR, pjR] = await Promise.all([pobierz(f.szkielet, 'json'), pobierz(f.plyty, 'json'), pobierz(f.glb, 'bin'), pobierz(f.rzadki.szkielet, 'json'), pobierz(f.rzadki.plyty, 'json')]);
    modele[k] = daneModelu(sj, pj, parsujGlb(ab), { uklad: m.uklad, klucz: k, nazwa: m.nazwa, rzadki: { sj: sjR, pj: pjR } });
  }));
  return modele;
}

const _R = new Float64Array(9);
/** Okręt w pozie sceny: środek masy (rama P0) w (x, y, z), kąty w stopniach. */
export function ustawPoze(ok, P) {
  const R = macierzPozy(P, _R), c = ok.d.com;
  ok.ustawPoze(P.x - (R[0] * c[0] + R[1] * c[1] + R[2] * c[2]), P.y - (R[3] * c[0] + R[4] * c[1] + R[5] * c[2]), P.z - (R[6] * c[0] + R[7] * c[1] + R[8] * c[2]), P.kurs * Math.PI / 180, 0, 0, 0, R);
}

/** Strzały, które robią wrak: broń testowa, punkt w ramie okrętu [ułamki połowy długości i szerokości]. */
const STRZALY_WRAKU = [['rakieta', 0.35, 0.1], ['rakieta', -0.15, -0.3], ['rakieta', 0.05, 0.35], ['ciezka', 0.7, 0], ['rakieta', -0.55, 0.1], ['rakieta', 0.45, -0.25]];
/** Kroków rdzenia po ostrzale: kadłub pęka, płyty odchodzą od niego. */
const KROKI_WRAKU = 50;
/** Lewy koniec dziobu gracza, z reflektorem [rama P0]. */
const URWANY_DZIOB = Object.freeze({ x: 1000, y: 165, z: 12, r: 130 });

export class Flota {
  constructor(modele) {
    this.modele = modele;
    this.fiz = new ScenaSzkieletu(modele, { gracz: FLOTA[0].model, kukly: FLOTA.slice(1).map((o) => o.model), pudlaT: null, stezenia: true, siatka: 'pelna', tryb: 'okret',
      trybKukiel: 'dzialajace', stabilizatory: 'mocne', zgniot: 'wgryzanie', masy: 'gra', szkielet: 'rzadki' });
    this.fiz.wnetrznosci.ustaw(true);
    this.fiz.ustawSprezystosc(false);
    this.poId = {};
    this.uszkodzony = false;     // gracz trafiony w scenie GASNIE: następna scena zaczyna od nowej floty
    this._zbuduj();
  }

  _zbuduj() {
    FLOTA.forEach((o, i) => { this.poId[o.id] = this.fiz.okrety[i]; });
    const w = this.poId.wrak, o = w.d.obrys;
    ustawPoze(w, MIEJSCE_WRAKU);
    for (const [bron, fx, fy] of STRZALY_WRAKU) this.fiz.strzelM(bron, fx * (fx > 0 ? o.x1 : -o.x0), fy * o.y1, 3000, 0, 0, -1, w);
    for (let i = 0; i < KROKI_WRAKU; i++) this.fiz.krok();
    w.dzialajacy = false; w.zniszczony = true;
    this.czasWraku = this.fiz.czas;
    this.uszkodzony = false;
  }

  /** Wszystkie okręty od nowa (obraz: `SwiatOkretow3D.podepnijWszystkie`). */
  odNowa() { this.fiz.reset(); this._zbuduj(); }

  /** Zdarzenie przebiegu sceny. Zwraca trafiony punkt gracza [rama P0] albo null. */
  zdarzenie(co) {
    const g = this.poId.gracz;
    if (co === 'wylaczony') setShipPowerState(g, POWER_OFF);
    else if (co === 'pracuje') setShipPowerState(g, POWER_ON);
    else if (co === 'wlacz') powerUpShip(g);
    else if (co === 'wylacz') powerDownShip(g);
    else if (co === 'trafienie') return this._strzal('ciezka', 700, 160);
    else if (co === 'urwij') return this._urwij(URWANY_DZIOB);
    return null;
  }
  _strzal(bron, x, y) {
    const w = this.fiz.strzelM(bron, x, y, 3000, 0, 0, -1, this.poId.gracz);
    if (!w?.traf) return null;
    this.uszkodzony = true;
    return [w.traf.x, w.traf.y, w.traf.z];
  }
  /** Płyty wokół punktu odlatują jak po ciężkim trafieniu (superkapitał jest za twardy, żeby zrobił to jeden pocisk próbny). */
  _urwij({ x, y, z, r }) {
    const g = this.poId.gracz, C = g.d.M.srodek, R = g.model.ramaM.R;
    for (let o = 0; o < g.stan.n; o++) {
      const dx = C[o * 3] - x, dy = C[o * 3 + 1] - y, dz = C[o * 3 + 2] - z;
      if (dx * dx + dy * dy + dz * dz > r * r) continue;
      const vx = 22 + 0.12 * dx, vy = 26 + 0.1 * dy, vz = 16 + (o % 5) * 4;     // kopnięcie w ramie okrętu [j/s]
      g.stan.oderwij(g.model, o, PRZYCZYNA.BRON, R[0] * vx + R[1] * vy + R[2] * vz, R[3] * vx + R[4] * vy + R[5] * vz, R[6] * vx + R[7] * vy + R[8] * vz, this.fiz.czas);
    }
    this.uszkodzony = true;
    return [x, y, z];
  }

  /** Zasilanie okrętów (czas sceny). */
  krokZasilania(dt) { for (const ok of this.fiz.okrety) stepShipPower(ok, dt); }
}
