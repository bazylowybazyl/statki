import { test } from 'node:test';
import assert from 'node:assert/strict';
import { utworzKamere, krokKamery, rzutNaEkran, przelaczTryb, kolko, obroc, ustawZblizenie } from '../src/gra/kamera.js';
import { utworzUklad } from '../src/gra/uklad.js';
import { ObrazSkoku } from '../src/gra/naped/obrazSkoku.js';
import { utworzKadrHiperu, kadrHiperu } from '../src/gra/naped/kadrHiperu.js';
import { ustawKamerePlanety } from '../src/gra/planeta21/modul.js';
import { utworzHudHiperu } from '../src/gra/naped/hudHiperu.js';
import { utworzEkran, ustawEkran } from '../src/gra/interfejs/rysik.js';
import { utworzUkladNapisow } from '../src/gra/interfejs/ukladNapisow.js';
import { utworzStanPasa, wypelnijStanPasa } from '../src/gra/interfejs/stanPasa.js';
import { DyszeOkretu, DyszeObraz } from '../src/3d/okretySzkielet/dysze3D.js';

const rama = { pos: [100, 200, 0], R: [1, 0, 0, 0, 1, 0, 0, 0, 1] };

test('ręczny hipercruise płynnie oddala kamerę i poszerza pole widzenia bez kopu warpa', () => {
  const kam = utworzKamere(1600, 900), u = utworzUklad(1e6, -2e6);
  const obraz = new ObrazSkoku({ kam, u, okno: { W: 1600, H: 900 }, okr3d: { obrazGracza: () => ({ rama }) },
    fiz: { gracz: { model: { bodies: [{ vel: { x: 0, y: 0, z: 0 } }] } } } });
  const hiper = { reczny3D: true, state: 'active', speed: 150000, vmax: 300000 };
  const st = { warp: { state: 'idle', dir: { x: 1, y: 0 }, speed: 0, charge: 0, chargeTime: 1 }, hiper };
  const kamera = () => krokKamery(kam, { dt: 1 / 60, u, poza: rama.pos, v: [0, 0] });
  const c = kamera(), odleglosc = c.odleglosc, fov = c.fov, zoom = c.zoom;
  const krok = () => obraz.poKamerze(st, { cam: kamera(), dtGry: 1 / 60 });
  krok();
  assert.ok(c.odleglosc > odleglosc && c.odleglosc < odleglosc * 1.15);
  for (let i = 0; i < 120; i++) krok();
  assert.ok(c.odleglosc > odleglosc * 1.2 && c.odleglosc < odleglosc * 1.5);
  assert.ok(c.fov > fov && c.fov <= fov + 4);
  assert.equal(kam.rig.warpLagPx, 0);
  const a = rzutNaEkran(c, ...c.cel), b = rzutNaEkran(c, ...c.cel.map((v, i) => v + c.prawo[i] * 100));
  assert.ok(Math.abs((b.x - a.x) - 100 * c.zoom) < 1e-3);
  hiper.reczny3D = false; hiper.state = 'idle'; hiper.speed = 0;
  krok();
  assert.ok(c.fov > fov);
  for (let i = 0; i < 200; i++) krok();
  assert.equal(c.fov, fov);
  assert.equal(c.odleglosc, odleglosc);
  assert.equal(c.zoom, zoom);
  hiper.reczny3D = true; hiper.state = 'active'; hiper.speed = 100000;
  krok();
  hiper.reczny3D = false; hiper.state = 'idle'; st.warp.state = 'charging';
  krok();
  assert.equal(c.fov, fov, 'ładowanie warpa ma od razu własny kadr');
});

test('kamera za rufą podąża za poziomym dziobem na równiku, zostawia miejsce na pas i horyzont, oddaje ster Altowi', () => {
  const k = utworzKamere(1600, 900), u = utworzUklad(1e6, -2e6), q = utworzKadrHiperu();
  ustawZblizenie(k, 1980, 200);
  const K = { id: 'earth', R: 6371000, x: u.X, y: -u.Y }, m = new Float64Array(9), o = [0, 0, 0];
  const h = { reczny3D: true, speed: 110000, vmax: 300000, h: 200000, vPion: 0 };
  // Pion lokalny +X, dziób +Z, okręt leci ku biegunowi.
  const poza = { pos: [K.R + h.h, 0, 0], R: [0, 0, 1, 0, -1, 0, 1, 0, 0] };
  const krok = (n = 1) => {
    for (let i = 0; i < n; i++) {
      const c = krokKamery(k, { dt: 1 / 60, u, poza: poza.pos, v: [h.vPion, 0] });
      ustawKamerePlanety(c, K, null, m, o, poza.pos, u, false, 1);
      kadrHiperu(q, k, c, h, poza, u, null, 1 / 60);
    }
    return k.cam;
  };
  const c = krok(120);
  assert.ok(c.position.z < -4000 && c.gora[0] > 0.85 && Math.abs(c.prawo[0]) < 1e-8);
  const r = K.R + h.h, dx = K.R * K.R / r, dz = Math.sqrt(K.R*K.R - dx*dx);
  const brzeg = rzutNaEkran(c, u.X + dx, u.Y, dz);
  assert.ok(brzeg.y > 0.25 * c.viewH && brzeg.y < c.viewH / 3, 'horyzont w górnej jednej trzeciej');
  const rufa = () => rzutNaEkran(c, u.X + r - 200, u.Y, -990);
  assert.ok(rufa().y > 0.6*c.viewH && rufa().y < 0.79*c.viewH);
  h.vPion = 60000; krok(120);
  assert.ok(Math.abs(c.przod[1]) < 1e-8 && c.przod[2] > 0.85, 'wznoszenie R zachowuje kurs');
  const d = c.odleglosc;
  kolko(k, -250); krok(60);
  assert.ok(c.odleglosc < d && rufa().y < 0.79*c.viewH, 'przybliżenie nie chowa rufy pod pasem');
  const kier = c.przod.slice(), oko = { ...c.position };
  przelaczTryb(k); krok();
  assert.ok(c.przod.every((v, i) => Math.abs(v - kier[i]) < 1e-6));
  assert.ok(Math.abs(c.position.x - oko.x) < 0.1);
  obroc(k, 180, -4 * 720); krok(150);
  assert.ok(Math.abs(c.przod[1]) > 0.5, 'wolny obrót');
  przelaczTryb(k);
  for (let i = 0; i < 60; i++) {
    krok();
    assert.ok(c.gora[0] > 0.85, 'powrót za rufę bez odkręcania pełnych obrotów');
  }
  assert.ok(Math.abs(c.przod[1]) < 1e-5, 'powrót za rufę');
  h.reczny3D = false; krok(60);
  assert.equal(k.az, 0); assert.equal(k.kat, 40);
});

test('przelot kilometr od bieguna południowego nie odwraca kamery', () => {
  const k = utworzKamere(), u = utworzUklad(), q = utworzKadrHiperu();
  const K = { id: 'earth', R: 6371000, x: 0, y: 0 }, m = new Float64Array(9), o = [0, 0, 0];
  const h = { reczny3D: true, speed: 150000, vmax: 300000, h: 200000 };
  const r = Math.sqrt((K.R + h.h)**2 - 1000**2);
  for (let i = -150; i < 50; i++) {
    const kat = i * h.speed / (60*r), s = Math.sin(kat), c = Math.cos(kat);
    const poza = { pos: [r*s, 1000, -r*c], R: [c, 0, s, 0, -1, 0, s, 0, -c] };
    const cam = krokKamery(k, { dt: 1 / 60, u, poza: poza.pos });
    ustawKamerePlanety(cam, K, null, m, o, poza.pos, u, false, 1);
    kadrHiperu(q, k, cam, h, poza, u, null, 1 / 60);
    if (i > -60) assert.ok(cam.prawo[1] > 0.999, 'prawa burta cały czas po prawej');
  }
});

test('HUD ręcznego lotu rzutuje koniec hamowania i zachowuje limit ringu bez prowadzenia do bramy', () => {
  const rysuj = utworzHudHiperu(), U = utworzUkladNapisow();
  const hiper = { reczny3D: true, speed: 150000, zadana: 200000, limit: 120000, vmax: 300000, orbita: true,
    drogaHamowania: 187500, powod: 'Ring', brama: { nr: 7, x: 30000, y: 40000, z: 0 },
    koniecHamowania: { x: 123, y: 456, z: 789 } };
  for (const [W, H] of [[1366, 768], [1920, 1080], [5120, 1440]]) {
    const E = ustawEkran(utworzEkran(), W, H), napisy = [], punkty = [];
    const g = { beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, closePath() {}, ellipse() {}, fill() {}, strokeText() {},
      fillText(s) { napisy.push(s); }, measureText(s) { return { width: s.length * 7 * E.u }; } };
    const s = { hiper, poczatek: utworzUklad(1e6, -2e6), zStartu: 63, hud: 200 * E.u,
      swiat: { gracz: { x: 1e6, y: 2e6, z: 63, dlugosc: 2000 } },
      widok: { projectScene(x, y, z, p) {
        punkty.push([x, y, z]);
        const za = z > 63;
        p.x = W * (za ? 2 : 0.7); p.y = H / 2; p.depth = za ? -1 : 1;
      } } };
    const klatka = (strefy) => { U.zacznij(W, H, strefy); napisy.length = punkty.length = 0; rysuj(g, E, U, s); };
    klatka();
    assert.deepEqual(punkty, [[1000123, -1999544, 852]]);
    for (const t of ['150 km/s', '200 km/s', '188 km', 'Limit 120 km/s · Ring', 'Koniec hamowania'])
      assert.ok(napisy.includes(t), t);
    assert.ok(U.lista().find(p => p.txt === 'Koniec hamowania').x1 < W * 0.1, 'punkt za kamerą wskazany przy lewej krawędzi');
    assert.ok(!napisy.some(s => s.includes('G0007')));
    s.orbita = { cel: {} }; klatka();
    assert.equal(punkty.length, 1);
    assert.ok(napisy.includes('Koniec hamowania'));
    s.widok.projectScene = (x, y, z, p) => { p.x = W / 2; p.y = 70 * E.u; p.depth = 1; };
    klatka();
    const grot = U.lista().find(p => p.txt === 'Koniec hamowania');
    assert.ok(grot.y0 > 92 * E.u && !napisy.includes('Koniec hamowania'), 'pod przyrządem sam grot');
    klatka([{ x0: W/2 - 20, x1: W/2 + 20, y0: 96*E.u, y1: 120*E.u }]);
    assert.ok(!U.lista().some(p => p.txt === 'Koniec hamowania'), 'cel pod przyrządem ma pierwszeństwo');
    hiper.reczny3D = false; klatka();
    assert.equal(napisy.length, 0); assert.equal(punkty.length, 0);
    hiper.reczny3D = true;
  }
});

test('pas podczas oblotu podaje prędkość 3D i pion względem planety, po wyjściu znów względem ringu', () => {
  const st = utworzStanPasa(), hiper = { reczny3D: true, speed: 150000, h: 200000, vPion: 0 };
  const we = { gracz: { vz: 830 }, napedStan: { hiper }, naped: { tryb: 'hiper', vMax: 300000 }, nadRingiem: -130000 };
  wypelnijStanPasa(st, we);
  assert.equal(st.predkosc, '150'); assert.equal(st.jednostka, 'km/s');
  assert.equal(st.wysNazwa, 'Wysokość'); assert.equal(st.wys, '200 km'); assert.equal(st.pion, '0 m/s');
  hiper.reczny3D = false;
  wypelnijStanPasa(st, we);
  assert.equal(st.wysNazwa, 'Od poziomu ringu'); assert.equal(st.pion, '+830 m/s');
});

test('główne dysze wydłużają strugę przy rozpędzaniu i wygaszają ją na hamulcu', () => {
  const d = { klucz: 'supercapital-tn', com: [0, 0, 0], M: { n: 1, nazwa: ['czesc__silnik-1'] },
    glb: { partie: [{ material: { name: 'atlasZar' }, obj: [0, 0], pos: [-10, -20, -20, -10, 20, 20] }] } };
  const stan = { M: d.M, stan: new Uint8Array(1), poza: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0] };
  const D = new DyszeOkretu({ d, stan }, {}, { dym: 0, blysk: 0, struga: 1, sterowanie: true }), B = new DyszeObraz(4);
  const struga = (hiper) => {
    for (let i = 0; i < 180; i++) D.steruj({ glowny: 1, dopalacz: true }, 1 / 60, null, false, hiper);
    B.poczatek(); B.dodaj(D, rama, 0);
    return B.dane[3];
  };
  const dopalacz = struga(null), moc = B.dane[8];
  assert.ok(dopalacz > 0);
  assert.ok(struga({ reczny3D: true, gaz: 1 }) > dopalacz * 1.8);
  assert.ok(B.dane[8] <= moc + 1e-4);
  assert.ok(struga({ reczny3D: true, gaz: 0 }) < dopalacz * 0.5);
  stan.stan[0] = 1;
  struga({ reczny3D: true, gaz: 1 });
  assert.equal(B.n, 0, 'oderwana płyta nie ciągnie strugi');
});
