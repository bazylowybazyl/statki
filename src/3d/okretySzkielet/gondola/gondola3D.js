// GONDOLE OKRĘTU — obraz: jedna bryła i trzy objętości gazu na model, po egzemplarzu na każdy silnik główny. Stoją w pozie
// płyty dawnego silnika, więc jadą z kadłubem i znikają razem z nią. Stan maszyny liczy rdzeń (`gondola/mechanizm.js`).
import * as THREE from 'three/webgpu';
import { CZESC as C } from './kreator.js';
import { G, brylaGondoli } from './bryly.js';
import { CZESC_M, S as SZ, brylaSzerokiego, silownikSzczeki } from './brylySzerokiego.js';
import { WARIANT_BOCZNY, WARIANT_GONDOLI_MARSA, WARIANT_LAMELI, WARIANT_MARSA, WARIANT_SKRZYDLA, WARIANT_TN, materialGondoli, uniformyGondoli } from './material.js';
import { plazmaKanalu, wstegaGazu, zaslonyWsteczne } from './gazSzeroki.js';
import { CZESC_L, SL, brylaLamel } from './brylyLamel.js';
import { plazmaPierscieni, wstegaLamel, arkuszeWsteczne } from './gazLamel.js';
import { CZESC_S, KAT_LAMELI, SB, SK, brylaSkrzydla } from './brylySkrzydla.js';
import { brylaBoczna } from './brylaBoczna.js';
import { arkuszeSkrzydla, komoraPoprzeczna, wstegaSkrzydla } from './gazSkrzydla.js';
import { krokLameli, utworzLamele } from '../../../okrety-szkielet/gondola/lamele.js';
import { krokSzerokiego, utworzSzeroki } from '../../../okrety-szkielet/gondola/szczeki.js';
import { BARWY_MARSA, gazKomory, gazStrugi, gazWsteczny } from './gaz.js';
import { STREF, krokGondoli, utworzGondole } from '../../../okrety-szkielet/gondola/mechanizm.js';
import { POZA_FLOAT } from '../../../okrety-szkielet/plyty/plyty.js';

const ODSTEP_RUFY = 193, POL_BRYLY = 62.4;      // koniec dyszy i pół wysokości wzorca z obręczami [j.]

/** Miejsce gondoli w ramie P0 z pudła dawnego silnika: { plyta, p — początek osi (dziób gondoli), s — skala }. */
export function miejscaGondoli(d, plyty) {
  const pudla = pudlaCzesci(d, plyty);
  // najpierw duże, w parze od prawej burty
  return plyty.map((o) => { const b = pudla.get(o), s = (b[4] - b[1] + b[5] - b[2]) / 4 / POL_BRYLY; return { plyta: o, s, p: [b[0] + ODSTEP_RUFY * s, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2], pudlo: b }; }).sort((a, b) => Math.round((b.s - a.s) * 50) || a.p[1] - b.p[1]);
}

/** Połówki belek szkieletu w miejscu dawnych silników (pudła P0) → maska dla `BelkiBryly.ustawSchowane`: tych prętów nie ma czym zasłonić. */
export function polowkiWSilnikach(sz, com, pudla, zapas = 6) {
  const m = sz.a.length, maska = new Uint8Array(2 * m), P = sz.pos;
  for (let i = 0; i < m; i++) for (let h = 0; h < 2; h++) {
    const a = (h ? sz.b[i] : sz.a[i]) * 3, b = (h ? sz.a[i] : sz.b[i]) * 3;
    const x = P[a] * 0.75 + P[b] * 0.25 - com[0], y = P[a + 1] * 0.75 + P[b + 1] * 0.25 - com[1], z = P[a + 2] * 0.75 + P[b + 2] * 0.25 - com[2];
    for (const q of pudla) if (x > q[0] - zapas && x < q[3] + zapas && y > q[1] - zapas && y < q[4] + zapas && z > q[2] - zapas && z < q[5] + zapas) { maska[2 * i + h] = 1; break; }
  }
  return maska;
}

/** Model bez trójkątów podanych części (dawne silniki). Zmienia dane obrazu modelu, więc przed budową partii. */
export function bezCzesci(d, plyty) {
  const ma = new Set(plyty);
  // `idx` — blachy podzielone do gięcia, `idxP0` — oryginał, z którego rysuje się prosty okręt; gięte trójkąty części leżą też w trafieniach
  for (const P of d.glb.partie) for (const pole of ['idx', 'idxP0']) {
    const I = P[pole];
    if (!I) continue;
    const W = [];
    for (let i = 0; i < I.length; i += 3) if (!ma.has(P.obj[I[i]])) W.push(I[i], I[i + 1], I[i + 2]);
    if (W.length !== I.length) P[pole] = I.constructor.from(W);
  }
  const Z = d.glb.trafienia?.zagiete;
  if (Z) {
    const start = new Int32Array(Z.triStart.length), tri = [];
    for (let o = 0; o + 1 < start.length; o++) { if (!ma.has(o)) for (let i = Z.triStart[o]; i < Z.triStart[o + 1]; i++) tri.push(Z.tri[i]); start[o + 1] = tri.length; }
    d.glb.trafienia.zagiete = { ...Z, triStart: start, tri: Uint32Array.from(tri) };
  }
}

/** Płomień (`krokPlomienia`) → uniformy; wspólne dla obu silników. */
function plomien(U, s) { U.bieg.value.set(s.droga, s.drogaWstecz, s.kop, s.migot); U.struga.value.set(s.czoloStrugi, s.ogonStrugi, s.plomien, s.kopWstecz); }

/** Stan maszyny (`mechanizm.js`) → uniformy ruchu, żaru i gazu. */
export function ruchCzesci(U, s) {
  const R = U.ruch.array, zar = U.zar.array, dr = s.drganie * Math.sin(s.fazaDrgania) * 0.5, dx = G.skok * s.plaszcz + dr * 0.6, igla = G.iglicaSkok * s.iglica;
  R[C.IGLICA].set(0, igla, 0, 0);
  R[C.PLASZCZ].set(0, dx, 0, 0);
  const dysza = s.platki - 0.05 * s.kop + 0.004 * s.migot * s.ciag;      // uderzenie gazu rozpycha płatki
  R[C.PLATEK_ZEW].set(dysza, dx, 0, 0);
  R[C.PLATEK_WEW].set(dysza * 0.96 + 0.012, dx, 0, 0);
  R[C.DRZWI].set(G.drzwi.kat * s.drzwi, dx, 0, 0);
  R[C.ZAMEK].set(-G.zamekKat * s.zamki, 0, 0, 0);
  R[C.SRUBA].set(0, 0, s.sruba, 0);
  R[C.WIRNIK].set(0, 0, s.wirnik, 0);
  R[C.OBRECZ].set(0, dx - 2.4 * s.platki, 0, 0);
  for (let i = 0; i < STREF; i++) zar[i].x = s.zar[i];
  U.gaz.value.set(s.komora, s.czolo, s.ciag, s.moc);
  U.gaz2.value.set(s.wstecz, dx, s.drzwi, dysza);
  plomien(U, s);
  U.fazy.value.set(s.fazaCewek, s.fazaGazu, s.fazaWstecz, igla);
  U.para.value = s.para;
  U.hamuje.value = s.hamulec ? 1 : 0;
}

/** Poprzeczny silnik Marsa (`lamele.js`): lamele i wargi dostają postęp fali w miejscu obrotu wokół własnej osi. */
export function ruchLameli(U, s) {
  const R = U.ruch.array, zar = U.zar.array;
  R[CZESC_L.PIERSCIEN].set(0, SL.skokPierscieni * s.iglica, 0, 0);
  R[CZESC_L.LAMELA].set(SL.kat, 0, s.drzwi, 0);
  R[CZESC_L.WARGA].set(SL.warga.kat, 0, s.zamki, 0);
  for (let i = 0; i < STREF; i++) zar[i].x = s.zar[i];
  U.gaz.value.set(s.komora, s.czolo, s.ciag, s.moc);
  U.gaz2.value.set(s.wstecz, 0, s.drzwi, 0);
  plomien(U, s);
  U.fazy.value.set(s.fazaCewek, s.fazaGazu, s.fazaWstecz, 0);
  U.para.value = 0;
  U.hamuje.value = s.hamulec ? 1 : 0;
}

/** Silnik-skrzydło: ten sam ruch co lamele, a pierścienie komory kręcą się przeciwnie, tym szybciej, im więcej gazu. */
export function ruchSkrzydla(U, s) {
  ruchLameli(U, s);
  const R = U.ruch.array;
  R[CZESC_S.PIERSCIEN].set(s.wirnik, 0, 0, 0); R[CZESC_S.PIERSCIEN_B].set(-s.wirnik, 0, 0, 0);
  R[CZESC_S.LAMELA].set(KAT_LAMELI, 0, s.drzwi, 0); R[CZESC_S.WARGA].set(SK.warga.kat, 0, s.zamki, 0);
}

/** Silnik ze szczękami (`szczeki.js`), odłożony dla Złomiarzy. */
export function ruchSzerokiego(U, s) {
  const R = U.ruch.array, zar = U.zar.array, a = SZ.obrot * s.drzwi + s.drganie * Math.sin(s.fazaDrgania) * 0.012, klin = SZ.klinSkok * s.iglica, T = silownikSzczeki(a);
  R[CZESC_M.KLIN].set(0, klin, 0, 0);
  R[CZESC_M.SZCZEKA].set(a, 0, 0, 0);
  R[CZESC_M.ZEBATKA].set(-a * SZ.zebatka.r / SZ.zebatka.m, 0, 0, 0);
  R[CZESC_M.SILOWNIK].set(T.kat, 0, 0, 0);
  R[CZESC_M.TLOK].set(T.kat, 0, 0, T.wysuw);
  R[CZESC_M.RYGIEL].set(-SZ.rygielKat * s.zamki, 0, 0, 0);
  R[CZESC_M.WIRNIK].set(0, 0, s.wirnik, 0);
  for (let i = 0; i < STREF; i++) zar[i].x = s.zar[i];
  U.gaz.value.set(s.komora, s.czolo, s.ciag, s.moc);
  U.gaz2.value.set(s.wstecz, 0, s.drzwi, 0);
  plomien(U, s);
  U.fazy.value.set(s.fazaCewek, s.fazaGazu, s.fazaWstecz, klin);
  U.para.value = s.para;
  U.hamuje.value = s.hamulec ? 1 : 0;
}

/**
 * Miejsce szerokiego silnika: obrys pionowych szczelin w środku rufy (cztery na Olimpie). x = 0 wzorca leży na przodzie szczelin,
 * więc wręga siada w ścianie rufy, a cały silnik mieści się między okrągłymi dyszami.
 */
export function miejsceSzerokiego(d, plyty, odsuniecie = 0, wys = 0) {
  const Q = pudlaCzesci(d, plyty), b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], szczeliny = [];
  for (const [o, q] of Q) if (q[5] - q[2] > 1.3 * (q[4] - q[1])) { szczeliny.push(o); for (let i = 0; i < 3; i++) { b[i] = Math.min(b[i], q[i]); b[i + 3] = Math.max(b[i + 3], q[i + 3]); } }
  if (!szczeliny.length) return null;
  // poza płyty najbliższej osi niesie cały silnik
  const srodek = szczeliny.slice().sort((x, y) => Math.abs(Q.get(x)[1] + Q.get(x)[4]) - Math.abs(Q.get(y)[1] + Q.get(y)[4]) || x - y)[0];
  // ościeżnice dawnych szczelin: wysokie części tuż przy ścianie, między skrajnymi szczelinami
  const s = (b[4] - b[1]) / 270, y0 = (b[1] + b[4]) / 2, wszystkie = []; for (let o = 0; o < (d.M?.n || 0); o++) if (/^czesc__system/.test(d.M.nazwa[o])) wszystkie.push(o);
  const ramki = []; for (const [o, q] of pudlaCzesci(d, wszystkie)) if (q[5] - q[2] > 0.8 * (b[5] - b[2]) && q[0] < b[3] && q[3] > b[3] - 40 * s && Math.max(q[4] - y0, y0 - q[1]) < 95 * s) ramki.push(o);
  return { plyta: srodek, szczeliny, ramki, pudlo: b, s, p: [b[3] - odsuniecie * s, y0, (b[2] + b[5]) / 2 + wys * s] };
}
/**
 * Miejsca bocznych silników Olimpu: na ścianach wnęk, z których wyrastały duże dzwony (`gondole` — z `miejscaGondoli`). Oś Y silnika patrzy na
 * zewnątrz burty, więc prawa i lewa burta różnią się obrotem o 180° dookoła osi. Odsunięcia w metrach modelu względem pudła dawnego dzwonu.
 */
export function miejscaBoczne(gondole, metr) {
  return gondole.map((g) => { const b = g.pudlo, y = (b[1] + b[4]) / 2, q = Math.sign(y) || 1; return { plyta: g.plyta, pudlo: b, s: metr * SB.skala, p: [b[3] - 9.9 * metr, y + q * 8.15 * metr, (b[2] + b[5]) / 2 + 0.85 * metr], os: [-1, 0, 0, 0, q, 0, 0, 0, -q] }; });
}
function pudlaCzesci(d, plyty) {
  const pudla = new Map(plyty.map((o) => [o, [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]]));
  for (const P of d.glb.partie) for (let i = 0; i < P.obj.length; i++) {
    const b = pudla.get(P.obj[i]);
    if (b) for (let q = 0; q < 3; q++) { const v = P.pos[i * 3 + q]; if (v < b[q]) b[q] = v; if (v > b[q + 3]) b[q + 3] = v; }
  }
  return pudla;
}

// ŚWIATŁA GAZU na kadłub: f(s — stan maszyny, daj(x, y, z, moc, zasięg) w układzie silnika, wylot — czy świecić też za dyszą; w grze robi to `swiatlaWlasne.js`)
const mocWylotu = (s) => s.plomien * (1 + 0.6 * s.moc + 1.4 * s.kop + 0.15 * s.migot), mocWstecz = (s) => s.wstecz * (1 + s.kopWstecz);
const swiatlaGondoli = (s, daj, wylot) => { daj(58, 0, 0, 1.6 * s.komora, 150); if (wylot) daj(212 + 38 * s.plaszcz, 0, 0, 5 * mocWylotu(s), 300); const w = 4.2 * mocWstecz(s); daj(104, 0, 96, w, 210); daj(104, 0, -96, w, 210); };
const swiatlaSkrzydla = (s, daj, wylot) => {
  for (let z = -62; z <= 62; z += 62) { daj(44, 68, z, 1.1 * s.komora, 80); if (wylot) daj(116, 2, z, 3.6 * mocWylotu(s), 200); daj(46, -72, z, 3 * mocWstecz(s), 130); }
  // górny gaz idzie skosem na boki, środek pokładu przed mostkiem zostaje ciemny
  for (let q = -1; q <= 1; q += 2) daj(-22, 104, 108 * q, 4.2 * mocWstecz(s), 130);
};
const swiatlaBoczne = (s, daj, wylot) => { daj(44, 70, 0, 1.1 * s.komora, 80); if (wylot) daj(116, 2, 0, 3.6 * mocWylotu(s), 200); daj(-16, 110, 0, 3.4 * mocWstecz(s), 130); };

/** Rodzaje silników: bryła, materiał, gaz, ruch i układ osi wzorca w okręcie (`os`: kolumny X, Y, Z). */
export const RODZAJE = Object.freeze({
  gondola: Object.freeze({ bryla: brylaGondoli, swiatla: swiatlaGondoli, wariant: WARIANT_TN, gaz: [gazKomory, gazStrugi, gazWsteczny], ruch: ruchCzesci, utworz: utworzGondole, krok: krokGondoli, os: [-1, 0, 0, 0, -1, 0, 0, 0, 1], srodek: 90, promien: 190 }),
  gondolaMarsa: Object.freeze({ bryla: () => brylaGondoli({ styl: 'mars' }), swiatla: swiatlaGondoli, wariant: WARIANT_GONDOLI_MARSA, gaz: [gazKomory, gazStrugi, gazWsteczny].map((f) => (U) => f(U, BARWY_MARSA)), ruch: ruchCzesci, utworz: utworzGondole, krok: krokGondoli, os: [-1, 0, 0, 0, -1, 0, 0, 0, 1], srodek: 90, promien: 190 }),
  lamele: Object.freeze({ bryla: brylaLamel, wariant: WARIANT_LAMELI, gaz: [plazmaPierscieni, wstegaLamel, arkuszeWsteczne], ruch: ruchLameli, utworz: utworzLamele, krok: krokLameli, os: [-1, 0, 0, 0, 0, 1, 0, 1, 0], srodek: 58, promien: 150 }),
  /** Wybrany dla Olimpu (użytkownik 2026-12-28: „Buduj D”). */
  skrzydlo: Object.freeze({ bryla: brylaSkrzydla, swiatla: swiatlaSkrzydla, wariant: WARIANT_SKRZYDLA, gaz: [komoraPoprzeczna, wstegaSkrzydla, arkuszeSkrzydla], ruch: ruchSkrzydla, utworz: utworzLamele, krok: krokLameli, os: [-1, 0, 0, 0, 0, 1, 0, 1, 0], srodek: 50, promien: 215 }),
  /** Boczne silniki Olimpu („takie same wbudowane mniejsze”, 2026-12-28): każda burta ma własny układ osi, patrz `miejscaBoczne`. */
  boczny: Object.freeze({ bryla: brylaBoczna, swiatla: swiatlaBoczne, wariant: WARIANT_BOCZNY, gaz: [komoraPoprzeczna, wstegaSkrzydla, arkuszeSkrzydla].map((f) => (U) => f(U, SB)), ruch: ruchSkrzydla, utworz: utworzLamele, krok: krokLameli, os: [-1, 0, 0, 0, -1, 0, 0, 0, 1], srodek: 40, promien: 125 }),
  /** Styl Złomiarzy: odkryte siłowniki, koła zębate, zatrzask. Czeka na ich superkapitał (decyzja użytkownika 2026-12-27). */
  szczeki: Object.freeze({ bryla: brylaSzerokiego, wariant: WARIANT_MARSA, gaz: [plazmaKanalu, wstegaGazu, zaslonyWsteczne], ruch: ruchSzerokiego, utworz: utworzSzeroki, krok: krokSzerokiego, os: [-1, 0, 0, 0, 0, 1, 0, 1, 0], srodek: 70, promien: 240 })
});

const geometrie = new Map();
export function geometriaSilnika(rodzaj) {
  if (geometrie.has(rodzaj)) return geometrie.get(rodzaj);
  const d = rodzaj.bryla(), g = new THREE.BufferGeometry();
  for (const [n, a, k] of [['position', d.position, 3], ['normal', d.normal, 3], ['uv', d.uv, 2], ['aCz', d.aCz, 4], ['aStan', d.aStan, 4]]) g.setAttribute(n, new THREE.BufferAttribute(a, k));
  g.setIndex(new THREE.BufferAttribute(d.index, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(rodzaj.srodek, 0, 0), rodzaj.promien);
  g.userData.trojkatow = d.trojkatow;
  geometrie.set(rodzaj, g);
  return g;
}

export class Gondole3D {
  /** `okrety` — `SwiatOkretow3D` (mapa otoczenia, grupa), `miejsca` — `miejscaGondoli` albo [`miejsceSzerokiego`], `rodzaj` — z `RODZAJE`. */
  constructor(okrety, miejsca, rodzaj = RODZAJE.gondola) {
    this.miejsca = miejsca;
    this.rodzaj = rodzaj;
    /** Rysuj tylko tę jedną (podgląd); −1 — wszystkie, −2 — żadnej. */
    this.tylko = -1;
    const U = this.U = uniformyGondoli(), g = geometriaSilnika(rodzaj);
    this.material = materialGondoli(U, okrety, rodzaj.wariant);
    this.gaz = rodzaj.gaz.map((f) => f(U));
    this.zestawy = miejsca.map((m, i) => {
      const bryla = new THREE.Mesh(g, this.material), z = new THREE.Group();
      bryla.name = `gondola ${i + 1}`; bryla.castShadow = bryla.receiveShadow = true; bryla.frustumCulled = false;
      z.name = `silnik ${i + 1}`; z.matrixAutoUpdate = false;
      const gaz = this.gaz.map((w) => (i ? w.clone() : w));
      z.add(bryla, ...gaz);
      okrety.grupa.add(z);
      return { grupa: z, bryla, gaz };
    });
    this._m = new THREE.Matrix4(); this._l = new THREE.Matrix4(); this._p = new THREE.Matrix4(); this._r = new THREE.Matrix4();
  }
  get bryly() { return this.zestawy.map((z) => z.bryla); }
  get gazy() { return this.zestawy.flatMap((z) => z.gaz); }
  /** Stan maszyny → uniformy i widoczność gazu. */
  ustaw(s) {
    this.rodzaj.ruch(this.U, s);
    for (const z of this.zestawy) { z.gaz[0].visible = s.komora > 0.003; z.gaz[1].visible = s.plomien > 0.003 || s.ciag > 0.003 || s.wstecz > 0.003; z.gaz[2].visible = s.wstecz > 0.003 || s.para > 0.003; }
  }
  /** Poza okrętu w tej klatce: rama obrazu (rama M → fizyka) i pozy płyt. */
  poza(okret, rama) {
    const { _m, _l, _p, _r } = this, stan = okret.stan, P = stan.poza, R = rama.R, q = rama.pos;
    _r.set(R[0], R[1], R[2], q[0], R[3], R[4], R[5], q[1], R[6], R[7], R[8], q[2], 0, 0, 0, 1);
    for (let i = 0; i < this.miejsca.length; i++) {
      const m = this.miejsca[i], z = this.zestawy[i], b = m.plyta * POZA_FLOAT, jest = stan.stan[m.plyta] === 0 && (this.tylko === -1 || this.tylko === i);
      z.grupa.visible = jest;
      if (!jest) continue;
      _p.set(P[b], P[b + 1], P[b + 2], P[b + 3], P[b + 4], P[b + 5], P[b + 6], P[b + 7], P[b + 8], P[b + 9], P[b + 10], P[b + 11], 0, 0, 0, 1);
      const o = m.os || this.rodzaj.os, k = m.s;      // oś +X silnika patrzy ku rufie
      _l.set(o[0] * k, o[3] * k, o[6] * k, m.p[0], o[1] * k, o[4] * k, o[7] * k, m.p[1], o[2] * k, o[5] * k, o[8] * k, m.p[2], 0, 0, 0, 1);
      z.grupa.matrix.copy(_m.multiplyMatrices(_r, _p).multiply(_l));
      z.grupa.matrixWorldNeedsUpdate = true;
    }
  }
  /** Punkt silnika `i` w fizyce (światło na kadłub, kamera): x — wzdłuż osi, `yz` — poza osią [j. wzorca]. */
  punkt(i, x, out, yz = null) { const e = this.zestawy[i].grupa.matrix.elements, y = yz ? yz[0] : 0, z = yz ? yz[1] : 0; for (let q = 0; q < 3; q++) out[q] = e[q] * x + e[4 + q] * y + e[8 + q] * z + e[12 + q]; return out; }
}
