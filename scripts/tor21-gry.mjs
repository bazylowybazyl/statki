#!/usr/bin/env node
// TOR SZYBKIEGO RUCHU: SUROWE SIATKI Z BLENDERA → ZESTAW GRY `assets/terra-nova/tor21/` (krok 2 z 2).
// Krok 1: scripts/blender/tor21/eksport_gry.py (polecenie w jego nagłówku). Umowa: docs/nowa-gra/KONTRAKT-tor-w-grze.md.
//   node scripts/tor21-gry.mjs                      — wszystkie części
//   node scripts/tor21-gry.mjs szyny struna         — wybrane (początek id); tor21.json powstaje zawsze w całości
//   TOR21_ZESTAW=<katalog> node scripts/tor21-gry.mjs   — próba obok gotowego zestawu; obraz i liczby: scripts/tor21-podglad.mjs
//
// PLIK NA CZĘŚĆ `<id>.glb`, siatki po nazwie. Wczytanie: GLTFLoader z MeshoptDecoder, bez skali i bez materiału.
//   poziom0…2                    bryły nieprzezroczyste: pełne, średnie (od ok. 9 km), dalekie (od ok. 45 km)
//   szklo0, szklo1               arkusze szyb; kod 0,471 szyba, 0,472 szyba_b, 0,473 szyba_c, 0,474 galeria
//   ekran-kosmos, ekran-planeta  powierzchnie na propagandę z UV (U w metrach od środka, V 0 na dole); w opisie strona i zakres U
//   fala                         co zapala przejazd. Szyny: R = moc / 1,25, G = świecąca część podziałki cewek (1 — ciągłe), B = pas
//                                (0 główny, 0,5 wewnętrzny, 1 zewnętrzny), A = 0. Otoczenie: RGB = pełna barwa, A = 0,5 pole jarzma, 1 prąd łęków
//   (drzewa)                     miejsca drzew części, 16 bajtów na drzewo, leżą razem w `drzewa.bin` (`czesci.<id>.drzewa` = [od, ile]):
//                                i16 x, y, z [1/8 m], u8 gatunek, u8 obrót [1/256], u16 wysokość i promień [1/64 m], u8 × 3 odcień [/ 127,5], u8 0; w czole miejsca
//                                liczą się od początku bloku: `bloki` = [od względem `drzewa[0]`, ile, x, y, z]
//   para                         stożki pary przy zaworach fabryki i mgła kaskad Klifu: barwa = (droga 0…1, moc, los strugi, 0)
// Atrybuty: position f32 × 3 [m], normal i16 × 3 znorm., color u16 × 4 znorm. (RGB liniowe + kod powierzchni), uv f32 × 2 (ekrany).
// Pozycje leżą na kracie 1/32 m, wspólnej dla całego zestawu, więc styki przęseł na X = ±946 schodzą się co do bitu.
//
// OPIS `tor21.json`: czesci.<id> = { modul, odmiana, rodzaj, dlugosc, poziomy, szklo?, ekrany?, fala?, para?, lampy?, podzialka? (cewki),
// polowa? (pół długości platformy), kierunek? }; przesla.<n> = wszystko, co stoi na przęśle (szyny pierwsze, zamknięcia ostatnie);
// zamkniecia.<n> = które z nich to zamknięcia; rampa = { dlugosc, odcinek, otwor, elementy: [{ czesc, x od początku rampy, z od osi pasów,
// rama 'os' (gięte po osi) | 'pas', skala? 'dlugosc' | 'x', wysokosc? }], podpora: { wysokosc, trzon: [z0, z1] rozciągany } };
// statki.<nazwa>.nad_osia = wysokość osi statku nad osią pasa; fala = stałe wzoru jasności z koncepcje/trasa/fala.py.
//
// POZIOMY SZCZEGÓŁÓW. Modele to tysiące osobnych brył i samo odchudzanie je rozsypuje, więc: jedna barwa na ścianę i bez spoin (`paleta`,
// `bezSpoin`), potem każda bryła dostaje drabinę coraz prostszych wersji (odchudzona, wstęga, opaska zwoju, żywopłot), a trójkąty budżetu idą tam, gdzie
// najbardziej zmniejszają różnicę obrazu w kierunkach, z których gra te przęsła ogląda (`rozdziel`). Poziom daleki może leżeć na podkładzie:
// jednej skorupie całej części. Barwę ścian czyta się promieniami z pełnego modelu, a średnią jasność wyrównuje `wyrownaj`.
// Szyny mają poziomy 1 i 2 z dokładnych przekrojów (eksport_gry.py, `szyny_z_przekroju`), nie stąd.
//
// CZOŁA MIAST (`czola.<nazwa>` = { przeslo, czesci }): X od krawędzi miasta, Z od osi pasów. Światło zakamarków jest wypieczone promieniami
// po całym czole (`wypiek`): zacienienie mnoży barwę, a łuna lamp i okien (natężenie / 4) leży w U siatek `poziom0…2` (`luna: true`).
// Ekran czoła ma w opisie `nazwa`, a jego siatka nazywa się `ekran-<nazwa>`.
//
// CZĘŚCI LEWEJ STRONY RINGU (wykopy, portale, rury, komory, windy, tunel pod miastem A) mają w `tor21.json` osobne pole `lewa` i osobne narzędzie: scripts/tor21-lewa-gry.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const KORZEN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SUROWE = path.join(KORZEN, '.tmp/blender/tor21/gra-surowe');
export const ZESTAW = path.resolve(KORZEN, process.env.TOR21_ZESTAW ?? 'assets/terra-nova/tor21');
export const WERSJA = 1;
/** Krata pozycji [1/m]. */
export const KRATA = 32;
const SZKLO = [.4705, .4745], SWIECI = .55;
export const kodSzkla = (a) => a > SZKLO[0] && a < SZKLO[1];

// ── Wczytanie ──
/** Warstwy surowej części: { nazwa: { n, p, nor, kol, uv } } — tablice narożników, trzy na trójkąt. */
export function czytajSurowe(id, kat = SUROWE) {
  const opis = JSON.parse(fs.readFileSync(path.join(kat, `${id}.json`), 'utf8')), b = fs.readFileSync(path.join(kat, `${id}.bin`)), warstwy = {};
  for (const [nazwa, w] of Object.entries(opis.warstwy)) {
    const tab = (k) => { const q = w.pola[k]; return q ? new Float32Array(b.buffer.slice(b.byteOffset + q[0], b.byteOffset + q[0] + w.narozniki * q[1] * 4)) : null; };
    warstwy[nazwa] = { n: w.narozniki, p: tab('p'), nor: tab('n'), kol: tab('c'), uv: tab('uv') };
  }
  return { opis, warstwy };
}

/** Te trójkąty warstwy, dla których `ktore(kod, t)`; reszta wypada. */
export function wybierz(w, ktore) {
  const nT = w.n / 3, lista = [];
  for (let t = 0; t < nT; t++) if (ktore(w.kol[t * 12 + 3], t)) lista.push(t);
  const kopia = (z, k) => { if (!z) return null; const o = new Float32Array(lista.length * 3 * k); lista.forEach((t, i) => o.set(z.subarray(t * 3 * k, t * 3 * k + 3 * k), i * 3 * k)); return o; };
  return { n: lista.length * 3, p: kopia(w.p, 3), nor: kopia(w.nor, 3), kol: kopia(w.kol, 4), uv: kopia(w.uv, 2) };
}

// ── Spawanie ──
/** Wspólne wierzchołki dla narożników o tej samej pozycji (krata), normalnej, barwie i UV. Trójkąty zerowe po kracie wypadają. */
export function spawaj(w) {
  const m = w.uv ? 12 : 10, n = w.n, K = new Int32Array(n * m);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) { K[i * m + k] = Math.round(w.p[i * 3 + k] * KRATA); K[i * m + 3 + k] = Math.round(w.nor[i * 3 + k] * 1024); }
    for (let k = 0; k < 4; k++) K[i * m + 6 + k] = Math.round(Math.min(1, Math.max(0, w.kol[i * 4 + k])) * 65535);
    if (w.uv) for (let k = 0; k < 2; k++) K[i * m + 10 + k] = Math.round(w.uv[i * 2 + k] * 4096);
  }
  let rozm = 1024; while (rozm < n * 2) rozm *= 2;
  const tab = new Int32Array(rozm).fill(-1), skad = [], nr = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    let h = 0; for (let k = 0; k < m; k++) h = Math.imul(h ^ K[i * m + k], 0x01000193) + (h >>> 15) | 0;
    h &= rozm - 1;
    for (;;) {
      const j = tab[h];
      if (j < 0) { tab[h] = skad.length; nr[i] = skad.length; skad.push(i); break; }
      const s = skad[j]; let k = 0; while (k < m && K[s * m + k] === K[i * m + k]) k++;
      if (k === m) { nr[i] = j; break; }
      h = h + 1 & rozm - 1;
    }
  }
  const idx = [];
  for (let t = 0; t < n; t += 3) {
    const a = nr[t], b = nr[t + 1], c = nr[t + 2], P = (v, k) => K[skad[v] * m + k], e = [0, 1, 2].map((k) => P(b, k) - P(a, k)), f = [0, 1, 2].map((k) => P(c, k) - P(a, k));
    if (Math.abs(e[1] * f[2] - e[2] * f[1]) + Math.abs(e[2] * f[0] - e[0] * f[2]) + Math.abs(e[0] * f[1] - e[1] * f[0]) > 0) idx.push(a, b, c);
  }
  const V = skad.length, g = { pos: new Float32Array(V * 3), nor: new Float32Array(V * 3), kol: new Float32Array(V * 4), uv: w.uv ? new Float32Array(V * 2) : null, idx: Uint32Array.from(idx) };
  skad.forEach((s, v) => {
    for (let k = 0; k < 3; k++) { g.pos[v * 3 + k] = K[s * m + k] / KRATA; g.nor[v * 3 + k] = w.nor[s * 3 + k]; }
    for (let k = 0; k < 4; k++) g.kol[v * 4 + k] = K[s * m + 6 + k] / 65535;
    if (w.uv) { g.uv[v * 2] = w.uv[s * 2]; g.uv[v * 2 + 1] = w.uv[s * 2 + 1]; }
  });
  return g;
}

/** Siatka z indeksem → narożniki (wejście dla `spawaj` i `wybierz`). */
export function rozpisz(g) {
  const n = g.idx.length, w = { n, p: new Float32Array(n * 3), nor: new Float32Array(n * 3), kol: new Float32Array(n * 4), uv: null };
  for (let i = 0; i < n; i++) { const v = g.idx[i]; for (let k = 0; k < 3; k++) { w.p[i * 3 + k] = g.pos[v * 3 + k]; w.nor[i * 3 + k] = g.nor[v * 3 + k]; } for (let k = 0; k < 4; k++) w.kol[i * 4 + k] = g.kol[v * 4 + k]; }
  return w;
}

/** Kolejność pod pamięć wierzchołków karty i pod odczyt; nieużyte wierzchołki wypadają. */
export function uporzadkuj(g) {
  const idx = g.idx.slice(), [mapa, ile] = MeshoptEncoder.reorderMesh(idx, true, true);
  const prz = (z, k) => { if (!z) return null; const o = new Float32Array(ile * k); for (let v = 0; v < mapa.length; v++) if (mapa[v] !== 0xffffffff) for (let q = 0; q < k; q++) o[mapa[v] * k + q] = z[v * k + q]; return o; };
  return { pos: prz(g.pos, 3), nor: prz(g.nor, 3), kol: prz(g.kol, 4), uv: prz(g.uv, 2), idx };
}

export function pudlo(g) {
  const w = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < g.pos.length; i++) { const k = i % 3; if (g.pos[i] < w[k]) w[k] = g.pos[i]; if (g.pos[i] > w[k + 3]) w[k + 3] = g.pos[i]; }
  return w;
}

// ── Zapis GLB ──
const do4 = (n) => (n + 3) & ~3;
/** Siatki { nazwa: { pos, nor, kol, uv, idx } } → GLB z EXT_meshopt_compression, jeden węzeł na siatkę. */
export function zapiszGlb(siatki, bity = 18) {
  const json = { asset: { version: '2.0', generator: 'HULLFALL scripts/tor21-gry.mjs' }, extensionsUsed: ['EXT_meshopt_compression'], extensionsRequired: ['EXT_meshopt_compression'], scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], accessors: [], bufferViews: [], buffers: [] };
  const kawalki = []; let bin = 0, zapas = 0;
  const widok = (dane, count, stride, mode, filter = 'NONE') => {
    const kod = MeshoptEncoder.encodeGltfBuffer(dane, count, stride, mode, 0), dl = count * stride;
    const bv = { buffer: 1, byteOffset: zapas, byteLength: dl, target: mode === 'ATTRIBUTES' ? 34962 : 34963, extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: bin, byteLength: kod.length, byteStride: stride, count, mode, ...(filter === 'NONE' ? {} : { filter }) } } };
    if (mode === 'ATTRIBUTES') bv.byteStride = stride;
    kawalki.push([bin, kod]); bin = do4(bin + kod.length); zapas = do4(zapas + dl); json.bufferViews.push(bv); return json.bufferViews.length - 1;
  };
  const acc = (o) => { json.accessors.push(o); return json.accessors.length - 1; };
  for (const [name, g] of Object.entries(siatki)) {
    const n = g.pos.length / 3, [x0, y0, z0, x1, y1, z1] = pudlo(g), atr = {};
    // krata 1/32 m przy zakresie do 4096 m: 18 bitów mantysy ze wspólnym wykładnikiem oddaje ją dokładnie; pasy od planety sięgają dalej (y −5500)
    const zasieg = Math.max(...[x0, y0, z0, x1, y1, z1].map(Math.abs)), b = zasieg < 4095 ? bity : Math.max(bity, 20);
    atr.POSITION = acc({ bufferView: widok(MeshoptEncoder.encodeFilterExp(g.pos, n, 12, b, 'SharedComponent'), n, 12, 'ATTRIBUTES', 'EXPONENTIAL'), componentType: 5126, count: n, type: 'VEC3', min: [x0, y0, z0], max: [x1, y1, z1] });
    const n4 = new Float32Array(n * 4); for (let i = 0; i < n; i++) n4.set(g.nor.subarray(i * 3, i * 3 + 3), i * 4);
    atr.NORMAL = acc({ bufferView: widok(MeshoptEncoder.encodeFilterOct(n4, n, 8, 11), n, 8, 'ATTRIBUTES', 'OCTAHEDRAL'), componentType: 5122, normalized: true, count: n, type: 'VEC3' });
    const c = new Uint16Array(n * 4); for (let i = 0; i < c.length; i++) c[i] = Math.round(g.kol[i] * 65535);
    atr.COLOR_0 = acc({ bufferView: widok(new Uint8Array(c.buffer), n, 8, 'ATTRIBUTES'), componentType: 5123, normalized: true, count: n, type: 'VEC4' });
    if (g.uv) atr.TEXCOORD_0 = acc({ bufferView: widok(new Uint8Array(g.uv.buffer, g.uv.byteOffset, g.uv.byteLength), n, 8, 'ATTRIBUTES'), componentType: 5126, count: n, type: 'VEC2' });
    const i16 = n <= 65535, ind = i16 ? Uint16Array.from(g.idx) : g.idx;
    const indices = acc({ bufferView: widok(new Uint8Array(ind.buffer, ind.byteOffset, ind.byteLength), ind.length, i16 ? 2 : 4, 'TRIANGLES'), componentType: i16 ? 5123 : 5125, count: ind.length, type: 'SCALAR' });
    json.meshes.push({ name, primitives: [{ attributes: atr, indices }] }); json.nodes.push({ name, mesh: json.meshes.length - 1 }); json.scenes[0].nodes.push(json.nodes.length - 1);
  }
  json.buffers.push({ byteLength: bin }, { byteLength: zapas, extensions: { EXT_meshopt_compression: { fallback: true } } });
  const dane = Buffer.alloc(bin); for (const [o, k] of kawalki) Buffer.from(k.buffer, k.byteOffset, k.byteLength).copy(dane, o);
  let tekst = Buffer.from(JSON.stringify(json)); tekst = Buffer.concat([tekst, Buffer.alloc(do4(tekst.length) - tekst.length, 32)]);
  const wyn = Buffer.alloc(28 + tekst.length + dane.length);
  wyn.writeUInt32LE(0x46546c67, 0); wyn.writeUInt32LE(2, 4); wyn.writeUInt32LE(wyn.length, 8); wyn.writeUInt32LE(tekst.length, 12); wyn.writeUInt32LE(0x4e4f534a, 16); tekst.copy(wyn, 20);
  wyn.writeUInt32LE(dane.length, 20 + tekst.length); wyn.writeUInt32LE(0x004e4942, 24 + tekst.length); dane.copy(wyn, 28 + tekst.length);
  return wyn;
}

// ── Poziomy szczegółów ──
/** Ściany otoczenia na poziomach 1 i 2: budżet przęsła z kontraktu (6 tys. / 300, wyróżnione 8 tys. / 400, tunel 5 tys. / 300) bez szyn, szkła i ekranów. */
export const BUDZETY = {
  szyny: [420, 100], przeslo: [5400, 198], wyroznione: [7400, 298], tunel: [4400, 194], rampa: [4000, 194], platforma: [4000, 300], ...Object.fromEntries(['atlas', 'atlas-pod-prad', 'frachtowiec-pod-prad', 'pancernik-pod-prad', 'aquila-pod-prad'].map((n) => ['platforma-' + n, [12000, 1000]])), zamkniecie: [700, 80],
  czolo: [9000, 850], 'brama-srodek': [14000, 1500], 'klif-srodek': [15000, 1450], 'klif-planeta': [14000, 850], 'klif-wieza-planety': [14000, 850], 'klif-kosmos': [11000, 850]
};
/** Najwięcej ścian szkła na poziomie 1. */
const SZKLO_SREDNIE = 240;
const KLASA = (a) => a > SWIECI ? 2 : a > .29 && a < .42 ? 1 : 0;           // 2 — świeci, 1 — okna fasady, 0 — reszta
const lum = (r, g, b) => r * .2126 + g * .7152 + b * .0722;

/** Trójkąty z jedną barwą na ścianę: paleta z odcieni bliższych niż `prog` (arkusze poszycia i korony drzew zlewają się w jedną barwę średnią). */
function paleta(w, prog) {
  const nT = w.n / 3, kol = new Float32Array(nT * 4), pole = new Float32Array(nT), wzory = [], ktora = new Int32Array(nT), pam = new Map();
  for (let t = 0; t < nT; t++) {
    for (let k = 0; k < 4; k++) kol[t * 4 + k] = (w.kol[t * 12 + k] + w.kol[t * 12 + 4 + k] + w.kol[t * 12 + 8 + k]) / 3;
    const P = w.p, a = t * 9, e = [P[a + 3] - P[a], P[a + 4] - P[a + 1], P[a + 5] - P[a + 2]], f = [P[a + 6] - P[a], P[a + 7] - P[a + 1], P[a + 8] - P[a + 2]];
    pole[t] = Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]) / 2;
  }
  // od największych pól: małe odcienie dołączają do dużych, nie odwrotnie; odległość w pierwiastku barwy, bo tak widzi oko
  const suma = new Map();
  for (let t = 0; t < nT; t++) { const kl = [0, 1, 2, 3].map((k) => Math.round(kol[t * 4 + k] * 400)).join(); pam.set(t, kl); const s = suma.get(kl); if (s) s[4] += pole[t]; else suma.set(kl, [kol[t * 4], kol[t * 4 + 1], kol[t * 4 + 2], kol[t * 4 + 3], pole[t], 0]); }
  for (const s of [...suma.values()].sort((a, b) => b[4] - a[4])) {
    const q = [0, 1, 2].map((k) => Math.sqrt(s[k])); let naj = -1, d0 = prog;
    wzory.forEach((z, i) => { if (Math.abs(z.kod - s[3]) > .004) return; const d = Math.hypot(...q.map((v, k) => v - z.q[k])); if (d < d0) { d0 = d; naj = i; } });
    if (naj < 0) { naj = wzory.length; wzory.push({ kod: s[3], q, s: [0, 0, 0], A: 0 }); }
    const z = wzory[naj]; for (let k = 0; k < 3; k++) z.s[k] += s[k] * s[4]; z.A += s[4]; s[5] = naj;
  }
  for (let t = 0; t < nT; t++) ktora[t] = suma.get(pam.get(t))[5];
  return { ktora, pole, wzory: wzory.map((z) => [...z.s.map((v) => v / Math.max(z.A, 1e-9)), z.kod]) };
}

/** Numer punktu dla każdego narożnika: wspólny dla tej samej pozycji (krata 5 cm). */
function punkty(w) {
  const mapa = new Map(), nr = new Uint32Array(w.n), pos = [];
  for (let i = 0; i < w.n; i++) { const kl = `${Math.round(w.p[i * 3] * 20)},${Math.round(w.p[i * 3 + 1] * 20)},${Math.round(w.p[i * 3 + 2] * 20)}`; let q = mapa.get(kl); if (q === undefined) { q = mapa.size; mapa.set(kl, q); pos.push(w.p[i * 3], w.p[i * 3 + 1], w.p[i * 3 + 2]); } nr[i] = q; }
  return { nr, pos: Float32Array.from(pos) };
}

/** Wąskie nieświecące paski (spoiny arkuszy, cienkie listwy), po których obu stronach leży ta sama barwa, przejmują ją: bez tego trzymają podział powierzchni. */
function bezSpoin(w, pal, nr, szer) {
  const nT = w.n / 3, kraw = new Map(), waski = new Uint8Array(nT), el = (t, k) => { const a = nr[t * 3 + k], b = nr[t * 3 + (k + 1) % 3]; return a < b ? `${a},${b}` : `${b},${a}`; };
  for (let t = 0; t < nT; t++) {
    let naj = 0; for (let k = 0; k < 3; k++) { const a = t * 9 + k * 3, b = t * 9 + (k + 1) % 3 * 3; naj = Math.max(naj, Math.hypot(w.p[a] - w.p[b], w.p[a + 1] - w.p[b + 1], w.p[a + 2] - w.p[b + 2])); const e = el(t, k), l = kraw.get(e); if (l) l.push(t); else kraw.set(e, [t]); }
    waski[t] = KLASA(pal.wzory[pal.ktora[t]][3]) < 2 && 2 * pal.pole[t] / Math.max(naj, 1e-6) < szer ? 1 : 0;
  }
  const grupa = new Int32Array(nT).fill(-1); let ile = 0;
  for (let t0 = 0; t0 < nT; t0++) {
    if (!waski[t0] || grupa[t0] >= 0) continue;
    const m = pal.ktora[t0], lista = [t0], sasiad = new Map(); let obwod = 0; grupa[t0] = ile;
    for (let i = 0; i < lista.length; i++) for (let k = 0; k < 3; k++) {
      const t = lista[i], a = t * 9 + k * 3, b = t * 9 + (k + 1) % 3 * 3, dl = Math.hypot(w.p[a] - w.p[b], w.p[a + 1] - w.p[b + 1], w.p[a + 2] - w.p[b + 2]);
      for (const q of kraw.get(el(t, k))) { if (q === t) continue; if (waski[q] && pal.ktora[q] === m) { if (grupa[q] < 0) { grupa[q] = ile; lista.push(q); } } else { sasiad.set(pal.ktora[q], (sasiad.get(pal.ktora[q]) ?? 0) + dl); obwod += dl; } }
    }
    ile++;
    const [naj, dl] = [...sasiad].sort((a, b) => b[1] - a[1])[0] ?? [-1, 0];
    if (naj >= 0 && naj !== m && dl > obwod * .7) for (const t of lista) pal.ktora[t] = naj;
  }
}

// ── Promienie: skąd poziom bierze barwę ──
/** Drzewo pudeł nad narożnikami `w`; `traf(ox, oy, oz, dx, dy, dz, zasieg)` → numer trójkąta trafionego od przodu (z `obie` — z każdej strony) albo −1. */
export function drzewo(w, obie = false) {
  const nT = w.n / 3, P = w.p, sr = new Float32Array(nT * 3), kol = Uint32Array.from({ length: nT }, (_, i) => i), pud = [], dz = [];
  for (let t = 0; t < nT; t++) for (let k = 0; k < 3; k++) sr[t * 3 + k] = (P[t * 9 + k] + P[t * 9 + 3 + k] + P[t * 9 + 6 + k]) / 3;
  const buduj = (a, b) => {
    const nr = dz.length / 2, q = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], c = q.slice();
    for (let i = a; i < b; i++) { const t = kol[i]; for (let k = 0; k < 3; k++) { for (let j = 0; j < 3; j++) { const v = P[t * 9 + j * 3 + k]; if (v < q[k]) q[k] = v; if (v > q[k + 3]) q[k + 3] = v; } const v = sr[t * 3 + k]; if (v < c[k]) c[k] = v; if (v > c[k + 3]) c[k + 3] = v; } }
    pud.push(...q); dz.push(0, 0);
    if (b - a <= 4) { dz[nr * 2] = -1 - a; dz[nr * 2 + 1] = b; return nr; }
    const os = [0, 1, 2].sort((i, j) => c[j + 3] - c[j] - (c[i + 3] - c[i]))[0]; kol.subarray(a, b).sort((i, j) => sr[i * 3 + os] - sr[j * 3 + os]);
    const m = a + b >> 1, l = buduj(a, m), p = buduj(m, b); dz[nr * 2] = l; dz[nr * 2 + 1] = p; return nr;
  };
  buduj(0, nT); const B = Float64Array.from(pud), D = Int32Array.from(dz), stos = new Int32Array(64);
  const promien = (ox, oy, oz, dx, dy, dz_, zasieg) => {
    let n = 0, naj = -1, tn = zasieg; stos[n++] = 0; const ix = 1 / (dx || 1e-12), iy = 1 / (dy || 1e-12), iz = 1 / (dz_ || 1e-12);
    while (n) {
      const v = stos[--n], q = v * 6; let a = (B[q] - ox) * ix, b = (B[q + 3] - ox) * ix, t0 = Math.min(a, b), t1 = Math.max(a, b);
      a = (B[q + 1] - oy) * iy; b = (B[q + 4] - oy) * iy; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); a = (B[q + 2] - oz) * iz; b = (B[q + 5] - oz) * iz; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
      if (t1 < 0 || t0 > t1 + 1e-6 || t0 > tn) continue;
      if (D[v * 2] >= 0) { stos[n++] = D[v * 2]; stos[n++] = D[v * 2 + 1]; continue; }
      for (let i = -1 - D[v * 2]; i < D[v * 2 + 1]; i++) {
        const t = kol[i], o = t * 9, e1 = P[o + 3] - P[o], e2 = P[o + 4] - P[o + 1], e3 = P[o + 5] - P[o + 2], f1 = P[o + 6] - P[o], f2 = P[o + 7] - P[o + 1], f3 = P[o + 8] - P[o + 2];
        const h1 = dy * f3 - dz_ * f2, h2 = dz_ * f1 - dx * f3, h3 = dx * f2 - dy * f1, det = e1 * h1 + e2 * h2 + e3 * h3; if (det < 1e-9 && !(obie && det < -1e-9)) continue;
        const s1 = ox - P[o], s2 = oy - P[o + 1], s3 = oz - P[o + 2], u = (s1 * h1 + s2 * h2 + s3 * h3) / det; if (u < 0 || u > 1) continue;
        const r1 = s2 * e3 - s3 * e2, r2 = s3 * e1 - s1 * e3, r3 = s1 * e2 - s2 * e1, z = (dx * r1 + dy * r2 + dz_ * r3) / det; if (z < 0 || u + z > 1) continue;
        const d = (f1 * r1 + f2 * r2 + f3 * r3) / det; if (d >= 0 && d < tn) { tn = d; naj = t; }
      }
    }
    promien.d = tn;
    return naj;
  };
  return promien;
}

/**
 * Gra rysuje jedną stronę ściany, a zejście ma sporo pojedynczych arkuszy (spody balkonów, listwy, daszki, otwarte końce). Ściana, zza
 * której widać przestrzeń, dostaje drugą stronę: promień z jej tyłu wychodzi z części, nie trafiając w nic. Bryły zamknięte zostają.
 */
export function drugaStrona(w, zasieg = 700) {
  const traf = drzewo(w, true), nT = w.n / 3, plecy = [], K = [];
  for (let i = 0; i < 14; i++) { const r = Math.sqrt((i + .5) / 14), a = i * 2.399963; K.push([r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - r * r)]); }
  for (let t = 0; t < nT; t++) {
    const P = w.p.subarray(t * 9, t * 9 + 9), e = [P[3] - P[0], P[4] - P[1], P[5] - P[2]], f = [P[6] - P[0], P[7] - P[1], P[8] - P[2]], n = [f[1] * e[2] - f[2] * e[1], f[2] * e[0] - f[0] * e[2], f[0] * e[1] - f[1] * e[0]], d = Math.hypot(...n); if (d < 1) continue;
    const [nx, ny, nz] = n.map((v) => v / d), s = nz < 0 ? -1 : 1, a = -1 / (s + nz), b = nx * ny * a, T = [1 + s * nx * nx * a, s * b, -s * nx], U = [b, s + ny * ny * a, -ny], c = [0, 1, 2].map((k) => (P[k] + P[3 + k] + P[6 + k]) / 3); let wolne = 0;
    for (const [x, y, z] of K) if (traf(c[0] + nx * .15, c[1] + ny * .15, c[2] + nz * .15, T[0] * x + U[0] * y + nx * z, T[1] * x + U[1] * y + ny * z, T[2] * x + U[2] * y + nz * z, zasieg) < 0) wolne++;
    if (wolne >= 3) plecy.push(t);
  }
  if (!plecy.length) return w;
  const q = { n: plecy.length * 3, p: new Float32Array(plecy.length * 9), nor: new Float32Array(plecy.length * 9), kol: new Float32Array(plecy.length * 12), uv: null };
  plecy.forEach((t, i) => { for (let v = 0; v < 3; v++) { const z = t * 3 + 2 - v, c = i * 3 + v; for (let k = 0; k < 3; k++) { q.nor[c * 3 + k] = -w.nor[z * 3 + k]; q.p[c * 3 + k] = w.p[z * 3 + k] - w.nor[z * 3 + k] * .0625; } for (let k = 0; k < 4; k++) q.kol[c * 4 + k] = w.kol[z * 4 + k]; } });
  return { ...polacz(w, q), plecy: plecy.length };
}

// ── Światło zakamarków na czołach miast ──
const PROMIENI = 26, ZASIEG_CIENIA = 1100;
/**
 * Warstwa czoła z zacienieniem w barwie i łuną lamp (`uv.x` = natężenie / 4). Promienie idą po półkuli nad każdym narożnikiem, odsuniętym
 * ku środkowi dużej ściany, żeby ciemny kąt nie rozlewał się na kilometr muru. Zwraca też próbki łuny dla uproszczonych poziomów.
 */
function wypiek(w, traf, cale) {
  const kol = w.kol.slice(), uv = new Float32Array(w.n * 2), pamiec = new Map(), kier = [];
  for (let i = 0; i < PROMIENI; i++) { const r = Math.sqrt((i + .5) / PROMIENI), a = i * 2.399963; kier.push([r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - r * r)]); }
  const swiatlo = (px, py, pz, nx, ny, nz) => {
    const klucz = `${Math.round(px / 3)},${Math.round(py / 3)},${Math.round(pz / 3)},${Math.round(nx * 4)},${Math.round(ny * 4)},${Math.round(nz * 4)}`; let q = pamiec.get(klucz); if (q) return q;
    const s = nz < 0 ? -1 : 1, a = -1 / (s + nz), b = nx * ny * a, t = [1 + s * nx * nx * a, s * b, -s * nx], u = [b, s + ny * ny * a, -ny]; let cien = 0, luna = 0;
    for (const [x, y, z] of kier) {
      const dx = t[0] * x + u[0] * y + nx * z, dy = t[1] * x + u[1] * y + ny * z, dz = t[2] * x + u[2] * y + nz * z, tr = traf(px + nx * 1.5, py + ny * 1.5, pz + nz * 1.5, dx, dy, dz, ZASIEG_CIENIA); if (tr < 0) continue;
      const c = tr * 12, kod = cale.kol[c + 3]; cien += 1 - traf.d / ZASIEG_CIENIA;
      if (kod > SWIECI) luna += lum(cale.kol[c], cale.kol[c + 1], cale.kol[c + 2]) * MOC(kod); else if (Math.abs(kod - .35) < .03) luna += lum(...OKNO);
    }
    q = [1 - cien / PROMIENI, luna / PROMIENI]; pamiec.set(klucz, q); return q;
  };
  for (let t = 0; t < w.n / 3; t++) {
    const P = (v, k) => w.p[t * 9 + v * 3 + k], c = [0, 1, 2].map((k) => (P(0, k) + P(1, k) + P(2, k)) / 3), bok = Math.max(...[[0, 1], [1, 2], [2, 0]].map(([a, b]) => Math.hypot(P(a, 0) - P(b, 0), P(a, 1) - P(b, 1), P(a, 2) - P(b, 2)))), f = Math.min(.3, .03 + bok / 5000);
    for (let v = 0; v < 3; v++) {
      const i = t * 3 + v, kod = kol[i * 4 + 3], [ao, luna] = swiatlo(...[0, 1, 2].map((k) => P(v, k) + (c[k] - P(v, k)) * f), w.nor[i * 3], w.nor[i * 3 + 1], w.nor[i * 3 + 2]), m = kod > SWIECI || Math.abs(kod - .35) < .03 ? 1 : .34 + .66 * Math.min(1, ao * 1.18);
      for (let k = 0; k < 3; k++) kol[i * 4 + k] = Math.round(kol[i * 4 + k] * m * 1024) / 1024;      // skok barwy mniejszy od widocznego, a wierzchołki się spawają
      uv[i * 2] = Math.round(Math.min(1, luna / 4) * 1024) / 1024;
    }
  }
  return { ...w, kol, uv };
}
/** Łuna uproszczonego poziomu: średnia z wypieczonych narożników w pobliżu, które patrzą w tę samą stronę. */
function lunaPoziomu(g, w, oczko) {
  const kub = new Map(), kl = (x, y, z) => `${x},${y},${z}`; g.uv = new Float32Array(g.pos.length / 3 * 2);
  for (let i = 0; i < w.n; i++) { const k = kl(...[0, 1, 2].map((q) => Math.floor(w.p[i * 3 + q] / oczko))); let l = kub.get(k); if (!l) kub.set(k, l = []); l.push(i); }
  for (let v = 0; v < g.pos.length / 3; v++) {
    const c = [0, 1, 2].map((q) => Math.floor(g.pos[v * 3 + q] / oczko)); let s = 0, ile = 0;
    for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) for (const i of kub.get(kl(c[0] + x, c[1] + y, c[2] + z)) ?? []) if (w.nor[i * 3] * g.nor[v * 3] + w.nor[i * 3 + 1] * g.nor[v * 3 + 1] + w.nor[i * 3 + 2] * g.nor[v * 3 + 2] > .5) { s += w.uv[i * 2]; ile++; }
    g.uv[v * 2] = ile ? Math.round(s / ile * 1024) / 1024 : .02;
  }
  return g;
}

/** Barwa ściany poziomu z tego, co w tym miejscu widać na pełnym modelu: promienie w głąb od strony widza, najczęstsza klasa i średnia jej barwy. */
function barwaZPelnego(p, traf, pelne, luz, probek) {
  const e = [p[3] - p[0], p[4] - p[1], p[5] - p[2]], f = [p[6] - p[0], p[7] - p[1], p[8] - p[2]], n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], d = Math.hypot(...n); if (d < 1e-9) return null;
  const S = [0, 1, 2].map(() => ({ rgb: [0, 0, 0], ile: 0, kody: new Map() })); let ile = 0;
  for (let i = 0; i < probek; i++) {
    let u = (i + .5) / probek, v = (i * .6180339887 + .31) % 1; if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const o = [0, 1, 2].map((k) => p[k] + e[k] * u + f[k] * v + n[k] / d * luz), t = traf(o[0], o[1], o[2], -n[0] / d, -n[1] / d, -n[2] / d, luz * 3); if (t < 0) continue;
    const c = t * 12, kod = pelne.kol[c + 3], s = S[KLASA(kod)], m = kod > SWIECI ? MOC(kod) : 1, kl = Math.round(kod * 1000); for (let k = 0; k < 3; k++) s.rgb[k] += (pelne.kol[c + k] + pelne.kol[c + 4 + k] + pelne.kol[c + 8 + k]) / 3 * m; s.kody.set(kl, (s.kody.get(kl) ?? 0) + 1); s.ile++; ile++;
  }
  return ile ? { S, ile } : null;
}

/** Odchudzenie jednej bryły (narożniki `w`, barwy `ktora` na trójkąt). Granice barw chroni waga `wagaB` [m], więc jasne linie zostają, póki ich usunięcie kosztuje. */
function odchudz(w, ktora, wzory, cel, wagaB) {
  const { nr, pos } = punkty(w), mapa = new Map(), V = [], M = [], idx = [];
  for (let i = 0; i < w.n; i++) { const m = ktora[i / 3 | 0], kl = nr[i] * 4096 + m; let q = mapa.get(kl); if (q === undefined) { q = M.length; mapa.set(kl, q); V.push(pos[nr[i] * 3], pos[nr[i] * 3 + 1], pos[nr[i] * 3 + 2]); M.push(m); } idx.push(q); }
  const P = Float32Array.from(V), n = M.length, atr = new Float32Array(n * 4), rozm = MeshoptSimplifier.getScale(P, 3) || 1;
  for (let i = 0; i < n; i++) { const c = wzory[M[i]], kl = KLASA(c[3]); for (let k = 0; k < 3; k++) atr[i * 4 + k] = Math.sqrt(Math.min(1, c[k])); atr[i * 4 + 3] = kl === 2 ? 1.6 : kl * .6; }
  const [wy] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(idx), P, 3, atr, 4, [1, 1, 1, 1].map((q) => q * wagaB / rozm), null, cel * 3, 1, ['Prune', 'Permissive']);
  const p = new Float32Array(wy.length * 3), kt = new Int32Array(wy.length / 3);
  for (let i = 0; i < wy.length; i++) p.set(P.subarray(wy[i] * 3, wy[i] * 3 + 3), i * 3);
  for (let t = 0; t < kt.length; t++) { const m = [0, 1, 2].map((k) => M[wy[t * 3 + k]]); kt[t] = m[0] === m[1] || m[0] === m[2] ? m[0] : m[1]; }
  return { n: wy.length, p, ktora: kt };
}

// ── Kierunki, z których ogląda się poziomy ──
// Dalekie przęsła widać prawie wzdłuż toru: kamera jest najwyżej kilka kilometrów od osi, a poziom 1 zaczyna się za 9 km. Stąd duża waga
// kierunków przy osi X; boki, góra i spód liczą się mniej (lot obok ringu, wolna kamera). W tunelu oko jest w środku: widać strop od dołu.
const kierunki = (lista) => lista.map(([x, y, z, waga]) => { const l = Math.hypot(x, y, z), d = [-x / l, -y / l, -z / l], u0 = Math.abs(d[2]) < .95 ? [-d[1], d[0], 0] : [1, 0, 0], m = Math.hypot(...u0), u = u0.map((q) => q / m), v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]]; return { d, u, v, waga }; });      // u w lewo, v w górę: ściana przodem do widza ma w rzucie ujemne pole
const WIDOKI_TORU = kierunki([[-1, 0, .30, 3], [-1, .28, .16, 3], [-1, -.28, .16, 3], [-1, .10, .06, 2], [-1, -.12, .08, 2], [1, .15, .22, 1.5], [1, -.2, .12, 1.5], [-.45, 1, .35, 1.2], [-.45, -1, .35, 1.2], [.4, .9, .1, .6], [.4, -.9, .1, .6], [-.25, 0, 1, 1], [-.6, .3, -.7, .4]]);
/** Bramę ogląda się z toru, za plecami okrętu, i z kanału miasta, od strony Słońca. */
const WIDOKI_BRAMY = kierunki([[1, 0, .25, 3], [1, .3, .12, 2.5], [1, -.3, .12, 2.5], [-1, 0, .25, 3], [-1, .3, .15, 2], [-1, -.3, .15, 2], [.5, 1, .35, 1.2], [.5, -1, .35, 1.2], [.3, 0, 1, 1], [.6, .2, -.6, .6]]);
const WIDOKI_TUNELU = kierunki([[-1, 0, .16, 3], [-1, 0, -.16, 3], [-1, .22, .02, 3], [-1, -.22, .02, 3], [-1, .16, -.10, 2], [-1, -.16, -.10, 2], [1, .12, .10, 1.5], [1, -.12, -.10, 1.5], [-1, .5, .3, 1], [-1, -.5, .3, 1], [-1, .5, -.4, 1], [-1, -.5, -.4, 1]]);

/** Rzut równoległy trójkątów na kratę `h` metrów: głębia i znak (`znak(t)`) najbliższej ściany zwróconej do widza. Okno [x0, y0, W, H] w pikselach. */
function rzut(p, nT, { d, u, v }, h, x0, y0, W, H, gl, kto, znak) {
  for (let t = 0; t < nT; t++) {
    const o = t * 9, S = POM; for (let k = 0; k < 3; k++) { const X = p[o + k * 3], Y = p[o + k * 3 + 1], Z = p[o + k * 3 + 2]; S[k * 3] = (X * u[0] + Y * u[1] + Z * u[2]) / h - x0; S[k * 3 + 1] = (X * v[0] + Y * v[1] + Z * v[2]) / h - y0; S[k * 3 + 2] = X * d[0] + Y * d[1] + Z * d[2]; }
    const pole = (S[3] - S[0]) * (S[7] - S[1]) - (S[4] - S[1]) * (S[6] - S[0]); if (pole >= -1e-9) continue;      // tyłem do widza
    const xa = Math.max(0, Math.ceil(Math.min(S[0], S[3], S[6]) - .5)), xb = Math.min(W - 1, Math.floor(Math.max(S[0], S[3], S[6]) - .5)), ya = Math.max(0, Math.ceil(Math.min(S[1], S[4], S[7]) - .5)), yb = Math.min(H - 1, Math.floor(Math.max(S[1], S[4], S[7]) - .5));
    for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) {
      const l0 = ((S[3] - x - .5) * (S[7] - y - .5) - (S[4] - y - .5) * (S[6] - x - .5)) / pole; if (l0 < 0) continue; const l1 = ((S[6] - x - .5) * (S[1] - y - .5) - (S[7] - y - .5) * (S[0] - x - .5)) / pole; if (l1 < 0 || l0 + l1 > 1) continue;
      const z = l0 * S[2] + l1 * S[5] + (1 - l0 - l1) * S[8], q = y * W + x; if (z < gl[q]) { gl[q] = z; kto[q] = znak ? znak[t] : t; }
    }
  }
}
const POM = new Float64Array(9);
/** Okno rzutu obejmujące wszystkie punkty. */
function okno(p, n, { u, v }, h) {
  let a = Infinity, b = -Infinity, c = Infinity, e = -Infinity;
  for (let i = 0; i < n; i++) { const X = p[i * 3], Y = p[i * 3 + 1], Z = p[i * 3 + 2], x = (X * u[0] + Y * u[1] + Z * u[2]) / h, y = (X * v[0] + Y * v[1] + Z * v[2]) / h; if (x < a) a = x; if (x > b) b = x; if (y < c) c = y; if (y > e) e = y; }
  const x0 = Math.floor(a) - 1, y0 = Math.floor(c) - 1; return [x0, y0, Math.ceil(b) - x0 + 1, Math.ceil(e) - y0 + 1];
}

/** Bryły części: numer spójnego kawałka (wspólne punkty) na trójkąt. Linie świecące są osobno od ściany, w której siedzą, a korony drzew stojące obok siebie to jedna bryła: szpaler. */
function bryly(w, nr0, wzory, ktora) {
  const nT = w.n / 3, nr = nr0.map((v, i) => v * 2 + (KLASA(wzory[ktora[i / 3 | 0]][3]) === 2)), par = Int32Array.from({ length: w.n * 2 }, (_, i) => i), f = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
  for (let t = 0; t < nT; t++) { const a = f(nr[t * 3]); par[f(nr[t * 3 + 1])] = a; par[f(nr[t * 3 + 2])] = f(a); }
  const zielen = wzory.map((c) => c[3] < .05 && c[1] > c[0] * 1.15 && c[1] > c[2] * 1.4), K = new Map();
  for (let t = 0; t < nT; t++) { const r = f(nr[t * 3]); let q = K.get(r); if (!q) K.set(r, q = { lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9], z: true }); q.z &&= zielen[ktora[t]]; for (let i = 0; i < 9; i++) { const v = w.p[t * 9 + i], k = i % 3; if (v < q.lo[k]) q.lo[k] = v; if (v > q.hi[k]) q.hi[k] = v; } }
  const kratki = new Map(), sr = (q, k) => (q.lo[k] + q.hi[k]) / 2, drzewa = [...K].filter(([, q]) => q.z && q.hi[0] - q.lo[0] < 90);
  for (const [r, q] of drzewa) {
    const c = [Math.floor(sr(q, 0) / 45), Math.floor(sr(q, 1) / 45), Math.floor(sr(q, 2) / 45)];
    for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) for (const [r2, q2] of kratki.get(`${c[0] + x},${c[1] + y},${c[2] + z}`) ?? []) if (Math.abs(sr(q, 0) - sr(q2, 0)) < 45 && Math.abs(sr(q, 1) - sr(q2, 1)) < 24 && Math.abs(sr(q, 2) - sr(q2, 2)) < 14) par[f(r)] = f(r2);
    const kl = c.join(); if (!kratki.has(kl)) kratki.set(kl, []); kratki.get(kl).push([r, q]);
  }
  const mapa = new Map(), wy = new Int32Array(nT), szpaler = []; for (let t = 0; t < nT; t++) { const r = f(nr[t * 3]); let q = mapa.get(r); if (q === undefined) mapa.set(r, q = mapa.size); wy[t] = q; }
  for (const [r] of drzewa) szpaler[mapa.get(f(r))] = true;
  return { wy, ile: mapa.size, szpaler };
}

/** Szpaler jako żywopłot: co `dl` metrów pudło bez dna i tyłu, nieco mniejsze od koron. */
function zywoplot(q, dl) {
  const S = new Map(); for (let t = 0; t < q.n / 3; t++) { const k = Math.floor((q.p[t * 9] + 946) / dl); let c = S.get(k); if (!c) S.set(k, c = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9, q.ktora[t]]); for (let i = 0; i < 9; i++) { const v = q.p[t * 9 + i], o = i % 3; if (v < c[o]) c[o] = v; if (v > c[o + 3]) c[o + 3] = v; } }
  const p = [], kt = []; for (const [x0, y0, z0, x1, y1, z1, m] of S.values()) {
    const d = (y1 - y0) * .12, a = y0 + d, b = y1 - d, h = z1 - (z1 - z0) * .16, sc = (P) => { p.push(...P[0], ...P[1], ...P[2], ...P[0], ...P[2], ...P[3]); kt.push(m, m); };
    sc([[x0, a, h], [x1, a, h], [x1, b, h], [x0, b, h]]); sc([[x0, a, z0], [x1, a, z0], [x1, a, h], [x0, a, h]]); sc([[x1, b, z0], [x0, b, z0], [x0, b, h], [x1, b, h]]); sc([[x0, b, z0], [x0, a, z0], [x0, a, h], [x0, b, h]]);
  }
  return { n: p.length / 3, p: Float32Array.from(p), ktora: Int32Array.from(kt) };
}

/**
 * Smukła bryła jako wstęga z `ile` odcinków; null, gdy nie jest smukła. Płaska listwa: jeden arkusz licem tam, gdzie ona. Lina i rura w poprzek
 * toru: dwa arkusze, ku obu końcom toru. Rura wzdłuż toru: góra i boki.
 */
function wstega(q, ile) {
  const n = q.n, sr = [0, 0, 0], C = [0, 0, 0, 0, 0, 0]; for (let i = 0; i < n * 3; i++) sr[i % 3] += q.p[i] / n;
  for (let i = 0; i < n; i++) { const x = q.p[i * 3] - sr[0], y = q.p[i * 3 + 1] - sr[1], z = q.p[i * 3 + 2] - sr[2]; C[0] += x * x; C[1] += x * y; C[2] += x * z; C[3] += y * y; C[4] += y * z; C[5] += z * z; }
  let a = [1, .9, .8]; for (let i = 0; i < 40; i++) { a = [C[0] * a[0] + C[1] * a[1] + C[2] * a[2], C[1] * a[0] + C[3] * a[1] + C[4] * a[2], C[2] * a[0] + C[4] * a[1] + C[5] * a[2]]; const d = Math.hypot(...a) || 1; a = a.map((v) => v / d); }
  let t0 = Infinity, t1 = -Infinity; const T = new Float32Array(n); for (let i = 0; i < n; i++) { T[i] = (q.p[i * 3] - sr[0]) * a[0] + (q.p[i * 3 + 1] - sr[1]) * a[1] + (q.p[i * 3 + 2] - sr[2]) * a[2]; t0 = Math.min(t0, T[i]); t1 = Math.max(t1, T[i]); }
  // pierścienie wzdłuż osi: środek w kubełkach, puste uzupełnia interpolacja
  const K = 32, P = Array.from({ length: K + 1 }, () => [0, 0, 0, 0]); for (let i = 0; i < n; i++) { const k = P[Math.round((T[i] - t0) / (t1 - t0) * K)]; for (let j = 0; j < 3; j++) k[j] += q.p[i * 3 + j]; k[3]++; }
  const pelne = P.map((k, i) => k[3] ? [i, k[0] / k[3], k[1] / k[3], k[2] / k[3]] : null).filter(Boolean), sro = (t) => { let i = 0; while (i < pelne.length - 2 && pelne[i + 1][0] < t) i++; const u = pelne[i], v = pelne[i + 1] ?? u, f = v === u ? 0 : Math.min(1, Math.max(0, (t - u[0]) / (v[0] - u[0]))); return [1, 2, 3].map((j) => u[j] + (v[j] - u[j]) * f); };
  const N = [0, 0, 0]; let pole = 0; for (let t = 0; t < n * 3; t += 9) { const e = [0, 1, 2].map((k) => q.p[t + 3 + k] - q.p[t + k]), f = [0, 1, 2].map((k) => q.p[t + 6 + k] - q.p[t + k]), m = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; pole += Math.hypot(...m); m.forEach((v, k) => { N[k] += v; }); }
  const plaska = Math.hypot(...N) > pole * .6, lica = plaska ? [N.map((v) => v / Math.hypot(...N))] : Math.abs(a[0]) < .8 ? [[1, 0, 0], [-1, 0, 0]] : [[0, 0, 1], [0, 1, 0], [0, -1, 0]], p = [], kt = [], m = q.ktora[0];
  for (const os of lica) {
    const w = os[0] * a[0] + os[1] * a[1] + os[2] * a[2], M = os.map((v, j) => v - a[j] * w), b0 = [M[1] * a[2] - M[2] * a[1], M[2] * a[0] - M[0] * a[2], M[0] * a[1] - M[1] * a[0]], d = Math.hypot(...b0) || 1, b = b0.map((v) => v / d); let r = 0;
    for (let i = 0; i < n; i++) { const c = sro((T[i] - t0) / (t1 - t0) * K); r = Math.max(r, Math.abs(b[0] * (q.p[i * 3] - c[0]) + b[1] * (q.p[i * 3 + 1] - c[1]) + b[2] * (q.p[i * 3 + 2] - c[2]))); }
    if (!(r > 0) || r * 14 > t1 - t0) return null; if (!plaska) r *= .92;
    for (let i = 0; i < ile; i++) { const c = sro(i / ile * K), e = sro((i + 1) / ile * K), R = (z, k) => z.map((v, j) => v + b[j] * r * k), Q = [R(c, 1), R(c, -1), R(e, -1), R(e, 1)]; p.push(...Q[0], ...Q[1], ...Q[2], ...Q[0], ...Q[2], ...Q[3]); kt.push(m, m); }
  }
  return { n: p.length / 3, p: Float32Array.from(p), ktora: Int32Array.from(kt) };
}

/** Klasa brył, które rozdział budżetu waży mocniej niż resztę: miedź uzwojeń, po której poznaje się jarzma fabryki. */
const miedz = (c) => Math.abs(c[3] - .17) < .02 && c[0] > c[1] * 1.9 && c[1] > c[2] * 1.7;

/**
 * Zwój: płaski przewód owinięty wokół czegoś (obręcz, litera U) jako opaska na jego obrysie z `ile` boków; null, gdy bryła nie jest płaska. Zostaje osobnym
 * przewodem ze szczeliną obok, a odchudzanie skleja takie zwoje w gładką skrzynię. `grzbiet`: dwa skosy zamiast płaskiej opaski, więc widać go też z ukosa.
 */
function zwoj(q, ile, grzbiet) {
  const n = q.n, sr = [0, 0, 0], C = [0, 0, 0, 0, 0, 0]; for (let i = 0; i < n * 3; i++) sr[i % 3] += q.p[i] / n;
  for (let i = 0; i < n; i++) { const x = q.p[i * 3] - sr[0], y = q.p[i * 3 + 1] - sr[1], z = q.p[i * 3 + 2] - sr[2]; C[0] += x * x; C[1] += x * y; C[2] += x * z; C[3] += y * y; C[4] += y * z; C[5] += z * z; }
  // oś zwoju = kierunek najmniejszej wariancji: potęgowanie macierzy (ślad − C)
  const s = C[0] + C[3] + C[5], K = [s - C[0], -C[1], -C[2], s - C[3], -C[4], s - C[5]]; let a = [.8, 1, .9]; for (let i = 0; i < 200; i++) { a = [K[0] * a[0] + K[1] * a[1] + K[2] * a[2], K[1] * a[0] + K[3] * a[1] + K[4] * a[2], K[2] * a[0] + K[4] * a[1] + K[5] * a[2]]; const d = Math.hypot(...a) || 1; a = a.map((v) => v / d); }
  const u0 = Math.abs(a[0]) < .8 ? [1, 0, 0] : [0, 1, 0], w = u0[0] * a[0] + u0[1] * a[1] + u0[2] * a[2], u1 = u0.map((v, k) => v - a[k] * w), d = Math.hypot(...u1), u = u1.map((v) => v / d), v = [a[1] * u[2] - a[2] * u[1], a[2] * u[0] - a[0] * u[2], a[0] * u[1] - a[1] * u[0]], P = []; let g0 = Infinity, g1 = -Infinity;
  for (let i = 0; i < n; i++) { const r = [0, 1, 2].map((k) => q.p[i * 3 + k] - sr[k]), t = r[0] * a[0] + r[1] * a[1] + r[2] * a[2]; g0 = Math.min(g0, t); g1 = Math.max(g1, t); P.push([r[0] * u[0] + r[1] * u[1] + r[2] * u[2], r[0] * v[0] + r[1] * v[1] + r[2] * v[2]]); }
  P.sort((x, y) => x[0] - y[0] || x[1] - y[1]); const il2 = (o, x, y) => (x[0] - o[0]) * (y[1] - o[1]) - (x[1] - o[1]) * (y[0] - o[0]), pol = (L) => { const h = []; for (const x of L) { while (h.length > 1 && il2(h.at(-2), h.at(-1), x) <= 1e-6) h.pop(); h.push(x); } h.pop(); return h; };
  let H = [...pol(P), ...pol(P.slice().reverse())]; if (H.length < 3) return null; const gr = g1 - g0, rozm = Math.hypot(Math.max(...H.map((x) => x[0])) - Math.min(...H.map((x) => x[0])), Math.max(...H.map((x) => x[1])) - Math.min(...H.map((x) => x[1])));
  if (gr > rozm * .2) return null;
  while (H.length > ile) { let i0 = 0, k0 = Infinity; H.forEach((x, i) => { const k = Math.abs(il2(H.at(i - 1), x, H[(i + 1) % H.length])); if (k < k0) { k0 = k; i0 = i; } }); H.splice(i0, 1); }
  const sw = H.reduce((r, x) => [r[0] + x[0] / H.length, r[1] + x[1] / H.length], [0, 0]), pkt = (x, t, k = 1) => [0, 1, 2].map((j) => sr[j] + u[j] * (sw[0] + (x[0] - sw[0]) * k) + v[j] * (sw[1] + (x[1] - sw[1]) * k) + a[j] * t), p = [], kt = [], sc = (A, B, D, E) => { p.push(...A, ...B, ...D, ...A, ...D, ...E); kt.push(q.ktora[0], q.ktora[0]); }, gm = (g0 + g1) / 2, wk = 1 - gr / rozm;
  H.forEach((x, i) => { const y = H[(i + 1) % H.length]; if (grzbiet) { sc(pkt(x, g0, wk), pkt(y, g0, wk), pkt(y, gm), pkt(x, gm)); sc(pkt(x, gm), pkt(y, gm), pkt(y, g1, wk), pkt(x, g1, wk)); } else sc(pkt(x, g0), pkt(y, g0), pkt(y, g1), pkt(x, g1)); });
  return { n: p.length / 3, p: Float32Array.from(p), ktora: Int32Array.from(kt) };
}

/** Ściany, które przodem widać z osi któregoś pasa, na wysokości okrętu albo kamery. */
function doWnetrza(idx, pos) {
  const wyn = [];
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => pos.subarray(idx[i + k] * 3, idx[i + k] * 3 + 3)), e = [0, 1, 2].map((k) => b[k] - a[k]), f = [0, 1, 2].map((k) => c[k] - a[k]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], d = Math.hypot(...n) || 1;
    if ([-1550, 0, 1550].some((y) => [0, 500].some((z) => [-3000, 3000].some((x) => (n[0] * (x - a[0]) + n[1] * (y - a[1]) + n[2] * (z - a[2])) / d > 30)))) wyn.push(idx[i], idx[i + 1], idx[i + 2]);
  }
  return Uint32Array.from(wyn);
}

/** Jedna zamknięta skorupa całej części (przebudowa na kracie ok. 30 m) uproszczona do `cel` ścian: podkład, na którym leżą pojedyncze bryły. Wzdłuż toru wolno upraszczać mocniej.
 * W tunelu zostają tylko ściany zwrócone do wnętrza: zamknięta skorupa zasłaniała z góry i z zewnątrz otwarte sklepienia i świeciła tam jasnym dachem, którego pełny model nie ma. */
function podklad(w, traf, pelne, wzory, cel, luz, tunel = false) {
  const p = MeshoptSimplifier.remesh(Uint32Array.from({ length: w.n }, (_, i) => i), w.p, 3, 96, []), n = p.length / 3, q = { n, p }, { nr, pos } = punkty(q), S = pos.slice(); for (let i = 0; i < S.length; i += 3) S[i] *= .3;
  let idx; for (let ile = tunel ? cel * 2.2 : cel; ; ile *= .88) { [idx] = MeshoptSimplifier.simplify(nr, S, 3, Math.min(Math.round(ile) * 3, nr.length), 1, ['Prune']); if (!tunel) break; idx = doWnetrza(idx, pos); if (idx.length <= cel * 3) break; }
  const g = { n: idx.length, p: new Float32Array(idx.length * 3), ktora: new Int32Array(idx.length / 3) };
  for (let i = 0; i < idx.length; i++) g.p.set(pos.subarray(idx[i] * 3, idx[i] * 3 + 3), i * 3);
  for (let t = 0; t < g.ktora.length; t++) { const b = barwaZPelnego(g.p.subarray(t * 9, t * 9 + 9), traf, pelne, luz, 96); g.ktora[t] = wzory.length; wzory.push(b ? sciana(b, [.2, .2, .2, 0], .34) : [.2, .2, .2, 0]); }
  return g;
}

/**
 * Wybór brył i ich dokładności: każda bryła dostaje drabinę wersji (widoczne ściany pełne, potem coraz prostsze, na końcu brak), a koszt wersji
 * to pole ekranu, które wygląda inaczej niż na pełnym modelu, w kierunkach WIDOKI, razem z zasłanianiem przez resztę. Trójkąty budżetu idą
 * tam, gdzie zmniejszają ten koszt najwięcej. Dzięki temu cienkie, ale długie rzeczy (liny, wsporniki, listwy) przegrywają dopiero wtedy, gdy ich nie widać.
 * `pod` — podkład, na którym bryły leżą: bryła zyskuje tylko tam, gdzie podkład wygląda inaczej. `zlaBarwa` — ile znaczy piksel w złej barwie wobec
 * piksela, którego nie ma (`dziura` — ile najmniej: w tunelu prześwituje czerń) i linii, która
 * zgasła albo świeci nie tam (`linia` — w tunelu to ciągłe linie niosą światło): z daleka okna i stropy zlewają się w średnią, liczy się obrys. Zieleń waży potrójnie: jest ciemna, ale to po niej
 * poznaje się ogrody, a szpaler kosztuje osiem ścian.
 */
function rozdziel(w, pal, cel, { h, wagaB, zlaBarwa, widoki: WIDOKI, dziura, linia }) {
  const nT = w.n / 3, { nr } = punkty(w), B = bryly(w, nr, pal.wzory, pal.ktora), widac = new Uint8Array(nT), wz = pal.wzory;
  const jasna = (m) => { const c = wz[m], l = lum(c[0], c[1], c[2]), k = KLASA(c[3]); return Math.max(dziura, k === 2 ? 1.2 + 1.5 * l : k ? .5 : .35 + .4 * l); };      // ile znaczy piksel tej barwy
  const roznica = (a, b) => { if (a === b) return 0; const p = wz[a], q = wz[b], d = Math.hypot(...[0, 1, 2].map((k) => Math.sqrt(p[k]) - Math.sqrt(q[k]))); const kp = KLASA(p[3]), kq = KLASA(q[3]); return kp !== kq && (kp === 2 || kq === 2) ? linia * (.6 + d) : zlaBarwa * (kp !== kq ? .6 + d : d); };
  const obrazy = WIDOKI.map((q) => { const o = okno(w.p, w.n, q, h), gl = new Float32Array(o[2] * o[3]).fill(Infinity), kto = new Int32Array(o[2] * o[3]).fill(-1); rzut(w.p, nT, q, h, ...o, gl, kto); for (const t of kto) if (t >= 0) widac[t] = 1; return { o, gl, kto }; });
  const waga = Float32Array.from({ length: B.ile }, (_, b) => B.szpaler[b] ? 3 : 1); if (!w.podklad) for (let t = 0; t < nT; t++) if (miedz(wz[pal.ktora[t]])) waga[B.wy[t]] = 2;
  const lista = Array.from({ length: B.ile }, () => []); for (let t = 0; t < nT; t++) if (widac[t]) lista[B.wy[t]].push(t);
  // drabiny: koszt względny (0 — jak pełna bryła, 1 — brak bryły)
  const drabiny = lista.map((T, b) => {
    if (!T.length) return null;
    const q = { n: T.length * 3, p: new Float32Array(T.length * 9), ktora: new Int32Array(T.length) }; T.forEach((t, i) => { q.p.set(w.p.subarray(t * 9, t * 9 + 9), i * 9); q.ktora[i] = pal.ktora[t]; });
    const W = WIDOKI.map((wi, i) => { const o = okno(q.p, q.n, wi, h), gl = new Float32Array(o[2] * o[3]).fill(Infinity), kto = new Int32Array(o[2] * o[3]).fill(-1); rzut(q.p, T.length, wi, h, ...o, gl, kto, q.ktora); let zn = 0; for (const m of kto) if (m >= 0) zn += jasna(m); return zn ? { o, kto, zn, i } : null; });
    const wzgl = (g) => W.map((v) => { if (!v) return 1; const gl = new Float32Array(v.kto.length).fill(Infinity), kto = new Int32Array(v.kto.length).fill(-1); rzut(g.p, g.n / 3, WIDOKI[v.i], h, ...v.o, gl, kto, g.ktora); let e = 0; for (let i = 0; i < kto.length; i++) { const x = v.kto[i], y = kto[i]; if (x !== y) e += x < 0 ? .5 : y < 0 ? jasna(x) : Math.min(jasna(x), roznica(x, y)); } return e / v.zn; });
    const wersje = [{ g: q, n: T.length, r: WIDOKI.map(() => 0) }], dodaj = (g) => { const n = g.n / 3; if (n && n < T.length && n <= cel) wersje.push({ g, n, r: wzgl(g) }); return n; };
    for (let ile = T.length; ile > 2;) { ile = Math.max(2, Math.floor(ile * (ile > 24 ? .6 : .72))); if (ile > cel) continue; const n = dodaj(odchudz(q, q.ktora, wz, ile, wagaB)); if (!n) break; if (n < ile) ile = n; }
    for (const k of [1, 2, 3, 5, 9]) { const g = wstega(q, k); if (!g) break; dodaj(g); }
    if (T.length >= 24 && miedz(wz[q.ktora[0]])) for (const [k, gr] of [[4, false], [6, false], [4, true], [6, true]]) { const g = zwoj(q, k, gr); if (!g) break; dodaj(g); }
    if (B.szpaler[b]) for (const dl of [60, 120, 240, 480, 946, 1892]) dodaj(zywoplot(q, dl));
    return wersje;
  });
  const bezPodkladu = wybierzWersje(null);
  if (!w.podklad) return bezPodkladu;
  let naj = bezPodkladu; for (const u of [.2, .32, .45, .6, .8]) { const g = w.podklad(Math.round(cel * u)); const k = wybierzWersje(g); if (k.strata < naj.strata) naj = k; }
  return naj;

  function wybierzWersje(pod) {
    const brak = drabiny.map(() => new Float64Array(WIDOKI.length)); let calosc = 0, stale = 0;
    obrazy.forEach(({ o, gl, kto }, i) => {
      const g2 = new Float32Array(kto.length).fill(Infinity), k2 = new Int32Array(kto.length).fill(-1); if (pod) rzut(pod.p, pod.n / 3, WIDOKI[i], h, ...o, g2, k2, pod.ktora); const wg = WIDOKI[i].waga * h * h;
      for (let q = 0; q < kto.length; q++) { const t = kto[q], m = k2[q]; if (t < 0) { if (m >= 0) stale += .6 * wg; continue; } const j = jasna(pal.ktora[t]), e = m < 0 ? j : Math.min(j, roznica(pal.ktora[t], m)); calosc += j * wg; if (m >= 0 && g2[q] < gl[q] - 6 * h) stale += e * wg; else brak[B.wy[t]][i] += e * wg * waga[B.wy[t]]; }
    });
    const D = []; drabiny.forEach((wersje, b) => {
      const suma = brak[b].reduce((s, v) => s + v, 0); if (!wersje || !suma) return;
      const V = [{ g: null, n: 0, k: suma }, ...wersje.map((v) => ({ g: v.g, n: v.n, k: v.r.reduce((s, r, i) => s + r * brak[b][i], 0) }))].sort((x, y) => x.n - y.n || x.k - y.k), S = [];
      for (const v of V) { if (S.length && S.at(-1).k <= v.k) continue; while (S.length > 1) { const a = S.at(-2), c = S.at(-1); if ((a.k - c.k) * (v.n - a.n) <= (a.k - v.k) * (c.n - a.n)) S.pop(); else break; } S.push(v); }      // dolna otoczka wypukła: kolejne stopnie dają coraz mniej za trójkąt
      D.push({ S, i: 0 });
    });
    const kroki = D.flatMap((d) => d.S.slice(1).map((v, i) => ({ d, i: i + 1, dn: v.n - d.S[i].n, zysk: (d.S[i].k - v.k) / (v.n - d.S[i].n) }))).sort((a, b) => b.zysk - a.zysk);
    let zostalo = cel - (pod ? pod.n / 3 : 0), strata = stale; for (const k of kroki) if (k.d.i === k.i - 1 && k.dn <= zostalo) { k.d.i = k.i; zostalo -= k.dn; }
    const wyb = [...(pod ? [pod] : []), ...D.map((d) => { strata += d.S[d.i].k; return d.S[d.i].g; }).filter(Boolean)], n = wyb.reduce((s, g) => s + g.n, 0), wy = { n, p: new Float32Array(n * 3), ktora: new Int32Array(n / 3) }; let o = 0;
    for (const g of wyb) { wy.p.set(g.p, o * 3); wy.ktora.set(g.ktora, o / 3); o += g.n; }
    return { ...wy, strata: strata / calosc, pod: pod ? pod.n / 3 : 0 };
  }
}

/** Oświetlenie ściany w dzień, średnio po położeniach Słońca wzdłuż ringu (światło pada pod stałym kątem do płaszczyzny ringu, 0,756). */
const SLONCA = [0, 1, 2, 3, 4, 5].map((i) => [.655 * Math.cos(i * Math.PI / 3 + .4), .655 * Math.sin(i * Math.PI / 3 + .4), .756]);
const swiatlo = (x, y, z) => .10 + .05 * z + .8 / 6 * SLONCA.reduce((s, q) => s + Math.max(0, x * q[0] + y * q[1] + z * q[2]), 0);

/** Wyrównuje średnią jasność widocznych pikseli poziomu do pełnej części: najpierw linie do światła, które dają naprawdę, potem mnożnik barwy ścian na kanał. */
function wyrownaj(pelne, w, h, WIDOKI) {
  const suma = (q) => {                                                       // ściany, okna i linie osobno, na wszystkie piksele
    const s = new Float64Array(10), E = new Float32Array(q.n / 3); for (let t = 0; t < E.length; t++) for (let k = 0; k < 3; k++) E[t] += swiatlo(q.nor[t * 9 + k * 3], q.nor[t * 9 + k * 3 + 1], q.nor[t * 9 + k * 3 + 2]) / 3;
    for (const wi of WIDOKI) { const o = okno(q.p, q.n, wi, h), gl = new Float32Array(o[2] * o[3]).fill(Infinity), kto = new Int32Array(o[2] * o[3]).fill(-1); rzut(q.p, q.n / 3, wi, h, ...o, gl, kto); for (const t of kto) if (t >= 0) { const c = t * 12, k = KLASA(q.kol[c + 3]); for (let i = 0; i < 3; i++) s[k * 3 + i] += jasnosc(q.kol[c + i], q.kol[c + 3], q.nor[t * 9 + 2], E[t], i) * wi.waga; s[9] += wi.waga; } }
    return s.map((v, i) => i < 9 ? v / s[9] : v);
  };
  const ogr = (v, a, b) => Math.min(b, Math.max(a, v)), a = suma(pelne), b = suma(w), l = (s) => lum(s[6], s[7], s[8]), m2 = l(b) > 1e-4 ? ogr(l(a) / l(b), .4, 1.3) : 1;
  const m = [0, 1, 2].map((k) => ogr((a[k] + a[k + 3] + a[k + 6] - b[k + 3] - b[k + 6] * m2) / Math.max(b[k], 1e-4), .7, 1.5));
  for (let i = 0; i < w.n; i++) { const kl = KLASA(w.kol[i * 4 + 3]); if (kl !== 1) for (let k = 0; k < 3; k++) w.kol[i * 4 + k] = Math.min(1, w.kol[i * 4 + k] * (kl ? m2 : m[k])); }
  return [...m, m2];
}

/** Normalne od nowa: gładko poniżej `kat`, ostro powyżej; wejście i wyjście w narożnikach. */
function normalne(w, kat = 34) {
  const { nr } = punkty(w), nT = w.n / 3, N = new Float32Array(nT * 3), A = new Float32Array(nT), wg = new Map(), prog = Math.cos(kat * Math.PI / 180);
  for (let t = 0; t < nT; t++) { const p = w.p, a = t * 9, e = [p[a + 3] - p[a], p[a + 4] - p[a + 1], p[a + 5] - p[a + 2]], f = [p[a + 6] - p[a], p[a + 7] - p[a + 1], p[a + 8] - p[a + 2]], n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], d = Math.hypot(...n) || 1; for (let k = 0; k < 3; k++) N[t * 3 + k] = n[k] / d; A[t] = d; for (let k = 0; k < 3; k++) { const v = nr[t * 3 + k], l = wg.get(v); if (l) l.push(t); else wg.set(v, [t]); } }
  w.nor = new Float32Array(w.n * 3);
  for (let i = 0; i < w.n; i++) { const t = i / 3 | 0, s = [0, 0, 0]; for (const q of wg.get(nr[i])) if (N[t * 3] * N[q * 3] + N[t * 3 + 1] * N[q * 3 + 1] + N[t * 3 + 2] * N[q * 3 + 2] > prog) for (let k = 0; k < 3; k++) s[k] += N[q * 3 + k] * A[q]; const d = Math.hypot(...s) || 1; for (let k = 0; k < 3; k++) w.nor[i * 3 + k] = s[k] / d; }
  return w;
}

/** Jak jasna jest powierzchnia klasy w umownym dziennym świetle (0,6): do uśredniania linii, okien i ścian w jednej barwie. */
const DZIEN = .6, MOC = (kod) => kod < .77 ? .64 : kod < .98 ? 1.89 : 2.94;
/** Średnia jasność elewacji z oknami: szkło i zapalone lokale (atlas `mapaBiurTN` uśredniony, `biuraTN`); na dachach i podłogach okien nie ma. */
const SZYBA_ELEWACJI = [.012, .022, .028], LOKALE = [.126, .065, .031], OKNO = SZYBA_ELEWACJI.map((v, k) => v + LOKALE[k]);
/** Promieniowanie ściany na kanał: ta sama kolejność kodów co w materiale ringu; `E` — natężenie światła. */
export function jasnosc(barwa, kod, nz, E, k) {
  if (kod > SWIECI) return barwa * MOC(kod);
  if (KLASA(kod) === 1) return SZYBA_ELEWACJI[k] + LOKALE[k] * (1 - Math.min(1, Math.max(0, (Math.abs(nz) - .35) / .41)));
  return barwa * E;
}
/** Barwa i kod ściany poziomu z próbek: klasa, którą widać na większości pola (linii wystarczy udział `progLinii`), jej najczęstszy kod i średnia jasność wszystkiego, co tam jest. */
function sciana({ S, ile }, wlasna, progLinii) {
  const k = S[2].ile > ile * progLinii ? 2 : S[1].ile > ile * .5 ? 1 : 0; if (!S[k].ile) return wlasna;
  const kod = [...S[k].kody].sort((a, b) => b[1] - a[1])[0][0] / 1000; if (k === 1) return [...S[1].rgb.map((v) => v / S[1].ile), kod];
  return [...[0, 1, 2].map((q) => Math.min(1, (S[0].rgb[q] * DZIEN + S[1].ile * OKNO[q] + S[2].rgb[q]) / ile / (k === 2 ? MOC(kod) : DZIEN))), kod];
}

/** Poziom: paleta → bez spoin → wybór i uproszczenie brył (na podkładzie, jeśli się opłaca) → barwa każdej ściany z tego, co w jej miejscu widać na pełnym modelu → wyrównanie średniej → normalne. */
function poziom(pelne, traf, cel, { prog, spoina, wagaB, h, luz, probek, progLinii, zPodkladem, zlaBarwa, tunel, czolo }) {
  // miary dobrane do przęsła 1892 m; mała platforma ma je mniejsze, bo i progi ma bliżej
  const p = pudlo({ pos: pelne.p }), sk = Math.min(1, Math.max(.08, Math.max(p[3] - p[0], p[4] - p[1], p[5] - p[2]) / 1892)); h *= sk; spoina *= sk; wagaB *= sk; luz *= sk;
  if (czolo) { h *= 3; spoina *= 2.5; wagaB *= 2; luz *= 1.6; }      // czoło ma kilkanaście kilometrów i dalsze progi
  const widoki = tunel ? WIDOKI_TUNELU : czolo === 'brama' ? WIDOKI_BRAMY : WIDOKI_TORU, dziura = tunel ? .9 : 0;
  const pal = paleta(pelne, prog); bezSpoin(pelne, pal, punkty(pelne).nr, spoina);
  const g = rozdziel(zPodkladem ? { ...pelne, podklad: (n) => podklad(pelne, traf, pelne, pal.wzory, n, luz, tunel) } : pelne, pal, cel, { h, wagaB, zlaBarwa, widoki, dziura, linia: tunel ? 1.8 : Math.max(zlaBarwa, .6) }), w = { n: g.n, p: g.p, nor: null, kol: new Float32Array(g.n * 4), uv: null };
  for (let t = 0; t < g.n / 3; t++) {
    const wlasna = pal.wzory[g.ktora[t]], q = wlasna[3] > SWIECI ? null : barwaZPelnego(w.p.subarray(t * 9, t * 9 + 9), traf, pelne, luz, probek), c = q ? sciana(q, wlasna, progLinii) : wlasna;      // linia świecąca jest osobną bryłą i ma swoją barwę
    for (let k = 0; k < 3; k++) w.kol.set(c, t * 12 + k * 4);
  }
  normalne(w); const m = wyrownaj(pelne, w, h, widoki); return { ...spawaj(w), strata: g.strata, opis: `strata ${(g.strata * 100).toFixed(1)}%, podkład ${g.pod}, barwa × ${m.map((q) => q.toFixed(2)).join(' ')}` };
}

export function poziomSredni(pelne, traf, cel, tunel = false, czolo = '') { return poziom(pelne, traf, cel, { prog: .10, spoina: 5, wagaB: 24, h: 5, luz: 22, probek: 24, progLinii: .34, zlaBarwa: 1, tunel, czolo }); }
export function poziomDaleki(pelne, traf, cel, tunel = false, czolo = '') { return poziom(pelne, traf, cel, { prog: .22, spoina: 24, wagaB: 40, h: 16, luz: 60, probek: 96, progLinii: .34, zPodkladem: true, zlaBarwa: .35, tunel, czolo }); }

/** Szkło na poziomie 1: tafle cięte na żebrach zlewają się w ciągłe połacie (najwyżej `cel` ścian na rodzaj szkła), odcień i zwrot zostają. */
export function szkloSrednie(szyby, cel) {
  const wyn = []; for (const kod of new Set(Array.from({ length: szyby.n / 3 }, (_, t) => Math.round(szyby.kol[t * 12 + 3] * 1000)))) {
    const w = wybierz(szyby, (a) => Math.round(a * 1000) === kod), { nr, pos } = punkty(w), ile = w.n / 3; if (ile <= 24) { wyn.push(w); continue; }
    // najpierw szpary przy żebrach (do 3 m), potem odchudzenie połączonej połaci
    const kub = new Map(), do_ = new Uint32Array(pos.length / 3); for (let v = 0; v < do_.length; v++) { let traf = -1; const c = [0, 1, 2].map((k) => Math.floor(pos[v * 3 + k] / 3)); for (let x = -1; x < 2 && traf < 0; x++) for (let y = -1; y < 2 && traf < 0; y++) for (let z = -1; z < 2 && traf < 0; z++) for (const q of kub.get(`${c[0] + x},${c[1] + y},${c[2] + z}`) ?? []) if (Math.hypot(pos[v * 3] - pos[q * 3], pos[v * 3 + 1] - pos[q * 3 + 1], pos[v * 3 + 2] - pos[q * 3 + 2]) < 3) { traf = q; break; } if (traf < 0) { traf = v; const kl = c.join(); if (!kub.has(kl)) kub.set(kl, []); kub.get(kl).push(v); } do_[v] = traf; }
    const idx = []; for (let t = 0; t < ile; t++) { const [a, b, c] = [0, 1, 2].map((k) => do_[nr[t * 3 + k]]); if (a !== b && b !== c && a !== c) idx.push(a, b, c); }
    const [wy] = MeshoptSimplifier.simplify(Uint32Array.from(idx), pos, 3, Math.min(cel, Math.ceil(ile * .3)) * 3, 1, []), g = { n: wy.length, p: new Float32Array(wy.length * 3), nor: null, kol: new Float32Array(wy.length * 4), uv: null };
    for (let i = 0; i < wy.length; i++) { g.p.set(pos.subarray(wy[i] * 3, wy[i] * 3 + 3), i * 3); g.kol.set(w.kol.subarray(0, 4), i * 4); } wyn.push(normalne(g, 20));
  }
  const n = wyn.reduce((s, q) => s + q.n, 0), w = { n, p: new Float32Array(n * 3), nor: new Float32Array(n * 3), kol: new Float32Array(n * 4), uv: null }; let o = 0; for (const q of wyn) { w.p.set(q.p, o * 3); w.nor.set(q.nor, o * 3); w.kol.set(q.kol, o * 4); o += q.n; }
  return w;
}

// ── Części ──
function polacz(a, b) {
  if (!b) return a; const n = a.n + b.n, sk = (k) => { const o = new Float32Array(a[k].length + b[k].length); o.set(a[k]); o.set(b[k], a[k].length); return o; };
  return { n, p: sk('p'), nor: sk('nor'), kol: sk('kol'), uv: a.uv && b.uv ? sk('uv') : null };
}

export const BAJTY_DRZEWA = 16;
/** Miejsca drzew z opisu surowej części → bajty `drzewa.bin`. */
export function spakujDrzewa(lista) {
  const b = Buffer.alloc(lista.length * BAJTY_DRZEWA); const u8 = (v) => Math.min(255, Math.max(0, Math.round(v)));
  lista.forEach(([x, y, z, h, r, obrot, gat, ...ton], i) => {
    const o = i * BAJTY_DRZEWA; [x, y, z].forEach((v, k) => b.writeInt16LE(Math.round(v * 8), o + k * 2)); b[o + 6] = gat; b[o + 7] = Math.round(obrot / (2 * Math.PI) * 256) & 255;
    b.writeUInt16LE(Math.round(h * 64), o + 8); b.writeUInt16LE(Math.round(r * 64), o + 10); ton.forEach((v, k) => { b[o + 12 + k] = u8(v * 127.5); });
  });
  return b;
}

/**
 * Czoło miasta ma 44 km, a pasy od planety leżą 5 km od osi. Miejsce drzewa mieści ± 4 km: takie drzewa idą blokami po najwyżej 900, każdy z własnym początkiem [m].
 * → { lista (w kolejności bloków, względem ich początków), bloki: [[od, ile, x, y, z], …] }.
 */
export function blokiDrzew(lista, oczko = 2600, najwiecej = 900) {
  const kub = new Map(); for (const d of lista) { const k = `${Math.floor(d[1] / oczko)},${Math.floor(d[2] / oczko)}`; (kub.get(k) ?? kub.set(k, []).get(k)).push(d); }
  const wyn = [], bloki = [];
  for (const [k, l] of [...kub].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const [ky, kz] = k.split(',').map(Number), y0 = (ky + .5) * oczko, z0 = (kz + .5) * oczko; l.sort((a, b) => a[1] - b[1]);
    for (let i = 0; i < l.length; i += najwiecej) { const q = l.slice(i, i + najwiecej); bloki.push([wyn.length, q.length, 0, y0, z0]); for (const d of q) wyn.push([d[0], d[1] - y0, d[2] - z0, ...d.slice(3)]); }
  }
  return { lista: wyn, bloki };
}

/** Drzewa wszystkich części w jednym pliku; części bez surowych danych biorą swój kawałek z poprzedniego pliku. */
function zapiszDrzewa(czesci, stare) {
  const plik = path.join(ZESTAW, 'drzewa.bin'), dawny = fs.existsSync(plik) ? fs.readFileSync(plik) : null, kawalki = []; let od = 0;
  for (const [id, wpis] of Object.entries(czesci)) {
    const s = path.join(SUROWE, `${id}.json`), z = stare.czesci[id]?.drzewa; let b = null;
    if (fs.existsSync(s)) { const q = JSON.parse(fs.readFileSync(s, 'utf8')), l = q.drzewa; if (l?.length && (q.czolo || l.some((d) => Math.max(Math.abs(d[1]), Math.abs(d[2])) > 4090))) { const w = blokiDrzew(l); b = spakujDrzewa(w.lista); wpis.bloki = w.bloki; } else if (l?.length) b = spakujDrzewa(l); } else if (z && dawny) b = dawny.subarray(z[0] * BAJTY_DRZEWA, (z[0] + z[1]) * BAJTY_DRZEWA);
    delete wpis.drzewa; if (b) { wpis.drzewa = [od, b.length / BAJTY_DRZEWA]; od += wpis.drzewa[1]; kawalki.push(b); }
  }
  fs.writeFileSync(plik, Buffer.concat(kawalki)); return od;
}

export function budujCzesc(id, kat = SUROWE) {
  const { opis, warstwy } = czytajSurowe(id, kat), [c1, c2] = BUDZETY[id in BUDZETY ? id : id.includes('zamkniecie') ? 'zamkniecie' : opis.rodzaj], siatki = {}, wpis = { modul: opis.modul, odmiana: opis.odmiana, rodzaj: opis.rodzaj, dlugosc: opis.dlugosc };
  for (const k of ['kierunek', 'polowa', 'podzialka', 'lampy', 'obwod']) if (opis[k] !== undefined) wpis[k] = opis[k];
  const opisy = [], plik = `${id}.glb`, dodaj = (nazwa, g) => { if (g.opis) opisy.push(`${nazwa}: ${g.opis}`); g = uporzadkuj(g); siatki[nazwa] = g; return { plik, siatka: nazwa, trojkaty: g.idx.length / 3, prostokat: pudlo(g).map((q) => Math.round(q * 100) / 100) }; };
  let bez = wybierz(warstwy.bryla, (a) => !kodSzkla(a)); const szyby = wybierz(warstwy.bryla, kodSzkla), czolo = opis.czolo ?? '';
  if (opis.modul === 'zejscie' || opis.modul === 'wyrzutnia') { bez = drugaStrona(bez); if (bez.plecy) opisy.push(`druga strona ścian: ${bez.plecy}`); }
  if (czolo) {      // zasłania i świeci całe czoło, nie sama część
    let cale = null; for (const f of fs.readdirSync(kat)) if (f.startsWith(czolo + '-') && f.endsWith('.bin')) { const q = czytajSurowe(f.slice(0, -4), kat).warstwy; cale = cale ? polacz(cale, polacz(q.bryla, q.korony)) : polacz(q.bryla, q.korony); }
    const T = drzewo(cale); bez = wypiek(bez, T, cale); if (warstwy.korony) { warstwy.korony = wypiek(warstwy.korony, T, cale); } wpis.czolo = czolo; wpis.luna = true;
  }
  // korony z brył są tylko w poziomach 1 i 2: na pełnym przęśle gra stawia w ich miejscu prawdziwe drzewa
  // przęsła zejścia: uproszczone poziomy całego przęsła wozi jedna część (`calosc`), reszta ma tylko pełny
  const pelne = warstwy.calosc ? wybierz(warstwy.calosc, (a) => !kodSzkla(a)) : polacz(bez, warstwy.korony), g0 = spawaj(bez), gz = warstwy.korony || warstwy.calosc ? spawaj(pelne) : g0, traf = opis.sam_pelny ? null : drzewo(pelne), t0 = gz.idx.length / 3, tunel = opis.rodzaj === 'tunel' || opis.rodzaj === 'rampa' && opis.modul !== 'wyrzutnia', zLuna = (g, oczko) => { if (!czolo) return g; if (warstwy.zaslony) g = { ...spawaj(polacz({ ...rozpisz(g), uv: null }, warstwy.zaslony)), opis: g.opis }; return lunaPoziomu(g, pelne, oczko); };
  wpis.poziomy = opis.sam_pelny ? [dodaj('poziom0', g0)] : [dodaj('poziom0', g0), dodaj('poziom1', warstwy.poziom1 ? spawaj(warstwy.poziom1) : t0 <= c1 ? gz : zLuna(poziomSredni(pelne, traf, c1, tunel, czolo), 130)),
    dodaj('poziom2', warstwy.poziom2 ? spawaj(warstwy.poziom2) : t0 <= c2 ? gz : zLuna(poziomDaleki(pelne, traf, c2, tunel, czolo), 420))];
  for (const k of Object.keys(warstwy)) if (czolo && k.startsWith('ekran-')) { const w = warstwy[k], u = []; for (let i = 0; i < w.n; i++) u.push(w.uv[i * 2]); (wpis.ekrany ??= []).push({ ...dodaj(k, spawaj(w)), nazwa: k.slice(6), strona: czolo === 'brama' ? 1 : -1, u: [Math.min(...u), Math.max(...u)] }); }
  if (szyby.n) wpis.szklo = [dodaj('szklo0', spawaj(szyby)), dodaj('szklo1', spawaj(szkloSrednie(szyby, SZKLO_SREDNIE)))];
  for (const [strona, k] of [[1, 'ekran-kosmos'], [-1, 'ekran-planeta']]) if (warstwy[k]) {
    const w = warstwy[k], u = [], z = []; for (let i = 0; i < w.n; i++) { u.push(w.uv[i * 2]); z.push(Math.hypot(w.p[i * 3 + 1], 0), w.p[i * 3 + 2]); }
    (wpis.ekrany ??= []).push({ ...dodaj(k, spawaj(w)), strona, u: [Math.min(...u), Math.max(...u)] });
  }
  if (warstwy.fala) wpis.fala = dodaj('fala', spawaj(warstwy.fala));
  if (warstwy.para) wpis.para = dodaj('para', spawaj(warstwy.para));
  return { wpis, siatki, opisy };
}

export async function gotowe() { await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]); }

/** Buduje i zapisuje część; oddaje wpis do opisu i wiersz dziennika. */
function zrob(id) {
  const t0 = performance.now(), { wpis, siatki, opisy } = budujCzesc(id), glb = zapiszGlb(siatki, wpis.czolo ? 21 : 18); fs.writeFileSync(path.join(ZESTAW, `${id}.glb`), glb);
  return { id, wpis, bajty: glb.length, log: `${id}: ${wpis.poziomy.map((p) => p.trojkaty).join(' / ')}${wpis.szklo ? ` + szkło ${wpis.szklo.map((p) => p.trojkaty).join(' / ')}` : ''}, ${(glb.length / 1024).toFixed(0)} kB, ${((performance.now() - t0) / 1000).toFixed(1)} s${opisy.map((q) => `\n    ${q}`).join('')}` };
}

async function main() {
  const par = process.argv.slice(2), chce = par.filter((a) => !a.startsWith('--')), surowe = JSON.parse(fs.readFileSync(path.join(SUROWE, 'opis.json'), 'utf8'));
  fs.mkdirSync(ZESTAW, { recursive: true });
  const cel = path.join(ZESTAW, 'tor21.json'), stare = fs.existsSync(cel) ? JSON.parse(fs.readFileSync(cel, 'utf8')) : { czesci: {} }, gotowe_ = {};
  const ids = fs.readdirSync(SUROWE).filter((f) => f.endsWith('.bin')).map((f) => f.slice(0, -4)).sort(), kolejka = [];
  for (const id of ids) if (!chce.length || chce.some((q) => id.startsWith(q))) kolejka.push(id); else if (stare.czesci[id]) gotowe_[id] = stare.czesci[id];
  const brak = [...new Set([...Object.values(surowe.przesla).flat(), ...Object.values(surowe.czola ?? {}).flatMap((q) => q.czesci), ...surowe.rampa.elementy.map((e) => e.czesc), ...(surowe.obwod?.luk ?? []).flat(), ...(surowe.obwod?.zjazd ?? []).flat()])].filter((id) => !gotowe_[id] && !kolejka.includes(id));
  if (brak.length) throw new Error(`Brak surowych części: ${brak.join(', ')}. Puść eksport_gry.py bez „tylko”.`);
  let bajty = 0; const ile = Math.min(kolejka.length, Number(par.find((a) => a.startsWith('--watki='))?.slice(8) ?? 3));
  await Promise.all(Array.from({ length: ile }, () => new Promise((ok, zle) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { tor21: true } }), dalej = () => (kolejka.length ? w.postMessage(kolejka.shift()) : w.terminate().then(ok));
    w.on('error', zle); w.on('message', (q) => { if (q) { gotowe_[q.id] = q.wpis; bajty += q.bajty; console.log(q.log); } dalej(); });
  })));
  const czesci = Object.fromEntries(Object.keys(gotowe_).sort().map((id) => [id, gotowe_[id]])), { przeslo, pierwsze, koniec, przesla, wysokosci, zamkniecia, czola, statki, rampa, fala, obwod } = surowe;
  for (const f of fs.readdirSync(ZESTAW)) if (f.endsWith('.glb') && !czesci[f.slice(0, -4)] && !stare.lewa?.czesci[f.slice(0, -4)]) fs.unlinkSync(path.join(ZESTAW, f));      // części, której koncepcja już nie ma; `lewa` ma własne narzędzie (tor21-lewa-gry.mjs)
  console.log(`drzewa i rośliny: ${zapiszDrzewa(czesci, stare)}`);
  fs.writeFileSync(cel, JSON.stringify({ wersja: WERSJA, przeslo, pierwsze, koniec, czesci, przesla, wysokosci, zamkniecia, czola, rampa, statki, fala, obwod, ...(stare.lewa ? { lewa: stare.lewa } : {}) }) + '\n');
  console.log(`${Object.keys(czesci).length} części, zapisano ${(bajty / 1048576).toFixed(1)} MB`);
}
if (!isMainThread && workerData?.tor21) { await gotowe(); parentPort.on('message', (id) => parentPort.postMessage(zrob(id))); parentPort.postMessage(null); }
else if (isMainThread && process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
