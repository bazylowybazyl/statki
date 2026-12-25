// ============================================================
// NOWA GRA — EKRAN NA CAŁYM OKNIE (mapa układu, uzbrojenie w doku): jeden naraz. Otwarty ekran chowa pas walki, znaki, hologram
// i panele gry (`body[data-ekran]`); Esc zamyka go z każdego miejsca (`interfejs.zamknij`). Gra pod nim biegnie dalej.
// WARSTWA (wezwania) nie chowa niczego: leży nad polem walki, a Esc zamyka ją tak samo.
// ============================================================
const E = { id: '', zamknij: null, warstwa: '', zamknijWarstwe: null };

/** Otwarty ekran ('' — sama gra). */
export const ekran = () => E.id;
export const warstwa = () => E.warstwa;

/** Otwiera ekran; poprzedni zamyka się sam. `zamknij` — sprzątanie właściciela (wołane raz). */
export function otworzEkran(id, zamknij) {
  if (E.id === id) return;
  zamknijEkran(); zamknijWarstwe();
  E.id = id; E.zamknij = zamknij; document.body.dataset.ekran = id;
}
export function zamknijEkran(id = E.id) {
  if (!E.id || E.id !== id) return false;
  const z = E.zamknij; E.id = ''; E.zamknij = null; delete document.body.dataset.ekran; z?.(); return true;
}
export function otworzWarstwe(id, zamknij) { if (E.warstwa === id) return; zamknijWarstwe(); E.warstwa = id; E.zamknijWarstwe = zamknij; document.body.dataset.warstwa = id; }
export function zamknijWarstwe(id = E.warstwa) {
  if (!E.warstwa || E.warstwa !== id) return false;
  const z = E.zamknijWarstwe; E.warstwa = ''; E.zamknijWarstwe = null; delete document.body.dataset.warstwa; z?.(); return true;
}
/** Esc: najpierw warstwa, potem ekran. */
export const zamknijWierzch = () => zamknijWarstwe() || zamknijEkran();
