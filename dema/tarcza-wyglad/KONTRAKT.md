# Kontrakt wariantu tarczy (demo „Tarcza bez heksów”)

Strona `dema/tarcza-wyglad.html`, wspólna scena `scena.js`: prawdziwy Atlas i rdzeń tarczy gry (HP, dziury, pękanie, rozruch). Wariant to TYLKO obraz tych samych zdarzeń, bez wpływu na wynik gry.

## Kto co pisze
- Każda sesja pisze wyłącznie w folderze swojego wariantu: `wlokna/`, `membrana/`, `szklo/`. Wejście: `<wariant>/wariant.js`, obok dowolne moduły.
- `scena.js`, `pole.js`, `strzal.js`, `warianty.js`, strona, narzędzie `scripts/webgpu/tarcza-wyglad-demo.mjs`, `dema/index.html` i reguła `.claude/rules/tarcze.md` należą do sesji prowadzącej (włókna). Brakuje czegoś we wspólnej części → wiadomość do niej, nie edycja.
- Folder jest wspólny dla wielu sesji: bez commitów, bez zmiany gałęzi, bez `git stash`, bez ruszania cudzych plików.

## Moduł
`export function utworz(ctx)` (może być async) → obiekt:

| Pole | Znaczenie |
|---|---|
| `siatki` | `Mesh[]` warstwy tarcz (pass po okręcie, wspólna głębia, HDR przed bloomem i ACES). Scena dodaje je do grupy w RAMIE M okrętu |
| `siatkiDist` | `Mesh[]` warstwy ZAŁAMANIA; fragment = `vec4(dx, dy, 0, 0)` w px bufora. Na czarnym niebie nic nie widać — działa nad kadłubem i planetą |
| `instancje` | `true`, gdy siatki są instancjonowane (wariant rozgrzewki) |
| `trafienie(t)` | `x y z` punkt pola, `nx ny nz` normalna na zewnątrz, `kx ky kz` kierunek lotu pocisku, `obr`, `klasa` 0 lekka / 1 ciężka / 2 rakieta, `rakieta`, `hp` 0…1, `czas` |
| `pekniecie(p)` | pole padło; `x y z` = ostatnie trafienie |
| `klatka(dt, S)` | co klatkę; zwraca `false`, gdy nie ma czego rysować (sam ustawia `visible`). `S`: `czas`, `hp`, `stan` (`STAN_TARCZY`), `postep` rozruchu 0…1, `slabe` 0…1 (HP < 35%), `pokaz` 0…1 (tryb TARCZE — pole widoczne stale), `dziury` (bity binów `K.nBinow` albo null), `nDziur`, `wersjaDziur`, `twardosc` |
| `compute(renderer, dt)`, `warm(renderer)` | opcjonalnie: compute raz na klatkę przed passami; pusty przebieg w rozgrzewce |
| `czysc()` | nowy okręt albo zmiana wariantu: bez śladów po poprzednim stanie |
| `stat()` | opcjonalnie: liczby dla narzędzia |

`ctx`: `K` (kształt pola, `src/okrety-szkielet/tarcze/ksztalt.js`: środek `c`, połowy wymiarów `e`, `odstep` od kadłuba), `d` (dane modelu), `barwa`, `los`, `renderer`, `Core3D`, `blysk(x, y, z, r, g, b, moc, zasięg, życie)` i `swiatlo(x, y, z, r, g, b, zasięg)` — światła na kadłubie w ramie M.
`pole.js`: `siatkaPola(K, G)` (powierzchnia, którą rdzeń testuje trafienia; atrybuty `normal`, `kier`), `materialSwiatla`, `materialZalamania`.
Rama M: X dziób, Y lewa burta, Z góra; Atlas ~1700 × 600 × 376 j., pole 24–54 j. nad kadłubem.

## Co ma być widać
1. Spokój: nic (pole niewidoczne) — chyba że tryb TARCZE.
2. Trafienie lekkie, ciężkie, rakieta: trzy wyraźnie różne skale; dziesiątki trafień naraz nadal czytelne.
3. Długi ogień w jeden punkt: pole grzeje się, potem dziura dokładnie w binach `S.dziury`, potem zabliźnienie.
4. Słabe pole: od razu widać, że ledwo trzyma (barwa ku czerwieni, niepokój).
5. Pęknięcie: pole pęka, okręt nie wybucha. Krótko i blisko kadłuba.
6. Rozruch i tryb TARCZE: pole narasta, potem jest widoczne i żywe, ale nie zasłania okrętu.

## Gust użytkownika (decyzje z poprzednich rund)
- „Chcę być inny niż inni”: żadnych heksów, trójkątów, komórek Woronoja ani pękniętego szkła w taflach.
- Bez świecących okręgów i rozchodzących się pierścieni („bałagan”). Fala może być załamaniem obrazu.
- Efekt narasta od źródła, nie wyskakuje cały naraz („nie zero-jedynkowo”), i gaśnie do zera przed brzegiem swojej siatki.
- „Dopieszczony output — powoli, ale dokładnie”: poprzeczka to jakość gotowej gry AAA. Ma być na czym zawiesić oko z bliska i ma być czytelne z kamery gry. Prototyp z przyciemnionym gradientem to za mało.
- Ciężkie trafienia mogą być jasne; nie przyciemniać ich „na zapas”.

## Technika
- three r183 WebGPU, tylko TSL. Najpierw reguła `.claude/rules/webgpu-tsl.md` (pułapki), potem kod; wzór dzisiejszej tarczy: `src/3d/shield/tarczaDawna3D.js`.
- Graf i pipeline'y raz przy starcie, wartości w uniformach / buforach; zero kompilacji w klatce, zero alokacji w gorącej pętli. `Math.random` zakazany (`ctx.los`, szum z `src/3d/fx/noise.js`).
- Emisja > 1 świeci (bloom od ~0,9); wyjście przyciąć do 40; bez NaN (`pow` z ujemną podstawą, normalizacja zera).
- Drobny szczegół musi znikać z odległością (szerokość ≥ ~1,3 px, przygaszanie gęstych wzorów po `fwidth`) — inaczej mruga.
- Budżet: ≤ ~0,5 ms GPU na trafiony okręt z bliska przy 1600×900 (RTX 5080), w spokoju 0. W grze będzie pula do 12 okrętów, więc bez dużych buforów na okręt.

## Sprawdzanie
`node scripts/webgpu/tarcza-wyglad-demo.mjs --wariant <id> --sceny salwa,punkt [--kamera gra|blisko|detal] [--kat 40,25] [--klatki 4]` → `.tmp/tarcza-wyglad/<id>/`. Sceny: lekka, salwa, rakiety, punkt, pekniecie, tryb, slabe, rozruch, ziemia; `--koszt 1` — pomiar.
Na komputerze działają najwyżej 2 Chrome naraz (kolejka): puszczaj 1–3 sceny na raz i w tle, w czasie czekania pracuj nad kodem. Zrzuty OGLĄDAJ i poprawiaj, aż są dobre: osobno kadr gry, z bliska i detal.
Błąd konsoli z `src/3d/warp/kilwater/brylaTSL.js` to niedokończona praca innej sesji, nie wariantu.
