import { esc, toast, withBusy, formatJalali, dbError } from "./core.js";

export async function page_schools(root, { supabase: sb }) {
  async function load() {
    const { data, error } = await sb.from("schools").select("id, name, city, is_active, created_at").order("created_at", { ascending: false });
    if (error) { root.innerHTML = `<div class="msg error">${esc(dbError(error))}</div>`; return; }
    root.innerHTML = `
      <h1 class="page-title">مدارس</h1>
      <section class="card"><h2>ساخت مدرسهٔ جدید</h2><form class="body form-grid" id="f">
        <label>نام مدرسه<input class="field" name="name" required></label>
        <label>شهر<input class="field" name="city"></label>
        <button class="btn">ساخت مدرسه</button></form></section>
      <section class="card"><h2>مدارس ثبت‌شده</h2>${data.length ? `<ul class="list">${data.map((s) => `
        <li><div><b>${esc(s.name)}</b> <span class="badge ${s.is_active ? "green" : "red"}">${s.is_active ? "فعال" : "غیرفعال"}</span>
          <div class="sub">${esc(s.city ?? "—")} · ${formatJalali(s.created_at)} · کد ثبت‌نام: <b class="ltr" data-code="${s.id}">—</b></div></div>
          <div style="display:flex;gap:.4rem;flex-wrap:wrap">
            <button class="btn ghost small" data-act="code" data-id="${s.id}">نمایش کد</button>
            <button class="btn ghost small" data-act="toggle" data-id="${s.id}" data-active="${s.is_active}">${s.is_active ? "غیرفعال‌سازی" : "فعال‌سازی"}</button>
            <button class="btn danger small" data-act="delete" data-id="${s.id}" data-name="${esc(s.name)}">حذف مدرسه</button>
          </div></li>`).join("")}</ul>` : `<p class="empty">هنوز مدرسه‌ای ثبت نشده است.</p>`}</section>`;

    root.querySelector("#f").onsubmit = async (e) => {
      e.preventDefault();
      const f = e.target, name = f.name.value.trim();
      if (name.length < 3) return toast("نام مدرسه را کامل وارد کنید.", "error");
      const slug = "s-" + crypto.randomUUID().slice(0, 8);
      await withBusy(f.querySelector("button"), "در حال ساخت…", async () => {
        const { error } = await sb.from("schools").insert({ name, city: f.city.value.trim() || null, slug });
        if (error) return toast(dbError(error), "error");
        toast("مدرسه ساخته شد. حالا از بخش «کاربران» مدیر مدرسه را بسازید.");
        load();
      });
    };
    root.querySelectorAll("[data-act]").forEach((b) => b.onclick = async () => {
      const id = b.dataset.id;
      if (b.dataset.act === "code") {
        const { data, error } = await sb.rpc("school_invite_code", { sid: id });
        if (error) return toast(dbError(error), "error");
        root.querySelector(`[data-code="${id}"]`).textContent = data;
      } else if (b.dataset.act === "toggle") {
        const next = b.dataset.active !== "true";
        if (!next && !confirm("با غیرفعال‌سازی، ثبت‌نام جدید با کد این مدرسه متوقف می‌شود. ادامه می‌دهید؟")) return;
        const { error } = await sb.from("schools").update({ is_active: next }).eq("id", id);
        if (error) return toast(dbError(error), "error");
        toast(next ? "مدرسه فعال شد." : "مدرسه غیرفعال شد."); load();
      } else {
        const name = b.dataset.name;
        const typed = prompt(`با این کار مدرسهٔ «${name}» و همهٔ کلاس‌ها، اطلاعیه‌ها و حساب مدیر، معلم‌ها و دانش‌آموزان آن برای همیشه پاک می‌شود و برگشت ندارد.\n\nبرای تأیید، نام مدرسه را دقیقاً بنویسید:`);
        if (typed === null) return;
        if (typed.trim() !== name) return toast("نام درست نوشته نشد؛ چیزی حذف نشد.", "error");
        const { error } = await sb.rpc("delete_school", { sid: id });
        if (error) return toast(dbError(error), "error");
        toast("مدرسه و همهٔ اطلاعاتش حذف شد.");
        load();
      }
    });
  }
  await load();
}
