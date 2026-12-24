// WIELKA KOLEJKA · światło kadru na procesorze: te same człony co w `src/3d/miastoB/materialKolejki.js` (Słońce, niebo, odbicie wody, noc, kody).
export const SLONCE = (() => { const v = [-.52, .42, .74], d = Math.hypot(...v); return v.map((x) => x / d); })();
const TLUM = [[.70, .68, .63, .30, .17, .10], [.62, .085, .045, .05, .03, .02], [.03, .27, .31, .40, .245, .09], [.72, .43, .08, .12, .055, .022], [.04, .07, .19, .46, .255, .15], [.62, .30, .33, .022, .015, .011], [.10, .24, .13, .60, .36, .24], [.30, .52, .60, .25, .125, .068]];
const mix = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), step = (e, x) => (x >= e ? 1 : 0);
/** → S(px, nx, ny, nz, r, g, b, kod, ao, rodzaj, wartość, wy). px.x/y/z — punkt względem oka. */
export function oswietl({ noc = 0, L = SLONCE } = {}) {
  const dz = 1 - noc;
  return (px, nx, ny, nz, r, g, b, kod, ao, rodz, wart, wy) => {
    const d = 1 / Math.max(1e-9, Math.hypot(nx, ny, nz)); nx *= d; ny *= d; nz *= d;
    if (rodz > 3.5 && rodz < 4.5) {                                          // tłum: barwa osoby z rzędu i miejsca
      const i = Math.floor((Math.abs(px.my ?? 0) + 0) / 1.28), q = Math.sin(wart * 12.9898 + i * 78.233 + (px.nr ?? 0) * 3.17) * 43758.5453, h = q - Math.floor(q), K = TLUM[Math.floor(h * 8) % 8], gl = nz > .7 ? 1 : 0; r = gl ? K[3] : K[0]; g = gl ? K[4] : K[1]; b = gl ? K[5] : K[2];
    }
    if (kod > .55) { const m = mix(.64, 1.89, step(.77, kod)) + step(.98, kod) * 1.05; wy[0] = r * m; wy[1] = g * m; wy[2] = b * m; return; }
    const odl = Math.hypot(px.x, px.y, px.z), vx = -px.x / odl, vy = -px.y / odl, vz = -px.z / odl, nl = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]), gora = nz * .5 + .5, nv = clamp(nx * vx + ny * vy + nz * vz, 0, 1), F5 = (1 - nv) ** 5;
    const hx = vx + L[0], hy = vy + L[1], hz = vz + L[2], hd = 1 / Math.hypot(hx, hy, hz), nh = Math.max(0, (nx * hx + ny * hy + nz * hz) * hd), szyba = Math.abs(kod - .35) < .03, zloto = Math.abs(kod - .17) < .03 || (r > g * 1.35 && g > b * 1.9 && r < .6);
    const sl = nl * .8 * dz * (.35 + .65 * ao), wod = Math.max(0, -nz * .75 + .25);
    const E = [sl * 1 + ao * (dz * (.10 * gora + .045 + .018 * wod) + .017 + .05 * noc * (1 - gora) + .02 * noc), sl * .97 + ao * (dz * (.115 * gora + .046 + .115 * wod) + .017 + .040 * noc * (1 - gora) + .015 * noc), sl * .925 + ao * (dz * (.145 * gora + .048 + .135 * wod) + .017 + .052 * noc * (1 - gora) + .012 * noc)];
    const s = dz * Math.min(nl * 4, 1) * Math.pow(nh, szyba ? 220 : zloto ? 40 : 26) * (szyba ? 1.6 : zloto ? .5 : .11) * (F5 * 3 + 1);
    wy[0] = r * E[0] + s; wy[1] = g * E[1] + s * (zloto ? .8 : .97); wy[2] = b * E[2] + s * (zloto ? .45 : .925);
  };
}
