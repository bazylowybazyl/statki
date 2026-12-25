#!/usr/bin/env node
// WIEŻE I MUR LEWEJ STRONY RINGU: SUROWE SIATKI → ZESTAW GRY `assets/terra-nova/wieze21/` (krok 2 z 2).
// Krok 1: python scripts/blender/wieze21/wywoz.py [id …]       (sam numpy)
//   node scripts/wieze21-gry.mjs [początek id …]     modele po jednym na rdzeń (do 4 naraz); oba opisy powstają zawsze w całości
//   WIEZE21_ZESTAW=<katalog>: próba obok gotowego zestawu;  WIEZE21_PROMIENI: ile próbek zacienienia na wierzchołek
//
// PLIK NA MODEL `<id>.glb` w formacie pokładu lewej strony (nagłówek `scripts/lewa21-gry.mjs`): `poziom0…2` (barwa z zacienieniem, alfa = kod powierzchni,
// U = łuna / 4) i `linie0…2` (wąskie pasy światła, U = pół szerokości / 8 m). Metry, +X z lotem, +Y ku kosmosowi, +Z w górę.
// OPISY: `wieze21.json` (baszty, wsporniki, jarzma, kule, działko) i `burta.json` (elementy muru) = { wersja, moduly: { <id>: { dl, plik,
//   poziomy: [{ plik, siatka, trojkaty, prostokat, nr }], linie?: [{ siatka, trojkaty, prostokat, poziom }], odmiany?: { <nr>: ten sam wpis } } } }.
//   Jarzmo nie ma poziomu 2: z 16 km go nie widać.
// ŁUNA: na baszcie i murze świecą ciepłe lampy modelu. Na kuli klin (Y powyżej 0,65 R) bierze łunę tylko od niebieskiej szczeliny, reszta tylko od lampek,
// bo gra barwi te dwa miejsca osobno, a siłę szczeliny zmienia ze stanem kuli.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { czytajSurowe, gotowe, pudlo, spawaj, uporzadkuj, zapiszGlb } from './tor21-gry.mjs';
import { kierunki, przenies, wypiek } from './dworzec21-gry.mjs';

const KORZEN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), SUROWE = path.join(KORZEN, '.tmp/wieze21/surowe');
export const ZESTAW = path.resolve(KORZEN, process.env.WIEZE21_ZESTAW ?? 'assets/terra-nova/wieze21'), OPISY = { wieze: 'wieze21.json', burta: 'burta.json' };
const SWIECI = .55, STEROWNIA = .26, KIER = kierunki(+(process.env.WIEZE21_PROMIENI ?? 110)), KULE = { 'kula-wielka': 450, 'kula-srednia': 250, 'kula-mala': 130, dzialko: 90 };
/** Długość modułu [m]: tyle miejsca zajmuje w murze przy skali 1. */
const DL = { gzyms: 946, 'pas-szeroki': 946, 'pas-waski': 946, rama: 1350, slup: 300, 'spod-szeroki': 946, 'spod-waski': 946, 'spod-skos-a': 946, 'spod-skos-b': 1892 };
/** Zasięg zacienienia [m]: połowa typowej wnęki modelu. */
const ZASIEG = { 'baszta-rog': 150, 'baszta-mur': 100, 'baszta-molo': 60, konsola: 130, jarzmo: 60, 'kula-wielka': 95, 'kula-srednia': 55, 'kula-mala': 30, dzialko: 20, pas: 110, rama: 130, slup: 90, spod: 110, gzyms: 26 };
/** Lampa oświetla otoczenie mocniej, niż sama wygląda na ekranie, więc w wypieku ma większą moc. */
const MOC_LAMP = { baszta: 2.6, konsola: 3, jarzmo: 2.4, kula: 2, dzialko: 2, pas: 2.6, rama: 3, slup: 2.6, spod: 3.4, gzyms: 2 };
/** Poświata: [najwięcej, zasięg [m]]. Listwa leży w płaszczyźnie kamienia i sama go nie oświetla, a ściana ma wierzchołki dopiero na rogach, więc światło rozchodzące się
 *  wokół lamp liczy się z odległości i powierzchni lampy. Dzięki temu w nocy widać kamień, a nie same kreski. */
const POSWIATA = { baszta: [.24, 190], konsola: [.12, 120], rama: [.30, 200], slup: [.28, 160], pas: [.17, 120], spod: [.15, 140], gzyms: [.12, 40] }, LAMPA_M2 = 3500;
function poswiata(w, z, cale, [naj, D]) {
  const T = []; for (let t = 0; t < cale.n / 3; t++) { const c = t * 12, P = cale.p.subarray(t * 9, t * 9 + 9); if (cale.kol[c + 3] <= SWIECI || niebieska(cale, t * 3)) continue; const u = [3, 4, 5].map((j) => P[j] - P[j - 3]), v = [6, 7, 8].map((j) => P[j] - P[j - 6]), pole = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2; if (pole < 40) continue; for (const q of [.17, .5, .83]) T.push([0, 1, 2].map((k) => { const d = [P[k], P[k + 3], P[k + 6]], dl = [Math.hypot(...u), Math.hypot(...v)]; return dl[0] > dl[1] ? d[0] + (d[1] - d[0]) * q : d[0] + (d[2] - d[0]) * q; }).concat(pole / 3)); }
  const pam = new Map(); for (let i = 0; i < w.n; i++) { const X = [0, 1, 2].map((k) => w.p[i * 3 + k]), N = [0, 1, 2].map((k) => w.nor[i * 3 + k]), kl = X.map(Math.round).join() + N.map((v) => Math.round(v * 3)).join(); let l = pam.get(kl); if (l === undefined) { let s = 0; for (const [x, y, h, m] of T) { const a = x - X[0], b = y - X[1], c = h - X[2], d = Math.sqrt(a * a + b * b + c * c); if (d < 5 * D) s += m * Math.exp(-d / D) * (.35 + .65 * Math.max(0, (a * N[0] + b * N[1] + c * N[2]) / Math.max(d, 1))); } pam.set(kl, l = naj * (1 - Math.exp(-s / LAMPA_M2))); } z.luna[i] += l; }
  return z;
}
/** Moduły stojące w rzędzie: przy końcu świecą i zasłaniają też bryły sąsiada. */
const W_RZEDZIE = new Set(['gzyms', 'pas-szeroki', 'pas-waski', 'spod-szeroki', 'spod-waski']);
const wez = (T, id) => T[id] ?? T[id.split('-')[0]];

const polacz = (a, b) => { const o = {}; for (const [k, m] of [['p', 3], ['nor', 3], ['kol', 4]]) { o[k] = new Float32Array((a.n + b.n) * m); o[k].set(a[k]); o[k].set(b[k], a.n * m); } return { n: a.n + b.n, ...o }; };
const niebieska = (w, i) => w.kol[i * 4 + 3] > SWIECI && w.kol[i * 4] < w.kol[i * 4 + 2];
/** Kopia z lampami mocniejszymi `cieple` razy, a szczeliną `zimne` razy. */
const lampy = (w, cieple, zimne) => { const q = { ...w, kol: w.kol.slice() }; for (let i = 0; i < w.n; i++) if (w.kol[i * 4 + 3] > SWIECI) { const m = niebieska(w, i) ? zimne : cieple; for (let j = 0; j < 3; j++) q.kol[i * 4 + j] *= m; } return q; };
/** Końcówka sąsiedniego modułu przesunięta o `dl`: trójkąty do 260 m od styku. */
function sasiad(w, dl) {
  const T = []; for (let t = 0; t < w.n / 3; t++) if ([0, 1, 2].some((v) => Math.abs(w.p[t * 9 + v * 3] + dl) < Math.abs(dl) / 2 + 260)) T.push(t);
  const o = { n: T.length * 3, p: new Float32Array(T.length * 9), nor: new Float32Array(T.length * 9), kol: new Float32Array(T.length * 12) }; T.forEach((t, i) => { o.p.set(w.p.subarray(t * 9, t * 9 + 9), i * 9); o.nor.set(w.nor.subarray(t * 9, t * 9 + 9), i * 9); o.kol.set(w.kol.subarray(t * 12, t * 12 + 12), i * 12); }); for (let i = 0; i < o.n; i++) o.p[i * 3] += dl; return o;
}
/** Najdalszy poziom ma wierzchołki tylko na rogach brył, więc próbki trafiają raz w cień, raz w lampę i dają pręgi: ściany tej samej barwy i zwrotu biorą średnią. */
function srednie(w, z) {
  const G = new Map(), kl = Array.from({ length: w.n }, (_, i) => [0, 1, 2, 3].map((k) => Math.round(w.kol[i * 4 + k] * 999)).join() + ':' + Math.round(w.nor[i * 3 + 2] * 1.4)); kl.forEach((k, i) => { const g = G.get(k) ?? [0, 0, 0]; g[0] += z.ao[i]; g[1] += z.luna[i]; g[2]++; G.set(k, g); });
  kl.forEach((k, i) => { const g = G.get(k); z.ao[i] = Math.max(.72, g[0] / g[2]); z.luna[i] = g[1] / g[2]; }); return z;
}
/** Ramię krzywej: przy samej lampie kamień nie wypala się do bieli. */
const zmiekcz = (z) => { for (let i = 0; i < z.luna.length; i++) z.luna[i] /= 1 + .42 * z.luna[i]; return z; };
function naloz(w, { ao, luna }) {
  const kol = w.kol.slice(), uv = new Float32Array(w.n * 2);
  for (let i = 0; i < w.n; i++) {
    const kod = kol[i * 4 + 3], a = Math.min(1, ao[i] * 1.06), m = .22 + .78 * a * a * (1.6 - .6 * a);
    if (kod <= SWIECI && Math.abs(kod - STEROWNIA) > .012) for (let k = 0; k < 3; k++) kol[i * 4 + k] = Math.round(kol[i * 4 + k] * m * 512) / 512;
    uv[i * 2] = Math.round(Math.min(1, luna[i] / 4) * 512) / 512;
  }
  return { ...w, kol, uv };
}

export function buduj(id) {
  const { opis, warstwy: W } = czytajSurowe(id, SUROWE), rodzaj = id.split('~')[0], zas = wez(ZASIEG, rodzaj) ?? 60, moc = wez(MOC_LAMP, rodzaj) ?? 2, R = KULE[rodzaj], siatki = {}, plik = `${id}.glb`, wpis = { dl: DL[rodzaj] ?? 1, plik, poziomy: [] };
  const dodaj = (nazwa, w) => { const g = uporzadkuj(spawaj(w)); siatki[nazwa] = g; return { siatka: nazwa, trojkaty: g.idx.length / 3, prostokat: pudlo(g).map((v) => Math.round(v * 100) / 100) }; };
  const w0 = W.poziom0; let cale = [W.linie0, W.swiatlo0, W.oslona0].filter(Boolean).reduce(polacz, w0); if (W_RZEDZIE.has(rodzaj)) cale = polacz(polacz(cale, sasiad(cale, DL[rodzaj])), sasiad(cale, -DL[rodzaj]));
  /** Kula: łuna klina od samej szczeliny, reszty od samych lampek. */
  const kulisty = (w, c) => { const z = zmiekcz(wypiek(w, lampy(c, moc, 0), zas, KIER, 3)), n = zmiekcz(wypiek(w, lampy(c, 0, 1.6), zas * 1.6, KIER, 2)); for (let i = 0; i < w.n; i++) { const x = w.p[i * 3], y = w.p[i * 3 + 1], h = w.p[i * 3 + 2], d = Math.sqrt(x * x + y * y + h * h) / R; if (y > .65 * R) z.luna[i] = n.luna[i]; else z.luna[i] += .06; if (d > .994 && d < 1.004) z.ao[i] = Math.max(z.ao[i], .9); } return z; };      // wierzch płyty: cień szwu zostaje na jego krawędzi, inaczej płyty wyglądają jak poduszki
  const z0 = R ? kulisty(w0, cale) : zmiekcz(wypiek(w0, lampy(cale, moc, 0), zas, KIER, 3)); if (wez(POSWIATA, rodzaj)) poswiata(w0, z0, cale, wez(POSWIATA, rodzaj));
  wpis.poziomy.push({ plik, ...dodaj('poziom0', naloz(w0, z0)), nr: 0 });
  for (const i of [1, 2]) if (W['poziom' + i]) { const w = W['poziom' + i], z = przenies(w, w0, z0, i === 1 ? Math.max(12, zas / 3) : Math.max(24, zas * .8)); if (R) for (let j = 0; j < w.n; j++) z.ao[j] = w.kol[j * 4] > .2 ? .93 : .7;      // wierzchołki prostszej kuli leżą na szwach pełnej, w ich cieniu
    else if (i === 2) srednie(w, z);
    wpis.poziomy.push({ plik, ...dodaj('poziom' + i, naloz(w, z)), nr: i }); }
  const l = [0, 1, 2].filter((i) => W['linie' + i]).map((i) => ({ poziom: i, ...dodaj('linie' + i, W['linie' + i]) })); if (l.length) wpis.linie = l;
  return { zestaw: opis.zestaw, wpis, siatki };
}

const czytajOpis = (p) => (fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : {});
async function main() {
  const wyb = process.argv.slice(2), ids = fs.readdirSync(SUROWE).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort(), robie = ids.filter((id) => !wyb.length || wyb.some((q) => id.startsWith(q))); fs.mkdirSync(ZESTAW, { recursive: true });
  const stare = {}, wpisy = {}, gdzie = Object.fromEntries(ids.map((id) => [id, JSON.parse(fs.readFileSync(path.join(SUROWE, id + '.json'), 'utf8')).zestaw])), kolejka = [...robie]; let bledy = 0;
  for (const n of Object.values(OPISY)) for (const [id, w] of Object.entries(czytajOpis(path.join(ZESTAW, n)).moduly ?? {})) { const { odmiany = {}, ...reszta } = w; stare[id] = reszta; for (const [o, q] of Object.entries(odmiany)) stare[`${id}~${o}`] = q; }
  await Promise.all(Array.from({ length: Math.min(4, robie.length) }, () => new Promise((ok) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { wieze21: true } }), dalej = () => { const id = kolejka.shift(); if (id) w.postMessage(id); else { w.terminate(); ok(); } };
    w.on('message', ({ id, wpis, ms, blad }) => { if (blad) { bledy++; console.error(`${id}: ${blad}`); } else { wpisy[id] = wpis; console.log(`${id.padEnd(16)} ${wpis.poziomy.map((p) => p.trojkaty).join(' / ')}${wpis.linie ? `  linie ${wpis.linie.map((q) => q.trojkaty).join('/')}` : ''}  ${(fs.statSync(path.join(ZESTAW, wpis.plik)).size / 1024).toFixed(0)} KB  ${(ms / 1000).toFixed(1)} s`); } dalej(); });
    w.on('error', (e) => { bledy++; console.error(e); ok(); }); dalej();
  })));
  for (const [zestaw, n] of Object.entries(OPISY)) {
    const moduly = {}; for (const id of ids) { if (gdzie[id] !== zestaw) continue; const wpis = wpisy[id] ?? stare[id]; if (!wpis || !fs.existsSync(path.join(ZESTAW, wpis.plik))) { console.warn(`${id}: brak pliku, przelicz model`); continue; } const [rodzaj, odm] = id.split('~'); if (odm) (moduly[rodzaj].odmiany ??= {})[odm] = wpis; else moduly[id] = wpis; }
    const p = path.join(ZESTAW, n), tmp = p + '.' + process.pid; fs.writeFileSync(tmp, JSON.stringify({ wersja: 1, moduly }) + '\n'); fs.renameSync(tmp, p);
    const B = Object.values(moduly).flatMap((w) => [w, ...Object.values(w.odmiany ?? {})]).reduce((s, w) => s + fs.statSync(path.join(ZESTAW, w.plik)).size, 0); console.log(`${n}: modeli ${Object.keys(moduly).length}, ${(B / 1048576).toFixed(2)} MB`);
  }
  if (bledy) process.exitCode = 1;
}

if (!isMainThread && workerData?.wieze21) {
  await gotowe();
  parentPort.on('message', (id) => { const t = performance.now(); try { const { wpis, siatki } = buduj(id); fs.writeFileSync(path.join(ZESTAW, wpis.plik), zapiszGlb(siatki)); parentPort.postMessage({ id, wpis, ms: performance.now() - t }); } catch (e) { parentPort.postMessage({ id, blad: e.stack }); } });
} else if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
