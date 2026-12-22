// ============================================================
// SCENY RADARU 3D (czyste — strona podglądu `radar3d-podglad.mjs` i testy `tests/radar3d*.test.mjs`).
//
// Sztuczny świat interfejsu idzie PRAWDZIWĄ drogą gry: encje (kształt `src/gra/interfejs/encje.js`) → `odswiezEnv` →
// `radarFeed.collect` → `RadarKokpitu` (śledzenie, zasięg, wejście wariantu). Każdy wariant radaru dostaje tę samą scenę.
// Układ gry: x na wschód, y w DÓŁ, z w górę. Kamera zablokowana gry patrzy na północ: `kamera: 0`.
// ============================================================
import { createRadarFeed } from '../../src/ui/radar/radarFeed.js';
import { utworzEnvRadaru, odswiezEnv } from '../../src/gra/interfejs/radar.js';
import { utworzTeren } from '../../src/gra/interfejs/terenRadaru.js';
import { SHIP_SENSOR_PROFILES } from '../../src/data/ships.js';

/** Losowanie powtarzalne (mulberry32). */
export function losowanie(ziarno) {
  let a = ziarno >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let nr = 0;
/** Encja interfejsu: strona 'gracz' | 'wrog' | 'sojusznik' | 'neutralny', typ jak w `encje.js`. */
export function encja(o) {
  const { x = 0, y = 0, z = 0, vx = 0, vy = 0, vz = 0, kat = 0, typ = 'freighter-large', strona = 'neutralny', nazwa = 'STATEK', dl = 420, sz = 120, ...reszta } = o;
  return {
    id: `okret-${++nr}`, klucz: `m${nr}`, nazwa, name: nazwa, type: typ, shipFrame: typ, strona, _ok: { id: nr },
    x, y, z, wys: z, pos: { x, y }, vel: { x: vx, y: vy }, vx, vy, vz, angle: kat, kurs: kat, radius: dl / 2, dlugosc: dl, szerokosc: sz,
    friendly: strona === 'gracz' || strona === 'sojusznik', isPirate: strona === 'wrog', wrogi: strona === 'wrog', playerOwned: strona === 'gracz',
    isCapitalShip: typ === 'battleship' || typ === 'supercapital' || typ === 'destroyer', isWreck: false, dead: false, dzialajacy: true,
    sensors: null, czesc: false, wysokosc3D: true, ...reszta
  };
}
const biegun = (r, deg) => ({ x: Math.cos(deg * Math.PI / 180) * r, y: -Math.sin(deg * Math.PI / 180) * r });   // deg: 0 = wschód, 90 = północ
const gracz = (o = {}) => encja({ strona: 'gracz', typ: 'supercapital', nazwa: 'ATLAS', dl: 1100, sz: 420, kat: -0.6, sensors: { ...SHIP_SENSOR_PROFILES.atlas_combat }, ...o });

/** Opisy scen: buduja świat; `kamera` — obrót świat → radar kamery gry [rad]. */
export const SCENY = {
  /** Bitwa: dwa pancerniki i niszczyciel wroga na różnych wysokościach, swoi obok, myśliwce, namiar na Bellatora. */
  bitwa(s) {
    s.opis = 'bitwa: wrogowie na różnych wysokościach, eskorta, myśliwce, namiar';
    s.sw.gracz = gracz({ vx: 180, vy: -120 });
    const cel = encja({ ...biegun(9200, 62), z: 640, typ: 'battleship', strona: 'wrog', nazwa: 'BELLATOR', vx: -90, vy: 60, dl: 620 });
    s.sw.npcs.push(cel,
      encja({ ...biegun(13800, 118), z: -820, typ: 'supercapital', strona: 'wrog', nazwa: 'IRON SKULL', vx: 40, vy: 80, dl: 900 }),
      encja({ ...biegun(7400, 8), z: 60, typ: 'destroyer', strona: 'wrog', nazwa: 'SCYTHE', vx: -140, vy: 20, dl: 260 }),
      encja({ ...biegun(16200, 200), z: -60, typ: 'frigate', strona: 'wrog', nazwa: 'GHARIAL', vx: 200, dl: 160 }),
      encja({ ...biegun(3600, 150), z: 210, typ: 'destroyer', strona: 'sojusznik', nazwa: 'HASTA', vx: 170, vy: -100, dl: 249 }),
      encja({ ...biegun(4300, 285), z: -180, typ: 'frigate', strona: 'sojusznik', nazwa: 'CUSTOS', vx: 180, vy: -110, dl: 154 }),
      encja({ ...biegun(15500, 320), z: 1500, strona: 'neutralny', nazwa: 'TN-L 14', vx: -60 }));
    const los = losowanie(7);
    for (let i = 0; i < 10; i++) {
      const p = biegun(6200 + los() * 2600, 55 + los() * 40);
      s.sw.maszyny.push(encja({ ...p, z: -400 + los() * 900, typ: 'fighter', strona: i < 6 ? 'wrog' : 'sojusznik', nazwa: 'MYŚLIWIEC', vx: 300 * (los() - 0.5), vy: 300 * (los() - 0.5), dl: 24, sz: 18, fighter: true }));
    }
    s.cel = cel;
  },
  /** Ruch przy ringu: 140 neutralnych w pasach, przemytnik jako cel fabuły, planeta i ring w podkładzie. */
  tlok(s) {
    s.opis = 'ruch przy ringu: 140 neutralnych kontaktów, przemytnik oznaczony przez misję';
    s.sw.gracz = gracz({ z: 150, kat: 0.3 });
    const los = losowanie(21);
    const cx = -352000, cy = 40000, R = Math.sqrt(cx * cx + cy * cy);
    s.teren.kule.push({ id: 'p21', nazwa: 'PLANETA 21', rodzaj: 'planeta', x: cx, y: cy, r: 235000 });
    s.teren.pierscienie.push({ id: 'terra-nova', nazwa: 'RING TERRA NOVY', x: cx, y: cy, rWew: R - 22100, rZew: R + 11800, kanal: { r: R, pol: 1540 } });
    const a0 = Math.atan2(-cy, -cx);
    for (let i = 0; i < 140; i++) {
      const pas = i % 5;
      const a = a0 + (los() - 0.5) * 0.1, r = R + (pas - 2) * 900 + (los() - 0.5) * 500;
      const kier = pas < 2 ? 1 : -1, v = 160 + los() * 180;
      s.sw.npcs.push(encja({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, z: (pas - 2) * 160 + (los() - 0.5) * 220, vx: -Math.sin(a) * v * kier, vy: Math.cos(a) * v * kier,
        typ: los() < 0.6 ? 'freighter-large' : 'transport', nazwa: `TN-L ${10 + i}`, dl: 200 + los() * 300 }));
    }
    const zly = encja({ ...biegun(6900, 75), z: -420, typ: 'freighter-large', nazwa: 'KOBOLD', vx: 260, vy: 40 });
    s.sw.npcs.push(zly);
    s.znaki.set('przemytnik', { entity: zly, label: 'PRZEMYTNIK' });
  },
  /** Skala wysokości: kontakty na tym samym okręgu, Δz ±60, ±200, ±600, ±1000, ±3000. */
  wysokosci(s) {
    s.opis = 'skala wysokości: Δz ±60, ±200, ±600, ±1000, ±3000 j.';
    s.sw.gracz = gracz({ kat: -Math.PI / 2 });
    const dz = [60, 200, 600, 1000, 3000];
    for (let i = 0; i < 5; i++) {
      s.sw.npcs.push(encja({ ...biegun(12500, 160 - i * 35), z: dz[i], typ: 'destroyer', strona: 'wrog', nazwa: `+${dz[i]}` }),
        encja({ ...biegun(7000, 165 - i * 37), z: -dz[i], typ: 'destroyer', strona: 'neutralny', nazwa: `-${dz[i]}` }));
    }
    s.sw.npcs.push(encja({ ...biegun(9000, 250), z: 0, typ: 'frigate', strona: 'sojusznik', nazwa: 'ROWNO' }));
  },
  /** Skan X w biegu: fala w połowie zasięgu, kontakty za nią błysnęły, przed nią czekają. */
  skan(s) {
    SCENY.bitwa(s);
    s.opis = 'skan X: fala w połowie zasięgu';
    s.skan = true;
  },
  /** Podkład: planeta z ringiem „Halo” obok, Słońce daleko, pas asteroid; obrócona kamera. */
  podklad(s) {
    s.opis = 'podkład: planeta, ring, Słońce i pas na zasięgu 60 km, kamera obrócona o 40°';
    s.kamera = 0.7;
    s.zasieg = 60000;
    s.sw.gracz = gracz();
    s.teren.kule.push({ id: 'earth', nazwa: 'ZIEMIA', rodzaj: 'planeta', x: 26000, y: -21000, r: 14000 },
      { id: 'sun', nazwa: 'SŁOŃCE', rodzaj: 'slonce', x: -420000, y: 90000, r: 380000 });
    s.teren.pierscienie.push({ id: 'halo-earth', nazwa: 'RING', x: 26000, y: -21000, rWew: 24500, rZew: 27800, kanal: null });
    s.teren.pasy.push({ id: 'main', nazwa: 'PAS ASTEROID', x: -420000, y: 90000, rWew: 462000, rZew: 520000 });
    s.podroz = { x: 260000, y: -180000, label: 'MARS' };
    s.sw.npcs.push(encja({ x: 9000, y: -8000, z: 300, strona: 'sojusznik', typ: 'destroyer', nazwa: 'HASTA' }),
      encja({ x: -30000, y: 12000, z: -900, strona: 'wrog', typ: 'battleship', nazwa: 'BELLATOR' }));
  },
  /** Cel fabuły i namiar poza zasięgiem: znaki na skraju. */
  poza(s) {
    s.opis = 'cel fabuły i namiar poza zasięgiem radaru';
    s.zasieg = 10000;
    s.sw.gracz = gracz();
    const cel = encja({ ...biegun(24000, 140), z: 500, typ: 'battleship', strona: 'wrog', nazwa: 'BELLATOR' });
    const zly = encja({ ...biegun(41000, 35), z: -900, nazwa: 'KOBOLD' });
    s.sw.npcs.push(cel, zly, encja({ ...biegun(5200, 80), z: 120, nazwa: 'TN-L 3' }));
    s.cel = cel;
    s.znaki.set('przemytnik', { entity: zly, label: 'PRZEMYTNIK' });
  },
  pusto(s) {
    s.opis = 'pusty radar';
    s.sw.gracz = gracz();
  }
};

/** Świat sceny: `krok(dt)` przesuwa encje, `feed()` zbiera wejście radaru, `podlacz(widok)` ustawia widok (okręt, podkład, znaki). */
export function zbudujScene(nazwa) {
  nr = 0;
  const s = {
    nazwa, opis: '', kamera: 0, zasieg: 20000, cel: null, skan: false, podroz: null, znaki: new Map(), teren: utworzTeren(),
    sw: { gracz: null, npcs: [], maszyny: [], czesci: [], wszystkie: [] }
  };
  SCENY[nazwa](s);
  const env = utworzEnvRadaru();
  env.storyTargets = s.znaki;
  const zbieracz = createRadarFeed();
  const we = { swiat: s.sw, skaner: { pingSerial: 0 }, namiar: { cel: s.cel, zablokowane: s.cel ? [s.cel] : [] }, zasieg: s.zasieg, pauza: false, napedCel: s.podroz, zasiegiBroni: null };
  s.we = we;
  s.feed = () => {
    const g = s.sw.gracz;
    g.pos.x = g.x; g.pos.y = g.y;   // zbieracz czyta pozycję okrętu z `pos` (w grze `encje.js` zmienia oba)
    return zbieracz.collect(odswiezEnv(env, we));
  };
  s.krok = (dt) => {
    for (const L of [s.sw.npcs, s.sw.maszyny]) for (const e of L) { e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt; }
    const g = s.sw.gracz;
    g.x += g.vx * dt; g.y += g.vy * dt;
  };
  s.impuls = () => { we.skaner.pingSerial++; };
  s.podlacz = (widok) => {
    widok.setRange(s.zasieg);
    widok.rangeShown = s.zasieg;
    widok.encja = s.sw.gracz;
    widok.znakiFabuly = s.znaki;
    widok.ustawTeren(s.teren);
  };
  return s;
}

/**
 * Doprowadza widok do stanu ustalonego: `sekundy` kroków śledzenia po 1/30 s. Scena ze skanem kończy w połowie fali.
 * teraz — zegar [ms] (obiekt { t }, rośnie).
 */
export function rozbieg(s, widok, zegar, sekundy = 8) {
  const dt = 1 / 30, n = Math.round(sekundy / dt);
  let feed = null;
  for (let i = 0; i < n; i++) {
    if (s.skan && i === n - 14) s.impuls();
    s.krok(dt);
    if (i % 3 === 0 || !feed) feed = s.feed();
    zegar.t += dt * 1000;
    widok.render(null, 0, 0, feed, { now: zegar.t });
  }
  return feed;
}
