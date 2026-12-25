// DOK OKRĘTU — MATERIAŁ SPRZĘTU: jeden na wszystkie zespoły (szyny, uchwyty, ramiona, drony, barka).
//
// Światło jest to samo co na kadłubie (`zastosujSwiatloKadluba`): Słońce gry z mapą cienia, cień planet, para lamp doku, błyski i poświata planety. Ramię
// nad pokładem i pokład pod nim mają więc jedno Słońce i nawzajem rzucają na siebie cień. Do tego dochodzi to, co wie tylko dok: cień jego ścian i lampy
// żeber oraz galerii (te same miejsca i barwy co w `materialStoczniTN.js`).
//
// Kod powierzchni jest w alfie barwy, jak w porcie: farba, mosiądz, kratka, lampy od .55 w górę.
import * as THREE from 'three/webgpu';
import { Fn, abs, attribute, clamp, dot, float, floor, fract, fwidth, max, mix, modelViewMatrix, normalize, positionGeometry, pow, sin, smoothstep, step, storage, texture, uint, uniform, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { blachaTN } from '../ringStocznia/mapyStoczni.js';
import { zastosujSwiatloKadluba } from '../okretySzkielet/swiatloKadluba.js';
import { zeZrodel } from '../swiatloZrodel.js';

const pasmo = (a, b, x) => step(a, x).mul(step(b, x).oneMinus());
const kroki = (x, k) => abs(fract(x.div(k).add(.5)).sub(.5)).mul(k);
const profil = (x, y, w, h) => { const d = vec2(x.div(w), y.div(h)).toVar(); return float(1).div(dot(d, d).add(1)); };

/** Uniformy sprzętu: `czas` obrazu [s], `slonce` — kierunek ku Słońcu w osiach portu, `os` — odległość osi doku od osi portu, `dok` — wymiary ściany. */
export function uniformyDoku(os) {
  return { czas: uniform(0), slonce: uniform(new THREE.Vector3(0, 0, 1)), os: uniform(os) };
}

/**
 * `kosci` — StorageBufferAttribute vec4, trzy wiersze macierzy na kość (część → osie portu R01). `iDok` egzemplarza: x — numer pierwszej kości,
 * y — kogut (0…1), z — jasność pasów pracy, w — łuk na końcu palnika.
 */
export function materialDoku({ kosci, U, envMap = null, envMapIntensity = 1, obrotOtoczenia = null }) {
  const mat = new THREE.MeshStandardNodeMaterial(), M = storage(kosci, 'vec4', kosci.count).toReadOnly().setName('dokKosci'), arkusz = blachaTN();
  mat.name = 'dok okrętu: sprzęt';
  if (envMap) { mat.envMap = envMap; mat.envMapIntensity = envMapIntensity; if (obrotOtoczenia) mat.envMapRotation = obrotOtoczenia; }
  // Części są płaskie i mają własne wierzchołki na każdej ścianie, więc normalna i numer kości nie zmieniają się w trójkącie.
  const vP = varyingProperty('vec3', 'vDokP'), vL = varyingProperty('vec3', 'vDokL'), vN = varyingProperty('vec3', 'vDokN'), vNr = varyingProperty('float', 'vDokNr'), vK = varyingProperty('vec4', 'vDokK'), vI = varyingProperty('vec3', 'vDokI');
  const wiersze = (nr) => { const i = uint(nr.add(.5)).mul(uint(3)).toVar(); return [M.element(i).toVar(), M.element(i.add(uint(1))).toVar(), M.element(i.add(uint(2))).toVar()]; };
  mat.positionNode = Fn(() => {
    const n4 = attribute('norm4', 'vec4'), e = attribute('iDok', 'vec4'), nr = e.x.add(floor(n4.w.mul(16).add(.5))).toVar(), [a, b, c] = wiersze(nr), p = vec4(positionGeometry, 1).toVar();
    const w = vec3(dot(a, p), dot(b, p), dot(c, p)).toVar();
    vP.assign(w); vL.assign(positionGeometry); vN.assign(n4.xyz); vNr.assign(nr); vK.assign(attribute('kolor', 'vec4')); vI.assign(e.yzw);
    return w;
  })();

  // duży rysunek blach i drobny: z bliska duży rozmywał się w plamy
  const kod = vK.a, blacha = varyingBlacha(arkusz, vL, vN, 230), drobne = varyingBlacha(arkusz, vL.yzx.add(37), vN.yzx, 41);
  // jasność arkusza, wspólna dla barwy i chropowatości
  const mosiadz = pasmo(.14, .20, kod), farba = pasmo(.085, .14, kod), kratka = pasmo(.20, .29, kod), lampa = step(.55, kod), stal = pasmo(.43, .49, kod), lakier = pasmo(.49, .51, kod), satyna = pasmo(.51, .54, kod);
  mat.normalNode = Fn(() => {
    const [a, b, c] = wiersze(vNr), n = normalize(vN).toVar(), m = abs(n).toVar(), d = blacha.gb.sub(.5).mul(.62).add(drobne.gb.sub(.5).mul(.42)).mul(lampa.oneMinus());
    const gora = step(max(m.x, m.y), m.z), bok = gora.oneMinus().mul(step(m.y, m.x)), q = normalize(n.add(mix(mix(vec3(d.x, 0, d.y), vec3(0, d.x, d.y), bok), vec3(d.x, d.y, 0), gora))).toVar();
    // skala łóż i łap jest jednakowa we wszystkich osiach albo tylko wzdłuż rury, której ściany są do niej równoległe: wystarczy obrót
    return normalize(modelViewMatrix.mul(vec4(normalize(vec3(dot(a.xyz, q), dot(b.xyz, q), dot(c.xyz, q))), 0)).xyz);
  })();
  const zuzycie = mix(vK.rgb, vK.rgb.mul(.42).add(.05), farba.mul(smoothstep(.52, .37, blacha.r)));
  // jasna farba w pełnym Słońcu ma zostać farbą: bez zapasu do progu bloomu boki ramion świeciły jak lampy
  const barwa = zuzycie.mul(mix(.32, .92, blacha.r)).mul(mix(.80, 1.12, drobne.r)).mul(lampa.oneMinus()).toVar('dokBarwa');
  mat.colorNode = vec4(barwa, 1);
  // stal toczona, mosiądz i satyna odbijają światło, porcelanowa farba i lakier są niemetaliczne: bez tego wszystko wyglądało jak malowany plastik
  const chropowatosc = float(.34).sub(stal.mul(.13)).sub(mosiadz.mul(.17)).sub(lakier.mul(.12)).sub(satyna.mul(.10)).add(farba.mul(.08)).add(kratka.mul(.2));
  mat.roughnessNode = clamp(chropowatosc.add(blacha.a.mul(.26)).add(drobne.a.mul(.22)), .16, .94);
  mat.metalnessNode = clamp(float(.06).add(stal.mul(.70)).add(mosiadz.mul(.86)).add(satyna.mul(.62)).add(lakier.mul(.12)).add(kratka.mul(.5)), 0, .95);

  // pasy pracy: szkło nad listwami, jaśniejsze w środku; równa plama światła wyglądała jak niedokończona barwa
  const listwy = Fn(() => {
    const m = abs(vN), gora = step(max(m.x, m.y), m.z), bok = gora.oneMinus().mul(step(m.y, m.x)), q = mix(mix(vL.xz, vL.yz, bok), vL.xy, gora).toVar(), s = q.x.add(q.y).div(2.6).toVar(), w = fwidth(s).toVar();
    return mix(smoothstep(.06, .24, abs(fract(s).sub(.5))).mul(.62).add(.55), float(.98), smoothstep(.25, .7, w)).mul(drobne.r.mul(.30).add(.82));
  })().toVar('dokListwy');
  mat.emissiveNode = Fn(() => {
    // lampy doku: oprawy żeber (z 378), dolnej galerii (z −492) i świetliki (z −268); część, która wisi przy ścianie, stoi w ich świetle
    const y = vP.y, z = vP.z, odSciany = abs(abs(vP.x).sub(U.os)).sub(1233).toVar(), zebro = kroki(y.sub(400), 1170), oprawa = kroki(y.sub(583), 694);
    const gorne = profil(odSciany, zebro, 250, 169).mul(profil(z.sub(378), odSciany, 390, 622)), dolne = profil(odSciany, oprawa, 239, 183).mul(profil(z.add(492), odSciany, 169, 710)), lod = profil(odSciany, z.add(268), 180, 128).mul(smoothstep(367, 0, zebro));
    const lampy = vec3(1, .438, .137).mul(gorne.mul(1.19).add(dolne.mul(1.23))).add(vec3(.041, .61, .92).mul(lod)).mul(.9);
    const E = barwa.mul(lampy.add(zeZrodel(vec3(.020, .023, .028), vec3(0)))).toVar();      // stała bez źródła zostaje tylko w dawnym świetle
    // lampy sprzętu: kogut miga, gdy część jedzie; pasy pracy świecą mocniej, gdy okręt jest w doku; dysza palnika tylko w czasie spawania
    const kogut = pasmo(.66, .77, kod), pas = step(.95, kod), dysza = pasmo(.82, .87, kod).mul(step(.004, vI.z)), cieple = pasmo(.77, .82, kod);
    const mig = pow(max(sin(U.czas.mul(6.6).add(vNr.mul(1.7))), 0), 6).mul(3.4).add(.12);
    const moc = float(.9).mul(lampa).add(kogut.mul(mix(float(-.62), mig, vI.x))).add(pas.mul(vI.y.mul(.95).sub(.74))).add(cieple.mul(vI.y.mul(.8).sub(.45))).add(dysza.mul(vI.z).mul(26));
    return E.add(vK.rgb.mul(max(moc, 0)).mul(mix(float(1), listwy, pas)));
  })();
  // DAWNE ŚWIATŁO: ściana doku stoi 791 m nad okrętem, więc pas przy niej jest w cieniu, gdy Słońce świeci zza niej (mapa cienia gry ścian nie
  // zna). W nowym cień ścian z prawdziwych trójkątów daje hak kadłuba (`cienRinguNaOkret`) i ten gasiłby Słońce drugi raz.
  mat.receivedShadowNode = (cien) => {
    const L = U.slonce, bok = vP.x.sub(step(0, vP.x).mul(2).sub(1).mul(U.os)), s = step(0, L.x).mul(2).sub(1), t = float(1342).sub(bok.mul(s)).div(max(abs(L.x), .02));
    return cien.mul(zeZrodel(smoothstep(-26, 40, vP.z.add(L.z.mul(t)).sub(791)), float(1)));
  };
  // płaskie tarcze i pokrywy: połysk Słońca ma ten sam sufit co na poszyciu, bez białych plam
  zastosujSwiatloKadluba(mat, { tag: 'dok', maskaKrawedzi: float(0) });
  mat.addEventListener('dispose', () => arkusz.dispose());
  return mat;
}

/** Arkusz blachy na ścianach części: rzut wzdłuż osi, w którą patrzy ściana, `kafel` m na kafel. */
function varyingBlacha(arkusz, p, n, kafel) {
  return Fn(() => {
    const m = abs(n), gora = step(max(m.x, m.y), m.z), bok = gora.oneMinus().mul(step(m.y, m.x));
    return texture(arkusz, mix(mix(p.xz, p.yz, bok), p.xy, gora).div(kafel));
  })().toVar('dokBlacha' + kafel);
}
