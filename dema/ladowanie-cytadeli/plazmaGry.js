// PLAZMA Z GRY NA IGLICY: ten sam gaz, iskry i żar, które mają okręty (`src/3d/okretySzkielet/ogienWejscia/`), policzone z bryły
// cytadeli. Stąd nic nie świeci samo: moc, jonizacja i kierunek prądu idą z toru (`lot.js`), jak w dawnym opływie (`oplyw.js`).
// Dawny opływ dalej rysuje parę i wiry za klapami.
//
// Moduły gry znają okręt lecący dziobem +X, z pokładem +Z. Iglica spada podstawą w dół, więc `rama` obraca układ: +X to podstawa,
// a −X korona. Spodu ani pokładu nie ma, płaszcz jest równy dookoła osi (`dookola`, `pokladu: false`).
import { Group, Matrix4, Vector3, Vector4 } from 'three/webgpu';
import { positionLocal, texture3D, uniform, vec3 } from 'three/tsl';
import { cloudNoiseTexture } from '../../src/3d/planetGen/planetGenNoise3D.js';
import { BARWA, ogienOkretu } from '../../src/3d/okretySzkielet/ogienWejscia/ogien.js';
import { WZORZEC } from '../../src/3d/okretySzkielet/ogienWejscia/gazTSL.js';
import { zarPoszycia } from '../../src/3d/okretySzkielet/ogienWejscia/zarPoszycia.js';
import { miejscaIskier } from '../../src/3d/okretySzkielet/ogienWejscia/iskry.js';
import { krokZaru } from '../../src/3d/okretySzkielet/ogienWejscia/stygniecie.js';

const DEG = Math.PI / 180, DALEKO = 4096;
export const NASTAWY = Object.freeze({
  komorek: 128,        // pole odległości: 2,4 m na komórkę, 3 mln komórek (przy 224 było ich 13 mln)
  chowanie: 30,        // zamknięte klapy poza zasięgiem gazu
  dookola: 0.62,       // grubość płaszcza na burtach: między pokładem okrętu (0) a jego spodem (1)
  fala: 2.2,           // podstawa jest tępa: warstwa sprężonego gazu stoi przed nią na ok. 12 m (`odstepFali`)
  zaslona: 2.2,         // gaz oderwany od krawędzi podstawy, biegnący obok węższej wieży
  szyja: 0.45,
  rufa: 300,           // przekrój śladu brany sprzed dysz [m wzorca]: ich cienkie ściany dawały w ogonie kratkę
  cien: 22,            // cień szerokiej podstawy wycinał gaz tuż za koroną i ogon miał przewężenie
  ogon: 1.6,           // przy słabej plazmie krótki ogon szerokiej bryły rozchodził się jak wachlarz
  wielkoscIskier: 3,   // bryła jest pięć razy krótsza od wzorca, a iskra cieńsza niż piksel ginęła w gazie
  jony: 0.55           // pion wchodzi wolniej niż okręt i prawie nie jonizuje, a wybrany wygląd ma różowy ogon, nie pomarańczowy
});
// układ modelu (Z w górę) → układ ognia: podstawa na +X, lewa burta bez zmian
const doOgnia = p => [-p[2], p[1], p[0]];

/** Trójkąty kadłuba w pozie lotu i pudło, w układzie ognia. Poziom LOD1 wystarcza: komórka pola ma ponad 2 m. */
export function brylaIglicy(model) {
  const zrodlo = model.grupa.getObjectByName('cytadela LOD1') ?? model.grupa, m = new Matrix4(), v = new Vector3(), siatki = [];
  model.grupa.updateWorldMatrix(true, true);
  const odw = model.grupa.matrixWorld.clone().invert();
  let punktow = 0, rogow = 0;
  zrodlo.traverse(o => { if (o.isMesh) { siatki.push(o); const g = o.geometry; punktow += g.attributes.position.count; rogow += g.index?.count ?? g.attributes.position.count; } });
  const pos = new Float32Array(punktow * 3), tri = new Uint32Array(rogow), obrys = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity, z0: Infinity, z1: -Infinity };
  let p = 0, r = 0;
  for (const o of siatki) {
    const a = o.geometry.attributes.position, I = o.geometry.index, od = p;
    m.multiplyMatrices(odw, o.matrixWorld);
    for (let i = 0; i < a.count; i++, p++) {
      v.fromBufferAttribute(a, i).applyMatrix4(m);
      const x = -v.z, y = v.y, z = v.x;
      pos[3 * p] = x; pos[3 * p + 1] = y; pos[3 * p + 2] = z;
      obrys.x0 = Math.min(obrys.x0, x); obrys.x1 = Math.max(obrys.x1, x); obrys.y0 = Math.min(obrys.y0, y);
      obrys.y1 = Math.max(obrys.y1, y); obrys.z0 = Math.min(obrys.z0, z); obrys.z1 = Math.max(obrys.z1, z);
    }
    for (let i = 0; i < (I?.count ?? a.count); i++) tri[r++] = od + (I ? I.getX(i) : i);
  }
  return { obrys, glb: { trafienia: { pos, tri, triStart: new Uint32Array([0, rogow]) } } };
}

/** Miejsca startu iskier: brzegi klap jak na okręcie i krawędź podstawy. Podstawa stoi prosto pod prąd, więc iskry z jej środka leciałyby w głąb bryły. */
export function iskryIglicy(bryla, klapy, los, ile = 900) {
  const P = bryla.glb.trafienia.pos, q = [], pr = (a, b, c) => (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
  for (let i = 0; i < P.length; i += 3) q.push([P[i], P[i + 1], P[i + 2]]);
  q.sort((a, b) => a[1] - b[1] || a[2] - b[2]);
  const pol = l => { const o = []; for (const p of l) { while (o.length > 1 && pr(o[o.length - 2], o[o.length - 1], p) <= 0) o.pop(); o.push(p); } o.pop(); return o; };
  const K = [...pol(q), ...pol(q.reverse())], dl = K.map((a, i) => { const b = K[(i + 1) % K.length]; return Math.hypot(b[1] - a[1], b[2] - a[2]); });
  const obwod = dl.reduce((a, b) => a + b, 0), { punkty, osie } = miejscaIskier(bryla, klapy, los);
  const zKlap = osie.findIndex((v, i) => i % 4 === 3 && v === 0) - 3;
  punkty.length = osie.length = zKlap;
  for (let n = 0; n < ile; n++) {
    let x = los() * obwod, i = 0;
    while (i < K.length - 1 && x > dl[i]) x -= dl[i++];
    const a = K[i], b = K[(i + 1) % K.length], t = Math.min(1, x / (dl[i] || 1)), ny = (b[2] - a[2]) / (dl[i] || 1), nz = -(b[1] - a[1]) / (dl[i] || 1);
    punkty.push(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, los());
    osie.push(0.6, ny * 0.8, nz * 0.8, 0);                                   // na zewnątrz i trochę pod prąd
  }
  return { punkty, osie };
}

/** Klapy w postaci klap hamulcowych gry: płat leży wzdłuż wieży, pochylony do niej, i odchyla się na zewnątrz. Wymiary z siatki. */
export function klapyIglicy(model) {
  const konce = new Map(model.koncowkiKlap().map(k => [k.wezel.name, k.koniec]));
  return (model.M.klapy ?? []).map(k => {
    const h = k.zawias, l = Math.hypot(h[0], h[1]) || 1, e = konce.get(k.nazwa) ?? new Vector3(k.szerokosc_plata / 2, 0, k.dlugosc_plata);
    return { nazwa: k.nazwa, h: doOgnia(h), os: doOgnia(k.os), m: [1, 0, 0], n: doOgnia([h[0] / l, h[1] / l, 0]), spod: false,
      dl: Math.hypot(e.y, e.z), wzdluz: e.z, szer: 2 * Math.abs(e.x), kat: k.kat_max * DEG - Math.atan2(e.y, e.z) };
  });
}

/**
 * `core` — { addFxStep, warmup } strony. Woła się przed `scalKadlub`, w pozie lotu, i przed budową materiału kadłuba.
 * Zwraca { rama (do `model.grupa`), ustaw(stan, czas, slonce), wlacz(b), rozgrzewka(), poszycie }.
 */
export function utworzPlazmeGry(core, model) {
  const d = brylaIglicy(model), klapy = klapyIglicy(model), rama = new Group();
  rama.name = 'Iglica — plazma z gry';
  rama.matrixAutoUpdate = false;
  rama.matrix.set(0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1);
  const ogien = ogienOkretu(core, rama, d, { ...NASTAWY, klapy, iskry: iskryIglicy, pokladu: false, para: false });
  ogien.plazma.siatka.renderOrder = 20;
  ogien.iskry.siatka.renderOrder = 21;
  model.grupa.add(rama);

  const w = new Vector3(0, 0, 1), u = ogien.gaz.u, f = (d.obrys.x1 - d.obrys.x0) / WZORZEC, lot = { naGruncie: false, rozbity: false, nosna: 0, alfa: 0, zapas: 1e6 };
  let wlaczona = true, temp = 0, moc = 0, puls = 1, otwarcie = 0, t = NaN;
  // Żar poszycia: ten sam człon co na płytach okrętów. Każdy węzeł modelu ma własny układ, więc kierunek prądu, miejsce na osi
  // i wymiary klapy idą na obiekt. Krawędzie zna tylko klapa: jej wolne brzegi grzeją się najmocniej.
  const obrot = new Matrix4(), wLok = new Vector3(), sr = new Vector3(), nazwy = new Map(klapy.map(k => [k.nazwa, k]));
  const wObiekcie = (o, cel) => {
    obrot.copy(model.grupa.matrixWorld).invert().multiply(o.matrixWorld);
    sr.setFromMatrixPosition(obrot);
    obrot.extractRotation(obrot).transpose();
    return cel.copy(w).applyMatrix4(obrot);
  };
  const uZar = uniform(new Vector4(0, 0, 0, 0)).onObjectUpdate(({ object }, wezel) => {
    if (temp < 0.002 && moc < 0.002) return wezel.value.set(0, 0, 0, 0);
    wObiekcie(object, wLok);
    return wezel.value.set(wLok.x, wLok.y, wLok.z, temp);
  });
  const uOgien = uniform(new Vector4(0, 0, 1, 1)).onObjectUpdate(({ object }, wezel) => {
    if (temp < 0.002 && moc < 0.002) return wezel.value.set(0, 0, f, 1);
    wObiekcie(object, wLok);
    // pierwszy punkt bryły na osi prądu, względem początku układu obiektu
    return wezel.value.set(moc, -sr.dot(w) + czolo(), f, puls);
  });
  const uKlapa = uniform(new Vector4(0, DALEKO, DALEKO, 0)).onObjectUpdate(({ object }, wezel) => {
    const k = nazwy.get(object.parent?.name) ?? nazwy.get(object.name);
    return k ? wezel.value.set(otwarcie, k.szer / 2, k.wzdluz, 0) : wezel.value.set(0, DALEKO, DALEKO, 0);
  });
  // najniższy punkt pudła wzdłuż prądu (układ modelu)
  const o = d.obrys, czolo = () => Math.min(w.x * o.z0, w.x * o.z1) + Math.min(w.y * o.y0, w.y * o.y1) + Math.min(w.z * -o.x0, w.z * -o.x1);
  // płat zwęża się ku końcowi o ok. 6% długości z każdej strony
  const brzegi = vec3(uKlapa.y.sub(positionLocal.x.abs()).sub(positionLocal.z.max(0).mul(0.06)), uKlapa.z.sub(positionLocal.z), DALEKO);
  const mat = model.material, farba = mat.colorNode;
  const poszycie = zarPoszycia({ zar: uZar, ogien: uOgien, swiatlo: uniform(BARWA.plazma), osmalenie: uniform(0), spocz: positionLocal,
    krawedz: brzegi, klapa: uKlapa.x, szum: texture3D(cloudNoiseTexture(), positionLocal.div(48)).level(0).a.mul(2).sub(1), farba });
  mat.colorNode = farba.mul(poszycie.farba);
  mat.emissiveNode = mat.emissiveNode.add(poszycie.emisja);

  /** `s` — stan toru, `czas` [s pokazu], `slonce` — sinus wysokości Słońca. */
  function ustaw(s, czas, slonce) {
    const skok = !(czas >= t && czas - t < 0.25), cel = s.q > 0 ? s.plazma : 0;
    // Po przewinięciu poszycie ma temperaturę z tej chwili toru, a nie z poprzedniego kadru.
    temp = skok ? cel : krokZaru(temp, cel, czas - t);
    t = czas;
    const sin = Math.sin(s.pochylenie), cos = Math.cos(s.pochylenie), wx = -(s.vd * cos + s.vh * sin), wz = s.vd * sin - s.vh * cos, l = Math.sqrt(wx * wx + wz * wz);
    if (l > 1) w.set(wx / l, 0, wz / l);
    lot.predkosc = s.v; lot.q = s.q; lot.mach = s.mach; lot.rho = s.rho; lot.elektrony = s.elektrony; lot.klapy = otwarcie = s.klapy;
    // `ogienZLotu` w grze gasi ogień w prawie pustym powietrzu; bilans ciepła Iglicy ma to już w sobie.
    lot.zar = cel / Math.min(1, Math.max(0.02, s.q / 600));
    lot.przeplywX = -w.z; lot.przeplywY = w.y; lot.przeplywZ = w.x;
    ogien(wlaczona && cel > 0 ? lot : null, czas, slonce, null);
    moc = wlaczona ? cel : 0;
    if (!wlaczona) temp = 0;
    puls = 0.88 + 0.12 * Math.sin(czas * 9.1) * Math.sin(czas * 5.3 + 1);
  }
  function rozgrzewka() {
    const lista = [ogien.plazma.siatka, ogien.iskry.siatka], bylo = lista.map(q => q.visible);
    for (const q of lista) q.visible = true;
    return () => lista.forEach((q, i) => { q.visible = bylo[i]; });
  }
  return { rama, ustaw, rozgrzewka, ogien, uniformy: u, bryla: d, klapy, poszycie: { uZar, uOgien, uKlapa },
    wlacz(b) { if (b && !wlaczona) t = NaN; wlaczona = !!b; if (!wlaczona) ogien.zgas(); }, stan: () => ({ ...ogien.stan(), temp, moc, wlaczona }) };
}
