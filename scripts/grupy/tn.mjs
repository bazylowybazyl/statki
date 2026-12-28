// Profil `tn`: budowle umowy `tn-1` city buildera (`dema/budynki-miasta/tn2/`). Źródła jednego modelu: `lod1`, `lod0` i gęsty `tuz` z paczki `.tnm`,
// każde takie, jakie strona ma na karcie (`geometria` / `rozpakujTnm`), bez pary i bez szyb z wnętrzem: te rysuje osobny przezroczysty materiał.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KATALOG_TN2, SPISY_TN2, geometria } from '../../dema/budowa-miasta/budowleTn.js';
import { rozpakujTnm } from '../../dema/budowa-miasta/paczkaTn.js';
import { MA_PASAZ } from '../../dema/budowa-miasta/szkloMiasta.js';
import { POZIOM_BLISKA, POZIOM_TUZ } from '../../dema/budowa-miasta/bliska3D.js';
import { MNOZNIK_RUCHU } from '../../dema/budowa-miasta/ruchTn.js';

export const KATALOG = KATALOG_TN2.slice(1);
/** Tafle z rysunkiem w UV modułu (okna, drzwi, ekrany, szyldy, witryny, szkło hali): uproszczenie zostawia je w spokoju. */
const TAFLE = new Set([4, 5, 13, 16, 17, 22, 23, 28, 31]);

/**
 * Czym jest powierzchnia z bardzo daleka: [r, g, b, zacienienie, udział okien]. Tafla to średnia z tego, co rysuje na niej materiał (`materialTn: albOkna` po zasłonach,
 * roletach i ramie), reszta to barwa wierzchołka. Zmiana wyglądu szyb w materiale = nowe liczby tutaj i zrzut obu poziomów obok siebie.
 */
const SZKLO = [0.092, 0.150, 0.155], OKNA = { 4: 1, 5: 0.6, 23: 1, 22: 0.7, 28: 0.7, 14: 0.5, 12: 0.4, 31: 0.6, 13: 0.4 };
export const SREDNICH = 5;
const srednieTn = (n, rola, barwa) => { const s = new Float32Array(n * SREDNICH); for (let i = 0; i < n; i++) { const r = Math.floor(rola(i) + 0.01) % 32, f = OKNA[r], b = barwa(i); s.set(f ? [...SZKLO, b[3], f] : [2 * b[0], 2 * b[1], 2 * b[2], b[3], 0], i * SREDNICH); } return s; };

export function modele(repo) {
  const kat = join(repo, KATALOG), nazwy = new Set(); for (const s of SPISY_TN2) if (existsSync(join(kat, s))) for (const n of JSON.parse(readFileSync(join(kat, s))).modele) nazwy.add(n);
  const jest = new Set(readdirSync(kat));
  return [...nazwy].filter((n) => jest.has(`${n}.glb`) && jest.has(`${n}.json`)).map((n) => { const r = JSON.parse(readFileSync(join(kat, `${n}.json`))), b = r.blisko?.plik; return { nazwa: n, kat, pliki: [join(kat, `${n}.glb`), ...(b && jest.has(b) ? [join(kat, b)] : [])], raport: r }; });
}

const zrodlo = (nazwa, pol, nor, indeks, rola, od, do_, barwa = null) => { const n = pol.length / 3, stale = new Uint8Array(n), ruchome = new Uint8Array(n); for (let i = 0; i < n; i++) { const r = rola(i); if (TAFLE.has(Math.floor(r + 0.01) % 32)) stale[i] = 1; if (r >= MNOZNIK_RUCHU) ruchome[i] = 1; } return { nazwa, pol, nor, indeks: Uint32Array.from(indeks), stale, ruchome, od, do_, srednia: barwa && srednieTn(n, rola, barwa), srednich: SREDNICH }; };

export async function wczytaj({ nazwa, pliki, raport }) {
  const b = readFileSync(pliki[0]), gltf = await new Promise((ok, zle) => new GLTFLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '', ok, zle)); gltf.scene.updateMatrixWorld(true);
  const wezly = {}; gltf.scene.traverse((o) => { if (o.isMesh) wezly[o.name] = o; });
  // Progi strony w pikselach na metr. Błąd jednego piksela przy progu to początek i koniec odcinka źródła.
  const eBliska = 1 / POZIOM_BLISKA.prog, eTuz = pliki[1] ? 1 / (raport.blisko.prog || POZIOM_TUZ.prog) : 0, zrodla = [];
  for (const [n, od, do_] of [['lod1', eBliska, Infinity], ['lod0', eTuz, eBliska]]) {
    const { geo } = geometria(wezly[n], raport.ruch?.length ? 0 : null, raport, MA_PASAZ.test(nazwa)), r = geo.getAttribute('_rola'), k = geo.getAttribute('color'), ile = geo.userData.szyby?.od ?? geo.index.count;
    zrodla.push(zrodlo(n, geo.getAttribute('position').array, geo.getAttribute('normal').array, geo.index.array.subarray(0, ile), (i) => r.getX(i), od, do_, n === 'lod1' ? (i) => [k.getX(i), k.getY(i), k.getZ(i), k.getW(i)] : null));
  }
  if (pliki[1]) { const p = readFileSync(pliki[1]), t = await rozpakujTnm(p.buffer.slice(p.byteOffset, p.byteOffset + p.byteLength), { mnoznik: MNOZNIK_RUCHU }); zrodla.push(zrodlo('tuz', t.pos, t.nor, t.idx.subarray(0, t.opis.szyby?.od ?? t.idx.length), (i) => t.fl[7 * i + 2], 0, eTuz)); }
  return zrodla;
}
