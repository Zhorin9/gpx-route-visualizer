# Plan: nowe układy kreatywne i przełącznik „Zdjęcie w tle”

Sugestia: Opus · medium (jasny zakres, kilka plików, uwaga na numerację slotów).

Projekt wizualny: https://claude.ai/artifact/DmhpkjmfZDy5td56YwXTpn (plansze: „Tło dla obecnych układów”, „Nowe układy kreatywne”, „Panel wyboru”).

## Cel

1. Każdy układ kreatywny ma wersję ze zdjęciem w tle (dziś tylko c1, c2, c3, c8; np. Kaskada ×4 nie ma).
2. 8 nowych układów kreatywnych, każdy w wersji z tłem i bez.
3. W panelu jeden przełącznik „Zdjęcie w tle” zamiast dodatkowych pozycji na liście (lista się nie wydłuża).

## Gałąź

Nowa gałąź `feature/creative-backdrops` od `main` (nie od `feature/new-icons`). Bez commitu / PR, dopóki użytkownik nie poprosi.

## Kluczowa decyzja: numeracja slotów

`setLayout` zachowuje numery slotów ([mediaSlice.ts](../src/store/slices/mediaSlice.ts), ok. linii 231): zdjęcie w slocie 0 zostaje w slocie 0. W układach z tłem `BACKDROP` to slot 0, ramki zaczynają się od 1 (np. c1). Zwykła podmiana klucza wrzuciłaby zdjęcie z ramki w tło. Dlatego przełącznik **przenumerowuje** sloty:

- **włączenie tła**: slot *i* → *i*+1, tło (slot 0) puste (pokazuje istniejące „dodaj zdjęcie w tle”, `photoLayer.addBackdropPhoto`);
- **wyłączenie tła**: zdjęcie z tła wraca do puli (nie znika z projektu), slot *i* → *i*−1.

Istniejące klucze `c1`–`c11` **nie zmieniają się** (są w zapisanych projektach, szablonach, testach).

## Pary układów

Współrzędne to ułamki ramki, format `framed(x, y, w, h, rotation)` jak w [layouts.ts](../src/utils/layouts.ts). `BACKDROP` zawsze jako pierwsza komórka (rysowana pod spodem).

### Obecne układy → nowe warianty z tłem

| Bez tła | Z tłem | Ramki wariantu z tłem (po `BACKDROP`) |
|---|---|---|
| c11 Ramka na środku | c1 (istnieje) | bez zmian |
| c4 Scrapbook ×3 | **c4b** | (0.06,0.40,0.46,0.30,-3), (0.48,0.46,0.46,0.30,3), (0.20,0.66,0.50,0.28,-1.5) |
| c5 Wachlarz ×3 | **c5b** | (0.06,0.56,0.36,0.32,-10), (0.58,0.56,0.36,0.32,10), (0.32,0.50,0.36,0.36,0) |
| c6 Stos ×4 | **c6b** | (0.36,0.46,0.42,0.32,-8), (0.52,0.50,0.40,0.30,5), (0.40,0.58,0.40,0.30,-3), (0.46,0.54,0.44,0.34,2) |
| c7 Kaskada ×4 | **c7b** | (0.06,0.34,0.32,0.22,-3), (0.24,0.46,0.32,0.22,3), (0.42,0.58,0.32,0.22,-3), (0.60,0.70,0.32,0.22,3) |
| c9 Duże + 2 przypięte | **c9b** | (0.20,0.30,0.60,0.46,-1), (0.08,0.22,0.28,0.22,-8), (0.62,0.66,0.30,0.24,7) |
| c10 Jedno przypięte | **c10b** | (0.14,0.56,0.72,0.36,-3) |

### Obecne układy z tłem → nowe wersje bez tła

Te same ramki, tylko bez `BACKDROP`:

| Z tłem | Bez tła |
|---|---|
| c2 Tło + ramka w rogu | **c2n** — (0.50,0.55,0.42,0.36) |
| c3 Tło + duża na dole | **c3n** — (0.08,0.36,0.84,0.56) |
| c8 Tło + 2 polaroidy | **c8n** — (0.40,0.50,0.34,0.30,-6), (0.58,0.62,0.34,0.30,4) |

### Nowe układy (n1–n8, wersja z tłem nXb = te same ramki + `BACKDROP`)

| Klucz | Nazwa PL | Ramki |
|---|---|---|
| n1 | Taśma ×3 | (0.06,0.62,0.30,0.24,-4), (0.35,0.50,0.30,0.24,-4), (0.64,0.38,0.30,0.24,-4) |
| n2 | Trzy pionowe | (0.08,0.44,0.26,0.44,-5), (0.37,0.40,0.26,0.44,2), (0.66,0.46,0.26,0.44,6) |
| n3 | Ramka + znaczek | (0.10,0.30,0.80,0.50,0), (0.64,0.20,0.26,0.20,8) |
| n4 | Rozsypane ×5 | (0.04,0.08,0.34,0.26,-9), (0.60,0.06,0.34,0.26,7), (0.32,0.38,0.36,0.28,-2), (0.04,0.68,0.34,0.26,6), (0.60,0.66,0.34,0.26,-7) |
| n5 | Okno + 2 w rogu | (0.06,0.06,0.58,0.50,-2), (0.56,0.50,0.36,0.24,5), (0.30,0.70,0.36,0.24,-4) |
| n6 | Dwie pocztówki | (0.04,0.52,0.48,0.34,-5), (0.48,0.50,0.48,0.34,4) |
| n7 | Pas filmowy ×4 | (0.04,0.72,0.22,0.20,0), (0.275,0.72,0.22,0.20,0), (0.51,0.72,0.22,0.20,0), (0.745,0.72,0.22,0.20,0) |
| n8 | Wieża ×3 | (0.56,0.05,0.38,0.27,3), (0.56,0.37,0.38,0.27,-3), (0.56,0.68,0.38,0.27,3) |

Współrzędne projektowane dla 4:5. Sprawdzić w 9:16, 1:1 i 16:9 — jeśli któryś wygląda źle, dodać `orientation` (jak `g3h`/`w1p`) zamiast zmieniać ramki.

## Kroki

1. **Model** — [layouts.ts](../src/utils/layouts.ts), [types.ts](../src/types.ts) (`LayoutKey`, ok. linii 397)
   - Pole `backdropPair?: LayoutKey` w `LayoutDef` (helper `creative(key, label, cells, pair)`), pary symetryczne.
   - Dodać c4b–c10b, c2n/c3n/c8n, n1–n8, n1b–n8b.
   - Helpery: `hasBackdrop(def)`, `backdropPairOf(key)`.
   - `RIBBON_LAYOUT` (c10) bez zmian.
2. **Sklep** — [mediaSlice.ts](../src/store/slices/mediaSlice.ts) (+ typ akcji w [store/types.ts](../src/store/types.ts))
   - `setSlideBackdrop(slide, on)`: przełącza na parę i przenumerowuje `slots` (patrz wyżej); styl ramki i `collageOverride` jak w `setLayout`.
   - Jeden krok cofania: `commit('layout:backdrop', …)`.
3. **Panel** — [MediaTab.tsx](../src/components/panel/MediaTab.tsx) (ok. linii 163)
   - Pod `Segmented` Siatka/Kreatywne, tylko w grupie kreatywnej: przełącznik „Zdjęcie w tle” z podpowiedzią („Pierwsze zdjęcie slajdu pod ramkami” / „Pod ramkami tło slajdu: kolor lub mapa”). Użyć istniejącego komponentu przełącznika z `src/components`, jeśli jest.
   - Stan przełącznika wyprowadzony z układu slajdu (`hasBackdrop(currentDef)`); gdy aktywny układ jest z grupy siatki — lokalny stan, domyślnie wyłączony.
   - Filtr siatki: `l.group === group && (group !== 'creative' || hasBackdrop(l) === bgOn)` (+ dotychczasowe `NO_PHOTO_LAYOUT` i `layoutFits`).
   - Przełączenie przy aktywnym układzie kreatywnym → `setSlideBackdrop`; kliknięcie miniatury → `setLayout` jak dziś. Podgląd na hover (`setPreviewLayout`) bez zmian.
   - Nie pokazywać przełącznika w panoramie / wstędze.
4. **Teksty** — [pl.ts](../src/i18n/pl.ts), [en.ts](../src/i18n/en.ts): etykiety n1–n8 (warianty b/n mogą dzielić etykietę z parą), przełącznik i podpowiedź.
5. **Szablony (opcjonalnie)** — [storyTemplates.ts](../src/utils/storyTemplates.ts) (ok. linii 85): np. n1 w zestawie na 3 zdjęcia, n7 na 4. [StoryTemplatesDialog.tsx](../src/components/StoryTemplatesDialog.tsx) już rysuje `backdrop`.
6. **Testy**
   - [layouts.test.ts](../src/utils/layouts.test.ts): pary symetryczne; wariant z tłem ma `BACKDROP` na indeksie 0 i liczba ramek = para + 1; istniejący test „creative layouts” obejmie nowe.
   - [useAppStore.test.ts](../src/store/useAppStore.test.ts): włącz/wyłącz tło zachowuje zdjęcia w ramkach, zdjęcie z tła wraca do puli, cofanie przywraca stan.
   - `npm test` + typecheck.
7. **Weryfikacja w przeglądarce** (preview z `.claude/launch.json`): 4:5 i inne formaty, karuzela slajdów z Kaskadą ×4 z tłem, eksport karuzeli, `slideCovered` ukrywa tło slajdu pod zdjęciem w tle, panorama/wstęga bez przełącznika.

## Gotowe, gdy

- Każdy układ kreatywny da się przełączyć na wersję z tłem i z powrotem bez utraty zdjęć.
- 8 nowych układów jest w panelu (etykieta „Nowy” opcjonalna).
- Stare projekty z c1–c11 otwierają się bez zmian.
- Testy i typecheck przechodzą; zrzut ekranu panelu i slajdu z Kaskadą ×4 z tłem.
