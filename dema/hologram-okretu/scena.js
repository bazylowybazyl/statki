// ============================================================
// DEMO „HOLOGRAM OKRĘTU W KOKPICIE” — propozycje zamiast łuków KADŁUB / TARCZA (prośba użytkownika 2026-12-22: „pasek HP oraz
// SHIELD zastąpić wizualizacją — model 3D statku pokazujący uszkodzenia oraz model 3D tarczy”; „przygotuj propozycje”).
//
// Decyzja użytkownika 2026-12-22: „Jeden hologram” — jest w grze (`src/gra/interfejs/hologram.js`, przełącznik pod F2). Hologram
// i kopuła bez łuków to kod gry (`src/3d/hologram/`, `src/gra/interfejs/kokpitHologram.js`); demo zostaje do porównania układów.
//
// Prawdziwy Atlas (rdzeń gry liczony na stronie — okret.js), prawdziwe trafienia (uszkodzenia.js), kokpit gry bez dwóch łuków
// (kokpit.js) i hologram w czterech układach, przełączanych na tym samym stanie okrętu:
//   dzis — obecne łuki; dwa — osobno okręt i tarcza; jeden — okręt w powłoce tarczy; gora — rzut z góry dziobem w górę;
//   celownik — mały hologram przy kursorze, tylko gdy coś się dzieje.
// Hak narzędzi: window.__demo (stats, ustaw, stan, salwa, runFrames) — scripts/webgpu/hologram-okretu-demo.mjs.
// ============================================================
import * as THREE from 'three/webgpu';
import { Core3D } from '../../src/3d/core3d.js';
import '../../src/3d/planet3d.assets.js';
import { ustawTrybCieniCial3D } from '../../src/3d/sunShadowMask.js';
import { wyslijZgloszenia } from '../../src/3d/zbieraczZgloszen.js';
import { odczytajLod } from '../../src/3d/okretySzkielet/lod.js';
import { OBJ_MAT } from '../../src/3d/okretySzkielet/partia.js';
import { SwiatOkretow3D } from '../../src/3d/okretySzkielet/obrazOkretow.js';
import { ksztaltTarczy } from '../../src/okrety-szkielet/tarcze/ksztalt.js';
import { MODELE_SZKIELETU } from '../../src/okrety-szkielet/modele.js';
import { ZD_TARCZA } from '../../src/okrety-szkielet/walka/walka.js';
import { DT, prng } from '../../src/okrety-szkielet/stale.js';
import { przesuniecieSwiatla } from '../../src/data/kierunekSwiatlaSlonca.js';
import { SimClock } from '../../src/game/simClock.js';
import { createRadarFeed } from '../../src/ui/radar/radarFeed.js';
import { zbudujUklad, miejsceStartu, ZIARNO_STARTU } from '../../src/gra/mapaUkladu.js';
import { utworzUklad, fizykaNaGre, scenaNaFizyke, yawZMacierzy } from '../../src/gra/uklad.js';
import { utworzKamere, ustawOkno, krokKamery, przelaczTryb, kolko, obroc, przesun, promienEkranu } from '../../src/gra/kamera.js';
import { utworzStanRenderu, podepnijGlobale, ustawKamereGlobalna } from '../../src/gra/swiat.js';
import { kuleSwiata } from '../../src/gra/cialaNiebieskie.js';
import { ObrazTarcz } from '../../src/gra/tarcze/obraz.js';
import { wczytajLod } from '../../src/gra/lod.js';
import { utworzSwiatInterfejsu, odswiezSwiat, daneOkretu } from '../../src/gra/interfejs/encje.js';
import { utworzEnvRadaru, odswiezEnv, cechyTerenu } from '../../src/gra/interfejs/radar.js';
import { utworzDaneKokpitu, daneKokpitu } from '../../src/gra/interfejs/kokpitDane.js';
import { HologramOkretu, PIERSCIEN } from '../../src/3d/hologram/hologram.js';
import { zbierzUszkodzenia } from '../../src/okrety-szkielet/wnetrznosci/strefy.js';
import { DROGA, DoStanu, STANY, STRONY, strzalSwiat, torSalwy } from './uszkodzenia.js';
import { KokpitDema } from './kokpit.js';
import { KLUCZ, liczWidocznosc, stanWnetrznosci, wczytajAtlasa } from './okret.js';

const $ = (id) => document.getElementById(id);
const hak = window.__demo = { ready: false, error: null };
const S = {
  bledy: [], pipelineSync: 0, pipelineSyncNazwy: [], odsloniete: false, klatki: 0, fps: 0, fpsK: 0, fpsT: 0, ost: 0, czekajacy: [],
  wariant: 'jeden', stan: 'wymiana', tlo: 'kosmos', bron: 'ciezka', kurs: 'staly', powiekszenie: false, pokaz: false, pauza: false,
  msHologram: 0, msFizyka: 0, msKlatka: 0
};
function zglos(t) {
  t = String(t);
  if (S.bledy.length < 60) S.bledy.push(t);
  if (!hak.ready && !hak.error) hak.error = t;
  const el = $('errors');
  if (el) { el.style.display = 'block'; if (el.textContent.length < 6000) el.textContent += `${t}\n`; }
}
window.addEventListener('error', (e) => zglos(`JS: ${e.message} @ ${e.filename}:${e.lineno}`));
window.addEventListener('unhandledrejection', (e) => zglos(`Promise: ${e.reason?.stack || e.reason}`));
{
  const ce = console.error.bind(console);
  console.error = (...a) => { if (S.bledy.length < 60) S.bledy.push(a.map((x) => (x && x.stack) || String(x)).join(' ').slice(0, 600)); ce(...a); };
}
const kurtyna = (t) => { const el = $('loading'); if (el) el.textContent = t; };

/** Pipeline'y renderu tworzone SYNCHRONICZNIE po odsłonięciu (ma być 0 — zasada żelazna 5; wzór src/gra/start.js). */
function licznikPipelineow(renderer) {
  const pu = renderer?.backend?.pipelineUtils;
  if (!pu || typeof pu.createRenderPipeline !== 'function') return;
  const orig = pu.createRenderPipeline;
  pu.createRenderPipeline = function (ro, promises) {
    if (!promises && S.odsloniete) {
      S.pipelineSync++;
      if (S.pipelineSyncNazwy.length < 16) S.pipelineSyncNazwy.push(`${ro?.material?.name || ro?.material?.type} @ ${ro?.object?.name || ro?.object?.type}`);
    }
    return orig.call(this, ro, promises);
  };
}

/** Warianty do wyboru. `widoki` — nazwy widoków hologramu, `luki` — dzisiejsze łuki kopuły, `odczyty` — miejsce liczb. */
const WARIANTY = Object.freeze({
  dzis: Object.freeze({ nazwa: '0 · Dziś: dwa łuki', luki: true, odczyty: 'barki', widoki: [], opis: 'Obecny kokpit, do porównania.' }),
  dwa: Object.freeze({ nazwa: '1 · Dwa modele', luki: false, odczyty: 'obok', widoki: ['okret', 'tarcza'], opis: 'Po lewej okręt z uszkodzeniami, po prawej tarcza. Każdy ma pod sobą łuk i liczbę.' }),
  jeden: Object.freeze({ nazwa: '2 · Jeden hologram', luki: false, odczyty: 'obok', widoki: ['jeden'], opis: 'Okręt w powłoce tarczy. Dzisiejsze łuki leżą pod nim jako podstawa: czerwony kadłub, niebieska tarcza.' }),
  gora: Object.freeze({ nazwa: '3 · Rzut z góry', luki: false, odczyty: 'obok', widoki: ['gora'], opis: 'Dziób w górę, jak na radarze. Od razu widać burtę, dziób i rufę.' }),
  celownik: Object.freeze({ nazwa: '4 · Przy celowniku', luki: false, odczyty: 'maly', widoki: ['celownik'], opis: 'Mały hologram przy kursorze, tylko po trafieniu i przy ciężkich uszkodzeniach.' })
});
const TLA = Object.freeze({ kosmos: 'Kosmos', ziemia: 'Jasna Ziemia' });
const BRONIE_PANELU = Object.freeze({ lekka: 'Lekka', ciezka: 'Ciężka', rakieta: 'Rakieta' });

async function main() {
  const t0 = performance.now(), los = prng(0x51ab7);
  const kanwa = $('gl');
  let W = innerWidth, H = innerHeight;
  const uklad = zbudujUklad(ZIARNO_STARTU), start = miejsceStartu(uklad, 2400);
  const u = utworzUklad(start.x, -start.y), kule = kuleSwiata(uklad);
  const stan = utworzStanRenderu(uklad), kam = utworzKamere(W, H);
  kam.zoom = kam.zoomCel = H / 4800;
  stan.camera = krokKamery(kam, { dt: 0, u, poza: [0, 0, 0], v: [0, 0] });
  podepnijGlobale(stan);
  const daneP = wczytajAtlasa();
  kanwa.width = W; kanwa.height = H;
  Core3D.init(kanwa);
  Core3D.jedenSwiat = true;
  ustawTrybCieniCial3D(true);
  Core3D.resize(W, H);
  window.Core3D = Core3D;
  kurtyna('WebGPU…');
  if (!(await Core3D.ready)) {
    $('nogpu').style.display = 'flex';
    $('nogpu-detail').textContent = Core3D.gpuError || 'brak adaptera';
    hak.error = 'webgpu';
    return;
  }
  Core3D.planeShadowCatcher = false;
  licznikPipelineow(Core3D.renderer);
  Core3D.renderer.backend.device?.addEventListener?.('uncapturederror', (e) => zglos(`WebGPU: ${e.error?.message || e.error}`));

  // ------------------------------------------------------------------------------------------ świat: planety i niebo (bez ringu i pasa)
  kurtyna('planety i niebo…');
  window.WORLD_UNITS_PER_AU = window.AU_IN_WORLD_UNITS = uklad.auInWorldUnits;
  window.initPlanets3D(uklad.planets, uklad.SUN);

  // ------------------------------------------------------------------------------------------ Atlas
  kurtyna('Atlas: model, szkielet, płyty…');
  const { fiz, lod1, lod2 } = await daneP, d = fiz.gracz.d;
  { const ob = d.obrys; stan.ship.h = ob.x1 - ob.x0; stan.ship.w = ob.y1 - ob.y0; }
  const okr3d = new SwiatOkretow3D({ liczWidocznosc, nowyWyglad: true });
  okr3d.ustawPoczatek(u.X, u.Y, 0);
  okr3d.podepnijScene(fiz);
  okr3d.zglosRozgrzewke();
  await wczytajLod([KLUCZ], (k, l, ab) => okr3d.zasoby.dodajLod(fiz.dane(k), l, ab), S.bledy, [0.5, 1, 2]);
  const tarcze = new ObrazTarcz({ fiz, okr3d, u });
  tarcze.start();

  // ------------------------------------------------------------------------------------------ hologram
  kurtyna('hologram…');
  const holo = new HologramOkretu({ renderer: Core3D.renderer, d, sz: fiz.gracz.sz, P0: fiz.gracz.model.P0, lod: odczytajLod(lod1, d, OBJ_MAT),
    lodLinii: odczytajLod(lod2, d, OBJ_MAT), objMat: OBJ_MAT, K: ksztaltTarczy(d), wn: fiz.wnetrznosci.stan(fiz.gracz).W, los });
  const widoki = {
    jeden: holo.dodajWidok({ nazwa: 'jeden', fov: 18, margines: 0.10, okret: true, tarcza: true, pierscien: true, pasmo: 0.55, tryb: PIERSCIEN.oba }),
    okret: holo.dodajWidok({ nazwa: 'okręt', fov: 18, margines: 0.10, okret: true, kadrPola: true, pierscien: true, tryb: PIERSCIEN.kadlub }),
    tarcza: holo.dodajWidok({ nazwa: 'tarcza', fov: 18, margines: 0.10, okret: true, duch: true, tarcza: true, pierscien: true, pole: 1.5, tryb: PIERSCIEN.tarcza }),
    gora: holo.dodajWidok({ nazwa: 'z góry', fov: 10, margines: 0.08, okret: true, tarcza: true, pierscien: true, pasmo: 1, wsteczne: 0, pole: 2.2, linie: 1.15, tryb: PIERSCIEN.burty }),
    celownik: holo.dodajWidok({ nazwa: 'przy celowniku', fov: 18, margines: 0.10, okret: true, tarcza: true, pierscien: true, pasmo: 0.75, tryb: PIERSCIEN.oba })
  };
  function przywiaz() {
    holo.przywiaz(fiz.gracz);
    uszkodzenia();
  }
  /** To, co w grze przynosi migawka workera: bajty uszkodzeń i stan wnętrzności na okręcie. */
  function uszkodzenia() {
    const b = zbierzUszkodzenia(fiz);
    if (b) fiz.gracz.uszkodzenia = b;
    stanWnetrznosci(fiz, fiz.gracz);
  }
  przywiaz();

  // ------------------------------------------------------------------------------------------ kokpit
  kurtyna('kokpit…');
  const kokpit = new KokpitDema({}).init();
  const swiatUI = utworzSwiatInterfejsu(), daneUI = utworzDaneKokpitu(), radar = createRadarFeed();
  const envRadaru = utworzEnvRadaru({ cechy: cechyTerenu(uklad, kule), ringi: null, pas: null });
  const klasy = { [KLUCZ]: MODELE_SZKIELETU[KLUCZ].klasa }, zPl = fiz.gracz.model.ramaM.o[2], odczyt = {};
  const weEnv = { swiat: swiatUI, skaner: null, namiar: null, zasieg: 0, pauza: false, napedCel: null, zasiegiBroni: null };
  const weKokpit = { gracz: null, bron: 'ciezka', kamera: 'zablokowana', skaner: null, namiar: null, radar: null, naped: null, walka: null, dopalacz: false,
    lokacja: '', stabilizacja: true, powrot: false };
  let tKokpit = -1e9, tRadar = -1e9;

  // ------------------------------------------------------------------------------------------ pociski dema: smuga, która dolatuje, i dopiero wtedy trafienie
  const POCISKOW = 40, pociski = [];
  const geoP = new THREE.BoxGeometry(1, 1, 1), matP = {};
  for (const [id, kol] of Object.entries({ lekka: [5, 3.2, 1.2], ciezka: [6, 2.4, 0.7], rakieta: [6, 4.2, 2.6] })) {
    const m = new THREE.MeshBasicNodeMaterial({ color: new THREE.Color(kol[0], kol[1], kol[2]) });
    m.name = `pocisk dema (${id})`; m.fog = false; m.toneMapped = false;
    matP[id] = m;
  }
  const grupaP = new THREE.Group(); grupaP.name = 'pociski dema';
  for (let i = 0; i < POCISKOW; i++) { const m = new THREE.Mesh(geoP, matP.ciezka); m.visible = false; m.frustumCulled = false; grupaP.add(m); pociski.push({ m, t: -1, T: 0, bron: '', o: [0, 0, 0], d: [0, 0, 0] }); }
  okr3d.grupa.add(grupaP);
  Core3D.warmup.add({ name: 'pociski dema', objects: () => Object.values(matP).map((m, i) => { const s = pociski[i].m; s.material = m; return s; }), phase: 'loading', ortho: false });
  const PREDKOSC = 7600, WYMIAR = { lekka: [150, 7], ciezka: [230, 13], rakieta: [120, 18] };
  const _x = new THREE.Vector3(1, 0, 0), _dk = new THREE.Vector3();
  /** Strzał dema: celuje jak salwa rdzenia, ale smuga leci — trafienie liczy rdzeń w chwili dolotu. */
  function wystrzel(bron, o, kier, droga) {
    const p = pociski.find((q) => q.t < 0);
    if (!p) return;
    p.t = 0; p.T = droga / PREDKOSC; p.bron = bron;
    for (let q = 0; q < 3; q++) { p.o[q] = o[q]; p.d[q] = kier[q]; }
    const w = WYMIAR[bron];
    p.m.material = matP[bron]; p.m.scale.set(w[0], w[1], w[1]);
    p.m.quaternion.setFromUnitVectors(_x, _dk.set(kier[0], kier[1], kier[2]));
    p.m.visible = true;
  }
  const doStrzalu = [];                                      // salwa: strzały rozłożone w czasie
  function salwa(strona, bron = S.bron) {
    const ile = bron === 'lekka' ? 14 : bron === 'ciezka' ? 6 : 4, odst = bron === 'lekka' ? 0.055 : bron === 'ciezka' ? 0.12 : 0.2;
    for (let i = 0; i < ile; i++) doStrzalu.push({ t: i * odst, bron, strona, w: 0.08 + 0.84 * los(), p: los() * 2 - 1 });
  }
  function wypuscSalwe(s) {
    const tor = torSalwy(fiz.gracz, s.strona, s.w, s.p, los);
    wystrzel(s.bron, tor.o, tor.d, DROGA);
  }
  function trafienie(w, bron) {
    if (!w) return;
    ostatnieTrafienie = czas;
    if (w.tarcza) return;                                    // pole: błysk hologramu idzie ze zdarzeń walki (`zdarzeniaPola`)
    okr3d.iskryStrzalu(w, bron);
    holo.trafienieKadluba(w.traf.x, w.traf.y, w.traf.z, bron === 'lekka' ? 55 : bron === 'ciezka' ? 80 : 130);
  }
  /** Zdarzenia pola z rdzenia → obraz tarczy w świecie (kształt migawki walki) i hologram. */
  function zdarzeniaPola(blysk = true) {
    const w = fiz.walka, n = w.nTarcz;
    if (!n) return;
    w.zd = { tarcze: w.tarczeZd.slice(0, n * ZD_TARCZA), nTarcz: n };
    if (blysk) for (let i = 0; i < n; i++) {
      const o = i * ZD_TARCZA, Z = w.tarczeZd, ciezki = Z[o + 7] > 200;
      holo.trafieniePola(Z[o + 1], Z[o + 2], Z[o + 3], ciezki ? Math.min(1.3, 0.75 + Z[o + 7] / 2400) : 0.38, ciezki ? 150 : 85);
    }
    w.nTarcz = 0;
  }

  // ------------------------------------------------------------------------------------------ stany do oceny i pokaz
  let doStanu = null, czas = 0, ostatnieTrafienie = -1e9, akum = 0;
  function nowyOkret() {
    fiz.reset();
    okr3d.podepnijWszystkie();
    tarcze.synchronizuj();
    przywiaz();
    for (const p of pociski) { p.t = -1; p.m.visible = false; }
    doStrzalu.length = 0;
    // pole od razu pełne (bez rozruchu przy każdej zmianie stanu)
    for (let i = 0; i < 45; i++) krokFizyki(false);
  }
  function ustawStan(id) {
    if (!STANY[id]) return;
    S.stan = id;
    nowyOkret();
    doStanu = STANY[id].serie.length ? new DoStanu(fiz, id, prng(7)) : null;
    odswiezPanel();
  }
  function koniecStanu() {
    doStanu = null;
    const ok = fiz.gracz, b = ok.model.bodies[0];
    b.vel.x = b.vel.y = b.vel.z = 0; b.angVel.x = b.angVel.y = b.angVel.z = 0;
    ostatnieTrafienie = czas;
  }
  // pokaz walki: tarcza spada, pęka, potem kadłub aż do krytycznego — i od nowa
  const pokaz = { t: 0, i: 0 };
  const SCENARIUSZ = [['ciezka', 'prawa'], ['ciezka', 'prawa'], ['rakieta', 'dziob'], ['ciezka', 'lewa'], ['rakieta', 'prawa'], ['ciezka', 'prawa'], ['rakieta', 'lewa'], ['ciezka', 'dziob'], ['rakieta', 'prawa'], ['rakieta', 'rufa']];
  function krokPokazu(dt) {
    if (!S.pokaz || doStanu) return;
    pokaz.t -= dt;
    if (pokaz.t > 0) return;
    const wn = fiz.wnetrznosci.stan(fiz.gracz);
    if (fiz.gracz.zniszczony || wn.kadlub < 0.16) { pokaz.i = 0; pokaz.t = 3.2; nowyOkret(); return; }
    const [bron, strona] = SCENARIUSZ[pokaz.i++ % SCENARIUSZ.length];
    salwa(strona, bron);
    pokaz.t = 1.9;
  }

  // ------------------------------------------------------------------------------------------ fizyka
  function krokFizyki(obraz = true) {
    // AGENT: strzał dema trafia pole MIĘDZY krokami, a `krok()` walki zaczyna od wyzerowania zdarzeń — odbiór przed krokiem
    zdarzeniaPola(obraz);
    if (obraz) tarcze.poKroku();
    fiz.krok();
    SimClock.advance(DT);
    if (obraz) okr3d.poKroku(null); else okr3d.obrazGracza()?.zapisz();
  }
  function fizyka(dt) {
    const t = performance.now();
    if (doStanu) {
      // przewijanie ostrzału do stanu: ~9 ms liczenia na klatkę, co najmniej jeden krok
      let dalej = true;
      do { dalej = doStanu.krok(); krokFizyki(false); } while (dalej && performance.now() - t < 9);
      if (!dalej) koniecStanu();
      akum = 0;
      return 1;
    }
    akum = Math.min(akum + dt, 5 * DT);
    while (akum >= DT) {
      akum -= DT;
      for (let i = doStrzalu.length - 1; i >= 0; i--) { const s = doStrzalu[i]; s.t -= DT; if (s.t <= 0) { doStrzalu.splice(i, 1); wypuscSalwe(s); } }
      for (const p of pociski) {
        if (p.t < 0) continue;
        p.t += DT;
        if (p.t >= p.T) { p.t = -1; p.m.visible = false; trafienie(strzalSwiat(fiz, fiz.gracz, p.bron, p.o, p.d), p.bron); }
      }
      krokFizyki();
    }
    return akum / DT;
  }

  // ------------------------------------------------------------------------------------------ układ hologramu na ekranie
  const mysz = { x: W * 0.62, y: H * 0.42, prawy: false, srodek: false };
  const _k = new THREE.Vector3(), _g = new THREE.Vector3(), _q = new THREE.Quaternion(), _z = new THREE.Vector3(0, 0, 1), _l = { x: 0, y: 0 }, _pr = { x: 0, y: 0 };
  let uwaga = 1;
  /** Prostokąty widoków [px CSS] i miejsca liczb dla wariantu; `jed` — jednostka kokpitu (1 px przy 1080p). */
  function ulozWidoki(yaw, dt) {
    const jed = kokpit.scale, sr = W / 2, V = WARIANTY[S.wariant], duzy = S.powiekszenie && V.widoki.length > 0;
    for (const w of Object.values(widoki)) w.wl = false;
    if (!V.widoki.length) return;
    // spokój (pole pełne, nic nie trafia) — hologram przygasa jak reszta odczytów kokpitu, trafienie zapala go od razu
    const spokoj = czas - ostatnieTrafienie, wn = fiz.gracz.wnStan, ciezko = (wn?.kadlub ?? 1) < 0.35;
    const cu = duzy || doStanu || spokoj < 4 || ciezko || fiz.gracz.tarcza.udzial() < 0.995 ? 1 : 0;
    uwaga += (cu - uwaga) * (1 - Math.exp(-dt * (cu > uwaga ? 14 : 1.6)));
    const zOkretem = S.kurs === 'okret', kat = kam.kat * Math.PI / 180;
    // stałe ustawienie: od prawej burty, z tyłu i z góry (dziób w prawo); „z okrętem” — tak, jak okręt stoi w kadrze gry
    const kier = zOkretem ? _k.set(0, -Math.sin(kat), Math.cos(kat)) : _k.set(-0.32, -0.80, 0.56);
    const gora = zOkretem ? _g.set(0, Math.cos(kat), Math.sin(kat)) : _g.set(0, 0, 1);
    const q = zOkretem ? _q.setFromAxisAngle(_z, yaw - kam.az * Math.PI / 180) : _q.identity();
    const stala = zOkretem ? 1010 : 0;
    /** Widok o środku `cx`, dolnej krawędzi `dol` i wymiarach; powiększony staje obok okrętu (`bok` −1 lewo, 1 prawo). */
    const poloz = (w, cx, dol, sz, wy, bok = -1) => {
      if (duzy) {
        const s = Math.min(W * (V.widoki.length > 1 ? 0.31 : 0.44) / sz, H * 0.60 / wy);
        sz *= s; wy *= s; cx = V.widoki.length > 1 ? sr + (bok < 0 ? -0.27 : 0.19) * W : sr - Math.max(sz / 2 + 0.04 * W, 0.24 * W); dol = H * 0.50 + wy / 2 - 30 * jed;
      }
      holo.ustawProstokat(w, cx - sz / 2, dol - wy, sz, wy, W, H);
      w.jasnosc = 0.70 + 0.30 * uwaga;
      w.wl = true;
    };
    const odstep = (duzy ? 14 : 5) * jed, dol = H - 78 * jed;
    /** Dwie liczby pod modelem: pod swoimi łukami, a gdy model obraca się z okrętem — w stałych miejscach (nie chodzą za łukiem). */
    const liczby = (w, y, alfa = 1) => {
      if (zOkretem) { _l.x = w.px.x + w.px.w * 0.27; _pr.x = w.px.x + w.px.w * 0.73; }
      else { holo.lukNaEkranie(w, -0.5, _l); holo.lukNaEkranie(w, 0.5, _pr); }
      kokpit.polozOdczyt('hp', _l.x, y, 0.5, alfa); kokpit.polozOdczyt('tarcza', _pr.x, y, 0.5, alfa);
    };
    if (S.wariant === 'jeden') {
      const w = widoki.jeden;
      if (zOkretem) poloz(w, sr - 420 * jed, dol - 26 * jed, 330 * jed, 296 * jed); else poloz(w, sr - 436 * jed, dol, 380 * jed, 226 * jed);
      holo.ustawKamere(w, kier, gora, q, stala);
      liczby(w, zOkretem ? w.px.y + w.px.h : holo.dolPierscienia(w) + odstep);
    } else if (S.wariant === 'dwa') {
      const { okret: a, tarcza: b } = widoki, sz = (zOkretem ? 310 : 356) * jed, wy = (zOkretem ? 278 : 212) * jed, d2 = dol - (zOkretem ? 26 : 12) * jed;
      poloz(a, sr - 424 * jed, d2, sz, wy, -1); poloz(b, sr + 424 * jed, d2, sz, wy, 1);
      holo.ustawKamere(a, kier, gora, q, stala); holo.ustawKamere(b, kier, gora, q, stala);
      const y = zOkretem ? a.px.y + a.px.h : Math.max(holo.dolPierscienia(a), holo.dolPierscienia(b)) + odstep;
      if (zOkretem) { _l.x = a.px.x + a.px.w / 2; _pr.x = b.px.x + b.px.w / 2; } else { holo.lukNaEkranie(a, 0, _l); holo.lukNaEkranie(b, 0, _pr); }
      kokpit.polozOdczyt('hp', _l.x, y, 0.5); kokpit.polozOdczyt('tarcza', _pr.x, y, 0.5);
    } else if (S.wariant === 'gora') {
      const w = widoki.gora;
      poloz(w, sr - 372 * jed, dol - 18 * jed, 178 * jed, 312 * jed);
      holo.ustawKamere(w, _k.set(0, 0, 1), _g.set(1, 0, 0));
      const y = holo.dolPierscienia(w) + odstep, x = w.px.x + w.px.w / 2;
      kokpit.polozOdczyt('hp', x - 9 * jed, y, 1); kokpit.polozOdczyt('tarcza', x + 9 * jed, y, 0);
    } else if (S.wariant === 'celownik') {
      const w = widoki.celownik, sz = (zOkretem ? 180 : 196) * jed, wy = (zOkretem ? 162 : 118) * jed;
      // pod kursorem po prawej; przy brzegu okna przeskakuje na drugą stronę
      const naPrawo = mysz.x + 36 * jed + sz < W - 8, podKur = mysz.y + 20 * jed + wy + 26 * jed < H - 8;
      poloz(w, naPrawo ? mysz.x + 36 * jed + sz / 2 : mysz.x - 36 * jed - sz / 2, podKur ? mysz.y + 20 * jed + wy : mysz.y - 24 * jed, sz, wy);
      holo.ustawKamere(w, kier, gora, q, stala);
      const cel = duzy || doStanu ? 1 : Math.max(ciezko ? 0.62 : 0, 1 - Math.max(0, spokoj - 3.2) / 0.7);
      w.moc += (Math.max(0, Math.min(1, cel)) - w.moc) * (1 - Math.exp(-dt * 9));
      liczby(w, zOkretem ? w.px.y + w.px.h : holo.dolPierscienia(w) + odstep * 0.6, w.moc);
    }
  }

  // ------------------------------------------------------------------------------------------ panel
  const panel = $('panel');
  function przyciski(grupa, lista, akcja) {
    const box = panel.querySelector(`[data-grupa="${grupa}"]`);
    for (const [id, napis] of lista) {
      const b = document.createElement('button');
      b.textContent = napis; b.dataset.id = id;
      b.addEventListener('click', () => { akcja(id); b.blur(); });
      box.appendChild(b);
    }
  }
  function ustawWariant(id) {
    if (!WARIANTY[id]) return;
    S.wariant = id;
    const V = WARIANTY[id];
    kokpit.ustawLuki(V.luki); kokpit.ustawOdczyty(V.odczyty);
    ostatnieTrafienie = czas;                                // wariant przy celowniku pokazuje się od razu po wyborze
    odswiezPanel();
  }
  function ustawTlo(id) {
    if (!TLA[id]) return;
    S.tlo = id;
    // okręt zostaje w początku fizyki, przestawia się tylko miejsce sceny: czysty kosmos (na północ od Ziemi — kamera patrzy
    // na północ, planeta jest za nią) albo jasna strona Ziemi pod hologramem (próba czytelności)
    const Z = kule.find((c) => c.id === 'earth');
    let x = Z.x, y = Z.y - Z.R * 6;
    if (id === 'ziemia') { x = Z.x + 0.42 * (Z.R + 1100); y = Z.y - 0.907 * (Z.R + 1100); }
    u.X = x; u.Y = -y;
    okr3d.ustawPoczatek(u.X, u.Y, 0);
    odswiezPanel();
  }
  przyciski('wariant', Object.entries(WARIANTY).map(([k, v]) => [k, v.nazwa]), ustawWariant);
  przyciski('stan', Object.entries(STANY).map(([k, v]) => [k, v.nazwa]), (id) => { S.pokaz = false; ustawStan(id); });
  przyciski('salwa', Object.entries(STRONY).map(([k, v]) => [k, v.nazwa]), (id) => salwa(id));
  przyciski('bron', Object.entries(BRONIE_PANELU), (id) => { S.bron = id; odswiezPanel(); });
  przyciski('kurs', [['staly', 'Zawsze tak samo'], ['okret', 'Obraca się z okrętem']], (id) => { S.kurs = id; odswiezPanel(); });
  przyciski('tlo', Object.entries(TLA), ustawTlo);
  const przelacz = (id, f) => $(id).addEventListener('click', (e) => { f(); odswiezPanel(); e.target.blur(); });
  przelacz('b-pokaz', () => { S.pokaz = !S.pokaz; if (S.pokaz) { S.stan = ''; doStanu = null; pokaz.i = 0; pokaz.t = 1.2; nowyOkret(); } });
  przelacz('b-duzy', () => { S.powiekszenie = !S.powiekszenie; });
  function odswiezPanel() {
    const zaznacz = (g, id) => panel.querySelectorAll(`[data-grupa="${g}"] button`).forEach((b) => b.classList.toggle('on', b.dataset.id === id));
    zaznacz('wariant', S.wariant); zaznacz('stan', S.stan); zaznacz('bron', S.bron); zaznacz('kurs', S.kurs); zaznacz('tlo', S.tlo);
    $('opis').textContent = WARIANTY[S.wariant].opis;
    $('b-pokaz').textContent = S.pokaz ? 'Zatrzymaj pokaz walki' : 'Pokaz walki';
    $('b-pokaz').classList.toggle('on', S.pokaz);
    $('b-duzy').textContent = S.powiekszenie ? 'Wróć do kokpitu' : 'Powiększ hologram';
    $('b-duzy').classList.toggle('on', S.powiekszenie);
  }

  // ------------------------------------------------------------------------------------------ wejście
  let altSam = false;
  const KLAWISZE = { KeyW: 'naprzod', KeyS: 'wstecz', KeyA: 'lewo', KeyD: 'prawo' };
  window.addEventListener('keydown', (e) => {
    if (e.code === 'AltLeft' || e.code === 'AltRight') { e.preventDefault(); if (!e.repeat) altSam = true; return; }
    altSam = false;
    if (KLAWISZE[e.code]) { fiz.wejscie[KLAWISZE[e.code]] = true; e.preventDefault(); return; }
    if (e.repeat) return;
    const nr = /^Digit([0-4])$/.exec(e.code);
    if (nr) ustawWariant(Object.keys(WARIANTY)[+nr[1]]);
  });
  window.addEventListener('keyup', (e) => {
    if (KLAWISZE[e.code]) fiz.wejscie[KLAWISZE[e.code]] = false;
    if ((e.code === 'AltLeft' || e.code === 'AltRight') && altSam) { altSam = false; przelaczTryb(kam); }
  });
  window.addEventListener('blur', () => { altSam = false; for (const k of Object.values(KLAWISZE)) fiz.wejscie[k] = false; });
  const _r = { o: [0, 0, 0], d: [0, 0, 0] }, _o = [0, 0, 0];
  kanwa.addEventListener('contextmenu', (e) => e.preventDefault());
  kanwa.addEventListener('pointerdown', (e) => {
    kanwa.setPointerCapture(e.pointerId); altSam = false;
    mysz.x = e.clientX; mysz.y = e.clientY;
    if (e.button === 2) mysz.prawy = true;
    if (e.button === 1) { mysz.srodek = true; e.preventDefault(); }
    if (e.button === 0 && !doStanu) {
      promienEkranu(kam, e.clientX, e.clientY, _r);
      scenaNaFizyke(u, _r.o[0], _r.o[1], _r.o[2], _o);
      // smuga wchodzi z 3000 j. przed okrętem, żeby dolatywała od razu
      const p = fiz.gracz.model.bodies[0].pos, dl = (p.x - _o[0]) * _r.d[0] + (p.y - _o[1]) * _r.d[1] + (p.z - _o[2]) * _r.d[2] - 1500;
      if (dl > 0) for (let q = 0; q < 3; q++) _o[q] += _r.d[q] * dl;
      wystrzel(S.bron, _o, _r.d, 1300);
    }
  });
  kanwa.addEventListener('pointermove', (e) => {
    const dx = e.clientX - mysz.x, dy = e.clientY - mysz.y;
    mysz.x = e.clientX; mysz.y = e.clientY;
    if (kam.tryb !== 'wolna') return;
    if (mysz.srodek || (mysz.prawy && e.shiftKey)) przesun(kam, dx, dy); else if (mysz.prawy) obroc(kam, dx, dy);
  });
  kanwa.addEventListener('pointerup', (e) => { if (e.button === 2) mysz.prawy = false; if (e.button === 1) mysz.srodek = false; });
  kanwa.addEventListener('wheel', (e) => { e.preventDefault(); kolko(kam, e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY); }, { passive: false });
  window.addEventListener('resize', () => { W = innerWidth; H = innerHeight; Core3D.resize(W, H); ustawOkno(kam, W, H); });

  // ------------------------------------------------------------------------------------------ klatka
  const _p = [0, 0, 0], _v = [0, 0], _gr = [0, 0], _sw = [0, 0, 0];
  const Zh = { kadlub: 1, kadlubDuch: 1, kadlubTraf: 0, tarcza: 1, tarczaDuch: 1, tarczaTraf: 0 };
  function klatka(teraz) {
    const t1 = performance.now();
    const dtK = S.ost ? Math.min(0.1, Math.max(0, (teraz - S.ost) / 1000)) : 0;
    S.ost = teraz;
    const dt = S.pauza ? 0 : dtK;
    czas += dt;
    krokPokazu(dt);
    const alpha = dt > 0 || doStanu ? fizyka(dt) : 1;
    S.msFizyka = performance.now() - t1;
    const ok = fiz.gracz;
    uszkodzenia();
    okr3d.klatka(alpha, fiz.czas - (1 - alpha) * DT);
    for (const p of pociski) if (p.t >= 0) { const s = PREDKOSC * (p.t + alpha * DT); p.m.position.set(p.o[0] + p.d[0] * s, p.o[1] + p.d[1] * s, p.o[2] + p.d[2] * s); }
    const og = okr3d.obrazGracza(), poz = og ? og.rama.pos : _p, b0 = ok.model.bodies[0];
    _v[0] = b0.vel.x; _v[1] = b0.vel.y;
    const cam = krokKamery(kam, { dt: dtK, u, poza: poz, v: _v, kule });
    okr3d.ustawLod(cam);
    ustawKamereGlobalna(stan, cam, teraz);
    fizykaNaGre(u, poz[0], poz[1], _gr);
    const sh = stan.ship, yaw = og ? yawZMacierzy(og.rama.R) : 0;
    sh.pos.x = sh.x = _gr[0]; sh.pos.y = sh.y = _gr[1]; sh.vel.x = sh.vx = _v[0]; sh.vel.y = sh.vy = -_v[1]; sh.angle = -yaw;
    stan.playerPose.x = _gr[0]; stan.playerPose.y = _gr[1]; stan.playerPose.angle = -yaw;
    przesuniecieSwiatla(uklad.SUN.x - cam.x, -(uklad.SUN.y - cam.y), _sw);
    okr3d.kierunekSlonca.set(_sw[0], _sw[1], _sw[2]).normalize();
    Core3D.syncCamera(cam);
    SimClock.beginRender(1, DT, dt <= 0);
    window.updatePlanets3D(dt, cam);
    tarcze.klatka(dt, cam);
    // kokpit: radar ~10 Hz, reszta ~30 Hz (rytm gry); hologram czyta te same wygładzone odczyty co łuki
    if (teraz - tKokpit >= 33) {
      const cz = teraz - tRadar >= 100;
      daneOkretu(ok, og, true, odczyt);
      odswiezSwiat(swiatUI, { u, dane: [odczyt], zPlaszczyzny: zPl, klasy, czesci: cz });
      if (cz) { tRadar = teraz; weEnv.zasieg = kokpit.getRadarRange(); odswiezEnv(envRadaru, weEnv); weKokpit.radar = radar.collect(envRadaru); }
      tKokpit = teraz;
      weKokpit.gracz = swiatUI.gracz; weKokpit.bron = S.bron; weKokpit.kamera = kam.tryb;
      daneKokpitu(weKokpit, daneUI);
      kokpit.aktualizujGre(daneUI, 0, null);
    }
    const v = kokpit.vitals;
    Zh.kadlub = v.hull.shown; Zh.kadlubDuch = v.hull.ghost; Zh.kadlubTraf = Math.min(1, v.hull.hit * 3);
    Zh.tarcza = v.shield.shown; Zh.tarczaDuch = v.shield.ghost; Zh.tarczaTraf = Math.min(1, v.shield.hit * 3);
    ulozWidoki(yaw, dtK);
    holo.klatka(czas, Zh);
    Core3D.render();
    const t2 = performance.now();
    if (WARIANTY[S.wariant].widoki.length) { holo.rysuj(); wyslijZgloszenia(); }
    S.msHologram += (performance.now() - t2 - S.msHologram) * 0.05;
    S.msKlatka += (performance.now() - t1 - S.msKlatka) * 0.05;
    S.klatki++; S.fpsK++;
    if (teraz - S.fpsT >= 500) { S.fps = S.fpsK * 1000 / Math.max(1, teraz - S.fpsT); S.fpsK = 0; S.fpsT = teraz; status(); }
    const cz = S.czekajacy;
    for (let i = cz.length - 1; i >= 0; i--) { if (--cz[i].n > 0) continue; const f = cz[i].ok; cz.splice(i, 1); f(true); }
  }
  function status() {
    const wn = fiz.gracz.wnStan;
    $('status').textContent = doStanu ? 'przewijanie ostrzału…'
      : fiz.gracz.zniszczony ? 'okręt zniszczony' : `kadłub ${Math.round(wn.kadlub * 100)}% · tarcza ${Math.round(fiz.gracz.tarcza.udzial() * 100)}% · ${Math.round(S.fps)} kl/s`;
  }
  let bledyK = 0;
  function petla(t) {
    try { klatka(t); bledyK = 0; } catch (e) { zglos(`Klatka: ${e?.stack || e}`); if (++bledyK > 20) return; }
    requestAnimationFrame(petla);
  }
  const czekajKlatek = (n = 1) => new Promise((ok) => S.czekajacy.push({ n: Math.max(1, n | 0), ok }));

  // ------------------------------------------------------------------------------------------ start
  ustawWariant(S.wariant);
  ustawStan('caly');
  kurtyna('kompilacja shaderów…');
  // tło z planetą raz pod kurtyną: jej materiały kompilują się tutaj, nie w klatce, w której ktoś zmieni tło
  const tloStartu = S.tlo;
  ustawTlo('ziemia');
  klatka(performance.now());
  await Promise.all([Core3D.warmup.flush?.({ timeoutMs: 30000, pelnaKolejka: true }), holo.rozgrzej()]);
  for (const p of pociski) p.m.visible = false;
  requestAnimationFrame(petla);
  await czekajKlatek(8);
  ustawTlo(tloStartu);
  await czekajKlatek(4);
  S.odsloniete = true;
  ustawStan('wymiana');
  $('loading').style.display = 'none';

  Object.assign(hak, {
    stats() {
      const ok = fiz.gracz, wn = ok.wnStan;
      return {
        bledy: S.bledy.slice(), pipelineSync: S.pipelineSync, pipelineSyncNazwy: S.pipelineSyncNazwy.slice(), ladowanieMs: Math.round(performance.now() - t0),
        klatka: { numer: S.klatki, fps: Math.round(S.fps), cpuMs: +S.msKlatka.toFixed(2), hologramMs: +S.msHologram.toFixed(3), fizykaMs: +S.msFizyka.toFixed(2), gpuMs: +(Number(Core3D.gpuFrameMs) || 0).toFixed(3), gpuProbki: Core3D.gpuFrameSamples | 0 },
        wariant: S.wariant, stan: S.stan, przewijanie: !!doStanu, kadlub: +wn.kadlub.toFixed(3), tarcza: +ok.tarcza.udzial().toFixed(3), rdzen: +wn.rdzen.toFixed(3), silniki: [wn.silnikiZywe, wn.silniki],
        zniszczony: !!ok.zniszczony, dziury: ok.tarcza.nDziur, czesci: ok.model.bodies.length, plytek: holo.nPlytek, krawedzi: holo.nKrawedzi, stat: { ...holo.stat },
        widoki: Object.fromEntries(Object.entries(widoki).filter(([, w]) => w.wl).map(([k, w]) => [k, { ...w.px, cel: [w.rt.width, w.rt.height], moc: +w.moc.toFixed(2) }])), skala: kokpit.scale
      };
    },
    runFrames: async (n = 1) => { await czekajKlatek(n); return S.klatki; },
    /** o: { wariant, stan, tlo, bron, kurs, duzy, pokaz, pauza, zoom, mysz: [x, y] } */
    async ustaw(o = {}) {
      if (o.tlo) ustawTlo(o.tlo);
      if (o.wariant) ustawWariant(o.wariant);
      if (o.bron) S.bron = o.bron;
      if (o.kurs) S.kurs = o.kurs;
      if (o.duzy !== undefined) S.powiekszenie = !!o.duzy;
      if (o.pokaz !== undefined) S.pokaz = !!o.pokaz;
      if (o.pauza !== undefined) S.pauza = !!o.pauza;
      if (Number.isFinite(o.zoom)) kam.zoom = kam.zoomCel = o.zoom;
      if (Array.isArray(o.mysz)) { mysz.x = o.mysz[0]; mysz.y = o.mysz[1]; }
      if (o.stan) { S.pokaz = false; ustawStan(o.stan); for (let i = 0; i < 4000 && doStanu; i++) await czekajKlatek(1); }
      odswiezPanel();
      return true;
    },
    salwa: (strona = 'prawa', bron) => { salwa(strona, bron); return true; },
    wnetrze: { Core3D, holo, fiz, kokpit, okr3d, tarcze, kam, u, widoki, kule }
  });
  if (!hak.error) hak.ready = true;
}

main().catch((e) => { kurtyna('Błąd startu — szczegóły na dole strony.'); zglos(`Start: ${e?.stack || e}`); });
