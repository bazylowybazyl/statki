# Odsiew partii egzemplarzy na karcie (etap 5) — projekt do pisania (2026-12-23)

[N] = sprawdzone skryptem w Node na prawdziwym three r183 i atrapie karty, [K] = przeczytane w kodzie, [P] = przypuszczenie. Prawdziwej karty nie użyłem.
Pliki three: `node_modules/three/src/…` (0.183.2). Skrypty prób obok: `p-kernele.mjs` (działający szkic kerneli, można z niego zacząć), `p-test.mjs` (kernele
policzone w Node wobec wzorca JS), `p-wgslGrupa.mjs` (łatka pomocy `wgslNaJs`), `proba-podmiana.mjs` i `p-osadzenie.mjs` (podmiana atrybutów).

## 0. Decyzje w skrócie
1. Dwustopniowo: procesor dalej układa listy z zapasem, karta co klatkę przepisuje z nich tylko widoczne rekordy, w tej samej kolejności.
2. Wszystkie partie o tym samym rozmiarze rekordu leżą w JEDNYM buforze („magazyn”). Ring ma trzy: 4, 12 i 16 liczb na rekord.
   Całość to 7 rozkazów w jednym `renderer.compute`, najwyżej 5 buforów storage na kernel (limit 8).
3. Geometria siatki zostaje TYM SAMYM obiektem: podmieniamy w niej atrybuty instancji i ustawiamy `indirect`. `geometry.instanceCount` dalej znaczy „ile rekordów dał
   procesor”, więc `metropolia21`, `przesla21`, `tabor21` nie wymagają zmian. Klucz pipeline'u zostaje ten sam, więc przełącznik działa bez nowych pipeline'ów [N].
4. Piramida głębi jest osobnym kawałkiem na później. W mieście daje 2–4% trójkątów (18% w ALEI), kadr z progiem 65–75%.
   Bez piramidy zostaje (z `miasto.md` § 3): ALEJA 25%, CENTRUM 29%, ULICE 31%, DZIELNICA 32% trójkątów.

## 1. Pliki i API

| plik | rola |
|---|---|
| `src/3d/odsiew/nastawy.js` | czysty obiekt `ODSIEW = { tryb: 'dawne' }` bez importów; pisze go przełącznik, czyta adapter |
| `src/3d/odsiew/odsiewTSL.js` | kernele licz / skan / zapis, budowane raz |
| `src/3d/odsiew/odsiew.js` | rejestr partii, magazyny, podmiana atrybutów, wspólny krok `Core3D.addFxStep` |
| `src/3d/odsiew/odsiewWzorzec.js`, `kadr.js` | czysty JS: ta sama decyzja co kernel (testy, narzędzia); płaszczyzny kadru i oko w układzie partii, w double |
| `src/3d/ringStocznia/odsiewRingu21.js` | adapter: nazwy siatek → wzory pudeł, przełącznik |

```js
const o = utworzOdsiew({ nazwa: 'ring 21', spojne: () => true, maxUkladow: 8 });
o.wzor('domTN2', { krok: 4, tsl, js });               // krok = vec4 na rekord: 1, 3 albo 4
o.partia({ mesh, wzor: 'domTN2', par: (p) => { p[0] = 1; } });   // źródło bierze z atrybutów instancji siatki
o.zbuduj();                 // po ostatniej partii: magazyny, atrybuty, kernele. Potem rejestr zamknięty
o.wlacz(true | false);      // podmiana atrybutów, w chwili gdy spojne() === true
await o.odczyt(renderer);   // TYLKO narzędzia: { nazwa, zrodlo, widoczne, trojkaty }[] przez getArrayBufferAsync(args)
o.dispose();
```

- `tsl({ r, odl, par, p })`: `r` — zmienne vec4 rekordu, `odl` — odległość oka od `r[0].xyz`, `par` — dwa vec4 partii. Ustawia `p.c` (środek), `p.x`, `p.y`, `p.z`
  (trzy półosie pudła, już przeskalowane) i `p.zwin` (uint 1 = wierzchołek i tak zwija). `js(rek, od, odl, par, p)` robi to samo na liczbach, para ma wspólny test.
- `par(p)` woła się co klatkę do gotowej tablicy 8 liczb (np. `userData.lodProg`). Bez alokacji.
- Dwie partie mogą mieć jedno źródło (Gaj i Podszyt, Auta i Odbicia). Rejestr rozpoznaje to po obiekcie bufora: jedno miejsce źródła, dwa miejsca wyniku.
- Pojemności liczy `zbuduj()` z rozmiarów buforów: wynik ma tyle miejsca co źródło, bloków jest `Σ ceil(pojemność / 256)`, więc przepełnienia nie ma.
  Partii ≤ 256 (jeden wątek skanu na partię), inaczej `zbuduj()` rzuca błąd. Ring ma ich ok. 150.
- Jeden wspólny krok `{ name: 'odsiew partii', order: 40, warm, update }` na wszystkie obiekty `Odsiew` (ring, miasto na planecie, okręty): skleja ich listy kerneli
  w jedną STAŁĄ tablicę (three trzyma dane passa pod tożsamością tablicy) i woła `renderer.compute(lista)` raz. Macierz siatki musi być sztywna (bez skali).

### Kamera względem oka
Krok dostaje bieżącą `core.cameraPersp`: `start.js: klatka` woła `syncCamera(cam)`, potem haki i `Core3D.render()`, a ten najpierw `_syncSceneMatrices`, potem kroki.
`matrixWorld` siatek jest więc gotowy. Siatki o tej samej macierzy dzielą „układ” (porównanie 16 liczb, w ringu 3–5 układów). Na układ, wszystko w double:
```js
// P = projectionMatrix.elements, V = matrixWorldInverse.elements, M = mesh.matrixWorld.elements, t = M[12..14] − oko
// wiersz i macierzy P·obrót(V): w(i, j) = Σk P[i + 4k] · V[k + 4j], wyraz wolny P[i + 12]
// płaszczyzny: w3 + w0, w3 − w0, w3 + w1, w3 − w1, w3 (tu wyraz wolny −near), każda znormalizowana
// lokalnie: n' = Mᵀ · n,  d' = n · t + d + 0,5 (zapas pół metra);   oko' = Mᵀ · (−t)
```
Dopiero wynik idzie do f32. Dalekiej płaszczyzny nie ma. Kamera inna niż perspektywa (`core.isFreePerspectiveCamera()`) albo podzielony ekran: `pelne = 1`, kernel przepuszcza wszystko.

## 2. Bufory i kernele
`G` = magazyn (grupa partii o tym samym kroku), `B` = bloki po 256 egzemplarzy, ułożone magazynami.

| bufor | typ | treść | kto pisze |
|---|---|---|---|
| `opis` | vec4 | układy po 10 (5 płaszczyzn, oko, 4 na starą macierz piramidy), potem partie po 4 | procesor co klatkę, ok. 11 KB |
| `aktywne` | uint | blok → numer partii | procesor co klatkę, ok. 1 KB |
| `zrodlo[G]` | vec4 | rekordy partii jedna za drugą | procesor, tylko zmienione zakresy |
| `bloki` | uint | 8·B słów maski, B liczb, B + 1 przesunięć | licz, skan |
| `args` | uint ×5 | rekordy rysunku pośredniego | skan (słowo 1), reszta stała |
| `wynik[G]` | vec4 | widoczne rekordy = bufor wierzchołków | zapis |

Partia w `opis`: `(bazaZrodla, bazaWyniku, ile, blok0)`, `(wzor, uklad, bezGlebi, blokow)`, `par0`, `par1`. Bazy w rekordach, liczby < 2^24, więc f32 trzyma je dokładnie.
Bloki dostają tylko partie widoczne (`mesh.visible` i rodzice) z `instanceCount > 0`. W CENTRUM to ok. 240 bloków.
Bufory storage na kernel [N]: licz ×3 — opis, aktywne, zrodlo, bloki = 4 (z piramidą 5); skan ×1 — opis, bloki, args = 3; zapis ×3 — opis, aktywne, zrodlo, bloki,
wynik = 5. Grupy mają 256 wątków, pamięć grupy ≤ 1056 B. Tabele stałe (pudła modeli TN2) idą uniformem, nie storage.
`kernel.count` = trwała tablica `[grup, 1, 1]` zmieniana w miejscu. Liczba zamiast tablicy tworzy przy każdej zmianie nowe tablice (`WebGPUBackend.js` 1422–1451).

```js
// Wspólny początek licz i zapis. u_, f_, v3, v4 = zmienna o stałym typie przypisana w miejscu (wzór: obraz.js 200–203)
const lane = u_(localId.x), blok = u_(workgroupId.x.add(U.od[g])), p = u_(aktywne.element(blok).mul(4).add(OD_P));
const p0 = v4(opis.element(p)), i = u_(blok.sub(uint(p0.w)).mul(256).add(lane));       // i — numer egzemplarza w partii
// LICZ: jeden wątek = jeden egzemplarz
const jest = u_(0);
If(i.lessThan(uint(p0.z)), () => {
  const r = […krok wektorów z zrodlo.element((p0.x + i) · krok + k)], odl = f_(r[0].xyz.sub(oko).length());
  for (const nr of wzoryMagazynu) If(p1.x.equal(float(nr)), () => wzory[nr].tsl({ r, odl, par, p: { c, x: X, y: Y, z: Z, zwin } }));
  jest.assign(uint(1).sub(zwin));
  for (let k = 0; k < 5; k++) { const q = v4(opis.element(ukl.add(k)));
    If(dot(q.xyz, c).add(q.w).add(abs(dot(q.xyz, X))).add(abs(dot(q.xyz, Y))).add(abs(dot(q.xyz, Z))).lessThan(0), () => { jest.assign(0); }); }
  // tu, na końcu: test piramidy (rozdział 5)
  If(U.pelne.equal(1), () => { jest.assign(1); });
});
FL.element(lane).assign(jest); workgroupBarrier();
If(lane.lessThan(8), () => { /* 32 flagi z FL → słowo s */ SL.element(lane).assign(s); bloki.element(blok.mul(8).add(lane)).assign(s); });
workgroupBarrier();
If(lane.equal(0), () => { bloki.element(LICZBY + blok).assign(/* suma countOneBits(SL[0..7]) */); });
// SKAN: jedna grupa, wątek bierze kolejny kawałek cz = ceil(blokow / 256) bloków
s = Σ liczb kawałka; SK.element(lane).assign(s); workgroupBarrier();
Loop(256) If(k < lane) r += SK[k];                       // stała liczba obrotów, warunek w środku: bezpieczne dla analizy jednolitości Tint
dla bloków kawałka: PRZES[b] = r; r += LICZBY[b];        // wątek 255 dopisuje PRZES[blokow] = r
storageBarrier();
If(lane < partii) args[5 · lane + 1] = PRZES[blok0 + blokow] − PRZES[blok0];
// ZAPIS: bez bariery i bez pamięci grupy
If(i < ile && bit lane słowa lane >> 5 zapalony, () => {
  r = countOneBits(słowo & ((1 << bit) − 1)) + Σ countOneBits(wcześniejsze słowa bloku);
  cel = (bazaWyniku + PRZES[blok] − PRZES[blok0] + r) · krok;   // kopiuje krok wektorów
});
```
Pełny, działający zapis: `p-kernele.mjs`. Sprawdzenie [N]: 7 partii w trzech magazynach, 6615 rekordów, w tym partia pusta i dwie z jednego źródła. Kernele z prawdziwego
WGSL dały te same rekordy w tej samej kolejności co wzorzec: 0 różnic, 7 pipeline'ów. Od wokseli różni się maską bitów: `zapis` nie liczy widoczności drugi raz.

## 3. Wynik jako atrybut instancji i rysunek pośredni w three r183
```js
const w = new StorageBufferAttribute(new Float32Array(ile * S), 4);      // S = 12 | 16; itemSize 3 zabroniony (AttributeUtils 105 dokleja czwartą liczbę)
Object.assign(w, { isInterleavedBuffer: true, isInstancedInterleavedBuffer: true, stride: S, meshPerAttribute: 1 });
const a = new InterleavedBufferAttribute(w, 4, offset);                  // jeden na (magazyn, offset), wspólny dla wszystkich partii
a.isStorageBufferAttribute = true;                                       // PUŁAPKA 1
Object.defineProperty(a, 'id', { value: numer });                        // PUŁAPKA 2
const w4 = new StorageInstancedBufferAttribute(new Float32Array(ile * 4), 4);   // `osadzenie`: zwykły atrybut, bez przeplotu
geo.setAttribute('miejsceTN', a); geo.setIndirect(args, 20 * nrPartii);
```

Droga w źródłach [K]. Punkty 1–4, 6 i 8 przeszły na atrapie [N], punkty 5, 7 i 9 są tylko z kodu:
1. `Renderer._renderObjectDirect` (3363) → `RenderObjects.get` (121): `needsGeometryUpdate` porównuje `attribute.id` (`RenderObject.js` 805–827).
   `InterleavedBufferAttribute` NIE MA pola `id` (konstruktor 23–69). Bez pułapki 2 podmiana jest niewidoczna: `undefined === undefined`
   i three rysuje stary bufor z nową listą argumentów. W próbie tak się stało.
2. `Geometries.updateAttributes` (239) patrzy na znacznik na ATRYBUCIE, nie na buforze. Bez pułapki 1 idzie typ VERTEX (245) i bufor powstaje bez STORAGE
   (`WebGPUBackend.createAttribute` 2232), jeśli siatka zostanie dotknięta przed kernelem. A tak jest: rozgrzewka siatek (`_createObjectPipeline` 3418) może ruszyć pierwsza.
   Na karcie grupa wiązań kernela byłaby wtedy błędna. Ze znacznikiem kolejność nie ma znaczenia (`createStorageAttribute` 2243 = STORAGE | VERTEX | COPY).
3. `Attributes.update` (59–99): po utworzeniu wysyła tylko przy wyższej `version`. Wyniku nikt nie podbija, więc nigdy nie nadpisze go procesor.
4. `createShaderVertexBuffers` (239–298): układ wyszedł 64 B, instance, 4 pola, jak dziś.
5. `getDrawParameters` (553): `instanceCount === 0` → brak rysunku. To dobrze: zero znaczy pustą listę źródłową.
6. `WebGPUBackend.draw`: bufor bierze przez `this.get(data).buffer` (1561), ten sam obiekt co wiązanie kernela. Z indeksem `drawIndexedIndirect` (1641), BEZ indeksu
   `drawIndirect` (1667): rekord ma wtedy 4 słowa `(wierzchołki, instancje, pierwszy wierzchołek, pierwsza instancja)`. Domy TN2 nie mają indeksu! Liczba instancji
   jest w słowie 1 w obu, ale pierwsza instancja w słowie 4 z indeksem i w słowie 3 bez.
7. Słowo 0 = `min(liczba indeksów albo wierzchołków, drawRange.count)`, słowo 2 = `drawRange.start`. „Ulice” mają `setDrawRange(0, 6)`: bez tego wrócą krawężniki, których dziś nie ma.
8. Klucze: `getGeometryCacheKey` (637) bierze nazwę, `stride`, `offset`, `itemSize`, czyli to samo. `needsRenderUpdate` (1814) nie zna geometrii.
   Wynik [N]: podmiana w obie strony, 0 nowych pipeline'ów. `osadzenie` MUSI zostać bez przeplotu, bo `data.stride` dopisałby się do klucza.
9. Pierwsza instancja ≠ 0 wymaga cechy `indirect-first-instance`. three włącza każdą cechę karty ze swojej listy (`WebGPUBackend.js` 193–208), a gra już z niej korzysta (strażnik
   do skopiowania: `worldBodies3D.js` 533–538). Brak cechy → odsiew się nie instaluje. Materiały ringu nie czytają `instanceIndex`, więc przesunięcie nic im nie psuje [K].

Co może nie zadziałać na prawdziwej karcie:
- Bufor STORAGE jako wierzchołki sam w sobie jest zwykłą drogą three (`createStorageAttribute` daje VERTEX). Nowy jest tylko przeplot po stronie JS. Ryzyko małe. Chrome sprawdza rysunki pośrednie własnym passem przed passem sceny. Przy ok. 110 rysunkach koszt powinien być mały [P], zmierzyć.
- Pierwszy raz sprawdzić: `uncapturederror` puste, `odczyt()` zgodny z wzorcem JS, zrzut identyczny z trybem dawnym.
- WYJŚCIE ZAPASOWE bez ruszania materiałów: osobny `StorageInstancedBufferAttribute` na każde pole zamiast przeplotu, czyli zwykła droga three. Kernel `zapis` ma wtedy
  8 storage (4 + 4 wyniki), a klucz się zmienia, więc drugi zestaw pipeline'ów trzeba rozgrzać pod kurtyną. Ostateczność: tryb `dawne`.

## 4. Zmiany źródła, pierwsza klatka, pozycja
Źródłem dla kernela jest KOPIA w magazynie. `storage(tab)` na buforze partii też by działał (`StorageBufferNode.js` 151–158 sam dopisuje znacznik), ale każda partia byłaby
osobnym wiązaniem, czyli ok. 150 × 3 rozkazów. Podmiana `tab.array` na wycinek magazynu odpada: `cienStyku21.js` 157 zapamiętuje `partia.d` przy budowie i pisałby w stary.
Co klatkę, w trybie „nowe”, dla każdego źródła (nie partii):
```js
const n = geo.instanceCount;                                         // przy dwóch partiach z jednego źródła: większe z dwóch
if (n && (z.wersja !== bufor.version || n > z.skopiowane)) {
  const m = n * z.S;
  if (m > 65536) mag.array.set(z.array.subarray(0, m), z.baza); else for (let i = 0; i < m; i++) mag.array[z.baza + i] = z.array[i];
  zbierzZakresy(mag, z.baza, m, true); zmiana = true;
  z.wersja = bufor.version; z.skopiowane = n;
  bufor.clearUpdateRanges();                                         // zamyka zakres `zbierzZakres`; bez tego rośnie do największego n
}
// na końcu, raz na magazyn: if (zmiana) { scalZakresy(mag, 2048); mag.needsUpdate = true; }
```
- Kopia 2 MB: `set` 0,05 ms, pętla 0,56 ms [N]. Duża zdarza się tylko przy zatwierdzeniu przebudowy, więc jej widok tablicy nie jest alokacją co klatkę. Auta (ok. 36 tys. liczb) idą pętlą.
- Podwójnej wysyłki nie ma: atrybut `tab` nie jest rysowany, więc three go nie dotyka [N]. `needsUpdate` przy PUSTEJ liście zakresów wysyła cały bufor (`WebGPUAttributeUtils.js` 179–188), dlatego dopiero po sprawdzeniu `zmiana`.
- Warunek `n > skopiowane`: `tabor21.zajmijDok` podbija wersję, gdy `instanceCount` bywa jeszcze 0, a potem licznik rośnie bez nowej wersji.
- Kopiować także partie niewidoczne. Tablicę partii nadpisuje porcjami następna przebudowa, więc późniejsza kopia wzięłaby pół starej, pół nowej listy.
  Z tego samego powodu tryb wolno przełączyć tylko, gdy `spojne()`, czyli `!miasto.wToku()`, i to w obu kierunkach: po powrocie do dawnego three wysyła `tab`.
- `mesh.position` z `p.wyslij` zmienia się razem z wersją, przed `Core3D.render()`. Krok liczy układ z nowej macierzy i nową listę przed passami, więc starej listy z nową
  pozycją karta nie zobaczy.
- `instanceCount` 0: partia nie dostaje bloków, three jej nie rysuje. Pierwsza klatka: `warm` tworzy bufory i pipeline'y pustym rozkazem, a `args` ma w słowie 1 zera,
  więc siatka bez policzonej listy nie rysuje nic.
- `wynik.array` można po `warm` zastąpić pustą tablicą: three potrzebuje już tylko jej typu [N]. Oszczędza ok. 18 MB RAM.
- Rozmiary przy pełnych pojemnościach: 12 liczb — 200 tys. rekordów (9,6 MB), 16 — 105 tys. (6,8 MB), 4 — kilka tys. Razem na karcie: źródła 17 MB, wyniki 18 MB.
  Dawne bufory partii (17 MB) powstają dopiero po przełączeniu na „dawne”: jednorazowa wysyłka, bez pipeline'ów.

## 5. Piramida głębi — osobno, po pomiarze
- Uniform `pir` = 0 wyłącza ją bez zmiany kernela. Bufor `piramida` (float, 1/Z najdalszego) dochodzi do `licz` jako piąty storage.
- Poziomy: kafel 8, 32, 128, 512 px, w jednym buforze z przesunięciami. Przy 5120 × 1440 to ok. 123 tys. liczb, 0,5 MB. Cztery kernele (każdy poziom ma własne uniformy,
  bo uniform jednego kernela użytego dwa razy na liście widzi tylko ostatnią wartość). Stoją na początku tej samej listy, przed `licz`.
- Kernel 0 czyta `composerTarget.depthTexture` po wszystkich próbkach (4 albo 1, wybór w JS) i zapisuje MINIMUM z `(1 − d) / near + d / far`, z near i far klatki, która głębię narysowała.
- Pamięć kamery: hak `Core3D.addPassHook('ortho', …)` zapisuje macierze, near, far, oko i rozmiar w chwili rysowania, krok zużywa zapis i go kasuje. Piramida jest więc ważna
  tylko po zwykłej klatce gry, a nie po innej ścieżce do tego samego celu. Nieważna też, gdy zmienił się rozmiar bufora, fov albo próbki, oko skoczyło o ponad 2000 j.,
  trwa skok albo hipercruise, zapas przekracza 48 px.
- Test: rogi pudła przez starą macierz klipu układu (`opis`, 4 wektory; `stary rzut · stary widok · (M − stare oko)`, w double). Rysować bez testu, gdy któryś róg ma `w ≤ near`
  albo prostokąt wychodzi poza stary kadr.
- Prostokąt poszerzyć o `max(1, |ruch oka| · K / 500)` px, K = piksele na jednostkę tangensa. Poziom: najmniejszy kafel ≥ bok / 3, najwyżej 4 × 4 odczyty.
  Odrzucić, gdy `najbliższe 1/Z pudła · 1,0001 + 2 / (near · 2^24) < minimum kafli`. Bliźniaki „-P” mogą się różnić najwyżej przez jedną klatkę, w pasie odsłonięcia.

## 6. Adapter ringu `odsiewRingu21.js`
Wywołanie w `klockiStoczni3D.js: dodaj()`, za `Core3D.scene.add(grupa)`, a przed wpisem rozgrzewki siatek:
`this._odsiew = this.przesla ? odsiewRingu21(this.siatki, () => !this.przesla?.miasto?.wToku()) : null;`
W `dispose()`: `this._odsiew?.dispose()` PRZED `geometry.dispose()`. Inaczej pierwsza zwolniona geometria zniszczy wspólny magazyn (`Geometries.onDispose` 185–216).

Adapter bierze siatki z `isInstancedBufferGeometry`, rozpoznaje je po nazwie bez `RingStocznia:21:` i po atrybutach. Nieznana zostaje po staremu i trafia do `stan.pominiete`.
Poza nim: nawierzchnia, `portyC` (etap 6), M03, klocki `iA…iD`. Osie: X = `osTN.xyz`, Z = `pionTN.xyz`, Y = `cross(Z, X)`; `a.w`, `b.w`, `c.w` to czwarte liczby trzech pól.

| wzór | siatki | pudło w osiach egzemplarza | zwinięty |
|---|---|---|---|
| domTN2 (16) | `TN2-0..2`, `-P` | ±dl/2, ±gl/2, 0..h z `katalog.json` po `floor(a.w)` (175 modeli, uniformArray). Zmierzone: nic nie wystaje [N] | tylko `-P`: ta sama para co materiał, `przenikanie` do progu bliższego i dalszego |
| drzewo (16) | `Gaj-0/1` | ±0,5·b.w, ±0,46·b.w, 0..c.w [N] | `zanikDrzewa ≥ .9995` |
| cienKorony (16) | `Podszyt-0/1` | ±1,36·b.w w X i Y, 0..0,7 | jak drzewo |
| model (16) | wieże, pierzeje, Ogrod, Peron, Bulwar, Kolej… | ramka modelu × (max(.03, b.w), max(.03, c.w), a.w ≥ .01 ? a.w : 1) | gdy `userData.lodProg`: rola 0 przy t < .0005, rola 1 przy t ≥ .9995, nigdy przy znaczniku `BEZ_PRZENIKANIA` |
| — Kolej (a.w < −1,5) | `Kolej`, `Kolej-LOD` | dodatkowo ±(abs(d.x) + abs(d.z)) w Y, ±(abs(d.y) + abs(d.w)) w Z, bo wagon się wygina | |
| modelStaly (16) | Taksowka, Kurier, Omnibus, Sygnal, `*-Szklo` | ramka modelu BEZ skali (`b.w` to barwa) | |
| droga (16) | Ulice, Estakady, Świetliki | środek (A + B) / 2, półosie równoległe do osi świata: abs(A − B) / 2 + s · max(abs(lewaA), abs(lewaB)) + H; s = 1 (Świetliki 1,62), H = max(18, 4 + max(wysA, wysB)) | |
| bryla (12) | `Daleka zabudowa`, `-P` | ±.484·abs(a.w), ±.484·abs(b.w), 0..abs(c.w) | `-P`: bliźniak (a.w < 0) i t < .0005, albo `zanikKonca ≥ .9995` |
| rabata (12) | Zieleńce | ±b.w, ±c.w, −0,4..1,1 | `zanikTrawnika ≥ .9995` |
| oprawa (12) | Latarnie | ramka modelu × a.w | |
| auto (12) | Auta | ramka × (a.w, 1,11, 1,11) | c.w > .5 (auto ma model z bliska) |
| plama (12) | Odbicia | X −7..17 ± 3·(a.w − 1), Y ±4,5 | odl > 1980 |
| pieszy (12) | Piesi | ±0,8, ±0,6, 0..2,1 | |
| styk (12) | Styk | ±50 w X i Y, ±1 (cień słupa 3 × 10,5 m × 1,32) | |
| przeslo (4) | wszystkie z `osadzenie`: przęsła, bramy, rampy, tabor, LED | ramka modelu obrócona o `w` wokół Z | |

- Ramki modeli: `geometry.computeBoundingBox()` raz, w `par0` (środek) i `par1` (połowy). Próg i rola pary: `par0.w`, `par1.w`, co klatkę z `userData`.
- Progi czytać z tych samych węzłów co materiał: `PROGI_LOD_DOMOW`, `przenikanie`, `progBrylyTSL`, `zanikKonca`, `widocznoscLod` z `lodDomow21.js` (działają w compute, bo biorą `odl`).
  `zanikDrzewa` i `zanikTrawnika` liczą odległość z `modelViewMatrix`, której w compute nie ma. Dodać im drugi argument: `zanikDrzewa(a, odl = odlegloscOka(a.xyz))`,
  `zanikTrawnika(srodek, odl = odlegloscOka(srodek))`. Plik nie jest zajęty, wygenerowany kod materiałów się nie zmienia.
- Dwie listy „-P” zostają, bo osobny materiał chroni wczesny test głębi. Obie postacie domu mogą dostać różny wynik kadru: test jest zachowawczy, odrzucona naprawdę jest poza ekranem.
- Siatki dynamiczne (auta, piesi, kolej, styk, tabor) idą tą samą drogą, ich zakresy zmieniają się co klatkę, jak dziś. `renderOrder` i kolejność w listach zostają.
- `stan.trojkaty` i licznik three pokazują liczby SPRZED odsiewu. Prawdę daje tylko `odczyt()`.
- ROZGRZEWKA: `warm({ renderer })` woła `renderer.compute(lista, [0, 1, 1])`: 7 pipeline'ów i bufory, pod kurtyną, bo `addStep` rozgrzewa od razu (`fxFrame.js` 119–135).
  Siatki rozgrzewa istniejący wpis `stocznia ringu (klocki)`. Klucz jest wspólny dla obu trybów, więc drugiego wpisu nie trzeba.
- PRZEŁĄCZNIK F2: `{ id: 'odsiewRingu', nazwa: 'Ring — rysowanie tylko widocznych rzeczy', opcje: nowe | dawne, tryb: 'naZywo' }`, `przyZmianie: (v) => { ODSIEW.tryb = v; }`.
  Zarejestrować w `stanStoczni.js: wyborStoczni`, gdy wynik to 'C' i `R.ma && !R.ma(id)`. Funkcja jest wołana dwa razy, a `tests/duzyUklad.test.mjs` 111 podaje rejestr
  bez `ma` i pilnuje, żeby nic nie dodawała. Dzięki temu `modul.js` i `moduly.js` zostają nietknięte. Krok adaptera porównuje `ODSIEW.tryb` ze swoim stanem i przełącza, gdy `spojne()`.
  Domyślnie „dawne”, dopóki pomiar na karcie nie potwierdzi zysku i zgodnego obrazu, potem „nowe”.

## 7. Wzorzec i testy
`odsiewWzorzec.js: wybierz(partia, układ, pelne)` zwraca numery widocznych rekordów w kolejności wejścia. Bierze pudło z `js` wzoru i sprawdza osiem rogów wobec płaszczyzn.
1. `tests/helpers/wgslNaJs.mjs`: dodać tablice `var<workgroup>`, bariery, `localId`, `workgroupId`, u32 z zawijaniem, `countOneBits`, `cross`, `select`. Gotowa łatka: `p-wgslGrupa.mjs`
   (wątek = generator, bariera = `yield`). Wejście dla kerneli z grupą zrobić osobną funkcją `tlumaczGrupe`, żeby nie ruszyć testów światła odbitego.
2. `tests/odsiewKernele.test.mjs`: losowe partie (0, 1, 256, 257, tysiące, jedno źródło dwa razy), wynik kerneli = wzorzec co do rekordu i kolejności; storage ≤ 8, bez `atomic`; `pelne` = cała lista.
3. `tests/odsiewPodmiana.test.mjs` (z `proba-podmiana.mjs`): przeznaczenie buforów przy rozgrzewce siatki PRZED kernelem, `setVertexBuffer` dostaje wynik po podmianie i stary po powrocie,
   0 nowych pipeline'ów, przesunięcia i słowa rekordu z indeksem i bez, `drawRange`. Atrapa domyślnie nie ma cechy `indirect-first-instance`: dodać do `A.device.features`.
4. `tests/odsiewZrodlo.test.mjs`: wzrost licznika bez nowej wersji (doki), partia niewidoczna w chwili zatwierdzenia, przełączenie w środku przebudowy czeka, dwie partie z jednego źródła,
   brak alokacji w ustalonym stanie (`tests/helpers/alokacje.mjs`).
5. `tests/ring21Odsiew.test.mjs`: prawdziwe listy jak w `ring21Lod` / `ring21Zasieg`. (a) `stan.pominiete` puste. (b) Co siódmy egzemplarz: wierzchołki policzone wzorami materiałów
   (gotowe w `.tmp/nanite/miasto.mjs`, funkcje `egzemplarz` i `zwiniety`) mieszczą się w pudle. (c) Udział trójkątów w kadrach zgodny z tabelą z rozdziału 0 do ±5 punktów. Pełna wersja z opcją `DLUGI`.
6. Strażnicy: `graBezGlsl`, `szewRenderu` (moduł `odsiew` nie importuje nic z `src/game` ani `src/gra`), `rozgrzewka`, `duzyUklad`, `przelaczniki`.
7. W grze: zrzut „nowe” i „dawne” na tej samej klatce, `porownaj.mjs`. Oczekiwane 0 różnych pikseli, bo kolejność rekordów i szum przenikania są te same.
   Kadry ALEJA, CENTRUM, ULICE, DZIELNICA, KANAL, TUNEL, także w locie i przy obrocie. Miary: `gpuFrameMs`, `gpuComputeMs`, pipeline'y w klatce = 0.

## 8. Kolejność pisania i koszty
1. `nastawy`, `kadr`, `odsiewTSL`, `odsiew`, `odsiewWzorzec` + testy 1–4 (bez ringu). 2. Adapter tylko z `przeslo` (jeden rekord, brak progów, 0,5–0,6 mln trójkątów, z tego 77–100% poza kadrem) i test na karcie.
3. Reszta wzorów. 4. Pomiar i decyzja o domyślnym trybie. 5. Piramida, jeśli pomiar R01 ją uzasadni.
Koszt: 7 rozkazów to ok. 17 µs samego JS three na atrapie [N], do tego przeglądarka, pętla po 150 partiach i 4–6 zapisów. Spodziewam się 0,1–0,2 ms procesora i poniżej 0,1 ms karty [P].
Zysk w ms zależy od tego, czy wąskim gardłem są wierzchołki. Trójkąt poza kadrem i zwinięty nie kosztuje pikseli, więc przy wąskim gardle w pikselach zysk będzie mały.

## 9. Poprawki do notatek
- `karta.md` § 2: rekord 5 słów dotyczy tylko geometrii z indeksem. TN2 rysuje się bez indeksu, 4 słowa. § 6: `probaPrzeplot.mjs` przechodzi, bo kernel rusza tam pierwszy i nic się nie podmienia. W grze potrzebne są jeszcze dwa pola na atrybucie (`isStorageBufferAttribute`, `id`).
- `karta.md` § 6: „oba poziomy domu muszą dostać tę samą decyzję” nie dotyczy kadru. `miasto.mjs`: pudło drzewa jest o połowę za małe (± 0,24 zamiast ± 0,5 szerokości). Na sumy wpływa mało, do testów poprawić.
- Zlecenie, krok 2 (test kadru przęseł na procesorze w `przesla21.js`): z tym adapterem zbędny, plik zostaje nietknięty.
