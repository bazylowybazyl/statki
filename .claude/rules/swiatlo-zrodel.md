---
paths:
  - "src/3d/swiatloZrodel.js"
  - "src/3d/slonce/kaskadySlonca.js"
  - "src/game/slonce/kaskady.js"
  - "src/3d/ringStocznia/cienPortu21.js"
  - "src/3d/ringStocznia/poleSwiatla21.js"
  - "src/game/ringStocznia/poleSwiatla21.js"
  - "src/3d/okretySzkielet/swiatloKadluba.js"
  - "src/3d/okretySzkielet/swiatlaWlasne.js"
  - "src/gra/swiatlo/**"
  - "scripts/ring21-pole-swiatla.mjs"
  - "scripts/okret-podglad-swiatla.mjs"
---

# Światło tylko ze źródeł: okręty i ring w nowej grze

> Reguła obszaru. Zasady przekrojowe i indeks reguł: `AGENTS.md`. Wygląd kadłuba, cień planet i lampy okrętów: `gra-3d`. Ring: `ring-terra-nova-21`.

Słowa użytkownika (2026-12-24, po locie): „źródłami światła powinny być lampy, neony, źródła światła i oczywiście słońce”, „statki powinno oświetlać wiele rzeczy, pociski, światła ringu, budowli”, „sam ring powinien […] mieć prawdziwe cienie”.

- ZASADA. Jasno jest tam, gdzie świeci Słońce (z cieniem prawdziwych brył), lampa, neon, okno, ekran, silnik, pocisk, wybuch albo tarcza planety w dzień. Stałej jasności „znikąd” materiał nie dostaje: nowa stała w `colorNode` to błąd, a odbicie bez źródła mnoży się przez `ZRODLA`.
- PRZEŁĄCZNIK. F2 → „Światło tylko ze źródeł” (nowe / dawne, na żywo, domyślnie nowe). Jeden uniform dla ringu i okrętów: `ZRODLA.nowe` (`src/3d/swiatloZrodel.js`), pomocnik `zeZrodel(dawne, nowe)`. Czeka na ocenę użytkownika: potem „nowe” zostaje stałą, a dawne gałęzie, wpis i ten plik modułu znikają.
- Decyzje, które zostają: cień planety = czerń z własnymi lampami, odbicia na kadłubie × 3, moc lamp okrętów i jasność poświaty planety bez zmian, nic z widzianych lamp i efektów nie znika.

## Okręty

- WALKA. Siatka świateł gry oświetla kadłub zawsze, także w Słońcu. Pętla rusza tylko w ramce świateł klatki (`obejmijSwiatlaKadluba`). Suma
  błysków idzie osobno (`K.walka`) i dostaje zapas do bieli (`zapasDoBieli`): salwa nie robi z białego pancerza lampy, a oślepia dopiero
  pojedyncze światło od mocy `walkaOslepia` (bomba). Własne lampy okrętu mają w siatce właściciela `MODEL_LIGHT_OWNER` i omijają to
  ściskanie, bo ich moc ma zostać (decyzja). Nowa lampa kadłuba dodawana do siatki bierze tego właściciela, błysk nie.
- RING. Lampy, neony, okna i ekrany świecą na okręt z WYPIEKU (`poleRingu`: `src/3d/ringStocznia/poleSwiatla21.js`, układ bloków
  i odczyt na procesorze `src/game/ringStocznia/poleSwiatla21.js`, plik `assets/terra-nova/pole-swiatla-21.bin`, jedna tekstura 3D, 18 MB na karcie). Punkt pola co
  160–250 m niesie barwę i stronę, z której świeci, oraz ile nieba widać. Miasto pod okrętem świeci z planu ulic. Zmiana lamp, ekranów, modeli
  albo układu przęseł = zmiana `emisja` / `lampy*` w narzędziu i nowy wypiek: `node scripts/ring21-pole-swiatla.mjs` (ok. 15 min, bez karty).
  Nową lampę materiału licz tym samym wzorem w `lampy*`, inaczej ściana jest jasna, a okręt obok niej nie.
  Pole jest stałe: zniszczona lampa ringu dalej świeci na kadłub, a hasło na ekranie nie miga. Zastępcze lampy kanału i doku liczą się
  tylko przy „dawne” i gdy pliku brak.
- CIEŃ I NIEBO. Słońce × cień planet × cień brył ringu (`cienRinguNaOkret`). Dach zabiera tyle odbicia nieba i poświaty planety, ile nieba
  zasłania; cień planety gasi oba (decyzja). Stałego otoczenia sceny nie ma. Lampy okrętu zapalają się też pod dachem bramy (`cienRinguCpu`).
- ŹRÓDŁA OKRĘTÓW. Silnik MAIN (jedno światło za rufą, moc z ciągu), płomień i wybuch rakiety (`smugiRakiet.js`, `trafieniaRakiet.js`: trafienia
  salwy obok siebie łączą się w jedno, mocniejsze) dokładają się do siatki, więc widzi je kadłub, ring i grunt.
- MATERIAŁ Z WŁASNYM ŚWIATŁEM (belki, maszyny) bierze wszystko z `swiatloProste(N, grid)`, szyba okrętu z `szkloTSL({ okret })`.
- SPRAWDZENIE bez karty: `node scripts/okret-podglad-swiatla.mjs okret=atlas sceny=bitwa,cien,brama,kanal,noc,miasto` rysuje prawdziwe płyty prawdziwym WGSL na procesorze
  (dawne i nowe obok siebie, ok. 5 s na kadr). Testy `swiatloZrodelOkrety` (piksel kadłuba, `helpers/pikselKadluba.mjs`) i `poleSwiatla21`. W grze:
  `scripts/webgpu/swiatlo-zasada.mjs`, strojenie `__gra.swiatlo.ustaw({ nastawy: { walka, walkaSufit, … }, pole: { mocOpraw, mocMiasta, odbite } })`.
