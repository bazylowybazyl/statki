// Jedna pętla na grupę silników gracza. Dysze na tej samej burcie nie mnożą głośności.
import { GLOSNOSC_GLOWNA_DOMYSLNA } from './dzwiekiLogika.js';
import { przestrzenSilnikow, WYGASZANIE_MAIN } from './przestrzenSilnikow.js';
import { podlaczEcho } from './echo3d.js';
import { POWER_STARTUP, POWER_SHUTDOWN, shipPowerLook } from '../game/shipPower.js';
import { ENGINE_IGNITION, ENGINE_SHUTDOWN, ENGINE_IGNITION_TUNE, enginePlumeScale } from '../game/engineIgnition.js';

export const PLIKI_SILNIKOW = [
  'main', 'dopalacz', 'bok', 'gora', 'dol', 'zaplon', 'zawor', 'wznos', 'zejscie',
  'reaktor', 'jalowy', 'wlaczenie', 'wylaczenie', 'zaplonMain', 'gaszenieMain'
];

export function odtwarzaczSilnikow(audio, bufory) {
  const szyna = audio.createGain();
  szyna.connect(audio.destination);
  podlaczEcho(audio, szyna);
  const pole = przestrzenSilnikow(audio, szyna);
  function grupa(kanal, plik, zaplon, ton = 1, start = 0) {
    const wyjscie = kanal.wejscie;
    return { plik, zaplon, ton, start, wyjscie, poziom: null, petla: null, impuls: null,
      glos: 0, tempo: 0, ostatniZaplon: -1 };
  }
  const main = grupa(pole.main, 'main', 'zaplon'), dopalacz = grupa(pole.main, 'dopalacz');
  const lewa = grupa(pole.lewa, 'bok', 'zawor', 1.02), prawa = grupa(pole.prawa, 'bok', 'zawor', 0.98, 1.83);
  const gora = grupa(pole.gora, 'gora', 'wznos'), dol = grupa(pole.dol, 'dol', 'zejscie');
  const hamulec = grupa(pole.hamulec, 'bok', 'zawor', 0.77, 3.2);
  const rdzen = grupa(pole.reaktor, 'reaktor'), jalowy = grupa(pole.main, 'jalowy');
  const grupy = [main, dopalacz, lewa, prawa, gora, dol, hamulec, rdzen, jalowy];
  const zasilanie = { wyjscie: pole.reaktor.wejscie, plik: null, serial: -1, impuls: null };
  const komory = { wyjscie: pole.main.wejscie, plik: null, serial: -1, impuls: null };
  const swiatla = shipPowerLook();
  let pierwszy = false, glosnosc = 1;
  szyna.gain.value = GLOSNOSC_GLOWNA_DOMYSLNA;

  function uruchom(g, t, tempo, glos) {
    const z = audio.createBufferSource();
    z.buffer = bufory[g.plik];
    z.loop = true;
    z.playbackRate.value = tempo;
    // Osobny gain pozwala dokończyć wygaszanie po szybkim ponownym naciśnięciu.
    const poziom = audio.createGain();
    poziom.gain.value = 0;
    z.connect(poziom).connect(g.wyjscie);
    z.onended = () => { z.disconnect(); poziom.disconnect(); };
    g.poziom = poziom.gain;
    z.start(t, g.start);
    g.petla = z;
    g.tempo = tempo;
    if (!g.zaplon || pierwszy || t - g.ostatniZaplon < 0.4) return;
    g.ostatniZaplon = t;
    zagraj(g, t, g.zaplon, 0, glos, g.ton);
  }

  function zagraj(g, t, plik, od, glos, ton) {
    const impuls = audio.createBufferSource(), gain = audio.createGain();
    impuls.buffer = bufory[plik];
    impuls.playbackRate.value = ton;
    if (od > 0) {
      gain.gain.value = 0;
      gain.gain.setTargetAtTime(glos, t, 0.004);
    } else gain.gain.value = glos;
    impuls.connect(gain).connect(g.wyjscie);
    impuls.onended = () => {
      impuls.disconnect(); gain.disconnect();
      if (g.impuls?.z === impuls) g.impuls = null;
    };
    impuls.start(t, od);
    g.impuls = { z: impuls, gain: gain.gain };
  }

  function wygas(g, t, czas) {
    if (g.petla) {
      g.poziom.setTargetAtTime(0, t, czas / 6);
      g.petla.stop(t + czas);
      g.petla = null;
      g.poziom = null;
      g.glos = 0;
    }
    przerwij(g, t);
  }

  function przerwij(g, t) {
    if (g.impuls) {
      g.impuls.gain.setTargetAtTime(0, t, 0.012);
      g.impuls.z.stop(t + 0.06);
      g.impuls = null;
    }
  }

  // Jeden montaż na przejście. Po pauzie, zmianie kierunku lub gorącym starcie
  // wchodzimy w środek nagrania według tego samego zegara co lampy, dym i płomień.
  function sekwencja(g, t, stan, plik, od) {
    if (plik === g.plik && (!plik || stan.serial === g.serial)) return;
    przerwij(g, t);
    g.plik = plik;
    if (!plik) return;
    g.serial = stan.serial;
    if (od < bufory[plik].duration) zagraj(g, t, plik, od, 1, 1);
  }

  function pracaOkretu(ok, t, ciag) {
    const p = ok.shipPower, e = ok.engineIgn;
    const wl = p?.state === POWER_STARTUP, wyl = p?.state === POWER_SHUTDOWN;
    const zaplon = e?.state === ENGINE_IGNITION, gaszenie = e?.state === ENGINE_SHUTDOWN;
    const sprawnosc = ok.wnStan?.ciag ?? 1;
    const od = (e?.t ?? 0) + (e?.hot ? ENGINE_IGNITION_TUNE.smokeTime : 0);
    sekwencja(zasilanie, t, p, wl ? 'wlaczenie' : wyl ? 'wylaczenie' : null, p?.t);
    sekwencja(komory, t, e, !sprawnosc ? null : zaplon ? 'zaplonMain' : gaszenie ? 'gaszenieMain' : null, od);
    if (zaplon) main.ostatniZaplon = t; // Przejęcie ciągu przez W bez drugiego uderzenia.
    const reaktor = p ? shipPowerLook(p.state, p.t, swiatla).reactor : 0;
    steruj(rdzen, t, reaktor);
    steruj(jalowy, t, e ? enginePlumeScale(ok) * sprawnosc * (1 - 0.8 * ciag) : 0);
  }

  function steruj(g, t, glos, tempo = g.ton, zaplon = 1) {
    if (glos <= 0) {
      if (!g.petla) return;
      // Po zamknięciu dopływu spada ciśnienie strugi. Przy pauzie i przejściu w warp gasimy ją od razu.
      if (g === main || g === dopalacz) {
        g.petla.playbackRate.setTargetAtTime(g.tempo * 0.63, t, 0.21);
        wygas(g, t, g === main ? WYGASZANIE_MAIN : 0.55);
      } else wygas(g, t, 0.19);
      return;
    }
    if (!g.petla) uruchom(g, t, tempo, zaplon);
    if (Math.abs(glos - g.glos) > 0.008) {
      g.poziom.setTargetAtTime(glos, t, g === main || g === rdzen || g === jalowy ? 0.11 : 0.048);
      g.glos = glos;
    }
    if (Math.abs(tempo - g.tempo) > 0.005) {
      g.petla.playbackRate.setTargetAtTime(tempo, t, 0.09);
      g.tempo = tempo;
    }
  }
  return {
    glosnosc(v) {
      glosnosc = v;
      if (!pierwszy) szyna.gain.setTargetAtTime(v * GLOSNOSC_GLOWNA_DOMYSLNA, audio.currentTime, 0.02);
    },
    stop() {
      const t = audio.currentTime;
      szyna.gain.setTargetAtTime(0, t, 0.008);
      for (let i = 0; i < grupy.length; i++) wygas(grupy[i], t, 0.04);
      przerwij(zasilanie, t);
      przerwij(komory, t);
      zasilanie.plik = komory.plik = null;
      pierwszy = true;
    },
    klatka(ster, dysze, widok, hiper = null) {
      const t = audio.currentTime;
      if (pierwszy) szyna.gain.setTargetAtTime(glosnosc * GLOSNOSC_GLOWNA_DOMYSLNA, t, 0.02);
      pole.klatka(t, ster, dysze, widok);
      const ciag = hiper ? hiper.gaz * (widok.okret.wnStan?.ciag ?? 1) : ster.glowny || 0;
      pracaOkretu(widok.okret, t, ciag);
      if (hiper) {
        // Ten sam ryk z rufy schodzi w bas. Prędkość podnosi ton, gaz steruje mocą.
        // Po korekcie prędkości wraca płomień bez ponownego uderzenia zapłonu.
        const ped = Math.sqrt(Math.min(1, hiper.speed / Math.max(1, hiper.vmax)));
        main.ostatniZaplon = t;
        steruj(main, t, ciag * (0.7 + 0.3 * ped), 0.54 + 0.3 * ped);
        steruj(dopalacz, t, ciag * (0.16 + 0.58 * ped), 0.58 + 0.36 * ped);
      } else {
        const rpm = ster.obroty || 0;
        steruj(main, t, ciag * (0.77 + 0.23 * rpm), 0.9 + 0.16 * rpm, ciag);
        steruj(dopalacz, t, ster.dopalacz ? ciag * 0.9 : 0);
      }
      steruj(hamulec, t, (ster.hamowanie || 0) * 0.75, hamulec.ton, 0.55);
      const l = pole.lewa.moc, p = pole.prawa.moc;
      const bok = 1 / Math.sqrt(Math.max(1, l + p));
      // W chwili otwarcia wygładzony ster dopiero rośnie. Impuls zaworu zależy od zadanej mocy.
      const zawor = 0.78 * Math.sqrt(Math.max(Math.abs(ster.bok || 0), Math.abs(ster.obrot || 0)) / (l && p ? 2 : 1));
      const pion = 0.74 * Math.sqrt(Math.abs(ster.pion || 0));
      steruj(lewa, t, l * bok, lewa.ton, zawor);
      steruj(prawa, t, p * bok, prawa.ton, zawor);
      steruj(gora, t, pole.gora.moc, 1, pion);
      steruj(dol, t, pole.dol.moc, 1, pion);
      pierwszy = false;
    }
  };
}
