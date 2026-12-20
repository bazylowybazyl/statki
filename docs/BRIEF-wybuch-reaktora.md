# Zlecenie: wybuch reaktora okrętu (2026-12-16)

Trzy niezależne próby tego samego efektu: Fable (od razu w grze), Astra (moduł + demo w repo), Gemini (samodzielny plik
HTML). Użytkownik wybiera zwycięzcę albo łączy najlepsze części. Nie zaglądajcie sobie do kodu — chodzi o trzy różne pomysły.

## Co ma powstać

Wybuch reaktora, po którym ginie okręt kapitałowy. Wzór: wybuchy z Nexus: The Jupiter Incident. Użytkownik: „chciałbym, żeby
nasze reaktory właśnie tak wybuchały”, „nie widziałem gry, która by to zrobiła lepiej”.

- Przebieg, czasy, rozmiary i barwy z pomiaru nagrania: `docs/nowa-gra/WZOR-wybuch-nexus-2026-12-16.md`. Rozmiary są
  w długościach okrętu L, t = 0 to detonacja.
- Klatki do porównania: `.tmp/nexus-wybuchy/*.jpg` (poza gitem; liczby na klatkach to sekundy). Nagranie:
  `youtube.com/watch?v=RpGrzvMjwiY`, 2:43:02 (pomarańczowy) i 4:49:27 (zielony).
- AGONII (płonący okręt przed wybuchem) NIE robimy — decyzja użytkownika 2026-12-16: „najpierw sam wybuch”.
- Niczego z Nexusa nie kopiujemy do repo: ani tekstur, ani klatek, ani plików.

Wzór wyznacza poprzeczkę i przebieg, nie technikę. Można zrobić lepiej niż oryginał z 2004 roku.

## Kolejność po ocenie użytkownika (2026-12-16) — ważniejsza niż wzór

Użytkownik po obejrzeniu pierwszej wersji: „dopracowałbym pierwszą falę uderzeniową, światło bije od razu: a najpierw powinniśmy
zobaczyć falę uderzeniową / okrąg / coś w stylu bomby Boba Fetta […] i chwilę po fali najpierw »kulę« środkową i to, jak statek się
tam rozpada, a potem flash i mocne światło. Jak światło opada, kula jest nawet fajna.” (ładunek sejsmiczny z „Ataku klonów”)

1. 0–0,1 s: zapaść do ostrego punktu w komorze, bez łuny.
2. 0,1–1,2 s: FALA — cienka, ostra jak brzytwa świetlista tarcza (z boku cienka linia), do ~3,7 L. Każdy wybuch ma inną,
   losową płaszczyznę, stałą przez cały lot fali (użytkownik 12-16: „niech leci w różnych kierunkach”; obrót w locie zdjęty,
   użytkownik 12-20: „zle to wygladalo wybuch rozchodzi sie raz a nie podczas wybuchu ibraca w rozne strony”); kadr
   zostaje ciemny, gwiazdy widać.
3. 0,3–1,3 s: KULA w środku, 0,12 → 0,4 L, jasność umiarkowana — widać, jak okręt się w niej rozpada (sylwetki kawałków).
4. ~1,3 s: błysk i mocne światło; dalej jak we wzorze (plateau ~3 s, chmura, stygnięcie), tylko przesunięte o te 1,3 s.

## Na czym to robi wrażenie (w tej kolejności)

1. Światło ZALEWA okolicę okrętu i TRWA około 3 sekund. Zwykły błysk na 0,2 s to porażka tego efektu.
2. Ostry świetlny pierścień w pierwszych 0,4 s, szybki, do ponad 2 L.
3. Z bieli wyłania się kłębiasta chmura z twardym brzegiem i stygnie w oczach, aż otwierają się w niej dziury.
4. Ciemne rzeczy na jasnym tle: wrak i szczątki jako sylwetki, długie smugi dymu za płonącymi kawałkami.

## Warunki gry

- Kamera: perspektywa 50°, domyślnie z południa, 40° od pionu; gracz może ją dowolnie obracać i przybliżać. Z każdej strony
  efekt ma być bryłą w przestrzeni. Typowo okręt ma 100–200 px, z bliska wypełnia kadr. Ekran użytkownika: 5120 × 1440, 240 Hz.
- L: Bellator ~600 j., frachtowiec ~900 j., Iron Skull ~1300 j., Atlas ~1700 j. Do kilku wybuchów naraz.
- three.js r183, `three/webgpu`, wyłącznie TSL, jeden renderer Core3D, post i bloom gry (HDR, próg ~0,9, ACES). Pułapki:
  `.claude/rules/webgpu-tsl.md`. Zasady repo: `AGENTS.md`.
- Pule i grafy raz, zero alokacji i zero kompilacji pipeline'ów w klatce, barwa przez uniform. Koszt z bliska (cały kadr
  5120 × 1440) najwyżej ~0,7 ms GPU.

## Kontrakt modułu (żeby każdą wersję dało się włączyć w grze jednym przełącznikiem)

Katalog `src/3d/wybuchReaktora/<autor>/`, wejście `index.js`, bez `window`, DOM i stanu gry:

```js
export class WybuchReaktora {
  // rodzic: Object3D w układzie fizyki (X wschód, Y północ, Z w górę); pozycje względem `poczatek` z klatki (małe liczby)
  constructor({ Core3D, rodzic }) {}
  async przygotuj() {}                 // tekstury, bufory, wpisy Core3D.warmup
  // punkt i prędkość w układzie fizyki, L — długość okrętu, t0 — czas detonacji [s], ziarno 0..1, paleta: 'pomaranczowy' | 'zielony' | 'blekitny'
  start({ x, y, z, vx, vy, vz, L, t0, ziarno, paleta }) {}
  // t — czas obrazu [s] (pauza stoi, reset cofa do 0), kamera — kamera three tej klatki, poczatek [x, y, z] — punkt odniesienia
  klatka({ t, kamera, poczatek }) {}
  wyczysc() {}                         // F9: wszystko znika
  stats() { return { aktywne: 0 }; }
}
```

Obraz zależy tylko od (t − t0, ziarno, L, paleta), więc cofnięcie czasu daje tę samą klatkę. Do porównań na zatrzymanym
obrazie to konieczne.

## Astra — co oddać

- Moduł `src/3d/wybuchReaktora/astra/` według kontraktu i demo `dema/wybuch-reaktora-astra.html`: Core3D, gwiazdy, prawdziwy
  Bellator (wczytanie okrętu — przykład w `dema/warp-lejek/okret.js`), w chwili wybuchu okręt rozpada się albo znika
  w bieli, a szczątki zostają. Przyciski: „Wybuch”, barwa, suwak czasu (przewijanie klatka po klatce), kamera jak w grze
  i dowolna myszą. Wpis w `dema/index.html`.
- Nie zmieniaj `src/gra/**` ani `src/okrety-szkielet/**` — wpięcie w grę zrobi sesja prowadząca po ocenie użytkownika.
- Przed oddaniem obejrzyj własne zrzuty obok `.tmp/nexus-wybuchy` w chwilach 0,11 / 0,18 / 0,36 / 1 / 3,7 / 5,7 / 7,7 / 9,7 s.

Gotowe, gdy użytkownik, patrząc na demo obok nagrania, powie, że robi to samo wrażenie.
