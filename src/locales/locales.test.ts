import { describe, expect, it } from "vitest";
import en from "./en/translation.json";
import az from "./az/translation.json";

/** Flatten nested translation objects to dotted keys → string values. */
function flatten(obj: Record<string, unknown>, prefix = ""): Record<string, string> {
  return Object.entries(obj).reduce<Record<string, string>>((acc, [key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === "object") Object.assign(acc, flatten(value as Record<string, unknown>, path));
    else acc[path] = String(value);
    return acc;
  }, {});
}

const placeholders = (s: string) => (s.match(/\{(\w+)\}/g) ?? []).sort();

describe("translations", () => {
  const enFlat = flatten(en);
  const azFlat = flatten(az);

  it("never uses {{double}} braces, which this app's i18n config does not interpolate", () => {
    const bad = Object.entries({ ...enFlat }).filter(([, v]) => v.includes("{{")).map(([k]) => k);
    const badAz = Object.entries(azFlat).filter(([, v]) => v.includes("{{")).map(([k]) => k);
    expect([...bad, ...badAz]).toEqual([]);
  });

  it("gives every English key an Azerbaijani translation", () => {
    const missing = Object.keys(enFlat).filter((k) => !(k in azFlat));
    expect(missing).toEqual([]);
  });

  it("keeps the same placeholders in both languages", () => {
    const mismatched = Object.keys(enFlat).filter(
      (k) => k in azFlat && placeholders(enFlat[k]).join() !== placeholders(azFlat[k]).join()
    );
    expect(mismatched).toEqual([]);
  });
});
