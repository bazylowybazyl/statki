// NOWA GRA — HOLOGRAM OKRĘTU W KOKPICIE: dane z rdzenia (`src/okrety-szkielet/wnetrznosci/strefy.js` — strefy nośności
// i HP płyt w migawce), bryła z prawdziwych płyt (`src/3d/hologram/poszycie.js`) i materiały hologramu (WGSL w Node).
// node --test tests/hologramOkretu.test.mjs
import './helpers/bezKarty.mjs';
import test from 'node:test';
import { DLUGI } from './helpers/dlugie.mjs';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { daneModelu, saDaneOkretow, scenaAi } from './helpers/aiScena.mjs';
import { atrapaGpu } from './helpers/atrapaGpu.mjs';

const BEZ = { skip: saDaneOkretow ? false : 'brak danych okrętów w assets/statki-szkielet' };
const BEZ_LOD = { skip: saDaneOkretow && existsSync('assets/lod3d/atlas-lod1.bin') && existsSync('assets/lod3d/atlas-lod2.bin') ? false : 'brak danych okrętów albo LOD Atlasa' };

const moduly = async () => ({
  ...await import('../src/okrety-szkielet/wnetrznosci/strefy.js'),
  ...await import('../src/okrety-szkielet/wnetrznosci/wnetrznosci.js'),
  ...await import('../src/okrety-szkielet/migawka.js')
});
const nowe = () => ({ wolne: new Map(), stan: new Map() });

/** Nośność z sum stref — ten sam wzór co `ocenKadlub` (liczba KADŁUB). */
function kadlubZeStref(S, WNETRZNOSCI) {
  const suma = (T) => T.reduce((a, b) => a + b, 0);
  return Math.max(0, 1 - suma(S.ubytekBelek) / suma(S.sumaBelek) / WNETRZNOSCI.utrataSzkieletu - suma(S.ubytekPlyt) / suma(S.sumaPlyt) / WNETRZNOSCI.utrataPoszycia);
}

test('strefy: razem dają liczbę KADŁUB — po ostrzale i po odcięciu dziobu; odcięta strefa bez nośności', { ...BEZ, skip: BEZ.skip || DLUGI.skip }, async () => {
  const { StrefyKadluba, WNETRZNOSCI, SIATKA_STREF, STREF } = await moduly();
  const sc = await scenaAi('atlas', ['bellator']), ok = sc.gracz;
  sc.wnetrznosci.ustaw(true); sc.krok();
  const S = new StrefyKadluba(ok);
  assert.ok(S.przelicz(ok).every((v) => v === 0), 'okręt cały');
  // ciężkie strzały z góry w poszycie rufy: zużycie tylko tam
  for (let i = 0; i < 12; i++) { sc.strzelM('ciezka', -560 + (i % 4) * 30, 40, 400, 0, 0, -1, ok); sc.krok(); }
  S.przelicz(ok);
  assert.ok(ok.wn.kadlub > 0.5 && ok.wn.kadlub < 1, `kadłub po strzałach ${ok.wn.kadlub}`);
  assert.ok(Math.abs(kadlubZeStref(S, WNETRZNOSCI) - ok.wn.kadlub) < 1e-9, 'suma stref = KADŁUB');
  let rufa = 0, dziob = 0;
  for (let s = 0; s < STREF; s++) { if (s % SIATKA_STREF.nx < 4) rufa += S.zuzycie[s]; else if (s % SIATKA_STREF.nx > 5) dziob += S.zuzycie[s]; }
  assert.ok(rufa > 0.02 && dziob === 0, `zużycie rufa ${rufa}, dziób ${dziob}`);
  // cięcie w poprzek przed dziobem: płyty siedzą, ale na odciętej części nie niosą okrętu
  const { P0 } = ok.model, sz = ok.sz, maska = new Uint8Array(sz.a.length), ciecie = ok.d.obrys.x1 - 260;
  for (let e = 0; e < maska.length; e++) if ((P0[sz.a[e] * 3] - ciecie) * (P0[sz.b[e] * 3] - ciecie) <= 0) maska[e] = 1;
  ok.model.zerwijBelkiMaska(maska); ok.wymusBelki = true;
  for (let i = 0; i < 15; i++) sc.krok();
  assert.ok(ok.model.bodies.length > 1, 'dziób odcięty');
  S.przelicz(ok);
  assert.ok(ok.wn.kadlub > 0, 'okręt przeżył cięcie');
  assert.ok(Math.abs(kadlubZeStref(S, WNETRZNOSCI) - ok.wn.kadlub) < 1e-9, 'suma stref = KADŁUB po odcięciu');
  assert.equal(S.zuzycie[SIATKA_STREF.nx * 2 - 1], 1, 'strefa odciętego dziobu bez nośności');
});

test('migawka: uszkodzenia gracza trafiają do lustra — po zmianie, nie częściej niż co odstęp, od nowa po resecie', BEZ, async () => {
  const { zbierzPaczke, zastosujPaczke, StrefyKadluba, StrefyObrazu, STREF } = await moduly();
  const { DT } = await import('../src/okrety-szkielet/stale.js');
  const sc = await scenaAi('atlas', ['bellator']), lustro = await scenaAi('atlas', ['bellator'], { lustro: true }), znane = nowe();
  sc.wnetrznosci.ustaw(true);
  const paczka = (pelna = false) => {
    const { paczka: p, transfer } = zbierzPaczke(sc, znane, pelna), u = p.okrety[0].uszkodzenia;
    if (u) assert.ok(transfer.includes(u.buffer), 'bufor przechodzi bez kopii');
    assert.equal(p.okrety[1].uszkodzenia, undefined, 'tylko okręt gracza');
    zastosujPaczke(lustro, p);
    return u;
  };
  const kroki = (s) => { for (let i = 0; i < Math.ceil(s / DT); i++) sc.krok(); };
  kroki(0.1);
  const cale = paczka();
  assert.ok(cale && cale.length === STREF + sc.gracz.stan.n && cale.every((v) => v === 0), 'pierwsza paczka: okręt cały');
  kroki(0.1);
  assert.equal(paczka(), undefined, 'bez zmian — bez bajtów');
  for (let i = 0; i < 3; i++) assert.ok(sc.strzelM('ciezka', -500, 40, 400, 0, 0, -1, sc.gracz).traf);
  sc.krok();
  assert.equal(paczka(), undefined, 'przed upływem odstępu');
  kroki(0.1);
  const po = paczka();
  assert.ok(po && lustro.gracz.uszkodzenia === po, 'po trafieniu bajty w lustrze');
  // te same strefy co policzone wprost, HP płyty z dokładnością do bajtu
  const S = new StrefyKadluba(sc.gracz), O = new StrefyObrazu(lustro.gracz.d, lustro.gracz.sz, lustro.gracz.model.P0);
  S.przelicz(sc.gracz); O.wczytaj(po);
  for (let s = 0; s < STREF; s++) assert.ok(Math.abs(O.zuzycie[s] - S.zuzycie[s]) <= 0.5 / 255 + 1e-6, `strefa ${s}`);
  assert.ok(S.zuzycie.some((v) => v > 0.004), 'strefa trafienia zużyta');
  const st = sc.gracz.stan;
  let ranne = 0;
  for (let o = 0; o < st.n; o++) {
    if (st.M.typ[o] !== 0) { assert.equal(po[STREF + o], 0); continue; }
    const u = st.stan[o] !== 0 ? 1 : 1 - st.hp[o] / st.hpMax[o];
    assert.ok(Math.abs(po[STREF + o] / 255 - u) <= 0.5 / 255 + 1e-6, `płyta ${o}`);
    if (u > 0) ranne++;
  }
  assert.ok(ranne > 0, 'trafienie ruszyło płyty');
  assert.ok(paczka(true), 'pełna paczka niesie bajty zawsze');
  // reset: nowy okręt, bajty od nowa mimo że czas fizyki wrócił do zera
  sc.reset(); lustro.reset(); znane.wolne.clear(); znane.stan.clear();
  sc.krok();
  const nowy = paczka(true);
  assert.ok(nowy && nowy.every((v) => v === 0) && lustro.gracz.uszkodzenia === nowy, 'po resecie okręt cały');
});

test('strefy obrazu: płyta bierze zużycie sąsiednich stref, strefa bez szkieletu nie rozjaśnia', BEZ, async () => {
  const { StrefyObrazu, STREF } = await moduly();
  const sc = await scenaAi('atlas', []), ok = sc.gracz, O = new StrefyObrazu(ok.d, ok.sz, ok.model.P0);
  O.wczytaj(new Uint8Array(STREF).fill(255));
  for (let o = 0; o < ok.d.M.n; o++) { const v = O.wPlycie(o); assert.ok(Math.abs(v - 1) < 1e-5 || v === 0, `płyta ${o}: ${v}`); }
  O.wczytaj(null);
  assert.equal(O.wPlycie(0), 0);
});

test('poszycie: trójkąty z pełnego modelu trafiają do prawie wszystkich płyt, boki najwyżej 30 j., krawędzie z LOD2', BEZ_LOD, async () => {
  const { poszycieZPlyt, krawedzieZPlyt, punktyPlyt } = await import('../src/3d/hologram/poszycie.js');
  const { odczytajLod } = await import('../src/3d/okretySzkielet/lod.js');
  const d = await daneModelu('atlas'), wez = (l) => { const b = readFileSync(`assets/lod3d/atlas-lod${l}.bin`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
  const siatka = punktyPlyt(d), l1 = odczytajLod(wez(1), d, 8192), P = poszycieZPlyt(l1, d, 8192, siatka), E = krawedzieZPlyt(odczytajLod(wez(2), d, 8192), 8192, siatka);
  const plyt = d.M.typ.reduce((a, t) => a + (t === 0 ? 1 : 0), 0);
  assert.ok(P.plyty > 0.9 * plyt, `płyty na hologramie ${P.plyty} / ${plyt}`);
  assert.ok(P.przypisane > 0.88 * P.trojkaty, `trójkąty z płytą ${P.przypisane} / ${P.trojkaty}`);
  assert.equal(P.idx.length, P.trojkaty * 3);
  let pole = 0, pole0 = 0;
  const poleTrojkata = (p, a, b, c) => {
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], wx = p[c] - p[a], wy = p[c + 1] - p[a + 1], wz = p[c + 2] - p[a + 2];
    return Math.sqrt((uy * wz - uz * wy) ** 2 + (uz * wx - ux * wz) ** 2 + (ux * wy - uy * wx) ** 2) / 2;
  };
  for (let t = 0; t < P.idx.length; t += 3) {
    const a = P.idx[t] * 3, b = P.idx[t + 1] * 3, c = P.idx[t + 2] * 3;
    pole += poleTrojkata(P.pos, a, b, c);
    for (const [p, q] of [[a, b], [b, c], [c, a]]) assert.ok((P.pos[p] - P.pos[q]) ** 2 + (P.pos[p + 1] - P.pos[q + 1]) ** 2 + (P.pos[p + 2] - P.pos[q + 2]) ** 2 <= 30.01 ** 2);
    assert.ok(P.nr[P.idx[t]] === P.nr[P.idx[t + 1]] && P.nr[P.idx[t]] === P.nr[P.idx[t + 2]], 'trójkąt należy do jednej płyty');
  }
  for (let t = 0; t < l1.idx.length; t += 3) pole0 += poleTrojkata(l1.pos, l1.idx[t] * 3, l1.idx[t + 1] * 3, l1.idx[t + 2] * 3);
  assert.ok(Math.abs(pole / pole0 - 1) < 1e-3, `cięcie nie gubi powierzchni: ${pole / pole0}`);
  assert.ok(E.nr.length > 4000 && E.pos.length === E.nr.length * 3);
  for (const v of E.pos) assert.ok(v === v);
});

/**
 * Hologram Atlasa bez GPU: na scenie rdzenia albo — `lustro` — na lustrze karmionym migawkami, jak w grze. Renderer tylko buduje WGSL,
 * a z `karta` (`atrapaGpu`) naprawdę rysuje.
 */
async function hologramAtlasa({ lustro = false, karta = null } = {}) {
  const THREE = await import('three/webgpu');
  const { HologramOkretu, PIERSCIEN } = await import('../src/3d/hologram/hologram.js');
  const { odczytajLod } = await import('../src/3d/okretySzkielet/lod.js');
  const { OBJ_MAT } = await import('../src/3d/okretySzkielet/partia.js');
  const { ksztaltTarczy } = await import('../src/okrety-szkielet/tarcze/ksztalt.js');
  const { wnetrznosciModelu } = await import('../src/okrety-szkielet/wnetrznosci/dane.js');
  const { prng } = await import('../src/okrety-szkielet/stale.js');
  const wez = (l) => { const b = readFileSync(`assets/lod3d/atlas-lod${l}.bin`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer(karta ? { canvas: karta.kanwa, device: karta.device, context: karta.kontekst, alpha: true, antialias: false } : { canvas });
  if (karta) await renderer.init(); else renderer.hasFeature = () => false;
  renderer.highPrecision = true;
  const sc = await scenaAi('atlas', ['bellator']), L = lustro ? await scenaAi('atlas', ['bellator'], { lustro: true }) : null;
  const ok = (L || sc).gracz, d = ok.d, P0 = ok.model.P0, znane = nowe();
  sc.wnetrznosci.ustaw(true); L?.wnetrznosci.ustaw(true);
  const { zbierzKrok, zastosujKrok, zbierzPaczke, zastosujPaczke } = await moduly(), { DT } = await import('../src/okrety-szkielet/stale.js');
  const krok = () => { sc.krok(); if (L) { zastosujKrok(L, zbierzKrok(sc, DT)); zastosujPaczke(L, zbierzPaczke(sc, znane).paczka); } };
  krok();
  const h = new HologramOkretu({ renderer, d, sz: ok.sz, P0, lod: odczytajLod(wez(1), d, OBJ_MAT), lodLinii: odczytajLod(wez(2), d, OBJ_MAT), objMat: OBJ_MAT,
    K: ksztaltTarczy(d), wn: wnetrznosciModelu(d, ok.sz, P0), los: prng(1) });
  const w = h.dodajWidok({ nazwa: 'test', fov: 18, margines: 0.1, okret: true, tarcza: true, pierscien: true, pasmo: 0.55, tryb: PIERSCIEN.oba });
  return { THREE, renderer, sc, ok, h, w, krok, DT };
}

test('hologram: WGSL wszystkich części buduje się i mieści w limitach WebGPU; kadłub nie prześwituje w spokoju', BEZ_LOD, async () => {
  const { THREE, renderer, h, w } = await hologramAtlasa(), zbudowane = {};
  const siatki = []; h.grupa.traverse((o) => { if (o.material) siatki.push(o); });
  assert.equal(siatki.length, 6, 'okręt, krawędzie, szkielet, wnętrze, tarcza, pierścień');
  for (const m of [...siatki, w.kwad]) {
    const b = renderer.backend.createNodeBuilder(m, renderer);
    b.material = m.material; b.scene = new THREE.Scene(); b.camera = m === w.kwad ? new THREE.OrthographicCamera() : new THREE.PerspectiveCamera(); b.context.material = m.material;
    b.build();
    const wgsl = zbudowane[m.name] = { wierzcholki: b.vertexShader, fragment: b.fragmentShader };
    assert.ok(wgsl.wierzcholki.length > 100 && wgsl.fragment.length > 100, `${m.name}: WGSL`);
    assert.ok(Object.keys(m.geometry.attributes).length <= 8, `${m.name}: bufory wierzchołków`);
    for (const e of [wgsl.wierzcholki, wgsl.fragment]) assert.ok((e.match(/var<uniform>/g) || []).length <= 12, `${m.name}: bufory uniformów`);
    assert.ok(m.material.lights === false && m.material.fog === false, `${m.name}: bez świateł sceny gry`);
  }
  // przygaszenie (`jasnosc`) mnoży barwę, nie krycie: na jasnym tle przez kadłub nic nie prześwituje
  const f = zbudowane['hologram: okręt'].fragment, m = /output\.color = mix\( vec4<f32>\( \( \w+ \* vec3<f32>\( object\.\w+ \) \), (\w+) \),/.exec(f);
  assert.ok(m, 'wyjście kadłuba: (barwa × jasność, krycie)');
  assert.ok(new RegExp(`\\b${m[1]} = mix\\( mix\\( 0\\.94, 0\\.98, `).test(f), 'krycie kadłuba 0,94…0,98 bez jasności');
});

test('hologram: płyta zerwana na oczach gracza odlatuje, zniszczona przed pokazaniem znika od razu, reset składa okręt', BEZ_LOD, async () => {
  const { sc, ok, h } = await hologramAtlasa(), z = { kadlub: 1, kadlubDuch: 1, kadlubTraf: 0, tarcza: 1, tarczaDuch: 1, tarczaTraf: 0 };
  const chwile = () => { const L = []; for (let o = 0; o < h.nPlyt; o++) if (h.stanPlyt[o * 4 + 1] >= 0) L.push(h.stanPlyt[o * 4 + 1]); return L; };
  const strzaly = (x) => { for (let i = 0; i < 8; i++) { sc.strzelM('rakieta', x + (i % 4) * 25, 40, 400, 0, 0, -1, ok); sc.krok(); } };
  strzaly(-500);
  const przed = ok.stan.stan.reduce((a, s) => a + (s !== 0 ? 1 : 0), 0);
  assert.ok(przed > 0, 'rakiety zerwały płyty');
  h.przywiaz(ok); h.klatka(10, z);
  const t0 = chwile();
  assert.ok(t0.length >= przed && t0.every((t) => t < 10 - 1), `bez odlotów: ${t0.length} płyt, chwile ${Math.min(...t0)}…${Math.max(...t0)}`);
  strzaly(-150);
  h.klatka(10.2, z);
  const swieze = chwile().filter((t) => t > 10);
  assert.ok(swieze.length > 0 && swieze.every((t) => Math.abs(t - 10.2) < 1e-4), 'nowe odlatują teraz');
  // to samo po przerwie w pokazywaniu (łuki, H): wszystko znika od razu
  h.przywiaz(ok); h.klatka(30, z);
  assert.ok(chwile().every((t) => t < 29));
  sc.reset(); sc.krok(); h.przywiaz(sc.gracz); h.klatka(31, z);
  assert.equal(chwile().length, 0, 'po resecie okręt cały');
});

test('hologram: po wybuchu reaktora wrak zgadza się z okrętem, a znak rdzenia i obrys przestają pulsować', BEZ_LOD, async () => {
  const { sc, ok, h, krok, DT } = await hologramAtlasa({ lustro: true }), z = { kadlub: 1, kadlubDuch: 1, kadlubTraf: 0, tarcza: 1, tarczaDuch: 1, tarczaTraf: 0 };
  h.przywiaz(ok); h.klatka(1, z);
  assert.deepEqual([h.U.zyje.value, h.stanWn[0], h.stanWn[2]], [1, 1, 0], 'okręt cały: rdzenia nie widać');
  const stan = sc.wnetrznosci.stan(sc.gracz), pelne = stan.hp;
  stan.hp = pelne * 0.004; krok(); h.klatka(1.1, z);
  assert.ok(!ok.zniszczony && h.stanWn[0] > 0.005 && h.stanWn[2] === 1, `rdzeń na skraju dalej ostrzega: ${h.stanWn.slice(0, 3)}`);
  stan.hp = 0;
  for (let i = 1; i <= 24; i++) { krok(); z.kadlub = ok.wnStan.kadlub; h.klatka(1.1 + i * DT, z); }
  h.klatka(2, z);
  assert.ok(ok.zniszczony && ok.wnStan.rdzenZniszczony, 'śmierć doszła do lustra');
  assert.deepEqual([h.U.zyje.value, h.stanWn[0], h.stanWn[2]], [0, 0, 1], 'znak straconego rdzenia, bez pulsu');
  let zdjete = 0;
  for (let o = 0; o < h.nPlyt; o++) { const brak = h.stanPlyt[o * 4 + 1] >= 0; if (brak) zdjete++; assert.equal(brak, !h._wKadlubie(ok, o), `płyta ${o}`); }
  assert.ok(zdjete > 200, `wybuch wyrwał płyty: ${zdjete}`);
  for (const T of [h.stanPlyt, h.stanBelek, h.stanWn]) for (const v of T) assert.ok(v === v);
  // śmierć od kadłuba (rdzeń cały): na wraku rdzeniowi nic już nie grozi
  h.przywiaz({ ...ok, zniszczony: true, model: ok.model, wnStan: { ...ok.wnStan, rdzen: 0.6, rdzenZniszczony: false, kadlub: 0 } }); h.klatka(2.5, z);
  assert.deepEqual([h.U.zyje.value, h.stanWn[2]], [0, 0], 'wrak z całym rdzeniem: bez znaku');
  for (let i = 4; i < h.stanWn.length; i += 4) assert.equal(h.stanWn[i + 2], h.stanWn[i] ? 0 : 1, 'na wraku świeci tylko znak straconego silnika');
  sc.reset(); // reset w grze buduje lustro od nowa — tu wystarczy okręt rdzenia
  h.przywiaz(sc.gracz); h.klatka(3, { ...z, kadlub: 1 });
  assert.deepEqual([h.U.zyje.value, ...h.stanWn.slice(0, 3), ...h.stanWn.slice(4, 7)], [1, 1, 0, 0, 1, 1, 1], 'po resecie okręt żyje, znaki strat znikają, silniki świecą');
});

test('hologram: zmiana wielkości okna w biegu — cel w nowej wielkości, bez wyjątku i bez użycia zniszczonej tekstury', BEZ_LOD, async () => {
  const karta = atrapaGpu(), { THREE, renderer, ok, h, w } = await hologramAtlasa({ karta });
  const z = { kadlub: 1, kadlubDuch: 1, kadlubTraf: 0, tarcza: 1, tarczaDuch: 1, tarczaTraf: 0 }, kamera = new THREE.Vector3(-0.32, -0.8, 0.56), gora = new THREE.Vector3(0, 0, 1);
  let czas = 1;
  const okno = (W, H) => { renderer.setSize(W, H, false); h.ustawProstokat(w, W / 2 - H * 0.58, H * 0.72, H * 0.35, H * 0.21, W, H); h.ustawKamere(w, kamera, gora); };
  const klatki = (n) => { for (let i = 0; i < n; i++) { czas += 1 / 60; h.klatka(czas, z); w.wl = true; h.rysuj(i % 3 !== 1); } };   // co trzecia klatka: sam kwad
  okno(1600, 900); h.przywiaz(ok);
  await h.rozgrzej();
  klatki(3);
  const tekstur = karta.licz.tekstury;
  for (const [W, H] of [[2560, 1080], [1280, 720], [5120, 1440], [1600, 900]]) {
    okno(W, H); const r0 = karta.licz.rysunki; klatki(3);
    assert.deepEqual([w.rt.width, w.rt.height], [Math.round(H * 0.35 * 2), Math.round(H * 0.21 * 2)], `cel przy oknie ${W}×${H}`);
    assert.ok(karta.licz.rysunki > r0 + 6, `hologram dalej się rysuje przy ${W}×${H}`);
    assert.equal(karta.licz.tekstury, tekstur, 'stare tekstury celu zwolnione');
  }
  assert.deepEqual([...new Set(karta.zle)], []);
});

test('hologram: dziury pola gaszą swoje płytki i rozświetlają sąsiednie, zamknięcie przywraca powłokę', BEZ_LOD, async () => {
  const { ok, h } = await hologramAtlasa(), z = { kadlub: 1, kadlubDuch: 1, kadlubTraf: 0, tarcza: 0.8, tarczaDuch: 0.8, tarczaTraf: 0 };
  const T = { stan: 2, postep: 1, wersjaDziur: 0, dziury: new Uint32Array(64) }, okret = { ...ok, tarcza: T, stan: ok.stan, d: ok.d, X: ok.X, zerw: ok.zerw, czescWezla: ok.czescWezla || new Uint8Array(ok.X.length / 3), wnStan: null, uszkodzenia: null };
  const licz = (k) => { let n = 0; for (let i = 0; i < h.nPlytek; i++) if (h.stanPlytek[i * 4 + k] > 0) n++; return n; };
  h.przywiaz(okret); h.klatka(1, z);
  assert.deepEqual([licz(0), licz(2)], [0, 0], 'pole całe');
  const kosz = h.binPlytki[40]; T.dziury[kosz >>> 5] |= 1 << (kosz & 31); T.wersjaDziur++;
  h.klatka(1.1, z);
  const dziur = licz(0);
  assert.ok(dziur >= 1 && dziur < 12 && h.stanPlytek[40 * 4] === 1, `płytek w dziurze ${dziur}`);
  assert.ok(licz(2) > 0 && licz(2) < 60, `płytek na brzegu ${licz(2)}`);
  for (let i = 0; i < h.nPlytek; i++) assert.ok(!(h.stanPlytek[i * 4] && h.stanPlytek[i * 4 + 2]), 'brzeg nie jest dziurą');
  T.dziury.fill(0); T.wersjaDziur++; h.klatka(1.4, z);
  assert.deepEqual([licz(0), licz(2)], [0, 0], 'pole znów całe');
});

test('klej pasa: po przerwie okręt od nowa, pakiet zdarzeń liczy się raz, błąd zostawia same liczby', async () => {
  const { HologramKokpitu } = await import('../src/gra/interfejs/hologram.js');
  const { Core3D } = await import('../src/3d/core3d.js');
  const { ZD_TARCZA, ZD_TRAF } = await import('../src/okrety-szkielet/walka/walka.js');
  const plotno = () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: (o, k) => o[k] ?? (() => {}), set: (o, k, v) => { o[k] = v; return true; } }) });
  const dok = globalThis.document; globalThis.document = { createElement: plotno };
  const obrysy = [], blyski = [], kokpit = { ekran: { s: 1, dpr: 1 }, uklad: { miejsca: { okret: { x: 800, y: 900, s: 1 } } }, vitals: { hull: { shown: 1, ghost: 1, hit: 0 }, shield: { shown: 1, ghost: 1, hit: 0 } }, pas: { ustawObrys: (o) => obrysy.push(!!o), trafienieTarczy: (...a) => blyski.push(a) } };
  let odrzuc = null;
  const rend = Core3D.renderer, run = Core3D.warmup.run;
  Core3D.renderer = { getPixelRatio: () => 1 };
  Core3D.warmup.run = (nazwa, fn) => fn();
  try {
    const licz = { przywiaz: 0, kadlub: 0, klatka: 0, rysuj: 0 };
    const h = { gotowy: true, d: { klucz: 'proba' }, stat: { rysunki: 0, wysylki: 0 }, rozgrzej: () => new Promise((_, no) => { odrzuc = no; }),
      przywiaz: () => licz.przywiaz++, trafienieKadluba: () => licz.kadlub++, klatka: () => licz.klatka++, rysuj: () => licz.rysuj++, ustawProstokat() {}, ustawKamere() {}, naEkran: (w, x, y, z, o) => { o.x = x; o.y = y; return o; } };
    const k = new HologramKokpitu(kokpit);
    k.holo = h; k.wl = true; k.widok = { px: {}, rt: {}, wl: false }; k._lod = { pos: new Float32Array(9), idx: new Uint32Array([0, 1, 2]) };
    const gracz = { id: 7, model: { doRamy: (x, y, zz, q) => { q[0] = x; q[1] = y; q[2] = zz; } } };
    const zd = () => { const T = new Float64Array(ZD_TARCZA * 2), K = new Float64Array(ZD_TRAF * 2); T[0] = 7; T[7] = 900; T[ZD_TARCZA] = 3; K[10] = 7; K[ZD_TRAF + 10] = 3; return { tarcze: T, nTarcz: 2, trafienia: K, nTrafien: 2 }; };
    const we = (o) => ({ fiz: { gracz, walka: { zd: null } }, dt: 1 / 240, dtK: 1 / 240, W: 1600, H: 900, widac: true, ...o });
    k.klatka(we());
    assert.equal(licz.przywiaz, 1); assert.deepEqual(obrysy, [true], 'obrys tarczy wypieczony raz na okno');
    const pakiet = { gracz, walka: { zd: zd() } };
    k.klatka(we({ fiz: pakiet })); k.klatka(we({ fiz: pakiet })); k.zdarzenia(pakiet);
    assert.deepEqual([blyski.length, licz.kadlub], [1, 1], 'pakiet raz, tylko trafienia gracza');
    k.klatka(we({ widac: false })); k.klatka(we());
    assert.equal(licz.przywiaz, 2, 'po przerwie okręt od nowa'); assert.equal(obrysy.length, 1, 'to samo okno — ten sam obrys');
    // rytm: okręt ~60 razy na sekundę, kwad w każdej klatce
    const a = licz.klatka, b = licz.rysuj;
    for (let i = 0; i < 240; i++) k.klatka(we());
    assert.ok(Math.abs(licz.klatka - a - 60) <= 2 && licz.rysuj - b === 240, `rysunków okrętu ${licz.klatka - a}, kwadu ${licz.rysuj - b}`);
    // nieudana rozgrzewka: hologram gaśnie razem z obrysem, moduł dostaje powód
    let powod = ''; k.naBlad = (t) => { powod = t; };
    odrzuc(new Error('próba')); await new Promise((r) => setTimeout(r, 0));
    assert.ok(/rozgrzewka/.test(powod) && /próba/.test(powod)); assert.equal(obrysy.at(-1), false);
    k.klatka(we()); assert.equal(licz.rysuj - b, 240, 'po błędzie nic nie rysuje');
  } finally { Core3D.renderer = rend; Core3D.warmup.run = run; globalThis.document = dok; }
});
