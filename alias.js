const ALIAS_BASE = "ensiyehpaseban@gmail.com";

export const normalizeUsername = (v) => String(v || "").trim().toLowerCase();

export const isValidUsername = (v) => /^[a-z0-9._-]{3,20}$/.test(v);

export function loginToEmail(input) {
  const v = normalizeUsername(input);
  if (v.includes("@")) return v;
  const [local, domain] = ALIAS_BASE.split("@");
  return `${local}+${v}@${domain}`;
}
