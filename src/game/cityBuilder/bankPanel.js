// City builder — BANK DLA PANELU I STRONY: oferty, prognoza przed wzięciem pożyczki, wzięcie, wcześniejsza spłata. Zasady — `bankMiasta.js`.
// Czysty JS, bez three, DOM i Math.random.
//
// WPIĘCIE (strona): `hak.bank = { dane: () => daneBanku(gosp, budzet, miasto.stan), wez: (klucz) => wezPozyczke(gosp, budzet, miasto.stan,
// klucz), splac: (nr) => splacPozyczke(gosp, budzet, nr) }`. Raty, zapis i dług idą same przez `krokBudzetu` i `G.podatki`.
import { BUDZET } from './budzetBudowy.js';
import { bilansMiasta } from './podatkiBudzetu.js';
import { BANK, stanBanku, ocenaKolonii, stopaOceny, ofertyBanku, limitDlugu, dlugBanku, ratyMiesieczne, dopiszPozyczke, kwotaSplaty, usunPozyczke } from './bankMiasta.js';

const wplywy = (bil) => bil.przychod.reduce((s, w) => s + w[1], 0);
const nazwa = (klucz) => BANK.oferty.find((o) => o.klucz === klucz)?.nazwa || 'Pożyczka';

/** Czy panel banku ma co pokazać: bank stoi albo miasto coś spłaca. */
export const bankObudzony = (G) => stanBanku(G).stan !== 'brak' || G.podatki.bank.czynne.length > 0;

/**
 * Prognoza oferty przy dzisiejszych wpływach i kosztach: ile zostanie miesięcznie po ratach (`poRatach`) i po ilu miesiącach skończą się
 * pieniądze (`zabraknie`, null — nie zabraknie przed końcem spłaty), gdyby gracz wydał całą pożyczkę.
 */
function prognoza(o, bil, konto) {
  const poRatach = bil.roznica - o.rata;
  let zabraknie = null;
  if (poRatach < 0) { const m = Math.floor(Math.max(0, konto) / -poRatach) + 1; if (m <= o.miesiecy) zabraknie = m; }
  return { poRatach, zabraknie };
}

/** Komplet danych panelu banku. */
export function daneBanku(G, b, stan) {
  const K = G.podatki.bank, bil = bilansMiasta(G, stan), B = stanBanku(G), O = ocenaKolonii(K, G.renoma), w = wplywy(bil);
  return {
    bank: B, konto: b.konto, roznica: bil.roznica, ocena: O, stopa: stopaOceny(O.ocena), dlug: dlugBanku(K), limit: limitDlugu(O.ocena, w), raty: ratyMiesieczne(K),
    oferty: ofertyBanku(K, G, w, b.konto).map((o) => ({ ...o, prognoza: prognoza(o, bil, b.konto) })),
    czynne: K.czynne.map((p) => ({ ...p, nazwa: nazwa(p.klucz), splata: kwotaSplaty(p), stac: b.konto >= kwotaSplaty(p) }))
  };
}
/** Bierze pożyczkę: { ok, kwota, powod }. */
export function wezPozyczke(G, b, stan, klucz) {
  const K = G.podatki.bank, o = ofertyBanku(K, G, wplywy(bilansMiasta(G, stan)), b.konto).find((q) => q.klucz === klucz);
  if (!o || !o.wolno || b.przegrana) return { ok: false, kwota: 0, powod: o ? o.powod || 'Kolonia zbankrutowała.' : 'Nie ma takiej oferty.' };
  dopiszPozyczke(K, o, 1 - b.czasMiesiaca / BUDZET.miesiacS);
  b.konto += o.kwota; G.podatki.miesiac.pozyczki += o.kwota;
  return { ok: true, kwota: o.kwota, powod: '' };
}
/** Spłaca pożyczkę `nr` od razu: { ok, kwota, powod }. Działa także bez banku. */
export function splacPozyczke(G, b, nr) {
  const K = G.podatki.bank, p = K.czynne.find((q) => q.nr === nr);
  if (!p) return { ok: false, kwota: 0, powod: 'Nie ma takiej pożyczki.' };
  const v = kwotaSplaty(p);
  if (b.konto < v) return { ok: false, kwota: v, powod: 'Za mało pieniędzy na spłatę całości.' };
  usunPozyczke(K, nr);
  b.konto -= v; G.podatki.miesiac.pozyczki -= v;
  return { ok: true, kwota: v, powod: '' };
}
