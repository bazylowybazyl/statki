// Dźwięk zderzeń okrętu ze ścianą ringu i ze statkami w kanale. Nagrania z dawnej warstwy gry (`public/sounds/ai`, te same, które grały przy
// zderzeniu kadłubów w starej grze) i dwa z zestawu dział (`public/sounds/dziala`). Uderzenia idą przez mikser salw (`dziala3d.js`), ciągłe
// ocieranie to jeden głos w pętli na okręt gracza. Pliki MP3 są surowe: poziom i pętlę bez szwu liczą funkcje `dzwiekiLogika.js`.
import { DZWIEKI, buforPetliBezSzwu, wzmocnienieWyrownania, zmierzPoziom } from './dzwiekiLogika.js';
import { glos, mikserSalw, przestrzen } from './dziala3d.js';

const brzmienia = [];
function fx(id, pliki, odstep, ciezar, rozlegly = false) { const b = Object.freeze({ id, pliki: Object.freeze(pliki), odstep, ciezar, rozlegly, indeks: brzmienia.length }); brzmienia.push(b); return b; }
const ai = (id, n) => Array.from({ length: n }, (_, i) => `ai/${id}_${i + 1}.mp3`);

/** Uderzenie kadłubem, cięższe uderzenie z rwaniem blach, zgniatana sekcja i rozpad małego oraz dużego statku ruchu. */
export const UDERZENIE = fx('uderzenieKadluba', ai('uderzenieKadluba', 3), .25, 3);
export const TARAN = fx('taran', ai('taran', 3), .5, 5, true);
export const ZGNIOT = fx('zgniot', ai('zgniot', 3), .45, 3);
export const ROZBITY_MALY = fx('detonacja', ['dziala/detonacja1', 'dziala/detonacja2'], .12, 3);
export const ROZBITY_DUZY = fx('rozpad', ['dziala/rozpad'], .3, 5, true);
export const BRZMIENIA_KOLIZJI = Object.freeze(brzmienia);
/** Pętla ocierania: jeden plik, bo przeskok między wariantami w połowie ślizgu byłoby słychać. */
export const PETLA_OTARCIA = 'ai/zgrzytPetla_1.mp3';
export const PLIKI_KOLIZJI = Object.freeze([...new Set(brzmienia.flatMap((b) => b.pliki)), PETLA_OTARCIA]);
const LIMIT = 8, ZAMILKNIE = .5;

const idPliku = (plik) => plik.slice(3).replace(/_\d+\.mp3$/, '');
/** Nagranie wyrównane w miejscu do poziomu swojej kategorii, a pętla przepisana bez szwu. Nagrania dział są już wyrównane i zostają. */
function wyrownaj(audio, plik, b) {
  if (!plik.startsWith('ai/') || !b.getChannelData) return b;
  const K = Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i)); const D = DZWIEKI[idPliku(plik)], w = wzmocnienieWyrownania(zmierzPoziom(K, b.sampleRate), D.kat, D.poziom);
  for (const d of K) for (let q = 0; q < d.length; q++) d[q] *= w;
  if (!D.petla) return b;
  const P = buforPetliBezSzwu(K, b.sampleRate), n = audio.createBuffer(P.length, P[0].length, b.sampleRate);
  for (let i = 0; i < P.length; i++) n.getChannelData(i).set(P[i]);
  return n;
}

export function mikserKolizji(audio, surowe) {
  const bufory = Object.create(null), M = mikserSalw(audio, bufory, BRZMIENIA_KOLIZJI, LIMIT), V = glos(audio, M.wejscie), stat = M.stat;
  let gotowych = 0, cisza = 0; stat.otarcie = 0; stat.otarc = 0; V.sila = 0;

  // Najwyżej jeden plik na klatkę: pomiar i wyrównanie trwają kilka milisekund.
  function przygotuj() { for (const p of PLIKI_KOLIZJI) if (surowe[p] && !bufory[p]) { bufory[p] = wyrownaj(audio, p, surowe[p]); gotowych++; return; } }
  function zamilknij(t) { if (!V.zrodlo) return; V.gain.setTargetAtTime(V.poziom = 0, t, .02); V.zrodlo.stop(t + .12); V.zrodlo = null; }
  /** Ocieranie w tej klatce w punkcie sceny (x, y, z), siła 0…1. Bez zgłoszenia pętla cichnie. */
  function trzyj(x, y, z, sila) { V.x = x; V.y = y; V.z = z; stat.otarcie = sila; }
  function klatka(cam) {
    if (gotowych < PLIKI_KOLIZJI.length) przygotuj();
    const t = audio.currentTime, s = stat.otarcie; stat.otarcie = 0;
    if (s > 0 && !V.zrodlo && bufory[PETLA_OTARCIA]) {
      const z = V.zrodlo = audio.createBufferSource(); z.buffer = bufory[PETLA_OTARCIA]; z.loop = true; z.connect(V.wejscie);
      V.sila = 0; przestrzen(V, cam, t, true); z.start(t, 0); stat.otarc++;      // narasta od ciszy, bez trzasku
    }
    if (V.zrodlo) {
      V.sila = s; przestrzen(V, cam, t, false);
      if (s > 0) cisza = 0; else { cisza ||= t; if (t - cisza > ZAMILKNIE) zamilknij(t); }
    }
    M.klatka(cam);
  }
  function stop() { M.stop(); zamilknij(audio.currentTime); cisza = stat.otarcie = 0; }
  return { dodaj: M.dodaj, trzyj, klatka, stop, glosnosc: M.glosnosc, stat };
}
