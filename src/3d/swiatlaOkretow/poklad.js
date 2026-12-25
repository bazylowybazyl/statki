// ============================================================
// LAMPY POKŁADOWE (moduł czysty: bez three i DOM): kilka szerokich, słabych lamp na niskich masztach, które świecą płasko PO kadłubie.
// Bez nich okręt w cieniu planety jest zbiorem jasnych plam na czarnym tle: ściany i burty mają swoje lampy (`podswietlenie.js`), a między
// nimi nie widać bryły. Płaskie światło rysuje linie blach i wieże, a pokład zostaje przygaszony: żadne miejsce nie robi się białe.
//
// DOBÓR „od tego, co widać”: kadłub oglądany kamerą gry z czterech stron daje próbki blachy, a każda następna para lamp idzie tam, gdzie
// najwięcej z nich jest jeszcze ciemnych. Lampa płaci za prześwietlenie i za światło, które przeszłoby przez nadbudówkę (małe lampy nie
// mają mapy cienia). Światła, które już są (własne modelu i podświetlenie), liczą się tak samo jak w obrazie.
// ============================================================
import { nosna, osModelu, wLufach } from './miejsca.js';

const D = Math.PI / 180, ogr = (v, a, b) => (v < a ? a : v > b ? b : v);

export const POKLAD = {
  zasieg: [0.3, 36, 1650],         // × długość okrętu, najmniej, najwięcej [j.]
  sigma: 0.45, rdzen: 0.7,          // rozkład w wiązce, ten sam co w podświetleniu
  bok: 60, gora: 48, ku: 3,        // połowy kątów wiązki i pochylenie osi ku blasze [°]
  maszt: Object.freeze([0.07, 0.11, 0.045]),   // wysokość lampy w ułamku zasięgu; druga i trzecia, gdy pierwszej coś zawadza
  moc: 5, sufit: 3.4,               // z tej liczby bierze moc `LAMPY` (oprawyOkretow.js); `sufit` to ten, z którym dobrano miejsca (na ekranie `SUFIT_LAMPEK` w maski.js jest niższy: ścina same najjaśniejsze plamki)
  cel: 0.65, najwiecej: 2.2,         // oświetlenie, przy którym blacha jest już czytelna, i powyżej którego jest za jasna
  kara: 1.6, przeciek: 0.8,         // ile kosztuje prześwietlenie i światło za zasłoną
  polac: 0.45,                      // lampa stoi na blasze o takiej pionowej składowej normalnej
  rozstaw: 0.55                     // najbliższa druga lampa pokładowa, w zasięgach
};
/** Ile lamp pokładowych ma okręt (parzyście). */
export const kompletPokladu = (dl) => 2 * Math.round(ogr(5 + dl / 150, 4, 14) / 2);
export const zasiegPokladu = (dl) => ogr(POKLAD.zasieg[0] * dl, POKLAD.zasieg[1], POKLAD.zasieg[2]);

const wiazka = (q, s = POKLAD.sigma, r = POKLAD.rdzen) => (q >= 1 ? 0 : (1 - q) ** 2 * (r * Math.exp(-q / (2 * s * s)) + 1 - r));
const zanik = (x) => (x >= 1 ? 0 : (1 - x * x) ** 2 / (1 + 4 * x * x));

/** Oświetlenie punktu P (normalna N) lampą podświetlenia albo pokładową: ten sam wzór co maska obrazu. `I` moc, `sufit` miękki. */
export function oswietlenie(L, px, py, pz, nx, ny, nz, I, sufit) {
  const dx = px - L.x, dy = py - L.y, dz = pz - L.z, l2 = dx * dx + dy * dy + dz * dz;
  if (l2 >= L.r * L.r || l2 < 1e-6) return 0;
  const l = Math.sqrt(l2), nl = -(dx * nx + dy * ny + dz * nz) / l;
  if (!(nl > 0)) return 0;
  const z = dx * L.ax + dy * L.ay + dz * L.az;
  if (!(z > 0.01) || dx * L.nx + dy * L.ny + dz * L.nz + L.wys - L.gleb + 8 < 0) return 0;
  const bx = L.ay * L.gz - L.az * L.gy, by = L.az * L.gx - L.ax * L.gz, bz = L.ax * L.gy - L.ay * L.gx;
  const u = (dx * bx + dy * by + dz * bz) / (z * L.tb), v = (dx * L.gx + dy * L.gy + dz * L.gz) / (z * L.tg), p = wiazka(u * u + v * v);
  if (!(p > 0)) return 0;
  const a = zanik(l / L.r);
  return I * p * a / (1 + I / sufit * p * a) * nl;
}

/** Próbki blachy widzianej kamerą gry (40° od pionu) z czterech stron: [x, y, z, nx, ny, nz, waga]. */
export function probkiKadluba(d, B, gestosc = 96) {
  const o = d.obrys, dl = o.x1 - o.x0, krok = dl / gestosc, cx = (o.x0 + o.x1) / 2, cy = (o.y0 + o.y1) / 2, cz = (o.z0 + o.z1) / 2, daleko = 2 * dl, S = [];
  const s = Math.sin(40 * D), c = Math.cos(40 * D), pol = 0.62 * Math.sqrt(dl * dl + (o.y1 - o.y0) ** 2 + (o.z1 - o.z0) ** 2), n = Math.ceil(pol / krok);
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2 + 0.35, fx = -Math.sin(a) * s, fy = Math.cos(a) * s, fz = -c, px = Math.cos(a), py = Math.sin(a), gx = py * fz, gy = -px * fz, gz = px * fy - py * fx;
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
      const x = cx + px * i * krok + gx * j * krok - fx * daleko, y = cy + py * i * krok + gy * j * krok - fy * daleko, z = cz + gz * j * krok - fz * daleko;
      if (B.traf(x, y, z, fx, fy, fz, 2 * daleko)) S.push([x + fx * B.t, y + fy * B.t, z + fz * B.t, B.nx, B.ny, B.nz, 1]);
    }
  }
  return S;
}

function lampa(W, n, kat, R, szklo, obj, lustro, maszt) {
  const T = POKLAD, off = maszt * R + 0.5 * szklo;
  let tx = 1 - n[0] * n[0], ty = -n[0] * n[1], tz = -n[0] * n[2];
  const l = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1; tx /= l; ty /= l; tz /= l;
  const ux = (n[1] * tz - n[2] * ty) * lustro, uy = (n[2] * tx - n[0] * tz) * lustro, uz = (n[0] * ty - n[1] * tx) * lustro;
  const c = Math.cos(kat), s = Math.sin(kat), kx = tx * c + ux * s, ky = ty * c + uy * s, kz = tz * c + uz * s, ck = Math.cos(T.ku * D), sk = Math.sin(T.ku * D);
  const ax = kx * ck - n[0] * sk, ay = ky * ck - n[1] * sk, az = kz * ck - n[2] * sk, k = n[0] * ax + n[1] * ay + n[2] * az, g = Math.sqrt(Math.max(1e-9, 1 - k * k));
  return { obj, x: W[0] + n[0] * off, y: W[1] + n[1] * off, z: W[2] + n[2] * off, ax, ay, az, gx: (n[0] - k * ax) / g, gy: (n[1] - k * ay) / g, gz: (n[2] - k * az) / g, wys: off, r: R, szklo, klasa: 'poklad',
    bok: T.bok, gora: T.gora, tb: Math.tan(T.bok * D), tg: Math.tan(T.gora * D), nx: n[0], ny: n[1], nz: n[2], gleb: -0.12 * R };
}

/** Szkło nie jest zasłonięte, maszt nie przebija blachy, przed lampą pół zasięgu bez ściany. */
function stoi(B, l, wieze) {
  if (l.wys > 0.4 && B.zaslania(l.x, l.y, l.z, -l.nx, -l.ny, -l.nz, l.wys - 0.35)) return false;
  if (B.zaslania(l.x, l.y, l.z, l.gx, l.gy, l.gz, 3 * l.szklo) || B.zaslania(l.x, l.y, l.z, l.gx * 0.35 + l.ax, l.gy * 0.35 + l.ay, l.gz * 0.35 + l.az, 0.22 * l.r)) return false;
  return !wLufach(wieze, l.x, l.y, l.z - l.wys, l.z + l.szklo);
}

/**
 * Lampy pokładowe modelu, parami od najważniejszej. `podswietlenie` — lampy z `lampyPodswietlenia` (z `tb`, `tg`), `lampyModelu` —
 * [{ x, y, z, r, moc }], `mocPodswietlenia` i `sufit` — jak w obrazie. Zwraca też `stat`: ile widocznego kadłuba jest czytelne przed i po.
 */
export function lampyPokladu(d, B, wieze = [], podswietlenie = [], lampyModelu = [], { ile = 0, mocPodswietlenia = 24 } = {}) {
  const T = POKLAD, o = d.obrys, dl = o.x1 - o.x0, os = osModelu(d), R = zasiegPokladu(dl), N = ile || kompletPokladu(dl), szklo = ogr(0.0006 * dl, 0.5, 0.9);
  const S = probkiKadluba(d, B), n = S.length, E = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const q = S[i];
    for (const m of lampyModelu) { const dx = m.x - q[0], dy = m.y - q[1], dz = m.z - q[2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1; if (l < m.r) E[i] += m.moc * zanik(l / m.r) * Math.max(0, (dx * q[3] + dy * q[4] + dz * q[5]) / l); }
    for (const L of podswietlenie) E[i] += oswietlenie(L, q[0], q[1], q[2], q[3], q[4], q[5], mocPodswietlenia, T.sufit);
  }
  const czytelne = () => { let a = 0; for (let i = 0; i < n; i++) if (E[i] > 0.12) a++; return a / n; }, stat = { probek: n, przed: czytelne() };
  // próbki w kubełkach po xy
  const bok = R / 2, kub = new Map(), klucz = (x, y) => `${Math.floor(x / bok)}|${Math.floor(y / bok)}`;
  for (let i = 0; i < n; i++) { const k = klucz(S[i][0], S[i][1]); let l = kub.get(k); if (!l) kub.set(k, l = []); l.push(i); }
  const wZasiegu = (L, f) => { for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const l = kub.get(`${Math.floor(L.x / bok) + a}|${Math.floor(L.y / bok) + b}`); if (l) for (const i of l) f(i); } };
  const zysk = (L, promienie) => {
    let w = 0;
    wZasiegu(L, (i) => {
      const q = S[i], e = oswietlenie(L, q[0], q[1], q[2], q[3], q[4], q[5], T.moc, T.sufit);
      if (!(e > 0.01)) return;
      const dobre = Math.min(E[i] + e, T.cel) - Math.min(E[i], T.cel), zle = Math.max(0, E[i] + e - T.najwiecej) - Math.max(0, E[i] - T.najwiecej);
      let v = dobre - T.kara * zle;
      if (promienie) { const x = q[0] + q[3] * 0.5 - L.x, y = q[1] + q[4] * 0.5 - L.y, z = q[2] + q[5] * 0.5 - L.z; if (B.zaslania(L.x, L.y, L.z, x, y, z, 0.985)) v = -T.przeciek * Math.min(e, T.cel); }
      w += v;
    });
    return w;
  };
  // miejsca: połowa +y, na nośnej blasze z dala od wież; prawa burta to lustro
  const K = [], krok = Math.max(1.5, dl / 60), zG = o.z1 + 20;
  const blacha = (x, y) => { if (!B.pion(x, y, zG) || B.nz < T.polac || !nosna(d, B.o)) return null; const w = { W: [x, y, B.zt], n: [B.nx, B.ny, B.nz], obj: B.o }; return wieze.some((t) => (t.x - x) ** 2 + (t.y - y) ** 2 < (1.35 * t.r) ** 2 && Math.abs(t.z - w.W[2]) < 3 * t.r) ? null : w; };
  for (let x = o.x0 + 0.5 * krok; x < o.x1; x += krok) for (let y = os + 0.35 * krok; y < o.y1; y += krok) {
    const L = blacha(x, y), P = L && blacha(x, 2 * os - y);
    if (!P || L.n[0] * P.n[0] - L.n[1] * P.n[1] + L.n[2] * P.n[2] < 0.85 || Math.abs(L.W[2] - P.W[2]) > 0.05 * R) continue;
    for (let k = 0; k < 8; k++) for (const h of T.maszt) {
      const kat = k * Math.PI / 4, l = lampa(L.W, L.n, kat, R, szklo, L.obj, 1, h), p = lampa(P.W, P.n, kat, R, szklo, P.obj, -1, h);
      if (!stoi(B, l, wieze) || !stoi(B, p, wieze)) continue;
      K.push({ l, p, w: zysk(l, false) + zysk(p, false) });
      break;
    }
  }
  // zachłannie, leniwie: zysk każdej lampy może tylko maleć, więc przelicza się tylko czoło listy
  const out = [];
  while (out.length < N && K.length) {
    K.sort((a, b) => b.w - a.w);
    let wziete = null;
    for (let proby = 0; proby < 5000 && !wziete; proby++) {
      const c = K[0];
      if (!(c.w > 0.004 * n)) break;
      const w = zysk(c.l, true) + zysk(c.p, true);
      if (w >= (K[1]?.w ?? 0) * 0.999) { c.w = w; wziete = K.shift(); break; }
      c.w = w; K.sort((a, b) => b.w - a.w);
    }
    if (!wziete) break;
    out.push(wziete.l, wziete.p);
    for (const L of [wziete.l, wziete.p]) wZasiegu(L, (i) => { const q = S[i]; E[i] += oswietlenie(L, q[0], q[1], q[2], q[3], q[4], q[5], T.moc, T.sufit); });
    for (let i = K.length - 1; i >= 0; i--) { const a = K[i].l, b = wziete.l; if ((a.x - b.x) ** 2 + (a.y - b.y) ** 2 < (T.rozstaw * R) ** 2 && a.ax * b.ax + a.ay * b.ay + a.az * b.az > 0.3) K.splice(i, 1); }
  }
  stat.po = czytelne();
  let jasne = 0; for (let i = 0; i < n; i++) if (E[i] > T.najwiecej) jasne++;
  stat.jasne = jasne / n;
  return { lampy: out, stat };
}
