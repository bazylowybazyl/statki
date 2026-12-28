// City builder — DOBA NA NIEBIE: z godziny zegara miasta (0–24) robi kierunek i barwę światła, noc i zapalanie lamp.
// Czysty moduł (bez three, bez strony). Zegar prowadzi `zegarMiasta.js`, tu jest tylko niebo.
//
// SŁOŃCE idzie po prawdziwym kole: stała prędkość wokół osi pochylonej do horyzontu. Długość dnia, świtu i zmierzchu wynika
// z pochylenia tego koła, nie z tabeli jasności. Koło przechodzi przez Słońce lądowania o `GODZINA_STARTU`, więc wejście do
// miasta nie przestawia światła.
//
// KSIĘŻYC. Planeta zna jedno światło, a dwa naraz nie dałyby się przełączyć bez skoku. Księżyc to odbicie Słońca spod horyzontu:
// ten sam azymut, wysokość z odwróconym znakiem. Światło dotyka horyzontu, zmienia barwę i wraca w górę z tego samego miejsca,
// a azymut przez całą dobę idzie w jedną stronę.

/** Początki pór [godzina zegara]. Doba to 1800 s przy 1×: świt 2,5 min, dzień 16,25, zmierzch 3,75, noc 7,5. */
export const PORY = Object.freeze({ swit: 5, dzien: 7, zmierzch: 20, noc: 23 });
/** Wschód i zachód Słońca [godzina]. */
export const HORYZONT = Object.freeze({ wschod: 6, zachod: 21.5 });
/** Tor Słońca: wysokość bieguna koła nad horyzontem i obrót całego toru wokół pionu [stopnie]. */
const TOR = { biegun: 45.6, obrot: -22.15 };
/** O tej godzinie Słońce stoi tam, gdzie w scenie lądowania (`SLONCE_LADOWISKA`). Tak zaczyna nowe miasto. */
export const GODZINA_STARTU = 17.7;
export const TRYBY_NIEBA = Object.freeze(['doba', 'dzien', 'noc']);
/** Godzina, na której stoi niebo zatrzymane przez gracza. */
export const GODZINA_TRYBU = Object.freeze({ dzien: GODZINA_STARTU, noc: 0.8 });

const DEG = Math.PI / 180, DOBA = 24;
/** Światło przy horyzoncie nie schodzi niżej [sinus kąta]. */
const NAJNIZEJ = 0.012;
/** O tyle szybciej niż Słońce schodzi, księżyc się wznosi: w środku nocy stoi tak wysoko jak Słońce po południu. */
const KSIEZYC_WYZEJ = 1.7;

const plynnie = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const godzinaDoby = h => ((h % DOBA) + DOBA) % DOBA;
/** Najkrótsza droga po tarczy od `a` do `b` [h], −12…12. */
export const roznicaGodzin = (a, b) => godzinaDoby(b - a + DOBA / 2) - DOBA / 2;

export function poraGodziny(h) {
  const g = godzinaDoby(h);
  return g < PORY.swit || g >= PORY.noc ? 'noc' : g < PORY.dzien ? 'swit' : g < PORY.zmierzch ? 'dzien' : 'zmierzch';
}

const poludnie = (HORYZONT.wschod + HORYZONT.zachod) / 2, polDnia = (HORYZONT.zachod - HORYZONT.wschod) / 2 * 360 / DOBA * DEG;
const sb = Math.sin(TOR.biegun * DEG), cb = Math.cos(TOR.biegun * DEG);
// Odległość koła od równika nieba, przy której Słońce jest nad horyzontem dokładnie od wschodu do zachodu.
const odchyl = Math.atan(-Math.cos(polDnia) * cb / sb), so = Math.sin(odchyl), co = Math.cos(odchyl);
const sr = Math.sin(TOR.obrot * DEG), cr = Math.cos(TOR.obrot * DEG);

/** Prawdziwy kierunek DO Słońca w osiach miasta (x wschód, y północ, z góra), także spod horyzontu. */
export function kierunekSlonca(h, out = [0, 0, 0]) {
  const a = (h - poludnie) * 360 / DOBA * DEG, x = -co * Math.sin(a), y = cb * so - sb * co * Math.cos(a);
  out[0] = x * cr - y * sr; out[1] = x * sr + y * cr; out[2] = sb * so + cb * co * Math.cos(a);
  return out;
}

/**
 * Niebo o godzinie `h`: { slonce: prawdziwy kierunek do Słońca, swiatlo: kierunek światła (Słońce albo księżyc), wysoko 0…1:
 * siła światła kierunkowego i cienia, ksiezyc 0…1: ile światła jest już księżycowe, cieplo 0…1: barwa niskiego Słońca (pod barwą księżyca),
 * tarcza 0…1: widoczność tarczy (Słońce chowa się za horyzont, księżyc wyłania się wyżej i później, więc nic nie zawraca),
 * zmrok 0…1: ile światła nieba już ubyło, niskie 0…1: jak mocno trzymać w ryzach poświatę niskiego Słońca,
 * lampy 0…1: poświata ulic, okna 0…1: jaka część okien i latarń już się świeci }.
 */
export function nieboMiasta(h, out = { slonce: [0, 0, 0], swiatlo: [0, 0, 0] }) {
  const [x, y, z] = kierunekSlonca(h, out.slonce), g = z < 0 ? -z * KSIEZYC_WYZEJ : z;
  const w = Math.sqrt(g * g + NAJNIZEJ * NAJNIZEJ), r = Math.sqrt(Math.max(0, 1 - w * w) / (x * x + y * y));
  out.swiatlo[0] = x * r; out.swiatlo[1] = y * r; out.swiatlo[2] = w;
  out.wysoko = plynnie(NAJNIZEJ, 0.2, w);
  out.ksiezyc = plynnie(0.035, -0.06, z);
  out.cieplo = plynnie(0.34, 0.04, z);
  out.tarcza = z > 0 ? plynnie(-0.012, 0.012, z) : Math.max(plynnie(-0.012, 0.012, z), plynnie(-0.06, -0.11, z));
  out.zmrok = plynnie(0.3, -0.05, z);
  out.niskie = plynnie(0.58, 0.25, z);
  out.lampy = plynnie(0.13, -0.05, z);
  out.okna = plynnie(0.17, -0.12, z);
  return out;
}

/**
 * Godzina na niebie. W trybie „doba” to godzina zegara, w „dzien” i „noc” stoi. Zmiana trybu i skok zegara (wczytany zapis)
 * nie przełączają obrazu: niebo przewija się krótszą drogą w kilka sekund.
 */
export class NieboMiasta {
  constructor(godzina = GODZINA_STARTU) { this.tryb = 'doba'; this.godzina = godzinaDoby(godzina); this.cel = this.godzina; this.zapas = 0; this.t = 1; this.czas = 1; }
  ustaw(tryb) {
    if (!TRYBY_NIEBA.includes(tryb)) throw Error(`Nieznany tryb nieba: ${tryb}`);
    this.tryb = tryb;
    return tryb;
  }
  /** Następny tryb przycisku. */
  dalej() { return this.ustaw(TRYBY_NIEBA[(TRYBY_NIEBA.indexOf(this.tryb) + 1) % TRYBY_NIEBA.length]); }
  get przewija() { return this.t < 1; }
  /** `zegar` — godzina miasta, `dt` — czas ściany [s]. Zwraca godzinę na niebie. */
  krok(zegar, dt) {
    const cel = godzinaDoby(this.tryb === 'doba' ? zegar : GODZINA_TRYBU[this.tryb]);
    // Zegar w klatce rusza się o ułamek minuty. Większa różnica to skok i dostaje przewijanie.
    if (Math.abs(roznicaGodzin(this.cel, cel)) > 0.25) {
      this.zapas = roznicaGodzin(cel, this.godzina);
      this.t = 0; this.czas = 1.2 + Math.abs(this.zapas) * 0.28;
    }
    this.cel = cel;
    if (this.t < 1) this.t = Math.min(1, this.t + dt / this.czas);
    this.godzina = godzinaDoby(cel + this.zapas * (1 - plynnie(0, 1, this.t)));
    return this.godzina;
  }
}

const katMiedzy = (a, b) => { const x = a[0] - b[0], y = a[1] - b[1], z = a[2] - b[2]; return 2 * Math.asin(Math.min(1, Math.sqrt(x * x + y * y + z * z) / 2)); };
/**
 * Kiedy narysować nową mapę cienia. Dwie mapy przenikają się bez przerwy: nowa powstaje, gdy światło odejdzie o `kat` stopni od
 * ostatniej, a obraz dochodzi do niej w czasie, w jakim światło pokona następny krok. Cień sunie, zamiast tykać.
 */
export class KrokiCienia {
  constructor({ kat = 0.5, najkrocej = 0.05, najdluzej = 6 } = {}) {
    this.kat = kat * DEG; this.najkrocej = najkrocej; this.najdluzej = najdluzej;
    this.ostatni = [0, 0, 0]; this.przed = [0, 0, 0]; this.od = 0; this.czas = najkrocej; this.miks = 1; this.jest = false;
  }
  /** Zwraca true, gdy trzeba narysować następną mapę z kierunku `k`. `miks` 0…1 — udział nowszej mapy. */
  krok(k, dt) {
    const predkosc = this.jest && dt > 0 ? katMiedzy(k, this.przed) / dt : 0;
    for (let i = 0; i < 3; i++) this.przed[i] = k[i];
    this.od += dt;
    this.miks = Math.min(1, this.miks + dt / this.czas);
    const odeszlo = katMiedzy(k, this.ostatni);
    // Światło, które stanęło między krokami, dostaje jeszcze jedną mapę, żeby cień nie został z tyłu.
    if (this.jest && (this.od < this.najkrocej || this.miks < 1 || !(odeszlo >= this.kat || (predkosc === 0 && odeszlo > 1e-4)))) return false;
    // Trochę krócej niż następny krok: dłuższe przenikanie za każdym razem spóźniałoby się o klatkę więcej.
    this.czas = Math.max(this.najkrocej, Math.min(this.najdluzej, predkosc > 0 ? 0.94 * this.kat / predkosc : 0.4));
    this.miks = this.jest ? 0 : 1;
    this.jest = true; this.od = 0;
    for (let i = 0; i < 3; i++) this.ostatni[i] = k[i];
    return true;
  }
}
