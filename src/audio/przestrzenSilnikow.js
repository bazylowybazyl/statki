// Jedno wyjście stereo na grupę dysz, niezależnie od liczby pracujących silników.
import { POZA_FLOAT } from '../okrety-szkielet/plyty/mocowania.js';
import { ENGINE_OFF } from '../game/engineIgnition.js';
import { POWER_OFF } from '../game/shipPower.js';

export const WYGASZANIE_MAIN = 1.12;

// Skala świata gry. W zbliżeniu zachowujemy miks, dalej podwojenie dystansu daje −6 dB.
// Powyżej 8 tys. j. płynnie wyciszamy napęd do zera przy 16 tys. j.
export function tlumienieSilnika(d) {
  if (d <= 600) return 1;
  if (d >= 16000) return 0;
  const u = Math.max(0, (d - 8000) / 8000);
  return (600 / d) * (1 - u * u * (3 - 2 * u));
}

function kanal(audio, szyna) {
  const poziom = audio.createGain(), wejscie = audio.createStereoPanner();
  wejscie.connect(poziom).connect(szyna);
  poziom.gain.value = 0;
  return { wejscie, gain: poziom.gain, moc: 0, waga: 0, energia: 0, kierunek: 0,
    glos: 0, pan: 0, aktywny: false };
}

// Zmiany kamery wygładza zegar audio. Pierwszą pozycję ustawiamy od razu, również dla impulsu zapłonu.
function ustaw(k, t) {
  if (!k.waga) { k.aktywny = false; return; }
  const glos = Math.sqrt(k.energia / k.waga);
  const pan = k.energia ? k.kierunek / k.energia : 0;
  if (!k.aktywny) {
    k.gain.setValueAtTime(glos, t);
    k.wejscie.pan.setValueAtTime(pan, t);
    k.glos = glos; k.pan = pan; k.aktywny = true;
  } else {
    if (Math.abs(glos - k.glos) > 0.001 || (!glos && k.glos)) {
      k.gain.setTargetAtTime(glos, t, 0.035);
      k.glos = glos;
    }
    if (Math.abs(pan - k.pan) > 0.004) {
      k.wejscie.pan.setTargetAtTime(pan, t, 0.035);
      k.pan = pan;
    }
  }
}

export function przestrzenSilnikow(audio, szyna) {
  const main = kanal(audio, szyna), hamulec = kanal(audio, szyna);
  const lewa = kanal(audio, szyna), prawa = kanal(audio, szyna);
  const gora = kanal(audio, szyna), dol = kanal(audio, szyna);
  const reaktor = kanal(audio, szyna);
  const kanaly = [main, hamulec, lewa, prawa, gora, dol, reaktor];
  let ox, oy, oz, px, py, pz, poza;

  // Słuchacz i oś stereo kamery w ramie kadłuba. Odejmujemy początek fizyki przed obrotem,
  // tak jak przy rysowaniu dysz. Poza kamery obejmuje Alt, panoramowanie i kadr bitwy.
  function sluchacz(cam, rama, u) {
    const R = rama.R, p = cam.prawo;
    const x = cam.position.x - u.X - rama.pos[0], y = cam.position.y - u.Y - rama.pos[1], z = cam.position.z - rama.pos[2];
    ox = R[0] * x + R[3] * y + R[6] * z;
    oy = R[1] * x + R[4] * y + R[7] * z;
    oz = R[2] * x + R[5] * y + R[8] * z;
    px = R[0] * p[0] + R[3] * p[1] + R[6] * p[2];
    py = R[1] * p[0] + R[4] * p[1] + R[7] * p[2];
    pz = R[2] * p[0] + R[5] * p[1] + R[8] * p[2];
  }

  function dodaj(k, plyta, x, y, z, w) {
    if (plyta >= 0) {
      const b = plyta * POZA_FLOAT, P = poza;
      const mx = P[b] * x + P[b + 1] * y + P[b + 2] * z + P[b + 3];
      const my = P[b + 4] * x + P[b + 5] * y + P[b + 6] * z + P[b + 7];
      z = P[b + 8] * x + P[b + 9] * y + P[b + 10] * z + P[b + 11];
      x = mx; y = my;
    }
    x -= ox; y -= oy; z -= oz;
    const d = Math.sqrt(x * x + y * y + z * z), g = tlumienieSilnika(d);
    // Znormalizowana energia zachowuje poziom całej grupy. W panoramie przeważają bliższe dysze.
    const e = w * g * g;
    k.waga += w;
    k.energia += e;
    k.kierunek += e * Math.max(-0.88, Math.min(0.88, 1.25 * (x * px + y * py + z * pz) / Math.max(100, d)));
  }

  let koniecMain = 0;
  return {
    main, hamulec, lewa, prawa, gora, dol, reaktor,
    klatka(t, ster, dysze, widok) {
      for (let i = 0; i < kanaly.length; i++) {
        const k = kanaly[i];
        k.moc = k.waga = k.energia = k.kierunek = 0;
      }
      const { cam, rama, u, silniki: s, okret, rdzen } = widok;
      const stan = okret.stan.stan;
      poza = okret.stan.poza;
      sluchacz(cam, rama, u);
      if (rdzen && okret.shipPower?.state !== POWER_OFF) dodaj(reaktor, -1, rdzen.x, rdzen.y, rdzen.z, 1);
      if (ster.glowny) koniecMain = t + WYGASZANIE_MAIN;
      if (t < koniecMain || (okret.engineIgn && okret.engineIgn.state !== ENGINE_OFF)) {
        for (let i = 0; i < s.n; i++) {
          if (stan[s.o[i]] === 0) dodaj(main, s.o[i], s.x[i], s.y[i], s.z[i], s.w[i]);
        }
        if (!main.waga) dodaj(main, -1, okret.d.obrys.x0, 0, 0, 1);
      }
      if (ster.hamowanie) dodaj(hamulec, -1, okret.d.obrys.x1, 0, 0, 1);
      // Wygładzony ster zaworu nie ponawia zapłonu w rytmie pojedynczych impulsów strugi.
      if (dysze) for (let i = 0; i < dysze.lista.length; i++) {
        const d = dysze.lista[i];
        if (!d.wl || (d.plyta >= 0 && stan[d.plyta] !== 0)) continue;
        const k = d.grupa === 'dol' ? gora : d.grupa === 'gora' ? dol : d.d[1] > 0 ? lewa : prawa;
        k.moc = Math.max(k.moc, d.ster);
        dodaj(k, d.plyta, d.p[0], d.p[1], d.p[2], d.ster * d.ster);
      }
      for (let i = 0; i < kanaly.length; i++) ustaw(kanaly[i], t);
    }
  };
}
