import { defineConfig } from 'vite';
import { readFileSync, readdirSync, existsSync, cpSync } from 'node:fs';
import { isAbsolute, relative, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Wersja w menu (index.html: __HULLFALL_VERSION__) = "version" z package.json — tę samą dostaje exe
// i instalator; podbija ją scripts/wydanie.mjs.
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
const gameVersion = {
  name: 'hullfall-version',
  transformIndexHtml: (html) => html.replaceAll('__HULLFALL_VERSION__', pkg.version),
};

// DEV BEZ MAP ŹRÓDEŁ (2026-12-28, prośba użytkownika „jak ograniczyć wczytywanie kodu”): Vite dokleja do każdego modułu mapę
// źródeł w base64 — na starcie gry 86 ze 106 MB tekstu, który przeglądarka pobiera i trzyma w pamięci. Kod to zwykły JS,
// Vite zmienia w nim tylko adresy importów, więc numery wierszy w błędach zgadzają się bez mapy. Odcięcie w odpowiedzi serwera,
// nie osobną wtyczką z `transform`: lista wtyczek wchodzi do skrótu pamięci zależności (.tmp/vite-deps), a tę dzielą
// wszystkie serwery z tego folderu. HULLFALL_MAPY=1 zostawia mapy.
const POCZATEK_MAPY = '\n//# sourceMappingURL=data:';
export function bezMapy(tresc) {
  const i = tresc.lastIndexOf(POCZATEK_MAPY);
  if (i < 0) return tresc;
  const koniec = tresc.indexOf('\n', i + POCZATEK_MAPY.length);
  if (koniec >= 0 && koniec !== tresc.length - 1) return tresc;   // to nie ostatni wiersz — napis w kodzie, nie mapa
  return Buffer.isBuffer(tresc) ? tresc.subarray(0, i + 1) : tresc.slice(0, i + 1);
}
function odcinajMapy(req, res, next) {
  const end = res.end;
  res.end = function (tresc, ...reszta) {
    const js = (typeof tresc === 'string' || Buffer.isBuffer(tresc)) && /javascript/.test(String(res.getHeader('Content-Type'))) && !res.hasHeader('Content-Length');
    return end.call(this, js ? bezMapy(tresc) : tresc, ...reszta);
  };
  next();
}

// /dema bez ukośnika dostawał od Vite grę (fallback na /index.html) —
// przekierowanie do spisu dem (dema/index.html).
const demaIndexRedirect = {
  name: 'dema-index-redirect',
  configureServer(server) {
    if (process.env.HULLFALL_MAPY !== '1') server.middlewares.use(odcinajMapy);
    server.middlewares.use((req, res, next) => {
      if (req.url === '/dema' || req.url.startsWith('/dema?')) {
        res.statusCode = 301;
        res.setHeader('Location', '/dema/' + req.url.slice(5));
        res.end();
        return;
      }
      next();
    });
  },
};

// PACZKA ELECTRONA (2026-12-21, reguła `electron-wydanie`): `vite build` buduje NOWĄ GRĘ (`gra.html`, wejście niżej).
// Dane okrętów na szkielecie gra czyta w biegu spod `/assets/statki-szkielet/…` (src/okrety-szkielet/modele.js) — leżą
// w głównym `assets/`, nie w `public/` (Vite w dev podaje `public/` przed rootem — AGENTS.md, zasada 10), więc build
// kopiuje je do katalogu wyjścia sam. Tylko build ze stroną gry (narzędzia budujące samo demo nie dostają ~220 MB).
// AGENT: nowy katalog danych, który gra pobiera ścieżką w biegu (fetch / loader, nie `new URL(…, import.meta.url)`
// ani import) spoza `public/` → dopisz go tutaj; sprawdzenie: `node scripts/webgpu/electron-gra.mjs` (404 = brak).
// Drzewa są potrzebne do lotu na planetę i leżą poza gitem. Bez tego katalogu build ma się zatrzymać.
const KATALOGI_DANYCH_GRY = ['assets/statki-szkielet', 'assets/ludzie', 'assets/propaganda', 'assets/las', 'dema/budynki-miasta/drzewa-liscie'];
const daneGryWBuildzie = {
  name: 'hullfall-dane-gry',
  apply: 'build',
  writeBundle(opts, bundle) {
    if (!opts.dir || !bundle['gra.html']) return;
    for (const k of KATALOGI_DANYCH_GRY) cpSync(join(repoRoot, k), join(opts.dir, k), { recursive: true });
  },
};

// Katalogi robocze wewnątrz repo (pierwszy człon ścieżki względem korzenia) — bez obserwatora plików.
const WATCH_IGNORED_TOP = new Set(['.tmp', 'tmp', 'output', 'statki', 'dist', 'dist-electron', 'node_modules']);
const repoRoot = fileURLToPath(new URL('.', import.meta.url));
function watchIgnored(file) {
  const rel = relative(repoRoot, String(file || ''));
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) return false;
  const parts = rel.split(/[\\/]/);
  if (WATCH_IGNORED_TOP.has(parts[0])) return true;
  return parts[0] === '.claude' && parts[1] === 'worktrees';
}

// A/B WERSJI KODU w narzędziach pomiarowych (2026-10-15, sesja optymalizacji wydajności): HULLFALL_AB_DIR=<katalog> —
// pliki z katalogu (te same ścieżki względne repo, np. <katalog>/src/3d/worldBodies3D.js) serwowane ZAMIAST plików
// drzewa: moduły JS przez `load`, index.html przez transformIndexHtml (skrypty inline idą z podmienionego HTML).
// Wariant A (stary kod) i B (drzewo robocze) w tym samym drzewie, obok niezacommitowanej pracy innych sesji.
// Bez zmiennej — wtyczki nie ma. Wzór: scripts/webgpu/przestoje-gra.mjs --ab <katalog>.
function abOverride() {
  const dir = process.env.HULLFALL_AB_DIR;
  if (!dir || !existsSync(dir)) return null;
  const norm = (p) => String(p).replace(/\\/g, '/').toLowerCase();
  const files = new Map();
  const walk = (d) => {
    for (const n of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, n.name);
      if (n.isDirectory()) walk(p);
      else files.set(norm(resolve(repoRoot, relative(dir, p))), p);
    }
  };
  walk(resolve(dir));
  console.log(`[A/B] HULLFALL_AB_DIR: ${files.size} plików zastępczych z ${dir}`);
  return {
    name: 'hullfall-ab-override',
    enforce: 'pre',
    load(id) {
      if (!id || id.startsWith('\0')) return null;
      const clean = id.split('?')[0];
      if (clean.endsWith('.html')) return null;
      const f = files.get(norm(clean));
      return f ? readFileSync(f, 'utf8') : null;
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html, ctx) {
        const f = ctx && ctx.filename ? files.get(norm(ctx.filename)) : null;
        return f ? readFileSync(f, 'utf8') : html;
      }
    }
  };
}

export default defineConfig({
  base: './',
  // Prebundle zależności w drzewie (.tmp/vite-deps), nie w node_modules/.vite: worktree torów mają node_modules jako
  // junction do jednego katalogu, więc serwery Vite z kilku drzew naraz unieważniały sobie wspólny prebundle
  // („504 Outdated Optimize Dep”, „gra nie wstała” w harnessach).
  cacheDir: join(repoRoot, '.tmp', 'vite-deps'),
  plugins: [demaIndexRedirect, gameVersion, daneGryWBuildzie, abOverride()].filter(Boolean),
  // Build = paczka Electrona: sama nowa gra (`index.html` — spis gry i dem — zostaje stroną dev). Napis, nie obiekt:
  // narzędzie budujące własne demo (`render-worker-proto.mjs`, `rollupOptions.input` obiektem) ZASTĘPUJE wejście,
  // a nie dokleja do niego gry (mergeConfig łączy obiekty kluczami).
  build: { rollupOptions: { input: join(repoRoot, 'gra.html') } },
  // Worker renderu (src/render/render.worker.js, RW-40) importuje moduły dynamicznie — format ES (IIFE nie dzieli kodu).
  worker: { format: 'es' },
  define: {
    __HEX_SIM_BUILD__: JSON.stringify('hex-sim-v2'),
  },
  // Port WebGPU (docs/webgpu/SPIKE.md p. 1): three, three/webgpu i three/tsl
  // prebundlowane razem — jeden rdzeń klas, a pierwsze wykrycie three/webgpu
  // w dev nie przeładowuje strony.
  optimizeDeps: {
    include: ['three', 'three/webgpu', 'three/tsl'],
    // Bez `entries` Vite skanuje KAŻDY *.html w katalogu (dema, dist-electron, kopie repo w statki/ —
    // 241 plików): skan trwał > 60 s, a żądania gry czekały na jego koniec. Gra + dema wystarczą.
    entries: ['index.html', 'ruch-v2.html', 'dema/**/*.html'],
  },
  server: {
    // Robocze śmieci (zrzuty .tmp ~64 tys. plików, kopie repo, buildy) — bez obserwatora plików. Ścieżki WZGLĘDEM
    // korzenia repo: obserwator dostaje ścieżki bezwzględne, a repo samo leży w katalogu `statki` — dawny wzorzec
    // '**/statki/**' wyłączał KAŻDY plik gry (serwer podawał moduły sprzed edycji, np. brak nowego eksportu).
    watch: {
      ignored: (file) => watchIgnored(file),
    },
    headers: {
      "Cross-Origin-Opener-Policy": "same-origin",
      "Cross-Origin-Embedder-Policy": "require-corp",
    },
  },
  preview: {
    headers: {
      "Cross-Origin-Opener-Policy": "same-origin",
      "Cross-Origin-Embedder-Policy": "require-corp",
    },
  },
});
