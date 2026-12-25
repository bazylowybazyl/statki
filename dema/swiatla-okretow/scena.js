// ============================================================
// PODGLĄD ŚWIATEŁ OKRĘTÓW (życzenie użytkownika 2026-12-24: „nowe swiatla AAA dopasowanie do nowej gry 3d”): Core3D, okręty,
// wieże i kamera nowej gry, Ziemia z prawdziwym cieniem, kawałek ringu i dym. Bez workera fizyki, pasa, ringu Terra Novy i interfejsu,
// więc wstaje w kilkanaście sekund i pozwala stroić światła bez całej gry.
//
// Panel: wybór sceny i nowe / stare / bez świateł. Kliknięcie wybranej sceny drugi raz pokazuje jej następne ujęcie. Alt i mysz jak
// w grze (PPM obrót, ŚPM przesuw, kółko), `;` zapala reflektor za kursorem.
//
// KLATKI: 60 na sekundę (`takt.js`), także w narzędziu. `__swiatla.limit = 0` zdejmuje limit tylko na czas pomiaru karty.
//
// CZAS: jeden zegar strony (`S.zegarMs` → `window.__frameNowMs`, z niego `Core3D.frameNowMs()`), od zera w każdej scenie. Harness bierze
// zegar w ręce (`przewin`), więc ten sam zrzut wychodzi zawsze w tej samej chwili błysku i rozpalania.
// Hak narzędzi: window.__swiatla = { ready, error, limit, sceny, stats(), scena(o), przewin(doS), ujecie(nr), tryb(t), klatki(n), zywo(), wnetrze }.
// ============================================================
import { Core3D } from '../../src/3d/core3d.js';
import '../../src/3d/planet3d.assets.js';
import { ustawTrybCieniCial3D } from '../../src/3d/sunShadowMask.js';
import { mapyPlanet } from '../../src/3d/mapyPlanet.js';
import { STAN_CIENIA, luminancjaCpu, ustawDaneCial, widocznoscSloncaCpu } from '../../src/3d/slonce/cienCial.js';
import { SwiatOkretow3D } from '../../src/3d/okretySzkielet/obrazOkretow.js';
import { WiezeObraz } from '../../src/3d/okretySzkielet/wieze3D.js';
import { przesuniecieSwiatla } from '../../src/data/kierunekSwiatlaSlonca.js';
import { DT } from '../../src/okrety-szkielet/stale.js';
import { celKursora } from '../../src/okrety-szkielet/walka/celowanie.js';
import { SimClock } from '../../src/game/simClock.js';
import { zbudujUklad, ZIARNO_STARTU } from '../../src/gra/mapaUkladu.js';
import { utworzUklad, fizykaNaGre, scenaNaFizyke, yawZMacierzy } from '../../src/gra/uklad.js';
import { utworzKamere, ustawOkno, krokKamery, przelaczTryb, kolko, obroc, przesun, promienEkranu } from '../../src/gra/kamera.js';
import { utworzStanRenderu, podepnijGlobale, ustawKamereGlobalna } from '../../src/gra/swiat.js';
import { kuleSwiata } from '../../src/gra/cialaNiebieskie.js';
import { daneCialZKul } from '../../src/gra/swiatlo/modul.js';
import { wczytajLod } from '../../src/gra/lod.js';
import { liczWidocznosc } from '../hologram-okretu/okret.js';
import { CHWILA_ZRZUTU, DOBA_ZIEMI, FLOTA, OPRAWY_RINGU, SCENY, SCIANY_RINGU, kameraUjecia, poczatekMiejsca, pozySceny } from './sceny.js';
import { Flota, ustawPoze, wczytajModele } from './okrety.js';
import { SKRZYNIE, Dymy, KawalekRingu, rozgrzewkaOtoczenia } from './otoczenie.js';
import { Swiatla, TRYBY } from './swiatla.js';
import { LIMIT_KLATEK, petlaKlatek } from './takt.js';

const $ = (id) => document.getElementById(id);
const hak = window.__swiatla = { ready: false, error: null, limit: LIMIT_KLATEK };
const S = {
  bledy: [], uwagi: [], pipelineSync: 0, pipelineSyncNazwy: [], odsloniete: false, klatki: 0, ost: 0, czekajacy: [], msCpu: 0,
  scena: 'SAM', ujecie: 0, czas: 0, zegarMs: 0, reczny: false, krok: 0, zdarzenie: 0, szukacz: false, czasy: {}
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
  const ce = console.error.bind(console);
  console.error = (...a) => { if (S.bledy.length < 60) S.bledy.push(a.map((x) => (x && x.stack) || String(x)).join(' ').slice(0, 600)); ce(...a); };
}
const kurtyna = (t) => { $('kurtyna').textContent = t; };

/** Potoki tworzone SYNCHRONICZNIE po odsłonięciu (ma być 0, zasada żelazna 5; wzór `src/gra/start.js`). */
function licznikPotokow(renderer) {
  const pu = renderer?.backend?.pipelineUtils;
  if (typeof pu?.createRenderPipeline !== 'function') return;
  const orig = pu.createRenderPipeline;
  pu.createRenderPipeline = function (ro, promises) {
    if (!promises && S.odsloniete) {
      S.pipelineSync++;
      if (S.pipelineSyncNazwy.length < 16) S.pipelineSyncNazwy.push(`${S.scena}: ${ro?.material?.name || ro?.material?.type} @ ${ro?.object?.name || ro?.object?.type}`);
    }
    return orig.call(this, ro, promises);
  };
}

/**
 * Ziemia bez tego, co zasłania ocenę świateł: elektrownia w wielkim gryzie i jej szyna dookoła kuli wchodziły w kadr na wysokości scen,
 * a oświetlony Księżyc stał za okrętami. Zwraca kulę Ziemi (doba od `DOBA_ZIEMI` w każdej scenie). Woła się przed `warmup.flush`.
 */
function pustaOkolica() {
  const E = window._entities, ziemia = E.find((e) => e.name === 'earth'), k = E.findIndex((e) => e.lensBody && e.parentData?.id === 'earth');
  ziemia._ensurePlant = () => null;
  if (k >= 0) {
    const [ksiezyc] = E.splice(k, 1), nr = mapyPlanet.ciala.findIndex((c) => c.id === String(ksiezyc.tune?.id || 'moon'));
    ksiezyc.dispose();
    if (nr >= 0) for (const m of mapyPlanet.ciala.splice(nr, 1)[0].mapy) { m.usunieta = true; m.tekstura.dispose(); }
  }
  return ziemia;
}

async function main() {
  const t0 = performance.now(), kanwa = $('gl');
  let W = innerWidth, H = innerHeight;
  // sama Ziemia i Słońce mapy gry (skala ×1): kula 37,8 km, więc okręt stoi w prawdziwym cieniu planety
  const mapa = zbudujUklad(ZIARNO_STARTU), uklad = { ...mapa, planets: mapa.planets.filter((p) => p.id === 'earth') };
  const kule = kuleSwiata(uklad), Z = kule.find((k) => k.id === 'earth'), ziemia = { x: Z.x, y: -Z.y }, slonce = { x: uklad.SUN.x, y: -uklad.SUN.y };
  const u = utworzUklad(...poczatekMiejsca('cien', ziemia, slonce));
  const stan = utworzStanRenderu(uklad), kam = utworzKamere(W, H);
  stan.camera = krokKamery(kam, { dt: 0, u, poza: [0, 0, 0], v: [0, 0] });
  podepnijGlobale(stan);
  window.__frameNowMs = 0;
  const modeleP = wczytajModele();
  kanwa.width = W; kanwa.height = H;
  Core3D.init(kanwa);
  Core3D.jedenSwiat = true;
  ustawTrybCieniCial3D(true);
  Core3D.resize(W, H);
  window.Core3D = Core3D;
  kurtyna('karta graficzna…');
  if (!(await Core3D.ready)) { kurtyna(`Podgląd wymaga przeglądarki z WebGPU (${Core3D.gpuError || 'brak adaptera'}).`); hak.error = 'webgpu'; return; }
  Core3D.planeShadowCatcher = false;
  licznikPotokow(Core3D.renderer);
  Core3D.renderer.backend.device?.addEventListener?.('uncapturederror', (e) => zglos(`WebGPU: ${e.error?.message || e.error}`));
  S.czasy.kartaMs = Math.round(performance.now() - t0);

  kurtyna('Ziemia…');
  window.WORLD_UNITS_PER_AU = window.AU_IN_WORLD_UNITS = uklad.auInWorldUnits;
  window.initPlanets3D(uklad.planets, uklad.SUN);
  const kulaZiemi = pustaOkolica();
  ustawDaneCial(daneCialZKul(kule, uklad.planets));

  kurtyna('okręty…');
  const flota = new Flota(await modeleP), fiz = flota.fiz;
  S.czasy.flotaMs = Math.round(performance.now() - t0);
  const okr3d = new SwiatOkretow3D({ liczWidocznosc, nowyWyglad: true });
  okr3d.ustawPoczatek(u.X, u.Y, 0);
  okr3d.podepnijScene(fiz);
  okr3d.zglosRozgrzewke();
  await wczytajLod(Object.keys(flota.modele), (k, l, ab) => okr3d.zasoby.dodajLod(fiz.dane(k), l, ab), S.uwagi, [0.5, 1, 2]);
  const wieze = new WiezeObraz(okr3d.grupa, okr3d.envMap, 1, okr3d.envMapNowy, flota.modele['iron-skull'], okr3d.obrotOtoczenia);
  await wieze.przygotuj();
  wieze.zglosRozgrzewke();
  const ring = new KawalekRingu(okr3d), dymy = new Dymy(okr3d.grupa);
  rozgrzewkaOtoczenia(Core3D, ring, dymy);
  kurtyna('światła…');
  const swiatla = new Swiatla();
  await swiatla.start(okr3d, Object.values(flota.modele), zglos);
  S.czasy.scenaMs = Math.round(performance.now() - t0);

  // ------------------------------------------------------------------------------------------ scena
  const obraz = (id) => okr3d.obrazOkretu(flota.poId[id]);
  const osrodek = { tlo: 0, powietrze: null, kule: [], n: 0 };
  let celCam = [0, 0, 0], pozy = {};

  /** Ośrodek sceny w układzie SCENY (tak dostaje go moduł świateł). */
  function ustawOsrodek(O) {
    osrodek.tlo = O.tlo;
    osrodek.powietrze = O.powietrze ? { x: ziemia.x, y: ziemia.y, z: 0, ...O.powietrze } : null;
    osrodek.kule = O.kule.map(([x, y, z, r, gestosc]) => ({ x: u.X + x, y: u.Y + y, z, r, gestosc }));
    osrodek.n = osrodek.kule.length;
    dymy.ustaw(O.kule);
  }
  /** Pozy okrętów na chwilę sceny; okręt, który się nie rusza, dostaje pozę raz. */
  function rozstaw(pierwszy) {
    const sc = SCENY[S.scena];
    if (!pierwszy && !sc.ruch) return;
    pozy = pozySceny(sc, S.czas);
    for (const o of FLOTA) {
      const ok = flota.poId[o.id], ob = obraz(o.id), jest = o.id in sc.okrety;
      if (pierwszy) ob.partie.grupa.visible = jest;
      if (!pozy[o.id]) continue;
      ustawPoze(ok, pozy[o.id]);
      ob.zapisz(); ob.zapisz();
    }
  }
  function ustawKamere() {
    const K = kameraUjecia(SCENY[S.scena].ujecia[S.ujecie], pozy, H, kam.cam.fov);
    celCam = K.srodek;
    kam.zoomMax = 24; kam.zoomMaxWolna = 40;
    kam.zoom = kam.zoomCel = K.zoom;
    kam.tryb = K.wolna ? 'wolna' : 'zablokowana'; kam.powrotT = -1;
    kam.az = kam.azCel = K.az; kam.kat = kam.katCel = K.kat;
    for (let q = 0; q < 3; q++) { kam.przes[q] = kam.przesCel[q] = K.przes[q]; kam.ofs[q] = K.przes[q]; }
  }
  function ustawScene(id, ujecie = 0) {
    const sc = SCENY[id];
    if (!sc) return false;
    S.scena = id; S.ujecie = Math.max(0, Math.min(sc.ujecia.length - 1, ujecie));
    if (flota.uszkodzony) { flota.odNowa(); okr3d.podepnijWszystkie(); }
    flota.zdarzenie('pracuje');
    S.czas = 0; S.zegarMs = 0; S.zdarzenie = 0; S.szukacz = false;
    kulaZiemi.setSpin(DOBA_ZIEMI);
    const [X, Y] = poczatekMiejsca(sc.miejsce, ziemia, slonce);
    u.X = X; u.Y = Y;
    okr3d.ustawPoczatek(X, Y, 0);
    ring.pokaz(!!sc.ring);
    ustawOsrodek(sc.osrodek);
    rozstaw(true);
    swiatla.oprawy(sc.ring ? OPRAWY_RINGU.map((o) => ({ ...o, x: X + o.x, y: Y + o.y })) : []);
    swiatla.sciany(sc.ring ? SCIANY_RINGU.map((q) => [X + q[0], Y + q[1], ...q.slice(2)]) : []);
    swiatla.pudla(sc.ring ? SKRZYNIE.map(([x, y, z, a, b, c]) => [X + x, Y + y, z, a / 2, 0, 0, 0, b / 2, 0, 0, 0, c / 2]) : []);
    swiatla.wyczysc();
    ustawKamere();
    return true;
  }
  /** Rozruch, trafienia i gaszenie sceny GASNIE. Na stronie w kółko, w harnessie raz. */
  function zdarzenia() {
    const pr = SCENY[S.scena].przebieg;
    if (!pr) return;
    while (S.zdarzenie < pr.zdarzenia.length && pr.zdarzenia[S.zdarzenie].t <= S.czas + 1e-9) {
      const z = pr.zdarzenia[S.zdarzenie++], punkt = flota.zdarzenie(z.co);
      if (punkt) swiatla.trafienie(flota.poId.gracz.id, z.sila ?? 1, punkt);
    }
    if (!S.reczny && S.czas > pr.petla) ustawScene(S.scena, S.ujecie);
  }

  // ------------------------------------------------------------------------------------------ mysz i klawisze
  const mysz = { x: W / 2, y: H / 2, prawy: false, srodek: false };
  let altSam = false;
  window.addEventListener('keydown', (e) => {
    if (e.code === 'AltLeft' || e.code === 'AltRight') { e.preventDefault(); if (!e.repeat) altSam = true; return; }
    altSam = false;
    if (e.code === 'Semicolon' && !e.repeat) S.szukacz = !S.szukacz;
  });
  window.addEventListener('keyup', (e) => {
    if ((e.code !== 'AltLeft' && e.code !== 'AltRight') || !altSam) return;
    altSam = false; przelaczTryb(kam);
  });
  window.addEventListener('blur', () => { altSam = false; mysz.prawy = mysz.srodek = false; });
  kanwa.addEventListener('contextmenu', (e) => e.preventDefault());
  kanwa.addEventListener('pointerdown', (e) => { kanwa.setPointerCapture(e.pointerId); altSam = false; mysz.x = e.clientX; mysz.y = e.clientY; if (e.button === 2) mysz.prawy = true; if (e.button === 1) { mysz.srodek = true; e.preventDefault(); } });
  kanwa.addEventListener('pointermove', (e) => {
    const dx = e.clientX - mysz.x, dy = e.clientY - mysz.y;
    mysz.x = e.clientX; mysz.y = e.clientY;
    if (kam.tryb !== 'wolna') return;
    if (mysz.srodek || (mysz.prawy && e.shiftKey)) przesun(kam, dx, dy); else if (mysz.prawy) obroc(kam, dx, dy);
  });
  kanwa.addEventListener('pointerup', (e) => { if (e.button === 2) mysz.prawy = false; if (e.button === 1) mysz.srodek = false; });
  kanwa.addEventListener('wheel', (e) => { e.preventDefault(); kolko(kam, e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY); }, { passive: false });
  window.addEventListener('resize', () => { W = innerWidth; H = innerHeight; Core3D.resize(W, H); ustawOkno(kam, W, H); });
  const _r = { o: [0, 0, 0], d: [0, 0, 0] }, _o = [0, 0, 0], _szuk = [0, 0, 0], widoczne = [];
  /** Punkt reflektora za myszą w SCENIE: z ujęcia (zrzut) albo spod kursora (okręt, potem płaszczyzna na wysokości gracza). */
  function celSzukacza() {
    const z = SCENY[S.scena].ujecia[S.ujecie].szukacz;
    if (z) { _szuk[0] = u.X + z[0]; _szuk[1] = u.Y + z[1]; _szuk[2] = z[2]; return _szuk; }
    if (!S.szukacz) return null;
    promienEkranu(kam, mysz.x, mysz.y, _r);
    const o = scenaNaFizyke(u, _r.o[0], _r.o[1], _r.o[2], _o), d = _r.d;
    widoczne.length = 0;
    for (const f of FLOTA) if (obraz(f.id).partie.grupa.visible) widoczne.push(flota.poId[f.id]);
    const traf = celKursora(widoczne, o[0], o[1], o[2], d[0], d[1], d[2], fiz.gracz);
    const t = traf ? traf.t : Math.abs(d[2]) > 1e-4 && (pozy.gracz.z - o[2]) / d[2] > 0 ? (pozy.gracz.z - o[2]) / d[2] : 2e4;
    _szuk[0] = u.X + o[0] + d[0] * t; _szuk[1] = u.Y + o[1] + d[1] * t; _szuk[2] = o[2] + d[2] * t;
    return _szuk;
  }

  // ------------------------------------------------------------------------------------------ panel
  const klawisz = (rodzic, id, napis, opis, akcja) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = napis; b.title = opis; b.dataset.id = id;
    b.addEventListener('click', () => { S.reczny = false; akcja(); odswiezPanel(); b.blur(); });
    rodzic.appendChild(b);
  };
  for (const [id, sc] of Object.entries(SCENY)) klawisz($('sceny'), id, sc.nazwa, `${sc.opis}${sc.ujecia.length > 1 ? ' Kliknij jeszcze raz: następne ujęcie.' : ''}`,
    () => ustawScene(id, id === S.scena ? (S.ujecie + 1) % sc.ujecia.length : 0));
  for (const t of swiatla.dostepne()) klawisz($('tryby'), t, TRYBY[t], '', () => swiatla.ustawTryb(t));
  function odswiezPanel() {
    for (const b of $('sceny').children) b.classList.toggle('on', b.dataset.id === S.scena);
    for (const b of $('tryby').children) b.classList.toggle('on', b.dataset.id === swiatla.tryb);
  }

  // ------------------------------------------------------------------------------------------ klatka
  const _g = [0, 0], _sw = [0, 0, 0], _obrazOkretu = (ok) => okr3d.obrazOkretu(ok), _v = [1, 1, 1], _zero = [0, 0];
  const we = { gracz: null, rama: null, poczatek: [0, 0], dt: 0, szukacz: null, osrodek };
  function klatka(teraz) {
    const t1 = performance.now(), dtK = S.ost ? Math.min(0.1, Math.max(0, (teraz - S.ost) / 1000)) : 0;
    S.ost = teraz;
    const dt = S.reczny ? S.krok : dtK;
    S.krok = 0;
    S.czas += dt; S.zegarMs += dt * 1000;
    // płyty wraku i urwane z gracza lecą wolniej niż naprawdę, żeby zasłona nie rozleciała się w kilka sekund
    fiz.czas = flota.czasWraku + S.czas * (S.scena === 'GASNIE' ? 1 : 0.3);
    zdarzenia();
    flota.krokZasilania(dt);
    rozstaw(false);
    okr3d.klatka(1, fiz.czas);
    const og = okr3d.obrazGracza(), sc = SCENY[S.scena];
    // kamera gry patrzy na środek ujęcia; po Alt wraca do pozy zablokowanej nad tym samym miejscem
    const cam = krokKamery(kam, { dt: S.reczny ? 0 : dtK, u, poza: celCam, v: _zero, kule });
    okr3d.ustawLod(cam);
    wieze.klatka(fiz, _obrazOkretu, fiz.czas, 1, cam);
    ustawKamereGlobalna(stan, cam, S.zegarMs);
    const p = og.rama.pos, sh = stan.ship, yaw = yawZMacierzy(og.rama.R);
    fizykaNaGre(u, p[0], p[1], _g);
    sh.pos.x = sh.x = _g[0]; sh.pos.y = sh.y = _g[1]; sh.angle = -yaw;
    stan.playerPose.x = _g[0]; stan.playerPose.y = _g[1]; stan.playerPose.angle = -yaw;
    przesuniecieSwiatla(uklad.SUN.x - cam.x, -(uklad.SUN.y - cam.y), _sw);
    okr3d.kierunekSlonca.set(_sw[0], _sw[1], _sw[2]).normalize();
    Core3D.syncCamera(cam);
    SimClock.beginRender(1, DT, dt <= 0);
    window.updatePlanets3D(dt, cam);
    we.gracz = fiz.gracz; we.rama = og.rama; we.poczatek[0] = u.X; we.poczatek[1] = u.Y; we.dt = dt; we.szukacz = sc.okrety.gracz ? celSzukacza() : null;
    swiatla.klatka(we);
    Core3D.render();
    S.msCpu += (performance.now() - t1 - S.msCpu) * 0.05;
    S.klatki++;
    for (let i = S.czekajacy.length - 1; i >= 0; i--) { const c = S.czekajacy[i]; if (--c.n > 0) continue; S.czekajacy.splice(i, 1); c.ok(true); }
  }
  let bledyK = 0;
  /** Klatka w pętli strony; po dwudziestu błędach z rzędu pętla staje. */
  function rysuj(t) {
    try { klatka(t); bledyK = 0; } catch (e) { zglos(`Klatka: ${e?.stack || e}`); return ++bledyK <= 20; }
    return true;
  }
  const czekajKlatek = (n = 1) => new Promise((ok) => S.czekajacy.push({ n: Math.max(1, n | 0), ok }));

  // ------------------------------------------------------------------------------------------ start
  kurtyna('kompilacja shaderów…');
  for (const id of ['BITWA', 'RING', 'ATMOSFERA', 'SAM']) { ustawScene(id); klatka(performance.now()); }
  await Core3D.warmup.flush?.({ timeoutMs: 60000, pelnaKolejka: true });
  S.czasy.shaderyMs = Math.round(performance.now() - t0);
  petlaKlatek({ limit: () => hak.limit, rysuj, rAF: (f) => requestAnimationFrame(f), budzik: (f, ms) => setTimeout(f, ms), teraz: () => performance.now() });
  await czekajKlatek(6);
  // Każda scena raz pod kurtyną BEZ świateł: okręty, wieże i Ziemia dokańczają kompilację tutaj. Światła zapalają się dopiero po
  // odsłonięciu, więc potok, którego moduł świateł nie zgłosił do rozgrzewki, wychodzi w liczniku.
  const wybrany = swiatla.tryb;
  swiatla.ustawTryb('bez');
  for (const id of Object.keys(SCENY)) for (let i = 0; i < SCENY[id].ujecia.length; i++) { ustawScene(id, i); await czekajKlatek(2); }
  ustawScene('SAM');
  await czekajKlatek(3);
  S.odsloniete = true;
  swiatla.ustawTryb(wybrany);
  odswiezPanel();
  S.czasy.gotoweMs = Math.round(performance.now() - t0);
  $('kurtyna').style.display = 'none';

  /** Kadr gotowy do zrzutu: mapy Ziemi w szerokości tego kadru (najwyżej 15 s) i trzy klatki. */
  async function ustoj() {
    for (const t = performance.now(); mapyPlanet.wPracy > 0 && performance.now() - t < 15000;) await czekajKlatek(4);
    await czekajKlatek(3);
  }
  Object.assign(hak, {
    // `szukacz` — ujęcia, w których reflektor za myszą musi się obrócić, więc potrzebują przewinięcia sceny od zera
    sceny: Object.fromEntries(Object.entries(SCENY).map(([id, sc]) => [id, { ujecia: sc.ujecia.map((x) => x.id), szukacz: sc.ujecia.map((x) => !!x.szukacz), klatki: sc.przebieg?.klatki ?? null, seria: sc.seria ?? null }])),
    chwila: CHWILA_ZRZUTU,
    stats() {
      const V = pozy.gracz ? luminancjaCpu(widocznoscSloncaCpu(u.X + pozy.gracz.x, u.Y + pozy.gracz.y, pozy.gracz.z, STAN_CIENIA, _v)) : 1;
      return { bledy: S.bledy.slice(), uwagi: S.uwagi.slice(), pipelineSync: S.pipelineSync, pipelineSyncNazwy: S.pipelineSyncNazwy.slice(), czasy: { ...S.czasy }, scena: S.scena, ujecie: SCENY[S.scena].ujecia[S.ujecie].id,
        czas: +S.czas.toFixed(3), slonce: +V.toFixed(4), zasilanie: fiz.gracz.shipPower.state, okrety: okr3d.obrazy.filter((o) => o.partie.grupa.visible).length, wieze: wieze.stat.wieze,
        klatka: { numer: S.klatki, cpuMs: +S.msCpu.toFixed(3), gpuMs: +(Number(Core3D.gpuFrameMs) || 0).toFixed(4), gpuObliczeniaMs: +(Number(Core3D.gpuComputeMs) || 0).toFixed(4), probki: Core3D.gpuFrameSamples | 0, rysunki: Core3D.lastFrameRenderInfo?.total?.drawCalls ?? null },
        siatka: { swiatla: Core3D.fx.grid.count, wpisy: Core3D.fx.grid.itemsUsed }, swiatla: swiatla.stan() };
    },
    klatki: async (n = 1) => { await czekajKlatek(n); return S.klatki; },
    /** Scena w ręcznym zegarze: { id, ujecie (numer albo nazwa) }. Czas stoi w zerze do `przewin`. */
    async scena({ id, ujecie = 0 }) {
      const L = SCENY[id]?.ujecia;
      if (!L) throw new Error(`nie ma sceny ${id}`);
      S.reczny = true;
      ustawScene(id, typeof ujecie === 'string' ? Math.max(0, L.findIndex((x) => x.id === ujecie)) : ujecie);
      odswiezPanel();
      await czekajKlatek(2);
      return true;
    },
    /** Zegar sceny do chwili `doS`, potem stoi: kroki po 1/15 s, ostatnia półtorej sekundy po 1/30, każdy w osobnej klatce. Czeka na mapy Ziemi. */
    async przewin(doS = CHWILA_ZRZUTU) {
      S.reczny = true;
      while (S.czas < doS - 1e-6) { const z = doS - S.czas; S.krok = z > 1.5 ? 1 / 15 : Math.min(1 / 30, z); await czekajKlatek(1); }
      await ustoj();
      return S.czas;
    },
    /** To samo ujęcie w innej kamerze, bez cofania czasu. */
    async ujecie(nr) { S.ujecie = nr; ustawKamere(); await czekajKlatek(2); await ustoj(); return true; },
    async tryb(t) { swiatla.ustawTryb(t); odswiezPanel(); await czekajKlatek(3); return swiatla.tryb; },
    zywo() { S.reczny = false; return true; },
    wnetrze: { Core3D, flota, fiz, okr3d, wieze, swiatla, kam, u, S }
  });
  if (!hak.error) hak.ready = true;
}

main().catch((e) => { kurtyna('Błąd startu, szczegóły na dole strony.'); zglos(`Start: ${e?.stack || e}`); });
