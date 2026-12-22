import { instanceIndex, instancedArray, positionGeometry, uint, uniform, vec3 } from 'three/tsl';
import { BufferAttribute, InstancedBufferGeometry, Vector3 } from 'three/webgpu';
import { KATY, PASY, TAU, pierscienie, zasieg } from './pole.js';

// Pierścienie są zawsze wycentrowane pod okiem. Góry, fale i spłaszczenie
// lądowiska nie zmieniają azymutu wierzchołka. Grupujemy oryginalne trójkąty
// w wycinki od środka do horyzontu, z zapasem na przejście przez południk.
const BOK = 16, ILE = KATY / BOK, DL = 3 * BOK * (2 * PASY - 1);
export function wycinkiGruntu(geo, indeks) {
  if (KATY % (2 * BOK)) return null;
  const calosc = indeks.length;
  const dane = new Uint32Array(calosc * 1.5);
  for (let i = 0; i < ILE; i++) {
    let doIdx = i * DL;
    for (let k = 0; k < PASY; k++) {
      const od = k ? 3 * KATY * (2 * k - 1) + i * BOK * 6 : i * BOK * 3;
      const doKonca = od + BOK * (k ? 6 : 3);
      for (let j = od; j < doKonca; j++) dane[doIdx++] = indeks[j];
    }
  }
  dane.copyWithin(calosc, 0, calosc / 2);
  geo.setIndex(new BufferAttribute(dane, 1));
  geo.setDrawRange(0, calosc);
  const kadr = stozek();
  return kamera => {
    kadr.ustaw(kamera);
    geo.setDrawRange(kadr.od * DL, kadr.ile * DL);
  };
}

// Rzut ostrosłupa na XY jest wypukły. Jeśli wszystkie cztery narożniki
// leżą w przednim półkolu, skrajne wyznaczają cały rzut. Dla kamery
// patrzącej pionowo zachowujemy pełne koło. Długość rogu wzdłuż osi
// optycznej wynosi 1, co pozwala też ograniczyć mapę smug pod chmurami.
function stozek() {
  const os = new Vector3();
  const rogi = Array.from({ length: 4 }, () => new Vector3());
  const kadr = { rogi, os, mu: 0, minTan: 0, od: 0, ile: ILE, ustaw };
  function ustaw(kamera) {
    os.set(0, 0, -1).applyQuaternion(kamera.quaternion);
    const kierunek = Math.atan2(os.y, os.x);
    let lewo = 0, prawo = 0, mu = 1, minTan = 10;
    for (let i = 0; i < 4; i++) {
      const rog = rogi[i].set((i & 1) * 2 - 1, (i & 2) - 1, 0.5).applyMatrix4(kamera.projectionMatrixInverse);
      rog.multiplyScalar(-1 / rog.z).applyQuaternion(kamera.quaternion);
      const wprost = os.x * rog.x + os.y * rog.y;
      const kat = Math.atan2(os.x * rog.y - os.y * rog.x, wprost);
      lewo = Math.min(lewo, kat);
      prawo = Math.max(prawo, kat);
      mu = Math.min(mu, -rog.z / rog.length());
      minTan = Math.min(minTan, wprost / Math.max(0.0001, -rog.z));
    }
    const od = Math.floor((kierunek + lewo) * ILE / TAU - 1e-5);
    const doIdx = Math.ceil((kierunek + prawo) * ILE / TAU + 1e-5);
    const pelny = minTan <= 1e-8 || doIdx - od > ILE / 2;
    kadr.od = pelny ? 0 : (od + ILE) % ILE;
    kadr.ile = pelny ? ILE : doIdx - od;
    kadr.mu = mu;
    kadr.minTan = pelny ? 0 : minTan;
  }
  return kadr;
}

const doPasa = i => i ? (2 * i - 1) * BOK * 3 : 0;

// Atlas liczy grunt i jego głębię. Jedna instancja to 16 kierunków
// z dodatkowym skrajnym wierzchołkiem. Zakres instancji przycina azymut,
// zakres indeksów przycina promień w obu rysunkach bez zmiany siatki.
export function wycinkiLotu(R, szczyt = 24000) {
  const geo = new InstancedBufferGeometry();
  const { pozycje, indeks } = pierscienie(BOK + 1, PASY);
  const kroki = new Uint16Array(doPasa(PASY));
  for (let k = 0; k < PASY; k++) {
    // Odrzucamy tylko trójkąty zamykające wycinek w koło.
    const od = doPasa(k), n = k ? 6 : 3;
    const start = od / BOK * (BOK + 1);
    kroki.set(indeks.subarray(start, start + BOK * n), od);
    for (let i = 0; i <= BOK; i++) pozycje[3 * (1 + k * (BOK + 1) + i)] = i;
  }
  geo.setAttribute('position', new BufferAttribute(pozycje, 3));
  geo.setIndex(new BufferAttribute(kroki, 1));
  geo.setDrawRange(0, kroki.length);
  geo.instanceCount = ILE;
  // Te same pary f32 co w pełnym kole, także po obu stronach szwu.
  const kierunki = instancedArray(KATY, 'vec2').toReadOnly();
  for (let i = 0; i < KATY; i++) {
    kierunki.value.array[2 * i] = Math.cos(TAU * i / KATY);
    kierunki.value.array[2 * i + 1] = Math.sin(TAU * i / KATY);
  }
  const baza = uniform(0, 'uint');
  const kat = instanceIndex.mul(BOK).add(baza).add(uint(positionGeometry.x)).mod(KATY);
  const pozycja = vec3(kierunki.element(kat), positionGeometry.z);
  const kadr = stozek();
  // Jak głęboko pod poziom morza schodzi rysowany grunt [m]. Wykop po wraku sięga niżej niż najniższa tafla.
  const zakres = { dol: 200 };
  function ustaw(kamera, wys, pod) {
    kadr.ustaw(kamera);
    baza.value = kadr.od * BOK;
    geo.instanceCount = Math.max(2, kadr.ile);
    const dal = zasieg(R, wys), h = wys + pod, start = 0.12 * wys;
    const log = Math.log1p(dal / start);
    // Dolna granica z rzutu na poziomy kierunek patrzenia. Nawet przy
    // najwyższym szczycie rzut jest co najmniej (h − szczyt) * minTan.
    const blisko = (h - szczyt) * kadr.minTan / (1 + szczyt / R);
    const od = blisko > 0 ? Math.max(0, Math.floor(Math.log1p(blisko / start) * PASY / log) - 2) : 0;
    // Do 0,35 rad rzut poziomy łuku s przekracza 0,96s, także wewnątrz
    // trójkąta. Spadek do najniższej tafli to najwyżej h + dol + s²/2R.
    // Zostawiamy dodatkowo dwa pierścienie z każdej strony.
    const spadek = 0.96 * kadr.mu - dal / (2 * R);
    let doIdx = PASY;
    if (spadek > 0 && dal <= R * 0.35 && h > -zakres.dol) {
      const kres = (h + zakres.dol) / spadek;
      doIdx = Math.min(PASY, Math.ceil(Math.log1p(kres / start) * PASY / log) + 2);
    }
    const i = doPasa(Math.min(od, PASY));
    geo.setDrawRange(i, Math.max(0, doPasa(doIdx) - i));
  }
  return { geo, kadr, pozycja, zakres, ustaw };
}
