# Plan: wygląd każdego miejsca osobno

Dokument dla wykonawcy. Po każdym kroku `npm run typecheck`, `npm test`, `npm run lint`.
Stan odniesienia: `main`, `3122da4`. Nowa gałąź od `main` (np. `feature/wyglad-miejsca`). Niezależny od
[PLAN-przesuwanie-miejsc.md](PLAN-przesuwanie-miejsc.md) (inne pola i inne miejsca w kodzie), ale dotyka
tych samych plików (`WaypointLabel.tsx`, `PlaceEditor.tsx`) — robić po kolei, nie równolegle.

Sugestia: Opus · medium (mały model danych, jedna funkcja układu, panel, testy).

---

## 1. Cel

Dziś znacznik zdjęcia miejsca (polaroid, kółko, kwadrat, klisza, sam podpis) i jego rozmiar S/M/L są
**wspólne dla wszystkich miejsc** (`pointStyle` w dokumencie). Co gorsza, przełączniki „Kształt” i „Rozmiar”
siedzą w panelu **jednego** miejsca (`PlaceEditor.tsx`, `PointPhoto`), a zmieniają wszystkie — łatwo się
na tym złapać.

Po zmianie:
1. „Kształt” i „Rozmiar” w panelu miejsca zmieniają **tylko to miejsce**. Np. cel wyprawy jako duży polaroid,
   postoje jako małe kółka.
2. Obok przycisk **„Ustaw dla wszystkich miejsc”**: ten wygląd staje się wspólny, wyjątki znikają.
3. Miejsce z własnym wyglądem ma znaczek „własny wygląd” i przycisk **„Jak pozostałe”** (usuwa wyjątek).
4. Nowe miejsca dostają wygląd wspólny.
5. **Pochylenie** zdjęcia każdego miejsca (suwak −15°…15°) i przycisk **„Rozrzuć naturalnie”**: wszystkie
   zdjęcia na trasie dostają lekko różne kąty, jak rzucone na stół. Dziś każdy polaroid ma ten sam kąt
   (`TILT = -3` w `Polaroid.tsx`), a kwadrat i klisza są proste — przy kilku zdjęciach wygląda to sztucznie.

## 2. Co już istnieje

- Typy: `PhotoMarker = 'polaroid' | 'circle' | 'square' | 'film' | 'label'`, `PointStyle { marker, size }`
  (`src/types.ts:222`), `Waypoint` (`src/types.ts:191`). Domyślnie `DEFAULT_POINT_STYLE`
  (`src/store/defaults.ts:92`), szerokości `MARKER_WIDTHS = { S: 120, M: 180, L: 260 }`
  (`src/components/place/markers/index.ts:34`).
- **Jedno miejsce, gdzie styl wpływa na rysowanie**: `placeLayout(waypoint, photo, style)`
  (`src/components/place/placeLayout.ts:35`), wołane tylko z `WaypointLabel.tsx:32`. Wystarczy tam podać
  wygląd scalony z wyjątkiem.
- Akcje: `updatePointStyle` (`elementsSlice.ts:342`, commit `waypoint:style:<pola>`), `updateWaypoint`
  (`elementsSlice.ts:338`).
- Szablony: `withTemplate` ustawia `pointStyle` przy części `points` (`templatesSlice.ts:122`);
  zapis własnego szablonu bierze `pointStyle` (`templatesSlice.ts:259`).
- Wzór „wyjątku” w projekcie: slajd z własnym wyglądem (`Slide.ownLook`, `ThisSlideSection.tsx`) —
  te same słowa i zachowanie w UI.
- Zapis projektu: `pickDocument` zapisuje `waypoints`, więc nowe pole w `Waypoint` zapisze się samo;
  stare projekty bez pola = bez wyjątku.

## 3. Decyzje

| Temat | Decyzja |
|---|---|
| Model | `Waypoint.look?: Partial<PointStyle>` — tylko pola, które różnią się od wspólnych. Brak pola = jak wszystkie. `PointStyle` dostaje `tilt?: number` (stopnie); brak = kąt domyślny znacznika (polaroid −3°, kwadrat i klisza 0°). |
| Pochylenie — rysowanie | `Marker` dostaje `tilt` w `MarkerProps`; `Polaroid`, `Square`, `Film` obracają grupę o ten kąt, a `nameArea` zwraca ten sam kąt (podpis na pasku polaroidu obraca się razem ze zdjęciem). Kółko (`Round`) bez pochylenia — suwak ukryty. Obrót wokół **środka** zdjęcia, żeby przy dużych kątach linia odnośnika (`intoPhotoMiddle`) dalej trafiała w środek. Dla kąta domyślnego polaroidu (−3°) wynik ma być **identyczny jak dziś** (stare projekty i eksporty bez przesunięcia): skompensuj zmianę punktu obrotu stałym przesunięciem i sprawdź testem pozycji rogów. |
| Pochylenie — panel | Suwak „Pochylenie” w `PointPhoto` (−15…15, krok 1, podwójne kliknięcie = domyślny), zapis do `look.tilt` jak kształt i rozmiar. „Ustaw dla wszystkich” przenosi też kąt. |
| „Rozrzuć naturalnie” | Przycisk w panelu miejsca (i w sekcji miejsc na liście elementów): jeden krok historii `waypoint:look:scatter`, każde miejsce ze zdjęciem dostaje `look.tilt` z zakresu ±(2…7)°, sąsiednie wzdłuż trasy (po `trackPos`) z przeciwnym znakiem. Losowanie z ziarnem zmienianym przy każdym kliknięciu (kolejne kliknięcie = nowy układ), wynik zapisany w miejscach, więc podgląd i eksport są zgodne. |
| Wygląd efektywny | Czysta funkcja `pointLook(waypoint, shared): PointStyle` = `{ ...shared, ...waypoint.look }` w `placeLayout.ts`, z testem. `WaypointLabel` woła `placeLayout(waypoint, photo, pointLook(waypoint, pointStyle))`. |
| Normalizacja | Ustawienie pola na wartość równą wspólnej usuwa je z `look`; pusty `look` → `undefined`. Dzięki temu „własny wygląd” nie zostaje po cofnięciu zmian ręcznie. Funkcja `withLook(waypoint, patch, shared)` z testem. |
| Panel | `PointPhoto` w `PlaceEditor.tsx`: „Kształt” i „Rozmiar” pokazują wygląd efektywny i zapisują do `look` tego miejsca (`updateWaypoint`). Pod nimi: znaczek „Własny wygląd” + „Jak pozostałe”, gdy `look` jest; zawsze „Ustaw dla wszystkich miejsc” (wyłączony, gdy nie ma czego zmieniać). |
| „Ustaw dla wszystkich” | Jeden krok historii: `pointStyle = pointLook(to miejsce)` i `look = undefined` we **wszystkich** miejscach. Nowa akcja `setSharedPointLook(id)` w `elementsSlice.ts`. |
| Szablony | Szablon z częścią „punkty” zmienia `pointStyle`, a **wyjątki zostają** (to świadoma decyzja użytkownika, jak `ownLook` slajdu). Sprawdź, co robi szablon z `ownLook`, i zachowaj się tak samo; jeśli tam wyjątki są czyszczone — czyść też tu. Zapis własnego szablonu bez zmian (tylko wygląd wspólny). |
| Miejsca bez zdjęcia | Kształt dotyczy tylko miejsc ze zdjęciem (jak dziś). Miejsce, które straci zdjęcie, zachowuje `look` na wypadek, gdy dostanie nowe. |
| Historia | `waypoint:look` (zmiana jednego miejsca), `waypoint:look:shared` („Ustaw dla wszystkich”), `waypoint:look:reset` („Jak pozostałe”). Etykiety pl/en w `history.ts`. |
| Wydajność | Scalanie dwóch małych obiektów w renderze jednego miejsca — bez memo i bez nowych subskrypcji store. `WaypointLabel` już subskrybuje `pointStyle`; `look` przychodzi z `waypoint`. Brak wpływu na mapę i eksport (ten sam Konva). |
| Zapis | Bez podbijania `PROJECT_VERSION`. Test round-trip w `session/model.test.ts`: miejsce z `look` zapisane i wczytane; stary zapis bez pola. |

## 4. Kroki

1. `placeLayout.ts`: `pointLook`, `withLook` + testy (wyjątek nadpisuje jedno pole; wartość równa wspólnej
   usuwa pole; pusty wyjątek znika).
2. Typy i store: `Waypoint.look`, akcje `setSharedPointLook(id)`, `resetPointLook(id)`, ścieżka `updateWaypoint`
   z `withLook`. Testy w `useAppStore.test.ts`: wyjątek + undo; „Ustaw dla wszystkich” czyści wyjątki innych
   miejsc w jednym kroku; zmiana wspólnego wyglądu nie rusza wyjątku.
3. `WaypointLabel.tsx`: wygląd efektywny.
4. `PlaceEditor.tsx`: przełączniki na wygląd miejsca, znaczek, „Jak pozostałe”, „Ustaw dla wszystkich miejsc”.
5. Szablony: sprawdzić zachowanie `ownLook` i dopasować (decyzja w tabeli). Test.
6. Pochylenie: `tilt` w `MarkerProps`, obrót w `Polaroid` / `Square` / `Film`, `nameArea`; test, że polaroid
   z kątem domyślnym ma te same rogi co przed zmianą. Suwak w panelu.
7. „Rozrzuć naturalnie”: czysta funkcja `scatterTilts(waypoints, seed)` z testem (zakres kątów, sąsiedzi
   z przeciwnym znakiem, miejsca bez zdjęcia pominięte) i akcja w store (jeden krok undo).
8. i18n `pl.ts`, `en.ts`.
9. Sprawdzenie w przeglądarce (`preview_start`): trzy miejsca, jedno duży polaroid, reszta kółka S; pochylenie
   jednego i „Rozrzuć naturalnie” kilka razy; stary zapisany projekt wygląda jak przedtem; zmiana szablonu;
   undo; zapis i wczytanie projektu; eksport PNG zgodny z podglądem.

## 5. Później (poza zakresem)

- Kształt linii odnośnika na miejsce (prosta / łuk / łamana) — to samo pole `look`, osobny etap.
- „Kopiuj wygląd miejsca” na inne miejsca (część pomysłu „kopiuj styl”).
