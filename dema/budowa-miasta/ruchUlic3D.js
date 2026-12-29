// Budowa miasta — AGENCI NA ULICACH w obrazie: bufor pozycji (`src/game/cityBuilder/agenciBufor.js`) → egzemplarze pojazdów
// (`dema/pojazdy-miasta/pojazdy3D.js`). Agenci liczą krok co 0,1 s, a obraz miesza dwa ostatnie stany w każdej klatce, więc auta
// jadą płynnie, o jeden krok za logiką. Wysokość jezdni, nachylenie na stoku, lakier i reflektory dokłada ten moduł.
// Ludzi rysuje `piesi3D.js`. Robot rysuje się własnym modelem (`B.rodzaj`), a dopóki go nie ma, zapasowym (`B.model`); jego ruch prowadzi `roboty.js`. Bez DOM i `window`.
import { BARWY_SLUZB, DACHY, LAKIERY_CIEZKIE, R, REKORD, SW, dachDla, lakierZ } from '../pojazdy-miasta/dane.js';
import { czyRobot, modeleRobotow, utworzRuchRobotow } from '../pojazdy-miasta/roboty.js';
import { F, POLA } from '../../src/game/cityBuilder/agenciBufor.js';
import { GRUPA, KLASA } from '../../src/game/cityBuilder/agenciLiczby.js';

/** Jezdnia nad gruntem miasta [m]. Dalej od oka niż `blisko` [m] nachylenia auta nie widać, więc się go nie liczy. */
const JEZDNIA = 0.03, BLISKO = 450;
/** Chodnik nad gruntem miasta [m]: tam chodzą roboty. */
const CHODNIK = 0.15;
/** Światło latarni na aucie nocą 0…1 i obroty wirnika [rad/s]. */
const LATARNIA = 0.6, WIRNIK = 26;

/** Karetka lotnicza lata modelem taksówki: biała, z czerwonym dachem. */
const KARETKA_LOTNICZA = [BARWY_SLUZB.karetka[0], BARWY_SLUZB.straz[0]];
/** Barwy pojazdu z ziarna: [lakier, dach]. `grupa` — czyj jest (`GRUPA` agentów). */
export function barwyPojazdu(nazwa, ziarno, grupa = -1) {
  if (nazwa === 'aerotaxi' && grupa === GRUPA.sluzby) return KARETKA_LOTNICZA;
  const s = BARWY_SLUZB[nazwa], los = (ziarno >>> 0) / 4294967296;
  if (s) return s;
  if (nazwa === 'ciezarowka') { const l = LAKIERY_CIEZKIE[Math.floor(los * LAKIERY_CIEZKIE.length)]; return [l, dachDla(l)]; }
  const l = lakierZ(los);
  return [l, nazwa === 'miejski' || nazwa === 'dostawczy' ? dachDla(l) : nazwa === 'limuzyna' || nazwa === 'sportowy' ? DACHY.czarny : l];
}

/**
 * `poj` — `utworzPojazdy`, `wysokosc(x, y)` — grunt miasta [m]. Zwraca { klatka, agentPrzy, miejsceAgenta, pozaAgenta, stats }.
 */
export function utworzRuchUlic({ poj, wysokosc = () => 0 }) {
  let miejsce = new Int32Array(0), pokolenie = new Uint16Array(0), zrodlo = null;
  const stats = { agenci: 0, rysowane: 0, bezModelu: 0, ms: 0 }, roboty = utworzRuchRobotow({ rek: poj.rek, modele: poj.M }), nrRobota = modeleRobotow(poj.nr);
  function zdejmij(i) { if (miejsce[i] >= 0) { poj.usun(miejsce[i]); miejsce[i] = -1; } }
  function urosnij(n) {
    if (miejsce.length >= n) return;
    const m = new Int32Array(n).fill(-1), p = new Uint16Array(n);
    m.set(miejsce); p.set(pokolenie); miejsce = m; pokolenie = p;
  }
  /**
   * `B` — bufor agentów, `a` — 0…1 między stanem poprzednim a obecnym, `noc` 0…1, `czas` [s], `oko` — [x, y] patrzenia w metrach miasta, `dzialka` — wozy straży przy pożarze (`agenci.gasza`).
   */
  function klatka(B, { a = 1, noc = 0, czas = 0, oko = [0, 0], dzialka = null } = {}) {
    const t0 = performance.now(), { rek } = poj;
    if (B !== zrodlo) { for (let i = 0; i < miejsce.length; i++) zdejmij(i); zrodlo = B; }        // wczytane miasto ma nowych agentów
    urosnij(B.pojemnosc);
    let rys = 0, bez = 0, ile = 0;
    const reflektory = noc > 0.35 ? SW.glowne | SW.wnetrze : 0, u = Math.max(0, Math.min(1, a)), v = 1 - u;
    for (let i = B.n; i < miejsce.length; i++) if (miejsce[i] >= 0) zdejmij(i);
    for (let i = 0; i < B.n; i++) {
      if (!B.klasa[i] || B.ukryty[i]) { zdejmij(i); continue; }
      ile++;
      // robot ma własny numer rodzaju, a model w zestawie znajduje się po nazwie; −1 — jeszcze go nie ma
      const m = B.klasa[i] !== KLASA.robot ? B.model[i] : nrRobota[B.rodzaj[i]] >= 0 ? nrRobota[B.rodzaj[i]] : nrRobota[B.model[i]];
      // numer spoza wczytanego zestawu (człowiek, robot): nie ma czym narysować
      if (!(m >= 0 && m < poj.M.length)) { zdejmij(i); bez++; continue; }
      if (miejsce[i] >= 0 && pokolenie[i] !== B.pokolenie[i]) zdejmij(i);
      if (miejsce[i] < 0) {
        const [lakier, dach] = barwyPojazdu(poj.M[m].nazwa, B.ziarno[i], B.grupa[i]);
        const s = poj.dodaj(m, { lakier, dach, ziarno: (B.ziarno[i] % 997) / 997 });
        if (s < 0) { bez++; continue; }                                                           // pełna pula
        miejsce[i] = s; pokolenie[i] = B.pokolenie[i];
        if (czyRobot(poj.M[m])) roboty.nowy(s, (B.ziarno[i] >>> 0) / 4294967296);
      }
      const o = i * POLA, q = miejsce[i] * REKORD, P = B.poprz, T = B.teraz;
      const robot = czyRobot(poj.M[m]), nad = robot ? CHODNIK : JEZDNIA;
      const x = P[o] * v + T[o] * u, y = P[o + 1] * v + T[o + 1] * u, kurs = P[o + F.kurs] * v + T[o + F.kurs] * u, zP = P[o + F.z], zT = T[o + F.z];
      const naGruncie = zP !== zP && zT !== zT;
      const z = naGruncie ? wysokosc(x, y) + nad : (zP === zP ? zP : wysokosc(P[o], P[o + 1]) + nad) * v + (zT === zT ? zT : wysokosc(T[o], T[o + 1]) + nad) * u;
      rek[q + R.x] = x; rek[q + R.y] = y; rek[q + R.z] = z; rek[q + R.kurs] = kurs;
      const pole = P[o + F.skret] * v + T[o + F.skret] * u;
      if (poj.M[m].rodzaj === 'latajacy') {
        rek[q + R.przechyl] = pole; rek[q + R.pochylenie] = 0; rek[q + R.skret] = Math.max(0, z - wysokosc(x, y));
        rek[q + R.obrot] = (czas * WIRNIK + i) % (2 * Math.PI); rek[q + R.ciag] = 0.6;
      } else {
        rek[q + R.obrot] = (P[o + F.droga] * v + T[o + F.droga] * u) % 4096;
        if (robot) roboty.ustaw(miejsce[i], T[o + F.skret], czas); else rek[q + R.skret] = pole;      // czynności robota się nie miesza
        const c = Math.cos(kurs), s = Math.sin(kurs), dx = x - oko[0], dy = y - oko[1];
        if (naGruncie && dx * dx + dy * dy < BLISKO * BLISKO) {
          rek[q + R.pochylenie] = Math.atan((wysokosc(x + 2 * c, y + 2 * s) - wysokosc(x - 2 * c, y - 2 * s)) / 4);
          rek[q + R.przechyl] = Math.atan((wysokosc(x - s, y + c) - wysokosc(x + s, y - c)) / 2);
        } else if (!naGruncie && zP === zP && zT === zT) {
          // most i tunel: nachylenie z samej jazdy; stojące auto zostaje, jak stało
          const d = T[o + F.droga] - P[o + F.droga];
          if (d > 0.05) rek[q + R.pochylenie] = Math.atan((zT - zP) / d);
          rek[q + R.przechyl] = 0;
        }
      }
      rek[q + R.swiatla] = T[o + F.swiatla] | reflektory | (robot ? SW.pozycyjne : 0);
      rek[q + R.latarnia] = noc * LATARNIA;
      rys++;
    }
    // działko na dachu patrzy tam, dokąd leci woda: kąt prowadzi ogień (`celujDzialko` w `agenciPostoj.js`)
    if (dzialka) for (const w of dzialka) if (miejsce[w.slot] >= 0) rek[miejsce[w.slot] * REKORD + R.wychyl] = w.kat;
    stats.agenci = ile; stats.rysowane = rys; stats.bezModelu = bez; stats.ms = performance.now() - t0;
    return stats;
  }
  /** Miejsce w buforze agenta najbliższego punktowi ekranu: `naEkran(x, y, z)` → [px, py] albo null, `prog` [px]; −1 — nikogo. */
  function agentPrzy(B, naEkran, px, py, prog = 16) {
    let naj = -1, d2 = prog * prog;
    for (let i = 0; i < B.n; i++) {
      if (miejsce[i] === undefined || miejsce[i] < 0) continue;
      const q = miejsce[i] * REKORD, e = naEkran(poj.rek[q], poj.rek[q + 1], poj.rek[q + 2] + 0.8);
      if (!e) continue;
      const d = (e[0] - px) ** 2 + (e[1] - py) ** 2;
      if (d < d2) { d2 = d; naj = i; }
    }
    return naj;
  }
  /** Miejsce agenta o numerze `numer` (najpierw tam, gdzie był: `gdzie`), −1 — skończył podróż. */
  function miejsceAgenta(B, numer, gdzie = -1) {
    if (gdzie >= 0 && gdzie < B.n && B.klasa[gdzie] && B.numer[gdzie] === numer) return gdzie;
    for (let i = 0; i < B.n; i++) if (B.klasa[i] && B.numer[i] === numer) return i;
    return -1;
  }
  /** Narysowana poza agenta [x, y, z] albo null, gdy go nie widać. */
  function pozaAgenta(i) { if (!(miejsce[i] >= 0)) return null; const q = miejsce[i] * REKORD; return [poj.rek[q], poj.rek[q + 1], poj.rek[q + 2]]; }
  return { klatka, agentPrzy, miejsceAgenta, pozaAgenta, stats };
}
