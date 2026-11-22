// HUTA — KOMPLEKS: WIDOKI I KADRY (czyste liczby, bez three i DOM; testy: tests/hutaKompleks.test.mjs).
//
// Etap 3 złączenia („kadry i rytm całości”), etap 4 (otwarty pokład — kadry na nowy obrys). KADRY KAMERY GRY (pionowo
// z góry; prostokąt w układzie kompleksu [x0, z0, x1, z1] i obrót kadru): 1 cały kompleks (obrys `OBRYS`: pokład hali,
// stanowisko rudy, pirs z rufą statku, place odbioru), 2 ruda → piec (obrót −90°: statek z lewej, piec z prawej — jak
// widok 1 dema rudy), 3 linia (dawny widok 1 dema wytopu), X wyroby i odbiór (dzielenie, kasety, zwijarki, bramy WYJAZD
// i place odbioru P-K / P-R). Cały kompleks mieści się w jednym kadrze, ale ziaren (1–1,7 px) i chwytaków w nim nie widać
// — stąd kadry części. WIDOKI ELEMENTÓW (kino z ukosa) mają klawisze odpowiadające dawnym widokom obu dem (`from`): jedna
// mapa klawiszy (`KEYMAP`), opis widoku w panelu (`sub`). Hala stoi na otwartym pokładzie — kamery dema wytopu (9, 0, S,
// Z) są te same co w demie.
import { NACZYNIE, WIDOKI } from '../formowanie/geometria.js';
import { WIDOKI_DZ } from '../dzielenie/geometria.js';
import { KOMORA } from '../wytop/geometria.js';
import { HALA_K, KOMPLEKS, MAGAZYN, OBRYS, ODBIOR, POKLAD, STANOWISKO, drawZ } from './uklad.js';
import { KOMIN } from './komin.js';

const XC = KOMPLEKS.XC;
const ZC = KOMPLEKS.ZC;
const kx = (xk) => xk + XC;
const kz = (zk) => zk + ZC;
export const TOP_ROLL = -Math.PI / 2;
/** Szerokość panelu strony [px] (kadr z góry zostawia mu miejsce z prawej). */
export const PANEL_PX = 290;
/** Pionowe pole widzenia kamery z góry Core3D [°] (wysokość kamery = (H / 2) / tg(FOV / 2) / zoom). */
export const TOP_FOV = 35;

/**
 * WYSOKOŚCI RYSUNKU w scenie nad płaszczyzną gry [j.] (runda 4 — konwencja gry: 1:1 pod płaszczyzną, × 0,42 nad nią;
 * `drawZ`): pokład hali −940, kołnierz kotła i pomost +319 (1:1: 760), wylot komina +398 (1:1: 948), stanowisko rudy od
 * posadzki (−98) do suwnicy ssawy (ok. +140), wierzch wózków suwnic magazynu +244 (1:1: 582). Kamera gry patrzy z góry
 * w perspektywie: rzecz bliżej kamery wychodzi na obrazie większa — kadry liczą się z brył na ich wysokościach rysunku
 * (`frameTop` z `vol`), nie z prostokąta na płaszczyźnie gry. (Porównanie `?wysokosc=1` kadruje tymi samymi bryłami.)
 */
export const H_SCENY = Object.freeze({
  poklad: drawZ(HALA_K.deckY - KOMPLEKS.planeY),
  kolnierz: drawZ(KOMORA.deckY - NACZYNIE.ring.y),
  stanowisko0: drawZ(KOMPLEKS.floorY - KOMPLEKS.planeY),
  stanowisko1: 140,
  komin: drawZ(KOMIN.stack.top + 4 - KOMPLEKS.planeY),
  // (runda 2, etap 2) magazyn wyrobów: posadzka składów (poziom stanowiska) i wierzch wózków suwnic
  magazyn0: drawZ(MAGAZYN.floorY - KOMPLEKS.planeY),
  magazyn1: drawZ(MAGAZYN.floorY + MAGAZYN.suwnica.trolleyTop - KOMPLEKS.planeY)
});
/** Posadzka składu [x0, z0, x1, z1] (jak `magazynBryly.js` bayFloor). */
const SKLAD = (B) => [B.x0, B.rails[0] - 17, B.x1, B.rails[1] + 17];
/**
 * (runda 2, etap 4 — wada krytyka „suwnice wychodzą poza kadr”) Obwiednia suwnic składu [x0, z0, x1, z1]: dźwigary
 * mostu sięgają 34 j. za szyny (`magazynObraz.js`), nogi i wózki jezdne ±`legX` w x od osi mostu, a most jeździ od
 * pierwszej do ostatniej kolumny; +4 j. zapasu.
 */
const SUWNICE = (B) => {
  const S = MAGAZYN.suwnica;
  const ex = Math.max(S.legX, S.girderX + S.girderW / 2, S.trolleyX) + 4;
  return [B.cols[0] - ex, B.rails[0] - 34 - 4, B.cols[B.cols.length - 1] + ex, B.rails[1] + 34 + 4];
};
const HD = H_SCENY.poklad;
const HF = H_SCENY.kolnierz;
const FL = NACZYNIE.flange.rOut;
/** Bryła kadru: prostokąt [x0, z0, x1, z1] w układzie kompleksu i wysokości w scenie od–do. */
const V = (x0, z0, x1, z1, h0, h1 = h0) => Object.freeze([x0, z0, x1, z1, h0, h1]);
const PIEC = V(XC - FL - 20, ZC - FL - 20, XC + FL + 20, ZC + FL + 20, HD, HF);
const POMOST = V(kx(KOMORA.deck.x0), kz(KOMORA.deck.z0), kx(KOMORA.deck.x1), kz(KOMORA.deck.z1), HF);
const KOMIN_V = V(KOMIN.stack.x - 80, KOMIN.stack.z - 80, KOMIN.stack.x + 80, KOMIN.stack.z + 80, HD, H_SCENY.komin);

/**
 * Kadr 1 (cały kompleks): obrys `OBRYS` z zapasem — od lica pokładu hali przy drodze (z 7 750) do końca pirsu i rufy statku
 * przy pirsie (z 13 450), od zachodniej krawędzi stanowiska (x −1 010) do końca placu odbioru kaset. Bryły kadru: pokład
 * zakładu (−940), stanowisko z pirsem i statkiem (płaszczyzna gry), piec i pomost (kołnierz +319), komin (+398), suwnice (+244).
 */
const TOP_ALL = Object.freeze([OBRYS[0] - 60, OBRYS[1] - 50, OBRYS[2] + 50, OBRYS[3] + 30]);
/** (runda 2, etap 2) Składy magazynu: posadzka i suwnice (do wierzchu wózka); (etap 4) obwiednia suwnic osobno. */
const MAG_K = V(...SKLAD(MAGAZYN.K), H_SCENY.magazyn0);
const MAG_R = V(...SKLAD(MAGAZYN.R), H_SCENY.magazyn0);
const SUW_K = V(...SUWNICE(MAGAZYN.K), H_SCENY.magazyn0, H_SCENY.magazyn1);
const SUW_R = V(...SUWNICE(MAGAZYN.R), H_SCENY.magazyn0, H_SCENY.magazyn1);
const VOL_ALL = Object.freeze([
  V(HALA_K.x0, HALA_K.z0, HALA_K.x1, HALA_K.z1, HD),
  ...POKLAD.pieces.map((p) => V(p.r[0], p.r[1], p.r[2], p.r[3], HD)),
  V(TOP_ALL[0], STANOWISKO.z0, STANOWISKO.x1, TOP_ALL[3], H_SCENY.stanowisko0, H_SCENY.stanowisko1),
  PIEC, POMOST, KOMIN_V, MAG_K, MAG_R, SUW_K, SUW_R
]);
/** Kadr 2 (ruda → piec, obrót −90°): stanowisko, estakada, pomost i piec (do wschodniej krawędzi kołnierza). */
const TOP_RUDA = Object.freeze([OBRYS[0] - 50, kz(-950), kx(700), OBRYS[3] + 30]);
const VOL_RUDA = Object.freeze([
  V(TOP_RUDA[0], STANOWISKO.z0, STANOWISKO.x1, TOP_RUDA[3], H_SCENY.stanowisko0, H_SCENY.stanowisko1),
  V(POMOST[0], TOP_RUDA[1], POMOST[2], POMOST[3], HF),
  V(PIEC[0], PIEC[1], TOP_RUDA[2], PIEC[3], HD, HF)
]);
/**
 * Kadr X (wyroby i MAGAZYN — runda 2, etap 2): oba składy (K na wschód od hali, R na południe) i koniec hali z kasetami,
 * zwijarkami i torami wyjazdu; bryły: posadzki i suwnice składów, wschodnia część pokładu hali.
 */
const TOP_ODBIOR = Object.freeze([SKLAD(MAGAZYN.R)[0] - 40, SKLAD(MAGAZYN.K)[1] - 40, SKLAD(MAGAZYN.K)[2] + 40, SKLAD(MAGAZYN.R)[3] + 40]);
const VOL_ODBIOR = Object.freeze([MAG_K, MAG_R, SUW_K, SUW_R, V(TOP_ODBIOR[0], HALA_K.z0, HALA_K.x1, HALA_K.z1, HD, HD + 240)]);
void ODBIOR;
/**
 * Kadr 3 (linia, dawny widok 1 dema wytopu): komora z kołnierzem, wylewka, rękaw, walcownia, nóż, kasety, zwijarki.
 * (runda 2) Bryły kadru: cały pokład hali (−940) i kołnierz kotła (+319 w konwencji gry) — dawniej pokład leżał 1 700 j. pod kamerą gry
 * i w perspektywie mieścił się cały w prostokącie `top1`; dziś leży bliżej i prostokąt na płaszczyźnie gry by go uciął.
 */
const TOP_LINIA = Object.freeze([kx(WIDOKI.top1[0]), kz(WIDOKI.top1[1]), kx(WIDOKI.top1[2]), kz(WIDOKI.top1[3])]);
const VOL_LINIA = Object.freeze([V(HALA_K.x0 + 400, HALA_K.z0 - 20, HALA_K.x1 + 30, HALA_K.z1 + 20, HD, HD + 240), V(XC - FL - 40, ZC - FL - 20, XC + FL + 20, ZC + FL + 20, HF)]);
/**
 * Kino przesypu: koniec taśmy rudy pod okapem przy wlocie zatoki. (etap 7) Kamera od strony estakady (zachód), nisko —
 * pod dachem okapu widać koniec taśmy rudy, spad ziarna i ogon taśmy komory w jednym kadrze. (runda 2) Taśma wjeżdża
 * pod górę do wlotu zatoki 434 j. nad płaszczyzną gry: kamera dalej (1 900 j.), cel na estakadzie 380 j. przed końcem
 * taśmy — w kadrze pochyła estakada z ziarnem, wlot w ścianie zatoki pod pomostem i płaszcz kotła za nim.
 */
const AT_PRZESYP = Object.freeze([KOMPLEKS.tail.x - 380, KOMPLEKS.tail.y - 120, KOMPLEKS.tail.z + 4]);

/**
 * Widoki: `top` — kadr z góry [x0, z0, x1, z1] (układ kompleksu) + `roll`; `cine` — kino: punkt w układzie kompleksu
 * (`k: 's'`, y — K-7; `follow` — za dzwonem ssawy) albo komory (`k: 'k'`, y komory), `az` / `el` / `dist`.
 * `from` — dawny klawisz w stronie elementu ('ruda 2', 'wytop 9'; '—' — nowy).
 */
export const VIEWS = Object.freeze([
  { key: '1', name: 'Cały kompleks', from: '—', sub: 'kamera gry: statek → ssawa → kopiec → taśma rudy estakadą pod górę → przesyp → komora → struga → rękaw → walcownia → nóż → kasety i kręgi → MAGAZYN WYROBÓW (składy K i R, suwnice, wydawanie)', top: TOP_ALL, vol: VOL_ALL, roll: 0 },
  { key: '2', name: 'Ruda → piec', from: 'ruda 1', sub: 'kamera gry, obrót −90°: ładownia, ssawa, cyklon, kopiec, zasuwy, taśma przez mur i estakadą pod górę do przesypu, komora z kulą', top: TOP_RUDA, vol: VOL_RUDA, roll: TOP_ROLL },
  { key: '3', name: 'Linia z góry', from: 'wytop 1', sub: 'kamera gry: komora, wylewka, struga, rękaw pola, bramy, F1–F3, odzgorzanie, nóż, chwyt, kasety, zwijarki', top: TOP_LINIA, vol: VOL_LINIA, roll: 0 },
  { key: 'X', name: 'Magazyn wyrobów', from: '—', sub: 'kamera gry: kasety → tor WYJAZD → przesuw → podnośnik → suwnica → skład K → wydawanie od drogi; kręgi → sanie → podnośnik → skład R → wydawanie; żar stygnących wyrobów', top: TOP_ODBIOR, vol: VOL_ODBIOR, roll: 0 },
  { key: 'Q', name: 'Ładownia i ssawa', from: 'ruda 2', sub: 'dzwon kopie lej, ziarna jadą po zboczu pod krawędź', cine: { k: 's', follow: true, y: 106, az: 2.45, el: 0.8, dist: 185 } },
  { key: 'W', name: 'Kopiec z ukosa', from: 'ruda 3', sub: 'struga z cyklonu, osypania, krater nad zasuwami', cine: { k: 's', at: [50, -70, 10550], az: 2.5, el: 0.24, dist: 640 } },
  { key: 'E', name: 'Wylot i lądowanie', from: 'ruda 4', sub: 'łuk ziaren z wylotu, odbicia, pył', cine: { k: 's', at: [170, 40, 10700], az: 2.75, el: 0.3, dist: 640 } },
  { key: 'R', name: 'Taśmociąg', from: 'ruda 5', sub: 'wyjście spod dna, łuk, brama w murze zasieku', cine: { k: 's', at: [-610, -50, 10430], az: 0.75, el: 0.5, dist: 430 } },
  { key: 'T', name: 'Przesyp', from: '—', sub: 'taśma rudy estakadą pod górę do wlotu zatoki pod pomostem kotła, okap przesypu, ogon taśmy komory, brama 0 g', cine: { k: 's', at: AT_PRZESYP.slice(), az: 2.75, el: 0.36, dist: 1900 } },
  { key: '4', name: 'Kupa i kula', from: 'wytop 2', sub: 'kupa rudy, docisk cewek, topienie, falowanie kuli', cine: { k: 'k', at: [0, -40, 0], az: -0.9, el: 1.02, dist: 940 } },
  { key: '5', name: 'Wlot ziaren', from: 'wytop 3', sub: 'taśma komory, brama 0 g, struga i spirala do środka', cine: { k: 'k', at: [-290, 10, 250], az: -0.85, el: 1.05, dist: 640 } },
  { key: '6', name: 'Żużel', from: 'wytop 4', sub: 'wyspy spływają na biegun, ssawa ściąga czapę nitką', cine: { k: 'k', at: [84, 286, 0], az: -1.25, el: 0.42, dist: 700 } },
  { key: '7', name: 'Zrzut', from: 'wytop 5', sub: 'wyświetlacz, spadek kuli, masa w leju, gardziel', cine: { k: 'k', at: [0, -430, 0], az: -0.72, el: 1.2, dist: 1180 } },
  { key: '8', name: 'Odbieralnik', from: 'wytop 6', sub: 'żużel z rurociągu stygnie w granulki', cine: { k: 'k', at: [366, 246, 280], az: 3.75, el: 0.74, dist: 370 } },
  { key: '9', name: 'Odciąg i zbiorniki', from: 'wytop 7', sub: 'rura tlenu z kołnierza do hali, zbiorniki z listwami napełnienia', cine: { k: 'k', ...WIDOKI.w7, at: WIDOKI.w7.at.slice() } },
  { key: '0', name: 'Wylewka i błona', from: 'wytop 8', sub: 'rura spod naczynia, wylewka z zaworem, struga w polu, rękaw, zacisk, gardziel G0', cine: { k: 'k', ...WIDOKI.w8, at: WIDOKI.w8.at.slice() } },
  { key: 'A', name: 'Walcowanie', from: 'wytop 9', sub: 'F1–F3, pętle, iskry zgorzeliny, odzgorzanie', cine: { k: 'k', ...WIDOKI.w9, at: WIDOKI.w9.at.slice() } },
  { key: 'S', name: 'Linia z ukosa', from: 'wytop 0', sub: 'naczynie nad halą, rura, wylewka, rękaw, linia do noża i zwijarek', cine: { k: 'k', ...WIDOKI.w0, at: WIDOKI.w0.at.slice() } },
  { key: 'D', name: 'Dzielenie', from: 'wytop D', sub: 'nóż tnie arkusze w locie, wózek łapie arkusz polem, przechył, grzebień, kaseta', cine: { k: 'k', ...WIDOKI_DZ.D, at: WIDOKI_DZ.D.at.slice() } },
  { key: 'Z', name: 'Zwijarki', from: 'wytop Z', sub: 'skrętarka, łuk, Z1 / Z2, krąg rośnie z drogi taśmy, wózek i sanie', cine: { k: 'k', ...WIDOKI_DZ.Z, at: WIDOKI_DZ.Z.at.slice() } },
  { key: 'C', name: 'Komin i smuga', from: '—', sub: 'odciąg komory → separator → kanał pod pokładem → filtr i wentylator → komin → smuga znoszona od zakładu', cine: { k: 's', at: [XC + 1590, 0, 11900], az: -0.35, el: 0.42, dist: 6000 } }
].map((v) => Object.freeze(v)));

/** Klawisze → widok (`KeyboardEvent.code`). */
export const KEYMAP = Object.freeze(Object.fromEntries(VIEWS.map((v) => [/^[0-9]$/.test(v.key) ? `Digit${v.key}` : `Key${v.key}`, v.key])));

/** Dawne widoki obu dem (pokrycie mapy klawiszy — test). */
export const DAWNE = Object.freeze({ ruda: ['1', '2', '3', '4', '5'], wytop: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', 'D', 'Z'] });

/**
 * Kadr z góry na prostokąt kompleksu [x0, z0, x1, z1] z obrotem kadru `roll` na ekranie W × H z panelem `panel` px
 * z prawej: `out` = { zoom [px / j.], x, z — środek kamery w układzie kompleksu, roll }.
 * (runda 2) `vol` — bryły kadru [x0, z0, x1, z1, h0, h1] (wysokość w scenie nad płaszczyzną gry): kamera gry patrzy
 * w perspektywie (pole `TOP_FOV`, wysokość (H / 2) / tg(FOV / 2) / zoom nad płaszczyzną), więc punkt na wysokości h
 * wychodzi na ekranie w skali K / (Hc − h). Kadr = największy zoom, przy którym wszystkie narożniki brył mieszczą się
 * w części ekranu bez panelu (połowienie po wysokości kamery; środek — w połowie dopuszczalnego przedziału). Bez `vol`
 * — prostokąt na płaszczyźnie gry (jak dotąd).
 */
export function frameTop(rect, roll, W, H, panel = 0, out = { zoom: 1, x: 0, z: 0, roll: 0 }, vol = null) {
  if (vol) return frameTopVol(vol, roll, W, H, panel, out);
  const [x0, z0, x1, z1] = rect;
  const rolled = Math.abs(Math.sin(roll)) > 0.5;
  const spanW = rolled ? z1 - z0 : x1 - x0;
  const spanH = rolled ? x1 - x0 : z1 - z0;
  const zoom = Math.min((Math.max(W, 640) - panel) / spanW, Math.max(H, 360) / spanH);
  const off = panel / 2 / zoom;
  out.zoom = zoom;
  out.roll = roll;
  out.x = (x0 + x1) / 2 + Math.cos(roll) * off;
  out.z = (z0 + z1) / 2 + Math.sin(roll) * off;
  return out;
}

/** Stała kamery z góry: K = (H / 2) / tg(FOV / 2) — wysokość kamery nad płaszczyzną gry = K / zoom [j.]. */
export const topK = (H) => (Math.max(H, 360) * 0.5) / Math.tan(TOP_FOV * 0.5 * Math.PI / 180);

/**
 * Rzut punktu (x, h, z) kompleksu kamerą z góry `cam` ({ zoom, x, z, roll } z `frameTop`) na ekranie W × H:
 * `out` = [px od lewej, px od góry] (bez panelu — współrzędne całego ekranu).
 */
export function projectTop(cam, x, h, z, W, H, out = [0, 0]) {
  const K = topK(H);
  const Hc = K / cam.zoom;
  const s = K / (Hc - h);
  const c = Math.cos(cam.roll);
  const sn = Math.sin(cam.roll);
  const dx = x - cam.x;
  const dz = z - cam.z;
  out[0] = Math.max(W, 640) * 0.5 + (dx * c + dz * sn) * s;
  out[1] = Math.max(H, 360) * 0.5 + (-dx * sn + dz * c) * s;
  return out;
}

function frameTopVol(vol, roll, W, H, panel, out) {
  const Ws = Math.max(W, 640);
  const Hs = Math.max(H, 360);
  const K = topK(H);
  const c = Math.cos(roll);
  const sn = Math.sin(roll);
  // narożniki brył w osiach ekranu: a — w prawo (cos, sin), b — w dół (−sin, cos); h — wysokość
  const pts = [];
  let hMax = -Infinity;
  for (const [x0, z0, x1, z1, h0, h1] of vol) {
    for (const x of [x0, x1]) for (const z of [z0, z1]) for (const h of [h0, h1]) { pts.push(x * c + z * sn, -x * sn + z * c, h); if (h > hMax) hMax = h; }
  }
  const n = pts.length / 3;
  const iv = [0, 0, 0, 0];
  // przedział dopuszczalnych środków kamery w osiach a, b przy wysokości kamery Hc
  const fit = (Hc) => {
    let loA = -Infinity; let hiA = Infinity; let loB = -Infinity; let hiB = Infinity;
    for (let i = 0; i < n; i++) {
      const a = pts[i * 3];
      const b = pts[i * 3 + 1];
      const k = (Hc - pts[i * 3 + 2]) / K;            // j. na px na wysokości punktu
      loA = Math.max(loA, a - (Ws * 0.5 - panel) * k);
      hiA = Math.min(hiA, a + Ws * 0.5 * k);
      loB = Math.max(loB, b - Hs * 0.5 * k);
      hiB = Math.min(hiB, b + Hs * 0.5 * k);
    }
    iv[0] = loA; iv[1] = hiA; iv[2] = loB; iv[3] = hiB;
    return loA <= hiA && loB <= hiB;
  };
  let lo = hMax + 1;
  let hi = Math.max(lo * 2, 1000);
  while (!fit(hi)) hi *= 2;
  for (let it = 0; it < 60; it++) { const m = (lo + hi) * 0.5; if (fit(m)) hi = m; else lo = m; }
  fit(hi);
  const ca = (iv[0] + iv[1]) * 0.5;
  const cb = (iv[2] + iv[3]) * 0.5;
  out.zoom = K / hi;
  out.roll = roll;
  out.x = ca * c - cb * sn;
  out.z = ca * sn + cb * c;
  return out;
}
