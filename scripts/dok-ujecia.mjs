// Ujęcia doku okrętu bez gry i bez karty: przebieg rdzenia (dokowanie, naprawa, wymiana broni) → macierze sprzętu i kadłub w osiach portu R01 → plik dla
// `scripts/blender/dok21/ujecie.py`. Do oceny układu maszyn, gdy na testową grę trzeba czekać.
//   node scripts/dok-ujecia.mjs [okręt] [katalog]
import { mkdirSync, writeFileSync } from 'node:fs';
import { wPorcie } from '../tests/helpers/dokScena.mjs';
import { DOK_R01 } from '../src/okrety-szkielet/dok/stanowiska.js';
import { wiezeModelu } from '../src/okrety-szkielet/walka/gniazda.js';
import { POZA_FLOAT } from '../src/okrety-szkielet/plyty/plyty.js';
import { KOSCI, ZESPOLY } from '../src/3d/dok/zespoly.js';
import { RuchDoku } from '../src/3d/dok/ruchDoku.js';

const okret = process.argv[2] || 'atlas', kat = process.argv[3] || '.tmp/dok21/ujecia'; mkdirSync(kat, { recursive: true });
const S = await wPorcie(okret, { lustro: true, d: DOK_R01.postoj + 40, b: 5 }), { t, g } = S, R = new RuchDoku(new Float32Array(KOSCI * 12)), okr = S.lustro.gracz;
S.naKrok = (k) => R.klatka(1 / 60, k.dok, 0, okr, 0, (o, p) => { const w = wRamie(o); R._wPorcie(w[0], w[1], w[2], p); }, (o) => okr.stan.M.rozmiar[o], k.dok?.praca?.zd);
function wRamie(o) { const st = okr.stan, L = st.lot, b = o * 20, K = st.kotwica, dt = S.sc.czas - st.tBazy - L[b + 3], q = okr.model.ramaM, w = [0, 1, 2].map((i) => L[b + i] + K[i] + L[b + 4 + i] * dt - q.o[i]); return [0, 1, 2].map((i) => q.R[i] * w[0] + q.R[3 + i] * w[1] + q.R[6 + i] * w[2]); }
function zapisz(nazwa) {
  const Z = {}; for (const [n, z] of Object.entries(ZESPOLY)) Z[n] = { czesci: z.czesci, ile: R.n[n], M: Array.from(R.a.subarray(R.od[n] * 12, (R.od[n] + R.n[n] * z.czesci.length) * 12), (v) => +v.toFixed(3)) };
  // kadłub: trójkąty płyt, które są na miejscu albo w locie
  const T = okr.d.glb.trafienia, st = okr.stan, V = [], strona = t.strona, c = okr.d.com, p = [0, 0, 0];
  for (let o = 0; o < st.n; o++) {
    const s = st.stan[o]; if (s > 1) continue; const A = st.poza, a = o * POZA_FLOAT, M = st.M, w = s === 1 ? wRamie(o) : null;
    for (let i = T.triStart[o]; i < T.triStart[o + 1]; i++) { const v = T.tri[i] * 3, x = T.pos[v], y = T.pos[v + 1], z = T.pos[v + 2]; const q = w ? [w[0] + x - M.srodek[o * 3], w[1] + y - M.srodek[o * 3 + 1], w[2] + z - M.srodek[o * 3 + 2]] : [A[a] * x + A[a + 1] * y + A[a + 2] * z + A[a + 3], A[a + 4] * x + A[a + 5] * y + A[a + 6] * z + A[a + 7], A[a + 8] * x + A[a + 9] * y + A[a + 10] * z + A[a + 11]]; p[0] = DOK_R01.os + strona * (q[1] + c[1]); p[1] = DOK_R01.postoj - strona * (q[0] + c[0]); p[2] = q[2] + c[2]; V.push(+p[0].toFixed(2), +p[1].toFixed(2), +p[2].toFixed(2)); }
  }
  writeFileSync(`${kat}/${okret}-${nazwa}.json`, JSON.stringify({ zespoly: Z, kadlub: V, wieze: R.wieze.map((w) => ({ rodzina: w.rodzina, skala: w.skala, p: w.p, R: w.R, yaw: w.yaw })), luki: R.luki.map((l) => ({ p: Array.from(l.p), moc: l.moc })), suwnica: R.suwnica, weze: R.weze.map((w) => ({ a: w.a, b: w.b, c: w.c, d: w.d, r: w.r })) }));
  console.log(nazwa, 'trójkątów kadłuba', V.length / 9, 'łuków', R.luki.length, 'dronów', R.drony.filter((d) => d.stan).length, 'wież poza gniazdami', R.wieze.length);
}
S.krok(60); S.rozkaz('uszkodz'); S.krok(200); S.ustaw(DOK_R01.postoj + 40, 5, 0, 0); S.krok(2); S.rozkaz('dok'); S.do(() => t.faza === 'stoi', 60); S.krok(150); zapisz('uchwyty');
S.rozkaz('paliwo', { ile: .4 }); S.rozkaz('tankuj'); S.rozkaz('napraw', 'wszystko'); S.do(() => t.naprawa.postep > .42, 120); S.do(() => R.luki.length > 2 || t.naprawa.postep > .6, 60); zapisz('naprawa');
S.do(() => !t.naprawa, 200);
const F = wiezeModelu(g.d), L = F.map((_, i) => i).filter((i) => F[i].bron === 'special_yamato_cannon');
if (L.length) { S.rozkaz('bron', { gniazda: L, bron: 'special_valkyrie_railgun' }); S.do(() => t.bron.wToku.some((q) => q.etap === 2 && q.t > 3.1), 60); zapisz('suwnica'); }
