# Plan: zdjęcia na mapie

Dokument dla wykonawcy. Po każdym kroku `npm run typecheck`, `npm test`, `npm run lint`.
Stan odniesienia: `main`, `3122da4`. Nowa gałąź od `main` (np. `feature/zdjecia-na-mapie`).

Kolejność względem innych planów: po [PLAN-przesuwanie-miejsc.md](PLAN-przesuwanie-miejsc.md) i
[PLAN-wyglad-miejsca.md](PLAN-wyglad-miejsca.md) — wszystkie trzy dotykają `WaypointLabel.tsx`,
`RouteGroup.tsx` i `Waypoint`. Etapy A i B nie zależą od nich funkcjonalnie; etap C korzysta z przesuwania
kropki (ręczne przesunięcie zdejmuje przypięcie), ale działa i bez niego.

Sugestia: Opus · medium na każdy etap; etap C (czasy, strefy, cache dopasowań) można dać na Opus · high.

---

## 1. Cel

Slajdy z mapą i polaroidami (np. „trasa-z-schron” z wpisu o Gruzji) składa się dziś ręcznie: klik na trasie,
potem wybór zdjęcia z listy nazw plików (`IMG_4821.jpg`, bez podglądu), potem przesuwanie każdego polaroidu,
żeby nie zachodziły na siebie.

Użytkownik robi zdjęcia głównie **aparatem bez GPS** — w EXIF jest tylko czas. Dlatego najważniejsze jest
ręczne, wygodne układanie (etap A, B), a automatyczne przypinanie (etap C) opiera się na **czasie**, z GPS
jako dodatkiem.

- **Etap A — przeciągnij zdjęcie z puli na mapę.** Upuszczone na trasę tworzy miejsce w tym punkcie;
  upuszczone na polaroid/miejsce podmienia jego zdjęcie.
- **Etap B — „Rozsuń zdjęcia”.** Jeden przycisk rozkłada polaroidy tak, żeby nie zachodziły na siebie ani na
  trasę i nie wychodziły poza slajd; linie odnośników zostają. Jeden krok cofania.
- **Etap C — zegar aparatu i przypinanie po czasie.** Synchronizacja zegara jednym zdjęciem (różnica strefy
  i rozjechany zegar), potem „Przypnij zdjęcia na trasę” po czasie (i po GPS, gdy jest).

## 2. Co już istnieje

- **Przeciąganie z puli:** `PhotoPool.tsx` ustawia `PHOTO_DRAG_TYPE = 'application/x-gpx-photo'` (`:14`, `:104`).
  Upuszczanie obsługuje `CanvasStage.tsx` (`handleDragOver`, `handleDrop`, `slotUnderPointer` `:73`) —
  dziś tylko na ramki slajdów (`assignPhoto`) albo pliki z dysku (`importFiles`).
- **Trafienie w trasę:** `nearestPointOnPolyline(projected, x, y, start, end)` (`utils/geometry.ts:21`), użyte
  przy dodawaniu miejsca w `RouteGroup.tsx:108` (współrzędne grupy trasy: `routeTransform` + widok).
- **Miejsca:** `addWaypoint(trackPos)` zwraca id (`elementsSlice.ts:313`), `updateWaypoint` (`:338`).
  Kotwica miejsca: `applyTransform(pointAt(projected, wp.trackPos), transform)` (`RouteGroup.tsx:148`),
  etykieta/zdjęcie przesunięte o `dx`/`dy` (piksele sceny), układ z `placeLayout` (`components/place/placeLayout.ts`).
- **Dopasowanie po czasie i GPS:** `matchGeo(points, geo)` w `utils/series.ts:151` — najpierw GPS
  (`MAX_GPS_KM`), potem czas (`TIME_SLACK_MS = 15 min`). Cache `photoPlace` (WeakMap po `geo`, `:167`).
  Używane w: `slidePlace` (slajdy, „km 62”, kropki numerów na mapie — `mapDots`), `PhotoSlidesDialog.tsx:20`,
  `storyTemplates.ts:134`, `seriesSlice.ts:139`. Panel slajdu pokazuje źródło: `gps` / `time` / `manual`.
- **EXIF:** `utils/exif.ts` czyta `DateTimeOriginal`, `OffsetTimeOriginal` i GPS. Bez znacznika strefy
  `parseExifDate` (`:48`) traktuje czas jako **lokalny czas przeglądarki** — dla zdjęć z Gruzji (UTC+4)
  czytanych w Polsce to 2–3 h różnicy, więc 15-minutowa tolerancja nie łapie nic. Model aparatu
  (IFD0 `0x0110 Model`, `0x010F Make`) **nie jest** czytany.
- **Czasy w GPX:** `GpxPoint.time: number | null` (`types.ts:9`). Ślad z zegarka je ma, trasa zaplanowana
  (Komoot) — nie.
- **Toast z akcją:** `showToast(message, { label, run })` (`store/types.ts:137`, `components/ui/Toast.tsx`),
  widoczny 10 s.
- **Zapis projektu:** `PhotoRecord = Omit<Photo, 'image' | 'missing'>` — nowe pole w `Photo`/`PhotoGeo`
  zapisze się samo; nowe pole dokumentu w `INITIAL_DOCUMENT` też.

## 3. Etap A — przeciągnij zdjęcie z puli na mapę

| Temat | Decyzja |
|---|---|
| Gdzie działa | Tylko gdy na scenie jest trasa (projekt z mapą) i tylko na slajdzie z mapą. Ramki slajdów mają **pierwszeństwo** (dzisiejsze zachowanie bez zmian): najpierw `slotUnderPointer`, potem miejsce, potem trasa. |
| Cel upuszczenia | (1) **Miejsce** — prostokąt zdjęcia/podpisu z `placeLayout` + `dx`/`dy` wokół kotwicy (zapas 8 px): podmiana `photoId`, `photoCrop: undefined`. (2) **Trasa** — najbliższy punkt w promieniu 24 px ekranu (`nearestPointOnPolyline` w zakresie `range`): nowe miejsce `addWaypoint(pos)` + `photoId`, jeden krok historii (`waypoint:addPhoto`). (3) Nic — brak reakcji (nie importujemy jako nowe zdjęcie). |
| Współrzędne | Z `DragEvent` (`clientX/Y`) do sceny jak w `slotUnderPointer` (`/ previewScale`), dalej do układu grupy trasy odwrotnością `transform` (ta sama złożona transformacja co w `RouteGroup`). Funkcja czysta `routeHitAt(stagePt, projected, transform, range, radius)` w `core/route/` z testem. |
| Podpowiedź w trakcie | W `dragover`: podświetlenie celu — obrys miejsca albo kropka-duch na trasie w punkcie upuszczenia. Liczone **w `requestAnimationFrame`** (najwyżej raz na klatkę) i tylko gdy kursor jest w obrysie trasy powiększonym o promień — `dragover` strzela co kilkadziesiąt ms. Stan podświetlenia lokalny w `CanvasStage`, poza store. |
| Pliki z dysku | Plik obrazu upuszczony na trasę: `importFiles` + utworzenie miejsca z tym zdjęciem (po wczytaniu). Upuszczony gdzie indziej — jak dziś. |
| Panel miejsca | Lista „Zdjęcie” w `PlaceEditor` zostaje, ale dostaje miniatury (dziś same nazwy plików). |
| Wygląd | Nowe miejsce dostaje wygląd wspólny (`pointStyle`) i jest zaznaczone, jak po kliknięciu „dodaj miejsce”. |

## 4. Etap B — „Rozsuń zdjęcia”

| Temat | Decyzja |
|---|---|
| Wejście | Przycisk w sekcji miejsc (`ElementsTab` / lista miejsc) i w panelu miejsca: „Rozsuń zdjęcia”. Aktywny przy ≥ 2 miejscach z widocznym zdjęciem lub podpisem. |
| Co się zmienia | Tylko `dx`/`dy` miejsc (kotwice zostają na trasie). Jeden krok historii `waypoint:spread`. |
| Algorytm | Czysta funkcja `spreadLabels(items, route, bounds, opts)` w `components/place/spread.ts`: prostokąty etykiet (z `placeLayout`, z pochyleniem obrysu, jeśli jest), kotwice, polilinia trasy w układzie sceny, granice slajdu kotwicy (karuzela: etykieta zostaje na **tym samym slajdzie** co jej kotwica, z marginesem bezpiecznym). Iteracyjne odpychanie (np. 120 kroków): prostokąt–prostokąt, prostokąt–trasa (odcinki w pobliżu), sprężyna do kotwicy (odnośnik nie dłuższy niż ~2× szerokość zdjęcia), twarde granice slajdu. Deterministyczny (bez losowości), żeby drugie kliknięcie nie mieszało układu. Start z obecnych `dx`/`dy`, więc ręczne poprawki są punktem wyjścia. |
| Wydajność | k ≤ ~30 prostokątów, kilkaset odcinków trasy w pobliżu (wstępne odfiltrowanie po obrysie) → O(k²·iter) liczone **raz na kliknięcie**, nie na żywo. Bez Web Workera. |
| Wynik | Toast „Rozsunięto N zdjęć” z „Cofnij”. Gdy nie da się rozsunąć bez nakładania (za mało miejsca) — wynik najlepszy z możliwych + komunikat „Część zdjęć dalej się nakłada — zmniejsz rozmiar albo przenieś je na inny slajd”. |
| Testy | Dwa nachodzące prostokąty → rozłączne; prostokąt na trasie → zszedł z trasy; wszystkie w granicach slajdu; odnośnik nie dłuższy niż limit; ten sam wynik dla tego samego wejścia. |

## 5. Etap C — zegar aparatu i przypinanie po czasie

| Temat | Decyzja |
|---|---|
| Model aparatu | `exif.ts` czyta `Make` + `Model` z IFD0 → `PhotoGeo.camera?: string` (np. „FUJIFILM X-T30”). Brak → `''` (jeden wspólny „nieznany aparat”). Test na próbce z `Model`. |
| Przesunięcie zegara | Pole dokumentu `cameraClocks: Record<string, number>` (ms do **dodania** do czasu z EXIF, klucz = `camera`). Brak wpisu = 0. Zapisuje się z projektem (`INITIAL_DOCUMENT` + `{}` dla starych zapisów). |
| Czas zdjęcia | Funkcja `photoTime(geo, clocks)` = `geo.time + (clocks[geo.camera ?? ''] ?? 0)`. `matchGeo` przyjmuje `clocks` i porównuje czas skorygowany. **Cache** `photoPlace` musi mieć przesunięcie w kluczu (dziś klucz to tylko `geo` + `points`) — inaczej po synchronizacji slajdy pokażą stare km. Zaktualizuj wszystkie wywołania (`slidePlace`, `mapDots`, `PhotoSlidesDialog`, `storyTemplates`, `seriesSlice`). |
| Synchronizacja — gest | Gdy zdjęcie z czasem trafia ręcznie w konkretny punkt trasy z czasem — upuszczenie z puli na trasę (etap A) albo przesunięcie kropki miejsca ze zdjęciem (plan przesuwania) — i różnica od czasu trasy w tym punkcie przekracza tolerancję: toast „Zegar aparatu {{camera}} różni się o {{diff}} (np. +2 h 58 min). Ustawić dla wszystkich jego zdjęć?” z akcją. Akcja: `cameraClocks[camera] = czas trasy − czas EXIF`, jeden krok historii `camera:clock`. |
| Synchronizacja — panel | Sekcja „Zegar aparatu” w panelu zdjęć (`MediaTab` / pula): lista aparatów ze zdjęć projektu, przesunięcie „+2 h 58 min” z polem do ręcznej edycji (godziny/minuty) i „Wyzeruj”. Podpowiedź: „Strefa czasowa i spóźniony zegar aparatu — ustaw raz, a zdjęcia trafią na trasę po czasie”. |
| Przypnij zdjęcia na trasę | Przycisk w sekcji miejsc: dla zdjęć z dopasowaniem (`matchGeo` z `clocks`) i **bez** istniejącego miejsca z tym zdjęciem tworzy miejsca (jeden krok `waypoint:pinPhotos`), potem od razu „Rozsuń zdjęcia” (etap B) w tym samym kroku. Dialog przed: „Przypnę N zdjęć (X po czasie, Y po GPS). Z pozostałych M: brak czasu w zdjęciu / trasa bez czasów / poza trasą”. Gdy N > 15 — ostrzeżenie o tłoku na mapie i możliwość ograniczenia do zdjęć użytych na slajdach. |
| Przypięcie a ręczna zmiana | `Waypoint.pinnedBy?: 'time' \| 'gps'`. Zmiana zegara aparatu przelicza `trackPos` miejsc przypiętych po czasie. Ręczne przesunięcie kropki (plan przesuwania) i podmiana zdjęcia usuwają `pinnedBy`. |
| Trasa bez czasów | Wykrywane raz (`points.some(p => p.time != null)`). Przyciski czasu wyłączone z podpowiedzią „Ta trasa nie ma czasów (np. zaplanowana w Komoot) — przeciągnij zdjęcia z puli na trasę”. Przypinanie po GPS działa dalej. |
| Wydajność | Dopasowanie po czasie to O(n) po śladzie na zdjęcie; przy 50 zdjęciach i 10 000 punktów liczy się raz i trafia do cache. Punkty z czasem są rosnące — można użyć wyszukiwania binarnego zamiast liniowego (`nearestIndex` po czasie), co obniża koszt do O(log n). |
| Zapis | `PROJECT_VERSION` bez zmian; nowe pola opcjonalne. Test round-trip: `cameraClocks`, `PhotoGeo.camera`, `pinnedBy`. |

## 6. Kroki

**Etap A**
1. `core/route/`: `routeHitAt(...)` + testy (trafienie w promieniu, poza promieniem, poza `range`).
2. `CanvasStage.tsx`: kolejność celów (ramka → miejsce → trasa), podświetlenie w `requestAnimationFrame`,
   upuszczenie: podmiana zdjęcia / nowe miejsce ze zdjęciem / plik z dysku na trasę.
3. Store: akcja `addPhotoWaypoint(trackPos, photoId)` (jeden krok). Test.
4. `PlaceEditor.tsx`: miniatury w wyborze zdjęcia.
5. i18n pl/en. Sprawdzenie w przeglądarce: upuszczenie na trasę, na polaroid, na ramkę slajdu (bez zmian),
   pliku z dysku na trasę; undo; eksport.

**Etap B**
6. `components/place/spread.ts` + testy (tabela wyżej).
7. Akcja `spreadWaypointLabels()` w store (zbiera anchory tak jak `RouteGroup` — wydziel wspólny hook/funkcję
   `waypointAnchors(...)`, żeby nie liczyć tego w dwóch miejscach inaczej). Przycisk, toast.
8. Sprawdzenie w przeglądarce na karuzeli z mapą: 6–8 polaroidów, w tym dwa przy granicy slajdów.

**Etap C**
9. `exif.ts`: `Make`/`Model` → `PhotoGeo.camera`. Test.
10. `cameraClocks` w dokumencie, `photoTime`, `matchGeo(…, clocks)`, cache z przesunięciem, wszystkie wywołania.
    Testy: zdjęcie 3 h obok trasy bez przesunięcia → brak dopasowania; z przesunięciem → dopasowane;
    cache odświeża się po zmianie przesunięcia.
11. Gest synchronizacji (toast przy upuszczeniu/przesunięciu) i sekcja „Zegar aparatu” w panelu zdjęć.
12. „Przypnij zdjęcia na trasę” z dialogiem, `pinnedBy`, przeliczanie po zmianie zegara, rozsunięcie po przypięciu.
13. i18n pl/en. Sprawdzenie w przeglądarce: zdjęcia z aparatu bez GPS i bez strefy (czas lokalny innej strefy)
    + ślad z czasami; synchronizacja jednym zdjęciem; „km” na slajdach zgadza się po synchronizacji;
    trasa bez czasów; zapis i wczytanie projektu.

## 7. Poza zakresem

- Dopasowanie po kolejności (zdjęcia bez czasu rozłożone wzdłuż trasy w kolejności plików) — zawodne, nie teraz.
- Odczyt zegara z kilku aparatów naraz z jednego zdjęcia wzorcowego (np. telefon z GPS jako wzorzec dla aparatu) —
  możliwy dodatek do etapu C, gdy okaże się potrzebny.
