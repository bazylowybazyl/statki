import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { MIEJSCA_PLANET } from '../src/data/miejscaPlanet.js';
import { CIALA_LOTU, KRES, ORBITA, osieGlobu } from '../src/game/planeta21/uklad.js';
import { planMiast } from '../src/game/planeta21/ziemiaMiasta.js';
import { szum3D } from '../src/game/planeta21/pole.js';
import { warstwyZiemi, SZER, WYS } from '../src/game/planeta21/ziemiaDane.js';
import { PLANETY_LOTU, miejsceLotu, ustawDobe } from '../src/gra/planeta21/planetyLotu.js';
import { CZAS_SKANU, CZAS_ODCZYTU, krokSkanuPlanety, naOrbicie, namierzMiejsce, przedHoryzontem, rozpocznijSkanPlanety } from '../src/gra/interfejs/skanPlanety.js';
import { ZYCIE_WYNIKU } from '../src/gra/interfejs/skaner.js';
import { falaNaGlobie } from '../src/gra/interfejs/falaPlanety.js';
import { miejscePodMysza, ustawStrefeSkanu } from '../src/gra/interfejs/polkule.js';
import { celStrzalki, kierunkiMiejsc } from '../src/gra/interfejs/czujkaPlanety.js';
import { utworzCelownik } from '../src/gra/interfejs/celownik.js';

function planeta(id = 'earth') {
  const k = { id, nazwa: PLANETY_LOTU[id]?.nazwa || 'Planeta 21', R: CIALA_LOTU[id]?.R || 6000000,
    x: 230000000, y: -135000000, atm: ORBITA, ...PLANETY_LOTU[id]?.cialo };
  ustawDobe(k, { x: 0, y: 0 });
  return k;
}
const gracz = (k, h = k.atm) => ({ x: k.x, y: k.y, z: k.R + h });

test('X na orbicie liczy odległość 3D od środka, odrzuca wrak, grunt i daleki kosmos', () => {
  const k = planeta(), g = gracz(k);
  assert.equal(rozpocznijSkanPlanety(null, g, 0), null);
  assert.equal(rozpocznijSkanPlanety({ ...k, id: 'nieznana' }, g, 0), null);
  assert.ok(naOrbicie(k, g));
  assert.ok(!naOrbicie(k, { ...g, isWreck: true }));
  assert.ok(!naOrbicie(k, gracz(k, k.atm - 1)));
  assert.ok(naOrbicie(k, gracz(k, 2 * k.R - 1)));
  assert.equal(krokSkanuPlanety(rozpocznijSkanPlanety(k, g, 0), gracz(k, 2 * k.R), 1), null);
});

test('fala odkrywa punkty w chwili przejścia przez ich szerokość, pauza, ponowienie i koniec wyniku', () => {
  const k = planeta(), g = gracz(k), s = rozpocznijSkanPlanety(k, g, 0);
  for (const [i, p] of s.punkty.entries()) {
    krokSkanuPlanety(s, g, p.od - 0.0001);
    assert.equal(s.odkryte, i);
    krokSkanuPlanety(s, g, p.od);
    assert.equal(s.odkryte, i + 1);
    assert.ok(Math.abs(-Math.cos(s.postep * Math.PI) - p.y) < 1e-10);
    krokSkanuPlanety(s, g, p.od);
    assert.equal(s.odkryte, i + 1);
  }
  const drugi = rozpocznijSkanPlanety(k, g, 5);
  assert.equal(drugi.odkryte, 0);
  krokSkanuPlanety(drugi, g, 5 + CZAS_SKANU + 1);
  assert.equal(drugi.postep, 1);
  assert.equal(drugi.odkryte, drugi.punkty.length);
  krokSkanuPlanety(drugi, g, 5 + CZAS_SKANU + ZYCIE_WYNIKU);
  assert.equal(drugi.alfa, 0);
  drugi.czujka = true;
  assert.equal(krokSkanuPlanety(drugi, g, 21).alfa, 1, 'PPM przywołuje ostatni wynik bez X');
});

test('punkty na globie zgadzają się z miejscem lotu także po obrocie olbrzymów, na półkulach nie nachodzą na siebie', () => {
  for (const id of [...Object.keys(PLANETY_LOTU), 'planeta21']) {
    const k = planeta(id), s = rozpocznijSkanPlanety(k, gracz(k), 0);
    assert.ok(s?.punkty.length, id);
    for (const [i, p] of s.punkty.entries()) {
      const { E, N } = p.zrodlo, m = [];
      osieGlobu(...miejsceLotu(k, [E, N]), m);
      assert.ok(p.opis && p.nazwa && p.x ** 2 + p.y ** 2 <= 1, id);
      assert.ok(p.kierunek.every((x, j) => Math.abs(x - m[6 + j]) < 1e-10), p.nazwa);
      for (const q of s.punkty.slice(0, i)) {
        if (p.polkula === q.polkula) assert.ok(Math.hypot(p.x - q.x, p.y - q.y) > 0.21, p.nazwa);
      }
    }
  }
});

test('PPM prowadzi do sygnału, niski przelot odczytuje go bez drugiego X, odlot czyści wynik', () => {
  const k = planeta(), wysoko = gracz(k, KRES + 1), nisko = gracz(k, KRES);
  const s = rozpocznijSkanPlanety(k, wysoko, 0), p = s.punkty.find(q => q.typ === 'sygnal');
  namierzMiejsce(s, p);
  assert.equal(s.cel, null, 'brak namiaru przed falą');
  krokSkanuPlanety(s, wysoko, CZAS_SKANU);
  namierzMiejsce(s, p);
  krokSkanuPlanety(s, wysoko, 31);
  assert.equal(s.alfa, 0);
  assert.equal(s.cel.nazwa, 'Nieznany sygnał');
  assert.equal(s.odczyt, 0);
  krokSkanuPlanety(s, nisko, 31.7);
  assert.ok(s.odczyt > 0 && s.odczyt < 1);
  krokSkanuPlanety(s, wysoko, 32);
  assert.equal(s.odczyt, 0);
  krokSkanuPlanety(s, nisko, 32 + CZAS_ODCZYTU + 0.01);
  assert.equal(s.cel.nazwa, p.zrodlo.nazwa);
  assert.equal(s.cel.typ, 'schron');
  namierzMiejsce(s, p);
  assert.equal(s.cel, null);
  assert.equal(krokSkanuPlanety(s, gracz(k, 0), 35), null);
});

test('za horyzontem strzałka prowadzi po łuku, numer półkuli i wiersz mają pierwszeństwo', () => {
  const k = planeta(), g = gracz(k), s = rozpocznijSkanPlanety(k, g, 0);
  const E = { W: 1920, H: 1080, u: 1 }, r = {}, v = { kam: { cam: { prawo: [1, 0, 0], gora: [0, 1, 0] } },
    project(x, y, out) { Object.assign(out, { x: 960, y: 540, depth: 1 }); } };
  krokSkanuPlanety(s, g, 5);
  ustawStrefeSkanu(r, E, s);
  kierunkiMiejsc(s, v, g, E);
  const p = s.punkty.find(a => a.kierunek[2] < 0);
  assert.ok(p.odl > Math.PI * k.R / 2);
  assert.equal(celStrzalki(s, s.cx + 180 * p.dx, s.cy + 180 * p.dy, E.u), p);
  assert.equal(celStrzalki(s, s.cx, s.cy, E.u), null);
  const q = s.punkty.find(a => a !== p), x = r.x0 + 276 * q.polkula;
  assert.equal(miejscePodMysza(s, r, E, x + 138 + 117 * q.x, r.y0 + 180 + 117 * q.y), q);
  s.nad = miejscePodMysza(s, r, E, x + 70, r.y0 + 350 + 44 * q.wiersz);
  assert.equal(celStrzalki(s, s.cx + 180 * p.dx, s.cy + 180 * p.dy, E.u), q);
});

test('Ziemia ma ruiny na czynnych polach Żniwiarzy, sól i lód na odpowiednich warstwach mapy lotu', () => {
  const plik = new URL('../public/assets/planety/solar/earth/earth_lot.bin', import.meta.url);
  const d = warstwyZiemi(gunzipSync(readFileSync(plik)).buffer), k = planeta();
  const plan = planMiast({ ...k, w: SZER, h: WYS, noise: szum3D(21), zabudowa: d.zabudowa });
  const ruiny = MIEJSCA_PLANET.earth.filter(p => p.typ === 'ruiny');
  assert.ok(ruiny.length);
  for (const { E, N, nazwa } of ruiny) {
    const [lon, lat] = miejsceLotu(k, [E, N]), { ri, rj } = plan.rejon(lon, lat), f = plan.poleZniwne(ri, rj);
    assert.ok(f?.maszyn >= 2 && Math.abs(f.lon - lon) < 2e-7 && Math.abs(f.lat - lat) < 2e-7, nazwa);
  }
  for (const [nazwa, warstwa] of [['Sól', d.sol], ['Lód', d.lod]]) {
    const { E, N } = MIEJSCA_PLANET.earth.find(p => p.nazwa === nazwa);
    assert.ok(warstwa[Math.floor((N + 90) * WYS / 180) * SZER + Math.floor((E + 180) * SZER / 360)] > 200, nazwa);
  }
});

test('siatka gaśnie w sekundę za falą, a przywołanie wyników przez PPM jej nie wznawia', () => {
  const k = planeta(), s = rozpocznijSkanPlanety(k, gracz(k), 0), oko = { x: k.x + 1.1 * k.R, y: -k.y, z: 0 };
  const noop = () => {}, g = { save: noop, restore: noop, beginPath: noop, moveTo: noop, lineTo: noop, stroke: noop };
  assert.ok(!przedHoryzontem(s, oko, [-1, 0, 0]));
  assert.ok(!przedHoryzontem(s, oko, [0.8, 0.6, 0]));
  let ile = 0, poludnie = false;
  const v = { kam: { cam: { position: oko } }, W: 1920, H: 1080, projectScene(x, y, z, out) {
    assert.ok(Math.abs(Math.hypot(x - k.x, y + k.y, z) - s.R) < 1e-5);
    assert.ok((x - k.x) / s.R >= 1 / 1.1 - 1e-10);
    const szer = ((x - k.x) * s.baza[3] + (y + k.y) * s.baza[4] + z * s.baza[5]) / s.R;
    assert.ok(szer >= Math.cos(s.postep * Math.PI) - 1e-10);
    assert.ok(szer <= Math.cos((s.wiek - 1) / CZAS_SKANU * Math.PI) + 1e-10);
    if (szer < -0.01) poludnie = true;
    out.depth = 1; ile++;
  } };
  krokSkanuPlanety(s, gracz(k), CZAS_SKANU / 2);
  falaNaGlobie(g, { u: 1 }, v, s);
  assert.ok(ile > 1);
  assert.ok(!poludnie);
  assert.ok(s.pasy > 1 && s.slad[0].alfa > s.slad[s.pasy - 1].alfa);
  krokSkanuPlanety(s, gracz(k), CZAS_SKANU / 2 + 0.1);
  falaNaGlobie(g, { u: 1 }, v, s);
  assert.ok(poludnie);
  krokSkanuPlanety(s, gracz(k), CZAS_SKANU + 0.5);
  assert.ok(s.pasy > 0 && s.slad[0].alfa < 0.5, 'ostatnie pasy gasną przy biegunie');
  ile = 0;
  for (const czas of [CZAS_SKANU + 1, CZAS_SKANU + ZYCIE_WYNIKU + 3]) {
    s.czujka = czas > CZAS_SKANU + ZYCIE_WYNIKU;
    krokSkanuPlanety(s, gracz(k), czas);
    assert.equal(s.alfa, 1);
    assert.equal(s.odkryte, s.punkty.length);
    assert.equal(s.pasy, 0);
    falaNaGlobie(g, { u: 1 }, v, s);
    assert.equal(ile, 0);
  }
});

test('opis celownika omija podgląd półkul, po skanie odzyskuje miejsce', () => {
  const k = planeta(), E = { W: 1920, H: 1080, u: 1 }, panel = {}, c = utworzCelownik();
  const mysz = { x: 1152, y: 388, n: 0 }, g = { measureText: () => ({ width: 140 }) };
  ustawStrefeSkanu(panel, E, rozpocznijSkanPlanety(k, gracz(k), 0));
  assert.ok(c.uloz(g, E, mysz, panel).x1 < panel.x0);
  assert.ok(c.lewo);
  ustawStrefeSkanu(panel, E, null);
  assert.equal(panel.x1, 0);
  c.uloz(g, E, mysz);
  assert.ok(!c.lewo);
});
