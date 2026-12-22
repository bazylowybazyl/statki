// TELEBIM — wspólny atlas obrazu wszystkich kanałów propagandy. Raz na ~33 ms (tylko gdy jakiś ekran jest w kadrze) jeden
// rysunek kładzie plansze do tekstury z mipmapami; ekrany w mieście czytają z niej swój kanał. Liczby i porównanie z filmem
// wprost i z atlasem klatek: docs/nowa-gra/PROPAGANDA-odtwarzanie-2026-12-22.md.
import * as THREE from 'three/webgpu';
import { texture, uniform, uniformArray, vec2 } from 'three/tsl';
import { compileAsyncNaCelu } from '../rozgrzewka.js';
import { renderCzyszczac } from '../czyszczenieWPassie.js';
import { atlasKroju } from './kroj.js';
import { LICZB, MAX_WARSTW, ulozSpot } from './uklady.js';
import { materialTelebimu } from './telebimTSL.js';
import { znakiPropagandy } from '../../data/propaganda.js';

const POLA = [['miejsce', 0], ['wzor', 4], ['czas', 8], ['barwa', 12], ['rodzaj', 16]];
/** Podział atlasu: 2 × 2 kanały po 2048 × 1152 z odstępem na mipmapy. */
export const ATLAS = Object.freeze({ W: 4096, H: 2304, kol: 2, wier: 2, odstep: 16 });

export class Telebim {
  /** kanalow ≤ 4; film — tekstura wideo (VideoTexture od strony) albo null; anizotropia z Core3D. */
  constructor({ kanalow = 4, film = null, anizotropia = 8 } = {}) {
    this.n = kanalow;
    const { W, H, kol, wier, odstep } = ATLAS, rt = this.cel = new THREE.RenderTarget(W, H, { depthBuffer: false, stencilBuffer: false, type: THREE.UnsignedByteType, format: THREE.RGBAFormat });
    Object.assign(rt.texture, { name: 'propaganda telebim', colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: anizotropia });
    const kr = this.kroj = atlasKroju(znakiPropagandy()), sdf = new THREE.DataTexture(kr.dane, kr.W, kr.H, THREE.RedFormat);
    Object.assign(sdf, { name: 'propaganda krój', minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, needsUpdate: true }); this.sdf = sdf;
    const pusty = this.pusty = new THREE.DataTexture(new Uint8Array([6, 16, 29, 255]), 1, 1); Object.assign(pusty, { colorSpace: THREE.SRGBColorSpace, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true });
    // komórki w 0…1 atlasu: róg lewy dolny (y w górę) i rozmiar; `okna` — to samo dla materiału ekranu (v w dół)
    this.komorki = Array.from({ length: 4 }, (_, i) => { const x = i % kol, y = (i / kol) | 0, w = W / kol, h = H / wier; return new THREE.Vector4((x * w + odstep) / W, 1 - ((y + 1) * h - odstep) / H, (w - 2 * odstep) / W, (h - 2 * odstep) / H); });
    this.czasy = Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 0));
    this.wezly = { film: texture(film || pusty, vec2(0)), pano: texture(pusty, vec2(0)), sdf: texture(sdf, vec2(0)), czasy: uniformArray(this.czasy, 'vec4').setName('prCzasy'), komorki: uniformArray(this.komorki, 'vec4').setName('prKomorki') };
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.bufor = new THREE.InstancedInterleavedBuffer(new Float32Array(LICZB * MAX_WARSTW * 4), LICZB, 1);
    for (const [nazwa, od] of POLA) g.setAttribute(nazwa, new THREE.InterleavedBufferAttribute(this.bufor, 4, od));
    g.instanceCount = 0; this.g = g;
    const mat = this.material = materialTelebimu({ ...this.wezly, pikselY: uniform(1 / (H / wier - 2 * odstep)) });
    this.siatka = new THREE.Mesh(g, mat); this.siatka.name = 'Propaganda:Telebim'; this.siatka.frustumCulled = false;
    this.scena = new THREE.Scene(); this.scena.add(this.siatka); this.kamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.wersje = new Array(4).fill(-1); this.listy = new Array(4).fill(null); this.ostatni = -1e9; this.gotowy = false; this.stat = { rysunki: 0, warstwy: 0, zmiany: 0 };
  }
  /** Tekstura filmu od strony (VideoTexture) albo `null`. */
  ustawFilm(t) { this.wezly.film.value = t || this.pusty; }
  /** Panorama do układu „widok” (ta sama tekstura co w ciągach). */
  ustawPanorame(t) { this.wezly.pano.value = t || this.pusty; }
  async rozgrzej(renderer) {
    const poprz = renderer.getRenderTarget(), n = this.g.instanceCount; this.g.instanceCount = 2; let p;
    renderer.setRenderTarget(this.cel);
    try { p = compileAsyncNaCelu(renderer, this.scena, this.kamera); } finally { renderer.setRenderTarget(poprz); this.g.instanceCount = n; }
    await p; this.gotowy = true;
  }
  /** Stan kanałów z Nadawcy → warstwy i zegary. Lista warstw powstaje tylko przy zmianie spotu. */
  stan(kanaly, zegar) {
    let zmiana = false;
    for (let i = 0; i < this.n; i++) {
      const k = kanaly[i]; if (!k) continue;
      if (this.wersje[i] !== k.wersja) { this.wersje[i] = k.wersja; this.listy[i] = ulozSpot(k.spot, i, this.kroj.miejsca, k.okret); zmiana = true; }
      this.czasy[i].set(k.czas, 0, zegar, 1);
    }
    if (!zmiana) return;
    let o = 0; for (const l of this.listy) if (l) { this.bufor.array.set(l.dane, o); o += l.dane.length; }
    this.bufor.needsUpdate = true; this.g.instanceCount = this.stat.warstwy = o / LICZB; this.stat.zmiany++;
  }
  /** Rysunek atlasu, jeśli minął takt (`co` s). Zwraca, czy rysował. */
  rysuj(renderer, zegar, co = 1 / 31) {
    if (!this.gotowy || !this.g.instanceCount || Math.abs(zegar - this.ostatni) < co) return false;
    this.ostatni = zegar; const poprz = renderer.getRenderTarget(); renderer.setRenderTarget(this.cel);
    try { renderCzyszczac(renderer, this.scena, this.kamera, true, false, false); } finally { renderer.setRenderTarget(poprz); }
    this.stat.rysunki++; return true;
  }
  dispose() { this.cel.dispose(); this.sdf.dispose(); this.pusty.dispose(); this.g.dispose(); this.material.dispose(); }
}
