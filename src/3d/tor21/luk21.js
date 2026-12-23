// OBWÓD TORU W OBRAZIE (czyste, bez three): gdzie na łuku i na zjeździe do miasta A stoją przęsła i jak je wygiąć. Drogę zna
// `src/game/tor21/obwod21.js`; tu powstają miejsca części (raz na trasę), dane wygięcia dla karty i ruch iglicy zwrotnicy.
//
// Część jest prosta jak każde przęsło (X od −946 do 946). Karta gnie ją wzdłuż łuku: środek części to poza drogi, a dalej liczy się
// krzywizna w osiach środka i skręcenie na metr (`ustawienie` w `materialToru.js`). Przy najciaśniejszym łuku (90 km) błąd na końcu części ma
// ułamek metra, więc sąsiednie przęsła schodzą się bez uskoku.
import { S_OBWODU, Z_TORU } from '../../game/tor21/trasa21.js';
import { IGLICA } from '../../game/tor21/obwod21.js';
import { TRYB } from './rozklad21.js';

const L = 1892, H = 700;
/** Miejsca w buforze zajęte przez rzeczy, które jadą: 0 — platforma gracza. */
export const MIEJSCE_GRACZA = 0, STALE_MIEJSCA = 1;
/** Droga na obwodzie zapisana dla karty: zaczyna się daleko od dróg na ringu, więc światło platformy nie trafi na obcą szynę. */
export const DROGA_OBWODU = 3e6;

/** Lustro `ustawienie` dla miejsca na obwodzie: punkt części → metry względem środka ringu. `m` — { x, y, z, kurs, kat, roll, skret, ky, kz }. */
export function wygnijPunkt(m, p, wy = [0, 0, 0]) {
  const x = p[0], d = m.skret * x, cd = Math.cos(d), sd = Math.sin(d), a = p[1] * cd - p[2] * sd, b = p[1] * sd + p[2] * cd, X = x * (1 - m.ky * a - m.kz * b), y = a + m.ky * x * x / 2, z = b + m.kz * x * x / 2;
  const c = Math.cos(m.roll), s = Math.sin(m.roll), Y = y * c - z * s, Z = y * s + z * c, ck = Math.cos(m.kat), sk = Math.sin(m.kat), q = X * ck - Z * sk, co = Math.cos(m.kurs), so = Math.sin(m.kurs);
  wy[0] = m.x + q * co - Y * so; wy[1] = m.y + q * so + Y * co; wy[2] = m.z + X * sk + Z * ck; return wy;
}

/**
 * Miejsca przęseł obwodu. `opis.obwod` z zestawu: `luk` — części kolejnych przęseł łuku (wzór na `luk.length` przęseł), `zjazd` — części zjazdu
 * liczone od końca, `podpora` — słup pod zjazdem. Bez opisu (stary zestaw) albo bez obwodu w trasie lista jest pusta.
 */
export function utworzLuk({ trasa, opis, czesci }) {
  const O = trasa.obwod, wzor = opis.obwod, elementy = [], K = trasa.o.krok;
  if (O && wzor) {
    const ile = Math.round(O.uPowrotu / K), dl = O.uPowrotu / ile, n = wzor.luk.length;
    for (let i = 0; i < ile; i++) elementy.push({ u: (i + .5) * dl, skala: dl / K, ids: wzor.luk[i < ile / 2 ? i : n - ile + i], zjazd: false });
    const ile2 = Math.floor((O.koniec - O.uZjazdu) / K), m = wzor.zjazd.length; for (let i = 0; i < ile2; i++) elementy.push({ u: O.koniec - (i + .5) * K, skala: 1, ids: wzor.zjazd[Math.min(i, m - 1)], zjazd: true });
  }
  const bufor = new Float32Array(8 * (STALE_MIEJSCA + elementy.length)), A = {}, B = {}, C = {}, os = (p) => { const c = Math.cos(p.kurs), s = Math.sin(p.kurs), ck = Math.cos(p.kat), sk = Math.sin(p.kat), cr = Math.cos(p.przechyl), sr = Math.sin(p.przechyl), l = [-s, c, 0], g = [-c * sk, -s * sk, ck]; return { l: l.map((v, i) => v * cr + g[i] * sr), g: g.map((v, i) => v * cr - l[i] * sr) }; };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  function ustaw(e, a) {
    const u = Math.max(H, Math.min(O.koniec - H, e.u)), P = O.poza(u, 0, 0, A, a), p = O.poza(u - H, 0, 0, B, a), q = O.poza(u + H, 0, 0, C, a), o = os(P), op = os(p), oq = os(q), k = [q.x - 2 * P.x + p.x, q.y - 2 * P.y + p.y, q.z - 2 * P.z + p.z].map((v) => v / (H * H)), S = O.poza(e.u, 0, 0, A, a);
    e.x = S.x; e.y = S.y; e.z = S.z; e.kurs = S.kurs; e.kat = S.kat; e.roll = S.przechyl; e.ky = dot(k, o.l); e.kz = dot(k, o.g); e.skret = (Math.asin(dot(oq.l, o.g)) - Math.asin(dot(op.l, o.g))) / (2 * H);
    wpisz(e.miejsce, e);
  }
  function wpisz(i, e) { const o = i * 8; bufor[o] = e.roll; bufor[o + 1] = e.skret; bufor[o + 2] = e.ky; bufor[o + 3] = e.kz; bufor[o + 4] = e.kat; }
  elementy.forEach((e, i) => {
    e.miejsce = STALE_MIEJSCA + i; e.tryb = TRYB.wiraz + e.miejsce; e.czesci = e.ids.map((id) => czesci.get(id)).filter(Boolean); e.iglica = !e.zjazd && e.u - K / 2 < IGLICA;
    e.szyna = e.czesci.find((c) => c.dodatki?.fala) ?? null; e.pudlo = [-L / 2, -500, -900, L / 2, 500, 500]; for (const c of e.czesci) for (let k = 0; k < 3; k++) { e.pudlo[k] = Math.min(e.pudlo[k], c.pudlo[k]); e.pudlo[k + 3] = Math.max(e.pudlo[k + 3], c.pudlo[k + 3]); }
    e.promien = Math.hypot(L / 2, Math.max(-e.pudlo[1], e.pudlo[4]), Math.max(-e.pudlo[2], e.pudlo[5])); ustaw(e, 1);
  });
  // Słupy zjazdu: od wręgi pod pasem powrotnym do brzucha szyny, co przęsło, póki jest pod nią dość miejsca.
  const slupy = [], slup = wzor?.podpora && czesci.get(wzor.podpora.czesc);
  if (O && slup) for (const e of elementy) { if (!e.zjazd) continue; const h = e.z - Z_TORU - wzor.podpora.gora - wzor.podpora.dol; if (h > wzor.podpora.najnizszy) slupy.push({ czesc: slup, x: e.x, y: e.y, z: Z_TORU + wzor.podpora.dol, kurs: e.kurs, h, s: e.u, promien: h / 2 + 400 }); }

  let podniesiona = 1;
  /** Iglica na wysokości `a` (0 — schowana w szynie głównej). True, gdy bufor się zmienił. */
  function iglica(a) {
    if (Math.abs(a - podniesiona) < 1e-5) return false;
    podniesiona = a; for (const e of elementy) if (e.iglica) ustaw(e, a);
    return true;
  }
  /** Platforma gracza na obwodzie: sztywna, więc niesie sam przechył i pochylenie. */
  function gracz(kat, roll) { bufor[MIEJSCE_GRACZA * 8] = roll; bufor[MIEJSCE_GRACZA * 8 + 4] = kat; }
  return { elementy, slupy, bufor, iglica, gracz, get podniesiona() { return podniesiona; }, ileIglicy: elementy.filter((e) => e.iglica).length, droga: (s, s0) => s - s0 + DROGA_OBWODU, S_OBWODU };
}
