// Próba „Ziemia w prawdziwej skali”: ta sama zajechana Ziemia co w grze, na silniku Planety 21 (R = 6371 km,
// wysokości ETOPO 2022), z ciągłym lotem z orbity do gruntu i gryzem w trzech rozmiarach do porównania.
// Rysuje pełny Core3D gry (passy, HDR, wspólny post), więc obraz jest taki jak po wpięciu do gry.
import * as THREE from 'three/webgpu';
import { Core3D } from '../../src/3d/core3d.js';
import '../../src/3d/planet3d.assets.js';
import { SimClock } from '../../src/game/simClock.js';
import { FrameLimiter } from '../../src/render/frameLimiter.js';
import { gfxFrameLimitFps, gfxFrameLimitFromQuery, loadGfxSettings } from '../../src/game/graphicsQuality.js';
import { zbudujUklad, ZIARNO_STARTU } from '../../src/gra/mapaUkladu.js';
import { utworzKamere, ustawOkno } from '../../src/gra/kamera.js';
import { utworzStanRenderu, podepnijGlobale, ustawKamereGlobalna } from '../../src/gra/swiat.js';
import { osieGlobu, ORBITA } from '../../src/game/planeta21/uklad.js';
import { clamp, probka } from '../../src/game/planeta21/pole.js';
import { lonSiatki, OPAD_MORZA } from '../../src/game/planeta21/ziemiaDane.js';
import { R_ZIEMI as R, ROZMIARY_GRYZU, wymiaryGryzu } from '../../src/game/planeta21/ziemiaGryz.js';
import { zbudujObrazZiemi } from './obrazZiemi.js';
import { dzisiejszaZiemia } from './dzisiejsza.js';
import { MIEJSCA } from './miejsca.js';

const el = s => document.querySelector(s), canvas = el('canvas');
const args = new URLSearchParams(location.search), D = Math.PI / 180;
const hak = window.__ziemia = { ready: false, bledy: [], sync: [], nr: 0 };
const komunikat = t => { const p = el('#start p'); if (p) p.textContent = t; };
const blad = e => { const t = String(e?.stack || e); if (hak.bledy.length < 20) hak.bledy.push(t); console.error(e); return t; };
addEventListener('error', e => blad(e.error ?? e.message));
addEventListener('unhandledrejection', e => blad(e.reason));
const MIN_WYS = 2, MAKS_WYS = 5 * R;

async function start() {
  komunikat('Uruchamianie silnika obrazu…');
  // Mnożnik orbit 16: przy zwykłym Wenus wchodziłaby w Ziemię tej wielkości.
  const mapa = zbudujUklad(ZIARNO_STARTU, { orbity: 16 });
  const ziemia = mapa.planets.find(p => p.id === 'earth');
  let rozmiar = Math.max(0, ROZMIARY_GRYZU.findIndex(r => r.id === (args.get('gryz') || 'sredni')));
  const k = ziemia.ladowanie = { id: 'earth', nazwa: 'Ziemia', zrodlo: args.get('zrodlo') || 'mapa', mapy: args.get('zrodlo') === 'generator' ? 'earthReguly' : 'earthLot', x: ziemia.x, y: ziemia.y, R, atm: ORBITA,
    gryz: ROZMIARY_GRYZU[rozmiar].b, zBliska: args.get('zBliska') || 'orbita' };
  const stan = utworzStanRenderu(mapa), kam = utworzKamere(innerWidth, innerHeight);
  const c = stan.camera = kam.cam;
  c.fov = 50;
  c.position.x = c.x = ziemia.x; c.position.y = -ziemia.y; c.y = ziemia.y; c.position.z = 3 * R;
  c.zoom = c.pxNaJednostke = 0.0001;
  podepnijGlobale(stan);
  canvas.width = innerWidth; canvas.height = innerHeight;
  window.Core3D = Core3D;
  Core3D.init(canvas);
  Core3D.jedenSwiat = true;
  const limiter = new FrameLimiter({ fps: gfxFrameLimitFps(gfxFrameLimitFromQuery(location.search) ?? loadGfxSettings(localStorage).frameLimit) });
  function okno() {
    ustawOkno(kam, innerWidth, innerHeight);
    Core3D.resize(innerWidth, innerHeight);
    c.viewW = innerWidth; c.viewH = innerHeight; c.aspect = innerWidth / innerHeight;
    limiter.forceNext();
  }
  okno();
  addEventListener('resize', okno);
  if (!await Core3D.ready) throw new Error('Ta przeglądarka nie udostępnia WebGPU. ' + (Core3D.gpuError || ''));
  Core3D.planeShadowCatcher = false;
  const pu = Core3D.renderer.backend.pipelineUtils, buduj = pu.createRenderPipeline;
  pu.createRenderPipeline = function (ro, obietnice) {
    if (!obietnice && hak.ready) hak.sync.push(ro.material?.name || ro.object?.name || '?');
    return buduj.call(this, ro, obietnice);
  };
  Core3D.renderer.backend.device.addEventListener('uncapturederror', e => blad(e.error.message));
  window.WORLD_UNITS_PER_AU = window.AU_IN_WORLD_UNITS = mapa.auInWorldUnits;
  window.initPlanets3D(mapa.planets, mapa.SUN);
  const obraz = await zbudujObrazZiemi(Core3D, k, { postep: komunikat });

  if (args.has('zrzut')) obraz.stan.budzetRuin = 25;

  // ── Kamera: punkt pod okiem, wysokość nad terenem, kurs i odchylenie od pionu ──
  const s = {}, m = new Float64Array(9), mat = new THREE.Matrix4(), q = new THREE.Quaternion();
  const oko = new THREE.Vector3(), cel = new THREE.Vector3(), gora = new THREE.Vector3(), przod = new THREE.Vector3();
  let lon = 0, lat = 0, wys = 1e6, target = 1e6, kurs = 0, odch = 0, godzina = 10, lonDnia = 0, latDnia = 0;
  let chmury = args.get('chmury') === '0' ? 0 : 1, korek = true, styl = 'terraNova', tryb = 'silnik', miejsce = 0, czas = 0, ostatni = 0, panel = -1e9;
  let dzis = null, wczytywanie = false;
  const dSlonca = Math.hypot(mapa.SUN.x - ziemia.x, mapa.SUN.y - ziemia.y);
  const orbita = () => {
    const t = Math.tan(c.fov * D / 2) * Math.min(1, innerWidth / innerHeight) * 0.86;
    return R * (Math.sqrt(1 + 1 / (t * t)) - 1);
  };
  // Słońce leży w płaszczyźnie gry. Godzina słoneczna miejsca: 12 = najwyżej nad nim.
  function slonce() {
    osieGlobu(lonDnia, latDnia, m);
    const a = Math.atan2(m[7], m[6]) + (12 - godzina) * 15 * D;
    mapa.SUN.x = ziemia.x + dSlonca * Math.cos(a);
    mapa.SUN.y = ziemia.y - dSlonca * Math.sin(a);
    const h = Math.floor(godzina), min = Math.round((godzina - h) * 60);
    el('#pora').textContent = 'Godzina ' + h + ':' + String(min).padStart(2, '0');
  }
  function lec(i, poprzednie = false) {
    miejsce = i;
    const p = MIEJSCA[i], d = p.kadr ? { ...p, ...p.kadr(k.gryz) } : p;
    lon = lonSiatki(d.lon); lat = d.lat * D; kurs = d.kurs * D; odch = d.odchylenie;
    wys = target = d.wys || orbita();
    if (!poprzednie) { godzina = d.godzina; lonDnia = lon; latDnia = lat; }
    slonce();
    for (const b of el('nav').children) b.setAttribute('aria-pressed', String(Number(b.dataset.i) === i));
    panel = -1e9; limiter.forceNext();
  }
  function kamera() {
    probka(obraz.pole, lon, lat, s, Math.max(1, wys));
    const baza = s.gladka;
    osieGlobu(lon, lat, m);
    const r = R + baza + wys, st = Math.sin(odch * D), ct = Math.cos(odch * D), sk = Math.sin(kurs), ck = Math.cos(kurs);
    oko.set(m[6], m[7], m[8]).multiplyScalar(r);
    const px = m[0] * sk + m[3] * ck, py = m[1] * sk + m[4] * ck, pz = m[2] * sk + m[5] * ck;
    przod.set(px * st - m[6] * ct, py * st - m[7] * ct, pz * st - m[8] * ct);
    gora.set(px * ct + m[6] * st, py * ct + m[7] * st, pz * ct + m[8] * st);
    oko.x += k.x; oko.y -= k.y;
    // Obrót liczony od zera, żeby miliony metrów nie zjadły ułamków kąta.
    mat.lookAt(cel.set(0, 0, 0), przod, gora);
    q.setFromRotationMatrix(mat);
    const blisko = obraz.stan.wGryzie || wys < 0 ? Math.max(20, obraz.gryz.stan.odleglosc) : Math.max(1, wys);
    c.quaternion.x = q.x; c.quaternion.y = q.y; c.quaternion.z = q.z; c.quaternion.w = q.w;
    c.position.x = oko.x; c.position.y = oko.y; c.position.z = oko.z;
    for (let i = 0; i < 3; i++) {
      c.prawo[i] = mat.elements[i]; c.gora[i] = mat.elements[i + 4]; c.przod[i] = -mat.elements[i + 8];
      c.cel[i] = [oko.x, oko.y, oko.z][i] + c.przod[i] * blisko;
    }
    c.x = c.cel[0]; c.y = -c.cel[1];
    c.odleglosc = blisko;
    c.zoom = c.pxNaJednostke = innerHeight / (2 * blisko * Math.tan(c.fov * D / 2));
    c.near = clamp(blisko * 0.08, 0.2, 400000);
    c.far = Math.max(4e6, r * 2.2);
    stan.ship.x = stan.ship.pos.x = stan.playerPose.x = c.x;
    stan.ship.y = stan.ship.pos.y = stan.playerPose.y = c.y;
  }

  // ── Przełączniki ──
  function ustawGryz(i) {
    rozmiar = (i + ROZMIARY_GRYZU.length) % ROZMIARY_GRYZU.length;
    obraz.ustawRozmiar(ROZMIARY_GRYZU[rozmiar].b);
    for (const b of el('#rozmiary').children) b.setAttribute('aria-pressed', String(Number(b.dataset.i) === rozmiar));
    // Kadry przy brzegu jadą za brzegiem, kadry z orbity stoją, żeby porównanie było z tej samej kamery.
    if (MIEJSCA[miejsce].kadr && wys < 400000) lec(miejsce, true);
    panel = -1e9; limiter.forceNext();
  }
  async function ustawTryb(nowy) {
    tryb = nowy === 'dzis' ? 'dzis' : 'silnik';
    const b = el('#tryb');
    b.textContent = tryb === 'dzis' ? 'Obraz: dzisiejsza Ziemia' : 'Obraz: silnik';
    b.setAttribute('aria-pressed', String(tryb === 'dzis'));
    if (tryb === 'dzis' && !dzis && !wczytywanie) {
      wczytywanie = true;
      dzis = await dzisiejszaZiemia(Core3D, k, obraz.globus.cialo, obraz.elektrownia.quaternion);
      wczytywanie = false;
    }
    obraz.atmosferaGry(tryb === 'dzis');
    panel = -1e9; limiter.forceNext();
  }
  const guzik = (rodzic, tekst, tytul, i, fn) => {
    const b = document.createElement('button');
    b.textContent = tekst; b.title = tytul; b.dataset.i = i;
    b.onclick = () => { fn(); b.blur(); };
    el(rodzic).append(b);
  };
  MIEJSCA.forEach((p, i) => guzik('nav', p.nazwa, '', i, () => lec(i)));
  ROZMIARY_GRYZU.forEach((r, i) => {
    const w = wymiaryGryzu(r.b), f = x => Math.round(x).toLocaleString('pl-PL');
    guzik('#rozmiary', 'Gryz ' + r.nazwa.toLowerCase(), `Otwór ${f(w.otwor)} km, głębokość ${f(w.glebokosc)} km, pionowa ściana ${f(w.sciana)} km (klawisze 1–3)`, i, () => ustawGryz(i));
  });
  for (const b of document.querySelectorAll('[data-wys]')) b.onclick = () => {
    target = Number(b.dataset.wys) || orbita();
    if (wys < 0) wys = 10;
    b.blur();
  };
  const przelacznik = (id, zmien) => { el(id).onclick = e => { e.currentTarget.setAttribute('aria-pressed', String(zmien())); e.currentTarget.blur(); limiter.forceNext(); }; };
  przelacznik('#chmury', () => !!(chmury = chmury ? 0 : 1));
  przelacznik('#korek', () => (korek = !korek));
  function ustawStyl(id) {
    styl = id; obraz.ustawStyl(id);
    el('#styl').textContent = id === 'korek' ? 'Styl: czarny KOREK' : 'Styl: Terra Nova';
    limiter.forceNext();
  }
  el('#styl').onclick = e => { ustawStyl(styl === 'korek' ? 'terraNova' : 'korek'); e.currentTarget.blur(); };
  el('#tryb').onclick = e => { ustawTryb(tryb === 'dzis' ? 'silnik' : 'dzis').catch(blad); e.currentTarget.blur(); };
  const pora = o => { godzina = (godzina + o + 24) % 24; slonce(); panel = -1e9; };
  el('#pora').onclick = e => { pora(1.5); e.currentTarget.blur(); };

  // ── Sterowanie ──
  const klawisze = new Set();
  function przesun(wPrawo, wPrzod) {
    const e = wPrawo * Math.cos(kurs) + wPrzod * Math.sin(kurs), n = -wPrawo * Math.sin(kurs) + wPrzod * Math.cos(kurs);
    lat = clamp(lat + n / R, -Math.PI / 2 + 1e-6, Math.PI / 2 - 1e-6);
    lon += e / (R * Math.max(0.02, Math.cos(lat)));
  }
  const skok = () => wys < 0 ? Math.max(20, obraz.gryz.stan.odleglosc) : wys;
  let chwyt = null;
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('pointerdown', e => { chwyt = { x: e.clientX, y: e.clientY, obrot: e.button === 2 || e.shiftKey }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (!chwyt) return;
    const dx = e.clientX - chwyt.x, dy = e.clientY - chwyt.y;
    chwyt.x = e.clientX; chwyt.y = e.clientY;
    if (chwyt.obrot) { kurs += dx * 0.004; odch = clamp(odch - dy * 0.2, 0, 150); return; }
    const naPx = 2 * Math.min(skok(), 1.6 * R) * Math.tan(c.fov * D / 2) / innerHeight;
    przesun(-dx * naPx, dy * naPx);
  });
  for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, () => { chwyt = null; });
  // Kółko nad gryzem schodzi przez otwór aż pod dno. Poniżej krawędzi krok liczy się od najbliższej ściany.
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    if (wys < 0 || (obraz.gryz.stan.wewnatrz && wys < 60000 && e.deltaY < 0)) {
      wys = target = clamp(wys + e.deltaY * 0.001 * Math.max(4000, skok()), -k.gryz * R * 0.93, 70000);
    } else target = clamp(target * Math.exp(e.deltaY * 0.0012), MIN_WYS, MAKS_WYS);
  }, { passive: false });
  addEventListener('keydown', e => {
    klawisze.add(e.code);
    if (e.repeat) return;
    if (e.code === 'KeyM') el('#tryb').click();
    if (e.code === 'KeyC') el('#chmury').click();
    if (e.code === 'KeyK') el('#korek').click();
    if (e.code === 'KeyT') el('#styl').click();
    if (e.code === 'KeyL') pora(e.shiftKey ? -1.5 : 1.5);
    if (e.code === 'KeyH') document.body.classList.toggle('bez-panelu');
    if (/^Digit[1-3]$/.test(e.code)) ustawGryz(Number(e.code[5]) - 1);
  });
  addEventListener('keyup', e => klawisze.delete(e.code));
  addEventListener('blur', () => klawisze.clear());
  function krok(dt) {
    if (wys !== target) {
      wys = wys <= 0 || target <= 0 ? target : Math.exp(Math.log(wys) + Math.log(target / wys) * (1 - Math.exp(-dt * 7)));
      if (Math.abs(target / wys - 1) < 0.002) wys = target;
    }
    const v = Math.min(skok(), 1.6 * R) * 1.1 * dt, os = (a, b) => Number(klawisze.has(a)) - Number(klawisze.has(b));
    const bok = os('KeyD', 'KeyA'), wprost = os('KeyW', 'KeyS'), obr = os('KeyE', 'KeyQ');
    if (bok || wprost) przesun(bok * v, wprost * v);
    if (obr) kurs += obr * dt * 0.9;
  }

  const fmt = new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 1 });
  function hud() {
    const w = Math.abs(wys);
    el('#wys').textContent = (wys < 0 ? '−' : '') + fmt.format(w >= 1000 ? w / 1000 : w) + (w >= 1000 ? ' km' : ' m');
    const wsch = Math.atan2(Math.sin(lon - Math.PI), Math.cos(lon - Math.PI)) / D;
    el('#geo').textContent = Math.abs(lat / D).toFixed(2) + '°' + (lat >= 0 ? 'N' : 'S') + '  ·  ' + Math.abs(wsch).toFixed(2) + '°' + (wsch >= 0 ? 'E' : 'W');
    const dawniej = Math.round(s.h - OPAD_MORZA), wOtworze = obraz.gryz.stan.wewnatrz;
    el('#teren').textContent = wOtworze ? 'Gryz' : s.teren <= 0 ? 'Szczątkowe morze'
      : (s.snieg > 0.5 ? 'Lód' : s.sol > 0.45 ? 'Solnisko' : dawniej < 0 ? 'Dawne dno oceanu' : 'Dawny ląd')
        + ' · ' + fmt.format(Math.round(s.h)) + ' m n.p.m. (dawniej ' + fmt.format(dawniej) + ' m)';
    const g = wymiaryGryzu(k.gryz), u = el('#uwaga');
    u.hidden = false;
    u.textContent = tryb === 'dzis' ? (wczytywanie ? 'Wczytywanie dzisiejszej Ziemi…' : 'Dzisiejszy gryz: otwór 5 861 km, głębokość 2 931 km.')
      : `Gryz: otwór ${fmt.format(Math.round(g.otwor))} km, głębokość ${fmt.format(Math.round(g.glebokosc))} km.`;
  }

  let poprzednia = 0, stalyCzas = args.has('czas') ? Number(args.get('czas')) : null;
  function klatka(now) {
    const dt = Math.min(0.09, Math.max(0, (now - ostatni) / 1000));
    ostatni = now; czas += dt;
    krok(dt);
    kamera();
    ustawKamereGlobalna(stan, c, now);
    Core3D.syncCamera(c);
    SimClock.beginRender(1, 1 / 60, false);
    window.updatePlanets3D(0, c);
    const teraz = stalyCzas ?? czas;
    obraz.ustaw(mapa.SUN, teraz, chmury, dt);
    obraz.elektrownia.visible = korek;
    const stara = tryb === 'dzis' && !!dzis;
    if (dzis) { dzis.grupa.visible = stara; dzis.korek.krok(dt); }
    const cialo = obraz.globus.cialo;
    cialo.mesh.visible = !stara;
    if (cialo.clouds) cialo.clouds.visible = !stara && !!chmury;
    if (stara) { obraz.grupa.visible = false; cialo.group.visible = true; }
    obraz.dziura.visible = !stara;
    Core3D.render();
    hak.nr++;
    if (now - panel > 120 && !document.body.classList.contains('bez-panelu')) { hud(); panel = now; }
    for (let i = czekajacy.length - 1; i >= 0; i--) if (--czekajacy[i].n <= 0) czekajacy.splice(i, 1)[0].ok();
    poprzednia = now;
  }
  const czekajacy = [], frames = n => new Promise(ok => czekajacy.push({ n, ok }));
  // Headless bez VSync zapełniłby kolejkę GPU, więc w zrzutach najwyżej osiem klatek w locie.
  const kolejka = args.has('zrzut') ? Core3D.renderer.backend.device.queue : null, konce = [];
  const nastepna = () => requestAnimationFrame(petla);
  function petla(now) {
    if (limiter.tick(now)) {
      try { klatka(now); } catch (e) { blad(e); hak.error = String(e?.stack || e); throw e; }
      if (kolejka) {
        konce.push(kolejka.onSubmittedWorkDone());
        if (konce.length >= 8) { konce.shift().then(nastepna); return; }
      }
    }
    nastepna();
  }
  lec(Math.max(0, MIEJSCA.findIndex(p => p.id === args.get('miejsce'))));
  ustawGryz(rozmiar);
  komunikat('Rozgrzewanie materiałów…');
  klatka(performance.now());
  await Core3D.warmup.flush({ timeoutMs: 90000 });
  el('main').hidden = false;
  requestAnimationFrame(petla);
  await frames(12);
  hak.sync.length = 0;
  el('#start').remove();
  Object.assign(hak, { ready: true, R, miejsca: MIEJSCA, obraz, frames,
    view(o = {}) {
      if (o.miejsce !== undefined) lec(typeof o.miejsce === 'number' ? o.miejsce : MIEJSCA.findIndex(p => p.id === o.miejsce));
      if (o.lon !== undefined) lon = lonSiatki(o.lon);
      if (o.lat !== undefined) lat = o.lat * D;
      if (o.wys !== undefined) wys = target = o.wys;
      if (o.kurs !== undefined) kurs = o.kurs * D;
      if (o.odchylenie !== undefined) odch = o.odchylenie;
      if (o.lon !== undefined || o.lat !== undefined) { lonDnia = lon; latDnia = lat; }
      if (o.godzina !== undefined) godzina = o.godzina;
      slonce();
    },
    gryz: id => ustawGryz(typeof id === 'number' ? id : ROZMIARY_GRYZU.findIndex(r => r.id === id)),
    tryb: ustawTryb,
    zgodnosc: async punkty => (await import('./zgodnosc.js')).zgodnosc(Core3D, obraz, obraz.gruntSiatka, hak.view, frames, punkty),
    ustaw(o) { if ('chmury' in o) chmury = o.chmury ? 1 : 0; if ('korek' in o) korek = !!o.korek; if (o.styl) ustawStyl(o.styl); if ('czas' in o) stalyCzas = o.czas; },
    stats: () => ({ miejsce: MIEJSCA[miejsce].id, lon: lon / D - 180, lat: lat / D, wys, kurs: kurs / D, odch, godzina, gryz: k.gryz, h: s.h,
      susza: s.susza, piasek: s.piasek, sol: s.sol, snieg: s.snieg, gryzStan: { ...obraz.gryz.stan }, gpuMs: Core3D.gpuFrameMs || 0,
      gpuObliczen: Core3D.gpuComputeMs || 0, sync: [...hak.sync], tryb, stara: !!dzis, ruiny: { ...obraz.ruiny.stan }, maszyny: { ...obraz.ziemia.maszyny?.stan } }) });
}
start().catch(e => { hak.error = blad(e); komunikat(e.message); });
