// KOLEJKA DO TORU SZYBKIEGO RUCHU (moduł czysty rdzenia): kto stoi na szynie wyrzutni, kto rusza i kiedy przychodzi kolej gracza.
// Umowa: docs/nowa-gra/KONTRAKT-tor-w-grze.md, „Dokowanie i kolejka”. Prowadzenie okrętu na platformę: `dokowanieToru.js`.
//
// Platformy ze statkami nadjeżdżają kanałem miasta A nisko nad dnem, wchodzą na dziób szyny i ustawiają się jedna za drugą przed Bramą.
// Pierwsza rusza co `odstep` sekund tym samym ruchem co platforma gracza (`trasa.krok`), reszta podjeżdża. Pusta platforma gracza jest
// zwykłym wpisem tej samej listy, tylko jej miejsce jest stałe (`sStart`), bo tam schodzi okręt. Druga stacja, przy Koronie miasta B (`stacjeToru.js`),
// ma własną listę: platformy wjeżdżają tam szyną spod dna kanału i ustawiają się na zboczu rampy.
//
// Wpis: { nr, rodzaj, pol, s, y, v, faza: 'dojazd' | 'jedzie', ustepuje: 0 | ±1, gracza, pusta, cel }. `s` — droga [m], `y` — od osi pasa.
import { resolveStanding } from '../../data/factions.js';
import { KLAPA_KOLEJKI, Z_TORU } from '../../game/tor21/trasa21.js';

/** Połowa długości platformy statku [m] (`tor21.json`: `platforma-<rodzaj>`.polowa). */
export const POL_STATKU = Object.freeze({ jacht: 282, liniowiec: 317, kurier: 106, fregata: 153, niszczyciel: 200 });
export const STATKI_WOJSKOWE = Object.freeze(['fregata', 'niszczyciel']);
const MIESZANKA = Object.freeze(['liniowiec', 'jacht', 'kurier', 'jacht', 'niszczyciel', 'kurier', 'liniowiec', 'jacht', 'fregata', 'kurier', 'jacht', 'liniowiec', 'kurier']);

export const KOLEJKA_TORU = Object.freeze({
  odstep: 8,              // [s] między startami
  rozjazd: 5,             // [s] po ostatnim starcie droga jest wolna (statek minął Bramę)
  stale: 5,               // tyle statków czeka zwykle, bez gracza
  czolo: 260,             // [m] od Bramy do przodu pierwszej platformy
  luz: 60,                // [m] między platformami
  wejscie: KLAPA_KOLEJKI.przeslo,      // [przęsła] skąd nadjeżdżają platformy: z szybu pod dnem kanału, przez klapę
  dziobSzyny: 157.72,     // [przęsła] tu platforma musi już być na wysokości szyny
  poczekalnia: 155.75,    // [przęsła] przód pierwszej platformy, która jeszcze nie ma miejsca na szynie
  nisko: -650, spod: Z_TORU, wynurzenie: 3200, wspinanie: 3200,     // [m] wysokość dojazdu, start w szybie i drogi wznoszenia (przez dno tylko w otworze klapy, pilnuje test)
  vDojazd: 900, vSzyna: 460, a: 240,       // [m/s, m/s²]
  bok: 770, vBok: 170, aBok: 90,           // ustępowanie: platforma schodzi z szyny w bok i czeka obok
  znika: 150000,          // [m] za Bramą statek z kolejki przestaje istnieć
  zasieg: 120000,         // [m] dalej od wyrzutni kolejki nie ma
  zPustej: 45000          // [m] przy stacji B, gdy gracz jest już tak blisko, kolejka zbiera się od zera
});

/**
 * KTO MA PIERWSZEŃSTWO. `przed` — ilu statkom gracz ustępuje według nastawienia Terra Novy (`resolveStanding`). Okręt wojskowy omija
 * czekających, ale dopiero od `priorytetOd`: przy słabej reputacji czeka jak wszyscy. Najdłuższe czekanie na wolną drogę: `najdluzej`.
 * Na torze jest inaczej: kto już wsiadł okrętem wojskowym, temu zwykły ruch ustępuje przy każdej reputacji (`naTorze`).
 */
export const PRAWO_PRZEJAZDU = Object.freeze({
  przed: Object.freeze({ unfriendly: 6, neutral: 5, friendly: 2, allied: 1 }),
  priorytetOd: Object.freeze(['friendly', 'allied']),
  najdluzej: 60           // [s]
});

/** → { wolno, przed, priorytet (w kolejce), naTorze, nastawienie: { id, label } }. `wojskowy` — bool albo 0 / 1, `reputacja` −100…100. */
export function prawoPrzejazdu({ wojskowy = false, reputacja = 0 } = {}) {
  const n = resolveStanding(reputacja), wolno = n.canDock, priorytet = wolno && !!wojskowy && PRAWO_PRZEJAZDU.priorytetOd.includes(n.id);
  return { wolno, priorytet, naTorze: !!wojskowy, przed: priorytet ? 0 : PRAWO_PRZEJAZDU.przed[n.id] ?? 0, nastawienie: { id: n.id, label: n.label } };
}

const gladko = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** Ruch do celu z ograniczonym przyspieszeniem i miękkim końcem: stan [x, v] w miejscu. Bliżej niż `blisko` siada na celu (dla kątów w radianach — ułamek). */
export function dojedz(o, x, v, cel, vMaks, a, dt, blisko = .02) {
  const d = cel - o[x], m = Math.abs(d), chce = Math.sign(d) * Math.min(vMaks, Math.sqrt(1.3 * a * m), 1.6 * m), dv = a * dt;
  o[v] += Math.max(-dv, Math.min(dv, chce - o[v]));
  o[x] += o[v] * dt;
  if (Math.abs(cel - o[x]) < blisko && Math.abs(o[v]) < 5 * blisko) { o[x] = cel; o[v] = 0; }
}

/**
 * Kolejka przy wyrzutni trasy `T`. `pol` — połowa platformy gracza, `pod` — jej wysokość względem osi toru, `podMala` — to samo dla
 * platform zwykłych statków [m]. `ziarno` ustala kolejność statków. `wjazd` { od, dziob, poczekalnia } [m drogi] — stacja, do której platformy jadą całą
 * drogę po szynie (`T.szyna`); bez niego to wyrzutnia miasta A.
 *
 * Kto stoi przed kim, mówi miejsce na torze (`uszereguj`), a nie kolejność dopisania. Dwie zasady pilnują, żeby ruch nigdy nie stanął: kto raz
 * dostał wjazd na szynę, nie traci go, a kto wraca z boku, zajmuje na liście miejsce tam, gdzie naprawdę stoi.
 */
export function utworzKolejke(T, { pol = 925, pod = 0, podMala = -199, ziarno = 1, wjazd = null } = {}) {
  const Q = KOLEJKA_TORU, K = T.o.krok, slot = T.sStart, granicaSzyny = T.sA - Q.czolo, sWejscia = wjazd ? wjazd.od : Q.wejscie * K, sDziobu = wjazd ? wjazd.dziob : Q.dziobSzyny * K, sPoczekalni = wjazd ? wjazd.poczekalnia : Q.poczekalnia * K, tyl = slot + pol + Q.luz, lista = [], w = { z: 0, kat: 0 };
  let nr = ziarno, czas = 0, ostatni = -1e3, dodaj = 0, czynna = false, czekajaZaGraczem = false;

  const wpis = (rodzaj, s) => ({ nr: nr++, rodzaj, pol: rodzaj ? POL_STATKU[rodzaj] : pol, s, y: 0, v: 0, vy: 0, faza: 'dojazd', ustepuje: 0, gracza: !rodzaj, pusta: false, za: false, naSzyne: false, czekaNaWjazd: false, cel: s });
  const nastepny = () => MIESZANKA[nr % MIESZANKA.length];
  const czeka = (e) => e.faza === 'dojazd', wBok = (e) => e.ustepuje !== 0 || Math.abs(e.y) > 1;
  const gracza = () => lista.find((e) => e.gracza) ?? null;
  const obok = (a, b, zapas = Q.luz) => Math.abs(a.s - b.s) < a.pol + b.pol + zapas;

  /** Wysokość osi toru pod platformą o połowie długości `p` [m]: szyna, a przed nią dojazd nad dnem kanału. */
  function os(s, p) {
    if (wjazd) return T.szyna(s, w).z;
    const koniec = sDziobu - p - 20;
    if (s >= koniec) return T.os(s, w).z;
    const g = gladko((s - koniec + Q.wspinanie) / Q.wspinanie);
    return s < sWejscia + Q.wynurzenie ? Q.spod + (Q.nisko - Q.spod) * gladko((s - sWejscia) / Q.wynurzenie) : Q.nisko * (1 - g);
  }
  /** Poza platformy wpisu: wy.z — jej wysokość w świecie, wy.kat — cięciwa pod nią. */
  function poza(e, wy) {
    const p = e.pol;
    wy.z = os(e.s, p) + (e.rodzaj ? podMala : pod);
    wy.kat = Math.atan((os(e.s + p, p) - os(e.s - p, p)) / (2 * p));
    return wy;
  }

  /** Jadący, potem stojący przed graczem, jego platforma i ci za nią, w każdej grupie od Bramy do tyłu. */
  const ranga = (e) => (!czeka(e) ? 0 : e.gracza ? 2 : e.za ? 3 : 1);
  const uszereguj = () => lista.sort((a, b) => ranga(a) - ranga(b) || b.s - a.s || a.nr - b.nr);

  /** Miejsca od Bramy do tyłu. `g` — dotąd sięga wolna szyna, `p` — wolna poczekalnia przed jej dziobem. */
  function ustawCele(przeszkoda) {
    let g = Math.min(granicaSzyny, przeszkoda - Q.luz), p = sPoczekalni;
    for (const e of lista) {
      if (!czeka(e) || e.ustepuje) continue;
      if (g === -Infinity) e.naSzyne = false;      // przed nim ktoś jeszcze czeka na wjazd
      if (e.gracza ? e.naSzyne || g >= slot + pol : e.naSzyne || e.pusta && g > -Infinity || g - 2 * e.pol >= tyl - 1) {
        e.naSzyne = true; e.cel = e.gracza ? Math.min(g - e.pol, slot) : g - e.pol;
      } else { e.cel = p - e.pol; if (!e.gracza) g = -Infinity; }
      if (Math.abs(e.y) > 1) e.cel = Math.min(e.cel, e.s);
      const za = e.cel - e.pol - Q.luz;
      if (e.naSzyne) g = za;
      p = Math.min(p, za);      // także za kimś, kto ma już wjazd, ale jeszcze stoi w poczekalni
    }
  }
  /** Czy wracający z boku ma zajętą oś: ktoś tam stoi albo wraca przed nim. */
  const zajete = (e, i) => lista.some((q, j) => q !== e && czeka(q) && !q.czekaNaWjazd && obok(q, e) && (Math.abs(q.y) < 400 || !q.ustepuje && j < i));
  /** Bok, na który może zejść `e`: +1, −1 albo 0, gdy po obu stronach ktoś już czeka. */
  function wolnyBok(e, chce) {
    if (Math.abs(e.y) > 100) return Math.sign(e.y);
    const stanie = (q) => q.s + q.v * Math.abs(q.v) / (2 * Q.a), s0 = Math.min(e.s, stanie(e)), s1 = Math.max(e.s, stanie(e));      // zanim zejdzie, jeszcze przejedzie drogę hamowania
    for (const b of [chce, -chce]) if (!lista.some((q) => q !== e && czeka(q) && stanie(q) > s0 - q.pol - e.pol - Q.luz && q.s < s1 + q.pol + e.pol + Q.luz && (q.ustepuje || (Math.abs(q.y) > 100 ? Math.sign(q.y) : 0)) === b)) return b;
    return 0;
  }
  /** Za ile sekund droga będzie wolna, gdy przed graczem stoi `ile` statków. */
  function czasDo(ile) {
    let t = ostatni - czas, n = 0;      // chwila poprzedniego startu względem teraz
    const start = (s) => { t = Math.max(t + Q.odstep, granicaSzyny - 300 - s > 2 ? (granicaSzyny - 300 - s) / 640 + 2.5 : 0); n++; };
    for (const e of lista) if (n < ile && przedGraczem(e)) start(e.s);
    for (let i = 0; n < ile; i++) start(sWejscia - i * 700);
    return Math.max(0, t + Q.rozjazd);
  }
  /** Ilu statków brakuje przed graczem z prawem `P`, gdy `n` już tam stoi. Na stacji B jadą one spod dna aż pod wierzchołek, więc nadjedzie tylko tylu, żeby czekanie nie przekroczyło minuty. */
  function brakuje(P, n) { let m = Math.max(0, P.przed - n); if (wjazd) while (m > 0 && czasDo(n + m) > PRAWO_PRZEJAZDU.najdluzej) m--; return m; }
  const stoi = (e) => Math.abs(e.s - e.cel) < 2 && Math.abs(e.v) < 3 && Math.abs(e.y) < 1;

  /** Czekające statki od razu na miejscach. `pusto` — gracz jest już tak blisko, że wyskoczyłyby mu przed dziobem: wtedy dopiero nadjadą. */
  function wypelnij(pusto = false) {
    lista.length = 0; dodaj = 0; ostatni = czas - Q.odstep + 2.5;
    for (let i = 0; i < (pusto ? 0 : Q.stale); i++) lista.push(wpis(nastepny(), -i));
    ustawCele(Infinity);
    for (const e of lista) e.s = e.cel;
  }

  const wroccie = () => { for (const q of lista) q.ustepuje = 0; };
  /** Kto liczy się przed graczem (bez zamówienia: wszyscy czekający), bez tych, którzy ustępują. */
  const przedGraczem = (e) => czeka(e) && !e.gracza && !e.za && !e.ustepuje;
  const przede = () => lista.reduce((n, e) => n + (przedGraczem(e) ? 1 : 0), 0);

  /** Okręt wojskowy, który już wjechał na szynę, nikomu nie ustępuje. */
  const nieUstapi = (e) => STATKI_WOJSKOWE.includes(e.rodzaj) && e.naSzyne && e.s > sDziobu;
  /** Ustępowanie: przed graczem zostaje `ile` pierwszych, reszta schodzi na bok. Zwraca, ilu zostało. */
  function przepusc(ile) {
    let n = 0, strona = 1;
    for (const e of lista) {
      if (!czeka(e) || e.gracza || e.za || e.pusta) continue;
      const b = n < ile || nieUstapi(e) ? 0 : wolnyBok(e, strona);
      e.ustepuje = b; if (b) strona = -b; else n++;
    }
    return n;
  }

  return {
    lista, os, poza, gracza, przede,
    get czynna() { return czynna; },
    /** Platforma gracza ma swoje miejsce na szynie i już na nim stoi. */
    gotowa() { const e = gracza(); return !!e && e.naSzyne && e.cel === slot && stoi(e); },
    /** Platforma gracza dostała wjazd na szynę: przed nią są tylko statki stojące już w wyrzutni. */
    wjezdza() { const e = gracza(); return !!e && e.naSzyne && dodaj === 0; },
    /** Droga przed graczem wolna: nikt nie czeka i ostatni statek minął Bramę. */
    wolna() { return przede() === 0 && dodaj === 0 && czas - ostatni >= Q.rozjazd; },

    /** Zamówienie platformy z prawem przejazdu `P` (`prawoPrzejazdu`). Pusta platforma, która nie minęła jeszcze miejsca gracza, wraca do służby. */
    zamow(P) {
      if (!czynna) { czynna = true; wypelnij(!!wjazd); }
      czekajaZaGraczem = false;
      let e = lista.find((q) => q.pusta && czeka(q) && q.s < slot + 40);
      if (e) { e.pusta = false; e.gracza = true; for (const q of lista) q.za = czeka(q) && q !== e && q.s < e.s; }
      else { e = wpis(null, sWejscia); e.czekaNaWjazd = true; }
      uszereguj();
      const n = przepusc(P.przed);
      dodaj = e.czekaNaWjazd ? brakuje(P, n) : 0;
      if (e.czekaNaWjazd) lista.push(e);
      uszereguj();
      return e;
    },
    /** Rezygnacja: platforma jedzie dalej pusta, a kto ustąpił, wraca na szynę, gdy ona minie Bramę. */
    zwolnij() {
      const e = gracza(); dodaj = 0;
      for (const q of lista) q.za = false;
      if (e && !e.czekaNaWjazd) { e.pusta = true; e.gracza = false; return; }
      if (e) lista.splice(lista.indexOf(e), 1);
      if (!lista.some((q) => q.pusta && q.s - q.pol <= T.sA)) wroccie();
    },
    /** Okręt już stoi na platformie w miejscu startu (start gry, F9): szyna przed nim jest pusta. */
    naMiejscu() { czynna = true; czekajaZaGraczem = false; lista.length = 0; dodaj = 0; ostatni = -1e3; const e = wpis(null, slot); e.naSzyne = true; lista.push(e); return e; },
    /** Platforma gracza ruszyła: od teraz prowadzi ją `tor.js`, a kto stoi z boku, czeka, aż ona minie Bramę. */
    ruszyla() { const e = gracza(); if (e) lista.splice(lista.indexOf(e), 1); for (const q of lista) q.za = false; ostatni = czas; czekajaZaGraczem = true; },

    /**
     * Krok. `odGracza` — odległość okrętu gracza od wyrzutni [m], `tylGracza` — tył jego platformy jadącej torem [m drogi], gdy jest tak blisko, że
     * nikt nie może za nią ruszyć (w innym razie Infinity). `zajety` — szyną przy stacji jedzie coś innego (gracz do miasta B, pusta platforma): kolejki nie ma.
     * `wSkrajni` — okręt gracza zagradza szynę przed pierwszą platformą: rusza dopiero, gdy odleci.
     */
    krok(dt, odGracza, tylGracza = Infinity, zajety = false, wSkrajni = false) {
      czas += dt;
      const blisko = !zajety && (odGracza < Q.zasieg || !!gracza());
      if (blisko !== czynna) { czynna = blisko; if (blisko) wypelnij(!!wjazd && odGracza < Q.zPustej); else { lista.length = 0; dodaj = 0; } }
      if (!czynna) return;
      if (czekajaZaGraczem && tylGracza > T.sA) { czekajaZaGraczem = false; wroccie(); }
      // kogo platforma gracza minęła, gdy stał z boku, ten jest już za nią
      const g0 = gracza(); if (g0 && !g0.czekaNaWjazd) for (const q of lista) if (czeka(q) && !q.ustepuje && q.s < g0.s) q.za = true;
      uszereguj(); ustawCele(tylGracza);
      let czekaja = 0;
      for (let i = 0; i < lista.length; i++) {
        const e = lista[i];
        if (!czeka(e)) {
          const s0 = e.s - e.pol; T.krok(e, dt);
          if (e.pusta && s0 <= T.sA && e.s - e.pol > T.sA && !gracza()) wroccie();
          if (e.s > T.sA + Q.znika) lista.splice(i--, 1);
          continue;
        }
        if (!e.gracza) czekaja++;
        dojedz(e, 'y', 'vy', e.ustepuje ? e.ustepuje * Q.bok : Math.abs(e.y) > 400 && zajete(e, i) ? e.y : 0, Q.vBok, Q.aBok, dt);
        // z boku stoi w miejscu, na osi nie dogania poprzednika i nie cofa się na następnego
        let cel = wBok(e) ? e.s : e.cel, przod = Infinity;
        if (!wBok(e)) for (let j = 0; j < lista.length; j++) {
          const q = lista[j]; if (q === e || !czeka(q) || q.czekaNaWjazd || Math.abs(q.y) >= 560) continue;
          const d = q.pol + e.pol + Q.luz;
          if (q.s > e.s || q.s === e.s && j < i) przod = Math.min(przod, q.s - d); else if (cel < e.s) cel = Math.max(cel, Math.min(e.s, q.s + d));
        }
        if (e.czekaNaWjazd) { if (dodaj > 0 || przod < e.s) continue; e.czekaNaWjazd = false; }
        const vM = e.s < sDziobu - 3500 ? Q.vDojazd : Q.vSzyna + (Q.vDojazd - Q.vSzyna) * Math.max(0, Math.min(1, (sDziobu - 1200 - e.s) / 2300));
        dojedz(e, 's', 'v', Math.max(Math.min(cel, przod), e.s - 130), vM, Q.a, dt);
      }
      // start pierwszego
      const p = lista.find((e) => czeka(e) && !e.ustepuje);
      if (p && !wSkrajni && tylGracza === Infinity && !p.gracza && p.naSzyne && p.s > sDziobu && czas - ostatni >= Q.odstep && stoi(p)) { p.faza = 'jedzie'; p.v = 0; ostatni = czas; }
      // nowe statki: brakujące przed graczem, poza tym zwykły ruch, gdy gracz niczego nie zamówił
      const za = lista.reduce((m, e) => (czeka(e) && !e.gracza && Math.abs(e.y) < 560 ? Math.min(m, e.s - e.pol) : m), Infinity);
      if (za - Q.luz > sWejscia + 640 && (dodaj > 0 || !gracza() && czekaja < Q.stale)) { lista.push(wpis(nastepny(), sWejscia)); if (dodaj > 0) dodaj--; }
    },

    /** Za ile sekund droga będzie wolna, gdy przed graczem stoi `ile` statków (bez argumentu — z obecnego stanu). */
    czasDoWolnej: (ile = przede() + dodaj) => czasDo(ile),
    /** Ilu statkom ustąpi zamawiający z prawem `P`: wojskowe na szynie stoją zawsze. */
    zapowiedz(P) {
      if (!P.wolno || !czynna && !wjazd) return P.przed;
      let n = 0, w0 = 0; for (const e of lista) if (czeka(e) && !e.gracza) { if (n < P.przed) n++; else if (nieUstapi(e)) w0++; }
      return n + brakuje(P, n) + w0;
    },
    /** Miejsce gracza: ilu przed nim (z tymi, którzy dopiero nadjadą). */
    miejsce: () => przede() + dodaj
  };
}
