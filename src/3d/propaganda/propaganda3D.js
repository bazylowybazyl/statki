// PROPAGANDA — ekrany i hologramy w mieście. Fasada modułu obrazu: nośniki jako partie instancji z trzema poziomami szczegółu,
// jeden telebim na wszystkie kanały, hologram z projektorem. Moduł nie czyta okna ani stanu gry: miejsca nośników, kanały i
// reakcje dostaje z zewnątrz, filmy przez obiekt strony (src/gra/propaganda/filmy.js).
//
//   const p = new Propaganda3D({ core: Core3D, slonce: węzeł vec3 ku Słońcu, filmy });
//   await p.wczytaj('/assets/propaganda/');
//   p.dodajNosnik({ rodzaj: 'wieza', x, y, z, kurs, kanal: 0 });            // scena Core3D w double; przód nośnika = kurs + 90°
//   p.dodajNosnik({ rodzaj: 'projektor', x, y, z, kurs, hologram: 'flagowiec' });
//   p.dodajCiagi({ srodek, orbita, uklad });                              // przed `wczytaj`: ekrany wbudowane w ring (ciagi3D.js)
//   Same ciągi, bez wież i hologramów (i bez atlasu telebimu): `new Propaganda3D({ …, nosniki: false })`.
//   p.start();                                                             // siatki, krok efektów, wpis rozgrzewki
//   await p.gotowe;                                                        // tylko w działającej grze (dema, narzędzia) — nie w starcie modułu
//   p.reakcja({ typ: 'alarm', czas: 0 });  p.reakcja(null);  p.reakcja({ typ: 'powitanie', okret: 'ATLAS' });
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { uniform } from 'three/tsl';
import { WARIANT_INSTANCJI } from '../rozgrzewka.js';
import { blachaTN } from '../ringStocznia/mapyStoczni.js';
import { mapaBiurTN } from '../ringStocznia/biuraTN.js';
import { FRAKCJE_PROPAGANDY, HOLOGRAMY, SPOTY, FILMY } from '../../data/propaganda.js';
import { Nadawca } from './nadawca.js';
import { Telebim } from './telebim.js';
import { barwa } from './uklady.js';
import { POLE_ZNAKU, STYLE_KROJU, ulozNapis } from './kroj.js';
import { materialEkranu, materialHologramu, materialNosnika, materialObreczy, materialSnopa } from './materialy.js';
import { EKRAN, PROGI, PROJEKTOR } from './wymiary.js';
import { Ciagi3D, wczytajObraz } from './ciagi3D.js';

const MIEJSC = 16;

function instancje(zrodlo, pola) {
  const g = new THREE.InstancedBufferGeometry(); if (zrodlo.index) g.setIndex(zrodlo.index);
  for (const [k, a] of Object.entries(zrodlo.attributes)) g.setAttribute(k, a);
  for (const [k, a] of Object.entries(pola)) g.setAttribute(k, a);
  g.instanceCount = 0; return g;
}
const bufor = () => new THREE.InstancedBufferAttribute(new Float32Array(MIEJSC * 4), 4);

/** Lico ekranu: wycinek walca, uv.y w górę. */
function geometriaEkranu(kol = 32) {
  const { szer, wys, dol, promien: R, lico } = EKRAN, p = [], n = [], u = [], ix = [];
  for (let i = 0; i <= kol; i++) for (const j of [0, 1]) { const x = (i / kol - .5) * szer, a = x / R; p.push((R + lico) * Math.sin(a), (R + lico) * Math.cos(a) - R, dol + j * wys); n.push(Math.sin(a), Math.cos(a), 0); u.push(1 - i / kol, j); }
  for (let i = 0; i < kol; i++) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); return g;
}
function geometriaSnopa(kol = 64, wier = 10) {
  const p = [], n = [], u = [], ix = [], r0 = PROJEKTOR.promienSoczewki, r1 = 430, z0 = PROJEKTOR.soczewka, z1 = PROJEKTOR.srodekHologramu - 90;
  for (let j = 0; j <= wier; j++) for (let i = 0; i <= kol; i++) { const a = i / kol * Math.PI * 2, t = j / wier, r = r0 + (r1 - r0) * t; p.push(r * Math.cos(a), r * Math.sin(a), z0 + (z1 - z0) * t); const k = Math.hypot(z1 - z0, r1 - r0); n.push(Math.cos(a) * (z1 - z0) / k, Math.sin(a) * (z1 - z0) / k, -(r1 - r0) / k); u.push(i / kol, t); }
  for (let j = 0; j < wier; j++) for (let i = 0; i < kol; i++) { const a = j * (kol + 1) + i, b = a + kol + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); return g;
}
/** Obręcz z napisem i podziałką; tekst czyta się od zewnątrz, w stronę rosnącego kąta. */
function geometriaObreczy(tekst, styl, miejsca, wys = 46) {
  const R = PROJEKTOR.promienObreczy, z0 = PROJEKTOR.srodekHologramu - 250, p = [], w = [], ix = [], u = ulozNapis(tekst, STYLE_KROJU[styl], .22), obw = 2 * Math.PI * R, razy = Math.max(1, Math.round(obw / (u.szer * wys))), krok = obw / razy, h = krok / u.szer;
  const ctw = (s0, s1, a, b, wz) => { const k = p.length / 3; for (const [s, z, q] of [[s0, a, 0], [s1, a, 1], [s1, b, 2], [s0, b, 3]]) { const t = s / R; p.push(R * Math.cos(t), R * Math.sin(t), z); w.push(...wz[q]); } ix.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  for (let r = 0; r < razy; r++) for (const z of u.znaki) {
    const m = miejsca.get(`${styl}|${z.z}`), s = r * krok + (z.x - m.mar) * h, a = z0 - m.dol * h, b = a + m.h * h, y0 = 0, y1 = m.h;
    ctw(s, s + m.w * h, a, b, [[m.u, m.v + m.vh, y0, 1], [m.u + m.uw, m.v + m.vh, y0, 1], [m.u + m.uw, m.v, y1, 1], [m.u, m.v, y1, 1]]);
  }
  const zero = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], n = 240;
  for (let i = 0; i < n; i++) { const s = i / n * obw, d = i % 10 ? (i % 5 ? 9 : 15) : 26; ctw(s, s + 2.2, z0 - 34 - d, z0 - 34, zero); ctw(s, s + obw / n, z0 - 34, z0 - 31.6, zero); ctw(s, s + obw / n, z0 + h + 30, z0 + h + 32, zero); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('pole', new THREE.Float32BufferAttribute(w, 4)); g.setIndex(ix); return g;
}

export class Propaganda3D {
  constructor({ core, slonce = null, filmy = null, kanaly = [{ frakcja: 'terra_nova' }], jasnoscNoc = .8, jasnoscDzien = .94, nosniki = true }) {
    this.core = core; this.filmy = filmy; this.nosniki = []; this.nadawca = new Nadawca(kanaly);
    const v3 = (h) => uniform(new THREE.Vector3(...barwa(h))), f = FRAKCJE_PROPAGANDY[kanaly[0].frakcja];
    this.U = { slonce: slonce || uniform(new THREE.Vector3(0, 0, 1)), zegar: uniform(0), noc: uniform(jasnoscNoc), dzien: uniform(jasnoscDzien), holo: v3(f.hologram), barwa: v3(f.hologram), akcent: v3(f.hologramAkcent), obrot: uniform(0), wejscie: uniform(0) };
    this.telebim = !nosniki ? null : new Telebim({ kanalow: kanaly.length, anizotropia: Math.min(8, core.getMaxAnisotropy?.() || 8) });
    this.grupa = new THREE.Group(); this.grupa.name = 'Propaganda'; this.partie = {}; this.t0 = -1; this.holoStart = -1;
    this.stan = { nosniki: 0, widoczne: 0, poziomy: [0, 0, 0], spoty: [], telebim: this.telebim?.stat ?? null, film: false };
  }

  /** Ciągi ekranów wbudowane w ring: `uklad` — UkladCiagow (src/game/propaganda/ukladCiagow.js), `srodek` ringu w scenie, `orbita`. */
  dodajCiagi(o) { this._ciagi = o; return this; }

  async wczytaj(baza = '/assets/propaganda/') {
    if (!this.telebim) { this.blacha = blachaTN(); this.biura = mapaBiurTN(); return this._wczytajCiagi(baza); }
    const L = new GLTFLoader(), [nosniki, holo] = await Promise.all([L.loadAsync(`${baza}nosniki.glb`), L.loadAsync(`${baza}hologramy.glb`)]);
    const geo = (g, n) => { const o = g.scene.getObjectByName(n); if (!o?.geometry) throw new Error(`propaganda: brak modelu ${n}`); o.material?.dispose?.(); return o.geometry; };
    const blacha = this.blacha = blachaTN(), biura = this.biura = mapaBiurTN(), U = this.U, atlas = this.telebim.cel.texture;
    const mW = materialNosnika({ atlas, blacha, biura, U, ekran: true }), mP = materialNosnika({ blacha, biura, U, soczewka: true });
    const partia = (nazwa, g, mat, zOknem, kolejnosc = 0) => {
      const p = { os: bufor(), ok: zOknem ? bufor() : null }, ig = instancje(g, { osadzenie: p.os, ...(p.ok ? { okno: p.ok } : {}) }), s = p.siatka = new THREE.Mesh(ig, mat);
      s.name = `Propaganda:${nazwa}`; s.frustumCulled = false; s.renderOrder = kolejnosc; s.visible = false; this.grupa.add(s); this.partie[nazwa] = p; return p;
    };
    for (let l = 0; l < 3; l++) { partia(`Wieza-${l}`, geo(nosniki, `Wieza-${l}`), mW, true); partia(`Projektor-${l}`, geo(nosniki, `Projektor-${l}`), mP, false); }
    partia('Ekran', geometriaEkranu(), materialEkranu({ atlas, U }), true); for (const f of Object.keys(FRAKCJE_PROPAGANDY)) partia(`Godlo-${f}`, geo(nosniki, `Godlo-${f}`), mW, true);
    // hologramy: wspólny snop, na rodzaj bryła (głębia i obraz) i obręcz z własnym napisem — materiały wspólne
    partia('Snop', geometriaSnopa(), materialSnopa({ U }), false, 5); const mG = materialHologramu({ U, glebia: true }), mH = materialHologramu({ U }), mO = materialObreczy({ U, sdf: this.telebim.sdf, zasieg: POLE_ZNAKU.zasieg }); this.zakresy = {};
    for (const [id, h] of Object.entries(HOLOGRAMY)) {
      const g = geo(holo, h.model); g.computeBoundingBox(); this.zakresy[id] = [g.boundingBox.min.z, g.boundingBox.max.z]; partia(`Glebia-${id}`, g, mG, true, 7); partia(`Hologram-${id}`, g, mH, true, 8);
      partia(`Obrecz-${id}`, geometriaObreczy(h.napis, FRAKCJE_PROPAGANDY[h.frakcja].podpis, this.telebim.kroj.miejsca), mO, false, 6);
    }
    await this._wczytajCiagi(baza); this.telebim.ustawPanorame(this.ciagi?.pano ?? await wczytajObraz(this.core, baza, FRAKCJE_PROPAGANDY[this.nadawca.kanaly[0].frakcja].panorama)); return this;
  }
  async _wczytajCiagi(baza) {
    if (this._ciagi) this.ciagi = await new Ciagi3D({ core: this.core, U: this.U, blacha: this.blacha, biura: this.biura, frakcja: this.nadawca.kanaly[0].frakcja, ...this._ciagi }).wczytaj(baza);
    return this;
  }

  /** Nowy nośnik (pozycja sceny w double). Zwraca rekord — `przestaw(rekord, { x, … })` zmienia miejsce, kanał albo hologram. */
  dodajNosnik(n) { const r = { kanal: 0, hologram: null, lod: -1, d: 0, px: 0, ...n }; if (!this.nosniki.length) this.grupa.position.set(r.x, r.y, r.z); this.nosniki.push(r); this.stan.nosniki = this.nosniki.length; this._brudne = true; return r; }
  przestaw(r, zmiany) { Object.assign(r, zmiany); r.lod = -1; if (r === this.nosniki[0]) { this.grupa.position.set(r.x, r.y, r.z); this.grupa.updateMatrixWorld(true); } this._brudne = true; }

  // AGENT: `start()` NIE czeka na rozgrzewkę. Wpis fazy 'loading' kończy się dopiero po `Core3D.warmup.flush`, a gra woła go PO starcie
  // wszystkich modułów — czekanie tutaj zawiesza ekran ładowania. Do końca rozgrzewki ekrany się nie rysują (`rozgrzane`).
  start() {
    const C = this.core; C.scene.add(this.grupa); this.grupa.updateMatrixWorld(true); if (this.ciagi) this.ciagi.dodajDo(C.scene);
    this.krokFx = { name: 'propaganda', update: () => this._krok() }; C.addFxStep(this.krokFx);
    const wpis = C.warmup?.add?.({ name: 'propaganda', objects: () => [...Object.values(this.partie).map((p) => p.siatka), ...(this.ciagi?.siatki || []), ...(this.ciagi?.toru?.siatki || []), ...(this.ciagi?.czola?.siatki || []), ...(this.ciagi?.kolej?.siatki || [])], phase: 'loading', variant: WARIANT_INSTANCJI, ortho: false });
    this.gotowe = Promise.all([this.telebim?.rozgrzej(C.renderer), wpis?.promise]).then(() => { this.rozgrzane = true; return this; }); return this;
  }
  get teraz() { return this.core.frameNowMs() / 1000 - this.t0; }
  /** { typ: 'alarm' | 'zwyciestwo' | 'powitanie', czas?, okret?, s? — miejsce alarmu na ringu [m] } | null */
  reakcja(r) { this.nadawca.reakcja(r, this.teraz); this.ciagi?.reakcja(r, this.teraz); }
  ustawKanal(nr, frakcja, ramowka = null) { this.nadawca.ustawKanal(nr, frakcja, ramowka, this.teraz); this._brudne = true; }   // godło na wieży idzie za frakcją kanału
  /** Hologram od nowa: bryła narasta od dołu. */
  odslonHologram() { this.holoStart = this.teraz; }
  ustawFrakcjeHologramu(id) { const f = FRAKCJE_PROPAGANDY[id], b = barwa(f.hologram); this.U.barwa.value.set(...b); this.U.holo.value.set(...b); this.U.akcent.value.set(...barwa(f.hologramAkcent)); this.odslonHologram(); }
  /** Frakcja ciągów w ścianach ringu (hasła i barwy). */
  ustawFrakcjeCiagow(id) { this.ciagi?.ustawFrakcje(id); }

  _krok() {
    const C = this.core, cam = C.cameraPersp; if (!cam || !this.rozgrzane) return;
    if (this.t0 < 0) { this.t0 = C.frameNowMs() / 1000; this.holoStart = 1.2; }
    const t = this.teraz, U = this.U, e = cam.matrixWorld.elements, skala = (this.wysokoscOkna || 1080) / (2 * Math.tan(cam.fov * Math.PI / 360));
    U.zegar.value = t; U.obrot.value = t * .045; U.wejscie.value = Math.max(0, Math.min(1, (t - this.holoStart) / 4.5));
    this.ciagi?.krok(t, cam); if (!this.telebim) return;
    let ekran = false, zmiana = this._brudne === true, wid = 0;
    for (let i = 0; i < this.nosniki.length; i++) {
      const r = this.nosniki[i], w = r.rodzaj === 'wieza' ? EKRAN.wysokosc : PROJEKTOR.srodekHologramu + 200, dx = r.x - e[12], dy = r.y - e[13], dz = r.z + w * .5 - e[14], d = Math.max(1, Math.sqrt(dx * dx + dy * dy + dz * dz));
      r.d = d; r.px = w * skala / d; const przod = -(dx * e[8] + dy * e[9] + dz * e[10]) / d; r.widac = r.px > 3 && (przod > .35 || d < 2500); if (r.widac) { wid++; if (r.rodzaj === 'wieza') ekran = true; }
      const h = PROGI.histereza, g0 = PROGI.blisko * (r.lod === 0 ? 1 - h : 1 + h), g1 = PROGI.srednio * (r.lod >= 0 && r.lod <= 1 ? 1 - h : 1 + h), l = r.px > g0 ? 0 : r.px > g1 ? 1 : 2;
      if (l !== r.lod) { r.lod = l; zmiana = true; }
    }
    this.stan.widoczne = wid; if (zmiana) { this._brudne = false; this._listy(); }
    const kan = this.nadawca.krok(t); let film = '', czasFilmu = 0;
    for (let i = 0; i < kan.length; i++) { const f = SPOTY[kan[i].spot].film; if (f && kan[i].czas < FILMY[f].czas) { film = f; czasFilmu = kan[i].czas; } }
    if (this.filmy) {
      if (film && ekran) { this.filmy.graj(film, czasFilmu); this.telebim.ustawFilm(this.filmy.tekstura(film)); this.stan.film = true; } else if (this.stan.film) { this.filmy.stop(); this.stan.film = false; }
    }
    this.telebim.stan(kan, t); if (ekran) this.telebim.rysuj(C.renderer, t);
  }
  _listy() {
    const P = this.partie, g0 = this.grupa.position, lp = this.stan.poziomy; for (const k in P) P[k].n = 0; lp[0] = lp[1] = lp[2] = 0;
    const wpisz = (p, r) => { const i = p.n++; if (i >= MIEJSC) throw new Error('propaganda: za dużo nośników w partii'); p.os.setXYZW(i, r.x - g0.x, r.y - g0.y, r.z - g0.z, r.kurs); if (p.ok) { const q = r.rodzaj === 'projektor' ? this.zakresy[r.hologram] : null, k = this.telebim.komorki[r.kanal]; if (q) p.ok.setXYZW(i, q[0], q[1], HOLOGRAMY[r.hologram].przodem ? 1 : 0, 0); else p.ok.setXYZW(i, k.x, 1 - k.y, k.z, -k.w); } };
    for (const r of this.nosniki) { lp[r.lod]++; if (r.rodzaj === 'wieza') { wpisz(P[`Wieza-${r.lod}`], r); wpisz(P.Ekran, r); wpisz(P[`Godlo-${this.nadawca.kanaly[r.kanal].frakcja}`], r); } else { wpisz(P[`Projektor-${r.lod}`], r); if (r.hologram) for (const k of ['Snop', `Glebia-${r.hologram}`, `Hologram-${r.hologram}`, `Obrecz-${r.hologram}`]) wpisz(P[k], r); } }
    for (const k in P) { const p = P[k]; p.siatka.geometry.instanceCount = p.n; p.siatka.visible = p.n > 0; p.os.needsUpdate = true; if (p.ok) p.ok.needsUpdate = true; }
  }
  dispose() { this.ciagi?.dispose(); this.core.fx?.removeStep?.(this.krokFx); this.grupa.removeFromParent(); this.telebim?.dispose(); this.filmy?.dispose(); this.blacha?.dispose(); this.biura?.dispose(); for (const p of Object.values(this.partie)) { p.siatka.geometry.dispose(); p.siatka.material.dispose(); } }
}
