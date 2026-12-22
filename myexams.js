import { esc, toast, formatNumber, formatJalaliTime, toFa, dbError } from "./core.js";

let timer = null;

export async function page_myexams(root, { supabase: sb }) {
  clearInterval(timer);
  let offset = 0;
  try {
    const { data } = await sb.rpc("server_time");
    if (data) offset = new Date(data).getTime() - Date.now();
  } catch (e) { /* ignore */ }
  const nowMs = () => Date.now() + offset;
  const clock = (ms) => {
    const s = Math.max(0, Math.floor(ms / 1000));
    return toFa(`${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`);
  };

  async function showList() {
    const [ex, at] = await Promise.all([
      sb.from("exams").select("id, title, description, starts_at, ends_at, duration_minutes, max_attempts, classes(name)").order("starts_at", { ascending: false }),
      sb.from("attempts").select("id, exam_id, status, started_at, deadline, auto_score, manual_score").order("started_at"),
    ]);
    if (ex.error || at.error) { root.innerHTML = `<div class="msg error">${esc(dbError(ex.error || at.error))}</div>`; return; }
    const maxes = await Promise.all(ex.data.map((x) => sb.rpc("exam_max_score", { eid: x.id })));
    const maxOf = Object.fromEntries(ex.data.map((x, i) => [x.id, Number(maxes[i].data ?? 0)]));

    const card = (x) => {
      const mine = at.data.filter((a) => a.exam_id === x.id);
      const t = nowMs();
      const running = mine.find((a) => a.status === "in_progress" && new Date(a.deadline).getTime() > t);
      let note = "";
      let can = false;
      if (t < new Date(x.starts_at).getTime()) note = "هنوز شروع نشده است.";
      else if (t > new Date(x.ends_at).getTime()) note = "زمان آزمون تمام شده است.";
      else { can = Boolean(running) || mine.length < x.max_attempts; note = can ? "آزمون باز است." : "تعداد دفعات مجاز شما تمام شده است."; }
      const done = mine.filter((a) => a.status !== "in_progress").map((a) => {
        const sc = Number(a.auto_score) + Number(a.manual_score);
        return a.status === "graded"
          ? `<div class="sub">نمره: ${formatNumber(sc)} از ${formatNumber(maxOf[x.id])}</div>`
          : `<div class="sub">در انتظار تصحیح تشریحی (نمرهٔ تستی تا اینجا: ${formatNumber(Number(a.auto_score))})</div>`;
      }).join("");
      return `<li style="display:block"><div style="display:flex;justify-content:space-between;gap:.8rem;flex-wrap:wrap">
        <div><b>${esc(x.title)}</b>
          <div class="sub">${esc(x.classes?.name ?? "")} · ${formatJalaliTime(x.starts_at)} تا ${formatJalaliTime(x.ends_at)} · ${formatNumber(x.duration_minutes)} دقیقه · ${formatNumber(mine.length)} از ${formatNumber(x.max_attempts)} بار شرکت</div>
          ${x.description ? `<div class="sub">${esc(x.description)}</div>` : ""}
          <div class="sub"><b>${note}</b></div>${done}</div>
        ${can ? `<div><button class="btn small" data-go="${x.id}">${running ? "ادامهٔ آزمون" : "شروع آزمون"}</button></div>` : ""}</div></li>`;
    };
    root.innerHTML = `<h1 class="page-title">آزمون‌ها</h1><section class="card" style="margin-top:0">${ex.data.length ? `<ul class="list">${ex.data.map(card).join("")}</ul>` : '<p class="empty">آزمونی برای شما منتشر نشده است.</p>'}</section>`;
    root.querySelectorAll("[data-go]").forEach((b) => b.onclick = () => {
      if (confirm("آزمون شروع می‌شود و شمارندهٔ زمان از همین لحظه کار می‌کند. ادامه می‌دهید؟")) run(b.dataset.go);
    });
  }

  async function run(examId) {
    const { data, error } = await sb.rpc("start_attempt", { p_exam: examId });
    if (error) return toast(error.message, "error");
    const deadline = new Date(data.deadline).getTime();
    const key = "edunova-answers-" + data.attempt_id;
    let answers = {};
    try { answers = JSON.parse(localStorage.getItem(key) || "{}"); } catch (e) { answers = {}; }
    const save = () => { try { localStorage.setItem(key, JSON.stringify(answers)); } catch (e) { /* ignore */ } };

    const q = (x, i) => `<li style="display:block"><div class="chips"><span class="badge">سؤال ${formatNumber(i + 1)}</span><span class="badge">نمره ${formatNumber(Number(x.score))}</span></div>
      <p style="white-space:pre-wrap;margin:.4rem 0">${esc(x.body)}</p>
      ${x.q_type === "mcq"
        ? x.options.map((o, k) => `<label class="q-opt" style="font-weight:400"><input type="radio" name="q_${x.id}" value="${k + 1}" data-q="${x.id}" ${answers[x.id] === k + 1 ? "checked" : ""}> <span>${esc(o)}</span></label>`).join("")
        : `<textarea class="field" rows="4" data-q="${x.id}" data-essay="1">${esc(answers[x.id] ?? "")}</textarea>`}</li>`;

    root.innerHTML = `<h1 class="page-title">${esc(data.title)}</h1>
      <div class="msg ok" style="position:sticky;top:3.8rem;z-index:5;display:flex;justify-content:space-between"><span>زمان باقی‌مانده</span><b id="t" class="ltr"></b></div>
      <section class="card"><ul class="list">${data.questions.map(q).join("")}</ul></section>
      <p><button class="btn" id="send">ارسال پاسخ‌ها</button></p>`;

    root.querySelectorAll("input[type=radio]").forEach((r) => r.onchange = () => { answers[r.dataset.q] = Number(r.value); save(); });
    root.querySelectorAll("textarea[data-q]").forEach((t) => t.oninput = () => { answers[t.dataset.q] = t.value; save(); });

    const timerEl = root.querySelector("#t"), send = root.querySelector("#send");
    let done = false;
    window.onbeforeunload = () => "آزمون در جریان است.";

    async function submit(auto) {
      if (done) return;
      if (!auto && !confirm("پاسخ‌ها ارسال شود؟ بعد از ارسال نمی‌توانید آن‌ها را تغییر دهید.")) return;
      done = true;
      clearInterval(timer);
      send.disabled = true;
      const { data: res, error: err } = await sb.rpc("submit_attempt", { p_attempt: data.attempt_id, p_answers: answers });
      if (err) { done = false; send.disabled = false; timer = setInterval(tick, 1000); return toast(err.message, "error"); }
      window.onbeforeunload = null;
      try { localStorage.removeItem(key); } catch (e) { /* ignore */ }
      const max = await sb.rpc("exam_max_score", { eid: examId });
      const total = formatNumber(Number(max.data ?? 0));
      root.innerHTML = `<h1 class="page-title">${esc(data.title)}</h1><div class="card"><div class="body">
        <p><b>پاسخ‌های شما ثبت شد.</b></p>
        ${res.pending_essay
          ? `<p>نمرهٔ سؤال‌های تستی: ${formatNumber(Number(res.auto_score))} از ${total}. نمرهٔ سؤال‌های تشریحی را معلم ثبت می‌کند.</p>`
          : `<p>نمرهٔ شما: <b>${formatNumber(Number(res.auto_score))}</b> از ${total}</p>`}
        <button class="btn" id="back">بازگشت به فهرست آزمون‌ها</button></div></div>`;
      root.querySelector("#back").onclick = showList;
    }
    function tick() {
      const left = deadline - nowMs();
      timerEl.textContent = clock(left);
      if (left <= 0) submit(true);
    }
    send.onclick = () => submit(false);
    tick();
    timer = setInterval(tick, 1000);
  }

  await showList();
}
