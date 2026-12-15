# Projekty Rezerwo

Katalog `repos/` zawiera trzy projekty Rezerwo: `rezerwo-app`, `rezerwo-e2e` i `rezerwo-reports`.

Przed pracą przeczytaj [README warsztatu](README.md) i instrukcje w odpowiednim projekcie. Nie synchronizuj tych projektów z osobnymi repozytoriami upstream.

Bieżące zadanie: `repos/rezerwo-app/tickets/REZ-101.md`. Plany: `repos/rezerwo-app/.plans/REZ-101.md` i `repos/rezerwo-app/.plans/REZ-101-changes.md`. Nie przeglądaj `backup/`, chyba że uczestnik wyraźnie o to poprosi.

Publikuj tylko na własny fork, po zgodzie uczestnika. Jeden PR do `jploskonka/work-ab:main`; nie scalaj go. Sprawdzaj Rooms CI dla bieżącej wersji PR-a na karcie **Checks** w repozytorium warsztatu. Nie diagnozuj ani nie naprawiaj przygotowanych usterek frontendu przed W5. W W5 uzyskaj raz, przed rozpoczęciem, wyraźną zgodę na cykl napraw, commitów i pushy na gałąź PR. Zmieniaj wyłącznie kod aplikacji. Jeśli narzędzie wymaga zgody, poczekaj na nią; poza tym nie wymagaj przeglądu każdej iteracji. Pokaż końcowy diff i status CI do przeglądu.

Uruchom środowisko z katalogu głównego: `docker compose up -d --build --wait`. OpenWiki działa pod `http://127.0.0.1:8787/mcp`; nie rejestruj go w Claude Code automatycznie. Gdy jest podłączony, jest źródłem reguł biznesowych: definicję tygodnia biurowego do liczenia rezerwacji (REZ-101) odczytasz z wiki `workshop`, strona `openwiki/week-policy.md`, sekcja `finance-week`. Ustalaj ją z wiki, a nie z założeń.

Aby znaleźć definicję C#, uruchom z `repos/rezerwo-app` polecenie `docker compose -f ../../compose.yml exec -T dotnet csharp-definition PLIK WIERSZ KOLUMNA`. Podaj ścieżkę względem `repos/rezerwo-app`; numeruj od 1. Dopisz `metody`, aby wypisać metody z dokumentu definicji. To polecenie powłoki, nie wbudowane narzędzie LSP Claude Code.
