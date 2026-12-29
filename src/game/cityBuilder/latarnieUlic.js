// LATARNIE DRÓG GŁÓWNYCH: lista propów `latarnia` po obu stronach jezdni, w rytmie dotychczasowego światła (`latarnieDrog`). Czysty moduł.
// Prop niesie pole `klasa` drogi, więc `latarniePropow` daje mu barwę i moc tej klasy z prawdziwego miejsca klosza, a strona wyłącza światło
// co stały odstęp (`swiatloMiasta.drogi(…, { zModelami: true })`). Wysokość `z` jest nad gruntem jak w innych propach; na moście liczy się
// z jezdni, nie z doliny pod nią. Latarnia nie staje w bramie osiedla, na jezdni drogi poprzecznej, na łuku naroża, na pasach, na wlocie ronda ani pod
// stropem tunelu: przesuwa się wzdłuż ulicy albo znika. Skrzyżowanie oświetlają za to latarnie w rogach, z ramieniem nad jego środek.
import { PRZEKROJE, krawedzJezdni, krawedzPasa } from '../cityPlan/grunt/przekroje.js';
import { rondaStanu } from './rondaDrog.js';
import { latarnieDrog } from './swiatloMiasta.js';
import { TUNEL } from './tunelePlanety.js';

export const LATARNIE_ULIC = Object.freeze({
  odJezdni: 0.46,                                              // oś słupa za krawędzią jezdni: krawężnik i 30 cm chodnika [m]
  chodnik: 0.15,                                               // wierzch chodnika nad gruntem
  przesun: Object.freeze([0, 1.5, -1.5, 3, -3, 4.5, -4.5, 6, -6, 8, -8, 10, -10]),
  brama: 9.4,                                                  // połowa wjazdu osiedla przy jezdni z łukami naroży i metrem zapasu
  poprzeczna: 1.3,                                             // zapas od jezdni innej drogi
  odstep: 9,                                                   // dwie latarnie po tej samej stronie nie bliżej niż tyle
  zaPasami: 5.6,                                               // pasy leżą 1–5 m za końcem łuku naroża, pół metra zapasu
  rogi: 14                                                     // latarnie w rogach jednego skrzyżowania nie bliżej niż tyle: na małym stają dwie po przekątnej
});
const KOM = 64, klucz = (i, j) => (i + 4096) * 8192 + (j + 4096);

/** Krawędzie dróg w komórkach 64 m: szybkie pytanie o oś w pobliżu punktu. */
function indeksDrog({ wezly, krawedzie }) {
  const kom = new Map(), E = krawedzie.map((e) => {
    const a = wezly[e.a], b = wezly[e.b], dx = b.x - a.x, dy = b.y - a.y, L = Math.sqrt(dx * dx + dy * dy) || 1e-9, P = PRZEKROJE[e.klasa] ?? PRZEKROJE.ulica;
    return { a, b, L, kx: dx / L, ky: dy / L, klasa: e.klasa, jezdnia: krawedzJezdni(P) };
  });
  E.forEach((e, i) => {
    const z = e.jezdnia + 12, x0 = Math.floor((Math.min(e.a.x, e.b.x) - z) / KOM), x1 = Math.floor((Math.max(e.a.x, e.b.x) + z) / KOM), y0 = Math.floor((Math.min(e.a.y, e.b.y) - z) / KOM), y1 = Math.floor((Math.max(e.a.y, e.b.y) + z) / KOM);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const k = klucz(x, y); if (kom.has(k)) kom.get(k).push(i); else kom.set(k, [i]); }
  });
  return { E, blisko: (x, y) => kom.get(klucz(Math.floor(x / KOM), Math.floor(y / KOM))) ?? [] };
}
/**
 * SKRZYŻOWANIA: { wStrefie(x, y) — łuk naroża, pasy albo wlot ronda, rogi — miejsca latarń za łukami }. Ten sam rachunek naroży co łata w
 * `gruntMiasta` (`cofniecia` w `agenciSiec.js`); zgodności pilnuje test, który pyta prawdziwą siatkę gruntu, na czym stoi każdy słup.
 */
function skrzyzowania({ wezly: W, krawedzie: K, ronda }) {
  const S = LATARNIE_ULIC, zW = W.map(() => []), kom = new Map(), rogi = [];
  const strefa = (x, y, dx, dy, dl, pol) => {      // prostokąt od węzła wzdłuż ramienia
    const q = { x, y, dx, dy, dl, pol }, m = dl + pol;
    for (let i = Math.floor((x - m) / KOM); i <= Math.floor((x + m) / KOM); i++) for (let j = Math.floor((y - m) / KOM); j <= Math.floor((y + m) / KOM); j++) { const k = klucz(i, j); if (kom.has(k)) kom.get(k).push(q); else kom.set(k, [q]); }
  };
  K.forEach((k, e) => { zW[k.a].push(e); zW[k.b].push(e); });
  if (ronda?.length) for (const R of rondaStanu({ wezly: W, krawedzie: K, ronda })) for (const w of R.wloty) strefa(w.I[0], w.I[1], w.d[0], w.d[1], w.sF + 0.6, krawedzJezdni(PRZEKROJE[w.klasaW]) + w.rk + 0.5);
  W.forEach((N, n) => {
    if (zW[n].length < 3 || zW[n].some((e) => K[e].pierscien)) return;
    const ram = zW[n].map((e) => {
      const k = K[e], o = W[k.a === n ? k.b : k.a], dx = o.x - N.x, dy = o.y - N.y, L = Math.sqrt(dx * dx + dy * dy) || 1e-9, P = PRZEKROJE[k.klasa] ?? PRZEKROJE.ulica;
      return { d: [dx / L, dy / L], we: krawedzJezdni(P), wz: krawedzPasa(P), R: P.R || 4, s: 2, maks: Math.min(L * 0.45, L / Math.max(1, Math.ceil(L / 100)) - 0.5), kat: Math.atan2(dy, dx), klasa: k.klasa };
    }).sort((a, b) => a.kat - b.kat);
    const kandydaci = [];
    ram.forEach((A, i) => {
      const B = ram[(i + 1) % ram.length], alfa = ((B.kat - A.kat) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI), szersza = A.we >= B.we ? A : B;
      if (alfa < Math.PI - 0.15) {
        // środek łuku C leży o r za krawędzią jezdni obu ramion: d_A·u − d_B·v = −n_B·(we_B + r) − n_A·(we_A + r)
        const r = Math.min(A.R, B.R), a = A.we + r, b = B.we + r, rx = B.d[1] * b + A.d[1] * a, ry = -B.d[0] * b - A.d[0] * a, det = B.d[0] * A.d[1] - A.d[0] * B.d[1]; if (Math.abs(det) < 1e-9) return;
        const u = (B.d[0] * ry - rx * B.d[1]) / det, v = (A.d[0] * ry - A.d[1] * rx) / det, lim = Math.min(A.maks, B.maks, 4 * Math.max(A.wz, B.wz)); if (!(u >= 0 && v >= 0 && u <= lim && v <= lim)) return;
        A.s = Math.max(A.s, u + 0.5); B.s = Math.max(B.s, v + 0.5);
        const cx = -A.d[1] * a + A.d[0] * u, cy = A.d[0] * a + A.d[1] * u, f = 1 - (r - S.odJezdni) / Math.sqrt(cx * cx + cy * cy); kandydaci.push([cx * f, cy * f, szersza.klasa]);
      } else if (alfa <= Math.PI + 0.15) { const k = A.kat + alfa / 2, t = szersza.we + S.odJezdni; kandydaci.push([Math.cos(k) * t, Math.sin(k) * t, szersza.klasa]); }      // prosta strona „T”: naprzeciw wlotu
    });
    for (const a of ram) strefa(N.x, N.y, a.d[0], a.d[1], Math.max(0.5, Math.min(a.s, Math.max(0.5, a.maks))) + S.zaPasami, a.wz + 0.5);
    const stoi = []; for (const [x, y, klasa] of kandydaci) if (stoi.every((q) => (q[0] - x) ** 2 + (q[1] - y) ** 2 >= S.rogi ** 2)) { stoi.push([x, y]); rogi.push({ N, x: N.x + x, y: N.y + y, klasa }); }
  });
  const wStrefie = (x, y) => { for (const q of kom.get(klucz(Math.floor(x / KOM), Math.floor(y / KOM))) ?? []) { const px = x - q.x, py = y - q.y, t = px * q.dx + py * q.dy; if (t >= 0 && t <= q.dl && Math.abs(py * q.dx - px * q.dy) <= q.pol) return true; } return false; };
  return { rogi, wStrefie };
}
/** Rzut punktu na oś krawędzi: { d — odległość, u — 0…1, x, y }. */
function rzut(e, x, y) {
  const s = Math.max(0, Math.min(e.L, (x - e.a.x) * e.kx + (y - e.a.y) * e.ky)), px = e.a.x + e.kx * s, py = e.a.y + e.ky * s, dx = x - px, dy = y - py;
  return { d: Math.sqrt(dx * dx + dy * dy), u: s / e.L, x: px, y: py };
}

/**
 * `stan` — drogi widoczne na mapie. `ujscia` — wjazdy osiedli { e — indeks krawędzi `stanUjsc`, t, lewa, rodzaj } z `drogiOsiedla`; ścieżki dla
 * pieszych nie przeszkadzają. `teren` — { baza(x, y) } i `wysokosc(x, y)` planety, bez nich grunt jest równy.
 */
export function latarnieUlic(stan, { ujscia = [], stanUjsc = stan, teren = null, wysokosc = null } = {}) {
  const S = LATARNIE_ULIC, { E, blisko } = indeksDrog(stan), { rogi, wStrefie } = skrzyzowania(stan), out = [], stoja = new Map(), baza = (p) => (teren ? teren.baza(p.x, p.y) : 0);
  /** Pod stropem tunelu, warunek jak w `latarnieDrog`: `z0` — poziom drogi, `jezdnia` — jej wysokość, (x, y) — punkt osi. */
  const podStropem = (z0, jezdnia, x, y) => z0 < -0.01 && (teren?.punkt ? teren.punkt(x, y).z : teren ? teren.baza(x, y) : 0) - jezdnia >= TUNEL.skrajnia + TUNEL.strop;
  /** Podłoga słupa nad gruntem: na moście jezdnia, w wykopie i na równym grunt. */
  const podloga = (z0, jezdnia, x, y) => (z0 > 0.3 && teren && wysokosc ? Math.max(0, jezdnia - wysokosc(x, y)) : Math.max(0, z0));
  const dodaj = (x, y, h, klasa, kat) => {
    const p = { rodzina: 'latarnia', wariant: 1, klasa, x: +x.toFixed(2), y: +y.toFixed(2), z: +(h + S.chodnik).toFixed(3), kat: +kat.toFixed(4), skala: 1, ziarno: Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1 };
    out.push(p);
    const kk = klucz(Math.floor(p.x / KOM), Math.floor(p.y / KOM)); if (stoja.has(kk)) stoja.get(kk).push(p); else stoja.set(kk, [p]);
  };
  const bramy = ujscia.filter((q) => q.rodzaj === 'droga' && stanUjsc.krawedzie[q.e]).map((q) => {
    const e = stanUjsc.krawedzie[q.e], a = stanUjsc.wezly[e.a], b = stanUjsc.wezly[e.b], dx = b.x - a.x, dy = b.y - a.y, L = Math.sqrt(dx * dx + dy * dy) || 1, s = q.lewa ? 1 : -1;
    return { x: a.x + dx * q.t, y: a.y + dy * q.t, nx: (-dy / L) * s, ny: (dx / L) * s };
  });
  const zajete = (x, y) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const p of stoja.get(klucz(Math.floor(x / KOM) + i, Math.floor(y / KOM) + j)) ?? []) if ((p.x - x) ** 2 + (p.y - y) ** 2 < S.odstep ** 2) return true; return false; };
  for (const q of rogi) {
    const z0 = q.N.z || 0, jezdnia = baza(q.N) + z0; if (podStropem(z0, jezdnia, q.N.x, q.N.y) || zajete(q.x, q.y)) continue;
    const wBramie = bramy.some((b) => (q.x - b.x) ** 2 + (q.y - b.y) ** 2 < S.brama ** 2 + 36);
    if (!wBramie) dodaj(q.x, q.y, podloga(z0, jezdnia, q.x, q.y), q.klasa, Math.atan2(q.N.y - q.y, q.N.x - q.x));
  }
  /** Miejsce po stronie `n` przy punkcie osi (x, y): { x, y, mx, my, jezdnia, z0 } albo null, gdy coś tam jest. */
  const miejsce = (x, y, nx, ny, klasa) => {
    let e = null, r = null;
    for (const i of blisko(x, y)) { if (E[i].klasa !== klasa) continue; const q = rzut(E[i], x, y); if (!r || q.d < r.d) { r = q; e = E[i]; } }
    if (!r || r.d > 3) return null;
    // strona liczona z osi najbliższej krawędzi, więc na łuku słup trzyma stałą odległość od jezdni
    const s = -e.ky * nx + e.kx * ny >= 0 ? 1 : -1, mx = -e.ky * s, my = e.kx * s, t = e.jezdnia + S.odJezdni, px = r.x + mx * t, py = r.y + my * t;
    const z0 = (e.a.z || 0) + ((e.b.z || 0) - (e.a.z || 0)) * r.u, A = baza(e.a), jezdnia = A + (baza(e.b) - A) * r.u + z0;
    if (wStrefie(px, py) || podStropem(z0, jezdnia, r.x, r.y)) return null;
    for (const i of blisko(px, py)) {
      const f = E[i], q = rzut(f, px, py), rowno = Math.abs(f.kx * e.kx + f.ky * e.ky) > 0.9;
      if (q.d < f.jezdnia + (rowno ? S.odJezdni - 0.12 : S.poprzeczna)) return null;
    }
    for (const b of bramy) if (b.nx * mx + b.ny * my > 0.5 && Math.abs((r.x - b.x) * e.kx + (r.y - b.y) * e.ky) < S.brama && Math.abs((r.x - b.x) * mx + (r.y - b.y) * my) < 6) return null;
    return zajete(px, py) ? null : { x: px, y: py, mx, my, z0, jezdnia };
  };
  for (const { klucz: k, zrodla: z } of latarnieDrog(stan, teren)) {
    const klasa = k.split('|')[1];
    for (let o = 0; o + 24 <= z.length; o += 24) {
      const x = (z[o] + z[o + 12]) / 2, y = (z[o + 1] + z[o + 13]) / 2, dx = z[o] - z[o + 12], dy = z[o + 1] - z[o + 13], l = Math.sqrt(dx * dx + dy * dy) || 1, nx = dx / l, ny = dy / l;
      for (const s of [1, -1]) for (const ds of S.przesun) {
        const m = miejsce(x - ny * ds, y + nx * ds, nx * s, ny * s, klasa);
        if (!m) continue;
        dodaj(m.x, m.y, podloga(m.z0, m.jezdnia, m.x, m.y), klasa, Math.atan2(-m.my, -m.mx));
        break;
      }
    }
  }
  return out;
}
