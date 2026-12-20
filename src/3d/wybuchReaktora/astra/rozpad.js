// Tylko inscenizacja Bellatora w demie. W grze torami płyt steruje jej własny szkielet.
// Korzystamy z istniejącego bufora lotu nieruchomej makiety (rama lokalna, bez kotwicy).
import { Vector3 } from 'three/webgpu';
import { output, uniform, vec4 } from 'three/tsl';
import { gladko } from './blask.js';

function los(i) {
  const x = Math.sin(i * 68.342 + 92.15) * 43758.5453;
  return x - Math.floor(x);
}

export function rozpadBellatora(obraz, d, L) {
  const { partie } = obraz;
  const belki = obraz.brylyDla(obraz.okret).siatka;
  const mat = partie.siatki[0].material;
  const jasnosc = uniform(1);
  mat.outputNode = vec4(output.rgb.mul(jasnosc),output.a);
  const komora = new Vector3(), sr = new Vector3(), com = new Vector3().fromArray(d.com);
  let n = 0;
  for (const o of d.pj.obiekty) {
    if (!o.nazwa.startsWith('czesc__rdzen')) continue;
    komora.add(sr.fromArray(o.srodek));
    n++;
  }
  if (n) komora.divideScalar(n).sub(com);

  const { lot, nOb, u } = partie;
  const skok = lot.length / nOb;
  u.rmT.value.identity();
  u.pm.value.set(0,0,0);
  for (let i=0; i<nOb; i++) {
    sr.fromArray(d.pj.obiekty[i].srodek).sub(com).sub(komora).divideScalar(L);
    // Duże sekcje mają wspólną oś obrotu. Mniejsze płyty odrywają się od nich
    // pojedynczo, z własną prędkością i obrotem wokół środka płyty.
    const luzna = los(i) < .15;
    const x = luzna ? sr.x : (Math.floor((sr.x + sr.y*.21) * 7) + .5) / 7;
    const y = luzna ? sr.y : (Math.floor(sr.y * 14) + .5) / 14;
    const z = luzna ? sr.z : 0;
    const k = luzna ? i+41 : x*845 + y*83;
    const v = (luzna ? .21 + .132*los(k+1) : .135 + .064*los(k+1)) * L;
    const w = luzna ? 7 : 1.65;
    const j = i*skok;
    lot[j]   = lot[j+16] = komora.x + x*L;
    lot[j+1] = lot[j+17] = komora.y + y*L;
    lot[j+2] = lot[j+18] = komora.z + z*L;
    lot[j+3] = 0;
    lot[j+4] = v * (Math.sign(x) * .76 + los(k+2) - .5);
    lot[j+5] = v * (Math.sign(y) * .7 + los(k+3) - .5);
    lot[j+6] = v * (los(k+4) - .5) * 1.84;
    lot[j+7] = 0;
    lot[j+8] = 1;
    lot[j+9] = lot[j+10] = lot[j+11] = 0;
    lot[j+12] = (los(k+5) - .5) * w;
    lot[j+13] = (los(k+6) - .5) * w;
    lot[j+14] = (los(k+7) - .5) * w;
    lot[j+15] = 0;
  }
  // Punkt zdarzenia w układzie rodzica efektu.
  obraz.partie.grupa.localToWorld(komora);
  let rozpad = false;
  function klatka(t) {
    jasnosc.value = 1 - .936 * gladko(.15,.55,t);
    const dt = Math.max(0,t-.31);
    u.t.value = dt * gladko(0,.21,dt);
    if (rozpad === (dt > 0)) return;
    rozpad = dt > 0;
    belki.visible = !rozpad;
    // Jedna wysyłka przy przekroczeniu momentu oderwania, także przy cofaniu.
    for (let i=7; i<lot.length; i+=skok) lot[i] = rozpad ? 1 : 0;
    partie.wyslijLot(null,0,true);
    partie.z.koniecKlatki();
  }
  return { komora, klatka };
}
