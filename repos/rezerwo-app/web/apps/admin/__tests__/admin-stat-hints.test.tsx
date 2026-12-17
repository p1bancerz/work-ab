import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import AdminPage from "../components/AdminPage";

/** The hint under the stat with the given label. */
function hintOf(label: string): string | null {
  const stat = screen.getByText(label).closest(".stat");
  return stat?.querySelector(".stat-hint")?.textContent ?? null;
}

describe("admin page stat hints", () => {
  it("explains what the room count and the total capacity count", () => {
    render(<AdminPage />);

    expect(hintOf("Sale w biurze")).toBe("dostępne do rezerwacji");
    expect(hintOf("Łączna pojemność")).toBe("tyle osób mieszczą razem wszystkie sale");
  });

  it("keeps the bookings hint and the stat labels", () => {
    render(<AdminPage />);

    expect(hintOf("Rezerwacje")).toMatch(/^potwierdzone, \d+ anulowane$/);
    expect(screen.queryByText("aktywne sale")).not.toBeInTheDocument();
    expect(screen.queryByText("miejsc we wszystkich salach")).not.toBeInTheDocument();
  });
});
