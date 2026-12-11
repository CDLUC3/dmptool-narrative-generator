import { describe, expect, it } from "@jest/globals";
import { maskEmail, maskPII } from "../mask.js";

describe("maskEmail", () => {
  it("should keep the first character of the local part and the domain", () => {
    expect(maskEmail("admin@nsf.gov")).toBe("a***@nsf.gov");
    expect(maskEmail("jane.doe+dmp@sub.example.org")).toBe("j***@sub.example.org");
  });

  it("should mask valid emails with subdomains and unusual characters", () => {
    [
      ["bob.smith_123@sub-domain.example.com", "b***@sub-domain.example.com"],
      ["first-last@dept.example.co.uk", "f***@dept.example.co.uk"],
      ["user%dept@example.com", "u***@example.com"],
      ["o'brien@example.com", "o***@example.com"],
      ["!#$&*/=?^`{|}~@example.com", "!***@example.com"],
      ["1234567@example.io", "1***@example.io"],
      ["x@example.museum", "x***@example.museum"],
      ["UPPER.Case@Example.COM", "U***@Example.COM"],
      ["a@b.co", "a***@b.co"],
      ["user@xn--80ak6aa92e.xn--p1ai", "u***@xn--80ak6aa92e.xn--p1ai"],
    ].forEach(([email, masked]) => expect(maskEmail(email)).toBe(masked));
  });

  it("should only mask a string that is entirely an email address", () => {
    [
      "<p>Contact bob@example.com</p>",
      "mailto:bob@example.com",
      " bob@example.com",
    ].forEach((value) => expect(maskEmail(value)).toBe(value));
  });

  it("should leave non-email strings unchanged", () => {
    [
      "",
      "https://orcid.org/0000-0002-1825-0097",
      "https://ror.org/021nxhr62",
      "https://doi.org/10.48321/D12ec02093",
      "exampleapp-dev.projects.32.dmp.38.members.38",
      "not an @ email",
      "user@localhost",
      "@example.com",
      "user@",
      "user@@example.com",
    ].forEach((value) => expect(maskEmail(value)).toBe(value));
  });
});

describe("maskPII", () => {
  const dmp = {
    title: "NSF Admin Project 4",
    contact: {
      name: "NSF Admin",
      mbox: "admin@nsf.gov",
      contact_id: [{ identifier: "admin@nsf.gov", type: "other" }],
      affiliation: [{ affiliation_id: { identifier: "https://ror.org/021test123", type: "ror" } }],
    },
    contributor: [
      {
        name: "NSF Admin",
        mbox: "admin@nsf.gov",
        contributor_id: [{ identifier: "https://orcid.org/0000-0000-0000-0001", type: "orcid" }],
      },
      {
        name: "Contributor With Email Id",
        contributor_id: { identifier: "contrib@example.com", type: "other" },
      },
      {
        name: "Contributor With Internal Id",
        contributor_id: [{ identifier: "exampleapp-dev.projects.32.dmp.38.members.38", type: "other" }],
      },
    ],
    dataset: [{ creator: [{ name: "Creator", mbox: "creator@example.com" }] }],
    narrative: {
      template: {
        section: [{
          question: [
            { answer: { json: { type: "email", answer: "someone@example.edu" } } },
            { answer: { json: { type: "textArea", answer: "<p>Email me at me@uni.edu</p>" } } },
            { answer: { json: { type: "number", answer: 42 } } },
          ],
        }],
      },
    },
    featured: "no",
    registered: null,
  };

  it("should mask the emails of people", () => {
    const masked = maskPII(dmp);

    expect(masked.contact.mbox).toBe("a***@nsf.gov");
    expect(masked.contact.contact_id[0]).toEqual({ identifier: "a***@nsf.gov", type: "other" });
    expect(masked.contributor[0].mbox).toBe("a***@nsf.gov");
    expect(masked.contributor[1].contributor_id).toEqual({ identifier: "c***@example.com", type: "other" });
    expect(masked.dataset[0].creator[0].mbox).toBe("c***@example.com");
  });

  it("should leave non-email identifiers that are not emails untouched", () => {
    const masked = maskPII(dmp);

    expect(masked.contributor[0].contributor_id).toEqual(dmp.contributor[0].contributor_id);
    expect(masked.contributor[2].contributor_id).toEqual(dmp.contributor[2].contributor_id);
  });

  it("should leave the narrative answers and other content untouched", () => {
    const masked = maskPII(dmp);

    expect(masked.narrative).toEqual(dmp.narrative);
    expect(masked.title).toBe(dmp.title);
    expect(masked.contact.name).toBe("NSF Admin");
    expect(masked.contact.affiliation).toEqual(dmp.contact.affiliation);
    expect(masked.featured).toBe("no");
    expect(masked.registered).toBeNull();
  });

  it("should not modify the input", () => {
    const original = JSON.parse(JSON.stringify(dmp));
    maskPII(dmp);
    expect(dmp).toEqual(original);
  });

  it("should leave unexpected values in masked properties untouched", () => {
    const data = {
      contact: { mbox: null, contact_id: "admin@nsf.gov" },
      contributor: [
        { mbox: 123, contributor_id: null },
        { contributor_id: [{ type: "other" }, "admin@nsf.gov"] },
        { contributor_id: { identifier: 42, type: "other" } },
      ],
    };

    expect(maskPII(data)).toEqual(data);
  });

  it("should handle primitive and empty input", () => {
    expect(maskPII(undefined)).toBeUndefined();
    expect(maskPII(null)).toBeNull();
    // Only properties listed in the masking rules are masked
    expect(maskPII("x@y.com")).toBe("x@y.com");
    expect(maskPII([])).toEqual([]);
  });
});
