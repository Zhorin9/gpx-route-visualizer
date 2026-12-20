# Plan: naklejka „Karta pokładowa” z odcinka podróży

Sugestia: Opus · medium (nowy element na wzór naklejki czatu i pogody; rysowanie podobne do paragonu i ramki „Bilet”).

Dokument dla wykonawcy. Po każdym kroku `npm run typecheck`, `npm test`, `npm run lint`.
Stan odniesienia: `main`, `f0790fe`. Nowa gałąź `feature/karta-pokladowa`. Bez commitu ani PR, dopóki właściciel nie poprosi.

---

## 1. Cel

Naklejka w kształcie **karty pokładowej / biletu** dla odcinka podróży samolotem, pociągiem albo promem — siostra paragonu:

```
┌───────────────────────────────┬──────────┐
│ ✈  KARTA POKŁADOWA            │ KRK→KEF  │
│                               │          │
│  KRK  ─────✈─────  KEF        │ 12.08    │
│  Kraków         Reykjavík     │ 12A      │
│                               │          │
│  DATA 12.08  MIEJSCE 12A      │ ||| || | │
│  KLASA: przygoda   2 410 km   │          │
└───────────────────────────────┴──────────┘
```

Dane z odcinka (skąd, dokąd, środek transportu, dystans) wypełniają się same; reszta pól jest do wpisania i ma być zabawna
(„KLASA: przygoda”, „BRAMKA: wolność”).

**Nazwa w interfejsie: „Karta pokładowa”**, żeby nie myliła się z istniejącą ramką slajdu „Bilet” (`wrappers/ticket.ts`).

## 2. Co już istnieje (użyj tego)

- Elementy na grafice: `registerCanvasElement` (`src/core/canvas/registry.ts`). Wzór z wieloma egzemplarzami:
  `src/features/chat-sticker/` (`useInstances`, `remove`, `exists`, `ChatNode.tsx`, `ChatFields.tsx`). Wzór naklejki
  z danymi i polami wpisywanymi ręcznie zamiast pobranych: `src/features/weather/` (`overrides`).
- Odcinki podróży: `TravelPlan` (`mode`, `stops`) w `src/types.ts` (ok. linii 42), dziennik podróży w
  `src/features/travel/model/journey.ts`, środki transportu w `modes.ts`. Nazwy przystanków: `Stop.name`.
- Rysowanie papieru: `src/utils/wrappers/ticket.ts` (wycięcia półokrągłe, przerywana linia odcięcia),
  `paperOnGround` / `colors` w `src/utils/wrappers/paint.ts`. Kod kreskowy: `barcodeWidths` w `src/utils/receipt.ts`.
- Ikony środków transportu w `src/components/place/icons.ts`.

## 3. Decyzje

| Temat | Decyzja |
|---|---|
| Egzemplarze | Jedna karta na odcinek, dodawana ręcznie („Dodaj kartę pokładową” w Teksty). Klucz elementu `boarding:<id>` jak w naklejce czatu. Dane w nowym wycinku sklepu `boardingPasses: BoardingPass[]` w dokumencie (zapisywane z projektem). |
| Model | `BoardingPass { id; leg: number \| null; fields: { from, to, fromCode, toCode, date, seat, gate, klass, passenger, note }; variant: 'plane' \| 'rail'; color?: string }`. `leg` = indeks odcinka; `null` = karta wpisana ręcznie (np. projekt GPX bez trybu Podróż). |
| Wypełnianie | Przy dodaniu z odcinka: `from`/`to` z pierwszego i ostatniego nie-`via` przystanku, kody = 3 pierwsze litery bez polskich znaków, wersalikami (edytowalne), dystans z odcinka. Pole puste = wartość z odcinka; wpisane wygrywa (jak `overrides` w pogodzie). Zmiana trasy odcinka aktualizuje tylko puste pola. |
| Domyślne zabawne pola | `seat` „12A”, `gate` puste, `klass` „przygoda” / „adventure” z i18n. Data: puste = data z GPX/zdjęć, jeśli projekt ją zna; inaczej pole się chowa. |
| Warianty | `plane`: szeroka karta ze stubem po prawej, ikona samolotu na linii KRK→KEF. `rail`: węższy, poziomy bilet, ikona pociągu, „WAGON / MIEJSCE”. Prom używa `plane` z ikoną promu. Domyślny wariant z `mode` odcinka. Bez prawdziwych logo linii ani przewoźników. |
| Kolory | Papier i tusz z wyglądu projektu (`colors(look)`), akcent na pasku nagłówka; opcjonalny własny `color`. |
| Dostępność | Klawisz „Karta pokładowa” w Teksty zawsze widoczny; z odcinkami pyta „który odcinek?” (lista odcinków samolot/pociąg/prom najpierw), bez odcinków dodaje kartę ręczną. |

## 4. Kroki

1. **Wycinek przed pracą:** przeczytaj `src/features/chat-sticker/index.tsx` i `model.ts`, `src/features/weather/store.ts`
   i jak oba trafiają do zapisu projektu (`src/features/session/`). Zrób to samo, bez nowego mechanizmu.
2. **Model:** `src/features/boarding/model.ts`: typy, `defaultPass(leg, journey)`, `airportCode(name)` (usuwa znaki
   diakrytyczne, bierze 3 litery). Testy.
3. **Wspólny papier biletu:** wydziel z `wrappers/ticket.ts` rysowanie wycięć i linii odcięcia do funkcji w `wrappers/paint.ts`
   (albo `src/utils/ticketPaper.ts`), z której korzystają i ramka, i karta. Ramka „Bilet” ma wyglądać dokładnie jak przed zmianą.
4. **Układ (czysta funkcja):** `boardingLayout(variant, size, fields) → pudełka` w `src/features/boarding/layout.ts`
   (wzorzec `src/features/chat-sticker/layout.ts`), długie nazwy miast się zmniejszają. Testy.
5. **Węzeł:** `BoardingNode.tsx` — `Shape` z `sceneFunc` rysującym kartę, owinięty w `DraggableElement` jak inne naklejki.
6. **Panel:** `BoardingFields.tsx` — wybór odcinka (lub „ręcznie”), wariant, pola (puste pokazują wartość z odcinka jako
   placeholder), kolor.
7. **Rejestracja:** `src/features/boarding/index.tsx` + wpis w `src/features/register.ts`.
8. **i18n:** `boarding.*` w `pl.ts` i `en.ts`.

## 5. Testy

- `airportCode`: „Kraków” → „KRA”, „Łódź” → „LOD”, krótkie nazwy, pusty tekst.
- `defaultPass`: przystanki `via` pomijane, tryb → wariant.
- `boardingLayout`: długie nazwy się mieszczą, wariant `rail` węższy.
- Ramka „Bilet”: test w `wrappers.test.ts` dalej przechodzi bez zmian.

## 6. Kryteria akceptacji

- Podróż Kraków → Reykjavík samolotem → „Karta pokładowa” → KRA→REY wypełnione, ikona samolotu; zmiana kodu na „KRK”/„KEF” zostaje po zmianie trasy.
- Projekt GPX bez Podróży → karta ręczna z wpisanymi polami.
- Zapis i wczytanie projektu zachowuje karty. Eksport = podgląd.
- Ramka slajdu „Bilet” wygląda jak przed zmianą.
