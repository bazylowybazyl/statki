// Odczyt w miejscu lądowania. Wszystkie odległości w metrach, kąty geograficzne w radianach.
import { clamp, probka, smooth, szum, krajobrazPolarny } from '../planeta-seamless/pole.js';
import { pokrycieLasu, wilgocGruntu } from '../../src/game/planeta21/pokrycie.js';

export const MAPA = { lon: 0.43, lat: 0.18 };
// Lokalne osie lądowiska (wschód, północ, pion) w locie i w mieście.
export const SLONCE_LADOWISKA = [-0.75, 0.24, 0.61];
export const MAX_LAT_LADOWISKA = 1.568;
// W miarę opadania Iglicy stok pod podporami przechodzi w poziomą płytę.
export const udzialStoku = h => smooth(230, 890, h);
const obszar = { lon: 0.72, lat: 0.18 };
const surowiec = x => Math.round(clamp(x, 0, 1) * 100);
const nazwy = ['Dolina Nery', 'Próg Oriona', 'Kotlina Kora', 'Równina Idy'];
const sektory = [[-0.18, 0.27], [0.41, 0.34], [0.26, -0.29], [-0.38, -0.22]];

// Próbki także pomiędzy podporami. Obrys 280 × 280 ze ścięciem 36 m.
// Strefa bezpieczeństwa sięga 10 m za podstawę. Odrzucamy podmokły brzeg i lód.
function ryzyko(s) {
  if (s.teren < 4) return 'Ocean lub strefa przyboju';
  if (s.brt < 0.002 || s.jezioro < 0.005) return 'Koryto rzeki lub jezioro';
  if (s.lodowiec > 0.15 || s.kra > 0.1) return 'Niestabilna pokrywa lodowa';
  if (s.stoliwo > 12) return 'Wychodnie skalne';
  return '';
}

export function skanuj(p, zwarcie, lon, lat, nazwa = 'Własny punkt') {
  const s = probka(p, lon, lat), q = {};
  const kier = 1 / (p.R * Math.max(Math.cos(lat), 1e-6));
  let powod = Math.abs(lat) > MAX_LAT_LADOWISKA ? 'Za blisko bieguna' : ryzyko(s);
  let min = s.h, max = s.h;
  let xh = 0, yh = 0, xx = 0;
  for (let x = -150; x <= 150; x += 50) for (let y = -150; y <= 150; y += 50) {
    if (Math.abs(x) + Math.abs(y) > 270) continue;
    probka(p, lon + x * kier, clamp(lat + y / p.R, -Math.PI / 2, Math.PI / 2), q);
    min = Math.min(min, q.h);
    max = Math.max(max, q.h);
    // Dopasowanie płaszczyzny pod podstawą. Symetryczna siatka ma sumę y² taką jak x².
    xh += x * q.h;
    yh += y * q.h;
    xx += x * x;
    powod ||= ryzyko(q);
  }
  const stok = Math.atan((max - min) / 300) * 180 / Math.PI;
  if (max - min > 16) powod ||= 'Zbyt duża różnica wysokości';
  // Złoża to dwa odrębne pola geologiczne. Ruda częściej przy wypiętrzeniach,
  // węgiel w wilgotnych basenach osadowych. Drewno korzysta z maski drzew planety.
  let drewno = 0, ruda = 0, wegiel = 0;
  for (let j = 0; j < 48; j++) {
    const a = j * 2.39996323, r = 220 + 1580 * Math.sqrt(j / 48);
    probka(p, lon + r * Math.cos(a) * kier, clamp(lat + r * Math.sin(a) / p.R, -Math.PI / 2, Math.PI / 2), q);
    if (q.teren < 1 || q.brt < 0 || q.lodowiec > 0.2) continue;
    const wilgoc = wilgocGruntu(q);
    drewno += pokrycieLasu(p, q, wilgoc, zwarcie);
    const zyla = szum(p.noise, q.x / 3900 + 17, q.y / 3900, q.z / 3900);
    const poklad = szum(p.noise, q.z / 7300, q.x / 7300, q.y / 7300 - 8);
    ruda += smooth(0.31, 0.94, zyla + 0.32 * q[3]);
    wegiel += smooth(0.36, 0.98, poklad + 0.16 * wilgoc - 0.3 * q[3]);
  }
  const biom = krajobrazPolarny(s) || (s.teren <= 0 ? 'Ocean' : s.brt < 0 ? 'Rzeka' :
    s.piasek > 0.45 ? 'Wydmy' : s.skalna > 0.45 ? 'Pustynia skalista' : s.susza > 0.29 ? 'Półpustynia' :
    s.h > 1650 ? 'Góry' : s.brt < 0.15 ? 'Dolina rzeczna' : drewno > 18 ? 'Las liściasty' : s[2] < 0.38 ? 'Step' : 'Łąki');
  return { lon, lat, nazwa, biom, powod, stok, stokX: Math.atan(xh / xx), stokY: Math.atan(yh / xx),
    wysokosc: s.h, drewno: surowiec(drewno / 48),
    ruda: surowiec(ruda / 48), wegiel: surowiec(wegiel / 48) };
}

// Wybieramy spośród sprawdzonych lądowisk. Kierunki są różne, żeby można było
// porównać obszary na tarczy bez zakrywania sąsiedniego znacznika.
export function rekomendacje(p, zwarcie) {
  const miejsca = [], s = {};
  for (let i = 0; i < sektory.length; i++) {
    const [dx, dy] = sektory[i];
    let najlepsze, wynik = -Infinity, sprawdzone = 0;
    for (let j = 0; j < 1800 && sprawdzone < 66; j++) {
      const r = Math.min(0.76, 0.013 * Math.sqrt(j)), a = j * 2.4 + i;
      const lon = obszar.lon + dx + r * Math.cos(a), lat = obszar.lat + dy + r * Math.sin(a);
      if (Math.abs(lat) > 1.18 || miejsca.some(m => (m.lon - lon) ** 2 + (m.lat - lat) ** 2 < 0.105)) continue;
      probka(p, lon, lat, s);
      if (ryzyko(s) || s.h > 1600) continue;
      const m = skanuj(p, zwarcie, lon, lat, nazwy[i]);
      if (m.powod) continue;
      sprawdzone++;
      const ocena = (i === 0 ? m.drewno : i === 1 ? m.ruda : i === 2 ? m.wegiel :
        Math.min(m.drewno, m.ruda, m.wegiel) + 0.08 * (m.drewno + m.ruda + m.wegiel))
        - 3 * m.stok - 40 * r;
      if (ocena > wynik) { najlepsze = m; wynik = ocena; }
    }
    if (najlepsze) miejsca.push(najlepsze);
  }
  return miejsca;
}
