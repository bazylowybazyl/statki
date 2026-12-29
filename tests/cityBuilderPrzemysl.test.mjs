// City builder — PRZEMYSŁ TERRA NOVY (umowa tn-1 § 10, 2026-12-09): katalog fabryk (`GLEBOKIE_PRZEMYSLU_TN`), układ strefy
// przemysłowej (`zabudujStrefeBudowy` ze stylem `terranova-przemysl`), dawny układ bez zmian, materiał pary.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GLEBOKIE_PRZEMYSLU_TN as GP, PROGRAMY_PRZEMYSLU_TN, ZESTAWY_STREF, ZABUDOWA_DOMYSLNA, STYLE_ZABUDOWY, SIATKA } from '../src/game/cityBuilder/katalogBudowy.js';
import { utworzMiasto, wykonaj, zapiszMiasto, wczytajMiasto, strefaMiasta } from '../src/game/cityBuilder/miastoBudowy.js';
import { zabudujStrefeBudowy, linieFrontu, PRZEMYSL_TN } from '../src/game/cityBuilder/zabudowaBudowy.js';
import { prostokatWKsztalcie } from '../src/game/cityPlan/ksztalty.js';

const ok = (m, p) => { const r = wykonaj(m, p); assert.ok(r.ok, `${p.typ}: ${r.blad}`); return r; };
const wyloty = (m) => ['E', 'N', 'W', 'S'].map((b) => { const w = m.stan.wezly.find((q) => q.wylot === b); return [w.x, w.y]; });
const kopia = (m) => JSON.parse(JSON.stringify(zapiszMiasto(m)));
/** Miasto z drogami czterech klas (dojazd, ulica, aleja, arteria) i pełnymi (6 rzędów) strefami przemysłowymi przy każdej. */
function miastoPrzemyslu(zabudowa = null) {
  const m = utworzMiasto({ ziarno: 417, ...(zabudowa ? { zabudowa } : {}) });
  const [E, N, W, S] = wyloty(m);
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [N, [N[0], N[1] + 700]], klasa: 'dojazd' });
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [E, [E[0] + 1040, E[1]]], klasa: 'ulica' });
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [W, [W[0] - 1040, W[1]]], klasa: 'aleja' });
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [S, [S[0], S[1] - 900]], klasa: 'arteria' });
  for (const [x, y] of [[N[0] + 40, N[1] + 350], [E[0] + 520, E[1] - 40], [W[0] - 520, W[1] + 50], [S[0] - 60, S[1] - 450]]) ok(m, { typ: 'wylej', x, y, strefa: 'przemyslowa' });
  return m;
}
/** Czworokąt rzutu budynku. */
const rzut = (b) => {
  const c = Math.cos(b.obrot), s = Math.sin(b.obrot), hx = b.dl / 2, hy = b.gl / 2;
  return [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]].map(([x, y]) => [b.x + x * c - y * s, b.y + x * s + y * c]);
};
/** Odstęp dwóch wypukłych czworokątów (SAT: największa przerwa na osiach krawędzi; < 0 — zachodzą). */
function odstep(A, B) {
  let best = -Infinity;
  for (const W of [A, B]) for (let i = 0, j = 3; i < 4; j = i++) {
    const ex = W[i][0] - W[j][0], ey = W[i][1] - W[j][1], l = Math.hypot(ex, ey), ax = -ey / l, ay = ex / l;
    const pa = A.map(([x, y]) => x * ax + y * ay), pb = B.map(([x, y]) => x * ax + y * ay);
    best = Math.max(best, Math.min(...pa) - Math.max(...pb), Math.min(...pb) - Math.max(...pa));
  }
  return best;
}
/** Odległość punktu od łamanej. */
function odlLamanej(p, P) {
  let d = Infinity;
  for (let k = 1; k < P.length; k++) {
    const [ax, ay] = P[k - 1], [bx, by] = P[k], ex = bx - ax, ey = by - ay, l2 = ex * ex + ey * ey;
    const t = l2 ? Math.max(0, Math.min(1, ((p[0] - ax) * ex + (p[1] - ay) * ey) / l2)) : 0;
    d = Math.min(d, Math.hypot(p[0] - ax - ex * t, p[1] - ay - ey * t));
  }
  return d;
}

test('katalog przemysłu: rzuty z komórek (k × 26 − 0,3; 54,4), warianty w zestawie, programy z typów katalogu, styl i zestaw domyślny', () => {
  const ok3 = (v) => Math.abs(((v + 0.3) / SIATKA.oczko) - Math.round((v + 0.3) / SIATKA.oczko)) < 1e-9;
  for (const e of Object.values(GP)) {
    assert.ok(ok3(e.dl), `${e.klocek}: front ${e.dl} spoza siatki`);
    assert.ok(ok3(e.gl) || e.gl === 54.4, `${e.klocek}: głębokość ${e.gl}`);
    assert.ok(e.modele.length >= 1 && new Set(e.modele).size === e.modele.length);
    for (const n of e.modele) assert.match(n, /^tn-(fz|fw|fo|fh|fk)-[0-9]+x[0-9]+-[dnw]-z[0-9]+$/);
  }
  // nowy rzut 155,7 × 155,7 (6 × 6 komórek) — kombinat; mieści się w strefie 6 rzędów (156 m) z odsunięciem od frontu
  assert.deepEqual([GP['tn-fk-156'].dl, GP['tn-fk-156'].gl], [155.7, 155.7]);
  assert.ok(GP['tn-fk-156'].gl + PRZEMYSL_TN.odsuniecie <= 6 * SIATKA.oczko);
  // pięć małych fabryk w jednym rzucie (sąsiedzi różni), kolejność wielkości kombinat > huta > zakład 78 > małe
  assert.equal(GP['tn-f-52x54'].modele.length, 5);
  const w = Object.values(GP).sort((a, b) => b.wielkosc - a.wielkosc).map((e) => e.klocek);
  assert.deepEqual(w, ['tn-fk-156', 'tn-fh-104', 'tn-fz-78x54', 'tn-f-52x54']);
  for (const lv of [1, 2, 3, 4]) for (const p of PROGRAMY_PRZEMYSLU_TN[lv]) for (const k of [...p.front, ...p.tyl]) assert.ok(GP[k], `poziom ${lv}: ${k}`);
  assert.deepEqual(STYLE_ZABUDOWY.przemyslowa, ['terranova-przemysl']);
  assert.equal(Object.keys(ZESTAWY_STREF.przemyslowa)[0], 'terranova-przemysl');
  assert.equal(ZABUDOWA_DOMYSLNA.przemyslowa, 'terranova-przemysl');
  assert.equal(ZESTAWY_STREF.przemyslowa.dawne.elementy, null);
  // spis generatora (pliki GLB poza gitem — gdy są): każda budowla katalogu w spisie, rzut z JSON = rzut katalogu
  const plik = 'dema/budynki-miasta/tn2/spis-przemysl.json';
  if (fs.existsSync(plik)) {
    const spis = JSON.parse(fs.readFileSync(plik, 'utf8'));
    for (const e of Object.values(GP)) for (const n of e.modele) {
      assert.ok(spis.modele.includes(n), `${n} poza spisem`);
      assert.deepEqual(spis.opis[n].rzut, [e.dl, e.gl], `${n}: rzut`);
    }
  }
});

test('strefa przemysłowa Terra Novy: typ z poziomu drogi, front do drogi, rzut 155,7² w strefie, bez zachodzenia, sąsiedzi bez powtórzeń pliku', () => {
  const m = miastoPrzemyslu({ przemyslowa: 'terranova-przemysl' });
  const st = m.stan;
  const strefy = st.strefy.filter((s) => s.typ === 'przemyslowa');
  assert.deepEqual(strefy.map((s) => s.poziom).sort(), [1, 2, 3, 4]);
  for (const s of strefy) {
    assert.ok(s.klucz.endsWith('#terranova-przemysl'));
    const S = strefaMiasta(m, s.klucz).strefa;
    const bb = st.budynki.filter((b) => b.strefa === s.klucz);
    const typy = new Set(bb.map((b) => GP[b.klocek]?.typ ?? b.klocek));
    assert.ok(bb.length >= 4 && bb.every((b) => GP[b.klocek]), `poziom ${s.poziom}: ${[...typy]}`);
    // zagęszczenie z poziomu: 1 — same małe, 2 — huta bez kombinatu, 3–4 — kombinat
    if (s.poziom === 1) assert.deepEqual([...typy].filter((t) => t === 'fh' || t === 'fk'), []);
    if (s.poziom === 2) { assert.ok(typy.has('fh')); assert.ok(!typy.has('fk')); }
    if (s.poziom >= 3) assert.ok(typy.has('fk'), `poziom ${s.poziom}: brak kombinatu`);
    // pokrycie rośnie z poziomem (małe fabryki zostawiają plac z tyłu strefy)
    const pokrycie = bb.reduce((a, b) => a + b.dl * b.gl, 0) / S.pole;
    assert.ok(pokrycie > (s.poziom === 1 ? 0.5 : 0.7), `poziom ${s.poziom}: pokrycie ${pokrycie.toFixed(2)}`);
    const linie = linieFrontu(S).map((R) => R.P);
    const Q = bb.map(rzut);
    let frontem = 0, bokiem = 0;
    for (let i = 0; i < bb.length; i++) {
      const b = bb[i];
      // w strefie (rzut kombinatu 155,7 m w strefie 156 m), bez gięcia
      assert.ok(prostokatWKsztalcie(S.ksztalt, b.x, b.y, b.obrot, b.dl, b.gl, 0), `${b.id} poza strefą`);
      assert.equal(b.luk, undefined);
      assert.ok(Number.isInteger(b.wariant) && b.wariant >= 0 && b.wariant < GP[b.klocek].modele.length);
      // rząd frontowy: lico frontu (−Y modelu: bramy, biuro) przy linii frontu — środek krawędzi frontu ≤ 1 m od drogi
      // (w pełnej strefie bez obrotu; obrócona mała fabryka — bok −X modelu przy drodze, brama z boku)
      if (b.rola === 'dzialka') {
        const c = Math.cos(b.obrot), sn = Math.sin(b.obrot);
        const front = [b.x + sn * b.gl / 2, b.y - c * b.gl / 2], bok = [b.x - c * b.dl / 2, b.y - sn * b.dl / 2];
        const dF = Math.min(...linie.map((P) => odlLamanej(front, P))), dB = Math.min(...linie.map((P) => odlLamanej(bok, P)));
        assert.ok(dF <= 1 || (b.klocek === 'tn-f-52x54' && dB <= 1), `${b.id}: front ${dF.toFixed(2)} m od drogi`);
        if (dF <= 1) frontem++; else bokiem++;
      }
      for (let j = i + 1; j < bb.length; j++) {
        const o = odstep(Q[i], Q[j]);
        assert.ok(o >= PRZEMYSL_TN.test - 1e-6, `${bb[i].id} i ${bb[j].id} zachodzą na siebie (${o.toFixed(2)})`);
        // sąsiednie działki tego samego miejsca — różne pliki (każde miejsce ma ≥ 3 warianty)
        if (o <= PRZEMYSL_TN.sasiad && bb[i].klocek === bb[j].klocek) assert.notEqual(bb[i].wariant, bb[j].wariant, `${bb[i].id} i ${bb[j].id}: ten sam plik obok siebie`);
      }
    }
    assert.ok(frontem >= 2 && bokiem === 0, `poziom ${s.poziom}: frontem ${frontem}, bokiem ${bokiem} (pełna strefa — wszystkie frontem)`);
    if (s.poziom >= 3) for (const b of bb.filter((x) => x.klocek === 'tn-fk-156')) { assert.equal(b.dl, 155.7); assert.equal(b.gl, 155.7); }
  }
  // zapis i wczytanie: styl i układ (z wariantami) bez zmian
  const m2 = wczytajMiasto(zapiszMiasto(m));
  assert.deepEqual(m2.stan.zabudowa, st.zabudowa);
  assert.equal(JSON.stringify(zapiszMiasto(m2).budynki), JSON.stringify(zapiszMiasto(m).budynki));
});

test('strefa przemysłowa Terra Novy: płytka strefa — mniejsze typy (2 rzędy: mała fabryka obrócona), głębokość decyduje o hucie i kombinacie', () => {
  const m = utworzMiasto({ ziarno: 417, zabudowa: { przemyslowa: 'terranova-przemysl' } });
  const [E] = wyloty(m);
  ok(m, { typ: 'droga', ksztalt: 'prosta', punkty: [E, [E[0] + 1040, E[1]]], klasa: 'aleja' });
  // aleja: chodnik 30 m od osi; prostokąty 2, 3 i 4 rzędów komórek
  const glebokosc = {};
  for (const [y1, x0] of [[-75, 300], [-100, 560], [-130, 800]]) ok(m, { typ: 'prostokat', x0: E[0] + x0, y0: E[1] - 35, x1: E[0] + x0 + 200, y1: E[1] + y1, strefa: 'przemyslowa' });
  for (const s of m.stan.strefy) {
    const S = strefaMiasta(m, s.klucz).strefa;
    const bb = m.stan.budynki.filter((b) => b.strefa === s.klucz);
    const ys = S.ksztalt.p.map((p) => p[1]);
    glebokosc[s.klucz] = Math.max(...ys) - Math.min(...ys);
    for (const b of bb) {
      const e = GP[b.klocek];
      // typ mieści się w głębokości strefy (wzdłuż osi y świata — droga wzdłuż x)
      const g = Math.abs(Math.cos(b.obrot)) > 0.5 ? b.gl : b.dl;
      assert.ok(g <= glebokosc[s.klucz] + 1e-6, `${b.klocek} (${g} m) w strefie ${glebokosc[s.klucz]} m`);
      if (glebokosc[s.klucz] < 54.4) { assert.equal(b.klocek, 'tn-f-52x54'); assert.ok(Math.abs(Math.cos(b.obrot)) < 1e-4, 'mała fabryka obrócona o 90°'); }
      if (glebokosc[s.klucz] < 103.7) assert.ok(e.wielkosc <= 2, `${b.klocek} w płytkiej strefie`);
    }
    assert.ok(bb.length >= 2, `strefa ${glebokosc[s.klucz]} m bez fabryk`);
  }
  assert.ok(Object.values(glebokosc).some((g) => g < 54.4), 'brak strefy dwóch rzędów');
});

test('przemysł: dawny układ (place składowe) bit w bit — zmiana stylu i cofnięcie, powrót polecenie styl null', () => {
  const m = miastoPrzemyslu();
  const przed = kopia(m);
  assert.equal(przed.zabudowa, undefined);
  assert.ok(przed.budynki.some((b) => b.klocek.startsWith('kwartal-zlom-')));
  const r = ok(m, { typ: 'zabudowa', strefa: 'przemyslowa', styl: 'terranova-przemysl' });
  assert.equal(r.zmiany.strefy.usuniete.length, przed.strefy.filter((s) => s.typ === 'przemyslowa').length);
  assert.ok(m.stan.budynki.every((b) => GP[b.klocek]));
  ok(m, { typ: 'cofnij' });
  assert.deepEqual(kopia(m), przed);
  ok(m, { typ: 'zabudowa', strefa: 'przemyslowa', styl: 'terranova-przemysl' });
  ok(m, { typ: 'zabudowa', strefa: 'przemyslowa', styl: null });
  assert.equal(JSON.stringify(kopia(m).budynki), JSON.stringify(przed.budynki));
  // dawne place: bez pola `wariant` (zapis jak dotąd)
  assert.ok(kopia(m).budynki.every((b) => !('wariant' in b)));
  // zabudowa strefy bez stylu = ten sam wynik co dotąd (zabudujStrefeBudowy bez stylu)
  for (const s of m.stan.strefy) {
    const S = strefaMiasta(m, s.klucz).strefa;
    const lista = zabudujStrefeBudowy(S, { ziarno: m.stan.ziarno, katalog: m.katalog });
    assert.deepEqual(lista.map((b) => b.klocek), m.stan.budynki.filter((b) => b.strefa === s.klucz).map((b) => b.klocek));
  }
});

test('materiał pary (rola 25): przezroczysty, bez zapisu głębi i cienia, jeden graf; WGSL bez NaN i odwróconych smoothstep', async () => {
  globalThis.window = globalThis.window || {};
  const THREE = await import('three/webgpu');
  const { uniform } = await import('three/tsl');
  const { materialTnPara, materialTn, PALETA_TN } = await import('../dema/budowa-miasta/materialTn.js');
  const { brylaParyTn, ROLA_PARY } = await import('../dema/budowa-miasta/budowleTn.js');
  assert.equal(PALETA_TN[ROLA_PARY], 'para');
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  const U = { uNoc: uniform(0), uZasilanie: uniform(1) };
  const m = materialTnPara(U, { giecie: true });
  assert.equal(materialTnPara(U, { giecie: true }), m, 'materiał pary budowany raz');
  assert.notEqual(m, materialTn(U, { giecie: true }));
  assert.ok(m.transparent && !m.depthWrite && m.forceSinglePass);
  // bryła rozgrzewki: układ atrybutów budowli (jeden pipeline z parą fabryk)
  const w = brylaParyTn();
  assert.deepEqual(Object.keys(w.geo.attributes).sort(), ['_par', '_rola', 'color', 'normal', 'position', 'uv', 'uv1']);
  const g = new THREE.InstancedBufferGeometry();
  for (const [k, a] of Object.entries(w.geo.attributes)) g.setAttribute(k, a);
  g.setIndex(w.geo.index);
  const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(24), 12, 1);
  for (const [n, o] of [['iBmA', 0], ['iBmB', 4], ['iBmC', 8]]) g.setAttribute(n, new THREE.InterleavedBufferAttribute(buf, 4, o));
  const b = renderer.backend.createNodeBuilder(new THREE.Mesh(g, m), renderer);
  b.material = m; b.scene = new THREE.Scene(); b.camera = new THREE.OrthographicCamera(); b.context.material = m;
  b.build();
  assert.ok(b.fragmentShader.length > 500);
  assert.ok(!/NaN|Infinity|undefined/.test(b.fragmentShader), 'NaN / undefined w WGSL pary');
  assert.ok(!/textureSample/.test(b.fragmentShader));
  const odwr = [...b.fragmentShader.matchAll(/smoothstep\(\s*(-?[0-9.]+)\s*,\s*(-?[0-9.]+)\s*,/g)].filter((x) => +x[1] >= +x[2]);
  assert.deepEqual(odwr.map((x) => x[0]), []);
});
