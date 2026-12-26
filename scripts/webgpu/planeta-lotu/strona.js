// Strona narzędzia `mars-gra.mjs --szybko`: planeta z tabeli `PLANETY_LOTU` rysowana kodem gry (`zbudujObraz`, kamera,
// Core3D i jego post), ale bez pasa, ringu, okrętów i fizyki, więc wstaje kilka razy szybciej niż gra.
// Hak `window.__gra` ma te same nazwy co w grze (tylko to, czego używa narzędzie). Nie jest demem dla użytkownika.
import { Group } from 'three/webgpu';
import { Core3D } from '../../../src/3d/core3d.js';
import '../../../src/3d/planet3d.assets.js';
import { ustawTrybCieniCial3D } from '../../../src/3d/sunShadowMask.js';
import { SimClock } from '../../../src/game/simClock.js';
import { PLANETY_LOTU, tylkoDuzyUklad, ukladZLotem, ustawWyglad } from '../../../src/gra/planeta21/planetyLotu.js';
import { zbudujDuzyUklad } from '../../../src/gra/duzyUklad.js';
import { zbudujObraz } from '../../../src/gra/planeta21/obraz.js';
import { dodajPlanete, ustawKamerePlanety } from '../../../src/gra/planeta21/modul.js';
import { zbudujUklad } from '../../../src/gra/mapaUkladu.js';
import { describePlanet } from '../../../src/3d/planetGen/planetGenSpec.js';
import { KAMERA_GRY, krokKamery, ustawOkno, utworzKamere } from '../../../src/gra/kamera.js';
import { kuleSwiata } from '../../../src/gra/cialaNiebieskie.js';
import { podepnijGlobale, ustawKamereGlobalna, utworzStanRenderu } from '../../../src/gra/swiat.js';
import { utworzUklad } from '../../../src/gra/uklad.js';
import { probka } from '../../../src/game/planeta21/pole.js';
import { geografia, osieGlobu } from '../../../src/game/planeta21/uklad.js';

const args = new URLSearchParams(location.search), czasy = {}, t0 = performance.now();
const S = { bledy: [], sync: [], czekajacy: [], klatki: 0 };
const hak = window.__gra = { ready: false, error: null };
const blad = e => { if (S.bledy.length < 20) S.bledy.push(String(e?.stack || e)); console.error(e); };
addEventListener('error', e => blad(e.error ?? e.message));
addEventListener('unhandledrejection', e => blad(e.reason));

async function start() {
  const canvas = document.querySelector('canvas');
  // `orbita` to Planeta 21: nie ma jej w tabeli ani wśród planet układu, gra dokłada ją osobno.
  const tryb = args.get('planeta21') || 'mars', p21 = tryb === 'orbita';
  const uklad = p21 ? zbudujUklad(20261213, { orbity: 1 }) : tylkoDuzyUklad(tryb) ? zbudujDuzyUklad(20261213, tryb) : ukladZLotem(20261213, 10, tryb);
  if (!uklad) throw new Error('Nieznana planeta: ' + tryb);
  if (p21) dodajPlanete(uklad, describePlanet({ type: 'terran', seed: 21 }).rKm * 1000, tryb);
  const k = uklad.ladowanie ?? uklad.planeta21, cialo = uklad.planets.find(p => p.id === k.id) ?? k, wyglad = PLANETY_LOTU[k.id]?.wyglad;
  if (wyglad) ustawWyglad(k, args.get(wyglad.id) ?? wyglad.domyslna);
  const zrodlo = PLANETY_LOTU[k.id]?.zrodlo;
  if (zrodlo) { k.zrodlo = args.get(zrodlo.id) ?? zrodlo.domyslna; k.mapy = zrodlo.mapy[k.zrodlo] ?? k.mapy; }
  // `?slonce=duzy` — Słońce tak, jak stoi w domyślnym układzie dużych planet; liczba — kąt [°] wokół planety.
  if (args.has('slonce')) {
    const s = args.get('slonce'), D = Math.PI / 180;
    let x = Math.cos(s * D) * 4e7, y = Math.sin(s * D) * 4e7;
    if (p21 && s === 'duzy') throw new Error('Planety 21 nie ma w układzie dużych planet, podaj kąt.');
    if (s === 'duzy') {
      const { zbudujDuzyUklad } = await import('../../../src/gra/duzyUklad.js');
      const d = zbudujDuzyUklad(undefined, tryb), c = d.planets.find(p => p.id === k.id);
      x = d.SUN.x - c.x; y = d.SUN.y - c.y;
    }
    uklad.SUN.x = cialo.x + x; uklad.SUN.y = cialo.y + y;
  }
  uklad.planets.splice(0, Infinity, ...p21 ? [] : [cialo]);
  const u = utworzUklad(k.x, -k.y), stan = utworzStanRenderu(uklad), kule = kuleSwiata(uklad);
  const kam = utworzKamere(innerWidth, innerHeight, { farMax: Math.max(KAMERA_GRY.farMax * uklad.skalaOrbit, p21 ? uklad.worldSize + 2 * k.R : 0), zoomMin: innerHeight / (3.4 * k.R) });
  const pozycja = [0, 0, k.R + 1e6], m = new Float64Array(9), o = [0, 0, 0];
  const we = { dt: 0, u, poza: pozycja, v: [0, 0], kule };
  stan.camera = krokKamery(kam, we);
  podepnijGlobale(stan);
  canvas.width = innerWidth; canvas.height = innerHeight;
  window.Core3D = Core3D;
  Core3D.init(canvas);
  Core3D.jedenSwiat = true;
  ustawTrybCieniCial3D(true);
  Core3D.resize(innerWidth, innerHeight);
  ustawOkno(kam, innerWidth, innerHeight);
  if (!await Core3D.ready) throw new Error('Brak WebGPU. ' + (Core3D.gpuError || ''));
  Core3D.planeShadowCatcher = false;
  const pu = Core3D.renderer.backend.pipelineUtils, buduj = pu.createRenderPipeline;
  pu.createRenderPipeline = function (ro, obietnice) {
    if (!obietnice && hak.ready) S.sync.push(ro.material?.name || ro.object?.name || '?');
    return buduj.call(this, ro, obietnice);
  };
  Core3D.renderer.backend.device.addEventListener('uncapturederror', e => blad(e.error.message));
  czasy.urzadzenie = Math.round(performance.now() - t0);
  window.WORLD_UNITS_PER_AU = window.AU_IN_WORLD_UNITS = uklad.auInWorldUnits;
  window.initPlanets3D(uklad.planets, uklad.SUN);
  const okrety = { grupa: new Group(), envMap: null, fiz: { modele: {} } };
  // `?bez=kratery,lad` stawia obok drugą planetę bez tych pól profilu, a `?bez=kratery;lad` dwie, każdą bez jednego.
  // `kamienie.rownina.glazy=0` ustawia pole zagnieżdżone zamiast je usuwać, `chmury=lekkie` włącza oszczędne chmury.
  // `porownaj` rysuje wszystkie na przemian w tej samej chwili, więc cudze obciążenie karty psuje czasy tak samo.
  const obrazy = [await zbudujObraz(Core3D, k, okrety)];
  for (const bez of args.get('bez')?.split(';').map(b => b.split(',')) ?? []) {
    const sol = PLANETY_LOTU[k.id], pole = sol.pole;
    sol.pole = async l => {
      const p = await pole(l);
      p.profil = { ...p.profil };
      for (const n of bez) if (n !== 'chmury=lekkie') {
        const [sciezka, wartosc] = n.split('='), klucze = sciezka.split('.'), pole = klucze.pop();
        let o = p.profil;
        for (const q of klucze) o = o[q] = { ...o[q] };
        if (!(pole in o)) throw new Error('Profil nie ma pola ' + n);
        if (wartosc === undefined) delete o[pole]; else o[pole] = Number(wartosc);
      }
      return p;
    };
    obrazy.push(await zbudujObraz(Core3D, k, okrety));
    obrazy.at(-1).jakoscChmur(bez.includes('chmury=lekkie'));
    sol.pole = pole;
  }
  const grupy = Core3D.scene.children.filter(g => g.name === k.nazwa);
  let obraz = obrazy[0];
  const wersja = i => { obraz = obrazy[i]; grupy.forEach((g, q) => { if (q !== i) g.visible = false; }); };
  czasy.obraz = Math.round(performance.now() - t0);
  let pomiar = {}, czas = 0, ostatnia = 0;
  function klatka(teraz) {
    const dt = Math.min(0.1, Math.max(0, (teraz - ostatnia) / 1000));
    ostatnia = teraz; czas += dt;
    we.dt = dt;
    const cam = krokKamery(kam, we);
    ustawKamerePlanety(cam, k, kule, m, o, pozycja, u);
    ustawKamereGlobalna(stan, cam, teraz);
    Core3D.syncCamera(cam);
    SimClock.beginRender(1, 1 / 60, false);
    window.updatePlanets3D(0, cam);
    obraz.ustaw(uklad.SUN, pomiar.czas ?? czas, pomiar.chmury ?? 1, null, null, u, czas, false);
    Core3D.render();
    S.klatki++;
    for (let i = S.czekajacy.length - 1; i >= 0; i--) if (--S.czekajacy[i].n <= 0) S.czekajacy.splice(i, 1)[0].ok(S.klatki);
  }
  function petla(teraz) {
    try { klatka(teraz); } catch (e) { blad(e); return; }
    requestAnimationFrame(petla);
  }
  klatka(performance.now());
  await Core3D.warmup.flush({ timeoutMs: 120000, pelnaKolejka: true });
  czasy.shadery = Math.round(performance.now() - t0);
  Object.assign(hak, {
    runFrames: n => new Promise(ok => S.czekajacy.push({ n, ok })),
    kule: () => kule.map(q => ({ ...q })),
    pokazGracza() {}, ustaw() {},
    przelaczniki: { ustaw(id, w) { for (const o of obrazy) if (id === 'trawaPlanety') o.ustawTrawe?.(w); else if (id === 'lasPlanety') o.ustawLas?.(w); } },
    las: () => obrazy.find(o => o.las)?.las,
    licznikLasu: () => obrazy.find(o => o.las)?.las.licznik(Core3D.renderer),
    kamera({ tryb, kat, az, przes, zoom } = {}) {
      if (tryb) kam.tryb = tryb;
      kam.kat = kam.katCel = kat ?? kam.kat; kam.az = kam.azCel = az ?? kam.az; kam.zoom = kam.zoomCel = zoom ?? kam.zoom;
      for (let q = 0; q < 3; q++) kam.przes[q] = kam.przesCel[q] = przes?.[q] ?? 0;
    },
    ustawGracza(id, x, y, z) { pozycja[0] = x; pozycja[1] = y; pozycja[2] = z; },
    planeta21: {
      stan: () => ({ h: Math.hypot(...pozycja) - k.R }),
      grunt: (lon, lat) => obraz.grunt(lon, lat),
      rosliny: () => obraz.roslinyGotowe(),
      pomiar(p) { pomiar = p || {}; }, pole: obraz.pole
    },
    stats: () => ({ bledy: S.bledy.slice(), pipelineSync: S.sync.length, pipelineSyncNazwy: S.sync.slice(0, 16), czasy,
      klatka: { rysunki: Core3D.lastFrameRenderInfo?.total?.drawCalls ?? null },
      kamera: { pozycja: [kam.cam.position.x, kam.cam.position.y, kam.cam.position.z] } }),
    // Czas karty obu wersji [ms]: `rundy` razy po `n` klatek każdej, na przemian. Pierwsze klatki po zmianie odpadają.
    async porownaj(rundy = 12, n = 8) {
      const klatki = obrazy.map(() => []);
      for (let i = 0; i < obrazy.length; i++) {
        wersja(i);
        await hak.runFrames(3);
        for (let c = 0; c < 200 && !obraz.roslinyGotowe(); c++) await hak.runFrames(10);
      }
      for (let r = 0; r < rundy; r++) for (let q = 0; q < obrazy.length; q++) {
        const i = r % 2 ? obrazy.length - 1 - q : q;
        wersja(i);
        await hak.runFrames(3);
        for (let c = 0; c < n; c++) { klatki[i].push(Core3D.gpuFrameId); await hak.runFrames(1); }
      }
      await hak.runFrames(40);
      wersja(0);
      return klatki.map(l => {
        const ms = l.map(f => Core3D.gpuFrameMsOf(f)).filter(t => t >= 0).sort((a, b) => a - b), w = u => +(ms[Math.floor(u * (ms.length - 1))] ?? -1).toFixed(2);
        return { probek: ms.length, dolne: w(0.1), mediana: w(0.5) };
      });
    },
    // Wysokość gruntu z karty kontra `probka` (fizyka i kamera). Punkty to [długość siatki, szerokość] w radianach.
    async zgodnosc(punkty) {
      const { zgodnosc } = await import('../../../dema/ziemia-proba/zgodnosc.js');
      const siatka = Core3D.scene.children.find(g => g.name === k.nazwa && g.children[0]?.material?.positionNode).children[0];
      const s = {}, geo = {}, osie = new Float64Array(9);
      hak.kamera({ tryb: 'wolna', kat: 0, az: 0, zoom: innerHeight / 60 });
      const widok = ({ lon, lat, wys }) => {
        osieGlobu(lon, lat, osie);
        const r = k.R + obraz.grunt(lon, lat).h + wys;
        for (let q = 0; q < 3; q++) pozycja[q] = osie[6 + q] * r;
      };
      const klatki = async n => {
        await hak.runFrames(n);
        const c = kam.cam.position, d = geografia(c.x - k.x, c.y + k.y, c.z, geo);
        probka(obraz.pole, geo.lon, geo.lat, s, Math.max(1, d - k.R));
      };
      return zgodnosc(Core3D, { pole: obraz.pole, probka: s }, siatka, widok, klatki, punkty);
    },
    wnetrze: { Core3D, kam, uklad, obraz }
  });
  hak.ready = true;
  requestAnimationFrame(petla);
}
start().catch(e => { hak.error = String(e?.stack || e); blad(e); });
