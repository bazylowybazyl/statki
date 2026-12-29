// KADR PODRÓŻY DO MIEJSCA W RINGU (moduł czysty): ten sam rig co w kanale (`stepCameraRigRing`), okiem za rufą, więc przy wznoszeniu i zejściu nic się nie
// przełącza. W kanale i pod dachami rządzi dalej zwykłe rozpoznanie miejsca (`rozpoznajRing`), a ten kadr dopełnia je tam, gdzie ono gaśnie, nad dachami.
export function utworzKadrPrzelotu() { return { waga: 0, trwa: false }; }
/** Raz na klatkę: `st` — migawka napędu. */
export function krokKadruPrzelotu(K, st, dt) {
  const p = st?.podroz?.ring;
  K.trwa = !!p && !p.wylot;
  K.waga = K.trwa ? Math.min(1, K.waga + dt / 2.2) : Math.max(0, K.waga - dt / 1.6);
}

/** Po `rozpoznajRing`: dopełnia siłę prowadzenia. `kurs` — dziób okrętu. */
export function dopelnijKadr(r, kurs) {
  const K = r.przelot;
  if (!K || !(K.waga > 0) || r.start) return;
  const t = K.waga, w = Math.max(r.w > .98 && K.trwa ? 1 : 0, t * t * (3 - 2 * t));      // okręt rusza z kanału: kamera już stoi za rufą
  if (w <= r.sila) return;
  if (r.sila < .02) { r.kierunek = kurs - Math.PI / 2; r.ciasno = r.skret = r.sciana = 0; r.strop = 1e5; }
  r.sila = w;
}
