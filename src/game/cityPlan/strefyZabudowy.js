// Plan miasta — STREFY ZABUDOWY z prawdziwej geometrii: teren każdego bloku (prostokąt między liniami siatki gęstej,
// tam gdzie stoją płyty kwartałów) minus korytarze dróg w ich szerokości, koła węzłów wielopoziomowych, plac, pola
// celów, rzeka, pas nabrzeży za drogą nabrzeżną, działki i parki — przecięty obrysem miasta. Pole przecięte łukiem,
// okręgiem, elipsą albo skosem zostaje strefą NIEREGULARNĄ (dotąd wypadało z zabudowy albo dostawało bruk).
// Strefa to DANE (kształt JSON z `ksztalty.js`) — wypełnia ją `zabudujStrefe` (`zabudowaStrefy.js`), jedna strefa
// niezależnie od innych; to także fundament pod city builder (strefa narysowana przez gracza).
// Czysty JS (przeglądarka i Node), bez three, DOM i Math.random.
import { prostokat, kolo, elipsa, wielokat, pas, czesc, suma, roznica, ramkaKsztaltu } from './ksztalty.js';
import { osiePlanu, prostokatDzialki } from './zapytaniaPlanu.js';
import { UZYCIA } from './planMiasta.js';
import { KLASY_DROG } from './grafDrog.js';
import { KWARTAL, NABRZEZE, OCZKO } from './siatkaMiasta.js';
/** Zapasy korytarzy [m]: od pola celu, od rzeki, połowa pomostu estakady autostrady (pod nią nie ma zabudowy). */
export const ZAPASY_STREF = Object.freeze({ cel: 6, rzeka: 8, estakada: 25 });

/**
 * Strefy zabudowy planu: `[{ id, blok: [a, b], ksztalt, regularna, siatka: { u, oczka: [[x, y]…], kwartal }, ciete:
 * [[x, y]…] (środki oczek przeciętych drogą — reszta strefy do zabudowy po krawędzi leży w ich komórkach), dzielnica,
 * strefa }]` — jedna strefa na blok z lądem pod zabudowę (może mieć kilka rozłącznych kawałków, np. blok przecięty
 * przekątną). `regularna` — pełny prostokąt bloku bez cięć (wypełnienie = kwartały oczek jak dotąd).
 */
/** Odległość odcinka (u0, v0)–(u1, v1) od prostokąta [−hx, hx] × [−hy, hy] (0, gdy go przecina). */
function odlOdcinkaOdProstokata(u0, v0, u1, v1, hx, hy) {
  let t0 = 0, t1 = 1;
  const du = u1 - u0, dv = v1 - v0;
  const kl = (p, q) => {
    if (Math.abs(p) < 1e-12) return q >= 0;
    const r = q / p;
    if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; }
    return true;
  };
  if (kl(-du, u0 + hx) && kl(du, hx - u0) && kl(-dv, v0 + hy) && kl(dv, hy - v0) && t0 <= t1) return 0;
  const dP = (pu, pv) => Math.hypot(Math.max(0, Math.abs(pu) - hx), Math.max(0, Math.abs(pv) - hy));
  const dS = (px, py) => {
    const L2 = du * du + dv * dv || 1, t = Math.max(0, Math.min(1, ((px - u0) * du + (py - v0) * dv) / L2));
    return Math.hypot(px - u0 - du * t, py - v0 - dv * t);
  };
  return Math.min(dP(u0, v0), dP(u1, v1), dS(hx, hy), dS(-hx, hy), dS(-hx, -hy), dS(hx, -hy));
}

export function strefyZabudowy(plan) {
  // (UZYCIA z planMiasta — import w obie strony: odczyt dopiero przy wywołaniu)
  const U_ = Object.fromEntries(UZYCIA.map((n, k) => [n, k]));
  const o = osiePlanu(plan);
  const [ux, uy] = plan.siatka.u, [vx, vy] = plan.siatka.v;
  const obrot = Math.atan2(uy, ux);
  const { N, W, uzycie, dzielnica, strefa: strefaR, dzialka } = plan.oczka;
  const idx = (i, j) => (i < -N || i > N || j < -N || j > N ? -1 : (i + N) * W + (j + N));
  const zUV = (a, b) => [a * ux + b * vx, a * uy + b * vy];
  const HU = KWARTAL.dl / 2, HV = KWARTAL.gl / 2;

  // — przeszkody (kształty) z ramkami do szybkiego wyboru przy bloku
  const przeszkody = [];
  const dodaj = (k, odc = null) => przeszkody.push({ k, r: ramkaKsztaltu(k), odc });
  const { wezly, krawedzie } = plan.drogi;
  for (const e of krawedzie) {
    const A = wezly[e.a], B = wezly[e.b];
    const pol = e.klasa === 'autostrada' ? ZAPASY_STREF.estakada : (e.szer || KLASY_DROG[e.klasa].szer) / 2;
    dodaj(pas([[A.x, A.y], [B.x, B.y]], pol), { ax: A.x, ay: A.y, bx: B.x, by: B.y, pol });
  }
  for (const w of plan.wezly) dodaj(kolo(w.x, w.y, w.r));
  // wyspy rond (pierścień to krawędzie grafu)
  for (const r of plan.ronda || []) dodaj(elipsa(r.x, r.y, r.obrot, r.a, r.b));
  for (const c of plan.cele) dodaj(kolo(c.x, c.y, c.r + ZAPASY_STREF.cel));
  dodaj(kolo(plan.plac.x, plan.plac.y, plan.plac.rDrogi));
  if (plan.rzeka) dodaj(pas(plan.rzeka.punkty, plan.rzeka.szer / 2 + ZAPASY_STREF.rzeka));
  for (const d of plan.dzialki) {
    if (d.rodzaj === 'wezel') continue;
    const [u0, u1, v0, v1] = prostokatDzialki(plan, d, false);
    const [x, y] = zUV((u0 + u1) / 2, (v0 + v1) / 2);
    dodaj(prostokat(x, y, obrot, u1 - u0, v1 - v0));
  }
  // morze i pas nabrzeży: półpłaszczyzna za osią drogi nabrzeżnej (jej korytarz to krawędź grafu) — do bloku tylko,
  // gdy któryś jego narożnik leży za tą osią
  let morze = null;
  if (plan.brzeg.morze && Number.isFinite(plan.brzeg.d)) {
    const [sx, sy] = plan.brzeg.s, tx = -sy, ty = sx;
    const d = plan.brzeg.d - NABRZEZE.gl - KLASY_DROG.aleja.szer / 2 - 4;
    const L = plan.R * 3;
    morze = { s: [sx, sy], d, k: wielokat([[sx * d - tx * L, sy * d - ty * L], [sx * d + tx * L, sy * d + ty * L],
      [sx * (d + L) + tx * L, sy * (d + L) + ty * L], [sx * (d + L) - tx * L, sy * (d + L) - ty * L]]) };
  }
  const promienObrysu = (x, y) => {
    let t = Math.atan2(y, x) / (Math.PI * 2);
    t = (t - Math.floor(t)) * 64;
    const k0 = Math.floor(t) % 64, k1 = (k0 + 1) % 64, fr = t - Math.floor(t);
    return plan.obrys[k0] * (1 - fr) + plan.obrys[k1] * fr;
  };
  const obrysMiasta = wielokat(plan.obrys.map((r, k) => [Math.cos((k / 64) * Math.PI * 2) * r, Math.sin((k / 64) * Math.PI * 2) * r]));

  const wynik = [];
  const AB = Math.ceil(N / 3) + 1;
  for (let a = -AB; a <= AB; a++) for (let b = -AB; b <= AB; b++) {
    // oczka bloku: ląd pod zabudowę (zabudowa albo oczko przecięte drogą — klin) i środki oczek zabudowy
    let lad = 0, ciete = 0, dz = -1, st = 0;
    const oczka = [], cieteOczka = [];
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      const i = 3 * a + di, j = 3 * b + dj, k = idx(i, j);
      const u = k < 0 ? U_.poza : uzycie[k];
      if (u === U_.zabudowa) { lad++; oczka.push(zUV(o.u.m(i), o.v.m(j))); if (dz < 0) { dz = dzielnica[k]; st = strefaR[k]; } }
      else if (u !== U_.dzialka && u !== U_.poza) {
        // oczko bez kwartału: przecięte drogą, przy polu celu, w pasie brzegu, przy rzece albo w placu — jego komórka
        // idzie do zabudowy po krawędzi (korytarze, pola, woda i plac są już wycięte z kształtu); skraj miasta za
        // obrysem (`poza`) — nie
        lad++;
        ciete++;
        cieteOczka.push(zUV(o.u.m(i), o.v.m(j)));
      }
    }
    if (!lad) continue;
    const u0 = o.u.m(3 * a - 1) - HU, u1 = o.u.m(3 * a + 1) + HU, v0 = o.v.m(3 * b - 1) - HV, v1 = o.v.m(3 * b + 1) + HV;
    const [cx, cy] = zUV((u0 + u1) / 2, (v0 + v1) / 2);
    const blok = prostokat(cx, cy, obrot, u1 - u0, v1 - v0);
    // regularna: każde oczko bloku to zabudowa albo działka (kwartały oczek, działki i parki — wypełnienie = siatka jak
    // dotąd); drogi na liniach bloku tylko go dotykają
    const regularna = ciete === 0;
    let ksztalt = blok;
    if (!regularna) {
      const rb = ramkaKsztaltu(blok);
      // korytarz drogi bierze się do kształtu tylko, gdy wchodzi w teren bloku (drogi na liniach bloku go tylko dotykają)
      const hu = (u1 - u0) / 2 - 0.5, hv = (v1 - v0) / 2 - 0.5;
      const lok = (x, y) => [(x - cx) * ux + (y - cy) * uy, (x - cx) * vx + (y - cy) * vy];
      const tnace = przeszkody.filter(({ r, odc }) => {
        if (!(r.x1 > rb.x0 && r.x0 < rb.x1 && r.y1 > rb.y0 && r.y0 < rb.y1)) return false;
        if (!odc) return true;
        const [au, av] = lok(odc.ax, odc.ay), [bu, bv] = lok(odc.bx, odc.by);
        return odlOdcinkaOdProstokata(au, av, bu, bv, hu, hv) < odc.pol;
      }).map(({ k }) => k);
      // obrys miasta (64-kąt) i morze tylko przy bloku, który ich dotyka — odległość od wielokąta jest kosztowna
      const rogi = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([a2, b2]) => zUV(a2, b2));
      const przyObrysie = rogi.some(([x, y]) => Math.hypot(x, y) > promienObrysu(x, y) - 1);
      if (morze && rogi.some(([x, y]) => x * morze.s[0] + y * morze.s[1] > morze.d - 1)) tnace.push(morze.k);
      ksztalt = roznica(przyObrysie ? czesc(blok, obrysMiasta) : blok, ...tnace);
    }
    if (dz < 0) {
      // blok bez oczka zabudowy (same kliny): dzielnica i strefa z najbliższego oczka z dzielnicą
      for (let di = -1; di <= 1 && dz < 0; di++) for (let dj = -1; dj <= 1 && dz < 0; dj++) {
        const k = idx(3 * a + di, 3 * b + dj);
        if (k >= 0 && dzielnica[k] >= 0) { dz = dzielnica[k]; st = strefaR[k]; }
      }
    }
    // reszta: część strefy w komórkach oczek bez kwartału (oczka zabudowy zajmuje siatka) — mała ramka, jeden obiekt
    // kształtu dla układu brył i warstwy gruntu (wspólna pamięć obrysu)
    const reszta = regularna ? null : czesc(ksztalt, suma(...cieteOczka.map(([x, y]) => prostokat(x, y, obrot, OCZKO[0], OCZKO[1]))));
    wynik.push({
      id: `${a},${b}`, blok: [a, b], ksztalt, reszta, regularna, dzielnica: dz, strefa: st,
      siatka: { u: [ux, uy], oczka, kwartal: [KWARTAL.dl, KWARTAL.gl] }, ciete: cieteOczka
    });
  }
  return wynik;
}
