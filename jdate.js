import { toFa } from "./core.js";

const MONTHS = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];

export function gregorianToJalali(gy, gm, gd) {
  const gdm = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  const gy2 = gm > 2 ? gy + 1 : gy;
  let days = 355666 + 365 * gy + Math.floor((gy2 + 3) / 4) - Math.floor((gy2 + 99) / 100) + Math.floor((gy2 + 399) / 400) + gd + gdm[gm - 1];
  let jy = -1595 + 33 * Math.floor(days / 12053);
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    jy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  const jm = days < 186 ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
  const jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30);
  return [jy, jm, jd];
}

export function jalaliToGregorian(jy, jm, jd) {
  jy += 1595;
  let days = -355668 + 365 * jy + Math.floor(jy / 33) * 8 + Math.floor(((jy % 33) + 3) / 4) + jd + (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186);
  let gy = 400 * Math.floor(days / 146097);
  days %= 146097;
  if (days > 36524) {
    gy += 100 * Math.floor(--days / 36524);
    days %= 36524;
    if (days >= 365) days++;
  }
  gy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    gy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  let gd = days + 1;
  const leap = (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0;
  const sal = [0, 31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let gm;
  for (gm = 0; gm < 13 && gd > sal[gm]; gm++) gd -= sal[gm];
  return [gy, gm, gd];
}

export function jalaliPicker(name, date = new Date()) {
  const [jy, jm, jd] = gregorianToJalali(date.getFullYear(), date.getMonth() + 1, date.getDate());
  const days = Array.from({ length: 31 }, (_, i) => i + 1);
  const years = [jy - 1, jy, jy + 1, jy + 2];
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `<div class="row">
    <select class="field" name="${name}_d" aria-label="روز">${days.map((d) => `<option value="${d}" ${d === jd ? "selected" : ""}>${toFa(d)}</option>`).join("")}</select>
    <select class="field" name="${name}_m" aria-label="ماه">${MONTHS.map((m, i) => `<option value="${i + 1}" ${i + 1 === jm ? "selected" : ""}>${m}</option>`).join("")}</select>
    <select class="field" name="${name}_y" aria-label="سال">${years.map((y) => `<option value="${y}" ${y === jy ? "selected" : ""}>${toFa(y)}</option>`).join("")}</select>
    <input class="field ltr" type="time" name="${name}_t" value="${hh}:${mm}" aria-label="ساعت">
  </div>`;
}

export function readPicker(form, name) {
  const y = Number(form[name + "_y"].value), m = Number(form[name + "_m"].value), d = Number(form[name + "_d"].value);
  const [h, min] = (form[name + "_t"].value || "00:00").split(":").map(Number);
  const [gy, gm, gd] = jalaliToGregorian(y, m, d);
  const back = gregorianToJalali(gy, gm, gd);
  if (back[0] !== y || back[1] !== m || back[2] !== d) return null;
  return new Date(gy, gm - 1, gd, h || 0, min || 0);
}
