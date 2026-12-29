// dema/pojazdy-miasta/strona.js
//
// POJAZDY MIASTA — strona pokazu: próbna ulica ze skrzyżowaniami na wzgórzu i korytarzem powietrznym, plansza wszystkich
// modeli, dzień i noc, kamera budownicza i z bliska, klik wybiera pojazd. Własny WebGPURenderer (demo), światło jak na
// stronie budowy miasta na planecie, post jak w grze (bloom, ACES, sRGB). Haki narzędzi: `window.__pojazdy`.
import * as THREE from 'three/webgpu';
import '../../src/3d/three/zgodnosc.js';
import { dot, float, fog, fract, max, mix, nodeObject, normalWorldGeometry, normalize, pass, rangeFogFactor, screenCoordinate, smoothstep, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { BloomGry, hdrBezpieczny } from '../../src/3d/tsl/postGry.js';
import { acesGry, linearDoSrgb } from '../../src/3d/tsl/kolorGry.js';
import { BLOOM_DEFAULTS } from '../../src/3d/bloomConfig.js';
import { utworzMaterialGruntu, zbudujSiatkiGruntu } from '../../src/3d/miasto/gruntMiasta3D.js';
import { RODZAJE } from '../../src/game/cityPlan/grunt/przekroje.js';
import { utworzScene } from '../statki-3d/obraz/scena.js';
import { BARWY_SLUZB, DACHY, LAKIERY, R, REKORD, SW, dachDla, lakierZ } from './dane.js';
import { polaczZestawy, utworzPojazdy, wczytajModele } from './pojazdy3D.js';
import { modeleLudzi } from './ludzie.js';
import { LUDZIE_SKALI, stanowiskaRobotow, tlumNaChodniku } from './szkiceRobotow.js';
import { kwartaly, ulicaProbna } from './ulica.js';
import { petlaKorytarza, petlaLadowania, utworzRuch } from './ruch.js';
import { budynki, geoDrzewa, geoLadowiska, geoLatarni, geoSygnalu, utworzBudynki, utworzPowtarzane } from './otoczenie.js';

const $ = (i) => document.getElementById(i), P = new URLSearchParams(location.search), DEG = Math.PI / 180, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const S = { scena: 'ulica', pora: 'dzien', noc: 0, wybrany: -1, goni: false, stoj: false, czas: 0, klatki: 0, sync: 0, syncNazwy: [], odsloniete: false, bledy: [], ruch: 'miasto', cien: 'wzor', poziom: null };
const hak = window.__pojazdy = { ready: false, error: null, S };
const blad = (t) => { S.bledy.push(String(t)); $('bledy').style.display = 'block'; $('bledy').textContent += t + '\n'; };
window.addEventListener('error', (e) => blad(e.message)); window.addEventListener('unhandledrejection', (e) => blad(e.reason?.stack || e.reason));
if (P.get('czysto') === '1') document.body.classList.add('czysto');

const RUCHY = { miasto: ['Ulica', 3, 2, 210, 34], tysiac: ['1000', 7, 5, 950, 120], piec: ['5000', 15, 12, 4650, 420] };
const NOC = { ksiezyc: [0.55, 0.68, 1.0], ksiezycMoc: 0.5, wypelnienie: 0.014, otoczenie: 0.1 };
const NIEBO = { dzien: { zenit: [0.16, 0.29, 0.56], horyzont: [0.56, 0.68, 0.80], spod: [0.20, 0.22, 0.21] }, noc: { zenit: [0.0035, 0.0055, 0.0125], horyzont: [0.020, 0.024, 0.034], spod: [0.006, 0.007, 0.009] } };

async function start() {
  if (!navigator.gpu) throw new Error('Strona wymaga przeglądarki z WebGPU');
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }); if (!adapter) throw new Error('Brak karty z WebGPU');
  const kurt = (t) => { $('kurtyna-tekst').textContent = t; }, pomiar = P.get('gpuCzas') === '1';
  const renderer = new THREE.WebGPURenderer({ antialias: false, alpha: false, znacznikiCzasu: pomiar }), dpr = clamp(window.devicePixelRatio || 1, 0.5, 2);
  renderer.setPixelRatio(dpr); renderer.setSize(innerWidth, innerHeight); renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.highPrecision = true; $('root').appendChild(renderer.domElement); await renderer.init();
  renderer.backend.device.addEventListener('uncapturederror', (e) => blad(`WebGPU: ${e.error?.message || e.error}`));
  { const pu = renderer.backend.pipelineUtils, orig = pu.createRenderPipeline; pu.createRenderPipeline = function (ro, ob) { if (!ob && S.odsloniete) { S.sync++; if (S.syncNazwy.length < 40) S.syncNazwy.push(`${ro?.material?.name} @ ${ro?.object?.name}`); } return orig.call(this, ro, ob); }; }

  // światło strony budowy na planecie: ciepłe słońce z cieniem, chłodna czasza nieba
  const api = utworzScene({ mapaCienia: 4096, az: 218, el: 38, nastawy: { slonceBarwa: [1, 0.87, 0.71], slonceMoc: 3.18, wypelnienieBarwa: [0.66, 0.78, 1], wypelnienieMoc: 0.095, nieboZenit: [0.29, 0.395, 0.56], nieboSpod: [0.033, 0.038, 0.042] } });
  api.ustawDpr(dpr); api.zbudujOtoczenie(renderer); const scena = api.scena, slonce = api.slonce; const dzien = { barwa: slonce.color.clone(), moc: slonce.intensity, wyp: api.wypelnienie.intensity, oto: scena.environmentIntensity }; api.ustawSlonce(218, 38);
  const uZen = uniform(new THREE.Color()), uHor = uniform(new THREE.Color()), uSpo = uniform(new THREE.Color()), uSlo = uniform(new THREE.Color()), uKie = uniform(api.kierunek), uOd = uniform(500), uDo = uniform(2600);
  { const d = normalize(normalWorldGeometry), g = smoothstep(0.0, 0.55, d.z), s = max(dot(d, uKie), 0.0), s8 = s.pow(8), s64 = s.pow(180); const niebo = mix(uHor, uZen, g).add(uSlo.mul(s8.mul(0.07).add(s64.mul(0.6)).mul(smoothstep(-0.05, 0.1, d.z)))); scena.backgroundNode = vec4(mix(mix(uHor, uSpo, smoothstep(0.0, 0.25, d.z.negate())), niebo, smoothstep(-0.004, 0.004, d.z)), 1); scena.fogNode = fog(uHor, rangeFogFactor(uOd, uDo).mul(0.85)); }

  const kam = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.3, 5000); kam.up.set(0, 0, 1);
  kurt('Wczytuję modele…'); const auta = await wczytajModele(), AUT = auta.modele.length;
  // propozycje robotów (proste bryły) i ludzie do skali: tylko na czas wyboru
  const szkice = await wczytajModele(undefined, 'szkice-robotow').catch(() => null), ludzie = szkice ? modeleLudzi(await fetch('/assets/ludzie/postacie.bin').then((r) => r.arrayBuffer()), LUDZIE_SKALI) : [];
  const zestaw = szkice ? polaczZestawy(auta, szkice, ludzie) : auta; hak.zestaw = zestaw;
  const poj = utworzPojazdy({ modele: zestaw, pojemnosc: 5600, cien: 'wzor' }); scena.add(poj.grupa); hak.poj = poj;
  const grunt = utworzMaterialGruntu({ rodzaje: RODZAJE }), uNoc = grunt.U.uNoc;

  // ── scena ulicy (budowana od nowa przy zmianie natężenia ruchu) ──
  let U = null, ruch = null, tlo = null, syg = null;
  const GEO = { drzewo: geoDrzewa(), latarnia: geoLatarni(), sygnal: geoSygnalu(), pad: geoLadowiska() };
  function zbudujUlice(kl) {
    const [, nx, ny, ile, loty] = RUCHY[kl]; S.ruch = kl; odznacz(); ruch?.zwolnij(); ruch = null; poj.wyczysc(); PL.sloty.length = 0; tlum = [];
    if (tlo) { scena.remove(tlo); tlo.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); }
    U = ulicaProbna(nx, ny); const h = U.wysokosc, g = U.grunt; g.wysokosc = h; tlo = new THREE.Group(); tlo.name = 'tło'; scena.add(tlo);
    const sg = zbudujSiatkiGruntu(g, grunt.material); tlo.add(sg.grupa); const kw = kwartaly(nx, ny), srK = kw[Math.floor(kw.length / 2)]; srK.plac = { x: srK.x0 + 46, y: srK.y0 + 32 }; U.pad = srK.plac;
    const bud = budynki(kw, h); tlo.add(utworzBudynki(bud, uNoc));
    { // dachy na rastrze 2 m: cień latających kładzie się na domu, nad którym lecą
      const k = 2, x0 = -nx * 84 - 20, y0 = kw[0].y0 - 30, W = Math.ceil((nx * 168 + 40) / k), H = Math.ceil((kw[kw.length - 1].y1 - y0 + 30) / k), T = new Float32Array(W * H).fill(-1e3);
      for (let i = 0; i < bud.length; i += 12) { const a = Math.max(0, Math.round((bud[i] - bud[i + 4] / 2 - x0) / k)), b = Math.min(W, Math.round((bud[i] + bud[i + 4] / 2 - x0) / k)), c = Math.max(0, Math.round((bud[i + 1] - bud[i + 5] / 2 - y0) / k)), d = Math.min(H, Math.round((bud[i + 1] + bud[i + 5] / 2 - y0) / k)), z = bud[i + 2] + bud[i + 6]; for (let v = c; v < d; v++) for (let u = a; u < b; u++) if (T[v * W + u] < z) T[v * W + u] = z; }
      g.wysokoscPod = (x, y) => { const u = Math.floor((x - x0) / k), v = Math.floor((y - y0) / k), z = h(x, y) + 0.02; return u < 0 || v < 0 || u >= W || v >= H ? z : Math.max(z, T[v * W + u]); }; }
    // latarnie co 30 m po obu stronach ulic, drzewa w pasie zieleni alei i na trawnikach
    const lat = [], drz = [], W = U.plan.drogi.wezly; for (const e of U.plan.drogi.krawedzie) { const a = W[e.a], b = W[e.b], L = e.dl, ux = (b.x - a.x) / L, uy = (b.y - a.y) / L, al = e.klasa === 'aleja', we = al ? 16.6 : 8.2; for (let s = 30; s < L - 22; s += 30) for (const zn of [1, -1]) { const x = a.x + ux * s - uy * we * zn, y = a.y + uy * s + ux * we * zn; lat.push([x, y, h(x, y) + 0.1, Math.atan2(-ux * zn, uy * zn), al ? 1.12 : 1]); } if (al) for (let s = 26; s < L - 22; s += 11) { const x = a.x + ux * s, y = a.y + uy * s; drz.push([x, y, h(x, y) + 0.1, s * 1.7, 0.92 + ((s * 7) % 5) * 0.05, 0, ((s * 13) % 7) / 3.5 - 1]); } }
    kw.forEach((q, i) => { for (let k = 0; k < 7; k++) { const x = q.x0 + 34 + ((k * 37 + i * 13) % Math.max(1, q.x1 - q.x0 - 68)), y = q.y0 + 30 + ((k * 23 + i * 7) % Math.max(1, q.y1 - q.y0 - 60)); if (q.plac && Math.abs(x - q.plac.x) < 16 && Math.abs(y - q.plac.y) < 16) continue; drz.push([x, y, h(x, y) + 0.15, k, 1 + (k % 3) * 0.12, 0, (k % 5) / 2.5 - 1]); } });
    tlo.add(utworzPowtarzane(GEO.latarnia, lat, uNoc, 'latarnie'), utworzPowtarzane(GEO.drzewo, drz, uNoc, 'drzewa'), utworzPowtarzane(GEO.pad, [[U.pad.x, U.pad.y, h(U.pad.x, U.pad.y) + 0.16, 0, 1]], uNoc, 'lądowisko', false)); U.lat = lat;
    // korytarze: dwa piętra nad ulicami w przeciwnych kierunkach i pętla z lądowiskiem
    const X = nx * 84, Y0 = -Math.floor(ny / 2) * 132, Y1 = Y0 + ny * 132, kor = [], ile2 = Math.max(1, Math.round(nx / 5));
    for (let q = 0; q < ile2; q++) { const m = q * 168 * 1.0, a = -X + m, b = X - m; if (b - a < 200) break; kor.push({ punkty: petlaKorytarza(a, Y0, b, Y1, 40 + q * 9, 42, h), v: 24 }, { punkty: petlaKorytarza(a + 6, Y0 + 6, b - 6, Y1 - 6, 50 + q * 9, 38, h, { kier: -1 }), v: 28 }); }
    kor.push({ punkty: petlaKorytarza(-X, 0, X, 132, 32, 34, h), v: 19, waga: 1.3 }, { ...petlaLadowania(U.pad.x, U.pad.y, 27, h, { zPad: 0.28 }), v: 13, waga: 1.1, model: poj.nr.aerotaxi !== undefined ? 'aerotaxi' : 'lotny' });
    ruch = utworzRuch({ poj, grunt: g, ile, latajace: loty, korytarze: kor }); hak.ruch = ruch;
    ruch.auta.forEach((a, i) => { a.alarm = ['policja', 'karetka', 'straz'].includes(a.nazwa) && i % 2 === 0; }); ruch.loty.forEach((a, i) => { a.alarm = a.nazwa === 'patrol' && i % 2 === 0; });
    const sy = ruch.sygnaly(), li = sy.map(([x, y, z, k]) => { const px = Math.sin(k), py = -Math.cos(k); return [x + px * 8.6 + Math.cos(k) * 1.0, y + py * 8.6 + Math.sin(k) * 1.0, z, k, 1]; }); syg = utworzPowtarzane(GEO.sygnal, li, uNoc, 'sygnalizatory'); tlo.add(syg);
    // mapa światła latarni co 5 m: pojazd przejeżdża przez plamy
    const kr = 5, mx = Math.ceil(2 * (X + 40) / kr), my = Math.ceil((Y1 - Y0 + 80) / kr), T = new Float32Array(mx * my); for (const [x, y, , k, sk] of lat) { const lx = x + Math.cos(k) * 2.4 * sk, ly = y + Math.sin(k) * 2.4 * sk; const i0 = Math.round((lx + X + 40) / kr), j0 = Math.round((ly - Y0 + 40) / kr); for (let j = j0 - 4; j <= j0 + 4; j++) for (let i = i0 - 4; i <= i0 + 4; i++) if (i >= 0 && j >= 0 && i < mx && j < my) { const d2 = (i * kr - X - 40 - lx) ** 2 + (j * kr + Y0 - 40 - ly) ** 2; T[j * mx + i] += Math.exp(-d2 / 95); } }
    U.latarnia = (x, y) => { const a = clamp((x + X + 40) / kr, 0, mx - 1.001), b = clamp((y - Y0 + 40) / kr, 0, my - 1.001), i = a | 0, j = b | 0, u = a - i, v = b - j, o = j * mx + i; return Math.min(1, 0.16 + 0.84 * ((T[o] * (1 - u) + T[o + 1] * u) * (1 - v) + (T[o + mx] * (1 - u) + T[o + mx + 1] * u) * v)); };
    for (let i = 0; i < 90; i++) ruch.krok(1 / 30, S.noc, U.latarnia); cienStan.x = 1e9;
  }

  // ── plansza modeli ──
  const PL = { x: 0, y: 5200, grupa: null, sloty: [] }, podloga = (() => { const g = new THREE.CircleGeometry(150, 96), m = new THREE.MeshStandardNodeMaterial({ roughness: 0.62 }); m.name = 'podłoga planszy'; m.colorNode = vec3(0.155, 0.158, 0.160); const s = new THREE.Mesh(g, m); s.position.set(PL.x, PL.y, 0); s.receiveShadow = true; s.frustumCulled = false; s.name = 'podłoga planszy'; scena.add(s); return s; })();
  function zbudujPlansze(tryb = 'modele') {
    odznacz(); for (const s of PL.sloty) poj.usun(s.slot); PL.sloty.length = 0; PL.tryb = tryb; const M = zestaw.modele.slice(0, AUT); let y = 0; PL.kadry = null;
    if (tryb.startsWith('roboty')) { const w = stanowiskaRobotow(tryb); for (const e of w.lista) { const m = zestaw.modele[zestaw.nr[e.model]], slot = poj.dodaj(e.model, { x: PL.x + e.x, y: PL.y + e.y, z: e.z ?? 0, kurs: e.kurs * DEG, lakier: e.lakier ?? DACHY.bialy, dach: e.dach ?? DACHY.bialy, ziarno: e.ziarno ?? 0.31, skret: e.skret ?? 0 }); poj.ustawPoziom(slot, 0); PL.sloty.push({ slot, m, x: e.x, y: e.y, z: e.z ?? 0, poz: -1, tekst: e.tekst ?? '' }); } PL.sr = w.sr; PL.zas = w.zas; PL.kadry = w.kadry; return; }
    if (tryb === 'poziomy') { M.forEach((m) => { const d = m.pudlo[1][0] - m.pudlo[0][0]; for (let l = 0; l < 3; l++) dodajP(m, (l - 1) * (Math.max(d, 5) + 2.2), y, 0, l); y -= Math.max(4.4, (m.pudlo[1][1] - m.pudlo[0][1]) + 1.6); }); PL.sr = [0, y / 2 + 2]; PL.zas = 26; return; }
    const jez = (k) => M.filter((m) => m.kategoria === k && m.rodzaj === 'jezdzacy'), rz = [jez('uzytkowy'), jez('sluzbowy'), jez('osobowy'), M.filter((m) => m.rodzaj === 'latajacy')].filter((r) => r.length); let szer = 0;   // wysokie z tyłu, latające najbliżej
    rz.forEach((r, i) => { const dl = r.map((m) => m.pudlo[1][0] - m.pudlo[0][0]), od = r.length > 3 ? 2.2 : 3.2, L = dl.reduce((a, b) => a + b, 0) + (r.length - 1) * od; szer = Math.max(szer, L); let x = -L / 2; const wys = r[0].rodzaj === 'latajacy' ? 1.2 : 0; if (i) y -= wys ? 7.0 : 5.6; r.forEach((m, k) => { dodajP(m, x + dl[k] / 2, y, wys, -1); x += dl[k] + od; }); }); PL.sr = [0, y / 2]; PL.zas = Math.max(szer, -y * 1.5 + 6);
  }
  function dodajP(m, x, y, z, poz) { const i = m.numer, b = BARWY_SLUZB[m.nazwa], l = b ? b[0] : LAKIERY[[7, 2, 10, 6, 0, 0, 4, 0, 0, 0, 2, 0, 6, 0][i % 14]].barwa, slot = poj.dodaj(m.nazwa, { x: PL.x + x, y: PL.y + y, z, kurs: 0, lakier: l, dach: b ? b[1] : m.nazwa === 'dostawczy' ? DACHY.bialy : dachDla(l), ziarno: 0.31, skret: m.rodzaj === 'latajacy' ? z : 0.32, ciag: 0.55, wychyl: 0.12 }); poj.ustawPoziom(slot, poz); PL.sloty.push({ slot, m, x, y, z, poz }); }
  const lotPlanszy = (dt) => { for (const p of PL.sloty) if (p.m.rodzaj === 'latajacy') { const o = p.slot * REKORD; poj.rek[o + R.obrot] = (poj.rek[o + R.obrot] + dt * 13) % 219.911; poj.rek[o + R.z] = p.z + Math.sin(S.czas * 1.1 + p.x) * 0.035; poj.rek[o + R.skret] = poj.rek[o + R.z]; } };
  function swiatlaPlanszy() { const n = S.noc > 0.5, w = SW.pozycyjne | SW.tablica | (n ? SW.glowne | SW.wnetrze : 0); for (const p of PL.sloty) { const o = p.slot * REKORD; poj.rek[o + R.swiatla] = w | (n && p.m.sluzba ? SW.sygnal : 0); poj.rek[o + R.latarnia] = n ? 0.55 : 0; } }

  // ── kamera ──
  const K = { x: 0, y: 0, z: 0, d: 120, az: -58 * DEG, el: 34 * DEG }, C = { ...K }, WIDOKI = { budownicza: { d: 430, el: 42 * DEG, az: -90 * DEG }, ulica: { d: 58, el: 17 * DEG, az: -164 * DEG }, zbliska: { d: 15, el: 17 * DEG, az: -40 * DEG } };
  const cienStan = { x: 1e9, y: 0, R: 0, z: 0 };
  function widok(n, od = false) {
    const w = WIDOKI[n]; S.widok = n; odznaczGonienie(); Object.assign(K, w); if (S.scena === 'plansza') { K.x = PL.x + PL.sr[0]; K.y = PL.y + PL.sr[1]; K.z = 0.7; K.d = n === 'zbliska' ? 17 : PL.zas * (n === 'budownicza' ? 9.5 : 1.24) * Math.max(1, 1.7 / kam.aspect); K.el = n === 'budownicza' ? 42 * DEG : n === 'ulica' ? 34 * DEG : 15 * DEG; K.az = n === 'zbliska' ? -62 * DEG : -90 * DEG; }
    else { K.x = n === 'budownicza' ? 20 : 96; K.y = n === 'budownicza' ? 10 : -4; K.z = U ? U.wysokosc(K.x, K.y) + 1 : 0; }
    if (od) Object.assign(C, K); przyciski();
  }
  function kamera(dt) {
    if (S.goni && S.wybrany >= 0 && poj.zywe[S.wybrany]) { const o = S.wybrany * REKORD, m = zestaw.modele[poj.rek[o + R.model]]; K.x = poj.rek[o]; K.y = poj.rek[o + 1]; K.z = poj.rek[o + 2] + (m.pudlo[1][2] + m.pudlo[0][2]) * 0.46; C.x = K.x; C.y = K.y; C.z += (K.z - C.z) * Math.min(1, dt * 12); if (S.zaPojazdem) { const k = poj.rek[o + R.kurs] + Math.PI + (S.odKursu || 0); K.az = C.az + Math.atan2(Math.sin(k - C.az), Math.cos(k - C.az)); } }
    const f = S.bezPlynnosci ? 1 : 1 - Math.exp(-dt * 9); for (const q of ['x', 'y', 'z', 'd', 'az', 'el']) C[q] += (K[q] - C[q]) * f;
    const ce = Math.cos(C.el); kam.position.set(C.x + Math.cos(C.az) * ce * C.d, C.y + Math.sin(C.az) * ce * C.d, C.z + Math.sin(C.el) * C.d); if (S.scena === 'ulica' && U) kam.position.z = Math.max(kam.position.z, U.wysokosc(kam.position.x, kam.position.y) + 0.5);
    kam.near = clamp(C.d * 0.02, 0.15, 6); kam.far = 6000; kam.lookAt(C.x, C.y, C.z); kam.updateProjectionMatrix(); kam.updateMatrixWorld(); uOd.value = 380 + C.d * 1.4; uDo.value = 2300 + C.d * 4;
  }
  /** Mapa cienia słońca wokół środka kadru; przerysowanie dopiero po przesunięciu kadru. */
  function cien(wymus = false) {
    const Rr = clamp(C.d * 0.9 + 26, 34, 640), kr = Rr / 6, x = Math.round(C.x / kr) * kr, y = Math.round(C.y / kr) * kr, z = Math.round(C.z / 4) * 4; if (!wymus && cienStan.x === x && cienStan.y === y && cienStan.z === z && Math.abs(cienStan.R - Rr) < Rr * 0.12) { if (S.cien === 'mapa') slonce.shadow.needsUpdate = true; return; }
    Object.assign(cienStan, { x, y, z, R: Rr }); api.dopasujCien(z, Rr); const st = api.stan, k = api.kierunek; slonce.position.set(x + k.x * 2 * st.R, y + k.y * 2 * st.R, st.kulaZ + k.z * 2 * st.R); slonce.target.position.set(x, y, st.kulaZ); slonce.updateMatrixWorld(); slonce.target.updateMatrixWorld(); slonce.shadow.needsUpdate = true;
  }
  function ustawPore(p) {
    S.pora = p; const n = p === 'noc'; S.noc = n ? 1 : 0; uNoc.value = S.noc; poj.U.uNoc.value = S.noc; const N = NIEBO[n ? 'noc' : 'dzien']; uZen.value.setRGB(...N.zenit); uHor.value.setRGB(...N.horyzont); uSpo.value.setRGB(...N.spod);
    slonce.color.copy(n ? new THREE.Color().setRGB(...NOC.ksiezyc) : dzien.barwa); slonce.intensity = n ? NOC.ksiezycMoc : dzien.moc; uSlo.value.copy(slonce.color).multiplyScalar(n ? 0.02 : 1); api.wypelnienie.intensity = n ? NOC.wypelnienie : dzien.wyp; scena.environmentIntensity = n ? NOC.otoczenie : dzien.oto;
    poj.U.uZenit.value.copy(uZen.value); poj.U.uHoryzont.value.copy(uHor.value); poj.U.uZiemia.value.setRGB(...(n ? [0.012, 0.010, 0.008] : [0.075, 0.075, 0.072]));
    const k = api.kierunek; poj.ustawSlonce(k.x, k.y, k.z, slonce.color.g * slonce.intensity); swiatlaPlanszy(); ruch?.krok(0, S.noc, U.latarnia); hak.odswiezTlum?.(); if (S.wybrany >= 0) kartaSwiatla(); przyciski();
  }
  function ustawCien(c) { S.cien = c; for (const s of poj.partie) s.castShadow = c === 'mapa'; poj.U.uCienSlonca.value = c === 'wzor' ? 1 : 0; cien(true); przyciski(); }

  // ── post ──
  const pipeline = new THREE.RenderPipeline(renderer), sp = pass(scena, kam, { samples: 4 }), kolor = hdrBezpieczny(sp.getTextureNode('output')), bloom = nodeObject(new BloomGry(kolor, BLOOM_DEFAULTS.strength * 0.55, BLOOM_DEFAULTS.radius, BLOOM_DEFAULTS.threshold));
  const ign = fract(float(52.9829189).mul(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715))))); pipeline.outputNode = vec4(linearDoSrgb(acesGry(max(kolor.rgb.add(bloom.rgb), vec3(0)))).add(ign.sub(0.5).div(255)), 1); pipeline.outputColorTransform = false;

  // ── wybór pojazdu i karta ──
  const v3 = new THREE.Vector3();
  function podKursorem(mx, my) { let naj = -1, nd = 1e9; const w = innerWidth, h = innerHeight; for (let s = 0; s < poj.koniec; s++) { if (!poj.zywe[s]) continue; const o = s * REKORD, m = zestaw.modele[poj.rek[o + R.model]]; v3.set(poj.rek[o], poj.rek[o + 1], poj.rek[o + 2] + m.pudlo[1][2] * 0.5).applyMatrix4(kam.matrixWorldInverse); const z = -v3.z; if (z < 0.5) continue; v3.applyMatrix4(kam.projectionMatrix); if (Math.abs(v3.x) > 1.1 || Math.abs(v3.y) > 1.1) continue; const dx = (v3.x * 0.5 + 0.5) * w - mx, dy = (0.5 - v3.y * 0.5) * h - my, r = Math.max(13, (m.pudlo[1][0] - m.pudlo[0][0]) * 0.5 * h * 0.5 * kam.projectionMatrix.elements[5] / z), d = Math.sqrt(dx * dx + dy * dy); if (d < r && d / r + z * 1e-4 < nd) { nd = d / r + z * 1e-4; naj = s; } } return naj; }
  function wybierz(s, gon = true) { S.wybrany = s; if (s < 0) { odznacz(); return; } const m = zestaw.modele[poj.rek[s * REKORD + R.model]]; $('karta').hidden = false; $('k-nazwa').textContent = m.tytul; $('k-opis').textContent = `${m.rodzaj === 'latajacy' ? 'latający' : 'jeżdżący'} · ${(m.pudlo[1][0] - m.pudlo[0][0]).toFixed(1).replace('.', ',')} m · ${m.poziomy.map((p) => p.trojkaty).join(' / ')} trójkątów`; if (gon) { S.goni = true; const D = m.pudlo[1][0] - m.pudlo[0][0]; K.d = Math.max(7.5, D * 2.1); K.el = 16 * DEG; S.odKursu = 0.62 + Math.PI; S.zaPojazdem = S.scena === 'ulica'; if (S.scena === 'plansza') K.az = -56 * DEG; } kartaLakiery(); kartaSwiatla(); przyciski(); }
  function odznacz() { S.wybrany = -1; S.goni = false; $('karta').hidden = true; }
  function odznaczGonienie() { S.goni = false; }
  function kartaLakiery() { const b = $('k-lakiery'); b.textContent = ''; for (const l of LAKIERY) { const p = document.createElement('button'); p.title = l.nazwa; p.style.background = '#' + l.barwa.toString(16).padStart(6, '0'); p.classList.toggle('wl', poj.rek[S.wybrany * REKORD + R.lakier] === l.barwa); p.onclick = () => { poj.rek[S.wybrany * REKORD + R.lakier] = l.barwa; kartaLakiery(); }; b.append(p); } }
  const NADPISANE = new Map(), SWK = [['Reflektory', SW.glowne], ['Hamowanie', SW.stop], ['Lewy', SW.kierL], ['Prawy', SW.kierP], ['Wnętrze', SW.wnetrze], ['Sygnały', SW.sygnal]];
  function kartaSwiatla() { const b = $('k-swiatla'); b.textContent = ''; const s = S.wybrany, o = s * REKORD + R.swiatla; for (const [n, bit] of SWK) { if (bit === SW.sygnal && !zestaw.modele[poj.rek[s * REKORD + R.model]].sluzba) continue; const p = document.createElement('button'); p.textContent = n; p.classList.toggle('wl', !!(poj.rek[o] & bit)); p.onclick = () => { const q = NADPISANE.get(s) || { wl: 0, wyl: 0 }; if (poj.rek[o] & bit) { q.wyl |= bit; q.wl &= ~bit; } else { q.wl |= bit; q.wyl &= ~bit; } NADPISANE.set(s, q); poj.rek[o] = (poj.rek[o] | q.wl) & ~q.wyl; kartaSwiatla(); }; b.append(p); } }
  const sasiad = (k) => { const l = []; if (S.scena === 'plansza') for (const p of PL.sloty) l.push(p.slot); else { const byl = new Set(); for (let s = 0; s < poj.koniec; s++) { const m = poj.rek[s * REKORD + R.model]; if (poj.zywe[s] && !byl.has(m)) { byl.add(m); l.push(s); } } l.sort((a, b) => poj.rek[a * REKORD + R.model] - poj.rek[b * REKORD + R.model]); } const m = S.wybrany >= 0 ? poj.rek[S.wybrany * REKORD + R.model] : -1, i = l.findIndex((s) => poj.rek[s * REKORD + R.model] === m); wybierz(l[(i + k + l.length) % l.length]); };
  $('k-poprz').onclick = () => sasiad(-1); $('k-nast').onclick = () => sasiad(1); $('k-zamknij').onclick = odznacz;

  // ── pasek ──
  const grupy = [];
  const grupa = (id, podpis, poz) => { const g = $(id); if (podpis) { const s = document.createElement('span'); s.textContent = podpis; g.append(s); } for (const [n, czy, rob, tip] of poz) { const b = document.createElement('button'); b.textContent = n; if (tip) b.title = tip; b.onclick = () => { rob(); b.blur(); przyciski(); }; g.append(b); grupy.push([b, czy]); } };
  let tlum = [];
  /** Ludzie i wybrane propozycje robotów na słonecznym kawałku chodnika; zwraca środek sceny. */
  function postawTlum(hum, ciez, o = {}) { for (const s of tlum) poj.usun(s); tlum = []; if (!hum && !ciez) return null; const w = tlumNaChodniku({ U, kierunek: api.kierunek, hum, ciez, noc: S.noc > 0.5, ...o }); for (const e of w.lista) tlum.push(poj.dodaj(e.model, { ...e, kurs: e.kurs, swiatla: SW.pozycyjne, latarnia: 0 })); hak.odswiezTlum = () => { for (const s of tlum) { const q = s * REKORD; poj.rek[q + R.latarnia] = S.noc > 0.5 ? U.latarnia(poj.rek[q], poj.rek[q + 1]) : 0; } }; hak.odswiezTlum(); return w; }
  hak.postawTlum = postawTlum;
  const WT = { hum: 'pierscien', ciez: 'dzwigacz' }, naChodnik = (o) => { Object.assign(WT, o); if (S.scena !== 'ulica') naScene('ulica'); const w = postawTlum(WT.hum, WT.ciez); odznaczGonienie(); S.widok = 'chodnik'; Object.assign(K, { x: w.x, y: w.y, z: w.z, d: 38 / 0.8, az: -90 * DEG, el: 34 * DEG }); };
  function przyciski() { for (const [b, czy] of grupy) b.classList.toggle('wl', !!czy()); $('g-ruch').style.display = S.scena === 'ulica' ? '' : 'none'; }
  const naScene = (s, tryb) => { S.scena = s; if (s === 'plansza') { if (PL.tryb !== tryb || !PL.sloty.length) zbudujPlansze(tryb); swiatlaPlanszy(); } widok(s === 'plansza' ? 'ulica' : S.widok || 'ulica', true); cien(true); };
  grupa('g-scena', '', [['Ulica', () => S.scena === 'ulica', () => naScene('ulica')], ...(szkice ? [['Roboty: chodzące', () => S.scena === 'plansza' && PL.tryb === 'roboty-chodzace', () => naScene('plansza', 'roboty-chodzace')], ['Roboty: ciężkie', () => S.scena === 'plansza' && PL.tryb === 'roboty-ciezkie', () => naScene('plansza', 'roboty-ciezkie')]] : []), ['Wszystkie modele', () => S.scena === 'plansza' && PL.tryb === 'modele', () => naScene('plansza', 'modele')], ['Poziomy szczegółu', () => S.scena === 'plansza' && PL.tryb === 'poziomy', () => naScene('plansza', 'poziomy')]]);
  grupa('g-kamera', 'Kamera', [['Budownicza', () => S.widok === 'budownicza' && !S.goni, () => widok('budownicza')], ['Ulica', () => S.widok === 'ulica' && !S.goni, () => widok('ulica')], ['Z bliska', () => S.goni, () => (S.wybrany >= 0 ? wybierz(S.wybrany) : sasiad(1))]]);
  if (szkice) { grupa('g-hum', 'Na chodniku', [['1', 'pierscien', 'Pierścień'], ['2', 'kapsula', 'Kapsuła'], ['3', 'nosiciel', 'Nosiciel'], ['4', 'smukly', 'Smukły']].map(([t, n, o]) => [`${t}. ${o}`, () => tlum.length > 0 && WT.hum === n && S.widok === 'chodnik', () => naChodnik({ hum: n })])); grupa('g-ciez', '', [['A', 'dzwigacz', 'Dwuręki'], ['B', 'platforma', 'Platforma'], ['C', 'brama', 'Brama'], ['D', 'wanna', 'Górniczy']].map(([t, n, o]) => [`${t}. ${o}`, () => tlum.length > 0 && WT.ciez === n && S.widok === 'chodnik', () => naChodnik({ ciez: n })])); }
  grupa('g-pora', '', [['Dzień', () => S.pora === 'dzien', () => ustawPore('dzien')], ['Noc', () => S.pora === 'noc', () => ustawPore('noc')]]);
  grupa('g-ruch', 'Ruch', Object.entries(RUCHY).map(([k, q]) => [k === 'miasto' ? '240' : q[0], () => S.ruch === k, () => { const w = S.widok; zbudujUlice(k); widok(w || 'ulica'); }]));
  grupa('g-poziom', 'Szczegół', [['Auto', () => S.poziom === null, () => { S.poziom = null; poj.wymusPoziom(null); }], ...[0, 1, 2].map((l) => [['Pełny', 'Średni', 'Daleki'][l], () => S.poziom === l, () => { S.poziom = l; poj.wymusPoziom(l); }])]);
  grupa('g-cien', 'Cień', [['Liczony', () => S.cien === 'wzor', () => ustawCien('wzor'), 'Cień pojazdów liczony na jezdni, mapa cienia miasta stoi'], ['Z mapy', () => S.cien === 'mapa', () => ustawCien('mapa'), 'Pojazdy rysowane co klatkę do mapy cienia']]);

  // ── mysz i klawisze ──
  const el = renderer.domElement, promien = new THREE.Raycaster(), plaszcz = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), pk = new THREE.Vector3(), naZiemi = (x, y) => { promien.setFromCamera(new THREE.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), kam); plaszcz.constant = -K.z; return promien.ray.intersectPlane(plaszcz, pk); }; let mysz = null; const klaw = new Set();
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  el.addEventListener('pointerdown', (e) => { el.setPointerCapture(e.pointerId); mysz = { b: e.button, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, ruch: false }; el.classList.add('ciagnie'); });
  el.addEventListener('pointermove', (e) => { if (!mysz) return; const dx = e.clientX - mysz.x, dy = e.clientY - mysz.y; if (Math.abs(e.clientX - mysz.x0) + Math.abs(e.clientY - mysz.y0) > 4) mysz.ruch = true; if (!mysz.ruch) return; mysz.x = e.clientX; mysz.y = e.clientY; if (mysz.b === 2 || S.goni) { K.az -= dx * 0.0052; if (S.zaPojazdem && S.goni) S.odKursu -= dx * 0.0052; K.el = clamp(K.el + dy * 0.0045, 3 * DEG, 86 * DEG); } else { const m = 2 * Math.tan(kam.fov * DEG / 2) * C.d / innerHeight, sx = -Math.sin(C.az), sy = Math.cos(C.az); K.x += (sx * -dx * m) + Math.cos(C.az) * -dy * m / Math.max(0.35, Math.sin(C.el)); K.y += (sy * -dx * m) + Math.sin(C.az) * -dy * m / Math.max(0.35, Math.sin(C.el)); if (S.scena === 'ulica') K.z = U.wysokosc(K.x, K.y) + 1; } });
  const pusc = (e) => { if (mysz && !mysz.ruch && mysz.b === 0) { const s = podKursorem(e.clientX, e.clientY); if (s >= 0) wybierz(s); } mysz = null; el.classList.remove('ciagnie'); }; el.addEventListener('pointerup', pusc); el.addEventListener('pointercancel', () => { mysz = null; el.classList.remove('ciagnie'); });
  el.addEventListener('wheel', (e) => { e.preventDefault(); const f = Math.exp(e.deltaY * 0.0012), d0 = K.d; K.d = clamp(K.d * f, 3.2, 1500); if (!S.goni) { const p = naZiemi(e.clientX, e.clientY); if (p) { const q = 1 - K.d / d0; K.x += (p.x - K.x) * q; K.y += (p.y - K.y) * q; } } }, { passive: false });
  addEventListener('keydown', (e) => { if (e.repeat) return; klaw.add(e.code); if (e.code === 'KeyN') ustawPore(S.pora === 'noc' ? 'dzien' : 'noc'); if (e.code === 'Escape') odznacz(); if (e.code === 'Space') { S.stoj = !S.stoj; e.preventDefault(); } if (e.code === 'BracketRight') sasiad(1); if (e.code === 'BracketLeft') sasiad(-1); }); addEventListener('keyup', (e) => klaw.delete(e.code)); addEventListener('blur', () => klaw.clear());
  addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); kam.aspect = innerWidth / innerHeight; });

  // ── klatka ──
  const et = $('etykiety'), etyk = []; let t0 = performance.now(), msR = 0, msK = 0, msRuchu = 0, okno = [], fps = 0;
  function etykiety() { const n = S.scena === 'plansza' && !S.goni && C.d < 160 ? PL.sloty.length : 0; while (etyk.length < n) { const s = document.createElement('span'); et.append(s); etyk.push(s); } etyk.forEach((s, i) => { if (i >= n || (PL.tryb === 'poziomy' && PL.sloty[i].poz === 2 && false)) { s.style.display = 'none'; return; } const p = PL.sloty[i], w = p.m.pudlo[1][1] - p.m.pudlo[0][1]; v3.set(PL.x + p.x, PL.y + p.y - w / 2 - 0.55, 0).project(kam); s.style.display = ''; s.style.left = (v3.x * 0.5 + 0.5) * innerWidth + 'px'; s.style.top = (0.5 - v3.y * 0.5) * innerHeight + 'px'; const t = p.tekst !== undefined ? p.tekst : PL.tryb === 'poziomy' ? `${p.m.tytul}: ${p.m.poziomy[p.poz].trojkaty}` : p.m.tytul; if (s.textContent !== t) s.textContent = t; }); }
  function krok(dt) {
    if (!S.stoj) { S.czas += dt; if (S.scena === 'ulica') { const a = performance.now(); ruch?.krok(dt, S.noc, U.latarnia); msRuchu += (performance.now() - a - msRuchu) * 0.05; if (syg) { const sy = ruch.sygnaly(), d = syg.userData.dane; for (let i = 0; i < sy.length; i++) d[i * 8 + 5] = sy[i][4]; syg.userData.bufor.needsUpdate = true; } } else lotPlanszy(dt); for (const [s, q] of NADPISANE) if (poj.zywe[s]) { const o = s * REKORD + R.swiatla; poj.rek[o] = (poj.rek[o] | q.wl) & ~q.wyl; } }
    if (klaw.has('KeyQ')) { K.az += dt * 1.5; S.odKursu += dt * 1.5; } if (klaw.has('KeyE')) { K.az -= dt * 1.5; S.odKursu -= dt * 1.5; }
    const w = (klaw.has('KeyW') ? 1 : 0) - (klaw.has('KeyS') ? 1 : 0), d = (klaw.has('KeyD') ? 1 : 0) - (klaw.has('KeyA') ? 1 : 0); if ((w || d) && !S.goni) { const v = C.d * 0.8 * dt; K.x += (-Math.cos(C.az) * w - Math.sin(C.az) * d) * v; K.y += (-Math.sin(C.az) * w + Math.cos(C.az) * d) * v; if (S.scena === 'ulica') K.z = U.wysokosc(K.x, K.y) + 1; }
    kamera(dt); cien(); poj.aktualizuj({ kamera: kam, wysokosc: innerHeight * dpr, czas: S.czas }); etykiety();
  }
  function klatka(t) {
    const dt = Math.min(0.1, Math.max(0, (t - t0) / 1000)); t0 = t; const a = performance.now(); if (hak.recznie) return; krok(dt); const b = performance.now(); pipeline.render(); const c = performance.now(); msK += ((b - a) - msK) * 0.05; msR += ((c - b) - msR) * 0.05; S.klatki++;
    okno.push(t); while (okno.length && t - okno[0] > 1000) okno.shift(); if (S.klatki % 20 === 0) { fps = okno.length; const st = poj.stats; $('t-stan').textContent = `${poj.ile} pojazdów, w kadrze ${st.wKadrze} · ${fps} kl./s`; }
    if (pomiar && S.klatki % 4 === 0) renderer.resolveTimestampsAsync('render').then(() => { const g = renderer.info.render.timestamp; if (g > 0) { hak.gpu.push(g); if (hak.gpu.length > 240) hak.gpu.shift(); } }).catch(() => {});
  }
  hak.gpu = [];

  kurt('Buduję ulicę…'); await new Promise((o) => setTimeout(o, 0)); zbudujUlice(RUCHY[P.get('ruch')] ? P.get('ruch') : 'miasto'); widok('ulica', true); ustawPore(P.get('pora') === 'noc' ? 'noc' : 'dzien'); przyciski();
  kurt('Rozgrzewam obraz…'); krok(0.016);
  { // wszystkie materiały sceny i pojazdów w prawdziwym celu, zanim kurtyna zniknie
    const uk = []; scena.traverse((o) => { if (o.isMesh && !o.visible) { uk.push(o); o.visible = true; if (o.geometry.isInstancedBufferGeometry) o.geometry.instanceCount = 1; } }); for (const s of poj.partie) s.castShadow = true;
    pipeline.render(); await sp.compileAsync?.(renderer); for (const s of poj.partie) s.castShadow = S.cien === 'mapa'; for (const o of uk) o.visible = false; cien(true); krok(0.016); pipeline.render(); }
  S.odsloniete = true; $('kurtyna').classList.add('gotowe'); renderer.setAnimationLoop(klatka);

  // karta w tle nie dostaje klatek ekranu, a pass sceny rysuje się raz na klatkę: licznik klatek three przesuwa wtedy narzędzie
  const klatkaStrony = () => new Promise((o) => { let jest = false; const k = () => { if (!jest) { jest = true; o(); } }; requestAnimationFrame(k); setTimeout(() => { if (jest) return; renderer._nodes.nodeFrame.update(); renderer.info.frame = renderer._nodes.nodeFrame.frameId; k(); }, 60); });
  Object.assign(hak, {
    renderer, scena, kam, K, C, PL, U: () => U, ustawPore, widok, naScene, zbudujUlice, wybierz, sasiad, odznacz, ustawCien, zbudujPlansze, pipeline, api, grunt,
    /** Kadr narzędzi: kamera natychmiast w miejscu. */
    kadr(o) { S.bezPlynnosci = true; Object.assign(K, o); Object.assign(C, K); cien(true); }, krok, rysuj: () => pipeline.render(),
    /** Arkusz ujęć jednym obrazem (Blob PNG): lista { slot | x, y, z, d, az, el, fov, sam } na siatce o `kol` kolumnach. Pass sceny rysuje się raz na klatkę, stąd czekanie. */
    async arkusz(ujecia, kol = 2, w = 960, h = 540) {
      const R0 = hak.recznie; hak.recznie = true; const c = document.createElement('canvas'), W = Math.ceil(ujecia.length / kol); c.width = kol * w; c.height = W * h; const g = c.getContext('2d'), el = renderer.domElement, fov = kam.fov;
      renderer.setPixelRatio(1); renderer.setSize(w, h, false); kam.aspect = w / h; S.bezPlynnosci = true; const goni = S.goni; S.goni = false;
      for (let i = 0; i < ujecia.length; i++) { const u = ujecia[i], q = { ...u }; kam.fov = u.fov ?? 32; if (u.slot >= 0) { const o = u.slot * REKORD, m = zestaw.modele[poj.rek[o + R.model]], k = u.wzgledem === false ? 0 : poj.rek[o + R.kurs]; q.x = poj.rek[o] + (u.dx || 0) * Math.cos(k) - (u.dy || 0) * Math.sin(k); q.y = poj.rek[o + 1] + (u.dx || 0) * Math.sin(k) + (u.dy || 0) * Math.cos(k); q.z = poj.rek[o + 2] + (u.dz ?? (m.pudlo[1][2] + m.pudlo[0][2]) * 0.46); q.az = u.az + k; q.d = u.d ?? Math.max(m.pudlo[1][0] - m.pudlo[0][0], (m.pudlo[1][1] - m.pudlo[0][1]) * 1.25) * 1.62; } for (const n of ['x', 'y', 'z', 'd', 'az', 'el']) if (q[n] !== undefined) K[n] = C[n] = q[n]; kamera(0); cien(true); poj.aktualizuj({ kamera: kam, wysokosc: h, czas: S.czas, tylko: u.sam ? u.slot : -1 }); await klatkaStrony(); pipeline.render(); g.drawImage(el, (i % kol) * w, Math.floor(i / kol) * h, w, h); }
      kam.fov = fov; renderer.setPixelRatio(dpr); renderer.setSize(innerWidth, innerHeight); kam.aspect = innerWidth / innerHeight; S.bezPlynnosci = false; S.goni = goni; hak.recznie = R0; return new Promise((o) => c.toBlob(o, 'image/png'));
    },
    async zapisz(nazwa, ujecia, kol, w, h) { const b = await hak.arkusz(ujecia, kol, w, h); return (await fetch('/__zapisz/' + nazwa, { method: 'POST', body: b })).text(); },
    /** Egzemplarz modelu `n` do kadru z kierunku `az` (od przodu pojazdu): nic nie zasłania kamery, najlepiej w ruchu i w słońcu. */
    wolny(n, az, { slonce: wSloncu = S.noc < 0.5, d = 9 } = {}) {
      const Q = poj.rek, k0 = api.kierunek, G = U.grunt, wsz = [...ruch.auta, ...ruch.loty.filter((a) => a.k.tor.L > 500)]; let naj = null, ocena = -1e9;
      for (const a of wsz) {
        if (a.nazwa !== n) continue; const o = a.slot * REKORD, k = Q[o + R.kurs] + az, px = Q[o], py = Q[o + 1], cx = d * Math.cos(k), cy = d * Math.sin(k); let m = 6;
        for (const b of wsz) { if (b === a) continue; const q = b.slot * REKORD; if (Math.abs(Q[q + 2] - Q[o + 2]) > 8) continue; const wx = Q[q] - px, wy = Q[q + 1] - py, t = clamp((wx * cx + wy * cy) / (d * d), 0.25, 1.25); m = Math.min(m, Math.sqrt((wx - t * cx) ** 2 + (wy - t * cy) ** 2) - b.dl * 0.35); }
        let c = m + (a.v > 3 ? 1 : 0); if (wSloncu) { let jasno = true; for (let e = 2; e < 160 && jasno; e += 1.5) jasno = G.wysokoscPod(px + k0.x * e, py + k0.y * e) < Q[o + 2] + 1 + k0.z * e; c += (jasno ? 6 : 0) + (Math.cos(k) * k0.x + Math.sin(k) * k0.y > 0.1 ? 2 : 0); }
        if (c > ocena) { ocena = c; naj = a; }
      }
      return naj ? naj.slot : -1;
    },
    znajdz: (n, od = 0) => { for (let s = od; s < poj.koniec; s++) if (poj.zywe[s] && zestaw.modele[poj.rek[s * REKORD + R.model]].nazwa === n) return s; return -1; },
    stats: () => ({ ...poj.stats, poziomy: [...poj.stats.poziomy], fps, msKroku: +msK.toFixed(3), msRuchu: +msRuchu.toFixed(3), msPartii: +poj.stats.ms.toFixed(3), msRysunku: +msR.toFixed(3), sync: S.sync, syncNazwy: S.syncNazwy, bledy: S.bledy, gpu: hak.gpu.length ? [...hak.gpu].sort((a, b) => a - b)[hak.gpu.length >> 1] : null })
  });
  hak.ready = true;
}
start().catch((e) => { hak.error = String(e?.stack || e); blad(hak.error); $('kurtyna').classList.add('gotowe'); });
