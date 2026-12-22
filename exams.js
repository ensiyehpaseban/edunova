import { esc, toast, withBusy, options, formatNumber, formatJalaliTime, dbError } from "./core.js";
import { jalaliPicker, readPicker } from "./jdate.js";

const STATUS = { in_progress: ["در حال انجام", ""], submitted: ["در انتظار تصحیح", ""], graded: ["تصحیح‌شده", "green"] };
const TYPE = { mcq: "چهارگزینه‌ای", essay: "تشریحی" };

export async function page_exams(root, { profile, supabase: sb }) {
  const selected = new Set();
  let bank = [];
  let subjectFilter = "";
  const preview = (t) => (t.length > 90 ? t.slice(0, 90) + "…" : t);

  async function showList() {
    const now = new Date();
    const later = new Date(now.getTime() + 86400000);
    const [classes, exams, qs] = await Promise.all([
      sb.from("classes").select("id, name").order("name"),
      sb.from("exams").select("id, title, class_id, starts_at, ends_at, duration_minutes, max_attempts, is_published, classes(name), exam_questions(count)").order("created_at", { ascending: false }),
      sb.from("questions").select("id, subject, chapter, q_type, body, score").order("created_at", { ascending: false }).limit(500),
    ]);
    const err = [classes, exams, qs].find((r) => r.error);
    if (err) { root.innerHTML = `<div class="msg error">${esc(dbError(err.error))}</div>`; return; }
    bank = qs.data;
    const subjects = [...new Set(bank.map((q) => q.subject))].sort();

    const examCard = (x) => `<li style="display:block"><div style="display:flex;justify-content:space-between;gap:.8rem;flex-wrap:wrap">
      <div><b>${esc(x.title)}</b> ${x.is_published ? '<span class="badge green">منتشرشده</span>' : '<span class="badge red">پیش‌نویس</span>'}
        <div class="sub">${esc(x.classes?.name ?? "")} · ${formatJalaliTime(x.starts_at)} تا ${formatJalaliTime(x.ends_at)} · ${formatNumber(x.duration_minutes)} دقیقه · ${formatNumber(x.exam_questions?.[0]?.count ?? 0)} سؤال · ${formatNumber(x.max_attempts)} بار شرکت</div></div>
      <div style="display:flex;gap:.4rem;flex-wrap:wrap;align-items:flex-start">
        <button class="btn ghost small" data-pub="${x.id}" data-on="${x.is_published}">${x.is_published ? "لغو انتشار" : "انتشار"}</button>
        <button class="btn ghost small" data-res="${x.id}">نتایج</button>
        <button class="btn danger small" data-del="${x.id}">حذف</button></div></div></li>`;

    root.innerHTML = `
      <h1 class="page-title">آزمون‌ها</h1>
      <section class="card"><h2>آزمون جدید</h2><form class="body form-grid" id="f">
        <label>عنوان آزمون<input class="field" name="title" required></label>
        <label>کلاس<select class="field" name="class_id" required>${options(classes.data, "id", (c) => c.name, "انتخاب کلاس")}</select></label>
        <label>مدت پاسخ‌گویی (دقیقه)<input class="field ltr" name="duration" type="number" min="1" max="600" value="30"></label>
        <label>تعداد دفعات مجاز شرکت<input class="field ltr" name="attempts" type="number" min="1" max="10" value="1"></label>
        <div style="grid-column:1/-1"><label>شروع آزمون (تاریخ شمسی)</label>${jalaliPicker("s", now)}</div>
        <div style="grid-column:1/-1"><label>پایان آزمون (تاریخ شمسی)</label>${jalaliPicker("e", later)}</div>
        <label style="grid-column:1/-1">توضیح (اختیاری)<textarea class="field" name="description"></textarea></label>
        <div style="grid-column:1/-1"><b>سؤال‌های آزمون</b>
          <div class="form-grid" style="margin:.6rem 0">
            <label>فیلتر درس<select class="field" id="qs">${options(subjects.map((s) => ({ v: s })), "v", (x) => x.v, "همه")}</select></label>
            <label>انتخاب تصادفی (تعداد)<span class="row"><input class="field ltr" id="rn" type="number" min="1" value="5"><button type="button" class="btn ghost small" id="rb">انتخاب تصادفی</button></span></label>
          </div>
          <div id="qlist"></div>
          <p class="hint" id="qsum"></p>
        </div>
        <label class="check" style="grid-column:1/-1"><input type="checkbox" name="publish"> منتشر شود (دانش‌آموزان کلاس آن را ببینند)</label>
        <button class="btn">ساخت آزمون</button></form></section>
      <section class="card"><h2>آزمون‌های من</h2>${exams.data.length ? `<ul class="list">${exams.data.map(examCard).join("")}</ul>` : '<p class="empty">هنوز آزمونی نساخته‌اید.</p>'}</section>`;

    const filtered = () => bank.filter((q) => !subjectFilter || q.subject === subjectFilter);
    const sum = () => {
      const chosen = bank.filter((q) => selected.has(q.id));
      const total = chosen.reduce((a, q) => a + Number(q.score), 0);
      root.querySelector("#qsum").textContent = `${formatNumber(chosen.length)} سؤال انتخاب شده · مجموع نمره: ${formatNumber(total)}`;
    };
    const draw = () => {
      const rows = filtered();
      const box = root.querySelector("#qlist");
      box.innerHTML = rows.length ? rows.map((q) => `<label class="check" style="font-weight:400;padding:.4rem 0;border-top:1px solid var(--royal-100)"><input type="checkbox" data-q="${q.id}" ${selected.has(q.id) ? "checked" : ""}><span><span class="badge">${esc(q.subject)}</span> <span class="badge">${TYPE[q.q_type]}</span> <span class="badge">نمره ${formatNumber(Number(q.score))}</span> ${esc(preview(q.body))}</span></label>`).join("") : '<p class="empty">سؤالی در بانک نیست. اول در «بانک سؤال» سؤال ثبت کنید.</p>';
      box.querySelectorAll("[data-q]").forEach((c) => c.onchange = () => { if (c.checked) selected.add(c.dataset.q); else selected.delete(c.dataset.q); sum(); });
      sum();
    };
    draw();
    root.querySelector("#qs").onchange = (e) => { subjectFilter = e.target.value; draw(); };
    root.querySelector("#rb").onclick = () => {
      const rows = filtered();
      const n = Math.min(Number(root.querySelector("#rn").value) || 0, rows.length);
      if (n < 1) return toast("تعداد سؤال را درست وارد کنید.", "error");
      rows.forEach((q) => selected.delete(q.id));
      const arr = [...rows];
      for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
      arr.slice(0, n).forEach((q) => selected.add(q.id));
      draw();
    };

    const f = root.querySelector("#f");
    f.onsubmit = async (e) => {
      e.preventDefault();
      const title = f.title.value.trim();
      const start = readPicker(f, "s"), end = readPicker(f, "e");
      if (!title) return toast("عنوان آزمون را بنویسید.", "error");
      if (!f.class_id.value) return toast("کلاس را انتخاب کنید.", "error");
      if (!start || !end) return toast("تاریخ وارد شده معتبر نیست.", "error");
      if (end <= start) return toast("پایان آزمون باید بعد از شروع آن باشد.", "error");
      if (!selected.size) return toast("دست‌کم یک سؤال انتخاب کنید.", "error");
      await withBusy(f.querySelector("button.btn:last-of-type"), "در حال ساخت…", async () => {
        const { data: ex, error } = await sb.from("exams").insert({
          school_id: profile.school_id, author_id: profile.id, class_id: f.class_id.value, title,
          description: f.description.value.trim() || null, starts_at: start.toISOString(), ends_at: end.toISOString(),
          duration_minutes: Number(f.duration.value) || 30, max_attempts: Number(f.attempts.value) || 1, is_published: f.publish.checked,
        }).select("id").single();
        if (error) return toast(dbError(error), "error");
        const rows = bank.filter((q) => selected.has(q.id)).map((q, i) => ({ exam_id: ex.id, question_id: q.id, position: i, score: Number(q.score) }));
        const { error: e2 } = await sb.from("exam_questions").insert(rows);
        if (e2) { await sb.from("exams").delete().eq("id", ex.id); return toast(dbError(e2), "error"); }
        selected.clear();
        toast("آزمون ساخته شد.");
        showList();
      });
    };

    root.querySelectorAll("[data-pub]").forEach((b) => b.onclick = async () => {
      const { error } = await sb.from("exams").update({ is_published: b.dataset.on !== "true" }).eq("id", b.dataset.pub);
      if (error) return toast(dbError(error), "error");
      showList();
    });
    root.querySelectorAll("[data-del]").forEach((b) => b.onclick = async () => {
      if (!confirm("آزمون و همهٔ نتایجش برای همیشه حذف می‌شود. ادامه می‌دهید؟")) return;
      const { error } = await sb.from("exams").delete().eq("id", b.dataset.del);
      if (error) return toast(dbError(error), "error");
      toast("آزمون حذف شد.");
      showList();
    });
    root.querySelectorAll("[data-res]").forEach((b) => b.onclick = () => showResults(exams.data.find((x) => x.id === b.dataset.res)));
  }

  async function showResults(exam) {
    const [att, max] = await Promise.all([
      sb.from("attempts").select("id, status, started_at, auto_score, manual_score, student:profiles!student_id(full_name)").eq("exam_id", exam.id).order("started_at", { ascending: false }),
      sb.rpc("exam_max_score", { eid: exam.id }),
    ]);
    if (att.error) { toast(dbError(att.error), "error"); return; }
    const total = (a) => Number(a.auto_score) + Number(a.manual_score);
    root.innerHTML = `<h1 class="page-title">نتایج: ${esc(exam.title)}</h1>
      <p><button class="btn ghost small" id="back">بازگشت</button></p>
      <section class="card" style="margin-top:0">${att.data.length ? `<ul class="list">${att.data.map((a) => `<li><div><b>${esc(a.student?.full_name || "بدون نام")}</b>
        <div class="sub">${formatJalaliTime(a.started_at)} · نمره: ${formatNumber(total(a))} از ${formatNumber(Number(max.data ?? 0))}</div></div>
        <div><span class="badge ${STATUS[a.status][1]}">${STATUS[a.status][0]}</span>
        ${a.status !== "in_progress" ? `<button class="btn ghost small" data-g="${a.id}">مشاهده و تصحیح</button>` : ""}</div></li>`).join("")}</ul>` : '<p class="empty">هنوز کسی شرکت نکرده است.</p>'}</section>`;
    root.querySelector("#back").onclick = showList;
    root.querySelectorAll("[data-g]").forEach((b) => b.onclick = () => showGrade(exam, att.data.find((a) => a.id === b.dataset.g)));
  }

  async function showGrade(exam, att) {
    const [ans, eqs] = await Promise.all([
      sb.from("attempt_answers").select("question_id, chosen_option, answer_text, score, questions(body, q_type, option_1, option_2, option_3, option_4, correct_option)").eq("attempt_id", att.id),
      sb.from("exam_questions").select("question_id, score, position").eq("exam_id", exam.id).order("position"),
    ]);
    if (ans.error || eqs.error) { toast(dbError(ans.error || eqs.error), "error"); return; }
    const order = eqs.data.map((e) => e.question_id);
    const maxOf = Object.fromEntries(eqs.data.map((e) => [e.question_id, Number(e.score)]));
    const rows = [...ans.data].sort((a, b) => order.indexOf(a.question_id) - order.indexOf(b.question_id));
    const item = (r, i) => {
      const q = r.questions;
      if (q.q_type === "mcq") {
        const opts = [1, 2, 3, 4].map((k) => `<div class="q-opt ${q.correct_option === k ? "right" : ""}"><span>${formatNumber(k)}.</span><span>${esc(q["option_" + k])}</span>${r.chosen_option === k ? `<span class="badge ${q.correct_option === k ? "green" : "red"}">انتخاب دانش‌آموز</span>` : ""}</div>`).join("");
        return `<li style="display:block"><b>سؤال ${formatNumber(i + 1)}</b> <span class="badge">${formatNumber(Number(r.score ?? 0))} از ${formatNumber(maxOf[r.question_id])}</span><p style="white-space:pre-wrap">${esc(q.body)}</p>${opts}</li>`;
      }
      return `<li style="display:block"><b>سؤال ${formatNumber(i + 1)}</b> <span class="badge">تشریحی</span><p style="white-space:pre-wrap">${esc(q.body)}</p>
        <div class="msg ok" style="white-space:pre-wrap">${esc(r.answer_text || "پاسخی نوشته نشده است.")}</div>
        <label style="max-width:14rem;margin-top:.6rem">نمره (از ${formatNumber(maxOf[r.question_id])})<input class="field ltr" type="number" step="0.25" min="0" max="${maxOf[r.question_id]}" data-essay="${r.question_id}" value="${r.score ?? ""}"></label></li>`;
    };
    root.innerHTML = `<h1 class="page-title">${esc(att.student?.full_name || "دانش‌آموز")}</h1>
      <p><button class="btn ghost small" id="back">بازگشت</button></p>
      <section class="card" style="margin-top:0"><ul class="list">${rows.map(item).join("")}</ul></section>
      <p><button class="btn" id="save">ثبت نمرهٔ تشریحی</button></p>`;
    root.querySelector("#back").onclick = () => showResults(exam);
    root.querySelector("#save").onclick = async () => {
      const scores = {};
      let bad = false;
      root.querySelectorAll("[data-essay]").forEach((i) => {
        if (i.value === "") return;
        const v = Number(i.value);
        if (!(v >= 0 && v <= Number(i.max))) bad = true;
        scores[i.dataset.essay] = v;
      });
      if (bad) return toast("نمره باید بین صفر و نمرهٔ همان سؤال باشد.", "error");
      const { error } = await sb.rpc("grade_attempt", { p_attempt: att.id, p_scores: scores });
      if (error) return toast(error.message, "error");
      toast("نمره ثبت شد.");
      showResults(exam);
    };
  }

  await showList();
}
