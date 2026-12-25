// ============================================================
// NOWA GRA — CO STOI NA DRODZE WEZWANYM OKRĘTOM (moduł czysty): płyta ringu w układzie fizyki dla planu dolotu (`src/okrety-szkielet/wezwania/dolot.js`).
// Kule ciał i pierścienie planet podaje napęd (`naped/kule.js`); ring „Halo” starego układu jest w promieniu `ring` kuli swojej planety.
// ============================================================
import { WLOT_21 } from '../../game/ringStocznia/bramy21.js';
import { PLAN_TN } from '../../game/ringStocznia/dzielnice21.js';

/** Wysokości płyty [j.]: spód kadłuba, dachy miasta i tarasy Korony na ringu nad planetą; wariant C bez orbity ma nabrzeża portów o tyle szersze od brzegu. */
const SPOD = -5650, DACHY = 2700, KORONA = 9500, NABRZEZE = 4250;

/** Płyta ringu Terra Novy: promienie od środka planety (`os` — promień osi kanału) i wysokości, między którymi stoją mury i zabudowa. */
export const plytaTN = (os) => ({ od: os + PLAN_TN.pancerz, dokad: os + WLOT_21.koniec, dol: SPOD, gora: KORONA });

/**
 * r — układ stoczni (`ctx.kam.ring.u`, scena), u — początek fizyki, P — prześwit ringu (`stocznia/przeswitOka.js`: metry do najbliższej ściany) albo null
 * → { x, y, od, dokad, dol, gora, kanal, pol, nazwa, przeswit(x, y, z) }. Bez prześwitu wolny jest tylko kanał.
 */
export function plytaRingu(r, u, P = null) {
  const D = r.droga.przekroj, os = r.rim + D.os, orbita = !!r.droga.orbita, sx = r.srodekRingu.x - u.X, sy = r.srodekRingu.y - u.Y;
  return { nazwa: orbita ? 'ring Terra Novy' : 'ring', x: sx, y: sy, ...(orbita ? plytaTN(os) : { od: r.rim, dokad: r.rim + D.brzeg + NABRZEZE, dol: SPOD, gora: DACHY }), kanal: os, pol: D.polKanalu,
    przeswit: P && ((x, y, z) => { const X = x - sx, Y = y - sy, k = P.kat - Math.atan2(Y, X); return P.oka(Math.atan2(Math.sin(k), Math.cos(k)) * P.r, Math.sqrt(X * X + Y * Y) - P.r, z); }) };
}
