// POZIOM WALKI (moduł czysty rdzenia). Okręty walczą na płasko: burtami, w kadrze 40° i na dysku radaru. Ten poziom nie jest jednak
// jednym miejscem w świecie. Na płaszczyźnie ringu i orbit planet (`sc.zStartu`) stoi, a gdy gracz odleci od niej dalej niż na
// `LOT_3D.granicaZ`, poziomem staje się jego wysokość. Wrogie i własne okręty, myśliwce, radar i kreski wysokości liczą się od niego,
// więc bitwa w pustce wygląda tak samo jak przy ringu.
//
// `sc.zStartu` zostaje stały: od niego liczą się kule planet, trasy i ściany ringu.

export const POZIOM = Object.freeze({
  granica: 1000,        // [j.] do tylu od płaszczyzny ringu poziomem jest ona sama (= `LOT_3D.granicaZ`)
  powrot: 800,          // [j.] i wraca do niej dopiero stąd
  przyRingu: 1500,      // [j.] tak blisko ringu poziomem zostaje jego pokład, choćby gracz wleciał wysoko między wieże
  tempo: 150,           // [j/s] poziom dochodzi do gracza o tyle szybciej, niż gracz się wznosi
  skok: 20000,          // [j.] dalej nie dochodzi, tylko przeskakuje (podróż, start w innym miejscu)
  spotkanie: 60000      // [j.] okręty tak blisko gracza walczą na jego poziomie, dalsze zostają na swoim
});

export function zerujPoziom(sc) { sc.poziom = sc.zStartu ?? 0; sc._pozaPlaszczyzna = false; }

/** Krok przed AI. Wrak gracza zostawia poziom tam, gdzie był. */
export function krokPoziomu(sc, dt) {
  const g = sc.gracz;
  if (!g || g.zniszczony) return;
  const b = g.model.bodies[0], z0 = sc.zStartu ?? 0, d = Math.abs(b.pos.z - z0);
  sc._pozaPlaszczyzna = d > (sc._pozaPlaszczyzna ? POZIOM.powrot : POZIOM.granica) && !(sc.ring && sc.ring._wPasie(b.pos, POZIOM.przyRingu));
  const cel = sc._pozaPlaszczyzna ? b.pos.z : z0, e = cel - sc.poziom;
  if (e === 0) return;
  const krok = (POZIOM.tempo + Math.abs(b.vel.z)) * dt;
  sc.poziom = Math.abs(e) > POZIOM.skok || Math.abs(e) <= krok ? cel : sc.poziom + Math.sign(e) * krok;
}

/** Poziom, którego trzyma się okręt AI `ok` (rekord `A`): gracza, gdy jest blisko, inaczej ostatni własny. */
export function poziomOkretu(sc, ok, A) {
  const p = ok.model.bodies[0].pos, q = sc.gracz ? sc.gracz.model.bodies[0].pos : null;
  if (q) { const x = p.x - q.x, y = p.y - q.y, z = p.z - q.z; if (x * x + y * y + z * z < POZIOM.spotkanie * POZIOM.spotkanie) return (A.poziom = sc.poziom); }
  if (!(A.poziom === A.poziom)) { const z0 = sc.zStartu ?? 0; A.poziom = Math.abs(p.z - z0) <= POZIOM.granica ? z0 : p.z; }
  return A.poziom;
}
