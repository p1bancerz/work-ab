import { describe, expect, it } from "vitest";
import { metadata } from "../app/layout";

describe("booking app tab title", () => {
  it("starts with the view name and keeps the description", () => {
    expect(metadata.title).toBe("Rezerwacja sal · Rezerwo");
    expect(metadata.description).toBe("Rezerwacja sal w biurach w Warszawie i Lizbonie");
  });
});
