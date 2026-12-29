import { GLOSNOSC_GLOWNA_DOMYSLNA } from './dzwiekiLogika.js';
import { tlumienieSilnika } from './przestrzenSilnikow.js';
import { BRZMIENIA } from './brzmieniaDzial.js';
import { podlaczEcho } from './echo3d.js';

export const LIMIT_GLOSOW_DZIAL = 28;
const LIMIT_LADOWAN = 6;
const ODCHYLKA = [1, .978, 1.026, 1.011, .967, 1.032, .992, 1.02, .985, .954, 1.014];
const BLISKO = 1050 * 1050;

function odleglosc(x, y, z) { return x * x + y * y + z * z; }
// Artyleria niesie dalej od napędu, z tym samym końcem zasięgu 16 tys. j.
export function tlumienieSalwy(d) {
  const g = tlumienieSilnika(d);
  return Math.sqrt(g * Math.sqrt(g));
}

export function glos(audio, szyna) {
  const pan = audio.createStereoPanner(), gain = audio.createGain();
  pan.connect(gain).connect(szyna);
  return { pan: pan.pan, gain: gain.gain, wejscie: pan, zrodlo: null,
    x: 0, y: 0, z: 0, koniec: 0, sila: 0, ciezar: 0, poziom: 0, strona: 0, rozlegly: false,
    ladunek: null, okret: -1, wieza: -1 };
}

export function przestrzen(v, cam, t, start) {
  const p = cam.position, r = cam.prawo;
  const x = v.x - p.x, y = v.y - p.y, z = v.z - p.z, d = Math.sqrt(odleglosc(x, y, z));
  // Duży wybuch wypełnia szerszy kąt i niesie dalej. Ten sam kres zasięgu 16 tys. j.
  const poziom = v.sila * (v.rozlegly ? Math.sqrt(tlumienieSilnika(d)) : tlumienieSalwy(d));
  const skraj = v.rozlegly ? .55 : .88;
  const strona = Math.max(-skraj, Math.min(skraj, 1.25 * (x*r[0] + y*r[1] + z*r[2]) / Math.max(100, d)));
  if (start) {
    v.pan.cancelScheduledValues(t);
    v.gain.cancelScheduledValues(t);
    v.pan.setValueAtTime(strona, t);
    v.gain.setValueAtTime(poziom, t);
    v.poziom = poziom;
    v.strona = strona;
    return;
  }
  if (Math.abs(v.strona - strona) > .005) v.pan.setTargetAtTime(v.strona = strona, t, .025);
  if (Math.abs(v.poziom - poziom) > .001 || (!poziom && v.poziom)) {
    v.gain.setTargetAtTime(v.poziom = poziom, t, .028);
  }
}

function grupa(b) {
  return { b, x: 0, y: 0, z: 0, ton: 1, sila: 0, waga: 0, n: 0, od: -Infinity };
}

// Wspólny bezpiecznik szczytów, bez podbijania cichych odgłosów.
export function szynaDzial(audio) {
  const limit = audio.createWaveShaper(), glowna = audio.createGain();
  const krzywa = new Float32Array(1025);
  for (let i = 0; i < krzywa.length; i++) {
    const x = i / 512 - 1, a = Math.abs(x);
    krzywa[i] = a <= .65 ? x : Math.sign(x) * (.65 + .25 * Math.tanh((a - .65) * 4));
  }
  limit.curve = krzywa;
  limit.connect(glowna).connect(audio.destination);
  podlaczEcho(audio, glowna);
  return { limit, glowna };
}

export function mikserDzial(audio, bufory) {
  return mikserSalw(audio, bufory, BRZMIENIA, LIMIT_GLOSOW_DZIAL, true);
}

// Osobne pule i regulacja dla dział i wyrzutni. Pracujący silnik rakiety
// wchodzi na tę samą szynę co jej start i wybuch, przed ogranicznikiem.
export function mikserSalw(audio, bufory, brzmienia, limitGlosow, zLadowaniem = false) {
  const { limit, glowna } = szynaDzial(audio);
  const glosy = Array.from({ length: limitGlosow }, () => glos(audio, limit));
  const ladowania = zLadowaniem ? Array.from({ length: LIMIT_LADOWAN }, () => ({
    b: null, okret: -1, wieza: -1, u: 0, x: 0, y: 0, z: 0, sila: 0, waga: 0, gra: false
  })) : null;
  const grupy = brzmienia.flatMap(b => [grupa(b), grupa(b)]);
  const kolejka = new Array(grupy.length);
  const licz = Object.fromEntries(brzmienia.map(b => [b.id, 0]));
  const stat = { licz, wczytano: 0, gra: 0, maksimum: 0, pominiete: 0 };
  let n = 0, nLadowan = 0, laduje = false;

  // Dwa niezależne zgrupowania każdego dźwięku (np. ostrzał z obu stron).
  // Bardzo odległe salwy ustępują głośniejszym. Nie tworzymy źródła na lufę.
  function dodaj(b, x, y, z, ton, sila, cam) {
    const p = cam.position, d2 = odleglosc(x-p.x, y-p.y, z-p.z);
    if (!(d2 < 16000 * 16000)) return;
    const waga = sila * sila / Math.max(600 * 600, d2);
    const a = grupy[2*b.indeks], c = grupy[2*b.indeks+1];
    const da = odleglosc(x-a.x, y-a.y, z-a.z), dc = odleglosc(x-c.x, y-c.y, z-c.z);
    let g = da <= dc ? a : c;
    if (a.n && da <= BLISKO && !c.n) g = a;
    if (c.n && dc <= BLISKO && !a.n) g = c;
    if (Math.min(da, dc) > BLISKO) {
      if (a.n && c.n) {
        g = a.waga < c.waga ? a : c;
        if (waga <= g.waga) return;
        g.n = 0;
        // Miejsce zajęte w kolejce zostaje przypisane do tej grupy.
      } else {
        g = !a.n && !c.n ? (a.od <= c.od ? a : c) : a.n ? c : a;
        kolejka[n++] = g;
      }
      g.od = -Infinity;
    } else if (!g.n) kolejka[n++] = g;
    if (!g.n) g.sila = g.waga = 0;
    if (sila > g.sila) { g.sila = sila; g.ton = ton; }
    const k = waga / (g.waga + waga);
    g.x += (x - g.x)*k; g.y += (y - g.y)*k; g.z += (z - g.z)*k;
    g.waga += waga;
    g.n++;
  }

  function dostepny(t, ciezar) {
    let v = null, min = Infinity;
    for (let i = 0; i < glosy.length; i++) {
      const q = glosy[i];
      if (q.ladunek) continue;
      if (!q.zrodlo || q.koniec <= t) return q;
      if (q.ciezar > ciezar) continue;
      const priorytet = q.ciezar * q.poziom * Math.min(.42, q.koniec-t);
      if (priorytet < min) { v = q; min = priorytet; }
    }
    return v;
  }

  function graj(b, v, t, cam, x, y, z, sila, ton, u = 0) {
    const nr = licz[b.id], pliki = b.pliki;
    const bufor = bufory[pliki[nr % pliki.length]] || bufory[pliki[0]] || bufory[pliki[1]];
    if (!bufor || u >= 1) return false;
    if (v.zrodlo && v.koniec > t) v.zrodlo.stop(t);
    v.x = x; v.y = y; v.z = z; v.sila = sila; v.ciezar = b.ciezar;
    v.rozlegly = !!b.rozlegly;
    przestrzen(v, cam, t, true);
    const src = v.zrodlo = audio.createBufferSource();
    src.buffer = bufor;
    src.playbackRate.value = ton;
    src.connect(v.wejscie);
    src.start(t, u * bufor.duration);
    v.koniec = t + (1-u) * bufor.duration / ton;
    licz[b.id]++;
    return true;
  }

  function przerwij(v, t) {
    v.ladunek = null;
    if (!v.zrodlo) return;
    if (v.koniec > t) {
      v.gain.setTargetAtTime(0, t, .005);
      v.zrodlo.stop(t + .025);
    }
    v.zrodlo = null;
  }

  // Zgłaszane co klatkę. Przy tłoku zostaje sześć najlepiej słyszalnych
  // źródeł. Zajmują miejsca w tej samej puli co salwy tylko podczas ładowania.
  function laduj(b, cam, x, y, z, u, okret = -1, wieza = -1, sila = .74) {
    const p = cam.position, d2 = odleglosc(x-p.x, y-p.y, z-p.z);
    if (d2 >= 16000 * 16000 || u >= 1) return;
    const waga = sila * sila / Math.max(600 * 600, d2);
    let k = nLadowan;
    if (k === ladowania.length) {
      k = 0;
      for (let i = 1; i < nLadowan; i++) if (ladowania[i].waga < ladowania[k].waga) k = i;
      if (waga <= ladowania[k].waga) return;
    } else nLadowan++;
    const a = ladowania[k];
    a.b = b; a.okret = okret; a.wieza = wieza; a.u = u; a.gra = false;
    a.x = x; a.y = y; a.z = z; a.sila = sila; a.waga = waga;
  }

  function odswiezLadowania(cam, t) {
    // Kolejność okrętów w migawce może się zmienić. Kluczem są id okrętu
    // i numer wieży, więc anulowanie jednej nie przerywa sąsiedniej.
    for (let i = 0; i < glosy.length; i++) {
      const v = glosy[i];
      if (!v.ladunek) continue;
      let gra = false;
      for (let j = 0; j < nLadowan; j++) {
        const a = ladowania[j];
        if (v.ladunek !== a.b || v.okret !== a.okret || v.wieza !== a.wieza) continue;
        v.x = a.x; v.y = a.y; v.z = a.z;
        a.gra = gra = true;
        break;
      }
      if (!gra) przerwij(v, t);
    }
    for (let i = 0; i < nLadowan; i++) {
      const a = ladowania[i];
      if (a.gra) continue;
      const v = dostepny(t, a.b.ciezar);
      if (!v || !graj(a.b, v, t, cam, a.x, a.y, a.z, a.sila, 1, a.u)) continue;
      v.ladunek = a.b; v.okret = a.okret; v.wieza = a.wieza;
    }
    laduje = nLadowan > 0;
    nLadowan = 0;
  }

  function klatka(cam) {
    if (!stat.gra && !n && !nLadowan && !laduje) return;
    const t = audio.currentTime;
    if (nLadowan || laduje) odswiezLadowania(cam, t);
    let gra = 0;
    for (let i = 0; i < glosy.length; i++) {
      const v = glosy[i];
      if (!v.zrodlo) continue;
      if (v.koniec <= t) { v.zrodlo = null; continue; }
      przestrzen(v, cam, t, false);
      gra++;
    }
    for (let i = 0; i < n; i++) {
      const g = kolejka[i], b = g.b, ile = g.n;
      g.n = 0;
      if (t < g.od) continue;
      const v = dostepny(t, b.ciezar);
      if (!v) { stat.pominiete++; continue; }
      const wolny = !v.zrodlo;
      // W nagraniach zsynchronizowanych z błyskiem nie zmieniamy długości.
      const ton = b.stalyTon ? g.ton : g.ton * ODCHYLKA[licz[b.id] % ODCHYLKA.length];
      // Nawet 24 lufy dodają najwyżej 2 dB.
      const sila = g.sila * (1 + Math.min(.26, .075 * (ile-1)));
      if (graj(b, v, t, cam, g.x, g.y, g.z, sila, ton)) {
        g.od = t + b.odstep;
        if (wolny) gra++;
      }
    }
    n = 0;
    stat.gra = gra;
    stat.maksimum = Math.max(stat.maksimum, gra);
  }

  function stop() {
    const t = audio.currentTime;
    for (let i = 0; i < glosy.length; i++) przerwij(glosy[i], t);
    for (let i = 0; i < grupy.length; i++) { grupy[i].n = 0; grupy[i].od = -Infinity; }
    stat.gra = n = 0;
    laduje = false;
    nLadowan = 0;
  }
  function glosnosc(v) {
    glowna.gain.setTargetAtTime(v * GLOSNOSC_GLOWNA_DOMYSLNA, audio.currentTime, .02);
  }
  return { dodaj, klatka, laduj, stop, glosnosc, stat, wejscie: limit };
}
