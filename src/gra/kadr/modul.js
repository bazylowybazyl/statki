// ============================================================
// NOWA GRA — MODUŁ KADRU BITWY (klej strony; logika i geometria: czysty `src/gra/kadrBitwy.js`). Kontrakt haków:
// `src/gra/moduly.js`; reguły `kamera` (§ „Nowa gra: kadr bitwy”) i `gra-3d` (§ „Kamera”).
//
// Zablokowana kamera sama oddala się w walce tak, żeby okręt gracza i przeciwnik mieściły się w kadrze, a po walce wraca
// (decyzja użytkownika 2026-12-14: „tak kamera sama sie oddala.”). Hak `przedKrokiem` (przed `krokKamery` tej klatki):
//  1. CELE KADRU — `zbierzCeleKadru`: JEDNO miejsce, które zbiera punkty, jakie kadr musi zmieścić. Dziś: cel na namiarze T
//     (każdy okręt albo część, poza wrakiem — namiar to jawny wybór gracza, także na kukle) i wrogie okręty z WŁĄCZONYM AI
//     w zasięgu walki (większy z zasięgów: najdalsza grupa broni gracza — `walka.grupy()`, i najdalsza broń wroga po
//     nastawach rdzenia; wejście przy 1,0 × zasięg, wyjście przy 1,2 ×). Bierne kukły i neutralni bez namiaru — nie.
//     Kilku wrogów: cel namierzony + wrogowie w zasięgu nie dalej niż max(najbliższy × 1,3; najbliższy + 3000 j.), najwyżej
//     `MAKS_WROGOW` najbliższych (jak reżyser kadru starej gry — dalsi nie rozciągają kadru).
//     AGENT (kierowanie ogniem): cele wskazane pod Ctrl dopnij JEDNĄ linią w `zbierzCeleKadru` (`dodajPunkt(…)` jak namiar).
//  2. GEOMETRIA (`dopasujKadr`) — bezpieczny prostokąt kadru minus strefy UI (kopuła kokpitu, panele — hak interfejsu
//     `strefyUi`), granica oddalenia: Atlas ≥ `KADR_BITWY.granica` wysokości kadru.
//  3. RUCH (`krokKadruBitwy`) na stanie `ctx.kam.bitwa`; `krokKamery` składa z niego zoom i przesunięcie (rig).
// Blokada: skok (ładowanie, lot, rampa, ślizg) i hipercruise — kadr gaśnie (kamera napędu ma pierwszeństwo).
// Przełączniki w grze (panel F2, `naZywo`): „Kamera w walce” (sama oddala / stała), „Kamera w walce: najdalej” (granica).
// Hak narzędzi `window.__gra.kadr`: stan(), nastawy(o).
// ============================================================
import { KADR_BITWY, ustawNastawyKadru, utworzWejscieKadru, utworzWynikKadru, dopasujKadr, krokKadruBitwy, zoomGranicy } from '../kadrBitwy.js';
import { KAMERA_GRY, zoomNaEkranie } from '../kamera.js';
import { CAMERA_RIG_DEFAULTS } from '../../game/cameraRig.js';
import { stronaInterfejsu } from '../interfejs/encje.js';
import { fizykaNaGre } from '../uklad.js';
import { wiezeModelu } from '../../okrety-szkielet/walka/gniazda.js';
import { bronOkretu, lotBroni } from '../../okrety-szkielet/walka/bronie.js';

export const PRZELACZNIK_KADRU = Object.freeze({
  id: 'kadrWalki', nazwa: 'Kamera w walce', krotko: 'kamera w walce',
  opis: 'W walce (cel na namiarze T albo wróg z AI w zasięgu broni) zablokowana kamera sama oddala się i przesuwa, żeby gracz i przeciwnik mieścili się w kadrze; po walce wraca. Kółko myszy w walce przejmuje zoom do końca walki.',
  opcje: Object.freeze([{ wartosc: 'sam', etykieta: 'sama oddala' }, { wartosc: 'stala', etykieta: 'stała' }]),
  domyslna: 'sam', tryb: 'naZywo'
});
export const PRZELACZNIK_GRANICY = Object.freeze({
  id: 'kadrGranica', nazwa: 'Kamera w walce: najdalej', krotko: 'kamera w walce najdalej',
  opis: 'Jak daleko kamera może się oddalić w walce — granica to najmniejszy rozmiar Atlasa na ekranie (część wysokości kadru). Cel dalej zostaje poza kadrem z grotem.',
  opcje: Object.freeze([{ wartosc: 'blisko', etykieta: 'blisko (Atlas 15%)' }, { wartosc: 'srednio', etykieta: 'średnio (10%)' }, { wartosc: 'daleko', etykieta: 'daleko (6%)' }]),
  domyslna: 'srednio', tryb: 'naZywo'
});

const MAKS_WROGOW = 4;
const ZASIEG_WEJ = 1.0, ZASIEG_WYJ = 1.2;
const GRUPA_ODL_MNOZ = 1.3, GRUPA_ODL_PLUS = 3000;
const ZASIEGI_MS = 250;

/** Stan modułu (jeden na stronę). */
const K = {
  we: utworzWejscieKadru(), wy: utworzWynikKadru(),
  weKrok: { dt: 0, walka: false, wynik: null, zoomGracza: 1, blokada: false, wolna: false },
  wZasiegu: new WeakMap(),    // okręt lustra → w zasięgu walki (histereza; WeakMap — okręty sprzed resetu odchodzą same)
  zasiegWroga: new Map(),     // klucz modelu → { nastawy, zasieg }
  nasz: 0, tZasiegi: -1e9,
  kand: [], kandOdl: new Float64Array(64), nKand: 0,
  g: [0, 0], walka: false, namiar: null, namiarPop: null, namiarOkId: NaN, blokada: false, dlugoscGracza: 0, nCelow: 0
};

function zasiegWroga(ctx, ok) {
  const n = ctx.fiz?.walka?.nastawy;
  let m = K.zasiegWroga.get(ok.d.klucz);
  if (m && m.nastawy === n) return m.zasieg;
  let z = 0;
  try {
    for (const w of wiezeModelu(ok.d)) { const l = lotBroni(bronOkretu(w.bron), n || undefined); if (l && l.zasieg > z) z = l.zasieg; }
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

/** Punkt kadru względem gracza (układ fizyki) z promieniem. */
function dodajPunkt(dx, dy, dz, r) {
  const we = K.we;
  if (we.n >= we.px.length) return;
  we.px[we.n] = dx; we.py[we.n] = dy; we.pz[we.n] = dz; we.pr[we.n] = r; we.n++;
}

/**
 * CELE KADRU tej klatki → `K.we` (punkt 0 — gracz). Zwraca true, gdy jest walka (jakikolwiek cel kadru).
 * gp — poza gracza (fizyka), teraz — czas strony [ms].
 */
function zbierzCeleKadru(ctx, gp, rg, teraz) {
  const we = K.we, fiz = ctx.fiz, gracz = fiz.gracz;
  we.n = 0;
  dodajPunkt(0, 0, 0, rg);
  // 1) cel na namiarze T (encja interfejsu — układ GRY: y w dół; z = wysokość sceny)
  const e = ctx.hak?.interfejs?.celNamiaru?.() || null;
  K.namiar = null;
  if (e !== K.namiarPop) { K.namiarPop = e; K.namiarOkId = e && typeof e.id === 'string' && e.id.startsWith('okret-') ? Number(e.id.slice(6)) : NaN; }
  if (e && !e.dead && !e.isWreck) {
    fizykaNaGre(ctx.u, gp[0], gp[1], K.g);
    dodajPunkt(e.x - K.g[0], -(e.y - K.g[1]), (e.z || 0) - gp[2], Math.max(e.radius || 0, (e.dlugosc || 0) / 2, 50));
    K.namiar = e;
  }
  // 2) wrogie okręty z włączonym AI w zasięgu walki (histereza), posortowane po odległości
  const nasz = naszZasieg(ctx, teraz);
  K.nKand = 0;
  const ok3 = fiz.okrety;
  for (let i = 0; i < ok3.length; i++) {
    const ok = ok3[i];
    if (ok === gracz || !ok.aiStan || !ok.aiStan.wl || ok.dzialajacy === false) { K.wZasiegu.delete(ok); continue; }
    if (stronaInterfejsu(ok.strona, ok.d.klucz) !== 'wrog') { K.wZasiegu.delete(ok); continue; }
    const ob = ctx.okr3d?.obrazOkretu?.(ok), p = ob && ob.rama ? ob.rama.pos : null, b0 = ok.model.bodies[0];
    const x = p ? p[0] : b0.pos.x, y = p ? p[1] : b0.pos.y, z = p ? p[2] : b0.pos.z;
    const dx = x - gp[0], dy = y - gp[1], dz = z - gp[2], d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const R = Math.max(nasz, zasiegWroga(ctx, ok));
    const by = K.wZasiegu.get(ok) === true;
    const jest = R > 0 && d <= R * (by ? ZASIEG_WYJ : ZASIEG_WEJ);
    if (jest !== by) K.wZasiegu.set(ok, jest);
    if (!jest || (K.namiar && ok.id === K.namiarOkId)) continue;   // cel namiaru już w punktach
    // wstawienie z sortowaniem (bez alokacji: tablica kandydatów rośnie tylko do największej liczby okrętów)
    let j = K.nKand++;
    while (j > 0 && K.kandOdl[j - 1] > d) { K.kand[j] = K.kand[j - 1]; K.kandOdl[j] = K.kandOdl[j - 1]; j--; }
    K.kand[j] = ok; K.kandOdl[j] = d;
    if (K.nKand >= K.kandOdl.length) break;
  }
  if (K.nKand > 0) {
    const d0 = K.kandOdl[0], dMaks = Math.max(d0 * GRUPA_ODL_MNOZ, d0 + GRUPA_ODL_PLUS);
    for (let j = 0; j < K.nKand && j < MAKS_WROGOW; j++) {
      if (K.kandOdl[j] > dMaks) break;
      const ok = K.kand[j], ob = ctx.okr3d?.obrazOkretu?.(ok), p = ob && ob.rama ? ob.rama.pos : null, b0 = ok.model.bodies[0];
      const ob2 = ok.d.obrys, r = Math.max(ok.d.promien || 0, ob2 ? (ob2.x1 - ob2.x0) / 2 : 0, 50);
      dodajPunkt((p ? p[0] : b0.pos.x) - gp[0], (p ? p[1] : b0.pos.y) - gp[1], (p ? p[2] : b0.pos.z) - gp[2], r);
    }
  }
  for (let j = 0; j < K.nKand; j++) K.kand[j] = null;
  // AGENT (kierowanie ogniem): cele wskazane pod Ctrl — tutaj, np. `for (const c of celeCtrl) dodajPunkt(…)`
  return we.n > 1;
}

/** Strefy UI (kokpit, panele) → wejście geometrii (prostokąty px CSS, puste pomijane). */
function strefy(ctx) {
  const we = K.we, s = ctx.hak?.interfejs?.strefyUi?.() || null;
  we.ns = 0;
  if (!s) return;
  for (let i = 0; i < s.length && we.ns < we.sx0.length; i++) {
    const r = s[i];
    if (!(r.x1 > r.x0 && r.y1 > r.y0)) continue;
    we.sx0[we.ns] = r.x0; we.sy0[we.ns] = r.y0; we.sx1[we.ns] = r.x1; we.sy1[we.ns] = r.y1; we.ns++;
  }
}

export const modulKadru = {
  nazwa: 'kadr',

  async start(ctx) {
    this.ctx = ctx;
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
    const wylaczony = KADR_BITWY.tryb === 'stala' || K.blokada;
    const walka = !wylaczony && zbierzCeleKadru(ctx, gx, rg, t.teraz);
    K.walka = walka; K.nCelow = walka ? K.we.n - 1 : 0;
    let wynik = null;
    if (walka && kam.tryb !== 'wolna') {
      const we = K.we;
      we.viewW = W; we.viewH = H; we.fov = KAMERA_GRY.fov; we.tiltDeg = KAMERA_GRY.tiltDeg;
      we.zoomMax = kam.zoom;
      we.zoomMin = B.reka ? kam.zoom : Math.min(kam.zoom, zoomGranicy(dl, H));
      we.x0 = W * KADR_BITWY.marginesX; we.x1 = W * (1 - KADR_BITWY.marginesX);
      we.y0 = H * KADR_BITWY.marginesGora; we.y1 = H * (1 - KADR_BITWY.marginesDol);
      const m = 0.5 - CAMERA_RIG_DEFAULTS.frameMargin;
      we.ofsMaxX = W * m - 2; we.ofsMaxY = H * m - 2;
      strefy(ctx);
      wynik = dopasujKadr(we, K.wy);
    }
    const k = K.weKrok;
    k.dt = t.dtGry; k.walka = walka; k.wynik = wynik; k.zoomGracza = kam.zoom; k.blokada = K.blokada; k.wolna = kam.tryb === 'wolna';
    krokKadruBitwy(B, k);
  },

  hak(ctx) {
    return {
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
