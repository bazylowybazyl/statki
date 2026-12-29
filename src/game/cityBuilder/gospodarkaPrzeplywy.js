// City builder — PRZEPŁYWY MIĘDZY CZĘŚCIAMI MIASTA: linie energetyczne i rury (`polaczeniaBudowy.js`) niosą nadwyżkę jednej części sieci dróg
// do drugiej, każda do swojej przepustowości. Czysty JS, bez three, DOM i Math.random.
//
// KOLEJNOŚĆ: każda część najpierw zaspokaja siebie, dopiero nadwyżka płynie dalej (także przez części pośrednie). Najpierw źródła, potem
// magazyny energii, na końcu ładowanie magazynów. Wewnątrz części dalej rządzi `rozdziel` (`gospodarkaMedia.js`): koniec linii jest tam
// źródłem, więc przy braku gasną budynki najdalej od niego.
import { POLACZENIA, dlugoscPolaczenia, koniecPolaczenia } from './polaczeniaBudowy.js';
import { GOSPODARKA } from './gospodarkaLiczby.js';

/** Węzeł źródła bez drogi: numer budynku + tyle (części sieci dróg mają małe numery); wyżej — rozgałęzienia linii. */
const BEZ_DROGI = 1e6, ROZGALEZIENIE = 2e6;
export const wezelBudynku = (kot, i) => (kot[i] ? kot[i].c : BEZ_DROGI + i);

/** Kotwica w punkcie krawędzi `e` sieci `S` (jak `kotwica`, ale dokładnie na tej drodze). */
function kotwicaNaDrodze(S, e, x, y) {
  const K = S.stan.krawedzie[e], A = S.stan.wezly[K.a], B = S.stan.wezly[K.b], dx = B.x - A.x, dy = B.y - A.y, L2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((x - A.x) * dx + (y - A.y) * dy) / L2));
  return { w: -1, l: S.lacze[e], u: S.t0[e] + (S.zgodna[e] ? t : 1 - t) * S.czas[e], c: S.czesc[S.lacza[S.lacze[e]].a] };
}
/**
 * Połączenia miasta w sieci `S`: [{ id, rodzaj, co, ka, kb (kotwice końców przy drodze), odc: [{ a, b (węzły), s0, s1 }], stan }]. Linia podpięta do innej
 * linii dzieli ją w tym miejscu na odcinki, a miejsce podpięcia jest węzłem bez źródeł i odbiorców. Ślepe końce odpadają.
 * `stan`: 'dziala' | 'urwane' (nic nie może nią płynąć) | 'zbedne' (drogi już łączą to, co ona).
 */
export function polaczeniaSieci(stan, S, kot, mapa) {
  const st = { wezly: S.stan.wezly, krawedzie: S.stan.krawedzie, budowle: stan.budowle || [], polaczenia: stan.polaczenia || [] };
  const L = st.polaczenia.filter((q) => POLACZENIA[q.rodzaj]), nr = new Map(L.map((q, i) => [q.id, i]));
  // węzły robocze: końce linii i miejsca podpięć; `do` — na co wskazują (część dróg albo źródło bez drogi)
  const rodzic = [], cel = [], nowy = () => { rodzic.push(rodzic.length); cel.push(-1); return rodzic.length - 1; }, kor = (i) => { while (rodzic[i] !== i) i = rodzic[i]; return i; };
  const lacz = (a, b) => { a = kor(a); b = kor(b); if (a === b) return; rodzic[b] = a; if (cel[a] < 0) cel[a] = cel[b]; };
  const T = L.map((q) => ({ q, dl: dlugoscPolaczenia(q.p), pkt: [], ka: null, kb: null, slepe: [false, false] }));
  for (const t of T) t.pkt.push({ s: 0, w: nowy() }, { s: t.dl, w: nowy() });
  T.forEach((t) => [t.q.p[0], t.q.p[t.q.p.length - 1]].forEach((P, n) => {
    const k = koniecPolaczenia(st, P, t.q.rodzaj, t.q.id), w = t.pkt[n].w;
    if (!k) { t.slepe[n] = true; return; }
    if (k.typ === 'droga') { const o = kotwicaNaDrodze(S, k.e, P[0], P[1]); cel[kor(w)] = o.c; if (n) t.kb = o; else t.ka = o; return; }
    if (k.typ === 'budowla') { const i = mapa.get(k.id); if (i === undefined) { t.slepe[n] = true; return; } cel[kor(w)] = wezelBudynku(kot, i); if (n) t.kb = kot[i]; else t.ka = kot[i]; return; }
    const o = T[nr.get(k.id)], blisko = o.pkt.find((p) => Math.abs(p.s - k.s) < 3);
    if (blisko) lacz(blisko.w, w); else o.pkt.push({ s: k.s, w });
  }));
  // numery węzłów: część dróg, źródło bez drogi albo rozgałęzienie
  const numer = new Map(), wezel = (w) => { const k = kor(w); if (cel[k] >= 0) return cel[k]; if (!numer.has(k)) numer.set(k, ROZGALEZIENIE + numer.size); return numer.get(k); };
  const out = T.map((t) => {
    t.pkt.sort((a, b) => a.s - b.s);
    const odc = [];
    for (let i = 1; i < t.pkt.length; i++) { const a = wezel(t.pkt[i - 1].w), b = wezel(t.pkt[i].w); if (a !== b) odc.push({ a, b, s0: t.pkt[i - 1].s, s1: t.pkt[i].s }); }
    return { id: t.q.id, rodzaj: t.q.rodzaj, co: POLACZENIA[t.q.rodzaj].co, ka: t.ka, kb: t.kb, odc, petla: !odc.length && !t.slepe[0] && !t.slepe[1], stan: 'dziala' };
  });
  // ślepe odnogi odpadają, aż zostaną same odcinki między czymś a czymś
  for (let zmiana = true; zmiana;) {
    zmiana = false;
    const st2 = new Map(); for (const q of out) for (const o of q.odc) for (const w of [o.a, o.b]) { const k = `${q.co}/${w}`; st2.set(k, (st2.get(k) || 0) + 1); }
    for (const q of out) { const n = q.odc.length; q.odc = q.odc.filter((o) => ![o.a, o.b].some((w) => w >= ROZGALEZIENIE && st2.get(`${q.co}/${w}`) < 2)); if (q.odc.length !== n) zmiana = true; }
  }
  for (const q of out) if (!q.odc.length) q.stan = q.petla ? 'zbedne' : 'urwane';
  return out;
}
/** Odcinki równoległe jednego medium jako jeden o sumie przepustowości: [{ a, b, przep, ile, plynie }] (`plynie` > 0 — od a do b). */
export function krawedzieMedium(polaczenia, co) {
  const m = new Map();
  for (const q of polaczenia) {
    if (q.co !== co || q.stan !== 'dziala') continue;
    for (const o of q.odc) {
      const a = Math.min(o.a, o.b), b = Math.max(o.a, o.b), k = `${a}/${b}`;
      let e = m.get(k);
      if (!e) m.set(k, e = { a, b, przep: 0, ile: 0, plynie: 0, waska: false });
      e.przep += POLACZENIA[q.rodzaj].przepustowosc; e.ile++;
    }
  }
  return [...m.values()];
}
/** Najmocniej obciążony odcinek połączenia `q`: { plynie (> 0 — od początku trasy), waska }. */
function obciazenie(G, q) {
  const out = { plynie: 0, waska: false }, K = q.stan === 'dziala' ? G.rozdzial[q.co].krawedzie : [];
  for (const o of q.odc) {
    const a = Math.min(o.a, o.b), b = Math.max(o.a, o.b), k = K.find((e) => e.a === a && e.b === b);
    if (!k) continue;
    const f = ((o.a === a ? 1 : -1) * k.plynie) / k.ile;
    if (Math.abs(f) > Math.abs(out.plynie)) out.plynie = f;
    out.waska ||= k.waska;
  }
  return out;
}

const E = 1e-6;
/** Przesyła nadwyżkę `ma[węzeł]` do potrzeb `chce[węzeł]` najkrótszymi drogami, aż się skończy nadwyżka, potrzeba albo miejsce. */
function przeslij(K, sas, ma, chce, netto) {
  const n = ma.length, skad = new Int32Array(n), kol = new Int32Array(n);
  for (;;) {
    skad.fill(-2);
    let g = 0, h = 0, cel = -1;
    for (let i = 0; i < n; i++) if (ma[i] > E) { skad[i] = -1; kol[h++] = i; }
    while (g < h && cel < 0) {
      const u = kol[g++];
      for (const e of sas[u]) {
        const k = K[e], doB = k.i === u, v = doB ? k.j : k.i;
        if (skad[v] !== -2 || k.przep - (doB ? k.plynie : -k.plynie) <= E) continue;
        skad[v] = e; kol[h++] = v;
        if (chce[v] > E) { cel = v; break; }
      }
    }
    if (cel < 0) return;
    let ile = chce[cel], v = cel;
    while (skad[v] >= 0) { const k = K[skad[v]], doB = k.j === v; ile = Math.min(ile, k.przep - (doB ? k.plynie : -k.plynie)); v = doB ? k.i : k.j; }
    ile = Math.min(ile, ma[v]); ma[v] -= ile; netto[v] -= ile; chce[cel] -= ile; netto[cel] += ile;
    for (v = cel; skad[v] >= 0;) { const k = K[skad[v]], doB = k.j === v; k.plynie += doB ? ile : -ile; v = doB ? k.i : k.j; }
  }
}
/**
 * PRZEPŁYWY: `wezly` — Map(węzeł → { moc, mag (ile oddadzą magazyny), popyt, miejsce (ile przyjmą) }), `krawedzie` — `krawedzieMedium`.
 * Zapisuje w węźle `netto` (ile przyszło, ujemne — wyszło), `brakuje` (czego nie dało się dowieźć) i `grupa` (połączone węzły), a w krawędzi
 * `plynie` i `waska` — jest pełna, choć po drugiej stronie brakuje, a gdzie indziej zostało.
 */
export function policzPrzeplywy(wezly, krawedzie) {
  const klucze = [...wezly.keys()], nr = new Map(klucze.map((k, i) => [k, i])), W = [...wezly.values()], n = W.length;
  const K = krawedzie.filter((k) => nr.has(k.a) && nr.has(k.b)), sas = Array.from({ length: n }, () => []);
  K.forEach((k, e) => { k.i = nr.get(k.a); k.j = nr.get(k.b); k.plynie = 0; k.waska = false; sas[k.i].push(e); sas[k.j].push(e); });
  const ma = W.map((w) => Math.max(0, w.moc - w.popyt)), chce = W.map((w) => Math.max(0, w.popyt - w.moc)), netto = new Float64Array(n);
  przeslij(K, sas, ma, chce, netto);
  const mag = W.map((w, i) => { const u = Math.min(w.mag, chce[i]); chce[i] -= u; return w.mag - u; });
  przeslij(K, sas, mag, chce, netto);
  const miejsce = W.map((w, i) => { if (chce[i] > E) return 0; const u = Math.min(ma[i], w.miejsce); ma[i] -= u; return w.miejsce - u; });
  przeslij(K, sas, ma, miejsce, netto);
  // grupy połączonych węzłów i wąskie gardła
  const grupa = new Int32Array(n).fill(-1), zostalo = [];
  for (let s = 0; s < n; s++) {
    if (grupa[s] >= 0) continue;
    const g = zostalo.length, st = [s]; grupa[s] = g; let z = 0;
    while (st.length) { const u = st.pop(); z += ma[u] + mag[u]; for (const e of sas[u]) { const v = K[e].i === u ? K[e].j : K[e].i; if (grupa[v] < 0) { grupa[v] = g; st.push(v); } } }
    zostalo.push(z);
  }
  W.forEach((w, i) => { w.netto = netto[i]; w.brakuje = chce[i]; w.grupa = grupa[i]; w.zostaloWGrupie = zostalo[grupa[i]]; });
  // gardło: z węzłów z brakiem idziemy wstecz po krawędziach z wolnym miejscem; pełna krawędź na brzegu tego obszaru dusi przepływ
  const obszar = new Uint8Array(n), st = [];
  for (let i = 0; i < n; i++) if (chce[i] > 1 && zostalo[grupa[i]] > 1) { obszar[i] = 1; st.push(i); }
  while (st.length) { const v = st.pop(); for (const e of sas[v]) { const k = K[e], doV = k.j === v, u = doV ? k.i : k.j; if (!obszar[u] && k.przep - (doV ? k.plynie : -k.plynie) > E) { obszar[u] = 1; st.push(u); } } }
  for (const k of K) if (obszar[k.i] !== obszar[k.j] && k.przep - Math.abs(k.plynie) <= 1) k.waska = true;
}

// ------------------------------------------------------------------------------------------------ co mówimy graczowi

const STRONY = ['wschodnia', 'północno-wschodnia', 'północna', 'północno-zachodnia', 'zachodnia', 'południowo-zachodnia', 'południowa', 'południowo-wschodnia'];
/** Osobne dzielnice (części sieci dróg poza tą z cytadelą): Map(c → { c, strona, n, bez: { prad, woda } }) — budynki i ile z nich nie ma medium. */
function dzielnice(G) {
  const m = new Map(), cyt = G.B[0];
  for (let i = 1; i < G.B.length; i++) {
    const b = G.B[i], k = G.kot[i];
    if (!b || b.plac || !k || k.c === G.siec.glowna) continue;
    let d = m.get(k.c);
    if (!d) m.set(k.c, d = { c: k.c, x: 0, y: 0, n: 0, bez: { prad: 0, woda: 0 } });
    d.x += b.x - cyt.x; d.y += b.y - cyt.y; d.n++;
    if (!b.prad) d.bez.prad++;
    if (!b.woda) d.bez.woda++;
  }
  for (const d of m.values()) d.strona = STRONY[((Math.round((Math.atan2(d.y, d.x) * 4) / Math.PI) % 8) + 8) % 8];
  return m;
}
const zrodlaCzesci = (Q) => Q.stale + Q.slonce > 0;
/**
 * Dlaczego w części `c` brakuje medium `co`: 'osobno' — żadne źródło nie jest z nią połączone, 'stacja' — jest własne źródło wody, ale bez prądu,
 * 'waska' — źródeł starczy, za słabe jest połączenie, 'malo' — za mało w całym połączonym mieście; null — nie brakuje.
 */
export function powodCzesci(G, c, co) {
  const C = G.rozdzial[co].czesci, Q = C.get(c);
  let sa = false;
  if (Q) for (const q of C.values()) if ((q === Q || (Q.grupa >= 0 && q.grupa === Q.grupa)) && zrodlaCzesci(q)) sa = true;
  if (!sa) return co === 'woda' && G.B.some((b, i) => b && G.kot[i]?.c === c && b.typ === 'usluga' && GOSPODARKA.budowle[b.kl].daje.woda > 0 && !b.prad) ? 'stacja' : 'osobno';
  if (!Q.brak && Q.brakuje <= 1) return null;
  return Q.brakuje > 1 && Q.zostaloWGrupie > 1 ? 'waska' : 'malo';
}
const CO = { prad: ['prądu', 'linię energetyczną', 'własną elektrownię, wiatrak albo farmę słoneczną'], woda: ['wody', 'rury', 'stację mediów'] };
/** Zdanie do karty budynku `i`, któremu brakuje medium `co`. */
export function opisBraku(G, i, co) {
  const [czego, polacz, wlasne] = CO[co], k = G.kot[i], jest = `Nie ma ${czego}, bo `;
  if (!k) return `${jest}przy budynku nie ma drogi.`;
  switch (powodCzesci(G, k.c, co)) {
    case 'osobno': return `${jest}ta część miasta nie jest połączona. Pociągnij ${polacz} albo postaw tu ${wlasne}.`;
    case 'stacja': return `${jest}stacja mediów stoi bez prądu.`;
    case 'waska': return `${jest}${co === 'prad' ? 'linia energetyczna do tej dzielnicy jest za słaba, dołóż drugą' : 'rury do tej dzielnicy są za wąskie, dołóż drugie'}.`;
    default: return `${jest}w mieście jest ${co === 'prad' ? 'go' : 'jej'} za mało.`;
  }
}
/** Ile medium `co` ma i potrzebuje miasto przy cytadeli razem z tym, co jest z nim połączone: { moc, zuzycie }. */
export function bilansMiasta(G, co) {
  const { czesci: C } = G.rozdzial[co], g = C.get(G.siec.glowna), pr = co === 'prad' ? G.pora : null, out = { moc: 0, zuzycie: 0 };
  for (const Q of C.values()) if (Q === g || (g && g.grupa >= 0 && Q.grupa === g.grupa)) { out.moc += Q.moc + Q.mag; for (const k in Q.zuzycie) out.zuzycie += Q.zuzycie[k] * (pr ? pr[k] : 1); }
  return out;
}
/** Uwagi do panelu o osobnych dzielnicach i ile budynków już opisują: { uwagi, prad, woda }. */
export function uwagiPolaczen(G) {
  const out = { uwagi: [], prad: 0, woda: 0 };
  if (!G.siec || !(G.prad.bez || G.woda.bez)) return out;
  for (const d of dzielnice(G).values()) {
    const p = d.bez.prad ? powodCzesci(G, d.c, 'prad') : null, w = d.bez.woda ? powodCzesci(G, d.c, 'woda') : null, nazwa = `${d.strona[0].toUpperCase()}${d.strona.slice(1)} dzielnica`, gdzie = `${d.strona.replace(/a$/, 'ej')} dzielnicy`;
    const osobno = [p === 'osobno' ? 'prad' : null, w === 'osobno' ? 'woda' : null].filter(Boolean);
    if (osobno.length) out.uwagi.push(`${nazwa} nie ma ${osobno.map((c) => CO[c][0]).join(' ani ')}, bo nie jest połączona z miastem. Pociągnij ${osobno.map((c) => CO[c][1]).join(' i ')} albo postaw tam własne źródła.`);
    if (p === 'waska') out.uwagi.push(`Linia energetyczna do ${gdzie} jest przeciążona, dołóż drugą.`);
    if (w === 'waska') out.uwagi.push(`Rury do ${gdzie} są za wąskie, dołóż drugie.`);
    if (p && p !== 'malo') out.prad += d.bez.prad;
    if (w && w !== 'malo') out.woda += d.bez.woda;
  }
  return out;
}
/**
 * Widok sieci: [{ id, rodzaj, stan, czynna, przeplyw, przepustowosc, obciazenie 0…1, przeciazona, opis }] — prąd w kW, woda w m³ na dobę.
 * `stan`: 'dziala' | 'urwane' | 'zbedne'. `czynna: false` mają oba ostatnie, a awaria to tylko 'urwane' (przy zbędnym ulice niosą wszystko same).
 */
export function stanPolaczen(G) {
  return G.polaczenia.map((q) => {
    const D = POLACZENIA[q.rodzaj], k = obciazenie(G, q), przeplyw = Math.abs(k.plynie), przeciazona = k.waska, linia = q.rodzaj === 'linia', ile = (v) => (linia ? (v / 1000).toFixed(1).replace('.', ',') : String(Math.round(v)));
    const niesie = `${ile(przeplyw)} z ${ile(D.przepustowosc)} ${linia ? 'MW' : 'm³/dobę'}`;
    return {
      id: q.id, rodzaj: q.rodzaj, stan: q.stan, czynna: q.stan === 'dziala', przeplyw, przepustowosc: D.przepustowosc, obciazenie: przeplyw / D.przepustowosc, przeciazona,
      opis: q.stan === 'urwane' ? 'Koniec nie dotyka ulicy ani źródła, nic nie płynie.' : q.stan === 'zbedne' ? 'Ulice już łączą oba końce, można usunąć.' : przeciazona ? `Pełne obciążenie, ${niesie}. Dołóż ${linia ? 'drugą linię' : 'drugie rury'}.` : `Niesie ${niesie}.`
    };
  });
}
/** Zdanie przy malowaniu strefy w (x, y), gdy tamta ulica nie ma połączenia z cytadelą; null — wszystko w porządku. `kotwica` — z `gospodarkaDojazdy.js`. */
export function zapowiedzStrefyW(G, k) {
  if (!G.siec || !k || k.c === G.siec.glowna) return null;
  const bez = ['prad', 'woda'].filter((co) => { const C = G.rozdzial[co].czesci, Q = C.get(k.c); return !Q || ![...C.values()].some((q) => (q === Q || (Q.grupa >= 0 && q.grupa === Q.grupa)) && zrodlaCzesci(q)); });
  const osobno = 'Ta ulica nie jest połączona z cytadelą.', zycie = 'Praca i sklepy też muszą być na miejscu.';
  return bez.length ? `${osobno} Brakuje ${bez.map((c) => CO[c][0]).join(' i ')}: pociągnij ${bez.map((c) => CO[c][1]).join(' i ')} albo postaw tu własne źródła. ${zycie}` : `${osobno} ${zycie}`;
}
/**
 * WIDOK SIECI medium `co` ('prad' | 'woda'): { czesci: [{ nr, moc (własne źródła), netto (z linii), zuzycie, stan: 'jest' | 'malo' | 'brak' }], droga: Int32Array
 * krawędź → nr części albo −1, polaczenia: [{ id, stan, plynie (> 0 — od początku trasy), przepustowosc, waska }], zrodla: [{ id, x, y, moc }] }. Do odczytu
 * przy otwartym widoku, nie co klatkę. `moc` i `zuzycie` budynku — z `gospodarkaMedia.js`.
 */
export function siecMediowW(G, co, mocBudynku, zuzycieBudynku) {
  const S = G.siec, zrodla = [], czesci = new Map(), out = { czesci: [], droga: new Int32Array(0), polaczenia: [], zrodla };
  if (!S) return out;
  out.droga = Int32Array.from(S.stan.krawedzie, (_, e) => (S.lacze[e] >= 0 ? S.czesc[S.lacza[S.lacze[e]].a] : -1));
  for (const c of out.droga) if (c >= 0 && !czesci.has(c)) czesci.set(c, { nr: c, moc: 0, netto: G.rozdzial[co].czesci.get(c)?.netto || 0, zuzycie: 0, stan: 'jest' });
  for (let i = 0; i < G.B.length; i++) {
    const b = G.B[i];
    if (!b || b.plac) continue;
    const c = G.kot[i] ? czesci.get(G.kot[i].c) : null, moc = mocBudynku(b, co, G.pora);
    if (moc > 0) zrodla.push({ id: b.id, x: b.x, y: b.y, moc });
    if (c) { c.moc += moc; c.zuzycie += zuzycieBudynku(b, co, G.pora); }
  }
  for (const c of czesci.values()) { const p = powodCzesci(G, c.nr, co); c.stan = !p ? 'jest' : p === 'osobno' || p === 'stacja' ? 'brak' : 'malo'; }
  out.czesci = [...czesci.values()];
  out.polaczenia = G.polaczenia.filter((q) => q.co === co).map((q) => { const k = obciazenie(G, q); return { id: q.id, stan: q.stan, plynie: k.plynie, przepustowosc: POLACZENIA[q.rodzaj].przepustowosc, waska: k.waska }; });
  return out;
}
