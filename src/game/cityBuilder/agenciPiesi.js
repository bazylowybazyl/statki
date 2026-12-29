// City builder — AGENCI, PIESI: kto ma blisko, idzie chodnikiem. Czysty JS, bez three, DOM i Math.random.
//
// Pieszy przy wyjściu dostaje całą trasę (łamaną po chodnikach) i porę wyjścia, a jego miejsce to wzór od czasu. Setki pieszych kosztują więc tyle,
// co odczyt położenia tych, których widać. Trasa idzie grafem ulic najkrótszą drogą i wybiera taką stronę każdej ulicy, żeby jak najrzadziej
// przechodzić przez jezdnię: narożem chodnika, a potem PASAMI, które maluje grunt (`gruntMiasta.js`, środek 3 m za cięciem ramienia).
// Tak samo chodzą roboty z chodnika. Początek i koniec w osiedlu z własnymi ścieżkami dokłada `agenciOsiedla.js`. Tą samą drogą ulicami lecą auta
// latające (`agenciLot.js`).
//
// NA JEZDNI (`krokPieszych`): pieszy stoi przy krawężniku, dopóki ktoś z przydziałem jedzie przez pasy, a na zielonym aut, dopóki jadą. Czekanie przesuwa porę
// wyjścia, więc wzór zostaje ten sam. Kto jest już na pasach, temu auta ustępują: skrzyżowanie nie daje przejazdu przez zajęte pasy (`A.naPasach`).
import { PRZEKROJE, krawedzJezdni } from '../cityPlan/grunt/przekroje.js';
import { AGENCI } from './agenciLiczby.js';
import { SKRZ, RUCH, drogaNaLuku } from './agenciSiec.js';
import { zielone, pasyWolne, przerwaWRuchu, wpusc } from './agenciJazda.js';
import { zW } from './poziomyDrog.js';

const C = AGENCI.pasy;

/** Odległość środka chodnika od osi drogi [m]. */
const chodnik = (klasa) => { const p = PRZEKROJE[klasa]; return krawedzJezdni(p) + Math.min(3, p.chodnik / 2); };

/** Graf ulic bez kierunków: skrzyżowania i odcinki w obie strony (także po rondzie); tunele i mosty tak jak ulice. Węzeł portu łączy bramy cytadeli. */
export function utworzPieszych(S) {
  const wezly = S.skrz.map(() => []), konce = S.skrz.map(() => []);
  S.odcinki.forEach((o, nr) => { const L = S.luki[o.luki[0]], a = L.z, b = L.do; o.wA = a; o.wB = b; konce[a].push([nr, 0]); konce[b].push([nr, 1]); wezly[a].push(nr, b); wezly[b].push(nr, a); });
  return { S, wezly, konce, T: new Float64Array(S.skrz.length), z: new Int32Array(S.skrz.length), odc: new Int32Array(S.skrz.length), ramiona: [] };
}

/**
 * Najkrótsza droga ulicami między dojściami `a` i `b` ('port' — brama cytadeli): [{ nr, od, doo }] — kawałki odcinków w metrach od ich początku, w kolejności
 * marszu. `przezCytadele` — pieszy przechodzi przez nią z bramy do bramy, a lot ją omija. Null — nie ma drogi.
 */
export function ulicami(Z, a, b, przezCytadele = false) {
  const { S, wezly, T, z, odc } = Z, port = S.port, zP = a === 'port', doP = b === 'port', oa = zP ? null : S.odcinki[a.odc], ob = doP ? null : S.odcinki[b.odc];
  if ((zP || doP) && (port < 0 || zP === doP)) return null;
  const cofnij = (o, s) => Math.max(o.r0 + 1, Math.min(o.L - o.r1 - 1, s)), sa = zP ? 0 : cofnij(oa, a.s), sb = doP ? 0 : cofnij(ob, b.s);
  if (!zP && !doP && a.odc === b.odc) return [{ nr: a.odc, od: sa, doo: sb }];
  T.fill(Infinity); z.fill(-1);
  // Dijkstra po długości (graf ma do kilkuset skrzyżowań, a wyjść jest kilka na sekundę)
  const kol = [], wejdz = (n, d, skad, nr) => { if (d < T[n]) { T[n] = d; z[n] = skad; odc[n] = nr; kol.push(n); } }, dalej = (n) => T[n] + (n === port ? (zP ? 0 : przezCytadele ? AGENCI.cytadela : Infinity) : 0);
  if (zP) wejdz(port, 0, -1, -1); else { wejdz(oa.wA, sa, -1, a.odc); wejdz(oa.wB, oa.L - sa, -1, a.odc); }
  while (kol.length) {
    let q = 0;
    for (let i = 1; i < kol.length; i++) if (T[kol[i]] < T[kol[q]]) q = i;
    const n = kol[q]; kol[q] = kol[kol.length - 1]; kol.pop();
    const l = wezly[n];
    for (let i = 0; i < l.length; i += 2) wejdz(l[i + 1], dalej(n) + S.odcinki[l[i]].L, n, l[i]);
  }
  const dA = doP ? T[port] : dalej(ob.wA) + sb, dB = doP ? Infinity : dalej(ob.wB) + ob.L - sb;
  if (!(Math.min(dA, dB) < Infinity)) return null;
  const lan = [];
  for (let n = doP ? port : dA <= dB ? ob.wA : ob.wB; n >= 0; n = z[n]) lan.push(n);
  lan.reverse();
  const poczatek = (o, w) => (o.wA === w ? o.r0 : o.L - o.r1), out = zP ? [] : [{ nr: a.odc, od: sa, doo: poczatek(oa, lan[0]) }];
  for (let i = 1; i < lan.length; i++) { const nr = odc[lan[i]], o = S.odcinki[nr], wp = o.wA === lan[i - 1]; out.push({ nr, od: wp ? o.r0 : o.L - o.r1, doo: wp ? o.L - o.r1 : o.r0 }); }
  if (!doP) out.push({ nr: b.odc, od: poczatek(ob, lan[lan.length - 1]), doo: sb });
  return out;
}
/**
 * Punkt drogi `nr` w miejscu `s`, odsunięty o `w` w prawo od kierunku `k` (1 — wzdłuż odcinka, −1 — pod prąd): [x, y, h, m, luz], gdzie h — wysokość drogi,
 * m — 1, gdy droga nie leży na gruncie (most, zjazd, tunel), `luz` — jak daleko w prawo może się tam odsunąć pieszy.
 */
function punktDrogi(S, nr, s, k, w, luz) {
  const o = S.odcinki[nr], W = S.stan.wezly, n = o.wez.length, h = (q) => zW(q) + (S.wysokosc ? S.wysokosc(q.x, q.y) : 0);
  let j = 1; while (j < n - 1 && o.c[j] < s) j++;
  const A = W[o.wez[j - 1]], B = W[o.wez[j]], l = o.c[j] - o.c[j - 1] || 1, t = Math.max(0, Math.min(1, (s - o.c[j - 1]) / l)), dx = ((B.x - A.x) / l) * k, dy = ((B.y - A.y) / l) * k, most = zW(A) || zW(B) ? 1 : 0;
  return [A.x + (B.x - A.x) * t + dy * w, A.y + (B.y - A.y) * t - dx * w, most ? h(A) + (h(B) - h(A)) * t : 0, most, luz];
}
/** Punkty osi kawałka drogi odsunięte w prawo od kierunku marszu o `w`: dopisuje do `out` punkty `punktDrogi`. */
export function poOsi(S, { nr, od, doo }, w, out, luz) {
  const o = S.odcinki[nr], wprzod = doo >= od, n = o.wez.length, punkt = (s) => out.push(punktDrogi(S, nr, s, wprzod ? 1 : -1, w, luz));
  punkt(od);
  if (wprzod) { for (let i = 0; i < n; i++) if (o.c[i] > od + 1 && o.c[i] < doo - 1) punkt(o.c[i]); } else for (let i = n - 1; i >= 0; i--) if (o.c[i] < od - 1 && o.c[i] > doo + 1) punkt(o.c[i]);
  punkt(doo);
}

// ------------------------------------------------------------------------------------------------ skrzyżowania

const mod2pi = (a) => { a %= 2 * Math.PI; return a < 0 ? a + 2 * Math.PI : a; };
/**
 * RAMIONA skrzyżowania `J` przeciwnie do zegara: { nr — odcinek, kon — który jego koniec tu jest, d — kierunek od skrzyżowania, we — krawężnik, w — środek chodnika }.
 * Naroże `nar[i]` leży między ramieniem `i` a następnym: na chodniku, na przekątnej łuku krawężnika. `pasy` — czy grunt maluje tu przejścia.
 */
function ramiona(Z, J) {
  if (Z.ramiona[J]) return Z.ramiona[J];
  const { S } = Z, N = S.skrz[J], ram = [];
  for (const [nr, kon] of Z.konce[J]) {
    const o = S.odcinki[nr], p = PRZEKROJE[o.klasa], s = kon ? o.L - o.r1 : o.r0, A = punktDrogi(S, nr, s, 1, 0), B = punktDrogi(S, nr, kon ? s - 4 : s + 4, 1, 0), l = Math.sqrt((B[0] - A[0]) ** 2 + (B[1] - A[1]) ** 2) || 1, d = [(B[0] - A[0]) / l, (B[1] - A[1]) / l];
    ram.push({ nr, kon, d, n: [-d[1], d[0]], kat: Math.atan2(d[1], d[0]), we: krawedzJezdni(p), w: chodnik(o.klasa), ch: p.chodnik, R: p.R || 4, m: p.m, A });
  }
  ram.sort((a, b) => a.kat - b.kat);
  const nar = ram.map((A, i) => {
    const B = ram[(i + 1) % ram.length], alfa = mod2pi(B.kat - A.kat), det = B.d[0] * A.d[1] - A.d[0] * B.d[1];
    // przecięcie prostych równoległych do ramion, odsuniętych o wa (na lewo od A) i wb (na prawo od B)
    const styk = (wa, wb) => { const u = ((B.n[0] * wb + A.n[0] * wa) * B.d[1] - B.d[0] * (B.n[1] * wb + A.n[1] * wa)) / det; return [N.x + A.n[0] * wa + A.d[0] * u, N.y + A.n[1] * wa + A.d[1] * u]; };
    const srodek = [(A.A[0] + A.n[0] * A.w + B.A[0] - B.n[0] * B.w) / 2, (A.A[1] + A.n[1] * A.w + B.A[1] - B.n[1] * B.w) / 2];
    if (A === B || Math.abs(det) < 0.15) return srodek;
    if (alfa > Math.PI) return styk(A.w, B.w);
    const r = Math.min(A.R, B.R), Cc = styk(A.we + r, B.we + r), X = styk(A.we, B.we), l = Math.sqrt((X[0] - Cc[0]) ** 2 + (X[1] - Cc[1]) ** 2) || 1, f = (r - Math.min(3, 0.42 * Math.min(A.ch, B.ch))) / l;
    return l > 60 ? srodek : [Cc[0] + (X[0] - Cc[0]) * f, Cc[1] + (X[1] - Cc[1]) * f];
  });
  return (Z.ramiona[J] = { ram, nar, pasy: N.typ === SKRZ.zwykle || N.typ === SKRZ.swiatla });
}
/** Gdzie przechodzi się przez ramię: środkiem pasów, a przy rondzie (bez pasów) dalej, żeby auto zjeżdżające z ronda zdążyło stanąć i go nie zatkało. */
const gdziePasy = (S, R, a) => { const o = S.odcinki[a.nr], ile = Math.min(R.pasy ? 3 : Math.max(9, 44 - (a.kon ? o.r1 : o.r0)), (o.L - o.r0 - o.r1) / 2); return a.kon ? o.L - o.r1 - ile : o.r0 + ile; };
/**
 * Przejście ze strony `za` ramienia `ia` na stronę `zb` ramienia `ib` (1 — na lewo od kierunku od skrzyżowania, −1 — na prawo) w tę stronę, w którą jest mniej jezdni:
 * { koszt [m], kier, ile — ramion do przejścia, od — naroże, z którego się rusza }.
 */
function dookola({ ram, pasy }, ia, za, ib, zb) {
  const k = ram.length, od = za > 0 ? ia : (ia + k - 1) % k, doo = zb > 0 ? ib : (ib + k - 1) % k;
  let naj = null;
  for (const kier of [1, -1]) {
    const ile = (((doo - od) * kier) % k + k) % k;
    let koszt = 0;
    for (let q = 0; q < ile; q++) koszt += 2 * ram[(od + (kier > 0 ? q + 1 : k * 2 - q)) % k].we + (pasy ? 12 : 60);
    if (!naj || koszt < naj.koszt) naj = { koszt, kier, ile, od };
  }
  return naj;
}
/** Przejście przez jezdnię w miejscu `s` odcinka `nr`, ze strony `zn` (1 — na lewo od kierunku odcinka) na drugą: punkt przed jezdnią (z opisem w [5]) i za nią. */
function przezJezdnie(S, nr, s, zn, kon, pasy, out) {
  const o = S.odcinki[nr], p = PRZEKROJE[o.klasa], w = chodnik(o.klasa), luz = pasy ? 1.6 : 0.9, luk = (lewa) => o.luki[lewa ? 1 : 0];
  // ruch prawostronny: po prawej stronie odcinka jedzie łuk zgodny z nim, po lewej przeciwny
  const czesc = (lewa) => { const a = luk(lewa), L = S.luki[a]; return pasy ? { z: 2 * a + ((lewa ? 0 : 1) === kon ? 1 : 0) } : { z: 2 * S.luki.length + a, a, s: (drogaNaLuku(S, a, s, 0, true) * L.L) / S.L[L.pas0] }; };
  const A = punktDrogi(S, nr, s, 1, -zn * w, luz), B = punktDrogi(S, nr, s, 1, zn * w, luz);
  A[5] = { we: krawedzJezdni(p), m: p.m, w, q: [czesc(zn > 0), czesc(zn < 0)] };
  if (pasy) A[6] = B[6] = -0.5;                                                // na pasach idzie się całą ich szerokością
  out.push(A, B);
}

/** Jak daleko w prawo od środka chodnika może iść pieszy, który ma ulicę po swojej stronie `doJezdni` [m]. */
function luzChodnika(klasa, doJezdni) { const p = PRZEKROJE[klasa], s = chodnik(klasa) - krawedzJezdni(p), [brzeg, maks] = AGENCI.chodnikBok; return Math.max(AGENCI.pieszoBok[0], Math.min(maks, (doJezdni ? s : p.chodnik - s) - brzeg)); }

/**
 * Trasa pieszego chodnikami między dojściami `a` i `b` ('port' — cytadela): punkty `punktDrogi`, przed jezdnią z opisem przejścia w [5], a w bramie cytadeli, przez
 * którą przechodzi, z `{ cytadela: true }`; null — nie da się dojść.
 */
export function chodnikami(Z, a, b) {
  const { S } = Z, l = ulicami(Z, a, b, true), out = [];
  if (!l || !l.length) return null;
  const n = l.length, kier = l.map((k) => (k.doo >= k.od ? 1 : -1)), odc = l.map((k) => S.odcinki[k.nr]);
  // strona marszu: 1 — prawa, −1 — lewa. Na rondzie zawsze zewnętrzny brzeg, na początku i na końcu strona budynku.
  const przy = (d, i) => (odc[i].rondo ? kier[i] : d.poLewej !== (kier[i] > 0) ? 1 : -1), idzie = (i, str, od, doo) => { const w = chodnik(odc[i].klasa); poOsi(S, { nr: l[i].nr, od, doo }, str * w, out, luzChodnika(odc[i].klasa, str < 0)); };
  const t0 = a === 'port' ? 0 : przy(a, 0), t1 = b === 'port' ? 0 : przy(b, n - 1);   // 0 — obojętnie, wychodzi z bramy albo do niej wchodzi
  if (n === 1 && (!t0 || !t1)) { idzie(0, t0 || t1 || 1, l[0].od, l[0].doo); return out; }
  if (n === 1) {
    if (t0 === t1) { idzie(0, t0, l[0].od, l[0].doo); return out; }
    const s = (l[0].od + l[0].doo) / 2;                                        // ta sama ulica, druga strona: przechodzi w połowie drogi
    idzie(0, t0, l[0].od, s); przezJezdnie(S, l[0].nr, s, -t0 * kier[0], 0, false, out); idzie(0, t1, s, l[0].doo);
    return out;
  }
  // najmniej jezdni do przejścia: dla każdej ulicy najlepsza strona
  const wez = [], T = [[t0 <= 0 ? 0 : Infinity, t0 >= 0 ? 0 : Infinity]], skad = [];
  for (let i = 1; i < n; i++) {
    const J = kier[i - 1] > 0 ? odc[i - 1].wB : odc[i - 1].wA;
    if (J === S.port) { wez.push(null); T.push([0, 1].map((q) => ((i === n - 1 && t1 && (q ? 1 : -1) !== t1) ? Infinity : Math.min(...T[i - 1])))); skad.push([0, 0].map(() => (T[i - 1][1] <= T[i - 1][0] ? 1 : 0))); continue; }
    const R = ramiona(Z, J), ia = R.ram.findIndex((q) => q.nr === l[i - 1].nr && q.kon === (kier[i - 1] > 0 ? 1 : 0)), ib = R.ram.findIndex((q) => q.nr === l[i].nr && q.kon === (kier[i] > 0 ? 0 : 1));
    if (ia < 0 || ib < 0) return null;
    wez.push({ R, ia, ib }); T.push([Infinity, Infinity]); skad.push([0, 0]);
    for (const q of [0, 1]) {
      const str = q ? 1 : -1;
      if ((i === n - 1 && t1 && str !== t1) || (odc[i].rondo && str !== kier[i])) continue;
      for (const z of [0, 1]) {
        if (!(T[i - 1][z] < Infinity)) continue;
        // idąc do skrzyżowania po prawej stronie ulicy jest się na lewo od kierunku ramienia, a odchodząc od niego na prawo
        const k = T[i - 1][z] + dookola(R, ia, z ? 1 : -1, ib, -str).koszt;
        if (k < T[i][q] - 1e-9) { T[i][q] = k; skad[i - 1][q] = z; }
      }
    }
  }
  const str = new Array(n); let q = T[n - 1][1] < T[n - 1][0] ? 1 : 0;
  if (!(T[n - 1][q] < Infinity)) return null;
  for (let i = n - 1; i >= 0; i--) { str[i] = q ? 1 : -1; if (i) q = skad[i - 1][q]; }
  let od = l[0].od;
  for (let i = 0; i < n; i++) {
    if (i === n - 1) { idzie(i, str[i], od, l[i].doo); break; }
    if (!wez[i]) { idzie(i, str[i], od, l[i].doo); out[out.length - 1][5] = { cytadela: true }; od = l[i + 1].od; continue; }
    const { R, ia, ib } = wez[i], D = dookola(R, ia, str[i], ib, -str[i + 1]), k = R.ram.length, ram = (q) => (D.od + (D.kier > 0 ? q + 1 : 2 * k - q)) % k;
    const zaraz = D.ile > 0 && ram(0) === ia, koniec = D.ile > 0 && ram(D.ile - 1) === ib;
    idzie(i, str[i], od, zaraz ? gdziePasy(S, R, R.ram[ia]) : l[i].doo);
    if (!zaraz) naroze(R, D.od, out);
    for (let q = 0; q < D.ile; q++) {
      const A = R.ram[ram(q)];
      // przeciwnie do zegara wchodzi się z prawej strony ramienia (patrząc od skrzyżowania), zgodnie z nim z lewej
      przezJezdnie(S, A.nr, gdziePasy(S, R, A), (D.kier > 0 ? -1 : 1) * (A.kon ? -1 : 1), A.kon, R.pasy, out);
      if (q < D.ile - 1 || !koniec) naroze(R, (D.od + D.kier * (q + 1) + k) % k, out);
    }
    od = koniec ? gdziePasy(S, R, R.ram[ib]) : l[i + 1].od;
  }
  return wygladz(out);
}
/** Punkt, w którym droga zawraca na kilka metrów (koniec chodnika tuż za narożem ronda), wypada. */
function wygladz(P) {
  for (let i = P.length - 2; i > 0; i--) {
    if (P[i][5] || P[i - 1][5]) continue;
    const ux = P[i][0] - P[i - 1][0], uy = P[i][1] - P[i - 1][1], vx = P[i + 1][0] - P[i][0], vy = P[i + 1][1] - P[i][1], u = Math.sqrt(ux * ux + uy * uy), v = Math.sqrt(vx * vx + vy * vy);
    if (Math.min(u, v) < 6 && ux * vx + uy * vy < -0.4 * u * v) P.splice(i, 1);
  }
  return P;
}
const naroze = (R, i, out) => out.push([R.nar[i][0], R.nar[i][1], 0, 0, 1.4]);

/**
 * Trasa z punktów [[x, y, h, m, luz, przejście], …] (od h można pominąć): { pkt: [x, y, droga, …], h, most, L, zebry, ukryte }. `los` 0…1 — jak daleko w prawo trzyma się
 * ten pieszy, w granicach `luz` każdego miejsca; bez niego środkiem. `zebry` — kawałki jezdni po kolei: { s0, s1, z — numer w `A.naPasach`, a poza pasami
 * także łuk `a` i miejsce na nim `s`, dalej — następny kawałek bez wysepki po drodze }; `ukryte` — [od, do, …] m drogi przez cytadelę, gdzie pieszego nie widać.
 */
export function trasaZ(P, los = -1) {
  let ukryte = null;
  const n = P.length, pkt = new Float32Array(n * 3), h = new Float32Array(n), most = new Uint8Array(n), Q = los >= 0 ? odsun(P, los) : P, zebry = [];
  let L = 0, m = 0;
  for (let i = 0; i < n; i++) {
    const X = i ? P[i - 1][5] : null, L0 = L;
    if (i) { const dx = Q[i][0] - Q[i - 1][0], dy = Q[i][1] - Q[i - 1][1]; L += Math.sqrt(dx * dx + dy * dy); }
    pkt[i * 3] = Q[i][0]; pkt[i * 3 + 1] = Q[i][1]; pkt[i * 3 + 2] = L; h[i] = P[i][2] || 0; m |= most[i] = P[i][3] || 0;
    if (X && X.cytadela) (ukryte || (ukryte = [])).push(L0, L); else if (X) { const s = (t) => L0 + ((L - L0) * (t + X.w)) / (2 * X.w); zebry.push({ ...X.q[0], s0: s(-X.we), s1: s(-X.m), dalej: X.m < 1 }, { ...X.q[1], s0: s(X.m), s1: s(X.we), dalej: false }); }
  }
  return { pkt, h, most: m ? most : null, L, zebry: zebry.length ? zebry : null, ukryte };
}
/** Czy na trasie `T` w miejscu `s` idzie się akurat przez cytadelę. */
export function wCytadeli(T, s) { const U = T.ukryte; if (U) for (let i = 0; i < U.length; i += 2) if (s > U[i] && s < U[i + 1]) return true; return false; }
/** Przed ścianą staje się tyle metrów wcześniej, na chodniku tyle metrów obok wjazdu, żeby nie zagradzać autom bramy, a na obrót idzie tyle sekund. */
const OD_SCIANY = 0.75, OBOK_WJAZDU = 6, OBROT = 0.7;
/**
 * Droga tam (`P`) i z powrotem (`Q`) jedną trasą: { T, s — miejsce postoju u celu [m], kurs — przodem do budynku `b`, tam i po — kursy marszu przed i po postoju }.
 * `drzwi` — droga kończy się przy ścianie, inaczej na chodniku przed budynkiem, w miejscu, gdzie auta skręcają do bramy.
 */
export function wObieStrony(P, Q, los, b, drzwi) {
  const n = P.length, Z = P[n - 1], kat = (A, B) => Math.atan2(B[1] - A[1], B[0] - A[0]), krok = (A, x, y, m) => [A[0] + x * m, A[1] + y * m, Z[2], Z[3], Z[4]];
  let i = n - 2; while (i > 0 && (P[i][0] - Z[0]) ** 2 + (P[i][1] - Z[1]) ** 2 < 0.01) i--;
  const dx = Z[0] - P[i][0], dy = Z[1] - P[i][1], l = Math.sqrt(dx * dx + dy * dy) || 1, ux = dx / l, uy = dy / l, wx = b.x - Z[0], wy = b.y - Z[1], prosto = ux * wx + uy * wy, bok = ux * wy - uy * wx;
  // na chodniku budynek jest z boku, a gdy ktoś właśnie przeszedł przez ulicę, to prosto przed nim
  const zBoku = !drzwi && Math.abs(bok) > Math.abs(prosto), zn = zBoku ? Math.sign(bok) : drzwi || prosto >= 0 ? 1 : -1, tam = P.slice(0, i + 1);
  let K;
  if (drzwi) K = krok(Z, ux, uy, -Math.min(OD_SCIANY, l * 0.8)); else if (zBoku && l > OBOK_WJAZDU + 2) K = krok(Z, ux, uy, -OBOK_WJAZDU); else { tam.push(Z); K = zBoku ? krok(Z, ux, uy, OBOK_WJAZDU) : krok(Z, -uy, ux, OBOK_WJAZDU); }
  const T = trasaZ([...tam, K, ...Q.slice(1)], los);
  return { T, s: T.pkt[tam.length * 3 + 2], kurs: zBoku ? Math.atan2(ux * zn, -uy * zn) : Math.atan2(uy * zn, ux * zn), tam: kat(tam[tam.length - 1], K), po: kat(K, Q[1]) };
}
/** Kurs przy pracy `W` = { kurs, tam, po, czas, zostalo }: obraca się do ściany, a na koniec w drogę powrotną. */
export function kursPracy(W) { const obrot = (a, b, u) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * u; return W.zostalo < OBROT ? obrot(W.po, W.kurs, W.zostalo / OBROT) : obrot(W.tam, W.kurs, Math.min(1, (W.czas - W.zostalo) / OBROT)); }
/** Łamana odsunięta w prawo, w każdym punkcie o swój luz: na zakręcie punkt leży na przecięciu odsuniętych odcinków, przy ostrym nawrocie prostopadle do następnego. */
function odsun(P, los) {
  const n = P.length, N = [], [b0, b1] = AGENCI.pieszoBok;
  for (let i = 1; i < n; i++) { const dx = P[i][0] - P[i - 1][0], dy = P[i][1] - P[i - 1][1], l = Math.sqrt(dx * dx + dy * dy); N.push(l > 0.05 ? [dy / l, -dx / l] : N[N.length - 1] || null); }
  for (let i = N.length - 1; i >= 0; i--) N[i] = N[i] || N[i + 1] || [0, 0];
  return P.map((p, i) => { const a = N[Math.max(0, i - 1)], b = N[Math.min(N.length - 1, i)], od = p[6] ?? b0, w = od + los * (Math.max(b0, p[4] ?? b1) - od), k = 1 + a[0] * b[0] + a[1] * b[1]; return k > 0.35 ? [p[0] + ((a[0] + b[0]) / k) * w, p[1] + ((a[1] + b[1]) / k) * w] : [p[0] + b[0] * w, p[1] + b[1] * w]; });
}

/** Miejsce pieszego `p` ({ T — trasa, start, v, i }) w chwili `t` → o = [x, y, wysokość albo NaN na gruncie, kurs, droga]; `p.i` pamięta odcinek. */
export function pozaPieszego(p, t, o) {
  const P = p.T.pkt, n = P.length / 3, s = Math.max(0, Math.min(p.T.L, (t - p.start) * p.v));
  let i = p.i || 0;
  if (P[i * 3 + 2] > s) i = 0;
  while (i < n - 2 && P[i * 3 + 5] < s) i++;
  p.i = i;
  const j = i * 3, l = P[j + 5] - P[j + 2], f = l > 0 ? (s - P[j + 2]) / l : 0, dx = P[j + 3] - P[j], dy = P[j + 4] - P[j + 1], M = p.T.most;
  o[0] = P[j] + dx * f; o[1] = P[j + 1] + dy * f; o[2] = M && M[i] && M[i + 1] ? p.T.h[i] + (p.T.h[i + 1] - p.T.h[i]) * f : NaN; o[3] = Math.atan2(dy, dx); o[4] = s;
  return o;
}
/** Kurs przez jezdnię na pasach, do których dochodzi pieszy `p` (`p.zn`): tak patrzy, kto na nie czeka. */
export function kursPasow(p) {
  if (p.kursZn === p.zn) return p.kursP;
  const z = p.T.zebry[p.zn], P = p.T.pkt, s = (z.s0 + z.s1) / 2;
  let i = 0; while (i < P.length / 3 - 2 && P[i * 3 + 5] < s) i++;
  p.kursZn = p.zn;
  return (p.kursP = Math.atan2(P[i * 3 + 4] - P[i * 3 + 1], P[i * 3 + 3] - P[i * 3]));
}
/** Tempo marszu osoby z ziarna 0…1 [m/s]. */
export const tempo = (los) => AGENCI.pieszoV * (0.85 + 0.3 * los);

// ------------------------------------------------------------------------------------------------ tłok (tylko obraz)

const OCZKO = 0.9, KUBLOW = 4096, PT = 7, wOczku = (i, j) => (Math.imul(i, 73856093) ^ Math.imul(j, 19349663)) & (KUBLOW - 1);
/** Piesi jednego stanu bufora w oczkach po 0,9 m: miejsce, odstęp, nacisk sąsiadów, ich liczba i jak łatwo kogoś przesunąć. */
export const utworzTlok = () => ({ n: 0, kto: [], d: new Float64Array(PT * 256), nast: new Int32Array(256), kubly: new Int32Array(KUBLOW).fill(-1) });
/** Dopisuje pieszego `p` w miejscu (x, y) i od razu liczy nacisk na tych, na których nachodzi. `lekki` — ile z odsunięcia bierze na siebie: 1 idzie, mniej stoi, 0 pracuje i się nie rusza. */
export function doTloku(K, p, x, y, kurs, odstep, lekki = 1) {
  if (K.n * PT + PT > K.d.length) { const d = new Float64Array(K.d.length * 2), l = new Int32Array(K.nast.length * 2); d.set(K.d); l.set(K.nast); K.d = d; K.nast = l; }
  const { d, nast, kubly } = K, i = K.n++, o = i * PT, x0 = x + (p.tlokX || 0), y0 = y + (p.tlokY || 0), gx = Math.floor(x0 / OCZKO), gy = Math.floor(y0 / OCZKO), c = Math.cos(kurs), s = Math.sin(kurs);
  K.kto[i] = p; d[o] = x0; d[o + 1] = y0; d[o + 2] = odstep; d[o + 3] = 0; d[o + 4] = 0; d[o + 5] = 0; d[o + 6] = lekki;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let j = kubly[wOczku(gx + a, gy + b)]; j >= 0; j = nast[j]) {
    const q = j * PT, dx = x0 - d[q], dy = y0 - d[q + 1], D = (odstep + d[q + 2]) / 2, r2 = dx * dx + dy * dy, razem = lekki + d[q + 6];
    if (r2 >= D * D || !razem) continue;
    // rozchodzą się głównie na boki, więc idą obok siebie, a nie jeden za drugim; kto stoi dokładnie w kimś, wybiera stronę z numeru
    const wzdluz = (dx * c + dy * s) * 0.4, bok = dy * c - dx * s, w = Math.abs(bok) > 0.02 ? bok : p.dane.numer > K.kto[j].dane.numer ? 0.02 : -0.02, ux = wzdluz * c - w * s, uy = wzdluz * s + w * c, m = (D - Math.sqrt(r2)) / Math.sqrt(ux * ux + uy * uy) / razem, a1 = m * lekki, a2 = m * d[q + 6];
    d[o + 3] += ux * a1; d[o + 4] += uy * a1; d[q + 3] -= ux * a2; d[q + 4] -= uy * a2; d[o + 5]++; d[q + 5]++;
  }
  const k = wOczku(gx, gy); nast[i] = kubly[k]; kubly[k] = i;
}
/** Po dopisaniu wszystkich: odsuwa ich w stanie `stan` (`pola` liczb na agenta) po `minelo` s i opróżnia tłok. Kto ma już wolno, wraca na swoje miejsce. */
export function rozsun(K, stan, pola, minelo) {
  const { najdalej, v } = AGENCI.tlok, mocno = Math.min(0.5, 4 * minelo), wraca = Math.min(0.2, minelo), krok = v * minelo;
  for (let i = 0; i < K.n; i++) {
    const p = K.kto[i], o = i * PT, x = p.tlokX || 0, y = p.tlokY || 0;
    if (!K.d[o + 5] && !x && !y) continue;
    const m = p.dane.slot * pola;
    if (!K.d[o + 6]) { stan[m] += x; stan[m + 1] += y; continue; }
    let dx = K.d[o + 3] * mocno - x * wraca, dy = K.d[o + 4] * mocno - y * wraca, l = Math.sqrt(dx * dx + dy * dy);
    if (l > krok) { dx *= krok / l; dy *= krok / l; }
    let nx = x + dx, ny = y + dy; l = Math.sqrt(nx * nx + ny * ny);
    if (l > najdalej) { nx *= najdalej / l; ny *= najdalej / l; } else if (l < 0.004 && !K.d[o + 5]) nx = ny = 0;
    p.tlokX = nx; p.tlokY = ny;
    stan[m] += nx; stan[m + 1] += ny;
  }
  K.n = 0; K.kto.length = 0; K.kubly.fill(-1);
}

// ------------------------------------------------------------------------------------------------ na jezdni

/**
 * Krok pieszych przy jezdni, po `krokJazdy` tej samej chwili `t`: `piesi` — [{ T, start, v, koniec, luz, zn, na, czeka }]. Kto nie może wejść, stoi `luz` m przed
 * krawężnikiem, a jego pora wyjścia przesuwa się o czas czekania. Tak samo stoi przy pracy u celu (`praca`: { s, czas, zostalo, … }).
 */
export function krokPieszych(A, piesi, t, dt) {
  const teraz = A.pasyTeraz;
  teraz.fill(0);
  for (const p of piesi) {
    const Q = p.T.zebry;
    if (p.stoi) { p.start += dt; p.koniec += dt; continue; }                    // przepuszcza auto w bramie
    const W = p.praca;
    if (W && W.zostalo > 0 && (t - p.start) * p.v >= W.s) { const start = t + dt - W.s / p.v; p.koniec += start - p.start; p.start = start; W.zostalo -= dt; continue; }
    if (!Q || p.zn >= Q.length) continue;
    const s = (t - p.start) * p.v;
    while (p.na && s > Q[p.zn].s1) { p.na = Q[p.zn].dalej; if (++p.zn >= Q.length) break; }
    if (p.zn >= Q.length) continue;
    const z = Q[p.zn], y = z.dalej ? Q[p.zn + 1] : null;
    if (!p.na) {
      if (s < z.s0 - p.luz) continue;
      const ile = ((y || z).s1 - s) / p.v, a = wejdzie(A, z, ile, 0, (z.s1 - s) / p.v, p.czeka), b = !y || wejdzie(A, y, ile, (y.s0 - s) / p.v, ile, p.czeka);   // o przepuszczenie prosi na obu połowach naraz
      if (!a || !b) { p.start += dt; p.koniec += dt; p.czeka += dt; continue; }
      p.na = true; p.czeka = 0;
    }
    for (const q of y ? [z, y] : [z]) { if (!A.naPasach[q.z] && !teraz[q.z]) A.pasyOd[q.z] = A.czas; teraz[q.z]++; if (q.a >= 0 && !przerwaWRuchu(A, q.a, q.s, (q.s0 - s) / p.v, (q.s1 - s) / p.v)) prosAuta(A, q); }
  }
  A.pasyTeraz = A.naPasach; A.naPasach = teraz;
}
/**
 * Czy pieszy może teraz wejść na kawałek jezdni `q`: całe przejście zajmie mu `ile` s, na tym kawałku będzie od `od` do `doo` s od teraz, a czeka już `czeka` s. Kto
 * czeka za długo, prosi auta o przepuszczenie.
 */
function wejdzie(A, q, ile, od, doo, czeka) {
  const { S } = A, t = A.czas, z = q.z, ich = A.naPasach[z], przerwa = q.a >= 0 ? C.przerwaBezPasow : C.przerwa;
  // długi sznur pieszych robi przerwę dla aut, które na nich czekają
  if (t < A.pasyPrzerwa[z]) { if (ich > 0) A.pasyPrzerwa[z] = t + przerwa; return false; }
  if (ich > 0 && t - A.pasyOd[z] > C.sznur && t - A.pasyAuto[z] < 1) { A.pasyPrzerwa[z] = t + przerwa; return false; }
  if (q.a >= 0) { if (przerwaWRuchu(A, q.a, q.s, od, doo)) return true; if (czeka > C.bezPasow) prosAuta(A, q); return false; }
  const a = z >> 1, K = S.skrz[z & 1 ? S.luki[a].do : S.luki[a].z];
  let cierpliwosc = C.bezSwiatel;
  if (K.typ === SKRZ.swiatla) {
    // zielone dla pieszych: faza, w której przez te pasy nikt nie jedzie prosto; wchodzi się na jej początku, a skręcające auta czekają
    const trwa = t - A.swOd[K.id];
    cierpliwosc = C.naSwiatlach;
    if (!A.swZmiana[K.id] && !((zakazane(S, z) >> A.swFaza[K.id]) & 1)) {
      if (trwa > C.zielone && trwa + ile > A.swTrwa[K.id]) return false;
      cierpliwosc = -1; A.swTrwa[K.id] = Math.max(A.swTrwa[K.id], trwa + ile);
    } else if (czeka < C.naSwiatlach && !pusto(A, z)) return false;
  }
  if (pasyWolne(A, z, ile)) return true;
  if (czeka > cierpliwosc) A.pasyProsi[z] = t + 0.25;
  return false;
}
/** Poza pasami: jadące łukiem auta stają przed pieszym. */
function prosAuta(A, q) { if (wpusc(A, q.a, q.s)) A.pasyAuto[q.z] = A.czas; }
/** Fazy świateł (bity), w których przez pasy `z` jadą auta: dojeżdżające do skrzyżowania w każdą stronę, zjeżdżające tylko prosto. */
function zakazane(S, z) {
  const M = S.fazyPieszych || (S.fazyPieszych = new Int32Array(2 * S.luki.length).fill(-1));
  if (M[z] >= 0) return M[z];
  let m = 0;
  if (z & 1) { for (const q of S.nast[z >> 1]) for (const c of q.lac) if (c >= 0 && q.ruch !== RUCH.prawo) m |= S.fazyLacz[c]; } else for (const c of S.wchodza[z >> 1]) if (S.laczniki[c].ruch === RUCH.prosto) m |= S.fazyLacz[c];
  return (M[z] = m);
}
/** Czy przy pasach `z` nie widać żadnego auta: wtedy przechodzi się także na czerwonym. */
function pusto(A, z) {
  const { S } = A, a = z >> 1, J = S.skrz[z & 1 ? S.luki[a].do : S.luki[a].z];
  for (const w of z & 1 ? [a] : J.wej) for (let k = 0, L = S.luki[w]; k < L.n; k++) { const i = A.glowa[L.pas0 + k]; if (i >= 0 && S.L[L.pas0 + k] - A.s[i] < C.widzi) return false; }
  return true;
}

// ------------------------------------------------------------------------------------------------ auta w bramach i na drogach osiedli

const KUBEL = 24, KUBLI = 512, POLA_AUTA = 9;
/** Auta, które nie jadą pasem ulicy (skręcają do bramy, wyjeżdżają, jadą drogą osiedla), w kubełkach po 24 m. */
export const utworzObok = () => ({ n: 0, d: new Float64Array(POLA_AUTA * 256), nast: new Int32Array(256), kubly: new Int32Array(KUBLI).fill(-1), piesi: null, nastP: new Int32Array(1024), kublyP: new Int32Array(KUBLI).fill(-1) });
const kubel = (x, y) => (Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) & (KUBLI - 1);
/** Zaczyna od nowa w chwili `t`: bez aut, z pieszymi tam, gdzie są teraz (`p.x, p.y` i punkt krok dalej `p.dx, p.dy`). */
export function wyczyscObok(O, piesi, t) {
  O.n = 0; O.kubly.fill(-1); O.kublyP.fill(-1); O.piesi = piesi;
  if (O.nastP.length < piesi.length) O.nastP = new Int32Array(piesi.length * 2);
  for (let i = 0; i < piesi.length; i++) {
    const p = piesi[i];
    if (t < p.start) continue;
    pozaPieszego(p, t, _p);
    p.x = _p[0]; p.y = _p[1]; p.dx = _p[0] + Math.cos(_p[3]) * 1.1; p.dy = _p[1] + Math.sin(_p[3]) * 1.1;
    const z = p.T.zebry && !p.na && p.zn < p.T.zebry.length ? p.T.zebry[p.zn] : null;
    p.doPasow = z && z.s0 - _p[4] < 8 ? z.s0 - _p[4] : -1; p.pasy = p.doPasow >= 0 ? z.z : -1;
    const k = kubel(Math.floor(p.x / KUBEL), Math.floor(p.y / KUBEL));
    O.nastP[i] = O.kublyP[k]; O.kublyP[k] = i;
  }
}
/** Czy ktoś idzie teraz pasem bramy `o` = [x, y, kurs, długość, szerokość] albo właśnie w niego wchodzi. */
export function ktosIdzie(O, o) {
  const c = Math.cos(o[2]), s = Math.sin(o[2]), l = o[3] / 2 + 0.3, w = o[4] / 2, gx = Math.floor(o[0] / KUBEL), gy = Math.floor(o[1] / KUBEL);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let i = O.kublyP[kubel(gx + a, gy + b)]; i >= 0; i = O.nastP[i]) {
    const p = O.piesi[i], x = p.x - o[0], y = p.y - o[1], u = p.dx - o[0], v = p.dy - o[1];
    if (Math.abs(x * c + y * s) < l && Math.abs(y * c - x * s) < w) return true;
    if (!p.stoi && Math.abs(u * c + v * s) < l && Math.abs(v * c - u * s) < w) return true;
  }
  return false;
}
export function dopiszObok(O, x, y, kurs, v, dl, szer, pas = false, zamkniety = false) {
  if (O.n * POLA_AUTA + POLA_AUTA > O.d.length) { const d = new Float64Array(O.d.length * 2), l = new Int32Array(O.nast.length * 2); d.set(O.d); l.set(O.nast); O.d = d; O.nast = l; }
  const i = O.n++, q = i * POLA_AUTA, k = kubel(Math.floor(x / KUBEL), Math.floor(y / KUBEL)), d = O.d;
  d[q] = x; d[q + 1] = y; d[q + 2] = Math.cos(kurs); d[q + 3] = Math.sin(kurs); d[q + 4] = v; d[q + 5] = dl / 2; d[q + 6] = szer / 2; d[q + 7] = pas ? -0.5 : 0.1; d[q + 8] = zamkniety ? 1 : 0;
  O.nast[i] = O.kubly[k]; O.kubly[k] = i;
}
const _p = [0, 0, 0, 0, 0];
/** Kto za chwilę wszedłby pod auto w bramie albo na drodze osiedla, staje (`p.stoi`), najwyżej na `C.brama` s: potem omija auto, które samo stoi. Przed zamkniętym chodnikiem czeka do otwarcia. */
export function przepuscAuta(O, piesi, t, dt) {
  for (const p of piesi) {
    if (t < p.start || p.na || O.n === 0) { p.stoi = false; continue; }
    const x = p.dx, y = p.dy, gx = Math.floor(x / KUBEL), gy = Math.floor(y / KUBEL);
    let zle = false, zamkniety = false;
    for (let a = -1; a <= 1 && !zle; a++) for (let b = -1; b <= 1 && !zle; b++) for (let i = O.kubly[kubel(gx + a, gy + b)]; i >= 0; i = O.nast[i]) {
      const d = O.d, q = i * POLA_AUTA, dx = x - d[q], dy = y - d[q + 1], u = dx * d[q + 2] + dy * d[q + 3], w = Math.abs(dy * d[q + 2] - dx * d[q + 3]);
      if (w > d[q + 6] + 0.5 || u < -d[q + 5] - 0.4 || u > d[q + 5] + 0.6 + d[q + 4] * 1.3) continue;
      // kto już jest w obrysie auta albo na środku jego pasa, nie staje w nim, tylko wychodzi
      const ex = p.x - d[q], ey = p.y - d[q + 1], zp = d[q + 7];
      if (Math.abs(ex * d[q + 2] + ey * d[q + 3]) < d[q + 5] + zp && Math.abs(ey * d[q + 2] - ex * d[q + 3]) < d[q + 6] + zp) continue;
      zle = true; zamkniety = d[q + 8] > 0; break;
    }
    if (!zle) { p.stal = 0; p.stoi = p.pasy >= 0 && !(p.czeka > 0) && zaKims(O, p); } else { p.stal += dt; p.stoi = zamkniety || p.stal < C.brama; }
  }
}
/** Czy tuż przed pieszym `p` ktoś już stoi i czeka na te same pasy: staje za nim, a nie w nim. */
function zaKims(O, p) {
  const x = p.x + (p.dx - p.x) * 0.5, y = p.y + (p.dy - p.y) * 0.5, gx = Math.floor(x / KUBEL), gy = Math.floor(y / KUBEL);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let i = O.kublyP[kubel(gx + a, gy + b)]; i >= 0; i = O.nastP[i]) {
    const q = O.piesi[i];
    if (q === p || q.pasy !== p.pasy || !(q.czeka > 0 || q.stoi) || q.doPasow >= p.doPasow) continue;
    const dx = q.x - x, dy = q.y - y;
    if (dx * dx + dy * dy < 0.25) return true;
  }
  return false;
}
