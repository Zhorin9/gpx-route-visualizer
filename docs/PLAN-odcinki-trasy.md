# Plan: odcinki i podjazdy na trasie

Dokument dla wykonawcy. Po każdym kroku `npm run typecheck`, `npm test`, `npm run lint`.
Stan odniesienia: `fix/font-picker-groups`, `7ed858c`.

---

## 1. Cel

Użytkownik wyróżnia fragment trasy, np. podjazd na przełęcz, odcinek szutrowy albo dzień 2. Odcinek ma:

- **własny kolor** (lub grubszą linię / poświatę) na mapie, nad zwykłą linią trasy;
- **etykietę** przy odcinku: „Passo Giau · 9,9 km · 922 m · 9,3%”;
- **wyróżnienie na profilu wysokości** (zakres podświetlony, ta sama barwa);
- opcjonalnie **mini-profil** samego odcinka jako osobny element.

Podpowiedzi: wykryte automatycznie podjazdy, jeden klik i „Dodaj jako odcinek”.

## 2. Co już istnieje

- **Wykrywanie podjazdów:** `detectClimbs()` w `src/features/elevation-profile/model/climbs.ts` zwraca
  `Climb { startIdx, endIdx, gainM, lengthKm, avgGrade }`. Używaj tego, nie pisz nowego.
- `Slide.climb` w slajdzie Profil rysuje najstromszy podjazd (`drawProfile` w `src/utils/drawSlide.ts`).
- Rysowanie nad trasą: `addRouteDecoration()` w `src/core/route/providers.ts`. Komponent dostaje `geometry`
  i rysuje w grupie trasy. To właściwe miejsce na odcinki.
- `provideRouteColoring()` jest **jednym** hookiem, który zajmuje już `data-color`. **Nie używaj go** do
  odcinków, bo nadpisałoby to kolorowanie danymi.
- Profil wysokości: `src/features/elevation-profile/canvas/` (`overlays/`, `chartPainters.ts`, `scene.ts`).
- Etykiety z linią odniesienia: `src/components/place/leader/`, `LeaderLine.tsx`, `WaypointLabel.tsx`.
- Zakres trasy (przycięcie): `src/hooks/useRouteRange.ts`. Indeksy odcinków odnoszą się do pełnego śladu,
  a przy przyciętym zakresie odcinek poza nim jest ukryty lub przycięty.

## 3. Decyzje

| Temat | Decyzja |
|---|---|
| Model | `RouteSegment = { id: number; startIdx: number; endIdx: number; name: string; color: string; style: 'color' \| 'glow' \| 'thick'; label: boolean; labelFields: ('distance' \| 'gain' \| 'grade' \| 'name')[]; labelOffset?: { dx, dy } }`. Lista w dokumencie projektu (z undo), maks. 6. |
| Indeksy | Na pełnym, nieprzyciętym śladzie (jak `Climb`). Przy zmianie pliku GPX odcinki są czyszczone. |
| Wiele dni | Ślad wielodniowy jest sklejony z przerwami (`breaks` w `seriesRoute`). Odcinek nie przechodzi przez przerwę, więc przytnij go przy tworzeniu. |
| Tworzenie | (a) lista wykrytych podjazdów z przyciskiem „Dodaj”, (b) suwak zakresu w km (od–do) w panelu, (c) etap 2: przeciągnięcie po profilu. |
| Rysowanie na mapie | Dekoracja trasy, czyli ścieżka odcinka nad linią trasy z tą samą grubością + `style`. Animacja rysowania trasy (`useRouteHead`): odcinek pojawia się tylko do głowy. |
| Etykieta | Element na płótnie per odcinek (`useInstances` w `CanvasElementDefinition`, instancje `segment:{id}`), więc da się ją przeciągać, a linia odniesienia prowadzi do środka odcinka. |
| Profil | Nakładka w `elevation-profile/canvas/overlays/`: wypełnienie zakresu kolorem odcinka (alfa ~0.35) + nazwa nad nim. |
| Paleta | Domyślne kolory z `src/core/data/palettes.ts` lub `STICKER_COLORS` (`utils/sticker.ts`), dobrane tak, by odróżniały się od koloru trasy. |

## 4. Kroki

1. Folder `src/features/segments/` z `model.ts`: typy, `segmentStats(points, seg)` (dystans, przewyższenie,
   średnie nachylenie, liczone tak jak w `climbs.ts`), `clipToRange`, `clipToBreaks`. Testy.
2. Store: slice albo pole w istniejącym (szukaj, gdzie żyją rzeczy trasy, np. `routeSlice.ts`). Akcje
   `addSegment`, `updateSegment`, `removeSegment`. Undo.
3. `SegmentDecoration.tsx` + `addRouteDecoration(SegmentDecoration)` w `registerSegments()`. Pobierz punkty
   ekranowe z `geometry` (sprawdź API `RouteGeometry` w `src/core/route/geometry.ts`).
4. Etykieta jako element płótna z `useInstances`. Wzór instancji: `chat-sticker` / `annotation-arrow`
   (`kind:id`, `canvasElement()` dzieli po `:`).
5. Nakładka na profilu (`overlays/`), włączana, gdy istnieją odcinki.
6. Panel: sekcja w zakładce Trasa (`registerPanelSection({ tab: 'route', … })`) z listą odcinków, wykrytymi
   podjazdami (progi z `ClimbThresholds`), kolorem, stylem i polami etykiety.
7. i18n `segments.*`. Wpis w `src/features/register.ts`.
8. Eksport: dekoracje i elementy idą przez Konva, więc sprawdź PNG 2× i przezroczysty PNG samej trasy
   (czy dekoracje są w nim uwzględniane; jeśli trasa z odcinkami ma być w przezroczystym PNG, odcinki też).

## 5. Pułapki
- Wygładzanie (`src/core/data/smoothing.ts`) i uproszczenie ścieżki: odcinek musi trafić idealnie w linię
  trasy. Licz go z tej samej geometrii, a nie z surowych punktów.
- Szkicowa mapa i trasa schematyczna (`utils/schematicRoute.ts`, `RouteStyle.shape`): ścieżka jest tam
  przetworzona. Odcinek musi korzystać z tego samego przetworzenia albo dla `shape !== normal` być
  wyłączony z komunikatem. Wybierz pierwszą opcję, jeśli `RouteGeometry` daje indeks → pozycja.
- Kolorowanie danymi (`data-color`) aktywne: odcinek w stylu `color` przykryje gradient. To zamierzone, ale
  pokaż podpowiedź.

## 6. Kryteria akceptacji
- `sample.gpx` → wykryte podjazdy na liście → „Dodaj” → kolor na mapie, etykieta z poprawnymi liczbami
  (zgodnymi z `detectClimbs`), podświetlenie na profilu.
- Zmiana zakresu trasy ukrywa lub przycina odcinek. Undo/redo działa.
- Animacja trasy w wideo nie psuje się (odcinek rośnie razem z głową).

## Styk z innymi planami
Niezależny. Wspólne: `register.ts`, `i18n/*.ts`. Nie dotyka `provideRouteColoring`.
