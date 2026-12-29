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
//   ?statek=0                           (strona złożona) bez Bellatora — kamera swobodna (domyślnie lot Bellatorem)
//   ?zniszczenia=0                      (strona złożona, lot) bez fizyki zniszczeń — budynki jak bryły (etap 1)
// Sterowanie: przeciąganie — przesuw, kółko — zoom do kursora, 1 / 2 / 3 — kadry, N — dzień / noc.
// LOT BELLATOREM (strona złożona, domyślnie; `dema/miasto-lot/`): W / S — ciąg / hamulec i wsteczny, A / D — obrót,
// Q / E — boki, Spacja / C — góra / dół (jak w planie gry: R — naprawa, F — taran), Shift — dopalacz, kółko — zoom wokół okrętu, kursor — cel wież;
// kadry — przyciski panelu (okręt do kadru). Kamera jak w grze: pochylona 40°, północ u góry, środek kadru na okręcie.
// BROŃ W RĘKU (`dema/miasto-lot/bronWReku.js`, jak grupa w ręku w grze): cyfry w locie wybierają grupę (1 — Tempest,
// 2 — Yamato L, 3–5 — rakiety i bomby, 6 — Helios PD), przyciski w liczniku lotu; LPM strzela grupą w ręku.
// ZNISZCZENIA (etap 2, domyślnie przy locie; `dema/miasto-lot/zniszczenia.js`): LPM trzymany — broń w ręku strzela
// w punkt pod kursorem (budynek trafiony budzi się w solverze wiązanych wokseli z misji 1 — niewidocznie, kawałki siatki
// GLB w ramach węzłów; dziury po trafieniach, a wieża po serii trafień przewraca się w całości od strzelającego i może
// zwalić sąsiada), okręt wlatujący w budynek przewraca wieże wzdłuż lotu i zwalnia (taran), O — odbudowa miasta.
// Hak narzędzi: window.__drogi = { ready, error, setView({ kadr, pora, zoom, x, y }), runFrames(n), stats(), lot, zniszczenia }.
import * as THREE from 'three/webgpu';
import '../src/3d/three/zgodnosc.js';
import { dot, float, fract, max, nodeObject, pass, screenCoordinate, texture, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { BloomGry, hdrBezpieczny } from '../src/3d/tsl/postGry.js';
import { acesGry, linearDoSrgb } from '../src/3d/tsl/kolorGry.js';
import { BLOOM_DEFAULTS } from '../src/3d/bloomConfig.js';
import { compileAsyncNaCelu } from '../src/3d/rozgrzewka.js';
import { planMiasta } from '../src/game/cityPlan/planMiasta.js';
import { gruntMiasta } from '../src/game/cityPlan/grunt/gruntMiasta.js';
import { RODZAJE } from '../src/game/cityPlan/grunt/przekroje.js';
import { strefyPlanszy, strefyPoziomow, gruntPlanszy, kadrPlanszy } from '../src/game/cityPlan/planszaStref.js';
import { poziomMiejsca } from '../src/game/cityPlan/poziomyZabudowy.js';
import { ukladPlanszy } from './budynki-miasta/uklad.js';
import { utworzMaterialGruntu, zbudujSiatkiGruntu, ustawPokrycie } from '../src/3d/miasto/gruntMiasta3D.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { utworzScene } from './statki-3d/obraz/scena.js';
import { utworzMaterialy } from './budynki-miasta/material.js';
import { zbudujMiasto } from './budynki-miasta/miasto.js';
import { wypelnieniaMiasta, katalogPropow, parkiPlanu } from '../src/game/cityPlan/wypelnienia.js';
import { wczytajZestawPropow, utworzPropyWypelnien } from './budynki-miasta/wypelnienia3D.js';
import { mapaLasow, katalogDrzew, probkaMapy } from '../src/game/cityPlan/lasy.js';
import { wczytajZestawDrzew, utworzLasy } from './budynki-miasta/lasy3D.js';
import { promienObrysuZ } from '../src/game/cityPlan/siatkaMiasta.js';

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
const PLANSZA = RAZEM && (P.get('plansza') === '1' || P.get('plansza') === '2');
/** PLANSZA POZIOMÓW (`?plansza=2`): pełny blok, łuk ronda i koło na czterech poziomach zabudowy (`strefyPoziomow`). */
const PLANSZA_POZIOMOW = PLANSZA && P.get('plansza') === '2';
/**
 * LOT BELLATOREM (strona złożona; panel: „Statek”, `?statek=0` — bez okrętu, kamera swobodna): okręt z gry (plik
 * `assets/ships3d/pancernik-tn*.glb`, wieże i strugi — `dema/miasto-lot/bellator.js`) z modelem lotu gracza i osią
 * pionową (`dema/miasto-lot/lot.js`); kamera idzie za okrętem (środek kadru na nim), okno zabudowy obejmuje widok.
 */
const STATEK = RAZEM && P.get('statek') !== '0';
/**
 * STYL MIASTA (panel „Styl miasta”: Megamiasto — domyślnie, bez zmian / Terra Nova — `?zabudowa=tn`; 2026-12-09): ten sam
 * plan, grunt, drogi, wypełnienia i lasy, a na ziemi zabudowy budowle Terra Novy z naszego generatora (umowa `tn-1`,
 * `dema/budynki-miasta/tn2/`). Przekład układu — `src/game/cityBuilder/terraNovaMiasta.js` (pełne oczka zabudowuje logika
 * stref strony budowy, elementy łuków zostają w miejscu z gięciem), obraz — moduły strony budowy (`budowa-miasta/
 * budynki3D.js`: wspólny materiał `materialTn.js`, poziom szczegółu na egzemplarz, partie instancji). Zniszczenia na
 * wokselach w tym stylu wyłączone: budowle tn-1 nie mają tekstur skóry ani szablonów wokseli (opis: `terraNovaMiasta.js`).
 */
const STYL_TN = RAZEM && !PLANSZA && P.get('zabudowa') === 'tn' && P.get('lz') !== '0';
/**
 * ZNISZCZENIA (etap 2; panel: „Zniszczenia”, `?zniszczenia=0` — bez): budynki z kupionego generatora na wiązanych
 * wokselach (`dema/miasto-lot/zniszczenia.js`), strzelanie LPM (`strzelanie.js`), taran okrętem.
 */
const ZNISZCZENIA = STATEK && P.get('zniszczenia') !== '0' && !STYL_TN;
/**
 * PRÓBA „OKRĘT NA WOKSELACH” (panel: „Cel”, `?cel=stoi|leci`, „Liczba celów” `?cele=1|4|16`; bez parametru — bez celu,
 * strona jak dotąd): drugi Bellator nad miastem na wiązanych wokselach (`dema/miasto-lot/celeOkretow.js`).
 */
/**
 * BUDOWLA POKAZOWA (panel „Budowla pokazowa”, `?budowla=beton|stal`; bez parametru — strona i solver jak dotąd): wieża
 * kratownicowa z panelami przed dziobem — materiał beton albo stal (klasy ciągliwe solvera), obraz z części skórowanych
 * do ukrytej kratownicy (`dema/miasto-lot/budowlaStalowa.js`).
 */
const BUDOWLA = ZNISZCZENIA && (P.get('budowla') === 'beton' || P.get('budowla') === 'stal') ? { material: P.get('budowla') } : null;
const CEL = ZNISZCZENIA && (P.get('cel') === 'stoi' || P.get('cel') === 'leci') ? { tryb: P.get('cel'), ile: Math.max(1, Math.min(16, Number(P.get('cele')) || 1)), obraz: P.get('celObraz') === 'kawalki' ? 'kawalki' : 'plyty' } : null;
/**
 * WYPEŁNIENIA MIĘDZY BUDYNKAMI (panel: „Między budynkami”, `?wypelnienia=0` — bez, dawny wygląd): trawniki dziedzińców,
 * chodniki wokół budynków, ścieżki, futurystyczne place zabaw, place, ogrody i drzewa (`src/game/cityPlan/wypelnienia.js`
 * — plan i nawierzchnie w warstwie gruntu; propy z Blendera w oknie kamery — `dema/budynki-miasta/wypelnienia3D.js`).
 */
const WYPELNIENIA = RAZEM && P.get('wypelnienia') !== '0';
/**
 * LASY I GATUNKI DRZEW (panel „Drzewa i lasy”, `?lasy=0` — dawne: trzy drzewa propów, pola za obrysem): za obrysem
 * miasta mapa pokrycia terenu (`src/game/cityPlan/lasy.js` — las, łąki, drzewostan; grunt: ściółka z bliska, barwa
 * koron z daleka) i drzewa gatunków z Blendera (`dema/budynki-miasta/lasy3D.js` — komórki lasu wokół kadru), w mieście
 * drzewa wypełnień jako gatunki. Plansza kształtów — tylko gatunki w wypełnieniach (bez mapy lasu).
 */
const LASY_ON = RAZEM && P.get('lasy') !== '0';
/** Kadr lotu: wysokość kadru [m] na starcie (zoom = wysokość okna / ta liczba), granice zoomu kółka [px/m]. */
const KADR_LOTU = Object.freeze({ wysokosc: 1300, zoomMin: 0.15, zoomMax: 8, okno: { zapas: 450, krok: 500, maks: 7000 } });
const STREFY_PLANSZY = PLANSZA ? (PLANSZA_POZIOMOW ? strefyPoziomow() : strefyPlanszy()) : null;
const KADRY_PLANSZY = PLANSZA_POZIOMOW
  ? [['poziomy', 'Wszystkie poziomy', 'Pełny blok, łuk ronda i koło na czterech poziomach'], ['p1', '1 niska', 'Kamienice 4–8 pięter (zbliżenie: kwartały i łuk ronda)'], ['p2', '2 średnia', '8–14 pięter z trzonami z ekranami (zbliżenie: kwartały i łuk ronda)'], ['p3', '3 wysoka', 'Kwartały wieżowe, smukłe wieże, wieże generatora (zbliżenie: kwartały i łuk ronda)'], ['p4', '4 MEGA', 'Landmarki, megaramiona, kwartały wieżowe (zbliżenie: kwartały i łuk ronda)']]
  : [['plansza', 'Plansza', 'Wszystkie strefy'], ['luk', 'Łuk ronda', 'Prostokąt z kątem prostym i łukiem elipsy ronda'], ['kolo', 'Koło'], ['elipsa', 'Elipsa'], ['klin', 'Klin'], ['L', 'L'], ['wklesly', 'Wklęsły'], ['wycinek', 'Wycinek pierścienia'], ['otwor', 'Z otworem']];
const KADRY = PLANSZA ? KADRY_PLANSZY.map((k) => k[0]) : RAZEM ? ['centrum', 'arteria', 'wezel', 'nabrzeze', 'skrzyzowanie', 'rondo', 'poziom1', 'poziom2', 'poziom3', 'las', 'skraj', 'park'] : ['centrum', 'wezel', 'skrzyzowanie'];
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

/**
 * Ląd planu jak maska lądu warstwy gruntu (`gruntMiasta`: brzeg morza i kanał) → (x, y) → true na lądzie (kratery
 * w gruncie tylko na lądzie).
 */
function ladPlanu(plan) {
  const b = plan.brzeg, rz = plan.rzeka;
  const odcinek = (x, y, ax, ay, bx, by) => {
    const ex = bx - ax, ey = by - ay, l2 = ex * ex + ey * ey;
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / l2)) : 0;
    const qx = ax + ex * t - x, qy = ay + ey * t - y;
    return Math.sqrt(qx * qx + qy * qy);
  };
  return (x, y) => {
    if (b?.morze && b.s && Number.isFinite(b.d) && b.d - (x * b.s[0] + y * b.s[1]) < 0) return false;
    const p = rz?.punkty;
    if (p?.length > 1) for (let k = 1; k < p.length; k++) if (odcinek(x, y, p[k - 1][0], p[k - 1][1], p[k][0], p[k][1]) < rz.szer / 2) return false;
    return true;
  };
}

/**
 * Licznik lotu (dół ekranu): wiersz broni w ręku (przyciski grup, stan gotowości — `bronWReku.js`), prędkość, wysokość,
 * pion, dopalacz / wsteczny / hamulec i skróty. Zwraca odświeżenie ze stanu lotu.
 */
function zbudujHudLotu(bron = null, BW = null) {
  const styl = document.createElement('style');
  styl.textContent = `
    #lot-hud { position: fixed; left: 50%; bottom: 14px; transform: translateX(-50%); z-index: 40; padding: 6px 12px; background: #080c12d8; border: 1px solid #b0c8d826; border-radius: 6px; color: #dde4ea; text-align: center; pointer-events: none; white-space: nowrap; }
    #lot-hud .liczby { font: 600 13px/1.4 ui-monospace, Consolas, monospace; }
    #lot-hud .stan { color: #ffb070; }
    #lot-hud .klawisze { margin-top: 2px; color: #8fa3b3; font-size: 11px; }
    body.czysto #lot-hud { display: none; }
    body.lot #root canvas { cursor: crosshair; }
  `;
  document.head.appendChild(styl);
  const el = document.createElement('div');
  el.id = 'lot-hud';
  const liczby = document.createElement('div'); liczby.className = 'liczby';
  const klawisze = document.createElement('div'); klawisze.className = 'klawisze';
  klawisze.textContent = `W / S — ciąg / hamulec · A / D — obrót · Q / E — boki · Spacja / C — góra / dół · Shift — dopalacz · kółko — zoom · kursor — cel wież${ZNISZCZENIA ? ' · cyfry — broń w ręku · LPM — ogień · O — odbudowa' : ''} · kadry — przyciski panelu`;
  el.append(liczby, klawisze);
  document.body.appendChild(el);
  // wiersz broni w ręku (przyciski grup, gotowość) — nad liczbami
  const odswiezBron = bron && BW ? BW.zbudujWierszBroni(bron, el) : null;
  return (s, zn = null) => {
    if (odswiezBron) odswiezBron();
    const pion = Math.round(s.vz);
    const stan = s.dopalacz ? 'DOPALACZ' : s.wsteczny ? 'WSTECZNY' : s.hamulec ? 'HAMULEC' : '';
    const wok = zn ? ` · woksele: ${zn.zyje} bud. (${zn.wezly} węzłów)${zn.gotowe < zn.wszystkie ? ` · szablony ${zn.gotowe}/${zn.wszystkie}` : ''}` : '';
    liczby.innerHTML = `BELLATOR · ${Math.round(s.predkosc)} j/s · wysokość ${Math.round(s.z)} m · pion ${pion > 0 ? '+' : ''}${pion} j/s${stan ? ` · <span class="stan">${stan}</span>` : ''}${wok}`;
  };
}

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
  // ?gpuCzas=1 (pomiar narzędzi): znaczniki czasu GPU passów i compute — stats().gpu (ms na klatkę, p50 / p95)
  const GPU_CZAS = P.get('gpuCzas') === '1';
  const renderer = new THREE.WebGPURenderer({ antialias: false, alpha: false, requiredLimits, znacznikiCzasu: GPU_CZAS });
  const dpr = ogranicz(liczba('dpr', window.devicePixelRatio || 1), 0.5, 2);
  renderer.setPixelRatio(dpr);
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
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

  // lasy: materiał z mapą pokrycia terenu (tekstura zastępcza zer do `ustawPokrycie` — obraz jak bez lasów)
  const { material, U } = utworzMaterialGruntu({ rodzaje: RODZAJE, pokrycie: LASY_ON && !PLANSZA });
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
    // STYL TERRA NOVA: spis budowli tn-1 (warianty tylko z plików, które są) i przekład układu (czysty JS) przed partiami
    let przekladTn = null;
    if (STYL_TN) {
      const [{ ukladTerraNovy }, { spisBudowliTn }] = await Promise.all([import('../src/game/cityBuilder/terraNovaMiasta.js'), import('./budowa-miasta/budowleTn.js')]);
      const dostepne = await spisBudowliTn();
      if (!dostepne) uwaga('Terra Nova: brak spisu dema/budynki-miasta/tn2/spis.json — warianty z katalogu bez sprawdzenia plików');
      przekladTn = (u) => { kurtyna('Terra Nova: przekład zabudowy…'); return ukladTerraNovy(u, { plan, ziarno: Math.round(liczba('ziarno', 417.3) * 1000), dostepne }); };
    }
    try {
      miasto = await zbudujMiasto({
        scena, mat, params: P, modele: MODELE, uwaga, kurtynaTekst: kurtyna, rekord: rekordMiasta, plan, grunt: false, kliny: P.get('kliny') !== '0', luki: P.get('luki') !== '0', poziomy: P.get('poziomy') !== '0',
        ...(PLANSZA ? { uklad: ({ lz }) => ukladPlanszy(STREFY_PLANSZY, { ziarno: liczba('ziarno', 417.3), lz, kliny: P.get('kliny') !== '0', luki: P.get('luki') !== '0' }) } : {}),
        ...(przekladTn ? { przeksztalcUklad: przekladTn } : {}),
        wczytajModel: (n) => wczytajModel(n).catch((e) => { throw new Error(`${n}: ${e.message}`); })
      });
    } catch (e) {
      kurtyna(`Nie zbudowałem osiedli: ${e.message}`);
      zglos(`osiedla: ${e?.stack || e}`);
      return;
    }
    tOsiedla = performance.now() - t2;
  }

  // — STYL TERRA NOVA: budowle tn-1 (`budowa-miasta/budynki3D.js` — partie na wspólnym materiale, model z bliska `lod0`
  //   i bryła daleka `lod1`, poziom szczegółu na egzemplarz); budynki w oknie zabudowy miasta (`miasto.poOknie`)
  let budTn = null, tBudTn = 0;
  const cienTn = { x: NaN, y: NaN, R: 0 };
  if (miasto && STYL_TN && miasto.uklad.terraNova) {
    const t5 = performance.now();
    try {
      const T = miasto.uklad.terraNova;
      kurtyna(`Terra Nova: ${T.modele.length} budowli z generatora…`);
      const B3 = await import('./budowa-miasta/budynki3D.js');
      budTn = await B3.utworzBudynki({ mat, katalog: { pierzeje: [], wieze: [], dzialki: [] }, tn1: true, uwaga, kurtyna });
      const wczytane = await budTn.dolozBudowleTn(T.modele);
      if (wczytane.length < T.modele.length) uwaga(`Terra Nova: wczytane ${wczytane.length} z ${T.modele.length} budowli — reszta miejsc bez budynku`);
      scena.add(budTn.grupa);
      // budynki stylu (pozycje `tn` układu) i ich zestaw w oknie zabudowy: przy każdym przeliczeniu okna — różnica
      const poz = miasto.uklad.pozycje, bud = [];
      for (let i = 0; i < poz.length; i++) {
        const p = poz[i];
        if (p.rodzaj !== 'tn') continue;
        bud.push({ id: `tn${i}`, model: p.model, klocek: p.model, x: p.x, y: p.y, obrot: p.obrot, r: p.r, luk: p.luk ? { kappa: p.luk.kappa, yF: p.luk.yF } : null, stan: 0 });
      }
      const wOknie = new Uint8Array(bud.length);
      const dodane = [], usuniete = [];
      miasto.poOknie.push((cx, cy, R) => {
        dodane.length = 0; usuniete.length = 0;
        for (let k = 0; k < bud.length; k++) {
          const b = bud[k], dx = b.x - cx, dy = b.y - cy, rr = R + b.r;
          const w = dx * dx + dy * dy <= rr * rr ? 1 : 0;
          if (w === wOknie[k]) continue;
          wOknie[k] = w;
          (w ? dodane : usuniete).push(b);
        }
        if (dodane.length || usuniete.length) budTn.zmien(dodane, usuniete);
      });
      budTn.liczba = bud.length;
    } catch (e) {
      uwaga(`Terra Nova: ${e?.message || e}`);
      zglos(`Terra Nova: ${e?.stack || e}`);
      budTn = null;
    }
    tBudTn = performance.now() - t5;
  }

  // — WYPEŁNIENIA MIĘDZY BUDYNKAMI: nawierzchnie (siatki gruntu, materiał gruntu strony) i propy zestawu z Blendera
  //   (okno wokół kadru — `ustawWidok` w klatce); układ bez pola `wypelnienia` (stare osiedla) — nic
  // lasy: zestaw drzew z Blendera (`drzewa-neon.glb` + `.json`); brak plików — uwaga i dawne drzewa (strona działa)
  let zestawDrzew = null, gatunkiDrzew = null;
  if (LASY_ON) {
    try { zestawDrzew = await wczytajZestawDrzew('neon', uwaga); gatunkiDrzew = katalogDrzew(zestawDrzew.manifest); } catch (e) {
      uwaga(`lasy: brak zestawu drzew (${e?.message || e}) — dawne drzewa i pola`);
      zestawDrzew = null; gatunkiDrzew = null;
    }
  }
  let wyp = null, tWyp = 0, drzewaLas = [];
  if (miasto && WYPELNIENIA && miasto.uklad.wypelnienia) {
    kurtyna('wypełnienia: place, chodniki, trawa…');
    const t3 = performance.now();
    try {
      const zestaw = await wczytajZestawPropow('neon', uwaga);
      // plan miasta: parki i wyspy rond (plansza — bez planu); lasy — drzewa gatunków (`rodzina: 'las'` → lasy3D)
      const wynik = wypelnieniaMiasta(miasto.uklad, { katalog: katalogPropow(zestaw.manifest), ziarno: Math.round(liczba('ziarno', 417.3) * 1000), plan: PLANSZA ? null : plan, gatunki: gatunkiDrzew });
      const siatkiW = zbudujSiatkiGruntu(wynik.dane, material);
      siatkiW.grupa.name = 'wypełnienia: grunt';
      scena.add(siatkiW.grupa);
      drzewaLas = gatunkiDrzew ? wynik.propy.filter((p) => p.rodzina === 'las') : [];
      const propyW = utworzPropyWypelnien({ propy: gatunkiDrzew ? wynik.propy.filter((p) => p.rodzina !== 'las') : wynik.propy, zestaw, uwaga });
      scena.add(propyW.grupa);
      wyp = { wynik, siatki: siatkiW, propy: propyW };
    } catch (e) {
      uwaga(`wypełnienia: ${e?.message || e}`);
      zglos(`Wypełnienia: ${e?.stack || e}`);
      wyp = null;
    }
    tWyp = performance.now() - t3;
  }

  // — LASY: mapa pokrycia terenu za obrysem (grunt: łąki, ściółka, barwa koron z daleka) i drzewa gatunków — komórki
  //   lasu wokół kadru (budżet klatki) + drzewa wypełnień (`lasy3D.js`)
  let lasy = null, mapaL = null, tLasy = 0;
  if (LASY_ON && zestawDrzew) {
    kurtyna('lasy…');
    await new Promise((ok) => setTimeout(ok, 0));
    const t4 = performance.now();
    try {
      if (plan) {
        mapaL = mapaLasow(plan);
        const n = mapaL.W * mapaL.H, dane = new Uint8Array(n * 4);
        for (let k = 0; k < n; k++) { dane[4 * k] = mapaL.las[k]; dane[4 * k + 1] = mapaL.laka[k]; dane[4 * k + 2] = mapaL.typ[k]; dane[4 * k + 3] = mapaL.wiek[k]; }
        const ks = scenaApi?.kierunek;
        ustawPokrycie(U, { dane, W: mapaL.W, H: mapaL.H, x0: mapaL.x0, y0: mapaL.y0, krok: mapaL.krok }, ks ? [ks.x, ks.y] : null);
      }
      lasy = utworzLasy({ zestaw: zestawDrzew, katalog: gatunkiDrzew, mapa: mapaL, drzewa: drzewaLas, uwaga });
      // A/B pomiaru (narzędzia): `?lasyCien=0` — poziom daleki bez rzucania cienia (w biegu: `__drogi.lasy.cien(false)`)
      if (P.get('lasyCien') === '0') lasy.cien(false);
      scena.add(lasy.grupa);
    } catch (e) {
      uwaga(`lasy: ${e?.message || e}`);
      zglos(`Lasy: ${e?.stack || e}`);
      lasy = null;
    }
    tLasy = performance.now() - t4;
  }

  // — Bellator (przed rozgrzewką: jego materiały kompilują się pod kurtyną razem z miastem)
  let lot = null;
  if (STATEK) {
    kurtyna('Bellator…');
    try {
      const [{ zbudujBellatora }, L, BW] = await Promise.all([import('./miasto-lot/bellator.js'), import('./miasto-lot/lot.js'), import('./miasto-lot/bronWReku.js')]);
      const model = await zbudujBellatora({ uwaga });
      scena.add(model.grupa);
      lot = { model, L, stan: null, wejscie: L.wejscieLotu(), zegar: { zapas: 0 }, poza: {}, kursor: null, zoomCel: 1, oknoR: 0, t: NaN };
      // BROŃ W RĘKU (`bronWReku.js`): grupy broni z cyfrą (1 Tempest, 2 Yamato L, 3–5 rakiety i bomby, 6 Helios PD),
      // LPM — spust grupy w ręku; moduły broni dopisują się w bloku zniszczeń (`bron.dodaj`), strona woła `bron.klatka`
      lot.BW = BW;
      lot.bron = BW.utworzBronWReku({ domyslna: 'tempest' });
    } catch (e) {
      uwaga(`Bellator: ${e?.message || e}`);
      zglos(`Bellator: ${e?.stack || e}`);
    }
  }
  // — ZNISZCZENIA (etap 2): atlas skóry budynków, solver i obraz wokseli, kernele i strzelanie — pod kurtyną
  let zn = null, strz = null, wyb = null;
  if (lot && miasto && ZNISZCZENIA) {
    kurtyna('fizyka zniszczeń: skóra budynków…');
    try {
      const [Z, S, Wy] = await Promise.all([import('./miasto-lot/zniszczenia.js'), import('./miasto-lot/strzelanie.js'), import('./miasto-lot/wybuchyTrafien.js')]);
      // wybuchy trafień (błysk, kula ognia, dym, pył, iskry, odłamki) — efekt obrazu niezależny od krateru solvera
      wyb = Wy.utworzWybuchy({ scena, U: mat.U });
      if (CEL) kurtyna('fizyka zniszczeń: cel na wokselach…');
      zn = await Z.utworzZniszczenia({ renderer, scena, miasto, U: mat.U, kompiluj: compileAsyncNaCelu, uwaga, geometriaKadluba: lot.model.geometriaKadluba, wybuchy: wyb, ...(CEL ? { cele: CEL } : {}), ...(BUDOWLA ? { budowla: BUDOWLA } : {}) });
      kurtyna('fizyka zniszczeń: kernele…');
      await zn.rozgrzej();
      // KRATERY W GRUNCIE (`krateryGruntu.js`, osobna siatka nad gruntem — Yamato, bomby; ślady Tempesta i Heliosa) —
      // `lot.kratery` dla modułów broni; tylko na lądzie (brzeg morza i kanał z planu)
      const KR = await import('./miasto-lot/krateryGruntu.js');
      lot.kratery = KR.utworzKratery({ scena, U: mat.U, czyLad: plan ? ladPlanu(plan) : null });
      lot.bron.dodajRozgrzewke(() => lot.kratery.rozgrzewka());
      lot.bron.naOdbudowe(() => { lot.kratery.wyczysc(); wyb.wyczysc(); });
      // broń w ręku: grupy wież (1 Tempest, 2 Yamato L, 6 Helios PD) — trafienia wg broni
      strz = S.utworzStrzelanie({ scena, okret: lot.model, zniszczenia: zn, wybuchy: wyb, kratery: lot.kratery, bron: lot.bron });
      // RAKIETY I BOMBY (`rakietyIBomby.js`): grupy 3 — rakiety, 4 — bomba atomowa, 5 — bomba plazmowa; światło wybuchu
      // w scenie przed kompilacją (zestaw świateł w kluczu każdego materiału), post — refrakcja fali i błysk (niżej)
      const RB = await import('./miasto-lot/rakietyIBomby.js');
      lot.bomby = RB.utworzRakietyIBomby({ scena, renderer, miasto, zn, wyb, U: mat.U, okret: lot.model, kratery: lot.kratery, bron: lot.bron, slonce: RB.kierunekSlonca(scenaApi) });
    } catch (e) {
      uwaga(`zniszczenia: ${e?.message || e}`);
      zglos(`Zniszczenia: ${e?.stack || e}`);
      zn = null; strz = null; wyb = null;
      if (lot) lot.bomby = null;
    }
  }
  // — DALEKIE MIASTO: budowle generatora poza oknem zabudowy jako pudła z atlasu skóry (przy oddaleniu całe miasto)
  let dal = null;
  if (zn && miasto) {
    try {
      const D = await import('./miasto-lot/dalekieMiasto.js');
      dal = D.utworzDalekieMiasto({ miasto, atlas: zn.atlas, U: mat.U });
      scena.add(dal.siatka);
      // bryła z części szablonu wokseli (podest, wieże) — szablony przychodzą z wątku budowy w tle
      for (const [plik, sz] of zn.szablony) dal.ustawCzesci(plik, sz);
      zn.poSzablonie.push((plik, sz) => dal.ustawCzesci(plik, sz));
      // place z budowlami specjalnymi (cele) poza oknem zabudowy nie pustoszeją (kilka siatek; lampy dalej tylko w oknie)
      miasto.okno.celeZawsze = true;
    } catch (e) {
      uwaga(`dalekie miasto: ${e?.message || e}`);
      zglos(`Dalekie miasto: ${e?.stack || e}`);
      dal = null;
    }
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
  // Punkt kamery (widok.x, widok.y, widok.z): bez okrętu z = 0 (grunt), w locie — okręt (środek kadru na nim).
  const widok = {
    x: 0, y: 0, z: 0, zoom: 1, pochylenie: ogranicz(liczba('pochylenie', RAZEM ? 40 : 55), 10, 80),
    kurs: RAZEM ? Math.PI / 2 : (plan.siatka ? Math.atan2(plan.siatka.u[1], plan.siatka.u[0]) : 0) + Math.PI / 4
  };
  const przod = () => [Math.cos(widok.kurs), Math.sin(widok.kurs)];
  const prawo = () => { const f = przod(); return [f[1], -f[0]]; };
  function ustawKamere() {
    const f = przod(), th = widok.pochylenie * DEG;
    const vx = f[0] * Math.sin(th), vy = f[1] * Math.sin(th), vz = -Math.cos(th);
    const w = innerWidth / (2 * widok.zoom), h = innerHeight / (2 * widok.zoom);
    // NEAR / FAR z wysokości kadru: punkt ekranu s (w górę kadru) na wysokości H leży na głębokości
    // D + s · tg θ − (H − z) / cos θ (z — wysokość punktu kamery). Dawne stałe ±3 km przy oddaleniu (zoom 0,15 przy
    // 1440 px: grunt ±4 km głębi) obcinały górną ćwiartkę kadru — miasto i grunt znikały. Od góry: budowle do ~700 m,
    // okręt, dym i odłamki nad nim; od dołu woda i kratery.
    const zK = Math.max(0, widok.z), H_GORA = Math.max(2500, zK + 1500), H_DOL = -150, ZAPAS = 200;
    const gN = h * Math.tan(th) + (H_GORA - zK) / Math.cos(th) + ZAPAS;
    const gF = h * Math.tan(th) + (zK - H_DOL) / Math.cos(th) + ZAPAS;
    const D = Math.max(DYST, gN + 100);
    kam.position.set(widok.x - vx * D, widok.y - vy * D, widok.z - vz * D);
    kam.up.set(0, 0, 1);
    kam.lookAt(widok.x, widok.y, widok.z);
    kam.left = -w; kam.right = w; kam.top = h; kam.bottom = -h;
    kam.near = D - gN; kam.far = D + gF;
    kam.updateProjectionMatrix();
    kam.updateMatrixWorld();
    // STYL TERRA NOVA: poziom szczegółu na egzemplarz (bryła widzenia z kamery, ten sam zoom dla wszystkich w kamerze
    // ortograficznej, cień w kuli okna zabudowy); `?lodEgz=0` — dawny próg dla całego okna (pomiar A/B jak na stronie budowy)
    if (budTn) {
      const c = srodekGruntu();
      // kula rzucających cień: środek kadru na gruncie i pół przekątnej kadru + 300 m (krok 250 m, jak strona budowy) —
      // nie całe okno zabudowy: bryły dalekie tn-1 są gęste (okno 2,5 km: ~5 tys. budowli, 13,6 mln trójkątów w cieniu)
      const ph = h / Math.cos(th);
      cienTn.x = Math.round(c[0] / 250) * 250; cienTn.y = Math.round(c[1] / 250) * 250;
      cienTn.R = Math.min(3500, Math.ceil((Math.sqrt(w * w + ph * ph) + 300) / 250) * 250);
      // prostokąt kadru na gruncie (osie ekranu, krok 50 m) — przy kadrze 32:9 koło łapało ~6× więcej rzucających cień
      cienTn.fx = Math.cos(widok.kurs); cienTn.fy = Math.sin(widok.kurs);
      cienTn.pw = Math.ceil((w + 200) / 50) * 50; cienTn.ph = Math.ceil((ph + 200) / 50) * 50;      // + zaokrąglenie środka (≤ 177 m)
      const tL = performance.now();
      if (budTn.ustawZoom(widok.zoom * dpr, { x: c[0], y: c[1], kurs: widok.kurs, pw: w, ph: h / Math.cos(th) },
        P.get('lodEgz') !== '0' ? { kam, wysPx: innerHeight * dpr, cien: cienTn } : null)) S.cienKlatki = Math.max(S.cienKlatki, 1);
      const dL = performance.now() - tL;
      S.tnLodMs = S.tnLodMs ? S.tnLodMs * 0.95 + dL * 0.05 : dL;
      S.tnLodMaks = Math.max(S.tnLodMaks || 0, dL);
    }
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
    if (PLANSZA) return kadrPlanszy(STREFY_PLANSZY, kadr);
    // POZIOM ZABUDOWY (kadry `poziom1`…`poziom3`; poziom 4 MEGA — centrum): dzielnica tego poziomu z największą liczbą
    // budowli (`uklad.poziomy` — koło centrum i próg średniej); bez poziomów — dzielnica typu jak poziom
    if (/^poziom[1-3]$/.test(kadr) && miasto) {
      const lv = Number(kadr.slice(-1)), uk = miasto.uklad, pz = uk.poziomy;
      const ile = new Map();
      // styl Terra Nova: liczba z układu wejścia (`zrodlo`) — oba style pokazują te same miejsca
      for (const p of (uk.zrodlo || uk).pozycje) ile.set(p.dzielnica, (ile.get(p.dzielnica) || 0) + 1);
      const lvDz = (d) => (pz ? poziomMiejsca(d, d.x, d.y, { centrum: pz.centrum, rhoSrednia: pz.rhoSrednia }) : d.typ === 'mieszkaniowa' ? 3 : d.typ === 'obrzeza' ? (d.rho <= 0.87 ? 2 : 1) : 4);
      const kand = uk.dzielnice.filter((d) => lvDz(d) === lv).sort((a, b) => (ile.get(b.id) || 0) - (ile.get(a.id) || 0));
      if (kand.length) return { x: kand[0].x, y: kand[0].y, szer: 1500 };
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
    // LASY: skraj lasu przy autostradzie wylotowej za obrysem, krawędź miasta z lasem, największy park planu
    if (kadr === 'park' && plan) {
      let best = null, bp = 0;
      for (const pk of parkiPlanu(plan)) {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, pole = 0;
        for (const q of pk.czworokaty) {
          for (const [x, y] of q) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
          let a = 0; for (let k = 0; k < 4; k++) a += q[k][0] * q[(k + 1) % 4][1] - q[(k + 1) % 4][0] * q[k][1]; pole += Math.abs(a) / 2;
        }
        if (pole > bp) { bp = pole; best = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, szer: Math.max(500, (x1 - x0) * 1.35) }; }
      }
      if (best) return best;
    }
    if (kadr === 'las' && plan) {
      // punkt wylotu za obrysem (≥ 250 m) z największą gęstością lasu po bokach (pas 60–300 m od osi); kadr na skraju
      let best = null, bs = -1;
      for (const a of plan.arterie) {
        const p = a.wylot;
        if (!p || p.length < 2) continue;
        for (let k = 1; k < p.length; k++) {
          const dx = p[k][0] - p[k - 1][0], dy = p[k][1] - p[k - 1][1], L = Math.hypot(dx, dy) || 1;
          for (let s = 0; s <= L; s += 60) {
            const x = p[k - 1][0] + (dx * s) / L, y = p[k - 1][1] + (dy * s) / L;
            if (Math.hypot(x, y) < promienObrysuZ(plan.obrys, x, y) + 250) continue;
            for (const str of [-1, 1]) {
              let g = 0;
              if (mapaL) for (const o of [80, 140, 200, 260]) g += probkaMapy(mapaL, 'las', x - (dy / L) * o * str, y + (dx / L) * o * str);
              if (g > bs) { bs = g; best = { x: x - (dy / L) * 90 * str, y: y + (dx / L) * 90 * str, szer: 1000 }; }
            }
          }
        }
      }
      if (best) return best;
    }
    if (kadr === 'skraj' && plan) {
      // kierunek z najgęstszym lasem tuż za obrysem; kadr na krawędzi miasta
      let best = null, bs = -1;
      for (let k = 0; k < 128; k++) {
        const t = (k / 128) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
        const R0 = promienObrysuZ(plan.obrys, c, s);
        let g = 0;
        if (mapaL) for (const o of [120, 220, 320, 420]) g += probkaMapy(mapaL, 'las', (R0 + o) * c, (R0 + o) * s);
        if (g > bs) { bs = g; best = { x: (R0 + 60) * c, y: (R0 + 60) * s, szer: 1500 }; }
      }
      if (best) return best;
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
      // w locie kadr przenosi okręt (wysokość, kurs i zoom zostają); bez okrętu — kamera na kadr
      if (lot?.stan) { lot.L.przeniesLot(lot.stan, m.x, m.y); lot.zegar.zapas = 0; } else { widok.x = m.x; widok.y = m.y; widok.zoom = innerWidth / m.szer; }
      for (const id of KADRY) $(`k-${id}`)?.classList.toggle('wl', id === v.kadr);
    }
    if (Number.isFinite(v.zoom) && v.zoom > 0) { widok.zoom = v.zoom; if (lot) lot.zoomCel = v.zoom; }
    if (lot?.stan && (Number.isFinite(v.x) || Number.isFinite(v.y))) {
      lot.L.przeniesLot(lot.stan, Number.isFinite(v.x) ? v.x : lot.stan.x, Number.isFinite(v.y) ? v.y : lot.stan.y);
    } else {
      if (Number.isFinite(v.x)) widok.x = v.x;
      if (Number.isFinite(v.y)) widok.y = v.y;
    }
    if (Number.isFinite(v.pochylenie)) widok.pochylenie = ogranicz(v.pochylenie, 10, 80);
    if (lot?.stan) { widok.x = lot.stan.x; widok.y = lot.stan.y; widok.z = lot.stan.z; }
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
    if (wyp) wyp.propy.ustawNoc(noc);
    if (lasy) lasy.ustawNoc(noc);
    $('p-pora').textContent = noc ? 'Dzień' : 'Noc';
    S.cienKlatki = Math.max(S.cienKlatki, 1);
  }

  // — post: pass (MSAA 4, HDR) → bloom gry → ACES gry → sRGB (+ dither)
  const pipeline = new THREE.RenderPipeline(renderer);
  const scenePass = pass(scena, kam, { samples: 4 });
  const kolor = hdrBezpieczny(scenePass.getTextureNode('output'));
  const bloom = nodeObject(new BloomGry(kolor, BLOOM_DEFAULTS.strength, BLOOM_DEFAULTS.radius, BLOOM_DEFAULTS.threshold));
  const uEksp = uniform(ogranicz(liczba('eksp', 1), 0.05, 8));
  // bomby (`bombyObraz.js`): fala jako SAMA REFRAKCJA — scena i bloom próbkowane z przesuniętym UV (bloom liczony z obrazu
  // bez przesunięcia), błysk wybuchu (światło dodane i mnożnik); bez wybuchu przesunięcie 0 i błysk 0
  const postB = lot?.bomby?.post ?? null;
  const kolorP = postB ? hdrBezpieczny(texture(scenePass.getTextureNode('output'), postB.uvPostu, float(0))) : kolor;
  const bloomP = postB ? texture(bloom.getTextureNode(), postB.uvPostu, float(0)) : bloom;
  const lin0 = max(kolorP.rgb.add(bloomP.rgb), vec3(0.0)).mul(uEksp);
  const lin = postB ? postB.blyskPostu(lin0) : lin0;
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
  // w locie kamera idzie za okrętem — przeciąganie nie przesuwa widoku; kursor to cel wież
  kanwa.addEventListener('pointerdown', (e) => { if (e.button !== 0 || lot) return; ciag = { x: e.clientX, y: e.clientY, id: e.pointerId }; kanwa.setPointerCapture(e.pointerId); kanwa.classList.add('ciagnie'); });
  if (lot) {
    document.body.classList.add('lot');
    kanwa.addEventListener('pointermove', (e) => { lot.kursor = { x: e.clientX, y: e.clientY }; });
    kanwa.addEventListener('pointerleave', () => { lot.kursor = null; });
    // LPM trzymany — ogień baterii głównej (etap 2); puszczony gdziekolwiek (także poza kanwą) — koniec ognia
    if (zn) {
      kanwa.addEventListener('pointerdown', (e) => { if (e.button === 0) { lot.bron.spust(true); lot.kursor = { x: e.clientX, y: e.clientY }; } });
      window.addEventListener('pointerup', (e) => { if (e.button === 0) lot.bron.spust(false); });
    }
  }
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
    // w locie: zoom wokół okrętu (środek kadru), płynnie do celu
    if (lot) { lot.zoomCel = ogranicz(lot.zoomCel * Math.exp(-e.deltaY * 0.0015), KADR_LOTU.zoomMin, KADR_LOTU.zoomMax); return; }
    const przed = gruntPod(e.clientX, e.clientY);
    widok.zoom = ogranicz(widok.zoom * Math.exp(-e.deltaY * 0.0015), 0.04, 40);
    ustawKamere();
    const po = gruntPod(e.clientX, e.clientY);
    if (przed && po) { widok.x += przed[0] - po[0]; widok.y += przed[1] - po[1]; ustawKamere(); }
  }, { passive: false });
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
    if (e.code === 'KeyN') ustawPore(S.pora === 'noc' ? 'dzien' : 'noc');
    else if (e.code === 'KeyO' && zn) { zn.odbuduj(); lot?.bron?.odbuduj(); }
    // w locie cyfry wybierają broń w ręku (kadry — przyciski panelu); bez okrętu cyfry przenoszą kamerę do kadrów
    else if (lot?.bron) { if (lot.bron.klawisz(e.code)) e.preventDefault(); }
    else if (/^Digit[1-9]$/.test(e.code) && KADRY[Number(e.code.slice(5)) - 1]) ustawWidok({ kadr: KADRY[Number(e.code.slice(5)) - 1] });
  });
  // — klawisze lotu (trzymane): jak w grze W / S / A / D / Q / E / Shift, do tego pion Spacja / C (decyzja użytkownika
  //   2026-12-06, plan lotu góra / dół w grze: w górę Spacja, w dół C — lewy Ctrl odpadł, bo Ctrl + W zamyka kartę Chrome)
  const KLAWISZE_LOTU = Object.freeze({
    KeyW: 'naprzod', KeyS: 'wstecz', KeyA: 'lewo', KeyD: 'prawo', KeyQ: 'bokL', KeyE: 'bokP',
    Space: 'gora', KeyC: 'dol', ShiftLeft: 'dopalacz', ShiftRight: 'dopalacz'
  });
  if (lot) {
    const trzymane = new Set();
    const przelicz = () => {
      const w = lot.wejscie;
      for (const k of Object.keys(w)) w[k] = false;
      for (const code of trzymane) w[KLAWISZE_LOTU[code]] = true;
    };
    window.addEventListener('keydown', (e) => {
      const akcja = KLAWISZE_LOTU[e.code];
      if (!akcja || e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      e.preventDefault();
      trzymane.add(e.code);
      przelicz();
    });
    window.addEventListener('keyup', (e) => { if (trzymane.delete(e.code)) przelicz(); });
    // utrata fokusu (inne okno, karta w tle) puszcza klawisze — okręt nie leci dalej sam (i nie strzela)
    const pusc = () => { trzymane.clear(); przelicz(); lot.bron?.spust(false); };
    window.addEventListener('blur', pusc);
    document.addEventListener('visibilitychange', () => { if (document.hidden) pusc(); });
  }
  for (const id of KADRY) $(`k-${id}`)?.addEventListener('click', (e) => { ustawWidok({ kadr: id }); e.currentTarget.blur(); });
  $('p-pora').addEventListener('click', (e) => { ustawPore(S.pora === 'noc' ? 'dzien' : 'noc'); e.currentTarget.blur(); });
  window.addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); ustawKamere(); });

  // — klatka
  /** Grunt w środku kadru [x, y] — punkt kamery rzucony wzdłuż promienia widoku na z = 0 (bez okrętu: sam punkt). */
  const _srodek = [0, 0];
  /** Okno propów wypełnień: środek widocznego gruntu, pół przekątnej kadru [m] i zoom; true — okno przeliczone. */
  function oknoWypelnien() {
    const c = srodekGruntu(), th = widok.pochylenie * DEG;
    const w = innerWidth / (2 * widok.zoom), h = innerHeight / (2 * widok.zoom) / Math.cos(th);
    return wyp.propy.ustawWidok(c[0], c[1], Math.sqrt(w * w + h * h), widok.zoom);
  }
  /** Okno lasów: środek widocznego gruntu, półboki widocznego prostokąta [m] (x, y) i zoom; komórki w budżecie klatki. */
  function oknoLasow(przygotuj = false) {
    const c = srodekGruntu(), th = widok.pochylenie * DEG;
    const pw = innerWidth / (2 * widok.zoom), ph = innerHeight / (2 * widok.zoom) / Math.cos(th);
    if (przygotuj) { lasy.przygotuj(c[0], c[1], pw, ph, widok.zoom); return true; }
    lasy.ustawWidok(c[0], c[1], pw, ph, widok.zoom);
    return lasy.klatka();
  }
  function srodekGruntu() {
    const f = przod(), k = Math.max(0, widok.z) * Math.tan(widok.pochylenie * DEG);
    _srodek[0] = widok.x + f[0] * k; _srodek[1] = widok.y + f[1] * k;
    return _srodek;
  }

  // — LOT: krok fizyki (60 Hz) i poza obrazu, kamera za okrętem, cel wież, okno zabudowy na cały widok
  const _cel3 = new THREE.Vector3();
  function klatkaLotu(teraz) {
    const dt = Number.isFinite(lot.t) ? ogranicz((teraz - lot.t) / 1000, 0, 0.25) : 0;
    lot.t = teraz;
    // etap 2: po każdym kroku lotu krok solvera wokseli (kadłub z pozą kroku — taran)
    const a = lot.L.prowadzLot(lot.stan, lot.wejscie, dt, lot.zegar, 0.25, zn ? zn.krok : null);
    const poza = lot.L.pozaLotu(lot.stan, a, lot.poza);
    widok.zoom += (lot.zoomCel - widok.zoom) * (1 - Math.exp(-dt * 10));
    widok.x = poza.x; widok.y = poza.y; widok.z = poza.z;
    // narzędzia (`__drogi.lot.kameraPrzes = [dx, dy]`): środek kadru przesunięty od okrętu (kadr na cel na wokselach)
    if (lot.kameraPrzes) { widok.x += lot.kameraPrzes[0]; widok.y += lot.kameraPrzes[1]; }
    // narzędzia (`__drogi.cele.kamera(k)`): kadr za celem k (okręt na wokselach), interpolowany jak śpiący model
    if (lot.kameraSwiat) { widok.x = lot.kameraSwiat[0]; widok.y = lot.kameraSwiat[1]; widok.z = lot.kameraSwiat[2]; }
    if (lot.kameraCel != null && zn?.cele) { const c = zn.cele.cele[lot.kameraCel]; if (c) { widok.x = c.p.x + (c.x - c.p.x) * a; widok.y = c.p.y + (c.y - c.p.y) * a; widok.z = c.z; } }
    ustawKamere();
    // cel wież: punkt pod kursorem — śpiący budynek (kolumny szablonu), woksele (odczyt GPU) albo grunt
    let cel = null, celB = null;
    // narzędzia (`__drogi.cele.celuj(k)`): kursor idzie za punktem celu k (okręt na wokselach)
    // narzędzia: kursor na punkcie świata (`__drogi.budowla.celuj`) i kadr na punkcie (`__drogi.budowla.kamera`)
    if (lot.celujSwiat) {
      const v = _cel3.set(lot.celujSwiat[0], lot.celujSwiat[1], lot.celujSwiat[2]).project(kam);
      lot.kursor = { x: (v.x * 0.5 + 0.5) * innerWidth, y: (0.5 - v.y * 0.5) * innerHeight };
    }
    if (lot.celujCel && zn?.cele) {
      const q = lot.celujCel, v = zn.cele.punkt(q.k, q.lx, q.ly, q.lz, _cel3).project(kam);
      lot.kursor = { x: (v.x * 0.5 + 0.5) * innerWidth, y: (0.5 - v.y * 0.5) * innerHeight };
    }
    if (lot.kursor) {
      ndc.set((lot.kursor.x / innerWidth) * 2 - 1, 1 - (lot.kursor.y / innerHeight) * 2);
      ray.setFromCamera(ndc, kam);
      const tG = ray.ray.intersectPlane(plaszcz, pkt) ? ray.ray.origin.distanceTo(pkt) : Infinity;
      if (zn) {
        const c = zn.cel(ray.ray.origin, ray.ray.direction, tG);
        if (Number.isFinite(c.t)) { cel = _cel3.copy(ray.ray.direction).multiplyScalar(c.t).add(ray.ray.origin); celB = c.b; }
        lot.celZrodlo = c.zrodlo;
      } else if (Number.isFinite(tG)) cel = _cel3.copy(pkt);
    }
    lot.model.ustaw(poza, kam, widok.zoom, cel, dt);
    if (zn) {
      // kadr na gruncie dla wypierania z pełnej puli (najpierw to, czego nie widać)
      const c = srodekGruntu(), f = przod(), th = widok.pochylenie * DEG;
      zn.ustawKadr(c[0], c[1], f[0], f[1], innerWidth / (2 * widok.zoom), innerHeight / (2 * widok.zoom) / Math.cos(th), Math.tan(th));
      zn.klatka(a, lot.stan);
    }
    // broń w ręku (`bronWReku.js`): spust grupy w ręku (LPM), pociski i wiązki wszystkich grup, moduły rakiet i bomb
    if (lot.bron) {
      const k = lot.kBron || (lot.kBron = { dt: 0, kamera: kam, cel: null, budynek: null, zrodlo: 'grunt', stan: null, okret: lot.model, czas: 0 });
      k.dt = dt; k.cel = cel; k.budynek = celB; k.zrodlo = lot.celZrodlo ?? 'grunt'; k.stan = lot.stan; k.czas = teraz / 1000;
      lot.bron.klatka(k);
    }
    if (lot.kratery) lot.kratery.klatka(teraz / 1000, kam);
    if (wyb) wyb.klatka(dt, kam);
    if (miasto) {
      // promień okna = pół przekątnej widocznego gruntu + zapas, krokiem 500 m (bez przeliczeń przy każdym ruchu kółka)
      const O = KADR_LOTU.okno;
      const w = innerWidth / (2 * widok.zoom), h = innerHeight / (2 * widok.zoom) / Math.cos(widok.pochylenie * DEG);
      // (`lot.oknoMaks` — narzędzia: A/B tych samych budynków jako modele GLB i jako pudła dalekiego miasta)
      const R = Math.min(lot.oknoMaks ?? O.maks, Math.max(lot.oknoBaza, Math.ceil((Math.sqrt(w * w + h * h) + O.zapas) / O.krok) * O.krok));
      if (R !== lot.oknoR) { lot.oknoR = R; miasto.ustawOkno(R); }
    }
    // okręt rzuca cień i rusza się co klatkę — mapa cienia co klatkę (A/B: `__drogi.lot.cienCoKlatke = false`)
    if (lot.cienCoKlatke !== false) slonce.shadow.needsUpdate = true;
    if (lot.hud && teraz - lot.hudT > 100) {
      lot.hudT = teraz;
      let z = null;
      if (zn) { const st = zn.stats(); z = { zyje: st.zyjace, wezly: st.wezly, gotowe: st.szablony, wszystkie: st.modele }; }
      lot.hud(lot.stan, z);
    }
  }

  // odstępy klatek (pomiar narzędzi: p50 / p95 / maks. z ostatnich 240)
  const odstepy = new Float32Array(240);
  let odstepN = 0, odstepT = NaN;
  const gpuR = new Float32Array(120), gpuC = new Float32Array(120);
  let gpuN = 0;
  /** p50 / p95 / maks. z pierścienia (ostatnie `n` wpisów). */
  const rozklad = (ring, n) => { n = Math.min(n, ring.length); if (!n) return null; const a = Array.from(ring.subarray(0, n)).sort((p, q) => p - q); return { p50: +a[Math.floor(n * 0.5)].toFixed(2), p95: +a[Math.floor(n * 0.95)].toFixed(2), maks: +a[n - 1].toFixed(2), n }; };
  function klatka() {
    try {
      const tk = performance.now();
      if (Number.isFinite(odstepT)) odstepy[odstepN++ % odstepy.length] = tk - odstepT;
      odstepT = tk;
      if (lot?.stan) klatkaLotu(tk);
      if (S.cienKlatki > 0) { S.cienKlatki--; slonce.shadow.needsUpdate = true; }
      // osiedla: okno zabudowy idzie za gruntem w środku kadru (przeliczenie po przesunięciu; wtedy też bryła cienia)
      if (miasto) { const c = srodekGruntu(); if (miasto.klatka(c[0], c[1])) cienMiasta(); }
      if (wyp) { if (oknoWypelnien()) S.cienKlatki = Math.max(S.cienKlatki, 1); wyp.propy.czas(tk / 1000); }
      if (lasy) { if (oknoLasow()) S.cienKlatki = Math.max(S.cienKlatki, 1); lasy.czas(tk / 1000); }
      if (budTn) budTn.ustawCzas(tk / 1000);       // ekrany, neony i witryny handlu Terra Novy (`hak.terraNova.zamrozCzas`)
      const t = performance.now();
      pipeline.render();
      S.renderMsOstatni = performance.now() - t;
      if (GPU_CZAS && !S.gpuCzyta) {
        S.gpuCzyta = true;
        Promise.all([renderer.resolveTimestampsAsync('render'), renderer.resolveTimestampsAsync('compute')]).then(([r, c]) => {
          if (Number.isFinite(r)) gpuR[gpuN % gpuR.length] = r;
          gpuC[gpuN % gpuC.length] = Number.isFinite(c) ? c : 0;
          if (Number.isFinite(r)) gpuN++;
          S.gpuCzyta = false;
        }, () => { S.gpuCzyta = false; });
      }
      S.renderMs = S.renderMs ? S.renderMs * 0.9 + S.renderMsOstatni * 0.1 : S.renderMsOstatni;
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
  if (lot) {
    // okręt nad punktem kadru startowego, dziobem na północ; kadr lotu: wysokość okna ≈ KADR_LOTU.wysokosc metrów
    const m = miejsce(S.kadr);
    lot.stan = lot.L.utworzLot({ x: m.x, y: m.y });
    lot.oknoBaza = miasto ? miasto.okno.R : 0;
    // szablony wokseli: wątek budowy, od modeli najbliżej okrętu (w tle — pod kurtyną i po niej)
    if (zn) zn.zaplanuj(m.x, m.y);
    if (zn?.cele) zn.cele.ustawStart({ x: lot.stan.x, y: lot.stan.y, z: lot.stan.z, kurs: lot.stan.kurs });
    if (zn?.budowla) zn.budowla.ustawStart({ x: lot.stan.x, y: lot.stan.y, z: lot.stan.z, kurs: lot.stan.kurs });
    lot.zoomCel = widok.zoom = liczba('zoom', 0) > 0 ? liczba('zoom', 1) : ogranicz(innerHeight / KADR_LOTU.wysokosc, KADR_LOTU.zoomMin, KADR_LOTU.zoomMax);
    lot.hud = zbudujHudLotu(lot.bron, lot.BW);
    lot.hudT = -1e9;
    klatkaLotu(performance.now());
  }
  if (miasto) { const c = srodekGruntu(); if (miasto.klatka(c[0], c[1])) cienMiasta(); }
  if (wyp) oknoWypelnien();
  if (lasy) oknoLasow(true);
  kurtyna('kompilacja shaderów…');
  const tR = performance.now();
  scena.updateMatrixWorld(true);
  // osiedla: każda partia z licznikiem instancji ≥ 2 na czas kompilacji i klatek pod kurtyną (jak strona budynków)
  const przywrocInstancje = miasto ? miasto.wymusInstancje() : null;
  // woksele, gruz, pył i smugi pocisków: liczniki ≥ 2 na czas kompilacji i klatek pod kurtyną (pass sceny i cienia)
  const przywrocZn = zn ? zn.rozgrzewkaSiatek() : null;
  // broń w ręku: siatki modułów broni (smugi pocisków, kratery w gruncie, rakiety i bomby) — przez rejestr
  const przywrocStrz = lot?.bron ? lot.bron.rozgrzewka() : null;
  const przywrocWyb = wyb ? wyb.rozgrzewka() : null;
  const przywrocDal = dal ? dal.rozgrzewka() : null;
  // wypełnienia: partie propów (też bryły koron drzew) z licznikiem ≥ 2 — pass sceny i cienia
  const przywrocWyp = wyp ? wyp.propy.wymusInstancje() : null;
  // lasy: trzy poziomy szczegółu każdej pozycji katalogu z licznikiem ≥ 2 i z cieniem (pass sceny i cienia)
  const przywrocLas = lasy ? lasy.wymusInstancje() : null;
  // Terra Nova: każda partia (bryła daleka i model z bliska) z licznikiem ≥ 2, oba poziomy widoczne (pass sceny i cienia)
  const przywrocTn = budTn ? budTn.wymusInstancje() : null;
  if (renderer.info.calls === 0) renderer.info.calls = 1;
  {
    const poprz = renderer.getRenderTarget();
    try { renderer.setRenderTarget(scenePass.renderTarget); await compileAsyncNaCelu(renderer, scena, kam); } finally { renderer.setRenderTarget(poprz); }
  }
  renderer.setAnimationLoop(klatka);
  await czekajKlatek(4);
  if (przywrocZn) przywrocZn();
  if (przywrocStrz) przywrocStrz();
  if (przywrocWyb) przywrocWyb();
  if (przywrocDal) przywrocDal();
  if (przywrocWyp) przywrocWyp();
  if (przywrocLas) przywrocLas();
  if (przywrocTn) { przywrocTn(); ustawKamere(); S.cienKlatki = Math.max(S.cienKlatki, 2); }
  if (przywrocInstancje) { przywrocInstancje(); S.cienKlatki = Math.max(S.cienKlatki, 2); await czekajKlatek(2); }
  const tRozgrzewki = performance.now() - tR;
  const tGotowe = performance.now() - T_START;

  // pomiar (`?gpuCzas=1`): po zmianie widoku pierścienie czasów GPU i odstępów od nowa — stats() opisuje ten kadr
  hak.setView = (v) => { if (GPU_CZAS) { gpuN = 0; odstepN = 0; } return ustawWidok(v); };
  hak.runFrames = (n = 1) => czekajKlatek(n);
  // miejsca wypełnień ({ rodzaj: 'zabawa' | 'plac' | 'ogrod', x, y, r }) — narzędzie zrzutów (`drogi-zrzuty.mjs --miejsca`)
  hak.miejscaWypelnien = () => (wyp ? wyp.wynik.miejsca : []);
  hak.stats = () => ({
    kadr: S.kadr, pora: S.pora, widok: { ...widok },
    tryb: PLANSZA ? 'plansza' : RAZEM ? 'razem' : 'drogi',
    czasy: { planMs: Math.round(tPlan), gruntMs: Math.round(tGrunt), osiedlaMs: Math.round(tOsiedla), wypelnieniaMs: Math.round(tWyp), rozgrzewkaMs: Math.round(tRozgrzewki), odStartuMs: Math.round(tGotowe) },
    wypelnienia: wyp ? { liczby: wyp.wynik.liczby, grunt: wyp.wynik.dane.liczby, trojkatyGruntu: wyp.siatki.trojkaty, propy: wyp.propy.stats() } : null,
    lasy: lasy ? { ...lasy.stats(), mapa: mapaL ? mapaL.liczby : null, budowaMs: Math.round(tLasy) } : null,
    osiedla: miasto ? (() => { const st = miasto.stats(); return { okno: st.okno, pozycje: st.uklad.pozycje, liczby: st.uklad.liczby, partie: st.partie, lz: st.lz, ccg: st.ccg, zestaw: st.zestaw }; })() : null,
    styl: STYL_TN ? 'terranova' : 'megamiasto',
    terraNova: budTn ? { budowle: budTn.liczba, przeklad: miasto.uklad.terraNova.liczby, przekladMs: miasto.uklad.terraNova.czasMs, modele: miasto.uklad.terraNova.modele.length, budowaMs: Math.round(tBudTn), lodCpuMs: +(S.tnLodMs || 0).toFixed(3), lodCpuMaksMs: +(S.tnLodMaks || 0).toFixed(2), obraz: budTn.stats() } : null,
    uwagi: S.uwagi.slice(),
    grunt: dane.liczby, siatki: siatki.siatki.length, trojkatySiatek: siatki.trojkaty,
    klatka: { numer: S.klatki, rysunki: S.rysunki, trojkaty: S.trojkatyKlatki, renderCpuMs: +(S.renderMs || 0).toFixed(2), renderCpuMsOstatni: +(S.renderMsOstatni || 0).toFixed(2),
      odstepMs: rozklad(odstepy, odstepN) },
    gpu: GPU_CZAS ? { renderMs: rozklad(gpuR, gpuN), computeMs: rozklad(gpuC, gpuN) } : null,
    pipelineSync: S.pipelineSync, pipelineSyncNazwy: S.pipelineSyncNazwy.slice(), pominiete: S.pominiete, bledy: S.bledy.slice(),
    okno: { szer: innerWidth, wys: innerHeight, dpr },
    lot: lot?.stan ? {
      x: Math.round(lot.stan.x), y: Math.round(lot.stan.y), z: Math.round(lot.stan.z), kursDeg: +(lot.stan.kurs / DEG).toFixed(1),
      predkosc: +lot.stan.predkosc.toFixed(1), pion: +lot.stan.vz.toFixed(1), dopalacz: lot.stan.dopalacz, wsteczny: lot.stan.wsteczny,
      kroki: lot.stan.kroki, zoom: +widok.zoom.toFixed(3), oknoR: lot.oknoR, okret: lot.model.stats(), cel: lot.celZrodlo ?? null, celPkt: lot.kBron?.cel ? [Math.round(lot.kBron.cel.x), Math.round(lot.kBron.cel.y), Math.round(lot.kBron.cel.z)] : null, ogien: !!lot.bron?.ogien, bron: lot.bron ? lot.bron.stats() : null
    } : null,
    zniszczenia: zn ? { ...zn.stats(), strzelanie: strz ? strz.stats() : null, wybuchy: wyb ? wyb.stats() : null } : null,
    dalekie: dal ? dal.stats() : null
  });
  // hak zniszczeń (narzędzia): trafienie w punkt jak pocisk, pobudka budynku, ogień jak LPM, odbudowa, katalog
  hak.zniszczenia = zn ? {
    trafienie: (o) => zn.trafienie(o),
    obudz: (id) => zn.obudz(zn.katalog[id]),
    /** Obudzony budynek wraca do snu (instancja GLB) — porównanie kadrów przed i po. */
    uspij: (id) => zn.uspij(zn.katalog[id]),
    /** Każdy obudzony budynek ustępuje (nietknięty — sen, ranny — zamrożony gruz) — porównanie kadrów przed i po. */
    zamrozWszystko: () => zn.zamrozWszystko(),
    /** Przewrót najwyższej wieży budynku `id` w kierunku `kat` [rad, świat], cięcie na wysokości `z` (0 — najniżej). */
    przewroc: (id, kat = 0, z = 0) => zn.przewrocBudynek(zn.katalog[id], kat, z),
    /** Stan części budynku z odczytu GPU (żywe węzły, przesunięcie, wychylenie, zerwane wiązania) — Promise. */
    analiza: (id) => zn.analiza(zn.katalog[id]),
    /** Siatki kawałków per model (gotowa, instancje, widoczna, wierzchołki, od). */
    kawalki: () => zn.kaw.stats(true),
    /** Diagnostyka: widoczność kostek wokseli (bryły) i siatek kawałków. */
    widocznosc: (bryly = true, kawalki = true) => { zn.ow.bryly.visible = !!bryly; for (const m of zn.kaw.siatki) m.userData.wylaczona = !kawalki; zn.kaw.odswiez(); return true; },
    /** Części szablonu budynku (podest, wieże). */
    czesci: (id) => (zn.katalog[id]?.czesci ?? zn.szablony.get(zn.katalog[id]?.plik)?.czesci ?? null)?.map((c) => ({ rodzaj: c.rodzaj, n: c.n, kb: c.kb, kt: c.kt, kolumn: c.kolumn, pula: c.pula, przewracalna: c.przewracalna, przewrocona: c.przewrocona })) ?? null,
    ogien(v) { if (lot) lot.bron.spust(!!v); },
    kursor(x, y) { if (lot) lot.kursor = Number.isFinite(x) ? { x, y } : null; },
    /** Kursor na budynek z katalogu (środek rzutu na wysokości `ulamek` budynku) — punkt ekranu z kamery kadru. */
    celuj(id, ulamek = 0.3) {
      const b = zn.katalog[id];
      if (!b || !lot) return null;
      const v = new THREE.Vector3(b.x, b.y, b.h * ulamek).project(kam);
      lot.kursor = { x: (v.x * 0.5 + 0.5) * innerWidth, y: (0.5 - v.y * 0.5) * innerHeight };
      return lot.kursor;
    },
    /** Budynki katalogu w kadrze: id, odległość od środka ekranu [px], wysokość. */
    wKadrze() {
      const v = new THREE.Vector3(), out = [];
      for (const b of zn.katalog) {
        v.set(b.x, b.y, b.h * 0.3).project(kam);
        if (Math.abs(v.x) > 0.8 || Math.abs(v.y) > 0.8) continue;
        out.push({ id: b.id, plik: b.plik, stan: b.stan, h: Math.round(b.h), dx: Math.round(v.x * innerWidth / 2), dy: Math.round(-v.y * innerHeight / 2), px: Math.round(Math.hypot(v.x * innerWidth / 2, v.y * innerHeight / 2)), luk: !!b.luk, kappa: b.kappa || 0 });
      }
      return out.sort((a, b) => a.px - b.px);
    },
    odbuduj: () => { zn.odbuduj(); lot?.bron?.odbuduj(); },
    /**
     * Pomiar kroku fizyki (narzędzia): pętla obrazu zatrzymana, kolejka GPU opróżniona, `n` kroków solvera i kerneli obrazu
     * (kObraz, gruz, pył), znowu opróżnienie — ms ściany na krok (GPU + wysyłka). Fizyka idzie przy tym `n` kroków naprzód.
     */
    async zmierzKrok(n = 60) {
      const dev = renderer.backend.device;
      renderer.setAnimationLoop(null);
      try {
        await dev.queue.onSubmittedWorkDone();
        const t0 = performance.now();
        for (let k = 0; k < n; k++) { zn.solver.krok(renderer); zn.obraz.krok(renderer); }
        await dev.queue.onSubmittedWorkDone();
        const ms = performance.now() - t0;
        return { n, msNaKrok: +(ms / n).toFixed(3), zakres: zn.zakres, wezly: zn.stats().wezly };
      } finally { renderer.setAnimationLoop(klatka); }
    },
    katalog: () => zn.katalog.map((b) => ({ id: b.id, plik: b.plik, x: Math.round(b.x), y: Math.round(b.y), h: Math.round(b.h), r: Math.round(b.r), stan: b.stan, n: b.n, luk: !!b.luk, kappa: b.kappa || 0, obrot: b.obrot })),
    stan: () => zn.stats(),
    wnetrze: { zn, strz }
  } : null;
  // hak dalekiego miasta (narzędzia): A/B — pudła z atlasu schowane / widoczne
  hak.dalekie = dal ? {
    widoczne(v = true) { dal.siatka.visible = !!v && dal.stats().pudla > 0; return dal.siatka.visible; },
    /** Najwyższy promień okna modeli GLB [m] (null — domyślny): A/B tych samych budynków jako modele i jako pudła. */
    oknoMaks(R = null) { if (lot) lot.oknoMaks = Number.isFinite(R) ? R : null; return true; },
    stats: () => dal.stats(),
  } : null;
  // hak lotu (narzędzia): wejście jak klawisze (`wejscie.naprzod = true` …), stan i model
  hak.lot = lot ? {
    wejscie: lot.wejscie, stan: () => lot.stan, model: lot.model,
    get cienCoKlatke() { return lot.cienCoKlatke !== false; }, set cienCoKlatke(v) { lot.cienCoKlatke = !!v; },
    get kameraPrzes() { return lot.kameraPrzes ?? null; }, set kameraPrzes(v) { lot.kameraPrzes = Array.isArray(v) ? [Number(v[0]) || 0, Number(v[1]) || 0] : null; }
  } : null;
  // hak broni w ręku (narzędzia): wybór grupy (id albo cyfra), spust jak LPM, lista grup ze stanem, kratery w gruncie
  hak.bron = lot?.bron ? {
    wybierz: (x) => lot.bron.wybierz(x), spust: (v) => lot.bron.spust(!!v), lista: () => lot.bron.lista(), stats: () => lot.bron.stats(),
    kratery: lot.kratery ? { dodaj: (o) => lot.kratery.dodaj(o), slad: (o) => lot.kratery.slad(o), stats: () => lot.kratery.stats() } : null,
    /** Kursor na punkt gruntu (x, y) — cel wież w ziemi (krater). */
    celujGrunt(x, y) { const v = new THREE.Vector3(x, y, 0).project(kam); lot.kursor = { x: (v.x * 0.5 + 0.5) * innerWidth, y: (0.5 - v.y * 0.5) * innerHeight }; return lot.kursor; }
  } : null;
  // hak celów na wokselach (narzędzia, `celeOkretow.js`): stan, pobudka, kursor za celem, przełamanie, trafienie w punkt modelu
  hak.cele = zn?.cele ? {
    stats: () => zn.cele.stats(),
    obudz: (k) => zn.cele.obudz(zn.cele.cele[k]),
    ksztalt: (k = 0) => zn.cele.ksztalt(k),
    trybyPlyt: (k = 0) => zn.cele.trybyPlyt(k),
    obudzWszystkie: () => zn.cele.cele.map((c) => zn.cele.obudz(c)),
    celuj: (k = 0, lx = 0, ly = 0, lz = 0) => { lot.celujCel = k === null ? null : { k, lx, ly, lz }; return true; },
    kamera: (k = 0) => { lot.kameraCel = k; return true; },
    punkt: (k, lx = 0, ly = 0, lz = 0) => { const v = zn.cele.punkt(k, lx, ly, lz, new THREE.Vector3()); return [v.x, v.y, v.z]; },
    przelam: (k, s = 2) => { zn.cele.przelam(k, s); return true; },
    trafienie: (k, lx, ly, lz, o = {}) => { const v = zn.cele.punkt(k, lx, ly, lz, new THREE.Vector3()); return zn.trafienie({ x: v.x, y: v.y, z: v.z, ...o }); },
    ustawStart: (st) => zn.cele.ustawStart(st ?? { x: lot.stan.x, y: lot.stan.y, z: lot.stan.z, kurs: lot.stan.kurs }),
  } : null;
  // hak budowli pokazowej (narzędzia, `budowlaStalowa.js`): stan, pobudka, kursor i kadr na punkcie wieży, tryby części
  hak.budowla = zn?.budowla ? {
    stats: () => zn.budowla.stats(),
    obudz: () => zn.budowla.obudz(),
    punkt: (lx = 0, ly = 0, lz = 140) => { const v = zn.budowla.punkt(lx, ly, lz); return [v.x, v.y, v.z]; },
    celuj: (lx, ly, lz) => { if (lx === null || lx === undefined) { lot.celujSwiat = null; return true; } const v = zn.budowla.punkt(lx, ly, lz); lot.celujSwiat = [v.x, v.y, v.z]; return true; },
    kamera: (lx = 0, ly = 0, lz = 140) => { if (lx === null) { lot.kameraSwiat = null; return true; } const v = zn.budowla.punkt(lx, ly, lz); lot.kameraSwiat = [v.x, v.y, v.z]; return true; },
    trybyCzesci: () => zn.budowla.trybyPlyt(),
    ustawStart: () => zn.budowla.ustawStart({ x: lot.stan.x, y: lot.stan.y, z: lot.stan.z, kurs: lot.stan.kurs }),
  } : null;
  // hak rakiet i bomb (narzędzia, `rakietyIBomby.js`): zrzut bomby w punkt świata, salwa w punkt, stan
  hak.bomby = lot?.bomby ? {
    zrzuc: (rodzaj, x, y, z = 0) => !!lot.bomby.zrzuc(rodzaj, [x, y, z], lot.stan),
    salwa: (x, y, z = 0) => lot.bomby.rakiety.ogien(new THREE.Vector3(x, y, z), null),
    stats: () => lot.bomby.stats(),
  } : null;
  // hak lasów (narzędzia, A/B w biegu): nastawy obrazu (`N` — np. `budzetMs`, `lod0`, `wiatr`; po zmianie progów
  // `odswiez()`), rzucanie cienia przez poziom daleki, stan
  hak.lasy = lasy ? {
    N: lasy.N, stats: () => lasy.stats(), odswiez: () => { lasy.odswiez(); S.cienKlatki = Math.max(S.cienKlatki, 1); return true; },
    cien: (v) => { const r = lasy.cien(v); S.cienKlatki = Math.max(S.cienKlatki, 1); return r; },
    budzet: (ms) => { lasy.N.budzetMs = Math.max(0.1, Number(ms) || 3); return lasy.N.budzetMs; },
    mapa: mapaL ? mapaL.liczby : null
  } : null;
  hak.wnetrze = { renderer, scena, kam, plan, dane, U, slonce, niebo, miasto, mat, scenaApi, lasy, mapaLasow: mapaL, budTn };
  // hak stylu Terra Nova (narzędzia): liczby, zamrożony czas reklam (zrzuty), wymuszony poziom szczegółu
  hak.terraNova = budTn ? { stats: () => budTn.stats(), zamrozCzas: (s) => budTn.zamrozCzas(s), wymusPoziom: (v) => budTn.wymusPoziomBliska(v) } : null;
  S.odsloniete = true;
  $('kurtyna').classList.add('gotowe');
  if (!hak.error) hak.ready = true;
}

main().catch((e) => zglos(`Start: ${e?.stack || e}`));
