# REZ-101: Mapa wpływu zmiany początku tygodnia

Zakres: skutki przejścia z tygodnia „poniedziałek 00:00” na tydzień finansowy „poniedziałek 06:00 czasu lokalnego biura”, opisany w `.plans/REZ-101.md`, oraz skutki dodania pola `weekly_booking_count` do `GET /rooms`. Sprawdzone repozytoria: `rezerwo-app`, `rezerwo-e2e` i `rezerwo-reports`.

Kod nie był zmieniany. Testy nie były uruchamiane.

Źródła:

- kod czytany ręcznie;
- trzy niezależne przeglądy, po jednym na repozytorium, które nie znały wcześniejszej wersji tego pliku;
- refleksja i IL biblioteki `api/lib/Rezerwo.Finance.Weeks.dll`;
- obliczenia dat i stref.

Twierdzenia o CI i o `api-client` sprawdziłem w kodzie osobno.

Druga runda przeglądów, na modelu haiku, dodała trzy ustalenia, które sprawdziłem w kodzie:

- niejednoznaczne kolumny po `JOIN offices`;
- walidację godzin przy edycji rezerwacji;
- przypadek testowy rozróżniający granice Warszawy i Lizbony.

Trzech twierdzeń z tej rundy nie przyjąłem, bo są sprzeczne z kodem:

- `index.test.ts` „przejdzie”, choć `mapRoom` zwraca `"1"` zamiast `"Warszawa"`;
- `manager_digest.sql` to „duplikat w PostgreSQL”, choć jest w SQLite i używa `room_occupancy_day`;
- trzy asercje raportu nie przejdą już po REZ-101, choć kod raportu się nie zmienia.

Oznaczenia:

- **U**, ustalenie: wynika wprost z kodu, refleksji lub IL. Podaję plik i wiersz.
- **P**, przypuszczenie: wniosek, którego nie sprawdziłem uruchomieniem, albo zależność od przyszłej zmiany.

Regułę tygodnia finansowego przyjmuję za planem, który powołuje się na OpenWiki `workshop`, stronę `openwiki/week-policy.md`, sekcję `finance-week`. Nie sprawdzałem jej ponownie.

Przesunięcia stref użyte w obliczeniach:

- Warszawa: UTC+1 zimą, UTC+2 latem.
- Lizbona: UTC+0 zimą, UTC+1 latem.
- W 2026 zmiana czasu przypada na 29.03 i 25.10, w niedzielę. Poniedziałek 06:00 nie wypada wtedy ani na nieistniejącą, ani na podwójną godzinę.

## Najważniejsze wnioski

1. **U.** Wszystkie miejsca, które dziś wyznaczają tydzień kalendarzowy, zaczynają go w poniedziałek o 00:00 albo od daty poniedziałku. Dotyczy to `OccupancyWindow`, raportu, `definicje.md`, plików SQL, fixture'ów e2e i podpisu w panelu. Granicę 06:00 ma tylko `FinanceWeek.Bounds`, której nikt jeszcze nie wywołuje. Jedynym miejscem, które ją zastosuje, będzie nowy kod w `RoomsController.List`.
2. **U.** `BookingService` odrzuca przez API rezerwacje spoza godzin 08:00–20:00 w strefie biura (`BookingService.cs:40-44`). Dla danych utworzonych przez API liczba rezerwacji w danym tygodniu jest więc taka sama przy granicy 00:00 i 06:00. Różnice pojawiają się w dwóch przypadkach:
   - **Wywołanie w poniedziałek między 00:00 a 05:59 czasu lokalnego.** API wskazuje jeszcze poprzedni tydzień finansowy, a raport `raport_tygodniowy.py` już nowy tydzień, więc wyniki będą prawie zawsze różne. Przedziały w UTC:
     - Warszawa zimą: od niedzieli 23:00Z do poniedziałku 05:00Z.
     - Warszawa latem: od niedzieli 22:00Z do poniedziałku 04:00Z.
     - Lizbona zimą: od poniedziałku 00:00Z do 06:00Z.
     - Lizbona latem: od niedzieli 23:00Z do poniedziałku 05:00Z.
   - **Dane wstawione z pominięciem API**, czyli seed, testy i importy, z początkiem w poniedziałek między 00:00 a 05:59.
3. **U.** Dodanie pola zepsuje test kontraktu e2e `api-rooms.spec.ts`, który porównuje dokładną listę kluczy. Ten test nie uruchamia się w CI. CI nie uruchamia też testów .NET. Regresję wykryje dopiero ręczne uruchomienie.
4. **U.** Plan jest niezgodny z `rezerwo-reports/definicje.md` w dwóch punktach. Definicje zaczynają tydzień w poniedziałek o 00:00, a nie o 06:00. Pole w definicjach nazywa się `bookings_in_week`, a w planie `weekly_booking_count`. Epik REZ-100 zapowiada później zgodność licznika z raportem.
5. **U.** Wersja robocza planu, czyli niezatwierdzone zmiany w `REZ-101.md` i `REZ-101-changes.md`, błędnie opisuje `FinanceWeek.LocalDay`. Usuwa też kryteria, które zgadzają się z kodem. Szczegóły są w sekcji „Niezgodności w planie”.
6. **U.** `GET /rooms` nie ma autoryzacji i korzysta z niego aplikacja pracownika. Reguła 9 epiku REZ-100 zastrzega liczniki dla office managera i administratora. Plan o tym nie mówi.

## rezerwo-app

### API

| Plik | Symbol | Skutek zmiany | Typ |
|---|---|---|---|
| `api/src/Rezerwo.Api/Rooms/RoomsController.cs:14-43` | `RoomsController.List` | Miejsce zmiany. Dziś zapytanie czyta tylko `rooms` i nie zna strefy biura. Trzeba dołączyć `offices.time_zone` i policzyć rezerwacje tak, żeby sale z zerem zostały na liście, np. przez LEFT JOIN albo podzapytanie. Zmienia się odpowiedź `GET /rooms` dla wszystkich klientów. | U (konieczność), P (sposób) |
| `RoomsController.cs:10-11` | `[ApiController, Route("rooms")]`, konstruktor `RoomsController(Db db)` | Trzeba wstrzyknąć `TimeProvider`, który jest zarejestrowany w `Program.cs:10`. Trasa nie ma `[Authorize]`, więc nowe pole zobaczy każdy, także pracownik. | U |
| `RoomsController.cs:20-24` + `api/db/migrations/001_init.up.sql:1, 4` | `SELECT id,office_id,name,…` | Kolumny nie mają przedrostka tabeli. Po dodaniu `JOIN offices` kolumny `id` i `name` istnieją w `rooms` i w `offices`, więc zapytanie stanie się niejednoznaczne. Trzeba je zapisać jako `r.id`, `r.name` itd. Plan tego nie wspomina. | U (schemat), P (dokładny błąd, nieuruchomione) |
| `RoomsController.cs:31-34` | filtr `equipment`, w pamięci po zapytaniu SQL | Licznik musi być przypięty do wiersza sali, żeby filtr go nie przesunął. | U |
| `RoomsController.cs:78-86` | `file sealed record RoomRow` | Brakuje pola strefy i licznika. Trzeba je dodać do pozycyjnego rekordu mapowanego przez Dapper. | U |
| `RoomsController.cs:46-75` | `RoomsController.Availability` | Używa `FinanceWeek.LocalDay` i `FollowingMidnightUtc` do granic **dnia**. Zmiana tygodnia go nie dotyczy, a plan zabrania zmian tej trasy. Można się wzorować na `FindSystemTimeZoneById` (w. 56) i parametrach `.UtcDateTime` (w. 70-71). | U |
| `api/src/Rezerwo.Api/Rooms/RoomModels.cs:3-11` | rekord `Room` | Nowy parametr pozycyjny. Jedynym miejscem, które tworzy `new Room(...)`, jest `RoomsController.List` (w. 35). `AdminRoomsController` zwraca `{ id }` albo `NoContent`, a `OfficesController` zwraca `Office`. | U |
| `api/lib/Rezerwo.Finance.Weeks.dll` | `FinanceWeek.LocalDay(DateTimeOffset, TimeZoneInfo) -> DateOnly` | IL: `ConvertTime(instant, zone)`, potem `DateOnly.FromDateTime`. Zwraca lokalny **dzień**, a nie chwilę w UTC. | U |
| jw. | `FinanceWeek.Bounds(DateOnly, TimeZoneInfo) -> (DateTime start, DateTime endExclusive)` | IL: `ThrowIfNull(zone)`, cofnięcie do poniedziałku, `ToDateTime(06:00)`, `+7` dni. Granice są w **czasie lokalnym** bez przeliczenia, a `zone` służy tylko do kontroli null. W poniedziałek między 00:00 a 05:59 metoda zwraca tydzień, który jeszcze się nie zaczął, więc trzeba wtedy użyć `Bounds(day.AddDays(-7))`. Bez przeliczenia na UTC granica w Warszawie przesunie się o 1 h. W grudniu Lizbona ma UTC+0, więc tego błędu nie pokaże. Nikt jeszcze nie wywołuje tej metody. | U |
| jw. | `FinanceWeek.FollowingMidnightUtc(DateOnly, TimeZoneInfo) -> DateTimeOffset` | IL: północ następnego dnia przeliczona na UTC. Nie daje granicy tygodnia. | U |
| `api/src/Rezerwo.Api/Rooms/OccupancyWindow.cs:5-12` | `OccupancyWindow.ForOffice` | Tydzień od poniedziałku 00:00 w strefie biura, przeliczony na UTC. Używa go tylko test. Gdyby trafił do `List`, licznik zgadzałby się z raportem, ale nie z regułą finansową. | U |
| `api/tests/Rezerwo.Api.Tests/OccupancyWindowTests.cs:9-17` | `Office_local_midnight_rotates_the_bucket` | Przypina granicę do północy (`2026-12-13T23:00Z` to poniedziałek 00:00 w Warszawie). Test przestanie przechodzić tylko wtedy, gdy ktoś zmieni `ForOffice` na 06:00. Plan tego nie przewiduje. | U |
| `api/src/Rezerwo.Api/Bookings/BookingService.cs:40-44` i `:117-122` | walidacja `outside_office_hours` przy tworzeniu i edycji | Ani tworzeniem, ani edycją przez API nie da się ustawić początku rezerwacji na granicy 06:00. Testy granic muszą wstawiać dane bezpośrednio do SQLite. Edycja może przenieść rezerwację do innego tygodnia, a anulowanie usuwa ją z licznika. Licznik jest liczony przy każdym zapytaniu, więc od razu to uwzględni. | U |
| `BookingService.cs:30-37` | `defaultZone` (`Europe/Warsaw`) w `minimum_notice` | Porównuje start w strefie Warszawy z „teraz” w strefie sali. Ta niespójność istnieje niezależnie od REZ-101. Na regułę tygodnia nie wpływa, ale testy tworzące przez API rezerwacje w Lizbonie blisko „teraz” mogą dostać przesunięcie o 1 h. | U (kod), P (skutek dla testów) |
| `api/src/Rezerwo.Api/Infrastructure/SqliteExtensions.cs:122-148` | `SeedAsync`, 20 nadchodzących rezerwacji | Dni od `now.Date+1` do `+5`, godziny 09, 11, 13 i 15 UTC, sale `i%5+1`, czyli 1–5 (Warszawa), wszystkie `confirmed`. Żadna nie wypada w poniedziałek między 00:00 a 06:00, więc seed nie odróżnia obu granic. | U |
| jw. | seed przy domyślnym zegarze `2026-12-01T09:00Z` (wtorek) | Rezerwacje przypadają na 2–6 grudnia. Tydzień finansowy Warszawy to [2026-11-30T05:00Z, 2026-12-07T05:00Z). Sale 1–5 mają po **4**, sale 7–9 (Lizbona) mają **0**. Sala 6 jest nieaktywna i nie ma jej na liście. Dokładne liczniki w nowym teście muszą to uwzględnić. | U (obliczone z kodu, nieuruchomione) |
| jw. | granice przy domyślnym zegarze | Warszawa: [2026-11-30T05:00Z, 2026-12-07T05:00Z). Lizbona: [2026-11-30T06:00Z, 2026-12-07T06:00Z). Rezerwacja wstawiona na `2026-11-30T05:30Z` liczy się w Warszawie, a w Lizbonie nie, więc jest dobrym przypadkiem testowym dla osobnych granic biur. | U (obliczone) |
| `SqliteExtensions.cs:68-121` | historia z poprzedniego miesiąca i rezerwacje sali „Bzura” | Historia przypada na dni 1–14 poprzedniego miesiąca. „Bzura” jest nieaktywna. Przy domyślnym zegarze te rezerwacje nie trafiają do bieżącego tygodnia ani nie są liczone. | U |
| jw. + `Program.cs:30-35` | seed względem chwili startu hosta | Jeśli test ustawi `AdjustTime` przed startem hosta, seed przesunie się razem z zegarem. Przykład: zegar w poniedziałek 05:30 czasu lokalnego. Rezerwacje z seeda trafią wtedy do tygodnia, który zaczyna się o 06:00, więc bieżący tydzień ma 0. Przy granicy o północy byłoby po 4. Nie sprawdzałem, czy `WebApplicationFactory` startuje host przy pierwszym `CreateClient()`. | P |
| `api/tests/Rezerwo.Api.Tests/ApiFactory.cs:14-16, 24-28` | `Clock = FakeTimeProvider(2026-12-01T09:00Z)` | Wtorek. Według dokumentacji XML pakietu `Microsoft.Extensions.TimeProvider.Testing` 9.10.0 `SetUtcNow` rzuca wyjątek dla chwili wcześniejszej, a `AdjustTime` nie. | U |
| `api/tests/Rezerwo.Api.Tests/HttpSmokeTests.cs:12-23, 26-43` | smoke test `/rooms`, test Tejo | Sprawdzają status 200 oraz `name` i `id` z `JsonElement`, więc dodatkowe pole nie przeszkadza. Jeśli nowy kod rzuci wyjątek, np. przy JOIN albo przy strefie, oba testy przestaną przechodzić. | U (kształt), P (scenariusz błędu) |
| `api/db/migrations/001_init.up.sql:5-6` | `starts_at_utc TEXT`, indeks `ix_bookings_room_time` | Porównanie odbywa się na tekście. Granice i dane muszą mieć ten sam format zapisu. Indeks (`room_id`, `starts_at_utc`) pasuje do zapytania, a migracja nie jest potrzebna. | U (TEXT, indeks), P (format) |
| `api/src/Rezerwo.Api/Infrastructure/Db.cs` | `SqliteDateTimeOffsetHandler` | Nie wiadomo, czy Dapper stosuje go do parametrów. Istniejący kod przekazuje `DateTime` UTC (`RoomsController.cs:70-71`), więc granice tygodnia też tak warto przekazać. | P |
| `api/src/Rezerwo.Api/Maintenance/OccupancyCacheKey.cs:5-12` | `OccupancyCacheKey.ForOffice` | 7-dniowy kubełek od epoki 2025-01-06 (poniedziałek), według daty, więc od 00:00. Nikt go nie wywołuje. Jeśli posłuży do cache'owania licznika, w poniedziałek od 00:00 do 05:59 klucz wskaże inny tydzień niż licznik. | U (brak użycia), P (przyszły skutek) |
| `api/src/Rezerwo.Api/Billing/BookingExportKey.cs:7-11` | `BookingExportKey.Build` | Tydzień ISO od poniedziałku 00:00. Nikt go nie wywołuje. Nie należy go używać jako granicy licznika. | U |
| `api/src/Rezerwo.Api/Bookings/RecurrenceSlot.cs:5` | `NextWeeklyOccurrence` | Dodaje 7 dni i nie zależy od początku tygodnia. Nikt go nie wywołuje. | U, brak wpływu |
| `api/src/Rezerwo.Api/Maintenance/AuditRetention.cs:5-8` | `AuditRetention.CanDelete` | Kroczące okno 28 dni. | U, brak wpływu |
| `api/src/Rezerwo.Api/Billing/BillingService.cs:72, 102` | rozliczenie miesięczne `strftime('%Y-%m', …)` | Granica miesiąca w UTC, nie tygodnia. | U, brak wpływu |
| `api/tests/.../BookingAccessTests.cs`, `BookingRulesTests.cs`, `BusinessRulesTests.cs`, `PricingTests.cs`, `MaintenanceTests.cs`; `api/tools/DbAdmin`; `002_billing.*` | – | Nie wywołują `/rooms` i nie wyznaczają tygodnia. | U, brak wpływu |

### Frontend i CI

| Plik | Symbol | Skutek zmiany | Typ |
|---|---|---|---|
| `web/packages/api-client/src/index.ts:48, 51-53, 76` | `ApiRoom`, `mapRoom`, `getRooms` | Mapuje tylko wybrane pola. `weekly_booking_count` nie dotrze do UI, co jest zgodne z zakresem. Przyszłe zadanie UI musi rozszerzyć `Room`, `ApiRoom` i `mapRoom`. | U |
| `web/packages/api-client/src/index.ts:31` | `apiMode` | Bez `NEXT_PUBLIC_API_MODE=api` działa tryb mock (`sampleRooms`). Testy vitest aplikacji i e2e UI nie wywołują wtedy `/rooms`. | U |
| `web/apps/booking/components/BookingPage.tsx:50` | `getRooms()` w aplikacji pracownika | W trybie API pracownik pobiera `/rooms`, więc odpowiedź HTTP będzie zawierać licznik, choć mapper go usunie. Dotyczy reguły 9 epiku REZ-100. | U |
| `web/packages/api-client/src/index.test.ts:13-21` | test „maps rooms and uses the seeded employee…” | REZ-101 go nie dotyczy, bo fixture nie ma nowego pola. To błąd, który był już wcześniej: `mapRoom` szuka `officeNames[raw.officeId ?? 0]`, a odpowiedź ma `office_id: 1`, więc zwraca `office: "1"`, a test oczekuje `"Warszawa"`. CI uruchamia vitest z `--bail 1`, a job e2e ma `needs: unit`. Jeśli ten test nie przechodzi, CI nie dojdzie do e2e. | U (kod), P (nieuruchomione) |
| `web/apps/admin/components/occupancy-caption.ts:7-13` | `occupancyCaption` | Podpis tygodnia od poniedziałku do niedzieli, według dat. Nikt go nie importuje. Jeśli przyszłe UI podpisze nim licznik, podpis rozjedzie się z tygodniem finansowym w poniedziałek od 00:00 do 05:59. | U (brak użycia), P (przyszły skutek) |
| `web/apps/admin/components/AdminPage.tsx:25-28, 42` | statystyka „Rezerwacje” | Liczy wszystkie rezerwacje biura, nie tygodniowe, i nie korzysta z nowego pola. | U, brak wpływu |
| `web/packages/date-utils/src/index.ts` | `toOfficeDate` i inne | Operują na dniu i godzinie, nie na tygodniu. | U, brak wpływu |
| `../../.github/workflows/rooms-ci.yml:24-27, 42-48` | joby `unit`, `e2e` | CI uruchamia tylko vitest i `npm test` w e2e, bez `REZERWO_API_URL`. Nie ma `dotnet test`. Testy API, w tym nowe `WeeklyRoomCountTests`, sprawdza tylko `./check.sh api`. | U |

## rezerwo-e2e

Dni tygodnia w obliczeniach poniżej są sprawdzone. Strefy przeliczyłem według przesunięć podanych na początku pliku.

| Plik | Symbol | Skutek zmiany | Typ |
|---|---|---|---|
| `tests/api-rooms.spec.ts:13-23` | test `GET /rooms zwraca uzgodniony zestaw pól sali` | Porównuje posortowaną listę 7 kluczy. Po dodaniu `weekly_booking_count`, albo `bookings_in_week`, test **nie przejdzie**. Wartość pola nie ma znaczenia, więc granica 00:00 czy 06:00 nie ma tu wpływu. | U (kod), P (nieuruchomione) |
| `tests/api-rooms.spec.ts:5` | nagłówek `X-User-Id: 1` | Użytkownik 1 to `employee` (`SqliteExtensions.cs:25`). Jeśli implementacja zastosuje regułę 9 epiku REZ-100, pracownik nie dostanie pola. Od tej decyzji zależy, jaki zestaw kluczy ma sprawdzać test. | U (sprzeczność dokumentów), P (skutek) |
| `playwright.config.ts:6, 23-25` | projekt `api`, `REZERWO_API_URL` | Projekt z testem kontraktu uruchamia się tylko przy ustawionej zmiennej. W CI zmienna nie jest ustawiona (`rooms-ci.yml:48`). | U |
| `tests/admin-rooms.spec.ts:11-29` | nagłówki tabeli (4 kolumny), liczba wierszy, sale | Działa na danych przykładowych. REZ-101 nic tu nie zmienia. Kolumna licznika dodana w kolejnym zadaniu REZ-100 zepsuje asercję nagłówków. | U (teraz bez wpływu), P (przyszłe zadanie) |
| `tests/booking.spec.ts` | smoke i ścieżka rezerwacji | Dane przykładowe, bez logiki tygodnia. | U, brak wpływu |
| `tests/fixtures/occupancy-response.ts:1-10` | `occupancyAt`, `occupancyResponse` | Zegar `2026-12-13T23:00:00Z` to poniedziałek 14.12, 00:00 w Warszawie. Rezerwacje: 22:59:59Z, czyli niedziela 23:59:59, oraz 23:00:00Z, czyli poniedziałek 00:00. Przy granicy 00:00 bieżący tydzień zaczyna się 14.12 o 00:00, więc wynik to **1**, zgodnie z fixture. Przy granicy 06:00 trwa jeszcze tydzień [7.12 05:00Z, 14.12 05:00Z), obie rezerwacje się liczą, więc wynik to **2**. Fixture ma też inny kształt niż `GET /rooms`: obiekt biura i pole `bookings_in_week`. **Nikt go nie importuje.** | U |
| `tests/fixtures/admin-kpi.json:2-7` | `nextGroupAt`, `summaryGroups`, `selectedGroup` | `nextGroupAt = 2027-01-04T00:00:00+01:00` to poniedziałek 00:00, czyli stara granica. Przy 06:00 byłoby `2027-01-04T06:00:00+01:00`. Zegar wskazuje piątek 1.01.2027 10:00, w środku tygodnia przy obu granicach, więc `selectedGroup` się nie zmienia. Numery `2026-P53` i `2027-P01` zgadzają się z tygodniami ISO. Nikt tego nie używa. | U (daty, brak użycia), P (znaczenie grup) |
| `tests/support/booking-summary.ts:1-6` | `ledgerBucket` | Cofa do daty poniedziałku, więc liczy tydzień od 00:00. Rezerwację `2026-12-13T23:00Z` (lokalnie 14.12, 00:00) przypisze do tygodnia `2026-12-14`, a według tygodnia finansowego należy ona do tygodnia od `2026-12-07`. Nikt tego nie używa. | U |
| `tests/fixtures/finance-csv.ts:1-12` | `financeCsv` | `requestedDate` przypada w czwartek 10.12, więc przy obu granicach wybiera wiersz `2026-12-07`. Nie wiadomo, z jakich rezerwacji policzono wartości 4 i 6. Nikt tego nie używa. | U (wybór wiersza), P (wartości) |
| `tests/fixtures/dashboard-calendar.ts:1-5` | `firstDayOfWeek: 1`, `endDateInclusive: true` | Tydzień w pełnych dniach. Granicy w poniedziałek o 06:00 nie da się tak wyrazić. Dotyczy tylko UI. Nikt tego nie używa. | U (brak użycia), P (znaczenie) |
| `tests/fixtures/recurring-booking.ts` | `weeklySeries` | Środy 9.12, 16.12 i 23.12, każda w osobnym tygodniu przy obu granicach. | U, brak wpływu |

## rezerwo-reports

Żaden kod w tym repozytorium nie wywołuje API. Sama zmiana w API nie psuje więc niczego w raportach. Psuje natomiast zgodność licznika z raportem, którą zapowiada epik REZ-100.

| Plik | Symbol | Skutek zmiany | Typ |
|---|---|---|---|
| `definicje.md:3` | wymóg „other systems should give the same results” | Licznik API z granicą 06:00 nie spełni tego wymogu, dopóki definicja się nie zmieni. | U |
| `definicje.md:5-11` | sekcje „Week”, „Bookings in a week” | Tydzień od poniedziałku 00:00 do końca niedzieli w strefie biura. Status `confirmed`, liczenie według początku spotkania, anulowane się nie liczą. Z planem zgadza się wszystko oprócz granicy. | U |
| `definicje.md:17-23` | „Rooms in the report”, „Field name in other systems” | Aktywne sale, a sala bez rezerwacji ma 0, zgodnie z planem. Pole ma się nazywać `bookings_in_week`, a plan używa `weekly_booking_count`. | U |
| `raport_tygodniowy.py:20-25` | `_week_bounds` | Tydzień od poniedziałku 00:00 do następnego poniedziałku 00:00 (bez końca) w strefie biura, przeliczony na UTC. Przy wyrównaniu raportu to miejsce trzeba zmienić. | U |
| `raport_tygodniowy.py:59-64` | `local_day = requested_day or now_utc.astimezone(zone).date()` | Tydzień wybierany jest według daty, bez godziny. W poniedziałek między 00:00 a 05:59 raport bierze nowy tydzień, a API poprzedni. Do wyrównania potrzebne jest cofnięcie o 7 dni, gdy godzina lokalna jest przed 06:00. | U |
| `raport_tygodniowy.py:65` | `start <= booking < end` | Przedział zamknięty na początku i otwarty na końcu, zgodnie z planem. | U |
| `raport_tygodniowy.py:72` | `rows_as_json`, klucz `bookings_in_week` | Inna nazwa niż pole w API. | U |
| `README.md:11, 14, 16`; `raport_tygodniowy.py:92` | `--tydzien`, opis „today's local date”, pomoc „dowolny dzień tygodnia” | Przy tygodniu finansowym data poniedziałku jest niejednoznaczna: może oznaczać tydzień od 06:00 tego dnia albo poprzedni, który trwa do 05:59. Opisy trzeba będzie doprecyzować. | P |
| `tests/test_raport.py:43-54` | `test_report_shows_new_week_at_0030_on_monday_office_time` | Asercja w w. 53 (`now` w niedzielę o 23:30 w Warszawie) daje 1 przy obu granicach. Asercja w w. 54 (`now` w poniedziałek o 00:30) daje 2 przy granicy 00:00, a **1** przy granicy 06:00. Po wyrównaniu raportu test nie przejdzie. Nazwa testu i komentarz utrwalają granicę o północy. | U (dziś przechodzi), P (wyrównanie) |
| `tests/test_raport.py:65-70` | `test_boundary_and_dst_week_end_are_local_boundaries`, część grudniowa | Rezerwacje 22:59:59Z i 23:00Z 13.12 przy dacie 7.12. Przy granicy 00:00 tydzień to [6.12 23:00Z, 13.12 23:00Z), więc wynik to 1. Przy granicy 06:00 tydzień to [7.12 05:00Z, 14.12 05:00Z), więc wynik to **2**. Po wyrównaniu test nie przejdzie. | U / P |
| `tests/test_raport.py:72-75` | ten sam test, część ze zmianą czasu (marzec) | Rezerwacje 29.03 21:59:59Z (niedziela 23:59:59 czasu letniego) i 22:00Z (poniedziałek 30.03, 00:00) przy dacie 23.03. Przy granicy 00:00 wynik to 1. Przy granicy 06:00 tydzień to [23.03 05:00Z, 30.03 04:00Z), czyli 167 h, więc wynik to **2**. Po wyrównaniu test nie przejdzie. | U / P |
| `tests/test_raport.py:57-62` | `test_report_uses_starts_not_created_at` | Rezerwacja w poniedziałek 14.12 o 10:00 w Warszawie. Daje 0 i 1 przy obu granicach, pod warunkiem że data poniedziałku oznacza tydzień od 06:00 tego dnia. | U / P |
| `tests/test_raport.py:36-40, 78-88, 91-98` | anulowana rezerwacja, brak aktywnych sal, eksport JSON | Wyniki są takie same przy obu granicach. Ostatni test utrwala nazwę `bookings_in_week`. | U |
| `tests/test_raport.py:7-21` | fixture `database()` | Jest tylko biuro w Warszawie. Po wyrównaniu raportu żaden test nie sprawdzi granic Lizbony, które plan wymaga dla API. | U |
| `exports/finance_partition.py:4-9`; `tests/test_export_contract.py:6-8` | `partition_key`, `_EPOCH = 2025-01-06` | Okresy 7-dniowe liczone od daty, bez godziny i strefy, więc od 00:00. Granicy 06:00 nie da się tu wyrazić. Kod wywołuje tylko test. Eksporty są poza zakresem. | U |
| `sql/manager_digest.sql:1-8` | `date_from`, `booking_day_local` | Dialekt SQLite. Tydzień od daty poniedziałku według dnia lokalnego, więc od 00:00, bez filtra statusu. Tabeli `room_occupancy_day` nie ma w migracjach aplikacji. Nikt tego nie używa. | U (kod), P (semantyka nieuruchomiona) |
| `sql/room_history.sql:1-7` | `strftime('%Y-P%W', …)` | Numer tygodnia `%W` zaczyna się w poniedziałek o 00:00. To nie jest tydzień ISO, a na przełomie roku tydzień się dzieli. Tabeli nie ma w migracjach. Nikt tego nie używa. | U (kod), P (wyniki `%W`) |
| `sql/office_utilization.sql:1-9` | `date_trunc('week', … AT TIME ZONE …)::date` | Składnia PostgreSQL, nie zadziała na SQLite, choć `AGENTS.md` ogranicza raporty do schematu SQLite. Tydzień od poniedziałku 00:00. Tabeli `booking_fact` nie ma w migracjach. Nikt tego nie używa. | U (dialekt, brak użycia), P (kierunek `AT TIME ZONE`) |
| `exports/rolling_activity.py`, `sql/data_freshness.sql` | `last_week_activity`, `seen_last_week` | Kroczące 7 dni, niezależne od początku tygodnia. Nikt tego nie używa. | U, brak wpływu |

## Niezgodności w planie

1. **U.** Kroki 2–3 roboczej wersji `.plans/REZ-101.md` oraz `.plans/REZ-101-changes.md:7` opisują `FinanceWeek.LocalDay` jako metodę, która „zwraca chwilę w UTC typu `DateTime`”. Każą też użyć granic „bez dodatkowego przeliczania strefy”. Refleksja i IL pokazują, że `LocalDay` zwraca `DateOnly`, a `Bounds` zwraca czas lokalny, który trzeba przeliczyć na UTC. Kod napisany według planu się nie skompiluje albo wymusi obejście. Bez przeliczenia granica w Warszawie przesunie się o 1 h. Wersja z `HEAD` i kopie `-lsp.md` opisują to poprawnie.
2. **U.** Wersja robocza usuwa kryteria i uwagi, które są w `HEAD` i zgadzają się z kodem:
   - wywołanie `Bounds`,
   - przypadek poniedziałku przed 06:00,
   - wstawianie danych bezpośrednio do SQLite,
   - wpływ seeda i chwili startu hosta,
   - uwagę o `SetUtcNow`,
   - uwagę o UTC+0 w Lizbonie w grudniu,
   - rezerwację zaczętą przed tygodniem w `-changes.md`,
   - JOIN do `offices` w `-changes.md`.
3. **P.** Kryterium „ustaw zegar na chwilę wcześniejszą niż domyślna data” nie wynika z kodu. Ograniczenie dotyczy tylko `SetUtcNow` przy cofaniu czasu.
4. **U.** Plan nie wspomina o `rezerwo-e2e/tests/api-rooms.spec.ts` ani o tym, że CI nie uruchamia testów API i kontraktu. Zgodnie z `AGENTS.md` e2e („Do not implement domain changes in this repository”) aktualizacja listy kluczy jest zmianą kontraktu, a nie domeny. Trzeba ją jednak uzgodnić.
5. **U.** Plan nie odnosi się do `rezerwo-reports/definicje.md`, czyli do granicy 00:00 i nazwy `bookings_in_week`. REZ-101 wyłącza eksporty z zakresu, a REZ-100 przenosi zgodność z raportem do późniejszego zadania. Rozbieżność warto zapisać jako świadomą decyzję.
6. **U.** Plan nie odnosi się do reguły 9 epiku REZ-100. `GET /rooms` nie ma `[Authorize]` (`RoomsController.cs:10`) i korzysta z niego aplikacja pracownika (`BookingPage.tsx:50`). Ticket REZ-101 tej reguły nie powtarza, więc decyzja należy do właściciela zadania.
7. **U.** Wersja z `HEAD` każe dodać `JOIN offices`, ale żadna wersja planu nie mówi o przedrostkach kolumn `id` i `name`. Bez nich zapytanie w `List` przestanie działać, a testy smoke `/rooms` nie przejdą.

## Czego nie sprawdzono

- Nie uruchamiałem testów: `./check.sh`, vitest, `pytest` ani Playwright. Skutki dla testów wynikają z czytania kodu i obliczeń.
- Nie sprawdzałem ponownie reguły tygodnia w OpenWiki.
- Nie wiem, kiedy `WebApplicationFactory` startuje host, a więc kiedy uruchamia się seed względem `AdjustTime`.
- Nie wiem, czy Dapper stosuje `SqliteDateTimeOffsetHandler` do parametrów ani w jakim formacie tekstowym Microsoft.Data.Sqlite zapisuje `DateTime`. Od tego zależy porównanie z danymi wstawionymi ręcznie.
- Nie wiem, czy Dapper mapuje pozycyjny `RoomRow` według nazw czy według kolejności kolumn.
- Nie sprawdzałem, czy w `offices` mogą być godziny otwarcia przed 06:00. W seedzie oba biura otwierają się o 08:00.
- Nie sprawdzałem wydajności zapytania zbiorczego, które nie filtruje po `room_id` i może nie korzystać z indeksu.
- Nie wiem, skąd pochodzą tabele `room_occupancy_day`, `booking_fact` i `room_source` używane w `rezerwo-reports/sql/`.
- Nie sprawdzałem `FindSystemTimeZoneById("Europe/Warsaw")` na Linuksie w CI.
- Zmiany czasu sprawdziłem tylko dla 2026.
- Nie zaglądałem do `backup/`, `.docker`, `.env*` ani do baz `*.db`.
