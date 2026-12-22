# Propaganda na ringu: jak odtwarzać obraz na wielkich ekranach (pomiar 2026-12-22)

Pytanie użytkownika: „Odtwarzamy na nich wideo? czy sesja jakoś inaczej to ogarnie?”. Odpowiedź: większość ekranów rysuje
plansze na żywo, film jest tylko tłem wybranych plansz, a wszystkie ekrany czytają jedną wspólną teksturę.

## Co robi three r183 z filmem

`VideoTexture` w WebGPU nie jest teksturą zewnętrzną. Każda nowa klatka jest kopiowana (`copyExternalImageToTexture`) do zwykłej
tekstury, więc mipmapy są możliwe (`generateMipmaps = true` buduje je po każdej kopii). Gałąź `externalTexture` w źródłach
three jest martwa. Obawa o migotanie z daleka dotyczy zatem tylko filmu bez mipmap.

## Pomiar

Film próbny 1280 × 720, VP9 WebM, 8 s, 24 kl./s. RTX 5080, karta równolegle zajęta przez inne sesje, dlatego przy koszcie nowej
klatki podana jest mediana i minimum. Narzędzie: `node scripts/webgpu/propaganda-pomiar.mjs [--electron 1]`.

| Droga | Nowa klatka: CPU / razem z kartą (min.) [ms], Chrome 159 | To samo, Electron 44 | Migotanie z daleka (0–255) | Pamięć |
|---|---|---|---|---|
| film wprost, bez mipmap | 0,19 / 0,37 (0,28) | 0,19 / 0,76 (0,74) | 8,95 | 3,5 MB |
| film z mipmapami | 0,31 / 0,60 (0,54) | 0,22 / 0,98 (0,89) | 0,68 | 4,7 MB |
| atlas klatek 48 × 512 × 288 | 0 / 0,004 | 0 / 0,005 | 1,02 | 36 MB bez kompresji |
| plansza na żywo 2048 × 1152, 160 warstw | 0,16 / 0,51 (0,38) | 0,19 / 0,55 (0,49) | 2,40 | 12 MB |

- Rysunek samego ekranu na cały kadr 1600 × 900 kosztuje na karcie około 0,02 ms w każdej z dróg.
- „Migotanie” to średnia zmiana piksela przy przesunięciu ekranu o 1/8 piksela, gdy ekran ma około 96 pikseli szerokości.
  Plansza próbna miała inną, bardziej kontrastową treść niż film, więc jej liczby nie porównujemy wprost z filmem.
- Atlas klatek odpada przez pamięć: cały film 720p z 8 sekund zajmuje około 225 MB nawet po kompresji BC7.
- Chrome odtwarzał 1 i 4 filmy naraz po 24 kl./s, dekoder sprzętowy (`powerEfficient`) działa w obu programach.
- NIEZMIERZONE: liczba klatek filmu na sekundę w Electronie. Okno pomiaru było ukryte i przeglądarka ograniczyła je do 1 kl./s.

## Wybór

1. **Telebim** (`src/3d/propaganda/telebim.js`): jeden atlas 4096 × 2304 z mipmapami (około 50 MB), cztery kanały po 2048 × 1152.
   Jeden rysunek instancji kładzie warstwy wszystkich kanałów najwyżej 31 razy na sekundę i tylko wtedy, gdy jakiś ekran jest w kadrze.
2. **Ekrany** mają jeden materiał i jedną teksturę. Sto ekranów na czterech kanałach to nadal jedna partia. Zmiana spotu,
   hasła, frakcji albo alarm to podmiana danych, bez nowych tekstur i bez kompilacji.
3. **Film** jest warstwą planszy: klatka trafia do kanału telebimu, a hasło, godło i barwy leżą na niej na żywo. Mipmapy powstają
   raz, dla całego atlasu. Filmu nie trzeba tłumaczyć ani renderować ponownie po zmianie hasła. Pętla nie musi się domykać, bo spot kończy się planszą.
4. **Format pliku**: VP9 WebM, 1280 × 720, 24 kl./s, bez dźwięku, 9 s to około 3 MB. Ten sam plik działa w Chrome i w Electronie.
5. **Litery** to pole odległości liczone z kresek (`kroj.js`), więc są ostre w każdym powiększeniu i mają polskie znaki.

## Koszt gotowego modułu

`node scripts/webgpu/propaganda-studio.mjs --tylko koszt`: wieża i hologram z projektorem w kadrze 1600 × 900, bez reszty gry, 60 klatek
na zmianę. Karta była w tym czasie zajęta przez inne sesje, dlatego bliżej prawdy jest minimum.

| Klatka | mediana [ms] | minimum [ms] |
|---|---|---|
| bez propagandy | 3,36 | 0,55 |
| z propagandą | 3,73 | 0,69 |
| z propagandą i odświeżeniem telebimu (najwyżej 31 razy na sekundę) | 4,31 | 1,12 |

Krok procesora: 0,02 ms. W grze (`propaganda-zrzuty.mjs`) po odsłonięciu nie powstaje żaden pipeline synchronicznie. Wpływu na liczbę klatek w całej grze nie mierzono.

## Ciągi ekranów w ścianach ringu

Ekran długi na sto kilometrów nie może mieć własnej planszy, więc czyta metry wzdłuż ringu i składa obraz z trzech wspólnych tekstur.

| Tekstura | Rozmiar | Pamięć z mipmapami |
|---|---|---|
| taśmy haseł (pola odległości, osiem rzędów) | 4096 × 1024 RGBA | około 22 MB |
| panorama frakcji | 8192 × 1024 RGBA | około 45 MB |
| flota w szyku | 4096 × 320 RGBA | około 7 MB |

Taśmy liczy procesor przy wczytaniu, około 0,6 s na frakcję (Node, zajęty komputer). Panorama i flota drugiej frakcji wczytują się dopiero przy przejęciu ringu.
Bez wież z telebimem (`nosniki: false`) atlas 50 MB nie powstaje.

### Koszt w całej grze

`node scripts/webgpu/propaganda-zrzuty.mjs --koszt 1 --modul 1`: lot kanałem nocą, 1920 × 1080, ta sama klatka na zmianę z ciągami i bez, czas
do końca pracy karty. Komputer był zajęty przez inne sesje i zestaw testów, więc liczby bezwzględne są zawyżone i mocno szumią.

| | jedna ósma najszybszych klatek [ms] | mediana [ms] |
|---|---|---|
| bez ciągów | 13,6 | 16,5 |
| z ciągami (1156 modułów, 157 tys. trójkątów, 24 rysunki) | 14,4 | 19,7 |

Krok modułu na procesorze to 0,01 ms, a przepisanie list co 1892 m lotu najwyżej 0,12 ms w grze. Różnica to w przybliżeniu 1 ms i jest niepewna.
Po pomiarze dalekie ramy przestały się rysować (20 rysunków zamiast 24). Czystego pomiaru na wolnym komputerze i przy 240 Hz jeszcze nie ma.

### Start gry z ekranami

Pełny start `gra.html` na ringu Planety 21, komputer zajęty przez inne sesje: 146 s z ekranami, 142 s bez nich. Paczka Electrona: 144 s,
bez brakujących plików i błędów konsoli. W obu przypadkach żaden pipeline nie powstał w klatce.
