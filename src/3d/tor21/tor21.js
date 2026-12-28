// OBRAZ TORU SZYBKIEGO RUCHU na ringu Terra Novy. Umowa: docs/nowa-gra/KONTRAKT-tor-w-grze.md, reguła `tor-ringu`.
//
//   const tor = await wczytajTor21({ trasa, uklad, slonce });    // `uklad` — układ stoczni (środek ringu, początek grupy), `slonce` — węzeł vec3
//   grupa.add(...tor.siatki)                                     // do grupy `RingStocznia`, rozgrzewka z `WARIANT_INSTANCJI`
//   tor.gracz(s, uchwyt, rama, jedzie); tor.pojazdy(czas); tor.pozycja(oko, czas, gotowe, cam); tor.bryly(R);
//
// KOLEJ W MIEŚCIE A (`trasa` z `utworzTraseSieci21`): stacje na lewym pokładzie, zjazdy, komory, tor główny pod kanałem, rampa portu i drugi most. Dochodzi `lewa` — obraz lewej strony ringu
// (`src/3d/lewa21/lewaStrona.js`), z którego szyny biorą cień Słońca, a on od toru wiadomość, że szyny leżą. Co klatkę: `tor.winda(kolejka.winda)`, `tor.iglicaZejscia(a)`, `tor.iglicaPortu(a)`, `tor.klapaKolejki(a)`.
// Rozstawienie: `miejscaSieci21`, klatka: `siecToru21`.
//
// Moduły: `zestaw21` (pliki), `geometria21` (pule, wstęga, mapa cienia, linie tunelu), `rozklad21` (co, gdzie i w jakiej postaci),
// `materialToru` (bryły), `swiatloToru` (fala, pole, para), `szkloToru` (szyby). Rysunki: pełne modele po jednym na część,
// średnie, dalekie i wstęga z pul narożników, każda jednym rysunkiem niezależnie od liczby części.
import * as THREE from 'three/webgpu';
import { renderGroup, storage, uniform, uniformArray } from 'three/tsl';
import { przesuniecieSwiatla } from '../../data/kierunekSwiatlaSlonca.js';
import { oddajDanePoWyslaniu, oddajKopieCpu, stanKopiiCpu, zwolnijAtrybut, zwolnijCzesc } from '../tsl/kopiaCpu.js';
import { zbierzCaly, zbierzZakres } from '../zakresyWysylki.js';
import { blachaTN } from '../ringStocznia/mapyStoczni.js';
import { mapaBiurTN } from '../ringStocznia/biuraTN.js';
import { wczytajZestaw21 } from './zestaw21.js';
import { CIEN, LINIE_TUNELU, WARSTW, indeksLustra, linieTunelu, linieWnetrza, mapaCienia, mapyCzola, rytmPrzeswitu, siatkaNaWysokosci, wstega, zbudujPule, znakujPalce } from './geometria21.js';
import { POLA, PROGI_TORU, PRZESLO_BRAMY, Z_TORU, kluczPrzesla, utworzRozklad, wygaszenie } from './rozklad21.js';
import { materialToru } from './materialToru.js';
import { materialSwiatla } from './swiatloToru.js';
import { materialSzybToru } from './szkloToru.js';
import { materialDrzew, wczytajDrzewa21 } from './drzewaToru.js';
import { ZASIEG_PEDU } from './falaToru.js';
import { utworzSwiatlaRuchu } from './swiatlaRuchu.js';
import { miejsceNaLuku } from './luk21.js';
import { IGLICA_ZEJSCIA } from '../../game/tor21/miejscaSieci21.js';
import { OTWOROW, STREFA } from './siecToru21.js';

const CIENI_NAJWIECEJ = 6, SZYNA_ZEJSCIA = 'szyny-zejscie', OTWARCIE = .52, NAZWA = 'RingStocznia:tor:';
const u1 = (v, n) => uniform(v).setName(n).setGroup(renderGroup);

/** Atrybuty egzemplarza: jeden bufor z przeplotem, cztery wektory (`POLA` liczb). */
function egzemplarze(g, l) {
  const b = new THREE.InstancedInterleavedBuffer(l.d, POLA, 1);
  for (let k = 0; k < 4; k++) g.setAttribute('tor' + k, new THREE.InterleavedBufferAttribute(b, 4, k * 4));
  g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7); return b;
}

const wektor = (v) => new THREE.Vector3(...v).normalize();
/** Przerwa na klatkę kurtyny między porcjami budowy (razem ok. 1,5 s procesora). */
const oddech = () => new Promise((ok) => setTimeout(ok));

/** Części przęsła `n` jako siatki poziomu `poziom` na swoich miejscach: domy zejścia na tarasach, a jego szyna główna wygięta. */
const naMiejscach = (Z, trasa, n, poziom, szyny = true) => Z.opis.przesla[n].filter((id) => szyny ? !(Z.opis.siec && id === SZYNA_ZEJSCIA && +n >= IGLICA_ZEJSCIA.od) : Z.czesci.get(id).rodzaj !== 'szyny').map((id) => {      // iglica zejścia bywa opuszczona, więc nie zostawia cienia na stałe
  const g = Z.czesci.get(id).poziomy[poziom], dz = Z.opis.wysokosci?.[n]?.[id] ?? 0; if (id === SZYNA_ZEJSCIA) { const s = (+n + .5) * trasa.o.krok, w = {}; return siatkaNaWysokosci(g, (x) => trasa.os(s + x, w).z - Z_TORU); }
  return dz ? siatkaNaWysokosci(g, () => dz) : g;
});

async function mapyCieni(Z, trasa, warstwy, slonce, tarcza, U, czola) {
  const klucze = Object.keys(warstwy), { nx, ny } = CIEN, dane = new Uint16Array(nx * ny * (klucze.length + 2 * czola.length)), pole = new Float32Array(nx * ny), { o } = trasa;
  // Kierunek ku Słońcu w osiach toru zmienia się wzdłuż przerwy o kilkanaście stopni: każde otoczenie ma rzut ze środka swojego odcinka.
  const miejsca = new Map(); for (const [n, ids] of Object.entries(Z.opis.przesla)) { const k = kluczPrzesla(ids); if (k in warstwy) { const m = miejsca.get(k) ?? [0, 0]; m[0] += +n + .5; m[1]++; miejsca.set(k, m); } }
  const kuSloncu = (a) => (tarcza ? wektor(przesuniecieSwiatla(tarcza.x - o.r * Math.cos(a), tarcza.y - o.r * Math.sin(a))) : slonce), przyklad = {}; for (const [n, ids] of Object.entries(Z.opis.przesla)) przyklad[kluczPrzesla(ids)] ??= n;
  for (const k of klucze) {
    const [suma, ile] = miejsca.get(k), a = o.kat - suma / ile * o.krok / o.r, L = kuSloncu(a), lz = Math.max(.12, L.z), sx = (L.x * Math.sin(a) - L.y * Math.cos(a)) / lz, sy = (L.x * Math.cos(a) + L.y * Math.sin(a)) / lz, w = warstwy[k];
    mapaCienia(naMiejscach(Z, trasa, przyklad[k], 1), sx, sy, pole);
    U.rzuty.array[w].set(sx, sy, 0, 0); for (let i = 0, d = w * nx * ny; i < pole.length; i++) dane[d + i] = THREE.DataUtils.toHalfFloat(pole[i]);
    await oddech();
  }
  for (const [i, f] of czola.entries()) {
    const a = o.kat - f.przeslo * o.krok / o.r, L = kuSloncu(a), Lt = [L.x * Math.sin(a) - L.y * Math.cos(a), L.x * Math.cos(a) + L.y * Math.sin(a), L.z];
    mapyCzola(f.czesci.map((id) => Z.czesci.get(id).poziomy[1]), Lt, THREE.DataUtils.toHalfFloat).forEach((q, j) => { dane.set(q.dane, (klucze.length + 2 * i + j) * nx * ny); U.czola.array[5 * i + 2 * j].set(...q.u); U.czola.array[5 * i + 2 * j + 1].set(...q.v); });
    U.czola.array[5 * i + 4].set(...Lt, 0); await oddech();
  }
  if (czola.length) U.warstwaCzol.value = klucze.length;
  const t = new THREE.DataArrayTexture(dane, nx, ny, klucze.length + 2 * czola.length); Object.assign(t, { name: 'Tor TN • cień Słońca', format: THREE.RedFormat, type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, needsUpdate: true });
  return oddajDanePoWyslaniu(t);
}
/** Części miasta A, które układ stawia też w lustrze: pełny model rysuje się wtedy z odwróconą kolejnością narożników. */
const W_LUSTRZE = /^(rura-(?!kolejki)|komora-(niska|wysoka)-)/;
/** Ściany tunelu i komór mają te same tafle ekranów, więc każdy wzór rysuje się raz dla wszystkich odmian. */
const TE_SAME_EKRANY = [[/^tunel-tn-(rozdzielnia|serwis|peron|klapa)$/, 'tunel-tn-serwis'], [/^komora-niska-[ab]$/, 'komora-niska-a'], [/^komora-wysoka-[ab]$/, 'komora-wysoka-a'], [/^tunel-tn-(nawa|przy-rampie)$/, 'tunel-tn-nawa'], [/^portal-(stromy|dlugi)$/, 'portal-stromy']], wzorEkranow = (id) => TE_SAME_EKRANY.find(([w]) => w.test(id))?.[1];
/** Części miasta A, których stoi w kadrze najwyżej kilka: jeden rysunek na pełny model, od razu z progiem poziomu. */
const POJEDYNCZE = /^(komora|podpora|wrota|winda|klapa|portal|wykop|szyb|iglica|tunel-tn-(zamkniecie|klapa))/;
/** Wnętrza kolei w mieście A z własnym zestawem linii: część, z której się liczy, i szyna, która w niej leży. */
const WNETRZA = [['tunel-tn-serwis', 'szyny-tunel-tn'], ['komora-niska-a', null], ['komora-wysoka-a', null], ['rura-b', null], ['rura-kolejki', null]], JAK_W_B = { 'tunel-tn-nawa': 'tunel-akwedukt-nawa', 'tunel-tn-przy-rampie': 'tunel-akwedukt-przy-rampie', 'tunel-tn-boczne': 'tunel-akwedukt-boczne' };
/** Prostokąt 2 × 2 do cieni na pokładzie; leży w puli warstw świetlnych. */
const PROSTOKAT = { pos: Float32Array.of(-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0), nor: Int16Array.of(0, 0, 32767, 0, 0, 0, 32767, 0, 0, 0, 32767, 0, 0, 0, 32767, 0), kol: new Uint16Array(16), idx: Uint16Array.of(0, 1, 2, 0, 2, 3), n: 4, trojkaty: 2 };

/**
 * `slonce` — węzeł vec3 z kierunkiem ku Słońcu (ten sam co przęsła ringu). `tarcza` { x, y } — miejsce Słońca w scenie: z nim każdy odcinek
 * dostaje cień z własnego kierunku, bez niego wszystkie z kierunku w chwili wczytania (różnica do kilku stopni).
 * `zestaw` — gotowy wynik `wczytajZestaw21` (testy i narzędzia); bez niego pliki idą z `assets/terra-nova/tor21/`.
 * `platforma` — płaszczka pod okrętem gracza { id, pudlo, statek, polowa, pod } (`wybierzPlatforme`), bez niej duża. `lewa` — obraz lewej strony ringu, `alfa` — promień kątowy Słońca [rad].
 */
export async function wczytajTor21({ trasa, uklad, slonce, tarcza = null, zestaw = null, platforma = null, lewa = null, alfa = uklad.alfaSlonca ?? .06 }) {
  const Z = zestaw ?? await wczytajZestaw21({ obwod: !!trasa.obwod, siec: !!trasa.siec, platforma: platforma?.id }), { opis, czesci } = Z, { o } = trasa, F = opis.fala, drzewa = await wczytajDrzewa21(opis).catch((e) => { console.warn('tor21: ' + e.message); return null; });
  const kierunek = (slonce.value ?? slonce).clone().normalize(), srodek = uklad.srodekRingu, poczatek = uklad.poczatek ?? { x: 0, y: 0 };

  const PG = platforma ?? { id: 'platforma-atlas', pudlo: opis.czesci['platforma-atlas'].poziomy[0].prostokat, statek: opis.statki.atlas, polowa: czesci.get('platforma-atlas').polowa, pod: 0 };

  // Część z rozkładu, której nie ma w plikach (zestaw w połowie eksportu), wypada: lepiej przęsło bez otoczenia niż tor bez obrazu.
  const braki = new Set(); for (const [n, ids] of Object.entries(opis.przesla)) { const q = ids.filter((id) => czesci.has(id) || (braki.add(id), false)); if (q.length < ids.length) opis.przesla[n] = q; }
  if (braki.size) console.warn('tor21: w zestawie brakuje części: ' + [...braki].join(', '));
  // Pasy od planety i obwód stoją tylko na trasie z rozjazdami: bez nich tor jest dokładnie taki jak przed ich dołożeniem.
  const zObwodu = (id) => opis.czesci[id]?.obwod; if (!trasa.obwod) { for (const n in opis.przesla) opis.przesla[n] = opis.przesla[n].filter((id) => !zObwodu(id)); for (const id of [...czesci.keys()]) if (zObwodu(id)) czesci.delete(id); }

  const czola = Object.entries(opis.czola ?? {}).map(([nazwa, q]) => ({ nazwa, przeslo: q.przeslo, czesci: q.czesci.filter((id) => czesci.has(id)) })).filter((q) => q.czesci.length).slice(0, 2);
  // lekkie otoczenie (Struna) zostaje pełne aż do wstęgi: odchudzanie zysku nie daje, a gubi mosiężne krawędzie
  for (const c of czesci.values()) if (c.rodzaj !== 'szyny' && c.poziomy[0].trojkaty < 11500 && /^o_/.test(c.modul ?? '')) c.poziomy = [c.poziomy[0], c.poziomy[0], c.poziomy[2]];

  // ── Otoczenia przęseł, warstwy cienia i zestawy świateł tunelu ──
  const klucze = new Map(), warstwy = {}, swiatla = {}, zestawy = []; let nW = 0;
  for (const [n, ids] of Object.entries(opis.przesla)) if ((+n + .5) * o.krok < trasa.sB && +n >= PRZESLO_BRAMY) { const k = kluczPrzesla(ids); klucze.set(k, ids); warstwy[k] ??= nW++; }
  if (trasa.siec && !opis.siec) throw new Error('tor21: trasa ma kolej w mieście A, a zestaw jej nie ma (`zSiecia21`)');
  const tunele = [...czesci.values()].filter((c) => /^t_/.test(c.modul ?? '') && c.lampy.length && !JAK_W_B[c.id]);
  for (const c of tunele) { const sz = czesci.get(/rampie|boczne/.test(c.id) ? 'szyny-boczne' : 'szyny-tunel'); zestawy.push(linieTunelu([c.poziomy[0], sz.poziomy[0]], c.lampy)); swiatla[c.id] = zestawy.length; }
  if (opis.siec) {
    for (const [id, wzor] of Object.entries(JAK_W_B)) if (swiatla[wzor]) swiatla[id] = swiatla[wzor];
    for (const [id, szyny] of WNETRZA) if (czesci.has(id)) { zestawy.push(linieWnetrza([czesci.get(id), czesci.get(szyny)].filter(Boolean).map((c) => c.poziomy[0]), undefined, undefined, /^komora/.test(id) ? -Z_TORU : 0)); swiatla[id] = zestawy.length; }
    if (zestawy.length > 15) throw new Error(`tor21: ${zestawy.length} zestawów świateł nie mieści się w czterech bitach`);
  }

  const wektory = (n) => Array.from({ length: Math.max(1, n) }, () => new THREE.Vector4());
  const tab = (n, nazwa) => uniformArray(wektory(n)).setName(nazwa);
  if (nW > WARSTW - 5) throw new Error(`tor21: ${nW} otoczeń nie mieści się w mapie cienia`);
  const U = { rampa: u1(new THREE.Vector4(0, 1, 0, 1), 'torRampa'), czola: tab(10, 'torCzola'), warstwaCzol: u1(-1, 'torWarstwaCzol'), krzywizna: u1(.5 / o.r, 'torKrzywizna'), krok: u1(o.krok, 'torKrok'), rytm: u1(new THREE.Vector4(), 'torRytm'), gracz: u1(new THREE.Vector4(), 'torGracz'), czas: u1(0, 'torCzas'), ped: u1(new THREE.Vector4(0, 0, 0, 0), 'torPed'), zaplon: u1(1, 'torZaplon'), uchwyt: u1(new THREE.Vector2(), 'torUchwyt'), zwrot: u1(1, 'torZwrot'), otwarcie: u1(0, 'torOtwarcie'), pas: PROGI_TORU.pas,
    otwory: { a: tab(OTWOROW, 'torOtwory'), ile: null }, doPokladu: u1(1e7, 'torDoPokladu'),
    oko: u1(new THREE.Vector3(), 'torOko'), rzuty: tab(nW, 'torRzuty'), cienie: { a: tab(CIENI_NAJWIECEJ, 'torCienieA'), b: tab(CIENI_NAJWIECEJ, 'torCienieB'), ile: null },
    linie: { a: tab(LINIE_TUNELU * zestawy.length, 'torLinieA'), b: tab(LINIE_TUNELU * zestawy.length, 'torLinieB'), c: tab(LINIE_TUNELU * zestawy.length, 'torLinieC'), tlo: tab(zestawy.length, 'torTlo'), ile: null } };
  const palce = znakujPalce(czesci.get(PG.id).poziomy[0]); if (palce) U.uchwyt.value.set(palce.kosmos, palce.planeta);
  U.linie.ile = uniform(LINIE_TUNELU, 'int').setName('torLinieIle').setGroup(renderGroup);
  U.cienie.ile = uniform(0, 'int').setName('torCienieIle').setGroup(renderGroup); U.otwory.ile = uniform(0, 'int').setName('torOtworyIle').setGroup(renderGroup);
  zestawy.forEach((q, i) => {
    U.linie.tlo.array[i].set(...q.tlo, 0);
    q.linie.forEach((l, j) => { const k = i * LINIE_TUNELU + j; U.linie.a.array[k].set(l.y, l.z, l.ny, l.nz); U.linie.b.array[k].set(...l.rgb, l.szer); U.linie.c.array[k].set(l.x, l.pol, l.odbicie, l.gasnie); });
  });
  const mapy = { blacha: blachaTN(), biura: mapaBiurTN(), cienie: await mapyCieni(Z, trasa, warstwy, kierunek, tarcza && { x: tarcza.x - srodek.x, y: tarcza.y - srodek.y }, U, czola) };

  // ── Pule narożników: poziomy 1 i 2 wszystkich części, wstęgi, światła ──
  const S1 = [], S2 = [], SW = [], opisy = new Map();
  for (const c of czesci.values()) { if (!c.czolo) { const luna = !!opis.czesci[c.id]?.luna; S1.push({ klucz: c.id, g: c.poziomy[1], luna }); S2.push({ klucz: c.id, g: c.poziomy[2], luna }); } for (const k of ['fala', 'para']) if (c[k]) SW.push({ klucz: c.id + ':' + k, g: c[k] }); }
  for (const [k, ids] of klucze) { const n = Object.keys(opis.przesla).find((q) => kluczPrzesla(opis.przesla[q]) === k); S2.push({ klucz: 'wstega:' + k, g: wstega(naMiejscach(Z, trasa, n, 1, false), 200, 60, opis.wysokosci?.[n] ? 3900 : 2100, trasa.obwod && ids.some(zObwodu) ? -5600 : -3000) }); await oddech(); }
  if (opis.siec) SW.push({ klucz: 'cien', g: PROSTOKAT });
  const pula = (lista, nazwa) => { const p = zbudujPule(lista); return { nazwa, a: new THREE.StorageBufferAttribute(p.a, 4), b: new THREE.StorageBufferAttribute(p.b, 2), zakres: p.zakres, max: p.max }; };
  const drzewaCzesci = (id) => { const d = opis.czesci[id]?.drzewa; return d && opis.siec?.wlasneDrzewa.includes(id) ? [d[0] + drzewa.wlasnychOd, d[1]] : d; };
  const p1 = pula(S1, '1'), p2 = pula(S2, '2'), pS = pula(SW, 'S'), ILE0 = { [SZYNA_ZEJSCIA]: 36, 'szyny-zejscie-boczne': 36, 'platforma-atlas': 1, 'szyny-rampa': 82, 'rampa-obudowa': opis.siec ? 130 : 82, 'rampa-podpora': 24, 'szyny-rampa-gieta': 220, 'szyna-kolejki': 130, 'szyny-poklad': 60, 'szyna-kolejki-calosc': 90, 'rura-a': 60, 'rura-b': 60, 'szyny-tunel-tn': 60, 'iglica-ramie': 48, 'winda-gracza-klapa': 40, 'winda-statkow-klapa': 40 };
  for (const c of czesci.values()) opisy.set(c.id, { id: c.id, rodzaj: c.rodzaj, modul: c.modul, polowa: c.polowa, pudlo: c.poziomy[0].pudlo, trojkaty: c.poziomy.map((g) => g.trojkaty), szklo: c.szklo?.trojkaty ?? 0, drzewa: drzewa && drzewaCzesci(c.id), ekrany: c.ekrany.length, rytm: /^o_/.test(c.modul ?? '') ? rytmPrzeswitu(c.poziomy[1]) : null, zasieg: (c.modul === 'zejscie' ? 1 : Math.min(2.3, Math.sqrt(46000 / c.poziomy[0].trojkaty))) * (/jarzmo/.test(c.id) ? 1.35 : 1), ile0: ILE0[c.id] ?? (c.rodzaj === 'szyny' ? 44 : 30),
    luna: !!opis.czesci[c.id]?.luna && !c.czolo, dlugosc: c.dlugosc, podzialka: c.podzialka ?? 0, odbicie: !!opis.siec && W_LUSTRZE.test(c.id), jeden: !!opis.siec && (/^rampa-/.test(c.id) || opis.siec.pod.has(c.id) && POJEDYNCZE.test(c.id)), wzorEkranow: opis.siec ? wzorEkranow(c.id) : undefined, naOsi: c.id === SZYNA_ZEJSCIA, bloki: c.bloki, pula: [null, p1.zakres[c.id], p2.zakres[c.id]], dodatki: c.fala || c.para ? { fala: pS.zakres[c.id + ':fala'], para: pS.zakres[c.id + ':para'] } : null });
  for (const k of klucze.keys()) { const z = p2.zakres['wstega:' + k]; opisy.set('wstega:' + k, { rodzaj: 'wstega', modul: '', pudlo: [-946, trasa.obwod ? -5600 : -3000, -2400, 946, 3000, 2100], trojkaty: [0, 0, z[1] / 3], zasieg: 1, szklo: 0, ekrany: 0, ile0: 1, pula: [null, null, z], dodatki: null }); }
  if (opis.siec) opisy.set('cien', { id: 'cien', rodzaj: 'cien', modul: '', pudlo: [-1, -1, 0, 1, 1, 0], trojkaty: [0, 0, 0], zasieg: 1, szklo: 0, ekrany: 0, ile0: 1, pula: [null, null, null], dodatki: { fala: pS.zakres.cien, para: null } });
  const rozklad = utworzRozklad({ trasa, opis, czesci: opisy, swiatla, warstwy, platforma: PG.id }), { L, stan, oko: E, LUK, SIEC } = rozklad;
  // Wygięcie przęseł obwodu: czytają je wszystkie materiały toru przez `ustawienie`.
  const buforLuku = new THREE.StorageBufferAttribute(LUK.bufor, 4); U.wiraz = storage(buforLuku, 'vec4', buforLuku.count).toReadOnly().setName('torWiraz');

  // ── Materiały (graf raz na rodzaj) i siatki ──
  const cienPokladu = opis.siec && lewa?.cien ? lewa.cien.naBryle : null, m = (nazwa, q) => materialToru({ U, slonce, mapy, cienPokladu, nazwa: 'Tor TN / ' + nazwa, ...q });
  const M = { pelny: m('pełne', {}), pelnyP: m('pełne, próg', { maska: true }), sredni: m('średnie', { pula: p1 }), sredniP: m('średnie, próg', { pula: p1, maska: true }), daleki: m('dalekie', { pula: p2, cienWierzcholka: true, maska: true }),
    szyby: materialSzybToru({ U, slonce }), swiatlo: materialSwiatla({ U, F, pula: pS, mapy }) };
  const partie = [], siatki = [];
  function partia(nazwa, geo, mat, l, kolejnosc) {
    const bufor = egzemplarze(geo, l), mesh = new THREE.Mesh(geo, mat); mesh.name = NAZWA + nazwa; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = false; mesh.renderOrder = kolejnosc;
    const p = { mesh, bufor, l }; partie.push(p); siatki.push(mesh); return p;
  }
  const atrybuty = (g) => (g.atrybuty ??= { position: new THREE.BufferAttribute(g.pos, 3), norm4: new THREE.BufferAttribute(g.nor, 4, true), kolor: new THREE.BufferAttribute(g.kol, 4, true), index: new THREE.BufferAttribute(g.idx, 1) });
  const zSiatki = (g) => { const a = atrybuty(g), q = new THREE.InstancedBufferGeometry(); q.setIndex(a.index); for (const k of ['position', 'norm4', 'kolor']) q.setAttribute(k, a[k]); return q; };
  // pula nie ma atrybutu pozycji: narożniki czyta shader, a rysunek zna tylko największą część
  const zPuli = (p) => { const q = new THREE.InstancedBufferGeometry(); q.setDrawRange(0, p.max); return q; };
  const ekrany = [], lustra = [], zLustra = (g) => { const q = zSiatki(g); q.setIndex(g.wLustrze ??= (() => { const a = new THREE.BufferAttribute(indeksLustra(g.idx), 1); lustra.push(a); return a; })()); return q; };
  const przeslaEkranu = (id) => Object.entries(opis.siec?.pod.has(id) ? opis.siec.przesla : opis.przesla).filter(([, ids]) => ids.includes(id)).map(([n]) => Number(n));
  for (const c of czesci.values()) {
    if (L.pelne.has(c.id)) partia(c.id, zSiatki(c.poziomy[0]), M.pelny, L.pelne.get(c.id), 0); partia(c.id + '-P', zSiatki(c.poziomy[0]), M.pelnyP, L.pelneP.get(c.id), .4);
    if (L.lustra.has(c.id)) partia(c.id + '-lustro', zLustra(c.poziomy[0]), M.pelnyP, L.lustra.get(c.id).pelneP, .4);
    if (c.szklo) partia(c.id + '-szyby', zSiatki(c.szklo), M.szyby, L.szklo.get(c.id), 0);
    for (const e of c.ekrany) { const wzor = opis.siec && wzorEkranow(c.id), nazwa = `${wzor || c.id}-ekran${e.nazwa ? ':' + e.nazwa : e.strona > 0 ? '+' : '-'}`, p = wzor && partie.find((q) => q.mesh.name === NAZWA + nazwa) || partia(nazwa, zSiatki(e.siatka), M.pelny, L.ekrany.get(wzor || c.id), .05); ekrany.push({ id: c.id, strona: e.strona, u: e.u, siatka: e.siatka, mesh: p.mesh, przesla: przeslaEkranu(c.id), wMiescieA: !!opis.siec?.pod.has(c.id) && !c.czolo, czolo: c.czolo, nazwa: e.nazwa, przesloCzola: opis.czola?.[c.czolo]?.przeslo }); }
    if (c.czolo) { const l = L.czola.get(c.id); partia(c.id + '-1', zSiatki(c.poziomy[1]), M.pelnyP, l.srednie, .45); partia(c.id + '-2', zSiatki(c.poziomy[2]), M.pelnyP, l.dalekie, .46); }
  }
  partia('średnie', zPuli(p1), M.sredni, L.sredni, .1); partia('średnie-P', zPuli(p1), M.sredniP, L.sredniP, .5);
  partia('dalekie', zPuli(p2), M.daleki, L.daleki, .2); partia('dalekie-P', zPuli(p2), M.daleki, L.dalekiP, .6); partia('wstęga', zPuli(p2), M.daleki, L.wstega, .3);      // dalekie to mało pikseli: jeden materiał z progiem, sekunda kompilacji mniej
  if (drzewa) { M.drzewa = materialDrzew({ U, D: drzewa, slonce, cienie: mapy.cienie }); mapy.drzewaB = drzewa.barwa; mapy.drzewaN = drzewa.ksztalt; partia('drzewa', zPuli({ max: 6 * Math.max(...[...opisy.values()].map((c) => (c.bloki ? Math.max(...c.bloki.map((q) => q[1])) : c.drzewa?.[1] ?? 0))) }), M.drzewa, L.drzewa, .35); }
  partia('światło', zPuli(pS), M.swiatlo, L.swiatlo, 1);

  const lampy = trasa.obwod ? utworzSwiatlaRuchu(rozklad.LAMPY) : null; if (lampy) siatki.push(lampy.siatka);

  // ── Stan klatki ──
  const G = { jest: false, x: 0, y: 0, z: 0, kurs: 0, kat: 0, przechyl: 0, priorytet: true, pusta: false, s: trasa.sStart, sr: trasa.sStart, u: 0, luk: false, lad: false, zwrot: 1, nr: 0, uchwyt: 1, v: 0, jedzie: false, pod: PG.pod, przod: 0, tyl: 0 }, P = { x: 0, y: 0, z: 0, kurs: 0, kat: 0 };
  let czasRuchu = null, sPoprz = NaN, tPoprz = NaN, vOka = 0, vZadana = null, ekranyZgaszone = true, ekranyAZgaszone = true, krokObrazu = 1 / 60;
  Object.assign(stan, { rysunki: 0, instancje: 0, predkosc: 0, widoczny: false, ekrany: ekrany.length, statki: Z.statki !== false, palce: palce?.palce ?? 0, braki: [...braki] });

  /**
   * Platforma gracza. `s` — droga; `uchwyt` 0…1; `rama` — jej poza z ramy okrętu z TEJ klatki { x, y, z, kurs, kat } względem środka ringu (scena),
   * bez niej platforma stoi w punkcie osi; `jedzie` — czy pod okrętem świecą cewki. `gracz(null)` chowa platformę. `v` [m/s] — opcjonalnie, `priorytet` — czy ruch mu ustępuje, `pusta` — bez okrętu.
   */
  function gracz(s, uchwyt = 1, rama = null, jedzie = true, v = null, priorytet = true, pusta = false) {
    G.jest = s !== null && Number.isFinite(s); vZadana = v; if (!G.jest) return;
    const q = rama ?? trasa.poza(s, 0, G.pod, P); G.x = q.x; G.y = q.y; G.z = q.z; G.kurs = q.kurs; G.kat = q.kat; G.przechyl = q.przechyl ?? 0; G.priorytet = priorytet; G.pusta = pusta; G.s = s; miejsceNaLuku(trasa, s, G); G.uchwyt = uchwyt; G.jedzie = jedzie; G.v = v ?? 0;
  }
  /** Efekt pędu (`src/gra/tor/pedToru.js`) z siłą `moc` 0…1: ładowanie cewek, ślad kopa, żar hamulców, mocniejszy zapłon jarzm. */
  function ped(P, moc) {
    U.ped.value.set(P.ladunek * moc, P.faza % 9600, P.hamulec * moc, P.pchniecie * moc); U.zaplon.value = 1 + moc * (.7 * P.ped + .9 * P.pchniecie);
    G.przod = P.ladunek * moc > .004 ? ZASIEG_PEDU.przod : 0; G.tyl = (P.hamulec + P.pchniecie + P.ladunek) * moc > .004 ? ZASIEG_PEDU.tyl : 0;
  }
  /** Iglica zwrotnicy: 1 — szyna obwodu podniesiona, 0 — schowana w szynie głównej (droga prosto do miasta). */
  let iglicaZmieniona = true; function iglica(a) { if (LUK.iglica(a)) iglicaZmieniona = true; }
  /** Iglice mostu powrotu z miasta B: 1 — podniesione na czas powrotu, 0 — schowane w szynach obu pasów. */
  function iglicaMostu(a) { if (LUK.iglicaMostu(a)) iglicaZmieniona = true; }
  /** To samo dla mostu, którym powrót do portu schodzi z pasa powrotnego na tor główny pod miastem A. */
  function iglicaPortu(a) { if (LUK.iglicaMostu(a, 2)) iglicaZmieniona = true; }
  /** Klapa kolejki stacji przy Bramie (przęsło 153): 1 — otwarta, 0 — zamknięta, gdy gracz jedzie torem głównym pod nią. */
  function klapaKolejki(a) { if (SIEC !== null) SIEC.klapa.a = Math.min(1, Math.max(0, a)); }
  /** Zejście spod Bramy na tor główny: 1 — podniesione (rusza stacja przy Bramie), 0 — schowane, droga z tunelu wolna. */
  function iglicaZejscia(a) { SIEC?.iglicaZejscia(Math.min(1, Math.max(0, a))); }
  /** Winda platformy gracza z migawki: [droga stacji, bok, stan 0…1] albo null. */
  function winda(w) { if (SIEC === null) return; SIEC.wGry.s = w ? trasa.sRingu(w[0]) : NaN; SIEC.wGry.w = w ? w[2] : 0; }
  /** Zegar ruchu na pasach bocznych [s]; bez wywołania ruch idzie z czasem klatki. */
  function pojazdy(czas) { czasRuchu = czas; }

  // Cień rzucają dwie bryły: ciało płaszczki bez rozchylonych końców i kadłub zwężony ku burtom. Udziały z wymiarów Atlasa.
  const [bx0, by0, bz0, bx1, by1, bz1] = PG.pudlo, lo = PG.statek.lo, hi = PG.statek.hi, cienie = new Array(CIENI_NAJWIECEJ - 2).fill(null);
  const CG = { x: (bx0 + bx1) / 2, y: (by0 + by1) / 2 - 2 * PG.polowa / 925, dl: (bx1 - bx0) * .4325, szer: (by1 - by0) * .35, dol: bz0 + PG.pod, gora: bz0 + (bz1 - bz0) * .334 + PG.pod, dlO: (hi[0] - lo[0]) * .4653, szerO: (hi[1] - lo[1]) * .3956, dolO: lo[2] + (hi[2] - lo[2]) * .018 + PG.pod, goraO: lo[2] + (hi[2] - lo[2]) * .47 + PG.pod };
  function wpiszCienie() {
    const A = U.cienie.a.array, B = U.cienie.b.array; let n = 0;
    const luk = G.luk, zw = G.zwrot, sG = rozklad.drogaGracza(G.s), yG = G.nr >= 10 && !G.lad ? Math.sqrt(G.x * G.x + G.y * G.y) - o.r : 0, h = luk ? 0 : G.z - G.pod - Z_TORU;      // na zejściu platforma jedzie wyżej niż pasy boczne, a na obwodzie wszystko liczy się w osiach położonego toru
    if (G.jest && (G.sr < trasa.sB || luk || h < 1600)) { A[n].set(sG + zw * CG.x, yG + zw * CG.y, CG.dl, CG.szer); B[n++].set(CG.dol + h, CG.gora + h, 1, 0); if (!G.pusta) { A[n].set(sG, yG, CG.dlO, CG.szerO); B[n++].set(CG.dolO + h, CG.goraO + h, .97, 0); } }
    // najbliższe statki: kilka wystarczy, dalej cień ma mniej niż piksel
    const ile = rozklad.najblizsze(cienie, 14000);
    for (let i = 0; i < ile; i++) { const p = cienie[i], q = opis.statki[p.rodzaj], h = (q.hi[0] - q.lo[0]) / 2, z = p.z - Z_TORU; A[n].set(p.s - E.s0 + p.strefa, p.y, h * 1.05, Math.max(70, (q.hi[1] - q.lo[1]) / 2 + 25)); B[n++].set(z - 246, z + q.hi[2] - 10, 1, 0); }
    U.cienie.ile.value = n;
  }

  /** `oko` — położenie kamery w scenie, `czas` [s], `gotowe` — po rozgrzewce, `cam` — kadr { przod, fov, aspect, wiersze } do odsiewu i progów. */
  function pozycja(oko, czas, gotowe, cam = null) {
    const x = oko.x - srodek.x, y = oko.y - srodek.y, z = oko.z, sektor = E.sektor; rozklad.ustawOko(x, y, z, cam);
    stan.widoczny = gotowe && E.odToru < 3e6;
    if (!stan.widoczny) { for (const p of partie) p.mesh.visible = false; stan.rysunki = 0; return; }
    // prędkość oka wzdłuż toru: od niej zależy, które rytmy już migoczą; skok kamery i pauza nie są prędkością
    const dt = czas - tPoprz; if (dt > 1e-4 && dt < .5) { const v = Math.abs(E.s - sPoprz) / dt; if (v < 200000) vOka += (v - vOka) * Math.min(1, dt * 8); } else if (!(dt >= 0 && dt < .5)) vOka = 0;
    if (dt > 1e-4 && dt < .5) krokObrazu += (Math.min(1 / 30, Math.max(1 / 240, dt)) - krokObrazu) * Math.min(1, dt / 1.5);
    stan.klatka = krokObrazu; sPoprz = E.s; tPoprz = czas; const v = stan.predkosc = vZadana ?? vOka;
    // Rytm miga, gdy KLATKA przejeżdża ponad pół okresu, więc przy 144–240 kl./s okna na rampie i w nawie zostają ostre dłużej niż przy 60.
    const vR = v * krokObrazu * 60; U.rytm.value.set(wygaszenie(vR, 26.3), wygaszenie(vR, 88), wygaszenie(vR, 412), 0); U.czas.value = czas % 3600; U.otwarcie.value = OTWARCIE * (1 - G.uchwyt) * (G.jest ? 1 : 0); U.rampa.value.set(trasa.sRampy - E.s0, trasa.sKorony - trasa.sRampy, trasa.sA - E.s0, trasa.sZejscia - trasa.sA); for (let i = 0; i < czola.length; i++) U.czola.array[5 * i + 4].w = czola[i].przeslo * o.krok - E.s0; U.zwrot.value = G.zwrot; U.gracz.value.set(0, G.jest && G.jedzie && (G.sr < trasa.sB || G.luk || G.z - G.pod < -2000) ? 1 : 0, PG.polowa * 28 / 37, G.pod);
    const wiersze = Math.min(1600, Math.max(900, cam?.wiersze || 1080)); G.swieci = G.jest && G.jedzie; if (SIEC !== null) przedKlatkaSieci(gotowe);
    rozklad.zbuduj(czasRuchu ?? czas, G, wiersze / 1080 * Math.tan(Math.PI * 25 / 180) / Math.tan((cam?.fov || 50) * Math.PI / 360), vR); U.gracz.value.x = rozklad.drogaGracza(G.s); wpiszCienie(); if (SIEC !== null) poKlatceSieci(); else if (G.luk || iglicaZmieniona) { buforLuku.needsUpdate = true; iglicaZmieniona = false; }
    const gx = E.x0 + srodek.x - poczatek.x, gy = E.y0 + srodek.y - poczatek.y; stan.rysunki = stan.instancje = 0; U.oko.value.set(E.x - E.x0, E.y - E.y0, E.z);
    for (let i = 0; i < partie.length; i++) {
      const p = partie[i], n = p.l.ile; p.mesh.visible = n > 0; p.mesh.geometry.instanceCount = n; if (!n) continue;
      if (sektor !== E.sektor || p.sektor !== E.sektor) { p.sektor = E.sektor; p.mesh.position.set(gx, gy, 0); p.mesh.updateMatrix(); if (p.mesh.parent) p.mesh.updateMatrixWorld(); }
      zbierzZakres(p.bufor, 0, n * POLA); stan.rysunki++; stan.instancje += n;
    }
    lampy?.klatka(gx, gy);
    if (ekranyZgaszone === false) for (const e of ekrany) if (!e.wMiescieA) e.mesh.visible = false;
    if (ekranyAZgaszone === false) for (const e of ekrany) if (e.wMiescieA) e.mesh.visible = false;
  }
  /** Kolej w mieście A przed listami: kierunek ku Słońcu, iglica zejścia w ruchu; z pierwszą gotową klatką lewa strona otwiera wykopy i windy. */
  let szynyLeza = false;
  function przedKlatkaSieci(gotowe) {
    const L3 = slonce.value ?? slonce; SIEC.slonce.x = L3.x; SIEC.slonce.y = L3.y; SIEC.slonce.z = L3.z; SIEC.slonce.tg = Math.tan(alfa); if (SIEC.wezZmiane()) { SIEC.gnijIglice(LUK.wpiszMiejsce); iglicaZmieniona = true; }
    if (gotowe && !szynyLeza) { szynyLeza = true; lewa?.kolej?.(true); }
    const sektor = lewa?.stan.sektor; U.doPokladu.value = Number.isFinite(sektor) ? E.s0 - sektor * o.krok : 1e7;      // z daleka mapy cienia pokładu nie ma
  }
  /** Po listach: otwory pokładu przy oku i miejsca rzeczy w ruchu; reszta bufora gięcia zmienia się tylko z iglicami. */
  function poKlatceSieci() {
    const Q = SIEC.OT; for (let i = 0; i < Q.ile; i++) U.otwory.a.array[i].set(Q.d[4 * i], Q.d[4 * i + 1], Q.d[4 * i + 2], Q.d[4 * i + 3]); U.otwory.ile.value = Q.ile;
    if (iglicaZmieniona) { zbierzCaly(buforLuku); iglicaZmieniona = false; } else if (G.luk || G.nr >= 10 || SIEC.NAD.blisko) zbierzZakres(buforLuku, 0, 8 * LUK.stale);
  }

  // ── Rozmycie ruchu: platforma i statki mają własną prędkość ──
  const HG = [(bx1 - bx0) / 2 + 5, Math.max(-by0, by1) + 4, (bz1 - bz0) / 2 + 6], OG = [(bx0 + bx1) / 2, (bz0 + bz1) / 2];      // pudło płaszczki gracza: pół wymiarów i środek (x, z)
  const MB = new Float64Array(9), blisko = new Array(12).fill(null);
  function osie(kurs, kat = 0, roll = 0) {
    const c = Math.cos(kurs), s = Math.sin(kurs), ck = Math.cos(kat), sk = Math.sin(kat), cr = Math.cos(roll), sr = Math.sin(roll), gx = -c * sk, gy = -s * sk;      // kolumny: przód, lewo, góra; przechył kładzie na prawą burtę
    MB[0] = c * ck; MB[1] = -s * cr + gx * sr; MB[2] = gx * cr + s * sr; MB[3] = s * ck; MB[4] = c * cr + gy * sr; MB[5] = gy * cr - c * sr; MB[6] = sk; MB[7] = ck * sr; MB[8] = ck * cr; return MB;
  }
  /** Pudła dla `ctx.rozmycieRuchu.bryly` (scena, metry na sekundę). `v` — prędkość platformy gracza [m/s]. */
  function bryly(R, v = stan.predkosc) {
    if (!stan.widoczny) return;
    if (G.jest) { const M3 = osie(G.kurs, G.kat, G.przechyl); R.bryla(G.x + srodek.x + OG[0] * M3[0] + OG[1] * M3[2], G.y + srodek.y + OG[0] * M3[3] + OG[1] * M3[5], G.z + OG[0] * M3[6] + OG[1] * M3[8], M3, HG[0], HG[1], HG[2], v * M3[0], v * M3[3], v * M3[6], true); }
    const ile = rozklad.najblizsze(blisko, 30000);
    for (let i = 0; i < ile; i++) {
      const p = blisko[i], q = opis.statki[p.rodzaj], a = o.kat - p.s / o.r, M3 = osie(a - Math.PI / 2, p.siec ? p.kat : 0), w = p.zwrot * p.v, h = (q.hi[2] + 252) / 2, dl = p.wzor.polowa;
      R.bryla(p.x + srodek.x, p.py + srodek.y, p.z - 252 + h, M3, Math.max(dl + 14, (q.hi[0] - q.lo[0]) / 2), Math.max(176, q.hi[1] + 20), h, w * M3[0], w * M3[3], w * M3[6]);
    }
  }

  return { siatki, pozycja, gracz, pojazdy, ped, iglica, iglicaMostu, iglicaPortu, iglicaZejscia, klapaKolejki, winda, stan, bryly, ekrany, trasa, rozklad, uniformy: U,
    /** Własne, zgaszone ekrany toru: `false`, gdy obraz na wszystkie daje moduł propagandy. Ekrany czół mają `czolo`, `nazwa` i `przesloCzola` zamiast listy przęseł. */
    pokazEkrany(wl) { ekranyZgaszone = !!wl; },
    /** Ekrany kolei w mieście A (tunel, komory, tarcze portali): własne tafle świecą równym światłem, dopóki nie dostaną treści. */
    pokazEkranyMiastaA(wl) { ekranyAZgaszone = !!wl; },
    /** Gdzie stoją: [{ id, odcinek ('PORT', 'M1'… albo null), s, bok, z (początek części w świecie), lustro }]; siatki tych części są w `ekrany` (pole `wMiescieA`). */
    miejscaEkranow: () => SIEC?.miejscaEkranow() ?? [],
    /** Kopie siatek i pul, które są na karcie (`src/gra/pamiec.js`). Po budowie procesor czyta już tylko pudła i liczby trójkątów. */
    oddajKopie(renderer, wyslij = false) {
      let n = 0; for (const c of czesci.values()) for (const g of new Set([...c.poziomy, c.szklo, c.fala, c.para, ...c.ekrany.map((e) => e.siatka)])) n += zwolnijCzesc(renderer, g, [], wyslij);
      const przed = stanKopiiCpu.oddaneBajty; for (const a of lustra) n += zwolnijAtrybut(renderer, a); oddajKopieCpu(renderer, [...[p1, p2, pS].flatMap((p) => [p.a, p.b]), ...(drzewa?.bufory ?? [])]); return n + stanKopiiCpu.oddaneBajty - przed;
    },
    dispose() { for (const q of siatki) q.geometry.dispose(); for (const q of Object.values(M)) q.dispose(); for (const q of Object.values(mapy)) q.dispose(); lampy?.dispose(); } };
}
