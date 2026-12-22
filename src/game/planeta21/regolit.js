// Grunt ciała bez powietrza i cieczy (Merkury, Luna). Kształty od kilku kilometrów wzwyż pochodzą z pomiaru
// wysokości, drobniejsze to pofałdowany regolit i kratery, których pomiar nie rozdziela. Ich siłę wyznacza
// zmierzone nachylenie: bazaltowe morza są gładkie i młode, wyżyny strome i pokryte kraterami aż po brzegi.
// Kraterów jest dużo tylko tam, gdzie stroma jest też cała okolica. Sama ściana młodego krateru na równinie ich nie ma.
// Ten sam wzór liczy karta (`dema/planeta-seamless/regolitTSL.js`), więc zmiana tutaj to zmiana tam.
import { sharedTypedArray } from '../sharedTyped.js';
import { AMPLITUDY, OSIE, SKALE, TAU, fract, kierunek, mix, smooth, stok, szum3D } from './pole.js';
import { SZCZEGOL_KRATERU, oktawaKraterow } from './kratery.js';
import { faldaLawy, jezoryLawy, profilKopuly } from './lawa.js';
import { RAZY, odkodujRzezbe, wysokoscRzezby } from './rzezbaPomiaru.js';

// Bajt nachylenia v: tangens = NACHYLENIE · (v / 255)². Gęsto przy równinach, gdzie zmiana najbardziej się liczy.
export const NACHYLENIE = 0.5;

/** Wszystko, od czego zależą shadery ciała bez powietrza: wymiary, cechy i profil, bez danych. */
export const opisRegolitu = ({ R, szczyt }, profil, w = 2048) => ({ w, h: w / 2, R, szczyt, profil,
  fale: SKALE.map((_, i) => udzialFali(profil.regolit.fale, i)) });

/**
 * Plik z `scripts/planety/siatka-lotu.py` po rozpakowaniu → pole dla kamery, fizyki i obrazu. Na komórkę pola
 * przypada bajt nachylenia i RAZY × RAZY współczynników wysokości, więc wymiary wynikają z długości (gra: 2048 × 1024).
 */
export function poleRegolitu(bufor, cialo, profil) {
  const n = bufor.byteLength / (1 + 2 * RAZY * RAZY), w = Math.sqrt(2 * n), h = w / 2;
  if (!Number.isInteger(Math.log2(w))) throw new Error('Niepełne dane powierzchni');
  const stoki = sharedTypedArray(Uint8Array, 2 * n), tu = new Uint8Array(bufor, 0, n), okolica = srednia(tu, w, h, OKOLICA);
  for (let i = 0; i < n; i++) { stoki[2 * i] = tu[i]; stoki[2 * i + 1] = okolica[i]; }
  return { ...opisRegolitu(cialo, profil, w), stoki, rzezba: odkodujRzezbe(bufor, n, RAZY * w, RAZY * h), noise: szum3D(21) };
}

/** Udział amplitudy oktawy `i` na równinie i wyżynie. Drobny grunt jest wszędzie podobnie nierówny. */
export function udzialFali({ rownina, wyzyna, drobne }, i) {
  const d = smooth(5, 11, i);
  return [mix(rownina, drobne, d), mix(wyzyna, drobne, d)];
}

// Dwa przejścia średniej kroczącej o promieniu `r` komórek na południku. Wzdłuż równoleżnika więcej, bo komórki są tam węższe.
const OKOLICA = 8;
function srednia(z, w, h, r) {
  const a = Float32Array.from(z), b = new Float32Array(z.length);
  const kolumny = new Float64Array(w);
  for (let nr = 0; nr < 2; nr++) {
    for (let y = 0; y < h; y++) {
      const rz = y * w, rx = Math.min(w / 4, Math.round(r / Math.max(0.03, Math.cos(Math.PI * ((y + 0.5) / h - 0.5)))));
      let s = 0;
      for (let x = -rx; x <= rx; x++) s += a[rz + (x & (w - 1))];
      for (let x = 0; x < w; x++) {
        b[rz + x] = s / (2 * rx + 1);
        s += a[rz + ((x + rx + 1) & (w - 1))] - a[rz + ((x - rx) & (w - 1))];
      }
    }
    kolumny.fill(0);
    const wiersz = y => Math.min(h - 1, Math.max(0, y)) * w;
    for (let y = -r; y <= r; y++) for (let x = 0; x < w; x++) kolumny[x] += b[wiersz(y) + x];
    for (let y = 0; y < h; y++) for (let x = 0, q = y * w, dalej = wiersz(y + r + 1), za = wiersz(y - r); x < w; x++, q++) {
      a[q] = kolumny[x] / (2 * r + 1);
      kolumny[x] += b[dalej + x] - b[za + x];
    }
  }
  return Uint8Array.from(a, v => Math.round(v));
}

// Średnie nachylenie zmierzonego terenu (tangens) w komórkach pola: `ktore` 0 na miejscu, 1 w okolicy.
function nachylenie({ stoki, w, h }, x, y, ktore) {
  const i = Math.floor(x), j = Math.floor(y), a = i & (w - 1), b = (i + 1) & (w - 1);
  const c = Math.min(h - 1, Math.max(0, j)) * w, d = Math.min(h - 1, Math.max(0, j + 1)) * w;
  const t = q => NACHYLENIE * (stoki[2 * q + ktore] / 255) ** 2;
  return mix(mix(t(c + a), t(c + b), x - i), mix(t(d + a), t(d + b), x - i), y - j);
}

/** Odpowiednik `probka` z `pole.js`. Pola wody, lodu i roślin mają wartości „nie ma tego tutaj”. */
export function probkaRegolitu(p, lon, lat, out = {}, skala = 0) {
  const { prog, fale, kratery, lawa } = p.profil.regolit;
  const x = fract(lon / TAU) * p.w - 0.5, y = (lat / Math.PI + 0.5) * p.h - 0.5, r = Math.cos(lat) * p.R;
  out.x = -Math.cos(lon) * r;
  out.y = Math.sin(lat) * p.R;
  out.z = Math.sin(lon) * r;
  out[0] = wysokoscRzezby(p.rzezba, x, y);
  out[1] = out[2] = 0;
  out[3] = nachylenie(p, x, y, 0);
  const wyzyna = smooth(prog[0], prog[1], out[3]), stara = smooth(prog[0], prog[1], Math.min(out[3], nachylenie(p, x, y, 1)));
  let suma = 0, drobne = 0, pole = 0;
  for (let i = fale.od; i <= fale.do; i++) {
    const l = SKALE[i], os = OSIE[i], t = 2 * (out.x * os[0] + out.y * os[1] + out.z * os[2]);
    let n = stok(p.noise, (out.x - t * os[0]) / l, (out.y - t * os[1]) / l, (out.z - t * os[2]) / l);
    if (lawa) {
      for (const [k, waga] of lawa.wagi) if (k === i) pole += waga * n;
      for (const [k, udzial] of lawa.faldy) if (k === i) n = faldaLawy(n, udzial * wyzyna);
    }
    const [naRowninie, naWyzynie] = p.fale[i], f = mix(naRowninie, naWyzynie, wyzyna) * AMPLITUDY[i] * kierunek(i) * n;
    suma += f;
    if (skala > 0) drobne += f * (1 - smooth(skala, 4 * skala, l));
  }
  out.kratery = 0;
  for (let k = 0; k < kratery.length; k++) {
    const i = kratery[k][0], K = mix(kratery[k][1], kratery[k][2], stara);
    if (K <= 0) continue;
    const l = SKALE[i], z = l * oktawaKraterow(p.noise, p.R, i, K, out, kratery[k][3], kratery[k][4]);
    out.kratery += z;
    if (skala > 0) drobne += z * (1 - smooth(skala, 4 * skala, l * SZCZEGOL_KRATERU));
  }
  if (lawa) {
    out.lawa = pole;
    const jezory = jezoryLawy(lawa, pole) * (1 - wyzyna);
    suma += jezory;
    if (skala > 0) drobne += jezory * smooth(120, 900, skala);
    for (const [i, naRowninie, naWyzynie, odmiana] of lawa.kopuly) {
      const K = mix(naRowninie, naWyzynie, wyzyna);
      if (K <= 0) continue;
      const l = SKALE[i], z = l * oktawaKraterow(p.noise, p.R, i, K, out, 1, odmiana, profilKopuly);
      suma += z;
      if (skala > 0) drobne += z * (1 - smooth(skala, 4 * skala, l * SZCZEGOL_KRATERU));
    }
  }
  out.teren = out.h = out[0] + suma + out.kratery;
  out.gladka = out.h - drobne;
  out.sucho = true;
  out.rzeka = out.brt = out.jezioro = 1;
  // Sucho wszędzie: tak pyta o grunt rozsiewanie głazów i pył spod dysz.
  out.susza = 1;
  out.piasek = out.skalna = out.sol = out.oaza = out.kanion = out.stoliwo = out.spadek = out.lustro = 0;
  out.snieg = out.tundra = out.fiord = out.lodowiec = out.kra = out.goraLodowa = 0;
  return out;
}
