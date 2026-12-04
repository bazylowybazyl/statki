// Generator statków 3D — adapter modelu GLB (okręt zbudowany w Blenderze) do toru okrętów generatora.
//
// Wczytuje plik loaderem three (GLTFLoader) i oddaje `OkretDane` z kontraktu (`gen/kontrakt.js`): części po
// (warstwa, materiał) z `pos` / `nor` / `idx` / `dane`, `bounds`, `spec`, `semantyka` (pusta albo z grafem belek
// z `szkielet.json` leżącego obok pliku). Strona puszcza wynik dalej jak okręt z generatora: wypiek AO → siatki →
// warstwy, rozbiór, panel, hak. Część czysta (układ, nazwy, podział krawędzi, scalanie) jest w `modelGlbDane.js`.
//
// Z three ten plik bierze tylko loader: geometria wychodzi z niego jako tablice, a materiały pliku służą wyłącznie
// do odczytu nazwy i własności (barwa, metaliczność, emisja) — rysują materiały dema, nie materiały glTF.
//
// Adres strony: ?glb=<adres pliku> (np. ?glb=/.tmp/blender/pancernik-tn/eksport/pancernik-tn.glb), do tego:
//   ?glbPodzial=<j.>        próg podziału długich krawędzi dla wszystkich warstw (0 — bez podziału; domyślnie per warstwa)
//   ?glbUklad=0             bez układu wzoru płyty (`dane2`) na materiałach pancerza — materiał rzutuje wzór sam
//   ?glbDwustronne=0        ściany materiałów dwustronnych pliku zostają jednostronne (bez kopii tyłem i odwracania brył)
//   ?glbLampy=0             lampy warstwy `emisja` stojące na pancerzu zostają w `emisja` (domyślnie przechodzą do warstwy płyty)
//   ?glbFaza=<j.>           szerokość pochyłej ściany uznawanej za fazę (przetarta krawędź); 0 — bez faz
//   ?glbNaklejki=0          bez naklejek (domyślnie maska alfy tekstury → prostokąty ciemnej farby na płycie)
//   ?glbBez=<a,b>           pomiń obiekty, których nazwa zawiera któryś z napisów
//   ?glbSzkielet=<adres>|0  graf belek do semantyki (domyślnie `szkielet.json` obok pliku, gdy jest)
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { zbudujDaneModelu, warstwaZNazwy, czyNaklejka } from './modelGlbDane.js';

/** Nazwa obiektu eksportu dla siatki: najbliższy przodek (albo sama siatka) z nazwą „<warstwa>__…”. */
function nazwaObiektu(o) {
  // Węzeł glTF (obiekt Blendera) ma oryginalną nazwę w userData.name (GLTFLoader czyści `name`: kropki znikają).
  // Siatka o kilku materiałach to grupa-węzeł z dziećmi nazwanymi po DANYCH siatki („burta.001_1”) — obiektem jest grupa.
  for (let w = o; w; w = w.parent) {
    const n = w.userData?.name;
    if (typeof n === 'string' && warstwaZNazwy(n).warstwa) return n;
  }
  let pierwsza = '';
  for (let w = o; w; w = w.parent) {
    const n = (typeof w.userData?.name === 'string' && w.userData.name) || w.name || '';
    if (!n) continue;
    if (!pierwsza) pierwsza = n;
    if (warstwaZNazwy(n).warstwa) return n;
  }
  return pierwsza;
}

/** Atrybut three → Float32Array(n · rozmiar) (bez kopii, gdy to zwykły bufor float32 bez przeplotu). */
function tablicaAtrybutu(attr, rozmiar) {
  if (!attr) return null;
  const n = attr.count;
  if (!attr.isInterleavedBufferAttribute && attr.array instanceof Float32Array && attr.itemSize === rozmiar && !attr.normalized) {
    return attr.array.length === n * rozmiar ? attr.array : attr.array.subarray(0, n * rozmiar);
  }
  const out = new Float32Array(n * rozmiar);
  for (let i = 0; i < n; i++) {
    out[i * rozmiar] = attr.getX(i);
    if (rozmiar > 1) out[i * rozmiar + 1] = attr.getY(i);
    if (rozmiar > 2) out[i * rozmiar + 2] = attr.getZ(i);
  }
  return out;
}

/** Własności materiału glTF (obiekt three) potrzebne do doboru klucza `MATERIALY`. */
function opisMaterialu(m) {
  if (!m) return { nazwa: '' };
  const moc = Number.isFinite(m.emissiveIntensity) ? m.emissiveIntensity : 1;
  return {
    nazwa: m.name || '',
    barwa: m.color ? [m.color.r, m.color.g, m.color.b] : undefined,
    metal: Number.isFinite(m.metalness) ? m.metalness : undefined,
    szorstkosc: Number.isFinite(m.roughness) ? m.roughness : undefined,
    emisja: m.emissive ? [m.emissive.r * moc, m.emissive.g * moc, m.emissive.b * moc] : undefined,
    alfa: m.transparent === true || m.alphaTest > 0,
    dwustronny: m.side === 2,                       // THREE.DoubleSide — glTF `doubleSided`
    tekstura: !!m.map,
  };
}

/**
 * Scena three z GLTFLoadera → prymitywy dla części czystej (układ glTF + macierz świata węzła) i naklejki
 * (prostokąty z teksturą z alfą: narożniki, uv i obraz tekstury).
 * @returns {{ prymitywy: object[], naklejki: object[] }}
 */
export function prymitywyZeSceny(scena) {
  scena.updateMatrixWorld(true);
  const prymitywy = [], naklejki = [];
  scena.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    const g = o.geometry;
    const pos = tablicaAtrybutu(g.getAttribute('position'), 3);
    if (!pos) return;
    const nor = tablicaAtrybutu(g.getAttribute('normal'), 3);
    let idx = null;
    if (g.index) {
      const a = g.index.array;
      idx = a instanceof Uint32Array ? a : Uint32Array.from(a);
    }
    const material = Array.isArray(o.material) ? o.material[0] : o.material;
    const obiekt = nazwaObiektu(o);
    if (czyNaklejka(obiekt)) {
      const uv = tablicaAtrybutu(g.getAttribute('uv'), 2);
      naklejki.push({ obiekt, pos, uv, idx, macierz: o.matrixWorld.elements.slice(), obraz: material?.map?.image || null, tekstura: material?.map?.name || material?.name || '' });
    }
    // COLOR_0.r = ton panelu · 0,5 + 0,5 (umowa eksportu) → ton −1…1
    let ton = null;
    const kol = g.getAttribute('color');
    if (kol) {
      ton = new Float32Array(kol.count);
      for (let i = 0; i < kol.count; i++) ton[i] = kol.getX(i) * 2 - 1;
    }
    prymitywy.push({ obiekt, material: opisMaterialu(material), pos, nor, idx, ton, macierz: o.matrixWorld.elements.slice() });
  });
  return { prymitywy, naklejki };
}

/** ArrayBuffer pliku GLB → scena three (obietnica). Działa też w Node, gdy plik nie ma tekstur. */
export function parsujGlb(arrayBuffer) {
  return new Promise((ok, zle) => {
    new GLTFLoader().parse(arrayBuffer, '', (gltf) => ok(gltf.scene), (e) => zle(e instanceof Error ? e : new Error(String(e?.message || e))));
  });
}

/** Maska alfy obrazu tekstury (ImageBitmap / obraz) → { szer, wys, alfa: Uint8Array } (wiersz 0 = góra) albo null. */
function maskaAlfy(obraz, pamiec) {
  if (!obraz || !(obraz.width > 0) || typeof OffscreenCanvas !== 'function') return null;
  if (pamiec.has(obraz)) return pamiec.get(obraz);
  let maska = null;
  try {
    const k = new OffscreenCanvas(obraz.width, obraz.height);
    const c = k.getContext('2d', { willReadFrequently: true });
    c.drawImage(obraz, 0, 0);
    const d = c.getImageData(0, 0, obraz.width, obraz.height).data;
    const alfa = new Uint8Array(obraz.width * obraz.height);
    for (let i = 0; i < alfa.length; i++) alfa[i] = d[i * 4 + 3];
    maska = { szer: obraz.width, wys: obraz.height, alfa };
  } catch { maska = null; }
  pamiec.set(obraz, maska);
  return maska;
}

function zwolnijScene(scena) {
  const tekstury = new Set();
  scena.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry?.dispose?.();
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!m) continue;
      for (const k of ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) if (m[k]) tekstury.add(m[k]);
      m.dispose?.();
    }
  });
  for (const t of tekstury) { try { t.image?.close?.(); } catch { /* nie bitmapa */ } t.dispose?.(); }
}

/**
 * Wczytuje model GLB i oddaje `OkretDane` (+ `raport` adaptera).
 * @param {string} adres  adres pliku (względny do strony albo bezwzględny na serwerze)
 * @param {object} [o]
 * @param {number} [o.podzial]      próg podziału krawędzi dla wszystkich warstw (brak — domyślne per warstwa)
 * @param {boolean} [o.uklad]       układ wzoru „płyta z rowkami w geometrii” na materiałach pancerza (domyślnie tak)
 * @param {number | boolean} [o.fazy]   szerokość fazy [j.] (domyślnie FAZA_SZER_MAX; 0 / false — bez faz)
 * @param {boolean} [o.dwustronne]  ściany materiałów dwustronnych pliku jako geometria dwustronna (domyślnie tak)
 * @param {boolean} [o.lampy]       lampy warstwy `emisja` stojące na pancerzu / detalu przechodzą do tej warstwy (domyślnie tak)
 * @param {boolean} [o.naklejki]    naklejki jako geometria (domyślnie tak)
 * @param {string[]} [o.bez]        pomiń obiekty z tymi napisami w nazwie
 * @param {string | false} [o.szkielet]   adres `szkielet.json`; false — nie szukaj; brak — `szkielet.json` obok pliku
 * @param {number} [o.skala]        skala modelu (domyślnie 1): eksport w innej skali niż kadłub w grze (niszczyciel
 *                                  piratów: 0,5287 — `uklad` w `scripts/statki-glb-gry.mjs`); skaluje scenę przed
 *                                  odczytem (części, naklejki) i węzły grafu belek — progi adaptera działają w j. okrętu
 * @param {(tekst: string) => void} [o.postep]
 */
export async function wczytajModelGlb(adres, o = {}) {
  const czas = () => (typeof performance !== 'undefined' ? performance.now() : 0);
  const t0 = czas();
  const url = new URL(adres, typeof location !== 'undefined' ? location.href : undefined);
  o.postep?.('pobieranie modelu…');
  const odp = await fetch(url);
  if (!odp.ok) throw new Error(`model GLB: ${url.pathname} — odpowiedź ${odp.status}`);
  const typ = odp.headers.get('content-type') || '';
  if (/text\/html/i.test(typ)) throw new Error(`model GLB: ${url.pathname} — serwer oddał stronę HTML zamiast pliku (zły adres?)`);
  const bufor = await odp.arrayBuffer();
  const t1 = czas();
  o.postep?.('odczyt modelu…');
  const scena = await parsujGlb(bufor);
  const t2 = czas();

  // graf belek obok pliku (cicho: brak pliku to nie błąd; serwer dev oddaje wtedy stronę HTML z kodem 200)
  let szkielet = null, szkieletAdres = null;
  if (o.szkielet !== false) {
    try {
      const su = new URL(typeof o.szkielet === 'string' && o.szkielet ? o.szkielet : 'szkielet.json', url);
      const r = await fetch(su);
      if (r.ok && /json/i.test(r.headers.get('content-type') || '')) { szkielet = await r.json(); szkieletAdres = su.pathname; }
    } catch { szkielet = null; }
  }

  o.postep?.('składanie części modelu…');
  const skala = Number(o.skala) > 0 ? Number(o.skala) : 1;
  if (skala !== 1) {
    // macierze świata węzłów (`prymitywyZeSceny`) niosą skalę; normalne liczy macierz dopełnień i normalizacja
    scena.scale.multiplyScalar(skala);
    if (szkielet && Array.isArray(szkielet.wezly)) {
      szkielet = { ...szkielet, wezly: szkielet.wezly.map((w) => (Array.isArray(w) ? w.map((v) => v * skala) : w)) };
    }
  }
  const { prymitywy, naklejki } = prymitywyZeSceny(scena);
  const bez = Array.isArray(o.bez) ? o.bez.filter(Boolean) : [];
  const klucz = decodeURIComponent(url.pathname.split('/').pop() || 'model').replace(/\.glb$/i, '');
  const opcje = {
    klucz: `glb:${klucz}`,
    podzial: Number.isFinite(o.podzial) ? o.podzial : undefined,
    uklad: o.uklad !== false,
    fazy: o.fazy === undefined ? true : o.fazy,
    dwustronne: o.dwustronne !== false,
    lampy: o.lampy !== false,
    pomin: bez.length ? (nazwa) => bez.some((b) => nazwa.includes(b)) : undefined,
    szkielet,
  };
  if (o.naklejki !== false && naklejki.length) {
    // maska alfy tekstury → prostokąty ciemnej farby położone na wierzchu płyt (robi to część czysta)
    const pamiec = new Map();
    opcje.naklejki = naklejki.filter((n) => !bez.some((b) => n.obiekt.includes(b))).map((n) => ({ ...n, maska: maskaAlfy(n.obraz, pamiec) }));
  }
  const dane = zbudujDaneModelu(prymitywy, opcje);
  zwolnijScene(scena);
  const t3 = czas();
  dane.raport.zrodlo = url.pathname;
  dane.raport.bajty = bufor.byteLength;
  dane.raport.szkieletZ = szkieletAdres;
  if (skala !== 1) dane.raport.skala = skala;
  dane.raport.czasyMs = { pobranie: Math.round(t1 - t0), loader: Math.round(t2 - t1), skladanie: Math.round(t3 - t2) };
  return dane;
}

/**
 * „Generator” dla strony dema: obiekt o kształcie modułu wariantu ({ zbudujOkret, normalizujSpec, SPEC }), którego
 * `zbudujOkret` wczytuje model. Strona traktuje go jak każdy inny wariant.
 * @param {string} adres
 * @param {URLSearchParams} params  parametry adresu strony (glbPodzial, glbUklad, glbNaklejki, glbBez, glbSzkielet)
 * @param {(tekst: string) => void} [postep]
 * @param {{ skala?: number }} [dodatki]  nastawy spoza adresu (tryb pary: skala modelu z katalogu okrętów)
 */
export function generatorZGlb(adres, params, postep, dodatki = {}) {
  const liczba = (nazwa) => { const v = params?.get(nazwa); if (v === null || v === undefined || v === '') return undefined; const n = Number(v); return Number.isFinite(n) ? n : undefined; };
  const plik = String(adres).split(/[\\/]/).pop().replace(/\?.*$/, '').replace(/\.glb$/i, '');
  const szk = params?.get('glbSzkielet');
  const opcje = {
    podzial: liczba('glbPodzial'),
    uklad: params?.get('glbUklad') !== '0',
    fazy: liczba('glbFaza'),
    dwustronne: params?.get('glbDwustronne') !== '0',
    lampy: params?.get('glbLampy') !== '0',
    naklejki: params?.get('glbNaklejki') !== '0',
    bez: (params?.get('glbBez') || '').split(',').map((s) => s.trim()).filter(Boolean),
    szkielet: szk === '0' ? false : szk || undefined,
    skala: dodatki && Number(dodatki.skala) > 0 ? Number(dodatki.skala) : undefined,
    postep,
  };
  return {
    nazwa: `glb ${plik}`,
    modul: {
      SPEC: {},
      normalizujSpec: (s) => s,                       // specyfikację liczy adapter z pudła modelu (`dane.spec`)
      zbudujOkret: () => wczytajModelGlb(adres, opcje),
    },
  };
}
