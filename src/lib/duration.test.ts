import { describe, expect, it } from "vitest";
import i18n from "@/lib/i18n";
import { formatHours, splitHours } from "./duration";

const t = i18n.t.bind(i18n);

describe("formatHours", () => {
  it("shows a one-minute shift as minutes, not 0.01h", () => {
    expect(formatHours(0.0167, t)).toBe("1 min");
  });

  it("shows whole hours without a minutes part", () => {
    expect(formatHours(8, t)).toBe("8h");
  });

  it("shows hours and minutes", () => {
    expect(formatHours(7.5333, t)).toBe("7h 32m");
  });

  it("returns null when there is nothing to show", () => {
    expect(formatHours(null, t)).toBeNull();
    expect(formatHours(-1, t)).toBeNull();
  });

  it("rolls 59.6 minutes up to the next hour instead of showing 60m", () => {
    expect(splitHours(1.9933)).toEqual({ h: 2, m: 0 });
  });
});
