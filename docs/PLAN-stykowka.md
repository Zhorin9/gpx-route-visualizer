# Plan: stykówka / pasek filmu (posty z sesji zdjęciowych)

Sugestia: Opus · medium (nowy styl ramki + układy + znaczniki; dużo rysowania, mało logiki).

Dokument dla wykonawcy. Po każdym kroku `npm run typecheck`, `npm test`, `npm run lint`.
Stan odniesienia: `main`, `f0790fe`. Nowa gałąź `feature/stykowka`. Bez commitu ani PR, dopóki właściciel nie poprosi.

---

## 1. Cel

Slajd wygląda jak **arkusz stykowy z negatywu**: zdjęcia w czarnej taśmie filmowej z perforacją, numerami klatek
i napisem na marginesie. Wybrane klatki są **zakreślone czerwonym markerem** (kółko, krzyżyk, ptaszek) — jak fotograf
wybierający kadry. Dobre na pierwszy slajd sesji („z 300 klatek wybrałem te”) i na kulisy.

Trzy części, każda użyteczna osobno:
1. Styl ramki **„Film”** (obok „Równa” i „Polaroid”).
2. Układy **„Stykówka”** — pasy klatek stykających się ze sobą.
3. **Znacznik klatki** na slocie (kółko / krzyżyk / ptaszek w kolorze markera).

## 2. Co już istnieje (użyj tego)

- `FrameKind = 'equal' | 'polaroid'` (`src/types.ts`, ok. linii 557), styl ramki we wspólnym kolażu i w wyjątku slajdu.
  Panel: `src/components/panel/MediaTab.tsx:46`, `src/components/panel/PhotoSlideStyle.tsx:27`.
- `frameInsets(slot, thickness, style, framed)` w `src/utils/layouts.ts:146` i `frameStyleFor(key)` (ok. linii 168).
- Rysowanie slotu i ramki: `SlotView` w `src/components/PhotoLayer.tsx` (ok. linii 321), `Rect` ramki z cieniem.
  Zwróć uwagę na `seamless` (komórki bez odstępu stykają się na pełnym pikselu) — pas filmu tego potrzebuje.
- Układ „Pas filmowy ×4” (`n7`/`n7b` w `src/utils/layouts.ts:90`) — dziś z polaroidami.
- Szablon „Film” (`src/utils/templates.ts:82`) i znacznik miejsca `PhotoMarker: 'film'` — weź z nich kolory, żeby film
  wyglądał tak samo w całej aplikacji.
- Marker (`src/features/marker/`, `outline.ts`) — ręczna kreska. Użyj jej wzorca, żeby znacznik klatki wyglądał
  „z ręki”, a nie jak figura geometryczna.

## 3. Decyzje

| Temat | Decyzja |
|---|---|
| Ramka „Film” | `FrameKind` dostaje `'film'`. Czarna taśma (`#151412`, lekko ciepła), góra i dół grubsze (perforacja), boki cienkie. `frameInsets` dla `'film'`: góra/dół ok. `thickness * 2.2`, boki `thickness * 0.5`. |
| Perforacja | Zaokrąglone prostokąty w kolorze **tła slajdu** (przezroczyste dziury), rozstaw stały względem wysokości klatki, liczba dopasowana do szerokości. Czysta funkcja geometrii. |
| Napisy na marginesie | Numer klatki („12”, „12A”) i napis brzegowy w kolorze bursztynowym (`#e8a64a` z szablonu „Film”), mono. Napis brzegowy domyślnie **„TRIPCARD 400”** — bez prawdziwych marek filmów. Edytowalny w panelu. |
| Numeracja | Ciągła przez slajdy karuzeli (slajd po slajdzie, slot po slocie). `CollageStyle.filmStart?: number` (domyślnie 1) — przy karuzeli z dwóch projektów druga część może zacząć od np. 13. |
| Cień | Ramka „Film” bez miękkiego cienia, gdy klatki się stykają (pas ma być ciągły); z cieniem, gdy slot jest obrócony lub stoi osobno. |
| Układy | Nowa podgrupa w kreatywnych: `f1` „Stykówka 3×3” (trzy pasy po trzy klatki, 4:5), `f2` „Dwa pasy ×4” (16:9 i 1:1), `f3` „Pas pionowy ×4” (9:16). Klatki w pasie stykają się (bez odstępu), pasy rozdzielone odstępem. **Pasy bez obrotu w v1** (obrót osobnych komórek rozrywa pas). Dla brakujących proporcji `orientation`, jak `g3h`/`w1p`. |
| Domyślny styl ramki | `frameStyleFor` zwraca `'film'` dla `f1`–`f3` i dla `n7`/`n7b`. |
| Znacznik klatki | `SlotAssignment.mark?: 'circle' \| 'cross' \| 'check'`, kolor `CollageStyle.markColor?` (domyślnie `#d6362b`, czerwony tłusty ołówek). Rysowany nad zdjęciem, lekko wychodzi poza klatkę, kształt „z ręki” deterministyczny (ziarno z `photoId`, żeby nie drgał między klatkami). |
| Wideo | Ramka i znaczniki to część sceny — nic nie zmieniaj w animacji. |

## 4. Kroki

1. **Typy:** `'film'` w `FrameKind`, `filmStart`, `filmEdge?: string` i `markColor` w `CollageStyle`, `mark` w `SlotAssignment`.
   Typ parametru `frameInsets` zamień na `FrameKind`.
2. **Geometria (czyste funkcje):** nowy `src/utils/filmFrame.ts`: `filmInsets(...)`, `filmHoles(slotW, slotH, thickness) → Rect[]`,
   `filmNumber(slides, slideIndex, slotIndex, start) → string`. Testy.
3. **Rysowanie ramki:** w `SlotView` dla `'film'`: `Shape` z `sceneFunc` (taśma, dziury przez `globalCompositeOperation =
   'destination-out'` albo rysowanie w kolorze tła — wybierz to, co daje przezroczystość przy tle `transparent`), numery i napis.
4. **Układy:** `f1`–`f3` w `src/utils/layouts.ts`, `LayoutKey` w `src/types.ts`, etykiety w i18n, miniatury w `LayoutGlyph.tsx`
   (sprawdź, czy rysują się same z komórek). Sprawdź 4:5, 9:16, 1:1, 16:9.
5. **Znacznik:** rysowanie w `SlotView` (nad zdjęciem, pod zaznaczeniem); przełącznik w `src/components/SlotToolbar.tsx`
   (trzy kształty + „brak”), kolor w panelu kolażu obok koloru ramki.
6. **Panel:** „Film” w obu segmentach stylu ramki; dla „Film”: pole „Napis na marginesie” i „Pierwsza klatka nr”.
7. **Szablon (opcjonalnie):** „Stykówka” w `src/utils/templates.ts`: jasne tło jak stół podświetlany (`#f2efe8`), ramka „Film”,
   układ `f1`, krój mono w tekście.
8. **i18n:** `pl.ts`, `en.ts`.

## 5. Testy

- `filmFrame.test.ts`: dziury mieszczą się w taśmie, liczba dziur rośnie z szerokością, numeracja ciągła przez slajdy
  i od `filmStart`, pominięte slajdy (`skipped`) nie zabierają numerów.
- Test sklepu: zmiana układu na `f1` ustawia ramkę „Film” tak jak dziś kreatywne ustawiają polaroid.

## 6. Kryteria akceptacji

- 9 zdjęć, układ „Stykówka 3×3”, 4:5 → trzy ciągłe pasy filmu, numery 1–9, perforacja widoczna, eksport = podgląd.
- Tło przezroczyste (PNG): przez perforację widać przezroczystość.
- Dwa slajdy karuzeli: drugi zaczyna numerację od 10; „Pierwsza klatka nr” = 13 przesuwa wszystko.
- Znacznik „kółko” na klatce 5 wygląda jak ręczne zakreślenie, ten sam kształt w podglądzie i pliku.
