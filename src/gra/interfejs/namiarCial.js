// ============================================================
// NOWA GRA — NAMIERZANIE CIAŁ KURSOREM (moduł czysty: bez three, DOM i okna). Prośba użytkownika 2026-12-14: „ciężko
// mi podróżować, bo nie mam jak wyznaczyć trasy — daj mi możliwość »namierzania« planety — jak przytrzymam na niej
// celownik, niech się »naładuje«, planeta oznaczy i mogę ją wtedy prawy klik — warp-to”; „i obieram ją jako cel i mogę
// warpować”.
//
// Cele = lista celów podróży kroku 2 (`naped.celeSwiata()`: planety, „Start (kukły)”, „Pas asteroid” — układ FIZYKI,
// promień kuli R, 0 dla punktów). Ten moduł:
//  - RZUT ciał kamerą gry (`rzutNaEkran`, `t.cam`): środek i półosie widocznej tarczy, czy w kadrze;
//  - KANDYDAT pod kursorem: promień kamery przez piksel (`promienEkranu`) trafia kulę ALBO kursor w promieniu ekranowym
//    wokół rzutu środka (min. `NAMIAR_CIAL.minPx` — planety-kropki przy rozsuniętych orbitach też łapią); kilka —
//    najbliższy kursorowi na ekranie (odległość od brzegu tarczy, potem od środka); ciało TRZYMANE ma tolerancję wyjścia
//    (promień × `tolerancja` + `tolerancjaPx`) — drganie ręki nie kasuje ładowania;
//  - ŁADOWANIE: kursor na ciele przez `czasLadowania` → ciało naładowane (moduł strony wybiera je jako cel podróży);
//    zejście przed końcem — ładunek gaśnie płynnie (`czasZaniku`), nie skacze do zera; ciało już wybrane się nie ładuje;
//  - CIAŁA POZA KADREM (kamera zablokowana patrzy 40° w dół — dalekich planet w kadrze nie ma): grot z nazwą przy
//    krawędzi kadru w stronę ciała (`punktKrawedzi`, ten sam wzór co grot celu poza kadrem); grot też się ładuje i klika;
//  - KLIK PPM: wciśnięcie i puszczenie bez ruchu ponad `klikPx` i krócej niż `klikMs` — klik (TRAVEL TO na oznaczonym);
//    dłużej / dalej — przeciągnięcie (obrót wolnej kamery w powłoce).
// Okręty mają pierwszeństwo (namiar T): moduł strony nie podaje tu kursora, gdy pod nim jest okręt.
// WARIANTY DO OCENY UŻYTKOWNIKA (zasada 2026-12-14: przełącznik w grze, nie parametr adresu): `PRZELACZNIKI_NAMIARU`
// niżej — czas ładowania, etykiety planet, groty planet przy krawędzi (panel F2, tryb `naZywo`: piszą `NAMIAR_CIAL`).
// Ładowanie STOI przy wciśniętym LPM (ogień), ŚPM i PPM z przeciągnięciem (obrót / przesuw kamery) — strzelanie obok
// planety nie zmienia celu podróży (`ladowanieWstrzymane`).
// ============================================================
import { rzutNaEkran, promienEkranu } from '../kamera.js';

export const NAMIAR_CIAL = {
  czasLadowania: 0.7,     // s — kursor na ciele do oznaczenia
  czasZaniku: 0.3,        // s — pełny ładunek gaśnie w tym czasie po zejściu kursora
  minPx: 28,              // px CSS — najmniejszy promień trafienia wokół rzutu środka (kropki)
  tolerancja: 1.25,       // × promień trafienia — ciało trzymane (ładowane) ma szerszy chwyt
  tolerancjaPx: 10,       // px CSS — do tego jeszcze stały zapas
  klikPx: 6,              // px CSS — PPM przesunięty dalej = przeciągnięcie, nie klik
  klikMs: 300,            // ms — PPM trzymany dłużej = przeciągnięcie / obrót, nie klik
  malePx: 10,             // px CSS — ciało o promieniu na ekranie poniżej tego dostaje znacznik-kropkę z nazwą
  etykiety: 'stale',      // 'stale' — mała etykieta przy każdym małym ciele w kadrze; 'przyKursorze' — tylko w `blizejPx`
  blizejPx: 160,          // px CSS — tryb 'przyKursorze': etykieta ciała bliżej kursora
  krawedz: true,          // ciała poza kadrem — grot z nazwą przy krawędzi (do namierzania w kamerze zablokowanej)
  marginesKrawedzi: 72    // px CSS — grot wewnątrz pasa znaczników krawędzi wrogów (jak grot celu)
};

const opcja = (wartosc, etykieta) => Object.freeze({ wartosc, etykieta });
/**
 * Przełączniki w grze (rejestr `src/gra/przelaczniki.js`, panel F2) — wpisy bez `przyZmianie` (dokłada moduł strony:
 * `ustawNastaweNamiaru`). Domyślne = wartości `NAMIAR_CIAL` wyżej.
 */
export const PRZELACZNIKI_NAMIARU = Object.freeze([
  Object.freeze({
    id: 'namiarCzas', pole: 'czasLadowania', nazwa: 'Namierzanie planet: czas ładowania', krotko: 'namiar',
    opis: 'Jak długo trzymać kursor na planecie (albo jej grocie przy krawędzi), żeby została celem podróży. Dłuższy — kursor zostawiony na tarczy Ziemi rzadziej sam przestawi cel.',
    opcje: Object.freeze([opcja(0.4, 'krótki 0,4 s'), opcja(0.7, 'zwykły 0,7 s'), opcja(1.2, 'długi 1,2 s')]),
    domyslna: 0.7, tryb: 'naZywo'
  }),
  Object.freeze({
    id: 'namiarEtykiety', pole: 'etykiety', nazwa: 'Etykiety planet', krotko: 'etykiety',
    opis: 'Nazwy przy planetach małych na ekranie: stałe — przy każdej; przy kursorze — tylko przy tych blisko kursora.',
    opcje: Object.freeze([opcja('stale', 'stałe'), opcja('przyKursorze', 'przy kursorze')]),
    domyslna: 'stale', tryb: 'naZywo'
  }),
  Object.freeze({
    id: 'namiarGroty', pole: 'krawedz', nazwa: 'Groty planet przy krawędzi', krotko: 'groty planet',
    opis: 'Planety poza kadrem mają przy krawędzi mały grot z nazwą w ich stronę — można go namierzyć kursorem i kliknąć PPM (tak wybiera się cel w kamerze zablokowanej).',
    opcje: Object.freeze([opcja('wlaczone', 'włączone'), opcja('wylaczone', 'wyłączone')]),
    domyslna: 'wlaczone', tryb: 'naZywo'
  })
]);

/** Wartość przełącznika → pole `NAMIAR_CIAL` (groty: 'wlaczone' / 'wylaczone' → true / false). */
export function ustawNastaweNamiaru(wpis, v) {
  NAMIAR_CIAL[wpis.pole] = wpis.pole === 'krawedz' ? v === 'wlaczone' : v;
  return NAMIAR_CIAL[wpis.pole];
}

/**
 * Ładowanie wstrzymane: wciśnięty LPM (ogień), ŚPM (przesuw kamery) albo PPM przeciągnięty dalej niż `klikPx` (obrót
 * kamery). `mysz` — stan myszy powłoki (`lewy`, `prawy`, `srodek`), `st` — stan namierzania (PPM od `ppmWcisniety`).
 */
export function ladowanieWstrzymane(mysz, st) {
  if (!mysz) return false;
  if (mysz.lewy || mysz.srodek) return true;
  return !!(mysz.prawy && st && st.ppm.wcisniety && st.ppm.ruch > NAMIAR_CIAL.klikPx);
}

/**
 * Punkt przy krawędzi kadru (W × H) w stronę rzutu (px, py; `depth` ≤ 0 — za kamerą, rzut odbity) od środka kadru,
 * `mk` od krawędzi, u dołu nad kokpitem (`kp` — dolny margines kokpitu + 36). → `out` { x, y, a (kąt kierunku) }.
 */
export function punktKrawedzi(px, py, depth, W, H, mk, kp, out = { x: 0, y: 0, a: 0 }) {
  let dx = px - W / 2, dy = py - H / 2;
  if (!(depth > 0)) { dx = -dx; dy = -dy; }
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || Math.abs(dx) + Math.abs(dy) < 1e-6) { dx = 0; dy = -1; }
  const dol = Math.max(mk, kp + 36);
  const kx = (W / 2 - mk) / Math.max(1e-6, Math.abs(dx));
  const ky = (dy > 0 ? (H / 2 - dol) : (H / 2 - mk)) / Math.max(1e-6, Math.abs(dy));
  const k = Math.min(kx, ky);
  out.x = W / 2 + dx * k; out.y = H / 2 + dy * k; out.a = Math.atan2(dy, dx);
  return out;
}

/** Rzut jednego ciała: obiekt trwały na ciało. */
function nowyRzut() {
  return { id: '', nazwa: '', x: 0, y: 0, depth: 0, rp: 0, rpDluga: 0, kat: 0, polWys: 0, bezObrysu: false,
    wKadrze: false, przed: false, cel: null, kraw: { x: 0, y: 0, a: 0 }, naKrawedzi: false };
}

const _e = { x: 0, y: 0, glebia: 0, przed: false };

/**
 * Rzut celów (`cele` — lista `naped.celeSwiata()`, układ fizyki) kamerą `cam` (`t.cam`) → `out` (tablica trwała, jeden
 * rzut na cel). `u` — początek fizyki w scenie (`ctx.u`). Brzeg tarczy to promienie styczne do kuli. W perspektywie
 * tworzą elipsę o krótszej półosi rp = fR/√(g²−R²). Poza osią widoku jej środek leży dalej od środka kadru niż
 * rzut środka kuli, a dłuższa półoś biegnie wzdłuż tego przesunięcia.
 * Ciało poza kadrem (i nie punkt startu przy okręcie) — `naKrawedzi` i punkt grota `kraw` (`kp` — dolny margines kokpitu, `skala` — px na jednostkę
 * interfejsu: grot stoi tyle samo jednostek od brzegu na każdym ekranie). `wybrany` — id celu podróży: jego grot jest zawsze.
 */
export function rzutujCiala(cele, u, cam, out = [], kp = 0, skala = 1, wybrany = null) {
  out.length = cele.length;
  const f = cam.pxNaJednostke * cam.odleglosc; // ogniskowa w px CSS
  for (let i = 0; i < cele.length; i++) {
    const c = cele[i], r = out[i] || (out[i] = nowyRzut());
    const X = u.X + c.x, Y = u.Y + c.y, Z = c.z || 0;
    rzutNaEkran(cam, X, Y, Z, _e);
    r.id = c.id; r.nazwa = c.nazwa; r.cel = c;
    r.przed = _e.przed;
    r.depth = _e.glebia;
    r.x = _e.x; r.y = _e.y;
    r.rp = r.rpDluga = r.kat = r.polWys = 0;
    let polSzer = 0;
    // Kula przecinająca płaszczyznę oka nie ma zamkniętego obrysu. Zostaje podpis i trafienie promieniem.
    r.bezObrysu = _e.przed && c.R > 0 && r.depth <= c.R;
    if (_e.przed && c.R > 0 && !r.bezObrysu) {
      const dx = _e.x - cam.viewW / 2, dy = _e.y - cam.viewH / 2;
      const g2 = r.depth * r.depth, d = g2 - c.R * c.R;
      const k = g2 / d, sx = k * dx * dx / (f * f), sy = k * dy * dy / (f * f);
      r.x = cam.viewW / 2 + k * dx;
      r.y = cam.viewH / 2 + k * dy;
      r.rp = f * c.R / Math.sqrt(d);
      r.rpDluga = r.rp * Math.sqrt(1 + sx + sy);
      r.kat = Math.atan2(dy, dx);
      polSzer = r.rp * Math.sqrt(1 + sx);
      r.polWys = r.rp * Math.sqrt(1 + sy);
    }
    r.wKadrze = _e.przed && Number.isFinite(r.x) && Number.isFinite(r.y)
      && r.x > -polSzer && r.x < cam.viewW + polSzer && r.y > -r.polWys && r.y < cam.viewH + r.polWys;
    // Tuż przy planecie jej środek może być daleko za krawędzią, choć powierzchnię nadal widać i można wskazać.
    if (r.bezObrysu && !r.wKadrze) {
      const px = Math.max(0, Math.min(cam.viewW, r.x)), py = Math.max(0, Math.min(cam.viewH, r.y));
      r.wKadrze = promienTrafiaKule(cam, px, py, X, Y, Z, c.R);
    }
    r.naKrawedzi = !r.wKadrze && (NAMIAR_CIAL.krawedz || c.id === wybrany);
    if (r.naKrawedzi) punktKrawedzi(r.x, r.y, r.depth, cam.viewW, cam.viewH, NAMIAR_CIAL.marginesKrawedzi * skala, kp, r.kraw);
  }
  return out;
}

const _ray = { o: [0, 0, 0], d: [0, 0, 0] };

/** Promień kamery przez piksel (px, py) trafia kulę (scena: środek C, promień R)? */
export function promienTrafiaKule(cam, px, py, CX, CY, CZ, R) {
  if (!(R > 0)) return false;
  const r = promienEkranu(cam, px, py, _ray);
  const ox = r.o[0] - CX, oy = r.o[1] - CY, oz = r.o[2] - CZ;
  const b = ox * r.d[0] + oy * r.d[1] + oz * r.d[2];
  const c = ox * ox + oy * oy + oz * oz - R * R;
  if (c <= 0) return true;                 // oko w kuli
  if (b > 0) return false;                 // kula za okiem
  return b * b - c >= 0;
}

/**
 * Kandydat pod kursorem (mx, my): id ciała albo null. `rzuty` — `rzutujCiala`; `trzymany` — id ciała ładowanego (szerszy
 * chwyt). Kilka trafionych — najbliższy kursorowi (odległość od brzegu tarczy, przy remisie od środka).
 */
export function kandydatCiala(rzuty, u, cam, mx, my, trzymany = null) {
  const T = NAMIAR_CIAL;
  let best = null, bestBrzeg = Infinity, bestSrodek = Infinity;
  for (let i = 0; i < rzuty.length; i++) {
    const r = rzuty[i];
    // ciało poza kadrem — jego grot przy krawędzi (punkt bez promienia); w kadrze — rzut środka i kula
    const kraw = !r.wKadrze && r.naKrawedzi;
    if (!kraw && (!r.przed || !Number.isFinite(r.x))) continue;
    const sx = kraw ? r.kraw.x : r.x, sy = kraw ? r.kraw.y : r.y, rp = kraw ? 0 : r.rp;
    const dx = mx - sx, dy = my - sy, d = Math.sqrt(dx * dx + dy * dy);
    let chwyt = Math.max(rp, kraw ? T.minPx * 0.75 : T.minPx);
    if (r.id === trzymany) chwyt = chwyt * T.tolerancja + T.tolerancjaPx;
    const c = r.cel;
    const trafia = d <= chwyt || (!kraw && c && c.R > 0 && promienTrafiaKule(cam, mx, my, u.X + c.x, u.Y + c.y, c.z || 0, c.R));
    if (!trafia) continue;
    const brzeg = Math.max(0, d - rp);
    if (brzeg < bestBrzeg || (brzeg === bestBrzeg && d < bestSrodek)) { best = r.id; bestBrzeg = brzeg; bestSrodek = d; }
  }
  return best;
}

/**
 * Kandydat w klatce z wykluczeniami: kursor poza kanwą (`nad` false — nad kokpitem / panelem DOM), w strefie paneli
 * (`strefy`) albo nad okrętem (`okretPod` — namiar T ma pierwszeństwo) → null; inaczej `kandydatCiala`.
 */
export function kandydatPodKursorem(rzuty, u, cam, mx, my, trzymany, nad, strefy, okretPod) {
  if (!nad || okretPod || (strefy && wStrefie(strefy, mx, my))) return null;
  return kandydatCiala(rzuty, u, cam, mx, my, trzymany);
}

/** Stan namierzania ciał (jeden na interfejs). */
export function utworzNamiarCial() {
  return {
    ladowany: null,        // id ciała pod kursorem (ładowane albo już wybrane)
    ladunek: 0,            // 0…1
    zanik: null,           // id ciała, którego ładunek gaśnie (kursor zszedł)
    zanikLadunek: 0,
    naladowano: 0,         // licznik oznaczeń (narzędzia)
    ppm: { wcisniety: false, t0: 0, x0: 0, y0: 0, ruch: 0 }
  };
}

/**
 * Krok ładowania (raz na klatkę obrazu). `kandydat` — id pod kursorem albo null (kursor nad okrętem, kokpitem, panelem
 * albo poza kanwą), `wybrany` — id wybranego celu podróży (już oznaczony — nie ładuje się drugi raz), `dt` [s].
 * → id ciała naładowanego W TEJ klatce (do wybrania jako cel) albo null.
 */
export function krokNamiaruCial(st, kandydat, wybrany, dt) {
  const T = NAMIAR_CIAL;
  // zanik poprzedniego (kursor zszedł albo przeszedł na inne ciało)
  if (st.zanik) {
    st.zanikLadunek -= dt / T.czasZaniku;
    if (st.zanikLadunek <= 0) { st.zanik = null; st.zanikLadunek = 0; }
  }
  if (kandydat !== st.ladowany) {
    // powrót na ciało, które jeszcze gaśnie — ładunek wraca stamtąd (bez skoku do zera), także gdy po drodze zahaczyło się o inne
    const wraca = kandydat && kandydat === st.zanik ? st.zanikLadunek : 0; if (wraca) { st.zanik = null; st.zanikLadunek = 0; }
    if (st.ladowany && st.ladunek > 0 && st.ladowany !== wybrany) { st.zanik = st.ladowany; st.zanikLadunek = st.ladunek; }
    st.ladunek = wraca; st.ladowany = kandydat;
  }
  if (!kandydat) return null;
  if (kandydat === wybrany) { st.ladunek = 1; return null; }
  st.ladunek += dt / T.czasLadowania;
  if (st.ladunek >= 1) { st.ladunek = 1; st.naladowano++; return kandydat; }
  return null;
}

/** PPM wciśnięty w (x, y) w chwili t [ms]. */
export function ppmWcisniety(st, x, y, t) {
  const p = st.ppm;
  p.wcisniety = true; p.t0 = t; p.x0 = x; p.y0 = y; p.ruch = 0;
}
/** Ruch myszy przy wciśniętym PPM — największe oddalenie od punktu wciśnięcia. */
export function ppmRuch(st, x, y) {
  const p = st.ppm;
  if (!p.wcisniety) return;
  const d = Math.sqrt((x - p.x0) ** 2 + (y - p.y0) ** 2);
  if (d > p.ruch) p.ruch = d;
}
/** PPM puszczony w (x, y) w chwili t [ms] → true — to był KLIK (nie przeciągnięcie). */
export function ppmPuszczony(st, x, y, t) {
  const p = st.ppm;
  if (!p.wcisniety) return false;
  ppmRuch(st, x, y);
  p.wcisniety = false;
  return p.ruch <= NAMIAR_CIAL.klikPx && t - p.t0 <= NAMIAR_CIAL.klikMs;
}

/** Punkt (x, y) w którymś z prostokątów `strefy` ([{ x0, y0, x1, y1 }]) — kokpit, panele, karta celu. */
export function wStrefie(strefy, x, y) {
  for (let i = 0; i < strefy.length; i++) {
    const s = strefy[i];
    if (s && x >= s.x0 && x <= s.x1 && y >= s.y0 && y <= s.y1) return true;
  }
  return false;
}
