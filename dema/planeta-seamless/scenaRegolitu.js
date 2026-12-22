// Scena ciała bez powietrza i cieczy: ta sama siatka, kamera i osie co `scenaPlanety`, ale w niej jest tylko grunt,
// kamienie i głazy. Nieba, chmur, wody, roślin i ich wypieków nie ma, a gwiazdy, Słońce i planety na niebie rysuje gra.
import * as THREE from 'three/webgpu';
import { float, smoothstep, uniform, varyingProperty } from 'three/tsl';
import { daneKarty } from './daneKarty.js';
import { N, SKALE, zasieg } from './pole.js';
import { jedenMinus, kolorSceny, szumChmur, ustawPolozenie, wektor } from './planeta.js';
import { ostance } from './ostance.js';
import { gruntRegolitu, krajobrazRegolitu, mapaStokow } from './regolitTSL.js';
import { cienPokrycia, rumosz, skalaRumoszu, zasiegRumoszu, zegarSiania } from './roslinnosc.js';
import { mapaRzezby } from './rzezbaTSL.js';
import { wycinkiLotu } from './wycinek.js';

/** `p` z `poleRegolitu`, `globus` z `globusLadowania`: mapa dnia i nocy oraz wysokości przejścia w model orbitalny. */
export function scenaRegolitu(p, kamera, ladowisko, globus) {
  const szum = new THREE.Data3DTexture(p.noise, N, N, N);
  szum.format = THREE.RGBAFormat;
  szum.needsUpdate = true;
  const pasma = mapaRzezby(p.rzezba, p.stoki ? daneKarty(p).pasma : null), stoki = mapaStokow(p);
  pasma.anisotropy = 16;
  const tex = { pasma, stoki, szum, plamy: szumChmur(), globus };
  function wczytaj(d = daneKarty(p)) {
    [[pasma, d.pasma], [stoki, p.stoki]].forEach(([t, dane]) => { t.image.data = dane; t.needsUpdate = true; });
  }
  function zwolnij() { for (const t of [pasma, stoki]) { t.dispose(); t.image.data = null; } }
  const u = { ladowisko, profil: p.profil, Z: wektor(), E: wektor(), N: wektor(), sun: wektor(), doSlonca: uniform(1), cell: wektor(),
    faza: SKALE.map(wektor), wezel: SKALE.map(wektor), oczko: uniform(new THREE.Vector4(0, 0, 0, 0)), wys: uniform(1), baza: uniform(0),
    start: uniform(1), log: uniform(1), widokLokalny: uniform(kamera.matrixWorld), miaraPiksela: uniform(1), sianie: zegarSiania(), wycinki: wycinkiLotu(p.R, p.szczyt) };
  const v = { pos: varyingProperty('vec3', 'vLok'), delta: varyingProperty('vec3', 'vDelta'), warunki: varyingProperty('vec4', 'vWarunki') };
  // Kamienie z Planety 21 pytają o cień chmur, mgłę i koronę drzew nad sobą.
  const proznia = { cien: () => float(1), widok: (gdzie, barwa) => kolorSceny(u, barwa) };
  const podstawa = cienPokrycia(u, zasiegRumoszu(p), skalaRumoszu(p));
  const odlamy = rumosz(p, u, proznia, podstawa, { probkuj: () => float(0) }), glazy = ostance(p, u, proznia);

  const mat = new THREE.MeshBasicNodeMaterial({ toneMapped: false });
  mat.name = 'Regolit';
  mat.positionNode = gruntRegolitu(p, tex, u, v);
  mat.colorNode = krajobrazRegolitu(p, tex, u, v, podstawa, glazy);
  // Po modelu orbitalnym, jak w `scenaPlanety`. Głębia gruntu zasłania okręty za górą.
  mat.transparent = true;
  mat.opacityNode = jedenMinus(smoothstep(globus.poczatek, globus.koniec, u.wys.add(u.baza)));
  const kula = new THREE.Mesh(u.wycinki.geo, mat);
  kula.name = 'Regolit';
  kula.frustumCulled = false;
  kula.renderOrder = 5;
  const scena = new THREE.Scene(), okna = [odlamy, glazy];
  scena.add(kula, odlamy.mesh, ...glazy.obiekty);

  function ustaw(lon, lat, wys, s, sun) {
    ustawPolozenie(p, u, lon, lat, s, sun);
    u.doSlonca.value = s.doSlonca;
    u.wys.value = wys;
    u.baza.value = s.baza;
    u.start.value = wys * 0.12;
    u.log.value = Math.log1p(zasieg(p.R, wys) / u.start.value);
    kula.visible = wys + s.baza < globus.koniec;
    if (kula.visible) u.wycinki.ustaw(kamera, wys, s.baza);
    u.sianie.nowaKlatka();
    s.roslinnoscGotowa = true;
    for (const okno of okna) if (!okno.ustaw(lon, lat, wys, s)) s.roslinnoscGotowa = false;
    u.sianie.koniecKlatki();
    podstawa.aktywne.value = odlamy.mesh.visible ? 1 : 0;
  }
  return { scena, ustaw, wczytaj, zwolnij, tekstury: [pasma, stoki], uniformy: u };
}
