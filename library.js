import { esc, toast, withBusy, options, formatNumber, formatJalali, dbError } from "./core.js";

const KIND = { book: "کتاب درسی", note: "جزوه", exam: "نمونه سؤال و آزمون", other: "سایر" };
const EXT = ["pdf", "doc", "docx", "ppt", "pptx", "xls", "xlsx", "png", "jpg", "jpeg", "txt"];
const MAX = 20 * 1024 * 1024;

const sizeText = (n) => (n >= 1048576 ? `${formatNumber(Math.round(n / 104857.6) / 10)} مگابایت` : `${formatNumber(Math.max(1, Math.round(n / 1024)))} کیلوبایت`);

export async function page_library(root, { profile, supabase: sb }) {
  const canManage = profile.role === "teacher" || profile.role === "school_admin";
  const filters = { subject: "", kind: "", q: "" };

  async function load() {
    const [grades, files] = await Promise.all([
      sb.from("grades").select("id, name, sort_order").order("sort_order"),
      sb.from("library_files").select("*").order("created_at", { ascending: false }).limit(300),
    ]);
    if (grades.error || files.error) { root.innerHTML = `<div class="msg error">${esc(dbError(grades.error || files.error))}</div>`; return; }
    const gName = Object.fromEntries(grades.data.map((g) => [g.id, g.name]));
    const subjects = [...new Set(files.data.map((x) => x.subject))].sort();
    const rows = files.data.filter((x) =>
      (!filters.subject || x.subject === filters.subject) &&
      (!filters.kind || x.kind === filters.kind) &&
      (!filters.q || x.title.includes(filters.q)));

    const card = (x) => `<li style="display:block"><div style="display:flex;justify-content:space-between;gap:.8rem;flex-wrap:wrap">
      <div><b>${esc(x.title)}</b>
        <div class="chips" style="margin:.3rem 0">
          <span class="badge">${KIND[x.kind]}</span><span class="badge">${esc(x.subject)}</span>
          ${x.grade_id && gName[x.grade_id] ? `<span class="badge">${esc(gName[x.grade_id])}</span>` : ""}
          ${x.chapter ? `<span class="badge">${esc(x.chapter)}</span>` : ""}
          ${canManage && !x.for_students ? '<span class="badge red">مخفی از دانش‌آموزان</span>' : ""}</div>
        ${x.description ? `<div class="sub">${esc(x.description)}</div>` : ""}
        <div class="sub">${esc(x.file_name)} · ${sizeText(Number(x.size_bytes))} · ${formatJalali(x.created_at)}</div></div>
      <div style="display:flex;gap:.4rem;flex-wrap:wrap;align-items:flex-start">
        <button class="btn small" data-open="${x.id}">مشاهده / دانلود</button>
        ${canManage && (x.author_id === profile.id || profile.role === "school_admin") ? `<button class="btn ghost small" data-vis="${x.id}" data-on="${x.for_students}">${x.for_students ? "پنهان از دانش‌آموزان" : "نمایش برای دانش‌آموزان"}</button><button class="btn danger small" data-del="${x.id}">حذف</button>` : ""}
      </div></div></li>`;

    root.innerHTML = `<h1 class="page-title">کتابخانه</h1>
      ${canManage ? `<section class="card" style="margin-top:0"><h2>بارگذاری فایل</h2><form class="body form-grid" id="f">
        <label>عنوان<input class="field" name="title" required></label>
        <label>درس<input class="field" name="subject" required></label>
        <label>پایه<select class="field" name="grade_id">${options(grades.data, "id", (g) => g.name, "بدون پایه")}</select></label>
        <label>فصل (اختیاری)<input class="field" name="chapter"></label>
        <label>نوع فایل<select class="field" name="kind">${Object.entries(KIND).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></label>
        <label>فایل<input class="field" type="file" name="file" required><span class="hint">PDF، Word، PowerPoint، Excel، تصویر یا متن؛ حداکثر ۲۰ مگابایت.</span></label>
        <label style="grid-column:1/-1">توضیح (اختیاری)<textarea class="field" name="description"></textarea></label>
        <label class="check" style="grid-column:1/-1"><input type="checkbox" name="for_students" checked> برای دانش‌آموزان قابل‌مشاهده باشد</label>
        <button class="btn">بارگذاری</button></form></section>` : ""}
      <section class="card" ${canManage ? "" : 'style="margin-top:0"'}><h2>فایل‌ها (${formatNumber(rows.length)})</h2>
        <div class="body form-grid">
          <label>درس<select class="field" id="fs">${options(subjects.map((s) => ({ v: s })), "v", (x) => x.v, "همه")}</select></label>
          <label>نوع<select class="field" id="fk"><option value="">همه</option>${Object.entries(KIND).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></label>
          <label>جست‌وجو در عنوان<input class="field" id="fq"></label>
        </div>
        ${rows.length ? `<ul class="list">${rows.map(card).join("")}</ul>` : '<p class="empty">فایلی پیدا نشد.</p>'}</section>`;

    root.querySelector("#fs").value = filters.subject;
    root.querySelector("#fk").value = filters.kind;
    root.querySelector("#fq").value = filters.q;
    root.querySelector("#fs").onchange = (e) => { filters.subject = e.target.value; load(); };
    root.querySelector("#fk").onchange = (e) => { filters.kind = e.target.value; load(); };
    root.querySelector("#fq").onchange = (e) => { filters.q = e.target.value.trim(); load(); };

    const f = root.querySelector("#f");
    if (f) f.onsubmit = async (e) => {
      e.preventDefault();
      const file = f.file.files[0];
      if (!file) return toast("یک فایل انتخاب کنید.", "error");
      const ext = (file.name.split(".").pop() || "").toLowerCase();
      if (!EXT.includes(ext)) return toast("این نوع فایل مجاز نیست.", "error");
      if (file.size > MAX) return toast("حجم فایل بیشتر از ۲۰ مگابایت است.", "error");
      if (!f.title.value.trim() || !f.subject.value.trim()) return toast("عنوان و درس را بنویسید.", "error");
      await withBusy(f.querySelector("button.btn:last-of-type"), "در حال بارگذاری…", async () => {
        const path = `${profile.school_id}/${crypto.randomUUID()}.${ext}`;
        const up = await sb.storage.from("library").upload(path, file, { contentType: file.type || undefined });
        if (up.error) return toast("بارگذاری فایل انجام نشد. دوباره تلاش کنید.", "error");
        const { error } = await sb.from("library_files").insert({
          school_id: profile.school_id, author_id: profile.id, grade_id: f.grade_id.value || null,
          subject: f.subject.value.trim(), chapter: f.chapter.value.trim() || null, kind: f.kind.value,
          title: f.title.value.trim(), description: f.description.value.trim() || null,
          file_path: path, file_name: file.name, size_bytes: file.size, for_students: f.for_students.checked,
        });
        if (error) { await sb.storage.from("library").remove([path]); return toast(dbError(error), "error"); }
        toast("فایل بارگذاری شد.");
        load();
      });
    };

    const find = (id) => files.data.find((x) => x.id === id);
    root.querySelectorAll("[data-open]").forEach((b) => b.onclick = async () => {
      const w = window.open("", "_blank");
      const { data, error } = await sb.storage.from("library").createSignedUrl(find(b.dataset.open).file_path, 600);
      if (error || !data) { if (w) w.close(); return toast("باز کردن فایل انجام نشد.", "error"); }
      if (w) w.location = data.signedUrl; else location.href = data.signedUrl;
    });
    root.querySelectorAll("[data-vis]").forEach((b) => b.onclick = async () => {
      const { error } = await sb.from("library_files").update({ for_students: b.dataset.on !== "true" }).eq("id", b.dataset.vis);
      if (error) return toast(dbError(error), "error");
      load();
    });
    root.querySelectorAll("[data-del]").forEach((b) => b.onclick = async () => {
      if (!confirm("این فایل برای همیشه حذف شود؟")) return;
      const x = find(b.dataset.del);
      const { error } = await sb.from("library_files").delete().eq("id", x.id);
      if (error) return toast(dbError(error), "error");
      await sb.storage.from("library").remove([x.file_path]);
      toast("فایل حذف شد.");
      load();
    });
  }
  await load();
}
