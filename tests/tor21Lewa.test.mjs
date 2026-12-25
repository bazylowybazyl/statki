// Części toru lewej strony ringu (`assets/terra-nova/tor21/tor21.json`, pole `lewa`): zgodność z układem `lewa21.js` na obu planetach, skrajnia drogi gracza,
// budżety, kody powierzchni bez okien mieszkań, brak dziur i ścian widzianych od tyłu, światło na całej długości, poziomy szczegółów. Bez karty.
// Pliki robią scripts/blender/tor21/koncepcje/lewa/eksport_lewa.py i scripts/tor21-lewa-gry.mjs. Umowa: docs/nowa-gra/KONTRAKT-lewa-strona-i-kolej.md, punkty 5, 7.3 i 12.1.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { KRATA, ZESTAW, drzewo, kodSzkla, rozpisz } from '../scripts/tor21-gry.mjs';
import { pomiar, wczytajCzesc } from '../scripts/tor21-podglad.mjs';
import { orbitaRingu, podpory, punktCzesci, rozstaw } from '../scripts/tor21-lewa-podglad.mjs';
import { DNO_KANALU_21 } from '../src/game/ringStocznia/krawedziePrzerwy21.js';
import { KLAPA_KOLEJKI } from '../src/game/tor21/trasa21.js';
import { MODULY_LEWA, POKLAD_LEWY, PROFILE_ZJAZDU, UKLAD_LEWA, bokZjazdu, nachylenieZjazdu, utworzLewa21, zZjazdu } from '../src/game/ringStocznia/lewa21.js';

const Z = JSON.parse(fs.readFileSync(path.join(ZESTAW, 'tor21.json'), 'utf8')), W = Z.lewa, C = W.czesci, ids = Object.keys(C), siatki = (id) => wczytajCzesc(ZESTAW, id), Z_TORU = -3600;
const RINGI = await Promise.all([['Ziemia', 'ziemia'], ['Planeta 21', 'planeta']].map(async ([nazwa, r]) => { const o = await orbitaRingu(r); return { nazwa, K: o.krok, L: utworzLewa21(o) }; }));
/** Części techniczne lewej strony: bez Bramy (ma swoje okna od strony miasta) i bez zejścia z domami na tarasach. */
const techniczna = (id) => C[id].modul === 'lewa' || id.startsWith('tunel-tn');
const wpisy = (c) => [...c.poziomy, ...(c.szklo ?? []), ...(c.ekrany ?? []), ...(c.fala ? [c.fala] : []), ...(c.para ? [c.para] : [])];
const KODY = [0, .06, .11, .17, .23, .35, .41, .47, .471, .472, .473, .474, .61, .81, .85, .88, .89, .925, 1];

test('Lewa strona toru: osobne pole w tor21.json, dzisiejszy tor nie zna tych części, a miary zgięcia są te same co w układzie', () => {
  for (const id of ids) { assert.ok(!Z.czesci[id], `${id} jest też w dzisiejszym zestawie`); for (const p of wpisy(C[id])) assert.ok(fs.existsSync(path.join(ZESTAW, p.plik)), p.plik); }
  for (const l of Object.values(Z.przesla)) for (const id of l) assert.ok(!C[id], id);
  for (const [n, p] of Object.entries(PROFILE_ZJAZDU)) { const q = W.miary.profile[n]; assert.ok(q, n); for (const k of ['z0', 'm', 'L1', 'L2']) assert.equal(q[k], p[k], `${n}.${k}`); assert.deepEqual(q.wykop, [...p.wykop]); }
  const L = RINGI[0].L; for (const q of L.odcinki) assert.ok(Math.abs(q.portal[1] - q.portal[0] - W.miary.portal) < 1e-6);
});

test('Lewa strona toru: każdy model, który stawia układ, jest w zestawie, razem z odmianami i torem pod miastem', () => {
  const uzyte = new Set();
  for (const { nazwa, K, L } of RINGI) { const M = rozstaw(L, W, -31, 160); assert.ok(M.length > 800, `${nazwa}: ${M.length}`); for (const e of M) { assert.ok(C[e.id] ?? Z.czesci[e.id], `${nazwa}: brak części ${e.id} (${e.modul})`); uzyte.add(e.id); assert.ok(Math.abs(Math.abs(e.sk) - 1) < .035 || /^rura/.test(e.modul), `${e.id}: rozciągnięta ${e.sk}`); } for (const e of podpory(L, W, K)) uzyte.add(e.id); }
  const kom = RINGI[0].L.odcinki.map((q) => q.komora);
  for (let n = 23; n < 160; n++) { const l = W.przesla[n]; assert.ok(l?.includes('szyny-tunel-tn'), `przęsło ${n}`); const hala = kom.some(([a, b]) => n >= a && n <= b); assert.equal(l.some((id) => id.startsWith('tunel-tn')), !hala, `przęsło ${n}: ${l}`); for (const id of l) { assert.ok(C[id], id); uzyte.add(id); } const p = W.przesla[n - 1]; if (p && !hala) assert.notEqual(l[1], p[1], `przęsła ${n - 1} i ${n} są takie same`); }
  assert.ok(W.przesla[153].includes('tunel-tn-klapa'), 'klapa kolejki przy Bramie'); for (const n of [157, 158, 159]) assert.ok(W.przesla[n].includes('szyb-boczny'));
  // peron techniczny stoi tylko tam, gdzie szyna ze zjazdu jest już na osi: jego krawędź jest 1200 m od niej
  for (const { nazwa, K, L } of RINGI) for (let n = 23; n < 160; n++) if (W.przesla[n].includes('tunel-tn-pomost')) for (const q of L.odcinki) assert.ok(n * K > q.bokDrogi.at(-1)[0] - 1 || n < q.komora[0], `${nazwa}: peron w przęśle ${n} na przejściu ${q.id}`);
  assert.ok(Object.values(W.przesla).filter((l) => l.includes('tunel-tn-pomost')).length > 18);
  for (const [id] of W.dodatki) { assert.ok(C[id], id); uzyte.add(id); } for (const [stara, nowa] of Object.entries(W.zamiany)) { assert.ok(Z.czesci[stara] && C[nowa], `${stara} → ${nowa}`); uzyte.add(nowa); }
  for (let n = 176; n < 187; n++) { const l = W.zejscie[n]; assert.equal(l.length, Z.przesla[n].filter((id) => !Z.czesci[id].obwod).length, `przęsło ${n}`); for (const id of l) { assert.ok(C[id] ?? Z.czesci[id], id); uzyte.add(id); } assert.equal(l.filter((id) => /(sierpy|widelki)-\d+-tn$/.test(id)).length, 1); }
  for (const [id, r] of Object.entries(W.ruch)) for (const k of id.startsWith('winda') ? ['', '-pomost', '-klapa'] : ['']) { assert.ok(C[id + k]); uzyte.add(id + k); assert.ok(r.klapy.length >= 2); }
  for (const id of ['platforma-aquila', 'platforma-pancernik', 'iglica-ramie']) uzyte.add(id); for (const l of Object.values(W.odmiany)) for (const id of l) { assert.ok(C[id], id); uzyte.add(id); } assert.deepEqual(ids.filter((id) => !uzyte.has(id)), [], 'części bez miejsca');
});

test('Lewa strona toru: budżety trójkątów i wielkość plików z umowy', () => {
  const LIM = { 'wykop-stromy': [30000, 5000, 400], 'wykop-dlugi': [36000, 6000, 400], 'wykop-kolejki': [16000, 2800, 250], 'portal-stromy': [45000, 7000, 500], 'portal-dlugi': [45000, 7000, 500], rura: [10500, 1400, 150], komora: [40000, 6000, 250], czolo: [30000, 5000, 200], tunel: [28000, 4400, 200], szyny: [12800, 2300, 320], 'szyny-rampa-wysoka': [7600, 1450, 700], 'platforma-aquila': [120000, 12000, 1000], 'platforma-pancernik': [120000, 12000, 1000], 'szyna-kolejki': [1700, 480, 48], 'tunel-tn-nawa': [28000, 4440, 200] };
  const lim = (id) => LIM[id] ?? (/^rura/.test(id) ? LIM.rura : /^komora-(czolo|wylot)/.test(id) ? LIM.czolo : /^komora/.test(id) ? LIM.komora : /^tunel/.test(id) ? LIM.tunel : /^szyn/.test(id) ? LIM.szyny : null);
  for (const id of ids) { const l = lim(id); if (l) C[id].poziomy.forEach((p, i) => assert.ok(p.trojkaty <= l[i], `${id}, poziom ${i}: ${p.trojkaty} > ${l[i]}`)); }
  // winda: szyb, skrzydła klapy i pomost; klingę na pomoście liczą szyny (74 pary cewek na 1940 m, jak na każdym odcinku pokładu)
  const winda = (id, i) => C[id].poziomy[i].trojkaty + C[`${id}-klapa`].poziomy[i].trojkaty * W.ruch[id].klapy.length; assert.ok(winda('winda-gracza', 0) < 21000 && winda('winda-gracza', 1) <= 2500 && winda('winda-gracza', 2) <= 200, [0, 1, 2].map((i) => winda('winda-gracza', i)).join()); assert.ok(winda('winda-statkow', 0) < 8200 && winda('winda-statkow', 1) <= 900 && winda('winda-statkow', 2) <= 80);
  const waga = (l) => l.reduce((s, id) => s + fs.statSync(path.join(ZESTAW, `${id}.glb`)).size, 0) / 1048576, zamiast = [...Object.keys(W.zamiany), ...ids.filter((id) => /^zejscie-.*-tn$/.test(id)).map((id) => id.slice(0, -3))]; assert.ok(waga(ids) < 18, `${waga(ids)} MB`);
  assert.ok(waga(ids) - waga(zamiast.filter((id) => Z.czesci[id])) < 10, 'po odjęciu części, które te zastępują');
});

test('Lewa strona toru: siatki zdrowe, kody ze słownika, a w częściach technicznych ani jednego okna mieszkania', async () => {
  for (const id of ids) {
    const S = await siatki(id); assert.equal(Object.keys(S).length, wpisy(C[id]).length, `${id}: siatki poza opisem`);
    for (const w of wpisy(C[id])) {
      const g = S[w.siatka], gdzie = `${id}/${w.siatka}`, n = g.pos.length / 3; assert.equal(g.idx.length / 3, w.trojkaty, gdzie); let zle = 0, dl = 0, krata = 0; const kody = new Set(), pud = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
      for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { const v = g.pos[i * 3 + k]; if (!Number.isFinite(v) || !Number.isFinite(g.nor[i * 3 + k]) || !Number.isFinite(g.kol[i * 4 + k])) zle++; krata = Math.max(krata, Math.abs(v * KRATA - Math.round(v * KRATA))); pud[k] = Math.min(pud[k], v); pud[k + 3] = Math.max(pud[k + 3], v); } dl = Math.max(dl, Math.abs(Math.hypot(g.nor[i * 3], g.nor[i * 3 + 1], g.nor[i * 3 + 2]) - 1)); kody.add(Math.round(g.kol[i * 4 + 3] * 1000) / 1000); }
      assert.equal(zle, 0, gdzie); assert.ok(dl < .004, gdzie); assert.equal(krata, 0, gdzie); for (const i of g.idx) if (i >= n) assert.fail(gdzie); pud.forEach((v, k) => assert.ok(Math.abs(v - w.prostokat[k]) < .02, `${gdzie}: prostokąt`));
      if (/^(poziom|szklo|ekran)/.test(w.siatka)) for (const k of kody) { assert.ok(KODY.some((q) => Math.abs(q - k) < .0011), `${gdzie}: kod ${k}`); assert.equal(kodSzkla(k), w.siatka.startsWith('szklo'), `${gdzie}: szyba poza siatką szkła`); }
      // kod 0,35 na ścianie materiał zamienia w okna mieszkań: wolno go użyć tylko na posadzce (czarna tafla). Bryły szyn i pasów Struny mają w ściankach rowków paski niższe niż metr.
      if (w.siatka === 'poziom0' && techniczna(id)) { let okna = 0; for (let t = 0; t < g.idx.length; t += 3) { const [a, b, c] = [0, 1, 2].map((k) => g.idx[t + k]); if (Math.abs(g.kol[a * 4 + 3] - .35) > .02) continue; const e = [0, 1, 2].map((k) => g.pos[b * 3 + k] - g.pos[a * 3 + k]), f = [0, 1, 2].map((k) => g.pos[c * 3 + k] - g.pos[a * 3 + k]), m = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], d = Math.hypot(...m); if (Math.abs(m[2]) < d * .6) okna += d / 2; } assert.ok(okna < 2600, `${id}: ${okna.toFixed(0)} m² okien mieszkań`); }
    }
  }
});

test('Lewa strona toru: bryły mieszczą się w obrysie z umowy, a otwory na pokładzie mają dokładnie jej wymiar', async () => {
  const p = (id) => C[id].poziomy[0].prostokat, osie = { 'winda-gracza': 0, 'winda-statkow': 0, 'wykop-stromy': 2900, 'wykop-dlugi': 2900, 'wykop-kolejki': 4700 };
  for (const [id, y] of Object.entries(osie)) { const m = MODULY_LEWA[id], q = p(id); assert.ok(q[1] + y > m.bok[0] - 90 && q[4] + y < m.bok[1] + 90, `${id}: bok ${q[1] + y}…${q[4] + y}`); assert.ok(q[3] - q[0] < m.dl + 160, `${id}: długość ${q[3] - q[0]}`); assert.ok(q[5] < m.z[1] + 45, `${id}: wierzch ${q[5]}`); }
  for (const id of ['portal-stromy', 'portal-dlugi']) {      // nad pokładem łuk ± 750 do −158, pod nim gardziel, która przechodzi w obudowę rury
    const g = (await siatki(id)).poziom0; let y = 0, dol = 0, gora = -1e9; for (let i = 0; i < g.pos.length; i += 3) { if (g.pos[i + 2] > POKLAD_LEWY.z + .5) y = Math.max(y, Math.abs(g.pos[i + 1])); else dol = Math.max(dol, Math.abs(g.pos[i + 1])); gora = Math.max(gora, g.pos[i + 2]); } assert.ok(y <= 750.1 && dol <= 1180 && gora <= -157.9 && gora > -162, `${id}: ${y} ${dol} ${gora}`);
  }
  for (const id of ids.filter((q) => /^rura-(a|b|port|arkada)$/.test(q))) { const q = p(id); assert.ok(q[1] >= (id === 'rura-arkada' ? -1366 : -1181) && q[4] <= 1181 && q[2] >= -700 && q[5] <= 781 && q[0] > -476 && q[3] < 476, `${id}: ${q}`); }
  { const g = (await siatki('rura-arkada')).poziom0; for (let i = 0; i < g.pos.length; i += 3) if (g.pos[i + 1] < -1181) assert.ok(g.pos[i + 2] > -480 && g.pos[i + 2] < -300, 'za oknami rury jest tylko półka, która łączy ją z tarasem nawy'); }
  for (const id of ids.filter((q) => /^rura-kolejki/.test(q))) { const q = p(id); assert.ok(q[1] >= -251 && q[4] <= 251, `${id}: ${q}`); }
  for (const id of ids.filter((q) => /^komora-(niska|wysoka)/.test(q))) { const q = p(id), m = MODULY_LEWA[id]; assert.ok(q[1] >= m.bok[0] - 5 && q[4] <= m.bok[1] + 1 && q[2] >= m.z[0] - 11 && q[5] <= m.z[1] + 9, `${id}: ${q}`); }
  assert.ok(Math.abs(p('szyny-poklad')[2] + W.miary.spod.poklad) < 8 && Math.abs(p('szyny-rampa-wysoka')[2] + W.miary.spod.poklad) < 1 && Math.abs(p('szyny-rampa-gieta')[2] + W.miary.spod.tunel) < 1, 'spody kling'); assert.ok(Math.abs(p('szyna-kolejki')[2] + W.miary.spod.kolejka) < 1);
  for (const [id, a, b] of [['platforma-aquila', 1890, 853], ['platforma-pancernik', 840, 627]]) { const q = p(id); assert.equal(C[id].kierunek, 1); assert.ok(Math.abs(q[3] - q[0] - a) < 3 && q[4] - q[1] < b + 3, `${id}: ${q}`); const w = Z.czesci[`${id}-pod-prad`].poziomy[0].prostokat; assert.ok(Math.abs(q[0] + w[3]) < 1.1 && Math.abs(q[2] - w[2]) < 1.1, `${id}: to ta sama platforma w drugą stronę`); }
});

test('Lewa strona toru: otwór wykopu sięga pod łuk portalu tak daleko, że nie widać w nim płyty pokładu, a z góry zakrywa go podest', async () => {
  for (const [id, profil] of [['portal-stromy', 'stromy'], ['portal-dlugi', 'dlugi']]) for (const nr of [0, 1]) {
    const { pos: P, idx: I } = (await siatki(id))['poziom' + nr], kres = UKLAD_LEWA.otworZaLicem[profil] - UKLAD_LEWA.portal / 2;      // X modelu, w którym kończy się otwór
    /** Najwyższa ściana patrząca w górę i najniższa patrząca w dół w (x, y). */
    const pion = (x, y) => { let gora = -Infinity, dol = Infinity; for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [3 * I[i], 3 * I[i + 1], 3 * I[i + 2]], d = (P[b] - P[a]) * (P[c + 1] - P[a + 1]) - (P[c] - P[a]) * (P[b + 1] - P[a + 1]); if (Math.abs(d) < 1e-6) continue; const u = ((x - P[a]) * (P[c + 1] - P[a + 1]) - (P[c] - P[a]) * (y - P[a + 1])) / d, v = ((P[b] - P[a]) * (y - P[a + 1]) - (x - P[a]) * (P[b + 1] - P[a + 1])) / d; if (u < 0 || v < 0 || u + v > 1) continue; const z = P[a + 2] + u * (P[b + 2] - P[a + 2]) + v * (P[c + 2] - P[a + 2]); if (d > 0) gora = Math.max(gora, z); else dol = Math.min(dol, z); } return [gora, dol]; };
    for (const y of [.3, 200.3, 400.3, 540.3, -300.3]) { assert.ok(pion(kres + .4, y)[1] < POKLAD_LEWY.z + 6, `${id}/${nr}: za otworem płyta wisi w świetle portalu przy boku ${y}`); for (let x = 32; x <= kres; x += 6) assert.ok(pion(x + .4, y)[0] > POKLAD_LEWY.z - .5, `${id}/${nr}: z góry widać dziurę za łukiem przy x ${x}, bok ${y}`); }
  }
});

test('Lewa strona toru: szyny i rury stykają się bez uskoku, a denka zamykają końce szyn na pokładzie', async () => {
  const przekroj = (g, x, od = -Infinity) => { const s = new Set(); for (let i = 0; i < g.pos.length; i += 3) if (g.pos[i] === x && g.pos[i + 2] >= od) s.add(`${g.pos[i + 1]},${g.pos[i + 2]}`); return s; };
  const A = (await siatki('szyny-poklad')).poziom0, B = (await siatki('szyny-rampa-wysoka')).poziom0, D = (await siatki('szyny-rampa-gieta')).poziom0, stara = (await wczytajCzesc(ZESTAW, 'szyny-rampa')).poziom0, wzor = przekroj(stara, 236.5, -590); assert.ok(wzor.size > 40);
  for (const [n, g] of [['pokład', A], ['wysoka', B], ['gięta', D]]) for (const x of [-236.5, 236.5]) { const q = przekroj(g, x, -590); for (const k of wzor) assert.ok(q.has(k), `${n}: na końcu ${x} brak ${k}`); }
  for (const [id, x] of [['szyny-poklad', 236.5], ['szyny-poklad-calosc', 946], ['szyny-rampa-wysoka', 236.5], ['szyna-kolejki', 236.5], ['szyna-kolejki-calosc', 946]]) { const g = (await siatki(id)).poziom0; for (const s of [1, -1]) { let pole = 0; for (let t = 0; t < g.idx.length; t += 3) { const v = [0, 1, 2].map((k) => g.idx[t + k] * 3); if (v.every((i) => Math.abs(g.pos[i] - s * x) < .01) && g.nor[v[0]] * s > .9) pole += Math.abs((g.pos[v[1] + 1] - g.pos[v[0] + 1]) * (g.pos[v[2] + 2] - g.pos[v[0] + 2]) - (g.pos[v[1] + 2] - g.pos[v[0] + 2]) * (g.pos[v[2] + 1] - g.pos[v[0] + 1])) / 2; } assert.ok(pole > (id.startsWith('szyna') ? 12000 : 150000), `${id}: denko ${pole.toFixed(0)} m²`); } }
  // podział wzdłuż toru: każda część, którą gnie shader, ma wierzchołki najdalej co 119 m (szyna kolejki co 60)
  for (const [id, co] of [['szyny-poklad', 119], ['szyny-rampa-wysoka', 119], ['szyny-rampa-gieta', 119], ['szyna-kolejki', 60], ['rura-a', 119], ['rura-b', 119], ['rura-port', 119], ['rura-kolejki', 119]]) for (const l of [0, 1]) { const g = (await siatki(id))[`poziom${l}`]; let naj = 0; for (let t = 0; t < g.idx.length; t += 3) { const x = [0, 1, 2].map((k) => g.pos[g.idx[t + k] * 3]); naj = Math.max(naj, Math.max(...x) - Math.min(...x)); } assert.ok(naj <= (l && id.startsWith('rura') ? 240 : co) || id === 'rura-port' && naj < 950 || id.startsWith('rura') && naj <= 946 && l === 0, `${id}, poziom ${l}: trójkąt ma ${naj.toFixed(0)} m wzdłuż toru`); }
});

/** Najgłębsze wejście powierzchni części w skrajnię drogi gracza na odcinku `q` [m]; punkty co najwyżej 45 m od siebie, trójkąty daleko od drogi wypadają po samych wierzchołkach. */
function wSkrajni(g, e, { P, s0, bok }, granica, dol = -450) {
  const w = [0, 0, 0, 0, 0, 0], V = g.pos, n = V.length / 3, pkt = new Float64Array(n * 3), m = new Float64Array(n * 2), wy = [0, 0, 0]; let naj = 0, gdzie = null;
  // punkt świata → [miejsce szyny, bok od jej osi, wysokość prostopadle do niej]
  const naSzynie = (s, b, z) => { let x = s, a = 0; for (let i = 0; i < 5; i++) { a = Math.atan(nachylenieZjazdu(P, x - s0)); x += ((s - x) * Math.cos(a) + (z - zZjazdu(P, x - s0)) * Math.sin(a)) * Math.cos(a); } wy[0] = x; wy[1] = b - bok(x); wy[2] = -(s - x) * Math.sin(a) + (z - zZjazdu(P, x - s0)) * Math.cos(a); return wy; };
  const sprawdz = (s, b, z) => { const [x, y, h] = naSzynie(s, b, z), [pol, gora] = granica(x, h); if (!pol) return; const v = Math.min(pol - Math.abs(y), h - dol, gora - h); if (v > naj) { naj = v; gdzie = `${e.id} s ${x.toFixed(0)} y ${y.toFixed(0)} h ${h.toFixed(0)}`; } };
  for (let i = 0; i < n; i++) { punktCzesci(e, [V[i * 3], V[i * 3 + 1], V[i * 3 + 2]], [0, 0, 1], w); pkt.set([w[0], w[1], w[2]], i * 3); naSzynie(w[0], w[1], w[2]); m[i * 2] = wy[1]; m[i * 2 + 1] = wy[2]; }
  for (let t = 0; t < g.idx.length; t += 3) {
    const [i, j, k] = [g.idx[t], g.idx[t + 1], g.idx[t + 2]], y0 = Math.min(m[i * 2], m[j * 2], m[k * 2]), y1 = Math.max(m[i * 2], m[j * 2], m[k * 2]), h0 = Math.min(m[i * 2 + 1], m[j * 2 + 1], m[k * 2 + 1]), h1 = Math.max(m[i * 2 + 1], m[j * 2 + 1], m[k * 2 + 1]); if (y0 > 1040 || y1 < -1040 || h0 > 740 || h1 < -490) continue;
    const [a, b, c] = [i * 3, j * 3, k * 3], d = Math.max(Math.hypot(pkt[a] - pkt[b], pkt[a + 1] - pkt[b + 1], pkt[a + 2] - pkt[b + 2]), Math.hypot(pkt[c] - pkt[b], pkt[c + 1] - pkt[b + 1], pkt[c + 2] - pkt[b + 2]), Math.hypot(pkt[a] - pkt[c], pkt[a + 1] - pkt[c + 1], pkt[a + 2] - pkt[c + 2])), r = Math.min(60, Math.ceil(d / 45));
    for (let u_ = 0; u_ <= r; u_++) for (let v_ = 0; u_ + v_ <= r; v_++) { const u = u_ / r, v = v_ / r, o = 1 - u - v; sprawdz(pkt[a] * o + pkt[b] * u + pkt[c] * v, pkt[a + 1] * o + pkt[b + 1] * u + pkt[c + 1] * v, pkt[a + 2] * o + pkt[b + 2] * u + pkt[c + 2] * v); }
  }
  return [naj, gdzie];
}

test('Lewa strona toru: w drodze gracza nic nie stoi, od miejsca wsiadania przez zjazd i komorę do toru głównego (oba ringi, sześć odcinków)', async () => {
  for (const { nazwa, K, L } of RINGI) {
    const M = rozstaw(L, W, -31, 160).filter((e) => !/^szyn/.test(e.id) && !/^winda-/.test(e.id) && !e.kolejka); for (let n = 23; n < 160; n++) for (const id of W.przesla[n]) if (!/^szyn/.test(id)) M.push({ id, s: (n + .5) * K, bok: 0, sk: K / 1892, z: Z_TORU });
    for (const [id, n, x] of W.dodatki) M.push({ id, s: (n + .5) * K + x, bok: 0, sk: 1, z: Z_TORU }); M.push(...podpory(L, W, K).filter((e) => e.id !== 'podpora-szyny'));
    for (const q of L.odcinki) {
      // na pokładzie, w wykopie i w gardzieli portalu ± 550 i 650 m w górę (nad nasadą łuku ± 430: tam jest tylko oko kamery i czubek Aquili), w rurze i komorze ± 1000 i 700 (umowa, 5.4 i 16)
      const koniec = q.bokDrogi.at(-1)[0], granica = (x, h) => (x < q.od || x > koniec ? [0, 0] : x < q.portal[1] + 460 ? [h > 540 ? 430 : 550, 650] : [1000, 700]);
      // kolejka: największy jej statek z platformą ma ± 172 m i 25 m nad osią
      const kol = (x) => (x < q.od || x > q.stopaKolejki - 30 ? [0, 0] : [190, 60]);
      for (const e of [...rozstaw(L, W, -31, 160).filter((w) => /^(wykop-kolejki|rura-kolejki|komora-)/.test(w.id)), ...podpory(L, W, K)]) { if (q.stacja && e.id.startsWith('komora') || e.id === 'rura-kolejki-wrota' || e.s < q.od - 3200 || e.s > q.stopaKolejki + 3200) continue; const [g, gdzie] = wSkrajni((await siatki(e.id)).poziom0, e, { P: PROFILE_ZJAZDU.kolejki, s0: q.front, bok: () => POKLAD_LEWY.kolejka }, kol, -255); assert.ok(g < .75, `${nazwa}, ${q.id}, kolejka: ${gdzie} wchodzi w skrajnię o ${g.toFixed(1)} m`); }
      for (const e of M) { const dl = 3200; if (e.s < q.od - dl || e.s > koniec + dl) continue; const [g, gdzie] = wSkrajni((await siatki(e.id)).poziom0, e, { P: PROFILE_ZJAZDU[q.profil], s0: q.szczyt, bok: (x) => bokZjazdu(q, x) }, granica); assert.ok(g < .75, `${nazwa}, ${q.id}: ${gdzie} wchodzi w skrajnię o ${g.toFixed(1)} m`); }
    }
  }
});

test('Lewa strona toru: tor główny pod miastem i pod zejściem jest pusty w świetle ± 1000 m, −450…+700', async () => {
  const zle = []; for (const id of [...new Set([...Object.entries(W.przesla).flatMap(([, l]) => l), 'szyb-boczny-koniec', 'tunel-tn-zamkniecie', 'tunel-tn-nawa', 'tunel-tn-przy-rampie', ...ids.filter((q) => /^zejscie-widelki-\d+-tn$/.test(q))])].filter((q) => !/^szyn/.test(q))) {
    const g = (await siatki(id)).poziom0; let naj = 0; for (let t = 0; t < g.idx.length; t += 3) { const [a, b, c] = [0, 1, 2].map((k) => g.idx[t + k] * 3); for (const [u, v] of [[0, 0], [1, 0], [0, 1], [.5, .5], [.5, 0], [0, .5], [.33, .33]]) { const o = 1 - u - v, y = g.pos[a + 1] * o + g.pos[b + 1] * u + g.pos[c + 1] * v, h = g.pos[a + 2] * o + g.pos[b + 2] * u + g.pos[c + 2] * v; naj = Math.max(naj, Math.min(1000 - Math.abs(y), h + 450, 700 - h)); } } if (naj > .75) zle.push(`${id} ${naj.toFixed(1)}`);
  }
  assert.deepEqual(zle, []);
});

/** Promienie z punktu wnętrza we wszystkie strony: [udział trafień w tył ściany, udział promieni, które uciekły bokiem, a nie otwartym końcem części]. */
function zeSrodka(w, oko, n = 1500, koniec = 470) {
  const pud = [1e9, -1e9, 1e9, -1e9]; for (let i = 0; i < w.p.length; i += 3) { pud[0] = Math.min(pud[0], w.p[i + 1]); pud[1] = Math.max(pud[1], w.p[i + 1]); pud[2] = Math.min(pud[2], w.p[i + 2]); pud[3] = Math.max(pud[3], w.p[i + 2]); }
  const traf = drzewo(w, true); let tyl = 0, ucieka = 0; for (let i = 0; i < n; i++) {
    const z = 1 - 2 * (i + .5) / n, r = Math.sqrt(1 - z * z), a = i * 2.399963, d = [r * Math.cos(a), r * Math.sin(a), z]; if (Math.abs(d[0]) > .8) continue; const t = traf(...oko, ...d, 1e4); if (t < 0) { const bok = Math.min(d[1] > 0 ? (pud[1] - oko[1]) / d[1] : (pud[0] - oko[1]) / Math.min(d[1], -1e-6), d[2] > 0 ? (pud[3] - oko[2]) / d[2] : (pud[2] - oko[2]) / Math.min(d[2], -1e-6)); if (Math.abs(oko[0] + d[0] * bok) < koniec) ucieka++; continue; }
    if (Math.abs(oko[0] + d[0] * traf.d) > koniec) continue; const P = w.p, o = t * 9, e = [P[o + 3] - P[o], P[o + 4] - P[o + 1], P[o + 5] - P[o + 2]], f = [P[o + 6] - P[o], P[o + 7] - P[o + 1], P[o + 8] - P[o + 2]]; if ((e[1] * f[2] - e[2] * f[1]) * d[0] + (e[2] * f[0] - e[0] * f[2]) * d[1] + (e[0] * f[1] - e[1] * f[0]) * d[2] > 0) tyl++;
  }
  return [tyl / n, ucieka / n];
}
const zlacz = (L) => { const n = L.reduce((s, q) => s + q.n, 0), o = { n, p: new Float32Array(n * 3) }; let k = 0; for (const q of L) { o.p.set(q.p, k * 3); k += q.n; } return o; };

test('Lewa strona toru: z drogi gracza nie widać dziur ani tyłów ścian w rurach, komorach i tunelu', async () => {
  const szyna = rozpisz((await siatki('szyny-rampa-gieta')).poziom0), cala = zlacz([-709.5, -236.5, 236.5, 709.5].map((x) => { const q = { n: szyna.n, p: szyna.p.slice() }; for (let i = 0; i < q.p.length; i += 3) q.p[i] += x; return q; })), tor = rozpisz((await siatki('szyny-tunel-tn')).poziom0);
  for (const id of ids.filter((q) => /^rura-(a|b|port|arkada)$|^tunel-tn-(rozdzielnia|serwis|peron|klapa)$|^komora-(niska|wysoka)-/.test(q))) {
    const S = await siatki(id), hala = id.startsWith('komora'), w = rozpisz(S.poziom0); if (hala) for (let i = 2; i < w.p.length; i += 3) w.p[i] -= Z_TORU;      // komora ma wysokości od płaszczyzny gry
    const dod = [w, id.startsWith('rura') ? cala : tor]; for (const k of Object.keys(S)) if (k === 'szklo0' || k.startsWith('ekran-')) { const q = rozpisz(S[k]); if (hala) for (let i = 2; i < q.p.length; i += 3) q.p[i] -= Z_TORU; dod.push(q); }
    for (const oko of id.startsWith('rura') ? [[0, 0, 300], [150, -400, 100]] : hala ? [[0, 0, 300], [200, 2900, id.includes('wysoka') ? 1500 : 200]] : [[-200, 0, 300], [100, 900, 200]]) { const [tyl, ucieka] = zeSrodka(zlacz(dod), oko, 1500, id.startsWith('rura') ? 470 : 940); assert.ok(tyl < .012, `${id} z ${oko}: ${(tyl * 100).toFixed(1)}% promieni trafia w tył ściany`); assert.ok(ucieka < (id === 'tunel-tn-klapa' ? .16 : .02), `${id} z ${oko}: ${(ucieka * 100).toFixed(1)}% promieni ucieka przez dziurę`); }
  }
});

test('Lewa strona toru: na styku nawy rampy z komorą PORTU i za oknami rury nie widać pustki', async () => {
  const w = async (id, x, y = 0, z = 0) => { const S = await siatki(id), q = rozpisz(S.poziom0); if (S.szklo0 && id.startsWith('tunel')) { const g = rozpisz(S.szklo0); return [q, g].map((r) => ({ n: r.n, p: r.p.map((v, i) => v + [x, y, z][i % 3]) })); } return [{ n: q.n, p: q.p.map((v, i) => v + [x, y, z][i % 3]) }]; }, zlozone = async (l) => zlacz((await Promise.all(l.map((q) => w(...q)))).flat());
  // z kadru powrotu (okręt jedzie ku −x): w każdy punkt muru pod chodnikami nawy i w szpary przy ścianach galerii
  const styk = await zlozone([['tunel-tn-zamkniecie', 0], ['komora-czolo-niskie', 0, 0, -Z_TORU], ['komora-niska-b', 946, 0, -Z_TORU], ['komora-niska-a', 2838, 0, -Z_TORU], ['szyny-tunel-tn', 946], ['szyny-tunel-tn', 2838], ...[0, 1, 2].flatMap((i) => [['tunel-tn-nawa', -946 - 1892 * i], ['szyny-tunel-tn', -946 - 1892 * i]])]), traf = drzewo(styk);
  const celuj = (t, oko, cel, zasieg) => { const d = cel.map((v, k) => v - oko[k]), n = Math.hypot(...d), i = t(...oko, ...d.map((v) => v / n), zasieg); return i >= 0; }; let zle = [];
  for (const oko of [[3480, 0, 545], [1780, 0, 545], [780, 0, 500], [1200, 1800, 200], [1200, -900, 300]]) for (let y = -2370; y <= 2370; y += 30) for (let h = -684; h < 80; h += 24) if (!celuj(traf, oko, [0, y + 3, h], 9000)) zle.push([oko[0], y, h]); assert.ok(zle.length < 12, `z komory widać pustkę w ${zle.length} punktach, np. ${JSON.stringify(zle.slice(0, 4))}`);
  // z rury: przez dolną połowę okien, w poprzek i skosem do przodu; oś rury 4200 m od osi nawy, a przed samą komorą ok. 100 m bliżej
  for (const [nawa, bok] of [['tunel-tn-przy-rampie', 4200], ['tunel-tn-nawa', 4175], ['tunel-tn-nawa', 4090]]) {
    const t = drzewo(await zlozone([['rura-arkada', 0, bok], ['szyny-rampa-gieta', -236.5, bok], ['szyny-rampa-gieta', 236.5, bok], ...[-1892, 0, 1892].map((x) => [nawa, x])])); zle = [];
    for (const oko of [[0, bok, 480], [-330, bok + 60, 300], [-420, bok - 200, 480]]) for (let x = -440; x < 250; x += 11) for (let h = -440; h < 60; h += 20) if (!celuj(t, oko, [x + .5, bok - 1131, h], 9000)) zle.push([oko[0], x, h]); assert.ok(zle.length < 25, `${nawa}, bok ${bok}: przez okna widać pustkę w ${zle.length} punktach, np. ${JSON.stringify(zle.slice(0, 4))}`);
  }
});

test('Lewa strona toru: klapa w dnie kanału zamyka cały otwór, a otwarta mieści się w grubości dna', () => {
  const r = W.ruch['klapa-kolejki'], p = C['klapa-kolejki'].poziomy[0].prostokat, pol = (KLAPA_KOLEJKI.do - KLAPA_KOLEJKI.od) / 2, zakres = (otw) => r.klapy.map(([od, , droga]) => [p[1] + od + droga * otw, p[4] + od + droga * otw]).sort((a, b) => a[0] - b[0]), [z0, z1] = [zakres(0), zakres(1)];
  assert.ok(z0[0][0] >= 0 && z0[0][0] < 2 && z0.at(-1)[1] > pol - 2, `zamknięte: ${z0}`); for (let i = 1; i < z0.length; i++) assert.ok(z0[i][0] - z0[i - 1][1] > -.01 && z0[i][0] - z0[i - 1][1] < 3, 'szpara między skrzydłami'); for (const [a] of z1) assert.ok(a >= pol, `otwarte skrzydło zostaje w otworze: ${a}`);
  assert.ok(p[0] < -1175 && p[3] > 1175 && p[3] < DNO_KANALU_21.pol, 'skrzydło sięga od ściany do ściany kanału'); for (const [, , , wyzej] of r.klapy) assert.ok(r.z + p[2] > DNO_KANALU_21.spod - .5 && r.z + wyzej + p[5] < DNO_KANALU_21.wierzch, 'skrzydło wystaje z dna'); assert.ok(r.klapy[1][3] - r.klapy[0][3] >= p[5] - p[2] - 2.5, 'schowane skrzydła wchodzą w siebie');
});

test('Lewa strona toru: światło wypieczone wszędzie, a rury, komory i tunel oświetlone na całej długości', async () => {
  for (const id of ids.filter((q) => C[q].luna)) {
    const S = await siatki(id); for (const p of C[id].poziomy) { const g = S[p.siatka]; assert.ok(g.uv, `${id} ${p.siatka}`); for (let i = 0; i < g.uv.length; i += 2) assert.ok(g.uv[i] >= 0 && g.uv[i] <= 1, id); }
    if (!C[id].okres) continue; const g = S.poziom0, n = 8, s = new Float64Array(n), A = new Float64Array(n), dl = C[id].okres;
    for (let t = 0; t < g.idx.length; t += 3) { const v = [0, 1, 2].map((k) => g.idx[t + k]), q = v.map((i) => i * 3); if (g.kol[v[0] * 4 + 3] > .55) continue; const y = q.reduce((a, i) => a + Math.abs(g.pos[i + 1]), 0) / 3; if (/^rura-(a|b|port|arkada)$/.test(id) && y > 1150) continue; const e = [0, 1, 2].map((k) => g.pos[q[1] + k] - g.pos[q[0] + k]), f = [0, 1, 2].map((k) => g.pos[q[2] + k] - g.pos[q[0] + k]), pole = Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]) / 2, x = q.reduce((a, i) => a + g.pos[i], 0) / 3, k = Math.min(n - 1, Math.max(0, Math.floor((x / dl + .5) * n))); s[k] += pole * v.reduce((a, i) => a + g.uv[i * 2], 0) / 3 * 4; A[k] += pole; }
    const E = Array.from(s, (v, i) => v / A[i]); assert.ok(Math.min(...E) > .05 && Math.max(...E) / Math.min(...E) < 4, `${id}: ${E.map((v) => v.toFixed(2)).join(' ')}`);
  }
});

test('Lewa strona toru: skrzydła klap zamykają otwór bez szpary, otwarte zostawiają go wolnym, a pomost w dole mieści się w szybie', async () => {
  for (const [id, os, pol] of [['winda-gracza', 2900, 520], ['winda-statkow', 4700, 180]]) {
    const k = C[`${id}-klapa`].poziomy[0].prostokat, r = W.ruch[id], zakres = (otw) => r.klapy.map(([dy, obrot, droga]) => { const a = k[1] - os + dy + droga * otw, b = k[4] - os + dy + droga * otw; return obrot ? [-b, -a] : [a, b]; }).sort((a, b) => a[0] - b[0]);
    const z = zakres(0); assert.ok(z[0][0] < -pol + 3 && z.at(-1)[1] > pol - 3, id); for (let i = 1; i < z.length; i++) assert.ok(z[i][0] - z[i - 1][1] < 3 && z[i][0] - z[i - 1][1] > -.1, `${id}: szpara ${z[i][0] - z[i - 1][1]}`);
    for (const [a, b] of zakres(1)) assert.ok(a >= pol || b <= -pol, `${id}: otwarte skrzydło ${a}…${b}`);
    const p = C[`${id}-pomost`].poziomy[0].prostokat, s = C[id].poziomy[0].prostokat; assert.ok(p[2] + r.pomost > s[2] - 1, `${id}: pomost ${p[2] + r.pomost}, dno ${s[2]}`); const g = (await siatki(`${id}-pomost`)).poziom0; let y = 0; for (let i = 0; i < g.pos.length; i += 3) if (g.pos[i + 2] > POKLAD_LEWY.z - 48) y = Math.max(y, Math.abs(g.pos[i + 1] - os)); assert.ok(y <= pol, `${id}: pomost ma w otworze ± ${y.toFixed(1)} m`); assert.ok(p[4] - os < pol + 12 && r.czasKlap + r.czasPomostu <= 6.71);
  }
});

test('Lewa strona toru: ekrany celu patrzą na nadjeżdżających i czyta się je z lotu', async () => {
  let ile = 0; for (const id of ids) for (const e of (C[id].ekrany ?? []).filter((q) => q.nazwa === 'cel')) { const g = (await siatki(id))[e.siatka]; ile++; for (let i = 0; i < g.nor.length; i += 3) assert.ok(g.nor[i] < -.99, id); let a = 0; for (let i = 1; i < g.pos.length / 3; i++) a += (g.uv[i * 2] - g.uv[0]) * (g.pos[1] - g.pos[i * 3 + 1]); assert.ok(a > 0, `${id}: U rośnie ku planecie`); assert.ok(Math.abs(e.u[1] - e.u[0] - (e.prostokat[4] - e.prostokat[1])) < .2, `${id}: U w metrach`); }
  assert.equal(ile, 4);
});

test('Lewa strona toru: poziom średni ma obrys i jasność pełnego, daleki trzyma sylwetkę', async () => {
  const lum = (s) => s[0] * .2126 + s[1] * .7152 + s[2] * .0722, sr = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  for (const id of ['portal-stromy', 'wykop-stromy', 'wykop-kolejki', 'winda-gracza', 'tunel-tn-serwis', 'komora-wysoka-b', 'szyny-poklad']) {
    const S = await siatki(id), p = C[id].poziomy[0].prostokat, M = [0, 1, 2].map((k) => pomiar(S[`poziom${k}`], p, 96)), roz = (k, f) => M[0].map((s, i) => f(M[k][i]) / f(s) - 1);
    assert.ok(Math.abs(sr(roz(1, lum))) < (id.startsWith('winda') ? .16 : .12), `${id}: jasność poziomu 1 ${sr(roz(1, lum)).toFixed(3)}`); assert.ok(Math.max(...roz(1, (s) => s[3]).map(Math.abs)) < .06, `${id}: obrys poziomu 1 ${roz(1, (s) => s[3]).map((v) => v.toFixed(2))}`); assert.ok(Math.abs(sr(roz(2, (s) => s[3]))) < .35, `${id}: obrys poziomu 2 ${sr(roz(2, (s) => s[3])).toFixed(2)}`);
  }
});
