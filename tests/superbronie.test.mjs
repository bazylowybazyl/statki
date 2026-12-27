import test from 'node:test';
import assert from 'node:assert/strict';
import { scenaAi, saDaneOkretow } from './helpers/aiScena.mjs';
import { SUPERBRON, POL_CIECIA, odcinekCiecia, emiter } from '../src/okrety-szkielet/walka/superbronie.js';
import { CelownikSuperbroni, kierunekGestu } from '../src/gra/walka/superbronie.js';
import { DT } from '../src/okrety-szkielet/stale.js';
import { zbierzKrok, zastosujKrok } from '../src/okrety-szkielet/migawka.js';

const modele = { skip: !saDaneOkretow };
async function strzelnica() {
  const sc = await scenaAi('atlas'), p = emiter(sc.gracz, []);
  const cele = [3000,6000].map((d,i) => sc.walka.okretId(sc.dodajOkret('bellator', {
    x:p[0]+d, y:p[1], z:p[2], kurs:Math.PI/2, strona:i ? 'neutralni' : 'piraci', ai:false
  })));
  sc.tarczeWl = true;
  sc.krok();
  return { sc, S:sc.superbronie, s:sc.superbronie.stan, p, cele, cel:{okret:cele[0].id, lokalny:[0,0,0]} };
}

test('Hexlance przebija dwa okręty i obie tarcze, leci po prostej także za celem', modele, async () => {
  const { sc, S, s, cele, cel } = await strzelnica();
  const tarcze = cele.map(o => o.tarcza.val);
  assert.ok(tarcze.every(v => v > 0));
  assert.equal(S.uruchom('hexlance', cel), 'ok');
  const h = SUPERBRON.hexlance;
  for (let i=1; i<Math.round(h.karta.chargeTime/DT); i++) sc.krok();
  assert.equal(s.faza, 'ladowanie');
  assert.equal(s.belki, 0);
  sc.krok();
  assert.equal(s.faza, 'strzal');
  assert.equal(s.hexlance, h.karta.cooldown);
  for (let i=0; i<100; i++) sc.krok();
  assert.equal(s.faza, '');
  assert.equal(s.tarcze, 2);
  assert.ok(s.plyty > 0 && s.belki > 0);
  assert.ok(cele.every((o,i) => o.zerwLicz > 0 && o.tarcza.val < tarcze[i]));
  assert.equal(sc.gracz.zerwLicz, 0);
  // Początek ramy M Bellatora jest przesunięty względem środka masy.
  const k = h.zasieg / Math.hypot(s.cx-s.ax, s.cy-s.ay, s.cz-s.az);
  assert.ok(Math.abs(s.bx - s.ax - (s.cx-s.ax)*k) < 1e-6);
  assert.ok(Math.abs(s.by - s.ay - (s.cy-s.ay)*k) < 1e-6);
  assert.ok(Math.abs(s.bz - s.az - (s.cz-s.az)*k) < 1e-6);
  assert.equal(S.uruchom('hexlance', cel), 'czekaj');
  for (let i=100; i<Math.round(h.karta.cooldown/DT); i++) S.krok();
  assert.equal(s.hexlance, 0);
});

for (const poziom of [0,1]) test('Gungnir tnie wyłącznie wskazany kadłub ' + (poziom ? 'w poprzek' : 'od dołu'), modele, async () => {
  const { sc, S, s, cele, cel } = await strzelnica();
  assert.equal(S.uruchom('gungnir', cel, poziom), 'ok');
  const o = cele[0], za = cele[1], start = za.tarcza.val;
  const kroki = Math.round(SUPERBRON.gungnir.karta.chargeTime / DT);
  for (let i=0; i<kroki; i++) sc.krok();
  assert.equal(s.faza, 'strzal');
  const a = poziom ? 'by' : 'bz', c = poziom ? 'cy' : 'cz';
  assert.ok(s[a] < s[c]);
  for (let i=0; i<60; i++) sc.krok();
  assert.ok(s[a] > s[c]);
  for (let i=0; i<55; i++) sc.krok();
  assert.equal(s.faza, '');
  assert.equal(s.tarcze, 1);
  assert.ok(s.belki && s.plyty && o.zerwLicz);
  assert.ok(o.model.bodies.length > 1);
  if (!poziom) {
    const [a,b] = o.model.bodies;
    const odleglosc = () => Math.hypot(a.pos.x-b.pos.x, a.pos.y-b.pos.y, a.pos.z-b.pos.z);
    const d = odleglosc();
    for (let i=0; i<30; i++) sc.krok();
    assert.ok(odleglosc() > d + 10, 'połówki oddalają się po cięciu');
  }
  assert.equal(za.zerwLicz, 0);
  assert.equal(za.tarcza.val, start);
  assert.equal(S.uruchom('gungnir', cel), 'czekaj');
});

test('Blokady, utrata celu i anulowanie ładowania nie zużywają strzału', modele, async () => {
  const { sc, S, s, cel, cele } = await strzelnica();
  assert.equal(S.uruchom('gungnir', {punkt:[1000,0,0]}), 'cel');
  assert.equal(S.uruchom('hexlance', {punkt:[NaN,0,0]}), 'cel');
  assert.equal(S.uruchom('hexlance', {punkt:[1e6,0,0]}), 'zasieg');
  assert.equal(S.uruchom('gungnir', {...cel, okret:sc.gracz.id}), 'cel');
  assert.equal(S.uruchom('gungnir', cel), 'ok');
  assert.equal(S.uruchom('hexlance', cel), 'zajeta');
  assert.equal(S.uruchom('anuluj'), 'anulowano');
  sc.naped = {warp:{state:'jump'}};
  assert.equal(S.uruchom('hexlance', cel), 'blokada');
  sc.naped = null;
  assert.equal(S.uruchom('gungnir', cel), 'ok');
  const y = s.cy;
  cele[0].model.bodies[0].vel.y = 75;
  sc.krok();
  assert.ok(s.cy > y);
  sc.usunOkret(cel.okret);
  S.krok();
  assert.equal(s.wynik, 'utrata');
  assert.equal(s.strzal, 0);
  assert.equal(s.gungnir, 0);
  assert.equal(s.faza, '');
  assert.equal(S.uruchom('hexlance', {punkt:[3000,0,0]}), 'ok');
  sc.gracz.zniszczony = true; S.krok();
  assert.equal(s.wynik, 'blokada');
  assert.equal(s.hexlance, 0);
});

test('Migawka niesie postęp i anulowanie do lustra, w spoczynku nie kopiuje stanu', modele, async () => {
  const sc = await scenaAi(), lustro = await scenaAi(), S = sc.superbronie;
  assert.equal(zbierzKrok(sc,0).superbron, null);
  S.uruchom('hexlance', {punkt:[3000,0,0]});
  sc.krok();
  const k = zbierzKrok(sc,0);
  S.uruchom('anuluj');
  zastosujKrok(lustro,k);
  assert.equal(lustro.superbronie.stan.faza, 'ladowanie');
  assert.ok(lustro.superbronie.stan.u > 0);
  zastosujKrok(lustro,zbierzKrok(sc,0));
  assert.equal(lustro.superbronie.stan.wynik, 'anulowano');
  assert.equal(zbierzKrok(sc,0).superbron, null);
  lustro.reset();
  assert.equal(lustro.superbronie.stan.nr, 0);
});

test('Podgląd i wiązka mają stałą długość i oś poprzeczną również przy celu w zenicie', () => {
  const od = [], koniec = [];
  for (const poziom of [-1,0,1]) for (const c of [[10,-10,5],[0,0,10]]) {
    odcinekCiecia([0,0,0], c, poziom, od, koniec);
    const d = koniec.map((v,i) => v-od[i]);
    assert.ok(Math.abs(Math.hypot(...d) - POL_CIECIA*2) < 1e-8);
    assert.ok(koniec.every((v,i) => Math.abs((v+od[i])/2 - c[i]) < 1e-8));
    if (poziom) assert.equal(d[0]*c[0]+d[1]*c[1],0);
    else assert.ok(d[2] > 0);
  }
});

test('Kliknięcie blokuje środek, przeciąganie zmienia oś, PPM anuluje bez strzału', modele, async () => {
  const { sc, cel } = await strzelnica(), wyslane = [];
  const ctx = { fiz:sc, F:{superbron:(...args)=>wyslane.push(args)}, S:{}, kam:{cam:{prawo:[0,1,0]}} };
  const ui = new CelownikSuperbroni(ctx, () => cel);
  const klik = {clientX:100,clientY:100,button:0}, bok = {...klik,clientX:120};
  assert.equal(kierunekGestu(11,0),false);
  assert.equal(kierunekGestu(25,40),false);
  // jak strzelać, mówi wiersz nad taśmą broni; przy kursorze nie ma napisów
  const wiersze = []; ctx.komunikat = (t) => wiersze.push(t);
  ui.wybierz('gungnir');
  assert.equal(wiersze[0], 'Gungnir: lewy przycisk strzela, z przeciągnięciem w bok tnie w poprzek, prawy anuluje');
  ui.wskaznik('down', klik);
  cel.lokalny[0] = 123;
  ui.wskaznik('move', bok);
  assert.ok(ui.bok);
  ui.wskaznik('up', bok);
  assert.deepEqual(wyslane[0], ['gungnir',{okret:cel.okret,lokalny:[0,0,0]},1]);
  sc.superbronie.stan.nr++; ui.poKroku();
  ui.wybierz('gungnir');
  ui.wskaznik('down', klik); ui.wskaznik('up', klik);
  assert.equal(wyslane[1][2],0);
  sc.superbronie.stan.nr++; ui.poKroku();
  ui.wybierz('hexlance');
  ui.wskaznik('down', klik); ui.wskaznik('move', {...klik,button:2,buttons:3});
  ui.wskaznik('up', klik);
  assert.equal(wyslane.length,2);
  ui.wybierz('hexlance');
  ui.wskaznik('down', klik); ui.wskaznik('up', klik);
  ui.wskaznik('down', {...klik,button:2});
  assert.deepEqual(wyslane.at(-1),['anuluj']);
});
