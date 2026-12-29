// Podgląd gondoli bez karty i bez Chrome: z-bufor na CPU, a materiał i gaz to te same grafy TSL przetłumaczone na JS
// (`gondola-tsl-js.mjs`). Do strojenia, gdy kolejka Chrome jest zajęta; światło i odbicia są uproszczone, więc wygląd zatwierdza
// dopiero `scripts/webgpu/gondola-demo.mjs`.
//   node scripts/gondola-podglad.mjs [--widok rufa,bok,lopatki,wnetrze,gora,daleko] [--model szeroki|mars] (szeroki silnik albo gondola Marsa; widoki rufa,bok,gora,wnetrze,zboku) [--stan ciag|dopalacz|postoj|rozruch|stygnie] [--hamuj 0…1]
//        [--film 12 --co 1 --akcja odpal|gasi|dopalacz|hamuj] (kolejne klatki co N/60 s od chwili rozkazu; bryła z pierwszej klatki)
//        [--okret 1] (na Aquili: widoki okret, tyl, bliskoTyl) [--obudowa 0] [--gaz 0] [--rozm 840x540] [--nazwa x] [--out .tmp/gondola/cpu]
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { join, resolve as sciezka } from 'node:path';
import { podmienTSL, skompiluj, wProgramie } from './gondola-tsl-js.mjs';

await podmienTSL();
const { brylaGondoli } = await import('../src/3d/okretySzkielet/gondola/bryly.js'), { brylaSzerokiego } = await import('../src/3d/okretySzkielet/gondola/brylySzerokiego.js');
const { WARIANT_BOCZNY, WARIANT_GONDOLI_MARSA, WARIANT_LAMELI, WARIANT_MARSA, WARIANT_SKRZYDLA, WARIANT_TN, materialGondoli, uniformyGondoli } = await import('../src/3d/okretySzkielet/gondola/material.js');
const { plazmaKanalu, wstegaGazu, zaslonyWsteczne } = await import('../src/3d/okretySzkielet/gondola/gazSzeroki.js'), { krokSzerokiego, utworzSzeroki } = await import('../src/okrety-szkielet/gondola/szczeki.js');
const { BARWY_MARSA, gazKomory, gazStrugi, gazWsteczny } = await import('../src/3d/okretySzkielet/gondola/gaz.js');
const { brylaLamel } = await import('../src/3d/okretySzkielet/gondola/brylyLamel.js'), { plazmaPierscieni, wstegaLamel, arkuszeWsteczne } = await import('../src/3d/okretySzkielet/gondola/gazLamel.js'), { krokLameli, utworzLamele } = await import('../src/okrety-szkielet/gondola/lamele.js');
const { brylaSkrzydla, SB, SK } = await import('../src/3d/okretySzkielet/gondola/brylySkrzydla.js'), { brylaBoczna } = await import('../src/3d/okretySzkielet/gondola/brylaBoczna.js'), { arkuszeSkrzydla, komoraPoprzeczna, wstegaSkrzydla } = await import('../src/3d/okretySzkielet/gondola/gazSkrzydla.js');
const { ruchCzesci, ruchLameli, ruchSkrzydla, ruchSzerokiego } = await import('../src/3d/okretySzkielet/gondola/gondola3D.js');
const mech = await import('../src/okrety-szkielet/gondola/mechanizm.js');

const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((s) => { const [k, ...v] = s.trim().split(/[ =]/); return [k, v.join(' ') || '1']; }));
const [W, H] = (args.rozm || '840x540').split('x').map(Number), SS = 2, out = sciezka(args.out || '.tmp/gondola/cpu'), t0 = performance.now();
mkdirSync(out, { recursive: true });
// [x celu, azymut od osi, kąt nad osią, wysokość kadru]
// kadr obrazu Codexa (`.tmp/gondola/codex/rufa.py`, ujęcie „skos”): cel, kąty i ogniskowa jak w Blenderze
const WZOR = [43.3, 30, 24, 490.4, 0, 21.2, 0.2093];
const MODEL = args.model === 'boczny'
  ? { bryla: () => brylaBoczna({ detal: Number(args.detal || 0) }), zrodla: ['brylySkrzydla', 'brylaBoczna'], wariant: WARIANT_BOCZNY, gazy: [komoraPoprzeczna, wstegaSkrzydla, arkuszeSkrzydla].map((f) => (V) => f(V, SB)), nazwy: ['okno', 'wstega', 'arkusze'], krok: krokLameli, stan: utworzLamele, ruch: ruchSkrzydla, postep: (s) => s.drzwi,
    widoki: { rufa: [50, 38, 26, 210], okno: [34, 24, 36, 120, 10, 62], bok: [40, 70, 20, 190], wylot: [80, 12, 14, 170], glebia: [70, 32, 12, 90, 30], gora: [30, 80, 55, 240], struga: [260, 70, 34, 520], wprost: [60, 0, 7, 200], tyl: [60, 42, 30, 420], bokL: [40, 40, 34, 300], bokGora: [10, 62, 52, 330], bokSrodek: [40, -34, 30, 330], rufaOkretu: [-60, 14, 40, 1250, -311], zGory: [-40, 0, 74, 1000, -311] } }
  : args.model === 'skrzydlo'
  ? { bryla: () => brylaSkrzydla({ detal: Number(args.detal || 0) }), zrodla: ['brylySkrzydla', 'kreator'], wariant: WARIANT_SKRZYDLA, gazy: [komoraPoprzeczna, wstegaSkrzydla, arkuszeSkrzydla], nazwy: ['okno', 'wstega', 'arkusze'], krok: krokLameli, stan: utworzLamele, ruch: ruchSkrzydla, postep: (s) => s.drzwi,
    widoki: { wzor: WZOR, rufa: [70, 38, 26, 340], okno: [34, 24, 36, 130, 30, 62], wlot: [54, 35, 42, 100, 96, 46], szczelina: [16, 60, 30, 130, 40, 90], wylot: [80, 12, 14, 230], glebia: [70, 32, 12, 110, 70], gora: [40, 80, 55, 330], zboku: [50, 86, 6, 230], tyl: [60, 42, 30, 620], tylBlisko: [50, 52, 40, 420, 20], kamera: [-300, 90, 50, 2100], struga: [260, 70, 34, 520], wprost: [60, 0, 7, 420] } }
  : args.model === 'lamele'
  ? { bryla: () => brylaLamel({ detal: Number(args.detal || 0) }), zrodla: ['brylyLamel', 'kreator'], wariant: WARIANT_LAMELI, gazy: [plazmaPierscieni, wstegaLamel, arkuszeWsteczne], nazwy: ['komora', 'wstega', 'arkusze'], krok: krokLameli, stan: utworzLamele, ruch: ruchLameli, postep: (s) => s.drzwi,
    widoki: { rufa: [95, 38, 24, 290], bok: [50, 60, 46, 130, 40], gora: [70, 88, 58, 270], wnetrze: [112, 10, 8, 150], zboku: [70, 86, 4, 170], blisko: [100, 52, 26, 110, 55], tylko: [60, 30, 30, 330], okret: [-250, 60, 42, 1500], struga: [260, 70, 34, 480], tyl: [90, 42, 30, 620], tylBlisko: [80, 52, 40, 400, 20], kamera: [-300, 90, 50, 2100] } }
  : args.model === 'szeroki'
  ? { bryla: brylaSzerokiego, zrodla: ['brylySzerokiego', 'kreator'], wariant: WARIANT_MARSA, gazy: [plazmaKanalu, wstegaGazu, zaslonyWsteczne], nazwy: ['kanal', 'wstega', 'zaslony'], krok: krokSzerokiego, stan: utworzSzeroki, ruch: ruchSzerokiego, postep: (s) => s.drzwi,
    widoki: { rufa: [120, 38, 22, 420], bok: [70, 62, 48, 190, 50], gora: [90, 88, 58, 380], wnetrze: [120, 10, 8, 230], zboku: [100, 86, 4, 260], blisko: [110, 60, 30, 220, 80], okret: [-250, 60, 42, 1500], struga: [300, 70, 34, 560], tyl: [90, 42, 30, 620], tylBlisko: [80, 52, 40, 400, 20], kamera: [-300, 90, 50, 2100] } }
  : { bryla: () => brylaGondoli({ styl: args.model === 'mars' ? 'mars' : 'tn', detal: Number(args.detal || 0) }), zrodla: ['bryly', 'kreator'], wariant: args.model === 'mars' ? WARIANT_GONDOLI_MARSA : WARIANT_TN, gazy: args.model === 'mars' ? [gazKomory, gazStrugi, gazWsteczny].map((f) => (V) => f(V, BARWY_MARSA)) : [gazKomory, gazStrugi, gazWsteczny], nazwy: ['komora', 'struga', 'wsteczny'], krok: mech.krokGondoli, stan: mech.utworzGondole, ruch: ruchCzesci, postep: (s) => s.plaszcz * 0.5 + s.drzwi * 0.5, widoki: null };
const { krok: krokGondoli, stan: utworzGondole } = MODEL, PLASKI = MODEL.wariant.plaski, BOK = args.model === 'boczny', GORA_Y = PLASKI && !(BOK && args.okret);      // boczny stoi pionowo: na okręcie góra to jego oś Z
const WIDOKI = MODEL.widoki || { rufa: [160, 34, 20, 260], bok: [70, 88, 22, 130], lopatki: [128, 62, 24, 130], wnetrze: [170, 7, 5, 140], gora: [130, 90, 62, 420], struga: [330, 80, 30, 330], daleko: [150, 60, 40, 700],
  // na okręcie: cel to punkt okrętu względem dużej gondoli
  okret: [-560, 90, 50, 2100], tyl: [90, 40, 30, 760, -67], bliskoTyl: [130, 52, 34, 440] };
const U = uniformyGondoli(), mat = wProgramie(() => materialGondoli(U, null, MODEL.wariant)), m = mat.w;
const cieniuj = skompiluj({ _: { program: mat.program, wyjscie: { c: [] } }, kol: m.colorNode, ro: m.roughnessNode, me: m.metalnessNode, em: m.emissiveNode, ao: m.aoNode, ma: m.maskNode });
const gazy = MODEL.gazy.map((f) => skompiluj({ rgb: f(U).material.fragmentNode }));

/** Bryła z AO z dysku, dopóki jej kod się nie zmienił. */
function bryla() {
  const kod = MODEL.zrodla.map((n) => readFileSync(new URL(`../src/3d/okretySzkielet/gondola/${n}.js`, import.meta.url))), plik = join(out, `bryla-${args.model || 'tn'}${args.detal || ''}-${createHash('sha1').update(kod[0]).update(kod[1]).digest('hex').slice(0, 10)}.json`);
  const POLA = ['position', 'normal', 'uv', 'aCz', 'aStan', 'index'];
  if (existsSync(plik)) { const q = JSON.parse(readFileSync(plik, 'utf8')); for (const p of POLA) { const b = Buffer.from(q[p], 'base64'), a = b.buffer.slice(b.byteOffset, b.byteOffset + b.length); q[p] = p === 'index' ? new Uint32Array(a) : new Float32Array(a); } return q; }
  const w = MODEL.bryla(), q = { wierzcholkow: w.wierzcholkow };
  for (const p of POLA) { const a = p === 'index' ? Uint32Array.from(w[p]) : w[p]; q[p] = Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64'); }
  writeFileSync(plik, JSON.stringify(q));
  return w;
}
const d = bryla(), s = utworzGondole(), idz = (t) => { for (let i = 0; i < t * 60; i++) krokGondoli(s, 1 / 60); };
s.gaz = 1; idz(8);
if (args.stan === 'dopalacz') { s.dopalacz = true; idz(4); }
if (args.stan === 'postoj') { s.gaz = 0; idz(8); }
if (args.stan === 'stygnie') { s.wlaczony = false; idz(2.5); }
if (args.stan === 'rozruch') { s.wlaczony = false; idz(10); s.wlaczony = true; idz(0.8); }
const ile = Number(args.hamuj || 0);
if (ile > 0) { s.hamulec = true; for (let i = 0; i < 400 && (ile < 0.02 ? s.zamki < 0.98 : MODEL.postep(s) < ile - 1e-6); i++) krokGondoli(s, 1 / 60); if (ile >= 1) idz(4); }
const AKCJE = { odpal: [{ gaz: 0 }, 6, { gaz: 1 }], gasi: [{}, 0, { gaz: 0 }], dopalacz: [{}, 0, { dopalacz: true }], zamyka: [{}, 0, { hamulec: true }], hamuj: [{}, 0, { hamulec: true }] };
if (args.akcja) { const [o, t, r] = AKCJE[args.akcja]; Object.assign(s, o); idz(t); Object.assign(s, r); if (args.akcja === 'hamuj') for (let i = 0; i < 300 && s.wstecz < 0.01; i++) krokGondoli(s, 1 / 60); }
MODEL.ruch(U, s);
U.zdejmij.value = args.obudowa === '0' ? 1 : 0;

const n = d.wierzcholkow, P = new Float32Array(3 * n), N = new Float32Array(3 * n), R = U.ruch.array, FL = MODEL.wariant.fala, VF = new Float32Array(2 * n).fill(1), { wFali } = await import('../src/okrety-szkielet/gondola/lamele.js');
for (let i = 0; i < n; i++) {
  const c4 = i * 4, i3 = i * 3, cz = Math.round(d.aCz[c4]);
  let q = R[cz];
  VF[i * 2 + 1] = 0;
  const rz = FL && (FL.rzedy || [[FL.rzedem, FL.szer]]).find(([q]) => q === cz);
  if (FL && (cz === FL.lamela || rz)) {      // części ruszające falą (`material.js`)
    const t = d.position[i3 + 2] * Math.cos(d.aCz[c4 + 1]) - d.position[i3 + 1] * Math.sin(d.aCz[c4 + 1]), w = wFali(q.z, (rz ? (Math.floor(Math.abs(t) / rz[1]) + 0.5) * rz[1] : d.aCz[c4 + 3]) / FL.zasieg);
    VF[i * 2] = w; VF[i * 2 + 1] = 1; q = { x: q.x * w, y: q.y, z: 0, w: q.w };
  }
  const f = d.aCz[c4 + 1], px = d.aCz[c4 + 2], pr = d.aCz[c4 + 3], c = Math.cos(f), z = Math.sin(f), ca = Math.cos(q.x), sa = Math.sin(q.x), cw = Math.cos(q.z), sw = Math.sin(q.z);
  for (const [Z, S, w] of [[P, d.position, 1], [N, d.normal, 0]]) {
    const x = S[i3] + q.w * w, t = S[i3 + 2] * c - S[i3 + 1] * z, r = S[i3 + 1] * c + S[i3 + 2] * z, ex = x - px * w, er = r - pr * w;
    const x2 = px * w + ex * ca + er * sa + q.y * w, h = -ex * sa + er * ca, t2 = t * cw - h * sw, r2 = pr * w + t * sw + h * cw;
    Z[i3] = x2; Z[i3 + 1] = r2 * c - t2 * z; Z[i3 + 2] = r2 * z + t2 * c;
  }
}
// --- scena: gondole (jedna albo cztery na Aquili) i poszycie okrętu, wszystko w układzie pierwszej gondoli
const bloki = [{ s: 1, o: [0, 0, 0], q: 1 }];
let SP = P, SN = N, SI = d.index, blok = new Uint8Array(d.index.length / 3), okretKol = null, okretSt = null;
if (args.okret) {
  const { parsujGlb } = await import('../src/okrety-szkielet/obraz/glb.js'), { daneModelu } = await import('../src/okrety-szkielet/scena.js'), { RODZAJE, miejscaBoczne, miejscaGondoli, miejsceSzerokiego, bezCzesci } = await import('../src/3d/okretySzkielet/gondola/gondola3D.js'), { MODELE_SZKIELETU } = await import('../src/okrety-szkielet/modele.js');
  const klucz = PLASKI ? 'olimp-mars' : 'supercapital-tn', OS = (PLASKI && !BOK ? RODZAJE.lamele : RODZAJE.gondola).os;
  const kat = new URL(`../assets/statki-szkielet/${klucz}/`, import.meta.url), js = (n) => JSON.parse(readFileSync(new URL(n, kat), 'utf8')), g = readFileSync(new URL(`${klucz}-plyty.glb`, kat));
  const dm = daneModelu(js('szkielet-fizyka.json'), js('plyty.json'), parsujGlb(g.buffer.slice(g.byteOffset, g.byteOffset + g.length)), { uklad: MODELE_SZKIELETU[klucz].uklad, klucz, nazwa: klucz });
  const silniki = []; for (let o = 0; o < dm.M.n; o++) if (/^czesc__silnik/.test(dm.M.nazwa[o])) silniki.push(o);
  const szer = PLASKI ? miejsceSzerokiego(dm, silniki, args.model === 'lamele' ? 22 : 0, args.model === 'skrzydlo' || BOK ? SK.wys : 0) : null, duze = szer ? miejscaGondoli(dm, silniki.filter((o) => !szer.szczeliny.includes(o))).filter((q) => q.s > 1.5) : [], SIL = BOK ? miejscaBoczne(duze, szer.s).sort((a, b) => a.p[1] - b.p[1]) : szer ? [szer] : (args.gra ? (await import('../src/3d/okretySzkielet/gondola/silnikiGry.js')).maszynyModelu(dm)[0].miejsca : miejscaGondoli(dm, silniki)), { s: S0, p: P0 } = SIL[0];
  bezCzesci(dm, BOK ? duze.map((q) => q.plyta) : szer ? [...szer.szczeliny, ...duze.map((q) => q.plyta), ...(args.model === 'szeroki' ? [] : szer.ramki)] : silniki);
  const doWzorca = (v, dl, out) => { for (let q = 0; q < 3; q++) out.push((v[0] * OS[q * 3] + v[1] * OS[q * 3 + 1] + v[2] * OS[q * 3 + 2]) / dl); };      // okręt → układ silnika
  console.log('miejsca:', SIL.map((m) => `${m.s.toFixed(3)} @ ${m.p.map((v) => v.toFixed(1)).join(',')}`).join(' | '));
  bloki.length = 0; for (const m of SIL) { const o = []; doWzorca([m.p[0] - P0[0], m.p[1] - P0[1], m.p[2] - P0[2]], S0, o); bloki.push({ s: m.s / S0, o, q: BOK && m.p[1] > 0 ? -1 : 1 }); }
  const vp = [], vn = [], ix = [], bl = [], kol = [], st = [];
  for (const [i, B] of bloki.entries()) { const baza = vp.length / 3; for (let q = 0; q < P.length; q++) { const zn = q % 3 ? B.q : 1; vp.push(P[q] * B.s * zn + B.o[q % 3]); vn.push(N[q] * zn); } for (const q of d.index) ix.push(q + baza); for (let q = 0; q < d.index.length / 3; q++) bl.push(i); }
  okretSt = vp.length / 3;
  for (const C of dm.glb.partie) {
    const f = C.material?.pbrMetallicRoughness || {}, K = f.baseColorFactor || [1, 1, 1], E = C.material?.emissiveFactor, baza = vp.length / 3;
    for (let q = 0; q < C.pos.length; q += 3) { doWzorca([C.pos[q] - P0[0], C.pos[q + 1] - P0[1], C.pos[q + 2] - P0[2]], S0, vp); doWzorca([C.nor[q], C.nor[q + 1], C.nor[q + 2]], 1, vn); const c = q / 3 * 4; kol.push(K[0] * C.col[c] / 255, K[1] * C.col[c + 1] / 255, K[2] * C.col[c + 2] / 255); st.push(f.metallicFactor ?? 0, E ? 1 : 0); }
    for (let q = 0; q < C.idx.length; q += 3) { ix.push(C.idx[q] + baza, C.idx[q + 1] + baza, C.idx[q + 2] + baza); bl.push(9); }
  }
  SP = Float32Array.from(vp); SN = Float32Array.from(vn); SI = Uint32Array.from(ix); blok = Uint8Array.from(bl); okretKol = Float32Array.from(kol); okretSt = { od: okretSt, m: Float32Array.from(st) };
}
const nS = SP.length / 3, SL = GORA_Y ? [0.35, 0.76, 0.55] : [0.35, 0.55, 0.76], MOC_SL = [3.0, 2.85, 2.6];
/** Uproszczone niebo: czerń, planeta od spodu, szeroka łuna Słońca. */
function niebo(x, y, z, sz, o) {
  if (GORA_Y) { const q = y; y = z; z = q; }
  const p = Math.max(0, Math.min(1, (0.25 - z) / (0.5 + sz))), l = Math.max(0, x * 0.35 + y * 0.55 + z * 0.76), k = l ** (2 + 26 * (1 - sz)) * 0.55 * (1 - sz * 0.5), g = Math.exp(-(((z - 0.25) / (0.05 + 0.4 * sz)) ** 2)) * 0.12;
  o[0] = 0.035 + 0.2 * p + k + g; o[1] = 0.04 + 0.26 * p + k * 0.95 + g; o[2] = 0.055 + 0.36 * p + k * 0.86 + g * 1.1;
}
function rysuj(nazwa) {
  const [cx, az, el, kadr, cy = 0, cW = 0, tg = Math.tan(25 * Math.PI / 180)] = WIDOKI[nazwa], A = az * Math.PI / 180, E = el * Math.PI / 180, w = W * SS, h = H * SS;
  // góra: Z w gondoli, Y w szerokim silniku
  const os = GORA_Y ? [Math.cos(A) * Math.cos(E), Math.sin(E), Math.sin(A) * Math.cos(E)] : [Math.cos(A) * Math.cos(E), Math.sin(A) * Math.cos(E), Math.sin(E)];
  const pr = GORA_Y ? [Math.sin(A), 0, -Math.cos(A)] : [-Math.sin(A), Math.cos(A), 0], gr = [os[1] * pr[2] - os[2] * pr[1], os[2] * pr[0] - os[0] * pr[2], os[0] * pr[1] - os[1] * pr[0]], cel = GORA_Y ? [cx, cW, cy] : [cx, cy, 0];
  const D = kadr / (2 * tg), sk = h / kadr * D, Zb = new Float32Array(w * h).fill(1e9), Tr = new Int32Array(w * h).fill(-1), Bu = new Float32Array(w * h), Bv = new Float32Array(w * h), E3 = new Float32Array(3 * nS), oko = [0, 1, 2].map((q) => cel[q] + os[q] * D);
  for (let i = 0; i < nS; i++) { const x = SP[i * 3] - cel[0], y = SP[i * 3 + 1] - cel[1], z = SP[i * 3 + 2] - cel[2], g = D - (x * os[0] + y * os[1] + z * os[2]); E3[i * 3] = w / 2 + (x * pr[0] + y * pr[1] + z * pr[2]) / g * sk; E3[i * 3 + 1] = h / 2 - (x * gr[0] + y * gr[1] + z * gr[2]) / g * sk; E3[i * 3 + 2] = g; }
  const zdjeta = U.zdejmij.value > 0.5, I3 = SI;
  for (let i = 0; i < I3.length; i += 3) {
    const a = I3[i], b = I3[i + 1], c = I3[i + 2];
    if (zdjeta && blok[i / 3] < 9 && d.aStan[(a - blok[i / 3] * n) * 4] >= 32) continue;
    const ax = E3[a * 3], ay = E3[a * 3 + 1], bx = E3[b * 3], by = E3[b * 3 + 1], gx = E3[c * 3], gy = E3[c * 3 + 1], pole = (bx - ax) * (gy - ay) - (gx - ax) * (by - ay), ga = E3[a * 3 + 2], gb = E3[b * 3 + 2], gc = E3[c * 3 + 2];
    if (pole >= 0 || ga < 1 || gb < 1 || gc < 1) continue;       // tył albo za okiem
    const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, gx))), x1 = Math.min(w - 1, Math.floor(Math.max(ax, bx, gx))), y0 = Math.max(0, Math.ceil(Math.min(ay, by, gy))), y1 = Math.min(h - 1, Math.floor(Math.max(ay, by, gy)));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      let u = ((x - ax) * (gy - ay) - (gx - ax) * (y - ay)) / pole, v = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / pole;
      if (u < 0 || v < 0 || u + v > 1) continue;
      const g = 1 / ((1 - u - v) / ga + u / gb + v / gc), o = y * w + x;
      if (g < Zb[o]) { Zb[o] = g; Tr[o] = i; Bu[o] = u * g / gb; Bv[o] = v * g / gc; }
    }
  }
  const TLO = new Float32Array(W * H * 3), GL = new Float32Array(W * H), filmy = Number(args.film || 0);
  for (let nrK = 0; nrK < Math.max(1, filmy); nrK++) {
  if (nrK) { for (let i = 0; i < Number(args.co || 1); i++) krokGondoli(s, 1 / 60); MODEL.ruch(U, s); }
  const O = new Float32Array(W * H * 3), I = {}, e1 = [0, 0, 0], e2 = [0, 0, 0];
  const L = (S, k, q, a, b, c, u, v) => S[a * k + q] * (1 - u - v) + S[b * k + q] * u + S[c * k + q] * v;
  for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
    const o3 = (Y * W + X) * 3; let r0 = 0, r1 = 0, r2 = 0, zMin = 1e9;
    if (nrK) { O[o3] = TLO[o3]; O[o3 + 1] = TLO[o3 + 1]; O[o3 + 2] = TLO[o3 + 2]; zMin = GL[Y * W + X]; } else {
    const p0 = Y * SS * w + X * SS, jeden = Tr[p0] === Tr[p0 + 1] && Tr[p0] === Tr[p0 + w] && Tr[p0] === Tr[p0 + w + 1], ile1 = jeden ? 1 : SS;      // wnętrze trójkąta: jedna próbka na piksel
    for (let j = 0; j < ile1; j++) for (let i = 0; i < ile1; i++) {
      const o = p0 + j * w + i, t = Tr[o];
      if (t < 0) { r0 += 0.004; r1 += 0.005; r2 += 0.008; continue; }
      if (Zb[o] < zMin) zMin = Zb[o];
      const nb = blok[t / 3], u = Bu[o], v = Bv[o];
      if (nb === 9) {      // poszycie okrętu: barwa z pliku i proste światło
        const a = I3[t], b = I3[t + 1], c = I3[t + 2], a0 = a - okretSt.od, me = okretSt.m[a0 * 2]; let nx = L(SN, 3, 0, a, b, c, u, v), ny = L(SN, 3, 1, a, b, c, u, v), nz = L(SN, 3, 2, a, b, c, u, v); const q = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= q; ny /= q; nz /= q;
        niebo(nx, ny, nz, 0.8, e1); const l = Math.max(0, nx * SL[0] + ny * SL[1] + nz * SL[2]), wy = [r0, r1, r2];
        for (let k = 0; k < 3; k++) { const kk = okretKol[a0 * 3 + k]; wy[k] += okretSt.m[a0 * 2 + 1] ? kk * 3 : kk * (l * MOC_SL[k] / Math.PI + e1[k]) * (1 - 0.4 * me); }
        r0 = wy[0]; r1 = wy[1]; r2 = wy[2]; continue;
      }
      const B = bloki[nb], a = I3[t] - nb * n, b = I3[t + 1] - nb * n, c = I3[t + 2] - nb * n;
      const x = L(P, 3, 0, a, b, c, u, v), y = L(P, 3, 1, a, b, c, u, v), z = L(P, 3, 2, a, b, c, u, v);
      let nx = L(N, 3, 0, a, b, c, u, v), ny = L(N, 3, 1, a, b, c, u, v), nz = L(N, 3, 2, a, b, c, u, v); const nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      const rr = Math.sqrt(y * y + z * z);
      for (let q = 0; q < 3; q++) I[`pg${q}`] = L(d.position, 3, q, a, b, c, u, v);
      for (let q = 0; q < 4; q++) { I[`vGondStan${q}`] = L(d.aStan, 4, q, a, b, c, u, v); I[`aCz${q}`] = 0; }
      I.vGondF0 = L(VF, 2, 0, a, b, c, u, v); I.vGondS0 = L(VF, 2, 1, a, b, c, u, v);
      I.uv0 = L(d.uv, 2, 0, a, b, c, u, v); I.uv1 = L(d.uv, 2, 1, a, b, c, u, v); I.fw0 = Zb[o] / sk * SS;
      I.vGondP0 = x; I.vGondP1 = MODEL.wariant.plaski ? Math.abs(y) : rr; I.vGondP2 = y; I.vGondP3 = z; I.vGondN0 = nx; I.vGondN1 = MODEL.wariant.plaski ? ny * Math.sign(y) : (ny * y + nz * z) / Math.max(rr, 0.01);
      const M = cieniuj(I), sz = M.ro[0], me = M.me[0], ao = M.ao[0]; ny *= B.q; nz *= B.q; let vx = oko[0] - x * B.s - B.o[0], vy = oko[1] - y * B.s * B.q - B.o[1], vz = oko[2] - z * B.s * B.q - B.o[2]; const vl = Math.sqrt(vx * vx + vy * vy + vz * vz); vx /= vl; vy /= vl; vz /= vl;
      const nv = Math.max(0.02, nx * vx + ny * vy + nz * vz), nL = Math.max(0, nx * SL[0] + ny * SL[1] + nz * SL[2]) * Math.min(1, M.ao[0] * 1.5 + 0.02); let hx = vx + SL[0], hy = vy + SL[1], hz = vz + SL[2]; const hl = Math.sqrt(hx * hx + hy * hy + hz * hz); hx /= hl; hy /= hl; hz /= hl;
      const nh = Math.max(0, nx * hx + ny * hy + nz * hz), al = sz * sz, a2 = al * al, q = nh * nh * (a2 - 1) + 1, Dg = a2 / (Math.PI * q * q), kg = (sz + 1) ** 2 / 8, vis = 1 / (4 * (nv * (1 - kg) + kg) * (nL * (1 - kg) + kg)), sp = Math.min(6, Dg * vis) * nL;
      niebo(nx, ny, nz, 1, e1); const dn = 2 * (nx * vx + ny * vy + nz * vz); niebo(dn * nx - vx, dn * ny - vy, dn * nz - vz, sz, e2);
      const fr = (1 - nv) ** 5, wy = [r0, r1, r2];
      for (let k = 0; k < 3; k++) { const f0 = 0.04 * (1 - me) + M.kol[k] * me, F = f0 + (Math.max(1 - sz, f0) - f0) * fr; wy[k] += M.kol[k] * (1 - me) * (nL * MOC_SL[k] / Math.PI + e1[k] * ao) + F * (sp * MOC_SL[k] + e2[k] * ao * 1.2) + M.em[k]; }
      r0 = wy[0]; r1 = wy[1]; r2 = wy[2];
    }
    const k = 1 / ile1 / ile1; O[o3] = r0 * k; O[o3 + 1] = r1 * k; O[o3 + 2] = r2 * k;
    TLO[o3] = O[o3]; TLO[o3 + 1] = O[o3 + 1]; TLO[o3 + 2] = O[o3 + 2]; GL[Y * W + X] = zMin; }
    if (args.gaz === '0') continue;
    const sx = (X * SS + SS / 2 - w / 2) / sk, sy = -(Y * SS + SS / 2 - h / 2) / sk; let kx = -os[0] + pr[0] * sx + gr[0] * sy, ky = -os[1] + pr[1] * sx + gr[1] * sy, kz = -os[2] + pr[2] * sx + gr[2] * sy; const kl = Math.sqrt(kx * kx + ky * ky + kz * kz); kx /= kl; ky /= kl; kz /= kl;
    const Dl = 4000; I.sc0 = X; I.sc1 = Y; I.pv2 = -Dl;
    for (const B of bloki) for (const [q, z, nz] of [[0, s.komora, MODEL.nazwy[0]], [1, Math.max(s.ciag, s.wstecz), MODEL.nazwy[1]], [2, Math.max(s.wstecz, s.para), MODEL.nazwy[2]]]) {
      if (z < 0.003) continue;
      I[`v${nz}P0`] = (oko[0] - B.o[0]) / B.s + kx * Dl; I[`v${nz}P1`] = ((oko[1] - B.o[1]) / B.s + ky * Dl) * B.q; I[`v${nz}P2`] = ((oko[2] - B.o[2]) / B.s + kz * Dl) * B.q; I[`v${nz}O0`] = -kx * Dl; I[`v${nz}O1`] = -ky * Dl * B.q; I[`v${nz}O2`] = -kz * Dl * B.q; I.wej = 1e9;
      const g = gazy[q](I).rgb, tw = I.wej * B.s;
      if (tw / kl < zMin) for (let c = 0; c < 3; c++) O[o3 + c] = O[o3 + c] * (1 - g[3]) + g[c];
    }
  }
  { let zle = 0; for (let i = 0; i < O.length; i++) if (!Number.isFinite(O[i])) { zle++; O[i] = i % 3 === 1 ? 0 : 9; } if (zle) console.log(`Error: ${zle} nieliczb w obrazie (różowe piksele)`); }
  // poświata jak w grze: próg 0,9, siła 0,38, kilka promieni
  const J = new Float32Array(O.length);
  for (let i = 0; i < O.length; i += 3) { const l = Math.max(O[i], O[i + 1], O[i + 2]), q = l > 0.9 ? (l - 0.9) / l : 0; J[i] = O[i] * q; J[i + 1] = O[i + 1] * q; J[i + 2] = O[i + 2] * q; }
  for (const [r, si] of [[2, 0.16], [6, 0.13], [16, 0.09]]) {
    let S1 = J.slice();
    for (let q = 0; q < 2; q++) for (const [dl, il, kr, sk2] of [[W, H, 3, W * 3], [H, W, W * 3, 3]]) {
      const B = new Float32Array(S1.length);
      for (let l = 0; l < il; l++) for (let c = 0; c < 3; c++) { let su = 0; const b0 = l * sk2 + c; for (let i = -r; i <= r; i++) su += S1[b0 + Math.min(dl - 1, Math.max(0, i)) * kr]; for (let i = 0; i < dl; i++) { B[b0 + i * kr] = su / (2 * r + 1); su += S1[b0 + Math.min(dl - 1, i + r + 1) * kr] - S1[b0 + Math.max(0, i - r) * kr]; } }
      S1 = B;
    }
    for (let i = 0; i < O.length; i++) O[i] += Math.min(6, S1[i]) * si;
  }
  const Q = Buffer.alloc((W * 3 + 1) * H);
  for (let y = 0; y < H; y++) for (let i = 0; i < W * 3; i++) { const c = Math.max(0, O[y * W * 3 + i]); Q[y * (W * 3 + 1) + 1 + i] = Math.round(255 * Math.min(1, c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14)) ** (1 / 2.2)); }
  const crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; } return ~c >>> 0; };
  const kaw = (t, b) => { const l = Buffer.alloc(4), q = Buffer.concat([Buffer.from(t), b]), e = Buffer.alloc(4); l.writeUInt32BE(b.length); e.writeUInt32BE(crc(q)); return Buffer.concat([l, q, e]); };
  const nag = Buffer.alloc(13); nag.writeUInt32BE(W, 0); nag.writeUInt32BE(H, 4); nag[8] = 8; nag[9] = 2;
  const plik = join(out, `${args.model ? args.model + '-' : ''}${args.nazwa ? args.nazwa + '-' : ''}${args.okret ? (PLASKI ? 'olimp-' : 'aquila-') : ''}${nazwa}-${args.stan || 'ciag'}${ile ? `-h${Math.round(ile * 100)}` : ''}${zdjeta ? '-bez' : ''}${args.akcja ? '-' + args.akcja : ''}${filmy ? '-' + String(nrK).padStart(3, '0') : ''}.png`);
  writeFileSync(plik, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), kaw('IHDR', nag), kaw('IDAT', deflateSync(Q, { level: 4 })), kaw('IEND', Buffer.alloc(0))]));
  if (!filmy || nrK === filmy - 1) console.log(plik, `${Math.round(performance.now() - t0)} ms`);
  }
}
for (const w of String(args.widok || 'rufa').split(',')) rysuj(w);
