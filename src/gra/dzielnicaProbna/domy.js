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
 * `pelny` — do ilu metrów stoi pełny model (pole widzenia 50°, 1080 wierszy). `prog` i `progDalekiej` [piksele] — próg puli dla kształtu i dla bryły dalekiej, w której rzędy okien rysuje shader.
 * Przy 0,5 piksela bryła daleka wchodziła dopiero od ok. 3,7 km, a zapalone okna szumiały już od kilometra; przy 1,9 wchodzi od ok. 1 km i trochę dalej stoją jeszcze szyby z wnętrzem.
 * `swieci` — [od, do] część zajętych lokali. Biura mają wszystkie, bo ich sale zapala materiał (`wnetrza.js`).
 */
export const DOMY = { pelny: 420, histereza: .1, prog: .5, progDalekiej: 1.9, swieci: { mieszkaniowa: [.5, .75], biurowa: [1, 1] } };
/** Błąd [m], od którego plik grup ma bryłę daleką w średnich barwach (`DRABINA.daleka`), i część ściany biurowca, którą zajmuje szkło. */
const DALEKA = 1.6, SZKLO_BIUR = .62;
/** Bryła daleka biurowca z prawdziwymi szybami nie wie, że jest szklana, bo szyby rysują się osobno: ściany dostają rzędy okien, a nocą zapalone. `od` — pierwszy z `ile` wierzchołków. */
export function oknaBiur(cel, od, ile) { const f = new Float32Array(cel.buffer, cel.byteOffset, cel.length); for (let i = 0, o = od; i < ile; i++, o += 16) if (Math.abs(f[o + 6]) < .7) f[o + 12] = Math.min(f[o + 12], -1 - SZKLO_BIUR); }

export async function wczytajGrupy(nazwy, uwaga) {
  await MeshoptDecoder.ready; const wyn = new Map(), kolej = [...nazwy];
  await Promise.all(Array.from({ length: 6 }, async () => { while (kolej.length) { const n = kolej.pop(), o = await fetch(`${KATALOG_TN2}/grupy/${n}.grp`); if (!o.ok) { uwaga(`próbna dzielnica: brak grup ${n}`); continue; } wyn.set(n, new Map(czytajGrupy(await o.arrayBuffer(), MeshoptDecoder).map((z) => [z.nazwa, z]))); } })); return wyn;
}

/** `domy` — z układu, `modele` — Map(nazwa → `wczytajBudowleTn`), `grupy` — z `wczytajGrupy`, `szyby` — rysunek szyb (`utworzRysunek`) albo null, `materialy(zrodlo)` → materiał ścian w osiach ringu. */
export function utworzDomy({ domy, wymiary, modele, grupy, szyby, materialy, ziarno, uwaga }) {
  const zrodla = [], waga = { pelne: 0, dalsze: 0 };
  for (const [n, w] of modele) { const wnetrza = mapaWnetrz(w.lod1.geo); for (const [co, geo] of [['lod1', w.lod1.geo], ['lod0', w.lod0.geo]]) {
    const z = grupy.get(n)?.get(co), pol = geo.attributes.position; if (!z || z.wierzcholki !== pol.count || z.odcisk !== odciskModelu(pol.array)) { uwaga(`próbna dzielnica: ${n}/${co} bez pliku grup do tej wersji`); continue; }
    const a = slowaTn(geo), dal = z.dodatki && slowaDalekiej(z.dodatki); const slowa = (cel, od) => { a(cel, od); if (wnetrza) oznaczWnetrza(wnetrza, geo, cel, od); dal?.(cel, od + 16 * z.wierzcholki); if (dal && wnetrza) oknaBiur(cel, od + 16 * z.wierzcholki, z.dodatki.ile); }; zrodla.push({ klucz: `${n}|${co}`, ...z, slowa });
    waga[co === 'lod0' ? 'pelne' : 'dalsze'] += (64 * (z.wierzcholki + (z.dodatki?.ile ?? 0)) + 4 * z.indeks.length + 4 * z.grupy.length) / 1048576;
  } }
  const n = domy.length, g = utworzGrupy({ nazwa: 'próbna dzielnica', zrodla, bryla: BRYLA_TN, wektory: 4, rekord: 3, maxMiejsc: n, prog: DOMY.prog, progDalekiej: DOMY.progDalekiej }), oko = g.widok('oko'), material = materialy(zrodloTn(oko)), R = g.rekordy.array, S = g.stoi.array, kula = new Float32Array(4 * n), NR = [new Int32Array(n), new Int32Array(n)], maSzyby = [new Int16Array(n).fill(-1), new Int16Array(n).fill(-1)], poziom = new Uint8Array(n).fill(3), nrZrodla = (m, co) => g.opis.get(`${m}|${co}`)?.nr ?? -1;
  domy.forEach((d, i) => { const w = wymiary.get(d.model); R.set([d.x, d.y, Math.cos(d.obrot), Math.sin(d.obrot), ziarno(d.id), 0, 1, d.z, d.kappa, d.yF, 0, 3], 12 * i); kula.set([d.x, d.y, w.z, w.promien], 4 * i); NR[0][i] = nrZrodla(d.model, 'lod0'); NR[1][i] = nrZrodla(d.model, 'lod1'); if (szyby) for (const l of [0, 1]) maSzyby[l][i] = szyby.nr.get(`${d.model}|${l}`) ?? -1; });
  /** Ile lokali świeci: kod mieszkańców buildera (`oknaDomu.js`), osobno osiedle i biura. */
  function swieci(ile) { domy.forEach((d, i) => { const [a, b] = ile[d.typ] ?? ile.mieszkaniowa; R[12 * i + 11] = 3 + 4 * kodOkien(Math.round((a + (b - a) * ((R[12 * i + 4] * 7919) % 1)) * LOSOW)); }); g.rekordy.needsUpdate = true; ox = NaN; }
  let ox = NaN, oy = 0, oz = 0, oq = 0; swieci(DOMY.swieci); niezmiennaPozycja(material);
  const siatka = (m, nazwa, kolejnosc) => { const s = new THREE.Mesh(oko.geometria, m); s.name = 'Próbna dzielnica: ' + nazwa; s.frustumCulled = false; s.matrixAutoUpdate = false; s.renderOrder = kolejnosc; return s; }, mG = niezmiennaPozycja(new THREE.MeshBasicNodeMaterial({ colorWrite: false })); mG.name = 'Próbna dzielnica: sama głębia domów'; mG.positionNode = material.positionNode; mG.fog = false;
  const siatki = [siatka(mG, 'domy, głębia', .5), siatka(material, 'domy', 1)], stan = { pelnych: 0, srednich: 0, dalekich: 0, szyby: 0, trojkatow: g.stan.trojkatow, wierzcholkow: g.stan.wierzcholkow, mb: g.stan.mb, waga }; for (const k of Object.keys(waga)) waga[k] = +waga[k].toFixed(1);
  return { g, oko, siatki, stan, kernele: oko.kernele, swieci, odNowa() { ox = NaN; },
    /** `E` — oko w osiach dzielnicy, `kam` — kamera w tych samych osiach, `q` — skala zasięgu z pola widzenia. */
    ustaw(E, kam, wierszy, q) {
      oko.kamera(kam, wierszy); if ((E.x - ox) ** 2 + (E.y - oy) ** 2 + (E.z - oz) ** 2 < 64 && q === oq) return; ox = E.x; oy = E.y; oz = E.z; oq = q; let zmiana = false; const D = DOMY.pelny * q, L = 1.08 * DALEKA * wierszy / (DOMY.progDalekiej * 2 * Math.tan(kam.fov * Math.PI / 360)), H = 1 + DOMY.histereza; stan.pelnych = stan.srednich = stan.dalekich = 0; szyby?.zacznij();
      for (let i = 0; i < n; i++) { const o = 4 * i, d = Math.sqrt((kula[o] - E.x) ** 2 + (kula[o + 1] - E.y) ** 2 + (kula[o + 2] - E.z) ** 2) - kula[o + 3] * .5, p = poziom[i], l = NR[0][i] >= 0 && d < (p === 0 ? D * H : D) ? 0 : d < (p <= 1 ? L * H : L) ? 1 : 2;
        if (l === 0) stan.pelnych++; else if (l === 1) stan.srednich++; else stan.dalekich++; if (l < 2 && maSzyby[l][i] >= 0) szyby.licznik[maSzyby[l][i]]++; if (l !== p) { poziom[i] = l; S[2 * i] = i; S[2 * i + 1] = NR[l === 0 ? 0 : 1][i]; zmiana = true; } }
      if (zmiana) { zbierzZakres(g.stoi, 0, 2 * n); if (g.stan.stoi !== n) g.ustawIle(n); }
      if (szyby) { szyby.rozloz(); const W = szyby.dane; for (let i = 0; i < n; i++) if (poziom[i] < 2 && maSzyby[poziom[i]][i] >= 0) { const k = szyby.miejsce(maSzyby[poziom[i]][i]); for (let j = 0; j < 12; j++) W[k + j] = R[12 * i + j]; } szyby.koniec(true); stan.szyby = szyby.egzemplarze; }
    } };
}
