// DOMY Z PULI GRUP: stojące domy dzielnicy na wspólnym rysowaniu miast (`src/3d/odsiew/grupy.js`). Wzór i części: `dema/budowa-miasta/grupyTn.js`. Bez widoku cienia, bo Słońce tu nie świeci.
// Procesor mówi tylko, które źródło ma dom (pełny model blisko, bryła daleka dalej), resztę wybiera karta. Szyby z wnętrzem rysują się osobno i tylko blisko.
import * as THREE from 'three/webgpu';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { utworzGrupy } from '../../3d/odsiew/grupy.js';
import { czytajGrupy, odciskModelu } from '../../3d/odsiew/plikGrup.js';
import { niezmiennaPozycja } from '../../3d/okretySzkielet/glebiaKadluba.js';
import { zbierzZakres } from '../../3d/zakresyWysylki.js';
import { KATALOG_TN2 } from '../../../dema/budowa-miasta/budowleTn.js';
import { BRYLA_TN, slowaDalekiej, slowaTn, zrodloTn } from '../../../dema/budowa-miasta/grupyTn.js';

/** `pelny` — do ilu metrów stoi pełny model (pole widzenia 50°, 1080 wierszy), `szyby` — do ilu widać szyby z wnętrzem, `najwiecej` — większy pełny model (wierzchołki) nie wchodzi do puli. */
export const DOMY = Object.freeze({ pelny: 420, histereza: .1, szyby: 600, najwiecej: 100000, prog: .5 });

export async function wczytajGrupy(nazwy, uwaga) {
  await MeshoptDecoder.ready; const wyn = new Map(), kolej = [...nazwy];
  await Promise.all(Array.from({ length: 6 }, async () => { while (kolej.length) { const n = kolej.pop(), o = await fetch(`${KATALOG_TN2}/grupy/${n}.grp`); if (!o.ok) { uwaga(`próbna dzielnica: brak grup ${n}`); continue; } wyn.set(n, new Map(czytajGrupy(await o.arrayBuffer(), MeshoptDecoder).map((z) => [z.nazwa, z]))); } })); return wyn;
}

/** `domy` — z układu, `modele` — Map(nazwa → `wczytajBudowleTn`), `grupy` — z `wczytajGrupy`, `szyby` — rysunek szyb (`utworzRysunek`) albo null, `materialy(zrodlo)` → materiał ścian w osiach ringu. */
export function utworzDomy({ domy, wymiary, modele, grupy, szyby, materialy, ziarno, uwaga }) {
  const zrodla = [], dokladne = new Set(); for (const [n, w] of modele) for (const [co, geo] of [['lod1', w.lod1.geo], ['lod0', w.lod0.geo]]) {
    const z = grupy.get(n)?.get(co), pol = geo.attributes.position; if (!z || z.wierzcholki !== pol.count || z.odcisk !== odciskModelu(pol.array)) { uwaga(`próbna dzielnica: ${n}/${co} bez pliku grup do tej wersji`); continue; } if (co === 'lod0' && pol.count > DOMY.najwiecej) continue;
    const a = slowaTn(geo), dal = z.dodatki && slowaDalekiej(z.dodatki); zrodla.push({ klucz: `${n}|${co}`, ...z, slowa: (cel, od) => { a(cel, od); dal?.(cel, od + 16 * z.wierzcholki); } }); if (co === 'lod0') dokladne.add(n);
  }
  const n = domy.length, g = utworzGrupy({ nazwa: 'próbna dzielnica', zrodla, bryla: BRYLA_TN, wektory: 4, rekord: 3, maxMiejsc: n, prog: DOMY.prog }), oko = g.widok('oko'), material = materialy(zrodloTn(oko)), R = g.rekordy.array, S = g.stoi.array, kula = new Float32Array(4 * n), dal = new Int32Array(n), blisko = new Int32Array(n), maSzyby = new Int16Array(n).fill(-1), poziom = new Uint8Array(n).fill(2), sz = new Uint8Array(n);
  domy.forEach((d, i) => { const w = wymiary.get(d.model); R.set([d.x, d.y, Math.cos(d.obrot), Math.sin(d.obrot), ziarno(d.id), 0, 1, d.z, d.kappa, d.yF, 0, 3], 12 * i); kula.set([d.x, d.y, w.z, w.promien], 4 * i); dal[i] = g.opis.get(`${d.model}|lod1`)?.nr ?? -1; blisko[i] = dokladne.has(d.model) ? g.opis.get(`${d.model}|lod0`).nr : -1; if (szyby) maSzyby[i] = szyby.nr.get(d.model) ?? -1; });
  g.rekordy.needsUpdate = true; niezmiennaPozycja(material);
  const siatka = (m, nazwa, kolejnosc) => { const s = new THREE.Mesh(oko.geometria, m); s.name = 'Próbna dzielnica: ' + nazwa; s.frustumCulled = false; s.matrixAutoUpdate = false; s.renderOrder = kolejnosc; return s; }, mG = niezmiennaPozycja(new THREE.MeshBasicNodeMaterial({ colorWrite: false })); mG.name = 'Próbna dzielnica: sama głębia domów'; mG.positionNode = material.positionNode; mG.fog = false;
  const siatki = [siatka(mG, 'domy, głębia', .5), siatka(material, 'domy', 1)], stan = { blisko: 0, szyby: 0, ...g.stan }; let ox = NaN, oy = 0, oz = 0, oq = 0;
  return { g, oko, siatki, stan, kernele: oko.kernele, stale: g.stale,
    /** `E` — oko w osiach dzielnicy, `kam` — kamera w tych samych osiach, `q` — skala zasięgu z pola widzenia. */
    ustaw(E, kam, wierszy, q) {
      oko.kamera(kam, wierszy); if ((E.x - ox) ** 2 + (E.y - oy) ** 2 + (E.z - oz) ** 2 < 64 && q === oq) return; ox = E.x; oy = E.y; oz = E.z; oq = q; let zmiana = false; const D = DOMY.pelny * q; stan.blisko = 0; szyby?.zacznij();
      for (let i = 0; i < n; i++) { const o = 4 * i, d = Math.sqrt((kula[o] - E.x) ** 2 + (kula[o + 1] - E.y) ** 2 + (kula[o + 2] - E.z) ** 2) - kula[o + 3] * .5, l = blisko[i] >= 0 && d < D * (poziom[i] === 0 ? 1 + DOMY.histereza : 1) ? 0 : 1; if (l === 0) stan.blisko++; if (l !== poziom[i]) { poziom[i] = l; S[2 * i] = i; S[2 * i + 1] = l === 0 ? blisko[i] : dal[i]; zmiana = true; } sz[i] = maSzyby[i] >= 0 && d < DOMY.szyby * q ? 1 : 0; if (sz[i]) szyby.licznik[maSzyby[i]]++; }
      if (zmiana) { zbierzZakres(g.stoi, 0, 2 * n); if (g.stan.stoi !== n) g.ustawIle(n); }
      if (szyby) { szyby.rozloz(); const W = szyby.dane; for (let i = 0; i < n; i++) if (sz[i]) { const k = szyby.miejsce(maSzyby[i]); for (let j = 0; j < 12; j++) W[k + j] = R[12 * i + j]; } szyby.koniec(true); stan.szyby = szyby.egzemplarze; }
    } };
}
