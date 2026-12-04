// Grunt i drogi miasta — strona pokazu (WebGPU). Plan miasta (src/game/cityPlan/) → warstwa gruntu (gruntMiasta:
// jezdnie, chodniki, skrzyżowania, estakady autostrad z węzłem, kolej na estakadzie, kanał z mostami, płyty bloków) →
// obraz (src/3d/miasto/gruntMiasta3D.js: siatki w kawałkach, jeden materiał TSL). Rzut izometryczny (kamera
// ortograficzna pochylona), słońce z cieniem, post jak w grze: pass sceny (MSAA 4, HDR) → bloom gry → ACES → sRGB.
// Własny WebGPURenderer (demo, nie Core3D).
//
// Adres (jak mapa planu `dema/plan-miasta.html`): ?ziarno=417.3 &styl=neon|ziemski|monument &r=9 &morze=1|0 &kat=-37
// (kierunek ku morzu [°]) &rot=0.35 &stolica=1|0 &rzeka=1|0 — oraz:
//   ?kadr=centrum|wezel|skrzyzowanie   kadr startowy (domyślnie centrum: plac i kapitol, ~2,2 km)
//   ?noc=1                              noc (klawisz N, przycisk)
//   ?pochylenie=55                      pochylenie kamery od pionu [°]
//   ?zoom=<px na m>                     zoom startowy (bez — wg kadru)
//   ?panel=0                            bez przycisków (zrzuty)
//   ?plansza=1                          (strona złożona) plansza kształtów zamiast miasta: odosobnione strefy zabudowy
//                                       (`src/game/cityPlan/planszaStref.js`) z gruntem i zabudową po obrysie
// Sterowanie: przeciąganie — przesuw, kółko — zoom do kursora, 1 / 2 / 3 — kadry, N — dzień / noc.
// Hak narzędzi: window.__drogi = { ready, error, setView({ kadr, pora, zoom, x, y }), runFrames(n), stats() }.
import * as THREE from 'three/webgpu';
import { dot, float, fract, max, nodeObject, pass, screenCoordinate, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { BloomGry, hdrBezpieczny } from '../src/3d/tsl/postGry.js';
import { acesGry, linearDoSrgb } from '../src/3d/tsl/kolorGry.js';
import { BLOOM_DEFAULTS } from '../src/3d/bloomConfig.js';
import { compileAsyncNaCelu } from '../src/3d/rozgrzewka.js';
import { planMiasta } from '../src/game/cityPlan/planMiasta.js';
import { gruntMiasta } from '../src/game/cityPlan/grunt/gruntMiasta.js';
import { RODZAJE } from '../src/game/cityPlan/grunt/przekroje.js';
import { strefyPlanszy, gruntPlanszy, kadrStrefy } from '../src/game/cityPlan/planszaStref.js';
import { ukladPlanszy } from './budynki-miasta/uklad.js';
import { utworzMaterialGruntu, zbudujSiatkiGruntu } from '../src/3d/miasto/gruntMiasta3D.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { utworzScene } from './statki-3d/obraz/scena.js';
import { utworzMaterialy } from './budynki-miasta/material.js';
import { zbudujMiasto } from './budynki-miasta/miasto.js';

const $ = (id) => document.getElementById(id);
const P = new URLSearchParams(location.search);
const liczba = (k, d) => (P.has(k) && Number.isFinite(Number(P.get(k))) ? Number(P.get(k)) : d);
const ogranicz = (v, a, b) => (v < a ? a : v > b ? b : v);
const DEG = Math.PI / 180;

/**
 * Tryb RAZEM (`dema/miasto-razem.html`, albo `?osiedla=1`): grunt i drogi + osiedla z brył (dema/budynki-miasta/,
 * `zbudujMiasto` z planem — zabudowa tylko na oczkach „zabudowa”), scena dema statków (słońce, wypełnienie, mapa
 * otoczenia — jak strona budynków), kamera pochylona 40° z północą u góry (jak gra). Przełączniki zestawów strony
 * budynków przechodzą bez zmian: `?zestaw=neon|terra|mars|zlom`, `?lz=1`, `?ccg=1|2`, `?okno=<m>`.
 */
const RAZEM = window.__MIASTO_RAZEM === true || P.get('osiedla') === '1';
const MODELE = Object.keys(import.meta.glob('./budynki-miasta/modele/*.glb')).map((k) => k.replace(/^.*\//, '').replace(/\.glb$/, '')).sort();
/**
 * PLANSZA KSZTAŁTÓW (`?plansza=1` na stronie złożonej; panel: „Widok”): zamiast miasta odosobnione strefy zabudowy —
 * koło, elipsa, prostokąt z łukiem ronda, klin, L, wklęsły wielokąt, wycinek pierścienia, prostokąt z otworem, pełny
 * blok (`planszaStref.js`); grunt `gruntPlanszy` (płyta, chodnik i krawężnik po obrysie), zabudowa `ukladPlanszy`
 * (`zabudujStrefe` → `lz` / `ccg`). Kadry: cała plansza i strefy z bliska.
 */
const PLANSZA = RAZEM && P.get('plansza') === '1';
const STREFY_PLANSZY = PLANSZA ? strefyPlanszy() : null;
const KADRY_PLANSZY = [['plansza', 'Plansza', 'Wszystkie strefy'], ['luk', 'Łuk ronda', 'Prostokąt z kątem prostym i łukiem elipsy ronda'], ['kolo', 'Koło'], ['elipsa', 'Elipsa'], ['klin', 'Klin'], ['L', 'L'], ['wklesly', 'Wklęsły'], ['wycinek', 'Wycinek pierścienia'], ['otwor', 'Z otworem']];
const KADRY = PLANSZA ? KADRY_PLANSZY.map((k) => k[0]) : RAZEM ? ['centrum', 'arteria', 'wezel', 'nabrzeze', 'skrzyzowanie', 'rondo'] : ['centrum', 'wezel', 'skrzyzowanie'];
if (PLANSZA) {
  // przyciski kadrów planszy zamiast kadrów miasta (przed przyciskiem pory)
  const panel = $('panel'), pora = $('p-pora');
  for (const b of Array.from(panel?.querySelectorAll('button[id^="k-"]') || [])) b.remove();
  KADRY_PLANSZY.forEach(([id, napis, opis], k) => {
    const b = document.createElement('button');
    b.id = `k-${id}`; b.textContent = napis; b.title = `${opis || napis} (${k + 1})`;
    panel?.insertBefore(b, pora);
  });
}

const S = { pora: P.get('noc') === '1' || P.get('pora') === 'noc' ? 'noc' : 'dzien', kadr: KADRY.includes(P.get('kadr')) ? P.get('kadr') : KADRY[0], klatki: 0, czekajacy: [], bledy: [], uwagi: [], pipelineSync: 0, pipelineSyncNazwy: [], pominiete: 0, odsloniete: false, cienKlatki: 3 };
const uwaga = (t) => { if (S.uwagi.length < 40 && !S.uwagi.includes(t)) S.uwagi.push(t); };
const hak = window.__drogi = { ready: false, error: null, setView() { return null; }, runFrames() { return Promise.resolve(false); }, stats() { return { bledy: S.bledy.slice() }; } };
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

// — rekord miasta jak w mapie planu
const styl = ['neon', 'ziemski', 'monument'].includes(P.get('styl')) ? P.get('styl') : 'neon';
const morze = P.get('morze') !== '0';
const katMorza = liczba('kat', -36.87) * DEG;
const stolica = P.get('stolica') !== '0';
const rekord = {
  dir: [0, 0, 1], radiusKm: ogranicz(liczba('r', stolica ? 9 : 6), 2, 30),
  sea: morze ? [Math.cos(katMorza), Math.sin(katMorza)] : null, rot: liczba('rot', 0.35), seed: liczba('ziarno', 417.3),
  style: styl, capital: stolica, kind: morze && P.get('rzeka') !== '0' ? 'ujscie' : 'wybrzeze'
};

/** Światło dnia i nocy (zestaw świateł stały — zmienia się tylko barwa i moc). */
const DZIEN = Object.freeze({ slonce: [1.0, 0.87, 0.7], slonceMoc: 3.1, niebo: [0.6, 0.68, 0.82], ziemia: [0.3, 0.27, 0.22], nieboMoc: 1.05, tlo: [0.085, 0.09, 0.08] });
const NOC = Object.freeze({ slonce: [0.55, 0.68, 1.0], slonceMoc: 0.32, niebo: [0.35, 0.42, 0.6], ziemia: [0.1, 0.1, 0.1], nieboMoc: 0.07, tlo: [0.004, 0.005, 0.007] });
/** Tryb RAZEM — noc jak na stronie budynków: słońce przygaszone do księżyca, wypełnienie i niebo przyciemnione. */
const NOC_RAZEM = Object.freeze({ ksiezycBarwa: [0.55, 0.68, 1.0], ksiezycMoc: 0.5, wypelnienieMoc: 0.014, otoczenieMoc: 0.1, tlo: [0.006, 0.007, 0.009] });
const TLO_DNIA_RAZEM = [0.09, 0.092, 0.085];

async function wczytajModel(nazwa) {
  const baza = `/dema/budynki-miasta/modele/${nazwa}`;
  const odp = await fetch(`${baza}.json`);
  if (!odp.ok) throw new Error(`brak raportu ${baza}.json (HTTP ${odp.status})`);
  const raport = await odp.json();
  const gltf = await new GLTFLoader().loadAsync(`${baza}.glb`);
  return { raport, gltf };
}

const T_START = performance.now();

async function main() {
  if (!('gpu' in navigator)) { kurtyna('Demo wymaga przeglądarki z WebGPU.'); zglos('WebGPU niedostępne'); return; }
  const adapter = await navigator.gpu.requestAdapter().catch(() => null);
  if (!adapter) { kurtyna('Demo wymaga przeglądarki z WebGPU.'); zglos('Brak adaptera WebGPU'); return; }

  // — plan i grunt
  kurtyna(PLANSZA ? 'plansza kształtów…' : 'plan miasta…');
  let cele = [];
  if (!PLANSZA) try {
    const adres = new URL('../src/3d/planetGen/planetGenSiege.js', import.meta.url).href;
    const { cityTargets } = await import(/* @vite-ignore */ adres);
    cele = cityTargets([{ ...rekord, sea: rekord.sea || [Math.cos(katMorza), Math.sin(katMorza)] }], 6000);
  } catch (e) { console.warn('drogi miasta: brak modułu celów — plan bez celów', e); }
  const t0 = performance.now();
  const plan = PLANSZA ? null : planMiasta(rekord, cele, { rzeka: P.has('rzeka') ? P.get('rzeka') === '1' : undefined });
  const tPlan = performance.now() - t0;
  kurtyna('grunt i drogi…');
  await new Promise((ok) => setTimeout(ok, 0));
  const t1 = performance.now();
  const dane = PLANSZA ? gruntPlanszy(STREFY_PLANSZY) : gruntMiasta(plan);
  const tGrunt = performance.now() - t1;
  window.__planMiasta = plan;

  // — renderer
  const requiredLimits = {};
  for (const k of ['maxBufferSize', 'maxStorageBufferBindingSize']) if (Number.isFinite(adapter.limits[k])) requiredLimits[k] = adapter.limits[k];
  const renderer = new THREE.WebGPURenderer({ antialias: false, alpha: false, requiredLimits });
  const dpr = ogranicz(liczba('dpr', window.devicePixelRatio || 1), 0.5, 2);
  renderer.setPixelRatio(dpr);
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  $('root').appendChild(renderer.domElement);
  await renderer.init();
  if (renderer.backend.isWebGPUBackend !== true) { zglos('WebGPURenderer przełączył się na WebGL2'); return; }
  renderer.backend.device.addEventListener('uncapturederror', (e) => zglos(`WebGPU: ${e.error?.message || e.error}`));
  // osłona jak w Core3D: rysunek z pipeline'em „w budowie” czeka; licznik pipeline'ów tworzonych w klatce (ma być 0)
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

  // — scena: słońce z cieniem i światło otoczenia (stałe przed kompilacją). Tryb RAZEM: scena dema statków jak na
  //   stronie budynków (słońce az 140° / el 34°, wypełnienie, mapa otoczenia PMREM) — bryły wyglądają tak, jak je oceniono
  let scena, slonce, niebo = null, scenaApi = null;
  let uTlo;
  let dzienRazem = null;
  if (RAZEM) {
    scenaApi = utworzScene({ mapaCienia: ogranicz(liczba('cien', 8192), 1024, 8192) });
    scenaApi.ustawDpr(dpr);
    if (!scenaApi.zbudujOtoczenie(renderer)) for (const u of scenaApi.stan.uwagi) uwaga(u);
    scena = scenaApi.scena;
    slonce = scenaApi.slonce;
    uTlo = uniform(new THREE.Color().setRGB(...TLO_DNIA_RAZEM));
    scena.backgroundNode = vec4(uTlo, 1.0);
    dzienRazem = { slonceBarwa: slonce.color.clone(), slonceMoc: slonce.intensity, wypelnienieMoc: scenaApi.wypelnienie.intensity, otoczenieMoc: scena.environmentIntensity };
  } else {
    scena = new THREE.Scene();
    uTlo = uniform(new THREE.Color().setRGB(...DZIEN.tlo));
    scena.backgroundNode = vec4(uTlo, 1.0);
    slonce = new THREE.DirectionalLight(0xffffff, DZIEN.slonceMoc);
    slonce.castShadow = true;
    slonce.shadow.mapSize.set(4096, 4096);
    slonce.shadow.autoUpdate = false;
    slonce.shadow.needsUpdate = true;
    slonce.shadow.bias = -0.0004;
    slonce.shadow.normalBias = 0.5;
    scena.add(slonce, slonce.target);
    niebo = new THREE.HemisphereLight(0xffffff, 0x444444, DZIEN.nieboMoc);
    niebo.position.set(0, 0, 1);
    scena.add(niebo);
  }

  const { material, U } = utworzMaterialGruntu({ rodzaje: RODZAJE });
  const siatki = zbudujSiatkiGruntu(dane, material);
  scena.add(siatki.grupa);

  // — osiedla z brył (tryb RAZEM): układ z planem, bez gruntu i morza strony budynków (grunt daje warstwa dróg)
  let miasto = null, mat = null, tOsiedla = 0;
  if (RAZEM) {
    kurtyna('osiedla…');
    // budynki domyślnie z kupionego generatora (budowle łączone `lz`, wieże `ccg` w klinach) — także bez panelu
    // (`?panel=0`, harness zrzutów); stare osiedla — `lz=0` (panel: „Stare osiedla”, frakcja `zestaw`)
    if (!P.has('lz')) P.set('lz', '1');
    const t2 = performance.now();
    mat = utworzMaterialy({ partia: true });
    mat.U.uBrud.value = P.get('brud') === '0' ? 0 : 1;
    // rekord dla celów oblężenia i układu: ten sam co plan (miasto bez morza — kierunek morza jak dla celów)
    const rekordMiasta = { ...rekord, sea: rekord.sea || [Math.cos(katMorza), Math.sin(katMorza)] };
    try {
      miasto = await zbudujMiasto({
        scena, mat, params: P, modele: MODELE, uwaga, kurtynaTekst: kurtyna, rekord: rekordMiasta, plan, grunt: false, kliny: P.get('kliny') !== '0',
        ...(PLANSZA ? { uklad: ({ lz }) => ukladPlanszy(STREFY_PLANSZY, { ziarno: liczba('ziarno', 417.3), lz, kliny: P.get('kliny') !== '0' }) } : {}),
        wczytajModel: (n) => wczytajModel(n).catch((e) => { throw new Error(`${n}: ${e.message}`); })
      });
    } catch (e) {
      kurtyna(`Nie zbudowałem osiedli: ${e.message}`);
      zglos(`osiedla: ${e?.stack || e}`);
      return;
    }
    tOsiedla = performance.now() - t2;
  }
  /**
   * Tryb RAZEM: bryła cienia idzie za oknem zabudowy (kula wokół środka okna), jak `cienMiasta` strony budynków —
   * `dopasujCien` stawia słońce względem początku świata, tu przesunięcie o środek okna.
   */
  function cienMiasta() {
    const elS = (scenaApi.stan.el || 34) * DEG;
    scenaApi.dopasujCien(150, miasto.okno.R + 700 / Math.tan(elS) * 0.5);
    const st = scenaApi.stan, k = scenaApi.kierunek, ox = miasto.okno.x, oy = miasto.okno.y, wyp = scenaApi.wypelnienie;
    slonce.position.set(ox + k.x * 2 * st.R, oy + k.y * 2 * st.R, st.kulaZ + k.z * 2 * st.R);
    slonce.target.position.set(ox, oy, st.kulaZ);
    wyp.position.x += ox - wyp.target.position.x;
    wyp.position.y += oy - wyp.target.position.y;
    wyp.target.position.set(ox, oy, st.kulaZ);
    for (const o of [slonce, slonce.target, wyp, wyp.target]) o.updateMatrixWorld();
    scenaApi.odswiezCien();
  }

  // — kamera izometryczna (ortograficzna, pochylona). Strona dróg: kurs pod skosem do siatki ulic, 55°; tryb RAZEM:
  //   jak gra — północ u góry, 40° od pionu
  const kam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 20000);
  const DYST = 9000;
  const widok = {
    x: 0, y: 0, zoom: 1, pochylenie: ogranicz(liczba('pochylenie', RAZEM ? 40 : 55), 10, 80),
    kurs: RAZEM ? Math.PI / 2 : (plan.siatka ? Math.atan2(plan.siatka.u[1], plan.siatka.u[0]) : 0) + Math.PI / 4
  };
  const przod = () => [Math.cos(widok.kurs), Math.sin(widok.kurs)];
  const prawo = () => { const f = przod(); return [f[1], -f[0]]; };
  function ustawKamere() {
    const f = przod(), th = widok.pochylenie * DEG;
    const vx = f[0] * Math.sin(th), vy = f[1] * Math.sin(th), vz = -Math.cos(th);
    kam.position.set(widok.x - vx * DYST, widok.y - vy * DYST, -vz * DYST);
    kam.up.set(0, 0, 1);
    kam.lookAt(widok.x, widok.y, 0);
    const w = innerWidth / (2 * widok.zoom), h = innerHeight / (2 * widok.zoom);
    kam.left = -w; kam.right = w; kam.top = h; kam.bottom = -h;
    kam.near = DYST - 3000; kam.far = DYST + 3000;
    kam.updateProjectionMatrix();
    kam.updateMatrixWorld();
    if (RAZEM) return;          // słońce i bryła cienia idą za oknem zabudowy (cienMiasta)
    // słońce: z lewej i z tyłu kadru, 38° nad horyzontem; bryła cienia = widoczny grunt
    const r = prawo();
    const sx = -r[0] * 0.62 + f[0] * 0.78, sy = -r[1] * 0.62 + f[1] * 0.78, el = 38 * DEG;
    const l = Math.hypot(sx, sy);
    const dx = (sx / l) * Math.cos(el), dy = (sy / l) * Math.cos(el), dz = Math.sin(el);
    slonce.position.set(widok.x + dx * 6000, widok.y + dy * 6000, dz * 6000);
    slonce.target.position.set(widok.x, widok.y, 0);
    const pol = Math.min(3200, Math.max(w, h / Math.cos(th)) * 1.15 + 80);
    const sc = slonce.shadow.camera;
    sc.left = -pol; sc.right = pol; sc.top = pol; sc.bottom = -pol; sc.near = 1000; sc.far = 11000;
    sc.updateProjectionMatrix();
    slonce.updateMatrixWorld(); slonce.target.updateMatrixWorld();
    S.cienKlatki = Math.max(S.cienKlatki, 1);
  }

  // — kadry
  const wezlyGrafu = plan ? plan.drogi.wezly : [], krawedzie = plan ? plan.drogi.krawedzie : [];
  const klasyWezla = new Map();
  for (const e of krawedzie) for (const n of [e.a, e.b]) { if (!klasyWezla.has(n)) klasyWezla.set(n, []); klasyWezla.get(n).push(e.klasa); }
  function miejsce(kadr) {
    if (PLANSZA) {
      const s = STREFY_PLANSZY.find((z) => z.id === kadr);
      return s ? kadrStrefy(s) : { x: 0, y: 0, szer: 4400 };
    }
    if (kadr === 'wezel') {
      const w = plan.wezly.filter((q) => q.typ === 'koniczyna').sort((a, b) => b.r - a.r)[0] || plan.wezly[0];
      if (w) return { x: w.x, y: w.y, szer: RAZEM ? 2000 : 1700 };
    }
    if (kadr === 'rondo' && plan.ronda?.length) {
      // rondo najbliżej placu (strefy z kątem prostym i łukiem elipsy ronda po czterech stronach)
      const r = plan.ronda.slice().sort((p, q) => Math.hypot(p.x - plan.plac.x, p.y - plan.plac.y) - Math.hypot(q.x - plan.plac.x, q.y - plan.plac.y))[0];
      return { x: r.x, y: r.y, szer: 900 };
    }
    if (kadr === 'skrzyzowanie') {
      let best = null, bd = Infinity;
      for (const w of wezlyGrafu) {
        if (w.typ !== 'swiatla') continue;
        const kl = klasyWezla.get(w.id) || [];
        if (kl.length < 4 || !kl.includes('arteria')) continue;
        const d = Math.hypot(w.x - plan.plac.x, w.y - plan.plac.y);
        if (d < plan.plac.rDrogi + 400) continue;
        if (d < bd) { bd = d; best = w; }
      }
      if (best) return { x: best.x, y: best.y, szer: RAZEM ? 600 : 300 };
    }
    if (kadr === 'arteria') {
      // arteria wzdłuż siatki: punkt w ~45% drogi od placu do obwodnicy (osiedla po obu stronach)
      const ar = plan.arterie.filter((a) => a.typ === 'siatka' && a.punkty.length >= 2).sort((a, b) => a.id - b.id)[0];
      if (ar) {
        const p = ar.punkty;
        let L = 0; for (let k = 1; k < p.length; k++) L += Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]);
        let s = 0.45 * L;
        for (let k = 1; k < p.length; k++) {
          const l = Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]);
          if (s <= l) { const t = s / l; return { x: p[k - 1][0] + (p[k][0] - p[k - 1][0]) * t, y: p[k - 1][1] + (p[k][1] - p[k - 1][1]) * t, szer: 1600 }; }
          s -= l;
        }
      }
    }
    if (kadr === 'nabrzeze' && miasto) {
      const m = miasto.miejsca.nabrzeze;
      return { x: m[0], y: m[1], szer: 1900 };
    }
    return { x: plan.plac.x, y: plan.plac.y, szer: RAZEM ? 2600 : 2200 };
  }
  function ustawWidok(v = {}) {
    if (v.pora) ustawPore(v.pora);
    if (v.kadr && KADRY.includes(v.kadr)) {
      S.kadr = v.kadr;
      const m = miejsce(v.kadr);
      widok.x = m.x; widok.y = m.y; widok.zoom = innerWidth / m.szer;
      for (const id of KADRY) $(`k-${id}`)?.classList.toggle('wl', id === v.kadr);
    }
    if (Number.isFinite(v.zoom) && v.zoom > 0) widok.zoom = v.zoom;
    if (Number.isFinite(v.x)) widok.x = v.x;
    if (Number.isFinite(v.y)) widok.y = v.y;
    if (Number.isFinite(v.pochylenie)) widok.pochylenie = ogranicz(v.pochylenie, 10, 80);
    ustawKamere();
    return true;
  }
  const _k = new THREE.Color();
  function ustawPore(pora) {
    S.pora = pora === 'noc' ? 'noc' : 'dzien';
    const noc = S.pora === 'noc';
    U.uNoc.value = noc ? 1 : 0;
    if (RAZEM) {
      mat.U.uNoc.value = noc ? 1 : 0;
      slonce.color.copy(noc ? _k.setRGB(...NOC_RAZEM.ksiezycBarwa) : dzienRazem.slonceBarwa);
      slonce.intensity = noc ? NOC_RAZEM.ksiezycMoc : dzienRazem.slonceMoc;
      scenaApi.wypelnienie.intensity = noc ? NOC_RAZEM.wypelnienieMoc : dzienRazem.wypelnienieMoc;
      scena.environmentIntensity = noc ? NOC_RAZEM.otoczenieMoc : dzienRazem.otoczenieMoc;
      uTlo.value.setRGB(...(noc ? NOC_RAZEM.tlo : TLO_DNIA_RAZEM));
    } else {
      const A = noc ? NOC : DZIEN;
      slonce.color.setRGB(...A.slonce); slonce.intensity = A.slonceMoc;
      niebo.color.setRGB(...A.niebo); niebo.groundColor.setRGB(...A.ziemia); niebo.intensity = A.nieboMoc;
      uTlo.value.copy(_k.setRGB(...A.tlo));
    }
    $('p-pora').textContent = noc ? 'Dzień' : 'Noc';
    S.cienKlatki = Math.max(S.cienKlatki, 1);
  }

  // — post: pass (MSAA 4, HDR) → bloom gry → ACES gry → sRGB (+ dither)
  const pipeline = new THREE.RenderPipeline(renderer);
  const scenePass = pass(scena, kam, { samples: 4 });
  const kolor = hdrBezpieczny(scenePass.getTextureNode('output'));
  const bloom = nodeObject(new BloomGry(kolor, BLOOM_DEFAULTS.strength, BLOOM_DEFAULTS.radius, BLOOM_DEFAULTS.threshold));
  const uEksp = uniform(ogranicz(liczba('eksp', 1), 0.05, 8));
  const lin = max(kolor.rgb.add(bloom.rgb), vec3(0.0)).mul(uEksp);
  const ign = fract(float(52.9829189).mul(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715)))));
  pipeline.outputNode = vec4(linearDoSrgb(acesGry(lin)).add(ign.sub(0.5).div(255.0)), 1.0);
  pipeline.outputColorTransform = false;

  // — wejście
  const kanwa = renderer.domElement;
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plaszcz = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), pkt = new THREE.Vector3();
  const gruntPod = (px, py) => {
    ndc.set((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2);
    ray.setFromCamera(ndc, kam);
    return ray.ray.intersectPlane(plaszcz, pkt) ? [pkt.x, pkt.y] : null;
  };
  let ciag = null;
  kanwa.addEventListener('pointerdown', (e) => { if (e.button !== 0) return; ciag = { x: e.clientX, y: e.clientY, id: e.pointerId }; kanwa.setPointerCapture(e.pointerId); kanwa.classList.add('ciagnie'); });
  kanwa.addEventListener('pointermove', (e) => {
    if (!ciag || e.pointerId !== ciag.id) return;
    const dx = e.clientX - ciag.x, dy = e.clientY - ciag.y;
    ciag.x = e.clientX; ciag.y = e.clientY;
    const r = prawo(), f = przod(), c = Math.cos(widok.pochylenie * DEG);
    widok.x += (-r[0] * dx + f[0] * dy / c) / widok.zoom;
    widok.y += (-r[1] * dx + f[1] * dy / c) / widok.zoom;
    ustawKamere();
  });
  const koniec = (e) => { if (ciag && e.pointerId === ciag.id) { ciag = null; kanwa.classList.remove('ciagnie'); } };
  kanwa.addEventListener('pointerup', koniec);
  kanwa.addEventListener('pointercancel', koniec);
  kanwa.addEventListener('wheel', (e) => {
    e.preventDefault();
    const przed = gruntPod(e.clientX, e.clientY);
    widok.zoom = ogranicz(widok.zoom * Math.exp(-e.deltaY * 0.0015), 0.04, 40);
    ustawKamere();
    const po = gruntPod(e.clientX, e.clientY);
    if (przed && po) { widok.x += przed[0] - po[0]; widok.y += przed[1] - po[1]; ustawKamere(); }
  }, { passive: false });
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
    if (e.code === 'KeyN') ustawPore(S.pora === 'noc' ? 'dzien' : 'noc');
    else if (/^Digit[1-9]$/.test(e.code) && KADRY[Number(e.code.slice(5)) - 1]) ustawWidok({ kadr: KADRY[Number(e.code.slice(5)) - 1] });
  });
  for (const id of KADRY) $(`k-${id}`)?.addEventListener('click', (e) => { ustawWidok({ kadr: id }); e.currentTarget.blur(); });
  $('p-pora').addEventListener('click', (e) => { ustawPore(S.pora === 'noc' ? 'dzien' : 'noc'); e.currentTarget.blur(); });
  window.addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); ustawKamere(); });

  // — klatka
  function klatka() {
    try {
      if (S.cienKlatki > 0) { S.cienKlatki--; slonce.shadow.needsUpdate = true; }
      // osiedla: okno zabudowy idzie za punktem kamery (przeliczenie po przesunięciu; wtedy też bryła cienia)
      if (miasto && miasto.klatka(widok.x, widok.y)) cienMiasta();
      const t = performance.now();
      pipeline.render();
      S.renderMs = S.renderMs ? S.renderMs * 0.9 + (performance.now() - t) * 0.1 : performance.now() - t;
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

  // — widok startowy i rozgrzewka (kompilacja w celu passa; pułapka 45)
  ustawPore(S.pora);
  ustawWidok({ kadr: S.kadr });
  if (liczba('zoom', 0) > 0) ustawWidok({ zoom: liczba('zoom', 1) });
  if (miasto && miasto.klatka(widok.x, widok.y)) cienMiasta();
  kurtyna('kompilacja shaderów…');
  const tR = performance.now();
  scena.updateMatrixWorld(true);
  // osiedla: każda partia z licznikiem instancji ≥ 2 na czas kompilacji i klatek pod kurtyną (jak strona budynków)
  const przywrocInstancje = miasto ? miasto.wymusInstancje() : null;
  if (renderer.info.calls === 0) renderer.info.calls = 1;
  {
    const poprz = renderer.getRenderTarget();
    try { renderer.setRenderTarget(scenePass.renderTarget); await compileAsyncNaCelu(renderer, scena, kam); } finally { renderer.setRenderTarget(poprz); }
  }
  renderer.setAnimationLoop(klatka);
  await czekajKlatek(4);
  if (przywrocInstancje) { przywrocInstancje(); S.cienKlatki = Math.max(S.cienKlatki, 2); await czekajKlatek(2); }
  const tRozgrzewki = performance.now() - tR;
  const tGotowe = performance.now() - T_START;

  hak.setView = ustawWidok;
  hak.runFrames = (n = 1) => czekajKlatek(n);
  hak.stats = () => ({
    kadr: S.kadr, pora: S.pora, widok: { ...widok },
    tryb: PLANSZA ? 'plansza' : RAZEM ? 'razem' : 'drogi',
    czasy: { planMs: Math.round(tPlan), gruntMs: Math.round(tGrunt), osiedlaMs: Math.round(tOsiedla), rozgrzewkaMs: Math.round(tRozgrzewki), odStartuMs: Math.round(tGotowe) },
    osiedla: miasto ? (() => { const st = miasto.stats(); return { okno: st.okno, pozycje: st.uklad.pozycje, liczby: st.uklad.liczby, partie: st.partie, lz: st.lz, ccg: st.ccg, zestaw: st.zestaw }; })() : null,
    uwagi: S.uwagi.slice(),
    grunt: dane.liczby, siatki: siatki.siatki.length, trojkatySiatek: siatki.trojkaty,
    klatka: { numer: S.klatki, rysunki: S.rysunki, trojkaty: S.trojkatyKlatki, renderCpuMs: +(S.renderMs || 0).toFixed(2) },
    pipelineSync: S.pipelineSync, pipelineSyncNazwy: S.pipelineSyncNazwy.slice(), pominiete: S.pominiete, bledy: S.bledy.slice(),
    okno: { szer: innerWidth, wys: innerHeight, dpr }
  });
  hak.wnetrze = { renderer, scena, kam, plan, dane, U, slonce, niebo, miasto, mat, scenaApi };
  S.odsloniete = true;
  $('kurtyna').classList.add('gotowe');
  if (!hak.error) hak.ready = true;
}

main().catch((e) => zglos(`Start: ${e?.stack || e}`));
