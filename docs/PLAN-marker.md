# Plan: marker (rysowanie odręczne po karcie)

Dokument dla wykonawcy. Po każdym kroku `npm run typecheck`, `npm test`, `npm run lint`.
Stan odniesienia: `main`, `7753be5`.
Wzór wyglądu i zachowania: prototyp `docs/prototypes/marker/index.html` (otwierany przez serwer dev:
`/docs/prototypes/marker/index.html`). Rozstrzyga wątpliwości co do układu, tekstów i stanów.

---

## 1. Cel

Pisak do rysowania po karcie: kółko wokół szczytu, podkreślenie, strzałka „to ja!”, zakreślenie słowa.
Ma wyglądać jak prawdziwy flamaster i **grać z krojem napisów**: gruby krój daje tępy, gruby pisak,
cienki krój daje cienki i ostry.

Ustalenia z prototypu:
- Wejście: przycisk **„Marker”** w siatce dodawania w zakładce Teksty (obok Strzałki).
- Rysunek należy **do karty** (slajdu): przesuwa się i eksportuje razem z nią.
- Na liście „Elementy na grafice” cały rysunek slajdu to **jeden wiersz** „Marker · N kresek” z przyciskiem
  „Dorysuj”.

## 2. Co już istnieje (wzorce)

- Element rysowany, wiele instancji, współrzędne ramki: `src/features/annotation-arrow/`
  (`index.tsx` z `registerCanvasElement`, `model.ts` z `ARROW_KIND` / `arrowKind` / `arrowIdOf`,
  `ArrowDrawing.tsx` z `SlideBox`, zaznaczaniem i commitem po przeciągnięciu). Marker robi to samo.
- Stan i akcje strzałek: `src/store/slices/elementsSlice.ts`, typy w `src/store/types.ts` (`arrows`,
  `addArrow`, `updateArrow`, `duplicateArrow`, `removeArrow`), dokument w `src/store/document.ts`,
  etykiety historii w `src/store/history.ts`.
- Slajd z pozycji: `useSlideAt(x)` (`src/store/selectors.ts`).
- Pasek nad zaznaczeniem: `src/components/FloatingBar.tsx` (już może wychodzić poza kadr).
- Skróty: `src/hooks/useKeyboardShortcuts.ts` (Ctrl+Z, Escape, Delete).
- Fonty: `src/utils/fonts.ts`. Krój ma `group` (`handwritten`, `script`, …), ładowanie przez `ensureFontLoaded`.
- Zapis projektu: `src/features/session/model.ts` (`PROJECT_VERSION = 1`) zapisuje `pickDocument`,
  więc nowe pole w `INITIAL_DOCUMENT` trafia do zapisu samo.
- Elementy UI-only, pomijane w eksporcie: nazwa `UI_ONLY` (`src/utils/exportImage.ts`).

## 3. Decyzje

| Temat | Decyzja |
|---|---|
| Biblioteka | `perfect-freehand` (MIT, ok. 5 KB, bez zależności). `getStroke(points, opts)` daje obrys kreski z naciskiem, zwężeniem końców i wygładzaniem. Obrys liczony przy renderze z zapisanych punktów, więc wynik jest deterministyczny i ten sam w podglądzie i eksporcie. |
| Model | `MarkerDrawing { id, strokes: MarkerStroke[], font: string \| null, linked: boolean }`, jeden na slajd, tworzony przy pierwszej kresce. `MarkerStroke { id, pen, color, size, font, points: [x, y, p][] }`. Punkty we współrzędnych ramki, jak teksty i strzałki. Slajd wyznacza środek obrysu całego rysunku (`useSlideAt`). |
| Pisaki | `felt` (flamaster: `source-over`, krycie .9), `fine` (cienkopis: 0,45× grubości, ostrzejsze końce), `highlighter` (zakreślacz: `multiply`, krycie .55, płaskie końce, bez nacisku), `crayon` (kredka: ziarno przez maskę `destination-in`, lekko poszarpany brzeg). Parametry jak w prototypie (`PENS`). |
| Profil kroju | Tabela `PEN_PROFILE` w `model.ts`: Permanent Marker → baza 20 px (tępy), Kalam → 13, Caveat → 9 (ostry), wraz z `thinning`, `taper` i `smoothing`. Inny krój: domyślne wartości grupy (`handwritten` ≈ Kalam, `script` ≈ Caveat, reszta ≈ Kalam). Suwak grubości mnoży bazę (40–220%). |
| „Do pary z napisami” | Kafel kroju ustawia `drawing.font` **i** krój napisów odręcznych (`group` `handwritten` / `script`) na tym slajdzie, w jednym kroku undo, jak w prototypie. Tytułu i statystyk nie zmienia. Przełącznik „Dopasuj pisak do kroju” (`linked`): gdy włączony, każda kreska bierze profil z `drawing.font`; gdy wyłączony, kreska zachowuje krój z chwili narysowania. |
| Domyślny krój | Najczęstszy krój odręczny wśród napisów slajdu, a bez takich napisów Kalam (ma polskie znaki). |
| Tryb rysowania | Stan UI poza historią: `markerMode: { drawingId, pen, color, size } \| null`. Ustawienia pisaka zapamiętane w preferencjach (`src/features/session/prefs.ts`), żeby następny rysunek zaczynał od ostatniego pisaka. |
| Historia | Jedna kreska to jeden krok undo (`marker:stroke`). Ctrl+Z w trybie rysowania cofa ostatnią kreskę zwykłym undo. Przeciągnięcie kreski, zmiana koloru, kolejności i usunięcie to osobne kroki, commit na koniec gestu, jak w `ArrowDrawing`. |
| Wejście wskaźnika | `pointerdown` / `move` / `up` na scenie w trybie rysowania. Nacisk z `e.pressure`, gdy `pointerType === 'pen'`, a w pozostałych przypadkach `simulatePressure` z perfect-freehand. Punkty bieżącej kreski w `ref` i rysowane wprost w Konvie, bez zapisu do store przy każdym ruchu. Dwa palce przerywają kreskę i oddają gest zoomowi. |
| Prowadzenie kreski | „Domykaj kółka”: gdy koniec kreski jest bliżej startu niż 32% przekątnej jej obrysu, dopisz punkty do startu (`closeLoop` z prototypu). „Wygładzaj drżenie ręki” zmienia `smoothing` / `streamline`. Oba to ustawienia pisaka, nie kreski. |
| Rozmiar danych | Przed zapisem uprość punkty (Ramer–Douglas–Peucker, tolerancja ok. 0,5 px), zaokrąglij do 0,1 i ogranicz do 2000 punktów na kreskę, żeby pliki projektu nie puchły. |
| Zaznaczanie | Klik w kreskę (poza trybem) zaznacza element `marker:<id>` i kreskę (`ui.markerStroke`). Trafienie po obrysie z `hitFunc`, z poszerzeniem dla cienkich kresek. Pasek elementu: Duplikuj, Na wierzch, Pod spód (kolejność w obrębie rysunku), Usuń. Panel zmienia się wtedy w „KRESKA”: kolor, grubość, pisak tej kreski. |
| Warstwy | Cały rysunek to jedna pozycja w `layerOrder`. Kolejność kresek tylko w obrębie rysunku. |
| Zakres etapu 1 | Bez animacji rysowania w wideo (kreski są statyczne) i bez gumki (usuwa się całą kreskę). Oba to kandydaci na etap 2. |

## 4. Kroki

1. `npm i perfect-freehand`. Sprawdź, że build (`npm run build`) nie zmienia podziału chunków ponad potrzebę.
2. `src/features/marker/model.ts`: typy, `MARKER_KIND` / `markerKind` / `markerIdOf` (jak strzałka), `PENS`,
   `PEN_PROFILE`, `profileFor(font)`, `strokeOptions(stroke, drawing)`, `closeLoop(points)`,
   `simplify(points)`, `defaultFontForSlide(texts, slide)`. Czyste funkcje z testami (`model.test.ts`):
   profil dla znanych krojów i dla grup, domykanie (blisko → domknięte, daleko → bez zmian), uproszczenie
   (mniej punktów, końce zachowane), krój domyślny.
3. `src/features/marker/outline.ts`: `strokeOutline(stroke, drawing) → Path2D`, z pamięcią podręczną
   po `stroke.id` + parametrach (WeakMap albo LRU), bo obrys liczy się przy każdym renderze. Ziarno kredki
   jako jeden wzór (pattern) tworzony raz.
4. Store (`elementsSlice.ts`, `types.ts`, `document.ts`, `history.ts`): pole `markers: MarkerDrawing[]`
   w dokumencie i akcje `addMarkerStroke(slide, stroke)`, `updateMarkerStroke`, `moveMarkerStroke`,
   `reorderMarkerStroke`, `duplicateMarkerStroke`, `removeMarkerStroke` (usuwa rysunek przy ostatniej kresce),
   `setMarkerFont(id, font)` (z krojem napisów, jeden krok), `removeMarker`. Stan `markerMode` w `uiSlice.ts`.
   Testy w `useAppStore.test.ts` wzorem bloku `annotation arrows`: kreska + undo, usunięcie ostatniej kreski
   kasuje rysunek, zmiana kroju zmienia napisy odręczne, a tytułu nie.
5. Stare projekty: `restoredDocument` (`session/model.ts:69`) łączy zapis z `INITIAL_DOCUMENT`, więc projekt
   bez `markers` dostanie `[]` bez podbijania `PROJECT_VERSION`. Dopisz test w `session/model.test.ts`
   (wzór: test z usuniętym kluczem, linia ~74) i round-trip z jedną kreską.
6. Przesuwanie i usuwanie slajdów: rysunek ma jechać ze slajdem tak samo jak strzałki. Strzałki obsługują
   `followSlides` w `seriesSlice.ts:19` oraz `keepInside` w `mediaSlice.ts:257` i `:274` (zmiana liczby
   slajdów karuzeli). Dołóż tam `markers`, przesuwając wszystkie punkty kresek o ten sam wektor co rysunek
   (nie punkt po punkcie, żeby kreska nie rozjechała się na granicy slajdów). Test.
7. `MarkerDrawing.tsx`: `SlideBox` + `Group`, każda kreska jako Konva `Shape` z `sceneFunc`
   (wypełnienie `Path2D`), `globalCompositeOperation` i kryciem pisaka. Zaznaczenie kreski: przerywana ramka
   w `SELECTION_OUTLINE`, nazwana `UI_ONLY`. Przeciąganie kreski z commitem na koniec, jak w `ArrowDrawing`.
8. `MarkerCanvas.tsx` (warstwa wejścia w trybie rysowania): przechwycenie wskaźnika na scenie, bieżąca
   kreska rysowana na żywo, kursor-końcówka (kółko w kolorze i rozmiarze pisaka, `UI_ONLY`), przygaszenie mapy
   w tle płótna, etykieta trybu „RYSUJESZ · Esc kończy · Ctrl+Z cofa kreskę” pod kartą.
9. Pasek pisaka nad kartą (`FloatingBar`, ciemnozielony jak w prototypie): 4 pisaki z podglądem,
   5 kolorów, grubość −/+ (ukryta na wąskim płótnie), Cofnij, Gotowe. Pozycja przyciśnięta do granic płótna.
10. Panel `MarkerFields.tsx` (Editor elementu): widok MARKER (Pisak, Do pary z napisami, Kolor, Grubość,
    Prowadzenie kreski, akcje Cofnij kreskę / Gotowe) i widok KRESKA (pisak, kolor, grubość wybranej kreski,
    Usuń kreskę / Rysuj dalej). Podglądy pisaków i krojów rysowane tym samym `strokeOutline`.
11. `index.tsx` z `registerMarker()` (order 23, zaraz po strzałce), wpis w `src/features/register.ts`.
    `useShowAgain` wchodzi w tryb rysowania na slajdzie w widoku. Wiersz na liście elementów:
    „Marker · N kresek” (poprawne liczby mnogie przez i18n) z przyciskiem „Dorysuj”.
12. Skróty (`useKeyboardShortcuts.ts`): Esc kończy tryb rysowania (przed obecnym odznaczaniem), Delete
    i Backspace usuwają zaznaczoną kreskę, a nie cały rysunek.
13. i18n `marker.*` w `pl.ts` i `en.ts`: nazwy pisaków, sekcji, przełączników, etykieta trybu, liczby mnogie
    kresek, etykiety historii.

## 5. Pułapki

- **`multiply` i warstwy Konvy.** Tryb mieszania działa tylko w obrębie jednego canvasa. Jeśli zdjęcie leży
  w innej `Layer` niż rysunek, zakreślacz nie przyciemni zdjęcia, tylko przezroczyste tło. Sprawdź
  w `OrderedLayers.tsx`, gdzie ląduje element. W razie potrzeby rysuj zakreślacz w warstwie zdjęcia albo
  przyjmij `source-over` z kryciem .45 i porównaj zrzuty.
- **Eksport.** Eksport renderuje scenę ponownie. Obrys musi pochodzić wyłącznie z zapisanych danych, bez
  stanu z `ref` bieżącej kreski. Kryterium: eksport = podgląd, także dla kredki (ziarno o stałym ziarnie
  losowym, nie `Math.random` przy każdym renderze).
- **Polskie znaki.** Permanent Marker i Reenie Beanie nie mają `latin-ext`, więc „ł”, „ą” i „ś” w napisach
  spadają do zastępczego kroju. To problem już dzisiejszy, ale kafel „Do pary z napisami” go eksponuje. Przy
  tym kafelku pokaż krótką notkę „bez polskich znaków”, gdy napisy slajdu je zawierają. Wymiana krojów to
  osobny temat.
- **Przechwycenie wskaźnika.** `setPointerCapture` potrafi rzucić (np. dla syntetycznych zdarzeń w testach
  i przy wielu palcach). Owiń w `try`.
- **Przeciąganie zaznaczonej kreski** unieważnia jej obrys w pamięci podręcznej. Klucz cache musi zawierać
  przesunięcie albo obrys trzeba przesunąć transformacją `Group`, a nie liczyć od nowa.
- **Wydajność.** Kilkadziesiąt kresek po kilkaset punktów: obrys tylko przy zmianie kreski, `perfectDrawEnabled`
  wyłączone, `listening` tylko na rysunku w trybie zaznaczania.
- **Dotyk.** Przewijanie panelu i pinch-zoom płótna nie mogą zaczynać kresek. Kreska startuje dopiero na
  `pointerdown` jednym palcem w obrębie karty.

## 6. Kryteria akceptacji

- „Marker” w Teksty → tryb rysowania na slajdzie w widoku, kursor pokazuje pisak, Esc kończy.
- Cztery pisaki wyglądają jak w prototypie (flamaster kryjący, zakreślacz przezroczysty nad zdjęciem
  i napisem, kredka z ziarnem).
- Zmiana kroju na Permanent Marker pogrubia kreski powiązanego rysunku i zmienia napisy odręczne slajdu.
  Caveat robi kreski cienkie i ostre. Jedno Ctrl+Z cofa całość.
- Kreskę da się zaznaczyć, przeciągnąć, zduplikować, przesunąć w kolejności i usunąć. Każda operacja to
  jeden krok undo.
- Rysunek jedzie ze slajdem przy zmianie kolejności i znika z nim przy usunięciu.
- Zapis do pliku i wczytanie odtwarzają rysunek co do piksela. Stary projekt bez `markers` się wczytuje.
- Eksport PNG = podgląd. Wideo pokazuje kreski statycznie.
- 1024×768 (szerokość panelu w aplikacji desktopowej) i 1440×900: pasek pisaka mieści się w jednym rzędzie
  albo przechodzi w wariant wąski.

## Styk z innymi planami

- Strzałka adnotacji zostaje osobnym elementem (geometryczna, z uchwytami). Marker jej nie zastępuje.
- `PLAN-szablony-karuzeli.md` / szablony: szablon może w przyszłości dostarczać gotowe kreski (np. kółko
  wokół zdjęcia). Model `MarkerDrawing` jest na to gotowy, ale to nie jest zakres tego planu.
- Wspólne pliki: `register.ts`, `elementsSlice.ts`, `types.ts`, `document.ts`, `history.ts`,
  `useKeyboardShortcuts.ts`, `i18n/*.ts`.
