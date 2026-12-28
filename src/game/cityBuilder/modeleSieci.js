// City builder — MODELE NA TRASIE linii i rur: który model z zestawu `tn-bo-siec-*` stoi w którym miejscu. Czysty JS, bez three i DOM.
//
// Kształt trasy daje `trasaPolaczen.js`. Przewody i same rury rysuje `dema/budowa-miasta/polaczenia3D.js`, a wszystko, co stoi, to zwykłe budowle miasta.
// Oś trasy to +X modelu. Początek układu: słupy, wejście w ziemię, przepompownia i stacje na gruncie, podpory i armatura na osi rury.
import { TRASA_3D, punktTrasy } from './trasaPolaczen.js';
import { koniecPolaczenia } from './polaczeniaBudowy.js';

const z = Object.freeze, M = (n) => `tn-bo-siec-${n}`;
export const MODELE_SIECI = z(['slup', 'slup-mocny', 'slup-koncowy', 'podpora', 'podpora-woda', 'armatura', 'gardlo', 'pompownia', 'stacja-prad', 'stacja-woda'].map(M));
export const SIEC_3D = z({
  /** Załamanie trasy, od którego stoi mocny słup [rad]; armatura co tyle przęseł; pompownia co tyle metrów, na ilu metrach rura ma iść równo; stacja: szerokość, głębokość, odsunięcie od końca [m]. */
  zalamanie: 0.2, armatura: 8, pompownia: 400, rowno: 14, stacja: z({ dl: 6.5, gl: 5, bok: 7.5, wglab: 4.2 })
});
/** `dach` stanu słupa o wysokości `h` (24–72 m). Karta wygładza go przez `smoothstep`, więc bierzemy odwrotność. */
export const dachSlupa = (h) => { const q = Math.min(1, Math.max(0, (h - 24) / 48)); return 0.5 - Math.sin(Math.asin(1 - 2 * q) / 3); };
/** Lampki: 0 — czynna, 1 — przeciążona, 2 — urwana. `q` — wpis `stanPolaczen`; zbędna linia nie jest zepsuta. */
export const scenaSieci = (q) => (q?.stan === 'urwane' ? 2 : q?.przeciazona ? 1 : 0);

const kat = (a) => Math.atan2(Math.sin(a), Math.cos(a));
/** [początek, koniec]: czy połączenie `q` kończy się na innym tego samego rodzaju. Dla `geometriaTrasy` (`styk`). */
export const stykiTrasy = (stan, q) => [q.p[0], q.p[q.p.length - 1]].map((P) => koniecPolaczenia(stan, P, q.rodzaj, q.id)?.typ === 'polaczenie');

/** Mała stacja przy ulicy, na której kończy się trasa: { x, y, obrot } albo null, gdy obok nie ma miejsca. */
function stacja(stan, P, zajete) {
  const k = koniecPolaczenia(stan, P);
  if (k?.typ !== 'droga') return null;
  const e = stan.krawedzie[k.e], A = stan.wezly[e.a], B = stan.wezly[e.b], L = Math.sqrt((B.x - A.x) ** 2 + (B.y - A.y) ** 2) || 1, tx = (B.x - A.x) / L, ty = (B.y - A.y) / L, S = SIEC_3D.stacja;
  const zn = (P[0] - A.x) * -ty + (P[1] - A.y) * tx >= 0 ? 1 : -1, nx = -ty * zn, ny = tx * zn;                      // w bok od ulicy
  for (const b of [S.bok, -S.bok]) {
    const x = P[0] + tx * b + nx * S.wglab, y = P[1] + ty * b + ny * S.wglab;
    let wolne = true;
    for (const i of [-0.5, 0, 0.5]) for (const j of [-0.5, 0, 0.5]) if (zajete(x + tx * S.dl * i + nx * S.gl * j, y + ty * S.dl * i + ny * S.gl * j)) wolne = false;
    if (wolne) return { x, y, obrot: kat(Math.atan2(ny, nx) - Math.PI / 2) };                                      // front (−Y) do ulicy
  }
  return null;
}

/**
 * Modele połączenia `q` o kształcie `g` (`geometriaTrasy`): [{ id, model, x, y, z, obrot, s, dach? }] po kolei wzdłuż trasy. `s` — kiedy dojedzie tam budowa.
 * `teren` — jak dla `geometriaTrasy` ({ wys, zajete }).
 */
export function modeleTrasy(stan, q, g, { wys, zajete = () => '' }) {
  const out = [], dodaj = (co, x, y, zz, obrot, s, dach) => out.push({ id: `siec/${q.id}/${out.length}`, model: M(co), x, y, z: zz, obrot: kat(obrot), s, ...(dach === undefined ? {} : { dach }) });
  if (g.blad) return out;
  const styk = stykiTrasy(stan, q), c = [0]; for (let i = 1; i < q.p.length; i++) c.push(c[i - 1] + Math.sqrt((q.p[i][0] - q.p[i - 1][0]) ** 2 + (q.p[i][1] - q.p[i - 1][1]) ** 2));
  const blisko = (a, b) => Math.abs(a - b) < 0.5, poczatki = g.odcinki.filter((o) => !o.pod).map((o) => o.od), konce = g.odcinki.filter((o) => !o.pod).map((o) => o.do);
  if (q.rodzaj === 'linia') for (const w of g.slupy) {
    const od = poczatki.some((s) => blisko(s, w.s)) && !(blisko(w.s, 0) && styk[0]), po = konce.some((s) => blisko(s, w.s)) && !(blisko(w.s, g.L) && styk[1]);
    const a = punktTrasy(q.p, c, Math.max(0, w.s - 1)), b = punktTrasy(q.p, c, Math.min(g.L, w.s + 1)), zal = Math.abs(kat(Math.atan2(b[3], b[2]) - Math.atan2(a[3], a[2]))) > SIEC_3D.zalamanie;
    dodaj(od || po ? 'slup-koncowy' : zal ? 'slup-mocny' : 'slup', w.x, w.y, w.z, od && !po ? w.kat + Math.PI : w.kat, w.s, dachSlupa(w.h));
  } else {
    const P = g.podpory, R = TRASA_3D.rura, prosto = (i) => i > 0 && Math.abs(kat(P[i].kat - P[i - 1].kat)) < 0.01 && P[i].s - P[i - 1].s < R.podpora * 1.6;
    // przepompownie: suchy, równy kawałek co kilkaset metrów
    const pompy = []; let od = SIEC_3D.pompownia / 2;
    for (let i = 1; i < P.length; i++) {
      const A = P[i - 1], B = P[i], s = (A.s + B.s) / 2;
      if (s < od || A.woda || B.woda || !prosto(i) || g.L - s < 40) continue;
      const x = (A.x + B.x) / 2, y = (A.y + B.y) / 2, zr = (A.z1 + B.z1) / 2, k = A.kat, h = SIEC_3D.rowno / 2;
      let rowno = Math.abs(A.z1 - B.z1) < 0.25;
      for (const u of [-h, 0, h]) for (const v of [-4, 0, 4]) { const X = x + Math.cos(k) * u - Math.sin(k) * v, Y = y + Math.sin(k) * u + Math.cos(k) * v; if (Math.abs(zr - R.nad - wys(X, Y)) > 0.45 || zajete(X, Y)) rowno = false; }
      if (rowno) { pompy.push({ s, x, y, z: zr - R.nad, kat: k }); od = s + SIEC_3D.pompownia; }
    }
    const wPompie = (s) => pompy.some((p) => Math.abs(p.s - s) < SIEC_3D.rowno / 2);
    let co = SIEC_3D.armatura / 2;
    const lista = [...pompy.map((p) => ['pompownia', p.x, p.y, p.z, p.kat, p.s])];
    P.forEach((p, i) => {
      if (!wPompie(p.s)) lista.push([p.woda ? 'podpora-woda' : 'podpora', p.x, p.y, p.z1, p.kat, p.s]);
      if (i && ++co >= SIEC_3D.armatura && prosto(i) && Math.abs(p.z1 - P[i - 1].z1) < 0.2 && !wPompie((p.s + P[i - 1].s) / 2)) { co = 0; const a = P[i - 1]; lista.push(['armatura', (a.x + p.x) / 2, (a.y + p.y) / 2, (a.z1 + p.z1) / 2, p.kat, (a.s + p.s) / 2]); }
    });
    for (const o of g.odcinki) if (!o.pod) for (const [s, tyl] of [[o.od, true], [o.do, false]]) {
      if ((blisko(s, 0) && styk[0]) || (blisko(s, g.L) && styk[1])) continue;
      const w = punktTrasy(q.p, c, s), zg = wys(w[0], w[1]); lista.push(['gardlo', w[0], w[1], zg, Math.atan2(w[3], w[2]) + (tyl ? Math.PI : 0), s]);
    }
    for (const w of lista.sort((a, b) => a[5] - b[5])) dodaj(...w);
  }
  [q.p[0], q.p[q.p.length - 1]].forEach((P, i) => { const m = !styk[i] && stacja(stan, P, zajete); if (m) dodaj(q.rodzaj === 'linia' ? 'stacja-prad' : 'stacja-woda', m.x, m.y, wys(m.x, m.y), m.obrot, i ? g.L : 0); });
  return out;
}
