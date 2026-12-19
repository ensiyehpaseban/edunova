import { esc, formatNumber, toFa, dbError, options } from "./core.js";

const KIND = { term1: "نوبت اول", term2: "نوبت دوم", continuous: "مستمر", practice: "تمرین و نمونه" };

export async function page_samples(root, { supabase: sb }) {
  let subject = "";
  const shown = new Set();

  async function load() {
    const [grades, qs] = await Promise.all([
      sb.from("grades").select("id, name"),
      sb.from("questions").select("*").eq("show_to_students", true).order("created_at", { ascending: false }).limit(300),
    ]);
    if (qs.error) { root.innerHTML = `<div class="msg error">${esc(dbError(qs.error))}</div>`; return; }
    const gName = Object.fromEntries((grades.data ?? []).map((g) => [g.id, g.name]));
    const subjects = [...new Set(qs.data.map((q) => q.subject))].sort();
    const rows = qs.data.filter((q) => !subject || q.subject === subject);

    const card = (q) => {
      const open = shown.has(q.id);
      const opts = q.q_type === "mcq"
        ? [1, 2, 3, 4].map((i) => `<div class="q-opt ${open && q.correct_option === i ? "right" : ""}"><span>${toFa(i)}.</span><span>${esc(q["option_" + i])}</span>${open && q.correct_option === i ? '<span class="badge green">پاسخ صحیح</span>' : ""}</div>`).join("")
        : "";
      return `<li style="display:block">
        <div class="chips" style="margin-bottom:.5rem">
          <span class="badge">${esc(q.subject)}</span>
          ${q.grade_id && gName[q.grade_id] ? `<span class="badge">${esc(gName[q.grade_id])}</span>` : ""}
          ${q.chapter ? `<span class="badge">${esc(q.chapter)}</span>` : ""}
          <span class="badge">${KIND[q.exam_kind]}</span>
          <span class="badge">نمره: ${formatNumber(Number(q.score))}</span>
        </div>
        <p style="margin:.3rem 0;white-space:pre-wrap">${esc(q.body)}</p>
        ${opts}
        ${open && q.answer_text ? `<div class="sub" style="margin-top:.5rem;white-space:pre-wrap"><b>پاسخ:</b> ${esc(q.answer_text)}</div>` : ""}
        <div style="margin-top:.7rem"><button class="btn ghost small" data-toggle="${q.id}">${open ? "پنهان کردن پاسخ" : "نمایش پاسخ"}</button></div>
      </li>`;
    };

    root.innerHTML = `<h1 class="page-title">نمونه سؤال‌ها</h1>
      <section class="card" style="margin-top:0"><div class="body"><label style="max-width:16rem">درس<select class="field" id="fs">${options(subjects.map((s) => ({ v: s })), "v", (x) => x.v, "همه")}</select></label></div>
      ${rows.length ? `<ul class="list">${rows.map(card).join("")}</ul>` : `<p class="empty">هنوز نمونه سؤالی برای شما منتشر نشده است.</p>`}</section>`;

    root.querySelector("#fs").value = subject;
    root.querySelector("#fs").onchange = (e) => { subject = e.target.value; load(); };
    root.querySelectorAll("[data-toggle]").forEach((b) => b.onclick = () => {
      const id = b.dataset.toggle;
      if (shown.has(id)) shown.delete(id); else shown.add(id);
      load();
    });
  }
  await load();
}
