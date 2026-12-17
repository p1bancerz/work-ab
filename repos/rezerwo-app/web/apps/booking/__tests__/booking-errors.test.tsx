import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@rezerwo/api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@rezerwo/api-client")>();
  return {
    ...actual,
    getRooms: vi.fn(actual.getRooms),
    getBookings: vi.fn(actual.getBookings),
    getAvailability: vi.fn(actual.getAvailability),
    createBooking: vi.fn(actual.createBooking),
  };
});

import { createBooking, getAvailability, getBookings, getRooms } from "@rezerwo/api-client";
import BookingPage from "../components/BookingPage";

const failure = new Error("API request failed (500)");

afterEach(() => vi.clearAllMocks());

describe("booking page error messages", () => {
  it("asks to refresh the page when the room list cannot be loaded", async () => {
    vi.mocked(getRooms).mockRejectedValueOnce(failure);
    render(<BookingPage />);

    expect(await screen.findByRole("alert")).toHaveTextContent(/^Nie udało się pobrać listy sal\. Odśwież stronę\.$/);
  });

  it("asks to refresh the page when the user's bookings cannot be loaded", async () => {
    vi.mocked(getBookings).mockRejectedValueOnce(failure);
    render(<BookingPage />);

    expect(await screen.findByRole("alert")).toHaveTextContent(/^Nie udało się pobrać Twoich rezerwacji\. Odśwież stronę\.$/);
  });

  it("asks to choose the room again when its availability cannot be loaded", async () => {
    vi.mocked(getAvailability).mockRejectedValueOnce(failure);
    render(<BookingPage />);
    fireEvent.click(screen.getByRole("button", { name: "Wybierz Wisła" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/^Nie udało się pobrać zajętości sali\. Wybierz salę jeszcze raz\.$/);
  });

  it("keeps the failed booking message unchanged", async () => {
    vi.mocked(createBooking).mockRejectedValueOnce(failure);
    render(<BookingPage />);
    fireEvent.click(screen.getByRole("button", { name: "Wybierz Wisła" }));

    fireEvent.change(await screen.findByLabelText("Tytuł spotkania"), { target: { value: "Przegląd budżetu" } });
    fireEvent.change(screen.getByLabelText("Uczestnicy"), { target: { value: "5" } });
    fireEvent.change(screen.getByLabelText("Początek"), { target: { value: "10:00" } });
    fireEvent.change(screen.getByLabelText("Koniec"), { target: { value: "11:00" } });
    fireEvent.click(screen.getByRole("button", { name: "Zarezerwuj" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/^Nie udało się utworzyć rezerwacji\. Sprawdź termin i spróbuj ponownie\.$/);
  });
});
