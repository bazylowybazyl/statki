// Radar 3D kokpitu — część wspólna: kontrakt, wejście wariantu, orientacje, napisy, podkład (`src/ui/radar3d/`,
// `src/gra/interfejs/terenRadaru.js`). Warianty: `radar3dA.test.mjs`, `radar3dB.test.mjs`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RadarKokpitu } from '../src/ui/radar3d/widok.js';
import { CockpitRadar } from '../src/ui/radar/cockpitRadar.js';
import { KADR_KOPULY, blyskSkanu, brakiWariantu, czoloFali, doSwiata, pochylenieKamery, thetaKamery, ustawKadr, utworzWejscie, zRadaru } from '../src/ui/radar3d/kontrakt.js';
import { napisDz, nazwaSladu, opisSladu, utworzOpis } from '../src/ui/radar3d/napisy.js';
import { odswiezTeren, utworzTeren } from '../src/gra/interfejs/terenRadaru.js';
import { zbudujUklad } from '../src/gra/mapaUkladu.js';
import { bazaWolnej } from '../src/gra/kamera.js';
import { kuleSwiata } from '../src/gra/cialaNiebieskie.js';
import { wejscieStoczni } from '../src/gra/stocznia/stanStoczni.js';
import { PlotnoTestowe, widokSceny } from './helpers/radar3dKontrakt.mjs';
import { rozbieg, zbudujScene } from '../scripts/webgpu/radar3d-sceny.mjs';

/** Wariant zapisujący, z czym go wołano. */
const atrapa = () => ({ nazwa: 'atrapa', n: 0, kadry: 0, rysuj() { this.n++; }, wskaz: () => null, wskazania: () => [], zmianaKadru() { this.kadry++; } });

test('przestrzeń radaru: N-UP, dziób w górę, odwrotność', () => {
  const p = {}, q = {};
  // świat gry: y w dół — północ to −y; przy theta = 0 północ jest w głąb, wschód w prawo
  zRadaru(100, 0, 5, 1, 0, p);
  assert.deepEqual([p.X, p.Y + 0, p.Z], [100, 0, 5]);
  zRadaru(0, -100, 0, 1, 0, p);
  assert.deepEqual([p.X, p.Y], [0, 100]);
  for (const th of [0.3, -1.7, 2.9]) {
    const c = Math.cos(th), s = Math.sin(th);
    zRadaru(123, -45, 0, c, s, p);
    doSwiata(p.X, p.Y, c, s, q);
    assert.ok(Math.abs(q.x - 123) < 1e-9 && Math.abs(q.y + 45) < 1e-9);
  }
});

test('orientacja kamery: prawo ekranu gry = prawo radaru', () => {
  const p = {};
  for (const az of [0, 0.4, 1.9, -2.6, Math.PI]) {
    // prawo kamery w scenie (Y na północ); punkt w prawo od okrętu na ekranie → układ gry (y w dół)
    const prawo = [Math.cos(az), Math.sin(az), 0];
    const th = thetaKamery(prawo);
    zRadaru(prawo[0] * 500, -prawo[1] * 500, 0, Math.cos(th), Math.sin(th), p);
    assert.ok(Math.abs(p.X - 500) < 1e-6 && Math.abs(p.Y) < 1e-6, `az ${az}`);
    // kierunek „w głąb ekranu” (prawo obrócone o +90° w scenie) → przód radaru
    zRadaru(-prawo[1] * 500, -prawo[0] * 500, 0, Math.cos(th), Math.sin(th), p);
    assert.ok(Math.abs(p.Y - 500) < 1e-6 && Math.abs(p.X) < 1e-6, `przód, az ${az}`);
  }
  assert.equal(thetaKamery([0, 0, 1]), 0);
});

test('pochylenie kamery: od pionu do poziomu, z bazy kamery gry', () => {
  for (const kat of [0, 40, 75, 88]) {
    const b = bazaWolnej(33, kat, { prawo: [0, 0, 0], gora: [0, 0, 0], przod: [0, 0, 0] });
    assert.ok(Math.abs(pochylenieKamery(b.przod) - kat * Math.PI / 180) < 1e-9);
    assert.ok(Math.abs(thetaKamery(b.prawo) - 33 * Math.PI / 180) < 1e-9);
  }
});

test('kadr kopuły: koło, cięciwa, pas napisów, czcionka ≥ 10 px CSS', () => {
  const k = utworzWejscie().kadr;
  ustawKadr(k, 315, 173, 1);
  assert.ok(Math.abs(k.u - 315 / 236) < 1e-9);
  assert.ok(k.kolo.r > 157 && k.kolo.r < 158 && k.dol === 173 && k.gora > 30 && k.gora < 45);
  assert.ok(k.czcionka >= 10);
  ustawKadr(k, 197, 108, 1);
  assert.equal(k.czcionka, 10);
  ustawKadr(k, 394, 216, 2);
  assert.equal(k.czcionka, 20);
  assert.equal(KADR_KOPULY.szer, 2 * KADR_KOPULY.r);
});

test('fala i błysk skanu', () => {
  const o = {};
  assert.deepEqual(czoloFali({ active: false }, o), { r: 0, alfa: 0 });
  assert.deepEqual(czoloFali({ active: true, r: 5000, max: 90000, fade: 0 }, o), { r: 5000, alfa: 1 });
  czoloFali({ active: true, r: 95000, max: 90000, fade: 0.225 }, o);
  assert.equal(o.r, 90000);
  assert.ok(Math.abs(o.alfa - 0.5) < 1e-9);
  assert.equal(blyskSkanu({ pingT: 10 }, 10), 1);
  assert.equal(blyskSkanu({ pingT: 10 }, 9.9), 0);
  assert.equal(blyskSkanu({ pingT: 10 }, 10.8), 0);
});

test('kontrakt: braki wariantu', () => {
  assert.deepEqual(brakiWariantu(atrapa()), []);
  assert.deepEqual(brakiWariantu(null), ['brak obiektu']);
  assert.deepEqual(brakiWariantu({ nazwa: 'x', rysuj() {} }), ['wskaz()', 'wskazania()']);
});

test('napisy: nazwa nie zdradza nierozpoznanego, Δz jak w świecie, napis bez zmian = ten sam obiekt tekstu', () => {
  assert.equal(nazwaSladu({ classified: false, no: 7, name: 'KOBOLD', cls: 'TR' }), 'T07');
  assert.equal(nazwaSladu({ classified: false, no: 0, name: 'KOBOLD', cls: 'TR' }), 'KONTAKT');
  assert.equal(nazwaSladu({ classified: true, no: 7, name: 'KOBOLD', cls: 'TR' }), 'KOBOLD');
  assert.equal(napisDz(0.3), 'Δz 0');
  assert.equal(napisDz(63), 'Δz +63');
  assert.equal(napisDz(-394), 'Δz −390');
  assert.equal(napisDz(12340), 'Δz +12,3 km');
  const o = utworzOpis(), t = { sx: 3000, sy: 4000, sz: 200, classified: true, name: 'KOBOLD', no: 1 };
  opisSladu(o, t, { x: 0, y: 0, z: 0 });
  assert.equal(o.tekst, 'KOBOLD · 5 km · Δz +200');
  const przed = o.tekst;
  t.sx = 3001; t.sz = 201;
  opisSladu(o, t, { x: 0, y: 0, z: 0 });
  assert.equal(o.tekst, przed);
  t.sz = -1300;
  assert.equal(opisSladu(o, t, { x: 0, y: 0, z: 0 }).dz, 'Δz −1300');
});

test('podkład: Słońce, planety, ring Terra Novy z układu stoczni (scena → gra), pas asteroid', () => {
  const uklad = zbudujUklad({ ziarno: 1, orbity: 10 });
  const t = utworzTeren();
  const pas = { field: { regions: [
    { kind: 'ring', beltId: 'main', cx: 6e7, cy: 6e7, rInner: 2e7, rOuter: 3e7, fieldMul: 1, overlay: false },
    { kind: 'ring', beltId: 'nea', cx: 0, cy: 0, rInner: 1, rOuter: 2, fieldMul: 0, overlay: false },
    { kind: 'ring', beltId: 'plutinos', cx: 0, cy: 0, rInner: 1, rOuter: 2, fieldMul: 1, overlay: true },
    { kind: 'arc', beltId: 'greeks', fieldMul: 1 }
  ] } };
  const ring = { rim: 340000, srodekRingu: { x: 5e6, y: -7e6 }, droga: { orbita: { r: 350000 }, przekroj: { os: 10000, polKanalu: 1540, brzeg: 17780 } } };
  odswiezTeren(t, { kule: kuleSwiata(uklad), halo: null, pas, ring });
  assert.equal(t.kule.filter((k) => k.rodzaj === 'slonce').length, 1);
  assert.ok(t.kule.filter((k) => k.rodzaj === 'planeta').length >= 8);
  assert.equal(t.pierscienie.length, 1);
  const r = t.pierscienie[0];
  assert.deepEqual([r.id, r.x, r.y, r.kanal.r, r.kanal.pol], ['terra-nova', 5e6, 7e6, 350000, 1540]);
  assert.ok(r.rWew < 350000 && r.rZew > 350000);
  assert.deepEqual(t.pasy.map((p) => [p.id, p.rWew, p.rZew]), [['main', 2e7, 3e7]]);
  // odświeżenie nie tworzy nowych rekordów
  const kula = t.kule[0], pier = t.pierscienie[0];
  odswiezTeren(t, { kule: kuleSwiata(uklad), halo: null, pas, ring });
  assert.equal(t.kule[0], kula);
  assert.equal(t.pierscienie[0], pier);
  odswiezTeren(t, {});
  assert.deepEqual([t.kule.length, t.pierscienie.length, t.pasy.length], [0, 0, 0]);
});

test('widok: 2D idzie dawną drogą, wariant 3D rysuje klatka(), zły wariant wraca do 2D', () => {
  const w = new RadarKokpitu({ a: atrapa, zly: () => ({ nazwa: 'zly' }) });
  assert.ok(w instanceof CockpitRadar);
  assert.equal(w.obraz, null);
  assert.equal(w.orientLabel, 'H-UP');
  assert.match(w.ustawWariant('nieznany'), /nie ma wariantu/);
  assert.match(w.ustawWariant('zly'), /niezgodny z kontraktem/);
  assert.equal(w.wariant, '2d');
  assert.equal(w.ustawWariant('a'), '');
  assert.equal(w.orientLabel, 'KAMERA');
  w.ustawKadr(315, 173, 1);
  assert.equal(w.klatka({}, 0, 0), false, 'bez kroku śledzenia nie ma czego rysować');
  assert.equal(w.ustawWariant('2d'), '');
  assert.equal(w.orientLabel, 'H-UP');
});

test('widok: rysuje po kroku śledzenia, przy obrocie kamery i ruchu kursora; stojąc — nie', () => {
  const s = zbudujScene('bitwa'), w = new RadarKokpitu({ a: atrapa }), zegar = { t: 1000 };
  w.ustawWariant('a');
  s.podlacz(w);
  w.ustawKadr(315, 173, 1);
  const feed = rozbieg(s, w, zegar, 6);
  const kl = (kam) => w.klatka({}, zegar.t += 4, kam);
  assert.equal(kl(0), true, 'po kroku śledzenia');
  assert.equal(kl(0), false, 'nic się nie zmieniło');
  assert.equal(kl(0.0005), false, 'obrót poniżej 1/4 px na obwodzie');
  assert.equal(kl(0.02), true, 'kamera się obraca');
  w.setHover(100, 100);
  assert.equal(kl(0.02), true, 'kursor ruszył');
  assert.deepEqual(w.we.kursor, { x: 100, y: 100 });
  w.setHover(null, null);
  assert.equal(kl(0.02), true, 'kursor zszedł');
  assert.equal(kl(0.02), false);
  w.render(null, 0, 0, feed, { now: zegar.t });
  assert.equal(kl(0.02), true);
  // samo pochylenie kamery rusza tylko wariant, który z niego korzysta
  assert.equal(w.klatka({}, zegar.t += 4, 0.02, 1.1), false);
  w.obraz.zPochyleniem = true;
  assert.equal(w.klatka({}, zegar.t += 4, 0.02, 1.2), true);
  assert.equal(w.klatka({}, zegar.t += 4, 0.02, 1.2), false);
  // wejście wariantu
  const we = w.we;
  assert.equal(we.slady, w.tracker.list);
  assert.equal(we.cel.key, s.cel);
  assert.equal(we.okret.kurs, s.sw.gracz.angle);
  assert.equal(we.zasieg, 20000);
  assert.ok(we.slady.some((t) => t.sz > 500) && we.slady.some((t) => t.sz < -500), 'ślady niosą wysokość');
});

test('widok: orientacja KAMERA → H-UP → N-UP, przejście bez skoku, kurs własny w głąb', () => {
  const s = zbudujScene('bitwa'), w = new RadarKokpitu({ a: atrapa }), zegar = { t: 1000 };
  w.ustawWariant('a');
  w.orientacja = 'kamera';
  s.podlacz(w);
  w.ustawKadr(315, 173, 1);
  rozbieg(s, w, zegar, 1);
  const kl = () => { w.odswiez(); w.klatka({}, zegar.t += 16, 0.5); return w.we.theta; };
  assert.ok(Math.abs(kl() - 0.5) < 1e-9);
  w.toggleOrient();
  assert.equal(w.orientLabel, 'H-UP');
  assert.ok(Math.abs(kl() - 0.5) < 0.6, 'pierwsza klatka blisko dawnego kąta');
  for (let i = 0; i < 90; i++) kl();
  const p = {}, g = s.sw.gracz;
  zRadaru(Math.cos(g.angle), Math.sin(g.angle), 0, Math.cos(w.we.theta), Math.sin(w.we.theta), p);
  assert.ok(Math.abs(p.X) < 1e-6 && Math.abs(p.Y - 1) < 1e-6, 'dziób w głąb');
  w.toggleOrient();
  assert.equal(w.orientLabel, 'N-UP');
  for (let i = 0; i < 90; i++) kl();
  assert.ok(Math.abs(w.we.theta) < 1e-9);
  w.toggleOrient();
  assert.equal(w.orientLabel, 'KAMERA');
});

test('widok: cele fabuły także poza zasięgiem, fala zostaje na wysokości impulsu', () => {
  const s = zbudujScene('poza'), w = new RadarKokpitu({ a: atrapa }), zegar = { t: 1000 };
  w.ustawWariant('a');
  s.podlacz(w);
  w.ustawKadr(315, 173, 1);
  s.sw.gracz.z = 700;
  let feed = rozbieg(s, w, zegar, 3);
  const m = w.we.celeFabuly;
  assert.equal(m.length, 1);
  assert.equal(m[0].etykieta, 'PRZEMYTNIK');
  assert.ok(m[0].slad && m[0].slad.objective, 'cel fabuły ma ślad mimo zasięgu 10 km');
  s.impuls();
  feed = s.feed();
  w.render(null, 0, 0, feed, { now: zegar.t += 33 });
  s.sw.gracz.z = 1500;
  w.render(null, 0, 0, s.feed(), { now: zegar.t += 33 });
  assert.equal(w.we.falaZ, 700);
  assert.equal(w.we.okret.z, 1500);
  assert.ok(w.we.fala.active && w.we.fala.r > 0);
  // punkt fabuły bez okrętu: znak bez śladu
  s.znaki.clear();
  s.znaki.set('p', { entity: { x: 1000, y: 2000 }, label: 'SKRYTKA' });
  w.render(null, 0, 0, s.feed(), { now: zegar.t += 33 });
  assert.equal(w.we.celeFabuly.length, 1);
  assert.equal(w.we.celeFabuly[0].slad, null);
  assert.deepEqual([w.we.celeFabuly[0].x, w.we.celeFabuly[0].z], [1000, 0]);
});

test('czyste moduły radaru 3D: bez three, okna gry i losowości rozgrywki', () => {
  for (const f of ['src/ui/radar3d/kontrakt.js', 'src/ui/radar3d/napisy.js', 'src/ui/radar3d/widok.js', 'src/ui/radar3d/a/radarA.js', 'src/ui/radar3d/a/rzut.js',
    'src/ui/radar3d/b/radarB.js', 'src/gra/interfejs/terenRadaru.js']) {
    const kod = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
    assert.doesNotMatch(kod, /from 'three|window\.|Math\.random|getContext\('webg/, f);
  }
});

test('widok na scenie: stan pośredni dla narzędzi', () => {
  const { we } = widokSceny(atrapa, 'tlok');
  assert.ok(we.slady.length > 120, `ślady: ${we.slady.length}`);
  assert.ok(new PlotnoTestowe().zle.length === 0);
});
