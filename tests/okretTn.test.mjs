// Supercapital Terra Novy: własne wieże z Blendera (`scripts/blender/supercapital_tn/wieze_gry.py`), gniazda i dysze z eksportu płyt.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SHIP3D_MAT_COUNT } from '../src/3d/ships3d/meshBuilder3D.js';
import { parseWeaponGlb, weaponGlbUrl } from '../src/3d/ships3d/weapons/weaponGlb.js';
import { PALETA_WIEZ_TN } from '../src/3d/ships3d/weapons/wiezeTN.js';
import { Euler, PerspectiveCamera, Scene, Texture, WebGPURenderer } from 'three/webgpu';
import { DyszeObraz, DyszeOkretu } from '../src/3d/okretySzkielet/dysze3D.js';
import { DYSZE_MODELI } from '../src/okrety-szkielet/modele.js';
import { PION } from '../src/okrety-szkielet/lot.js';
import { przygotujMoment, utworzMoment } from '../src/okrety-szkielet/momentDysz.js';
import { POZA_FLOAT } from '../src/okrety-szkielet/plyty/plyty.js';
import { NASTAWY_GRY, RODZINY_WIEZ, bronOkretu } from '../src/okrety-szkielet/walka/bronie.js';
import { ZD_STRZAL, ID_BRONI } from '../src/okrety-szkielet/walka/walka.js';
import { wiezeModelu } from '../src/okrety-szkielet/walka/gniazda.js';
import { daneModelu, scenaAi } from './helpers/aiScena.mjs';

const klucz = 'supercapital-tn';
const dane = { skip: !existsSync(`assets/statki-szkielet/${klucz}/plyty.json`) };

test('wieże TN: pliki z Blendera kończą się na wylotach rdzenia i mają tylko farby okrętu', async () => {
  for (const rodzina of ['tnGlowna', 'tnBateria', 'tnDzialko']) for (const lod of [0, 1]) {
    const b = readFileSync(fileURLToPath(weaponGlbUrl(rodzina, lod)));
    const P = await parseWeaponGlb(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), rodzina);
    assert.deepEqual(P.unknownMaterials, []);
    const { position: p } = P.spin || P.barrel, y = [], z = [];
    let koniec = -Infinity;
    for (let i = 0; i < p.length; i += 3) koniec = Math.max(koniec, p[i]);
    assert.ok(Math.abs(koniec - RODZINY_WIEZ[rodzina].wylot) < 0.01, `${rodzina} LOD${lod}: wylot ${koniec}`);
    for (let i = 0; i < p.length; i += 3) if (p[i] > koniec - 0.05) { y.push(p[i + 1]); z.push(p[i + 2]); }
    for (const a of [y, z]) assert.ok(Math.abs(Math.max(...a) + Math.min(...a)) < 0.15, `${rodzina} LOD${lod}: czoło lufy na osi`);
    for (const c of ['ring', 'housing', 'barrel', 'spin']) for (const m of P[c]?.mat || []) {
      if (m < SHIP3D_MAT_COUNT || m >= SHIP3D_MAT_COUNT + PALETA_WIEZ_TN.length) assert.fail(`${rodzina} ${c}: farba ${m}`);
    }
  }
});

test('gniazda TN: własne wieże w skali kadłuba, pochylone na skosach, pokrywy wyrzutni zostają w obrazie', dane, async () => {
  const d = await daneModelu(klucz), wieze = wiezeModelu(d);
  assert.equal(wieze.length, 30);
  for (const w of wieze) {
    assert.equal(w.ukryjCzesc, false, w.nazwa);
    assert.equal(w.skala, 1, w.nazwa);
    if (w.wyrzutnia) { assert.equal(w.rodzina, null); continue; }
    assert.match(w.rodzina, /^tn/);
    assert.equal(w.rodzinaObrazu, w.rodzina);
    assert.equal(!!w.osie, w.gora > 0, `${w.nazwa}: pokładowe na skosach, dolne w pionie`);
  }
});

/** Aquila z celem przed dziobem i spustem baterii głównej; `krok()` zwraca impulsy lasera z tego kroku: [wieża, koniec wiązki]. */
async function scenaKul(odl = 2900, bok = 0) {
  const sc = await scenaAi(klucz), g = sc.gracz, W = sc.walka, T = W.wiezeOkretu(g), bi = ID_BRONI.indexOf('tn_orbis');
  g.ustawPoze(0, 0, 0, 0);
  W.ustawNastawy(NASTAWY_GRY);
  const cel = sc.dodajOkret('bellator', { x: odl, y: bok, z: 0, kurs: Math.PI / 2, ai: false });
  const kule = T.def.map((w, i) => i).filter((i) => T.def[i].rodzina === 'tnGlowna');
  const krok = () => {
    W.krok();
    const w = [];
    for (let k = 0; k < W.nStrzalow; k++) { const o = k * ZD_STRZAL; if (W.strzaly[o + 9] === bi) w.push([W.strzaly[o + 11], W.strzaly.slice(o, o + 3), W.strzaly.slice(o + 12, o + 15)]); }
    return w;
  };
  return { sc, g, W, T, cel, kule, krok, B: bronOkretu('tn_orbis') };
}

test('kule laserowe TN: ładują się i obie strzelają do celu prosto przed dziobem', dane, async () => {
  const { W, T, g, cel, kule, krok } = await scenaKul();
  assert.equal(kule.length, 2);
  for (const i of kule) assert.equal(T.def[i].bron, 'tn_orbis');
  W.ogien(g.id, 2, true, { okret: cel, lokalny: [0, 0, 0] });
  const strzelily = new Set(), ladowaly = new Set();
  for (let k = 0; k < 240 && strzelily.size < 2; k++) {
    for (const [i] of krok()) { assert.ok(ladowaly.has(i), 'najpierw ładowanie'); strzelily.add(i); }
    for (const i of kule) if (T.ladowanie[i] > 0) ladowaly.add(i);
  }
  assert.equal(strzelily.size, 2);
});

test('kula laserowa TN: jedna wiązka to stała seria impulsów, trzyma cel po puszczeniu spustu i gaśnie bez niego', dane, async () => {
  const { sc, W, T, g, cel, kule, krok, B } = await scenaKul(2600, 1500);
  W.ogien(g.id, 2, true, { okret: cel, lokalny: [0, 0, 0] });
  const i = kule[0], kroki = [];
  let koniec = null, k = 0;
  const cialo = sc.okrety.find((o) => o.id === cel).model.bodies[0];
  for (; k < 400 && kroki.length < B.salwa; k++) {
    for (const [w, , e] of krok()) if (w === i) { kroki.push(k); koniec = e; }
    if (kroki.length === 1) W.ogien(g.id, 2, false, { okret: cel, lokalny: [0, 0, 0] });    // spust puszczony po pierwszym impulsie
  }
  assert.equal(kroki.length, B.salwa);
  const odstepy = kroki.slice(1).map((v, n) => v - kroki[n]);
  assert.ok(odstepy.every((v) => v === 5), `impulsy co 5 kroków: ${odstepy}`);
  assert.ok(Math.hypot(koniec[0] - cialo.pos.x, koniec[1] - cialo.pos.y, koniec[2] - cialo.pos.z) < 420, 'wiązka kończy się na celu');
  assert.ok(T.przel[i] > 0 && T.salwa[i] === 0);
  for (let q = 0; q < 60; q++) assert.equal(krok().filter(([w]) => w === i).length, 0, 'po serii cisza');
  // cel zabrany w trakcie wiązki: reszta serii nie wychodzi
  T.przel[i] = 0;
  W.ogien(g.id, 2, true, { okret: cel, lokalny: [0, 0, 0] });
  let n = 0;
  for (let q = 0; q < 200 && n < 2; q++) n += krok().filter(([w]) => w === i).length;
  assert.equal(n, 2);
  W.celuj(g.id, null);
  for (let q = 0; q < 60; q++) n += krok().filter(([w]) => w === i).length;
  assert.equal(n, 2);
});

test('kula laserowa TN: na automacie wiązka gaśnie razem z celem, choć kursor wskazuje inne miejsce', dane, async () => {
  const { sc, W, g, cel, krok } = await scenaKul(2600, 1500);
  W.celuj(g.id, { punkt: [1500, 3000, 400] });
  W.celeWskazane(g.id, [cel]);
  W.autoGrup(g.id, 1 << 2);
  let n = 0;
  for (let k = 0; k < 400 && n < 3; k++) n += krok().length;
  assert.ok(n >= 3 && n < 11, `wiązka w toku: ${n} impulsów`);
  sc.usunOkret(cel);
  for (let k = 0; k < 90; k++) assert.equal(krok().length, 0, 'bez celu cisza');
});

test('dysze TN: manewrowe na poszyciu, cztery strugi główne wewnątrz dzwonów', dane, async () => {
  const d = await daneModelu(klucz), m = d.mapa, D = DYSZE_MODELI[klucz];
  // zakres wysokości kadłuba w komórkach wokół punktu (układ modelu)
  const blisko = (x, y) => {
    const ix = Math.floor((x - d.com[0] - m.x0) / m.cell), iy = Math.floor((y - d.com[1] - m.y0) / m.cell);
    let top = -Infinity, bot = Infinity;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const c = (iy + b) * m.W + ix + a;
      if (Number.isFinite(m.top[c])) { top = Math.max(top, m.top[c] + d.com[2]); bot = Math.min(bot, m.bot[c] + d.com[2]); }
    }
    return { top, bot };
  };
  for (const n of D.pion) {
    const { top, bot } = blisko(n.x, n.y);
    assert.ok(n.nz > 0 ? top - n.z < 14 && n.z - top < 1 : n.z - bot < 14 && bot - n.z < 1, `dysza ${n.x}, ${n.y}: ${n.z} (${bot}…${top})`);
  }
  for (const n of D.bok) assert.ok(Number.isFinite(blisko(n.x, n.y).top), `dysza burtowa ${n.x}, ${n.y}`);
  const dy = new DyszeOkretu({ d, stan: { M: d.M, poza: null, stan: new Uint8Array(d.M.n) } }, D, { struga: 1, blysk: 0 });
  assert.equal(dy.glowne.length, 4);
  for (const g of dy.glowne) {
    const e = d.pj.obiekty[g.plyta];
    assert.match(e.nazwa, /^czesc__silnik-/);
    const [x, y, z] = g.p.map((v, i) => v + d.com[i]);
    assert.ok(x > e.pudlo.min[0] && x < e.pudlo.min[0] + 90, `${e.nazwa}: struga od ${x}, wylot ${e.pudlo.min[0]}`);
    assert.ok(Math.abs(y - e.transformacja.poczatek[1]) < 1 && Math.abs(z - e.transformacja.poczatek[2]) < 1, e.nazwa);
    assert.ok(g.r > 20 && g.r < (e.pudlo.max[1] - e.pudlo.min[1]) / 2, `${e.nazwa}: promień ${g.r}`);
  }
});

test('Velox: kolejne torpedy startują z czterech portów na dziobie', dane, async () => {
  const sc = await scenaAi('fregata-tn'), g = sc.gracz, W = sc.walka, T = W.wiezeOkretu(g);
  assert.equal(sc.lot.spec.flightClass, 'frigate');
  g.ustawPoze(0, 0, 0, 0);
  W.ogien(g.id, 3, true, { punkt: [3000, 0, 0] });
  const porty = [];
  for (let n = 0; n < 5; n++) {
    T.przel.fill(0);
    W.krok();
    for (let j = 0; j < W.nStrzalow; j++) {
      const b = j * ZD_STRZAL, S = W.strzaly;
      if (ID_BRONI[S[b + 9]] !== 'tn_fulmen_t') continue;
      assert.deepEqual(Array.from(S.slice(b + 3, b + 6)), [1, 0, 0]);
      porty.push([S[b + 14], ...S.slice(b, b + 3).map(v => Math.round(v * 100) / 100)]);
    }
  }
  assert.deepEqual(porty, [[0, 59.7, -2.15, -5.4], [1, 59.7, 2.15, -5.4], [2, 59.7, -2.15, 0.4], [3, 59.7, 2.15, 0.4], [0, 59.7, -2.15, -5.4]]);
});

test('eskorta Aquili: strugi w dzwonach silników i spoczynkowy kierunek kul rufowych', dane, async () => {
  const dysze = d => new DyszeOkretu({ d, stan: { M: d.M, poza: null, stan: new Uint8Array(d.M.n) } }, DYSZE_MODELI[d.klucz], { struga: 1, blysk: 0 });
  const plazma = dysze(await daneModelu(klucz)).paletaMain;
  for (const [k, liczba, rufowa] of [['pancernik-tn', 3, 'tnGlowna'], ['niszczyciel-tn', 2, null], ['fregata-tn', 1, 'tnBateria']]) {
    const d = await daneModelu(k), dy = dysze(d);
    assert.equal(dy.paletaMain, plazma, k);
    assert.equal(new Set(dy.glowne.map(g => g.plyta)).size, liczba, k);
    for (const g of dy.glowne) {
      const e = d.pj.obiekty[g.plyta];
      assert.match(e.nazwa, /^czesc__silnik-/);
      assert.ok(g.p.every((v, i) => v + d.com[i] > e.pudlo.min[i] && v + d.com[i] < e.pudlo.max[i]), e.nazwa);
    }
    const tyl = wiezeModelu(d).filter(w => w.yaw0 === Math.PI);
    assert.deepEqual(tyl.map(w => w.rodzina), rufowa ? [rufowa] : [], k);
  }
});

/** Odległość wzdłuż promienia p + t·k do najbliższego trójkąta płyt (rama P0) i jego normalna; brak — Infinity. */
function promien(d, p, k, maks) {
  const { pos, tri } = d.glb.trafienia, e = [0, 0, 0], f = [0, 0, 0], s = [0, 0, 0];
  let t0 = Infinity, n = null;
  for (let i = 0; i < tri.length; i += 3) {
    const a = tri[i] * 3, b = tri[i + 1] * 3, c = tri[i + 2] * 3;
    for (let q = 0; q < 3; q++) { e[q] = pos[b + q] - pos[a + q]; f[q] = pos[c + q] - pos[a + q]; s[q] = p[q] - pos[a + q]; }
    const nx = e[1] * f[2] - e[2] * f[1], ny = e[2] * f[0] - e[0] * f[2], nz = e[0] * f[1] - e[1] * f[0], w = nx * k[0] + ny * k[1] + nz * k[2];
    if (Math.abs(w) < 1e-9) continue;
    const t = -(nx * s[0] + ny * s[1] + nz * s[2]) / w;
    if (t < 0 || t > maks || t >= t0) continue;
    const cx = s[1] * k[2] - s[2] * k[1], cy = s[2] * k[0] - s[0] * k[2], cz = s[0] * k[1] - s[1] * k[0];
    const u = -(f[0] * cx + f[1] * cy + f[2] * cz) / w, v = (e[0] * cx + e[1] * cy + e[2] * cz) / w;
    if (u < 0 || v < 0 || u + v > 1) continue;
    const l = Math.hypot(nx, ny, nz) * -Math.sign(w);
    t0 = t; n = [nx / l, ny / l, nz / l];
  }
  return { t: t0, n };
}

// Augusta i „Olimp” Marsa mają te same dysze trzy razy większe, więc miary odległości rosną z nimi (`sk`).
for (const [okret, sk] of [[klucz, 1], ['augusta-tn', 3], ['olimp-mars', 3], ['pancernik-tn', 0.42], ['niszczyciel-tn', 0.2], ['fregata-tn', 0.1]]) test(`dysze skośne (${okret}): obudowa płasko na blasze, struga omija kadłub i lufy, pary symetryczne`, dane, async () => {
  const d = await daneModelu(okret), D = DYSZE_MODELI[okret], wieze = wiezeModelu(d).filter((w) => !w.wyrzutnia);
  const dy = new DyszeOkretu({ d, stan: { M: d.M, poza: null, stan: new Uint8Array(d.M.n) } }, D);
  const tabela = [...D.pion, ...D.bok];
  assert.equal(dy.lista.length, 16);
  dy.lista.forEach((n, i) => {
    const { p, d: k, r } = n, w = tabela[i], opis = `dysza ${w.x}, ${w.y}`, plus = (s, q = k) => p.map((v, a) => v + q[a] * s);
    assert.ok(n.skos && Math.abs(Math.hypot(...k) - 1) < 1e-12, opis);
    const m = tabela[i ^ 1];
    assert.deepEqual([m.x, m.y, m.z, m.nx, m.ny, m.nz, m.r], [w.x, -w.y, w.z, w.nx, -w.ny, w.nz, w.r], `${opis}: para`);
    // blacha pod środkiem i pod kołnierzem (boczna dziobowa stoi na narożniku nasady skrzydła — tylko środek)
    const pod = promien(d, plus(10 * sk), k.map((v) => -v), 30 * sk);
    assert.ok(Math.abs(pod.t - 10 * sk) < 3 * sk, `${opis}: blacha ${(10 * sk - pod.t).toFixed(1)} j. od wylotu`);
    const naroznik = okret === klucz && i >= D.pion.length && w.x > 0;
    if (!naroznik) {
      assert.ok(pod.n[0] * k[0] + pod.n[1] * k[1] + pod.n[2] * k[2] > Math.cos(8 * Math.PI / 180), `${opis}: prostopadle do blachy`);
      const a = Math.abs(k[2]) < 0.9 ? [k[1], -k[0], 0] : [0, k[2], -k[1]], la = Math.hypot(...a), u = a.map((v) => v / la);
      const v = [k[1] * u[2] - k[2] * u[1], k[2] * u[0] - k[0] * u[2], k[0] * u[1] - k[1] * u[0]];
      for (let q = 0; q < 8; q++) {
        const f = q * Math.PI / 4, R = 1.25 * r, o = plus(10 * sk).map((x, c) => x + (u[c] * Math.cos(f) + v[c] * Math.sin(f)) * R);
        const h = 10 * sk - promien(d, o, k.map((x) => -x), 30 * sk).t;
        assert.ok(h < 0.13 * r && h > -r, `${opis}: kołnierz ${h.toFixed(1)} j. nad blachą`);
      }
    }
    assert.equal(promien(d, plus(0.35 * r), k, 12 * r).t, Infinity, `${opis}: struga uderza w kadłub`);
    for (const g of wieze) {
      const R = RODZINY_WIEZ[g.rodzina], os = g.osie ? [g.osie[2], g.osie[5], g.osie[8]] : [0, 0, g.gora];
      for (let s = 0; s <= 12 * r; s += 3) {
        const q = plus(s).map((x, c) => x - g.p[c]), h = q[0] * os[0] + q[1] * os[1] + q[2] * os[2];
        assert.ok(h < 0 || h > (R.t[1] + 4) * g.skala || Math.sqrt(q[0] ** 2 + q[1] ** 2 + q[2] ** 2 - h * h) > R.wylot * g.skala, `${opis}: struga w lufach ${g.nazwa}`);
      }
    }
  });
});

test('dysze skośne TN: siła w fizyce obrotu idzie przeciwnie do strugi z obrazu, ciąg wzdłuż osi zostaje z modelu lotu', dane, async () => {
  const sc = await scenaAi(klucz), d = sc.gracz.d, D = DYSZE_MODELI[klucz], spec = sc.lot.spec;
  const m = przygotujMoment(utworzMoment(), sc.gracz, spec), dy = new DyszeOkretu(sc.gracz, D);
  assert.deepEqual(Array.from(m.tau), Array.from(dy.tau), 'ten sam moment w obrazie i w fizyce');
  const ciag = { gora: 0, dol: 0, lewo: 0, prawo: 0 };
  dy.lista.forEach((n, i) => {
    const pion = i < D.pion.length, [ex, ey, ez] = n.d, [px, py, pz] = n.p, t = m.tau.subarray(i * 3, i * 3 + 3);
    // τ = r × (−wydech), tylko osie grupy: pion — beczka i pochylenie, bok — zwrot
    const pelny = [pz * ey - py * ez, px * ez - pz * ex, py * ex - px * ey];
    pelny.forEach((v, k) => assert.ok(Math.abs(t[k] - (pion === (k < 2) ? v : 0)) < 1e-9, `dysza ${i}, oś ${k}: ${t[k]} ≠ ${v}`));
    ciag[pion ? (ez < 0 ? 'gora' : 'dol') : (ey < 0 ? 'lewo' : 'prawo')] += m.sila[i] * Math.abs(pion ? ez : ey);
  });
  for (const k of ['gora', 'dol']) assert.ok(Math.abs(ciag[k] / (m.masa * PION.przysp) - 1) < 1e-12, k);
  for (const k of ['lewo', 'prawo']) assert.ok(Math.abs(ciag[k] / (m.masa * spec.strafeAccel) - 1) < 1e-12, k);
  // obrót nie słabszy niż na dyszach w osiach kadłuba: beczka ~62, pochylenie ~23, zwrot ~10 °/s²
  const a = Array.from(m.alfaPelne, (v) => v * 180 / Math.PI);
  assert.ok(Math.min(a[0], a[1]) > 60 && Math.min(a[2], a[3]) > 21.5 && Math.min(a[4], a[5]) > 9.5, a.map((v) => v.toFixed(1)).join(' '));
});

test('obudowy dysz w grze mają światło kadłuba: lampy okrętu, niebo z obrotem za Słońcem i cień', () => {
  // bez tego obudowa w cieniu planety była czarnym krążkiem na oświetlonym poszyciu
  const okrety = { envMap: new Texture(), envMapNowy: new Texture(), obrotOtoczenia: new Euler() }, obraz = new DyszeObraz(4, okrety);
  for (const s of [obraz.tuleje, obraz.obudowy]) {
    assert.equal(s.material.gridLights, true, s.name);
    assert.equal(s.material.envMap, okrety.envMapNowy, s.name);
    assert.equal(s.material.envMapRotation, okrety.obrotOtoczenia, s.name);
    assert.equal(s.receiveShadow, true, s.name);
  }
  assert.match(readFileSync('src/3d/okretySzkielet/obrazOkretow.js', 'utf8'), /new DyszeObraz\(\d+, this\)/);
});

test('dysze skośne TN w obrazie: obudowy zamiast tulei, struga i obudowa wzdłuż osi dyszy', dane, async () => {
  const klatka = async (k) => {
    const d = await daneModelu(k), poza = new Float32Array(d.M.n * POZA_FLOAT);
    for (let b = 0; b < poza.length; b += POZA_FLOAT) poza[b] = poza[b + 5] = poza[b + 10] = 1;
    const dy = new DyszeOkretu({ d, stan: { M: d.M, poza, stan: new Uint8Array(d.M.n) } }, DYSZE_MODELI[k]), obraz = new DyszeObraz(32);
    const wejscie = { gora: true, dol: true, bokL: true };
    for (let i = 0; i < 30; i++) dy.steruj({ pion: -1, bok: 1, obrot: 0 }, 1 / 60, wejscie);
    obraz.poczatek(); obraz.dodaj(dy, { pos: [0, 0, 0], R: [1, 0, 0, 0, 1, 0, 0, 0, 1] }); obraz.koniec();
    return { dy, obraz };
  };
  const a = await klatka('atlas');
  assert.deepEqual([a.obraz.nT, a.obraz.nO, a.obraz.obudowy.visible], [16, 0, false], 'Atlas: zwykłe tuleje');
  const { dy, obraz } = await klatka(klucz);
  assert.deepEqual([obraz.nT, obraz.nO, obraz.tuleje.visible, obraz.obudowy.visible], [0, 16, false, true]);
  const M = obraz.obudowy.instanceMatrix.array;
  dy.lista.forEach((n, i) => {
    for (let q = 0; q < 3; q++) {
      assert.ok(Math.abs(M[i * 16 + 4 + q] / n.r - n.d[q]) < 1e-6, 'oś obudowy = kierunek wydechu');
      assert.ok(Math.abs(M[i * 16 + 12 + q] - n.p[q]) < 1e-3, 'obudowa w miejscu dyszy');
    }
  });
  // w dół (F) i w lewo (Q): palą się górne i prawe, każda struga wzdłuż swojej osi
  const pala = dy.lista.filter((n) => n.stan.power > 0.5);
  assert.equal(pala.length, 8);
  assert.ok(pala.every((n) => (n.grupa === 'gora' ? n.d[2] > 0.7 : n.d[1] < -0.8)));
  const B = obraz.dane, S = obraz.bufor.stride;
  for (let i = 0; i < obraz.n; i++) assert.ok(pala.some((n) => [0, 1].every((q) => Math.abs(B[i * S + 4 + q] - n.d[q]) < 1e-6) && Math.abs(B[i * S + 23] - n.d[2]) < 1e-6));
  // jaśniejszy kołnierz idzie barwą wierzchołków; tuleje (bez atrybutu) mają dawny graf
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new WebGPURenderer({ canvas });
  renderer.hasFeature = () => false; renderer.highPrecision = true;
  renderer.backend.device = { limits: { maxUniformBufferBindingSize: 65536 }, features: new Set() };
  const wgsl = (mesh) => {
    const b = renderer.backend.createNodeBuilder(mesh, renderer);
    b.material = b.context.material = mesh.material; b.scene = new Scene(); b.camera = new PerspectiveCamera(); b.build();
    return b.vertexShader;
  };
  assert.match(wgsl(obraz.obudowy), /\bcolor : vec3<f32>/);
  assert.doesNotMatch(wgsl(obraz.tuleje), /\bcolor : vec3<f32>/);
});
