# Plan: jedna liczba jako bohater slajdu

Sugestia: Opus · medium (rozszerzenie istniejącego slajdu „Podsumowanie”).

Dokument dla wykonawcy. Po każdym kroku `npm run typecheck`, `npm test`, `npm run lint`.
Stan odniesienia: `main`, `f0790fe`. Nowa gałąź `feature/liczba-bohater`. Bez commitu ani PR, dopóki właściciel nie poprosi.

---

## 1. Cel

Slajd z **jedną ogromną liczbą** i krótkim podpisem — na otwarcie albo zamknięcie karuzeli:

```
        PRZEWYŻSZENIE
     2 340 m
  tyle w pionie w trzy dni
```

Liczba w kroju nagłówka, podpisy w kroju tekstu (para krojów z „Styl”). Liczba może pochodzić z trasy **albo być
wpisana ręcznie** („7 dni”, „14 schronisk”, „1 wieloryb”), więc działa też w Podróży i w „Same zdjęcia”.

## 2. Co już istnieje (użyj tego)

- Slajd danych `kind: 'summary'` z `summaryStyle: 'figures' | 'receipt'` (`src/types.ts`, ok. linii 470–530).
  Rysuje go `drawSummary` w `src/utils/drawSlide.ts` (ok. linii 201); paragon jest wydzielony do `src/utils/receipt.ts` —
  zrób tak samo.
- Wartości: `figureValue(figure, scene)` i etykiety `FIGURE_LABELS` w `src/utils/series.ts`.
- Tło slajdu: `slide.background` (styl / kolor / zdjęcie z rozmyciem i przyciemnieniem) i dobór tuszu
  `drawBackgroundAndPickInk`. Liczba na rozmytym zdjęciu działa więc od razu.
- `shrinkFontUntilFits` w `src/utils/canvasText.ts`, `SAFE_BAND` (strefy Instagrama w 9:16).
- Bez trasy slajd woła dziś `noRoute(...)` — ręczna liczba musi to ominąć.

## 3. Decyzje

| Temat | Decyzja |
|---|---|
| Gdzie | `SummaryStyle` dostaje `'hero'`. Przełącznik w panelu slajdu: „Liczby / Paragon / Jedna liczba”. |
| Źródło | `Slide.heroFigure?: SummaryFigure \| 'custom'` (domyślnie pierwsza z `slide.figures`, bez trasy `'custom'`). Przy `'custom'`: `heroValue?: string` i `heroUnit?: string`. |
| Podpisy | `heroLabel?: string` nad liczbą (puste = etykieta figury, przy `'custom'` brak) i `heroCaption?: string` pod nią. Pole `question` rysuje się jak dziś pod spodem. |
| Wartość i jednostka | Liczba duża, jednostka mała (ok. 30% wysokości liczby), na wspólnej linii bazowej. Potrzebna funkcja `figureParts(figure, scene) → { value, unit }`; `figureValue` ma ją składać, żeby nic nie rozjechało się z resztą. |
| Kroje | Liczba: krój nagłówka. Podpisy: krój tekstu. `SlideLook` ma dziś jedno `font` — sprawdź, skąd styl bierze dwie role (commit `f52540c`, „Styles set the role fonts”) i dołóż krój tekstu do sceny (`SlideScene` / `SlideLook`), nie twórz osobnego mechanizmu. |
| Rozmiar | Liczba wypełnia ok. 80% szerokości (bez jednostki), ale nie więcej niż 45% wysokości pola; zawsze `shrinkFontUntilFits`. `figureSize` ignorowane w tym stylu. |
| Wyrównanie | `heroAlign?: 'left' \| 'center'` (domyślnie lewo, jak reszta podsumowania). Pionowo: środek pola między `SAFE_BAND`. |
| Bez trasy | `'custom'` rysuje się zawsze; figura z trasy bez trasy → `noRoute` jak dziś. |

## 4. Kroki

1. **Typy:** `src/types.ts`: `'hero'` w `SummaryStyle`, pola `heroFigure`, `heroValue`, `heroUnit`, `heroLabel`, `heroCaption`, `heroAlign`.
2. **Wartość i jednostka:** `figureParts` w `src/utils/series.ts`, a `figureValue` na niej oparte. Test na każdą `SummaryFigure`
   w obu jednostkach (`Units`).
3. **Kroje:** krój tekstu w scenie slajdu (patrz decyzje). Sprawdź wszystkie miejsca budujące `SlideScene`.
4. **Rysowanie:** nowy `src/utils/heroFigure.ts`: czysta `heroLayout(...)` zwracająca pudełka (etykieta, liczba, jednostka,
   podpis) i `drawHero(ctx, slide, scene, ink)`. Wywołanie w `drawSummary` przed `noRoute` dla `'custom'`.
5. **Panel:** w panelu slajdu podsumowania (tam, gdzie jest przełącznik paragonu, `src/components/panel/`): trzeci segment,
   a dla niego: wybór figury (lista + „Własna”), pola wartość / jednostka przy „Własna”, pola etykieta i podpis, wyrównanie.
6. **i18n:** klucze `hero.*` w `pl.ts` i `en.ts`.
7. **Szablony karuzeli:** sprawdź `StoryTemplatesDialog.tsx` i szablony karuzeli. Jeśli łatwo, dodaj jeden szablon zaczynający
   się od „Jednej liczby”. Jeśli wymaga przebudowy, zapisz jako pomysł na końcu tego pliku i pomiń.

## 5. Testy

- `heroFigure.test.ts`: `heroLayout` — długa liczba się zmniejsza, jednostka na linii bazowej, podpis nie wchodzi w `SAFE_BAND`.
- `figureParts`: wszystkie figury, km i mile.

## 6. Kryteria akceptacji

- GPX, karuzela 4:5 → slajd Podsumowanie → „Jedna liczba” → przewyższenie w kroju nagłówka, podpis w kroju tekstu.
- „Same zdjęcia”: „Własna” → „7” + „dni” rysuje się bez trasy.
- Tło „zdjęcie” z rozmyciem: liczba czytelna (tusz dobrany jak dziś).
- 9:16: nic nie wchodzi w strefy interfejsu Instagrama. Eksport = podgląd.

## Styk z innymi planami

- `PLAN-napis-ze-zdjeciem.md`: liczba wypełniona zdjęciem to możliwe rozszerzenie (wzór przez `createPattern`), nie część v1.
