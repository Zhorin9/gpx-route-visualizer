# Plan: lupa na detal zdjęcia

Sugestia: Opus · medium (geometria względem kadru slotu + dwa uchwyty na scenie).

Dokument dla wykonawcy. Po każdym kroku `npm run typecheck`, `npm test`, `npm run lint`.
Stan odniesienia: `main`, `f0790fe`. Nowa gałąź `feature/lupa`. Bez commitu ani PR, dopóki właściciel nie poprosi.

---

## 1. Cel

Na zdjęciu w slocie: **powiększony fragment w kółku**, połączony cienką linią z miejscem, które powiększa.
Do pokazania detalu: znak na szlaku, kozica na grani, faktura, wyraz twarzy w sesji, logo na rowerze.

```
   ┌──────────────────────────┐
   │        ·─────────╮       │
   │   ⊙ ─────────── ( ◉◉ )   │   ⊙ = co powiększamy, (◉◉) = lupa
   │                  ╰────╯  │
   └──────────────────────────┘
```

## 2. Co już istnieje (użyj tego)

- `SlotAssignment` (`src/types.ts`, ok. linii 449): `photoId`, `zoom`, `offsetX`, `offsetY`, `crop`.
- `coverLayout(imgW, imgH, boxW, boxH, zoom, offsetX, offsetY)` w `src/utils/image.ts` (ok. linii 59) — gdzie zdjęcie leży w slocie
  przy `fill`/`manual`. Dla `fit` sprawdź, jak `PhotoLayer` liczy położenie.
- `Photo.image` do 4096 px (`MAX_SIDE`), więc powiększenie ×3 na typowym zdjęciu nadal jest ostre.
- `SlotView` w `src/components/PhotoLayer.tsx` (ok. linii 321): grupa slotu z obrotem; ramka liczona przez `frameInsets`.
- `SlotToolbar.tsx` (pasek nad zaznaczonym slotem) i `SlotFocus.tsx` (panel slotu).
- Eksport ze sceny Konvy — plik = podgląd.

## 3. Decyzje

| Temat | Decyzja |
|---|---|
| Przynależność | Lupa należy do **slotu**, nie jest osobnym elementem: przesuwa się, obraca i znika razem ze zdjęciem; zmiana formatu jej nie gubi. |
| Model | `SlotAssignment.loupe?: { sx: number; sy: number; cx: number; cy: number; r: number; zoom: number; ring: string; line: boolean }`. `sx, sy` — punkt **zdjęcia** (0–1), który powiększamy (zostaje przy zmianie kadru). `cx, cy` — środek lupy w ułamkach slotu (może lekko wychodzić poza slot, do ±0,25). `r` — promień jako ułamek krótszego boku slotu (0,1–0,35). `zoom` 1,5–4. |
| Jedna lupa | Jedna na slot w v1. |
| Wygląd | Koło ze zdjęciem, obręcz `ring` (domyślnie kolor ramki kolażu albo biały), miękki cień jak ramka slotu; linia od punktu do krawędzi koła, mała kropka na punkcie. Zawsze koło (bez kwadratów w v1). |
| Rysowanie | Wewnątrz grupy `SlotView` (obraca się ze slotem), **nad** zdjęciem i ramką, poza obcięciem zdjęcia (lupa może wystawać za ramkę). |
| Ostrość | Przy `zoom` dającym mniej niż ok. 1 piksel źródła na piksel eksportu 2× panel pokazuje podpowiedź „Zdjęcie ma za mało pikseli na takie przybliżenie” — bez blokowania. |
| Punkt poza kadrem | Jeśli `sx, sy` wypadnie poza widoczną część zdjęcia (zmiana kadru), lupa nadal pokazuje detal, ale linia i kropka się chowają. |

## 4. Kroki

1. **Typy:** `loupe` w `SlotAssignment`. Sprawdź, że zapis projektu i szablony przenoszą przypisania slotów w całości;
   szablon stylu **nie** powinien przenosić lupy (to treść, nie styl) — sprawdź `TemplateParts`.
2. **Geometria (czysta funkcja):** nowy `src/utils/loupe.ts`:
   `loupeGeometry(slotInner: Box, img: {w,h}, assignment) → { point, circle, line, imageRect }` — gdzie w slocie jest punkt
   `sx, sy` (przez `coverLayout`), gdzie koło, odcinek linii od kropki do krawędzi koła, prostokąt obrazu do narysowania
   w kole przy `zoom`. Testy przy `fill`, `fit`, `manual` z przesunięciem.
3. **Rysowanie:** w `SlotView`: `Group` z `clipFunc` koła + `Image`, potem obręcz, linia, kropka.
4. **Edycja na scenie:** gdy slot jest zaznaczony i ma lupę — dwa uchwyty: mała kropka (przeciągnięcie zmienia `sx, sy`)
   i koło (przeciągnięcie zmienia `cx, cy`; uchwyt na krawędzi zmienia `r`). Przeciąganie liczone w układzie obróconej grupy.
   Jeden krok cofania na przeciągnięcie. Uchwyty z listy `UI_ONLY` (`src/utils/exportImage.ts`), żeby nie trafiły do pliku.
5. **Pasek slotu:** w `SlotToolbar.tsx` przycisk „Lupa” (włącz/wyłącz). Włączenie: punkt na środku kadru, lupa w prawym
   górnym rogu slotu, `r = 0,22`, `zoom = 2,5`.
6. **Panel slotu:** w `SlotFocus.tsx` sekcja „Lupa”: suwak przybliżenia, rozmiar, kolor obręczy, przełącznik linii,
   „Usuń lupę”, podpowiedź o ostrości.
7. **i18n:** `pl.ts`, `en.ts`.

## 5. Testy

- `loupe.test.ts`: geometria przy trzech trybach kadru, punkt poza kadrem, linia kończy się na krawędzi koła.
- Test sklepu: zmiana kadru slotu nie zmienia `sx, sy`; usunięcie zdjęcia ze slotu usuwa lupę.

## 6. Kryteria akceptacji

- Zdjęcie w slocie → „Lupa” → koło pokazuje powiększony środek; przeciągnięcie kropki zmienia detal, przeciągnięcie koła zmienia położenie.
- Obrócony slot w układzie kreatywnym: lupa obraca się razem z nim.
- Zmiana 4:5 → 9:16: lupa zostaje na tym samym detalu. Eksport = podgląd, uchwytów nie ma w pliku.
