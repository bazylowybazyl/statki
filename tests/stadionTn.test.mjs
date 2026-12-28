// Stadiony tn-1: stan w rekordzie partii oraz widownia i ekrany policzone w Node prawdziwym kodem karty z `stadionTn.js`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { StorageBufferAttribute, WebGPURenderer } from 'three/webgpu';
import { Fn, float, instanceIndex, storage, vec2, vec3, vec4 } from 'three/tsl';
import { DACH_STADIONU, EKRANY_STADIONU, KASYNA_TN, POLE, SCENY, WIDOWNIA, ekranStadionuTn, poleStanu, scenaTn, utworzStadiony, widowniaTn } from '../dema/budowa-miasta/stadionTn.js';
import { atrapaGpu } from './helpers/atrapaGpu.mjs';
import { srodowisko, tlumacz } from './helpers/wgslNaJs.mjs';

const { kanwa, device, kontekst, zle } = atrapaGpu(), r = new WebGPURenderer({ canvas: kanwa, device, context: kontekst });
await r.init();
/** Kernel z dwoma wejściami i dwoma wyjściami vec4; zwraca funkcję (lista [a, b]) → lista [c, d]. */
function karta(licz4, ILE) {
  const buf = [0, 1, 2, 3].map(() => new StorageBufferAttribute(new Float32Array(ILE * 4), 4)), [A, B, C, D] = buf.map((b, i) => storage(b, 'vec4', ILE).setName('abcd'[i] + 'Buf'));
  const jadro = Fn(() => { const w = licz4(vec4(A.element(instanceIndex)).toVar(), vec4(B.element(instanceIndex)).toVar()); C.element(instanceIndex).assign(vec4(w[0])); D.element(instanceIndex).assign(vec4(w[1])); })().compute(ILE);
  r.compute(jadro); assert.deepEqual(zle, []); const { kod, O } = srodowisko(r, jadro); assert.doesNotMatch(kod, /NaN|Infinity|undefined/); const licz = tlumacz(kod);
  return (pary) => pary.map(([a, b = [0, 0, 0, 0]], i) => { buf[0].array.set(a, 4 * i); buf[1].array.set(b, 4 * i); licz(i, O); return [2, 3].map((k) => [...buf[k].array.subarray(4 * i, 4 * i + 4)]); });
}

test('stan: scena i frekwencja przechodzą przez jedną liczbę rekordu bez strat', () => {
  const rozpakuj = karta((a) => { const s = scenaTn(a.x); return [vec4(s.scena, s.frekwencja, 0, 0), vec4(0)]; }, 40), pary = [];
  SCENY.forEach((scena, nr) => { for (const frekwencja of [0, 0.31, 0.5, 1]) pary.push([scena, nr, frekwencja]); });
  const w = rozpakuj(pary.map(([scena, , frekwencja]) => { const s = poleStanu({ scena, frekwencja }); assert.ok(Number.isInteger(s) && s < 2048); return [[s, 0, 0, 0]]; }));
  pary.forEach(([, nr, f], i) => { assert.equal(w[i][0][0], nr); assert.ok(Math.abs(w[i][0][1] - f) < 0.003); });
  assert.equal(poleStanu({ scena: 2, frekwencja: 9 }), 2 + 8 * 255); assert.equal(poleStanu({ scena: 'nieznana', frekwencja: -1 }), 0); assert.equal(poleStanu(), 0);
});

// trybuna 744 × 13 miejsc widziana pod skosem z góry; `d` — metry na piksel
const W = 744, H = 13, ILE = 420, patrz = [0.18, -0.42, -0.89];
const trybuna = (plyta) => karta((a, b) => {
  const s = scenaTn(a.z), rama = { T: vec3(1, 0, 0), B: vec3(0, 1, 0), N: vec3(0, 0, 1), V: vec3(...patrz).normalize(), szerU: float(plyta ? 96 : 372), szerV: float(plyta ? 62 : 12.4), wznios: float(plyta ? 0 : 0.42), mPx: a.w };
  const w = widowniaTn({ u: a.x, v: a.y, W: float(plyta ? 150 : W), H: float(plyta ? 97 : H), plyta: float(plyta), rama, slad: vec2(a.w.mul(2.0)), ziarno: float(0.37), scena: s.scena, frekwencja: s.frekwencja, czas: b.x });
  return [vec4(w.barwa, 1), vec4(w.noc, 1)];
}, ILE);
const [NA_TRYBUNIE, NA_PLYCIE] = [trybuna(0), trybuna(1)];
const probki = (scena, frekwencja, mPx = 0.01, czas = 12) => Array.from({ length: ILE }, (_, i) => [[0.02 + 0.96 * ((i * 0.61803) % 1), 0.04 + 0.92 * ((i + 0.5) / ILE), poleStanu({ scena, frekwencja }), mPx], [czas, 0, 0, 0]]);
const srednia = (L, k) => [0, 1, 2].map((c) => L.reduce((s, q) => s + q[k][c], 0) / L.length), jasno = (v) => v[0] * 0.2126 + v[1] * 0.7152 + v[2] * 0.0722;

test('widownia: liczby skończone i w granicach w każdej scenie, z bliska i z daleka', () => {
  for (const pole of [NA_TRYBUNIE, NA_PLYCIE]) for (const scena of SCENY) for (const mPx of [0.004, 0.2, 2.5]) for (const [barwa, noc] of pole(probki(scena, scena === 'pusty' ? 0 : 0.8, mPx))) {
    for (const c of barwa.slice(0, 3)) assert.ok(Number.isFinite(c) && c >= 0 && c <= 1.2, `${scena}, ${mPx}: barwa ${barwa}`);
    for (const c of noc.slice(0, 3)) assert.ok(Number.isFinite(c) && c >= 0 && c < 8, `${scena}, ${mPx}: światło ${noc}`);
  }
});

test('pusty stadion jest nocą ciemny, a na meczu i koncercie widać ludzi', () => {
  const pusty = NA_TRYBUNIE(probki('pusty', 0)), mecz = NA_TRYBUNIE(probki('mecz', 1)), bez = NA_TRYBUNIE(probki('mecz', 0)), koncert = NA_TRYBUNIE(probki('koncert', 1));
  assert.ok(jasno(srednia(pusty, 1)) < 0.02); assert.ok(jasno(srednia(mecz, 1)) > 0.03); assert.ok(jasno(srednia(koncert, 1)) > 0.01);
  const inne = mecz.filter((q, i) => [0, 1, 2].some((c) => Math.abs(q[0][c] - bez[i][0][c]) > 0.02)).length / ILE;
  assert.ok(inne > 0.25, `pełne trybuny różnią się od pustych tylko na ${Math.round(inne * 100)}% pola`);
});

test('tłum z daleka ma tę samą jasność i barwę co z bliska', () => {
  for (const scena of ['mecz', 'festyn']) { const a = srednia(NA_TRYBUNIE(probki(scena, 0.8, 0.006)), 0), b = srednia(NA_TRYBUNIE(probki(scena, 0.8, 3)), 0); for (let c = 0; c < 3; c++) assert.ok(b[c] / a[c] > 0.55 && b[c] / a[c] < 1.7, `${scena}: ${a} → ${b}`); }
});

test('ekrany: każde wydarzenie ma własną treść, a duże powierzchnie nie zalewają kadru', () => {
  const ekran = karta((a, b) => { const s = scenaTn(a.z); return [vec4(ekranStadionuTn({ X: a.x.mul(b.x), Y: a.y.mul(b.y), W: b.x, H: b.y, rodzaj: a.w, scena: s.scena, czas: b.z, s1: float(0.4), aa: vec2(0.004, 0.02) }), 1), vec4(0)]; }, ILE);
  for (const [nazwa, w, h] of [['banda', 240, 0.95], ['tablica', 17, 6], ['front', 44, 5], ['pierscien', 40, 5]]) {
    const obraz = SCENY.map((scena) => ekran(Array.from({ length: ILE }, (_, i) => [[(i * 0.61803) % 1, (i + 0.5) / ILE, poleStanu({ scena, frekwencja: 1 }), POLE[nazwa]], [w, h, 7.5, 0]])).map((q) => q[0]));
    for (const L of obraz) for (const q of L) for (const c of q.slice(0, 3)) assert.ok(Number.isFinite(c) && c >= 0 && c <= 1.6, `${nazwa}: ${q}`);
    const sr = obraz.map((L) => L.reduce((s, q) => s + jasno(q), 0) / L.length); assert.ok(Math.max(...sr) * EKRANY_STADIONU.moc < 0.6, `${nazwa}: ${sr}`);
    for (const nr of [1, 2, 3]) { const inne = obraz[nr].filter((q, i) => Math.abs(jasno(q) - jasno(obraz[0][i])) > 0.02).length / ILE; assert.ok(inne > 0.1, `${nazwa}: ${SCENY[nr]} wygląda jak pusty`); }
  }
});

test('liczby widowni zgadzają się z modelem', () => { assert.equal(WIDOWNIA.sektor, 24); assert.equal(WIDOWNIA.glowa, 1.5); assert.equal(WIDOWNIA.glowaPlyty, 1.75); });

// ---- sterownik: obraz idzie za rozgrywką bez przeskoków
function proba(gra, budowle = [{ id: 'bo1', rodzaj: 'stadion-maly' }, { id: 'bo2', rodzaj: 'szpital' }], wBudowie) {
  const dziennik = [], s = utworzStadiony({ stan: () => gra, ustaw: (id, w) => dziennik.push({ id, ...w }), wBudowie });
  return { dziennik, s, graj: (sekund, dt = 1 / 60) => { let ruch = 0; for (let i = 0; i < Math.round(sekund / dt); i++) ruch += s.krok(dt, budowle) ? 1 : 0; return ruch; }, ost: () => dziennik.at(-1) };
}
test('dach: zamknięty bez imprezy, scena zmienia się tylko pod zamkniętym dachem', () => {
  const gra = { wydarzenie: 0, zapelnienie: 0 }, p = proba(gra); p.graj(DACH_STADIONU.s + 2); assert.deepEqual(p.ost(), { id: 'bo1', scena: 0, frekwencja: 0, dach: 1 });
  gra.wydarzenie = 2; p.graj(DACH_STADIONU.s + 2); assert.deepEqual(p.ost(), { id: 'bo1', scena: 2, frekwencja: 0, dach: 0 });
  gra.zapelnienie = 0.8; p.graj(DACH_STADIONU.ludzie + 1); assert.ok(Math.abs(p.ost().frekwencja - 0.8) < 0.01);
  gra.wydarzenie = 1; p.graj(2 * DACH_STADIONU.s + 2 * DACH_STADIONU.ludzie + 2); assert.equal(p.ost().scena, 1); assert.equal(p.ost().dach, 0);
  gra.wydarzenie = 0; gra.zapelnienie = 0; p.graj(DACH_STADIONU.s + DACH_STADIONU.ludzie + 2); assert.deepEqual(p.ost(), { id: 'bo1', scena: 0, frekwencja: 0, dach: 1 });
  p.dziennik.forEach((w, i) => { if (i && w.scena !== p.dziennik[i - 1].scena) { assert.equal(w.dach, 1, `scena ${p.dziennik[i - 1].scena} → ${w.scena} przy otwartym dachu`); assert.ok(w.frekwencja < 0.03); } });
  for (let i = 1; i < p.dziennik.length; i++) assert.ok(Math.abs(p.dziennik[i].dach - p.dziennik[i - 1].dach) < 0.02, 'dach nie skacze');
  assert.ok(p.dziennik.every((w) => w.id === 'bo1'), 'inne budowle bez zmian');
});

test('sterownik: pauza stoi, bez zmian nic nie wysyła, wczytana impreza wchodzi od razu, druk czeka otwarty, stan ręczny ma pierwszeństwo', () => {
  const gra = { wydarzenie: 1, zapelnienie: 0.6 }, p = proba(gra); p.s.krok(1 / 60, [{ id: 'bo1', rodzaj: 'stadion-maly' }]); assert.equal(p.ost().scena, 1); assert.ok(Math.abs(p.ost().frekwencja - 0.6) < 0.01);
  p.graj(3); const n = p.dziennik.length; assert.equal(p.graj(5), 0); assert.equal(p.dziennik.length, n); gra.wydarzenie = 0; assert.equal(Array.from({ length: 200 }, () => p.s.krok(0, [{ id: 'bo1', rodzaj: 'stadion-maly' }])).some(Boolean), false); assert.equal(p.dziennik.length, n, 'pauza');
  let druk = true; const q = proba({ wydarzenie: 0, zapelnienie: 0 }, undefined, () => druk); q.graj(8); assert.deepEqual(q.dziennik, [{ id: 'bo1', scena: 0, frekwencja: 0, dach: 0 }]); druk = false; q.graj(DACH_STADIONU.s + 1); assert.equal(q.ost().dach, 1);
  q.s.recznie('bo1', { scena: 'koncert', frekwencja: 1, dach: 0.5 }); q.graj(3); assert.deepEqual(q.ost(), { id: 'bo1', scena: 'koncert', frekwencja: 1, dach: 0.5 }); q.s.recznie('bo1', null); q.graj(DACH_STADIONU.s + 1); assert.deepEqual(q.ost(), { id: 'bo1', scena: 0, frekwencja: 0, dach: 1 });
});

// ---- kasyna: biegnące żarówki i bębny automatu
const pole = karta((a, b) => [vec4(ekranStadionuTn({ X: a.x.mul(b.x), Y: a.y.mul(b.y), W: b.x, H: b.y, rodzaj: a.w, scena: float(0.0), czas: a.z, s1: float(0.4), aa: vec2(b.z, b.w) }), 1), vec4(0)], ILE);
const obraz = (rodzaj, w, h, czas, px) => pole(Array.from({ length: ILE }, (_, i) => [[(i * 0.61803) % 1, (i + 0.5) / ILE, czas, rodzaj], [w, h, px / w, px / h]])).map((q) => q[0]);
const inne = (A, B, prog = 0.03) => A.filter((q, i) => [0, 1, 2].some((c) => Math.abs(q[c] - B[i][c]) > prog)).length / ILE, sr = (L) => L.reduce((s, q) => s + jasno(q), 0) / L.length;
test('kasyna: żarówki biegną, a z daleka zostaje równa poświata o podobnej jasności', () => {
  for (const [w, h] of [[60, 0.7], [90, 0.6], [48, 3.2]]) {
    const a = obraz(POLE.zarowki, w, h, 3.0, 0.01), b = obraz(POLE.zarowki, w, h, 3.4, 0.01), d = obraz(POLE.zarowki, w, h, 3.0, 3);
    for (const L of [a, b, d]) for (const q of L) for (const c of q.slice(0, 3)) assert.ok(Number.isFinite(c) && c >= 0 && c < 2.2, `${q}`);
    assert.ok(inne(a, b) > 0.15, 'światło stoi'); assert.ok(sr(d) / sr(a) > 0.5 && sr(d) / sr(a) < 2, `z bliska ${sr(a)}, z daleka ${sr(d)}`);
  }
});
test('kasyna: bębny kręcą się na początku cyklu, a potem stoją ze znakami', () => {
  const od = KASYNA_TN.cykl * (12 - 0.4 * 7), kreci = [obraz(POLE.bebny, 24, 5, od + 0.3, 0.01), obraz(POLE.bebny, 24, 5, od + 0.5, 0.01)], stoi = [obraz(POLE.bebny, 24, 5, od + 3.6, 0.01), obraz(POLE.bebny, 24, 5, od + 4.1, 0.01)];
  for (const L of [...kreci, ...stoi]) for (const q of L) for (const c of q.slice(0, 3)) assert.ok(Number.isFinite(c) && c >= 0 && c < 2.2, `${q}`);
  assert.ok(inne(...kreci) > 0.12, 'bębny stoją od początku'); assert.ok(inne(...stoi) < 0.02, 'bębny dalej jadą'); assert.ok(Math.max(...stoi[0].map(jasno)) > 0.25, 'widać znaki');
});
