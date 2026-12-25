// PRZYLOTY I ODLOTY MAŁYCH STATKÓW (czyste, bez three). Miejsce statku jest funkcją czasu gry: bez zapisu stanu, bez losowania, po powrocie to samo.
//
// Każde „żywe” łoże parkingu (`loze` z `ruch: 1`, ok. 6%) ma własny statek z rozkładem o wspólnym okresie. Chwile są rozłożone równo, więc naraz leci
// najwyżej dziesięć statków przy jednym parkingu.
//
// DROGA omija wieże na brzegu. Z kosmosu statek leci prosto oknem nalotu (`parking.nalot` z układu, między dwiema wieżami), nad drogą z kosmosu skręca wzdłuż
// ringu, a przy swoim łożu drugi raz, w głąb parkingu, i siada pionowo. Odlot to ta sama droga od końca. Przyloty mają swoją połowę okna i swój pas drogi,
// odloty drugą połowę, drugi pas i 160 m więcej wysokości, więc krzyżują się tylko jedne nad drugimi. Do krawędzi pokładu wszystko jest prostopadłe do ringu i
// szlaki bram G zostają z boku (test). Poza miastami z wieżami okno jest naprzeciw środka parkingu.
//
// Czyta je obraz (`src/3d/lewa21/lewaStrona.js`) i ruch ringu (`ruchRingu21.js`, linia PARKING), bo w te statki można wlecieć.
import { POKLAD_LEWY, STATKI_LEWA } from './lewa21.js';

const M = Object.freeze({
  daleko: 16000, okno: 1200, zapas: 160,                                       // skąd leci [m, bok]; szerokość okna bez wież; tyle od jego brzegu do osi statku
  pas: Object.freeze([9200, 9480]), promien: 300,                              // pas drogi: przyloty, odloty; promień skrętów
  zDaleko: Object.freeze([250, 700]), zNad: Object.freeze([-700, -540]),       // wysokość na końcu okna i nad drogą
  v0: 480, vSkret: 110, vDroga: 160, vPlyta: 150, a: 12,                       // prędkości [m/s] i przyspieszenie [m/s²]
  obrot: 7, zawis: 1.5, naraz: 8
});
export const RUCH_PARKINGU = M;
const { min, max, abs, sqrt, sin, cos, acos, PI, floor } = Math, CWIARTKA = PI / 2;
const gladko = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * t * (t * (6 * t - 15) + 10));

/** Droga jednego lotu z okna (bok 16 000) nad łoże i jego rozkład: węzły [czas, droga, prędkość], między nimi stałe przyspieszenie. */
function tor(q, sK, nr) {
  const D = M.pas[nr], R = M.promien, d = q.s - sK, w = abs(d), kat = w >= 2 * R ? CWIARTKA : acos(1 - w / (2 * R)), wzdluz = max(0, w - 2 * R);      // blisko okna dwa skręty zlewają się w łagodne S
  const T = { sK, D, zwrot: d < 0 ? -1 : 1, kat, LA: M.daleko - D - R * sin(kat), LB: R * kat, LC: wzdluz, LE: D - R * sin(kat) - q.bok, wezly: null, ile: 0, czas: 0 }, t = [0, 0, M.v0];
  const jedz = (dl, v) => { if (dl < 1e-6) return; const n = t.length - 3, v0 = t[n + 2]; t.push(t[n] + 2 * dl / (v0 + v), t[n + 1] + dl, v); };
  /** Odcinek z rozpędem do `vMax` i hamowaniem do `v1`; krótki ma niższy szczyt. */
  const odcinek = (dl, v1, vMax) => { if (dl < 1e-6) return; const v0 = t[t.length - 1], szczyt = min(vMax, sqrt((v0 * v0 + v1 * v1) / 2 + M.a * dl)), a = max(0, szczyt * szczyt - v0 * v0) / (2 * M.a), b = max(0, szczyt * szczyt - v1 * v1) / (2 * M.a); jedz(a, szczyt); jedz(dl - a - b, szczyt); jedz(b, v1); };
  jedz(T.LA, M.vSkret); jedz(T.LB, M.vSkret); odcinek(T.LC, M.vSkret, M.vDroga); jedz(T.LB, M.vSkret); odcinek(T.LE, 0, M.vPlyta);
  T.wezly = Float64Array.from(t); T.ile = t.length / 3; T.czas = t[t.length - 3]; return T;
}
/** Droga po `u` sekundach lotu. */
function drogaPo(T, u) {
  const w = T.wezly; let i = 0; while (i < T.ile - 2 && u >= w[3 * i + 3]) i++;
  const t = min(u, w[3 * i + 3]) - w[3 * i], v0 = w[3 * i + 2], a = (w[3 * i + 5] - v0) / (w[3 * i + 3] - w[3 * i]); return w[3 * i + 1] + v0 * t + a * t * t / 2;
}
/** Miejsce i kurs po `x` metrach drogi → wy.s, wy.bok, wy.kurs (kierunek ku parkingowi). */
function miejsce(T, q, x, wy) {
  const R = M.promien, S = R * sin(T.kat); let r = x - T.LA;
  if (r <= 0) { wy.s = T.sK; wy.bok = M.daleko - x; wy.kurs = -CWIARTKA; return; }
  if (r < T.LB) { const f = r / R; wy.s = T.sK + T.zwrot * R * (1 - cos(f)); wy.bok = T.D + S - R * sin(f); wy.kurs = -CWIARTKA + T.zwrot * f; return; }
  r -= T.LB; if (r < T.LC) { wy.s = T.sK + T.zwrot * (R + r); wy.bok = T.D; wy.kurs = -CWIARTKA + T.zwrot * CWIARTKA; return; }
  r -= T.LC; if (r < T.LB) { const f = T.kat - r / R; wy.s = q.s - T.zwrot * R * (1 - cos(f)); wy.bok = T.D - S + R * sin(f); wy.kurs = -CWIARTKA + T.zwrot * f; return; }
  wy.s = q.s; wy.bok = T.D - S - min(r - T.LB, T.LE); wy.kurs = -CWIARTKA;
}

/** Żywe łoża parkingu `p` z układu `lewa`: → { okres, statki: [{ nr, s, bok, kurs, model, lakier, faza, tory: [przylot, odlot] }], okno: { s, szer } }. */
export function rozkladParkingu(lewa, p) {
  const statki = [], w = { s: 0, bok: 0, z: 0, kurs: 0, rzad: 0, zajete: 0, ruch: 0, model: 0, lakier: 0 }, srodek = (p.od + p.do) / 2, polowa = (p.do - p.od) / 2, okno = p.nalot ?? { s: srodek, szer: M.okno }; if (!p.przyloty) return { okres: 1, statki, okno };
  for (let i = 0; i < p.miejsca; i++) { lewa.loze(p.id, i, w); if (w.ruch) statki.push({ nr: i, s: w.s, bok: w.bok, kurs: w.kurs, model: w.model, lakier: w.lakier, faza: 0, tory: null }); }
  let najdluzej = 0; const rozrzut = max(0, okno.szer / 4 - M.zapas);
  for (const q of statki) { q.tory = [-1, 1].map((zn, nr) => tor(q, okno.s + zn * okno.szer / 4 + (q.s - srodek) / polowa * rozrzut, nr)); najdluzej = max(najdluzej, max(q.tory[0].czas, q.tory[1].czas) + M.obrot + M.zawis); }
  // kolejność przeplatana złotym podziałem: po sobie lecą statki z różnych końców parkingu
  const kol = statki.map((_, i) => i).sort((a, b) => ((a * .6180339887) % 1) - ((b * .6180339887) % 1)); kol.forEach((k, i) => { statki[k].faza = i / statki.length; });
  return { okres: max(260, statki.length * 2 * najdluzej / M.naraz), statki, okno };
}

/**
 * Statek `q` w chwili `czas` [s] → wy { jest, leci, s, bok, z (spód), kurs (0 z lotem, +π/2 ku kosmosowi), ciag 0…1 }.
 * Kolejność: przylot, postój (ok. 60% okresu), odlot, nieobecność.
 */
export function pozaStatku(R, q, czas, wy) {
  const T = R.okres, t = (czas / T + q.faza - floor(czas / T + q.faza)) * T, naLozu = M.obrot + M.zawis, lot0 = q.tory[0].czas + naLozu, lot1 = q.tory[1].czas + naLozu, postoj = (T - lot0 - lot1) * .62, koniec = lot0 + postoj + lot1;
  wy.jest = 1; wy.leci = 0; wy.s = q.s; wy.bok = q.bok; wy.z = POKLAD_LEWY.loze; wy.kurs = q.kurs; wy.ciag = 0;
  if (t >= koniec) { wy.jest = 0; return wy; }
  if (t >= lot0 && t < lot0 + postoj) return wy;
  // odlot to ten sam lot od końca, drugą połową okna i wyżej; dziób zawsze w stronę ruchu
  const odlot = t >= lot0, nr = odlot ? 1 : 0, u = odlot ? koniec - t : t, L = q.tory[nr], zNad = M.zNad[nr]; wy.leci = 1;
  if (u < L.czas) {
    const x = drogaPo(L, u), f = x / L.LA; miejsce(L, q, x, wy); wy.z = M.zDaleko[nr] + (zNad - M.zDaleko[nr]) * gladko(min(1, f * 1.08)); wy.ciag = odlot ? (f < 1 ? 1 - .55 * f : .4) : f < 1 ? .18 : .12;
    if (odlot) wy.kurs += PI; if (wy.kurs > PI) wy.kurs -= 2 * PI; return wy;
  }
  const lecacy = odlot ? CWIARTKA : -CWIARTKA, f = gladko((u - L.czas) / M.obrot); let dk = q.kurs - lecacy; dk -= 2 * PI * floor(dk / (2 * PI) + .5);
  wy.kurs = lecacy + dk * f; wy.z = zNad + (POKLAD_LEWY.loze - zNad) * f; wy.ciag = .12 * (1 - f); return wy;
}
/** Statek z numeru modelu. */
export const statekParkingu = (nr) => STATKI_LEWA[nr];
