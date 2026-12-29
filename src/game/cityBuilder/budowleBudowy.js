// City builder — BUDOWLE OSOBNE (usługi i media: decyzja użytkownika 2026-12-07 „reszta kladzona jako osobne budynki,
// szpital, policja, straz pozarna”; 2026-12-09 „elektrownia — osobny budynek poza strefą, który dostarcza prąd”, „magazyn
// — osobny budynek, który odbiera towary OD strefy”). Gracz stawia budowlę pojedynczo: działka z całych oczek siatki
// (26 m), front (−y modelu) do drogi. Modele z paczki modelarza (umowa tn-1, `scripts/blender/budowle_osobne_tn.py`,
// pliki `tn-bo-<rodzaj>` w `dema/budynki-miasta/tn2/`).
// Czysty JS (przeglądarka i Node), bez three, DOM i Math.random.
//
// Model (rozstrzygnięcia sesji, nie decyzje użytkownika):
//  - stan: `stan.budowle` = [{ id, rodzaj, x, y, obrot }] (pole opcjonalne — brak = brak budowli, zapis wersji 6 bez
//    zmian), `stan.licznikBudowli` — numer następnego id; (x, y) — środek działki, obrót jak budynki stref: oś x modelu
//    wzdłuż frontu, +y w głąb działki (front −y w stronę drogi);
//  - DOSUNIĘCIE (`dopasujBudowle`): narzędzie szuka najbliższej drogi w gruncie, kładzie front działki na krawędzi
//    chodnika po stronie kursora (`ODSTEP`), środek wzdłuż drogi przyciąga do linii siatki (droga wzdłuż osi siatki) albo
//    co `KROK_WZDLUZ` m; bez drogi w zasięgu — brak miejsca (budowla musi mieć dojazd);
//  - KOLIZJE (`kolizjaBudowli`): działka nie wchodzi na korytarz drogi (oś ± pół szerokości), rondo, cokół cytadeli
//    ani inną budowlę; drogę przez budowlę (nowa, szersza klasa, rondo) odrzuca `problemyBudowli` w `wykonaj`;
//  - KOMÓRKI STREF pod budowlą znikają (`komorkiBudowy.js`: środek komórki w działce powiększonej o `ZAPAS_KOMOREK`,
//    podpis strony z budowlami w zasięgu), więc strefa przy niej zabudowuje się wokół; po zburzeniu komórki wracają puste;
//    buldożer klikiem w budowlę zdejmuje ją (polecenie 'usun'); maska lasu (`lasBudowy.js`) wycina las w działce;
//    budżet (`budzetBudowy.js`): koszt w `wartoscDrog` (migawka „przed” strony niesie `budowle`), utrzymanie w bilansie.
//
// MODELE: Claude na drugim komputerze usera z paczki zlecenia (`.tmp/paczka-budynki-tn/`, materiały Principled o nazwach
// ról); zwrot `oddanie.zip` → `scripts/blender/budowle_osobne_tn.py` (opis w nagłówku skryptu). Nowa budowla = folder
// w oddaniu, przebieg skryptu (`tylko=`), wpis w `BUDOWLE`; materiał spoza umowy paczki — wpis w `MAPA` skryptu.
// STRONA (`dema/budowa-miasta.js`): modele `budynki.dolozBudowleTn(MODELE_BUDOWLI)` na starcie (materiał tn-1, ten sam
// układ atrybutów — bez nowego pipeline'u), rekord partii z `model` wprost (`budowleObrazu`), druk linią od gruntu przy
// stopniowym wzroście (`DRUK_BUDOWLI_S`, bez drukarek), narzędzie „budowla” (panel `#g-budowle` z katalogu, taca paska
// „Budowle”), podgląd: działka na gruncie + duch bryły na wysokości dachu (moduł ducha drogi — widać go nad lasem); haki
// `__budowa.budowla(rodzaj, x, y)`, `__budowa.budowle()`. Testy `tests/cityBuilderBudowle.test.mjs`.
// OTWARTE (decyzje usera): budowla na wodzie planety (logika płaska — staje w rzece jak droga), rola w obiegu (prąd,
// towary, zasięg usług), ruch części `ruch_*` modeli (bramy, suwnice — dziś stoją).
import { polSzerokosci, SIATKA } from './katalogBudowy.js';
import { obrysCokolu } from './grafBudowy.js';
import { WPISY_PARKOW } from './parkiBudowy.js';
import { BUDOWLE_ROZRYWKI } from './rozrywkaLiczby.js';

const z = Object.freeze;
/**
 * Katalog budowli osobnych: nazwa w interfejsie, model (umowa tn-1), działka [m] (dl — wzdłuż frontu, gl — w głąb),
 * koszt budowy i utrzymanie na miesiąc [kr] (do strojenia razem z `BUDZET`), opis roli w mieście.
 */
export const BUDOWLE = z({
  'stacja-mediow': z({ nazwa: 'Stacja mediów', model: 'tn-bo-stacja-mediow', dl: 52, gl: 52, koszt: 60_000, utrzymanie: 600, rola: 'media', opis: 'węzeł wody, ścieków i prądu dla okolicy' }),
  elektrownia: z({ nazwa: 'Elektrownia', model: 'tn-bo-elektrownia', dl: 156, gl: 156, koszt: 650_000, utrzymanie: 4000, rola: 'media', opis: 'dostarcza prąd do stref' }),
  turbina: z({ nazwa: 'Turbina wiatrowa', model: 'tn-bo-turbina', dl: 78, gl: 78, koszt: 45_000, utrzymanie: 250, rola: 'media', opis: 'prąd z wiatru, najwięcej na wzgórzu' }),
  'mala-elektrownia': z({ nazwa: 'Mała elektrownia', model: 'tn-bo-mala-elektrownia', dl: 52, gl: 52, koszt: 200_000, utrzymanie: 1100, rola: 'media', opis: 'pewny prąd na start' }),
  'farma-sloneczna': z({ nazwa: 'Farma słoneczna', model: 'tn-bo-farma-sloneczna', dl: 104, gl: 78, koszt: 90_000, utrzymanie: 300, rola: 'media', opis: 'prąd tylko w dzień, na noc potrzebuje magazynu energii' }),
  // naładowanie pokazują pola na bateriach modelu (`naladowanie` w `gospodarkaBudowy.js`)
  'magazyn-energii': z({ nazwa: 'Magazyn energii', model: 'tn-bo-magazyn-energii', dl: 52, gl: 52, koszt: 60_000, utrzymanie: 200, rola: 'media', opis: 'zbiera nadmiar prądu i oddaje go w nocy' }),
  'ujecie-wody': z({ nazwa: 'Ujęcie wody', model: 'tn-bo-ujecie-wody', dl: 78, gl: 78, koszt: 260_000, utrzymanie: 1600, rola: 'media', opis: 'dużo wody, tylko przy rzece lub jeziorze' }),
  oczyszczalnia: z({ nazwa: 'Oczyszczalnia', model: 'tn-bo-oczyszczalnia', dl: 104, gl: 104, koszt: 130_000, utrzymanie: 1300, rola: 'media', opis: 'odzyskuje wodę ze ścieków, najwyżej połowę zużycia miasta' }),
  magazyn: z({ nazwa: 'Magazyn towarów', model: 'tn-bo-magazyn', dl: 104, gl: 104, koszt: 220_000, utrzymanie: 1500, rola: 'towary', opis: 'odbiera towary z fabryk' }),
  komisariat: z({ nazwa: 'Komisariat', model: 'tn-bo-komisariat', dl: 52, gl: 52, koszt: 150_000, utrzymanie: 1200, rola: 'uslugi', opis: 'policja' }),
  'straz-pozarna': z({ nazwa: 'Straż pożarna', model: 'tn-bo-straz-pozarna', dl: 78, gl: 52, koszt: 180_000, utrzymanie: 1400, rola: 'uslugi', opis: 'gaszenie pożarów' }),
  szpital: z({ nazwa: 'Szpital', model: 'tn-bo-szpital', dl: 104, gl: 104, koszt: 400_000, utrzymanie: 2800, rola: 'uslugi', opis: 'opieka zdrowotna' }),
  przychodnia: z({ nazwa: 'Przychodnia', model: 'tn-bo-przychodnia', dl: 52, gl: 52, koszt: 90_000, utrzymanie: 700, rola: 'uslugi', opis: 'mały szpital dla najbliższych ulic' }),
  posterunek: z({ nazwa: 'Posterunek', model: 'tn-bo-posterunek', dl: 52, gl: 26, koszt: 45_000, utrzymanie: 400, rola: 'uslugi', opis: 'policja dla najbliższych ulic' }),
  szkola: z({ nazwa: 'Szkoła', model: 'tn-bo-szkola', dl: 104, gl: 78, koszt: 160_000, utrzymanie: 1300, rola: 'uslugi', opis: 'nauka dla dzieci z okolicznych domów' }),
  uczelnia: z({ nazwa: 'Uczelnia', model: 'tn-bo-uczelnia', dl: 156, gl: 104, koszt: 520_000, utrzymanie: 3600, rola: 'uslugi', opis: 'zastępuje szkoły w dużej części miasta' }),
  'port-kolonistow': z({ nazwa: 'Port kolonistów', model: 'tn-bo-port-kolonistow', dl: 156, gl: 156, koszt: 350_000, utrzymanie: 2600, rola: 'transport', opis: 'większy statek z osadnikami, najwyżej dwa porty' }),
  // loty do pracy — `gospodarkaLoty.js`
  'stacja-aut': z({ nazwa: 'Stacja aut latających', model: 'tn-bo-stacja-aut', dl: 52, gl: 52, koszt: 120_000, utrzymanie: 900, rola: 'transport', opis: 'loty do pracy nad korkami, potrzebne co najmniej dwie stacje' }),
  // `jedna` — najwyżej jedna w mieście
  ratusz: z({ nazwa: 'Ratusz', model: 'tn-bo-ratusz', dl: 104, gl: 104, koszt: 600_000, utrzymanie: 4000, rola: 'uslugi', opis: 'podnosi zadowolenie w całym mieście', jedna: true }),
  bank: z({ nazwa: 'Bank', model: 'tn-bo-bank', dl: 52, gl: 52, koszt: 150_000, utrzymanie: 900, rola: 'uslugi', opis: 'pożyczki dla miasta' }),
  // baza robotów — `gospodarkaGrupy.js`
  'baza-robotow': z({ nazwa: 'Baza robotów', model: 'tn-bo-baza-robotow', dl: 104, gl: 104, koszt: 180_000, utrzymanie: 800, rola: 'przemysl', opis: 'miejsca i ładowarki dla robotów fabrycznych' }),
  // parki, wesołe miasteczko, stadiony, kasyna, hotele; `czeka: true` — jeszcze bez modelu, więc bez przycisku w pasku
  // park to układ z danych (`parkiBudowy.js`): dostaje listę modeli i działkę z tego modułu
  ...Object.fromEntries(Object.entries(BUDOWLE_ROZRYWKI).map(([r, k]) => [r, WPISY_PARKOW[r] ? z({ ...k, ...WPISY_PARKOW[r] }) : k]))
});
export const RODZAJE_BUDOWLI = z(Object.keys(BUDOWLE).filter((r) => !BUDOWLE[r].czeka));
/** Modele wszystkich budowli osobnych (strona wczytuje je razem). */
export const MODELE_BUDOWLI = z([...new Set(RODZAJE_BUDOWLI.flatMap((r) => BUDOWLE[r].modele || [BUDOWLE[r].model]))]);

/** Front działki od krawędzi chodnika [m]. */
export const ODSTEP = 0.5;
/** Zasięg szukania drogi od kursora [m] (od osi drogi, ponad pół głębokości działki). */
export const ZASIEG_DROGI = 90;
/** Krok przyciągania środka wzdłuż drogi spoza osi siatki [m]. */
export const KROK_WZDLUZ = 2;
/** Dojazd: front działki najwyżej tyle od krawędzi chodnika drogi w gruncie [m]. */
export const DOJAZD = 3;
/** Komórka strefy znika, gdy jej środek leży w działce powiększonej o tyle [m] (pół oczka bez metra: nachodzi > 1 m). */
export const ZAPAS_KOMOREK = SIATKA.oczko / 2 - 1;

const r2 = (v) => Math.round(v * 100) / 100;

/** Wymiary budowli { dl, gl } (rodzaj z katalogu) albo null. */
export function wymiaryBudowli(b) {
  const k = BUDOWLE[b?.rodzaj];
  return k ? { dl: k.dl, gl: k.gl } : null;
}

/** Punkt lokalny działki (lx wzdłuż frontu, ly w głąb) → świat. */
export function naSwiat(b, lx, ly) {
  const c = Math.cos(b.obrot), s = Math.sin(b.obrot);
  return [b.x + lx * c - ly * s, b.y + lx * s + ly * c];
}
/** Punkt świata → lokalny działki [lx, ly]. */
export function doDzialki(b, x, y) {
  const c = Math.cos(b.obrot), s = Math.sin(b.obrot), dx = x - b.x, dy = y - b.y;
  return [dx * c + dy * s, -dx * s + dy * c];
}

/** Rogi działki (CCW od lewego przedniego): [[x, y] × 4]. */
export function rogiBudowli(b) {
  const w = wymiaryBudowli(b);
  if (!w) return [];
  const hx = w.dl / 2, hy = w.gl / 2;
  return [naSwiat(b, -hx, -hy), naSwiat(b, hx, -hy), naSwiat(b, hx, hy), naSwiat(b, -hx, hy)];
}

/** Ramka osiowa działki { x0, y0, x1, y1 }. */
export function ramkaBudowli(b, zapas = 0) {
  const R = rogiBudowli(b);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of R) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return { x0: x0 - zapas, y0: y0 - zapas, x1: x1 + zapas, y1: y1 + zapas };
}

/** Czy punkt (x, y) leży w działce powiększonej o `zapas`. */
export function wBudowli(b, x, y, zapas = 0) {
  const w = wymiaryBudowli(b);
  if (!w) return false;
  const [lx, ly] = doDzialki(b, x, y);
  return Math.abs(lx) <= w.dl / 2 + zapas && Math.abs(ly) <= w.gl / 2 + zapas;
}

/** Budowla pod punktem (najmniejsza, gdy kilka) albo null. */
export function budowlaPod(stan, x, y, zapas = 0) {
  let wyn = null, pole = Infinity;
  for (const b of stan.budowle || []) {
    const w = wymiaryBudowli(b);
    if (w && wBudowli(b, x, y, zapas) && w.dl * w.gl < pole) { wyn = b; pole = w.dl * w.gl; }
  }
  return wyn;
}

// ------------------------------------------------------------------------------------------------ geometria kolizji

/** Odległość punktu od odcinka. */
function odlPO(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay, L2 = vx * vx + vy * vy;
  const t = L2 > 1e-12 ? Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / L2)) : 0;
  const dx = px - ax - vx * t, dy = py - ay - vy * t;
  return Math.sqrt(dx * dx + dy * dy);
}
/** Odległość punktu od prostokąta osiowego [−hx, hx] × [−hy, hy] (0 w środku). */
function odlPProst(px, py, hx, hy) {
  const dx = Math.max(Math.abs(px) - hx, 0), dy = Math.max(Math.abs(py) - hy, 0);
  return Math.sqrt(dx * dx + dy * dy);
}
/** Odcinek (układ lokalny) przecina prostokąt osiowy — przycinanie Lianga–Barsky'ego. */
function odcinekWProst(ax, ay, bx, by, hx, hy) {
  let t0 = 0, t1 = 1;
  const dx = bx - ax, dy = by - ay;
  for (const [p, q] of [[-dx, ax + hx], [dx, hx - ax], [-dy, ay + hy], [dy, hy - ay]]) {
    if (Math.abs(p) < 1e-12) { if (q < 0) return false; continue; }
    const r = q / p;
    if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; }
  }
  return true;
}
/** Odległość odcinka świata od działki (0 — wchodzi). */
export function odlOdcinkaBudowli(b, ax, ay, bx, by) {
  const w = wymiaryBudowli(b);
  if (!w) return Infinity;
  const hx = w.dl / 2, hy = w.gl / 2;
  const [lax, lay] = doDzialki(b, ax, ay), [lbx, lby] = doDzialki(b, bx, by);
  if (odcinekWProst(lax, lay, lbx, lby, hx, hy)) return 0;
  let d = Math.min(odlPProst(lax, lay, hx, hy), odlPProst(lbx, lby, hx, hy));
  for (const [cx, cy] of [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]]) d = Math.min(d, odlPO(cx, cy, lax, lay, lbx, lby));
  return d;
}
/** Dwa wielokąty wypukłe nachodzą (SAT; styk krawędzią — nie). */
function nachodza(A, B, luz = 0.01) {
  for (const W of [A, B]) {
    for (let i = 0, j = W.length - 1; i < W.length; j = i++) {
      const ex = W[i][0] - W[j][0], ey = W[i][1] - W[j][1], l = Math.hypot(ex, ey);
      if (l < 1e-9) continue;
      const ax = -ey / l, ay = ex / l;
      let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      for (const p of A) { const v = p[0] * ax + p[1] * ay; a0 = Math.min(a0, v); a1 = Math.max(a1, v); }
      for (const p of B) { const v = p[0] * ax + p[1] * ay; b0 = Math.min(b0, v); b1 = Math.max(b1, v); }
      if (a1 <= b0 + luz || b1 <= a0 + luz) return false;
    }
  }
  return true;
}
/** Krawędź drogi przebiega w gruncie (tunel pod ziemią i most nie dają dojazdu). */
const wGruncie = (stan, k) => !(stan.wezly[k.a]?.z || 0) && !(stan.wezly[k.b]?.z || 0);

/**
 * Kolizja działki `b` ze stanem: opis po polsku albo null. `pomin` — id budowli pominiętej (przesuwanie). Drogi każdego
 * poziomu blokują (most nad działką — też: budowla nie mieści się pod mostem, tunel pod nią — ścianą wykopu).
 */
export function kolizjaBudowli(stan, b, { pomin = null } = {}) {
  const w = wymiaryBudowli(b);
  if (!w) return `nieznana budowla „${b?.rodzaj}”`;
  const R = rogiBudowli(b), ram = ramkaBudowli(b);
  for (const k of stan.krawedzie) {
    const A = stan.wezly[k.a], B = stan.wezly[k.b];
    if (!A || !B) continue;
    const r = polSzerokosci(k.klasa);
    if (Math.max(A.x, B.x) + r < ram.x0 || Math.min(A.x, B.x) - r > ram.x1 || Math.max(A.y, B.y) + r < ram.y0 || Math.min(A.y, B.y) - r > ram.y1) continue;
    if (odlOdcinkaBudowli(b, A.x, A.y, B.x, B.y) < r - 0.05) return 'budowla wchodzi na drogę';
  }
  for (const q of stan.ronda || []) {
    const Rz = Math.max(q.a, q.b) + (q.pas || 0) / 2;
    const [lx, ly] = doDzialki(b, q.x, q.y);
    if (odlPProst(lx, ly, w.dl / 2, w.gl / 2) < Rz) return 'budowla wchodzi na rondo';
  }
  if (stan.cytadela && nachodza(R, obrysCokolu(stan.cytadela))) return 'budowla wchodzi na cokół cytadeli';
  for (const o of stan.budowle || []) {
    if (o.id === pomin) continue;
    if (nachodza(R, rogiBudowli(o))) return `budowla wchodzi na „${BUDOWLE[o.rodzaj]?.nazwa || o.rodzaj}”`;
  }
  return null;
}

/** Dojazd: środek frontu najwyżej `DOJAZD` m od krawędzi chodnika drogi w gruncie biegnącej wzdłuż frontu. */
export function dojazdBudowli(stan, b) {
  const w = wymiaryBudowli(b);
  if (!w) return false;
  const [fx, fy] = naSwiat(b, 0, -w.gl / 2);
  const ux = Math.cos(b.obrot), uy = Math.sin(b.obrot);
  for (const k of stan.krawedzie) {
    const A = stan.wezly[k.a], B = stan.wezly[k.b];
    if (!A || !B || !wGruncie(stan, k)) continue;
    const L = Math.hypot(B.x - A.x, B.y - A.y);
    if (L < 1e-6 || Math.abs(((B.x - A.x) * ux + (B.y - A.y) * uy) / L) < 0.9) continue;
    if (odlPO(fx, fy, A.x, A.y, B.x, B.y) <= polSzerokosci(k.klasa) + DOJAZD) return true;
  }
  return false;
}

/**
 * DOSUNIĘCIE budowli `rodzaj` do drogi najbliższej kursora (x, y): { rodzaj, x, y, obrot, krawedz } albo null (brak
 * drogi w gruncie w zasięgu). `siatka` — środek wzdłuż drogi biegnącej osią siatki przyciąga się tak, żeby boki działki
 * leżały na liniach siatki.
 */
export function dopasujBudowle(stan, rodzaj, x, y, { siatka = true } = {}) {
  const k0 = BUDOWLE[rodzaj];
  if (!k0) return null;
  let najl = null, dmin = Infinity;
  stan.krawedzie.forEach((k, i) => {
    const A = stan.wezly[k.a], B = stan.wezly[k.b];
    if (!A || !B || !wGruncie(stan, k)) return;
    const d = odlPO(x, y, A.x, A.y, B.x, B.y) - polSzerokosci(k.klasa);
    if (d < dmin) { dmin = d; najl = i; }
  });
  if (najl === null || dmin > ZASIEG_DROGI + k0.gl / 2) return null;
  const k = stan.krawedzie[najl], A = stan.wezly[k.a], B = stan.wezly[k.b];
  const L = Math.hypot(B.x - A.x, B.y - A.y), ux = (B.x - A.x) / L, uy = (B.y - A.y) / L;
  const strona = ux * (y - A.y) - uy * (x - A.x) >= 0 ? 1 : -1;
  const nx = -uy * strona, ny = ux * strona;          // normalna drogi w stronę kursora (= +y działki)
  const obrot = Math.atan2(-nx, ny);
  let t = (x - A.x) * ux + (y - A.y) * uy;
  const s = stan.siatka;
  const katS = s ? s.kat || 0 : 0;
  const odOsi = Math.abs(((Math.atan2(uy, ux) - katS) % (Math.PI / 2) + Math.PI / 2) % (Math.PI / 2));
  if (siatka && s && (odOsi < 0.01 || Math.PI / 2 - odOsi < 0.01)) {
    // droga wzdłuż osi siatki: boki działki na liniach siatki (dl to wielokrotność oczka — środek w połowie)
    const q = (A.x - s.x) * ux + (A.y - s.y) * uy + t;
    const q2 = Math.round((q - k0.dl / 2) / s.oczko) * s.oczko + k0.dl / 2;
    t += q2 - q;
  } else t = Math.round(t / KROK_WZDLUZ) * KROK_WZDLUZ;
  const d = polSzerokosci(k.klasa) + ODSTEP + k0.gl / 2;
  return { rodzaj, x: r2(A.x + ux * t + nx * d), y: r2(A.y + uy * t + ny * d), obrot: +obrot.toFixed(5), krawedz: najl };
}

/** Problem budowli w miejscu (druga tam, gdzie może być jedna, kolizja albo brak dojazdu) — opis albo null. */
export function problemBudowli(stan, b, opcje = {}) {
  const k = BUDOWLE[b.rodzaj];
  if (k?.jedna && (stan.budowle || []).some((q) => q.rodzaj === b.rodzaj && q.id !== b.id)) return `${k.nazwa.toLowerCase()} już stoi w mieście, może być tylko jeden`;
  return kolizjaBudowli(stan, b, opcje) || (dojazdBudowli(stan, b) ? null : 'budowla musi stać frontem przy drodze');
}

/**
 * Budowle przecięte drogami stanu po poleceniu drogowym: [{ klucz, opis }] (jak `problemySkrzyzowan` — `wykonaj` odrzuca
 * tylko problemy nowe względem stanu sprzed).
 */
export function problemyBudowli(stan) {
  const out = [];
  for (const b of stan.budowle || []) {
    const sam = { ...stan, budowle: [] };
    const k = kolizjaBudowli(sam, b);
    if (k && k !== 'budowla wchodzi na cokół cytadeli') out.push({ klucz: `b${b.id}`, opis: `droga wchodzi na budowlę „${BUDOWLE[b.rodzaj]?.nazwa || b.rodzaj}” — najpierw ją zburz buldożerem` });
  }
  return out;
}

/** Nowa budowla stanu (id z licznika) albo { blad }. */
export function nowaBudowla(stan, p) {
  if (!BUDOWLE[p?.rodzaj]) return { blad: `nieznana budowla „${p?.rodzaj}”` };
  if (![p.x, p.y, p.obrot].every(Number.isFinite)) return { blad: 'brak miejsca budowli' };
  const n = stan.licznikBudowli || 0;
  const b = { id: `bo${n + 1}`, rodzaj: p.rodzaj, x: r2(p.x), y: r2(p.y), obrot: +(+p.obrot).toFixed(5) };
  const pr = problemBudowli(stan, b);
  if (pr) return { blad: pr };
  return { budowla: b, licznik: n + 1 };
}

/** Wartość budowli stanu [kr] (budżet: koszt polecenia = przyrost wartości). */
export function wartoscBudowli(stan) {
  let v = 0;
  for (const b of stan.budowle || []) v += BUDOWLE[b.rodzaj]?.koszt || 0;
  return v;
}
/** Utrzymanie budowli stanu na miesiąc [kr]. */
export function utrzymanieBudowli(stan) {
  let v = 0;
  for (const b of stan.budowle || []) v += BUDOWLE[b.rodzaj]?.utrzymanie || 0;
  return v;
}

/** Różnica list budowli (po id): { dodane, usuniete } — obiekty budowli. */
export function zmianyBudowli(przed = [], po = []) {
  const a = new Map((przed || []).map((b) => [b.id, b])), b = new Map((po || []).map((q) => [q.id, q]));
  return { dodane: [...b.values()].filter((q) => a.get(q.id) !== q), usuniete: [...a.values()].filter((q) => b.get(q.id) !== q) };
}
