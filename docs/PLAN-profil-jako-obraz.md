# Plan: profil jako obraz („Góry”)

Sugestia: Opus · high (nowy rodzaj tła dotyka wielu miejsc, które sprawdzają `bgKind`; rysunek musi trzymać się danych).

Dokument dla wykonawcy. Po każdym kroku `npm run typecheck`, `npm test`, `npm run lint`.
Stan odniesienia: `main`, `dda9ec0`. Gałąź `claude/profil-jako-obraz-094c43`. Bez commitu ani PR, dopóki właściciel nie poprosi.

Makiety (prywatne, konto właściciela): https://claude.ai/artifact/3hai5RR52Hf4fSu6ZUwwP9
Strona „Coffee Wanoga” = prawdziwa trasa jednodniowa (43 km, wysokości 9–187 m). Strony „Spokojne” (Pasma i Linie) i „Szalone” (Planeta i Bestie) mają trasę przykładową.

---

**Stan (2026-12-21):** kroki 1–8 zrobione i sprawdzone w przeglądarce (pięć stylów jako tło i jako slajd „Góry” z tekstem). Różnice względem planu:
- Bez „Pokaż linię trasy” znika cała warstwa trasy, razem z miejscami i znacznikami kilometrów (ten sam mechanizm co przy naklejce mapy).
- Szablon stylu zdejmuje „Góry”, chyba że kolory są „Ze stylu”: wtedy góry zostają i zmieniają barwy.
- Planeta, Filiżanka i Bestie: zamiast Zmierzchu, Świtu i Nocy jest „Oryginalne”. Uśmiech dostaje każda bestia, która ma na niego miejsce.
- Pusta ramka na zdjęcie nie zasłania już tła pierwszego slajdu (`showsBareBackground`).
- Slajd „Góry” dodany do okładki z górami dostaje inny styl niż ona (Filiżanka, a przy Filiżance Bestie). Format 16:9 nie ma karuzeli, więc slajd go nie obsługuje.

---

## 1. Cel

Trasa staje się grafiką zamiast danych: bez osi i podziałki. Pięć stylów tego samego rysunku:

| Styl | Co widać |
|---|---|
| **Pasma** | Każdy dzień to pasmo gór; dalekie jasne i zamglone, bliskie ciemne. Słońce lub księżyc nad najwyższym punktem trasy. |
| **Linie** | Grań każdego dnia grubą kreską, pod nią cienkie, coraz bardziej płaskie echa. |
| **Mała planeta** | Cała trasa zwinięta w koło, wokół niej kolorowe echa, kropka na początku każdego dnia. |
| **Filiżanka** | Kawa widziana z góry: pianka ma kształt trasy zwiniętej w koło. |
| **Bestie** | Każdy dzień (przy jednym dniu: każde wzniesienie) to włochaty potwór z oczami; grzbiet to profil. |

Działa na okładce karuzeli, w pojedynczym poście i na dalszych slajdach „Profil”.

Poza v1: Litery z gór, op-art, wycinanka, sweter (zostają na makietach) oraz eksport A3 (`PLAN-plakat-druk.md`).

## 2. Co już istnieje (użyj tego)

- **Pierwszy slajd to zawsze ramka edytora** (`SeriesLayer` rysuje slajdy danych od `i > 0`). Styl slajdu „Profil” nigdy nie będzie okładką, dlatego głównym miejscem jest **tło**.
- Rodzaje tła: `BackgroundKind` w `src/types.ts`, rejestr `registerBackgroundKind` w `src/core/background/registry.ts` (kafelek i własny panel; wzór: `src/features/map/index.tsx`). `BackgroundLayer.tsx` rysuje kolor i gradient.
- Slajd „Profil”: `drawProfile` w `src/utils/drawSlide.ts`, pola w `ThisSlideSection.tsx`, sygnatura `(ctx, slide, scene)`.
- Trasa: `seriesRoute` w `src/utils/series.ts` daje wygładzone `ele`, `cumKm`, `hasElevation`.
- Dni: `selectRouteDays` (osobne pliki lub odcinki) i `trackDays` (daty z jednego pliku) w `src/store/derived.ts`. `flatSpans` wskazuje loty i promy bez wysokości terenu.
- Ziarno: `noiseTile(seed)` w `src/utils/image.ts`. Kolory: `mixHex`, `toneOf` w `src/utils/color.ts`. Dobór koloru tekstu: `withContrast` w `mediaSlice.ts`.
- Dziś **nie ma** przełącznika ukrywającego linię trasy.

## 3. Decyzje

| Temat | Decyzja |
|---|---|
| Nazwa | Kafelek tła i styl slajdu: „Góry” (EN „Mountains”). W kodzie `scenery`. |
| Model | `BackgroundKind` dostaje `'scenery'`. `CollageStyle.scenery?: Scenery`, gdzie `Scenery = { style: 'ridges' \| 'lines' \| 'planet' \| 'cup' \| 'beasts'; palette: 'dusk' \| 'dawn' \| 'night' \| 'project' \| 'custom'; sky?: string; near?: string; disc: boolean; showRoute: boolean }`. Pole opcjonalne, więc stare projekty otwierają się bez migracji. |
| Slajd „Profil” | `Slide.profileStyle?: 'chart' \| 'scenery'` (domyślnie `'chart'`) i `Slide.scenery?: Scenery`. Ten sam rysunek co w tle. W menu „Dodaj slajd” osobna pozycja „Góry” (`ADD_KINDS` w `SlideStrip.tsx`): dodaje slajd `kind: 'profile'` z `profileStyle: 'scenery'`. `Slide.background` jest wtedy ignorowane i ukryte w panelu. |
| Karuzela | Obraz jest tylko na pierwszym slajdzie. Pozostałe slajdy pokazują sam kolor nieba palety. W panoramie i wstędze (`isPanorama`, `isRibbon`) rysunek idzie przez całą szerokość. |
| Zdjęcie na cały kadr | Zakładka tła zachowuje się jak dziś (podpowiedź zamiast ustawień). |
| Linia trasy | Domyślnie ukryta przy tle „Góry”; przełącznik „Pokaż linię trasy”. Dotyczy tylko rysowania, `routeStyle` się nie zmienia. |
| Tekst na slajdzie „Góry” | Przełącznik „Tekst”, domyślnie włączony. Pola tytuł i podpis: `Slide.sceneryText?: { shown: boolean; title?: string; caption?: string }`. Puste pole = automat: nazwa z GPX oraz „43 km, 540 m w górę” liczone jak w statystykach (`figureValue`), w jednostkach projektu. Wyłączenie nie kasuje wpisanych słów. Bez tekstu rysunek zajmuje także miejsce po tytule. Tytuł w kroju nagłówka, podpis w kroju tekstu. |
| Tekst na okładce | Tytuł i statystyki to zwykłe warstwy edytora, więc tło „Góry” nie dokłada własnego tekstu ani drugiego przełącznika. |
| Ile gór | Wynika z trasy, nie z suwaka: dni przy wycieczce wielodniowej, wzniesienia (Bestie) lub jedna grań z echami (Pasma, Linie) przy jednodniowej. Planeta i Filiżanka pokazują zawsze całą trasę. Zmiana pliku lub zakresu przelicza rysunek. |
| Pasma: podział | Kolejno: pliki/odcinki, potem dni z dat, potem jeden dzień. Pierwszy dzień z tyłu. Zakres trasy (przycięcie) jest respektowany. Odcinki bez wysokości terenu pomijamy. |
| Limit | Najwyżej 8 pasm i 8 bestii (Coffee Wanoga ma 7 wzniesień). Przy większej liczbie dni łączymy sąsiednie dni w równe grupy; panel mówi, ile dni przypada na pasmo. |
| Jeden dzień | Z przodu prawdziwa grań, za nią 4 echa: ta sama linia coraz mocniej wygładzona. Bez podziału na odcinki (na makiecie wyglądał źle) i bez suwaka. Bestie: jeden dzień = jedna bestia na każde wzniesienie, cięte w dolinach (spadek co najmniej 25 m z obu stron); najwyższe z tyłu, każda w poziomie tam, gdzie leży na trasie. |
| Skala | Wspólna skala wysokości dla wszystkich dni. Płaskiej trasy nie udajemy: rozciągnięcie ma limit, a rozpiętość poniżej 80 m liczy się jak 80 m. Przy jednym dniu wysokość rysunku to ok. 36% pola gór (przy wielu dniach ok. 62%): na Coffee Wanoga większe rozciągnięcie zamieniało wzgórza w zęby. |
| Widoczność dni | Pasma rozsuwają się od przodu do tyłu, aż każde widać na co najmniej 45% szerokości. Gdy brakuje miejsca, maleje wspólna wysokość. Pętla ma twardy limit kroków. |
| Słońce / księżyc | Środek nad najwyższym punktem trasy, za wszystkimi pasmami. Można wyłączyć, bo tytuł da się na nie nasunąć. Tylko Pasma i Linie. Bez promieni. |
| Planeta | Cała trasa po obwodzie, start na godzinie 12, zgodnie z ruchem wskazówek. Start i meta mają różne wysokości, więc szew wygładzamy na 3% długości z każdej strony. Amplituda najwyżej 40% promienia, inaczej wychodzi plama. |
| Filiżanka | Ten sam pierścień co Planeta, przycięty do wnętrza kubka; najwyższy punkt trasy nie dotyka porcelany. Bez napisów w kawie. |
| Bestie: oczy | Na każdym potworze w miejscu, gdzie widać go najwięcej (najdłuższy odcinek z zapasem do następnego grzbietu). Bez miejsca = bez oczu. Liczba oczu, powieki i futro losowane z `selectSeed`, więc podgląd i eksport są identyczne. Uśmiech ma tylko pierwszy z przodu. |
| Kolory | Pasma i Linie: Zmierzch, Świt, Noc, „Ze stylu”, „Własne” (niebo + najbliższe pasmo, reszta mieszana). Planeta, Filiżanka i Bestie mają własny zestaw kolorów, a oprócz niego tylko „Ze stylu” i „Własne”. |
| Kolor tekstu | `withContrast` dostaje ton **nieba** (górna część kadru). Podpis na dole może wymagać ręcznej zmiany koloru; panel o tym nie mówi, chyba że test w przeglądarce pokaże problem. |
| Brak wysokości | Bez trasy lub bez wysokości kafelek jest nieaktywny z wyjaśnieniem. Gdy trasa zniknie później, zostaje samo niebo palety. Nie rysujemy zmyślonych gór. |
| Tryb „Same zdjęcia” | Kafelka nie ma; przy zmianie trybu tło wraca do gradientu, jak przy mapie (`uiSlice.ts`). |
| Szablony stylu | Wybór szablonu zmienia tło na jego gradient, jak dziś. Zapis własnego szablonu nie obejmuje „Gór” w v1: bierze niebo palety jako gradient. |
| Wideo | Rysunek jest nieruchomy. Bez animacji pasm w v1. |

### Palety (z makiet)

| | Niebo (góra → horyzont) | Pasma (tył → przód) | Tarcza |
|---|---|---|---|
| Zmierzch | `#1d1745 #4f2a63 #a8466d #ee7f5a #ffc58a` | `#e08a72 #a64f6c #653157 #371f45 #140d26` | `#ffe6bd` |
| Świt | `#86b3cf #b4d0db #dfe3da #fbe3c8 #ffd6b2` | `#b7c1cc #8fa7b9 #628299 #39607a #17364a` | `#fffaf0` |
| Noc | `#040817 #081229 #10264a #234574 #3f6699` | `#4a6f9e #2f5180 #1b3560 #0e1d3b #030712` | `#f6f0da` |

- Mgła: pasmo przechodzi od swojego koloru na grani do koloru mgły u podstawy (Zmierzch `#ffb27f` 55%, Świt `#fdeedd` 80%, Noc `#5e86b6` 45%), słabiej im bliżej.
- „Ze stylu”: bez mgły i poświaty, płaskie kolory z `projectLook` i ziarno, jak sitodruk.
- Planeta: tło `#ffd0e6`, echa `#ffa6d4 #ff5fa8 #ff4a2e #ffb400 #fff1d6`, wnętrze `#1a27c9`.
- Filiżanka: tło `#0f5a57`, spodek `#ff7a4d`, porcelana `#fffaf0`, kawa `#3a1c0e`, pianka `#6d3a1c #a5682f #d6a162 #fff0d8`.
- Bestie: tło `#d6f24a`, potwory `#ff8ac6 #ff6430 #7a48ff #00a88f #1d1636`.

## 4. Kroki

1. **Dane.** `src/features/scenery/model/bands.ts`: czysta `sceneryBands(route, parts, days, range)` → pasma o stałej liczbie próbek (181), wspólna skala, pozycja szczytu; łączenie dni ponad limit, echo dla jednego dnia, pomijanie lotów. Testy.
2. **Układ.** `model/layout.ts`: `placeBands` (reguła 45%), `planetRing` (szew, amplituda), `eyeSpots`. Czyste funkcje, bez canvasu. Testy.
3. **Rysowanie: Pasma i Linie.** `draw/` z `drawScenery(ctx, scenery, bands, { w, h, seed, look, safeZone })`. Rozmiary jako ułamki krótszego boku. Miejsce na tytuł: górne ok. 35% kadru, w 9:16 z ominięciem `safeZone`.
4. **Tło.** `'scenery'` w `BackgroundKind`, warstwa w `BackgroundLayer.tsx`, rejestracja w `src/features/register.ts`, ukrywanie linii trasy. Przejrzyj **każde** miejsce sprawdzające `bgKind` (`grep -rn bgKind src`), zwłaszcza: `selectors.ts` (kolor tła, przezroczystość, JPG), `mediaSlice.ts` (`collageTone`, tło własne slajdu), `templatesSlice.ts`, `uiSlice.ts`, `series.ts` (`projectLook`), `StyleHead.tsx`, `CanvasArea.tsx`. `SlideBgKind` ma wykluczać także `'scenery'`.
5. **Panel.** Kafelek „Góry” i jego panel: pięć miniatur stylu rysowane z prawdziwej trasy, palety, „Własne”, słońce, linia trasy. Klucze `scenery.*` w `pl.ts` i `en.ts`.
   → **Punkt kontrolny:** pokaż właścicielowi Pasma i Linie na prawdziwej trasie, zanim powstanie reszta.
6. **Mała planeta i Filiżanka** (wspólny pierścień, dwie oprawy).
7. **Bestie.**
8. **Slajd „Góry”.** Pozycja w menu dodawania, tekst z przełącznikiem, przełącznik „Wykres / Góry” w `ThisSlideSection.tsx`, wywołanie `drawScenery` w `drawProfile`, miniatura w `SlideStrip`.
9. **Sprawdzenie w przeglądarce** według sekcji 6.

Kroki 1–5 dają gotową, użyteczną całość. Kroki 6, 7 i 8 są od siebie niezależne.

## 5. Testy

- `bands.test.ts`: kilka plików, kilka dni w jednym pliku, jeden dzień (5 pasm, przednie = dane), 12 dni → najwyżej 8 pasm, lot pominięty, przycięty zakres, podział na wzniesienia (Coffee Wanoga → 7), brak wysokości → pusto, trasa płaska nie jest rozciągana.
- `layout.test.ts`: każde pasmo widać na ≥ 45% szerokości; `placeBands` kończy się także dla danych, których nie da się rozłożyć; planeta domyka się bez skoku i mieści w kadrze; oczy nie wychodzą poza swojego potwora.
- Tekst slajdu: puste pola dają automat, wyłączenie i włączenie zachowuje wpisane słowa, bez tekstu pole rysunku jest wyższe.
- Powtarzalność: ten sam `seed` daje te same oczy i futro.
- Store: wybór „Gór” i powrót to jeden krok cofania; projekt bez `scenery` otwiera się bez zmian; zmiana trybu na „Same zdjęcia” zdejmuje tło.

## 6. Kryteria akceptacji

- GPX wielodniowy → Tło → „Góry” → okładka w 4:5 i 9:16 wygląda jak makieta; każdy dzień widać.
- GPX jednodniowy → jedna prawdziwa grań i jej echa.
- Słońce stoi nad najwyższym punktem; po wyłączeniu znika.
- „Dodaj slajd” → „Góry” → rysunek z trasy, tytuł i podpis wypełnione; przełącznik „Tekst” je chowa.
- Tytuł i liczby na okładce da się przesuwać i edytować jak zwykle; w 9:16 domyślnie omijają strefy Instagrama.
- 1:1 i 16:9 nie mają uciętych gór ani pustej połowy kadru.
- Plik bez wysokości: kafelek nieaktywny z wyjaśnieniem.
- Eksport = podgląd dla wszystkich pięciu stylów w 4:5 i 9:16, także w skali 2×.
- Przesuwanie tytułu na tle „Gór” jest płynne (rysunek nie liczy się od nowa przy każdej klatce).

## 7. Ryzyka

- **Prawdziwe trasy są brzydsze niż przykładowa.** Stąd punkt kontrolny po kroku 5. Sprawdź płaską trasę, jedną wielką górę i kilka krótkich dni.
- **Planeta** przy jednej dominującej górze może wyglądać jak plama. Jeśli limit amplitudy nie wystarczy, większe wygładzenie przed dodawaniem ozdób.
- **Pominięte miejsce z `bgKind`** da zły kolor tekstu albo PNG zamiast JPG. Dlatego krok 4 wymaga przejścia całej listy.
