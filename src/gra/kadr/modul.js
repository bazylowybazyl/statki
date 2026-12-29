// ============================================================
// NOWA GRA — MODUŁ KADRU BITWY (klej strony; logika i geometria: czysty `src/gra/kadrBitwy.js`). Kontrakt haków:
// `src/gra/moduly.js`; reguły `kamera` (§ „Nowa gra: kadr bitwy”) i `gra-3d` (§ „Kamera”).
//
// Moduł zakłada też kamerę według czynności (`czynnosci.js`: za rufą w locie, skośna w walce) i daje jej wejście z gry. Opis niżej dotyczy widoku skośnego.
// Zablokowana kamera sama oddala się w walce tak, żeby okręt gracza i przeciwnik mieściły się w kadrze, a po walce wraca
// (decyzja użytkownika 2026-12-14: „tak kamera sama sie oddala.”). Hak `przedKrokiem` (przed `krokKamery` tej klatki):
//  1. CELE KADRU — `zbierzCeleKadru`: JEDNO miejsce, które zbiera punkty, jakie kadr musi zmieścić. Dziś: cel na namiarze T
//     (każdy okręt albo część, poza wrakiem — namiar to jawny wybór gracza, także na kukle) i wrogie okręty z WŁĄCZONYM AI
//     w zasięgu walki (większy z zasięgów: najdalsza grupa broni gracza — `walka.grupy()`, i najdalsza broń wroga po
//     nastawach rdzenia; wejście przy 1,0 × zasięg, wyjście przy 1,2 ×, wróg w odwrocie — przy 2,0 ×). Bierne kukły
//     i neutralni bez namiaru — nie. Kilku wrogów: cel namierzony + wrogowie w zasięgu nie dalej niż max(najbliższy × 1,3;
//     najbliższy + 3000 j.), najwyżej 4 (jak reżyser kadru starej gry — dalsi nie rozciągają kadru). Wybór — czysta
//     `wybierzCeleKadru` (`kadrBitwy.js`, test w Node); tu tylko rekordy z lustra i interfejsu.
//     Cele wskazane (kierowanie ogniem — `ctx.celeWalki`, moduł walki liczy go w `przedKrokiem` przed tym modułem): każdy
//     wskazany okręt (nie wrak) jest celem kadru w zasięgu walki (ta sama histereza), poza filtrem grupy i limitem 4.
//  2. GEOMETRIA (`dopasujKadr`) — bezpieczny prostokąt kadru minus strefy UI (kopuła kokpitu, panele — hak interfejsu
//     `strefyUi`), granica oddalenia: Atlas ≥ `KADR_BITWY.granica` wysokości kadru.
//  3. RUCH (`krokKadruBitwy`) na stanie `ctx.kam.bitwa`; `krokKamery` składa z niego zoom i przesunięcie (rig).
// Blokada: skok (ładowanie, lot, rampa, ślizg) i hipercruise — kadr gaśnie (kamera napędu ma pierwszeństwo).
// Przełączniki w grze (panel F2, `naZywo`): „Widok skośny w walce” (sama oddala / stała), „Widok skośny: najdalej” (granica).
// Hak narzędzi `window.__gra.kadr`: stan(), nastawy(o).
// ============================================================
import { KADR_BITWY, ustawNastawyKadru, dodajPunktKadru, utworzWejscieKadru, utworzWynikKadru, dopasujKadr, krokKadruBitwy, zoomGranicy, utworzWyborCelow, utworzKandydata, wybierzCeleKadru } from '../kadrBitwy.js';
import { NAZWY_TRYBOW } from '../../okrety-szkielet/ai/mozg.js';
import { KAMERA_GRY, zoomNaEkranie } from '../kamera.js';
import { CAMERA_RIG_DEFAULTS } from '../../game/cameraRig.js';
import { stronaInterfejsu } from '../interfejs/encje.js';
import { fizykaNaGre } from '../uklad.js';
import { wiezeNaOkrecie } from '../../okrety-szkielet/walka/gniazda.js';
import { bronOkretu, grupaBroni, lotBroni } from '../../okrety-szkielet/walka/bronie.js';
import { ID_BRONI, ZD_STRZAL, ZD_TARCZA, ZD_TRAF } from '../../okrety-szkielet/walka/walka.js';
import { PD_BRONI } from '../../okrety-szkielet/walka/obronaPunktowa.js';
import { KRES, bezGruntu, geografia, horyzontZWysokosci } from '../../game/planeta21/uklad.js';
import { horyzontRingu } from '../../game/ringSzeroki/horyzont.js';
import { PLAN_TN } from '../../game/ringStocznia/dzielnice21.js';
import { WLOT_21 } from '../../game/ringStocznia/bramy21.js';
import { warstwa } from '../interfejs/ekran.js';
import { KAMERY, KameraCzynnosci } from './czynnosci.js';
import { utworzObrecz } from './obreczRingu.js';

export const PRZELACZNIK_KADRU = Object.freeze({
  id: 'kadrWalki', nazwa: 'Widok skośny w walce', krotko: 'widok skośny w walce',
  opis: 'W walce i pod Altem kamera sama oddala się i przesuwa, żeby zmieścić okręty obu stron. Kółko myszy przejmuje zoom, dopóki trwa walka.',
  opcje: Object.freeze([{ wartosc: 'sam', etykieta: 'sama oddala' }, { wartosc: 'stala', etykieta: 'stała' }]),
  domyslna: 'sam', tryb: 'naZywo'
});
export const PRZELACZNIK_GRANICY = Object.freeze({
  id: 'kadrGranica', nazwa: 'Widok skośny: najdalej', krotko: 'widok skośny najdalej',
  opis: 'Jak daleko widok skośny może się sam oddalić. Granica to najmniejszy rozmiar Atlasa na ekranie (część wysokości kadru), dalszy cel pokazuje grot.',
  opcje: Object.freeze([{ wartosc: 'blisko', etykieta: 'blisko (Atlas 15%)' }, { wartosc: 'srednio', etykieta: 'średnio (10%)' }, { wartosc: 'daleko', etykieta: 'daleko (6%)' }]),
  domyslna: 'srednio', tryb: 'naZywo'
});

const ZASIEGI_MS = 250;
const TRYB_ODWROTU = NAZWY_TRYBOW.indexOf('odwrót');

/** Stan modułu (jeden na stronę). */
const K = {
  we: utworzWejscieKadru(16, 16), wy: utworzWynikKadru(),   // 16 — strefy interfejsu, toru, skanu i hologram celu (`strefyUi`)
  weD: utworzWejscieKadru(16, 16),      // dowodzenie: gracz i okręty wszystkich stron wokół niego
  weKrok: { dt: 0, walka: false, wynik: null, zoomGracza: 1, blokada: false, wolna: false },
  sel: utworzWyborCelow(),
  // wejście wyboru celów (obiekty trwałe; rekordy okrętów rosną tylko do największej liczby okrętów)
  wej: { rg: 0, nasz: 0, namiar: { jest: false, ref: null, dx: 0, dy: 0, dz: 0, r: 0 }, okrety: [], n: 0 },
  zasiegWroga: new Map(),     // klucz modelu → { nastawy, zasieg }
  nasz: 0, tZasiegi: -1e9,
  // ostatni strzał gracza, trafienie w niego i okręt, w który trafił [czas gry]: po nich kamera poznaje walkę
  zd: null, czas: 0, tStrzal: -1e9, tTrafienie: -1e9, trafiony: -1, tTrafiony: -1e9, auto: null, dane: null, ctx: null,
  g: [0, 0], walka: false, namiar: null, namiarPop: null, namiarOkId: NaN, blokada: false, dlugoscGracza: 0, nCelow: 0,
  // szeroki ring (`obreczRingu.js`): undefined — jeszcze nie szukany, null — tego układu nie dotyczy; `przyObreczy` trwa, aż po odlocie wróci poziom kosmosu albo planety
  obrecz: undefined, przyObreczy: false, zaMiastem: false
};

function zasiegWroga(ctx, ok) {
  const n = ctx.fiz?.walka?.nastawy;
  let m = K.zasiegWroga.get(ok.d.klucz);
  if (m && m.nastawy === n) return m.zasieg;
  let z = 0;
  try {
    for (const w of wiezeNaOkrecie(ok)) { const l = lotBroni(bronOkretu(w.bron), n || undefined); if (l && l.zasieg > z) z = l.zasieg; }
  } catch { z = 0; }
  if (!m) { m = { nastawy: null, zasieg: 0 }; K.zasiegWroga.set(ok.d.klucz, m); }
  m.nastawy = n; m.zasieg = z;
  return z;
}

function naszZasieg(ctx, teraz) {
  if (teraz - K.tZasiegi < ZASIEGI_MS) return K.nasz;
  K.tZasiegi = teraz;
  let z = 0;
  const gr = ctx.hak?.walka?.grupy?.();
  if (gr) for (let i = 0; i < gr.length; i++) if (gr[i].zywe > 0 && gr[i].zasieg > z) z = gr[i].zasieg;
  K.nasz = z;
  return z;
}

/** Blokada kadru: skok (ładowanie, lot, rampa wyjścia, ślizg) albo hipercruise (rozruch, lot, zrzut). */
function blokadaNapedu(ctx) {
  const st = ctx.fiz?.napedStan;
  if (!st) return false;
  const w = st.warp, h = st.hiper;
  if (w && ((w.state && w.state !== 'idle') || w.slide || w.exitRamp)) return true;
  return !!(h && h.state && h.state !== 'idle');
}

/** Okręt `id` na liście celów automatu walki (`ctx.celeWalki` { ids, n, namiar } — namiar T / Tab wrogi i cele wskazane). */
function naLiscieCelow(cw, id) {
  if (!cw || !cw.ids) return false;
  for (let i = 0; i < cw.n; i++) if (cw.ids[i] === id) return true;
  return false;
}

/**
 * CELE KADRU tej klatki → `K.we` (punkt 0 — gracz): klej wypełnia rekordy z lustra i interfejsu, wybór robi czysta
 * `wybierzCeleKadru` (`kadrBitwy.js` — histereza zasięgu, odwrót, grupa, najwyżej 4). → true, gdy jest walka.
 * gp — poza gracza (fizyka), teraz — czas strony [ms].
 */
function zbierzCeleKadru(ctx, gp, rg, teraz) {
  const fiz = ctx.fiz, gracz = fiz.gracz, W = K.wej, N = W.namiar;
  W.rg = rg; W.nasz = naszZasieg(ctx, teraz);
  // 1) cel na namiarze T (encja interfejsu — układ GRY: y w dół; z = wysokość sceny); wrak i martwy — nie
  const e = ctx.hak?.interfejs?.celNamiaru?.() || null;
  if (e !== K.namiarPop) { K.namiarPop = e; K.namiarOkId = e && typeof e.id === 'string' && e.id.startsWith('okret-') ? Number(e.id.slice(6)) : NaN; }
  K.namiar = e && !e.dead && !e.isWreck ? e : null;
  N.jest = !!K.namiar; N.ref = K.namiar;
  if (N.jest) {
    fizykaNaGre(ctx.u, gp[0], gp[1], K.g);
    N.dx = e.x - K.g[0]; N.dy = -(e.y - K.g[1]); N.dz = (e.z || 0) - gp[2]; N.r = Math.max(e.radius || 0, (e.dlugosc || 0) / 2, 50);
  }
  // 2) rekordy okrętów (wrogowie z włączonym AI, działający; poza obrazu tej klatki, inaczej ciało z kroku)
  const ok3 = fiz.okrety;
  let n = 0;
  for (let i = 0; i < ok3.length; i++) {
    const ok = ok3[i];
    if (ok === gracz) continue;
    const o = W.okrety[n] || (W.okrety[n] = utworzKandydata());
    n++;
    o.ref = ok;
    if (N.jest && ok.id === K.namiarOkId) N.ref = ok;
    o.wrogAi = !!(ok.aiStan && ok.aiStan.wl && ok.dzialajacy !== false && stronaInterfejsu(ok.strona, ok.d.klucz) === 'wrog');
    o.wskazany = ok.dzialajacy !== false && (naLiscieCelow(ctx.celeWalki, ok.id) || ok.id === K.trafiony && fiz.czas - K.tTrafiony < 6);      // do kogo gracz strzela, ten też jest w walce
    if (!o.wrogAi && !o.wskazany) continue;
    const ob = ctx.okr3d?.obrazOkretu?.(ok), p = ob && ob.rama ? ob.rama.pos : null, b0 = ok.model.bodies[0];
    o.dx = (p ? p[0] : b0.pos.x) - gp[0]; o.dy = (p ? p[1] : b0.pos.y) - gp[1]; o.dz = (p ? p[2] : b0.pos.z) - gp[2];
    const ob2 = ok.d.obrys;
    o.r = Math.max(ok.d.promien || 0, ob2 ? (ob2.x1 - ob2.x0) / 2 : 0, 50);
    o.odwrot = TRYB_ODWROTU >= 0 && !!ok.aiStan && ok.aiStan.tryb === TRYB_ODWROTU;
    o.zasieg = zasiegWroga(ctx, ok);
  }
  W.n = n;
  const walka = wybierzCeleKadru(K.sel, W, K.we);
  for (let i = 0; i < n; i++) W.okrety[i].ref = null;   // bez trzymania okrętów lustra między klatkami
  return walka;
}

/**
 * WIDOK SKOŚNY: całe pole bitwy, czyli okręty obu stron, które walczą albo słuchają rozkazów (AI, namiar, wskazane), w promieniu `POLE.promien`, najwyżej 15. Bierne
 * makiety nie rozciągają kadru. Bez okrętów w pobliżu zostaje sam szeroki kadr wokół gracza: `POLE.dlugosci` jego długości na wysokość ekranu, od `najmniej` do `kadr` metrów,
 * a superkapitał ma ich `wielki`. Oddalić się może tyle, co przy Atlasie: mały okręt walczy na te same kilometry. Punkty idą do osi poziomu, w którym stoi kamera
 * (`cam.bazaLotu` z poprzedniej klatki): nad planetą i nad lądem ringu „góra” jest inna niż w kosmosie.
 */
const POLE = { promien: 25000, kadr: 9000, najmniej: 4200, dlugosci: 5.3, wielki: 3.5, atlas: 1704 };
const kadrPola = (dl) => Math.max(Math.min(POLE.kadr, Math.max(POLE.najmniej, POLE.dlugosci * dl)), POLE.wielki * dl);
function poleBitwy(ctx, gp, rg) {
  const we = K.weD, L = ctx.fiz.okrety, g = ctx.fiz.gracz, m = ctx.kam.cam.bazaLotu; we.n = 0; dodajPunktKadru(we, 0, 0, 0, rg);
  for (let i = 0; i < L.length && we.n < we.px.length; i++) {
    const ok = L[i]; if (ok === g || ok.dzialajacy === false || ok.zniszczony) continue;
    if (!(ok.aiStan && ok.aiStan.wl) && ok.id !== K.namiarOkId && !naLiscieCelow(ctx.celeWalki, ok.id) && !(ok.id === K.trafiony && ctx.fiz.czas - K.tTrafiony < 6)) continue;
    const ob = ctx.okr3d?.obrazOkretu?.(ok), p = ob && ob.rama ? ob.rama.pos : null, b = ok.model.bodies[0].pos, x = (p ? p[0] : b.x) - gp[0], y = (p ? p[1] : b.y) - gp[1], z = (p ? p[2] : b.z) - gp[2];
    if (!(x * x + y * y + z * z < POLE.promien ** 2)) continue;
    const r = Math.max(ok.d.promien || 0, 50);
    if (m) dodajPunktKadru(we, m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z, r); else dodajPunktKadru(we, x, y, z, r);
  }
  return we;
}

/** Strefy UI (kokpit, panele) → wejście geometrii (prostokąty px CSS, puste pomijane). */
function strefy(ctx, we = K.we) {
  const s = ctx.hak?.interfejs?.strefyUi?.() || null;
  we.ns = 0;
  if (!s) return;
  for (let i = 0; i < s.length && we.ns < we.sx0.length; i++) {
    const r = s[i];
    if (!(r.x1 > r.x0 && r.y1 > r.y0)) continue;
    we.sx0[we.ns] = r.x0; we.sy0[we.ns] = r.y0; we.sx1[we.ns] = r.x1; we.sy1[we.ns] = r.y1; we.ns++;
  }
}

const GRUPA = ID_BRONI.map((id) => grupaBroni(id)), zReki = (b) => !PD_BRONI[b] && !K.auto?.[GRUPA[b]];
/** Zdarzenia kroku walki: kto strzelał i kto oberwał (po tożsamości pakietu, jak `walka/odczucieStrzalow.js`). */
function zdarzeniaWalki(fiz) {
  if (fiz.czas < K.czas) { K.tStrzal = K.tTrafienie = K.tTrafiony = -1e9; K.trafiony = -1; }      // świat od nowa
  K.czas = fiz.czas;
  const zd = fiz.walka?.zd, id = fiz.gracz?.id; if (!zd || zd === K.zd) return;
  K.zd = zd; if (id === undefined) return;
  const t = fiz.czas, S = zd.strzaly, T = zd.trafienia, Z = zd.tarcze;
  // Działa na automacie strzelają same, więc ich ogień nie jest decyzją gracza i nie zmienia kamery.
  K.auto = fiz.gracz.walka?.auto || null;
  for (let i = 0; i < zd.nStrzalow; i++) { const o = i * ZD_STRZAL; if (S[o + 10] === id && zReki(S[o + 9])) K.tStrzal = t; }
  for (let i = 0; i < zd.nTrafien; i++) { const o = i * ZD_TRAF, b = T[o + 9]; if (!PD_BRONI[b]) trafienie(T[o + 10], T[o + 13], id, t, zReki(b)); }
  for (let i = 0; i < zd.nTarcz; i++) { const o = i * ZD_TARCZA, b = Z[o + 10]; if (!PD_BRONI[b]) trafienie(Z[o], Z[o + 15], id, t, zReki(b)); }
}
function trafienie(cel, kto, id, t, reczne) {
  if (!(cel >= 0) || !(kto >= 0) || cel === kto) return;
  if (cel === id) K.tTrafienie = t; else if (kto === id && reczne) { K.trafiony = cel; K.tTrafiony = t; }
}

const _geo = { lon: 0, lat: 0 };
/** Metry nad gruntem albo wodą planety, przy której są dane (punkt sceny). */
function nadGruntem(x, y, z) {
  const a = K.ctx.lot21, k = a.k, d = geografia(x - k.x, y + k.y, z, _geo);
  return d - k.R - a.obraz.grunt(_geo.lon, _geo.lat).h;
}
/** Metry do najbliższej ściany ringu (punkt fizyki, najwyżej `PRZESWIT_MAX`). */
function odScianRingu(x, y, z) {
  const r = K.ctx.kam.ring, u = K.ctx.u, P = r.rezyser.P, X = u.X + x - r.u.srodekRingu.x, Y = u.Y + y - r.u.srodekRingu.y, a = P.kat - Math.atan2(Y, X);
  return P.oka(Math.atan2(Math.sin(a), Math.cos(a)) * P.r, Math.sqrt(X * X + Y * Y) - P.r, z);
}
const DACHY_RINGU = 9500, SPOD_RINGU = -6100;      // wierzch Korony i spód rusztowań toru [m]
const bokRingu = (r, x, y) => { const X = x - r.u.srodekRingu.x, Y = y - r.u.srodekRingu.y; return Math.sqrt(X * X + Y * Y) - r.rezyser.P.r; };
/** Tyle metrów od osi kanału ku planecie sięga port. Nad Ziemią to wyspy na wąskim kadłubie, nad Planetą 21 miasto z falą dookoła ringu. */
const brzegPortu = (x, y) => (K.obrecz ? K.obrecz.brzeg(x, y) : -PLAN_TN.pancerz);
/** Okręt (punkt sceny) stoi na zewnątrz portu o więcej niż `m` metrów: nad nim, pod nim, przed jego murem albo od strony planety. */
function pozaMurem(r, x, y, z, m) {
  if (!r.rezyser?.P) return true;
  const bok = bokRingu(r, x, y);
  return bok > WLOT_21.koniec + m || bok < -brzegPortu(x, y) - m || z > DACHY_RINGU + m || z < SPOD_RINGU - m;
}
/** Szeroki ring z lądem wierzchem do Ziemi: grunt, konstrukcja i krawędź portu dla kamery. */
function obrecz(ctx) {
  if (K.obrecz !== undefined) return K.obrecz;
  const p = ctx.uklad?.planets?.find((q) => q.ladowanie?.ladRingu), k = p?.ladowanie;
  return (K.obrecz = k ? utworzObrecz({ x: k.x, y: -k.y, ladRingu: k.ladRingu }, p.ringTN?.plan.orbita) : null);
}
const nadObrecza = (x, y, z) => K.obrecz.grunt(x, y, z);
/** Metry do najbliższej ściany portu albo konstrukcji ringu (punkt fizyki). Za krawędzią portu od strony Ziemi pole portu się nie liczy: pod odkrytym torem widzi rusztowanie na każdym boku. */
function odScian(x, y, z) {
  const u = K.ctx.u, r = K.ctx.kam.ring, X = u.X + x, Y = u.Y + y;
  const a = r?.rezyser?.P && !(K.obrecz && bokRingu(r, X, Y) < -K.obrecz.brzeg(X, Y) - 800) ? odScianRingu(x, y, z) : Infinity;
  return K.obrecz ? Math.min(a, K.obrecz.konstrukcja(X, Y, z)) : a;
}

/** Wysokość nad najbliższą planetą także ponad strefą lotu, gdzie rdzeń jej już nie podaje: horyzont kamery opada wtedy płynnie. NaN — żadnej w pobliżu. */
function nadPlaneta(a, x, y, z) {
  const L = a?.obrazy; let h = 5e5; if (L) for (let i = 0; i < L.length; i++) { const k = L[i].k, dx = x - k.x, dy = y + k.y, d = Math.sqrt(dx * dx + dy * dy + z * z) - k.R; if (d < h) h = d; }
  return h < 5e5 ? h : NaN;
}

/** Wejście kamery czynności (`czynnosci.js`): co widzi, z kim walczy i gdzie są ściany i grunt. p — poza gracza (fizyka). */
function wejscieCzynnosci(ctx, cz, jest, p) {
  const W = cz.we, fiz = ctx.fiz, g = fiz.gracz, d = g.d, A = fiz.atmosfera, v = g.model.bodies[0].vel, a = ctx.lot21, Q = K.we;
  if (K.dane !== d) {
    K.dane = d; const B = d.glb?.trafienia?.aabb, o = d.obrys; let z0 = Infinity, z1 = -Infinity;
    if (B) for (let i = 0; i + 5 < B.length; i += 6) { if (B[i + 2] < z0) z0 = B[i + 2]; if (B[i + 5] > z1) z1 = B[i + 5]; }
    W.wymiary[0] = o ? o.x1 - o.x0 : 2 * d.promien; W.wymiary[1] = o ? o.y1 - o.y0 : d.promien; W.wymiary[2] = z1 > z0 ? z1 - z0 : 0.25 * W.wymiary[0];
  }
  W.cele = jest ? Q : null; W.odl = Infinity;
  if (jest) for (let i = 1; i < Q.n; i++) { const l = Math.sqrt(Q.px[i] ** 2 + Q.py[i] ** 2 + Q.pz[i] ** 2); if (l < W.odl) W.odl = l; }
  W.zasieg = K.nasz; W.namiar = (ctx.celeWalki?.n | 0) > 0 || !!K.namiar && K.namiar.strona === 'wrog';
  W.strzal = fiz.czas - K.tStrzal; W.trafienie = fiz.czas - K.tTrafienie; W.zyje = !g.zniszczony;
  W.blokada = K.blokada; W.dowodzenie = warstwa() === 'wezwania'; W.obserwator = !!a?.obserwator?.aktywny;
  const x = ctx.u.X + p[0], y = ctx.u.Y + p[1], z = p[2], O = obrecz(ctx), H = fiz.horyzontStan, t = H ? H.t : NaN, r = ctx.kam.ring;
  W.h = A ? A.h : nadPlaneta(a, x, y, z); W.v = A ? Math.sqrt(A.v * A.v + A.vz * A.vz) : Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
  // Przy szerokim ringu poziom i grunt należą do niego, a nie do Ziemi 350 km dalej: nad lądem „góra” wskazuje Ziemię.
  const przy = O !== null && Number.isFinite(horyzontRingu(O.k, x - O.k.x, y - O.k.y, z));
  if (przy) K.przyObreczy = true; else if (!(Math.abs(t) > 0.02) || W.h < KRES - 15000) K.przyObreczy = false;
  const naLadzie = przy && Math.abs(t) > 0.5;
  W.planeta = K.przyObreczy ? 0 : Number.isFinite(t) ? Math.max(0, Math.min(1, t)) : W.h < KRES ? horyzontZWysokosci(W.h) : 0;
  W.lad = K.przyObreczy ? Math.min(1, Math.abs(t) || 0) : 0; W.nad = naLadzie ? O.grunt(x, y, z) : A ? A.nad ?? A.h : Infinity;
  W.grunt = naLadzie ? nadObrecza : A && a?.obraz && W.nad < 40000 && !bezGruntu(a.k) ? nadGruntem : null;
  const port = !!r?.rezyser?.P, bok = port ? bokRingu(r, x, y) : 0;
  W.poza = port && pozaMurem(r, x, y, z, 200); W.wMurach = port && !W.poza; W.zaMiastem = K.zaMiastem = port && bok < -brzegPortu(x, y) - (K.zaMiastem ? 100 : 600);
  W.wolne = przy || port && !pozaMurem(r, x, y, z, 45000) ? odScian : null;
}

export const modulKadru = {
  nazwa: 'kadr',

  async start(ctx) {
    this.ctx = K.ctx = ctx; K.obrecz = undefined; K.przyObreczy = K.zaMiastem = false;
    // Każda czynność ma własną kamerę (decyzje użytkownika 2026-12-27 i 28): za rufą w locie, skośna w walce, a Alt daje drugą z nich.
    ctx.kam.czyn = new KameraCzynnosci(); obrecz(ctx);
    const R = ctx.przelaczniki;
    if (R && typeof R.dodaj === 'function') {
      try {
        const tryb = (v) => ustawNastawyKadru({ tryb: v });
        const gran = (v) => ustawNastawyKadru({ granica: v });
        tryb(R.ma?.(PRZELACZNIK_KADRU.id) ? R.wartosc(PRZELACZNIK_KADRU.id) : R.dodaj({ ...PRZELACZNIK_KADRU, przyZmianie: tryb }));
        gran(R.ma?.(PRZELACZNIK_GRANICY.id) ? R.wartosc(PRZELACZNIK_GRANICY.id) : R.dodaj({ ...PRZELACZNIK_GRANICY, przyZmianie: gran }));
      } catch (e) { ctx.zglos?.(`kadr: przełączniki — ${e?.stack || e}`); }
    }
  },

  przedKrokiem(ctx, t) {
    const kam = ctx.kam, fiz = ctx.fiz, B = kam?.bitwa;
    if (!B || !fiz || !fiz.gracz) return;
    const og = ctx.okr3d?.obrazGracza?.(), b0 = fiz.gracz.model.bodies[0];
    const gp = og && og.rama ? og.rama.pos : null;
    const gx = gp ? gp : _gp;
    if (!gp) { _gp[0] = b0.pos.x; _gp[1] = b0.pos.y; _gp[2] = b0.pos.z; }
    const d = fiz.gracz.d, ob = d.obrys;
    const dl = ob ? ob.x1 - ob.x0 : 2 * (d.promien || 500);
    K.dlugoscGracza = dl;
    const rg = Math.max(d.promien || 0, dl / 2);
    const W = ctx.okno.W, H = ctx.okno.H;
    K.blokada = blokadaNapedu(ctx);
    const jest = !K.blokada && zbierzCeleKadru(ctx, gx, rg, t.teraz), walka = jest && KADR_BITWY.tryb !== 'stala';
    if (kam.czyn) { wejscieCzynnosci(ctx, kam.czyn, jest, gx); kam.czyn.decyzja(t.dtGry); }
    K.walka = walka; K.nCelow = walka ? K.we.n - 1 : 0;
    B.cele = walka ? K.we : null;      // te same cele czyta reżyser kadru w ringu (`src/gra/stocznia/rezyserRingu.js`)
    let wynik = null;
    const skos = !K.blokada && !!kam.czyn && kam.czyn.dowodzenie;
    if ((walka || skos) && kam.tryb !== 'wolna') {
      const we = skos ? poleBitwy(ctx, gx, rg) : K.we;
      we.viewW = W; we.viewH = H; we.fov = KAMERA_GRY.fov; we.tiltDeg = KAMERA_GRY.tiltDeg;
      we.zoomMax = skos && !B.reka ? Math.min(kam.zoom, H / kadrPola(dl)) : kam.zoom;
      we.zoomMin = B.reka ? kam.zoom : Math.min(we.zoomMax, zoomGranicy(skos ? Math.max(dl, POLE.atlas) : dl, H));
      we.x0 = W * KADR_BITWY.marginesX; we.x1 = W * (1 - KADR_BITWY.marginesX);
      we.y0 = H * KADR_BITWY.marginesGora; we.y1 = H * (1 - KADR_BITWY.marginesDol);
      const m = 0.5 - CAMERA_RIG_DEFAULTS.frameMargin;
      we.ofsMaxX = W * m - 2; we.ofsMaxY = H * m - 2;
      strefy(ctx, we);
      wynik = dopasujKadr(we, K.wy);
    }
    const k = K.weKrok;
    k.dt = t.dtGry; k.walka = walka || skos; k.wynik = wynik; k.zoomGracza = kam.zoom; k.blokada = K.blokada; k.wolna = kam.tryb === 'wolna';
    krokKadruBitwy(B, k);
  },

  poKrokuFizyki(ctx) { zdarzeniaWalki(ctx.fiz); },

  hak(ctx) {
    return {
      /** Kamera czynności: co gracz robi, która kamera prowadzi i jej poza. `nastawy` — liczby `KAMERY` (narzędzia). */
      czynnosc: () => ctx.kam.czyn?.stan() ?? null,
      kamery: (o = {}) => { for (const k of Object.keys(o)) if (k in KAMERY) KAMERY[k] = o[k]; return { ...KAMERY }; },
      /** Stan kadru bitwy (narzędzia). */
      stan() {
        const B = ctx.kam.bitwa, we = K.we, wy = K.wy, H = ctx.okno.H;
        return {
          tryb: KADR_BITWY.tryb, granica: KADR_BITWY.granica, walka: B.walka, sygnal: K.walka, blokada: K.blokada, reka: B.reka,
          log: +B.log.toFixed(4), celLog: +B.celLog.toFixed(4), w: +B.w.toFixed(3), a: Math.round(B.a), b: Math.round(B.b),
          zoomGracza: +ctx.kam.zoom.toFixed(5), zoomEkran: +zoomNaEkranie(ctx.kam).toFixed(5),
          zoomGranicy: +zoomGranicy(K.dlugoscGracza, H).toFixed(5), dlugoscGracza: Math.round(K.dlugoscGracza),
          atlasPx: Math.round(K.dlugoscGracza * zoomNaEkranie(ctx.kam)),
          namiar: K.namiar ? K.namiar.klucz : null, cele: K.nCelow, naszZasieg: Math.round(K.nasz),
          wynik: { zoom: +wy.zoom.toFixed(5), skala: +wy.skala.toFixed(3), miesci: wy.miesci, a: Math.round(wy.a), b: Math.round(wy.b),
            punkty: Array.from({ length: we.n }, (_, i) => ({ dx: Math.round(we.px[i]), dy: Math.round(we.py[i]), dz: Math.round(we.pz[i]), r: Math.round(we.pr[i]),
              sx: Math.round(wy.sx[i]), sy: Math.round(wy.sy[i]), sr: Math.round(wy.sr[i]) })),
            strefy: we.ns, bezpieczny: [Math.round(we.x0), Math.round(we.y0), Math.round(we.x1), Math.round(we.y1)] },
          licz: { ...B.licz }
        };
      },
      /** Nastawy jak z przełączników: { tryb: 'sam' | 'stala', granica: 'blisko' | 'srednio' | 'daleko' } (przez rejestr). */
      nastawy(o = {}) {
        const R = ctx.przelaczniki;
        if (o.tryb !== undefined) { if (R?.ma?.(PRZELACZNIK_KADRU.id)) R.ustaw(PRZELACZNIK_KADRU.id, o.tryb); else ustawNastawyKadru({ tryb: o.tryb }); }
        if (o.granica !== undefined) { if (R?.ma?.(PRZELACZNIK_GRANICY.id)) R.ustaw(PRZELACZNIK_GRANICY.id, o.granica); else ustawNastawyKadru({ granica: o.granica }); }
        return { tryb: KADR_BITWY.tryb, granica: KADR_BITWY.granica };
      }
    };
  }
};
const _gp = [0, 0, 0];
