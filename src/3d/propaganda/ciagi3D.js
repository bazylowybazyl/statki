// CIĄGI EKRANÓW — obraz (partie instancji na nośnikach z assets/propaganda/ciagi.glb). Rozstawienie dostaje gotowe z układu
// (src/game/propaganda/ukladCiagow.js: `ustaw(sOka)` + `listy`), treść z danych src/data/propagandaCiagi.js. Wszystkie ekrany to jeden graf
// materiału i dwie tekstury wspólne z hasłami; w klatce zmieniają się tylko uniformy, listy instancji co sektor (1892 m).
//   const c = new Ciagi3D({ core, U, blacha, biura, frakcja: 'terra_nova', srodek: { x, y }, orbita, uklad });
//   `dach: () => bool` — czy strop tunelu jest w kadrze (nośniki z `dach` w danych znikają razem z nim)
//   `toru` — EkranyToru (ekranyToru.js) na tym samym materiale; `ukryte: () => bool` — oko w tunelu toru, ekranów miasta nie widać; `okret` — nazwa do powitania
//   `czola` — EkranyCzol (ekranyCzol.js): Brama i Klif toru, ten sam graf z własną taśmą; `kolej` — EkranyKolei (ekranyKolei.js): tablice stacji i zjazdów szybkiej kolei
//   await c.wczytaj('/assets/propaganda/'); c.dodajDo(grupa); w kroku: c.krok(t, kamera);  c.reakcja({ typ: 'alarm', s }) | null
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadTexture, zwolnijPoWyslaniu } from '../canvas2d.js';
import { FRAKCJE_PROPAGANDY } from '../../data/propaganda.js';
import { CIAGI, RODZAJE_CIAGU, RZEDY_TASMY, TRESCI_CIAGOW } from '../../data/propagandaCiagi.js';
import { barwa } from './uklady.js';
import { materialNosnika } from './materialy.js';
import { FLOTA, TRESCI_MAX, lunaCiagu, materialCiagu, obrazyCiagow, uniformyCiagow } from './materialyCiagow.js';
import { TASMA, zlozTasmy } from './tasma.js';

const REKORD = 8, mod1 = (x) => x - Math.floor(x), TRESCI = Object.entries(TRESCI_CIAGOW), RZAD_TRESCI = TRESCI.map(([, c]) => RZEDY_TASMY.indexOf(c.tasma)), RZAD_ALARMU = RZEDY_TASMY.indexOf('alarm'), TRYBY = Object.freeze({ bieg: 0, cisza: 1, widok: 2 });
/** Nośniki, których szkło kładzie się na okna budynku. */
const RODZAJ_PALACU = ['Helios', 'Forum', 'Selene'], PALACE = new Set(RODZAJ_PALACU);
const PREDKOSC_ALARMU = 5200;
let nrBufora = 0;

/** Geometria z pliku: UV (glTF, v w dół) → atrybut `lico` (metry, 0…1, wysokość) dla szkła albo (łuna, metry, 0) dla ramy. */
function zLicem(g, wys) { const uv = g.attributes.uv, n = uv.count, d = new Float32Array(n * 3); for (let i = 0; i < n; i++) { d[i * 3] = uv.getX(i); d[i * 3 + 1] = uv.getY(i); d[i * 3 + 2] = wys; } g.setAttribute('lico', new THREE.BufferAttribute(d, 3)); g.deleteAttribute('uv'); return g; }

/** Obraz ciągu: sRGB, zawijany w poziomie, z mipmapami. */
export const wczytajObraz = (core, baza, n) => new Promise((ok, zle) => { const t = loadTexture(baza + n, () => { Object.assign(t, { name: `propaganda ${n}`, colorSpace: THREE.SRGBColorSpace, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: Math.min(8, core.getMaxAnisotropy?.() || 8) }); t.needsUpdate = true; ok(zwolnijPoWyslaniu(t)); }, zle); });

export class Ciagi3D {
  constructor({ core, U, blacha, biura, frakcja = 'terra_nova', srodek, orbita, uklad, dach = null, toru = null, czola = null, kolej = null, ukryte = null, okret = '' }) {
    Object.assign(this, { core, U, blacha, biura, frakcja, srodek, orbita: orbita, uklad, dach, toru, czola, kolej, ukryte }); this.jestDach = true; this.C = uniformyCiagow(); this.partie = {}; this.siatki = []; this.sOka = null; this.okret = okret;
    this.reakcjaStan = null; this.przejscie = null; this.stan = { moduly: 0, trojkaty: 0, przebudowy: 0, sektor: NaN };
    if (TRESCI.length > TRESCI_MAX) throw new Error('propaganda: za dużo treści ciągów');
    // wysokość ekranu dla każdej treści: z pierwszego ciągu, który ją pokazuje (taśma skaluje się do wysokości)
    this.wysTresci = TRESCI.map(([id]) => { const c = CIAGI.find((q) => q.tresc === id || q.przyBramie === id || q.przyKolei === id || q.przerwa === id || q.tresc.includes?.(id)); return RODZAJE_CIAGU[c?.rodzaj === 'Palac' ? RODZAJ_PALACU[c.tresc.indexOf(id)] : c?.rodzaj]?.wys || 148; });
  }
  async wczytaj(baza) {
    const obraz = (n) => wczytajObraz(this.core, baza, n);
    const f0 = FRAKCJE_PROPAGANDY[this.frakcja], [glb, pano, flota] = await Promise.all([new GLTFLoader().loadAsync(`${baza}ciagi.glb`), obraz(f0.panorama), obraz(f0.szyk)]); this.pliki = new Map([[f0.panorama, pano], [f0.szyk, flota]]); this.baza = baza;
    const q = this.zlozone = zlozTasmy(this.frakcja, { okret: this.okret }), t = this.tasma = new THREE.DataTexture(q.dane, q.W, q.H, THREE.RGBAFormat);
    Object.assign(t, { name: 'propaganda taśmy haseł', wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: Math.min(8, this.core.getMaxAnisotropy?.() || 8), needsUpdate: true });
    const { U, C } = this, ob = this.obrazy = obrazyCiagow({ tasma: t, pano, flota }), p = { obrazy: ob, C, U }, mL = this.mL = materialCiagu(p), mE = this.mE = materialCiagu({ ...p, elewacja: true }), mR = this.mR = materialNosnika({ blacha: this.blacha, biura: this.biura, U, obrazCiagu: lunaCiagu({ obrazy: ob, C }) });
    const geo = (n) => { const o = glb.scene.getObjectByName(n); if (!o?.geometry) throw new Error(`propaganda: brak modelu ${n}`); o.material?.dispose?.(); return o.geometry; };
    for (const [rodzaj, d] of Object.entries(RODZAJE_CIAGU)) {
      const el = PALACE.has(rodzaj); this._partia(`Lico-${rodzaj}`, zLicem(geo(`Lico-${rodzaj}`), d.wys), el ? mE : mL, el ? 2 : 0);
      for (let l = 0; l <= d.lod.length; l++) this._partia(`Rama-${rodzaj}-${l}`, zLicem(geo(`Rama-${rodzaj}-${l}`), 0), mR, 0);
    }
    this.toru?.zbuduj(mL).ustawHasla(q.hasla); this.czola?.zbuduj({ obrazy: ob, C, U, frakcja: this.frakcja, core: this.core }); this.kolej?.zbuduj({ U, frakcja: this.frakcja, core: this.core });
    this.ustawFrakcje(this.frakcja, false); return this;
  }
  _partia(nazwa, zrodlo, mat, kolejnosc) {
    const g = new THREE.InstancedBufferGeometry(); g.setIndex(zrodlo.index); for (const [k, a] of Object.entries(zrodlo.attributes)) g.setAttribute(k, a); g.instanceCount = 0;
    const s = new THREE.Mesh(g, mat); s.name = `Propaganda:Ciąg:${nazwa}`; s.frustumCulled = false; s.renderOrder = kolejnosc; s.visible = false; this.siatki.push(s); const p = this.partie[nazwa] = { siatka: s, n: 0, ile: 0, dane: null, dach: !!RODZAJE_CIAGU[nazwa.split('-')[1]].dach }; this._miejsce(p, 16); return p;
  }
  /** Miejsce na `ile` instancji, z zapasem. AGENT: three r183 poznaje podmieniony atrybut po `attribute.id` (RenderObject.needsGeometryUpdate),
   *  a InterleavedBufferAttribute numeru nie ma — bez własnego `id` rysunek zostaje przy starym, za krótkim buforze, karta odrzuca CAŁĄ klatkę
   *  i obraz zastyga bez błędu w konsoli. `geometry.dispose()` nie pomaga: three zapamiętuje wtedy stare atrybuty od nowa. */
  _miejsce(p, ile) {
    if (ile <= p.ile) return; const g = p.siatka.geometry, n = Math.ceil(ile * 1.35) + 24;
    p.dane = new Float32Array(n * REKORD); const b = p.bufor = new THREE.InstancedInterleavedBuffer(p.dane, REKORD, 1); for (const [k, od] of [['osadzenie', 0], ['tresc', 4]]) { const a = new THREE.InterleavedBufferAttribute(b, 4, od); a.id = `propaganda-${++nrBufora}`; g.setAttribute(k, a); } p.ile = n;
  }
  _widac(p) { p.siatka.visible = p.n > 0 && (this.jestDach || !p.dach); }
  dodajDo(rodzic) { const g = this.grupa = new THREE.Group(); g.name = 'Propaganda:Ciągi'; g.userData.rozmycieZeSwiatem = true;   // ekrany na pałacach są przezroczyste, a smużą się z ringiem (reguła rozmycie-ruchu)
    g.add(...this.siatki); rodzic.add(g); this.toru?.dodajDo(rodzic); this.czola?.dodajDo(rodzic); this.kolej?.dodajDo(rodzic); return g; }

  /** Barwy i hasła frakcji; `okret` — nazwa do powitania. */
  ustawFrakcje(id, zloz = true) {
    this.frakcja = id; const b = FRAKCJE_PROPAGANDY[id].barwy, C = this.C; for (const [u, k] of [['noc', 'noc'], ['glebia', 'glebia'], ['papier', 'papier'], ['papierCien', 'papierCien'], ['tusz', 'tusz'], ['kosc', 'kosc'], ['akcent', 'akcent'], ['czerwien', 'alarm'], ['pole', 'poleAlarmu']]) C[u].value.set(...barwa(b[k]));
    if (zloz) { zlozTasmy(id, { okret: this.okret, na: this.zlozone }); this.tasma.needsUpdate = true; this.toru?.ustawHasla(this.zlozone.hasla); this.czola?.ustawFrakcje(id); this.kolej?.ustawFrakcje(id); }
    if (this.pliki) for (const [w, k] of [['pano', 'panorama'], ['flota', 'szyk']]) this._obraz(FRAKCJE_PROPAGANDY[id][k]).then((t) => { if (this.frakcja === id && this.obrazy) this.obrazy[w].value = t; });
  }
  /** Krajobraz albo szyk frakcji; wczytany raz, zostaje do końca. */
  async _obraz(n) { let t = this.pliki.get(n); if (!t) { t = await wczytajObraz(this.core, this.baza, n); this.pliki.set(n, t); } return t; }
  get pano() { return this.obrazy.pano.value; }
  ustawOkret(nazwa) { if (nazwa === this.okret) return; this.okret = nazwa; zlozTasmy(this.frakcja, { okret: nazwa, tylko: ['powitanie'], na: this.zlozone }); this.tasma.needsUpdate = true; this.toru?.ustawHasla(this.zlozone.hasla); }
  /** { typ: 'alarm', s? — miejsce na ringu [m], domyślnie oko } | { typ: 'zwyciestwo' | 'powitanie', okret? } | null */
  reakcja(r, t) { if (r?.okret) this.ustawOkret(r.okret); const byla = !!this.reakcjaStan, alarm = this.reakcjaStan?.typ === 'alarm'; this.reakcjaStan = r ? { ...r, t0: t, s: r.s ?? this.sOka ?? 0 } : alarm ? { ...this.reakcjaStan, koniec: t } : null; if (!alarm && r?.typ !== 'alarm' && (r || byla)) this.przejscie = t; }

  /** Miejsce oka wzdłuż ringu [m], ciągłe przez szew. */
  _miejsceOka(e) { const o = this.orbita, a = Math.atan2(e[13] - this.srodek.y, e[12] - this.srodek.x); let s = (o.kat - a) * o.r; const ref = this.sOka ?? 0; s += o.obwod * Math.round((ref - s) / o.obwod); return s; }
  krok(t, cam) {
    const e = cam.matrixWorld.elements, o = this.orbita, s = this.sOka = this._miejsceOka(e), C = this.C, w = C.w, u = this.uklad, schowane = !!this.ukryte?.(); if (!schowane && u.ustaw(s)) this._listy();
    const dal = Math.abs(Math.hypot(e[12] - this.srodek.x, e[13] - this.srodek.y) - o.r); this.grupa.visible = !schowane && dal < 240000 && Math.abs(e[14]) < 200000; if (!this.grupa.visible && !this.toru?.widac && !this.czola?.widac) return;
    const strop = this.dach ? !!this.dach() : true; if (strop !== this.jestDach) { this.jestDach = strop; for (const k in this.partie) this._widac(this.partie[k]); }
    const G = this.grupa.position; C.oko.value.set(e[12] - G.x, e[13] - G.y, e[14] - G.z);
    const s0 = schowane ? this.toru.uklad.s0 : u.s0, R = this.reakcjaStan, zw = R && R.typ !== 'alarm' ? R.typ : null, wyg = this.przejscie === null || this.przejscie === undefined ? 1 : Math.min(1, Math.abs(t - this.przejscie - .45) / .45);
    if (this.przejscie === null || this.przejscie === undefined || t - this.przejscie >= .45) this.rzadReakcji = zw;
    const R3 = this.rzadReakcji ? RZEDY_TASMY.indexOf(this.rzadReakcji) : -1;
    for (let i = 0; i < TRESCI.length; i++) {
      const c = TRESCI[i][1];
      const H = this.wysTresci[i], T = H * (c.pas[1] - c.pas[0]) || 148, uM = TASMA.rzad / TASMA.W / T, rzad = R3 >= 0 && c.tryb === 'bieg' ? R3 : RZAD_TRESCI[i];
      w.bieg[i].set(mod1(-s0 * uM + t * c.tempo * uM), mod1(s0 * uM + t * c.tempo * uM), uM, c.moc ?? 1); w.pas[i].set(rzad, c.pas[0], c.pas[1], TRYBY[c.tryb]);
      const Lp = H * 8.6; w.tlo[i].set(c.tlo === 'panorama' ? 1 : 0, c.glebia, mod1(-s0 / Lp + t * .00045), mod1(s0 / Lp + t * .00045));
      const sk = c.tryb === 'widok' ? .8 : .36, L = FLOTA.dl * sk; w.ruch[i].set(mod1((s0 - t * c.flota) / L), c.flota ? 1 : 0, sk, c.tryb === 'widok' ? .56 : .74);
    }
    this.toru?.fazy(C, R?.typ === 'alarm' ? 'alarm' : this.rzadReakcji ?? null); C.krycie.value = wyg; this.czola?.krok(t, R?.typ === 'alarm' ? R : null, this.rzadReakcji ?? null, wyg);
    if (R?.typ === 'alarm') { const L = 148 / .62, uM = TASMA.rzad / TASMA.W / (148 * .62), g = R.koniec === undefined ? 1 : Math.max(0, 1 - (t - R.koniec) / 1.6); C.alarm.value.set(R.s - s0, (t - R.t0) * PREDKOSC_ALARMU, RZAD_ALARMU, g); C.biegAlarmu.value.set(uM, mod1(-s0 * uM + t * 90 * uM), mod1(s0 * uM + t * 90 * uM), L); if (!g) this.reakcjaStan = null; } else C.alarm.value.set(0, -1, 0, 0);
  }
  _listy() {
    const u = this.uklad, g = this.grupa; g.position.set(this.srodek.x + u.x0, this.srodek.y + u.y0, 0); g.updateMatrixWorld(true); for (const k in this.partie) this.partie[k].n = 0; this.stan.moduly = this.stan.trojkaty = 0;
    for (const [rodzaj, d] of Object.entries(RODZAJE_CIAGU)) {
      const L = u.listy[rodzaj]; this.stan.moduly += L.n; const lico = this.partie[`Lico-${rodzaj}`]; this._miejsce(lico, L.n); lico.dane.set(L.dane.subarray(0, L.n * REKORD)); lico.n = L.n;
      for (let l = 0; l <= d.lod.length; l++) { const p = this.partie[`Rama-${rodzaj}-${l}`], od = l ? d.lod[l - 1] : -1, po = d.lod[l] ?? d.rama ?? 1e9; this._miejsce(p, L.n); for (let i = 0; i < L.n; i++) if (L.od[i] > od && L.od[i] <= po) { const a = i * REKORD, b = p.n++ * REKORD; for (let j = 0; j < REKORD; j++) p.dane[b + j] = L.dane[a + j]; } }
    }
    for (const k in this.partie) { const p = this.partie[k], s = p.siatka; s.geometry.instanceCount = p.n; this._widac(p); p.bufor.needsUpdate = true; this.stan.trojkaty += s.geometry.index.count / 3 * p.n; }
    this.stan.przebudowy++; this.stan.sektor = u.sektor;
  }
  dispose() { this.grupa?.removeFromParent(); this.toru?.dispose(); this.czola?.dispose(); this.kolej?.dispose(); for (const s of this.siatki) s.geometry.dispose(); for (const m of [this.mL, this.mE, this.mR, this.tasma, ...(this.pliki?.values() || [])]) m?.dispose(); }
}
