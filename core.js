import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

export const SUPABASE_URL = "https://tdsuuhvpexwqckrtqxsd.supabase.co";
export const SUPABASE_ANON_KEY = "sb_publishable_k_Eh8wNNr-8yg_sj7RHHfQ_NWk3jN1A";

export const configured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
export const supabase = configured ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

export const ROLE_LABEL = {
  super_admin: "مدیر کل سامانه", school_admin: "مدیر مدرسه", teacher: "معلم", student: "دانش‌آموز",
};

export function authError(message = "") {
  const m = message.toLowerCase();
  if (m.includes("invalid login")) return "ایمیل یا رمز عبور درست نیست.";
  if (m.includes("already registered")) return "با این ایمیل قبلاً ثبت‌نام شده است. وارد شوید.";
  if (m.includes("email not confirmed")) return "ایمیل شما هنوز تأیید نشده است. صندوق ایمیل را بررسی کنید.";
  if (m.includes("rate limit")) return "تعداد تلاش‌ها زیاد بود. چند دقیقه بعد دوباره امتحان کنید.";
  if (m.includes("fetch") || m.includes("network")) return "اتصال به سرور برقرار نشد. اینترنت خود را بررسی کنید.";
  return "خطایی رخ داد. دوباره تلاش کنید.";
}

export function dbError(err) {
  if (!err) return "";
  const m = (err.message || "").toLowerCase();
  if (err.code === "42501" || m.includes("row-level security") || m.includes("permission denied")) return "شما اجازهٔ انجام این کار را ندارید.";
  if (err.code === "23505") return "این مورد قبلاً ثبت شده است.";
  if (err.code === "23503") return "این مورد به بخش دیگری وابسته است.";
  if (m.includes("fetch") || m.includes("network")) return "اتصال به سرور برقرار نشد.";
  return "عملیات انجام نشد. دوباره تلاش کنید.";
}

export async function getProfile() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from("profiles").select("id, role, school_id, full_name").eq("id", user.id).single();
  return data ? { ...data, email: user.email } : null;
}

export async function createUserViaFunction(payload) {
  const { data, error } = await supabase.functions.invoke("admin-create-user", { body: payload });
  if (error) {
    let msg = "ساخت کاربر انجام نشد.";
    try { msg = (await error.context.json()).error || msg; } catch { /* ignore */ }
    return { error: msg };
  }
  return { data };
}
const D = "۰۱۲۳۴۵۶۷۸۹";
export const toFa = (v) => String(v).replace(/\d/g, (d) => D[d]);
export const formatNumber = (n) => new Intl.NumberFormat("fa-IR").format(n);
export const formatJalali = (d) =>
  new Intl.DateTimeFormat("fa-IR-u-ca-persian", { day: "numeric", month: "long", year: "numeric" }).format(new Date(d));
export const formatJalaliTime = (d) =>
  new Intl.DateTimeFormat("fa-IR-u-ca-persian", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }).format(new Date(d));

export function esc(v) {
  return String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

let toastTimer;
export function toast(text, type = "ok") {
  document.querySelector(".toast")?.remove();
  const t = document.createElement("div");
  t.className = `toast msg ${type}`;
  t.setAttribute("role", type === "error" ? "alert" : "status");
  t.textContent = text;
  document.body.append(t);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.remove(), 4500);
}

export async function withBusy(btn, label, fn) {
  const old = btn.textContent;
  btn.disabled = true; btn.textContent = label;
  try { return await fn(); } finally { btn.disabled = false; btn.textContent = old; }
}

export const options = (items, valueKey, labelFn, placeholder) =>
  (placeholder ? `<option value="">${esc(placeholder)}</option>` : "") +
  items.map((i) => `<option value="${esc(i[valueKey])}">${esc(labelFn(i))}</option>`).join("");
