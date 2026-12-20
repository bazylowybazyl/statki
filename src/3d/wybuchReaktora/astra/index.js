// Astra — sam obraz. Zdarzenie żyje w puli również po wygaśnięciu, aż jego miejsce
// zajmie następne. Przewijanie wewnątrz zachowanej historii nie wymaga resymulacji.
import { Group, Mesh, PlaneGeometry, SphereGeometry, Vector3, Vector4 } from 'three/webgpu';
import { fala, gladko, pieczBlask, wiersz, ZASIEG } from './blask.js';
import { odlamki, powloka, turbulencje } from './bryla.js';
import { grafy } from './materialy.js';
import { BLYSK, grafyFali } from './fala.js';

export { BLYSK };

const LIMIT = 8;
const KONIEC = 12;
const PALETY = [
  [1,.23,.012, 1,.68,.108],
  [.19,1,.08, .68,1,.24],
  [.044,.36,1, .32,.865,1]
];
const KOLEJNOSC = ['luna','smuga','chmura','dym','metal','ogien','punkt','tarcza','kula'];

// Wspólne także wtedy, gdy podgląd i gra tworzą własne pule.
let zasoby;
function przygotujZasoby() {
  const mapa = pieczBlask(), pole = turbulencje(), quad = new PlaneGeometry(2, 2);
  return {
    geo: { luna: quad, smuga: quad, chmura: powloka(pole), ...odlamki(),
      punkt: quad, tarcza: new PlaneGeometry(2,2,512,1), kula: new SphereGeometry(1,72,48) },
    mat: { ...grafy(mapa, pole), ...grafyFali(pole) }, mapa, pole
  };
}

function utworzSlot(rodzic, zasoby) {
  const grupa = new Group();
  grupa.name = 'Wybuch reaktora / Astra';
  grupa.visible = false;
  rodzic.add(grupa);
  const s = {
    zapisany: false, grupa, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t0: 0, t: 0, wiek: 0, zwloka: 0,
    ziarno: 0, paleta: 0, wiersz: 0, ksztalt: 1, pas: 0, resztki: 0,
    barwa: new Vector3(), goracy: new Vector3(), fala: new Vector4(), gaz: new Vector4()
  };
  for (let i = 0; i < KOLEJNOSC.length; i++) {
    const k = KOLEJNOSC[i];
    const m = s[k] = new Mesh(zasoby.geo[k], zasoby.mat[k]);
    m.name = m.material.name;
    m.astra = s;
    m.renderOrder = 70 + i;
    // Rozmiar wierzchołków zależy od czasu. Pudełko bazowego kwadu nie obejmuje łuny.
    m.frustumCulled = false;
    grupa.add(m);
  }
  return s;
}

function stan(s, t) {
  s.t = t;
  s.wiersz = wiersz(t, s.paleta);
  s.ksztalt = 1 + .165 * gladko(.18,.65,t) * (1 - gladko(3.5,7,t));
  s.pas = gladko(.42,.65,t) * (1 - .86 * gladko(3.4,4.35,t)) * (1 - gladko(4.35,7,t));
  s.luna.visible = true;
  if (s.zwloka) {
    // Druga fala optyczna nie powinna powtórzyć się przy błysku.
    s.fala.set(ZASIEG * 2,1,0,0);
  } else fala(t,s.fala);
  s.smuga.visible = t < .65;
  const start = 1 - gladko(.29,.64,t);
  const odslona = gladko(3.43,4.76,t);
  s.chmura.visible = t < .64 || (t > 3.43 && t < 11.6);
  // Próg zaniku, obecność frontu, emisja barwna i biała.
  const chlod = t + (s.paleta === 0 ? 0 : .42);
  s.gaz.set(
    .24 + .27 * gladko(5.2,8.3,chlod) + .37 * gladko(8.15,11.6,chlod),
    (start + odslona) * (1 - gladko(9.25,11.6,chlod)),
    (1.99 - .94 * start) * (1 - gladko(5.8,10.6,chlod)),
    (1.43 - 1.1 * start) * (1 - gladko(4.35,8.39,chlod))
  );
  s.resztki = gladko(3.81,5.44,t) * (1 - gladko(9.64,12,t));
  s.dym.visible = s.metal.visible = s.resztki > 0;
  s.ogien.visible = t < .45 || s.resztki > 0;
}

export class WybuchReaktora {
  constructor({ Core3D, rodzic }) {
    this.core = Core3D;
    this.rodzic = rodzic;
    this.pula = [];
    this.nastepny = 0;
    this.raport = { aktywne: 0 };
  }

  async przygotuj() {
    if (this.pula.length) return;
    zasoby ??= przygotujZasoby();
    const obiekty = [];
    for (let i = 0; i < LIMIT; i++) {
      const s = utworzSlot(this.rodzic, zasoby);
      this.pula.push(s);
      obiekty.push(...s.grupa.children);
    }
    this.core.queueTextureUpload?.(zasoby.mapa);
    this.core.queueTextureUpload?.(zasoby.pole);
    this.core.warmup.add({ name: 'Astra / wybuch reaktora', objects: obiekty, phase: 'loading' });
  }

  // Domyślnie fala i rozpad poprzedzają błysk. 'pierwotny' zachowuje wcześniejszy przebieg.
  start({ x, y, z, vx = 0, vy = 0, vz = 0, L, t0, ziarno = .5, paleta, wariant = 'fala' }) {
    const s = this.pula[this.nastepny];
    this.nastepny = (this.nastepny + 1) % LIMIT;
    s.zapisany = true;
    s.x = x; s.y = y; s.z = z;
    s.vx = vx; s.vy = vy; s.vz = vz;
    s.t0 = t0; s.ziarno = ziarno;
    s.zwloka = wariant === 'pierwotny' ? 0 : BLYSK;
    s.paleta = paleta === 'zielony' ? 1 : paleta === 'blekitny' ? 2 : 0;
    const c = PALETY[s.paleta];
    s.barwa.fromArray(c);
    s.goracy.fromArray(c,3);
    s.grupa.scale.setScalar(L);
    s.grupa.rotation.set(ziarno * 5.61, ziarno * 13.31, ziarno * 23.93);
    // Ziarno obraca chmurę, ale płaszczyznę fali wyznacza rodzic.
    s.tarcza.quaternion.copy(s.grupa.quaternion).invert();
  }

  klatka({ t, kamera, poczatek }) {
    // Core3D wiąże macierze przekazanej kamery w samym passie, także przy drugim widoku.
    let aktywne = 0;
    for (let i = 0; i < this.pula.length; i++) {
      const s = this.pula[i], czas = t - s.t0;
      s.grupa.visible = s.zapisany && czas >= 0 && czas < KONIEC + s.zwloka;
      if (!s.grupa.visible) continue;
      aktywne++;
      s.grupa.position.set(
        s.x - poczatek[0] + czas * s.vx,
        s.y - poczatek[1] + czas * s.vy,
        s.z - poczatek[2] + czas * s.vz
      );
      s.wiek = czas;
      s.punkt.visible = s.zwloka > 0 && czas < .38;
      s.tarcza.visible = s.zwloka > 0 && czas >= .1 && czas < 1.2;
      s.kula.visible = s.zwloka > 0 && czas >= .3 && czas < 1.71;
      if (czas >= s.zwloka) stan(s, czas - s.zwloka);
      else {
        s.luna.visible = s.smuga.visible = s.chmura.visible = false;
        s.dym.visible = s.metal.visible = s.ogien.visible = false;
      }
      s.grupa.updateMatrixWorld(true);
    }
    this.raport.aktywne = aktywne;
  }

  wyczysc() {
    for (let i = 0; i < this.pula.length; i++) {
      const s = this.pula[i];
      s.zapisany = s.grupa.visible = false;
    }
    this.nastepny = this.raport.aktywne = 0;
  }

  stats() { return this.raport; }
}
