// City builder — IMPREZY NA STADIONACH: zamówienie, prognoza, przebieg i rozliczenie. Czysty JS, bez three, DOM i Math.random.
//
// Za organizację płaci się z góry, bilety wpływają po imprezie. `e.stan` idzie przez ETAPY (zlecenie 2026-12-28, czasy w liczbach):
//   'plan' → 'zjazd' → 'trwa' → 'rozjazd' → koniec. Liczba widzów i lista ich wyjazdów (`e.wyjazdy`) powstają raz, przy otwarciu bram,
//   więc agenci znają godzinę startu z wyprzedzeniem, a na trybuny wchodzi dokładnie tylu ludzi, ilu policzył rachunek. Pieniądze
//   rozlicza koniec wydarzenia, w rozjeździe ludzie już tylko wracają. Stadion jest zajęty przez wszystkie trzy etapy.
// DECYZJA UŻYTKOWNIKA 2026-12-27: „nieudana impreza = przerwana przez niedobor pradu wody (…) Jak np za malo ludzi to tylko tracimy kase”.
//  - Dojazd, cena, policja, noclegi, renoma i znużenie zmieniają LICZBĘ WIDZÓW, a przez nią pieniądze. Nic z tego nie odbiera renomy
//    ani nastroju: mała widownia daje po prostu mniej radości.
//  - Bez prądu albo wody impreza STOI i czeka: zegar etapów też stoi. Po `przerwa` sekundach (łącznie) przepada: bilety do zwrotu,
//    minus renoma i nastrój.
import { ROZRYWKA, IMPREZY, NAZWY_KLAS } from './rozrywkaLiczby.js';
import { ochotaDojazdu, ochotaCeny, minutyDo, rozlozRuch, los01, wyjazdyWidzow } from './rozrywkaPodroze.js';
import { przyjmijGosci, lozkaDlaEkipy } from './rozrywkaGoscie.js';
import { roznicaGodzin } from './dobaMiasta.js';
import { DOBA_S, chwilaGodziny, godzinaO, kiedyO } from './rozrywkaDoba.js';

const C = ROZRYWKA, Q = C.imprezy, W = Q.widzowie, T = C.tydzien;
const ogranicz = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
/** Ile stadion jest zajęty jedną imprezą [s]. */
export const ZAJETY = Q.zjazd + Q.trwa + Q.rozjazd;
const wToku = (e) => e.stan === 'zjazd' || e.stan === 'trwa' || e.stan === 'rozjazd';
/** Łagodne 0…1. */
const plynnie = (v) => { v = ogranicz(v); return v * v * (3 - 2 * v); };
export const tydzienCzasu = (czas) => Math.floor(czas / T + 1e-9);
/** Jak się skończyło: tylko `przerwana` jest porażką. */
export const OCENY = Object.freeze({ tlumy: 'Tłumy', dobra: 'Dobra frekwencja', slaba: 'Mało widzów', przerwana: 'Przerwana', odwolana: 'Odwołana' });
export const ocenaWidowni = (frekwencja) => (frekwencja >= 0.9 ? 'tlumy' : frekwencja >= 0.5 ? 'dobra' : 'slaba');

const stadion = (G, id) => G.rozrywka.wg.stadiony.find((m) => m.b.id === id) || null;
export const kosztImprezy = (klucz, reklama = 0) => Math.round(IMPREZY[klucz].koszt * (1 + Q.reklama[reklama].koszt));
const najwyzszyBilet = (klucz) => IMPREZY[klucz].bilet * 3;

/** Znużenie widzów w chwili `czas`: niedawne i zaplanowane wcześniej imprezy (dzieli ochotę). */
function znuzenie(G, klucz, czas) {
  const R = G.rozrywka, licz = (k, ile, od) => ile * Math.exp(-Math.max(0, czas - od) / Q.znuzenie.tau) * (k === klucz ? Q.znuzenie.ta : Q.znuzenie.inna);
  let s = 0;
  for (const k in R.znuzenie) s += licz(k, R.znuzenie[k], G.czas);
  for (const e of R.imprezy) if (e.start < czas && e.stan !== 'rozjazd') s += licz(e.klucz, 1, e.start);
  return 1 / (1 + s);
}
/** Najbliższy komisariat od miejsca [min]. */
export function minutyDoPolicji(R, m) {
  let t = Infinity;
  for (const k of R.wg.komisariaty) if (k.dziala) t = Math.min(t, minutyDo(m, k.nr));
  return t;
}

/**
 * Kto przyjdzie: widzowie, frekwencja wobec oczekiwań 0…1, wpływy i `czynniki` [{ klucz, nazwa, czesc 0…1, opis }] — ile widzów zostaje
 * po każdej przeszkodzie. `lozka` — część gości z łóżkiem 0…1, `los` — mnożnik widowni (prognoza: 1).
 */
function policz(G, m, { klucz, bilet, reklama, start }, lozka, los = 1) {
  const D = IMPREZY[klucz], R = G.rozrywka, { B } = G;
  const cena = ochotaCeny(bilet, D.bilet), nuda = znuzenie(G, klucz, start), policja = minutyDoPolicji(R, m) <= Q.policja;
  const strach = policja ? 1 : 1 - W.strach * D.tlum, noclegi = 1 - W.noclegi * (1 - lozka), renoma = 1 - W.renoma * ogranicz((D.oczekiwana - G.renoma) / 40);
  const ochota = D.ochota * cena * Q.reklama[reklama].ochota * nuda * strach * noclegi * renoma * los;
  const bogaci = D.wydarzenie === 3 ? C.patrycjusze.gala : C.patrycjusze.inne, zDomow = [];
  let chetnych = 0, ludzi = 0, blisko = 0;
  for (let i = 1; i < B.length; i++) {
    const b = B[i];
    if (!b || !(b.mieszka > 0)) continue;
    const d = ochotaDojazdu(minutyDo(m, i));
    ludzi += b.mieszka; blisko += b.mieszka * d;
    if (!(d > 0)) continue;
    const n = b.mieszka * Math.min(0.9, (b.grupa === 'patrycjusze' ? bogaci : 1) * ochota * d * ogranicz(0.6 + 0.4 * (b.zad / 70), 0.6, 1.1));
    zDomow.push([i, n]); chetnych += n;
  }
  const skala = chetnych > m.d.miejsc ? m.d.miejsc / chetnych : 1;
  for (const z of zDomow) z[1] = Math.round(z[1] * skala * 1000) / 1000;
  const ruch = rozlozRuch(G, m, zDomow);
  // kto stoi w korku, rezygnuje; reszta to całe osoby, a ich suma to liczba widzów
  let widzow = 0, jedzie = 0, calych = 0;
  for (const z of zDomow) { const r = ruch.dom(z[0]); jedzie += z[1]; widzow += z[1] * (1 - W.korek * (r > 1 ? 1 - 1 / r : 0)); z[1] = Math.round(widzow) - calych; calych += z[1]; }
  const dojazd = (ludzi > 0 ? blisko / ludzi : 1) * (jedzie > 0 ? widzow / jedzie : 1), korek = jedzie > 0 && widzow < 0.95 * jedzie;
  widzow = Math.round(widzow);
  const frekwencja = ogranicz(widzow / Math.max(150, Math.min(0.9 * m.d.miejsc, W.pelna * D.ochota * ludzi)));
  return {
    chetnych: Math.round(chetnych), widzow, frekwencja, wplyw: Math.round(widzow * bilet + D.transmisja * frekwencja), zDomow: zDomow.filter((z) => z[1] > 0), ruch,
    czynniki: [
      { klucz: 'cena', nazwa: 'Bilet', czesc: ogranicz(cena), opis: cena >= 1.05 ? 'tani bilet przyciąga' : cena >= 0.95 ? 'zwykła cena' : 'za drogo dla części ludzi' },
      { klucz: 'dojazd', nazwa: 'Dojazd', czesc: ogranicz(dojazd), opis: korek ? 'korek przy stadionie, poszerz drogi' : dojazd < 0.85 ? 'wielu ludzi ma za daleko' : 'drogi wystarczą' },
      { klucz: 'znuzenie', nazwa: 'Świeżość', czesc: nuda, opis: nuda < 0.85 ? 'niedawno było coś podobnego' : 'dawno tego nie było' },
      { klucz: 'policja', nazwa: 'Bezpieczeństwo', czesc: strach, opis: policja ? 'policja jest blisko' : D.tlum <= 0.15 ? 'spokojna impreza' : 'brak komisariatu, część się boi' },
      { klucz: 'noclegi', nazwa: 'Noclegi', czesc: noclegi, opis: lozka >= 0.99 ? `${D.goscie} gości ma łóżka` : `łóżka ma ${Math.round(lozka * D.goscie)} z ${D.goscie} gości` },
      { klucz: 'renoma', nazwa: 'Gwiazdy', czesc: renoma, opis: G.renoma >= D.oczekiwana ? 'chętnie przylecą' : `najlepsze czekają na renomę ${D.oczekiwana}` }
    ]
  };
}

/** Najwcześniejszy start imprezy [s czasu gry]: najpierw przygotowania, potem zjazd widzów. */
export const najwczesniej = (G, klucz) => G.czas + IMPREZY[klucz].tygodni * T + Q.zjazd;
/** Godziny, o których impreza może się zacząć. */
export const godziny = (klucz) => (IMPREZY[klucz].dzien ? [Q.godziny.dzien, Q.godziny.wieczor] : [Q.godziny.wieczor]);
/** Terminy do wyboru na stadionie `id` przez `naprzod` dób: [{ start [s czasu gry], wieczor, nazwa „jutro 21:00”, za [s], zajety — nazwa imprezy albo null }]. */
export function terminy(G, id, klucz) {
  const od = najwczesniej(G, klucz), out = [];
  for (const h of godziny(klucz)) for (let t = chwilaGodziny(G, od, h); t <= G.czas + Q.naprzod * DOBA_S; t += DOBA_S) { const e = zajety(G, id, t); out.push({ start: t, wieczor: h === Q.godziny.wieczor, nazwa: kiedyO(G, t), za: Math.round(t - G.czas), zajety: e ? IMPREZY[e.klucz].nazwa : null }); }
  return out.sort((a, b) => a.start - b.start);
}
/** Impreza, która zajmuje stadion, gdyby nowa zaczęła się w chwili `start` (null — wolny). */
export const zajety = (G, id, start) => G.rozrywka.imprezy.find((e) => e.stadion === id && Math.abs((e.stan === 'rozjazd' ? e.koniec - Q.trwa : e.start) - start) < ZAJETY - 1e-6) || null;
/** Powód, dla którego nie da się zamówić (null — można). `konto` [kr] — opcjonalnie. */
export function przeszkoda(G, z, konto = Infinity) {
  const D = IMPREZY[z.klucz], m = stadion(G, z.stadion);
  if (!D) return 'Nieznana impreza.';
  if (!m) return 'Najpierw zbuduj stadion.';
  if (m.d.klasa < D.klasa) return `Potrzebny ${NAZWY_KLAS[D.klasa]}.`;
  if (!Number.isFinite(z.start) || z.start < najwczesniej(G, z.klucz)) return 'Za wcześnie na przygotowania i zjazd widzów.';
  if (!godziny(z.klucz).some((h) => Math.abs(roznicaGodzin(h, godzinaO(G, z.start))) < 0.1)) return 'O tej godzinie ta impreza się nie zaczyna.';
  if (z.start > G.czas + Q.naprzod * DOBA_S) return 'Za daleki termin.';
  if (zajety(G, z.stadion, z.start)) return 'Stadion jest wtedy zajęty.';
  if (!(z.bilet >= 0 && z.bilet <= najwyzszyBilet(z.klucz)) || !Q.reklama[z.reklama]) return 'Zła cena albo reklama.';
  const koszt = kosztImprezy(z.klucz, z.reklama);
  return konto < koszt ? `Brakuje ${koszt - Math.floor(konto)} kr.` : null;
}

/**
 * PROGNOZA zamówienia { stadion (id), klucz, start (z `terminy`), bilet, reklama } z dzisiejszego miasta: widzowie i wpływy od–do, czynniki, skutki.
 * null — nie ma stadionu albo imprezy.
 */
export function prognozaImprezy(G, z) {
  const m = stadion(G, z.stadion), D = IMPREZY[z.klucz];
  if (!m || !D || !m.t) return null;
  const p = policz(G, m, z, Math.min(1, lozkaDlaEkipy(G.rozrywka) / D.goscie)), koszt = kosztImprezy(z.klucz, z.reklama);
  const na = (k) => { const widzow = Math.min(m.d.miejsc, Math.round(p.widzow * k)), f = ogranicz(p.frekwencja * k); return { widzow, frekwencja: f, wplyw: Math.round(widzow * z.bilet + D.transmisja * f) }; };
  return {
    widzow: p.widzow, chetnych: p.chetnych, miejsc: m.d.miejsc, frekwencja: p.frekwencja, ocena: ocenaWidowni(p.frekwencja), koszt, wplyw: p.wplyw, zysk: p.wplyw - koszt, od: na(1 - W.los), do: na(1 + W.los),
    czynniki: p.czynniki, korek: p.ruch.naj, prad: D.prad, przerwa: Q.przerwa, bezPradu: !m.dziala || G.prad.bez > 0 || G.prad.moc < G.prad.zuzycie + D.prad,
    renoma: Math.round(D.renoma * p.frekwencja * 10) / 10, radosc: Math.round(D.radosc * p.frekwencja * 10) / 10
  };
}

/** Zamawia imprezę i pobiera koszt z konta budżetu `b`. Zwraca { ok, powod?, nr? }. */
export function zamowImpreze(G, b, z) {
  const powod = przeszkoda(G, z, b.konto);
  if (powod) return { ok: false, powod };
  const R = G.rozrywka, koszt = kosztImprezy(z.klucz, z.reklama), start = z.start, nr = ++R.nrImprezy;
  b.konto -= koszt; R.miesiacTeraz.imprezy -= koszt;
  R.imprezy.push({ nr, klucz: z.klucz, stadion: z.stadion, tydzien: tydzienCzasu(start), start, koniec: start + Q.trwa, bilet: z.bilet, reklama: z.reklama, koszt, stan: 'plan', ekipa: null, widzow: 0, wplyw: 0, frekwencja: 0, przerwa: 0, stoi: null, powody: [], zDomow: null, wyjazdy: null });
  R.imprezy.sort((p, q) => p.start - q.start || p.nr - q.nr);
  return { ok: true, nr, koszt };
}
/** Odwołuje zaplanowaną imprezę; część kosztu wraca na konto. Zwraca kwotę (0 — już trwa albo nieznana). */
export function odwolajImpreze(G, b, nr) {
  const R = G.rozrywka, i = R.imprezy.findIndex((e) => e.nr === nr && e.stan === 'plan');
  if (i < 0) return 0;
  const [e] = R.imprezy.splice(i, 1), zwrot = Math.round(e.koszt * Q.anulowanie);
  b.konto += zwrot; R.miesiacTeraz.imprezy += zwrot;
  R.goscie = R.goscie.filter((p) => p.impreza !== nr);
  return zwrot;
}

/** Koniec imprezy: pieniądze, renoma, wspomnienie, historia. `odwolana` (zburzony stadion) oddaje część kosztu i nie szkodzi. */
function zakoncz(G, e, ocena, zd) {
  const R = G.rozrywka, D = IMPREZY[e.klucz], m = stadion(G, e.stadion), zla = ocena === 'przerwana', nic = ocena === 'odwolana';
  const moc = zla ? -Q.kara.radosc : nic ? 0 : e.frekwencja, kr = zla ? 0 : nic ? Math.round(e.koszt * Q.anulowanie) : e.wplyw, przed = G.renoma;
  R.kasa += kr; R.miesiacTeraz.imprezy += kr;
  G.renoma = ogranicz(G.renoma + (zla ? -Math.max(1, Q.kara.renoma * D.renoma) : D.renoma * moc), 0, 100);
  if (moc) R.wspomnienia.push({ klucz: e.klucz, stadion: e.stadion, czas: G.czas, moc, rozmach: 0.35 + 0.3 * D.klasa });
  if (R.wspomnienia.length > 8) R.wspomnienia.shift();
  if (!zla && !nic) R.znuzenie[e.klucz] = (R.znuzenie[e.klucz] || 0) + 1;
  if (nic) R.goscie = R.goscie.filter((p) => p.impreza !== e.nr);
  const w = {
    nr: e.nr, klucz: e.klucz, miejsce: m ? m.d.nazwa : 'zburzony stadion', tydzien: e.tydzien, widzow: e.widzow, miejsc: m ? m.d.miejsc : 0, koszt: e.koszt, wplyw: kr, frekwencja: Math.round(e.frekwencja * 100) / 100, ocena,
    renoma: Math.round((G.renoma - przed) * 10) / 10, radosc: Math.round(D.radosc * moc * 10) / 10, powody: e.powody
  };
  R.historia.push(w);
  if (R.historia.length > C.historia) R.historia.shift();
  zd.push({ typ: 'impreza', stan: 'koniec', ...w });
  e.stoi = null;
  if (m && e.zDomow) { e.stan = 'rozjazd'; e.koniec = G.czas; } else e.stan = 'koniec';               // kto przyszedł, musi wrócić
}

/**
 * PRZERWA bez prądu albo wody: impreza stoi, licznik biegnie. Zdarzenia { typ: 'impreza', stan: 'zagrozona', nr, klucz, brak, za [s] } i
 * 'wznowiona'. Zwraca true, gdy właśnie przepadła.
 */
function przerwa(G, e, m, dt, zd) {
  const zdarzenie = (stan) => zd.push({ typ: 'impreza', stan, nr: e.nr, klucz: e.klucz, brak: e.stoi, za: Math.max(0, Q.przerwa - e.przerwa) });
  if (m.dziala) { if (e.stoi) { zdarzenie('wznowiona'); e.stoi = null; } return false; }
  if (!e.stoi) { e.stoi = m.b.prad ? 'woda' : 'prad'; zdarzenie('zagrozona'); }
  e.przerwa += dt;
  if (e.przerwa < Q.przerwa) return false;
  e.powody = [`stadion nie miał ${e.stoi === 'prad' ? 'prądu' : 'wody'} przez ${Q.przerwa} s`]; e.stoi = null;
  zakoncz(G, e, 'przerwana', zd);
  return true;
}

/** Krok imprez: przyjazd ekipy tydzień przed otwarciem bram, etapy, przerwy, rozliczenie. */
export function krokImprez(G, dt, zd) {
  const R = G.rozrywka;
  for (const k in R.znuzenie) { R.znuzenie[k] *= Math.exp(-dt / Q.znuzenie.tau); if (R.znuzenie[k] < 0.02) delete R.znuzenie[k]; }
  R.wspomnienia = R.wspomnienia.filter((w) => G.czas - w.czas < Q.tauPamieci * 3);
  for (const m of R.wg.stadiony) m.b.dodPrad = 0;
  for (const e of R.imprezy) {
    const D = IMPREZY[e.klucz], m = stadion(G, e.stadion);
    if (e.stan === 'plan') {
      if (!m) { e.powody = ['stadion zburzono']; zakoncz(G, e, 'odwolana', zd); continue; }
      const inna = R.imprezy.find((q) => q.stadion === e.stadion && wToku(q));
      // poprzednia się przeciągnęła albo dawny zapis ma je co tydzień: termin się przesuwa
      if (inna) { const wolny = inna.koniec + Q.rozjazd + Q.zjazd; if (e.start < wolny) przesun(e, wolny); }
      if (e.ekipa === null && G.czas >= e.start - Q.zjazd - T) e.ekipa = przyjmijGosci(G, { rodzaj: 'ekipa', skad: D.nazwa, osob: D.goscie, naS: e.koniec + Q.rozjazd - G.czas, kr: C.goscie.zaloga.wydatek, impreza: e.nr });
      if (inna || G.czas < e.start - Q.zjazd) continue;
      if (przerwa(G, e, m, dt, zd) || !m.dziala) continue;
      const p = policz(G, m, e, Math.min(1, (e.ekipa || 0) / D.goscie), 1 + (los01(e.nr, e.tydzien, e.koszt) * 2 - 1) * W.los);
      if (G.czas > e.start - Q.zjazd + 1.5) przesun(e, G.czas + Q.zjazd);
      e.stan = 'zjazd'; e.otwarcie = G.czas; e.plan = e.koniec;
      e.widzow = p.widzow; e.frekwencja = p.frekwencja; e.wplyw = p.wplyw; e.zDomow = p.zDomow; e.ruch = p.ruch; e.wyjazdy = wyjazdyWidzow(G, m, e);
      e.powody = p.frekwencja >= 0.9 ? [] : p.czynniki.filter((q) => q.czesc < 0.85).sort((a, b) => a.czesc - b.czesc).slice(0, 2).map((q) => q.opis);
      zd.push({ typ: 'impreza', stan: 'zjazd', nr: e.nr, klucz: e.klucz, stadion: e.stadion, widzow: e.widzow, za: Math.round(e.start - G.czas) });
    }
    if (!wToku(e)) continue;
    if (!m) { if (e.stan === 'rozjazd') e.stan = 'koniec'; else { e.powody = ['stadion zburzono w trakcie']; zakoncz(G, e, 'przerwana', zd); } continue; }
    m.b.dodPrad = D.prad * (e.stan === 'trwa' ? 1 : Q.poza);
    if (e.stan === 'rozjazd') { if (G.czas >= e.koniec + Q.rozjazd) { e.stan = 'koniec'; m.b.dodPrad = 0; } continue; }
    if (przerwa(G, e, m, dt, zd)) continue;
    if (e.stoi) { e.koniec += dt; if (e.stan === 'zjazd') e.start += dt; continue; }
    if (e.stan === 'zjazd') {
      if (G.czas < e.start) continue;
      e.stan = 'trwa'; e.start = G.czas; e.koniec = G.czas + Q.trwa;
      zd.push({ typ: 'impreza', stan: 'start', nr: e.nr, klucz: e.klucz, stadion: e.stadion, widzow: e.widzow });
    } else if (G.czas >= e.koniec) zakoncz(G, e, ocenaWidowni(e.frekwencja), zd);
  }
  if (R.imprezy.some((e) => e.stan === 'koniec')) R.imprezy = R.imprezy.filter((e) => e.stan !== 'koniec');
}
function przesun(e, start) { e.start = start; e.koniec = start + Q.trwa; e.tydzien = tydzienCzasu(start); }

/** Tłum na drogach w tej chwili (zjazd albo rozjazd): lista { e, ruch }. */
export function tlumTeraz(G, out = []) {
  out.length = 0;
  for (const e of G.rozrywka.imprezy) {
    if (!e.zDomow || (e.stan === 'zjazd' ? e.start - G.czas > Q.przyjazd + 30 : e.stan !== 'rozjazd' || G.czas - e.koniec > Q.wyjscie)) continue;
    const m = stadion(G, e.stadion);
    if (!m || !m.T) continue;
    // prawdziwy korek zmienia się co kilkanaście sekund, rachunek bez agentów — nigdy
    const wersja = G.agenciCzynni ? G.rozrywka.wersjaCzasow : -1;
    if (!e.ruch || e.ruch.wersja !== wersja) { e.ruch = rozlozRuch(G, m, e.zDomow); e.ruch.wersja = wersja; }
    out.push(e);
  }
  return out;
}
/** Jaka część widzów siedzi na trybunach 0…1: koniec zjazdu je wypełnia (jak `wyjazdyWidzow`), rozjazd opróżnia. */
function naTrybunach(G, e) {
  if (e.stan === 'zjazd') return plynnie((G.czas - e.start + Q.przyjazd) / (Q.przyjazd - Q.przed));
  return e.stan === 'trwa' ? 1 : e.stan === 'rozjazd' ? 1 - plynnie((G.czas - e.koniec) / Q.wyjscie) : 0;
}
/** Ilu widzów jest teraz na trybunach. */
export const widzowTeraz = (G, e) => Math.round(e.widzow * naTrybunach(G, e));
const DAWNY = Object.freeze({ zjazd: 'przygotowania', trwa: 'trwa', rozjazd: 'rozjazd' }), ETAP = Object.freeze({ zjazd: 'zjazd', trwa: 'wydarzenie', rozjazd: 'rozjazd' });
/**
 * Stan stadionu dla obrazu: { etap: 'pusty' | 'zjazd' | 'wydarzenie' | 'rozjazd', wydarzenie (numer w modelu przez wszystkie trzy etapy,
 * 0 — pusty; zmiana z 0 otwiera dach), klucz, frekwencja 0…1, zapelnienie 0…1 (ilu już siedzi), postep 0…1 samego wydarzenia, od, do
 * [s czasu gry], stoi (brak prądu albo wody), stan — dawna nazwa etapu }. Frekwencja jest wobec oczekiwań imprezy, nie wobec wszystkich
 * krzesełek: kolonia jest mniejsza niż trybuny.
 */
export function stanStadionu(G, id) {
  const m = stadion(G, id), e = G.rozrywka.imprezy.find((q) => q.stadion === id && wToku(q));
  if (!m || !e) return { etap: 'pusty', stan: 'pusty', wydarzenie: 0, klucz: null, frekwencja: 0, zapelnienie: 0, postep: 0, od: null, do: null, stoi: false };
  const f = Math.max(e.frekwencja, e.widzow / m.d.miejsc), postep = e.stan === 'zjazd' ? 0 : e.stan === 'rozjazd' ? 1 : ogranicz((G.czas - e.start) / Math.max(1, e.koniec - e.start));
  return { etap: ETAP[e.stan], stan: DAWNY[e.stan], wydarzenie: IMPREZY[e.klucz].wydarzenie, klucz: e.klucz, frekwencja: f, zapelnienie: f * naTrybunach(G, e), postep, od: e.start, do: e.koniec, stoi: !!e.stoi };
}
