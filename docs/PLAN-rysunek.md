# Plan: „Rysunek” — osobny ekran, na którym trasa staje się dziecięcym rysunkiem

Sugestia: Opus · high (biblioteka rysunków, automatyczna kompozycja, wspólna tekstura kreski).

Dokument dla wykonawcy. Po każdym etapie `npm run typecheck`, `npm test`, `npm run lint` i obejrzenie wyniku w przeglądarce.
Nowa gałąź `feature/rysunek` z aktualnego `main`. Bez commitu ani PR, dopóki właściciel nie poprosi.

Wzorzec wyglądu: `docs/podglad/rysunek.png`. Źródło: `docs/podglad/rysunek.html` (przez serwer dev, pod
`/docs/podglad/rysunek.html`). To makieta z wymyśloną trasą, ułożona ręcznie. Przenieś kreskę i proporcje, nie sposób
malowania (patrz 7).

---

## 1. Cel

Osobne, małe narzędzie obok edytora Tripcard. Wczytujesz GPX albo wybierasz gotowy kształt drogi, dostajesz gotowy rysunek,
poprawiasz go i pobierasz PNG. Rysunek opowiada wycieczkę jak dziecko po powrocie: **po kolei, a nie na mapie**. Był dom,
potem las, lody, jezioro i szczyt.

Trzy narzędzia rysowania, ten sam rysunek:

| Id | Nazwa | Wygląd |
|---|---|---|
| `crayon` | Kredki | Kremowa kartka, 12 kolorów, wosk omija dołki papieru, kolory nakładają się i ciemnieją |
| `chalk` | Kreda | Zielona tablica ze śladami gąbki, przygaszone pastele, rzadsze kreskowanie |
| `notebook` | Zeszyt | Kratka z marginesem, niebieski długopis, czerwony i zielony pisak, bez ziarna |

## 2. Ustalenia

| Temat | Decyzja |
|---|---|
| Gdzie | To samo repozytorium, osobna strona: `rysunek/index.html`, adres `/rysunek/`. Drugie wejście w `build.rollupOptions.input`. Nie osobny serwis. |
| Kod | Wszystko w `src/rysunek/`. Bez `useAppStore`, `registerFeatures` i `App`. Edytor nie ładuje kodu rysunku, a rysunek kodu edytora. |
| Wspólne | Tylko czyste funkcje: `utils/gpx`, `utils/math`, `utils/image`, `utils/fonts`, `features/map/sketch/pen` i `tiles`, tłumaczenia, kontrolki z `components/ui` i `fields`, o ile nie wciągają głównego stanu. |
| Cofanie | Własne, proste: `store/history.ts` jest związane ze stanem edytora. `Toast`, `FontField`, `IconFinishField` i `PhotoFillField` też, więc ich nie używaj. |
| Kształt trasy | Rozpoznawalny, ale uproszczony do kilku dużych zakrętów |
| Mapa | Podpowiada, **co** narysować i w jakiej kolejności. Nie wyznacza dokładnego miejsca. |
| Bez GPX | Gotowe kształty: pętla, wężyk, tam i z powrotem, ósemka |
| Bez sieci | Pełny rysunek z domyślnych elementów. Brakuje tylko podpowiedzi z mapy. |
| Ostatnie słowo | Należy do użytkownika: przesuwa, zamienia, usuwa i dodaje każdy element |
| Nowe paczki | Żadnych |
| Istniejący „Szkic” | Bez zmian |

## 3. Zasady dziecięcego rysunku

Bez nich wyjdzie „font komiksowy z drzewkami”. Każda jest wymagana.

1. **Ważne jest duże.** Lody mogą być większe od domu.
2. **Świat rozłożony na płasko.** Drzewa i domy stoją prostopadle do drogi, więc na zakręcie leżą bokiem.
3. **Niebo to pasek u góry, trawa to pasek na dole**, a między nimi pusta kartka.
4. **Zamalowanie to zygzak**, który wychodzi za kontur i zostawia prześwity. Nigdy gładkie wypełnienie.
5. **Widać na wylot.** To, co z tyłu, prześwituje przez to, co z przodu.
6. **Litery skaczą**: każda ma swój rozmiar, kąt i wysokość. Zawsze czytelne, bez odwracania.

## 4. Biblioteka: około 60 elementów, 12–18 na rysunku

| Grupa | Elementy |
|---|---|
| Miejsca (14) | dom, domy, blok, zamek, kościół, latarnia, schronisko, namiot, most, sklep, wiatrak, stacja, plac zabaw, znak z nazwą |
| Natura (18) | góra, góra ze śniegiem, choinka, drzewo z jabłkami, palma, jezioro, rzeka, morze z falami, skały, kwiaty, grzyb, krowa, owca, ryba, ptaki, jeż, motyl, ślimak |
| Niebo (6) | słońce z buzią, chmura, deszcz, tęcza, księżyc z gwiazdami, wiatr |
| Ludzie i pojazdy (12) | dorosły, dziecko, niemowlę, pies, kot, rower, auto, kamper, pociąg, samolot, statek, łódka |
| Przygody (12) | lody, ognisko, guma w kole, zgubiona droga, piknik, kąpiel, gofr, spotkany zwierz, burza, zdjęcie, skarb, meta z flagą |

- Każdy element to dane: linie i pola do zamalowania w jednostkach własnych, z nazwami kolorów, a nie kod malujący.
  Wtedy ten sam opis działa w kredkach, kredzie i zeszycie.
- Każdy ma 2–3 warianty (inny dach, inna fryzura, inny kształt korony) i własne ziarno drżenia.
- Każdy ma domyślny podpis do zmiany lub usunięcia, np. „TU BYŁY LODY!”.
- Strona kontrolna tylko w trybie dev: wszystkie elementy × warianty × trzy narzędzia. Na niej ocenia się jakość.

## 5. Automatyczna kompozycja

Czysta funkcja `compose(input, seed) → Drawing`. Wykonuje się raz, potem rysunek należy do użytkownika.

1. **Droga.** Uprość ślad do 5–9 zakrętów, wygładź, wpisz w pole między niebem a trawą. Początek i koniec zostają na swoich
   miejscach względem siebie. Bardzo prosta trasa dostaje łagodną falę, żeby nie była kreską.
2. **Podpowiedzi z trasy**, każda z miejscem na drodze (0–1) i stroną: miejscowości, jeziora i rzeki (`tiles.ts`), szczyty
   (`mountain_peak`, na serwerze od przybliżenia 7), las (`landcover`), największy podjazd (`detectClimbs`), długi postój.
   Dwóch ostatnich warstw mapy `tiles.ts` dziś nie czyta: sprawdź na prawdziwym kaflu nazwy szczytów i klasę lasu.
3. **Wybór.** Dom na początku, flaga lub miejscowość na końcu, potem 4–6 najważniejszych podpowiedzi rozłożonych równo
   wzdłuż drogi. Resztę dopełniają drzewa, kwiaty i zwierzęta.
4. **Układanie.** Element staje przy swoim miejscu na drodze. Gdy jest zajęte, próbuje drugiej strony, potem dalej, potem
   się zmniejsza. Najpierw znika drobna natura, nigdy początek i koniec. Podpis należy do pudełka elementu.
5. **Zajęte od początku:** droga, tytuł, liczby i strefy Instagrama w 9:16.
6. **Pasek na dole:** ludzie i pojazd na trawie.

Długi postój daje tylko pytanie w panelu: „Tu staliście 40 minut. Co tam było?” z kilkoma przygodami do wyboru.
GPX nie zna przygód, więc aplikacja ich nie zmyśla.

## 6. Ekran

Trzy części, wygląd z `DESIGN.md`: kartka na środku, po lewej biblioteka, po prawej ustawienia. Desktop i tablet.

- **Start:** „Wczytaj GPX” i cztery kształty dróg. Po wyborze od razu gotowy rysunek, bez kreatora.
- **Biblioteka:** grupy z tabeli, miniatury narysowane wybranym narzędziem. Klik dodaje w wolnym miejscu, przeciągnięcie
  tam, gdzie upuścisz.
- **Na kartce:** przesuwanie, skalowanie i obrót. Przy zaznaczonym elemencie: inny wariant, zamień, podpis, na wierzch, usuń.
- **Ustawienia:** Kredki / Kreda / Zeszyt, format 4:5, 9:16, 1:1, 16:9, tytuł, liczby (dystans, przewyższenie, czas),
  kto był, pogoda, podpis autora („Ola, 6 lat”, domyślnie puste).
- **„Narysuj jeszcze raz”:** nowy układ i warianty. **To, co ruszyłeś lub dodałeś, zostaje.**
- Cofanie i ponawianie wszystkiego. Zmiana formatu układa od nowa tylko elementy nieruszone.
- Autozapis w przeglądarce, własna baza IndexedDB, osobno od projektów Tripcard.

## 7. Rysowanie

- **Tekstura jako wzór, nie maska.** Makieta przy każdym kolorze maskuje cały kadr, co jest wolne. Zrób raz kafel „kolor
  z dołkami papieru” i maluj nim kreski (`ctx.createPattern`). Wzór zakotwicz do kartki, żeby wszystkie kredki omijały te
  same dołki.
- Każdy element ma własny zapamiętany obrazek (react-konva `Image`). W trakcie przeciągania rusza się gotowy obrazek,
  po upuszczeniu maluje się raz jeszcze z wzorem kartki w nowym miejscu.
- Mieszanie: kredki i zeszyt `multiply`, kreda `source-over`.
- Drżenie i warianty tylko z ziarna elementu, nigdy `Math.random`. Przesunięcie jednego nie zmienia kreski innych.
- Napisy: Patrick Hand, jest w projekcie i ma polskie litery.
- Eksport maluje od nowa w 1× i 2×, nie powiększa podglądu.

Pliki: `src/rysunek/` → `main.tsx`, `App.tsx`, `store.ts`, `model/` (`compose`, `road`, `hints`, `place`, `types`),
`draw/` (`wax`, `lettering`, `palettes`, `render`), `things/` (jeden plik na grupę), `panel/`.

## 8. Połączenie z Tripcard

- W Tripcard: „Dodaj slajd” → „Rysunek…” pokazuje zapisane rysunki i wstawia wybrany jako slajd ze zdjęciem.
- Na ekranie startowym i w menu Tripcard: link do `/rysunek/`. W Rysunku: link z powrotem.
- To jedyna zmiana w plikach edytora i dlatego jest na końcu.
- Jeżeli rysunek korzystał z podpowiedzi mapy, źródło „© OpenStreetMap” zostaje małym pismem przy krawędzi, w PNG też.

## 9. Etapy

Po etapach 1 i 2 pokaż właścicielowi obrazki i poczekaj na zgodę.

1. **Kreska i 12 elementów.** Osobna strona, trzy narzędzia, strona kontrolna; dom, choinka, drzewo, góra, jezioro, słońce,
   chmura, dorosły, dziecko, rower, lody, flaga. Cel: jakość makiety albo lepsza.
2. **Rysunek z trasy.** GPX i gotowe kształty, droga, podpowiedzi, kompozycja, „Narysuj jeszcze raz”, pobieranie PNG.
3. **Edycja i pełna biblioteka.** Przesuwanie, zamiana, podpisy, cofanie, autozapis, pozostałe elementy.
4. **Połączenie z Tripcard** (punkt 8).
5. **Dodatki, każdy osobno, po zgodzie:** kartka na lodówce z magnesami; krótki film, w którym rysunek powstaje kreska po
   kresce; pojedynczy element jako naklejka PNG.

## 10. Testy

- `compose.test.ts`: to samo ziarno daje ten sam rysunek; nic nie leży na drodze ani na tytule; początek i koniec zostają przy
  ciasnocie; ręcznie ruszone elementy przeżywają „Narysuj jeszcze raz”.
- `road.test.ts`: prosta trasa, pętla, tam i z powrotem po tej samej drodze, dwa punkty.
- `wax.test.ts`: zygzak dla kształtu wklęsłego, bardzo małego i pustego.
- Ręcznie: krótka trasa w mieście, góry, morze, trasa wielodniowa, plik bez wysokości, brak GPX, brak sieci; cztery formaty;
  eksport 1× i 2×.

## 11. Gotowe, gdy

- Dziesięć kolejnych „Narysuj jeszcze raz” na tej samej trasie daje dziesięć rysunków nadających się do publikacji.
- Znając trasę, rozpoznasz ją po kształcie drogi i kolejności miejsc.
- Żaden podpis nie jest zasłonięty w żadnym formacie.
- PNG wygląda jak podgląd.
- Główna paczka edytora nie rośnie zauważalnie (porównaj `npm run build` przed i po).

## 12. Poza zakresem

Osobna domena i hosting, konta, AI, własne odręczne rysowanie, wierne odległości i położenie na mapie, telefon.
