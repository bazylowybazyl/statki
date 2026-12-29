---
paths:
  - "src/okrety-szkielet/naped/**"
  - "src/gra/naped/**"
  - "src/gra/planeta21/ziemiaLotu.js"
  - "src/data/driveModes.js"
  - "src/okrety-szkielet/walka/walka.js"
  - "src/audio/silnikiAtlasa.js"
  - "tests/hiper*.test.mjs"
---

# Hipercruise ręczny (O)

- F2 → „Hipercruise ręczny (O)” → „Swobodny lot” (domyślnie) / „Dawny”. Wybór działa od następnego włączenia O.
  Tymczasowe porównanie czeka na ocenę tempa i sterowania przez użytkownika. Dotyczy tylko rozkazu ręcznego.
  TRAVEL TO z celem używa własnego profilu, warp ma osobny automat.
- Tymczasowy start F2 → „Lot planetarny” → „Ziemia · oblot POI (200 km)” do oceny kadru i tempa przy POI.
  Ustawia kurs na kapsułę 17 i Buenos Aires. F9 powtarza start. Zwykłe miejsce startu gry pozostaje bez zmian.
- Start pod O po wyjściu ponad próg podróży planety (nad Ziemią 137 km). Pełne przyspieszenie narasta przez 2 s.
  W zwiększa nastawę od 20 km/s, S ją zmniejsza. Tempo jest proporcjonalne do nastawy z małym zapasem przy zerze.
  Puszczenie zostawia nastawę. Przytrzymanie S do zera kończy lot i blokuje wsteczny do zwolnienia S. Ponowne O hamuje
  do zera. A/D skręcają z narastającym wychyleniem i ograniczeniem prędkości w zakręcie. Strzałki pochylają dziób i
  obracają wokół osi kadłuba. Spacja poziomuje. R/F dodają niezależny pion do 60 km/s względem horyzontu gracza.
  Pierwsze F wyrównuje nad strefą omijania (nad Ziemią 139,5 km). Aby zejść, puść F przy progu i ponownie przytrzymaj
  przez 0,55 s. Hipercruise wyhamuje, dalej F obsługuje zwykły lot.
- Stan `NapedGracza.reczny3D` w rdzeniu (`naped/hiperReczny.js`). Przy pełnym lokalnym horyzoncie do `KRES` poziomy
  lot prowadzi po wielkim kole. Prędkość kroku wyznacza cięciwa łuku, obrót kadłuba korzysta z pełnej pozy w 3D.
  W przestrzeni utrzymujemy kierunek w świecie. Parametry `HIPER_RECZNY` w `src/data/driveModes.js` obowiązują niezależnie
  od skali układu. Limit na orbicie wynosi 300 km/s i najwyżej 3°/s, w pustce 600 km/s. Zwiększenie limitu po odlocie
  zostawia nastawę pilota. W locie i przy hamowaniu działają bezpieczniki kul i dysków.
- Wrogi okręt w promieniu 12 km uniemożliwia start i przerywa lot. Trafienie także w tarczę powoduje przechwyt
  z czterokrotnym hamowaniem (`HYPERCRUISE_TUNE`, `blokadaHipera`, reguła `walka-3d`). Gracz jest widoczny i trafialny.
  Powyżej 2 km/s omijamy fizyczny styk. W wariancie „Dawny” bezpiecznik kuli działa też przy wyjściu pod O/S.
- Przy aktywnych kolizjach ringu `podejscieRingu.js` wyznacza limit na torze przecinającym konstrukcję i oddaje
  stery przed zabudową. Pierwszy etap obejmuje oblot Ziemi i POI. Prowadzenie do bramy i obrót horyzontu przed
  ringiem są odłożone do drugiego etapu (reguła `kolizje-ringu`).
- HUD z migawki `hiper` podaje prędkość, nastawę, limit, drogę i koniec hamowania. Skan X ma pierwszeństwo.
  Prowadzi ta sama kamera za rufą co w zwykłym locie, w bazie sterów, z horyzontem w górnej jednej trzeciej (`kadr/czynnosci.js`,
  reguła `kamera`); z prędkością oko się odsuwa, a pole widzenia rośnie. Strugi MAIN i dźwięk silników reagują na gaz,
  niebo pozostaje nieruchome.

## Walka i dźwięk

- Ręczny hipercruise. `_obrys` obejmuje przemieszczenie gracza w kroku, aby pocisk na jego drodze dotarł do testu
  ruchu względnego. Trafienie w kadłub, tarczę, cięcie i fala bomby zapisują na okręcie `ostatnieTrafienie` po
  przyroście czasu sceny. `krokNapedu` odczytuje ten czas na początku kolejnego kroku, także po wyczyszczeniu zdarzeń
  obrazu. Przechwyt i blokadę startu sprawdza `node --test tests/hiperWalka.test.mjs`.
- Ręczny hipercruise 3D (`napedStan.tryb === 'hiper'`, `hiper.reczny3D`) zachowuje dźwięk silników także podczas prowadzenia kinematycznego. Pętle MAIN i dopalacza grają z rufy niższym tonem rosnącym z prędkością. Moc zależy od `hiper.gaz` i sprawności silników. Hamowanie wygasza strugi, powrót ciągu pomija impuls zapłonu. Obowiązuje F2 → „Głośność silników”. Hipercruise odcinka TRAVEL TO i dawny ręczny pozostają ciche w locie.
- W swobodnym hipercruise działa dźwięk walki. Powyżej 2 km/s `duch` pomija fizyczny styk, lecz pociski wciąż mogą trafić gracza.

## Jak sprawdzić

- `node --test tests/hiperReczny.test.mjs tests/hiperObraz.test.mjs tests/hiperWalka.test.mjs tests/podejscieRingu.test.mjs tests/dawnyHiperWyjscie.test.mjs`
  sprawdza oblot nad biegunami przy 60 i 120 Hz, stery, kamerę, przechwyt, wyjście i ochronę przy ringu.
  `node scripts/webgpu/hipercruise-gra.mjs` sprawdza lot na 200 km nad dwoma POI, skan X i wybór w F2.
  Zrzuty i raport trafiają do `.tmp/hipercruise/gra/`.
