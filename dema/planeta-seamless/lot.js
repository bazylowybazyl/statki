import * as THREE from 'three/webgpu';
import { Core3D } from '../../src/3d/core3d.js';
import { compileAsyncNaCelu } from '../../src/3d/rozgrzewka.js';
import { describePlanet } from '../../src/3d/planetGen/planetGenSpec.js';
import { PlanetGenBaker } from '../../src/3d/planetGen/planetGenBaker.js';
import { TAU, clamp, mix, smooth, przygotujPole, probka } from './pole.js';
import { POGODA } from './chmury.js';
import { scenaPlanety } from './planeta.js';

const el = s => document.querySelector(s);
const canvas = el('canvas'), suwak = el('input'), przycisk = el('#lot');
const miejsca = [...document.querySelectorAll('[data-site]')], poziomy = [...document.querySelectorAll('[data-level]')];
const debug = window.__seamless = { ready: false };
const stopien = Math.PI / 180;
const kat = x => Math.atan2(Math.sin(x), Math.cos(x));
const maksLat = Math.PI / 2 - 1e-6;
const komunikat = s => { el('#start p').textContent = s; };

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
  return miejsca;
}

async function start() {
  Core3D.submitBatching = false;
  Core3D.init(canvas);
  if (!await Core3D.ready) throw Error('Ta przeglądarka nie udostępnia WebGPU.');
  const renderer = Core3D.renderer;
  renderer.autoClear = true;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.backend.trackTimestamp = false;
  komunikat('Wyznaczanie pasm górskich i dorzeczy…');
  const baker = new PlanetGenBaker(renderer);
  await baker.compile(['terran']);
  const spec = describePlanet({ type: 'terran', seed: 21 });
  const [baked] = await baker.bakeSystem([spec], { size: 2048, drainSize: 2048, cities: false });
  const R = spec.rKm * 1000;
  const p = przygotujPole(baked.drainage, R, 21);
  baked.dispose();
  baker.dispose();
  komunikat('Przygotowywanie lotu…');
  const cele = punkty(p);
  const { scena, ustaw } = scenaPlanety(p);
  const kamera = new THREE.PerspectiveCamera(51, 1, 0.2, 9 * R);
  const s = {}, swiatlo = new THREE.Vector3(), kier = new THREE.Vector3(), cel = new THREE.Vector3();
  const ray = new THREE.Raycaster(), mysz = new THREE.Vector2();
  const min = 2, max = 4.8 * R;
  // Na ekranie pionowym średnica widocznej tarczy ma się mieścić w szerokości.
  const start = () => {
    const tan = Math.tan(kamera.fov * stopien * 0.5) * kamera.aspect * 0.86;
    return Math.min(max, R * Math.max(2.12, Math.sqrt(1 + 1 / (tan * tan)) - 1));
  };
  let lon = cele[0].lon, lat = cele[0].lat, kurs = 0, pochylenie = 0, tilt = 0;
  let wys, target, lot, miejsce = 0, chmury = 1, typChmur = 0, pora = 0;
  let panorama = 0, pulap = 1;
  let czas = 0, ostatni = 0, panel = -1;
  const log = Math.log(max / min);
  const doSuwaka = h => 1000 * Math.log(max / h) / log;
  const klawisze = new Set(), dotyk = new Map();
  const wysokosci = [0, 95000, 1150, min, 6750];
  function rozmiar() {
    renderer.setPixelRatio(Math.min(1.5, devicePixelRatio));
    renderer.setSize(innerWidth, innerHeight, false);
    kamera.aspect = innerWidth / Math.max(1, innerHeight);
    if (!lot && wys === wysokosci[0] && target === wys) wys = target = start();
    wysokosci[0] = start();
    kamera.updateProjectionMatrix();
  }
  rozmiar();
  wys = target = start();
  addEventListener('resize', rozmiar);
  function slonce() {
    const a = cele[0].lon + 1.24 + pora, b = 0.49;
    swiatlo.set(-Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b));
  }
  slonce();

  function ustawKamere() {
    probka(p, lon, lat, s);
    wysokosci[4] = Math.max(850, 6750 - s.h);
    const auto = 87 - 20 * smooth(2, 8, Math.log(wys)) - 67 * smooth(6.7, 11.6, Math.log(wys));
    const widok = panorama * (1 - smooth(0, 1.8, Math.abs(Math.log(wys / pulap))));
    tilt = clamp(pochylenie + mix(auto, 79, widok), -12, 104) * stopien;
    kamera.position.set(0, 0, wys);
    kamera.near = Math.min(wys * 0.085, 350000);
    kamera.updateProjectionMatrix();
    kamera.up.set(Math.sin(kurs) * Math.cos(tilt), Math.cos(kurs) * Math.cos(tilt), Math.sin(tilt));
    kier.set(Math.sin(kurs) * Math.sin(tilt), Math.cos(kurs) * Math.sin(tilt), -Math.cos(tilt));
    cel.copy(kier).multiplyScalar(wys);
    cel.z += wys;
    kamera.lookAt(cel);
    kamera.updateMatrixWorld();
    ustaw(lon, lat, wys, s, swiatlo, czas, chmury, typChmur);
  }
  ustawKamere();
  Core3D.warmup.add({ name: 'Planeta 21 — powierzchnia i atmosfera', objects: () => scena.children, phase: 'loading' });
  await compileAsyncNaCelu(renderer, scena, kamera);

  const fmt = new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 1 });
  function hud() {
    el('#alt').innerHTML = fmt.format(wys >= 1000 ? wys / 1000 : wys) + '<span> ' + (wys >= 1000 ? 'km' : 'm') + '</span>';
    const precyzja = wys < 1000 ? 5 : 4;
    el('#geo').textContent = (Math.abs(lat) / stopien).toFixed(precyzja) + '°' + (lat >= 0 ? 'N' : 'S') + '  ·  '
      + (Math.abs(kat(lon)) / stopien).toFixed(precyzja) + '°' + (kat(lon) >= 0 ? 'E' : 'W');
    const rodzaj = s.teren <= 0 ? 'Ocean' : s.brt < 0 ? 'Rzeka' : s.h < 18 ? 'Wybrzeże'
      : s.h > 1800 ? 'Góry' : s[1] < 0.1 ? 'Tundra' : s[2] < 0.2 ? 'Pustynia' : s[2] < 0.38 ? 'Step' : 'Ląd';
    el('#teren').textContent = rodzaj + ' · ' + fmt.format(Math.round(s.h)) + ' m n.p.m.';
    if (!suwak.matches(':active')) suwak.value = doSuwaka(wys);
    przycisk.textContent = lot ? 'Ⅱ  Zatrzymaj' : wys < 10 ? '↑  Na orbitę' : '↓  Ląduj';
    // Krzyżyk pokazuje pion pod kamerą również na początku pochylania widoku.
    const odchylenie = Math.tan(tilt) / Math.tan(kamera.fov * stopien * 0.5);
    el('#cel').style.opacity = Math.abs(odchylenie) > 0.7 ? 0 : 1;
    el('#cel').style.top = (50 + 50 * odchylenie) + '%';
    miejsca.forEach((b, i) => b.setAttribute('aria-pressed', String(miejsce === i)));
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
    lot = { t: 0, sekundy, panorama, widok: Number(wChmurach), a: Math.log(wys), b: Math.log(h), lon, lat, kurs, pochylenie,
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
    miejsce = -1;
    const c = Math.cos(kurs), a = Math.sin(kurs);
    lat = clamp(lat + (y * c - x * a) / R, -maksLat, maksLat);
    lon = kat(lon + (x * c + y * a) / (R * Math.max(0.001, Math.cos(lat))));
  }
  function klik(x, y) {
    mysz.set(2 * x / innerWidth - 1, 1 - 2 * y / innerHeight);
    ray.setFromCamera(mysz, kamera);
    const d = ray.ray.direction;
    let r = R + s.h, l, b;
    // Iteracja promienia do sfery o lokalnej wysokości w punkcie trafienia.
    const z = R + s.h + wys, traf = {};
    for (let i = 0; i < 6; i++) {
      const delta = r * r - z * z * (1 - d.z * d.z);
      if (d.z > 0 || delta < 0) return;
      const t = -z * d.z - Math.sqrt(delta);
      if (t <= 0) return;
      const dx = t * d.x, dy = t * d.y, dz = z + t * d.z;
      const bok = dz * Math.cos(lat) - dy * Math.sin(lat);
      l = kat(lon + Math.atan2(dx, bok));
      b = Math.asin(clamp((dy * Math.cos(lat) + dz * Math.sin(lat)) / r, -1, 1));
      r = R + probka(p, l, b, traf).h;
    }
    miejsce = -1;
    lec(wys, 0.8, { lon: l, lat: b, kurs });
  }
  function ukryj() {
    el('main').hidden = !el('main').hidden;
    el('#back').hidden = !el('main').hidden;
  }
  el('#back').onclick = el('#hide').onclick = ukryj;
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
  const pory = [0, 0.31, 0.49, 0.79, 1.57, 2.36, 3.14, 3.39, 3.64, 3.93, 4.71, 5.5];
  let czasDnia = 0;
  el('#light').onclick = () => {
    czasDnia = (czasDnia + 1) % pory.length;
    pora = pory[czasDnia];
    slonce();
  };
  przycisk.onclick = ladowanie;
  suwak.oninput = () => { stop(); target = max * Math.exp(-log * suwak.value / 1000); };
  miejsca.forEach((b, i) => {
    b.onclick = () => {
      miejsce = i;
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
  }, { passive: false });
  const rozpietosc = () => {
    const [a, b] = dotyk.values();
    return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
  };
  canvas.onpointerdown = e => {
    canvas.setPointerCapture(e.pointerId);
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
    if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
    klawisze.add(e.code);
    if (e.code === 'Space') { e.preventDefault(); ladowanie(); }
    if (e.code === 'KeyH') ukryj();
    if (e.code === 'KeyC') el('#cloud').click();
    if (e.code === 'KeyF') el('[data-level="4"]').click();
    if (e.code === 'KeyV') {
      rodzaj.selectedIndex = (typChmur + 1) % POGODA.length;
      rodzaj.onchange();
    }
    if (e.code === 'KeyL') el('#light').click();
    if (e.code === 'Escape') { stop(); pochylenie = 0; }
  });
  addEventListener('keyup', e => klawisze.delete(e.code));
  addEventListener('blur', () => { klawisze.clear(); dotyk.clear(); });

  function krok(dt) {
    const speed = Math.max(10, wys * 0.43) * dt * (klawisze.has('ShiftLeft') ? 4 : 1);
    przesun((klawisze.has('KeyD') - klawisze.has('KeyA')) * speed, (klawisze.has('KeyW') - klawisze.has('KeyS')) * speed);
    if (lot) {
      const f = lot;
      const t = smooth(0, 1, f.t += dt / f.sekundy);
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
      panorama = mix(f.panorama, f.widok, t);
      if (f.t >= 1) lot = null;
    } else {
      wys *= Math.exp(Math.log(target / wys) * (1 - Math.exp(-dt * 9)));
      if (Math.abs(target - wys) < 0.00001 * wys) wys = target;
    }
  }
  let ostatniLon, ostatniaLat, ostatniaWys, ostatnieMiejsce, poprzedniLot, ostatniTilt;
  function klatka(ms) {
    const dt = Math.min(0.09, (ms - ostatni) / 1000);
    ostatni = ms;
    czas += dt;
    krok(dt);
    ustawKamere();
    if (ms - panel > 66 && !el('main').hidden && (lot || wys !== target || lon !== ostatniLon ||
      lat !== ostatniaLat || wys !== ostatniaWys || miejsce !== ostatnieMiejsce || poprzedniLot !== lot || ostatniTilt !== tilt)) {
      hud();
      panel = ms;
      ostatniLon = lon; ostatniaLat = lat; ostatniaWys = wys; ostatnieMiejsce = miejsce; poprzedniLot = lot; ostatniTilt = tilt;
    }
    renderer.render(scena, kamera);
    requestAnimationFrame(klatka);
  }
  el('main').hidden = false;
  el('#start').remove();
  hud();
  requestAnimationFrame(klatka);
  Object.assign(debug, { ready: true, cele, R, sample: (l, b) => probka(p, l, b),
    stats: () => ({ lon, lat, wys, kurs, tilt, chmury, typChmur, ...s }),
    view(h, i = 0, k = cele[i].kurs, tilt = 0) {
      stop(); wys = target = clamp(h, min, max);
      lon = cele[i].lon; lat = cele[i].lat; miejsce = i;
      kurs = k; pochylenie = tilt; panorama = 0; panel = -100;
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
