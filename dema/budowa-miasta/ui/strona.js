// Elementy strony budowy miasta: dawny panel (`budowa-miasta.js` czyta z niego stan, a pasek jest jego skórą), etykieta
// przy kursorze, linia podpowiedzi i kurtyna. Wstawia je strona budowy i strona lądowania, więc oba wejścia mają ten sam panel.
const CSS = `
  #panel, #panel-start, #pasek, #kurtyna { font: 12px/1.35 "Segoe UI", system-ui, sans-serif; color: #dde4ea; user-select: none; }
  #root { position: fixed; inset: 0; }
  #root canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; outline: none; touch-action: none; cursor: crosshair; }
  #root canvas.ciagnie { cursor: grabbing; }
  #panel { position: fixed; left: 10px; top: 10px; z-index: 40; width: 236px; padding: 8px; background: #080c12e0; border: 1px solid #b0c8d826; border-radius: 6px; }
  #panel h3 { margin: 6px 0 4px; font-size: 11px; font-weight: 600; color: #8fa3b3; text-transform: uppercase; letter-spacing: .04em; }
  #panel h3:first-child { margin-top: 0; }
  #panel .rzad { display: flex; flex-wrap: wrap; gap: 4px; }
  #panel button { flex: 1 1 auto; background: #10161f; color: #dde4ea; border: 1px solid #2c3d4d; border-radius: 4px; padding: 4px 7px; font: inherit; cursor: pointer; }
  #panel button:hover { border-color: #ffb070; }
  #panel button.wl { border-color: #ffb070; background: #1d2633; }
  #g-poziom span { flex: 2 1 auto; align-self: center; text-align: center; color: #e6eef6; font: 11px ui-monospace, Consolas, monospace; }
  #g-poziom.nieaktywne, #g-czas.nieaktywne { opacity: .45; }
  #panel button:disabled { opacity: .4; cursor: default; }
  #panel button .kropka { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 5px; vertical-align: 0; }
  #pasek { position: fixed; left: 50%; bottom: 12px; transform: translateX(-50%); z-index: 40; max-width: 76vw; padding: 6px 12px; background: #080c12d8; border: 1px solid #b0c8d826; border-radius: 6px; text-align: center; pointer-events: none; }
  #pasek .podpowiedz { color: #dde4ea; }
  #pasek .stan { margin-top: 2px; color: #8fa3b3; font: 11px ui-monospace, Consolas, monospace; }
  #pasek .blad { color: #ff8a70; }
  #dlugosc { position: fixed; z-index: 45; padding: 2px 7px; background: #080c12d0; border: 1px solid #b0c8d840; border-radius: 4px; color: #e6eef6; font: 12px system-ui, sans-serif; pointer-events: none; display: none; width: max-content; max-width: 380px; }
  #errors { position: fixed; left: 50%; bottom: 70px; transform: translateX(-50%); z-index: 80; max-width: 80vw; max-height: 40vh; overflow: auto; padding: 8px 10px; background: #2a0b0bee; border: 1px solid #a33; border-radius: 6px; font: 11px ui-monospace, Consolas, monospace; white-space: pre-wrap; display: none; }
  #kurtyna { position: fixed; inset: 0; z-index: 70; display: flex; align-items: center; justify-content: center; background: #0b0c0b; transition: opacity .25s ease; }
  #kurtyna div { padding: 10px 16px; background: #080c12d8; border: 1px solid #b0c8d826; border-radius: 6px; }
  #kurtyna.gotowe { opacity: 0; pointer-events: none; }
  body.czysto #panel, body.czysto #pasek, body.czysto #panel-start { display: none; }
  body.czysto #kurtyna { transition: none; }
  body.tryb-lot :is(#panel, #panel-start, #pasek, #dlugosc) { display: none !important; }
`;
const HTML = `
<div id="panel">
  <h3>Droga</h3>
  <div class="rzad" id="g-klasa">
    <button data-klasa="dojazd" title="Dojazd: 1 + 1 pas, 14 m — poziom zabudowy 1 (niska)">Dojazd</button>
    <button data-klasa="ulica" title="Ulica: 2 + 2 pasy, 26 m — poziom 2 (średnia)">Ulica</button>
    <button data-klasa="aleja" title="Aleja: 3 + 3 pasy z pasem zieleni, 60 m — poziom 3 (wysoka)">Aleja</button>
    <button data-klasa="arteria" title="Arteria: 4 + 4 pasy z pasem zieleni, 70 m — poziom 4 (MEGA)">Arteria</button>
  </div>
  <div class="rzad" id="g-ksztalt" style="margin-top:4px">
    <button data-ksztalt="prosta" title="Prosta: klik — początek, klik — koniec (następna zaczyna się na końcu; Esc / PPM — koniec)">Prosta</button>
    <button data-ksztalt="luk" title="Łuk: klik — początek, klik — koniec, ruch — wygięcie, klik — położenie">Łuk</button>
    <button data-ksztalt="krzywa" title="Krzywa: wciśnij i prowadź kursor, puść — położenie">Krzywa</button>
    <button id="n-siatka" title="Siatka budowy: końce dróg i środek ronda przyciągają się do węzłów, kierunek blisko osi albo 45° — zablokowany (wyłączona — wolne rysowanie)">Siatka</button>
  </div>
  <div class="rzad" id="g-poziom" style="margin-top:4px" title="Poziom końca drogi: most nad drogą, tunel pod drogą i strefą. Początek bierze poziom drogi, do której się przyczepia; pochylnia najwyżej 8% (dojazd, ulica) albo 6% (aleja, arteria).">
    <button id="p-nizej" title="Poziom końca drogi niżej (N): tunel — co 6 m, do −2">▼ N</button>
    <span id="p-poziom">grunt</span>
    <button id="p-wyzej" title="Poziom końca drogi wyżej (M): most — co 6 m, do +3">▲ M</button>
  </div>
  <h3>Rondo</h3>
  <div class="rzad" id="g-rondo">
    <button data-rondo="kolo" title="Rondo okrągłe (oś pierścienia 80 m) — klik na skrzyżowaniu albo na drodze">Koło</button>
    <button data-rondo="elipsa" title="Rondo eliptyczne (118 × 78 m, dłuższa oś wzdłuż najszerszej drogi)">Elipsa</button>
  </div>
  <h3>Strefy (klik — wylanie, przeciągnięcie — prostokąt komórek)</h3>
  <div class="rzad" id="g-strefa">
    <button data-strefa="mieszkaniowa" title="Mieszkaniowa: pierzeja kamienic po łuku drogi z podwórkiem"><span class="kropka" style="background:#3fae4a"></span>Mieszkaniowa</button>
    <button data-strefa="handlowa" title="Handlowa: niskie bloki z witrynami i halą (na razie stary zestaw) i kamienice z ekranami"><span class="kropka" style="background:#4a78e8"></span>Handlowa</button>
    <button data-strefa="przemyslowa" title="Przemysłowa: place składowe z hangarami i dźwigami (na razie stary zestaw, działki 224 × 154 m)"><span class="kropka" style="background:#e8b03a"></span>Przemysłowa</button>
    <button data-strefa="biurowa" title="Biurowa: wieże kupionego generatora (poziom 3–4), niżej kamienice z ekranami"><span class="kropka" style="background:#9a52d8"></span>Biurowa</button>
    <button data-strefa="wyczysc" title="Wyczyść komórki: klik — stykające się komórki tego samego typu po tej stronie drogi, przeciągnięcie — prostokąt">Wyczyść</button>
  </div>
  <h3>Budowle (usługi i media — klik przy drodze, front do drogi)</h3>
  <div class="rzad" id="g-budowle"></div>
  <h3>Narzędzia</h3>
  <div class="rzad">
    <button id="n-klasa" title="Zmień klasę odcinka drogi pod kursorem na wybraną klasę (przyciski Drogi)">Zmień klasę</button>
    <button id="n-buldozer" title="Buldożer: usuwa odcinek drogi między skrzyżowaniami (rondo — w całości)">Buldożer</button>
    <button id="n-cofnij" title="Cofnij (Ctrl + Z)">Cofnij</button>
  </div>
  <h3>Wzrost zabudowy</h3>
  <div class="rzad" id="g-czas" title="Czas wzrostu: drukarki z cytadeli drukują budynki nowych stref działka po działce — pauza zatrzymuje budowę, 3× przyspiesza.">
    <button data-predkosc="0" title="Czas: pauza — drukarki i budowa stoją">Czas: pauza</button>
    <button data-predkosc="1" class="wl" title="Czas: 1× (czas rzeczywisty)">1×</button>
    <button data-predkosc="3" title="Czas: 3× szybciej">3×</button>
  </div>
  <div class="rzad" style="margin-top:4px">
    <button id="w-wzrost" class="wl" title="Wzrost — stopniowy: nowa strefa zaczyna od placów budowy, drukarki wylatują z cytadeli i drukują budynki od ziemi do góry, strefa zabudowuje się do poziomu 1 (niska; klasa drogi to sufit dalszego wzrostu). Od razu (dawne): zabudowa poziomu drogi stoi od razu, bez drukarek (zachowanie sprzed wzrostu).">Wzrost: stopniowy</button>
    <button id="w-ulepszenie" class="wl" title="Ulepszenie poziomu — rusztowanie: grupa budynków owija się rusztowaniem (płot, siatka budowlana), stare znikają dopiero zakryte, nowy budynek drukuje się pod osłoną, która rośnie razem z nim, a gotowy odsłania się, gdy rusztowanie opada. Rozbiórka (dawne): drukarki rozbierają stare na widoku, potem drukują nowe. Działa od następnej grupy przejścia.">Ulepszenie: rusztowanie</button>
    <button id="w-animacja" class="wl" title="Animacja budowy — nowa: drogi i domy buduje jedna ekipa z cytadeli w tych samych etapach (duch, plac, belka rozsuwana do szerokości, linia pracy, stygnięcie), droga powstaje od razu z krawężnikiem, chodnikiem i narożami, dom na łuku — po łuku. Dawna: poprzednia animacja.">Animacja budowy: nowa</button>
    <button id="w-drogi" class="wl" title="Budowa dróg — drony: położona droga stoi najpierw jako duch (półprzezroczysta, na swojej wysokości), drony z cytadeli lecą parą nad jej początek i kładą nawierzchnię wzdłuż; gotowa — grunt z drogą, skrzyżowania, latarnie. Od razu: droga stoi od razu (jak dawniej). Przy wzroście „od razu (dawne)” drogi zawsze od razu.">Drogi: drony</button>
  </div>
  <div class="rzad" style="margin-top:4px">
    <button id="w-ciag" title="Budowa domów — sam druk: drukarka stawia od razu gotowy dom; z kontenerem (próba): najbliższy kamerze nowy dom przechodzi cały ciąg. Drukarka robi konstrukcję z pustymi otworami, dźwigowy stawia kontener, drony wnoszą instalacje, okna, balustrady i urządzenia na dach, na końcu próba prądu.">Budowa domów: sam druk</button>
    <button id="w-ciag-pokaz" title="Kamera leci nad dom, który buduje się z kontenera (albo za chwilę zacznie)" style="display:none">Pokaż</button>
    <button id="w-ciag-raz" title="Ten sam dom wraca na plac i buduje się od nowa; gdy żaden jeszcze nie stanął, najbliższy gotowy" style="display:none">Jeszcze raz</button>
  </div>
  <h3>Widok</h3>
  <div class="rzad" style="margin-bottom:4px">
    <button id="w-kamera" class="wl" title="Kamera (K): swobodna 3D — perspektywa, PPM obraca i pochyla wokół punktu gruntu, ŚPM przesuwa, kółko przybliża do kursora, Q / E obracają płynnie; gry — rzut pochylony 40°, obrót co 90°.">Kamera: swobodna 3D</button>
  </div>
  <div class="rzad">
    <button id="w-pora" title="Dzień / noc (P)">Noc</button>
    <button id="w-niebo" title="Niebo nocą nad miastem (klik zmienia na następne): Droga Mleczna, Droga Mleczna i mgławica albo wielka mgławica." style="display:none">Niebo nocą</button>
    <button id="w-zachod" title="Obejrzyj miasto pod słońce. Kliknij ponownie, by wrócić do poprzedniego kadru i pory.">Zachód słońca</button>
    <button id="w-promienie" class="wl" title="Rozpraszanie promieni słońca w powietrzu w kamerze 3D">Promienie: tak</button>
    <button id="w-cytadela" title="Kamera nad cytadelę (Home)">Cytadela</button>
    <button id="w-orbita" title="Orbita: kamera odlatuje na orbitę planety — widać planetę i ślad miasta (drogi, budynki, nocą światła); z orbity „Wróć do budowy” — miasto w tym samym stanie." style="display:none">Orbita</button>
    <button id="w-cytadela-model" title="Cytadela — model: statek Iglica z Blendera ląduje na cokole (silniki hamujące, pył, klapy, wrota, korona) i stoi w mieście; dawna bryła: wieża zastępcza i dawne lądowanie. Przełączenie przeładowuje stronę (start z orbity od nowa)." style="display:none">Cytadela: model</button>
    <button id="w-przesun" title="Bez narzędzia: przeciąganie przesuwa widok (Esc)">Rozglądanie</button>
    <button id="w-obrot-l" title="Obróć widok o 90° przeciwnie do zegara wokół środka ekranu (Q)">↺ Obrót (Q)</button>
    <button id="w-obrot-p" title="Obróć widok o 90° zgodnie z zegarem wokół środka ekranu (E)">↻ Obrót (E)</button>
  </div>
  <div class="rzad" style="margin-top:4px">
    <button id="w-bliska" class="wl" title="Budynki z bliska — nowe: od zbliżenia ~2,5 px/m elementy pierzei mają model z prawdziwą geometrią (attyki, neony, szyldy, daszki sklepów, anteny) i ostrzejsze tekstury; dawne: zawsze skorupa (wygląd sprzed próby). Dotyczy pierzei klas n (kamienice 4–8 pięter) i w (8–14 pięter z trzonem z ekranami), bez wież h, MEGA i wież biurowych; w zestawie Terra Nova — bloków (loggie z meblami, złote linie, dach z urządzeniami) i wież-żagli h.">Budynki z bliska: nowe</button>
    <button id="w-las" class="wl" title="Las i wypełnienia — tak: wokół miasta las (bór, mieszany, liściasty: dąb, buk, brzoza, świerk, sosna, topola, krzewy, podszyt i runo) z polanami; droga, strefa, most i wykop tunelu wycinają go ze swojego rzutu (cofnięcie — las wraca); w strefach mieszkaniowych, handlowych i biurowych między budynkami trawniki, chodniki z ławkami i lampami, place zabaw, place, boiska, kąciki, rabaty i drzewa. Bez (dawne): wygląd strony sprzed lasu. Przełączenie przeładowuje stronę z tym samym miastem.">Las i wypełnienia: tak</button>
    <button id="w-drzewa" class="wl" title="Drzewa — z kartek (nowe): drzewa lasu i stref rysują się jako buki z kartek z teksturą liści (z bliska kartki z liśćmi, z daleka obrazki drzewa); liściaste w barwach koron, świerki i sosny w ciemnej zieleni boru; suche drzewa, krzewy i runo bez zmian. Dawne: modele drzew sprzed próby. Przełączenie przeładowuje stronę z tym samym miastem.">Drzewa: z kartek</button>
    <button id="w-barwy" class="wl" title="Barwy koron drzew z kartek — różnokolorowe: plamy zieleni (ciemnej, jasnej, oliwkowej), złota, pomarańczu, rudości i purpury, w kępach jak jesienią — także las z daleka; zielone: sama zieleń.">Korony: różnokolorowe</button>
    <button id="w-szklo" class="wl" title="Szkło w mieście — nowe: każda szyba okna stoi pod trochę innym kątem i odbija niebo oraz domy naprzeciwko, nocą światła okolicy, a przez sklepienie galerii handlowej widać pasaż z witrynami. Dawne: malowane szyby odbijające samo niebo.">Szkło w mieście: nowe</button>
    <button id="w-swiatlo" class="wl" title="Światło miasta — nowe: neony, ekrany, okna i latarnie oświetlają ulicę i ściany naprzeciwko, budynki je zasłaniają, a światło odbija się między ścianami; w dzień zaułki są ciemniejsze. Dawne: malowane plamy pod latarniami. Tymczasowy przełącznik do oceny.">Światło miasta: nowe</button>
    <button id="w-material" class="wl" title="Materiał budynków — nowy: płyty z fazą i fugą, nierówności z bliska, szczotkowany metal i złoto, żwir na dachach, delikatne ślady użytkowania. Dawny: gładkie barwy. Tymczasowy przełącznik do oceny.">Materiał budynków: nowy</button>
    <button id="w-ulica" class="wl" title="Ulica — nowa: asfalt, granitowy krawężnik i płyty chodnika na zdjęciach, z koleinami, łatami, pęknięciami, włazami i kratkami. Dawna: gładkie barwy. Tymczasowy przełącznik do oceny.">Ulica: nowa</button>
    <button id="w-tuz" class="wl" title="Detale budynków z bliska — tak: tuż przy kamerze budowle, domy i sklepy dostają gładkie łuki, prawdziwe ramy okien, balustrady, drabiny i żywopłoty z liśćmi. Nie: jeden poziom modelu na każdą odległość. Tymczasowy przełącznik do oceny.">Detale budynków z bliska: tak</button>
    <button id="w-grupy" title="Rysowanie domów — nowe: karta sama wybiera, które kawałki każdego domu narysować, a daleki dom to kilka pudeł w tej samej barwie. Dawne: cały dom w jednym z trzech modeli. Obraz ma być taki sam, różni się czas klatki. Próba.">Rysowanie domów: dawne</button>
    <button id="w-ogromne" hidden title="Wczytuje ogromne miasto do prób rysowania: ponad 20 tysięcy domów, 7,5 na 7,5 km. Zastępuje miasto, które teraz stoi. Czas miasta staje. Trwa ok. pół minuty.">Wczytaj ogromne miasto</button>
    <button id="w-bloom" title="Bloom w dzień — jak w grze: poświata od progu 0,9 (neony za dnia świecą mgiełką na cały budynek); słabszy: za dnia próg 2,0 — neony zostają, obraz ostrzejszy; noc bez zmian.">Bloom w dzień: jak w grze</button>
  </div>
  <div class="rzad" style="margin-top:4px">
    <button id="w-osiedla" class="wl" title="Osiedla — z drogami: w środku każdej dzielnicy są ulice osiedlowe z chodnikami, podjazdy do garaży, przejścia, latarnie i ławki, a każdy budynek ma dojazd i dojście. Dawne: blok obok bloku, bez dróg w środku. Przełączenie przebudowuje całe miasto pod rusztowaniami; miasto z dawnego zapisu zostaje dawne, dopóki go nie przełączysz.">Osiedla: z drogami</button>
    <button id="w-zestaw" class="wl" title="Wygląd strefy mieszkaniowej (klik — następny): Terra Nova — nowe (domyślny): budowle z naszego generatora bez tekstur, wspólny materiał, kilka wariantów na miejsce (bloki, szeregowce, pierzeja głęboka, kwartały, wieże, osiedla z mostami) i własny układ strefy; Terra Nova (wypiek): bloki z naszego generatora budynków (ciepła biel, zaokrąglone narożniki, loggie w grafitowych ramach, złote linie świecące nocą, dach z lądowiskiem i pergolą); megamiasto: dawne kamienice ze sklepami i neonami. Dotyczy pierzei klas n i w oraz wież h (w Terra Novie — wieża-żagiel z kaskadą tarasów); MEGA i pozostałe strefy bez zmian.">Mieszkaniowa: Terra Nova — nowe</button>
    <button id="w-zestaw-handel" class="wl" title="Wygląd strefy handlowej (klik — następny): Terra Nova — handel (domyślny): rząd sklepików i bloki handlowe przy ulicy (budowle z naszego generatora), w środku pawilony barów, supermarkety, galerie, wieże i centra handlowe (do czasu budowli z generatora — bryły zastępcze) — ruchome ekrany reklam, neony, szyldy z piktogramami i oświetlone witryny z wnętrzem; dawne bryły: kwartały z witrynami i halą, kamienice z ekranami. Poziom MEGA bez zmian.">Handlowa: Terra Nova — handel</button>
    <button id="w-zestaw-przemysl" class="wl" title="Wygląd strefy przemysłowej (klik — następny): Terra Nova — fabryki (domyślny): fabryki z naszego generatora frontem do drogi — dojazd: zakłady produkcyjne, warsztaty i odlewnie; ulica: huta z małymi fabrykami; aleja i arteria: wielki kombinat z hutą i małymi; pracują: żar pieców, para z kominów i chłodni, migające lampy ostrzegawcze, taśmociągi, nocą świecące hale i plamy światła na placach; dawne place: place składowe z hangarami i dźwigami (jak przed fabrykami).">Przemysłowa: Terra Nova — fabryki</button>
    <button id="w-zestaw-biura" title="Wygląd strefy biurowej (klik zmienia na następny): Terra Nova — biura: białe biurowce z ogrodami na dachach i prawdziwymi szybami, od niskich pracowni przy dojeździe po Koronę i Bramę przy arterii; neony: dawne wieże ze świecącymi reklamami.">Biurowa</button>
  </div>
</div>
<div id="panel-start" style="position:fixed;right:10px;top:10px;z-index:41"><button id="w-start" title="Start strony — z orbity (domyślny): planeta z generatora, wybór miejsca, lądowanie cytadeli i budowa na terenie miejsca; od razu (dawne): płaski poligon z cytadelą, jak przed planetą. Przełączenie przeładowuje stronę (miasto zaczyna się od nowa)." style="background:#10161f;color:#dde4ea;border:1px solid #2c3d4d;border-radius:4px;padding:5px 8px;font:inherit;cursor:pointer">Start</button></div>
<div id="pasek"><div class="podpowiedz" id="podpowiedz"></div><div class="stan" id="stan"></div></div>
<div id="dlugosc"></div>
<div id="errors"></div>
<div id="kurtyna"><div id="kurtyna-tekst">Start WebGPU…</div></div>
`;

/** Wstawia elementy na stronę. Drugi raz nic nie robi. `kurtyna` — zasłona od pierwszej chwili (start strony budowy). */
export function wstawStrone({ kurtyna = true } = {}) {
  if (document.getElementById('kurtyna-tekst')) return;
  const styl = document.createElement('style');
  styl.textContent = CSS;
  const arkusz = (plik) => Object.assign(document.createElement('link'), { rel: 'stylesheet', href: `/dema/budowa-miasta/ui/${plik}` });
  document.head.append(styl, arkusz('pasek.css'), arkusz('podatki.css'), arkusz('bank.css'), arkusz('imprezy.css'), arkusz('pozary.css'));
  document.body.insertAdjacentHTML('beforeend', kurtyna ? HTML : HTML.replace('<div id="kurtyna">', '<div id="kurtyna" class="gotowe">'));
}
