const ALIAS_BASE = "edunova092@gmail.com";

export const normalizeUsername = (v) => String(v || "").trim().toLowerCase();

export const isValidUsername = (v) => /^[a-z0-9._-]{3,20}$/.test(v);

export function loginToEmail(input) {
  const v = normalizeUsername(input);
  if (v.includes("@")) return v;
  const [local, domain] = ALIAS_BASE.split("@");
  return `${local}+${v}@${domain}`;
}

const FA = "۰۱۲۳۴۵۶۷۸۹";
const AR = "٠١٢٣٤٥٦٧٨٩";

export function normalizeName(v) {
  return String(v || "")
    .replace(/[\u200c\u200b\u0640]/g, " ")
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[۰-۹]/g, (d) => FA.indexOf(d))
    .replace(/[٠-٩]/g, (d) => AR.indexOf(d))
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export async function nameToEmail(input) {
  const raw = String(input || "").trim();
  if (raw.includes("@")) return raw.toLowerCase();
  const data = new TextEncoder().encode(normalizeName(raw));
  const digest = await crypto.subtle.digest("SHA-256", data);
  const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 20);
  const [local, domain] = ALIAS_BASE.split("@");
  return `${local}+n${hex}@${domain}`;
}
