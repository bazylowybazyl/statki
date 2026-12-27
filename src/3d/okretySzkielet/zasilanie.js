// Kanały światła i wydechu okrętu z lustra fizyki. Ten sam zegar rozruchu zasila materiał płyt,
// światła rzucane na kadłub, strugi i dym. Stan bez automatu (np. w demie) oznacza pracę.
import { Vector4 } from 'three/webgpu';
import { Fn, If, float, int, positionGeometry, select, smoothstep, vec3, vec4 } from 'three/tsl';
import { shipPowerLook, powerAllowsEngines, powerWaveAt, floodFlicker, SHIP_POWER_TUNE as T, POWER_SHUTDOWN } from '../../game/shipPower.js';
import { enginePlumeScale, engineIgnitionKick, engineSmokeFlow, ENGINE_SHUTDOWN } from '../../game/engineIgnition.js';
import { RDZENIE_MODELI } from '../../okrety-szkielet/wnetrznosci/dane.js';
import { STRUGA_LOTU } from '../../okrety-szkielet/lot.js';

const LAMPA = 1, OKNO = 2, NAV = 3, ZAR = 4;
export function kanalSwiatla(nazwa, model) {
  switch (nazwa) {
    case 'lampaBiala': case 'Mars • bialy': case 'Mars • swietlowka': return LAMPA;
    case 'okno': case 'oknoPirat': case 'TN • okno_c': case 'Mars • okno': case 'Mars • lampka': return OKNO;
    case 'lampaCzerwona': case 'lampaZielona': case 'Mars • led': return NAV;
    case 'atlasZar': case 'zar': case 'TN • zar_j': return ZAR;
    // Wnętrza i ramki dysz Marsa (lampki z tego samego błękitu: `nazwaSwiecenia`, `partia.js`). Na mniejszych okrętach
    // żar pali się, dopóki okręt ma zasilanie, także przy wyłączonych silnikach.
    case 'Mars • dysza': case 'Mars • lod': return model === 'supercapital-mars' || model === 'olimp-mars' ? ZAR : 0;
    default: return 0;
  }
}

export class ZasilanieObrazu {
  constructor(d) {
    const b = d.obrys, rdzen = RDZENIE_MODELI[d.klucz];
    const x = rdzen && d.com ? rdzen.x - d.com[0] : b ? -0.15 * (b.x1 - b.x0) : 0;
    const dl = b ? Math.max(x - b.x0, b.x1 - x, 1) : 1;
    this.faza = new Vector4(2, 1, 1, 1);   // czoło fali, mostek, nawigacja, żar dysz
    // atlasZar ma w GLB 40 HDR na całej powierzchni pięciu wylotów.
    // Żar daje chłodny brzeg, jasny środek powstaje w objętości gazu.
    this.skalaZaru = d.klucz === 'atlas' ? 0.18 : 1;
    this.kadlub = new Vector4(x, 1 / dl, 0, 1);  // x rdzenia w P0, skala, czerwone lampki awaryjne, pozostałe
    this.lampy = new Vector4(1, 1, 1, 1);  // cztery niezależne obwody świetlówek
    this.jasnoscOkien = { value: 1 };  // tylko emisja szkła, niezależna od prądu i mocy lamp w siatce
    this.kanaly = shipPowerLook();
    this.struga = 1; this.blysk = 0; this.dym = 0; this.gaszenie = false; this.sterowanie = true;
  }

  ustaw(ok, ciag = STRUGA_LOTU.jalowy) {
    this.jasnoscOkien.value = 1;   // krok świateł może przygasić okna w tej klatce
    const s = ok.shipPower, t = s?.t || 0;
    const L = shipPowerLook(s?.state, t, this.kanaly);
    this.sterowanie = !ok.zniszczony && powerAllowsEngines(ok);
    // Po odcięciu zasilania dopalamy resztę paliwa zgodnie z automatem gaszenia MAIN.
    this.gaszenie = ok.engineIgn?.state === ENGINE_SHUTDOWN;
    const gasnie = !ok.zniszczony && s?.state === POWER_SHUTDOWN && this.gaszenie;
    this.struga = this.sterowanie || gasnie ? enginePlumeScale(ok) : 0;
    this.blysk = this.sterowanie ? engineIgnitionKick(ok) * Math.min(1, 2 * (1 - this.struga)) : 0;
    this.dym = this.sterowanie || gasnie ? engineSmokeFlow(ok) : 0;
    this.kadlub.z = ok.zniszczony ? 0 : L.emergency;
    this.kadlub.w = ok.zniszczony ? 0 : L.level;
    if (ok.zniszczony) {
      this.faza.set(-1, 0, 0, 0);
      this.lampy.setScalar(0);
      return;
    }
    const zar = this.skalaZaru * (this.struga * (0.11 + 0.45 * ciag) + 1.65 * this.blysk);
    this.faza.set(L.front, L.bridge, L.nav, zar);
    // Po przejściu fali pali się światło pokładowe. Reflektory zapalają się dopiero po nim.
    const moc = 0.34 + 0.66 * L.flood;
    if (!L.flicker) this.lampy.setScalar(moc);
    else {
      const u = (t / T.startupTime - T.floodAt[0]) / (T.floodAt[1] - T.floodAt[0]);
      for (let i = 0; i < 4; i++) this.lampy.setComponent(i, moc * floodFlicker(t, i, u));
    }
  }

  // Światła w siatce Core3D. Awaryjne diody w oknach nie oświetlają sąsiednich płyt.
  mocLampy(l) {
    const A = this.faza, B = this.kadlub;
    switch (kanalSwiatla(l.nazwa)) {
      case OKNO: return Math.min(1, Math.max(0, A.y * 8 - (l.obj & 7)));
      case NAV: return A.z;
      default: return this.mocObwodu(l.x, l.obj);
    }
  }

  /** Obwód świetlówek części `nr` stojącej w `x` (rama P0): fala od reaktora × świetlówka. Zasila też akcenty wież (`wieze3D.js`). */
  mocObwodu(x, nr) {
    return this.lampy.getComponent(nr & 3) * powerWaveAt(this.faza.x, Math.abs(x - this.kadlub.x) * this.kadlub.y);
  }
}

// Obliczenie w wierzchołku, przed interpolacją flat PBR. Ziarno obwodu z numeru części modelu
// (nie z pozycji w świecie ani przydziału w puli). Tak samo liczy mocLampy powyżej.
export function emisjaZasilana(pbr, kanal, czesc, A, B, lampy, jasnoscOkien) {
  return Fn(() => {
    const em = pbr.xyz.mul(B.w).toVar();
    If(kanal.equal(LAMPA), () => {
      const d = positionGeometry.x.sub(B.x).abs().mul(B.y);
      const fala = smoothstep(-T.waveEdge / 2, T.waveEdge / 2, A.x.sub(d));
      em.assign(pbr.xyz.mul(fala).mul(lampy.element(czesc.mod(int(4)))).mul(jasnoscOkien));
    }).ElseIf(kanal.equal(OKNO), () => {
      const grupa = float(czesc.mod(int(8)));
      const okno = A.y.mul(8).sub(grupa).clamp(0, 1);
      const awaryjne = select(grupa.equal(0), B.z.mul(1.6).mul(okno.oneMinus()), 0);
      em.assign(pbr.xyz.mul(okno).mul(jasnoscOkien).add(vec3(1, 0.025, 0.005).mul(pbr.z).mul(awaryjne)));
    }).ElseIf(kanal.equal(NAV), () => {
      em.assign(pbr.xyz.mul(A.z));
    }).ElseIf(kanal.equal(ZAR), () => {
      em.assign(pbr.xyz.mul(A.w));
    });
    return vec4(em, pbr.w);
  })();
}
