// PRZEŚWIT OKA W RINGU (czyste: bez three, DOM i okna): ile metrów ma kamera do najbliższej ściany, stropu, budynku i gruntu.
// TYMCZASOWE: zastąpi to wspólne pole brył ringu (`odstep(luk, bok, z)` z umowy kolizji). Reżyser kadru pyta tylko tędy, więc podmiana to ten plik.
//
//   const P = utworzPrzeswit(uklad, { dworce: dworce21(o) });
//   P.oka(luk, bok, z)     metry, najwyżej PRZESWIT_MAX; w bryle wartość ujemna. Bliska płaszczyzna rzutu sięga przed oko, więc zapas dolicza wołający.
//   P.T[0…2] = …; P.licz() wynik w P.T[3]: to samo bez liczby na stercie (gorąca pętla)
//   P.wolne(A, B)          czy z A = [luk, bok, z] widać B: marsz po odcinku w planie ringu z krzywizną
//
// Współrzędne: `luk` [m] po osi kanału od R01 w kierunku lotu, `bok` od osi kanału (+ kosmos, − miasto), z jak w grze.
//
// Z CZEGO SIĘ LICZY. Modele ringu to KOLUMNY z `kadrRinguDane.json` (`scripts/kadr-ringu-dane.mjs`): na oczko 236 × 118 m wysokość pełnego dołu oraz
// spód i wierzch tego, co wisi wyżej. Przejazd pod dachem jest więc wolny, a wnętrze budynku pełne. Do tego hala C z brył układu, dworce z
// `wymiary.json`, miasto z najwyższym domem w oczku 256 × 128 m na zagiętym tarasie, a Palma Nova z pola `bryly.bin`, gruntu, murów Zapadliska i kapsuł źródła Welonu (nad dużą Ziemią).
// Na torze szybkiego ruchu wolna jest skrajnia toru. Wynik jest ostrożny: bywa mniejszy niż w rzeczywistości o rozmiar oczka, większy nie
// (sprawdza to test na prawdziwych trójkątach). NIE ZNA rzeczy ruchomych (statki w kanale i przy molu, składy, gondole Koła), belki wielkiej kolejki,
// drzew i latarń, a między rusztowaniami toru w przerwie poza skrajnią zawsze mówi 0.
import DANE from './kadrRinguDane.json' with { type: 'json' };
import { PLAN_TN, miejsceKorony21, rozwiniecie21, zgiecie21 } from '../../game/ringStocznia/dzielnice21.js';
import { lukBramy21, najblizszaBrama21, poleBramy21, sektorBramy21 } from '../../game/ringStocznia/bramy21.js';
import { CO_LEWA, MODULY_LEWA, lewaOrbity21 } from '../../game/ringStocznia/lewa21.js';
import { brzegOrbity21 } from '../../game/ringStocznia/brzeg21.js';
import { licoKadluba21, licoPlyty21 } from '../../game/ringStocznia/bryly21/lico21.js';
import { Wieze21 } from '../../game/ringStocznia/bryly21/mur21.js';
import { ODCINEK_WYSP, pasDomow21 } from '../../game/ringStocznia/wyspy21.js';
import { sektorWPrzerwie21 } from '../../game/tor21/przerwa21.js';
import { SKRAJNIA_TORU, Z_TORU, utworzTrase21 } from '../../game/tor21/trasa21.js';
import { Y_POWROTU } from '../../game/tor21/obwod21.js';
import { WYMIARY_DWORCA } from '../../game/dworzec21/miejsca21.js';
import { maZrodloWelonu, utworzOdZrodla } from '../../game/miastoB/welon.js';

/** Dalej nie szukamy: tyle miejsca wystarcza każdemu ruchowi kamery. */
export const PRZESWIT_MAX = 800;
const Z0 = -2840, NIC = 1e6, PRZOD_TYL = PLAN_TN.pancerz + 192;
const { brzeg: BRZEG, poziom: POZIOM, zalom: ZALOM, dlugoscLuku: DL_LUKU, W: SZER, pancerz: PANCERZ, zaplecze: ZAPLECZE } = PLAN_TN;
/** Kadłub ringu: pokład, dno kanału, spód (do niego jest pełno pod miastem). */
const POKLAD = -842, DNO = -2640, SPOD = -5650, SPOD_TORU = -6100;
/** Niskie rzeczy na lewym pokładzie, wszędzie tak samo [bok od, do, wierzch]: keja na krawędzi kanału i parkingi ze statkami. Wyższe (hala i znak stacji, portale, maszty, pawilony) mają własne pudła z układu. */
const KEJA = Object.freeze([1326, 1950, -560]), PARKINGI = Object.freeze([5200, -690]), WYSOKIE_LEWA = Object.freeze(['hala', 'hala-czolo', 'znak-stacji', 'portal-zjazdu', 'maszt', 'pawilon-a', 'pawilon-b', 'wieza-nadzoru', 'Warsztat']);
/** Lico kadłuba przy pełnym brzegu i ile przed lico wystają ramy i maszyny muru. */
const LICO = 11800, MASZYNY = 420;
/** Statek na zajętej pochylni sięga trochę ponad płaszczyznę gry. */
const NA_POCHYLNI = Object.freeze({ polowa: 260, od: 2000, do: 3800, z: 80 });
/** Mały ring przy dawnej Ziemi: miasto za kanałem ma inny plan, więc kamera trzyma się ponad nim. */
const MIASTO_MALEGO = 900;
/** Bastiony Zapadliska wystają nad kanał do ok. 1,1 km przed krawędź miasta: do tego miejsca od osi kanału trzeba o nie pytać. */
const NAD_KANALEM = -260;

const zBase64 = (t) => { const s = atob(t), b = new Uint8Array(s.length); for (let i = 0; i < b.length; i++) b[i] = s.charCodeAt(i); return b; };
/** Zapis z prążkami → { x0, dx, nx, y0, dy, ny, dol, sufit, dach }; brak sufitu i dach ponad siatką = NIC. */
function rozpakuj(q) {
  const b = zBase64(q.dane), n = q.nx * q.ny, T = new Float32Array(3 * n);
  for (let i = 0, k = 0; i < b.length; i += 2) { T.fill(Z0 + b[i + 1] * q.dz, k, k + b[i]); k += b[i]; }
  for (let i = n; i < 3 * n; i++) if (T[i] >= q.szczyt) T[i] = NIC;
  return { x0: q.x0, dx: q.dx, nx: q.nx, y0: q.y0, dy: q.dy, ny: q.ny, dol: T.subarray(0, n), sufit: T.subarray(n, 2 * n), dach: T.subarray(2 * n) };
}
let _kolumny = null;
const kolumny = () => (_kolumny ??= Object.fromEntries(Object.entries(DANE.kolumny).map(([n, q]) => [n, rozpakuj(q)])));
let _dachy = null;
const dachy = () => { if (!_dachy) { const Q = DANE.zabudowa, b = zBase64(Q.dane), h = new Uint8Array(Q.ns * Q.nt); for (let i = 0, k = 0; i < b.length; i += 2) { h.fill(b[i + 1], k, k + b[i]); k += b[i]; } _dachy = { ns: Q.ns, nt: Q.nt, oczko: Q.oczko, krok: Q.krok, h }; } return _dachy; };

/** Kolumny z prostopadłościanów w osiach miejsca: { x, y — środek, dx, dy — połowy, kat, z0, z1 }. */
export function kolumnyZBryl(bryly, x0, nx, y0, ny, dx = 236.5, dy = 118.25) {
  const n = nx * ny, K = { x0, dx, nx, y0, dy, ny, dol: new Float32Array(n).fill(-NIC), sufit: new Float32Array(n).fill(NIC), dach: new Float32Array(n).fill(NIC) }, w = Array.from({ length: n }, () => []);
  for (const b of bryly) {
    const c = Math.abs(Math.cos(b.kat)), s = Math.abs(Math.sin(b.kat)), rx = b.dx * c + b.dy * s, ry = b.dx * s + b.dy * c;
    const i0 = Math.max(0, Math.floor((b.x - rx - x0) / dx + .02)), i1 = Math.min(nx - 1, Math.ceil((b.x + rx - x0) / dx - .02) - 1), j0 = Math.max(0, Math.floor((b.y - ry - y0) / dy + .02)), j1 = Math.min(ny - 1, Math.ceil((b.y + ry - y0) / dy - .02) - 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) w[i + nx * j].push(b.z0, b.z1);
  }
  for (let k = 0; k < n; k++) {
    // odcinki pełne posklejane od dołu; wolny jest ten, w którym leży płaszczyzna lotu, a gdy tam pełno — pierwszy nad nią
    const q = w[k], o = []; for (let i = 0; i < q.length; i += 2) o.push([q[i], q[i + 1]]); o.sort((a, b) => a[0] - b[0]);
    const r = []; for (const [a, b] of o) { const l = r[r.length - 1]; if (l && a < l[1] + 120) l[1] = Math.max(l[1], b); else r.push([a, b]); }
    for (const [a, b] of r) if (a <= 0) K.dol[k] = Math.max(K.dol[k], b); else if (K.sufit[k] === NIC) { K.sufit[k] = a; K.dach[k] = b; } else K.dach[k] = b;
  }
  return K;
}

/** `dworce` — lista z `dworce21`, gdy dworce są włączone; `rozjazdy` — pas powrotny toru. */
export function utworzPrzeswit(uklad, { dworce = [], rozjazdy = false } = {}) {
  const o = uklad.droga?.orbita ?? null, K = kolumny(), D = dachy(), port = uklad.punkty.porty, r01 = port.find((p) => p.id === 'R01');
  const r = uklad.rim + uklad.droga.przekroj.os, kat = o ? o.kat : r01.kurs + Math.PI / 2, obwod = 2 * Math.PI * r, montaz = uklad.droga.montaz ?? null, pola = montaz?.pola;
  const zawin = (a) => a - obwod * Math.round(a / obwod), lukKursu = (k) => zawin((kat - k - Math.PI / 2) * r);
  /** T: 0 luk, 1 bok, 2 z, 3 wynik; dalej argumenty wewnętrznych funkcji (liczba podana wprost ląduje w V8 na stercie): 4 x, 5 y, 6 z miejscowe, 7 skala. */
  const T = new Float64Array(8), krok = o ? o.krok : 1892, u = o ? rozwiniecie21(o) : null, B = o?.miastoB ?? null, liczba = o ? o.liczba : 0;

  // ── Nad dużą Ziemią miasto stoi na płaskich wyspach: krawędź kadłuba i płyty, a w kolumnach planu głębokości [od, do], między którymi mogą stać domy ──
  const kadlub = u?.plaski ? licoKadluba21(o, PRZESWIT_MAX) : null, plyta = kadlub !== null ? licoPlyty21(o, PRZESWIT_MAX) : null;

  // ── Budowle z własnym planem: porty, hala C, dworce, czoła miast ──
  const strefy = [];      // { K, luk, od, do }
  const strefa = (k, luk) => strefy.push({ K: k, luk, od: k.x0 - PRZESWIT_MAX, do: k.x0 + k.nx * k.dx + PRZESWIT_MAX });
  for (const p of port) strefa(K[p.id], lukKursu(p.kurs));
  const h = uklad.punkty.srodek, M = uklad.wymiary, ch = Math.cos(h.kurs), sh = Math.sin(h.kurs), sagitta = Math.sqrt((h.x - uklad.srodekRingu.x) ** 2 + (h.y - uklad.srodekRingu.y) ** 2) - r;
  const bryly = []; for (const b of uklad.bryly) if (b.kolizja) { const x = b.x - h.x, y = b.y - h.y; bryly.push({ x: x * ch + y * sh, y: y * ch - x * sh + sagitta, dx: b.sx, dy: b.sy, kat: b.yaw - h.kurs, z0: b.z - b.sz, z1: b.z + b.sz }); }
  // portal elewacji C01 / C02 wystaje przed halę o ok. 1 km i ma to samo światło co brama
  const nxH = 2 * Math.ceil((M.dlugosc / 2 + M.gruboscBramy + 1050) / 236.5), KH = kolumnyZBryl(bryly, -nxH / 2 * 236.5, nxH, -5500, Math.ceil((M.doBramy + 6400) / 118.25));
  const kon = Math.floor((M.dlugosc / 2 + 200) / 236.5); for (let j = 0; j < KH.ny; j++) for (let i = 0; i < nxH; i++) { const c = i - nxH / 2 + .5; if (Math.abs(c) > kon + 1) { const z = nxH / 2 + (c < 0 ? -kon - 1 : kon) + KH.nx * j, k = i + KH.nx * j; KH.dol[k] = Math.max(KH.dol[k], KH.dol[z]); KH.sufit[k] = KH.sufit[z]; KH.dach[k] = KH.dach[z]; } }
  const lukHali = lukKursu(h.kurs); strefa(KH, lukHali);
  const lukM03 = o ? o.przeladunek : NaN, W = WYMIARY_DWORCA, wDworcu = [];
  for (const d of dworce) if (d.rodzaj === 'sciana') {
    const a = [], x = d.dl / 2, box = (b, g0, g1, z1) => a.push({ x: 0, y: b * (g0 + g1) / 2, dx: x, dy: (g1 - g0) / 2, kat: 0, z0: SPOD, z1 });
    for (const b of d.brzegi) {
      box(b, W.wieza.lico, W.taras.g0, W.wieza.szczyt + 40);
      if (b < 0) box(b, W.taras.g0, W.taras.g1 + 20, W.taras.z1 + 160); else { box(b, W.taras.g0, W.molo.g0, W.hala.wezglowie + W.hala.strzalka + 20); box(b, W.molo.g0, W.molo.g1, W.molo.z + 640); box(b, W.molo.g1, 8050, W.molo.z + 100); }
    }
    const ny = 2 * Math.ceil(8050 / 118.25), k = kolumnyZBryl(a, -x, 1, -ny / 2 * 118.25, ny, d.dl); strefa(k, (d.od + d.do) / 2); wDworcu.push([d.przesla[0], d.przesla[1], d.brzegi.includes(-1), d.brzegi.includes(1)]);
  }
  const trasa = o?.przerwa ? utworzTrase21(o, { rozjazdy }) : null;
  if (trasa) { strefa(K.brama, trasa.sA); strefa(K.klif, trasa.sB); }
  const wierzch = DANE.wierzchToru;
  const malyDom = o ? null : MIASTO_MALEGO;

  // ── Rysunek jednej siatki kolumn: T[4], T[5] — miejsce w jej osiach; poprawia T[3] ──
  function siatka(k, j0, j1) {
    const x = T[4], y = T[5], z = T[2], dx = k.dx, dy = k.dy, nx = k.nx; let naj = T[3];
    const zasieg = Math.max(naj, 0) + 1; j0 = Math.max(j0, Math.floor((y - zasieg - k.y0) / dy)); j1 = Math.min(j1, Math.floor((y + zasieg - k.y0) / dy));
    const i0 = Math.max(0, Math.floor((x - zasieg - k.x0) / dx)), i1 = Math.min(nx - 1, Math.floor((x + zasieg - k.x0) / dx));
    for (let j = j0; j <= j1; j++) {
      const a = k.y0 + j * dy, ey = y < a ? a - y : y > a + dy ? y - a - dy : 0;
      if (ey >= naj && naj >= 0) continue;
      for (let i = i0; i <= i1; i++) {
        const b = k.x0 + i * dx, ex = x < b ? b - x : x > b + dx ? x - b - dx : 0, r2 = ex * ex + ey * ey;
        if (naj >= 0 ? r2 >= naj * naj : r2 > 0) continue;
        const q = i + nx * j, dol = k.dol[q], suf = k.sufit[q];
        if (r2 === 0 && z < dol) { naj = Math.min(naj, z - dol); continue; }
        if (naj < 0) { if (z > suf && z < k.dach[q]) naj = Math.min(naj, Math.max(suf - z, z - k.dach[q])); continue; }
        const e = z > dol ? z - dol : 0, d2 = r2 + e * e; if (d2 < naj * naj) naj = Math.sqrt(d2);
        if (suf < NIC) {
          const dach = k.dach[q], g = z < suf ? suf - z : z > dach ? z - dach : 0;
          if (r2 === 0 && g === 0) naj = Math.max(suf - z, z - dach); else { const f2 = r2 + g * g; if (f2 < naj * naj) naj = Math.sqrt(f2); }
        }
      }
    }
    T[3] = naj;
  }
  /** Prostokąt w przekroju: bok od y0 do y1, wierzch z1 (dół pełny). */
  function polka(y0, y1, z1) {
    const y = T[1], z = T[2], a = y < y0 ? y0 - y : y > y1 ? y - y1 : 0, b = z > z1 ? z - z1 : 0;
    if (a === 0 && b === 0) { T[3] = Math.min(T[3], z - z1); return; }
    const d = Math.sqrt(a * a + b * b); if (d < T[3]) T[3] = d;
  }

  /** Pokład od strony lądu: jak `polka`, ale z krawędzią kadłuba, która biegnie skosami. */
  function pokladWyspy() {
    const y = T[1], z = T[2], q = kadlub.Q; q[0] = T[0]; q[1] = y; kadlub.czytaj();
    const a = y > -1655 ? y + 1655 : q[2] > 0 ? q[2] : 0, b = z > POKLAD ? z - POKLAD : 0;
    if (a === 0 && b === 0) { T[3] = Math.min(T[3], z - POKLAD); return; }
    const d = Math.sqrt(a * a + b * b); if (d < T[3]) T[3] = d;
  }

  // ── Lewa strona: pudła wysokich modułów z układu, po pięć liczb [łuk od, do, bok od, do, wierzch], i skąd zacząć szukać w danym przęśle ──
  const lewa = o ? lewaOrbity21(o) : null, wL = { co: 0, dok: 0, rzedy: 0, kolej: 0, przeszkoda: 0 }, pudla = [], L0 = -32, L1 = 162;
  if (lewa) for (let i = L0; i < L1; i++) lewa.moduly(i, (id, s, odmiana, zwrot, bok, dl) => {
    if (!WYSOKIE_LEWA.includes(id) || id === 'Warsztat' && !montaz.obecny(montaz.adres(i, pola.zaklad))) return; const m = MODULY_LEWA[id], y = m.os === 'bok' ? 0 : bok; pudla.push([s - dl / 2, s + dl / 2, m.bok[0] + y, m.bok[1] + y, m.z[1]]);
  });
  pudla.sort((a, b) => a[0] - b[0]); const PUD = Float64Array.from(pudla.flat()), OD_P = new Int32Array(L1 - L0 + 1), najdluzsze = pudla.reduce((a, q) => Math.max(a, q[1] - q[0]), 0);
  for (let i = L0; i <= L1; i++) { let k = 0; while (k < pudla.length && pudla[k][0] < i * krok - najdluzsze - PRZESWIT_MAX) k++; OD_P[i - L0] = k; }
  /** Pudła wysokich modułów przy oku: pełne od pokładu do wierzchu. */
  function moduly() {
    const l = T[0], y = T[1], z = T[2], i = Math.floor(l / krok) - L0; if (i < 0 || i > L1 - L0) return;
    for (let k = 5 * OD_P[i]; k < PUD.length && PUD[k] < l + PRZESWIT_MAX; k += 5) {
      const a = l < PUD[k] ? PUD[k] - l : l > PUD[k + 1] ? l - PUD[k + 1] : 0, b = y < PUD[k + 2] ? PUD[k + 2] - y : y > PUD[k + 3] ? y - PUD[k + 3] : 0, c = z > PUD[k + 4] ? z - PUD[k + 4] : 0;
      const d = a === 0 && b === 0 && c === 0 ? z - PUD[k + 4] : Math.sqrt(a * a + b * b + c * c); if (d < T[3]) T[3] = d;
    }
  }

  // ── Brzeg miasta przy starcie: pokład i mur tak szerokie, jak każe `brzeg21.js`, i wieże ──
  const brzeg = o?.przerwa ? brzegOrbity21(o) : null, wieze = brzeg !== null && brzeg.miasta.length > 0 ? new Wieze21(o, 1, PRZESWIT_MAX) : null, QW = new Float64Array(8);
  /** Na granicach połówek przęseł: bok krawędzi pokładu i bok lica. */
  const KRAJ = brzeg === null ? [] : brzeg.miasta.map((m) => ({ od: 2 * m.od, n: m.W.length - 1, W: Float64Array.from(m.W), lico: Float64Array.from(m.W, (_, h) => brzeg.lico((m.od + h / 2) * krok)) }));
  /** Jak `polka`, ale z krawędzią od kosmosu, która biegnie skosami: odległość od niej liczy się w planie, prostopadle. `ktora` 0 — krawędź pokładu, 1 — lico z tym, co z niego wystaje. */
  function poklad(y0, z1, ktora) {
    const x = T[0] / krok * 2, y = T[1], z = T[2]; let m = null; for (let i = 0; i < KRAJ.length; i++) { const v = x - KRAJ[i].od; if (v > 0 && v < KRAJ[i].n) { m = KRAJ[i]; break; } }
    if (m === null) { polka(y0, ktora ? LICO : 10600, z1); return; }
    const B = ktora ? m.lico : m.W, v = x - m.od, h = v | 0, pol = krok / 2; let a = y < y0 ? y0 - y : 0;
    if (y > B[h] + (B[h + 1] - B[h]) * (v - h)) {
      a = 1e18; for (let i = Math.max(0, h - 1); i <= h + 1 && i < m.n; i++) { const db = B[i + 1] - B[i], u = (v - i) * pol, w = y - B[i]; let t = (u * pol + w * db) / (pol * pol + db * db); t = t < 0 ? 0 : t > 1 ? 1 : t; const p = u - t * pol, q = w - t * db; a = Math.min(a, p * p + q * q); }
      a = Math.sqrt(a); if (ktora) a = Math.max(0, a - MASZYNY);
    }
    const b = z > z1 ? z - z1 : 0; if (a === 0 && b === 0) { T[3] = Math.min(T[3], z - z1); return; } const d = Math.sqrt(a * a + b * b); if (d < T[3]) T[3] = d;
  }
  /** Baszty i kule w ruchu, tym samym wzorem co w polu ścian. */
  function wiezeMuru() { QW[0] = T[0]; QW[1] = T[1]; QW[2] = T[2]; QW[3] = T[3]; wieze.zbierz(QW); T[3] = QW[3]; }

  /** Pokład od strony kosmosu z tym, co na nim niskie i wysokie. */
  function lewyPoklad() {
    const y = T[1]; poklad(1655, POKLAD, 1);
    if (y < KEJA[1] + PRZESWIT_MAX) polka(KEJA[0], KEJA[1], KEJA[2]);
    if (y > PARKINGI[0] - PRZESWIT_MAX) poklad(PARKINGI[0], PARKINGI[1], 0);
    if (PUD.length) moduly();
  }

  // ── Zwykłe przęsła: krawędź, pasaż i doki tam, gdzie stoją ──
  const NK = K.krawedz.ny, NP = K.pasaz.ny, NZ = K.pochylnia.ny;
  function przesla() {
    const l = T[0], k0 = Math.floor((l - PRZESWIT_MAX) / krok), k1 = Math.floor((l + PRZESWIT_MAX) / krok), y = T[1];
    for (let k = k0; k <= k1; k++) {
      const i = k - liczba * Math.floor(k / liczba + .5); if (o.przerwa && sektorWPrzerwie21(o, i)) continue;
      const s = (i + .5) * krok; let miasto = true, kosmos = true;
      for (let q = 0; q < wDworcu.length; q++) { const w = wDworcu[q]; if (i >= w[0] && i < w[1]) { if (w[2]) miasto = false; if (w[3]) kosmos = false; } }
      const hala = Math.abs(s - o.hala) < 9100, port1 = s > -9460 && s < 17974;
      T[4] = l - (k + .5) * krok; T[5] = y;
      if (!hala && !port1 && y > -2500 && y < 2500) {
        const bezSciany = !miasto || (B !== null && B.bezMiejsca(montaz.adres(i, pola.zebra + 1)));
        siatka(K.krawedz, bezSciany ? NK >> 1 : 0, kosmos ? NK - 1 : (NK >> 1) - 1);
      }
      if (miasto && y < -800 && y > -3100 && montaz.obecny(montaz.adres(i, pola.pasaz)) && !(i > -5 && i < 10) && !(i > 21 && i < 31)) siatka(K.pasaz, 0, NP - 1);
      if (y > 800 && y < 9100) {
        const q = lewa.przeslo(i, wL);
        if (q.co === CO_LEWA.dok && montaz.obecny(montaz.adres(i, pola.zaklad))) {
          siatka(K.pochylnia, 0, NZ - 1);
          if (q.dok === 2) { const x = T[4], a = Math.max(0, Math.abs(x) - NA_POCHYLNI.polowa); if (a < T[3]) { const b = y < NA_POCHYLNI.od ? NA_POCHYLNI.od - y : y > NA_POCHYLNI.do ? y - NA_POCHYLNI.do : 0, c = Math.max(0, T[2] - NA_POCHYLNI.z), d = Math.sqrt(a * a + b * b + c * c); if (d < T[3]) T[3] = d || T[2] - NA_POCHYLNI.z; } }
        }
      }
    }
  }
  function brama() {
    const l = T[0], y = T[1]; if (y < 500 || y > 16000) return;
    const i = najblizszaBrama21(o, l), dl = l - lukBramy21(o, i); if (Math.abs(dl) > 2838 + PRZESWIT_MAX) return;
    const k = sektorBramy21(o, i); if (poleBramy21(o, k) <= 0 || !montaz.obecny(montaz.adres(k, pola.zaklad))) return;
    T[4] = dl; T[5] = y; siatka(K.bramaG, 0, K.bramaG.ny - 1);
  }

  // ── Miasto na tarasie: miejsce w rozwinięciu (t, h), najwyższe domy w oczkach, nawis dachu ──
  /** Zgięcie tarasu co pół przęsła (między próbkami ściana miasta myli się o najwyżej 5 m): `zgiecie21` w każdym pytaniu kosztuje. */
  const zgiecia = o ? Float32Array.from({ length: 2 * liczba + 2 }, (_, i) => zgiecie21(u, i * krok / 2)) : null;
  /** Zespoły, nad którymi stoi pałac Korony: na tym kawałku dachu nie ma domów, tylko on sam (`metropolia21.js: gornyTaras`). */
  const korony = u ? Uint8Array.from({ length: u.zespoly }, (_, i) => +miejsceKorony21(u, i * u.zespol)) : null, KOR_ = DANE.pudla.Korona;
  const okres = u?.okres ?? 1, ns = D.ns, nt = D.nt, oS = okres / ns, oT = D.oczko;
  /** Wyspy: [od, do] domów w kolumnie planu, z zapasem na dom z sąsiedniej. Kwartały odrzucone na brzegu wyspy liczą się tak, jakby stały. */
  const kolOd = Math.floor(ODCINEK_WYSP[0] / oS), DOMY = plyta === null ? null : new Float32Array(2 * Math.ceil((ODCINEK_WYSP[1] - ODCINEK_WYSP[0]) / oS));
  if (DOMY !== null) for (let i = 0, w = [0, 0]; i < DOMY.length / 2; i++) for (let q = -1; q <= 5; q++) {
    pasDomow21(o, (kolOd + i + q / 4) * oS, w); if (w[1] === 0) continue;
    DOMY[2 * i] = DOMY[2 * i + 1] === 0 ? w[0] : Math.min(DOMY[2 * i], w[0]); DOMY[2 * i + 1] = Math.max(DOMY[2 * i + 1], w[1]);
  }
  /** T[4] — łuk, T[5] — t w głąb tarasu, T[6] — wysokość nad gruntem, T[7] — skrócenie t na zagięciu. */
  function domy(naDachu) {
    const s = T[4], t = T[5], h = T[6], skalaT = T[7]; let naj = T[3]; const i0 = Math.floor((s - naj) / oS), i1 = Math.floor((s + naj) / oS), j0 = Math.max(0, Math.floor((t - naj / skalaT) / oT)), j1 = Math.min(nt - 1, Math.floor((t + naj / skalaT) / oT)), G = B?.uklad.granica ?? null, ns0 = B ? B.uklad.s0 : 0;
    for (let i = i0; i <= i1; i++) {
      const ex = s < i * oS ? i * oS - s : s > (i + 1) * oS ? s - (i + 1) * oS : 0, m = i - ns * Math.floor(i / ns), sr = (i + .5) * oS, x = B && !naDachu ? sr - ns0 - obwod * Math.round((sr - ns0) / obwod) : NaN;
      const p = sr / krok - liczba * Math.floor(sr / obwod + .5), wPorcie = (p > -5 && p < 10) || (p > 21 && p < 31);
      if (o.przerwa && sektorWPrzerwie21(o, Math.floor(p))) continue;
      let od = 0, koniec = SZER;
      if (DOMY !== null) { const k = 2 * (i - kolOd); if (k < 0 || k >= DOMY.length || DOMY[k + 1] === 0) continue; od = DOMY[k]; koniec = DOMY[k + 1]; }
      for (let j = j0; j <= j1; j++) {
        const H = D.h[m + ns * j] * D.krok; if (H === 0 || (!naDachu && wPorcie && j * oT < ZAPLECZE)) continue;
        if (j * oT >= koniec || (j + 1) * oT <= od) continue;
        const ey = (t < j * oT ? j * oT - t : t > (j + 1) * oT ? t - (j + 1) * oT : 0) * skalaT, r2 = ex * ex + ey * ey; if (r2 >= naj * naj) continue;
        if (G !== null && x > G.x0 && x < G.x0 + (G.nx - 1) * G.oczko && G.maska[Math.round((x - G.x0) / G.oczko) + G.nx * Math.min(G.ny - 1, Math.round((j + .5) * oT / G.oczko))]) continue;
        if (r2 === 0 && h < H) { T[3] = Math.max(-PRZESWIT_MAX, h - H); return; }
        const e = h > H ? h - H : 0, d = r2 + e * e; if (d < naj * naj) naj = Math.sqrt(d);
      }
    }
    T[3] = naj;
  }
  /** Dach tarasu: `q` — ułamek drogi od krawędzi nawisu do pancerza, `h` — wysokość nad dachem. Przy krawędzi stoją tylko loggie bulwaru. */
  function naDachu(l, q, h, przod) {
    if (h > 1600) return;
    const nr = Math.round(l / u.zespol), dl = Math.abs(l - nr * u.zespol), gleb = PRZOD_TYL - przod, pod = korony[nr - u.zespoly * Math.floor(nr / u.zespoly)] === 1 && dl < 1320 + PRZESWIT_MAX;
    if (q < .058) { const e = Math.max(0, h - 258); if (e < T[3]) T[3] = e; }
    if (pod) { const a = Math.max(0, dl - KOR_[3]), b = Math.max(0, Math.abs((q - .126) * gleb) - KOR_[4]), c = Math.max(0, h - KOR_[5]), d = Math.sqrt(a * a + b * b + c * c); if (d < T[3]) T[3] = d; }
    if (q >= .058 && !(pod && dl < 1320 && q < .202)) { T[4] = l + .29 * okres; T[5] = (q * .47 + .044) * SZER; T[6] = h; T[7] = 1; domy(true); }
  }
  function miasto() {
    const l = T[0], y = T[1], z = T[2]; if (y > BRZEG + PRZESWIT_MAX) { if (B !== null && y < NAD_KANALEM) palma(); return; }
    if (z < SPOD) { T[3] = Math.min(T[3], SPOD - z); return; }
    const p = l / krok, q = 2 * (p - liczba * Math.floor(p / liczba)), i = q | 0, f = zgiecia[i] + (zgiecia[i + 1] - zgiecia[i]) * (q - i), k = f * (Math.PI / 2 / DL_LUKU);
    // Palma Nova na tym łuku: dawny taras zostaje tylko poza jej granicą
    const wB = B !== null && palma();
    if (T[3] < 0) return;
    let t = BRZEG - y, h = z - POZIOM, sk = 1;
    if (plyta !== null) {
      if (wB) return;
      // płyta wyspy: od frontu przy kanale (w portach głębiej) do krawędzi nad lądem, z ulicami na wierzchu
      const Q = plyta.Q; Q[0] = l; Q[1] = y; plyta.czytaj(); const front = (p > -5 && p < 10) || (p > 21 && p < 31) ? ZAPLECZE - t : -t, a = Q[2] > front ? Q[2] : front;
      if (a < 0) { if (h < T[3]) T[3] = h; } else if (a < T[3]) { const d = h > 0 ? Math.sqrt(a * a + h * h) : a; if (d < T[3]) T[3] = d; }
      if (T[3] < 0 || Q[2] >= T[3]) return;
      T[4] = l; T[5] = t; T[6] = h; T[7] = 1; domy(false);
      return;
    }
    if (t > ZALOM && k > 1e-9) {
      const R = 1 / k, m = t - ZALOM, w = R - h, d = Math.sqrt(m * m + w * w), fi = Math.atan2(m, w), koniec = DL_LUKU * k;
      if (fi <= koniec && w > -m) { t = ZALOM + fi * R; h = R - d; sk = Math.max(.3, 1 - h * k); }
      else { const c = Math.cos(koniec), s = Math.sin(koniec), a = m - R * s, b = h - R * (1 - c); t = ZALOM + DL_LUKU + a * c + b * s; h = b * c - a * s; }
    }
    // dach tarasu nad zagiętym miastem
    const dl = SZER - ZALOM - DL_LUKU, c = Math.cos(DL_LUKU * k), s = Math.sin(DL_LUKU * k), sR = k > 1e-9 ? s / k : DL_LUKU, zR = k > 1e-9 ? (1 - c) / k : 0;
    const yK = BRZEG - ZALOM - sR - dl * c, zK = POZIOM + zR + dl * s, hD = .14 + .86 * f, okap = 3030 * Math.max(0, (f - .43) / .57) ** 2, przod = yK - 190 + .95 * okap, dach = zK + 844 * hD, spod = zK + 188 * hD;
    const eY = y > przod + 40 ? y - przod - 40 : y < PANCERZ ? PANCERZ - y : 0;
    if (eY < T[3]) {
      if (z >= spod) { const e = z > dach ? z - dach : 0; if (eY === 0 && e === 0) { T[3] = Math.max(spod - z, z - dach); return; } const d = Math.sqrt(eY * eY + e * e); if (d < T[3]) T[3] = d; if (y <= przod && f >= .829) naDachu(l, (y - przod) / (PANCERZ + 192 - przod), z - dach, przod); }
      else { const e = spod - z, d = Math.sqrt(eY * eY + e * e); if (d < T[3]) T[3] = d; }
    }
    if (T[3] < 0) return;
    T[4] = l; T[5] = t; T[6] = h; T[7] = sk;
    if (wB) { if (t < ZALOM) domy(false); return; }      // tuż za granicą Palma Nova stoją dawne domy
    if (y < PANCERZ) { const d = PANCERZ - y; if (z < dach && d < T[3]) T[3] = d; return; }
    if (t > SZER || (z >= dach && y <= przod)) return;      // nad dachem i ponad końcem ściany nie ma już gruntu
    if (t < 0) { const d = h > 0 ? Math.sqrt(t * t + h * h) : -t; if (d < T[3]) T[3] = d; } else if (h < T[3]) T[3] = h;
    if (T[3] < 0) return;
    domy(false);
  }

  /** Czy pod okiem jest otwór Zapadliska: tam pokładu ringu nie ma. */
  function nadZapadliskiem() {
    const l = T[0], y = T[1]; if (B === null || y > 0 || y < -5500) return false;
    const U = B.uklad, Z = U.dane.zapadlisko, d = l - U.s0 - Z.x, a = (d - obwod * Math.round(d / obwod)) / Z.a, b = Math.max(BRZEG - y - Z.g, 0) / Z.b;
    return a * a + b * b < 1;
  }
  const zrodlo = B !== null && maZrodloWelonu(o) ? utworzOdZrodla(DANE.palma.zrodlo.kapsuly) : null;
  // ── Palma Nova: grunt i woda z map, mury Zapadliska, budowle z pola odległości. True, gdy miejsce należy do niej ──
  function palma() {
    const l = T[0], y = T[1], z = T[2], U = B.uklad, d = l - U.s0 - U.X0, x = d - obwod * Math.round(d / obwod) + U.X0, Z = U.dane.zapadlisko, g = BRZEG - y, h = z - POZIOM; if (zrodlo !== null && g > 8000) { const Q = zrodlo.Q; Q[0] = x; Q[1] = g; Q[2] = h; Q[3] = T[3]; zrodlo.licz(); T[3] = Q[3]; }
    if (x < -2300 || x > 39500 || g > 12000) return false;
    const w = U.mapy, a = (x - Z.x) / Z.a, b = Math.max(g - Z.g, 0) / Z.b, q = Math.sqrt(a * a + b * b); let nalezy = false;
    if (q < 1 && g > -PRZESWIT_MAX) {
      const P = Z.pietra; let dno = P[0][1], mq = 1; for (let i = 1; i < P.length; i++) if (q < P[i][0]) dno = P[i][1];
      for (let i = P.length - 1; i > 0; i--) if (P[i - 1][1] > h) { mq = P[i][0]; break; }
      T[3] = Math.min(T[3], h - dno);
      if (h < U.dane.bulwar + 20 && g > Z.g) { const gx = a / Z.a, gg = b / Z.b, m = Math.sqrt(gx * gx + gg * gg); if (m > 1e-9) T[3] = Math.min(T[3], (mq - q) * q / m); }
      nalezy = true;
    } else if (g >= 0) {
      const G = U.granica, i = Math.round((x - w.x0) / w.krok), j = Math.round((g - w.g0) / w.krok);
      if (i > 0 && j > 0 && i < w.nx - 1 && j < w.ny - 1) {
        const k = j * w.nx + i, mi = G ? Math.round((x - G.x0) / G.oczko) : -1, mj = G ? Math.round(g / G.oczko) : 0;
        nalezy = (w.woda[k] & 16) !== 0 && (G === null || g > ZALOM || (mi >= 0 && mi < G.nx && mj < G.ny && G.maska[mj * G.nx + mi] === 1));
        // Na stoku ziemia jest bliżej w bok niż w dół. Krawędź Zapadliska to pion w dół, nie stok: tam liczy się sama wysokość.
        if (nalezy) { const s = q < 1.1 ? 1e9 : w.krok, gx = (w.grunt[k + 1] - w.grunt[k - 1]) * .05 / s, gg = (w.grunt[k + w.nx] - w.grunt[k - w.nx]) * .05 / s, e = (h - Math.max(w.grunt[k] * .1, w.woda[k] & 15 ? 14 : -1e9)) / Math.sqrt(1 + gx * gx + gg * gg); if (e < T[3]) T[3] = e; }
      }
    } else if (x > U.pas[0] && x < U.pas[1]) { const e = h - 40, p = g < -460 ? -460 - g : 0, c = e > 0 ? Math.sqrt(p * p + e * e) : p || e; if (c < T[3]) T[3] = c; }      // grobla przy kanale
    const F = U.bryly;
    if (F && T[3] >= 0) {
      const n = F.n, e = (x - F.od[0]) / F.oczko, przed = Math.max(0, F.od[1] - g), f = Math.max(0, (g - F.od[1]) / F.oczko), c = (h - F.od[2]) / F.oczko;
      if (e >= 0 && f >= 0 && c >= 0 && e < n[0] - 1 && f < n[1] - 1 && c < n[2] - 1) {
        const i = e | 0, j = f | 0, k = c | 0, p = e - i, v = f - j, m = c - k, sy = n[0], sz = sy * n[1], A = F.dane, t = i + sy * j + sz * k;
        const v0 = (A[t] * (1 - p) + A[t + 1] * p) * (1 - v) + (A[t + sy] * (1 - p) + A[t + sy + 1] * p) * v, v1 = (A[t + sz] * (1 - p) + A[t + sz + 1] * p) * (1 - v) + (A[t + sz + sy] * (1 - p) + A[t + sz + sy + 1] * p) * v, s = (v0 * (1 - m) + v1 * m) * F.krok, w2 = przed > 0 ? Math.max(przed, s - przed) : s;      // przed siatką: tyle na pewno dzieli od czegokolwiek w niej
        if (w2 < T[3]) T[3] = w2;
      }
    }
    return nalezy;
  }

  // ── Tor szybkiego ruchu: wolna skrajnia wokół osi lotu, poza nią budowle toru pod płaszczyzną gry ──
  // Liczby, nie pola zamrożonego obiektu: gdy inny moduł zmieni jego kształt, V8 w kółko porzuca zoptymalizowane `licz` i pytanie zostawia 1 kB śmieci.
  const _w = { z: 0, kat: 0 }, { bok: KOR_BOK, gora: KOR_GORA, dol: KOR_DOL } = SKRAJNIA_TORU;
  function korytarz(bok, zOsi) {
    const a = KOR_BOK - Math.abs(T[1] - bok), e = T[2] - zOsi, b = KOR_GORA - e, c = e - KOR_DOL;
    return a > 0 && b > 0 && c > 0 ? Math.min(a, b, c) : -1;
  }

  function licz() {
    const l = T[0] = zawin(T[0]), y = T[1], z = T[2]; T[3] = PRZESWIT_MAX;
    if (y > 16500 || y < PANCERZ - PRZESWIT_MAX || z > 11500 || z < SPOD_TORU - PRZESWIT_MAX) return;
    const wTorze = trasa !== null && o.przerwa !== null && sektorWPrzerwie21(o, Math.floor(l / krok));
    for (let i = 0; i < strefy.length; i++) {
      const S = strefy[i]; let x = zawin(l - S.luk); if (x < S.od || x > S.do) continue;
      let v = y; if (o === null && !(S.K === K.R01 && x > 9300)) { const a = x / r; x = (r + y) * Math.sin(a); v = (r + y) * Math.cos(a) - r; }      // mały ring: port jest prosty, a tunel R01 biegnie po łuku
      T[4] = x; T[5] = v; siatka(S.K, 0, S.K.ny - 1);
    }
    if (wTorze) {
      const n = Math.floor(l / krok) - wierzch.od, top = (wierzch.z[n] ?? -20) * wierzch.krok;
      if (z > top) T[3] = Math.min(T[3], z - top); else if (z < SPOD_TORU) T[3] = Math.min(T[3], SPOD_TORU - z); else if (y > -6500 && y < 4000) T[3] = Math.min(T[3], 0);
    } else if (o !== null) {
      if (z > -5600 || y > -PRZESWIT_MAX) {
        // dno kanału, pokład od strony kosmosu; ściany kanału dają przęsła i porty
        if (y > -1600 && y < 13300) { if (y < 1700) polka(-1190, 1190, DNO); if (y > 500) lewyPoklad(); }
        else if (y <= -1600 && !nadZapadliskiem()) { if (kadlub !== null) pokladWyspy(); else polka(-6100, -1655, POKLAD); }
        if (wieze !== null && y > 4600) wiezeMuru();
        przesla(); brama();
      }
      if (T[3] >= 0) miasto();
    } else {
      // mały ring: kanał, pokład i domy na nim
      polka(-1190, 1190, DNO); polka(-30000, -1540, -440); polka(-30000, -2100, malyDom); polka(1540, 9000, POKLAD);
    }
    // skrajnia toru jest wolna zawsze, także w otworze rampy i w tunelu pod kanałem
    if (trasa !== null && T[3] < KOR_GORA && l > trasa.sA - 6000 && l < trasa.sPustych) {
      if (y < KOR_BOK && y > -KOR_BOK) { trasa.os(l, _w); const d = korytarz(0, _w.z); if (d > T[3] && d > 0) T[3] = d; }
      else if (wTorze && rozjazdy) { const d = korytarz(Y_POWROTU, Z_TORU); if (d > T[3] && d > 0) T[3] = d; }
    }
  }

  /**
   * Czy odcinek z A do B (tablice [luk, bok, z]) jest wolny. Marsz po prostej w przestrzeni, więc krzywizna ringu działa sama. Zatrzymuje się `zapas`
   * metrów przed B: cel leży zwykle na ścianie własnej budowli. Wynik 0…1: jaka część drogi jest wolna.
   */
  function wolne(A, C, zapas = 150) {
    const da = zawin(C[0] - A[0]) / r, ra = r + A[1], rb = r + C[1], bx = rb * Math.sin(da), by = rb * Math.cos(da) - ra, bz = C[2] - A[2], dl = Math.sqrt(bx * bx + by * by + bz * bz), koniec = dl - zapas;
    let q = 0;
    for (let n = 0; n < 1500 && q < koniec; n++) {
      const f = q / dl, x = bx * f, yy = by * f + ra, d = Math.sqrt(x * x + yy * yy);
      T[0] = A[0] + Math.atan2(x, yy) * r; T[1] = d - r; T[2] = A[2] + bz * f; licz();
      if (T[3] < 4) return f;
      q += Math.max(12, T[3]);
    }
    return q < koniec ? q / dl : 1;
  }

  return Object.freeze({ T, licz, oka(luk, bok, z) { T[0] = luk; T[1] = bok; T[2] = z; licz(); return T[3]; }, wolne, r, kat, obwod, trasa });
}
