// Prawdziwa kamera gry (`krokKamery`) nad prawdziwą sceną fizyki kolei ringu: okręt z `scenaToru`, ring z `ringZKoleja`, stan kadru z migawki toru, tak jak w kleju
// (`src/gra/tor/modul.js`). Do testów i pomiarów kadru na całych przebiegach: przejęcie, stacja, zjazd, tunel, powrót i oddanie sterów.
import { krokKamery, przelaczTryb, rzutNaEkran, utworzKamere } from '../../src/gra/kamera.js';
import { utworzKadrRingu } from '../../src/gra/stocznia/kadrRingu.js';
import { KAMERA_TORU, stanKadru, utworzKadrToru } from '../../src/gra/tor/kadrToru.js';
import { zblizenieDoku } from '../../src/gra/tor/stanToru.js';
import { krokPedu, utworzPed } from '../../src/gra/tor/pedToru.js';
import { KADLUBY, scenaToru } from './scenaToru.mjs';

const DEG = Math.PI / 180, kat = (a, b) => Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) / DEG;
/** Długość kadłuba [m] z danych, z których klej wybiera platformę. */
export const dlugosc = (okret) => KADLUBY[okret].x1 - KADLUBY[okret].x0;

/**
 * Gra z kamerą. `ring` — wynik `ringZKoleja`, `poza` — skąd okręt zaczyna (jak w `scenaToru`), `zoom` — wysokość kadru gracza [m]. `G.klatka()` robi krok fizyki i klatkę kamery;
 * `G.k` kamera, `G.K` kadr toru, `G.S` scena, `G.q` ostatnia klatka: { s, bok, z — oko w osiach ringu, nad — nad osią szyny, ekran — okręt na ekranie, obrot, wPionie, wPoziomie [°/s], odl }.
 */
export function kameraKolei(ring, okret, poza = {}, { W = 1920, H = 1080, zoom = 4800, plan = { orbita: ring.o, srodek: ring.uklad.srodekRingu } } = {}) {
  const S = scenaToru(okret, { ...poza, plan }), uklad = ring.uklad, T = S.T, o = T.o, kd = KADLUBY[okret], K = uklad.kadrToru = utworzKadrToru(T, { dl: dlugosc(okret), nad: kd.nad }), k = utworzKamere(W, H), P = utworzPed();
  k.ring = utworzKadrRingu(uklad); k.zoom = k.zoomCel = H / zoom; K.ped = P; P.sila = 1;
  // scena fizyki ma swój początek tam, gdzie wynika z danych trasy: x sceny = środek ringu − dane
  const u = { X: uklad.srodekRingu.x - S.d.x, Y: uklad.srodekRingu.y - S.d.y }, we = { u, dt: 1 / 60, poza: [0, 0, 0], v: [0, 0], R: null }, G = { S, k, K, T, P, u, q: null, n: 0 };
  const Z = {};
  G.miejsce = (x, y, z) => { const X = x - uklad.srodekRingu.x, Y = y - uklad.srodekRingu.y; let s = (o.kat - Math.atan2(Y, X)) * o.r; s -= o.obwod * Math.round((s - 7e5) / o.obwod); return { s, bok: Math.hypot(X, Y) - o.r, z }; };
  G.klatka = () => {
    const f0 = G.q?.przod, g0 = G.q?.gora, az0 = G.q?.poziom, m = S.sc; m.krok(); const st = S.migawka(); stanKadru(K, st); zblizenieDoku(K, K.najblizejOkretu, KAMERA_TORU.najblizej, 1 / 60); krokPedu(P, st, T, 1 / 60, k.tryb === 'wolna');
    const r = S.g.model.ramaM, b = S.b; we.poza[0] = r.o[0]; we.poza[1] = r.o[1]; we.poza[2] = r.o[2]; we.R = r.R; we.v[0] = b.vel.x; we.v[1] = b.vel.y;
    const c = krokKamery(k, we), e = c.position, p = S.zero(), X = u.X + p[0], Y = u.Y + p[1], ekran = rzutNaEkran(c, u.X + r.o[0], u.Y + r.o[1], r.o[2], {}), M = G.miejsce(e.x, e.y, e.z), przod = [...c.przod], gora = [...c.gora];
    const poziom = Math.atan2(przod[1], przod[0]) / DEG, pion = Math.asin(Math.max(-1, Math.min(1, przod[2]))) / DEG, dAz = az0 === undefined ? 0 : ((poziom - az0 + 540) % 360) - 180;
    let nad = NaN; if (st?.trzyma) { const q = T.odcinek(st.s); if (q.zRingu || q.nr === 0) { q.poza(q.zRingu ? q.zRingu(M.s) : M.s, 0, 0, Z); nad = M.z - Z.z; } }
    G.q = { ...M, nad, ekran: [ekran.x / W, ekran.y / H, ekran.przed], przod, gora, poziom, pion, obrot: f0 ? Math.max(kat(przod, f0), kat(gora, g0)) * 60 : 0, wPoziomie: Math.abs(dAz) * 60, wPionie: G.q ? Math.abs(pion - G.q.pion) * 60 : 0, odl: c.odleglosc,
      fov: c.fov, near: c.near, cam: c, st, faza: st?.kolejka?.faza ?? (st?.trzyma ? 'jazda' : '-'), okret: G.miejsce(X, Y, p[2]), g: K.poklad?.g ?? 0, t: G.n++ / 60, szer: dlugosc(okret) / (2 * c.odleglosc * Math.tan(c.fov * DEG / 2) * W / H) };
    return G.q;
  };
  /** Klatki, aż `war()`; `co(q)` na każdą. → sekundy. */
  G.do = (war, maks, opis, co = null) => { let n = 0; do { if (n++ > maks * 60) throw new Error(`${opis}: nie po ${maks} s (${JSON.stringify({ faza: G.q?.faza, s: G.q?.st?.s, v: G.q?.st?.v })})`); const q = G.klatka(); co?.(q); } while (!war()); return n / 60; };
  G.przelacz = (tryb) => przelaczTryb(k, tryb);
  return G;
}
