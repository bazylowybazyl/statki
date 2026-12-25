// Radar 3D kokpitu — wejście obrazu, widok (rytm rysowania, orientacje, cele fabuły), napisy, podkład, klej gry
// (`src/ui/radar3d/`, `src/gra/interfejs/radar3d.js`, `terenRadaru.js`). Obraz: `radar3dObraz.test.mjs`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RadarKokpitu } from '../src/ui/radar3d/widok.js';
import { CockpitRadar } from '../src/ui/radar/cockpitRadar.js';
import { BARWY_RADARU, SZYBA, blyskSkanu, czoloFali, thetaKamery, ustawKadr, utworzWejscie, zPunktu, zRadaru } from '../src/ui/radar3d/wejscie.js';
import { napisDz, nazwaSladu, opisSladu, utworzOpis } from '../src/ui/radar3d/napisy.js';
import { rzutuj, ustawRzut } from '../src/ui/radar3d/rzut.js';
import { odswiezTeren, utworzTeren } from '../src/gra/interfejs/terenRadaru.js';
import { zbudujUklad } from '../src/gra/mapaUkladu.js';
import { bazaWolnej } from '../src/gra/kamera.js';
import { kuleSwiata } from '../src/gra/cialaNiebieskie.js';
import { encja, rozbieg, zbudujScene } from '../scripts/webgpu/radar3d-sceny.mjs';
import { PlotnoCiche, PlotnoTestowe, radarGry } from './helpers/radar3dScena.mjs';

/** Obraz zapisujący, ile razy go wołano. */
const atrapa = () => ({ n: 0, kadry: 0, rysuj() { this.n++; }, wskaz: () => null, wskazania: () => [], zmianaKadru() { this.kadry++; } });

test('przestrzeń radaru: północ w głąb, obrót zachowuje odległości i strony', () => {
  const p = {}, q = {};
  // świat gry: y w dół — północ to −y; przy theta = 0 północ jest w głąb, wschód w prawo
  zRadaru(100, 0, 5, 1, 0, p);
  assert.deepEqual([p.X, p.Y + 0, p.Z], [100, 0, 5]);
  zRadaru(0, -100, 0, 1, 0, p);
  assert.deepEqual([p.X, p.Y], [0, 100]);
  for (const th of [0.3, -1.7, 2.9]) {
    const c = Math.cos(th), s = Math.sin(th);
    zRadaru(123, -45, 0, c, s, p);
    zRadaru(45, 123, 0, c, s, q);   // ten sam punkt obrócony w świecie o 90° w prawo (y w dół)
    assert.ok(Math.abs(Math.hypot(p.X, p.Y) - Math.hypot(123, 45)) < 1e-9);
    assert.ok(Math.abs(q.X - p.Y) < 1e-9 && Math.abs(q.Y + p.X) < 1e-9, 'w prawo zostaje w prawo');
  }
});

test('orientacja kamery: prawo ekranu gry = prawo radaru, także z bazy kamery gry przy każdym pochyleniu', () => {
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
  for (const kat of [0, 40, 75, 88]) {
    const b = bazaWolnej(33, kat, { prawo: [0, 0, 0], gora: [0, 0, 0], przod: [0, 0, 0] });
    assert.ok(Math.abs(thetaKamery(b.prawo) - 33 * Math.PI / 180) < 1e-9, `kąt ${kat}`);
  }
});

test('kadr szyby wieżyczki: trapez, środek dysku, czcionka ≥ 10 px CSS', () => {
  const k = utworzWejscie().kadr;
  ustawKadr(k, 629, 248, 1);
  assert.ok(Math.abs(k.u - 629 / SZYBA.szer * SZYBA.u) < 1e-9 && k.srodek.x === 314.5 && k.dol === 248);
  assert.ok(k.szyba.gora < k.szyba.zlam && k.szyba.zlam < k.szyba.dol && k.szyba.dol <= 314.6 && k.szyba.y < k.srodek.y);
  assert.ok(k.czcionka > 18 && k.czcionka < 19);
  ustawKadr(k, 300, 118, 1);
  assert.equal(k.czcionka, 10);
  ustawKadr(k, 600, 236, 2);
  assert.equal(k.czcionka, 20);
});

test('piksel radaru → miejsce w świecie (upuszczenie okrętu na radar) odwraca rysunek w każdym obrocie', () => {
  const we = utworzWejscie(), p = { X: 0, Y: 0, Z: 0 }, q = { x: 0, y: 0, s: 1 }, o = { x: 0, y: 0 };
  ustawKadr(we.kadr, 629, 248, 1); we.zasieg = 20000; we.okret.x = 5e6; we.okret.y = -3e6;
  for (const theta of [0, 0.7, -2.4, 3.1]) for (const [dx, dy] of [[3000, -9000], [-12000, 4000], [0, 15000]]) {
    we.theta = theta; zRadaru(dx / we.zasieg, dy / we.zasieg, 0, Math.cos(theta), Math.sin(theta), p);
    rzutuj(ustawRzut(we.kadr), p.X, p.Y, 0, q); const w = zPunktu(we, q.x, q.y, o);
    assert.ok(w && Math.abs(w.x - we.okret.x - dx) < 1e-3 && Math.abs(w.y - we.okret.y - dy) < 1e-3, `${theta}: ${dx}, ${dy}`);
  }
  assert.equal(zPunktu(we, 2, 2, o), null, 'poza dyskiem');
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

test('napisy: nazwa nie zdradza nierozpoznanego, różnica wysokości słowem, napis bez zmian = ten sam obiekt tekstu', () => {
  assert.equal(nazwaSladu({ classified: false, no: 7, name: 'KOBOLD', cls: 'TR' }), 'T07');
  assert.equal(nazwaSladu({ classified: false, no: 0, name: 'KOBOLD', cls: 'TR' }), 'Kontakt');
  assert.equal(nazwaSladu({ classified: true, no: 7, name: 'KOBOLD', cls: 'TR' }), 'KOBOLD');
  assert.equal(napisDz(0.3), '');
  assert.equal(napisDz(63), '63 m wyżej');
  assert.equal(napisDz(-394), '390 m niżej');
  assert.equal(napisDz(12340), '12,3 km wyżej');
  const o = utworzOpis(), t = { sx: 3000, sy: 4000, sz: 200, classified: true, name: 'KOBOLD', no: 1 }, okret = { x: 0, y: 0, z: 0 };
  opisSladu(o, t, okret);
  assert.deepEqual([o.nazwa, o.liczby], ['KOBOLD', '5 km, 200 m wyżej']);
  t.sx = 3001; t.sz = 201;
  opisSladu(o, t, okret);
  assert.equal(o.liczby, '5 km, 200 m wyżej');
  t.sz = -1300;
  assert.match(opisSladu(o, t, okret).liczby, /, 1300 m niżej$/);
  t.classified = false;
  assert.equal(opisSladu(o, t, okret).nazwa, 'T01');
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

test('widok: rysuje po kroku śledzenia, przy obrocie kamery i ruchu kursora; stojąc — nie', () => {
  const s = zbudujScene('bitwa'), obraz = atrapa(), w = new RadarKokpitu(obraz), zegar = { t: 1000 };
  assert.ok(w instanceof CockpitRadar, 'śledzenie i zasięg z tarczy 2D');
  s.podlacz(w);
  w.ustawKadr(315, 173, 1);
  assert.equal(obraz.kadry, 1, 'obraz wie o nowym rozmiarze');
  const kl = (kam) => w.klatka({}, zegar.t += 4, kam);
  assert.equal(kl(0), false, 'bez kroku śledzenia nie ma czego rysować');
  const feed = rozbieg(s, w, zegar, 6);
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
  w.odswiez();
  assert.equal(kl(0.02), true, 'powrót z ukrycia');
  // wejście obrazu
  const we = w.we;
  assert.equal(we.slady, w.tracker.list);
  assert.ok(we.slady.some((t) => t.locked && t.key === s.cel), 'namierzony w śladach');
  assert.equal(we.okret.kurs, s.sw.gracz.angle);
  assert.equal(we.zasieg, 20000);
  assert.ok(we.slady.some((t) => t.sz > 500) && we.slady.some((t) => t.sz < -500), 'ślady niosą wysokość');
});

test('widok: orientacja jak kamera → dziób w górę → północ w górę, przejście bez skoku, kurs własny w głąb', () => {
  const s = zbudujScene('bitwa'), w = new RadarKokpitu(atrapa()), zegar = { t: 1000 };
  assert.equal(w.orientLabel, '', 'domyślnie jak kamera gry');
  s.podlacz(w);
  w.ustawKadr(315, 173, 1);
  rozbieg(s, w, zegar, 1);
  const kl = () => { w.odswiez(); w.klatka({}, zegar.t += 16, 0.5); return w.we.theta; };
  assert.ok(Math.abs(kl() - 0.5) < 1e-9);
  w.toggleOrient();
  assert.equal(w.orientLabel, 'dziób w górę');
  assert.ok(Math.abs(kl() - 0.5) < 0.6, 'pierwsza klatka blisko dawnego kąta');
  for (let i = 0; i < 90; i++) kl();
  const p = {}, g = s.sw.gracz;
  zRadaru(Math.cos(g.angle), Math.sin(g.angle), 0, Math.cos(w.we.theta), Math.sin(w.we.theta), p);
  assert.ok(Math.abs(p.X) < 1e-6 && Math.abs(p.Y - 1) < 1e-6, 'dziób w głąb');
  w.toggleOrient();
  assert.equal(w.orientLabel, 'północ w górę');
  for (let i = 0; i < 90; i++) kl();
  assert.ok(Math.abs(w.we.theta) < 1e-9);
  w.toggleOrient();
  assert.equal(w.orientLabel, '');
});

test('widok: cele fabuły także poza zasięgiem i bez okrętu, fala skanu, wysokość własnego okrętu', () => {
  const s = zbudujScene('poza'), w = new RadarKokpitu(atrapa()), zegar = { t: 1000 };
  s.podlacz(w);
  w.ustawKadr(315, 173, 1);
  rozbieg(s, w, zegar, 3);
  const m = w.we.celeFabuly;
  assert.equal(m.length, 1);
  assert.equal(m[0].etykieta, 'PRZEMYTNIK');
  assert.ok(m[0].slad && m[0].slad.objective, 'cel fabuły ma ślad mimo zasięgu 10 km');
  s.impuls();
  s.sw.gracz.z = 1500;
  w.render(null, 0, 0, s.feed(), { now: zegar.t += 33 });
  w.render(null, 0, 0, s.feed(), { now: zegar.t += 33 });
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

const BARWA_MISJI = `rgba(${BARWY_RADARU.misja}`;
/** Liczy znaki misji: romb na dysku (pulsujący pierścień) i grot na skraju, oba w barwie celu misji. */
class ZnakiMisji extends PlotnoTestowe {
  constructor() { super(); this.romby = this.groty = this.luki = this.linie = 0; }
  beginPath() { this.luki = this.linie = 0; }
  arc(...a) { super.arc(...a); this.luki++; }
  lineTo(x, y) { super.lineTo(x, y); this.linie++; }
  stroke() { super.stroke(); if (this.luki > 0 && this.strokeStyle.startsWith(BARWA_MISJI)) this.romby++; }
  fill() { super.fill(); if (this.linie >= 3 && this.fillStyle.startsWith(BARWA_MISJI)) this.groty++; }
}
/** Znaki misji jednego rysunku. */
const znaki = (R) => { R.ctx.romby = R.ctx.groty = 0; R.rysuj(); return { romby: R.ctx.romby, groty: R.ctx.groty }; };

test('cel misji ma swój znak z podpisem dla każdej encji i z każdej odległości', () => {
  const RODZAJE = {
    'okręt': (m) => { const e = encja(m); return [e, { npcs: [e] }]; },
    'okręt zamieniony we wrak': (m) => { const e = encja({ ...m, isWreck: true, dzialajacy: false }); return [e, { npcs: [e] }]; },
    'część okrętu': (m) => { const e = encja({ ...m, typ: 'wreck', czesc: true, isWreck: true }); return [e, { czesci: [e] }]; },
    'maszyna': (m) => { const e = encja({ ...m, typ: 'fighter', fighter: true }); return [e, { maszyny: [e] }]; },
    'ciało niebieskie': (m) => { const e = { ...m, vx: 0, vy: 0, radius: 300 }; return [e, {}, { bodies: [e] }]; },
    'łup': (m) => [{ uid: 7, ...m }, {}, { loot: { count: 1, uid: [7], x: [m.x], y: [m.y], ang: [0] } }],
    'punkt': (m) => [m, {}]
  };
  const zle = [], napisy = [], stary = PlotnoCiche.prototype.fillText;
  PlotnoCiche.prototype.fillText = function (t) { napisy.push(t); };
  try {
    // zasięg radaru 20 km, zbieracz bierze wejście do 1,25 × zasięgu
    for (const [rodzaj, buduj] of Object.entries(RODZAJE)) for (const km of [40, 22, 12, 3]) {
      const [entity, swiat, env] = buduj({ x: km * 800, y: -km * 600, z: 250 });
      napisy.length = 0;
      const R = radarGry(swiat, { env, cele: new Map([['cel', { entity, label: 'CEL MISJI' }]]), ctx: new ZnakiMisji() });
      R.graj(3);
      const { romby, groty } = znaki(R), poza = km > 20;
      if (romby !== (poza ? 0 : 1) || groty !== (poza ? 1 : 0) || !napisy.includes('CEL MISJI')) zle.push(`${rodzaj}, ${km} km: romby ${romby}, groty ${groty}`);
    }
  } finally { PlotnoCiche.prototype.fillText = stary; }
  assert.deepEqual(zle, []);
});

test('okręt-cel zamieniony we wrak zachowuje znak, dopóki misja nie usunie wpisu', () => {
  const e = encja({ x: 6000, y: -3000, z: 200, nazwa: 'KOBOLD' }), cele = new Map([['przemytnik', { okret: e._ok.id, label: 'PRZEMYTNIK' }]]);
  const R = radarGry({ npcs: [e] }, { cele, ctx: new ZnakiMisji() });
  R.graj(2);
  assert.deepEqual(znaki(R), { romby: 1, groty: 0 });
  e.isWreck = true; e.dzialajacy = false; e.hp = 0;
  R.graj(2);
  assert.equal(R.symbol(e).slad.kind, 'wreck');
  assert.deepEqual(znaki(R), { romby: 1, groty: 0 }, 'wrak dalej ze znakiem misji');
  cele.delete('przemytnik');
  R.graj(0.5);
  assert.deepEqual(znaki(R), { romby: 0, groty: 0 }, 'misja zdjęła cel');
});

test('misja podmienia numer okrętu w istniejącym wpisie — znak przechodzi na nowy okręt', () => {
  const a = encja({ x: 6000, y: -3000 }), b = encja({ x: -5000, y: -7000 }), wpis = { okret: a._ok.id, label: 'PRZEMYTNIK' };
  const R = radarGry({ npcs: [a, b] }, { cele: new Map([['przemytnik', wpis]]), ctx: new ZnakiMisji() });
  R.graj(2);
  assert.ok(R.we.celeFabuly[0].slad.key === a);
  wpis.okret = b._ok.id;
  R.graj(0.5);
  assert.ok(wpis.entity === b && R.we.celeFabuly[0].slad.key === b, 'wpis i ślad nowego okrętu');
  assert.deepEqual([R.symbol(a).slad.objective, R.symbol(b).slad.objective], [false, true]);
  assert.deepEqual(znaki(R), { romby: 1, groty: 0 });
  wpis.okret = 9999;   // okrętu jeszcze nie ma na liście — bez znaku na starym
  R.graj(0.5);
  assert.deepEqual(znaki(R), { romby: 0, groty: 0 });
});

test('czyste moduły radaru 3D: bez three, okna gry i losowości rozgrywki', () => {
  const pliki = ['wejscie', 'widok', 'napisy', 'obraz', 'rzut', 'dysk', 'podklad', 'uklad'].map((n) => `src/ui/radar3d/${n}.js`);
  for (const f of [...pliki, 'src/gra/interfejs/terenRadaru.js']) {
    const kod = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
    assert.doesNotMatch(kod, /from 'three|window\.|Math\.random|getContext\('webg/, f);
  }
});
