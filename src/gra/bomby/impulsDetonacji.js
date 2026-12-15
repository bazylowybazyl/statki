// Optyka detonacji. Wspólne pule poświat i fal DIST obsługuje ObrazBomb.
// Czasy w sekundach od zapłonu, wymiary w promieniach kuli. Powrót to wyłącznie obraz.
import { los } from '../../3d/bomby/efektyBomb3D.js';

export const ATOM = {
  kolor: [1, 0.32, 0.055], czas: 0.105, zasieg: 3.8, drobiny: 88, zycie: 1.26,
  powrotOd: 0.94, powrotDo: 1.68, promien: 3.1, sila: 13
};
export const PLAZMA = {
  kolor: [0.045, 0.38, 1], czas: 0.085, zasieg: 3.1, drobiny: 64, zycie: 0.82,
  powrotOd: 0.64, promien: 2.85, sila: 17
};
export const REAKTOR = {
  kolor: [0.12, 0.71, 1], czas: 0.105, zasieg: 4.5, drobiny: 80, zycie: 1.42,
  powrotOd: 0.56, powrotDo: 1.08, promien: 4.1, sila: 14
};

// Nierówne wiązki rozżarzonych kropli. Raz wybrane kierunki, prędkości i opóźnienia.
// Obrót z ziarna zdarzenia. W pauzie i po zmianie wariantu drobiny leżą w tych samych miejscach.
const losuj = los(0x93f1b6);
const drobiny = [];
const liczbaDrobin = Math.max(ATOM.drobiny, PLAZMA.drobiny, REAKTOR.drobiny);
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

/** Wiek od zapłonu. Plazma kończy powrót w chwili zapadnięcia kuli. */
export function impulsDetonacji(obraz, w, profil, t, R, powrotDo = profil.powrotDo) {
  if (t < 0 || t > Math.max(profil.zycie, powrotDo) || obraz.trybDetonacji === 'klasyczny') return;
  const { x, y, z } = w, e = obraz.efekty;
  const oko = obraz._oko, kier = obraz._kam.przod;
  const glebia = (x - oko[0]) * kier[0] + (y - oko[1]) * kier[1] + (z - oko[2]) * kier[2];
  if (glebia <= 0) return;
  // Białe centrum gaśnie pierwsze. Szersza, barwna łuna odsłania powierzchnię kuli.
  // Limit rozmiaru przy bardzo bliskiej kamerze. Bez podnoszenia ekspozycji całego kadru.
  if (t < profil.czas * 4) {
    const a = Math.max(0, t / profil.czas - 0.25), k = Math.exp(-a * a);
    const r = Math.min(R, 0.11 * glebia);
    const cr = profil.kolor[0], cg = profil.kolor[1], cb = profil.kolor[2];
    if (k > 0.002) e.swiatlo(x, y, z, x, y, z, r * (0.94 + 0.26 * a), 1, 0.97, 0.93, 8.5 * k, 3);
    const luna = Math.exp(-a * 1.25);
    e.swiatlo(x, y, z, x, y, z, r * profil.zasieg * (1 - 0.18 * k), cr, cg, cb, 1.35 * luna, 3);
    if (profil === REAKTOR) obraz._swiatlo(x, y, z, cr, cg, cb, 75 * luna, R * 13);
  }
  if (t < profil.zycie) wyrzut(e, w, profil, t, R);
  if (profil === REAKTOR && t < profil.powrotOd) {
    const u = t / profil.powrotOd, r = R * profil.promien * u * (2 - u);
    obraz._fala(w, r, 0.32 * R + 0.06 * r, 25 * (1 - u * u));
  }
  if (obraz.trybDetonacji !== 'powrot' || t <= profil.powrotOd || t >= powrotDo) return;
  // Powłoka biegnie do wewnątrz z przeciwnym znakiem przesunięcia. Gasimy ją na obu końcach,
  // by nie powstała nagła krawędź ani szpilka w chwili przejścia przez środek.
  const u = (t - profil.powrotOd) / (powrotDo - profil.powrotOd);
  const r = R * profil.promien * (1 - u * u);
  obraz._fala(w, r, Math.min(0.35 * r, 0.23 * R + 0.06 * r), -profil.sila * Math.sin(Math.PI * u));
}
