# REZ-101: Mapa wpływu zmiany początku tygodnia

Zakres: skutki przejścia z tygodnia „poniedziałek 00:00” na tydzień finansowy „poniedziałek 06:00 czasu lokalnego biura”, opisany w `.plans/REZ-101.md`. Sprawdzone repozytoria: `rezerwo-app`, `rezerwo-e2e` i `rezerwo-reports`. Kod nie był zmieniany. Testy nie były uruchamiane. Wnioski pochodzą z czytania kodu, a sygnatury `FinanceWeek` sprawdziłem refleksją na `api/lib/Rezerwo.Finance.Weeks.dll`.

Oznaczenia:

- **U**, ustalenie: wynika wprost z kodu albo z refleksji. Podaję plik i wiersz.
- **P**, przypuszczenie: wniosek, którego nie sprawdziłem uruchomieniem, albo zależność od przyszłej zmiany.

Regułę tygodnia finansowego przyjmuję za planem, który powołuje się na OpenWiki `workshop`, stronę `openwiki/week-policy.md`, sekcję `finance-week`. Nie sprawdzałem jej ponownie.

## Najważniejsze wnioski

1. **U.** Obecnie wszystkie miejsca, które wyznaczają tydzień kalendarzowy, zaczynają go w poniedziałek o 00:00 albo od poniedziałkowej daty. Dotyczy to `OccupancyWindow`, raportu, definicji, plików SQL, fixture'ów e2e i podpisu w panelu. Jedynym źródłem granicy 06:00 będzie nowy kod w `RoomsController.List`.
2. **U.** `BookingService` nie pozwala utworzyć przez API rezerwacji spoza godzin 08:00–20:00 w strefie biura (`BookingService.cs:40-44`). Dla danych utworzonych przez API liczba rezerwacji w danym tygodniu jest więc taka sama przy granicy 00:00 i 06:00. Różnica pojawia się w dwóch przypadkach:
   - **wybór bieżącego tygodnia w poniedziałek między 00:00 a 05:59 czasu lokalnego.** API pokaże wtedy jeszcze poprzedni tydzień, a raport `raport_tygodniowy.py` już nowy. W grudniu to okno przypada od niedzieli 23:00 do poniedziałku 04:59 UTC dla Warszawy oraz od poniedziałku 00:00 do 05:59 UTC dla Lizbony.
   - **dane wstawione z pominięciem API**, czyli seed, testy i importy, z początkiem między poniedziałkiem 00:00 a 05:59.
3. **U.** Dodanie pola zepsuje test kontraktu e2e `api-rooms.spec.ts`. Test porównuje dokładną listę kluczy sali.
4. **U.** Plan jest niezgodny z definicjami raportów w dwóch punktach. Definicja tygodnia mówi o poniedziałku 00:00, a nie 06:00. Nazwa pola w definicjach to `bookings_in_week`, a w planie `weekly_booking_count`. Epik REZ-100 zapowiada późniejszą zgodność licznika z raportem.
5. **U.** Wersja robocza planu, czyli niezatwierdzone zmiany w `REZ-101.md` i `REZ-101-changes.md`, błędnie opisuje `FinanceWeek.LocalDay` jako metodę zwracającą `DateTime` w UTC. Szczegóły są w sekcji „Niezgodności w planie”.

## rezerwo-app

| Plik | Symbol | Skutek zmiany | Typ |
|---|---|---|---|
| `api/src/Rezerwo.Api/Rooms/RoomsController.cs:14-43` | `RoomsController.List` | Miejsce zmiany. Dziś zapytanie czyta tylko tabelę `rooms` i nie zna strefy biura. Trzeba dodać `JOIN offices`, `time_zone`, `TimeProvider` i zliczanie potwierdzonych rezerwacji. Zmienia się odpowiedź `GET /rooms` dla wszystkich klientów. | U |
| `api/src/Rezerwo.Api/Rooms/RoomsController.cs:11` | konstruktor `RoomsController(Db db)` | Trzeba wstrzyknąć `TimeProvider`. Rejestracja już istnieje (`Program.cs:10`). | U |
| `api/src/Rezerwo.Api/Rooms/RoomsController.cs:78-86` | `RoomRow` | Brakuje pola strefy czasowej biura. Trzeba je dodać do projekcji. | U |
| `api/src/Rezerwo.Api/Rooms/RoomsController.cs:46-75` | `RoomsController.Availability` | Używa `FinanceWeek.LocalDay` i `FollowingMidnightUtc` do granic **dnia**, nie tygodnia. Zmiana początku tygodnia go nie dotyczy, a plan zabrania zmian w odpowiedzi o dostępności. | U |
| `api/lib/Rezerwo.Finance.Weeks.dll` | `FinanceWeek.LocalDay(DateTimeOffset, TimeZoneInfo) -> DateOnly` | Zwraca lokalny **dzień**, a nie chwilę w UTC. Potwierdziłem to refleksją. | U |
| `api/lib/Rezerwo.Finance.Weeks.dll` | `FinanceWeek.Bounds(DateOnly, TimeZoneInfo) -> (DateTime, DateTime)` | Sygnatura jest potwierdzona refleksją. Zachowanie opisuje `.plans/REZ-101-lsp.md` na podstawie dekompilacji, której nie powtarzałem: czas lokalny z `Kind=Unspecified`, bez przeliczenia strefy. W poniedziałek przed 06:00 metoda zwraca tydzień, który jeszcze się nie zaczął. Bez przeliczenia na UTC licznik Warszawy przesunie się o 1 h, a w grudniu Lizbona tego nie wykaże, bo ma UTC+0. Bez cofnięcia o 7 dni licznik w poniedziałek od 00:00 do 05:59 pokaże przyszły tydzień. | U (sygnatura), P (zachowanie) |
| `api/src/Rezerwo.Api/Rooms/OccupancyWindow.cs:5-12` | `OccupancyWindow.ForOffice` | Wyznacza tydzień od poniedziałku 00:00 w strefie biura. Kod produkcyjny jej nie wywołuje, korzysta z niej tylko test. Jeśli ktoś użyje jej w `List`, licznik będzie zgodny z raportem, ale niezgodny z regułą finansową. | U |
| `api/tests/Rezerwo.Api.Tests/OccupancyWindowTests.cs:10-17` | `Office_local_midnight_rotates_the_bucket` | Sprawdza granicę o północy. Zmiana `OccupancyWindow` na 06:00 zepsułaby ten test. Plan nie przewiduje takiej zmiany, więc wynik testu się nie zmienia. | U |
| `api/src/Rezerwo.Api/Rooms/RoomModels.cs:3-11` | rekord `Room` | Dochodzi nowy parametr pozycyjny. Jedynym miejscem, które tworzy `new Room(...)`, jest `RoomsController.List`. `AdminRoomsController` zwraca `{ id }` albo `NoContent`. | U |
| `api/src/Rezerwo.Api/Bookings/BookingService.cs:30-44` | walidacja `outside_office_hours` | Odrzuca rezerwacje spoza 08:00–20:00 w strefie biura. Przez API nie da się więc utworzyć rezerwacji na granicy 06:00. Testy granic muszą wstawiać dane bezpośrednio do SQLite. | U |
| `api/src/Rezerwo.Api/Bookings/BookingService.cs:31-36` | `defaultZone` (`Europe/Warsaw`) w `minimum_notice` | Walidacja minimalnego wyprzedzenia porównuje czas rozpoczęcia w strefie Warszawy z bieżącym czasem w strefie biura. Nie dotyczy to początku tygodnia, ale wpływa na testy, które tworzą rezerwacje Lizbony przez API. | U (kod), P (wpływ na testy) |
| `api/src/Rezerwo.Api/Infrastructure/SqliteExtensions.cs:8-147` | `SeedAsync` | Seed zależy od zegara z chwili startu hosta. Dodaje 20 nadchodzących potwierdzonych rezerwacji sal 1–5 (biuro Warszawa) w dniach `now.Date+1` do `+5`, o 09, 11, 13 i 15 UTC. Dodaje też rezerwacje historyczne z poprzedniego miesiąca. Wszystkie godziny wypadają poza oknem pon. 00:00–06:00, więc seed nie odróżnia granicy 00:00 od 06:00. | U |
| jw. | `SeedAsync` przy domyślnym zegarze | Przy `ApiFactory.Clock = 2026-12-01T09:00Z` (wtorek) nadchodzące rezerwacje przypadają na 2–6 grudnia. Wychodzą 4 rezerwacje w bieżącym tygodniu dla każdej z sal 1–5 i 0 dla sal 7–9 (Lizbona). Sala 6 jest nieaktywna, więc nie pojawi się na liście. Dokładne liczniki w nowym teście muszą to uwzględniać. | P (obliczone z kodu, nieuruchomione) |
| `api/tests/Rezerwo.Api.Tests/ApiFactory.cs:14-16` | `ApiFactory.Clock` | `FakeTimeProvider` z czasem 2026-12-01T09:00Z. Zegar ustawiony przed pierwszym `CreateClient()` przesuwa również daty seeda. | U |
| `api/src/Rezerwo.Api/Program.cs:30-35` | `MigrateAsync`, `SeedAsync` | Seed uruchamia się przy starcie hosta. Kolejność ustawiania zegara w teście decyduje o tym, które dane są w bazie. | U |
| `api/tests/Rezerwo.Api.Tests/HttpSmokeTests.cs:12-23, 26-43` | `Seeded_http_endpoints_do_not_return_server_errors`, `Lisbon_room_availability_resolves_office_time_zone` | Wywołują `GET /rooms` i `GET /rooms?officeId=2`. Odpowiedź czytają jako `JsonElement`, więc nowe pole im nie przeszkadza. Błąd w nowym zapytaniu, np. w JOIN albo w rozpoznaniu strefy, zamieni 200 na 500 i oba testy przestaną przechodzić. | U (kod), P (scenariusz błędu) |
| `web/packages/api-client/src/index.ts:48-53, 76` | `ApiRoom`, `mapRoom`, `getRooms` | Mapuje wybrane pola i pomija nieznane. `weekly_booking_count` nie dotrze do UI, co jest zgodne z zakresem. | U |
| `web/apps/admin/components/occupancy-caption.ts:7-13` | `occupancyCaption` | Buduje zakres dat od poniedziałku do niedzieli. Nikt go nie importuje. Jeśli trafi później do panelu obok licznika, podpis będzie niezgodny z tygodniem finansowym od poniedziałku 06:00 do poniedziałku 06:00. | U (brak użycia), P (przyszły skutek) |
| `api/src/Rezerwo.Api/Billing/BookingExportKey.cs:7-11` | `BookingExportKey.Build` | Klucz według tygodnia ISO, czyli od poniedziałku 00:00. Nikt go nie wywołuje. Plan go nie dotyczy, ale nie należy go używać jako granicy licznika. | U |
| `api/src/Rezerwo.Api/Maintenance/OccupancyCacheKey.cs:7-12` | `OccupancyCacheKey.ForOffice` | Kubełek 7-dniowy od daty z epoki 2025-01-06 (poniedziałek), z dokładnością do dnia, więc początek o 00:00. Nikt go nie wywołuje. Jeśli posłuży do cache'owania licznika, w poniedziałek od 00:00 do 05:59 klucz wskaże inny tydzień niż licznik. | U (brak użycia), P (przyszły skutek) |
| `api/src/Rezerwo.Api/Bookings/RecurrenceSlot.cs:5` | `NextWeeklyOccurrence` | Dodaje 7 dni i nie zależy od początku tygodnia. | U, brak wpływu |
| `api/src/Rezerwo.Api/Maintenance/AuditRetention.cs:5-8` | `AuditRetention.CanDelete` | Okno kroczące 28 dni, niezależne od początku tygodnia. | U, brak wpływu |
| `api/src/Rezerwo.Api/Billing/BillingService.cs:72, 102` | rozliczenie miesięczne `strftime('%Y-%m', …)` | Granica miesiąca jest wyznaczana w UTC, a nie tygodnia. | U, brak wpływu |

## rezerwo-e2e

| Plik | Symbol | Skutek zmiany | Typ |
|---|---|---|---|
| `tests/api-rooms.spec.ts:13-23` | test `GET /rooms zwraca uzgodniony zestaw pól sali` | Porównuje posortowaną listę kluczy z 7 polami. Po dodaniu `weekly_booking_count`, albo `bookings_in_week`, test **nie przejdzie**. | U |
| `playwright.config.ts:7, 27-29` | projekt `api` | Projekt z tym testem uruchamia się tylko wtedy, gdy ustawiono `REZERWO_API_URL`. Bez tej zmiennej regresja nie będzie widoczna w `npm test`. | U |
| `tests/admin-rooms.spec.ts:11-16` | nagłówki tabeli sal | Oczekuje dokładnie 4 kolumn. Zmiana dotyczy samego API, więc tabela się nie zmienia. Kolumna licznika dodana w kolejnym zadaniu REZ-100 zepsuje ten test. | U (dziś bez wpływu), P (przyszłe zadanie) |
| `tests/booking.spec.ts` | podróż rezerwacji | Nie dotyczy tygodnia ani `GET /rooms` w zakresie liczników. | U, brak wpływu |
| `tests/fixtures/occupancy-response.ts:1-10` | `occupancyAt`, `occupancyResponse` | Dla chwili `2026-12-13T23:00:00Z`, czyli poniedziałku 00:00 w Warszawie, oczekuje `bookings_in_week: 1`, co odpowiada granicy o północy. Według tygodnia finansowego trwa wtedy jeszcze tydzień od 7.12 06:00, a obie rezerwacje źródłowe, 22:59:59Z i 23:00:00Z, wpadają do niego, więc wynik wynosi 2. Używa też nazwy `bookings_in_week`. Żaden spec go nie importuje. | U (wartości i brak użycia), P (zastosowanie w przyszłym teście) |
| `tests/fixtures/admin-kpi.json` | `summaryGroups`, `nextGroupAt` | Grupy w stylu tygodni ISO (`2026-P53`, `2027-P01`). Następna grupa zaczyna się `2027-01-04T00:00:00+01:00`, czyli w poniedziałek o 00:00. Nikt tego nie używa. | U |
| `tests/fixtures/dashboard-calendar.ts` | `firstDayOfWeek: 1`, `endDateInclusive: true` | Kalendarz od poniedziałku z dokładnością do dnia, bez godziny 06:00. Nikt tego nie używa. | U |
| `tests/fixtures/finance-csv.ts` | `financeCsv` | Wiersze tygodniowe z datą poniedziałku (`2026-12-07`, `2026-12-14`) i `requestedDate` w środku tygodnia. Nie ma godziny granicy. Nikt tego nie używa. | U |
| `tests/support/booking-summary.ts:1-6` | `ledgerBucket` | Cofa do daty poniedziałku, więc początek tygodnia o 00:00. Nikt tego nie używa. | U |
| `tests/fixtures/recurring-booking.ts` | `weeklySeries` | Seria co 7 dni, niezależna od początku tygodnia. | U, brak wpływu |

## rezerwo-reports

| Plik | Symbol | Skutek zmiany | Typ |
|---|---|---|---|
| `definicje.md:3-23` | sekcje „Week”, „Bookings in a week”, „Field name in other systems” | Tydzień trwa od poniedziałku 00:00 do końca niedzieli w strefie biura. Pole w innych systemach ma się nazywać `bookings_in_week`. Plan REZ-101 przyjmuje 06:00 i `weekly_booking_count`. Definicja mówi, że inne systemy „should give the same results”. | U |
| `raport_tygodniowy.py:20-25` | `_week_bounds` | Granice od poniedziałku 00:00 do poniedziałku 00:00 w strefie biura, przeliczone na UTC. Licznik API i raport dadzą różne wyniki w poniedziałek od 00:00 do 05:59 czasu lokalnego, bo w tym czasie wskazują różne tygodnie. Rozjadą się też dla danych z początkiem w tym oknie. | U |
| `raport_tygodniowy.py:37-67` | `rows_for_report` | Bez `--tydzien` używa daty lokalnej bieżącego dnia, bez godziny. Nie ma odpowiednika reguły „przed 06:00 liczy się poprzedni tydzień”. | U |
| `raport_tygodniowy.py:70-72` | `rows_as_json` | Klucz `bookings_in_week`. To nazwa niezgodna z polem API z planu. | U |
| `tests/test_raport.py:43-50` | `test_report_shows_new_week_at_0030_on_monday_office_time` | Utrwala zmianę tygodnia o 00:00. Według reguły finansowej o 00:30 w poniedziałek trwa jeszcze poprzedni tydzień. REZ-101 nie zmienia tego testu. Wyrównanie raportu do tygodnia finansowego by go zepsuło. | U (treść), P (przyszła zmiana) |
| `tests/test_raport.py:65-75` | `test_boundary_and_dst_week_end_are_local_boundaries` | Sprawdza, że granica przypada o północy lokalnej, także w tygodniu ze zmianą czasu (29.03.2026). Ma ten sam skutek co test powyżej. | U (treść), P (przyszła zmiana) |
| `tests/test_raport.py:91-98` | `test_json_export_uses_bookings_in_week` | Utrwala nazwę `bookings_in_week`. | U |
| `sql/manager_digest.sql:1-8` | CTE `cutoff`, `date_from` | Tydzień liczony od daty poniedziałku na podstawie `booking_day_local`, więc początek o 00:00. Dane są dzienne, więc granicy 06:00 nie da się tu odwzorować. Żaden kod ani test nie używa tego pliku. | U |
| `sql/office_utilization.sql:3` | `date_trunc('week', … AT TIME ZONE …)` | Tydzień od poniedziałku 00:00. Składnia pochodzi z PostgreSQL, a nie z SQLite, do którego ograniczają się raporty (`AGENTS.md`). Nikt tego nie używa. | U (składnia, brak użycia) |
| `sql/room_history.sql:3` | `strftime('%Y-P%W', …)` | Numer tygodnia `%W` zaczyna się w poniedziałek o 00:00. To nie jest tydzień ISO, bo dni przed pierwszym poniedziałkiem roku trafiają do tygodnia `00`. Nikt tego nie używa. | U |
| `exports/finance_partition.py:4-9` | `partition_key` | Okresy 7-dniowe od epoki 2025-01-06 (poniedziałek), z dokładnością do dnia, więc początek o 00:00. | U |
| `tests/test_export_contract.py:6-8` | `test_first_batch_after_holiday_rotates_partition` | Utrwala zmianę okresu w poniedziałek (2025-01-13). REZ-101 tego nie zmienia. | U |
| `exports/rolling_activity.py`, `sql/data_freshness.sql` | `last_week_activity`, `seen_last_week` | Okna kroczące 7 dni, niezależne od początku tygodnia. | U, brak wpływu |

## Niezgodności w planie

1. **U.** Kroki 2–3 roboczej wersji `.plans/REZ-101.md` mówią, że `FinanceWeek.LocalDay(now, zone)` „zwraca chwilę w UTC typu `DateTime`”, i każą użyć granic „bez dodatkowego przeliczania strefy”. Refleksja na DLL pokazuje `LocalDay(...) -> DateOnly` oraz `Bounds(DateOnly, TimeZoneInfo) -> (DateTime, DateTime)`. Ten sam błąd jest w `.plans/REZ-101-changes.md`. Zatwierdzona wersja (`HEAD`) i kopie `-lsp.md` opisują to poprawnie.
2. **U.** Wersja robocza planu nie zawiera już kryteriów, które są w `HEAD` i w `-lsp.md`. Brakuje przypadku poniedziałku przed 06:00, wstawiania danych bezpośrednio do SQLite, wpływu seeda na dokładne liczniki oraz uwagi, że Lizbona w grudniu ma UTC+0.
3. **U.** Plan nie wspomina o `rezerwo-e2e/tests/api-rooms.spec.ts`. Zgodnie z `AGENTS.md` „Do not implement domain changes in this repository” aktualizacja listy kluczy w tym teście jest zmianą kontraktu, a nie domeny. Trzeba ją jednak uzgodnić.
4. **U.** Plan nie odnosi się do `rezerwo-reports/definicje.md`, czyli do początku tygodnia i nazwy pola. REZ-101 wyłącza z zakresu eksporty, a REZ-100 przenosi zgodność z raportem do późniejszego zadania. Rozbieżność warto zapisać jako świadomą decyzję.
5. **P.** Ticket REZ-100, reguła 9, ogranicza widoczność liczników do office managera biura i administratora, także przez API. `GET /rooms` nie ma dziś `[Authorize]`, a plan dodaje licznik do odpowiedzi dla każdego. Nie wynika to ze zmiany początku tygodnia, ale wpływa na ten sam kontrakt. Trzeba sprawdzić, czy REZ-101 ma to uwzględnić.

## Czego nie sprawdzono

- Nie uruchamiałem testów (`./check.sh`, `pytest`, `npm test`). Liczniki seeda i skutki dla testów wynikają z czytania kodu.
- Nie sprawdzałem ponownie reguły tygodnia w OpenWiki.
- Nie sprawdzałem, czy edycja rezerwacji, czyli inne ścieżki niż `BookingService.Create`, też wymusza godziny 08:00–20:00. Jeśli nie wymusza, rezerwacje między poniedziałkiem 00:00 a 06:00 mogą powstać przez API.
- Nie sprawdzałem, w jakim formacie tekstowym SQLite zapisuje `starts_at_utc` ani jak to wpływa na porównanie z parametrem `DateTime` lub `DateTimeOffset` (`SqliteDateTimeOffsetHandler` w `Db.cs`).
- Nie zaglądałem do `backup/`, `.env*` ani do baz `*.db`.
