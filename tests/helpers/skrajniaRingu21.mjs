// Prawdziwe trójkąty ringu Terra Novy w osiach toru: łuk [m od R01, z lotem], bok [m od osi kanału, kosmos +], z. Do testów, które pytają, czy droga
// platformy i okrętu jest wolna. Modele z plików gry, z bliska (poziom 0), ustawione tak jak w `przesla21.js`; lewy pokład z `lewa21.js`.
import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { describePlanet } from '../../src/3d/planetGen/planetGenSpec.js';
import { PROMIEN_WYPIEKU } from '../../src/3d/ringStocznia/lukTN.js';
import { bryly21 } from '../../src/game/dworzec21/bryly21.js';
import { dworce21 } from '../../src/game/dworzec21/miejsca21.js';
import { poleBramy21 } from '../../src/game/ringStocznia/bramy21.js';
import { CO_LEWA, MODULY_LEWA } from '../../src/game/ringStocznia/lewa21.js';
import { otworyDna21 } from '../../src/game/ringStocznia/krawedziePrzerwy21.js';
import { planBryly, ukladStoczni } from '../../src/game/ringStocznia/ukladStoczni.js';
import { PRZESLO_BRAMY, PRZESLO_WYRZUTNI, Z_TORU } from '../../src/game/tor21/trasa21.js';
import { ustawPrzerwe21 } from '../../src/game/tor21/przerwa21.js';
import { utworzTraseSieci21 } from '../../src/game/tor21/siec21.js';
import { zbudujDuzyUklad } from '../../src/gra/duzyUklad.js';
import { zbudujUklad } from '../../src/gra/mapaUkladu.js';
import { dodajPlanete } from '../../src/gra/planeta21/modul.js';
import { wejscieStoczni } from '../../src/gra/stocznia/stanStoczni.js';

const SWIATY = { Ziemia: () => zbudujDuzyUklad(), 'Planeta 21': () => { const m = zbudujUklad(undefined, { orbity: 10 }); dodajPlanete(m, describePlanet({ type: 'terran', seed: 21 }).rKm * 1000, 'ring'); return m; } };
/** Ring z torem i siecią kolei: { nazwa, o, uklad, T, L }. `tunelA` — ring z tunelem pod miastem A, czyli także z otworami rampy portu w dnie kanału. */
export function ringZKoleja(nazwa, { tunelA = true } = {}) {
  const we = wejscieStoczni(SWIATY[nazwa](), [], 'C'), o = we.orbita; ustawPrzerwe21(o); if (tunelA) o.tunelA = true;
  const uklad = ukladStoczni(we), T = utworzTraseSieci21(o); return { nazwa, o, uklad, T, L: T.siec.lewa };
}

globalThis.self ??= globalThis;
const plik = (n) => { const b = readFileSync(new URL('../../assets/' + n, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); }, sceny = new Map(), modele = new Map();
const scena = (n) => { if (!sceny.has(n)) sceny.set(n, (async () => { await MeshoptDecoder.ready; const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(plik(n), ''); scene.updateMatrixWorld(true); return scene; })()); return sceny.get(n); };
/** Siatka `siatka` z pliku → narożniki trójkątów ×9 w metrach. `skala` 1000 mają modele stoczni i portów: ich siatki są w kilometrach i bez macierzy węzła. */
async function model(n, siatka, skala = 1) {
  const klucz = n + '|' + siatka; if (modele.has(klucz)) return modele.get(klucz);
  const m = (await scena(n)).getObjectByName(siatka); if (!m) throw new Error(`${n}: nie ma siatki ${siatka}`);
  const g = skala === 1 ? m.geometry.clone().applyMatrix4(m.matrixWorld) : m.geometry, p = g.attributes.position, ix = g.index, t = new Float32Array(3 * ix.count);
  for (let i = 0; i < ix.count; i++) { const v = ix.getX(i); t[3 * i] = p.getX(v) * skala; t[3 * i + 1] = p.getY(v) * skala; t[3 * i + 2] = p.getZ(v) * skala; }
  modele.set(klucz, t); return t;
}
const ring21 = (n) => model('terra-nova/orbita-21.glb', n, 1000), ZESTAW = JSON.parse(readFileSync(new URL('../../assets/terra-nova/lewa21/lewa21.json', import.meta.url))), TOR = JSON.parse(readFileSync(new URL('../../assets/terra-nova/tor21/tor21.json', import.meta.url)));

const SCIANY = [[0, 1, 2], [0, 2, 3], [4, 6, 5], [4, 7, 6], [0, 4, 5], [0, 5, 1], [1, 5, 6], [1, 6, 2], [2, 6, 7], [2, 7, 3], [3, 7, 4], [3, 4, 0]].flat();
const zNaroznikow = (v) => Float64Array.from(SCIANY.flatMap((i) => v[i]));
/** Prostopadłościan jako trójkąty: `s0…s1` wzdłuż, `b0…b1` w bok, `z0…z1`. */
export const pudlo = (nazwa, s0, s1, b0, b1, z0, z1) => ({ nazwa, t: zNaroznikow([[s0, b0, z0], [s1, b0, z0], [s1, b1, z0], [s0, b1, z0], [s0, b0, z1], [s1, b0, z1], [s1, b1, z1], [s0, b1, z1]]) });

/**
 * Wszystko, co stoi od przęsła `a` do `b` (bez niego): [{ nazwa, t }]. Bez kadłuba (jego przekrój to `korpusOrbity21`), bez szyn, wind i wykopów kolei. `lewa: false` pomija pokład
 * od strony kosmosu, `tor` — także części toru: tunel i komory pod miastem A, zejście i czoło Bramy, tak jak stoją z działającym tunelem (`lewa` w `tor21.json`). Bez rzeczy, które gnie dopiero
 * shader na osi szyny (szyny zejścia, rury, wykopy): te mają własną ramę, więc bada je `czescToru`.
 */
export async function otoczenie({ o, uklad, L }, a, b, { lewa = true, tor = false } = {}) {
  const K = o.krok, w = [], w0 = a * K, w1 = b * K, otwory = otworyDna21(o), przeslo = {};
  /** Model w swoim miejscu. `wypiek` — wypieczony na łuku o tym promieniu, inaczej prosty; `lustro` — odbity wzdłuż ringu. */
  const daj = (nazwa, m, s, { bok = 0, z = 0, tylem = false, wypiek = 0, lustro = false, dol = false } = {}) => {
    const t = new Float64Array(m.length), c = tylem ? -1 : 1; let n = 0;
    for (let i = 0; i < m.length; i += 9) {
      if (dol && Math.min(m[i + 2], m[i + 5], m[i + 8]) <= -2600) continue;      // żebro nad otworem w dnie nie ma płyty dna (`-Rampa` w `przesla21.js`)
      for (let j = i; j < i + 9; j += 3, n += 3) { const x = m[j] * c, y = m[j + 1] * c; if (wypiek) { const Y = y + wypiek + 2060; t[n] = s + Math.atan2(x, Y) * wypiek; t[n + 1] = Math.sqrt(x * x + Y * Y) - wypiek; } else { t[n] = s + (lustro ? -x : x); t[n + 1] = bok + y; } t[n + 2] = z + m[j + 2]; }
    }
    w.push({ nazwa, t: n === t.length ? t : t.subarray(0, n) });
  };
  for (let i = Math.max(a, -200); i < Math.min(b, PRZESLO_BRAMY); i++) {
    const s = (i + .5) * K, wlot = poleBramy21(o, i), hala = Math.abs(s - o.hala) < 9100;
    for (const st of [-1, 1]) {
      const t = s + st * .25 * K; if (t > -9460 && t < 17974) continue;
      const prog = hala || Math.abs(t - o.hala) < 8500, nad = otwory.some((q) => t > q.od - K / 4 && t < q.do + K / 4), zebro = await ring21(prog ? 'PasDna' : 'Pylon'), miasto = Math.abs(t - o.przeladunek) > 946, wneka = await ring21('Wneka-' + (Math.abs(i) * 2 + (st > 0 ? 1 : 0)) % 3);
      daj(prog ? 'pas dna' : 'żebro', wlot ? await ring21('Pylon-M') : zebro, t, { tylem: true, dol: nad }); daj('żebro', miasto ? zebro : await ring21('PasDna'), t, { dol: nad });
      if (!prog) { daj('wnęka', wneka, t, { tylem: true }); if (miasto) { daj('wnęka', wneka, t); if (!wlot) daj('taras', await ring21('Taras-' + Math.abs(i) % 4), t); } }
    }
    if (wlot > 0) { daj('brama', await ring21('Portal'), s); daj('brama', await ring21('Odprawa'), s); daj('brama', await ring21('Przelot'), s); }      // trzy części, jeden środek
    if (!lewa) continue;
    if (L.przeslo(i, przeslo).co === CO_LEWA.dok) daj('dok', await ring21('Pochylnia'), s);
    const modele = []; L.moduly(i, (id, s0, odm, zwrot, bok) => { if (MODULY_LEWA[id].zestaw === 'poklad') modele.push([id, s0, odm, zwrot, bok]); });
    for (const [id, s0, odm, zwrot, bok] of modele) { const q = ZESTAW.moduly[id]?.odmiany?.[odm] ?? ZESTAW.moduly[id]; if (!q) throw new Error(`lewa21: w zestawie nie ma ${id}`); const p = q.poziomy[0]; daj(id, await model('terra-nova/lewa21/' + (p.plik ?? q.plik), p.siatka ?? 'poziom0'), s0, { bok, lustro: zwrot < 0 }); }
  }
  for (const id of ['H02', 'R01', 'M03', 'P04']) if (o.porty[id] > w0 - 9500 && o.porty[id] < w1 + 9500) daj(id, await model('porty-c.glb', id, 1000), o.porty[id], { bok: 2060 });
  if (w0 < 18000 && w1 > -9500) for (const id of ['R01-Arc', 'R01-Tunel']) daj(id, await model('porty-c.glb', id, 1000), 0, { wypiek: PROMIEN_WYPIEKU });
  if (Math.abs(o.hala - (w0 + w1) / 2) < (w1 - w0) / 2 + 9500) for (const q of uklad.bryly) if (q.rola !== 'pole') {
    const R = uklad.srodekRingu, r = planBryly(q).map((p) => { const x = p.x - R.x, y = p.y - R.y, s = (o.kat - Math.atan2(y, x)) * o.r; return [s - o.obwod * Math.round(s / o.obwod), Math.sqrt(x * x + y * y) - o.r]; });
    w.push({ nazwa: 'hala C', t: zNaroznikow([-q.sz, q.sz].flatMap((h) => r.map(([s, y]) => [s, y, q.z + h]))) });
  }
  for (const d of dworce21(o)) if (d.rodzaj === 'sciana' && d.do > w0 && d.od < w1) for (const m of bryly21(d)) if (!/meble/.test(m.czesc)) daj('dworzec', await model(`terra-nova/dworzec21/${m.czesc}.glb`, 'poziom0'), m.s, { tylem: m.brzeg < 0 });
  if (tor) {
    const A = TOR.lewa, zamien = (id) => A.zamiany[id] ?? id, czesc = async (id, s, z, dod) => { if (!/^szyny-zejscie/.test(id)) daj('tor:' + id, await czescToru(id), s, { z, ...dod }); };
    for (let n = a; n < b; n++) {
      for (const id of A.przesla[n] ?? []) await czesc(id, (n + .5) * K, Z_TORU);
      if (n >= PRZESLO_WYRZUTNI) for (const id of A.zejscie[n] ?? TOR.przesla[n] ?? []) await czesc(zamien(id), (n + .5) * K, Z_TORU + ((A.wysokosciZejscia[n] ?? TOR.wysokosci[n])?.[id] ?? 0));
      const komory = []; L.podPokladem(n, (id, s, odm, zwrot) => { if (id.startsWith('komora')) komory.push([A.odmiany[id]?.[odm] ?? id, s, zwrot]); }); for (const [id, s, zwrot] of komory) await czesc(id, s, 0, { lustro: zwrot < 0 });
    }
    for (const [id, n, x] of A.dodatki) if (n >= a && n < b) await czesc(id, (n + .5) * K + x, Z_TORU);
    if (b > PRZESLO_BRAMY && a <= PRZESLO_BRAMY) for (const id of TOR.czola.brama.czesci) await czesc(zamien(id), PRZESLO_BRAMY * K, Z_TORU);
  }
  return w;
}
/** Trójkąty części toru w jej własnych osiach [m]. */
export const czescToru = (id) => { const q = TOR.lewa.czesci[id] ?? TOR.czesci[id]; if (!q) throw new Error(`tor21: w zestawie nie ma ${id}`); return model('terra-nova/tor21/' + q.poziomy[0].plik, 'poziom0'); };

function tnij(w, k, g, zn) { const r = []; for (let i = 0; i < w.length; i++) { const a = w[i], b = w[(i + 1) % w.length], da = zn * (g - a[k]), db = zn * (g - b[k]); if (da >= 0) r.push(a); if (da * db < 0) { const t = da / (da - db); r.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]); } } return r; }
/**
 * Co wchodzi w skrajnię jadącą po osi `os(s)` → [bok, z] na drodze od…dok: { b0, b1, d, g } względem osi. Trójkąty przycięte dokładnie do skrajni, bez siatki pomocniczej.
 * → Map(nazwa → pierwszy kawałek [s, bok, z]).
 */
export function wSkrajni(L, od, dok, os, { b0, b1, d, g }, krok = 60) {
  const wy = new Map();
  for (const { nazwa, t } of L) for (let i = 0; i < t.length; i += 9) {
    const s0 = Math.min(t[i], t[i + 3], t[i + 6]), s1 = Math.max(t[i], t[i + 3], t[i + 6]); if (s1 < od || s0 > dok || wy.has(nazwa)) continue;
    const y0 = Math.min(t[i + 1], t[i + 4], t[i + 7]), y1 = Math.max(t[i + 1], t[i + 4], t[i + 7]), z0 = Math.min(t[i + 2], t[i + 5], t[i + 8]), z1 = Math.max(t[i + 2], t[i + 5], t[i + 8]);
    for (let a = Math.max(od, s0); a < Math.min(dok, s1) + 1e-6; a += krok) {
      const b = Math.min(a + krok, dok, Math.max(s1, a + 1e-3)), [Y, Z] = os((a + b) / 2); if (y1 < Y + b0 || y0 > Y + b1 || z1 < Z + d || z0 > Z + g) continue;
      let w = [[t[i], t[i + 1], t[i + 2]], [t[i + 3], t[i + 4], t[i + 5]], [t[i + 6], t[i + 7], t[i + 8]]];
      for (const [k, v, zn] of [[0, a, -1], [0, b, 1], [1, Y + b0, -1], [1, Y + b1, 1], [2, Z + d, -1], [2, Z + g, 1]]) { if (w.length < 3) break; w = tnij(w, k, v, zn); }
      if (w.length > 2) { wy.set(nazwa, w[0].map(Math.round)); break; }
    }
  }
  return wy;
}

/** Trójkąt a pudełko o połowach hx, hy, hz, w układzie pudełka: osie rozdzielające. */
function styk(t, hx, hy, hz) {
  for (const [k, h] of [[0, hx], [1, hy], [2, hz]]) if (Math.min(t[k], t[k + 3], t[k + 6]) > h || Math.max(t[k], t[k + 3], t[k + 6]) < -h) return false;
  const e = [[t[3] - t[0], t[4] - t[1], t[5] - t[2]], [t[6] - t[3], t[7] - t[4], t[8] - t[5]], [t[0] - t[6], t[1] - t[7], t[2] - t[8]]];
  const nx = e[0][1] * e[1][2] - e[0][2] * e[1][1], ny = e[0][2] * e[1][0] - e[0][0] * e[1][2], nz = e[0][0] * e[1][1] - e[0][1] * e[1][0]; if (Math.abs(nx * t[0] + ny * t[1] + nz * t[2]) > hx * Math.abs(nx) + hy * Math.abs(ny) + hz * Math.abs(nz)) return false;
  for (const [a, b, c] of e) for (const [x, y, z] of [[0, -c, b], [c, 0, -a], [-b, a, 0]]) { const p = x * t[0] + y * t[1] + z * t[2], q = x * t[3] + y * t[4] + z * t[5], r = x * t[6] + y * t[7] + z * t[8], R = hx * Math.abs(x) + hy * Math.abs(y) + hz * Math.abs(z); if (Math.min(p, q, r) > R || Math.max(p, q, r) < -R) return false; }
  return true;
}
/**
 * Szybkie pytanie, czego dotyka kadłub. Trójkąty z boku b0…b1 powyżej `z0` leżą w kwadratach `KW` metrów. dotyka(H, p, zapas) → nazwa albo ''; `H` — kadłub z `kadlubDokowania`, `p` { s, y, z, psi }
 * z drogą na ringu.
 */
const KW = 120;
export function siatkaPrzeszkod(L, { od, dok, b0 = -1500, b1 = 5400, z0 = -2600 }) {
  const nx = Math.ceil((dok - od) / KW), ny = Math.ceil((b1 - b0) / KW), pola = Array.from({ length: nx * ny }, () => []), u = new Float64Array(9), byl = []; let nr = 0; const t = [], nazwy = [];
  for (const q of L) for (let i = 0; i < q.t.length; i += 9) {
    const a = q.t, x0 = Math.min(a[i], a[i + 3], a[i + 6]), x1 = Math.max(a[i], a[i + 3], a[i + 6]), y0 = Math.min(a[i + 1], a[i + 4], a[i + 7]), y1 = Math.max(a[i + 1], a[i + 4], a[i + 7]); if (x1 < od || x0 > dok || y1 < b0 || y0 > b1 || Math.max(a[i + 2], a[i + 5], a[i + 8]) < z0) continue;
    for (let j = 0; j < 9; j++) t.push(a[i + j]); nazwy.push(q.nazwa); byl.push(-1); const n = nazwy.length - 1;
    for (let x = Math.max(0, Math.floor((x0 - od) / KW)); x <= Math.min(nx - 1, Math.floor((x1 - od) / KW)); x++) for (let y = Math.max(0, Math.floor((y0 - b0) / KW)); y <= Math.min(ny - 1, Math.floor((y1 - b0) / KW)); y++) pola[x * ny + y].push(n);
  }
  return { ile: nazwy.length, dotyka(H, p, zapas) {
    const c = Math.cos(p.psi), d = Math.sin(p.psi), mx = (H.x0 + H.x1) / 2, hx = (H.x1 - H.x0) / 2 + zapas, hy = H.pol + zapas, cz = p.z + (H.z0 + H.z1) / 2, hz = (H.z1 - H.z0) / 2 + zapas, cx = p.s + mx * c, cy = p.y + mx * d, rx = hx * Math.abs(c) + hy * Math.abs(d), ry = hx * Math.abs(d) + hy * Math.abs(c); nr++;
    for (let x = Math.max(0, Math.floor((cx - rx - od) / KW)); x <= Math.min(nx - 1, Math.floor((cx + rx - od) / KW)); x++) for (let y = Math.max(0, Math.floor((cy - ry - b0) / KW)); y <= Math.min(ny - 1, Math.floor((cy + ry - b0) / KW)); y++) for (const n of pola[x * ny + y]) {
      if (byl[n] === nr) continue; byl[n] = nr; const i = 9 * n; if (Math.min(t[i + 2], t[i + 5], t[i + 8]) > cz + hz || Math.max(t[i + 2], t[i + 5], t[i + 8]) < cz - hz) continue;
      for (let j = 0; j < 9; j += 3) { const X = t[i + j] - cx, Y = t[i + j + 1] - cy; u[j] = X * c + Y * d; u[j + 1] = Y * c - X * d; u[j + 2] = t[i + j + 2] - cz; }
      // zapas jest odległością także na rogach: kadłub dłuższy, szerszy i ścięty na skos zamiast pudła powiększonego w obie strony naraz
      if (styk(u, hx, hy, hz) && (styk(u, hx, hy - zapas, hz) || styk(u, hx - zapas, hy, hz) || styk(u, hx - .293 * zapas, hy - .293 * zapas, hz))) return nazwy[n];
    }
    return '';
  } };
}
