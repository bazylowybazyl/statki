// City builder — GRANICE SIATKI: pudełko i kula kawałka gruntu jednym przejściem po tablicy położeń. Gotowe funkcje three idą po wierzchołkach trzy razy i przez
// wektor, co przy kawałku miasta (ponad sto tysięcy wierzchołków) brało większość przebudowy gruntu. Czysty JS, bez three i DOM.

/**
 * Granice punktów `pozycje` (x, y, z po kolei): pudełko `mn`, `mx` i kula { `srodek`, `promien` }. Kula jest opisana na pudełku, więc bywa trochę większa niż
 * najciaśniejsza, ale żaden punkt z niej nie wystaje: za mała ucinałaby kawałki gruntu na brzegu kadru. Bez punktów wszystko jest zerem.
 */
export function graniceSiatki(pozycje) {
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i + 2 < pozycje.length; i += 3) {
    const x = pozycje[i], y = pozycje[i + 1], z = pozycje[i + 2];
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
    if (z < z0) z0 = z;
    if (z > z1) z1 = z;
  }
  if (x0 > x1) x0 = y0 = z0 = x1 = y1 = z1 = 0;
  const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
  return { mn: [x0, y0, z0], mx: [x1, y1, z1], srodek: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], promien: Math.sqrt(dx * dx + dy * dy + dz * dz) * 0.500001 };
}
