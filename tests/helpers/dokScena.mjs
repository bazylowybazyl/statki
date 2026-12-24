// Pomocnik testów doku: okręt gracza przy porcie R01 w prawdziwej scenie fizyki i lustro strony karmione migawką, tak jak w grze.
import { daneModelu } from './aiScena.mjs';
import { ScenaSzkieletu } from '../../src/okrety-szkielet/scena.js';
import { utworzNapedSceny } from '../../src/okrety-szkielet/naped/wpiecie.js';
import { zastosujKrok, zastosujPaczke, zbierzKrok, zbierzPaczke } from '../../src/okrety-szkielet/migawka.js';
import { rozkazDoku } from '../../src/okrety-szkielet/dok/dok.js';
import { DOK_R01, daneDoku, doDoku, zDoku } from '../../src/okrety-szkielet/dok/stanowiska.js';

const OPCJE = { szkielet: 'rzadki', masy: 'gra', zgniot: 'wgryzanie', trybKukiel: 'dzialajace', zderzenia: 'kruche', kukly: [] };
/** Port daleko od początku sceny i obrócony, jak w grze; fizyka liczy od punktu obok niego. */
export const PORT = { id: 'R01', x: 6721300, y: -412800, kurs: 1.137 }, U = { X: 6700000, Y: -400000 };

export async function wPorcie(okret = 'custos', { d = 14300, b = DOK_R01.os * 0 + 90, z = 0, psi = 0, v = 0, lustro = false, wn = true } = {}) {
  const modele = { [okret]: await daneModelu(okret) }, sc = new ScenaSzkieletu(modele, { ...OPCJE, gracz: okret });
  sc.wnetrznosci.ustaw(wn); sc.ustawTarcze(true); sc.naped = utworzNapedSceny(sc);
  const M = daneDoku(PORT, U), m = M[0];
  rozkazDoku(sc, 'miejsca', M);
  const S = { sc, M, m, get t() { return sc.dok; }, get g() { return sc.gracz; }, get b() { return sc.gracz.model.bodies[0]; }, lustro: null, stany: [], znane: { wolne: new Map(), stan: new Map() },
    rozkaz: (n, x) => rozkazDoku(sc, n, x),
    krok(n = 1) {
      while (n-- > 0) {
        sc.krok();
        if (!S.lustro) continue;
        const k = structuredClone(zbierzKrok(sc, 1 / 60)), { paczka } = zbierzPaczke(sc, S.znane, false);
        zastosujKrok(S.lustro, k); zastosujPaczke(S.lustro, paczka); S.naKrok?.(k);
      }
    },
    do(war, maks = 120) { let n = 0; while (!war() && n++ < maks * 60) S.krok(); if (!war()) throw new Error(`po ${maks} s dalej: faza ${sc.dok.faza}, uchwyt ${sc.dok.uchwyt}`); return n / 60; },
    /** Początek modelu w osiach doku. */
    miejsce() { const r = sc.gracz.model.ramaM, R = r.R, c = sc.gracz.d.com, p = [0, 3, 6].map((q, i) => r.o[i] - R[q] * c[0] - R[q + 1] * c[1] - R[q + 2] * c[2]), w = doDoku(m, p[0], p[1], {}); return { ...w, z: p[2] }; },
    ustaw(dd, bb, zz, kurs, vv = 0) { const w = zDoku(m, dd, bb, {}), k = m.kat + Math.PI + kurs; sc.gracz.ustawPoze(w.x, w.y, zz, k, Math.cos(k) * vv, Math.sin(k) * vv, 0); },
    async wDoku() { S.ustaw(DOK_R01.postoj + 40, 5, 0, 0); S.krok(2); const w = S.rozkaz('dok'); if (!w.ok) throw new Error(w.powod); S.do(() => sc.dok.faza === 'stoi', 60); return S; }
  };
  S.ustaw(d, b, z, psi, v);
  if (lustro) { S.lustro = new ScenaSzkieletu(modele, { ...OPCJE, gracz: okret, lustro: true }); const { paczka } = zbierzPaczke(sc, S.znane, true); zastosujKrok(S.lustro, structuredClone(zbierzKrok(sc, 0))); zastosujPaczke(S.lustro, paczka); }
  S.krok(2);
  return S;
}
/** Dziura w burcie i ostrzał: brakujące i pogięte płyty, zerwane belki, zniszczone węzły. */
export function poraniony(S, { x = .2, r = .055, strzaly = 24 } = {}) {
  const { sc, g } = S, L = g.d.obrys.x1 - g.d.obrys.x0;
  sc.wnetrznosci._impuls(g, sc.wnetrznosci.stan(g), x * L, .05 * L, 0, r * L, 30000, .9 * r * L, 45, 160, 60);
  for (let i = 0; i < strzaly; i++) sc.strzelM('lekka', -.35 * L + (i % 8) * .08 * L, -400, g.d.obrys.z1 * .3, 0, 1, 0, g);
  S.krok(120);
  return S;
}
