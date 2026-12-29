// City builder — PRZYWILEJE PATRYCJUSZY I DROGIE SĄSIEDZTWO (zatwierdzony opis grup: szlachta „chce przywilejów” i „zajmie najlepszą
// ziemię”). Słabość miasta dworskiego widać też w spokojnych czasach. Czysty JS, bez three, DOM i Math.random.
//
//  - ŻĄDANIE co kilka miesięcy, gdy patrycjuszy jest dość dużo: na zmianę bal (miasto płaci od osoby) i ulga (połowa ich podatku przez trzy
//    miesiące), a w mieście z dużym stadionem także gala. Gracz zgadza się albo odmawia; brak odpowiedzi to odmowa. Nastrój po decyzji mija;
//  - CZYNSZE: im bliżej rezydencji, tym drożej zwykłym sąsiadom (punkty domu). Drogie miasto odstrasza też zwykłych osadników.

const z = Object.freeze;
export const PRZYWILEJE = z({
  /** Od ilu patrycjuszy żądają, co ile [s] i ile [s] czekają na odpowiedź. */
  odIlu: 20, co: 480, czeka: 90,
  /** Koszt balu [kr od osoby], długość ulgi [s] i część podatku, która zostaje, czas na galę [s]: gala zaczyna się tylko o 21:00, więc półtorej doby. */
  bal: 45, ulga: z({ s: 360, zostaje: 0.5 }), gala: 2700,
  /** Punkty zadowolenia rezydencji po odmowie i po zgodzie, zanik [s]. */
  odmowa: -22, zgoda: 6, tau: 260
});
/**
 * Czynsz: zasięg od rezydencji [m], patrycjuszy na pełny, punkty domu; `osadnicy` — tylu zwykłych chętnych mniej, gdy patrycjusze są
 * `udzial` częścią miasta. `dwor` — co miasto płaci za ich dzielnicę: straż honorowa, ogrody, oprawa [kr od osoby na miesiąc].
 */
export const CZYNSZE = z({ m: 260, naOsob: 20, pkt: -9, udzial: 0.02, osadnicy: 0.62, dwor: 90 });
const OPISY = z({
  bal: (n) => `Patrycjusze żądają balu dla ${n} osób na koszt miasta.`,
  ulga: () => 'Patrycjusze żądają połowy podatku przez trzy miesiące.',
  gala: () => 'Patrycjusze żądają wielkiej gali na stadionie.'
});

/** Stan w zapisie (część `G.grupy`). */
export const utworzPrzywileje = () => ({ zadanie: null, nastepne: PRZYWILEJE.co / 2, nr: 0, nastroj: 0, ulgaDo: -1, kasa: 0 });
export function wczytajPrzywileje(d) {
  const p = utworzPrzywileje();
  if (!d || typeof d !== 'object') return p;
  for (const k of ['nastepne', 'nr', 'nastroj', 'ulgaDo', 'kasa']) if (Number.isFinite(d[k])) p[k] = d[k];
  if (d.zadanie && OPISY[d.zadanie.rodzaj] && Number.isFinite(d.zadanie.do)) p.zadanie = { ...d.zadanie };
  return p;
}

const naj = (p, pkt) => { p.nastroj = pkt < 0 ? Math.min(p.nastroj, 0) + pkt : Math.max(p.nastroj, 0) + pkt; p.nastroj = Math.max(-40, Math.min(10, p.nastroj)); };
/** Krok żądań o `dt` s. Zdarzenia: { typ: 'zadanie', rodzaj, stan: 'nowe' | 'spelnione' | 'odmowa' }. */
export function krokPrzywilejow(G, dt, zd = []) {
  const p = G.grupy.przywileje, P = PRZYWILEJE, n = G.sumy.patrycjusze;
  p.nastroj = Math.abs(p.nastroj) < 0.05 ? 0 : p.nastroj * Math.exp(-dt / P.tau);
  const Z = p.zadanie;
  if (n < P.odIlu) { p.zadanie = null; p.nastepne = Math.max(p.nastepne, G.czas + P.co / 4); return; }
  if (Z) {
    if (Z.rodzaj === 'gala' && G.rozrywka.wspomnienia.some((w) => w.klucz === 'gala' && w.czas > Z.od && w.moc > 0)) { p.zadanie = null; naj(p, P.zgoda); zd.push({ typ: 'zadanie', rodzaj: Z.rodzaj, stan: 'spelnione' }); }
    else if (G.czas >= Z.do) { p.zadanie = null; naj(p, P.odmowa); zd.push({ typ: 'zadanie', rodzaj: Z.rodzaj, stan: 'odmowa' }); }
    return;
  }
  if (G.czas < p.nastepne) return;
  const mozliwe = ['bal', 'ulga'];
  if (G.rozrywka.wg?.stadiony?.some((m) => m.dziala && m.d.klasa >= 2)) mozliwe.push('gala');
  const rodzaj = mozliwe[p.nr++ % mozliwe.length];
  p.zadanie = { rodzaj, od: G.czas, do: G.czas + (rodzaj === 'gala' ? P.gala : P.czeka), kr: rodzaj === 'bal' ? Math.round((n * P.bal) / 100) * 100 : 0, osob: n };
  p.nastepne = G.czas + P.co;
  zd.push({ typ: 'zadanie', rodzaj, stan: 'nowe' });
}
/**
 * Odpowiedź gracza. Zgoda na bal dopisuje koszt do `kasa` (odbiera go budżet), zgoda na ulgę ustawia `ulgaDo`. Galę spełnia sama impreza.
 * Zwraca false, gdy nie ma na co odpowiadać.
 */
export function odpowiedzPrzywilej(G, tak) {
  const p = G.grupy.przywileje, Z = p.zadanie;
  if (!Z || (tak && Z.rodzaj === 'gala')) return false;
  p.zadanie = null;
  if (!tak) { naj(p, PRZYWILEJE.odmowa); return true; }
  if (Z.rodzaj === 'bal') p.kasa -= Z.kr; else p.ulgaDo = G.czas + PRZYWILEJE.ulga.s;
  naj(p, PRZYWILEJE.zgoda);
  return true;
}
/** Żądanie dla panelu: { rodzaj, opis, kr, za [s do końca] } albo null. */
export function zadanieTeraz(G) {
  const Z = G.grupy.przywileje.zadanie;
  return Z ? { rodzaj: Z.rodzaj, opis: OPISY[Z.rodzaj](Z.osob), kr: Z.kr, za: Math.max(0, Math.round(Z.do - G.czas)) } : null;
}
/** Kredyty za bale czekające na budżet (ujemne); zeruje licznik — jak `odbierzKase` rozrywki. */
export function odbierzKaseGrup(G) { const p = G.grupy.przywileje, v = Math.round(p.kasa); p.kasa -= v; return v; }
/** Część podatku, którą patrycjusze płacą teraz (0…1). */
export const czescPodatkuPatrycjuszy = (G) => (G.czas < G.grupy.przywileje.ulgaDo ? PRZYWILEJE.ulga.zostaje : 1);

/** Czynsz domu z rezydencji w pobliżu 0…1: dolicza rezydencję `o` odległą o `d` m od ściany. */
export const czynszOd = (o, d) => (d >= CZYNSZE.m ? 0 : ((1 - Math.max(0, d) / CZYNSZE.m) * o.m) / CZYNSZE.naOsob);
/** Utrzymanie dworu [kr na miesiąc] — wiersz kosztów budżetu. */
export const kosztDworu = (G) => Math.round(G.sumy.patrycjusze * CZYNSZE.dwor);
/** Mnożnik zwykłych chętnych na statek: miasto bogaczy jest drogie. */
export const mnoznikCzynszu = (G) => 1 - CZYNSZE.osadnicy * Math.min(1, G.sumy.ludnosc > 0 ? G.sumy.patrycjusze / G.sumy.ludnosc / CZYNSZE.udzial : 0);
