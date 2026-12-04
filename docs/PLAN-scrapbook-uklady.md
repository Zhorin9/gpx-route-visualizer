# Plan: nowe układy scrapbook

## Cel

Rozszerzyć grupę „Kreatywne / scrapbook” o kilka bardziej swobodnych kompozycji z ramkami polaroid.
Obecnie jest tylko `c4` (Scrapbook ×3) — trzy lekko przechylone zdjęcia jedno pod drugim.

## Jak to działa dziś (punkt wyjścia)

- Układ to dane: lista komórek `LayoutCell` w ułamkach kadru (`src/utils/layouts.ts`).
- Komórka `framed(x, y, w, h, rotation)` dostaje ramkę polaroid (`frameStyleFor` → grupa `creative`),
  ignoruje margines i odstęp, może być obrócona (stopnie).
- `BACKDROP` = zdjęcie na całe tło.
- Kolejność komórek = kolejność rysowania (późniejsze na wierzchu), tak samo działa `slotAt` (klik).
- Miniatura w panelu (`LayoutCells`) i render (`PhotoLayer`) czytają te same komórki,
  więc **nowy układ nie wymaga zmian w renderze ani w UI** — tylko danych, typów i tłumaczeń.

## Propozycje układów

| Klucz | Nazwa (PL / EN) | Zdjęć | Opis kompozycji |
|---|---|---|---|
| `c5` | Wachlarz ×3 / Fan ×3 | 3 | Trzy polaroidy rozłożone wachlarzem od dołu: −10°, 0°, +10°. Środkowe na wierzchu (ostatnie w tablicy). Górna część kadru zostaje na tytuł. |
| `c6` | Stos ×4 / Pile ×4 | 4 | „Kupka zdjęć na stole”: cztery podobnej wielkości, mocno nachodzące na siebie, rotacje −8°, 5°, −3°, 2°, środki lekko rozrzucone wokół centrum. Ostatnie (na wierzchu) najprostsze. |
| `c7` | Kaskada ×4 / Cascade ×4 | 4 | Cztery małe polaroidy schodzące po przekątnej od lewego górnego do prawego dolnego rogu, każde zachodzi ~20% na poprzednie, rotacje naprzemienne ±3°. |
| `c8` | Tło + 2 polaroidy / Backdrop + 2 | 3 | Zdjęcie na tło + dwa polaroidy w prawym dolnym rogu, jeden na drugim (−6° i +4°). Rozwinięcie `c2`. |
| `c9` | Duże + 2 przypięte / Big + 2 pinned | 3 | Jeden duży polaroid (prawie prosty, −1°) + dwa małe przyklejone na jego rogach (lewy górny −8°, prawy dolny +7°), wystające poza krawędź dużego. |

Szkic współrzędnych (do dopracowania na podglądzie, `x, y, w, h, rot`):

```ts
creative('c5', 'layouts.c5', [
  framed(0.06, 0.40, 0.42, 0.40, -10),
  framed(0.52, 0.40, 0.42, 0.40, 10),
  framed(0.27, 0.34, 0.46, 0.44, 0),
]),
creative('c6', 'layouts.c6', [
  framed(0.10, 0.12, 0.52, 0.42, -8),
  framed(0.40, 0.20, 0.50, 0.40, 5),
  framed(0.14, 0.46, 0.50, 0.40, -3),
  framed(0.30, 0.30, 0.54, 0.44, 2),
]),
creative('c7', 'layouts.c7', [
  framed(0.06, 0.05, 0.40, 0.30, -3),
  framed(0.22, 0.26, 0.40, 0.30, 3),
  framed(0.38, 0.47, 0.40, 0.30, -3),
  framed(0.54, 0.66, 0.40, 0.30, 3),
]),
creative('c8', 'layouts.c8', [BACKDROP, framed(0.40, 0.50, 0.34, 0.30, -6), framed(0.58, 0.62, 0.34, 0.30, 4)]),
creative('c9', 'layouts.c9', [
  framed(0.14, 0.16, 0.72, 0.62, -1),
  framed(0.04, 0.06, 0.32, 0.26, -8),
  framed(0.60, 0.66, 0.34, 0.28, 7),
]),
```

Zasada: obrócona ramka (z zapasem na grubszy dół polaroidu) musi się mieścić w kadrze — pilnuje tego test poniżej.

## Pliki do zmiany

1. **`src/types.ts`** — dopisać `'c5' | 'c6' | 'c7' | 'c8' | 'c9'` do `LayoutKey`.
2. **`src/utils/layouts.ts`** — dodać definicje `creative(...)` za `c4` (kolejność = kolejność w panelu).
3. **`src/i18n/pl.ts`** i **`src/i18n/en.ts`** — etykiety w sekcji `layouts` (`c5`…`c9`).
4. **`src/utils/layouts.test.ts`** — nowe testy:
   - każda komórka `framed` we wszystkich układach `creative` po obrocie mieści się w kadrze
     (narożniki obróconego prostokąta w `[-0.01, 1.01]`, liczone dla kadru 1080×1350 i 1080×1080);
   - `slotAt` w miejscu nakładania zwraca komórkę rysowaną później (np. środek `c5` → indeks 2).
5. **`README.md`** (opcjonalnie) — wzmianka o nowych układach scrapbook.
6. **`src/utils/templates.ts`** (opcjonalnie) — podpiąć np. `c5` lub `c6` pod jeden z szablonów „papierowych” (`papier`, `szkicownik`), żeby nowe układy były widoczne od startu.

Nie trzeba ruszać: `PhotoLayer`, `CanvasStage`, `LayoutCells`, `MediaTab` (listują `LAYOUTS` dynamicznie), migracji stanu (nowe klucze są tylko dodawane).

## Kroki

1. Typy + definicje + tłumaczenia (1–3).
2. Dopasować współrzędne na żywym podglądzie w formatach 4:5, 1:1 i 9:16 (framed liczy się w ułamkach W i H, więc w 9:16 polaroidy się wydłużają — w razie potrzeby skorygować `h`).
3. Testy (4), `npm test`, `npm run build`.
4. Opcjonalnie README / szablon.

## Poza zakresem (pomysł na później)

- Ozdobniki scrapbookowe na ramkach: taśma washi / pinezka / spinacz przy `framed` (wymaga nowego pola w `LayoutCell`, np. `deco: 'tape'`, i rysowania w `PhotoLayer`).
- Losowe „przetasowanie” rotacji jednym przyciskiem.
