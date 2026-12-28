// City builder — BANK I POŻYCZKI (zlecenie z 2026-12-28; słowa użytkownika z 2026-12-10: „przychod koszta roznica i pozyczki (jesli
// wybudowany bedzie bank)”). Czysty JS (przeglądarka i Node), bez three, DOM i Math.random.
//
// JAK TO DZIAŁA
//  - NOWĄ pożyczkę daje tylko czynny bank (prąd, woda, co najmniej połowa załogi). Zburzony albo ciemny bank nie kasuje długu: raty idą
//    dalej, wcześniejsza spłata też działa;
//  - OCENA kolonii (0–100) = część renomy + historia spłat. Od niej zależy oprocentowanie, które oferty są dostępne i limit długu. Bank
//    patrzy też na wpływy: dług najwyżej `razyWplywy` × miesięczne wpływy;
//  - RATA jest stała (odsetki maleją, kapitał rośnie) i schodzi przy rozliczeniu miesiąca. Pierwsze rozliczenie po wzięciu bierze same
//    odsetki za niepełny miesiąc, więc nie opłaca się brać pożyczki ani tuż po, ani tuż przed nim;
//  - NIEWYPŁACALNOŚĆ nie ma osobnej ścieżki: rata po prostu schodzi z konta, a konto poniżej zera rządzi się zwykłymi zasadami długu
//    (`BUDZET.dlug`). Miesiąc z ratą zakończony pod kreską psuje historię. Pomoc Terra Novy rozkłada resztę długu na dłużej.
//
// Stan `K` mieszka w `G.podatki.bank` i zapisuje się razem z podatkami. Panel i strona: `bankPanel.js`.
const z = Object.freeze;

export const BANK = z({
  /** Rodzaj budowli i część załogi, od której bank działa (tyle samo co `pilne` w `GOSPODARKA.budowle.bank`, pilnuje test). */
  rodzaj: 'bank', zaloga: 0.5,
  /** Oferty: kwota [kr], raty [miesiące gry], najniższa ocena kolonii. */
  oferty: z([
    z({ klucz: 'mala', nazwa: 'Mała pożyczka', kwota: 100_000, miesiecy: 6, ocena: 30 }),
    z({ klucz: 'srednia', nazwa: 'Pożyczka na dzielnicę', kwota: 300_000, miesiecy: 12, ocena: 45 }),
    z({ klucz: 'duza', nazwa: 'Wielka pożyczka', kwota: 700_000, miesiecy: 18, ocena: 65 })
  ]),
  /** Oprocentowanie miesięczne: przy ocenie 0 i 100. */
  stopa: z({ najwyzsza: 0.035, najnizsza: 0.012 }),
  /** Ocena: część renomy; historia — start, za ratę w terminie, za miesiąc z ratą pod kreską, po pomocy Terra Novy, granice. */
  ocena: z({ renoma: 0.6, start: 15, rata: 3, spoznienie: -12, poPomocy: -25, min: -40, max: 40 }),
  /** Limit długu razem: kr na punkt oceny i wielokrotność miesięcznych wpływów. */
  limit: z({ zaPunkt: 12_000, razyWplywy: 9 }),
  /** Pomoc Terra Novy: ile razy dłużej spłaca się resztę. */
  rozlozenie: 2
});

export const utworzBank = () => ({ czynne: [], nr: 0, historia: BANK.ocena.start });
const ogranicz = (v, a, b) => Math.max(a, Math.min(b, v));

/** Bank w mieście: 'brak' | 'stoi' (z powodem) | 'czynny'. */
export function stanBanku(G) {
  let stoi = false, powod = '';
  for (const b of G.B) {
    if (!b || b.kl !== BANK.rodzaj || b.plac) continue;
    if (b.prad && b.woda && b.pracuje >= b.p * BANK.zaloga) return { stan: 'czynny', powod: '' };
    if (!stoi) powod = !b.prad ? 'Bank nie ma prądu.' : !b.woda ? 'Bank nie ma wody.' : `W banku brakuje pracowników: jest ${b.pracuje}, potrzeba ${Math.ceil(b.p * BANK.zaloga)}.`;
    stoi = true;
  }
  return stoi ? { stan: 'stoi', powod } : { stan: 'brak', powod: 'W mieście nie ma banku.' };
}

/** Ocena kolonii 0–100 z rozbiciem na renomę i spłacanie. */
export function ocenaKolonii(K, renoma) {
  const r = Math.round(renoma * BANK.ocena.renoma);
  return { ocena: ogranicz(Math.round(r + K.historia), 0, 100), renoma: r, splacanie: Math.round(K.historia) };
}
/** Oprocentowanie miesięczne przy ocenie. */
export const stopaOceny = (ocena) => { const S = BANK.stopa; return Math.round((S.najwyzsza - ((S.najwyzsza - S.najnizsza) * ogranicz(ocena, 0, 100)) / 100) * 1e4) / 1e4; };
/** Stała rata: kapitał, oprocentowanie miesięczne, liczba rat. */
export const rataStala = (kapital, stopa, n) => Math.ceil(stopa > 0 ? (kapital * stopa) / (1 - (1 + stopa) ** -n) : kapital / n);

/** Dług: sam kapitał do oddania. */
export const dlugBanku = (K) => K.czynne.reduce((s, p) => s + p.kapital, 0);
const odsetki = (p, czesc = 1) => Math.round(p.kapital * p.stopa * czesc);
const pelnaRata = (p) => (p.zostalo <= 1 ? p.kapital + odsetki(p) : Math.min(p.rata, p.kapital + odsetki(p)));
/** Raty na miesiąc przy dzisiejszych pożyczkach. */
export const ratyMiesieczne = (K) => K.czynne.reduce((s, p) => s + pelnaRata(p), 0);

/** Oferty banku dla kolonii: { …, stopa, rata, razem, odsetki, wolno, powod }. `wplywy` — miesięczne, `konto` — dziś. */
export function ofertyBanku(K, G, wplywy, konto) {
  const B = stanBanku(G), { ocena } = ocenaKolonii(K, G.renoma), stopa = stopaOceny(ocena), dlug = dlugBanku(K), limit = limitDlugu(ocena, wplywy);
  return BANK.oferty.map((o) => {
    const rata = rataStala(o.kwota, stopa, o.miesiecy), razem = kosztCalkowity(o.kwota, stopa, rata, o.miesiecy);
    const powod = B.stan !== 'czynny' ? B.powod
      : konto < 0 ? 'Bank nie pożycza miastu z kontem poniżej zera.'
        : ocena < o.ocena ? `Potrzebna ocena ${o.ocena}, kolonia ma ${ocena}.`
          : dlug + o.kwota > limit ? 'Za duży dług na tę ocenę i wpływy miasta.' : '';
    return { ...o, stopa, rata, razem, odsetki: razem - o.kwota, wolno: !powod, powod };
  });
}
/** Największy dług, na jaki zgodzi się bank. */
export const limitDlugu = (ocena, wplywy) => Math.max(0, Math.round(Math.min(ocena * BANK.limit.zaPunkt, wplywy * BANK.limit.razyWplywy) / 1000) * 1000);
/** Ile razem odda miasto (ostatnia rata wyrównuje zaokrąglenia). */
function kosztCalkowity(kwota, stopa, rata, n) {
  const p = { kapital: kwota, stopa, rata, zostalo: n };
  let s = 0;
  while (p.zostalo > 0 && p.kapital > 0) { const r = pelnaRata(p); p.kapital -= r - odsetki(p); p.zostalo--; s += r; }
  return s;
}

/** Nowa pożyczka z oferty; `czescMiesiaca` — ile miesiąca zostało do rozliczenia (0…1). Zwraca rekord. */
export function dopiszPozyczke(K, oferta, czescMiesiaca) {
  const p = { nr: ++K.nr, klucz: oferta.klucz, kwota: oferta.kwota, kapital: oferta.kwota, stopa: oferta.stopa, rata: oferta.rata, zostalo: oferta.miesiecy, niepelny: ogranicz(czescMiesiaca, 0, 1) };
  K.czynne.push(p);
  return p;
}
/** Ile kosztuje spłata od razu: kapitał i odsetki za bieżący miesiąc (przyszłe odpadają). */
export const kwotaSplaty = (p) => p.kapital + odsetki(p, p.niepelny ?? 1);
export function usunPozyczke(K, nr) { const i = K.czynne.findIndex((p) => p.nr === nr); return i < 0 ? null : K.czynne.splice(i, 1)[0]; }

/** Rozliczenie miesiąca: pobiera raty i zwraca ich sumę [kr]. */
export function pobierzRaty(K) {
  let suma = 0;
  for (const p of K.czynne) {
    if (p.niepelny !== null) { suma += odsetki(p, p.niepelny); p.niepelny = null; continue; }
    const r = pelnaRata(p);
    p.kapital -= r - odsetki(p); p.zostalo--; suma += r;
  }
  K.czynne = K.czynne.filter((p) => p.kapital > 0);
  return suma;
}
/** Historia po rozliczeniu: rata w terminie albo miesiąc pod kreską. */
export function ocenMiesiac(K, raty, konto) {
  if (!(raty > 0)) return;
  const O = BANK.ocena;
  K.historia = ogranicz(K.historia + (konto >= 0 ? O.rata : O.spoznienie), O.min, O.max);
}
/** Terra Nova spłaciła dług konta: resztę pożyczek rozkłada się na dłużej, a bank długo o tym pamięta. */
export function rozlozPozyczki(K) {
  for (const p of K.czynne) { p.zostalo *= BANK.rozlozenie; p.rata = rataStala(p.kapital, p.stopa, p.zostalo); }
  K.historia = Math.min(K.historia, BANK.ocena.poPomocy);
}

/** Wczytanie; brak pola albo zepsute dane — miasto bez pożyczek. */
export function wczytajBank(d) {
  const K = utworzBank();
  if (!d || typeof d !== 'object') return K;
  if (Number.isFinite(d.historia)) K.historia = ogranicz(d.historia, BANK.ocena.min, BANK.ocena.max);
  if (Number.isFinite(d.nr)) K.nr = d.nr;
  if (Array.isArray(d.czynne)) K.czynne = d.czynne.filter((p) => p && ['nr', 'kwota', 'kapital', 'stopa', 'rata', 'zostalo'].every((k) => Number.isFinite(p[k])) && p.kapital > 0 && p.zostalo > 0).map((p) => ({ nr: p.nr, klucz: String(p.klucz || ''), kwota: p.kwota, kapital: p.kapital, stopa: p.stopa, rata: p.rata, zostalo: p.zostalo, niepelny: Number.isFinite(p.niepelny) ? ogranicz(p.niepelny, 0, 1) : null }));
  return K;
}
