// Wieże na pochylonych mocowaniach (okręty Marsa: skosy burt pancernika i „Obrona P / L” M-07 — decyzja użytkownika
// 2026-12-20: „Pochyl jak w modelu”). Oś obrotu wieży = normalna płyty, namiar i limity pochylenia w układzie mocowania;
// mocowania z osią w pionie zostają na dawnej ścieżce (`gora` ±1) bit w bit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { daneModelu, scenaAi } from './helpers/aiScena.mjs';
import { ScenaSzkieletu } from '../src/okrety-szkielet/scena.js';
import { wiezeModelu, osieMocowania, PROG_PIONU } from '../src/okrety-szkielet/walka/gniazda.js';
import { bronOkretu, NASTAWY_GRY, RODZINY_WIEZ } from '../src/okrety-szkielet/walka/bronie.js';
import { ramaWiezy, wylotLufy } from '../src/okrety-szkielet/walka/walka.js';
import { wiezaSiega } from '../src/okrety-szkielet/walka/automat.js';
import { burtyModelu } from '../src/okrety-szkielet/ai/mozg.js';

const dane = { skip: !['pancernik-mars', 'niszczyciel-mars'].every((k) => existsSync(`assets/statki-szkielet/${k}/rzadki/plyty.json`)) };
// Kąt skosu z modeli Blendera (oś Z wieży od pionu): pancernik 22,5°, M-07 0,51 rad.
const SKOS = { 'pancernik-mars': 0.3927, 'niszczyciel-mars': 0.51 };
const POCHYLONE = { 'pancernik-mars': 6, 'niszczyciel-mars': 2 };

test('osieMocowania: pion zostaje na dawnej ścieżce, skos daje ortonormalny obrót z osią płyty', () => {
  assert.equal(osieMocowania(null), null);
  assert.equal(osieMocowania([[1, 0, 0, 5], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]]), null);
  assert.equal(osieMocowania([[1, 0, 0, 5], [0, -1, 0, 0], [0, 0, -1, 0], [0, 0, 0, 1]]), null, 'wieża dolna — znak gora');
  const a = 0.4, c = Math.cos(a), s = Math.sin(a);
  const O = osieMocowania([[1, 0, 0, 0], [0, 2 * c, -2 * s, 0], [0, 2 * s, 2 * c, 0], [0, 0, 0, 1]]);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    const d = O[i] * O[j] + O[3 + i] * O[3 + j] + O[6 + i] * O[6 + j];
    assert.ok(Math.abs(d - (i === j ? 1 : 0)) < 1e-12, 'kolumny ortonormalne');
  }
  assert.ok(Math.abs(O[8] - c) < 1e-12 && O[8] < PROG_PIONU);
});

for (const k of Object.keys(SKOS)) {
  test(`${k}: wieże burtowe stoją prostopadle do skosu, lewa i prawa burta w lustrze`, dane, async () => {
    const d = await daneModelu(k), wieze = wiezeModelu(d), poch = wieze.filter((w) => w.osie);
    assert.equal(poch.length, POCHYLONE[k]);
    for (const w of poch) {
      const O = w.osie, e = d.pj.obiekty[w.o];
      assert.ok(Math.abs(Math.acos(O[8]) - SKOS[k]) < 0.01, `${w.nazwa} kąt ${Math.acos(O[8])}`);
      assert.equal(Math.sign(O[5]), Math.sign(w.p[1] + d.com[1]), 'oś wieży odchylona za burtę');
      assert.equal(w.gora, 1);
      assert.ok(e.wieniec > 0 && !Number.isNaN(e.kursSpoczynkowy), 'promień wieńca i kurs z eksportu');
      assert.ok(Math.abs(Math.abs(w.yaw0) - Math.PI / 2) < 0.15, 'lufy w spoczynku za burtę');
      // para z drugiej burty: ten sam x, y w lustrze, oś w lustrze
      const L = poch.find((v) => v !== w && Math.abs(v.p[0] - w.p[0]) < 0.5 && Math.abs(v.p[1] + w.p[1] - 2 * -d.com[1]) < 1);
      assert.ok(L, `${w.nazwa}: brak pary`);
      for (const [i, z] of [[0, 1], [1, -1], [2, 1], [3, -1], [4, 1], [5, -1], [6, 1], [7, -1], [8, 1]]) {
        assert.ok(Math.abs(L.osie[i] - z * w.osie[i]) < 1e-4, `${w.nazwa}: lustro osi ${i}`);
      }
      assert.equal(L.bron, w.bron);
    }
  });

  test(`${k}: namiar w układzie pochylonego mocowania — cel za burtą osiągalny, za płytą nie, wylot nad kasetą`, dane, async () => {
    const d = await daneModelu(k);
    const sc = new ScenaSzkieletu({ [k]: d }, { gracz: k, kukly: [], szkielet: 'rzadki', masy: 'gra', trybKukiel: 'dzialajace' });
    sc.gracz.ustawPoze(0, 0, 0, 0);
    sc.walka.ustawNastawy(NASTAWY_GRY);
    const ok = sc.gracz, P = new Float64Array(3), M = new Float64Array(9), T = new Float64Array(3);
    for (const w of wiezeModelu(d).filter((v) => v.osie)) {
      const B = bronOkretu(w.bron), zs = sc.walka.lot(B).zasieg * 0.5;
      ramaWiezy(ok, w, P, M);
      // oś obrotu w świecie = Rm · O[:,2]: przy pozie zerowej tyle co oś mocowania z danych
      assert.ok(Math.abs(M[2] - w.osie[2]) < 1e-6 && Math.abs(M[5] - w.osie[5]) < 1e-6 && Math.abs(M[8] - w.osie[8]) < 1e-6);
      const burta = Math.sign(M[5]);
      // cel za burtą na wysokości czopu (12° poniżej płaszczyzny skosu nie schodzi)
      T[0] = P[0]; T[1] = P[1] + burta * zs; T[2] = P[2];
      assert.ok(wiezaSiega(ok, w, B, zs * 2, P, M, T), `${w.nazwa}: cel za burtą`);
      // cel nad drugą burtą, nisko — za płytą mocowania (poniżej dolnego limitu pochylenia lufy)
      T[1] = P[1] - burta * zs; T[2] = P[2] - 0.15 * zs;
      assert.equal(wiezaSiega(ok, w, B, zs * 2, P, M, T), false, `${w.nazwa}: cel za płytą`);
      // wylot lufy w spoczynku: za burtą, nad czopem w osi mocowania
      const o = [0, 0, 0], kier = [0, 0, 0];
      wylotLufy(w, w.yaw0, 0, 0, P, M, o, kier);
      assert.ok((o[1] - P[1]) * burta > 0, `${w.nazwa}: wylot za burtą`);
      const R = RODZINY_WIEZ[w.rodzina], h = (o[0] - P[0]) * M[2] + (o[1] - P[1]) * M[5] + (o[2] - P[2]) * M[8];
      assert.ok(Math.abs(h - (R.t[1] + R.lufy[0][1]) * w.skala) < 1e-6, `${w.nazwa}: wysokość lufy nad płytą`);
    }
    // kurs bojowy AI liczy tę samą lufę (nie rzuca na pochylonych mocowaniach)
    const b = burtyModelu(d);
    assert.ok(Number.isFinite(b.bias) && b.dzialWBurcie > 0);
  });
}

test('Mocowania z osią w pionie: wspólna ścieżka z osiami diag(1, g, g) daje bitwę TN / piratów bit w bit jak dawna', dane, async () => {
  async function skrot(osieDiag) {
    const sc = await scenaAi('atlas', ['bellator', 'iron-skull'], {});
    sc.modele.hasta ??= await daneModelu('hasta');
    if (osieDiag) for (const k of Object.keys(sc.modele)) {
      const d = sc.modele[k];
      d._wieze = Object.freeze(wiezeModelu(d).map((w) => Object.freeze({ ...w, osie: Object.freeze([1, 0, 0, 0, w.gora, 0, 0, 0, w.gora]) })));
    }
    sc.walka.ustawNastawy(NASTAWY_GRY);
    const b = sc.gracz.model.bodies[0].pos;
    const id = sc.dodajOkret('hasta', { x: b.x + 3000, y: b.y + 600, z: b.z + 80, kurs: Math.PI, strona: 'piraci', ai: true });
    sc.ai.rozkaz('wlacz', id, true);
    sc.ai.rozkaz('wszystkie', true);
    const h = createHash('sha256'), f = new Float64Array(1);
    const dodaj = (v) => { f[0] = v; h.update(new Uint8Array(f.buffer)); };
    for (let i = 0; i < 360; i++) {
      sc.krok();
      if (i % 40 === 39) for (const ok of sc.okrety) {
        const p = ok.model.bodies[0].pos; dodaj(p.x); dodaj(p.y); dodaj(p.z);
        const W = ok.walka; if (W) for (let j = 0; j < W.n; j++) { dodaj(W.yaw[j]); dodaj(W.pitch[j]); }
        dodaj(ok.strzalyLicz || 0);
      }
    }
    dodaj(sc.walka.licz.strzaly);
    return { h: h.digest('hex'), strzaly: sc.walka.licz.strzaly };
  }
  const a = await skrot(false), b = await skrot(true);
  assert.ok(a.strzaly > 50, 'bitwa strzela');
  assert.equal(b.h, a.h);
});
