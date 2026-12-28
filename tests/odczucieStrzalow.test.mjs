import test from 'node:test';
import assert from 'node:assert/strict';
import { WstrzasWalki, silaTrafienia } from '../src/game/wstrzasWalki.js';
import { utworzKamere, krokKamery, promienEkranu } from '../src/gra/kamera.js';
import { modulOdczucia, OdczucieStrzalow } from '../src/gra/walka/odczucieStrzalow.js';
import { ustawSlady } from '../src/gra/walka/sladyTrafien.js';
import { HIT_MARK, hitMarkerActive } from '../src/ui/hitMarker.js';
import { utworzRejestr } from '../src/gra/przelaczniki.js';
import { ID_BRONI, ZD_STRZAL, ZD_TARCZA, ZD_TRAF } from '../src/okrety-szkielet/walka/walka.js';
import { TYP_WN, ZD_WN } from '../src/okrety-szkielet/wnetrznosci/wnetrznosci.js';

const yamato = ID_BRONI.indexOf('special_yamato_cannon'), pd = ID_BRONI.indexOf('ciws_mk1');
function pakiet(b = yamato, strzelec = 1, cel = 2) {
  const S = new Float64Array(ZD_STRZAL), T = new Float64Array(ZD_TRAF), Z = new Float64Array(ZD_TARCZA);
  S[3] = 1; S[9] = b; S[10] = strzelec;
  T[9] = b; T[10] = cel; T[13] = strzelec;
  Z[0] = cel; Z[7] = 850; Z[10] = b; Z[15] = strzelec;
  return { strzaly: S, trafienia: T, tarcze: Z, nStrzalow: 1, nTrafien: 1, nTarcz: 0 };
}
const fizyka = () => ({ gracz: { id: 1, walka: { auto: [0,1,0] } }, czas: 1, walka: { zd: pakiet() }, wnetrznosci: {} });

test('próg i sufit wstrząsu, salwa w pole słabsza, po ustaniu ognia kamera wraca do spoczynku', () => {
  const w = new WstrzasWalki();
  for (let i = 0; i < 600; i++) {
    w.trafienie(silaTrafienia(36, 2.5, false, false)); w.krok(1/60);
    assert.equal(w.traf.mag, 0);
  }
  const silny = silaTrafienia(850, 20, false, false);
  assert.ok(silny > silaTrafienia(150, 6.5, false, false));
  assert.ok(silaTrafienia(150, 2, true, false) > silaTrafienia(150, 2, false, false));
  for (let i = 0; i < 50; i++) w.trafienie(silaTrafienia(850, 20, false, true));
  assert.ok(w.traf.mag > 0 && w.traf.mag < silny);
  w.trafienie(silaTrafienia(1e6, 80, true, false));
  assert.equal(w.traf.mag, 18);
  for (let i = 0; i < 120; i++) w.krok(1/60);
  assert.equal(w.traf.mag, 0);
});

test('Yamato gracza cofa kadr, cel pod kursorem się nie rusza. Pauza zamraża drgania i sprężynę', () => {
  const k = utworzKamere(), f = fizyka(), o = new OdczucieStrzalow(k);
  const we = { dt: 1/60, u: { X: 1e7, Y: 0 }, poza: [0,0,0] };
  krokKamery(k, we);
  const a = promienEkranu(k, 933, 211);
  o.poKroku(f); krokKamery(k, we);
  assert.ok(k.cam.wstrzas[0] < 0);
  f.walka.zd = pakiet(yamato, 2, 1);
  o.poKroku(f); krokKamery(k, we);
  assert.ok(k.strzaly.traf.mag > 0);
  const b = promienEkranu(k, 933, 211);
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(a.o[i] - b.o[i]) < 1e-8 && a.d[i] === b.d[i]);
  const stan = [...k.cam.wstrzas];
  for (let i = 0; i < 10; i++) krokKamery(k, { ...we, dtGry: 0 });
  assert.deepEqual(k.cam.wstrzas, stan);
});

test('lekkie działa w automacie, obrona punktowa i strzały obcych bez kopnięcia i fałszywych zniszczeń', () => {
  const k = utworzKamere(), f = fizyka(), o = new OdczucieStrzalow(k);
  const wn = new Float64Array(ZD_WN);
  wn[0] = TYP_WN.SMIERC; wn[1] = 2; f.wnetrznosci.zdKroku = wn;
  f.walka.zd = pakiet(pd); f.walka.zd.nTarcz = 1; o.poKroku(f);
  f.walka.zd = pakiet(yamato, 3, 2); o.poKroku(f);
  assert.equal(hitMarkerActive(o.znak, f.czas), false);
  f.walka.zd = pakiet(ID_BRONI.indexOf('railgun_mk2')); o.poKroku(f);
  assert.equal(k.strzaly.kop.vx, 0);
  assert.equal(o.znak.t[HIT_MARK.HULL], f.czas);
  assert.ok(o.znak.t[HIT_MARK.KILL] < 0);
  f.wnetrznosci.zdKroku = wn.slice(); f.walka.zd = pakiet(); o.poKroku(f);
  assert.equal(o.znak.t[HIT_MARK.KILL], f.czas);
  o.reset();
  f.walka.zd = pakiet(); f.walka.zd.nTarcz = 1; f.walka.zd.nTrafien = 0;
  o.poKroku(f);
  assert.equal(o.znak.t[HIT_MARK.SHIELD], f.czas);
  assert.ok(o.znak.t[HIT_MARK.HULL] < 0);
});

test('stałe odczucie strzałów i ślady, znacznik na kanwie nad kursorem, reset i zmiana okrętu gaszą efekty', () => {
  const R = utworzRejestr(), wl = { value: 0 }, k = utworzKamere(1920,1080), f = fizyka();
  let kreski = 0;
  const g = { canvas: { width: 1920, height: 1080 }, save() {}, restore() {}, setTransform() {}, beginPath() {},
    moveTo() { kreski++; }, lineTo() {}, stroke() {} };
  const ctx = { przelaczniki: R, kam: k, fiz: f, okr3d: { zasoby: { slady: { wl } } }, F: { naZmianeOkretow: [] },
    kanwa: { ownerDocument: { getElementById: () => ({ getContext: () => g }) } }, punktCelownika: () => [0,0,0] };
  ustawSlady(ctx); modulOdczucia.start(ctx);
  assert.equal(wl.value, 1); assert.ok(ctx.odczucie.wl);
  const we = { dt: 1/60, u: { X: 0, Y: 0 }, poza: [0,0,0] };
  krokKamery(k, we);
  modulOdczucia.poKrokuFizyki(ctx); krokKamery(k, we);
  modulOdczucia.poRenderze(ctx, { cam: k.cam });
  assert.equal(kreski, 4);
  assert.ok(Math.abs(ctx.odczucie.p.x - 960) < 1e-6);
  assert.equal(R.ma('odczucieStrzalow'), false); assert.equal(R.ma('sladyTrafien'), false);
  ctx.F.naZmianeOkretow[0]('gracz');
  assert.equal(k.strzaly.kop.vx, 0); assert.equal(hitMarkerActive(ctx.odczucie.znak, f.czas), false);
  f.walka.zd = pakiet(); modulOdczucia.poKrokuFizyki(ctx);
  assert.ok(hitMarkerActive(ctx.odczucie.znak, f.czas));
  ctx.F.naZmianeOkretow[0]('reset');
  assert.equal(hitMarkerActive(ctx.odczucie.znak, f.czas), false);
});
