// HUTA TERRA NOVY — symulacja nabrzeża w wątku roboczym i format migawki.
//
// Ten sam gospodarz działa w workerze i na wątku strony (`utworzGospodarza(post)`, ?worker=0). Migawka to jeden bufor
// o stałym układzie, przekazywany stronie na własność i zwracany wiadomością `zwrot`; pula czterech buforów jest też
// hamulcem — karta w tle nie odbiera, więc symulacja stoi.
//
// Do gospodarza: { typ: 'start', rudy, seed, zapas, od, slonce: [x, y, z], tempo, zywo }   { typ: 'tempo', v }   { typ: 'zywo', v }
//   { typ: 'naprzod', id, s } — policz `s` sekund od razu, bez migawek po drodze (zrzuty)      { typ: 'zwrot', buf }
// Od gospodarza: { typ: 'gotowe', wzor, uklad }   { typ: 'migawka', buf }   { typ: 'naprzodZrobione', id }
import { KROK, REK, REC_WORDS, STAN, utworzNabrzeze } from './nabrzeze.js';
import { ZASIEK } from './uklad.js';

const N = ZASIEK.nx * ZASIEK.nz;
/** Najwięcej ruchomych ziaren jednego stanowiska w migawce. */
export const RUCHOMYCH = 9216 + 6000 + 5760;
export const UKLAD = (() => {
  let o = 0;
  const u = {}, poz = (b) => { const p = o; o += (b + 7) & ~7; return p; };
  u.stan = poz(STAN.rozmiar * 8); u.ile = poz(16 * 4);
  u.st = [0, 1].map(() => ({ ruch: poz(RUCHOMYCH * REK * 4), kol: poz(N * 4), rek: poz(N * REC_WORDS * 4), zd: poz(256 * 5 * 4) }));
  u.bajtow = o;
  return u;
})();
/** Widoki migawki. `ile`: na stanowisko (od 4 · nr): ruchome, zmienione kolumny (−1 = wszystkie), zdarzenia. */
export function widoki(buf) {
  return {
    buf, stan: new Float64Array(buf, UKLAD.stan, STAN.rozmiar), ile: new Int32Array(buf, UKLAD.ile, 16),
    st: UKLAD.st.map((s) => ({
      ruch: new Float32Array(buf, s.ruch, RUCHOMYCH * REK), kol: new Int32Array(buf, s.kol, N), rek: new Uint32Array(buf, s.rek, N * REC_WORDS),
      rekF: new Float32Array(buf, s.rek, N * REC_WORDS), zd: new Float32Array(buf, s.zd, 256 * 5)
    }))
  };
}

export function utworzGospodarza(post) {
  let nab = null, tempo = 1, zywo = false, nast = 0, zegar = null, srednia = 0;
  const pula = [];
  const teraz = () => performance.now();
  function migawka(ms) {
    const w = widoki(pula.pop());
    nab.zapiszStan(w.stan);
    srednia += (ms - srednia) * 0.05; w.stan[STAN.krokMs] = srednia;
    nab.st.forEach((s, i) => {
      const o = i * 4, v = w.st[i];
      w.ile[o] = s.zapiszRuchome(v.ruch, 0);
      const k = s.krata.flushRender();
      w.ile[o + 1] = k;
      if (k < 0) v.rek.set(s.krata.rec);
      else for (let q = 0; q < k; q++) {
        const c = s.krata.packList[q]; v.kol[q] = c;
        for (let j = 0; j < REC_WORDS; j++) v.rek[q * REC_WORDS + j] = s.krata.rec[c * REC_WORDS + j];
      }
      w.ile[o + 2] = s.zdarzenia.n; v.zd.set(s.zdarzenia.buf.subarray(0, s.zdarzenia.n * 5)); s.zdarzenia.n = 0;
    });
    post({ typ: 'migawka', buf: w.buf }, [w.buf]);
  }
  function takt() {
    zegar = null;
    if (!zywo || !nab || !(tempo > 0)) return;
    const t = teraz(), okres = 1000 * KROK / tempo;
    if (nast < t - 120) nast = t;
    while (nast <= t && pula.length) { const a = teraz(); nab.krok(); migawka(teraz() - a); nast += okres; }
    if (!pula.length) nast = Math.max(nast, teraz());
    zegar = setTimeout(takt, Math.max(0, Math.min(8, nast - teraz())));
  }
  const rusz = () => { if (zegar === null && zywo) { nast = teraz(); zegar = setTimeout(takt, 0); } };
  function obsluz(m) {
    if (m.typ === 'start') {
      nab = utworzNabrzeze({ rudy: m.rudy, seed: m.seed, zapas: m.zapas, start: m.od });
      if (m.slonce) nab.st.forEach((s, i) => { const z = i ? -1 : 1; s.krata.setSun(m.slonce[0] * z, m.slonce[2], -m.slonce[1] * z); });
      pula.length = 0; for (let i = 0; i < 4; i++) pula.push(new ArrayBuffer(UKLAD.bajtow));
      tempo = m.tempo ?? 1; zywo = !!m.zywo;
      post({ typ: 'gotowe', wzor: nab.wzor });
      migawka(0); rusz();
    } else if (m.typ === 'tempo') { tempo = m.v; rusz(); }
    else if (m.typ === 'zywo') { zywo = !!m.v; rusz(); }
    else if (m.typ === 'zwrot') pula.push(m.buf);
    else if (m.typ === 'naprzod') {
      const n = Math.max(1, Math.round(m.s / KROK));
      for (let k = 0; k < n; k++) nab.krok();
      const wyslij = () => { if (!pula.length) { setTimeout(wyslij, 2); return; } migawka(0); post({ typ: 'naprzodZrobione', id: m.id, czas: nab.czas, bilans: nab.bilans() }); };
      wyslij();
    }
  }
  return { obsluz, get nabrzeze() { return nab; } };
}

if (typeof WorkerGlobalScope !== 'undefined' && globalThis instanceof WorkerGlobalScope) {
  const g = utworzGospodarza((m, t) => globalThis.postMessage(m, t));
  globalThis.onmessage = (e) => g.obsluz(e.data);
}
