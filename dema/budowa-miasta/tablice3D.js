// Budowa miasta — ZESTAW MODELI NA TABLICACH TEKSTUR (2026-12-08). Zestaw obrazu strefy (`ZESTAWY_STREF` katalogu, np. Terra
// Nova: 13 skorup i 13 modeli „z bliska”) rysuje się JEDNYM materiałem na poziom (`materialCcg(…, { tablice })` w `ccg.js`):
// tekstury modeli tego samego rodzaju (ten sam format, rozmiar i liczba poziomów) idą do tablicy warstw
// (`CompressedArrayTexture`, warstwa k = model k), numer warstwy jest w rekordzie instancji (`iBmC.z`), skala emisji —
// w tablicy uniformów. Pomiar 2026-12-08 (strona budowy, karta w tle): materiał na model kosztował ~95 ms rozgrzewki
// (graf, pipeline sceny i cienia) — 26 modeli Terra Novy +2,5 s startu; jeden materiał na poziom — ~+0,4 s.
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { teksturaZKtx2 } from '../budynki-miasta/ktx2bc.js';
import { katalogModelu } from '../budynki-miasta/lz.js';

const RODZAJE = Object.freeze([['albedo', true], ['emisja', true], ['orm', false]]);
let _bajty = 0;

/** Pamięć tablic warstw na karcie [MB] (wszystkie wczytane zestawy). */
export function pamiecTablic() { return +(_bajty / 1048576).toFixed(1); }

/** Tablica warstw z tekstur KTX2 jednego rodzaju: dane poziomów kolejnych warstw jedna za drugą (układ `_copyCompressedBufferToTexture`). */
function tablica(tekstury, srgb, nazwa) {
  const t0 = tekstury[0], n = tekstury.length;
  for (const t of tekstury) {
    if (t.format !== t0.format || t.image.width !== t0.image.width || t.image.height !== t0.image.height || t.mipmaps.length !== t0.mipmaps.length) {
      throw new Error(`${nazwa}: tekstury zestawu różnią się formatem, rozmiarem albo liczbą poziomów (${t.name} wobec ${t0.name})`);
    }
  }
  let bajty = 0;
  const mipmapy = t0.mipmaps.map((m, i) => {
    const b = m.data.byteLength, data = new Uint8Array(b * n);
    tekstury.forEach((t, k) => data.set(t.mipmaps[i].data, k * b));
    bajty += data.byteLength;
    return { data, width: m.width, height: m.height };
  });
  const a = new THREE.CompressedArrayTexture(mipmapy, t0.image.width, t0.image.height, n, t0.format);
  a.mipmaps = mipmapy;
  a.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  a.wrapS = a.wrapT = THREE.ClampToEdgeWrapping;
  a.minFilter = mipmapy.length > 1 ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  a.magFilter = THREE.LinearFilter;
  a.generateMipmaps = false;
  a.flipY = false;
  a.anisotropy = 8;
  a.name = nazwa;
  a.needsUpdate = true;
  a.userData.bajtyGpu = bajty;
  _bajty += bajty;
  // po wysłaniu na kartę dane poziomów nie są potrzebne (jak `teksturaZKtx2`); tablicy zwolnionej nie da się wgrać ponownie
  a.onUpdate = () => { for (const m of mipmapy) m.data = null; a.onUpdate = null; };
  return a;
}

/**
 * Wczytuje zestaw modeli (raport JSON, GLB, trzy KTX2 na model) i składa tekstury w tablice warstw. Model, który się nie
 * wczyta, wypada (uwaga) — warstwy idą w kolejności wczytanych. Zwraca { modele: [{ nazwa, raport, gltf, warstwa }],
 * tekstury: { albedo, emisja, orm }, skale: [emisjaSkala warstwy], mb } albo null (żaden model).
 */
export async function wczytajZestawTablic(nazwy, nazwaZestawu, { uwaga = () => {}, postep = () => {} } = {}) {
  const loader = new GLTFLoader();
  const wyniki = await Promise.all(nazwy.map(async (nazwa) => {
    try {
      const kat = katalogModelu(nazwa);
      const odp = await fetch(`${kat}/${nazwa}.json`);
      if (!odp.ok) throw new Error(`brak raportu ${kat}/${nazwa}.json (HTTP ${odp.status})`);
      const raport = await odp.json();
      const [gltf, ...tk] = await Promise.all([loader.loadAsync(`${kat}/${nazwa}.glb`), ...RODZAJE.map(async ([r]) => {
        const wpis = raport.tekstury?.[r];
        if (!wpis?.plik) throw new Error(`brak wpisu tekstury ${r} w raporcie`);
        const o = await fetch(`${kat}/${wpis.plik}`);
        if (!o.ok) throw new Error(`tekstura ${wpis.plik}: HTTP ${o.status}`);
        const t = await teksturaZKtx2(await o.arrayBuffer(), { zwolnijPoWyslaniu: false });
        t.name = wpis.plik;
        return t;
      })]);
      postep(nazwa);
      return { nazwa, raport, gltf, tk };
    } catch (e) { uwaga(`model ${nazwa} (${nazwaZestawu}): ${e?.message || e}`); return null; }
  }));
  const ok = wyniki.filter(Boolean);
  if (!ok.length) return null;
  const tekstury = {};
  let b0 = _bajty;
  RODZAJE.forEach(([r, srgb], i) => { tekstury[r] = tablica(ok.map((w) => w.tk[i]), srgb, `${nazwaZestawu}: ${r}`); });
  return {
    modele: ok.map((w, k) => ({ nazwa: w.nazwa, raport: w.raport, gltf: w.gltf, warstwa: k })),
    tekstury, skale: ok.map((w) => w.raport.emisjaSkala), mb: +((_bajty - b0) / 1048576).toFixed(1)
  };
}
