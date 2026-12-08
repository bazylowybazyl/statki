// Czytnik KTX2 z kompresją blokową GPU (BC1 / BC4 / BC5 / BC7) dla tekstur budowli z generatora (umowa `ccg-2`, katalog
// `lz/`). Moduł czysty: bez DOM, `window` i renderera — działa na stronie, w workerze i w `node --test`.
//
// Zamiast `KTX2Loader` z three: ten wymaga `detectSupport(renderer)`, stawia pulę workerów pod Basis i nie umie pominąć
// poziomu przed rozpakowaniem. Pliki tu są surowymi formatami blokowymi (bez transkodowania), więc wystarczy ta sama
// droga co `createRawTexture` w `KTX2Loader.js`: kontener (`ktx-parse`), poziomy spakowane zstd (`zstddec`), tekstura
// `CompressedTexture` z gotowym łańcuchem mipmap.
//
// Umowa plików: KTX 2.0, `supercompressionScheme` = zstd (każdy poziom osobno) albo brak, `vkFormat` z `FORMATY_BC`,
// pełny łańcuch mipmap w pliku, pierwszy wiersz danych = góra obrazu (jak JPG z `flipY = false`; tekstura
// skompresowana nie odwraca się przy wgrywaniu).
import * as THREE from 'three/webgpu';
import { read, KHR_SUPERCOMPRESSION_NONE, KHR_SUPERCOMPRESSION_ZSTD } from 'three/addons/libs/ktx-parse.module.js';
import { ZSTDDecoder } from 'three/addons/libs/zstddec.module.js';

/**
 * Przyjmowane formaty: vkFormat → { nazwa (jak pole `format` w JSON-ie modelu), format three, przestrzeń barw,
 * bajty na blok 4 × 4 }. Formaty liniowe dostają `NoColorSpace` (dane, nie barwa — jak ORM z JPG).
 */
export const FORMATY_BC = Object.freeze({
  131: Object.freeze({ nazwa: 'bc1', format: THREE.RGB_S3TC_DXT1_Format, przestrzen: THREE.NoColorSpace, bajtyBloku: 8 }),      // VK_FORMAT_BC1_RGB_UNORM_BLOCK
  132: Object.freeze({ nazwa: 'bc1-srgb', format: THREE.RGB_S3TC_DXT1_Format, przestrzen: THREE.SRGBColorSpace, bajtyBloku: 8 }), // VK_FORMAT_BC1_RGB_SRGB_BLOCK
  139: Object.freeze({ nazwa: 'bc4', format: THREE.RED_RGTC1_Format, przestrzen: THREE.NoColorSpace, bajtyBloku: 8 }),           // VK_FORMAT_BC4_UNORM_BLOCK
  141: Object.freeze({ nazwa: 'bc5', format: THREE.RED_GREEN_RGTC2_Format, przestrzen: THREE.NoColorSpace, bajtyBloku: 16 }),    // VK_FORMAT_BC5_UNORM_BLOCK
  145: Object.freeze({ nazwa: 'bc7', format: THREE.RGBA_BPTC_Format, przestrzen: THREE.NoColorSpace, bajtyBloku: 16 }),          // VK_FORMAT_BC7_UNORM_BLOCK
  146: Object.freeze({ nazwa: 'bc7-srgb', format: THREE.RGBA_BPTC_Format, przestrzen: THREE.SRGBColorSpace, bajtyBloku: 16 })    // VK_FORMAT_BC7_SRGB_BLOCK
});

/** Bajty poziomu w formacie blokowym 4 × 4. */
export const bajtyPoziomuBc = (w, h, bajtyBloku) => Math.ceil(w / 4) * Math.ceil(h / 4) * bajtyBloku;

let _zstd = null;                 // Promise<ZSTDDecoder> — jeden dekoder na moduł, inicjowany raz
function dekoderZstd() {
  if (!_zstd) {
    _zstd = (async () => {
      const d = new ZSTDDecoder();
      await d.init();
      return d;
    })();
    _zstd.catch(() => { _zstd = null; });   // nieudany start — następne wołanie spróbuje od nowa
  }
  return _zstd;
}

/**
 * Najwięcej poziomów do pominięcia: zostaje co najmniej jeden poziom, a poziom bazowy nadal dzieli się na całe bloki
 * 4 × 4 (WebGPU nie przyjmie tekstury blokowej o bazie np. 2 × 2), o ile dzielił się w pliku.
 */
export function maksPominiecia(w, h, poziomy) {
  let k = 0;
  while (k + 1 < poziomy) {
    const w2 = w >> (k + 1), h2 = h >> (k + 1);
    if (w2 < 4 || h2 < 4 || w2 % 4 !== 0 || h2 % 4 !== 0) break;
    k++;
  }
  return k;
}

/**
 * KTX2 (BC1 / BC4 / BC5 / BC7, zstd albo bez superkompresji) → `THREE.CompressedTexture`.
 * `pominPoziomy` — ile NAJWYŻSZYCH poziomów pominąć bez rozpakowywania (0 = pełna rozdzielczość, 1 = połowa wymiaru,
 * ćwierć pamięci); ograniczone przez `maksPominiecia`. Błąd (po polsku) — wołający dokleja nazwę pliku.
 */
export async function teksturaZKtx2(bufor, { pominPoziomy = 0, zwolnijPoWyslaniu = true } = {}) {
  const bajty = bufor instanceof Uint8Array ? bufor : new Uint8Array(bufor);
  let k;
  try {
    k = read(bajty);
  } catch (e) {
    throw new Error(`to nie jest poprawny plik KTX2 (${e?.message || e})`);
  }
  const opis = FORMATY_BC[k.vkFormat];
  if (!opis) throw new Error(`nieobsługiwany vkFormat ${k.vkFormat} (są: ${Object.entries(FORMATY_BC).map(([v, o]) => `${v} ${o.nazwa}`).join(', ')})`);
  if (k.pixelDepth > 0 || k.layerCount > 1 || k.faceCount > 1) throw new Error('tekstura 3D, tablica albo sześcian — obsługiwane tylko zwykłe 2D');
  const sk = k.supercompressionScheme;
  if (sk !== KHR_SUPERCOMPRESSION_NONE && sk !== KHR_SUPERCOMPRESSION_ZSTD) throw new Error(`nieobsługiwana superkompresja ${sk} (są: 0 brak, 2 zstd)`);
  const n = k.levels.length;
  if (!n) throw new Error('plik bez poziomów');
  const W = k.pixelWidth, H = k.pixelHeight;
  if (!(W > 0 && H > 0)) throw new Error(`zły wymiar ${W} × ${H}`);

  const pom = Math.max(0, Math.min(Math.floor(Number(pominPoziomy) || 0), maksPominiecia(W, H, n)));
  const zstd = sk === KHR_SUPERCOMPRESSION_ZSTD ? await dekoderZstd() : null;
  const mipmapy = [];
  for (let i = pom; i < n; i++) {
    const w = Math.max(1, W >> i), h = Math.max(1, H >> i);
    const oczek = bajtyPoziomuBc(w, h, opis.bajtyBloku);
    const poziom = k.levels[i];
    if (poziom.uncompressedByteLength && poziom.uncompressedByteLength !== oczek) {
      throw new Error(`poziom ${i} (${w} × ${h}): w nagłówku ${poziom.uncompressedByteLength} B, oczekiwane ${oczek} B`);
    }
    let dane;
    if (zstd) {
      try {
        dane = zstd.decode(poziom.levelData, oczek);
      } catch (e) {
        throw new Error(`poziom ${i}: błąd rozpakowania zstd (${e?.message || e})`);
      }
    } else {
      dane = poziom.levelData;
    }
    if (!dane || dane.byteLength !== oczek) {
      throw new Error(`poziom ${i} (${w} × ${h}): ${dane ? dane.byteLength : 0} B danych, oczekiwane ${oczek} B`);
    }
    mipmapy.push({ data: dane, width: w, height: h });
  }

  const t = new THREE.CompressedTexture(mipmapy, mipmapy[0].width, mipmapy[0].height, opis.format);
  t.mipmaps = mipmapy;
  t.colorSpace = opis.przestrzen;
  t.minFilter = mipmapy.length > 1 ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  t.flipY = false;
  t.needsUpdate = true;
  let bajtyGpu = 0;
  for (const m of mipmapy) bajtyGpu += m.data.byteLength;
  t.userData.ktx2 = { format: opis.nazwa, vkFormat: k.vkFormat, pominiete: pom, poziomyPliku: n, rozmiarPliku: [W, H], bajtyGpu, zwolnione: false };
  // Po wysłaniu na kartę dane poziomów nie są już potrzebne (three woła `onUpdate` raz, po wgraniu — `Textures.js`):
  // bez zwolnienia zostają w pamięci JS w tej samej ilości co na karcie. Wymiary poziomów zostają (liczba poziomów
  // tekstury). Tekstury zwolnionej nie da się wgrać ponownie (`needsUpdate` po wgraniu) — trzeba ją wczytać od nowa.
  if (zwolnijPoWyslaniu) {
    t.onUpdate = () => {
      for (const m of mipmapy) m.data = null;
      t.userData.ktx2.zwolnione = true;
      t.onUpdate = null;
    };
  }
  return t;
}

/** Bajty tekstury skompresowanej na GPU: suma poziomów. */
export function bajtyTeksturySkompresowanej(t) {
  if (Number.isFinite(t.userData?.ktx2?.bajtyGpu)) return t.userData.ktx2.bajtyGpu;   // dane mogą być już zwolnione
  let b = 0;
  for (const m of t.mipmaps || []) b += m.data?.byteLength || 0;
  return b;
}
