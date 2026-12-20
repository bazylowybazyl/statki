import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ukladStoczni } from '../src/game/ringStocznia/ukladStoczni.js';
import { lukBramy21, WLOT_21 } from '../src/game/ringStocznia/bramy21.js';
import { punktOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { zbudujUklad } from '../src/gra/mapaUkladu.js';
import { dodajPlanete } from '../src/gra/planeta21/modul.js';
import { wejscieStoczni } from '../src/gra/stocznia/stanStoczni.js';
import { modulStoczni } from '../src/gra/stocznia/modul.js';
import { utworzKadrRingu } from '../src/gra/stocznia/kadrRingu.js';
import { utworzKamere, krokKamery, przelaczTryb, kolko, obroc, rzutNaEkran } from '../src/gra/kamera.js';

function ring(duzy) {
  const mapa = zbudujUklad();
  if (duzy) dodajPlanete(mapa, 5675000, 'ring');
  return ukladStoczni(wejscieStoczni(mapa, [], 'C'));
}
const ziemia = ring(false), planeta = ring(true);
const rad = Math.PI / 180;
const roznica = (a,b) => Math.abs(Math.atan2(Math.sin(a-b), Math.cos(a-b)));

function lot(uklad, id, fps = 60) {
  const k = utworzKamere(), u = { X: 9871234, Y: -7680991 };
  k.ring = utworzKadrRingu(uklad);
  const ctx = { kam: k, u, przelaczniki: { wartosc: () => id }, F: { ustawGracza() {} } };
  modulStoczni.podejscie.call({ uklad }, ctx);
  const p = uklad.punkty.podejscia[id], c = Math.cos(p.kurs), s = Math.sin(p.kurs);
  const we = { u, dt: 1/fps, poza: [0,0,0], v: [0,0], R: new Float64Array(9) };
  function krok(d, kat = 0, z = p.z, bok = 0) {
    we.R[0] = Math.cos(p.kurs + kat); we.R[3] = Math.sin(p.kurs + kat);
    we.poza[0] = p.x + d*c - bok*s - u.X;
    we.poza[1] = p.y + d*s + bok*c - u.Y;
    we.poza[2] = z;
    return krokKamery(k, we);
  }
  krok(0);
  return { k, p, krok, we };
}

for (const [nazwa, u] of [['Ziemia', ziemia], ['Planeta 21', planeta]]) {
  test(nazwa + ' — R01 obniża oko przed tunelem i trzyma pod stropem aż wyjedzie kamera', () => {
    const { k, p, krok, we } = lot(u, 'TUNEL');
    assert.equal(k.tryb, 'zablokowana');
    const c = Math.cos(p.kurs), s = Math.sin(p.kurs);
    we.v[0] = 700*c; we.v[1] = 700*s;
    let minKat = 90, maxKat = 0;
    for (let d = 0; d < 19200; d += 700/60) {
      const az = k.az, kat = k.kat;
      const cam = krok(d), oko = cam.position;
      assert.ok(roznica(az*rad, k.az*rad) < rad && Math.abs(k.kat-kat) < 1);
      if (d >= 6400 && d <= 14400) {
        assert.ok(oko.z < 1350 && oko.z > 170, 'oko ' + oko.z + ' przy ' + d);
        assert.ok(cam.przod[0]*c + cam.przod[1]*s > .94);
        const q = rzutNaEkran(cam, p.x+d*c, p.y+d*s, p.z);
        assert.ok(q.przed && q.y > cam.viewH * .50 && q.y < cam.viewH * .64);
      }
      minKat = Math.min(minKat,k.kat); maxKat = Math.max(maxKat,k.kat);
    }
    assert.ok(maxKat >= 80 && minKat < 74);
  });
  test(nazwa + ' — C01, C02 i C03 prowadzą w obu osiach hali, przekrój odsłania dach', () => {
    for (const id of ['C01', 'C02', 'C03']) {
      const { k, krok } = lot(u, id);
      for (let d = 0; d <= 9200; d += 20) {
        const cam = krok(d);
        if (d > 2600) assert.ok(cam.position.z < 1100, id + ' przy ' + d);
      }
      k.ring.tryb = 'przekroj';
      for (let i=0; i<150; i++) krok(9200);
      assert.equal(k.kat,40);
      assert.ok(k.cam.position.z > 1210);
    }
  });
}

test('G — dolot spoza stoczni, szew orbity oraz skręty w obie strony', () => {
  const o = planeta.droga.orbita;
  for (const i of [-1, 0, 1, 242, o.wloty.ile-1]) for (const zwrot of [-1,1]) {
    const { k, we } = lot(planeta,'TUNEL');
    const p = punktOrbity21(planeta.srodekRingu, o, lukBramy21(o,i));
    const c = Math.cos(p.kurs), s = Math.sin(p.kurs);
    const klatka = (od, a) => {
      we.poza[0] = p.x - od*s - we.u.X; we.poza[1] = p.y + od*c - we.u.Y;
      const kurs = p.kurs - Math.PI/2 + zwrot*a;
      we.R[0] = Math.cos(kurs); we.R[3] = Math.sin(kurs);
      return krokKamery(k, we);
    };
    for (let od = 21300; od >= 0; od -= 10) {
      const cam = klatka(od,0);
      if (od < WLOT_21.koniec) assert.ok(cam.position.z < WLOT_21.gora && cam.position.z > 0);
    }
    for (let j = 0; j <= 270; j++) {
      const az = k.az;
      const cam = klatka(380, Math.min(j/180,1) * Math.PI/2), e = cam.position;
      const x = e.x - p.x, y = e.y - p.y;
      assert.ok(roznica(k.az*rad, az*rad) < rad);
      assert.ok(e.z < WLOT_21.gora);
      assert.ok(y*c-x*s < 1200 || Math.abs(x*c+y*s) < 1830);
    }
    assert.ok((k.cam.przod[0]*c + k.cam.przod[1]*s)*zwrot > .96);
  }
});

test('Śluza G zachowuje prześwit także z przekrojem, przy wznoszeniu i skrajnym zoomie', () => {
  for (const fps of [30, 144]) {
    const { k, krok } = lot(planeta, 'SLUZA', fps);
    for (let i=0; i<5*fps; i++) {
      if (i === fps) k.ring.tryb = 'przekroj';
      if (i === 2*fps) kolko(k, 100000);
      if (i === 3*fps) kolko(k,-100000);
      const cam = krok(0,0,Math.min(800, i*250/fps));
      assert.ok(cam.position.z < WLOT_21.gora && cam.position.z > 0);
      assert.ok(cam.odleglosc > 1700 && cam.odleglosc < 3300);
    }
  }
});

test('Obrót w poprzek R01, C03 i śluzy G trzyma oko między ścianami', () => {
  for (const id of ['TUNEL','SLUZA','C03']) for (const strona of [-1,1]) {
    const { k, krok, p } = lot(planeta,id);
    const d = id === 'TUNEL' ? 9500 : id === 'C03' ? 9000 : 0;
    for (let j = 0; j < 390; j++) {
      const e = krok(d, strona * Math.min(j/2,180) * rad, 0, 170).position;
      const dx = e.x - planeta.srodekRingu.x, dy = e.y - planeta.srodekRingu.y;
      const od = Math.sqrt(dx*dx+dy*dy) - planeta.droga.orbita.r;
      const bok = (e.y-p.y)*Math.cos(p.kurs) - (e.x-p.x)*Math.sin(p.kurs);
      if (id === 'TUNEL') assert.ok(Math.abs(od) < 1540);
      else assert.ok(Math.abs(bok) < (id === 'C03' ? planeta.wymiary.wlotS/2 : WLOT_21.polSzerokosci));
    }
    assert.ok(k.cam.odleglosc > 2300);
  }
});

test('Walka pod dachem nie wyciąga oka z tunelu, kółko nadal zmienia ujęcie', () => {
  const { k, krok } = lot(planeta,'TUNEL');
  for (let i=0; i<120; i++) krok(9500);
  const odleglosc = k.cam.odleglosc;
  k.bitwa.log = -1.5; k.bitwa.a = k.bitwa.b = 3000;
  for (let i=0; i<120; i++) krok(9500);
  assert.ok(Math.abs(k.cam.odleglosc - odleglosc) < .1);
  assert.ok(k.cam.position.z < 1100);
  k.bitwa.reka = true; k.bitwa.log = .18;
  for (let i=0; i<120; i++) krok(9500);
  assert.ok(k.cam.odleglosc < odleglosc * .9);
});

test('Powrót z Alt nie zmienia strony w połowie obrotu, gdy Atlas skręca przez przeciwny kurs', () => {
  const { k, krok } = lot(planeta,'SLUZA');
  przelaczTryb(k);
  obroc(k,-736,0);
  for (let i=0; i<120; i++) krok(0);
  przelaczTryb(k);
  for (let i=0; i<40; i++) {
    const az = k.az;
    krok(0,i*.5*rad);
    assert.ok(roznica(k.az*rad,az*rad) < 12*rad);
  }
});

test('Kanał idzie po łuku, nie odwraca się przy cofaniu, ustępuje napędowi', () => {
  const { k, krok, we, p } = lot(planeta,'MAGISTRALA');
  const az = k.az;
  for (const v of [500,0,-500]) {
    we.v[0] = Math.cos(p.kurs)*v; we.v[1] = Math.sin(p.kurs)*v;
    for (let i=0; i<120; i++) krok(0);
    assert.ok(roznica(k.az*rad,az*rad) < .001);
  }
  const o = planeta.droga.orbita;
  for (let i=0; i<=180; i++) {
    const t = punktOrbity21(planeta.srodekRingu,o,i*rad*o.r);
    we.poza[0]=t.x-we.u.X; we.poza[1]=t.y-we.u.Y;
    we.R[0]=Math.cos(t.kurs); we.R[3]=Math.sin(t.kurs);
    const prev = k.az;
    for (let j=0; j<12; j++) krokKamery(k,we);
    assert.ok(roznica(k.az*rad,prev*rad) < 2*rad);
    assert.ok(roznica(k.az*rad,t.kurs-Math.PI/2) < rad);
  }
  k.bitwa.blokada = true;
  for (let i=0; i<200; i++) krokKamery(k,we);
  assert.equal(k.az,0); assert.equal(k.kat,40); assert.equal(k.cam.zoom,k.zoom);
});

test('Alt przejmuje dokładne ujęcie. Po wylocie zostaje zoom gracza i zwykła orientacja', () => {
  const { k, krok } = lot(planeta, 'SLUZA');
  kolko(k, -160);
  for (let i=0; i<120; i++) krok(0);
  const stan = structuredClone(k.cam), zoom = k.zoom;
  przelaczTryb(k);
  assert.deepEqual(krok(0).position, stan.position);
  for (let i=0; i<120; i++) krok(0,1);
  assert.deepEqual(k.cam.quaternion, stan.quaternion);
  przelaczTryb(k);
  for (let i=0; i<120; i++) krok(0);
  assert.ok(k.kat > 79);
  for (let i=0; i<200; i++) krok(-20000);
  assert.equal(k.az,0); assert.equal(k.kat,40); assert.equal(k.cam.zoom,zoom);
  assert.deepEqual(k.ofs,[0,0,0]);
});

test('Ulice — pierwszy ciąg uruchamia prowadzenie, ręczne ujęcie zostaje wolne', () => {
  const mod = { ...modulStoczni, uklad: planeta };
  const t = { dtGry: 1/60, wej: { naprzod: true } };
  const { k, krok } = lot(planeta,'ULICE');
  mod.przedKrokiem({kam:k},{ ...t, dtGry: 0 });
  assert.equal(k.tryb,'wolna');
  mod.przedKrokiem({kam:k},t);
  for (let i=0; i<120; i++) krok(i);
  assert.equal(k.cam.stan,'zablokowana');
  assert.ok(k.kat > 60 && k.kat < 75);
  for (const zmien of [kam => obroc(kam,15,0), kam => kolko(kam,-100)]) {
    const { k: kam } = lot(planeta,'ULICE');
    zmien(kam);
    mod.przedKrokiem({kam},t);
    assert.equal(kam.tryb,'wolna');
  }
});
