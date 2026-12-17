import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Booking, Room } from "@rezerwo/api-client";

vi.mock("@rezerwo/api-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@rezerwo/api-client")>()),
  getRooms: vi.fn(),
  getBookings: vi.fn(),
}));

import { getBookings, getRooms } from "@rezerwo/api-client";
import AdminPage from "../components/AdminPage";

function room(id: string, name: string, office: string, hourlyRateMinor: number, equipment: string[] | null = null): Room {
  return { id, name, office, capacity: 4, equipment, hourlyRateMinor, weeklyBookingCount: 0 };
}

function booking(id: string, roomId: string, roomName: string, office: string, startsAt: string, endsAt: string, status: Booking["status"] = "confirmed"): Booking {
  return { id, roomId, roomName, office, startsAt, endsAt, title: `Spotkanie ${id}`, attendees: 2, status };
}

// Mirrors the API seed: rooms 1-5 in Warsaw and 7-9 in Lisbon, bookings tomorrow and the day after.
const rooms: Room[] = [
  room("1", "Wisła", "Warszawa", 12000, ["projektor"]),
  room("2", "Odra", "Warszawa", 8000),
  room("3", "Warta", "Warszawa", 6000),
  room("4", "Narew", "Warszawa", 4000),
  room("5", "Pilica", "Warszawa", 2000),
  room("7", "Tejo", "Lizbona", 10000),
  room("8", "Douro", "Lizbona", 6000),
  room("9", "Sado", "Lizbona", 4000),
];

const bookings: Booking[] = [
  booking("b6", "1", "Wisła", "Warszawa", "2026-12-19T11:00:00Z", "2026-12-19T12:00:00Z"),
  booking("b1", "1", "Wisła", "Warszawa", "2026-12-18T09:00:00Z", "2026-12-18T10:00:00Z"),
  booking("b0", "1", "Wisła", "Warszawa", "2026-12-16T09:00:00Z", "2026-12-16T10:00:00Z"),
  booking("b2", "2", "Odra", "Warszawa", "2026-12-18T11:00:00Z", "2026-12-18T12:00:00Z"),
  booking("b3x", "3", "Warta", "Warszawa", "2026-12-17T09:00:00Z", "2026-12-17T10:00:00Z", "cancelled"),
  booking("b3", "3", "Warta", "Warszawa", "2026-12-18T13:00:00+00:00", "2026-12-18T14:00:00+00:00"),
  booking("b4n", "4", "Narew", "Warszawa", "2026-12-17T07:30:00.000Z", "2026-12-17T08:30:00.000Z"),
  booking("b4", "4", "Narew", "Warszawa", "2026-12-18T15:00:00Z", "2026-12-18T16:00:00Z"),
  booking("b5", "5", "Pilica", "Warszawa", "2026-12-19T09:00:00Z", "2026-12-19T10:00:00Z"),
  booking("b7", "7", "Tejo", "Lizbona", "2026-12-18T10:00:00Z", "2026-12-18T11:00:00Z"),
  booking("b8x", "8", "Douro", "Lizbona", "2026-12-18T10:00:00Z", "2026-12-18T11:00:00Z", "cancelled"),
];

function roomsTable() {
  const card = screen.getByRole("heading", { name: "Sale biura" }).closest("section");
  if (!card) throw new Error("Brak karty Sale biura");
  return within(within(card).getByRole("table"));
}

function cells(roomName: string) {
  return within(roomsTable().getByRole("row", { name: new RegExp(roomName) })).getAllByRole("cell").map((cell) => cell.textContent);
}

function nextBookingCell(roomName: string) {
  return cells(roomName).at(-1);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-17T08:00:00Z"));
  vi.mocked(getRooms).mockResolvedValue(rooms);
  vi.mocked(getBookings).mockResolvedValue(bookings);
});

afterEach(() => {
  vi.useRealTimers();
  vi.mocked(getRooms).mockReset();
  vi.mocked(getBookings).mockReset();
});

describe("admin page next booking column", () => {
  it("adds the column last and keeps the other columns and the bookings table", async () => {
    render(<AdminPage />);
    await screen.findAllByRole("row", { name: /Wisła/ });

    expect(roomsTable().getAllByRole("columnheader").map((header) => header.textContent)).toEqual(["Sala", "Pojemność", "Stawka", "Wyposażenie", "Najbliższa rezerwacja"]);
    expect(roomsTable().getAllByRole("row")).toHaveLength(6);
    expect(cells("Wisła").slice(0, 4)).toEqual(["Wisła", "4 os.", "120 zł/h", "projektor"]);
    expect(cells("Pilica")[3]).toBe("brak");

    const bookingsCard = screen.getByRole("heading", { name: "Rezerwacje biura" }).closest("section");
    if (!bookingsCard) throw new Error("Brak karty Rezerwacje biura");
    expect(within(bookingsCard).getAllByRole("columnheader").map((header) => header.textContent)).toEqual(["Spotkanie", "Sala", "Termin", "Status"]);
  });

  it("shows the nearest confirmed booking of each Warsaw room in Warsaw time", async () => {
    render(<AdminPage />);
    await screen.findAllByRole("row", { name: /Wisła/ });

    expect(nextBookingCell("Wisła")).toBe("18 gru, 10:00–11:00");
    expect(nextBookingCell("Odra")).toBe("18 gru, 12:00–13:00");
    expect(nextBookingCell("Warta")).toBe("18 gru, 14:00–15:00");
    expect(nextBookingCell("Narew")).toBe("17 gru, 08:30–09:30");
    expect(nextBookingCell("Pilica")).toBe("19 gru, 10:00–11:00");
  });

  it("recalculates for the Lisbon rooms in Lisbon time after switching the office", async () => {
    render(<AdminPage />);
    await screen.findAllByRole("row", { name: /Wisła/ });

    fireEvent.click(screen.getByRole("button", { name: "Lizbona" }));

    expect(roomsTable().getAllByRole("row")).toHaveLength(4);
    expect(nextBookingCell("Tejo")).toBe("18 gru, 10:00–11:00");
    expect(nextBookingCell("Douro")).toBe("brak");
    expect(nextBookingCell("Sado")).toBe("brak");
  });

  it("keeps the value from the moment the panel was opened", async () => {
    render(<AdminPage />);
    await screen.findAllByRole("row", { name: /Wisła/ });

    vi.setSystemTime(new Date("2026-12-18T12:00:00Z"));
    fireEvent.click(screen.getByRole("button", { name: "Lizbona" }));
    fireEvent.click(screen.getByRole("button", { name: "Warszawa" }));

    expect(nextBookingCell("Wisła")).toBe("18 gru, 10:00–11:00");
    expect(nextBookingCell("Narew")).toBe("17 gru, 08:30–09:30");
  });

  it("shows the office data error message with the next step when data cannot be loaded", async () => {
    vi.mocked(getRooms).mockRejectedValue(new Error("API request failed (500)"));
    render(<AdminPage />);

    expect(await screen.findByRole("alert")).toHaveTextContent(/^Nie udało się pobrać danych biura\. Odśwież stronę\.$/);
    expect(roomsTable().getAllByRole("row")).toHaveLength(1);
  });
});
