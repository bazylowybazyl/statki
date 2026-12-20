import * as THREE from 'three/webgpu';
import { Core3D } from '../../src/3d/core3d.js';
import { FrameLimiter } from '../../src/render/frameLimiter.js';
import { gfxFrameLimitFps, gfxFrameLimitFromQuery, loadGfxSettings } from '../../src/game/graphicsQuality.js';
import { compileAsyncNaCelu } from '../../src/3d/rozgrzewka.js';
import { describePlanet } from '../../src/3d/planetGen/planetGenSpec.js';
import { PlanetGenBaker } from '../../src/3d/planetGen/planetGenBaker.js';
import { TAU, clamp, mix, smooth, przygotujPole, probka, krajobrazPolarny } from './pole.js';
import { CYKLON, POGODA } from './chmury.js';
import { scenaPlanety } from './planeta.js';
import { dalej, naRzece } from './dorzecza.js';
import { wczytajDrzewaLiscie } from '../budynki-miasta/drzewaLiscie3D.js';

const el = s => document.querySelector(s);
const canvas = el('canvas'), suwak = el('input'), przycisk = el('#lot');
const miejsca = [...document.querySelectorAll('[data-site]')], poziomy = [...document.querySelectorAll('[data-level]')];
const debug = window.__seamless = { ready: false };
const stopien = Math.PI / 180;
const kat = x => Math.atan2(Math.sin(x), Math.cos(x));
const maksLat = Math.PI / 2 - 1e-6;
const komunikat = s => { el('#start p').textContent = s; };

// Zaczynamy w jednym paśmie, pozostałe punkty śledzą rzeczywistych
// odbiorców spływu z wypieku danego GPU aż do oceanu.
function szlakWodny(p) {
  let start = -1, odleglosc = Infinity;
  for (let i = 0; i < p.poziomy.length; i++) {
    if ((p.rzeki[4 * i + 3] & 15) !== 15 || p.poziomy[i] < 3000) continue;
    const lon = (i % p.w + 0.5) * TAU / p.w, lat = ((Math.floor(i / p.w) + 0.5) / p.h - 0.5) * Math.PI;
    const d = Math.abs(lon - 0.61206) + Math.abs(lat - 0.21016);
    if (d < odleglosc) { start = i; odleglosc = d; }
  }
  const szlak = [];
  for (let i = start; i >= 0 && p.rzeki[i * 4 + 2]; i = dalej(p, i)) szlak.push(i);
  const cel = (nr, t, pulap, kadr, obrot = 0) => {
    if (!szlak.length) return;
    const a = naRzece(p, szlak[Math.min(nr, szlak.length - 1)], t);
    return { ...a, kurs: a.kurs + obrot, pulap, kadr };
  };
  return [
    cel(0, 0.018, 154, -7, Math.PI),
    cel(2, 0.25, 3.5, -5),
    cel(8, 0.38, 5, -5),
    cel(15, 0.32, 3270, -6),
    cel(szlak.length - 1, 0.69, 1350, -7, -0.18),
    { lon: 0.335, lat: 0.28, kurs: 1.31, pulap: 2.4, kadr: -5 },
    { lon: 0.83783032162, lat: 0.08, kurs: 3.16, pulap: 3.4, kadr: -7 }
  ];
}

function punkty(p) {
  const { w, h, mapa, rzeki } = p;
  // Punkt widokowy na zboczu pasma planety 21. Pozostałe cele wybieramy z rzeczywistej sieci
  // spływu, bo przebieg jej odcinków zależy od zaokrągleń wypieku na danym GPU.
  const miejsca = [{ lon: 0.624807081, lat: 0.222799269, kurs: 0 }];
  for (let typ = 1; typ < 3; typ++) {
    let best = -Infinity, cel;
    for (let y = Math.floor(h * 0.3); y < h * 0.76; y++) for (let x = 0; x < w; x++) {
      const i = 4 * (y * w + x), m = mapa[i];
      if (typ === 1 && (!rzeki[i + 2] || m < 70 || m > 1400)) continue;
      if (typ === 2 && !(m > 0 && mapa[i + 4 * w] < -80)) continue;
      const lon = kat((x + 0.5) / w * TAU), lat = ((y + 0.5) / h - 0.5) * Math.PI;
      const kara = Math.abs(kat(lon - miejsca[0].lon)) + Math.abs(lat - miejsca[0].lat);
      const score = typ === 1 ? rzeki[i + 2] - kara * 48 : -Math.abs(m - 120) - kara * 300 + mapa[i + 2] * 30;
      if (score <= best) continue;
      best = score;
      cel = { lon, lat, kurs: typ === 1 ? Math.atan2(rzeki[i] - 1, rzeki[i + 1] - 1) : 0 };
      if (typ === 2) {
        // Doprecyzowanie brzegu na tym samym terenie ze wszystkimi oktawami.
        let lad = lat, woda = lat + Math.PI / h;
        for (let k = 0; k < 15; k++) {
          const srodek = (lad + woda) / 2;
          if (probka(p, lon, srodek).teren > 0) lad = srodek;
          else woda = srodek;
        }
        cel.lat = lad - 32 / p.R;
        const wschod = probka(p, lon + 320 / p.R, lad).teren;
        const polnoc = probka(p, lon, lad + 320 / p.R).teren;
        cel.kurs = Math.atan2(-polnoc, wschod) - 0.12;
      }
    }
    if (!cel) throw Error('Wypiek nie zawiera rzeki lub linii brzegowej.');
    miejsca.push(cel);
  }
  miejsca.push({ ...CYKLON, kurs: 0 });
  // Zakole z uwag o znikających kłębach. Stały kadr do porównania obu wariantów.
  miejsca.push({ lon: 0.67488233, lat: 0.34616804, kurs: 0 });
  // Punkty widokowe pustyni są współrzędnymi tej samej planety.
  miejsca.push(
    { lon: 0.711262175, lat: 0.290642722, kurs: -0.68, pulap: 315 },
    { lon: 0.762388452, lat: 0.296058292, kurs: 1.9, pulap: 900 },
    { lon: 0.70102922, lat: 0.314466062, kurs: 0, pulap: 95000 },
    { lon: 0.786932144, lat: 0.274582561, kurs: 0, pulap: 20 }
  );
  // Przebieg rzeki oraz wolne niecki pod oazy zależą od wypieku.
  for (const zrodlo of [false, true]) {
    let cel, najlepszy = Infinity;
    for (let j = 0; j < p.suche.length; j += 4) {
      if (p.suche[j] < 215 || (zrodlo ? p.suche[j + 3] !== 255 : !rzeki[j + 2])) continue;
      const lon = kat((j / 4 % w + 0.5) * TAU / w);
      const lat = ((Math.floor(j / (4 * w)) + 0.5) / h - 0.5) * Math.PI;
      const d = Math.abs(lon - (zrodlo ? 0.74398 : 0.71637)) + Math.abs(lat - (zrodlo ? 0.23777 : 0.29913));
      if (d >= najlepszy) continue;
      najlepszy = d;
      cel = zrodlo ? { lon, lat, kurs: 1.15, pulap: 3380, kadr: -51 } : { lon, lat, kurs: -0.6, pulap: 490 };
    }
    miejsca.push(cel);
  }
  // Widok na ostańce od strony nasłonecznionej i drugi u stóp
  // martwego drzewa. Oba punkty znajdują się na tym samym płaskowyżu.
  miejsca.push(
    { lon: 0.76226103725, lat: 0.29613176912, kurs: 3.68, pulap: 150, kadr: 9 },
    { lon: 0.76239629498, lat: 0.29584259380, kurs: 4.70, pulap: 3.1, kadr: 4 }
  );
  miejsca.push(
    { lon: 1.63, lat: -1.37, kurs: 3.14, pulap: 6530000, kadr: 7 },
    { lon: 1.66, lat: 1.4, kurs: 0, pulap: 9440000 },
    { lon: 1.84832952, lat: 1.2122917358, kurs: 0, pulap: 29500, kadr: -31 },
    { lon: 1.4232420283, lat: 1.1867455251, kurs: 4.188, pulap: 22, kadr: 6 },
    { lon: 2.0601361981, lat: 1.041572955, kurs: 3.6091, pulap: 340, kadr: 7 },
    { lon: 1.8116313105, lat: 0.9894176082, kurs: Math.PI, pulap: 810, kadr: 1 },
    { lon: 2.1184274681, lat: 1.0170292624, kurs: 0, pulap: 3350, kadr: -51 },
    { lon: 2.188822892, lat: 0.99856907, kurs: 1.0472, pulap: 3.8 },
    { lon: 1.6838057782, lat: -1.3905047426, kurs: 0.8976, pulap: 190, kadr: 26 },
    ...szlakWodny(p),
    { lon: 0.462193293, lat: 0.21, kurs: 0.71217, pulap: 345, kadr: 18.1, pora: 0 },
    { lon: 0.509424102, lat: 0.134047475, kurs: 0.80887, pulap: 180, kadr: 12.46, pora: 0 },
    { lon: 0.368093172, lat: 0.50655, kurs: 0.75, pulap: 14, kadr: 7.1, pora: 0 },
    { lon: 1.176334341, lat: 0.17581484, kurs: 0.77623, pulap: 61, kadr: 7.18, pora: 2 }
  );
  return miejsca;
}

async function start() {
  Core3D.submitBatching = false;
  Core3D.init(canvas);
  if (!await Core3D.ready) throw Error('Ta przeglądarka nie udostępnia WebGPU.');
  const renderer = Core3D.renderer;
  const parametry = new URLSearchParams(location.search);
  const mierz = parametry.get('gpu') === '1' && renderer.backend.trackTimestamp;
  const czasPogody = parametry.has('czas') && Number.isFinite(Number(parametry.get('czas')))
    ? Number(parametry.get('czas')) : null;
  renderer.autoClear = true;
  // Jak w Core3D, materiały kończą się linearDoSrgb. Przy SRGBColorSpace
  // three dodaje po kompilacji cel pośredni i przebudowuje wszystkie potoki.
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.backend.trackTimestamp = false;
  komunikat('Wyznaczanie pasm górskich i dorzeczy…');
  const baker = new PlanetGenBaker(renderer);
  // Zestaw buków z dema miasta jest osobnym eksportem Blendera. Bez plików
  // zachowujemy roślinność w materiale ziemi i kępy w obu skalach.
  const las = wczytajDrzewaLiscie().catch(blad => {
    console.warn('Nie udało się wczytać modeli buków.', blad.message);
    return null;
  });
  const [buki] = await Promise.all([las, baker.compile(['terran'])]);
  const spec = describePlanet({ type: 'terran', seed: 21 });
  const [baked] = await baker.bakeSystem([spec], { size: 2048, drainSize: 2048, cities: false });
  const R = spec.rKm * 1000;
  const p = przygotujPole(baked.drainage, R, 21);
  baked.dispose();
  baker.dispose();
  komunikat('Przygotowywanie lotu…');
  const cele = punkty(p);
  const kamera = new THREE.PerspectiveCamera(51, 1, 0.2, 9 * R);
  const { scena, ustaw, jakoscChmur, iloscKlebow, rzezbaOrbity, wypiekFrontow, promienie, sdf } =
    scenaPlanety(p, czasPogody, parametry.get('sdf') === '1', null, buki, kamera);
  const relief = el('#relief');
  let pasma = true;
  relief.onclick = () => {
    pasma = !pasma;
    rzezbaOrbity(pasma);
    relief.textContent = pasma ? 'Rzeźba z orbity · wzmocniona' : 'Rzeźba z orbity · bazowa';
    relief.setAttribute('aria-pressed', String(pasma));
    relief.blur();
  };
  const ilosc = el('#ilosc');
  let rzadkie = parametry.get('kleby') !== 'liczne';
  function pokazIlosc() {
    iloscKlebow(rzadkie);
    ilosc.textContent = rzadkie ? 'Kłęby · rzadkie' : 'Kłęby · liczne';
    ilosc.setAttribute('aria-pressed', String(rzadkie));
  }
  pokazIlosc();
  ilosc.onclick = () => { rzadkie = !rzadkie; pokazIlosc(); ilosc.blur(); };
  // Jednorazowy wypiek i rozgrzewka podczas ładowania, przed pierwszą klatką.
  await renderer.computeAsync(wypiekFrontow);
  const s = {}, swiatlo = new THREE.Vector3(), kier = new THREE.Vector3(), cel = new THREE.Vector3();
  const ray = new THREE.Raycaster(), mysz = new THREE.Vector2();
  const min = 2, max = 4.8 * R;
  // Na ekranie pionowym średnica widocznej tarczy ma się mieścić w szerokości.
  const start = () => {
    const tan = Math.tan(kamera.fov * stopien * 0.5) * kamera.aspect * 0.86;
    return Math.min(max, R * Math.max(2.12, Math.sqrt(1 + 1 / (tan * tan)) - 1));
  };
  // Opcjonalny start nad rzeką, ze słońcem oświetlającym kłęby z boku.
  const nadChmurami = parametry.get('widok') === 'nad-chmurami';
  const przelot = parametry.get('widok') === 'przelot';
  const zakole = parametry.get('widok') === 'zakole';
  const granie = parametry.get('widok') === 'granie', laka = parametry.get('widok') === 'laka';
  const stok = parametry.get('widok') === 'stok', zbocze = parametry.get('widok') === 'zbocze';
  const pory = [0, 0.31, 0.49, 0.79, 1.57, 2.36, 3.14, 3.39, 3.64, 3.93, 4.71, 5.5];
  let pulapPokazu = granie ? 3600 : laka ? 100 : stok ? min : zbocze ? 900 : 1130000;
  let miejsce = zakole || laka ? 4 : przelot ? 2 : nadChmurami ? 1 : 0, czasDnia = nadChmurami ? 1 : 0;
  let kadr = nadChmurami ? 33 : granie ? 22 : laka ? 4 : zbocze ? 9 : 0;
  let lon = cele[miejsce].lon, lat = cele[miejsce].lat, kurs = przelot ? cele[2].kurs : 0, pochylenie = 0, tilt = 0;
  let wys, target, lot, chmury = parametry.get('chmury') === '0' ? 0 : 1, typChmur = 0;
  let panorama = przelot ? 1 : 0, pulap = przelot ? 6750 : 1;
  let czas = 0, poczatekPogody = 0, ostatni = 0, panel = -1;
  const log = Math.log(max / min);
  const doSuwaka = h => 1000 * Math.log(max / h) / log;
  const klawisze = new Set(), dotyk = new Map();
  const limit = gfxFrameLimitFromQuery(location.search) ?? loadGfxSettings(localStorage).frameLimit;
  const limiter = new FrameLimiter({ fps: gfxFrameLimitFps(limit) });
  const wysokosci = [0, 95000, 1150, min, 6750, 25];
  function rozmiar() {
    limiter.forceNext();
    renderer.setPixelRatio(Math.min(1.5, devicePixelRatio));
    renderer.setSize(innerWidth, innerHeight, false);
    kamera.aspect = innerWidth / Math.max(1, innerHeight);
    if (!lot && wys === wysokosci[0] && target === wys) wys = target = start();
    wysokosci[0] = start();
    kamera.updateProjectionMatrix();
  }
  rozmiar();
  wys = target = zakole ? 400000 : przelot ? pulap : nadChmurami || granie || laka || stok || zbocze ? pulapPokazu : start();
  addEventListener('resize', rozmiar);
  const sezon = el('#sezon');
  let deklinacja = 0.49;
  function slonce() {
    const a = cele[0].lon + 1.24 + pory[czasDnia], b = deklinacja;
    swiatlo.set(-Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b));
    const opis = b < 0 ? 'Lato na południu' : 'Lato na północy';
    if (sezon.textContent !== opis) sezon.textContent = opis;
  }
  sezon.onclick = () => {
    deklinacja = deklinacja < 0 ? 0.49 : -0.49;
    if (lot) lot.slonceCel = lot.slonceStart = deklinacja;
    slonce();
    sezon.blur();
  };
  slonce();

  // Kamera stoi `wys` nad gruntem wygładzonym w skali własnej wysokości (pole.js, probka),
  // z krótkim filtrem w czasie. Pełna rzeźba jest tylko dolnym ogranicznikiem: co najmniej
  // 0,35 wys nad nią. Przy stojącym zegarze i po skoku kamery filtr ustawia się od razu.
  let baza = null, czasBazy = 0;
  // `korekta`: drugie ustawienie w tej samej klatce (zoom do kursora) nie rusza zegara filtra.
  function ustawKamere(korekta = false) {
    probka(p, lon, lat, s, wys);
    const dno = s.h - 0.65 * wys, podstawa = Math.max(s.gladka, dno);
    const odRazu = baza === null || !korekta && czas === czasBazy || Math.abs(podstawa - baza) > 4 * wys;
    baza = odRazu ? podstawa : korekta ? Math.max(dno, baza)
      : Math.max(dno, podstawa + (baza - podstawa) * Math.exp((czasBazy - czas) / 0.22));
    if (!korekta) czasBazy = czas;
    s.baza = baza;
    wysokosci[4] = Math.max(850, 6750 - baza);
    const auto = 87 - 20 * smooth(2, 8, Math.log(wys)) - 67 * smooth(6.7, 11.6, Math.log(wys));
    const widok = panorama * (1 - smooth(0, 1.8, Math.abs(Math.log(wys / pulap))));
    const pokaz = kadr && kadr * (1 - smooth(0, 1.8, Math.abs(Math.log(wys / pulapPokazu))));
    tilt = clamp(pochylenie + pokaz + mix(auto, 79, widok), -12, 104) * stopien;
    kamera.position.set(0, 0, wys);
    kamera.near = Math.min(wys * 0.085, 350000);
    kamera.updateProjectionMatrix();
    kamera.up.set(Math.sin(kurs) * Math.cos(tilt), Math.cos(kurs) * Math.cos(tilt), Math.sin(tilt));
    kier.set(Math.sin(kurs) * Math.sin(tilt), Math.cos(kurs) * Math.sin(tilt), -Math.cos(tilt));
    cel.copy(kier).multiplyScalar(wys);
    cel.z += wys;
    kamera.lookAt(cel);
    kamera.updateMatrixWorld();
    ustaw(lon, lat, wys, s, swiatlo, czas, chmury, typChmur, czas - poczatekPogody);
  }
  ustawKamere();
  // Demo rysuje wprost przez Core3D.renderer. Uruchamia zarejestrowany krok
  // po ostatecznej korekcie kamery, raz na obraz jak w pętli Core3D.
  const kontekstChmur = { renderer };
  Core3D.addFxStep(promienie.krok);
  promienie.krok.warm(kontekstChmur);
  if (sdf) {
    Core3D.addFxStep(sdf.krok);
    sdf.krok.warm(kontekstChmur);
  }
  Core3D.warmup.add({ name: 'Planeta 21 — powierzchnia, roślinność i atmosfera', objects: () => scena.children, phase: 'loading' });
  // compileAsync pomija niewidoczne siatki. Przy starcie z orbity żaden
  // z płatów jeszcze się nie rysuje, ale wszystkie muszą być rozgrzane.
  const ukryte = scena.children.filter(o => !o.visible);
  for (const o of ukryte) o.visible = true;
  try { await compileAsyncNaCelu(renderer, scena, kamera); }
  finally { for (const o of ukryte) o.visible = false; }

  const fmt = new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 1 });
  function hud() {
    el('#alt').innerHTML = fmt.format(wys >= 1000 ? wys / 1000 : wys) + '<span> ' + (wys >= 1000 ? 'km' : 'm') + '</span>';
    const precyzja = wys < 1000 ? 5 : 4;
    el('#geo').textContent = (Math.abs(lat) / stopien).toFixed(precyzja) + '°' + (lat >= 0 ? 'N' : 'S') + '  ·  '
      + (Math.abs(kat(lon)) / stopien).toFixed(precyzja) + '°' + (kat(lon) >= 0 ? 'E' : 'W');
    const rodzaj = (s.zrodlo > 0 && s.rzeka < 0 && s.h > 0 && s.lodowiec < 0.1 ? 'Źródło' : krajobrazPolarny(s)) ||
      (s.teren <= 0 ? 'Ocean' : s.jezioro < 0.038 && s.susza > 0 ? 'Oaza' : s.brt < 0 && s.susza > 0.6 ? 'Rzeka w kanionie'
      : s.brt < 0 ? 'Rzeka' : s.h < 18 ? 'Wybrzeże' : s.oaza > 0.45 ? 'Dolina rzeczna'
        : s.sol > 0.49 ? 'Solnisko' : s.piasek > 0.45 ? 'Pustynia piaszczysta' : s.skalna > 0.45 ? 'Pustynia skalista'
          : s.h > 1800 ? 'Góry' : s.susza > 0.29 ? 'Półpustynia' : s[2] < 0.38 ? 'Step' : 'Ląd');
    el('#teren').textContent = rodzaj + ' · ' + fmt.format(Math.round(s.h)) + ' m n.p.m.';
    if (!suwak.matches(':active')) suwak.value = doSuwaka(wys);
    przycisk.textContent = lot ? 'Ⅱ  Zatrzymaj' : wys < 10 ? '↑  Na orbitę' : '↓  Ląduj';
    // Krzyżyk pokazuje pion pod kamerą również na początku pochylania widoku.
    const odchylenie = Math.tan(tilt) / Math.tan(kamera.fov * stopien * 0.5);
    el('#cel').style.opacity = Math.abs(odchylenie) > 0.7 ? 0 : 1;
    el('#cel').style.top = (50 + 50 * odchylenie) + '%';
    miejsca.forEach((b, i) => b.setAttribute('aria-pressed', String(miejsce === i)));
    pustynie.classList.toggle('active', miejsce >= 5 && miejsce < 13);
    bieguny.classList.toggle('active', miejsce >= 13 && miejsce < 22);
    wody.classList.toggle('active', miejsce >= 22 && miejsce < 29);
    swiatloMenu.classList.toggle('active', miejsce >= 29);
    poziomy.forEach(b => {
      const i = Number(b.dataset.level);
      const warstwa = panorama > 0.5 && Math.abs(Math.log(wys / pulap)) < 0.46;
      b.classList.toggle('active', i === 4 ? warstwa : !warstwa && Math.abs(Math.log(wys / wysokosci[i])) < 0.6);
    });
  }
  function stop() {
    if (lot) target = wys;
    lot = null;
  }
  function lec(h, sekundy, punkt, wChmurach = false) {
    if (wChmurach) pulap = h;
    lot = { t: 0, sekundy, panorama, kadr, kadrCel: punkt?.kadr ?? 0, widok: Number(wChmurach), pulapPokazu,
      a: Math.log(wys), b: Math.log(h), lon, lat, kurs, pochylenie,
      slonceStart: deklinacja, slonceCel: punkt && miejsce >= 0 ? (punkt.lat < -0.7 ? -0.49 : 0.49) : deklinacja,
      dlon: punkt ? kat(punkt.lon - lon) : 0, dlat: punkt ? punkt.lat - lat : 0,
      dk: punkt ? kat(punkt.kurs - kurs) : 0 };
    target = h;
  }
  function ladowanie() {
    if (lot) stop();
    else {
      const h = wys < 10 ? start() : min;
      lec(h, Math.max(1.2, Math.abs(Math.log(wys / h)) * 0.72));
    }
  }
  function przybliz(d) {
    stop();
    target = clamp(target * Math.exp(d), min, max);
  }
  function przesun(x, y) {
    if (!x && !y) return;
    stop();
    kotwica = null;
    miejsce = -1;
    const c = Math.cos(kurs), a = Math.sin(kurs);
    lat = clamp(lat + (y * c - x * a) / R, -maksLat, maksLat);
    lon = kat(lon + (x * c + y * a) / (R * Math.max(0.001, Math.cos(lat))));
  }
  // Punkt gruntu pod pikselem ekranu. Zwraca false, gdy promień mija planetę.
  const traf = {}, trafiony = {};
  function trafienie(x, y, out) {
    mysz.set(2 * x / innerWidth - 1, 1 - 2 * y / innerHeight);
    ray.setFromCamera(mysz, kamera);
    const d = ray.ray.direction;
    let r = R + s.h, l, b;
    // Iteracja promienia do sfery o lokalnej wysokości w punkcie trafienia.
    const z = R + s.baza + wys;
    for (let i = 0; i < 6; i++) {
      const delta = r * r - z * z * (1 - d.z * d.z);
      if (d.z > 0 || delta < 0) return false;
      const t = -z * d.z - Math.sqrt(delta);
      if (t <= 0) return false;
      const dx = t * d.x, dy = t * d.y, dz = z + t * d.z;
      const bok = dz * Math.cos(lat) - dy * Math.sin(lat);
      l = kat(lon + Math.atan2(dx, bok));
      b = Math.asin(clamp((dy * Math.cos(lat) + dz * Math.sin(lat)) / r, -1, 1));
      r = R + probka(p, l, b, traf).h;
    }
    out.lon = l; out.lat = b;
    return true;
  }
  function klik(x, y) {
    if (!trafienie(x, y, trafiony)) return;
    miejsce = -1;
    lec(wys, 0.8, { lon: trafiony.lon, lat: trafiony.lat, kurs });
  }
  // Zoom kółkiem trzyma pod kursorem ten sam punkt gruntu. Wysokość zmienia też pochylenie,
  // więc po każdym kroku punkt pod kamerą przesuwa się o tyle, o ile uciekł punkt spod kursora.
  // Kursor na niebie, lot, przesuwanie i obrót zwalniają kotwicę — wtedy zoom idzie w pion.
  let kotwica = null;
  function zakotwicz(x, y) {
    if (kotwica && Math.abs(kotwica.x - x) + Math.abs(kotwica.y - y) <= 3) return;
    kotwica = trafienie(x, y, trafiony) ? { x, y, lon: trafiony.lon, lat: trafiony.lat } : null;
  }
  function trzymajPunkt() {
    if (!kotwica) return;
    for (let i = 0; i < 2 && kotwica; i++) {
      const dlat = trafienie(kotwica.x, kotwica.y, trafiony) ? kotwica.lat - trafiony.lat : 9;
      const dlon = kat(kotwica.lon - trafiony.lon);
      // Punkt za horyzontem albo skok o pół globu: puszczamy, zamiast gonić.
      if (lot || Math.abs(dlat) + Math.abs(dlon) > 0.6) kotwica = null;
      else {
        lat = clamp(lat + dlat, -maksLat, maksLat);
        lon = kat(lon + dlon);
        miejsce = -1;
        ustawKamere(true);
      }
    }
    if (wys === target) kotwica = null;
  }
  function ukryj() {
    el('main').hidden = !el('main').hidden;
    el('#back').hidden = !el('main').hidden;
  }
  el('#back').onclick = el('#hide').onclick = ukryj;
  const jakosc = el('#jakosc');
  let oszczedne = parametry.get('jakosc') === 'lekka';
  function pokazJakosc() {
    jakoscChmur(oszczedne);
    jakosc.textContent = oszczedne ? 'Chmury · tryb lekki' : 'Chmury · pełna jakość';
    jakosc.setAttribute('aria-pressed', String(oszczedne));
  }
  pokazJakosc();
  jakosc.onclick = () => { oszczedne = !oszczedne; pokazJakosc(); jakosc.blur(); };
  const model = el('#sdf');
  if (sdf) {
    model.hidden = false;
    model.onclick = () => {
      const on = !sdf.stan().wlaczone;
      sdf.ustaw(on);
      model.textContent = on ? 'Lot · SDF' : 'Lot · klasyczny';
      model.setAttribute('aria-pressed', String(on));
      model.blur();
    };
  }
  el('#cloud').setAttribute('aria-pressed', String(!!chmury));
  el('#cloud').onclick = () => {
    chmury = 1 - chmury;
    el('#cloud').setAttribute('aria-pressed', String(!!chmury));
  };
  const rodzaj = el('#pogoda');
  POGODA.forEach(({ nazwa }, i) => rodzaj.add(new Option(nazwa, String(i))));
  rodzaj.onchange = () => {
    typChmur = Number(rodzaj.value);
    if (!chmury) el('#cloud').click();
    rodzaj.blur();
  };
  // Dodatkowe położenia między pełnym dniem i nocą dają niskie światło na krawędziach chmur.
  el('#light').onclick = () => {
    czasDnia = (czasDnia + 1) % pory.length;
    slonce();
  };
  przycisk.onclick = ladowanie;
  const pustynie = el('#pustynie'), bieguny = el('#bieguny'), wody = el('#wody');
  const swiatloMenu = el('#promienie');
  for (const menu of [pustynie, bieguny, wody, swiatloMenu]) {
    for (const opcja of menu.options) if (opcja.value && !cele[Number(opcja.value)]) opcja.disabled = true;
    menu.onchange = () => {
      miejsce = Number(menu.value);
      menu.selectedIndex = 0;
      menu.blur();
      const punkt = cele[miejsce];
      const sekundy = clamp(Math.abs(Math.log(wys / punkt.pulap)) * 0.52, 3.2, 6);
      if (menu === swiatloMenu) {
        czasDnia = punkt.pora;
        slonce();
        rodzaj.selectedIndex = 2;
        rodzaj.onchange();
        // Po dolocie wiatr przesuwa lukę od tej samej fazy. Zegar
        // fal, traw i filtra kamery płynie bez zmian.
        poczatekPogody = czas + sekundy;
      }
      lec(punkt.pulap, sekundy, punkt);
      if (menu === swiatloMenu) lot.dk += 0.42 * (1 - smooth(0.35, 1.45, kamera.aspect));
    };
  }
  suwak.oninput = () => { stop(); target = max * Math.exp(-log * suwak.value / 1000); };
  miejsca.forEach((b, i) => {
    b.onclick = () => {
      miejsce = i;
      if (i === 4) {
        const blisko = Math.abs(kat(lon - cele[i].lon)) + Math.abs(lat - cele[i].lat) < 0.0002;
        lec(100, wys < 1200 && blisko ? 1.6 : 6, cele[i]);
        return;
      }
      if (i === 3) {
        rodzaj.selectedIndex = 0;
        rodzaj.onchange();
        lec(2020000, wys < 100000 ? 5 : 2.8, cele[i]);
        return;
      }
      lec(wys < 100000 ? 48000 : wys, wys < 100000 ? 4 : 1.6, cele[i]);
    };
  });
  poziomy.forEach(b => {
    const i = Number(b.dataset.level);
    b.onclick = () => {
      if (i === 4 && !chmury) el('#cloud').click();
      const h = wysokosci[i];
      lec(h, clamp(Math.abs(Math.log(wys / h)) * 0.36, 0.75, 5), null, i === 4);
    };
  });
  canvas.oncontextmenu = e => e.preventDefault();
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    przybliz(clamp(e.deltaY * (e.deltaMode ? 0.066 : 0.0038), -1.5, 1.5));
    zakotwicz(e.clientX, e.clientY);
  }, { passive: false });
  const rozpietosc = () => {
    const [a, b] = dotyk.values();
    return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
  };
  canvas.onpointerdown = e => {
    canvas.setPointerCapture(e.pointerId);
    kotwica = null;
    dotyk.set(e.pointerId, { x: e.clientX, y: e.clientY, ruch: 0, obrot: e.button !== 0 || e.shiftKey });
    if (dotyk.size > 1) for (const k of dotyk.values()) k.ruch = 10;
  };
  canvas.onpointermove = e => {
    const k = dotyk.get(e.pointerId);
    if (!k) return;
    const dx = e.clientX - k.x, dy = e.clientY - k.y;
    const dystans = dotyk.size === 2 ? rozpietosc() : 0;
    k.x += dx; k.y += dy; k.ruch += Math.abs(dx) + Math.abs(dy);
    if (dotyk.size === 2) przybliz(Math.log(Math.max(1, dystans) / Math.max(1, rozpietosc())) * 2);
    else if (k.obrot) {
      stop();
      kurs -= dx * 0.005;
      pochylenie = clamp(pochylenie + dy * 0.22, -85, 100);
    } else {
      const krok = Math.max(12, wys) / innerHeight;
      przesun(-dx * krok, dy * krok);
    }
  };
  canvas.onpointerup = e => {
    const k = dotyk.get(e.pointerId);
    if (k && !k.obrot && k.ruch < 5) klik(e.clientX, e.clientY);
    dotyk.delete(e.pointerId);
  };
  canvas.onpointercancel = e => dotyk.delete(e.pointerId);
  addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.repeat || e.target instanceof HTMLSelectElement) return;
    klawisze.add(e.code);
    if (e.code === 'Space') { e.preventDefault(); ladowanie(); }
    if (e.code === 'KeyH') ukryj();
    if (e.code === 'KeyC') el('#cloud').click();
    if (e.code === 'KeyQ') jakosc.click();
    if (e.code === 'KeyK') ilosc.click();
    if (e.code === 'KeyR') relief.click();
    if (e.code === 'KeyB' && sdf) model.click();
    if (e.code === 'KeyF') el('[data-level="4"]').click();
    if (e.code === 'KeyV') {
      rodzaj.selectedIndex = (typChmur + 1) % POGODA.length;
      rodzaj.onchange();
    }
    if (e.code === 'KeyL') el('#light').click();
    if (e.code === 'Escape') { stop(); pochylenie = kadr = 0; }
  });
  addEventListener('keyup', e => klawisze.delete(e.code));
  addEventListener('blur', () => { klawisze.clear(); dotyk.clear(); });

  function krok(dt) {
    const speed = Math.max(10, wys * 0.43) * dt * (klawisze.has('ShiftLeft') ? 4 : 1);
    przesun((klawisze.has('KeyD') - klawisze.has('KeyA')) * speed, (klawisze.has('KeyW') - klawisze.has('KeyS')) * speed);
    if (lot) {
      const f = lot;
      const t = smooth(0, 1, f.t += dt / f.sekundy);
      if (f.slonceStart !== f.slonceCel) {
        deklinacja = mix(f.slonceStart, f.slonceCel, t);
        slonce();
      }
      const podnies = Math.max(f.a, f.b, Math.log(1 + R * Math.max(Math.abs(f.dlon), Math.abs(f.dlat)) * 0.48));
      let przelot = t;
      if (podnies > Math.max(f.a, f.b)) {
        // Najpierw nabierz wysokości. Przy ziemi nawet ułamek obrotu globu to wiele kilometrów.
        wys = Math.exp(t < 0.5 ? mix(f.a, podnies, smooth(0, 0.49, t)) : mix(podnies, f.b, smooth(0.51, 1, t)));
        przelot = smooth(0.32, 0.72, t);
      } else wys = Math.exp(mix(f.a, f.b, t));
      lon = kat(f.lon + f.dlon * przelot);
      lat = f.lat + f.dlat * przelot;
      kurs = f.kurs + f.dk * t;
      pochylenie = f.pochylenie * (1 - t);
      // Każdy kadr wygasa względem własnej wysokości. Przy zmianie
      // celu np. z oazy na suche drzewo kąt pozostaje ciągły.
      pulapPokazu = t < 0.5 ? f.pulapPokazu : target;
      kadr = t < 0.5 ? f.kadr * (1 - smooth(0, 0.5, t)) : f.kadrCel * smooth(0.5, 1, t);
      panorama = mix(f.panorama, f.widok, t);
      if (f.t >= 1) lot = null;
    } else {
      wys *= Math.exp(Math.log(target / wys) * (1 - Math.exp(-dt * 9)));
      if (Math.abs(target - wys) < 0.00001 * wys) wys = target;
    }
  }
  // Demo rysuje scenę raz na klatkę. Podczas odczytu puli nie zbieramy
  // następnych znaczników, więc jedno rozwiązanie obejmuje jeden render.
  let odczyt = false, gpuMs = null, gpuProbki = 0, promienieMs = 0;
  let odczytSdf = false;
  const czasSdf = { pole: null, swiatlo: null, probki: 0 };
  const odczytano = ms => {
    odczyt = false;
    if (Number.isFinite(ms) && ms > 0) { gpuMs = ms; gpuProbki++; }
  };
  const gpu = el('#gpu');
  let ostatniGpu = 0;
  let ostatniLon, ostatniaLat, ostatniaWys, ostatnieMiejsce, poprzedniLot, ostatniTilt;
  function klatka(ms) {
    requestAnimationFrame(klatka);
    if (!limiter.tick(ms)) return;
    const dt = Math.min(0.09, (ms - ostatni) / 1000);
    ostatni = ms;
    czas += dt;
    krok(dt);
    ustawKamere();
    trzymajPunkt();
    if (sdf) {
      if (mierz) renderer.backend.trackTimestamp = !odczytSdf && !odczyt;
      const rodzajPracy = sdf.krok.update(kontekstChmur);
      if (rodzajPracy && mierz && !odczytSdf && !odczyt) {
        odczytSdf = true;
        renderer.resolveTimestampsAsync('compute').then(wynik => {
          if (Number.isFinite(wynik) && wynik > 0) {
            czasSdf[rodzajPracy] = wynik;
            czasSdf.probki++;
          }
          odczytSdf = false;
        }, () => { odczytSdf = false; });
      }
    }
    // Odczyt SDF ma oddzielną statystykę. W tej samej puli znaczników
    // nie zaczynamy następnego pomiaru, dopóki poprzedni trwa.
    const pomiar = mierz && !odczyt && !odczytSdf;
    if (mierz) renderer.backend.trackTimestamp = pomiar;
    const liczonoSwiatlo = promienie.krok.update(kontekstChmur);
    if (ms - panel > 66 && !el('main').hidden && (lot || wys !== target || lon !== ostatniLon ||
      lat !== ostatniaLat || wys !== ostatniaWys || miejsce !== ostatnieMiejsce || poprzedniLot !== lot || ostatniTilt !== tilt)) {
      hud();
      panel = ms;
      ostatniLon = lon; ostatniaLat = lat; ostatniaWys = wys; ostatnieMiejsce = miejsce; poprzedniLot = lot; ostatniTilt = tilt;
    }
    renderer.render(scena, kamera);
    if (pomiar) {
      odczyt = true;
      Promise.all([renderer.resolveTimestampsAsync('render'),
        liczonoSwiatlo ? renderer.resolveTimestampsAsync('compute') : 0]).then(([render, mapa]) => {
        promienieMs = mapa || 0;
        odczytano(render + promienieMs);
      }, () => { odczyt = false; });
      if (gpuMs !== null && ms - ostatniGpu > 250 && !el('main').hidden) {
        gpu.textContent = 'GPU · ' + gpuMs.toFixed(2) + ' ms';
        ostatniGpu = ms;
      }
    }
  }
  el('main').hidden = false;
  el('#start').remove();
  hud();
  requestAnimationFrame(klatka);
  Object.assign(debug, { ready: true, cele, R, sample: (l, b) => probka(p, l, b),
    stats: () => ({ lon, lat, wys, kurs, tilt, chmury, typChmur, oszczedne, rzadkie, pasma, buki: !!buki, sdf: sdf?.stan(),
      czas: czasPogody ?? czas, gpuMs, gpuProbki, promienieMs, wagaSwiatla: promienie.waga.value,
      czasSdf: { ...czasSdf }, ...s }),
    view(h, i = 0, k = cele[i].kurs, tilt = 0) {
      stop(); wys = target = clamp(h, min, max); baza = kotwica = null;
      lon = cele[i].lon; lat = cele[i].lat; miejsce = i;
      deklinacja = lat < -0.7 ? -0.49 : 0.49;
      slonce();
      kurs = k; pochylenie = tilt; panorama = kadr = 0; panel = -100;
    },
    frames: n => new Promise(resolve => {
      function tick() { if (--n <= 0) resolve(); else requestAnimationFrame(tick); }
      requestAnimationFrame(tick);
    })
  });
}
start().catch(e => {
  debug.error = String(e.stack || e);
  console.error(e);
  komunikat(e.message);
});
