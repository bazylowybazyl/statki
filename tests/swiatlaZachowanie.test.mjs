// Zachowanie świateł okrętów nowej gry (`src/3d/swiatlaOkretow/`: zachowanie, oprawyOkretow, oprawyStale): rozpalanie i gaszenie, trafienia,
// odpadła płyta, ustępowanie z odległością bez przeskoków, limity klatki, reflektor za myszą w 3D, frakcje, oprawy nieruchome, ściany,
// stojący zegar, brak alokacji. Same rekordy lamp, bez karty i bez obrazu.
// node --test tests/swiatlaZachowanie.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

globalThis.window = globalThis.window || {};
globalThis.document = globalThis.document ?? { createElement: () => ({ width: 0, height: 0, getContext: () => null }) };
const THREE = await import('three/webgpu');
const { Core3D } = await import('../src/3d/core3d.js');
const { CIEN, KROK_REKORDU, POLE, RODZAJ, RekordySwiatel, utworzWejscie } = await import('../src/3d/swiatlaOkretow/styk.js');
const { LAMPY, LIMITY, OprawyOkretow, zasiegReflektora } = await import('../src/3d/swiatlaOkretow/oprawyOkretow.js');
const Z = await import('../src/3d/swiatlaOkretow/zachowanie.js');
const { odczytOpraw } = await import('../src/3d/swiatlaOkretow/oprawyModelu.js');
const { FRAKCJE, frakcjaModelu } = await import('../src/3d/swiatlaOkretow/frakcje.js');
const { ZasilanieObrazu } = await import('../src/3d/okretySzkielet/zasilanie.js');
const { POZA_FLOAT, LOT_FLOAT } = await import('../src/okrety-szkielet/plyty/plyty.js');
const { STAN_CIENIA } = await import('../src/3d/slonce/cienCial.js');
const { POWER_OFF, POWER_SHUTDOWN, POWER_STARTUP } = await import('../src/game/shipPower.js');
const { NAV_BLINK_PATTERNS, navPhaseFromId } = await import('../src/data/shipNavLights.js');

const X = 6e6, Y = -5e6, D = Math.PI / 180;
let teraz = 0;
Core3D.frameNowMs = () => teraz;
const blisko = (a, b, e, co) => assert.ok(Math.abs(a - b) <= e, `${co}: ${a} zamiast ${b} (±${e})`);

// ── atrapy: kadłub z czterech płyt i świat okrętów jak `SwiatOkretow3D` ──
const PLYT = 4, PELNY_LUK = Array(13).fill(-40);
/** Miejsca lamp próbnego kadłuba o długości `dl`: para na dziobie (płyty 0 i 1), szukacz (2), nawigacyjne i podświetlenie (3). */
const miejsca = (dl, dol = PELNY_LUK) => odczytOpraw({
  reflektory: [[0, 0.48 * dl, 0.1 * dl, 0.03 * dl, 5], [1, 0.48 * dl, -0.1 * dl, 0.03 * dl, 5]], szukacz: [2, 0.2 * dl, 0, 0.06 * dl, 8, ...dol],
  nawigacyjne: [[0.4, 0], [0, 1], [-0.45, 2]].flatMap(([x, m]) => [1, -1].map((b) => [3, x * dl, b * 0.15 * dl, 0, 0, b, 0, 0, 0, 1, 1.2, b, m, 0])),
  podswietlenie: Array.from({ length: 12 }, (_, i) => { const b = i & 1 ? -1 : 1; return [3, (0.3 - 0.05 * i) * dl, b * 0.12 * dl, 10, 0, -0.42 * b, 0.907, 0, 0.907 * b, 0.42, 6, 0.1 * dl, 0.8, 42, 30, 0, b, 0, -0.5, i % 4]; })
}, dl);
const swiat = { obrazy: [], obrazGracza: () => swiat.obrazy[0] ?? null };
const rek = new RekordySwiatel(), wej = utworzWejscie(), M = new OprawyOkretow(swiat, rek, wej);
function okret(id, x = 0, y = 0, z = 0, { dl = 600, kurs = 0, pochyl = 0, przechyl = 0, stan = null, klucz = 'hasta' } = {}) {
  const nazwa = `${klucz}:${dl}`, d = { klucz: nazwa, com: [0, 0, 0], obrys: { x0: -dl / 2, x1: dl / 2, y0: -0.15 * dl, y1: 0.15 * dl, z0: -0.05 * dl, z1: 0.05 * dl }, glb: { partie: [] } };
  if (!M.modele.has(nazwa)) M.modele.set(nazwa, miejsca(dl));
  const grupa = new THREE.Group();
  grupa.rotation.set(przechyl * D, -pochyl * D, kurs * D, 'ZYX'); grupa.position.set(X + x, Y + y, z); grupa.updateMatrixWorld(true);
  const poza = new Float32Array(PLYT * POZA_FLOAT);
  for (let o = 0; o < PLYT; o++) poza[o * POZA_FLOAT] = poza[o * POZA_FLOAT + 5] = poza[o * POZA_FLOAT + 10] = 1;
  const okr = { id, d, dzialajacy: true, zniszczony: false, shipPower: stan }, zasilanie = new ZasilanieObrazu(d);
  zasilanie.ustaw(okr, 0);
  return { d, okret: okr, partie: { poza, lot: new Float32Array(PLYT * LOT_FLOAT), grupa, zasilanie } };
}
const oko = new Float64Array(16);
const patrz = (x, y, z) => { oko[12] = X + x; oko[13] = Y + y; oko[14] = z; };
/** `ile` klatek co `dt` sekund → rekordy jako obiekty. */
function klatki(obrazy, ile = 1, dt = 1 / 30, w = {}) {
  swiat.obrazy = obrazy;
  Object.assign(wej, { moc: 1, mocInnych: 1, ...w });
  for (let i = 0; i < ile; i++) { teraz += dt * 1000; M.klatka(null, oko, 1500); }
  return rekordy();
}
const rekordy = () => Array.from({ length: rek.n }, (_, i) => { const o = i * KROK_REKORDU, r = {}; for (const k in POLE) r[k] = rek.dane[o + POLE[k]]; return r; });
const rodz = (L, r) => L.filter((l) => l.RODZAJ === r), refl = (L) => rodz(L, RODZAJ.REFLEKTOR), swieca = (L) => L.filter((l) => l.I > 0 || l.J > 0 || l.S > 0);
/** Lampy kadłuba (odblask reflektora ma ten sam rodzaj, ale nie ma szkła). */
const kadl = (L) => rodz(L, RODZAJ.PODSWIETLENIE).filter((l) => l.BRYLA > 0 || l.S > 0), odbl = (L) => rodz(L, RODZAJ.PODSWIETLENIE).filter((l) => l.I > 0 && !(l.S > 0));
const nowaScena = () => { M.wyczysc(); wej.szukacz.wl = false; wej.sciany.n = 0; M.stale.wyczysc(); };
const PELNO = 120;     // klatek do pełnej mocy

test('rozpalanie narasta od żaru do barwy frakcji; Terra Nova szybko, Mars powoli', () => {
  patrz(0, -700, 900); nowaScena();
  const g = okret(1), pierwsza = refl(klatki([g]));
  assert.ok(pierwsza[0].I < 0.2 * LAMPY.reflektor.I, 'pierwsza klatka prawie ciemna');
  let byla = 0;
  for (let i = 0; i < 40; i++) { const q = refl(klatki([g]))[0].J; assert.ok(q >= byla - 1e-9, 'jasność tylko rośnie'); byla = q; }
  assert.ok(pierwsza[0].CB < 0.4 && refl(klatki([g], PELNO))[0].CB > 0.85, 'z żaru do bieli');
  const poPol = (klucz) => { nowaScena(); const o = okret(1, 0, 0, 0, { klucz }); klatki([o]); return refl(klatki([o], 15))[0].ZAR; };
  M.modele.clear();
  assert.ok(frakcjaModelu('supercapital-mars') === FRAKCJE.mars && frakcjaModelu('iron-skull') === FRAKCJE.piraci && frakcjaModelu('jacht-tn') === FRAKCJE.cywile && frakcjaModelu('atlas') === FRAKCJE.tn);
  assert.ok(FRAKCJE.mars.zaplon > 2 * FRAKCJE.tn.zaplon && poPol('hasta') > 0.5);
});

test('para reflektorów z daleka zamienia się w jeden prawdziwy snop o tej samej ilości światła, bez przeskoku', () => {
  nowaScena(); patrz(0, -700, 900);
  const g = okret(1), pelne = refl(klatki([g], PELNO)), suma = (L) => L.reduce((s, l) => s + l.J, 0);
  assert.equal(pelne.filter((l) => l.J > 0).length, 2);
  assert.ok(pelne.every((l) => l.CIEN === CIEN.DUZY), 'gracz z bliska ma duże mapy cienia');
  // powolne oddalanie od 1500 do 20 px długości i z powrotem: jasność snopów zmienia się płynnie
  let byla = null, najwiekszy = 0;
  const pol = (px) => { const o = 600 * 1500 / px + 300; patrz(0, -0.6 * o, 0.8 * o); const L = klatki([g]); const s = [0, 1].map((i) => refl(L)[i]?.J ?? 0); if (byla) for (const i of [0, 1]) najwiekszy = Math.max(najwiekszy, Math.abs(s[i] - byla[i])); byla = s; return L; };
  for (let px = 700; px > 6; px *= 0.985) pol(px);
  assert.equal(swieca(pol(6)).length, 0, 'najmniejszy na ekranie nie świeci');
  for (let px = 6; px < 700; px *= 1.015) pol(px);
  byla = null; for (let i = 0; i < 40; i++) { pol(14); byla = null; }
  const punkty = swieca(pol(14)); assert.ok(punkty.length === 4 && punkty.every((l) => l.I === 0 && l.J === 0), `z bardzo daleka cztery same szkła, jest ${punkty.length}`);
  for (let px = 14; px < 700; px *= 1.015) pol(px);
  assert.ok(najwiekszy < 0.12 * suma(pelne), `skok jasności snopu ${najwiekszy.toFixed(4)} między klatkami`);
  let L; for (let i = 0; i < 40; i++) L = pol(70);
  const jeden = refl(L).filter((l) => l.J > 0);
  assert.equal(jeden.length, 1);
  blisko(jeden[0].J, suma(pelne), 1e-6, 'jedna lampa niesie światło pary');
  for (let i = 0; i < 40; i++) L = pol(30);
  assert.ok(refl(L).every((l) => l.J === 0 && l.I === 0) && swieca(L).length > 0, 'dalej zostają same szkła');
});

test('zapas na powrót: okręt na granicy poziomu nie mruga', () => {
  const P = Z.ZACHOWANIE.progi;
  for (const [i, p] of P.entries()) {
    assert.equal(Z.poziomSwiatel(p * 1.05, i), i, 'jeszcze nie wyżej'); assert.equal(Z.poziomSwiatel(p * 0.95, i + 1), i + 1, 'jeszcze nie niżej');
    assert.equal(Z.poziomSwiatel(p * 1.13, i), i + 1); assert.equal(Z.poziomSwiatel(p * 0.87, i + 1), i);
  }
});

test('gaszenie: brak prądu, rozruch, wrak, śmierć, ukrycie, skok; obudowa zostaje na kadłubie', () => {
  patrz(0, -700, 900);
  const po = (zmien, w) => { nowaScena(); const o = okret(1), k = okret(2, 400, 0); klatki([o, k], PELNO); zmien(k, o); k.partie.zasilanie.ustaw(k.okret, 0); return klatki([o, k], PELNO, 1 / 30, w).filter((l) => l.OKRET === 1); };
  assert.ok(swieca(po(() => {})).length > 10);
  for (const [co, zmien] of Object.entries({
    'bez zasilania': (k) => { k.okret.shipPower = { state: POWER_OFF, t: 0 }; }, 'początek rozruchu': (k) => { k.okret.shipPower = { state: POWER_STARTUP, t: 0.3 }; },
    zniszczony: (k) => { k.okret.zniszczony = true; }, wrak: (k) => { k.okret.dzialajacy = false; }
  })) {
    const L = po(zmien);
    assert.equal(swieca(L.filter((l) => l.RODZAJ !== RODZAJ.NAWIGACYJNA)).length, 0, co);
    assert.ok(L.filter((l) => l.BRYLA > 0).length >= 14, `${co}: obudowy lamp dalej stoją na kadłubie`);
  }
  assert.equal(po((k) => { k.partie.grupa.visible = false; }).length, 0, 'ukryty okręt nie ma nawet obudów');
  // gracz ma `dzialajacy` = false (pole kukieł), a świeci
  nowaScena(); const g = okret(1); g.okret.dzialajacy = false;
  assert.equal(refl(klatki([g], PELNO)).filter((l) => l.I > 0).length, 2);
  // skok gasi gracza, reszta świeci
  const s = klatki([g, okret(2, 400)], 2, 1 / 30, { moc: 0 });
  assert.equal(swieca(s.filter((l) => l.OKRET === 0)).length, 0); assert.ok(swieca(s.filter((l) => l.OKRET === 1)).length > 0);
});

test('szkło stygnie po zgaszeniu: światło znika, żar gaśnie powoli', () => {
  nowaScena(); patrz(0, -700, 900);
  const g = okret(1); klatki([g], PELNO);
  g.okret.shipPower = { state: POWER_OFF, t: 0 }; g.partie.zasilanie.ustaw(g.okret, 0);
  const [l] = refl(klatki([g], 6));
  assert.ok(l.I === 0 && l.ZAR > 0.1 && l.ZAR < 0.3 && l.CB < l.CR, JSON.stringify([l.I, l.ZAR, l.CB]));
  assert.ok(refl(klatki([g], 400))[0].ZAR < 0.01);
});

test('lampa ginie z płytą: odpadła, odcięta część, wygięcie ponad 35°', () => {
  patrz(0, -700, 900);
  const po = (zmien) => { nowaScena(); const g = okret(1); zmien(g.partie); return refl(klatki([g], PELNO)); };
  assert.equal(po((p) => { p.lot[7] = 1; }).length, 1, 'odpadła: nie ma lampy ani obudowy, druga świeci dalej');
  assert.equal(po((p) => { p.poza[3] = 200; }).length, 1, 'odcięty kawał dziobu');
  const w = po((p) => { const c = Math.cos(50 * D), s = Math.sin(50 * D); p.poza[0] = c; p.poza[2] = s; p.poza[8] = -s; p.poza[10] = c; p.poza[3] = 288 - 288 * c - 18 * s; p.poza[11] = 18 + 288 * s - 18 * c; });
  assert.equal(w.length, 2); assert.equal(w.filter((l) => l.I > 0).length, 1, 'wygięta płyta: obudowa jest, światła nie ma');
});

test('trafienie: lampy obok mrugają mocniej, po 0,8 s spokój; z zatrzymanym zegarem obraz jest ten sam', () => {
  nowaScena(); patrz(0, -700, 900);
  const g = okret(1), spokoj = refl(klatki([g], PELNO))[0].I;
  assert.equal(M.trafienie(1, 1, 288, 60, 18), true); assert.equal(M.trafienie(77, 1, 0, 0, 0), false);
  let lewy = 1, prawy = 1;
  for (let i = 0; i < 12; i++) { const L = refl(klatki([g], 1, 0.02)); lewy = Math.min(lewy, L[0].I / spokoj); prawy = Math.min(prawy, L[1].I / spokoj); }
  assert.ok(lewy < 0.75, `lampa przy trafieniu przygasła do ${lewy.toFixed(2)}`);
  const a = refl(rekordy()), b = refl(klatki([g], 5, 0)), c = refl(klatki([g], 1, 0));
  assert.deepEqual(b, c, 'stojący zegar: klatka w klatkę to samo'); assert.deepEqual(a, b);
  blisko(refl(klatki([g], 30))[0].I, spokoj, 1e-9, 'po sekundzie pełna moc');
});

test('słaby prąd mruga, pełny nie; piraci zapalają się z przygaśnięciami', () => {
  const m = Array.from({ length: 200 }, (_, i) => Z.migotanie(5, i * 0.03, 0, 0.1));
  assert.ok(Math.min(...m) < 0.5 && Math.max(...m) > 0.85);
  assert.ok(Array.from({ length: 200 }, (_, i) => Z.migotanie(5, i * 0.03, 0, 0.9)).every((v) => v === 1));
  const u = Array.from({ length: 100 }, (_, i) => Z.zaplon(i / 100, true, 2)); let dolkow = 0;
  for (let i = 1; i < 99; i++) if (u[i] < u[i - 1] && u[i] <= u[i + 1]) dolkow++;
  assert.equal(dolkow, 2); assert.equal(Z.zaplon(0.4, false, 2), 0.4);
});

test('wyłączenie modułu nie rusza rozpalenia: powrót daje pełną moc od razu, zmiana sceny zaczyna od zera', () => {
  nowaScena(); patrz(0, -700, 900);
  const g = okret(1), pelna = refl(klatki([g], PELNO))[0].I;
  // „wl = false”: `index.js` po prostu nie woła klatki; zegar stoi
  blisko(refl(klatki([g], 1, 0))[0].I, pelna, 1e-9, 'powrót');
  M.wyczysc();
  assert.ok(!(refl(klatki([g], 1, 0))[0]?.I > 0), 'po zmianie sceny ciemno');
  teraz -= 50000;     // zegar strony cofa się do zera
  assert.ok(refl(klatki([g], PELNO))[0].I > 0.99 * pelna);
});

test('Słońce: w pełnym lampy przygasają, w cieniu planety pełna moc', () => {
  const zapas = { ...STAN_CIENIA };
  try {
    patrz(0, -700, 900);
    const moc = (yCiala) => {
      Object.assign(STAN_CIENIA, { aktywny: true, wlaczony: true, slonce: { x: X + 1e9, y: Y, z: 0, R: 1e7 }, wszystkie: [{ x: X + 1e7, y: Y + yCiala, z: 0, R: 5e6, atm: 0, zasieg: [1e12, 2e12], tint: [1, 1, 1] }], nWszystkich: 1 });
      nowaScena(); const L = klatki([okret(1)], PELNO); return { I: refl(L)[0].I, J: refl(L)[0].J, kadlub: kadl(L)[0].I };
    };
    const cien = moc(0), slonce = moc(2e7);
    blisko(cien.I, LAMPY.reflektor.I, 1e-6, 'cień'); blisko(cien.J, LAMPY.reflektor.J, 1e-6, 'cień, snop'); blisko(cien.kadlub, 24 * LAMPY.podswietlenie.I, 1e-6, 'cień, kadłub');
    blisko(slonce.I / cien.I, LAMPY.slonce.plama, 1e-3, 'Słońce'); blisko(slonce.kadlub / cien.kadlub, LAMPY.slonce.kadlub, 1e-3, 'Słońce, kadłub');
  } finally { Object.assign(STAN_CIENIA, zapas); }
});

test('lampa pokładowa: z góry i zza niej pełna moc, z niska pod światło przygasa', () => {
  const g = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1], p = [0, 0, 0, 1, 0, 0], ile = (x, y, z) => { const e = new Float64Array(16); e[12] = x; e[13] = y; e[14] = z; M._oko = e; return M._podSwiatlo(p, g); };
  assert.equal(ile(600, 0, 770), 1, 'kamera gry'); assert.equal(ile(-900, 0, 100), 1, 'zza lampy'); assert.ok(Math.abs(ile(900, 0, 100) - 0.25) < 1e-9, 'naprzeciw'); const bok = ile(100, 900, 100); assert.ok(bok > 0.7 && bok < 1);
});

test('nawigacyjne: lewa burta czerwona, prawa zielona, światło na poszyciu tylko w błysku', () => {
  nowaScena(); patrz(0, -500, 700);
  const g = okret(5), P = NAV_BLINK_PATTERNS[0], okres = P.period * 1000, chwila = (u) => { klatki([g], PELNO); const cel = (((u - navPhaseFromId(5)) % 1) + 1) % 1 * okres; return klatki([g], 1, ((cel - teraz % okres + okres) % okres + okres) / 1000); };
  const przerwa = rodz(chwila(0.5), RODZAJ.NAWIGACYJNA);
  assert.equal(przerwa.length, 6); assert.ok(przerwa.every((l) => l.I === 0 && l.S > 0 && l.S < 0.12), 'między błyskami sam mały punkt');
  const blysk = rodz(chwila(P.attack + P.flash / 2), RODZAJ.NAWIGACYJNA), lampy = blysk.filter((l) => l.S > 0), swiatla = blysk.filter((l) => l.I > 0);
  assert.equal(lampy.length, 6); assert.equal(swiatla.length, 6);
  for (const l of [...lampy, ...swiatla]) assert.ok(l.Y > Y ? l.CR > 3 * l.CG : l.CG > 1.5 * l.CR, `burta ${l.Y - Y}: ${l.CR}, ${l.CG}`);
  for (const l of swiatla) assert.ok(Math.abs(l.Y - Y) > 0.15 * 600 + 5 && l.TB === 0, 'światło przed burtą, dookoła');
});

test('reflektor za kursorem: trafia w punkt w 3D w każdej pozie okrętu, płynnie i nie szybciej niż 2,2 rad/s', () => {
  for (const o of [{}, { kurs: 130, pochyl: 20, przechyl: -35 }]) {
    nowaScena(); patrz(0, -700, 900);
    const g = okret(1, 0, 0, 500, o), e = g.partie.grupa.matrixWorld.elements, wRamie = (x, y, z) => [0, 1, 2].map((q) => e[q] * x + e[4 + q] * y + e[8 + q] * z + e[12 + q]);
    const cel = wRamie(2200, 1500, -600);
    klatki([g], 5);     // zgaszony stoi na wprost, dopiero potem gracz go zapala
    Object.assign(wej.szukacz, { wl: true, x: cel[0], y: cel[1], z: cel[2] });
    let byl = null, najszybciej = 0;
    for (let i = 0; i < 200; i++) { const [s] = rodz(klatki([g], 1, 1 / 60), RODZAJ.SZUKACZ), a = [s.AX, s.AY, s.AZ]; if (byl) najszybciej = Math.max(najszybciej, Math.acos(Math.min(1, a[0] * byl[0] + a[1] * byl[1] + a[2] * byl[2])) * 60); byl = a; }
    const [s] = rodz(rekordy(), RODZAJ.SZUKACZ), k = [cel[0] - s.X, cel[1] - s.Y, cel[2] - s.Z], l = Math.hypot(...k), kat = Math.acos(Math.min(1, (k[0] * s.AX + k[1] * s.AY + k[2] * s.AZ) / l)) / D;
    assert.ok(kat < 0.1, `mija cel o ${kat.toFixed(2)}°`);
    assert.ok(najszybciej > 0.8 && najszybciej <= 2.2 + 1e-6, `${najszybciej.toFixed(2)} rad/s`);
    assert.ok(s.TB < Math.tan(5.1 * D) && s.R > zasiegReflektora(LAMPY.reflektor, 600) - 1 && s.CIEN === CIEN.DUZY);
  }
  // tylko gracz; zgaszony parkuje na wprost
  wej.szukacz.wl = false;
  const L = rodz(klatki([okret(1), okret(2, 300)], 120), RODZAJ.SZUKACZ);
  assert.equal(L.length, 1); assert.ok(L[0].I === 0 && L[0].AX > 0.9999);
});

test('łuk reflektora za kursorem: ±60° w bok, ±40° w pionie, nie niżej niż własny pokład; duży krok nie rozbuja lampy', () => {
  const v = [0, 0, 0], az = () => Math.atan2(v[1], v[0]) / D, el = () => Math.asin(v[2]) / D, dol = Float64Array.from([-40, -40, -30, -20, -10, -5, -5, -5, -10, -20, -30, -40, -40]);
  Z.kierunekSzukacza(-5000, 300, 0, null, v); blisko(az(), 60, 1e-6, 'za rufą po lewej'); Z.kierunekSzukacza(-5000, -300, 0, null, v); blisko(az(), -60, 1e-6, 'po prawej');
  Z.kierunekSzukacza(100, 0, 3000, null, v); blisko(el(), 40, 1e-6, 'nad okrętem'); Z.kierunekSzukacza(100, 0, -3000, null, v); blisko(el(), -40, 1e-6, 'pod okrętem');
  Z.kierunekSzukacza(100, 0, -3000, dol, v); blisko(el(), -5, 1e-6, 'na wprost broni własny dziób'); Z.kierunekSzukacza(100, 100 * Math.tan(45 * D), -3000, dol, v); blisko(el(), -35, 1e-6, 'między pomiarami prosto');
  const S = new Float64Array([1, 0, 0, 0, 0, 0]), cel = [Math.cos(D), Math.sin(D), 0]; let naj = 0;
  for (let i = 0; i < 40; i++) { Z.krokSzukacza(S, cel, 0.1); naj = Math.max(naj, Math.atan2(S[1], S[0]) / D); }
  assert.ok(naj < 1.0001, 'bez przestrzelenia'); blisko(Math.atan2(S[1], S[0]) / D, 1, 1e-6, 'doszedł');
});

test('bitwa: limity klatki, gracz zawsze pierwszy, nikt nie traci snopu przez zmianę kolejności', () => {
  nowaScena(); patrz(0, -2600, 2400);
  const O = [okret(1, 0, 5200)];     // gracz daleko od oka
  for (let i = 0; i < 40; i++) O.push(okret(10 + i, (i % 8) * 700 - 2450, -1200 + Math.floor(i / 8) * 900));
  const L = klatki(O, PELNO), snopy = L.filter((l) => l.J > 0), kadlub = kadl(L).filter((l) => l.I > 0);
  assert.ok(snopy.length <= LIMITY.snopy && snopy.length >= LIMITY.snopy - 2, `${snopy.length} snopów`);
  assert.ok(kadlub.length <= LIMITY.podswietlenie, `${kadlub.length} lamp kadłuba`); assert.equal(rek.pominiete, M.stat.pominiete);
  assert.ok(snopy.filter((l) => l.OKRET === 0).length >= 1, 'gracz świeci mimo odległości');
  // dwa okręty na granicy limitu zamieniają się odległością o parę procent: kto świecił, świeci dalej
  const kto = (Q) => new Set(Q.filter((l) => l.J > 0).map((l) => l.ID)), a = kto(L);
  patrz(120, -2600, 2400); const b = kto(klatki(O, 20)); patrz(-120, -2600, 2400); const c = kto(klatki(O, 20));
  assert.ok([...a].filter((q) => !b.has(q)).length + [...b].filter((q) => !c.has(q)).length <= 2, 'snopy przeskakują między okrętami');
});

test('ściana: światło reflektora kończy się na niej, obok niej leci dalej', () => {
  nowaScena(); patrz(0, -700, 900);
  const g = okret(1), S = wej.sciany;
  S.dane.set([X + 1500, Y, 0, -1, 0, 0, 0, 1200, 0, 0, 0, 500]); S.n = 1;
  const [l] = refl(klatki([g], PELNO)), widac = (x, y, z) => l.NX * (X + x) + l.NY * (Y + y) + l.NZ * z + l.ND;
  assert.ok(widac(1400, 0, 0) > 0 && widac(1600, 0, 0) < 0 && widac(300, 60, 0) > 0);
  blisko(widac(1500, 300, 100), 0, 1e-6, 'na samej ścianie');
  S.dane[1] = Y + 9000;
  const [d] = refl(klatki([g])); assert.deepEqual([d.NX, d.NY, d.NZ, d.ND], [0, 0, 0, 1]);
  // lampy kadłuba mają własną ścianę: przed nią widać, daleko za nią nie
  const [k] = rodz(klatki([g]), RODZAJ.PODSWIETLENIE), p = k.NX * k.X + k.NY * k.Y + k.NZ * k.Z + k.ND;
  assert.ok(p > 0 && p < 10, `lampa ${p.toFixed(2)} j. przed płaszczyzną`);
});

test('oprawy nieruchome: dodaj, moc grupy, sam snop, usuń, wyczyść; z setki idą najbliższe, a ostatnie przygasają', () => {
  nowaScena(); patrz(0, 0, 500); swiat.obrazy = [];
  const A = M.stale, daj = (o) => A.dodaj({ x: X, y: Y, z: 300, dx: 0, dy: 0, dz: -2, kat: 30, zasieg: 1500, moc: 1, barwa: [0.5, 0.43, 0.33], grupa: 'brama', ...o }), opr = (n = 1, dt = 1 / 30) => rodz(klatki([], n, dt), RODZAJ.OPRAWA);
  const id = daj(); daj({ grupa: 'sciana', tylkoSnop: true, dx: 1, dz: 0 });
  let L = opr();
  assert.equal(L.length, 2);
  const [a, b] = [L.find((l) => l.AZ === -1), L.find((l) => l.AX === 1)];
  assert.ok(a.I > 0 && a.J > 0 && a.S === 1 && a.CR === 1 && Math.abs(a.CG - 0.86) < 1e-9 && a.OKRET === -1 && a.BRYLA === 0); blisko(a.TB, Math.tan(15 * D), 1e-9, 'pełny kąt 30°');
  assert.ok(b.I === 0 && b.J > 0, 'ściana, która sama liczy to światło, dostaje tylko snop');
  for (const l of L) assert.ok(Math.abs(l.AX * l.GX + l.AY * l.GY + l.AZ * l.GZ) < 1e-9 && Math.abs(Math.hypot(l.GX, l.GY, l.GZ) - 1) < 1e-9);
  assert.equal(A.moc('brama', 0), true); assert.equal(A.moc('nie ma', 0), false);
  const w = opr(3).find((l) => l.AZ === -1); assert.ok(w.J > 0 && w.J < a.J, 'gaśnie płynnie'); assert.equal(opr(60).length, 1);
  assert.equal(A.usun(id), true); assert.equal(A.usun(id), false); A.wyczysc(); assert.equal(opr().length, 0);
  assert.throws(() => A.dodaj({ x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, zasieg: 10 }));
  for (let i = 0; i < 100; i++) daj({ x: X + 50 * i, grupa: 'g' });
  L = opr(30); assert.equal(L.length, 64); assert.ok(L.every((l) => l.S === 1), 'cała lista świeci pełną mocą, także z daleka'); assert.ok(Math.max(...L.map((l) => l.X)) < X + 50 * 64);
  // kamera jedzie wzdłuż rzędu: lampy wchodzą i wypadają płynnie, żadna nie wyskakuje
  let byly = new Map(L.map((l) => [l.ID, l.S])), skok = 0;
  for (let q = 1; q <= 90; q++) { patrz(20 * q, 0, 500); const t = new Map(opr().map((l) => [l.ID, l.S])); for (const [k, v] of byly) skok = Math.max(skok, Math.abs(v - (t.get(k) ?? 0))); for (const [k, v] of t) if (!byly.has(k)) skok = Math.max(skok, v); byly = t; }
  assert.ok(skok < 0.12, `skok ${skok}`); assert.ok(byly.size >= 64 && byly.size <= 80);
  A.wyczysc();
});

test('klatka bitwy nie śmieci', async () => {
  const { allocatedBytes, untilSteady } = await import('./helpers/alokacje.mjs');
  nowaScena(); patrz(0, -1800, 1700);
  const O = [okret(1)]; for (let i = 0; i < 24; i++) O.push(okret(10 + i, (i % 6) * 500 - 1250, -600 + Math.floor(i / 6) * 600, 0, { klucz: i % 5 ? 'hasta' : 'iron-skull' }));
  Object.assign(wej.szukacz, { wl: true, x: X + 2000, y: Y + 500, z: 0 });
  klatki(O, PELNO); M.trafienie(1, 1, 0, 0, 0);
  const raz = () => { teraz += 8.3; M.klatka(null, oko, 1500); }, dobrze = (b) => b < 300 * 12288;
  const b = await untilSteady(() => allocatedBytes(raz, 300), dobrze, { warm: () => { for (let i = 0; i < 300; i++) raz(); } });
  assert.ok(dobrze(b), `${(b / 300).toFixed(0)} B na klatkę`);
});

test('kadłub zapala się sekcjami za falą od reaktora, przed reflektorami, a gaśnie od krańców i dogasa żarem; snop rośnie od lampy', () => {
  nowaScena(); patrz(0, -700, 900);
  const g = okret(1, 0, 0, 0, { stan: { state: POWER_STARTUP, t: 0 } }), krok = (t, stan = POWER_STARTUP) => { g.okret.shipPower = { state: stan, t }; g.partie.zasilanie.ustaw(g.okret, 0); return klatki([g], 1, 1 / 60); };
  let kadlubOd = null, reflOd = null, byla = 0, najSkok = 0, snop = [];
  for (let t = 0; t < 5; t += 1 / 60) { const L = krok(t), k = kadl(L).reduce((s, l) => s + l.S, 0) / 12, r = refl(L)[0]; if (kadlubOd === null && k > 0.05) kadlubOd = t; if (reflOd === null && r?.J > 0.02) reflOd = t; if (t < 2.4) { najSkok = Math.max(najSkok, k - byla); byla = k; } if (r?.J > 0) snop.push(r.SNOP); }
  assert.ok(kadlubOd > 0.4 && kadlubOd < 2 && reflOd > kadlubOd + 0.8, `kadłub od ${kadlubOd}, reflektory od ${reflOd}`); assert.ok(najSkok < 0.08, `skok kadłuba ${najSkok}`);
  assert.ok(snop[0] < 0.3 * LAMPY.dlugoscSnopu && snop.every((v, i) => !i || Math.abs(v - snop[i - 1]) < 0.06) && snop.at(-1) > 0.8 * LAMPY.dlugoscSnopu, 'snop wydłuża się od lampy');
  const pelny = kadl(klatki([g], PELNO)); assert.ok(pelny.every((l) => l.S > 0));
  const mniej = kadl(krok(0.9, POWER_SHUTDOWN)); assert.ok(mniej.some((l) => l.S > 0) && mniej.some((l) => !(l.S > 0) && l.ZAR > 0.05), 'część sekcji już ciemna i żarzy się');
});

test('odblask reflektora oświetla dziób pod lampą i gaśnie razem z nią', () => {
  nowaScena(); patrz(0, -700, 900);
  const g = okret(1), L = klatki([g], PELNO), O = odbl(L), [r] = refl(L); assert.equal(O.length, 2);
  for (const l of O) { assert.ok(l.AZ < -0.8 && l.AX < 0 && l.J === 0 && l.R < 0.2 * 600 && l.Z > r.Z, 'z góry na blachę, bez snopu'); assert.ok(Math.abs(l.AX * l.GX + l.AY * l.GY + l.AZ * l.GZ) < 1e-9); }
  g.partie.lot[7] = 1; assert.equal(odbl(klatki([g], 2)).length, 1);
});

test('jeden snop na okręt, a jego płyta odpadła: świeci druga lampa, swoją mocą', () => {
  nowaScena(); const daleko = 600 * 1500 / 84 + 300; patrz(0, -0.6 * daleko, 0.8 * daleko);
  const g = okret(1); let L = refl(klatki([g], PELNO)); assert.deepEqual(L.map((l) => l.J > 0), [true, false]); const para = L[0].J;
  g.partie.lot[7] = 1; L = refl(klatki([g], 40)); assert.equal(L.length, 1); assert.ok(L[0].I > 0 && Math.abs(L[0].J - para / 2) < 1e-6, `${L[0].J}`);
});

test('wraki przy kamerze nie zabierają lamp kadłuba, a ich ciemne obudowy miejsca lampom, które świecą', () => {
  nowaScena(); patrz(0, -700, 900);
  const O = [okret(1, 0, 200)]; for (let i = 0; i < 40; i++) { const w = okret(10 + i, (i % 8) * 60 - 200, -300 + 40 * Math.floor(i / 8)); w.okret.dzialajacy = false; O.push(w); }
  O.push(okret(90, 0, 4500));
  const L = klatki(O, PELNO); assert.equal(kadl(L).filter((l) => l.OKRET === 0 && l.I > 0).length, 12); assert.ok(kadl(L).filter((l) => l.OKRET === 41 && l.I > 0).length > 0, 'sprawny okręt za wrakami');
  assert.ok(M.stat.pominiete > 0 && refl(L).filter((l) => l.OKRET === 41 && l.J > 0).length > 0, `pominięte ${M.stat.pominiete}`);
  const id = M.stale.dodaj({ x: X, y: Y, z: 300, dx: 0, dy: 0, dz: -1, zasieg: 1500 }); assert.equal(rodz(klatki(O), RODZAJ.OPRAWA).length, 1, 'oprawa ringu mieści się zawsze'); M.stale.usun(id);
});

test('reflektor za kursorem: droga między skrajami łuku nie schodzi pod własny pokład, a wygięta płyta nie przestawia celu', () => {
  const dol = Array(13).fill(0).map((_, i) => (i === 0 || i === 12 ? -40 : -5)), v = [0, 0, 0], S = new Float64Array([Math.cos(60 * D) * Math.cos(20 * D), -Math.sin(60 * D) * Math.cos(20 * D), -Math.sin(20 * D), 0, 0, 0]);
  let nizej = 0; Z.kierunekSzukacza(100, 100 * Math.tan(59 * D), -90, dol, v);
  for (let i = 0; i < 90; i++) { Z.krokSzukacza(S, v, 1 / 60); Z.kierunekSzukacza(S[0], S[1], S[2], dol, S); nizej = Math.min(nizej, Math.asin(S[2]) - Z.dolLuku(dol, Math.atan2(S[1], S[0]))); }
  assert.ok(nizej > -1e-6, `poniżej łuku o ${(-nizej / D).toFixed(1)}°`);
  nowaScena(); patrz(0, -700, 900); const g = okret(1), k = 20 * D, p = g.partie.poza, b = 2 * POZA_FLOAT; Object.assign(wej.szukacz, { wl: true, x: X + 3000, y: Y + 900, z: 100 });
  // płyta pod lampą skręcona o 20° wokół samej lampy (0,2 · 600, 0, 0,06 · 600)
  p[b] = Math.cos(k); p[b + 1] = -Math.sin(k); p[b + 4] = Math.sin(k); p[b + 5] = Math.cos(k); p[b + 3] = 120 - 120 * Math.cos(k); p[b + 7] = -120 * Math.sin(k);
  const [s] = rodz(klatki([g], PELNO), RODZAJ.SZUKACZ), c = [X + 3000 - s.X, Y + 900 - s.Y, 100 - s.Z], l = Math.hypot(...c), kat = Math.acos(Math.min(1, (c[0] * s.AX + c[1] * s.AY + c[2] * s.AZ) / l)) / D; assert.ok(kat < 0.2, `mija cel o ${kat.toFixed(2)}°`); wej.szukacz.wl = false;
});

test('trafienie widać na kadłubie: lampy obok gasną na chwilę razem do trzeciej części, daleka burta świeci dalej', () => {
  nowaScena(); patrz(0, -700, 900); const g = okret(1), spokoj = kadl(klatki([g], PELNO)).map((l) => l.I);
  const l0 = kadl(rekordy())[0]; M.trafienie(1, 0.45, l0.X - X, l0.Y - Y, l0.Z); const L = kadl(klatki([g], 1, 0.06)).map((l, i) => l.I / spokoj[i]);
  assert.ok(L[0] < 0.42, `obok ${L[0].toFixed(2)}`); assert.ok(kadl(klatki([g], 1, 0.4)).length === 12); const po = kadl(klatki([g], 1, 0.8)).map((l, i) => l.I / spokoj[i]); assert.ok(po.every((v) => Math.abs(v - 1) < 1e-9));
});

test('strażnik: moduły opraw bez okna, DOM, Math.random i zegara ściany; miejsca i zachowanie bez three', () => {
  const kat = new URL('../src/3d/swiatlaOkretow/', import.meta.url), czyste = ['miejsca', 'podswietlenie', 'promienie', 'oprawyModelu', 'zachowanie', 'frakcje', 'oprawyStale', 'styk'];
  for (const f of readdirSync(kat)) {
    const t = readFileSync(new URL(f, kat), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    assert.doesNotMatch(t, /Math\.random|\bwindow\b|\bdocument\b|performance\.now|Date\.now/, f);
    if (czyste.includes(f.replace('.js', ''))) assert.doesNotMatch(t, /from 'three|core3d/, f);
  }
});
