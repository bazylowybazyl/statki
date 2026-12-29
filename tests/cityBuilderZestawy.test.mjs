// City builder — ZESTAWY OBRAZU STREF i WARIANTY budynków (2026-12-08): `ZESTAWY_STREF`, `wariantBudynku` (katalogBudowy.js).
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { KATALOG_BUDOWY, ZESTAWY_STREF, ODMIANY_TN2, wariantBudynku } from '../src/game/cityBuilder/katalogBudowy.js';

test('wariantBudynku: powtarzalnie, w zakresie, n ≤ 1 → 0', () => {
  for (const n of [0, 1]) assert.equal(wariantBudynku('s1/5', n), 0);
  for (const n of [2, 3, 8]) {
    for (let i = 0; i < 60; i++) {
      const v = wariantBudynku(`strefa-7/${i}`, n);
      assert.ok(Number.isInteger(v) && v >= 0 && v < n);
      assert.equal(v, wariantBudynku(`strefa-7/${i}`, n));
    }
  }
});

test('wariantBudynku: kolejne budynki strefy (sąsiedzi w rzędzie) mają różne warianty; rozkład bez dziury', () => {
  for (const n of [2, 3, 5, 8]) {
    for (const klucz of ['a', 'kraw-12|L|0-6', 'x/y']) {
      const ile = new Array(n).fill(0);
      let poprz = -1;
      for (let i = 0; i < 400; i++) {
        const v = wariantBudynku(`${klucz}/${i}`, n);
        assert.notEqual(v, poprz, `${klucz}/${i} (n ${n}) — ten sam wariant co poprzedni`);
        poprz = v; ile[v]++;
      }
      for (const c of ile) assert.ok(c > 400 / n / 3, `rozkład wariantów n ${n}: ${ile}`);
    }
  }
  // różne strefy zaczynają od różnych wariantów (nie zawsze od 0)
  const starty = new Set(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((k) => wariantBudynku(`${k}/0`, 8)));
  assert.ok(starty.size >= 3);
});

test('ZESTAWY_STREF: klucze elementów są w katalogu; zestaw tn-1 ma listy wariantów, pozostałe — nazwę albo nic', async () => {
  const K = await import('../src/game/cityBuilder/katalogBudowy.js');
  const { GLEBOKIE_TN: GL, PIERZEJE_TN: PZ, GLEBOKIE_HANDLU_TN: GH, PIERZEJE_HANDLU_TN: PH, BLOKI_HANDLU_TN: BH, GLEBOKIE_PRZEMYSLU_TN: GP, GLEBOKIE_BIUR_TN: GB, STYLE_ZABUDOWY } = K;
  const klocki = new Set(KATALOG_BUDOWY.pierzeje.map((e) => e.klocek));
  const klockiTn = new Set([...klocki, ...PZ.map((e) => e.klocek), ...Object.keys(GL), ...PH.map((e) => e.klocek), ...Object.keys(GH), ...Object.keys(GP), ...Object.keys(GB)]);
  const zt = ZESTAWY_STREF.mieszkaniowa;
  assert.ok(Object.keys(zt).length >= 3);
  for (const [t, zz] of Object.entries(ZESTAWY_STREF)) for (const [k, z] of Object.entries(zz)) {
    assert.ok(typeof z.nazwa === 'string' && z.nazwa.length);
    if (z.styl) assert.ok((STYLE_ZABUDOWY[t] || []).includes(z.styl), `${t}/${k}: styl ${z.styl} spoza STYLE_ZABUDOWY`);
    for (const [klocek, m] of Object.entries(z.elementy || {})) {
      if (z.umowa === 'tn-1') {
        assert.ok(klockiTn.has(klocek), `${k}: ${klocek} spoza katalogu`);
        assert.ok(Array.isArray(m) && m.length >= 1, `${k}: ${klocek} bez wariantów`);
        if (!GL[klocek] && !GH[klocek]) assert.ok(m.length >= 2, `${k}: ${klocek} — jeden wariant`);
        for (const n of m) assert.match(n, /^tn-(pz|zg|sz|pg|kw|wp|dw|os|hz|hs|hp|hm|hw|hg|hc|fz|fw|fo|fh|fk|b[a-z])-[0-9x]+-[dnwh]-[a-z0-9-]+$/);
        assert.equal(new Set(m).size, m.length, `${k}: ${klocek} — powtórzony wariant`);
      } else { assert.ok(klocki.has(klocek), `${k}: ${klocek} spoza katalogu`); assert.equal(typeof m, 'string'); }
    }
    // bryły zastępcze zestawu: z miejsca katalogu na blok handlu z listy brył
    for (const [kl, zs] of Object.entries(z.zastepcze || {})) { assert.ok(klocki.has(kl)); assert.ok(BH.some((e) => e.klocek === zs), `${zs} bez bryły`); }
  }
  // każdy element Terra Novy poza katalogiem lz (szeregowce, pierzeja głęboka, głębokie) ma warianty w zestawie tn-1
  for (const kl of [...PZ.map((e) => e.klocek), ...Object.keys(GL)]) assert.ok(zt['terranova-nowe'].elementy[kl], `${kl} bez wariantów`);
  for (const kl of [...PH.map((e) => e.klocek), ...Object.keys(GH)]) assert.ok(ZESTAWY_STREF.handlowa['terranova-handel'].elementy[kl], `${kl} bez wariantów`);
  for (const kl of Object.keys(GP)) assert.ok(ZESTAWY_STREF.przemyslowa['terranova-przemysl'].elementy[kl], `${kl} bez wariantów`);
  for (const kl of Object.keys(GB)) assert.ok(ZESTAWY_STREF.biurowa['terranova-biura'].elementy[kl], `${kl} bez wariantów`);
  assert.equal(ODMIANY_TN2.length, 5);
});

// — STYL ZABUDOWY strefy mieszkaniowej Terra Novy (`stan.zabudowa`, polecenie 'zabudowa'; zabudowaBudowy.js)
import { utworzMiasto, wykonaj, zapiszMiasto, wczytajMiasto } from '../src/game/cityBuilder/miastoBudowy.js';
import { GLEBOKIE_TN, PIERZEJE_TN } from '../src/game/cityBuilder/katalogBudowy.js';

const wylotyM = (m) => ['E', 'N', 'W', 'S'].map((b) => { const w = m.stan.wezly.find((q) => q.wylot === b); return w ? [w.x, w.y] : null; });
const okM = (m, p) => { const r = wykonaj(m, p); assert.ok(r.ok, `${p.typ}: ${r.blad}`); return r; };
/** Miasto: ulica na wschód (poziom 2), aleja na zachód (poziom 3), dojazd na północ (poziom 1); strefy mieszkaniowe po obu stronach. */
function miastoTn() {
  const m = utworzMiasto({ ziarno: 417 });
  const [E, N, W] = wylotyM(m);
  okM(m, { typ: 'droga', ksztalt: 'prosta', punkty: [E, [E[0] + 1040, E[1]]], klasa: 'ulica' });
  okM(m, { typ: 'droga', ksztalt: 'prosta', punkty: [W, [W[0] - 1040, W[1]]], klasa: 'aleja' });
  okM(m, { typ: 'droga', ksztalt: 'prosta', punkty: [N, [N[0], N[1] + 700]], klasa: 'dojazd' });
  for (const [x, y] of [[E[0] + 520, E[1] - 40], [E[0] + 520, E[1] + 40], [W[0] - 520, W[1] - 50], [W[0] - 520, W[1] + 50], [N[0] + 40, N[1] + 350], [N[0] - 40, N[1] + 350]]) {
    okM(m, { typ: 'wylej', x, y, strefa: 'mieszkaniowa' });
  }
  return m;
}
const kopiaM = (m) => JSON.parse(JSON.stringify(zapiszMiasto(m)));

test('styl zabudowy terranova-nowe: klucze stref z dopiskiem, elementy głębokie w środku (poziom 2–3), szeregowce (poziom 1), cofnij = stan sprzed', () => {
  const m = miastoTn();
  const przed = kopiaM(m);
  assert.ok(przed.strefy.length >= 6 && przed.budynki.length > 100);
  assert.equal(przed.zabudowa, undefined);
  const r = okM(m, { typ: 'zabudowa', strefa: 'mieszkaniowa', styl: 'terranova-nowe' });
  // każda strefa mieszkaniowa zmienia klucz (obraz przelewa ją jak każdą zmianę)
  assert.equal(r.zmiany.strefy.usuniete.length, przed.strefy.filter((s) => s.typ === 'mieszkaniowa').length);
  assert.equal(r.zmiany.strefy.dodane.length, r.zmiany.strefy.usuniete.length);
  const st = m.stan;
  assert.deepEqual(st.zabudowa, { mieszkaniowa: 'terranova-nowe' });
  for (const s of st.strefy) if (s.typ === 'mieszkaniowa') assert.ok(s.klucz.endsWith('#terranova-nowe'));
  const wgPoziomu = (lv) => st.budynki.filter((b) => b.poziom === lv);
  const glebokie = new Set(Object.keys(GLEBOKIE_TN)), szereg = new Set(PIERZEJE_TN.map((e) => e.klocek));
  for (const lv of [2, 3]) {
    const g = wgPoziomu(lv).filter((b) => glebokie.has(b.klocek));
    assert.ok(g.length >= 1, `poziom ${lv}: brak elementów głębokich`);
    for (const b of g) {
      const e = GLEBOKIE_TN[b.klocek];
      assert.equal(b.rola, 'wnetrze'); assert.equal(b.dl, e.dl); assert.equal(b.gl, e.gl);
    }
    // rząd frontowy przy ulicy zostaje (elementy pierzei)
    assert.ok(wgPoziomu(lv).some((b) => b.rola === 'pierzeja'));
  }
  assert.ok(wgPoziomu(1).some((b) => szereg.has(b.klocek)), 'poziom 1: brak szeregowców');
  // elementy głębokie nie zachodzą na siebie (rzuty prostokątne, ta sama oś strefy) — test pudeł z marginesem 1 m
  const g = st.budynki.filter((b) => glebokie.has(b.klocek));
  for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) {
    const a = g[i], b = g[j];
    if (a.strefa !== b.strefa) continue;
    const c = Math.cos(a.obrot), s = Math.sin(a.obrot), dx = b.x - a.x, dy = b.y - a.y;
    const u = Math.abs(dx * c + dy * s), v = Math.abs(-dx * s + dy * c);
    assert.ok(u >= (a.dl + b.dl) / 2 - 1 || v >= (a.gl + b.gl) / 2 - 1, `${a.id} i ${b.id} zachodzą na siebie`);
  }
  // zapis i wczytanie: styl jest w stanie
  const m2 = wczytajMiasto(zapiszMiasto(m));
  assert.deepEqual(m2.stan.zabudowa, { mieszkaniowa: 'terranova-nowe' });
  assert.equal(JSON.stringify(zapiszMiasto(m2).budynki), JSON.stringify(zapiszMiasto(m).budynki));
  // cofnij: stan bit w bit jak przed (bez pola `zabudowa`)
  okM(m, { typ: 'cofnij' });
  assert.deepEqual(kopiaM(m), przed);
});

test('programy Terra Novy: pierzeja głęboka w rzędzie frontowym, wszystkie elementy głębokie w użyciu, bez zachodzenia na siebie', async () => {
  const { zabudujStrefeBudowy } = await import('../src/game/cityBuilder/zabudowaBudowy.js');
  const { strefaMiasta } = await import('../src/game/cityBuilder/miastoBudowy.js');
  const m = miastoTn();
  okM(m, { typ: 'zabudowa', strefa: 'mieszkaniowa', styl: 'terranova-nowe' });
  const strefy = m.stan.strefy.filter((s) => s.typ === 'mieszkaniowa').map((s) => strefaMiasta(m, s.klucz)?.strefa).filter((s) => s && s.poziom >= 2);
  assert.ok(strefy.length >= 2);
  const uzyte = new Set();
  let zPg = 0;
  for (const s0 of strefy) for (let i = 0; i < 24; i++) {
    const s = { ...s0, klucz: `${s0.klucz}~${i}` };
    const lista = zabudujStrefeBudowy(s, { ziarno: m.stan.ziarno, katalog: m.katalog, styl: 'terranova-nowe' });
    for (const b of lista) uzyte.add(b.klocek);
    const pg = lista.filter((b) => b.klocek.startsWith('tn-pg-'));
    if (pg.length) {
      zPg++;
      for (const b of pg) { assert.equal(b.gl, 54.4); assert.equal(b.rola, 'pierzeja'); assert.equal(b.rzad, 0); if (b.luk) assert.equal(b.luk.yF, -27.2); }
    }
    // elementy w środku nie zachodzą na siebie (prostokąty w osi strefy)
    const g = lista.filter((b) => b.rola === 'wnetrze');
    for (let a = 0; a < g.length; a++) for (let c = a + 1; c < g.length; c++) {
      const A = g[a], B = g[c], co = Math.cos(A.obrot), si = Math.sin(A.obrot), dx = B.x - A.x, dy = B.y - A.y;
      assert.ok(Math.abs(dx * co + dy * si) >= (A.dl + B.dl) / 2 - 1 || Math.abs(-dx * si + dy * co) >= (A.gl + B.gl) / 2 - 1, `${s.klucz}: ${A.klocek} i ${B.klocek} zachodzą na siebie`);
    }
  }
  assert.ok(zPg >= 2, `pierzeja głęboka w ${zPg} strefach`);
  const brak = Object.keys(GLEBOKIE_TN).filter((k) => !uzyte.has(k));
  assert.deepEqual(brak, [], `elementy głębokie nigdy nie postawione: ${brak}`);
});

test('handel Terra Novy: styl strefy handlowej — sklepiki i pawilony nisko, galerie / supermarkety w środku, wieże i centra wysoko; zapis, cofnij', async () => {
  const { GLEBOKIE_HANDLU_TN: GH, PIERZEJE_HANDLU_TN: PH } = await import('../src/game/cityBuilder/katalogBudowy.js');
  const m = utworzMiasto({ ziarno: 417 });
  const [E, N, W] = wylotyM(m);
  okM(m, { typ: 'droga', ksztalt: 'prosta', punkty: [E, [E[0] + 1040, E[1]]], klasa: 'ulica' });
  okM(m, { typ: 'droga', ksztalt: 'prosta', punkty: [W, [W[0] - 1040, W[1]]], klasa: 'aleja' });
  okM(m, { typ: 'droga', ksztalt: 'prosta', punkty: [N, [N[0], N[1] + 700]], klasa: 'dojazd' });
  // strefy handlowe przy trzech klasach dróg (poziomy 2, 3, 1) i mieszkaniowa obok (nie może się zmienić)
  for (const [x, y] of [[E[0] + 520, E[1] - 40], [W[0] - 520, W[1] - 50], [N[0] + 40, N[1] + 350]]) okM(m, { typ: 'wylej', x, y, strefa: 'handlowa' });
  okM(m, { typ: 'wylej', x: W[0] - 520, y: W[1] + 50, strefa: 'mieszkaniowa' });
  assert.deepEqual(m.stan.strefy.filter((s) => s.typ === 'handlowa').map((s) => s.poziom).sort(), [1, 2, 3]);
  const przed = kopiaM(m);
  const mieszkPrzed = przed.budynki.filter((b) => b.strefa && !b.strefa.includes('handl') && przed.strefy.find((s) => s.klucz === b.strefa)?.typ === 'mieszkaniowa');
  okM(m, { typ: 'zabudowa', strefa: 'handlowa', styl: 'terranova-handel' });
  const st = m.stan;
  assert.deepEqual(st.zabudowa, { handlowa: 'terranova-handel' });
  for (const s of st.strefy) assert.equal(s.klucz.endsWith('#terranova-handel'), s.typ === 'handlowa');
  // strefa mieszkaniowa bez zmian (bit w bit)
  const mieszkPo = zapiszMiasto(m).budynki.filter((b) => st.strefy.find((s) => s.klucz === b.strefa)?.typ === 'mieszkaniowa');
  assert.equal(JSON.stringify(mieszkPo), JSON.stringify(mieszkPrzed));
  const wg = (lv) => st.budynki.filter((b) => b.poziom === lv && st.strefy.find((s) => s.klucz === b.strefa)?.typ === 'handlowa');
  const typy = (lv) => new Set(wg(lv).map((b) => GH[b.klocek]?.typ || (PH.some((e) => e.klocek === b.klocek) ? 'hs' : b.klocek.startsWith('lz-pz-') ? 'hz' : b.klocek)));
  assert.ok(typy(1).has('hs') && typy(1).has('hp') && typy(1).has('hm'), `poziom 1: ${[...typy(1)]}`);
  assert.ok(typy(2).has('hz') && (typy(2).has('hg') || typy(2).has('hm')), `poziom 2: ${[...typy(2)]}`);
  assert.ok(typy(3).has('hw') && !typy(3).has('hs'), `poziom 3: ${[...typy(3)]}`);
  for (const lv of [1, 2, 3]) for (const b of wg(lv)) assert.ok(!b.klocek.startsWith('kwartal') && !b.klocek.startsWith('ccg-'), `${b.klocek} w handlu Terra Novy`);
  // środek: bez zachodzenia na siebie
  const g = st.budynki.filter((b) => GH[b.klocek]);
  for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) {
    const a = g[i], b = g[j];
    if (a.strefa !== b.strefa) continue;
    const c = Math.cos(a.obrot), s = Math.sin(a.obrot), dx = b.x - a.x, dy = b.y - a.y;
    assert.ok(Math.abs(dx * c + dy * s) >= (a.dl + b.dl) / 2 - 1 || Math.abs(-dx * s + dy * c) >= (a.gl + b.gl) / 2 - 1, `${a.id} i ${b.id} zachodzą na siebie`);
  }
  const m2 = wczytajMiasto(zapiszMiasto(m));
  assert.deepEqual(m2.stan.zabudowa, { handlowa: 'terranova-handel' });
  assert.equal(JSON.stringify(zapiszMiasto(m2).budynki), JSON.stringify(zapiszMiasto(m).budynki));
  okM(m, { typ: 'cofnij' });
  assert.deepEqual(kopiaM(m), przed);
});

test('polecenie zabudowa: zły typ strefy, zły styl, ten sam styl — błąd; powrót do dawnego układu (styl null) = układ sprzed', () => {
  const m = miastoTn();
  const przed = kopiaM(m);
  for (const p of [{ strefa: 'nieznana', styl: 'terranova-nowe' }, { strefa: 'mieszkaniowa', styl: 'nieznany' }, { strefa: 'mieszkaniowa', styl: null }]) {
    const r = wykonaj(m, { typ: 'zabudowa', ...p });
    assert.equal(r.ok, false);
  }
  okM(m, { typ: 'zabudowa', strefa: 'mieszkaniowa', styl: 'terranova-nowe' });
  okM(m, { typ: 'zabudowa', strefa: 'mieszkaniowa', styl: null });
  assert.deepEqual(kopiaM(m), przed);
});

test('wspólny materiał budowli tn-1: WGSL buduje się w Node, jedyna tekstura to tablica faktur; jeden graf na wariant (pamięć)', async () => {
  globalThis.window = globalThis.window || {};
  const THREE = await import('three/webgpu');
  const { uniform } = await import('three/tsl');
  const { materialTn, PALETA_TN } = await import('../dema/budowa-miasta/materialTn.js');
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  const U = { uNoc: uniform(0), uZasilanie: uniform(1) };
  const m = materialTn(U, { giecie: true });
  assert.equal(materialTn(U, { giecie: true }), m);
  const g = new THREE.InstancedBufferGeometry();
  for (const [n, k] of [['position', 3], ['normal', 3], ['uv', 2], ['uv1', 2], ['color', 4], ['_rola', 2], ['_par', 3]]) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(3 * k), k));
  const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(24), 12, 1);
  for (const [n, o] of [['iBmA', 0], ['iBmB', 4], ['iBmC', 8]]) g.setAttribute(n, new THREE.InterleavedBufferAttribute(buf, 4, o));
  const b = renderer.backend.createNodeBuilder(new THREE.Mesh(g, m), renderer);
  b.material = m; b.scene = new THREE.Scene(); b.camera = new THREE.OrthographicCamera(); b.context.material = m;
  b.build();
  assert.ok(b.fragmentShader.length > 1000 && b.vertexShader.length > 500);
  // faktura budowli (`fakturaTn.js`): jedna tablica, jeden próbnik, najwyżej cztery próbki, każda z gradientem (padają w gałęzi `If`)
  const proby = b.fragmentShader.match(/textureSample\w*\(/g) || [];
  assert.ok(proby.length <= 4 && proby.every((q) => q === 'textureSampleGrad('), `próbki: ${proby.join(' ')}`);
  assert.equal((b.fragmentShader.match(/: sampler;/g) || []).length, 1); assert.equal((b.fragmentShader.match(/: texture_\w+</g) || []).filter((q) => q !== ': texture_2d_array<').length, 0, 'inna tekstura niż tablica faktur');
  // handel (ekrany, piktogramy, neony): bez NaN / undefined w kodzie i bez smoothstep o stałych odwróconych krawędziach (pułapka 6)
  assert.ok(!/NaN|Infinity|undefined/.test(b.fragmentShader), 'NaN / undefined w WGSL');
  const odwr = [...b.fragmentShader.matchAll(/smoothstep\(\s*(-?[0-9.]+)\s*,\s*(-?[0-9.]+)\s*,/g)].filter((x) => +x[1] >= +x[2]);
  assert.deepEqual(odwr.map((x) => x[0]), []);
  // paleta: 16 ról bazowych, handel 16–23, przemysł 24–30 (umowa § 10a), szyba 31 — pełna przy fladze wnętrza loggii +32
  assert.equal(PALETA_TN.length, 32);
  assert.deepEqual(PALETA_TN.slice(24), ['zar', 'para', 'lampa-ostrz', 'tasma', 'szklo-hali', 'plama', 'pasy', 'szyba']);
  // poziomy na egzemplarz: osobna pozycja passa cienia (flaga bit 1 rekordu) — ten sam materiał, bez drugiego pipeline'u sceny
  assert.ok(m.castShadowPositionNode && m.castShadowPositionNode.isNode, 'brak pozycji passa cienia');
  assert.notEqual(m.castShadowPositionNode, m.positionNode);
  // odblask słońca (zgłoszenie 2026-12-08: bloom zalewał miasto pod jednym kątem kamery): ze światłem kierunkowym w grafie
  // odblask bezpośredni i odbicie otoczenia przechodzą przez sufit jasności (luminancja Rec. 709 — dwa razy)
  const { lights } = await import('three/tsl');
  const sc = new THREE.Scene(), L = new THREE.DirectionalLight(0xffffff, 2.65); sc.add(L);
  const b2 = renderer.backend.createNodeBuilder(new THREE.Mesh(g, m), renderer);
  b2.material = m; b2.scene = sc; b2.camera = new THREE.OrthographicCamera(); b2.context.material = m; b2.lightsNode = lights([L]);
  b2.build();
  assert.ok(!/NaN|Infinity|undefined/.test(b2.fragmentShader), 'NaN / undefined w WGSL ze światłem');
  assert.equal([...b2.fragmentShader.matchAll(/dot\([^;]*vec3<f32>\( 0\.2126, 0\.7152, 0\.0722 \)/g)].length, 2, 'sufit odblasku: bezpośredni i otoczenia');
  // sufit wyjścia: emisja własna (`tnSwiatla`) przypisana PRZED odczytem w `outputNode` (inaczej sufit ściąłby okna i neony)
  const fs2 = b2.fragmentShader, iPrz = fs2.search(/\ttnSwiatla = /), iOdcz = fs2.search(/[(,]\s*tnSwiatla\b/);
  assert.ok(iPrz > 0 && iOdcz > iPrz, 'tnSwiatla: przypisanie przed odczytem');
});
