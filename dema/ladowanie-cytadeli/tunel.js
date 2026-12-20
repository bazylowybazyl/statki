// Lokalny przepływ za falą uderzeniową. Składowe prędkości zajmują
// dodatnie ściany komórki (siatka MAC). Jednostki to komórki na krok.
// Ciśnienie koryguje strumienie przez ściany. Nie modyfikujemy toru lotu.
import { Storage3DTexture, HalfFloatType, LinearFilter, Vector3, Vector4 } from 'three/webgpu';
import {
  Fn, abs, clamp, cross, dot, exp, float, instanceIndex, instancedArray, ivec3, length,
  max, min, mix, sin, smoothstep, sqrt, step, texture3D, textureStore, uniform, vec3, vec4
} from 'three/tsl';
import { AKTYWACJA, BETA, KN } from './hipersonika.js';
import { ensureHalfRoundingProbe, rndF16, sroundF16 } from '../../src/3d/tsl/zapisF16.js';
import { N, NZ, KOMORKI, DX, POD, brylaGazu } from './brylaGazu.js';

const HZ = 60, ITERACJE = 11;
// Skale liczebności w 1/m³ na jednostkę zapisu f16.
const NE = 1e17, ATOMY = 1e21;
const wymiar = () => vec3(N, N, NZ);
const indeks = () => ivec3(instanceIndex.mod(N), instanceIndex.div(N).mod(N), instanceIndex.div(N * N)).toVar();
const kernel = (nazwa, kod) => Fn(kod)().compute(KOMORKI, [128]).setName('iglica' + nazwa);
const srodek = id => vec3(id).add(0.5).toVar();
const metry = p => p.sub(vec3(N / 2, N / 2, POD)).mul(DX).toVar();
const probka = (tex, p) => texture3D(tex, p.div(wymiar()), float(0)).toVar();
const pobierz = (tex, i) => texture3D(tex, clamp(i, ivec3(0), ivec3(N - 1, N - 1, NZ - 1))).setSampler(false).toVar();
const adres = pos => pos.div(DX).add(vec3(N / 2, N / 2, POD));
const osie = [[1,0,0], [0,1,0], [0,0,1]];
const sasiedzi = (tex, id, znak) => osie.map(os => pobierz(tex, id.add(ivec3(...os).mul(znak))));
const przecieki = (v, minus) => v.x.sub(minus[0].x).add(v.y.sub(minus[1].y)).add(v.z.sub(minus[2].z));

function pole(nazwa) {
  const tex = new Storage3DTexture(N, N, NZ);
  tex.name = 'Iglica — ' + nazwa;
  tex.type = HalfFloatType;
  tex.minFilter = tex.magFilter = LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}

// Próbka od wnętrza do krawędzi otwartego tunelu bez szwu na ostatnim wokselu.
export function wagaTunelu(p) {
  const bok = max(abs(p.x), abs(p.y));
  return smoothstep((N / 2 - 7) * DX, (N / 2 - 1) * DX, bok).oneMinus()
    .mul(smoothstep(-DX * (POD - 1), -DX * (POD - 7), p.z))
    .mul(smoothstep((NZ - POD - 14) * DX, (NZ - POD - 1) * DX, p.z).oneMinus());
}

export function utworzTunel(model) {
  const bryla = brylaGazu(model);
  const predkosc = pole('prędkość'), robocza = pole('przed rzutem');
  const wir = pole('wirowość'), a = pole('ciśnienie A'), b = pole('ciśnienie B');
  const transport = pole('transport i żar'), cofniecie = pole('adwekcja');
  const chemia = pole('gaz za falą'), reakcje = pole('reakcje w śladzie');
  const czolo = uniform(new Vector4(288, 0, 0, 0));
  const strumien = uniform(new Vector3()), naped = uniform(new Vector4(0, 0, 0, 0));
  const klapa = uniform(new Vector4(0, 1, 0, 0));
  const t = uniform(0), ziarno = uniform(0, 'uint');
  const plat = model.M.klapy[0];
  const zaokraglij = (x, sol) => sroundF16(x, rndF16(instanceIndex, ziarno, sol));
  const start = kernel('Naplyw', () => {
    const id = indeks();
    const stala = pobierz(bryla, id).x;
    textureStore(predkosc, id, vec4(strumien.mul(stala.oneMinus()), stala));
    textureStore(transport, id, vec4(0));
    textureStore(chemia, id, vec4(0));
    textureStore(b, id, vec4(0));
  });

  // Rotacja pola prędkości. Składowe brzegowe służą też do uwalniania
  // wirów w warstwie ścinania na krawędziach kadłuba i ruchomych klap.
  const rotacja = kernel('Rotacja', () => {
    const id = indeks();
    const plus = sasiedzi(predkosc, id, 1), minus = sasiedzi(predkosc, id, -1);
    const [x,y,z] = plus.map((v, i) => v.xyz.sub(minus[i].xyz));
    const w = vec3(y.z.sub(z.y), z.x.sub(x.z), x.y.sub(y.x)).mul(0.5).toVar();
    textureStore(wir, id, vec4(w, length(w)));
  });

  const polePredkosci = p => vec3(
    probka(predkosc, p.sub(vec3(0.5, 0, 0))).x,
    probka(predkosc, p.sub(vec3(0, 0.5, 0))).y,
    probka(predkosc, p.sub(vec3(0, 0, 0.5))).z
  ).toVar();
  const unoszenie = kernel('Transport', () => {
    const id = indeks(), p = srodek(id), m = metry(p);
    const kadlub = pobierz(bryla, id);
    // Cztery płaty Iglicy otwierają się symetrycznie. Przekrój płata
    // od osi zawiasu do środka jego rzeczywistej krawędzi spływu.
    const x = max(abs(m.x), abs(m.y)).sub(plat.zawias[0]);
    const y = min(abs(m.x), abs(m.y)), z = m.z.sub(plat.zawias[2]);
    const rzut = clamp(x.mul(klapa.x).add(z.mul(klapa.y)), 0, klapa.z);
    const odleglosc = length(vec3(x.sub(rzut.mul(klapa.x)), max(0, y.sub(plat.szerokosc_plata / 2)), z.sub(rzut.mul(klapa.y))));
    const podloze = step(m.z, klapa.w.negate());
    const stala = max(max(kadlub.x, podloze), step(odleglosc, (plat.grubosc_plata + DX * 0.8) * 0.5)).toVar();

    // Wsteczna charakterystyka RK2 i interpolacja na ścianach siatki.
    const polowa = p.sub(polePredkosci(p).mul(0.5)).toVar();
    const v = polePredkosci(polowa);
    const skad = p.sub(v).toVar();
    const adv = probka(predkosc, skad);
    // Przy dużym napływie stopa charakterystyki może wypaść po drugiej
    // stronie cienkiej klapy. Odcinamy też transport przez jej środek.
    const drozne = smoothstep(0.35, 0.74, max(probka(predkosc, polowa).w, adv.w)).oneMinus().toVar();
    const omega = pobierz(wir, id);
    const plus = sasiedzi(wir, id, 1), minus = sasiedzi(wir, id, -1);
    const grad = vec3(...plus.map((u, j) => u.w.sub(minus[j].w))).toVar();
    const utrzymanie = cross(grad.div(max(length(grad), 0.0001)), omega.xyz);
    // Wymiana pędu z gazami wylotowymi. W domenie +Z jest od podstawy do korony.
    const ham = kadlub.y.mul(naped.x), ciag = kadlub.z.mul(naped.y);
    const dysza = ciag.sub(ham).toVar();
    const smuga = strumien.z.mul(0.025);
    const zaburzenie = vec3(sin(m.y.mul(0.047).add(t.mul(3.7))), sin(m.x.mul(0.061).sub(t.mul(4.3))), 0);
    const wlot = strumien.add(zaburzenie.mul(smuga));
    const brzeg = max(smoothstep(0.5, 4, p.z).oneMinus(),
      smoothstep(N / 2 - 4, N / 2 - 1, max(abs(m.x), abs(m.y)).div(DX))).toVar();
    const podmuch = mix(adv.xyz.mul(drozne).add(utrzymanie.mul(0.21)), vec3(0, 0, dysza.sign().mul(2.5)), abs(dysza).saturate());
    const ruch = mix(podmuch, wlot, brzeg).mul(stala.oneMinus()).toVar();
    textureStore(robocza, id, vec4(zaokraglij(clamp(ruch, -3, 3), 0), stala));

    // Wektor przemieszczenia porwanej objętości względem napływu oraz
    // niesiony wraz z nią żar. Ubytki na otwartych ścianach odświeża napływ.
    const poprzedni = probka(transport, skad).mul(drozne).toVar();
    const odchylenie = poprzedni.xyz.add(v.sub(strumien)).mul(0.967).clamp(-14, 14);
    const promien = max(max(abs(m.x), abs(m.y)), abs(m.x).add(abs(m.y)).mul(0.574));
    // Odstęp od spodu Iglicy na osi pochodzi z bilansu fali. Na barku
    // osłony przepływ zawija za krawędź. Szerokość źródła ≥ jedna komórka.
    const bark = max(0, promien.sub(131));
    const luk = m.z.add(naped.w).sub(bark.mul(bark).mul(0.030));
    const pas = exp(luk.mul(luk).mul(-0.0048)).mul(smoothstep(143, 171, promien).oneMinus()).toVar();
    const grzanie = pas.mul(naped.z);
    const goracy = max(grzanie, abs(dysza).mul(0.85));
    const zar = max(goracy, poprzedni.w.mul(0.978)).toVar();
    const otwarte = stala.oneMinus().mul(brzeg.oneMinus()).toVar();
    const dane = vec4(odchylenie, zar).mul(otwarte).toVar();
    textureStore(cofniecie, id, zaokraglij(dane, 1));

    // RK2 jak dla pędu. Kanały to ΔT, n_e, √(n_N n_O) i poświata.
    // Mieszanie z otoczeniem i chłodzenie śladu są przybliżone.
    const stary = probka(chemia, skad).mul(drozne).toVar();
    const cieplo = max(pas.mul(czolo.y), stary.x.mul(0.982)).toVar();
    const T = cieplo.add(czolo.x).max(150).toVar();
    const atomy = max(pas.mul(czolo.z), stary.z.mul(0.966)).toVar();
    const n0 = max(pas.mul(czolo.w), stary.y).toVar();
    const beta = sqrt(float(300).div(T)).mul(BETA * NE).toVar();
    // Dokładny krok dn/dt = P − βn² dla stałego T i składu w komórce.
    // Po ostygnięciu P→0 i zostaje samo n/(1+βnΔt).
    const k = exp(float(-AKTYWACJA).div(T)).mul(KN * ATOMY * ATOMY / NE);
    const eq = atomy.mul(sqrt(k.div(beta))).toVar();
    const dtB = beta.div(HZ);
    const czasReakcji = dtB.mul(eq), e = exp(czasReakcji.mul(-2)).toVar();
    const f = czasReakcji.lessThan(0.001).select(dtB, e.oneMinus().div(e.add(1).mul(max(eq, 1e-12)))).toVar();
    const ne = n0.add(eq.mul(eq).mul(f)).div(n0.mul(f).add(1)).min(60000).toVar();
    const blask = max(stary.w.mul(0.916), smoothstep(0.3, 32, ne).mul(smoothstep(2300, 4800, T)));
    textureStore(reakcje, id, zaokraglij(vec4(cieplo, ne, atomy, blask).mul(otwarte), 3));
  });

  // Ściana ma zerową przepuszczalność, gdy styka się z bryłą z którejkolwiek strony.
  const przepuszczalnosc = (s, sasiednie, kanal) =>
    vec3(...sasiednie.map(q => max(s, q[kanal]).oneMinus())).toVar();
  const rozbieznosc = kernel('Dywergencja', () => {
    const id = indeks(), v = pobierz(robocza, id);
    const plus = sasiedzi(robocza, id, 1), minus = sasiedzi(robocza, id, -1);
    const otwarte = przepuszczalnosc(v.w, plus, 'w');
    const div = przecieki(v.xyz.mul(otwarte), minus);
    const q = pobierz(b, id).x.mul(0.82);
    textureStore(a, id, vec4(q.mul(v.w.oneMinus()), div.mul(v.w.oneMinus()), v.w, 0));
  });
  const jacobi = (src, dst, nazwa) => kernel(nazwa, () => {
    const id = indeks(), q = pobierz(src, id);
    const suma = float(0).toVar();
    for (const znak of [1, -1]) {
      const s = sasiedzi(src, id, znak);
      for (let i = 0; i < 3; i++) {
        const poza = znak > 0 ? id[i].equal((i === 2 ? NZ : N) - 1) : id[i].equal(0);
        // Neumann na kadłubie, ciśnienie otoczenia na otwartych końcach.
        suma.addAssign(poza.select(0, mix(s[i].x, q.x, s[i].z)));
      }
    }
    // Ważony Jacobi tłumi naprzemienną składową między sąsiadami.
    // Bez tłumienia wracała w następnym kroku z pamięcią ciśnienia.
    const wynik = mix(q.x, suma.sub(q.y).mul(1 / 6), 0.8).mul(q.z.oneMinus());
    textureStore(dst, id, vec4(wynik, q.yzw));
  });
  const ab = jacobi(a, b, 'CisnienieAB'), ba = jacobi(b, a, 'CisnienieBA');
  const projekcja = kernel('Projekcja', () => {
    const id = indeks(), v = pobierz(robocza, id), q = pobierz(b, id);
    const plus = sasiedzi(b, id, 1);
    const otwarte = przepuszczalnosc(v.w, plus, 'z');
    const dp = vec3(...plus.map((u, j) => id[j].equal((j === 2 ? NZ : N) - 1).select(0, u.x))).sub(q.x);
    const po = clamp(v.xyz.sub(dp), -3, 3).mul(otwarte).toVar();
    textureStore(predkosc, id, vec4(zaokraglij(po, 2), v.w));
    textureStore(transport, id, pobierz(cofniecie, id));
    textureStore(chemia, id, pobierz(reakcje, id));
  });
  const przebieg = [rotacja, unoszenie, rozbieznosc];
  for (let i = 0; i < ITERACJE; i++) przebieg.push(i % 2 ? ba : ab);
  przebieg.push(projekcja);

  // Diagnostyka na żądanie. Próbki co cztery komórki, bez odczytów GPU w normalnym locie.
  const liczba = KOMORKI / 64;
  const sondy = instancedArray(liczba, 'vec4');
  const sondyGazu = instancedArray(liczba, 'vec4');
  const pomiar = Fn(() => {
    const j = instanceIndex, n = N / 4;
    const id = ivec3(j.mod(n), j.div(n).mod(n), j.div(n * n)).mul(4).add(2).toVar();
    const pred = pobierz(predkosc, id), cis = pobierz(b, id);
    const div = przecieki(pred, sasiedzi(predkosc, id, -1));
    sondy.element(j).assign(vec4(cis.y, div, pobierz(wir, id).w, pobierz(transport, id).w));
    sondyGazu.element(j).assign(pobierz(chemia, id));
  })().compute(liczba).setName('iglicaSondy');
  async function zmierz(renderer) {
    renderer.compute(pomiar);
    const buf = new Float32Array(await renderer.getArrayBufferAsync(sondy.value));
    const gaz = new Float32Array(await renderer.getArrayBufferAsync(sondyGazu.value));
    let przed = 0, po = 0, wirowosc = 0, zar = 0, nadwyzka = 0, elektrony = 0, blask = 0;
    for (let i = 0; i < buf.length; i += 4) {
      przed += buf[i] ** 2;
      po += buf[i + 1] ** 2;
      wirowosc += buf[i + 2] ** 2;
      zar += buf[i + 3];
      nadwyzka = Math.max(nadwyzka, gaz[i]);
      elektrony = Math.max(elektrony, gaz[i + 1] * NE);
      blask += gaz[i + 3];
    }
    return { krok: numer, przed: Math.sqrt(przed / liczba), po: Math.sqrt(po / liczba),
      wirowosc: Math.sqrt(wirowosc / liczba), zar: zar / liczba, nadwyzka, elektrony, blask: blask / liczba };
  }

  let numer = -1, cel = -1, nowy = false;
  function ustaw(s, sekundy, skos, odsuniecie, punkty) {
    if (s.q < 1 || s.h < 0.1 || (s.v < 24 && s.ham < 0.02)) { cel = numer = -1; return; }
    cel = Math.max(0, Math.floor(sekundy * HZ));
    nowy = numer < 0 || cel < numer || cel - numer > 8;
    // Prędkość na barku przybliżamy średnią geometryczną prędkości
    // przed i za falą. Limit przesunięcia zachowuje szczegóły na krawędzi.
    const naplyw = Math.min(910, Math.sqrt(s.v * s.predkoscZaFala));
    const vz = naplyw / (DX * HZ * Math.sqrt(1 + skos * skos));
    strumien.value.set(vz * skos, 0, vz);
    naped.value.set(s.ham, s.nap, s.plazma, odsuniecie);
    czolo.value.set(s.temp, s.tempFali - s.temp, s.atomy / ATOMY, s.elektrony / NE);
    const dx = (punkty[1].x + punkty[2].x) * 0.5 - plat.zawias[0];
    const dz = (punkty[1].z + punkty[2].z) * 0.5 - plat.zawias[2];
    const l = Math.max(1, Math.sqrt(dx * dx + dz * dz));
    klapa.value.set(dx / l, dz / l, l, s.h);
  }
  const krok = {
    name: 'Iglica — przepływ wokół kadłuba',
    warm({ renderer }) {
      ensureHalfRoundingProbe(renderer);
      renderer.compute(start);
      renderer.compute(przebieg);
      renderer.compute(pomiar);
    },
    update({ renderer }) {
      if (cel < 0 || numer === cel) return;
      if (nowy) {
        renderer.compute(start);
        // Przewinięcie dema zaczyna od świeżego napływu, bez starego śladu.
        numer = cel - 12;
        nowy = false;
      }
      while (numer < cel) {
        numer++;
        t.value = numer / HZ;
        ziarno.value = numer >>> 0;
        renderer.compute(przebieg);
      }
      return true;
    }
  };
  return { krok, ustaw, zmierz, strumien,
    gaz: pos => probka(transport, adres(pos)),
    sklad: pos => probka(chemia, adres(pos)),
    ruch: pos => probka(predkosc, adres(pos)),
    jadra: [start, rotacja, unoszenie, rozbieznosc, ab, ba, projekcja, pomiar] };
}
