// Optyka detonacji. Wspólne pule poświat i fal DIST obsługuje ObrazBomb.
// Czasy w sekundach od zapłonu, wymiary w promieniach kuli. Tor powrotu wspólny z ruchem blach.
import { los } from '../../3d/bomby/efektyBomb3D.js';
import { POWROT, promienPowrotu } from '../../okrety-szkielet/plyty/powrotFali.js';

export const ATOM = {
  kolor: [1, 0.32, 0.055], czas: 0.105, zasieg: 3.8, drobiny: 88, zycie: 1.26,
  ...POWROT.atom, sila: 13
};
export const PLAZMA = {
  kolor: [0.045, 0.38, 1], czas: 0.085, zasieg: 3.1, drobiny: 64, zycie: 0.82,
  ...POWROT.plazma, sila: 17
};
export const SUPERNOVA = {
  kolor: [0.47, 0.1, 1], czas: 0.11, zasieg: 3.1, drobiny: 112, zycie: 2.45,
  ...POWROT.supernova, sila: 23
};
export const REAKTOR = {
  kolor: [0.12, 0.71, 1], czas: 0.105, zasieg: 4.5, drobiny: 80, zycie: 1.42,
  ...POWROT.reaktor, sila: 14
};

// Nierówne wiązki rozżarzonych kropli. Raz wybrane kierunki, prędkości i opóźnienia.
// Obrót z ziarna zdarzenia. W pauzie i po zmianie wariantu drobiny leżą w tych samych miejscach.
const losuj = los(0x93f1b6);
const drobiny = [];
const liczbaDrobin = Math.max(ATOM.drobiny, PLAZMA.drobiny, REAKTOR.drobiny, SUPERNOVA.drobiny);
for (let i = 0; i < liczbaDrobin; i++) {
  const poprzednia = drobiny[i - i % 4];
  const a = poprzednia ? poprzednia.a + (losuj() - 0.5) * 0.21 : losuj() * 2 * Math.PI;
  const z = poprzednia ? Math.max(-1, Math.min(1, poprzednia.z + (losuj() - 0.5) * 0.22)) : 2 * losuj() - 1;
  const h = Math.sqrt(1 - z * z), opoznienie = 0.12 * losuj();
  drobiny.push({
    a, x: h * Math.cos(a), y: h * Math.sin(a), z, opoznienie,
    droga: 2.2 + 3.3 * losuj(), dlugosc: 0.04 + 0.16 * losuj(), szer: 0.009 + 0.017 * losuj(),
    czas: (1 - opoznienie) * (0.55 + 0.45 * losuj()), jasn: 2.2 + 5.5 * losuj()
  });
}

function wyrzut(e, w, profil, t, R) {
  const kat = w.ziarno * 2 * Math.PI, c = Math.cos(kat), s = Math.sin(kat);
  const plazma = profil === PLAZMA;
  for (let i = 0; i < profil.drobiny; i++) {
    const d = drobiny[i], u = (t / profil.zycie - d.opoznienie) / d.czas;
    if (u <= 0 || u >= 1) continue;
    const x = c * d.x - s * d.y, y = s * d.x + c * d.y, z = d.z;
    const r = R * (0.32 + d.droga * u * (1.7 - 0.7 * u));
    const ogon = r - R * d.dlugosc * (1.7 - 1.4 * u);
    const moc = d.jasn * Math.min(1, u * 10) * (1 - u * u);
    // Reaktor przechodzi od błękitu do pomarańczu rozżarzonego poszycia.
    const zimne = profil === REAKTOR ? Math.max(0, 1 - u * 3) : 0;
    e.swiatlo(w.x + x * r, w.y + y * r, w.z + z * r, w.x + x * ogon, w.y + y * ogon, w.z + z * ogon,
      R * d.szer * (1 - 0.5 * u), plazma ? 0.14 : 1 - 0.55 * zimne, plazma ? 0.6 : 0.49 - 0.33 * u + 0.33 * zimne,
      plazma ? 1 : 0.05 + 0.95 * zimne, moc, 0);
  }
}

// Pył niesiony z wyrzutem. Każda drobina ma inny punkt spotkania z powracającą falą.
// W chwili spotkania szybkość odśrodkowa spada do zera, później ogon zostaje na zewnątrz.
function pyl(e, w, p, t, R) {
  const czas = p.powrotDo - p.powrotOd;
  const kat = w.ziarno * 2 * Math.PI + 0.31, c = Math.cos(kat), s = Math.sin(kat);
  const zimny = p === PLAZMA;
  for (let i = 0; i < p.drobiny; i++) {
    const d = drobiny[i], start = 0.07 + d.opoznienie;
    if (t <= start) continue;
    const u = 0.1 + 0.51 * (d.droga - 2.2) / 3.3;
    const spotkanie = p.powrotOd + czas * u;
    const a = Math.min(1, (t - start) / (spotkanie - start));
    const b = Math.max(0, (t - spotkanie) / (p.powrotDo - spotkanie));
    const maxR = promienPowrotu(R * p.promien, u);
    const r = maxR * (0.17 + 0.83 * a * (2 - a) - 0.86 * b * b);
    const ogon = r + R * d.dlugosc * (2.1 * b - 0.65 * (1 - a));
    const x = c * d.x - s * d.y, y = s * d.x + c * d.y;
    const moc = d.jasn * Math.min(1, 4 * a) * (0.19 + 0.86 * b) * Math.min(1, 4 * (1 - b));
    e.swiatlo(w.x + x * r, w.y + y * r, w.z + d.z * r, w.x + x * ogon, w.y + y * ogon, w.z + d.z * ogon,
      R * d.szer * 0.8, zimny ? 0.26 : 1, zimny ? 0.76 : 0.49, zimny ? 1 : 0.18, moc, 0);
  }
}

// Powidok zapamiętuje rzut w chwili błysku. Ruch kamery nie przesuwa śladu za obiektem.
function obiektyw(o, w, p, t, R, glebia) {
  if (!w.obiektyw) {
    w.obiektyw = true;
    w.moc = 0;
    if (glebia <= 0 || t > p.czas * 2) return;
    const x = w.x - o._oko[0], y = w.y - o._oko[1], z = w.z - o._oko[2];
    const skala = 0.5 / (glebia * Math.tan(o._fovPersp * Math.PI / 360));
    const pr = o._kam.prawo, go = o._kam.gora;
    const u = (x * pr[0] + y * pr[1] + z * pr[2]) * skala / o._aspect;
    const v = (x * go[0] + y * go[1] + z * go[2]) * skala;
    const brzeg = Math.max(0, Math.min(1, (0.55 - Math.max(Math.abs(u), Math.abs(v))) * 5));
    w.u = 0.5 + u; w.v = 0.5 - v;
    w.r = Math.min(0.26, R * skala * 1.2);
    w.moc = brzeg * Math.min(1, w.r * 7.5);
  }
  if (!w.moc || !o.mocKamery) return;
  const moc = w.moc * o.mocKamery;
  const a = Math.max(0, t - 0.032);
  // Szczyt przez ok. dwie klatki w 60 Hz. Przy kilku detonacjach decyduje najsilniejsza.
  const ev = moc * (2.15 * Math.exp(-a * 26) + 0.65 * Math.exp(-a * 6.7));
  const slad = moc * 0.15 * Math.min(1, t / 0.085) * Math.exp(-a * 4.3) * Math.min(1, (1.1 - t) * 4);
  o.kadr.w = Math.max(o.kadr.w, ev);
  if (slad > o.slad.w) {
    o.kadr.set(w.u, w.v, w.r, o.kadr.w);
    o.slad.set(0.4 + p.kolor[0] * 0.6, 0.4 + p.kolor[1] * 0.6, 0.4 + p.kolor[2] * 0.6, slad);
  }
}

/** Wiek od zapłonu. Plazma kończy powrót w chwili zapadnięcia kuli. */
export function impulsDetonacji(obraz, w, profil, t, R) {
  const powrotDo = profil.powrotDo;
  if (t < 0 || t > Math.max(profil.zycie, powrotDo) || obraz.trybDetonacji === 'klasyczny') return;
  const { x, y, z } = w, e = obraz.efekty;
  const oko = obraz._oko, kier = obraz._kam.przod;
  const glebia = (x - oko[0]) * kier[0] + (y - oko[1]) * kier[1] + (z - oko[2]) * kier[2];
  if (t < 1.1) obiektyw(obraz, w, profil, t, R, glebia);
  if (glebia <= 0) return;
  // Białe centrum gaśnie pierwsze. Szersza, barwna łuna odsłania powierzchnię kuli.
  // Limit rozmiaru przy bardzo bliskiej kamerze.
  if (t < profil.czas * 4) {
    const a = Math.max(0, t / profil.czas - 0.25), k = Math.exp(-a * a);
    const r = Math.min(R, 0.11 * glebia);
    const cr = profil.kolor[0], cg = profil.kolor[1], cb = profil.kolor[2];
    if (k > 0.002) e.swiatlo(x, y, z, x, y, z, r * (0.94 + 0.26 * a), 1, 0.97, 0.93, 8.5 * k, 3);
    const luna = Math.exp(-a * (obraz.nowe && profil !== REAKTOR ? 2.6 : 1.25));
    e.swiatlo(x, y, z, x, y, z, r * profil.zasieg * (1 - 0.18 * k), cr, cg, cb, 1.35 * luna, 3);
    if (profil === REAKTOR) obraz._swiatlo(x, y, z, cr, cg, cb, 75 * luna, R * 13);
  }
  if (t < profil.zycie) wyrzut(e, w, profil, t, R);
  if (profil === REAKTOR && t < profil.powrotOd) {
    const u = t / profil.powrotOd, r = R * profil.promien * u * (2 - u);
    obraz._fala(w, r, 0.32 * R + 0.06 * r, 25 * (1 - u * u));
  }
  if (obraz.trybDetonacji !== 'powrot' || t >= powrotDo) return;
  pyl(e, w, profil, t, R);
  if (t <= profil.powrotOd) return;
  // Powłoka biegnie do wewnątrz z przeciwnym znakiem przesunięcia. Gasimy ją na obu końcach,
  // by nie powstała nagła krawędź ani szpilka w chwili przejścia przez środek.
  const u = (t - profil.powrotOd) / (powrotDo - profil.powrotOd);
  const r = promienPowrotu(R * profil.promien, u);
  obraz._fala(w, r, Math.min(0.35 * r, 0.23 * R + 0.06 * r), -profil.sila * Math.sin(Math.PI * u));
}
