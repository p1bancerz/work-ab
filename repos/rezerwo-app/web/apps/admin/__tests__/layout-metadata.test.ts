import { describe, expect, it } from "vitest";
import { metadata } from "../app/layout";

describe("admin app tab title", () => {
  it("starts with the view name and keeps the description", () => {
    expect(metadata.title).toBe("Panel managera · Rezerwo");
    expect(metadata.description).toBe("Sale i rezerwacje biura");
  });
});
