# Wenus bez map obrazkowych

Stan prac z 26 grudnia 2026 na gałęzi `codex/wenus-bez-map`. Ocenie wyglądu i decyzji o wpięciu podlega wyłącznie Wenus.

## W grze

W F2 „Wenus” przełącza między generatorem (domyślnie na gałęzi) a dawnym obrazem z map. „Chmury Wenus” wybierają niezależnie pełną pokrywę lub prześwity. „Lot planetarny” pozwala zacząć nad fabrykami Ishtar Terra. Pełna pokrywa zasłania powierzchnię z orbity. Porównanie samego gruntu wymaga też wariantu z prześwitami.

## Źródła i wspólny obraz

- Jedyny plik pobierany z katalogu planety to `venus_lot.bin` z wysokościami. Przy globie wystarcza mniejszy pomiar i nachylenie, przy zejściu teren przekazuje dokładny pomiar. Fizykę i jej próbki wysokości pozostawiono bez zmian.
- `scripts/planety/tabele-wenus.py` odtwarza z pomiaru Magellana i ziarna 31 położenia przemysłu do `src/data/wenusPrzemysl.js`. 24 główne zakłady, 510 kopalń, 34 ośrodki amunicji, 225 osiedli, 52 zwały żużla, 4 wyrzutnie i 1013 połączeń. Zakłady są częścią barwy i oświetlenia gruntu.
- `src/3d/wenusLot/regulyWenus.js` odtwarza barwę bazaltu, fałdy wyżyn, jasny nalot, połysk i światła. Teren pod okrętem i kula w prześwitach korzystają z tych samych kafli `src/3d/planetaReguly/`. Nocą na spodzie chmur świeci łuna z sześciu podstawowych kafli, nieruchoma względem fabryk.
- `chmuryWenus.js` oblicza podczas rozgrzewki pasma, falę w kształcie Y, wiry przy biegunach i konwekcję na karcie w rozdzielczości 4096 × 2048. Pasma obracają się z wiatrem. Jedna tekstura służy powłoce orbitalnej, chmurom z bliska i mapie układu. Zachowane są przestrzenne kłęby, błyski, mgła, zmiana oświetlenia okrętu, spękane płyty i żar szczelin.
- W pełnej pokrywie nad górną granicą chmur nie trzeba próbkować łuny. Kafle gruntu włączają się z wyprzedzeniem 48 km. W drodze w górę dostają czas na oddanie większej pamięci. M pokazuje sam wierzch chmur, a w wariancie z lukami grunt i chmury osobno.

## Sprawdzenie

- `tests/wenusReguly.test.mjs`, `tests/chmuryWenusReguly.test.mjs`, `tests/wenus.test.mjs`, `tests/mapaGry.test.mjs`. Próbki na procesorze porównują to samo miejsce przy 4, 100, 400, 2000 i 8000 m na piksel. Dodatkowo testują położenie zakładów, światła i wybory F2.
- `node scripts/webgpu/wgsl-planety.mjs --tryby wenusReguly,wenus --out .tmp/wgsl-wenus` buduje odpowiednio 16 i 15 shaderów. Żaden nie przekracza limitów zasobów WebGPU.
- Pełna gra, duży układ, 2560 × 1440, kamera nad 31,75°W i 69,58°N. Sześć wysokości oka nad gruntem, glob, widok nad chmurami i w nich, pod pokrywą, fabryki, równina, Maat i Sif. Wyniki i plansze tylko w `.tmp/`.
- Pełna pokrywa, po 14 ujęć z obu wersji. Zero błędów i kompilacji synchronicznych w klatce. Żądania serwera gry obejmowały tylko pomiar dla generatora, a w dawnej wersji także cztery pliki JPG.
