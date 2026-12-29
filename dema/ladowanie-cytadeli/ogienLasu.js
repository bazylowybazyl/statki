// PŁONĄCY LAS PO LĄDOWANIU — płomienie, iskry i dym. Stan drzew: `pozarLasu.js`, liczby i zegar: `pozarLasuLiczby.js`, obraz ognia
// i dymu wspólny z pożarami miasta: `budowa-miasta/ogienObraz.js`, `ogienDym.js`.
//
// Które drzewa płoną, wybiera karta: kernel bierze zagajniki lasu (te same, z których powstają obrazki drzew), liczy stan każdego pnia
// i dopisuje płomień do listy. Rysunek jest pośredni, więc procesor nie zna liczby drzew. Dym to kilkadziesiąt słupów, których bieg liczy
// procesor, postawionych tam, gdzie naprawdę rośnie las. Zabudowa chowa drzewo pod ziemię, a z nim jego płomień.
import * as THREE from 'three/webgpu';
import { Fn, If, Loop, atomicAdd, atomicLoad, atomicMin, atomicStore, dot, float, floor, fract, instanceIndex, step, storage, uint, uniform, uniformArray, vec2, vec3, vec4 } from 'three/tsl';
import { PNI, skalaDrzewa, wzoryZagajnikow } from '../planeta-seamless/gestyLas.js';
import { NR_PLATU } from '../planeta-seamless/oknoPlatow.js';
import { probka, smooth } from '../planeta-seamless/pole.js';
import { WIATR_MS } from '../planeta-seamless/poleChmur.js';
import { pokrycieLasu, wilgocGruntu } from '../../src/game/planeta21/pokrycie.js';
import { ISKIER, REKORD, buforOgni, klasaTempa, kwady, materialIskier, materialPlomieni, uniformyOgnia } from '../budowa-miasta/ogienObraz.js';
import { oswietlDym, uniformyDymu, utworzDymy } from '../budowa-miasta/ogienDym.js';
import { KOD, LOS, POZAR, silaSlupa, slupyLasu } from './pozarLasuLiczby.js';

const zm = (typ, w) => { const z = typ(0).toVar(); z.assign(w); return z; };
/** Najwięcej płomieni naraz, wysokość i szerokość bryły płonącej korony [m modelu], po niej ognia przy pniu. */
const PLOMIENI = 6144, KORONA = [27, 14], PIEN = [9, 5];
/** Klasa tempa płonącego drzewa, ta sama dla korony i dla dogasającego pnia. */
const TEMPO = klasaTempa(20);
/**
 * Temperatura i jasność płomieni lasu. Tysiące ogni nakładają się w kadrze, więc każdy jest chłodniejszy i ciemniejszy niż samotny pożar budynku:
 * przy pełnej sile ściana ognia była białą plamą.
 */
const ZAR = 0.52, MOC = 0.55;
/** Ostatni płomień gaśnie tyle sekund po przyziemieniu. */
const DO_KIEDY = 175;
/** Wiatr przy ziemi wobec wiatru chmur. */
const PRZY_ZIEMI = 0.27;

/**
 * `atlasy` — z `wczytajOgien`, `planeta` — scena planety z gęstym lasem, `ladowisko` — haki `oddzialywanie.js`, `p` — pole planety.
 * Zwraca { grupa, krok, zacznij(cel), klatka(stan), rozgrzewka(), stan() }. `krok` idzie po krokach planety.
 */
export function utworzOgienLasu({ atlasy, planeta, ladowisko, srodek, p, kamera }) {
  const { uniformy: u, lasNowy: las } = planeta, { pozar } = ladowisko, U = uniformyOgnia(), D = uniformyDymu();
  const grupa = new THREE.Group(), ognie = buforOgni(PLOMIENI, 'ognieLasu');
  grupa.name = 'Pożar lasu';
  // Ile ich naprawdę jest, wie karta, ale siatki z zerem instancji three nie rysuje wcale, także z rozkazem pośrednim.
  const dymy = utworzDymy(atlasy.dym, slupyLasu({ x: 1, y: 0 }).length, U, D, 'dym lasu');
  const plomienie = kwady(materialPlomieni(atlasy.plomien, ognie.wezel, U, 'las', 1.9, dymy.przezDym), PLOMIENI), iskry = kwady(materialIskier(ognie.wezel, U, 'iskry lasu'), PLOMIENI * ISKIER);
  const rozkaz = new THREE.IndirectStorageBufferAttribute(new Uint32Array([6, 0, 0, 0, 0, 6, 0, 0, 0, 0]), 1);
  plomienie.geometry.setIndirect(rozkaz, 0); iskry.geometry.setIndirect(rozkaz, 20);
  // Dym pod płomieniami: ile ognia widać zza słupa, liczy każdy płomień z miejsc dymu (`przezDym`).
  dymy.mesh.renderOrder = 20; plomienie.renderOrder = 21; iskry.renderOrder = 22;
  for (const o of [plomienie, iskry, dymy.mesh]) { o.matrixAutoUpdate = false; o.visible = false; }
  grupa.add(dymy.mesh, plomienie, iskry);

  // ------------------------------------------------------------------------------------------------ wybór płomieni na karcie
  const kroki = [], plany = uniformArray(Array.from({ length: 6 }, () => new THREE.Vector4()), 'vec4'), pochyl = uniform(new THREE.Vector2());
  if (las) {
    const { daleko } = las, ILE = daleko.PLATY * daleko.LIMIT, bWzory = new THREE.StorageBufferAttribute(wzoryZagajnikow(), 4);
    const czyt = b => storage(b, 'vec4', b.count).toReadOnly(), liczby = storage(rozkaz, 'uint', rozkaz.count).toAtomic(), licznik = i => liczby.element(uint(i));
    const zeruj = Fn(() => { atomicStore(licznik(1), uint(0)); atomicStore(licznik(6), uint(0)); })().compute(1, [1]);
    zeruj.name = 'pożar lasu: zerowanie';
    const przytnij = Fn(() => {
      atomicMin(licznik(1), uint(PLOMIENI));
      atomicStore(licznik(6), atomicLoad(licznik(1)).mul(uint(ISKIER)));
    })().compute(1, [1]);
    przytnij.name = 'pożar lasu: granica listy';
    const wKadrze = (lok, r) => { const w = zm(float, 1); for (let i = 0; i < 6; i++) w.mulAssign(step(-r, dot(plany.element(i).xyz, lok).add(plany.element(i).w))); return w; };
    const wybierz = Fn(() => {
      const dane = czyt(daleko.dane), platy = czyt(daleko.platy), wzory = czyt(bWzory);
      const plat = zm(vec4, platy.element(instanceIndex.div(uint(daleko.LIMIT)))), nr = zm(float, floor(plat.w.div(NR_PLATU))), w = zm(uint, instanceIndex.mod(uint(daleko.LIMIT)));
      If(w.lessThan(uint(plat.w.sub(nr.mul(NR_PLATU)))), () => {
        const rekord = zm(uint, uint(nr).mul(uint(daleko.LIMIT)).add(w).mul(uint(2))), a = zm(vec4, dane.element(rekord));
        const swiat = zm(vec3, a.xyz.add(plat.xyz)), lok = zm(vec3, vec3(dot(swiat, u.E), dot(swiat, u.N), dot(swiat, u.Z).sub(u.baza))), xy = zm(vec2, pozar.odSrodka(lok));
        If(dot(xy, xy).lessThan((POZAR.skraj + 130) ** 2).and(wKadrze(lok, 95).greaterThan(0)), () => {
          const b = zm(vec4, dane.element(rekord.add(uint(1)))), stan16 = zm(float, floor(b.w.div(16))), wzor = zm(float, b.w.sub(stan16.mul(16))), gest = b.z.div(PNI);
          Loop({ start: uint(0), end: uint(b.z), type: 'uint', condition: '<', name: 'pien' }, ({ pien }) => {
            const wz = zm(vec4, wzory.element(uint(wzor).mul(uint(PNI)).add(pien))), typ = zm(float, fract(a.w.add(wz.z)));
            const nasada = zm(vec3, lok.add(vec3(wz.xy, dot(wz.xy, b.xy)))), kod = pozar.kodDrzewa(nasada, typ);
            If(kod.greaterThan(KOD).and(kod.lessThan(LOS.zyje * KOD)), () => {
              const { sila, korona, ile } = pozar.plomien(kod, typ);
              If(sila.greaterThan(0.03), () => {
                const p = zm(vec3, nasada);
                // Miasto i tunele chowają drzewo głęboko pod ziemię: tam nie ma się co palić.
                ladowisko.rosliny(p);
                If(p.z.greaterThan(nasada.z.sub(42)), () => {
                  const miejsce = zm(uint, atomicAdd(licznik(1), uint(1)));
                  If(miejsce.lessThan(uint(PLOMIENI)), () => {
                    const o = miejsce.mul(uint(REKORD)), skala = zm(float, skalaDrzewa(typ, gest, stan16.div(15))), l1 = fract(typ.mul(53.7)), l3 = fract(typ.mul(83.1));
                    const wys = korona.mul(KORONA[0] - PIEN[0]).add(PIEN[0]).mul(l3.mul(0.5).add(0.75)).mul(skala);
                    ognie.zapis.element(o).assign(vec4(p.add(vec3(0, 0, korona.mul(0.5).mul(skala).add(0.1))), wys));
                    ognie.zapis.element(o.add(uint(1))).assign(vec4(korona.mul(KORONA[1] - PIEN[1]).add(PIEN[1]).mul(l1.mul(0.4).add(0.8)).mul(skala), sila, typ.add(TEMPO), l3.mul(0.16).add(ZAR)));
                    ognie.zapis.element(o.add(uint(2))).assign(vec4(pochyl.mul(wys), 0.55, ile));
                  });
                });
              });
            });
          });
        });
      });
    })().compute(ILE);
    wybierz.name = 'pożar lasu: płomienie';
    kroki.push(zeruj, wybierz, przytnij);
  }

  // ------------------------------------------------------------------------------------------------ słupy dymu
  const slupy = [], wiatr = { x: 0, y: 0 }, s = {};
  let start = -4, czas = -1e4, plonie = false, moc = MOC;
  /** Miejsca słupów wokół lądowiska `cel` ({ lon, lat, wysokosc }): tylko tam, gdzie rośnie las. */
  function zacznij(cel, chwilaStrug) {
    start = chwilaStrug; slupy.length = 0;
    const cosLat = Math.cos(cel.lat), sinLon = Math.sin(cel.lon), cosLon = Math.cos(cel.lon), sinLat = Math.sin(cel.lat);
    // Osie miejsca jak `geografia` w `kadr.js`: E = (sin lon, 0, cos lon), N = Z × E.
    wiatr.x = (WIATR_MS[0] * sinLon + WIATR_MS[2] * cosLon) * PRZY_ZIEMI;
    const Z = [-cosLon * cosLat, sinLat, sinLon * cosLat], E = [sinLon, 0, cosLon], N = [Z[1] * E[2] - Z[2] * E[1], Z[2] * E[0] - Z[0] * E[2], Z[0] * E[1] - Z[1] * E[0]];
    wiatr.y = (WIATR_MS[0] * N[0] + WIATR_MS[1] * N[1] + WIATR_MS[2] * N[2]) * PRZY_ZIEMI;
    pochyl.value.set(wiatr.x, wiatr.y).multiplyScalar(0.035);
    for (const q of slupyLasu(wiatr)) {
      probka(p, cel.lon + q.x / (p.R * cosLat), cel.lat + q.y / p.R, s);
      const gest = smooth(0.06, 0.5, pokrycieLasu(p, s, wilgocGruntu(s)));
      if (gest < 0.08) continue;
      // Grunt po lądowaniu: płyta do 188 m, dalej skarpa do prawdziwego terenu.
      const z = (s.h - cel.wysokosc) * smooth(188, 430, q.r) + (q.rodzaj === 'smuzka' ? 1 : 7);
      slupy.push({ ...q, z, wiatr, t: 0, sila: wiek => silaSlupa(q, czas - wiek, start), gestosc: q.gestosc * gest, blask: 0, faluje: q.rodzaj === 'smuzka' ? 0.09 : 0.05 });
    }
  }
  function dym(ox, oy, oz) {
    dymy.zacznij();
    for (const q of slupy) { q.t = czas; q.blask = q.rodzaj === 'smuzka' ? 0 : silaSlupa(q, czas, start); dymy.slup(q); }
    dymy.zakoncz(ox, oy, oz);
  }

  const macierz = new THREE.Matrix4(), kadr = new THREE.Frustum(), oko = new THREE.Vector3();
  /**
   * Co klatkę, po ustawieniu kamery: `t` — czas pożaru, `slonce` — kierunek światła w scenie, `noc` — mnożnik nocy (Vector3),
   * `mgla` — [r, g, b, gęstość na metr], `widac` — false na mapie planety.
   */
  function klatka({ t, slonce, noc, dzien, mgla, widac = true }) {
    czas = t;
    const trwa = widac && t > start - 0.5 && t < POZAR.koniec + 30;
    plonie = trwa && t < DO_KIEDY;
    plomienie.visible = iskry.visible = plonie && !!las;
    if (!trwa) { if (dymy.mesh.visible) dymy.zgas(); return; }
    U.czas.value = t - start; U.dzien.value = dzien * noc.y; U.moc.value = moc;
    D.slonce.value.copy(slonce); oswietlDym(D, U, slonce.z, noc, mgla);
    dymy.mesh.position.copy(srodek()); dymy.mesh.updateMatrix(); dymy.mesh.updateMatrixWorld(true);
    oko.setFromMatrixPosition(kamera.matrixWorld).sub(dymy.mesh.position); dymy.odD.copy(dymy.mesh.position);
    dym(oko.x, oko.y, oko.z);
  }
  const krok = {
    name: 'Pożar lasu — płomienie',
    warm({ renderer }) { if (kroki.length) renderer.compute(kroki); },
    update({ renderer }) {
      if (!plonie || !kroki.length) return;
      macierz.multiplyMatrices(u.kamera.projectionMatrix, u.kamera.matrixWorldInverse);
      kadr.setFromProjectionMatrix(macierz, u.kamera.coordinateSystem);
      for (let i = 0; i < 6; i++) plany.array[i].set(kadr.planes[i].normal.x, kadr.planes[i].normal.y, kadr.planes[i].normal.z, kadr.planes[i].constant);
      renderer.compute(kroki);
    }
  };
  /** Na czas kompilacji: wszystko widoczne, z kilkoma instancjami. */
  function rozgrzewka() {
    const lista = [plomienie, iskry, dymy.mesh], bylo = lista.map(q => q.visible);
    for (const q of lista) q.visible = true;
    dymy.mesh.geometry.instanceCount = 2;
    return () => { lista.forEach((q, i) => { q.visible = bylo[i]; }); dymy.zgas(); };
  }
  return {
    grupa, krok, zacznij, klatka, rozgrzewka, U, D,
    /** Wiatr przy ziemi w osiach miejsca [m/s]; miasto bierze ten sam obiekt, więc jego dymy idą w tę samą stronę. */
    wiatr,
    ustawMoc(x) { moc = x; },
    /** Do narzędzi: ile płomieni wybrała karta, ile kłębów dymu stoi. */
    async licznik(renderer) { const l = new Uint32Array(await renderer.getArrayBufferAsync(rozkaz)); return { plomieni: l[1], iskier: l[6], dymow: dymy.liczba, slupow: slupy.length, wiatr: [wiatr.x, wiatr.y] }; }
  };
}
