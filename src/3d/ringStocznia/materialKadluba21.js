// MATERIAŁ KADŁUBA RINGU TERRA NOVY. Barwy ról i światło te same co w makiecie portów (`portyC.js`), a tam, gdzie kadłub jest goły (spód ringu i ściany od kosmosu),
// dochodzi wykończenie: płyty, mosiężne pasy wzdłuż ringu, klapy i lampy serwisowe. Od spodu patrzą wieże i gracz, więc dół ma wyglądać jak skończona budowla.
//
// Siatka kadłuba nie niesie współrzędnych: droga i bok liczą się w pikselu z miejsca względem oka (`miejsceNaRingu`), więc płyty nie kosztują ani bajta pamięci.
// Tam, gdzie miasto ma swój kształt brzegu (`brzeg21.js`), dolna krawędź świeci (`src/3d/lewa21/mur.js`) i oświetla spód obok siebie; bok krawędzi podaje mała tablica.
import * as THREE from 'three/webgpu';
import { Fn, If, abs, attribute, clamp, dFdx, dFdy, exp, float, floor, fract, int, ivec2, max, mix, normalGeometry, sin, step, texture, vec2, vec3, vec4 } from 'three/tsl';
import { W_PELNY } from '../../game/ringStocznia/brzeg21.js';
import { pozycjaWzglOka } from '../slonce/cienCial.js';
import { miejsceNaRingu, swiatloPortu } from '../swiatloKanalu.js';
import { swiatloPlanety } from '../tor21/materialToru.js';
import { KROK_WZORU as KROK, co, prog, tasma } from '../lewa21/wzory.js';

/** Podział spodu [m]: rama, płyta, odstęp mosiężnych pasów i lamp, klapa. Barwy liniowe. */
const RAMA = Object.freeze({ dl: KROK / 4, szer: 400 }), PLYTA = Object.freeze({ dl: KROK / 16, szer: 100 }), PASY = Object.freeze({ co: 800, od: 200, szer: 5 }), LAMPY = Object.freeze({ co: KROK / 2, coPas: 2, r: 3.4, plama: 46 }), KLAPA = Object.freeze({ dl: 25, szer: 17, ile: .055 });
const MOSIADZ = [.46, .29, .105], CIEPLE = [1, .60, .27], STAL = [.20, .21, .23];
/** Lico, na którym nie wiszą elementy muru (przy portach): rury na tych samych wysokościach [z, promień, mosiądz], pilastry [odległość od środka modułu 946 m, pół szerokości] i lampa na nich [z, pół wysokości], jak w `scripts/blender/wieze21/mur.py`. */
const LICO = Object.freeze({ bok: 5600, gora: -1130, dol: -2470, rury: [[-1196, 42, 1], [-1296, 24, 0], [-1876, 20, 1], [-2104, 38, 1], [-2206, 38, 0], [-2318, 44, 1]], pilastry: Object.freeze([96, 50]), lampa: Object.freeze([-1290, 82]) });
const zm = (w) => { const v = float(0).toVar(); v.assign(w); return v; }, zm3 = (w) => { const v = vec3(0).toVar(); v.assign(w); return v; };
const los = (p) => fract(sin(p.x.mul(12.9898).add(p.y.mul(78.233))).mul(43758.5453));

/** Bok krawędzi pokładu na połówkach przęseł miast z kształtem brzegu: tekstura jednego wiersza i przesunięcie numeru. */
function tablicaBrzegu(brzeg) {
  const m = brzeg?.miasta?.[0]; if (!m) return null;
  const n = 2 * (m.do - m.od + 1) + 1, d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = m.W[i];
  const t = new THREE.DataTexture(d, n, 1, THREE.RedFormat, THREE.FloatType); t.name = 'Kadłub • bok krawędzi'; t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return { t, n, od: 2 * m.od };
}

/** `slonce` — węzeł vec3, `brzeg` — `brzegOrbity21` albo null (bez linii światła). */
export function materialKadluba21({ slonce, brzeg = null }) {
  const mat = new THREE.MeshBasicNodeMaterial(), W = tablicaBrzegu(brzeg), tW = W ? texture(W.t) : null; mat.name = 'ringStocznia/kadłub 21';
  mat.colorNode = Fn(() => {
    const k = attribute('color', 'vec4').toVar(), n = normalGeometry, P = pozycjaWzglOka().toVar(), swiatlo = zm3(swiatloPortu(n, slonce, .42, float(.1).add(n.z.mul(.055)), true)), m = miejsceNaRingu(P), s = zm(m.s), b = zm(m.bok), z = zm(m.z), poz = zm(step(.45, abs(n.z)));
    // pochodne przed gałęzią (pułapka 29); na ścianie rolę boku przejmuje wysokość
    const v = zm(mix(z, b, poz)), px = zm(max(max(abs(dFdx(s)), abs(dFdy(s))), .02)), py = zm(max(max(abs(dFdx(v)), abs(dFdy(v))), .02)), barwa = zm3(k.rgb), zar = zm3(vec3(0));
    const wMiescie = W ? zm(step(0, m.przeslo.sub(W.od)).mul(step(m.przeslo.sub(W.od), W.n - 1))) : null;
    // goły kadłub: wszystko, co patrzy w dół, i ściany od kosmosu; bez pasów, które same świecą
    const wDol = zm(step(n.z, -.08)), sciana = zm(step(3000, b).mul(step(z, -845)).mul(wDol.oneMinus()));
    If(max(wDol, sciana).greaterThan(.5).and(k.a.lessThan(.02)), () => {
      const f = zm(m.faza), pl = floor(vec2(f.div(PLYTA.dl), v.div(PLYTA.szer))).toVar(), numer = zm(los(pl.add(vec2(floor(m.przeslo.div(2)).mod(97).mul(16), 0)))), blisko = prog(60, 14, max(px, py)), zBliska = prog(7, 2, max(px, py));
      // Nowy materiał nie jest jaśniejszy od dawnego: ramy i spoiny są rowkami, a płyty różnią się tonem.
      barwa.mulAssign(mix(float(1), numer.mul(.22).add(.90), blisko)); barwa.mulAssign(max(co(f.add(5), RAMA.dl, 10, px), co(v.add(5), RAMA.szer, 10, py)).mul(-.55).add(1)); barwa.mulAssign(max(co(f.add(1), PLYTA.dl, 2, px), co(v.add(1), PLYTA.szer, 2, py)).mul(-.36).add(1));
      const q = vec2(fract(f.div(PLYTA.dl)).sub(.5).mul(PLYTA.dl), fract(v.div(PLYTA.szer)).sub(.5).mul(PLYTA.szer)).toVar(), obrys = max(abs(q.x).sub(KLAPA.dl), abs(q.y).sub(KLAPA.szer)).toVar(), klapa = step(numer, KLAPA.ile).mul(zBliska).toVar();
      barwa.assign(mix(barwa, barwa.mul(1.45).add(.012), prog(.4, -.4, obrys).mul(klapa).mul(.8))); barwa.mulAssign(prog(1.6, .5, abs(obrys)).mul(klapa).mul(-.75).add(1));
      const nocny = vec3(...CIEPLE), vP = v.sub(PASY.od), pas = zm(co(vP.add(PASY.szer / 2), PASY.co, PASY.szer, py).mul(wDol)); barwa.assign(mix(barwa, vec3(...MOSIADZ), pas.mul(.9))); zar.addAssign(vec3(...MOSIADZ).mul(pas).mul(.10));
      // lampy serwisowe na poziomym spodzie, rzadko: co drugi mosiężny pas, co pół przęsła, w sąsiednich rzędach na przemian
      const naSpodzie = zm(poz.mul(wDol)), COL = PASY.co * LAMPY.coPas, nrPasa = floor(vP.div(COL).add(.5)).toVar(), dv = vP.sub(nrPasa.mul(COL)).toVar(), ds = fract(f.div(LAMPY.co).add(nrPasa.mod(2).mul(.5))).sub(.5).mul(LAMPY.co).toVar(), odl2 = ds.mul(ds).add(dv.mul(dv)).toVar(), rL = max(max(px, py).mul(.75), LAMPY.r).toVar();
      swiatlo.addAssign(nocny.mul(float(1).div(odl2.div(LAMPY.plama * LAMPY.plama).add(1)).sub(.02).max(0)).mul(naSpodzie).mul(prog(LAMPY.co * .5, LAMPY.co * .15, max(px, py))).mul(1.5));
      zar.addAssign(nocny.mul(exp(odl2.div(rL.mul(rL)).mul(-1.6))).mul(float(LAMPY.r * LAMPY.r).div(rL.mul(rL))).mul(prog(160, 60, max(px, py))).mul(naSpodzie).mul(2.6));
      // Gołe lico: rysunek maszyn muru, żeby ściana przy porcie nie urywała się w gładką blachę.
      if (W) {
        const naLicu = zm(sciana.mul(poz.oneMinus()).mul(step(LICO.bok, b)).mul(tasma(z, LICO.dol, LICO.gora, py)).mul(wMiescie));
        If(naLicu.greaterThan(.01), () => {
          const x = abs(fract(f.div(KROK / 2)).sub(.5).mul(KROK / 2)).toVar(), tlo = barwa.mul(.62).toVar();
          for (const [zr, r, m2] of LICO.rury) { const t = z.sub(zr).div(r).toVar(), wal = float(1).sub(t.mul(t)).max(0).sqrt(); tlo.assign(mix(tlo, vec3(...(m2 ? MOSIADZ : STAL)).mul(wal.mul(.75).add(.25)), tasma(z, zr - r, zr + r, py).mul(.92))); }
          const pil = zm(tasma(x, LICO.pilastry[0] - LICO.pilastry[1], LICO.pilastry[0] + LICO.pilastry[1], px)), kresa = zm(tasma(x, LICO.pilastry[0] - 15, LICO.pilastry[0] + 15, px).mul(tasma(z, LICO.lampa[0] - LICO.lampa[1], LICO.lampa[0] + LICO.lampa[1], py)));
          tlo.assign(mix(tlo, vec3(.050, .070, .125), pil)); barwa.assign(mix(barwa, tlo, naLicu)); zar.addAssign(nocny.mul(kresa).mul(naLicu).mul(1.5)); swiatlo.addAssign(nocny.mul(float(1).div(x.sub(LICO.pilastry[0]).div(80).pow2().add(z.sub(LICO.lampa[0]).div(120).pow2()).add(1))).mul(naLicu).mul(.55));
        });
      }
      // Planeta świeci na spód i na ścianę od kosmosu; pod ringiem jest to jedyne światło dnia.
      swiatlo.addAssign(swiatloPlanety(P, n).mul(wDol.mul(1.7).add(.3)).add(vec3(.105, .125, .165).mul(wDol)));
      // Dolna linia światła: krawędź na z = −3900, jej bok po prostej od szerokości brzegu (`PROFILE_BRZEGU`).
      if (W) {
        const h = m.przeslo.sub(W.od).toVar(), i = floor(h).toVar(), wM = wMiescie, i0 = clamp(i, 0, W.n - 2).toVar(), w0 = tW.load(ivec2(int(i0.add(.5)), int(0))).r, w1 = tW.load(ivec2(int(i0.add(1.5)), int(0))).r, w = mix(float(W_PELNY), mix(w0, w1, h.sub(i0)), wM).toVar(), kraw = w.sub(mix(float(200), -200, clamp(float(8900).sub(w).div(3400), 0, 1))).toVar();
        const d = b.sub(kraw.add(70)).toVar(), dz = z.add(3872).toVar(), r2 = d.mul(d).add(dz.mul(dz)).toVar(); swiatlo.addAssign(nocny.mul(float(1).div(r2.div(95 * 95).add(1))).mul(wM).mul(1.25));
      }
    });
    return vec4(barwa.mul(mix(swiatlo, vec3(1.22), k.a)).add(zar), 1);
  })();
  // Żebra i płyty muru leżą kilkanaście metrów nad kadłubem, a głębia ze 100 km ma grubsze stopnie: kadłub ustępuje im tak samo jak pokład modułom (`poklad.js`).
  mat.polygonOffset = true; mat.polygonOffsetFactor = 1; mat.polygonOffsetUnits = 4;
  mat.map = mat.alphaMap = null; if (W) mat.addEventListener('dispose', () => W.t.dispose());
  return mat;
}
