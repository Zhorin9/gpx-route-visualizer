# Plan: paragon z trasy jako wygląd slajdu „Podsumowanie”

> **Status: zrobione** na gałęzi `fix/font-picker-groups` (commity `99233e1`, `0867887`, `dc6969b` + poprawki
> z przeglądu: kolor tusza dobierany do papieru, pozycje bez miejsca pomijane zamiast rysowane poza papierem,
> dopasowanie szerokości linii, edytowalny nagłówek). Nie przekazuj tego planu do realizacji. Nagłówek to samo
> „PARAGON”, bez przedrostka TRIPCARD.

Dokument dla wykonawcy. Po każdym kroku `npm run typecheck`, `npm test`, `npm run lint`.
Stan odniesienia: `fix/font-picker-groups`, `7ed858c`.

---

## 1. Cel

Ostatni slajd karuzeli jako **paragon**: wąski pasek papieru termicznego z ząbkowaną krawędzią,
nagłówkiem (nazwa trasy lub miejsca, data, godzina), pozycjami-statystykami i podsumowaniem:

```
      TRIPCARD · PARAGON
   Dolomity · 12.08.2026 06:42
--------------------------------
DYSTANS              87,3 km
PRZEWYŻSZENIE        1 420 m
CZAS JAZDY           4:12:08
NAJWYŻSZY PUNKT      2 239 m
KAWA                 ×3
--------------------------------
RAZEM                    WARTO
       ||| |||| | ||| ||
     dziękujemy, zapraszamy
```

Liczby pochodzą z tych samych danych co nagłówek statystyk i slajd „Podsumowanie”, a nie z osobnego
mechanizmu.

## 2. Co już istnieje (użyj tego)

- Slajd danych `kind: 'summary'` (`src/types.ts`, `Slide.figures`, `figureSize`, `question`), rysowany na
  canvasie w `drawSummary` w `src/utils/drawSlide.ts`. Wartości liczy `figureValue(figure, scene)`, a etykiety
  dają `FIGURE_LABELS` w `src/utils/series.ts`.
- Wygląd projektu `scene.look` (czcionka, kolory) i tło slajdu (`slide.background`, `ownLook`).
- Ramka (wrapper) „bilet” w `src/utils/wrappers/ticket.ts`. Weź z niej wzorce rysowania papieru i cieni
  (`paperOnGround`, `colors` z `wrappers/paint.ts`), ale paragon **nie jest wrapperem**, tylko wyglądem
  treści slajdu.

## 3. Decyzje

| Temat | Decyzja |
|---|---|
| Gdzie | Nowe pole `Slide.summaryStyle?: 'figures' \| 'receipt'` (brak = `'figures'`, czyli dzisiejszy wygląd). Przełącznik w panelu slajdu „Podsumowanie”. |
| Pozycje | Domyślnie `slide.figures`. Opcja **„Jak w nagłówku statystyk”**: bierze klucze i kolejność statystyk wybranych w nagłówku (`statsSlice`, `useStatsChips`) i mapuje je na `SummaryFigure` tam, gdzie się da. Pomija te, których brak w `SummaryFigure`. |
| Własne pozycje | `Slide.receiptLines?: { label: string; value: string }[]` (np. „Kawa” / „×3”), maks. 6, dopisywane pod statystykami. |
| Podsumowanie | `Slide.receiptTotal?: string` (domyślnie „WARTO” / „WORTH IT” z i18n). Pole `question` zostaje i rysuje się pod paragonem, jak dziś. |
| Czcionka | Domyślnie mono (`JetBrains Mono` lub `DM Mono`, obie są w projekcie) niezależnie od wyglądu projektu. Opcja „czcionka projektu”. |
| Kolory | Papier `#fbf8f1` (stała `PRINT` w `utils/templates.ts`), tusz z `look`. Tło slajdu za paragonem jak dziś (`slide.background`). |
| Kod kreskowy | Dekoracja deterministyczna z hasha nazwy trasy (bez prawdziwego kodowania). |
| Pogoda | Jeśli wdrożono plan `PLAN-naklejka-pogoda.md`, opcjonalna linia „POGODA 24°C, wiatr 30 km/h” z tego samego modelu. Jeśli nie, pomiń bez śladu w kodzie. |

## 4. Kroki

1. **Typy:** `src/types.ts`, `Slide`: `summaryStyle`, `receiptLines`, `receiptTotal`, `receiptFont?: 'mono' | 'project'`,
   `receiptFromStats?: boolean`.
2. **Mapowanie statystyk:** funkcja `figuresFromStats(statKeys): SummaryFigure[]` w `src/utils/series.ts`
   z testem. Przejrzyj `StatKey` w `src/types.ts` i `src/features/stats/model/definitions.ts`.
3. **Rysowanie:** w `src/utils/drawSlide.ts` dodaj `drawReceipt(ctx, slide, scene, ink)` i wywołaj ją
   w `drawSummary` (albo w `drawDataSlide`) przy `summaryStyle === 'receipt'`. Dla czytelności wydziel ją do
   nowego pliku `src/utils/receipt.ts`. Zasady:
   - szerokość papieru ok. 62% szerokości slajdu, wyśrodkowany, z lekkim obrotem (np. −2°) i cieniem;
   - wysokość dopasowana do liczby linii, a przy braku miejsca zmniejszaj czcionkę
     (wzorzec `shrinkFontUntilFits` z `utils/canvasText.ts`);
   - wiersze: etykieta do lewej, wartość do prawej, wypełnienie kropkami lub spacjami w mono;
   - ząbkowana krawędź górna i dolna (ścieżka zygzaku), linie przerywane jak w `ticket.ts`;
   - respektuj `SAFE_BAND` (strefy Instagrama w 9:16), tak jak `drawSummary`.
4. **Podgląd w edytorze:** sprawdź, jak podgląd slajdu danych trafia na scenę (szukaj użyć `drawDataSlide`).
   Paragon ma iść tą samą drogą, bez osobnej implementacji w Konva.
5. **Panel:** w panelu slajdu podsumowania (szukaj miejsca edycji `figures` / `question` w
   `src/components/panel/`): segment „Liczby / Paragon”, a dla paragonu: „Jak w nagłówku statystyk”, lista
   własnych pozycji (dodaj/usuń), pole „Razem”, czcionka mono/projektu.
6. **i18n:** klucze `receipt.*` w `pl.ts` i `en.ts`, w tym domyślne nagłówki („PARAGON”, „dziękujemy, zapraszamy”).
7. **Szablony:** czy szablon stylu przenosi `summaryStyle`? Rekomendacja: tak w części „layout”. Sprawdź
   `TemplateParts` i jak szablon traktuje slajdy danych. W razie wątpliwości zapytaj właściciela.

## 5. Testy
- `receipt.test.ts`: układ linii (liczba, kolejność, zmniejszanie czcionki przy wielu liczbach) jako czysta
  funkcja `receiptLayout(...)` zwracająca pudełka, oddzielona od rysowania.
- `figuresFromStats`: mapowanie i pomijanie nieznanych.

## 6. Kryteria akceptacji
- Karuzela 4:5 z GPX → slajd Podsumowanie → „Paragon” → wygląda jak wyżej, eksport = podgląd.
- 9:16: paragon nie wchodzi w strefy interfejsu Instagrama.
- Zmiana statystyk w nagłówku przy „Jak w nagłówku statystyk” zmienia pozycje paragonu.
- Projekt bez GPX: slajd Podsumowanie zachowuje się jak dziś (`noRoute`).

## Styk z innymi planami
- `PLAN-szablony-karuzeli.md` może wstawiać slajd „Podsumowanie” ze `summaryStyle: 'receipt'` jako zakończenie.
  Zrób ten plan najpierw albo uzgodnij nazwy pól.
- `PLAN-naklejka-pogoda.md`: opcjonalna linia pogody (patrz decyzje).
