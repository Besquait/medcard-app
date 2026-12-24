// «Сегодня»: the home screen, a few taps a day. The overall state and the main complaints (the starred ones),
// then an optional line "what I changed". A change is an event; the site compares the days before and after it.
// Medicines show up only while a course runs. Days without a record ask for nothing.
// Loaded before app.js: definitions only; initToday() wires the UI.
"use strict";

// a change is judged by up to two weeks before it and four weeks after, with at least three rated days on each side
const TD_BEFORE = 14, TD_AFTER = 28, TD_MIN = 3, TD_SHOW = 6, TD_PAST = 30;

const tdAvg = l => l.reduce((a, b) => a + b, 0) / l.length;
// what is rated every day: the state (1–5, more is better) and the main complaints (0–10, less is better)
function tdMetrics() {
  return [{ name: "Самочувствие", up: true, step: .5, get: d => state.days?.[d]?.mood ?? null },
    ...clMain().main.map(s => { const by = syDays(s); return { name: s.name, step: 1, get: d => dyVal(s, d, by) }; })];
}
function tdVals(m, from, to) {
  const out = [];
  for (let d = from; d <= to; d = addDaysISO(d, 1)) { const v = m.get(d); if (v != null) out.push(v); }
  return out;
}
// changes: own events, and medicines that run or ended within the last month
function tdChanges() {
  const today = todayISO(), fresh = addDaysISO(today, -TD_PAST);
  const meds = tpList().filter(p => !p.done).flatMap(p => (p.drugs || []).filter(g => !g.prn && g.start && g.start <= today && (!g.end || g.end >= fresh))
    .map(g => ({ title: g.name, start: g.start, end: g.end, plan: p.id })));
  return [...eventList().filter(e => e.start && e.start <= today), ...meds].sort((a, b) => b.start.localeCompare(a.start));
}
function tdCompare(c, m) {
  const today = todayISO(), stop = [today, c.end || today, addDaysISO(c.start, TD_AFTER - 1)].sort()[0];
  const a = tdVals(m, addDaysISO(c.start, -TD_BEFORE), addDaysISO(c.start, -1)), b = tdVals(m, c.start, stop);
  if (a.length < TD_MIN || b.length < TD_MIN) return { m, na: a.length, nb: b.length };
  const x = tdAvg(a), y = tdAvg(b), diff = m.up ? y - x : x - y;
  return { m, na: a.length, nb: b.length, a: x, b: y, cls: diff >= m.step ? "good" : diff <= -m.step ? "bad" : "" };
}
function tdChangeRow(c, metrics) {
  const res = metrics.map(m => tdCompare(c, m)), ok = res.filter(r => r.a != null);
  const need = res.reduce((x, r) => r.na + r.nb > x.na + x.nb ? r : x, { na: 0, nb: 0 });
  const when = c.end ? `${fmtDate(c.start).slice(0, 5)}–${fmtDate(c.end).slice(0, 5)}` : `с ${fmtDate(c.start).slice(0, 5)}`;
  return `<button type="button" class="td-ch" ${c.plan ? `data-td-plan="${esc(c.plan)}"` : `data-td-ev="${esc(c.id)}"`}>
    <span class="td-cht"><b>${esc(c.title)}</b><small>${when}</small></span>
    ${ok.length ? `<span class="td-res">${ok.map(r => `<span title="Дней до: ${r.na}, после: ${r.nb}"><small>${esc(r.m.name)}</small><b class="${r.cls}">${dyNum(r.a)} → ${dyNum(r.b)}</b></span>`).join("")}</span>`
      : `<span class="td-few" title="Для сравнения нужно по ${TD_MIN} дня до и после">записано дней: ${need.na} до, ${need.nb} после</span>`}</button>`;
}
function tdMonth(sel) {
  const today = todayISO(), first = sel.slice(0, 8) + "01", start = clMonday(first), t = new Date(first + "T00:00:00");
  const days = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate(), n = Math.ceil((daysBetween(start, first) + days) / 7) * 7;
  const metrics = tdMetrics(), starts = new Set(tdChanges().map(c => c.start));
  const cell = d => {
    const other = d.slice(0, 7) !== sel.slice(0, 7), vals = d > today ? [] : metrics.map(m => [m, m.get(d)]).filter(([, v]) => v != null);
    const tip = [fmtDate(d), ...vals.map(([m, v]) => `${m.name}: ${m.up ? DY_MOOD_NAME[v].toLowerCase() : v}`)].join("\n");
    return `<button type="button" class="cl-day${d === sel ? " on" : ""}${d === today ? " now" : ""}${other ? " other" : ""}${starts.has(d) ? " chg" : ""}" data-td-day="${d}" title="${esc(tip)}"${d > today ? " disabled" : ""}>
      <b>${+d.slice(8)}</b><span class="cl-marks">${vals.map(([m, v]) => `<i class="td-dot ${m.up ? "m" + v : "s" + syB(v)}"></i>`).join("")}</span></button>`;
  };
  return `<section class="card cl-strip"><div class="cl-nav"><b>${CL_MONTHS[t.getMonth()]} ${t.getFullYear()}</b>
      <button type="button" class="icon-btn" data-td-mon="-1" aria-label="Предыдущий месяц">‹</button>
      <button type="button" class="icon-btn" data-td-mon="1" aria-label="Следующий месяц"${sel.slice(0, 7) >= today.slice(0, 7) ? " disabled" : ""}>›</button></div>
    <div class="cl-grid">${CL_WD.map(w => `<span class="cl-wd">${w}</span>`).join("")}${Array.from({ length: n }, (_, i) => cell(addDaysISO(start, i))).join("")}</div></section>`;
}
function renderCalendar() {
  const box = $("#calendarView"); if (!box || box.hidden) return;
  const today = todayISO(), d = clSel(), x = state.days?.[d] || {}, { main } = clMain(), { sched, prn } = clMeds(d);
  const date = dyCap(DY_WEEKDAY[new Date(d + "T00:00:00").getDay()]) + ", " + longDate(d).replace(/ \d{4}$/, "");
  const near = d === today || d === addDaysISO(today, -1);
  const metrics = tdMetrics(), ch = tdChanges(), shown = ui.tdAll ? ch : ch.slice(0, TD_SHOW);
  const addMed = `<button type="button" class="btn sm ghost" data-cl-addmed>+ Лекарство</button>`;
  morph(box, `<div class="td-top"><div><p class="cl-date">${near ? esc(date) : longDate(d).slice(-4)}</p><h2 class="cl-big">${near ? esc(clDayName(d)) : esc(date)}</h2></div>
      <div class="td-nav">${d === today ? "" : `<button type="button" class="btn" data-td-day="${today}">Сегодня</button>`}
        <button type="button" class="icon-btn" data-td-go="-1" aria-label="Предыдущий день">‹</button><button type="button" class="icon-btn" data-td-go="1" aria-label="Следующий день"${d >= today ? " disabled" : ""}>›</button></div></div>
    <div class="cl-layout">
      <div class="cl-main">
        <section class="card td-card">
          <div class="td-row"><h3>Самочувствие</h3>${clSeg("data-dy-mood", DY_MOOD.map(([k, n]) => [k, n, "m" + k]), x.mood, "dots big")}</div>
          ${main.map(s => `<div class="td-row"><h3>${esc(s.name)}</h3>${syScale("data-dy-sy", `${esc(s.id)}|`, dyVal(s, d), { prev: dyVal(s, addDaysISO(d, -1)), label: s.name })}</div>`).join("")}
          ${x.note ? `<div class="td-row"><h3>Заметка</h3><textarea class="input sy-grow dy-note" data-dy-note rows="1" aria-label="Заметка">${esc(x.note)}</textarea></div>` : ""}
        </section>
        <section class="card td-card">
          <form class="td-add" data-td-add><input class="input" name="title" placeholder="Что поменял" aria-label="Что поменял" autocomplete="off" maxlength="120"><button type="submit" class="btn primary">Добавить</button></form>
          ${ch.length ? `<div class="td-chs">${shown.map(c => tdChangeRow(c, metrics)).join("")}</div>` : ""}
          ${ch.length > TD_SHOW ? `<button type="button" class="btn sm ghost" data-td-all>${ui.tdAll ? "Свернуть" : `Все изменения: ${ch.length}`}</button>` : ""}
        </section>
        ${sched.length || prn.length ? clMedsBlock(d) : `<div>${addMed}</div>`}
      </div>
      <aside class="cl-side">${tdMonth(d)}</aside>
    </div>`);
  $$("#calendarView .sy-grow").forEach(syGrow);
}

function initToday() {
  const page = $("#calendarView");
  const go = d => { ui.clDay = [d, todayISO()].sort()[0]; renderCalendar(); };
  page.addEventListener("click", e => {
    const t = e.target, d = clSel();
    const dd = t.closest("[data-td-day]"); if (dd) { go(dd.dataset.tdDay); return; }
    const st = t.closest("[data-td-go]"); if (st) { go(addDaysISO(d, +st.dataset.tdGo)); return; }
    const mo = t.closest("[data-td-mon]");
    if (mo) { const x = new Date(d.slice(0, 8) + "01T00:00:00"); x.setMonth(x.getMonth() + +mo.dataset.tdMon); go(`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-01`); return; }
    if (t.closest("[data-td-all]")) { ui.tdAll = !ui.tdAll; renderCalendar(); return; }
    const ev = t.closest("[data-td-ev]"); if (ev) { ui.confirmEv = null; openEvents(ev.dataset.tdEv); return; }
    const pl = t.closest("[data-td-plan]"); if (pl) openPlan(pl.dataset.tdPlan);
  });
  page.addEventListener("submit", e => {
    if (!e.target.matches("[data-td-add]")) return;
    e.preventDefault();
    const inp = e.target.elements.title, title = inp.value.trim(); if (!title) { inp.focus(); return; }
    const id = newId("e");
    (state.events ||= {})[id] = { title, kind: "life", start: clSel(), end: null, note: "" };
    inp.value = ""; inp.blur(); save(); renderAll();
    toastUndo("Добавлено", () => { delete state.events[id]; save(); renderAll(); });
  });
}
