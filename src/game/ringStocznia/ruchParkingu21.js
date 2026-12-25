// PRZYLOTY I ODLOTY MAŁYCH STATKÓW (czyste, bez three). Miejsce statku jest funkcją czasu gry: bez zapisu stanu, bez losowania, po powrocie to samo.
//
// Każde „żywe” łoże parkingu (`loze` z `ruch: 1`, ok. 6%) ma własny statek z rozkładem o wspólnym okresie. Chwile są rozłożone równo, więc naraz leci
// najwyżej dziesięć statków przy jednym parkingu. Droga: korytarz szeroki na 1200 m naprzeciw środka parkingu (przyloty jego połową od strony R01,
// odloty drugą, wyżej), zniżanie nad drogę z kosmosu, dalej powoli nad płytą i pionowo na łoże. Wszystko prostopadle do ringu, więc szlaki bram G
// zostają z boku (test).
//
// Czyta je obraz (`src/3d/lewa21/lewaStrona.js`) i ruch ringu (`ruchRingu21.js`, linia PARKING), bo w te statki można wlecieć.
import { POKLAD_LEWY, STATKI_LEWA } from './lewa21.js';

const M = Object.freeze({ daleko: 16000, droga: 9350, korytarz: 1200, zDaleko: 250, zNad: -700, zOdlotu: 700, v0: 480, vNad: 60, obrot: 7, zawis: 1.5, naraz: 8 });
export const RUCH_PARKINGU = M;
const { min, max, PI, atan2, floor } = Math;
const gladko = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * t * (t * (6 * t - 15) + 10)), dGladko = (t) => (t <= 0 || t >= 1 ? 0 : 30 * t * t * (t - 1) * (t - 1));
const T_NALOTU = 2 * (M.daleko - M.droga) / (M.v0 + M.vNad);      // jednostajne hamowanie z 480 do 60 m/s

/** Żywe łoża parkingu `p` z układu `lewa`: → { okres, statki: [{ nr, s, bok, kurs, model, lakier, faza, nad (czas lotu nad płytą) }], srodek }. */
export function rozkladParkingu(lewa, p) {
  const statki = [], w = { s: 0, bok: 0, z: 0, kurs: 0, rzad: 0, zajete: 0, ruch: 0, model: 0, lakier: 0 }; if (!p.przyloty) return { okres: 1, statki, srodek: 0, polowa: 1 };
  for (let i = 0; i < p.miejsca; i++) { lewa.loze(p.id, i, w); if (w.ruch) statki.push({ nr: i, s: w.s, bok: w.bok, kurs: w.kurs, model: w.model, lakier: w.lakier, faza: 0, nad: 0 }); }
  const srodek = (p.od + p.do) / 2, polowa = (p.do - p.od) / 2; let najdluzej = 0;
  for (const q of statki) { const d = M.droga - q.bok; q.nad = max(8, min(d / M.vNad, 30) + 4); najdluzej = max(najdluzej, T_NALOTU + q.nad + M.obrot + M.zawis); }
  // kolejność przeplatana złotym podziałem: po sobie lecą statki z różnych końców parkingu
  statki.forEach((q, i) => { q.faza = i; }); const kol = statki.map((_, i) => i).sort((a, b) => ((a * .6180339887) % 1) - ((b * .6180339887) % 1)); kol.forEach((k, i) => { statki[k].faza = i / statki.length; });
  const okres = max(260, statki.length * 2 * najdluzej / M.naraz); return { okres, statki, srodek, polowa, lot: najdluzej };
}

/**
 * Statek `q` w chwili `czas` [s] → wy { jest, leci, s, bok, z (spód), kurs (0 z lotem, +π/2 ku kosmosowi), ciag 0…1, wys — wysokość nad łożem }.
 * Kolejność: przylot, postój (ok. 60% okresu), odlot, nieobecność.
 */
export function pozaStatku(R, q, czas, wy) {
  const T = R.okres, t = (czas / T + q.faza - floor(czas / T + q.faza)) * T, lot = T_NALOTU + q.nad + M.obrot + M.zawis, postoj = (T - 2 * lot) * .62;
  wy.jest = 1; wy.leci = 0; wy.s = q.s; wy.bok = q.bok; wy.z = POKLAD_LEWY.loze; wy.kurs = q.kurs; wy.ciag = 0;
  if (t >= 2 * lot + postoj) { wy.jest = 0; return wy; }
  if (t >= lot && t < lot + postoj) return wy;
  // odlot to ten sam lot od końca, drugą połową korytarza i wyżej; dziób zawsze w stronę ruchu
  const odlot = t >= lot, u = odlot ? 2 * lot + postoj - t : t, zwrot = odlot ? 1 : -1, sK = R.srodek + (q.s - R.srodek) / R.polowa * (M.korytarz * .22) + zwrot * M.korytarz * .25, zK = odlot ? M.zOdlotu : M.zDaleko;
  wy.leci = 1; const lecacy = odlot ? PI / 2 : -PI / 2;
  if (u < T_NALOTU) {
    const x = M.v0 * u - (M.v0 - M.vNad) * u * u / (2 * T_NALOTU), f = x / (M.daleko - M.droga), g = gladko(f);
    wy.bok = M.daleko - x; wy.s = sK + (q.s - sK) * g; wy.z = zK + (M.zNad - zK) * gladko(min(1, f * 1.08)); wy.ciag = odlot ? .35 + .65 * f : .18;
    const ds = (q.s - sK) * dGladko(f) / (M.daleko - M.droga); wy.kurs = odlot ? atan2(1, -ds) : atan2(-1, ds); return wy;
  }
  const r = u - T_NALOTU;
  if (r < q.nad) {      // nad płytą: od 60 m/s do zera nad łożem
    const d = M.droga - q.bok, f = r / q.nad, v = M.vNad * q.nad / d, x = (((v - 2) * f + (3 - 2 * v)) * f + v) * f;      // wielomian: prędkość na wejściu 60 m/s, na końcu zero
    wy.bok = M.droga - d * x; wy.z = M.zNad; wy.kurs = lecacy; wy.ciag = .10; return wy;
  }
  const f = gladko((r - q.nad) / M.obrot); let dk = q.kurs - lecacy; dk -= 2 * PI * floor(dk / (2 * PI) + .5); wy.kurs = lecacy + dk * f; wy.z = M.zNad + (POKLAD_LEWY.loze - M.zNad) * f; wy.ciag = .12 * (1 - f); return wy;
}
/** Statek z numeru modelu. */
export const statekParkingu = (nr) => STATKI_LEWA[nr];
