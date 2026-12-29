// Profil `tn`: budowle umowy `tn-1` city buildera (`dema/budynki-miasta/tn2/`). Źródła jednego modelu: `lod1`, `lod0` i gęsty `tuz` z paczki `.tnm`,
// każde takie, jakie strona ma na karcie (`geometria` / `rozpakujTnm`), bez pary i bez szyb z wnętrzem: te rysuje osobny przezroczysty materiał.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KATALOG_TN2, SPISY_TN2, geometria } from '../../dema/budowa-miasta/budowleTn.js';
import { rozpakujTnm } from '../../dema/budowa-miasta/paczkaTn.js';
import { MA_PASAZ } from '../../dema/budowa-miasta/szkloMiasta.js';
import { POZIOM_BLISKA, POZIOM_TUZ } from '../../dema/budowa-miasta/bliska3D.js';
import { wygnijPunkt } from '../../src/game/cityPlan/giecieBudynkow.js';
import { MNOZNIK_RUCHU } from '../../dema/budowa-miasta/ruchTn.js';

export const KATALOG = KATALOG_TN2.slice(1);
/** Najmocniejsze gięcie domów po łuku ulicy [1/m] (1% domów ma ponad 0,0266), a tył nie rozciąga się wtedy bardziej niż 2,3 × (`zabudowaLukow.js`). Budowle, handel osobny i wypełnienia stoją prosto. */
const GIECIE = 0.026, ROZCIAG = 1.3, PROSTE = /^tn-(bo|hp|f|fz)-/;
/** Te same wierzchołki wygięte najmocniej, jak bywają w mieście. */
function wygiete(pol) {
  let lo = Infinity, hi = -Infinity; for (let i = 1; i < pol.length; i += 3) { lo = Math.min(lo, pol[i]); hi = Math.max(hi, pol[i]); }
  const krzywizna = Math.min(GIECIE, ROZCIAG / Math.max(1, hi - lo)), miara = Float32Array.from(pol), q = [0, 0]; for (let i = 0; i < pol.length; i += 3) { wygnijPunkt(pol[i], pol[i + 1], -krzywizna, lo, q); miara[i] = q[0]; miara[i + 1] = q[1]; }
  return { miara, krzywizna };
}
/** Tafle z rysunkiem w UV modułu (okna, drzwi, ekrany, szyldy, witryny, szkło hali): uproszczenie zostawia je w spokoju. */
const TAFLE = new Set([4, 5, 13, 16, 17, 22, 23, 28, 31]);
/** Drobne, a widoczne z daleka: złote listwy między piętrami, lampki na ścianach, neony i lampy ostrzegawcze. Upraszczają się z błędem mniejszym `DRABINA.delikatne` razy. */
const DELIKATNE = new Set([3, 11, 18, 19, 20, 21, 26]);

/**
 * Czym jest powierzchnia z bardzo daleka: [r, g, b, zacienienie, okno]. Okno ma barwę zero i 1 na końcu, więc średnia daje osobno barwę samej ściany (rgb / (1 − okno))
 * i udział okien. Barwę szyby i rzędy okien rysuje shader (`materialTn`, „BRYŁA DALEKA”).
 */
const OKNA = new Set([4, 5, 14, 22, 23, 28]), SZYBA = new Set([31, 14]);
/** Średnia barwa tafli z daleka, liniowo: to, co na niej rysuje `materialTn` (szkło, zasłony, rolety, rama; w biurze i na piętrach sklepów widać brązowe wnętrze). */
const TAFLA = { 4: [0.092, 0.150, 0.155], 5: [0.11, 0.15, 0.16], 14: [0.12, 0.33, 0.36], 22: [0.105, 0.078, 0.056], 23: [0.100, 0.074, 0.054], 28: [0.20, 0.33, 0.36], 31: [0.092, 0.150, 0.155] };
/** Rzeczy, które świecą albo pokazują obraz: w wierzchołku mają biel, a barwę daje im shader (`HANDEL_TN.barwy`, cykl ekranów). */
const REKLAMY = { 16: [0.74, 0.30, 0.42], 18: [0.12, 0.60, 0.85], 19: [0.85, 0.12, 0.50], 20: [0.85, 0.28, 0.16], 21: [0.85, 0.46, 0.12] };
/** r, g, b, zacienienie, udział okien, udział reklam i neonów, udział szyb z wnętrzem (te rysuje osobny materiał, więc liczy je przetwarzarka promieniami). */
export const SREDNICH = 7;
/** Okna biur, witryny i szyby biurowców: nocą świeci w nich prawie całe piętro, a w mieszkaniach co drugie okno. */
const BIURO = new Set([22, 23, 31]);
const srednieTn = (n, rola, barwa) => { const s = new Float32Array(n * SREDNICH); for (let i = 0; i < n; i++) { const b = barwa(i), r = Math.floor(rola(i) + 0.01) % 32, q = REKLAMY[r]; s.set(OKNA.has(r) ? [0, 0, 0, b[3], 1, 0] : q ? [...q, 1, 0, 1] : [2 * b[0], 2 * b[1], 2 * b[2], b[3], 0, 0], i * SREDNICH); } return s; };

/** Rzędy okien domu: { pietro — odstęp rzędów [m], z0 — dół pierwszego rzędu, okno — jaką część piętra zajmuje tafla, szyba — jej średnia barwa }. Z pionowych tafli modelu. */
function pietra(pol, indeks, rola, jakie = OKNA, szyby = null) {
  const L = [], tafla = [0, 0, 0]; let pole = 0, wszystkie = 0, biur = 0;
  for (let t = 0; t < indeks.length; t += 3) {
    const r = Math.floor(rola(indeks[t]) + 0.01) % 32; if (!jakie.has(r)) continue; const v = [0, 1, 2].map((k) => 3 * indeks[t + k]), z = v.map((q) => pol[q + 2]), lo = Math.min(...z), hi = Math.max(...z);
    const e = [0, 1].map((j) => [0, 1, 2].map((k) => pol[v[j + 1] + k] - pol[v[0] + k])), p = Math.sqrt((e[0][1] * e[1][2] - e[0][2] * e[1][1]) ** 2 + (e[0][2] * e[1][0] - e[0][0] * e[1][2]) ** 2 + (e[0][0] * e[1][1] - e[0][1] * e[1][0]) ** 2); wszystkie += p; if (BIURO.has(r)) biur += p; for (let k = 0; k < 3; k++) tafla[k] += p * TAFLA[r][k]; if (hi - lo < 0.8 || hi - lo > 4.5) continue;
    const x = v.map((q) => pol[q]), y = v.map((q) => pol[q + 1]), szer = Math.sqrt((Math.max(...x) - Math.min(...x)) ** 2 + (Math.max(...y) - Math.min(...y)) ** 2), w = szer * (hi - lo); L.push([(lo + hi) / 2, hi - lo, w]); pole += w;
  }
  const biuro = wszystkie ? +(biur / wszystkie).toFixed(2) : 0, szyba = wszystkie ? tafla.map((x) => +(x / wszystkie).toFixed(4)) : TAFLA[4];
  if (L.length < 8 && szyby?.length) return pietra(pol, szyby, rola, SZYBA);      // biurowiec: okna to same szyby z wnętrzem
  if (L.length < 8) return { pietro: 3.4, z0: 0.9, okno: 0.55, szyba, biuro };
  // Okres, w którym środki okien trafiają na siebie najlepiej (długość sumy wskazówek zegara o obiegu `P`).
  let naj = 0, pietro = 3.4, faza = 0; for (let P = 2.7; P <= 5.2; P += 0.025) { let c = 0, s = 0; for (const [z, , w] of L) { c += w * Math.cos(2 * Math.PI * z / P); s += w * Math.sin(2 * Math.PI * z / P); } const r = Math.sqrt(c * c + s * s) / pole; if (r > naj) { naj = r; pietro = P; faza = Math.atan2(s, c) / (2 * Math.PI) * P; } }
  L.sort((p, q) => p[1] - q[1]); let suma = 0, wys = L[0][1]; for (const [, h, w] of L) { suma += w; wys = h; if (suma > pole / 2) break; }
  return { pietro: +pietro.toFixed(3), z0: +((faza - wys / 2) % pietro).toFixed(3), okno: +Math.min(0.92, wys / pietro).toFixed(2), szyba, biuro, zgodnosc: +naj.toFixed(2) };
}

export function modele(repo) {
  const kat = join(repo, KATALOG), nazwy = new Set(); for (const s of SPISY_TN2) if (existsSync(join(kat, s))) for (const n of JSON.parse(readFileSync(join(kat, s))).modele) nazwy.add(n);
  const jest = new Set(readdirSync(kat));
  return [...nazwy].filter((n) => jest.has(`${n}.glb`) && jest.has(`${n}.json`)).map((n) => { const r = JSON.parse(readFileSync(join(kat, `${n}.json`))), b = r.blisko?.plik; return { nazwa: n, kat, pliki: [join(kat, `${n}.glb`), ...(b && jest.has(b) ? [join(kat, b)] : [])], raport: r }; });
}

const zrodlo = (nazwa, pol, nor, indeks, rola, od, do_, barwa = null, gnieSie = false, szyby = null) => { const n = pol.length / 3, stale = new Uint8Array(n), ruchome = new Uint8Array(n), delikatne = new Uint8Array(n); for (let i = 0; i < n; i++) { const r = rola(i); if (TAFLE.has(Math.floor(r + 0.01) % 32)) stale[i] = 1; if (r >= MNOZNIK_RUCHU) ruchome[i] = 1; if (DELIKATNE.has(Math.floor(r + 0.01) % 32)) delikatne[i] = 1; }
  return { ...(gnieSie ? wygiete(pol) : null), nazwa, pol, nor, indeks: Uint32Array.from(indeks), stale, ruchome, delikatne, od, do_, srednia: barwa && srednieTn(n, rola, barwa), srednich: SREDNICH, osobno: barwa && szyby, opisDalekiej: barwa && pietra(pol, indeks, rola, OKNA, szyby) }; };

export async function wczytaj({ nazwa, pliki, raport }) {
  const b = readFileSync(pliki[0]), gltf = await new Promise((ok, zle) => new GLTFLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '', ok, zle)); gltf.scene.updateMatrixWorld(true);
  const wezly = {}; gltf.scene.traverse((o) => { if (o.isMesh) wezly[o.name] = o; });
  // Progi strony w pikselach na metr. Błąd jednego piksela przy progu to początek i koniec odcinka źródła.
  const gnieSie = !PROSTE.test(nazwa), eBliska = 1 / POZIOM_BLISKA.prog, eTuz = pliki[1] ? 1 / (raport.blisko.prog || POZIOM_TUZ.prog) : 0, zrodla = [];
  for (const [n, od, do_] of [['lod1', eBliska, Infinity], ['lod0', eTuz, eBliska]]) {
    const { geo } = geometria(wezly[n], raport.ruch?.length ? 0 : null, raport, MA_PASAZ.test(nazwa)), r = geo.getAttribute('_rola'), k = geo.getAttribute('color'), ile = geo.userData.szyby?.od ?? geo.index.count;
    zrodla.push(zrodlo(n, geo.getAttribute('position').array, geo.getAttribute('normal').array, geo.index.array.subarray(0, ile), (i) => r.getX(i), od, do_, n === 'lod1' ? (i) => [k.getX(i), k.getY(i), k.getZ(i), k.getW(i)] : null, gnieSie, geo.index.array.subarray(ile)));
  }
  if (pliki[1]) { const p = readFileSync(pliki[1]), t = await rozpakujTnm(p.buffer.slice(p.byteOffset, p.byteOffset + p.byteLength), { mnoznik: MNOZNIK_RUCHU }); zrodla.push(zrodlo('tuz', t.pos, t.nor, t.idx.subarray(0, t.opis.szyby?.od ?? t.idx.length), (i) => t.fl[7 * i + 2], 0, eTuz, null, gnieSie)); }
  return zrodla;
}
