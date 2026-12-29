// DOMY CITY BUILDERA Z PULI GRUP: łącznik między partiami `budynki3D.js` i wspólnym rysowaniem `src/3d/odsiew/grupy.js`. Partie dalej mówią, gdzie co stoi i które
// źródło (`lod1`, `lod0`, „tuż przy”) ma budynek; ściany w obrazie i w mapie cienia rysuje pula, a dawne siatki czekają na warstwie, na którą nikt nie patrzy.
// Szyby z wnętrzem i para mają osobne przezroczyste materiały i rysują się jak dotąd.
import * as THREE from 'three/webgpu';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { abs, bitcast, cos, float, max, sin, uint, varying, vec2, vec3, vec4 } from 'three/tsl';
import { MAX_TROJKATOW, utworzGrupy } from '../../src/3d/odsiew/grupy.js';
import { LICZB_GRUPY, czytajGrupy, odciskModelu } from '../../src/3d/odsiew/plikGrup.js';
import { zbierzZakres } from '../../src/3d/zakresyWysylki.js';
import { niezmiennaPozycja } from '../../src/3d/okretySzkielet/glebiaKadluba.js';
import { wygnijKarta } from '../budynki-miasta/giecieKarty.js';
import { KATALOG_TN2 } from './budowleTn.js';
import { materialTn } from './materialTn.js';

/** Warstwa cienia z puli: widzi ją tylko kamera Słońca. */
export const WARSTWA_CIENIA = 9;
/** Tu czekają dawne siatki, gdy rysuje pula: żadna kamera nie patrzy na tę warstwę. */
const WARSTWA_PUSTA = 10;
const WEKTORY = 4, REKORD = 12;

/** Geometria partii (`zlozGeometrie` w `budowleTn.js`) → 16 słów na wierzchołek: położenie i rola, normalna i numer lokalu, uv, uv1, barwa, par. Bez straty. */
export function slowaTn(geo) {
  const P = geo.getAttribute('position').array, N = geo.getAttribute('normal').array, F = geo.getAttribute('uv').data.array, K = geo.getAttribute('color').array, U1 = geo.getAttribute('uv1').array, n = P.length / 3;
  return (cel, od) => {
    const f = new Float32Array(cel.buffer);
    for (let i = 0, o = od; i < n; i++, o += 16) {
      f[o] = P[3 * i]; f[o + 1] = P[3 * i + 1]; f[o + 2] = P[3 * i + 2]; f[o + 3] = F[7 * i + 2]; f[o + 4] = N[3 * i]; f[o + 5] = N[3 * i + 1]; f[o + 6] = N[3 * i + 2]; f[o + 7] = F[7 * i + 3]; f[o + 8] = F[7 * i]; f[o + 9] = F[7 * i + 1];
      cel[o + 10] = U1[2 * i] | U1[2 * i + 1] << 16; cel[o + 11] = K[4 * i] | K[4 * i + 1] << 8 | K[4 * i + 2] << 16 | K[4 * i + 3] << 24; f[o + 12] = F[7 * i + 4]; f[o + 13] = F[7 * i + 5]; f[o + 14] = F[7 * i + 6];
    }
  };
}

/** Szyba z wnętrzem w dzień z daleka: odbite niebo i jasny pokój, więc jest jaśniejsza niż ściana. Dobrane do dziennej panoramy białych biurowców (dawne 175, 176, 162). */
const SZYBA_Z_WNETRZEM = [0.88, 0.96, 1.0];
/**
 * Wierzchołki bryły dalekiej: rola ściany, `par` = (−1 − udział okien, wysokość piętra, dół rzędu okien), uv w metrach wzdłuż ściany, w dwóch połówkach uv1 barwa tafli po bajcie na kanał.
 * Numer lokalu niesie trzy liczby naraz: ułamek — wysokość okna w piętrze, reszta z 16 — jaka część okien to biura i witryny (świeci w nich prawie całe piętro) × 15, dalej udział reklam × 30.
 * Szyby z wnętrzem (biurowce, rezydencje) liczą się do okien: ich osobną siatkę uproszczona ściana i tak zasłania, a bez nich nocą gasły.
 */
export function slowaDalekiej({ ile, pol, nor, sr, srednich, opis }) {
  const b8 = (x) => Math.max(0, Math.min(255, Math.round(x * 255))), { pietro, z0, okno, szyba, biuro = 0 } = opis;
  return (cel, od) => {
    const f = new Float32Array(cel.buffer);
    for (let i = 0, o = od; i < ile; i++, o += 16) {
      const x = pol[3 * i], y = pol[3 * i + 1], z = pol[3 * i + 2], nx = nor[3 * i], ny = nor[3 * i + 1], nz = nor[3 * i + 2], s = i * srednich, plaski = Math.abs(nz) > 0.7;
      const okien = sr[s + 4], w = 1 / Math.max(1 - okien, 0.05), osobnych = srednich > 5 ? sr[s + srednich - 1] : 0, razem = osobnych + okien * (1 - osobnych), reklam = srednich > 6 ? sr[s + 5] * (1 - osobnych) : 0;
      const zW = razem > 0 ? osobnych / razem : 0, t = szyba.map((c, k) => b8(c + (SZYBA_Z_WNETRZEM[k] - c) * zW));
      f[o] = x; f[o + 1] = y; f[o + 2] = z; f[o + 3] = 0; f[o + 4] = nx; f[o + 5] = ny; f[o + 6] = nz; f[o + 7] = okno + Math.round(15 * biuro) + 16 * (plaski ? 0 : Math.min(15, Math.round(30 * reklam))); f[o + 8] = plaski ? x : x * -ny + y * nx; f[o + 9] = plaski ? y : z;
      cel[o + 10] = t[0] << 8 | t[1] | t[2] << 24; cel[o + 11] = b8(sr[s] * w / 2) | b8(sr[s + 1] * w / 2) << 8 | b8(sr[s + 2] * w / 2) << 16 | b8(sr[s + 3]) << 24; f[o + 12] = -1 - (plaski ? 0 : razem); f[o + 13] = pietro; f[o + 14] = z0;
    }
  };
}

let nrPuli = 0;
/** Atrybuty `materialTn` z puli. `piksel` to to samo przez zmienną między etapami, jak robi three z atrybutem. */
export function zrodloTn({ wierzcholek: w, jaki }) {
  const f = (x, t) => bitcast(x, t), bajty = (x) => vec4(x.bitAnd(uint(255)), x.shiftRight(uint(8)).bitAnd(uint(255)), x.shiftRight(uint(16)).bitAnd(uint(255)), x.shiftRight(uint(24))).div(255);
  const A = {
    position: () => f(w.slowo(0).xyz, 'vec3'), normal: () => f(w.slowo(1).xyz, 'vec3'), _rola: () => vec2(f(w.slowo(0).w, 'float'), f(w.slowo(1).w, 'float')), uv: () => f(w.slowo(2).xy, 'vec2'), _par: () => f(w.slowo(3).xyz, 'vec3'),
    uv1: () => { const x = w.slowo(2).z; return vec2(x.bitAnd(uint(65535)), w.slowo(2).z.shiftRight(uint(16))).div(65535); }, color: () => bajty(w.slowo(2).w), iBmA: () => w.miejsce(0), iBmB: () => w.miejsce(1), iBmC: () => w.miejsce(2)
  };
  // AGENT: `materialTn` pamięta materiały po nazwie, a ten jest związany z buforami SWOJEJ puli. Bez numeru druga pula rysowała się ze starych buforów i ginęła większość domów.
  return { nazwa: `grupy-${jaki}-${++nrPuli}`, wierzcholek: (n) => A[n](), piksel: (n) => varying(A[n](), `vGr_${n}`) };
}

/** Kula i oś grupy po tym samym gięciu i obrocie co wierzchołek (`materialTn: pozycja`). */
export const BRYLA_TN = {
  kula([a, b, c], s, r) {
    const { bx, by } = wygnijKarta(s.x, s.y, c.x, c.y), rozciagniecie = float(1).add(abs(c.x).mul(abs(s.y.sub(c.y)).add(r))), ruina = b.y.greaterThan(1.5).select(max(s.z, 0), float(0));
    return { p: vec3(bx.mul(a.z).sub(by.mul(a.w)).add(a.x), bx.mul(a.w).add(by.mul(a.z)).add(a.y), s.z.add(b.w)).toVar(), r: r.mul(rozciagniecie).add(ruina).add(0.05).toVar() };
  },
  os([a, , c], n, s) { const k = c.x.mul(s.x).toVar(), sa = sin(k).toVar(), ca = cos(k).toVar(), x = n.x.mul(ca).sub(n.y.mul(sa)).toVar(), y = n.x.mul(sa).add(n.y.mul(ca)).toVar(); return vec3(x.mul(a.z).sub(y.mul(a.w)), x.mul(a.w).add(y.mul(a.z)), n.z); },
  /** Zgniecione i mocno wygięte: normalne nie mieszczą się już w stożku. */
  bezStozka([, b, c], r) { return b.y.greaterThan(1.5).or(abs(c.x).mul(r).greaterThan(0.015)); }
};

/** Od jakiego błędu [m] ten model rysuje się bryłą daleką (jej wierzchołki leżą za wierzchołkami modelu). */
function poczatekDalekiej(z) { let m = Infinity; if (z.dodatki) for (let o = 0; o < z.grupy.length; o += LICZB_GRUPY) if (z.indeks[3 * z.grupy[o + 10]] >= z.wierzcholki) m = Math.min(m, z.grupy[o + 8]); return m; }

/**
 * `budynki` — wynik `utworzBudynki`, `U` — uniformy materiału, `slonce` — światło z mapą cienia. Pula bierze modele, które teraz stoją i mają plik `.grp`; reszta rysuje się po staremu.
 * → { wlacz(tak), klatka(renderer, kamera, wierszy), stan, … }
 */
export async function utworzGrupyTn({ budynki, U, slonce, prog = 0.5, uwaga = () => {} }) {
  await MeshoptDecoder.ready; const zrodla = [], partie = [], brak = [];
  await Promise.all([...budynki.partie.values()].filter((P) => P.lista.size && P.material?.name?.startsWith('budowle tn-1')).map(async (P) => {
    const o = await fetch(`${KATALOG_TN2}/grupy/${P.nazwa}.grp`).catch(() => null), b = o?.ok ? await o.arrayBuffer() : null; let G; try { G = b && new Map(czytajGrupy(b, MeshoptDecoder).map((z) => [z.nazwa, z])); } catch (e) { G = null; uwaga(`grupy ${P.nazwa}: ${e?.message || e}`); }
    if (!G) { brak.push(P.nazwa); return; }
    for (const [nazwa, daj, geo] of [['lod1', () => P.pa, P.geo], ['lod0', () => P.bliska?.pa, P.bliska?.geo], ['tuz', () => P.tuz?.pa, P.tuz?.geo]]) {
      const z = G.get(nazwa); if (!z || !geo || !daj()) continue;
      const pol = geo.getAttribute('position'); if (z.wierzcholki !== pol.count || z.odcisk !== odciskModelu(pol.array)) { uwaga(`grupy ${P.nazwa}/${nazwa}: plik do innej wersji modelu`); continue; }
      const klucz = `${P.nazwa}|${nazwa}`; const w = slowaTn(geo), dal = z.dodatki && slowaDalekiej(z.dodatki), n = z.wierzcholki; zrodla.push({ klucz, ...z, slowa: (cel, od) => { w(cel, od); dal?.(cel, od + 16 * n); } }); partie.push({ klucz, daj, P, baza: 0, miejsc: 0, wersja: -1, n: 0, daleka: poczatekDalekiej(z) });
    }
  }));
  // Za duża pula: modele ponad limit rysują się po staremu, całe.
  let suma = 0; const zaDuzo = new Set(); for (const [i, z] of zrodla.entries()) { suma += z.indeks.length / 3; if (suma > MAX_TROJKATOW) { suma -= z.indeks.length / 3; zaDuzo.add(partie[i].P); } }
  if (zaDuzo.size) { for (let i = partie.length - 1; i >= 0; i--) if (zaDuzo.has(partie[i].P)) { partie.splice(i, 1); zrodla.splice(i, 1); } for (const P of zaDuzo) brak.push(P.nazwa); uwaga(`grupy: pula pełna, ${zaDuzo.size} modeli po staremu`); }
  let miejsc = 0; for (const q of partie) { q.baza = miejsc; q.miejsc = Math.max(8, Math.ceil(q.P.lista.size * 1.25)); miejsc += q.miejsc; }
  const g = utworzGrupy({ nazwa: 'domy', zrodla, bryla: BRYLA_TN, wektory: WEKTORY, rekord: REKORD / 4, maxMiejsc: miejsc, prog }), oko = g.widok('oko'), cien = g.widok('cień', { tylne: true }), material = materialTn(U, { giecie: true, zrodlo: zrodloTn(oko) });
  cien.prog = 2 * prog;      // cały piksel mapy cienia: jej pikseli nikt nie ogląda wprost, a przy połowie lista grup rosła w panoramie do 200 tys.
  const mesh = new THREE.Mesh(oko.geometria, material); mesh.name = 'budowa: domy z puli grup'; mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true; mesh.visible = false; budynki.grupa.add(mesh);
  // SAMA GŁĘBIA najpierw: ściany leżą na liście w dowolnej kolejności, a cieniowanie domu jest drogie. Wierzchołków po odsiewie jest mało, więc drugi raz kosztują mniej, niż
  // oszczędza cieniowanie tylko tego, co widać. Ta sama lista, ta sama pozycja co do bitu (`niezmiennaPozycja`).
  niezmiennaPozycja(material); const mG = niezmiennaPozycja(new THREE.MeshBasicNodeMaterial()); mG.name = 'budowle tn-1: sama głębia'; mG.colorWrite = false; mG.side = material.side; mG.positionNode = material.positionNode;
  const glebia = new THREE.Mesh(oko.geometria, mG); glebia.name = 'budowa: domy z puli grup, głębia'; glebia.frustumCulled = false; glebia.castShadow = false; glebia.receiveShadow = false; glebia.renderOrder = -1000; glebia.visible = false; budynki.grupa.add(glebia);
  // Do mapy cienia ta sama pula oczami Słońca. Siatka stoi na warstwie, której kamera obrazu nie widzi.
  const mCien = new THREE.Mesh(cien.geometria, materialTn(U, { giecie: true, zrodlo: zrodloTn(cien) })); mCien.name = 'budowa: cień domów z puli grup'; mCien.frustumCulled = false; mCien.castShadow = true; mCien.receiveShadow = false; mCien.visible = false; mCien.layers.set(WARSTWA_CIENIA); budynki.grupa.add(mCien);
  slonce.shadow.camera.layers.enable(0); slonce.shadow.camera.layers.enable(WARSTWA_CIENIA); const osobno = slonce.parent !== budynki.grupa.parent;      // na planecie miasto stoi w grupie, a Słońce i kamera w scenie lądowania
  const wszystko = [...oko.kernele, ...cien.kernele];
  let wlaczone = false, bezGlebi = false; const stan = { partii: partie.length, brak, zapisyMs: 0 };

  /** Rekordy zmienionych partii i lista „co stoi”. Partia w druku ma własny materiał, więc na ten czas wraca do dawnego rysunku. */
  function zbierz(metrPiksela = 0) {
    let zmiana = false; const R = g.rekordy.array;
    for (const q of partie) {
      const pa = q.daj(), nasza = !!pa && pa.mesh.material.name === 'budowle tn-1 (wspólny materiał, partia gięta)' && pa.n <= q.miejsc, w = nasza ? pa.wersja ?? 0 : -2;
      if (pa) {
        pa.mesh.layers.set(wlaczone && nasza ? WARSTWA_PUSTA : 0);
        // Pusta siatka też kosztuje: three przelicza ją co klatkę (ok. 20 µs), a szyb i par jest razem kilkaset.
        for (const x of [pa.szyby, pa.para]) if (x) x.mesh.layers.set(wlaczone && !x.ig.instanceCount ? WARSTWA_PUSTA : 0);
      }
      // Szyby z wnętrzem tylko do odległości, w której dom przechodzi w bryłę daleką: dalej kładłyby się drugi raz na okna w ścianie i niebieściły białe biurowce.
      if (pa?.szyby) pa.szyby.mesh.userData.szybyDo = wlaczone && nasza && metrPiksela > 0 && q.daleka < Infinity ? q.daleka / metrPiksela + g.opis.get(q.klucz).kula[3] : 1e9;
      if (w === q.wersja && q.pa === pa) continue;
      q.wersja = w; q.pa = pa; q.n = nasza ? pa.n : 0; zmiana = true;
      if (q.n) { R.set(pa.dane.subarray(0, q.n * REKORD), q.baza * REKORD); zbierzZakres(g.rekordy, q.baza * REKORD, q.n * REKORD); }
    }
    if (!zmiana) return;
    const S = g.stoi.array; let n = 0; for (const q of partie) { const nr = g.opis.get(q.klucz).nr; for (let i = 0; i < q.n; i++) { S[2 * n] = q.baza + i; S[2 * n + 1] = nr; n++; } }
    if (n) zbierzZakres(g.stoi, 0, 2 * n); g.ustawIle(n);
  }
  return {
    g, oko, cien, mesh, mCien, glebia, material, stan,
    /** Tylko pomiar: przebieg samej głębi. */
    zGlebia(tak) { bezGlebi = !tak; glebia.visible = wlaczone && !bezGlebi; },
    wlacz(tak) { wlaczone = !!tak; mesh.visible = mCien.visible = wlaczone; glebia.visible = wlaczone && !bezGlebi; for (const q of partie) q.wersja = -1; zbierz(); },
    wlaczone: () => wlaczone,
    /** Przed rysunkiem klatki, po ustawieniu kamery. `zCieniem` — w tej klatce odświeża się mapa cienia. */
    klatka(renderer, kam, wierszy, zCieniem = true) {
      if (!wlaczone) return; const t0 = performance.now(); zbierz(kam.isPerspectiveCamera ? oko.prog * 2 / (kam.projectionMatrix.elements[5] * wierszy) : 0); kam.updateMatrixWorld(); const miejsce = osobno ? budynki.grupa.matrixWorld : null; if (miejsce) budynki.grupa.updateWorldMatrix(true, false); oko.kamera(kam, wierszy, miejsce);
      const K = zCieniem ? slonce.shadow.camera : null; if (K) { slonce.updateMatrixWorld(); slonce.target.updateMatrixWorld(); slonce.shadow.updateMatrices(slonce); cien.kamera(K, slonce.shadow.mapSize.height, miejsce); }
      stan.zapisyMs = performance.now() - t0; renderer.compute(K ? wszystko : oko.kernele); g.oddajKopie(renderer);
    }
  };
}
