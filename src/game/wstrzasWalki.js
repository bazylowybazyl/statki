import { addCameraKick, createCameraKick, stepCameraKick, cameraShakeAmplitudePx, sampleCameraShakePx, CAMERA_RIG_DEFAULTS } from './cameraRig.js';
import { createWeaponShotShake, addWeaponShotShake, stepWeaponShotShake, WEAPON_SHAKE_CAP } from './cameraShakes.js';

// Tempest L ma 36 obrażeń. Nawet zsynchronizowana seria lekkich dział nie przekracza progu.
export function silaTrafienia(obrazenia, wstrzas, rakieta, pole) {
  if (!(obrazenia >= 40)) return 0;
  const sila = Math.sqrt(obrazenia - 36) * 0.46 + wstrzas * 0.32 + (rakieta ? 3 : 0);
  return Math.min(WEAPON_SHAKE_CAP, sila) * (pole ? 0.32 : 1);
}

// Impulsy sprężyny i drgania w osiach kadru (prawo, góra), osobno od wstrząsu zderzeń.
export class WstrzasWalki {
  constructor() {
    this.kop = createCameraKick();
    this.traf = createWeaponShotShake();
    this.reset();
  }

  reset() {
    this.x = this.y = this.kop.x = this.kop.y = this.kop.vx = this.kop.vy = 0;
    this.traf.mag = 0;
    this.ms = this.traf.lastMs = 1000;
  }

  strzal(c, dx, dy, dz, wstrzas, przeladowanie) {
    const p = c.prawo, g = c.gora;
    // Kamera cofa się przeciwnie do rzutu osi lufy, również pod Altem.
    return addCameraKick(this.kop, -(dx*p[0] + dy*p[1] + dz*p[2]), -(dx*g[0] + dy*g[1] + dz*g[2]),
      wstrzas, CAMERA_RIG_DEFAULTS, przeladowanie);
  }

  trafienie(sila) {
    // W pakiecie trafień zostaje najsilniejsze. Kilka trafień w tarczę nadal daje lekki wstrząs.
    if (sila > this.traf.mag) addWeaponShotShake(this.traf, sila - this.traf.mag);
  }

  krok(dt) {
    if (!(dt > 0)) return this;
    this.ms += dt * 1000;
    stepCameraKick(this.kop, dt);
    if (!this.traf.mag) {
      this.traf.lastMs = this.ms;
      this.x = this.kop.x; this.y = this.kop.y;
      return this;
    }
    const mag = stepWeaponShotShake(this.traf, this.ms);
    const px = cameraShakeAmplitudePx(0, mag * 4);
    sampleCameraShakePx(px, this.ms * 0.001, CAMERA_RIG_DEFAULTS, this);
    this.x += this.kop.x; this.y += this.kop.y;
    return this;
  }
}
