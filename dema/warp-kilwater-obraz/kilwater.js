// dema/warp-kilwater-obraz/kilwater.js
//
// EFEKT „KILWATER” (TSL, rysuje Core3D) — wygląd wg obrazów-wzorów .tmp/warp-inspiracje/kilwater-*.png:
//  • KLIN V za rufą z cienkich, jasnych, niebiesko-białych żyłek (pęk linii wzdłuż ramienia wyginanych szumem, jasność
//    losowana na linię, przerywane wzdłuż; grubość ~1,2 px z pochodnej ekranu — ostre przy każdym zoomie), na grzbiecie
//    lekka mgiełka, wzdłuż ramienia cienka „szklana” krawędź; ramiona rozchodzą się do krawędzi kadru;
//  • SMUGI WE WNĘTRZU klina (cienkie, rzadko jasne linie wzdłuż kursu, gęstsze za dyszami);
//  • ŁUK SPIĘTRZENIA przed dziobem (dwa cienkie łuki, światło ściśnięte za nimi, mały błysk przy dziobie);
//  • REFRAKCJA na warstwie DIST Core3D (te same pola): grzbiety ramion, żyłki, soczewka wnętrza klina, rozciągnięcie
//    i „czesanie” wzdłuż kursu, łuk dziobowy — nad planetą klin załamuje pasy chmur pod sobą. Gradient przesunięcia ≪ 1
//    (lustro CPU: wakeOffsetCpu w uklad.js, test w tests/warpKilwaterObraz.test.mjs), kadłub w masce bez refrakcji;
//  • STRUGI ŚWIATŁA równoległe do kursu w trzech wysokościach (pod płaszczyzną, w niej, nad statkiem) — instancje jednej
//    siatki (Mesh + InstancedBufferGeometry), nad statkiem gasną nad kadłubem (kadłub czysty).
// Materiały: kilwaterTSL.js. Wszystko leży w układzie statku (siatki stoją w pozie obrazu statku — ten sam rekord klatki
// co model), fazy wzoru całkowane na CPU (WarpJump), krok `Core3D.addFxStep` przestawia siatki i sam woła
// updateMatrixWorld().

import * as THREE from 'three/webgpu';
import { Core3D } from '../../src/3d/core3d.js';
import { FX_DISTORT_LAYER } from '../../src/3d/fx/fxFrame.js';
import { KILWATER as K } from './uklad.js';
import { S, U, buildStreaks, buildWakeDist, buildWakeGlass, buildWakeLight } from './kilwaterTSL.js';

// ---------------------------------------------------------------------------
// Efekt: siatki, krok Core3D.fx, rozgrzewka
// ---------------------------------------------------------------------------
export class KilwaterFx {
  constructor() {
    const quad = new THREE.PlaneGeometry(1, 1, 1, 1);
    quad.translate(0.5, 0.5, 0);
    this.light = new THREE.Mesh(quad, buildWakeLight());
    this.light.name = 'kilwater: klin (światło)';
    this.light.frustumCulled = false;
    this.light.renderOrder = 5;
    this.glass = new THREE.Mesh(quad, buildWakeGlass());
    this.glass.name = 'kilwater: klin (szkło)';
    this.glass.frustumCulled = false;
    this.glass.renderOrder = 3;
    this.dist = new THREE.Mesh(quad, buildWakeDist());
    this.dist.name = 'kilwater: klin (refrakcja)';
    this.dist.frustumCulled = false;
    this.dist.layers.set(FX_DISTORT_LAYER);
    this.streaks = buildStreaks();
    this.streaks.renderOrder = 4;
    this.group = new THREE.Group();
    this.group.name = 'kilwater (demo)';
    this.group.add(this.glass, this.light, this.dist, this.streaks);
    Core3D.scene.add(this.group);
    this.frame = null;               // rekord klatki (scena pisze przed Core3D.render)
    this.layers = { arms: true, interior: true, bow: true, dist: true, streaks: true };
    this.stats = { updates: 0 };
    this.uniforms = { U, S };          // podgląd (harness)
    this._streakPeriod = 1;
    this.step = Core3D.addFxStep({ name: 'kilwater (demo warpa)', update: (ctx) => this._update(ctx) });
    Core3D.warmup.add({ name: 'kilwater: klin, szkło, refrakcja, strugi', objects: () => [this.glass, this.light, this.dist, this.streaks], phase: 'loading' });
  }

  /** Pole strug na stronę (okres wzdłuż i szerokość) z największego kadru lotu — stałe, póki nie zmieni się okno. */
  setStreakField(halfAlong, halfLat) {
    S.ext.value.set(halfAlong, halfLat);
    this._streakPeriod = halfAlong * 2;
  }

  _update(ctx) {
    const fr = this.frame;
    this.stats.updates++;
    if (!fr) { this.group.visible = false; return; }
    this.group.visible = true;
    const lk = fr.look;
    const L = fr.hull.length;
    // poza obrazu statku (ta sama co model w tej klatce): środek, kurs w osiach sceny
    this.group.position.set(fr.x, -fr.y, fr.z || 0);
    this.group.rotation.set(0, 0, -fr.course);
    this.group.updateMatrixWorld(true);
    const fx = Math.cos(fr.course), fy = -Math.sin(fr.course);
    U.rot.value.set(fx, fy, -fy, fx);
    U.hull.value.set(fr.hull.sternX, fr.hull.bowX, L, fr.hull.width);
    // kwad klina: od przed łukiem dziobowym do za kadr; w bok do ramion przy najszerszym kącie
    const behind = fr.reach;
    const lat = behind * 0.42 + L;
    U.rect.value.set(fr.hull.sternX - behind - lk.detach, -lat, fr.hull.bowX + L * (0.35 + K.bowPushL * lk.bowPush), lat);
    U.tan.value = lk.tan;
    U.len.value = Math.max(lk.grow * behind, lk.charge * L * 0.6);
    U.detach.value = lk.detach;
    U.flow.value = lk.flow;
    U.time.value = fr.time % 4096;
    U.wake.value = lk.wake;
    U.charge.value = lk.charge;
    U.bow.value.set(lk.bowLight, lk.bowDist, lk.bowPush, lk.flash);
    U.speedFrac.value = lk.speedFrac;
    U.ppu.value = fr.ppu;
    U.cosT.value = Math.cos(fr.tilt);
    const ly = this.layers;
    U.on.value.set(ly.arms ? 1 : 0, ly.interior ? 1 : 0, ly.bow ? 1 : 0, 0);
    U.distGain.value = 1;
    const lightOn = (lk.wake > 0.001 || lk.charge > 0.001 || lk.bowLight > 0.001 || lk.flash > 0.001);
    this.light.visible = lightOn && (ly.arms || ly.interior || ly.bow);
    const distOn = ly.dist && (lk.wake > 0.001 || lk.bowDist > 0.001);
    this.dist.visible = distOn;
    this.glass.visible = ly.dist && ly.arms && lk.wake > 0.001;
    if (distOn) Core3D.setDistortLayerActive(true);
    // strugi
    const P = this._streakPeriod;
    const f = (p) => { const r = (p / P) % 1; return r < 0 ? r + 1 : r; };
    S.phase.value.set(f(lk.streak0), f(lk.streak1), f(lk.streak2));
    S.len.value = lk.streakLen;
    S.vis.value = lk.streaks;
    const tg = Math.tan(fr.tilt);
    // wektor sceny (0, tg) w układzie statku: (przód · (0,1), lewo · (0,1)) · tg
    S.up.value.set(fy * tg, fx * tg);
    S.hull.value.set((fr.hull.sternX + fr.hull.bowX) * 0.5, L * 0.5 + 350, fr.hull.width * 0.5 + 350, 0);
    this.streaks.visible = ly.streaks && lk.streaks > 0.001;
  }
}
