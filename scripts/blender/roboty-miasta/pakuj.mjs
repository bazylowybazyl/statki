// ROBOTY MIASTA — pakowanie: surowe bryły kości (`buduj.py`) → dema/pojazdy-miasta/modele/roboty.{bin,json}, ten sam układ co zestaw pojazdów.
//   node scripts/blender/roboty-miasta/pakuj.mjs [--zestaw mechy | --modele ladowacz,paleta] [--cel .tmp/roboty/mechy]
// Każda bryła chudnie osobno (błąd kształtu i normalnej na poziom), potem cały robot w pozie spoczynkowej dostaje światło otoczenia: długie krawędzie,
// na których jasność się zmienia, dzielą się. Wierzchołek zostaje w układzie swojej kości, a jej numer idzie w bajcie części. Normalne mają 16 bitów:
// przy ośmiu odbicie na dużej gładkiej płycie układa się w schodki. Ruch (`ruch.json` z `ruch.py`) trafia do manifestu bez zmian.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { setPriority } from 'node:os';
import { MeshoptSimplifier } from 'meshoptimizer';
import { Drzewo, okluzja } from '../pojazdy-miasta/okluzja.mjs';
import { MATERIALY, SWIATLA, pakujJasnosc } from '../../../dema/pojazdy-miasta/dane.js';

const TEN = fileURLToPath(import.meta.url), REPO = resolve(dirname(TEN), '../../..'), SUR = join(REPO, '.tmp/roboty-miasta/surowe-kosci'), PAM = join(REPO, '.tmp/roboty-miasta/spakowane-kosci'), opcja = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; }, ZESTAW = opcja('zestaw', 'roboty'), MODELE = opcja('modele', '') && opcja('modele', '').split(','), CEL = join(REPO, opcja('cel', 'dema/pojazdy-miasta/modele/' + ZESTAW));
const LEKKO = process.env.LEKKO === '1'; if (LEKKO && isMainThread) setPriority(19);      // gdy użytkownik gra: najniższy priorytet i dwa wątki
const SZYBKO = process.env.SZYBKO === '1';      // próba w trakcie modelowania: mniej promieni światła otoczenia
// na poziom: błąd kształtu [m], waga normalnej i wypukłości krawędzi w metrach błędu na jednostkę (biblioteka liczy ją względem rozmiaru bryły, więc
// dzielimy przez rozmiar i duża platforma jest tak samo gładka jak dłoń; przy małej wadze płyty mają wgniecenia przy śrubach
// i szczelinach, bo jeden trójkąt łączy zaokrąglenie z płaszczyzną), `sk`: błąd toczonych krążków i rur (inaczej koło robi się ośmiokątem), promienie
// i zasięg światła otoczenia, rundy dzielenia i próg
const POZIOMY = [{ blad: 0.0018, sk: 0.00035, waga: +process.env.W0 || 0.24, wyp: 0.010, promieni: SZYBKO ? 20 : 56, zasieg: 0.45, rundy: SZYBKO ? 0 : 1, prog: 0.15 }, { blad: 0.0060, sk: 0.0030, waga: +process.env.W1 || 0.060, wyp: 0, promieni: SZYBKO ? 24 : 72, zasieg: 0.5, rundy: 0, prog: 0.2 }, { blad: 0.0200, sk: 0.0180, waga: 0.030, wyp: 0, promieni: SZYBKO ? 24 : 96, zasieg: 0.6, rundy: 0, prog: 0.3, lagodnie: true }];

// ciemne i chropowate powierzchnie nie potrzebują tak gładkiej normalnej jak lakier
const CHROPOWATE = { guma: 0.25, kompozyt: 0.2, skora: 0.5, mieszek: 0.5, farba: 0.2, grafit: 0.6 };

function spakuj(nazwa) {
  const t0 = Date.now(), J = JSON.parse(readFileSync(join(SUR, nazwa + '.json'), 'utf8')), b = readFileSync(join(SUR, nazwa + '.bin')), ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.length); let bajty = 0; const kaw = [], poziomy = [];
  const dopisz = (t) => { const p = bajty, q = Buffer.from(t.buffer, t.byteOffset, t.byteLength); kaw.push(q); bajty += q.length; const r = (4 - (bajty % 4)) % 4; if (r) { kaw.push(Buffer.alloc(r)); bajty += r; } return p; };
  const S = J.spoczynek, czesci = J.kosci.map((k) => ({ nazwa: k, ruch: 6, os: [0, 0, 0] })), skala = J.skala || 1;
  const ziemia = [-40, -40, 0, 40, -40, 0, 40, 40, 0, -40, -40, 0, 40, 40, 0, -40, 40, 0];
  J.poziomy.forEach((L) => {
    const O = POZIOMY[L.lod], P = [], N = [], D = [], I = []; let surowe = 0;
    for (const s of L.bryly) {
      const p = new Float32Array(ab, s.P, s.wierz * 3), n = new Float32Array(ab, s.N, s.wierz * 3), d = new Uint8Array(ab, s.D, s.wierz * 4), idx = new Uint32Array(ab, s.I, s.idx); surowe += s.idx / 3;
      const c = new Float32Array(s.wierz * 4); for (let i = 0; i < s.wierz; i++) { c[i * 4] = n[i * 3]; c[i * 4 + 1] = n[i * 3 + 1]; c[i * 4 + 2] = n[i * 3 + 2]; c[i * 4 + 3] = d[i * 4 + 3] / 255; }
      let roz = 0; for (let q = 0; q < 3; q++) { let a = Infinity, b = -Infinity; for (let i = q; i < p.length; i += 3) { if (p[i] < a) a = p[i]; if (p[i] > b) b = p[i]; } roz = Math.max(roz, b - a); }
      // błąd kształtu rośnie ze skalą maszyny, więc waga normalnej też: inaczej duże płyty mają wgniecenia
      const wn = (O.waga * skala * (J.gladko || 1) * (CHROPOWATE[MATERIALY[d[0]]] ?? 1)) / roz, bezCienia = MATERIALY[d[0]] === 'farba' ? 128 : 0;
      const [w] = MeshoptSimplifier.simplifyWithAttributes(idx, p, 3, c, 4, [wn, wn, wn, (O.wyp * skala * (skala > 1.5 ? 1.8 : 1)) / roz], null, 0, (s.sk ? O.sk : O.blad) * skala, ['ErrorAbsolute']), nowe = new Map();
      for (const v of w) { let k = nowe.get(v); if (k === undefined) { k = P.length / 3; nowe.set(v, k); P.push(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]); N.push(n[v * 3], n[v * 3 + 1], n[v * 3 + 2]); D.push(d[v * 4], d[v * 4 + 1], s.kosc | d[v * 4 + 2] | bezCienia, d[v * 4 + 3]); } I.push(k); }
    }
    const w = swiatlo({ P, N, D, I, S, ...O, zasieg: O.zasieg * skala, skala, rundy: O.rundy * (skala > 1.5 ? 3 : 1), grunt: ziemia }), ile = w.P.length / 3, n16 = new Int16Array(ile * 4);
    for (let i = 0; i < ile; i++) { for (let q = 0; q < 3; q++) n16[i * 4 + q] = Math.round(Math.max(-1, Math.min(1, w.N[i * 3 + q])) * 32767); n16[i * 4 + 3] = pakujJasnosc(w.ao[i], w.swieci[i]); }
    // kolejność wierzchołków jak w trójkątach
    const nr = new Int32Array(ile).fill(-1), W = new Uint32Array(w.I.length), po = []; w.I.forEach((v, i) => { if (nr[v] < 0) { nr[v] = po.length; po.push(v); } W[i] = nr[v]; });
    const p2 = new Float32Array(po.length * 3), n2 = new Int16Array(po.length * 4), d2 = new Uint8Array(po.length * 4); po.forEach((v, i) => { for (let q = 0; q < 3; q++) p2[i * 3 + q] = w.P[v * 3 + q]; for (let q = 0; q < 4; q++) { n2[i * 4 + q] = n16[v * 4 + q]; d2[i * 4 + q] = q === 2 ? w.D[v * 4 + q] & 127 : w.D[v * 4 + q]; } });
    poziomy.push({ wierzcholki: po.length, trojkaty: W.length / 3, zBlendera: surowe, indeksy: W.length, poz: dopisz(p2), norm: dopisz(n2), norm16: true, dane: dopisz(d2), idx: dopisz(po.length < 65536 ? Uint16Array.from(W) : W), idx32: po.length >= 65536 });
  });
  if (J.poziomy[0].lod > 0 && poziomy.length < 3) poziomy.unshift(poziomy[0]);      // model bez pełnego poziomu: z bliska rysuje się średni
  while (poziomy.length < 3) poziomy.push(poziomy[poziomy.length - 1]);      // próba z jednym poziomem
  const { poziomy: _, spoczynek: __, zestaw: ___, ...reszta } = J; return { opis: { ...reszta, czesci, poziomy }, bajty: Buffer.concat(kaw), ms: Date.now() - t0 };
}

/** Światło otoczenia w pozie spoczynkowej `S` (miejsce i obrót każdej kości); dzieli krawędzie, na których środek różni się od średniej końców.
 * Ciężki mech ma płyty po kilka metrów, więc dzieli je do trzech razy, a na długich krawędziach już przy mniejszej różnicy. */
function swiatlo({ P, N, D, I, S, promieni, zasieg, rundy, prog, grunt, lagodnie, skala = 1 }) {
  if (process.env.BEZ_SWIATLA === '1') return { P, N, D, I, ao: new Array(P.length / 3).fill(0.8), swieci: new Float32Array(P.length / 3) };      // próba kształtu i kodu, bez obciążania komputera
  const poza = (v, k, wek) => { const s = S[k], x = v[0], y = v[1], z = v[2], o = wek ? 0 : 1; return [s[0] * o + s[3] * x + s[4] * y + s[5] * z, s[1] * o + s[6] * x + s[7] * y + s[8] * z, s[2] * o + s[9] * x + s[10] * y + s[11] * z]; };
  const G = [], H = [], doSwiata = (i) => { const k = D[i * 4 + 2] & 127; G.push(...poza([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], k)); const n = poza([N[i * 3], N[i * 3 + 1], N[i * 3 + 2]], k, true), l = Math.sqrt(n[0] ** 2 + n[1] ** 2 + n[2] ** 2) || 1; H.push(n[0] / l, n[1] / l, n[2] / l); };
  for (let i = 0; i < P.length / 3; i++) doSwiata(i);
  // śruby i napisy (128 w bajcie części) nie zasłaniają: leżą na płycie, a jej róg schowany pod łbem ciągnąłby smugę przez całą blachę
  const Z = I.filter((_, i) => !(D[I[i - (i % 3)] * 4 + 2] & 128)), T = new Float64Array(Z.length * 3 + grunt.length); Z.forEach((v, i) => { T[i * 3] = G[v * 3]; T[i * 3 + 1] = G[v * 3 + 1]; T[i * 3 + 2] = G[v * 3 + 2]; }); T.set(grunt, Z.length * 3); const drz = new Drzewo(T), suro = []; let ao = [];
  const licz = (od) => {
    const m = P.length / 3, c = new Float64Array(m * 3), w = new Float64Array(m);
    for (let i = 0; i < I.length; i += 3) for (let q = 0; q < 3; q++) { const s = (G[I[i] * 3 + q] + G[I[i + 1] * 3 + q] + G[I[i + 2] * 3 + q]) / 3; for (let r = 0; r < 3; r++) c[I[i + r] * 3 + q] += s; }
    for (const v of I) w[v]++;
    const pk = new Float64Array((m - od) * 3), nk = new Float64Array((m - od) * 3);
    // próbka cofnięta od krawędzi do środka trójkątów, żeby nie wpadała w sąsiednią bryłę
    for (let i = od; i < m; i++) { let l = 0; const e = [0, 1, 2].map((q) => { const v = c[i * 3 + q] / (w[i] || 1) - G[i * 3 + q]; l += v * v; return v; }); l = Math.sqrt(l) || 1; const k = Math.min(0.10, 0.004 / l); for (let q = 0; q < 3; q++) { pk[(i - od) * 3 + q] = G[i * 3 + q] + e[q] * k; nk[(i - od) * 3 + q] = H[i * 3 + q]; } }
    const a = okluzja(drz, pk, nk, promieni, zasieg); for (let i = 0; i < a.length; i++) suro[od + i] = a[i]; uzupelnij();
  };
  const uzupelnij = () => {
    // daleki poziom ma kilka wierzchołków na całą płytę: pełny cień z ich rogów dawałby na niej czarne plamy
    ao = lagodnie ? suro.map((v) => Math.max(0.09, 0.45 + 0.55 * v)) : suro.slice();
    // wierzchołek schowany w sąsiedniej bryle nie widzi nieba wcale i ciągnąłby czerń po całym długim trójkącie: bierze jasność od sąsiadów na wierzchu
    for (let r = 0; r < 3; r++) {
      const s = new Float64Array(ao.length), w = new Float64Array(ao.length); let ile = 0;
      for (let i = 0; i < I.length; i += 3) for (let q = 0; q < 3; q++) { const a = I[i + q], b = I[i + (q + 1) % 3]; for (const [x, y] of [[a, b], [b, a]]) if (ao[x] < 0.09 && ao[y] >= 0.09) { const l = 1 / (Math.sqrt((G[x * 3] - G[y * 3]) ** 2 + (G[x * 3 + 1] - G[y * 3 + 1]) ** 2 + (G[x * 3 + 2] - G[y * 3 + 2]) ** 2) + 0.002); s[x] += ao[y] * l; w[x] += l; } }
      for (let i = 0; i < ao.length; i++) if (w[i]) { ao[i] = Math.max(0.09, 0.75 * s[i] / w[i]); ile++; }
      if (!ile) break;
    }
  };
  licz(0);
  // krawędź na załamaniu ma po każdej stronie inne wierzchołki, więc podziały liczą się po miejscach: obie strony dzielą się tak samo i nie ma szpar
  const miejsca = new Map(), mc = [], doMiejsc = (od) => { for (let i = od; i < P.length / 3; i++) { const k = `${Math.round(P[i * 3] * 2e5)},${Math.round(P[i * 3 + 1] * 2e5)},${Math.round(P[i * 3 + 2] * 2e5)},${D[i * 4 + 2] & 127}`; let v = miejsca.get(k); if (v === undefined) miejsca.set(k, (v = miejsca.size)); mc[i] = v; } }; doMiejsc(0); const klucz = (a, b) => Math.min(mc[a], mc[b]) * 2097152 + Math.max(mc[a], mc[b]);
  for (let r = 0; r < rundy; r++) {
    const kr = new Map(), pp = [], nn = [], pary = [];
    for (let i = 0; i < I.length; i += 3) for (let q = 0; q < 3; q++) {
      const a = Math.min(I[i + q], I[i + (q + 1) % 3]), b = Math.max(I[i + q], I[i + (q + 1) % 3]), e = a * 2097152 + b, k = klucz(a, b); if (kr.has(e)) continue; kr.set(e, 0); const l = (G[a * 3] - G[b * 3]) ** 2 + (G[a * 3 + 1] - G[b * 3 + 1]) ** 2 + (G[a * 3 + 2] - G[b * 3 + 2]) ** 2; if (l < (0.022 * skala) ** 2) continue;
      pary.push(k, a, b, Math.sqrt(l)); for (let j = 0; j < 3; j++) pp.push((G[a * 3 + j] + G[b * 3 + j]) / 2); const n = [0, 1, 2].map((j) => H[a * 3 + j] + H[b * 3 + j]), ln = Math.sqrt(n[0] ** 2 + n[1] ** 2 + n[2] ** 2) || 1; nn.push(n[0] / ln, n[1] / ln, n[2] / ln);
    }
    if (!pary.length) break; const sr = okluzja(drz, Float64Array.from(pp), Float64Array.from(nn), promieni, zasieg); const dziel = new Set();
    // środek schowany w innej bryle niczego nie pokaże, więc nie dzieli
    for (let i = 0; i < sr.length; i++) { const k = pary[i * 4], a = pary[i * 4 + 1], b = pary[i * 4 + 2]; if (sr[i] >= 0.09 && Math.abs(sr[i] - (ao[a] + ao[b]) / 2) > prog * (skala > 1.5 ? Math.min(1, Math.max(0.4, 0.5 / pary[i * 4 + 3])) : 1)) dziel.add(k); }
    if (!dziel.size) break; const od = P.length / 3, pol = new Map(), nowe = [], czy = (a, b) => dziel.has(klucz(a, b));
    const srodek = (a, b) => { const k = Math.min(a, b) * 2097152 + Math.max(a, b); let v = pol.get(k); if (v === undefined) { v = P.length / 3; let n = [0, 1, 2].map((j) => N[a * 3 + j] + N[b * 3 + j]), l = Math.sqrt(n[0] ** 2 + n[1] ** 2 + n[2] ** 2); if (l < 0.2) { n = [0, 1, 2].map((j) => N[a * 3 + j]); l = 1; }      /* krawędź przez cienki pasek: normalne przeciwne */ for (let j = 0; j < 3; j++) { P.push((P[a * 3 + j] + P[b * 3 + j]) / 2); N.push(n[j] / l); } D.push(D[a * 4], D[a * 4 + 1], D[a * 4 + 2], Math.round((D[a * 4 + 3] + D[b * 4 + 3]) / 2)); doSwiata(v); pol.set(k, v); } return v; };
    for (let i = 0; i < I.length; i += 3) {
      const a = I[i], b = I[i + 1], c = I[i + 2], x = czy(a, b), y = czy(b, c), z = czy(c, a); if (!x && !y && !z) { nowe.push(a, b, c); continue; }
      const ab = x ? srodek(a, b) : -1, bc = y ? srodek(b, c) : -1, ca = z ? srodek(c, a) : -1;
      if (x && y && z) nowe.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca); else if (x && y) nowe.push(ab, b, bc, a, ab, bc, a, bc, c); else if (y && z) nowe.push(bc, c, ca, b, bc, ca, b, ca, a); else if (z && x) nowe.push(ca, a, ab, c, ca, ab, c, ab, b); else if (x) nowe.push(a, ab, c, ab, b, c); else if (y) nowe.push(b, bc, a, bc, c, a); else nowe.push(c, ca, b, ca, a, b);
    }
    I = nowe; doMiejsc(od); licz(od);
  }
  return { P, N, D, I, ao, swieci: poswiata() };

  /** Ile z tego, co widzi wierzchołek, to świecąca obręcz, pas albo wizjer (0…1): nocą doświetlają głowę, barki i pokład. Obrys brył zasłania. */
  function poswiata() {
    const Z = SWIATLA.indexOf('znak'), t = []; for (let i = 0; i < I.length; i += 3) if (D[I[i] * 4 + 1] === Z) for (let q = 0; q < 3; q++) t.push(G[I[i + q] * 3], G[I[i + q] * 3 + 1], G[I[i + q] * 3 + 2]);
    const m = P.length / 3, w = new Float32Array(m); if (!t.length) return w; const dz = new Drzewo(new Float64Array(t)), IL = SZYBKO ? 40 : 110, DAL = 1.3, K = Array.from({ length: IL }, (_, j) => { const u = (j + 0.5) / IL, f = ((j * 0.6180339887498949) % 1) * 2 * Math.PI; return [Math.sqrt(u) * Math.cos(f), Math.sqrt(u) * Math.sin(f), Math.sqrt(1 - u)]; });
    for (let i = 0; i < m; i++) {
      if (D[i * 4 + 1] === Z) continue; const n = [H[i * 3], H[i * 3 + 1], H[i * 3 + 2]], a = Math.abs(n[2]) < 0.9 ? [-n[1], n[0], 0] : [0, -n[2], n[1]], l = Math.sqrt(a[0] ** 2 + a[1] ** 2 + a[2] ** 2) || 1, u = a.map((v) => v / l), v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]], o = [0, 1, 2].map((q) => G[i * 3 + q] + n[q] * 0.006); let s = 0;
      for (const k of K) { const d = [0, 1, 2].map((q) => k[0] * u[q] + k[1] * v[q] + k[2] * n[q]), z = dz.traf(o[0], o[1], o[2], d[0], d[1], d[2], DAL); if (z < DAL && drz.traf(o[0], o[1], o[2], d[0], d[1], d[2], z) > z - 0.004) s++; }
      w[i] = s / IL;
    }
    // sto promieni to grube ziarno, więc wartość wygładza się po sąsiadach
    for (let r = 0; r < 2; r++) { const s = new Float64Array(m), c = new Float64Array(m); for (let i = 0; i < I.length; i += 3) for (let q = 0; q < 3; q++) { const x = I[i + q], y = I[i + (q + 1) % 3]; s[x] += w[y]; c[x]++; s[y] += w[x]; c[y]++; } for (let i = 0; i < m; i++) if (c[i]) w[i] = 0.5 * w[i] + 0.5 * s[i] / c[i]; }
    return w;
  }
}

if (!isMainThread) {
  await MeshoptSimplifier.ready;
  parentPort.on('message', (n) => { const w = spakuj(n); writeFileSync(join(PAM, n + '.bin'), w.bajty); writeFileSync(join(PAM, n + '.json'), JSON.stringify({ klucz: workerData.klucze[n], ...w.opis })); parentPort.postMessage({ n, ms: w.ms, p: w.opis.poziomy.map((q) => q.trojkaty), z: w.opis.poziomy.map((q) => q.zBlendera) }); });
} else {
  mkdirSync(PAM, { recursive: true }); mkdirSync(dirname(CEL), { recursive: true });
  const kod = (SZYBKO ? 'szybko' : '') + (process.env.BEZ_SWIATLA || '') + JSON.stringify(POZIOMY) + spakuj + swiatlo + JSON.stringify(CHROPOWATE) + readFileSync(join(dirname(TEN), '../pojazdy-miasta/okluzja.mjs')), J0 = Object.fromEntries(readdirSync(SUR).filter((f) => f.endsWith('.json')).map((f) => [f.slice(0, -5), JSON.parse(readFileSync(join(SUR, f), 'utf8'))]).filter(([, j]) => (MODELE ? MODELE.includes(j.nazwa) : j.zestaw === ZESTAW))), nazwy = Object.keys(J0); nazwy.sort((a, b) => J0[a].numer - J0[b].numer);
  // opis bez wpływu na siatkę (progi, cień, tytuł) nie wchodzi do skrótu, tylko do manifestu
  const OPIS = ['tytul', 'kategoria', 'rodzaj', 'progi', 'obrecz', 'zuzycie', 'lampa', 'brudne', 'kabina', 'cien', 'szerCienia', 'widac', 'grupy', 'przewod'], tylko = (J, tak) => Object.fromEntries(Object.entries(J).filter(([k]) => OPIS.includes(k) === tak));
  const klucze = Object.fromEntries(nazwy.map((n) => [n, createHash('sha1').update(kod).update(JSON.stringify(tylko(J0[n], false))).update(readFileSync(join(SUR, n + '.bin'))).digest('hex')]));
  const praca = nazwy.filter((n) => { try { return JSON.parse(readFileSync(join(PAM, n + '.json'), 'utf8')).klucz !== klucze[n] || !existsSync(join(PAM, n + '.bin')); } catch { return true; } });
  await Promise.all(Array.from({ length: Math.min(LEKKO ? 2 : 4, praca.length) }, () => new Promise((ok, zle) => { const w = new Worker(TEN, { workerData: { klucze } }), dalej = () => { const n = praca.shift(); if (n) w.postMessage(n); else w.terminate().then(ok); }; w.on('error', zle); w.on('message', (m) => { console.log(m.n.padEnd(12), 'trójkąty', m.z.join(' / '), '→', m.p.join(' / '), ' ', m.ms, 'ms'); dalej(); }); dalej(); })));
  let bajty = 0; const modele = [], bufory = [];
  for (const n of nazwy) {
    const { klucz, ...J } = JSON.parse(readFileSync(join(PAM, n + '.json'), 'utf8')), d = readFileSync(join(PAM, n + '.bin')), ruch = JSON.parse(readFileSync(join(SUR, n + '.ruch'), 'utf8'))[n];
    for (const p of J.poziomy) for (const q of ['poz', 'norm', 'dane', 'idx']) p[q] += bajty; bajty += d.length; bufory.push(d); const r = Buffer.from(ruch.klatki, 'base64'); modele.push({ ...J, ...tylko(J0[n], true), ...ruch, klatki: { od: bajty, ile: r.length / 4 } }); bufory.push(r); bajty += r.length;
  }
  writeFileSync(CEL + '.bin', Buffer.concat(bufory)); writeFileSync(CEL + '.json', JSON.stringify({ umowa: 'roboty-1', bajty, modele })); console.log('razem', modele.length, 'modeli,', (bajty / 1e6).toFixed(2), 'MB');
}
