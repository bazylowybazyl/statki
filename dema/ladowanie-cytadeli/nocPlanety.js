// NOC NA PLANECIE — światło księżyca i poświata miasta na gruncie, lesie, wodzie i niebie sceny lądowania.
//
// Materiały planety same liczą światło z kierunku Słońca i nie znają drugiego źródła. Prawdziwy księżyc to jednak to samo Słońce
// odbite w lustrze, setki tysięcy razy słabsze, więc nocą kierunek światła wraca nad horyzont, a gotowa barwa jest mnożona przez
// `ksiezyc`: ten sam cień grani i chmur, te same korony i refleks na wodzie, tylko chłodno i ciemno. Godzinę na światło
// zamienia `dobaMiasta.js`. Moduły `planeta-seamless` zostają bez zmian, bo mnożnik wchodzi w miejsca wspólne: `pogoda.widok` (rośliny
// i kamienie), hak `barwa` (poświata na gruncie) oraz wyjście materiału gruntu i nieba.
// Tarczę, koronę i blask Słońca oraz gwiazdy rysuje niebo gry (`niebosklon.js`). Tu jest tylko tarcza księżyca.
//
// POŚWIATA. Kratka 192 × 192 co 64 m trzyma udział zabudowy, rozmyty na sąsiednie oczka. Bez próbnika, bo grunt ma ich komplet.
import * as THREE from 'three/webgpu';
import { Fn, If, cameraProjectionMatrixInverse, cameraWorldMatrix, clamp, dot, exp, float, floor, fract, ivec2, length, max, mix, normalize, positionView, screenUV, smoothstep, step, textureLoad, uniform, vec2, vec3, vec4 } from 'three/tsl';

export const NOC = Object.freeze({
  /** Barwa i siła światła księżyca wobec dnia. */
  ksiezyc: [0.165, 0.21, 0.3],
  /** Niebo wobec gruntu: jaśniejsze wyglądałoby jak zmierzch. */
  niebo: 0.13,
  /** Mgła i niebo tuż nad horyzontem wobec gruntu. Bez tego nocą zostaje tam jaskrawy, dzienny błękit. */
  mgla: 0.26,
  /** Światło ulic i okien na najbliższej łące i lesie wobec dnia. */
  lampy: [0.6, 0.4, 0.21],
  /** Najwięcej, ile razy podnosi się światło niskiego księżyca: inaczej po zachodzie byłoby ciemniej niż w środku nocy. */
  niski: 2.2
});
const LAMPY = { n: 192, razem: 8 };
/** Poświata wokół niskiego światła: od jakiej jasności jest ściskana i do ilu dochodzi na niebie i we mgle. Próg bloomu to 0,9. */
const POSWIATA = { od: 0.5, niebo: 0.95, mgla: 0.8, /** Granica przy samym Słońcu i jak daleko od niego sięga [cosinus kąta: 24° i 4°]: chmury świecą tam jak w grze. */ przySloncu: 8, odSlonca: [0.9135, 0.9976], /** Mnożnik tych progów w świetle księżyca: chmura przy nim ma być srebrna, nie biała. */ noca: 0.3 };
/** Barwa i jasność tarczy księżyca. */
const TARCZA = [1.5, 1.7, 2];
/** Od horyzontu do tej wysokości [sinus kąta] niebo ciemnieje do `NOC.niebo`. Przy samym horyzoncie ma barwę mgły na gruncie, inaczej widać twardą kreskę. */
const NAD_HORYZONTEM = 0.14;

const plynnie = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Jasność lasu i gruntu przy świetle na wysokości `z` [sinus kąta] wobec światła wysoko. */
const jasnoscGruntu = z => 0.34 + 0.66 * plynnie(-0.08, 0.5, z);

/** `pole` — `PoleZabudowy`, `doMiasta` — uniform Matrix4 ze sceny do metrów miasta, `swiatlo` — `swiatloMiasta.js`: gdy działa, zastępuje poświatę z kratki. */
export function nocPlanety(pole, doMiasta, swiatlo = null) {
  const { n, razem } = LAMPY, bok = pole.oczko * razem;
  if (pole.N !== n * razem) throw Error('Poświata miasta nie pasuje do pola zabudowy.');
  const dane = new Uint8Array(n * n), udzial = new Float32Array(n * n), pom = new Float32Array(n * n);
  const mapa = new THREE.DataTexture(dane, n, n, THREE.RedFormat, THREE.UnsignedByteType);
  mapa.name = 'Miasto — poświata';
  mapa.magFilter = mapa.minFilter = THREE.NearestFilter;
  mapa.needsUpdate = true;
  const U = { swiatlo: uniform(new THREE.Vector3(1, 1, 1)), lampy: uniform(new THREE.Vector3()), noc: uniform(0), niebo: uniform(1), mgla: uniform(1), horyzont: uniform(1), zwarcie: uniform(0), przySloncu: uniform(POSWIATA.przySloncu), prog: uniform(1), ksiezyc: uniform(0) };
  const najjasniej = k => max(k.r, max(k.g, k.b));
  /** Poświata niskiego Słońca zajmuje pół nieba i bez granicy zalewa kadr bloomem. Nad progiem dochodzi łagodnie do `limit`. */
  const przytlum = (kolor, limit) => {
    const k = kolor.toVar(), l = najjasniej(k).toVar(), od = U.prog.mul(POSWIATA.od).toVar(), zapas = U.prog.mul(limit).sub(od).toVar(), nad = max(0, l.sub(od)).toVar();
    return k.mul(mix(1, od.add(nad.mul(zapas).div(nad.add(zapas))).div(max(l, od)), U.zwarcie.mul(step(od, l))));
  };

  /** Ile razy jaśniej jest w punkcie sceny od lamp miasta. Mnoży barwę, która już ma światło i cień koron. */
  const poswiata = lok => {
    const wynik = vec3(1).toVar();
    If(U.noc.greaterThan(0), () => {
      const xy = doMiasta.mul(vec4(lok, 1)).xy.toVar();
      const t = xy.sub(pole.x0).div(bok).sub(0.5).toVar(), i = floor(t).toVar(), f = fract(t).toVar();
      const w = f.mul(f).mul(f.mul(-2).add(3)).toVar();
      const q = (a, b) => textureLoad(mapa, ivec2(clamp(i.add(vec2(a, b)), 0, n - 1))).setSampler(false).x;
      const ile = mix(mix(q(0, 0), q(1, 0), w.x), mix(q(0, 1), q(1, 1), w.x), w.y);
      wynik.addAssign(U.lampy.mul(ile).mul(swiatlo ? swiatlo.U.moc.oneMinus() : 1));
      // Barwa jest potem mnożona przez `swiatlo` księżyca, więc światło lamp dostaje odwrotność.
      if (swiatlo) wynik.addAssign(swiatlo.ziemia(xy).rgb.div(U.swiatlo));
    });
    return wynik;
  };

  /** Przed budową sceny planety: poświata na gruncie. */
  function haki(ladowisko) {
    const barwa = ladowisko.barwa;
    ladowisko.barwa = (lok, ...reszta) => barwa(lok, ...reszta).mul(poswiata(lok));
  }

  /** Udział mgły między okiem a punktem `lok` sceny, wzór z `planeta-seamless`. */
  const ileMgly = (lok, wys) => {
    const droga = vec3(lok).sub(vec3(0, 0, wys)).toVar(), d = length(droga).toVar();
    const gestosc = mix(1 / 20500, 1 / 155000, smoothstep(0, 9300, wys)).mul(mix(0.24, 1, smoothstep(0.31, 0.99, length(droga.xy).div(max(1, d)))));
    return float(1).sub(exp(d.negate().mul(gestosc)));
  };
  /** Rzecz na gruncie: daleka ciemnieje nocą razem z mgłą, a mgła pod niskim Słońcem nie zalewa kadru. Odblask na bliskiej wodzie zostaje. */
  const wMgle = (kolor, lok, wys) => {
    const m = ileMgly(lok, wys).toVar();
    return przytlum(vec3(kolor).mul(U.swiatlo).mul(mix(1, U.mgla, m)), mix(6, POSWIATA.mgla, smoothstep(0.15, 0.6, m)));
  };

  /** Po budowie sceny, przed kompilacją materiałów: grunt, rośliny, kamienie, niebo i mgła. */
  function wepnij(planeta) {
    const [kula, niebo] = planeta.scena.children, { pogoda } = planeta, dawny = pogoda.widok, powietrze = pogoda.powietrze;
    // Kadłub cytadeli świecą lampy sceny, nie Słońce z materiału, więc bierze widok bez mnożnika.
    pogoda.widokKadluba = dawny;
    pogoda.widok = (lok, kolor, walka) => wMgle(dawny.call(pogoda, lok, kolor.mul(poswiata(lok)), walka), lok, planeta.uniformy.wys);
    pogoda.powietrze = ray => przytlum(powietrze(ray).mul(U.swiatlo).mul(U.mgla), POSWIATA.mgla);
    const grunt = kula.material.colorNode, tlo = niebo.material.fragmentNode;
    kula.material.colorNode = Fn(() => wMgle(vec3(grunt), cameraWorldMatrix.mul(vec4(positionView, 1)).xyz, planeta.uniformy.wys))();
    // Alfa nieba mówi, ile widać tego, co jest za powietrzem i chmurami (`nieboGry.js`): Słońca i gwiazd.
    niebo.material.fragmentNode = Fn(() => {
      const dzienne = vec4(tlo).toVar();
      const wOku = cameraProjectionMatrixInverse.mul(vec4(screenUV.x.mul(2).sub(1), float(1).sub(screenUV.y.mul(2)), 1, 1)).xyz;
      const ray = normalize(cameraWorldMatrix.mul(vec4(wOku, 0)).xyz).toVar();
      const ciemniej = mix(U.horyzont, U.niebo, smoothstep(0, NAD_HORYZONTEM, ray.z));
      // Reszta nieba zostaje w ryzach, a wokół niskiego Słońca chmury znów oślepiają. Księżyc tego nie dostaje.
      const blisko = smoothstep(...POSWIATA.odSlonca, dot(ray, planeta.uniformy.sun)).pow2().mul(U.prog.sub(POSWIATA.noca).div(1 - POSWIATA.noca)).toVar();
      const kolor = przytlum(dzienne.rgb.mul(U.swiatlo).mul(ciemniej), mix(POSWIATA.niebo, U.przySloncu, blisko)).toVar();
      kolor.addAssign(vec3(...TARCZA).mul(smoothstep(0.99994, 0.99998, dot(ray, planeta.uniformy.sun))).mul(dzienne.a.oneMinus()).mul(U.ksiezyc));
      return vec4(kolor, dzienne.a);
    })();
  }

  /** Po zmianie zabudowy. `ramka` — zmienione oczka pola [i0, j0, i1, j1]. */
  function odswiez(ramka) {
    if (!ramka) return;
    const { d, N } = pole, od = v => Math.max(0, Math.floor(v / razem)), dokad = v => Math.min(n - 1, Math.floor(v / razem));
    for (let j = od(ramka[1]); j <= dokad(ramka[3]); j++) for (let i = od(ramka[0]); i <= dokad(ramka[2]); i++) {
      let ile = 0;
      for (let b = 0; b < razem; b++) for (let a = 0, o = (j * razem + b) * N + i * razem; a < razem; a++, o++) if (d[o] < 0) ile++;
      udzial[j * n + i] = ile / (razem * razem);
    }
    // Dwa przejścia 1 2 1: światło sięga ulicę dalej niż zabudowa.
    for (let j = 0; j < n; j++) for (let i = 0, o = j * n; i < n; i++, o++) pom[o] = (udzial[o - (i > 0)] + 2 * udzial[o] + udzial[o + (i < n - 1)]) / 4;
    for (let j = 0, o = 0; j < n; j++) for (let i = 0; i < n; i++, o++) dane[o] = Math.round(255 * Math.min(1, (pom[j ? o - n : o] + 2 * pom[o] + pom[j < n - 1 ? o + n : o]) / 4));
    mapa.needsUpdate = true;
  }

  const barwa = NOC.ksiezyc.map(Math.log);
  /** `p` z `nieboMiasta` (`ksiezyc`, `lampy`, `swiatlo`); null — dzień (mapa, lot). */
  function ustaw(p) {
    const k = p?.ksiezyc ?? 0, l = p?.lampy ?? 0, s = U.swiatlo.value.set(Math.exp(barwa[0] * k), Math.exp(barwa[1] * k), Math.exp(barwa[2] * k));
    if (k > 0) s.multiplyScalar(Math.pow(Math.min(NOC.niski, 1 / jasnoscGruntu(p.swiatlo[2])), k));
    U.noc.value = l;
    // W locie i w wysokim Słońcu niebo zostaje bez zmian.
    U.zwarcie.value = p?.niskie ?? 0;
    // Księżyc wschodzi, gdy Słońca już nie ma (`dobaMiasta.js`, `tarcza`).
    U.ksiezyc.value = p?.slonce && p.slonce[2] < -0.02 ? p.tarcza : 0;
    // Niebo ciemnieje przez cały zmierzch, nie tylko w chwili, gdy światło przejmuje księżyc.
    const ciemno = p?.slonce ? plynnie(0.03, -0.19, p.slonce[2]) * k : k;
    U.niebo.value = 1 + (NOC.niebo - 1) * ciemno; U.mgla.value = 1 + (NOC.mgla - 1) * ciemno;
    // We mgle na horyzoncie zostaje trochę ciemnego gruntu, więc niebo tuż nad nim też jest odrobinę ciemniejsze.
    U.horyzont.value = U.mgla.value * (1 - 0.14 * ciemno);
    U.prog.value = 1 + (POSWIATA.noca - 1) * k;
    // Barwa roślin i gruntu jest mnożona przez `swiatlo` dopiero na końcu, więc lampy dostają odwrotność.
    U.lampy.value.set(NOC.lampy[0] / s.x, NOC.lampy[1] / s.y, NOC.lampy[2] / s.z).multiplyScalar(l);
  }
  return { U, haki, wepnij, odswiez, ustaw, poswiata, mapa };
}
