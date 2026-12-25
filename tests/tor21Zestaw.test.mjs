// Zestaw modeli toru szybkiego ruchu (assets/terra-nova/tor21): komplet przęseł, budżety poziomów, kody powierzchni, zdrowe siatki,
// styki szyn i zgodność poziomów. Pliki robią scripts/blender/tor21/eksport_gry.py i scripts/tor21-gry.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { KRATA, ZESTAW, jasnosc, kodSzkla, drugaStrona } from '../scripts/tor21-gry.mjs';
import { pomiar, wczytajCzesc } from '../scripts/tor21-podglad.mjs';
import { KOTWICE_TORU, PRZESLO_RAMPY, STATKI_TORU, modulToru, odcinekToru } from '../src/game/tor21/trasa21.js';

const Z = JSON.parse(fs.readFileSync(path.join(ZESTAW, 'tor21.json'), 'utf8')), ids = Object.keys(Z.czesci);
const siatki = async (id) => wczytajCzesc(ZESTAW, id);
/** Przęsło bez dodatkowych pasów: to samo, co stoi bez rozjazdów. Reszta (`obwod`) ma własny budżet. */
const glowne = (n) => Z.przesla[n].filter((id) => !Z.czesci[id]?.obwod), dodatkowe = (n) => Z.przesla[n].filter((id) => Z.czesci[id]?.obwod);
/** Wszystkie siatki, do których odwołuje się opis części. */
const wpisy = (c) => [...c.poziomy, ...(c.szklo ?? []), ...(c.ekrany ?? []), ...(c.fala ? [c.fala] : []), ...(c.para ? [c.para] : [])];
// słownik kodów z kontraktu wymiarów; 0,28 i 0,70 zajmuje logika ringu
const KODY = [0, .06, .11, .17, .23, .35, .47, .471, .472, .473, .474, .61, .81, .85, .88, .89, .925, 1];

test('Tor 21, zestaw: czoła miast mają po cztery części w trzech poziomach, łunę lamp i ekrany czytane od strony toru; razem do 25 MB', async () => {
  assert.deepEqual(Object.entries(Z.czola).map(([k, q]) => [k, q.przeslo, q.czesci.length]), [['brama', 160, 4], ['klif', 858, 4]]);
  let bajty = 0; const ekrany = new Set();
  for (const [nazwa, q] of Object.entries(Z.czola)) {
    const suma = [0, 0, 0], pud = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
    for (const id of q.czesci) {
      const c = Z.czesci[id], S = await siatki(id); bajty += fs.statSync(path.join(ZESTAW, `${id}.glb`)).size; c.poziomy.forEach((p, i) => { suma[i] += p.trojkaty; }); for (let k = 0; k < 3; k++) { pud[k] = Math.min(pud[k], c.poziomy[0].prostokat[k]); pud[k + 3] = Math.max(pud[k + 3], c.poziomy[0].prostokat[k + 3]); }
      for (const p of c.poziomy) { const uv = S[p.siatka].uv; let jasne = 0; for (let i = 0; i < uv.length; i += 2) { assert.ok(uv[i] >= 0 && uv[i] <= 1); if (uv[i] > .01) jasne++; } assert.ok(jasne > uv.length * .02, `${id} ${p.siatka}: łuna`); }
      // ekran: licem ku torowi, U rośnie w prawo dla patrzącego z toru (Brama patrzy na +X, Klif na −X)
      for (const e of c.ekrany ?? []) { const g = S[e.siatka], w = nazwa === 'brama' ? 1 : -1; ekrany.add(e.nazwa); for (let i = 0; i < g.nor.length; i += 3) assert.ok(g.nor[i] * w > .7, e.nazwa); let a = 0, b = 0; for (let i = 1; i < g.pos.length / 3; i++) { a += (g.uv[i * 2] - g.uv[0]) * (g.pos[i * 3 + 1] - g.pos[1]) * w; b++; } assert.ok(b && a > 0, `${e.nazwa}: kierunek czytania`); }
    }
    assert.ok(suma[0] > 3e5 && suma[0] < 4.2e5 && suma[1] <= 56000 && suma[2] <= 4600, `${nazwa}: ${suma}`); assert.ok(pud[1] < -22000 && pud[4] > 11800 && pud[5] > 12200 && pud[2] < -2000, `${nazwa}: ${pud}`);
  }
  assert.ok(bajty < 25 * 1048576, `${(bajty / 1048576).toFixed(1)} MB`); assert.equal(ekrany.size, 9);
});

test('Tor 21, zestaw: wyrzutnia i zejście (przęsła 157–191) mają pasy boczne, opadającą szynę główną i domy na tarasach', () => {
  for (let n = 157; n < 192; n++) {
    const l = Z.przesla[n]; assert.equal(l[0], 'szyny-zejscie-boczne'); assert.equal(l.includes('szyny-zejscie'), n > 157, `przęsło ${n}`); for (const id of l) assert.ok(Z.czesci[id], `przęsło ${n}: nie ma części ${id}`);
    if (n < 160) continue; assert.equal(l.filter((id) => /sierpy|widelki/.test(id)).length, 1); assert.equal(l.filter((id) => /-dno-/.test(id)).length, 1);
  }
  assert.equal(Z.przesla[160].filter((id) => id.endsWith('przy-bramie')).length, 4, 'przęsło za Bramą jest docięte do jej kamienia'); assert.equal(Z.wysokosci[160]['zejscie-przystan-przy-bramie'], 2310); assert.equal(Z.wysokosci[158]['wyrzutnia-jarzma'], 3600);
});

test('Tor 21, zestaw: przęsła 192–1039 mają szyny i otoczenie z tego samego modułu, co trasa', () => {
  assert.equal(Z.wersja, 1); assert.ok(Math.abs(Z.przeslo - 1891.958) < .001);
  assert.equal(Z.pierwsze, 157); assert.equal(Z.koniec, 1040); assert.equal(Object.keys(Z.przesla).length, 1040 - 157);
  for (let n = 192; n < 1040; n++) {
    const lista = glowne(n); assert.ok(lista?.length >= 2, `przęsło ${n}`);
    for (const id of lista) assert.ok(Z.czesci[id], `przęsło ${n}: nie ma części ${id}`);
    const szyny = lista.filter((id) => Z.czesci[id].rodzaj === 'szyny'); assert.deepEqual(szyny, [n < 858 ? 'szyny-odkryte' : n < PRZESLO_RAMPY ? 'szyny-tunel' : 'szyny-boczne'], `przęsło ${n}`);
    const zwykle = lista.filter((id) => !szyny.includes(id) && !(Z.zamkniecia[n] ?? []).includes(id)); assert.equal(zwykle.length, 1); assert.equal(Z.czesci[zwykle[0]].modul, modulToru(n), `przęsło ${n}`);
    const r = Z.czesci[zwykle[0]].rodzaj; assert.equal(r === 'tunel', !!odcinekToru(n)[4] && n < PRZESLO_RAMPY); assert.equal(r === 'rampa', n >= PRZESLO_RAMPY);
  }
  for (const n of [239, 397, 509, 746]) assert.equal(Z.czesci[Z.przesla[n][1]].modul, KOTWICE_TORU[n]);
  assert.deepEqual(Object.keys(Z.zamkniecia).map(Number), [238, 398, 508, 747, 973]);
  // odmiany z obrazów, które widział użytkownik: tarasy w środku kadru tor_grzbiet, ucho igły co piąte przęsło, studnia przy 969
  assert.equal(Z.przesla[214][1], 'grzbiet-tarasy'); assert.equal(Z.przesla[532][1], 'struna-ucho'); assert.equal(Z.przesla[969][1], 'tunel-struna-studnia');
});

test('Tor 21, zestaw: budżety trójkątów przęseł, platform i rampy z kontraktu', () => {
  const suma = (lista, p) => lista.reduce((s, id) => s + (Z.czesci[id].poziomy[p]?.trojkaty ?? 0) + (p < 2 ? Z.czesci[id].szklo?.[p].trojkaty ?? 0 : 0) + (Z.czesci[id].ekrany ?? []).reduce((q, e) => q + e.trojkaty, 0), 0);
  const LIMIT = { przeslo: [60000, 6000, 300], wyroznione: [90000, 8000, 400], tunel: [40000, 5000, 300], rampa: [40000, 5000, 300] };
  // pasy od planety: szyny i to, co je niesie, razem jak jedno przęsło otoczenia
  for (const n of Object.keys(Z.przesla)) { const l = dodatkowe(n), lim = l.some((id) => id.startsWith('powrot-portal')) ? [45000, 9500, 900] : l.some((id) => id.startsWith('znak-')) ? [52000, 16500, 1000] : [45000, 8500, 700]; for (let p = 0; p < 3; p++) assert.ok(suma(l, p) <= lim[p], `przęsło ${n}, dodatkowe pasy, poziom ${p}: ${suma(l, p)}`); }
  for (const n of Object.keys(Z.przesla)) {
    const lista = glowne(n);
    // zejście: uproszczone poziomy całego przęsła wozi jego konstrukcja, reszta części ma tylko pełny; wyrzutnia stoi dwa razy
    if (n < 192) { assert.ok(suma(lista, 0) < 95000 && suma(lista, 1) < 13500 && suma(lista, 2) < 1050, `przęsło ${n}: ${[0, 1, 2].map((p) => suma(lista, p))}`); if (n > 159) assert.equal(lista.filter((id) => Z.czesci[id].rodzaj !== 'szyny' && Z.czesci[id].poziomy.length > 1).length, 1, `przęsło ${n}`); continue; }
    // przęsło z zamknięciem przy kotwicy liczy się jak wyróżnione
    const r = Z.zamkniecia[n] ? 'wyroznione' : Z.czesci[lista[1]].rodzaj; for (let p = 0; p < 3; p++) assert.ok(suma(lista, p) <= LIMIT[r][p], `przęsło ${n} (${r}), poziom ${p}: ${suma(lista, p)}`);
  }
  for (const id of ids.filter((q) => Z.czesci[q].rodzaj === 'platforma')) (/^platforma-(atlas|frachtowiec|pancernik|aquila)/.test(id) ? [120000, 12000, 1000] : [40000, 4000, 300]).forEach((lim, p) => assert.ok(Z.czesci[id].poziomy[p].trojkaty <= lim, `${id} ${p}`));
  const rampa = Z.rampa.elementy.reduce((s, e) => { Z.czesci[e.czesc].poziomy.forEach((p, i) => { s[i] += p.trojkaty; }); return s; }, [0, 0, 0]);
  assert.ok(rampa[0] < 60000, `rampa ${rampa}`);
  for (const id of ids) { const t = Z.czesci[id].poziomy.map((p) => p.trojkaty); assert.ok(t.length === 1 || /^zejscie-/.test(id) || t[0] + 2 * (Z.czesci[id].drzewa?.[1] ?? 0) >= t[1] && t[1] >= t[2] && t[2] > 0, id); }
});

test('Tor 21, zestaw: siatki bez NaN, normalne jednostkowe, indeksy w zakresie, kody ze słownika, pozycje na wspólnej kracie', async () => {
  for (const id of ids) {
    const S = await siatki(id), c = Z.czesci[id];
    for (const w of wpisy(c)) {
      const g = S[w.siatka], gdzie = `${id}/${w.siatka}`; assert.ok(g, gdzie); assert.equal(g.idx.length / 3, w.trojkaty, gdzie);
      const n = g.pos.length / 3; let zle = 0, dl = 0, krata = 0; const kody = new Set(), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      for (let i = 0; i < n; i++) {
        for (let k = 0; k < 3; k++) { const v = g.pos[i * 3 + k]; if (!Number.isFinite(v) || !Number.isFinite(g.nor[i * 3 + k]) || !Number.isFinite(g.kol[i * 4 + k])) zle++; krata = Math.max(krata, Math.abs(v * KRATA - Math.round(v * KRATA))); lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); }
        dl = Math.max(dl, Math.abs(Math.hypot(g.nor[i * 3], g.nor[i * 3 + 1], g.nor[i * 3 + 2]) - 1)); kody.add(Math.round(g.kol[i * 4 + 3] * 1000) / 1000);
      }
      assert.equal(zle, 0, `${gdzie}: NaN`); assert.ok(dl < .004, `${gdzie}: normalna ${dl}`); assert.equal(krata, 0, `${gdzie}: poza kratą`);
      for (const i of g.idx) if (i >= n) assert.fail(`${gdzie}: indeks ${i}`);
      [...lo, ...hi].forEach((v, k) => assert.ok(Math.abs(v - w.prostokat[k]) < .02, `${gdzie}: prostokąt`));
      if (/^(poziom|szklo|ekran)/.test(w.siatka)) for (const k of kody) assert.ok(KODY.some((q) => Math.abs(q - k) < .0011), `${gdzie}: kod ${k}`);
      for (const k of kody) assert.equal(kodSzkla(k), w.siatka.startsWith('szklo') || w.siatka.startsWith('para') && kodSzkla(k), `${gdzie}: szyba poza siatką szkła (${k})`);
    }
    assert.equal(Object.keys(S).length, wpisy(c).length, `${id}: siatki poza opisem`);
  }
});

test('Tor 21, zestaw: szyny mają na obu końcach ten sam przekrój, a w tunelu ten sam wierzch', async () => {
  const przekroj = (g, x, od = -Infinity) => { const s = new Set(); for (let i = 0; i < g.pos.length; i += 3) if (g.pos[i] === x && g.pos[i + 2] >= od) s.add(`${g.pos[i + 1]},${g.pos[i + 2]}`); return s; };
  const O = await siatki('szyny-odkryte'), T = await siatki('szyny-tunel'), B = await siatki('szyny-boczne'), R = await siatki('szyny-rampa');
  for (const p of ['poziom0', 'poziom1', 'poziom2', 'fala']) {
    for (const S of [O, T, B]) { const a = przekroj(S[p], -946), b = przekroj(S[p], 946); assert.ok(a.size >= 20, `${p}: ${a.size}`); assert.deepEqual([...a].sort(), [...b].sort()); }
    assert.deepEqual([...przekroj(R[p], -236.5)].sort(), [...przekroj(R[p], 236.5)].sort());
    if (p === 'poziom2') continue;
    // wierzch kling (powyżej ich spodu) jest wspólny dla odkrytego toru i tunelu
    const a = przekroj(O[p], 946, -590), b = przekroj(T[p], 946, -590); for (const q of a) assert.ok(b.has(q), `${p}: w tunelu brak ${q}`);
  }
  // poziom 1 to dokładny przekrój: każdy jego punkt leży na przekroju pełnych szyn (cewki i przewody mają własne pasy)
  const pelny = przekroj(O.poziom0, 946), wspolne = [...przekroj(O.poziom1, 946)].filter((q) => pelny.has(q)).length; assert.ok(wspolne > 90, `wspólnych punktów ${wspolne}`);
});

test('Tor 21, zestaw: maska cewek, ekrany i szkło', async () => {
  for (const [id, pary] of [['szyny-odkryte', 72], ['szyny-tunel', 40], ['szyny-boczne', 40], ['szyny-rampa', 40]]) {
    const c = Z.czesci[id], g = (await siatki(id)).fala; assert.ok(Math.abs(c.podzialka - 1892 / pary) < 1e-6); assert.ok(Math.abs(c.dlugosc / c.podzialka % 1) < 1e-6, `${id}: niecała liczba cewek`);
    for (let i = 0; i < g.kol.length; i += 4) { const [m, wyp, pas, rodzaj] = g.kol.slice(i, i + 4); assert.ok(m > .1 && m <= 1.0001 && (wyp > .999 || Math.abs(wyp - .592) < 1e-3 || Math.abs(wyp - .629) < 1e-3)); assert.ok([0, .5, 1].some((q) => Math.abs(q - pas) < 1e-3)); assert.equal(rodzaj, 0); }
  }
  assert.ok(Z.fala.moc.atlas.przod === 1900 && Z.fala.moc.mala.tyl === 640 && Z.fala.koniec === 2.9);
  let ekranow = 0;
  for (const id of ids.filter((q) => !Z.czesci[q].czolo)) for (const e of Z.czesci[id].ekrany ?? []) {
    const g = (await siatki(id))[e.siatka]; ekranow++; assert.equal(e.trojkaty, 2); let u0 = Infinity, u1 = -Infinity;
    for (let i = 0; i < g.pos.length / 3; i++) {
      const y = g.pos[i * 3 + 1], v = g.uv[i * 2 + 1]; assert.equal(Math.sign(y), e.strona); assert.ok(g.nor[i * 3 + 1] * e.strona < 0, `${id}: ekran licem od toru`); assert.ok(Math.abs(v - Math.round(v)) < 1e-4);
      assert.equal(Math.round(v), g.pos[i * 3 + 2] > (e.prostokat[2] + e.prostokat[5]) / 2 ? 1 : 0, `${id}: V`); assert.ok(Math.abs(g.uv[i * 2] - e.strona * g.pos[i * 3]) < .1, `${id}: U w metrach`); u0 = Math.min(u0, g.uv[i * 2]); u1 = Math.max(u1, g.uv[i * 2]);
    }
    assert.ok(Math.abs(e.u[0] - u0) < .1 && Math.abs(e.u[1] - u1) < .1);
  }
  assert.ok(ekranow >= 9, `ekranów ${ekranow}`);
  for (const id of ['grzbiet-oranzerie', 'grzbiet-tarasy', 'akwedukt-przeslo', 'tunel-struna-studnia', 'tunel-akwedukt-studnia']) assert.equal(Z.czesci[id].szklo?.length, 2, id);
});

test('Tor 21, zestaw: platformy mieszczą się w skrajniach, rampa ma wszystkie części', () => {
  const pud = (id) => Z.czesci[id].poziomy[0].prostokat;
  const [x0, y0, z0, x1, y1, z1] = pud('platforma-atlas'); assert.ok(x0 > -950 && x1 < 950 && y0 > -450 && y1 < 450 && z0 >= -450 && z1 <= 120);
  for (const s of STATKI_TORU) {
    assert.ok(Z.statki[s].nad_osia !== undefined);
    for (const [id, kier] of [[`platforma-${s}`, 1], [`platforma-${s}-pod-prad`, -1]]) { const p = pud(id); assert.equal(Z.czesci[id].kierunek, kier); assert.ok(p[0] > -320 && p[3] < 320 && p[1] >= -300 && p[4] <= 300 && p[2] >= -250 && p[5] <= 300, `${id}: ${p}`); }
  }
  assert.equal(Z.statki.atlas.nad_osia, 0);
  const el = Z.rampa.elementy; assert.ok(Math.abs(Z.rampa.dlugosc - 13835.6) < 1); assert.equal(el.filter((e) => e.czesc === 'szyny-rampa').length, 29); assert.equal(el.filter((e) => e.czesc === 'rampa-obudowa').length, 29);
  for (const e of el) { assert.ok(Z.czesci[e.czesc], e.czesc); assert.ok(e.rama === 'os' || e.rama === 'pas'); assert.ok(e.x >= 0 && e.x < 14000); }
  for (const q of ['rampa-strop', 'rampa-strop-za', 'rampa-wylot', 'rampa-podpora', 'rampa-koniec-nawy', 'rampa-czolo-poczatek', 'rampa-czolo-koniec']) assert.ok(el.some((e) => e.czesc === q), q);
});

test('Tor 21, zestaw: poziom średni ma obrys i jasność pełnego w granicy kilku procent, daleki kilkunastu', async () => {
  const lum = (s) => s[0] * .2126 + s[1] * .7152 + s[2] * .0722;
  for (const [id, daleki] of [['szyny-odkryte', .12], ['struna-ucho', .3], ['grzbiet-tarasy', .4], ['akwedukt-przeslo', .4], ['tunel-struna-przeslo', .3], ['platforma-atlas', .2]]) {
    const S = await siatki(id), p = Z.czesci[id].poziomy[0].prostokat, M = [0, 1, 2].map((k) => pomiar(S[`poziom${k}`], p, 128));
    const roz = (k, f) => M[0].map((s, i) => f(M[k][i]) / f(s) - 1), sr = (a) => a.reduce((s, v) => s + v, 0) / a.length;
    assert.ok(Math.abs(sr(roz(1, lum))) < .08, `${id}: jasność poziomu 1 ${sr(roz(1, lum))}`); assert.ok(Math.max(...roz(1, (s) => s[3]).map(Math.abs)) < .05, `${id}: obrys poziomu 1`);
    assert.ok(Math.abs(sr(roz(2, lum))) < daleki, `${id}: jasność poziomu 2 ${sr(roz(2, lum))}`); assert.ok(Math.abs(sr(roz(2, (s) => s[3]))) < daleki, `${id}: obrys poziomu 2 ${sr(roz(2, (s) => s[3]))}`);
  }
  assert.ok(jasnosc(.5, .81, 0, .5, 0) > jasnosc(.5, 0, 0, .5, 0));
});

test('Tor 21, zestaw: rozmiar plików i nic poza opisem', () => {
  // części lewej strony ringu (`lewa`) mają własny opis i własny test (`tor21Lewa`), dzisiejszy tor ich nie wczytuje
  const lewa = new Set([Z.lewa?.drzewa, ...Object.values(Z.lewa?.czesci ?? {}).map((c) => c.poziomy[0].plik)]), pliki = fs.readdirSync(ZESTAW).filter((f) => !lewa.has(f)), znane = new Set(['tor21.json', 'drzewa.bin', ...ids.flatMap((id) => Z.czesci[id].poziomy.map((p) => p.plik))]); assert.deepEqual(pliki.filter((f) => !znane.has(f)), []);
  const waga = (l) => l.reduce((s, f) => s + fs.statSync(path.join(ZESTAW, f)).size, 0) / 1048576, mb = waga(pliki), bez = waga(pliki.filter((f) => !Z.czesci[f.replace('.glb', '')]?.obwod));
  assert.ok(bez < 60 && mb < 75, `${bez} MB bez rozjazdów, ${mb} MB razem`);
});

test('Tor 21, eksport: druga strona powstaje dla arkusza, a zamknięta bryła zostaje bez zmian', () => {
  const zloz = (scianki) => { const p = [], nor = []; for (const [a, b, c, d] of scianki) { const e = [0, 1, 2].map((k) => b[k] - a[k]), f = [0, 1, 2].map((k) => d[k] - a[k]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...n); for (const v of [a, b, c, a, c, d]) { p.push(...v); nor.push(...n.map((q) => q / l)); } } const n = p.length / 3; return { n, p: Float32Array.from(p), nor: Float32Array.from(nor), kol: new Float32Array(n * 4).fill(.5), uv: null }; };
  const P = (i) => [i & 1 ? 40 : 0, i & 2 ? 40 : 0, i & 4 ? 40 : 0], kostka = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]].map((s) => s.map(P)), arkusz = [[[100, 0, 10], [140, 0, 10], [140, 40, 10], [100, 40, 10]]];
  const K = zloz(kostka); assert.equal(drugaStrona(K), K);
  const w = drugaStrona(zloz([...kostka, ...arkusz])); assert.equal(w.plecy, 2); assert.equal(w.n, 36 + 12); assert.ok(w.nor[42 * 3 + 2] === -1 && w.p[42 * 3 + 2] < 10);
});
