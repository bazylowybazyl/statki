// DOMY Z PULI GRUP: stojące domy dzielnicy na wspólnym rysowaniu miast (`src/3d/odsiew/grupy.js`). Wzór i części: `dema/budowa-miasta/grupyTn.js`. Bez widoku cienia, bo Słońce tu nie świeci.
// Procesor mówi tylko, które źródło ma dom (pełny model blisko, bryła daleka dalej), resztę wybiera karta. Szyby z wnętrzem rysują się osobno i tylko blisko.
import * as THREE from 'three/webgpu';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { utworzGrupy } from '../../3d/odsiew/grupy.js';
import { czytajGrupy, odciskModelu } from '../../3d/odsiew/plikGrup.js';
import { mapaWnetrz, oznaczWnetrza } from './wnetrza.js';
import { niezmiennaPozycja } from '../../3d/okretySzkielet/glebiaKadluba.js';
import { zbierzZakres } from '../../3d/zakresyWysylki.js';
import { LOSOW, kodOkien } from '../../game/cityBuilder/oknaDomu.js';
import { KATALOG_TN2 } from '../../../dema/budowa-miasta/budowleTn.js';
import { BRYLA_TN, slowaDalekiej, slowaTn, zrodloTn } from '../../../dema/budowa-miasta/grupyTn.js';

/**
 * `pelny` — do ilu metrów stoi pełny model z szybami i wnętrzem (pole widzenia 50°, 1080 wierszy), `dal` — od ilu metrów stoi bryła daleka: rzędy okien rysuje wtedy shader z dokładnym pokryciem piksela.
 * Sama pula przechodzi na nią dopiero od ok. 3,7 km, a pojedyncze zapalone okna po dwa, trzy piksele szumią już od kilometra. `rzadki` — rodzaj domu, który stoi najwyżej tyle razy, i `najwiecej`
 * [wierzchołków] — większy pełny model: nie wchodzą do puli w pełnej postaci. `swieci` — [od, do] część zajętych lokali. Biura mają wszystkie, bo ich sale zapala materiał (`wnetrza.js`).
 */
export const DOMY = { pelny: 420, dal: 1000, histereza: .1, rzadki: 20, najwiecej: 150000, prog: .5, swieci: { mieszkaniowa: [.5, .75], biurowa: [1, 1] } };
/** Od tego błędu [m] plik grup ma bryłę daleką w średnich barwach (`DRABINA.daleka`). */
const DALEKA = 1.5;

/** Część źródła puli: grupy z `ok(blad)`, tylko ich wierzchołki i trójkąty. Skrajne poziomy części stoją w każdej odległości, bo o zmianie części decyduje strona. `slowa` — pakowanie całego źródła. */
export function czescZrodla(z, slowa, ok) {
  const G = z.grupy, wiersze = [], idx = [], nr = new Map(), kto = []; let dol = Infinity, gora = 0; for (let i = 0; i < G.length; i += 12) if (ok(G[i + 8])) { dol = Math.min(dol, G[i + 8]); gora = Math.max(gora, G[i + 9]); }
  for (let i = 0; i < G.length; i += 12) {
    if (!ok(G[i + 8])) continue; const w = G.slice(i, i + 12), od = 3 * G[i + 10], ile = 3 * (G[i + 11] % 256); w[10] = idx.length / 3; if (w[8] === dol) w[8] = 0; if (w[9] === gora) w[9] = 1e9; wiersze.push(w);
    for (let k = od; k < od + ile; k++) { const v = z.indeks[k]; let q = nr.get(v); if (q === undefined) { q = kto.length; nr.set(v, q); kto.push(v); } idx.push(q); }
  }
  const grupy = new Float32Array(12 * wiersze.length); wiersze.forEach((w, i) => grupy.set(w, 12 * i));
  return { grupy, indeks: Uint32Array.from(idx), wierzcholki: kto.length, dodatki: null, slowa(cel, od) { const T = new Uint32Array(16 * (z.wierzcholki + (z.dodatki?.ile ?? 0))); slowa(T, 0); kto.forEach((v, i) => cel.set(T.subarray(16 * v, 16 * v + 16), od + 16 * i)); } };
}

export async function wczytajGrupy(nazwy, uwaga) {
  await MeshoptDecoder.ready; const wyn = new Map(), kolej = [...nazwy];
  await Promise.all(Array.from({ length: 6 }, async () => { while (kolej.length) { const n = kolej.pop(), o = await fetch(`${KATALOG_TN2}/grupy/${n}.grp`); if (!o.ok) { uwaga(`próbna dzielnica: brak grup ${n}`); continue; } wyn.set(n, new Map(czytajGrupy(await o.arrayBuffer(), MeshoptDecoder).map((z) => [z.nazwa, z]))); } })); return wyn;
}

/** `domy` — z układu, `modele` — Map(nazwa → `wczytajBudowleTn`), `grupy` — z `wczytajGrupy`, `szyby` — rysunek szyb (`utworzRysunek`) albo null, `materialy(zrodlo)` → materiał ścian w osiach ringu. */
export function utworzDomy({ domy, wymiary, modele, grupy, szyby, materialy, ziarno, uwaga }) {
  const zrodla = [], ileRazy = new Map(), waga = { pelne: 0, srednie: 0, dalekie: 0 }; for (const d of domy) ileRazy.set(d.model, (ileRazy.get(d.model) ?? 0) + 1);
  const dodaj = (klucz, q, co) => { if (!q.indeks.length) return; zrodla.push({ klucz, ...q }); waga[co] += (64 * q.wierzcholki + 4 * q.indeks.length + 4 * q.grupy.length) / 1048576; };
  for (const [n, w] of modele) { const wnetrza = mapaWnetrz(w.lod1.geo); for (const [co, geo] of [['lod1', w.lod1.geo], ['lod0', w.lod0.geo]]) {
    const z = grupy.get(n)?.get(co), pol = geo.attributes.position; if (!z || z.wierzcholki !== pol.count || z.odcisk !== odciskModelu(pol.array)) { uwaga(`próbna dzielnica: ${n}/${co} bez pliku grup do tej wersji`); continue; } if (co === 'lod0' && (pol.count > DOMY.najwiecej || ileRazy.get(n) <= DOMY.rzadki)) continue;
    const a = slowaTn(geo), dal = z.dodatki && slowaDalekiej(z.dodatki); const slowa = (cel, od) => { a(cel, od); if (wnetrza) oznaczWnetrza(wnetrza, geo, cel, od); dal?.(cel, od + 16 * z.wierzcholki); };
    if (co === 'lod0') dodaj(`${n}|pelny`, czescZrodla(z, slowa, () => true), 'pelne'); else { dodaj(`${n}|sredni`, czescZrodla(z, slowa, (b) => b < DALEKA), 'srednie'); dodaj(`${n}|dal`, czescZrodla(z, slowa, (b) => b >= DALEKA), 'dalekie'); }
  } }
  const n = domy.length, g = utworzGrupy({ nazwa: 'próbna dzielnica', zrodla, bryla: BRYLA_TN, wektory: 4, rekord: 3, maxMiejsc: n, prog: DOMY.prog }), oko = g.widok('oko'), material = materialy(zrodloTn(oko)), R = g.rekordy.array, S = g.stoi.array, kula = new Float32Array(4 * n), NR = [new Int32Array(n), new Int32Array(n), new Int32Array(n)], maSzyby = [new Int16Array(n).fill(-1), new Int16Array(n).fill(-1)], poziom = new Uint8Array(n).fill(3), nrZrodla = (m, co) => g.opis.get(`${m}|${co}`)?.nr ?? -1;
  domy.forEach((d, i) => { const w = wymiary.get(d.model); R.set([d.x, d.y, Math.cos(d.obrot), Math.sin(d.obrot), ziarno(d.id), 0, 1, d.z, d.kappa, d.yF, 0, 3], 12 * i); kula.set([d.x, d.y, w.z, w.promien], 4 * i); NR[0][i] = nrZrodla(d.model, 'pelny'); NR[1][i] = nrZrodla(d.model, 'sredni'); NR[2][i] = nrZrodla(d.model, 'dal'); if (NR[2][i] < 0) NR[2][i] = NR[1][i]; if (szyby) for (const l of [0, 1]) maSzyby[l][i] = szyby.nr.get(`${d.model}|${l}`) ?? -1; });
  /** Ile lokali świeci: kod mieszkańców buildera (`oknaDomu.js`), osobno osiedle i biura. */
  function swieci(ile) { domy.forEach((d, i) => { const [a, b] = ile[d.typ] ?? ile.mieszkaniowa; R[12 * i + 11] = 3 + 4 * kodOkien(Math.round((a + (b - a) * ((R[12 * i + 4] * 7919) % 1)) * LOSOW)); }); g.rekordy.needsUpdate = true; ox = NaN; }
  let ox = NaN, oy = 0, oz = 0, oq = 0; swieci(DOMY.swieci); niezmiennaPozycja(material);
  const siatka = (m, nazwa, kolejnosc) => { const s = new THREE.Mesh(oko.geometria, m); s.name = 'Próbna dzielnica: ' + nazwa; s.frustumCulled = false; s.matrixAutoUpdate = false; s.renderOrder = kolejnosc; return s; }, mG = niezmiennaPozycja(new THREE.MeshBasicNodeMaterial({ colorWrite: false })); mG.name = 'Próbna dzielnica: sama głębia domów'; mG.positionNode = material.positionNode; mG.fog = false;
  const siatki = [siatka(mG, 'domy, głębia', .5), siatka(material, 'domy', 1)], stan = { pelnych: 0, srednich: 0, dalekich: 0, szyby: 0, trojkatow: g.stan.trojkatow, wierzcholkow: g.stan.wierzcholkow, mb: g.stan.mb, waga }; for (const k of Object.keys(waga)) waga[k] = +waga[k].toFixed(1);
  return { g, oko, siatki, stan, kernele: oko.kernele, swieci, odNowa() { ox = NaN; },
    /** `E` — oko w osiach dzielnicy, `kam` — kamera w tych samych osiach, `q` — skala zasięgu z pola widzenia. */
    ustaw(E, kam, wierszy, q) {
      oko.kamera(kam, wierszy); if ((E.x - ox) ** 2 + (E.y - oy) ** 2 + (E.z - oz) ** 2 < 64 && q === oq) return; ox = E.x; oy = E.y; oz = E.z; oq = q; let zmiana = false; const D = DOMY.pelny * q, L = DOMY.dal * q, H = 1 + DOMY.histereza; stan.pelnych = stan.srednich = stan.dalekich = 0; szyby?.zacznij();
      for (let i = 0; i < n; i++) { const o = 4 * i, d = Math.sqrt((kula[o] - E.x) ** 2 + (kula[o + 1] - E.y) ** 2 + (kula[o + 2] - E.z) ** 2) - kula[o + 3] * .5, p = poziom[i], l = NR[0][i] >= 0 && d < (p === 0 ? D * H : D) ? 0 : d < (p <= 1 ? L * H : L) ? 1 : 2;
        if (l === 0) stan.pelnych++; else if (l === 1) stan.srednich++; else stan.dalekich++; if (l < 2 && maSzyby[l][i] >= 0) szyby.licznik[maSzyby[l][i]]++; if (l !== p) { poziom[i] = l; S[2 * i] = i; S[2 * i + 1] = NR[l][i]; zmiana = true; } }
      if (zmiana) { zbierzZakres(g.stoi, 0, 2 * n); if (g.stan.stoi !== n) g.ustawIle(n); }
      if (szyby) { szyby.rozloz(); const W = szyby.dane; for (let i = 0; i < n; i++) if (poziom[i] < 2 && maSzyby[poziom[i]][i] >= 0) { const k = szyby.miejsce(maSzyby[poziom[i]][i]); for (let j = 0; j < 12; j++) W[k + j] = R[12 * i + j]; } szyby.koniec(true); stan.szyby = szyby.egzemplarze; }
    } };
}
