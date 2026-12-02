// Generator statków 3D — scena dema: słońce z cieniem, światło wypełniające, tło kosmosu, mapa otoczenia (PMREM).
//
// ŚWIAT: płaszczyzna gry XY, Z w górę (BRIEF § 4). Słońce: `az` — azymut w stopniach od +X przeciwnie do zegara
// (kierunek, Z KTÓREGO świeci), `el` — wysokość nad płaszczyzną.
//
// Zasady (rozpoznanie/tsl.md § 0, § 4, § 5):
//  - zestaw świateł, `castShadow` słońca i `scene.environment` są w kluczu KAŻDEGO materiału — stoją w scenie przed
//    pierwszą kompilacją i potem się nie zmieniają. Cień gasi się `shadow.intensity` (uniform), nie `castShadow`;
//  - bryła cienia = kula okrętu na osi obrotu: kamera cienia ±R, near / far ciasno (teksel = 2R / mapa), bias liczony
//    od teksela (`bias` w jednostkach głębi kamery cienia, `normalBias` w j. świata), `updateProjectionMatrix()` po
//    każdej zmianie — three sam tego nie woła;
//  - mapa cienia nie rysuje się co klatkę (`autoUpdate = false`): strona woła `odswiezCien()` po zmianie kursu, słońca,
//    warstw albo rozbioru;
//  - mapa otoczenia powstaje RAZ (`zbudujOtoczenie`) z własnej sceny nieba ze słońcem w azymucie 0; za słońcem obraca
//    ją `scene.environmentRotation` (uniform) — podmiana tekstury przebudowałaby wszystkie materiały.
// Tło: kamera jest ortograficzna, więc niebo „z kierunku patrzenia” nie ma sensu — tło liczy się z piksela ekranu
// (gwiazdy stoją w kadrze jak nieskończenie daleki plan, bez zegara: dwa kolejne zrzuty są identyczne).
import * as THREE from 'three/webgpu';
import {
  Fn, dot, exp, float, floor, fract, length, max, mix, normalize, positionLocal, screenCoordinate,
  screenUV, smoothstep, uniform, vec2, vec3, vec4
} from 'three/tsl';

const DEG = Math.PI / 180;

/**
 * Nastawy światła (wartości startowe). Cele mierzone na zrzutach (jasność po tonach, liniowo z sRGB; wzór § 9):
 *   pokład w słońcu ok. 210 / 203 / 188 sRGB (ciepły: R − B ≥ 20; wzór 205 / 195 / 179), w scenie ~0,55 liniowo,
 *   pancerz w cieniu rzuconym 35–45% pokładu w słońcu, szary albo ciepły (R ≥ B),
 *   ściana odwrócona od słońca 15–20% pokładu.
 * Ciepło obrazu niesie słońce; niebo i wypełnienie są neutralne z lekkim ciepłem i dają razem ok. 1/3 światła pokładu
 * (więcej — a zwłaszcza niebieskie — znosiło ciepło słońca na licach i zostawiało w cieniu sam błękit: „biała glina”).
 * Biel pancerza w słońcu zostaje pod progiem bloomu gry 0,9 (sufit wyjścia w materialy.js).
 */
export const NASTAWY_SCENY = Object.freeze({
  slonceBarwa: [1.0, 0.85, 0.66],     // ciepła biel ~4400 K (po tonach gry pokład wychodzi mniej nasycony niż światło)
  slonceMoc: 2.65,                    // albedo pancerza 0,63 × 2,65 × sin 34° / π ≈ 0,30 z ~0,5 pokładu
  wypelnienieBarwa: [1.0, 0.93, 0.84], // neutralne z lekkim ciepłem
  wypelnienieMoc: 0.08,               // od strony kamery: ściana odwrócona od słońca nie jest czarna, ale zostaje ~15–20%
  otoczenieMoc: 1.0,                  // mnożnik mapy otoczenia (radiancje nieba niżej są bezwzględne)
  // Niebo świeci Z GÓRY: rozproszone z PMREM three jest rozmyte szerzej niż płat cosinusa, więc przy niebie jasnym
  // od horyzontu ściany dostawały prawie tyle światła co pokład (pomiar: 30% zamiast 15–20%). Jasna jest czasza
  // od ~35° w górę, horyzont i spód są ciemne — pokład w cieniu trzyma 35–40%, ściana odwrócona od słońca ~19%.
  nieboZenit: [0.55, 0.52, 0.475],    // radiancja czaszy nieba
  nieboSpod: [0.022, 0.021, 0.02],    // horyzont i pod nim (neutralny — niebieski spód farbował ciemny kadłub)
  nieboHoryzont: [0.55, 0.95],        // przejście spód → zenit w skali 0 (nadir) … 0,5 (horyzont) … 1 (zenit)
  lunaBarwa: [1.0, 0.9, 0.74],
  luna: [0.05, 0.25, 0.8],            // łuna po stronie słońca: szeroka (cos²), pas (cos⁸) i wąski odblask (cos³²) dla metali
  az: 140,
  el: 34,
  elOtoczenia: 34,                    // wysokość jasnego pasa w mapie otoczenia (wypiekana raz)
});

// Hasz 2D → 3 (Hoskins), wejścia całkowite (indeks komórki ekranu).
const hasz23 = (p) => {
  const p3 = fract(vec3(p.x, p.y, p.x).mul(vec3(0.1031, 0.103, 0.0973)));
  const q = p3.add(dot(p3, p3.yxz.add(33.33)));
  return fract(q.xxy.add(q.yzz).mul(q.zyx));
};

// Hasz 2D → 1 i szum wartości 2D (0…1), wklejane w kod tła — bez funkcji MaterialX three (pułapka 35).
const hasz21 = (p) => {
  const p3 = fract(vec3(p.x, p.y, p.x).mul(0.1031));
  const q = p3.add(dot(p3, p3.yzx.add(33.33)));
  return fract(q.x.add(q.y).mul(q.z));
};
function szum2(p) {
  const i = floor(p).toVar();
  const f = fract(p).toVar();
  const u = f.mul(f).mul(f.mul(-2.0).add(3.0)).toVar();
  const h = (x, y) => hasz21(i.add(vec2(x, y)));
  return mix(mix(h(0, 0), h(1, 0), u.x), mix(h(0, 1), h(1, 1), u.x), u.y);
}
/** Dwie oktawy szumu 2D, 0…1 (miękkie chmury mgławicy). */
const chmura = (p) => szum2(p).mul(0.65).add(szum2(p.mul(2.13).add(vec2(17.0, 5.0))).mul(0.35));

/** Warstwa gwiazd w pikselach CSS: komórki `bok` px, gwiazda w losowym miejscu komórki z prawdopodobieństwem `ile`. */
function gwiazdy(px, bok, ile, jasnosc) {
  const kom = floor(px.div(bok)).toVar();
  const h = hasz23(kom).toVar();
  const srodek = kom.add(h.xy.mul(0.7).add(0.15)).mul(bok);
  const wielkosc = fract(h.z.mul(57.0)).toVar();                       // 0…1, rzadko blisko 1
  const w3 = wielkosc.mul(wielkosc).mul(wielkosc);
  const r = mix(0.55, 1.05, w3);                                       // promień w px CSS
  const d = length(px.sub(srodek)).div(r);
  const jadro = exp(d.mul(d).negate());
  const jest = float(1.0).sub(smoothstep(ile, ile + 0.004, h.z));     // h.z < ile → gwiazda
  const barwa = mix(vec3(1.0, 0.82, 0.66), vec3(0.72, 0.82, 1.0), fract(h.x.mul(31.0)));
  return barwa.mul(jadro).mul(jest).mul(mix(0.06, 1.0, w3)).mul(jasnosc);
}

/**
 * @param {{ mapaCienia?: number, az?: number, el?: number, nastawy?: Partial<typeof NASTAWY_SCENY> }} [o]
 *        nastawy — nadpisania NASTAWY_SCENY (diagnostyka i strojenie na zrzutach; mapa otoczenia powstaje z nich RAZ)
 */
export function utworzScene(o = {}) {
  const N = { ...NASTAWY_SCENY };
  for (const [k, v] of Object.entries(o.nastawy || {})) {
    const wzor = NASTAWY_SCENY[k];
    if (typeof wzor === 'number' && Number.isFinite(v)) N[k] = v;
    else if (Array.isArray(wzor) && Array.isArray(v) && v.length === wzor.length && v.every(Number.isFinite)) N[k] = v.slice();
  }
  const scena = new THREE.Scene();
  scena.name = 'statki-3d';

  // — słońce z cieniem
  const slonce = new THREE.DirectionalLight(new THREE.Color().setRGB(...N.slonceBarwa), N.slonceMoc);
  slonce.name = 'słońce';
  slonce.castShadow = true;
  const rozmiar = Math.max(256, Math.min(8192, Math.round(o.mapaCienia || 4096)));
  slonce.shadow.mapSize.set(rozmiar, rozmiar);
  slonce.shadow.autoUpdate = false;
  slonce.shadow.needsUpdate = true;
  scena.add(slonce, slonce.target);

  // — wypełnienie od strony kamery (kamera patrzy ku +Y z południa): burty zwrócone do widza nie są czarne
  const wypelnienie = new THREE.DirectionalLight(new THREE.Color().setRGB(...N.wypelnienieBarwa), N.wypelnienieMoc);
  wypelnienie.name = 'wypełnienie';
  scena.add(wypelnienie, wypelnienie.target);

  // — tło kosmosu z piksela ekranu
  const uDpr = uniform(1);
  const uGwiazdy = uniform(1);
  scena.backgroundNode = Fn(() => {
    const px = screenCoordinate.div(uDpr).toVar();                    // piksele CSS, y od góry
    const uv = screenUV.toVar();
    // granat ciemniejący ku dołowi + dwie słabe chmury mgławicy (błękit i rdza)
    const n1 = chmura(vec2(uv.x.mul(3.1).add(3.7), uv.y.mul(2.2))).toVar();
    const n2 = chmura(vec2(uv.x.mul(5.3).add(29.0), uv.y.mul(4.1).add(11.3))).toVar();
    const tlo = mix(vec3(0.0085, 0.0135, 0.027), vec3(0.0045, 0.0065, 0.013), uv.y)
      .add(vec3(0.004, 0.011, 0.026).mul(smoothstep(0.42, 0.85, n1)))
      .add(vec3(0.016, 0.007, 0.003).mul(smoothstep(0.5, 0.9, n2)).mul(n1));
    const gw = gwiazdy(px, 11.0, 0.03, 0.42).add(gwiazdy(px.add(vec2(37.0, 91.0)), 37.0, 0.11, 0.8));
    return vec4(tlo.add(gw.mul(uGwiazdy)), 1.0);
  })();

  const kierunek = new THREE.Vector3(0, 0, 1);   // DO słońca
  const stan = { az: NaN, el: NaN, kulaZ: 0, R: 500, teksel: 0, otoczenie: null, uwagi: [] };

  function ulozSwiatla() {
    const R = stan.R;
    slonce.position.set(kierunek.x * 2 * R, kierunek.y * 2 * R, stan.kulaZ + kierunek.z * 2 * R);
    slonce.target.position.set(0, 0, stan.kulaZ);
    // wypełnienie: z południa (od kamery), po przeciwnej stronie osi X niż słońce, z góry
    const fx = kierunek.x >= 0 ? -0.4 : 0.4;
    const fl = Math.sqrt(fx * fx + 0.8 * 0.8 + 0.45 * 0.45);
    wypelnienie.position.set((fx / fl) * 2 * R, (-0.8 / fl) * 2 * R, stan.kulaZ + (0.45 / fl) * 2 * R);
    wypelnienie.target.position.set(0, 0, stan.kulaZ);
    slonce.updateMatrixWorld(); slonce.target.updateMatrixWorld();
    wypelnienie.updateMatrixWorld(); wypelnienie.target.updateMatrixWorld();
    slonce.shadow.needsUpdate = true;
  }

  const api = {
    scena, slonce, wypelnienie, kierunek, stan,
    nastawy: { dpr: uDpr, gwiazdy: uGwiazdy },
    /** Nastawy światła po nadpisaniach (tylko do odczytu). */
    swiatlo: Object.freeze(N),

    /** Kierunek słońca (stopnie). Zwraca true, gdy się zmienił. */
    ustawSlonce(az, el) {
      const a = Number.isFinite(az) ? az : (Number.isFinite(stan.az) ? stan.az : N.az);
      const e = Math.min(89, Math.max(3, Number.isFinite(el) ? el : (Number.isFinite(stan.el) ? stan.el : N.el)));
      if (a === stan.az && e === stan.el) return false;
      stan.az = a; stan.el = e;
      const ce = Math.cos(e * DEG);
      kierunek.set(Math.cos(a * DEG) * ce, Math.sin(a * DEG) * ce, Math.sin(e * DEG));
      // AGENT: mapa otoczenia ma słońce w azymucie 0; obrót wokół Z o +az. PMREMNode liczy
      // uv = R · (x, −y, z), więc obrót Eulera +az wokół Z daje obrót otoczenia o +az (odbicie y odwraca znak kąta
      // dwa razy). Do potwierdzenia na zrzucie: jasny pas odbić na metalu ma leżeć po stronie słońca.
      scena.environmentRotation.set(0, 0, a * DEG);
      // przy niskim słońcu ściany równoległe do światła potrzebują większego odsunięcia wzdłuż normalnej
      this._bias();
      ulozSwiatla();
      return true;
    },

    /** Bryła cienia = kula (0, 0, z), promień r. Zwraca true, gdy się zmieniła. */
    dopasujCien(z, r) {
      const R = Math.max(1, r) * 1.02;
      if (z === stan.kulaZ && R === stan.R) return false;
      stan.kulaZ = z; stan.R = R;
      const c = slonce.shadow.camera;
      c.left = -R; c.right = R; c.top = R; c.bottom = -R;
      c.near = R * 0.98; c.far = R * 3.02;
      c.updateProjectionMatrix();
      this._bias();
      ulozSwiatla();
      return true;
    },

    _bias() {
      const c = slonce.shadow.camera;
      const teksel = (2 * stan.R) / slonce.shadow.mapSize.x;
      stan.teksel = teksel;
      const el = Number.isFinite(stan.el) ? stan.el : N.el;
      // bias: głębia kamery cienia 0…1 na odcinku far − near → 1 teksel świata; normalBias: j. świata wzdłuż normalnej
      slonce.shadow.bias = -(1.0 * teksel) / Math.max(1e-3, c.far - c.near);
      slonce.shadow.normalBias = teksel * (1.5 + 1.5 * (1 - Math.sin(el * DEG)));
    },

    /** Mapa cienia do przerysowania w najbliższej klatce (kurs, warstwy, rozbiór, słońce). */
    odswiezCien() {
      slonce.shadow.needsUpdate = true;
    },

    /** Cień włącz / wyłącz — uniformem, bez zmiany klucza materiałów. */
    cien(wlaczony) {
      slonce.shadow.intensity = wlaczony ? 1 : 0;
    },

    ustawDpr(dpr) {
      uDpr.value = Math.max(0.25, dpr || 1);
    },

    /**
     * Mapa otoczenia PMREM z własnej sceny nieba: neutralne (lekko ciepłe) światło z góry, ciemny spód, ciepła łuna
     * od strony słońca (azymut 0; za słońcem obraca ją `environmentRotation`). Bez ostrej tarczy słońca — odblask
     * słońca daje światło kierunkowe; wąski składnik łuny (cos³²) to tylko jaśniejszy pas w odbiciach metalu
     * (linia odblasku na rurze także w cieniu rzuconym). Wołać RAZ, po `renderer.init()`, przed kompilacją.
     */
    zbudujOtoczenie(renderer) {
      if (stan.otoczenie) return true;
      const niebo = new THREE.Scene();
      const geo = new THREE.SphereGeometry(100, 48, 24);
      const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide });
      const e0 = N.elOtoczenia * DEG;
      const doSlonca = vec3(Math.cos(e0), 0, Math.sin(e0));
      mat.colorNode = Fn(() => {
        const d = normalize(positionLocal).toVar();
        const gora = d.z.mul(0.5).add(0.5).toVar();                                  // 0 spód … 1 zenit
        const baza = mix(vec3(...N.nieboSpod), vec3(...N.nieboZenit), smoothstep(N.nieboHoryzont[0], N.nieboHoryzont[1], gora));
        const sd = max(dot(d, doSlonca), 0.0).toVar();
        const sd2 = sd.mul(sd).toVar();
        const sd8 = sd2.mul(sd2).mul(sd2).mul(sd2).toVar();
        const sd32 = sd8.mul(sd8).mul(sd8).mul(sd8);
        // szeroka ciepła łuna + ciaśniejszy pas + wąski odblask wokół kierunku słońca. Łuna to dla światła
        // rozproszonego drugie słońce BEZ cienia (gasi ją tylko AO) — trzymana słabo: ma dawać odbicia na metalu,
        // nie rozjaśniać cienie rzucane.
        const lun = vec3(...N.lunaBarwa).mul(sd2.mul(N.luna[0]).add(sd8.mul(N.luna[1])).add(sd32.mul(N.luna[2])));
        // słaby, prawie neutralny odblask „planety” od spodu po stronie przeciwnej do słońca (spody i nawisy)
        const spod = vec3(0.016, 0.016, 0.017).mul(smoothstep(0.1, 0.9, gora.oneMinus())).mul(max(dot(d, vec3(-0.6, 0.0, -0.8)), 0.0));
        return vec4(baza.add(lun).add(spod), 1.0);
      })();
      niebo.add(new THREE.Mesh(geo, mat));
      try {
        const pm = new THREE.PMREMGenerator(renderer);
        stan.otoczenie = pm.fromScene(niebo, 0.02, 0.1, 1000);
        scena.environment = stan.otoczenie.texture;
        scena.environmentIntensity = N.otoczenieMoc;
        pm.dispose();
        return true;
      } catch (e) {
        stan.uwagi.push(`PMREM niedostępny: ${e?.message || e}`);
        scena.environment = null;
        return false;
      } finally {
        geo.dispose();
        mat.dispose();
      }
    },

    zwolnij() {
      stan.otoczenie?.dispose();
      stan.otoczenie = null;
      slonce.shadow.dispose?.();
    }
  };

  api.dopasujCien(0, 500);
  api.ustawSlonce(Number.isFinite(o.az) ? o.az : N.az, Number.isFinite(o.el) ? o.el : N.el);
  return api;
}
