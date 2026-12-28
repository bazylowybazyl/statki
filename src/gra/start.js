// ============================================================
// NOWA GRA 3D — START I PĘTLA (krok 1 planu `docs/PLAN-nowa-gra-3d.md`; strona `gra.html`, reguła `gra-3d`).
//
// Gracz od razu leci Atlasem na szkielecie z płytami przy Ziemi z ringiem „Halo” (bez menu): kamera pochylona 40° z
// prawdziwą wysokością albo wolna (Alt), taran i ostrzał trzech kukieł (Bellator, frachtowiec TN, Iron Skull), które
// gną się i rozpadają jak w demie szkieletu.
//
// Kolejność startu (audyt świata § 2.2): Core3D.init → ready → planety (stałe światła sceny) → ring i pas →
// okręty (obraz + rozgrzewka) → klatka → warmup.flush → kurtyna w dół. Fizyka okrętów w workerze od początku (dane
// pobierane równolegle z urządzeniem GPU).
// Klatka: wejście → kroki fizyki (zegar strony, ≤ 2 na klatkę) → obraz okrętów (interpolacja) → kamera → świat
// (planety, ring, pas) → Core3D.render → HUD.
// Hak narzędzi: window.__gra = { ready, error, stats(), runFrames(n), taran(v, strona), strzal(bron, o), strzalEkran(bron, px, py),
//   kamera(o), ustaw(o), reset() } — `scripts/webgpu/gra-zrzuty.mjs`.
// ============================================================
import { Core3D } from '../3d/core3d.js';
import { ustawTrybCieniCial3D } from '../3d/sunShadowMask.js';
import { swiatloKadru } from '../data/kierunekSwiatlaSlonca.js';
import { SwiatOkretow3D } from '../3d/okretySzkielet/obrazOkretow.js';
import { DT, prng } from '../okrety-szkielet/stale.js';
import { BRONIE } from '../okrety-szkielet/plyty/bron.js';
import { zbudujUklad, ziarnoZAdresu, miejsceStartu, PRZELACZNIK_SKALI_UKLADU } from './mapaUkladu.js';
import { utworzRejestr } from './przelaczniki.js';
import { wyborStoczni } from './stocznia/stanStoczni.js';
import { PRZELACZNIK_LOD, wczytajLod } from './lod.js';
import { PRZELACZNIK_SILNIKOW } from './silniki.js';
import { brylyGondoli } from '../3d/okretySzkielet/gondola/silnikiGry.js';
import { PRZELACZNIK_GRUBOSCI_PASA } from '../game/beltVolume.js';
import { utworzUklad, fizykaNaGre, yawZMacierzy, scenaNaFizyke } from './uklad.js';
import { utworzKamere, KAMERA_GRY, ustawOkno, ustawZblizenie, zoomStartu, krokKamery, przelaczTryb, kolko, obroc, przesun, promienEkranu, rzutNaEkran } from './kamera.js';
import { utworzWejscieGry, akcjaZbocza, utworzStukniecia, wejscieLotuZAkcji, KODY_BEZ_DOMYSLNEJ } from './akcje.js';
import { NAMIAR_CIAL } from './interfejs/namiarCial.js';
import { utworzStanRenderu, podepnijGlobale, ustawKamereGlobalna, startSwiata, klatkaSwiata } from './swiat.js';
import { wczytajModele, PRZELACZNIK_GRODZI, PRZELACZNIK_SUPERKAPITALU, utworzFizyke, opisOkretu } from './okrety.js';
import { PRZELACZNIK_PROBY_SZKLA } from './szklo/przelaczniki.js';
import { utworzHud, odczytHud } from './hud.js';
import { kuleSwiata, wlotWCialo } from './cialaNiebieskie.js';
import { modulyStart, modulyHak, modulyAkcja, modulyWskaznik, modulyLinieHud, modulyHakiNarzedzi } from './moduly.js';
import { utworzPamiec } from './pamiec.js';
import { SimClock } from '../game/simClock.js';
import { PRZELACZNIK_PLANETY, dodajPlanete } from './planeta21/modul.js';
import { PLANETY_LOTU, tylkoDuzyUklad, ukladZLotem, ustawWyglad, ustawZrodlo } from './planeta21/planetyLotu.js';
import { PRZELACZNIK_UKLADU, zbudujDuzyUklad } from './duzyUklad.js';
import { startPoF2, pamietajF2 } from './ringSzeroki/start.js';
import { STARTY_PRZESTRZENI } from './pierscienie/starty.js';

/** Odstęp startu od zewnętrznej krawędzi ringu Ziemi [j.] (po stronie Słońca; rząd kukieł dalej od ringu). */
const ODSTEP_OD_RINGU = 2400;
const KLATKI_POD_KURTYNA = 6;

const $ = (id) => document.getElementById(id);
const hak = window.__gra = { ready: false, error: null };
const S = {
  bledy: [], uwagi: [], pipelineSync: 0, pipelineSyncNazwy: [], odsloniete: false,
  bron: 'ciezka', pauza: false, mysz: { x: 0, y: 0, lewy: false, prawy: false, srodek: false, shift: false, ost: 0 },
  ostatnia: 0, klatki: 0, fps: 0, fpsK: 0, fpsT: 0, msCpu: 0, msCpuSr: 0, czasy: {}, czekajacy: [], trybKukiel: 'dzialajace',
  // części CPU OSTATNIEJ klatki [ms] (nakładka wydajności — P, `src/gra/perf/`): 0 wejście i moduły przed krokiem, 1 lustro
  // fizyki (kroki z workera + `poKrokuFizyki`), 2 obraz okrętów, 3 kamera, świat i moduły przed renderem, 4 `Core3D.render`,
  // 5 po renderze (interfejs, HUD); `msCpu` = suma
  czesci: new Float64Array(6)
};
function zglos(t) {
  t = String(t);
  if (S.bledy.length < 60) S.bledy.push(t);
  if (!hak.ready && !hak.error) hak.error = t;
  const el = $('bledy');
  if (el) { el.style.display = 'block'; if (el.textContent.length < 6000) el.textContent += `${t}\n`; }
}
window.addEventListener('error', (e) => zglos(`JS: ${e.message} @ ${e.filename}:${e.lineno}`));
window.addEventListener('unhandledrejection', (e) => zglos(`Promise: ${e.reason?.stack || e.reason}`));
{
  // błędy konsoli (Core3D loguje połknięte błędy pipeline'ów przez console.error) — do statystyk harnessu
  const ce = console.error.bind(console);
  console.error = (...a) => { if (S.bledy.length < 60) S.bledy.push(a.map((x) => (x && x.stack) || String(x)).join(' ').slice(0, 600)); ce(...a); };
}
const kurtyna = (t) => { const el = $('kurtyna-tekst'); if (el) el.textContent = t; };

// widoczność belek spod płyt — worker (wzór dema); wynik wraca do obrazu okrętu
let workerWid = null, nrWid = 0;
const czekaWid = new Map();
function liczWidocznosc(d, sz) {
  if (!workerWid) {
    workerWid = new Worker(new URL('../okrety-szkielet/obraz/widocznoscBelek.worker.js', import.meta.url), { type: 'module' });
    workerWid.onmessage = (ev) => { const r = czekaWid.get(ev.data.id); if (r) { czekaWid.delete(ev.data.id); r(ev.data); } };
  }
  const id = ++nrWid, nOb = d.M.n, ukryte = new Uint8Array(nOb);
  for (let o = 0; o < nOb; o++) if (/^czesc__kratownica/.test(d.M.nazwa[o]) || d.M.klasa[o] === 'grodz') ukryte[o] = 1;
  const t = d.glb.trafienia, mp = d.mapa;
  workerWid.postMessage({ id, sz: { n: sz.n, pos: sz.pos, a: sz.a, b: sz.b, klasa: sz.klasa, przekroj: sz.przekroj }, com: d.com,
    traf: { pos: t.pos, triStart: t.triStart, tri: t.tri }, ukryte,
    mapa: { cell: mp.cell, x0: mp.x0, y0: mp.y0, W: mp.W, H: mp.H, top: mp.top, bot: mp.bot }, distWew: d.objetosc.distWew });
  return new Promise((ok) => czekaWid.set(id, ok));
}

/** Licznik pipeline'ów renderu tworzonych SYNCHRONICZNIE po odsłonięciu gry (ma być 0 — zasada żelazna 5). */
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

async function main() {
  const t0 = performance.now();
  const kanwa = $('gl');
  let W = innerWidth, H = innerHeight;
  // świat: układ Sol (te same stałe co dotąd), miejsce startu przy ringu Ziemi, początek fizyki
  // PRZEŁĄCZNIKI W GRZE (`przelaczniki.js`, panel F2): wybory użytkownika z localStorage (jeden klucz); parametr adresu
  // o nazwie przełącznika — tylko nadpisanie narzędzi. Skala układu („Skala układu”, `?orbity=N` dla narzędzi):
  // orbity × N, far kamery × N; bez wyboru — jak dotąd
  let magazyn = null;
  try { magazyn = window.localStorage; } catch { magazyn = null; }
  let sesja = null;
  try { sesja = window.sessionStorage; } catch { sesja = null; }
  const startGalezi = startPoF2(sesja);
  const przelaczniki = utworzRejestr({ magazyn, adres: location.search, start: startGalezi });
  pamietajF2(przelaczniki, sesja, startGalezi);
  let wymianaWTrakcie = false;
  const okretGracza = przelaczniki.dodaj({
    id: 'okretGracza', nazwa: 'Okręt gracza', krotko: 'okręt',
    opis: 'Nowy okręt pojawi się w tym samym miejscu z pełnym kadłubem i tarczą. Zmiana odłącza cię od doku lub toru. Każdy model zachowuje własne uzbrojenie i paliwo. Frakcja okrętu wyznacza barwy interfejsu i rezerwę pod G.',
    opcje: [
      { wartosc: 'atlas', etykieta: 'Atlas' }, { wartosc: 'augusta-tn', etykieta: 'Augusta' }, { wartosc: 'supercapital-tn', etykieta: 'Aquila' },
      { wartosc: 'pancernik-tn', etykieta: 'Pancernik TN' }, { wartosc: 'niszczyciel-tn', etykieta: 'Niszczyciel TN' }, { wartosc: 'fregata-tn', etykieta: 'Velox' },
      { wartosc: 'jacht-tn', etykieta: 'Stella Nova' }, { wartosc: 'olimp-mars', etykieta: 'Olimp' }, { wartosc: 'supercapital-mars', etykieta: 'Mars' },
      { wartosc: 'bellator', etykieta: 'Bellator' }, { wartosc: 'hasta', etykieta: 'Hasta' }, { wartosc: 'custos', etykieta: 'Custos' }
    ],
    domyslna: 'atlas', tryb: 'naZywo',
    async przyZmianie() {
      if (wymianaWTrakcie) return;
      wymianaWTrakcie = true;
      // W trakcie odpowiedzi workera gracz może już wybrać następny okręt.
      try {
        while (przelaczniki.wartosc('okretGracza') !== fiz.kluczGracza) {
          const klucz = przelaczniki.wartosc('okretGracza');
          if (!fiz.modele[klucz]) throw new Error('Brak danych modelu');
          ctx.wyposazenie?.zapisz();
          const zestaw = ctx.wyposazenie?.czytaj(klucz);
          if (!await F.zmienOkretGracza(klucz, zestaw)) throw new Error('Nie udało się wymienić okrętu');
        }
      } catch (e) {
        przelaczniki.ustaw('okretGracza', fiz.kluczGracza);
        ctx.zglos?.('Zmiana okrętu — ' + e.message);
      } finally { wymianaWTrakcie = false; }
    }
  });
  const duzyUklad = przelaczniki.dodaj(PRZELACZNIK_UKLADU) === 'duzy';
  const orbity = przelaczniki.dodaj(PRZELACZNIK_SKALI_UKLADU);
  const tryb21 = przelaczniki.dodaj(PRZELACZNIK_PLANETY);
  const seed = ziarnoZAdresu(location.search);
  const uklad = duzyUklad || tylkoDuzyUklad(tryb21) ? zbudujDuzyUklad(seed, tryb21) : ukladZLotem(seed, orbity, tryb21) ?? zbudujUklad(seed, { orbity });
  for (const c of uklad.duzy ? uklad.planets.map(p => p.ladowanie) : [uklad.ladowanie]) {
    const planeta = PLANETY_LOTU[c?.id];
    if (!planeta) continue;
    if (planeta.wyglad) ustawWyglad(c, przelaczniki.dodaj(planeta.wyglad));
    if (planeta.zrodlo) ustawZrodlo(c, przelaczniki.dodaj(planeta.zrodlo));
  }
  if (!uklad.ladowanie && tryb21 !== 'wyl' && !Object.hasOwn(STARTY_PRZESTRZENI, tryb21)) {
    const { describePlanet } = await import('../3d/planetGen/planetGenSpec.js');
    dodajPlanete(uklad, describePlanet({ type: 'terran', seed: 21 }).rKm * 1000, tryb21);
  }
  // „Pas asteroid” (grubość pola 3D — `src/game/beltVolume.js`, `naZywo`): wartość startu do budowy świata
  const trybPasa = przelaczniki.dodaj(PRZELACZNIK_GRUBOSCI_PASA);
  const start = miejsceStartu(uklad, ODSTEP_OD_RINGU);
  // rząd kukieł (+Y fizyki) ma stać dalej od Ziemi: początek fizyki w punkcie startu, oś Y = północ sceny
  const u = utworzUklad(start.x, -start.y);
  const stan = utworzStanRenderu(uklad);
  const kam = utworzKamere(W, H, { farMax: KAMERA_GRY.farMax * uklad.skalaOrbit,
    zoomMin: uklad.ladowanie ? H / (3.4 * uklad.ladowanie.R) : KAMERA_GRY.zoomMin });
  if (uklad.planeta21) kam.cam.farMax = Math.max(kam.cam.farMax, uklad.worldSize + 2 * uklad.planeta21.R);
  stan.camera = krokKamery(kam, { dt: 0, u, poza: [0, 0, 0], v: [0, 0] });
  podepnijGlobale(stan);
  // kontekst modułów gry (`moduly.js`) — pola dochodzą w trakcie startu
  const ctx = { S, stan, uklad, u, kam, kanwa, Core3D, zglos, hak, przelaczniki, okno: { W, H } };
  // dane okrętów równolegle z urządzeniem GPU
  const probaSzkla = przelaczniki.dodaj(PRZELACZNIK_PROBY_SZKLA);
  przelaczniki.dodaj(PRZELACZNIK_SUPERKAPITALU);
  const grodzieBellatora = przelaczniki.dodaj(PRZELACZNIK_GRODZI) === 'wl';
  brylyGondoli();      // worker liczy je obok świata
  const daneP = wczytajModele(kurtyna, probaSzkla !== 'wylaczona', ['oba'], grodzieBellatora);
  kanwa.width = W; kanwa.height = H;
  Core3D.init(kanwa);
  // JEDEN ŚWIAT 3D (decyzja użytkownika 2026-12-13): obie kamery patrzą na tę samą scenę — ciała w prawdziwym miejscu,
  // wspólna głębia passów świata w kamerze pochylonej (Core3D + planet3d.assets.js za tą flagą; inne strony bez zmian).
  // Przed planetami: KOREK i tarcze planet biorą skalę przy budowie.
  Core3D.jedenSwiat = true;
  // cień ciał niebieskich 3D w `sunVisibility()` (src/3d/slonce/cienCial.js) — tryb czytany przy budowie węzłów, więc
  // przed planetami, okrętami i rozgrzewką
  ustawTrybCieniCial3D(true);
  Core3D.resize(W, H);
  window.Core3D = Core3D;
  kurtyna('WebGPU…');
  if (!(await Core3D.ready)) {
    kurtyna(`Gra wymaga przeglądarki z WebGPU (${Core3D.gpuError || 'brak adaptera'}).`);
    hak.error = 'webgpu';
    return;
  }
  Core3D.planeShadowCatcher = false;
  licznikPipelineow(Core3D.renderer);
  Core3D.renderer.backend.device?.addEventListener?.('uncapturederror', (e) => zglos(`WebGPU: ${e.error?.message || e.error}`));
  S.czasy.urzadzenieMs = Math.round(performance.now() - t0);
  // Zabudowa ringu i jej ściany powstają przed startem modułów.
  const portK7Ziemi = wyborStoczni(przelaczniki, uklad) !== 'C';
  const miastoTN = true;
  const sw = await startSwiata(uklad, stan, { postep: kurtyna, trybPasa, portK7Ziemi, miastoTN });
  S.czasy.swiatMs = Math.round(performance.now() - t0);
  S.czasy.swiat = sw.czasy;   // części startu świata (planety, ring, pas: szczyty, obraz, cień, GPU) — liczby ładowania
  const dane = await daneP;
  S.uwagi.push(...dane.uwagi);
  S.czasy.daneMs = dane.ms;

  // okręty: obraz w Core3D, fizyka w workerze
  kurtyna('okręty: obraz i fizyka…');
  // nowy wygląd kadłuba i cień ciał 3D tylko w grze (dema — dawny obraz)
  const okr3d = new SwiatOkretow3D({ liczWidocznosc, nowyWyglad: true, gondole: true });
  okr3d.trybLod = przelaczniki.dodaj({ ...PRZELACZNIK_LOD, przyZmianie: v => { okr3d.trybLod = v; } });
  okr3d.silniki.wlacz(przelaczniki.dodaj({ ...PRZELACZNIK_SILNIKOW, przyZmianie: v => okr3d.ustawSilniki(v === 'nowe') }) === 'nowe');
  okr3d.silniki.naUderzenie = (sila) => kam.strzaly.trafienie(sila * Math.min(1, kam.zoom / 0.35));      // z daleka słabiej
  okr3d.ustawPoczatek(u.X, u.Y, 0);
  const F = utworzFizyke(dane, {
    okretGracza: probaSzkla === 'gracz' ? 'proba-szkla' : okretGracza,
    // zegar symulacji (`SimClock.sim` — nośniki efektów broni, moduły czytające czas gry): RAZ na krok fizyki, tylko tutaj
    poKroku: (stery) => { SimClock.advance(DT); okr3d.poKroku(stery); modulyHak('poKrokuFizyki', ctx, stery); },
    poResecie: () => { okr3d.podepnijWszystkie(); },
    poTaranie: () => { const ob = okr3d.obrazGracza(); if (ob) { ob.zapisz(); ob.zapisz(); } },
    poStrzale: (w, bronId, _bron, o) => {
      okr3d.iskryStrzalu(w, bronId);
      if (bronId === 'rakieta') ctx.dzwiekRakiet?.testowy(o, w?.swiat);
      else ctx.dzwiekDzial?.testowy(bronId, o, w?.swiat);
    },
    blad: zglos,
    swiatStoi: () => S.pauza
  });
  const fiz = F.fiz;
  okr3d.podepnijScene(fiz);
  const modeleGracza = przelaczniki.wpis('okretGracza').opcje.map(o => o.wartosc);
  // Narzędzie zrzutów przejmuje także NPC. Zbuduj ich osłony przed oddaniem geometrii, bez zmian w F2.
  if (new URLSearchParams(location.search).get('zrzutyFloty') === '1') {
    modeleGracza.push('pancernik-mars', 'niszczyciel-mars', 'fregata-mars', 'frachtowiec');
  }
  okr3d.zglosRozgrzewke(modeleGracza);
  await wczytajLod(Object.keys(fiz.modele), (k, l, ab) => okr3d.zasoby.dodajLod(fiz.dane(k), l, ab), S.uwagi, [0.5, 1, 2], grodzieBellatora);
  await okr3d.wczytajSilniki();
  const zStartu = fiz.gracz ? fiz.gracz.model.ramaM.o[2] : 0;
  const kule = kuleSwiata(uklad);
  S.wlot = null;
  Object.assign(ctx, { F, fiz, okr3d, sw, kule });
  // gracz: wymiary dla nieba, pasa i ringu (stan renderu — układ gry)
  function wymiaryGracza() {
    if (!fiz.gracz) return;
    const ob = fiz.gracz.d.obrys, A = fiz.gracz.d.glb.trafienia.aabb;
    stan.ship.h = ob.x1 - ob.x0; stan.ship.w = ob.y1 - ob.y0;
    let wierzch = 0;
    for (let i = 5; i < A.length; i += 6) if (A[i] > wierzch) wierzch = A[i];
    ustawZblizenie(kam, stan.ship.h, wierzch);
    kam.zoom = kam.zoomCel = zoomStartu(kam);
  }
  wymiaryGracza();
  F.naZmianeOkretow.push(co => { if (co === 'gracz') wymiaryGracza(); });
  for (let i = 0; i < 2000 && !F.zdalna.gotowy; i++) await new Promise((ok) => setTimeout(ok, 10));
  if (!F.zdalna.gotowy) zglos('worker fizyki nie zgłosił gotowości w 20 s');
  S.czasy.fizykaMs = Math.round(performance.now() - t0);

  // ---------------------------------------------------------------------------------------------- wejście
  const input = utworzWejscieGry();
  const wej = {};
  const losRozrzutu = prng(0x2b7e15);
  const _g = [0, 0], _f = [0, 0, 0], _o = [0, 0, 0], _swiatlo = [0, 0, 0];
  const strzelEkran = (bronId, px, py) => {
    const r = promienEkranu(kam, px, py);
    scenaNaFizyke(u, r.o[0], r.o[1], r.o[2], _o);
    const b = BRONIE[bronId];
    if (b.rozrzut > 0) { _o[0] += (losRozrzutu() - 0.5) * b.rozrzut * 2; _o[1] += (losRozrzutu() - 0.5) * b.rozrzut * 2; }
    return F.strzel(bronId, [_o[0], _o[1], _o[2]], r.d);
  };
  const akcja = (id) => {
    if (modulyAkcja(id, ctx)) return;
    if (id === 'kamera.wolna') { if (kam.czyn) kam.czyn.alt(kam); else przelaczTryb(kam); zakonczObrot(); }
    else if (id === 'bron.lekka') S.bron = 'lekka';
    else if (id === 'bron.ciezka') S.bron = 'ciezka';
    else if (id === 'bron.rakieta') S.bron = 'rakieta';
    else if (id === 'kukly.tryb') { S.trybKukiel = S.trybKukiel === 'wraki' ? 'dzialajace' : 'wraki'; F.ustawKukly(S.trybKukiel); }
    else if (id === 'scena.taran') F.taranuj(300, 'prawa');
    else if (id === 'scena.reset') F.reset();
    else if (id === 'gra.pauza') S.pauza = !S.pauza;
    else if (id === 'hud.ukryj') document.body.classList.toggle('bez-hud');
  };
  const stukniecia = utworzStukniecia();
  window.addEventListener('keydown', (e) => {
    if (KODY_BEZ_DOMYSLNEJ.has(e.code) || e.altKey) e.preventDefault();
    input.keyDown(e.code);
    stukniecia.wcisniety(e.code);
    if (e.repeat) return;
    const id = akcjaZbocza(e.code);
    if (id) akcja(id);
  });
  window.addEventListener('keyup', (e) => {
    if (KODY_BEZ_DOMYSLNEJ.has(e.code)) e.preventDefault();
    input.keyUp(e.code);
    const id = stukniecia.puszczony(e.code);
    if (id) akcja(id);
  });
  // Po przekroczeniu progu kliknięcia PPM krawędź ekranu nie kończy obrotu.
  // Bez zgody na Pointer Lock pozostaje przeciąganie ze zwykłym przechwyceniem wskaźnika.
  let ppmX = 0, ppmY = 0, czekaNaRuch = false;
  function zakonczObrot() {
    czekaNaRuch = S.mysz.prawy = false; kam.czyn?.koniecObrotu(kam);
    if (document.pointerLockElement === kanwa) document.exitPointerLock();
  }
  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement !== kanwa) { S.mysz.prawy = false; kam.czyn?.koniecObrotu(kam); } // również Esc
    else if (!S.mysz.prawy || kam.tryb !== 'wolna') zakonczObrot(); // zgoda po puszczeniu PPM
  });
  const anulujMysz = () => { zakonczObrot(); S.mysz.lewy = S.mysz.srodek = false; };
  const utrataFokusu = () => { input.clear(); stukniecia.przerwij(); anulujMysz(); };
  window.addEventListener('blur', utrataFokusu);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') utrataFokusu(); });
  kanwa.addEventListener('contextmenu', (e) => e.preventDefault());
  kanwa.addEventListener('pointerdown', (e) => {
    kanwa.setPointerCapture(e.pointerId);
    stukniecia.przerwij();     // Alt + klik to nie stuknięcie Alt
    S.mysz.x = e.clientX; S.mysz.y = e.clientY; S.mysz.shift = e.shiftKey;
    if (modulyWskaznik('down', e, ctx)) return;
    if (e.button === 0) { S.mysz.lewy = true; S.mysz.ost = performance.now(); strzelEkran(S.bron, e.clientX, e.clientY); }
    if (e.button === 2) {
      S.mysz.prawy = true;
      ppmX = e.clientX; ppmY = e.clientY;
      czekaNaRuch = (kam.czyn || kam.tryb === 'wolna') && e.pointerType === 'mouse' && !e.shiftKey;
    }
    if (e.button === 1) { S.mysz.srodek = true; e.preventDefault(); }
  });
  kanwa.addEventListener('pointermove', (e) => {
    const wzgledny = document.pointerLockElement === kanwa;
    const dx = wzgledny ? e.movementX : e.clientX - S.mysz.x, dy = wzgledny ? e.movementY : e.clientY - S.mysz.y;
    S.mysz.x = e.clientX; S.mysz.y = e.clientY;
    if (modulyWskaznik('move', e, ctx)) return;
    if (kam.tryb !== 'wolna') {
      // Prawy przycisk przeciągnięty: rozglądanie do puszczenia, a w dowodzeniu obrót, który zostaje (`kadr/czynnosci.js`).
      if (!kam.czyn?.wl || !S.mysz.prawy || e.shiftKey || (e.clientX - ppmX) ** 2 + (e.clientY - ppmY) ** 2 <= NAMIAR_CIAL.klikPx ** 2) return;
      kam.czyn.zacznijObrot(kam);
    }
    if (S.mysz.srodek || (S.mysz.prawy && e.shiftKey)) przesun(kam, dx, dy);
    else if (S.mysz.prawy) {
      obroc(kam, dx, dy);
      if (czekaNaRuch && (e.clientX - ppmX) ** 2 + (e.clientY - ppmY) ** 2 > NAMIAR_CIAL.klikPx ** 2) {
        czekaNaRuch = false;
        kanwa.requestPointerLock?.()?.catch(() => {});
      }
    }
  });
  const pusc = (e) => { modulyWskaznik('up', e, ctx); if (e.button === 0) S.mysz.lewy = false; if (e.button === 2) zakonczObrot(); if (e.button === 1) S.mysz.srodek = false; };
  kanwa.addEventListener('pointerup', pusc);
  // Przy dwóch wciśniętych przyciskach pointerup przychodzi dopiero po puszczeniu ostatniego.
  kanwa.addEventListener('mouseup', (e) => { if (e.button === 2 && S.mysz.prawy) pusc(e); });
  kanwa.addEventListener('pointercancel', anulujMysz);
  kanwa.addEventListener('wheel', (e) => { e.preventDefault(); kolko(kam, e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY); }, { passive: false });
  window.addEventListener('resize', () => { W = innerWidth; H = innerHeight; ctx.okno.W = W; ctx.okno.H = H; Core3D.resize(W, H); ustawOkno(kam, W, H); });

  // ---------------------------------------------------------------------------------------------- klatka
  const hud = utworzHud(document);
  Object.assign(ctx, { input, hud });
  const T = { teraz: 0, dtK: 0, dtGry: 0, wej, alpha: 0, cam: null };     // argument haków klatki (jeden obiekt)
  let dodatkiHud = '', dodatkiT = -1e9;
  let bledyK = 0;
  function klatka(teraz) {
    const tK = performance.now();
    const dtK = S.ostatnia ? Math.min(0.1, Math.max(0, (teraz - S.ostatnia) / 1000)) : 0;
    S.ostatnia = teraz;
    input.update(teraz);
    wejscieLotuZAkcji(input, wej);
    const dtGry = S.pauza ? 0 : dtK;
    T.teraz = teraz; T.dtK = dtK; T.dtGry = dtGry; T.alpha = 0; T.cam = null;
    modulyHak('przedKrokiem', ctx, T);
    const tF = performance.now();
    const alpha = F.klatka(dtGry, wej);
    const tO = performance.now();
    const czasObrazu = fiz.czas - (dtGry > 0 ? (1 - alpha) * DT : 0);
    // Rama gracza w chwili obrazu wyznacza pozycję kamery.
    okr3d.klatka(alpha, czasObrazu, true);
    const tS = performance.now();
    const og = okr3d.obrazGracza(), b0 = fiz.gracz ? fiz.gracz.model.bodies[0] : null;
    const pos = og ? og.rama.pos : _f;
    _f[0] = b0 ? b0.vel.x : 0; _f[1] = b0 ? b0.vel.y : 0;
    // JEDNA kamera perspektywy (stan zablokowana / wolna — `kamera.js`); near / far z odległości do celu i kul ciał
    const vKam = ctx.lot21?.predkosc;
    if (vKam && fiz.atmosfera) { vKam[0] = fiz.atmosfera.vx; vKam[1] = fiz.atmosfera.vy; }
    const cam = krokKamery(kam, { dt: dtK, dtGry, cofnij: (1 - alpha) * DT, u, poza: pos, R: og?.rama.R, v: vKam && fiz.atmosfera ? vKam : _f, kule });
    T.alpha = alpha; T.cam = cam;
    modulyHak('poKamerze', ctx, T);
    okr3d.ustawLod(cam);
    ustawKamereGlobalna(stan, cam, teraz);
    // gracz dla modułów świata (niebo, pas, ring) — układ gry
    fizykaNaGre(u, pos[0], pos[1], _g);
    const sh = stan.ship, yaw = og ? yawZMacierzy(og.rama.R) : 0;
    sh.pos.x = sh.x = _g[0]; sh.pos.y = sh.y = _g[1];
    sh.vel.x = sh.vx = _f[0]; sh.vel.y = sh.vy = -_f[1]; sh.angle = -yaw;
    stan.playerPose.x = _g[0]; stan.playerPose.y = _g[1]; stan.playerPose.angle = -yaw;
    stan.playerPose.rama = og ? og.rama : null;       // wysokość i przechył: reflektory okrętu (`addShipLights`)
    // wlot w kulę ciała z atmosferą (lądowanie — w budowie; bez blokady)
    S.wlot = wlotWCialo(kule, _g[0], _g[1], pos[2]);
    // Po wyznaczeniu kadru światło belek, odbicia i mapa cieni używają tego samego kierunku w tej samej klatce.
    okr3d.kierunekSlonca.fromArray(swiatloKadru(uklad.SUN, cam, _swiatlo)).normalize();
    okr3d.obrocOtoczenie();
    Core3D.syncCamera(cam);
    klatkaSwiata(sw, cam, dtGry, dtK, teraz);
    modulyHak('przedRenderem', ctx, T);
    const tR = performance.now();
    // ekran na całym oknie (mapa układu, uzbrojenie) rysuje własną scenę zamiast świata; gra pod nim biegnie dalej
    if (ctx.scenaEkranu) Core3D.renderZone(ctx.scenaEkranu.scena, ctx.scenaEkranu.kamera, true); else Core3D.render();
    const tP = performance.now();
    modulyHak('poRenderze', ctx, T);
    ctx.pamiec?.klatka();
    if (teraz - dodatkiT >= 200) { dodatkiT = teraz; dodatkiHud = modulyLinieHud(ctx); }
    // seria lekkiej broni przy trzymanym LPM
    if (S.mysz.lewy && S.bron === 'lekka' && !S.pauza && teraz - S.mysz.ost >= 1000 / BRONIE.lekka.kadencja) { S.mysz.ost = teraz; strzelEkran('lekka', S.mysz.x, S.mysz.y); }
    S.klatki++; S.fpsK++;
    if (teraz - S.fpsT >= 500) { S.fps = S.fpsK * 1000 / Math.max(1, teraz - S.fpsT); S.fpsK = 0; S.fpsT = teraz; }
    if (og && b0) hud.aktualizuj(teraz, odczytHud(og.rama, b0.vel, zStartu, fiz.atmosfera), S.fps, { bron: S.bron, kamera: kam.cam.stan, kukly: S.trybKukiel, pauza: S.pauza, wlot: S.wlot, dodatki: dodatkiHud });
    // CPU klatki z HUD-em (części dla nakładki wydajności — P)
    S.msCpu = performance.now() - tK; S.msCpuSr = S.msCpuSr * 0.95 + S.msCpu * 0.05;
    { const c = S.czesci; c[0] = tF - tK; c[1] = tO - tF; c[2] = tS - tO; c[3] = tR - tS; c[4] = tP - tR; c[5] = tK + S.msCpu - tP; }
    const cz = S.czekajacy;
    for (let i = cz.length - 1; i >= 0; i--) { if (--cz[i].n > 0) continue; const ok = cz[i].ok; cz.splice(i, 1); ok(true); }
  }
  function petla(t) {
    try { klatka(t); bledyK = 0; } catch (e) { zglos(`Klatka: ${e?.stack || e}`); if (++bledyK > 20) return; }
    requestAnimationFrame(petla);
  }
  const czekajKlatek = (n = 1) => new Promise((ok) => S.czekajacy.push({ n: Math.max(1, n | 0), ok }));

  // ---------------------------------------------------------------------------------------------- rozgrzewka i start
  kurtyna('moduły gry…');
  await modulyStart(ctx);
  const pamiec = ctx.pamiec = utworzPamiec(ctx);
  kurtyna('kompilacja shaderów…');
  const tR = performance.now();
  klatka(performance.now());     // pierwsza klatka zgłasza to, co widać (planety, ring, pas, okręty)
  // Każdy materiał musi trafić do kompilacji przed odsłonięciem.
  // Osłona na czas oczekiwania na GPU nie obejmuje niewysłanych zadań.
  await Core3D.warmup.flush?.({ timeoutMs: 30000, pelnaKolejka: true });
  S.czasy.flushMs = Math.round(performance.now() - tR);
  pamiec.poWczytaniu();      // geometrie na kartę, kopie ze strony
  requestAnimationFrame(petla);
  await czekajKlatek(KLATKI_POD_KURTYNA);
  S.odsloniete = true;
  S.czasy.ladowanieMs = Math.round(performance.now() - t0);
  $('kurtyna').classList.add('gotowe');

  // ---------------------------------------------------------------------------------------------- hak narzędzi
  Object.assign(hak, {
    stats() {
      const st = fiz.stat, rozgrzewka = Core3D.warmup?.stats;
      return {
        bledy: S.bledy.slice(), uwagi: S.uwagi.slice(), pipelineSync: S.pipelineSync, pipelineSyncNazwy: S.pipelineSyncNazwy.slice(), czasy: { ...S.czasy },
        klatka: { fps: Math.round(S.fps), cpuMs: +S.msCpuSr.toFixed(3), numer: S.klatki, gpuMs: +(Number(Core3D.gpuFrameMs) || 0).toFixed(3),
          rysunki: Core3D.lastFrameRenderInfo?.total?.drawCalls ?? Core3D.renderer?.info?.render?.drawCalls ?? null },
        fizyka: { watek: 'worker', czas: +fiz.czas.toFixed(3), szkielet: fiz.szkielet,
          okretySzkielet: fiz.okrety.map((o) => ({ model: o.d.klucz, szkielet: o.d.szkielet || 'pelny', wezly: o.sz.n, belki: o.sz.a.length })), krokMs: +(st.fizMs || 0).toFixed(3), krokMaxMs: +(st.fizMax || 0).toFixed(3),
          stykMs: +(st.stykMs || 0).toFixed(3), zdalna: { ...F.zdalna.licz, initMs: F.zdalna.msInit ?? null }, ostatniStrzal: F.ostatniStrzal,
          ostatniTaran: F.ostatniTaran ? { tryb: F.ostatniTaran.tryb } : null,
          gracz: fiz.gracz ? opisOkretu(fiz.gracz) : null, kukly: fiz.kukly.map(opisOkretu) },
        gracz: og2(), wlot: S.wlot,
        kamera: { tryb: kam.tryb, stan: kam.cam.stan, zoom: +kam.zoom.toFixed(4), az: +kam.az.toFixed(4), kat: +kam.kat.toFixed(4), ofs: kam.ofs.map((v) => +v.toFixed(3)),
          odleglosc: +kam.cam.odleglosc.toFixed(1), near: +kam.cam.near.toFixed(2), far: Math.round(kam.cam.far),
          pozycja: [kam.cam.position.x, kam.cam.position.y, kam.cam.position.z], cel: kam.cam.cel.slice(), cam: { x: kam.cam.x, y: kam.cam.y } },
        poczatek: { X: u.X, Y: u.Y }, warmup: rozgrzewka ? { flush: rozgrzewka.flush } : null,
        okretyObraz: okr3d.obrazy.map((ob) => ({ nazwa: ob.nazwa, lod: ob.partie.lod, naprawa: ob.partie.naprawa, belki: ob.okret ? ob.brylyDla(ob.okret).geo.instanceCount : 0 }))
      };
    },
    runFrames: async (n = 1) => { await czekajKlatek(n); await F.zdalna.cisza(); return S.klatki; },
    taran: (v = 300, strona = 'prawa') => F.taranuj(v, strona),
    /** Strzał z góry w okręt `klucz` (domyślnie pierwsza kukła): punkt nad środkiem ciała + przesunięcie (dx, dy) fizyki. */
    strzal(bron = 'ciezka', { cel = null, dx = 0, dy = 0, kierunek = [0, 0, -1] } = {}) {
      const ok = cel ? fiz.okrety.find((o) => o.d.klucz === cel) : fiz.kukly[0];
      if (!ok) return null;
      const p = ok.model.bodies[0].pos, k = kierunek, l = Math.hypot(k[0], k[1], k[2]) || 1, d = [k[0] / l, k[1] / l, k[2] / l];
      return F.strzel(bron, [p.x + dx - d[0] * 3000, p.y + dy - d[1] * 3000, p.z - d[2] * 3000], d);
    },
    strzalEkran: (bron, px, py) => strzelEkran(bron, px, py),
    /** Kamera narzędzi: kto ustawia ją sam, dostaje dawną kamerę 40° bez kamer czynności. Tryb 'zablokowana' (alias 'gra') | 'wolna' — jak Alt w ringu (powrót
     *  płynny; odRazu — koniec powrotu od razu), zoom, az / kat / przes (tryb wolny). Tryb 'czynnosci' przywraca kamery gry: za rufą, z boku i z góry. */
    kamera(o = {}) {
      if (kam.czyn && (o.tryb || Number.isFinite(o.zoom) || Number.isFinite(o.az) || Number.isFinite(o.kat) || o.przes)) {
        kam.czyn.wl = o.tryb === 'czynnosci'; if (kam.czyn.wl) o = { ...o, tryb: 'zablokowana' }; else kam.katPoza = null;
      }
      if (o.tryb) {
        przelaczTryb(kam, o.tryb);
        if (kam.tryb === 'zablokowana' && kam.powrotT >= 0 && o.odRazu !== false && o.plynnie !== true) kam.powrotT = 1e9;
      }
      if (Number.isFinite(o.zoom)) { kam.zoomCel = o.zoom; if (o.odRazu !== false) kam.zoom = o.zoom; }
      if (Number.isFinite(o.az)) { kam.azCel = o.az; if (o.odRazu !== false) kam.az = o.az; }
      if (Number.isFinite(o.kat)) { kam.katCel = o.kat; if (o.odRazu !== false) kam.kat = o.kat; }
      if (Array.isArray(o.przes)) for (let q = 0; q < 3; q++) { kam.przesCel[q] = o.przes[q] || 0; if (o.odRazu !== false) kam.przes[q] = kam.przesCel[q]; }
      return { tryb: kam.tryb, zoom: kam.zoomCel, az: kam.azCel, kat: kam.katCel };
    },
    ustaw(o = {}) {
      if (o.klawisze) { input.clearKeys(); for (const k of o.klawisze) input.keyDown(k); }
      if (o.pauza !== undefined) S.pauza = !!o.pauza;
      if (o.bron) S.bron = o.bron;
      if (o.kukly) { S.trybKukiel = o.kukly; F.ustawKukly(o.kukly); }
      return true;
    },
    reset: () => F.reset(),
    /** Gracz w miejscu względem środka ciała `id` (scena: dx wschód, dy północ; z — wysokość), kurs yaw; bez prędkości. */
    ustawGracza(id = 'earth', dx = 0, dy = 0, z = 0, yaw = Math.PI / 2) {
      const k = kule.find((c) => c.id === id) || { x: u.X, y: -u.Y };
      return F.ustawGracza(k.x + dx - u.X, -k.y + dy - u.Y, z, yaw);
    },
    /** Kule świata (gra: x, y; R, atmosfera). */
    kule: () => kule.map((k) => ({ ...k })),
    /** Gracz widoczny w obrazie (płyty, belki, dysze) — pomiar widoczności narzędzi. */
    pokazGracza(wl = true) { okr3d.pokazGracza = !!wl; return okr3d.pokazGracza; },
    /** Prostokąt rzutu kuli gracza na ekran (px CSS) kamerą ostatniej klatki — czysty rzut `rzutNaEkran`. */
    rzutGracza() {
      const og = okr3d.obrazGracza(); if (!og) return null;
      const p = og.rama.pos, e = rzutNaEkran(kam.cam, u.X + p[0], u.Y + p[1], p[2]);
      const rp = Math.max(4, fiz.gracz.d.promien * (kam.cam.viewH / 2) / (Math.max(1e-6, e.glebia) * Math.tan(kam.cam.fov * Math.PI / 360)));
      return { cx: e.x, cy: e.y, r: rp, glebia: e.glebia, przed: e.przed, x0: e.x - rp, y0: e.y - rp, x1: e.x + rp, y1: e.y + rp };
    },
    /** Kamera tej klatki (`t.cam`) — kopia pól kontraktu dla narzędzi. */
    kameraKlatki: () => JSON.parse(JSON.stringify(kam.cam)),
    /** Pozycje i skale siatek ciał niebieskich (planet3d.assets.js — `window._entities`). */
    pozycjeCial() {
      return (window._entities || []).filter((e) => e.group).map((e, i) => {
        const g = e.group, m = e.mesh;
        return { id: String(e.data?.id || e.name || e.constructor?.name || i), x: g.position.x, y: g.position.y, z: g.position.z, s: g.scale.x * (m ? m.scale.x : 1), widoczna: g.visible };
      });
    },
    /** Piksel CSS punktu fizyki w kadrze kamery pochylonej (narzędzia). */
    wnetrze: { Core3D, kam, fiz, F, okr3d, sw, u, stan }
  });
  function og2() {
    const og = okr3d.obrazGracza(), b0 = fiz.gracz?.model.bodies[0];
    return og && b0 ? { ...odczytHud(og.rama, b0.vel, zStartu), pozycja: og.rama.pos.map((v) => +v.toFixed(1)) } : null;
  }
  modulyHakiNarzedzi(hak, ctx);
  if (!hak.error) hak.ready = true;
}

main().catch((e) => { kurtyna('Błąd startu — szczegóły u góry strony.'); zglos(`Start: ${e?.stack || e}`); });
