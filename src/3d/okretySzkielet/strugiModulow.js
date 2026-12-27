// Wszystkie paczki trafiają do rozgrzanych pul DamageFx i WeaponFx, przed ich spawn.
// Kierunek w scenie (pion jak w recepturach uszkodzeń), pozycja w double.
import { JET } from '../damageFx/gasJet.js';
import { K } from '../weapons/gpuFx.js';
import { createVentProfile, setupVentProfile, ventPressure } from '../damageFx/ventModel.js';
import { REAKTOR, KONDENSATOR, PALIWO, RAKIETY, TUNEL } from './modulyOkretu.js';

const upust = createVentProfile();
setupVentProfile(upust, 314, 3.6, 0.4);
// Wspólny przebieg dla siedmiu odcinków, próbkowany z czasu obrazu.
const cisnienia = Float32Array.from({ length: 500 }, (_, i) => ventPressure(upust, i / 120));

function paczka(pula, rodzaj, n, p) {
  const b = pula.begin(rodzaj, n).at(p[0], p[1]).dir(p[3], p[4]).z(p[2]);
  b._b[10] = p[5];
  return b;
}

function powietrze(jet, p, m) {
  // Ten sam przebieg ciśnienia, mgła i zamarzająca para co przy dekompresji kadłuba.
  const k = cisnienia[Math.floor(m.wiek * 120)] || 0, dt = m.dt;
  // Ułamki porcji pozostają w emiterze przy dowolnym FPS.
  m.mgla += 760 * k * dt;
  m.porcje += 365 * k * dt;
  paczka(jet, JET.MIST, m.mgla | 0, p).cone(0.27, 0.87).speed(250, 465).life(0.55, 1.15)
    .s0(2.4, 4.7).s1(22, 38).color(0.86, 0.92, 1).color1(0.33, 0.42, 0.62)
    .alpha(0.3, 0.55).mix(3.6).grow(1).fade(0.02, 0.8).jitter(2, 1)
    .preAge(dt).x01(0.7, m.ziarno).x23(19, 1.8).emit();
  paczka(jet, JET.ICE, m.porcje | 0, p).cone(0.32, 0.9).speed(260, 530).life(0.7, 1.45)
    .s0(0.6, 1.8).s1(0.6, 1.8).color(0.8, 0.92, 1.18).color1(0.16, 0.21, 0.31)
    .alpha(1.7, 4).fade(0.015, 1.3).jitter(2, 1).preAge(dt).spin(13)
    .x01(0.55, m.ziarno).x23(18, 1.5).emit();
}

function paliwo(jet, p, m) {
  const t = m.wiek, dt = m.dt, k = Math.min(1, (m.czas - t) / 2.4);
  const zaplon = Math.min(1, Math.max(0, (t - 0.18) * 4));
  const cisnienie = k * (0.78 + 0.22 * Math.sin(t * 14 + m.ziarno) * Math.cos(t * 5));
  m.mgla += 580 * cisnienie * (1 - 0.76 * zaplon) * dt;
  paczka(jet, JET.MIST, m.mgla | 0, p)
    .cone(0.15, 0.8).speed(190, 315).life(0.45, 0.84).s0(2, 4).s1(12, 21)
    .color(0.35, 0.54, 0.48).color1(0.24 + zaplon, 0.4, 0.15)
    .alpha(0.37, 0.64).mix(4).grow(1).fade(0.01, 1).jitter(1.4, 1)
    .preAge(dt).x01(0.7, m.ziarno).x23(27, 1.1).emit();
  if (!zaplon) return;
  const ogien = cisnienie * zaplon;
  m.porcje += 970 * ogien * dt;
  paczka(jet, JET.PLASMA, m.porcje | 0, p).cone(0.18 + 0.17 * (1 - k), 0.92)
    .speed(85 * k, 270 * cisnienie).life(0.22, 0.65).s0(3, 6).s1(16, 37)
    .color(4.8, 2.1, 0.58).color1(0.92, 0.08, 0.008).alpha(0.48, 0.84)
    .mix(2.6).grow(0.83).fade(0.012, 1.15).jitter(2.5, 2).preAge(dt)
    .spin(5.3).x01(0.8, m.ziarno).x23(ogien, 1.4).emit();
}

export function struga(fx, m) {
  const p = m.p, k = m.rodzaj;
  if (k === TUNEL) powietrze(fx.jet, p, m);
  else if (k === PALIWO) paliwo(fx.jet, p, m);
  else if (k === REAKTOR || k === KONDENSATOR) {
    const n = k === REAKTOR ? (Math.sin(31 * m.wiek) > 0 ? 168 : 36) * m.dt
      : m.pierwsza && m.utrata !== Infinity ? 92 : 35 * m.dt;
    m.porcje += n;
    paczka(fx.gpu.spark, K.SPARK_ION, m.porcje | 0, p).cone(1.5, 1).speed(88, 352).life(0.11, 0.48)
      .drag(0.3, 0.4).color(2.6, k === REAKTOR ? 4.2 : 1.3, 6)
      .x01(12, 0.5).x23(0.42, 1.6).emit();
  } else if (m.strzaly) {
    if (k === RAKIETY) {
      paczka(fx.gpu.debris, K.CHUNK, 10, p).cone(0.82, 0.95).speed(90, 305)
        .life(0.46, 1.15).drag(0.15, 0.35).s0(1.3, 3.6).spin(15)
        .color(3.2, 0.9, 0.12).color1(0.16, 0.14, 0.12).x01(4.2, 0).emit();
    }
    paczka(fx.gpu.spark, K.SPARK, 35 * m.strzaly, p).cone(0.37, 0.94).speed(260, 680)
      .life(0.16, 0.5).drag(0.3, 0.4).color(4.4, 2.1, 0.46)
      .x01(18, 0.44).x23(0.12, 1.7).emit();
  }
  m.mgla -= m.mgla | 0;
  m.porcje -= m.porcje | 0;
}
