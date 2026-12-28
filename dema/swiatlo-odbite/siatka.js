// ŚWIATŁO ODBITE, liczby: siatka wokseli, kaskady sond i widoki, z których miasto trafia do siatki. Czysty moduł (bez three i DOM).
//
// Przepis z idTech 8 (T. Sousa, „Fast as Hell”, SIGGRAPH 2025), przełożony na WebGPU bez sprzętowego śledzenia promieni:
//   świat promieni — zamiast trójkątów WOKSELE: trzy poziomy (blisko drobny, dalej coraz grubszy), w każdym cegły 8³, więc puste miejsce to jeden krok
//   pamięć światła — każdy zajęty woksel pamięta, ile światła oddaje (Słońce z cieniem, własne światło, odbicia z sond)
//   sondy          — kaskady 16 × 16 × 16 wokół miejsca, na które patrzy kamera; w klatce liczy się jedna kaskada
//   piksel         — jeden promień: najpierw ekran, potem pamięć wokseli, na końcu sondy; potem odszumianie
const z = Object.freeze;

/**
 * Woksele: bok w poziomie jest wspólny, bo adres to x + y · 256 + z · 65536. Najgrubszy poziom ma co najmniej 360 m wysokości i 2 km szerokości,
 * bo cytadela świeci do 320 m i oświetla okolicę z daleka: bez niego ziemia 200 m od niej dostawała połowę światła, a 300 m dalej nic.
 */
export const WOKSELE = z({ BOK: 256, WYS: z([96, 64, 48]), CEGLA: 8, SKALA: z([1, 4, 16]), ZAPAS: 2 });
const { BOK, WYS, CEGLA, SKALA, ZAPAS } = WOKSELE;
export const POZIOMOW = WYS.length;
const CB = BOK / CEGLA, narasta = (n) => WYS.reduce((s, w) => [...s, s.at(-1) + n(w)], [0]);
/** Gdzie w buforze zaczyna się poziom: woksele i cegły; ostatnia liczba to rozmiar jednego zestawu. */
export const OV = z(narasta((w) => BOK * BOK * w)), OC = z(narasta((w) => CB * CB * w / CEGLA));
export const NV = OV[POZIOMOW], NC = OC[POZIOMOW];

export const SONDY = z({ BOK: 16, KASKAD: 6, PROMIENI: 64, OKO: 8 });
/** Na którym poziomie kostek sprawdza się, czy sonda kaskady ma obok siebie powierzchnię: jej komórka ma tam 4 albo 8 kostek. */
export const POZIOM_KASKADY = z(Array.from({ length: SONDY.KASKAD }, (_, k) => Math.min(POZIOMOW - 1, Math.floor(k / 2))));
export const NS = SONDY.BOK ** 3;      // sond w kaskadzie

/** Bok woksela blisko kamery [m]: z bliska drobniej, z wysoka grubiej. */
export function oczko(odleglosc) { return odleglosc < 170 ? 0.5 : odleglosc < 620 ? 1 : 2; }

/**
 * Położenie poziomów siatki wokół punktu (x, y): [x0, y0, z0, bok woksela] na poziom. Rogi leżą na siatce własnych cegieł,
 * a ziemia (z = 0) dokładnie na granicy wokseli, więc grunt nie wystaje ponad siebie. `z` — wysokość miejsca w scenie bez
 * wspólnej ziemi (ring): poziom sięga wtedy jedną trzecią w dół od niego.
 */
export function polozenie(x, y, bok, z = null) {
  return SKALA.map((s, lv) => { const b = bok * s, krok = CEGLA * b, rog = (v) => Math.round(v / krok) * krok - BOK / 2 * b; return [rog(x), rog(y), z === null ? -ZAPAS * b : Math.round(z / krok) * krok - Math.round(WYS[lv] / 3) * b, b]; });
}

/** Najmniejszy numer komórki i jej bok [m] dla kaskady `k`. Pion zaczyna się komórkę pod ziemią albo pięć komórek pod `z`. */
export function kaskada(k, x, y, bok, z = null) {
  const c = bok * 4 * 2 ** k;
  return [Math.floor(x / c) - SONDY.BOK / 2, Math.floor(y / c) - SONDY.BOK / 2, z === null ? -1 : Math.floor(z / c) - 5, c];
}

/**
 * Widoki wypełniające poziom: kierunek OD środka DO kamery. Pion łapie dachy i jezdnie, skosy ściany. Azymuty stoją 22,5° od osi ulic,
 * bo widok prostopadły do pierzei nie sięga chodnika między wysokimi domami.
 */
export const WIDOKI = z([
  z([0, 0, 1]),
  ...[62, 40, 24].flatMap((el, w) => Array.from({ length: 8 }, (_, i) => {
    const a = (22.5 + 45 * i + (w === 1 ? 11 : w === 2 ? -9 : 0)) * Math.PI / 180, e = el * Math.PI / 180;
    return z([Math.cos(a) * Math.cos(e), Math.sin(a) * Math.cos(e), Math.sin(e)]);
  }))
]);

/** Widoki poziomu: najgrubszy bierze pion i jeden pierścień skosów, bo rysuje całe miasto z okolicą. */
export const LISTA_WIDOKOW = z(WYS.flatMap((_, lv) => WIDOKI.map((w, i) => [lv, w, i]).filter(([, , i]) => lv < POZIOMOW - 1 || i < 1 || i > 8 && i < 17).map(([p, w]) => z([p, w]))));

/** Od którego widoku listy zaczyna się poziom i ile ich ma. */
export const WIDOKI_POZIOMU = z(WYS.map((_, lv) => z([LISTA_WIDOKOW.findIndex(([p]) => p === lv), LISTA_WIDOKOW.filter(([p]) => p === lv).length])));

/**
 * O ile własnych kostek odjeżdża kamera, zanim poziom ułoży się od nowa. Każdy poziom ma swój rytm: najgrubszy czeka 24 kostki po 8 m, więc
 * nie rysuje się od nowa co 20 m razem z najdrobniejszym.
 */
export const ODJAZD = z([40, 24, 24]);

/**
 * Poziom, który trzeba teraz ułożyć, albo −1. `poziomy` — stan na poziom: null albo { x, y, bok } z chwili ułożenia; `brudne` — treść się zmieniła.
 * Brudne i inny bok idą od najdrobniejszego, a przy jeździe ten z zaległych, który został najdalej w metrach. Licząc w kostkach, szybka kamera
 * układałaby w kółko najdrobniejszy, a najgrubszy wypadał spod niej.
 */
export function poziomDoUlozenia(poziomy, brudne, x, y, bok) {
  let naj = 0, lv = -1;
  for (let i = 0; i < POZIOMOW; i++) {
    const p = poziomy[i];
    if (!p || brudne[i] || p.bok !== bok) return i;
    const d = Math.hypot(x - p.x, y - p.y);
    if (d >= ODJAZD[i] * bok * SKALA[i] && d > naj) { naj = d; lv = i; }
  }
  return lv;
}

/** Środek i promień kuli obejmującej poziom siatki `p` = [x0, y0, z0, bok]. */
export function kula(p, poziom) {
  const b = p[3], hx = BOK / 2 * b, hz = WYS[poziom] / 2 * b;
  return { x: p[0] + hx, y: p[1] + hx, z: p[2] + hz, r: Math.sqrt(2 * hx * hx + hz * hz) };
}

/** Losowy obrót kuli promieni (macierz 4 × 4 kolumnami) z trzech liczb 0…1. */
export function obrotKuli(u, v, w, out = new Float32Array(16)) {
  const a = Math.sqrt(1 - u), b = Math.sqrt(u), q0 = a * Math.sin(2 * Math.PI * v), q1 = a * Math.cos(2 * Math.PI * v), q2 = b * Math.sin(2 * Math.PI * w), q3 = b * Math.cos(2 * Math.PI * w);
  out.fill(0); out[15] = 1;
  out[0] = 1 - 2 * (q1 * q1 + q2 * q2); out[1] = 2 * (q0 * q1 + q2 * q3); out[2] = 2 * (q0 * q2 - q1 * q3);
  out[4] = 2 * (q0 * q1 - q2 * q3); out[5] = 1 - 2 * (q0 * q0 + q2 * q2); out[6] = 2 * (q1 * q2 + q0 * q3);
  out[8] = 2 * (q0 * q2 + q1 * q3); out[9] = 2 * (q1 * q2 - q0 * q3); out[10] = 1 - 2 * (q0 * q0 + q1 * q1);
  return out;
}
