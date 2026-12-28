// ŚWIATŁO MIASTA: uproszczone modele budynków z geometrii partii strony budowy (`budynki3D.js`), liczone w tle.
// Budowle tn-1 mają role w wierzchołkach. Kupiony generator (`lz-`, `ccg-`) trzyma światła w teksturze, więc jego źródła są policzone
// wcześniej: `swiatloMiastaTekstury.json` (narzędzie `scripts/miasto/swiatla-z-tekstur.mjs`).
/** Kopia tablic geometrii: układ `upakuj` z `budowleTn.js` (7 liczb na wierzchołek: uv, rola, id, par). */
function tablice(geo) {
  const r = geo.getAttribute('_rola'), pos = Float32Array.from(geo.getAttribute('position').array);
  const idx = geo.index ? Uint32Array.from(geo.index.array) : Uint32Array.from({ length: pos.length / 3 }, (_, k) => k);
  return { pos, idx, ...(r ? { fl: Float32Array.from(r.data.array), kol: Uint8Array.from(geo.getAttribute('color').array) } : {}) };
}
/** `dla(partia)` → model albo null, gdy jeszcze się liczy; wtedy po policzeniu przychodzi `gotowy(nazwa)`. */
export function modeleSwiatla({ gotowy, blad = console.error }) {
  const modele = new Map(), wToku = new Set(), czasy = { modeli: 0, ms: 0, najdluzej: 0 };
  let tekstury = null, wczytane = null, w = null;
  // Worker i plik dopiero przy pierwszym budynku: lądowanie bez miasta ich nie potrzebuje.
  function przygotuj() {
    wczytane = fetch(new URL('./swiatloMiastaTekstury.json', import.meta.url)).then((r) => r.json()).then((t) => { tekstury = t; }, (e) => { tekstury = {}; blad('Światło miasta: brak źródeł generatora.', e); });
    w = new Worker(new URL('./swiatloMiastaModele.worker.js', import.meta.url), { type: 'module' });
    w.onerror = (e) => blad('Światło miasta: ' + e.message);
    w.onmessage = ({ data: { nazwa, m, ms } }) => { modele.set(nazwa, m); wToku.delete(nazwa); czasy.modeli++; czasy.ms += ms; czasy.najdluzej = Math.max(czasy.najdluzej, ms); gotowy(nazwa); };
  }
  const zlec = (P) => {
    const bryla = tablice(P.geo), swiatlo = bryla.fl ? tablice(P.bliska?.geo ?? P.geo) : null;
    w.postMessage({ nazwa: P.nazwa, bryla, swiatlo, gotowe: tekstury[P.nazwa] ?? null }, [bryla, swiatlo].filter(Boolean).flatMap((t) => Object.values(t).map((a) => a.buffer)));
  };
  return {
    czasy, get wToku() { return wToku.size; },
    dla(P) {
      const m = modele.get(P.nazwa);
      if (m) return m;
      if (!wToku.has(P.nazwa)) { wToku.add(P.nazwa); if (!w) przygotuj(); if (tekstury) zlec(P); else wczytane.then(() => zlec(P)); }
      return null;
    }
  };
}
