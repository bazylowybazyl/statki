// ============================================================
// OSIE OBROTU PLANET (dane czyste: bez three, DOM i okna).
//
// Bez wpisu kula obraca się wokół osi Y sceny, która leży w płaszczyźnie gry (dawne ustawienie). Wpis podaje prawdziwe nachylenie
// i kierunek względem Słońca, więc widok z dolotu od strony Słońca jest ten sam dla każdego ziarna układu.
//   nachylenie — kąt [°] między osią a pionem płaszczyzny gry (+Z sceny); powyżej 90° biegun północny (v = 1 mapy) schodzi pod
//                płaszczyznę, a obrót widziany z góry jest wsteczny
//   odSlonca   — kąt [°] w płaszczyźnie gry od kierunku planeta → Słońce do rzutu osi (przeciwnie do wskazówek zegara, z góry)
//   doba       — prędkość obrotu na ekranie [rad/s czasu klatki]; pozostałe planety mają 0,02
//
// Uran: oś leży prawie w płaszczyźnie orbity (98°), więc pasy i pierścienie stoją prawie pionowo. Przy 0° od Słońca dolot
// pokazywałby samą czapę na wprost jak tarczę strzelecką, przy 90° czapa stałaby na brzegu. 55° pokazuje naraz całą oświetloną
// czapę, równik i pierścienie jako szeroką elipsę.
//
// Neptun: nachylenie 28,3° liczone od bieguna południowego, który jest u góry i ku Słońcu (na Neptunie trwa południowe lato).
// Kamera gry patrzy z góry, a Wielka Ciemna Plama, Skuter i Mała Ciemna Plama leżą na południu: z biegunem północnym u góry
// nie byłoby ich widać. Pierścienie i ruch wyglądają tak samo z obu stron.
// ============================================================
export const OSIE_PLANET = Object.freeze({
  uranus: Object.freeze({ nachylenie: 97.8, odSlonca: 55, doba: 0.006 }),
  neptune: Object.freeze({ nachylenie: 151.7, odSlonca: 180, doba: 0.008 })
});

const D2R = Math.PI / 180;

/** Oś (kierunek bieguna północnego) w układzie SCENY dla kierunku planeta → Słońce (`sx`, `sy` w scenie, dowolna długość). */
export function osPlanety(id, sx, sy, out = [0, 0, 0]) {
  const o = OSIE_PLANET[id];
  if (!o) return null;
  const l = Math.sqrt(sx * sx + sy * sy) || 1, k = o.odSlonca * D2R, s = Math.sin(o.nachylenie * D2R);
  const x = sx / l, y = sy / l, ck = Math.cos(k), sk = Math.sin(k);
  out[0] = (x * ck - y * sk) * s; out[1] = (x * sk + y * ck) * s; out[2] = Math.cos(o.nachylenie * D2R);
  return out;
}
