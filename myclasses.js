import { esc, toast, dbError, formatNumber } from "./core.js";

export async function page_myclasses(root, { profile, supabase: sb }) {
  const isTeacher = profile.role === "teacher";

  async function load() {
    const sel = isTeacher
      ? "id, name, subject, schedule_note, class_students(student:profiles!student_id(id, full_name))"
      : "id, name, subject, schedule_note, class_teachers(teacher:profiles!teacher_id(id, full_name))";
    const { data, error } = await sb.from("classes").select(sel).order("name");
    if (error) { root.innerHTML = `<div class="msg error">${esc(dbError(error))}</div>`; return; }

    const card = (c) => {
      if (isTeacher) {
        const st = (c.class_students ?? []).map((r) => r.student).filter(Boolean);
        return `<li style="display:block"><b>${esc(c.name)}</b> <span class="badge">${formatNumber(st.length)} دانش‌آموز</span>
          <div class="sub">${esc(c.subject ?? "—")} · ${esc(c.schedule_note ?? "بدون برنامه")}</div>
          <ul class="list" style="margin-top:.6rem">${st.map((s) => `<li style="padding:.5rem 0"><span>${esc(s.full_name || "بدون نام")}</span><button class="btn danger small" data-del="${s.id}" data-name="${esc(s.full_name || "بدون نام")}">حذف حساب</button></li>`).join("") || '<li class="sub">هنوز دانش‌آموزی ثبت نشده است.</li>'}</ul></li>`;
      }
      const t = (c.class_teachers ?? []).map((r) => r.teacher?.full_name).filter(Boolean);
      return `<li><div><b>${esc(c.name)}</b><div class="sub">${esc(c.subject ?? "—")} · ${esc(c.schedule_note ?? "بدون برنامه")}</div></div>
        <span class="badge green">${t.length ? "معلم: " + esc(t.join("، ")) : "معلم تعیین نشده"}</span></li>`;
    };

    root.innerHTML = `<h1 class="page-title">کلاس‌های من</h1><section class="card" style="margin-top:0">${data.length ? `<ul class="list">${data.map(card).join("")}</ul>` : `<p class="empty">${isTeacher ? "هنوز کلاسی به شما اختصاص داده نشده است." : "هنوز در کلاسی ثبت‌نام نشده‌اید."}</p>`}</section>`;

    root.querySelectorAll("[data-del]").forEach((b) => b.onclick = async () => {
      if (!confirm(`حساب «${b.dataset.name}» برای همیشه حذف می‌شود و قابل بازگشت نیست. ادامه می‌دهید؟`)) return;
      const { error: err } = await sb.functions.invoke("admin-create-user", { body: { action: "delete_user", user_id: b.dataset.del } });
      if (err) {
        let msg = "حذف انجام نشد.";
        try { msg = (await err.context.json()).error || msg; } catch (e) { /* ignore */ }
        return toast(msg, "error");
      }
      toast("دانش‌آموز حذف شد.");
      load();
    });
  }
  await load();
}
