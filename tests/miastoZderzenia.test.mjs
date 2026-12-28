// Miasto wojskowe jest twarde tam, gdzie je widać: pole ścian liczy się z tych samych obrysów co obraz. Aleja, bramy i baseny zostają wolne dla wielkich okrętów.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './helpers/ladRingu.mjs';
import { saDaneOkretow } from './helpers/aiScena.mjs';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';
import { kroki, naRingu, ring, scenaPrzyRingu, stan } from './helpers/ringGry.mjs';
import { NABRZEZE, S_WOJSKA, sciana } from '../src/game/ringSzeroki/doki.js';
import { wiezaMiasta } from '../src/game/ringSzeroki/miastoBryly.js';
import { POW, siatkaStala, szczytKwartalu } from '../src/game/ringSzeroki/miastoStale.js';
import { utworzMiastoWojskowe } from '../src/game/ringSzeroki/miastoZderzenia.js';
import { OSIE, TOR_Z } from '../src/game/ringSzeroki/miastoWojsko.js';

const o = { r: 6721000, kat: 1.0044487790733476, obwod: 2 * Math.PI * 6721000 }; o.ladRingu = { r: o.r, kat: o.kat, seed: 20261213 };
const P = utworzMiastoWojskowe({ orbita: o }), M = P.stan.M, Q = new Float64Array(8);
/** Odstęp w osiach miasta: x wzdłuż obwodu, y w poprzek, h nad zerem lądu. */
const odstep = (x, y, h, naj = 400) => { Q[0] = S_WOJSKA + x; Q[1] = -6000 - h; Q[2] = y; Q[3] = naj; Q[4] = Q[5] = Q[6] = Q[7] = 0; P.zbierz(Q); return Q[3]; };

test('ściany, które widać, są w polu: tarasy, dachy, nabrzeża i trzony wież', () => {
  const S = siatkaStala(M); let n = 0, zle = 0, naj = 0; for (let v = 0; v < S.n; v += 7) { const m = S.d[2 * v] >>> 16 & 31; if (m !== POW.taras && m !== POW.dach && m !== POW.mur) continue; const [x, y, h] = [S.p[3 * v], S.p[3 * v + 1], S.p[3 * v + 2]]; if (h < 100 && m === POW.taras) continue; const d = odstep(x, y, h); n++; if (d > 12) { zle++; naj = Math.max(naj, d); } }
  assert.ok(n > 20000 && zle < n * .002, `${zle} z ${n} punktów obrazu poza polem, najdalej ${naj.toFixed(0)} m`); let nw = 0;
  M.wieze.forEach((w, i) => { const h0 = w.kwartal < 0 ? w.g : w.g + szczytKwartalu(M.kwartaly[w.kwartal].stopnie) - 3, c = Math.cos(w.kat), s = Math.sin(w.kat); for (const { H, O } of wiezaMiasta(w.rodzaj, w.h, w.r, 0, i + 1).bryly) H.forEach((h, j) => { if (j % 3) return; const p = O[j][j % O[j].length], d = odstep(w.x + p[0] * c - p[1] * s, w.z + p[0] * s + p[1] * c, h0 + h - .5); nw++; assert.ok(d < 22, `${w.rodzaj} ${i} na ${h | 0} m: ${d.toFixed(0)}`); }); }); assert.ok(nw > 300);
});

test('w środku brył pole jest ujemne, a normalna prowadzi na zewnątrz', () => {
  for (const k of M.kwartaly.filter((q) => q.tarasy > 1).slice(0, 200)) { const h = k.baza + 40, d = odstep(k.c[0], k.c[1], h); assert.ok(d < -20, `kwartał ${k.id}: ${d}`); }
  for (const w of M.wieze.filter((q) => !['brama', 'petla', 'korona'].includes(q.rodzaj))) assert.ok(odstep(w.x, w.z, w.g + szczytKwartalu(M.kwartaly[w.kwartal].stopnie) + 200) < 0, `${w.rodzaj}: ${odstep(w.x, w.z, w.g + szczytKwartalu(M.kwartaly[w.kwartal].stopnie) + 200)}`);
  const k = M.kwartaly.find((q) => q.tarasy > 4), a = k.p[0], dx = a[0] - k.c[0], dy = a[1] - k.c[1], l = Math.hypot(dx, dy); odstep(a[0] + dx / l * 60, a[1] + dy / l * 60, k.baza + 40); assert.ok(Math.abs(Math.hypot(Q[4], Q[5], Q[6]) - 1) < 1e-6 && Q[4] * dx + Q[6] * dy > 0);
});

test('aleja jest wolna na całej długości, także pod obiema bramami, a w baseny da się wpłynąć', () => {
  for (let y = -146000; y < -5200; y += 220) for (const h of [650, 1100]) for (const bok of [-420, 0, 420]) { const x = OSIE.aleja(y) + bok; if (y < -135000 || y > -14000) continue; assert.ok(odstep(x, y, h) > (Math.abs(y - TOR_Z) < 600 ? 260 : 330), `aleja y ${y} bok ${bok} h ${h}: ${odstep(x, y, h).toFixed(0)}`); }
  for (const g of [-1, 1]) { assert.ok(odstep(0, TOR_Z + g * 3150, 900) > 300, 'światło bramy'); assert.ok(odstep(1830, TOR_Z + g * 3150, 700) < 0, 'noga bramy'); assert.ok(odstep(0, TOR_Z + g * 3150, 2100) < 0, 'przęsło bramy'); }
  for (const p of M.pirsy) { const S = sciana(p.x, p.gora) - 150000, zn = p.ku, h = (p.gora ? NABRZEZE.gora : NABRZEZE.dol) - 60; assert.ok(odstep(p.x, S + zn * 1500, h) < 0, 'pirs jest twardy'); assert.ok(odstep(p.x, S - zn * 60, h) < 0, 'nabrzeże jest twarde'); }
  assert.ok(odstep(-30000, -200000, 500) === 400 && odstep(0, TOR_Z, 9000) === 400);
});

test('kopuła dworca, pylony przy alei i grodź pod dokami są twarde, a nad placem i między pylonami jest wolno', () => {
  const h = M.hPlacu; assert.ok(odstep(0, TOR_Z, h + 80) < -50 && odstep(0, TOR_Z, h + 600) > 380 && odstep(700, TOR_Z, h + 120) > 380, 'kopuła'); assert.ok(odstep(0, -146700, -1500) < 0 && odstep(40000, -146700, -3000) < 0 && odstep(0, -147600, -1500) === 400, 'grodź');
  const st = P.stan, pyl = st.pudla.filter((q) => q.z1 - q.z0 === 350); assert.ok(pyl.length > 300, `${pyl.length} pylonów`); for (const q of pyl.slice(0, 40)) assert.ok(odstep(q.x, q.y, q.z0 + 100) < 0);
  assert.ok(P.wPoblizu(S_WOJSKA, -6000 + 2000, -146700) && !P.wPoblizu(S_WOJSKA + 90000, -4000, -146700));
});

test('pytanie o ścianę nie tworzy obiektów', async () => {
  const krok = (i) => { odstep((i * 7919) % 100000 - 50000, -((i * 104729) % 140000) - 5000, (i * 31) % 1500); }, b = await untilSteady(() => allocatedBytes(krok, 4000) / 4000, (x) => x < 4, { warm: () => { for (let i = 0; i < 8000; i++) krok(i); }, rounds: 25 }); assert.ok(b < 8, `${b} B na pytanie`);
});

test('Atlas nie przelatuje przez wieżę, a aleją przydokową leci bez przeszkód', saDaneOkretow ? {} : { skip: 'brak danych okrętów' }, async () => {
  const w = ring('Ziemia'); if (!w.o.ladRingu) w.o.ladRingu = { r: w.o.r, kat: w.o.kat, seed: 20261213 }; const sc = await scenaPrzyRingu('atlas', w), miasto = sc.ring.pole.zabudowa.kawalki.find((q) => q.pas.zOd < -140000); assert.ok(miasto?.stan, 'miasto jest w polu sceny');
  const wz = M.wieze.find((q) => q.rodzaj === 'soczewka'), h = wz.g + szczytKwartalu(M.kwartaly[wz.kwartal].stopnie) + 900, lec = (x, y, wys, v, s) => { const p = naRingu(w, S_WOJSKA + x, -6000 - wys, y), a = p.kurs; sc.reset(); sc.gracz.ustawPoze(p.x, p.y, y, a, Math.cos(a) * v, Math.sin(a) * v, 0); kroki(sc, s * 60); const b = sc.gracz.model.bodies[0].pos; const l = (w.o.kat - Math.atan2(b.y - w.S.y, b.x - w.S.x)) * w.o.r - S_WOJSKA, O = 2 * Math.PI * w.o.r; return l - Math.round(l / O) * O; };
  const przed = wz.x - 2600, po = lec(przed, wz.z, h, 420, 9); assert.ok(po < wz.x + 100, `Atlas przeszedł przez wieżę: ${przed | 0} → ${po | 0}, wieża ${wz.x | 0}`); assert.ok(stan(sc.gracz).belki > 0 || stan(sc.gracz).plyty > 0, 'uderzenie zostawia ślad');
  const y = OSIE.dokiD(20000), dal = lec(14000, y, 1000, 420, 12); assert.ok(dal > 17500 && stan(sc.gracz).belki === 0 && stan(sc.gracz).plyty === 0, `aleja przydokowa: ${dal | 0}`);
});
