// Palma Nova: okręt nad laguną i w Zapadlisku. Pole miasta (`src/game/miastoB/lot.js`) trzyma go nad wodą i z dala od murów bez skoków
// prędkości, jacht siada na wodzie, a poza miastem nic się nie zmienia. Kamera schodzi za okrętem do Zapadliska.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { ScenaSzkieletu, daneModelu } from '../src/okrety-szkielet/scena.js';
import { MODELE_SZKIELETU, plikiModelu } from '../src/okrety-szkielet/modele.js';
import { parsujGlb } from '../src/okrety-szkielet/obraz/glb.js';
import { LOT_B, LotMiasta, daneLotu, odczytajBryly, ustawMiastoSceny } from '../src/game/miastoB/lot.js';
import { utworzUkladB } from '../src/game/miastoB/uklad.js';
import { stepCameraRigRing } from '../src/game/cameraRig.js';
import { kadrZapadliska } from '../src/gra/miastoB/kadr.js';
import { rozpoznajRing, utworzKadrRingu } from '../src/gra/stocznia/kadrRingu.js';
import { zbudujDuzyUklad } from '../src/gra/duzyUklad.js';
import { wejscieStoczni } from '../src/gra/stocznia/stanStoczni.js';
import { bajtyBryl, daneMiasta } from './helpers/miastoB.mjs';

const ATLAS = { x0: -849, x1: 849, y0: -297, y1: 297, z0: -188, z1: 188 }, JACHT = { x0: -218, x1: 218, y0: -87, y1: 87, z0: -56, z1: 56 }, DT = 1 / 60;
const we = wejscieStoczni(zbudujDuzyUklad(), [], 'C'), U = utworzUkladB({ orbita: we.orbita, ...daneMiasta() }), S = we.srodek, u = { X: S.x + 6.1e6, Y: S.y - 2e6 };
const L = new LotMiasta(structuredClone(daneLotu(U, S, u)));

/** Lot z miejsca planu: `ped(t, v, osie)` zmienia prędkość (stery), dziób idzie za `kurs` [° od kierunku lotu ku planecie]. */
function lec(obrys, [x, g, h], kurs, sekund, ped, start = [0, 0, 0]) {
  const w = {}, p = U.naRing(x, g, h, {}), pos = { x: p.x + S.x - u.X, y: p.y + S.y - u.Y, z: p.z }, k = p.kurs - kurs * Math.PI / 180, c = Math.cos(k), s = Math.sin(k), R = [c, -s, 0, s, c, 0, 0, 0, 1], osie = { przod: [c, s], bok: [-s, c] };
  const v = { x: start[0] * c, y: start[0] * s, z: start[2] }, wy = { minWoda: Infinity, minMur: Infinity, skok: 0, slad: [], wPolu: 0 };
  for (let i = 0; i < sekund * 60; i++) {
    ped(i * DT, v, osie);
    const vx = v.x, vy = v.y, vz = v.z; if (L.krok({ R, pos: [pos.x, pos.y, pos.z], sh: [0, 0, 0] }, obrys, v, pos)) { wy.wPolu++; wy.skok = Math.max(wy.skok, Math.hypot(v.x - vx, v.y - vy, v.z - vz)); }
    pos.x += v.x * DT; pos.y += v.y * DT; pos.z += v.z * DT; wy.minWoda = Math.min(wy.minWoda, L.stan.przeswit);
    U.naPlan(pos.x + u.X - S.x, pos.y + u.Y - S.y, pos.z, w); wy.koniec = { x: w.x, g: w.g, h: w.h, v: Math.hypot(v.x, v.y, v.z), vz: v.z };
    for (const [a, b] of [[obrys.x0, 0], [obrys.x1, 0], [0, obrys.y0], [0, obrys.y1]]) { U.naPlan(pos.x + a * c - b * s + u.X - S.x, pos.y + a * s + b * c + u.Y - S.y, pos.z, w); wy.najQ = Math.max(wy.najQ ?? 0, w.g > -600 ? U.promienZapadu(w.x, w.g) : 0); }
  }
  return wy;
}
const dolem = (t, v) => { v.z = Math.max(-160, v.z - 165 * DT); };

test('Nad laguną Atlas zatrzymuje się 60 m nad lustrem, jacht siada na wodzie, a grunt ustępuje miejsca', () => {
  const a = lec(ATLAS, [1500, 2700, 700], 0, 20, dolem);
  assert.ok(a.minWoda > LOT_B.woda - 4 && a.koniec.h - 188 < 14 + LOT_B.woda + 12, `prześwit ${a.minWoda}, h ${a.koniec.h}`); assert.ok(Math.abs(a.koniec.vz) < 4, `${a.koniec.vz}`); assert.ok(a.skok < 14, `szarpnięcie ${a.skok} m/s na krok`);
  const j = lec(JACHT, [28400, 3400, 500], 90, 20, dolem);
  assert.ok(j.minWoda < -4 && j.minWoda > -9, `stępka jachtu ${j.minWoda}`); assert.ok(Math.abs(j.koniec.vz) < 4);
  // lot przed siebie nad plażą na wzgórza: okręt idzie po stoku w górę
  const w = lec(ATLAS, [7000, 5200, 420], 90, 24, (t, v, o) => { v.x = o.przod[0] * 220; v.y = o.przod[1] * 220; v.z = Math.max(-60, v.z - 40 * DT); });
  assert.ok(w.koniec.g > 8300 && w.minWoda > -25 && w.koniec.h > 500, JSON.stringify([w.minWoda, w.koniec]));
});

test('Zapadlisko: Atlas wlatuje z kanału, hamuje przed murem, schodzi nad wodę i zawraca', () => {
  const przod = (t, v, o) => { const n = v.x * o.przod[0] + v.y * o.przod[1], d = Math.min(500, n + 60 * DT) - n; v.x += o.przod[0] * d; v.y += o.przod[1] * d; };
  // na wysokości dolnej półki: mur na promieniu .67
  const a = lec(ATLAS, [9900, -2160, -1350], 90, 30, przod, [400, 0, 0]);
  assert.ok(a.najQ < .672 && a.najQ > .6, `dziób przy ${a.najQ}`); assert.ok(a.koniec.v < 3, `prędkość przy murze ${a.koniec.v}`); assert.ok(a.skok < 12, `szarpnięcie ${a.skok}`);
  // nad górną półką mur ma promień 1
  const b = lec(ATLAS, [9900, -2160, -200], 90, 30, przod, [400, 0, 0]); assert.ok(b.najQ > .97 && b.najQ < 1.001, `${b.najQ}`);
  // zejście do dna w wolnym szybie
  const d = lec(ATLAS, [9900, -620, 300], 0, 40, dolem); assert.ok(d.koniec.h - 188 > U.dane.lustroDna + LOT_B.woda - 4 && d.koniec.h - 188 < U.dane.lustroDna + LOT_B.woda + 12, `h ${d.koniec.h}`);
  // wyjście do kanału jest wolne, a nad koroną zapory pole nie trzyma okrętu
  const k = lec(ATLAS, [9900, 300, -1200], -90, 8, (t, v, o) => { v.x = o.przod[0] * 300; v.y = o.przod[1] * 300; }); assert.ok(k.koniec.g < -2050 && k.wPolu === 0, JSON.stringify(k.koniec));
  const g = lec(ATLAS, [9900, -2160, 419], 90, 20, (t, v, o) => { v.x = o.przod[0] * 400; v.y = o.przod[1] * 400; }); assert.ok(g.koniec.g > 5700, JSON.stringify(g.koniec));
});

test('Poza miastem pole nie działa, rozkaz bez danych je zdejmuje', () => {
  const daleko = lec(ATLAS, [-60000, 3000, 100], 0, 2, dolem); assert.equal(daleko.wPolu, 0);
  const kanal = lec(ATLAS, [20000, -2160, 419], 0, 6, (t, v, o) => { v.x = o.przod[0] * 500; v.y = o.przod[1] * 500; }); assert.equal(kanal.wPolu, 0, 'przelot kanałem');
  const sc = {}; assert.ok(ustawMiastoSceny(sc, daneLotu(U, S, u)) && sc.miastoB instanceof LotMiasta); assert.ok(!ustawMiastoSceny(sc, null) && sc.miastoB === null);
  const p = U.naRing(5000, 3000, 2500, {}); assert.ok(L.wPoblizu({ x: p.x + S.x - u.X, y: p.y + S.y - u.Y, z: p.z }));
});

test('Kamera: w Zapadlisku za rufą, nad miastem i w kanale zostaje zwykły kadr', () => {
  const kadr = (x, g, h, kurs = 1) => { const p = U.naRing(x, g, h, {}), r = { sila: 0 }; return kadrZapadliska(r, U, p.x, p.y, p.z, kurs) ? r : null; };
  const r = kadr(9900, -400, -1900); assert.ok(r && r.sila === 1 && Math.abs(r.kierunek - (1 - Math.PI / 2)) < 1e-12 && r.strop > 2000);
  for (const m of [[9900, -2160, 419], [9900, -400, 500], [3000, 2000, 400], [9900, 5000, -1000], [-90000, -400, -1900]]) assert.equal(kadr(...m), null, m.join());
  // ramię kamery kończy się przed murem za rufą, a w stronę kanału sięga daleko
  const wrig = (x, g, h, stopnie) => { const q = U.naRing(x, g, h, {}), k = q.kurs - stopnie * Math.PI / 180, R = utworzKadrRingu({ droga: { orbita: { miastoB: { uklad: U }, r: U.r, kat: U.orbita.kat }, przekroj: { os: 0, polKanalu: 1540 } }, rim: U.r, punkty: { porty: [] }, srodekRingu: { x: 0, y: 0 } }); R.log = R.w = 0; for (let i = 0; i < 400; i++) { rozpoznajRing(R, q.x, q.y, q.z, k); stepCameraRigRing(R, 1 / 60, 1080 / 4800, 1080, 50, 40, { reka: false, log: 0 }, false); } const d = Math.exp(R.logH) / (2 * Math.tan(25 * Math.PI / 180)); return { d, az: R.az, k: k * 180 / Math.PI - 90, w: R.w, kat: R.kat }; };
  const doMuru = wrig(9900, 600, -1900, 90), doKanalu = wrig(9900, 400, -1900, -90), skos = wrig(9000, -200, -1900, 200);
  for (const q of [doMuru, doKanalu, skos]) { assert.ok(q.w > .99 && Math.abs(Math.sin((q.az - q.k) * Math.PI / 360)) < .02, `kamera za rufą: ${JSON.stringify(q)}`); }
  assert.ok(doMuru.d > 2600, `ramię nad kanałem ${doMuru.d}`);
  // oko jest nad dolną półką, więc jego mur to promień .67
  assert.ok(400 + doKanalu.d * Math.sin(doKanalu.kat * Math.PI / 180) < U.dane.zapadlisko.g + U.dane.zapadlisko.b * .67, `oko ${400 + doKanalu.d}`);
  // na samym dnie zwykły kadr ringu już nie działa, więc kamera nie może wrócić do widoku z góry
  assert.ok(kadr(9900, -1000, -1950));
});

test('Budowle: okręt nie przelatuje przez Koło i wieże, mieści się w obręczy, a kanał jest wolny', () => {
  const F = odczytajBryly(bajtyBryl()), M = new LotMiasta(daneLotu(U, S, u, F)), K = U.dane.kolo, bez = L.krok, os = (kat) => [Math.cos(kat * Math.PI / 180), Math.sin(kat * Math.PI / 180)];
  // szczyt i dolny łuk obręczy są ścianą, środek jest pusty
  assert.ok(M.doBryly(K.s[0], K.s[1], K.h + K.r) < 90 && M.doBryly(K.s[0], K.s[1], K.h + 900) > 600, `${M.doBryly(K.s[0], K.s[1], K.h + K.r)} ${M.doBryly(K.s[0], K.s[1], K.h + 900)}`);
  let kanal = Infinity; for (let x = -1000; x < 37800; x += 50) for (const b of [-300, 0, 300]) kanal = Math.min(kanal, M.doBryly(x, -2160 + b, 419)); assert.ok(kanal > ATLAS.z1 + LOT_B.bryla + 60, `kanał: najbliżej ${kanal}`);
  // ten sam lot co w innych testach, z polem budowli
  L.krok = (...a) => M.krok(...a); L.stan = M.stan;
  try {
    const [c, s] = os(U.dane.os), [nx, ng] = [c, s], h = K.h + K.r - 60, start = [K.s[0] - nx * 3000, K.s[1] - ng * 3000, h], lot = (t, v, o) => { const n = v.x * o.przod[0] + v.y * o.przod[1], d = Math.min(400, n + 60 * DT) - n; v.x += o.przod[0] * d; v.y += o.przod[1] * d; };
    const w = lec(ATLAS, start, U.dane.os, 24, lot, [350, 0, 0]); assert.ok((w.koniec.x - K.s[0]) * nx + (w.koniec.g - K.s[1]) * ng < -700 || Math.abs(w.koniec.h - h) > 250, `przez obręcz: ${JSON.stringify(w.koniec)}`); assert.ok(w.skok < 14, `szarpnięcie ${w.skok}`);
    const srodek = lec(ATLAS, [K.s[0] - nx * 3000, K.s[1] - ng * 3000, K.h + 850], U.dane.os, 18, lot, [350, 0, 0]); assert.ok((srodek.koniec.x - K.s[0]) * nx + (srodek.koniec.g - K.s[1]) * ng > 1500, `przez otwór: ${JSON.stringify(srodek.koniec)}`);
    // start nad laguną nie zaczyna się w niczym
    const r = lec(ATLAS, [1300, 1700, 520], 0, 3, () => {}); assert.ok(r.koniec.v < 3, `start: ${r.koniec.v}`);
  } finally { L.krok = bez; L.stan = { wPoblizu: false, dotyka: false, przeswit: Infinity, woda: false }; }
});

// ── Prawdziwa scena fizyki: ten sam krok co w workerze ──
const plik = (u) => { const b = readFileSync(`.${u}`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); }, json = (u) => JSON.parse(readFileSync(`.${u}`, 'utf8'));
function scena(klucz, zMiastem) {
  const p = plikiModelu(klucz), rz = existsSync(`.${p.rzadki.szkielet}`) ? { sj: json(p.rzadki.szkielet), pj: json(p.rzadki.plyty) } : null, m = MODELE_SZKIELETU[klucz];
  const d = daneModelu(json(p.szkielet), json(p.plyty), parsujGlb(plik(p.glb)), { uklad: m.uklad, klucz, nazwa: m.nazwa, rzadki: rz });
  const sc = new ScenaSzkieletu({ [klucz]: d }, { gracz: klucz, kukly: [], szkielet: 'rzadki', masy: 'gra', zgniot: 'wgryzanie', trybKukiel: 'dzialajace', zderzenia: 'kruche' });
  if (zMiastem) ustawMiastoSceny(sc, structuredClone(daneLotu(U, S, u, odczytajBryly(bajtyBryl()))));
  return { sc, postaw(x, g, h, kurs) { const q = U.naRing(x, g, h, {}); sc.gracz.ustawPoze(q.x + S.x - u.X, q.y + S.y - u.Y, q.z, q.kurs - kurs * Math.PI / 180, 0, 0, 0); }, plan() { const b = sc.gracz.model.bodies[0].pos; return U.naPlan(b.x + u.X - S.x, b.y + u.Y - S.y, b.z, {}); } };
}
test('Atlas w prawdziwej scenie: z kanału do Zapadliska, nad wodę i z powrotem', () => {
  const A = scena('atlas', true), { sc } = A, lec = (s, klawisze) => { Object.assign(sc.wejscie, { naprzod: false, wstecz: false, dol: false, gora: false, lewo: false, prawo: false }, klawisze); for (let i = 0; i < s * 60; i++) sc.krok(); return A.plan(); };
  A.postaw(9900, -2160, 419, 90); const start = lec(1, {}); assert.ok(Math.abs(start.h - 419) < 60 && Math.abs(start.g + 2160) < 200, JSON.stringify(start));
  const a = lec(9, { naprzod: true }); assert.ok(a.g > -900, `wlot ${a.g}`); lec(8, { wstecz: true });
  const b = lec(26, { dol: true }), dol = sc.gracz.d.obrys.z0;
  assert.ok(b.h < -1700, `schodzi do wody: h ${b.h}`); assert.ok(b.h + dol > U.dane.lustroDna + 45, `kadłub nad wodą: ${b.h + dol}`);
  const c = lec(6, {}); assert.ok(Math.abs(c.h - b.h) < 60 && Math.abs(sc.gracz.model.bodies[0].vel.z) < 6, 'wisi');
  const d = lec(30, { gora: true }); assert.ok(d.h > 300, `wznosi się ${d.h}`); assert.equal(sc.gracz.model.bodies.filter((q) => !q.dead).length, 1, 'kadłub cały');
  // bez miasta i ścian ringu pod okrętem nic nie ma, więc schodzi dalej: to pole miasta trzymało go nad wodą
  const B = scena('atlas', false); B.postaw(9900, -900, 419, 0); Object.assign(B.sc.wejscie, { dol: true }); for (let i = 0; i < 30 * 60; i++) B.sc.krok(); assert.ok(B.plan().h < b.h - 1000, `${B.plan().h}`);
});
