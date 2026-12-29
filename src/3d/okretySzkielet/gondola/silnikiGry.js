// SILNIKI-MECHANIZMY W GRZE: okręty z tabeli `SILNIKI_MODELI` dostają maszyny zamiast dawnych beczek (przełącznik F2 „Silniki Aquili i Olimpu”).
// Okręt ma jedną albo kilka maszyn (Olimp: środkowe skrzydło i dwa boczne), a każda to rodzaj z tabeli `RODZAJE`. Na rodzaj przypada jeden
// materiał i trzy objętości gazu na całą grę; wartości maszyny idą w `userData.silnik` siatki i w buforze ruchu części (miejsce na maszynę).
// Dawny silnik zostaje w modelu i w fizyce: na karcie chowa go znacznik w rekordzie lotu płyty (`partia.js`), więc urwany odlatuje jak dotąd,
// a przełącznik działa na żywo. Ruch liczą czyste moduły `okrety-szkielet/gondola/`, tu dostają tylko rozkazy z migawki.
import * as THREE from 'three/webgpu';
import { float, int, storage, uniform } from 'three/tsl';
import { Core3D } from '../../core3d.js';
import { zbierzZakresy, scalZakresy } from '../../zakresyWysylki.js';
import { wyslijGeometrie, zwolnijGeometrie } from '../../tsl/kopiaCpu.js';
import { LOT_FLOAT, POZA_FLOAT } from '../../../okrety-szkielet/plyty/plyty.js';
import { STREF } from '../../../okrety-szkielet/gondola/mechanizm.js';
import { STRUGA_LOTU } from '../../../okrety-szkielet/lot.js';
import { poziomDetalu } from '../lod.js';
import { CZESCI, materialGondoli } from './material.js';
import { SK } from './brylySkrzydla.js';
import { RODZAJE, miejscaBoczne, miejscaGondoli, miejsceSzerokiego, polowkiWSilnikach } from './gondola3D.js';

const SILNIK = /^czesc__silnik/;
/**
 * Okręty z maszynami: rodzaje silników (pierwszy jest główny: od niego drży kadr) i miejsca. `ukryj` — płyty dawnych silników, które maszyna zastępuje,
 * `pudla` — skąd znikają pręty szkieletu. Aquila: „delikatnie pomniejsz te silniki” (2026-12-27), kołnierz zostaje w miejscu dawnego.
 */
export const SILNIKI_MODELI = Object.freeze({
  'supercapital-tn': Object.freeze({ rodzaje: ['gondola'], skala: 0.9, uloz(d, plyty) { return [miejscaGondoli(d, plyty).map((m) => ({ ...m, s: m.s * this.skala }))]; } }),
  'olimp-mars': Object.freeze({ rodzaje: ['skrzydlo', 'boczny'], uloz(d, plyty) {
    const m = miejsceSzerokiego(d, plyty, SK.odsuniecie, SK.wys);
    if (!m) return null;
    const duze = miejscaGondoli(d, plyty.filter((o) => !m.szczeliny.includes(o))).filter((q) => q.s > 1.5);      // cztery małe dysze zostają dawne
    return [[{ ...m, ukryj: [...m.szczeliny, ...m.ramki] }], miejscaBoczne(duze, m.s)];
  } })
});
/** Rekord lotu płyty, której karta nie rysuje, choć stoi na kadłubie (`partia.js`: 0 — stoi, 1 — leci, 2 — rozbita). */
export const UKRYTA = 0.25;
/** Długość silnika na ekranie [px], od której wchodzą lżejsze bryły; poniżej `sredni` komora świeci samym metalem. */
export const LOD_GONDOLI = Object.freeze({ pelny: 150, sredni: 48 });
/** Wstrząs kadru gracza (mocne trafienie w kadłub to ok. 4). Zwykłe odpalenie jest częste, więc prawie go nie czuć. */
export const UDERZENIE = Object.freeze({ odpalenie: 0.7, dopalacz: 2.4, wstecz: 2.2 });
/** Dłuższy bok silnika we własnych jednostkach (do wyboru poziomu szczegółu). */
const DLUGOSC = Object.freeze({ gondola: 193, skrzydlo: 290, boczny: 150 });
const MASZYN = 64, WIERSZY = CZESCI + STREF, ILE_LOD = 3;

/** Maszyny modelu: [{ rodzaj, miejsca }]. Przed `oddajPartie` (potem nie ma już trójkątów). */
export function maszynyModelu(d) {
  const T = SILNIKI_MODELI[d.klucz];
  if (!T) return null;
  const plyty = [];
  for (let o = 0; o < d.M.n; o++) if (SILNIK.test(d.M.nazwa[o])) plyty.push(o);
  const U = plyty.length ? T.uloz(d, plyty) : null;
  return U ? T.rodzaje.map((rodzaj, i) => ({ rodzaj, miejsca: U[i].map((m) => ({ ...m, ukryj: m.ukryj || [m.plyta] })) })).filter((q) => q.miejsca.length) : null;
}

/** Rozkazy dla maszyn gracza ze steru w migawce: hamuje, dopóki rdzeń domyka silniki (`ciagWsteczny.js`). */
export function rozkazyGracza(s, ster, hiper, postoj, poprzRewers) {
  const przelot = !postoj && hiper?.reczny3D, gaz = postoj ? 0 : przelot ? Math.sqrt(Math.min(1, Math.max(0, hiper.gaz || 0))) : Math.min(1, Math.max(0, ster.glowny || 0));
  const r = ster.rewers || 0;
  s.gaz = gaz; s.dopalacz = gaz > 0 && !!(przelot || ster.dopalacz);
  s.hamulec = !postoj && r > 0 && (r >= 1 || r > poprzRewers);
  return r;
}

/** Wartości silnika z rysowanej siatki: jeden graf, wiele okrętów (reguła `webgpu-tsl`). */
function uniformyWspolne(atr) {
  const z = (klucz, start) => uniform(start).onObjectUpdate(({ object }) => object?.userData?.silnik?.[klucz].value ?? start), v4 = (k) => z(k, new THREE.Vector4());
  const baza = uniform(0, 'int').onObjectUpdate(({ object }) => object?.userData?.silnik?.baza ?? 0), B = storage(atr, 'vec4', MASZYN * WIERSZY).toReadOnly().setName('gondolaRuch');
  const tablica = (od) => ({ element: (i) => B.element(int(baza).add(od).add(int(i))) });
  return { ruch: tablica(0), zar: tablica(CZESCI), gaz: v4('gaz'), gaz2: v4('gaz2'), fazy: v4('fazy'), bieg: v4('bieg'), struga: v4('struga'), para: z('para', 0), hamuje: z('hamuje', 0), moc: z('moc', 1), zdejmij: float(0) };
}
/** Strona CPU tych samych wartości, w kształcie, którego oczekuje ruch z `RODZAJE`. */
function wartosci(atr, miejsce) {
  const baza = miejsce * WIERSZY, v = () => ({ value: new THREE.Vector4() });
  const wiersz = (i) => { const o = (baza + i) * 4, A = atr.array; return { set(x, y, z, w) { A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = w; }, set x(t) { A[o] = t; } }; };
  return { baza, ruch: { array: Array.from({ length: CZESCI }, (_, i) => wiersz(i)) }, zar: { array: Array.from({ length: STREF }, (_, i) => wiersz(CZESCI + i)) },
    gaz: v(), gaz2: v(), fazy: v(), bieg: v(), struga: v(), para: { value: 0 }, hamuje: { value: 0 }, moc: { value: 1 } };
}

function geometria(d, rodzaj) {
  const g = new THREE.BufferGeometry(), R = RODZAJE[rodzaj];
  for (const [n, k] of [['position', 3], ['normal', 3], ['uv', 2], ['aCz', 4], ['aStan', 4]]) g.setAttribute(n, new THREE.BufferAttribute(d[n], k));
  g.setIndex(new THREE.BufferAttribute(d.index, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(R.srodek, 0, 0), R.promien);
  g.userData.trojkatow = d.trojkatow;
  return g;
}
const WSZYSTKIE = Object.freeze([...new Set(Object.values(SILNIKI_MODELI).flatMap((m) => m.rodzaje))]);
let _bryly = null;
/** Bryły wszystkich rodzajów w trzech poziomach szczegółu, raz na stronę, w workerze. Gra woła to na początku ładowania, żeby liczyły się obok reszty. → Promise z { rodzaj: geometrie } */
export function brylyGondoli() {
  if (_bryly) return _bryly;
  const G = Object.fromEntries(WSZYSTKIE.map((r) => [r, []])), naStronie = () => { for (const r of WSZYSTKIE) for (let i = 0; i < ILE_LOD; i++) G[r][i] ||= geometria(RODZAJE[r].bryla({ detal: i }), r); return G; };
  if (typeof Worker === 'undefined') return (_bryly = Promise.resolve().then(naStronie));
  return (_bryly = new Promise((ok) => {
    const w = new Worker(new URL('./gondola.worker.js', import.meta.url), { type: 'module', name: 'gondole' });
    const koniec = (blad) => { w.terminate(); if (blad) console.warn('[gondole] bryły bez workera: ' + blad); ok(blad ? naStronie() : G); };
    w.onmessage = ({ data }) => { if (data.d) G[data.rodzaj][data.detal] = geometria(data.d, data.rodzaj); else koniec(data.blad); };
    w.onerror = (e) => koniec(e.message || 'błąd workera');
    w.postMessage({ rodzaje: WSZYSTKIE, detale: [0, 1, 2] });
  }));
}

// siatka świateł bieżącego silnika (bez domknięć co klatkę)
const _sw = { grid: null, e: null, k: 1, r: 0, g: 0, b: 0 };
function dajSwiatlo(x, y, z, moc, zas) {
  if (!(moc > 0.02)) return;
  const { grid, e, k } = _sw;
  grid.add(e[0] * x + e[4] * y + e[8] * z + e[12] - grid.originX, e[1] * x + e[5] * y + e[9] * z + e[13] - grid.originY, e[2] * x + e[6] * y + e[10] * z + e[14], zas * k, _sw.r * moc, _sw.g * moc, _sw.b * moc, 1);
}

export class SilnikiGry {
  /** `okrety` — `SwiatOkretow3D`. */
  constructor(okrety) {
    this.okrety = okrety;
    this.wlaczone = true;
    /** Uderzenie silnika gracza w kadr: f(siła w skali `WstrzasWalki.trafienie`). Podpina powłoka gry. */
    this.naUderzenie = null;
    this.zestawy = new Map();                     // obraz okrętu → zestaw maszyn
    this.modele = new Map();                      // dane modelu → maszyny
    this.rodzaje = new Map();                     // nazwa → { R, material, gaz } rodzajów, które ma któryś wczytany model
    this.wolne = Array.from({ length: MASZYN }, (_, i) => MASZYN - 1 - i);
    this.geometrie = null;
    this.stat = { okrety: 0, gondole: 0, trojkaty: 0 };
    this.atr = new THREE.StorageBufferAttribute(new Float32Array(MASZYN * WIERSZY * 4), 4);
    this.U = uniformyWspolne(this.atr);
    this.rozkaz = { gaz: 0, dopalacz: false, hamulec: false };
    this._m = new THREE.Matrix4(); this._l = new THREE.Matrix4();
  }

  /** Miejsca silników modelu trzeba policzyć, zanim strona odda jego trójkąty. */
  przygotuj(d) {
    if (this.modele.has(d)) return this.modele.get(d);
    const M = maszynyModelu(d);
    this.modele.set(d, M);
    if (M) for (const { rodzaj } of M) if (!this.rodzaje.has(rodzaj)) { const R = RODZAJE[rodzaj]; this.rodzaje.set(rodzaj, { R, material: materialGondoli(this.U, this.okrety, R.wariant), gaz: R.gaz.map((f) => f(this.U)) }); }
    return M;
  }

  // ------------------------------------------------------------------------------------------ okręty
  ma(ob) { return this.wlaczone && this.zestawy.has(ob); }
  dodaj(ob) {
    const M = this.przygotuj(ob.d);
    if (!M || this.zestawy.has(ob) || this.wolne.length < M.length) return;
    const z = { maszyny: [], silniki: [], plyty: new Set(), rewers: 0, hamuje: 0, stoi: 0, okret: null };
    for (const { rodzaj, miejsca } of M) {
      const nr = this.wolne.pop(), W = this.rodzaje.get(rodzaj), U = wartosci(this.atr, nr), q = { rodzaj, R: W.R, nr, U, s: W.R.utworz(), silniki: [], lod: -1 };
      for (const [i, m] of miejsca.entries()) {
        const grupa = new THREE.Group(), bryla = new THREE.Mesh(this.geometrie[rodzaj][0], W.material), gaz = W.gaz.map((w) => new THREE.Mesh(w.geometry, w.material));
        grupa.name = `silnik ${rodzaj} ${i + 1}`; grupa.matrixAutoUpdate = false; bryla.name = rodzaj === 'gondola' ? 'gondola' : `silnik: ${rodzaj}`; bryla.castShadow = bryla.receiveShadow = true;
        for (const [j, g] of gaz.entries()) { g.name = W.gaz[j].name; g.frustumCulled = false; g.renderOrder = W.gaz[j].renderOrder; g.visible = false; }
        for (const x of [bryla, ...gaz]) { x.userData.silnik = U; x.matrixAutoUpdate = false; grupa.add(x); }
        ob.partie.grupa.add(grupa);
        const si = { m, grupa, bryla, gaz };
        q.silniki.push(si); z.silniki.push(si);
        for (const o of m.ukryj) z.plyty.add(o);
      }
      z.maszyny.push(q);
    }
    this.zestawy.set(ob, z);
  }
  usun(ob) {
    const z = this.zestawy.get(ob);
    if (!z) return;
    for (const q of z.silniki) q.grupa.removeFromParent();
    for (const q of z.maszyny) this.wolne.push(q.nr);
    this.zestawy.delete(ob);
  }
  /** Po `SwiatOkretow3D.synchronizuj`: zestaw na każdy okręt z maszynami, nowe życie okrętu = zimne maszyny od nowa. */
  synchronizuj() {
    const zywe = new Set(this.okrety.obrazy);
    for (const ob of this.zestawy.keys()) if (!zywe.has(ob)) this.usun(ob);
    if (!this.geometrie) return;
    for (const ob of this.okrety.obrazy) {
      this.dodaj(ob);
      const z = this.zestawy.get(ob);
      if (z && z.okret !== ob.okret) { z.okret = ob.okret; z.rewers = 0; for (const q of z.maszyny) { q.s = q.R.utworz(); for (let i = 0; i < 180; i++) q.R.krok(q.s, 1 / 60); } }
    }
    this._podepnij();
  }
  wlacz(tak) { this.wlaczone = !!tak; this._podepnij(); }
  _podepnij() {
    for (const [ob, z] of this.zestawy) {
      for (const q of z.silniki) q.grupa.visible = this.wlaczone;
      if (ob.dysze) ob.dysze.gondole = this.wlaczone ? z.plyty : false;
      if (!this.wlaczone) for (const q of z.silniki) this._schowaj(ob, q.m, 0);
      this._belki(ob, z);
    }
  }
  /** Pręty szkieletu w miejscu dawnych silników: schowane, dopóki stoi tam maszyna, po jej urwaniu widać rozdarty szkielet. */
  _belki(ob, z) {
    const ok = ob.okret, stoja = this.wlaczone && ok ? z.silniki.filter((q) => ok.stan.stan[q.m.plyta] === 0) : [];
    z.stoi = stoja.length;
    if (!ok?.sz || !ob.brylyDla) return;
    ob.brylyDla(ok).ustawSchowane(stoja.length ? polowkiWSilnikach(ok.sz, ob.d.com, stoja.map((q) => q.m.pudlo)) : null);
    ok.brylyBrudne = true;
  }
  /** Znacznik ukrycia dawnych silników. Migawka nadpisuje rekord płyty tylko przy zmianie, wtedy znacznik wraca w następnej klatce. */
  _schowaj(ob, m, znak) {
    const P = ob.partie;
    for (let i = 0; i < m.ukryj.length; i++) {
      const p = m.ukryj[i], o = p * LOT_FLOAT + 7, v = P.lot[o];
      if (v > 0.5 || v === znak) continue;
      P.lot[o] = znak;
      zbierzZakresy(P.z.atrLot, (P.baza + p) * LOT_FLOAT, LOT_FLOAT);
    }
  }

  // ------------------------------------------------------------------------------------------ krok i klatka
  /** Raz na krok fizyki: rozkazy z migawki → maszyny. */
  poKroku(fiz, dt) {
    if (!this.wlaczone) return;
    const postoj = !!(fiz.atmosfera?.naGruncie || fiz.atmosfera?.rozbity), r = this.rozkaz;
    for (const [ob, z] of this.zestawy) {
      const ok = ob.okret, Z = ob.partie.zasilanie;
      if (!ok) continue;
      r.gaz = 0; r.dopalacz = r.hamulec = false;
      if (ok === fiz.gracz) z.rewers = fiz.sterDysz ? rozkazyGracza(r, fiz.sterDysz, fiz.napedStan?.hiper, postoj, z.rewers) : 0;
      else {
        const n = ok.aiStan?.naped;
        r.gaz = n?.gaz || 0; r.dopalacz = !!n?.dopalacz;
        // pilot AI przyhamowuje też na ułamek sekundy: maszyna rusza dopiero, gdy hamuje naprawdę
        z.hamuje = n?.hamulec ? z.hamuje + dt : 0;
        r.hamulec = z.hamuje > 0.35;
      }
      const wl = !ok.zniszczony && (!Z || Z.struga > 0.03 || Z.blysk > 0.01), gaz = Z && wl ? r.gaz * Math.min(1, Z.struga) : r.gaz;
      const s = z.maszyny[0].s, kop = s.kop, kopW = s.kopWstecz;
      for (let i = 0; i < z.maszyny.length; i++) { const q = z.maszyny[i], w = q.s; w.gaz = gaz; w.dopalacz = r.dopalacz; w.hamulec = r.hamulec; w.wlaczony = wl; q.R.krok(w, dt); }
      if (ok === fiz.gracz && this.naUderzenie && (s.kop > kop + 0.2 || s.kopWstecz > kopW + 0.2)) this.naUderzenie(s.kopWstecz > kopW ? UDERZENIE.wstecz : s.dopalacz ? UDERZENIE.dopalacz : UDERZENIE.odpalenie);
      // światło wylotów na kadłubie (`swiatlaWlasne.js`) idzie za płomieniem
      if (ob.dysze && ok !== fiz.gracz) ob.dysze.ciag = STRUGA_LOTU.jalowy + s.plomien * (STRUGA_LOTU.pelny - STRUGA_LOTU.jalowy);
    }
  }
  /** Raz na klatkę, po pozach płyt: silnik jedzie ze swoją płytą i znika, gdy ją urwie (wtedy wracają dawne części, które jeszcze stoją). */
  klatka() {
    const st = this.stat, { _m, _l } = this;
    st.okrety = st.gondole = st.trojkaty = 0;
    if (!this.wlaczone) return;
    for (const [ob, z] of this.zestawy) {
      const ok = ob.okret;
      if (!ok || !ob.partie.grupa.visible) continue;
      const P = ok.stan.poza;
      let stoi = 0;
      st.okrety++;
      for (let i = 0; i < z.maszyny.length; i++) {
        const M = z.maszyny[i], s = M.s, blisko = M.lod < 2;
        M.R.ruch(M.U, s);
        zbierzZakresy(this.atr, M.U.baza * 4, WIERSZY * 4);
        for (let j = 0; j < M.silniki.length; j++) {
          const { m, grupa, gaz, bryla } = M.silniki[j], b = m.plyta * POZA_FLOAT, k = m.s, o = m.os || M.R.os, jest = ok.stan.stan[m.plyta] === 0;
          this._schowaj(ob, m, jest ? UKRYTA : 0);
          grupa.visible = jest;
          if (!jest) continue;
          stoi++;
          _m.set(P[b], P[b + 1], P[b + 2], P[b + 3], P[b + 4], P[b + 5], P[b + 6], P[b + 7], P[b + 8], P[b + 9], P[b + 10], P[b + 11], 0, 0, 0, 1);
          _l.set(o[0] * k, o[3] * k, o[6] * k, m.p[0], o[1] * k, o[4] * k, o[7] * k, m.p[1], o[2] * k, o[5] * k, o[8] * k, m.p[2], 0, 0, 0, 1);      // oś +X silnika patrzy ku rufie
          grupa.matrix.multiplyMatrices(_m, _l); grupa.matrixWorldNeedsUpdate = true;
          gaz[0].visible = blisko && s.komora > 0.003;
          gaz[1].visible = s.plomien > 0.003 || s.ciag > 0.003 || (blisko && s.wstecz > 0.003);
          gaz[2].visible = s.wstecz > 0.003 || (blisko && s.para > 0.003);
          st.gondole++; st.trojkaty += bryla.geometry.userData.trojkatow;
        }
      }
      if (stoi !== z.stoi) this._belki(ob, z);
    }
    scalZakresy(this.atr, WIERSZY * 4);
  }
  /** Lżejsza bryła na dalszy plan. `px` — długość kadłuba na ekranie. */
  ustawLod(ob, px, tryb) {
    const z = this.zestawy.get(ob);
    if (!z) return;
    for (let i = 0; i < z.maszyny.length; i++) {
      const q = z.maszyny[i], w = px * DLUGOSC[q.rodzaj] * q.silniki[0].m.s / (ob.d.obrys.x1 - ob.d.obrys.x0), l = tryb >= 0 ? Math.round(Math.max(0, tryb - 0.01)) : poziomDetalu(w, q.lod, LOD_GONDOLI);
      if (l === q.lod) continue;
      q.lod = l;
      const G = this.geometrie[q.rodzaj];
      for (const x of q.silniki) x.bryla.geometry = G[l] || G[0];
    }
  }
  /** Krok świateł: gaz wsteczny i komora na kadłub (`grid` — siatka świateł Core3D). Wyloty świecą jak dotąd z `swiatlaWlasne.js`. */
  swiatla(ctx) {
    const grid = ctx.grid;
    if (!grid || !this.wlaczone) return;
    _sw.grid = grid;
    for (const [ob, z] of this.zestawy) {
      if (!ob.partie.grupa.visible) continue;
      for (let i = 0; i < z.maszyny.length; i++) {
        const q = z.maszyny[i];
        if (q.lod > 1 || (q.s.wstecz < 0.01 && q.s.komora < 0.01)) continue;
        const W = q.R.wariant.plazma, j = 1.3 / Math.max(W[0], W[1], W[2]);
        _sw.r = W[0] * j; _sw.g = W[1] * j; _sw.b = W[2] * j;
        for (let n = 0; n < q.silniki.length; n++) { const x = q.silniki[n]; if (!x.grupa.visible) continue; _sw.e = x.grupa.matrixWorld.elements; _sw.k = x.m.s; q.R.swiatla(q.s, dajSwiatlo, false); }
      }
    }
    _sw.grid = _sw.e = null;
  }

  // ------------------------------------------------------------------------------------------ ładowanie
  /** Bryły gotowe → silniki na okrętach. Wzory w scenie: programy brył, cienia i gazu czekają, zanim pierwszy taki okręt wejdzie do bitwy. */
  async start() {
    this.geometrie = await brylyGondoli();
    this.synchronizuj();
    for (const [rodzaj, W] of this.rodzaje) {
      const U = wartosci(this.atr, 0), bryla = new THREE.Mesh(this.geometrie[rodzaj][0], W.material);
      bryla.castShadow = bryla.receiveShadow = true; bryla.name = `silnik ${rodzaj}: wzór`;
      for (const x of [bryla, ...W.gaz]) { x.userData.silnik = U; x.visible = false; this.okrety.grupa.add(x); }
      Core3D.warmup.add({ name: `silnik ${rodzaj}: bryła`, objects: () => [bryla], phase: 'loading' });
      Core3D.warmup.add({ name: `silnik ${rodzaj}: cień`, objects: () => [bryla], phase: 'loading', shadow: true });
      Core3D.warmup.add({ name: `silnik ${rodzaj}: gaz`, objects: () => W.gaz, phase: 'loading' });
    }
    Core3D.addFxStep({ name: 'gondole: światło gazu', order: 12, lights: (ctx) => this.swiatla(ctx) });
  }
  /** Po rozgrzewce: bryły na kartę, kopie ze strony. → zwolnione bajty */
  oddajKopie(renderer) {
    let b = 0;
    for (const rodzaj of this.rodzaje.keys()) for (const g of this.geometrie?.[rodzaj] || []) if (wyslijGeometrie(renderer, g)) b += zwolnijGeometrie(renderer, g, []);
    return b;
  }
}
