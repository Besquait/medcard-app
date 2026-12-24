// Diary: one record per day — how it was overall and how each complaint felt. A complaint's mark is also
// written to its own log, so its card and the diary always agree.
// Loaded before app.js: definitions only; initDiary() wires the UI.
"use strict";

const DY_MOOD = [[1, "Очень плохо"], [2, "Плохо"], [3, "Нормально"], [4, "Хорошо"], [5, "Отлично"]];
const DY_MOOD_NAME = Object.fromEntries(DY_MOOD);
const DY_WEEKDAY = ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"];

const dyHas = x => !!x && !!(x.mood || x.sleep || x.note || x.f || x.meds || x.prn || x.prnT || x.skip || x.bed || x.wake || x.x || x.sq || x.lat || x.rest || x.wk != null || x.meal || x.food || x.amh != null || x.am || (x.sy && Object.keys(x.sy).length));
function dyDay(d) { state.days ||= {}; return (state.days[d] ||= {}); }
// an emptied day does not count as recorded
function dyTidy(d) { if (state.days?.[d] && !dyHas(state.days[d])) delete state.days[d]; }
const dyNum = v => String(Math.round(v * 10) / 10).replace(".", ",");
const dyCap = t => t ? t[0].toUpperCase() + t.slice(1) : t;

// a complaint on a day, 0–10 — the one reader every average and comparison uses: the day's own rating
// (0 means "not bothering"), else the strongest entry of that day in its log, else an episode that covers the day.
// An entry without a strength counts as 2 ("слабо").
function dyVal(s, d, by) {
  const a = syDayV(d, s.id ?? syIdOf(s));
  if (a != null) return a;
  const l = (s.log || []).filter(x => x.d === d);
  if (l.length) { const vs = l.map(syEV).filter(v => v != null); return vs.length ? Math.max(...vs) : 2; }
  const v = by?.[d];
  return v == null ? null : v < 0 ? 2 : v;
}
// mark a complaint for a day: 1–10 strength, 0 "not bothering", null clears the answer.
// A plain mark in the complaint's log follows along; an entry with a note or a duration is kept,
// a headache episode keeps its own strength.
function dyMark(id, d, v) {
  const s = state.symptoms[id]; if (!s) return;
  const log = s.log || [], e = log.filter(x => x.d === d).pop(), plain = e && !e.hx && !e.note && !e.trig && !e.help && !((e.dur || 0) > 1);
  if (v > 0) {
    if (e) { if (!e.hx) { e.v = v; e.sev = syB(v); } } else s.log = [...log, { d, v, sev: syB(v), t: Date.now() }];
    if (s.end && d >= s.end) s.end = "";
    if (s.pattern !== "const" && (!s.start || d < syStartISO(s.start))) s.start = d;
    if (s.pattern === "once" && new Set(s.log.map(l => l.d)).size > 1) s.pattern = "recur";
  } else if (plain) s.log = log.filter(x => x !== e);
  syDaySet(d, id, v);
}

/* ---------- wiring ---------- */
// day marks on any page that shows a day form: the page, which day it edits, how to redraw it
function dyBind(page, day, render) {
  const redraw = d => { if (d) dyTidy(d); save(); render(); };
  page.addEventListener("click", e => {
    const t = e.target, d = day();
    const mo = t.closest("[data-dy-mood]");
    if (mo) { const x = dyDay(d), k = +mo.dataset.dyMood; if (x.mood === k) delete x.mood; else x.mood = k; redraw(d); return; }
    const sy = t.closest("[data-dy-sy]");
    if (sy) {
      const [id, k] = sy.dataset.dySy.split("|"), s = syList().find(x => x.id === id); if (!s) return;
      dyMark(id, d, dyVal(s, d) === +k ? null : +k); redraw(d); return;
    }
  });
  page.addEventListener("input", e => {
    if (!e.target.matches("[data-dy-note]")) return;
    const d = day(), v = e.target.value;
    if (v.trim()) dyDay(d).note = v; else if (state.days?.[d]) { delete state.days[d].note; dyTidy(d); }
    syGrow(e.target); save();
  });
}
function initDiary() {
  $("#symptomsView").addEventListener("click", e => {
    const pg = e.target.closest("[data-sy-page]"); if (!pg) return;
    ui.syPage = pg.dataset.syPage; renderSymptoms(); renderTherapy(); scrollTo({ top: 0 });
  });
}
