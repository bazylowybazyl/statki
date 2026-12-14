// Kadr bitwy nowej gry (`src/gra/kadrBitwy.js`, klej `src/gra/kadr/modul.js`; reguła `kamera`, § „Nowa gra: kadr bitwy”):
// geometria (wymagany zoom i środek kadru w perspektywie pozy zablokowanej, 16:9 i 32:9, strefa kokpitu, granica oddalenia),
// ruch (bez przeregulowania, czas narastania, histereza, opóźnienie powrotu), kółko w walce, blokada skoku, wolna kamera,
// przełącznik „stała”, spójność z prawdziwą kamerą gry (`krokKamery` + `rzutNaEkran`) i brak alokacji w klatce.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  KADR_BITWY, ustawNastawyKadru, utworzWejscieKadru, utworzWynikKadru, dopasujKadr, zoomGranicy,
  utworzKadrBitwy, krokKadruBitwy, kolkoKadru, utworzWyborCelow, utworzKandydata, wybierzCeleKadru
} from '../src/gra/kadrBitwy.js';
import { utworzKamere, krokKamery, kolko, przelaczTryb, rzutNaEkran, zoomNaEkranie, KAMERA_GRY } from '../src/gra/kamera.js';
import { utworzUklad } from '../src/gra/uklad.js';
import { CAMERA_RIG_DEFAULTS } from '../src/game/cameraRig.js';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';

const ATLAS = 1200;          // długość kadłuba do granicy (j.) — rząd wielkości Atlasa
const R_ATLAS = 600, R_WROGA = 450;

function nastawyDomyslne() { ustawNastawyKadru({ tryb: 'sam', granica: 'srednio' }); }

/** Wejście geometrii jak w kleju (`kadr/modul.js`): okno, zoom gracza, granica, bezpieczny prostokąt, rig, kokpit. */
function wejscie(W, H, punkty, { kokpit = true, zoomGracza = H / KAMERA_GRY.kadrStartu } = {}) {
  const we = utworzWejscieKadru();
  we.viewW = W; we.viewH = H; we.fov = KAMERA_GRY.fov; we.tiltDeg = KAMERA_GRY.tiltDeg;
  we.zoomMax = zoomGracza; we.zoomMin = Math.min(zoomGracza, zoomGranicy(ATLAS, H));
  we.x0 = W * KADR_BITWY.marginesX; we.x1 = W * (1 - KADR_BITWY.marginesX);
  we.y0 = H * KADR_BITWY.marginesGora; we.y1 = H * (1 - KADR_BITWY.marginesDol);
  const m = 0.5 - CAMERA_RIG_DEFAULTS.frameMargin;
  we.ofsMaxX = W * m - 2; we.ofsMaxY = H * m - 2;
  we.n = 0;
  const dodaj = (x, y, z, r) => { we.px[we.n] = x; we.py[we.n] = y; we.pz[we.n] = z; we.pr[we.n] = r; we.n++; };
  dodaj(0, 0, 0, R_ATLAS);
  for (const p of punkty) dodaj(p[0], p[1], p[2] || 0, p[3] || R_WROGA);
  if (kokpit) {   // kopuła kokpitu jak `strefy[3]` interfejsu (skala 1: 250 px)
    we.ns = 1; we.sx0[0] = W / 2 - 262; we.sx1[0] = W / 2 + 262; we.sy0[0] = H - 258; we.sy1[0] = H;
  }
  return we;
}

/** Rzut punktów PRAWDZIWĄ kamerą gry z wynikiem kadru (człon zoomu + przesunięcie przez rig) — spójność z geometrią. */
function rzutKamera(W, H, we, wy) {
  const k = utworzKamere(W, H), u = utworzUklad(0, 0);
  k.zoom = k.zoomCel = we.zoomMax;
  k.bitwa.log = Math.log(wy.zoom / we.zoomMax); k.bitwa.a = wy.a; k.bitwa.b = wy.b; k.bitwa.w = 1;
  const cam = krokKamery(k, { dt: 0, u, poza: [0, 0, 0], v: [0, 0] });
  const out = [];
  for (let i = 0; i < we.n; i++) {
    const s = wy.skala, m = i === 0 ? 1 : s;
    const e = rzutNaEkran(cam, we.px[i] * m, we.py[i] * m, we.pz[i] * m);
    out.push({ x: e.x, y: e.y, r: we.pr[i] * KADR_BITWY.zapasKuli * (H / 2) / (e.glebia * Math.tan(cam.fov * Math.PI / 360)) });
  }
  return { cam, out };
}

function wPelni(we, p) {
  return p.x - p.r >= we.x0 - 1 && p.x + p.r <= we.x1 + 1 && p.y - p.r >= we.y0 - 1 && p.y + p.r <= we.y1 + 1;
}
function poza(we, p) {
  for (let q = 0; q < we.ns; q++) if (p.x + p.r > we.sx0[q] + 1 && p.x - p.r < we.sx1[q] - 1 && p.y + p.r > we.sy0[q] + 1 && p.y - p.r < we.sy1[q] - 1) return false;
  return true;
}

test('geometria 16:9: wróg 6,3 tys. j. na północ — oddalenie mieści oba okręty, rzut prawdziwą kamerą zgodny', () => {
  nastawyDomyslne();
  const W = 1920, H = 1080, we = wejscie(W, H, [[0, 6300, 0]]), wy = dopasujKadr(we, utworzWynikKadru());
  const z0 = H / KAMERA_GRY.kadrStartu;
  assert.ok(wy.miesci && wy.skala === 1);
  assert.ok(wy.zoom < z0 * 0.85, `zoom ${wy.zoom} vs gracza ${z0}`);
  assert.ok(wy.zoom > we.zoomMin, 'nie dalej, niż trzeba');
  const { out } = rzutKamera(W, H, we, wy);
  for (let i = 0; i < out.length; i++) {
    assert.ok(Math.abs(out[i].x - wy.sx[i]) < 0.5 && Math.abs(out[i].y - wy.sy[i]) < 0.5, `punkt ${i}: kamera ${out[i].x},${out[i].y} geometria ${wy.sx[i]},${wy.sy[i]}`);
    assert.ok(wPelni(we, out[i]), `punkt ${i} w bezpiecznym prostokącie`);
    assert.ok(poza(we, out[i]), `punkt ${i} poza kokpitem`);
  }
  // wróg wyżej na ekranie niż gracz; kadr ciasny — obrys dotyka krawędzi prostokąta w pionie (± 3%)
  assert.ok(out[1].y < out[0].y);
  const wys = we.y1 - we.y0, zajete = Math.max(...out.map((p) => p.y + p.r)) - Math.min(...out.map((p) => p.y - p.r));
  assert.ok(zajete > wys * 0.6, `kadr wykorzystany: ${zajete} / ${wys}`);
});

test('geometria 32:9 kontra 16:9: wróg na wschodzie — szerszy kadr potrzebuje mniej oddalenia; na północy podobnie', () => {
  nastawyDomyslne();
  const wsch16 = dopasujKadr(wejscie(1920, 1080, [[8000, 0, 0]]), utworzWynikKadru());
  const wsch32 = dopasujKadr(wejscie(5120, 1440, [[8000, 0, 0]]), utworzWynikKadru());
  const z16 = 1080 / KAMERA_GRY.kadrStartu, z32 = 1440 / KAMERA_GRY.kadrStartu;
  // oddalenie względne (zoom / zoom gracza): w 32:9 wróg na wschodzie 8 tys. j. mieści się bez oddalenia albo prawie
  assert.ok(wsch32.zoom / z32 > wsch16.zoom / z16 + 0.1, `32:9 ${wsch32.zoom / z32} vs 16:9 ${wsch16.zoom / z16}`);
  const pn16 = dopasujKadr(wejscie(1920, 1080, [[0, 6300, 0]]), utworzWynikKadru());
  const pn32 = dopasujKadr(wejscie(5120, 1440, [[0, 6300, 0]]), utworzWynikKadru());
  assert.ok(Math.abs(pn32.zoom / z32 - pn16.zoom / z16) < 0.1, 'pion: ta sama wysokość kadru w j. — podobne oddalenie');
  for (const [W, H, p] of [[5120, 1440, [8000, 0, 0]], [5120, 1440, [0, 6300, 0]], [5120, 1440, [-7000, -3000, 400]]]) {
    const we = wejscie(W, H, [p]), wy = dopasujKadr(we, utworzWynikKadru());
    const { out } = rzutKamera(W, H, we, wy);
    for (const q of out) { assert.ok(wPelni(we, q)); assert.ok(poza(we, q)); }
  }
});

test('margines kokpitu: wróg na południu nie ląduje pod kopułą (bez strefy — ląduje bliżej dołu)', () => {
  nastawyDomyslne();
  const W = 1920, H = 1080;
  const zK = wejscie(W, H, [[0, -5200, 0]]), wyK = dopasujKadr(zK, utworzWynikKadru());
  const bez = wejscie(W, H, [[0, -5200, 0]], { kokpit: false }), wyB = dopasujKadr(bez, utworzWynikKadru());
  const { out } = rzutKamera(W, H, zK, wyK);
  assert.ok(poza(zK, out[1]), `wróg ${JSON.stringify(out[1])} poza kopułą`);
  assert.ok(wyK.zoom < wyB.zoom, 'kopuła wymusza dalszy kadr');
});

test('granica oddalenia: cel za daleko — zoom na granicy, Atlas ≥ granica wysokości kadru, kadr pochylony ku celowi', () => {
  nastawyDomyslne();
  for (const [W, H] of [[1920, 1080], [5120, 1440]]) {
    const we = wejscie(W, H, [[0, 30000, 0]]), wy = dopasujKadr(we, utworzWynikKadru());
    assert.equal(wy.miesci, false);
    assert.ok(Math.abs(wy.zoom - we.zoomMin) < 1e-9);
    assert.ok(ATLAS * wy.zoom >= KADR_BITWY.granica * H - 1e-6, `Atlas ${ATLAS * wy.zoom} px przy H ${H}`);
    assert.ok(wy.skala > 0.2 && wy.skala < 1);
    assert.ok(wy.b > 0, 'środek kadru przesunięty ku celowi (północ)');
    const p = KADR_BITWY.pochylenie;
    assert.ok(wy.b * wy.zoom <= we.ofsMaxY * (p + (1 - p) * wy.skala) + 1e-6, 'pochylenie ograniczone (maleje ze skalą)');
    const { out } = rzutKamera(W, H, we, wy);
    assert.ok(wPelni(we, out[0]) && poza(we, out[0]), 'gracz w kadrze');
  }
  // granice przełącznika: blisko > średnio > daleko
  const z = (g) => { ustawNastawyKadru({ granica: g }); return zoomGranicy(ATLAS, 1080); };
  assert.ok(z('blisko') > z('srednio') && z('srednio') > z('daleko'));
  nastawyDomyslne();
});

test('kilku przeciwników: wszystkie punkty w kadrze; bez celów — zoom gracza i środek 0', () => {
  nastawyDomyslne();
  const W = 1600, H = 900, we = wejscie(W, H, [[3000, 5000, 200], [-4000, 4200, -300], [1000, -2500, 0]]);
  const wy = dopasujKadr(we, utworzWynikKadru());
  const { out } = rzutKamera(W, H, we, wy);
  for (const q of out) { assert.ok(wPelni(we, q)); assert.ok(poza(we, q)); }
  const sam = dopasujKadr(wejscie(W, H, []), utworzWynikKadru());
  assert.equal(sam.zoom, H / KAMERA_GRY.kadrStartu); assert.equal(sam.a, 0); assert.equal(sam.b, 0);
});

/** Wynik stały: zoom × e^req względem gracza, środek (a, b). */
const wynik = (zoomGracza, req, a = 0, b = 3000) => ({ zoom: zoomGracza * Math.exp(req), a, b });

test('ruch: narastanie ~1–1,5 s bez przeregulowania, środek bez przeregulowania', () => {
  nastawyDomyslne();
  const st = utworzKadrBitwy(), zg = 0.225, req = -0.8, dt = 1 / 240;
  let t = 0, t90 = -1, min = 0, minB = 0, maxB = 0;
  for (let i = 0; i < 240 * 5; i++) {
    krokKadruBitwy(st, { dt, walka: true, wynik: wynik(zg, req), zoomGracza: zg });
    t += dt;
    if (t90 < 0 && st.log <= req * 0.9) t90 = t;
    min = Math.min(min, st.log); maxB = Math.max(maxB, st.b);
  }
  assert.ok(t90 > 0.6 && t90 < 1.6, `90% oddalenia po ${t90} s`);
  assert.ok(min >= req - 1e-6, `bez przeregulowania: min ${min} vs ${req}`);
  assert.ok(maxB <= 3000 + 1e-6, `środek bez przeregulowania: ${maxB}`);
  assert.ok(Math.abs(st.log - req) < 1e-3);
  assert.ok(st.w > 0.99);
  void minB;
});

test('histereza: wymagany zoom drga ±0,05 — cel zoomu stoi; zbliżenie dopiero po trzymaniu i powyżej progu', () => {
  nastawyDomyslne();
  const st = utworzKadrBitwy(), zg = 0.225, dt = 1 / 120;
  for (let i = 0; i < 240; i++) krokKadruBitwy(st, { dt, walka: true, wynik: wynik(zg, -0.6), zoomGracza: zg });
  const cel = st.celLog;
  for (let i = 0; i < 1200; i++) {
    const req = -0.6 + 0.025 * Math.sin(i * 0.2);   // ±0,025 — w pasie (progOut 0,03)
    krokKadruBitwy(st, { dt, walka: true, wynik: wynik(zg, req), zoomGracza: zg });
    assert.equal(st.celLog, cel, `krok ${i}`);
  }
  // cel bliżej o 0,1 (< progIn) — nic; o 0,2 przez < trzymajIn — nic; dłużej — przybliża
  for (let i = 0; i < 600; i++) krokKadruBitwy(st, { dt, walka: true, wynik: wynik(zg, -0.5), zoomGracza: zg });
  assert.equal(st.celLog, cel);
  for (let i = 0; i < Math.floor(KADR_BITWY.trzymajIn / dt) - 5; i++) krokKadruBitwy(st, { dt, walka: true, wynik: wynik(zg, -0.4), zoomGracza: zg });
  assert.equal(st.celLog, cel);
  for (let i = 0; i < 20; i++) krokKadruBitwy(st, { dt, walka: true, wynik: wynik(zg, -0.4), zoomGracza: zg });
  assert.ok(Math.abs(st.celLog + 0.4) < 1e-9);
});

test('sygnał walki miga (cel wlatuje i wylatuje z zasięgu) — kadr nie wraca; po końcu walki: opóźnienie, potem wolny powrót', () => {
  nastawyDomyslne();
  const st = utworzKadrBitwy(), zg = 0.225, dt = 1 / 120;
  for (let i = 0; i < 360; i++) krokKadruBitwy(st, { dt, walka: true, wynik: wynik(zg, -0.7), zoomGracza: zg });
  const log0 = st.log;
  for (let i = 0; i < 1260; i++) {   // kończy się fazą „jest”
    const w = (Math.floor(i / 60) % 2) === 0;   // 0,5 s jest, 0,5 s nie ma
    krokKadruBitwy(st, { dt, walka: w, wynik: w ? wynik(zg, -0.7) : null, zoomGracza: zg });
    assert.ok(st.walka && Math.abs(st.log - log0) < 0.02, `krok ${i}: ${st.log}`);
  }
  // koniec walki: przez `opoznieniePowrotu` stoi
  let t = 0;
  while (t < KADR_BITWY.opoznieniePowrotu - 0.05) { krokKadruBitwy(st, { dt, walka: false, wynik: null, zoomGracza: zg }); t += dt; }
  assert.ok(Math.abs(st.log - log0) < 0.02 && st.walka);
  // powrót wolniejszy niż oddalanie (90% powrotu dłużej niż 1,4 s) i do zera, bez przestrzału
  let t90 = -1; t = 0;
  for (let i = 0; i < 120 * 12; i++) {
    krokKadruBitwy(st, { dt, walka: false, wynik: null, zoomGracza: zg }); t += dt;
    assert.ok(st.log <= 1e-12);
    if (t90 < 0 && st.log >= log0 * 0.1) t90 = t;
  }
  assert.ok(t90 > 1.4, `powrót 90% po ${t90} s`);
  assert.equal(st.log, 0); assert.equal(st.walka, false);
  assert.ok(Math.abs(st.b) < 1 && st.w < 0.01);
});

test('kółko w walce: zoom na ekranie od razu, wybór trzymany do końca walki; po walce powrót do zoomu SPRZED walki', () => {
  nastawyDomyslne();
  const k = utworzKamere(1920, 1080), u = utworzUklad(0, 0), dt = 1 / 120;
  const zg = k.zoom;
  const krok = (walka, req = -0.7) => { krokKadruBitwy(k.bitwa, { dt, walka, wynik: walka ? wynik(k.zoom, req) : null, zoomGracza: k.zoom }); krokKamery(k, { dt, u, poza: [0, 0, 0], v: [0, 0] }); };
  for (let i = 0; i < 480; i++) krok(true);
  const przed = zoomNaEkranie(k);
  assert.ok(przed < zg * 0.6);
  kolko(k, -100);  // przybliżenie w walce
  assert.equal(k.bitwa.reka, true);
  assert.equal(k.zoom, zg); assert.equal(k.zoomCel, zg, 'zoom gracza nietknięty');
  krok(true); krok(true);
  assert.ok(zoomNaEkranie(k) > przed * 1.01, 'działa od razu (2 klatki)');
  for (let i = 0; i < 60; i++) krok(true);
  const wybor = zoomNaEkranie(k);
  assert.ok(Math.abs(wybor / przed - Math.exp(100 * KAMERA_GRY.kolko)) < 0.01, `wybór ${wybor / przed}`);
  // walka trwa, automat chciałby dalej — trzyma wybór gracza
  for (let i = 0; i < 600; i++) { krok(true, -1.2); assert.ok(Math.abs(zoomNaEkranie(k) / wybor - 1) < 1e-3); }
  // przybliżenie ponad zoom gracza też wolno (człon > 0)
  kolko(k, -2000); for (let i = 0; i < 120; i++) krok(true);
  assert.ok(zoomNaEkranie(k) > zg, 'bliżej niż zoom gracza');
  // koniec walki: po opóźnieniu powrót DOKŁADNIE do zoomu sprzed walki
  for (let i = 0; i < 120 * 12; i++) krok(false);
  assert.equal(k.bitwa.reka, false); assert.equal(k.bitwa.log, 0);
  assert.ok(Math.abs(zoomNaEkranie(k) / zg - 1) < 1e-9, `po walce ${zoomNaEkranie(k)} vs ${zg}`);
  // nowa walka — automat znów oddala
  for (let i = 0; i < 240; i++) krok(true, -0.5);
  assert.ok(k.bitwa.log < -0.3);
});

test('kółko w POWROCIE po walce zmienia zoom gracza, powrót leci dalej (nic nie przepada)', () => {
  nastawyDomyslne();
  const k = utworzKamere(1920, 1080), u = utworzUklad(0, 0), dt = 1 / 120;
  const zg = k.zoom;
  const krok = (walka) => { krokKadruBitwy(k.bitwa, { dt, walka, wynik: walka ? wynik(k.zoom, -0.8) : null, zoomGracza: k.zoom }); krokKamery(k, { dt, u, poza: [0, 0, 0], v: [0, 0] }); };
  for (let i = 0; i < 480; i++) krok(true);
  let t = 0;
  while (k.bitwa.walka) { krok(false); t++; }
  for (let i = 0; i < 60; i++) krok(false);   // powrót trwa
  const logPrzed = k.bitwa.log;
  assert.ok(logPrzed < -0.3, `w powrocie ${logPrzed}`);
  const ekran = zoomNaEkranie(k);
  kolko(k, 120);   // oddalenie kółkiem w powrocie
  assert.equal(k.bitwa.reka, false);
  assert.ok(Math.abs(k.bitwa.log - logPrzed) < 1e-12, 'człon nie złożony');
  const zgNowy = zg * Math.exp(-120 * KAMERA_GRY.kolko);
  assert.ok(Math.abs(k.zoomCel / zgNowy - 1) < 1e-9, 'zmienił się zoom gracza');
  krok(false); krok(false);
  assert.ok(zoomNaEkranie(k) < ekran, 'kółko działa od razu');
  for (let i = 0; i < 120 * 12; i++) krok(false);
  assert.equal(k.bitwa.log, 0);
  assert.ok(Math.abs(zoomNaEkranie(k) / zgNowy - 1) < 1e-6, 'koniec na nowym zoomie gracza');
});

test('skok z walki: człon składa się w zoom gracza na czas blokady (obraz ciągły, napęd liczy od zoomu na ekranie), potem wraca', () => {
  nastawyDomyslne();
  const k = utworzKamere(1920, 1080), u = utworzUklad(0, 0), dt = 1 / 120;
  const zg = k.zoom;
  const krok = (walka, blokada = false) => { krokKadruBitwy(k.bitwa, { dt, walka, blokada, wynik: walka ? wynik(k.zoom, -1) : null, zoomGracza: k.zoom }); return krokKamery(k, { dt, u, poza: [0, 0, 0], v: [0, 0] }).zoom; };
  for (let i = 0; i < 600; i++) krok(true);
  let z = zoomNaEkranie(k);
  assert.ok(z < zg * 0.45);
  // blokada (CapsLock): pierwsza klatka — złożenie bez skoku, k.zoom = zoom na ekranie (napęd: `kam.zoom`)
  const z1 = krok(true, true);
  assert.ok(Math.abs(z1 / z - 1) < 1e-3, `skok obrazu ${z1 / z}`);
  assert.ok(Math.abs(k.zoom / z1 - 1) < 1e-9, 'napęd widzi zoom na ekranie');
  assert.equal(k.bitwa.log, 0);
  // w blokadzie (ładowanie, lot) człon nie pompuje: zoom na ekranie stoi (oddalenie skoku dokłada napęd od tego obrazu)
  for (let i = 0; i < 360; i++) { const zz = krok(true, true); assert.ok(Math.abs(zz / z1 - 1) < 1e-9); }
  // koniec blokady, wroga już nie ma: rozłożenie bez skoku, potem powrót do zoomu gracza sprzed walki
  const z2 = krok(false, false);
  assert.ok(Math.abs(z2 / z1 - 1) < 1e-3, `skok przy końcu blokady ${z2 / z1}`);
  assert.ok(Math.abs(k.zoomCel / zg - 1) < 1e-9, 'zoom gracza z powrotem sprzed walki');
  for (let i = 0; i < 120 * 12; i++) krok(false);
  assert.ok(Math.abs(zoomNaEkranie(k) / zg - 1) < 1e-6);
  // kółko w blokadzie zmienia zoom gracza i zostaje po rozłożeniu
  for (let i = 0; i < 600; i++) krok(true);
  krok(true, true);
  kolko(k, -100);
  for (let i = 0; i < 120; i++) krok(true, true);
  for (let i = 0; i < 120 * 12; i++) krok(false);
  assert.ok(Math.abs(zoomNaEkranie(k) / (zg * Math.exp(100 * KAMERA_GRY.kolko)) - 1) < 1e-6);
});

test('granica oddalenia: środek kadru bez skoku przy przejściu celu przez granicę (wschód i północ, 16:9 i 32:9)', () => {
  nastawyDomyslne();
  for (const [W, H, kier, od, doo] of [[1920, 1080, 'x', 8000, 40000], [5120, 1440, 'x', 20000, 80000], [1920, 1080, 'y', 8000, 40000]]) {
    let pop = null, maxSkok = 0, maxZoomSkok = 0, granica = 0, przeszedl = false;
    for (let d = od; d <= doo; d += 50) {
      const p = kier === 'x' ? [d, 0, 0] : [0, d, 0];
      const we = wejscie(W, H, [p], { kokpit: true }), wy = dopasujKadr(we, utworzWynikKadru());
      const px = Math.hypot(wy.a, wy.b) * wy.zoom;   // środek kadru od gracza [px]
      if (pop) {
        maxSkok = Math.max(maxSkok, Math.abs(px - pop.px));
        maxZoomSkok = Math.max(maxZoomSkok, Math.abs(Math.log(wy.zoom / pop.zoom)));
        if (pop.miesci && !wy.miesci) { przeszedl = true; granica = d; }
      }
      pop = { px, zoom: wy.zoom, miesci: wy.miesci };
    }
    assert.ok(przeszedl, `${W}×${H} ${kier}: cel nie przeszedł przez granicę`);
    assert.ok(maxSkok < W * 0.01, `${W}×${H} ${kier}: skok środka ${maxSkok.toFixed(1)} px przy kroku 50 j. (granica ~${granica} j.)`);
    assert.ok(maxZoomSkok < 0.01, `${W}×${H} ${kier}: skok zoomu ${maxZoomSkok}`);
  }
});

test('przesunięcie środka przycinane do limitu riga, nie odrzucane (cel na wschodzie — kadr nie dalej niż trzeba)', () => {
  nastawyDomyslne();
  const W = 1920, H = 1080, we = wejscie(W, H, [[16000, 0, 0]]), wy = dopasujKadr(we, utworzWynikKadru());
  assert.ok(wy.miesci);
  // ten sam kadr ze środkiem na limicie: o 2% bliżej już się nie mieści (zoom najbliższy możliwy)
  const we2 = wejscie(W, H, [[16000, 0, 0]]); we2.zoomMax = wy.zoom * 1.02;
  const wy2 = dopasujKadr(we2, utworzWynikKadru());
  assert.ok(wy2.zoom < we2.zoomMax);
  assert.ok(Math.abs(wy.a) * wy.zoom <= we.ofsMaxX + 1e-6);
});

test('strefa przy dolnej krawędzi (kopuła) spycha obraz w górę, także gdy punkt jest w jej dolnej połowie', () => {
  nastawyDomyslne();
  const W = 1920, H = 1080, we = wejscie(W, H, [[0, -2600, 0]]), wy = dopasujKadr(we, utworzWynikKadru());
  const { out } = rzutKamera(W, H, we, wy);
  for (const q of out) { assert.ok(wPelni(we, q), JSON.stringify(q)); assert.ok(poza(we, q), JSON.stringify(q)); }
});

test('cele kadru (czyste): histereza 1,0 / 1,2 × zasięg, odwrót do 2,0 ×, grupa ×1,3 / +3000 j., najwyżej 4, namiar bez dubla, NaN', () => {
  nastawyDomyslne();
  const sel = utworzWyborCelow(), we = utworzWejscieKadru();
  const o = (dx, dy, wrogAi = true, odwrot = false, zasieg = 5000) => { const c = utworzKandydata(); c.ref = {}; c.dx = dx; c.dy = dy; c.r = 400; c.wrogAi = wrogAi; c.odwrot = odwrot; c.zasieg = zasieg; return c; };
  const wej = { rg: 800, nasz: 9000, namiar: { jest: false, ref: null, dx: 0, dy: 0, dz: 0, r: 0 }, okrety: [], n: 0 };
  const ustaw = (lista) => { wej.okrety = lista; wej.n = lista.length; };
  // wejście przy 1,0 × 9000, wyjście przy 1,2 ×
  const a = o(9500, 0); ustaw([a]);
  assert.equal(wybierzCeleKadru(sel, wej, we), false, '9,5 tys. j. — poza');
  a.dx = 8900; assert.equal(wybierzCeleKadru(sel, wej, we), true, 'wchodzi przy 8,9');
  a.dx = 10500; assert.equal(wybierzCeleKadru(sel, wej, we), true, 'trzyma do 1,2 ×');
  a.dx = 11000; assert.equal(wybierzCeleKadru(sel, wej, we), false, 'wychodzi za 10,8');
  a.dx = 8900; wybierzCeleKadru(sel, wej, we);
  a.odwrot = true; a.dx = 17000; assert.equal(wybierzCeleKadru(sel, wej, we), true, 'odwrót trzyma do 2,0 ×');
  a.dx = 18500; assert.equal(wybierzCeleKadru(sel, wej, we), false);
  // nie-wróg / AI wył. — nie; neutralny z namiarem — tak
  const n1 = o(3000, 0, false); ustaw([n1]);
  assert.equal(wybierzCeleKadru(sel, wej, we), false);
  wej.namiar = { jest: true, ref: n1.ref, dx: 3000, dy: 0, dz: 0, r: 400 };
  assert.equal(wybierzCeleKadru(sel, wej, we), true); assert.equal(we.n, 2);
  // namiar na wrogu w zasięgu — jeden punkt, nie dwa
  const w1 = o(4000, 0); ustaw([w1]); wej.namiar = { jest: true, ref: w1.ref, dx: 4000, dy: 0, dz: 0, r: 400 };
  wybierzCeleKadru(sel, wej, we); assert.equal(we.n, 2);
  wej.namiar = { jest: false, ref: null, dx: 0, dy: 0, dz: 0, r: 0 };
  // grupa: najbliższy 3000 → do max(3900, 6000); najwyżej 4
  ustaw([o(3000, 0), o(5900, 0), o(6100, 0), o(0, 3100), o(0, 3200), o(0, 3300), o(0, 3400)]);
  wybierzCeleKadru(sel, wej, we);
  assert.equal(we.n, 1 + 4, 'najwyżej 4 najbliższych');
  ustaw([o(3000, 0), o(5900, 0), o(6100, 0)]);
  wybierzCeleKadru(sel, wej, we);
  assert.equal(we.n, 1 + 2, '6,1 tys. j. poza grupą');
  // NaN w pozycji — pominięty
  ustaw([o(NaN, 0)]);
  assert.equal(wybierzCeleKadru(sel, wej, we), false);
  wej.namiar = { jest: true, ref: {}, dx: NaN, dy: 0, dz: 0, r: 400 };
  assert.equal(wybierzCeleKadru(sel, wej, we), false, 'namiar z NaN nie daje „mieści się”');
  // CELE WSKAZANE (kierowanie ogniem): neutralny / bez AI wskazany — cel w zasięgu walki; daleko (próg wskazania ~86 tys. j.)
  // — nie; poza filtrem grupy i limitem 4; wskazany = cel namiaru — jeden punkt
  wej.namiar = { jest: false, ref: null, dx: 0, dy: 0, dz: 0, r: 0 };
  const ws = (dx, dy) => { const c = o(dx, dy, false); c.wskazany = true; return c; };
  ustaw([ws(5000, 0)]); assert.equal(wybierzCeleKadru(sel, wej, we), true);
  ustaw([ws(60000, 0)]); assert.equal(wybierzCeleKadru(sel, wej, we), false, 'wskazany daleko nie trzyma kadru');
  const wd = ws(10000, 0); ustaw([wd]); wybierzCeleKadru(sel, wej, we);   // 10 tys. > 9 tys. — nie wchodzi
  assert.equal(we.n, 1);
  wd.dx = 8800; wybierzCeleKadru(sel, wej, we); wd.dx = 10500; assert.equal(wybierzCeleKadru(sel, wej, we), true, 'histereza jak wróg');
  ustaw([o(3000, 0), ws(8000, 0), ws(0, 8000), ws(-8000, 0), ws(0, -8000), ws(6000, 6000)]);
  wybierzCeleKadru(sel, wej, we);
  assert.equal(we.n, 1 + 1 + 5, 'wskazane poza grupą (najbliższy wróg 3 tys.) i limitem 4');
  const wn = ws(4000, 0); ustaw([wn]); wej.namiar = { jest: true, ref: wn.ref, dx: 4000, dy: 0, dz: 0, r: 400 };
  wybierzCeleKadru(sel, wej, we); assert.equal(we.n, 2, 'wskazany = namiar — jeden punkt');
});

test('skok / hipercruise: kadr gaśnie (bez sygnału walki), przełącznik „stała” — też; wolna kamera — kadr stoi', () => {
  nastawyDomyslne();
  const st = utworzKadrBitwy(), zg = 0.225, dt = 1 / 120;
  for (let i = 0; i < 360; i++) krokKadruBitwy(st, { dt, walka: true, wynik: wynik(zg, -0.7), zoomGracza: zg });
  // wolna: zamrożony
  const l = st.log, b = st.b;
  for (let i = 0; i < 240; i++) krokKadruBitwy(st, { dt, walka: true, wynik: wynik(zg, -1.5, 0, 9000), zoomGracza: zg, wolna: true });
  assert.equal(st.log, l); assert.equal(st.b, b);
  // blokada: walka zdjęta, przesunięcie środka w ~1,5 s do zera; człon zoomu stoi (składa go kamera — test „skok z walki”);
  // kółko w blokadzie nie jest kółkiem walki
  for (let i = 0; i < 180; i++) krokKadruBitwy(st, { dt, walka: true, wynik: wynik(zg, -0.7), zoomGracza: zg, blokada: true });
  assert.ok(Math.abs(st.b) < 100, `przesunięcie po 1,5 s blokady ${st.b}`);
  assert.equal(st.log, l);
  assert.equal(st.walka, false);
  assert.equal(kolkoKadru(st, 0.1, zg, 0.02, 3), false);
  // „stała”: kadr nie rusza
  ustawNastawyKadru({ tryb: 'stala' });
  const s2 = utworzKadrBitwy();
  for (let i = 0; i < 240; i++) krokKadruBitwy(s2, { dt, walka: true, wynik: wynik(zg, -0.7), zoomGracza: zg });
  assert.equal(s2.log, 0); assert.equal(s2.b, 0); assert.equal(s2.walka, false);
  nastawyDomyslne();
});

test('Alt w walce: zablokowana → wolna → zablokowana bez skoku pozy (zoom na ekranie i środek ciągłe)', () => {
  nastawyDomyslne();
  const k = utworzKamere(1920, 1080), u = utworzUklad(0, 0), dt = 1 / 120;
  const kr = (wolna) => { krokKadruBitwy(k.bitwa, { dt, walka: true, wynik: wynik(k.zoom, -0.6, 500, 2500), zoomGracza: k.zoom, wolna }); return krokKamery(k, { dt, u, poza: [0, 0, 0], v: [0, 0] }); };
  for (let i = 0; i < 480; i++) kr(false);
  const c0 = JSON.parse(JSON.stringify(kr(false)));
  przelaczTryb(k, 'wolna');
  const c1 = kr(true);
  assert.ok(Math.abs(c1.zoom - c0.zoom) / c0.zoom < 1e-3, `zoom ${c0.zoom} → ${c1.zoom}`);
  assert.ok(Math.abs(c1.cel[0] - c0.cel[0]) < 2 && Math.abs(c1.cel[1] - c0.cel[1]) < 2, 'cel kamery bez skoku');
  for (let i = 0; i < 120; i++) kr(true);
  przelaczTryb(k, 'zablokowana');
  const c1b = JSON.parse(JSON.stringify(k.cam));
  const c2 = kr(false);
  assert.ok(Math.abs(c2.zoom - c1.zoom) / c1.zoom < 0.01);
  assert.ok(Math.abs(c2.cel[0] - c1b.cel[0]) < 5 && Math.abs(c2.cel[1] - c1b.cel[1]) < 5, 'powrót: cel kamery bez skoku');
  // po powrocie (0,5 s) cel kamery tam, gdzie prowadzi kadr bitwy (jak przed Alt)
  for (let i = 0; i < 120; i++) kr(false);
  const c3 = kr(false);
  assert.ok(Math.abs(c3.cel[0] - c0.cel[0]) < 5 && Math.abs(c3.cel[1] - c0.cel[1]) < 5, `cel po powrocie ${c3.cel} vs ${c0.cel}`);
  assert.ok(Math.abs(c3.zoom / c0.zoom - 1) < 1e-3);
});

// `krokKamery` alokuje dalej (~150 B / klatkę: argumenty liczbowe riga i rzutu — dług sprzed kadru, raport) — poza pomiarem
test('bez alokacji w klatce: dopasujKadr + krokKadruBitwy', async () => {
  nastawyDomyslne();
  const W = 1920, H = 1080, we = wejscie(W, H, [[2000, 6000, 100], [-3000, 5000, 0]]), wy = utworzWynikKadru();
  const k = utworzKamere(W, H), weK = { dt: 1 / 240, walka: true, wynik: null, zoomGracza: 0.2 };
  const klatka = (i) => {
    we.px[1] = 2000 + (i % 100); dopasujKadr(we, wy);
    weK.wynik = wy; weK.zoomGracza = k.zoom; krokKadruBitwy(k.bitwa, weK);
  };
  for (let i = 0; i < 3000; i++) klatka(i);
  const best = await untilSteady(() => allocatedBytes(klatka, 2000), (b) => b < 16 * 1024, { warm: () => { for (let i = 0; i < 2000; i++) klatka(i); } });
  assert.ok(best < 16 * 1024, `przyrost ${best} B na 2000 klatek`);
});
