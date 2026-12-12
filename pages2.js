import { supabase, configured, getProfile, ROLE_LABEL, esc, toast, withBusy, options, formatNumber, formatJalali, formatJalaliTime, dbError, createUserViaFunction } from "./core.js";

export const page_classes = (() => {

async function render(root, { profile, supabase: sb }) {
  let openId = null;
  const sid = profile.school_id;

  async function load() {
    const [grades, classes, people, ct, cs] = await Promise.all([
      sb.from("grades").select("id, name, sort_order").order("sort_order"),
      sb.from("classes").select("id, name, subject, schedule_note, grade_id, grades(name)").order("name"),
      sb.from("profiles").select("id, full_name, role").in("role", ["teacher", "student"]).order("full_name"),
      sb.from("class_teachers").select("class_id, teacher_id"),
      sb.from("class_students").select("class_id, student_id"),
    ]);
    const err = [grades, classes, people, ct, cs].find((r) => r.error);
    if (err) { root.innerHTML = `<div class="msg error">${esc(dbError(err.error))}</div>`; return; }

    const teachers = people.data.filter((p) => p.role === "teacher");
    const students = people.data.filter((p) => p.role === "student");
    const name = Object.fromEntries(people.data.map((p) => [p.id, p.full_name || "بدون نام"]));
    const tOf = (cid) => ct.data.filter((r) => r.class_id === cid).map((r) => r.teacher_id);
    const sOf = (cid) => cs.data.filter((r) => r.class_id === cid).map((r) => r.student_id);

    const manage = (c) => {
      const t = tOf(c.id), s = sOf(c.id);
      const chip = (id, kind) => `<span class="chip">${esc(name[id])}<button data-rm="${kind}" data-c="${c.id}" data-u="${id}" aria-label="حذف ${esc(name[id])}">×</button></span>`;
      return `<div class="manage">
        <div><b>معلم‌ها</b><div class="chips">${t.map((id) => chip(id, "t")).join("") || '<span class="sub">معلمی اضافه نشده است.</span>'}</div>
          <form class="form-grid" data-add="t" data-c="${c.id}" style="margin-top:.5rem"><select class="field" name="u">${options(teachers.filter((x) => !t.includes(x.id)), "id", (x) => x.full_name, "افزودن معلم")}</select><button class="btn small">افزودن</button></form></div>
        <div><b>دانش‌آموزان (${formatNumber(s.length)})</b><div class="chips">${s.map((id) => chip(id, "s")).join("") || '<span class="sub">دانش‌آموزی اضافه نشده است.</span>'}</div>
          <form class="form-grid" data-add="s" data-c="${c.id}" style="margin-top:.5rem"><select class="field" name="u">${options(students.filter((x) => !s.includes(x.id)), "id", (x) => x.full_name, "افزودن دانش‌آموز")}</select><button class="btn small">افزودن</button></form></div>
      </div>`;
    };

    root.innerHTML = `
      <h1 class="page-title">کلاس‌ها</h1>
      <section class="card"><h2>پایه‌های تحصیلی</h2><div class="body">
        <div class="chips" style="margin-bottom:.8rem">${grades.data.map((g) => `<span class="chip" style="padding:.1rem .8rem">${esc(g.name)}</span>`).join("") || '<span class="sub">هنوز پایه‌ای تعریف نشده است.</span>'}</div>
        <form class="form-grid" id="gf"><label>نام پایه<input class="field" name="name" placeholder="مثلاً پایهٔ دهم" required></label><button class="btn">افزودن پایه</button></form></div></section>
      <section class="card"><h2>ساخت کلاس</h2><form class="body form-grid" id="cf">
        <label>نام کلاس<input class="field" name="name" required></label>
        <label>درس<input class="field" name="subject"></label>
        <label>پایه<select class="field" name="grade_id">${options(grades.data, "id", (g) => g.name, "بدون پایه")}</select></label>
        <label>برنامهٔ هفتگی<input class="field" name="schedule_note" placeholder="مثلاً شنبه و دوشنبه ۸:۰۰"></label>
        <button class="btn">ساخت کلاس</button></form></section>
      <section class="card"><h2>فهرست کلاس‌ها</h2>${classes.data.length ? `<ul class="list">${classes.data.map((c) => `
        <li style="display:block"><div style="display:flex;justify-content:space-between;gap:.8rem;flex-wrap:wrap;align-items:center">
          <div><b>${esc(c.name)}</b><div class="sub">${esc(c.grades?.name ?? "بدون پایه")} · ${esc(c.subject ?? "—")} · ${esc(c.schedule_note ?? "بدون برنامه")}</div></div>
          <div style="display:flex;gap:.4rem"><button class="btn ghost small" data-open="${c.id}">${openId === c.id ? "بستن" : "معلم و دانش‌آموز"}</button><button class="btn danger small" data-del="${c.id}">حذف</button></div></div>
          ${openId === c.id ? manage(c) : ""}</li>`).join("")}</ul>` : `<p class="empty">هنوز کلاسی ساخته نشده است.</p>`}</section>`;

    root.querySelector("#gf").onsubmit = async (e) => {
      e.preventDefault(); const f = e.target, n = f.name.value.trim();
      if (!n) return toast("نام پایه را وارد کنید.", "error");
      await withBusy(f.querySelector("button"), "در حال افزودن…", async () => {
        const { error } = await sb.from("grades").insert({ school_id: sid, name: n, sort_order: grades.data.length + 1 });
        if (error) return toast(dbError(error), "error"); load();
      });
    };
    root.querySelector("#cf").onsubmit = async (e) => {
      e.preventDefault(); const f = e.target, n = f.name.value.trim();
      if (!n) return toast("نام کلاس را وارد کنید.", "error");
      await withBusy(f.querySelector("button"), "در حال ساخت…", async () => {
        const { error } = await sb.from("classes").insert({ school_id: sid, name: n, subject: f.subject.value.trim() || null, grade_id: f.grade_id.value || null, schedule_note: f.schedule_note.value.trim() || null });
        if (error) return toast(dbError(error), "error"); toast("کلاس ساخته شد."); load();
      });
    };
    root.querySelectorAll("[data-open]").forEach((b) => b.onclick = () => { openId = openId === b.dataset.open ? null : b.dataset.open; load(); });
    root.querySelectorAll("[data-del]").forEach((b) => b.onclick = async () => {
      if (!confirm("کلاس با همهٔ اطلاعیه‌های مرتبط حذف می‌شود. ادامه می‌دهید؟")) return;
      const { error } = await sb.from("classes").delete().eq("id", b.dataset.del);
      if (error) return toast(dbError(error), "error"); toast("کلاس حذف شد."); load();
    });
    root.querySelectorAll("form[data-add]").forEach((f) => f.onsubmit = async (e) => {
      e.preventDefault(); if (!f.u.value) return toast("یک نفر را انتخاب کنید.", "error");
      const isT = f.dataset.add === "t";
      const { error } = await sb.from(isT ? "class_teachers" : "class_students").insert(isT ? { class_id: f.dataset.c, teacher_id: f.u.value } : { class_id: f.dataset.c, student_id: f.u.value });
      if (error) return toast(dbError(error), "error"); load();
    });
    root.querySelectorAll("[data-rm]").forEach((b) => b.onclick = async () => {
      const isT = b.dataset.rm === "t";
      const { error } = await sb.from(isT ? "class_teachers" : "class_students").delete().eq("class_id", b.dataset.c).eq(isT ? "teacher_id" : "student_id", b.dataset.u);
      if (error) return toast(dbError(error), "error"); load();
    });
  }
  await load();
}

return render;
})();

export const page_myclasses = (() => {

async function render(root, { profile, supabase: sb }) {
  const isTeacher = profile.role === "teacher";
  const sel = isTeacher
    ? "id, name, subject, schedule_note, class_students(student:profiles!student_id(id, full_name))"
    : "id, name, subject, schedule_note, class_teachers(teacher:profiles!teacher_id(id, full_name))";
  const { data, error } = await sb.from("classes").select(sel).order("name");
  if (error) { root.innerHTML = `<div class="msg error">${esc(dbError(error))}</div>`; return; }

  const card = (c) => {
    if (isTeacher) {
      const st = (c.class_students ?? []).map((r) => r.student?.full_name).filter(Boolean);
      return `<li style="display:block"><b>${esc(c.name)}</b> <span class="badge">${formatNumber(st.length)} دانش‌آموز</span>
        <div class="sub">${esc(c.subject ?? "—")} · ${esc(c.schedule_note ?? "بدون برنامه")}</div>
        <div class="chips" style="margin-top:.5rem">${st.map((n) => `<span class="chip" style="padding:.1rem .8rem">${esc(n)}</span>`).join("") || '<span class="sub">هنوز دانش‌آموزی ثبت نشده است.</span>'}</div></li>`;
    }
    const t = (c.class_teachers ?? []).map((r) => r.teacher?.full_name).filter(Boolean);
    return `<li><div><b>${esc(c.name)}</b><div class="sub">${esc(c.subject ?? "—")} · ${esc(c.schedule_note ?? "بدون برنامه")}</div></div>
      <span class="badge green">${t.length ? "معلم: " + esc(t.join("، ")) : "معلم تعیین نشده"}</span></li>`;
  };
  root.innerHTML = `<h1 class="page-title">کلاس‌های من</h1><section class="card" style="margin-top:0">${data.length ? `<ul class="list">${data.map(card).join("")}</ul>` : `<p class="empty">${isTeacher ? "هنوز کلاسی به شما اختصاص داده نشده است." : "هنوز در کلاسی ثبت‌نام نشده‌اید."}</p>`}</section>`;
}

return render;
})();

export const page_announcements = (() => {

async function render(root, { profile, supabase: sb }) {
  const canPost = profile.role === "school_admin" || profile.role === "teacher";
  const isAdmin = profile.role === "school_admin";

  async function load() {
    const [news, classes] = await Promise.all([
      sb.from("announcements").select("id, title, body, created_at, class_id, author_id, classes(name), author:profiles!author_id(full_name)").order("created_at", { ascending: false }).limit(50),
      canPost ? sb.from("classes").select("id, name").order("name") : Promise.resolve({ data: [] }),
    ]);
    if (news.error) { root.innerHTML = `<div class="msg error">${esc(dbError(news.error))}</div>`; return; }

    root.innerHTML = `<h1 class="page-title">اطلاعیه‌ها</h1>
      ${canPost ? `<section class="card" style="margin-top:0"><h2>اطلاعیهٔ جدید</h2><form class="body" id="f" style="display:grid;gap:.8rem">
        <label>مخاطب<select class="field" name="class_id">${isAdmin ? '<option value="">کل مدرسه</option>' : '<option value="" disabled selected>انتخاب کلاس</option>'}${options(classes.data, "id", (c) => c.name)}</select></label>
        <label>عنوان<input class="field" name="title" maxlength="120" required></label>
        <label>متن<textarea class="field" name="body" rows="4" required></textarea></label>
        <button class="btn" style="justify-self:start">انتشار اطلاعیه</button></form></section>` : ""}
      <section class="card" ${canPost ? "" : 'style="margin-top:0"'}>${news.data.length ? `<ul class="list">${news.data.map((n) => `
        <li style="display:block"><div style="display:flex;justify-content:space-between;gap:.8rem;flex-wrap:wrap"><b>${esc(n.title)}</b><span class="sub">${formatJalaliTime(n.created_at)}</span></div>
          <p style="margin:.3rem 0">${esc(n.body)}</p>
          <div class="sub"><span class="badge">${n.class_id ? esc(n.classes?.name ?? "کلاس") : "کل مدرسه"}</span> ${n.author?.full_name ? "· " + esc(n.author.full_name) : ""}
            ${canPost && (n.author_id === profile.id || isAdmin) ? `<button class="btn danger small" data-del="${n.id}" style="margin-inline-start:.5rem">حذف</button>` : ""}</div></li>`).join("")}</ul>` : `<p class="empty">اطلاعیه‌ای نیست.</p>`}</section>`;

    const f = root.querySelector("#f");
    if (f) f.onsubmit = async (e) => {
      e.preventDefault();
      const title = f.title.value.trim(), body = f.body.value.trim();
      if (!isAdmin && !f.class_id.value) return toast("کلاس را انتخاب کنید.", "error");
      if (!title || !body) return toast("عنوان و متن را وارد کنید.", "error");
      await withBusy(f.querySelector("button"), "در حال انتشار…", async () => {
        const { error } = await sb.from("announcements").insert({ school_id: profile.school_id, class_id: f.class_id.value || null, author_id: profile.id, title, body });
        if (error) return toast(dbError(error), "error");
        toast("اطلاعیه منتشر شد."); load();
      });
    };
    root.querySelectorAll("[data-del]").forEach((b) => b.onclick = async () => {
      if (!confirm("این اطلاعیه حذف شود؟")) return;
      const { error } = await sb.from("announcements").delete().eq("id", b.dataset.del);
      if (error) return toast(dbError(error), "error"); toast("اطلاعیه حذف شد."); load();
    });
  }
  await load();
}

return render;
})();

export const page_account = (() => {

async function render(root, { profile, supabase: sb }) {
  root.innerHTML = `<h1 class="page-title">حساب من</h1>
    <section class="card" style="margin-top:0"><h2>اطلاعات</h2><form class="body" id="pf" style="display:grid;gap:.8rem;max-width:24rem">
      <label>نقش<input class="field" value="${esc(ROLE_LABEL[profile.role])}" disabled></label>
      <label>ایمیل<input class="field ltr" value="${esc(profile.email)}" disabled></label>
      <label>نام و نام خانوادگی<input class="field" name="full_name" value="${esc(profile.full_name)}" required></label>
      <button class="btn" style="justify-self:start">ذخیرهٔ نام</button></form></section>
    <section class="card"><h2>تغییر رمز عبور</h2><form class="body" id="pw" style="display:grid;gap:.8rem;max-width:24rem">
      <label>رمز جدید<input class="field ltr" type="password" name="p1" autocomplete="new-password" minlength="8" required></label>
      <label>تکرار رمز جدید<input class="field ltr" type="password" name="p2" autocomplete="new-password" required></label>
      <button class="btn" style="justify-self:start">تغییر رمز</button></form></section>`;

  root.querySelector("#pf").onsubmit = async (e) => {
    e.preventDefault(); const f = e.target, n = f.full_name.value.trim();
    if (n.length < 3) return toast("نام را کامل وارد کنید.", "error");
    await withBusy(f.querySelector("button"), "در حال ذخیره…", async () => {
      const { error } = await sb.from("profiles").update({ full_name: n }).eq("id", profile.id);
      if (error) return toast(dbError(error), "error");
      profile.full_name = n; document.getElementById("sideUser").textContent = n; toast("نام ذخیره شد.");
    });
  };
  root.querySelector("#pw").onsubmit = async (e) => {
    e.preventDefault(); const f = e.target;
    if (f.p1.value.length < 8) return toast("رمز عبور باید دست‌کم ۸ نویسه باشد.", "error");
    if (f.p1.value !== f.p2.value) return toast("رمز جدید و تکرار آن یکسان نیست.", "error");
    await withBusy(f.querySelector("button"), "در حال تغییر…", async () => {
      const { error } = await sb.auth.updateUser({ password: f.p1.value });
      if (error) return toast("تغییر رمز انجام نشد. دوباره تلاش کنید.", "error");
      f.reset(); toast("رمز عبور تغییر کرد.");
    });
  };
}

return render;
})();
