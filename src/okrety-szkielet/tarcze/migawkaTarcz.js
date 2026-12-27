// NOWA GRA — MIGAWKA TARCZ worker → strona (moduł czysty; wołana z `walka/migawkaWalki.js`).
//
// Na KAŻDY krok: stan tarczy okrętu w kolejności `sc.okrety` (Float32Array, `POLA_TARCZY` liczb na okręt: ma tarczę,
// HP, max, stan, postęp, liczba dziur, tryb TARCZE — odbudowa, tryb TARCZE — pole pokazane / lot), przełącznik sceny, zdarzenia trafień pola (`ZD_TARCZA` — Float64Array) i BITY
// DZIUR przebicia tylko okrętów, którym się zmieniły (rzadkie). Lustro (`zastosujTarcze`) pisze to w `ok.tarcza`
// (`TarczaOkretu` — ta sama klasa co w workerze; kształt liczony na stronie z tych samych danych) i `walka.zd.tarcze`.
import { ZD_TARCZA } from '../walka/walka.js';

export const POLA_TARCZY = 8;

/** Worker: tarcze po kroku → pola pakietu walki. */
export function zbierzTarcze(sc, W) {
  const L = sc.okrety, st = new Float32Array(L.length * POLA_TARCZY);
  let dziury = null;
  for (let i = 0; i < L.length; i++) {
    const T = L[i].tarcza, o = i * POLA_TARCZY;
    if (!T) continue;
    st[o] = 1; st[o + 1] = T.val; st[o + 2] = T.max; st[o + 3] = T.stan; st[o + 4] = T.postep; st[o + 5] = T.nDziur; st[o + 6] = T.postawa ? 1 : 0; st[o + 7] = T.pokaz ? 1 : 0;
    if (T._werWyslana !== T.wersjaDziur) {
      T._werWyslana = T.wersjaDziur;
      (dziury || (dziury = [])).push({ i, bity: T.dziury.slice() });
    }
  }
  return { tarcze: st, tarczeWl: !!sc.tarczeWl, tarczeMocne: !!sc.tarczeMocne, postawaTarcz: !!sc.postawaTarcz,
    tarczeZd: W.tarczeZd.slice(0, W.nTarcz * ZD_TARCZA), dziury };
}

/** Strona: pola tarcz pakietu → lustro. */
export function zastosujTarcze(sc, W, k) {
  if (!k.tarcze) return;
  sc.ustawTarcze(k.tarczeWl, k.tarczeMocne);
  sc.postawaTarcz = !!k.postawaTarcz;
  const L = sc.okrety, st = k.tarcze, n = Math.min(L.length, st.length / POLA_TARCZY);
  for (let i = 0; i < n; i++) {
    const o = i * POLA_TARCZY;
    if (!st[o]) continue;
    const T = W.utworzTarcze(L[i]);     // worker ją ma (st[o] = 1 tylko dla zbudowanej tarczy)
    if (!T) continue;
    T.val = st[o + 1]; T.max = st[o + 2]; T.stan = st[o + 3]; T.postep = st[o + 4]; T.nDziur = st[o + 5]; T.postawa = st[o + 6] > 0.5; T.pokaz = st[o + 7] > 0.5;
    T.wl = sc.tarczeWl && (L[i] === sc.gracz || L[i].dzialajacy !== false);
  }
  if (k.dziury) for (const d of k.dziury) {
    const T = L[d.i] && L[d.i].tarcza;
    if (T && T.dziury.length === d.bity.length) { T.dziury.set(d.bity); T.wersjaDziur++; }
  }
  const zd = W.zd || (W.zd = {});
  zd.tarcze = k.tarczeZd; zd.nTarcz = k.tarczeZd.length / ZD_TARCZA;
}

/** Bufory pól tarcz do `transfer`. */
export function buforyTarcz(k, out) {
  if (k.tarcze) out.push(k.tarcze.buffer, k.tarczeZd.buffer);
  return out;
}
