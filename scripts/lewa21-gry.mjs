#!/usr/bin/env node
// POKŁAD LEWEJ STRONY RINGU: SUROWE SIATKI → ZESTAW GRY `assets/terra-nova/lewa21/` (krok 2 z 2).
// Krok 1: python scripts/blender/lewa21/wywoz.py [id …]       (sam numpy)
//   node scripts/lewa21-gry.mjs [początek id …]     moduły po jednym na rdzeń (do 4 naraz); `lewa21.json` powstaje zawsze w całości
//   --opis: sam opis i drzewa, bez przeliczania siatek;  LEWA21_ZESTAW=<katalog> — próba obok gotowego zestawu
//
// PLIK NA MODUŁ `<id>.glb` (EXT_meshopt_compression, wczytanie: GLTFLoader z MeshoptDecoder, bez skali i materiału), siatki po nazwie:
//   poziom0…2   bryły; barwa RGB liniowa z wypieczonym zacienieniem, alfa = kod powierzchni (słownik ringu), U = łuna lamp i wnętrz (natężenie / 4)
//   szklo0      arkusze szyb (kod 0,471 szyba, 0,474 galeria); poziomy, na których je rysować, podaje opis
//   linie0…2    wąskie pasy światła: normalna od osi pasa do krawędzi, U = pół szerokości / 8 m (wzór `src/3d/dworzec21/linie.js`)
//   kregi0…2    okręgi łóż, format jak linie, V = numer łoża w module (kolejność z `szeregiLoz` układu); barwę daje stan łoża
//   lampa0…2    lampa masztu wezwania; barwę daje stan platformy
//   ekrany      powierzchnie na treść: UV w metrach (U od środka w stronę czytania, V od dołu), barwa: R = wysokość / 256, G = numer ekranu / 255
// OPIS `lewa21.json` = { wersja, moduly: { <id>: { dl, plik, poziomy: [{ plik, siatka, trojkaty, prostokat }], linie, kregi, lampa: [{ siatka, trojkaty, poziom }],
//   szyby: { siatka, trojkaty, prostokat, poziomy: [0, 1] }, ekrany: { siatka, trojkaty, lista: [{ nazwa, nr, srodek, ku, szer, wys }] }, cien (nazwa siatki),
//   drzewa: [od, ile] w `drzewa.bin` (osiem Float32, układ `drzewaDworca`), odmiany? { <nr>: ten sam wpis } } }, statki: … (dopisuje modelarz statków, tu zostają) }.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { czytajSurowe, gotowe, pudlo, spawaj, uporzadkuj, zapiszGlb } from './tor21-gry.mjs';
import { kierunki, przenies, wypiek } from './dworzec21-gry.mjs';

const KORZEN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), SUROWE = path.join(KORZEN, '.tmp/lewa21/surowe');
export const ZESTAW = path.resolve(KORZEN, process.env.LEWA21_ZESTAW ?? 'assets/terra-nova/lewa21');
/** Zasięg zacienienia [m]: połowa typowej wnęki modułu. */
const ZASIEG = { hala: 220, 'hala-czolo': 160, 'znak-stacji': 120, 'pawilon-a': 70, 'pawilon-b': 70, maszt: 12, 'wieza-nadzoru': 60, 'keja-gladka': 60, 'keja-rozdzielnia': 50, 'keja-wezwanie': 60, skraj: 40, 'Pochylnia-DAL': 600 };
const DL = { maszt: 20, 'hala-czolo': 120, 'znak-stacji': 160, 'pawilon-a': 420, 'pawilon-b': 420, 'parking-koniec': 160, 'wieza-nadzoru': 90, 'Pochylnia-DAL': 1868 }, SWIECI = .55, WITRYNA = .44, KIER = kierunki(+(process.env.LEWA21_PROMIENI ?? 110));      // 110 próbek: przy 30 na gładkich żebrach i posadzkach zostawały plamy

/** Trawniki i rabaty (kod .11, zielone): rozległe plamy, przetarcia i kępy z szumu w miejscu wierzchołka, więc murawa nie jest jednolitą plamą barwy. */
const KOD_TRAWY = .11, losXY = (i, j) => { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return v - Math.floor(v); };
const szum = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (losXY(i, j) * (1 - u) + losXY(i + 1, j) * u) * (1 - v) + (losXY(i, j + 1) * (1 - u) + losXY(i + 1, j + 1) * u) * v; };
function trawa(kol, p, i) {
  const r = kol[i * 4], g = kol[i * 4 + 1], b = kol[i * 4 + 2]; if (Math.abs(kol[i * 4 + 3] - KOD_TRAWY) > .003 || g > .16 || g < r * .95 || g < b * 1.3) return;
  const x = p[3 * i], y = p[3 * i + 1], a = szum(x / 31 + 7.3, y / 17), c = szum(x / 9.5, y / 9.5 + 3.1), m = .78 + .56 * a + .36 * c, susza = Math.max(0, a * .7 + c * .5 - .62);      // jaśniejsze plamy są też bardziej żółte
  kol[i * 4] = Math.min(1, r * m * (1 + 1.5 * susza)); kol[i * 4 + 1] = Math.min(1, g * m * (1 + .55 * susza)); kol[i * 4 + 2] = Math.min(1, b * m);
}
/** Wypiek do warstwy: barwa przyciemniona zacienieniem, łuna w U. Świecące barwy i witryny (barwa = wymiary) zostają. */
function naloz(w, { ao, luna }) {
  const kol = w.kol.slice(), uv = new Float32Array(w.n * 2);
  for (let i = 0; i < w.n; i++) {
    trawa(kol, w.p, i); const kod = kol[i * 4 + 3], a = Math.min(1, ao[i] * 1.06), m = .22 + .78 * a * a * (1.6 - .6 * a);
    if (kod <= SWIECI && Math.abs(kod - WITRYNA) > .012) for (let k = 0; k < 3; k++) kol[i * 4 + k] = Math.round(kol[i * 4 + k] * m * 512) / 512;
    uv[i * 2] = Math.round(Math.min(1, luna[i] / 4) * 512) / 512;
  }
  return { ...w, kol, uv };
}
const polacz = (a, b) => { const o = {}; for (const [k, m] of [['p', 3], ['nor', 3], ['kol', 4]]) { o[k] = new Float32Array((a.n + b.n) * m); o[k].set(a[k]); o[k].set(b[k], a.n * m); } return { n: a.n + b.n, ...o }; };
/** Lampa oświetla otoczenie mocniej, niż sama wygląda na ekranie (jej jasność obcina obraz), więc w wypieku ma większą moc. Łuna w grze ma barwę ciepłych lamp,
 *  dlatego turkusowe linie dokładają tylko trochę. Krotność na moduł, bo hala ma lampy 300 m nad posadzką, a parking 20 m. */
const MOC_LAMP = { hala: 3.4, 'hala-czolo': 2.2, 'znak-stacji': 2.4, 'pawilon-a': 3, 'pawilon-b': 3, 'wieza-nadzoru': 2, maszt: 2, 'keja-gladka': 4.5, 'keja-rozdzielnia': 4.5, 'keja-wezwanie': 4.5 };
const lampyWypieku = (w, k) => { const q = { ...w, kol: w.kol.slice() }; for (let i = 0; i < w.n; i++) if (w.kol[i * 4 + 3] > SWIECI) { const m = w.kol[i * 4] > w.kol[i * 4 + 2] ? k : .45; for (let j = 0; j < 3; j++) q.kol[i * 4 + j] *= m; } return q; };
/** Szkło malowane na dalszych poziomach (dach hali, ściany pawilonów): świeci tyle, ile oświetlone wnętrze, które widać przez prawdziwe szyby. Barwa z `barwy_lewa.py` → łuna. */
const WNETRZE = [{ rgb: [.178, .162, .141], luna: .29 }, { rgb: [.050, .115, .125], luna: .5 }, { rgb: [.215, .222, .150], luna: .12 }];
const swiecWnetrzem = (w, z) => { for (let i = 0; i < w.n; i++) for (const q of WNETRZE) if (q.rgb.every((v, k) => Math.abs(w.kol[i * 4 + k] - v) < .002)) z.luna[i] = Math.max(z.luna[i], q.luna); return z; };
/** Moduły ciągnięte wzdłuż ringu stoją w rzędzie: przy końcu lampy sąsiada świecą tak samo jak własne, a wypiek ich nie widzi. Końce biorą więc łunę ze środka
 *  modułu, z miejsc o tym samym boku, wysokości i zwrocie. Na dalszych poziomach, gdzie ściana ma wierzchołki tylko na końcach, zapala to całą ścianę. */
const CIAGLE = new Set(['keja-gladka', 'keja-rozdzielnia', 'keja-wezwanie', 'hala', 'skraj', 'parking-l', 'parking-m', 'parking-s', 'parking-dworzec']);
function zeSrodka(w, z, wz, zz, pol = 473) {
  const S = new Map(), k = (g, h, n) => Math.round(g / 5) + ':' + Math.round(h / 5) + ':' + n, zwrot = (q, i) => { const x = Math.abs(q.nor[3 * i]), y = q.nor[3 * i + 1], h = q.nor[3 * i + 2]; return h > .8 ? 'g' : h < -.8 ? 'd' : x > .7 ? 'x' : y > 0 ? 'k' : 'm'; };
  for (let i = 0; i < wz.n; i++) if (Math.abs(wz.p[3 * i]) < pol - 40) { const q = k(wz.p[3 * i + 1], wz.p[3 * i + 2], zwrot(wz, i)), s = S.get(q) ?? [0, 0]; s[0] += zz.luna[i]; s[1]++; S.set(q, s); }
  for (let i = 0; i < w.n; i++) if (Math.abs(w.p[3 * i]) > pol - 34) { const s = S.get(k(w.p[3 * i + 1], w.p[3 * i + 2], zwrot(w, i))); if (s?.[1] > 2) z.luna[i] = Math.max(z.luna[i], s[0] / s[1]); }
  return z;
}
/** Ramię krzywej: przy samej lampie kamień nie wypala się do bieli. */
const zmiekcz = (z) => { for (let i = 0; i < z.luna.length; i++) z.luna[i] /= 1 + .42 * z.luna[i]; return z; };
/** Moc okręgu łoża w wypieku: w grze ciepły albo turkusowy, więc sąsiedztwo bierze umiarkowaną, białą łunę. */
const przygas = (w, k) => { const q = { ...w, kol: w.kol.slice() }; for (let i = 0; i < w.n; i++) for (let j = 0; j < 3; j++) q.kol[i * 4 + j] *= k; return q; };

export function buduj(id) {
  const { opis, warstwy: W } = czytajSurowe(id, SUROWE), rodzaj = id.split('~')[0], zas = ZASIEG[rodzaj] ?? 45, siatki = {}, plik = `${id}.glb`, wpis = { dl: DL[rodzaj] ?? 946, plik, poziomy: [] };
  const dodaj = (nazwa, w) => { const g = uporzadkuj(spawaj(w)); siatki[nazwa] = g; return { siatka: nazwa, trojkaty: g.idx.length / 3, prostokat: pudlo(g).map((v) => Math.round(v * 100) / 100) }; };
  const naPoziom = (i, w) => wpis.poziomy.push({ plik, ...dodaj('poziom' + i, w), nr: i });
  if (W.poziom0) {
    const w0 = W.poziom0, cale = [W.ekrany, W.linie0, W.lampa0, W.kregi0 && przygas(W.kregi0, .35)].filter(Boolean).reduce(polacz, w0), z0 = zmiekcz(wypiek(w0, lampyWypieku(cale, MOC_LAMP[rodzaj] ?? 1.5), zas, KIER, 3)); if (CIAGLE.has(rodzaj)) zeSrodka(w0, z0, w0, { luna: z0.luna.slice() }); naPoziom(0, naloz(w0, z0));
    for (const i of [1, 2]) { const w = W['poziom' + i], z = przenies(w, w0, z0, i === 1 ? Math.max(12, zas / 6) : Math.max(24, zas / 3)); if (CIAGLE.has(rodzaj)) zeSrodka(w, z, w0, z0); naPoziom(i, naloz(w, swiecWnetrzem(w, z))); }
  } else naPoziom(2, naloz(W.poziom2, wypiek(W.poziom2, W.linie2 ? polacz(W.poziom2, W.linie2) : W.poziom2, zas, KIER, 3)));
  for (const k of ['linie', 'kregi', 'lampa']) { const l = [0, 1, 2].filter((i) => W[k + i]).map((i) => ({ poziom: i, ...dodaj(k + i, W[k + i]) })); if (l.length) wpis[k] = l; }
  if (W.szklo0) wpis.szyby = { ...dodaj('szklo0', W.szklo0), poziomy: rodzaj === 'hala' ? [0, 1] : [0] };
  if (W.ekrany) wpis.ekrany = { ...dodaj('ekrany', W.ekrany), lista: opis.ekrany };
  if (W.poziom1) wpis.cien = 'poziom1';
  return { wpis, siatki };
}

/** Miejsca drzew → osiem liczb na drzewo: (x, y, z, wysokość), (skala szerokości, gatunek + obrót, odcień, los); wszystko z miejsca, więc eksport jest powtarzalny. */
export function liczbyDrzew(lista, gatunki) {
  const los = (x, y, z, k) => { const v = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + k * 11.135) * 43758.5453; return v - Math.floor(v); }, w = new Float32Array(lista.length * 8), u8 = (v) => Math.min(255, Math.max(0, Math.round(v * 127.5)));
  lista.forEach(([x, y, z, h, r, g], i) => {
    const nr = gatunki.findIndex((q) => q.nazwa === g); if (nr < 0) throw new Error('nieznany gatunek ' + g); const t = .72 + .5 * los(x, y, z, 2);
    w.set([x, y, z, h, r / gatunki[nr].promien, nr + los(x, y, z, 5) * .996, u8(t * (.88 + .3 * los(x, y, z, 3))) * 65536 + u8(t) * 256 + u8(t * (.85 + .3 * los(x, y, z, 4))), los(x, y, z, 7)], i * 8);
  });
  return Buffer.from(w.buffer);
}

const czytajOpis = (p) => (fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : {});
async function main() {
  const wyb = process.argv.slice(2), ids = fs.readdirSync(SUROWE).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort(), robie = ids.filter((id) => !wyb.length || wyb.some((q) => id.startsWith(q))); fs.mkdirSync(ZESTAW, { recursive: true });
  const plikOpisu = path.join(ZESTAW, 'lewa21.json'), stare = {}, wpisy = {}, kolejka = [...robie]; let bledy = 0;
  for (const [id, w] of Object.entries(czytajOpis(plikOpisu).moduly ?? {})) { const { odmiany = {}, ...reszta } = w; stare[id] = reszta; for (const [o, q] of Object.entries(odmiany)) stare[`${id}~${o}`] = q; }
  await Promise.all(Array.from({ length: Math.min(4, robie.length) }, () => new Promise((ok) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { lewa21: true } }), dalej = () => { const id = kolejka.shift(); if (id) w.postMessage(id); else { w.terminate(); ok(); } };
    w.on('message', ({ id, wpis, ms, blad }) => { if (blad) { bledy++; console.error(`${id}: ${blad}`); } else { wpisy[id] = wpis; const s = (k) => (wpis[k] ? `  ${k} ${wpis[k].map((q) => q.trojkaty).join('/')}` : ''); console.log(`${id.padEnd(20)} ${wpis.poziomy.map((p) => p.trojkaty).join(' / ')}${s('linie')}${s('kregi')}${s('lampa')}${wpis.szyby ? `  szyby ${wpis.szyby.trojkaty}` : ''}  ${(fs.statSync(path.join(ZESTAW, wpis.plik)).size / 1024).toFixed(0)} KB  ${(ms / 1000).toFixed(1)} s`); } dalej(); });
    w.on('error', (e) => { bledy++; console.error(e); ok(); }); dalej();
  })));
  const gat = JSON.parse(fs.readFileSync(path.join(KORZEN, 'assets/terra-nova/tor21-drzewa/drzewa.json'), 'utf8')).gatunki, moduly = {}, kawalki = []; let od = 0;
  for (const id of ids) {
    const wpis = wpisy[id] ?? stare[id]; if (!wpis || !fs.existsSync(path.join(ZESTAW, wpis.plik))) { console.warn(`${id}: brak pliku, przelicz moduł`); continue; }
    delete wpis.drzewa; const l = JSON.parse(fs.readFileSync(path.join(SUROWE, id + '.json'), 'utf8')).drzewa; if (l?.length) { kawalki.push(liczbyDrzew(l, gat)); wpis.drzewa = [od, l.length]; od += l.length; }
    const [rodzaj, odm] = id.split('~'); if (odm) (moduly[rodzaj].odmiany ??= {})[odm] = wpis; else moduly[id] = wpis;
  }
  fs.writeFileSync(path.join(ZESTAW, 'drzewa.bin'), Buffer.concat(kawalki));
  // wpisy statków robi modelarz statków, więc czytamy je dopiero teraz i oddajemy bez zmian
  const { statki = {}, ...inne } = czytajOpis(plikOpisu), tmp = plikOpisu + '.' + process.pid; fs.writeFileSync(tmp, JSON.stringify({ ...inne, wersja: 1, moduly, statki }) + '\n'); fs.renameSync(tmp, plikOpisu);
  const B = Object.values(moduly).flatMap((w) => [w, ...Object.values(w.odmiany ?? {})]).reduce((s, w) => s + fs.statSync(path.join(ZESTAW, w.plik)).size, 0); console.log(`modułów ${Object.keys(moduly).length}, drzew ${od}, razem ${(B / 1048576).toFixed(2)} MB`); if (bledy) process.exitCode = 1;
}

if (!isMainThread && workerData?.lewa21) {
  await gotowe();
  parentPort.on('message', (id) => { const t = performance.now(); try { const { wpis, siatki } = buduj(id); fs.writeFileSync(path.join(ZESTAW, wpis.plik), zapiszGlb(siatki)); parentPort.postMessage({ id, wpis, ms: performance.now() - t }); } catch (e) { parentPort.postMessage({ id, blad: e.stack }); } });
} else if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
