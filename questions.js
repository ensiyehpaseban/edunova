import { esc, toast, withBusy, options, formatNumber, toFa, dbError } from "./core.js";

const KIND = { term1: "نوبت اول", term2: "نوبت دوم", continuous: "مستمر", practice: "تمرین و نمونه" };
const TYPE = { mcq: "چهارگزینه‌ای", essay: "تشریحی" };

export async function page_questions(root, { profile, supabase: sb }) {
  const isAdmin = profile.role === "school_admin";
  const filters = { subject: "", q_type: "", exam_kind: "" };

  async function load() {
    const [grades, qs] = await Promise.all([
      sb.from("grades").select("id, name, sort_order").order("sort_order"),
      sb.from("questions").select("*").order("created_at", { ascending: false }).limit(300),
    ]);
    if (grades.error || qs.error) { root.innerHTML = `<div class="msg error">${esc(dbError(grades.error || qs.error))}</div>`; return; }
    const gName = Object.fromEntries(grades.data.map((g) => [g.id, g.name]));
    const subjects = [...new Set(qs.data.map((q) => q.subject))].sort();
    const rows = qs.data.filter((q) =>
      (!filters.subject || q.subject === filters.subject) &&
      (!filters.q_type || q.q_type === filters.q_type) &&
      (!filters.exam_kind || q.exam_kind === filters.exam_kind));

    const card = (q) => {
      const opts = q.q_type === "mcq"
        ? [1, 2, 3, 4].map((i) => `<div class="q-opt ${q.correct_option === i ? "right" : ""}"><span>${toFa(i)}.</span><span>${esc(q["option_" + i])}</span>${q.correct_option === i ? '<span class="badge green">پاسخ صحیح</span>' : ""}</div>`).join("")
        : "";
      const canEdit = isAdmin || q.author_id === profile.id;
      return `<li style="display:block">
        <div class="chips" style="margin-bottom:.5rem">
          <span class="badge">${esc(q.subject)}</span>
          ${q.grade_id && gName[q.grade_id] ? `<span class="badge">${esc(gName[q.grade_id])}</span>` : ""}
          ${q.chapter ? `<span class="badge">${esc(q.chapter)}</span>` : ""}
          <span class="badge">${KIND[q.exam_kind]}</span>
          <span class="badge">${TYPE[q.q_type]}</span>
          <span class="badge">نمره: ${formatNumber(Number(q.score))}</span>
          ${q.show_to_students ? '<span class="badge green">نمایش برای دانش‌آموزان</span>' : ""}
        </div>
        <p style="margin:.3rem 0;white-space:pre-wrap">${esc(q.body)}</p>
        ${opts}
        ${q.answer_text ? `<div class="sub" style="margin-top:.5rem;white-space:pre-wrap"><b>پاسخ:</b> ${esc(q.answer_text)}</div>` : ""}
        ${canEdit ? `<div style="display:flex;gap:.4rem;margin-top:.7rem">
          <button class="btn ghost small" data-share="${q.id}" data-on="${q.show_to_students}">${q.show_to_students ? "پنهان از دانش‌آموزان" : "نمایش برای دانش‌آموزان"}</button>
          <button class="btn danger small" data-del="${q.id}">حذف</button></div>` : ""}
      </li>`;
    };

    root.innerHTML = `
      <h1 class="page-title">بانک سؤال</h1>
      <section class="card"><h2>سؤال جدید</h2><form class="body form-grid" id="f">
        <label>درس<input class="field" name="subject" required></label>
        <label>پایه<select class="field" name="grade_id">${options(grades.data, "id", (g) => g.name, "بدون پایه")}</select></label>
        <label>فصل یا مبحث<input class="field" name="chapter"></label>
        <label>نوع آزمون<select class="field" name="exam_kind">${Object.entries(KIND).map(([k, v]) => `<option value="${k}" ${k === "practice" ? "selected" : ""}>${v}</option>`).join("")}</select></label>
        <label>نوع سؤال<select class="field" name="q_type"><option value="mcq">چهارگزینه‌ای</option><option value="essay">تشریحی</option></select></label>
        <label>نمره<input class="field ltr" name="score" type="number" step="0.25" min="0.25" value="1"></label>
        <label style="grid-column:1/-1">متن سؤال<textarea class="field" name="body" required></textarea></label>
        <div id="mcq" style="grid-column:1/-1;display:grid;gap:.8rem;grid-template-columns:repeat(auto-fit,minmax(240px,1fr))">
          <label>گزینهٔ ۱<input class="field" name="option_1"></label>
          <label>گزینهٔ ۲<input class="field" name="option_2"></label>
          <label>گزینهٔ ۳<input class="field" name="option_3"></label>
          <label>گزینهٔ ۴<input class="field" name="option_4"></label>
          <label>گزینهٔ صحیح<select class="field" name="correct_option"><option value="">انتخاب کنید</option><option value="1">گزینهٔ ۱</option><option value="2">گزینهٔ ۲</option><option value="3">گزینهٔ ۳</option><option value="4">گزینهٔ ۴</option></select></label>
        </div>
        <label style="grid-column:1/-1">پاسخ تشریحی (اختیاری)<textarea class="field" name="answer_text"></textarea></label>
        <label class="check" style="grid-column:1/-1"><input type="checkbox" name="show_to_students"> نمایش برای دانش‌آموزان (به‌عنوان نمونه سؤال همراه با پاسخ)</label>
        <button class="btn">ثبت سؤال</button></form></section>
      <section class="card"><h2>سؤال‌های ثبت‌شده (${formatNumber(rows.length)})</h2>
        <div class="body form-grid">
          <label>درس<select class="field" id="fs">${options(subjects.map((s) => ({ v: s })), "v", (x) => x.v, "همه")}</select></label>
          <label>نوع سؤال<select class="field" id="ft"><option value="">همه</option><option value="mcq">چهارگزینه‌ای</option><option value="essay">تشریحی</option></select></label>
          <label>نوع آزمون<select class="field" id="fk"><option value="">همه</option>${Object.entries(KIND).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></label>
        </div>
        ${rows.length ? `<ul class="list">${rows.map(card).join("")}</ul>` : `<p class="empty">سؤالی پیدا نشد.</p>`}</section>`;

    root.querySelector("#fs").value = filters.subject;
    root.querySelector("#ft").value = filters.q_type;
    root.querySelector("#fk").value = filters.exam_kind;
    root.querySelector("#fs").onchange = (e) => { filters.subject = e.target.value; load(); };
    root.querySelector("#ft").onchange = (e) => { filters.q_type = e.target.value; load(); };
    root.querySelector("#fk").onchange = (e) => { filters.exam_kind = e.target.value; load(); };

    const f = root.querySelector("#f"), mcq = root.querySelector("#mcq");
    f.q_type.onchange = () => { mcq.style.display = f.q_type.value === "mcq" ? "grid" : "none"; };

    f.onsubmit = async (e) => {
      e.preventDefault();
      const isMcq = f.q_type.value === "mcq";
      const score = Number(f.score.value);
      const row = {
        school_id: profile.school_id, author_id: profile.id,
        grade_id: f.grade_id.value || null, subject: f.subject.value.trim(),
        chapter: f.chapter.value.trim() || null, exam_kind: f.exam_kind.value, q_type: f.q_type.value,
        body: f.body.value.trim(), answer_text: f.answer_text.value.trim() || null,
        score, show_to_students: f.show_to_students.checked,
      };
      if (!row.subject) return toast("نام درس را بنویسید.", "error");
      if (!row.body) return toast("متن سؤال را بنویسید.", "error");
      if (!(score > 0)) return toast("نمره باید بیشتر از صفر باشد.", "error");
      if (isMcq) {
        for (let i = 1; i <= 4; i++) {
          row["option_" + i] = f["option_" + i].value.trim();
          if (!row["option_" + i]) return toast("هر چهار گزینه را بنویسید.", "error");
        }
        if (!f.correct_option.value) return toast("گزینهٔ صحیح را انتخاب کنید.", "error");
        row.correct_option = Number(f.correct_option.value);
      }
      await withBusy(f.querySelector("button.btn:last-of-type"), "در حال ثبت…", async () => {
        const { error } = await sb.from("questions").insert(row);
        if (error) return toast(dbError(error), "error");
        toast("سؤال ثبت شد.");
        load();
      });
    };

    root.querySelectorAll("[data-del]").forEach((b) => b.onclick = async () => {
      if (!confirm("این سؤال حذف شود؟")) return;
      const { error } = await sb.from("questions").delete().eq("id", b.dataset.del);
      if (error) return toast(dbError(error), "error");
      toast("سؤال حذف شد.");
      load();
    });
    root.querySelectorAll("[data-share]").forEach((b) => b.onclick = async () => {
      const { error } = await sb.from("questions").update({ show_to_students: b.dataset.on !== "true" }).eq("id", b.dataset.share);
      if (error) return toast(dbError(error), "error");
      load();
    });
  }
  await load();
}
