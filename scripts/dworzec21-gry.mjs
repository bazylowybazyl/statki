#!/usr/bin/env node
// DWORZEC RINGU: SUROWE SIATKI → ZESTAW GRY `assets/terra-nova/dworzec21/` (krok 2 z 2).
// Krok 1: python scripts/blender/dworzec21/eksport.py [część …]       (sam numpy)
//   node scripts/dworzec21-gry.mjs [początek id …]     części po jednej na rdzeń (do 4 naraz); `dworzec21.json` powstaje zawsze w całości
//
// PLIK NA CZĘŚĆ `<id>.glb` (EXT_meshopt_compression), siatki: poziom0…2 (nieprzezroczyste), szklo0 (szyby), tablice (powierzchnie ekranów, UV:
// metry w stronę czytania i 0…1 w górę), linie0 i linie2 (wąskie pasy światła: normalna od osi pasa do krawędzi, U = pół szerokości / 8 m). Barwa RGB liniowa z wypieczonym zacienieniem, alfa = kod powierzchni (słownik ringu). U siatek
// poziom0…2 niesie łunę lamp i oświetlonych wnętrz (natężenie / 4); gra przenosi ją do czwartej składowej normalnej.
// Drzewa: `drzewa.bin`, osiem Float32 na drzewo (`liczbyDrzew`), obrazki z atlasu `assets/terra-nova/tor21-drzewa/`.
//   --opis: sam opis i drzewa, bez przeliczania części
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { czytajSurowe, drzewo, gotowe, pudlo, spawaj, uporzadkuj, zapiszGlb } from './tor21-gry.mjs';

const KORZEN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), SUROWE = path.join(KORZEN, '.tmp/dworzec21/surowe'), ZESTAW = path.join(KORZEN, 'assets/terra-nova/dworzec21');
const PROMIENI = 30, SWIECI = .55, moc = (k) => (k < .77 ? .64 : k < .98 ? 1.89 : 2.94), lum = (r, g, b) => r * .2126 + g * .7152 + b * .0722;
/** Zasięg zacienienia [m]: na ścianie dworca liczy się cała kondygnacja, na pociągu i meblach sam szczegół. */
const ZASIEG = { wagon: 14, czlo: 14, kolejka: 8, meble: 40, 'hala-meble': 24, miejski: 30, 'miejski-tor': 20 };
/** Kierunki próbek nad powierzchnią: im jaśniej w daną stronę, tym gęściej (cosinus). */
export const kierunki = (ile) => Array.from({ length: ile }, (_, i) => { const r = Math.sqrt((i + .5) / ile), a = i * 2.399963; return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - r * r)]; });
const KIER = kierunki(PROMIENI);

/** Wnętrza, do których nie dochodzi Słońce: pudło [x0, y0, z0, x1, y1, z1] i ciepłe światło sali dokładane do łuny lamp (słabnie ku sklepieniu). */
const SALE = { miejski: { pudlo: [-168.5, -62.6, -3.45, 168.5, 54.6, 104], luna: .30, pelna: 24 } };
function dodajSale(w, luna, sala) { if (sala) for (let i = 0; i < w.n; i++) { let jest = true; for (let k = 0; k < 3; k++) jest &&= w.p[i * 3 + k] >= sala.pudlo[k] && w.p[i * 3 + k] <= sala.pudlo[k + 3]; if (jest) luna[i] += sala.luna * (1 - .55 * Math.min(1, Math.max(0, w.p[i * 3 + 2] - sala.pelna) / (sala.pudlo[5] - sala.pelna))); } }

/** Wspólny narożnik płaskiej ściany dostaje jedną wartość: próbki sąsiednich trójkątów leżą w różnych miejscach i dawały na murze ciemne kliny. */
function wyrownaj(w, ...pola) {
  const M = new Map(), nr = new Uint32Array(w.n); for (let i = 0; i < w.n; i++) { const k = `${Math.round(w.p[i * 3] * 50)},${Math.round(w.p[i * 3 + 1] * 50)},${Math.round(w.p[i * 3 + 2] * 50)},${Math.round(w.nor[i * 3] * 8)},${Math.round(w.nor[i * 3 + 1] * 8)},${Math.round(w.nor[i * 3 + 2] * 8)}`; let q = M.get(k); if (q === undefined) M.set(k, q = M.size); nr[i] = q; }
  const naj = new Float32Array(M.size), s = new Float32Array(M.size), n = new Float32Array(M.size), ao = pola[0]; for (let i = 0; i < w.n; i++) naj[nr[i]] = Math.max(naj[nr[i]], ao[i]);
  for (const pole of pola) { s.fill(0); n.fill(0); for (let i = 0; i < w.n; i++) if (ao[i] >= naj[nr[i]] * .5) { s[nr[i]] += pole[i]; n[nr[i]]++; } pole.nowe = Float32Array.from(nr, (q, i) => (n[q] ? s[q] / n[q] : pole[i])); }
  for (const pole of pola) { pole.set(pole.nowe); delete pole.nowe; }
}

/** Zacienienie i łuna w narożnikach warstwy `w`; promienie trafiają w `cale`. `kier` — zestaw próbek (`kierunki`), `odbic` — ile razy światło
 *  odbija się od brył warstwy (ta musi stać w `cale` pierwsza), zanim zgaśnie. → { ao, luna } na narożnik. */
export function wypiek(w, cale, zasieg, kier = KIER, odbic = 0) {
  const PROMIENI = kier.length;
  const traf = drzewo(cale, true), ao = new Float32Array(w.n), luna = new Float32Array(w.n), pamiec = new Map(), sk = zasieg < 60 ? 8 : 1.6, odsun = Math.min(1.2, zasieg / 120);
  const swiatlo = (px, py, pz, nx, ny, nz) => {
    const klucz = `${Math.round(px * sk)},${Math.round(py * sk)},${Math.round(pz * sk)},${Math.round(nx * 4)},${Math.round(ny * 4)},${Math.round(nz * 4)}`; let q = pamiec.get(klucz); if (q) return q;
    const s = nz < 0 ? -1 : 1, a = -1 / (s + nz), b = nx * ny * a, t = [1 + s * nx * nx * a, s * b, -s * nx], u = [b, s + ny * ny * a, -ny]; let cien = 0, styk = 0, l = 0; const sciany = odbic ? [] : null;
    // `styk` — drugi, siedem razy krótszy zasięg: cień pod gzymsem i przy filarze
    for (const [x, y, z] of kier) {
      const tr = traf(px + nx * odsun, py + ny * odsun, pz + nz * odsun, t[0] * x + u[0] * y + nx * z, t[1] * x + u[1] * y + ny * z, t[2] * x + u[2] * y + nz * z, zasieg * 2.5); if (tr < 0) continue;
      const c = tr * 12, kod = cale.kol[c + 3]; cien += Math.max(0, 1 - traf.d / zasieg); styk += Math.max(0, 1 - traf.d * 7 / zasieg); if (kod > SWIECI) l += lum(cale.kol[c], cale.kol[c + 1], cale.kol[c + 2]) * moc(kod); else if (sciany && tr < w.n / 3) sciany.push(tr);
    }
    q = [(1 - cien / PROMIENI) * (1 - .45 * styk / PROMIENI), l / PROMIENI]; if (sciany) q.push(Uint32Array.from(sciany), q[1]); pamiec.set(klucz, q); return q;
  };
  const probki = odbic ? new Array(w.n) : null;
  for (let t = 0; t < w.n / 3; t++) {
    const P = (v, k) => w.p[t * 9 + v * 3 + k], c = [0, 1, 2].map((k) => (P(0, k) + P(1, k) + P(2, k)) / 3), bok = Math.max(...[[0, 1], [1, 2], [2, 0]].map(([a, b]) => Math.hypot(P(a, 0) - P(b, 0), P(a, 1) - P(b, 1), P(a, 2) - P(b, 2)))), f = Math.min(.3, .03 + 1.2 / Math.max(bok, .1));
    for (let v = 0; v < 3; v++) { const i = t * 3 + v; const q = swiatlo(...[0, 1, 2].map((k) => P(v, k) + (c[k] - P(v, k)) * f), w.nor[i * 3], w.nor[i * 3 + 1], w.nor[i * 3 + 2]); [ao[i], luna[i]] = q; if (probki) probki[i] = q; }
  }
  for (let b = 0; b < odbic; b++) {
    const oddaje = new Float32Array(w.n / 3); for (let t = 0; t < oddaje.length; t++) if (w.kol[t * 12 + 3] <= SWIECI) oddaje[t] = lum(w.kol[t * 12], w.kol[t * 12 + 1], w.kol[t * 12 + 2]) * (luna[t * 3] + luna[t * 3 + 1] + luna[t * 3 + 2]) / 3;
    for (const q of pamiec.values()) { let l = 0; for (const t of q[2]) l += oddaje[t]; q[3] = q[1] + l / PROMIENI; }
    for (let i = 0; i < w.n; i++) luna[i] = probki[i][3];
  }
  wyrownaj(w, ao, luna); return { ao, luna };
}

/** Wypiek poziomu uproszczonego: średnia z pełnego modelu w pobliżu, na ścianach zwróconych w tę samą stronę. */
export function przenies(w, w0, z0, oczko) {
  const kub = new Map(), kl = (x, y, z) => `${x},${y},${z}`, ao = new Float32Array(w.n), luna = new Float32Array(w.n), srAo = [0, 0], pam = new Map();
  for (let i = 0; i < w0.n; i++) { const k = kl(...[0, 1, 2].map((q) => Math.floor(w0.p[i * 3 + q] / oczko))); let l = kub.get(k); if (!l) kub.set(k, l = []); l.push(i); srAo[0] += z0.ao[i]; srAo[1]++; }
  for (let i = 0; i < w.n; i++) {
    const p = [0, 1, 2].map((q) => w.p[i * 3 + q]), n = [0, 1, 2].map((q) => w.nor[i * 3 + q]), klucz = p.map((q) => Math.round(q)).join() + n.map((q) => Math.round(q * 3)).join(); let q = pam.get(klucz);
    if (!q) {
      const c = p.map((v) => Math.floor(v / oczko)); let a = 0, l = 0, s = 0;
      for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) for (const j of kub.get(kl(c[0] + x, c[1] + y, c[2] + z)) ?? []) {
        const d = n[0] * w0.nor[j * 3] + n[1] * w0.nor[j * 3 + 1] + n[2] * w0.nor[j * 3 + 2]; if (d < .5) continue; const g = d / (1 + ((p[0] - w0.p[j * 3]) ** 2 + (p[1] - w0.p[j * 3 + 1]) ** 2 + (p[2] - w0.p[j * 3 + 2]) ** 2) / (oczko * oczko * .16)); a += z0.ao[j] * g; l += z0.luna[j] * g; s += g; }
      q = s > 0 ? [a / s, l / s] : [srAo[0] / Math.max(1, srAo[1]), .03]; pam.set(klucz, q);
    }
    [ao[i], luna[i]] = q;
  }
  return { ao, luna };
}

/** Wypiek do warstwy: barwa przyciemniona zacienieniem, łuna w U. Świecące barwy zostają. */
function naloz(w, { ao, luna }) {
  const kol = w.kol.slice(), uv = new Float32Array(w.n * 2);
  for (let i = 0; i < w.n; i++) { const kod = kol[i * 4 + 3], a = Math.min(1, ao[i] * 1.06), m = kod > SWIECI ? 1 : .20 + .80 * a * a * (1.6 - .6 * a); for (let k = 0; k < 3; k++) kol[i * 4 + k] = Math.round(kol[i * 4 + k] * m * 512) / 512; uv[i * 2] = Math.round(Math.min(1, luna[i] / 4) * 512) / 512; }
  return { ...w, kol, uv };
}

export function buduj(id) {
  const { opis, warstwy } = czytajSurowe(id, SUROWE), siatki = {}, zas = ZASIEG[id] ?? ZASIEG[id.split('-')[0]] ?? 240, wpis = { plik: `${id}.glb`, poziomy: [] };
  const polacz = (a, b) => { const o = {}; for (const [k, m] of [['p', 3], ['nor', 3], ['kol', 4]]) { o[k] = new Float32Array((a.n + b.n) * m); o[k].set(a[k]); o[k].set(b[k], a.n * m); } return { n: a.n + b.n, ...o }; };
  const w0 = warstwy.poziom0, cale = [warstwy.tablice, warstwy.linie0].filter(Boolean).reduce(polacz, w0), z0 = wypiek(w0, cale, zas), sala = SALE[id] ?? SALE[id.replace(/-(tn|perla|tor)$/, '')], dodaj = (nazwa, w) => { const g = uporzadkuj(spawaj(w)); siatki[nazwa] = g; return { siatka: nazwa, trojkaty: g.idx.length / 3, pudlo: pudlo(g).map((v) => Math.round(v * 100) / 100) }; };
  dodajSale(w0, z0.luna, sala); wpis.poziomy.push(dodaj('poziom0', naloz(w0, z0)));
  for (const i of [1, 2]) { const w = warstwy['poziom' + i]; if (w) { const sam = i === 1 && w.n > 9000, z = sam ? wypiek(w, w, zas) : przenies(w, w0, z0, zas < 60 ? zas / 3 : i === 1 ? 24 : 40); if (sam) dodajSale(w, z.luna, sala); wpis.poziomy.push(dodaj('poziom' + i, naloz(w, z))); } }
  for (const k of ['linie0', 'linie2']) if (warstwy[k]) wpis[k] = dodaj(k, warstwy[k]);
  if (warstwy.szklo0) wpis.szklo = dodaj('szklo0', warstwy.szklo0);
  if (warstwy.tablice) wpis.tablice = dodaj('tablice', warstwy.tablice);
  if (opis.zegary?.length) wpis.zegary = opis.zegary.map(({ x, g, z, r, kat }) => ({ x, y: g, z, r, kat }));
  return { wpis, siatki, drzewa: opis.drzewa ?? [] };
}

/** Miejsca drzew części → osiem liczb na drzewo, układ `rozpakujDrzewa` toru: (x, y, z, wysokość), (skala szerokości, gatunek + obrót, odcień, los).
 *  Obrót, odcień i los wynikają z miejsca, więc powtórzony eksport daje te same drzewa. */
function liczbyDrzew(lista, gatunki) {
  const los = (x, y, z, k) => { const v = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + k * 11.135) * 43758.5453; return v - Math.floor(v); }, w = new Float32Array(lista.length * 8), u8 = (v) => Math.min(255, Math.max(0, Math.round(v * 127.5)));
  lista.forEach(([x, y, z, h, r, g], i) => {
    const nr = gatunki.findIndex((q) => q.nazwa === g); if (nr < 0) throw new Error('nieznany gatunek ' + g); const t = .72 + .5 * los(x, y, z, 2);
    w.set([x, y, z, h, r / gatunki[nr].promien, nr + los(x, y, z, 5) * .996, u8(t * (.88 + .3 * los(x, y, z, 3))) * 65536 + u8(t) * 256 + u8(t * (.85 + .3 * los(x, y, z, 4))), los(x, y, z, 7)], i * 8);
  });
  return Buffer.from(w.buffer);
}

async function main() {
  const wyb = process.argv.slice(2), ids = fs.readdirSync(SUROWE).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)), robie = ids.filter((id) => !wyb.length || wyb.some((q) => id.startsWith(q)));      // `--opis` nie pasuje do żadnej części fs.mkdirSync(ZESTAW, { recursive: true });
  const plikOpisu = path.join(ZESTAW, 'dworzec21.json'), stary = fs.existsSync(plikOpisu) ? JSON.parse(fs.readFileSync(plikOpisu, 'utf8')) : { czesci: {} }, wpisy = {}, kolejka = [...robie]; let bledy = 0;
  await Promise.all(Array.from({ length: Math.min(Number(process.env.DWORZEC_WATKI) || 4, robie.length) }, () => new Promise((ok) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { praca: true } }), dalej = () => { const id = kolejka.shift(); if (id) w.postMessage(id); else { w.terminate(); ok(); } };
    w.on('message', ({ id, wpis, ms, blad }) => { if (blad) { bledy++; console.error(`${id}: ${blad}`); } else { wpisy[id] = wpis; console.log(`${id.padEnd(20)} ${wpis.poziomy.map((p) => p.trojkaty).join(' / ')}${wpis.szklo ? `  szyby ${wpis.szklo.trojkaty}` : ''}  ${(fs.statSync(path.join(ZESTAW, wpis.plik)).size / 1024).toFixed(0)} KB  ${(ms / 1000).toFixed(1)} s`); } dalej(); }); w.on('error', (e) => { bledy++; console.error(e); ok(); }); dalej();
  })));
  const gat = JSON.parse(fs.readFileSync(path.join(KORZEN, 'assets/terra-nova/tor21-drzewa/drzewa.json'), 'utf8')).gatunki, czesci = {}, kawalki = []; let od = 0;
  for (const id of ids) {
    const wpis = wpisy[id] ?? stary.czesci[id]; if (!wpis || !fs.existsSync(path.join(ZESTAW, wpis.plik))) { console.warn(`${id}: brak pliku, przelicz część`); continue; }
    delete wpis.drzewa; const l = JSON.parse(fs.readFileSync(path.join(SUROWE, id + '.json'), 'utf8')).drzewa; if (l?.length) { const b = liczbyDrzew(l, gat); wpis.drzewa = [od, l.length]; od += wpis.drzewa[1]; kawalki.push(b); } czesci[id] = wpis;
  }
  fs.writeFileSync(path.join(ZESTAW, 'drzewa.bin'), Buffer.concat(kawalki)); fs.writeFileSync(plikOpisu, JSON.stringify({ wersja: 1, czesci }) + '\n');
  console.log(`części ${Object.keys(czesci).length}, drzew ${od}, razem ${(fs.readdirSync(ZESTAW).reduce((s, f) => s + fs.statSync(path.join(ZESTAW, f)).size, 0) / 1048576).toFixed(1)} MB`); if (bledy) process.exitCode = 1;
}

if (!isMainThread && workerData?.praca) {
  await gotowe();
  parentPort.on('message', (id) => { const t = performance.now(); try { const { wpis, siatki } = buduj(id); fs.writeFileSync(path.join(ZESTAW, wpis.plik), zapiszGlb(siatki)); parentPort.postMessage({ id, wpis, ms: performance.now() - t }); } catch (e) { parentPort.postMessage({ id, blad: e.stack }); } });
} else if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
