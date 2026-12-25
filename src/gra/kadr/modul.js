// ============================================================
// NOWA GRA — MODUŁ KADRU BITWY (klej strony; logika i geometria: czysty `src/gra/kadrBitwy.js`). Kontrakt haków:
// `src/gra/moduly.js`; reguły `kamera` (§ „Nowa gra: kadr bitwy”) i `gra-3d` (§ „Kamera”).
//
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
// Przełączniki w grze (panel F2, `naZywo`): „Kamera w walce” (sama oddala / stała), „Kamera w walce: najdalej” (granica).
// Hak narzędzi `window.__gra.kadr`: stan(), nastawy(o).
// ============================================================
import { KADR_BITWY, ustawNastawyKadru, utworzWejscieKadru, utworzWynikKadru, dopasujKadr, krokKadruBitwy, zoomGranicy, utworzWyborCelow, utworzKandydata, wybierzCeleKadru } from '../kadrBitwy.js';
import { NAZWY_TRYBOW } from '../../okrety-szkielet/ai/mozg.js';
import { KAMERA_GRY, zoomNaEkranie } from '../kamera.js';
import { CAMERA_RIG_DEFAULTS } from '../../game/cameraRig.js';
import { stronaInterfejsu } from '../interfejs/encje.js';
import { fizykaNaGre } from '../uklad.js';
import { wiezeNaOkrecie } from '../../okrety-szkielet/walka/gniazda.js';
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

const ZASIEGI_MS = 250;
const TRYB_ODWROTU = NAZWY_TRYBOW.indexOf('odwrót');

/** Stan modułu (jeden na stronę). */
const K = {
  we: utworzWejscieKadru(16, 12), wy: utworzWynikKadru(),   // 12 — stref interfejsu jest 9, z torem 11 (`strefyUi`)
  weKrok: { dt: 0, walka: false, wynik: null, zoomGracza: 1, blokada: false, wolna: false },
  sel: utworzWyborCelow(),
  // wejście wyboru celów (obiekty trwałe; rekordy okrętów rosną tylko do największej liczby okrętów)
  wej: { rg: 0, nasz: 0, namiar: { jest: false, ref: null, dx: 0, dy: 0, dz: 0, r: 0 }, okrety: [], n: 0 },
  zasiegWroga: new Map(),     // klucz modelu → { nastawy, zasieg }
  nasz: 0, tZasiegi: -1e9,
  g: [0, 0], walka: false, namiar: null, namiarPop: null, namiarOkId: NaN, blokada: false, dlugoscGracza: 0, nCelow: 0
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
    o.wskazany = ok.dzialajacy !== false && naLiscieCelow(ctx.celeWalki, ok.id);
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
    B.cele = walka ? K.we : null;      // te same cele czyta reżyser kadru w ringu (`src/gra/stocznia/rezyserRingu.js`)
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
