// Trasy i obiekty planety z tabel położeń: droga jest krzywą liczoną w punkcie, więc ma ostrą krawędź na każdej odległości, a nie teksele mapy.
//
// `polaSieci` liczy raz przy ładowaniu (worker): łuki tras, obiekty i siatkę „kto jest w pobliżu” (kilka numerów na komórkę, pierwszy najbliższy).
// `siec(T, D, t)` czyta je w regułach (`D.siatki` — wymiary siatek ciała):
//   D.ktoTrasy(x, y, k), D.ktoObiekt(x, y, k)  numer + 1 z miejsca k komórki (0 = pusto), pierwszy najbliższy
//   D.luk(wiersz, nr)                    wiersz 0…2: punkt krzywej (kierunek) i liczba: klasa, droga od początku trasy [m], numer trasy; 3: na początku i końcu łuku [m]: droga do najbliższego węzła, potem długość odcinka między węzłami
//   D.obiekt(wiersz, nr)                 0: kierunek, promień [m]; 1: rodzaj, obrót, dwa losy; 2: cztery liczby rodzaju
/** Siatki „kto w pobliżu” ciała: `ile` — numerów na komórkę, po dwa bajty każdy (teksel tablicy mieści dwa). Gęstość dobiera się do sieci: Merkury ma 7 tys. łuków, Luna 300. */
const DUZA_SIEC = { trasy: { w: 1536, h: 768, ile: 4 }, obiekty: { w: 1024, h: 512, ile: 8 } };
export const SIATKI = {
  merkury: DUZA_SIEC, wenus: DUZA_SIEC,
  luna: { trasy: { w: 512, h: 256, ile: 4 }, obiekty: { w: 512, h: 256, ile: 8 } },
  mars: { trasy: { w: 1, h: 1, ile: 2 }, obiekty: { w: 256, h: 128, ile: 4 } }
};
export const TABLICA = { w: 2048 };
const D2R = Math.PI / 180, TAU = Math.PI * 2;
export const kierunekMiejsca = (lon, lat) => { const l = (lon + 180) * D2R, a = lat * D2R; return [-Math.cos(a) * Math.cos(l), Math.sin(a), Math.cos(a) * Math.sin(l)]; };
/** Los 0…1 z numeru: ten sam przy każdym ładowaniu. */
export const losNr = i => { const x = Math.sin(i * 91.345 + 17.13) * 47453.5453; return x - Math.floor(x); };
const iloczyn = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], kat = (a, b) => Math.acos(Math.min(1, Math.max(-1, iloczyn(a, b))));
const srodek = (a, b) => { const v = [a[0] + b[0], a[1] + b[1], a[2] + b[2]], l = Math.hypot(...v); return v.map(x => x / l); };

/** Łamana z tabeli (setne stopnia, przyrosty) → punkty na kuli. */
export function lamana(tekst) {
  const n = tekst.split(' ').map(Number), P = []; let x = 0, y = 0;
  for (let i = 0; i < n.length; i += 2) { x += n[i]; y += n[i + 1]; P.push(kierunekMiejsca(x / 100, y / 100)); }
  return P;
}

export const WIERSZE_LUKOW = 4;
const klucz = p => p.map(x => Math.round(x * 3e4)).join();
/** Na skrzyżowaniu dwie trasy tej samej klasy, które idą prawie prosto, stają się jedną: bez tego magistrala łamie się w każdym miejscu, w którym dochodzi odnoga. */
export function polaczTrasy(trasy) {
  const zyje = trasy.map(([k, P]) => ({ k, P })), konce = new Map(), wpisz = t => [0, 1].forEach(e => { const q = klucz(e ? t.P.at(-1) : t.P[0]); if (!konce.has(q)) konce.set(q, []); konce.get(q).push([t, e]); });
  zyje.forEach(wpisz);
  const odKonca = (t, e) => { const P = e ? t.P.slice().reverse() : t.P, d = [0, 1, 2].map(i => P[1][i] - P[0][i]), l = Math.hypot(...d) || 1; return d.map(x => x / l); };
  for (const [q, lista] of konce) {
    const ramiona = lista.filter(([t, e]) => !t.wlaczona && klucz(e ? t.P.at(-1) : t.P[0]) === q); let naj = null;
    for (let i = 0; i < ramiona.length; i++) for (let j = i + 1; j < ramiona.length; j++) {
      const [a, ea] = ramiona[i], [b, eb] = ramiona[j]; if (a === b || a.k !== b.k) continue;
      const c = iloczyn(odKonca(a, ea), odKonca(b, eb)) - a.k; if (c + a.k < -0.35 && (!naj || c < naj.c)) naj = { c, a, ea, b, eb };
    }
    if (!naj) continue;
    const { a, ea, b, eb } = naj, A = ea ? a.P : a.P.slice().reverse(), B = eb ? b.P.slice().reverse() : b.P;
    // Zostaje pierwsza trasa, dłuższa o drugą. Jej drugi koniec trzeba dopisać do spisu, bo mógł być końcem tej wchłoniętej.
    a.P = [...A, ...B.slice(1)]; b.wlaczona = true; wpisz(a);
  }
  return zyje.filter(t => !t.wlaczona).map(t => [t.k, t.P]);
}

/**
 * `siatki` z `SIATKI`, `trasy`: [klasa, punkty na kuli], `obiekty`: { c, r [m], rodzaj, obrot, dane: [4], zasieg (w promieniach) }, `zasiegTrasy` [m] od osi: tak daleko sięga pobocze.
 */
export function polaSieci({ R, siatki, trasy, obiekty, zasiegTrasy = 12000 }) {
  // Łuki: od środka odcinka, przez węzeł, do środka następnego. Sąsiednie mają wspólną styczną, więc trasa nie ma załamań.
  const luki = [], wezly = new Set(trasy.flatMap(([, P]) => [klucz(P[0]), klucz(P.at(-1))]));
  polaczTrasy(trasy).forEach(([klasa, P], nr) => {
    let s = 0; const dl = P.slice(1).map((p, i) => kat(P[i], p) * R), przy = [];
    // Węzły sieci na tej trasie: końce i miejsca, w których dochodzi inna. Światła mają się tam nie urywać.
    P.reduce((d, p, i) => { if (wezly.has(klucz(p))) przy.push(d); return d + (dl[i] ?? 0); }, 0);
    const cala = dl.reduce((a, b) => a + b, 0), doWezla = d => przy.reduce((m, w) => Math.min(m, Math.abs(d - w)), 1e6);
    const odcinek = d => Math.min(...przy.filter(w => w > d), cala) - Math.max(...przy.filter(w => w <= d), 0);
    const dodaj = (a, b, c, ile) => { luki.push({ p: [a, b, c], klasa, s, nr, ile, wezel: [doWezla(s), doWezla(s + ile), odcinek(s), odcinek(s + ile - 1)] }); s += ile; };
    if (P.length === 2) { dodaj(P[0], srodek(P[0], P[1]), P[1], dl[0]); return; }
    for (let i = 1; i < P.length - 1; i++) dodaj(i === 1 ? P[0] : srodek(P[i - 1], P[i]), P[i], i === P.length - 2 ? P[i + 1] : srodek(P[i], P[i + 1]), (i === 1 ? dl[0] : dl[i - 1] / 2) + (i === P.length - 2 ? dl[i] : dl[i] / 2));
  });
  const wT = TABLICA.w, rzedow = n => Math.max(1, Math.ceil(n / wT)), hL = rzedow(luki.length), hO = rzedow(obiekty.length);
  const tabLuki = new Float32Array(4 * wT * hL * WIERSZE_LUKOW), tabObiekty = new Float32Array(4 * wT * hO * 3);
  luki.forEach((k, i) => { k.p.forEach((p, w) => tabLuki.set([...p, [k.klasa, k.s, k.nr][w]], 4 * (w * hL * wT + i))); tabLuki.set(k.wezel, 4 * (3 * hL * wT + i)); });
  obiekty.forEach((o, i) => { const v = [[...o.c, o.r], [o.rodzaj, o.obrot ?? losNr(i + 2100) * TAU, losNr(i + 2500), losNr(i + 2900)], o.dane ?? [0, 0, 0, 0]]; v.forEach((x, w) => tabObiekty.set(x, 4 * (w * hO * wT + i))); });

  const komorkaKierunku = (x, y, w, h) => { const a = ((y + 0.5) / h - 0.5) * Math.PI, l = (x + 0.5) / w * TAU, c = Math.cos(a); return [-c * Math.cos(l), Math.sin(a), c * Math.sin(l)]; };
  /** Wpisuje numer do miejsc komórki, od najbliższego. */
  function siatka({ w, h, ile }) {
    const kto = new Uint8Array(2 * ile * w * h), miary = new Float32Array(ile * w * h).fill(1e9), numery = new Uint16Array(ile * w * h);
    return { wpisz(x, y, nr, miara) {
      const i = ile * (y * w + ((x % w) + w) % w); let k = 0;
      for (; k < ile; k++) { if (numery[i + k] === nr + 1) { if (miara >= miary[i + k]) return; break; } }
      if (k === ile) k = ile - 1; if (miara >= miary[i + k]) return;
      while (k > 0 && miary[i + k - 1] > miara) { miary[i + k] = miary[i + k - 1]; numery[i + k] = numery[i + k - 1]; k--; }
      miary[i + k] = miara; numery[i + k] = nr + 1;
    }, gotowe(wedlugNumeru = false) {
      // Obiekty nakładają się zawsze w tej samej kolejności (wyższy numer na wierzchu). Według odległości kolejność zmieniałaby się na granicy komórek prostą krawędzią.
      if (wedlugNumeru) for (let i = 0; i < numery.length; i += ile) numery.subarray(i, i + ile).sort().reverse();
      numery.forEach((n, i) => { kto[2 * i] = n & 255; kto[2 * i + 1] = n >> 8; }); return kto; } };
  }
  /** Komórki, do których sięga koło o środku `c` i promieniu `r` [rad]. */
  function wKole(c, r, { w, h }, f) {
    const lat = Math.asin(Math.max(-1, Math.min(1, c[1]))), lon = Math.atan2(c[2], -c[0]);
    for (let y = Math.max(0, Math.floor(((lat - r) / Math.PI + 0.5) * h)); y < Math.min(h, Math.ceil(((lat + r) / Math.PI + 0.5) * h)); y++) {
      const a = ((y + 0.5) / h - 0.5) * Math.PI, dl = Math.min(Math.PI, r / Math.max(0.02, Math.cos(a)) * 1.15), x0 = Math.floor((lon - dl) / TAU * w), x1 = Math.min(x0 + w - 1, Math.ceil((lon + dl) / TAU * w));
      for (let x = x0; x <= x1; x++) f(x, y, komorkaKierunku(x, y, w, h));
    }
  }
  const G = siatka(siatki.trasy), pol = 0.75 * Math.PI / siatki.trasy.h;
  luki.forEach((k, nr) => {
    // Krzywa w kilku punktach; miara to odległość komórki od osi, więc zostają łuki najbliższe.
    const [a, b, c] = k.p, kroki = Math.max(3, Math.ceil(k.ile / 5000));
    for (let j = 0; j <= kroki; j++) {
      const u = j / kroki, v = [0, 1, 2].map(i => a[i] * (1 - u) * (1 - u) + 2 * b[i] * u * (1 - u) + c[i] * u * u), l = Math.hypot(...v), q = v.map(x => x / l);
      wKole(q, zasiegTrasy * (k.klasa >= 3 ? 1 : 0.6) / R + pol, siatki.trasy, (x, y, dir) => { const d = kat(q, dir); if (d * R < zasiegTrasy + pol * R) G.wpisz(x, y, nr, d * R - k.klasa * 700); });
    }
  });
  const O = siatka(siatki.obiekty), polO = 0.75 * Math.PI / siatki.obiekty.h;
  obiekty.forEach((o, nr) => wKole(o.c, o.r * o.zasieg / R + polO, siatki.obiekty, (x, y, dir) => { const d = kat(o.c, dir) * R / o.r; if (d < o.zasieg + polO * R / o.r) O.wpisz(x, y, nr, d / o.zasieg); }));
  return { luki: { dane: tabLuki, w: wT, h: WIERSZE_LUKOW * hL, rzedow: hL, ile: luki.length }, obiekty: { dane: tabObiekty, w: wT, h: 3 * hO, rzedow: hO, ile: obiekty.length }, ktoTrasy: G.gotowe(), ktoObiekt: O.gotowe(true) };
}

export function siec(T, D, t) {
  const { If, Loop, abs, clamp, cos, dot, float, floor, length, max, min, mix, sin, step, vec2, vec3 } = T, R = D.R, { trasy: ST, obiekty: SO } = D.siatki;
  /** Średnia z piksela o boku `p` pasa od `a` do `b` w odległości `d` od osi. Dokładna, więc cienka droga blednie, zamiast znikać. */
  const pokrycie = (d, a, b, p) => clamp(min(d.add(p.mul(0.5)), b).sub(max(d.sub(p.mul(0.5)), a)), 0, p).div(p);
  /** To samo dla rzeczy powtarzanej co `okres` [m]: `x` w metrach, element szeroki `ile` 0…1 okresu. */
  const rytm = (x, okres, ile, p) => { const f = x.div(okres).sub(floor(x.div(okres))).sub(0.5).toVar(), q = p.div(okres).toVar(); return mix(pokrycie(f, float(ile).mul(-0.5), float(ile).mul(0.5), min(q, 1)), float(ile), T.smoothstep(0.35, 1, q)); };

  /** `f({ d [m] ze znakiem, s [m] od początku, doWezla [m] do najbliższego węzła sieci, odcinek [m] między węzłami, klasa, nr, kier, bok, naOsi })` (`naOsi` = 0 za końcem łuku, gdzie rządzi już następny; rzeczy powtarzane wzdłuż trasy robiłyby tam pierścienie) dla każdej trasy w pobliżu, od najdalszej w kolejce do najbliższej. */
  function trasy(m, f) {
    const kom = floor(m.uv.mul(vec2(ST.w, ST.h))).toVar();
    If(D.ktoTrasy(kom.x, kom.y, float(0)).greaterThan(0.5), () => { Loop(ST.ile, ({ i }) => {
      const id = D.ktoTrasy(kom.x, kom.y, float(ST.ile - 1).sub(float(i))).toVar();
      If(id.greaterThan(0.5), () => {
        const naPlasko = w => { const v = D.luk(w, id.sub(1)).toVar(), o = v.xyz.sub(m.dir).mul(R).toVar(); return [vec2(dot(o, m.E), dot(o, m.N)).toVar(), v.w]; };
        const [a, klasa] = naPlasko(0), [b, od] = naPlasko(1), [c, nr] = naPlasko(2), e = b.sub(a).toVar(), g = a.sub(b.mul(2)).add(c).toVar();
        const punkt = u => a.add(e.mul(u.mul(2))).add(g.mul(u.mul(u))), u = float(0).toVar(), naj = float(1e20).toVar();
        for (const x of [0, 0.25, 0.5, 0.75, 1]) { const q = punkt(float(x)).toVar(), dd = dot(q, q).toVar(); If(dd.lessThan(naj), () => { naj.assign(dd); u.assign(x); }); }
        for (let krok = 0; krok < 3; krok++) { const q = punkt(u).toVar(), d1 = e.add(g.mul(u)).mul(2).toVar(); u.assign(clamp(u.sub(dot(q, d1).div(max(dot(d1, d1).add(dot(q, g).mul(2)), 1))), 0, 1)); }
        const q = punkt(u).toVar(), d1 = e.add(g.mul(u)).toVar(); d1.divAssign(max(length(d1), 1));
        const znak = step(0, q.x.mul(d1.y).sub(q.y.mul(d1.x))).mul(2).sub(1), bok = vec2(d1.y.negate(), d1.x).toVar();
        const w = D.luk(3, id.sub(1)).toVar();
        f({ d: length(q).mul(znak).toVar(), doWezla: mix(w.x, w.y, u), odcinek: mix(w.z, w.w, step(0.5, u)), s: od.add(length(c.sub(a)).mul(u)).toVar(), klasa, nr, kier: d1, bok, naOsi: step(abs(dot(q, d1)), 60) });
      });
    }); });
  }

  /** `f({ lok vec2 [m] w osiach obiektu, u, r, rodzaj, losA, losB, dane vec4, slonce(v), naGrunt(v) })` dla każdego obiektu w pobliżu, od dolnego do wierzchniego. */
  function obiekty(m, f) {
    const kom = floor(m.uv.mul(vec2(SO.w, SO.h))).toVar();
    If(D.ktoObiekt(kom.x, kom.y, float(0)).greaterThan(0.5), () => { Loop(SO.ile, ({ i }) => {
      const id = D.ktoObiekt(kom.x, kom.y, float(SO.ile - 1).sub(float(i))).toVar();
      If(id.greaterThan(0.5), () => {
        const o = D.obiekt(0, id.sub(1)).toVar(), v = m.dir.sub(o.xyz).mul(R).toVar(), cl = max(length(o.xz), 0.01).toVar(), E = vec3(o.z, 0, o.x.negate()).div(cl), N = vec3(o.y.mul(o.x).negate(), o.x.mul(o.x).add(o.z.mul(o.z)), o.y.mul(o.z).negate()).div(cl);
        const p = vec2(dot(v, E), dot(v, N)).toVar(), c = D.obiekt(1, id.sub(1)).toVar(), cs = cos(c.y).toVar(), sn = sin(c.y).toVar(), obroc = q => vec2(q.x.mul(cs).add(q.y.mul(sn)), q.y.mul(cs).sub(q.x.mul(sn)));
        f({ lok: obroc(p).toVar(), u: length(p).div(o.w).toVar(), r: o.w, rodzaj: c.x, losA: c.z, losB: c.w, dane: D.obiekt(2, id.sub(1)).toVar(), obroc, naGrunt: q => vec2(q.x.mul(cs).sub(q.y.mul(sn)), q.x.mul(sn).add(q.y.mul(cs))) });
      });
    }); });
  }
  return { pokrycie, rytm, trasy, obiekty };
}
