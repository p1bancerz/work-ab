import { describe, expect, it } from "vitest";
import type { Booking } from "@rezerwo/api-client";
import { nextBooking } from "../components/next-booking";

const now = Date.parse("2026-12-17T08:00:00Z");

function booking(id: string, startsAt: string, endsAt: string, overrides: Partial<Booking> = {}): Booking {
  return { id, roomId: "1", roomName: "Wisła", office: "Warszawa", startsAt, endsAt, title: id, attendees: 2, status: "confirmed", ...overrides };
}

describe("nextBooking", () => {
  it("picks the earliest confirmed future booking regardless of input order", () => {
    const bookings = [
      booking("later", "2026-12-19T11:00:00Z", "2026-12-19T12:00:00Z"),
      booking("earliest", "2026-12-18T09:00:00Z", "2026-12-18T10:00:00Z"),
      booking("middle", "2026-12-18T13:00:00Z", "2026-12-18T14:00:00Z"),
    ];
    expect(nextBooking(bookings, "1", now)?.id).toBe("earliest");
  });

  it("treats a meeting in progress as the nearest booking", () => {
    const bookings = [
      booking("later", "2026-12-17T09:00:00Z", "2026-12-17T10:00:00Z"),
      booking("ongoing", "2026-12-17T07:30:00Z", "2026-12-17T08:30:00Z"),
    ];
    expect(nextBooking(bookings, "1", now)?.id).toBe("ongoing");
  });

  it("skips a booking that ends exactly now and counts one that starts now", () => {
    const bookings = [
      booking("ended", "2026-12-17T07:00:00Z", "2026-12-17T08:00:00Z"),
      booking("starting", "2026-12-17T08:00:00Z", "2026-12-17T09:00:00Z"),
    ];
    expect(nextBooking(bookings, "1", now)?.id).toBe("starting");
    expect(nextBooking([bookings[0]], "1", now)).toBeUndefined();
  });

  it("ignores cancelled bookings and returns the next confirmed one", () => {
    const bookings = [
      booking("cancelled", "2026-12-18T09:00:00Z", "2026-12-18T10:00:00Z", { status: "cancelled" }),
      booking("confirmed", "2026-12-19T11:00:00Z", "2026-12-19T12:00:00Z"),
    ];
    expect(nextBooking(bookings, "1", now)?.id).toBe("confirmed");
  });

  it("returns undefined when only cancelled or past bookings remain", () => {
    const bookings = [
      booking("cancelled", "2026-12-18T09:00:00Z", "2026-12-18T10:00:00Z", { status: "cancelled" }),
      booking("past", "2026-12-16T09:00:00Z", "2026-12-16T10:00:00Z"),
    ];
    expect(nextBooking(bookings, "1", now)).toBeUndefined();
  });

  it("returns undefined for a room without bookings", () => {
    expect(nextBooking([], "1", now)).toBeUndefined();
    expect(nextBooking([booking("other", "2026-12-18T09:00:00Z", "2026-12-18T10:00:00Z", { roomId: "2" })], "1", now)).toBeUndefined();
  });

  it("is not affected by other rooms' bookings at the same time", () => {
    const bookings = [
      booking("other-room", "2026-12-18T09:00:00Z", "2026-12-18T10:00:00Z", { roomId: "2" }),
      booking("own", "2026-12-18T11:00:00Z", "2026-12-18T12:00:00Z"),
    ];
    expect(nextBooking(bookings, "1", now)?.id).toBe("own");
    expect(nextBooking(bookings, "2", now)?.id).toBe("other-room");
  });

  it("compares timestamps as instants across ISO 8601 variants", () => {
    const bookings = [
      booking("offset", "2026-12-18T09:30:00+01:00", "2026-12-18T10:30:00+01:00"),
      booking("fraction", "2026-12-18T08:45:00.1234567Z", "2026-12-18T09:45:00.000Z"),
      booking("zulu", "2026-12-18T09:00:00Z", "2026-12-18T10:00:00Z"),
    ];
    expect(nextBooking(bookings, "1", now)?.id).toBe("offset");
    expect(nextBooking([booking("ends-now", "2026-12-17T08:00:00+01:00", "2026-12-17T09:00:00+01:00")], "1", now)).toBeUndefined();
  });
});
