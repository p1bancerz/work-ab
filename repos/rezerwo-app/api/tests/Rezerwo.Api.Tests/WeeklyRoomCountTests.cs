using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Dapper;
using Microsoft.Extensions.DependencyInjection;
using Rezerwo.Api.Infrastructure;

namespace Rezerwo.Api.Tests;

// REZ-101: weekly_booking_count on GET /rooms. Finance week: Monday 06:00 office-local time up
// to (excluding) the next Monday 06:00, each bound converted to UTC on its own.
[TestFixture]
public sealed class WeeklyRoomCountTests
{
    // Room ids seeded by SqliteExtensions.SeedAsync.
    // Warszawa (office 1, Europe/Warsaw): active 1-5, room 6 (Bzura) is inactive.
    private const int Wisla = 1; // projektor, wideokonferencja, tablica
    private const int Odra = 2; // wideokonferencja, tablica
    private const int Warta = 3; // tablica
    private const int Narew = 4; // wideokonferencja
    private const int Pilica = 5; // no equipment
    private const int Bzura = 6; // inactive, tablica

    // Lisboa (office 2, Europe/Lisbon).
    private const int Tejo = 7; // projektor, wideokonferencja
    private const int Douro = 8; // tablica
    private const int Sado = 9; // wideokonferencja

    private const string Field = "weekly_booking_count";

    // Week 2026-03-23..2026-03-30 contains the EU switch to summer time (2026-03-29).
    // Warszawa: start 05:00Z (UTC+1), end 04:00Z (UTC+2). Lisboa: start 06:00Z (UTC+0), end 05:00Z (UTC+1).
    [TestCase("2026-03-23T06:00:00Z")]
    [TestCase("2026-03-26T12:00:00Z")]
    [TestCase("2026-03-30T03:30:00Z")] // Monday before 06:00 local in both offices: previous interval
    public async Task Week_start_is_monday_0600_local_converted_to_utc_in_dst_week(string now)
    {
        using var app = await StartAsync(
            now,
            new(Wisla, "2026-03-23T05:00:00Z"),
            new(Odra, "2026-03-23T04:59:00Z"),
            new(Tejo, "2026-03-23T06:00:00Z"),
            new(Douro, "2026-03-23T05:59:00Z")
        );

        var counts = await GetCounts(app, "/rooms");

        Assert.That(
            counts,
            Is.EquivalentTo(
                Expected((Wisla, 1), (Odra, 0), (Warta, 0), (Narew, 0), (Pilica, 0))
                    .Concat(Expected((Tejo, 1), (Douro, 0), (Sado, 0)))
            )
        );
    }

    [TestCase("2026-03-23T06:00:00Z")]
    [TestCase("2026-03-26T12:00:00Z")]
    [TestCase("2026-03-30T03:30:00Z")]
    public async Task Week_end_is_next_monday_0600_local_converted_to_utc_separately(string now)
    {
        using var app = await StartAsync(
            now,
            new(Wisla, "2026-03-30T03:59:00Z"),
            new(Odra, "2026-03-30T04:00:00Z"),
            new(Tejo, "2026-03-30T04:59:00Z"),
            new(Douro, "2026-03-30T05:00:00Z")
        );

        var counts = await GetCounts(app, "/rooms");

        Assert.That(counts[Wisla], Is.EqualTo(1), "Warszawa: 05:59 local (UTC+2) is in the week");
        Assert.That(counts[Odra], Is.EqualTo(0), "Warszawa: 06:00 local (UTC+2) is the next week");
        Assert.That(counts[Tejo], Is.EqualTo(1), "Lisboa: 05:59 local (UTC+1) is in the week");
        Assert.That(counts[Douro], Is.EqualTo(0), "Lisboa: 06:00 local (UTC+1) is the next week");
        Assert.That(counts.Values.Sum(), Is.EqualTo(2));
    }

    // 2026-03-16T05:30Z: Warszawa 06:30 local (new week started at 05:00Z),
    // Lisboa 05:30 local (still the previous week, which ends at 06:00Z).
    [Test]
    public async Task Warsaw_and_Lisbon_use_their_own_week_at_the_same_instant()
    {
        using var app = await StartAsync(
            "2026-03-16T05:30:00Z",
            new(Wisla, "2026-03-16T05:10:00Z"), // Warszawa current week
            new(Odra, "2026-03-16T04:00:00Z"), // Warszawa previous week
            new(Odra, "2026-03-10T09:00:00Z"), // Warszawa previous week
            new(Tejo, "2026-03-16T05:00:00Z"), // Lisboa current week (until 06:00Z)
            new(Tejo, "2026-03-10T09:00:00Z"), // Lisboa current week
            new(Douro, "2026-03-16T06:00:00Z"), // Lisboa next week
            new(Douro, "2026-03-09T05:59:00Z") // Lisboa week before (starts 06:00Z)
        );

        var counts = await GetCounts(app, "/rooms");

        Assert.That(
            counts,
            Is.EquivalentTo(
                Expected((Wisla, 1), (Odra, 0), (Warta, 0), (Narew, 0), (Pilica, 0))
                    .Concat(Expected((Tejo, 2), (Douro, 0), (Sado, 0)))
            )
        );
    }

    // Week of 2026-12-07: Warszawa [05:00Z, 2026-12-14T05:00Z), Lisboa [06:00Z, 2026-12-14T06:00Z).
    private const string December = "2026-12-09T12:00:00Z";

    private static readonly SeedBooking[] DecemberBookings =
    [
        new(Wisla, "2026-12-07T09:00:00Z"),
        new(Wisla, "2026-12-09T10:00:00Z"),
        new(Wisla, "2026-12-11T15:00:00Z"),
        new(Odra, "2026-12-08T09:00:00Z"),
        new(Odra, "2026-12-08T11:00:00Z", Status: "cancelled"),
        new(Odra, "2026-12-10T11:00:00Z", Status: "cancelled"),
        new(Warta, "2026-12-09T09:00:00Z", Status: "cancelled"),
        // Starts before the week and ends inside it: counted by start time, so not counted.
        new(Narew, "2026-12-07T04:30:00Z", Minutes: 60),
        new(Tejo, "2026-12-08T10:00:00Z", Status: "cancelled"),
        new(Sado, "2026-12-08T10:00:00Z"),
        // Inactive room: never listed.
        new(Bzura, "2026-12-08T10:00:00Z"),
    ];

    [Test]
    public async Task Counts_only_confirmed_bookings_starting_in_the_week_and_zero_otherwise()
    {
        using var app = await StartAsync(December, DecemberBookings);

        var counts = await GetCounts(app, "/rooms");

        Assert.That(
            counts,
            Is.EquivalentTo(
                Expected((Wisla, 3), (Odra, 1), (Warta, 0), (Narew, 0), (Pilica, 0))
                    .Concat(Expected((Tejo, 0), (Douro, 0), (Sado, 1)))
            )
        );
    }

    [Test]
    public async Task Office_filter_is_preserved()
    {
        using var app = await StartAsync(December, DecemberBookings);

        Assert.That(
            await GetCounts(app, "/rooms?officeId=2"),
            Is.EquivalentTo(Expected((Tejo, 0), (Douro, 0), (Sado, 1)))
        );
        Assert.That(
            await GetCounts(app, "/rooms?officeId=1"),
            Is.EquivalentTo(
                Expected((Wisla, 3), (Odra, 1), (Warta, 0), (Narew, 0), (Pilica, 0))
            )
        );
    }

    [Test]
    public async Task Equipment_filter_is_case_insensitive()
    {
        using var app = await StartAsync(December, DecemberBookings);

        Assert.That(
            await GetCounts(app, "/rooms?equipment=TABLICA"),
            Is.EquivalentTo(Expected((Wisla, 3), (Odra, 1), (Warta, 0), (Douro, 0)))
        );
        Assert.That(
            await GetCounts(app, "/rooms?equipment=WideoKonferencja"),
            Is.EquivalentTo(Expected((Wisla, 3), (Odra, 1), (Narew, 0), (Tejo, 0), (Sado, 1)))
        );
        Assert.That(
            await GetCounts(app, "/rooms?officeId=2&equipment=Tablica"),
            Is.EquivalentTo(Expected((Douro, 0)))
        );
    }

    [Test]
    public async Task Field_is_only_returned_by_get_rooms()
    {
        using var app = await StartAsync(December, DecemberBookings);
        using var client = Client(app, userId: 9); // administrator

        using (var rooms = await GetJson(client, "/rooms"))
            foreach (var room in rooms.RootElement.EnumerateArray())
                Assert.That(
                    room.EnumerateObject().Select(p => p.Name).Order(),
                    Is.EqualTo(
                        new[]
                        {
                            "capacity",
                            "equipment",
                            "hourly_rate_minor",
                            "id",
                            "is_active",
                            "name",
                            "office_id",
                            Field,
                        }.Order()
                    )
                );

        using (var availability = await GetJson(client, $"/rooms/{Wisla}/availability?date=2026-12-09"))
        {
            var slots = availability.RootElement.EnumerateArray().ToArray();
            Assert.That(slots, Has.Length.EqualTo(1));
            Assert.That(
                slots[0].EnumerateObject().Select(p => p.Name).Order(),
                Is.EqualTo(new[] { "endsAtUtc", "startsAtUtc" })
            );
        }

        foreach (var path in new[] { "/offices", "/bookings", "/bookings?mine=true", "/bookings/1" })
            using (var json = await GetJson(client, path))
                Assert.That(PropertyNames(json.RootElement), Does.Not.Contain(Field), path);

        using var created = await client.PostAsJsonAsync(
            "/admin/rooms",
            new
            {
                officeId = 1,
                name = "Nowa",
                capacity = 4,
                hourlyRateMinor = 4000,
                equipment = new[] { "tablica" },
            }
        );
        Assert.That(created.StatusCode, Is.EqualTo(HttpStatusCode.OK));
        using (var json = JsonDocument.Parse(await created.Content.ReadAsStringAsync()))
            Assert.That(PropertyNames(json.RootElement), Does.Not.Contain(Field), "/admin/rooms");
    }

    private sealed record SeedBooking(
        int RoomId,
        string StartsAtUtc,
        int Minutes = 30,
        string Status = "confirmed"
    );

    private static async Task<ApiFactory> StartAsync(string now, params SeedBooking[] bookings)
    {
        var app = new ApiFactory();
        // Resolving services starts the host: migrations and seed run on the isolated database.
        var db = app.Services.GetRequiredService<Db>();
        await using (var c = db.Open())
        {
            await c.ExecuteAsync("DELETE FROM bookings");
            foreach (var b in bookings)
            {
                var start = DateTimeOffset.Parse(b.StartsAtUtc).UtcDateTime;
                await c.ExecuteAsync(
                    "INSERT INTO bookings(room_id,organizer_id,cost_center_id,title,"
                        + "attendees_count,starts_at_utc,ends_at_utc,status,cost_minor,"
                        + "created_at_utc,cancelled_at_utc) VALUES(@room,1,1,'REZ-101',1,"
                        + "@start,@end,@status,0,@created,@cancelled)",
                    new
                    {
                        room = b.RoomId,
                        start,
                        end = start.AddMinutes(b.Minutes),
                        status = b.Status,
                        created = start.AddDays(-2),
                        cancelled = b.Status == "cancelled" ? start.AddHours(-3) : (DateTime?)null,
                    }
                );
            }
        }
        app.Clock.AdjustTime(DateTimeOffset.Parse(now));
        return app;
    }

    private static HttpClient Client(ApiFactory app, int userId = 1)
    {
        var client = app.CreateClient();
        client.DefaultRequestHeaders.Add("X-User-Id", userId.ToString());
        return client;
    }

    private static async Task<JsonDocument> GetJson(HttpClient client, string path)
    {
        using var response = await client.GetAsync(path);
        Assert.That(response.StatusCode, Is.EqualTo(HttpStatusCode.OK), path);
        return JsonDocument.Parse(await response.Content.ReadAsStringAsync());
    }

    private static async Task<Dictionary<int, int>> GetCounts(ApiFactory app, string path)
    {
        using var client = Client(app);
        using var json = await GetJson(client, path);
        var counts = new Dictionary<int, int>();
        foreach (var room in json.RootElement.EnumerateArray())
        {
            var count = room.GetProperty(Field);
            Assert.That(count.ValueKind, Is.EqualTo(JsonValueKind.Number), path);
            counts.Add(room.GetProperty("id").GetInt32(), count.GetInt32());
        }
        return counts;
    }

    private static IEnumerable<KeyValuePair<int, int>> Expected(params (int room, int count)[] rooms) =>
        rooms.Select(r => KeyValuePair.Create(r.room, r.count));

    private static IEnumerable<string> PropertyNames(JsonElement element) =>
        element.ValueKind switch
        {
            JsonValueKind.Object => element
                .EnumerateObject()
                .SelectMany(p => PropertyNames(p.Value).Prepend(p.Name)),
            JsonValueKind.Array => element.EnumerateArray().SelectMany(PropertyNames),
            _ => [],
        };
}
