/**
 * Helpers for masking personally identifiable information (PII) in maDMP records
 * before they are returned as JSON to anonymous (not logged in) callers.
 *
 * Only the contact details of people (emails) are masked. The rest of a public DMP,
 * including the narrative answers, is public content and is left as is. This matches
 * the other download formats (PDF, HTML, etc.) which never display these emails.
 */

// Matches a string that is entirely an email address, capturing the first character
// of the local part and the domain so that they can be preserved.
// The local part allows the characters RFC 5322 permits without quoting (e.g. `o'brien`),
// and the domain allows internationalized (punycode) labels such as `xn--p1ai`.
const EMAIL_REGEX = /^([A-Za-z0-9!#$%&'*+/=?^_`{|}~.-])[A-Za-z0-9!#$%&'*+/=?^_`{|}~.-]*@([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)$/;

/**
 * Mask the string if it is an email address, keeping only the first character
 * of the local part and the domain (e.g. `admin@nsf.gov` -> `a***@nsf.gov`).
 * Any other string, including one that merely contains an email address,
 * is returned unchanged.
 *
 * @param value the string to mask
 * @returns the masked email, or the original string if it is not an email
 */
export function maskEmail(value: string): string {
  return value.replace(EMAIL_REGEX, "$1***@$2");
}

/**
 * Mask a person's email.
 *
 * @param value the value of an `mbox` property
 * @returns the masked value
 */
const maskMbox = (value: unknown): unknown => {
  return typeof value === "string" ? maskEmail(value) : value;
};

/**
 * Mask the identifier(s) of a person when they are an email. DMP Tool uses the
 * person's email as their identifier when they do not have an ORCID. Other
 * identifiers (ORCIDs, internal ids) are returned unchanged.
 *
 * @param value a single `{ identifier, type }` or an array of them
 * @returns the masked value
 */
const maskPersonIdentifiers = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(maskPersonIdentifiers);

  if (value && typeof value === "object" && "identifier" in value) {
    const id = value as { identifier: unknown };
    return { ...id, identifier: maskMbox(id.identifier) };
  }
  return value;
};

// Properties that hold a person's contact details, mapped to the function used
// to mask them. These are masked wherever they appear in the record (contact,
// contributor, dataset creator, etc.). Add new entries here rather than changing maskPII.
const MASK_RULES: Record<string, (value: unknown) => unknown> = {
  mbox: maskMbox,
  contact_id: maskPersonIdentifiers,
  contributor_id: maskPersonIdentifiers,
  creator_id: maskPersonIdentifiers,
};

/**
 * Return a deep copy of the data with the properties listed in MASK_RULES masked.
 * The input is not modified.
 *
 * @param data the data to mask (e.g. an maDMP record)
 * @returns a masked copy of the data
 */
export function maskPII<T>(data: T): T {
  const walk = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(walk);

    if (node && typeof node === "object") {
      return Object.fromEntries(
        Object.entries(node).map(([key, value]) => {
          const rule = MASK_RULES[key];
          return [key, rule ? rule(value) : walk(value)];
        })
      );
    }

    return node;
  };

  return walk(data) as T;
}
