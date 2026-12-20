// Promień wypieku R01-Arc i R01-Tunel w porty-c.glb z r01-kanal.py.
// R01 z obiema pochylniami jest prosty i zostaje w swojej ramie.
export const PROMIEN_WYPIEKU = Math.hypot(43752 + 5300, (8 * 1698 + 620) / 2);
const ODSUNIECIE = 2060;

// Ta sama faza dla kadłuba GLB i zastępczych brył. Zmiana sektora nie
// przestawia statków, które są już w zasięgu wzroku. Długość całego
// obwodu jest wielokrotnością okresu puli.
export function lukRuchu21(r, czas, pula) {
  const d = r.faza + czas * r.omega;
  return d + Math.round((pula.luk - d) / pula.okres) * pula.okres;
}

// Przed obrotem portu do świata. Rozwijamy współrzędne na metry drogi
// i metry od osi, po czym układamy je na nowym łuku. Normalną przeliczamy
// odwrotnością skali stycznej (także na ukośnych powierzchniach i łukach).
export function dopasujLukTN(geo, cel, zrodlo = PROMIEN_WYPIEKU) {
  if (cel === zrodlo) return;
  const { position: p, normal: n } = geo.attributes;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i) + zrodlo + ODSUNIECIE;
    const dl = Math.sqrt(x * x + y * y), v = dl - zrodlo;
    const a = Math.atan2(x, y) * zrodlo / cel;
    const s = Math.sin(a), c = Math.cos(a);
    p.setXY(i, (cel + v) * s, (cel + v) * c - cel - ODSUNIECIE);
    const nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
    const tx = (nx * y - ny * x) * cel / (zrodlo * (cel + v));
    const ry = (nx * x + ny * y) / dl;
    const sk = 1 / (Math.sqrt(tx * tx + ry * ry + nz * nz) || 1);
    n.setXYZ(i, (tx * c + ry * s) * sk, (ry * c - tx * s) * sk, nz * sk);
  }
  p.needsUpdate = n.needsUpdate = true;
  geo.boundingBox = geo.boundingSphere = null;
}
