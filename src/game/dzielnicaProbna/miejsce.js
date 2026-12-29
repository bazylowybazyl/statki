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
export const wWylocie = (x, y) => { if (x < 1150 || x > 1600) return false; for (const [o, p] of WYLOTY) if (Math.abs(y - o) < p) return true; return false; };

let proba = null;
/**
 * Włącza próbę, zanim powstanie miasto. `domy` — Float64Array po siedem liczb [x, y, pół długości, pół szerokości, cos, sin, wysokość] w metrach miasta:
 * bryły dla pola zderzeń. Rdzeń dostaje je ze strony, gdy układ jest gotowy.
 */
export function ustawProbe(p) { proba = p; }
export const jestProba = () => proba;
/** Odległość od obrysu dzielnicy [m], w środku ujemna. */
export function doDzielnicy(x, y) {
  const nad = y - OBRYS.kolo[0], r = nad > 0 ? Math.sqrt(x * x + nad * nad) : -Math.abs(nad), a = Math.max(OBRYS.x0 - x, x - OBRYS.x1), b = Math.max(y - OBRYS.y1, OBRYS.kolo[1] - r); return a > 0 && b > 0 ? Math.sqrt(a * a + b * b) : Math.max(a, b);
}

