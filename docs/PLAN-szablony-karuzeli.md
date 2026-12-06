# Plan: szablony opowieści dla karuzeli

Dokument dla wykonawcy. Po każdym kroku `npm run typecheck`, `npm test`, `npm run lint`.
Stan odniesienia: `fix/font-picker-groups`, `7ed858c`.

---

## 1. Cel

Dziś karuzelę składa się slajd po slajdzie. Szablon opowieści to gotowy **scenariusz całej karuzeli**:
kolejność i rodzaje slajdów, układy zdjęć i rozdział zdjęć na slajdy. Wybierasz „Wycieczka rowerowa”,
klikasz „Ułóż”, a powstaje np.:

| # | Slajd | Rodzaj | Układ |
|---|---|---|---|
| 1 | Otwarcie: najlepsze zdjęcie + tytuł + trasa | photos | `g1` |
| 2 | Trasa i profil | profile | — |
| 3–5 | Po drodze (chronologicznie z EXIF) | photos | `g2v`, `g3h`, `c…` |
| 6 | Liczby | summary | — |
| 7 | Puenta: ostatnie zdjęcie + pytanie do widzów | photos | `g1` |

Szablon opowieści **nie zmienia wyglądu** (kolorów, czcionek, ramek), bo od tego są istniejące szablony stylu
(`src/utils/templates.ts`, `TemplatesPage.tsx`). Te dwie rzeczy łączą się dowolnie.

## 2. Co już istnieje

- Slajdy: `Slide`, `SlideKind = 'photos' | 'profile' | 'summary'`, `LayoutKey` (`src/types.ts`).
- `src/utils/series.ts`: `newSlide`, `insertIndex`, `MAX_EXPORT_SLIDES = 20`, `roomForSlide`, `kindBlocker`
  (blokuje profil i podsumowanie bez trasy), `matchGeo` / `slidePlace` (miejsce zdjęcia na trasie).
- `Photo.geo.time` z EXIF, czyli chronologia zdjęć.
- `CarouselKind = 'panorama' | 'ribbon' | 'slides'`. Szablony opowieści dotyczą tylko `'slides'`.
- Undo: `src/store/history.ts`. Całe „Ułóż” ma być jednym krokiem.

## 3. Decyzje

| Temat | Decyzja |
|---|---|
| Format szablonu | Dane, nie kod: `StoryTemplate = { id, label: TKey, modes: ProjectMode[], beats: StoryBeat[] }`, gdzie `StoryBeat = { kind: SlideKind, layouts?: LayoutKey[] (preferowane wg liczby zdjęć), photos: 'hero' \| 'chronological' \| 'last' \| 'none', repeat?: { min, max }, figures?: SummaryFigure[], summaryStyle?, question?: TKey }`. |
| Zestaw startowy | 4 szablony: **Aktywność** (otwarcie → trasa/profil → po drodze → liczby → puenta), **Podróż dzień po dniu** (otwarcie → po 1–2 slajdy na dzień/etap → mapa → puenta), **Krótko** (3 slajdy: otwarcie, profil, liczby), **Same zdjęcia** (otwarcie → seria → zamknięcie, bez slajdów danych). |
| Rozdział zdjęć | Czysta funkcja `planStory(template, photos, route, mode) → Slide[]`. Zdjęcia sortowane po `geo.time` (bez czasu: kolejność wgrania). „Hero” = pierwsze w kolejności (etap 2: heurystyka ostrości lub rozmiaru). Pozostałe dzielone równo na beaty `repeat`, a układ dobierany do liczby zdjęć na slajdzie. |
| Brak trasy | Beaty `profile` i `summary` są pomijane (`kindBlocker`), a nie dodawane z błędem. |
| Limit | Wynik przycinany do `MAX_EXPORT_SLIDES`. Nadmiar zdjęć zostaje w puli. |
| Istniejące slajdy | „Ułóż” **zastępuje** slajdy po potwierdzeniu (dialog jak `ChangeModeDialog`). Undo przywraca. Teksty przypięte do slajdów: sprawdź, jak `followSlides` / `parkedSlides` traktuje usunięte slajdy, i nie gub tekstów użytkownika bez ostrzeżenia. |
| Gdzie UI | Przycisk „Ułóż karuzelę z szablonu” przy pasku slajdów (`src/components/SlideStrip.tsx`) i w zakładce Media. Opcjonalnie karta na ekranie startowym po wgraniu zdjęć (etap 2). |
| Podgląd | Miniatury beatów (prostokąty z ikoną rodzaju slajdu), bez renderowania zdjęć. Wzór: `TemplateThumb.tsx`. |

## 4. Kroki

1. `src/utils/storyTemplates.ts`: typy + 4 szablony jako dane + `planStory()`.
2. `src/utils/storyTemplates.test.ts`: 0, 1, 5 i 40 zdjęć; bez trasy; brak czasu EXIF; limit 20 slajdów;
   dobór układów do liczby zdjęć.
3. Akcja store `applyStoryTemplate(id)` w slice'u slajdów (szukaj, gdzie żyją `slides` i `setSlides`, np.
   `mediaSlice.ts` / `seriesSlice.ts`). Jeden krok historii. Ustawia `carouselKind = 'slides'`.
4. UI: `src/components/panel/StoryTemplatesPage.tsx` + wejście z `SlideStrip.tsx`. Dialog potwierdzenia.
5. i18n: `story.*` w `pl.ts` i `en.ts` (nazwy szablonów i beatów, domyślne pytanie puenty, np.
   „Gdzie jechać następnym razem?”).

## 5. Pułapki
- Format 16:9 ma `carousel: false` (`src/core/formats/registry.ts`). Przy nim przycisk jest nieaktywny
  z podpowiedzią.
- Sloty typu `framed` (polaroidy w układach `c*`) są warstwami w `layers.ts`. Po przebudowie slajdów
  porządek warstw musi się odświeżyć, więc sprawdź `useLayerOrder`.
- Tryb **Podróż**: „dzień” to etap z planera (`features/travel`), a nie plik GPX. Rozdział po dniach
  zrób po czasie zdjęć względem dat etapów, a gdy dat brak, równo.

## 6. Kryteria akceptacji
- 12 zdjęć z EXIF + GPX → „Aktywność” → 7 slajdów, zdjęcia chronologicznie, profil i liczby na miejscu,
  jedno undo przywraca poprzedni stan.
- Bez GPX → szablon nie tworzy slajdów danych.
- Teksty użytkownika nie znikają bez ostrzeżenia.

## Styk z innymi planami
- `PLAN-paragon.md`: beat `summary` może mieć `summaryStyle: 'receipt'`. Jeśli paragon jeszcze nie istnieje,
  pole jest opcjonalne i ignorowane.
- Wspólne pliki: tylko `i18n/*.ts`. Ryzyko w `src/types.ts`, jeśli paragon dodaje pola do `Slide`
  równolegle (proste konflikty).
