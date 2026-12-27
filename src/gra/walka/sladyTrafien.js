import { MASTER_WEAPONS } from '../../data/weapons.js';
import { ID_BRONI, ZD_TRAF } from '../../okrety-szkielet/walka/walka.js';
import { RODZAJ } from '../../okrety-szkielet/walka/bronie.js';
import { RODZAJ_ZD, ZD_DOKU } from '../../okrety-szkielet/dok/naprawa.js';
import { WEAPON_FX, SIZE_POWER } from '../../3d/weapons/weaponFxTable.js';
import { DamageFx } from '../../3d/damageFx/damageFx.js';
import { ActiveCarrier } from '../../game/carrierVelocity.js';
import { CLOCK_RENDER, SimClock } from '../../game/simClock.js';
import { scenaNaFizyke } from '../uklad.js';

// Promienie i temperatura rodzin z hullDamageStamps, czas w sekundach obrazu gry.
const lekka = { r: 12, czas: 1.2, sadza: 0.42, zar: 1.9 };
const rakieta = { r: 96, czas: 6.4, sadza: 1, zar: 3.4 };
const profile = ID_BRONI.map((id) => {
  const w = MASTER_WEAPONS[id], f = WEAPON_FX[id];
  if (f?.pd || w.mountType === 'fighter') return lekka;
  const k = SIZE_POWER[w.size] || 1, obr = w.baseDamage;
  if (w.category === 'beam' && w.burstCount > 1) {
    // Pole wypalone przez ciągłą wiązkę zależy od sumy impulsów. Orbis 11 × 210 daje 78 j.
    const r = Math.min(130, Math.round(78 * Math.sqrt(obr * w.burstCount / (11 * 210))));
    return { r, czas: 6.2, sadza: 0.96, zar: 3.4, seria: true, wiazka: true };
  }
  if (w.cooldown <= 1) {
    const r = f?.fx === 'tempest' ? 30 * k : Math.round(14 + 3.5 * Math.sqrt(obr));
    return { r, czas: 1.75, sadza: 0.8, zar: 2.6, seria: true };
  }
  switch (f?.fx) {
    case 'yamato': return { r: w.size === 'L' ? 96 : 130, czas: 7.4, sadza: 1, zar: 3.6 };
    case 'armata': return { r: 62, czas: 4, sadza: 0.95, zar: 3.2 };
    case 'valkyrie': {
      const r = Math.min(130, Math.max(40, Math.round(3.5 * Math.sqrt(obr))));
      return { r, czas: r > 40 ? 6 : 3.8, sadza: 0.96, zar: 3.4 };
    }
    default: return { r: 18 * k, czas: 1.5, sadza: 0.6, zar: 2.9 };
  }
});

export function ustawSlady(ctx, rakiety) {
  const pula = ctx.okr3d.zasoby.slady;
  if (pula) pula.wl.value = 1;
  const swiatlo = ctx.okr3d.swiatloWyrw;
  if (swiatlo) swiatlo.wl = true;
  const reakcje = swiatlo?.reakcje;
  if (reakcje) {
    // Pozycja, kierunek wyrwy, prędkość w fizyce i czas detonacji w obrazie.
    const T = new Float64Array(10);
    reakcje.fx = {
      gaz: DamageFx,
      wybuch: o => ctx.wybuch?.(o),
      rakieta(m, v) {
        const p = m.p;
        scenaNaFizyke(ctx.u, p[0], p[1], p[2], T);
        T[3] = p[3]; T[4] = p[4]; T[5] = p[5];
        T[6] = v.vx; T[7] = -v.vy; T[8] = v.vz;
        T[9] = m.ostatni;
        rakiety.trafienia.zKasety(rakiety.efekty, T);
      },
      nosnik(o) {
        ActiveCarrier.vx = o.vx || 0; ActiveCarrier.vy = o.vy || 0; ActiveCarrier.z = 0;
        ActiveCarrier.clock = CLOCK_RENDER; ActiveCarrier.t0 = SimClock.render;
      },
      wyczysc: () => ActiveCarrier.clear()
    };
    reakcje.wl = true;
  }
}

// ZD_TARCZA nie przechodzi tą drogą. Zapis także przy wyłączonym obrazie do porównania tej samej salwy.
export function zapiszSlady(ctx, zd) {
  const obrazy = ctx.okr3d.poId, t = ctx.fiz.czas, T = zd.trafienia;
  for (let i = 0; i < zd.nTrafien; i++) {
    const j = i * ZD_TRAF, ob = obrazy.get(T[j + 10]);
    if (!ob) continue;
    const profil = T[j + 12] === RODZAJ.RAKIETA ? rakieta : profile[T[j + 9]] || lekka;
    ob.partie.slady?.trafienie(ob.okret, T[j + 14], T[j], T[j + 1], T[j + 2], t, profil);
  }
  const dok = ctx.fiz.dokStan;
  if (!dok?.praca) return;
  const s = ctx.okr3d.obrazGracza()?.partie.slady, Z = dok.praca.zd, n = dok.naprawa;
  if (!s) return;
  if (Z) for (let j = 0; j < Z.length; j += ZD_DOKU) {
    if (Z[j] === RODZAJ_ZD.SIADA || Z[j] === RODZAJ_ZD.BLACHA) s.napraw(Z[j + 2]);
  }
  if (n?.zakres === 'wszystko' && !n.trwa && !n.zostalo.plyty && !n.zostalo.belki) s.reset();
}
