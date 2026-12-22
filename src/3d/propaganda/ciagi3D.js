// CIĄGI EKRANÓW — obraz (partie instancji na nośnikach z assets/propaganda/ciagi.glb). Rozstawienie dostaje gotowe z układu
// (src/game/propaganda/ukladCiagow.js: `ustaw(sOka)` + `listy`), treść z danych src/data/propagandaCiagi.js. Wszystkie ekrany to jeden graf
// materiału i dwie tekstury wspólne z hasłami; w klatce zmieniają się tylko uniformy, listy instancji co sektor (1892 m).
//   const c = new Ciagi3D({ core, U, blacha, biura, frakcja: 'terra_nova', srodek: { x, y }, orbita, uklad });
//   await c.wczytaj('/assets/propaganda/'); c.dodajDo(grupa); w kroku: c.krok(t, kamera);  c.reakcja({ typ: 'alarm', s }) | null
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadTexture } from '../canvas2d.js';
import { FRAKCJE_PROPAGANDY } from '../../data/propaganda.js';
import { RODZAJE_CIAGU, RZEDY_TASMY, TRESCI_CIAGOW } from '../../data/propagandaCiagi.js';
import { barwa } from './uklady.js';
import { materialNosnika } from './materialy.js';
import { FLOTA, HASEL_MAX, TRESCI_MAX, lunaCiagu, materialCiagu, uniformyCiagow } from './materialyCiagow.js';
import { TASMA, zlozTasmy } from './tasma.js';

const REKORD = 8, mod1 = (x) => x - Math.floor(x), TRESCI = Object.entries(TRESCI_CIAGOW);
/** Hasła elewacji: rzędy, z których pałace biorą hasło na zmianę. */
const RZEDY_HASEL = ['niebo', 'dom', 'flota', 'podroz'], PALACE = new Set(['Helios', 'Forum', 'Selene']);
const PREDKOSC_ALARMU = 5200;

/** Geometria z pliku: UV (glTF, v w dół) → atrybut `lico` (metry, 0…1, wysokość) dla szkła albo (łuna, metry, 0) dla ramy. */
function zLicem(g, wys) { const uv = g.attributes.uv, n = uv.count, d = new Float32Array(n * 3); for (let i = 0; i < n; i++) { d[i * 3] = uv.getX(i); d[i * 3 + 1] = uv.getY(i); d[i * 3 + 2] = wys; } g.setAttribute('lico', new THREE.BufferAttribute(d, 3)); g.deleteAttribute('uv'); return g; }

export class Ciagi3D {
  constructor({ core, U, blacha, biura, frakcja = 'terra_nova', srodek, orbita, uklad }) {
    Object.assign(this, { core, U, blacha, biura, frakcja, srodek, orbita: orbita, uklad }); this.C = uniformyCiagow(); this.partie = {}; this.siatki = []; this.sOka = null; this.okret = '';
    this.reakcjaStan = null; this.przejscie = null; this.stan = { moduly: 0, trojkaty: 0, przebudowy: 0, sektor: NaN };
    TRESCI.forEach(([, t], i) => { if (i >= TRESCI_MAX) throw new Error('propaganda: za dużo treści ciągów'); });
  }
  async wczytaj(baza) {
    const obraz = (n, srgb = true) => new Promise((ok, zle) => { const t = loadTexture(baza + n, () => { Object.assign(t, { name: `propaganda ${n}`, colorSpace: srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: Math.min(8, this.core.getMaxAnisotropy?.() || 8) }); t.needsUpdate = true; ok(t); }, zle); });
    const [glb, pano, flota] = await Promise.all([new GLTFLoader().loadAsync(`${baza}ciagi.glb`), obraz('panorama-chmury.webp'), obraz('flota-szyk.webp')]); this.pano = pano; this.flota = flota;
    const q = this.zlozone = zlozTasmy(this.frakcja), t = this.tasma = new THREE.DataTexture(q.dane, q.W, q.H, THREE.RGBAFormat);
    Object.assign(t, { name: 'propaganda taśmy haseł', wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: Math.min(8, this.core.getMaxAnisotropy?.() || 8), needsUpdate: true });
    const { U, C } = this, p = { tasma: t, pano, flota, C, U }, mL = this.mL = materialCiagu(p), mE = this.mE = materialCiagu({ ...p, elewacja: true }), mR = this.mR = materialNosnika({ blacha: this.blacha, biura: this.biura, U, obrazCiagu: lunaCiagu({ tasma: t, pano, C }) });
    const geo = (n) => { const o = glb.scene.getObjectByName(n); if (!o?.geometry) throw new Error(`propaganda: brak modelu ${n}`); o.material?.dispose?.(); return o.geometry; };
    for (const [rodzaj, d] of Object.entries(RODZAJE_CIAGU)) {
      const el = PALACE.has(rodzaj); this._partia(`Lico-${rodzaj}`, zLicem(geo(`Lico-${rodzaj}`), d.wys), el ? mE : mL, el ? 2 : 0);
      for (let l = 0; l <= d.lod.length; l++) this._partia(`Rama-${rodzaj}-${l}`, zLicem(geo(`Rama-${rodzaj}-${l}`), 0), mR, 0);
    }
    this.ustawFrakcje(this.frakcja, false); return this;
  }
  _partia(nazwa, zrodlo, mat, kolejnosc) {
    const g = new THREE.InstancedBufferGeometry(); g.setIndex(zrodlo.index); for (const [k, a] of Object.entries(zrodlo.attributes)) g.setAttribute(k, a); g.instanceCount = 0;
    const s = new THREE.Mesh(g, mat); s.name = `Propaganda:Ciąg:${nazwa}`; s.frustumCulled = false; s.renderOrder = kolejnosc; s.visible = false; this.siatki.push(s); const p = this.partie[nazwa] = { siatka: s, n: 0, ile: 0, dane: null }; this._miejsce(p, 16); return p;
  }
  _miejsce(p, ile) { if (ile <= p.ile) return; const g = p.siatka.geometry, n = Math.max(ile, p.ile * 2); p.dane = new Float32Array(n * REKORD); const b = p.bufor = new THREE.InstancedInterleavedBuffer(p.dane, REKORD, 1); g.setAttribute('osadzenie', new THREE.InterleavedBufferAttribute(b, 4, 0)); g.setAttribute('tresc', new THREE.InterleavedBufferAttribute(b, 4, 4)); p.ile = n; }
  dodajDo(rodzic) { const g = this.grupa = new THREE.Group(); g.name = 'Propaganda:Ciągi'; g.add(...this.siatki); rodzic.add(g); return g; }

  /** Barwy i hasła frakcji; `okret` — nazwa do powitania. */
  ustawFrakcje(id, zloz = true) {
    this.frakcja = id; const b = FRAKCJE_PROPAGANDY[id].barwy, C = this.C; for (const [u, k] of [['noc', 'noc'], ['glebia', 'glebia'], ['papier', 'papier'], ['papierCien', 'papierCien'], ['tusz', 'tusz'], ['kosc', 'kosc'], ['akcent', 'akcent'], ['czerwien', 'alarm']]) C[u].value.set(...barwa(b[k]));
    if (zloz) { zlozTasmy(id, { okret: this.okret, na: this.zlozone }); this.tasma.needsUpdate = true; }
    const h = C.w.hasla; let n = 0; const wys = 336 * .43 * TASMA.wersalik / TASMA.rzad;                       // najwyższy wersalik na elewacji [m]
    for (let k = 0; k < 4; k++) for (const r of RZEDY_HASEL) { const q = this.zlozone.hasla[r][k]; if (!q || n >= HASEL_MAX) continue; const dl = q.pol * 2 * TASMA.W, uM = Math.max(1 / (wys * TASMA.W / TASMA.wersalik), dl / TASMA.W / 1220); h[n++].set(q.x, q.pol, uM, RZEDY_TASMY.indexOf(r)); }
    this.hasel = n;
  }
  ustawOkret(nazwa) { if (nazwa === this.okret) return; this.okret = nazwa; zlozTasmy(this.frakcja, { okret: nazwa, tylko: ['powitanie'], na: this.zlozone }); this.tasma.needsUpdate = true; }
  /** { typ: 'alarm', s? — miejsce na ringu [m], domyślnie oko } | { typ: 'zwyciestwo' | 'powitanie', okret? } | null */
  reakcja(r, t) { if (r?.okret) this.ustawOkret(r.okret); const alarm = this.reakcjaStan?.typ === 'alarm'; if (alarm && r?.typ !== 'alarm') this.gasniecie = t; this.reakcjaStan = r ? { ...r, t0: t, s: r.s ?? this.sOka ?? 0 } : alarm ? { ...this.reakcjaStan, koniec: t } : null; if (!alarm && r?.typ !== 'alarm') this.przejscie = t; }

  /** Miejsce oka wzdłuż ringu [m], ciągłe przez szew. */
  _miejsceOka(e) { const o = this.orbita, a = Math.atan2(e[13] - this.srodek.y, e[12] - this.srodek.x); let s = (o.kat - a) * o.r; const ref = this.sOka ?? 0; s += o.obwod * Math.round((ref - s) / o.obwod); return s; }
  krok(t, cam) {
    const e = cam.matrixWorld.elements, o = this.orbita, s = this.sOka = this._miejsceOka(e), C = this.C, w = C.w, u = this.uklad; if (u.ustaw(s)) this._listy();
    const dal = Math.abs(Math.hypot(e[12] - this.srodek.x, e[13] - this.srodek.y) - o.r); this.grupa.visible = dal < 240000 && Math.abs(e[14]) < 200000; if (!this.grupa.visible) return;
    const G = this.grupa.position; C.oko.value.set(e[12] - G.x, e[13] - G.y, e[14] - G.z);
    const s0 = u.s0, R = this.reakcjaStan, zw = R && R.typ !== 'alarm' ? R.typ : null, wyg = this.przejscie === null || this.przejscie === undefined ? 1 : Math.min(1, Math.abs(t - this.przejscie - .45) / .45);
    if (this.przejscie === null || this.przejscie === undefined || t - this.przejscie >= .45) this.rzadReakcji = zw;
    TRESCI.forEach(([, c], i) => {
      const H = c === TRESCI_CIAGOW.niebo ? 330 : 148, T = H * (c.pas[1] - c.pas[0]) || 148, uM = TASMA.rzad / TASMA.W / T, rzad = RZEDY_TASMY.indexOf(this.rzadReakcji && c.tryb === 'bieg' ? this.rzadReakcji : c.tasma);
      w.bieg[i].set(mod1(-s0 * uM + t * c.tempo * uM), mod1(s0 * uM + t * c.tempo * uM), uM, 0); w.pas[i].set(rzad, c.pas[0], c.pas[1], c.tryb === 'bieg' ? 0 : c.tryb === 'haslo' ? 1 : 2);
      const Lp = 587 * 8.6; w.tlo[i].set(c.tlo === 'panorama' ? 1 : 0, c.glebia, mod1((c.tryb === 'haslo' ? 0 : -s0) / Lp + t * .00045), mod1(s0 / Lp + t * .00045));
      const sk = c.tryb === 'haslo' ? .62 : c.tryb === 'bieg' ? .52 : .8, L = FLOTA.dl * sk; w.ruch[i].set(mod1((s0 - t * c.flota) / L), c.flota ? 1 : 0, sk, c.tryb === 'widok' ? .56 : c.tryb === 'haslo' ? .72 : .5);
    });
    const co = 14, k = Math.floor(t / co), f = t - k * co; C.zmianaHasla.value.set(k % this.hasel, this.hasel, Math.min(1, f / .9, (co - f) / .9), wyg);
    if (R?.typ === 'alarm') { const L = 148 / .62, uM = TASMA.rzad / TASMA.W / (148 * .62), g = R.koniec === undefined ? 1 : Math.max(0, 1 - (t - R.koniec) / 1.6); C.alarm.value.set(R.s - s0, (t - R.t0) * PREDKOSC_ALARMU, RZEDY_TASMY.indexOf('alarm'), g); C.biegAlarmu.value.set(uM, mod1(-s0 * uM + t * 90 * uM), mod1(s0 * uM + t * 90 * uM), L); if (!g) this.reakcjaStan = null; } else C.alarm.value.set(0, -1, 0, 0);
  }
  _listy() {
    const u = this.uklad, g = this.grupa; g.position.set(this.srodek.x + u.x0, this.srodek.y + u.y0, 0); g.updateMatrixWorld(true); for (const k in this.partie) this.partie[k].n = 0; this.stan.moduly = this.stan.trojkaty = 0;
    for (const [rodzaj, d] of Object.entries(RODZAJE_CIAGU)) {
      const L = u.listy[rodzaj]; this.stan.moduly += L.n; const lico = this.partie[`Lico-${rodzaj}`]; this._miejsce(lico, L.n); lico.dane.set(L.dane.subarray(0, L.n * REKORD)); lico.n = L.n;
      for (let l = 0; l <= d.lod.length; l++) { const p = this.partie[`Rama-${rodzaj}-${l}`], od = l ? d.lod[l - 1] : -1, po = d.lod[l] ?? 1e9; this._miejsce(p, L.n); for (let i = 0; i < L.n; i++) if (L.od[i] > od && L.od[i] <= po) { const a = i * REKORD, b = p.n++ * REKORD; for (let j = 0; j < REKORD; j++) p.dane[b + j] = L.dane[a + j]; } }
    }
    for (const k in this.partie) { const p = this.partie[k], s = p.siatka; s.geometry.instanceCount = p.n; s.visible = p.n > 0; p.bufor.needsUpdate = true; this.stan.trojkaty += s.geometry.index.count / 3 * p.n; }
    this.stan.przebudowy++; this.stan.sektor = u.sektor;
  }
  dispose() { this.grupa?.removeFromParent(); for (const s of this.siatki) s.geometry.dispose(); for (const m of [this.mL, this.mE, this.mR, this.tasma, this.pano, this.flota]) m?.dispose(); }
}
