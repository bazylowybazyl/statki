// Demo: HUTA TERRA NOVY — WYŁADUNEK RUDY z frachtowca M03 (pierwszy element nowej huty 3D, port H02).
//   /dema/huta-tn-ruda.html   (?widok=0…6, ?tempo=0.25|1|2, ?cien=1 — cień planety, ?worker=0, ?zrzut=1 — klatki z API)
// Symulacja: `dema/huta-tn/` (czysty JS w workerze, migawki 60 Hz), obraz: Core3D z kamerą perspektywy nowej gry.
import * as THREE from 'three/webgpu';
import { Fn, abs, cameraProjectionMatrix, dFdx, dFdy, dot, float, fract, max, mix, modelViewMatrix, positionGeometry, sin, smoothstep, step, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { Core3D } from '../src/3d/core3d.js';
import { SimClock } from '../src/game/simClock.js';
import { FrameLimiter } from '../src/render/frameLimiter.js';
import { zbudujUklad, ZIARNO_STARTU } from '../src/gra/mapaUkladu.js';
import { utworzKamere, ustawOkno } from '../src/gra/kamera.js';
import { utworzStanRenderu, podepnijGlobale, ustawKamereGlobalna } from '../src/gra/swiat.js';
import { oreOf } from './ring-dzielnice/huta/ruda/rudy.js';
import { KONTENER, NABRZEZE, PARA, POZIOM, PRZESLA, xKontenera } from './huta-tn/uklad.js';
import { FAZA_NAZWY, KROK, LADUNEK, LICZ, STAN } from './huta-tn/nabrzeze.js';
import { POZA } from './huta-tn/wywrotnica.js';
import { utworzGospodarza, widoki } from './huta-tn/nabrzeze.worker.js';
import { MASZYNY, SLONCE, mapaCienia, uSwiatlo, utworzSwiatlo } from './huta-tn/swiatlo.js';
import { materialH02, partia, wczytajBryly, wczytajStatek } from './huta-tn/bryly.js';
import { utworzObrazRudy, uZiarna } from './huta-tn/ziarna.js';
import { utworzPyl } from './huta-tn/pyl.js';

const $ = (s) => document.querySelector(s), args = new URLSearchParams(location.search), zrzut = args.has('zrzut');
const start = $('#start'), panel = $('#panel'), gl = $('#gl');
const hak = window.__hutaTn = { gotowe: false, bledy: [], sync: [], klatek: 0 };
function blad(e) {
  const o = String(e?.stack || e);
  if (hak.bledy.length < 20) hak.bledy.push(o);
  start.hidden = false; start.textContent = o;
}
addEventListener('error', (e) => blad(e.error ?? e.message));
addEventListener('unhandledrejection', (e) => blad(e.reason));

// nazwa, cel [m, nabrzeże], odległość, pochylenie od pionu, azymut
const WIDOKI = [
  ['Kamera gry', [18, -22, -18], 560, 40, 0],
  ['Wysyp', [40, -68, -17], 125, 57, -30],
  ['Burta statku', [-22, -34, -2], 118, 68, 24],
  ['Kopiec', [70, -80, -32], 120, 46, 28],
  ['Taśma', [236, -84, -30], 150, 55, -34],
  ['Piec', [330, -84, -12], 105, 64, -52],
  ['Całość', [0, 0, -30], 980, 46, -24]
];
const LAKIER = [[0.62, 0.55, 0.42], [0.075, 0.2, 0.235], [0.56, 0.29, 0.035], [0.52, 0.5, 0.45]];   // jasny, petrol, miód, kreda

async function scena() {
  const mapa = zbudujUklad(ZIARNO_STARTU, { orbity: 10 }), stan = utworzStanRenderu(mapa), kam = utworzKamere(innerWidth, innerHeight);
  const P0 = { x: mapa.SUN.x + 5_200_000, y: mapa.SUN.y - 3_900_000 }, c = stan.camera = kam.cam;
  c.position.x = c.x = P0.x; c.position.y = -P0.y; c.y = P0.y; c.position.z = 1000; c.zoom = c.pxNaJednostke = 1;
  podepnijGlobale(stan);
  gl.width = innerWidth; gl.height = innerHeight;
  Core3D.init(gl);
  Core3D.jedenSwiat = true;
  function rozmiar() {
    ustawOkno(kam, innerWidth, innerHeight); Core3D.resize(innerWidth, innerHeight);
    c.viewW = innerWidth; c.viewH = innerHeight; c.aspect = innerWidth / innerHeight;
  }
  rozmiar(); addEventListener('resize', rozmiar);
  if (!(await Core3D.ready)) throw new Error('Demo wymaga przeglądarki z WebGPU. ' + (Core3D.gpuError || ''));
  Core3D.planeShadowCatcher = false; Core3D.gpuTimerSampleEvery = 1;
  const pu = Core3D.renderer.backend.pipelineUtils, buduj = pu.createRenderPipeline;
  pu.createRenderPipeline = function (ro, obietnice) { if (!obietnice && hak.gotowe) hak.sync.push(ro.material?.name || ro.object.name); return buduj.call(this, ro, obietnice); };
  Core3D.renderer.backend.device.addEventListener('uncapturederror', (e) => blad(e.error.message));

  // ------------------------------------------------------------------------------------------- symulacja
  const nazwyRud = [args.get('p') || 'zelazo', args.get('l') || 'miedz'], rudy = nazwyRud.map(oreOf);
  const kolejka = [], czeka = new Map(); let wzor = null, gotoweSym = null, zwrot = null, wyslij = null, nrZad = 0;
  const pierwsza = new Promise((ok) => { gotoweSym = ok; });
  const odbierz = (m) => {
    if (m.typ === 'gotowe') wzor = m.wzor;
    else if (m.typ === 'migawka') { kolejka.push(widoki(m.buf)); if (gotoweSym) { gotoweSym(); gotoweSym = null; } }
    else if (m.typ === 'naprzodZrobione') { czeka.get(m.id)?.(m); czeka.delete(m.id); }
  };
  if (args.get('worker') === '0') { const g = utworzGospodarza((m) => odbierz(m)); wyslij = (m) => g.obsluz(m); zwrot = (b) => g.obsluz({ typ: 'zwrot', buf: b }); }
  else {
    const w = new Worker(new URL('./huta-tn/nabrzeze.worker.js', import.meta.url), { type: 'module' });
    w.onmessage = (e) => odbierz(e.data); w.onerror = (e) => blad(e.message || 'worker rudy');
    wyslij = (m, t) => w.postMessage(m, t || []); zwrot = (b) => wyslij({ typ: 'zwrot', buf: b }, [b]);
  }
  let tempo = Number(args.get('tempo')) || 1, pauza = false;
  wyslij({ typ: 'start', rudy: nazwyRud, seed: 7, od: args.get('od') || 'przylot', slonce: SLONCE, tempo, zywo: false });

  // ------------------------------------------------------------------------------------------- obraz
  start.textContent = 'Wczytuję nabrzeże i statek…';
  const [cz, statek] = await Promise.all([wczytajBryly('/assets/terra-nova/h02-ruda/h02-ruda.glb'), wczytajStatek('/assets/terra-nova/frachtowiec-m03/TN-M-M03_LOD0.glb'), pierwsza]);
  const mapy = {
    nabrzeze: mapaCienia([{ ...cz.Nabrzeze }, { ...cz.Nabrzeze, obrot: true }, { ...cz.Sworzen }], { bok: 940, srodek: [0, 0, -30] }),
    statek: mapaCienia([statek.cien], { bok: 620, srodek: [0, 0, 0] })
  };
  const swiatlo = utworzSwiatlo(mapy), mat = materialH02(swiatlo);
  statek.zbuduj(swiatlo);
  const gosp = new THREE.Group();
  gosp.name = 'Huta TN'; gosp.position.set(P0.x, -P0.y, 0);
  const cze = {
    nab: partia(cz.Nabrzeze, 2, mat, 'nabrzeże'), swo: partia(cz.Sworzen, 1, mat, 'sworzeń'), taca: partia(cz.Taca, 8, mat, 'tace'), suw: partia(cz.Suwak, 8, mat, 'suwaki'),
    r1: partia(cz.Ramie1, 8, mat, 'ramiona 1'), r2: partia(cz.Ramie2, 8, mat, 'ramiona 2'), kon: partia(cz.Kontener, 32, mat, 'kontenery')
  };
  const I = new THREE.Matrix4(), OB = [new THREE.Matrix4(), new THREE.Matrix4().makeRotationZ(Math.PI)], szary = [0.55, 0.55, 0.55];
  cze.nab.ustaw(0, OB[0], szary, szary); cze.nab.ustaw(1, OB[1], szary, szary); cze.swo.ustaw(0, I, szary, szary); cze.nab.wyslij(); cze.swo.wyslij();
  const ruda = utworzObrazRudy(swiatlo, wzor, rudy), pyl = utworzPyl(swiatlo, rudy);
  const siatki = [...Object.values(cze).map((q) => q.mesh), statek.mesh, plac(swiatlo), ...ruda.siatki, pyl.mesh];
  gosp.add(...siatki);
  Core3D.scene.add(gosp, gwiazdy(P0));

  // ------------------------------------------------------------------------------------------- stan między migawkami
  const S0 = new Float64Array(STAN.rozmiar), S1 = new Float64Array(STAN.rozmiar), S = new Float64Array(STAN.rozmiar);
  let ma = false, tau = 0, zdarz = 0;
  function przyjmij(v) {
    S0.set(ma ? S1 : v.stan); S1.set(v.stan);
    if (!ma) { tau = v.stan[STAN.czas]; ma = true; }
    for (let nr = 0; nr < 2; nr++) {
      ruda.przyjmij(nr, v.st[nr], v.ile[nr * 4], v.ile[nr * 4 + 1]);
      const b = STAN.st + nr * STAN.stRozmiar;
      ruda.partia(nr, S1.subarray(b + STAN.sol, b + STAN.sol + 16));
      pyl.zdarzenia(nr, v.st[nr].zd, v.ile[nr * 4 + 2]); zdarz += v.ile[nr * 4 + 2];
    }
    zwrot(v.buf);
  }
  const skok = (i) => Math.abs(S1[i] - S0[i]);
  function stanKlatki(a) {
    for (let i = 0; i < S.length; i++) S[i] = S0[i] + (S1[i] - S0[i]) * a;
    // przeskoki, których nie wolno mieszać: nowy statek, przejście klipu między fazami
    if (skok(STAN.statekX) > 30) S[STAN.statekX] = S1[STAN.statekX];
    if (skok(STAN.klatka) > 8) S[STAN.klatka] = S1[STAN.klatka];
  }
  const T = new THREE.Matrix4(), M = new THREE.Matrix4(), R = new THREE.Matrix4(), Q = new THREE.Matrix4(), CY = NABRZEZE.os - NABRZEZE.taca;
  function ustawBryly(dt) {
    const sx = S[STAN.statekX], jest = S1[STAN.faza] !== 0;
    uSwiatlo.statekX.value = sx; uSwiatlo.statekJest.value = jest ? 1 : 0; statek.mesh.visible = jest;
    if (jest) statek.ustaw(S[STAN.klatka]);
    const mk = ruda.macierze;
    for (let nr = 0; nr < 2; nr++) {
      const b = STAN.st + nr * STAN.stRozmiar;
      for (let m = 0; m < 4; m++) {
        const p = b + STAN.maszyny + m * 12, i = nr * 4 + m, win = S[p + POZA.winda], kat = S[p + POZA.kat], wys = S[p + POZA.wysuw], para = S1[p + POZA.para] > 0.5, poz = S1[p + POZA.poziom];
        M.copy(OB[nr]).multiply(T.makeTranslation(PRZESLA[m], -NABRZEZE.os, win - NABRZEZE.osPod));
        cze.suw.ustaw(i, M, szary, szary, i);
        M.multiply(R.makeRotationX(kat));
        cze.taca.ustaw(i, M, szary, szary, i);
        cze.r1.ustaw(i, Q.copy(M).multiply(T.makeTranslation(0, wys / 2, 0)), szary, szary, i);
        cze.r2.ustaw(i, Q.copy(M).multiply(T.makeTranslation(0, wys, 0)), szary, szary, i);
        MASZYNY[i * 2].set((nr ? 1 : 1) * PRZESLA[m], nr ? -1 : 1, win - NABRZEZE.osPod, kat); MASZYNY[i * 2 + 1].set(para && wys < 9 ? 1 : 0, 0, 0, 0);
        let sypie = 0;
        for (let q = 0; q < 2; q++) for (let pr = 0; pr < 2; pr++) {
          const k = m * 4 + q * 2 + pr, g = nr * 16 + k, lad = S1[b + STAN.ladunek + k];
          if (para && q === poz) Q.copy(M).multiply(T.makeTranslation(pr ? -PARA : PARA, CY + wys, NABRZEZE.osPod));
          else if (jest) Q.makeTranslation(sx, 0, 0).multiply(OB[nr]).multiply(T.makeTranslation(xKontenera(m, pr), -NABRZEZE.vGniazda, POZIOM[q]));
          else Q.makeScale(0, 0, 0);
          cze.kon.ustaw(g, Q, LAKIER[(k * 5 + nr * 3 + (S1[STAN.kurs] | 0)) % 4], rudy[nr].shades[1].map((x) => x * 1.25), para && q === poz ? i : -1);
          const e = Q.elements, pelny = lad === LADUNEK.pelny && e[15] && (jest || para);
          for (let w = 0; w < 3; w++) pelny ? mk[g * 3 + w].set(e[w], e[4 + w], e[8 + w], e[12 + w]) : mk[g * 3 + w].set(0, 0, 0, 0);
          if (lad === LADUNEK.sypie && kat > 0.9) sypie += 0.5;
        }
        if (sypie && dt > 0) pyl.wysyp(nr, PRZESLA[m], sypie, dt);
      }
    }
    for (const q of [cze.suw, cze.taca, cze.r1, cze.r2, cze.kon]) q.wyslij();
  }

  // ------------------------------------------------------------------------------------------- kamera
  const v = new THREE.Vector3(), cel = new THREE.Vector3(), up = new THREE.Vector3(), mt = new THREE.Matrix4(), qt = new THREE.Quaternion();
  const K = { cel: [0, 0, 0], d: 500, kat: 40, az: 0 };
  let widok = 0;
  function ustawWidok(i) {
    const w = WIDOKI[widok = ((i % WIDOKI.length) + WIDOKI.length) % WIDOKI.length];
    K.cel = [...w[1]]; K.d = w[2] * Math.max(1, 1.5 / (innerWidth / innerHeight)); K.kat = w[3]; K.az = w[4];
    for (const b of document.querySelectorAll('#widoki button[data-i]')) b.setAttribute('aria-pressed', String(Number(b.dataset.i) === widok));
  }
  function kamera() {
    const e = K.kat * Math.PI / 180, a = K.az * Math.PI / 180;
    cel.set(P0.x + K.cel[0], -P0.y + K.cel[1], K.cel[2]);
    v.set(Math.sin(e) * Math.sin(a), -Math.sin(e) * Math.cos(a), Math.cos(e)).multiplyScalar(K.d).add(cel);
    up.set(-Math.sin(a), Math.cos(a), 0.0001);
    mt.lookAt(v, cel, up); qt.setFromRotationMatrix(mt);
    c.quaternion.x = qt.x; c.quaternion.y = qt.y; c.quaternion.z = qt.z; c.quaternion.w = qt.w;
    c.position.x = v.x; c.position.y = v.y; c.position.z = v.z;
    for (let i = 0; i < 3; i++) { c.prawo[i] = mt.elements[i]; c.gora[i] = mt.elements[i + 4]; c.przod[i] = -mt.elements[i + 8]; }
    cel.toArray(c.cel); c.x = cel.x; c.y = -cel.y;
    const f = innerHeight / (2 * Math.tan(c.fov * Math.PI / 360));
    c.zoom = c.pxNaJednostke = f / K.d; c.odleglosc = K.d; c.near = Math.max(0.5, K.d * 0.02); c.far = 4e6;
    uZiarna.piksel.value = f * (Core3D.pxScale || 1);
    stan.ship.x = stan.ship.pos.x = stan.playerPose.x = c.x; stan.ship.y = stan.ship.pos.y = stan.playerPose.y = c.y;
  }
  gl.addEventListener('wheel', (e) => { K.d = Math.min(3200, Math.max(18, K.d * Math.exp(e.deltaY * 0.001))); }, { passive: true });
  gl.oncontextmenu = (e) => e.preventDefault();
  gl.onpointerdown = (e) => gl.setPointerCapture(e.pointerId);
  gl.onpointermove = (e) => {
    if (e.buttons === 2) { K.az -= e.movementX * 0.25; K.kat = Math.min(86, Math.max(2, K.kat - e.movementY * 0.25)); }
    if (e.buttons === 1) {
      const a = K.az * Math.PI / 180, x = -e.movementX / c.zoom, y = e.movementY / c.zoom / Math.max(0.35, Math.cos(K.kat * Math.PI / 180));
      K.cel[0] += x * Math.cos(a) - y * Math.sin(a); K.cel[1] += x * Math.sin(a) + y * Math.cos(a);
    }
  };

  // ------------------------------------------------------------------------------------------- panel
  const guzik = (nav, tekst, fn, d = {}) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = tekst; Object.assign(b.dataset, d); b.onclick = () => fn(b); $(nav).append(b); return b; };
  WIDOKI.forEach((w, i) => guzik('#widoki', w[0], () => ustawWidok(i), { i }));
  const tempa = [0.25, 1, 2].map((t) => guzik('#tempo', '×' + String(t).replace('.', ','), () => ustawTempo(t), { t }));
  const gPauza = guzik('#tempo', 'Zatrzymaj', () => przelaczPauze());
  const gCien = guzik('#tempo', 'Cień planety', () => ustawCien(uSwiatlo.dzien.value > 0.5));
  function ustawTempo(t) { tempo = t; wyslij({ typ: 'tempo', v: pauza ? 0 : tempo }); for (const b of tempa) b.setAttribute('aria-pressed', String(Number(b.dataset.t) === t)); }
  function przelaczPauze() { pauza = !pauza; wyslij({ typ: 'tempo', v: pauza ? 0 : tempo }); gPauza.textContent = pauza ? 'Wznów' : 'Zatrzymaj'; }
  function ustawCien(on) { uSwiatlo.dzien.value = on ? 0 : 1; gCien.setAttribute('aria-pressed', String(on)); }
  addEventListener('keydown', (e) => { if (e.code === 'KeyH') panel.hidden = !panel.hidden; else if (e.code === 'Space' && e.target.tagName !== 'BUTTON') { e.preventDefault(); przelaczPauze(); } });
  $('#r0').textContent = rudy[0].name.toLowerCase(); $('#r1').textContent = rudy[1].name.toLowerCase();
  const WIERSZE = [['Na statku', (q) => q.kontenery + q.sypie], ['W locie', (q) => q.lot], ['Kopiec', (q) => q.kopiec], ['Taśma', (q) => q.tasma], ['Do pieca', (q) => q.piec]];
  const pola = WIERSZE.map(([n]) => { const tr = document.createElement('tr'); tr.innerHTML = `<td>${n}</td><td></td><td></td>`; $('#licz').append(tr); return tr.children; });
  const tony = (n) => (n / 128).toLocaleString('pl', { maximumFractionDigits: 0 }) + ' t';
  const liczby = (nr) => Object.fromEntries(LICZ.map((k, i) => [k, S1[STAN.st + nr * STAN.stRozmiar + STAN.licz + i]]));
  function odswiezPanel() {
    $('#faza').textContent = FAZA_NAZWY[S1[STAN.faza]];
    for (let nr = 0; nr < 2; nr++) { const q = liczby(nr); WIERSZE.forEach(([, f], i) => { pola[i][nr + 1].textContent = tony(f(q)); }); }
  }

  // ------------------------------------------------------------------------------------------- klatka
  const limit = new FrameLimiter(), czekajace = []; let poprz = 0, recznie = false;
  function klatka(now) {
    const t0 = performance.now(), dt = Math.min(0.05, Math.max(0, (now - poprz) / 1000)); poprz = now;
    if (recznie) { while (kolejka.length) przyjmij(kolejka.shift()); stanKlatki(1); uZiarna.alfa.value = 1; }
    else {
      if (!pauza) tau += dt * tempo;
      const zapas = kolejka.length;
      if (zapas > 3) tau += (zapas - 3) * KROK;
      while (kolejka.length && tau > S1[STAN.czas]) przyjmij(kolejka.shift());
      if (tau > S1[STAN.czas]) tau = S1[STAN.czas];
      const a = Math.min(1, Math.max(0, 1 - (S1[STAN.czas] - tau) / KROK));
      stanKlatki(a); uZiarna.alfa.value = a;
    }
    const dtS = recznie ? 1 / 60 : pauza ? 0 : dt * tempo;
    uSwiatlo.czas.value += dtS;
    ustawBryly(dtS); hak.klebow = pyl.krok(dtS);
    kamera(); ustawKamereGlobalna(stan, c, now); Core3D.syncCamera(c); SimClock.beginRender(1, 1 / 60, false);
    Core3D.render();
    hak.cpu = performance.now() - t0; hak.klatek++;
    if (!panel.hidden && hak.klatek % 12 === 0) odswiezPanel();
    for (let i = czekajace.length - 1; i >= 0; i--) if (--czekajace[i].n <= 0) czekajace.splice(i, 1)[0].ok();
  }
  const klatki = (n) => new Promise((ok) => czekajace.push({ n, ok }));
  function petla(now) { if (limit.tick(now)) klatka(now); requestAnimationFrame(petla); }
  while (kolejka.length) przyjmij(kolejka.shift());
  ustawWidok(Number(args.get('widok')) || 0); ustawTempo(tempo); ustawCien(args.has('cien'));
  start.textContent = 'Rozgrzewka…';
  Core3D.warmup.add({ name: 'huta TN', objects: () => siatki, phase: 'loading', ortho: false });
  klatka(performance.now());
  await Core3D.warmup.flush({ timeoutMs: 20000 });
  requestAnimationFrame(petla);
  await klatki(20);
  Object.assign(hak, {
    gotowe: true, klatki, widok: ustawWidok, kadr: (o) => Object.assign(K, o), cien: ustawCien, K,
    /** Zrzuty: symulacja `s` sekund naprzód, obraz stoi na ostatniej migawce. */
    async naprzod(s) { recznie = true; wyslij({ typ: 'zywo', v: false }); const id = ++nrZad, o = new Promise((ok) => czeka.set(id, ok)); wyslij({ typ: 'naprzod', id, s }); const r = await o; await klatki(3); return { czas: r.czas, bilans: r.bilans, faza: FAZA_NAZWY[S1[STAN.faza]] }; },
    zywo(on) { recznie = !on; tau = S1[STAN.czas]; wyslij({ typ: 'zywo', v: on }); },
    stats: () => ({ cpu: hak.cpu, gpu: Core3D.gpuFrameMs, krokMs: S1[STAN.krokMs], faza: FAZA_NAZWY[S1[STAN.faza]], czas: S1[STAN.czas], klebow: hak.klebow, zdarz, ziaren: ruda.ruch.map((r) => r.m.geometry.instanceCount), rysunkow: Core3D.renderer.info.render.drawCalls, trojkatow: Core3D.renderer.info.render.triangles, bledy: hak.bledy, sync: hak.sync, licz: [liczby(0), liczby(1)] })
  });
  if (!zrzut) hak.zywo(true); else recznie = true;
  start.hidden = true; panel.hidden = zrzut;
}

/** Pokład portu H02 pod nabrzeżem: ciemne płyty z siecią świateł, gaśnie ku brzegom. */
function plac(swiatlo) {
  const m = new THREE.NodeMaterial(); m.name = 'Huta TN / pokład portu'; m.fog = false; m.lights = false; m.toneMapped = false;
  const vP = varyingProperty('vec3', 'vPlP');
  m.vertexNode = Fn(() => { const p = positionGeometry.mul(vec3(1500, 1000, 1)).add(vec3(0, 0, -81)); vP.assign(p); return cameraProjectionMatrix.mul(modelViewMatrix.mul(vec4(p, 1))); })();
  m.fragmentNode = Fn(() => {
    const p = vec3(vP), px = max(abs(dFdx(p.xy)).x.add(abs(dFdy(p.xy)).x), abs(dFdx(p.xy)).y.add(abs(dFdy(p.xy)).y)).toVar();
    const kr = (x, k) => abs(fract(x.div(k).add(0.5)).sub(0.5)).mul(k), odw = (x) => float(1).sub(x);
    const lin = (x, k, w) => odw(smoothstep(w, px.add(w), kr(x, k)));
    // płyty dwóch wielkości w układzie mijankowym, słaby kontrast; światła tylko na dwóch pasach podejścia i co 300 m w poprzek
    const rz = p.y.div(60).floor(), kx = p.x.add(rz.mul(47)).div(124).floor(), los = fract(sin(dot(vec2(kx, rz), vec2(12.99, 78.23))).mul(43758.5));
    const szew = max(lin(p.x.add(rz.mul(47)).sub(62), 124, 0.35), lin(p.y.sub(30), 60, 0.35)), drobne = max(lin(p.x, 15.5, 0.12), lin(p.y, 15, 0.12)).mul(odw(smoothstep(0.6, 2, px)));
    const baza = vec3(0.027, 0.031, 0.037).mul(los.mul(0.45).add(0.78)).mul(odw(szew.mul(0.5))).mul(odw(drobne.mul(0.22)));
    const n = vec3(0, 0, 1), sl = swiatlo.slonce(p, n);
    const osw = vec3(0.98, 0.93, 0.85).mul(sl.mul(swiatlo.L.z)).add(swiatlo.niebo(n));
    const punkt = (x, y) => odw(smoothstep(1.1, px.mul(0.8).add(1.6), max(x, y)));
    const pas = punkt(kr(p.x, 40).mul(0.4), abs(abs(p.y).sub(205))).mul(0.8), pas2 = punkt(kr(p.y, 40).mul(0.4), kr(p.x.sub(300), 600)).mul(0.55);
    const plama = float(1).div(abs(abs(p.y).sub(205)).div(9).pow(2).add(1)).mul(0.05);
    const barwa = baza.mul(osw).add(vec3(1, 0.55, 0.2).mul(pas.add(plama.mul(0.5)))).add(vec3(0.05, 0.6, 0.8).mul(pas2));
    const brzeg = odw(smoothstep(0.35, 1, max(abs(p.x).div(1500), abs(p.y).div(1000))));
    return vec4(mix(vec3(0.0015, 0.002, 0.003), barwa, brzeg), 1);
  })();
  const s = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); s.name = 'Huta TN / pokład portu'; s.frustumCulled = false;
  return s;
}
function gwiazdy(P0) {
  const n = 2600, p = new Float32Array(n * 3), k = new Float32Array(n * 3); let s = 5151;
  const los = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < n; i++) {
    const z = los() * 2 - 1, a = los() * 6.283, r = Math.sqrt(1 - z * z), b = Math.pow(los(), 7) * 1.3 + 0.05;
    p.set([r * Math.cos(a) * 9e5, r * Math.sin(a) * 9e5, z * 9e5], i * 3); k.set([b, b * 0.95, b * (0.9 + los() * 0.2)], i * 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(k, 3));
  const q = new THREE.Points(g, new THREE.PointsNodeMaterial({ vertexColors: true, depthWrite: false, sizeAttenuation: false }));
  q.position.set(P0.x, -P0.y, 0); q.frustumCulled = false; q.name = 'Huta TN / gwiazdy';
  return q;
}
void KONTENER;
scena().catch(blad);
