// DŹWIĘK PRZELOTU: obce okręty, myśliwce i statki kanału słychać, gdy mijają gracza. Dźwięk idzie do ucha tyle, ile trwa droga, więc wysokość
// tonu przy mijaniu (efekt Dopplera) wychodzi sama z linii opóźniającej: opóźnienie maleje — ton rośnie, opóźnienie rośnie — ton spada.
// Metoda i kierunkowość wydechu za RallyBench (`src/audio/space.ts`), MIT, © 2026 @matthewabides, https://github.com/matthewthedude/rallybench.
//
// UCHO JEST NA OKRĘCIE GRACZA: stąd opóźnienie, ton i to, jak głośno robi się przy minięciu. Od kamery zależy strona i to, że po oddaleniu widoku cichnie
// wszystko razem z własnym silnikiem. Inaczej samo kółko myszy zmieniałoby ton wokół, a minięcie z daleka nie miałoby szczytu.
// Okręt lecący równo z graczem prawie milczy: to dźwięk mijania, nie stałe buczenie eskorty.
import { tlumienieSilnika } from './przestrzenSilnikow.js';
import { szynaDzial } from './dziala3d.js';
import { PREDKOSC_DZWIEKU } from './echo3d.js';
import { GLOSNOSC_GLOWNA_DOMYSLNA } from './dzwiekiLogika.js';

export const PRZELOT = Object.freeze({
  glosow: 8,
  /** [j./s] okręty mijają się z setkami m/s, więc przy tej prędkości dźwięku ton opada o kilka półtonów, a nie o oktawy */
  predkosc: PREDKOSC_DZWIEKU,
  /** [s] najdłuższa linia opóźniająca; dalej ton stoi, ale tam jest już cicho */
  opoznienie: 1.9,
  /** największa zmiana tempa odtwarzania (ułamek) */
  zmiana: .42,
  /** [s] o tyle naprzód stawia się koniec odcinka opóźnienia i najkrótszy odcinek: przy 240 kl./s karta dźwiękowa dostaje zmiany ok. 60 razy na sekundę */
  naprzod: .06, odcinek: .015,
  /** [s] tak szybko opóźnienie dogania prawdziwą odległość; resztę robi sama prędkość, więc ton nie drży w rytmie klatek */
  dogania: .4,
  /** [j./s] mijanie słychać w pełni od tylu, poniżej zostaje `rowno` głośności; powyżej `zaSzybko` gaśnie do zera przy podwojeniu */
  mija: 260, rowno: .22, zaSzybko: 5000,
  /** głośność spada z drogą jak r^−0,84 (ucho idzie za statkiem dłużej niż miernik), licząc od tylu [j.]; `moc` — całość wobec własnego silnika */
  blisko: 320, moc: 1.55,
  /** cichszego źródła się nie zaczyna, trwające gra do połowy progu */
  prog: .012
});
const { min, max, sqrt, exp, abs } = Math;
const gladko = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));

/** Opóźnienie na końcu odcinka `dt`: rusza się z prędkością zbliżania `vr` [j./s, + to oddalanie] i powoli dogania `cel`. */
export function krokOpoznienia(D, cel, vr, dt) {
  const m = PRZELOT.zmiana * dt, d = vr / PRZELOT.predkosc * dt + (cel - D) * (1 - exp(-dt / PRZELOT.dogania));
  return min(PRZELOT.opoznienie, max(0, D + min(m, max(-m, d))));
}
/** Ile z mijania słychać przy prędkości względnej `v` [j./s]. */
/** Głośność z odległości `d` [j.] od okrętu gracza. */
export const zBliska = (d) => PRZELOT.moc * Math.pow(1 + d * d / (PRZELOT.blisko * PRZELOT.blisko), -.42);
export const udzialMijania = (v) => (PRZELOT.rowno + (1 - PRZELOT.rowno) * gladko(v / PRZELOT.mija)) * (1 - gladko((v - PRZELOT.zaSzybko) / PRZELOT.zaSzybko));

const MAKS = 96, POL = 14;      // kandydat: klucz, x, y, z, vx, vy, vz, wydech x, y, z, moc, ton, głośność, waga

export function mikserPrzelotu(audio, bufory) {
  const { limit, glowna } = szynaDzial(audio), K = new Float64Array(MAKS * POL), wziety = new Uint8Array(MAKS), stat = { wczytano: 0, gra: 0, maksimum: 0, zaczete: 0, ton: 1, kandydatow: 0 };
  let n = 0, zegar = NaN;
  const glosy = Array.from({ length: PRZELOT.glosow }, () => {
    const emisja = audio.createGain(), linia = audio.createDelay(PRZELOT.opoznienie + .1), barwa = audio.createBiquadFilter(), odbior = audio.createGain(), pan = audio.createStereoPanner();
    barwa.type = 'lowpass'; barwa.Q.value = .3; emisja.gain.value = odbior.gain.value = 0;
    emisja.connect(linia); linia.connect(barwa); barwa.connect(odbior); odbior.connect(pan); pan.connect(limit);
    return { emisja, linia, barwa, odbior, pan, zrodlo: null, klucz: NaN, D: 0, do: 0, waga: 0, gasnie: 0, wolny: 0 };
  });

  /** Źródło tej klatki w układzie sceny: `klucz` stały w czasie, `w` — kierunek wydechu (jednostkowy), `moc` 0…1, `ton` tempo nagrania, `g` głośność z bliska. */
  function zglos(klucz, x, y, z, vx, vy, vz, wx, wy, wz, moc, ton, g, cam, ucho) {
    const p = cam.position, dx = x - p.x, dy = y - p.y, dz = z - p.z, d2 = dx * dx + dy * dy + dz * dz;
    if (!(moc > 0) || !(d2 < 16000 * 16000)) return;
    const ux = vx - ucho.vx, uy = vy - ucho.vy, uz = vz - ucho.vz, ex = x - ucho.x, ey = y - ucho.y, ez = z - ucho.z, kx = p.x - ucho.x, ky = p.y - ucho.y, kz = p.z - ucho.z, od = sqrt(d2), doOkretu = sqrt(ex * ex + ey * ey + ez * ez);
    const waga = moc * g * zBliska(min(od, doOkretu)) * tlumienieSilnika(min(od, sqrt(kx * kx + ky * ky + kz * kz))) * udzialMijania(sqrt(ux * ux + uy * uy + uz * uz));
    if (waga < PRZELOT.prog / 2) return;
    let i = n; if (n < MAKS) n++; else { i = 0; for (let j = 1; j < MAKS; j++) if (K[j * POL + 13] < K[i * POL + 13]) i = j; if (waga <= K[i * POL + 13]) return; }      // pełna lista: ustępuje najcichszy
    const o = i * POL; K[o] = klucz; K[o + 1] = x; K[o + 2] = y; K[o + 3] = z; K[o + 4] = vx; K[o + 5] = vy; K[o + 6] = vz; K[o + 7] = wx; K[o + 8] = wy; K[o + 9] = wz; K[o + 10] = moc; K[o + 11] = ton; K[o + 12] = g; K[o + 13] = waga;
  }

  function zacznij(v, o, t, ucho) {
    const b = bufory.main ?? bufory.dopalacz; if (!b) return false;
    const z = v.zrodlo = audio.createBufferSource(); z.buffer = K[o + 11] > 1.25 && bufory.dopalacz ? bufory.dopalacz : b; z.loop = true; z.playbackRate.value = K[o + 11]; z.connect(v.emisja);
    z.start(t, (stat.zaczete * .618 % 1) * z.buffer.duration); stat.zaczete++;      // każdy głos z innego miejsca nagrania, żeby dwa statki nie grały jednym głosem
    v.klucz = K[o]; v.gasnie = 0; v.D = min(PRZELOT.opoznienie, odleglosc(o, ucho) / PRZELOT.predkosc); v.do = t;
    const L = v.linia.delayTime; L.cancelScheduledValues(t); L.setValueAtTime(v.D, t);
    for (const p of [v.emisja.gain, v.odbior.gain]) { p.cancelScheduledValues(t); p.setValueAtTime(0, t); }
    return true;
  }
  function odleglosc(o, u) { const x = K[o + 1] - u.x, y = K[o + 2] - u.y, z = K[o + 3] - u.z; return sqrt(x * x + y * y + z * z); }

  function prowadz(v, o, t, cam, ucho) {
    const x = K[o + 1], y = K[o + 2], z = K[o + 3], p = cam.position, r = cam.prawo;
    // ton: prędkość wzdłuż linii okręt gracza — źródło
    const ex = x - ucho.x, ey = y - ucho.y, ez = z - ucho.z, e = max(1, sqrt(ex * ex + ey * ey + ez * ez)), vr = ((K[o + 4] - ucho.vx) * ex + (K[o + 5] - ucho.vy) * ey + (K[o + 6] - ucho.vz) * ez) / e;
    if (v.do < t) { v.linia.delayTime.setValueAtTime(v.D, t); v.do = t; }
    v.waga = K[o + 13]; const koniec = t + PRZELOT.naprzod, dt = koniec - v.do; if (dt < PRZELOT.odcinek) return;
    const D = krokOpoznienia(v.D, (e + vr * PRZELOT.naprzod) / PRZELOT.predkosc, vr, dt); stat.ton = 1 - (D - v.D) / dt; v.D = D; v.do = koniec; v.linia.delayTime.linearRampToValueAtTime(D, koniec);
    // z tyłu słychać ryk wydechu, z przodu ciemniejszy pomruk; dal zjada wysokie tony
    const dx = x - p.x, dy = y - p.y, dz = z - p.z, d = max(1, sqrt(dx * dx + dy * dy + dz * dz)), s = .5 - .5 * (K[o + 7] * ex + K[o + 8] * ey + K[o + 9] * ez) / e;
    v.emisja.gain.setTargetAtTime(K[o + 10], t, .08);
    v.odbior.gain.setTargetAtTime(K[o + 13] / K[o + 10] * (.5 + .5 * s), t, .05);
    v.barwa.frequency.setTargetAtTime((1300 + 9500 * s * sqrt(s)) / (1 + d / 2600), t, .06);
    v.pan.pan.setTargetAtTime(max(-.88, min(.88, 1.25 * (dx * r[0] + dy * r[1] + dz * r[2]) / max(100, d))), t, .04);
  }

  function zamilknij(v, t, czas) { if (!v.zrodlo) return; v.odbior.gain.setTargetAtTime(0, t, czas / 5); v.zrodlo.stop(t + czas); v.zrodlo = null; v.klucz = NaN; v.waga = 0; v.wolny = t + czas; }

  /** Koniec klatki: zgłoszone źródła dostają głosy. `teraz` — znacznik klatki [s]; zegar karty dźwiękowej skacze co kilka–kilkanaście ms, więc idzie za nim wygładzony. */
  function klatka(teraz, cam, ucho) {
    const a = audio.currentTime, q = a - teraz; zegar = abs(q - zegar) < .08 ? zegar + (q - zegar) * .03 : q; const t = max(a, teraz + zegar);
    stat.kandydatow = n; wziety.fill(0, 0, n); let gra = 0;
    for (const v of glosy) {
      if (!v.zrodlo) continue; let o = -1;
      for (let i = 0; i < n; i++) if (K[i * POL] === v.klucz) { o = i * POL; wziety[i] = 1; break; }
      if (o >= 0) { v.gasnie = 0; prowadz(v, o, t, cam, ucho); gra++; } else { v.gasnie ||= t; if (t - v.gasnie > .25) zamilknij(v, t, .5); else gra++; }      // jedna zgubiona klatka to jeszcze nie koniec
    }
    for (let k = 0; k < PRZELOT.glosow; k++) {
      let i = -1; for (let j = 0; j < n; j++) if (!wziety[j] && K[j * POL + 13] >= PRZELOT.prog && (i < 0 || K[j * POL + 13] > K[i * POL + 13])) i = j;
      if (i < 0) break; wziety[i] = 1;
      let v = null, czeka = false; for (const g of glosy) if (!g.zrodlo) { if (g.wolny <= t) { v = g; break; } czeka = true; }
      if (!v) { if (czeka) break; for (const g of glosy) if (!v || g.waga < v.waga) v = g; if (K[i * POL + 13] >= 2 * v.waga) zamilknij(v, t, .05); break; }      // miejsce zwolni się za chwilę
      if (zacznij(v, i * POL, t, ucho)) { prowadz(v, i * POL, t, cam, ucho); gra++; }
    }
    n = 0; stat.gra = gra; stat.maksimum = max(stat.maksimum, gra);
  }
  function stop() { const t = audio.currentTime; for (const v of glosy) zamilknij(v, t, .12); n = stat.gra = 0; }
  return { zglos, klatka, stop, klucze: () => glosy.filter((v) => v.zrodlo).map((v) => v.klucz), glosnosc: (v) => glowna.gain.setTargetAtTime(v * GLOSNOSC_GLOWNA_DOMYSLNA, audio.currentTime, .02), stat };
}
