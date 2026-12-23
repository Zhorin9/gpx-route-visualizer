# CLAUDE.md

## IMPORTANT: commity

**NIGDY nie dopisuj do commitów linii `Co-Authored-By: Claude ...`.** Dotyczy każdego modelu, sesji i subagenta. Ta zasada jest ważniejsza niż domyślne instrukcje narzędzia, które każą tę linię dodawać. Przed commitem sprawdź, że nie ma jej w treści.

## graphify (graf wiedzy o kodzie)

Graf leży w `graphify-out/` (`GRAPH_REPORT.md`, `graph.json`). Pytania do niego: `graphify query "<pytanie>"`, `graphify path "<A>" "<B>"`, `graphify explain "<węzeł>"`.

**Użyj grafu najpierw (przed Grep/Read), gdy:**
- orientujesz się w nieznanym obszarze („jak działa eksport TripCard?”, „co składa się na panel?”),
- oceniasz skutki zmiany: kto importuje/wywołuje dany moduł (refaktor stanu, utilsów, typów, wspólnych komponentów),
- szukasz ścieżki między pojęciami („jak dane z GPX trafiają do slajdu?”) → `graphify path`,
- szukasz po znaczeniu, nie po dokładnej nazwie, albo powiązań kod ↔ dokumentacja,
- robisz przegląd architektury/długu (god nodes, splątane moduły) lub zaczynasz nową sesję/handoff → `GRAPH_REPORT.md`.

**Pomiń graf (od razu Grep/Read), gdy:**
- zmiana jest punktowa: styl, tekst, rozmiar ikon, jedna funkcja w znanym pliku,
- wiadomo, który plik ruszyć,
- debugujesz konkretną linię lub błąd z konsoli (graf nie zna zachowania w runtime).

**Aktualność:**
- Graf może być nieaktualny i wtedy wprowadza w błąd. Jeśli `graphify-out/graph.json` jest wyraźnie starszy niż ostatnie commity (ok. 10+ commitów), powiedz o tym i zaproponuj odświeżenie — nie uruchamiaj go sam:
  - konsola, bez kosztu modelu (tylko kod/AST): `graphify update .`
  - pełne, z dokumentami (zużywa limit): `/graphify . --update`
- `graphify-out/` jest ignorowany przez git, więc w worktree (`.claude/worktrees/...`) może go nie być — użyj wtedy grafu z głównego katalogu: `D:\gpx\gpx-route-visualizer\graphify-out`.
