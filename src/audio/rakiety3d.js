import { mikserSalw, tlumienieSalwy } from './dziala3d.js';
import { BRZMIENIA_RAKIET, SILNIKI_RAKIET } from './brzmieniaRakiet.js';

export const LIMIT_IMPULSOW_RAKIET = 16;

function kanal(audio, szyna) {
  const pan = audio.createStereoPanner(), gain = audio.createGain();
  pan.connect(gain).connect(szyna);
  gain.gain.value = 0;
  return { pan: pan.pan, gain: gain.gain, wejscie: pan, src: null,
    energia: 0, kierunek: 0, wysokosc: 0, poziom: 0, strona: 0, ton: 1 };
}

function dolicz(k, e, pan, ton) {
  k.energia += e;
  k.kierunek += e * pan;
  k.wysokosc += e * ton;
}

function wycisz(k, t) {
  k.energia = k.kierunek = k.wysokosc = 0;
  if (!k.src) return;
  k.gain.setTargetAtTime(0, t, .009);
  k.src.stop(t + .05);
  k.src = null;
  k.poziom = 0;
}

// Zmiana liczby rakiet ani zamiana miejsc w puli fizyki nie restartuje dźwięku.
// Dwie różne fazy pętli pozwalają słyszeć przeciwne kierunki przelotu.
function ustaw(audio, k, bufor, t, skala, faza) {
  const e = k.energia;
  if (!e || !bufor) { wycisz(k, t); return 0; }
  const poziom = Math.sqrt(e) * skala, pan = k.kierunek / e, ton = k.wysokosc / e;
  if (!k.src) {
    const src = k.src = audio.createBufferSource();
    src.buffer = bufor;
    src.loop = true;
    src.playbackRate.value = k.ton = ton;
    k.pan.setValueAtTime(k.strona = pan, t);
    src.connect(k.wejscie);
    src.start(t, bufor.duration * faza);
  } else {
    if (Math.abs(k.strona - pan) > .005) k.pan.setTargetAtTime(k.strona = pan, t, .023);
    if (Math.abs(k.ton - ton) > .003) k.src.playbackRate.setTargetAtTime(k.ton = ton, t, .042);
  }
  if (Math.abs(k.poziom - poziom) > .001) k.gain.setTargetAtTime(k.poziom = poziom, t, .018);
  k.energia = k.kierunek = k.wysokosc = 0;
  return 1;
}

export function mikserRakiet(audio, bufory) {
  return mikserLotu(audio, bufory, BRZMIENIA_RAKIET, LIMIT_IMPULSOW_RAKIET, SILNIKI_RAKIET, 'rakiety');
}

// Rakiety i bomby mają niezależne szyny, pule głosów oraz zestawy pętli.
export function mikserLotu(audio, bufory, brzmienia, limit, silniki, licznik) {
  const salwy = mikserSalw(audio, bufory, brzmienia, limit);
  const grupy = silniki.map(id => ({
    id, max: 0, lewy: kanal(audio, salwy.wejscie), prawy: kanal(audio, salwy.wejscie)
  }));
  const stat = salwy.stat;
  stat.silniki = stat.maxSilnikow = stat[licznik] = 0;
  let ile = 0;

  // Współrzędne dyszy względem oka kamery. Prędkość radialna zmienia
  // wysokość dźwięku przy mijaniu kamery, zoom nie rozstraja silnika.
  function silnik(p, x, y, z, vx, vy, vz, odZaplonu, prawo, moc = 1) {
    const d2 = x*x + y*y + z*z;
    if (odZaplonu <= 0 || !(d2 < 16000 * 16000)) return;
    const d = Math.sqrt(d2), inv = 1 / Math.max(100, d);
    const pan = Math.max(-.88, Math.min(.88, 1.25 * (x*prawo[0] + y*prawo[1] + z*prawo[2]) * inv));
    const radialna = (x*vx + y*vy + z*vz) * inv / p.predkosc;
    const ton = p.ton * (1 - .13 * Math.max(-1.3, Math.min(1.3, radialna)) - .11 * Math.max(0, 1 - odZaplonu/.55));
    const sila = p.sila * moc * tlumienieSalwy(d) * Math.min(1, odZaplonu/.08);
    if (sila < .003) return;
    const e = sila * sila, g = grupy[p.silnik];
    g.max = Math.max(g.max, e);
    const prawa = Math.min(1, Math.max(0, .5 + pan * 1.25));
    dolicz(g.lewy, e * (1 - prawa), pan, ton);
    dolicz(g.prawy, e * prawa, pan, ton);
    ile++;
  }

  function klatka(cam) {
    salwy.klatka(cam);
    if (!ile && !stat.silniki) return;
    let aktywne = 0;
    const t = audio.currentTime;
    for (let i = 0; i < grupy.length; i++) {
      const g = grupy[i], suma = g.lewy.energia + g.prawy.energia;
      if (!suma && !g.lewy.src && !g.prawy.src) continue;
      // Energia dzieli się pomiędzy kanały. Głośność całej salwy jest
      // ograniczona względem najbliższej słyszalnej rakiety z tej rodziny.
      const skala = suma > 0 ? Math.sqrt(g.max / suma) * (.66 + Math.min(.31, .06 * (suma/g.max - 1))) : 0;
      aktywne += ustaw(audio, g.lewy, bufory[g.id], t, skala, .08);
      aktywne += ustaw(audio, g.prawy, bufory[g.id], t, skala, .59);
      g.max = 0;
    }
    stat[licznik] = ile;
    stat.silniki = aktywne;
    stat.maxSilnikow = Math.max(stat.maxSilnikow, aktywne);
    ile = 0;
  }
  function stop() {
    salwy.stop();
    const t = audio.currentTime;
    for (let i = 0; i < grupy.length; i++) {
      grupy[i].max = 0;
      wycisz(grupy[i].lewy, t);
      wycisz(grupy[i].prawy, t);
    }
    stat.silniki = stat[licznik] = ile = 0;
  }
  return { dodaj: salwy.dodaj, glosnosc: salwy.glosnosc, silnik, klatka, stop, stat };
}
