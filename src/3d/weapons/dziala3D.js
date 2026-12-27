// Tempest, Yamato, działa pirackie i CIWS. Układ SCENY (x, −y gry, z), czas obrazu w sekundach.
// Bryła emisji = elipsoida obrotowa. Pudełko ogranicza rasteryzację, profil światła liczymy z promienia
// widoku w układzie elipsoidy. Wzdłuż osi lotu widać okrągłe jądro, także na skraju kadru perspektywy.
import * as THREE from 'three/webgpu';
import {
  Fn, vec2, vec3, vec4, float, uint, attributeArray, instanceIndex, varyingProperty, positionGeometry,
  cameraProjectionMatrix, cameraNear, modelViewMatrix, viewportSize, dot, cross, normalize, length, abs, step, mix,
  clamp, max, min, smoothstep, exp, texture, If
} from 'three/tsl';
import { fxRandom } from '../fx/fxRandom.js';
import { blendAddytywnePremul } from '../tsl/mieszanie.js';
import { zbierzZakres } from '../zakresyWysylki.js';

const MAKS = 16384, ZDARZENIA = 768, SNOP = 24;      // superkapitał Terra Novy: do ~400 żywych zdarzeń z samych jego luf
export const RDZEN = 0, STRUGA = 1, FALA = 2, PLAZMA = 3, SLAD = 4, OGIEN = 5;
// Półosie w j. świata. Szerokość świetlistego jądra to ułamek obwiedni. Długość nie rośnie
// z mnożnikiem zasięgu ani czasem klatki. Barwa w liniowym HDR.
const ION = { r: 0.09, g: 0.53, b: 2.8, promien: 5, dlugosc: 32, ogon: 85, piksele: 2.5, ciezki: false };
const PLASMA = { r: 0.04, g: 2.25, b: 2.1, promien: 10, dlugosc: 29, ogon: 154, piksele: 3.8, ciezki: true };

const KIEL = { r: 3.2, g: 1.04, b: 0.12, promien: 3.8, dlugosc: 19, ogon: 68, piksele: 2.2, ciezki: false };
const ROZPRUWACZ = { r: 3.8, g: 0.36, b: 0.043, promien: 8, dlugosc: 38, ogon: 128, piksele: 3.5, ciezki: true };
const VALKYRIE = { r: 2.85, g: 0.12, b: 2.9, promien: 4.8, dlugosc: 98, ogon: 480, piksele: 2.8, ciezki: true, szyna: true };
const VALKYRIE4 = { ...VALKYRIE, promien: 6.4, dlugosc: 128, ogon: 620, piksele: 3.4 };
const DEIMOS = { r: 4.7, g: 0.46, b: 0.055, promien: 8.6, dlugosc: 170, ogon: 820, piksele: 4.3, ciezki: true, szyna: true };
// Grot M-07: ten sam pocisk szynowy co Deimos, w skali niszczyciela.
const GROT = { ...DEIMOS };
const LADUNEK_DEIMOSA = { r: 3.8, g: 0.035, b: 0.04 };
const FLAK = { r: 3.8, g: 1.65, b: 0.25, promien: 4.2, dlugosc: 32, ogon: 107, piksele: 2.5 };
const PHOBOS = { r: 4.6, g: 0.018, b: 0.19, wiazka: 5.2, luna: [0.41, 0.003, 0.012] };
const PD = { r: 3.25, g: 0.085, b: 0.16, wiazka: 2.35 };
const HYDRA = { r: 3.1, g: 0.58, b: 0.15 };
const FULMEN = { r: 0.1, g: 0.95, b: 4.4 };          // wyrzut grotu plazmy z komory
// Kula laserowa Terra Novy stoi wiązką na celu: seria impulsów co `okres` s (5 kroków fizyki, `burstDelay` karty). Każdy narasta i gaśnie
// przez dwa okresy, a suma dwóch sąsiednich jest stała, więc wiązka nie miga.
const ORBIS = { r: 0.2, g: 1.15, b: 4.6, wiazka: 9.5, okres: 1 / 12 };
const ORBIS_L = { ...ORBIS, wiazka: 5.8 };          // kula pancernika
const ORBIS_MAIOR = { ...ORBIS, wiazka: 19 };       // wielka kula superkapitału
const ORBIS_MINOR = { r: 0.12, g: 0.85, b: 4.2, wiazka: 3.9, luna: [0.008, 0.05, 0.3] };

export function profilDziala(rodzina, id) {
  if (id === 'mars_valkyrie') return VALKYRIE;
  if (id === 'mars_valkyrie4') return VALKYRIE4;
  if (id === 'mars_deimos') return DEIMOS;
  if (id === 'mars_grot') return GROT;
  if (id === 'mars_flak') return FLAK;
  if (id === 'mars_phobos') return PHOBOS;
  if (id === 'mars_pd') return PD;
  if (id === 'tn_orbis') return ORBIS;
  if (id === 'tn_orbis_l') return ORBIS_L;
  if (id === 'tn_orbis_g') return ORBIS_MAIOR;
  if (id === 'tn_orbis_m') return ORBIS_MINOR;
  if (id === 'pirate_fang') return KIEL;
  if (id === 'pirate_ripper') return ROZPRUWACZ;
  return rodzina === 'tempest' ? ION : rodzina === 'yamato' ? PLASMA : null;
}

function skala(profil, rozmiar) {
  if (profil === DEIMOS) return 1.72;
  if (profil === GROT) return 1.15;
  if (profil === VALKYRIE) return 0.94;
  if (profil === VALKYRIE4) return 1.4;
  if (profil === ORBIS) return 1.7;
  if (profil === ORBIS_MAIOR) return 2.7;
  if (profil === FULMEN) return rozmiar === 'L' ? 4 : rozmiar === 'S' ? 1.15 : 1.8;
  if (profil === PLASMA && rozmiar === 'Capital') return 1.65;
  if (profil.ciezki) return rozmiar === 'Capital' ? 1.32 : 1;
  return rozmiar === 'L' ? 1.22 : rozmiar === 'S' ? 0.76 : 1;
}

function material(bufor, szum) {
  // Światło pisze alfę 0, więc dodaje się jak dawniej. Dym i ślad dział ciężkich piszą krycie: same świecące efekty
  // giną na tle jasnej planety.
  const m = blendAddytywnePremul(new THREE.NodeMaterial());
  m.blendDst = THREE.OneMinusSrcAlphaFactor;
  m.name = 'dziala3D';
  m.transparent = true;
  m.depthTest = true;
  m.depthWrite = false;
  m.lights = m.fog = false;
  const lokalny = varyingProperty('vec3', 'vDzP');
  const promien = varyingProperty('vec3', 'vDzRay');
  const barwa = varyingProperty('vec4', 'vDzRGB');
  const param = varyingProperty('vec4', 'vDzParam');
  const wymiar = varyingProperty('vec4', 'vDzWym');    // ślad: półoś, promień pudła, głębokość środka, jej zmiana ku czołu
  // Rozmiar piksela w j. świata na jednostkę głębokości (w orto stały).
  const pxNaGlebokosc = () => float(2).div(max(abs(cameraProjectionMatrix.element(1).y).mul(viewportSize.y), 1));
  m.positionNode = Fn(() => {
    const i = instanceIndex.mul(uint(4)).toVar();
    const p = bufor.element(i).toVar();                  // środek, półoś wzdłuż
    const d = bufor.element(i.add(uint(1))).toVar();     // oś, promień
    const k = bufor.element(i.add(uint(3))).toVar();     // minimum px, wiek, ziarno, jasność bieli
    const bok = normalize(cross(mix(vec3(0, 0, 1), vec3(0, 1, 0), step(0.9, abs(d.z))), d.xyz)).toVar();
    const gora = cross(d.xyz, bok).toVar();
    const s = modelViewMatrix.mul(vec4(p.xyz, 1)).xyz.toVar();
    const ortho = cameraProjectionMatrix.element(3).w;
    const px = mix(max(s.z.negate(), 1), float(1), ortho).mul(2).div(max(abs(cameraProjectionMatrix.element(1).y).mul(viewportSize.y), 1));
    const slad = step(3.5, bufor.element(i.add(uint(2))).w).mul(step(bufor.element(i.add(uint(2))).w, 4.5)).toVar();
    const a = max(p.w, 0.001).toVar();
    // Ślad ma tysiące jednostek. Pudło musi pomieścić najmniejszą szerokość na dalszym końcu.
    const osZ = modelViewMatrix.mul(vec4(d.xyz, 0)).z.mul(a).toVar();
    const pxDalej = mix(max(s.z.negate().add(abs(osZ)), 1), float(1), ortho).mul(pxNaGlebokosc());
    const r = mix(clamp(k.x.mul(px), d.w, d.w.mul(6)), max(d.w, k.x.mul(pxDalej).mul(3)), slad).toVar();
    wymiar.assign(vec4(a, r, s.z, osZ));
    // Oko w pudle śladu (linia mija kamerę) widzi same tylne ściany, a materiał rysuje przednie. Odbicie jednej osi
    // zamienia je miejscami bez drugiego pipeline'u.
    const oko = s.xyz.negate().toVar(), zapas = cameraNear.mul(2).toVar();
    const wPudle = slad.mul(float(1).sub(ortho))
      .mul(step(abs(dot(oko, modelViewMatrix.mul(vec4(d.xyz, 0)).xyz)), a.add(zapas)))
      .mul(step(abs(dot(oko, modelViewMatrix.mul(vec4(bok, 0)).xyz)), r.add(zapas)))
      .mul(step(abs(dot(oko, modelViewMatrix.mul(vec4(gora, 0)).xyz)), r.add(zapas)));
    const q = positionGeometry.mul(vec3(1, float(1).sub(wPudle.mul(2)), 1)).toVar();
    const offset = d.xyz.mul(q.x.mul(a)).add(bok.mul(q.y.mul(r))).add(gora.mul(q.z.mul(r))).toVar();
    // Rzut promienia na lokalne osie. Normalizacja dopiero po interpolacji w pikselu.
    const ray = mix(s.add(modelViewMatrix.mul(vec4(offset, 0)).xyz), vec3(0, 0, -1), ortho).toVar();
    const v = vec3(dot(ray, modelViewMatrix.element(0).xyz), dot(ray, modelViewMatrix.element(1).xyz), dot(ray, modelViewMatrix.element(2).xyz)).toVar();
    promien.assign(vec3(dot(v, d.xyz), dot(v, bok), dot(v, gora)).div(vec3(a, r, r)));
    lokalny.assign(q);
    barwa.assign(bufor.element(i.add(uint(2))));
    param.assign(k);
    return p.xyz.add(offset);
  })();
  m.fragmentNode = Fn(() => {
    const ray = normalize(promien).toVar();
    const q = lokalny.sub(ray.mul(dot(lokalny, ray))).toVar();  // punkt promienia najbliższy środkowi
    const rr = clamp(dot(q, q), 0, 1).toVar();
    const profil = barwa.w;
    const c = vec3(0).toVar();
    const krycie = float(0).toVar();
    If(profil.lessThan(1.5), () => {
      // Rozkład na składowe wzdłuż i w poprzek RZUTU osi w jednostkowej kuli.
      // Przy widoku wzdłuż lufy udział osi płynnie spada do zera, zostaje przekrój kołowy.
      const rdzen = float(1).sub(step(0.5, profil));
      const wzdluz = q.x.div(max(0.001, dot(ray.yz, ray.yz)).sqrt()).clamp(-1, 1).toVar();
      const osiowo = wzdluz.mul(wzdluz);
      const bok = max(0, rr.sub(osiowo));
      const f = wzdluz.mul(0.5).add(0.5);
      const u = mix(f.mul(f).mul(1.7), float(1), rdzen);
      const peak = exp(bok.mul(-18).sub(osiowo.mul(rdzen).mul(3.2)));
      const glow = exp(rr.mul(-5.4));
      c.assign(barwa.rgb.mul(peak.mul(1.6).add(glow.mul(0.42))).mul(u)
        .add(vec3(1, 0.98, 0.93).mul(peak.mul(peak)).mul(param.w)));
    }).ElseIf(profil.greaterThan(4.5), () => {
      // Kłąb rozżarzonego gazu. Temperatura z grubości kuli na promieniu i szumu na jej przedniej stronie,
      // z wiekiem spada: biel cofa się do środka, brzeg rwie się na strzępy. Ułamek typu ponad 5 to dym po ogniu
      // (5,5 = pełny): ogień gaśnie wtedy w połowie życia, resztę zajmuje stygnący dym.
      const gruby = max(0, float(1).sub(rr)).sqrt().toVar();
      const przod = q.sub(ray.mul(gruby)).toVar();
      const t = param.y, z = param.z, dym = clamp(profil.sub(5).mul(2), 0, 1).toVar();
      const to = min(1, t.mul(dym.mul(1.05).add(1))).toVar();
      const n = texture(szum, przod.xy.mul(0.42).add(vec2(z.mul(3.7), z.mul(1.9).sub(t.mul(0.21))))).level(0).g.mul(0.5)
        .add(texture(szum, przod.zy.mul(0.61).add(vec2(t.mul(0.17).add(z), z.mul(5.1)))).level(0).r.mul(0.3))
        .add(texture(szum, przod.xz.mul(1.7).add(vec2(z.mul(2.3), t.mul(-0.4)))).level(0).g.mul(0.2)).toVar();
      const cieplo = gruby.mul(1.25).add(n.sub(0.5).mul(1.75)).sub(to.mul(1.4)).toVar();
      const cialo = smoothstep(-0.05, 0.85, cieplo).mul(float(1).sub(to)).mul(float(1).sub(to.mul(0.55)));
      const biel = smoothstep(0.72, 1.35, cieplo).toVar();
      c.assign(barwa.rgb.mul(cialo).mul(n.mul(0.9).add(0.35)).add(barwa.rgb.add(vec3(1, 0.96, 0.9)).mul(biel.mul(param.w))));
      const klab = smoothstep(0.12, 0.95, gruby.mul(1.15).add(n.sub(0.5).mul(1.7)).sub(t.mul(0.42)));
      krycie.assign(klab.mul(dym).mul(smoothstep(0.04, 0.3, t)).mul(float(1).sub(smoothstep(0.42, 1, t))).mul(0.62));
      c.addAssign(vec3(0.05, 0.047, 0.046).mul(n.mul(1.2).add(0.4)).mul(krycie));
    }).ElseIf(profil.greaterThan(3.5), () => {
      // Ślad pocisku. Najbliższy punkt osi na promieniu widoku, a w nim czas od przelotu: nowszy ku czołu.
      const V = vec3(ray.x.mul(wymiar.x), ray.yz.mul(wymiar.y)).toVar();
      const Q = vec3(lokalny.x.mul(wymiar.x), lokalny.yz.mul(wymiar.y)).toVar();
      const naOsi = lokalny.x.sub(ray.x.mul(dot(lokalny.yz, ray.yz)).div(max(dot(ray.yz, ray.yz), 1e-7))).clamp(-1, 1).toVar();
      const P = vec3(naOsi.mul(wymiar.x), 0, 0).toVar();
      const D = Q.add(V.mul(dot(P.sub(Q), V).div(max(dot(V, V), 1e-9)))).sub(P).toVar();
      // Smuga mijająca oko o kilka jednostek zalewała cały ekran, więc jej odcinek tuż przy kamerze gaśnie.
      const odOka = length(P.sub(Q).add(promien.mul(vec3(wymiar.x, wymiar.y, wymiar.y))));
      const przyOku = max(smoothstep(20, 170, odOka), cameraProjectionMatrix.element(3).w).toVar();
      const droga = naOsi.add(1).mul(wymiar.x).toVar();                 // od lufy, w j. świata
      const wiek = param.y.add(float(1).sub(naOsi).mul(0.5).mul(param.w)).toVar();
      const w = clamp(wiek, 0, 1).toVar();
      const z = param.z;
      const n = texture(szum, vec2(droga.div(560).add(z.mul(7.3)), z.mul(3.1))).level(0).g.toVar();
      const drobny = texture(szum, vec2(droga.div(130).sub(z.mul(4.7)), z.mul(1.3).add(w.mul(0.12)))).level(0).r;
      const bok = normalize(cross(vec3(1, 0, 0), V).add(vec3(0, 1e-6, 0))).toVar();
      const obok = dot(D, bok).toVar();
      const fala = n.sub(0.5).mul(w.sqrt()).mul(wymiar.y).mul(0.5);
      const dd = max(0, dot(D, D).sub(obok.mul(obok))).add(obok.add(fala).mul(obok.add(fala))).toVar();
      const px = mix(max(wymiar.z.add(wymiar.w.mul(naOsi)).negate(), 1), float(1), cameraProjectionMatrix.element(3).w).mul(pxNaGlebokosc()).toVar();
      const R = max(wymiar.y.mul(w.sqrt().mul(0.26).add(0.1)), px.mul(param.x)).toVar();
      const G = max(wymiar.y.mul(0.075), px.mul(0.62)).toVar();
      const zanik = float(1).sub(w).toVar();
      // Od razu za czołem grudki, potem przerwy, na końcu pojedyncze smużki gazu.
      const strzepy = mix(float(1), smoothstep(w.sub(0.2), w.add(0.34), n.mul(0.6).add(drobny.mul(0.4))), smoothstep(0.015, 0.3, w));
      // Za czołem linia szybko przygasa, a słaba resztka dogasa do końca życia. Kilka luf leży na jednym pikselu
      // i równa jasność na całej długości wyglądała jak laser.
      const cialo = exp(dd.div(R.mul(R)).negate()).mul(exp(w.mul(-8)).mul(0.78).add(zanik.mul(zanik).mul(0.22))).mul(strzepy);
      const zar = exp(dd.div(G.mul(G)).negate()).mul(exp(w.mul(-22))).toVar();
      c.assign(barwa.rgb.mul(cialo.add(zar.mul(1.2))).add(vec3(1, 0.97, 0.93).mul(zar.mul(1.1)))
        .mul(smoothstep(0, 46, droga)).mul(step(wiek, 1)).mul(przyOku)
        // Pudło kończy się na czole, więc bez tego poświata miałaby prosto ucięty koniec.
        .mul(smoothstep(0, R.mul(1.6), float(1).sub(naOsi).mul(wymiar.x))));
      krycie.assign(min(0.5, max(c.r, max(c.g, c.b)).mul(0.42)));
      rr.assign(clamp(dot(D, D).div(wymiar.y.mul(wymiar.y)), 0, 1));
    }).Else(() => {
      // Front fali i stygnąca plazma. Szum przywiązany do osi bryły, z ruchem od podstawy do czoła.
      const uv = q.yz.add(q.x.mul(0.31)).mul(0.29).add(param.z).sub(param.y.mul(0.34));
      const n = texture(szum, uv).level(0).g.mul(0.68).add(texture(szum, uv.mul(2.71)).level(0).r.mul(0.32)).toVar();
      const front = rr.sub(0.65).add(n.sub(0.5).mul(0.25)).toVar();
      const fala = exp(front.mul(front).mul(-105)).mul(n.mul(n).mul(3));
      const chmura = exp(rr.mul(-3.8)).mul(smoothstep(0.2, 0.78, n));
      c.assign(barwa.rgb.mul(mix(fala, chmura, step(2.5, profil))));
    });
    const brzeg = float(1).sub(smoothstep(0.8, 1, rr)).toVar();
    return vec4(c.mul(brzeg), krycie.mul(brzeg));
  })();
  return m;
}

// Kierunki raz przy trafieniu. Stożek na zewnątrz płyty, również przy trafieniu pionowym.
export function snop(e, dookola = false) {
  const nx = e.dx, ny = e.dy, nz = e.dz;
  const l = Math.sqrt(nx * nx + ny * ny);
  const bx = l > 1e-6 ? -ny / l : 1, by = l > 1e-6 ? nx / l : 0;
  const v = e.strugi;
  for (let i = 0; i < e.n; i++) {
    const a = fxRandom.next() * 2 * Math.PI;
    const c = dookola ? 2 * fxRandom.next() - 1 : 0.06 + 0.94 * fxRandom.next();
    const s = Math.sqrt(1 - c * c);
    const u = s * Math.cos(a), w = s * Math.sin(a), j = i * 4;
    v[j] = nx * c + bx * u - nz * by * w;
    v[j + 1] = ny * c + by * u + nz * bx * w;
    v[j + 2] = nz * c + (nx * by - ny * bx) * w;
    v[j + 3] = 0.32 + 0.68 * fxRandom.next();
  }
}

export class Dziala3D {
  constructor(scena, szum, swiatla) {
    this.swiatla = swiatla;
    this.bufor = attributeArray(MAKS * 4, 'vec4').setName('dziala3D');
    this.dane = this.bufor.value.array;
    this.mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), material(this.bufor, szum));
    this.mesh.name = 'dziala3D';
    this.mesh.renderOrder = 56;
    this.mesh.frustumCulled = false;
    this.mesh.count = 2;
    scena.add(this.mesh);
    this.zdarzenia = Array.from({ length: ZDARZENIA }, () => ({
      profil: null, traf: false, pelne: false, capital: false, srodek: false, czas: 0, zycie: 0, skala: 1, ziarno: 0,
      x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, vx: 0, vy: 0, vz: 0,
      px: 0, py: 0, pz: 0, u: 0, dl: 0,
      n: 0, strugi: new Float32Array(SNOP * 4)
    }));
    this.wlaczone = true;
    this.ciezkie = null;    // nowa gra: `DzialaCiezkie` (działa klasy Capital i Yamato L), dema bez niej
    this.reset();
  }

  /** Wygląd działa ciężkiego, gdy jego efekty są podpięte i włączone (F2), inaczej undefined. */
  _ciezki(profil) { return this.ciezkie?.wlaczone ? this.ciezkie.wyglad(profil) : undefined; }

  reset() {
    this.ciezkie?.reset();
    this.ile = this.aktywne = this.glowa = 0;
    this.mesh.visible = false;
  }

  // Kilka luf trafia w ten sam fragment poszycia w ciągu paru kroków. Wspólny wyrzut
  // i światło, osobne błyski. Porównanie w miejscu, do którego przesunął się pierwszy ślad.
  _bliskiWyrzut(profil, czas, x, y, z, dx, dy, dz) {
    const r = profil.ciezki ? 95 : 36;
    for (let i = 0; i < this.aktywne; i++) {
      const e = this.zdarzenia[(this.glowa + ZDARZENIA - 1 - i) % ZDARZENIA];
      const t = czas - e.czas;
      if (t > 0.06) break;
      if (!e.traf || !e.n || e.profil !== profil || e.dx * dx + e.dy * dy + e.dz * dz <= 0) continue;
      const a = x - e.x - t * e.vx, b = y - e.y - t * e.vy, c = z - e.z - t * e.vz;
      if (a * a + b * b + c * c < r * r) return true;
    }
    return false;
  }

  zdarzenie(profil, rozmiar, traf, czas, x, y, z, dx, dy, dz, vx, vy, vz, pelne, lufa = -1, oderwane = 0, wieza = 0) {
    const W = this._ciezki(profil);
    if (W) {
      if (traf) this.ciezkie.trafienie(W, rozmiar, czas, x, y, z, dx, dy, dz, vx, vy, vz, pelne, false, oderwane);
      else this.ciezkie.wylot(W, rozmiar, czas, x, y, z, dx, dy, dz, vx, vy, vz, pelne, lufa, wieza);
      return;
    }
    if (traf && pelne && this._bliskiWyrzut(profil, czas, x, y, z, dx, dy, dz)) pelne = false;
    const e = this.zdarzenia[this.glowa];
    this.glowa = (this.glowa + 1) % ZDARZENIA;
    if (this.aktywne < ZDARZENIA) this.aktywne++;
    const l = Math.sqrt(dx * dx + dy * dy + dz * dz);
    e.dx = l > 1e-6 ? dx / l : 0; e.dy = l > 1e-6 ? dy / l : 0; e.dz = l > 1e-6 ? dz / l : 1;
    e.x = x; e.y = y; e.z = z; e.vx = vx; e.vy = vy; e.vz = vz;
    e.profil = profil; e.traf = traf; e.pelne = pelne; e.czas = czas;
    e.dl = l;
    e.capital = profil === PLASMA && rozmiar === 'Capital';
    e.srodek = lufa === 1 || lufa < 0; // demo przesyła błysk bez numeru lufy
    e.ziarno = fxRandom.next();
    if (profil.ciws) {
      e.skala = (rozmiar === 'S' ? 1 : 1.2) * profil.s;
      e.zycie = traf ? 0.235 : 0.135;
      e.n = pelne ? (traf ? 8 : profil.iskry) : 0;
      // W przestrzeni migawka daje zerową normalną. Iskry rozchodzą się wokół celu we wszystkich osiach.
      if (e.n) snop(e, traf && l < 1e-6);
      return;
    }
    e.skala = skala(profil, rozmiar) * (profil.ciezki ? 1 : 0.48);
    e.zycie = traf ? (profil.ciezki ? 0.62 : 0.31) : (profil.ciezki ? 0.16 : 0.085);
    if (e.capital) e.zycie = traf ? 0.79 : 0.24;
    e.n = pelne && traf ? (profil.ciezki ? SNOP : 10) : 0;
    if (profil.wiazka) {
      e.zycie = traf ? 0.21 : 0.09;
      e.n = Math.min(e.n, profil === PD ? 3 : 7);
      if (profil.okres) e.zycie = traf ? 0.27 : 2 * profil.okres;
      if (profil === ORBIS_MINOR) e.zycie = traf ? 0.23 : 0.13;
    }
    if (profil === FLAK && traf) { e.skala = 0.87; e.zycie = 0.43; e.n = pelne ? SNOP : 0; }
    if (profil === HYDRA && traf) { e.skala = 0.54; e.zycie = 0.26; e.n = pelne ? 12 : 0; }
    if (e.n) snop(e, profil === FLAK || profil === HYDRA);
  }

  /** Rozbicie pocisku działa ciężkiego o pole tarczy. Falę na polu rysuje moduł tarcz. */
  trafieniePola(profil, rozmiar, czas, x, y, z, nx, ny, nz, vx, vy, vz, pelne, pole = 0, plat = null) {
    const W = this._ciezki(profil);
    if (W) this.ciezkie.trafienie(W, rozmiar, czas, x, y, z, nx, ny, nz, vx, vy, vz, pelne, true, 0, pole, plat);
    return !!W;
  }

  hydra(rozdzial, czas, x, y, z, dx, dy, dz, vx, vy, vz) {
    this.zdarzenie(HYDRA, 'M', rozdzial, czas, x,y,z, dx,dy,dz, vx,vy,vz, true);
  }

  /** Grot plazmy Terra Novy wychodzi z komory krótkim niebieskim błyskiem. */
  fulmen(rozmiar, czas, x, y, z, dx, dy, dz, vx, vy, vz) {
    this.zdarzenie(FULMEN, rozmiar, false, czas, x, y, z, dx, dy, dz, vx, vy, vz, true);
  }

  poczatek(ox, oy) {
    this.ile = 0;
    this.ox = ox; this.oy = oy;
  }

  _bryla(x, y, z, dx, dy, dz, a, r, typ, red, green, blue, px, t, seed, biel) {
    if (this.ile >= MAKS) return;
    const i = this.ile++ * 16, d = this.dane;
    d[i] = x - this.ox; d[i + 1] = y - this.oy; d[i + 2] = z; d[i + 3] = a;
    d[i + 4] = dx; d[i + 5] = dy; d[i + 6] = dz; d[i + 7] = r;
    d[i + 8] = red; d[i + 9] = green; d[i + 10] = blue; d[i + 11] = typ;
    d[i + 12] = px; d[i + 13] = t; d[i + 14] = seed; d[i + 15] = biel;
  }

  pocisk(p, rozmiar, x, y, z, vx, vy, vz, wiek, seed, czas = 0, st = null, ix = 0, iy = 0, iz = 0) {
    const W = st && this._ciezki(p);
    if (W) { this.ciezkie.pocisk(W, rozmiar, czas, x, y, z, vx, vy, vz, wiek, seed, st, ix, iy, iz); return; }
    const v = Math.sqrt(vx * vx + vy * vy + vz * vz);
    if (!(v > 0) || !(wiek > 0)) return;
    const dx = vx / v, dy = vy / v, dz = vz / v;
    if (p.ciws) {
      // Krótki, rozgrzany czubek nad zwężającym się śladem. Obie bryły kończą się w punkcie
      // z migawki. Stałe ziarno pocisku różnicuje serię bez migotania przy zmianie liczby klatek.
      const k = rozmiar === 'S' ? 1 : 1.2, droga = v * wiek;
      const a = Math.min(droga, k * p.dl * 0.62) * 0.5;
      const h = Math.min(droga, k * p.ogon * (0.82 + 0.36 * seed)) * 0.5;
      const r = k * p.szer * 0.85, c = p.kolor, moc = 0.48 + 0.32 * seed;
      this._bryla(x - dx * a, y - dy * a, z - dz * a, dx, dy, dz, a, r, RDZEN,
        c[0] * moc, c[1] * moc, c[2] * moc, p.minPx, wiek, seed, 1.8 * moc);
      this._bryla(x - dx * h, y - dy * h, z - dz * h, dx, dy, dz, h, r * 0.67, STRUGA,
        c[0] * moc, c[1] * moc * 0.73, c[2] * moc * 0.51, p.minPx * 0.75, wiek, seed, 0);
      return;
    }
    const k = skala(p, rozmiar), capital = p === PLASMA && rozmiar === 'Capital';
    const droga = v * wiek, r = p.promien * k, a = Math.min(droga, p.dlugosc * k) * 0.5;
    const h = Math.min(droga, p.ogon * k) * 0.5;
    this._bryla(x - dx * a, y - dy * a, z - dz * a, dx, dy, dz, a, r, RDZEN, p.r, p.g, p.b, capital ? 5 : p.piksele, wiek, seed, capital ? 5 : 3.6);
    this._bryla(x - dx * h, y - dy * h, z - dz * h, dx, dy, dz, h, r * 0.58, STRUGA, p.r * 0.46, p.g * 0.46, p.b * 0.46, capital ? 2.4 : 1.65, wiek, seed, 0);
    if (p.szyna) {
      // Rozgrzany sabot z rozszerzającym się pierścieniem tuż za grotem.
      this._bryla(x-dx*a,y-dy*a,z-dz*a, dx,dy,dz, a*0.85,r*0.48, RDZEN, 4,3.8,3.6, 1.4,wiek,seed,4);
      this._bryla(x-dx*a,y-dy*a,z-dz*a, dx,dy,dz, r*0.7,r*2.7, FALA, p.r,p.g,p.b, 0,wiek,seed,0);
    }
    if (p === PLASMA) {
      const q = h * 0.54;
      this._bryla(x - dx * q, y - dy * q, z - dz * q, dx, dy, dz, q, r * (capital ? 1.65 : 1.3), PLAZMA, 0.03, 0.74, capital ? 1.6 : 0.92, 0, wiek * 5, seed, 0);
    }
    this.swiatla.point(x, -y, p.r, p.g, p.b, p.ciezki ? 1.4 : 0.48, (p.ciezki ? 210 : 95) * k, z);
  }

  _ciws(e) {
    const p = e.profil, u = e.u, f = 1 - u, k = e.skala, x = e.px, y = e.py, z = e.pz;
    const dx = e.dx, dy = e.dy, dz = e.dz, seed = e.ziarno;
    const blask = Math.max(0, 1 - u * (e.traf ? 3.2 : 2.6));
    const b = blask * blask * (0.74 + 0.52 * seed);
    const cieplo = f * f, c = p.zar, sw = p.blysk;
    const r = k * (e.traf ? 7 + 20 * u : 3.4 + 2.6 * blask);
    // Impuls i żar pomiędzy kolejnymi błyskami, jeden wpis również po wyczerpaniu budżetu.
    this._bryla(x, y, z, dx, dy, dz, r, r, RDZEN,
      sw[0] * b + c[0] * cieplo, sw[1] * b + c[1] * cieplo, sw[2] * b + c[2] * cieplo,
      e.traf ? 4.8 : 3.2, u, seed, b * 3);
    if (!e.pelne) return;
    if (blask > 0) {
      if (e.traf) {
        const a = k * (13 + 36 * Math.sqrt(u));
        this._bryla(x, y, z, dx, dy, dz, a, a, PLAZMA, 2.4 * b, 0.48 * b, 0.035 * b, 6, u, seed, 0);
      } else {
        const a = (7 + 5 * seed) * k * (0.55 + blask * 0.45), pl = p.plomien;
        this._bryla(x + dx * a, y + dy * a, z + dz * a, -dx, -dy, -dz, a, k * 5, STRUGA,
          pl[0] * blask, pl[1] * blask, pl[2] * blask, 1.9, u, seed, 0);
      }
      if (e.traf || seed < p.swiatlo) this.swiatla.point(x, -y, 1, 0.43, 0.12, 2.5 * b, k * (e.traf ? 104 : 69), z);
    }
    if (u === 0) return;
    // Wylot rozrzuca krótkie igły. Przy trafieniu dłuższe odpryski gasną od bieli do miedzi.
    const v = e.strugi, droga = k * (e.traf ? 79 : 27) * (1 - Math.exp(-2.6 * u));
    const jasnosc = cieplo * Math.min(1, u * 15);
    for (let i = 0; i < e.n; i++) {
      const j = i * 4, sx = v[j], sy = v[j + 1], sz = v[j + 2], w = v[j + 3];
      const l = w * droga, a = Math.min(l, k * (e.traf ? 12 : 5) * w * f), moc = jasnosc * (w + 0.25);
      this._bryla(x + sx * l, y + sy * l, z + sz * l, sx, sy, sz, a, k * (e.traf ? 1.25 : 0.59), STRUGA,
        3.8 * moc, (1.7 * f + 0.14) * moc, f * f * 0.36 * moc, e.traf ? 1.55 : 0.78, u, w, moc * f);
    }
  }

  // Trzy wąskie strugi w osiach luf. Tylko środkowa daje wspólną falę i oświetla pokład,
  // żeby trzy nakładające się błyski nie zasłaniały całej wieży.
  _wylotCapital(e) {
    const u = e.u, f = 1 - u, k = e.skala, moc = f * f;
    const x = e.px, y = e.py, z = e.pz, dx = e.dx, dy = e.dy, dz = e.dz;
    if (!e.pelne) {
      this._bryla(x, y, z, dx, dy, dz, 12 * k, 6 * k, RDZEN, 0.08 * moc, 1.8 * moc, 2.4 * moc, 3, u, e.ziarno, moc);
      return;
    }
    const a = k * (e.srodek ? 34 : 24) * (0.7 + 0.6 * Math.sqrt(u));
    this._bryla(x + dx * a, y + dy * a, z + dz * a, -dx, -dy, -dz, a, k * (2.35 + 2.4 * u), STRUGA,
      0.045 * moc, 2.1 * moc, 3.6 * moc, 2.3, u, e.ziarno, 0.8 * moc);
    if (!e.srodek) return;
    const h = k * (5 + 21 * u), r = k * (7 + 33 * (1 - moc));
    this._bryla(x + dx * h, y + dy * h, z + dz * h, dx, dy, dz, r * 0.28, r, FALA,
      0.08 * moc, 1.18 * moc, 1.65 * moc, 0, u, e.ziarno, 0);
    this._bryla(x, y, z, dx, dy, dz, r, r, PLAZMA, 0.06 * moc, 2.25 * moc, 3.1 * moc, 5, u, e.ziarno, 0);
    this.swiatla.point(x, -y, 0.06, 2.25, 2.4, 7 * moc, 172 * k, z);
  }

  // Krótki impuls wzdłuż rzeczywistego odcinka z rdzenia, także gdy wylot jest poza ekranem.
  _impuls(e) {
    const p = e.profil, x = e.px, y = e.py, z = e.pz, u = e.u;
    const dx = e.dx, dy = e.dy, dz = e.dz, l = e.dl;
    if (!(l > 0)) return;
    const n = Math.ceil(l / 510) + 1, a = l / (n+0.8), f = (1-u*u), r = p.wiazka*(1-0.44*u);
    for (let i = 0; i < n; i++) {
      const t = (i+0.9)*a, px = x+dx*t, py = y+dy*t, pz = z+dz*t;
      this._bryla(px,py,pz, dx,dy,dz, a*1.1,r, RDZEN, p.r*f,p.g*f,p.b*f, p === PD ? 1.4 : 2.25,u,0,0.43*f);
      if (p.luna && e.pelne)
        this._bryla(px,py,pz, dx,dy,dz, a*1.12,r*3.4, RDZEN, p.luna[0]*f,p.luna[1]*f,p.luna[2]*f, 0,u,0,0);
    }
    if (!e.pelne) return;
    this._bryla(x,y,z, dx,dy,dz, 5*r,3*r, RDZEN, p.r*f,p.g*f,p.b*f, 3.2,u,0,2*f);
    this.swiatla.point(x,-y,p.r,p.g,p.b,f*1.2,22*r,z);
  }

  // Wiązka kuli laserowej: białe jądro, ciało w barwie broni, szeroka łuna i jaśniejsze węzły biegnące ku celowi.
  _wiazkaOrbis(e, czas) {
    const p = e.profil, x = e.px, y = e.py, z = e.pz, dx = e.dx, dy = e.dy, dz = e.dz, l = e.dl;
    const s = Math.sin(Math.PI * e.u), f = s * s;
    if (!(l > 0) || !(f > 0.002)) return;
    const n = Math.ceil(l / 510) + 1, a = l / (n + 0.8), r = p.wiazka;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.9) * a, px = x + dx * t, py = y + dy * t, pz = z + dz * t;
      this._bryla(px, py, pz, dx, dy, dz, a * 1.1, r, RDZEN, p.r * f, p.g * f, p.b * f, 2.6, 0, 0, 1.3 * f);
      if (e.pelne) this._bryla(px, py, pz, dx, dy, dz, a * 1.12, r * 3.5, RDZEN, 0.012 * f, 0.075 * f, 0.36 * f, 0, 0, 0, 0);
    }
    if (!e.pelne) return;
    // Węzły liczone z czasu obrazu, nie z wieku impulsu: sąsiednie impulsy rysują je w tym samym miejscu.
    const krok = 900, faza = (czas * 7000) % krok;
    for (let d = faza + 120; d < l - 120 && d < 6 * krok; d += krok)
      this._bryla(x + dx * d, y + dy * d, z + dz * d, dx, dy, dz, 150, r * 1.35, RDZEN, p.r * 0.55 * f, p.g * 0.55 * f, p.b * 0.55 * f, 2.6, 0, 0, 0.7 * f);
    this._bryla(x, y, z, dx, dy, dz, 2.4 * r, 1.9 * r, RDZEN, p.r * f, p.g * f, p.b * f, 3.4, 0, 0, 1.6 * f);
    this.swiatla.point(x, -y, p.r, p.g, p.b, f * 1.1, 24 * r, z);
  }

  // Ładowanie kuli: soczewka rozpala się od środka, a wokół osi zbiegają się do niej włókna światła.
  _ladowanieOrbis(x, y, z, dx, dy, dz, u, k = 1) {
    const p = ORBIS, moc = 0.1 + 0.9 * u * u, r = (5 + 9 * u) * k;
    this._bryla(x, y, z, dx, dy, dz, 1.2 * r, r, RDZEN, p.r * moc, p.g * moc, p.b * moc, 3, u, 0, 1.1 * moc);
    const h = Math.sqrt(dx * dx + dy * dy), nx = h ? -dy / h : 1, ny = h ? dx / h : 0;
    for (let i = 0; i < 9; i++) {
      const t = (u * 2.2 + i * 0.618) % 1, kat = i * 2.4 + u * 3, c = Math.cos(kat), a = Math.sin(kat);
      const sx = nx * c - dz * ny * a, sy = ny * c + dz * nx * a, sz = h * a;
      const d = (9 + 52 * (1 - t)) * k, j = moc * t * 0.7;
      this._bryla(x + sx * d + dx * 6 * k, y + sy * d + dy * 6 * k, z + sz * d + dz * 6 * k, -sx, -sy, -sz, 13 * k, 1.6 * k, STRUGA, p.r * j, p.g * j, p.b * j, 0.9, t, i, 0);
    }
    this.swiatla.point(x, -y, p.r, p.g, p.b, 0.8 * moc, 150 * k, z);
  }

  // Bufor ładowania współdzieli układ współrzędnych sceny z pociskami. Ostatnie pole: numer szyny Deimosa, −1 Valkyrie, −2 kula laserowa,
  // −3 wielka kula.
  ladowanieMarsa(L) {
    const d = L.dane;
    for (let i = 0; i < L.n; i += 8) {
      const x = d[i], y = d[i+1], z = d[i+2], dx = d[i+3], dy = d[i+4], dz = d[i+5];
      const u = d[i+6], l = d[i+7], p = l < 0 ? VALKYRIE : LADUNEK_DEIMOSA;
      if (l <= -2) { this._ladowanieOrbis(x, y, z, dx, dy, dz, u, l === -3 ? 2.2 : 1); continue; }
      const moc = (0.16 + 0.84*u*u)*(1 + 0.08*Math.sin(u*71+l)), r = 4 + 9*u;
      this._bryla(x,y,z, dx,dy,dz, 1.25*r,r, RDZEN, p.r*moc,p.g*moc,p.b*moc, 3,u,l,0.2*moc);
      const a = 1 - ((u*(l < 0 ? 1 : 4) + (l>>1)*0.18) % 1);
      const h = a*55, k = moc*(1-a);
      this._bryla(x+dx*h,y+dy*h,z+dz*h, dx,dy,dz, 3,9+10*a, FALA, p.r*k,p.g*k,p.b*k, 0,u,l,0);
      if (l < 0 || !(l & 1)) this.swiatla.point(x,-y,p.r,p.g,p.b,1.3*moc,94,z);
    }
  }

  _wylot(e) {
    // Błysk przy wylocie, struga w osi lufy. Podstawa jedzie z wieżą.
    const p = e.profil, u = e.u, k = e.skala, x = e.px, y = e.py, z = e.pz;
    const dx = e.dx, dy = e.dy, dz = e.dz;
    const a = (12 + 19 * u) * k, b = 18 * k * (1 + u), moc = (1 - u) * (1 - u);
    this._bryla(x, y, z, dx, dy, dz, b, b, RDZEN, p.r * moc, p.g * moc, p.b * moc, 3, u, e.ziarno, 3 * moc);
    if (!e.pelne) return;
    if (p.szyna) {
      const h = (36 + 65*u)*k, r = k*(7 + 34*Math.sqrt(u));
      this._bryla(x+dx*h,y+dy*h,z+dz*h, -dx,-dy,-dz, h,7*k, STRUGA, p.r*moc,p.g*moc,p.b*moc, 2,u,e.ziarno,3*moc);
      this._bryla(x+dx*h,y+dy*h,z+dz*h, dx,dy,dz, r*0.16,r, FALA, p.r*moc,p.g*moc,p.b*moc, 0,u,e.ziarno,0);
    }
    this._bryla(x + dx * a, y + dy * a, z + dz * a, dx, dy, dz, a, b * 0.64, STRUGA, p.r * moc, p.g * moc, p.b * moc, 1.8, u, e.ziarno, 2 * moc);
    this.swiatla.point(x, -y, p.r, p.g, p.b, 3 * moc, 140 * k, z);
  }

  _trafienie(e) {
    const p = e.profil, u = e.u, f = 1 - u, k = e.skala;
    const dx = e.dx, dy = e.dy, dz = e.dz, h = k * (4 + 39 * u);
    const x = e.px + dx * h, y = e.py + dy * h, z = e.pz + dz * h;
    const moc = f * f * f * (e.pelne ? 1 : 0.45), a = k * (19 + 64 * Math.sqrt(u)) * (e.pelne ? 1 : 0.6);
    this._bryla(x, y, z, dx, dy, dz, a, a, RDZEN, p.r * moc, p.g * moc, p.b * moc, 4, u, e.ziarno, 4 * moc * moc);
    if (!e.n) return;
    this.swiatla.point(x, -y, p.r + 0.28, p.g, p.b, (e.capital ? 6 : 4) * moc, 285 * k, z);
    // Szybki front rozchodzi się po stycznej, potem w górze zostaje wyrzut plazmy i rozżarzonego metalu.
    if ((p.szyna || p === FLAK || p === HYDRA) && u < 0.64) {
      const q = 1-u/0.64, r = k * (12 + (p === FLAK ? 180 : 123)*(1-q*q));
      this._bryla(x,y,z, dx,dy,dz, r*0.2,r, FALA, p.r*q,p.g*q,p.b*q, 0,u,e.ziarno,0);
      this._bryla(x,y,z, dx,dy,dz, r*0.9,r*0.8, PLAZMA, p.r*moc,p.g*moc,p.b*moc, 1,u,e.ziarno,0);
    }
    if (p === PLASMA && u < 0.46) {
      const q = 1 - u / 0.46, r = k * (10 + (e.capital ? 180 : 140) * (1 - q * q));
      const blask = e.capital ? 1.6 * q : q;
      this._bryla(x, y, z, dx, dy, dz, r * 0.24, r, FALA, 0.06 * blask, 0.86 * blask, 0.95 * blask, 0, u, e.ziarno, 0);
    }
    if (u > 0) this._wyrzut(e);
  }

  _wyrzut(e) {
    const p = e.profil, u = e.u, f = 1 - u, k = e.skala, x = e.px, y = e.py, z = e.pz;
    // Przy samym kontakcie cały snop leży w jednym punkcie. Rozświetl go dopiero przy rozlocie.
    const zaplon = Math.min(1, u * 18), moc = f * f * f * zaplon;
    const v = e.strugi, droga = k * (1 - Math.exp(-3.2 * u)), smuga = k * f * (p.ciezki ? 25 : 36), metal = p.ciezki || !!p.okres;
    for (let i = 0; i < e.n; i++) {
      const j = i * 4, sx = v[j], sy = v[j + 1], sz = v[j + 2], w = v[j + 3];
      if (i % 4 === 0) {
        const l = w * droga * 100, r = k * (8 + 62 * u) * (0.6 + w);
        this._bryla(x + sx * l, y + sy * l, z + sz * l, sx, sy, sz, r * 1.5, r, PLAZMA,
          (p.r + 0.08) * moc, p.g * moc, p.b * moc, 0, u, e.ziarno + w, 0);
      } else {
        const l = w * droga * 240, b = f * (0.35 + w) * zaplon, goracy = metal && i % 3 !== 0;
        this._bryla(x + sx * l, y + sy * l, z + sz * l, sx, sy, sz, Math.min(l + 1, smuga * w), k * 2.2, STRUGA,
          (goracy ? 3 : p.r) * b, (goracy ? 0.34 + moc : p.g) * b, (goracy ? 0.06 : p.b) * b, 1.35, u, w, moc);
      }
    }
  }

  // Poza z migawki. Czas fazy steruje też rozbłyskiem, więc pauza zamraża całą wiązkę.
  /**
   * Superlaser superkapitału Marsa. `s` — stan działa (`walka/superlaser.js`), `O` — oś okrętu w układzie gry (x, y, z), odległość wylotu
   * od środka układu modelu (`wylot`) i cewki lufy (`cewki`: x pierwszej i ostatniej, ile, promień).
   */
  superlaser(s, O, X, Y) {
    const x = X + s.ax, y = Y + s.ay, z = s.az, u = s.u, lad = s.faza === 'ladowanie';
    const f = s.faza === 'zanik' ? (1 - u) * (1 - u) : 1, r = 4.4, g = 0.1, b = 0.045;
    // Żar biegnie po cewkach od komory do wylotu. Widać go z góry w otwartym kanale lufy.
    const C = O.cewki, ile = C.ile, czolo = lad ? u * (ile + 4) : ile + 4;
    for (let i = 0; i < ile; i++) {
      const w = Math.min(1, Math.max(0, czolo - i));
      if (!(w > 0)) continue;
      const q = O.wylot - (C.x0 + (C.x1 - C.x0) * i / (ile - 1)), swiezo = lad ? Math.max(0, 1 - Math.abs(czolo - i - 1) / 1.6) : 0;
      const moc = (f * w * (lad ? 0.3 + 0.7 * u * u : 1.25) + 1.3 * swiezo) * 0.6;
      this._bryla(x - O.x * q, y - O.y * q, z - O.z * q, O.x, O.y, O.z, 42, C.r * 1.75, RDZEN, r * moc, g * moc, b * moc, 1, u, i, 0.5 * swiezo + (lad ? 0 : 0.5 * f));
    }
    if (lad) {
      const moc = 0.1 + u * u, a = 70 + 190 * u * u, h = Math.sqrt(O.x * O.x + O.y * O.y), nx = h ? -O.y / h : 1, ny = h ? O.x / h : 0;
      this._bryla(x, y, z, O.x, O.y, O.z, a * 1.2, a, RDZEN, r * moc, g * moc, b * moc, 4, u, 0, 4 * moc * u);
      this.swiatla.point(x, -y, r, g, b, 7 * moc, 1300, z);
      // strugi zbiegające do wylotu lejem sprzed dziobu, coraz szybciej
      for (let i = 0; i < 26; i++) {
        const t = (u * (3 + 5 * u) + i * 0.7549) % 1, kat = i * 3.5804 + u * 4, c = 0.62 * Math.cos(kat), e = 0.62 * Math.sin(kat), p = 0.785;
        const sx = nx * c - O.z * ny * e + O.x * p, sy = ny * c + O.z * nx * e + O.y * p, sz = h * e + O.z * p, d = 90 + 620 * (1 - t), k = moc * t;
        this._bryla(x + sx * d, y + sy * d, z + sz * d, -sx, -sy, -sz, 84, 9, STRUGA, r * k, g * k, b * k, 1.2, t, i, 0);
      }
      return;
    }
    const vx = s.bx - s.ax, vy = s.by - s.ay, vz = s.bz - s.az, l = Math.sqrt(vx * vx + vy * vy + vz * vz);
    if (!(l > 1)) return;
    const dx = vx / l, dy = vy / l, dz = vz / l, k = f * (1 + 0.07 * Math.sin(u * 210) + 0.05 * Math.sin(u * 87));
    this._bryla(x, y, z, dx, dy, dz, 350, 235, RDZEN, r * k, g * k, b * k, 5, u, 0, 6 * k);
    this.swiatla.point(x, -y, r, g, b, 9 * f, 1500, z);
    const n = Math.ceil(l / 900) + 1, a = l / (n + 0.8);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.9) * a, px = x + dx * t, py = y + dy * t, pz = z + dz * t;
      this._bryla(px, py, pz, dx, dy, dz, a * 1.08, 80, RDZEN, r * k, g * k, b * k, 3, u, 0, 3.4 * k);
      this._bryla(px, py, pz, dx, dy, dz, a * 1.1, 270, RDZEN, r * k * 0.2, g * k * 0.2, b * k * 0.2, 0, u, 0, 0);
    }
    // pierścienie sprężonej plazmy lecące wzdłuż wiązki
    for (let i = 0; i < 9; i++) {
      const q = (u * 11 + i / 9) % 1, t = q * l, m = 0.7 * f * Math.min(1, 6 * q) * (1 - q);
      this._bryla(x + dx * t, y + dy * t, z + dz * t, dx, dy, dz, 34, 120 + 60 * q, FALA, r * m, g * m, b * m, 0, q, i * 0.37, 0);
    }
    if (s.kontakt < 0 || s.kontakt >= 0.3) return;
    const px = X + s.ix, py = Y + s.iy, pz = s.iz, w = (1 - s.kontakt / 0.3) * f, pole = !!s.pole;
    this._bryla(px, py, pz, dx, dy, dz, pole ? 90 : 170, pole ? 330 : 230, RDZEN, 4.2 * w, (pole ? 0.5 : 1.3) * w, 0.3 * w, 5, u, 0, 7 * w);
    this._bryla(px, py, pz, dx, dy, dz, pole ? 60 : 240, pole ? 420 : 340, pole ? FALA : PLAZMA, 2.6 * w, 0.7 * w, 0.1 * w, 0, (u * 5) % 1, 0.3, 0);
    this.swiatla.point(px, -py, 1, 0.34, 0.1, 13 * w, 1500, pz);
    // Metal i plazma bryzgają na boki i z powrotem ku działu.
    for (let i = 0; i < 30; i++) {
      const sz = (i - 14.5) * 0.066, h = Math.sqrt(1 - sz * sz), t = (u * 9 + i * 0.7549) % 1, e = (1 - t) * w;
      let sx = Math.cos(i * 3.5804) * h - 0.5 * dx, sy = Math.sin(i * 3.5804) * h - 0.5 * dy, sw = sz - 0.5 * dz;
      const m = 1 / (Math.sqrt(sx * sx + sy * sy + sw * sw) || 1); sx *= m; sy *= m; sw *= m;
      const d = 90 + (260 + (i * 61 % 330)) * t;
      this._bryla(px + sx * d, py + sy * d, pz + sw * d, sx, sy, sw, 88 * (1 - 0.5 * t), 8, STRUGA, 4 * e, 1.15 * e, 0.17 * e, 1.6, t, i, 1.4 * e);
    }
  }

  superbron(s, X, Y) {
    const x = X + s.ax, y = Y + s.ay, z = s.az;
    const vx = s.bx - s.ax, vy = s.by - s.ay, vz = s.bz - s.az;
    const l = Math.sqrt(vx*vx + vy*vy + vz*vz);
    if (!(l > 0)) return;
    const dx = vx/l, dy = vy/l, dz = vz/l;
    const laser = s.rodzaj === 'gungnir', lad = s.faza === 'ladowanie', u = s.u;
    const f = s.faza === 'zanik' ? (1-u)**2 : 1;
    const r = laser ? 0.06 : 0.16, g = laser ? 1.8 : 0.84, b = laser ? 0.84 : 2.8;
    const moc = lad ? 0.14 + u*u : laser ? f : f * Math.max(0, 1-u*5);
    if (moc > 0 && (laser || s.faza !== 'zanik')) {
      const a = 125 * Math.sqrt(moc);
      this._bryla(x,y,z, dx,dy,dz, a*1.35,a, RDZEN, r*moc,g*moc,b*moc, 5,u,0,6*moc);
      this.swiatla.point(x,-y,r,g,b,5*moc,540,z);
      this._bryla(x,y,z, dx,dy,dz, a*0.18,a*(lad ? 2.1-u : 1.42), FALA, r*moc,g*moc,b*moc, 0,u,0.3,0);
    }
    if (lad) {
      // Strugi zbiegające do emitera. Dwie osie prostopadłe do kierunku strzału.
      const h = Math.sqrt(dx*dx + dy*dy), nx = h ? -dy/h : 1, ny = h ? dx/h : 0;
      for (let i = 0; i < 18; i++) {
        const t = (u*4 + i*0.618) % 1, kat = i*2.4 + u*5, c = Math.cos(kat), a = Math.sin(kat);
        const sx = nx*c - dz*ny*a, sy = ny*c + dz*nx*a, sz = h*a;
        const d = 48 + 210*(1-t), k = moc * t;
        this._bryla(x+sx*d,y+sy*d,z+sz*d, -sx,-sy,-sz, 40,5, STRUGA, r*k,g*k,b*k, 1.1,t,i,0);
      }
      return;
    }
    // Segmenty na zakładkę zachowują jasność przy obu końcach długiego promienia.
    const n = Math.ceil(l / 580) + 1, a = l / (n+0.8);
    const k = (laser ? 1 : 0.26) * f;
    for (let i = 0; i < n; i++) {
      const t = (i+0.9)*a, px = x+dx*t, py = y+dy*t, pz = z+dz*t;
      this._bryla(px,py,pz, dx,dy,dz, a*1.08,laser ? 34 : 12, RDZEN, r*k,g*k,b*k, 2,u,0,laser ? 2*k : 0);
      if (laser) this._bryla(px,py,pz, dx,dy,dz, a*1.1,116, RDZEN, r*k*0.18,g*k*0.18,b*k*0.18, 0,u,0,0);
    }
    if (!laser) {
      const px = X+s.bx, py = Y+s.by, pz = s.bz, t = Math.min(1150, l*0.5);
      this._bryla(px-dx*t,py-dy*t,pz-dz*t, dx,dy,dz, t,64, STRUGA, r*f,g*f,b*f, 4,u,0,0);
      this._bryla(px,py,pz, dx,dy,dz, 230,92, RDZEN, r*f,g*f,b*f, 6,u,0,7*f);
      this._bryla(px,py,pz, dx,dy,dz, 42,165, FALA, r*f,g*f,b*f, 0,u,0,0);
      this.swiatla.point(px,-py,r,g,b,5*f,520,pz);
    }
    if (s.kontakt < 0 || s.kontakt >= 0.28) return;
    const px = X+s.ix, py = Y+s.iy, pz = s.iz, t = s.kontakt/0.28, q = (1-t)**2;
    this._bryla(px,py,pz, dx,dy,dz, 88,123, RDZEN, 2*q,1.1*q,0.5*q, 5,t,0,6*q);
    this._bryla(px,py,pz, dx,dy,dz, 115,190+t*100, PLAZMA, q,0.43*q,0.07*q, 0,t+u,0,0);
    this.swiatla.point(px,-py,1,0.5,0.16,9*q,520,pz);
    for (let i = 0; i < 20; i++) {
      const sz = (i-9.5)*0.1, h = Math.sqrt(1-sz*sz);
      const sx = Math.cos(i*2.4)*h, sy = Math.sin(i*2.4)*h;
      const d = (110 + (i*37 % 150)) * (0.7+t) + (laser ? 100*((u*6 + i*0.31)%1) : 0);
      this._bryla(px+sx*d,py+sy*d,pz+sz*d, sx,sy,sz, 46,4, STRUGA, 3*q,0.85*q,0.15*q, 1.6,t,i,q);
    }
  }

  koniec(czas) {
    // Pierścień od najnowszego. Liczba zdarzeń spada dopiero za ostatnim żywym (różny czas życia).
    let zywe = 0;
    for (let i = 0; i < this.aktywne; i++) {
      const e = this.zdarzenia[(this.glowa + ZDARZENIA - 1 - i) % ZDARZENIA];
      const t = czas - e.czas;
      if (t >= e.zycie) continue;
      zywe = i + 1;
      // W pierwszej klatce interpolacja cofa także nośnik, wiek błysku zatrzymuje się na zerze.
      e.u = Math.max(0, t) / e.zycie;
      e.px = e.x + e.vx * t; e.py = e.y + e.vy * t; e.pz = e.z + e.vz * t;
      if (e.profil.ciws) this._ciws(e);
      else if (e.traf) this._trafienie(e);
      else if (e.profil.okres) this._wiazkaOrbis(e, czas);
      else if (e.profil.wiazka) this._impuls(e);
      else if (e.capital) this._wylotCapital(e);
      else this._wylot(e);
    }
    this.aktywne = zywe;
    this.ciezkie?.klatka(czas);
    const m = this.mesh;
    m.visible = this.ile > 0;
    if (!m.visible) return;
    // Jedna instancja zmieniłaby klucz pipeline'u. Druga dostaje poprawną oś i zerową emisję.
    if (this.ile === 1) this._bryla(this.ox, this.oy, 0, 1, 0, 0, 1, 1, RDZEN, 0, 0, 0, 0, 0, 0, 0);
    m.count = this.ile;
    zbierzZakres(this.bufor.value, 0, this.ile * 16);
    m.position.set(this.ox, this.oy, 0);
    m.updateMatrixWorld(true);
  }
}
