// KOLEJKA NA LEWYM POKŁADZIE (moduł czysty rdzenia): stacja PORT i odcinki M1…M5. Te same pytania co kolejka przy Bramie (`kolejkaToru.js`), więc `tor.js`
// i `dokowanieToru.js` nie wiedzą, z którą rozmawiają. Umowa: docs/nowa-gra/KONTRAKT-lewa-strona-i-kolej.md, punkty 7 i 8.
//
// DWIE SZYNY. Statki wyjeżdżają windą na dalszej (bok 4700), jadą do jej czoła, stoją jeden za drugim i co 8 s jeden zjeżdża własnym zjazdem do wrót na z = −3600.
// Platforma gracza wyjeżdża najbliższą windą na szynie wsiadania (bok 2900) i podjeżdża pod okręt. Nikt nikomu nie zajeżdża drogi, ani na pokładzie, ani w tunelu.
// Kolejność to tylko prawo przejazdu: gracz rusza 5 s po ostatnim statku, który ma przed sobą. Reszta przepuszcza go najwyżej `przepuszcza` sekund, potem ruch idzie dalej swoją szyną.
//
// Położenia `s` są w drodze stacji (numer odcinka × 1e8 + metry na ringu), tak jak w całym rdzeniu. Krok nie tworzy obiektów: wpisy krążą w puli.
import { POKLAD_LEWY, PROFILE_ZJAZDU, lagodnie, zZjazdu } from '../../game/ringStocznia/lewa21.js';
import { POL_STATKU, PRAWO_PRZEJAZDU } from './kolejkaToru.js';

const MIESZANKA = Object.freeze(['liniowiec', 'jacht', 'kurier', 'jacht', 'niszczyciel', 'kurier', 'liniowiec', 'jacht', 'fregata', 'kurier', 'jacht', 'liniowiec', 'kurier']);
export const KOLEJKA_POKLADU = Object.freeze({
  odstep: 8, rozjazd: 5,              // [s] między startami statków; tyle po ostatnim droga gracza jest wolna
  przepuszcza: 20,                    // [s] tyle statki czekają, aż gracz ruszy, gdy ma już wolną drogę
  luz: 60,                            // [m] między platformami
  klapa: 1.2, pomost: 5.5, glebia: 1100, zamyka: 3,      // winda gracza: klapy [s], jazda pomostu [s] z tylu metrów w dole, chwila po odjeździe platformy, zanim winda się zamknie
  winda2: 4.6,                        // [s] winda statków: jeden wyjeżdża, gdy poprzedni zwolni pomost, więc nadążają za odstępem startów
  v: 1100, a: 160,                    // [m/s, m/s²] statki na pokładzie
  vPlatformy: 3000, aPlatformy: 700,  // pusta platforma gracza
  vZjazdu: 2200, aZjazdu: 400, wrota: -3590,             // zjazd statków; niżej są już za wrotami
  rozstep: 5500,                      // [m] na długim odcinku dalsze statki jadą już w drodze do czoła, najbliższy tyle za stojącymi
  zasieg: 30000,                      // [m] dalej od odcinka kolejki nie ma: naraz widać najwyżej trzy odcinki
  zaGraczem: 3000                     // [m] za czołem kolejki: gdy tył platformy gracza to minie, statki ruszają dalej
});
const Q = KOLEJKA_POKLADU, PR = PROFILE_ZJAZDU.kolejki, WINDA = Q.klapa + Q.pomost;

/** Klapy i pomost windy gracza z jej stanu `w` 0…1 (migawka `kolejka.winda`): najpierw rozsuwają się klapy, potem jedzie pomost. Obie wartości 0…1 (1 — otwarte, na górze). */
export const klapyWindy = (w) => Math.min(1, Math.max(0, w * WINDA / Q.klapa));
export const pomostWindy = (w) => lagodnie((w * WINDA - Q.klapa) / Q.pomost);

/** Ruch wpisu do `e.dokad`: rusza i hamuje z przyspieszeniem `a`, a ostatnie metry siada miękko. Cel jest polem, a nie argumentem, żeby silnik nie pakował liczby przy każdym wywołaniu. */
function jedz(e, vM, a, dt) {
  const cel = e.dokad, d = cel - e.s, m = Math.abs(d), chce = Math.sign(d) * Math.min(vM, Math.sqrt(1.7 * a * m), 3 * m);
  e.v += Math.max(-a * dt, Math.min(a * dt, chce - e.v)); e.s += e.v * dt;
  if (Math.abs(cel - e.s) < .05 && Math.abs(e.v) < 1) { e.s = cel; e.v = 0; }
}
/** Ile sekund zajmuje `jedz` na drodze `m` od prędkości `v` w stronę celu, aż zostanie `blisko` metrów: rozpęd, jazda, hamowanie i miękki koniec. */
export function czasJazdy(m, v, vM, a, blisko = 2) {
  if (m < blisko) return 0;
  const p2 = Math.min(vM * vM, (m + v * v / (2 * a)) / (1 / (2 * a) + 1 / (1.7 * a))), p = Math.sqrt(p2), reszta = m - (p2 - v * v) / (2 * a) - p2 / (1.7 * a);
  const m0 = 1.7 * a / 9, ile = Math.min(1, m / m0);      // bliżej niż m0 prędkość maleje razem z odległością, więc koniec trwa dłużej niż samo hamowanie
  return Math.max(0, p - v) / a + p / (.85 * a) + Math.max(0, reszta) / p + Math.max(0, Math.log(m0 * ile / blisko) / 3 - .667 * Math.sqrt(ile));
}

/**
 * Kolejka odcinka `q` (wiersz `utworzLewa21(o).odcinki`). `s0` — początek numeracji drogi stacji, `pol` — połowa platformy gracza, `pod` — jej wysokość względem osi szyny [m],
 * `ziarno` ustala kolejność statków. Wpis: { nr, rodzaj (null — platforma gracza), pol, s, y, v, tw (czas windy), faza: 'winda' | 'dojazd' | 'jedzie' | 'zjezdza', gracza, pusta, cel }.
 */
export function utworzKolejkePokladu(q, { s0 = 0, pol = 925, pod = 0, ziarno = 1 } = {}) {
  const front = s0 + q.front, winda2 = s0 + q.winda2, stale = q.stale, lista = [], pula = [];
  const wpis = () => ({ nr: 0, rodzaj: null, pol: 0, s: 0, y: 0, v: 0, vy: 0, tw: 0, faza: 'winda', gracza: false, pusta: false, cel: 0, dokad: 0 });
  const plat = wpis(), winda = { s: s0 + q.windy[0], y: POKLAD_LEWY.szyna, tw: 0, w: 0 };
  let nr = ziarno, czynna = false, jest = false, slot = s0 + q.slot0;
  /** Zegar kolejki, ostatni start statku i chwila, od której droga jest wolna albo stoi pusta winda [s]. Pola, a nie zmienne: liczbę w zmiennej domknięcia silnik pakuje przy każdym zapisie. */
  const Z = { czas: .5, ostatni: -999.5, odKiedy: .5 };
  /** Ilu jeszcze rusza przed graczem (bez zamówienia każdy), czy ma już wolną drogę i od kiedy; czy jego platforma właśnie odjeżdża. */
  let przed = Infinity, droga = false, odjezdza = false;

  function nowy(rodzaj, s, faza) {
    const e = pula.pop() ?? wpis();
    e.nr = nr++; e.rodzaj = rodzaj; e.pol = POL_STATKU[rodzaj]; e.s = e.cel = s; e.y = POKLAD_LEWY.kolejka; e.v = 0; e.tw = faza === 'winda' ? 0 : Q.winda2; e.faza = faza; e.gracza = e.pusta = false;
    lista.push(e); return e;
  }
  const nastepny = () => MIESZANKA[nr % MIESZANKA.length];
  /** Kolejka bez dziury po wpisie `i`: kolejność zostaje, bo mówi, kto stoi przed kim. */
  function usun(i) { pula.push(lista[i]); for (let j = i + 1; j < lista.length; j++) lista[j - 1] = lista[j]; lista.length--; }
  const oproznij = () => { while (lista.length) usun(lista.length - 1); };
  function czekajacych() { let n = 0; for (let i = 0; i < lista.length; i++) if (lista[i].faza !== 'jedzie') n++; return n; }

  /** Statki od razu na miejscach, a na długim odcinku dalsze już w drodze do czoła. */
  function wypelnij() {
    oproznij(); Z.ostatni = Z.czas - Q.odstep + 2.5; let p = front;
    for (let i = 0; i < stale; i++) {
      if (i < 5) { const e = nowy(nastepny(), 0, 'dojazd'); e.s = e.cel = p - e.pol; p = e.s - e.pol - Q.luz; }
      else { const e = nowy(nastepny(), 0, 'dojazd'), a = p - Q.rozstep; e.v = Q.v; e.s = a - (i - 5) * (a - winda2) / (stale - 5); e.cel = p; }
    }
  }

  // ── Zapowiedź ──
  /** Za ile sekund statek dojedzie do czoła, gdy nikt mu nie przeszkadza. */
  const dojedzie = (e) => (e.faza === 'winda' ? Q.winda2 - e.tw : 0) + czasJazdy(front - e.pol - e.s, e.v, Q.v, Q.a);
  /**
   * Za ile sekund droga gracza będzie wolna, gdy najpierw ma ruszyć `n` statków: każdy rusza `odstep` po poprzednim, ale nie wcześniej, niż dojedzie do czoła. Liczą się też te,
   * które dopiero nadjeżdżają, i te, których jeszcze nie ma na pokładzie.
   */
  function czasDo(n) {
    let t = Z.ostatni - Z.czas, k = 0, pierwszy = 0;
    for (let i = 0; i < lista.length && k < n; i++) { const e = lista[i]; if (e.faza === 'jedzie') continue; t = Math.max(t + Q.odstep, dojedzie(e)); if (!k++) pierwszy = t; }
    for (let i = 0; k < n; i++, k++) t = Math.max(t + Q.odstep, (lista.length ? pierwszy + 4 : 0) + i * 8 + Q.winda2 + czasJazdy(front - winda2 - 200, 0, Q.v, Q.a));
    return Math.max(0, t + Q.rozjazd);
  }
  /** Ilu statkom gracz ustępuje: tylu, ilu mówi reputacja, ale tylu, żeby nie czekał dłużej niż minutę. */
  function ileUstapi(P) { let n = P.przed; while (n > 0 && czasDo(n) > PRAWO_PRZEJAZDU.najdluzej - 3) n--; return n; }

  const K = {
    lista, winda, rodzaj: 'poklad',
    get czynna() { return czynna; }, get slot() { return slot; },
    /** Platforma zamówiona przez gracza albo null; po rezygnacji wraca do windy jako `pusta`. */
    gracza: () => (jest && plat.gracza ? plat : null), pustaPlatforma: () => (jest && plat.pusta ? plat : null),
    przede: () => (droga ? 0 : przed === Infinity ? czekajacych() : przed), miejsce: () => K.przede(),
    gotowa: () => jest && plat.gracza && plat.faza === 'dojazd' && plat.s === slot,
    /** Stacja prowadzi okręt od razu: jego droga nad miejsce i winda trwają podobnie długo. */
    wjezdza: () => jest && plat.gracza,
    wolna: () => czynna && droga,

    /** Poza platformy wpisu: wy.z — wysokość jej początku w świecie, wy.kat — cięciwa pod nią. */
    poza(e, wy) {
      if (e === plat) { wy.z = (pomostWindy(e.faza === 'dojazd' ? 1 : winda.w) - 1) * Q.glebia + pod; wy.kat = 0; return wy; }
      const x = e.s - front, p = e.pol; wy.z = (lagodnie(e.tw / Q.winda2) - 1) * Q.glebia + zZjazdu(PR, x); wy.kat = x + p <= 0 ? 0 : Math.atan((zZjazdu(PR, x + p) - zZjazdu(PR, x - p)) / (2 * p));
      return wy;
    },

    /** Zamówienie platformy na miejsce `gdzie` z prawem przejazdu `P`. Platforma, która po rezygnacji wraca do windy, jedzie z powrotem do gracza. */
    zamow(P, gdzie = slot) {
      if (!czynna) { czynna = true; wypelnij(); }
      slot = gdzie; droga = odjezdza = false; przed = ileUstapi(P); Z.odKiedy = Z.czas;
      if (!jest) {
        let naj = 0; for (let i = 1; i < q.windy.length; i++) if (Math.abs(s0 + q.windy[i] - slot) < Math.abs(s0 + q.windy[naj] - slot)) naj = i;
        if (winda.tw > 0 && winda.s !== s0 + q.windy[naj]) winda.tw = 0;      // poprzednia winda zamyka się poza kadrem: jedna jest w ruchu naraz
        winda.s = s0 + q.windy[naj]; plat.nr = nr++; plat.pol = pol; plat.s = winda.s; plat.y = POKLAD_LEWY.szyna; plat.v = 0; plat.faza = 'winda'; jest = true;
      } else if (plat.faza === 'zjezdza') plat.faza = 'winda';
      plat.gracza = true; plat.pusta = false; plat.cel = slot; return plat;
    },
    /** Rezygnacja: platforma wraca do swojej windy i zjeżdża, statki ruszają dalej. */
    zwolnij() { przed = Infinity; droga = false; if (jest && plat.gracza) { plat.gracza = false; plat.pusta = true; plat.cel = winda.s; if (plat.faza === 'winda') plat.faza = 'zjezdza'; } },
    /** Okręt już stoi na platformie w miejscu `gdzie`: narzędzia i start gry na pokładzie. */
    naMiejscu(gdzie = slot) { K.zamow({ przed: 0 }, gdzie); winda.tw = WINDA; winda.w = 1; plat.faza = 'dojazd'; plat.s = plat.cel = slot; plat.v = 0; droga = true; return plat; },
    /** Platforma gracza ruszyła: od teraz prowadzi ją `tor.js`. */
    ruszyla() { jest = plat.gracza = plat.pusta = false; przed = 0; droga = false; odjezdza = true; Z.odKiedy = Z.czas; },

    /**
     * Krok. `odGracza` — odległość okrętu gracza od odcinka [m], `tylGracza` — tył jego jadącej platformy [m drogi stacji], Infinity, gdy go tu nie ma. `zajety` — kolejki ma nie być.
     * `wSkrajni` — okręt gracza wisi nad szyną kolejki: statki na pokładzie hamują i czekają, aż odleci.
     */
    krok(dt, odGracza, tylGracza = Infinity, zajety = false, wSkrajni = false) {
      Z.czas += dt;
      const blisko = !zajety && (odGracza < Q.zasieg || jest && plat.gracza);
      if (blisko !== czynna) { czynna = blisko; if (blisko) wypelnij(); else { oproznij(); jest = false; przed = Infinity; droga = odjezdza = false; winda.tw = winda.w = 0; } }
      if (!czynna) return;
      if (odjezdza && (tylGracza === Infinity || tylGracza > front + Q.zaGraczem)) { odjezdza = false; przed = Infinity; }

      // winda i platforma gracza
      if (jest && plat.faza === 'winda') { winda.tw = Math.min(WINDA, winda.tw + dt); if (winda.tw >= WINDA) plat.faza = 'dojazd'; }
      else if (jest && plat.faza === 'zjezdza') { winda.tw -= dt; if (winda.tw <= 0) { winda.tw = 0; jest = plat.pusta = false; } }
      else if (jest) { plat.dokad = plat.cel; jedz(plat, Q.vPlatformy, Q.aPlatformy, dt); if (plat.pusta && plat.s === plat.cel) plat.faza = 'zjezdza'; }
      else if (winda.tw > 0 && Z.czas - Z.odKiedy > Q.zamyka) winda.tw = Math.max(0, winda.tw - dt);
      winda.w = winda.tw / WINDA;

      // statki: od czoła do tyłu, każdy najwyżej do platformy przed nim
      let miejsce = +front, przod = Infinity, ogon = Infinity;      // „+”: liczba z domknięcia jest dla silnika dowolną wartością, a z niej cała pętla liczyłaby w pudełkach
      for (let i = 0; i < lista.length; i++) {
        const e = lista[i];
        if (e.faza === 'jedzie') {
          const v = Math.min(Q.vZjazdu, e.v + Q.aZjazdu * dt), x = e.s - front, h = (zZjazdu(PR, x + 5) - zZjazdu(PR, x - 5)) / 10;
          e.s += (e.v + v) / 2 * dt / Math.sqrt(1 + h * h); e.v = v; przod = e.s - e.pol - Q.luz;
          if (zZjazdu(PR, e.s - front) < Q.wrota) usun(i--);
          continue;
        }
        e.cel = miejsce - e.pol; miejsce = e.cel - e.pol - Q.luz;
        if (e.faza === 'winda') { e.tw = Math.min(Q.winda2, e.tw + dt); if (e.tw >= Q.winda2) e.faza = 'dojazd'; }
        else { e.dokad = Math.max(e.s, Math.min(e.cel, przod - e.pol, wSkrajni ? e.s + e.v * e.v / (2.6 * Q.a) : Infinity)); jedz(e, Q.v, Q.a, dt); }
        przod = ogon = e.s - e.pol - Q.luz;
      }

      // wolna droga gracza i start pierwszego statku
      if (przed === 0 && !odjezdza && !droga && Z.czas - Z.ostatni >= Q.rozjazd) { droga = true; Z.odKiedy = Z.czas; }
      let f = 0; while (f < lista.length && lista[f].faza === 'jedzie') f++;
      const e = f < lista.length ? lista[f] : null, rusza = przed > 0 || droga && Z.czas - Z.odKiedy > Q.przepuszcza;
      if (e && rusza && !wSkrajni && !odjezdza && e.faza === 'dojazd' && Math.abs(e.s - e.cel) < 2 && Math.abs(e.v) < 8 && Z.czas - Z.ostatni >= Q.odstep) { e.faza = 'jedzie'; e.v = Math.max(0, e.v); Z.ostatni = Z.czas; if (przed > 0 && przed !== Infinity) przed--; }
      // następny statek wyjeżdża, gdy winda jest pusta
      if (czekajacych() < stale) { const p = POL_STATKU[nastepny()]; if (winda2 + p <= ogon) nowy(nastepny(), winda2, 'winda'); }
    },

    czasDoWolnej: (n = K.przede()) => (droga ? 0 : czasDo(n)), zapowiedz: (P) => (P.wolno ? ileUstapi(P) : P.przed),
    /** Za ile sekund platforma stanie na miejscu `gdzie`: zamówiona — z tego, co jeszcze ma przed sobą, a przed zamówieniem — od najbliższej windy. */
    czasPlatformy(gdzie = slot) {
      if (jest && plat.gracza) return (plat.faza === 'winda' ? WINDA - winda.tw : 0) + czasJazdy(Math.abs(slot - plat.s), Math.max(0, plat.v * Math.sign(slot - plat.s)), Q.vPlatformy, Q.aPlatformy, .05);
      let d = Infinity; for (let i = 0; i < q.windy.length; i++) d = Math.min(d, Math.abs(s0 + q.windy[i] - gdzie));
      return WINDA + czasJazdy(d, 0, Q.vPlatformy, Q.aPlatformy, .05);
    }
  };
  return K;
}
