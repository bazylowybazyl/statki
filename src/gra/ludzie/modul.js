// ============================================================
// NOWA GRA — MODUŁ „LUDZIE” (reguła `jacht-tn`, „Ludzie”): pasażerowie na pokładach okrętu, który ma `ludzie` w rejestrze modeli
// (dziś jacht „Stella Nova”). Stoją, spacerują, siedzą i leżą tam, gdzie posadził ich Blender; otwór w pomieszczeniu porywa
// najbliższych w próżnię, a część okrętu, która odpada, zabiera swoich. Stan: `pokladnicy.js` (czysty), rysunek:
// `src/3d/ludzie/ludzie3D.js`. Wyniku gry nie zmieniają.
//
// Postacie (5 MB) wczytują się dopiero, gdy taki okręt jest w świecie: przy starcie na ekranie ładowania, w biegu w tle
// z rozgrzewką poza klatką. PRZEŁĄCZNIK W GRZE (F2, na żywo): „Ludzie na pokładach”.
// Hak narzędzi `window.__gra.ludzie`: stats(), strojenie(o), osoby(id) → stan i miejsca, wl(v).
// ============================================================
import { Core3D } from '../../3d/core3d.js';
import { WARIANT_INSTANCJI } from '../../3d/rozgrzewka.js';
import { fxRandom } from '../../3d/fx/fxRandom.js';
import { Ludzie3D, czytajPostacie } from '../../3d/ludzie/ludzie3D.js';
import { MODELE_SZKIELETU } from '../../okrety-szkielet/modele.js';
import { DT } from '../../okrety-szkielet/stale.js';
import { LUDZIE, LudzieOkretu, STAN } from './pokladnicy.js';

const POSTACIE = '/assets/ludzie/postacie.bin';      // kopiuje je do paczki `KATALOGI_DANYCH_GRY` (vite.config.js)

// PRZEŁĄCZNIK TYMCZASOWY (2026-12-22): czeka na ocenę użytkownika; potem wpis znika, a ludzie zostają albo wychodzą z gry.
export const PRZELACZNIK_LUDZI = Object.freeze({
  id: 'ludzie',
  nazwa: 'Ludzie na pokładach',
  krotko: 'ludzie',
  opis: 'Pasażerowie jachtu „Stella Nova”: spacerują, siedzą przy stolikach i leżą przy basenach. Rozbita szyba porywa najbliższych w próżnię.',
  opcje: Object.freeze([Object.freeze({ wartosc: 'wl', etykieta: 'włączeni' }), Object.freeze({ wartosc: 'wyl', etykieta: 'wyłączeni' })]),
  domyslna: 'wl',
  tryb: 'naZywo'
});

const S = { ctx: null, wl: true, G: null, postacie: null, dane: new Map(), okrety: new Map(), stan: 'brak', ms: 0 };
const maLudzi = (ok) => !!MODELE_SZKIELETU[ok.d.klucz]?.ludzie;
const los = () => fxRandom.next();

async function wczytaj(klucze) {
  const pobierz = async (url, jako) => {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${url}: ${r.status}`);
    return r[jako]();
  };
  const [ab] = await Promise.all([S.postacie ? null : pobierz(POSTACIE, 'arrayBuffer'),
    ...klucze.filter((k) => !S.dane.has(k)).map(async (k) => S.dane.set(k, await pobierz(`${MODELE_SZKIELETU[k].kat}/pasazerowie.json`, 'json')))]);
  if (ab) S.postacie = czytajPostacie(ab);
  if (!S.G) S.G = new Ludzie3D(S.postacie, S.ctx.okr3d.zasoby);
}

/** Pasażerowie okrętu, który pojawił się w biegu: pliki i pipeline w tle, potem wchodzą na pokład. */
async function dolacz(klucz) {
  S.stan = 'wczytuje';
  try {
    const nowy = !S.G;
    await wczytaj([klucz]);
    if (nowy) {
      const s = S.G.probna();
      S.ctx.okr3d.grupa.add(s);
      await Promise.all([Core3D.warmup.now(() => [s], { variant: WARIANT_INSTANCJI }), Core3D.warmup.now(() => [s], { variant: WARIANT_INSTANCJI, shadow: true })]);
      s.removeFromParent();
    }
    S.stan = 'gotowe';
  } catch (e) { S.stan = 'blad'; S.ctx.zglos?.(`ludzie: ${e?.stack || e}`); }
}

function zwolnij(id) {
  const w = S.okrety.get(id);
  if (!w) return;
  w.obraz.zwolnij();
  S.okrety.delete(id);
}

/** Wpis okrętu: nowy, gdy okręt albo jego obraz jest nowy (reset, dodanie w biegu). */
function wpis(ok, ob) {
  let w = S.okrety.get(ok.id);
  if (w && w.partie === ob.partie && w.ok === ok) return w;
  if (w) zwolnij(ok.id);
  const L = new LudzieOkretu(S.dane.get(ok.d.klucz), S.postacie.glowa.klatki, ok.d.com, los), obraz = S.G.okret(ob.partie, L);
  if (!obraz) return null;
  w = { ok, partie: ob.partie, L, obraz, rama: { pos: null, R: null, sh: null }, K: { e: [0, 0, 0], f: [0, 0, 0], r: [0, 0, 0], u: [0, 0, 0], skala: 1, tx: 1, ty: 1, blisko: 1 } };
  w.predkosc = (x, y, z, out) => {
    const R = w.rama.R, s = w.rama.sh, b = ok.model.bodies[0], v = b.angVel, a = x + s[0], c = y + s[1], d = z + s[2];
    const rx = R[0] * a + R[1] * c + R[2] * d, ry = R[3] * a + R[4] * c + R[5] * d, rz = R[6] * a + R[7] * c + R[8] * d;
    out[0] = b.vel.x + v.y * rz - v.z * ry; out[1] = b.vel.y + v.z * rx - v.x * rz; out[2] = b.vel.z + v.x * ry - v.y * rx;
    return out;
  };
  S.okrety.set(ok.id, w);
  return w;
}

/** Kamera w ramie okrętu: tam ludzie mają swoje miejsca. */
function kamera(w, cam, u) {
  const R = w.rama.R, s = w.rama.sh, p = w.rama.pos, K = w.K, x = cam.position.x - u.X - p[0], y = cam.position.y - u.Y - p[1], z = cam.position.z - p[2];
  for (let q = 0; q < 3; q++) {
    K.e[q] = R[q] * x + R[3 + q] * y + R[6 + q] * z - s[q];
    K.f[q] = R[q] * cam.przod[0] + R[3 + q] * cam.przod[1] + R[6 + q] * cam.przod[2];
    K.r[q] = R[q] * cam.prawo[0] + R[3 + q] * cam.prawo[1] + R[6 + q] * cam.prawo[2];
    K.u[q] = R[q] * cam.gora[0] + R[3 + q] * cam.gora[1] + R[6 + q] * cam.gora[2];
  }
  K.ty = Math.tan(cam.fov * Math.PI / 360); K.tx = K.ty * cam.aspect;
  K.skala = cam.pxNaJednostke * cam.odleglosc; K.blisko = cam.near;
  return Math.sqrt(K.e[0] ** 2 + K.e[1] ** 2 + K.e[2] ** 2);
}

const _p = [0, 0, 0], _n = [0, 0, 0];
/** Otwór z modułu dekompresji: `w.nx…` — normalna w ramie okrętu, `S.ctx.dekompresja.punktOtworu` — losowe miejsce w nim. */
function otwor(ok, o) {
  const w = S.okrety.get(ok.id);
  if (!w || !S.wl) return;
  const D = S.ctx.dekompresja, K = 6;
  _p[0] = _p[1] = _p[2] = 0;
  for (let k = 0; k < K; k++) { D.punktOtworu(o, _n); for (let q = 0; q < 3; q++) _p[q] += _n[q] / K; }
  _n[0] = o.nx; _n[1] = o.ny; _n[2] = o.nz;
  w.L.otwor(o.i, _p, _n, o.pole, o.p, o.t0, (out) => D.punktOtworu(o, out));
}

export const modulLudzi = {
  nazwa: 'ludzie',

  async start(ctx) {
    S.ctx = ctx;
    const zastosuj = (v) => { S.wl = v !== 'wyl'; if (!S.wl) for (const w of S.okrety.values()) w.obraz.schowaj(); };
    zastosuj(ctx.przelaczniki?.dodaj ? ctx.przelaczniki.dodaj({ ...PRZELACZNIK_LUDZI, przyZmianie: zastosuj }) : PRZELACZNIK_LUDZI.domyslna);
    ctx.dekompresja?.naOtwor.push(otwor);
    ctx.F.naZmianeOkretow.push((co) => { if (co === 'reset') for (const w of S.okrety.values()) w.L.reset(); });
    const klucze = [...new Set(ctx.fiz.okrety.filter(maLudzi).map((o) => o.d.klucz))];
    if (!klucze.length || !S.wl) return;
    try {
      await wczytaj(klucze);
      const s = S.G.probna();
      ctx.okr3d.grupa.add(s);
      Core3D.warmup.add({ name: 'ludzie na pokładach', objects: () => [s], phase: 'loading', variant: WARIANT_INSTANCJI });
      Core3D.warmup.add({ name: 'ludzie na pokładach: cień', objects: () => [s], phase: 'loading', variant: WARIANT_INSTANCJI, shadow: true });
      S.stan = 'gotowe';
    } catch (e) { S.stan = 'blad'; ctx.zglos?.(`ludzie: ${e?.stack || e}`); }
  },

  przedRenderem(ctx, t) {
    if (!S.wl) return;
    const t0 = performance.now(), czas = ctx.fiz.czas - (t.dtGry > 0 ? (1 - t.alpha) * DT : 0);
    for (const ok of ctx.fiz.okrety) {
      if (!maLudzi(ok)) continue;
      if (S.stan === 'brak' || (S.stan === 'gotowe' && !S.dane.has(ok.d.klucz))) { dolacz(ok.d.klucz); return; }
      const ob = ctx.okr3d.obrazOkretu(ok);
      if (S.stan !== 'gotowe' || !ob || ob.okret !== ok || !ob.partie) continue;
      const w = wpis(ok, ob);
      if (!w) continue;
      w.rama.pos = ob.rama.pos; w.rama.R = ob.rama.R; w.rama.sh = ob.rama.sh || ok.model.ramaM.sh;
      const dal = kamera(w, t.cam, ctx.u) - ob.partie.promienKadluba;
      w.L.podlogi(ok.stan.stan, czas);
      w.L.powietrze(ok.cisnienia, czas);
      const n = w.L.lec(czas, w.rama, w.predkosc);
      // z daleka człowiek ma mniej niż piksel: bez list i bez rysunku
      if (w.K.skala * 1.8 / Math.max(dal, 1) < LUDZIE.px[2]) { w.obraz.schowaj(); continue; }
      w.L.wybierz(w.K, w.obraz.listy);
      w.obraz.wyslij(czas, n);
    }
    for (const id of S.okrety.keys()) if (!ctx.fiz.okrety.some((o) => o.id === id)) zwolnij(id);
    S.ms += (performance.now() - t0 - S.ms) * 0.05;
  },

  liniaHud(ctx) {
    const g = ctx.fiz?.gracz, w = g && S.okrety.get(g.id);
    if (!w || g.zniszczony) return '';
    const cz = [], pow = g.wnStan?.powietrze ?? 1;
    if (w.L.naPokladzie < w.L.n) cz.push(`pasażerowie ${w.L.naPokladzie} / ${w.L.n}`);
    if (pow < 0.995) cz.push(`powietrze ${Math.round(pow * 100)}%`);
    return cz.join(' · ');
  },

  hak() {
    return {
      wl: (v) => { if (v !== undefined) S.ctx.przelaczniki.ustaw('ludzie', v ? 'wl' : 'wyl'); return S.wl; },
      strojenie: (o = {}) => Object.assign(LUDZIE, o),
      stats: () => ({ stan: S.stan, wl: S.wl, ms: +S.ms.toFixed(3), okrety: [...S.okrety.values()].map((w) => ({ id: w.ok.id, n: w.L.n, naPokladzie: w.L.naPokladzie, wylecialo: w.L.wylecialo,
        osunelo: w.L.osunelo, zniknelo: w.L.zniknelo, wLocie: w.L.stan.reduce((s, q) => s + (q === STAN.LOT ? 1 : 0), 0), poziomy: w.obraz.listy.map((l) => l.n), progi: w.L.progi.map((p) => +p.toFixed(1)) })) }),
      /** Miejsca osób (rama okrętu) i ich stan — do celowania kamerą narzędzi. */
      osoby: (id) => { const w = S.okrety.get(id ?? S.ctx.fiz.gracz?.id); return w ? { P: w.L.P, stan: w.L.stan, dane: w.L.dane, lot: w.L.lot, L: w.L } : null; }
    };
  }
};
