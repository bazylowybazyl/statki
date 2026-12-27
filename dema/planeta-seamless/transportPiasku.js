import { Matrix4, Vector3, MathUtils } from 'three/webgpu';
import { WARIANT_INSTANCJI } from '../../src/3d/rozgrzewka.js';
import { ZMARSZCZKI_PIASKU } from './piasekTSL.js';
import { LICZBA, WIATR, ZASIEG, transportTSL } from './transportPiaskuTSL.js';

const kierunek = new Vector3(...ZMARSZCZKI_PIASKU[0].os);
const HZ = 30, ZYCIE = 4.2;

export class TransportPiasku {
  constructor(core, obraz, miejsce, kamera) {
    this.u = obraz.uniformy;
    this.miejsce = miejsce;
    this.kamera = kamera;
    this.gpu = transportTSL(obraz.wysokosc, miejsce.g);
    const { mesh, mapa, krok } = this.gpu;
    this.oba = [mapa, krok];
    this.odPlanety = new Matrix4();
    this.poczatek = new Vector3();
    this.p = new Vector3();
    this.wl = true;
    this.stat = { kroki: 0, mapy: 0, dysze: 0, wiatr: 0 };
    this.reset();
    core.scene.add(mesh);
    core.warmup.add({ name: mesh.name, objects: () => [mesh], layer: 0, phase: 'loading', variant: WARIANT_INSTANCJI });
    core.addFxStep({ name: mesh.name, warm: ({ renderer }) => renderer.compute(this.oba, [0, 1, 1]),
      update: ({ renderer }) => this.krok(renderer) });
  }

  reset() {
    this.gpu.mesh.visible = false;
    this.ostatnio = this.t = this.koniec = this.silnikiDo = -Infinity;
    this.silniki = this.mapa = false;
    this.maska = 0;
  }

  // Siatka i pakiety zostają w ramie planety. Wyłącznie CPU odejmuje duże przesunięcia.
  // Przy zmianie pola pakiety w locie przechodzą do nowej ramy w tym samym kroku co transport.
  klatka(t, grupa, s, wys, slonce, strugi) {
    if (!this.wl || wys >= 2800) return this.reset();
    const gpu = this.gpu, { mesh, wiatr, rama, cel, porywy } = gpu, p = this.p;
    const wieje = s.piasek > 0.025 && s.brt > 0 && s.teren > 0 && Math.max(s.snieg, s.kra, s.lodowiec) < 0.94;
    let dysze = 0;
    if (strugi) for (let i = 0; i < 8; i++) {
      if (strugi.cele[i].w > 0 && strugi.piasek[i] > 0.025) dysze |= 1 << i;
    }
    const { x, y } = this.miejsce;
    // Na wysokości obejmij środek kadru. Przy samym gruncie patrzymy prawie
    // wzdłuż stycznej, więc zostaw wokół oka miejsce na bliskie strugi.
    const e = this.kamera.matrixWorld.elements;
    const od = Math.min(2350, wys / Math.max(0.12, e[10])) * MathUtils.smoothstep(wys, 95, 420);
    const dx = -od * e[8], dy = -od * e[9];
    p.set(dx, dy, 0).applyQuaternion(grupa.quaternion);
    p.x += grupa.position.x - x;
    p.y += grupa.position.y + y;
    p.z += grupa.position.z;
    const d2 = p.distanceToSquared(this.poczatek);
    if (t < this.t || t - this.t > 0.5 || d2 > ZASIEG ** 2) this.reset();
    if (wieje || dysze) this.koniec = t + ZYCIE;
    if (t >= this.koniec) return this.reset();
    this.t = t;
    this.wieje = wieje;
    const nowa = !mesh.visible || d2 > 180 ** 2;
    if (nowa) {
      this.odPlanety.makeRotationFromQuaternion(grupa.quaternion).setPosition(p).invert();
      if (mesh.visible) {
        rama.value.makeRotationFromQuaternion(mesh.quaternion).setPosition(this.poczatek).premultiply(this.odPlanety);
        // Ta sama faza porywu po zmianie początku mapy, niezależnie od toru kamery.
        const w = wiatr.value, a = porywy.value, e = rama.value.elements;
        a.x = (a.x - 0.046 * (e[12] * w.x + e[13] * w.y)) % (2 * Math.PI);
        a.y = (a.y - 0.028 * (e[13] * w.x - e[12] * w.y)) % (2 * Math.PI);
      } else porywy.value.set(0, 0, 0, 0);
      this.poczatek.copy(p);
      gpu.przesuniecie.value.set(dx, dy);
      mesh.quaternion.copy(grupa.quaternion);
      wiatr.value.set(this.u.E.value.dot(kierunek), this.u.N.value.dot(kierunek));
      if (wiatr.value.lengthSq() < 1e-8) wiatr.value.set(1, 0);
      wiatr.value.normalize();
      this.mapa = true;
    }
    mesh.position.set(this.poczatek.x + x, this.poczatek.y - y, this.poczatek.z);
    p.applyMatrix4(this.odPlanety);
    cel.value.set(p.x, p.y);
    // W strugach pozycje są względem środka ciała. Zewnętrzną część śladu nadal
    // obsługuje podmuch3D, także na granicy piasku i innego materiału.
    this.maska = this.dysze = 0;
    for (let i = 0; i < 8; i++) {
      const d = gpu.dysze[i];
      d.w = 0;
      if (!(dysze & (1 << i))) continue;
      const trafienie = strugi.cele[i];
      p.set(trafienie.x, trafienie.y, trafienie.z).applyMatrix4(this.odPlanety);
      if ((p.x - cel.value.x) ** 2 + (p.y - cel.value.y) ** 2 > 485 ** 2) continue;
      d.set(p.x, p.y, Math.max(12, strugi.rodzaj[i].w * 2.4), Math.min(1, trafienie.w));
      this.dysze |= 1 << i;
      if (strugi.piasek[i] > 0.75) this.maska |= 1 << i;
    }
    if (this.dysze) this.silnikiDo = t + ZYCIE;
    mesh.visible = true;
    const dt = t - this.ostatnio;
    const silniki = t < this.silnikiDo;
    this.oblicz = this.mapa || dt >= 1 / HZ || silniki !== this.silniki;
    gpu.widok.value.set(this.oblicz ? 0 : dt, 0.12 + 0.88 * MathUtils.smoothstep(slonce, -0.17, 0.42),
      1 - MathUtils.smoothstep(wys, 1450, 2800), t % (100 / 0.17));
    if (!this.oblicz) return;
    mesh.geometry.instanceCount = silniki ? LICZBA : WIATR;
    gpu.krok.setCount(mesh.geometry.instanceCount);
    porywy.value.z = Number(silniki && !this.silniki);
    porywy.value.w = Number(wieje);
    gpu.czas.value.set(Math.min(dt, 0.15), t % (50 * Math.PI), Number(this.ostatnio < 0), Number(this.mapa && this.ostatnio >= 0));
  }

  krok(renderer) {
    if (!this.gpu.mesh.visible || !this.oblicz) return;
    renderer.compute(this.mapa ? this.oba : this.gpu.krok);
    this.stat.kroki++;
    if (this.mapa) this.stat.mapy++;
    if (this.wieje) this.stat.wiatr++;
    if (this.dysze) this.stat.dysze++;
    this.ostatnio = this.t;
    this.silniki = this.t < this.silnikiDo;
    this.oblicz = this.mapa = false;
  }
}
