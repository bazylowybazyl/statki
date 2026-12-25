// POLE BRYŁ DWORCÓW RINGU TERRA NOVY (czyste: bez three, DOM i okna; liczy je worker fizyki). Umowa: docs/nowa-gra/KONTRAKT-kolizje-ringu.md.
//
// Moduły i ich miejsca daje `src/game/dworzec21/bryly21.js` (te same, które rysuje gra), kształty `dworce21.bin`. Ławki, wózki i ludzie na peronach nie
// są bryłami, pociągi i statki przy molu należą do ruchu. Dno kanału pod dworcem rysuje ring, więc jest w polu kanału.
//
//   const pole = utworzDworce21({ orbita, dane: odczytajCegly(bajty) });      // null bez dworców; `pole.zbierz(Q)`, `odstep`, `wPoblizu` jak w miasto21.js
import { bryly21, wezel21 } from '../../dworzec21/bryly21.js';
import { dworce21 } from '../../dworzec21/miejsca21.js';
import { PYT, odPudla, pytajCegly } from './cegly21.js';
import { PEWNE_MIASTA, RODZAJ_MIASTA21 as R } from './miasto21.js';

const { sqrt, floor } = Math, KOSZ = 946;

export function utworzDworce21({ orbita: o, dane, dworce = dworce21(o) }) {
  if (!dworce?.length) return null; const { pola } = dane, r = o.r, G = new Float64Array(3), D = [], lista = [];
  for (const d of dworce) {
    const miejski = d.rodzaj === 'miejski', M = [...bryly21(d).map((b) => ({ ...b, bok: miejski ? d.bok : 0, z: miejski ? d.z : 0 })), ...wezel21(d, o).map((b) => ({ ...b, bok: 0 }))].filter((b) => pola[b.czesc]); if (!M.length) continue;
    // kosze co pół przęsła: moduł leży w każdym, z którego pytanie do niego sięga
    let a = 1e18, b = -1e18; const zas = M.map((m) => { const P = pola[m.czesc], x0 = m.brzeg > 0 ? P.x0 : -P.x1, x1 = m.brzeg > 0 ? P.x1 : -P.x0, q = [m.s + x0 - PEWNE_MIASTA - 20, m.s + x1 + PEWNE_MIASTA + 20]; a = Math.min(a, q[0]); b = Math.max(b, q[1]); return q; });
    const n = Math.ceil((b - a) / KOSZ), od = new Int32Array(n + 1), kosze = Array.from({ length: n }, () => []); M.forEach((m, i) => { for (let k = Math.max(0, floor((zas[i][0] - a) / KOSZ)); k <= Math.min(n - 1, floor((zas[i][1] - a) / KOSZ)); k++) kosze[k].push(lista.length + i); }); kosze.forEach((w, k) => { od[k + 1] = od[k] + w.length; });
    let b0 = 1e9, b1 = -1e9, z0 = 1e9, z1 = -1e9; for (const m of M) { const P = pola[m.czesc]; b0 = Math.min(b0, m.bok + (m.brzeg > 0 ? P.y0 : -P.y1)); b1 = Math.max(b1, m.bok + (m.brzeg > 0 ? P.y1 : -P.y0)); z0 = Math.min(z0, m.z + P.z0); z1 = Math.max(z1, m.z + P.z1); }
    D.push({ id: d.id, od: a, dl: b - a, n, kosz: od, spis: Int32Array.from(kosze.flat()), b0: b0 - PEWNE_MIASTA, b1: b1 + PEWNE_MIASTA, z0: z0 - PEWNE_MIASTA, z1: z1 + PEWNE_MIASTA }); lista.push(...M);
  }
  const pole = lista.map((m) => pola[m.czesc]), S = Float64Array.from(lista, (m) => m.s), B = Float64Array.from(lista, (m) => m.bok), Z = Float64Array.from(lista, (m) => m.z), W = Float64Array.from(lista, (m) => m.brzeg);
  const wStrefie = (d, luk, bok, z) => { if (bok < d.b0 || bok > d.b1 || z < d.z0 || z > d.z1) return -1; const x = luk - d.od, s = x - o.obwod * floor(x / o.obwod); return s < d.dl ? s : -1; };

  const dworzec = {
    pas: Object.freeze({ bokOd: Math.min(...D.map((d) => d.b0)) + PEWNE_MIASTA, bokDo: Math.max(...D.map((d) => d.b1)) - PEWNE_MIASTA, zOd: Math.min(...D.map((d) => d.z0)) + PEWNE_MIASTA, zDo: Math.max(...D.map((d) => d.z1)) - PEWNE_MIASTA }), lista,
    zbierz(Q) {
      const bok = Q[1], z = Q[2]; for (let q = 0; q < D.length; q++) {
        const d = D[q], x0 = wStrefie(d, Q[0], bok, z); if (x0 < 0) continue; const luk = d.od + x0, k = Math.min(d.n - 1, floor(x0 / KOSZ));
        for (let m = d.kosz[k], e = d.kosz[k + 1]; m < e; m++) {
          // moduł stoi na stycznej w swoim środku; na brzegu miasta obrócony o 180°
          const i = d.spis[m], w = W[i], kat = (luk - S[i]) / r, x = (r + bok) * (kat - kat * kat * kat / 6) * w, y = (bok - B[i] - (r + bok) * kat * kat / 2) * w, h = z - Z[i], P = pole[i]; if (odPudla(P, x, y, h) >= Q[3]) continue;
          PYT[0] = x; PYT[1] = y; PYT[2] = h; pytajCegly(P, G); const g = PYT[3]; if (g >= Q[3]) continue; const l = sqrt(G[0] * G[0] + G[1] * G[1] + G[2] * G[2]), n = l > 1e-9 ? 1 / l : 0; Q[3] = g; Q[4] = G[0] * w * n; Q[5] = G[1] * w * n; Q[6] = G[2] * n; Q[7] = R.dworzec;
        }
      }
    },
    wPoblizu(luk, bok, z) { for (let q = 0; q < D.length; q++) if (wStrefie(D[q], luk, bok, z) >= 0) return true; return false; }
  };
  const Q0 = new Float64Array(8);
  dworzec.odstep = (luk, bok, z, out) => { Q0[0] = luk; Q0[1] = bok; Q0[2] = z; Q0[3] = PEWNE_MIASTA; Q0[4] = Q0[5] = Q0[6] = Q0[7] = 0; dworzec.zbierz(Q0); if (out) { out.n[0] = Q0[4]; out.n[1] = Q0[5]; out.n[2] = Q0[6]; out.rodzaj = Q0[7]; } return Q0[3]; };
  return dworzec;
}
