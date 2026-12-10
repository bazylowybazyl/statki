// Demo „okręt na szkielecie z płytami” — KIERUNKI ISKIER z fizyki zdarzenia (moduł czysty: bez three i DOM).
//
// Zgłoszenie użytkownika (12-09): „iskry zawsze się rysują po ukosie albo do góry — powinny się rysować fizycznie,
// czyli dla przykładu wjechałem od lewej, to lecą w lewo”. Dawniej: zerwania i oderwania sypały stożkiem wokół +Z,
// styk — bokiem prostopadłym do ruchu i najmocniej w pionie. Teraz:
// - STYK: od powierzchni UDERZONEGO kadłuba w stronę, z której przyszedł taranujący (pozioma normalna styku z przewagą
//   kierunku wstecz ruchu względnego; taran w pionie — pionowo), rozrzut po stycznej, pion mały i symetryczny; prędkość bazowa = 100% prędkości punktu uderzonego
//   kadłuba (dziedziczenie prędkości kadłuba jak w grze) + część STYCZNEJ prędkości względnej (iskry wleczone
//   poślizgiem);
// - ZERWANA BELKA: wzdłuż kierunku, w którym rozjechały się jej końce (prędkość względna końców; bez niej — oś
//   belki), w obie strony od miejsca zerwania, baza = średnia prędkość końców;
// - ODERWANA PŁYTA: w kierunku odrzutu płyty względem kadłuba (bez odrzutu — od środka kadłuba w poziomie), baza =
//   prędkość kadłuba.
// Wszystko przez `emit(x, y, z, vx, vy, vz, zycie, temp[, bazaX, bazaY, bazaZ])` — strona woła pulę iskier (z budżetem
// na krok), test zbiera (styk podaje też bazę — prędkość punktu uderzonego kadłuba).

/** Ślad styku: [x, y, z, nx, ny, nz (na zewnątrz uderzonego kadłuba), vbx, vby, vbz (punkt uderzonego kadłuba),
 *  vrx, vry, vrz (drugi kadłub względem uderzonego)] — świat. */
export const SLAD = 12;

export const STROJ_ISKIER = Object.freeze({
  progStyku: 40,        // prędkość względna [j/s], poniżej której styk nie sypie
  naSlad: 2,            // iskier na ślad (najwyżej)
  rozrzut: 0.6,         // rozrzut po stycznej (udział prędkości wzdłuż normalnej)
  pion: 0.12,           // pion: symetrycznie ± udział
  wlok: 0.3,            // udział stycznej prędkości względnej
  tempStyku: 2.7, tempBelki: 3.4, tempPlyty: 3.0
});

/**
 * Zapis śladu styku do tablicy (o — przesunięcie). Kierunek iskier wybiera RUCH WZGLĘDNY (vr — taranujący względem
 * uderzonego): w poziomie (|vr_xy| ≥ 0,5 |vr|) iskry lecą poziomo — normalna styku rzutowana na poziom, a gdy styk jest
 * pionowy (dziób wjechał na pokład rufy) — wstecz ruchu taranującego; w pionie (okręt opuszczony na pokład, podniesiony
 * od spodu — lot 3D) — pionowo w stronę, z której przyszedł. (W 3D normalna grupy bywa pionowa przy taranie bokiem —
 * iskry szły wtedy w górę, choć taranujący jechał poziomo.)
 */
export function zapiszSlad(sl, o, x, y, z, nx, ny, vbx, vby, vbz, vrx, vry, vrz, nz = 0) {
  sl[o] = x; sl[o + 1] = y; sl[o + 2] = z;
  const rh = Math.sqrt(vrx * vrx + vry * vry), r3 = Math.sqrt(rh * rh + vrz * vrz);
  const lh = Math.sqrt(nx * nx + ny * ny), l3 = Math.sqrt(lh * lh + nz * nz) || 1;
  if (r3 < 1e-6 ? lh >= 0.3 * l3 : rh >= 0.5 * r3) {
    // pozioma normalna styku (gdy jest) z przewagą kierunku wstecz ruchu taranującego: ocieranie o burtę sypie
    // w bok, ale snop idzie tam, skąd przyszedł taranujący (waga normalnej 0,5 : wstecz 1)
    let dx = 0, dy = 0;
    if (lh >= 0.3 * l3) { dx = 0.5 * nx / lh; dy = 0.5 * ny / lh; }
    if (rh > 1e-6) { dx -= vrx / rh; dy -= vry / rh; }
    const l = Math.sqrt(dx * dx + dy * dy);
    if (l > 1e-6) { sl[o + 3] = dx / l; sl[o + 4] = dy / l; } else { const q = lh || 1; sl[o + 3] = nx / q; sl[o + 4] = ny / q; }
    sl[o + 5] = 0;
  } else { sl[o + 3] = 0; sl[o + 4] = 0; sl[o + 5] = vrz > 0 ? -1 : vrz < 0 ? 1 : Math.sign(nz) || 1; }
  sl[o + 6] = vbx; sl[o + 7] = vby; sl[o + 8] = vbz;
  sl[o + 9] = vrx; sl[o + 10] = vry; sl[o + 11] = vrz;
}

/** Iskry styku z `n` śladów (próbkowanie równe od losowego początku, najwyżej `limit` iskier). Zwraca liczbę iskier. */
export function iskryStyku(sl, n, limit, los, emit) {
  if (!n || limit <= 0) return 0;
  const S = STROJ_ISKIER;
  const co = Math.max(1, Math.ceil(n / limit)), start = (los() * co) | 0;
  let ile = 0;
  for (let i = start; i < n && ile < limit; i += co) {
    const o = i * SLAD;
    const nx = sl[o + 3], ny = sl[o + 4], nz = sl[o + 5];
    const rx = sl[o + 9], ry = sl[o + 10], rz = sl[o + 11];
    const e = Math.sqrt(rx * rx + ry * ry + rz * rz);
    if (e < S.progStyku) continue;
    // styczne: normalna bokiem — pozioma styczna i pion (mały); normalna pionowa — dwie poziome (iskry rozchodzą się
    // płasko po pokładzie / dnie)
    const pozioma = nz === 0;
    let t1x = -ny, t1y = nx, t1z = 0, t2x = 0, t2y = 0, t2z = 1;
    if (!pozioma) { t1x = 1; t1y = 0; t1z = 0; t2x = 0; t2y = 1; t2z = 0; }
    const rn = rx * nx + ry * ny + rz * nz;
    const wx = (rx - rn * nx) * S.wlok, wy = (ry - rn * ny) * S.wlok, wz = (rz - rn * nz) * S.wlok;
    const r2 = pozioma ? S.pion : S.rozrzut;
    const k = Math.min(S.naSlad, limit - ile, 1 + (e / 240) | 0);
    for (let q = 0; q < k; q++) {
      const v = 30 + e * (0.3 + 0.8 * los());
      const s = (los() * 2 - 1) * S.rozrzut, u = (los() * 2 - 1) * r2;
      let dx = nx + t1x * s + t2x * u, dy = ny + t1y * s + t2y * u, dz = nz + t1z * s + t2z * u;
      const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
      dx /= l; dy /= l; dz /= l;
      emit(sl[o], sl[o + 1], sl[o + 2], sl[o + 6] + dx * v + wx, sl[o + 7] + dy * v + wy, sl[o + 8] + dz * v + wz,
        0.3 + 1.1 * los() * los(), S.tempStyku, sl[o + 6], sl[o + 7], sl[o + 8]);
      ile++;
    }
  }
  return ile;
}

/** Stożek wokół kierunku (dx, dy, dz — jednostkowy), rozrzut — promień stożka (udział). */
function stozek(x, y, z, dx, dy, dz, n, v0, v1, bx, by, bz, rozrzut, obieStrony, temp, los, emit) {
  for (let i = 0; i < n; i++) {
    const sg = obieStrony && los() < 0.5 ? -1 : 1;
    let ux = dx * sg + (los() * 2 - 1) * rozrzut, uy = dy * sg + (los() * 2 - 1) * rozrzut, uz = dz * sg + (los() * 2 - 1) * rozrzut;
    const l = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1;
    const v = v0 + (v1 - v0) * los();
    emit(x, y, z, bx + ux / l * v, by + uy / l * v, bz + uz / l * v, 0.3 + 1.2 * los() * los(), temp);
  }
}

/**
 * Iskry zerwanej belki: z (x, y, z) wzdłuż (dx, dy, dz) w obie strony (końce rozjeżdżają się od miejsca zerwania),
 * baza (bx, by, bz) — średnia prędkość końców. Kierunek zerowy — nic.
 */
export function iskryBelki(x, y, z, dx, dy, dz, bx, by, bz, n, los, emit) {
  const l = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (!(l > 1e-9)) return;
  stozek(x, y, z, dx / l, dy / l, dz / l, n, 30, 140, bx, by, bz, 0.35, true, STROJ_ISKIER.tempBelki, los, emit);
}

/**
 * Iskry oderwanej płyty: z mocowania (x, y, z) w kierunku odrzutu płyty względem kadłuba (pv − kv); bez odrzutu —
 * od środka kadłuba (sx, sy) w poziomie. Baza = prędkość kadłuba kv.
 */
export function iskryPlyty(x, y, z, pvx, pvy, pvz, kvx, kvy, kvz, sx, sy, n, los, emit) {
  let dx = pvx - kvx, dy = pvy - kvy, dz = pvz - kvz;
  let l = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (l < 5) { dx = x - sx; dy = y - sy; dz = 0; l = Math.sqrt(dx * dx + dy * dy); }
  if (!(l > 1e-9)) return;
  stozek(x, y, z, dx / l, dy / l, dz / l, n, 20, 90, kvx, kvy, kvz, 0.4, false, STROJ_ISKIER.tempPlyty, los, emit);
}
