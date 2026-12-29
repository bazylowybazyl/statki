// City builder — SIATKI DRÓG W BUDOWIE (2026-12-27): dla każdego zadania dronów różnica gruntu „ta droga już stoi” minus
// „jeszcze nie” (`geometriaBudowyDrog`). Liczone od nowa tylko, gdy zmienił się plan wokół drogi, najwyżej jedna siatka na
// klatkę (`licz`) — do tego czasu droga stoi jako wstęga ducha. Czysty JS, bez three i DOM.
import { GEOMETRIA_BUDOWY, geometriaBudowyDrog } from './geometriaBudowyDrog.js';
import { BUDOWA_DROG, stanObrazuDrog, tPolozenia, zmienZadanie } from './budowaDrog.js';
import { polSzerokosci } from './katalogBudowy.js';
import { zW } from './poziomyDrog.js';

const ZAPAS = 90;
/** Okno drogi: ramka osi z zapasem na naroża skrzyżowań i zakończenia. */
export function oknoOsi(p, zapas = ZAPAS) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const q of p) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); }
  return { x0: x0 - zapas, y0: y0 - zapas, x1: x1 + zapas, y1: y1 + zapas };
}
/** Podpis planu w oknie: krawędzie, które go dotykają (klasa, końce, wysokość). */
function podpis(st, o) {
  const out = [];
  for (const k of st.krawedzie) {
    const A = st.wezly[k.a], B = st.wezly[k.b];
    if (Math.max(A.x, B.x) < o.x0 || Math.min(A.x, B.x) > o.x1 || Math.max(A.y, B.y) < o.y0 || Math.min(A.y, B.y) > o.y1) continue;
    out.push(`${k.klasa}|${A.x.toFixed(1)},${A.y.toFixed(1)},${zW(A).toFixed(1)}|${B.x.toFixed(1)},${B.y.toFixed(1)},${zW(B).toFixed(1)}|${A.typ}|${B.typ}`);
  }
  return out.sort().join(';');
}

/** `wysokosc(x, y)` — teren pod miastem (null — płasko). `kawalki(stan, okno)` — płaskie kawałki gruntu planu w oknie, takie same jak w obrazie strony (drogi, dodatki, mosty). */
export function utworzSiatkiBudowy({ kawalki, wysokosc = null }) {
  const siatki = new Map();         // id zadania → { podpis, g }
  const liczby = { policzone: 0, ostatniaMs: 0, maksMs: 0 };
  let brudne = true;                 // jest co sprawdzić

  /** Plan albo lista zadań się zmieniły. */
  function zmiana(zadania) { brudne = true; for (const id of siatki.keys()) if (!zadania.has(id)) siatki.delete(id); }

  /**
   * Jedna brudna siatka (w klatce). `st` — plan, `zadania` — Map id → { kr, p, pol, stare?, rondo? }, `B` — stan budowy.
   * Zwraca true, gdy coś policzono (obraz do przepisania).
   */
  function licz(st, zadania, B) {
    if (!brudne || B.styl === 'dawny') return false;
    const wszystkie = [...zadania.values()];
    let przed = null;
    for (const [id, z] of zadania) {
      const okno = oknoOsi(z.p), po = stanObrazuDrog(st, wszystkie, z);
      przed = przed || stanObrazuDrog(st, wszystkie);
      const kl = `${podpis(przed, okno)}#${podpis(po, okno)}`, S = siatki.get(id);
      if (S && S.podpis === kl) continue;
      const t0 = performance.now(), q = B.zadania.find((r) => r.id === id);
      const stare = przed.krawedzie.filter((k) => !zW(przed.wezly[k.a]) && !zW(przed.wezly[k.b])).map((k) => { const a = przed.wezly[k.a], b = przed.wezly[k.b]; return [a.x, a.y, b.x, b.y, polSzerokosci(k.klasa)]; })
        .filter((d) => Math.max(d[0], d[2]) > okno.x0 && Math.min(d[0], d[2]) < okno.x1 && Math.max(d[1], d[3]) > okno.y0 && Math.min(d[1], d[3]) < okno.y1);
      const g = q ? geometriaBudowyDrog({ po: kawalki(po, okno), przed: kawalki(przed, okno), os: q.os, pol: z.pol, stare, wysokosc, stale: z.rondo ? { ...GEOMETRIA_BUDOWY, zapas: 220 } : GEOMETRIA_BUDOWY }) : null;
      siatki.set(id, { podpis: kl, g });
      if (g) zmienZadanie(B, id, { geometria: g });
      liczby.policzone++; liczby.ostatniaMs = +(performance.now() - t0).toFixed(1); liczby.maksMs = Math.max(liczby.maksMs, liczby.ostatniaMs);
      return true;
    }
    brudne = false;
    return false;
  }

  /** Zadania do obrazu (`duch.ustaw`): łamana, szerokość, barwa, chwile i — gdy policzona — prawdziwa siatka. */
  function doObrazu(zadania, B, c) {
    const out = [];
    for (const [id, z] of zadania) {
      const q = B.zadania.find((r) => r.id === id), S = siatki.get(id);
      out.push({ p: z.p, pol: z.pol, c, tB: q ? (s) => tPolozenia(q, s) : () => Infinity, nowe: B.styl !== 'dawny', skosy: z.skosy || null,
        g: B.styl !== 'dawny' && S ? S.g : null, os: q ? q.os : null, tB0: q ? q.tB : null, v: BUDOWA_DROG.v });
    }
    return out;
  }
  return { zmiana, licz, doObrazu, liczby: () => ({ ...liczby, siatki: siatki.size }) };
}
