// Generator statków 3D (demo `dema/statki-3d.html`) — PŁYTA PANCERZA: pola w rzucie (gen/pancerz/pola.js), płyta
// (gen/pancerz/plyta.js) i stanowisko (warianty/plyta). Wszystko w Node, bez GPU; testy nie mierzą czasu ściany.
// node --test tests/statki3dPlyta.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { WARSTWY, MATERIALY, LICO, normalizujSpec, poziomySpec } from '../dema/statki-3d/gen/kontrakt.js';
import { pole, prostokat, zetnijRogi, czyWypukly, odsun, linieObrysu, odlegloscOdObrysu, lustroY } from '../dema/statki-3d/gen/geom/wielokat.js';
import { liczTrojkaty, pudloCzesci } from '../dema/statki-3d/gen/geom/siatka.js';
import { wypieczAO } from '../dema/statki-3d/gen/ao.js';
import {
  KR, kawalek, przytnijKawalek, tnijProsta, tnijLamana, wytnijOtwor, czescWspolna, zawieraWielokat, nachodzi, ramaObrysu,
  odsunKawalek, paskiKrawedzi, poleKawalkow, pudloUV,
} from '../dema/statki-3d/gen/pancerz/pola.js';
import { stworzUV } from '../dema/statki-3d/gen/pancerz/uklad.js';
import { zbudujPlyte, lustroPlyty, parametryPlyty, WZOR_BEZ_LINII } from '../dema/statki-3d/gen/pancerz/plyta.js';
import { zbudujOkret } from '../dema/statki-3d/warianty/plyta/index.js';
import { zbudujOkret as zbudujZero } from '../dema/statki-3d/warianty/zero/index.js';

const blisko = (a, b, eps, co = '') => assert.ok(Math.abs(a - b) <= eps, `${co} oczekiwane ${b} ± ${eps}, jest ${a}`);
const SPEC = normalizujSpec({ klucz: 'test-plyty' });
const KWADRAT = prostokat(0, 0, 100, 60);

/** Każdy kawałek wypukły, w obiegu przeciwnym do zegara, z rodzajem na każdej krawędzi. */
function poprawne(kawalki, co) {
  for (const k of kawalki) {
    assert.ok(czyWypukly(k.w, 1e-6), `${co}: kawałek wypukły`);
    assert.equal(k.f.length, k.w.length, `${co}: rodzaj na każdej krawędzi`);
    for (const f of k.f) assert.ok(Number.isInteger(f) && f >= 0 && f <= 7, `${co}: rodzaj krawędzi ${f}`);
  }
}
/** Suma długości krawędzi danego rodzaju. */
function dlugosc(kawalki, rodzaj) {
  let s = 0;
  for (const k of kawalki) for (let i = 0; i < k.w.length; i++) {
    if (k.f[i] !== rodzaj) continue;
    const a = k.w[i], b = k.w[(i + 1) % k.w.length];
    s += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return s;
}

// ───────────────────────────────────────────── czystość modułów

test('płyta: moduły są czyste — bez three, DOM, Math.random i zegara', () => {
  for (const p of ['gen/pancerz/pola.js', 'gen/pancerz/uklad.js', 'gen/pancerz/detale.js', 'gen/pancerz/plyta.js', 'warianty/plyta/index.js']) {
    const kod = readFileSync(new URL(`../dema/statki-3d/${p}`, import.meta.url), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    assert.ok(!/from\s+['"]three/.test(kod), `${p}: import three`);
    assert.ok(!/Math\.random/.test(kod), `${p}: Math.random`);
    assert.ok(!/\b(window|document|navigator)\s*\./.test(kod), `${p}: DOM`);
    assert.ok(!/performance\.now|Date\.now/.test(kod), `${p}: zegar`);
    assert.ok(!/obraz\//.test(kod), `${p}: generator nie importuje modułów obrazu`);
  }
});

// ───────────────────────────────────────────── pola w rzucie

test('pola: przycięcie przenosi rodzaje krawędzi, nowa krawędź dostaje rodzaj cięcia', () => {
  const k = kawalek(KWADRAT, [KR.ZEWN, KR.ROW, KR.STYK, KR.ZEWN]);
  const a = przytnijKawalek(k, 1, 0, 40, KR.ROWEK);                       // zostaje x ≤ 40
  blisko(pole(a.w), 40 * 60, 1e-9, 'pole');
  assert.deepEqual(a.f.slice().sort(), [KR.ROWEK, KR.STYK, KR.ZEWN, KR.ZEWN].sort());
  // krawędź na prostej cięcia ma rodzaj cięcia
  for (let i = 0; i < a.w.length; i++) {
    const p = a.w[i], q = a.w[(i + 1) % a.w.length];
    if (Math.abs(p[0] - 40) < 1e-9 && Math.abs(q[0] - 40) < 1e-9) assert.equal(a.f[i], KR.ROWEK);
  }
  assert.equal(przytnijKawalek(k, 1, 0, 200, KR.ROWEK), k, 'cięcie obok — ten sam kawałek');
  assert.equal(przytnijKawalek(k, 1, 0, -5, KR.ROWEK), null, 'nic nie zostało');
  // cięcie dokładnie przez wierzchołki nie zostawia krawędzi zerowej długości
  const t = przytnijKawalek(k, 60, -100, 0, KR.ROWEK);
  assert.equal(t.w.length, 3);
  assert.throws(() => kawalek(KWADRAT.slice().reverse(), KR.ZEWN));
  const [l, p] = tnijProsta([k], 0, 1, 25, KR.ROWEK);
  blisko(poleKawalkow(l) + poleKawalkow(p), 6000, 1e-9, 'cięcie prostą zachowuje pole');
});

test('pola: cięcie łamaną Z — strony wklęsłe dzielone szwem po dwusiecznej, pola się nie gubią', () => {
  const k = kawalek(KWADRAT, KR.OBWODKA);
  // Z: prosto na y = 20, skos 45° do y = 34, prosto
  const lam = [[-1e4, 20], [40, 20], [54, 34], [1e4, 34]];
  const [lewa, prawa] = tnijLamana([k], lam, KR.ROWEK);
  poprawne(lewa, 'lewa'); poprawne(prawa, 'prawa');
  blisko(poleKawalkow(lewa) + poleKawalkow(prawa), 6000, 1e-6, 'suma pól');
  // lewa strona (nad łamaną): 40·40 + 46·26 + trapez skosu
  blisko(poleKawalkow(lewa), 40 * 40 + 46 * 26 + (40 + 26) * 14 / 2, 1e-6, 'pole nad łamaną');
  assert.equal(lewa.length, 2, 'strona z jednym wierzchołkiem wklęsłym = dwa kawałki');
  assert.equal(prawa.length, 2);
  const dlLamanej = 40 + 14 * Math.SQRT2 + 46;
  blisko(dlugosc(lewa, KR.ROWEK), dlLamanej, 1e-6, 'rowek po lewej = długość łamanej w polu');
  blisko(dlugosc(prawa, KR.ROWEK), dlLamanej, 1e-6, 'rowek po prawej');
  assert.ok(dlugosc(lewa, KR.SZEW) > 1 && dlugosc(prawa, KR.SZEW) > 1, 'szwy po dwusiecznych');
  // po odsunięciu o pół rowka kawałki jednego pola dalej stykają się szwem: pole = pole strony − pas wzdłuż łamanej
  for (const [strona, nazwa] of [[lewa, 'lewa'], [prawa, 'prawa']]) {
    const odsuniete = strona.map((q) => odsunKawalek(q, (f) => (f === KR.ROWEK ? 0.5 : 0)));
    const ubytek = poleKawalkow(strona) - poleKawalkow(odsuniete);
    blisko(ubytek, 0.5 * dlLamanej, 0.12, `${nazwa}: ubytek = pas pół rowka wzdłuż łamanej (naroża ±)`);
    // szew wspólny: końce szwu obu kawałków po odsunięciu pokrywają się
    const konce = odsuniete.map((q) => q.w.filter((_, i) => q.f[i] === KR.SZEW || q.f[(i + q.w.length - 1) % q.w.length] === KR.SZEW));
    for (const p of konce[0]) assert.ok(konce[1].some((r) => Math.hypot(p[0] - r[0], p[1] - r[1]) < 1e-6), `${nazwa}: punkt szwu ma parę`);
  }
  // L (dwa skręty w tę samą stronę): narożnik wypukły to jeden kawałek, reszta — trzy
  const [l2, p2] = tnijLamana([k], [[1e4, 30], [70, 30], [60, 40], [60, 1e4]], KR.ROWEK);
  blisko(poleKawalkow(l2) + poleKawalkow(p2), 6000, 1e-6, 'L: suma pól');
  assert.deepEqual([l2.length, p2.length].sort(), [1, 3]);
});

test('pola: otwór, rama, pasy przy krawędziach, część wspólna', () => {
  const k = kawalek(KWADRAT, KR.OBWODKA);
  const otwor = prostokat(30, 20, 55, 32);
  const reszta = wytnijOtwor([k], otwor, KR.KIESZEN);
  poprawne(reszta, 'otwór');
  assert.equal(reszta.length, 4);
  blisko(poleKawalkow(reszta), 6000 - 25 * 12, 1e-6, 'pole bez otworu');
  blisko(dlugosc(reszta, KR.KIESZEN), 2 * (25 + 12), 1e-6, 'krawędź kieszeni = obwód otworu');
  assert.ok(!nachodzi(reszta, otwor), 'nic nie zostało w otworze');
  assert.ok(zawieraWielokat(reszta, prostokat(60, 5, 90, 50)) && !zawieraWielokat(reszta, prostokat(40, 10, 70, 40)));
  blisko(poleKawalkow(czescWspolna([k], prostokat(80, 40, 140, 90), KR.NAKLADKA)), 20 * 20, 1e-9, 'część wspólna');

  // rama: pasy przy krawędziach + wnętrze = cała płyta; wnętrze = obrys odsunięty o szerokość ramy
  const obrys = zetnijRogi([[0, 0], [150, 0], [130, 85], [-20, 85]], [7, 7, 0, 0]);
  const typy = obrys.map((_, i) => (i % 2 ? KR.ZEWN : KR.ROW));
  const { paski, wnetrze } = ramaObrysu(obrys, typy, 5.5);
  assert.equal(paski.length, obrys.length);
  poprawne(paski.filter(Boolean).concat([wnetrze]), 'rama');
  blisko(poleKawalkow(paski.filter(Boolean)) + pole(wnetrze.w), pole(obrys), 1e-6, 'rama + wnętrze');
  blisko(pole(wnetrze.w), pole(odsun(obrys, 5.5)), 1e-6, 'wnętrze = obrys odsunięty');
  assert.ok(wnetrze.f.every((f) => f === KR.OBWODKA));
  paski.forEach((p, i) => {
    assert.ok(p.f.includes(typy[i]), `pas ${i} trzyma rodzaj krawędzi płyty`);
    assert.ok(p.f.includes(KR.OBWODKA) && p.f.includes(KR.SZEW), `pas ${i}: rowek obwódki i szwy naroży`);
  });
  // w pasie odległość od brzegu płyty daje JEGO krawędź — liniowo (materiał dostaje ją z wierzchołków bez podziału)
  const linie = linieObrysu(obrys);
  paski.forEach((p, i) => {
    const l = linie[i];
    for (const q of p.w) blisko(odlegloscOdObrysu(linie, q[0], q[1]), l[2] - l[0] * q[0] - l[1] * q[1], 1e-6, `pas ${i}: najbliższa krawędź`);
  });
  const falc = paskiKrawedzi(kawalek(KWADRAT, [KR.NAKLADKA, KR.NAKLADKA, KR.SZEW, KR.ROWEK]), (f) => f === KR.NAKLADKA, 2);
  assert.equal(falc.length, 2);
  blisko(poleKawalkow(falc), 100 * 2 + 60 * 2 - 2 * 2, 1e-6, 'falc: dwa pasy ze stykiem po dwusiecznej');
  const bb = pudloUV([k], [0, 1]);
  blisko(bb.u1 - bb.u0, 60, 1e-9); blisko(bb.v1 - bb.v0, 100, 1e-9);
  const uv = stworzUV([3, 4]);
  const p = uv.naXY(...uv.naUV([12, -7]));
  blisko(p[0], 12, 1e-9); blisko(p[1], -7, 1e-9);
});

// ───────────────────────────────────────────── płyta

const OPIS_SKRZYDLA = () => {
  const wz = [[-155, -105], [-8, -105], [15, -20], [-175, -20]];
  const obrys = zetnijRogi(wz, [7, 7, 0, 0]);
  return { id: 7, obrys, zGora: 20, krawedzie: ['zewn', 'zewn', 'zewn', 'zewn', 'row', 'zewn'], uklad: { wieze: 1 } };
};
const OPIS_ZEBA = () => ({
  id: 3, obrys: [[40, -62], [165, -30], [165, 61], [10, 61], [10, 28]], zGora: 30,
  krawedzie: ['zewn', 'zewn', 'row', 'styk', 'zewn'], polac: { krawedz: 0, szer: 21, kat: 45 },
  pasy: [{ nx: 1, ny: 0, d0: 112, d1: 122 }],
});

/** Sprawdza kontrakt części i zwraca zebrane wierzchołki: { x, y, z, nz, lico, id, wzor, kr, material, warstwa }. */
function wierzcholki(czesci, co) {
  const lista = [];
  for (const c of czesci) {
    assert.ok(WARSTWY.includes(c.warstwa), `${co}: warstwa ${c.warstwa}`);
    assert.ok(MATERIALY[c.material], `${co}: materiał ${c.material}`);
    const n = c.pos.length / 3;
    assert.ok(c.pos instanceof Float32Array && c.nor instanceof Float32Array && c.dane instanceof Float32Array && c.dane2 instanceof Float32Array && c.idx instanceof Uint32Array);
    assert.equal(c.nor.length, n * 3); assert.equal(c.dane.length, n * 4); assert.equal(c.dane2.length, n * 4);
    assert.equal(c.idx.length % 3, 0);
    for (let i = 0; i < c.idx.length; i++) assert.ok(c.idx[i] < n, `${co}: indeks w zakresie`);
    for (let i = 0; i < n; i++) {
      const x = c.pos[i * 3], y = c.pos[i * 3 + 1], z = c.pos[i * 3 + 2];
      const nx = c.nor[i * 3], ny = c.nor[i * 3 + 1], nz = c.nor[i * 3 + 2];
      assert.ok(Number.isFinite(x + y + z + nx + ny + nz), `${co}: bez NaN`);
      blisko(Math.hypot(nx, ny, nz), 1, 1e-4, `${co}: normalna jednostkowa`);
      lista.push({ x, y, z, nz, lico: c.dane[i * 4 + 3], id: c.dane[i * 4 + 2], ton: c.dane[i * 4], wzor: c.dane2[i * 4 + 3], kr: c.dane2[i * 4 + 2], material: c.material, warstwa: c.warstwa });
    }
    // obieg trójkąta zgodny z normalną (przód na zewnątrz)
    for (let i = 0; i < c.idx.length; i += 3) {
      const a = c.idx[i] * 3, b = c.idx[i + 1] * 3, d = c.idx[i + 2] * 3;
      const ux = c.pos[b] - c.pos[a], uy = c.pos[b + 1] - c.pos[a + 1], uz = c.pos[b + 2] - c.pos[a + 2];
      const vx = c.pos[d] - c.pos[a], vy = c.pos[d + 1] - c.pos[a + 1], vz = c.pos[d + 2] - c.pos[a + 2];
      const kx = uy * vz - uz * vy, ky = uz * vx - ux * vz, kz = ux * vy - uy * vx;
      const dl = Math.hypot(kx, ky, kz);
      if (dl < 2e-3) continue;                                           // drzazga podziału (punkt wstawiony na krawędzi): pole ~0, kierunek z szumu float32
      assert.ok((kx * c.nor[a] + ky * c.nor[a + 1] + kz * c.nor[a + 2]) / dl > 0.5, `${co}: obieg trójkąta zgodny z normalną (${c.warstwa}/${c.material})`);
    }
  }
  return lista;
}

test('płyta: gruba, warstwowa — krawędź, faza, okap, podkładka i listwa, rowki jako geometria', () => {
  const opis = OPIS_SKRZYDLA();
  const w = zbudujPlyte(opis, SPEC);
  const par = w.parametry;
  const V = wierzcholki(w.czesci, 'skrzydło');
  const g = SPEC.gruboscPlyty;
  assert.ok(g >= 8 && g <= 10, 'płyta bazowa 8–10 j.');
  blisko(par.warstwa, 2.4, 0.2, 'warstwa pól');
  assert.ok(par.faza >= 0.15 * g && par.faza <= 0.25 * g, 'wąska faza górna');
  // wysokości: lico na zGora, nakładki wyżej o 2–4 j. (+ detale), spód = lico − grubość − podkładka − listwa
  const zMin = Math.min(...V.map((v) => v.z)), zMax = Math.max(...V.map((v) => v.z));
  blisko(zMin, opis.zGora - g - par.szczelina - par.listwa, 1e-4, 'spód listwy');
  assert.ok(zMax > opis.zGora + 2 && zMax < opis.zGora + 8, `druga warstwa i detale nad licem: ${zMax - opis.zGora}`);
  assert.ok(par.wysNakladki >= 2 && par.wysNakladki <= 3 && par.wysPokrywy >= 2 && par.wysPokrywy <= 4, 'nakładki wyższe o 2–4 j.');
  // nic nie wystaje poza obrys w rzucie (poza lampkami na ścianie: < 0,6 j.)
  const linie = linieObrysu(opis.obrys);
  // …i poza zębem krawędzi: wysunięty odcinek grubej krawędzi (2,6 j.), tylko przy głównej krawędzi, poniżej lica
  const poza = V.filter((v) => odlegloscOdObrysu(linie, v.x, v.y) <= -0.6);
  assert.ok(poza.length >= 8, 'ząb krawędzi wystaje poza obrys');
  for (const v of poza) {
    assert.ok(odlegloscOdObrysu(linie, v.x, v.y) > -2.6 * par.skala - 0.1, 'ząb krawędzi wystaje najwyżej 2,6 j.');
    assert.ok(v.y < -105 && v.z < opis.zGora - 1 && v.z > opis.zGora - g, 'ząb: przy głównej krawędzi, w grubości płyty, pod licem');
  }
  const bezZeba = wierzcholki(zbudujPlyte({ ...opis, uklad: { ...(opis.uklad || {}), zab: false } }, SPEC).czesci, 'skrzydło bez zęba');
  for (const v of bezZeba) assert.ok(odlegloscOdObrysu(linie, v.x, v.y) > -0.6, 'wierzchołek w obrysie płyty');
  // krawędź zewnętrzna: ściana pionowa NA obrysie od spodu płyty do fazy, faza kończy się `faza` j. w głąb na licu
  const naKrawedzi = V.filter((v) => v.material === 'pancerz' && v.warstwa === 'pancerz' && Math.abs(v.y + 105) < 1e-4);
  const zSciany = naKrawedzi.map((v) => v.z);
  blisko(Math.max(...zSciany), opis.zGora - par.faza, 1e-4, 'ściana krawędzi sięga do fazy');
  assert.ok(Math.min(...zSciany) <= opis.zGora - g + 0.4 * par.faza + 1e-4, 'ściana krawędzi ma pełną grubość płyty');
  assert.ok(V.some((v) => v.lico === LICO.FAZA && Math.abs(v.z - opis.zGora) < 1e-4 && Math.abs(v.y + 105 - par.faza) < 1e-4), 'faza: krawędź na licu');
  // okap i szczelina cienia: podkładka (ciemna) cofnięta o ~okap, listwa pod krawędzią cofnięta mniej
  const podkladka = V.filter((v) => v.material === 'maszynownia');
  assert.ok(podkladka.length > 0);
  assert.ok(Math.min(...podkladka.map((v) => v.y)) >= -105 + 0.7 * SPEC.okap, 'podkładka cofnięta pod okap');
  blisko(w.podpora.z, opis.zGora - g - par.szczelina, 1e-9, 'podpora: spód podkładki');
  assert.ok(pole(w.podpora.obrys) < pole(opis.obrys) && czyWypukly(w.podpora.obrys));
  // krawędź przy rowie: prosta ściana (mała faza) w licu obrysu na całej grubości, a między warstwami ciemne
  // przekładki cofnięte o `cofniecieRow` — widać warstwy
  const przyRowie = V.filter((v) => v.warstwa === 'pancerz' && Math.abs(v.nz) < 0.1 && v.y > -20 - par.cofniecieRow - 1e-3 && v.y < -20 + 1e-3);
  const wLicu = przyRowie.filter((v) => v.material === 'pancerz' && Math.abs(v.y + 20) < 1e-4);
  assert.ok(wLicu.some((v) => v.z > opis.zGora - par.warstwa - 1e-3), 'warstwa pól przy rowie na obrysie');
  blisko(Math.min(...wLicu.map((v) => v.z)), opis.zGora - g, 1e-4, 'ściana przy rowie prosta do spodu płyty');
  const przekladki = przyRowie.filter((v) => v.material === 'pancerzCiemny' && Math.abs(v.y + 20 + par.cofniecieRow) < 1e-4);
  const zPrzekladek = [...new Set(przekladki.map((v) => v.z.toFixed(2)))];
  assert.ok(zPrzekladek.length >= 4, `dwie cofnięte przekładki między warstwami: poziomy ${zPrzekladek.join(', ')}`);
  assert.ok(!V.some((v) => v.material === 'pancerzCiemny' && v.warstwa === 'pancerz' && Math.abs(v.nz) < 0.1 && Math.abs(v.y + 105) < 1e-4), 'krawędź zewnętrzna bez ciemnych przekładek — jedna czysta ściana');
  // rowki są geometrią: ciemne dno na głębokości rowka i ciemne ściany; lico nie ma rysowanych linii (ziarno ≥ WZOR_BEZ_LINII)
  const dno = V.filter((v) => v.material === 'pancerzCiemny' && v.lico === LICO.DNO && Math.abs(v.z - (opis.zGora - par.glebRowka)) < 1e-4);
  assert.ok(dno.length >= 12, `dno rowków: ${dno.length} wierzchołków`);
  assert.ok(V.some((v) => v.material === 'pancerzCiemny' && v.lico === LICO.BOK), 'ciemne ściany rowków');
  for (const v of V) {
    if (v.material !== 'pancerz' && v.material !== 'pancerzCiemny') continue;
    assert.equal(v.id, opis.id, 'id płyty');
    if (v.wzor !== 0) assert.equal(v.wzor, WZOR_BEZ_LINII + opis.id, 'układ płyty bez rysowanych linii');
  }
  // układ płyty wypełniony: lico zna oś i odległość od krawędzi SWOJEGO POLA (brud i przetarcia przy każdej linii
  // podziału): 0 na krawędzi pola, rośnie w głąb, nigdy większa niż odległość od krawędzi płyty; w pasie ramy przy
  // krawędzi zewnętrznej to dokładnie odległość od krawędzi płyty
  const lico = V.filter((v) => v.material === 'pancerz' && v.warstwa === 'pancerz' && v.lico === LICO.LICO && v.nz > 0.99 && Math.abs(v.z - opis.zGora) < 1e-4);
  assert.ok(lico.length > 50);
  let naKrawedziPola = 0, wGlebi = 0;
  for (const v of lico) {
    assert.equal(v.wzor, WZOR_BEZ_LINII + opis.id);
    const odPlyty = odlegloscOdObrysu(linie, v.x, v.y);
    // (dalej niż pas brudu liczba nie musi być dokładna — materiał czyta ją tylko do ~4,5 j.)
    assert.ok(v.kr >= 0 && (v.kr >= par.ramaBrudu - 1e-3 || v.kr <= Math.max(odPlyty, 0) + 2e-3), `odległość od krawędzi pola ${v.kr} ≤ od krawędzi płyty ${odPlyty}`);
    if (odPlyty < par.rama / 2 - par.rowek) blisko(v.kr, odPlyty, 2e-3, 'pas ramy: odległość od krawędzi płyty');
    if (v.kr < par.fazaPola + 1e-3) naKrawedziPola++;                     // lico zaczyna się za fazą pola
    if (v.kr >= par.ramaBrudu - 1e-3) wGlebi++;
  }
  assert.ok(naKrawedziPola > 40 && wGlebi > 20, `wierzchołki na krawędziach pól ${naKrawedziPola}, w głębi pól ${wGlebi}`);
  // budżet i miary
  assert.equal(w.miary.trojkaty, liczTrojkaty(w.czesci));
  assert.ok(w.miary.trojkaty > 800 && w.miary.trojkaty < 9000, `trójkąty na płytę: ${w.miary.trojkaty}`);
  assert.ok(w.miary.pola >= 4 && w.miary.pola <= 14, `pól kilka–kilkanaście, nie mozaika: ${w.miary.pola}`);
  assert.ok(w.miary.nakladki >= 1 && w.miary.kieszenie >= 1 && w.miary.lampki >= 1);
});

test('płyta: kompozycja — druga warstwa zajmuje wyraźną część pola, wolne pola nie kolidują z rzeźbą', () => {
  const opis = OPIS_SKRZYDLA();
  const w = zbudujPlyte(opis, SPEC);
  const p = w.plyta;
  const udzial = p.nakladki.reduce((s, n) => s + n.pole, 0) / p.pole;
  assert.ok(udzial > 0.2 && udzial < 0.65, `druga warstwa: ${(udzial * 100).toFixed(0)}% pola płyty`);
  assert.ok(p.nakladki.some((n) => n.rodzaj === 'pokrywa'), 'pokrywa');
  let zLatami = 0;
  for (let id = 1; id <= 6; id++) if (zbudujPlyte({ ...opis, id }, SPEC).plyta.nakladki.some((n) => n.rodzaj === 'lata')) zLatami++;
  assert.ok(zLatami >= 4, `łaty drugiej warstwy na większości płyt: ${zLatami} z 6`);
  const typy = p.wolne.map((x) => x.typ).sort();
  assert.deepEqual(typy, ['godlo', 'napis', 'wieza'], 'wolne pola: godło, napis, wieża');
  const linie = linieObrysu(opis.obrys);
  const przecina = (a, b) => nachodzi([kawalek(a, 0)], b, 1e-6);
  for (const x of p.wolne) {
    assert.ok(czyWypukly(x.obrys) && x.wymiary[0] > 20 && x.wymiary[1] > 10);
    for (const q of x.obrys) assert.ok(odlegloscOdObrysu(linie, q[0], q[1]) > w.parametry.rama, `${x.typ}: w głębi płyty, za obwódką`);
    for (const k of p.kieszenie) assert.ok(!przecina(x.obrys, k.obrys), `${x.typ} nie nachodzi na kieszeń`);
    assert.ok(x.srodek[2] >= opis.zGora - 1e-9, `${x.typ}: na licu albo na pokrywie`);
  }
  for (let i = 0; i < p.wolne.length; i++) for (let j = i + 1; j < p.wolne.length; j++) {
    if (p.wolne[i].poziom === p.wolne[j].poziom) assert.ok(!przecina(p.wolne[i].obrys, p.wolne[j].obrys), 'wolne pola się nie nakładają');
  }
  // napis leży wzdłuż głównej krawędzi płyty
  const napis = p.wolne.find((x) => x.typ === 'napis');
  blisko(Math.abs(napis.os[0] * p.os[0] + napis.os[1] * p.os[1]), 1, 1e-9, 'napis wzdłuż osi płyty');
  assert.ok(napis.wymiary[0] > 4 * napis.wymiary[1]);
  // lampki: punkty na ścianie głównej krawędzi (emisja), nie plamy
  assert.ok(p.lampki.length >= 1 && p.lampki.length <= 2);
  const emisja = w.czesci.filter((c) => c.warstwa === 'emisja');
  assert.ok(emisja.length >= 1);
  for (const c of emisja) {
    assert.equal(MATERIALY[c.material].rodzaj, 'emisja');
    const b = pudloCzesci([c]);
    assert.ok(b.max[2] - b.min[2] < 1.5, 'lampka to kreska');
  }
  // sterowanie: bez pokrywy i naklejek; gęstość zmienia liczbę pól
  const goly = zbudujPlyte({ ...opis, uklad: { pokrywa: false, napis: false, godlo: false, lampki: false, zamki: 0 } }, SPEC);
  assert.ok(!goly.plyta.nakladki.some((n) => n.rodzaj === 'pokrywa') && goly.plyta.wolne.length === 0 && goly.plyta.lampki.length === 0);
  const gesty = zbudujPlyte({ ...opis, uklad: { gestosc: 2.2 } }, SPEC);
  const rzadki = zbudujPlyte({ ...opis, uklad: { gestosc: 0.5 } }, SPEC);
  assert.ok(gesty.miary.pola > rzadki.miary.pola, `gęstość: ${gesty.miary.pola} > ${rzadki.miary.pola}`);
});

test('płyta: połać 45°, styk, pas malowany', () => {
  const opis = OPIS_ZEBA();
  const w = zbudujPlyte(opis, SPEC);
  const par = w.parametry;
  const V = wierzcholki(w.czesci, 'ząb');
  // połać: lico przy krawędzi zewnętrznej leży niżej o szer · tg 45°
  const a = opis.obrys[0], b = opis.obrys[1];
  const dl = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const nx = (b[1] - a[1]) / dl, ny = -(b[0] - a[0]) / dl;
  const odKrawedzi = (v) => nx * a[0] + ny * a[1] - (nx * v.x + ny * v.y);       // > 0 w głąb płyty
  const pochyle = V.filter((v) => v.material === 'pancerz' && v.warstwa === 'pancerz' && v.lico === LICO.LICO && Math.abs(v.nz - Math.SQRT1_2) < 1e-3);
  // lico połaci leży na płaszczyźnie spadku; pod nim, równolegle, wierzch listwy dolnej (grubość + podkładka niżej)
  const naPolaci = (v) => v.z - (opis.zGora - (21 - odKrawedzi(v)));
  const licoPolaci = pochyle.filter((v) => Math.abs(naPolaci(v)) < 2e-3);
  assert.ok(licoPolaci.length > 20, 'lico połaci ma normalną 45°');
  for (const v of pochyle) assert.ok(Math.abs(naPolaci(v)) < 2e-3 || Math.abs(naPolaci(v) + SPEC.gruboscPlyty + par.szczelina) < 2e-3, `połać: wysokość z odległości od linii załamania (${naPolaci(v)})`);
  assert.ok(Math.min(...licoPolaci.map((v) => v.z)) < opis.zGora - 14, 'połać schodzi ku krawędzi zewnętrznej');
  // część płaska została na zGora, nic z lica bazowego nie leży nad nią
  assert.ok(V.some((v) => v.lico === LICO.LICO && v.nz > 0.99 && Math.abs(v.z - opis.zGora) < 1e-4 && odKrawedzi(v) > 30));
  assert.ok(w.plyta.polac && w.plyta.polac.kat === 45 && w.podpora.polac);
  // styk: płyta oddaje pół rowka styku (krawędź x = 10 cofnięta)
  const xMin = Math.min(...V.filter((v) => v.warstwa === 'pancerz').map((v) => v.x));
  blisko(xMin, 10 + par.rowekStyku / 2, 1e-4, 'krawędź styku cofnięta o pół rowka');
  assert.deepEqual(w.plyta.krawedzie, ['zewn', 'zewn', 'row', 'styk', 'zewn']);
  // pas malowany: lico w pasie w barwie pasa, poza pasem — pancerza; granica dokładnie na liniach pasa
  const licoPlaskie = V.filter((v) => v.warstwa === 'pancerz' && v.lico === LICO.LICO && v.nz > 0.99 && Math.abs(v.z - opis.zGora) < 1e-4);
  const wPasie = licoPlaskie.filter((v) => v.x > 112.05 && v.x < 121.95);
  const poza = licoPlaskie.filter((v) => v.x < 111.95 || v.x > 122.05);
  assert.ok(wPasie.length > 4 && wPasie.every((v) => v.material === 'pancerzCiemny'), 'lico w pasie malowane');
  assert.ok(poza.length > 20 && poza.every((v) => v.material === 'pancerz'), 'lico poza pasem w barwie pancerza');
  assert.ok(licoPlaskie.some((v) => Math.abs(v.x - 112) < 1e-4) && licoPlaskie.some((v) => Math.abs(v.x - 122) < 1e-4), 'granica pasa na jego liniach');
  // detale i wolne pola omijają pas
  for (const x of w.plyta.wolne) for (const q of x.obrys) assert.ok(q[0] < 112 || q[0] > 122, `${x.typ} poza pasem malowanym`);
  // błędy opisu
  assert.throws(() => zbudujPlyte({ ...opis, id: 0 }, SPEC));
  assert.throws(() => zbudujPlyte({ ...opis, obrys: opis.obrys.slice().reverse() }, SPEC));
  assert.throws(() => zbudujPlyte({ ...opis, krawedzie: ['zewn', 'burta'] }, SPEC));
  assert.throws(() => zbudujPlyte({ ...opis, polac: { krawedz: 0, szer: 3 } }, SPEC));
});

test('płyta: ten sam opis i ziarno = te same bajty; ziarno, wymiary i parametry zmieniają wynik', () => {
  const bajty = (w) => w.czesci.map((c) => [c.warstwa, c.material, c.nosnik || '', Buffer.from(c.pos.buffer).toString('base64'), Buffer.from(c.idx.buffer).toString('base64'),
    Buffer.from(c.dane.buffer).toString('base64'), Buffer.from(c.dane2.buffer).toString('base64')].join('|')).join('\n');
  for (const opis of [OPIS_SKRZYDLA, OPIS_ZEBA]) {
    const a = zbudujPlyte(opis(), SPEC), b = zbudujPlyte(opis(), normalizujSpec({ klucz: 'test-plyty' }));
    assert.equal(bajty(a), bajty(b), 'determinizm');
    assert.deepEqual(a.plyta, b.plyta);
    assert.notEqual(bajty(a), bajty(zbudujPlyte({ ...opis(), ziarno: 'inne' }, SPEC)), 'ziarno płyty');
    assert.notEqual(bajty(a), bajty(zbudujPlyte(opis(), normalizujSpec({ ziarno: 9 }))), 'ziarno okrętu');
  }
  // wymiary ze specyfikacji: grubość, faza, okap
  const gruba = zbudujPlyte(OPIS_SKRZYDLA(), normalizujSpec({ gruboscPlyty: 12, faza: 2.4, okap: 6 }));
  const zMin = (w) => pudloCzesci(w.czesci).min[2];
  blisko(zMin(zbudujPlyte(OPIS_SKRZYDLA(), SPEC)) - zMin(gruba), 3, 1e-4, 'grubość płyty ze specyfikacji');
  blisko(gruba.parametry.faza, 2.4, 1e-9); blisko(gruba.parametry.okap, 6, 1e-9);
  // ułamki L: okręt o połowę mniejszy = te same proporcje, ta sama liczba elementów
  const pol = normalizujSpec({ L: 306, W: 188.5, H: 37, gruboscPlyty: 4.5, faza: 0.9, okap: 2, stopien: 3.5, glebokoscRowu: 20, szerRowuOsi: 16.5, szerRowu: 13, rozstawWreg: 16 });
  const opisPol = OPIS_SKRZYDLA();
  opisPol.obrys = opisPol.obrys.map((p) => [p[0] / 2, p[1] / 2]); opisPol.zGora = 10;
  const maly = zbudujPlyte(opisPol, pol), duzy = zbudujPlyte(OPIS_SKRZYDLA(), SPEC);
  blisko(parametryPlyty(pol).rowek, parametryPlyty(SPEC).rowek / 2, 1e-9, 'rowek z ułamka L');
  assert.equal(maly.miary.pola, duzy.miary.pola);
  assert.deepEqual(maly.miary.detale, duzy.miary.detale);
  assert.deepEqual(maly.plyta.wolne.map((x) => x.typ), duzy.plyta.wolne.map((x) => x.typ));
});

test('płyta: burta odbita dostaje płytę lustrzaną — geometria odbita, układ wzoru skopiowany', () => {
  const w = zbudujPlyte(OPIS_ZEBA(), SPEC);
  const l = lustroPlyty(w, { id: 1003 });
  assert.equal(l.czesci.length, w.czesci.length);
  wierzcholki(l.czesci, 'lustro');                                      // obieg trójkątów i normalne dalej na zewnątrz
  for (let i = 0; i < w.czesci.length; i++) {
    const a = w.czesci[i], b = l.czesci[i];
    assert.equal(b.warstwa, a.warstwa); assert.equal(b.material, a.material);
    for (let v = 0; v < a.pos.length; v += 3) {
      assert.equal(b.pos[v], a.pos[v]); assert.equal(b.pos[v + 1], -a.pos[v + 1] + 0); assert.equal(b.pos[v + 2], a.pos[v + 2]);
    }
    assert.deepEqual(b.dane2, a.dane2, 'układ wzoru skopiowany (wzór lustrzany)');
    for (let v = 2; v < a.dane.length; v += 4) assert.equal(b.dane[v], a.dane[v] > 0 ? a.dane[v] + 1000 : 0, 'id płyty odbitej');
  }
  const p = l.plyta;
  assert.equal(p.id, 1003); assert.equal(p.lustro, true);
  assert.ok(czyWypukly(p.obrys), 'obrys odbity w obiegu przeciwnym do zegara');
  blisko(pole(p.obrys), pole(w.plyta.obrys), 1e-9);
  assert.deepEqual(p.obrys, lustroY(w.plyta.obrys));
  // typy krawędzi i połać jadą z krawędziami po odwróceniu obiegu
  const kr = p.polac.krawedz, n = p.obrys.length;
  const a = p.obrys[kr], b = p.obrys[(kr + 1) % n];
  const a0 = w.plyta.obrys[w.plyta.polac.krawedz], b0 = w.plyta.obrys[(w.plyta.polac.krawedz + 1) % n];
  assert.deepEqual([a, b], [[b0[0], -b0[1]], [a0[0], -a0[1]]], 'krawędź połaci odbita');
  assert.equal(p.krawedzie[kr], 'zewn');
  assert.equal(p.krawedzie.filter((t) => t === 'styk').length, 1);
  const iStyk = p.krawedzie.indexOf('styk');
  blisko(p.obrys[iStyk][0], p.obrys[(iStyk + 1) % n][0], 1e-9, 'krawędź styku dalej pionowa (x stałe)');
  for (let i = 0; i < p.wolne.length; i++) {
    blisko(p.wolne[i].srodek[1], -w.plyta.wolne[i].srodek[1], 1e-12);
    assert.ok(czyWypukly(p.wolne[i].obrys));
  }
  for (let i = 0; i < p.lampki.length; i++) blisko(p.lampki[i].normalna[1], -w.plyta.lampki[i].normalna[1], 1e-12);
});

// ───────────────────────────────────────────── stanowisko i materiał

test('stanowisko: trzy płyty na ramie, kontrakt części, determinizm, AO nie gasi lica', () => {
  const o = zbudujOkret({ ziarno: 1 });
  assert.equal(o.spec.klucz, 'plyta');
  const V = wierzcholki(o.czesci, 'stanowisko');
  assert.ok(V.length > 5000);
  const pary = new Set();
  for (const c of o.czesci) {
    const k = `${c.warstwa}|${c.material}|${c.nosnik || ''}`;
    assert.ok(!pary.has(k), `części scalone po (warstwa, materiał, nośnik): ${k}`);
    pary.add(k);
  }
  assert.ok(!o.czesci.some((c) => c.warstwa === 'rdzen'), 'bez warstwy rdzeń');
  assert.ok(o.czesci.some((c) => c.warstwa === 'szkielet' && c.material === 'stalCiemna'), 'rama z ciemnych dźwigarów');
  const st = o.semantyka.stanowisko;
  assert.deepEqual(st.map((x) => x.nazwa), ['skrzydlo', 'zab-dziobu', 'pas-wewn']);
  assert.equal(o.semantyka.plyty.length, 3);
  // wymiary płyt z opisu zadania: skrzydło ~150 × 85, pas ~180 × 55, ząb z połacią
  const wym = (p) => [p.pudlo.max[0] - p.pudlo.min[0], p.pudlo.max[1] - p.pudlo.min[1]];
  const [sx, sy] = wym(st[0]), [px, py] = wym(st[2]);
  assert.ok(sx > 150 && sx < 200 && sy > 80 && sy < 95, `skrzydło ${sx} × ${sy}`);
  assert.ok(px > 170 && px < 190 && py > 50 && py < 60, `pas wewnętrzny ${px} × ${py}`);
  assert.ok(o.semantyka.plyty[1].polac && o.semantyka.plyty[1].krawedzie.includes('styk') && o.semantyka.plyty[2].krawedzie.includes('styk'));
  const poz = poziomySpec(o.spec);
  blisko(st[1].z, poz.z(1), 1e-9); blisko(st[0].z, poz.z(0), 1e-9, 'skrzydło stopień niżej');
  for (const x of st) assert.ok(x.miary.trojkaty > 800 && x.miary.trojkaty < 9000, `${x.nazwa}: ${x.miary.trojkaty} trójkątów`);
  // determinizm całego stanowiska
  const o2 = zbudujOkret({ ziarno: 1 });
  for (let i = 0; i < o.czesci.length; i++) {
    assert.deepEqual(o.czesci[i].pos, o2.czesci[i].pos); assert.deepEqual(o.czesci[i].idx, o2.czesci[i].idx);
  }
  assert.notDeepEqual(zbudujOkret({ ziarno: 2 }).czesci.map((c) => c.pos.length), o.czesci.map((c) => c.pos.length));
  // AO: lico płyty i pokryw zostaje jasne (rowki i detale go nie gaszą), dno kieszeni ciemnieje
  const stat = wypieczAO(o);
  assert.ok(stat.wierzcholki === V.length && stat.min >= 0 && stat.srednia <= 1);
  let suma = 0, ile = 0, ciemne = 0;
  for (const c of o.czesci) {
    if (c.material !== 'pancerz' || (c.warstwa !== 'pancerz' && c.warstwa !== 'detal')) continue;
    for (let i = 0; i < c.pos.length / 3; i++) {
      if (c.dane[i * 4 + 3] !== LICO.LICO || c.nor[i * 3 + 2] < 0.9) continue;
      if (c.warstwa !== 'pancerz' || c.pos[i * 3 + 2] < poz.z(0) - 0.01) continue;      // lico bazowe (nakładki je zasłaniają — osobno niżej)
      const ao = c.dane[i * 4 + 1];
      assert.ok(ao >= 0 && ao <= 1 && Number.isFinite(ao));
      suma += ao; ile++; if (ao < 0.5) ciemne++;
    }
  }
  assert.ok(suma / ile > 0.8, `średnie AO lica ${(suma / ile).toFixed(2)}`);
  assert.ok(ile > 500 && ciemne / ile < 0.03, `lico bazowe z AO < 0,5: ${(100 * ciemne / ile).toFixed(1)}%`);
  // pierścienie styku: przy ścianie nakładki lico ma wierzchołki z AO wyraźnie poniżej 1 (cień styku, brud)
  let przyNakladce = 0;
  for (const c of o.czesci) {
    if (c.material !== 'pancerz' || c.warstwa !== 'pancerz') continue;
    for (let i = 0; i < c.pos.length / 3; i++) {
      const ao = c.dane[i * 4 + 1];
      if (c.dane[i * 4 + 3] === LICO.LICO && c.nor[i * 3 + 2] > 0.9 && ao > 0.5 && ao < 0.86 && c.pos[i * 3 + 2] > poz.z(0) - 0.01) przyNakladce++;
    }
  }
  assert.ok(przyNakladce > 30, `wierzchołki lica z cieniem styku: ${przyNakladce}`);
});

test('materiał pancerza: płyta z rowkami w geometrii nie dostaje rysowanych linii, okręt próbny bez zmian', async () => {
  const mat = await import('../dema/statki-3d/obraz/materialy.js');
  assert.equal(mat.WZOR_BEZ_LINII, WZOR_BEZ_LINII, 'ta sama granica ziarna wzoru w generatorze i w materiale');
  // okręt próbny: żadne ziarno wzoru nie sięga granicy — jego linie paneli rysują się jak dotąd
  let maks = 0;
  for (const c of zbudujZero().czesci) if (c.dane2) for (let i = 3; i < c.dane2.length; i += 4) if (c.dane2[i] > maks) maks = c.dane2[i];
  assert.ok(maks >= 1 && maks < WZOR_BEZ_LINII / 4, `ziarna wzoru okrętu próbnego: do ${maks}`);
  // graf: maska „rysowane” ze step(granica − 0,5, ziarno) mnoży zanik linii (bez gałęzi)
  const kod = readFileSync(new URL('../dema/statki-3d/obraz/materialy.js', import.meta.url), 'utf8');
  assert.ok(/step\(WZOR_BEZ_LINII - 0\.5, d2\.w\)/.test(kod));
  assert.ok(/const lod = zm\(smoothstep\(3\.0, 8\.0, polePx\)\.mul\(rysowane\)\)/.test(kod) && /const lodC = zm\(smoothstep\(8\.0, 20\.0, polePx\)\.mul\(rysowane\)\)/.test(kod));
});
