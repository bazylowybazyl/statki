# Propy miasta — zestaw małych modeli z generatora w Blenderze (demo, niewpięte)

Propy nadają miastu skalę w widoku z poziomu ulicy (desant, RTS): śmietniki, latarnie, ławki, zieleń, plac zabaw,
automaty, technika, małe pojazdy. Powstają GENERATOREM W BLENDERZE (prop = funkcja ziarna, parametrów i stylu frakcji),
three.js tylko je rozstawia PRZEPISEM z ziarna jako partie instancji (jeden rysunek na rodzaj propa). Umowa jest
zgodna z umową budynków (`dema/budynki-miasta/README.md`): ta sama skala, te same id materiałów i świateł, dane
w `COLOR_0`, lista `lampy`.

Stan (krok 1, 2026-12-02): styl `neon`, jedno podwórko osiedla. Style `terra`, `mars`, `zlom` i kolejne miejsca
(ulica, dachy, przemysł, pojazdy, wojsko) — po ocenie użytkownika.

- Strona pokazu: `dema/propy-miasta.html` (`?ziarno=<liczba>` — inny układ tego samego podwórka, `?pora=dzien|noc`,
  `?widok=izo|ulica`). Klawisze: N — dzień / noc, U — inny układ (ziarno + 1), 1 — niska izometria, 2 — poziom
  ulicy (oczy 1,7 m), F — widok startowy; mysz — obrót, Shift albo prawy przycisk — przesuw, kółko — zbliżenie.
  Zrzuty: `node scripts/webgpu/propy-zrzuty.mjs` → `.tmp/propy-miasta/` (13 kadrów, `stats.json`, `raport.json`).
- Modele: `dema/propy-miasta/modele/propy-<styl>.glb` + `propy-<styl>.json` (manifest zestawu) oraz tło pokazu
  `podworko-<styl>.glb` + `.json` (ściany podium wokół podwórka).
- Skrypty generatora (POZA GITEM, katalog bywa czyszczony): `.tmp/blender/propy-miasta/` — `README.md` tam opisuje
  uruchomienie mostu Blendera (port 47843) i odbudowę zestawu.

## Skala i układ

1 jednostka = 1 m. Układ propa (Blender): +X = przód (strona użytkowa), +Z = góra, początek = KOTWICA. W pliku glTF
góra = +Y (X bez zmian, Z pliku = −Y Blendera). Wszystkie pozycje w manifestach są w układzie Blendera.

Kotwice (`kotwica` w manifeście):

| Kotwica | Początek układu propa | Jak stawiać |
|---|---|---|
| `grunt` | grunt pod środkiem propa | dowolnie; obrót wokół pionu |
| `przy_scianie` | grunt pod środkiem propa | tyłem (−X) do ściany, plecy w odległości `−rzut.min[0]` od lica |
| `sciana` | punkt na licu ściany (prop wystaje w +X) | +X = od ściany; `tunel_dostaw` na gruncie, `kinkiet` i `szyld` na wysokości montażu (początek = spód propa) |
| `srodek_luku` | środek łuku (ławka na łuku: wariant 1 — promień 3 m wokół donicy, wariant 2 — promień 5 m wokół fontanny) | początek w środku okrągłego obiektu, obrót wybiera stronę; siedzisko zwrócone do środka |

## Umowa pliku zestawu (`propy-1`)

- `propy-<styl>.glb`: węzły `prop__<nazwa>` (rodzina z wariantami: `prop__<rodzina>-<nr>`), każdy w początku układu,
  każdy = JEDNA siatka z jednym materiałem pliku `prop` (materiał glTF nie służy do rysowania).
- `COLOR_0` (VEC4, liniowo) — jak w budynkach: R = ton elementu × 0,5 + 0,5, G = id materiału / 15, B = rodzaj
  światła / 8, A = ziarno światła 0…1 (0 = powierzchnia bez światła). Wartości id stałe na trójkącie.
- Materiały 0…12 = paleta budynków stylu (0 beton, 1 beton ciemny, 2 pancerz, 3 pancerz ciemny, 4 stal, 5 szkło,
  6 akcent, 7 miedź, 8 okna, 9 oprawa, 10 grunt, 11 ogród, 12 ściana 2); propy dodają 13 `woda`, 14 `lisc`,
  15 `tworzywo` (jasny kompozyt mebli). Tabela barw (liniowo), szorstkości i metalu: `materialy` w manifeście.
- Światła jak w budynkach: 1 okna, 2 lampa ciepła, 3 lampa biała, 4 lampa czerwona, 5 neon A, 6 neon B, 7 żar
  (`swiatla` w manifeście). Zasada stylu `neon`: światło zwykłe (ciepłe lampy), neon tylko akcentem (cienkie linie,
  ekrany, szyldy). Emiter nocą świeci w HDR (> 1), za dnia jest jasną oprawą pod progiem bloomu.
- GASZENIE: światło propa to maska w siatce (B > 0) i wpisy `lampy` — strona mnoży emisję i lampy jednym mnożnikiem
  egzemplarza (`moc` 0…1), więc gra może zgasić pojedynczy prop albo całe podwórko.
- `propy` w manifeście — dla każdego węzła: `nazwa` (węzeł), `rodzina`, `wariant`, `kategoria`, `kotwica`, `opis`,
  `trojkaty`, `rzut` (`min`, `max` — prostokąt rzutu [x, y], `r` — promień rzutu od kotwicy), `wysokosc`, `dol`
  (najniższy punkt; < 0 tylko dla propów ściennych), `lampy`.
- `lampy`: `{ p: [x, y, z], barwa, moc, zasieg, swiatlo }` w układzie propa — lampy rzucające światło, liczone
  analitycznie jak w budynkach: oświetlenie = moc · n·l / (d² + 1), gładko do zera na `zasieg`, bez cieni. Pozycje są
  wirtualne (nad oprawą albo pod daszkiem). Oprawa bez wpisu tylko świeci (emisja + bloom).
- Okna (tylko tło podwórka): `TEXCOORD_0` w komórkach 3,4 × 4 m jak w budynkach.

## Tło pokazu: `podworko-<styl>`

Podwórko 74,8 × 54,4 m (11 × 8 przęseł po 6,8 m) między ścianami podium wysokości 16 m. Cztery węzły
`bryla__sciana_n|s|e|w` (strona chowa ściany od strony kamery). Lico słupów = płaszczyzna ściany (kotwice ścienne).
JSON: `wymiary` (`hx`, `hy`, `wysokosc`, `grubosc`, `modul`), `sciany` (środek, normalna do wnętrza), `przesla`
(`sciana`, `nr`, `typ`: `witryna` | `wejscie` | `sluzbowe` | `dostawy` | `brama`, `p` — środek przęsła na licu, `kat`
— kierunek do wnętrza [rad], `szer`), `slupy` (`p`, `kat`), `brama` (przejazd na ulicę, ściana południowa), `lampy`
(układ podwórka). Pas nad parterem (z 4,0–4,7 m) to miejsce szyldów; pod `dostawy` staje `tunel_dostaw`.

## Zestaw drzew (`drzewa-1`, 2026-12-07)

Drzewa lasów i zieleni miasta (strona złożona `dema/miasto-razem.html`; rozmieszczenie `src/game/cityPlan/lasy.js`, obraz
`dema/budynki-miasta/lasy3D.js`) to OSOBNY zestaw z własnego generatora w Blenderze: `modele/drzewa-<styl>.glb` +
`drzewa-<styl>.json`. Skrypty generatora (poza gitem): `.tmp/blender/drzewa-miasta/` (README tam; most Blendera bez okna,
port 47981).

- Gatunki (`gatunki` w manifeście; `grupa`) — 30 pozycji: `dab` ×3 i `brzoza` ×3 (`lisciaste`), `topola` ×2 (`smukle`),
  `swierk` ×3 i `sosna` ×3 (`iglaste`), `krzew` ×3 (`krzew`; trzeci kwitnie), `podszyt` ×3 (`podszyt`: paproć, młody
  świerk, kępa siewek), `runo` ×4 (`podszyt`: kłoda z mchem, pniak, głaz, suchy pień) oraz Z DODATKU EASY TREE: `buk` ×4
  (`lisciaste`: rozłożysty, wysoki, kulisty, młody) i `suche` ×2 (`martwe`: sam szkielet gałęzi). Drzewa 11–23 m, krzewy
  1,5–2,7 m, podszyt 0,7–2 m.
- Drzewa z Easy Tree (dodatek Blendera z extensions.blender.org, GPL-3.0, autor Jacob Johnston; grupa węzłów geometrii
  „Simple Tree Generator”): dodatek daje drzewo o 200–570 tys. trójkątów z liśćmi-kartkami na teksturze, więc do zestawu
  idzie tylko jego KSZTAŁT — szkielet gałęzi odczytany z atrybutów siatki (`basePos` pierścieni rur) przebudowany na
  rury low-poly i położenia liści pogrupowane k-średnimi w kępy-otoczki tego zestawu. Siatek, tekstur ani materiałów
  dodatku w pliku nie ma.
- Węzły `drzewo__<gatunek>-<wariant>__lod<k>`, każdy w początku układu (kotwica = grunt pod pniem), jedna siatka:
  k = 0 model (160–540 trójkątów; krzew i podszyt ≤ 200), 1 uproszczony (70–200: kępy łączone w grupy, pień 4-kąt),
  2 daleki (20–32: jedna gładka bryła korony + pień 3-kąt; iglaki — dwa stożki). Trzy poziomy powstają z tego samego
  opisu drzewa, więc obrys i objętość korony się zgadzają.
- `COLOR_0` (VEC4, liniowo) — INNE znaczenie niż w propach: R = ton × 0,5 + 0,5 (wypieczone cieniowanie −1…1 na
  wierzchołek: spód i wnętrze korony ciemne, wierzch jasny; jasność = 1 + ton × `tonK`), G = id materiału / 15 (WŁASNA
  paleta drzew — `materialy` w manifeście drzew: kora, kora brzozy i sosny, liście, igły, krzew, kwiat, paproć…; pole
  `zielen` = materiał dostaje odcień egzemplarza i plamistość liści), B = waga kołysania wiatrem 0…1 (0 przy ziemi,
  1 na końcach korony), A = 1 (wolne). Bez `TEXCOORD_0`, bez świateł.
- `drzewa` w manifeście — dla każdego gatunku-wariantu: `nazwa` (`<gatunek>-<wariant>`), `gatunek`, `grupa`, `wariant`,
  `wysokosc`, `rKorony` (od osi korony `srodekKorony`), `zKorony` [dół, góra], `rPnia`, `rzut` (`min`, `max`, `r`),
  `lod` [{ `wezel`, `trojkaty` } × 3].
- Drzewa propów `drzewo-1…3` (w kracie z lampkami) zostają dla placów miejskich; trawniki, parki, wyspy rond i lasy
  biorą gatunki z tego zestawu.

## Zestaw stylu `neon` (krok 1)

Tabela propów z liczbą trójkątów: `propy` w `modele/propy-neon.json` (generowana przy eksporcie).
