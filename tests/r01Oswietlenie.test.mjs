import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { cienSlonecznyTN, mapaCieniaTN, RZUT } from '../src/3d/ringStocznia/mapyStoczni.js';
import { luminancjaCpu, widocznoscSloncaCpu } from '../src/3d/slonce/cienCial.js';
import { daneCialZKul } from '../src/gra/swiatlo/modul.js';
import { kuleSwiata } from '../src/gra/cialaNiebieskie.js';
import { zbudujUklad } from '../src/gra/mapaUkladu.js';
import { wejscieStoczni } from '../src/gra/stocznia/stanStoczni.js';
import { ATLAS, ukladStoczni } from '../src/game/ringStocznia/ukladStoczni.js';
import { SWIATLO_SLONCA, przesuniecieSwiatla } from '../src/data/kierunekSwiatlaSlonca.js';
import { modulStoczni } from '../src/gra/stocznia/modul.js';
import { SWIATLO_DOKU, ustawSwiatloDoku } from '../src/3d/okretySzkielet/swiatloKadluba.js';

test('R01: podejście do Merkurego lub Luny nie zmienia cienia portu przy Ziemi, wybór elewacji w F2 nadal go zmienia', () => {
  const poprzednie = { ...SWIATLO_SLONCA }, plyta = new THREE.BoxGeometry(6200, 3400, 1750);
  const cien = cienSlonecznyTN([plyta], .47, 128), ctx = { uklad: { SUN: { x: 3100, y: 1200 } } };
  const dok = { p: { x: 17, y: -4 }, kierunek: new THREE.Vector3(), przesuniecie: [0, 0, 0],
    model: { material: { aktualizujCienTN: cien.aktualizuj } } };
  const aktualizuj = () => modulStoczni.cienPortu.call({ dok }, ctx);
  try {
    SWIATLO_SLONCA.elewacja = 49;
    SWIATLO_SLONCA.przyCiele = 0;
    aktualizuj();
    const wersja = cien.tekstura.version, kierunek = dok.kierunek.clone();
    for (const w of [0.2, 0.97, 0.99, 1, 0.5, 0]) {
      SWIATLO_SLONCA.przyCiele = w;
      aktualizuj();
      assert.equal(cien.tekstura.version, wersja);
      assert.ok(dok.kierunek.equals(kierunek));
      if (w === 1) assert.equal(przesuniecieSwiatla(1, 0)[2], 0, 'światło okrętu pozostaje przy horyzoncie');
    }
    SWIATLO_SLONCA.elewacja = 0;
    aktualizuj();
    assert.ok(cien.tekstura.version > wersja);
    assert.equal(dok.kierunek.z, 0);
  } finally {
    Object.assign(SWIATLO_SLONCA, poprzednie);
    cien.tekstura.dispose();
    plyta.dispose();
  }
});

test('R01: rzuty z dwu siatek w osiach obróconego doku zachowują górny punkt', () => {
  const geo = z => new THREE.PlaneGeometry(4100, 4100)
    .translate(RZUT.dx*z, RZUT.y + RZUT.dy*z, z).rotateZ(.624);
  const a=geo(-1530), b=geo(1270), n=256;
  for (const siatki of [[a,b], [b,a], [a]]) {
    const m=mapaCieniaTN(siatki,.624,n), d=m.image.data, i=(n*n+n);
    const z=((d[i]*256+d[i+1])-32768)/4;
    assert.ok(Math.abs(z-(siatki.length===1 ? -1530 : 1270))<.5);
    assert.ok(d[0]===0 && d[1]===0);
    m.dispose();
  }
  a.dispose();
  b.dispose();
});

test('R01: zmiana elewacji obraca rzut, także pod kątem 0°, bez alokacji nowej tekstury', () => {
  const plyta = new THREE.BoxGeometry(6200, 3400, 1750);
  const cien = cienSlonecznyTN([plyta], .47, 128);
  const dane = cien.tekstura.image.data;
  for (const z of [1, .5, 0]) {
    const L = new THREE.Vector3(.65, -.75, z).normalize();
    assert.ok(cien.aktualizuj(L));
    const wersja = cien.tekstura.version;
    assert.equal(cien.aktualizuj(L), false);
    assert.equal(cien.tekstura.version, wersja);
    assert.equal(cien.tekstura.image.data, dane);
    const rzut = L.applyAxisAngle(new THREE.Vector3(0,0,1), -.47).applyMatrix3(cien.rzut);
    assert.ok(Math.hypot(rzut.x, rzut.y) < 1e-6 && rzut.z > 0);
    assert.ok(dane.some(v => v > 0));
  }
  cien.tekstura.dispose();
  plyta.dispose();
});

test('Wariant C: stały kurs Atlasa przecina półcień Ziemi i zostaje w kanale', () => {
  for (const orbity of [1, 5, 10]) {
    const mapa = zbudujUklad(undefined, { orbity });
    const we = wejscieStoczni(mapa, [], 'C'), u = ukladStoczni(we);
    const stan = { slonce: { ...we.slonce, R: mapa.SUN.r }, ciala: daneCialZKul(kuleSwiata(mapa)) };
    const p = u.punkty.podejscia.CIEN, P = u.droga.przekroj;
    const cx = Math.cos(p.kurs), sy = Math.sin(p.kurs), probki = [];
    for (let i = 0; i <= 100; i++) {
      const d = p.dlugosc * i / 100;
      const x = p.x + cx * d, y = p.y + sy * d;
      probki.push(luminancjaCpu(widocznoscSloncaCpu(x, y, p.z, stan)));
      for (const a of [-ATLAS.L/2, ATLAS.L/2]) {
        const r = Math.hypot(x + cx*a - we.srodek.x, y + sy*a - we.srodek.y);
        assert.ok(Math.abs(r - we.rim - P.os) + ATLAS.W/2 < P.polKanalu);
      }
    }
    assert.ok(probki[0] > (orbity === 1 ? .9 : .999));
    assert.ok(probki.some(x => x > .1 && x < .85));
    assert.equal(probki.at(-1), 0);
    assert.ok(probki.every((v,i) => i === 0 || v <= probki[i - 1] + .00001));
  }
});

// Obrócony port, różne początki sceny, fizyki i kamery. Bez renderera.
function stanowisko() {
  const p = { x: 29_000_000.1, y: -11_000_000.2, kurs: 0.76 };
  const c = Math.cos(p.kurs), s = Math.sin(p.kurs);
  const dok = { p, c, s, ustaw: ustawSwiatloDoku, model: { visible: true } };
  const obraz = { grupa: { visible: true }, pokaz(wl) { this.grupa.visible = wl; } };
  const m = { ...modulStoczni, dok, obraz, wlaczona: true, wariant: 'C' };
  const u = { X: p.x - 78, Y: p.y + 35 }, pos = [0, 0, 0], oko = new Float64Array(16);
  const ctx = { u, okr3d: { obrazGracza: () => ({ rama: { pos } }) },
    Core3D: { cameraPersp: { matrixWorld: { elements: oko } } } };
  function lot(x, y, z = 0, od = 3500) {
    pos[0] = 78 + c * x - s * y;
    pos[1] = -35 + s * x + c * y;
    pos[2] = z;
    oko[12] = u.X + pos[0] - s * od;
    oko[13] = u.Y + pos[1] + c * od;
    oko[14] = 450;
    m.przedRenderem(ctx);
    return SWIATLO_DOKU[0].value.w;
  }
  return { m, ctx, lot };
}

test('R01: lampy zostają w miejscu żeber, obie suwnice oświetlają pokład', () => {
  const { lot } = stanowisko();
  for (const [x, belka] of [[3110, 3810], [-3110, 6640]]) {
    const moc = lot(x, 9760);
    const a = SWIATLO_DOKU[0].value, b = SWIATLO_DOKU[1].value;
    assert.ok(Math.abs(a.clone().sub(b).length() - 2440) < 1e-5);
    assert.ok(Math.abs((a.x + b.x) / 2 - 3500 * Math.sin(0.76)) < 1e-5);
    assert.ok(Math.abs((a.y + b.y) / 2 + 3500 * Math.cos(0.76)) < 1e-5);
    assert.equal(a.z, 370 - 450);
    assert.ok(lot(x, 9760 - 585) < moc);
    assert.ok(lot(x, 9760, 0, 12000) < moc);
    assert.ok(lot(x, belka) > moc);
    assert.equal(a.z, 1205 - 450);
    assert.ok(Math.abs(a.clone().sub(b).length() - 1480) < 1e-5);
  }
  ustawSwiatloDoku();
});

test('R01: opuszczenie pochylni, daleka kamera, ukrycie i brak gracza gaszą oba odbicia', () => {
  const { m, ctx, lot } = stanowisko();
  const zgaszone = () => {
    for (const lampa of SWIATLO_DOKU) assert.deepEqual(lampa.value.toArray(), [0, 0, 0, 0]);
  };
  for (const poza of [[3110, 14300], [-3110, -1800], [0, 4100], [3110, 4100, 1800], [3110, 4100, 0, 17000]]) {
    assert.ok(lot(3110, 4100) > 0);
    lot(...poza);
    zgaszone();
  }
  assert.ok(lot(3110, 4100) > 0);
  m.hak().pokaz(false);
  zgaszone();
  lot(3110, 4100);
  zgaszone();
  m.hak().pokaz(true);
  assert.ok(lot(3110, 4100) > 0);
  m.wlaczona = false;
  m.przedRenderem(ctx);
  zgaszone();
  m.wlaczona = true;
  assert.ok(lot(3110, 4100) > 0);
  ctx.okr3d.obrazGracza = () => null;
  m.przedRenderem(ctx);
  zgaszone();
});
