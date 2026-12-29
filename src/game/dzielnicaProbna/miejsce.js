// PRÓBNA DZIELNICA Z CITY BUILDERA: gdzie stoi na lądzie ringu (czyste, bez importów, bo czyta to miasto wojskowe także z wyłączoną próbą).
// Metry miasta wojskowego: x wzdłuż obwodu, y w poprzek ringu, h nad zerem lądu. Dzielnica ma własne osie: x i y od środka `SRODEK`, z w górę od `poziom`.

/** Kwartał miasta wojskowego, który oddaje miejsce: pierwszy przy alei za obwodnicą centrum, bez wielkiej wieży. */
export const KWARTAL = 1098;
export const SRODEK = Object.freeze([3050, -63900]);
/** Tyle metrów dookoła kwartału posadzka miasta jest równa z dzielnicą, a dalej tyle wraca do zwykłej wysokości. */
export const ROWNO = 450, ZEJSCIE = 900;
/** Posadzka miasta leży tyle pod ulicami dzielnicy [m], żeby dwie płaskie powierzchnie nie migotały z daleka. */
export const POD_ULICA = 0.5;
/** Obrys na lądzie: od `x0` do `x1`, od koła obwodnicy (środek na osi miasta w `kolo[0]`, promień `kolo[1]`) do `y1`. */
export const OBRYS = Object.freeze({ x0: 1540, x1: 4634, y1: -62350, kolo: Object.freeze([-75000, 10624]) });
/** Ulice dzielnicy, które przechodzą przez bulwar do jezdni alei: [y osi, połowa szerokości z zapasem]. Bulwar nie stawia tam drzew, pawilonów ani pylonów. */
export const WYLOTY = Object.freeze([Object.freeze([-62392, 19]), Object.freeze([-63094, 37]), Object.freeze([-63796, 19]), Object.freeze([-64453, 58])]);
/** Kwartał na tarasach: po drugiej stronie alei, naprzeciw dzielnicy. Pięć stopni i wieża na dachu, `SRODEK_T` to początek jego osi. */
export const KWARTAL_T = 1097, SRODEK_T = Object.freeze([-2500, -63500]);
/** Jego wyjazdy do jezdni alei [y osi, połowa szerokości z zapasem] i pas bulwaru, w którym biegnie ulica pod ścianą [x od, x do, y od, y do]. */
const WYJAZDY_T = [[-62862, 19], [-63502, 37], [-64062, 19]], POD_SCIANA = [-1600, -1375, -64640, -62250];
/** Bulwar nie stawia drzew, pawilonów ani pylonów na ulicach obu kwartałów. */
export const naUlicyProby = (x, y) => wWylocie(x, y) || !!proba?.tarasy && (x > POD_SCIANA[0] && x < POD_SCIANA[1] && y > POD_SCIANA[2] && y < POD_SCIANA[3] || x > -1600 && x < -1150 && WYJAZDY_T.some(([o, p]) => Math.abs(y - o) < p));
export const wWylocie = (x, y) => { if (x < 1150 || x > 1600) return false; for (const [o, p] of WYLOTY) if (Math.abs(y - o) < p) return true; return false; };

let proba = null;
/**
 * Włącza próbę, zanim powstanie miasto. `tarasy` — razem z kwartałem na tarasach. `domy` — Float64Array po osiem liczb [x, y, pół długości, pół szerokości, cos, sin, wysokość, dół nad zerem lądu] w metrach miasta:
 * bryły dla pola zderzeń. Rdzeń dostaje je ze strony, gdy układ jest gotowy.
 */
export function ustawProbe(p) { proba = p; }
export const jestProba = () => proba;
/** Odległość od obrysu dzielnicy [m], w środku ujemna. */
export function doDzielnicy(x, y) {
  const nad = y - OBRYS.kolo[0], r = nad > 0 ? Math.sqrt(x * x + nad * nad) : -Math.abs(nad), a = Math.max(OBRYS.x0 - x, x - OBRYS.x1), b = Math.max(y - OBRYS.y1, OBRYS.kolo[1] - r); return a > 0 && b > 0 ? Math.sqrt(a * a + b * b) : Math.max(a, b);
}

