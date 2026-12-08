// Ślad lotu poziomego myśliwca (tests/fighterFlight3D.test.mjs): deterministyczny scenariusz pilota — trzy role,
// zamiar zmieniany co 50 ms (20 Hz mózgu), sufit skrętu, kurs nosa, wieżyczka kanonierki — i skrót FNV-1a z bitów
// Float64 stanu po każdym kroku (x, y, vx, vy, angle, angVel, __flOmega, turretAngle). Wzorzec skrótu nagrany na
// kodzie pilota sprzed kanału pionowego (etap E1 myśliwców 3D, 2026-12-02): przy z = 0, vz = 0 i zamiarze 0 lot
// poziomy ma zostać bit w bit.
//   prep(npc) — przygotowanie encji przed lotem (np. pola z / vz albo zamiar wysokości 0).

const _f64 = new Float64Array(1);
const _u32 = new Uint32Array(_f64.buffer);

function mix(h, v) {
  _f64[0] = Number.isFinite(v) ? v : (v === undefined ? -7.5e300 : v);
  for (let k = 0; k < 2; k++) {
    let w = _u32[k];
    for (let b = 0; b < 4; b++) {
      h ^= w & 0xff;
      h = Math.imul(h, 0x01000193) >>> 0;
      w >>>= 8;
    }
  }
  return h;
}

export function fighterFlightTrace(api, makeFighter, { hz = 60, seconds = 3, prep = null } = {}) {
  const { stepFighterFlight, setFighterIntent } = api;
  const dt = 1 / hz;
  const brainEvery = Math.max(1, Math.round(hz / 20));
  const fleet = [
    makeFighter('interceptor', { vx: 1200, vy: 0, angle: 0 }),
    makeFighter('bomber', { vx: 0, vy: -900, angle: -Math.PI / 2 }),
    makeFighter('gunship', { vx: 300, vy: 300, angle: Math.PI / 4, turretAngle: 0 })
  ];
  for (const f of fleet) if (prep) prep(f);
  let h = 0x811c9dc5;
  const steps = Math.round(seconds * hz);
  for (let i = 0; i < steps; i++) {
    const t = i * dt;
    if (i % brainEvery === 0) {
      const a = fleet[0];
      setFighterIntent(a, Math.cos(t * 1.7) * 3200, Math.sin(t * 1.7) * 3200);
      const b = fleet[1];
      setFighterIntent(b, Math.cos(t * 0.9 + 1) * 1500, Math.sin(t * 0.9 + 1) * 1500, 45, t > 1 ? 0.4 : NaN);
      const c = fleet[2];
      setFighterIntent(c, -Math.sin(t * 1.2) * 1100, Math.cos(t * 1.2) * 1100, 80, Math.PI * Math.sin(t));
      c.__turAim = t * 2.1;
    }
    for (const f of fleet) {
      stepFighterFlight(f, dt);
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      h = mix(h, f.x); h = mix(h, f.y); h = mix(h, f.vx); h = mix(h, f.vy);
      h = mix(h, f.angle); h = mix(h, f.angVel); h = mix(h, f.__flOmega); h = mix(h, f.turretAngle);
    }
  }
  return h.toString(16).padStart(8, '0');
}
