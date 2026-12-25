// RUCH OKRĘTU PROWADZONEGO PRZEZ STACJĘ (moduł czysty rdzenia): stan w osiach toru i dojazd każdej osi do celu z własnym sufitem prędkości i przyspieszenia. Woła to
// dokowanie przy rampie (`dokowanieToru.js`) i droga na lewy pokład (`dokowaniePokladu.js`).
//
// AGENT: stan, cele i sufity są tablicami liczb, a nie polami obiektów ani argumentami. Oś jest tu argumentem, więc pole o zmiennej nazwie silnik czytałby wolną drogą i pakował każdą
// liczbę do pudełka. Zapowiedź czasu lotu liczy pół minuty drogi naprzód i tworzyła tak 5 kB śmieci na krok.

/** Miejsca w tablicy: droga wzdłuż toru [m], bok (kosmos +), wysokość, kurs względem jazdy [rad], pochylenie, przechył; prędkość osi `i` stoi w i + 1, jej cel w 12 + i / 2. */
export const OS = Object.freeze({ s: 0, vs: 1, y: 2, vy: 3, z: 4, vz: 5, psi: 6, vpsi: 7, kat: 8, vkat: 9, fi: 10, vfi: 11, celS: 12, celY: 13, celZ: 14, celPsi: 15, celKat: 16, celFi: 17 });
export const nowyRuch = () => new Float64Array(18);
const DEG = Math.PI / 180;
/** Sufity ruchu stacji { vS, aS, vY, aY, vZ, aZ [m/s, m/s²], obrot, aObrot [°/s, °/s²] } jako tablica: prędkość osi w `i`, przyspieszenie w i + 1. Przechył wolno wyrównać szybciej. */
export const sufityRuchu = (R) => Float64Array.of(R.vS, R.aS, R.vY, R.aY, R.vZ, R.aZ, R.obrot * DEG, R.aObrot * DEG, R.obrot * DEG, R.aObrot * DEG, 4 * R.obrot * DEG, 6 * R.aObrot * DEG);

/** Krok osi `i` stanu `p` do jej celu: rusza i hamuje najwyżej z sufitu `suf`, a ostatnie metry siada miękko. Ten sam wzór co `dojedz` w `kolejkaToru.js`. */
export function dojedz(p, i, suf, dt, blisko = .02) {
  const cel = p[12 + (i >> 1)], a = suf[i + 1], d = cel - p[i], m = Math.abs(d), chce = Math.sign(d) * Math.min(suf[i], Math.sqrt(1.3 * a * m), 1.6 * m), dv = a * dt;
  p[i + 1] += Math.max(-dv, Math.min(dv, chce - p[i + 1]));
  p[i] += p[i + 1] * dt;
  if (Math.abs(cel - p[i]) < blisko && Math.abs(p[i + 1]) < 5 * blisko) { p[i] = cel; p[i + 1] = 0; }
}
/** Droga, bok i wysokość naraz, do celów wpisanych w tablicę. */
export function dojedzMiejsce(p, suf, dt) { dojedz(p, OS.s, suf, dt); dojedz(p, OS.y, suf, dt); dojedz(p, OS.z, suf, dt); }
/** Dziób wzdłuż toru, kadłub w poziomie. `obraca` — czy wolno zmieniać kurs (inaczej okręt tylko wyhamowuje obrót). */
export function prostuj(p, suf, dt, obraca = true) {
  p[OS.celPsi] = obraca ? 0 : p[OS.psi] + p[OS.vpsi] * Math.abs(p[OS.vpsi]) / (2 * suf[OS.psi + 1]); p[OS.celKat] = p[OS.celFi] = 0;
  dojedz(p, OS.psi, suf, dt, 1e-5); dojedz(p, OS.kat, suf, dt, 1e-5); dojedz(p, OS.fi, suf, dt, 1e-5); p[OS.fi] = Math.atan2(Math.sin(p[OS.fi]), Math.cos(p[OS.fi]));
}
