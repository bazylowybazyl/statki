// Klej strony świateł okrętów nowej gry (src/gra/swiatla/) na prawdziwej scenie rdzenia i prawdziwej kamerze gry: kursor → reflektor trafia
// w miejsce pod kursorem; prąd, skok i dok gaszą światła; trafienia z walki mrugają lampami; powietrze, kanał ringu i dym do snopu.
// node --test tests/swiatlaGra.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { scenaAi, saDaneOkretow } from './helpers/aiScena.mjs';

globalThis.window = globalThis.window || {};
globalThis.document = globalThis.document ?? { createElement: () => ({ width: 0, height: 0, getContext: () => null }) };
const blisko = (a, b, e, co) => assert.ok(Math.abs(a - b) <= e, `${co}: ${a} zamiast ${b} (±${e})`);
const { mocWNapedzie } = await import('../src/gra/swiatla/celowanie.js');
const { OSRODEK, OsrodekGry, gestoscKanalu, powietrzeCialaDoSnopu } = await import('../src/gra/swiatla/osrodek.js');
const { PRZELACZNIK_SNOPOW, SILA_SNOPOW, wlaczoneWRejestrze } = await import('../src/gra/swiatla/przelaczniki.js');
const { utworzWejscie } = await import('../src/3d/swiatlaOkretow/styk.js');
const { utworzRejestr } = await import('../src/gra/przelaczniki.js');

test('napęd: w skoku ciemno, w ładowaniu gaśnie z postępem', () => {
  assert.equal(mocWNapedzie(null), 1); assert.equal(mocWNapedzie({ warp: { state: 'idle' } }), 1); assert.equal(mocWNapedzie({ warp: { state: 'active' } }), 0);
  blisko(mocWNapedzie({ warp: { state: 'charging', charge: 1, chargeTime: 4 } }), 0.75, 1e-9, 'ładowanie');
});

test('przełączniki: „Światło tylko ze źródeł” na „dawne” gasi moduł, siła snopów z panelu', () => {
  const R = utworzRejestr();
  assert.equal(wlaczoneWRejestrze(null), true); assert.equal(wlaczoneWRejestrze(R), true, 'bez wpisu świecą');
  R.dodaj({ id: 'swiatloZrodla', nazwa: 'x', opis: 'x', opcje: [{ wartosc: 'nowe', etykieta: 'n' }, { wartosc: 'dawne', etykieta: 'd' }], domyslna: 'nowe', tryb: 'naZywo' });
  assert.equal(wlaczoneWRejestrze(R), true); R.ustaw('swiatloZrodla', 'dawne'); assert.equal(wlaczoneWRejestrze(R), false);
  assert.equal(R.dodaj({ ...PRZELACZNIK_SNOPOW }), 'delikatne');
  for (const o of PRZELACZNIK_SNOPOW.opcje) assert.ok(SILA_SNOPOW[o.wartosc] > 0);
});

test('ośrodek: dym narasta, płynie z prędkością miejsca, rzednie i znika; wybuch obok gęstnieje ten sam kłąb; najwyżej osiem', () => {
  const W = utworzWejscie().osrodek, O = new OsrodekGry(W);
  O.klatka(0.1); assert.deepEqual([W.n, W.tlo, W.powietrze], [0, 0, null]);
  O.dym(1000, 0, 0, 100, 0, 0, 200, 0.4, 10);
  O.klatka(0.02); assert.ok(W.n === 1 && W.kule[0].gestosc < 0.05, 'narasta, nie wyskakuje');
  for (let i = 0; i < 10; i++) O.klatka(0.1);
  const g = W.kule[0].gestosc; assert.ok(g > 0.25); blisko(W.kule[0].x, 1102, 1e-6, 'płynie'); assert.ok(W.tlo > 0 && W.tlo <= OSRODEK.poBitwie);
  O.dym(1150, 0, 0, 0, 0, 0, 200, 0.4, 10); for (let i = 0; i < 3; i++) O.klatka(0.1); assert.equal(W.n, 1); assert.ok(W.kule[0].gestosc > g);
  // seria rakiet w jedno miejsce: dym nie rzednie ani nie kurczy się w chwili kolejnego wybuchu
  let mg = W.kule[0].gestosc, mr = W.kule[0].r; for (let q = 0; q < 6; q++) { O.dym(1150, 0, 0, 0, 0, 0, 200, 0.35, 7); for (let i = 0; i < 6; i++) { O.klatka(1 / 60); assert.ok(W.kule[0].gestosc > 0.95 * mg && W.kule[0].r >= mr, `wybuch ${q}: gęstość ${mg} → ${W.kule[0].gestosc}, promień ${mr} → ${W.kule[0].r}`); mg = W.kule[0].gestosc; mr = W.kule[0].r; } }
  for (let i = 0; i < 20; i++) O.dym(1e4 * (i + 1), 0, 0, 0, 0, 0, 300, 0.5, 10);
  O.klatka(0.1); assert.equal(W.n, 8);
  for (let i = 0; i < 120; i++) O.klatka(0.1); assert.equal(W.n, 0); assert.equal(W.tlo, 0);
  // stojąca gra (pauza) nie rusza dymu
  O.dym(0, 0, 0, 0, 0, 0, 200, 0.4, 10); O.klatka(0.5); const s = W.kule[0].gestosc; O.klatka(0); assert.equal(W.kule[0].gestosc, s);
});

test('ośrodek: kanał ringu gęsty w środku i pusty poza nim; powietrze Ziemi gęste przy gruncie, na orbicie próżnia', () => {
  const K = { x: 1e6, y: -2e6, r: 9e5, pol: 1540 };
  blisko(gestoscKanalu(K, 1e6 + 9e5, -2e6, 0), OSRODEK.kanal, 1e-9, 'w kanale');
  assert.ok(gestoscKanalu(K, 1e6 + 9e5 + 1540 + 700, -2e6, 0) < OSRODEK.kanal); assert.equal(gestoscKanalu(K, 1e6 + 9.1e5, -2e6, 0), 0); assert.equal(gestoscKanalu(K, 1e6 + 9e5, -2e6, 5000), 0); assert.equal(gestoscKanalu(null, 0, 0, 0), 0);
  const k = { id: 'earth', x: 5e6, y: 3e6, R: 6.371e6 }, out = {};
  const d = powietrzeCialaDoSnopu(k, 500, out);
  assert.ok(d.gestosc > 0.9); assert.deepEqual([d.x, d.y], [5e6, -3e6]); assert.ok(d.h > 5000 && d.h < 12000, `skala wysokości ${d.h.toFixed(0)}`); assert.equal(d.R, 6.371e6 + 500);
  assert.ok(powietrzeCialaDoSnopu(k, 20000, out).gestosc < 0.12); assert.equal(powietrzeCialaDoSnopu(k, 140000, out), null); assert.equal(powietrzeCialaDoSnopu(null, 0, out), null);
});

test('gra: kursor prowadzi reflektor, prąd, skok i dok gaszą, trafienie mruga', { skip: !saDaneOkretow }, async () => {
  const THREE = await import('three/webgpu');
  const { Core3D } = await import('../src/3d/core3d.js');
  const { ObrazSwiatel } = await import('../src/3d/swiatlaOkretow/obrazSwiatel.js');
  const { modulSwiatel } = await import('../src/gra/swiatla/modul.js');
  const { KROK_REKORDU, POLE, RODZAJ } = await import('../src/3d/swiatlaOkretow/styk.js');
  const { ZasilanieObrazu } = await import('../src/3d/okretySzkielet/zasilanie.js');
  const { utworzKamere, krokKamery, rzutNaEkran } = await import('../src/gra/kamera.js');
  const { utworzUklad } = await import('../src/gra/uklad.js');
  const { AKCJE_GRY, akcjaZbocza, sciagaKlawiszy } = await import('../src/gra/akcje.js');
  const { POWER_ON, POWER_OFF } = await import('../src/game/shipPower.js');
  const { ID_BRONI, ZD_TRAF } = await import('../src/okrety-szkielet/walka/walka.js');
  assert.equal(akcjaZbocza('Semicolon'), 'okret.reflektor');
  assert.equal(AKCJE_GRY.filter((a) => a.klawisze.includes('Semicolon')).length, 1, 'klawisz ; ma jedną akcję');
  assert.match(sciagaKlawiszy(), /; reflektor za kursorem/);

  // obraz bez karty: część obrazu ma własne testy, tu liczą się rekordy
  for (const [k, f] of Object.entries({ start: () => true, swiatla() {}, mapy() {}, zgas() {}, pamiec: () => 0 })) ObrazSwiatel.prototype[k] = f;
  const fiz = await scenaAi('atlas', ['bellator']), u = utworzUklad(6e6, -5e6), W = 1600, H = 900, kam = utworzKamere(W, H), kroki = [], napisy = [], bledy = [];
  const obrazy = fiz.okrety.map((ok) => {
    const grupa = new THREE.Group(), r = ok.model.ramaM, R = r.R;
    grupa.matrixAutoUpdate = false;
    grupa.matrix.set(R[0], R[1], R[2], u.X + r.o[0], R[3], R[4], R[5], u.Y + r.o[1], R[6], R[7], R[8], r.o[2], 0, 0, 0, 1);
    grupa.updateMatrixWorld(true);
    const zasilanie = new ZasilanieObrazu(ok.d);
    zasilanie.ustaw(ok, 0);
    return { okret: ok, d: ok.d, partie: { poza: ok.stan.poza, lot: ok.stan.lot, grupa, zasilanie }, rama: { pos: r.o, R } };
  });
  const gracz = obrazy.find((o) => o.okret === fiz.gracz), kamera = new THREE.PerspectiveCamera(50, W / H, 5, 2e5);
  let teraz = 0;
  Core3D.height = H; Core3D.fx = { grid: {}, addStep: (s) => { kroki.push(s); return s; } };
  Core3D.getPassCamera = () => kamera; Core3D.frameNowMs = () => teraz;
  const ctx = { fiz, u, kam, S: { mysz: { x: W / 2, y: H / 2 } }, F: { naZmianeOkretow: [] }, stan: { ship: {} }, przelaczniki: utworzRejestr(), komunikatWalki: (t) => napisy.push(t), zglos: (t) => bledy.push(t),
    okr3d: { obrazy, obrazGracza: () => gracz } };
  await modulSwiatel.start(ctx);
  assert.deepEqual(bledy, []);
  assert.deepEqual(kroki.map((k) => [k.name, k.order]), [['światła okrętów', 11], ['światła okrętów: mapy cienia', -10]]);
  assert.equal(ctx.przelaczniki.wartosc('snopySwiatel'), 'delikatne'); ctx.przelaczniki.ustaw('snopySwiatel', 'wyrazne'); assert.equal(modulSwiatel.obraz.wej.snopy, 1.8);

  const p = gracz.rama.pos;
  krokKamery(kam, { dt: 0, u, poza: p, v: [0, 0] });
  const c = kam.cam;
  kamera.position.set(c.position.x, c.position.y, c.position.z); kamera.quaternion.set(c.quaternion.x, c.quaternion.y, c.quaternion.z, c.quaternion.w); kamera.updateMatrixWorld(true);
  const S = modulSwiatel.obraz, klatka = (n = 1) => {
    for (let i = 0; i < n; i++) { teraz += 33; modulSwiatel.przedRenderem(ctx, { dtK: 0.033, dtGry: 0.033 }); kroki[0].lights({ grid: Core3D.fx.grid }); }
    return Array.from({ length: S.rekordy.n }, (_, i) => S.rekordy.dane.slice(i * KROK_REKORDU, (i + 1) * KROK_REKORDU));
  };
  const moje = (L, r) => L.filter((l) => l[POLE.RODZAJ] === r && obrazy[l[POLE.OKRET]] === gracz), swieci = (L, r) => moje(L, r).filter((l) => l[POLE.I] > 0);
  let L = klatka(120);
  assert.equal(swieci(L, RODZAJ.REFLEKTOR).length, 2); assert.ok(swieci(L, RODZAJ.PODSWIETLENIE).length >= 20);
  assert.ok(L.some((l) => l[POLE.RODZAJ] === RODZAJ.REFLEKTOR && obrazy[l[POLE.OKRET]] !== gracz && l[POLE.I] > 0), 'Bellator też świeci');
  assert.equal(swieci(L, RODZAJ.SZUKACZ).length, 0, 'domyślnie wyłączony');

  const kadlub = (lista) => swieci(lista, RODZAJ.PODSWIETLENIE).map((q) => [q[POLE.X], q[POLE.Y], q[POLE.Z], q[POLE.CB], q[POLE.SUFIT]]);
  assert.equal(ctx.przelaczniki.wartosc('lampyKadluba'), 'obecne');
  ctx.przelaczniki.ustaw('lampyKadluba', 'kierunkowe');
  const po = kadlub(klatka());
  assert.equal(po.length, kadlub(L).length);
  assert.notDeepEqual(po, kadlub(L));
  assert.ok(po.some((l) => l[4] > 0));
  const { STAN_CIENIA } = await import('../src/3d/slonce/cienCial.js');
  const stanCienia = { ...STAN_CIENIA }, okna = gracz.partie.zasilanie.jasnoscOkien;
  assert.equal(okna.value, 1, 'w Słońcu bez zmiany');
  try {
    Object.assign(STAN_CIENIA, { aktywny: true, wlaczony: true, slonce: { x: u.X + 1e9, y: u.Y, z: 0, R: 1e7 },
      wszystkie: [{ x: u.X + 1e7, y: u.Y, z: 0, R: 5e6, atm: 0, zasieg: [1e12, 2e12], tint: [1, 1, 1] }], nWszystkich: 1 });
    klatka();
    assert.ok(okna.value > 0 && okna.value < 1, 'słabsza poświata okien w cieniu');
    assert.equal(obrazy.find((o) => o !== gracz).partie.zasilanie.jasnoscOkien.value, 1, 'Bellator bez zmiany');
    ctx.przelaczniki.ustaw('lampyKadluba', 'obecne');
    klatka();
    assert.equal(okna.value, 1, 'powrót w cieniu');
  } finally { Object.assign(STAN_CIENIA, stanCienia); }
  assert.deepEqual(kadlub(klatka()), kadlub(L));

  assert.equal(modulSwiatel.akcja('lot.naprzod', ctx), false); assert.equal(modulSwiatel.akcja('okret.reflektor', ctx), true);
  // miejsce na wysokości okrętu, przed dziobem i w prawo (okręt patrzy na północ); kursor stoi na jego rzucie
  const cel = [p[0] + 900, p[1] + 2600, p[2]], e = rzutNaEkran(c, u.X + cel[0], u.Y + cel[1], cel[2]);
  ctx.S.mysz.x = e.x; ctx.S.mysz.y = e.y;
  const [l] = swieci(klatka(120), RODZAJ.SZUKACZ);
  assert.ok(l, 'świeci');
  const k = [u.X + cel[0] - l[POLE.X], u.Y + cel[1] - l[POLE.Y], cel[2] - l[POLE.Z]], dl = Math.hypot(...k), kat = Math.acos(Math.min(1, (k[0] * l[POLE.AX] + k[1] * l[POLE.AY] + k[2] * l[POLE.AZ]) / dl)) * 180 / Math.PI;
  assert.ok(kat < 0.3, `oś lampy mija cel o ${kat.toFixed(2)}°`);
  assert.equal(modulSwiatel.liniaHud(), 'reflektor za kursorem');
  // stały kąt narzędzi i powrót do kursora
  modulSwiatel.hak(ctx).kat(-30);
  const [m] = swieci(klatka(120), RODZAJ.SZUKACZ), R = gracz.rama.R;
  blisko(Math.atan2(R[1] * m[POLE.AX] + R[4] * m[POLE.AY] + R[7] * m[POLE.AZ], R[0] * m[POLE.AX] + R[3] * m[POLE.AY] + R[6] * m[POLE.AZ]) * 180 / Math.PI, -30, 0.1, 'kąt narzędzi');
  modulSwiatel.hak(ctx).kat(null);

  // trafienie z pakietu walki: mruga tylko trafiony okręt, pakiet czyta się raz, rakieta zostawia dym
  const spokoj = klatka(60), T = new Float64Array(ZD_TRAF), r = gracz.okret.model.zRamy(960, 54, 40, [0, 0, 0]), moc = (Q) => Q.map((q) => q[POLE.I]).reduce((a, b) => a + b, 0);
  T.set([r[0], r[1], r[2], 0, 0, 1, 0, 0, 0, ID_BRONI.indexOf('special_yamato_cannon'), fiz.gracz.id, 3, 1, -1]);
  const zapas = fiz.walka.zd; fiz.walka.zd = { trafienia: T, nTrafien: 1 };
  modulSwiatel.poKrokuFizyki(ctx); modulSwiatel.poKrokuFizyki(ctx);
  assert.equal(S.wej.osrodek.n, 0); let naj = Infinity; for (let i = 0; i < 10; i++) naj = Math.min(naj, moc(swieci(klatka(), RODZAJ.REFLEKTOR)));
  assert.ok(naj < 0.93 * moc(swieci(spokoj, RODZAJ.REFLEKTOR)), 'lampy przygasły'); assert.equal(S.wej.osrodek.n, 1, 'jeden kłąb dymu');
  fiz.walka.zd = zapas;

  // śmierć okrętu zostawia chmurę, skok i dok gaszą światła gracza, brak prądu wyłącza reflektor
  const b = obrazy.find((o) => o !== gracz).okret; b.zniszczony = true; klatka(); assert.equal(S.wej.osrodek.n, 2); b.zniszczony = false;
  fiz.napedStan = { warp: { state: 'active' } }; assert.equal(swieci(klatka(80), RODZAJ.REFLEKTOR).length, 0); fiz.napedStan = null;
  fiz.dokStan = { faza: 'stoi' }; klatka(80); assert.equal(modulSwiatel.moc, 0); fiz.dokStan = null; assert.equal(swieci(klatka(80), RODZAJ.SZUKACZ).length, 1);
  fiz.gracz.shipPower = { state: POWER_OFF, t: 0 }; gracz.partie.zasilanie.ustaw(fiz.gracz, 0);
  assert.equal(swieci(klatka(30), RODZAJ.SZUKACZ).length, 0); assert.equal(modulSwiatel.szukacz, false);
  modulSwiatel.akcja('okret.reflektor', ctx); assert.equal(modulSwiatel.szukacz, false, 'bez prądu odmowa');
  assert.deepEqual(napisy, ['REFLEKTOR ZA KURSOREM: WŁ.', 'REFLEKTOR BEZ ZASILANIA']);
  fiz.gracz.shipPower = { state: POWER_ON, t: 0 };
  // „dawne”: moduł zgaszony w całości
  ctx.przelaczniki.dodaj({ id: 'swiatloZrodla', nazwa: 'x', opis: 'x', opcje: [{ wartosc: 'nowe', etykieta: 'n' }, { wartosc: 'dawne', etykieta: 'd' }], domyslna: 'dawne', tryb: 'naZywo' });
  assert.equal(klatka().length, 0); assert.equal(S.wej.wl, false);
});

test('pas asteroid: nad Ziemią i przy ringu świeci nasza para, w gęstym polu para pasa, granica nie mruga', async () => {
  const { wPylePasa } = await import('../src/gra/swiatla/osrodek.js'), { createBeltWorld } = await import('../src/game/beltWorld.js'), { zbudujUklad } = await import('../src/gra/mapaUkladu.js');
  const u = zbudujUklad(), pas = createBeltWorld({ planets: u.planets, sun: u.SUN, auToWorld: u.auInWorldUnits }), Z = u.planets.find((k) => k.id === 'earth');
  for (const [dx, dy] of [[0, 0], [45000, 0], [-60000, 30000], [0, 250000]]) assert.equal(wPylePasa(pas.field, Z.x + dx, Z.y + dy), false, `Ziemia ${dx}, ${dy}`);
  const S = (pas.field.familyPeaks() || pas.field._famPeaks).filter((s) => pas.field.densityAt(s.x, s.y) > 0); assert.ok(S.length); assert.ok(S.filter((q) => wPylePasa(pas.field, q.x, q.y)).length > 0.9 * S.length, 'szczyty pola');
  const pole = (cluster) => ({ sampleMacro: (x, y, m) => { m.cluster = cluster; m.rim = 0; return m; } });
  assert.equal(wPylePasa(pole(0.06), 0, 0, false), false); assert.equal(wPylePasa(pole(0.06), 0, 0, true), true, 'raz w pyle, zostaje do wyraźnego wyjścia'); assert.equal(wPylePasa(pole(0.01), 0, 0, true), false); assert.equal(wPylePasa(null, 0, 0, true), false);
});

test('strażnik: reflektor nie rusza wykrywania, moduł nie używa starych snopów', () => {
  const src = ['modul', 'celowanie', 'osrodek', 'przelaczniki', 'akcje'].map((f) => readFileSync(new URL(`../src/gra/swiatla/${f}.js`, import.meta.url), 'utf8')).join('\n');
  assert.doesNotMatch(src, /snopy3D|zdalna|wKrokach|sygnatur|Math\.random/);
});
