// ============================================================
// RADAR 3D · B („hologram kamery”) — RZUT I SKALE (moduł czysty: bez płótna, DOM i stanu gry).
//
// TARCZA hologramu = płaszczyzna lotu: koło o promieniu 1 wokół własnego okrętu, X w prawo, Y w głąb, Z w górę (układ
// `zRadaru` z `../kontrakt.js`, po skalach niżej). Oko patrzy na jej środek pod kątem `kat` od pionu z odległości OKO
// promieni — łagodna perspektywa: bliski brzeg większy, daleki mniejszy, a koła zostają elipsami (`okragTarczy`).
//
// SKALE. Odległość: ułamek promienia = (d / zasięg)^WYKLADNIK — bliskie kilometry dostają więcej miejsca (przy zasięgu
// 20 km pierwszy kilometr to 15% promienia, a nie 5%), a skala jest radialna: kierunek na kontakt zostaje prawdziwy.
// Wysokość: `wysokoscU` — stała, niezależna od zasięgu: ±60 m widać (3 u), ±1000 m to 13 u, ±10 km jeszcze się mieści.
//
// POCHYLENIE. Kopuła jest dwa razy szersza niż wyższa, a tarcza ma się w niej mieścić cała (kontakt za rufą też ma być
// widoczny). Kąt kamery 1:1 dawałby w pozie zablokowanej (40°) tarczę na połowę szerokości kopuły i wysokości ściśnięte
// do 64%, dlatego hologram idzie za kamerą w węższym zakresie: 0° → 54°, 40° → 62°, za rufą w ringu (81°) → 70°.
// ============================================================

const DEG = Math.PI / 180;

/** Skala odległości: ułamek promienia tarczy = (d / zasięg)^WYKLADNIK. */
export const WYKLADNIK = 0.63;
/** Odległość oka od środka tarczy [promienie tarczy]. */
export const OKO = 6;
/** Pochylenie hologramu [rad od pionu]: `min` + `za` · pochylenie kamery gry; `stale` — H-UP i N-UP. */
export const POCHYLENIE = Object.freeze({ min: 54 * DEG, za: 0.2, stale: 63 * DEG });
/** Miejsce tarczy w kopule [u]: odstęp pod napisami kokpitu i nad cięciwą, największy promień. */
export const MIEJSCE = Object.freeze({ gora: 5, dol: 5, promien: 104 });

/** Odległość na płaszczyźnie [j.] → ułamek promienia tarczy (0 — okręt, 1 — skraj zasięgu). */
export function ulamekOdleglosci(d, zasieg) {
  return d > 0 ? Math.pow(d / zasieg, WYKLADNIK) : 0;
}

/** Różnica wysokości [j.] → wysokość nad tarczą [u], ze znakiem: stromo przy zerze, potem coraz wolniej. */
export function wysokoscU(dz) {
  const w = Math.sqrt(Math.abs(dz) * 0.001 + 0.01) - 0.1;
  const h = 19.5 * w / (1 + 0.35 * w);
  return dz < 0 ? -h : h;
}

/** Pochylenie kamery gry [rad od pionu] → pochylenie hologramu [rad od pionu]. */
export function pochylenieHologramu(kamera) {
  const k = kamera > 0 ? (kamera < Math.PI / 2 ? kamera : Math.PI / 2) : 0;
  return POCHYLENIE.min + POCHYLENIE.za * k;
}

/** Rzut jednej klatki: środek tarczy i promień [px], kąt, u. */
export function utworzRzut() {
  return { cx: 0, cy: 0, A: 1, sin: 0, cos: 1, kat: 0, u: 1 };
}

/** Rzut dla kadru kopuły i pochylenia hologramu: tarcza mieści się między napisami kokpitu a cięciwą. */
export function ustawRzut(r, kadr, kat) {
  const u = kadr.u, sin = Math.sin(kat), cos = Math.cos(kat);
  // zasięg tarczy nad i pod środkiem na promień 1 (perspektywa: daleki brzeg bliżej środka)
  const nad = cos * OKO / (OKO + sin), pod = cos * OKO / (OKO - sin);
  const y0 = kadr.gora + MIEJSCE.gora * u, miejsce = kadr.dol - MIEJSCE.dol * u - y0;
  let A = miejsce / (nad + pod);
  if (A > MIEJSCE.promien * u) A = MIEJSCE.promien * u;
  r.u = u; r.kat = kat; r.sin = sin; r.cos = cos; r.A = A;
  r.cx = kadr.kolo.x;
  r.cy = y0 + (miejsce - A * (nad + pod)) * 0.5 + A * nad;
  return r;
}

/** Punkt hologramu (X, Y — ułamki promienia, H — wysokość w u) → płótno: out.x, out.y [px], out.s — skala perspektywy. */
export function rzutuj(r, X, Y, H, out) {
  const Z = H * r.u / r.A;
  const s = OKO / (OKO + Y * r.sin - Z * r.cos);
  out.x = r.cx + r.A * X * s;
  out.y = r.cy - r.A * (Y * r.cos + Z * r.sin) * s;
  out.s = s;
  return out;
}

/** Okrąg tarczy o promieniu `ro` (wokół okrętu, na płaszczyźnie) → elipsa na płótnie: out.y — środek [px], out.a, out.b — półosie [px]. */
export function okragTarczy(r, ro, out) {
  const k = ro * r.sin, m = OKO * OKO - k * k;
  out.y = r.cy + r.A * ro * k * r.cos * OKO / m;
  out.a = r.A * ro * OKO / Math.sqrt(m);
  out.b = r.A * ro * r.cos * OKO * OKO / m;
  return out;
}

/**
 * Kierunek ruchu na płótnie dla kontaktu w (X, Y) hologramu i prędkości (VX, VY) w osiach radaru: skala odległości ściska
 * ruch wzdłuż promienia, perspektywa go zbiega — grot pokazuje stronę, w którą kontakt NAPRAWDĘ jedzie po tarczy.
 * out.x, out.y — wektor px (y w dół), bez normalizacji.
 */
export function kierunekNaTarczy(r, X, Y, VX, VY, out) {
  const ro2 = X * X + Y * Y;
  if (ro2 > 1e-9) {
    const k = (1 - WYKLADNIK) * (VX * X + VY * Y) / ro2;
    VX -= k * X;
    VY -= k * Y;
  }
  const s = OKO / (OKO + Y * r.sin), w = s * r.sin / OKO;
  out.x = s * (VX - X * w * VY);
  out.y = -s * r.cos * VY * (1 - Y * w);
  return out;
}

/**
 * SYMBOLE KLATKI: jeden zestaw tablic (indeks = miejsce) zamiast obiektów i liczb w argumentach — setka kontaktów
 * przechodzi przez skalę, rzut i kierunek bez alokacji. Miejsca od 0 do n − 1 to kontakty w zasięgu, dalsze — własny okręt
 * i znaki na skraju (przydziela `radarB.js`).
 */
export function utworzSymbole(ile) {
  const f = () => new Float64Array(ile);
  return {
    n: 0, slad: new Array(ile).fill(null),
    dx: f(), dy: f(), dz: f(), vx: f(), vy: f(),   // względem okrętu, układ świata gry [j., j/s]
    X: f(), Y: f(), h: f(),                          // na tarczy: ułamki promienia i wysokość [u]
    x: f(), y: f(), fx: f(), fy: f(), s: f(),        // płótno [px]: symbol, jego punkt na tarczy, skala perspektywy
    kx: f(), ky: f(),                                // kierunek grotu na płótnie
    m: f(), jas: f(), blysk: f(), inny: f()          // półdługość [px], jasność, błysk skanu, odstawanie od strumienia
  };
}

/** Miejsca od `od` do `ile` − 1: przesunięcia i prędkości świata → tarcza, płótno i kierunek. c, s — cosinus i sinus `we.theta`. */
export function rzutujSymbole(r, S, od, ile, zasieg, c, s) {
  const { dx, dy, dz, vx, vy } = S;
  for (let i = od; i < ile; i++) {
    const d = Math.sqrt(dx[i] * dx[i] + dy[i] * dy[i]);
    // skala odległości; poza zasięgiem — skraj tarczy
    const k = d > 1 ? (d < zasieg ? Math.pow(d / zasieg, WYKLADNIK) : 1) / d : 0;
    const X = (dx[i] * c - dy[i] * s) * k, Y = -(dx[i] * s + dy[i] * c) * k;
    const w = Math.sqrt(Math.abs(dz[i]) * 0.001 + 0.01) - 0.1, h = (dz[i] < 0 ? -19.5 : 19.5) * w / (1 + 0.35 * w);
    S.X[i] = X; S.Y[i] = Y; S.h[i] = h;
    const s0 = OKO / (OKO + Y * r.sin), Z = h * r.u / r.A, s1 = OKO / (OKO + Y * r.sin - Z * r.cos);
    S.fx[i] = r.cx + r.A * X * s0;
    S.fy[i] = r.cy - r.A * Y * r.cos * s0;
    S.x[i] = r.cx + r.A * X * s1;
    S.y[i] = r.cy - r.A * (Y * r.cos + Z * r.sin) * s1;
    S.s[i] = s1;
    let VX = vx[i] * c - vy[i] * s, VY = -(vx[i] * s + vy[i] * c);
    const ro2 = X * X + Y * Y;
    if (ro2 > 1e-9) {
      const q = (1 - WYKLADNIK) * (VX * X + VY * Y) / ro2;
      VX -= q * X;
      VY -= q * Y;
    }
    const p = s0 * r.sin / OKO;
    S.kx[i] = s0 * (VX - X * p * VY);
    S.ky[i] = -s0 * r.cos * VY * (1 - Y * p);
  }
}
