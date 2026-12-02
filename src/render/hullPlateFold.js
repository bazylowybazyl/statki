// Siedem bitów ubytku HP poszycia w bajcie łaty migawki. Obie ścieżki obrazu
// używają tej samej rozdzielczości. Pełna łata polowa (85% HP) leży płasko.
export function plateWearByte(hp, cap) {
  return cap > 0 && hp < cap ? Math.min(127, Math.round((1 - hp / cap) * 127)) : 0;
}

// Utrata oparcia liczy się tylko przy rzeczywistej ranie. Pierwotny brzeg
// sprite'a nie ma tam belek i sam z siebie nigdy się nie podwija.
export function plateFoldAmount(body, i) {
  const s = body.nodeStore;
  const wear = s.plateWear ? s.plateWear[i] : plateWearByte(s.hp?.[i], s.maxHp?.[i]);
  const loss = Math.max(0, (wear - 20) / 107);
  // Zgniot przy taranowaniu może odkształcić poszycie jeszcze przy pełnym HP.
  const offset = Math.max(Math.abs(s.x[i] - s.ox[i]), Math.abs(s.y[i] - s.oy[i]));
  const buckle = Math.min(0.52, Math.max(0, offset / body.cellSize - 0.08) * 0.7);
  let fold = Math.max(buckle, loss * loss * (3 - 2 * loss));
  if (body.beamStore && s.adjStart && (body.activeNodes < s.count || body.hasBrokenBeams || body.liveBeams < body.beamStore.count)) {
    const e = body.beamStore;
    let lost = 0;
    for (let q = s.adjStart[i]; q < s.adjStart[i + 1]; q++) {
      const b = s.adj[q];
      if (!e.broken[b]) continue;
      const j = e.a[b] === i ? e.b[b] : e.a[b];
      if (Math.abs(s.ix[j] - s.ix[i]) <= 1 && Math.abs(s.iy[j] - s.iy[i]) <= 1) lost++;
    }
    fold = Math.max(fold, Math.min(0.78, lost * 0.18));
  }
  return fold;
}

// Stabilny kierunek wolnej krawędzi w kratownicy, także po podziale na wraki.
export function plateFoldDirection(ix, iy) {
  return (ix + iy * 3 + ((ix >> 1) ^ (iy >> 1))) & 3;
}
