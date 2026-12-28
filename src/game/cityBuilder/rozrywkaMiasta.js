// City builder — ROZRYWKA I SZCZĘŚCIE MIASTA (zlecenie użytkownika 2026-12-27: parki, wesołe miasteczko, stadiony z imprezami,
// kasyna „rodem z SimCity”, hotele). Czysty JS (przeglądarka i Node), bez three, DOM i Math.random.
//
// JAK TO DZIAŁA
//  - POTRZEBA wypoczynku domu rośnie z wielkością miasta i poziomem domu; zaspokajają ją park w zasięgu spaceru, wesołe miasteczko,
//    niedawne imprezy i kasyno. Brak obniża zadowolenie domu, zniechęca chętnych na statek i wstrzymuje poziomy 3 i 4;
//  - WIZYTY (`rozrywkaPodroze.js`) to strumienie ludzi od domu do miejsca; z nich są tłok i wpływy;
//  - KASYNA dzielą te same pieniądze, a długi i przestępczość rosną z każdym następnym; potrzebują komisariatu;
//  - IMPREZY (`rozrywkaImprezy.js`), GOŚCIE i hotele (`rozrywkaGoscie.js`), panel i pieniądze (`rozrywkaPanel.js`).
//
// Stan `R` mieszka w `G.rozrywka` i zapisuje się razem z gospodarką. ZACZEPY (gospodarka i budżet wołają je u siebie):
//   krok `krokRozrywki` przed zadowoleniem · `punktyRozrywki` / `opisRozrywki` (klucze `KLUCZE_ROZRYWKI`) · `mnoznikRozrywki` chętnych ·
//   `brakWypoczynku` w warunkach poziomu · `lozkaDlaOsadnikow` do noclegu · `b.dodPrad` w zużyciu · `uwagiRozrywki`, `uwagiMiejsca` ·
//   `zapiszRozrywke`, `wczytajRozrywke`, `odtworzRozrywke`.
import { ROZRYWKA, MIEJSCA, IMPREZY, KLUCZE_ROZRYWKI } from './rozrywkaLiczby.js';
import { RODZAJE_BUDOWLI } from './budowleBudowy.js';
import { NAZWY_GRUP_LUDZI } from './gospodarkaGrupy.js';
import { wizyty, czasyDoMiejsca, ochotaDojazdu, ochotaMiejsca, ochotaCeny, minutyDo, spacer, bliskoscParku, CELE } from './rozrywkaPodroze.js';
import { krokGosci, lozkaDlaOsadnikow } from './rozrywkaGoscie.js';
import { krokImprez, tlumTeraz, minutyDoPolicji } from './rozrywkaImprezy.js';
import { rytmTeraz } from './rozrywkaDoba.js';
export { lozkaDlaOsadnikow };

const C = ROZRYWKA, K = C.kasyno, P0 = K.przestepczosc, Q = C.imprezy;
const j01 = (v) => Math.max(0, Math.min(1, v));
export { KLUCZE_ROZRYWKI };
const NK = KLUCZE_ROZRYWKI.length, MIESZKALNE_MINUTY_POLICJI = 8;
/**
 * Potrzeba nie przekracza tego, co gracz może postawić: `DOSTEPNE` — typy miejsc z przyciskiem w pasku (modelem), `STROP` — ich razem.
 * Bez tego miasto staje z uwagą, na którą nie ma rady.
 */
function stropTypow(typy) {
  const parki = Object.entries(MIEJSCA).filter(([r, d]) => d.typ === 'park' && typy.rodzaje.includes(r)).map(([, d]) => d.sila).sort((a, b) => b - a);
  return 0.9 * ((parki[0] || 0) + C.pieszo.inny * (parki[1] || 0) + (typy.miasteczko ? C.wesole.sila : 0) + (typy.stadion ? Q.sila : 0) + (typy.kasyno ? K.sila : 0));
}
const typyMiejsc = (rodzaje) => Object.freeze({ rodzaje, ...Object.fromEntries(['park', 'miasteczko', 'stadion', 'kasyno', 'hotel'].map((t) => [t, rodzaje.some((r) => MIEJSCA[r]?.typ === t)])) });
// bez parku w pasku rozrywka i tak nie działa (`G.rozrywkaCzynna`), więc strop nie ma czego pilnować
const WSZYSTKIE = typyMiejsc(Object.keys(MIEJSCA)), PASEK = typyMiejsc(RODZAJE_BUDOWLI), DOSTEPNE = PASEK.park ? PASEK : WSZYSTKIE, STROP = PASEK.park ? stropTypow(PASEK) : Infinity;
/** Testy i próby bez modeli: cała rozrywka działa, jakby każda budowla miała przycisk. */
export function odblokujRozrywke(G) { G.rozrywkaCzynna = true; G.rozrywka.strop = Infinity; G.rozrywka.dostepne = WSZYSTKIE; return G; }
const zera = () => ({ miasteczko: 0, kasyna: 0, hotele: 0, imprezy: 0 });

export function utworzRozrywke() {
  return ulotne({
    wersja: C.wersja, cena: MIEJSCA['wesole-miasteczko'].cena.zwykla, limit: false,
    dlug: 0, kasa: 0, miesiacTeraz: zera(), goscie: [], nrGosci: 1, statekNr: 0,
    imprezy: [], nrImprezy: 0, znuzenie: {}, wspomnienia: [], historia: []
  });
}
/** Pola liczone od nowa (poza zapisem). */
function ulotne(R) {
  R.miejsca = []; R.wg = { parki: [], miasteczka: [], stadiony: [], kasyna: [], hotele: [], komisariaty: [] };
  R.siec = null; R.zabudowa = -1; R.wersjaCzasow = 0; R.czasy = 0; R.wskaznik = 0; R.pelne = true; R.drogi = null; R.polnoc = null;
  R.potrzebaMiasta = 0; R.brak = 0; R.strefy = new Map(); R.tempo = zera(); R.lozka = { razem: 0, goscie: 0, osadnicy: 0 }; R.tlum = [];
  R.strop = STROP; R.dostepne = DOSTEPNE;
  R.srednie = { potrzeba: 0, ma: 0, przestepczosc: 0, bezParku: 0 };
  return R;
}
const ULOTNE = Object.keys(ulotne({}));

// ------------------------------------------------------------------------------------------------ miejsca

const GRUPA = { park: 'parki', miasteczko: 'miasteczka', stadion: 'stadiony', kasyno: 'kasyna', hotel: 'hotele' };
/** Lista miejsc i czasy dojazdu do nich. Czasy liczą się najwyżej dla `naKrok` miejsc na sekundę (po wczytaniu — wszystkie naraz). */
function odswiezMiejsca(G) {
  const R = G.rozrywka, { B, kot } = G;
  if (R.siec !== G.siec || R.zabudowa !== G.wersjaZabudowy || R.czasy !== R.wersjaCzasow) {
    const stare = new Map(R.miejsca.map((m) => [m.b, m]));
    R.miejsca = [];
    for (const g in R.wg) R.wg[g].length = 0;
    for (let i = 1; i < B.length; i++) {
      const b = B[i];
      if (!b || b.typ !== 'usluga') continue;
      const d = MIEJSCA[b.kl];
      if (!d && b.kl !== 'komisariat') continue;
      const m = stare.get(b) || { b, nr: i, d: d || null, t: null, T: null, dziala: false, hotel: false, luksus: 1, goscie: 0, bogaci: 0, zysk: 0, szkoda: 0, obsluga: 1, chetnych: 0, przyjmuje: 1, zajete: 0, osadnicy: 0, ochotaCeny: 1, chroni: 1, wplyw: 0, w: 0, min: 0, stare: true };
      m.nr = i; m.stare = true;
      if (!d) { R.wg.komisariaty.push(m); continue; }
      R.miejsca.push(m); R.wg[GRUPA[d.typ]].push(m);
    }
    R.siec = G.siec; R.zabudowa = G.wersjaZabudowy; R.czasy = R.wersjaCzasow;
  }
  const M = R.miejsca;
  for (let k = 0, zostalo = R.pelne ? M.length : C.naKrok; k < M.length && zostalo > 0; k++) {
    const m = M[R.wskaznik = (R.wskaznik + 1) % M.length];
    if (m.d.typ === 'park' || (m.d.typ === 'hotel' && !m.d.luksus)) { m.stare = false; continue; }
    if (!m.stare) continue;
    czasyDoMiejsca(G, m); m.stare = false; zostalo--;
  }
  // hotele i parki nie potrzebują czasów z całego miasta; miejsce bez policzonych czasów jeszcze nie działa
  for (const l of [M, R.wg.komisariaty]) for (const m of l) {
    const b = m.b;
    m.dziala = !!(b.prad && b.woda && kot[m.nr]) && (!m.d || m.d.typ === 'park' || m.d.typ === 'hotel' || !!m.t);
    m.obsluga = b.p > 0 ? C.bezObslugi + (1 - C.bezObslugi) * Math.min(1, b.pracuje / b.p) : 1;
    m.chetnych = m.goscie = m.bogaci = m.wplyw = 0; m.ochotaCeny = 1;
  }
  // kasyno luksusowe: renoma i luksusowy hotel w pobliżu decydują, ilu bogatych gości je wybierze
  const L = K.luksus;
  for (const m of R.wg.kasyna) {
    if (!m.d.luksus) continue;
    m.hotel = R.wg.hotele.some((h) => h.dziala && h.d.luksus && minutyDo(m, h.nr) <= L.minuty);
    m.luksus = j01((G.renoma - L.od) / (L.komplet - L.od)) * (m.hotel ? 1 : L.bezHotelu);
  }
}

/** Potrzeba wypoczynku w mieście o `ludnosc` mieszkańcach (dom poziomu 3). */
export function potrzebaMiasta(ludnosc) {
  const N = C.potrzeba;
  return ludnosc <= N.od ? 0 : Math.min(N.max, Math.log(ludnosc / N.od) / Math.log(N.pelna / N.od));
}

// ------------------------------------------------------------------------------------------------ krok

/** Krok rozrywki o `dt` s. Woła gospodarka raz na sekundę, przed zadowoleniem domów. Zdarzenia: { typ: 'impreza', stan, … }. */
export function krokRozrywki(G, dt, zd = []) {
  const R = G.rozrywka;
  odswiezMiejsca(G);
  krokGosci(G);
  krokImprez(G, dt, zd);
  policz(G, dt);
  for (const k of ['miasteczko', 'kasyna', 'hotele']) R.miesiacTeraz[k] += (R.tempo[k] * dt) / C.miesiac;
  return zd;
}
/** Po wczytaniu zapisu: wszystko, co liczy się z miasta, od razu. */
export function odtworzRozrywke(G) { odswiezMiejsca(G); const s = G.rozrywka.statekNr; G.rozrywka.statekNr = G.statek.nr; krokGosci(G); G.rozrywka.statekNr = s; policz(G, 0); }

const roz = () => ({ p: new Float64Array(NK), potrzeba: 0, ma: 0, park: null, parkMin: 0, tlok: false, miasteczko: 0, tloczno: false, kasyno: 0, gra: 0, okazja: 0, impreza: null, przest: 0, halas: '', bogaci: false, brakuje: '' });
/** Wizyty, tłok, wpływy, przestępczość, długi i punkty każdego domu. */
function policz(G, dt) {
  const R = G.rozrywka, { B } = G, { parki, miasteczka, kasyna, stadiony, hotele, komisariaty } = R.wg;
  R.pelne = false;
  R.potrzebaMiasta = potrzebaMiasta(G.sumy.ludnosc);
  const wesole = MIEJSCA['wesole-miasteczko'], ochotaBiletu = ochotaCeny(R.cena, wesole.cena.zwykla);
  for (const m of miasteczka) m.ochotaCeny = ochotaBiletu;

  // wizyty: chętni do każdego miejsca, z kasyn od razu wydatki
  const limit = R.limit ? K.limit : null, stawki = limit ? limit.wydatek : 1;
  let graczy = 0;
  wizyty(G, (i, m, osob, min, poCo, gosc) => {
    m.chetnych += osob;
    if (poCo !== CELE.KASYNO) return;
    if (gosc) { m.goscie += osob; m.wplyw += osob * gosc.kr * gosc.wydaje * (m.d.luksus ? 1.6 : 1) * stawki; } else if (B[i].grupa === 'patrycjusze') { m.bogaci += osob; m.wplyw += osob * C.patrycjusze.wydatek * stawki; } else { graczy += osob * m.d.zadluza; m.wplyw += osob * m.d.wydatek * stawki; }
  });
  for (const m of R.miejsca) {
    const poj = m.d.typ === 'park' ? m.d.mieszkancow * C.wizyty.park : (m.d.wizyt || 0) * m.obsluga;
    m.przyjmuje = m.chetnych > poj ? poj / m.chetnych : 1;
  }

  // kasyna: ochrona, długi mieszkańców, wpływy
  let czynne = 0, czynnePolicji = 0, zKasyn = 0;
  for (const m of kasyna) if (m.dziala) czynne += m.d.pilnuje;
  for (const k of komisariaty) if (k.dziala) czynnePolicji++;
  const sprawnosc = czynne ? Math.min(1, (P0.naKomisariat * czynnePolicji) / czynne) : 1, szkody = limit ? limit.szkody : 1;
  R.tempo.kasyna = 0;
  for (const m of kasyna) {
    if (!m.dziala) { m.chroni = 1; continue; }
    m.chroni = minutyDoPolicji(R, m) <= P0.minuty ? sprawnosc : 0;
    m.wplyw *= m.przyjmuje * (1 - P0.kradzieze * (1 - m.chroni));
    m.szkoda = szkody * m.d.przestepczosc * (1 - (1 - P0.patrol) * m.chroni);
    zKasyn += P0.kasyno * m.szkoda; R.tempo.kasyna += m.wplyw;
  }
  for (const m of kasyna) m.zysk = (m.dziala ? m.wplyw : 0) - m.d.utrzymanie;
  const L = Math.max(1, G.sumy.ludnosc), bezrob = G.sumy.pracownicy > 0 ? 1 - G.sumy.zatrudnieni / G.sumy.pracownicy : 0;
  const gra = graczy / (L * C.wizyty.kasyno), cel = Math.min(1, 1.1 * gra * gra * szkody * (1 + 2 * bezrob));
  R.dlug += (cel - R.dlug) * (1 - Math.exp(-dt / K.tauDlugu));
  if (R.dlug < 1e-4 && cel === 0) R.dlug = 0;
  const przestMiasta = zKasyn + P0.dlugi * R.dlug, dlugPkt = K.dlugiPkt * Math.max(0, R.dlug - 0.1);

  R.tempo.miasteczko = 0;
  for (const m of miasteczka) { m.wplyw = m.chetnych * m.przyjmuje * R.cena; R.tempo.miasteczko += m.wplyw; }
  R.tempo.hotele = 0;
  for (const m of hotele) { m.wplyw = m.zajete * m.d.nocleg + m.osadnicy * C.goscie.osadnik; R.tempo.hotele += m.wplyw; }

  // domy
  const tlum = tlumTeraz(G, R.tlum), Z = C.zadowolenie, S = R.strefy, st = new Map(stadiony.map((m) => [m.b.id, m]));
  const pam = R.wspomnienia.map((w) => ({ w, m: st.get(w.stadion) || null, pamiec: Math.max(0, w.moc) * w.rozmach * Math.exp(-(G.czas - w.czas) / Q.tauPamieci), radosc: w.moc * IMPREZY[w.klucz].radosc * Math.exp(-(G.czas - w.czas) / Q.tauRadosci) }));
  const oczekuja = Math.min(R.strop, R.potrzebaMiasta * C.chetni.miasto);
  let sBrak = 0, sP = 0, sM = 0, sPrz = 0, bezParku = 0, ludzi = 0;
  S.clear();
  for (let i = 1; i < B.length; i++) {
    const b = B[i];
    if (!b || !(b.m > 0) || b.plac) continue;
    const r = b.roz || (b.roz = roz()), p = r.p;
    r.bogaci = b.grupa === 'patrycjusze';
    // zaspokojenie: najlepszy park, dodatek za park innej wielkości, reszta miasta
    let naj = 0, inny = 0;
    r.dostepne = R.dostepne; r.park = null; r.tlok = false; r.halas = '';
    for (const m of parki) {
      if (!m.dziala) continue;
      const t = spacer(b, m);
      if (t === Infinity) continue;
      const w = bliskoscParku(t, m.d.min) * m.d.sila * m.przyjmuje;
      if (w > naj) { if (r.park && r.park.b.kl !== m.b.kl) inny = Math.max(inny, naj); naj = w; r.park = m; r.parkMin = t; r.tlok = m.przyjmuje < 0.7; } else if (r.park && m.b.kl !== r.park.b.kl && w > inny) inny = w;
    }
    r.miasteczko = r.kasyno = 0; r.tloczno = false;
    for (const m of miasteczka) if (m.dziala) { const w = ochotaDojazdu(minutyDo(m, i)) * m.przyjmuje * Math.min(1, m.ochotaCeny); if (w > r.miasteczko) { r.miasteczko = w; r.tloczno = m.przyjmuje < 0.7; } }
    r.gra = 0;
    for (const m of kasyna) { const w = ochotaMiejsca(m, i, b.poziom) * m.przyjmuje; if (w > r.kasyno) r.kasyno = w; r.gra += 2 * w * m.d.pokusa * m.d.zadluza; }
    let pamiec = 0, radosc = 0, best = 0;
    r.impreza = null;
    for (const q of pam) { const d = q.m ? ochotaDojazdu(minutyDo(q.m, i)) : 0.5; pamiec += q.pamiec * d; radosc += q.radosc * d; if (Math.abs(q.radosc) > best) { best = Math.abs(q.radosc); r.impreza = q.w; } }
    r.okazja = Math.min(1, pamiec);
    r.potrzeba = Math.min(R.strop, R.potrzebaMiasta * C.potrzeba.poziomy[Math.max(0, Math.min(3, (b.poziom || 1) - 1))]);
    r.ma = naj + C.pieszo.inny * inny + C.wesole.sila * r.miasteczko + Q.sila * r.okazja + K.sila * r.kasyno;
    if (r.bogaci) patrycjusze(R, r, i, pam);
    const brak = r.potrzeba - r.ma;
    p[0] = brak > 0 ? Math.max(Z.dno, Z.minus * brak) : Z.plus * Math.min(1, -brak / Z.zapas);
    p[1] = Math.max(-12, Math.min(16, radosc));

    // stały hałas i kasyno obok patrycjusz ma już w wartości miejsca (`OKOLICA`)
    p[2] = 0;
    if (!r.bogaci) for (const m of miasteczka) if (m.dziala) halas(p, r, b, m, C.wesole.halas, 'wesołe miasteczko');
    for (const e of R.imprezy) if (e.stan === 'trwa' && st.has(e.stadion)) halas(p, r, b, st.get(e.stadion), Q.halas, 'impreza na stadionie');
    p[3] = 0;
    for (const e of tlum) { const v = e.ruch.dom(i); if (v < Infinity) p[3] = Math.min(p[3], Q.korekPkt * j01((v - 0.7) / 1.3)); }
    let prz = przestMiasta;
    if (!r.bogaci) for (const m of kasyna) if (m.dziala) { const dx = b.x - m.b.x, dy = b.y - m.b.y, d2 = dx * dx + dy * dy; if (d2 < P0.m * P0.m) prz += P0.obok * m.szkoda * (1 - Math.sqrt(d2) / P0.m); }
    if (b.tUslug[1] <= MIESZKALNE_MINUTY_POLICJI) prz *= 1 - (1 - P0.patrol) * sprawnosc;
    r.przest = Math.min(1, prz);
    p[4] = P0.pkt * Math.max(0, r.przest - 0.05);
    p[5] = r.bogaci ? 0 : dlugPkt * Math.min(1, r.gra);

    if (r.bogaci) continue;                                                     // potrzeba miasta i stref to potrzeba zwykłych ludzi
    const n = b.mieszka;
    ludzi += n; sBrak += n * Math.max(0, oczekuja - r.ma); sP += n * r.potrzeba; sM += n * Math.min(r.ma, r.potrzeba); sPrz += n * r.przest; if (!r.park) bezParku += n;
    let z = S.get(b.klucz);
    if (!z) S.set(b.klucz, z = { potrzeba: 0, ma: 0, bezParku: 0, n: 0 });
    z.potrzeba += r.potrzeba; z.ma += Math.min(r.ma, r.potrzeba); z.n++; if (!r.park) z.bezParku++;
  }
  const na = (v) => (ludzi ? v / ludzi : 0);
  R.brak = na(sBrak); R.srednie.potrzeba = na(sP); R.srednie.ma = na(sM); R.srednie.przestepczosc = na(sPrz); R.srednie.bezParku = na(bezParku);
}
/** Potrzeba i zaspokojenie rezydencji: tylko rzeczy z `chca`, które da się postawić; `brakuje` — najważniejsza z brakujących. */
function patrycjusze(R, r, i, pam) {
  const Q2 = C.patrycjusze, W = Q2.chca, mozna = (rodzaj) => R.dostepne.rodzaje.includes(rodzaj);
  const kasyno = R.wg.kasyna.some((m) => m.d.luksus && ochotaMiejsca(m, i, 4) > 0.3), hotel = R.wg.hotele.some((m) => m.d.luksus && m.dziala && minutyDo(m, i) <= Q2.minuty);
  let gala = 0;
  for (const q of pam) if (IMPREZY[q.w.klucz].wydarzenie === 3) gala = Math.max(gala, Math.min(1, 2 * q.pamiec));
  let suma = 0, ma = 0, naj = 0;
  r.brakuje = '';
  const chce = (jest, waga, dostepne, opis) => { if (!dostepne) return; suma += waga; ma += waga * jest; if (waga * (1 - jest) > naj + 1e-9) { naj = waga * (1 - jest); r.brakuje = opis; } };
  const park = r.park ? W[r.park.b.kl] || 0 : 0;
  chce(park / W['park-duzy'], W['park-duzy'], mozna('park-duzy'), 'brak dużego parku w zasięgu spaceru');
  chce(kasyno ? 1 : 0, W.kasyno, mozna('kasyno-luksusowe'), 'brak luksusowego kasyna w pobliżu');
  chce(gala, W.gala, mozna('stadion-duzy'), 'dawno nie było gali');
  chce(hotel ? 1 : 0, W.hotel, mozna('hotel-luksusowy'), 'brak luksusowego hotelu dla ich gości');
  r.potrzeba = Q2.dosyc * suma; r.ma = ma;
}
function halas(p, r, b, m, H, nazwa) {
  const dx = b.x - m.b.x, dy = b.y - m.b.y, d = Math.sqrt(dx * dx + dy * dy) - b.r - m.b.r;
  if (d >= H.m) return;
  const v = H.pkt * Math.min(1, 1.3 * (1 - Math.max(0, d) / H.m));
  if (v < p[2]) { p[2] = v; r.halas = nazwa; }
}

// ------------------------------------------------------------------------------------------------ zaczepy gospodarki

/** Punkty domu za rozrywkę: wpisuje `KLUCZE_ROZRYWKI.length` liczb do `out` od miejsca `od` (dom bez oceny — zera). */
export function punktyRozrywki(b, out, od) { for (let k = 0; k < NK; k++) out[od + k] = b.roz ? b.roz.p[k] : 0; }

const minuty = (t) => `${Math.max(1, Math.round(t))} min`;
/** Czego domowi najbardziej brakuje (zdanie do ujemnych punktów wypoczynku). */
function czegoBrak(r, D) {
  if (!r.park) return 'brak parku w zasięgu spaceru';
  if (r.tlok) return `${r.park.d.nazwa.toLowerCase()} ${minuty(r.parkMin)} stąd jest zatłoczony`;
  if ((D.miasteczko || D.stadion) && r.miasteczko < 0.3 && r.okazja < 0.2 && r.kasyno < 0.3) return 'brak rozrywki w okolicy, jest tylko park';
  if (D.miasteczko && r.miasteczko < 0.3) return r.tloczno ? 'wesołe miasteczko jest zatłoczone' : 'brak wesołego miasteczka w pobliżu';
  if (D.stadion && r.okazja < 0.2) return 'dawno nie było dobrej imprezy';
  return D.miasteczko || D.stadion ? 'takie miasto potrzebuje więcej parków i rozrywki' : 'takie miasto potrzebuje większych parków';
}
/** Zdanie do punktów rozrywki domu. */
export function opisRozrywki(b, klucz, pkt) {
  const r = b.roz;
  switch (klucz) {
    case 'wypoczynek': {
      if (r.bogaci) return pkt < 0 ? r.brakuje : 'rozrywka na ich poziomie';
      if (pkt < 0) return czegoBrak(r, r.dostepne || DOSTEPNE);
      const co = [];
      if (r.park) co.push(`${r.park.d.nazwa.toLowerCase()} ${minuty(r.parkMin)} stąd`);
      if (r.miasteczko > 0.3) co.push('wesołe miasteczko');
      if (r.okazja > 0.2) co.push('niedawne imprezy');
      if (!co.length && r.kasyno > 0.3) co.push('kasyno');
      return co.length ? co.slice(0, 2).join(' i ') : 'jest gdzie odpocząć';
    }
    case 'impreza': return r.impreza ? `${IMPREZY[r.impreza.klucz].nazwa.toLowerCase()}: ${pkt > 0 ? 'było świetnie' : 'przerwana w połowie, wielkie rozczarowanie'}` : 'po imprezie';
    case 'halasRozrywki': return `hałas: ${r.halas}`;
    case 'korek': return 'korki przez imprezę na stadionie';
    case 'przestepczosc': return b.tUslug[1] <= MIESZKALNE_MINUTY_POLICJI ? 'przestępczość przez kasyna' : 'przestępczość przez kasyna, a policja jest za daleko';
    case 'dlugi': return 'długi z kasyna';
    default: return klucz;
  }
}
/** Mnożnik chętnych na statek (1 — komplet): nudna kolonia przestaje przyciągać. */
export const mnoznikRozrywki = (R) => 1 - j01((R.brak - C.chetni.od) / (C.chetni.zero - C.chetni.od));

/** Czy strefa domów ma dość wypoczynku na poziom `poziom`: null — tak, inaczej zdanie. */
export function brakWypoczynku(R, klucz, poziom) {
  const cz = C.poziomy[poziom], z = R.strefy.get(klucz);
  if (!cz || !z || z.potrzeba < C.poziomy.prog * z.n || z.ma >= cz * z.potrzeba) return null;
  return z.bezParku > 0.3 * z.n ? 'za mało wypoczynku: brakuje parku w pobliżu' : `za mało rozrywki: ${Math.round((100 * z.ma) / z.potrzeba)}% z potrzebnych ${cz * 100}%`;
}

/** Zdania do uwag miasta (`podsumowanie`). */
export function uwagiRozrywki(G) {
  const R = G.rozrywka, u = [], s = R.srednie, m = mnoznikRozrywki(R);
  const D = R.dostepne, czego = s.bezParku > 0.35 || !(D.miasteczko || D.stadion) ? 'parków' : D.miasteczko && !R.wg.miasteczka.length ? 'wesołego miasteczka' : D.stadion ? 'imprez i nowych miejsc' : 'parków';
  if (m < 0.99) u.push(m <= 0 ? `W kolonii jest nudno i nikt nowy nie chce przylecieć. Najbardziej brakuje ${czego}.` : `Mieszkańcom brakuje rozrywki, dlatego chętnych na statek jest mniej. Najbardziej brakuje ${czego}.`);
  if (s.przestepczosc > 0.25) u.push('Przestępczość rośnie przez kasyna. Pomoże komisariat w pobliżu albo limit stawek.');
  if (R.dlug > 0.35) u.push('Mieszkańcy toną w długach z kasyn.');
  for (const e of R.imprezy) if (e.stoi) u.push(`Stadion nie ma ${e.stoi === 'prad' ? 'prądu' : 'wody'}. ${IMPREZY[e.klucz].nazwa}: impreza zostanie przerwana za ${Math.max(1, Math.ceil(Q.przerwa - e.przerwa))} s.`); else if (e.stan === 'trwa') u.push(`Trwa impreza: ${IMPREZY[e.klucz].nazwa}, widzów ${e.widzow}.`);
  return u;
}
const odmiana = (n, a, b, c) => { const d = n % 10, s = n % 100; return `${n} ${n === 1 ? a : d >= 2 && d <= 4 && (s < 12 || s > 14) ? b : c}`; };
/**
 * Stan miejsca rozrywki dla obrazu: { dziala — ma prąd, wodę i drogę, pelne 0…1 — ilu gości wobec pojemności }. Stadion — `stanStadionu`
 * (`rozrywkaImprezy.js`). null — nie ma takiego budynku.
 */
export function stanMiejsca(G, id) {
  const i = G.mapa.get(id), b = i === undefined ? null : G.B[i], d = b && MIEJSCA[b.kl];
  if (!d) return null;
  const m = G.rozrywka.miejsca.find((q) => q.b === b), dziala = !!(b.prad && b.woda && G.kot[i]);
  if (!m || !dziala) return { dziala, pelne: 0 };
  const jest = d.typ === 'hotel' ? m.zajete + m.osadnicy : m.chetnych, miejsc = d.typ === 'hotel' ? d.lozek : d.typ === 'park' ? d.mieszkancow * C.wizyty.park : d.wizyt || Infinity;
  // średnio miejsce jest pełne w części `jest / miejsc`; w szczycie doby więcej, nocą park stoi pusty
  return { dziala, pelne: j01((jest / miejsc) * rytmTeraz(G, d.typ)) };
}
/** Dlaczego kasyno zarabia albo traci: najważniejszy powód jednym zdaniem (bez kropki). */
export function powodKasyna(G, m) {
  const R = G.rozrywka, L = K.luksus, inne = R.wg.kasyna.filter((q) => q.dziala).length - 1;
  if (!m.dziala) return 'stoi bez prądu, wody albo drogi';
  if (m.d.luksus && m.luksus < 0.5 && m.zysk < 0) return G.renoma < (L.od + L.komplet) / 2 ? `bogaci goście przylecą przy renomie od ${Math.round((L.od + L.komplet) / 2)}, dziś jest ${Math.round(G.renoma)}` : 'brak luksusowego hotelu w pobliżu';
  if (m.chroni < 0.5) return minutyDoPolicji(R, m) <= P0.minuty ? 'policja nie nadąża z tyloma kasynami, giną pieniądze' : 'brak komisariatu w pobliżu, giną pieniądze';
  if (m.obsluga < 0.6) return 'brakuje pracowników';
  if (m.przyjmuje < 0.9) return 'jest pełne, część graczy odchodzi';
  const kto = m.goscie > 0.5 * m.chetnych ? 'głównie przyjezdni' : `głównie ${m.bogaci > 0.5 * m.chetnych ? NAZWY_GRUP_LUDZI.patrycjusze : 'mieszkańcy'}`, gra = `${String(Math.round(m.chetnych)).replace(/\B(?=(\d{3})+$)/g, '\u00a0')} graczy na miesiąc, ${kto}`;
  if (m.zysk >= 0) return gra;
  if (m.d.zHotelu && !R.wg.hotele.some((h) => h.dziala)) return `brak hotelu w mieście, bez jego gości ma ${gra}`;
  if (R.limit) return 'limit stawek zmniejsza wpływy';
  return inne > 0 ? `dzieli graczy z innymi kasynami (${inne}), ma ${gra}` : `za mało graczy w okolicy, ${gra}`;
}
/** Zdania po kliknięciu miejsca rozrywki (`szczegolyBudynku`); `b` — jego rekord. */
export function uwagiMiejsca(G, b) {
  const R = G.rozrywka, m = R.miejsca.find((q) => q.b === b), u = [];
  if (!m) return u;
  const D = m.d, kr = (v) => `${Math.round(v)} kr na miesiąc`;
  if (D.typ === 'kasyno') { u.push(`${m.zysk < 0 ? 'Traci' : 'Zarabia'} ${kr(Math.abs(m.zysk))}: ${powodKasyna(G, m)}.`); return u; }
  if (!m.dziala) return u;
  if (D.typ === 'park') u.push(`Zasięg spaceru ${D.min} min, odwiedza ${odmiana(Math.round(m.chetnych / C.wizyty.park), 'mieszkaniec', 'mieszkańców', 'mieszkańców')} z ${D.mieszkancow} miejsc.`);
  if (D.typ === 'miasteczko') u.push(`Gości ${Math.round(m.chetnych * m.przyjmuje)} na miesiąc, bilety dają ${kr(m.wplyw)}.`);
  if (D.typ === 'hotel') u.push(`Zajęte łóżka: ${m.zajete + m.osadnicy} z ${D.lozek} (goście ${m.zajete}, osadnicy ${m.osadnicy}).`);
  if (D.typ === 'stadion') { const e = R.imprezy.find((q) => q.stadion === b.id); u.push(e ? `${e.stan === 'plan' ? 'Następna impreza' : e.stan === 'zjazd' ? 'Zjeżdżają się widzowie' : e.stan === 'trwa' ? 'Teraz' : 'Widzowie wracają do domów'}: ${IMPREZY[e.klucz].nazwa}.` : 'Żadna impreza nie jest zaplanowana.'); }
  if (D.typ !== 'park' && D.typ !== 'hotel' && m.przyjmuje < 0.9) u.push('Za ciasno, część chętnych odchodzi.');
  if (m.obsluga < 0.7) u.push('Brakuje pracowników, dlatego przyjmuje mniej gości.');
  return u;
}

// ------------------------------------------------------------------------------------------------ zapis

export function zapiszRozrywke(R) {
  const z = {};
  for (const k in R) if (!ULOTNE.includes(k)) z[k] = R[k];
  return JSON.parse(JSON.stringify({ ...z, imprezy: R.imprezy.map(({ ruch, ...e }) => e) }));
}
/** Wczytanie; brak pola (stary zapis) albo zepsute dane — miasto bez rozrywki. `statekNr` — licznik statków gospodarki. */
export function wczytajRozrywke(dane, statekNr = 0) {
  const R = utworzRozrywke();
  R.statekNr = statekNr;
  if (!dane || dane.wersja !== C.wersja) return R;
  const d = JSON.parse(JSON.stringify(dane)), W = MIEJSCA['wesole-miasteczko'].cena;
  for (const k of ['dlug', 'kasa', 'nrGosci', 'nrImprezy', 'statekNr']) if (Number.isFinite(d[k])) R[k] = d[k];
  if (Number.isFinite(d.cena)) R.cena = Math.max(0, Math.min(W.max, d.cena));
  R.limit = d.limit === true;
  for (const k in R.miesiacTeraz) if (Number.isFinite(d.miesiacTeraz?.[k])) R.miesiacTeraz[k] = d.miesiacTeraz[k];
  const lista = (k, dobra) => { if (Array.isArray(d[k])) R[k] = d[k].filter((q) => q && dobra(q)); };
  lista('goscie', (p) => p.osob > 0 && [p.od, p.do, p.kr, p.wydaje].every(Number.isFinite) && Number.isInteger(p.gdzie));
  lista('imprezy', (e) => IMPREZY[e.klucz] && Number.isFinite(e.start) && (e.stan === 'plan' || (['zjazd', 'trwa', 'rozjazd'].includes(e.stan) && Array.isArray(e.zDomow) && Number.isFinite(e.koniec))));
  R.imprezy = R.imprezy.map((e) => ({ przerwa: 0, stoi: null, powody: [], frekwencja: 0, wplyw: 0, ...e }));
  lista('wspomnienia', (w) => IMPREZY[w.klucz] && Number.isFinite(w.moc));
  lista('historia', (w) => IMPREZY[w.klucz]);
  if (d.znuzenie && typeof d.znuzenie === 'object') for (const k in d.znuzenie) if (IMPREZY[k] && Number.isFinite(d.znuzenie[k])) R.znuzenie[k] = d.znuzenie[k];
  return R;
}
