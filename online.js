import { esc, toast, withBusy, options, formatJalaliTime, dbError } from "./core.js";
import { jalaliPicker, readPicker } from "./jdate.js";

export async function page_online(root, { profile, supabase: sb }) {
  const canCreate = profile.role === "teacher" || profile.role === "school_admin";

  async function load() {
    const [classes, sessions] = await Promise.all([
      canCreate ? sb.from("classes").select("id, name").order("name") : Promise.resolve({ data: [] }),
      sb.from("online_sessions").select("id, title, starts_at, room, author_id, classes(name)").order("starts_at", { ascending: false }).limit(100),
    ]);
    if (classes.error || sessions.error) { root.innerHTML = `<div class="msg error">${esc(dbError(classes.error || sessions.error))}</div>`; return; }

    const card = (s) => `<li><div><b>${esc(s.title)}</b>
      <div class="sub">${esc(s.classes?.name ?? "")} · ${formatJalaliTime(s.starts_at)}</div></div>
      <div><button class="btn small" data-join="${s.room}">ورود به کلاس</button>
      ${canCreate && (s.author_id === profile.id || profile.role === "school_admin") ? `<button class="btn danger small" data-del="${s.id}">حذف</button>` : ""}</div></li>`;

    root.innerHTML = `<h1 class="page-title">کلاس آنلاین</h1>
      <div class="msg ok" style="margin-bottom:1rem">کلاس در یک تب جدید باز می‌شود. لینک هر جلسه فقط برای اعضای همان کلاس نمایش داده می‌شود، ولی هر کسی که لینک را داشته باشد می‌تواند وارد شود؛ آن را در جای عمومی نگذارید. ضبط جلسه فعلاً فعال نیست.</div>
      ${canCreate ? `<section class="card" style="margin-top:0"><h2>جلسهٔ جدید</h2><form class="body form-grid" id="f">
        <label>عنوان جلسه<input class="field" name="title" required></label>
        <label>کلاس<select class="field" name="class_id" required>${options(classes.data, "id", (c) => c.name, "انتخاب کلاس")}</select></label>
        <div style="grid-column:1/-1"><label>زمان شروع (تاریخ شمسی)</label>${jalaliPicker("s", new Date())}</div>
        <button class="btn">ساخت جلسه</button></form></section>` : ""}
      <section class="card" ${canCreate ? "" : 'style="margin-top:0"'}><h2>جلسه‌ها</h2>${sessions.data.length ? `<ul class="list">${sessions.data.map(card).join("")}</ul>` : '<p class="empty">جلسه‌ای ثبت نشده است.</p>'}</section>`;

    const f = root.querySelector("#f");
    if (f) f.onsubmit = async (e) => {
      e.preventDefault();
      const title = f.title.value.trim();
      const start = readPicker(f, "s");
      if (!title) return toast("عنوان جلسه را بنویسید.", "error");
      if (!f.class_id.value) return toast("کلاس را انتخاب کنید.", "error");
      if (!start) return toast("تاریخ وارد شده معتبر نیست.", "error");
      await withBusy(f.querySelector("button.btn:last-of-type"), "در حال ساخت…", async () => {
        const { error } = await sb.from("online_sessions").insert({ school_id: profile.school_id, class_id: f.class_id.value, author_id: profile.id, title, starts_at: start.toISOString() });
        if (error) return toast(dbError(error), "error");
        toast("جلسه ساخته شد.");
        load();
      });
    };
    root.querySelectorAll("[data-join]").forEach((b) => b.onclick = () => {
      const name = encodeURIComponent(JSON.stringify(profile.full_name || "کاربر"));
      window.open(`https://meet.jit.si/edunova-${b.dataset.join}#userInfo.displayName=${name}`, "_blank", "noopener");
    });
    root.querySelectorAll("[data-del]").forEach((b) => b.onclick = async () => {
      if (!confirm("این جلسه حذف شود؟")) return;
      const { error } = await sb.from("online_sessions").delete().eq("id", b.dataset.del);
      if (error) return toast(dbError(error), "error");
      load();
    });
  }
  await load();
}
