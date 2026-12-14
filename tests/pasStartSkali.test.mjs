// Start pasa przy skali układu ×10 (decyzja użytkownika 2026-12-14): kopia pola przejmuje szczyty pól z pola gry
// (bez drugiego wspinania po szumie) bit w bit; okna cienia pól odłożone do tła dają te same liczby co liczone od razu
// (×1 i ×10), kolumny idą od kąta gracza, gotowe kolumny zgłaszają się obrazowi (`zmianySwiatla`) — warstwy skał
// odświeżają słońce wczytanych skał, a obraz pasa mapę pola; singleton świata pasa trzyma skalę.
import test from 'node:test';
import assert from 'node:assert/strict';
import { zbudujUklad, ZIARNO_STARTU } from '../src/gra/mapaUkladu.js';
import { createBeltWorld, getBeltWorld } from '../src/game/beltWorld.js';
import { AsteroidBeltField } from '../src/game/asteroidBeltField.js';
import { FieldSunOcclusion } from '../src/game/asteroidFieldLight.js';

const swiat = (N = 1) => {
  const uklad = zbudujUklad(ZIARNO_STARTU, { orbity: N });
  return { uklad, bw: createBeltWorld({ planets: uklad.planets, sun: uklad.SUN, auToWorld: uklad.auInWorldUnits }) };
};
const RZADKA = { dTheta: 1 / 40, sectorColumns: 8 };            // rzadka siatka — test w ułamku sekundy
const zegarKawalkow = () => { let t = 0; return () => (t += 1000); };   // każde wywołanie: dokładnie jeden kawałek

test('szczyty pól: kopia pola przejmuje położenia z pola gry — ten sam wynik co własne liczenie', () => {
  const { bw } = swiat(1);
  bw.familyPeaks();
  const kopia = bw.createFieldReplica();
  assert.ok(kopia._famPeaks, 'kopia ma szczyty z operacji');
  const wlasne = new AsteroidBeltField(bw.fieldArgs).familyPeaks();
  assert.ok(wlasne.length > 10);
  assert.deepEqual(kopia._famPeaks, wlasne);
  // operacja niesie położenia, nie null (kopie nie liczą drugi raz)
  const op = bw._fieldOps.find((e) => e[0] === 'peaks');
  assert.ok(op[1] instanceof Float64Array && op[1].length === wlasne.length * 2);
});

async function wTleRownaOdRazu(N, sektory = null) {
  const { bw } = swiat(N);
  const od = new FieldSunOcclusion(bw.field, RZADKA);
  const odl = new FieldSunOcclusion(bw.field, RZADKA);
  assert.ok(od.windows.length >= 2, 'pas główny i Kuiper w osobnych oknach');
  await od.precomputeAll();
  await odl.precomputeAll({ odlozOknaOd: 1 });
  assert.equal(odl.deferredPending, true);
  const w1 = odl.windows[1];
  // przed dokończeniem: okno Kuipera jasne (T = 1), pas główny już jak w pełnym
  const s0 = odl._sectors.get(0).data, p0 = od._sectors.get(0).data;
  assert.equal(s0[w1.row0 + 3], 1);
  assert.equal(s0[5], p0[5]);
  // zegar, który już minął budżet: każde wywołanie i tak robi jeden kawałek (128 wierszy)
  const zegar = zegarKawalkow();
  const n0 = odl.stats.deferredSamples;
  assert.equal(odl.krokOdlozonych(1, zegar), false);
  assert.equal(odl.stats.deferredSamples - n0, Math.min(128, w1.rows));
  let k = 0;
  while (!odl.krokOdlozonych(1, zegar)) if (++k > 1e7) throw new Error('nie kończy');
  assert.equal(odl.deferredPending, false);
  assert.equal(odl.wersjaSwiatla, odl.columns, 'każda kolumna zgłoszona raz');
  let maxRoz = 0;
  for (const i of sektory || od._sectors.keys()) {
    const a = od._sectors.get(i).data, b = odl._sectors.get(i).data;
    for (let j = 0; j < a.length; j++) maxRoz = Math.max(maxRoz, Math.abs(a[j] - b[j]));
  }
  assert.ok(maxRoz < 1e-6, `×${N}: różnica ${maxRoz}`);
  assert.equal(odl.krokOdlozonych(1, zegar), true, 'po końcu — nic nie robi');
}

test('cień pól ×1: okna odłożone do tła = liczone od razu; budżet — co najmniej kawałek na wywołanie', () => wTleRownaOdRazu(1));

test('cień pól ×10: okna odłożone do tła = liczone od razu (sektor 0 i ostatni)', async () => {
  const { bw } = swiat(10);
  const n = new FieldSunOcclusion(bw.field, RZADKA).sectorCount;
  await wTleRownaOdRazu(10, [0, n - 1]);
});

test('cień pól w tle: kolumny od kąta gracza; zmianySwiatla — kadr przy graczu tak, po drugiej stronie Słońca nie', async () => {
  const { bw, uklad } = swiat(10);
  const occ = new FieldSunOcclusion(bw.field, RZADKA);
  await occ.precomputeAll({ odlozOknaOd: 1 });
  const S = uklad.SUN, w1 = occ.windows[1];
  const rK = w1.r0 + (w1.rows >> 1) * occ.config.dr;           // środek okna Kuipera
  const kat = 2.1;
  const gx = S.x + Math.cos(kat) * rK, gy = S.y + Math.sin(kat) * rK;
  const kadr = 150000;
  const zegar = zegarKawalkow();
  let wywolan = 0;
  while (occ.wersjaSwiatla < 1) { occ.krokOdlozonych(1, zegar, gx, gy); wywolan++; }
  assert.equal(occ._kolejnosc[0], occ._kolumnaPunktu(gx, gy), 'pierwsza gotowa kolumna — pod graczem');
  let kawalkow = 0;
  for (let wi = 1; wi < occ.windows.length; wi++) kawalkow += Math.ceil(occ.windows[wi].rows / 128);
  assert.equal(wywolan, kawalkow, 'kolumna = jej kawałki, bez innej pracy');
  assert.equal(occ.zmianySwiatla(0, gx - kadr, gy - kadr, gx + kadr, gy + kadr), true, 'kadr przy graczu');
  const ox = S.x - Math.cos(kat) * rK, oy = S.y - Math.sin(kat) * rK;
  assert.equal(occ.zmianySwiatla(0, ox - kadr, oy - kadr, ox + kadr, oy + kadr), false, 'druga strona Słońca');
  assert.equal(occ.zmianySwiatla(0, S.x - kadr, S.y - kadr, S.x + kadr, S.y + kadr), false, 'przy Słońcu (poza oknem)');
  assert.equal(occ.zmianySwiatla(occ.wersjaSwiatla, gx - kadr, gy - kadr, gx + kadr, gy + kadr), false, 'bez nowych kolumn');
  // następne kolumny — sąsiedzi kolumny gracza (na zmianę w obie strony)
  while (occ.wersjaSwiatla < 3) occ.krokOdlozonych(1, zegar, gx, gy);
  const c0 = occ._kolumnaPunktu(gx, gy), n = occ.columns;
  assert.deepEqual([...occ._kolejnosc.slice(0, 3)], [c0, (c0 + 1) % n, (c0 - 1 + n) % n]);
  // gracz skacze: bieżąca kolumna dokańcza się, następna — pod nowym miejscem
  const hx = S.x + Math.cos(kat + 2) * rK, hy = S.y + Math.sin(kat + 2) * rK;
  while (occ.wersjaSwiatla < 4) occ.krokOdlozonych(1, zegar, hx, hy);
  assert.equal(occ._kolejnosc[3], occ._kolumnaPunktu(hx, hy), 'po skoku — kolumna pod nowym miejscem');
  while (!occ.krokOdlozonych(1, zegar, hx, hy));
  assert.equal(new Set(occ._kolejnosc).size, n, 'każda kolumna dokładnie raz');
});

test('obraz: warstwa skał odświeża słońce wczytanych skał tylko przy zmianie w swoim kadrze; obraz pasa — mapę pola', async () => {
  const { RockLayer, ROCK_INSTANCE_FLOATS: F } = await import('../src/3d/asteroids/rockLayers.js');
  const { AsteroidBelt, SWIATLO_CO_KLATEK } = await import('../src/3d/asteroids/asteroidBelt.js');
  let zmiana = true;
  const occ = { wersjaSwiatla: 3, deferredPending: true, zmianySwiatla: () => zmiana };
  const data = new Float32Array(2 * F).fill(0.5);
  const warstwa = Object.assign(Object.create(RockLayer.prototype), {
    _kadr: [0, 0, 10, 10], _version: 0, sunTz: null, sunT: (x) => x / 100,
    octaves: [{ count: 2, slotRock: [{ x: 10, y: 0 }, { x: 70, y: 0 }], data }]
  });
  assert.equal(warstwa.odswiezSlonce(occ, 0), true);
  assert.ok(Math.abs(data[19] - 0.1) < 1e-6 && Math.abs(data[F + 19] - 0.7) < 1e-6);
  assert.equal(warstwa._version, 1, 'instancje do wysyłki');
  zmiana = false; data[19] = 0.5;
  assert.equal(warstwa.odswiezSlonce(occ, 0), false);
  assert.equal(data[19], 0.5, 'zmiana poza kadrem — skały bez zmian');
  // obraz pasa: co SWIATLO_CO_KLATEK klatek (w trakcie liczenia), na końcu od razu; mapa pola przy zmianie w jej prostokącie
  zmiana = true;
  let odswiezen = 0, map = 0;
  const pas = Object.assign(Object.create(AsteroidBelt.prototype), {
    world: { occlusion: occ }, _swiatloSeen: 0, _swiatloKlatki: 0,
    layers: [{ odswiezSlonce: () => { odswiezen++; return true; } }],
    fieldMap: { valid: true, rect: { x0: 0, y0: 0, w: 1, h: 1 }, invalidate: () => { map++; } }
  });
  for (let i = 1; i < SWIATLO_CO_KLATEK; i++) pas._odswiezSwiatlo(0, 0);
  assert.equal(odswiezen, 0, 'w trakcie liczenia — nie co klatkę');
  pas._odswiezSwiatlo(0, 0);
  assert.deepEqual([odswiezen, map, pas._swiatloSeen], [1, 1, 3]);
  pas._odswiezSwiatlo(0, 0);
  assert.equal(odswiezen, 1, 'bez nowych kolumn — nic');
  occ.wersjaSwiatla = 4; occ.deferredPending = false;
  pas._odswiezSwiatlo(0, 0);
  assert.equal(odswiezen, 2, 'koniec liczenia — od razu');
  // bez `occlusion` świata (worker renderu) — nic
  const pasW = Object.assign(Object.create(AsteroidBelt.prototype), { world: {}, _swiatloSeen: 0, _swiatloKlatki: 0, layers: [] });
  pasW._odswiezSwiatlo(0, 0);
});

test('świat pasa: singleton z kluczem skali — ×1, potem ×10 w jednym procesie daje okna ×10', () => {
  const a = swiat(1).bw;
  const b = swiat(10).bw;
  assert.notEqual(a, b);
  assert.equal(getBeltWorld(), b);
  assert.ok(Math.abs(b.au / a.au - 10) < 1e-9);
  assert.ok(b.occlusion.windows[0].r0 > a.occlusion.windows[0].r0 * 9, 'okna cienia ze skali ×10');
  assert.equal(swiat(10).bw, b, 'ta sama skala — ten sam świat');
});
