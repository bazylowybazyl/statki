// REŻYSER KADRU W RINGU TERRA NOVY (czyste: bez three, DOM i okna). Prowadzi kadr jak operator, który zna miejsce i pilota. Umowa:
// docs/nowa-gra/KONTRAKT-rezyser-kadru-ringu.md, stan i zasady: `.claude/rules/kamera.md`, „Nowa gra — reżyser kadru w ringu”.
//
// PODZIAŁ: `rezyserMiejsce.js` — gdzie jest okręt i jaki kadr jest bezpieczny; `rezyserUjecia.js` — które ujęcie; `cameraRig.js` (`stepRingDirector`,
// `applyCameraRigRingDirector`) — ruch i nałożenie na kadr; tutaj — klatka, prześwit oka, wejście z gry, przełącznik.
//
// Dzisiejsza kamera (`stepCameraRigRing`) liczy się obok bez zmian, a reżyser oddaje `D.kadr` z wagą. Przy wadze 0 gra bierze sam wynik tamtej, bit w bit.
//
//   D = utworzRezysera(uklad, tryb, { widoki });  k.ring.rezyser = D;     raz; `widoki` z `utworzPunktyWidokowe` (0,2–0,7 s, więc pod kurtyną)
//   wejscieRezysera(D, ctx, t)                                            klej, przed `krokKamery` tej klatki
//   krokRezysera(D, k, r, snap)                                           woła `krokKamery` po rozpoznaniu miejsca
import { RD, RING_DIRECTOR, armSpeed, createRingDirectorRig, roomSpeed, shotOfRingDirector, snapRingDirector, stepRingDirector } from '../../game/cameraRig.js';
import { DOK, KADR_POZA_RINGIEM, OK, SKALA, TOR, celeBezpieczne, gdzieJest, gladko, utworzMiejsce, zawin } from './rezyserMiejsce.js';
import { NASTAWY, UJECIA, WALKA, utworzWybor, wybierzUjecie } from './rezyserUjecia.js';
import { nowyWynik, utworzPunktyWidokowe } from './punktyWidokowe.js';
import { PRZESWIT_MAX } from './przeswitOka.js';

const { min, max, abs, sin, cos, sqrt, PI } = Math, DEG = 180 / PI;
/** TYMCZASOWY: czeka na ocenę użytkownika w grze. Potem wybrana wartość zostaje stałą, a wpis znika. */
export const PRZELACZNIK_REZYSERA = Object.freeze({
  id: 'rezyserRingu', nazwa: 'Reżyser kadru w ringu', krotko: 'reżyser kadru', tryb: 'naZywo', domyslna: 'filmowy',
  opis: 'Kamera w ringu sama pokazuje to, co ważne: obraca się ku miastu, Kołu i dworcom, schodzi nisko przed bramą, obejmuje wroga w walce i rozgląda się na postoju. Gdy strzelasz, obrót stoi. Spokojny: połowa wychyleń i bez rozglądania. Wyłączony: dawna kamera.',
  opcje: Object.freeze([{ wartosc: 'filmowy', etykieta: 'filmowy' }, { wartosc: 'spokojny', etykieta: 'spokojny (połowa wychyleń)' }, { wartosc: 'wylaczony', etykieta: 'wyłączony (dawna kamera)' }])
});
export const TRYBY_REZYSERA = Object.freeze(['filmowy', 'spokojny', 'wylaczony']);
/**
 * Prześwit [m]: oko, rogi bliskiej płaszczyzny, linia do okrętu. Kadr sprawdza się na całej drodze do `horyzont` sekund naprzód: gdyby od chwili `zwloka` zaczął uciekać,
 * ma nie zahaczyć o nic. `niepewnosc` — o ile metrów rośnie zapas na każdą sekundę lotu prosto, `wSkrecie` — ile więcej w skręcie; `ciasno` — tyle zapasu zostaje, gdy z pełnym nie da się nigdzie stanąć; `nagle` — bliżej ucieczka przyspiesza.
 */
export const PRZESWIT_KADRU = Object.freeze({ oko: 85, rog: 40, linia: 35, nagle: .3, ciasno: .45, horyzont: 5.2, zwloka: .4, niepewnosc: 10, wSkrecie: 40, skret: 3, zGory: 2850, kadlub: 90, naokolo: 15, przedDziob: 5.5 });
/** Numery w `D.q`: co sprawdzić (miejsce na kadr, chwila, część zapasu, droga ucieczki) i wynik (zapas, chwila, w której zabraknie miejsca, zmierzony odstęp); `LOT` — ile sekund okręt jeszcze poleci. */
const ROOM = 0, CHWILA = 1, MNOZ = 2, GORA = 3, ZAPAS = 4, DO = 5, ODSTEP = 6, LOT = 7;
const DECYZJA = .1, KROK_DECYZJI = DECYZJA / 3, KOLKO = 5, RUCH_MYSZY = 1.6;
/** Po strzale kadr stoi jeszcze `stoi` sekund (przerwa między seriami), a przez następne `wolno` obraca się najwyżej `tempo` °/s. Po ruchu kółkiem ujęcie stoi `kolko` sekund. */
const PO_OGNIU = Object.freeze({ stoi: 2, wolno: 3, tempo: 6, kolko: 3 });
/** Po ucieczce przed ścianą kadr czeka tyle decyzji (1,4 s), zanim zacznie wracać. */
const CZEKAJ = 14;
/** Tyle paneli interfejsu mieści się w spisie; tyle radianów na sekundę robi Atlas przy pełnym sterze po rozpędzeniu i tyle metrów na sekundę w pionie. */
const STREF = 12, ZWROT = .45, PION = 220;

export function utworzRezysera(uklad, tryb = 'filmowy', { widoki = null, dworce = false, rozjazdy = false } = {}) {
  const V = widoki ?? utworzPunktyWidokowe(uklad, { dworce, rozjazdy }), brama = V.id('BRAMA');
  const D = {
    V, P: V.przeswit, tryb, luk2: .5 / V.r,      // `luk2` — krzywizna ringu: na małym ringu oko 2,5 km za rufą jest o 60–70 m gdzie indziej, niż mówi prosta
    sila: tryb === 'spokojny' ? .5 : 1, R: createRingDirectorRig(), M: utworzMiejsce(), W: utworzWybor(V), wy: nowyWynik(),
    stropy: Int32Array.from(V.miejsca.filter((m) => m.pod === 'strop' && !m.tor), (m) => m.nr), brama: brama ? Float64Array.of(brama.luk - brama.dl / 2, brama.luk + brama.dl / 2) : null,
    okret: new Float64Array(OK.ILE), czynny: false, T: 0, Hman: 0, aspekt: 16 / 9, maly: 1, predkosc: 0, kolko: 0, recznie: false, doDecyzji: 0, faza: 0, byl: 0, kurs0: NaN, z0: NaN, x0: 0, y0: 0,
    // waga reżysera 0…1 (przełącznik), jej tempo i cel
    waga: 0, wagaT: 1, wagaCzas: 1.4, wagaOd: 0, wagaDo: 0,
    xPrawo: NASTAWY.miejsceX, xLewo: NASTAWY.miejsceX, xLista: 1,
    P1: { look: 0, tilt: 0, log: 0, lift: 0, side: .5, room: 2, up: 1 }, z: new Float64Array(12), zap: new Float64Array(RD.COUNT), goal0: new Float64Array(3), q: new Float64Array(8),
    // prześwit: ile z ujęcia wolno, droga ucieczki (1 — w górę, 0 — krótsze ramię), część zapasu, czy trwa szukanie i ślad ostatnio sprawdzonego kadru
    wolno: 2, gora: 1, mnoz: 1, szuka: false, pilne: false, stoi: false, trzyma: 0, krotko: 0, czekaj: 0, spozniony: false, skretZa: 0, vzZa: 0, slad: new Float64Array(12).fill(NaN), bezZmian: 0,
    szybko: 0, poOgniu: 0, strefy: new Float64Array(4 * STREF), ileStref: 0,
    /** Kadr tej klatki dla rigu. `dLog` dolicza się do zoomu na ekranie, także w wolnej kamerze. */
    kadr: { waga: 0, wRingu: 0, az: 0, kat: 40, x: 0, nad: 0, dLog: 0, lead: [0, 0, 0] },
    /** Wejście z gry na tę klatkę. `cel` — [waga, X, Y, Z sceny, promień]; `ruch` — sekundy od ruchu myszy, które jeszcze się liczą. */
    we: { pauza: false, strzela: false, celuje: false, ster: false, skret: 0, pion: 0, ruch: 0, mx: NaN, my: NaN, cel: new Float64Array(5) }
  };
  return D;
}
/** Nowe miejsce okrętu (F9, podejście): reżyser zaczyna od czystego stanu, bez śladu po poprzednim kadrze. */
export function zerujRezysera(D) { if (!D) return; D.czynny = D.M.wRingu = D.M.zBramy = false; D.waga = D.kadr.waga = D.kadr.dLog = 0; D.kurs0 = D.z0 = NaN; D.W.bezczynny = D.W.faza = D.W.otwarcie = 0; D.W.bylaCiasna = false; D.W.rodzajU = D.W.naBok = 0; D.W.nr = D.W.nrOtwarcia = -1; D.W.czas = 99; D.W.zwrot = D.W.poZwrocie = D.W.poPostoju = 0; D.poOgniu = 0; D.wolno = 2; D.slad.fill(NaN); }
export function ustawTrybRezysera(D, tryb) { if (D && TRYBY_REZYSERA.includes(tryb)) { D.tryb = tryb; if (tryb !== 'wylaczony') D.sila = tryb === 'spokojny' ? .5 : 1; } }
/** Kółko myszy: wielkość kadru należy do gracza, reżyser przez kilka sekund nie dokłada własnej. */
export function kolkoRezysera(D) { if (D) D.kolko = KOLKO; }

// ─────────────────────────────────────────────────────────────────────────────────────────────── wejście z gry
/** Co robi gracz i co zasłania interfejs. `ctx` i `t` jak w hakach modułów (`src/gra/moduly.js`). */
export function wejscieRezysera(D, ctx, t) {
  const E = D.we, m = ctx.S?.mysz, w = t.wej, fiz = ctx.fiz, hak = ctx.hak, W = ctx.okno?.W || 1920, H = ctx.okno?.H || 1080;
  E.pauza = !!ctx.S?.pauza;
  if (m) { if (abs(m.x - E.mx) + abs(m.y - E.my) > 3) E.ruch = RUCH_MYSZY; E.mx = m.x; E.my = m.y; }
  // Klik w trybie wież zabiera moduł walki, zanim powłoka zapisze `mysz.lewy`, więc o ogniu mówi jego spust. Wskazywanie celów (Ctrl, C) i nakierowanie superbroni też potrzebują stojącego obrazu.
  const namiar = hak?.interfejs?.celNamiaru?.() ?? null, bron = hak?.walka; E.strzela = !!(m && (m.lewy || m.prawy)) || !!(bron && (bron.spust || bron.namierzanie)) || !!ctx.superbronie?.wybor;
  E.celuje = E.strzela || (E.ruch > 0 && (!!namiar || !!ctx.kam?.bitwa?.cele));
  E.ster = !!(w && (w.naprzod || w.wstecz || w.lewo || w.prawo || w.gora || w.dol || w.bokL || w.bokP || w.dziobGora || w.dziobDol || w.beczkaL || w.beczkaP));
  E.skret = w ? (w.lewo ? 1 : 0) - (w.prawo ? 1 : 0) : 0; E.pion = w ? (w.gora ? 1 : 0) - (w.dol ? 1 : 0) : 0;
  // cel gracza: namiar T, odcinek TRAVEL TO, zamówiona platforma kolei
  const c = E.cel, u = ctx.u; c[0] = 0;
  const trasa = fiz?.napedStan?.podroz, pt = trasa?.trasa?.[trasa.i], kol = ctx.tor?.miejsceWsiadania?.() ?? null;
  if (namiar && !namiar.dead && !namiar.isWreck && Number.isFinite(namiar.x)) { c[0] = 1; c[1] = namiar.x; c[2] = -namiar.y; c[3] = namiar.z || 0; c[4] = namiar.radius || 100; }
  else if (pt && u) { c[0] = 1; c[1] = u.X + pt.x; c[2] = u.Y + pt.y; c[3] = pt.z || 0; c[4] = 300; }
  else if (kol) { c[0] = 1; c[1] = kol.x; c[2] = kol.y; c[3] = 0; c[4] = 600; }
  // Panele przy górnych rogach zabierają miejsce oglądanym budowlom: miejsce staje bliżej środka, tuż obok panelu.
  D.ileStref = 0; let prawo = 1, lewo = 0; const s = hak?.interfejs?.strefyUi?.() ?? null;
  if (s) for (let i = 0; i < s.length; i++) { const q = s[i]; if (!(q.x1 > q.x0 && q.y1 > q.y0) || q.x1 - q.x0 > W * .6) continue; if (D.ileStref < STREF) { const j = 4 * D.ileStref++, F = D.strefy; F[j] = q.x0 / W; F[j + 1] = q.y0 / H; F[j + 2] = q.x1 / W; F[j + 3] = q.y1 / H; } if (q.y0 > H * .3) continue; if (q.x1 > W * .9 && q.x0 > W * .55) prawo = min(prawo, q.x0 / W); else if (q.x0 < W * .1 && q.x1 < W * .45) lewo = max(lewo, q.x1 / W); }
  D.xLista = prawo - .5; D.xPrawo = min(NASTAWY.miejsceX, max(.08, (prawo - .5) * .72)); D.xLewo = min(NASTAWY.miejsceX, max(.08, (.5 - lewo) * .72));
}

// ─────────────────────────────────────────────────────────────────────────────────────────────── prześwit
/** Kadr z miejscem `D.q[ROOM]` za `D.q[CHWILA]` sekund, gdy okręt leci i skręca tak jak teraz → `D.z`: oko względem okrętu (0–2), odległość 3, cos i sin kierunku 4, 5, sin i cos pochylenia 6, 7, okręt (luk, bok, z) 8–10. */
function kadrZa(D) {
  const R = D.R, M = D.M, O = D.okret, Q = D.P1, z = D.z, w = D.zap, p = R.pos, g = R.goal, t = D.q[CHWILA], lot = D.q[LOT], o = RING_DIRECTOR.shotOmega;
  // sprężyny dojeżdżają do celu, więc za chwilę kadr będzie bliżej ujęcia niż dziś
  const e = (1 + o * t) * Math.exp(-o * t), stoi = R.hold[0] > .5;
  for (let i = RD.safeTilt; i <= RD.side; i++) { w[i] = p[i]; if (!stoi || i < RD.look) p[i] = g[i] + (p[i] - g[i]) * e; }
  Q.room = D.q[ROOM]; Q.up = D.q[GORA]; shotOfRingDirector(R, Q);
  for (let i = RD.safeTilt; i <= RD.side; i++) p[i] = w[i];
  const h = Math.exp(D.Hman + Q.log), d = h / SKALA, chi = (D.T + p[RD.turn] * e + Q.look) / DEG - M.azTan + D.skretZa * min(t, PRZESWIT_KADRU.skret), c = cos(chi), s = sin(chi), K = Q.tilt / DEG, sk = sin(K), ck = cos(K), X = (.5 - Q.side) * D.aspekt * h, sa = sin(M.azTan), ca = cos(M.azTan);
  z[0] = X * s - d * sk * c; z[1] = -X * c - d * sk * s + z[0] * z[0] * D.luk2; z[0] /= 1 + 2 * D.luk2 * (M.bok + z[1]); z[2] = Q.lift * h + d * ck; z[3] = d; z[4] = c; z[5] = s; z[6] = sk; z[7] = ck;
  z[8] = M.luk + (O[OK.vy] * ca - O[OK.vx] * sa) * lot; z[9] = M.bok - (O[OK.vx] * ca + O[OK.vy] * sa) * lot; z[10] = O[OK.z] + D.vzZa * lot;
}
/** Ile metrów ponad potrzebny zapas mają oko i cztery rogi bliskiej płaszczyzny → `D.q[ZAPAS]`. Rogi leżą blisko oka, więc przy dużym odstępie nie trzeba o nie pytać. */
function zapasOka(D) {
  const z = D.z, q = D.q, P = D.P, T = P.T, N = PRZESWIT_KADRU, m = q[MNOZ], w = m === 1 ? min(q[CHWILA], 2.4) * (N.niepewnosc + N.wSkrecie * min(1, abs(D.skretZa) * 7)) : 0, n = z[3] * .1, ty = n * SKALA / 2, tx = ty * D.aspekt, bok2 = tx * tx + ty * ty, rog = N.rog * m + w;
  T[0] = z[8] + z[0]; T[1] = z[9] + z[1]; T[2] = z[10] + z[2]; P.licz(); const oko = q[ODSTEP] = T[3]; q[ZAPAS] = oko - N.oko * m - w;
  if (oko >= PRZESWIT_MAX || oko > sqrt(n * n + bok2) + rog || q[ZAPAS] < 0) return;
  const px = z[8] + z[0] + n * z[6] * z[4], py = z[9] + z[1] + n * z[6] * z[5], pz = z[10] + z[2] - n * z[7]; T[0] = px; T[1] = py; T[2] = pz; P.licz(); if (T[3] > sqrt(bok2) + rog) return;
  for (let i = 0; i < 4; i++) {
    const u = i & 1 ? tx : -tx, v = i & 2 ? ty : -ty; T[0] = px + u * z[5] + v * z[7] * z[4]; T[1] = py - u * z[4] + v * z[7] * z[5]; T[2] = pz + v * z[6]; P.licz(); if (T[3] - rog < q[ZAPAS]) q[ZAPAS] = T[3] - rog;
  }
}
/** To samo dla linii od okrętu do oka, krokami tak długimi, jak pozwala prześwit: cienki most pośrodku też zatrzymuje ramię, zamiast zostać między okrętem a kamerą. */
function zapasLinii(D) {
  const z = D.z, q = D.q, P = D.P, T = P.T, d = z[3], ma = PRZESWIT_KADRU.linia * q[MNOZ]; q[ZAPAS] = 1e9;
  for (let s = d * .14, i = 0; s < d - 60 && i < 40; i++) { const f = s / d; T[0] = z[8] + z[0] * f; T[1] = z[9] + z[1] * f; T[2] = z[10] + z[2] * f; P.licz(); if (T[3] - ma < q[ZAPAS]) { q[ZAPAS] = T[3] - ma; if (q[ZAPAS] < 0) return; } s += max(50, T[3] * .9); }
}
/** Czy kadr z miejscem `start` jest bezpieczny przez cały horyzont: stojąc tak, jak stoi, albo uciekając planowym tempem. `D.q[DO]` — chwila, w której zabraknie miejsca, albo horyzont. */
const zdazy = (D, start, gora) => drogaOka(D, start, gora, false) || start > 0 && drogaOka(D, start, gora, true);
/** Droga oka krokami tak długimi, jak pozwala prześwit, więc żaden komin nie zmieści się między sprawdzonymi chwilami. `cofa` — po chwili zwłoki kadr ucieka przed ścianą. */
function drogaOka(D, start, gora, cofa) {
  const q = D.q, N = PRZESWIT_KADRU, O = D.okret, T = D.P.T, z = D.z, su = roomSpeed(D.R) * .85, sa = armSpeed(D.R) * .85, V = D.predkosc + abs(D.vzZa) + abs(D.skretZa) * 3400 + 150; q[GORA] = gora; let linia = 0, lot = 0, kadlub = N.kadlub, stoi = false;
  for (let t = 0, i = 0; t <= N.horyzont && i < 48; i++) {
    const w = cofa ? max(0, t - N.zwloka) : 0, t1 = start > 1 ? (start - 1) / su : 0; q[ROOM] = max(0, w < t1 ? start - su * w : min(start, 1) - sa * (w - t1)); q[CHWILA] = t; q[LOT] = stoi ? lot : t; kadrZa(D);
    // sam okręt nie przeleci przez grunt ani przez mur: kto spada na dno kanału, tam się zatrzyma, więc kadr nie ucieka przed czymś, czego nie będzie
    if (!stoi) { T[0] = z[8]; T[1] = z[9]; T[2] = z[10]; D.P.licz(); if (i === 0) kadlub = min(kadlub, T[3] * .6); else if (T[3] < kadlub) { stoi = true; q[LOT] = lot; kadrZa(D); } if (!stoi) lot = t; }
    zapasOka(D);
    const zapas = q[ZAPAS]; if (zapas < 0) { q[DO] = t; return false; }
    if (t >= linia) { zapasLinii(D); if (q[ZAPAS] < 0) { q[DO] = t; return false; } linia = t + .45; }
    t += min(.7, max(.1, zapas * .9 / V));
  }
  q[DO] = N.horyzont; return true;
}
/** Czy kadr z miejscem `room` jest wolny w tej chwili, z częścią zapasu `mnoz`. */
function wolnyTeraz(D, room, mnoz) {
  const q = D.q; q[ROOM] = room; q[CHWILA] = q[LOT] = 0; q[MNOZ] = mnoz; q[GORA] = D.R.pos[RD.up]; kadrZa(D); zapasOka(D); if (q[ZAPAS] < 0) return false; zapasLinii(D); return q[ZAPAS] >= 0;
}
/** Nigdzie nie ma pełnego miejsca (okręt sam stoi w ciasnocie, a budowle zasłaniają go z każdej strony): najlepszy z kilku kadrów, najchętniej blisko tego, który stoi. Najpierw oko poza murem, potem widoczny okręt. */
function najmniejZly(D) {
  const q = D.q, room = D.R.pos[RD.room], gora = D.gora; let naj = -1e9; q[MNOZ] = PRZESWIT_KADRU.ciasno;
  for (let g = 1; g >= 0; g--) for (let i = 0; i < 9; i++) {
    let o = -90 * abs(i / 4 - room) - (g !== gora && i < 4 ? 120 : 0); q[ROOM] = i / 4; q[GORA] = g;
    for (let j = 0; j < 2; j++) { q[CHWILA] = q[LOT] = j ? 1.1 : .2; kadrZa(D); zapasOka(D); const e = max(-400, min(q[ODSTEP], q[ZAPAS], 250)); o += e; if (e > 0) { zapasLinii(D); if (q[ZAPAS] >= 0) o += 150; } }
    if (o > naj) { naj = o; D.wolno = i / 4; if (i < 4) D.gora = g; }
  }
  D.trzyma = 4;
}
/** Czy kadr stoi w miejscu od ponad sekundy: wtedy prześwitu nie trzeba liczyć od nowa. W `D.slad` leży ostatnio sprawdzony kadr, każda liczba w swojej skali. */
function bezZmian(D) {
  const S = D.slad, N = D.zap, M = D.M, O = D.okret, p = D.R.pos, g = D.R.goal; let ruch = D.predkosc > 6 || abs(O[OK.skret]) > .004;
  N[0] = M.luk; N[1] = M.bok; N[2] = O[OK.z]; N[3] = (D.T + p[RD.turn]) * 30; N[4] = p[RD.room] * 300; N[5] = p[RD.safeLog] * 1000; N[6] = D.Hman * 1000; N[7] = p[RD.look] * 15; N[8] = p[RD.tilt] * 15; N[9] = p[RD.log] * 600; N[10] = p[RD.lift] * 600; N[11] = p[RD.side] * 600;
  for (let i = 0; i < 12; i++) if (!(abs(N[i] - S[i]) < 4)) ruch = true;
  if (ruch) { S.set(N); D.bezZmian = 0; return false; }
  return ++D.bezZmian > 12 && abs(g[RD.look] - p[RD.look]) < .6 && abs(g[RD.room] - p[RD.room]) < .02;
}
/** Ile z ujęcia wolno (`D.wolno`) i którędy uciekać (`D.gora`), po kawałku w trzech klatkach decyzji: najpierw całe ujęcie, potem okolica tego, co było wolno przed chwilą, na końcu druga droga. */
function szukajMiejsca(D, faza) {
  const q = D.q, p = D.R.pos, wolnaZmiana = p[RD.room] >= .98;
  if (faza === 0) {
    if (D.trzyma > 0) { D.szuka = false; q[MNOZ] = PRZESWIT_KADRU.ciasno; if (zdazy(D, D.wolno, D.gora)) D.trzyma = 0; else { if (--D.trzyma === 0) najmniejZly(D); return; } }
    if (D.mnoz < 1) { q[MNOZ] = 1; if (zdazy(D, min(D.wolno, 2), D.gora)) D.mnoz = 1; }
    q[MNOZ] = D.mnoz; D.szuka = !zdazy(D, 2, D.gora); if (!D.szuka) { D.wolno = 2; if (wolnaZmiana) D.gora = D.M.ciasno > .55 ? 0 : 1; } else if (D.wolno > 1.7) D.wolno = 1.7;
    return;
  }
  if (!D.szuka) { D.spozniony = false; return; } q[MNOZ] = D.mnoz; const w = D.wolno;
  if (faza === 1) D.spozniony = p[RD.room] > w + .15 && !zdazy(D, p[RD.room], D.gora) && q[DO] < 1.1;      // kadr nie nadąża za planem, a ściana jest już blisko
  if (zdazy(D, w, D.gora)) { if (w < 1.9 && zdazy(D, w + .12, D.gora)) D.wolno = w + .12; } else if (w > .12 && zdazy(D, w - .12, D.gora)) D.wolno = w - .12; else D.wolno = max(0, w - .4);
  if (faza !== 2) return; if (D.wolno > .9) { D.krotko = 0; return; }
  // Droga w górę jest lepsza: okręt zostaje mały i widać go całego. Krótkie ramię tylko tam, gdzie nad okrętem wisi strop, i kadr co pół sekundy sprawdza, czy da się już wrócić na tamtą.
  const zle = D.wolno === 0 && !zdazy(D, 0, D.gora), ile = zle ? q[DO] : 0;
  if (D.gora === 0 && !zle) { if (wolnaZmiana || ++D.krotko % 5 === 0) if (zdazy(D, wolnaZmiana ? .3 : min(.6, p[RD.room]), 1)) { D.gora = 1; D.wolno = wolnaZmiana ? .3 : min(.6, p[RD.room]); D.krotko = 0; } return; }
  if (!zle) return;
  if (D.mnoz === 1 && D.gora === 1 && D.M.ciasno < .5) D.mnoz = PRZESWIT_KADRU.ciasno; else if (zdazy(D, 0, 1 - D.gora)) D.gora = 1 - D.gora; else if (D.mnoz === 1) D.mnoz = PRZESWIT_KADRU.ciasno; else if (ile < 2) najmniejZly(D);
}

// ─────────────────────────────────────────────────────────────────────────────────────────────── klatka
/**
 * Decyzja dziesięć razy na sekundę, rozłożona na trzy klatki co 1/30 s, żeby żadna nie płaciła za całość: wybór ujęcia i prześwit całego kadru, potem szukanie, ile z niego
 * wolno. W każdej z nich sprawdza się też kadr, który stoi teraz: gdy plan nie zdążył (nagły zwrot przy ścianie), ucieczka przyspiesza, ale nigdy nie przeskakuje.
 */
function decyzja(D, k, r, faza) {
  const R = D.R, g = R.goal, p = R.pos, wlasny = D.M.kto === TOR || D.M.kto === DOK; if (faza === 0) wybierzUjecie(D, k, r, DECYZJA);
  if (wlasny || !D.M.wRingu) { g[RD.room] = 2; g[RD.up] = 1; D.wolno = 2; D.pilne = false; return; }      // tor i dok mają własne, sprawdzone ujęcia
  if (faza === 0) D.stoi = bezZmian(D); if (D.stoi) return;
  // wciśnięty ster rozpędzi obrót, zanim widać to w kursie: oko trzy kilometry za rufą musi wiedzieć o zwrocie od pierwszej chwili; tak samo wznoszenie i opadanie
  const om = D.okret[OK.skret], s = D.we.skret, vz = D.okret[OK.vz], q = D.we.pion; D.skretZa = s && s * om > -.02 ? s * max(abs(om), min(ZWROT, abs(om) + .25)) : om; D.vzZa = q && q * vz > -20 ? q * max(abs(vz), min(PION, abs(vz) + 120)) : vz;
  szukajMiejsca(D, faza);
  let w = D.wolno; g[RD.up] = D.gora; if (p[RD.room] >= .999) { p[RD.up] = D.gora; R.vel[RD.up] = 0; }
  // Ramię wydłuża się tylko wtedy, gdy po drodze nic nie stoi: za belką mostu bywa wolno, ale kamera nie może przez nią przejechać.
  if (w > p[RD.room] + .05 && p[RD.room] < 1 && D.trzyma === 0) for (let i = 1; i < 3; i++) if (!wolnyTeraz(D, min(w, p[RD.room] + i * .14), PRZESWIT_KADRU.ciasno)) { w = p[RD.room]; break; }
  // Po ucieczce kadr wraca dopiero, gdy od chwili nic go nie goni: między kominami nabrzeża nie faluje w górę i w dół.
  if (w < g[RD.room]) { if (w < g[RD.room] - .1) D.czekaj = CZEKAJ; g[RD.room] = w; } else if (faza === 2 && D.czekaj > 0) D.czekaj--; else if (D.czekaj === 0 && (w > g[RD.room] + .14 || w === 2)) g[RD.room] = w;
  D.pilne = p[RD.inside] > .9 && D.trzyma === 0 && (!wolnyTeraz(D, p[RD.room], PRZESWIT_KADRU.nagle) ? (g[RD.room] = max(0, min(g[RD.room], p[RD.room] - .3)), true) : D.spozniony);
}
/** Kadr stoi od razu tam, gdzie ma stać: `log` — wysokość kadru z ekranu, od której ma dojechać (NaN — też od razu). */
function wstaw(D, k, r, log) {
  const R = D.R, p = R.pos, g = R.goal; p[RD.turn] = g[RD.turn] = R.vel[RD.turn] = 0; g[RD.inside] = 1; g[RD.room] = 2;
  g[RD.up] = p[RD.up] = D.gora = 1; D.wolno = 2; D.mnoz = 1; D.pilne = false; D.trzyma = D.czekaj = 0; D.slad.fill(NaN); for (let i = 0; i < 3; i++) { celeBezpieczne(D, k, r); p[RD.safeLog] = g[RD.safeLog]; ucieczka(D, k); }
  const wlasny = D.M.kto === TOR || D.M.kto === DOK;
  // kilka pełnych decyzji od razu: pierwsza wybiera ujęcie, następne szukają, ile z niego wolno, każda od całego kadru
  D.doDecyzji = 0; D.faza = 0; D.W.czas = max(D.W.czas, NASTAWY.najkrocej); for (let i = 0; i < 7; i++) { for (let j = 0; j < 3; j++) { p[RD.room] = 2; decyzja(D, k, r, j); if (!wlasny) g[RD.safeLog] = min(g[RD.safeLog], g[RD.log]); } snapRingDirector(R); if (D.wolno === 2 && i > 1) break; }
  p[RD.room] = g[RD.room] = D.wolno; p[RD.up] = g[RD.up] = D.gora;
  R.hold[0] = R.hold[1] = 0; if (Number.isFinite(log)) { p[RD.log] = p[RD.safeLog] = log - D.Hman; p[RD.room] = max(1, p[RD.room]); }
  D.goal0[0] = g[RD.safeTilt]; D.goal0[1] = g[RD.safeLog]; D.goal0[2] = g[RD.safeLift]; D.byl = D.M.kto;
}
/** Końce obu dróg ucieczki: najkrótsze ramię mieści rufę przed bliską płaszczyzną rzutu, a kadr z góry cały okręt. */
function ucieczka(D, k) {
  const E = D.R.escape, dl = k.okret ? k.okret[0] : 1700, N = PRZESWIT_KADRU, krotkie = max(1000 * D.maly, (dl / 2 + 120) / .9), zGory = N.zGory * max(D.maly, dl / 1700);
  E[0] = min(0, Math.log(krotkie * SKALA) - D.Hman - D.R.pos[RD.safeLog]); E[1] = N.naokolo; E[2] = Math.log(zGory * SKALA) - D.Hman; E[3] = N.przedDziob; E[4] = SKALA;
}
/** Wysokość kadru z ostatniej klatki wolnej kamery: z niej kadr dojeżdża po powrocie, także gdy gracz ruszył w niej kółkiem. */
const wysNaEkranie = (k) => Math.log(k.cam.odleglosc * SKALA);

/**
 * Klatka reżysera. `D.okret` wypełnia `krokKamery` (miejsce, kurs, prędkość, dt), `r` jest po `rozpoznajRing` i `stepCameraRigRing`. `snap` — okręt właśnie
 * stanął w nowym miejscu.
 */
export function krokRezysera(D, k, r, snap) {
  const O = D.okret, R = D.R, p = R.pos, g = R.goal, M = D.M, K = D.kadr, kurs = O[OK.kurs]; let dt = O[OK.dt];
  if (r.start) { zerujRezysera(D); return; }      // okręt dopiero leci na miejsce startu
  // Skok napędu i hipercruise: reżyser sam obraca kadr do widoku z góry i dopiero tam oddaje go dawnej kamerze, więc nie kręcą obie naraz.
  const chce = D.tryb !== 'wylaczony' && r.tryb === 'auto', naped = k.bitwa.blokada, zWolnej = k.powrotT === 0;
  if (chce && naped || !chce && D.tryb !== 'wylaczony') D.szybko = 8; else D.szybko = max(0, D.szybko - dt);
  if (!D.czynny && (!chce || naped)) { K.waga = K.dLog = 0; D.kurs0 = D.z0 = NaN; return; }      // śpi i niczego nie pamięta: po przebudzeniu zwykły lot nie jest przestawieniem okrętu
  D.aspekt = k.viewW / k.viewH; D.maly = k.okret ? min(1, max(.46, k.okret[0] / 1700 * 1.85)) : 1; D.predkosc = sqrt(O[OK.vx] ** 2 + O[OK.vy] ** 2 + O[OK.vz] ** 2);
  // skręt i wznoszenie z położenia, lekko wygładzone
  const skok = Number.isFinite(D.kurs0) ? zawin(kurs - D.kurs0) : 0, przerzut = Number.isFinite(D.z0) && abs(O[OK.x] - D.x0) + abs(O[OK.y] - D.y0) > 4000 + 3 * D.predkosc * dt;
  if (dt > 0) { const e = 1 - Math.exp(-dt * 7); O[OK.skret] += (skok / dt - O[OK.skret]) * e; O[OK.vz] += ((Number.isFinite(D.z0) ? (O[OK.z] - D.z0) / dt : 0) - O[OK.vz]) * e; }
  D.kurs0 = kurs; D.z0 = O[OK.z]; D.x0 = O[OK.x]; D.y0 = O[OK.y];

  gdzieJest(D, r); if (naped) { M.wRingu = false; M.kto = 0; } const T1 = M.wRingu ? M.T : 0;
  if (!D.czynny) {
    if (!M.wRingu) { K.waga = K.dLog = 0; return; }
    // wejście w ring; zegar ujęć rusza od następnej klatki
    D.T = T1; D.czynny = true; dt = 0;
    if (snap || zWolnej || przerzut) { wstaw(D, k, r, zWolnej && !snap ? wysNaEkranie(k) : NaN); D.waga = 1; D.wagaT = 1; D.wagaDo = 1; }
    else if (r.w < .02 || D.szybko > 0 && abs(k.kat - (k.katPoza ?? KADR_POZA_RINGIEM)) < 1) { wstaw(D, k, r, NaN); p[RD.turn] = zawin((k.az - T1) / DEG) * DEG; p[RD.inside] = R.vel[RD.inside] = p[RD.look] = R.soft[RD.look] = 0; p[RD.side] = R.soft[RD.side] = .5; D.waga = 1; D.wagaT = 1; D.wagaDo = 1; }
    else { wstaw(D, k, r, NaN); D.waga = 0; D.wagaT = 1; D.wagaDo = 0; }      // włączony w środku lotu: przejście z dawnej kamery
  } else if (snap || zWolnej || przerzut) {
    D.T = T1; dt = 0; const log = zWolnej && !snap ? wysNaEkranie(k) : NaN; wstaw(D, k, r, log); if (chce) { D.waga = 1; D.wagaT = 1; D.wagaDo = 1; } if (!M.wRingu && !zWolnej) p[RD.inside] = 0;
  } else {
    // Kierunek prowadzenia: to, co wynika ze skrętu okrętu i z krzywizny ringu, przechodzi od razu, a skok do innego prowadzenia rozjeżdża sprężyna.
    const zmiana = zawin((T1 - D.T) / DEG) * DEG, wolno = M.kto === TOR && D.byl === TOR ? 1e9 : M.wRingu ? abs(skok) * DEG * 1.6 + 1.2 * dt : 0, od_razu = max(-wolno, min(wolno, zmiana));
    D.T += zmiana; p[RD.turn] -= zmiana - od_razu; if (abs(p[RD.turn]) > 180) p[RD.turn] -= 360 * Math.sign(p[RD.turn]);
  }

  // cele kadru bezpiecznego; kółko i szyna przechodzą od razu, każda inna zmiana wielkości idzie sprężyną
  const H0 = D.Hman; celeBezpieczne(D, k, r); if (M.kto !== TOR && M.kto !== DOK) { g[RD.safeLog] = min(g[RD.safeLog], g[RD.log]); if (M.ciasno < .3) g[RD.safeTilt] = min(g[RD.safeTilt], g[RD.tilt]); }      // cofając się przed ścianą, kadr nie oddala się od okrętu i nie kładzie, zanim zacznie iść w górę
  ucieczka(D, k); const dH = D.Hman - H0;
  if (D.byl === M.kto && !(D.kolko > KOLKO - 1.6) && M.kto !== TOR) { p[RD.log] -= dH; p[RD.safeLog] -= dH; R.soft[RD.log] -= dH; }
  else if (D.byl !== M.kto && (M.kto === TOR || D.byl === TOR)) { p[RD.log] -= dH; p[RD.safeLog] -= dH; R.soft[RD.log] -= dH; }
  if (M.kto === TOR && D.byl === TOR) for (let i = 0; i < 3; i++) { const j = RD.safeTilt + i, q = g[j] - D.goal0[i]; p[j] += q; const n = i === 0 ? RD.tilt : i === 1 ? RD.log : RD.lift; p[n] += q; R.soft[n] += q; g[n] = g[j]; }
  D.goal0[0] = g[RD.safeTilt]; D.goal0[1] = g[RD.safeLog]; D.goal0[2] = g[RD.safeLift]; D.byl = M.kto;
  // Wejście i wyjście to jeden ruch: kadr schodzi za rufę (albo wraca do widoku z góry) razem z obrotem, a nie przed nim.
  const doObrotu = .94 * gladko((abs(p[RD.turn]) - 12) / 120); g[RD.inside] = M.wRingu ? 1 - doObrotu : doObrotu;

  // Strzał zatrzymuje kadr zawsze, także w krótkich przerwach między seriami. Sam ruch celownika — dopiero gdy kadr dojechał: inaczej w walce, gdzie mysz nie staje nigdy, wróg zostałby poza ekranem.
  const E = D.we, stoi = E.pauza; if (E.strzela) D.poOgniu = PO_OGNIU.stoi + PO_OGNIU.wolno; else if (!stoi) D.poOgniu = max(0, D.poOgniu - dt);
  const ogien = D.poOgniu > PO_OGNIU.wolno, celuje = !naped && (stoi || ogien || (E.celuje && abs(g[RD.look] - p[RD.look]) < 2 && abs(g[RD.tilt] - p[RD.tilt]) < 2 && abs(g[RD.log] - p[RD.log]) < .05)), trzymaj = celuje || !naped && D.kolko > KOLKO - PO_OGNIU.kolko;
  const Q = R.tempo; Q[0] = D.szybko > 0 ? .1 + .9 * gladko((abs(p[RD.turn]) - 4) / 50) : 0; Q[1] += ((D.W.rodzajU === WALKA ? 1 : 0) - Q[1]) * min(1, dt * 4); Q[2] = D.poOgniu > 0 && !ogien ? PO_OGNIU.tempo : 99;
  stepRingDirector(R, dt, trzymaj, celuje && abs(p[RD.turn]) < 30, D.pilne);
  if (!stoi) { D.doDecyzji += dt; for (let i = 0; i < 3 && D.doDecyzji >= KROK_DECYZJI - 1e-9; i++) { D.doDecyzji -= KROK_DECYZJI; decyzja(D, k, r, D.faza); D.faza = (D.faza + 1) % 3; } if (D.doDecyzji > KROK_DECYZJI) D.doDecyzji = 0; }

  // waga: przełącznik
  const doW = chce ? 1 : 0;
  zlozKadr(D, k, r);
  if (doW !== D.wagaDo) { D.wagaOd = D.waga; D.wagaDo = doW; D.wagaT = 0; const roz = abs(zawin((K.az - r.az) / DEG)) * DEG; D.wagaCzas = min(9, max(1.4, roz / 6)); }
  if (D.wagaT < 1) D.wagaT = min(1, D.wagaT + dt / D.wagaCzas);
  D.waga = D.wagaT >= 1 ? D.wagaDo : D.wagaOd + (D.wagaDo - D.wagaOd) * gladko(D.wagaT);
  naloz(D, k, r);
  if (D.waga === 0 && !chce) { D.czynny = false; K.waga = K.dLog = 0; }
  else if (!M.wRingu && p[RD.inside] < 1e-4 && abs(p[RD.turn]) < .004 && r.w === 0) { D.czynny = false; D.waga = 0; K.waga = K.dLog = 0; }
}
/** Kadr z samych sprężyn (bez wagi) → `D.kadr`. */
function zlozKadr(D, k, r) {
  const K = D.kadr, Q = D.P1, p = D.R.pos; Q.room = p[RD.room]; Q.up = p[RD.up]; shotOfRingDirector(D.R, Q);
  const h = Math.exp(D.Hman + Q.log), w = min(1, max(0, p[RD.inside])); K.wRingu = w; K.az = D.T + p[RD.turn] + Q.look; const kat0 = k.katPoza ?? KADR_POZA_RINGIEM; K.kat = kat0 + (Q.tilt + r.pochyl - kat0) * w; K.nad = Q.lift * h;
  // na szynie oko nie rusza się z miejsca: obrót zostaje samym spojrzeniem, więc okręt schodzi w bok kadru
  K.x = D.M.kto === TOR ? -h / SKALA * sin(Q.look / DEG) : (.5 - Q.side) * D.aspekt * h; if (r.wPrawo) K.x += r.wPrawo * h;
  const poza = Math.log(k.viewH / k.zoom) - k.bitwa.log; K.logH = poza + (D.Hman + Q.log - poza) * w;
}
function naloz(D, k, r) {
  const K = D.kadr, m = K.waga = D.waga, log = Math.log(k.viewH / k.zoom) - K.logH;
  K.dLog = (log - k.bitwa.log - r.log) * m;
  if (m < 1) { K.az = r.az + zawin((K.az - r.az) / DEG) * DEG * m; const kat = r.kat + r.pochyl; K.kat = kat + (K.kat - kat) * m; }
}

/** Stan dla narzędzi (`__gra.rezyser.stan()`). */
export function stanRezysera(D) {
  const W = D.W, M = D.M, p = D.R.pos, r1 = (x, n = 2) => +x.toFixed(n);
  return { tryb: D.tryb, czynny: D.czynny, waga: r1(D.waga), ujecie: UJECIA[W.rodzajU], miejsce: W.nr >= 0 ? D.V.miejsca[W.nr].id : null, ocena: r1(W.obecnaOcena), czas: r1(W.czas, 1), wychylenie: r1(p[RD.look]), obrotDoCelu: r1(p[RD.turn]), pochylenie: r1(D.kadr.kat), xOkretu: r1(p[RD.side], 3), miejsceNaKadr: r1(p[RD.room]), wolno: r1(D.wolno), ucieczka: p[RD.room] < 1 ? (p[RD.up] > .5 ? 'w górę' : 'bliżej') : '', celuje: D.we.celuje, wstrzymany: r1(D.R.hold[0]), wRingu: M.wRingu, kto: M.kto, luk: Math.round(M.luk), bok: Math.round(M.bok), ciasno: r1(M.ciasno), bezczynny: r1(W.bezczynny, 1), dok: M.kto === DOK };
}
/** Wymuszone ujęcie do zdjęć: { miejsce: 'KOLO' } albo { look, kat, y, razy }; null oddaje wybór reżyserowi. */
export function wymusUjecie(D, q) {
  if (!q) { D.W.wymuszone = null; return null; }
  const m = q.miejsce ? D.V.id(q.miejsce) : null, B = NASTAWY.baza; D.W.wymuszone = { nr: m ? m.nr : -1, look: q.look ?? 0, kat: q.kat ?? B.kat, y: q.y ?? B.y, razy: q.razy ?? 1 }; return m ? m.id : 'kadr';
}
/** @internal sprawdzanie prześwitu z zewnątrz (narzędzia) */
export const _debug = { zdazy, wolnyTeraz, kadrZa, zapasOka, zapasLinii };
