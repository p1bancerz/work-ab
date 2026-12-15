# REZ-101: Tygodniowa liczba rezerwacji sal (LSP)

Status: szkic, otwarte pytanie o tydzień finansowy rozstrzygnięte, sygnatury sprawdzone przez LSP

Kopia `.plans/REZ-101.md` z wynikami sprawdzenia przez LSP. Sprawdzenie wykonano poleceniem `csharp-definition` z kontenera `dotnet` (patrz `../../AGENTS.md`). Wyniki są w sekcji „Weryfikacja LSP” na końcu pliku.

Zwracaj `weekly_booking_count` jako liczbę całkowitą dla każdej sali z `GET /rooms`.
Użyj typu `Room` dla tej trasy.
Zachowaj aktywne sale bez pasujących rezerwacji. Zwracaj dla nich zero.
Zachowaj filtr biura i filtr wyposażenia bez rozróżniania wielkości liter.
Nie zmieniaj odpowiedzi administracyjnych, odpowiedzi o dostępności ani innych tras.
Interfejs użytkownika, wykresy i eksporty są poza zakresem.

## Reguła tygodnia

Pobierz bieżący czas z `TimeProvider`.
Wyznacz bieżący tydzień osobno w strefie czasowej każdego biura.
Zlicz potwierdzone rezerwacje, których początek przypada od początku tygodnia włącznie do końca tygodnia wyłącznie.

## Tydzień finansowy (rozstrzygnięte)

Źródło: OpenWiki, wiki `workshop`, strona `openwiki/week-policy.md`, sekcja `finance-week` („Finance week”).

- Tydzień zaczyna się w poniedziałek o 06:00 czasu lokalnego biura (granica włącznie).
- Tydzień kończy się przed 06:00 czasu lokalnego w następny poniedziałek (granica wyłącznie).
- Granice wyznacza się w strefie czasowej każdego biura osobno.
- Liczy się potwierdzone rezerwacje według czasu ich rozpoczęcia.

## Kroki implementacji

1. Pobierz bieżący czas z `TimeProvider` (`GetUtcNow()` zwraca `DateTimeOffset`).
2. Dla każdego biura wywołaj `FinanceWeek.LocalDay(now, zone)`. Metoda zwraca `DateOnly`, czyli lokalny dzień kalendarzowy biura, a nie chwilę w UTC.
3. Przekaż ten dzień do `FinanceWeek.Bounds(day, zone)`. Metoda zwraca `(DateTime start, DateTime endExclusive)`: poniedziałek 06:00 i poniedziałek 06:00 tydzień później jako czas lokalny biura (`DateTimeKind.Unspecified`). Parametr `zone` jest tylko sprawdzany pod kątem `null`. Metoda nie przelicza strefy.
4. Jeśli lokalny czas teraz jest wcześniejszy niż `start`, wywołaj `FinanceWeek.Bounds(day.AddDays(-7), zone)`. Bez tego w poniedziałek od 00:00 do 05:59 czasu lokalnego `Bounds` zwraca tydzień, który jeszcze się nie zaczął.
5. Przelicz obie granice na UTC przez `TimeZoneInfo.ConvertTimeToUtc(granica, zone)`, tak jak robią to `FinanceWeek.FollowingMidnightUtc` i `OccupancyWindow.ForOffice`.
6. Nie używaj `OccupancyWindow.ForOffice` ani `FinanceWeek.FollowingMidnightUtc` do granic tygodnia. Pierwsza metoda wyznacza tydzień od poniedziałku 00:00, a druga zwraca północ następnego dnia. Żadna nie daje granicy 06:00.
7. Zlicz potwierdzone rezerwacje (`status='confirmed'`) dla każdej sali warunkiem `starts_at_utc >= @start AND starts_at_utc < @end`. Przekaż granice jako czas UTC: `DateTime` z `DateTimeKind.Utc` albo `DateTimeOffset`. Nie przekazuj wyniku `Bounds` bez przeliczenia.
8. Zachowaj aktywne sale bez pasujących rezerwacji i zwróć dla nich zero.
9. Zmapuj wyniki na `Room` w `RoomsController.List`.

## Kryteria akceptacji

- Użyj `ApiFactory.Clock` i odizolowanych danych w SQLite.
- Wstaw rezerwacje testowe bezpośrednio do SQLite, na przykład przez `Db` z `app.Services`, a nie przez `POST /bookings`. `BookingService` odrzuca rezerwacje poza godzinami pracy biura 08:00–20:00, więc rezerwacji na granicy 06:00 nie da się utworzyć przez API.
- Ustaw zegar przez `Clock.AdjustTime` na chwilę wcześniejszą niż domyślna data w fabryce. `SetUtcNow` rzuca wyjątek dla chwili wcześniejszej niż bieżąca.
- Ustal, czy `AdjustTime` jest wywołane przed pierwszym `CreateClient()`, czy po nim. `Program.cs` uruchamia `SeedAsync` z `TimeProvider` przy starcie hosta. Seed dodaje 20 nadchodzących rezerwacji sal 1–5 od dnia po bieżącej dacie zegara. Dokładne liczniki muszą uwzględniać te dane.
- Sprawdź odpowiedź HTTP jako JSON, bez użycia nowego typu odpowiedzi C#.
- Sprawdź Warszawę i Lizbonę w chwili przypadającej między granicami ich tygodni.
- Dodaj rezerwacje na obu granicach tygodnia: w poniedziałek o 06:00 czasu lokalnego biura (początek) i w następny poniedziałek o 06:00 czasu lokalnego (koniec), zapisane w `starts_at_utc` po przeliczeniu ze strefy biura.
- Rezerwacja potwierdzona na początku tygodnia jest uwzględniona, a na końcu nie.
- Rezerwacja, która tylko nachodzi na tydzień, bo zaczęła się przed nim, jest wyłączona z licznika.
- Rezerwacja anulowana nie jest uwzględniona. Sala bez pasujących rezerwacji nadal pojawia się na liście z licznikiem zero.
- Stały zegar daje osobne granice tygodnia dla Warszawy i Lizbony. W grudniu Lizbona ma przesunięcie UTC+0, więc brak przeliczenia na UTC wykryje tylko przypadek Warszawy.
- Zegar ustawiony na poniedziałek przed 06:00 czasu lokalnego biura zalicza rezerwacje do poprzedniego tygodnia finansowego.
- Nadal działają filtry `officeId` i `equipment`, drugi bez rozróżniania wielkości liter.
- Tylko `GET /rooms` zwraca nowe pole.
- Sprawdź dokładne identyfikatory sal i ich liczniki.

## Weryfikacja LSP

Polecenie: `docker compose -f ../../compose.yml exec -T dotnet csharp-definition PLIK WIERSZ KOLUMNA [metody]`, uruchamiane z `repos/rezerwo-app`.

| Symbol (miejsce wywołania) | Wynik LSP | Co potwierdza w planie |
|---|---|---|
| `FinanceWeek.LocalDay` (`api/src/Rezerwo.Api/Rooms/RoomsController.cs:61:31`) | `public static DateOnly LocalDay(DateTimeOffset instant, TimeZoneInfo zone)` | Krok 2: metoda zwraca `DateOnly`, a nie `DateTime` w UTC. |
| `FinanceWeek.FollowingMidnightUtc` (`RoomsController.cs:62:36`) | `public static DateTimeOffset FollowingMidnightUtc(DateOnly day, TimeZoneInfo zone)` | Krok 6: metoda zwraca północ następnego dnia, więc nie daje granicy tygodnia. |
| Metody `FinanceWeek` (`metody`) | `FollowingMidnightUtc(DateOnly, TimeZoneInfo)`, `LocalDay(DateTimeOffset, TimeZoneInfo)`, `Bounds(DateOnly date, TimeZoneInfo zone)` | Krok 3: `Bounds` istnieje i przyjmuje `DateOnly` zwracane przez `LocalDay`. |
| `TimeZoneInfo.ConvertTimeToUtc` (`api/src/Rezerwo.Api/Rooms/OccupancyWindow.cs:11:30`) | `public static DateTime ConvertTimeToUtc(DateTime dateTime, TimeZoneInfo sourceTimeZone)` | Krok 5: przeliczenie wyniku `Bounds` na UTC. |
| `FakeTimeProvider` (`api/tests/Rezerwo.Api.Tests/ApiFactory.cs:16:12`) | `public class FakeTimeProvider : TimeProvider`, w tym `GetUtcNow()`, `SetUtcNow(DateTimeOffset)`, `AdjustTime(DateTimeOffset)` i `Advance(TimeSpan)` | Kryterium z `Clock.AdjustTime`. |

### Czego LSP nie potwierdza

- Typu zwracanego i działania `FinanceWeek.Bounds`. Aplikacja nigdzie nie wywołuje tej metody, a lista `metody` pokazuje tylko parametry. Te informacje pochodzą z dekompilacji `api/lib/Rezerwo.Finance.Weeks.dll` przez `ilspycmd`:
  - metoda zwraca `(DateTime start, DateTime endExclusive)` w czasie lokalnym;
  - parametr `zone` jest tylko sprawdzany pod kątem `null`;
  - w poniedziałek przed 06:00 wynik wskazuje tydzień, który jeszcze się nie zaczął.
- Różnicy między `AdjustTime` a `SetUtcNow`, czyli że `SetUtcNow` rzuca wyjątek dla wcześniejszej chwili. Źródłem jest dokumentacja XML pakietu `Microsoft.Extensions.TimeProvider.Testing` 9.10.0.
- Tego, że Dapper stosuje `SqliteDateTimeOffsetHandler` do parametrów zapytania. Tego nie sprawdzono w źródłach Dappera.
- Tego, że 06:00 nie wypada na zmianę czasu w strefach `Europe/Warsaw` i `Europe/Lisbon`. To wynika z reguł stref czasowych, nie z kodu.
- Reguły tygodnia finansowego w OpenWiki. Nie sprawdzano jej ponownie.
