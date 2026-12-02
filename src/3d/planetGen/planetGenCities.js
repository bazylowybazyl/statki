// src/3d/planetGen/planetGenCities.js
//
// MIASTA planety generatora: MIEJSCA z ziarna planety i z danych, które wypiek zostawił na CPU (`baked.drainage`:
// drzewo rzek, odległość od morza, wysokość, klimat). Miasto to jawny obiekt (kierunek, promień, strona morza), nie
// skutek szumu: program wie, gdzie jest (kadr dema, później cel ostrzału z orbity i desantu), a grafy wypieku
// (planetGenSolid.tsl.js) dostają listę w uniformach i rysują zabudowę w tych miejscach na każdym poziomie zbliżenia.
//
// Gdzie stają miasta: przy UJŚCIACH RZEK (im większa rzeka, tym chętniej) i na WYBRZEŻU (zatoka: część koła wokół
// miejsca to morze), w klimacie bez mrozu, nisko i na płaskim. Kilka na planetę, daleko od siebie; pierwsze na liście
// to stolica (największa). `hero` — kierunek, przy którym ma stanąć stolica (demo: miejsce startowe).
//
// Losowanie: wartości miasta (rozmiar, kierunek siatki ulic, ziarno) to hasze (ziarno planety, cel „miasta”, komórka
// siatki spływu) — osobny strumień, więc reszta planety z ziarna zostaje ta sama, a miasto w danym miejscu jest takie
// samo niezależnie od tego, które inne miejsca zostały wybrane. Moduł czysty (bez three, bez Math.random — zasada
// żelazna 9).
import { hashString, mix32 } from './planetGenRng.js';
import { DRAIN_SEA_K, riverMouths } from './planetGenDrainage.js';
import { PLACE_T, PLACE_M, decodeClimate, dirToUv, uvToDir } from './planetGenPlace.js';

/** Najwięcej miast na planecie (tyle rekordów mają uniformy grafów wypieku). */
export const CITY_MAX = 8;
/** Promień zabudowy [km]: stolica (miasto bohater) i pozostałe miasta. */
export const CITY_RADIUS_KM = Object.freeze({ capital: [18, 22], city: [5, 12.5] });
/** Najmniejsza odległość kątowa między miastami [rad] (~700 km na planecie 6000 km). */
export const CITY_SEPARATION = 0.12;
/** Miasto bohater: najlepsze miejsce w tym promieniu od wskazanego kierunku [km] (ma zostać w okolicy, nie na drugim końcu kontynentu). */
export const CITY_HERO_KM = 150;
/** Ujście rzeki jako kandydat: przepływ od tylu komórek siatki spływu (rzeka widoczna jako woda — pole rysuje ją od 14). */
export const CITY_MOUTH_FLOW = 30;
/**
 * STYLE miast (numer = pozycja; rysuje je planetGenCity.tsl.js): 'ziemski' — współczesne miasto ziemskie, 'neon' —
 * megamiasto przyszłości (wieże, arkologie; światła zwykłe z akcentami neonów), 'monument' — stolica o jednej siatce ulic z bulwarami,
 * jasny kamień, zimne światło. Styl należy do miasta (rekord `style`) i wynika z FRAKCJI, która nim włada.
 */
export const CITY_STYLES = Object.freeze(['ziemski', 'neon', 'monument']);
/** Styl miasta frakcji gry (`src/data/factions.js`); frakcja spoza tabeli — `CITY_STYLE_DEFAULT`. */
export const CITY_STYLE_BY_FACTION = Object.freeze({
  terra_nova: 'monument', mars: 'neon', inner_consortium: 'neon', outer_consortium: 'neon', belt_union: 'ziemski', pirates: 'ziemski'
});
export const CITY_STYLE_DEFAULT = 'neon';
export const cityStyleFor = (factionId) => CITY_STYLE_BY_FACTION[factionId] || CITY_STYLE_DEFAULT;
/** Miasta tylko do tej szerokości geograficznej [°]. */
export const CITY_LAT_MAX = 62;

const round = (v, n) => Math.round(v * 10 ** n) / 10 ** n;
const smooth = (lo, hi, x) => { const t = Math.min(1, Math.max(0, (x - lo) / (hi - lo))); return t * t * (3 - 2 * t); };
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Wschód i północ w punkcie `p` (jednostkowy; jak w materiałach: wschód = Y × p, północ = p × wschód). */
export function tangentFrame(p) {
  let ex = p[2]; let ez = -p[0];
  const l = Math.sqrt(ex * ex + ez * ez);
  if (l < 1e-9) { ex = 1; ez = 0; } else { ex /= l; ez /= l; }
  // n = p × e, e = (ex, 0, ez)
  return { e: [ex, 0, ez], n: [p[1] * ez, p[2] * ex - p[0] * ez, -p[1] * ex] };
}

/**
 * Kandydaci na miejsca miast (od najlepszego w kolejności wyboru): ujścia rzek i komórki wybrzeża z oceną miejsca.
 * Wynik: { cands: [{ x, y, i (komórka siatki spływu), kind, flowKm2, lat [rad], score, rank, frac (udział lądu
 * w otoczeniu), sea ([wschód, północ] ku morzu), dir0 }], h01(i, k) — hasz 0…1 komórki (strumień „miasta”) }.
 */
export function cityCandidates(baked) {
  const d = baked.drainage;
  const spec = baked.spec;
  const W = d.width;
  const H = d.height;
  const data = d.data;
  const rKm = spec.rKm;
  const cellKm = Math.PI * rKm / H;
  const salt = mix32(spec.seed >>> 0, hashString(`${spec.type}:miasta`));
  const h01 = (i, k) => mix32(mix32(salt, i + 1), k + 1) / 4294967296;
  const wrap = (x) => ((x % W) + W) % W;
  const isLand = (x, y) => { const o = (y * W + wrap(x)) * 4; return data[o] !== 0 || data[o + 1] !== 0; };
  const cosAt = (y) => Math.max(0.05, Math.cos(((y + 0.5) / H - 0.5) * Math.PI));
  const latMax = CITY_LAT_MAX * Math.PI / 180;
  // otoczenie miejsca: koło ~30 km (nie mniej niż 2 komórki siatki)
  const Rc = Math.max(2, Math.round(30 / cellKm));

  const site = (x, y, flow, kind) => {
    const lat = ((y + 0.5) / H - 0.5) * Math.PI;
    if (Math.abs(lat) > latMax || !isLand(x, y)) return null;
    const c = cosAt(y);
    const rx = Math.min(W >> 1, Math.ceil(Rc / c));
    let land = 0; let sea = 0; let sumH = 0; let sx = 0; let sy = 0;
    for (let dy = -Rc; dy <= Rc; dy++) {
      const yy = y + dy;
      if (yy < 0 || yy >= H) continue;
      for (let dx = -rx; dx <= rx; dx++) {
        const ex = dx * c;
        if (ex * ex + dy * dy > Rc * Rc) continue;
        if (isLand(x + dx, yy)) { land++; sumH += d.heightM[yy * W + wrap(x + dx)]; } else { sea++; sx += ex; sy += dy; }
      }
    }
    const frac = land / (land + sea);
    if (sea === 0 || frac < 0.3) return null;
    const i = y * W + x;
    const T = decodeClimate(d.temp[i], PLACE_T);
    const M = decodeClimate(d.moist[i], PLACE_M);
    const climate = smooth(0.2, 0.36, T);                    // bez miast w tundrze i na lodzie
    if (climate <= 0) return null;
    const coast = Math.max(0, 1 - Math.abs(frac - 0.62) * 1.7);   // zatoka: ~⅓ koła to morze
    const flat = 1 - smooth(120, 600, sumH / land);
    const flowKm2 = flow * cellKm * cellKm;
    const river = Math.min(1, Math.log2(1 + flowKm2 / 2000) / 8.5);
    // sucho bez rzeki — gorzej (miasto w pustyni stoi nad rzeką)
    const dry = 1 - 0.45 * (1 - smooth(0.15, 0.3, M)) * (1 - river);
    // (ujście rzeki, także małej, chętniej niż gołe wybrzeże: rzeka w mieście to mosty, nabrzeża i port w ujściu)
    const score = ((kind === 'ujscie' ? 0.68 : 0.55) + 0.32 * river) * climate * coast * flat * dry;
    if (!(score > 0)) return null;
    const sl = Math.sqrt(sx * sx + sy * sy) || 1;
    return { x, y, i, kind, flowKm2, lat, score, frac, sea: [sx / sl, sy / sl], dir0: uvToDir((x + 0.5) / W, (y + 0.5) / H) };
  };

  // ── kandydaci: ujścia rzek ──
  const seen = new Set();
  const cands = [];
  const push = (s) => { if (s && !seen.has(s.i)) { seen.add(s.i); cands.push(s); } };
  for (const m of riverMouths(d, CITY_MOUTH_FLOW, 1e6)) push(site(m.x, m.y, m.flow, 'ujscie'));
  // ── kandydaci: wybrzeże — w każdym bloku ~60 km komórka lądu przy morzu najbliższa środka bloku ──
  const S = Math.max(2, Math.round(60 / cellKm));
  const y0 = Math.max(0, Math.floor((0.5 - CITY_LAT_MAX / 180) * H));
  const y1 = Math.min(H, Math.ceil((0.5 + CITY_LAT_MAX / 180) * H));
  const near = DRAIN_SEA_K * 1.5;
  for (let by = y0; by < y1; by += S) {
    const Sx = Math.min(W, Math.max(S, Math.round(S / cosAt(Math.min(H - 1, by + (S >> 1))))));
    for (let bx = 0; bx < W; bx += Sx) {
      let best = -1; let bd = 1e9;
      for (let y = by; y < Math.min(y1, by + S); y++) {
        for (let x = bx; x < Math.min(W, bx + Sx); x++) {
          const o = (y * W + x) * 4;
          if ((data[o] === 0 && data[o + 1] === 0) || data[o + 2] > near) continue;
          const ddx = (x - bx - Sx * 0.5) * (S / Sx);
          const ddy = y - by - S * 0.5;
          const dd = ddx * ddx + ddy * ddy;
          if (dd < bd) { bd = dd; best = y * W + x; }
        }
      }
      if (best >= 0) push(site(best % W, Math.floor(best / W), 0, 'wybrzeze'));
    }
  }
  // kolejność wyboru: ocena × rozrzut z haszu komórki (nie zawsze te same „najlepsze” ujścia)
  for (const c of cands) c.rank = c.score * (0.8 + 0.4 * h01(c.i, 0));
  cands.sort((a, b) => b.rank - a.rank || a.i - b.i);

  return { cands, h01 };
}

/**
 * Miasta planety. `baked` — wynik wypieku planety z rzekami (`bakeSystem`: { spec, drainage }). Opcje: `hero` —
 * kierunek [x, y, z], przy którym staje stolica (najlepsze miejsce w promieniu `heroKm`, ujście rzeki przed gołym
 * wybrzeżem; gdy go brak — najbliższe miejsce na lądzie), `count` — liczba miast wprost (domyślnie z gęstości cywilizacji planety `spec.night.cities`:
 * 0 = planeta dzika, bez miast — chyba że podano `hero` albo `count`).
 * Wynik (od stolicy): [{ dir (jednostkowy), lat, lon [°], radiusKm, radius [rad], kind ('ujscie' | 'wybrzeze'),
 * flowKm2 (zlewnia rzeki × opad; 0 — bez rzeki), sea ([wschód, północ] — jednostkowy kierunek ku morzu), seaShare
 * (udział morza w otoczeniu 0…1), rot (kąt głównej siatki ulic [rad]), seed (0…1000), capital, hero, score }].
 */
export function planetCities(baked, { hero = null, heroKm = CITY_HERO_KM, count = null, style = CITY_STYLE_DEFAULT } = {}) {
  const d = baked && baked.drainage;
  const spec = baked && baked.spec;
  if (!d || !d.heightM || !spec) return [];
  const civ = (spec.night && spec.night.cities) || 0;
  if (!(civ > 0) && !hero && count == null) return [];
  // (planeta dzika z miejscem `hero`: samo miasto bohater)
  const want = Math.min(CITY_MAX, Math.max(hero ? 1 : 0, count != null ? (count | 0) : (civ > 0 ? Math.round(2 + civ * 6) : 1)));
  if (want <= 0) return [];
  const W = d.width;
  const H = d.height;
  const data = d.data;
  const rKm = spec.rKm;
  const { cands, h01 } = cityCandidates(baked);
  const wrap = (x) => ((x % W) + W) % W;
  const isLand = (x, y) => { const o = (y * W + wrap(x)) * 4; return data[o] !== 0 || data[o + 1] !== 0; };

  // ── stolica przy miejscu `hero` ──
  const picked = [];
  if (hero) {
    const hl = Math.sqrt(dot3(hero, hero)) || 1;
    const hd = [hero[0] / hl, hero[1] / hl, hero[2] / hl];
    const lim = heroKm / rKm;
    let best = null; let bs = -1; let nearest = null; let nd = 1e9;
    for (const c of cands) {
      const ang = Math.acos(Math.max(-1, Math.min(1, dot3(c.dir0, hd))));
      if (ang < nd) { nd = ang; nearest = c; }
      if (ang > lim) continue;
      const s = c.rank * (1 - 0.5 * ang / lim) * (c.kind === 'ujscie' ? 1.5 : 1);
      if (s > bs) { bs = s; best = c; }
    }
    let h = best || nearest;
    if (!h) {
      // planeta bez żadnego kandydata: najbliższa komórka lądu
      const { u, v } = dirToUv(hd);
      const cx = Math.min(W - 1, Math.floor(u * W));
      const cy = Math.min(H - 1, Math.floor(v * H));
      for (let r = 0; r < Math.max(W, H) && !h; r++) {
        for (let dy = -r; dy <= r && !h; dy++) {
          const yy = cy + dy;
          if (yy < 0 || yy >= H) continue;
          for (let dx = -r; dx <= r; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || !isLand(cx + dx, yy)) continue;
            const x = wrap(cx + dx);
            h = { x, y: yy, i: yy * W + x, kind: 'wybrzeze', flowKm2: 0, lat: ((yy + 0.5) / H - 0.5) * Math.PI, score: 0, frac: 1, sea: [1, 0], dir0: uvToDir((x + 0.5) / W, (yy + 0.5) / H) };
            break;
          }
        }
      }
    }
    if (h) { h.hero = true; picked.push(h); }
  }
  const cosSep = Math.cos(CITY_SEPARATION);
  for (const c of cands) {
    if (picked.length >= want) break;
    if (c.hero || !picked.every((p) => dot3(p.dir0, c.dir0) < cosSep)) continue;
    picked.push(c);
  }

  // ── rekordy ──
  return picked.map((c, k) => {
    const capital = k === 0;
    const range = capital ? CITY_RADIUS_KM.capital : CITY_RADIUS_KM.city;
    // (mniejsze miasta: większe przy lepszym miejscu, z rozrzutem)
    const t = capital ? h01(c.i, 1) : Math.min(1, 0.25 + 0.45 * c.score + 0.5 * h01(c.i, 1));
    const radiusKm = round(range[0] + (range[1] - range[0]) * t, 2);
    // środek zabudowy cofnięty od brzegu w głąb lądu (miasto dotyka morza, nie leży w nim połową)
    const { e, n } = tangentFrame(c.dir0);
    let dir = c.dir0;
    for (const back of [0.35, 0.15]) {
      const a = back * radiusKm / rKm;
      const p = [0, 1, 2].map((j) => c.dir0[j] - (e[j] * c.sea[0] + n[j] * c.sea[1]) * a);
      const l = Math.sqrt(dot3(p, p));
      const q = p.map((v) => v / l);
      const uv = dirToUv(q);
      if (isLand(Math.min(W - 1, Math.floor(uv.u * W)), Math.min(H - 1, Math.floor(uv.v * H)))) { dir = q; break; }
    }
    const uv = dirToUv(dir);
    return {
      dir: dir.map((v) => round(v, 7)), lat: round((uv.v - 0.5) * 180, 3), lon: round(uv.u * 360 - 180, 3),
      radiusKm, radius: round(radiusKm / rKm, 7), kind: c.kind, flowKm2: Math.round(c.flowKm2),
      sea: [round(c.sea[0], 4), round(c.sea[1], 4)], seaShare: round(1 - c.frac, 3),
      rot: round(h01(c.i, 2) * Math.PI / 2, 4), seed: round(h01(c.i, 3) * 1000, 2),
      capital, hero: !!c.hero, score: round(c.score, 4),
      style: CITY_STYLES.includes(style) ? style : CITY_STYLE_DEFAULT
    };
  });
}

/**
 * Rekordy miast dla uniformów grafów wypieku: { a: [[x, y, z, promień rad] × CITY_MAX], b: [[kąt siatki ulic, ziarno,
 * kąt kierunku ku morzu (atan2(północ, wschód)), numer stylu + 0,5 (stolica) / 0,25 (miasto)] × CITY_MAX] }. Puste miejsca to zera
 * (promień 0 = brak miasta; wszystkie wartości skończone).
 */
export function packCities(cities) {
  const a = [];
  const b = [];
  for (let k = 0; k < CITY_MAX; k++) {
    const c = cities && cities[k];
    if (!c) { a.push([0, 0, 0, 0]); b.push([0, 0, 0, 0]); continue; }
    a.push([c.dir[0], c.dir[1], c.dir[2], c.radius]);
    b.push([c.rot, c.seed, Math.atan2(c.sea[1], c.sea[0]), Math.max(0, CITY_STYLES.indexOf(c.style)) + (c.capital ? 0.5 : 0.25)]);
  }
  return { a, b };
}

/**
 * Miasto najbliższe kierunkowi `dir`: { city, index, distKm, inside (czy w promieniu zabudowy) } albo null (brak
 * miast). `rKm` — promień planety.
 */
export function nearestCity(cities, dir, rKm) {
  if (!cities || !cities.length) return null;
  const l = Math.sqrt(dot3(dir, dir)) || 1;
  let best = -1; let bd = -2;
  for (let k = 0; k < cities.length; k++) {
    const c = dot3(cities[k].dir, dir) / l;
    if (c > bd) { bd = c; best = k; }
  }
  const distKm = Math.acos(Math.max(-1, Math.min(1, bd))) * rKm;
  return { city: cities[best], index: best, distKm, inside: distKm <= cities[best].radiusKm };
}
