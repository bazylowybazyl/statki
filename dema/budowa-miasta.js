// BUDOWA MIASTA — etap 1 city buildera (demo, niewpięte; strona `dema/budowa-miasta.html`): z czterech bram cytadeli
// (cokół z portalami, z każdego wychodzi krótki początek drogi) gracz rysuje drogi (prosta, łuk, krzywa; dojazd / ulica /
// aleja / arteria), stawia ronda, maluje strefy (mieszkaniowa,
// handlowa, przemysłowa, biurowa) i od razu widzi na nich budynki. Logika: czysty moduł `src/game/cityBuilder/`
// (stan, polecenia, strefy z dróg, zabudowa, lista zmian); obraz przebudowuje tylko zmienione kawałki gruntu i strefy.
// Obraz jak strona złożona miasta (`drogi-miasta.js`, tryb razem): scena dema statków (słońce, wypełnienie, otoczenie
// PMREM), grunt i drogi z `gruntMiasta` (plan ręczny city buildera), budynki z kupionego generatora i starego zestawu,
// kamera ortograficzna pochylona 40° (północ u góry), post jak w grze (bloom, ACES, sRGB). Własny WebGPURenderer (demo).
//
// Sterowanie: przyciski panelu (narzędzia), LPM — narzędzie, PPM / środkowy przycisk — przesuw widoku (bez narzędzia —
// też LPM), kółko — zoom do kursora, strzałki / WASD — przesuw względem ekranu, Q / E (i przyciski) — obrót widoku
// o 90°, Esc — koniec drogi / bez narzędzia, Ctrl + Z — cofnij, M / N — poziom drogi wyżej / niżej (mosty, tunele),
// P — dzień / noc, Home — cytadela. Narzędzia nie mają
// parametrów adresu (`?panel=0` — bez panelu, harness).
// Hak narzędzi: window.__budowa = { ready, error, wykonaj(polecenie) → Promise<pomiar>, stats(), setView({ x, y, zoom,
// kurs, pora }), obroc(±1), runFrames(n), pomiary, miasto, zapisz(), wczytaj(dane), ekran(x, y), bliska('nowe' | 'dawne'),
// bloomDzien('gra' | 'slabszy'), wymusPoziom('bliska' | 'skorupa' | null) i gpuOdNowa() — pomiar }.
// BUDYNKI Z BLISKA (próba 2026-12-08, `dema/budowa-miasta/bliska3D.js`): od ~2,5 px/m element z modelem „z bliska”
// (`MODELE_Z_BLISKA` katalogu) rysuje się modelem z prawdziwą geometrią; przyciski „Budynki z bliska: nowe / dawne” i „Bloom
// w dzień: jak w grze / słabszy” (za dnia próg bloomu 2,0). Pomiar: `?gpuCzas=1` (stats().gpu), `?albedoBliska=bc1`.
import * as THREE from 'three/webgpu';
import { dot, float, fract, max, nodeObject, pass, screenCoordinate, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { BloomGry, hdrBezpieczny } from '../src/3d/tsl/postGry.js';
import { acesGry, linearDoSrgb } from '../src/3d/tsl/kolorGry.js';
import { BLOOM_DEFAULTS } from '../src/3d/bloomConfig.js';
import { compileAsyncNaCelu } from '../src/3d/rozgrzewka.js';
import { gruntMiasta, KAWALEK } from '../src/game/cityPlan/grunt/gruntMiasta.js';
import { RODZAJE } from '../src/game/cityPlan/grunt/przekroje.js';
import { utworzMaterialGruntu } from '../src/3d/miasto/gruntMiasta3D.js';
import { utworzScene } from './statki-3d/obraz/scena.js';
import { utworzMaterialy } from './budynki-miasta/material.js';
import {
  utworzMiasto, wykonaj, planGruntu, terenJakoLaka, gruntStrefy, strefaMiasta, liczbyMiasta, lamanaDrogi, zapiszMiasto,
  wczytajMiasto, komorkiPolecenia, stronaKomorek, STREFY_BUDOWY, kawalkiRamki
} from '../src/game/cityBuilder/miastoBudowy.js';
import { najblizszaKrawedz, lancuchKrawedzi, najblizszyWezel, sasiedztwoStanu } from '../src/game/cityBuilder/grafBudowy.js';
import { dodatkiDrog } from '../src/game/cityBuilder/dodatkiDrog.js';
import { przejsciaStanu } from '../src/game/cityBuilder/przejsciaDrog.js';
import { rondaStanu } from '../src/game/cityBuilder/rondaDrog.js';
import { celPunktu, wezelSiatki, prowadniceOdstepu } from '../src/game/cityBuilder/siatkaBudowy.js';
import { utworzSiatke } from './budowa-miasta/siatka3D.js';
import { KATALOG_BUDOWY, MODELE_Z_BLISKA, RONDA_BUDOWY, CYTADELA, SIATKA, polSzerokosci } from '../src/game/cityBuilder/katalogBudowy.js';
import { utworzGrunt } from './budowa-miasta/grunt3D.js';
import { utworzBudynki } from './budowa-miasta/budynki3D.js';
import { utworzNakladki } from './budowa-miasta/nakladki3D.js';
import { utworzKomorki } from './budowa-miasta/komorki3D.js';
import { utworzCytadele } from './budowa-miasta/cytadela3D.js';
import { utworzMosty } from './budowa-miasta/mosty3D.js';
import { POZIOMY, zPoziomu, poziomZ, widokGruntu, widokNaWysokosci, drogiPodPromieniem, maPoziomy, zLamanej, rodzajeKrawedzi, nachylenieKlasy, zW } from '../src/game/cityBuilder/poziomyDrog.js';
import { dlugoscKikuta } from '../src/game/cityBuilder/grafBudowy.js';

const $ = (id) => document.getElementById(id);
const P = new URLSearchParams(location.search);
const ogranicz = (v, a, b) => (v < a ? a : v > b ? b : v);
/** Odmiana „komórka” po liczbie (1 komórka, 2–4 komórki, 5 komórek, 22 komórki, 12 komórek). */
const komorekSlowo = (n) => (n === 1 ? 'komórka' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'komórki' : 'komórek');
const DEG = Math.PI / 180;
/** Zasięg terenu wokół cytadeli [m] (kawałki 1 km) i granice kamery. */
const R_TERENU = 6000;
const ZOOM = Object.freeze({ min: 0.16, max: 9, start: 0.75 });
const NOC_RAZEM = Object.freeze({ ksiezycBarwa: [0.55, 0.68, 1.0], ksiezycMoc: 0.5, wypelnienieMoc: 0.014, otoczenieMoc: 0.1, tlo: [0.006, 0.007, 0.009] });
const TLO_DNIA = [0.09, 0.092, 0.085];
/** Barwy podglądu (liniowo, krycie). */
const B_DROGA = [0.35, 0.85, 1.0, 0.42], B_BLAD = [1.0, 0.3, 0.2, 0.45], B_ZNACZNIK = [1.0, 0.85, 0.4, 0.8], B_BULDOZER = [1.0, 0.25, 0.15, 0.4];
const B_SIATKA = [0.9, 0.95, 1.0, 0.7];
/** Prowadnica odstępu standardowego: w pobliżu, przyciągnięta. */
const B_PROWADNICA = [0.4, 0.95, 0.8, 0.4], B_PROWADNICA_TU = [0.45, 1.0, 0.85, 0.85];
/**
 * POZIOMY DRÓG (mosty i tunele) — skróty w jednej tabeli (zmiana klawisza = jedna linia): M / N — poziom drogi wyżej /
 * niżej (decyzja 2026-12-08: N zawsze obniża poziom, „dzień / noc” na P), Shift przy buldożerze i zmianie klasy — droga
 * niżej (pod mostem, tunel).
 */
const SKROTY_POZIOMU = Object.freeze({ wyzej: 'KeyM', nizej: 'KeyN', nizejWskaz: 'Shift', pora: 'KeyP' });
/** Obrys tunelu pod ziemią (przy narzędziach dróg). */
const B_TUNEL = [0.72, 0.6, 1.0, 0.6];

const S = {
  narzedzie: 'droga', klasa: 'ulica', ksztalt: 'prosta', poziom: 0, nizej: false, promien: null, wskazana: null, rondo: 'kolo', strefa: 'mieszkaniowa', pora: 'dzien', siatka: true,
  klatki: 0, czekajacy: [], bledy: [], uwagi: [], pipelineSync: 0, pipelineSyncNazwy: [], pominiete: 0, odsloniete: false, cienKlatki: 3,
  kursor: null, start: null, koniec: null, slad: null, zajety: false, pomiary: [], komunikat: '', blad: false
};
const uwaga = (t) => { if (S.uwagi.length < 40 && !S.uwagi.includes(t)) S.uwagi.push(t); };
const hak = window.__budowa = { ready: false, error: null, stats() { return { bledy: S.bledy.slice() }; } };
function zglos(t) {
  t = String(t);
  if (S.bledy.length < 40) S.bledy.push(t);
  if (!hak.ready && !hak.error) hak.error = t;
  const el = $('errors'); el.style.display = 'block';
  if (el.textContent.length < 6000) el.textContent += `${t}\n`;
  console.error(t);
}
window.addEventListener('error', (e) => zglos(`JS: ${e.message} @ ${e.filename}:${e.lineno}`));
window.addEventListener('unhandledrejection', (e) => zglos(`Promise: ${e.reason?.stack || e.reason}`));
const kurtyna = (t) => { $('kurtyna-tekst').textContent = t; };
if (P.get('panel') === '0') document.body.classList.add('czysto');

async function main() {
  if (!('gpu' in navigator)) { kurtyna('Demo wymaga przeglądarki z WebGPU.'); zglos('WebGPU niedostępne'); return; }
  const adapter = await navigator.gpu.requestAdapter().catch(() => null);
  if (!adapter) { kurtyna('Demo wymaga przeglądarki z WebGPU.'); zglos('Brak adaptera WebGPU'); return; }
  const T_START = performance.now();

  // — renderer (osłona rysunku z pipeline'em w budowie i licznik pipeline'ów tworzonych w klatce — ma być 0)
  const requiredLimits = {};
  for (const k of ['maxBufferSize', 'maxStorageBufferBindingSize']) if (Number.isFinite(adapter.limits[k])) requiredLimits[k] = adapter.limits[k];
  // ?gpuCzas=1 (pomiar narzędzi): znaczniki czasu GPU — stats().gpu (ms na klatkę, p50 / p95 z ostatnich 60)
  const GPU_CZAS = P.get('gpuCzas') === '1';
  const gpuR = new Float64Array(60);
  let gpuN = 0;
  const renderer = new THREE.WebGPURenderer({ antialias: false, alpha: false, requiredLimits, trackTimestamp: GPU_CZAS });
  const dpr = ogranicz(window.devicePixelRatio || 1, 0.5, 2);
  renderer.setPixelRatio(dpr);
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  $('root').appendChild(renderer.domElement);
  await renderer.init();
  if (renderer.backend.isWebGPUBackend !== true) { zglos('WebGPURenderer przełączył się na WebGL2'); return; }
  renderer.backend.device.addEventListener('uncapturederror', (e) => zglos(`WebGPU: ${e.error?.message || e.error}`));
  {
    const be = renderer.backend, draw = be.draw;
    be.draw = function (ro, info) {
      const d = this.get(ro.pipeline);
      if (d.pipeline === undefined && d.error !== true) { S.pominiete++; return undefined; }
      return draw.call(this, ro, info);
    };
    const pu = be.pipelineUtils;
    if (pu && typeof pu.createRenderPipeline === 'function') {
      const orig = pu.createRenderPipeline;
      pu.createRenderPipeline = function (ro, obietnice) {
        if (!obietnice && S.odsloniete) { S.pipelineSync++; if (S.pipelineSyncNazwy.length < 12) S.pipelineSyncNazwy.push(`${ro?.material?.name} @ ${ro?.object?.name}`); }
        return orig.call(this, ro, obietnice);
      };
    }
  }

  // — scena dema statków (jak strona złożona miasta): słońce z cieniem, wypełnienie, otoczenie PMREM — przed kompilacją
  const scenaApi = utworzScene({ mapaCienia: 8192 });
  scenaApi.ustawDpr(dpr);
  if (!scenaApi.zbudujOtoczenie(renderer)) for (const u of scenaApi.stan.uwagi) uwaga(u);
  const scena = scenaApi.scena, slonce = scenaApi.slonce;
  const uTlo = uniform(new THREE.Color().setRGB(...TLO_DNIA));
  scena.backgroundNode = vec4(uTlo, 1.0);
  const dzien = { slonceBarwa: slonce.color.clone(), slonceMoc: slonce.intensity, wypelnienieMoc: scenaApi.wypelnienie.intensity, otoczenieMoc: scena.environmentIntensity };

  // — miasto (logika) i grunt startowy: teren ±R_TERENU, cytadela
  kurtyna('cytadela i teren…');
  let miasto = utworzMiasto({ ziarno: 417 });
  const { material: matGruntu, U: UG } = utworzMaterialGruntu({ rodzaje: RODZAJE });
  const grunt = utworzGrunt({ material: matGruntu });
  scena.add(grunt.grupa);
  const mosty = utworzMosty({ grunt, R: R_TERENU });
  const wszystkieKawalki = kawalkiRamki({ x0: -R_TERENU, y0: -R_TERENU, x1: R_TERENU - 1, y1: R_TERENU - 1 });
  const tG0 = performance.now();
  {
    const okno = { x0: -R_TERENU, y0: -R_TERENU, x1: R_TERENU, y1: R_TERENU };
    const przejscia = przejsciaStanu(miasto.stan), ronda = rondaStanu(miasto.stan);
    const dane = terenJakoLaka(gruntMiasta(planGruntu(miasto, { R: R_TERENU, przejscia, ronda }), { okno }));
    grunt.ustawDrogi([...dane.kawalki, ...dodatkiDrog(miasto.stan, { okno, przejscia, ronda }).kawalki], wszystkieKawalki);
    grunt.przebuduj(wszystkieKawalki);
  }
  const tGruntuStart = performance.now() - tG0;

  // — budynki (modele katalogu city buildera) i cytadela
  kurtyna('budynki…');
  const mat = utworzMaterialy({ partia: true });
  mat.U.uBrud.value = 1;
  let budynki = null;
  try {
    // poziom „z bliska” (`bliska3D.js`): element z modelem „z bliska” przełącza się zoomem; tylko pomiar: `?albedoBliska=bc1`
    // — A/B formatu albedo (BC1 zamiast BC7), `?bliska=0` — bez modeli z bliska (start jak przed próbą)
    const tB0 = performance.now();
    budynki = await utworzBudynki({ mat, katalog: KATALOG_BUDOWY, bliska: P.get('bliska') === '0' ? {} : MODELE_Z_BLISKA, opcjeBliska: { albedo: P.get('albedoBliska') === 'bc1' ? 'bc1' : 'bc7' }, uwaga, kurtyna });
    S.budynkiMs = performance.now() - tB0;
    scena.add(budynki.grupa);
  } catch (e) { zglos(`Budynki: ${e?.stack || e}`); }
  /** Szerokości portali cokołu z klas początków dróg (pas początku + 6 m). */
  const szerBram = () => {
    const out = {};
    for (const k of miasto.stan.krawedzie) if (k.brama) out[k.brama] = Math.max(out[k.brama] || 0, 2 * polSzerokosci(k.klasa) + 6);
    return out;
  };
  const cyt = utworzCytadele({ U: mat.U, c: miasto.stan.cytadela, wysokosc: CYTADELA.wysokosc, szer: szerBram() });
  scena.add(cyt.mesh);
  const nakl = utworzNakladki();
  scena.add(nakl.grupa);
  // komórki zabudowy przy drogach (widoczne przy narzędziach drogi, ronda i stref)
  const kom3D = utworzKomorki();
  scena.add(kom3D.grupa);
  const wszystkieKomorki = () => { kom3D.wyczysc(); for (const S of miasto.komorki.strony) kom3D.dodajStrone(S.obraz, S); };
  wszystkieKomorki();
  // siatka budowy (widoczna przy narzędziach drogi i ronda; przy rozgrzewce — też, żeby materiał się skompilował)
  const siatka3D = utworzSiatke({ R: R_TERENU });
  siatka3D.ustaw(miasto.stan.siatka, SIATKA.gruba);
  scena.add(siatka3D.mesh);
  /** Budynki stref na stronie (klucz → lista) — do zdjęcia przy usunięciu strefy. */
  const budynkiStref = new Map();

  // — kamera ortograficzna pochylona 40°, na starcie północ u góry; OBRÓT co 90° (Q / E, przyciski) wokół punktu gruntu
  // na środku ekranu — cztery ustawienia zgodne z osiami siatki budowy, płynnie (`OBROT_S`); słońce i cienie zostają
  // w układzie świata
  const kam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 20000);
  const widok = { x: 0, y: -150, zoom: ZOOM.start, pochylenie: 40, kurs: Math.PI / 2 };
  const przod = () => [Math.cos(widok.kurs), Math.sin(widok.kurs)];
  const prawo = () => { const f = przod(); return [f[1], -f[0]]; };
  const OBROT_S = 0.25;
  /** Animacja obrotu: { od, do, t0 } albo null. */
  let obrot = null;
  /** Kurs ustawienia 0 (północ siatki u góry); ustawienia co 90° od niego. */
  const kursBazowy = () => Math.PI / 2 + (miasto.stan.siatka?.kat || 0);
  /**
   * Obrót widoku o 90°: `kier` −1 — obraz obraca się przeciwnie do zegara (Q), +1 — zgodnie z zegarem (E); kurs to
   * kierunek świata u góry ekranu, jego wzrost obraca obraz zgodnie z zegarem.
   */
  function obroc(kier) {
    const cel = (obrot ? obrot.do : widok.kurs) + kier * (Math.PI / 2);
    const k = Math.round((cel - kursBazowy()) / (Math.PI / 2));
    obrot = { od: widok.kurs, do: kursBazowy() + k * (Math.PI / 2), t0: performance.now() };
  }
  function ustawKamere() {
    const f = przod(), th = widok.pochylenie * DEG;
    const vx = f[0] * Math.sin(th), vy = f[1] * Math.sin(th), vz = -Math.cos(th);
    const w = innerWidth / (2 * widok.zoom), h = innerHeight / (2 * widok.zoom);
    const H_GORA = 1200, H_DOL = -50, ZAPAS = 200;
    const gN = h * Math.tan(th) + H_GORA / Math.cos(th) + ZAPAS, gF = h * Math.tan(th) - H_DOL / Math.cos(th) + ZAPAS;
    const D = Math.max(9000, gN + 100);
    kam.position.set(widok.x - vx * D, widok.y - vy * D, -vz * D);
    kam.up.set(0, 0, 1);
    kam.lookAt(widok.x, widok.y, 0);
    kam.left = -w; kam.right = w; kam.top = h; kam.bottom = -h;
    kam.near = D - gN; kam.far = D + gF;
    kam.updateProjectionMatrix();
    kam.updateMatrixWorld();
    cien();
    // poziom szczegółu budynków (skorupa / z bliska) z px urządzenia na metr, okno partii „z bliska” — kadr na gruncie
    // (pion ekranu na gruncie ÷ cos pochylenia) w osiach ekranu; zmiana poziomu — nowa mapa cienia
    if (budynki && budynki.ustawZoom(widok.zoom * dpr, { x: widok.x, y: widok.y, kurs: widok.kurs, pw: w, ph: h / Math.cos(th) })) S.cienKlatki = Math.max(S.cienKlatki, 1);
  }
  // bryła cienia: kula wokół środka kadru (krok 250 m), promień z przekątnej kadru (krok 250 m, do 3,5 km)
  const cienStan = { x: NaN, y: NaN, R: 0 };
  function cien(wymus = false) {
    const th = widok.pochylenie * DEG;
    const w = innerWidth / (2 * widok.zoom), h = innerHeight / (2 * widok.zoom) / Math.cos(th);
    const R = Math.min(3500, Math.ceil((Math.sqrt(w * w + h * h) + 300) / 250) * 250);
    const cx = Math.round(widok.x / 250) * 250, cy = Math.round(widok.y / 250) * 250;
    if (!wymus && cx === cienStan.x && cy === cienStan.y && R === cienStan.R) return;
    cienStan.x = cx; cienStan.y = cy; cienStan.R = R;
    scenaApi.dopasujCien(150, R + 700 / Math.tan((scenaApi.stan.el || 34) * DEG) * 0.5);
    const st = scenaApi.stan, k = scenaApi.kierunek, wyp = scenaApi.wypelnienie;
    slonce.position.set(cx + k.x * 2 * st.R, cy + k.y * 2 * st.R, st.kulaZ + k.z * 2 * st.R);
    slonce.target.position.set(cx, cy, st.kulaZ);
    wyp.position.x += cx - wyp.target.position.x;
    wyp.position.y += cy - wyp.target.position.y;
    wyp.target.position.set(cx, cy, st.kulaZ);
    for (const o of [slonce, slonce.target, wyp, wyp.target]) o.updateMatrixWorld();
    S.cienKlatki = Math.max(S.cienKlatki, 1);
  }
  const _k = new THREE.Color();
  function ustawPore(pora) {
    S.pora = pora === 'noc' ? 'noc' : 'dzien';
    const noc = S.pora === 'noc';
    UG.uNoc.value = noc ? 1 : 0;
    mat.U.uNoc.value = noc ? 1 : 0;
    slonce.color.copy(noc ? _k.setRGB(...NOC_RAZEM.ksiezycBarwa) : dzien.slonceBarwa);
    slonce.intensity = noc ? NOC_RAZEM.ksiezycMoc : dzien.slonceMoc;
    scenaApi.wypelnienie.intensity = noc ? NOC_RAZEM.wypelnienieMoc : dzien.wypelnienieMoc;
    scena.environmentIntensity = noc ? NOC_RAZEM.otoczenieMoc : dzien.otoczenieMoc;
    uTlo.value.setRGB(...(noc ? NOC_RAZEM.tlo : TLO_DNIA));
    $('w-pora').textContent = noc ? 'Dzień' : 'Noc';
    progBloomu();
    S.cienKlatki = Math.max(S.cienKlatki, 1);
  }

  // — post: pass (MSAA 4, HDR) → bloom gry → ACES gry → sRGB (+ dither)
  const pipeline = new THREE.RenderPipeline(renderer);
  const scenePass = pass(scena, kam, { samples: 4 });
  const kolor = hdrBezpieczny(scenePass.getTextureNode('output'));
  const bloom = nodeObject(new BloomGry(kolor, BLOOM_DEFAULTS.strength, BLOOM_DEFAULTS.radius, BLOOM_DEFAULTS.threshold));
  const lin = max(kolor.rgb.add(bloom.rgb), vec3(0.0));
  /**
   * BLOOM W DZIEŃ (przycisk; A/B 2026-12-08): „jak w grze” — próg `BLOOM_DEFAULTS.threshold` (0,9) zawsze; „słabszy” — za
   * dnia próg 2,0: emisja neonów za dnia (× 0,35) leży w paśmie 0,9–2,0 i jej poświata kładła mgiełkę na cały budynek (przy
   * 8 px/m: jasność wycinka +27%, średni gradient −25%); nocą bez zmian. Uniform — bez nowego pipeline'u.
   */
  function progBloomu() { bloom.threshold.value = S.pora === 'noc' || S.bloomDzien !== 'slabszy' ? BLOOM_DEFAULTS.threshold : 2.0; }
  const ign = fract(float(52.9829189).mul(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715)))));
  pipeline.outputNode = vec4(linearDoSrgb(acesGry(lin)).add(ign.sub(0.5).div(255.0)), 1.0);
  pipeline.outputColorTransform = false;

  // ------------------------------------------------------------------------------------------------ przebudowa obrazu

  /** Obraz po poleceniu: grunt dróg (brudne kawałki), strefy (płyty, nakładki, budynki). Zwraca czasy [ms]. */
  function przebudujObraz(zmiany) {
    const t0 = performance.now();
    const brudne = new Set();
    const K = zmiany.kawalkiDrog;
    if (K.length) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const k of K) { const [ix, iy] = k.split(',').map(Number); x0 = Math.min(x0, ix * KAWALEK); y0 = Math.min(y0, iy * KAWALEK); x1 = Math.max(x1, (ix + 1) * KAWALEK); y1 = Math.max(y1, (iy + 1) * KAWALEK); }
      const wKawalkach = K.filter((k) => { const [ix, iy] = k.split(',').map(Number); return ix * KAWALEK >= -R_TERENU && (ix + 1) * KAWALEK <= R_TERENU && iy * KAWALEK >= -R_TERENU && (iy + 1) * KAWALEK <= R_TERENU; });
      const okno = { x0, y0, x1: x1 - 0.01, y1: y1 - 0.01 };
      // poziomy dróg: grunt tylko z dróg w gruncie (`widokGruntu` — bez poziomów ten sam stan), dziury wykopów w terenie,
      // mosty i tunele — składowe ze zmienionym podpisem (`mosty3D.js`)
      const sG = widokGruntu(miasto.stan);
      const przejscia = przejsciaStanu(sG), ronda = rondaStanu(sG);
      const dane = terenJakoLaka(gruntMiasta(planGruntu(miasto, { R: R_TERENU, okno, przejscia, ronda }), { okno }));
      grunt.ustawDrogi(mosty.zWykopami([...dane.kawalki, ...dodatkiDrog(sG, { okno, przejscia, ronda }).kawalki], miasto.stan), wKawalkach);
      for (const k of wKawalkach) brudne.add(k);
      for (const k of mosty.przebuduj(miasto.stan)) brudne.add(k);
      if (cyt.ustawBramy(szerBram())) S.cienKlatki = Math.max(S.cienKlatki, 2);
    }
    const tDrogi = performance.now();
    // komórki: przerysowane tylko strony, które się zmieniły (geometria albo malowanie)
    if (zmiany.komorki) {
      for (const k of zmiany.komorki.usuniete) kom3D.usunStrone(k);
      for (const k of zmiany.komorki.dodane) { const S = stronaKomorek(miasto, k); if (S) kom3D.dodajStrone(k, S); }
    }
    const dodaneB = [], usunieteB = [];
    for (const k of zmiany.strefy.usuniete) {
      for (const c of grunt.ustawStrefe(k, null)) brudne.add(c);
      const lista = budynkiStref.get(k);
      if (lista) { usunieteB.push(...lista); budynkiStref.delete(k); }
    }
    let tStrefGrunt = 0;
    for (const k of zmiany.strefy.dodane) {
      const w = strefaMiasta(miasto, k);
      if (!w) continue;
      const tz = performance.now();
      const g = gruntStrefy(w.strefa, w.budynki, { ziarno: miasto.stan.ziarno });
      tStrefGrunt += performance.now() - tz;
      for (const c of grunt.ustawStrefe(k, g.kawalki)) brudne.add(c);
      budynkiStref.set(k, w.budynki);
      dodaneB.push(...w.budynki);
    }
    const tStref = performance.now();
    grunt.przebuduj([...brudne]);
    const tSiatki = performance.now();
    const bz = budynki ? budynki.zmien(dodaneB, usunieteB) : { partie: 0 };
    const tBud = performance.now();
    S.cienKlatki = Math.max(S.cienKlatki, 2);
    return {
      drogiMs: +(tDrogi - t0).toFixed(1), strefyMs: +(tStref - tDrogi).toFixed(1), wypelnieniaMs: +tStrefGrunt.toFixed(1),
      siatkiMs: +(tSiatki - tStref).toFixed(1), budynkiMs: +(tBud - tSiatki).toFixed(1), kawalki: brudne.size, partie: bz.partie,
      budynkiDodane: dodaneB.length, budynkiUsuniete: usunieteB.length
    };
  }

  /**
   * Polecenie gracza: logika (`wykonaj`), przebudowa obrazu, klatka i koniec pracy GPU — pomiar od polecenia do gotowego
   * obrazu. Zwraca { ok, blad?, pomiar }.
   */
  async function polecenie(p) {
    if (S.zajety) return { ok: false, blad: 'poprzednie polecenie w toku' };
    S.zajety = true;
    try {
      const t0 = performance.now();
      const syncPrzed = S.pipelineSync;
      const r = wykonaj(miasto, p);
      if (!r.ok) { pokazStan(r.blad, true); return { ok: false, blad: r.blad }; }
      const tModul = performance.now() - t0;
      const czasy = przebudujObraz(r.zmiany);
      const tCpu = performance.now() - t0;
      await klatkaWymuszona();
      const tObraz = performance.now() - t0;
      const pomiar = {
        polecenie: p.typ, ...(p.klasa ? { klasa: p.klasa } : {}), ...(p.strefa ? { strefa: p.strefa } : {}),
        modulMs: +tModul.toFixed(1), ...czasy, cpuMs: +tCpu.toFixed(1), obrazMs: +tObraz.toFixed(1),
        kawalkiDrog: r.zmiany.kawalkiDrog.length, strefyDodane: r.zmiany.strefy.dodane.length, strefyUsuniete: r.zmiany.strefy.usuniete.length,
        pipelineSync: S.pipelineSync - syncPrzed
      };
      S.pomiary.push(pomiar);
      if (S.pomiary.length > 200) S.pomiary.shift();
      pokazStan(`${opisPolecenia(p)} — obraz gotowy po ${Math.round(tObraz)} ms (logika ${Math.round(tModul)} ms, grunt i strefy ${Math.round(czasy.drogiMs + czasy.strefyMs + czasy.siatkiMs)} ms)`);
      return { ok: true, pomiar };
    } catch (e) {
      zglos(`Polecenie ${p?.typ}: ${e?.stack || e}`);
      return { ok: false, blad: String(e?.message || e) };
    } finally { S.zajety = false; }
  }
  const NAZWY = { droga: 'droga', usun: 'buldożer', klasa: 'zmiana klasy', rondo: 'rondo', wylej: 'wylanie strefy', prostokat: 'prostokąt strefy', cofnij: 'cofnięcie' };
  const opisPolecenia = (p) => `${(p.typ === 'wylej' || p.typ === 'prostokat') && !p.strefa ? (p.typ === 'wylej' ? 'czyszczenie komórek' : 'czyszczenie prostokąta') : NAZWY[p.typ] || p.typ}${p.klasa ? ` (${p.klasa})` : ''}${p.strefa ? ` (${STREFY_BUDOWY[p.strefa]?.nazwa || p.strefa})` : ''}`;

  // ------------------------------------------------------------------------------------------------ panel i narzędzia

  /** Dopisek podpowiedzi narzędzi dróg o poziomach (mosty, tunele). */
  const PODPOWIEDZ_POZIOMOW = ' M / N — poziom końca wyżej / niżej (most, tunel; pochylnia do 8% dojazdu i ulicy, 6% alei i arterii).';
  const PODPOWIEDZI = {
    'droga:prosta': 'Droga prosta — klik: początek, klik: koniec. Przyciąga się do końca początku drogi przy bramie, skrzyżowania i drogi, prowadnicy odstępu standardowego (kwartał pełnych komórek), potem do węzłów siatki; kierunek blisko osi siatki albo 45° — zablokowany. Esc / PPM — koniec ciągu.',
    'droga:luk': 'Łuk — klik: początek, klik: koniec, ruch kursora wygina łuk, klik: położenie.',
    'droga:krzywa': 'Krzywa — wciśnij LPM i prowadź kursor, puść: położenie (droga wygładzona).',
    rondo: 'Rondo — klik na skrzyżowaniu (albo drodze): pierścień ulicy, drogi w środku znikają, przecinające kończą się na pierścieniu.',
    strefa: 'Strefa — klik w komórkę: wylanie (wszystkie stykające się komórki tej strony drogi do skrzyżowań), przeciągnięcie: prostokąt komórek od–do; budynki stają od razu.',
    wyczysc: 'Czyszczenie — klik w komórkę: stykające się komórki tego samego typu po tej stronie drogi, przeciągnięcie: prostokąt komórek.',
    klasa: 'Zmiana klasy — klik na odcinek drogi: dostaje klasę wybraną w grupie Droga.',
    buldozer: 'Buldożer — klik na odcinek drogi między skrzyżowaniami (rondo znika w całości). Most nad drogą — bierze most; Shift — droga niżej (pod mostem, tunel).',
    widok: 'Rozglądanie — przeciąganie przesuwa widok, kółko przybliża, Q / E obraca widok o 90°.'
  };
  function pokazPodpowiedz() {
    const k = S.narzedzie === 'droga' ? `droga:${S.ksztalt}` : S.narzedzie === 'strefa' && S.strefa === 'wyczysc' ? 'wyczysc' : S.narzedzie;
    $('podpowiedz').textContent = (PODPOWIEDZI[k] || '') + (S.narzedzie === 'droga' ? PODPOWIEDZ_POZIOMOW : '');
  }
  function pokazStan(t, blad = false) {
    S.komunikat = t; S.blad = blad;
    const L = liczbyMiasta(miasto);
    const el = $('stan');
    el.innerHTML = '';
    const a = document.createElement('span');
    a.textContent = t;
    if (blad) a.className = 'blad';
    el.append(a, document.createTextNode(` · drogi ${L.drogiKm} km · strefy ${L.strefy} · budynki ${L.budynki}`));
  }
  function ustawNarzedzie(n, opcje = {}) {
    S.narzedzie = n;
    Object.assign(S, opcje);
    S.start = null; S.koniec = null; S.slad = null; S.wcisk = null;
    for (const b of document.querySelectorAll('#g-klasa button')) b.classList.toggle('wl', b.dataset.klasa === S.klasa && (n === 'droga' || n === 'klasa'));
    for (const b of document.querySelectorAll('#g-ksztalt button')) b.classList.toggle('wl', n === 'droga' && b.dataset.ksztalt === S.ksztalt);
    for (const b of document.querySelectorAll('#g-rondo button')) b.classList.toggle('wl', n === 'rondo' && b.dataset.rondo === S.rondo);
    for (const b of document.querySelectorAll('#g-strefa button')) b.classList.toggle('wl', n === 'strefa' && b.dataset.strefa === S.strefa);
    $('n-klasa').classList.toggle('wl', n === 'klasa');
    $('n-buldozer').classList.toggle('wl', n === 'buldozer');
    $('w-przesun').classList.toggle('wl', n === 'widok');
    $('n-siatka').classList.toggle('wl', S.siatka);
    siatka3D.pokaz(S.siatka && (n === 'droga' || n === 'rondo'));
    kom3D.pokaz(n === 'droga' || n === 'rondo' || n === 'strefa');
    nakl.pokazStrefy(false);
    pokazPodpowiedz();
    // poziomy dróg: przyciski poziomu aktywne przy narzędziu drogi; kursor na płaszczyźnie poziomu narzędzia
    pokazPoziom();
    $('g-poziom')?.classList.toggle('nieaktywne', n !== 'droga');
    if (S.mysz) S.kursor = gruntPod(S.mysz[0], S.mysz[1], zKursora());
    odswiezPodglad();
  }
  for (const b of document.querySelectorAll('#g-klasa button')) b.addEventListener('click', (e) => { ustawNarzedzie(S.narzedzie === 'klasa' ? 'klasa' : 'droga', { klasa: b.dataset.klasa }); e.currentTarget.blur(); });
  for (const b of document.querySelectorAll('#g-ksztalt button')) b.addEventListener('click', (e) => { ustawNarzedzie('droga', { ksztalt: b.dataset.ksztalt }); e.currentTarget.blur(); });
  for (const b of document.querySelectorAll('#g-rondo button')) b.addEventListener('click', (e) => { ustawNarzedzie('rondo', { rondo: b.dataset.rondo }); e.currentTarget.blur(); });
  for (const b of document.querySelectorAll('#g-strefa button')) b.addEventListener('click', (e) => { ustawNarzedzie('strefa', { strefa: b.dataset.strefa }); e.currentTarget.blur(); });
  $('n-klasa').addEventListener('click', (e) => { ustawNarzedzie('klasa'); e.currentTarget.blur(); });
  $('n-buldozer').addEventListener('click', (e) => { ustawNarzedzie('buldozer'); e.currentTarget.blur(); });
  $('n-cofnij').addEventListener('click', (e) => { polecenie({ typ: 'cofnij' }).then(() => odswiezPodglad()); e.currentTarget.blur(); });
  $('w-pora').addEventListener('click', (e) => { ustawPore(S.pora === 'noc' ? 'dzien' : 'noc'); e.currentTarget.blur(); });
  /** Przycisk „Budynki z bliska: nowe / dawne” — porównanie modelu „z bliska” ze skorupą (dawne = zawsze skorupa). */
  function ustawBliska(tryb) {
    const t = budynki ? budynki.ustawTrybBliska(tryb) : 'dawne';
    $('w-bliska').textContent = `Budynki z bliska: ${t}`;
    $('w-bliska').classList.toggle('wl', t === 'nowe');
    S.cienKlatki = Math.max(S.cienKlatki, 1);
    return t;
  }
  function ustawBloomDzien(tryb) {
    S.bloomDzien = tryb === 'slabszy' ? 'slabszy' : 'gra';
    $('w-bloom').textContent = `Bloom w dzień: ${S.bloomDzien === 'slabszy' ? 'słabszy' : 'jak w grze'}`;
    $('w-bloom').classList.toggle('wl', S.bloomDzien === 'slabszy');
    progBloomu();
    return S.bloomDzien;
  }
  $('w-bloom').addEventListener('click', (e) => { ustawBloomDzien(S.bloomDzien === 'slabszy' ? 'gra' : 'slabszy'); e.currentTarget.blur(); });
  $('w-bliska').addEventListener('click', (e) => { ustawBliska(budynki && budynki.stats().bliska.tryb === 'nowe' ? 'dawne' : 'nowe'); e.currentTarget.blur(); });
  $('w-cytadela').addEventListener('click', (e) => {
    // kadr nad cytadelą, środek 150 m wstecz od niej (za obrotem kamery — wieża nie zasłania środka ekranu)
    const f = przod();
    widok.x = miasto.stan.cytadela.x - f[0] * 150; widok.y = miasto.stan.cytadela.y - f[1] * 150; widok.zoom = ZOOM.start;
    ustawKamere(); e.currentTarget.blur();
  });
  $('w-przesun').addEventListener('click', (e) => { ustawNarzedzie('widok'); e.currentTarget.blur(); });
  $('w-obrot-l').addEventListener('click', (e) => { obroc(-1); e.currentTarget.blur(); });
  $('w-obrot-p').addEventListener('click', (e) => { obroc(1); e.currentTarget.blur(); });
  $('n-siatka').addEventListener('click', (e) => { S.siatka = !S.siatka; ustawNarzedzie(S.narzedzie); e.currentTarget.blur(); });
  /** POZIOMY DRÓG: poziom narzędzia drogi o `d` (M / N, przyciski) — koniec odcinka przy kursorze; kursor na nowej płaszczyźnie. */
  function zmienPoziom(d) {
    S.poziom = ogranicz(S.poziom + d, POZIOMY.min, POZIOMY.max);
    pokazPoziom();
    if (S.mysz) S.kursor = gruntPod(S.mysz[0], S.mysz[1], zKursora());
    odswiezPodglad();
    return S.poziom;
  }
  function pokazPoziom() {
    const p = S.poziom, el = $('p-poziom');
    if (el) el.textContent = p === 0 ? 'grunt' : p > 0 ? `most +${p} (${zPoziomu(p)} m)` : `tunel −${-p} (${-zPoziomu(p)} m)`;
    $('p-wyzej')?.toggleAttribute('disabled', p >= POZIOMY.max);
    $('p-nizej')?.toggleAttribute('disabled', p <= POZIOMY.min);
  }
  $('p-wyzej')?.addEventListener('click', (e) => { if (S.narzedzie !== 'droga') ustawNarzedzie('droga'); zmienPoziom(1); e.currentTarget.blur(); });
  $('p-nizej')?.addEventListener('click', (e) => { if (S.narzedzie !== 'droga') ustawNarzedzie('droga'); zmienPoziom(-1); e.currentTarget.blur(); });

  // ------------------------------------------------------------------------------------------------ podgląd narzędzia

  /**
   * Przyciągnięcie kursora (koniec drogi): węzeł / krawędź sieci (promienie rosną przy oddaleniu, min. 14 px), potem
   * węzeł siatki — dla drogi prostej z blokadą kierunku od początku (osie siatki i przekątne 45°).
   */
  function przyciagnietyKursor() {
    if (!S.kursor) return null;
    const px = 14 / widok.zoom;
    const prosta = S.narzedzie === 'droga' && S.ksztalt === 'prosta' && S.start;
    const opcje = {
      start: prosta ? [S.start.x, S.start.y] : null, siatka: S.siatka ? miasto.stan.siatka : null,
      wezel: Math.max(22, px), krawedz: Math.max(14, px * 0.8),
      prowadnice: S.narzedzie === 'droga' ? S.klasa : null, progProwadnicy: Math.max(12, px)
    };
    // POZIOMY DRÓG: przyciąganie tylko do węzłów i dróg na poziomie narzędzia (bez poziomów w mieście — cały stan)
    const naPoziomie = (p, kursor) => {
      const w = widokNaWysokosci(miasto.stan, zPoziomu(p));
      const c = celPunktu(w, kursor, opcje);
      c.poziom = p; c.widok = w;
      return c;
    };
    let c = naPoziomie(S.narzedzie === 'droga' ? S.poziom : 0, S.kursor);
    // początek drogi bierze poziom drogi, do której się przyczepia: bez węzła i drogi na poziomie narzędzia — droga
    // widoczna pod kursorem na innym pełnym poziomie
    if (S.narzedzie === 'droga' && !S.start && S.mysz && S.promien && maPoziomy(miasto.stan) && c.wezel === undefined && c.krawedz === undefined && !c.naroznik) {
      const gora = drogiPodPromieniem(miasto.stan, S.promien.slice(0, 3), S.promien.slice(3))[0];
      const p = gora ? poziomZ(gora.z) : null;
      if (p !== null && p !== S.poziom && p >= POZIOMY.min && p <= POZIOMY.max) {
        const k = gruntPod(S.mysz[0], S.mysz[1], Math.max(0, zPoziomu(p)));
        gruntPod(S.mysz[0], S.mysz[1], zKursora());
        const c2 = k ? naPoziomie(p, k) : null;
        if (c2 && (c2.wezel !== undefined || c2.krawedz !== undefined || c2.naroznik)) c = c2;
      }
    }
    return c;
  }
  /** Zapis poziomu w etykiecie: 0, +1, −1. */
  const opisPoziomu = (p) => (p > 0 ? `+${p}` : p < 0 ? `−${-p}` : '0');
  const proc = (v) => `${(Math.round(v * 1000) / 10).toString().replace('.', ',')}%`;
  /** Klasy dróg przy punkcie przyciągnięcia (skrzyżowanie albo środek drogi) — kikut pochylni; null — wolny koniec. */
  function klasyPrzy(c) {
    if (!c) return null;
    if (c.wezel !== undefined) { const adj = sasiedztwoStanu(miasto.stan)[c.wezel]; return adj && adj.length >= 2 ? [S.klasa, ...adj.map((e) => miasto.stan.krawedzie[e].klasa)] : null; }
    if (c.krawedz !== undefined && c.widok) return [S.klasa, c.widok.krawedzie[c.krawedz].klasa];
    return null;
  }
  /**
   * POZIOMY DRÓG w podglądzie: łamana z wysokością rysunku (tunel — na gruncie), opis przy kursorze (poziom, pochylnia
   * w %), za stroma — blokada z najkrótszą długością (z płaskim kikutem przy skrzyżowaniu w gruncie, jak moduł).
   */
  function poziomPodgladu(p, cKonca) {
    const z0 = zPoziomu(S.start ? S.start.poziom || 0 : S.poziom), z1 = zPoziomu(S.poziom);
    let L = 0;
    for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    let s0 = 0, s1 = 0;
    if (z0 !== z1) {
      const kA = z0 === 0 ? klasyPrzy(S.start) : null, kB = z1 === 0 ? klasyPrzy(cKonca) : null;
      if (kA) s0 = dlugoscKikuta(kA);
      if (kB) s1 = dlugoscKikuta(kB);
    }
    const dz = Math.abs(z1 - z0), potrzeba = s0 + s1 + Math.ceil(dz / nachylenieKlasy(S.klasa));
    const zs = zLamanej(p, z0, z1, s0, s1);
    const stromo = dz > 0 && L < potrzeba - 0.5;
    let opis = '';
    if (dz > 0) opis = stromo ? ` · za stromo: potrzeba ≥ ${potrzeba} m (najwięcej ${proc(nachylenieKlasy(S.klasa))})` : ` · poziom ${opisPoziomu(S.start ? S.start.poziom || 0 : 0)} → ${opisPoziomu(S.poziom)} · pochylnia ${proc(dz / Math.max(1e-6, L - s0 - s1))}`;
    else if (S.poziom !== 0) opis = ` · poziom ${opisPoziomu(S.poziom)}`;
    return { p: p.map((q, i) => [q[0], q[1], Math.max(0, zs[i])]), opis, stromo };
  }
  /** Obrysy tuneli pod ziemią (na gruncie) — przy narzędziach dróg, żeby dało się do nich dowiązać i je zburzyć. */
  function obrysyTuneli(pasy) {
    const st = miasto.stan;
    if (!maPoziomy(st)) return;
    const R = rodzajeKrawedzi(st);
    st.krawedzie.forEach((k, i) => {
      if (R[i] !== 2) return;
      const A = st.wezly[k.a], B = st.wezly[k.b], w = polSzerokosci(k.klasa), g = Math.max(0.8, 1.6 / widok.zoom);
      pasy.push({ p: [[A.x, A.y], [B.x, B.y]], l0: w - g, l1: w, c: B_TUNEL }, { p: [[A.x, A.y], [B.x, B.y]], l0: -w, l1: -w + g, c: B_TUNEL });
    });
  }
  /** Środek ronda: skrzyżowanie w 40 m (moduł), inaczej węzeł siatki (gdy włączona). */
  function srodekRonda() {
    if (!S.kursor) return null;
    const st = miasto.stan;
    const w = najblizszyWezel(st, S.kursor[0], S.kursor[1], 40);
    if (w && sasiedztwoStanu(st)[w.id].length >= 3) return [st.wezly[w.id].x, st.wezly[w.id].y];
    return S.siatka ? wezelSiatki(st.siatka, S.kursor[0], S.kursor[1]) : [S.kursor[0], S.kursor[1]];
  }
  /** Punkt gruntu na ekranie [px]. */
  const naEkran = (x, y, z = 0) => { const v = new THREE.Vector3(x, y, z).project(kam); return [(v.x * 0.5 + 0.5) * innerWidth, (0.5 - v.y * 0.5) * innerHeight]; };
  /** Etykieta przy kursorze: tekst `t` w punkcie ekranu (albo ukryta). */
  function etykieta(t, ekranXY) {
    const el = $('dlugosc');
    if (!t || !ekranXY) { el.style.display = 'none'; return; }
    el.textContent = t;
    el.style.display = 'block';
    el.style.left = `${ekranXY[0] + 16}px`;
    el.style.top = `${ekranXY[1] + 14}px`;
  }
  /** Etykieta długości drogi przy kursorze (oczka siatki i metry, blokada kierunku) albo odstępu standardowego. */
  function pokazDlugosc(c, ekranXY) {
    if (!c || S.narzedzie !== 'droga' || S.ksztalt === 'krzywa' || !ekranXY) { etykieta(null); return; }
    if (!S.start) { etykieta(c.prowadnica ? `odstęp standardowy · ${c.prowadnica.oczka} oczek · ${c.prowadnica.odstep} m${S.opisPoziomu || ''}` : S.opisPoziomu ? S.opisPoziomu.slice(3) : null, ekranXY); return; }
    const L = Math.hypot(c.x - S.start.x, c.y - S.start.y);
    if (L < 1) { etykieta(null); return; }
    const oczka = L / miasto.stan.siatka.oczko;
    etykieta(`${Math.abs(oczka - Math.round(oczka)) < 0.02 ? Math.round(oczka) : oczka.toFixed(1)} oczek · ${Math.round(L)} m${c.blokada === 'os' ? ' · oś' : c.blokada === 'skos' ? ' · 45°' : ''}${S.opisPoziomu || ''}`, ekranXY);
  }
  function lamanaPodgladu() {
    const c = przyciagnietyKursor();
    if (!c || !S.start) return null;
    if (S.ksztalt === 'luk') {
      if (!S.koniec) return [[S.start.x, S.start.y], [c.x, c.y]];
      return lamanaDrogi('luk', [[S.start.x, S.start.y], [S.kursor[0], S.kursor[1]], [S.koniec.x, S.koniec.y]]);
    }
    return [[S.start.x, S.start.y], [c.x, c.y]];
  }
  /** Odcinki dróg (łańcuch pod kursorem) jako łamane — podgląd buldożera i zmiany klasy. */
  function lancuchPodKursorem() {
    if (!S.kursor) return null;
    // POZIOMY DRÓG: droga wskazana promieniem kursora — widoczna na wierzchu (most nad drogą), Shift — następna niżej
    // (droga pod mostem, tunel); bez poziomów w mieście — jak dotąd (najbliższa krawędź gruntu)
    let id = -1;
    S.wskazana = null;
    if (maPoziomy(miasto.stan) && S.promien) {
      const lista = drogiPodPromieniem(miasto.stan, S.promien.slice(0, 3), S.promien.slice(3));
      const h = lista[S.nizej && lista.length > 1 ? 1 : 0];
      if (h) { id = h.id; S.wskazana = h; }
    }
    if (id < 0) {
      const k = najblizszaKrawedz(miasto.stan, S.kursor[0], S.kursor[1], Math.max(40, 18 / widok.zoom));
      if (!k) return null;
      id = k.id;
    }
    const kr = miasto.stan.krawedzie[id];
    const ids = kr.pierscien && kr.pierscien !== 'cytadela' ? miasto.stan.krawedzie.map((q, i) => (q.pierscien === kr.pierscien ? i : -1)).filter((i) => i >= 0) : lancuchKrawedzi(miasto.stan, id);
    return ids.map((i) => { const q = miasto.stan.krawedzie[i], A = miasto.stan.wezly[q.a], B = miasto.stan.wezly[q.b]; return { p: [[A.x, A.y, Math.max(0, zW(A))], [B.x, B.y, Math.max(0, zW(B))]], w: polSzerokosci(q.klasa) + 2, chroniona: !!q.chroniona || (S.narzedzie === 'klasa' && !!q.pierscien) }; });
  }
  /** Polecenie buldożera / zmiany klasy w miejscu wskazanej drogi (z wysokością przy poziomach). */
  function wskazanie() {
    lancuchPodKursorem();
    const w = S.wskazana;
    return w ? { x: w.x, y: w.y, z: w.z } : { x: S.kursor[0], y: S.kursor[1] };
  }
  function odswiezPodglad() {
    const drogi = [], znaczniki = [], pasy = [], elipsy = [], wielokaty = [];
    const st = miasto.stan;
    if (S.narzedzie === 'droga') {
      const c = przyciagnietyKursor();
      // prowadnice odstępu standardowego przy kursorze (pierwszy punkt drogi): cienkie linie, przyciągnięta — mocniej
      if (S.kursor && !S.start) {
        for (const p of prowadniceOdstepu(st, S.kursor[0], S.kursor[1], S.klasa, { zasieg: Math.max(70, 60 / widok.zoom), dl: Math.max(300, 260 / widok.zoom) }).slice(0, 2)) {
          const tu = c && c.prowadnica && Math.abs((c.x - p.G[0]) * -p.d[1] + (c.y - p.G[1]) * p.d[0]) < 0.05;
          drogi.push({ p: [p.A, p.B], w: Math.max(0.7, (tu ? 1.6 : 0.9) / widok.zoom), c: tu ? B_PROWADNICA_TU : B_PROWADNICA });
        }
      }
      // poziomy dróg: znaczniki i podgląd na wysokości poziomu (tunel — na gruncie), opis pochylni przy kursorze
      const zc = c ? Math.max(0, zPoziomu(c.poziom || 0)) : 0;
      if (c && (c.wezel !== undefined || c.krawedz !== undefined)) znaczniki.push({ x: c.x, y: c.y, z: zc, r: Math.max(10, 9 / widok.zoom), c: B_ZNACZNIK });
      else if (c && c.prowadnica) znaczniki.push({ x: c.x, y: c.y, z: zc, r: Math.max(7, 7 / widok.zoom), c: B_PROWADNICA_TU });
      else if (c && c.siatka) znaczniki.push({ x: c.x, y: c.y, z: zc, r: Math.max(5, 5 / widok.zoom), c: B_SIATKA });
      let pz = null;
      if (S.ksztalt === 'krzywa' && S.slad && S.slad.length > 1) pz = poziomPodgladu(S.slad, c);
      else { const p = lamanaPodgladu(); if (p) pz = poziomPodgladu(p, c); }
      S.opisPoziomu = pz ? pz.opis : c && c.poziom ? ` · poziom ${opisPoziomu(c.poziom)}` : '';
      pokazDlugosc(c, c ? naEkran(c.x, c.y, zc) : null);
      if (pz) drogi.push({ p: pz.p, w: polSzerokosci(S.klasa), c: pz.stromo ? B_BLAD : B_DROGA });
      if (S.start) znaczniki.push({ x: S.start.x, y: S.start.y, z: Math.max(0, zPoziomu(S.start.poziom || 0)), r: Math.max(8, 7 / widok.zoom), c: B_DROGA });
      if (S.koniec) znaczniki.push({ x: S.koniec.x, y: S.koniec.y, z: Math.max(0, zPoziomu(S.koniec.poziom || 0)), r: Math.max(8, 7 / widok.zoom), c: B_DROGA });
    } else if (S.narzedzie === 'rondo' && S.kursor) {
      const [cx, cy] = srodekRonda();
      const [a, b] = S.rondo === 'elipsa' ? RONDA_BUDOWY.elipsa : [RONDA_BUDOWY.kolo, RONDA_BUDOWY.kolo];
      elipsy.push({ x: cx, y: cy, a, b, obrot: 0, w: polSzerokosci(RONDA_BUDOWY.klasa), c: B_DROGA });
    } else if (S.narzedzie === 'strefa' && S.kursor) {
      // komórki, które obejmie klik (wylanie) albo przeciągnięcie (prostokąt od komórki wciśnięcia do kursora)
      const typ = S.strefa === 'wyczysc' ? null : S.strefa;
      const barwa = typ ? [...STREFY_BUDOWY[typ].barwa, 0.55] : [1.0, 0.35, 0.25, 0.45];
      const lista = S.wcisk && S.wcisk.prostokat ? komorkiPolecenia(miasto, S.wcisk.x, S.wcisk.y, S.kursor[0], S.kursor[1]) : komorkiPolecenia(miasto, S.kursor[0], S.kursor[1]);
      if (lista) for (const q of lista) wielokaty.push({ p: q.wiel, c: barwa });
      const ek = naEkran(S.kursor[0], S.kursor[1]);
      if (!lista) etykieta('poza komórkami', ek);
      else {
        const zmiana = lista.filter((q) => q.typ !== typ).length;
        // przemysł stoi na halach od 112 m głębokości — płytsza strefa zostanie pusta (do czasu małych hal)
        const rzedy = lista.reduce((m, q) => Math.max(m, q.j + 1), 0);
        const plytko = typ === 'przemyslowa' && rzedy < 5 ? ' · za płytko dla hal (od 5 rzędów)' : '';
        etykieta(`${S.wcisk && S.wcisk.prostokat ? 'prostokąt' : 'wylanie'} · ${lista.length} ${komorekSlowo(lista.length)}${zmiana < lista.length ? ` (zmiana ${zmiana})` : ''}${plytko}`, ek);
      }
    } else if ((S.narzedzie === 'buldozer' || S.narzedzie === 'klasa') && S.kursor) {
      const l = lancuchPodKursorem();
      if (l) for (const d of l) drogi.push({ p: d.p, w: d.w, c: d.chroniona ? B_BLAD : S.narzedzie === 'buldozer' ? B_BULDOZER : B_DROGA });
    }
    if (S.narzedzie === 'droga' || S.narzedzie === 'buldozer' || S.narzedzie === 'klasa') obrysyTuneli(pasy);
    if (S.narzedzie !== 'droga' && !(S.narzedzie === 'strefa' && S.kursor)) etykieta(null);
    nakl.ustawPodglad({ drogi, znaczniki, pasy, elipsy, wielokaty });
  }

  // ------------------------------------------------------------------------------------------------ wejście

  const kanwa = renderer.domElement;
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plaszcz = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), pkt = new THREE.Vector3();
  /** Punkt płaszczyzny z = `z` pod pikselem (px, py); promień kursora zostaje w `S.promien` (wskazanie mostów). */
  const gruntPod = (px, py, z = 0) => {
    ndc.set((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2);
    ray.setFromCamera(ndc, kam);
    const o = ray.ray.origin, d = ray.ray.direction;
    S.promien = [o.x, o.y, o.z, d.x, d.y, d.z];
    plaszcz.constant = -z;
    return ray.ray.intersectPlane(plaszcz, pkt) ? [pkt.x, pkt.y] : null;
  };
  /** Wysokość płaszczyzny kursora: przy narzędziu drogi — poziom (most nad gruntem; tunel — na gruncie, gdzie jego obrys). */
  const zKursora = () => (S.narzedzie === 'droga' ? Math.max(0, zPoziomu(S.poziom)) : 0);
  let ciag = null;
  kanwa.addEventListener('contextmenu', (e) => e.preventDefault());
  kanwa.addEventListener('pointerdown', (e) => {
    S.mysz = [e.clientX, e.clientY];
    S.nizej = e.shiftKey;
    S.kursor = gruntPod(e.clientX, e.clientY, zKursora());
    const przesuw = e.button === 1 || e.button === 2 || (e.button === 0 && S.narzedzie === 'widok');
    if (przesuw) { ciag = { x: e.clientX, y: e.clientY, id: e.pointerId, ruch: 0, przycisk: e.button }; kanwa.setPointerCapture(e.pointerId); kanwa.classList.add('ciagnie'); return; }
    if (e.button !== 0 || !S.kursor || S.zajety) return;
    kanwa.setPointerCapture(e.pointerId);
    S.ekranWcisk = [e.clientX, e.clientY];
    akcjaWcisniecia();
  });
  kanwa.addEventListener('pointermove', (e) => {
    S.mysz = [e.clientX, e.clientY];
    S.nizej = e.shiftKey;
    S.kursor = gruntPod(e.clientX, e.clientY, zKursora());
    if (ciag && e.pointerId === ciag.id) {
      const dx = e.clientX - ciag.x, dy = e.clientY - ciag.y;
      ciag.x = e.clientX; ciag.y = e.clientY; ciag.ruch += Math.abs(dx) + Math.abs(dy);
      const r = prawo(), f = przod(), c = Math.cos(widok.pochylenie * DEG);
      widok.x += (-r[0] * dx + f[0] * dy / c) / widok.zoom;
      widok.y += (-r[1] * dx + f[1] * dy / c) / widok.zoom;
      ustawKamere();
      return;
    }
    if (S.slad && S.kursor) {
      const o = S.slad[S.slad.length - 1];
      if (!o || Math.hypot(S.kursor[0] - o[0], S.kursor[1] - o[1]) > Math.max(4, 3 / widok.zoom)) S.slad.push([S.kursor[0], S.kursor[1]]);
    }
    // strefa: przeciągnięcie dalej niż kilka pikseli — prostokąt komórek zamiast wylania
    if (S.wcisk && S.ekranWcisk && Math.hypot(e.clientX - S.ekranWcisk[0], e.clientY - S.ekranWcisk[1]) > 6) S.wcisk.prostokat = true;
    odswiezPodglad();
  });
  const koniec = (e) => {
    if (ciag && e.pointerId === ciag.id) {
      // PPM bez przesuwu — koniec ciągu drogi / anulowanie
      if (ciag.przycisk === 2 && ciag.ruch < 4) { S.start = null; S.koniec = null; S.slad = null; odswiezPodglad(); }
      ciag = null; kanwa.classList.remove('ciagnie');
      return;
    }
    if (e.button === 0) akcjaPuszczenia();
  };
  kanwa.addEventListener('pointerup', koniec);
  kanwa.addEventListener('pointercancel', (e) => { if (ciag && e.pointerId === ciag.id) { ciag = null; kanwa.classList.remove('ciagnie'); } S.slad = null; S.wcisk = null; odswiezPodglad(); });
  kanwa.addEventListener('pointerleave', () => { if (!S.slad && !S.wcisk) { S.kursor = null; S.mysz = null; odswiezPodglad(); } });
  kanwa.addEventListener('wheel', (e) => {
    e.preventDefault();
    const przed = gruntPod(e.clientX, e.clientY);
    widok.zoom = ogranicz(widok.zoom * Math.exp(-e.deltaY * 0.0015), ZOOM.min, ZOOM.max);
    ustawKamere();
    const po = gruntPod(e.clientX, e.clientY);
    if (przed && po) { widok.x += przed[0] - po[0]; widok.y += przed[1] - po[1]; ustawKamere(); }
    odswiezPodglad();
  }, { passive: false });

  function akcjaWcisniecia() {
    const c = przyciagnietyKursor();
    if (S.narzedzie === 'droga') {
      // poziomy dróg: początek bierze poziom drogi, do której się przyczepia (narzędzie przechodzi na ten poziom)
      const naPoczatek = () => { if (c.poziom !== S.poziom) zmienPoziom(c.poziom - S.poziom); };
      if (S.ksztalt === 'krzywa') { S.slad = [[c.x, c.y]]; S.start = c; naPoczatek(); return; }
      if (!S.start) { S.start = c; naPoczatek(); odswiezPodglad(); return; }
      if (S.ksztalt === 'luk' && !S.koniec) { S.koniec = c; odswiezPodglad(); return; }
      const punkty = S.ksztalt === 'luk' ? [[S.start.x, S.start.y], [S.kursor[0], S.kursor[1]], [S.koniec.x, S.koniec.y]] : [[S.start.x, S.start.y], [c.x, c.y]];
      const nast = S.ksztalt === 'luk' ? S.koniec : c;
      nast.poziom = S.poziom;
      const pz = (S.start.poziom || 0) || S.poziom ? { poziomy: [S.start.poziom || 0, S.poziom] } : {};
      polecenie({ typ: 'droga', ksztalt: S.ksztalt, punkty, klasa: S.klasa, dokladnie: S.siatka, ...pz }).then((r) => {
        if (r.ok) { S.start = nast; S.koniec = null; }
        odswiezPodglad();
      });
    } else if (S.narzedzie === 'rondo') {
      const [rx, ry] = srodekRonda();
      polecenie({ typ: 'rondo', x: rx, y: ry, ksztalt: S.rondo }).then(() => odswiezPodglad());
    } else if (S.narzedzie === 'strefa') {
      S.wcisk = { x: S.kursor[0], y: S.kursor[1], prostokat: false };
      odswiezPodglad();
    } else if (S.narzedzie === 'buldozer') {
      polecenie({ typ: 'usun', ...wskazanie() }).then(() => odswiezPodglad());
    } else if (S.narzedzie === 'klasa') {
      polecenie({ typ: 'klasa', ...wskazanie(), klasa: S.klasa }).then(() => odswiezPodglad());
    }
  }
  function akcjaPuszczenia() {
    if (S.narzedzie === 'droga' && S.ksztalt === 'krzywa' && S.slad) {
      const slad = S.slad;
      S.slad = null;
      const c = przyciagnietyKursor();
      if (c) slad.push([c.x, c.y]);
      const pz = (S.start?.poziom || 0) || S.poziom ? { poziomy: [S.start?.poziom || 0, S.poziom] } : {};
      if (slad.length >= 2) polecenie({ typ: 'droga', ksztalt: 'krzywa', punkty: slad, klasa: S.klasa, dokladnie: S.siatka, ...pz }).then(() => { S.start = null; odswiezPodglad(); });
      else { S.start = null; odswiezPodglad(); }
    } else if (S.narzedzie === 'strefa' && S.wcisk) {
      const w = S.wcisk;
      S.wcisk = null;
      const strefa = S.strefa === 'wyczysc' ? null : S.strefa;
      const p = w.prostokat && S.kursor
        ? { typ: 'prostokat', x0: w.x, y0: w.y, x1: S.kursor[0], y1: S.kursor[1], strefa }
        : { typ: 'wylej', x: w.x, y: w.y, strefa };
      polecenie(p).then(() => odswiezPodglad());
    }
  }
  const trzymane = new Set();
  window.addEventListener('keydown', (e) => {
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); polecenie({ typ: 'cofnij' }).then(() => odswiezPodglad()); return; }
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key === SKROTY_POZIOMU.nizejWskaz && !S.nizej) { S.nizej = true; odswiezPodglad(); }
    if (e.code === 'Escape') { if (S.start || S.slad || S.wcisk) { S.start = null; S.koniec = null; S.slad = null; S.wcisk = null; odswiezPodglad(); } else ustawNarzedzie('widok'); }
    else if (e.code === SKROTY_POZIOMU.wyzej || e.code === SKROTY_POZIOMU.nizej) zmienPoziom(e.code === SKROTY_POZIOMU.wyzej ? 1 : -1);
    else if (e.code === SKROTY_POZIOMU.pora && !e.repeat) ustawPore(S.pora === 'noc' ? 'dzien' : 'noc');
    else if (e.code === 'KeyQ' && !e.repeat) obroc(-1);
    else if (e.code === 'KeyE' && !e.repeat) obroc(1);
    else if (e.code === 'Home') $('w-cytadela').click();
    else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) { trzymane.add(e.code); e.preventDefault(); }
  });
  window.addEventListener('keyup', (e) => { trzymane.delete(e.code); if (e.key === SKROTY_POZIOMU.nizejWskaz && S.nizej) { S.nizej = false; odswiezPodglad(); } });
  window.addEventListener('blur', () => trzymane.clear());
  window.addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); ustawKamere(); });

  // ------------------------------------------------------------------------------------------------ klatka

  let tPop = NaN;
  function klatka() {
    try {
      const t = performance.now();
      const dt = Number.isFinite(tPop) ? Math.min(0.1, (t - tPop) / 1000) : 0;
      tPop = t;
      if (obrot) {
        // obrót co 90°: wygładzony kurs wokół środka ekranu; punkt gruntu pod kursorem myszy liczy się od nowa
        const u = Math.min(1, (t - obrot.t0) / (OBROT_S * 1000)), s = u * u * (3 - 2 * u);
        widok.kurs = obrot.od + (obrot.do - obrot.od) * s;
        if (u >= 1) { widok.kurs = ((obrot.do % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI); obrot = null; }
        ustawKamere();
        if (S.mysz) { S.kursor = gruntPod(S.mysz[0], S.mysz[1], zKursora()); odswiezPodglad(); }
      }
      if (trzymane.size) {
        // przesuw względem ekranu (za obrotem): w górę ekranu — przód kamery na gruncie
        let ax = 0, ay = 0;
        if (trzymane.has('ArrowUp') || trzymane.has('KeyW')) ay += 1;
        if (trzymane.has('ArrowDown') || trzymane.has('KeyS')) ay -= 1;
        if (trzymane.has('ArrowRight') || trzymane.has('KeyD')) ax += 1;
        if (trzymane.has('ArrowLeft') || trzymane.has('KeyA')) ax -= 1;
        const v = 700 / widok.zoom * dt, f = przod(), r = prawo();
        widok.x += (r[0] * ax + f[0] * ay) * v; widok.y += (r[1] * ax + f[1] * ay) * v;
        ustawKamere();
      }
      if (S.cienKlatki > 0) { S.cienKlatki--; slonce.shadow.needsUpdate = true; }
      const t1 = performance.now();
      pipeline.render();
      S.renderMs = performance.now() - t1;
      if (GPU_CZAS && !S.gpuCzyta) {
        S.gpuCzyta = true;
        renderer.resolveTimestampsAsync('render').then((r) => { if (Number.isFinite(r)) gpuR[gpuN++ % gpuR.length] = r; S.gpuCzyta = false; }, () => { S.gpuCzyta = false; });
      }
      S.klatki++;
      S.rysunki = renderer.info.render.drawCalls;
      S.trojkatyKlatki = renderer.info.render.triangles;
      for (let i = S.czekajacy.length - 1; i >= 0; i--) {
        if (--S.czekajacy[i].n > 0) continue;
        const ok = S.czekajacy[i].ok;
        S.czekajacy.splice(i, 1);
        renderer.backend.device.queue.onSubmittedWorkDone().then(ok, ok);
      }
    } catch (e) { zglos(`Klatka: ${e?.stack || e}`); renderer.setAnimationLoop(null); }
  }
  const czekajKlatek = (n = 1) => new Promise((ok) => S.czekajacy.push({ n: Math.max(1, n | 0), ok: () => ok(true) }));
  /**
   * Klatka od razu (bez czekania na rAF) i koniec pracy GPU — pomiar „od polecenia do gotowego obrazu” niezależny od
   * dławienia rAF w karcie w tle. AGENT: krok węzłów jak w pętli animacji three r183 (`Animation.update`: reset info,
   * `nodeFrame.update()`, `info.frame`) — bez niego pass sceny uznaje klatkę za narysowaną (pułapka 44) i obraz się nie
   * odświeża. Pole prywatne `renderer._nodes` — tylko ten pomiar strony dema.
   */
  async function klatkaWymuszona() {
    const nodes = renderer._nodes;
    if (nodes?.nodeFrame) {
      if (renderer.info.autoReset === true) renderer.info.reset();
      nodes.nodeFrame.update();
      renderer.info.frame = nodes.nodeFrame.frameId;
    }
    klatka();
    await renderer.backend.device.queue.onSubmittedWorkDone();
  }

  // — widok startowy i rozgrzewka (kompilacja w celu passa; pułapka 45): partie z licznikiem ≥ 2, nakładki widoczne
  ustawPore(S.pora);
  ustawKamere();
  kurtyna('kompilacja shaderów…');
  const tR = performance.now();
  scena.updateMatrixWorld(true);
  const przywrocBud = budynki ? budynki.wymusInstancje() : null;
  const przywrocNakl = nakl.rozgrzewka();
  const przywrocKom = kom3D.rozgrzewka();
  // mosty i tunele: próbna składowa w kadrze startowym (warstwa „estakady” — pass cienia materiału gruntu)
  const przywrocMosty = mosty.rozgrzewka(-160, -600);
  siatka3D.pokaz(true);
  if (renderer.info.calls === 0) renderer.info.calls = 1;
  {
    const poprz = renderer.getRenderTarget();
    try { renderer.setRenderTarget(scenePass.renderTarget); await compileAsyncNaCelu(renderer, scena, kam); } finally { renderer.setRenderTarget(poprz); }
  }
  renderer.setAnimationLoop(klatka);
  await czekajKlatek(4);
  przywrocNakl();
  przywrocKom();
  przywrocMosty();
  if (przywrocBud) { przywrocBud(); S.cienKlatki = Math.max(S.cienKlatki, 2); await czekajKlatek(2); }
  const tRozgrzewki = performance.now() - tR;
  ustawNarzedzie('droga', { klasa: 'ulica', ksztalt: 'prosta' });
  pokazStan('Cytadela wylądowała — prowadź drogi od czterech bram (koniec krótkiego początku drogi przy każdej bramie).');

  // — hak narzędzi
  hak.wykonaj = (p) => polecenie(p);
  hak.setView = (v = {}) => {
    if (Number.isFinite(v.x)) widok.x = v.x;
    if (Number.isFinite(v.y)) widok.y = v.y;
    if (Number.isFinite(v.zoom)) widok.zoom = ogranicz(v.zoom, ZOOM.min, ZOOM.max);
    if (Number.isFinite(v.kurs)) { widok.kurs = v.kurs; obrot = null; }   // kierunek świata u góry ekranu [rad]
    if (v.pora) ustawPore(v.pora);
    ustawKamere(); odswiezPodglad();
    return true;
  };
  hak.obroc = (kier) => { obroc(kier < 0 ? -1 : 1); return true; };
  hak.bliska = (tryb) => ustawBliska(tryb);
  hak.bloomDzien = (tryb) => ustawBloomDzien(tryb);
  /** Pomiar (zrzuty A/B przy dowolnym zoomie): poziom budynków wymuszony — 'bliska' / 'skorupa', null — z zoomu; nowa mapa cienia. */
  hak.wymusPoziom = (v) => { const w = budynki ? budynki.wymusPoziomBliska(v) : null; S.cienKlatki = Math.max(S.cienKlatki, 2); return w; };
  /** Pomiar GPU (`?gpuCzas=1`): czyści pierścień czasów — stats().gpu opisuje klatki od tej chwili. */
  hak.gpuOdNowa = () => { gpuN = 0; return true; };
  hak.runFrames = (n = 1) => czekajKlatek(n);
  /** Poziom narzędzia drogi (mosty i tunele): bez argumentu — odczyt, liczba — ustawienie (POZIOMY.min…max). */
  hak.poziom = (p) => { if (Number.isInteger(p)) zmienPoziom(p - S.poziom); return S.poziom; };
  /** Wskazanie pod pikselem (px, py): drogi pod promieniem kursora od wierzchu (mosty nad drogami, tunele). */
  hak.wskaz = (px, py) => { gruntPod(px, py); return drogiPodPromieniem(miasto.stan, S.promien.slice(0, 3), S.promien.slice(3)); };
  hak.narzedzie = (n, opcje = {}) => { ustawNarzedzie(n, opcje); return true; };
  hak.zapisz = () => zapiszMiasto(miasto);
  hak.wczytaj = async (dane) => {
    // wczytanie: obraz od nowa ze stanu (wszystkie strefy jako dodane, wszystkie kawałki dróg brudne)
    const stareStrefy = [...budynkiStref.keys()];
    miasto = wczytajMiasto(dane);
    przebudujObraz({ kawalkiDrog: wszystkieKawalki, strefy: { dodane: miasto.stan.strefy.map((s) => s.klucz), usuniete: stareStrefy } });
    wszystkieKomorki();
    await czekajKlatek(2);
    return liczbyMiasta(miasto);
  };
  hak.ekran = naEkran;
  hak.stats = () => ({
    widok: { ...widok }, narzedzie: S.narzedzie, klasa: S.klasa, ksztalt: S.ksztalt, strefa: S.strefa, pora: S.pora, bloomDzien: S.bloomDzien || 'gra', progBloomu: +bloom.threshold.value.toFixed(2),
    poziom: S.poziom, mosty: mosty.stats(), miasto: liczbyMiasta(miasto), grunt: grunt.stats(), budynki: budynki ? budynki.stats() : null, nakladki: nakl.stats(), komorki: kom3D.stats(),
    czasy: { gruntStartMs: Math.round(tGruntuStart), budynkiMs: Math.round(S.budynkiMs || 0), rozgrzewkaMs: Math.round(tRozgrzewki), gotowyMs: Math.round(S.gotowyMs || 0), odStartuMs: Math.round(performance.now() - T_START) },
    klatka: { numer: S.klatki, rysunki: S.rysunki, trojkaty: S.trojkatyKlatki, renderCpuMs: +(S.renderMs || 0).toFixed(2) },
    pomiary: S.pomiary.slice(-30), komunikat: S.komunikat, blad: S.blad,
    pipelineSync: S.pipelineSync, pipelineSyncNazwy: S.pipelineSyncNazwy.slice(), pominiete: S.pominiete, uwagi: S.uwagi.slice(), bledy: S.bledy.slice(),
    okno: { szer: innerWidth, wys: innerHeight, dpr },
    gpu: GPU_CZAS ? (() => {
      const n = Math.min(gpuN, gpuR.length), a = Array.from(gpuR.subarray(0, n)).sort((x, y) => x - y);
      return { klatek: n, p50: n ? +a[Math.floor(n * 0.5)].toFixed(3) : null, p95: n ? +a[Math.min(n - 1, Math.floor(n * 0.95))].toFixed(3) : null };
    })() : null
  });
  hak.wnetrze = { renderer, scena, kam, grunt, budynki, nakl, cyt, mat, UG, bloom, get miasto() { return miasto; } };
  Object.defineProperty(hak, 'miasto', { get: () => miasto });
  S.odsloniete = true;
  $('kurtyna').classList.add('gotowe');
  S.gotowyMs = performance.now() - T_START;
  if (!hak.error) hak.ready = true;
}

main().catch((e) => zglos(`Start: ${e?.stack || e}`));
