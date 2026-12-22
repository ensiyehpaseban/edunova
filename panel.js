import { supabase, configured, getProfile, ROLE_LABEL, esc } from "./core.js";
import { page_overview } from "./pages1.js";
import { page_schools } from "./schools.js";
import { page_users } from "./users.js";
import { page_classes, page_announcements, page_account } from "./pages2.js";
import { page_myclasses } from "./myclasses.js";
import { page_questions } from "./questions.js";
import { page_samples } from "./samples.js";
import { page_exams } from "./exams.js";
import { page_myexams } from "./myexams.js";
import { page_online } from "./online.js";
import { page_library } from "./library.js";

const COMMON_END = [["account", "حساب من"]];
const NAV = {
  super_admin: [["overview", "نمای کلی"], ["schools", "مدارس"], ["users", "کاربران"], ...COMMON_END],
  school_admin: [["overview", "نمای کلی"], ["classes", "کلاس‌ها"], ["users", "معلمان و دانش‌آموزان"], ["questions", "بانک سؤال"], ["exams", "آزمون‌ها"], ["online", "کلاس آنلاین"], ["library", "کتابخانه"], ["announcements", "اطلاعیه‌ها"], ...COMMON_END],
  teacher: [["overview", "نمای کلی"], ["myclasses", "کلاس‌های من"], ["questions", "بانک سؤال"], ["exams", "آزمون‌ها"], ["online", "کلاس آنلاین"], ["library", "کتابخانه"], ["announcements", "اطلاعیه‌ها"], ...COMMON_END],
  student: [["overview", "نمای کلی"], ["myclasses", "کلاس‌های من"], ["samples", "نمونه سؤال‌ها"], ["myexams", "آزمون‌ها"], ["online", "کلاس آنلاین"], ["library", "کتابخانه"], ["announcements", "اطلاعیه‌ها"], ...COMMON_END],
};

const PAGES = {
  overview: page_overview,
  schools: page_schools,
  users: page_users,
  classes: page_classes,
  myclasses: page_myclasses,
  questions: page_questions,
  samples: page_samples,
  exams: page_exams,
  myexams: page_myexams,
  online: page_online,
  library: page_library,
  announcements: page_announcements,
  account: page_account,
};

const $ = (id) => document.getElementById(id);

async function start() {
  if (!configured) { $("boot").textContent = "اتصال به Supabase تنظیم نشده است."; return; }
  const profile = await getProfile();
  if (!profile) { location.replace("login.html"); return; }

  const items = NAV[profile.role];
  $("roleBadge").textContent = ROLE_LABEL[profile.role];
  $("sideUser").textContent = profile.full_name || profile.email;
  $("nav").innerHTML = items.map(([k, t]) => `<a class="nav" href="#/${k}" data-k="${k}">${esc(t)}</a>`).join("");
  $("boot").classList.add("hidden");
  $("shell").classList.remove("hidden");

  const sidebar = $("sidebar"), scrim = $("scrim"), btn = $("menuBtn");
  const setMenu = (open) => { sidebar.classList.toggle("open", open); scrim.classList.toggle("hidden", !open); btn.setAttribute("aria-expanded", open); };
  btn.onclick = () => setMenu(!sidebar.classList.contains("open"));
  scrim.onclick = () => setMenu(false);

  $("logout").onclick = async () => { await supabase.auth.signOut(); location.replace("login.html"); };

  async function route() {
    let key = location.hash.replace("#/", "") || "overview";
    if (!items.some(([k]) => k === key)) key = "overview";
    document.querySelectorAll("#nav a").forEach((a) => a.classList.toggle("active", a.dataset.k === key));
    setMenu(false);
    const view = $("view");
    view.innerHTML = '<div class="loading">در حال بارگذاری…</div>';
    try {
      await PAGES[key](view, { profile, supabase });
      view.focus({ preventScroll: true });
    } catch (err) {
      console.error(err);
      view.innerHTML = '<div class="msg error">بارگذاری این صفحه انجام نشد. صفحه را دوباره باز کنید.</div>';
    }
  }
  addEventListener("hashchange", route);
  route();
}
start();
