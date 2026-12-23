// ============================================================
// JAK DALEKO SIĘGA CIEŃ CIAŁA (moduł czysty). W układzie dużych planet planety są prawdziwej wielkości, a orbity tysiące razy
// ciaśniejsze, więc prawdziwy stożek cienia Ziemi (640 mln m) okrywałby całego Saturna. Cień działa w pełni w okolicy ciała,
// z jego księżycami i pierścieniami, a potem łagodnie gaśnie i kończy się, zanim dosięgnie sąsiedniej planety.
// ============================================================

/** Najmniejsza okolica ciała, dodatek za księżycami i pierścieniami [promienie ciała], część przerwy do sąsiada: pełny cień i koniec. */
export const ZASIEG_CIENIA = Object.freeze({ sam: 1.4, dodatek: 3, pelny: 0.4, koniec: 0.94 });

/**
 * Zasięgi cienia: Map id → [pełny do, zero od] w metrach od środka ciała. `kule` — { id, x, y, R } (Słońce pomijane),
 * `planety` — wiersze mapy układu z `ksiezyce` i `pierscienie` (opcjonalne).
 */
export function zasiegiCienia(kule, planety = []) {
  const Z = ZASIEG_CIENIA, ciala = kule.filter((k) => k.id !== 'sun' && k.R > 0), wiersz = new Map(planety.map((p) => [p.id, p])), rodzic = new Map(), out = new Map();
  for (const p of planety) for (const k of p.ksiezyce ?? []) rodzic.set(k.id, p.id);
  const okolica = (k) => { const p = wiersz.get(k.id); return Math.max(Z.sam * k.R, p?.pierscienie?.dokad ?? 0, ...(p?.ksiezyce ?? []).map((m) => m.orbita + m.R)); };
  for (const k of ciala) {
    const swoje = okolica(k);
    let przerwa = Infinity;
    for (const s of ciala) {
      if (s === k || rodzic.get(s.id) === k.id) continue;                          // własny księżyc ma być w cieniu planety
      const dx = s.x - k.x, dy = s.y - k.y, d = Math.sqrt(dx * dx + dy * dy);
      // dla księżyca jego planeta liczy się samą kulą, a dla obcych planet całą okolicą
      przerwa = Math.min(przerwa, d - swoje - (rodzic.get(k.id) === s.id ? 1.1 * s.R : okolica(s)));
    }
    przerwa = Math.max(przerwa, 0);
    const pelny = swoje + Math.min(Z.dodatek * k.R, Z.pelny * przerwa);
    out.set(k.id, [pelny, Number.isFinite(przerwa) ? Math.max(swoje + Z.koniec * przerwa, pelny * 1.0001) : pelny * 3]);
  }
  return out;
}
