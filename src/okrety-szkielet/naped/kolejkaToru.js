// KOLEJKA DO TORU SZYBKIEGO RUCHU (moduł czysty rdzenia): kto stoi na szynie wyrzutni, kto rusza i kiedy przychodzi kolej gracza.
// Umowa: docs/nowa-gra/KONTRAKT-tor-w-grze.md, „Dokowanie i kolejka”. Prowadzenie okrętu na platformę: `dokowanieToru.js`.
//
// Platformy ze statkami nadjeżdżają kanałem miasta A nisko nad dnem, wchodzą na dziób szyny i ustawiają się jedna za drugą przed Bramą.
// Pierwsza rusza co `odstep` sekund tym samym ruchem co platforma gracza (`trasa.krok`), reszta podjeżdża. Pusta platforma gracza jest
// zwykłym wpisem tej samej listy, tylko jej miejsce jest stałe (`sStart`), bo tam schodzi okręt.
//
// Wpis: { nr, rodzaj, pol, s, y, v, faza: 'dojazd' | 'jedzie', ustepuje: 0 | ±1, gracza, pusta, cel }. `s` — droga [m], `y` — od osi pasa.
import { resolveStanding } from '../../data/factions.js';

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
  wejscie: 153,           // [przęsła] skąd nadjeżdżają platformy (spod dna kanału)
  dziobSzyny: 157.72,     // [przęsła] tu platforma musi już być na wysokości szyny
  poczekalnia: 155.75,    // [przęsła] przód pierwszej platformy, która jeszcze nie ma miejsca na szynie
  nisko: -650, spod: -3000, wynurzenie: 3000, wspinanie: 3200,     // [m] wysokość dojazdu, start pod dnem i drogi wznoszenia
  vDojazd: 900, vSzyna: 460, a: 240,       // [m/s, m/s²]
  bok: 770, vBok: 170, aBok: 90,           // ustępowanie: platforma schodzi z szyny w bok i czeka obok
  znika: 150000,          // [m] za Bramą statek z kolejki przestaje istnieć
  zasieg: 120000          // [m] dalej od wyrzutni kolejki nie ma
});

/**
 * KTO MA PIERWSZEŃSTWO. `przed` — ilu statkom gracz ustępuje według nastawienia Terra Novy (`resolveStanding`). Okręt wojskowy omija
 * zwykły ruch, ale dopiero od `priorytetOd`: przy słabej reputacji czeka jak wszyscy. Najdłuższe czekanie na wolną drogę: `najdluzej`.
 */
export const PRAWO_PRZEJAZDU = Object.freeze({
  przed: Object.freeze({ unfriendly: 6, neutral: 5, friendly: 2, allied: 1 }),
  priorytetOd: Object.freeze(['friendly', 'allied']),
  najdluzej: 60           // [s]
});

/** → { wolno, przed, priorytet, nastawienie: { id, label } }. `wojskowy` — bool albo 0 / 1, `reputacja` −100…100. */
export function prawoPrzejazdu({ wojskowy = false, reputacja = 0 } = {}) {
  const n = resolveStanding(reputacja), wolno = n.canDock, priorytet = wolno && !!wojskowy && PRAWO_PRZEJAZDU.priorytetOd.includes(n.id);
  return { wolno, priorytet, przed: priorytet ? 0 : PRAWO_PRZEJAZDU.przed[n.id] ?? 0, nastawienie: { id: n.id, label: n.label } };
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
 * platform zwykłych statków [m]. `ziarno` ustala kolejność statków.
 */
export function utworzKolejke(T, { pol = 925, pod = 0, podMala = -199, ziarno = 1 } = {}) {
  const Q = KOLEJKA_TORU, K = T.o.krok, slot = T.sStart, granicaSzyny = T.sA - Q.czolo, sWejscia = Q.wejscie * K, lista = [], w = { z: 0, kat: 0 };
  let nr = ziarno, czas = 0, ostatni = -1e3, dodaj = 0, czynna = false;

  const wpis = (rodzaj, s, v = 0) => ({ nr: nr++, rodzaj, pol: rodzaj ? POL_STATKU[rodzaj] : pol, s, y: 0, v, vy: 0, faza: 'dojazd', ustepuje: 0, gracza: !rodzaj, pusta: false, cel: s });
  const nastepny = () => MIESZANKA[nr % MIESZANKA.length];
  const czeka = (e) => e.faza === 'dojazd';
  const gracza = () => lista.find((e) => e.gracza) ?? null;

  /** Wysokość osi toru pod platformą o połowie długości `p` [m]: szyna, a przed nią dojazd nad dnem kanału. */
  function os(s, p) {
    const koniec = Q.dziobSzyny * K - p - 20;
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

  /** Miejsca od Bramy do tyłu. Statek, który nie zmieści się przed platformą gracza, czeka przed dziobem szyny. */
  function ustawCele() {
    let g = granicaSzyny, p = Q.poczekalnia * K;
    const tyl = slot + pol + Q.luz;
    for (const e of lista) {
      if (!czeka(e) || e.ustepuje) continue;      // kto wraca z boku, ma już swoje miejsce, choć jeszcze się nie rusza
      if (e.gracza && !e.pusta) { if (g < tyl - Q.luz) { e.cel = p - e.pol; e.naSzyne = false; } else { e.cel = Math.min(g - e.pol, slot); e.naSzyne = true; g = e.cel - e.pol - Q.luz; } }
      // pusta platforma gracza zjeżdża z miejsca do przodu, choćby zajęła całą szynę
      else if (e.pusta || g - 2 * e.pol >= tyl - 1) { e.cel = g - e.pol; e.naSzyne = true; g = e.cel - e.pol - Q.luz; }
      else { g = -Infinity; e.cel = p - e.pol; e.naSzyne = false; }
      if (!e.naSzyne) p = e.cel - e.pol - Q.luz;
    }
  }
  /** Czy obok platformy, która wraca z boku na oś, ktoś akurat stoi albo przejeżdża. */
  const zajete = (e) => lista.some((q) => q !== e && Math.abs(q.y) < 400 && Math.abs(q.s - e.s) < q.pol + e.pol + Q.luz);
  const stoi = (e) => Math.abs(e.s - e.cel) < 2 && Math.abs(e.v) < 3 && Math.abs(e.y) < 1;

  function wypelnij() {
    lista.length = 0; ostatni = czas - Q.odstep + 2.5;
    for (let i = 0; i < Q.stale; i++) lista.push(wpis(nastepny(), 0));
    ustawCele();
    for (const e of lista) e.s = e.cel;
  }

  const wroccie = () => { for (const q of lista) q.ustepuje = 0; };
  /** Statki przed platformą gracza (albo wszystkie czekające), bez tych, które ustępują. */
  function przede() { let n = 0; for (const e of lista) { if (e.gracza && !e.pusta) break; if (czeka(e) && !e.ustepuje) n++; } return n; }

  /** Okręt wojskowy, który już wjechał na szynę, nikomu nie ustępuje. */
  const nieUstapi = (e) => STATKI_WOJSKOWE.includes(e.rodzaj) && e.naSzyne && e.s > Q.dziobSzyny * K;
  /** Ustępowanie: przed graczem zostaje `ile` pierwszych, reszta schodzi na bok. */
  function przepusc(ile) {
    let n = 0, strona = 1;
    for (const e of lista) {
      if (e.gracza) break;
      if (!czeka(e) || e.pusta) continue;
      if (n < ile || nieUstapi(e)) { n++; continue; }
      e.ustepuje = strona; strona = -strona;
    }
    dodaj = Math.max(0, ile - n);
  }

  return {
    lista, os, poza, gracza, przede,
    get czynna() { return czynna; },
    /** Platforma gracza ma swoje miejsce na szynie i już na nim stoi. */
    gotowa() { const e = gracza(); return !!e && !e.pusta && !!e.naSzyne && e.cel === slot && stoi(e); },
    /** Platforma gracza dostała wjazd na szynę: przed nią są tylko statki stojące już w wyrzutni. */
    wjezdza() { const e = gracza(); return !!e && !e.pusta && !!e.naSzyne && dodaj === 0; },
    /** Droga przed graczem wolna: nikt nie czeka i ostatni statek minął Bramę. */
    wolna() { return przede() === 0 && dodaj === 0 && czas - ostatni >= Q.rozjazd; },

    /** Zamówienie platformy z prawem przejazdu `P` (`prawoPrzejazdu`). Pusta platforma z odwołanego zamówienia wraca do służby. */
    zamow(P) {
      if (!czynna) { czynna = true; wypelnij(); }
      const stara = lista.find((e) => e.gracza);
      if (stara) { if (czeka(stara)) { stara.pusta = false; return stara; } lista.splice(lista.indexOf(stara), 1); }
      przepusc(P.przed);
      const e = wpis(null, 0); e.czekaNaWjazd = true; e.s = sWejscia; lista.push(e);
      return e;
    },
    /** Rezygnacja: platforma jedzie dalej pusta, a kto ustąpił, wraca na szynę, gdy ona ruszy. */
    zwolnij() { const e = gracza(); dodaj = 0; if (!e || e.czekaNaWjazd) { if (e) lista.splice(lista.indexOf(e), 1); wroccie(); } else e.pusta = true; },
    /** Okręt już stoi na platformie w miejscu startu (start gry, F9): szyna przed nim jest pusta. */
    naMiejscu() { czynna = true; lista.length = 0; dodaj = 0; ostatni = -1e3; const e = wpis(null, slot); e.naSzyne = true; lista.push(e); return e; },
    /** Platforma gracza ruszyła: od teraz prowadzi ją `tor.js`. */
    ruszyla() { const e = gracza(); if (e) lista.splice(lista.indexOf(e), 1); ostatni = czas; wroccie(); },

    /** Krok. `odGracza` — odległość okrętu gracza od wyrzutni [m], `wstrzymaj` — gracz właśnie wyjeżdża, nikt nie rusza za nim. */
    krok(dt, odGracza, wstrzymaj = false) {
      czas += dt;
      const blisko = odGracza < Q.zasieg || !!gracza();
      if (blisko !== czynna) { czynna = blisko; if (blisko) wypelnij(); else { lista.length = 0; dodaj = 0; } }
      if (!czynna) return;
      const zam = gracza();
      if (!zam || zam.pusta) lista.sort((a, b) => b.s - a.s);      // kto czekał z boku, mógł zostać wyprzedzony
      ustawCele();
      let tylPoprzedniego = Infinity, czekaja = 0;
      for (let i = 0; i < lista.length; i++) {
        const e = lista[i];
        if (e.faza === 'jedzie') {
          T.krok(e, dt);
          if (e.s > T.sA + Q.znika) lista.splice(i--, 1);
          continue;
        }
        if (!e.gracza) czekaja++;
        dojedz(e, 'y', 'vy', e.ustepuje ? e.ustepuje * Q.bok : e.y !== 0 && Math.abs(e.y) > 400 && zajete(e) ? e.y : 0, Q.vBok, Q.aBok, dt);
        const wBok = e.ustepuje || Math.abs(e.y) > 1;
        // z boku stoi w miejscu; jadący nie dogania poprzednika
        let cel = wBok ? e.s : e.cel;
        if (!wBok && tylPoprzedniego < Infinity) cel = Math.min(cel, tylPoprzedniego - Q.luz - e.pol);
        if (e.czekaNaWjazd) { if (dodaj > 0 || tylPoprzedniego - Q.luz - e.pol < e.s) continue; e.czekaNaWjazd = false; }
        const vM = e.s < Q.dziobSzyny * K - 3500 ? Q.vDojazd : Q.vSzyna + (Q.vDojazd - Q.vSzyna) * Math.max(0, Math.min(1, (Q.dziobSzyny * K - 1200 - e.s) / 2300));
        dojedz(e, 's', 'v', Math.max(cel, e.s - 40), vM, Q.a, dt);
        if (Math.abs(e.y) < 560) tylPoprzedniego = Math.min(tylPoprzedniego, e.s - e.pol);      // także ten, kto dopiero schodzi na bok
      }
      // start pierwszego
      const p = lista.find((e) => czeka(e) && !e.ustepuje);
      if (p && !wstrzymaj && (!p.gracza || p.pusta) && p.naSzyne && czas - ostatni >= Q.odstep && stoi(p)) { p.faza = 'jedzie'; p.v = 0; ostatni = czas; if (p.pusta) wroccie(); }
      // nowe statki: brakujące przed graczem, poza tym zwykły ruch, gdy gracz niczego nie zamówił
      const g = gracza(), za = lista.reduce((m, e) => (e !== g && czeka(e) && !e.ustepuje ? Math.min(m, e.s - e.pol) : m), Infinity);
      if (za - Q.luz > sWejscia + 640 && (dodaj > 0 || (!g || g.pusta) && !wstrzymaj && czekaja < Q.stale)) {
        const e = wpis(nastepny(), sWejscia, 0), i = g && !g.pusta ? lista.indexOf(g) : lista.length;
        lista.splice(i, 0, e); if (dodaj > 0) dodaj--;
      }
    },

    /** Za ile sekund droga będzie wolna, gdy przed graczem stoi `ile` statków (bez argumentu — z obecnego stanu). */
    czasDoWolnej(ile = przede() + dodaj) {
      let t = ostatni - czas, n = 0;      // chwila poprzedniego startu względem teraz
      const start = (s) => { t = Math.max(t + Q.odstep, granicaSzyny - 300 - s > 2 ? (granicaSzyny - 300 - s) / 640 + 2.5 : 0); n++; };
      for (const e of lista) if (n < ile && czeka(e) && !e.ustepuje && !(e.gracza && !e.pusta)) start(e.s);
      for (let i = 0; n < ile; i++) start(sWejscia - i * 700);
      return Math.max(0, t + Q.rozjazd);
    },
    /** Ilu statkom ustąpi zamawiający z prawem `P`: wojskowe na szynie stoją zawsze. */
    zapowiedz(P) {
      if (!czynna || !P.wolno) return P.przed;
      let n = 0, w0 = 0; for (const e of lista) if (czeka(e) && !e.gracza) { if (n < P.przed) n++; else if (nieUstapi(e)) w0++; }
      return P.przed + w0;
    },
    /** Miejsce gracza: ilu przed nim (z tymi, którzy dopiero nadjadą). */
    miejsce: () => przede() + dodaj
  };
}
