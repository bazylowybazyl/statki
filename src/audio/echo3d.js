// ECHO MIEJSCA: ściany kanału ringu i grunt planety odbijają silniki, działa, zderzenia i mijane statki. Dwa odbicia z prawdziwej odległości
// (dwie ściany albo grunt) i pogłos stalowej hali. W próżni wejście jest odłączone i nic nie kosztuje.
// Pomysł „otoczenie odpowiada” za RallyBench (`src/audio/space.ts`), MIT, © 2026 @matthewabides. Odpowiedź hali liczy się tutaj, bez nagrania.
/** [j./s] umowna prędkość dźwięku w grze, wspólna z przelotem: dziesięć razy szybsza niż w powietrzu, bo i odległości, i prędkości są okrętowe. */
export const PREDKOSC_DZWIEKU = 3400;
export const ECHO = Object.freeze({
  /** [s] najdłuższe odbicie, długość i stała zaniku pogłosu hali */
  linia: 1.9, hala: 2.1, zanik: .42,
  /** głośność odbicia od ściany tuż obok; spada o połowę po tylu [j.] */
  odbicie: .5, polowa: 900,
  /** największa głośność pogłosu (przeglądarka sama ścisza splot o ok. 8 dB) */
  poglos: .85,
  /** [s] po tylu bez odbić wejście się odłącza, gdy ogon już wybrzmiał */
  odlacz: 4
});
const { min, max, exp, sin, PI } = Math;

/** Odpowiedź stalowej hali: rzadkie pierwsze odbicia, potem gęstniejący, coraz ciemniejszy ogon. Powtarzalna z ziarna, 0…1. */
export function odpowiedzHali(sr, ziarno) {
  const n = Math.round(sr * ECHO.hala), d = new Float32Array(n); let s = ziarno >>> 0, y = 0, szczyt = 0;
  const los = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 2147483648 - 1; };
  for (let i = 0; i < n; i++) {
    const t = i / sr, gest = min(1, t / .16), a = .75 * exp(-t / .5) + .06;      // coraz mniej wysokich tonów
    y += ((los() * (gest + (los() > .985 ? 1.6 * (1 - gest) : 0))) - y) * a;
    d[i] = y * exp(-t / ECHO.zanik) * min(1, t / .004) * (1 - i / n);
  }
  for (let i = 0; i < n; i++) szczyt = max(szczyt, Math.abs(d[i]));
  for (let i = 0; i < n; i++) d[i] /= szczyt;
  return d;
}

const echa = new WeakMap();
/** Echo kontekstu, jedno na stronę. Kontekst bez splotu (atrapy testów) → null. */
export function echoKontekstu(audio) {
  if (!audio?.createConvolver || !audio.createDelay) return null;
  let e = echa.get(audio); if (!e) echa.set(audio, e = zbuduj(audio)); return e;
}
/** Podpina szynę dźwięku do echa. Szyna gra dalej tak samo prosto na wyjście. */
export function podlaczEcho(audio, szyna) { const e = echoKontekstu(audio); if (e) szyna.connect(e.wejscie); return szyna; }

function zbuduj(audio) {
  const wejscie = audio.createGain(), dol = audio.createBiquadFilter(), wyjscie = audio.createGain(), stat = { czynne: false, a: 0, b: 0, hala: 0 };
  dol.type = 'highpass'; dol.frequency.value = 110; wyjscie.connect(audio.destination);
  const odbicie = () => {
    const linia = audio.createDelay(ECHO.linia + .1), barwa = audio.createBiquadFilter(), g = audio.createGain(), pan = audio.createStereoPanner();
    barwa.type = 'lowpass'; barwa.frequency.value = 2200; g.gain.value = 0; dol.connect(linia); linia.connect(barwa); barwa.connect(g); g.connect(pan); pan.connect(wyjscie); return { linia, barwa, g, pan, nowe: true };
  };
  const A = odbicie(), B = odbicie(), splot = audio.createConvolver(), halaG = audio.createGain(), ir = audio.createBuffer(2, Math.round(audio.sampleRate * ECHO.hala), audio.sampleRate);
  for (let k = 0; k < 2; k++) ir.getChannelData(k).set(odpowiedzHali(audio.sampleRate, 7919 + 104729 * k));
  splot.buffer = ir; halaG.gain.value = 0; dol.connect(splot); splot.connect(halaG); halaG.connect(wyjscie);
  let cisza = -1, ostatnio = -1;

  function ustawOdbicie(o, droga, sila, strona, t) {
    const g = sila * ECHO.odbicie * ECHO.polowa / (ECHO.polowa + droga), d = min(ECHO.linia, max(.004, 2 * droga / PREDKOSC_DZWIEKU));
    // z ciszy odległość wskakuje od razu, potem jedzie płynnie: zmiana w biegu to prawdziwa zmiana tonu odbicia
    if (o.nowe && g > 0) { o.linia.delayTime.cancelScheduledValues(t); o.linia.delayTime.setValueAtTime(d, t); o.nowe = false; } else if (g > 0) o.linia.delayTime.setTargetAtTime(d, t, .35);
    if (!(g > 0)) o.nowe = true;
    o.barwa.frequency.setTargetAtTime(3800 / (1 + droga / 700), t, .1); o.g.gain.setTargetAtTime(g, t, .09); o.pan.pan.setTargetAtTime(strona, t, .1); return g;
  }
  return {
    wejscie, stat,
    /** `m` z `miejsceEcha`: { a, b — odległości [j.], silaA, silaB, stronaA, stronaB, hala 0…1 } albo null (próżnia, wyłączone). */
    ustaw(m) {
      const t = audio.currentTime, gra = !!m && (m.silaA > .004 || m.silaB > .004 || m.hala > .004); if (gra === stat.czynne && gra && t - ostatnio < .03) return; ostatnio = t;
      if (gra && !stat.czynne) { wejscie.connect(dol); stat.czynne = true; }
      if (gra) cisza = -1; else if (!stat.czynne) return; else if (cisza < 0) cisza = t; else if (t - cisza > ECHO.odlacz) { wejscie.disconnect(); stat.czynne = false; cisza = -1; return; }
      stat.a = ustawOdbicie(A, gra ? m.a : 0, gra ? m.silaA : 0, gra ? m.stronaA : 0, t); stat.b = ustawOdbicie(B, gra ? m.b : 0, gra ? m.silaB : 0, gra ? m.stronaB : 0, t);
      halaG.gain.setTargetAtTime(stat.hala = gra ? m.hala * ECHO.poglos : 0, t, .15);
    },
    /** Pauza i zgaszony dźwięk: ogon urywa się razem z resztą. */
    ucisz(cicho) { wyjscie.gain.setTargetAtTime(cicho ? 0 : 1, audio.currentTime, .03); }
  };
}

const pas = (od, pol, zapas) => { const t = max(0, min(1, (pol + zapas - Math.abs(od)) / zapas)); return t * t * (3 - 2 * t); };
/**
 * Co odbija dźwięk w miejscu okrętu (czyste). `we`: x, y, z sceny, `prawo` kamery, `ring` { x, y — środek, r — oś kanału, polowa, dno, strop, krok, wKanale 0…1, ciasno 0…1 }
 * albo null, `nad` [j.] nad gruntem albo NaN, `powietrze` — gęstość przy gruncie. Pisze do `out`, zwraca `out` albo null.
 */
export function miejsceEcha(we, out) {
  const R = we.ring; out.a = out.b = out.silaA = out.silaB = out.stronaA = out.stronaB = out.hala = 0;
  if (R && R.wKanale > .01) {
    const dx = we.x - R.x, dy = we.y - R.y, d = Math.sqrt(dx * dx + dy * dy) || 1, bok = d - R.r, sila = R.wKanale * pas(we.z - (R.strop + R.dno) / 2, (R.strop - R.dno) / 2, 900), strona = .8 * (we.prawo[0] * dx + we.prawo[1] * dy) / d;
    // żebra kanału uciekają za burtą: odbicie faluje z drogą, z każdej strony inaczej
    const luk = Math.atan2(dy, dx) * R.r / R.krok * 3 * 2 * PI;
    out.a = max(20, R.polowa - bok); out.b = max(20, R.polowa + bok); out.silaA = sila * (.78 + .22 * sin(luk)); out.silaB = sila * (.78 + .22 * sin(luk + 2.1)); out.stronaA = strona; out.stronaB = -strona;
    out.hala = sila * (.55 + .45 * R.ciasno);
  }
  if (we.powietrze > 0 && we.nad >= 0 && we.nad < 2600 && !(out.silaA > .2)) {
    const sila = (1 - we.nad / 2600) * min(1, we.powietrze); out.a = we.nad; out.silaA = sila; out.stronaA = -.25; out.b = we.nad * 1.31 + 60; out.silaB = .6 * sila; out.stronaB = .3;
  }
  return out.silaA > 0 || out.silaB > 0 || out.hala > 0 ? out : null;
}
