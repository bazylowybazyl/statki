// Budynki miasta — PRÓBA: wieże z kupionego generatora (Cyber City Generator, Blender) w mieście three.js.
// Tryb `?ccg=1` / `?ccg=2` strony miasta i arkusz `?arkusz=ccg`. Moduł odwracalny: bez `ccg` nic z niego nie działa.
//
// Umowa robocza `ccg-1` (katalog `dema/budynki-miasta/ccg/`, tylko do odczytu):
//  - `ccg-wieza-NN.glb` (NN = 01…05, `01p` — prostsza bryła wieży 01, tylko arkusz): sama geometria, jeden węzeł
//    `bryla__korpus`, POSITION, NORMAL, TEXCOORD_0, bez materiału i COLOR_0; glTF +Y w górę, 1 j. = 1 m, początek =
//    środek rzutu na gruncie;
//  - `-albedo.jpg` (sRGB, barwa bez światła), `-emisja.jpg` (sRGB; emisja liniowa = wartość po dekodowaniu ×
//    `emisjaSkala` z JSON — HDR), `-orm.jpg` (liniowo: R = AO, G = szorstkość); 2048 × 2048; UV w konwencji glTF
//    (`flipY = false`); relief elewacji wypieczony promieniami pochylonymi z góry (52°) — tak, jak go widzi kamera gry;
//  - `ccg-wieza-NN.json`: `trojkaty`, `zakres` (układ Blendera), `emisjaSkala`, `tekstury` (`{ plik, bajty }` na
//    rodzaj — plik bierze się z wpisu; bez wpisu — `<nazwa>-<rodzaj>.jpg`), `parametry`.
//
// Materiał „budynek z tekstur” (`materialCcg`): ten sam rekord instancji co klocki miasta (`iBmA` = x, y, cos, sin;
// `iBmB` = ziarno, stan, k, flaga — k i flaga nieużywane: wysokość bez skalowania) i te same uniformy sceny `U`
// (noc, zasilanie). Barwa = albedo × mix(1, AO, `AO_WAGA`), szorstkość z ORM; słońce, cień i otoczenie z mapy — jak
// klocki (`MeshStandardNodeMaterial`); za dnia odbicie nieba (wzór szyb z `material.js`) ważone gładkością
// (1 − szorstkość, próg `GLADKOSC`) i światło nieba na ścianach; emisja × `emisjaSkala` × (noc: 1, dzień:
// `SZKLO_CCG.emisjaDzien`) × zasilanie. Stany 1 / 2 jak w klockach (gaśnięcie części emisji, osmalenie z plam sadzy, gruz:
// ściśnięcie do 10–20% z haszu komórki 14 m, spalona barwa, żar).
// PRÓBA: materiał na model (tekstury to osobne wiązania — graf budowany 5–6 razy). Docelowo jeden materiał:
// tekstury wszystkich wież w `DataArrayTexture` / `CompressedArrayTexture` (warstwa = model, numer warstwy w rekordzie
// instancji) albo w atlasie — jeden graf, jedno wiązanie na rodzaj mapy.
import * as THREE from 'three/webgpu';
import {
  Fn, abs, attribute, cameraWorldMatrix, clamp, cos, dot, float, floor, max, min, mix, normalLocal, normalWorld,
  positionGeometry, positionViewDirection, reflect, select, sin, smoothstep, step, texture, uniform, uv, varying, vec3, vec4,
  int, uniformArray
} from 'three/tsl';
import { wygnijKarta } from './giecieKarty.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { NIEBO, hasz31, szum3, szum3x2 } from './material.js';
import { zapalone } from '../budowa-miasta/zapalanie.tsl.js';
import { KATALOG_CCG, katalogModelu } from './lz.js';
import { teksturaZKtx2, bajtyTeksturySkompresowanej } from './ktx2bc.js';

// Umowa `ccg-2` (tryb `lz`, budowle łączone — `lz.js`): ten sam materiał i te same trzy mapy, katalog `lz/` z prefiksu
// nazwy (`katalogModelu`); tekstury w KTX2 z kompresją blokową (`ktx2bc.js`): albedo BC1 sRGB, emisja BC7 sRGB, ORM BC5
// (R = AO, G = szorstkość), pełny łańcuch mipmap, pierwszy wiersz = góra obrazu. Nazwa pliku każdej mapy — pole
// `tekstury.<rodzaj>.plik` w JSON-ie modelu; urządzenie WebGPU musi mieć `texture-compression-bc`.
/** Katalog plików próby (adres strony). */
export { KATALOG_CCG };
/** Wieże w mieście: odmiana 1…5 → plik. Arkusz dokłada `01p`. */
export const ODMIAN_CCG = 5;
export const plikCcg = (odmiana) => `ccg-wieza-${String(odmiana).padStart(2, '0')}`;
export const MODELE_ARKUSZA_CCG = Object.freeze(['ccg-wieza-01', 'ccg-wieza-01p', 'ccg-wieza-02', 'ccg-wieza-03', 'ccg-wieza-04', 'ccg-wieza-05']);
/** Waga AO w barwie, próg gładkości szkła (szorstkość, od której odbicie nieba gaśnie). */
export const AO_WAGA = 0.7;
export const GLADKOSC = Object.freeze({ od: 0.22, do: 0.45 });
/** Mnożnik emisji za dnia zestawu `jasne` (zestaw `ciemne` ma własną wartość — `ZESTAWY_SZKLA_CCG`). */
export const EMISJA_DZIEN = 0.25;
/**
 * Zestawy szkła i świateł za dnia: `f0` — odbicie nieba na wprost, `maks` — sufit odbicia, `emisjaDzien` — moc świateł
 * za dnia. `ciemne` — DOMYŚLNY (decyzja użytkownika 2026-12-02): ciemne wieże jak w renderach Blendera, widać ekrany
 * i okna. `jasne` — stałe szyb klocków (`NIEBO.f0`, `NIEBO.odbicieMaks`) i `EMISJA_DZIEN`: wygląd sprzed tej decyzji
 * (elewacje szaroniebieskie od odbicia nieba — u budowli generatora gładka jest prawie cała elewacja).
 */
export const ZESTAWY_SZKLA_CCG = Object.freeze({
  ciemne: Object.freeze({ f0: 0.05, maks: 0.25, emisjaDzien: 0.35 }),
  jasne: Object.freeze({ f0: NIEBO.f0, maks: NIEBO.odbicieMaks, emisjaDzien: EMISJA_DZIEN })
});
export const SZKLO_CCG_DOMYSLNE = 'ciemne';
/**
 * Szkło i światła za dnia — jeden zestaw uniformów modułu dla wszystkich materiałów ccg / lz (graf dalej raz na model).
 * Start: zestaw `SZKLO_CCG_DOMYSLNE`; zmiana przez `ustawSzkloCcg` (strona: `?szklo=jasne|ciemne`, `?szkloF0=`,
 * `?szkloMaks=`, `?emisjaDzien=`).
 */
export const SZKLO_CCG = Object.freeze({
  f0: uniform(ZESTAWY_SZKLA_CCG[SZKLO_CCG_DOMYSLNE].f0),
  maks: uniform(ZESTAWY_SZKLA_CCG[SZKLO_CCG_DOMYSLNE].maks),
  emisjaDzien: uniform(ZESTAWY_SZKLA_CCG[SZKLO_CCG_DOMYSLNE].emisjaDzien)
});

/** Ustawia podane wartości (niepodane bez zmian); zwraca bieżące `{ f0, maks, emisjaDzien }`. */
export function ustawSzkloCcg({ f0, maks, emisjaDzien } = {}) {
  if (Number.isFinite(f0)) SZKLO_CCG.f0.value = f0;
  if (Number.isFinite(maks)) SZKLO_CCG.maks.value = maks;
  if (Number.isFinite(emisjaDzien)) SZKLO_CCG.emisjaDzien.value = emisjaDzien;
  return { f0: SZKLO_CCG.f0.value, maks: SZKLO_CCG.maks.value, emisjaDzien: SZKLO_CCG.emisjaDzien.value };
}

const _tekstury = new Map();       // nazwa → { albedo, emisja, orm, poziom }
const _materialy = new Map();      // `${nazwa}|${partia}` → materiał

/** Rodzaje tekstur modelu: [rodzaj, sRGB]. */
const RODZAJE_TEKSTUR = Object.freeze([['albedo', true], ['emisja', true], ['orm', false]]);
/** Pomijanie najwyższych poziomów tekstur KTX2 — dozwolony zakres ustawienia (JPG bez zmian). */
export const POZIOM_TEKSTUR_MAKS = 4;
let _poziomTekstur = 0;

/**
 * Ile najwyższych poziomów mipmap pomijać przy wczytywaniu tekstur KTX2 (0 = pełna rozdzielczość, 1 = połowa wymiaru,
 * ćwierć pamięci…; całkowite 0–`POZIOM_TEKSTUR_MAKS`, inne wartości → 0). Wołać PRZED wczytaniem modeli — model
 * wczytany z innym poziomem wczyta tekstury od nowa. Tekstury JPG bez zmian. Zwraca bieżącą wartość.
 */
export function ustawPoziomTeksturCcg(n) {
  _poziomTekstur = Number.isInteger(n) && n >= 0 && n <= POZIOM_TEKSTUR_MAKS ? n : 0;
  return _poziomTekstur;
}
export const poziomTeksturCcg = () => _poziomTekstur;

let _wsparcieBc = null;            // null — nie sprawdzano (Node, testy); false — urządzenie bez `texture-compression-bc`
/**
 * Czy urządzenie WebGPU ma `texture-compression-bc` (strona: `renderer.hasFeature(…)` po `await renderer.init()`).
 * `false` — wczytanie tekstury KTX2 rzuca czytelny błąd (bez zapasu na JPG).
 */
export function ustawWsparcieBcCcg(jest) { _wsparcieBc = jest === null ? null : !!jest; }

/** Tekstura KTX2 (BC1 / BC5 / BC7, `ktx2bc.js`) z adresu; błąd z nazwą pliku. */
async function wczytajKtx2(adres, plik, pominPoziomy) {
  if (_wsparcieBc === false) {
    throw new Error(`tekstura ${plik}: urządzenie WebGPU nie ma cechy „texture-compression-bc” — tekstur KTX2 (BC1 / BC5 / BC7) nie da się wgrać`);
  }
  const odp = await fetch(adres);
  if (!odp.ok) throw new Error(`tekstura ${plik}: HTTP ${odp.status}`);
  try {
    return await teksturaZKtx2(await odp.arrayBuffer(), { pominPoziomy });
  } catch (e) {
    throw new Error(`tekstura ${plik}: ${e?.message || e}`);
  }
}

/**
 * Wczytuje model próby: { raport, gltf, tekstury }. Plik każdej tekstury z `raport.tekstury[rodzaj].plik` (bez wpisu —
 * dawna konwencja `<nazwa>-<rodzaj>.jpg`): `.ktx2` → czytnik `ktx2bc.js` (pomijanie poziomów `ustawPoziomTeksturCcg`),
 * inaczej `TextureLoader`. Próbnik ten sam dla obu: flipY = false, albedo i emisja sRGB, ORM liniowo, brzeg — clamp.
 */
export async function wczytajCcg(nazwa) {
  const katalog = katalogModelu(nazwa);
  const baza = `${katalog}/${nazwa}`;
  const odp = await fetch(`${baza}.json`);
  if (!odp.ok) throw new Error(`brak raportu ${baza}.json (HTTP ${odp.status})`);
  const raport = await odp.json();
  const gltf = await new GLTFLoader().loadAsync(`${baza}.glb`);
  const poziom = _poziomTekstur;
  if (_tekstury.get(nazwa)?.poziom !== poziom) {
    const tl = new THREE.TextureLoader();
    const jedna = async (rodzaj, srgb) => {
      const plik = raport.tekstury?.[rodzaj]?.plik || `${nazwa}-${rodzaj}.jpg`;
      const adres = `${katalog}/${plik}`;
      let t;
      if (/\.ktx2$/i.test(plik)) t = await wczytajKtx2(adres, plik, poziom);
      else {
        t = await tl.loadAsync(adres).catch((e) => { throw new Error(`tekstura ${plik}: ${e?.message || 'nie wczytana'}`); });
        t.flipY = false;
      }
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      t.anisotropy = 8;
      t.name = plik;
      t.needsUpdate = true;
      return t;
    };
    const [albedo, emisja, orm] = await Promise.all(RODZAJE_TEKSTUR.map(([r, s]) => jedna(r, s)));
    _tekstury.set(nazwa, { albedo, emisja, orm, poziom });
  }
  return { raport, gltf, tekstury: _tekstury.get(nazwa) };
}

/**
 * Pamięć tekstur na GPU [MB] wczytanych modeli (z `prefiks` — tylko te o tym prefiksie): tekstura skompresowana — suma
 * bajtów poziomów, zwykła (JPG) — RGBA8 + mipmapy (× 4/3). `skompresowane` — ile tekstur KTX2, `poziom` — bieżące
 * pomijanie poziomów KTX2.
 */
export function pamiecTekstur(prefiks = '') {
  let b = 0, modele = 0, skompresowane = 0, zwykle = 0, zwolnione = 0;
  for (const [n, t] of _tekstury) {
    if (!n.startsWith(prefiks)) continue;
    modele++;
    for (const x of [t.albedo, t.emisja, t.orm]) {
      if (x.isCompressedTexture) { skompresowane++; if (x.userData?.ktx2?.zwolnione) zwolnione++; b += bajtyTeksturySkompresowanej(x); continue; }
      zwykle++;
      const w = x.image?.width || 2048, h = x.image?.height || 2048;
      b += w * h * 4 * (4 / 3);
    }
  }
  // `zwolnione` — ile tekstur KTX2 oddało już dane poziomów z pamięci JS (po wysłaniu na kartę)
  return { modele, mb: +(b / 1048576).toFixed(1), skompresowane, zwykle, zwolnione, poziom: _poziomTekstur };
}

/**
 * Materiał wieży generatora (graf na model — próba). `partia` — rekord instancji jak klocki miasta (`iBmA`, `iBmB`),
 * geometria w układzie Blendera (Z w górę, `scalGeometrie` w `miasto.js`); bez — zwykła siatka glTF (arkusz).
 * `giecie` (z `partia`; elementy pierzei `lz-pz-…`) — trzeci wektor rekordu `iBmC` = (κ, yF, 0, 0): model wygięty po łuku
 * PRZED obrotem i przesunięciem instancji, wzór `wygnijPunkt` / `wygnijKierunek` z `src/game/cityPlan/giecieBudynkow.js`
 * (x — długość łuku wzdłuż frontu y = yF, y − yF — odsunięcie po normalnej łuku; normalne obrócone o κ·x).
 * `tablice` (z `partia` i `giecie`; zestaw modeli na JEDNYM materiale — strona budowy, 2026-12-08) = { skale: [emisjaSkala
 * modelu warstwy k] }: `tekstury` to tablice warstw (`CompressedArrayTexture`, warstwa k = model k), numer warstwy w `iBmC.z`
 * rekordu instancji, skala emisji z tablicy `skale` — jeden graf i jeden pipeline na cały zestaw zamiast materiału na model.
 * Bez `tablice` materiał jest bit w bit jak dotąd. `sila` — mnożnik świateł z tekstury (okna i neony razem), dzień i noc. `podnies` — `iBmB.w` to wysokość egzemplarza nad z = 0 [m] (miasto na zboczu).
 */
export function materialCcg(U, nazwa, raport, tekstury, { partia = false, giecie = false, tablice = null, podnies = false, sila = 1 } = {}) {
  const zGieciem = partia && giecie;
  if (tablice && !zGieciem) throw new Error(`materialCcg ${nazwa}: tablice tylko z partią giętą`);
  const klucz = `${nazwa}|${partia ? 1 : 0}${zGieciem ? '|g' : ''}${tablice ? '|t' : ''}${sila === 1 ? '' : `|s${sila}`}`;
  if (_materialy.has(klucz)) return _materialy.get(klucz);
  let skala = Number.isFinite(raport.emisjaSkala) ? raport.emisjaSkala : 20;
  let warstwa = null;

  let positionNode = null;
  let ziarno = U.uZiarno;
  let stan = float(0.0);
  let pB = positionGeometry;
  if (partia) {
    const iA = attribute('iBmA', 'vec4');
    const iB = attribute('iBmB', 'vec4');
    const iC = zGieciem ? attribute('iBmC', 'vec4') : null;
    positionNode = Fn(() => {
      const p = vec3(0.0).toVar();
      p.assign(positionGeometry);
      // gruz (stan 2): wysokość × 0,10…0,20 z haszu komórki 14 m — jak klocki (`material.js`)
      const zn = step(1.5, iB.y);
      const h = hasz31(vec3(floor(p.x.div(14.0)), floor(p.y.div(14.0)), iB.x.mul(53.0)));
      const k = mix(0.1, 0.2, h).add(step(0.93, h).mul(0.12));
      const zp = p.z.mul(mix(1.0, k, zn)), z = podnies ? zp.add(iB.w) : zp;
      const c = iA.z, s = iA.w;
      const nl = attribute('normal', 'vec3');
      if (iC) {
        // gięcie po łuku (układ modelu, przed obrotem instancji): wspólny wzór `giecieKarty.js`
        const { bx, by, sa, ca } = wygnijKarta(p.x, p.y, iC.x, iC.y);      // łuk ulicy; prosto przy κ = 0 co do ułamka milimetra
        const nx = nl.x.mul(ca).sub(nl.y.mul(sa)).toVar(), ny = nl.x.mul(sa).add(nl.y.mul(ca)).toVar();
        normalLocal.assign(vec3(nx.mul(c).sub(ny.mul(s)), nx.mul(s).add(ny.mul(c)), nl.z));
        return vec3(bx.mul(c).sub(by.mul(s)).add(iA.x), bx.mul(s).add(by.mul(c)).add(iA.y), z);
      }
      normalLocal.assign(vec3(nl.x.mul(c).sub(nl.y.mul(s)), nl.x.mul(s).add(nl.y.mul(c)), nl.z));
      return vec3(p.x.mul(c).sub(p.y.mul(s)).add(iA.x), p.x.mul(s).add(p.y.mul(c)).add(iA.y), z);
    })();
    const inst = varying(iB, 'vCcgInst').setInterpolation('flat');
    ziarno = inst.x;
    stan = inst.y;
    pB = varying(positionGeometry, 'vCcgLok');
    if (tablice) {
      // numer warstwy modelu (iBmC.z) i jego skala emisji — stałe na instancji
      const wz = varying(iC.z, 'vCcgWarstwa').setInterpolation('flat');
      warstwa = int(wz.add(0.5));
      skala = uniformArray(tablice.skale.map((x) => (Number.isFinite(x) ? x : 20)), 'float').element(warstwa);
    }
  }
  const uszk = step(0.5, stan).mul(step(stan, 1.5));
  const zniszcz = step(1.5, stan);

  const t = uv();
  const tAlb = warstwa ? texture(tekstury.albedo, t).depth(warstwa) : texture(tekstury.albedo, t);
  const tEm = warstwa ? texture(tekstury.emisja, t).depth(warstwa) : texture(tekstury.emisja, t);
  const tOrm = warstwa ? texture(tekstury.orm, t).depth(warstwa) : texture(tekstury.orm, t);

  // — barwa i szorstkość (rgb, szorstkość)
  const powierzchnia = Fn(() => {
    const orm = tOrm.toVar();
    const baza = tAlb.rgb.mul(mix(1.0, orm.r, AO_WAGA)).toVar();
    const p = pB.toVar();
    const sadza = szum3x2(p.mul(0.019).add(vec3(ziarno.mul(29.0), 7.1, 2.3))).toVar();
    const plamaSadzy = smoothstep(0.5, 0.68, sadza).mul(uszk);
    const osmalona = baza.mul(0.74).mul(mix(1.0, 0.28, plamaSadzy));
    const spalona = mix(vec3(0.05, 0.045, 0.04), baza.mul(0.16), 0.35).mul(float(0.65).add(sadza.mul(0.7)));
    const barwa = mix(mix(baza, osmalona, uszk), spalona, zniszcz);
    const szorst = clamp(mix(orm.g, 0.95, max(plamaSadzy, zniszcz)), 0.04, 1.0);
    return vec4(barwa, szorst);
  })().toVar('ccgPowierzchnia');

  const emisja = Fn(() => {
    // światła wieży: noc pełna moc, dzień `SZKLO_CCG.emisjaDzien` (z zestawu szkła — ekrany widoczne, nie
    // dominują); uszkodzona — ~55% komórek UV 48 × 48 gaśnie; zniszczona — nic
    const mocTeraz = mix(SZKLO_CCG.emisjaDzien, float(1.0), zapalone(U, hasz31(vec3(floor(t.x.mul(48.0)), floor(t.y.mul(48.0)), ziarno.mul(83.0)))));
    const gasnie = uszk.mul(step(0.45, hasz31(vec3(floor(t.x.mul(48.0)), floor(t.y.mul(48.0)), ziarno.mul(61.0)))));
    const swiatla = (sila === 1 ? tEm.rgb.mul(skala) : tEm.rgb.mul(skala).mul(sila)).mul(mocTeraz).mul(U.uZasilanie).mul(float(1.0).sub(zniszcz)).mul(float(1.0).sub(gasnie));
    const zar = smoothstep(0.78, 0.92, szum3(pB.mul(0.04).add(vec3(ziarno.mul(41.0), 1.7, 5.3))))
      .mul(smoothstep(0.55, 0.75, szum3(pB.mul(0.007).add(vec3(3.3, ziarno.mul(23.0), 0.7))))).mul(zniszcz);
    const eZar = vec3(1.0, 0.3, 0.06).mul(zar.mul(mix(0.03, 1.3, U.uNoc)));
    // dzień: odbicie nieba (szkło — gładkie powierzchnie ORM) i światło nieba na ścianach — wzór z `material.js`
    const n = vec3(0.0, 0.0, 1.0).toVar();
    n.assign(normalWorld.normalize());
    const v = vec3(0.0, 0.0, 1.0).toVar();
    v.assign(cameraWorldMatrix.mul(vec4(positionViewDirection, 0.0)).xyz.normalize());
    const r = reflect(v.negate(), n).toVar();
    const wDol = smoothstep(0.0, 0.9, r.z.negate());
    const doZenitu = smoothstep(-0.02, 1.0, r.z);
    const niebo = mix(mix(vec3(...NIEBO.horyzont), vec3(...NIEBO.dol), wDol), vec3(...NIEBO.zenit), doZenitu);
    const x = float(1.0).sub(clamp(dot(n, v), 0.0, 1.0)).toVar();
    const x2 = x.mul(x);
    const f0 = SZKLO_CCG.f0;
    const fresnel = f0.add(float(1.0).sub(f0).mul(x2.mul(x2).mul(x)));
    const gladkie = float(1.0).sub(smoothstep(GLADKOSC.od, GLADKOSC.do, powierzchnia.a))
      .mul(float(1.0).sub(zniszcz)).mul(float(1.0).sub(uszk.mul(0.5)));
    const odbicie = min(niebo.mul(fresnel), vec3(SZKLO_CCG.maks)).mul(gladkie);
    const irr = mix(mix(vec3(...NIEBO.otoczenieSciana), vec3(...NIEBO.otoczenieGora), max(n.z, 0.0)), vec3(...NIEBO.otoczenieDol), max(n.z.negate(), 0.0));
    const otoczenie = powierzchnia.rgb.mul(irr).mul(float(1.0).sub(gladkie.mul(0.6)));
    return swiatla.add(eZar).add(odbicie.add(otoczenie).mul(float(1.0).sub(U.uNoc)));
  })();

  const m = new THREE.MeshStandardNodeMaterial();
  m.name = `${nazwa.startsWith('lz-') ? 'budowla lz' : 'wieża ccg'} ${nazwa}${partia ? (zGieciem ? ' (partia gięta)' : ' (partia)') : ''}${tablice ? ' (tablice warstw)' : ''}`;
  if (positionNode) m.positionNode = positionNode;      // pass cienia bierze `positionNode` materiału
  m.colorNode = vec4(powierzchnia.rgb, 1.0);
  m.roughnessNode = powierzchnia.a;
  m.metalnessNode = float(0.0);
  m.emissiveNode = emisja;
  _materialy.set(klucz, m);
  return m;
}
