# Pomysł: podziałka mapy jako ustawienie

Status: pomysł do zaplanowania (2026-12-05). Wziął się z redesignu edytora w kierunku „Mapa topograficzna”, gdzie podziałka siedzi w rogu kanwy jako element interfejsu.

## Co

Podziałka (np. `0 — 1 — 2 km`) jako opcjonalny element **na karcie użytkownika**, włączany ustawieniem, nie tylko jako ozdoba edytora.

## Gdzie w interfejsie

- Przełącznik „Podziałka” w zakładce Trasa, w sekcji Mapa (obok tła mapy).
- Po włączeniu pojawia się jako zwykły element karty: przesuwalny, skalowalny i z kolorem, jak inne elementy z listy.

## Zasady

- Długość liczona z rzeczywistej skali kadru mapy na karcie (zoom i szerokość geograficzna), przeliczana przy zmianie kadru i formatu.
- Okrągłe wartości (1, 2, 5, 10 km…), jednostki z ustawienia „Jednostki” (km / mi).
- Działa tylko tam, gdzie jest prawdziwa mapa w tle. Przy trasie bez mapy (tryb schematyczny, szkic) jest wyłączona albo ukryta, bo skala nic tam nie znaczy.
- Styl podąża za szablonem (kolor tekstu, krój), kilka wariantów: klasyczna szachownica, linia z kreskami, sama liczba „1 cm = 500 m”.

## Otwarte

- Czy podziałka ma też trafiać do eksportu wideo (skala zmienia się z ruchem kamery)?
- Domyślnie wyłączona czy włączona w szablonach „Topo” i „Blueprint”?
