// Obraz lądu: okna na karcie (kernele raz na klatkę, przed passami) i jedna siatka z płatów wokół oka.
import { BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Sphere, Vector3 } from 'three/webgpu';
import { oknaLadu, MAKS_PLATOW } from '../../game/ringSzeroki/okna.js';
import { zbierzZakres } from '../zakresyWysylki.js';
import { WARIANT_INSTANCJI } from '../rozgrzewka.js';
import { oddajKopieCpu } from '../tsl/kopiaCpu.js';
import { wypiekLadu } from './wypiekLadu.js';
import { materialLadu } from './material.js';
import { OBROTY_FAL } from './woda.js';
import { mostyLadu } from './mosty.js';
import { lasLadu } from './las.js';
import { podporyLadu } from './podpory.js';
import { nieboLadu } from './powietrze.js';
import { filary } from '../../game/ringSzeroki/podpory.js';
import { ILE_JEDN } from '../../game/ringSzeroki/mapa.js';
import { LAD_BEZ_MIASTA, S_WOJSKA as X_MIASTA } from '../../game/ringSzeroki/doki.js';
import { tabelaDrog } from '../../game/ringSzeroki/drogi.js';

const N = 32;
/** Płat 33 × 33 z przekątną (0, 0)–(1, 1): tak samo dzieli się brzeg poziomu rzadszego. */
function plat() {
  const g = new InstancedBufferGeometry(), p = new Float32Array(3 * (N + 1) ** 2), idx = new Uint16Array(6 * N * N);
  for (let j = 0, k = 0; j <= N; j++) for (let i = 0; i <= N; i++) { p[k++] = i; p[k++] = j; p[k++] = 0; }
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1;
    idx[k++] = a; idx[k++] = b; idx[k++] = d; idx[k++] = a; idx[k++] = d; idx[k++] = c;
  }
  g.setAttribute('position', new BufferAttribute(p, 3));
  g.setIndex(new BufferAttribute(idx, 1));
  g.boundingSphere = new Sphere(new Vector3(), 1);
  return g;
}

/** `slonce` — kąt kierunku ze środka obręczy na Słońce w scenie [rad]. */
export function obrazLadu(C, lad, mapa, srodek, slonce, tekstury, ocean = null, drzewa = null) {
  const okna = oknaLadu(lad), tabela = tabelaDrog(lad), wypiek = wypiekLadu(lad, mapa, okna, tabela), { m, U } = materialLadu(lad, wypiek, tekstury, ocean);
  wypiek.slonce.value.set(Math.cos(slonce - lad.kat), Math.sin(slonce - lad.kat));
  const g = plat(), platy = new InstancedBufferAttribute(okna.stan.platy, 4);
  g.setAttribute('plat', platy);
  g.instanceCount = 0;
  const model = new Mesh(g, m);
  model.name = 'Terra Nova: ląd';
  // Za nieprzezroczystą zabudową. Przy R01 wiele pikseli gruntu zasłania sam port.
  model.renderOrder = 3;
  model.frustumCulled = false; model.matrixAutoUpdate = false;
  C.scene.add(model);
  C.warmup.add({ name: 'Szeroki ring Terra Novy', objects: () => [model], phase: 'loading', ortho: false, variant: WARIANT_INSTANCJI });
  const mosty = mostyLadu(lad, tabela);
  const las = drzewa ? lasLadu(C, lad, wypiek, U, drzewa) : null;
  const podpory = podporyLadu(C, lad, U, tekstury.blacha, filary(lad));
  const niebo = nieboLadu(C, U, lad.jednostka);
  let miasto = false, licz = false, naraz = 99;      // pierwsze okna powstają pod kurtyną, wszystkie naraz
  const krok = {
    name: 'Ląd ringu',
    warm({ renderer }) { for (const k of wypiek.kernele) k.count = 64; renderer.compute(wypiek.kernele); oddajKopieCpu(renderer, wypiek.bufory); },
    update({ renderer }) { if (licz) { renderer.compute(wypiek.kernele); licz = false; } }
  };
  C.addFxStep(krok);

  /** Kamera klatki: position, przod, fov, viewW, viewH. */
  function ustaw(c, czas = 0) {
    const e = c.position, S = okna.ustaw(e.x - srodek.x, e.y - srodek.y, e.z, naraz);
    naraz = 3;
    // Dwa wywołania między rysunkami: nic nie może przepaść, więc prostokąty czekają na krok karty.
    licz = wypiek.przygotuj() || licz;
    U.oko.value.set(S.E0[0], S.E0[1]); U.reszta.value.set(S.reszta[0], S.reszta[1]);
    U.baza.value.set(Math.cos(S.kat), Math.sin(S.kat)); U.wys.value = S.wys; U.czas.value = czas % 3600; U.lMin.value = S.lMin;
    { let d = X_MIASTA / lad.jednostka - S.E0[0]; d -= Math.round(d / ILE_JEDN) * ILE_JEDN; U.miasto.value.set(d, miasto ? LAD_BEZ_MIASTA / lad.jednostka : 0); }
    for (let l = 0; l < U.granice.array.length; l++) U.granice.array[l].fromArray(S.granice, 4 * l);
    model.position.set(e.x, e.y, e.z); model.updateMatrix(); model.matrixWorldNeedsUpdate = true;
    // Fazy fal z położenia oka w double, zegar gry: w pauzie woda stoi.
    ocean?.klatkaRingu(S.X * lad.jednostka, S.D * lad.jednostka, Math.max(0, S.odl), czas, OBROTY_FAL);
    const t = Math.tan((c.fov ?? 50) * Math.PI / 360), a = (c.viewW || 16) / (c.viewH || 9);
    kam.przod = c.przod; kam.polowa = Math.min(1.5, Math.atan(t * Math.sqrt(1 + a * a)) + .06);
    g.instanceCount = okna.platy(kam);
    zbierzZakres(platy, 0, g.instanceCount * 4);
    kam.oko = model.position; kam.pxNaRad = (c.viewH || 1080) / (2 * t);
    if (niebo.visible) { niebo.position.copy(model.position); niebo.updateMatrix(); niebo.matrixWorldNeedsUpdate = true; }
    las?.ustaw(S, kam);
    podpory.ustaw(S, kam, mosty(S));
  }
  const kam = { przod: [0, 0, -1], polowa: 1, oko: null, pxNaRad: 1000 };

  /** Próba do wyboru: cienka warstwa powietrza, 0 albo 1. Gra jej nie włącza, robi to narzędzie zrzutów. */
  function powietrze(ile) { U.powietrze.value = ile; niebo.visible = ile > 0; }

  return { /** Miasto wojskowe stoi i kryje swój grunt. */ zMiastem(wl) { miasto = wl; }, ustaw, powietrze, niebo, naraz(n) { naraz = n; }, okna, wypiek, model, tabela, mosty, kam, podpory, las, stan: () => ({ podpory: podpory.stan(), kepy: las?.stan(), lMin: okna.stan.lMin, platy: okna.stan.nPlatow, trojkaty: okna.stan.nPlatow * 2 * N * N, odlegloscGruntu: okna.stan.odl }) };
}
