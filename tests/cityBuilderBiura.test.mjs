// Biura Terra Novy w city builderze: katalog, układ strefy na czterech poziomach (droga prosta i łuk), stare zapisy, osiedla z drogami.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { KATALOG_BUDOWY, GLEBOKIE_BIUR_TN as G, PIERZEJE_BIUR_TN as PZ, PROGRAMY_BIUR_TN as PR, OSIEDLE_BIUR_TN as OS, ZESTAWY_STREF, ZABUDOWA_DOMYSLNA, REZYDENCJE_TN, rezydencjaNaDzialke, wariantBudynku } from '../src/game/cityBuilder/katalogBudowy.js';
import { zabudujStrefeBudowy } from '../src/game/cityBuilder/zabudowaBudowy.js';
import { utworzMiasto, wykonaj, zapiszMiasto, wczytajMiasto } from '../src/game/cityBuilder/miastoBudowy.js';
import { lancuchRzutu } from '../src/game/cityPlan/giecieBudynkow.js';
import { WYPELNIENIA } from '../src/game/cityPlan/wypelnienia.js';
import { podlogaBudynku } from '../src/game/cityBuilder/podlogaBudynku.js';
import { WYS_WYPELNIEN } from '../src/game/cityBuilder/osiedleGrunt.js';
import { TARASY } from '../src/game/cityBuilder/tarasyOsiedla.js';

const O = 26, STYL = 'terranova-biura', KLASY = { 1: 'dojazd', 2: 'ulica', 3: 'aleja', 4: 'arteria' };
const pole = (l) => l.reduce((s, b) => s + b.dl * b.gl, 0);
/** Miasto z jedną drogą i strefą biurową po obu stronach. */
function miasto(klasa, { zabudowa = null, luk = false, dl = 520 } = {}) {
  const m = utworzMiasto({ ziarno: 417, ...(zabudowa ? { zabudowa } : {}) }), w = m.stan.wezly.find((q) => q.wylot === 'E'), A = [w.x, w.y], B = luk ? [w.x + dl, w.y - dl * 0.55] : [w.x + dl, w.y];
  const r = wykonaj(m, luk ? { typ: 'droga', ksztalt: 'luk', klasa, punkty: [A, [w.x + dl * 0.6, w.y], B] } : { typ: 'droga', ksztalt: 'prosta', klasa, punkty: [A, B] });
  assert.ok(r.ok, r.blad);
  for (const s of [1, -1]) wykonaj(m, { typ: 'wylej', x: w.x + dl * (luk ? 0.45 : 0.5), y: w.y + 52 * s - (luk ? dl * 0.1 : 0), strefa: 'biurowa' });
  return m;
}
/** Rogi prostokąta działki (bez gięcia). */
const rogi = (b) => { const c = Math.cos(b.obrot), s = Math.sin(b.obrot); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => { const x = u * b.dl / 2, y = v * b.gl / 2; return [b.x + c * x - s * y, b.y + s * x + c * y]; }); };
function zachodza(p, q, zapas = 0.05) {
  for (const W of [p, q]) for (let i = 0; i < 4; i++) {
    const [ax, ay] = W[i], [bx, by] = W[(i + 1) % 4], l = Math.hypot(bx - ax, by - ay), nx = (by - ay) / l, ny = (ax - bx) / l, r = (Z) => { const t = Z.map(([x, y]) => x * nx + y * ny); return [Math.min(...t), Math.max(...t)]; }, [a, b] = r(p), [c, d] = r(q);
    if (b - zapas <= c || d - zapas <= a) return false;
  }
  return true;
}

test('katalog biur: programy biorą typy z katalogu, na każdym poziomie jest mały budynek do dopełnienia, są oba zestawy', () => {
  for (const lv of [1, 2, 3, 4]) {
    const typy = new Set(PR[lv].flatMap((p) => [...p.front, ...p.tyl]));
    for (const k of typy) assert.ok(G[k], `${k} spoza katalogu`);
    assert.ok([...typy].some((k) => G[k].dl === 25.7 && G[k].gl === 25.7), `poziom ${lv} bez najmniejszego budynku`);
    assert.ok(OS[lv].lista.length && OS[lv].bloki.length, `poziom ${lv}: program osiedla`);
  }
  assert.deepEqual(Object.keys(ZESTAWY_STREF.biurowa).sort(), ['dawne', STYL], 'oba zestawy: nowe biura i dawne neony');
  assert.equal(ZABUDOWA_DOMYSLNA.biurowa, Object.keys(ZESTAWY_STREF.biurowa)[0] === STYL ? STYL : undefined, 'styl nowego miasta idzie za pierwszym zestawem');
  for (const e of Object.values(G)) { assert.ok(e.modele.length >= 2, `${e.klocek}: jeden wariant`); assert.ok(e.h < 250, `${e.klocek} wyższy niż umówione 250 m`); assert.ok(e.kond >= 1); }
  assert.ok(PZ.every((e) => e.gl === 25.7));
});

test('modele biur leżą w tn2 i mieszczą się w swoich działkach', (t) => {
  const kat = new URL('../dema/budynki-miasta/tn2/', import.meta.url);
  if (!existsSync(kat)) return t.skip('modele tn2 nie są w repo');
  for (const e of Object.values(G)) for (const n of e.modele) {
    const p = new URL(`${n}.json`, kat);
    if (!existsSync(p)) { t.diagnostic(`brak ${n}`); continue; }
    const j = JSON.parse(readFileSync(p, 'utf8')), r = j.rzut; if (!r) continue;
    const dl = Array.isArray(r) ? r[0] : r.dl ?? r.x1 - r.x0, gl = Array.isArray(r) ? r[1] : r.gl ?? r.y1 - r.y0;
    assert.ok(Math.abs(dl - e.dl) < 0.11 && Math.abs(gl - e.gl) < 0.11, `${n}: rzut ${dl} × ${gl}, w katalogu ${e.dl} × ${e.gl}`);
  }
});

for (const lv of [1, 2, 3, 4]) test(`poziom ${lv}, droga prosta: biura zajmują co najmniej 88% strefy i nie wchodzą na siebie`, () => {
  const m = miasto(KLASY[lv]);
  assert.ok(m.stan.strefy.length);
  for (const s of m.stan.strefy) {
    const l = zabudujStrefeBudowy({ ...s, poziom: lv }, { ziarno: 417, katalog: KATALOG_BUDOWY, styl: STYL });
    assert.ok(pole(l) >= 0.88 * s.pole, `${Math.round(100 * pole(l) / s.pole)}% strefy`);
    for (const b of l) { assert.ok(G[b.klocek], `${b.klocek} spoza biur`); assert.ok(PR[lv].some((p) => p.front.includes(b.klocek) || p.tyl.includes(b.klocek)), `${b.klocek} nie z poziomu ${lv}`); }
    const Q = l.map(rogi);
    for (let i = 0; i < Q.length; i++) for (let j = i + 1; j < Q.length; j++) assert.ok(!zachodza(Q[i], Q[j]), `${l[i].klocek} wchodzi na ${l[j].klocek}`);
  }
});

test('łuk: gięte rzędy po całej strefie wokół budynku-znaku, bez nachodzenia i bez tej samej odmiany obok siebie', () => {
  let znaki = 0;
  for (const [R, lvs] of [[190, [1, 2, 3, 4]], [280, [2, 4]], [420, [1, 3]]]) for (const lv of lvs) {
    const m = utworzMiasto({ ziarno: 417 }), w = m.stan.wezly.find((q) => q.wylot === 'S'), p = (a) => [w.x + R * (1 - Math.cos(a)), w.y - R * Math.sin(a)];
    assert.ok(wykonaj(m, { typ: 'droga', klasa: KLASY[lv], ksztalt: 'luk', punkty: [p(0), p(Math.PI / 4), p(Math.PI / 2)] }).ok);
    for (const od of [45, -45]) wykonaj(m, { typ: 'wylej', x: w.x + R - (R + od) * Math.cos(0.8), y: w.y - (R + od) * Math.sin(0.8), strefa: 'biurowa' });
    let zajete = 0, razem = 0;
    for (const s of m.stan.strefy) {
      const l = zabudujStrefeBudowy({ ...s, poziom: lv }, { ziarno: 417, katalog: KATALOG_BUDOWY, styl: STYL }), gdzie = `R ${R}, poziom ${lv}`; zajete += pole(l); razem += s.pole;
      assert.ok(l.filter((b) => b.luk).length > 0.8 * l.length, `${gdzie}: proste bloki na łuku zostawiają kliny`);
      assert.ok(pole(l) >= 0.6 * s.pole, `${gdzie}: ${Math.round(100 * pole(l) / s.pole)}% strefy`);
      if (l.some((b) => b.gl > 30)) znaki++;
      const Q = l.map((b) => (b.luk ? lancuchRzutu({ ...b, ...b.luk, gl: b.gl }, 8) : [rogi(b)])), prom = l.map((b) => Math.hypot(b.dl, b.gl) / 2 + 3);
      for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) if (Math.hypot(l[i].x - l[j].x, l[i].y - l[j].y) < prom[i] + prom[j]) assert.ok(!Q[i].some((a) => Q[j].some((b) => zachodza(a, b))), `${gdzie}: ${l[i].klocek} wchodzi na ${l[j].klocek}`);
      const ostatni = {}; for (const b of l) { const k = `${b.klocek}/${b.rzad}`; assert.notEqual(b.wariant, ostatni[k], `${gdzie}: dwa razy ta sama odmiana ${b.klocek}`); assert.ok(b.wariant < G[b.klocek].modele.length); ostatni[k] = b.wariant; }
    }
    assert.ok(zajete >= 0.75 * razem, `R ${R}, poziom ${lv}: ${Math.round(100 * zajete / razem)}% obu stref`);
  }
  assert.ok(znaki >= 12, `budynek-znak tylko w ${znaki} z 16 stref`);
});

test('rondo i proste ulice: biura stoją w prostej siatce, także przy zaokrąglonym narożu', () => {
  const m = utworzMiasto({ ziarno: 417 }), X = 27 * O, L = 16 * O;
  for (const [a, b] of [[[7 * O, 0], [X, 0]], [[X, 0], [X + L, 0]], [[X, 0], [X, L]], [[X, 0], [X, -L]]]) assert.ok(wykonaj(m, { typ: 'droga', ksztalt: 'prosta', klasa: 'ulica', punkty: [a, b] }).ok);
  assert.ok(wykonaj(m, { typ: 'rondo', x: X, y: 0, ksztalt: 'kolo' }).ok);
  for (const sx of [1, -1]) for (const sy of [1, -1]) for (const [x, y] of [[X + sx * L * 0.6, sy * 60], [X + sx * 60, sy * L * 0.6]]) wykonaj(m, { typ: 'wylej', x, y, strefa: 'biurowa' });
  const strefy = m.stan.strefy.filter((s) => s.pole > 15000); assert.ok(strefy.length >= 4);
  for (const s of strefy) for (const lv of [1, 2, 3, 4]) {
    const l = zabudujStrefeBudowy({ ...s, poziom: lv }, { ziarno: 417, katalog: KATALOG_BUDOWY, styl: STYL }), Q = l.map(rogi);
    assert.ok(l.every((b) => !b.luk), `poziom ${lv}: gięte rzędy przy prostej ulicy`);
    assert.ok(pole(l) >= 0.75 * s.pole, `poziom ${lv}: ${Math.round(100 * pole(l) / s.pole)}% z ${Math.round(s.pole)} m²`);
    for (let i = 0; i < Q.length; i++) for (let j = i + 1; j < Q.length; j++) assert.ok(!zachodza(Q[i], Q[j]), `${l[i].klocek} wchodzi na ${l[j].klocek}`);
  }
});

test('miasto z drogami osiedli bierze biura z tabeli, a dawny styl zostaje przy neonach', () => {
  for (const [styl, nowe] of [[STYL, true], [null, false]]) {
    const m = utworzMiasto({ ziarno: 417, osiedla: true, ...(styl ? { zabudowa: { biurowa: styl } } : {}) }), w = m.stan.wezly.find((q) => q.wylot === 'E');
    assert.ok(wykonaj(m, { typ: 'droga', ksztalt: 'prosta', klasa: 'ulica', punkty: [[w.x, w.y], [w.x + 520, w.y]] }).ok);
    wykonaj(m, { typ: 'wylej', x: w.x + 260, y: w.y + 52, strefa: 'biurowa' });
    assert.ok(m.stan.budynki.length); assert.equal(m.stan.budynki.every((b) => !!G[b.klocek]), nowe);
  }
});

test('stary zapis bez stylu biur zostaje przy dawnych budynkach, a zmiana zestawu działa w obie strony', () => {
  const m = miasto('ulica'), klocki = () => m.stan.budynki.map((b) => `${b.klocek}@${b.x},${b.y}`).sort(), dawne = klocki();
  assert.ok(dawne.length && m.stan.budynki.every((b) => !G[b.klocek]));
  const plik = JSON.stringify(zapiszMiasto(m)), w = wczytajMiasto(plik);
  assert.deepEqual(w.stan.budynki.map((b) => `${b.klocek}@${b.x},${b.y}`).sort(), dawne);
  assert.ok(wykonaj(m, { typ: 'zabudowa', strefa: 'biurowa', styl: STYL }).ok);
  assert.ok(m.stan.budynki.length && m.stan.budynki.every((b) => G[b.klocek]));
  const n = wczytajMiasto(JSON.stringify(zapiszMiasto(m)));
  assert.deepEqual(n.stan.budynki.map((b) => b.id), m.stan.budynki.map((b) => b.id));
  assert.ok(wykonaj(m, { typ: 'zabudowa', strefa: 'biurowa', styl: null }).ok);
  assert.deepEqual(klocki(), dawne);
});

test('rezydencja: na każdą działkę domu największa, która się mieści', () => {
  const na = (dl, gl) => rezydencjaNaDzialke({ id: 's/3', dl, gl });
  assert.match(na(29.2, 23.2).model, /^tn-rw-29x23-/); assert.match(na(37.2, 23.2).model, /^tn-rw-29x23-/); assert.match(na(49.2, 23.2).model, /^tn-rw-49x23-/); assert.match(na(77.7, 77.7).model, /^tn-rp-78x78-/);
  assert.equal(na(20, 20), null);
  for (const r of Object.values(REZYDENCJE_TN)) { assert.ok(r.wlasnyMur && r.modele.length >= 2); assert.ok(['gora', 'srodek'].includes(r.podloga)); }
});

test('sąsiednie budynki jednego typu dostają różne warianty', () => {
  const m = miasto('ulica', { zabudowa: { biurowa: STYL } }), l = m.stan.budynki.filter((b) => b.klocek === 'tn-br-52x26');
  assert.ok(l.length > 3);
  assert.equal(new Set(l.map((b) => wariantBudynku(b.id, G[b.klocek].modele.length))).size, G['tn-br-52x26'].modele.length);
});

test('osiedle z drogami: program biur wypełnia strefę i każdy budynek ma dojazd', async (t) => {
  const plik = new URL('../src/game/cityBuilder/osiedleUklad.js', import.meta.url);
  if (!existsSync(plik)) return t.skip('układ osiedli jeszcze nie w repo');
  const { zabudujOsiedle } = await import(plik), { drogiOsiedla, sasiedztwoOsiedli } = await import('../src/game/cityBuilder/drogiOsiedli.js');
  const m = utworzMiasto({ ziarno: 417 });
  for (const [a, b, c, d] of [[7, 0, 28, 0], [28, 0, 28, 13], [28, 13, 7, 13]]) wykonaj(m, { typ: 'droga', ksztalt: 'prosta', klasa: 'ulica', punkty: [[a * O, b * O], [c * O, d * O]] });
  for (const y of [3, 10]) wykonaj(m, { typ: 'wylej', strefa: 'biurowa', x: 17 * O, y: y * O });
  const p = sasiedztwoOsiedli(m.stan, m.stan.strefy); let centra = 0;
  for (const s0 of m.stan.strefy.filter((q) => q.typ === 'biurowa')) {
    const s = { ...s0, ...(p.get(s0.klucz) || {}) };
    for (const lv of [1, 2, 3, 4]) {
      const l = zabudujOsiedle(s, lv, { ziarno: 417, styl: STYL, katalog: KATALOG_BUDOWY }).map((b, i) => ({ id: String(i), ...b }));
      assert.ok(l.length && l.every((b) => G[b.klocek]), `poziom ${lv}: budynki spoza zestawu biur`);
      assert.deepEqual(drogiOsiedla(m.stan, s, l).bezDojazdu, [], `poziom ${lv}`);
      assert.ok(pole(l) > 0.45 * s.pole, `poziom ${lv}: ${Math.round(100 * pole(l) / s.pole)}%`);
      centra += l.filter((b) => b.klocek === 'tn-bn-117' || b.klocek === 'tn-bx-117').length;
    }
  }
  assert.ok(centra >= 1, 'na poziomie 4 nie stanęła ani Korona, ani Brama');
});

test('chodnik biura i galerii oraz trawnik rezydencji leżą nad gruntem: w osiedlu z drogami, na tarasie i w dawnym układzie', () => {
  const plasko = () => 0, taras = Object.assign(() => 5, { podlogi: new Map([['a', 3]]) }), dom = { id: 'a', x: 0, y: 0, obrot: 0, dl: 51.7, gl: 51.7 }, OPASKI = 0.02;          // opaski sąsiadów leżą na trzech poziomach
  // wysokość własnej działki w modelu [m]: chodnik biur i galerii, trawnik rezydencji
  for (const [m, dzialka, strefa] of [[{ klocek: 'tn-bk-52' }, 0.14, WYS_WYPELNIEN.plac.trawnik], [{ klocek: 'tn-hg-104' }, 0.14, WYS_WYPELNIEN.plac.trawnik], [{ klocek: 'lz-pz-32-w', model: 'tn-rw-29x23-d-z1' }, 0.12, WYS_WYPELNIEN.trawnik.fartuch + OPASKI]]) {
    const co = m.model || m.klocek, stoi = (podloga) => ({ ...dom, ...m, ...(m.model ? { podloga: 'gora', przedRez: { podloga } } : { podloga }) });
    for (const prog of ['ulica', 'osiedle']) {
      const z = podlogaBudynku(stoi(prog), plasko) + dzialka;
      assert.ok(z > strefa + 0.005 && z < 0.25, `${co}, próg ${prog}: działka na ${z.toFixed(3)}, grunt strefy do ${strefa.toFixed(3)}`);
      assert.ok(podlogaBudynku(stoi(prog), taras) + dzialka > 3 + TARASY.nawierzchnia + 0.02, `${co}, próg ${prog}: podłoga tarasu zakrywa działkę`);
    }
    assert.ok(podlogaBudynku(stoi(undefined), plasko) + dzialka > WYPELNIENIA.z.fartuch + OPASKI + 0.02, `${co}: w dawnym układzie opaska strefy zakrywa działkę`);
  }
  assert.equal(podlogaBudynku({ ...dom, klocek: 'lz-pz-32-w' }, plasko), 0);
});
