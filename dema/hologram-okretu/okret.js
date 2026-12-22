// dema/hologram-okretu/okret.js — dane i rdzeń Atlasa w demie: model, szkielet rzadki i fizyka jak w grze, tylko liczone na
// stronie (gra liczy je w workerze). Dzięki temu hologram czyta prawdziwy stan płyt i belek bez dopisywania go do migawki.
import { daneModelu, ScenaSzkieletu } from '../../src/okrety-szkielet/scena.js';
import { MODELE_SZKIELETU, plikiModelu } from '../../src/okrety-szkielet/modele.js';
import { parsujGlb } from '../../src/okrety-szkielet/obraz/glb.js';

export const KLUCZ = 'atlas';

export async function pobierz(url, typ) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return typ === 'json' ? r.json() : r.arrayBuffer();
}

/** Scena rdzenia z samym Atlasem (tarcza, wnętrzności i sprężystość jak w grze) i jego lekkie modele LOD1 / LOD2. */
export async function wczytajAtlasa() {
  const p = plikiModelu(KLUCZ), m = MODELE_SZKIELETU[KLUCZ];
  const [sj, pj, ab, sjR, pjR, lod1, lod2] = await Promise.all([pobierz(p.szkielet, 'json'), pobierz(p.plyty, 'json'), pobierz(p.glb),
    pobierz(p.rzadki.szkielet, 'json'), pobierz(p.rzadki.plyty, 'json'), pobierz(`/assets/lod3d/${KLUCZ}-lod1.bin`), pobierz(`/assets/lod3d/${KLUCZ}-lod2.bin`)]);
  const d = daneModelu(sj, pj, parsujGlb(ab), { uklad: m.uklad, klucz: KLUCZ, nazwa: m.nazwa, rzadki: { sj: sjR, pj: pjR } });
  const fiz = new ScenaSzkieletu({ [KLUCZ]: d }, { gracz: KLUCZ, kukly: [], pudlaT: null, stezenia: true, siatka: 'pelna', tryb: 'okret',
    trybKukiel: 'dzialajace', stabilizatory: 'mocne', zgniot: 'wgryzanie', masy: 'gra', szkielet: 'rzadki' });
  fiz.wnetrznosci.ustaw(true);
  fiz.ustawSprezystosc(true);
  fiz.ustawTarcze(true);
  return { fiz, lod1, lod2 };
}

/** Widoczność belek spod płyt — worker gry (wzór `src/gra/start.js`). */
let robotnik = null, nr = 0;
const czekajace = new Map();
export function liczWidocznosc(d, sz) {
  if (!robotnik) {
    robotnik = new Worker(new URL('../../src/okrety-szkielet/obraz/widocznoscBelek.worker.js', import.meta.url), { type: 'module' });
    robotnik.onmessage = (ev) => { const r = czekajace.get(ev.data.id); if (r) { czekajace.delete(ev.data.id); r(ev.data); } };
  }
  const id = ++nr, nOb = d.M.n, ukryte = new Uint8Array(nOb);
  for (let o = 0; o < nOb; o++) if (/^czesc__kratownica/.test(d.M.nazwa[o])) ukryte[o] = 1;
  const t = d.glb.trafienia, mp = d.mapa;
  robotnik.postMessage({ id, sz: { n: sz.n, pos: sz.pos, a: sz.a, b: sz.b, klasa: sz.klasa, przekroj: sz.przekroj }, com: d.com,
    traf: { pos: t.pos, triStart: t.triStart, tri: t.tri }, ukryte,
    mapa: { cell: mp.cell, x0: mp.x0, y0: mp.y0, W: mp.W, H: mp.H, top: mp.top, bot: mp.bot }, distWew: d.objetosc.distWew });
  return new Promise((ok) => czekajace.set(id, ok));
}

/** Stan wnętrzności dla interfejsu (w grze przychodzi z migawką workera: `ok.wnStan`). */
export function stanWnetrznosci(fiz, ok) {
  const w = fiz.wnetrznosci.stan(ok), s = ok.wnStan || (ok.wnStan = {});
  s.rdzen = Math.max(0, w.hp / w.hpMax); s.rdzenZniszczony = !!w.rdzenZniszczony; s.ciag = w.udzial; s.silnikiZywe = w.silZywe; s.silniki = w.W.silniki.n;
  s.powietrze = 1; s.kadlub = ok.zniszczony ? 0 : w.kadlub;
  return s;
}
