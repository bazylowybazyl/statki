// KASKADY CIENIA SŁOŃCA: harmonogram czterech map głębi wokół miejsca, na które patrzy kamera (moduł czysty). Obraz i odczyt:
// `src/3d/slonce/kaskadySlonca.js`. Bryły stoją, więc mapa zostaje na karcie i liczy się od nowa dopiero, gdy oko odjedzie.
//
//   const K = kaskady();   co klatkę: z = K.krok(oko, przod, odleglosc, L, dt, wolno)
//   z — praca na tę klatkę albo null:  { poziom, okno, faza: 'rysunek', od, ile, pierwszy }  — porcja rzucających od numeru `od`
//                                      { poziom, okno, faza: 'wypiek', pas }                 — część kernela, po ostatniej okno jest gotowe
//   Przy pierwszej porcji wołający wpisuje `z.rysunkow` (ile siatek wchodzi w okno).
//
// OKNO to kwadrat BOK × BOK teksli na płaszczyźnie prostopadłej do Słońca, przyciągnięty do pełnych teksli: te same osie dają tę samą
// kratę, więc przy przesunięciu okna brzegi cieni stoją. Osie poziomu stoją, dopóki Słońce nie obróci się o `OBROT`.
// PROSTOKĄT CZYTANY jest mniejszy o `LUZ` i jedzie za okiem wewnątrz policzonego okna, więc granica poziomów nie skacze przy wymianie,
// a materiał nigdy nie czyta teksela, którego nikt nie policzył.
export const KASKADY = Object.freeze({
  POZIOMY: Object.freeze([2.5, 10, 40, 160]),  // teksel [m]
  BOK: 1536, WARSTW: 5,                         // piąta warstwa na poziom w budowie
  LUZ: 128, BRZEG: 12,                          // [teksele] zapas na jazdę oka i na filtr
  ALFA: 1.2 * Math.PI / 180,                    // promień tarczy Słońca w półcieniu
  PORCJA: 16, PASOW: 4,                         // rysunków i części kernela na klatkę
  GLEBIA: 14000,                                // [m] tyle wzdłuż promienia zajmuje przekrój ringu ponad pochylenie okna
  SKOS: 2.5,                                    // Słońce niżej niż ok. 22°: pochylenie okna ucięte, dalekie bryły leżą na skraju zakresu
  LUZ_GLEBI: 4000,                              // [m] przy tak niskim Słońcu lot wzdłuż promienia wychodzi z zakresu położeń: po tylu metrach nowe okno
  OBROT: 1e-3,                                  // [rad]
  PREDKOSC: Object.freeze([1000, 4200, 17000, Infinity]),   // [m/s] szybciej poziom nie nadąża z odświeżaniem i gaśnie
  SKOK: 25000,                                  // [m] przestawienie okrętu: wszystko liczy się w jednej klatce
  WCZESNIE: .6,                                 // przy takiej części luzu zaczyna się nowe okno
  CZEKA: 8                                      // tyle klatek z rzędu może odmówić `wolno`
});
const K = KASKADY, N = K.BOK, ILE = K.POZIOMY.length, POL = N / 2 - K.LUZ - K.BRZEG;
/** Połowa czytanego prostokąta [teksele]. */
export const POL_CZYTANE = POL;

/** Osie okna dla kierunku ku Słońcu: U, V, L po kolei (prawoskrętne, U poziome). */
export function osieSlonca(L, out = new Float64Array(9)) {
  const l = Math.sqrt(L.x * L.x + L.y * L.y + L.z * L.z), x = L.x / l, y = L.y / l, z = L.z / l, h = Math.sqrt(x * x + y * y);
  const ux = h > 1e-6 ? -y / h : 1, uy = h > 1e-6 ? x / h : 0;
  out[0] = ux; out[1] = uy; out[2] = 0;
  out[3] = -z * uy; out[4] = z * ux; out[5] = x * uy - y * ux;
  out[6] = x; out[7] = y; out[8] = z;
  return out;
}
const rzut = (O, k, x, y, z) => x * O[k] + y * O[k + 1] + z * O[k + 2];

function noweOkno() { return { osie: new Float64Array(9), e: 1, u0: 0, v0: 0, w0: 0, zakres: 1, nisko: false, warstwa: 0, jest: false }; }

export function kaskady(nastawy = {}) {
  const PORCJA = nastawy.PORCJA ?? K.PORCJA;
  const stan = K.POZIOMY.map((e, l) => ({ nr: l, e, okno: Object.assign(noweOkno(), { warstwa: l }), zapas: noweOkno(), moc: 0, niewazne: true, u: 0, v: 0, odjazd: 0 }));
  const oko = { x: 0, y: 0, z: 0, jest: false }, pred = { x: 0, y: 0, z: 0, v: 0 }, kier = { x: 0, y: 0, z: 1 };
  const praca = { poziom: 0, okno: null, faza: 'rysunek', od: 0, ile: 0, pas: 0, pierwszy: false, rysunkow: 0 };
  let wolna = ILE, trwa = false, przerwana = false, czekanie = 0, skok = false;

  /** Środek, za którym jedzie okno poziomu: oko albo miejsce przed nim, najdalej .55 połowy okna. */
  function ognisko(s, przod, odl) {
    const O = s.okno.jest ? s.okno.osie : s.zapas.osie, m = Math.max(0, Math.min(odl, .55 * N / 2 * s.e));
    s.fx = oko.x + przod[0] * m; s.fy = oko.y + przod[1] * m; s.fz = oko.z + przod[2] * m;
    return O;
  }
  /** Miejsce ogniska w oknie poziomu: `odjazd` — ile z luzu zużyło (1 — skraj), w poprzek promienia, a przy niskim Słońcu także wzdłuż niego, `u` i `v` —
   *  środek czytanego prostokąta. AGENT: rachunek w miejscu i wynik do pól, bo ułamki podawane funkcjom i zwracane z nich zostawiały śmieci co klatkę. */
  function miejsce(s) {
    const S = s.okno, O = S.osie, e = s.e, x = s.fx, y = s.fy, z = s.fz;
    const u = (O[0] * x + O[1] * y + O[2] * z - S.u0) / e - N / 2, v = (O[3] * x + O[4] * y + O[5] * z - S.v0) / e - N / 2, au = u < 0 ? -u : u, av = v < 0 ? -v : v;
    let d = (au > av ? au : av) / K.LUZ;
    if (S.nisko) { const w = O[6] * x + O[7] * y - S.w0, g = (w < 0 ? -w : w) / K.LUZ_GLEBI; if (g > d) d = g; }
    s.odjazd = d; s.u = N / 2 + (au <= K.LUZ ? u : u < 0 ? -K.LUZ : K.LUZ); s.v = N / 2 + (av <= K.LUZ ? v : v < 0 ? -K.LUZ : K.LUZ);
  }
  function zaloz(s, L) {
    const o = s.zapas, e = s.e, O = o.osie, S = s.okno;
    const obrot = S.jest ? S.osie[6] * L.x + S.osie[7] * L.y + S.osie[8] * L.z : 0;
    if (S.jest && obrot > Math.cos(K.OBROT)) O.set(S.osie); else osieSlonca(L, O);
    // Okno wyprzedza lot, żeby następne wypadło jak najpóźniej.
    const t = Math.min(.15, .4 * K.LUZ * e / Math.max(1, pred.v)), x = s.fx + pred.x * t, y = s.fy + pred.y * t, z = s.fz + pred.z * t;
    o.e = e; o.warstwa = wolna; o.jest = false;
    o.u0 = Math.round(rzut(O, 0, x, y, z) / e - N / 2) * e; o.v0 = Math.round(rzut(O, 3, x, y, z) / e - N / 2) * e;
    // Zakres położeń wzdłuż promienia: bryły leżą przy płaszczyźnie z = 0, a okno jest do niej pochylone. Oko bywa dziesiątki kilometrów
    // nad nią, więc środkiem jest punkt tej płaszczyzny, w który trafia promień środka okna (przy niskim Słońcu miejsce pod ogniskiem).
    const h = Math.sqrt(O[6] * O[6] + O[7] * O[7]), skos = h / Math.max(1e-3, O[8]), nisko = skos > K.SKOS;
    o.zakres = N / 2 * e * Math.min(K.SKOS, skos) + K.GLEBIA + (nisko ? K.LUZ_GLEBI : 0);
    o.w0 = nisko ? rzut(O, 6, x, y, 0) : -skos * (o.v0 + N / 2 * e); o.nisko = nisko;
  }
  /** Który poziom liczyć: najpierw te bez mapy (od najrzadszego), potem unieważnione i te, z których oko wyjeżdża. */
  function wybierz() {
    let naj = null, waga = 0;
    for (let l = 0; l < ILE; l++) {
      const s = stan[l];
      if (pred.v > K.PREDKOSC[l] && !skok) continue;
      const w = !s.okno.jest ? 10 + l : s.niewazne ? 2 + s.odjazd : s.odjazd >= K.WCZESNIE ? s.odjazd : 0;
      if (w > waga) { waga = w; naj = s; }
    }
    return naj;
  }

  function krok(o, przod, odl, L, dt, wolno = true) {
    if (oko.jest) {
      const dx = o.x - oko.x, dy = o.y - oko.y, dz = o.z - oko.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d > K.SKOK) { skok = true; pred.x = pred.y = pred.z = pred.v = 0; if (trwa) przerwana = true; }
      else if (dt > 0) {
        const a = Math.min(1, dt * 12);
        pred.x += (dx / dt - pred.x) * a; pred.y += (dy / dt - pred.y) * a; pred.z += (dz / dt - pred.z) * a;
        pred.v = Math.sqrt(pred.x * pred.x + pred.y * pred.y + pred.z * pred.z);
      }
    }
    oko.x = o.x; oko.y = o.y; oko.z = o.z; oko.jest = true;
    kier.x = L.x; kier.y = L.y; kier.z = L.z;
    for (let l = 0; l < ILE; l++) {
      const s = stan[l], S = s.okno;
      ognisko(s, przod, odl);
      if (S.jest) {
        const O = S.osie;
        miejsce(s);
        // Poziom w budowie ma już nowe osie w zapasie: znacznik postawiony teraz kazałby liczyć go drugi raz.
        if (!(trwa && praca.poziom === l) && O[6] * L.x + O[7] * L.y + O[8] * L.z < Math.cos(K.OBROT)) s.niewazne = true;
      }
      const cel = S.jest && pred.v <= K.PREDKOSC[l] ? 1 : 0;
      if (s.moc !== cel) s.moc = skok || dt <= 0 ? cel : cel > s.moc ? Math.min(cel, s.moc + dt * 5) : Math.max(cel, s.moc - dt * 5);
    }
    if (przerwana) { trwa = przerwana = false; }
    if (!wolno && !skok && ++czekanie < K.CZEKA) return null;
    czekanie = 0;
    return nastepna();
  }
  /** Następna porcja pracy; pod kurtyną wołana w pętli aż do null. */
  function nastepna() {
    const P = praca;
    if (!trwa) {
      const s = wybierz();
      if (!s) { skok = false; return null; }
      zaloz(s, kier);
      trwa = true; P.poziom = s.nr; P.okno = s.zapas; P.faza = 'rysunek'; P.od = 0; P.ile = PORCJA; P.pas = 0; P.pierwszy = true; P.rysunkow = 0;
      // Zmiana brył w trakcie budowy (`uniewaznij`) ma znowu ustawić ten znacznik.
      s.niewazne = false;
      return P;
    }
    if (P.faza === 'rysunek') {
      P.pierwszy = false; P.od += P.ile;
      if (P.od < P.rysunkow) return P;
      P.faza = 'wypiek'; P.pas = 0;
      return P;
    }
    P.pas++;
    return P.pas < K.PASOW ? P : (gotowe(), nastepna());
  }
  /** Policzone okno wchodzi w miejsce dawnego razem z warstwą tekstury. */
  function gotowe() {
    const s = stan[praca.poziom], S = s.okno;
    s.okno = s.zapas; s.zapas = S; wolna = S.warstwa; s.okno.jest = true; trwa = false;
    miejsce(s);
    if (skok) s.moc = 1;
  }
  return {
    stan, krok, nastepna,
    /** Ostatnia część kernela policzona: wołający może od razu podać okno materiałom. */
    zamknij() { if (trwa && praca.faza === 'wypiek' && praca.pas === K.PASOW - 1) { gotowe(); return true; } return false; },
    /** Bryły się zmieniły: poziomy do `doPoziomu` liczą się od nowa, dawna treść zostaje do wymiany. */
    uniewaznij(doPoziomu = ILE - 1) { for (let l = 0; l <= doPoziomu; l++) stan[l].niewazne = true; if (trwa && praca.poziom <= doPoziomu) przerwana = true; },
    /** Zmieniły się bufory, z których idzie rysunek w toku (nowy układ przęseł): poziom zaczyna się od nowa, gotowe mapy zostają. */
    przerwijRysunek() { if (trwa && praca.faza === 'rysunek') { stan[praca.poziom].niewazne = true; przerwana = true; } },
    reset() { for (const s of stan) { s.okno.jest = false; s.moc = 0; s.niewazne = true; } trwa = przerwana = false; oko.jest = false; pred.x = pred.y = pred.z = pred.v = 0; },
    /** Wszystkie poziomy naraz: pod kurtyną i po przestawieniu okrętu. */
    odNowa() { skok = true; },
    get wSkoku() { return skok; }, get trwa() { return trwa; }, get predkosc() { return pred.v; },
    get gotowe() { return stan.every((s) => s.okno.jest); }
  };
}

/** Tyle Słońca dochodzi średnio do zwykłego przęsła zwróconego ku Słońcu (promienie po trójkątach: .57 przy 49°, .38 przy 30°). */
export const sredniaWidocznosc = (sinusElewacji) => Math.max(.08, Math.min(.8, .757 * sinusElewacji));
