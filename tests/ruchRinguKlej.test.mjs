// Klej strony ruchu w ringu (`src/gra/ruchRingu/modul.js`, zegar statków w `src/gra/stocznia/modul.js`): rozkaz z danymi ringu, poprawki
// z migawki do obrazu, wybuchy z rozbitych statków, czas gry zamiast zegara strony. Bez przeglądarki.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describePlanet } from '../src/3d/planetGen/planetGenSpec.js';
import { ukladStoczni } from '../src/game/ringStocznia/ukladStoczni.js';
import { TYP_RUCHU, utworzRuchRingu21 } from '../src/game/ringStocznia/ruchRingu21.js';
import { RuchRinguSceny } from '../src/okrety-szkielet/ruchRingu/stan.js';
import { modulRuchuRingu } from '../src/gra/ruchRingu/modul.js';
import { modulStoczni } from '../src/gra/stocznia/modul.js';
import { modulDworca } from '../src/gra/dworzec/modul.js';
import { zbudujUklad } from '../src/gra/mapaUkladu.js';
import { dodajPlanete } from '../src/gra/planeta21/modul.js';
import { wejscieStoczni } from '../src/gra/stocznia/stanStoczni.js';

const m = zbudujUklad(undefined, { orbity: 10 }); dodajPlanete(m, describePlanet({ type: 'terran', seed: 21 }).rKm * 1000, 'ring');
const uklad = ukladStoczni(wejscieStoczni(m, [], 'C')), { orbita, montaz } = uklad.droga;

function gra({ rdzen = true } = {}) {
  const statki = utworzRuchRingu21({ orbita, montaz }), wybuchy = [], rozkazy = [], fiz = { czas: 10, ruchRingu: null };
  modulStoczni.uklad = uklad; modulStoczni.obraz = { przesla: { tabor: { statki, zegar: { czas: null, cofnij: 0 } }, miasto: { wToku: () => false } } }; modulDworca.obraz = { ruch: { statki: null } };
  const ctx = { u: { X: 1000, Y: 2000 }, fiz, wybuch: (o) => { wybuchy.push({ ...o }); return true; }, F: { naZmianeOkretow: [], zdalna: { rozkaz: async (nazwa, dane) => { rozkazy.push([nazwa, structuredClone(dane)]); if (rdzen) fiz.ruchRingu = new RuchRinguSceny(structuredClone(dane)); return rdzen; } } } };
  return { ctx, statki, wybuchy, rozkazy, fiz };
}
const zdarzenie = (z) => ({ nr: 1, rodzaj: 'rozbicie', typ: TYP_RUCHU.FRACHTOWIEC, linia: 0, klucz: 5, x: 0, y: 0, z: 0, nx: 1, ny: 0, nz: 0, r: 71, dl: 508, kurs: Math.PI / 2, vx: 0, vy: 200, vz: 0, cx: 100, cy: 50, cz: -1100, predkosc: 400, okret: 1, ...z });

test('start wysyła dane ringu, a bez rdzenia, który zna rozkaz, gra jedzie jak dotąd', async () => {
  const g = gra(); await modulRuchuRingu.start(g.ctx); assert.equal(g.rozkazy.length, 1); assert.equal(g.rozkazy[0][0], 'ruchRingu'); assert.equal(g.rozkazy[0][1].dworce, true); assert.equal(modulRuchuRingu.wlaczony, true); assert.equal(modulDworca.obraz.ruch.statki, g.statki);
  assert.equal(g.rozkazy[0][1].srodek.x, uklad.srodekRingu.x - 1000);
  const b = gra({ rdzen: false }); await modulRuchuRingu.start(b.ctx); assert.equal(modulRuchuRingu.wlaczony, false); modulRuchuRingu.poKrokuFizyki(b.ctx); assert.equal(b.wybuchy.length, 0);
});

test('migawka trafia do obrazu, a rozbity frachtowiec dostaje kule ognia wzdłuż całego kadłuba', async () => {
  const g = gra(); await modulRuchuRingu.start(g.ctx); const wzor = utworzRuchRingu21({ orbita, montaz }), Z = wzor.zapisy;
  wzor.WE[1] = 60 * orbita.krok; wzor.zbierz(); Z.KL[0] = wzor.KLUCZ[0]; const r = Z.zapis(); Z.DS[r] = -40; Z.DB[r] = 12;
  g.fiz.ruchRingu.zastosuj({ p: wzor.zapisz(), zd: [zdarzenie()] }); modulRuchuRingu.poKrokuFizyki(g.ctx); assert.equal(g.statki.zapisy.licz.zapisow, 1);
  assert.equal(g.wybuchy.length, 1); const w = g.wybuchy[0]; assert.deepEqual([w.x, w.y, w.z, w.profile], [1100, -2050, -1100, 'capital']); assert.ok(w.vy < 0 && Math.abs(w.vy + 100) < 1e-9, 'gra ma y w dół');
  g.fiz.ruchRingu.zastosuj({ p: null, zd: null }); for (let i = 0; i < 60; i++) { g.fiz.czas += 1 / 60; modulRuchuRingu.poKrokuFizyki(g.ctx); } assert.equal(g.statki.zapisy.licz.zapisow, 0); assert.equal(g.wybuchy.length, 5);
  const y = g.wybuchy.map((q) => q.y); assert.ok(Math.max(...y) - Math.min(...y) > 250, 'wzdłuż kadłuba');
  // F9: reszta sekwencji i poprawki przepadają
  g.fiz.ruchRingu.zastosuj({ p: null, zd: [zdarzenie({ nr: 2 })] }); modulRuchuRingu.poKrokuFizyki(g.ctx); g.ctx.F.naZmianeOkretow[0]('reset'); assert.equal(modulRuchuRingu.kolejka.length, 0);
});

test('statki w obrazie jadą według czasu gry w chwili klatki', () => {
  const g = gra(), Z = modulStoczni.obraz.przesla.tabor.zegar, s = Object.create(modulStoczni); s.wariant = 'C'; s.klatka = { takt: 16, ruch: 1, reszta: 1, odchylenie: 0, koniec: 0, wToku: false }; s.obraz = { ...modulStoczni.obraz, U: {}, przekroj() { s.wzial = Z.czas; } };
  g.ctx.okr3d = { obrazGracza: () => ({ rama: { pos: [0, 0, 0], R: [] } }) }; g.fiz.czas = 50;
  s.poKamerze(g.ctx, { teraz: performance.now(), dtK: .016, alpha: .25, cam: { position: { x: 0, y: 0, z: 0 } } }); assert.ok(Math.abs(s.wzial - (50 - .75 / 60)) < 1e-12 && Math.abs(Z.cofnij - .75 / 60) < 1e-12);
});
