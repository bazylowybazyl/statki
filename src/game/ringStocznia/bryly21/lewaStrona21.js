// POLE BRYŁ LEWEGO POKŁADU RINGU TERRA NOVY (czyste: bez three, DOM i okna; liczy je worker fizyki). Umowa: docs/nowa-gra/KONTRAKT-kolizje-ringu.md.
//
// Keja, hale i znak stacji PORT, pawilony, maszty, parkingi z zakończeniami i wieżą nadzoru, skraj. Co gdzie stoi, mówi `lewa21.js` (to samo czyta obraz), kształty niesie `lewa21.bin`.
// Szyny, wykopy, portale i windy są w polu toru, doki w polu kanału, a statki na parkingach należą do ruchu (`ruchRingu21.js`). Drzewa nie są bryłami.
//
//   const pole = utworzLewaStrone21({ orbita, dane: odczytajCegly(bajty) });      // `pole.zbierz(Q)`, `odstep`, `wPoblizu` jak w miasto21.js
import { lewaOrbity21 } from '../lewa21.js';
import { PYT, pytajCegly } from './cegly21.js';
import { PEWNE_MIASTA, RODZAJ_MIASTA21 as R } from './miasto21.js';

const { abs, floor, sqrt } = Math;
/** Odmiany z własnym modelem mają w pliku nazwę „id~numer”. */
export const nazwaModulu = (id, odmiana, pola) => (pola[id + '~' + odmiana] ? id + '~' + odmiana : id);

/** Wszystko, co układ stawia na pokładzie i co ma pole: (nazwa pola, środek [m], zwrot ±1, bok, skala wzdłuż). */
export function miejscaLewej21(orbita, pola, stawiaj) {
  const L = lewaOrbity21(orbita);
  for (let k = 0; k < orbita.liczba; k++) L.moduly(k, (id, s, odmiana, zwrot, bok, dl) => { const n = nazwaModulu(id, odmiana, pola); if (pola[n]) stawiaj(n, s, zwrot, bok, dl / pola[n].dane.dl); });
}

export function utworzLewaStrone21({ orbita: o, dane }) {
  const { pola } = dane, nazwy = Object.keys(pola), P = nazwy.map((n) => pola[n]), nr = Object.fromEntries(nazwy.map((n, i) => [n, i])), K = o.krok, N = o.liczba, r = o.r, obwod = o.obwod, G = new Float64Array(3), zawin = (k) => k - N * floor(k / N), kosze = Array.from({ length: N }, () => []);
  const s_ = [], model = [], zwrot = [], bok_ = [], skala = []; let b0 = 1e9, b1 = -1e9, z0 = 1e9, z1 = -1e9;
  // moduł leży w koszu każdego przęsła, z którego pytanie do niego sięga
  miejscaLewej21(o, pola, (n, s, zw, bok, sk) => {
    const p = pola[n], i = s_.length, pol = Math.max(abs(p.x0), abs(p.x1)) * sk + PEWNE_MIASTA; s_.push(s); model.push(nr[n]); zwrot.push(zw); bok_.push(bok); skala.push(sk);
    b0 = Math.min(b0, p.y0 + bok); b1 = Math.max(b1, p.y1 + bok); z0 = Math.min(z0, p.z0); z1 = Math.max(z1, p.z1); for (let k = floor((s - pol) / K); k <= floor((s + pol) / K); k++) kosze[zawin(k)].push(i);
  });
  if (!s_.length) return null;
  const S = Float64Array.from(s_), M = Uint8Array.from(model), W = Int8Array.from(zwrot), B = Float64Array.from(bok_), X = Float64Array.from(skala), od = new Int32Array(N + 1); kosze.forEach((w, k) => { od[k + 1] = od[k] + w.length; }); const spis = Int32Array.from(kosze.flat());
  const pas = Object.freeze({ bokOd: b0, bokDo: b1, zOd: z0, zDo: z1 }), D = PEWNE_MIASTA;
  const pole = {
    pas, ile: S.length,
    zbierz(Q) {
      const bok = Q[1], z = Q[2], dal = Q[3] > 0 ? Q[3] : 0; if (bok < b0 - dal || bok > b1 + dal || z < z0 - dal || z > z1 + dal) return;
      const luk = Q[0] - obwod * floor(Q[0] / obwod); let k = floor(luk / K); if (k >= N) k = N - 1;
      for (let m = od[k], e = od[k + 1]; m < e; m++) {
        const i = spis[m], w = W[i], p = P[M[i]]; let ds = luk - S[i]; ds -= obwod * Math.round(ds / obwod); const kat = ds / r, sk = X[i], x = (r + bok) * (kat - kat * kat * kat / 6) * w / sk, y = bok - B[i], naj = Q[3];
        const ox = x < p.x0 ? p.x0 - x : x > p.x1 ? x - p.x1 : 0, oy = y < p.y0 ? p.y0 - y : y > p.y1 ? y - p.y1 : 0, oz = z < p.z0 ? p.z0 - z : z > p.z1 ? z - p.z1 : 0, o2 = ox * ox + oy * oy + oz * oz; if (o2 > 0 && (naj <= 0 || o2 >= naj * naj)) continue;      // za daleko: pudło modułu nie sięga bliżej
        PYT[0] = x; PYT[1] = y; PYT[2] = z; pytajCegly(p, G); const g = PYT[3]; if (g >= Q[3]) continue; const gx = G[0] * w, l = sqrt(gx * gx + G[1] * G[1] + G[2] * G[2]), n = l > 1e-9 ? 1 / l : 0; Q[3] = g; Q[4] = gx * n; Q[5] = G[1] * n; Q[6] = G[2] * n; Q[7] = R.lewa;
      }
    },
    wPoblizu: (luk, bok, z) => bok > b0 - D && bok < b1 + D && z > z0 - D && z < z1 + D
  };
  const Q0 = new Float64Array(8);
  pole.odstep = (luk, bok, z, out) => { Q0[0] = luk; Q0[1] = bok; Q0[2] = z; Q0[3] = D; Q0[4] = Q0[5] = Q0[6] = Q0[7] = 0; pole.zbierz(Q0); if (out) { out.n[0] = Q0[4]; out.n[1] = Q0[5]; out.n[2] = Q0[6]; out.rodzaj = Q0[7]; } return Q0[3]; };
  /** Narzędzia: co stoi najbliżej punktu [{ nazwa, d, s }]. */
  pole.kto = (luk, bok, z, ile = 4) => { const w = []; for (let i = 0; i < S.length; i++) { const ds = luk - S[i]; if (abs(ds - o.obwod * Math.round(ds / o.obwod)) > 2000) continue; PYT[0] = ds * W[i] / X[i]; PYT[1] = bok - B[i]; PYT[2] = z; pytajCegly(P[M[i]], G); if (PYT[3] < D) w.push({ nazwa: nazwy[M[i]], d: PYT[3], s: S[i] }); } return w.sort((a, b) => a.d - b.d).slice(0, ile); };
  return pole;
}
