// City builder — WIDOK SIECI prądu i wody: co pokazać graczowi, gdy otworzy Usługi → Prąd albo Woda. Czysty JS, bez three, DOM i Math.random.
//
// Pytania gracza: skąd płynie, dokąd dociera, co jest odcięte, gdzie jest za mało. Liczby liczy gospodarka (`gospodarkaMedia.js`,
// `gospodarkaPrzeplywy.js`), tu powstaje z nich rysunek:
//  - NITKA: odcinek ulicy albo połączenia ze stanem 'jest' | 'malo' (źródła są, ale nie starcza) | 'brak' (część bez źródła) i drogą od
//    najbliższego źródła na obu końcach. Obraz puszcza po niej falę, więc widać kierunek. Ulica zasilana z dwóch stron pęka tam, gdzie fale się spotykają.
//  - ZNAK: źródło (moc) albo budynek bez prądu czy wody.
import { koniecPolaczenia } from './polaczeniaBudowy.js';
import { siecMediow } from './gospodarkaBudowy.js';
import { polSzerokosci } from './katalogBudowy.js';

const CO = { prad: { rodzaj: 'linia', nazwa: 'Prąd', czego: 'prądu' }, woda: { rodzaj: 'rury', nazwa: 'Woda', czego: 'wody' } };
const odl = (ax, ay, bx, by) => Math.sqrt((ax - bx) ** 2 + (ay - by) ** 2);

/** Najbliższa krawędź punktu: { e, t } albo null (dalej niż `zasieg` od osi). */
function przyKrawedzi(stan, x, y, zasieg = 260) {
  let naj = null, dn = zasieg;
  stan.krawedzie.forEach((k, e) => {
    const A = stan.wezly[k.a], B = stan.wezly[k.b], dx = B.x - A.x, dy = B.y - A.y, t = Math.max(0, Math.min(1, ((x - A.x) * dx + (y - A.y) * dy) / (dx * dx + dy * dy || 1))), d = odl(x, y, A.x + dx * t, A.y + dy * t);
    if (d < dn) { dn = d; naj = { e, t }; }
  });
  return naj;
}

/** Droga od najbliższego źródła do każdego węzła [m]; końce połączeń i źródła są węzłami dodatkowymi (od `stan.wezly.length`). */
function odlegloscOdZrodel(stan, zrodla, laczniki) {
  const n0 = stan.wezly.length, sas = Array.from({ length: n0 }, () => []), D = new Float64Array(n0 + zrodla.length + laczniki.length * 2 + 1).fill(Infinity);
  const lacz = (a, b, d) => { sas[a].push(b, d); sas[b].push(a, d); };
  const nowy = (k) => { const nr = sas.push([]) - 1; if (k) { const q = stan.krawedzie[k.e], A = stan.wezly[q.a], B = stan.wezly[q.b], L = odl(A.x, A.y, B.x, B.y); lacz(nr, q.a, L * k.t); lacz(nr, q.b, L * (1 - k.t)); } return nr; };
  for (const k of stan.krawedzie) { const A = stan.wezly[k.a], B = stan.wezly[k.b]; lacz(k.a, k.b, odl(A.x, A.y, B.x, B.y)); }
  let brama = -1; stan.wezly.forEach((w, i) => { if (!w.brama) return; if (brama >= 0) lacz(brama, i, 0); else brama = i; });
  const kol = [], budowla = new Map();
  for (const z of zrodla) { const nr = z.cytadela && brama >= 0 ? brama : nowy(przyKrawedzi(stan, z.x, z.y)); budowla.set(z.id, nr); D[nr] = 0; kol.push(nr); }
  const wpiecia = [], konce = laczniki.map((q) => [q.p[0], q.p[q.p.length - 1]].map((P) => {
    const k = koniecPolaczenia(stan, P, q.rodzaj, q.id);
    if (!k) return nowy(null);
    if (k.typ === 'polaczenie') { const w = nowy(null); wpiecia.push([w, k]); return w; }
    return k.typ === 'budowla' && budowla.has(k.id) ? budowla.get(k.id) : nowy(przyKrawedzi(stan, P[0], P[1]));
  }));
  laczniki.forEach((q, i) => { if (q.czynna) lacz(konce[i][0], konce[i][1], q.L); });
  // odnoga od linii: jej koniec leży `s` metrów od początku tamtej
  for (const [w, k] of wpiecia) { const i = laczniki.findIndex((q) => q.id === k.id); if (i >= 0 && laczniki[i].czynna) { lacz(w, konce[i][0], k.s); lacz(w, konce[i][1], Math.max(0, laczniki[i].L - k.s)); } }
  // zwykła kolejka z poprawkami: węzłów jest kilkaset, a widok liczy się tylko po zmianie sieci
  for (let h = 0; h < kol.length; h++) { const u = kol[h], s = sas[u]; for (let i = 0; i < s.length; i += 2) if (D[u] + s[i + 1] < D[s[i]] - 1e-6) { D[s[i]] = D[u] + s[i + 1]; kol.push(s[i]); } }
  return { D, konce };
}

/**
 * Rysunek sieci medium `co` ('prad' | 'woda'): { nitki: [{ p: [[x, y], …], pol, stan, d0, d1, id? }], znaki: [{ x, y, typ: 'zrodlo' | 'brak', id }], opis,
 * podpis }. `d0`, `d1` — droga od źródła na końcach (Infinity — nic nie dopływa); `podpis` zmienia się razem z rysunkiem.
 */
export function widokSieci(G, stan, co) {
  const K = CO[co], S = G.siec, nitki = [], znaki = [], zrodla = [];
  if (!K || !S || !G.rozdzial) return { nitki, znaki, opis: '', podpis: '' };
  const M = siecMediow(G, co), moce = new Set(M.zrodla.map((q) => q.id)), czesc = new Map(M.czesci.map((c) => [c.nr, c.stan])), plynie = new Map(M.polaczenia.map((q) => [q.id, q]));
  let bez = 0;
  G.B.forEach((b, i) => {
    if (!b || b.plac) return;
    if (moce.has(b.id)) { zrodla.push({ id: b.id, x: b.x, y: b.y, cytadela: i === 0 }); znaki.push({ x: b.x, y: b.y, typ: 'zrodlo', id: b.id }); } else if (i > 0 && !b[co]) { bez++; znaki.push({ x: b.x, y: b.y, typ: 'brak', id: b.id }); }
  });
  const lista = (stan.polaczenia || []).filter((q) => q.rodzaj === K.rodzaj).map((q) => {
    let L = 0; for (let i = 1; i < q.p.length; i++) L += odl(...q.p[i - 1], ...q.p[i]);
    const m = plynie.get(q.id); return { id: q.id, rodzaj: q.rodzaj, p: q.p, L, czynna: m?.stan === 'dziala', zbedna: m?.stan === 'zbedne', plynie: m?.plynie || 0, waska: !!m?.waska };
  });
  const st = { ...S.stan, budowle: stan.budowle || [], polaczenia: stan.polaczenia || [] }, { D, konce } = odlegloscOdZrodel(st, zrodla, lista);
  st.krawedzie.forEach((k, e) => {
    const A = st.wezly[k.a], B = st.wezly[k.b], L = odl(A.x, A.y, B.x, B.y), s = czesc.get(M.droga[e]) || 'brak', pol = Math.max(2.4, polSzerokosci(k.klasa) * 0.36), P = [A.x, A.y], Q = [B.x, B.y];
    if (L < 0.5) return;
    const a = s === 'brak' ? Infinity : D[k.a], b = s === 'brak' ? Infinity : D[k.b], t = Number.isFinite(a) && Number.isFinite(b) ? (L + b - a) / 2 : -1;
    if (t > 1 && t < L - 1) { const M = [A.x + (B.x - A.x) * (t / L), A.y + (B.y - A.y) * (t / L)]; nitki.push({ p: [P, M], pol, stan: s, d0: a, d1: a + t }, { p: [Q, M], pol, stan: s, d0: b, d1: a + t }); } else nitki.push({ p: [P, Q], pol, stan: s, d0: a, d1: b });
  });
  lista.forEach((q, i) => {
    if (q.zbedna) {      // ulice łączą już oba końce: nic nią nie płynie, ale nic się nie zepsuło
      const [a, b] = konce[i].map((w) => D[w]), sucha = !Number.isFinite(a) || !Number.isFinite(b); nitki.push({ id: q.id, p: q.p, pol: 3.2, stan: sucha ? 'brak' : 'jest', d0: sucha ? Infinity : a, d1: sucha ? Infinity : a });
      return;
    }
    // kierunek z prawdziwego przepływu; bez przepływu fala idzie od bliższego źródła
    const wprzod = Math.abs(q.plynie) > 1e-6 ? q.plynie > 0 : D[konce[i][0]] <= D[konce[i][1]], od = q.czynna ? Math.min(D[konce[i][0]], D[konce[i][1]]) : Infinity;
    nitki.push({ id: q.id, p: q.p, pol: 3.2, stan: !q.czynna ? 'brak' : q.waska ? 'malo' : 'jest', d0: wprzod ? od : od + q.L, d1: wprzod ? od + q.L : od });
  });
  const R = G[co], ile = (v) => (co === 'prad' ? `${(v / 1000).toFixed(1).replace('.', ',')}` : `${Math.round(v)}`), jedn = co === 'prad' ? 'MW' : 'm³ na dobę';
  const opis = `${K.nazwa}: zużycie ${ile(R.zuzycie)} z ${ile(R.moc)} ${jedn}. ${bez ? `Budynki bez ${K.czego}: ${bez}.` : `Każdy budynek ma ${co === 'prad' ? 'prąd' : 'wodę'}.`}`;
  const podpis = nitki.map((q) => `${q.p[0]};${q.p[q.p.length - 1]};${q.stan[0]};${Math.round(Math.min(q.d0, 1e7))};${Math.round(Math.min(q.d1, 1e7))}`).join('|') + znaki.map((q) => q.typ[0] + q.id).join();
  return { nitki, znaki, opis, podpis };
}
