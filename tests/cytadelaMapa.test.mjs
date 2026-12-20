import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group, PerspectiveCamera, Vector3 } from 'three/webgpu';
import { przygotujPole } from '../dema/planeta-seamless/pole.js';
import { zwarcie } from '../dema/planeta-seamless/roslinnosc.js';
import { skanuj, rekomendacje } from '../dema/ladowanie-cytadeli/skaner.js';
import { utworzKadr, czasUstawienia, USTAWIENIE } from '../dema/ladowanie-cytadeli/kadr.js';
import { utworzLot } from '../dema/ladowanie-cytadeli/lot.js';
import { KAMERA_GRY, odlegloscWolnej } from '../src/gra/kamera.js';

const R = 5675000;
function teren(h) {
  const width = 32, height = 16, n = width * height;
  return przygotujPole({ width, height, data: new Uint8Array(4 * n), heightM: new Int16Array(n).fill(h),
    temp: new Uint8Array(n).fill(178), moist: new Uint8Array(n).fill(165) }, R, 21);
}
const p = teren(210);

test('skaner sprawdza pole pod Iglicą, pomija morze i zachowuje zasoby po pełnym obrocie', () => {
  const morze = skanuj(teren(-1000), zwarcie, 0.5, 0.36);
  assert.match(morze.powod, /Ocean/);
  assert.equal(morze.drewno + morze.ruda + morze.wegiel, 0);
  const a = skanuj(p, zwarcie, 0.5, 0.36), b = skanuj(p, zwarcie, 0.5 + 2 * Math.PI, 0.36);
  assert(!a.powod && a.drewno > 0);
  assert.equal(skanuj(p, () => 0, 0.5, 0.36).drewno, 0);
  for (const k of ['drewno', 'ruda', 'wegiel', 'biom', 'powod']) assert.equal(a[k], b[k]);
  assert.match(skanuj(p, zwarcie, 0, Math.PI / 2).powod, /biegun/);
});

test('zestaw rekomendacji prowadzi do tych samych pól co ręczne wskazanie', () => {
  const miejsca = rekomendacje(p, zwarcie);
  assert.equal(miejsca.length, 4);
  for (const m of miejsca) {
    assert(!m.powod && m.stok < 3.06);
    for (const v of [m.drewno, m.ruda, m.wegiel]) assert(v >= 0 && v <= 100 && Number.isInteger(v));
    assert.deepEqual(m, skanuj(p, zwarcie, m.lon, m.lat, m.nazwa));
  }
});

function scena(orbitalny = false) {
  const cel = skanuj(p, zwarcie, 0.5, 0.36), lot = utworzLot({ R, grunt: cel.wysokosc, orbitalny });
  const stan = { cel, miejsca: [cel], punkty: [{}, {}], tryb: 'wybor', wolna: false, trasa: [] };
  lot.stan(0, stan);
  stan.trasa.push({ d: stan.d, h: stan.h + cel.wysokosc }, { d: 0, h: cel.wysokosc });
  const grupa = new Group(), ziemia = new Group(), kamera = new PerspectiveCamera(50, 1, 1, 9 * R);
  const pozycja = new Vector3();
  const efekty = { ustaw: (lad, baza, s) => pozycja.copy(s) };
  const k = utworzKadr(p, kamera, { ustaw() {} }, { grupa }, { ziemia }, efekty, { position: new Vector3() }, stan);
  k.okno(1440, 900);
  k.ustaw(stan, 0, 0, 0);
  return { cel, lot, stan, grupa, ziemia, kamera, pozycja, k };
}

test('kamera zachowuje skalę, od zawisu do lądowania podstawa pozostaje nad wybranym punktem', () => {
  const { cel, lot, stan, grupa, ziemia, kamera, pozycja, k } = scena();
  assert(stan.rozmiarPx < 0.05 && !grupa.visible);
  assert(Math.abs(pozycja.length() - R - 320000) < 1e-6);
  assert(stan.trasa[0].widoczny);
  const tu = k.traf(stan.punkty[0].x, stan.punkty[0].y);
  assert(Math.abs(tu.lat - cel.lat) + Math.abs(tu.lon - cel.lon) < 0.0001);
  assert.equal(k.traf(1439, 0), null);
  const { x, y } = stan.punkty[0], km = stan.km;
  k.zmienZoom(-2400, x, y);
  for (let i = 0; i < 30; i++) k.ustaw(stan, 0, 0.1, 0);
  assert(stan.km < km);
  assert(Math.abs(stan.punkty[0].x - x) + Math.abs(stan.punkty[0].y - y) < 0.01);
  const start = pozycja.clone();
  stan.tryb = 'lot';
  for (let i = 0; i <= 70; i++) {
    k.ustaw(stan, i / 70 * USTAWIENIE, 0.1, 0);
    assert(pozycja.distanceTo(start) < 1e-6);
    assert.deepEqual(grupa.scale.toArray(), [1, 1, 1]);
    assert(kamera.near > 0 && kamera.near < grupa.position.distanceTo(kamera.position));
  }
  assert(grupa.visible && stan.rozmiarPx > 250);
  for (const t of [0.8, 4, 10, 21, 28, lot.zaplon, lot.przyziemienie - 2]) {
    lot.stan(t, stan);
    k.ustaw(stan, t + USTAWIENIE, 0.1, 0);
    const nadCelem = start.clone().setLength(R + cel.wysokosc + stan.h);
    assert.ok(pozycja.distanceTo(nadCelem) < 1e-6);
    assert.ok(Math.abs(grupa.position.distanceTo(ziemia.position) - stan.h) < 1e-6);
  }
  lot.stan(lot.czas, stan);
  k.ustaw(stan, lot.czas + USTAWIENIE, 0.1, 0);
  assert(grupa.position.distanceTo(ziemia.position) < 0.01);
});

// Początek układu planety przenosi się pod oko. Porównujemy kadr w układzie
// kamery, w którym środek modelu i osie lotu mają pozostać nieruchome.
function sprawdzKadr({ grupa, kamera }, zasieg = 910) {
  const srodek = new Vector3(0, 0, 145).applyQuaternion(grupa.quaternion).add(grupa.position);
  const ekran = srodek.clone().project(kamera);
  assert(Math.abs(ekran.x) + Math.abs(ekran.y) < 1e-8, 'Iglica poza środkiem kadru');
  assert.equal(kamera.fov, KAMERA_GRY.fov);
  assert(Math.abs(srodek.distanceTo(kamera.position) - odlegloscWolnej(900 / zasieg, 900)) < 1e-6);
  // Model pochyla się wokół osi Y, więc jej kierunek obowiązuje także podczas manewru orbitalnego.
  const osY = new Vector3(0, 1, 0).applyQuaternion(grupa.quaternion).transformDirection(kamera.matrixWorldInverse);
  const kat = KAMERA_GRY.tiltDeg * Math.PI / 180;
  assert(osY.distanceTo(new Vector3(0, Math.cos(kat), -Math.sin(kat))) < 1e-8, 'Zmiana kąta kamery');
}

for (const orbitalny of [false, true]) {
  test('kamera gry trzyma kąt i odległość od wyboru do wygaszenia dysz ' + (orbitalny ? 'z orbity' : 'w pionie'), () => {
    const s = scena(orbitalny), { stan, k, lot } = s;
    k.zmienZoom(-2400, 340, 400);
    k.ustaw(stan, 0, 1, 0);
    stan.tryb = 'lot';
    const start = czasUstawienia(orbitalny);
    for (const t of [-start, -start * 0.5, -0.2, 0, 1, 9, 21, lot.zaplon - 2, lot.zaplon, lot.zaplon + 0.1,
      lot.przyziemienie - 12, lot.przyziemienie - 1, lot.przyziemienie, lot.przyziemienie + 0.2, lot.czas]) {
      lot.stan(Math.max(t, 0), stan);
      if (t === lot.czas) stan.tryb = 'grunt';
      k.przeciagaj(100, 50, false);
      k.ustaw(stan, t + start, 1 / 60, 0);
      sprawdzKadr(s);
    }
  });
}

test('obserwator zostaje na ziemi przy locie po łuku, a powrót zachowuje kamerę gry', () => {
  const s = scena(true), { k, kamera, ziemia, stan, lot } = s;
  k.zZiemi();
  assert(!stan.obserwator);
  stan.tryb = 'lot';
  k.zZiemi();
  const ustaw = t => {
    lot.stan(t, stan);
    k.ustaw(stan, czasUstawienia(true) + t, 0.1, 0);
    return kamera.position.clone().sub(ziemia.position);
  };
  const oko = ustaw(37);
  assert(kamera.getWorldDirection(new Vector3()).z > 0.9);
  assert(Math.abs(oko.length() - 182) < 3);
  k.przeciagaj(20, -40, false);
  k.zmienZoom(190);
  assert(ustaw(42).distanceTo(oko) < 0.001);
  k.zZiemi();
  ustaw(42);
  sprawdzKadr(s);
  k.zZiemi();
  stan.tryb = 'grunt';
  assert(ustaw(lot.czas).distanceTo(oko) < 0.001);
  k.reset();
  assert(!stan.obserwator);
});

test('Alt oddaje sterowanie bez skoku i przywraca widok z góry z zoomem gracza', () => {
  const s = scena(), { k, kamera, stan, lot } = s;
  stan.tryb = 'lot';
  lot.stan(lot.zaplon, stan);
  const klatka = () => k.ustaw(stan, USTAWIENIE + lot.zaplon, 0.1, 0);
  k.zmienZoom(200);
  for (let i = 0; i < 12; i++) klatka();
  const zasieg = 910 * Math.exp(200 * KAMERA_GRY.kolko);
  sprawdzKadr(s, zasieg);
  k.zmienKamere();
  klatka();
  sprawdzKadr(s, zasieg);
  const przed = kamera.quaternion.clone();
  k.przeciagaj(100, -90, false);
  k.przeciagaj(30, 20, true);
  klatka();
  assert(kamera.quaternion.angleTo(przed) > 0.1);
  k.zmienKamere();
  for (let i = 0; i < 6; i++) klatka();
  sprawdzKadr(s, zasieg);
});
