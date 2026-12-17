import { esc, toast, withBusy, options, formatJalali, dbError, createUserViaFunction, ROLE_LABEL } from "./core.js";
import { normalizeName, nameToEmail } from "./alias.js";

export async function page_users(root, { profile, supabase: sb }) {
  const isSuper = profile.role === "super_admin";
  const creatable = isSuper ? ["school_admin", "teacher", "student"] : ["teacher", "student"];
  let filter = "all";

  async function resetPassword(userId) {
    const password = prompt("رمز جدید را بنویسید (دست‌کم ۸ نویسه):");
    if (password === null) return;
    if (password.length < 8) return toast("رمز عبور باید دست‌کم ۸ نویسه باشد.", "error");
    const { error } = await sb.functions.invoke("admin-create-user", { body: { action: "reset_password", user_id: userId, password } });
    if (error) {
      let msg = "تغییر رمز انجام نشد.";
      try { msg = (await error.context.json()).error || msg; } catch (e) { /* ignore */ }
      return toast(msg, "error");
    }
    toast("رمز جدید ثبت شد. آن را به خود کاربر بدهید.");
  }

  const canDelete = (u) => u.id !== profile.id && ((isSuper && u.role !== "super_admin") || (profile.role === "school_admin" && ["teacher", "student"].includes(u.role)));

  async function deleteUser(userId, name, role) {
    const extra = role === "student" ? "" : " اطلاعیه‌هایی که او منتشر کرده هم پاک می‌شود.";
    if (!confirm(`حساب «${name}» برای همیشه حذف می‌شود و قابل بازگشت نیست.${extra} ادامه می‌دهید؟`)) return;
    const { error } = await sb.functions.invoke("admin-create-user", { body: { action: "delete_user", user_id: userId } });
    if (error) {
      let msg = "حذف انجام نشد.";
      try { msg = (await error.context.json()).error || msg; } catch (e) { /* ignore */ }
      return toast(msg, "error");
    }
    toast("کاربر حذف شد.");
    load();
  }

  async function load() {
    const [users, schools] = await Promise.all([
      sb.from("profiles").select("id, full_name, role, school_id, username, created_at").order("created_at", { ascending: false }),
      sb.from("schools").select("id, name").order("name"),
    ]);
    if (users.error) { root.innerHTML = `<div class="msg error">${esc(dbError(users.error))}</div>`; return; }
    const sName = Object.fromEntries((schools.data ?? []).map((s) => [s.id, s.name]));
    const rows = users.data.filter((u) => filter === "all" || u.role === filter);

    root.innerHTML = `
      <h1 class="page-title">${isSuper ? "کاربران" : "معلمان و دانش‌آموزان"}</h1>
      <section class="card"><h2>ساخت کاربر جدید</h2><form class="body form-grid" id="f" autocomplete="off">
        <label>نقش<select class="field" name="role">${creatable.map((r) => `<option value="${r}">${ROLE_LABEL[r]}</option>`).join("")}</select></label>
        ${isSuper ? `<label>مدرسه<select class="field" name="school_id" required>${options(schools.data ?? [], "id", (s) => s.name, "انتخاب مدرسه")}</select></label>` : ""}
        <label>نام و نام خانوادگی<input class="field" name="full_name" required><span class="hint">کاربر با همین نام وارد می‌شود. اگر دو نفر هم‌نام‌اند، یکی را کمی متمایز بنویسید (مثلاً «علی رضایی ب»).</span></label>
        <label>رمز عبور موقت<span style="display:flex;gap:.4rem"><input class="field ltr" type="text" name="password" minlength="8" required><button type="button" class="btn ghost small" id="gen">رمز تصادفی</button></span><span class="hint">دست‌کم ۸ نویسه. رمز را به خود کاربر بدهید.</span></label>
        <label>ایمیل (اختیاری)<input class="field ltr" type="email" name="email"><span class="hint">فقط برای مدیران که با ایمیل وارد می‌شوند. اگر پر شود، ورود با ایمیل است، نه نام.</span></label>
        <button class="btn">ساخت کاربر</button></form></section>
      <section class="card"><h2>فهرست کاربران</h2>
        <div class="body"><label style="max-width:14rem">نمایش<select class="field" id="flt">
          <option value="all">همه</option>${["school_admin", "teacher", "student"].map((r) => `<option value="${r}" ${filter === r ? "selected" : ""}>${ROLE_LABEL[r]}</option>`).join("")}</select></label></div>
        ${rows.length ? `<ul class="list">${rows.map((u) => `<li><div><b>${esc(u.full_name || "بدون نام")}</b>
          <div class="sub">${esc(sName[u.school_id] ?? "بدون مدرسه")} · عضویت: ${formatJalali(u.created_at)}</div></div>
          <div style="display:flex;gap:.4rem;align-items:center"><span class="badge">${ROLE_LABEL[u.role]}</span>
          ${u.role !== "super_admin" ? `<button class="btn ghost small" data-reset="${u.id}">رمز جدید</button>` : ""}${canDelete(u) ? `<button class="btn danger small" data-del="${u.id}" data-name="${esc(u.full_name || "بدون نام")}" data-role="${u.role}">حذف</button>` : ""}</div></li>`).join("")}</ul>` : `<p class="empty">کاربری پیدا نشد.</p>`}</section>`;

    root.querySelector("#flt").onchange = (e) => { filter = e.target.value; load(); };
    root.querySelectorAll("[data-reset]").forEach((b) => b.onclick = () => resetPassword(b.dataset.reset));
    root.querySelectorAll("[data-del]").forEach((b) => b.onclick = () => deleteUser(b.dataset.del, b.dataset.name, b.dataset.role));
    root.querySelector("#gen").onclick = () => {
      const chars = "abcdefghjkmnpqrstuvwxyz23456789";
      const bytes = crypto.getRandomValues(new Uint8Array(8));
      root.querySelector('[name="password"]').value = [...bytes].map((x) => chars[x % chars.length]).join("");
    };
    root.querySelector("#f").onsubmit = async (e) => {
      e.preventDefault();
      const f = e.target;
      const fullName = f.full_name.value.trim();
      const typedEmail = f.email.value.trim().toLowerCase();
      const payload = {
        role: f.role.value, full_name: fullName,
        email: typedEmail || await nameToEmail(fullName), password: f.password.value,
        school_id: isSuper ? f.school_id.value : undefined,
      };
      if (isSuper && !payload.school_id) return toast("مدرسه را انتخاب کنید.", "error");
      if (normalizeName(fullName).length < 3) return toast("نام و نام خانوادگی را کامل وارد کنید.", "error");
      if (payload.password.length < 8) return toast("رمز عبور باید دست‌کم ۸ نویسه باشد.", "error");
      await withBusy(f.querySelector("button"), "در حال ساخت…", async () => {
        const { error } = await createUserViaFunction(payload);
        if (error) return toast(error.includes("قبلاً") ? "کاربری با همین نام قبلاً ساخته شده است. نام را کمی متمایز بنویسید." : error, "error");
        toast("کاربر ساخته شد. نام و رمز موقت را به خود او بدهید.");
        load();
      });
    };
  }
  await load();
}
