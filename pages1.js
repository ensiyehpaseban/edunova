import { supabase, configured, getProfile, ROLE_LABEL, esc, toast, withBusy, options, formatNumber, formatJalali, formatJalaliTime, dbError, createUserViaFunction } from "./core.js";

export const page_overview = (() => {

const stat = (label, value, green) => `<div class="stat ${green ? "green" : ""}"><b>${formatNumber(value ?? 0)}</b><span>${esc(label)}</span></div>`;
const count = (sb, table, filter) => {
  let q = sb.from(table).select("id", { count: "exact", head: true });
  if (filter) q = q.eq(filter[0], filter[1]);
  return q;
};

async function render(root, { profile, supabase: sb }) {
  const role = profile.role;
  if (role !== "super_admin" && !profile.school_id) {
    root.innerHTML = `<h1 class="page-title">خوش آمدید</h1><div class="card"><div class="body"><b>حساب شما هنوز به مدرسه‌ای وصل نشده است.</b><p>از مدیر مدرسه بخواهید حساب شما را اضافه کند.</p></div></div>`;
    return;
  }

  let html = `<h1 class="page-title">سلام ${esc(profile.full_name)}</h1>`;

  if (role === "super_admin") {
    const [s, a, t, st, c, list] = await Promise.all([
      count(sb, "schools"), count(sb, "profiles", ["role", "school_admin"]), count(sb, "profiles", ["role", "teacher"]),
      count(sb, "profiles", ["role", "student"]), count(sb, "classes"),
      sb.from("schools").select("id, name, city, is_active, created_at").order("created_at", { ascending: false }).limit(5),
    ]);
    html += `<div class="stats">${stat("مدرسه", s.count)}${stat("مدیر مدرسه", a.count, 1)}${stat("معلم", t.count)}${stat("دانش‌آموز", st.count, 1)}${stat("کلاس", c.count)}</div>
      <section class="card"><h2>آخرین مدارس</h2>${list.data?.length ? `<ul class="list">${list.data.map((x) => `<li><div><b>${esc(x.name)}</b><div class="sub">${esc(x.city ?? "—")} · ${formatJalali(x.created_at)}</div></div><span class="badge ${x.is_active ? "green" : "red"}">${x.is_active ? "فعال" : "غیرفعال"}</span></li>`).join("")}</ul>` : `<p class="empty">هنوز مدرسه‌ای ثبت نشده. از بخش «مدارس» اولین مدرسه را بسازید.</p>`}</section>`;
    root.innerHTML = html;
    return;
  }

  if (role === "school_admin") {
    const [t, st, c, code] = await Promise.all([
      count(sb, "profiles", ["role", "teacher"]), count(sb, "profiles", ["role", "student"]), count(sb, "classes"),
      sb.rpc("school_invite_code", { sid: profile.school_id }),
    ]);
    html += `<div class="stats">${stat("معلم", t.count)}${stat("دانش‌آموز", st.count, 1)}${stat("کلاس", c.count)}
      <div class="stat green"><b id="code" class="ltr" style="letter-spacing:.15em;font-size:1.4rem">${esc(code.data ?? "—")}</b><span>کد ثبت‌نام دانش‌آموزان</span></div></div>
      <p><button class="btn ghost small" id="regen">ساخت کد جدید</button> <span class="hint" style="display:inline">با ساخت کد جدید، کد قبلی دیگر کار نمی‌کند.</span></p>`;
    root.innerHTML = html;
    root.querySelector("#regen").onclick = async () => {
      if (!confirm("کد قبلی از کار می‌افتد. ادامه می‌دهید؟")) return;
      const { data, error } = await sb.rpc("regenerate_invite_code", { sid: profile.school_id });
      if (error) return toast(dbError(error), "error");
      root.querySelector("#code").textContent = data; toast("کد جدید ساخته شد.");
    };
    return;
  }

  const [classes, news] = await Promise.all([
    sb.from("classes").select("id, name, subject, schedule_note").order("name"),
    sb.from("announcements").select("id, title, created_at").order("created_at", { ascending: false }).limit(5),
  ]);
  html += `<div class="stats">${stat("کلاس‌های من", classes.data?.length)}${stat("اطلاعیهٔ اخیر", news.data?.length, 1)}</div>
    <section class="card"><h2>کلاس‌ها</h2>${classes.data?.length ? `<ul class="list">${classes.data.map((c) => `<li><div><b>${esc(c.name)}</b><div class="sub">${esc(c.subject ?? "—")} · ${esc(c.schedule_note ?? "بدون برنامه")}</div></div></li>`).join("")}</ul>` : `<p class="empty">${role === "teacher" ? "هنوز کلاسی به شما اختصاص داده نشده است." : "هنوز در کلاسی ثبت‌نام نشده‌اید. به مدیر مدرسه اطلاع دهید."}</p>`}</section>
    <section class="card"><h2>آخرین اطلاعیه‌ها</h2>${news.data?.length ? `<ul class="list">${news.data.map((n) => `<li><span>${esc(n.title)}</span><span class="sub">${formatJalali(n.created_at)}</span></li>`).join("")}</ul>` : `<p class="empty">اطلاعیه‌ای نیست.</p>`}</section>`;
  root.innerHTML = html;
}

return render;
})();

export const page_schools = (() => {

async function render(root, { supabase: sb }) {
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
      } else {
        const next = b.dataset.active !== "true";
        if (!next && !confirm("با غیرفعال‌سازی، ثبت‌نام جدید با کد این مدرسه متوقف می‌شود. ادامه می‌دهید؟")) return;
        const { error } = await sb.from("schools").update({ is_active: next }).eq("id", id);
        if (error) return toast(dbError(error), "error");
        toast(next ? "مدرسه فعال شد." : "مدرسه غیرفعال شد."); load();
      }
    });
  }
  await load();
}

return render;
})();

export const page_users = (() => {

async function render(root, { profile, supabase: sb }) {
  const isSuper = profile.role === "super_admin";
  const creatable = isSuper ? ["school_admin", "teacher", "student"] : ["teacher", "student"];
  let filter = "all";

  async function load() {
    const [users, schools] = await Promise.all([
      sb.from("profiles").select("id, full_name, role, school_id, created_at").order("created_at", { ascending: false }),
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
        <label>نام و نام خانوادگی<input class="field" name="full_name" required></label>
        <label>ایمیل<input class="field ltr" type="email" name="email" required></label>
        <label>رمز عبور موقت<input class="field ltr" type="text" name="password" minlength="8" required><span class="hint">دست‌کم ۸ نویسه. کاربر می‌تواند در «حساب من» آن را عوض کند.</span></label>
        <button class="btn">ساخت کاربر</button></form></section>
      <section class="card"><h2>فهرست کاربران</h2>
        <div class="body"><label style="max-width:14rem">نمایش<select class="field" id="flt">
          <option value="all">همه</option>${["school_admin", "teacher", "student"].map((r) => `<option value="${r}" ${filter === r ? "selected" : ""}>${ROLE_LABEL[r]}</option>`).join("")}</select></label></div>
        ${rows.length ? `<ul class="list">${rows.map((u) => `<li><div><b>${esc(u.full_name || "بدون نام")}</b><div class="sub">${esc(sName[u.school_id] ?? "بدون مدرسه")} · عضویت: ${formatJalali(u.created_at)}</div></div><span class="badge">${ROLE_LABEL[u.role]}</span></li>`).join("")}</ul>` : `<p class="empty">کاربری پیدا نشد.</p>`}</section>`;

    root.querySelector("#flt").onchange = (e) => { filter = e.target.value; load(); };
    root.querySelector("#f").onsubmit = async (e) => {
      e.preventDefault();
      const f = e.target;
      const payload = { role: f.role.value, full_name: f.full_name.value.trim(), email: f.email.value.trim(), password: f.password.value, school_id: isSuper ? f.school_id.value : undefined };
      if (isSuper && !payload.school_id) return toast("مدرسه را انتخاب کنید.", "error");
      if (payload.full_name.length < 3) return toast("نام و نام خانوادگی را کامل وارد کنید.", "error");
      if (payload.password.length < 8) return toast("رمز عبور باید دست‌کم ۸ نویسه باشد.", "error");
      await withBusy(f.querySelector("button"), "در حال ساخت…", async () => {
        const { error } = await createUserViaFunction(payload);
        if (error) return toast(error, "error");
        toast("کاربر ساخته شد. ایمیل و رمز موقت را به خود او بدهید.");
        load();
      });
    };
  }
  await load();
}

return render;
})();
