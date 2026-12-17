import { describe, expect, it } from "vitest";
import { formatBookingRange, formatBookingSlot, formatBookingTime, formatDate, toOfficeDate } from "@rezerwo/date-utils";
describe("booking date utilities", () => {
  it("formats the selected calendar date with the Polish month name", () => { expect(formatDate("2026-12-18")).toBe("18 grudnia 2026"); });
  it("formats a booking time and range", () => {
    expect(formatBookingTime("2026-01-15T13:00:00.000Z")).toMatch(/13:00|14:00/);
    expect(formatBookingRange("2026-01-15T13:00:00.000Z", "2026-01-15T14:30:00.000Z")).toMatch(/13:00|14:00/);
  });
  it("converts a timestamp to the office calendar date", () => { expect(toOfficeDate("2026-01-15T23:30:00.000Z", "Europe/Warsaw")).toBe("2026-01-16"); });
});

// Each zone has cases that differ from UTC and from the other zone, so the result does not depend on the test process time zone.
describe("formatBookingSlot", () => {
  it("formats the day and hours in the office time zone", () => {
    expect(formatBookingSlot("2026-12-18T09:00:00Z", "2026-12-18T10:00:00Z", "Europe/Warsaw")).toBe("18 gru, 10:00–11:00");
    expect(formatBookingSlot("2026-12-18T10:00:00Z", "2026-12-18T11:00:00Z", "Europe/Lisbon")).toBe("18 gru, 10:00–11:00");
    expect(formatBookingSlot("2026-07-01T09:00:00Z", "2026-07-01T10:30:00Z", "Europe/Lisbon")).toBe("1 lip, 10:00–11:30");
  });

  it("takes the day from the start in the office time zone", () => {
    expect(formatBookingSlot("2026-12-17T23:30:00Z", "2026-12-18T00:00:00Z", "Europe/Warsaw")).toBe("18 gru, 00:30–01:00");
    expect(formatBookingSlot("2026-12-17T23:30:00Z", "2026-12-18T00:00:00Z", "Europe/Lisbon")).toBe("17 gru, 23:30–00:00");
  });

  it("follows daylight saving time changes in March and October", () => {
    expect(formatBookingSlot("2027-03-26T09:00:00Z", "2027-03-26T10:00:00Z", "Europe/Warsaw")).toBe("26 mar, 10:00–11:00");
    expect(formatBookingSlot("2027-03-29T09:00:00Z", "2027-03-29T10:00:00Z", "Europe/Warsaw")).toBe("29 mar, 11:00–12:00");
    expect(formatBookingSlot("2027-03-26T09:00:00Z", "2027-03-26T10:00:00Z", "Europe/Lisbon")).toBe("26 mar, 09:00–10:00");
    expect(formatBookingSlot("2027-03-29T09:00:00Z", "2027-03-29T10:00:00Z", "Europe/Lisbon")).toBe("29 mar, 10:00–11:00");
    expect(formatBookingSlot("2026-10-23T08:00:00Z", "2026-10-23T09:00:00Z", "Europe/Warsaw")).toBe("23 paź, 10:00–11:00");
    expect(formatBookingSlot("2026-10-26T08:00:00Z", "2026-10-26T09:00:00Z", "Europe/Warsaw")).toBe("26 paź, 09:00–10:00");
    expect(formatBookingSlot("2026-10-26T08:00:00Z", "2026-10-26T09:00:00Z", "Europe/Lisbon")).toBe("26 paź, 08:00–09:00");
  });

  it("accepts the ISO 8601 variants sent by the API", () => {
    expect(formatBookingSlot("2026-12-18T09:00:00+00:00", "2026-12-18T10:00:00.000Z", "Europe/Warsaw")).toBe("18 gru, 10:00–11:00");
    expect(formatBookingSlot("2026-12-18T10:00:00.1234567+01:00", "2026-12-18T11:00:00+01:00", "Europe/Warsaw")).toBe("18 gru, 10:00–11:00");
  });
});
