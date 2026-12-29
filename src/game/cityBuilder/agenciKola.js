// City builder — AGENCI, KOŁA: auto skręca jak prawdziwe. Czysty JS, bez three, DOM i Math.random.
//
// Jazda (`agenciJazda.js`, `agenciOsiedla.js`) mówi, gdzie na torze powinno być auto. Tutaj jest KIEROWCA: patrzy, gdzie jest tor, i kręci kierownicą, a auto toczy się
// po swoich kołach. Tylna oś jedzie tylko wzdłuż auta, przednia tylko wzdłuż skręconych kół, więc kurs zmienia się wyłącznie od przebytej drogi. Kto stoi, ten się nie obraca.
//
//  - PUNKT PROWADZĄCY: w krótkim aucie po torze jedzie prawie przednia oś, a tylna ścina zakręt. W długim (autobus, ciężarówka, straż) prowadzi punkt bliżej środka (`KOLA.ramieDlugi` przed
//    tylną osią): przód bierze zakręt szerzej, a tylne koła nie wjeżdżają na chodnik.
//  - KIEROWNICA obraca się najwyżej o `naMetr` rad na metr drogi i `naSekunde` rad/s, do `maks` rad (autobus, ciężarówka i straż do `maksDlugi`).
//  - STANU TU NIE MA: poprzednia poza auta jest w buforze (`agenciBufor.js`), więc nowy agent na tym samym miejscu zaczyna od zera sam z siebie.
//  - LOGIKA RUCHU o tym nie wie: pasy, odstępy i skrzyżowania liczą się z drogi po torze.
import { AGENCI, POJAZDY } from './agenciLiczby.js';

/**
 * DŁUGI jest wóz z rozstawem osi od `dlugi` m: ma krótsze ramię względem rozstawu, łagodniej wraca na tor (inaczej kołysze przodem), wolniejszą kierownicę i większy skręt kół (`…Dlugi`). `ramie` — punkt prowadzący najwyżej tyle metrów przed tylną osią; `powrot` — jak ostro auto wraca na tor [rad na metr odchyłki], najwyżej pod kątem `skos`; `spokoj` — od takiej części
 * ramienia na krok kierowca skręca łagodniej; `dogania` — o tyle szybciej niż jazda auto może nadrabiać
 * zaległe metry; `gubi` — dalej od toru [m] staje na nim od nowa (np. po zmianie dróg).
 */
export const KOLA = Object.freeze({ dlugi: 4, ramie: 2.2, ramieDlugi: 2.6, maks: 0.6, maksDlugi: 0.75, naMetr: 0.3, naSekunde: 1.1, naSekundeDlugi: 0.95, powrot: 0.25, powrotDlugi: 0.15, skos: 0.35, spokoj: 0.25, dogania: 1.35, gubi: 9 });

/** Dla każdego pojazdu: rozstaw osi, tylna oś i punkt prowadzący od środka auta, metry od przodu auta do punktu prowadzącego. */
const OSIE = POJAZDY.map((p) => {
  if (!p.osie) return null;
  const [przod, tyl] = p.osie, L = przod - tyl, dlugi = L > KOLA.dlugi, ramie = dlugi ? KOLA.ramieDlugi : Math.min(L, KOLA.ramie);
  return Object.freeze({ L, tyl, ramie, zRamieniem: ramie < L, maks: dlugi ? KOLA.maksDlugi : KOLA.maks, powrot: dlugi ? KOLA.powrotDlugi : KOLA.powrot, naKrok: (dlugi ? KOLA.naSekundeDlugi : KOLA.naSekunde) * AGENCI.krok, odPrzodu: p.dl / 2 - tyl - ramie });
});
/**
 * Zakręt na drodze osiedla dla auta długości `dl` m: { R — promień toru, szerzej — o tyle metrów wychodzi przed zakrętem ku osi jezdni }. Krawężnik w narożu ma 4,5 m promienia, więc autobus
 * bez wyjścia na środek w prawo przejechałby tylnymi kołami po chodniku, a w lewo przednimi po przeciwnym.
 */
export const zakretOsiedla = (dl) => (dl > 8 ? DUZY : MALY);
const MALY = Object.freeze({ R: 5.4, szerzej: 0 }), DUZY = Object.freeze({ R: 8.5, szerzej: 1.4 });
/** Ile metrów za przodem auta typu `typ` leży punkt, który jedzie po torze. */
export const odPrzodu = (typ) => OSIE[typ].odPrzodu;

const ogr = (v, m) => (v < -m ? -m : v > m ? m : v);
/** Poza auta, które stoi na torze równo: punkt prowadzący w `cel` = [x, y, —, kierunek x, y], koła prosto → `o`. */
export function postawNaTorze(typ, cel, o) {
  const { ramie, tyl } = OSIE[typ], d = ramie + tyl;                             // od środka auta do punktu prowadzącego
  o[0] = cel[0] - cel[3] * d; o[1] = cel[1] - cel[4] * d; o[3] = Math.atan2(cel[4], cel[3]); o[4] = 0;
  return o;
}
/**
 * KROK KIEROWCY. Auto typu `typ` w pozie (x, y, kurs, skret) przejeżdża ok. `ds` metrów tak, żeby punkt prowadzący trafił w `cel` = [x, y, —, kierunek toru x, y] → o[0], o[1], o[3], o[4]:
 * nowa poza i kąt kół. Zwraca false, gdy auto było za daleko i stanęło na torze od nowa.
 */
export function prowadz(typ, x, y, kurs, skret, cel, ds, o) {
  const { L, tyl, ramie, zRamieniem, maks, powrot, naKrok } = OSIE[typ], c = Math.cos(kurs), s = Math.sin(kurs), tx = cel[3], ty = cel[4];
  const rx = x + tyl * c, ry = y + tyl * s, ex = cel[0] - rx - ramie * c, ey = cel[1] - ry - ramie * s;
  if (ex * ex + ey * ey > (KOLA.gubi + ds) * (KOLA.gubi + ds)) { postawNaTorze(typ, cel, o); return false; }
  if (!(ds > 1e-6)) { o[0] = x; o[1] = y; o[3] = kurs; o[4] = skret; return true; }
  // kierunek, w którym ma jechać punkt prowadzący: wzdłuż toru i trochę ku niemu
  // przy dużej prędkości auto w jednym kroku przejeżdża prawie cały rozstaw osi: pełny skręt za każdym razem rozbujałby je od brzegu do brzegu
  const m = Math.min(1, (KOLA.spokoj * ramie) / ds), w = m * (Math.atan2(c * ty - s * tx, c * tx + s * ty) + Math.max(-KOLA.skos, Math.min(KOLA.skos, m * powrot * (ey * tx - ex * ty))));
  const chce = ogr(zRamieniem ? Math.atan((Math.tan(ogr(w, 1.2)) * L) / ramie) : w, maks), ile = Math.min(KOLA.naMetr * ds, naKrok), nowy = skret + ogr(chce - skret, ile);
  // tyle przejedzie tylna oś, żeby punkt prowadzący zrównał się z celem
  const k = Math.tan((skret + nowy) / 2) / L, wzdluz = c * tx + s * ty + ramie * k * (c * ty - s * tx), d = Math.max(0, Math.min(KOLA.dogania * ds, (ex * tx + ey * ty) / Math.max(0.3, wzdluz)));
  // łuk tylnej osi: cięciwa leży dokładnie w połowie między starym a nowym kursem
  const h = (d * k) / 2, ch = 1 - (h * h) / 2 + (h * h * h * h) / 24, sh = h - (h * h * h) / 6, cm = c * ch - s * sh, sm = s * ch + c * sh, l = d * (1 - (h * h) / 6), cn = cm * ch - sm * sh, sn = sm * ch + cm * sh;
  o[0] = rx + cm * l - tyl * cn; o[1] = ry + sm * l - tyl * sn; o[3] = kurs + 2 * h; o[4] = nowy;
  return true;
}
/**
 * To samo z bufora `B` dla miejsca `q`: poprzednia poza to poprzedni stan, a przebyta droga to różnica licznika `droga`. Kto dopiero się pojawił (nowy numer, wyjazd z portu cytadeli),
 * staje na torze. Wołaj po `nowyStan`, przed `wpisz`.
 */
export function jedzNaKolach(B, q, typ, cel, droga, o) {
  if (B.swiezy[q] || B.ukryty[q]) { postawNaTorze(typ, cel, o); return false; }
  const P = B.poprz, i = q * 8;
  return prowadz(typ, P[i], P[i + 1], P[i + 3], P[i + 5], cel, Math.fround(droga) - P[i + 4], o);
}
