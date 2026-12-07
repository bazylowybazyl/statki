// Lot Bellatora nad miastem (dema/miasto-lot/): model lotu jak gracz w grze + oś pionowa, dane gniazd i dysz modelu,
// poziomy szczegółów. Czyste moduły — bez GPU, bez zegara ściany (kroki stałe).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  utworzLot, wejscieLotu, krokLotu, prowadzLot, pozaLotu, przeniesLot, KROK_LOTU, PION, STRUGA_LOTU
} from '../dema/miasto-lot/lot.js';
import { GNIAZDA_BELLATORA, DYSZE_BELLATORA, PUDLO_BELLATORA, KLASA_WIEZ_BELLATORA } from '../dema/miasto-lot/gniazda.js';
import { poziomBellatora, PROGI_LOD } from '../dema/miasto-lot/bellator.js';
import { SHIP_FLIGHT_SPECS } from '../src/data/shipFlightSpecs.js';
import { BOOST_DRIVE } from '../src/data/driveModes.js';
import { MASTER_WEAPONS } from '../src/data/weapons.js';
import { WEAPON3D_FAMILY, weapon3DScale } from '../src/3d/ships3d/weapons/weapons3D.js';

// tabela lotu gracza w Bellatorze (napęd gry: wpis kadłuba + domyślne klasy, np. `reverseSpeedFrac`)
const SPEC = utworzLot().spec;
test('napęd dema = tabela lotu Bellatora z gry', () => {
  const T = SHIP_FLIGHT_SPECS.terran_battleship;
  for (const k of ['maxSpeed', 'accel', 'decel', 'strafeAccel', 'reverseAccel', 'turnRate', 'turnAccel']) assert.equal(SPEC[k], T[k], k);
  assert.ok(SPEC.reverseSpeedFrac > 0 && SPEC.reverseSpeedFrac < 1);
});
const DEG = Math.PI / 180;

function lec(s, w, sekundy) {
  const n = Math.round(sekundy / KROK_LOTU);
  for (let i = 0; i < n; i++) krokLotu(s, w);
  return s;
}
const vNaprzod = (s) => s.vx * Math.cos(s.kurs) + s.vy * Math.sin(s.kurs);

test('W: rozpęd do limitu bojowego tabeli gry, nie wyżej; dopalacz do limitu dopalacza i powrót regulatorem', () => {
  const s = utworzLot({ x: 0, y: 0 });
  const w = wejscieLotu();
  w.naprzod = true;
  lec(s, w, 1);
  assert.ok(s.predkosc > 150 && s.predkosc < SPEC.maxSpeed, `po 1 s: ${s.predkosc}`);
  lec(s, w, 6);
  assert.ok(Math.abs(s.predkosc - SPEC.maxSpeed) < 0.5, `limit bojowy: ${s.predkosc}`);
  w.dopalacz = true;
  lec(s, w, 6);
  const limitDopalacza = SPEC.maxSpeed * BOOST_DRIVE.boostMul;
  assert.ok(Math.abs(s.predkosc - limitDopalacza) < 1, `limit dopalacza: ${s.predkosc} (≈ ${limitDopalacza})`);
  w.dopalacz = false;
  lec(s, w, 3);
  assert.ok(Math.abs(s.predkosc - SPEC.maxSpeed) < 0.5, `po dopalaczu regulator wraca do limitu: ${s.predkosc}`);
  // dziobem na północ (kurs π/2): ruch wzdłuż +y
  assert.ok(s.y > 0 && Math.abs(s.x) < 1e-6);
});

test('S: hamulec tabelowy do zatrzymania, potem wsteczny do ułamka limitu; W + S — sam hamulec', () => {
  const s = utworzLot();
  const w = wejscieLotu();
  w.naprzod = true;
  lec(s, w, 5);
  w.naprzod = false;
  w.wstecz = true;
  let kroki = 0;
  while (!s.wsteczny && kroki < 600) { krokLotu(s, w); kroki++; }
  const t = kroki * KROK_LOTU;
  // 643 → 22 j/s przy 400 j/s² (plus opór) ≈ 1,55 s
  assert.ok(t > 1.3 && t < 1.7, `zatrzymanie w ${t} s`);
  lec(s, w, 8);
  const wstecz = -vNaprzod(s);
  assert.ok(Math.abs(wstecz - SPEC.maxSpeed * SPEC.reverseSpeedFrac) < 3, `wsteczny ${wstecz}`);
  // W + S: oś ciągu 0 — okręt hamuje, nie przyspiesza
  const s2 = utworzLot();
  const w2 = wejscieLotu();
  w2.naprzod = true;
  lec(s2, w2, 5);
  w2.wstecz = true;
  const v0 = s2.predkosc;
  lec(s2, w2, 0.5);
  assert.ok(s2.predkosc < v0 - 150, `W + S hamuje: ${v0} → ${s2.predkosc}`);
  assert.equal(s2.ciagGlowny, 0);
});

test('A / D: obrót z tabeli (prędkość i przyspieszenie), puszczony ster gasi obrót', () => {
  const s = utworzLot();
  const w = wejscieLotu();
  w.lewo = true;
  lec(s, w, 0.5);
  assert.ok(Math.abs(s.omega - SPEC.turnAccel * DEG * 0.5) < 1e-6, `przyspieszenie kątowe: ${s.omega / DEG}°/s po 0,5 s`);
  lec(s, w, 3);
  assert.ok(Math.abs(s.omega - SPEC.turnRate * DEG) < 1e-9, `limit obrotu: ${s.omega / DEG}°/s`);
  w.lewo = false;
  let kroki = 0;
  while (s.omega !== 0 && kroki < 600) { krokLotu(s, w); kroki++; }
  const t = kroki * KROK_LOTU;
  assert.ok(t <= SPEC.turnRate / SPEC.turnAccel + 2 * KROK_LOTU, `obrót gaśnie w ${t} s`);
  // D w prawo — kurs maleje
  const s2 = utworzLot();
  const w2 = wejscieLotu();
  w2.prawo = true;
  lec(s2, w2, 1);
  assert.ok(s2.kurs < Math.PI / 2);
});

test('Q / E: ciąg boczny z tabeli w stronę burty', () => {
  const s = utworzLot();     // dziobem na północ: lewa burta = zachód (−x)
  const w = wejscieLotu();
  w.bokL = true;
  lec(s, w, 1);
  assert.ok(s.vx < -SPEC.strafeAccel * 0.9 && s.vx > -SPEC.strafeAccel * 1.01, `lewa burta: vx ${s.vx}`);
});

test('Spacja / C: dysze pionowe, utrzymanie wysokości po puszczeniu, granice wysokości', () => {
  const s = utworzLot({ z: 500 });
  const w = wejscieLotu();
  w.gora = true;
  lec(s, w, 3);
  assert.equal(s.vz, PION.maks);
  w.gora = false;
  lec(s, w, 2);
  assert.equal(s.vz, 0);
  const z = s.z;
  lec(s, w, 3);
  assert.equal(s.z, z, 'puszczone Spacja / C — wysokość stoi');
  w.dol = true;
  lec(s, w, 30);
  assert.equal(s.z, PION.minZ);
  w.dol = false;
  w.gora = true;
  lec(s, w, 30);
  assert.equal(s.z, PION.maxZ);
  assert.ok(utworzLot({ z: 99999 }).z === PION.maxZ && utworzLot({ z: -5 }).z === PION.minZ);
});

test('zegar kroków: 60 kroków na sekundę, klatka przycięta, poza obrazu między krokami', () => {
  const s = utworzLot();
  const w = wejscieLotu();
  const zegar = { zapas: 0 };
  for (let i = 0; i < 240; i++) prowadzLot(s, w, 1 / 240, zegar);   // 1 s przy 240 Hz obrazu
  assert.equal(s.kroki, 60);
  prowadzLot(s, w, 5, zegar);                                       // przestój: najwyżej 0,25 s
  assert.equal(s.kroki, 75);
  w.naprzod = true;
  const a = prowadzLot(s, w, 1 / 30 + 0.5 / 60, zegar);
  assert.ok(a > 0 && a < 1);
  const p = pozaLotu(s, 0.5, {});
  assert.ok(p.y > s.p.y && p.y < s.y, 'poza w połowie między krokami');
  assert.ok(p.struga >= STRUGA_LOTU.jalowy && p.struga <= STRUGA_LOTU.dopalacz);
  przeniesLot(s, 100, -200);
  assert.equal(s.x, 100); assert.equal(s.y, -200); assert.equal(s.predkosc, s.predkosc);
  assert.equal(s.vx, 0); assert.equal(s.vy, 0);
  const q = pozaLotu(s, 0.3, {});
  assert.equal(q.x, 100); assert.equal(q.y, -200);
});

test('powtarzalność: te same klawisze → ten sam stan', () => {
  const przebieg = () => {
    const s = utworzLot({ x: 10, y: 20 });
    const w = wejscieLotu();
    for (let i = 0; i < 900; i++) {
      w.naprzod = i < 400; w.lewo = i > 100 && i < 300; w.dopalacz = i > 200 && i < 350; w.wstecz = i > 600; w.gora = i > 50 && i < 120;
      krokLotu(s, w);
    }
    return [s.x, s.y, s.z, s.kurs, s.vx, s.vy, s.vz, s.omega, s.przechyl, s.pochyl, s.struga];
  };
  assert.deepEqual(przebieg(), przebieg());
  for (const v of przebieg()) assert.ok(Number.isFinite(v));
});

test('gniazda Bellatora: broń z wieżą 3D, skala klasy L = barbety modelu, pozycje w kadłubie; dysze na rufie', () => {
  assert.equal(GNIAZDA_BELLATORA.length, 21);
  const ids = new Set();
  for (const g of GNIAZDA_BELLATORA) {
    assert.ok(!ids.has(g.id), `id ${g.id}`); ids.add(g.id);
    assert.ok(MASTER_WEAPONS[g.bron], `broń ${g.bron}`);
    assert.ok(WEAPON3D_FAMILY[g.bron], `wieża 3D dla ${g.bron}`);
    for (let k = 0; k < 3; k++) {
      const v = [g.x, g.y, g.z][k];
      assert.ok(v > PUDLO_BELLATORA.min[k] && v < PUDLO_BELLATORA.max[k], `${g.id} w pudle modelu`);
    }
  }
  // skale raportu eksportu Blendera (barbety modelu): Tempest Mk II 0,6688, Helios PD 0,4301, Grad 0,736, Cruise 0,5484
  const skala = (id) => +weapon3DScale(MASTER_WEAPONS[id], KLASA_WIEZ_BELLATORA).toFixed(4);
  assert.equal(skala('railgun_mk2'), 0.6688);
  assert.equal(skala('laser_pd_mk1'), 0.4301);
  assert.equal(skala('grad_launcher'), 0.736);
  assert.equal(skala('missile_rack'), 0.5484);
  assert.equal(DYSZE_BELLATORA.length, 4);
  for (const d of DYSZE_BELLATORA) {
    assert.ok(d.x < PUDLO_BELLATORA.min[0] + 30, 'wylot na rufie');
    assert.ok(d.r > 10 && d.r < 30);
  }
});

test('poziomy szczegółów Bellatora: progi z histerezą, pełna geometria dopiero po wczytaniu', () => {
  const P = PROGI_LOD;
  assert.equal(poziomBellatora(P.pelny + 1), 0);
  assert.equal(poziomBellatora(P.pelny - 1), 1);
  assert.equal(poziomBellatora(P.lod0 - 1), 2);
  assert.equal(poziomBellatora(P.lod1 - 1), 3);
  // histereza: z bliższego poziomu schodzi dopiero pod progiem × (1 − h)
  assert.equal(poziomBellatora(P.pelny * (1 - P.histereza) + 1, 0), 0);
  assert.equal(poziomBellatora(P.pelny * (1 - P.histereza) - 1, 0), 1);
  assert.equal(poziomBellatora(P.lod0 * (1 - P.histereza) + 1, 1), 1);
  assert.equal(poziomBellatora(P.lod0 * (1 - P.histereza) - 1, 1), 2);
  // w górę bez histerezy
  assert.equal(poziomBellatora(P.lod0 + 1, 2), 1);
  assert.equal(poziomBellatora(P.pelny + 1, 3, false), 1, 'bez pliku pełnego — LOD0');
});
