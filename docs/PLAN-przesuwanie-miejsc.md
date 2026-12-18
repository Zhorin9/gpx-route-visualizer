# Plan: przesuwanie kropki/ikony miejsca po trasie

Dokument dla wykonawcy. Po każdym kroku `npm run typecheck`, `npm test`, `npm run lint`.
Stan odniesienia: `main`, `3122da4`. Nowa gałąź od `main` (np. `feature/przesuwanie-miejsc`), nie od
`feature/creative-backdrops` (tam leżą niezacommitowane układy kreatywne).

Sugestia: Opus · medium (jasny zakres: `components/place`, panel miejsca, store, testy).

---

## 1. Cel

Dziś miejsca na trasie (kropka, ikona, polaroid z podpisem) nie da się przesunąć wzdłuż trasy: przeciąga się
tylko napis/zdjęcie, a żeby zmienić położenie kropki, trzeba miejsce usunąć i dodać od nowa (tracąc tekst,
zdjęcie, kadr, krój).

Po zmianie:
1. Kropkę/ikonę **przeciągasz po trasie**: jedzie po linii, nie schodzi z niej. Napis i zdjęcie jadą razem z nią
   (zachowują `dx`/`dy`).
2. W panelu miejsca **pole „km”** i **strzałki** (na zaznaczonym miejscu) przesuwają je po trasie o mały krok,
   z Shiftem o duży.
3. **Jedno przeciągnięcie = jeden krok cofania**.

Poza zakresem (etap 2): przyciąganie do szczytu podjazdu, granicy odcinka, miejsca zdjęcia z EXIF.

## 2. Co już istnieje

- Model: `Waypoint.trackPos` (ułamkowy indeks w pełnym śladzie) i `dx`/`dy` (przesunięcie etykiety
  od kotwicy, piksele sceny) — `src/types.ts:191`.
- Render: `RouteGroup.tsx:148` liczy kotwicę `applyTransform(pointAt(projected, wp.trackPos), transform)`
  i renderuje `WaypointLabel`. W `WaypointLabel.tsx` przeciągalna jest tylko grupa etykiety
  (`dragged` jako stan lokalny, `updateWaypoint` na `onDragEnd`) — ten sam wzorzec dla kotwicy.
  Kotwica: `AnchorSymbol` (`src/components/place/AnchorSymbol.tsx`), dziś bez obsługi myszy.
- Najbliższy punkt trasy: `nearestPointOnPolyline(projected, x, y, start, end)` w `src/utils/geometry.ts:21`,
  używany przy dodawaniu miejsca (`RouteGroup.tsx:108`, w układzie współrzędnych grupy trasy).
- Akcje: `addWaypoint`, `updateWaypoint` w `src/store/slices/elementsSlice.ts:313` / `:338`;
  etykiety historii w `src/store/history.ts` (`waypoint`).
- Skróty: `src/hooks/useKeyboardShortcuts.ts` — strzałki dziś przesuwają zaznaczenie (`nudgeSelection`)
  albo zmieniają slajd.
- Panel miejsca: `src/components/panel/PlaceEditor.tsx`.
- Z `trackPos` korzystają też: profil wysokości (`PositionMarker.tsx`), animacja (`core/animation/layers.ts`,
  `features/animation/hooks.ts`), naklejka mapy (`MapStickerNode.tsx`), podpisy (`utils/routeCaptions.ts`).
  Zmiana `trackPos` ma je zaktualizować sama — sprawdź każde po wdrożeniu.
- Planer podróży: miejsce z `stopId` samo idzie za przystankiem (`features/travel/store.ts:72`).

## 3. Decyzje

| Temat | Decyzja |
|---|---|
| Uchwyt | Kotwica przeciągalna zawsze, kursor `grab`. Pole trafienia większe niż kropka (`hitStrokeWidth` / niewidoczne kółko ok. 22 px w skali podglądu). `mousedown` zaznacza miejsce, jak dziś etykieta. |
| Konflikty | Nieaktywne w trybie dodawania miejsc (`addingWaypoint`), w trybie edycji trasy (`routeEditable`) i podczas odtwarzania animacji. `cancelBubble`, żeby nie przeciągać grupy trasy. |
| Ruch po trasie | Na `dragmove` pozycja wskaźnika w układzie grupy trasy → nowy `trackPos`. Konva nie może sam przesuwać kotwicy (`dragBoundFunc` zwraca punkt na trasie albo kotwica wraca na pozycję w `dragmove`); liczy się tylko `trackPos`. |
| Pętle i „tam i z powrotem” | Szukanie **lokalne**: najpierw okno wokół bieżącego `trackPos` (np. ±3% długości śladu, min. 200 punktów), poszerzane, gdy wskaźnik jest dalej od trasy niż próg. Bez tego kropka przeskakuje na drugą nitkę trasy biegnącą obok. Nowa funkcja `nearestPointNear(projected, x, y, around, window, range)` w `utils/geometry.ts`, z testami. |
| Zakres | Tylko w widocznym zakresie trasy (`range.start`–`range.end`), jak przy dodawaniu. |
| Etykieta | Jedzie z kotwicą (`dx`/`dy` bez zmian). |
| Wydajność | W trakcie ruchu `trackPos` jako stan lokalny `WaypointLabel` (jak `dragged`), bez zapisu do store w każdej klatce: nie rośnie historia, nie odpala się śledzenie zmian projektu ani przeliczenia w innych komponentach. `updateWaypoint(id, { trackPos })` raz, na `dragend`. Szukanie lokalne = kilkaset punktów na ruch zamiast całego śladu. Profil wysokości i animacja dostają nową pozycję dopiero po puszczeniu. |
| Historia | Jeden krok na przeciągnięcie; etykieta historii „Przesunięcie miejsca” (nowy klucz `waypoint:move`, pl i en). Strzałki: kolejne naciśnięcia w krótkim odstępie łączą się w jeden krok, jeśli historia już to umie (sprawdź `nudgeSelection`); jeśli nie — krok na naciśnięcie. |
| Klawiatura | Zaznaczone miejsce: ←/→ przesuwa po trasie (krok 0,1 km, Shift 1 km, w jednostkach projektu), ↑/↓ bez zmian (dotychczasowe przesunięcie). Sprawdź, czy dziś strzałki na zaznaczonym miejscu nie przesuwają etykiety — jeśli tak, zostaw to pod Alt. |
| Pole „km” | W `PlaceEditor`: liczba z jednostką projektu, zmiana zatwierdzana na blur/Enter, przeliczana na `trackPos` po skumulowanym dystansie (`cumKm`). Granice: widoczny zakres. |
| Planer podróży | Ręczne przesunięcie miejsca ze `stopId` odpina je od przystanku (`stopId: undefined`) i pokazuje komunikat („Miejsce odpięte od przystanku — nie pójdzie już za zmianami trasy”). |
| Zapis projektu | Bez zmian w formacie (`trackPos` już jest zapisywany). |

## 4. Kroki

1. `utils/geometry.ts`: `nearestPointNear(...)` + testy: trasa prosta, pętla (start = meta), „tam i z powrotem”
   z dwiema nitkami w odległości kilku pikseli — kropka nie przeskakuje na drugą nitkę; wskaźnik daleko od trasy
   — okno się poszerza.
2. Store: `updateWaypoint` z `trackPos` (już przechodzi?) + etykieta historii `waypoint:move`; odpięcie `stopId`
   przy przesunięciu. Test w `useAppStore.test.ts`: przesunięcie + undo, odpięcie przystanku.
3. `WaypointLabel.tsx` / `AnchorSymbol.tsx`: uchwyt kotwicy, stan lokalny w trakcie, zapis na końcu.
   `RouteGroup.tsx` przekazuje `projected`, `transform`, `range` (albo hook, żeby nie liczyć dwa razy).
4. `PlaceEditor.tsx`: pole „km”.
5. `useKeyboardShortcuts.ts`: ←/→ dla zaznaczonego miejsca.
6. i18n: `pl.ts`, `en.ts` (historia, pole km, komunikat o przystanku).
7. Sprawdzenie w przeglądarce (`preview_start`): przeciąganie na pętli i na trasie tam i z powrotem,
   profil wysokości i animacja po puszczeniu, undo, zapis i wczytanie projektu, eksport PNG (kotwica tam, gdzie
   w podglądzie).

## 5. Etap 2 (osobno)

- Przyciąganie w trakcie przeciągania do: szczytu podjazdu (`features/elevation-profile/model/climbs.ts`),
  granicy odcinka (`features/sections`), miejsca zdjęcia z EXIF (`photo.geo`, `utils/series.ts` `matchGeo`).
- Przycisk „Wróć na miejsce zdjęcia” w panelu miejsca ze zdjęciem.
