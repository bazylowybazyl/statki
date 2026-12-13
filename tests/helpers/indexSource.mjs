// Wycinanie funkcji z index.html do testów w node.
//
// Gra żyje w jednym wielkim <script type="module"> — nie da się go zaimportować.
// Test wycina tekst funkcji po nagłówku i buduje ją z jawnym zakresem: nazwy,
// których funkcja używa, a które w grze są zmiennymi modułu (ship, PLAYER,
// bullets, …), podajemy w obiekcie `scope`. Reszta (Math, Number, …) idzie
// z globali node.

// Od kroku 0 nowej gry 3D (2026-12-13) index.html to strona z odnośnikami — stary klej czyta `readOldIndexHtml()` z tagu
// checkpoint-stara-gra-2026-12-13 (narzędzia, które jeszcze biorą z niego dane, np. scripts/kreator-gniazda-tn.mjs).

import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const STARA_GRA_TAG = 'checkpoint-stara-gra-2026-12-13';

export function readIndexHtml() {
  return readFileSync(new URL('../../index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
}

/** Czy repo ma tag starej gry (klon bez tagu — narzędzia i testy na starym index.html pomijają się jawnie). */
export function hasOldIndexHtml() {
  const cwd = fileURLToPath(new URL('../..', import.meta.url));
  try {
    execFileSync('git', ['rev-parse', '--verify', '--quiet', `${STARA_GRA_TAG}^{commit}`], { cwd, stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

/** Stary index.html (pętla gry 2D) z tagu gita — wymaga tagu w repo. */
export function readOldIndexHtml() {
  const cwd = fileURLToPath(new URL('../..', import.meta.url));
  return execFileSync('git', ['show', `${STARA_GRA_TAG}:index.html`], { cwd, encoding: 'utf8', maxBuffer: 64 << 20 }).replace(/\r\n/g, '\n');
}

export function sliceFunction(source, header) {
  const start = source.indexOf(header);
  if (start < 0) throw new Error(`brak: ${header}`);
  // Nagłówek kończący się „{” wskazuje klamrę ciała wprost — parametry z domyślnym `{}`
  // (`opts = {}`) nie zamykają wtedy wycinka przed ciałem funkcji.
  const head = header.trimEnd();
  const body = head.endsWith('{') ? start + head.length - 1 : source.indexOf('{', start);
  let depth = 0;
  for (let i = body; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}' && --depth === 0) return source.slice(start, i + 1);
  }
  throw new Error(`niedomknięta funkcja: ${header}`);
}

// `with` działa, bo ciało `new Function` nie jest w trybie ścisłym. Zakres jest
// żywy: test może podmieniać pola `scope` między wywołaniami.
export function loadIndexFunction(source, header, name, scope = {}) {
  const text = sliceFunction(source, header);
  return new Function('__scope', `with (__scope) {\n${text}\nreturn ${name};\n}`)(scope);
}
