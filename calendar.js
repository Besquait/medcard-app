// Medicines of the day: scheduled doses by time of day, "as needed" ones, the course and the medicine window.
// The «Сегодня» screen itself is in today.js.
// Medicines come from running treatment schemes, each on the days between its start and end.
// Loaded before app.js: definitions only; initCalendar() wires the UI.
"use strict";

const CL_SLOTS = [["morning", "Утро"], ["day", "День"], ["evening", "Вечер"], ["night", "На ночь"], ["any", "В течение дня"]];
const CL_FOOD = { before: "до еды", with: "во время еды", after: "после еды", any: "" };
const CL_WD = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
const CL_MONTHS = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
const CL_ORDER = CL_SLOTS.map(([k]) => k);
const clSvg = p => `<svg class="cl-ico" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const CL_ICON = {
  morning: clSvg('<path d="M3 18h18M7 18a5 5 0 0 1 10 0M12 4v4M9.5 6.5 12 4l2.5 2.5M4.9 11.9l1.4 1M19.1 11.9l-1.4 1"/>'),
  day: clSvg('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>'),
  evening: clSvg('<path d="M3 18h18M7 18a5 5 0 0 1 10 0M12 8V4M9.5 5.5 12 8l2.5-2.5M4.9 11.9l1.4 1M19.1 11.9l-1.4 1"/>'),
  night: clSvg('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>'),
  any: clSvg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  prn: clSvg('<rect x="3.5" y="8" width="17" height="8" rx="4"/><path d="M12 8v8"/>'),
};
const clSel = () => ui.clDay && ui.clDay <= todayISO() ? ui.clDay : todayISO();
const clMonday = d => { const t = new Date(d + "T00:00:00"); return addDaysISO(d, -((t.getDay() + 6) % 7)); };
// medicines of a day: scheduled ones per time of day, and "as needed" ones
function clMeds(d) {
  const sched = [], prn = [];
  for (const p of tpList()) {
    if (p.done) continue;
    (p.drugs || []).forEach((g, i) => {
      if ((g.start && g.start > d) || (g.end && g.end < d)) return;
      const id = g.id || `${p.id}#${i}`;
      if (g.prn) { prn.push({ p, g, id }); return; }
      for (const slot of g.slots?.length ? g.slots : ["any"]) sched.push({ p, g, id, slot, key: `${id}:${slot}` });
    });
  }
  return { sched, prn };
}
// a dose of a day: meds[key] is "HH:MM" when taken (true in old records: taken, time unknown), skip[key] a skipped one
const clT = v => typeof v === "string" ? v : "";
const clDose = (d, key) => { const x = state.days?.[d]; return x?.meds?.[key] ? "ok" : x?.skip?.[key] ? "skip" : ""; };
// v: "HH:MM" or true = taken, "skip", null = not marked
function clSetDose(x, key, v) {
  x.meds = { ...(x.meds || {}) }; x.skip = { ...(x.skip || {}) };
  delete x.meds[key]; delete x.skip[key];
  if (v === "skip") x.skip[key] = true; else if (v) x.meds[key] = v;
  if (!Object.keys(x.meds).length) delete x.meds;
  if (!Object.keys(x.skip).length) delete x.skip;
}
// "taken now" on today has the time; on an older day the time is unknown
const clTakeNow = d => d === todayISO() ? clHM() : true;
const clAgo = m => { const n = new Date(Date.now() - m * 6e4); return `${String(n.getHours()).padStart(2, "0")}:${String(n.getMinutes()).padStart(2, "0")}`; };
// as-needed doses: prn[id] is the count, prnT[id] the times in the order taken; the list is the times, then "" for doses without one
function clPrnList(x, id) { const t = [...(x?.prnT?.[id] || [])], n = Math.max(x?.prn?.[id] || 0, t.length); return [...t, ...Array(n - t.length).fill("")]; }
function clPrnSet(x, id, list) {
  const t = list.filter(Boolean);
  x.prn = { ...(x.prn || {}) }; x.prnT = { ...(x.prnT || {}) };
  if (list.length) x.prn[id] = list.length; else delete x.prn[id];
  if (t.length) x.prnT[id] = t; else delete x.prnT[id];
  if (!Object.keys(x.prn).length) delete x.prn;
  if (!Object.keys(x.prnT).length) delete x.prnT;
}
// a scheme drug by its id, finished schemes too
function clDrug(id) {
  for (const p of tpList()) { const i = (p.drugs || []).findIndex((g, k) => (g.id || `${p.id}#${k}`) === id); if (i >= 0) return { p, g: p.drugs[i], id }; }
  return null;
}
const clEdit = (d, fn) => { const x = dyDay(d); fn(x); dyTidy(d); save(); renderCalendar(); };
// the first day anything was ticked: earlier days are not "missed", tracking had not started yet
const clStart = () => Object.keys(state.days || {}).filter(d => state.days[d].meds || state.days[d].prn || state.days[d].skip).sort()[0] || todayISO();
function clDone(d) { const { sched } = clMeds(d), x = state.days?.[d] || {}, m = x.meds || {}, s = x.skip || {}; return { n: sched.length, k: sched.filter(it => m[it.key]).length, s: sched.filter(it => !m[it.key] && s[it.key]).length }; }
// minutes asleep from "went to bed" (the evening before) to "got up"
// a drug with a set course: doses ticked from its start up to today against all doses of the course
function clCourse(g, id) {
  const slots = g.slots?.length ? g.slots : [];
  if (g.prn || !g.start || !g.end || !slots.length) return null;
  const n = slots.length * (daysBetween(g.start, g.end) + 1), stop = [g.end, todayISO()].sort()[0];
  let k = 0, s = 0;
  for (let d = g.start; d <= stop; d = addDaysISO(d, 1)) {
    const x = state.days?.[d]; if (!x) continue;
    slots.forEach(sl => { const key = `${id}:${sl}`; if (x.meds?.[key]) k++; else if (x.skip?.[key]) s++; });
  }
  return { k, n, s };
}
const clCourseTag = (g, id) => { const c = clCourse(g, id); return c ? `<span class="cl-course" title="Принято за курс: ${c.k} из ${c.n}${c.s ? `, пропущено ${c.s}` : ""}">${c.k}/${c.n}</span>` : ""; };
const clHours = m => `${Math.floor(m / 60)} ч${m % 60 ? ` ${m % 60} мин` : ""}`;
const clSub = g => [g.dose, CL_FOOD[g.food] || "", g.how].filter(Boolean).join(", ");
const clNowSlot = () => { const h = new Date().getHours(); return h < 4 || h >= 21 ? "night" : h >= 17 ? "evening" : h >= 12 ? "day" : "morning"; };
const clDayName = d => { const t = todayISO(); return d === t ? "Сегодня" : d === addDaysISO(t, -1) ? "Вчера" : dyCap(DY_WEEKDAY[new Date(d + "T00:00:00").getDay()]); };
const clHM = () => { const n = new Date(); return `${String(n.getHours()).padStart(2, "0")}:${String(n.getMinutes()).padStart(2, "0")}`; };
function clMain() {
  const cur = syList().filter(s => !syPast(s));
  // a fixed order: a row must not move when it gets a score
  const zo = z => { const i = ["gut", "ent", "teeth", "head"].indexOf(syZoneOf(z)); return i < 0 ? 9 : i; }, byName = (a, b) => a.name.localeCompare(b.name, "ru");
  return { main: cur.filter(s => s.main).sort((a, b) => zo(a) - zo(b) || byName(a, b)), rest: cur.filter(s => !s.main).sort((a, b) => SY_ZONE_ORDER[syZoneOf(a)] - SY_ZONE_ORDER[syZoneOf(b)] || byName(a, b)) };
}
const CL_RMB = "Правая кнопка: время, пропуск, история";
function clMedsBlock(d) {
  const { sched, prn } = clMeds(d), x = state.days?.[d] || {}, m = x.meds || {};
  const head = `<div class="cl-sechead"><h3 class="cl-sec">Лекарства</h3><button type="button" class="btn sm" data-cl-addmed>+ Лекарство</button></div>`;
  if (!sched.length && !prn.length) return head;
  const isT = d === todayISO(), now = clNowSlot();
  const groups = CL_SLOTS.map(([k, n]) => ({ k, n, l: sched.filter(it => it.slot === k) })).filter(g => g.l.length);
  // a dose stays where it is and only changes its state, so the next one never slides under the pointer
  const tile = it => { const st = clDose(d, it.key), t = clT(m[it.key]);
    return `<div class="cl-tile${st ? " " + st : ""}" data-cl-med="${esc(it.key)}" data-cl-mv="${esc(it.key)}" title="${st === "skip" ? "Пропущено" : st ? (t ? `Принято в ${t}` : "Принято, время не указано") : "Не отмечено"}. ${CL_RMB}">
      <div class="cl-mn"><b>${esc(it.g.name)}${clCourseTag(it.g, it.id)}</b>${clSub(it.g) ? `<small>${esc(clSub(it.g))}</small>` : ""}</div>
      ${st === "skip" ? `<span class="cl-tkt">пропущено</span>` : t ? `<span class="cl-tkt">${t}</span>` : ""}
      <button type="button" class="cl-tick" aria-pressed="${st === "ok"}" aria-label="Принял ${esc(it.g.name)}"></button></div>`; };
  const slot = g => { const k = g.l.filter(it => clDose(d, it.key)).length;
    return `<section class="card cl-card cl-slot${isT && g.k === now ? " now" : ""}"><div class="cl-slothead">${CL_ICON[g.k]}<h4>${g.n}</h4><span class="cl-left">${k} из ${g.l.length}</span></div>
      <div class="cl-tiles">${g.l.map(tile).join("")}</div>
      ${g.l.length > 1 ? `<button type="button" class="btn cl-allbtn" data-cl-all="${g.k}"${k === g.l.length ? " disabled" : ""}>✓ Принял всё</button>` : ""}</section>`; };
  const prnBox = prn.length ? `<section class="card cl-card cl-prnbox"><div class="cl-slothead">${CL_ICON.prn}<h4>По необходимости</h4></div>
      <div class="cl-prns">${prn.map(it => { const l = clPrnList(x, it.id), k = l.length, last = l.filter(Boolean).pop();
        return `<span class="cl-prn1"><button type="button" class="cl-prnn" data-cl-mv="prn:${esc(it.id)}" title="Правая кнопка: приёмы по времени, история">${esc(it.g.name)}</button><button type="button" class="icon-btn sm" data-cl-prn="${esc(it.id)}|-1" aria-label="Убрать приём"${k ? "" : " disabled"}>−</button><b class="cl-n">${k}</b><button type="button" class="icon-btn sm" data-cl-prn="${esc(it.id)}|1" aria-label="Добавить приём">+</button>${last ? `<span class="cl-tkt">${last}</span>` : ""}</span>`; }).join("")}</div></section>` : "";
  return `${head}<div class="cl-slots">${groups.map(slot).join("")}</div>${prnBox}`;
}
const clSeg = (attr, list, val, cls = "") => `<div class="seg2 ${cls}" role="group">${list.map(([k, n, c, h]) => `<button type="button" class="${c || ""}" ${attr}="${k}" aria-pressed="${val === k}"${h ? ` title="${esc(h)}"` : ""}>${n}</button>`).join("")}</div>`;
/* ---------- adding a medicine ---------- */
// names to pick from: what is in the schemes, common pharmacy names, then the drug reference
const CL_COMMON = ["Налгезин", "Парацетамол", "Ибупрофен", "Цитрамон", "Нимесил", "Но-шпа", "Гевискон", "Альмагель", "Мезим", "Смекта", "Лоратадин", "Мелатонин", "Магний B6", "Солевой раствор для носа"];
const CL_ADD = [["prn", "Разово"], ["morning", "Утро"], ["day", "День"], ["evening", "Вечер"], ["night", "На ночь"]];
function clMedNames() {
  const seen = new Set(), out = [];
  const add = n => { const k = drugMatch(n) || norm(n); if (n && !seen.has(k)) { seen.add(k); out.push(n); } };
  tpList().flatMap(p => p.drugs || []).forEach(g => add(g.name));
  CL_COMMON.forEach(add);
  Object.values(DRUG).forEach(g => add(g.name));
  return out;
}
// a course ends by itself, so an old medicine never stays on the screen
const CL_LEN = [[7, "7 дней"], [14, "14 дней"], [30, "30 дней"], [0, "Без срока"]];
function openMedAdd() {
  openX(`<div class="dlg-head"><h3>Добавить лекарство</h3>${clX}</div>
    <div class="seg cl-seg">${CL_ADD.map(([k, n], i) => `<button type="button" data-cla-w="${k}" aria-pressed="${i === 0}">${n}</button>`).join("")}</div>
    <div class="seg cl-seg" data-cla-len hidden>${CL_LEN.map(([k, n], i) => `<button type="button" data-cla-l="${k}" aria-pressed="${i === 1}">${n}</button>`).join("")}</div>
    <input class="input" data-cla-q placeholder="Найти или вписать своё" autocomplete="off" aria-label="Название">
    <div class="tchips cl-addl">${clMedNames().map(n => `<button type="button" class="tchip" data-cla-n="${esc(n)}" data-q="${esc(norm(n))}">${esc(n)}</button>`).join("")}</div>
    <div class="dlg-foot"><span class="hx-sp"></span><button type="button" class="btn primary" data-cla-new hidden>Добавить</button></div>`, "st-dlg tp-dlg cl-dlg");
  $("[data-cla-q]", $("#xDlg")).focus();
}
// one-off: a dose now, and the drug stays in "По необходимости"; a time of day: a new dose in that slot from this day on
function clMedAdd(name, when, len) {
  const d = clSel(), { sched, prn } = clMeds(d), match = drugMatch(name);
  const same = g => match ? drugMatch(g.name) === match : norm(g.name) === norm(name);
  const dose = id => clEdit(d, x => clPrnSet(x, id, [...clPrnList(x, id), d === todayISO() ? clHM() : ""]));
  if (when !== "prn" && sched.some(it => it.slot === when && same(it.g))) { toast("Уже есть в этом приёме"); return; }
  const have = when === "prn" && prn.find(it => same(it.g));
  closeX();
  if (have) { const old = [...clPrnList(state.days?.[d], have.id)]; dose(have.id); toastUndo("Записано", () => clEdit(d, x => clPrnSet(x, have.id, old))); return; }
  state.plans ||= {};
  const p = state.plans.tpmine ||= { title: "Мои лекарства", by: "сам", date: "", done: false, note: "", eff: "", study: "", sy: [], recs: [], drugs: [] };
  const g = when === "prn" ? { id: newId("g"), name, prn: true, slots: [], start: "", end: "" } : { id: newId("g"), name, slots: [when], start: d, end: len ? addDaysISO(d, len - 1) : "" };
  p.done = false; p.drugs.push(g);
  if (when === "prn") dose(g.id); else { save(); renderCalendar(); }
  toastUndo("Добавлено", () => {
    const q = state.plans?.tpmine; if (!q) return;
    q.drugs = q.drugs.filter(x => x.id !== g.id); if (!q.drugs.length) delete state.plans.tpmine;
    clEdit(d, x => clPrnSet(x, g.id, []));
  });
}

/* ---------- the medicine window ---------- */
// one drug: the course, this day's doses (taken at a time, skipped, not marked) and the last two weeks;
// every change is saved at once
const MV_AGO = [[0, "Сейчас"], [15, "15 мин назад"], [30, "30 мин назад"], [60, "1 ч назад"], [120, "2 ч назад"]];
const MV_ST = [["ok", "Принял", "g0"], ["skip", "Пропустил", "sk"], ["", "Не отмечено", "nm"]];
const clSlotName = k => CL_SLOTS.find(([x]) => x === k)?.[1] || "";
const clShort = d => `${CL_WD[(new Date(d + "T00:00:00").getDay() + 6) % 7]} ${fmtDate(d).slice(0, 5)}`;
const clDayLong = d => `${clDayName(d)}, ${longDate(d).replace(/ \d{4}$/, "")}`;
const clIn = (g, d) => !(g.start && g.start > d) && !(g.end && g.end < d);
const clNav = (attr, d) => `<div class="mv-nav"><button type="button" class="icon-btn" ${attr}="-1" aria-label="Предыдущий день">‹</button><button type="button" class="icon-btn" ${attr}="1" aria-label="Следующий день"${d >= todayISO() ? " disabled" : ""}>›</button></div>`;
const clX = `<button type="button" class="icon-btn" data-xclose aria-label="Закрыть">×</button>`;

function openMv(key, d) {
  const prn = key.startsWith("prn:"), cut = key.lastIndexOf(":");
  ui.mv = { prn, id: prn ? key.slice(4) : key.slice(0, cut), slot: prn ? "" : key.slice(cut + 1), d: d || clSel() };
  mvDraw(true);
}
function mvDraw(top) {
  const v = ui.mv, f = v && clDrug(v.id); if (!f) { closeX(); return; }
  const { g, id } = f, today = todayISO(), d = v.d, x = state.days?.[d] || {}, isT = d === today, track = clStart();
  const slots = v.prn ? [] : g.slots?.length ? g.slots : ["any"], c = clCourse(g, id);
  const facts = [g.dose, CL_FOOD[g.food], v.prn ? "по необходимости" : slots.map(clSlotName).join(", ").toLowerCase()].filter(Boolean);
  const sec = (cls, tone, title, body, right = "") => `<section class="card cl-box hx-sec ${cls} ${tone}"><div class="cl-bh"><div class="cl-bt"><h4>${title}</h4></div>${right ? `<div class="hx-br">${right}</div>` : ""}</div>${body}</section>`;

  // the course: what the plan says and how far along it is
  const span = c ? Math.min(daysBetween(g.start, today) + 1, daysBetween(g.start, g.end) + 1) : 0;
  const course = c ? `<div class="mv-course"><div class="mv-cl"><b>${c.k}/${c.n}</b><span>день ${Math.max(0, span)} из ${daysBetween(g.start, g.end) + 1}, до ${fmtDate(g.end).slice(0, 5)}</span>${c.s ? `<em title="Пропущено за курс">пропущено ${c.s}</em>` : ""}</div>
      <span class="cl-bar mv-bar" title="Принято за курс: ${c.k} из ${c.n}"><i style="width:${Math.round(c.k / c.n * 100)}%"></i></span></div>`
    : g.start || g.end ? `<div class="mv-cl"><span>${g.start ? `с ${fmtDate(g.start).slice(0, 5)}` : ""}${g.end ? ` до ${fmtDate(g.end).slice(0, 5)}` : ""}</span></div>` : "";
  const about = g.how || course ? sec("mv-s-about", "t-acc", "Курс", `${g.how ? `<p class="mv-how">${esc(g.how)}</p>` : ""}${course}`) : "";

  // this day
  let day;
  if (v.prn) {
    const list = clPrnList(x, id);
    day = `${list.length ? `<div class="mv-pl">${list.map((t, k) => `<div class="mv-prow"><span class="mv-pn">${k + 1}</span>
        <input class="input hx-dt" type="time" data-mv-pt="${k}" value="${esc(t)}" aria-label="Время приёма"${t ? "" : ` title="Время не указано"`}>
        <button type="button" class="icon-btn" data-mv-pdel="${k}" aria-label="Убрать приём">×</button></div>`).join("")}</div>` : `<p class="cl-muted mv-q">Не принимал</p>`}
      <div class="tchips">${isT ? MV_AGO.map(([m, n]) => `<button type="button" class="tchip" data-mv-padd="${m}">+ ${n.toLowerCase()}</button>`).join("") : `<button type="button" class="tchip" data-mv-padd="">+ Приём</button>`}</div>`;
  } else if (!clIn(g, d)) day = `<p class="cl-muted mv-q">Не по курсу</p>`;
  else day = slots.map(sl => {
    const key = `${id}:${sl}`, st = clDose(d, key), t = clT(x.meds?.[key]);
    return `<div class="mv-dose${slots.length > 1 && sl === v.slot ? " on" : ""}">
      ${slots.length > 1 ? `<div class="mv-dh">${CL_ICON[sl]}<b>${clSlotName(sl)}</b></div>` : ""}
      ${clSeg(`data-mv-st="${sl}" data-v`, MV_ST, st, "mv-seg")}
      ${st === "skip" ? "" : `<div class="mv-time"><input class="input hx-dt" type="time" data-mv-t="${sl}" value="${esc(t)}" aria-label="Время приёма"${st === "ok" && !t ? ` title="Принято, время не указано"` : ""}>
        ${isT ? `<div class="tchips">${MV_AGO.map(([m, n]) => `<button type="button" class="tchip" data-mv-ago="${sl}|${m}">${n}</button>`).join("")}</div>` : ""}</div>`}
    </div>`;
  }).join("");
  const dayTitle = isT ? "Сегодня" : clDayLong(d);
  const daySec = sec("mv-s-day", "t-ok", esc(dayTitle), day, clNav("data-mv-go", d));

  // history: the last 14 days of the course, newest first
  const end = [today, g.end || today].sort()[0], from = [g.start || track, addDaysISO(end, -13)].sort()[1];
  const days = []; for (let dd = end; dd >= from && days.length < 14; dd = addDaysISO(dd, -1)) days.push(dd);
  let hist, tally = "";
  if (!days.length) hist = `<p class="cl-muted mv-q">Курс ещё не начался</p>`;
  else if (v.prn) {
    let n = 0;
    hist = `<div class="mv-hist">${days.map(dd => { const l = clPrnList(state.days?.[dd], id), t = l.filter(Boolean).sort(); n += l.length;
      return `<div class="mv-hrow${dd === d ? " on" : ""}" style="--n:1"><span class="mv-hd">${clShort(dd)}</span><button type="button" class="mv-cell wide ${l.length ? "ok" : "off"}${dd === d ? " on" : ""}" data-mv-day="${dd}|">${l.length ? esc([...t, ...(l.length > t.length ? [`${l.length - t.length} без времени`] : [])].join(", ")) : ""}</button></div>`; }).join("")}</div>`;
    tally = `<span class="cl-cnt" title="Приёмов за эти дни">${n}</span>`;
  } else {
    let k = 0, s = 0, miss = 0;
    const cell = (dd, sl) => {
      const key = `${id}:${sl}`, st = clDose(dd, key), t = clT(state.days?.[dd]?.meds?.[key]);
      const cls = !clIn(g, dd) ? "off" : st === "ok" ? "ok" : st === "skip" ? "skip" : dd === today ? "todo" : dd < track ? "off" : "miss";
      if (cls === "ok") k++; else if (cls === "skip") s++; else if (cls === "miss") miss++;
      const txt = cls === "ok" ? t || "✓" : cls === "skip" ? "пропуск" : cls === "miss" ? "нет" : "";
      const tip = cls === "ok" ? (t ? `Принято в ${t}` : "Принято, время не указано") : cls === "skip" ? "Пропущено" : cls === "miss" ? "Не отмечено" : cls === "todo" ? "Ещё не отмечено" : "Не по курсу";
      return `<button type="button" class="mv-cell ${cls}${dd === d && sl === v.slot ? " on" : ""}" data-mv-day="${dd}|${sl}" title="${clSlotName(sl)} · ${tip}">${txt}</button>`;
    };
    const rows = days.map(dd => `<div class="mv-hrow${dd === d ? " on" : ""}" style="--n:${slots.length}"><span class="mv-hd">${clShort(dd)}</span>${slots.map(sl => cell(dd, sl)).join("")}</div>`).join("");
    hist = `<div class="mv-hist">${slots.length > 1 ? `<div class="mv-hrow mv-hh" style="--n:${slots.length}"><span></span>${slots.map(sl => `<span>${clSlotName(sl)}</span>`).join("")}</div>` : ""}${rows}</div>`;
    tally = `<span class="mv-tally"><b class="ok" title="Принято">${k}</b>${s ? `<b class="skip" title="Пропущено">${s}</b>` : ""}${miss ? `<b class="miss" title="Не отмечено">${miss}</b>` : ""}</span>`;
  }
  const histSec = sec("mv-s-hist", "t-mute", days.length < 14 && days.length && g.start && from === g.start ? "Весь курс" : "14 дней", hist, tally);

  const dr = typeof drugMatch === "function" ? drugMatch(g.name) : null;
  openX(`<div class="dlg-head hx-head"><div><h3>${esc(g.name)}</h3>${facts.length ? `<small>${esc(facts.join(", "))}</small>` : ""}</div>${clX}</div>
    <div class="hx-body">
      <div class="hx-col">${about}${daySec}</div>
      <div class="hx-col">${histSec}</div>
    </div>
    <div class="hx-foot">${dr ? `<button type="button" class="btn" data-mv-drug="${esc(dr)}">О препарате</button>` : ""}<span class="hx-sp"></span><button type="button" class="btn primary" data-mv-done>Готово</button></div>`, "mv-x mv-dlg");
  if (top) $("#xDlg").scrollTop = 0;
}

/* ---------- wiring ---------- */
function initCalendar() {
  const page = $("#calendarView");
  const touch = clEdit;
  let hold, held = false;
  page.addEventListener("click", e => {
    const t = e.target, d = clSel();
    // a left click ticks a medicine or clears the tick
    const mv = t.closest("[data-cl-mv]");
    if (mv) {
      if (held) { held = false; return; }
      const k = mv.dataset.clMv, old = state.days?.[d]?.meds?.[k];
      if (k.startsWith("prn:")) { const id = k.slice(4); touch(d, x => clPrnSet(x, id, [...clPrnList(x, id), d === todayISO() ? clHM() : ""])); return; }
      if (!old) { touch(d, x => clSetDose(x, k, clTakeNow(d))); return; }
      touch(d, x => clSetDose(x, k, null)); toastUndo("Снято", () => touch(d, x => clSetDose(x, k, old)));
      return;
    }
    if (t.closest("[data-cl-addmed]")) { openMedAdd(); return; }
    const al = t.closest("[data-cl-all]");
    if (al) {
      // every dose of this time of day not marked yet: taken now
      const keys = clMeds(d).sched.filter(it => it.slot === al.dataset.clAll && !clDose(d, it.key)).map(it => it.key), v = clTakeNow(d);
      touch(d, x => keys.forEach(k => clSetDose(x, k, v)));
      return;
    }
    const pr = t.closest("[data-cl-prn]");
    if (pr) { const [id, k] = pr.dataset.clPrn.split("|"), old = [...clPrnList(state.days?.[d], id)]; touch(d, x => { const l = clPrnList(x, id); if (+k > 0) l.push(d === todayISO() ? clHM() : ""); else l.pop(); clPrnSet(x, id, l); }); if (+k < 0) toastUndo("Приём убран", () => touch(d, x => clPrnSet(x, id, old))); return; }
  });
  dyBind(page, clSel, renderCalendar);
  // the time-of-day rows are not buttons (the names inside are), so Enter and Space open them by hand
  // the medicine window: the right button, on a phone a long press
  page.addEventListener("contextmenu", e => {
    const mv = e.target.closest("[data-cl-mv]"); if (!mv) return;
    e.preventDefault(); clearTimeout(hold); openMv(mv.dataset.clMv, clSel());
  });
  page.addEventListener("touchstart", e => {
    held = false; const mv = e.target.closest("[data-cl-mv]");
    if (mv) hold = setTimeout(() => { held = true; openMv(mv.dataset.clMv, clSel()); }, 550);
  }, { passive: true });
  for (const n of ["touchend", "touchmove", "touchcancel"]) page.addEventListener(n, () => clearTimeout(hold), { passive: true });

  // the dialogs of this screen live in the shared sheet
  const xd = $("#xDlg");
  // the medicine window
  xd.addEventListener("click", e => {
    const t = e.target;
    if (!xd.classList.contains("mv-x") || !ui.mv) return;
    const v = ui.mv, key = sl => `${v.id}:${sl}`;
    const st = t.closest("[data-mv-st]");
    if (st) { const sl = st.dataset.mvSt, val = st.dataset.v, k = key(sl); clEdit(v.d, x => clSetDose(x, k, val === "ok" ? x.meds?.[k] || clTakeNow(v.d) : val || null)); v.slot = sl; mvDraw(); return; }
    const ag = t.closest("[data-mv-ago]"); if (ag) { const [sl, m] = ag.dataset.mvAgo.split("|"); clEdit(v.d, x => clSetDose(x, key(sl), clAgo(+m))); v.slot = sl; mvDraw(); return; }
    const dy = t.closest("[data-mv-day]"); if (dy) { const [dd, sl] = dy.dataset.mvDay.split("|"); v.d = dd; if (sl) v.slot = sl; mvDraw(); return; }
    const go = t.closest("[data-mv-go]"); if (go) { v.d = [addDaysISO(v.d, +go.dataset.mvGo), todayISO()].sort()[0]; mvDraw(); return; }
    const pa = t.closest("[data-mv-padd]"); if (pa) { const m = pa.dataset.mvPadd; clEdit(v.d, x => clPrnSet(x, v.id, [...clPrnList(x, v.id), m === "" ? "" : clAgo(+m)])); mvDraw(); return; }
    const pd = t.closest("[data-mv-pdel]"); if (pd) { const old = [...clPrnList(state.days?.[v.d], v.id)]; clEdit(v.d, x => { const l = clPrnList(x, v.id); l.splice(+pd.dataset.mvPdel, 1); clPrnSet(x, v.id, l); }); mvDraw(); toastUndo("Приём убран", () => { clEdit(v.d, x => clPrnSet(x, v.id, old)); if (xd.open) mvDraw(); }); return; }
    const dr = t.closest("[data-mv-drug]"); if (dr) { openDrug(dr.dataset.mvDrug); xd.scrollTop = 0; return; }
    if (t.closest("[data-mv-done]")) closeX();
  });
  xd.addEventListener("change", e => {
    if (!xd.classList.contains("mv-x") || !ui.mv) return;
    const t = e.target, v = ui.mv;
    if (t.matches("[data-mv-t]")) { const k = `${v.id}:${t.dataset.mvT}`; clEdit(v.d, x => clSetDose(x, k, t.value || (x.meds?.[k] ? true : null))); v.slot = t.dataset.mvT; mvDraw(); return; }
    if (t.matches("[data-mv-pt]")) { clEdit(v.d, x => { const l = clPrnList(x, v.id); l[+t.dataset.mvPt] = t.value; clPrnSet(x, v.id, l); }); mvDraw(); }
  });
  xd.addEventListener("click", e => {
    if (!xd.classList.contains("cl-dlg")) return;
    const t = e.target;
    const one = (b, sel) => { $$(sel, xd).forEach(x => x.setAttribute("aria-pressed", x === b)); };
    const cw = t.closest("[data-cla-w]"); if (cw) { one(cw, "[data-cla-w]"); $("[data-cla-len]", xd).hidden = cw.dataset.claW === "prn"; return; }
    const cl = t.closest("[data-cla-l]"); if (cl) { one(cl, "[data-cla-l]"); return; }
    const cn = t.closest("[data-cla-n]"), cnew = t.closest("[data-cla-new]");
    if (cn || cnew) { clMedAdd(cn ? cn.dataset.claN : $("[data-cla-q]", xd).value.trim(), $("[data-cla-w][aria-pressed=true]", xd).dataset.claW, +$("[data-cla-l][aria-pressed=true]", xd).dataset.claL); return; }
  });
  xd.addEventListener("input", e => {
    if (!e.target.matches("[data-cla-q]")) return;
    const v = e.target.value.trim(), q = norm(v), rows = $$("[data-cla-n]", xd), b = $("[data-cla-new]", xd);
    rows.forEach(r => r.hidden = !!q && !r.dataset.q.includes(q));
    b.hidden = !v || rows.some(r => r.dataset.q === q); b.textContent = `Добавить «${v}»`;
  });
  xd.addEventListener("keydown", e => {
    if (e.key !== "Enter" || !e.target.matches("[data-cla-q]")) return;
    e.preventDefault(); ($("[data-cla-n]:not([hidden])", xd) || $("[data-cla-new]:not([hidden])", xd))?.click();
  });
}
