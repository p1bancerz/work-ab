# REZ-101: Lista zmian w plikach (LSP)

Ścieżki są podane względem katalogu głównego klonu warsztatowego.

Kopia `.plans/REZ-101-changes.md`. Sygnatury `FinanceWeek.LocalDay`, `FinanceWeek.Bounds` (tylko parametry), `TimeZoneInfo.ConvertTimeToUtc` i `FakeTimeProvider.AdjustTime` potwierdzono poleceniem `csharp-definition`. Szczegóły są w sekcji „Weryfikacja LSP” w `.plans/REZ-101-lsp.md`.

## Zmień `repos/rezerwo-app/api/src/Rezerwo.Api/Rooms/RoomsController.cs`

Wstrzyknij `TimeProvider` do konstruktora `RoomsController(Db db)`. `TimeProvider` jest już zarejestrowany jako singleton w `Program.cs`.

Pobierz strefę czasową biura przez projekcję `RoomRow`. Obecny `RoomRow` nie ma pola strefy, a zapytanie w `List` czyta tylko tabelę `rooms`. Dodaj `JOIN offices o ON o.id = rooms.office_id` i pole `time_zone` do `RoomRow`. Przelicz identyfikator strefy przez `TimeZoneInfo.FindSystemTimeZoneById`, tak jak robi to `Availability`.

Dla każdego biura wyznacz granice tak:

- `day = FinanceWeek.LocalDay(now, zone)` daje `DateOnly`, a nie `DateTime` w UTC;
- `FinanceWeek.Bounds(day, zone)` daje lokalny poniedziałek 06:00 i koniec wyłączny 7 dni później, bez przeliczenia strefy;
- jeśli lokalny czas teraz jest wcześniejszy niż `start`, użyj `Bounds(day.AddDays(-7), zone)`;
- przelicz obie granice przez `TimeZoneInfo.ConvertTimeToUtc(..., zone)`.

Porównuj z `starts_at_utc` dopiero granice w UTC. Nie używaj do tego `OccupancyWindow.ForOffice`, bo wyznacza tydzień od północy. Zaktualizuj istniejący typ odpowiedzi `Room` zwracany przez `List`.

## Zmień `repos/rezerwo-app/api/src/Rezerwo.Api/Rooms/RoomModels.cs`

Dodaj `int weekly_booking_count` do pozycyjnego rekordu `Room`. Jedynym miejscem, które wywołuje `new Room(...)`, jest `RoomsController.List`. `AdminRoomsController` nie zwraca `Room`. Nie zmieniaj typów używanych przez pozostałe trasy.

## Dodaj `repos/rezerwo-app/api/tests/Rezerwo.Api.Tests/WeeklyRoomCountTests.cs`

Użyj stałego zegara dla Warszawy i Lizbony. Sprawdź obie granice tygodnia, rezerwację zaczętą przed tygodniem, anulowane rezerwacje, liczniki zerowe i oba filtry sal.

Dodaj przypadek zegara w poniedziałek przed 06:00 czasu lokalnego. Wtedy liczy się poprzedni tydzień.

Wstaw rezerwacje bezpośrednio do SQLite, na przykład przez `Db` z `app.Services`. Rezerwacje o 06:00 są poza godzinami pracy, więc API je odrzuci.

Uwzględnij seed: `SeedAsync` używa zegara z chwili startu hosta przy pierwszym `CreateClient()`.
