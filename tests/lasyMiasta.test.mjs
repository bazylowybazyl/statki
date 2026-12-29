// Lasy i gatunki drzew (src/game/cityPlan/lasy.js): mapa pokrycia terenu (las, łąka, drzewostan, wiek) za obrysem
// miasta, drzewa komórek z rangą hierarchiczną (prefiks = równomiernie przerzedzony las), gatunki z drzewostanu,
// integracja z wypełnieniami (`wypelnieniaMiasta(…, { gatunki })`). Miasta: stolica nad morzem z kanałem, stolica
// w głębi lądu, miasto 6 km. Bez pomiaru czasu ściany.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import {
  LASY, KATALOG_DRZEW, GATUNKI, katalogDrzew, indeksWpisu, mapaLasow, drzewaKomorki, prefiksRangi, komorkaMapy, probkaMapy, wolnyPien
} from '../src/game/cityPlan/lasy.js';
import { planMiasta } from '../src/game/cityPlan/planMiasta.js';
import { promienObrysuZ } from '../src/game/cityPlan/siatkaMiasta.js';
import { uzycieW } from '../src/game/cityPlan/zapytaniaPlanu.js';
import { WYPELNIENIA, wypelnieniaMiasta, katalogPropow, stopkiBudynku, parkiPlanu } from '../src/game/cityPlan/wypelnienia.js';
import { KATALOG_STREF } from '../src/game/cityPlan/zabudowaStrefy.js';
import { ukladMiasta } from '../dema/budynki-miasta/uklad.js';

const SIEGE = new URL('../src/3d/planetGen/planetGenSiege.js', import.meta.url);
const NAGRANIE = new URL('./helpers/cityPlanCele.json', import.meta.url);
const cityTargets = process.env.CITYPLAN_CELE !== 'nagrane' && existsSync(SIEGE) ? (await import(SIEGE.href)).cityTargets : null;
const LICZBY = { Infinity: Infinity, '-Infinity': -Infinity, NaN: NaN, '-0': -0 };
const NAGRANE = cityTargets ? null : JSON.parse(readFileSync(NAGRANIE, 'utf8'), (k, v) => (typeof v === 'string' && Object.hasOwn(LICZBY, v) ? LICZBY[v] : v));

const PRZYPADKI = [
  { nazwa: 'neon stolica z morzem i rzeką', rek: { radiusKm: 9, sea: [0.8, -0.6], rot: 0.35, seed: 417.3, style: 'neon', capital: true, kind: 'ujscie' } },
  { nazwa: 'ziemski stolica bez morza', rek: { radiusKm: 9, sea: null, rot: 0.35, seed: 417.3, style: 'ziemski', capital: true } }
];
const MIASTO = { nazwa: 'neon miasto 6 km', rek: { radiusKm: 6, sea: [0.3, 0.95], rot: 0.9, seed: 712.6, style: 'neon', capital: false, kind: 'ujscie' } };
const celeDla = (p) => (cityTargets ? cityTargets([{ dir: [0, 0, 1], ...p.rek, sea: p.rek.sea || [1, 0] }], 6000) : structuredClone(NAGRANE[p.nazwa]));
const _cache = new Map();
const dla = (p) => {
  if (!_cache.has(p.nazwa)) {
    const plan = planMiasta({ dir: [0, 0, 1], ...p.rek }, celeDla(p));
    _cache.set(p.nazwa, { plan, mapa: mapaLasow(plan) });
  }
  return _cache.get(p.nazwa);
};
const odlOdc = (px, py, ax, ay, bx, by) => {
  const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
  const t = L2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L2)) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
};
const KK = LASY.komorka;
/** Komórki próbki: co `co` komórek na prostokącie mapy (przesunięcie, żeby trafiały też w pierścień przy obrysie). */
function komorkiProbki(plan, co = 3) {
  const kmax = Math.ceil((plan.R + LASY.zapasTerenu) / KK), out = [];
  for (let ky = -kmax; ky < kmax; ky += co) for (let kx = -kmax + 1; kx < kmax; kx += co) out.push([kx, ky]);
  return out;
}
const iglaste = new Set(KATALOG_DRZEW.wpisy.map((w, i) => (w.grupa === 'iglaste' ? i : -1)).filter((i) => i >= 0));
// krzewy, podszyt i runo leśne (kłody, pniaki, głazy) stoją na osobnej, rzadszej siatce
const krzewiaste = new Set(KATALOG_DRZEW.wpisy.map((w, i) => (w.grupa === 'krzew' || w.grupa === 'podszyt' || w.grupa === 'runo' ? i : -1)).filter((i) => i >= 0));

test('katalog drzew: gatunki z umowy, pozycje gatunek-wariant, manifest nadpisuje wymiary modeli', () => {
  assert.equal(KATALOG_DRZEW.wpisy.length, GATUNKI.reduce((s, g) => s + g.warianty, 0));
  assert.equal(KATALOG_DRZEW.wpisy.length, 30);          // 20 z generatora + buk ×4 i suche ×2 (Easy Tree) + runo ×4
  assert.equal(katalogDrzew(null), KATALOG_DRZEW);
  for (const w of KATALOG_DRZEW.wpisy) {
    const g = KATALOG_DRZEW.wg[w.gatunek];
    assert.ok(w.wysokosc >= g.wysokosc[0] && w.wysokosc <= g.wysokosc[1], w.nazwa);
  }
  assert.equal(KATALOG_DRZEW.wpisy[indeksWpisu(KATALOG_DRZEW, 'sosna', 2)].nazwa, 'sosna-2');
  const k = katalogDrzew({ umowa: 'drzewa-1', gatunki: [{ nazwa: 'dab', warianty: 2 }], drzewa: [{ nazwa: 'dab-1', wysokosc: 14.2, rKorony: 5.1, rPnia: 0.4, lod: [{ wezel: 'drzewo__dab-1__lod0', trojkaty: 512 }] }, { nazwa: 'dab-2', wysokosc: 12 }] });
  assert.equal(k.wg.dab.wpisy.length, 2);
  assert.equal(k.wpisy[indeksWpisu(k, 'dab', 1)].wysokosc, 14.2);
  assert.equal(k.wpisy[indeksWpisu(k, 'dab', 1)].lod[0].trojkaty, 512);
  assert.equal(k.wpisy.length, 29);
});

for (const P of PRZYPADKI) {
  test(`mapa lasów (${P.nazwa}): powtarzalnie, las tylko za obrysem i na lądzie, pokrycie w przedziale`, () => {
    const { plan, mapa } = dla(P);
    const m2 = mapaLasow(plan);
    for (const k of ['las', 'laka', 'typ', 'wiek']) assert.ok(Buffer.from(mapa[k].buffer).equals(Buffer.from(m2[k].buffer)), `kanał ${k}`);
    assert.ok(mapa.x0 <= -(plan.R + 1600) + 1e-6 && mapa.x0 + mapa.W * mapa.krok >= plan.R + 1600 - 1e-6, 'prostokąt terenu warstwy gruntu');
    const L = mapa.liczby;
    assert.ok(L.pokrycie > 0.35 && L.pokrycie < 0.7, `pokrycie lasem ${L.pokrycie}`);
    // komórki lasu: za obrysem z zapasem, poza oczkami miasta, na lądzie (≥ odWody), poza korytarzami dróg
    const seg = mapa.odcinki.seg;
    let n = 0, laki = 0, lad = 0;
    for (let j = 0; j < mapa.H; j += 3) for (let i = 0; i < mapa.W; i += 3) {
      const x = mapa.x0 + (i + 0.5) * mapa.krok, y = mapa.y0 + (j + 0.5) * mapa.krok, k = j * mapa.W + i;
      const zaObr = Math.hypot(x, y) - promienObrysuZ(plan.obrys, x, y);
      const ladT = !mapa.brzeg.morze || mapa.brzeg.d - (x * mapa.brzeg.s[0] + y * mapa.brzeg.s[1]) > 0;
      if (zaObr > 300 && ladT) { lad++; if (mapa.laka[k] > 128) laki++; }
      if (!mapa.las[k]) continue;
      n++;
      assert.ok(zaObr > LASY.odMiasta * 0.9, `las przy obrysie (${x}, ${y}): ${zaObr.toFixed(1)} m`);
      const u = uzycieW(plan, x, y);
      assert.ok(u === 'poza' || u === 'brzeg', `las na oczku „${u}” (${x}, ${y})`);
      if (mapa.brzeg.morze) assert.ok(mapa.brzeg.d - (x * mapa.brzeg.s[0] + y * mapa.brzeg.s[1]) >= LASY.odWody, 'las przy morzu');
      for (let s = 0; s < mapa.odcinki.n; s++) {
        const o = s * 6;
        assert.ok(odlOdc(x, y, seg[o], seg[o + 1], seg[o + 2], seg[o + 3]) >= seg[o + 5] + LASY.odDrogi - 0.71 * mapa.krok, `las w korytarzu odcinka ${s} (${x}, ${y})`);
      }
    }
    assert.ok(n > 1000, `komórek lasu w próbce ${n}`);
    assert.ok(laki / lad > 0.05 && laki / lad < 0.8, `łąka: ${laki} / ${lad}`);
    assert.ok(mapa.typ.some((v) => v < 40) && mapa.typ.some((v) => v > 215), 'drzewostan od boru do liściastego');
  });

  test(`drzewa komórek (${P.nazwa}): pień za obrysem, na lądzie, poza drogami i polanami; powtarzalnie`, () => {
    const { plan, mapa } = dla(P);
    const W = plan.drogi.wezly;
    // wszystkie krawędzie grafu dróg w kratce 200 m (test dokładny: pień nie leży na jezdni żadnej drogi)
    const G = 200, kratka = new Map();
    for (const e of plan.drogi.krawedzie) {
      const A = W[e.a], B = W[e.b], r = e.szer / 2;
      for (let a = Math.floor((Math.min(A.x, B.x) - r) / G); a <= Math.floor((Math.max(A.x, B.x) + r) / G); a++) {
        for (let b = Math.floor((Math.min(A.y, B.y) - r) / G); b <= Math.floor((Math.max(A.y, B.y) + r) / G); b++) {
          const k = `${a},${b}`;
          if (!kratka.has(k)) kratka.set(k, []);
          kratka.get(k).push(e);
        }
      }
    }
    const rz = plan.rzeka;
    let drzew = 0;
    for (const [kx, ky] of komorkiProbki(plan, 4)) {
      const c = drzewaKomorki(mapa, KATALOG_DRZEW, kx, ky);
      for (let q = 0; q < c.n; q++) {
        const x = c.x[q], y = c.y[q];
        drzew++;
        assert.ok(x >= kx * KK - 4 && x <= (kx + 1) * KK + 4 && y >= ky * KK - 4 && y <= (ky + 1) * KK + 4, 'drzewo w swojej komórce');
        assert.ok(Math.hypot(x, y) > promienObrysuZ(plan.obrys, x, y) + 15, `drzewo przy obrysie (${x}, ${y})`);
        const u = uzycieW(plan, x, y);
        assert.ok(u === 'poza' || u === 'brzeg', `drzewo na oczku „${u}”`);
        assert.ok(komorkaMapy(mapa, 'las', x, y) > 0, `drzewo na polanie / poza lasem (${x}, ${y})`);
        if (mapa.brzeg.morze) assert.ok(mapa.brzeg.d - (x * mapa.brzeg.s[0] + y * mapa.brzeg.s[1]) >= LASY.odWody, 'drzewo przy morzu');
        if (rz?.punkty?.length > 1) {
          let d = Infinity;
          for (let k = 1; k < rz.punkty.length; k++) d = Math.min(d, odlOdc(x, y, rz.punkty[k - 1][0], rz.punkty[k - 1][1], rz.punkty[k][0], rz.punkty[k][1]));
          assert.ok(d - rz.szer / 2 >= LASY.odWody, `drzewo przy kanale: ${(d - rz.szer / 2).toFixed(1)} m`);
        }
        for (const e of kratka.get(`${Math.floor(x / G)},${Math.floor(y / G)}`) || []) {
          const A = W[e.a], B = W[e.b];
          assert.ok(odlOdc(x, y, A.x, A.y, B.x, B.y) >= e.szer / 2 + LASY.odDrogi - 1e-6, `pień na drodze ${e.klasa} (${x}, ${y})`);
        }
        assert.ok(wolnyPien(mapa, x, y), 'wolnyPien');
        assert.ok(c.skala[q] > 0 && Number.isFinite(c.kat[q]) && c.odcien[q] >= -1.5 && c.odcien[q] <= 1.5);
      }
    }
    assert.ok(drzew > 5000, `drzew w próbce ${drzew}`);
  });
}

test('ranga hierarchiczna: lista posortowana, prefiks 1/4 i 1/16 = rzadsza siatka (najmniejszy odstęp rośnie), rangaMaks = prefiks', () => {
  const { plan, mapa } = dla(PRZYPADKI[0]);
  // komórki w pełnym lesie (najwięcej drzew)
  const kand = komorkiProbki(plan, 2).map(([kx, ky]) => ({ kx, ky, c: drzewaKomorki(mapa, KATALOG_DRZEW, kx, ky) })).sort((a, b) => b.c.n - a.c.n).slice(0, 8);
  assert.ok(kand[0].c.n > 600, `najgęstsza komórka: ${kand[0].c.n}`);
  const minOdstep = (c, f) => {
    let m = Infinity;
    const n = prefiksRangi(c, f);
    for (let a = 0; a < n; a++) {
      if (krzewiaste.has(c.wpis[a])) continue;
      for (let b = a + 1; b < n; b++) if (!krzewiaste.has(c.wpis[b])) m = Math.min(m, Math.hypot(c.x[a] - c.x[b], c.y[a] - c.y[b]));
    }
    return m;
  };
  // punkt poziomu L ma rozrzut × min(2^L, rozrzutPoziomu) — w prefiksie 4^−L zostają tylko punkty poziomu ≥ L
  const d = KK / LASY.siatka, roz = 2 * LASY.rozrzut * d * (LASY.rozrzutPoziomu || 1);
  for (const { kx, ky, c } of kand) {
    for (let q = 1; q < c.n; q++) assert.ok(c.ranga[q] >= c.ranga[q - 1], 'posortowane po randze');
    const m1 = minOdstep(c, 1), m4 = minOdstep(c, 1 / 4), m16 = minOdstep(c, 1 / 16);
    assert.ok(m4 >= 2 * d - roz - 1e-3, `prefiks 1/4: odstęp ${m4.toFixed(2)} m`);
    assert.ok(m16 >= 4 * d - roz - 1e-3, `prefiks 1/16: odstęp ${m16.toFixed(2)} m`);
    assert.ok(m16 > m4 && m4 > m1, `odstęp rośnie: ${m1.toFixed(2)} < ${m4.toFixed(2)} < ${m16.toFixed(2)}`);
    // liczba w prefiksie ~ f (las równomiernie przerzedzony): 1/4 pełnej ± szum gęstości
    const n4 = prefiksRangi(c, 1 / 4);
    assert.ok(n4 > c.n * 0.12 && n4 < c.n * 0.42, `prefiks 1/4: ${n4} z ${c.n}`);
    // rangaMaks = prefiks pełnego wyniku
    const p = drzewaKomorki(mapa, KATALOG_DRZEW, kx, ky, { rangaMaks: 1 / 16 });
    assert.equal(p.n, prefiksRangi(c, 1 / 16));
    for (const k of ['x', 'y', 'wpis', 'skala', 'kat', 'ranga']) assert.deepEqual(Array.from(p[k]), Array.from(c[k].subarray(0, p.n)), k);
  }
});

test('komórka niezależna od sąsiadów i kolejności wołania (bufory robocze), inne ziarno — inny las', () => {
  const { plan, mapa } = dla(PRZYPADKI[1]);
  const kom = komorkiProbki(plan, 5).map(([kx, ky]) => [kx, ky, drzewaKomorki(mapa, KATALOG_DRZEW, kx, ky)]).filter((q) => q[2].n > 100).slice(0, 6);
  assert.ok(kom.length >= 3);
  const json = (c) => JSON.stringify(['x', 'y', 'wpis', 'skala', 'kat', 'odcien', 'ranga'].map((k) => Array.from(c[k])));
  for (const [kx, ky, c] of [...kom].reverse()) {
    drzewaKomorki(mapa, KATALOG_DRZEW, kx + 1, ky);                 // sąsiad przed
    assert.equal(json(drzewaKomorki(mapa, KATALOG_DRZEW, kx, ky)), json(c), `komórka ${kx},${ky}`);
  }
  const [kx, ky, c] = kom[0];
  assert.notEqual(json(drzewaKomorki(mapa, KATALOG_DRZEW, kx, ky, { ziarno: mapa.ziarno + 1 })), json(c));
});

test('gatunki zgodne z drzewostanem: bór — iglaste, liściasty — bez iglastych; skraj — krzewy i niższe drzewa', () => {
  const { plan, mapa } = dla(PRZYPADKI[0]);
  let bor = 0, borIgl = 0, lis = 0, lisIgl = 0, skrajKrz = 0, skraj = 0, srodekKrz = 0, srodek = 0;
  for (const [kx, ky] of komorkiProbki(plan, 3)) {
    const c = drzewaKomorki(mapa, KATALOG_DRZEW, kx, ky);
    for (let q = 0; q < c.n; q++) {
      const t = probkaMapy(mapa, 'typ', c.x[q], c.y[q]), g = probkaMapy(mapa, 'las', c.x[q], c.y[q]);
      const kr = krzewiaste.has(c.wpis[q]), ig = iglaste.has(c.wpis[q]);
      if (KATALOG_DRZEW.wpisy[c.wpis[q]].gatunek === 'krzew') { if (g < 0.5) skrajKrz++; else srodekKrz++; }
      if (g < 0.5) skraj++; else srodek++;
      if (kr) continue;
      if (t < 0.12) { bor++; if (ig) borIgl++; }
      if (t > 0.88) { lis++; if (ig) lisIgl++; }
    }
  }
  assert.ok(bor > 200 && lis > 200, `próbki: bór ${bor}, liściasty ${lis}`);
  assert.ok(borIgl / bor > 0.65, `bór: iglaste ${(borIgl / bor).toFixed(2)}`);
  assert.ok(lisIgl / lis < 0.15, `liściasty: iglaste ${(lisIgl / lis).toFixed(2)}`);
  assert.ok(skrajKrz / skraj > 2 * (srodekKrz / srodek), `krzewy na skraju ${(skrajKrz / skraj).toFixed(3)} wobec środka ${(srodekKrz / srodek).toFixed(3)}`);
});

// — wypełnienia z gatunkami drzew (miasto 6 km z planem: kwartały, strefy, parki, wyspy rond)
const PIERZEJE = (() => {
  const out = [];
  let idx = 20;
  for (const [kl, Ls, gl] of [['n', [24, 32, 44, 60, 80], 23.2], ['w', [24, 32, 44, 60, 80], 23.2], ['h', [32, 44, 60], 24.1], ['m', [96], 48.1]]) {
    for (const L of Ls) {
      const dl = kl === 'm' ? 112.1 : L + 5.2;
      out.push({ klocek: `lz-pz-${L}-${kl}`, klasa: kl, dl, gl, yF: -gl / 2, xMin: -dl / 2, xMax: dl / 2, idx: idx++ });
    }
  }
  return out;
})();
const SPIS = [...JSON.parse(readFileSync(new URL('./helpers/lzSpis.json', import.meta.url), 'utf8')).modele,
  ...PIERZEJE.map((e) => ({ nazwa: e.klocek, rodzaj: 'pierzeja', oczka: [0, 0], rzut: [e.dl, e.gl], klasa: e.klasa, luk: { yF: e.yF, xMin: e.xMin, xMax: e.xMax } }))];
const KATALOG = katalogPropow(JSON.parse(readFileSync(new URL('../dema/propy-miasta/modele/propy-neon.json', import.meta.url), 'utf8')));
const rzutPozycji = (p) => p.rzut || (p.rodzaj === 'ccg' ? (() => { const k = KATALOG_STREF.find((q) => q.klocek === `ccg-wieza-${String(p.odmiana).padStart(2, '0')}`); return k ? [k.dl, k.gl] : null; })() : null);
function odlOdBudynkow(u) {
  const K = 100, kratka = new Map();
  for (const p of u.pozycje) {
    const rz = rzutPozycji(p);
    if (!rz) continue;
    for (const q of stopkiBudynku({ x: p.x, y: p.y, obrot: p.obrot, dl: rz[0], gl: rz[1], luk: p.luk }, 3)) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const [x, y] of q) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      for (let a = Math.floor(x0 / K); a <= Math.floor(x1 / K); a++) for (let b = Math.floor(y0 / K); b <= Math.floor(y1 / K); b++) {
        const k = `${a},${b}`;
        if (!kratka.has(k)) kratka.set(k, []);
        kratka.get(k).push(q);
      }
    }
  }
  const wCz = (q, x, y) => { let w = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > y) !== (q[j][1] > y) && x < ((q[j][0] - q[i][0]) * (y - q[i][1])) / (q[j][1] - q[i][1]) + q[i][0]) w = !w; return w; };
  return (x, y) => {
    let m = Infinity;
    for (let a = Math.floor((x - 10) / K); a <= Math.floor((x + 10) / K); a++) for (let b = Math.floor((y - 10) / K); b <= Math.floor((y + 10) / K); b++) {
      for (const q of kratka.get(`${a},${b}`) || []) {
        if (wCz(q, x, y)) return 0;
        for (let i = 0; i < q.length; i++) { const A = q[i], B = q[(i + 1) % q.length]; m = Math.min(m, odlOdc(x, y, A[0], A[1], B[0], B[1])); }
      }
    }
    return m;
  };
}

test('wypełnienia z gatunkami: null — dawne drzewa (wynik jak bez opcji), katalog — drzewa „las” ≥ 4 m od ścian, parki z krzewami, wyspy jednym gatunkiem', () => {
  const rek = { dir: [0, 0, 1], ...MIASTO.rek };
  const cele = () => (cityTargets ? cityTargets([rek], 6000) : structuredClone(NAGRANE[MIASTO.nazwa]));
  const plan = planMiasta(rek, cele());
  const u = ukladMiasta(rek, cele(), { plan, lz: { modele: SPIS } });
  const opcje = { katalog: KATALOG, ziarno: 7126, plan };
  const bez = wypelnieniaMiasta(u, opcje), zNull = wypelnieniaMiasta(u, { ...opcje, gatunki: null });
  const kl = (w) => JSON.stringify({ propy: w.propy, miejsca: w.miejsca, liczby: { ...w.liczby, czasMs: 0, czasy: null } });
  assert.equal(kl(zNull), kl(bez), 'gatunki: null = wynik bez opcji');
  assert.ok(!bez.propy.some((p) => p.rodzina === 'las'));
  const z = wypelnieniaMiasta(u, { ...opcje, gatunki: KATALOG_DRZEW });
  const las = z.propy.filter((p) => p.rodzina === 'las');
  assert.ok(las.length > 1000, `drzew „las”: ${las.length}`);
  assert.ok(!z.propy.some((p) => p.rodzina === 'drzewo' && p.wariant !== 3), 'dawne drzewa zostają tylko w kratach placów (wariant 3)');
  for (const p of las) {
    assert.ok(KATALOG_DRZEW.wg[p.gatunek] && p.wariant >= 1 && p.wariant <= KATALOG_DRZEW.wg[p.gatunek].warianty, JSON.stringify(p));
    assert.ok(p.skala > 0 && Number.isFinite(p.x) && Number.isFinite(p.y), JSON.stringify(p));
  }
  // drzewa poza parkami: te same miejsca co dawne drzewa (zmienia się tylko gatunek); ≥ 4 m od ścian
  const parki = parkiPlanu(plan);
  const wParku = (x, y) => parki.some((pk) => pk.czworokaty.some((q) => { let w = false; for (let i = 0, j = 3; i < 4; j = i++) if ((q[i][1] > y) !== (q[j][1] > y) && x < ((q[j][0] - q[i][0]) * (y - q[i][1])) / (q[j][1] - q[i][1]) + q[i][0]) w = !w; return w; }));
  const klucz = (p) => `${p.x},${p.y}`;
  // dawne drzewa poza parkami bez tych, które zostały propem `drzewo` (pierścień drzew w kratach na placach)
  const wKratach = new Set(z.propy.filter((p) => p.rodzina === 'drzewo').map(klucz));
  const dawne = new Set(bez.propy.filter((p) => p.rodzina === 'drzewo' && !wKratach.has(klucz(p)) && !wParku(p.x, p.y)).map(klucz));
  const nowe = new Set(las.filter((p) => !wParku(p.x, p.y)).map(klucz));
  assert.deepEqual([...nowe].sort(), [...dawne].sort(), 'drzewa poza parkami w tych samych miejscach');
  const odl = odlOdBudynkow(u);
  for (const p of las) {
    const g = KATALOG_DRZEW.wg[p.gatunek].grupa;
    if (g === 'krzew' || g === 'podszyt') continue;
    const d = odl(p.x, p.y);
    assert.ok(d >= WYPELNIENIA.drzewa.odBudynku - 0.1, `${p.gatunek} ${d.toFixed(2)} m od ściany (${p.x}, ${p.y})`);
  }
  // parki: gęstsze zagajniki, krzewy i podszyt
  const wParkach = las.filter((p) => wParku(p.x, p.y));
  const drzewParkDawne = bez.propy.filter((p) => p.rodzina === 'drzewo' && wParku(p.x, p.y)).length;
  assert.ok(wParkach.filter((p) => !['krzew', 'podszyt'].includes(p.gatunek)).length > drzewParkDawne, 'zagajniki gęstsze niż dawne');
  assert.ok(wParkach.some((p) => p.gatunek === 'krzew') && wParkach.some((p) => p.gatunek === 'podszyt'), 'krzewy i podszyt w parkach');
  // wyspy rond: jeden gatunek na pierścień (najwyżej dwa gatunki na wyspę)
  for (const r of plan.ronda || []) {
    const g = new Set(las.filter((p) => Math.hypot(p.x - r.x, p.y - r.y) < Math.max(r.a, r.b)).map((p) => p.gatunek));
    assert.ok(g.size <= 2, `wyspa ronda: ${[...g].join(', ')}`);
  }
  // powtarzalnie
  assert.equal(kl(wypelnieniaMiasta(u, { ...opcje, gatunki: KATALOG_DRZEW })), kl(z));
});

test('materiał gruntu z mapą pokrycia (lasy): WGSL buduje się w Node — próbka tekstury poziomu 0, bez mapy kod jak dawniej', async () => {
  globalThis.window = globalThis.window || {};
  const THREE = await import('three/webgpu');
  const { utworzMaterialGruntu, ustawPokrycie } = await import('../src/3d/miasto/gruntMiasta3D.js');
  const { RODZAJE } = await import('../src/game/cityPlan/grunt/przekroje.js');
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  const wgsl = (material) => {
    const g = new THREE.BufferGeometry();
    for (const [n, k] of [['position', 3], ['normal', 3], ['pow', 4], ['noc', 4]]) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(3 * k), k));
    const b = renderer.backend.createNodeBuilder(new THREE.Mesh(g, material), renderer);
    b.material = material; b.scene = new THREE.Scene(); b.camera = new THREE.OrthographicCamera(); b.context.material = material;
    b.build();
    return b.fragmentShader;
  };
  const zMapa = utworzMaterialGruntu({ rodzaje: RODZAJE, pokrycie: true });
  const f = wgsl(zMapa.material);
  assert.match(f, /textureSampleLevel/, 'próbka mapy pokrycia (poziom 0)');
  assert.ok(zMapa.U.pokrycie, 'U.pokrycie');
  const { mapa } = dla(PRZYPADKI[0]);
  const dane = new Uint8Array(mapa.W * mapa.H * 4);
  for (let k = 0; k < mapa.W * mapa.H; k++) { dane[4 * k] = mapa.las[k]; dane[4 * k + 1] = mapa.laka[k]; dane[4 * k + 2] = mapa.typ[k]; dane[4 * k + 3] = mapa.wiek[k]; }
  assert.ok(ustawPokrycie(zMapa.U, { dane, W: mapa.W, H: mapa.H, x0: mapa.x0, y0: mapa.y0, krok: mapa.krok }, [-1, 1]));
  assert.equal(zMapa.U.pokrycie.wezel.value.image.width, mapa.W);
  const bez = utworzMaterialGruntu({ rodzaje: RODZAJE });
  assert.ok(!bez.U.pokrycie && !/textureSampleLevel/.test(wgsl(bez.material)), 'bez mapy — bez tekstury pokrycia');
});
