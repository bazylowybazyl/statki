---
paths:
  - "src/gra/mapa/**"
  - "tests/mapaGry.test.mjs"
  - "src/gra/wezwania/**"
  - "src/okrety-szkielet/wezwania/**"
  - "tests/wezwaniaGry.test.mjs"
  - "src/gra/uzbrojenie/**"
  - "tests/uzbrojenieGry.test.mjs"
  - "src/gra/interfejs/ekran.js"
  - "src/gra/interfejs/arkusz.js"
  - "assets/interfejs/**"
  - "scripts/blender/sylwetki_wezwan.py"
---

# Ekrany nowej gry: mapa układu (M), wezwania okrętów (G), uzbrojenie w doku

> Reguła obszaru. Pas walki, znaki, barwy frakcji, pismo i skala — reguła `interfejs-gry`. Napęd i cele podróży — `naped-gry`, AI i strony —
> `ai-gry`, dok — `dok-okretu`. Stan i zasady w czasie teraźniejszym.

## Decyzje użytkownika (2026-12-25)

- MAPA: żadna z propozycji nie przeszła, bo „sa zbyt upakowane - za male - nie oddaja ogromu ukladu slonecznego”. Dlatego skala jest prawdziwa
  (1:1), planety to te z gry, a lot kamery pokazuje, jak daleko jest do celu.
- WEZWANIA: „w stylu empire at war - ikonki/sylwetki statkow przeciagane do gry - tam gdzie rpzeciagniesz tam sie pojawia statek. Przyzwanie calej
  floty albo na pozycje gracza albo rysowane na mapie”.
- UZBROJENIE: „pokzac 3d model z 3d turretami podzialem na klasy nie 1,2,3 tylko Main,special,aux”, przeciąganie jak w dawnym ekranie stacji
  („sama mechanika przeciagania niech posluzy ci za wzor”, nie wygląd). Czwarta klasa MISSILE na rakiety jest decyzją sesji.
- Wchodzą do gry jako domyślne, bez przełącznika F2.

## Wspólne

- EKRAN na całym oknie: `otworzEkran(id, zamknij)` (`interfejs/ekran.js`) — jeden naraz, chowa pas i panele gry (`body[data-ekran]`). WARSTWA:
  `otworzWarstwe(id, zamknij)` — leży nad walką i niczego nie chowa. Esc zamyka najpierw warstwę, potem ekran. Moduł nie łapie Esc sam.
- SCENA 3D EKRANU: `ctx.scenaEkranu = { scena, kamera }` → pętla rysuje ją przez `Core3D.renderZone(scena, kamera, true)` zamiast świata, tym samym
  rendererem i postem. Trzeci argument puszcza macierze i klatkę efektów świata, bo gra pod ekranem biegnie dalej. Przy zamknięciu `null`.
- PAMIĘĆ: ekran nie ma drugiego kompletu tekstur ani geometrii. Mapa bierze obiekty tekstur planet z gry, uzbrojenie geometrie płyt i wież.
  Po wczytaniu strona oddaje kopie, które są już na karcie (`src/gra/pamiec.js`): `.array` geometrii okrętów są puste, a pola obrazu
  w `d.glb.partie[]` rzucają błąd z nazwą. Ekran budowany w biegu rysuje więc TE SAME obiekty geometrii i atrybutów, a co musi z nich policzyć,
  liczy w `start` modułu. Lekka gra oddaje kopie tak samo, więc pomyłkę widać od razu.
- PIPELINE'Y: zestaw siatek ekranu jest stały i idzie do rozgrzewki; otwarcie ekranu nie kompiluje niczego w klatce.
- DOM z `utworzSekcje(nazwa, css, naRozmiar)` (`arkusz.js`), wymiary przez `U(n)`, kolory Marsa (zamienia je `przebarw`). Guziki nie biorą fokusu.

## Mapa układu (`src/gra/mapa/`)

- M otwiera i zamyka. Kamera startuje przy własnym okręcie i pokazuje cel; „Cały układ”, „Mój okręt”, kółko i przeciąganie. Linijka na dole to
  odległości od Słońca bez ściskania. Cel to TEN SAM wybrany cel napędu (`naped.wybrany()`), więc N / B, kursor w świecie i mapa zawsze się zgadzają;
  Enter i duży guzik wysyłają TRAVEL TO tą samą drogą. Stery gracza milczą pod mapą, bo przerwałyby podróż.
- JEDNOSTKA: kilometr od Słońca, liczby w double, oko w zerze sceny. Ciało ma prawdziwą wielkość, ale nigdy mniej niż kilka pikseli (`rozstaw.js`).
- GŁĘBIA: bufor 24 bity nie obejmuje 900 km i 5 mln km naraz, więc każde ciało ze swoim otoczeniem dostaje własny kawałek głębi (skala razem
  z odległością od oka). Nowa rzecz na mapie → przez `rozstaw.js`, nie własną pozycją.
- PEŁNE MAPY planety (8K) trzyma najwyżej jedno ciało — to, które zajmuje duży kawałek ekranu (`mapyPlanet.trzymaj`).
- Planeta z reguł (Ziemia, Merkury, Luna) nie ma tekstur: jej kula czyta kafle gry, a otwarta mapa przejmuje ich wybór (`trzymajKafle`, reguła `planety-z-regul`).
- Czyste: `dane.js`, `rozstaw.js`, `kamera.js`, `widoki.js`. Rzut `kamera.js` = rzut sceny, więc podpis leży na ciele.

## Wezwania (`src/gra/wezwania/`, rdzeń `src/okrety-szkielet/wezwania/`)

- G otwiera warstwę (kamera sama przechodzi na widok z góry i wraca po zamknięciu): po lewej karty rezerwy, po prawej „Cała flota do mnie”, „Narysuj szyk” i skrzydło (okręty na polu: Przy mnie / Zostań /
  Odeślij). Kartę przeciąga się w pole albo na radar; klik zaznacza kilka, kółko obraca niesiony szyk. Zapowiedź to hologram z kursem i odliczaniem.
- Wezwane okręty są zawsze po stronie gracza (`tn`), również gdy pilotuje okręt Złomiarzy. Rezerwę wyznacza frakcja okrętu gracza.
  Terra Nova wzywa Pancernik TN, Niszczyciel TN i Velox, Złomiarze Bellatora, Hastę i Custosa, a Mars okręty Marsa. Panel bitew testowych (`[`) jest osobny
  i rezerwy nie rusza. F9 odtwarza rezerwę, zniszczony okręt do niej nie wraca. Upuszczony dalej niż 6 km od gracza czeka tam („Zostań”), a zawołany
  „Przy mnie” dostaje pierwsze wolne miejsce szyku; upuszczony bliżej od razu trzyma się gracza.
- RDZEŃ: `wezwania.js` (rezerwa, odliczanie w czasie gry), `szyk.js` (miejsca, rozsuwanie kształtów), `dolot.js` (wyjście z warpa ZA miejscem
  i hamowanie dokładnie do niego; wolny korytarz od okrętów, ciał, ringu i pierścieni, inaczej krótszy dolot, inny kurs albo odmowa z powodem),
  `eskorta.js` (AI bez celu trzyma miejsce przy graczu; z wrogiem w zasięgu walczy jak każdy). Zmiana świata tylko rozkazami `ctx.F`.
  Odstęp szyku (`ODSTEP`) musi być większy od odstępu toru dolotu (`ZAPAS`), inaczej okręt nie ma jak stanąć obok sąsiada. Wezwany okręt bez
  gracza, za którym mógłby lecieć (skok, dok), stoi z ciasnym odstępem szyku: strefy unikania taranu z mózgu rozpychałyby całą flotę. Dwa takie same
  okręty zamieniają się miejscami w szyku, gdy im tak bliżej (`_zamien`), żeby nikt nie przecinał drogi graczowi.
- W RINGU ściany zna dokładnie prześwit reżysera kadru (`teren.js` → `ctx.kam.ring.rezyser.P`). „Cała flota do mnie”: okręt, którego miejsce przy graczu
  zajmuje ściana, staje w najbliższym wolnym (`_obok`), a miejsce w szyku pamięta. Upuszczony wprost w ścianę dostaje odmowę z powodem.
- ESKORTA W RINGU leci KOLUMNĄ PO ŚLADZIE gracza (`kolumna.js`), bo tylko tam na pewno nie ma ścian: dwa rzędy za rufą, każdy po swojej stronie
  i w tej kolejności, w jakiej leciał. Miejsca, do którego ślad jeszcze nie sięga, nie ma (okręt czeka i przepuszcza gracza bokiem), przed łukiem
  ciężkie okręty zwalniają. Wewnętrzny rząd liczy prędkość z mniejszego promienia swojego łuku. Gdy gracz zawróci w miejscu, kolumna robi mu przejście. Do szyku wraca po kolei, za ringiem, gdy gracz leci wolniej niż
  300 j./s. Płytę ringu rdzeń zna z kuli napędu (`plyta`, `naped/kule.js`). Ściany są prawdziwe (reguła `kolizje-ringu`): po zamiarze eskorty mózg woła
  `ogladajRing`, który tylko przycina prędkość ku ścianie, więc sama kolumna musi prowadzić drogą bez ścian. Zmieniasz kolumnę albo dolot → test na
  prawdziwym ringu ze statkami ruchu: `HULLFALL_TESTY_DLUGIE=1 node --test --test-name-pattern="prawdziwy ring" tests/wezwaniaGry.test.mjs`.
- OBRAZ PRZYLOTU (`przylot.js`): światło narasta w punkcie wyjścia, okręt pojawia się w błysku. Sylwetki: `assets/interfejs/pole/` (12 kursów na model).
  Dla Złomiarzy przygotuj `node scripts/zlomiarze-podglad.mjs`, dla eskorty TN zapisz sceny Blendera (opis w `scripts/blender/sylwetki_wezwan.py`).
  `blender --background --factory-startup --python-exit-code 1 -P scripts/blender/sylwetki_wezwan.py` rysuje obie trójki w `.tmp/sylwetki-wezwan/`.
  Po sprawdzeniu skopiuj WebP do `assets/interfejs/pole/`. Szerokość kadru z wiersza `KADR` trafia do `src/gra/wezwania/sylwetki.js`.

## Uzbrojenie w doku (`src/gra/uzbrojenie/`)

- Wejście z panelu doku (część „Uzbrojenie”), tylko gdy okręt stoi (`faza` = 'stoi'). Po lewej magazyn, po prawej gniazda w klasach MAIN (1) /
  SPECIAL (2) / MISSILE (3) / AUX (obrona punktowa), między nimi okręt 3D z prawdziwymi wieżami.
- PRZECIĄGANIE: broń na kafel, na nazwę klasy albo wprost na kadłub (doskakuje do najbliższego pasującego gniazda); „Naraz” — jedno, para burt, cała
  klasa. Gniazdo nigdy nie jest puste: „zdjęcie” cofa zaplanowaną zmianę.
- ZAMONTUJ (Enter — moduł przejmuje go na czas ekranu) zamyka ekran i wysyła rozkazy `dok('bron', …)` jeden po drugim (`KolejkaMontazu`), bo dok
  przyjmuje jedną broń na listę gniazd, a sam montaż pokazuje świat gry. Plan żyje do odlotu.
- Ikonę broni rysuje scena z jej modelu 3D; broń bez własnego modelu (rakiety spod klap) dostaje ikonę pierwszej broni swojej klasy z `MAGAZYN`.
- POBÓR MOCY to energia strzału na czas przeładowania (`poborBroni`), obok mocy reaktora okrętu i bez obrony punktowej; ponad reaktor na pomarańczowo.
- Co pasuje na gniazdo, siła, cena i czas — z rdzenia (`okrety-szkielet/dok/uzbrojenie.js`), zasięg ze sceny walki. Portfela w grze nie ma: cena jest
  tylko pokazana.

## Jak sprawdzić

- `node --test tests/mapaGry.test.mjs tests/wezwaniaGry.test.mjs tests/uzbrojenieGry.test.mjs`.
- Szybko, bez kolejki Chrome: `scripts/webgpu/gra-lekka.html?gpu=1&planety=1` (reguła `interfejs-gry`, „Jak sprawdzić”). Ekran uzbrojenia bez doku:
  `__gra.uzbrojenie.otworz(true)`.
- W grze: `node scripts/webgpu/interfejs-gra.mjs --sceny mapa,wezwania,uzbrojenie`.
- Sprawdzenie obu rezerw w grze obejmuje `--sceny start,wezwania --okret bellator` przy R01 i `--sceny start,wezwania --okret pancernik-tn --start kosmos`
  w dawnym układzie bez stoczni. Kamera przy bramie patrzy prawie poziomo. Przy przeciąganiu karty na pole wybierz punkt poniżej horyzontu, w zasięgu `PoleWezwan.naSwiat`.
