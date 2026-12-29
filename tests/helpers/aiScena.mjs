// Pomocnik testów AI nowej gry (krok 5): scena rdzenia z danymi okrętów z `assets/statki-szkielet/` (jak `walkaRdzen`).
import { existsSync, readFileSync } from 'node:fs';

export const saDaneOkretow = existsSync('assets/statki-szkielet/atlas/rzadki/szkielet-fizyka.json') && existsSync('assets/statki-szkielet/pancernik-tn/rzadki/plyty.json');

const _dane = new Map();
export async function daneModelu(k, grodzieBellatora = false) {
  const wariant = k === 'bellator' && grodzieBellatora ? 'bellator-grodzie' : k;
  if (_dane.has(wariant)) return _dane.get(wariant);
  const { parsujGlb } = await import('../../src/okrety-szkielet/obraz/glb.js');
  const { daneModelu: dm } = await import('../../src/okrety-szkielet/scena.js');
  const { MODELE_SZKIELETU, plikiModelu } = await import('../../src/okrety-szkielet/modele.js');
  const p = plikiModelu(k, grodzieBellatora), f = (u) => '.' + u;
  const ab = (u) => { const b = readFileSync(u); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
  const rz = existsSync(f(p.rzadki.szkielet)) ? { sj: JSON.parse(readFileSync(f(p.rzadki.szkielet), 'utf8')), pj: JSON.parse(readFileSync(f(p.rzadki.plyty), 'utf8')) } : null;
  const d = dm(JSON.parse(readFileSync(f(p.szkielet), 'utf8')), JSON.parse(readFileSync(f(p.plyty), 'utf8')), parsujGlb(ab(f(p.glb))),
    { uklad: MODELE_SZKIELETU[k].uklad, klucz: k, nazwa: MODELE_SZKIELETU[k].nazwa, rzadki: rz });
  _dane.set(wariant, d);
  return d;
}

/** Scena jak w grze (rzadki szkielet, masy z gry, wgryzanie, kukły działające); modele: gracz, kukły + bellator / iron-skull / frachtowiec do dodawania. */
export async function scenaAi(gracz = 'atlas', kukly = [], o = {}) {
  const { ScenaSzkieletu } = await import('../../src/okrety-szkielet/scena.js');
  const modele = {};
  for (const k of new Set([gracz, ...kukly, 'bellator', 'iron-skull', 'frachtowiec'].filter(Boolean))) modele[k] = await daneModelu(k, o.grodzieBellatora);
  return new ScenaSzkieletu(modele, { gracz, kukly, szkielet: 'rzadki', masy: 'gra', zgniot: 'wgryzanie', trybKukiel: 'dzialajace', ...o });
}

/** Odległość pozioma i pionowa między ciałami głównymi okrętów. */
export function odleglosc(a, b) {
  const p = a.model.bodies[0].pos, q = b.model.bodies[0].pos;
  return { d: Math.hypot(q.x - p.x, q.y - p.y), dz: q.z - p.z, d3: Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) };
}

/** Liczniki uszkodzeń okrętu: zerwane belki, oderwane płyty. */
export function uszkodzenia(ok) { return { belki: ok.zerwLicz, plyty: ok.stan.licz.oderwane || 0, dzialajacy: ok.dzialajacy }; }
