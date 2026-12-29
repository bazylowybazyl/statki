// BLACHA I SZKŁO: nagrane zderzenia z RallyBench („Trollvei 84” by @matthewabides, CC BY 4.0) jako dodatkowa warstwa pod dotychczasowe uderzenia.
// Uderzenia idą przez mikser salw (`dziala3d.js`: najbliższe łączą się w jedno, dalsze ustępują), ciągłe — pętle z położeniem.
// Samochód waży tonę, okręt setki tysięcy, dlatego blacha gra niżej (`ton`); szkło zostaje prawie na swojej wysokości.
import { glos, mikserSalw, przestrzen } from './dziala3d.js';
import { wczytajNagrania } from './nagraniaZderzen.js';

const lista = [], nagrania = new Set();
/** `poziom` wyrównuje nagranie do reszty gry: ok. −19 dB RMS dla blachy i szkła, ciszej dla drobnicy. */
function fx(id, ile, odstep, ciezar, poziom, ton, rozlegly = false) {
  nagrania.add(id); const b = Object.freeze({ id, pliki: Object.freeze(Array.from({ length: ile }, (_, i) => `${id}_${i + 1}`)), odstep, ciezar, rozlegly, poziom, ton, indeks: lista.length }); lista.push(b); return b;
}
/** Gnąca się blacha kadłuba w trzech siłach i zgniatany pokład: słabe, średnie, mocne. */
export const BLACHA = Object.freeze([fx('crumple_soft', 5, .2, 2, .85, .74), fx('crumple_mid', 5, .25, 3, .72, .68), fx('crumple_hard', 5, .35, 4, .54, .6, true)]);
export const POKLAD = Object.freeze([fx('roof_crush_soft', 5, .25, 2, .8, .72), fx('roof_crush_mid', 5, .3, 3, .68, .64), fx('roof_crush_hard', 5, .4, 4, .6, .56, true)]);
/** Metal osiada chwilę po ciężkim uderzeniu. */
export const OSIADA = fx('settle', 5, .5, 2, .95, .62);
/** Oderwana płyta: mała, średnia, duża. Potem obija się o kadłub. */
export const ODERWANA = Object.freeze([fx('tear_small', 5, .09, 1, .8, .8), fx('tear_bumper', 5, .12, 2, .75, .66), fx('tear_bonnet', 5, .16, 3, .62, .58)]);
export const OBIJA = Object.freeze([fx('bounce_small', 5, .12, 1, .45, .8), fx('bounce_bumper', 5, .2, 1, .5, .68), fx('bounce_bonnet', 5, .25, 2, .5, .6)]);
/** Stłuczona tafla, cały rząd tafli naraz i sypiące się szkło. */
export const SZYBA = fx('window_burst', 5, .07, 2, .85, .96);
export const SZYBY = fx('windscreen_out', 5, .18, 3, .75, .84, true);
export const SZKLO_SYPIE = Object.freeze([fx('glass_fall_cabin', 5, .1, 1, .95, .95), fx('glass_fall_road', 5, .12, 1, .9, .92)]);
export const BRZMIENIA_BLACH = Object.freeze(lista);
/** Pętle: uciekające powietrze, wleczony kadłub, kadłub po gruncie. [nagranie, głośność, ton] */
export const PETLE_BLACH = Object.freeze({ syk: Object.freeze(['loop_steam', 1.5, .9]), wlecze: Object.freeze(['loop_drag', .42, .62]), grunt: Object.freeze(['loop_scrape_ground', .6, .55]) });
for (const [id] of Object.values(PETLE_BLACH)) nagrania.add(id);
export const NAGRANIA_BLACH = Object.freeze([...nagrania]);
const LIMIT = 14, SYKOW = 2, ZAMILKNIE = .4;

export function mikserBlach(audio, bufory, okno) {
  const M = mikserSalw(audio, bufory, BRZMIENIA_BLACH, LIMIT), stat = M.stat; stat.petle = 0; stat.blad = '';
  wczytajNagrania(audio, okno, NAGRANIA_BLACH, bufory).then((n) => { stat.wczytano = n; }).catch((e) => { stat.blad = String(e?.message ?? e); console.warn('[Zderzenia] Brak nagrań', e); });
  const petla = (rodzaj) => { const g = glos(audio, M.wejscie); g.rodzaj = rodzaj; g.moc = g.temat = 0; g.cisza = -1; g.tempo = 1; return g; };
  const petle = [petla('wlecze'), petla('grunt'), ...Array.from({ length: SYKOW }, () => petla('syk'))];

  /** Zgłoszenie pętli na tę klatkę: `i` 0 — wleczenie, 1 — grunt, 2… — syk. Bez zgłoszenia cichnie. */
  function trwa(i, x, y, z, moc, tempo = 1) { const g = petle[i]; if (!g || !(moc > 0)) return; g.x = x; g.y = y; g.z = z; g.moc = Math.min(1, moc); g.tempo = tempo; }
  function klatkaPetli(cam, t) {
    let gra = 0;
    for (const g of petle) {
      const [plik, poziom, ton] = PETLE_BLACH[g.rodzaj], b = bufory[plik + '_1'], moc = g.moc; g.moc = 0;
      if (moc > 0 && !g.zrodlo && b) { const s = g.zrodlo = audio.createBufferSource(); s.buffer = b; s.loop = true; s.playbackRate.value = ton * g.tempo; s.connect(g.wejscie); g.sila = 0; przestrzen(g, cam, t, true); s.start(t, gra * .37 * b.duration); }
      if (!g.zrodlo) continue;
      g.sila = moc * poziom; przestrzen(g, cam, t, false); g.zrodlo.playbackRate.setTargetAtTime(ton * g.tempo, t, .1); gra++;
      if (moc > 0) g.cisza = -1; else if (g.cisza < 0) g.cisza = t; else if (t - g.cisza > ZAMILKNIE) zgas(g, t);
    }
    stat.petle = gra;
  }
  function zgas(g, t) { if (!g.zrodlo) return; g.gain.setTargetAtTime(g.poziom = 0, t, .02); g.zrodlo.stop(t + .12); g.zrodlo = null; g.cisza = -1; }
  return {
    /** Jedno uderzenie w punkcie sceny: siła 0…1, `ton` — poprawka od wielkości okrętu. */
    dodaj: (b, x, y, z, ton, sila, cam) => M.dodaj(b, x, y, z, b.ton * ton, b.poziom * Math.min(1, sila), cam),
    trwa, klatka(cam) { klatkaPetli(cam, audio.currentTime); M.klatka(cam); },
    stop() { const t = audio.currentTime; M.stop(); for (const g of petle) { zgas(g, t); g.moc = 0; } }, glosnosc: M.glosnosc, stat
  };
}
