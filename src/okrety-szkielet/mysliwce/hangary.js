// NOWA GRA — WYRZUTNIE MYŚLIWCÓW NA KADŁUBIE (moduł czysty: bez three, DOM i okna).
//
// Atlas (i żaden okręt na szkielecie) nie ma w danych z Blendera części „hangar”. Wyrzutnie wyznaczamy z danych modelu:
//  - okręt z WNĘKAMI BURTOWYMI (`czesc__wneka-*` w `plyty.json` — ściany wnęk burt, maszynownia za płytami; Atlas ma ich
//    76): rozpiętość wnęk wzdłuż kadłuba dzielimy na `ile / 2` pasm, w każdym paśmie na każdej burcie bierzemy wnękę
//    najdalej od osi — to jej otwór w burcie; wylot w bok, na wysokości środka wnęki (Atlas: 3 na burtę, jak dawne
//    6 hardpointów 'hangar' Atlasa w edytorze gniazd starej gry);
//  - okręt bez wnęk (Bellator, Iron Skull, frachtowiec): punkty burt z obrysu mapy wysokości — `ile / 2` pasm wzdłuż
//    środkowej połowy kadłuba, na każdej burcie skrajna komórka mapy w tym przekroju, wysokość środka przekroju.
// Wynik w RAMIE M okrętu (x — dziób, y — lewa burta, z — góra): `{ local: { x, y }, z, side, nazwa }` — `side` +1 lewa
// (+y), −1 prawa. Kolejność i `sideRank` nadaje `orderHangarTubes` (`src/game/fighterLaunch.js`).
import { orderHangarTubes } from '../../game/fighterLaunch.js';

/** Wyrzutnie okrętu (dane modelu `d` ze `scena.js: daneModelu`); `ile` — parzysta liczba (po połowie na burtę). */
export function wyrzutnieModelu(d, ile = 6) {
  const naBurte = Math.max(1, Math.floor(ile / 2));
  const wneki = wnekiModelu(d);
  const out = wneki.length >= naBurte * 2 ? zWnek(wneki, naBurte) : zMapy(d, naBurte);
  return orderHangarTubes(out);
}

/** Środki wnęk burtowych w ramie M (punkt modelu − środek masy, × skala układu). */
function wnekiModelu(d) {
  const ob = d.pj && Array.isArray(d.pj.obiekty) ? d.pj.obiekty : [];
  const s = d.uklad?.s ?? 1, dx = d.uklad?.dx ?? 0, dy = d.uklad?.dy ?? 0, c = d.com;
  const L = [];
  for (const o of ob) {
    if (o.klasa !== 'wneka' || !Array.isArray(o.srodek)) continue;
    const zx = o.pudlo && o.pudlo.max ? Math.max(Math.abs(o.pudlo.max[1]), Math.abs(o.pudlo.min[1])) : Math.abs(o.srodek[1]);
    L.push({ x: s * o.srodek[0] + dx - c[0], y: s * o.srodek[1] + dy - c[1], z: s * o.srodek[2] - c[2], zew: s * zx, nazwa: o.nazwa });
  }
  return L;
}

function zWnek(wneki, naBurte) {
  let x0 = Infinity, x1 = -Infinity;
  for (const w of wneki) { if (w.x < x0) x0 = w.x; if (w.x > x1) x1 = w.x; }
  const pas = (x1 - x0) / naBurte, out = [];
  for (const side of [1, -1]) {
    for (let k = 0; k < naBurte; k++) {
      const a = x0 + k * pas, b = k === naBurte - 1 ? x1 + 1e-6 : a + pas;
      let best = null;
      for (const w of wneki) {
        if (w.x < a || w.x >= b || Math.sign(w.y) !== side) continue;
        if (!best || Math.abs(w.y) > Math.abs(best.y)) best = w;
      }
      if (best) out.push({ local: { x: best.x, y: side * Math.max(Math.abs(best.y), best.zew) }, z: best.z, side, nazwa: best.nazwa });
    }
  }
  return out;
}

function zMapy(d, naBurte) {
  const m = d.mapa, ob = d.obrys, out = [];
  const xa = ob.x0 + (ob.x1 - ob.x0) * 0.25, xb = ob.x0 + (ob.x1 - ob.x0) * 0.75;
  for (let k = 0; k < naBurte; k++) {
    const x = naBurte === 1 ? (xa + xb) / 2 : xa + (xb - xa) * (k / (naBurte - 1));
    const cx = Math.min(m.W - 1, Math.max(0, Math.floor((x - m.x0) / m.cell)));
    let yLo = Infinity, yHi = -Infinity, zs = 0, n = 0;
    for (let cy = 0; cy < m.H; cy++) {
      const t = m.top[cy * m.W + cx];
      if (!Number.isFinite(t)) continue;
      const y = m.y0 + (cy + 0.5) * m.cell;
      if (y < yLo) yLo = y; if (y > yHi) yHi = y;
      zs += (t + m.bot[cy * m.W + cx]) * 0.5; n++;
    }
    if (!n) continue;
    const z = zs / n;
    out.push({ local: { x, y: yHi }, z, side: 1, nazwa: `burta-l-${k}` });
    out.push({ local: { x, y: yLo }, z, side: -1, nazwa: `burta-p-${k}` });
  }
  return out;
}
