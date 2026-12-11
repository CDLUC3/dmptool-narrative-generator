import { describe, expect, it } from "@jest/globals";
import {
  safeNumber,
  safeBoolean,
  pointsToFontSize,
  formatDate,
  getFontFamily,
  escapeHTML,
  sanitizeHTML,
  removeCustomizations,
 } from "../helper.js";

describe("safeNumber", () => {
  it("parses valid numbers", () => {
    expect(safeNumber("42", 0)).toBe(42);
    expect(safeNumber("3.14", 0)).toBeCloseTo(3.14);
  });

  it("returns fallback on invalid numbers", () => {
    expect(safeNumber("abc", 99)).toBe(99);
    expect(safeNumber("", 5)).toBe(5);
    expect(safeNumber("   ", 1)).toBe(1);
  });
});

describe("safeBoolean", () => {
  it("returns true for accepted truthy strings", () => {
    ["1", "on", "true", "yes"].forEach((val) => {
      expect(safeBoolean(val, false)).toBe(true);
      expect(safeBoolean(val.toUpperCase(), false)).toBe(true);
    });
  });

  it("returns false for accepted falsy strings", () => {
    ["0", "off", "false", "no"].forEach((val) => {
      expect(safeBoolean(val, true)).toBe(false);
      expect(safeBoolean(val.toUpperCase(), true)).toBe(false);
    });
  });

  it("returns fallback for unrecognized strings", () => {
    expect(safeBoolean("maybe", true)).toBe(true);
    expect(safeBoolean("unknown", false)).toBe(false);
  });
});

describe("pointsToFontSize", () => {
  it("maps known point sizes to expected pixel values", () => {
    expect(pointsToFontSize(8)).toBe("11px");
    expect(pointsToFontSize(9)).toBe("12px");
    expect(pointsToFontSize(10)).toBe("13px");
    expect(pointsToFontSize(12)).toBe("16px");
    expect(pointsToFontSize(13)).toBe("17px");
    expect(pointsToFontSize(14)).toBe("19px");
  });

  it("returns default size for unknown values", () => {
    expect(pointsToFontSize(0)).toBe("15px");
    expect(pointsToFontSize(-11)).toBe("15px");
  });
});

describe("formatDate", () => {
  it("formats valid ISO date with day included", () => {
    const result = formatDate("2020-01-15T20:21:22Z", true);
    expect(result).toMatch(/January.*2020/); // locale may vary slightly

    // A date without a time will always be assumed to be at 00:00:00 UTC
    const result2 = formatDate("2020-01-15", true);
    expect(result2).toMatch(/January.*2020/); // locale may vary slightly

    const result3 = formatDate("2020-01-15T00:00:00Z", true);
    expect(result3).toMatch(/January.*2020/); // locale may vary slightly
  });

  it("formats valid ISO date without day", () => {
    const result = formatDate("2020-01-15", false);
    expect(result).toMatch(/January.*2020/);
  });

  it("returns 'None specified' for invalid date", () => {
    const result = formatDate("not-a-date");
    expect(result).toBe("None specified");
  });
});

describe("getFontFamily", () => {
  it("returns a default font family for unknown values", () => {
    expect(getFontFamily("unknown")).toBe("Tinos, serif");
    expect(getFontFamily("")).toBe("Tinos, serif");
    expect(getFontFamily("  ")).toBe("Tinos, serif");
  });

  it("returns the correct font family for known values", () => {
    expect(getFontFamily("tinos")).toBe("Tinos, serif");
    expect(getFontFamily("roboto")).toBe("Roboto, sans-serif");
  });
});

describe("escapeHTML", () => {
  it("should escape HTML special characters", () => {
    expect(escapeHTML(`<a href="x">Tom & Jerry's</a>`))
      .toEqual("&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&#39;s&lt;/a&gt;");
  });

  it("should return an empty string for missing values", () => {
    expect(escapeHTML(undefined)).toEqual("");
    expect(escapeHTML(null)).toEqual("");
  });
});

describe("sanitizeHTML", () => {
  it("should keep safe formatting and links", () => {
    const html = `<p><strong>Bold</strong> <a href="https://example.org">link</a> <a href="mailto:a@b.org">email</a></p>`;
    expect(sanitizeHTML(html)).toEqual(html);
  });

  it("should remove scripts and unsafe links", () => {
    expect(sanitizeHTML(`<p>Hi<script>alert(1)</script></p>`)).toEqual("<p>Hi</p>");
    expect(sanitizeHTML(`<a href="javascript:alert(1)">bad</a>`)).toEqual("<a>bad</a>");
  });

  it("should trim surrounding whitespace", () => {
    expect(sanitizeHTML("  <p>Text</p>\n")).toEqual("<p>Text</p>");
  });

  it("should return an empty string for missing values", () => {
    expect(sanitizeHTML(undefined)).toEqual("");
    expect(sanitizeHTML(null)).toEqual("");
  });
});

describe("removeCustomizations", () => {
  const question = (id: number, type: string) => ({ id, type, order: id, text: `Question ${id}` });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const dmp: any = {
    title: "Test Plan",
    narrative: {
      download_url: "https://example.com/narrative",
      template: {
        id: 1,
        title: "Template",
        section: [
          { id: 1, type: "BASE", order: 1, title: "Base section", question: [question(1, "BASE"), question(2, "CUSTOM"), question(3, "BASE")] },
          { id: 2, type: "CUSTOM", order: 2, title: "Custom section", question: [question(4, "CUSTOM")] },
          { id: 3, type: "BASE", order: 3, title: "Base section without questions" },
        ],
      },
    },
  };

  it("should remove the CUSTOM sections and the CUSTOM questions in BASE sections", () => {
    const result = removeCustomizations(dmp);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const sections = (result.narrative?.template as any).section;

    expect(sections.map((s: { id: number }) => s.id)).toEqual([1, 3]);
    expect(sections[0].question.map((q: { id: number }) => q.id)).toEqual([1, 3]);
    expect(sections[1].question).toBeUndefined();
    expect(result.title).toBe("Test Plan");
    expect(result.narrative?.download_url).toBe("https://example.com/narrative");
  });

  it("should not modify the input", () => {
    const original = JSON.parse(JSON.stringify(dmp));
    removeCustomizations(dmp);
    expect(dmp).toEqual(original);
  });

  it("should return the DMP as is when it has no narrative sections", () => {
    const noNarrative = { title: "No narrative" };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect(removeCustomizations(noNarrative as any)).toBe(noNarrative);
  });
});
