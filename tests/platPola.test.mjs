// Rozbryzg pocisku ciężkiego na tarczy idzie po PRAWDZIWYM kształcie pola (`platPola`), nie po kuli „odległość od środka”:
// pole Atlasa jest długie i płaskie, a kula wprowadzała strugi do 110 j. pod pole, czyli w kadłub.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { daneModelu } from '../src/okrety-szkielet/scena.js';
import { MODELE_SZKIELETU, plikiModelu } from '../src/okrety-szkielet/modele.js';
import { parsujGlb } from '../src/okrety-szkielet/obraz/glb.js';
import { ksztaltTarczy, polePunktu, punktPowierzchni, normalnaPola, platPola, PLAT_POLA, AZYMUTY_PLATA } from '../src/okrety-szkielet/tarcze/ksztalt.js';
import { OGIEN, profilDziala } from '../src/3d/weapons/dziala3D.js';
import { DzialaCiezkie } from '../src/3d/weapons/dzialaCiezkie.js';

const plik = (u) => readFileSync(new URL('..' + u, import.meta.url));
const bufor = (u) => { const b = plik(u); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
function pole(klucz) {
  const p = plikiModelu(klucz);
  return ksztaltTarczy(daneModelu(JSON.parse(plik(p.szkielet)), JSON.parse(plik(p.plyty)), parsujGlb(bufor(p.glb)),
    { uklad: MODELE_SZKIELETU[klucz].uklad, klucz, nazwa: klucz }));
}
const K = pole('atlas');
const STYKI = [[0.05, -1, 0.15], [0.4, 1, 0.3], [0.1, -0.2, 1], [-0.5, 0.2, 1], [1, -0.15, 0.1], [-1, 0.2, 0.1]];
function styk(d) {
  const P = [0, 0, 0], N = [0, 0, 0];
  punktPowierzchni(K, d[0] * K.e[0], d[1] * K.e[1], d[2] * K.e[2], P); normalnaPola(K, P[0], P[1], P[2], N);
  return { P, N, r: Math.hypot(P[0] - K.c[0], P[1] - K.c[1], P[2] - K.c[2]) };
}
const zasieg = (r) => Math.max(135, Math.min(420, 1.17 * r));
/** Odległość ze znakiem od powierzchni pola (najbliższy środek binu, < 0 pod polem). */
function nadPolem(x, y, z) {
  const S = K.srodki; let b = Infinity;
  for (let i = 0; i < S.length; i += 3) b = Math.min(b, (S[i] - x) ** 2 + (S[i + 1] - y) ** 2 + (S[i + 2] - z) ** 2);
  return Math.sqrt(b) * (polePunktu(K, x, y, z) > 0 ? 1 : -1);
}

test('Płat pola: osie styczne, a powierzchnia w obu punktach dopasowania leży na polu', () => {
  for (const d of STYKI) {
    const { P, N, r } = styk(d), o = platPola(K, ...P, ...N, zasieg(r), new Float32Array(PLAT_POLA));
    const u = o.subarray(0, 3), w = o.subarray(3, 6), il = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    for (const v of [il(u, N), il(w, N), il(u, w), il(u, u) - 1, il(w, w) - 1]) assert.ok(Math.abs(v) < 1e-5, `osie ${v}`);
    for (let i = 0; i < AZYMUTY_PLATA; i++) for (const cz of [0.5, 1]) {
      const [G, a, b] = o.subarray(6 + 3 * i, 9 + 3 * i), g = G * cz, h = a * g * g + b * g ** 4, k = i * 2 * Math.PI / AZYMUTY_PLATA;
      const p = [0, 1, 2].map((q) => P[q] + (u[q] * Math.cos(k) + w[q] * Math.sin(k)) * g - N[q] * h);
      const na = polePunktu(K, ...p.map((v, q) => v + N[q] * 2)), pod = polePunktu(K, ...p.map((v, q) => v - N[q] * 2));
      assert.ok(na > 0 && pod < 0, `styk ${d}, kierunek ${i}, ${cz}: ${na} / ${pod}`);
    }
  }
});

test('Plazma i strugi dział ciężkich nie schodzą pod pole Atlasa, a kłęby nie odlatują w próżnię', () => {
  const b = [], C = new DzialaCiezkie({ ox: 0, oy: 0, swiatla: { point() {} }, _bryla: (...a) => b.push(a) }, {});
  const profile = [profilDziala('yamato'), profilDziala('valkyrie', 'mars_valkyrie'), profilDziala('valkyrie', 'mars_deimos')];
  for (const profil of profile) for (const d of STYKI) {
    const { P, N, r } = styk(d), plat = platPola(K, ...P, ...N, zasieg(r), new Float32Array(PLAT_POLA));
    let n = 0, pod = 0, min = 0, max = 0;
    for (let proba = 0; proba < 4; proba++) {
      C.reset();
      C.trafienie(C.wyglad(profil), 'Capital', 1, ...P, ...N, 0, 0, 0, true, true, 0, r, plat);
      const e = C.zdarzenia.find((q) => q.W);
      for (const t of [0.06, 0.15, 0.25, 0.4]) {
        b.length = 0; C._pole(e, t, ...P);
        for (const a of b) { const h = nadPolem(a[0], a[1], a[2]); n++; if (h < -30) pod++; min = Math.min(min, h); if (a[8] === OGIEN) max = Math.max(max, h); }   // strugi odbijają się na zewnątrz celowo
      }
    }
    assert.ok(pod / n < 0.03 && min > -K.odstep * 1.2, `styk ${d}: ${pod} z ${n} pod polem, najgłębiej ${min.toFixed(0)} j.`);
    assert.ok(max < 130, `styk ${d}: kłąb ${max.toFixed(0)} j. nad polem`);
  }
});
