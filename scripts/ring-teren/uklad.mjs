// UKŁAD LĄDU TERRA NOVY: gdzie góry, morza i jeziora. Czyta go wypiek (`wypiek.mjs`), gra dostaje gotową mapę.
// s [km] rośnie od R01 z ruchem w kanale, d [km] od dolnej krawędzi (0) ku portowi (145,67).
// Poza odcinkiem wzorcowym rządzi układ B (`src/game/ringSzeroki/krainy.js`): pasma gór w poprzek, dwa oceany, wyżyna i pojezierza.
import { ARCHIPELAGI, MORZA, PASMA_W_POPRZEK, PASMA_WZDLUZ, POJEZIERZA, WYZYNA } from '../../src/game/ringSzeroki/krainy.js';
import { udzialMiasta } from '../../src/game/ringSzeroki/miasta.js';
import { PRZELECZ, POWROT, S_RONDA, Z_RONDA, DOL } from '../../src/game/ringSzeroki/wymiary.js';

export const R = 6721000, OBWOD = 2 * Math.PI * R, SZER = 145670, POZIOM_MORZA = 60;
export const ZIARNO = 20261213;
/** Odcinek wzorcowy: od, do i szerokość przejścia w dawny układ [km]. */
export const WZOR = { od: 4600, do: 5150, brzeg: 40 };

const gladko = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

function los(i, j, sol) {
  let k = Math.imul(i, 1597334677) ^ Math.imul(j, 3812015801) ^ Math.imul(sol, 0x9e3779b1);
  k = Math.imul(k ^ (k >>> 16), 0x7feb352d);
  k = Math.imul(k ^ (k >>> 15), 0x846ca68b);
  return ((k ^ (k >>> 16)) >>> 0) / 4294967296;
}
/** Szum gradientowy −1…1, okres = cały obwód. `kom` — bok komórki [km]. */
export function szum(s, d, kom, sol) {
  const n = Math.round(OBWOD / 1000 / kom), x = s / (OBWOD / 1000) * n, y = d / kom;
  const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j;
  const g = (p, q) => { const f = 2 * Math.PI * los(((i + p) % n + n) % n, j + q, sol); return Math.cos(f) * (a - p) + Math.sin(f) * (b - q); };
  const u = a * a * a * (a * (a * 6 - 15) + 10), v = b * b * b * (b * (b * 6 - 15) + 10);
  return 1.5 * mix(mix(g(0, 0), g(1, 0), u), mix(g(0, 1), g(1, 1), u), v);
}
const fbm = (s, d, kom, sol, n = 4) => { let w = 0, a = .55; for (let k = 0; k < n; k++) { w += a * szum(s, d, kom / 2 ** k, sol + k); a *= .5; } return w; };

/** Udział odcinka wzorcowego. */
export const wzor = (s) => gladko(WZOR.od - WZOR.brzeg, WZOR.od, s) * (1 - gladko(WZOR.do, WZOR.do + WZOR.brzeg, s));

// Odległość od brzegu plamy eliptycznej [km], dodatnia w środku. Brzeg gną trzy skale szumu.
function plama(s, d, o) {
  const c = Math.cos(o.skos ?? 0), q = Math.sin(o.skos ?? 0), x = (s - o.s) * c + (d - o.d) * q, y = (d - o.d) * c - (s - o.s) * q;
  const p = o.potega ?? 2, r = Math.pow(Math.pow(Math.abs(x) / o.rs, p) + Math.pow(Math.abs(y) / o.rd, p), 1 / p);
  const k = o.kom ?? 26;
  let w = 0, a = 1; for (let q = 0; q < 6; q++) { w += a * szum(s, d, k / 2 ** q, 311 + q); a *= .58; }
  return (1 - r) * Math.min(o.rs, o.rd) + (o.brzeg ?? 5) * w;
}

export const MORZE_WZORCOWE = { s: 5030, d: 76, rs: 88, rd: 55, potega: 2.7, brzeg: 17, kom: 46 };
export const JEZIORO_WZORCOWE = { s: 4838, d: 106, rs: 34, rd: 14, skos: -.22, brzeg: 8, kom: 22 };
/** Kraina jezior dookoła ronda: miasta tu nie ma, więc widok z łącznic robi sam krajobraz. */
const JEZIORA_RONDA = [
  { s: 2093, d: 104, rs: 34, rd: 15, skos: -.35, brzeg: 9, kom: 24 }, { s: 1976, d: 88, rs: 21, rd: 11, skos: .5, brzeg: 7, kom: 19 }, { s: 2168, d: 58, rs: 27, rd: 12, skos: .3, brzeg: 8, kom: 21 },
  { s: 1903, d: 47, rs: 15, rd: 9, skos: -.6, brzeg: 5, kom: 15 }, { s: 2297, d: 92, rs: 40, rd: 13, skos: -.15, brzeg: 9, kom: 26 }
];
const WYSPY = [
  { s: 4990, d: 101, rs: 11, rd: 6, skos: .5, brzeg: 5, kom: 12 }, { s: 5014, d: 40, rs: 16, rd: 8, skos: -.4, brzeg: 6, kom: 14 },
  { s: 5048, d: 95, rs: 6, rd: 4.5, brzeg: 3.4, kom: 8 }, { s: 5074, d: 52, rs: 10, rd: 5.5, skos: .9, brzeg: 4.5, kom: 11 }, { s: 5033, d: 64, rs: 4, rd: 3, brzeg: 2.4, kom: 6 }
];

/**
 * Woda w punkcie: poziom lustra [m] albo NaN na lądzie. `koniec` — tu kończą się rzeki, `przeplywowe` — jezioro z odpływem:
 * jego lustro wyznacza najniższe miejsce brzegu (`mapa.mjs`).
 * Zwraca też `w` — jak daleko w głąb wody [km], ujemne na lądzie.
 */
export function woda(s, d, out) {
  const z = wzor(s);
  out.poziom = NaN; out.koniec = out.przeplywowe = false; out.w = -99;
  if (z > .5) {
    let m = plama(s, d, MORZE_WZORCOWE);
    for (const o of WYSPY) m = Math.min(m, -plama(s, d, o) - .3);
    const j = plama(s, d, JEZIORO_WZORCOWE);
    out.w = Math.max(m, j);
    if (m > 0) { out.poziom = POZIOM_MORZA; out.koniec = true; }
    else if (j > 0) { out.przeplywowe = true; }
    return out;
  }
  const miasto = udzialMiasta(s + 9 * szum(s, d, 24, 451) + 4 * szum(s, d, 9, 452), OBWOD / 1000), doRonda = Math.sqrt((s - S_RONDA / 1000) ** 2 + (d - (Z_RONDA - DOL) / 1000) ** 2);
  // Morza: brzeg gną trzy skale szumu, a linia brzegu nie idzie prosto w poprzek obręczy.
  let m = -99;
  for (const o of MORZA) {
    if (s < o.od - 160 || s > o.do + 160) continue;
    const luk = 26 * szum(s, d, 210, 461) + 34 * szum(0, d, 60, 462 + o.od), x = Math.min(s - o.od, o.do - s) * .55 + luk + 15 * szum(s, d, 46, 463) + 6 * szum(s, d, 17, 464) + 2.4 * szum(s, d, 7, 465);
    const wal = Math.min(d - 1.5, 144 - d) + .5 * szum(s, d, 6, 466), y = o.caly ? wal : Math.min(wal, Math.min(d - o.a, o.b - d) * 1.1 + 11 * szum(s, d, 46, 463) + 6 * szum(s, d, 17, 464) + 2.4 * szum(s, d, 7, 465));
    m = Math.max(m, Math.min(x, y));
  }
  if (m > 0) for (const [a, b] of ARCHIPELAGI) {
    if (s < a || s > b) continue;
    const w = gladko(a, a + 180, s) * (1 - gladko(b - 180, b, s));
    m = Math.min(m, 9 * (1 - w) - wyspy(s, d) * w + 60 * (1 - w));
  }
  let j = -99;
  for (const [a, b] of POJEZIERZA) if (s > a - 60 && s < b + 60) { const w = gladko(a - 60, a + 60, s) * (1 - gladko(b - 60, b + 60, s)); j = Math.max(j, 24 * (szum(s, d, 38, 471) + .55 * szum(s, d, 15, 472) + .25 * szum(s, d, 6, 473) - .42) - 30 * (1 - w)); }
  j = Math.min(j, d - 14 + 4 * szum(s, d, 9, 474), 131 - d + 4 * szum(s, d, 9, 474));      // jeziora trzymają się z dala od krawędzi
  // Pojedyncze jeziora na nizinie: rzadko i bez rytmu.
  const samotne = 26 * (szum(s, d, 64, 475) + .5 * szum(s, d, 23, 476) + .25 * szum(s, d, 9, 477) - .86);
  j = Math.max(j, Math.min(samotne, d - 18, 128 - d));
  if (s > 1800 && s < 2400) for (const o of JEZIORA_RONDA) j = Math.max(j, plama(s, d, o));
  if (j > -5 && Math.abs(d - 75) < 24) j -= 40 * rdzenPasma(s, d, RP).rdzen;      // nad tunelem nie ma jezior
  out.w = Math.max(m, j) - 40 * miasto - 40 * (1 - gladko(24, 32, doRonda)) - 40 * gladko(.1, .5, z);
  if (out.w > 0) { out.poziom = POZIOM_MORZA; out.koniec = true; out.morze = m > j; }
  return out;
}
/** Wyspy archipelagu: grzbiety podmorskich pasm, dodatnie nad wodą [km w głąb lądu]. */
function wyspy(s, d) {
  const g = 1 - Math.abs(szum(s, d, 70, 481)) * 2.1, k = szum(s, d, 31, 482) + .5 * szum(s, d, 13, 483) + .25 * szum(s, d, 5.5, 484);
  return 17 * (g * .62 + k * .72 - .64);
}

const RP = {};
/** Jak głęboko w paśmie gór leży miejsce na torze: 1 w skalnym rdzeniu, który tor przebija tunelem, 0 na przedpolu. Zwraca też wysokość pasma. */
export function rdzenPasma(s, d, out) {
  out.rdzen = out.h = 0;
  for (const [a, w, h] of PASMA_W_POPRZEK) {
    let x = s - a; x -= Math.round(x / (OBWOD / 1000)) * (OBWOD / 1000); if (Math.abs(x) > w * 2.4) continue;
    const r = 1 - gladko(w * .46, w * .46 + 13, Math.abs(x - (d - 73) * 1.25 - 52 * szum(s, d, 170, 491)));
    if (r > out.rdzen) { out.rdzen = r; out.h = h; }
  }
  return out;
}

/** Wypiętrzanie: `ks` — stromość potoku przy zlewni 1 km² (góry ok. 0,6; nizina 0,01), `twarda` — odporność skały. */
export function wypietrzanie(s, d, out) {
  const z = wzor(s), S = s * 1000;
  // Odnoga przechodzi 4,2 km nad zerem lądu. Powrót przesuwa się na km 2470,6, więc niski pas obejmuje oba miejsca.
  const odl = Math.min(Math.abs(S - PRZELECZ), Math.max(0, Math.abs(S - POWROT - 5300) - 5300));
  const przelecz = 1 - gladko(21000, 33000, odl);
  const fala = fbm(s, d, 60, 21, 4), drobna = fbm(s, d, 17, 57, 4);
  // Na wzorcu masyw przy dolnej krawędzi z przedpolem, przed morzem wąskie pasmo.
  const masyw = z * gladko(4590, 4668, s) * (1 - gladko(4862, 4925, s));
  const szer = mix(23, 41, masyw) + fala * mix(9, 11, masyw) + drobna * 4;
  let g = 1 - gladko(szer - mix(9, 15, masyw), szer + mix(4, 6, masyw), d);
  g *= Math.min(1, z * 1.6);      // poza wzorcem przy krawędzi zostają tylko niskie wzgórza
  // Układ B: pasma w poprzek, lekko skośne i pogięte, z odnogami; pasma wzdłuż krawędzi; osobno wyspy.
  let gb = 0;
  for (const [a, w, h] of PASMA_W_POPRZEK) {
    let x = s - a; x -= Math.round(x / (OBWOD / 1000)) * (OBWOD / 1000); if (Math.abs(x) > w * 2.4) continue;
    const q = Math.abs(x - (d - 73) * 1.25 - 52 * szum(s, d, 170, 491)) + 34 * szum(s, d, 62, 492) + 15 * szum(s, d, 24, 493);
    gb = Math.max(gb, h * (1 - gladko(w * .42, w, q)));
  }
  for (const [a, b, c, w, h] of PASMA_WZDLUZ) gb = Math.max(gb, h * gladko(a - 40, a + 90, s + 60 * fala) * (1 - gladko(b - 90, b + 40, s + 60 * fala)) * (1 - gladko(w * .45, w, Math.abs(d - c) + 9 * fala + 5 * drobna)));
  gb *= 1 - z;
  const brzegowe = (1 - z) * (1 - gladko(8 + 5 * fala, 19 + 7 * fala, d)) * .30;
  g = Math.max(g, gb) * (1 - przelecz);
  // Od strony portu niższe wzgórza, na wzorcu osobne pasmo naprzeciw masywu.
  const port = 145.7 - d;
  const wzg = 1 - gladko(7, 15 + 4 * fala, port);
  const drugie = z * gladko(4655, 4690, s) * (1 - gladko(4770, 4806, s)) * (1 - gladko(17, 29 + 7 * fala, port));
  // Pogórze i samotne garby na nizinie, tam gdzie dawniej.
  const garby = Math.max(0, fbm(s, d, 48, 91, 4) - .16) * (1 - .8 * z);
  const dx = S - S_RONDA, dy = d * 1000 + DOL - Z_RONDA, plac = 1 - gladko(17000, 25000, Math.sqrt(dx * dx + dy * dy));
  let ks = .013 + .012 * Math.max(0, fala + .3);
  ks = mix(ks, .16, Math.min(1, garby * 2.2) * (1 - plac));
  const uRonda = gladko(1830, 1890, s) * (1 - gladko(2390, 2450, s)) * (1 - plac) * (1 - przelecz);      // lesiste wzgórza nad jeziorami
  ks = mix(ks, .30, uRonda * gladko(.04, .42, fala + .35 * drobna));
  ks = mix(ks, .15, wzg * .8);
  ks = mix(ks, .20, brzegowe * (1 - przelecz));
  const sw = s + 110 * fala + 40 * drobna, wyz = gladko(WYZYNA[0] - 90, WYZYNA[0] + 110, sw) * (1 - gladko(WYZYNA[1] - 110, WYZYNA[1] + 90, sw));
  ks = mix(ks, .052 + .030 * Math.max(0, fala), wyz);
  if (z < .5) for (const [a, b] of ARCHIPELAGI) if (s > a && s < b) { const w = wyspy(s, d); if (w > -.5) ks = Math.max(ks, .40 * gladko(-.3, 4.5, w) * gladko(a, a + 180, s) * (1 - gladko(b - 180, b, s))); }
  ks = mix(ks, .33, drugie);
  if (z > .5) ks = mix(ks, .004, gladko(-3, 2, plama(s, d, JEZIORO_WZORCOWE)));      // niecka jeziora
  const przedpole = masyw * (1 - gladko(szer + 2, szer + 20, d)) * (1 - g);
  ks = mix(ks, .09, przedpole * .8);
  // Wielkie grupy szczytów co 50–90 km, między nimi niższe siodła. Na wzorcu masyw ma dwa pasma: główne przy krawędzi
  // i niższe od strony niziny, a między nimi podłużną dolinę, z której rzeki wychodzą przełomami.
  const grupy = 1 + .55 * szum(s, 0, 74, 171) + .25 * szum(s, 0, 31, 172);
  const osDoliny = 25 + 7 * fala + 5 * drobna + 3.5 * szum(s, 0, 23, 173), podluzna = masyw * Math.exp(-(((d - osDoliny) / 3) ** 2)), przednie = masyw * gladko(osDoliny + 2, osDoliny + 6, d);
  const szczyty = mix(.60, .77, masyw) * (1 + .5 * drobna) * (1 + .25 * Math.exp(-(((d - mix(8, 12, masyw)) / 8) ** 2))) * mix(Math.max(.55, Math.min(1.5, grupy)), 1, masyw * .5);
  ks = mix(ks, szczyty * (1 - .82 * podluzna) * (1 - .28 * przednie), g);
  if (z > .5) for (const o of WYSPY) { const w = plama(s, d, o); if (w > -.6) ks = Math.max(ks, .42 * gladko(-.4, 3, w)); }
  // Pod miastem równina z łagodnymi garbami, do kilkuset metrów.
  const miasto = udzialMiasta(s, OBWOD / 1000);
  ks = mix(ks, .0075 + .004 * Math.max(0, drobna + .3), miasto);
  g *= 1 - miasto;
  out.ks = Math.max(.006, ks * (1 - .85 * plac));
  out.miasto = miasto; out.gory = g; out.wyzyna = wyz; out.wzor = z; out.plac = plac; out.przelecz = przelecz; out.masyw = masyw;
  out.twarda = Math.exp(.9 * fbm(s, d, 9, 133, 3));
  return out;
}
