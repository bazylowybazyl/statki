// dema/tarcza-wyglad/strzal.js — strzały w Atlasa prawdziwym prawem rdzenia gry (pole tarczy → dziura → płyty). Bez three i DOM.
import { BRONIE } from '../../src/okrety-szkielet/plyty/bron.js';
import { KLASA_TARCZY } from '../../src/okrety-szkielet/tarcze/tarcza.js';

/** Bronie dema: karta trafienia w kadłub, klasa trafienia pola, obrażenia pola (Atlas ma 18 000 HP) i lot smugi [j./s]. */
export const BRONIE_DEMA = Object.freeze({
  lekka: Object.freeze({ nazwa: 'Lekka', karta: BRONIE.lekka, klasa: KLASA_TARCZY.pd, pole: 30, v: 9000 }),
  ciezka: Object.freeze({ nazwa: 'Ciężka', karta: BRONIE.ciezka, klasa: KLASA_TARCZY.main, pole: 150, v: 7600 }),
  rakieta: Object.freeze({ nazwa: 'Rakieta', karta: BRONIE.rakieta, klasa: KLASA_TARCZY.special, pole: 900, v: 3600 })
});
/** Skąd leci salwa (rama okrętu: X dziób, Y lewa burta, Z góra). */
export const STRONY = Object.freeze({ prawa: [0.12, -1, 0.30], lewa: [0.12, 1, 0.30], dziob: [1, 0.16, 0.24], gora: [0.1, -0.35, 1] });
const _q = [0, 0, 0];

/** Kierunek świata → rama M okrętu. */
export function kierunekDoRamy(ok, d, out) {
  const R = ok.model.ramaM.R;
  out[0] = R[0] * d[0] + R[3] * d[1] + R[6] * d[2]; out[1] = R[1] * d[0] + R[4] * d[1] + R[7] * d[2]; out[2] = R[2] * d[0] + R[5] * d[1] + R[8] * d[2];
  return out;
}

/** Strzał (świat fizyki): { tarcza: true, x, y, z } | trafienie kadłuba | null. */
export function strzal(fiz, ok, bronId, o, d) {
  const B = BRONIE_DEMA[bronId], W = fiz.walka, k = kierunekDoRamy(ok, d, [0, 0, 0]);
  ok.model.doRamy(o[0], o[1], o[2], _q);
  const traf = fiz._promien(ok, _q[0], _q[1], _q[2], k[0], k[1], k[2]);
  const p = fiz.tarczeWl ? W.promienWPola([ok], o[0], o[1], o[2], d[0], d[1], d[2], traf ? traf.t : 1e5) : null;
  if (p && (!traf || p.t < traf.t)) {
    W.trafTarcze(ok, p.x, p.y, p.z, B.pole, B.klasa, bronId === 'rakieta' ? 1 : 0, -1, o[0] + d[0] * p.t, o[1] + d[1] * p.t, o[2] + d[2] * p.t, -1);
    return { tarcza: true, x: p.x, y: p.y, z: p.z };
  }
  return traf ? fiz._trafienie(ok, traf, B.karta, k, 0, 0) : null;
}

/** Droga [j.] do pola albo kadłuba (gdzie kończy się smuga); 1e9 — pudło. */
export function drogaDoCelu(fiz, ok, o, d) {
  const k = kierunekDoRamy(ok, d, [0, 0, 0]);
  ok.model.doRamy(o[0], o[1], o[2], _q);
  const traf = fiz._promien(ok, _q[0], _q[1], _q[2], k[0], k[1], k[2]);
  const p = fiz.tarczeWl ? fiz.walka.promienWPola([ok], o[0], o[1], o[2], d[0], d[1], d[2], traf ? traf.t : 1e5) : null;
  return Math.min(traf ? traf.t : 1e9, p ? p.t : 1e9);
}

/** Tor w punkt ramy M (c) z kierunku k (skąd leci), początek `droga` j. przed punktem, rozrzut kątowy `r`. */
export function torWPunkt(ok, c, k, droga, los, r = 0.10) {
  const m = ok.model, R = m.ramaM.R;
  let x = -k[0] + (los() - 0.5) * r, y = -k[1] + (los() - 0.5) * r, z = -k[2] + (los() - 0.5) * r;
  const l = Math.sqrt(x * x + y * y + z * z); x /= l; y /= l; z /= l;
  const s = [0, 0, 0]; m.zRamy(c[0], c[1], c[2], s);
  const d = [R[0] * x + R[1] * y + R[2] * z, R[3] * x + R[4] * y + R[5] * z, R[6] * x + R[7] * y + R[8] * z];
  return { o: [s[0] - d[0] * droga, s[1] - d[1] * droga, s[2] - d[2] * droga], d };
}
