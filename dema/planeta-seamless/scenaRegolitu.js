// Scena ciała bez cieczy: ta sama siatka, kamera i osie co `scenaPlanety`, ale w niej jest tylko grunt, kamienie i głazy.
// Wody, roślin i ich wypieków nie ma, a gwiazdy, Słońce i planety na niebie rysuje gra. Ciało z polem `profil.oslona`
// (Wenus) ma też powietrze i zwartą pokrywę chmur (`oslonaTSL.js`), a jego grunt świeci światłem rozproszonym.
import * as THREE from 'three/webgpu';
import { dot, float, length, normalize, smoothstep, uniform, varyingProperty, vec3, vec4 } from 'three/tsl';
import { daneKarty } from './daneKarty.js';
import { N, SKALE, zasieg } from './pole.js';
import { jedenMinus, kolorSceny, szumChmur, ustawPolozenie, wektor, wysokoscWPunkcie } from './planeta.js';
import { ostance } from './ostance.js';
import { gruntRegolitu, krajobrazRegolitu, mapaStokow } from './regolitTSL.js';
import { cienPokrycia, rumosz, skalaRumoszu, zasiegRumoszu, zegarSiania } from './roslinnosc.js';
import { mapaRzezby } from './rzezbaTSL.js';
import { kandydaciKraterow } from './krateryTSL.js';
import { krajobrazPodOslona } from './suchyGruntTSL.js';
import { mglaOslony, niebaNaGruncie, okretWOslonie, pokrywaOslony, uniformyOslony, ustawBlyski, ustawOslone } from './oslonaTSL.js';
import { loadImageBitmap } from '../../src/3d/canvas2d.js';
import { wycinkiLotu } from './wycinek.js';

const NADIR = 0.001;

// Mapa gruntu ciała, którego glob pokazuje chmury. Obraz wchodzi z danymi planety, a `zwolnij` oddaje pamięć.
function pustaMapa(nazwa) {
  const t = new THREE.Texture();
  t.name = nazwa;
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 16;
  return t;
}

/** `p` z `poleRegolitu`, `globus` z `globusLadowania`: mapa dnia i nocy oraz wysokości przejścia w model orbitalny. `zestaw` — reguły zamiast map (`src/3d/regolitLot/`): grunt czyta te same kafle co kula. */
export function scenaRegolitu(p, kamera, ladowisko, globus, { wspolne = null, mapyGruntu = null, poziom = 0, zestaw = null } = {}) {
  const szum = new THREE.Data3DTexture(p.noise, N, N, N);
  szum.format = THREE.RGBAFormat;
  szum.needsUpdate = true;
  // Z reguł pełny pomiar jest jeden dla kuli i terenu.
  const pasma = zestaw ? zestaw.pelna : mapaRzezby(p.rzezba, p.stoki ? daneKarty(p).pasma : null), stoki = mapaStokow(p);
  pasma.anisotropy = 16;
  const wlasne = !zestaw && mapyGruntu && { dzien: pustaMapa('Grunt — dzień'), noc: pustaMapa('Grunt — światła') };
  const tex = { zestaw, pasma, stoki, szum, plamy: szumChmur(), globus: wlasne ? { ...globus, ...wlasne } : globus };
  if (zestaw && p.profil.oslona) {
    const { kratery, lawa } = p.profil.regolit;
    let prog = 0;
    for (const [, a, b] of [...kratery, ...lawa.kopuly]) prog = Math.max(prog, a, b);
    const t = new THREE.Data3DTexture(kandydaciKraterow(p.noise, prog), N, N, N);
    t.format = THREE.RedFormat; t.needsUpdate = true;
    tex.kandydaci = t;
  }
  function wczytaj(d = daneKarty(p)) {
    [[pasma, d.pasma], [stoki, p.stoki]].forEach(([t, dane]) => { t.image.data = dane; t.needsUpdate = true; });
  }
  if (zestaw && p.stoki) wczytaj();
  function zwolnij() {
    for (const t of [pasma, stoki]) { t.dispose(); t.image.data = null; }
    if (wlasne) for (const t of Object.values(wlasne)) { t.dispose(); t.image?.close?.(); t.image = null; }
    oslona?.pokrywa.zwolnijEkran();
    if (oslona) oslona.o.aktywna.value = 0;
  }
  /** Mapy gruntu z plików (Promise). Bez `mapyGruntu` nic do zrobienia. */
  async function wczytajMapy() {
    if (!wlasne) return;
    await Promise.all(Object.keys(wlasne).map(async n => { wlasne[n].image = await loadImageBitmap(mapyGruntu[n]); wlasne[n].needsUpdate = true; }));
  }
  const u = { ladowisko, profil: p.profil, Z: wektor(), E: wektor(), N: wektor(), sun: wektor(), doSlonca: uniform(1), cell: wektor(),
    faza: SKALE.map(wektor), wezel: SKALE.map(wektor), oczko: uniform(new THREE.Vector4(0, 0, 0, 0)), wys: uniform(1), baza: uniform(0),
    start: uniform(1), log: uniform(1), widokLokalny: uniform(kamera.matrixWorld), miaraPiksela: uniform(1), sianie: zegarSiania(), wycinki: wycinkiLotu(p.R, p.szczyt) };
  const v = { pos: varyingProperty('vec3', 'vLok'), delta: varyingProperty('vec3', 'vDelta'), warunki: varyingProperty('vec4', 'vWarunki') };
  // Kamienie z Planety 21 pytają o cień chmur, mgłę i koronę drzew nad sobą.
  let proznia = { cien: () => float(1), get walka() { return u.walka; }, widok: (gdzie, barwa, walka = null) => kolorSceny(u, walka ? barwa.add(walka) : barwa) }, oslona = null;
  if (p.profil.oslona) {
    const o = wspolne ? wspolne.wez('osłona', uniformyOslony) : uniformyOslony();
    u.oslona = o;
    const chmury = globus.cialo?.cloudUniforms.cloudTexture.value ?? globus.dzien;
    const pokrywa = pokrywaOslony({ p, o, szum: tex.plamy, mapa: chmury, noc: tex.globus.noc, luna: zestaw?.kafle.luna, kamera, globus, u });
    oslona = { o, pokrywa, widok: (...a) => okretWOslonie(o, ...a) };
    // Kamienie: światło całego nieba zamiast tarczy Słońca i ta sama mgła co na gruncie.
    proznia = { cien: () => float(0), get walka() { return u.walka; }, widok(gdzie, barwa, walka = null) {
      const droga = gdzie.sub(vec3(0, 0, u.wys)).toVar(), z = gdzie.z.add(u.baza).sub(poziom).mul(0.001).toVar();
      const mu = dot(normalize(vec3(gdzie.xy.div(p.R), 1)), u.sun).toVar();
      const m = mglaOslony(o, o.oko, z, length(droga).mul(0.001), mu);
      const oswietlona = barwa.mul(niebaNaGruncie(o, z, mu, p.profil.oslona.niebo));
      return kolorSceny(u, (walka ? oswietlona.add(walka) : oswietlona).mul(m.przez).add(m.blask));
    } };
  }
  const podstawa = cienPokrycia(u, zasiegRumoszu(p), skalaRumoszu(p));
  const odlamy = rumosz(p, u, proznia, podstawa, { probkuj: () => float(0) }), glazy = ostance(p, u, proznia);

  const mat = new THREE.MeshBasicNodeMaterial({ toneMapped: false });
  mat.name = 'Regolit';
  mat.positionNode = gruntRegolitu(p, tex, u, v);
  mat.colorNode = (oslona ? krajobrazPodOslona : krajobrazRegolitu)(p, tex, u, v, podstawa, glazy, poziom);
  // Po modelu orbitalnym, jak w `scenaPlanety`. Głębia gruntu zasłania okręty za górą.
  mat.transparent = true;
  mat.opacityNode = jedenMinus(smoothstep(globus.poczatek, globus.koniec, u.wys.add(u.baza)));
  const kula = new THREE.Mesh(u.wycinki.geo, mat);
  kula.name = 'Regolit';
  kula.frustumCulled = false;
  kula.renderOrder = 5;
  const scena = new THREE.Scene(), okna = [odlamy, glazy];
  scena.add(kula, odlamy.mesh, ...glazy.obiekty);
  if (oslona) scena.add(oslona.pokrywa.siatka);

  function ustaw(lon, lat, wys, s, sun, czas = 0, chmury = 1) {
    ustawPolozenie(p, u, lon, lat, s, sun);
    u.doSlonca.value = s.doSlonca;
    u.wys.value = wys;
    u.baza.value = s.baza;
    u.start.value = wys * 0.12;
    u.log.value = Math.log1p(zasieg(p.R, wys) / u.start.value);
    kula.visible = wys + s.baza < globus.koniec;
    if (oslona) {
      const { o, pokrywa } = oslona, h = wys + s.baza;
      o.oko.value = (h - poziom) * NADIR;
      o.slonce.value.copy(u.sun.value);
      o.widok.value.copy(kamera.matrixWorld);
      ustawBlyski(o, p.profil.oslona, czas);
      pokrywa.ustaw(s, h, czas, chmury);
      // Zwarta pokrywa zasłania grunt na długo przed jej wierzchem.
      if (!p.profil.oslona.luki && chmury && o.oko.value > p.profil.oslona.gora - 3) kula.visible = false;
    }
    if (kula.visible) u.wycinki.ustaw(kamera, wys, s.baza);
    u.sianie.nowaKlatka();
    s.roslinnoscGotowa = true;
    for (const okno of okna) if (!okno.ustaw(lon, lat, wys, s)) s.roslinnoscGotowa = false;
    u.sianie.koniecKlatki();
    podstawa.aktywne.value = odlamy.mesh.visible ? 1 : 0;
  }
  if (oslona) ustawOslone(oslona.o, p.profil.oslona, p.R * NADIR + poziom * NADIR);
  const wysokosc = xy => wysokoscWPunkcie(u, xy, u2 => gruntRegolitu(p, tex, u2, { pos: vec3(0).toVar(), delta: vec3(0).toVar(), warunki: vec4(0).toVar() }));
  return { scena, ustaw, wysokosc, wczytaj, wczytajMapy, zwolnij, tekstury: [pasma, stoki, ...(wlasne ? Object.values(wlasne) : [])], uniformy: u, oslona };
}
