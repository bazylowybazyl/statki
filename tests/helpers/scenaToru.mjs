// Okręt gracza w prawdziwej scenie fizyki przy kolei ringu Terra Novy: cztery kadłuby, sieć stacji miasta A, bez karty i bez strony.
import { existsSync, readFileSync } from 'node:fs';
import { planOrbity21 } from '../../src/game/ringStocznia/orbita21.js';
import { wymiaryStoczni } from '../../src/game/ringStocznia/ukladStoczni.js';
import { ustawPrzerwe21 } from '../../src/game/tor21/przerwa21.js';
import { utworzTraseSieci21 } from '../../src/game/tor21/siec21.js';
import { MODELE_SZKIELETU, plikiModelu } from '../../src/okrety-szkielet/modele.js';
import { ScenaSzkieletu, daneModelu } from '../../src/okrety-szkielet/scena.js';
import { parsujGlb } from '../../src/okrety-szkielet/obraz/glb.js';
import { utworzNapedSceny } from '../../src/okrety-szkielet/naped/wpiecie.js';
import { zbierzKrok } from '../../src/okrety-szkielet/migawka.js';
import { daneToru, rozkazToru } from '../../src/okrety-szkielet/naped/tor.js';

/** Kadłuby w osiach modelu [m] (obrys, połowa szerokości), `nad` — wysokość początku modelu nad osią szyny, `pod` — platformy, `polowa` — połowa jej długości. */
export const KADLUBY = {
  custos: { x0: -74.5, x1: 85.5, pol: 38.7, z0: -23, z1: 25.5, nad: -359.9, pod: -198.9, polowa: 200 }, 'jacht-tn': { x0: -216, x1: 228, pol: 92.6, z0: -45.6, z1: 66.4, nad: -321.4, pod: -199, polowa: 282 },
  atlas: { x0: -841, x1: 863, pol: 303, z0: -116.7, z1: 259.5, nad: 0, pod: 0, polowa: 925 }, 'supercapital-tn': { x0: -913.1, x1: 846.9, pol: 354.9, z0: -172.2, z1: 223.5, nad: -33, pod: 0, polowa: 945 }
};
for (const h of Object.values(KADLUBY)) h.dlg = Math.max(h.x1, -h.x0);

const plik = (u) => { const b = readFileSync(new URL('../..' + u, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); }, json = (u) => JSON.parse(readFileSync(new URL('../..' + u, import.meta.url), 'utf8')), modele = new Map();
export function modelOkretu(k) {
  if (!modele.has(k)) { const p = plikiModelu(k), rz = existsSync(new URL('../..' + p.rzadki.szkielet, import.meta.url)) ? { sj: json(p.rzadki.szkielet), pj: json(p.rzadki.plyty) } : null; modele.set(k, daneModelu(json(p.szkielet), json(p.plyty), parsujGlb(plik(p.glb)), { uklad: MODELE_SZKIELETU[k].uklad, klucz: k, nazwa: MODELE_SZKIELETU[k].nazwa, rzadki: rz })); }
  return modele.get(k);
}
const M = wymiaryStoczni(undefined, 'C');
/** Plan ringu o promieniu planety `R` z przerwą na tor: { orbita, srodek }. */
export const planRingu = (R = 6371000) => { const p = planOrbity21({ R, x: 1.2e8, y: 3e7 }, { x: 1.5e8, y: 9.5e6, R: 7e6 }, M); ustawPrzerwe21(p.orbita); return p; };

/** Okręt w drodze ringu `s` [m od R01], `y` od osi kanału, na wysokości `z`, z kursem `psi` względem lotu ku Bramie i prędkością `v`. Trasa idzie do sceny samymi liczbami, jak do workera. `plan` { orbita, srodek } — gotowy ring zamiast własnego. */
export function scenaToru(okret = 'custos', { s = -14110, y = 0, z = 0, psi = 0, v = 0, klient = { wojskowy: 1, reputacja: 60 }, R, plan = null } = {}) {
  const sc = new ScenaSzkieletu({ [okret]: modelOkretu(okret) }, { szkielet: 'rzadki', masy: 'gra', zgniot: 'wgryzanie', trybKukiel: 'dzialajace', zderzenia: 'kruche', gracz: okret, kukly: [] }); sc.wnetrznosci.ustaw(true); sc.ustawTarcze(true); sc.naped = utworzNapedSceny(sc);
  const p = plan ?? planRingu(R), H = KADLUBY[okret], T = utworzTraseSieci21(p.orbita), k0 = T.poza(s, 0, 0, {}), d = daneToru(p.orbita, p.srodek, { X: p.srodek.x + k0.x - 4e5, Y: p.srodek.y + k0.y + 5e5 }, undefined, H.nad, true, { pod: H.pod, pol: H.polowa }, true);
  const w = rozkazToru(sc, 'trasa', structuredClone(d)); if (!w.ok) throw new Error(w.powod); rozkazToru(sc, 'gracz', klient);
  const S = { sc, T, d, H, tor: sc.tor, get g() { return sc.gracz; }, get b() { return sc.gracz.model.bodies[0]; }, get R() { return sc.gracz.model.ramaM.R; }, rozkaz: (...q) => rozkazToru(sc, ...q), krok(n = 1) { while (n-- > 0) sc.krok(); },
    migawka: () => structuredClone(zbierzKrok(sc, 0).tor), kolejka: () => zbierzKrok(sc, 0).tor.kolejka, faza: () => zbierzKrok(sc, 0).tor.kolejka?.faza ?? null,
    /** Początek modelu w układzie fizyki. */
    zero() { const r = sc.gracz.model.ramaM, R = r.R, c = sc.gracz.d.com; return [0, 3, 6].map((q, i) => r.o[i] - R[q] * c[0] - R[q + 1] * c[1] - R[q + 2] * c[2]); },
    ustaw(s, y, z, psi, v) { const q = T.poza(s, y, 0, {}), k = q.kurs + psi; sc.gracz.ustawPoze(q.x + d.x, q.y + d.y, z, k, Math.cos(k) * v, Math.sin(k) * v, 0); },
    /** Kroki, aż `war()`; → sekundy. */
    do(war, maks = 90, co = 'warunek') { let n = 0; while (!war()) { if (n++ > maks * 60) throw new Error(`${co}: nie po ${maks} s, faza ${S.faza()}`); sc.krok(); } return n / 60; } };
  S.ustaw(s, y, z, psi, v); S.krok(2); return S;
}
