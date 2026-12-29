// OBRAZ 3D STRONY PROPOZYCJI — jeden renderer WebGPU na całą stronę: raz rysuje okręt w zbrojowni, raz mapę układu. Post jak w grze: bloom gry,
// ACES gry, sRGB. Rusza dopiero przy pierwszym ekranie, który go potrzebuje, więc pozostałe propozycje nie płacą za niego nic.
import * as THREE from 'three/webgpu';
import '../../src/3d/three/zgodnosc.js';
import { dot, float, fract, max, nodeObject, pass, screenCoordinate, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { BloomGry, hdrBezpieczny } from '/src/3d/tsl/postGry.js';
import { acesGry, linearDoSrgb } from '/src/3d/tsl/kolorGry.js';
import { BLOOM_DEFAULTS } from '/src/3d/bloomConfig.js';

class Obraz3D {
  async start() {
    const r = this.r = new THREE.WebGPURenderer({ antialias: false, alpha: false, reversedDepthBuffer: true });   // odwrócona głębia: mapa ma w jednym kadrze 900 km i 5 mln km
    r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    await r.init();
    if (r.backend.isWebGPUBackend !== true) throw new Error('Ta przeglądarka nie ma WebGPU');
    r.backend.device.addEventListener('uncapturederror', (e) => console.error(`WebGPU: ${e.error?.message || e.error}`));
    this.kanwa = r.domElement; this.kanwa.className = 'obraz3d'; this.kanwa.style.display = '';   // three wpisuje „block” na stałe, a o widoczności decyduje klasa planszy
    this.W = this.H = 0; this.dpr = 0;
    this.pusta = new THREE.Scene(); this.przejscie = pass(this.pusta, new THREE.PerspectiveCamera(), { samples: 4 });
    const kolor = hdrBezpieczny(this.przejscie.getTextureNode('output')), blask = nodeObject(new BloomGry(kolor, BLOOM_DEFAULTS.strength, BLOOM_DEFAULTS.radius, BLOOM_DEFAULTS.threshold));
    this.moc = uniform(1);                                                // siła poświaty bieżącej sceny
    const ziarno = fract(float(52.9829189).mul(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715)))));
    this.post = new THREE.RenderPipeline(r); this.post.outputColorTransform = false;
    this.post.outputNode = vec4(linearDoSrgb(acesGry(max(kolor.rgb.add(blask.rgb.mul(this.moc)), vec3(0)))).add(ziarno.sub(0.5).div(255)), 1);
    return this;
  }
  /** Kanwa w miejscu `gdzie` (element pod interfejsem), rozmiar w px planszy; `sk` — skala planszy w kolumnie. */
  postaw(gdzie, W, H, sk = 1) {
    if (this.kanwa.parentNode !== gdzie) gdzie.append(this.kanwa);
    const dpr = Math.min(2, Math.max(.5, (devicePixelRatio || 1) * sk)); if (W === this.W && H === this.H && dpr === this.dpr) return;
    this.W = W; this.H = H; this.dpr = dpr; this.r.setPixelRatio(dpr); this.r.setSize(W, H, false); this.kanwa.style.width = `${W}px`; this.kanwa.style.height = `${H}px`;
  }
  rysuj(scena, kamera, moc = 1) { this.moc.value = moc; this.przejscie.scene = scena; this.przejscie.camera = kamera; this.post.render(); }
  zdejmij() { this.kanwa.remove(); }
  /** Mały obraz sceny na przezroczystym tle (ikony broni) → kanwa 2D. `w` musi być wielokrotnością 32: wtedy wiersze odczytu nie mają dopełnienia. */
  async miniatura(scena, kamera, w, h) {
    const cel = new THREE.RenderTarget(w, h, { samples: 4, type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace }), r = this.r, byl = r.getRenderTarget(), bylKolor = r.getClearColor(new THREE.Color()), bylAlfa = r.getClearAlpha();
    r.setRenderTarget(cel); r.setClearColor(0, 0); r.render(scena, kamera); r.setRenderTarget(byl); r.setClearColor(bylKolor, bylAlfa);
    const d = await r.readRenderTargetPixelsAsync(cel, 0, 0, w, h), wiersz = w * 4, c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'), I = g.createImageData(w, h), f = THREE.DataUtils.fromHalfFloat, aces = (x) => Math.min(1, Math.max(0, x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14))), srgb = (x) => (x <= .0031308 ? x * 12.92 : 1.055 * x ** .41666 - .055);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const s = y * wiersz + x * 4, o = (y * w + x) * 4, a = Math.min(1, Math.max(0, f(d[s + 3]))); for (let k = 0; k < 3; k++) I.data[o + k] = 255 * srgb(aces(a > .004 ? f(d[s + k]) / a : 0)); I.data[o + 3] = 255 * a; }
    g.putImageData(I, 0, 0); cel.dispose(); return c;
  }
}
let _obraz = null;
/** Renderer strony (raz). Odrzuca, gdy przeglądarka nie ma WebGPU. */
export const obraz3D = () => (_obraz ??= new Obraz3D().start());
export { THREE };
