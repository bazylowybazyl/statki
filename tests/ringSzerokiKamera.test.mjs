// Przejście z portu na ląd szerokiego ringu (wierzchem do Ziemi): prawdziwy rdzeń (lot, horyzont, grunt lądu) i prawdziwa kamera gry z kamerą czynności, bez karty.
// Zgłoszenie użytkownika 2026-12-28: „jeszcze ma problemy z przejsciem na nowy ring wierzchem do ziemi”, „Kamera na olimpie jest za blisko”.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers/ladRingu.mjs';
import { daneModelu } from './helpers/aiScena.mjs';
import { ringMiary } from '../scripts/ring-kadr/ring.mjs';
import { sterownikWariantu } from '../scripts/ring-kadr/warianty.mjs';
import { ScenaSzkieletu } from '../src/okrety-szkielet/scena.js';
import { orientacjaStartu, resetLotu, strefaPlanety } from '../src/okrety-szkielet/lotPlanetarny.js';
import { zerujHoryzont } from '../src/okrety-szkielet/horyzont.js';
import { wyrownajKadlub } from '../src/okrety-szkielet/obrotKadluba.js';
import { utworzNapedSceny } from '../src/okrety-szkielet/naped/wpiecie.js';
import { kuleFizyki } from '../src/gra/naped/kule.js';
import { ustawKamerePlanety } from '../src/gra/planeta21/modul.js';
import { krokKamery, rzutNaEkran, ustawZblizenie, utworzKamere, zoomStartu } from '../src/gra/kamera.js';
import { utworzKadrRingu } from '../src/gra/stocznia/kadrRingu.js';
import { utworzKadrToru } from '../src/gra/tor/kadrToru.js';
import { modulKadru } from '../src/gra/kadr/modul.js';
import { utworzObrecz } from '../src/gra/kadr/obreczRingu.js';
import { GRA, LOT } from '../src/gra/kadr/czynnosci.js';

const HZ = 60, DEG = 180 / Math.PI, PI = Math.PI, R = ringMiary('ziemia'), u = R.u, ziemia = R.mapa.planets.find((p) => p.ringTN), ld = ziemia.ladowanie, kule = kuleFizyki(R.mapa, u), k = kule.find((q) => q.id === 'earth');
/** Łuk między wyspami: port ma tu tylko wąski kadłub. */
const PRZERWA = 175000;

async function swiat(okret) {
  const sc = new ScenaSzkieletu({ [okret]: await daneModelu(okret) }, { gracz: okret, kukly: [], szkielet: 'rzadki', masy: 'gra' });
  sc.planeta21 = strefaPlanety(k, { R: k.R, w: 2, h: 2, profil: { regolit: false } }); sc.naped = utworzNapedSceny(sc); sc.naped.rozkaz('kule', kule, null, { skala: R.mapa.skalaOrbit });
  const b = sc.gracz.model.bodies[0], dl = sc.gracz.d.obrys.x1 - sc.gracz.d.obrys.x0, p = R.naScene(PRZERWA, 0, 0, {});
  const kam = utworzKamere(1920, 1080), r = kam.ring = utworzKadrRingu(R.uklad, 'auto'), m9 = new Float64Array(9), o3 = [0, 0, 0]; ustawZblizenie(kam, dl, 0.1 * dl); kam.zoom = kam.zoomCel = zoomStartu(kam); r.tor = utworzKadrToru(R.trasa, { dl, nad: 0 });
  sc.gracz.model.liczRame(); const rama = { pos: sc.gracz.model.ramaM.o, R: sc.gracz.model.ramaM.R }, fiz = { gracz: sc.gracz, okrety: [sc.gracz], napedStan: null, czas: 0, torStan: null, dokStan: null, walka: { zd: null, nastawy: null }, atmosfera: null, horyzontStan: null };
  const ctx = { kam, u, uklad: R.mapa, S: { mysz: { x: 0, y: 0 }, pauza: false }, okno: { W: 1920, H: 1080 }, fiz, celeWalki: null, przelaczniki: null, okr3d: { obrazGracza: () => ({ rama }), obrazOkretu: () => null }, hak: {}, lot21: { k: ld, obrazy: [{ k: ld }], obraz: { grunt: () => ({ h: 0 }) } }, zglos() {} };
  const S = await sterownikWariantu(R, 'filmowy'); S.wlacz(kam, ctx, 'filmowy'); await modulKadru.start(ctx);
  const t = { teraz: 0, dtK: 1 / HZ, dtGry: 1 / HZ, wej: sc.wejscie, cam: null }, obrecz = utworzObrecz({ x: ld.x, y: -ld.y, ladRingu: ld.ladRingu }, R.o);
  const T = { sc, b, dl, kam, cz: kam.czyn, ctx, slad: [], grunt: sc.naped.gruntLadu, obrecz, stan: () => sc.planeta21.stan,
    gdzie() { const q = R.naLuk(b.pos.x + u.X, b.pos.y + u.Y, {}); return { s: q.s, bok: q.bok, z: b.pos.z }; },
    postaw(bok, z, kurs, v = 0, s = PRZERWA) {
      R.naScene(s, bok, z, p); const a = p.kurs + kurs, x = p.x - u.X, y = p.y - u.Y; resetLotu(sc.planeta21); zerujHoryzont(sc.horyzont); sc.lot.ped = sc.lot.obrotZ = sc.lot.omega = 0; wyrownajKadlub(sc.lot);
      sc.gracz.ustawPoze(x, y, z, a, v * Math.cos(a), v * Math.sin(a), 0, orientacjaStartu(sc.planeta21, x, y, z, a)); return T;
    },
    lec(klawisze, ile) {
      for (const q of Object.keys(sc.wejscie)) if (typeof sc.wejscie[q] === 'boolean') sc.wejscie[q] = klawisze.includes(q);
      for (let n = 0; typeof ile === 'function' ? !ile(T.gdzie()) && n < 200 * HZ : n < ile * HZ; n++) {
        sc.krok(); sc.gracz.model.liczRame(); fiz.czas += 1 / HZ; t.teraz += 1000 / HZ; const A = fiz.atmosfera = sc.planeta21.aktywna ? sc.planeta21.stan : null; fiz.horyzontStan = sc.horyzont.k ? { id: 'earth', t: sc.horyzont.t } : null;
        modulKadru.przedKrokiem(ctx, t); S.przed(ctx, t); const c = t.cam = krokKamery(kam, { dt: 1 / HZ, dtGry: 1 / HZ, u, poza: rama.pos, R: rama.R, v: A ? [A.vx, A.vy] : [b.vel.x, b.vel.y], kule: null });
        ustawKamerePlanety(c, ld, null, m9, o3, rama.pos, u, false, sc.horyzont.k ? sc.horyzont.t : NaN); kam.czyn.klatka(kam, c, rama, u, null, 1 / HZ, null);
        const P = c.position, e = rzutNaEkran(c, rama.pos[0] + u.X, rama.pos[1] + u.Y, rama.pos[2]), M = T.gdzie();
        T.slad.push({ ...M, zr: kam.czyn.zrodlo, h: sc.horyzont.t, przod: c.przod.slice(), gora: c.gora.slice(), D: c.odleglosc, oko: [P.x - u.X - rama.pos[0], P.y - u.Y - rama.pos[1], P.z - rama.pos[2]], nadLadem: obrecz.grunt(P.x, P.y, P.z), x: e.x / 1920, y: e.y / 1080 });
      }
      return T;
    } };
  return T;
}
/** Największa zmiana prędkości między sąsiednimi klatkami: obrotu [°/s] i oka [°/s widziane z odległości okrętu]. Skok obrazu widać jako pik. */
function szarpniecie(L) {
  let obrot = 0, oko = 0, a0 = null, b0 = null;
  for (let i = 1; i < L.length; i++) {
    const p = L[i - 1], c = L[i], a = [...c.przod.map((v, q) => (v - p.przod[q]) * HZ * DEG), ...c.gora.map((v, q) => (v - p.gora[q]) * HZ * DEG)], b = c.oko.map((v, q) => (v - p.oko[q]) / c.D * HZ * DEG);
    if (a0) { obrot = Math.max(obrot, Math.hypot(...a.map((v, q) => v - a0[q]))); oko = Math.max(oko, Math.hypot(...b.map((v, q) => v - b0[q]))); } a0 = a; b0 = b;
  }
  return { obrot, oko };
}

test('grunt dla kamery to ten sam ląd, który trzyma okręt w rdzeniu, a krawędź portu sięga tylko tam, gdzie stoi miasto', async () => {
  const T = await swiat('atlas');
  for (let i = 0; i < 600; i++) { const s = (i * 71919.37) % R.o.obwod, bok = -30000 + (i * 1379.3) % 60000, z = -160000 + (i * 911.7) % 170000, p = R.naScene(s, bok, z, {}); assert.ok(Math.abs(T.obrecz.grunt(p.x, p.y, z) - T.grunt.odstep(s, bok, z)) < 0.01, `${s}, ${bok}, ${z}`); }
  const brzeg = (s) => { const p = R.naScene(s, 0, 0, {}); return T.obrecz.brzeg(p.x, p.y); }; assert.equal(brzeg(PRZERWA - 5000), 6400); assert.ok(brzeg(142300) > 12000);
});

for (const okret of ['atlas', 'olimp-mars']) test(`z portu na ląd na ciągu, ${okret}: kadłub idzie za krawędzią razem z poziomem, a kamera cały czas prowadzi zza rufy`, async () => {
  const T = await swiat(okret); T.postaw(-9000, 2900, -PI / 2, 400).lec(['naprzod'], 2); T.slad.length = 0; T.lec(['naprzod', 'dol'], (m) => m.z < -26000).lec(['naprzod'], 5);
  const L = T.slad, a = T.stan(), q = szarpniecie(L); assert.ok(L.every((c) => c.zr === LOT), 'kamera portu nie zabiera okrętu, który minął krawędź');
  assert.ok(Math.abs(a.kat) < 0.05 && Math.abs(a.przechyl) < 0.05 && !a.reczny, `na lądzie poziomo: ${(a.kat * DEG).toFixed(0)}°, ${(a.przechyl * DEG).toFixed(0)}°`); assert.equal(T.sc.horyzont.t, -1);
  const F = T.sc.gracz.model.ramaM.R; assert.ok(F[6] < -0.98, 'dziób wzdłuż lądu, od portu');
  assert.ok(q.obrot < 3 && q.oko < 6, `bez skoku obrazu: ${q.obrot.toFixed(1)}, ${q.oko.toFixed(1)}`);
  for (const c of L) assert.ok(c.nadLadem > 300 && c.x > 0.4 && c.x < 0.6 && c.y > 0.5 && c.y < 0.75, `oko ${c.nadLadem.toFixed(0)} m nad lądem, okręt na ${c.x.toFixed(2)}, ${c.y.toFixed(2)}`);
  const D = L.map((c) => c.D / T.dl); assert.ok(Math.min(...D) > 1.5 && Math.max(...D) < 3.4, `oko ${Math.min(...D).toFixed(2)}–${Math.max(...D).toFixed(2)} długości okrętu za nim`);
});

test('kto leci z dziobem w górę albo wraca z lądu do portu, leci prosto jak dotąd', async () => {
  const T = await swiat('atlas'); T.postaw(-9000, 2900, -PI / 2, 400).lec(['dziobGora'], 0.8).lec(['naprzod', 'dol'], (m) => m.z < -20000 || m.bok < -60000);
  assert.ok(T.stan().reczny || T.gdzie().bok < -60000, 'zadarty dziób zostaje wycelowany tam, gdzie był');
  T.postaw(-16000, -30000, PI / 2, 300); let F = T.sc.gracz.model.D._refreshRot(T.b); assert.ok(F[6] > 0.98, 'dziób ku portowi'); T.lec(['naprzod'], (m) => m.z > 4000);
  F = T.sc.gracz.model.D._refreshRot(T.b); assert.ok(F[6] > 0.95 && T.gdzie().bok < -10000, `powrót ku portowi nie wciąga okrętu w jego burtę: ${F[6].toFixed(2)}, bok ${T.gdzie().bok.toFixed(0)}`);
  T.postaw(-16000, -16000, 0, 300).lec(['naprzod', 'gora'], (m) => m.z > -9000 || m.bok < -60000); assert.equal(T.stan().reczny, false, 'lot wzdłuż ringu zostaje zwykłym lotem w poziomie');
});

test('Olimp przy ringu: kamera portu go nie prowadzi, oko stoi co najmniej dwie długości za nim, także w miejscu startu przed bramą', async () => {
  const T = await swiat('olimp-mars'); for (const [bok, z, kurs, s] of [[18000, 0, -PI / 2, 0], [20000, 0, 0, 0], [22000, 1500, 0.2, 60000], [-12500, -80000, 0, 4612000]]) { T.postaw(bok, z, kurs, 0, s).lec([], 1.5); assert.equal(T.cz.zrodlo, LOT, `bok ${bok}`); assert.ok(T.kam.cam.odleglosc > 2.4 * T.dl, `${(T.kam.cam.odleglosc / T.dl).toFixed(2)} długości przy ${bok}, ${z}`); }
  // mniejszego okrętu przed bramą i w kanale dalej prowadzi kamera portu
  const A = await swiat('atlas'); A.postaw(0, 0, 0, 200, 30000).lec(['naprzod'], 3); assert.equal(A.cz.zrodlo, GRA); A.postaw(-9000, 600, -PI / 2, 300).lec(['naprzod'], 2); assert.equal(A.cz.zrodlo, LOT, 'nad pustką za krawędzią już nie');
});

test('przy zadartym dziobie tuż nad lądem oko nie wchodzi w ziemię', async () => {
  const T = await swiat('atlas'); T.postaw(-7600, -60000, 0, 200).lec([], 1).lec(['dziobGora', 'naprzod'], 4); assert.ok(T.stan().kat > 0.5, `dziób ${(T.stan().kat * DEG).toFixed(0)}°`); T.slad.length = 0; T.lec(['naprzod'], 3);
  for (const c of T.slad) assert.ok(c.nadLadem > 40, `oko ${c.nadLadem.toFixed(0)} m`); assert.ok(szarpniecie(T.slad).obrot < 8);
});
