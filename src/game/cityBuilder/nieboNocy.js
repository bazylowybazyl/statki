// City builder — NOCNE NIEBO nad miastem: Droga Mleczna, mgławica i gwiazdy. Czysty moduł (bez three, bez strony): o danej godzinie
// daje jasność sfery nieba i jej obrót, a wypiekaczowi (`scripts/webgpu/niebo-miasta.mjs`) miejsca mgławic.
//
// UKŁAD. Pochylona kamera budowy widzi tylko pas nieba tuż nad horyzontem, więc jądro Drogi Mlecznej i mgławice leżą na 8–25°.
// Niebo obraca się wokół PIONU, nie wokół osi Słońca: przy skośnej osi po godzinie gry najładniejsza część uciekłaby pod horyzont.
import { nieboMiasta, roznicaGodzin } from './dobaMiasta.js';

const DEG = Math.PI / 180;
/** Jądro galaktyki w teksturze wypiekacza: długość na równiku [stopnie] (`zgrubienieS` 0,21 jednostki nieba po 3,27 rad). */
const DLUGOSC_JADRA = 0.21 * 3.27 / DEG;

/**
 * Ustawienie Drogi Mlecznej o północy: `wschodzi` — azymut [stopnie od wschodu ku północy], w którym pas wychodzi zza horyzontu,
 * `szczyt` — najwyższy punkt łuku, `jadro` — ile stopni wzdłuż pasa od horyzontu leży jądro.
 */
export const UKLAD_NIEBA = Object.freeze({ wschodzi: 120, szczyt: 42, jadro: 19 });
/** Godzina, o której niebo stoi w ustawieniu `UKLAD_NIEBA`, i jego obrót na godzinę [stopnie]. */
const POLNOC = 0.5, NA_GODZINE = -15;

export const NIEBA = Object.freeze({
  droga: { nazwa: 'Droga Mleczna', url: 'assets/niebo-miasta-droga.webp' },
  mglawica: { nazwa: 'Droga Mleczna i mgławica', url: 'assets/niebo-miasta-mglawica.webp' },
  basn: { nazwa: 'Wielka mgławica', url: 'assets/niebo-miasta-basn.webp' }
});
export const NIEBO_DOMYSLNE = 'mglawica';

const plynnie = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const krzyz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const razem = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// Osie tekstury (x — środek, z — biegun galaktyki) w osiach miasta o północy.
const OSIE = (() => {
  const a = UKLAD_NIEBA.wschodzi * DEG, i = UKLAD_NIEBA.szczyt * DEG, f = (UKLAD_NIEBA.jadro - DLUGOSC_JADRA) * DEG;
  const u = [Math.cos(a), Math.sin(a), 0], t = [-Math.sin(a) * Math.cos(i), Math.cos(a) * Math.cos(i), Math.sin(i)];
  const x = u.map((v, k) => v * Math.cos(f) + t[k] * Math.sin(f)), z = krzyz(u, t);
  return [x, krzyz(z, x), z];
})();

/** Macierz osie miasta → niebo o godzinie `h`, wierszami (9 liczb). */
export function obrotNieba(h, out = new Float64Array(9)) {
  const k = roznicaGodzin(POLNOC, h) * NA_GODZINE * DEG, c = Math.cos(k), s = Math.sin(k);
  // Niebo obraca się o `k`, więc kierunek miasta wraca o −k do ustawienia z północy.
  for (let i = 0; i < 3; i++) {
    const [x, y, z] = OSIE[i];
    out[3 * i] = x * c - y * s; out[3 * i + 1] = x * s + y * c; out[3 * i + 2] = z;
  }
  return out;
}

/**
 * Niebo o godzinie `h`: { jasnosc 0…1: Droga Mleczna i mgławica, gwiazdy: wzmocnienie gwiazd wobec niej, obrot }. O zmierzchu
 * gwiazdy wychodzą pierwsze, ale dopiero gdy zgaśnie różowe niebo: na jasnym drobne z Drogi Mlecznej wyglądały jak szum.
 */
export function nieboNocy(h, out = { obrot: new Float64Array(9) }, slonce = nieboMiasta(h).slonce) {
  const z = slonce[2], mleczna = plynnie(-0.035, -0.2, z), punkty = plynnie(-0.04, -0.15, z);
  out.jasnosc = Math.max(mleczna, 0.05 * punkty);
  out.gwiazdy = out.jasnosc > 0 ? Math.min(20, punkty / out.jasnosc) : 0;
  obrotNieba(h, out.obrot);
  return out;
}

/** Miejsce mgławicy w teksturze: `az`, `el` — kierunek o północy, `obrot` — obrót względem pionu [stopnie]. */
export function miejsceMglawicy(az, el, obrot = 0) {
  const a = az * DEG, e = el * DEG, naNiebo = v => OSIE.map(o => razem(o, v));
  const c = naNiebo([Math.cos(e) * Math.cos(a), Math.cos(e) * Math.sin(a), Math.sin(e)]), gora = naNiebo([-Math.sin(e) * Math.cos(a), -Math.sin(e) * Math.sin(a), Math.cos(e)]);
  const lon = Math.atan2(c[1], c[0]), lat = Math.asin(Math.max(-1, Math.min(1, c[2])));
  const e0 = [-Math.sin(lon), Math.cos(lon), 0], n0 = [-Math.sin(lat) * Math.cos(lon), -Math.sin(lat) * Math.sin(lon), Math.cos(lat)];
  return { lonDeg: lon / DEG, latDeg: lat / DEG, rollDeg: Math.atan2(-razem(gora, e0), razem(gora, n0)) / DEG + obrot };
}
