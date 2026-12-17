import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import AdminPage from "../components/AdminPage";

describe("admin page heading", () => {
  it("names the office overview and keeps the text above and below it", () => {
    render(<AdminPage />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/^Przegląd biura$/);
    expect(screen.queryByText("Panel administracyjny")).not.toBeInTheDocument();
    expect(screen.getByText("Panel office managera")).toBeInTheDocument();
    expect(screen.getByText("Sale i rezerwacje biura w Warszawie.")).toBeInTheDocument();
  });
});
