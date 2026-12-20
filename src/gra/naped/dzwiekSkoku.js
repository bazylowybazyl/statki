// Cztery gotowe ścieżki stereo Atlasa. Montaż ma własne proporcje głośności i ciągłą pętlę FLAC.
// Ładowanie i wyjście są zsynchronizowane z WARP_DRIVE.chargeTime i WARP_EXIT.slow.
import { GLOSNOSC_GLOWNA_DOMYSLNA } from '../../audio/dzwiekiLogika.js';

export const FAZY_SKOKU = ['ladowanie', 'strzal', 'lot', 'wyjscie'];
export const WYBOR_SKOKU = {
  id: 'dzwiekSkoku', nazwa: 'Dźwięk skoku', krotko: 'warp',
  opis: 'Stal podkreśla pracę mechanizmów, Echo wydłuża pogłos pola. CapsLock lub 9 rozpoczyna i kończy skok.',
  opcje: [{ wartosc: 'stal', etykieta: 'Stal' }, { wartosc: 'echo', etykieta: 'Echo' }, { wartosc: 'cisza', etykieta: 'wyłączony' }],
  domyslna: 'echo', tryb: 'naZywo'
};

/** Reaguje na zmiany migawki, również przy TRAVEL TO. Nie planujemy strzału z góry, bo można anulować ładowanie. */
export function odtwarzaczSkoku(audio, bufory) {
  let stan = null;
  const glosy = new Map();
  function wygas(faza, czas) {
    const g = glosy.get(faza);
    if (!g) return;
    glosy.delete(faza);
    const teraz = audio.currentTime;
    g.gain.cancelAndHoldAtTime(teraz);
    g.gain.linearRampToValueAtTime(0, teraz + czas);
    g.zrodlo.stop(teraz + czas);
  }
  function graj(faza, od = 0) {
    const bufor = bufory[faza];
    if (od >= bufor.duration) return;
    const zrodlo = audio.createBufferSource(), poziom = audio.createGain();
    const gain = poziom.gain, teraz = audio.currentTime;
    zrodlo.buffer = bufor;
    zrodlo.loop = faza === 'lot';
    const max = GLOSNOSC_GLOWNA_DOMYSLNA;
    if (zrodlo.loop) {
      gain.setValueAtTime(0, teraz);
      gain.linearRampToValueAtTime(0.72 * max, teraz + 0.55);
      gain.linearRampToValueAtTime(max, teraz + 1.12);
    } else if (od > 0) {
      gain.setValueAtTime(0, teraz);
      gain.linearRampToValueAtTime(max, teraz + 0.005);
    } else gain.value = max;
    zrodlo.connect(poziom).connect(audio.destination);
    glosy.set(faza, { zrodlo, gain });
    zrodlo.onended = () => {
      if (glosy.get(faza)?.zrodlo === zrodlo) glosy.delete(faza);
      zrodlo.disconnect();
      poziom.disconnect();
    };
    zrodlo.start(teraz, od);
  }
  return {
    stop() {
      for (const faza of FAZY_SKOKU) wygas(faza, 0.035);
      stan = null;
    },
    klatka(warp) {
      const nowy = warp?.state;
      if (!nowy) { if (stan !== null) this.stop(); return; }
      if (stan === nowy) return;
      if (stan === 'charging') wygas('ladowanie', 0.018);
      if (nowy === 'charging') {
        wygas('wyjscie', 0.12);
        graj('ladowanie', warp.charge);
      } else if (nowy === 'active') {
        // Zmiana brzmienia, wznowienie lub dokończenie pobierania w locie — tylko pętla.
        if (stan !== null) graj('strzal');
        graj('lot');
      } else if (stan === 'active') {
        wygas('strzal', 0.115);
        wygas('lot', 0.32);
        if (warp.exitRamp) graj('wyjscie');
      }
      stan = nowy;
    }
  };
}
