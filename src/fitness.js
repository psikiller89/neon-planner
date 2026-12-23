"use strict";
const EX_TYPES = [["", "Any exercise"], ["WALKING", "Walking"], ["RUNNING", "Running"], ["TREADMILL", "Treadmill"], ["BIKING", "Biking"], ["STATIONARY_BIKE", "Stationary bike"],
  ["SWIMMING", "Swimming"], ["STRENGTH_TRAINING", "Strength training"], ["WEIGHTLIFTING", "Weightlifting"], ["CALISTHENICS", "Calisthenics"], ["CIRCUIT_TRAINING", "Circuit training"],
  ["CORE_TRAINING", "Core training"], ["HIIT", "HIIT"], ["ELLIPTICAL", "Elliptical"], ["ROWING_MACHINE", "Rowing machine"], ["STAIRCLIMBER", "Stair climber"], ["YOGA", "Yoga"],
  ["PILATES", "Pilates"], ["STRETCHING", "Stretching"], ["HIKING", "Hiking"], ["DANCING", "Dancing"], ["BOXING", "Boxing"], ["MARTIAL_ARTS", "Martial arts"], ["CLIMBING", "Climbing"],
  ["TENNIS", "Tennis"], ["SOCCER", "Soccer"], ["BASKETBALL", "Basketball"], ["HOCKEY", "Hockey"], ["SKIING", "Skiing"], ["WORKOUT", "Workout"], ["OTHER", "Other"]];
const exLabel = (t, name) => EX_TYPES.find(x => x[0] === t)?.[1] || name || (t ? t.toLowerCase().replace(/_/g, " ").replace(/^./, c => c.toUpperCase()) : "Any exercise");
const num = n => n == null ? "—" : Number(n).toLocaleString();
const workoutsOn = k => (db.workouts[k] || []).slice().sort((a, b) => (a.time || "99").localeCompare(b.time || "99"));
const loggedOn = k => db.health?.exercises?.[k] || [];
const routineById = id => db.routines.find(r => r.id === id);
/* Pairs each planned workout with an exercise Google Health logged that day: same type first, then "any exercise" plans. */
function matchWorkouts(k) {
  const used = new Set(), m = new Map(), list = workoutsOn(k);
  for (const pass of [w => w.type, w => !w.type]) for (const w of list.filter(pass)) {
    const x = loggedOn(k).find(e => !used.has(e.id) && (!w.type || e.type === w.type));
    if (x) { used.add(x.id); m.set(w.id, x); }
  }
  return { m, extra: loggedOn(k).filter(e => !used.has(e.id)) };
}
const exText = x => `${exLabel(x.type, x.name)} · ${x.time}${x.minutes ? ` · ${x.minutes} min` : ""}${x.kcal != null ? ` · ${x.kcal} kcal` : ""}`;
function workoutRow(w, k, m) {
  const x = m.get(w.id), done = w.done || !!x;
  return `<div class="task wk ${done ? "done" : ""}" data-wid="${w.id}" data-wday="${k}" style="--pc:var(--green)">
    <input type="checkbox" ${done ? "checked" : ""} ${x ? "disabled title=\"Logged in Google Health\"" : ""}>
    <span class="t-time">${esc(w.time || "—")}</span>
    <div style="flex:1;min-width:0"><div class="t-title">${esc(w.name)}</div>
      <div class="t-meta"><span class="badge cat">${esc(exLabel(w.type))}</span>${w.minutes ? `<span class="badge">◷ ${w.minutes} min</span>` : ""}${x ? `<span class="badge gh" title="Logged in Google Health">✓ ${esc(`${x.time}${x.minutes ? ` · ${x.minutes} min` : ""}${x.kcal != null ? ` · ${x.kcal} kcal` : ""}`)}</span>` : ""}</div></div>
    <button class="icon-btn" data-wedit title="Edit">✎</button></div>`;
}
function bindWorkouts(r) {
  $$("[data-wid]", r).forEach(el => {
    const k = el.dataset.wday, w = (db.workouts[k] || []).find(x => x.id === el.dataset.wid); if (!w) return;
    $("input[type=checkbox]", el).onchange = e => { w.done = e.target.checked; save(); render(); };
    $("[data-wedit]", el).onclick = () => editWorkout(k, w);
  });
}
function editWorkout(k, w, isNew = false) {
  const opt = (list, v) => list.map(([key, l]) => `<option value="${key}" ${String(v ?? "") === key ? "selected" : ""}>${esc(l)}</option>`).join("");
  const routines = [["", "— None —"], ...db.routines.slice().sort((a, b) => a.name.localeCompare(b.name)).map(r => [r.id, r.name])];
  $("#modal .modal-box").innerHTML = `<h2>${isNew ? "Plan a workout" : "Edit workout"} · ${esc(fmtDay(k))}</h2>
    <label class="lbl">From routine</label><select id="wR" class="input">${opt(routines, w.routineId)}</select>
    <div class="grid2"><div><label class="lbl">Name</label><input id="wN" class="input" value="${esc(w.name)}" placeholder="Leg day, 5 km run…"></div><div><label class="lbl">Type (matched with Google Health)</label><select id="wT" class="input">${opt(EX_TYPES, w.type)}</select></div></div>
    <div class="grid2"><div><label class="lbl">Date</label><input id="wD" type="date" class="input" value="${k}"></div><div><label class="lbl">Time</label><input id="wH" type="time" class="input" value="${w.time || ""}"></div></div>
    <div class="grid2"><div><label class="lbl">Duration (min)</label><input id="wM" type="number" min="0" class="input" value="${w.minutes || ""}"></div><div><label class="lbl">Reminder</label><select id="wRem" class="input">${opt(REMIND, w.remind)}</select></div></div>
    <label class="lbl">Exercises / notes</label><textarea id="wX" class="input" rows="5" placeholder="3 × 10 squats&#10;3 × 12 push-ups">${esc(w.details || "")}</textarea>
    <p class="hint">When Google Health is connected, a workout is ticked off by itself once an exercise of the same type is logged that day.</p>
    <div class="modal-actions">${isNew ? "" : `<button class="btn danger" id="wDel">Delete</button>`}<button class="btn" id="wCancel">Cancel</button><button class="btn primary" id="wSave">Save</button></div>`;
  $("#modal").classList.remove("hidden"); $("#wN").focus();
  const close = () => $("#modal").classList.add("hidden");
  $("#wR").onchange = e => { const r = routineById(e.target.value); if (!r) return; $("#wN").value = r.name; $("#wT").value = r.type || ""; $("#wM").value = r.minutes || ""; $("#wX").value = r.details || ""; };
  $("#wCancel").onclick = close;
  const remove = day => { db.workouts[day] = (db.workouts[day] || []).filter(x => x !== w); if (!db.workouts[day].length) delete db.workouts[day]; };
  if (!isNew) $("#wDel").onclick = () => { if (!confirm(`Delete "${w.name}"?`)) return; remove(k); save(); close(); render(); };
  $("#wSave").onclick = () => {
    const name = $("#wN").value.trim() || exLabel($("#wT").value); const day = $("#wD").value || k;
    const remind = $("#wRem").value === "" ? null : Number($("#wRem").value), time = $("#wH").value;
    Object.assign(w, { name, routineId: $("#wR").value || null, type: $("#wT").value, time, minutes: Number($("#wM").value) || null, remind, details: $("#wX").value });
    if (!isNew) remove(k); (db.workouts[day] ??= []).push(w);
    if (remind != null && !time) toast("Add a time so the reminder can fire.");
    save(); close(); render();
  };
}
const newWorkout = () => ({ id: uid(), name: "", routineId: null, type: "", time: "", minutes: null, remind: null, details: "", done: false, created: Date.now() });
function editRoutine(r, isNew = false) {
  $("#modal .modal-box").innerHTML = `<h2>${isNew ? "New routine" : "Edit routine"}</h2>
    <div class="grid2"><div><label class="lbl">Name</label><input id="rtN" class="input" value="${esc(r.name)}" placeholder="Upper body, Morning run…"></div><div><label class="lbl">Type</label><select id="rtT" class="input">${EX_TYPES.map(([k, l]) => `<option value="${k}" ${r.type === k ? "selected" : ""}>${l}</option>`).join("")}</select></div></div>
    <label class="lbl">Duration (min)</label><input id="rtM" type="number" min="0" class="input" value="${r.minutes || ""}">
    <label class="lbl">Exercises (one per line)</label><textarea id="rtX" class="input" rows="7" placeholder="3 × 10 squats&#10;3 × 12 push-ups&#10;1 min plank">${esc(r.details || "")}</textarea>
    <div class="modal-actions">${isNew ? "" : `<button class="btn danger" id="rtDel">Delete</button>`}<button class="btn" id="rtCancel">Cancel</button><button class="btn primary" id="rtSave">Save</button></div>`;
  $("#modal").classList.remove("hidden"); $("#rtN").focus();
  const close = () => $("#modal").classList.add("hidden");
  $("#rtCancel").onclick = close;
  if (!isNew) $("#rtDel").onclick = () => { if (!confirm(`Delete "${r.name}"? Planned workouts keep their details.`)) return; db.routines = db.routines.filter(x => x !== r); save(); close(); render(); };
  $("#rtSave").onclick = () => {
    const name = $("#rtN").value.trim(); if (!name) { $("#rtN").focus(); return; }
    Object.assign(r, { name, type: $("#rtT").value, minutes: Number($("#rtM").value) || null, details: $("#rtX").value });
    if (isNew) db.routines.push(r); save(); close(); render();
  };
}
function syncedText() {
  const h = db.health; if (!h?.syncedAt) return "Not synced yet";
  return `Synced ${new Date(h.syncedAt).toLocaleString([], { weekday: "short", hour: "2-digit", minute: "2-digit" })}`;
}
async function syncNow() {
  toast("Syncing Google Health…"); const r = await window.planner.health.sync();
  toast(r.ok ? (r.errors?.length ? "Synced, but some data couldn't be read (see Fitness → Health)" : "Google Health synced") : r.error);
}
function bar(v, goal) { return goal ? `<div class="progress thin"><div style="width:${Math.min(100, (v || 0) / goal * 100)}%"></div></div>` : ""; }
function healthTodayPanel(k) {
  if (!ui.health?.connected) return `<div class="panel" style="padding:14px;margin-bottom:12px"><h3 class="panel-title">Health</h3>
    <div class="hint">Connect Google Health to see calories, steps and workouts here.</div><div class="row" style="margin-top:8px"><button class="btn small" id="htSetup">Connect in Settings</button></div></div>`;
  const d = db.health?.days?.[k] || {}, g = db.settings, net = d.kcalIn != null && d.kcalOut != null ? d.kcalIn - d.kcalOut : null;
  return `<div class="panel" style="padding:14px;margin-bottom:12px"><h3 class="panel-title">Health <button class="btn small" id="htSync" style="float:right" title="${esc(syncedText())}">⟳ Sync</button></h3>
    <div class="stat-grid">
      <div class="stat"><span class="sv burn">${num(d.kcalOut)}</span><span class="sl">kcal burned</span></div>
      <div class="stat"><span class="sv eat">${num(d.kcalIn)}</span><span class="sl">kcal eaten${g.kcalGoal ? ` / ${num(g.kcalGoal)}` : ""}</span>${bar(d.kcalIn, g.kcalGoal)}</div>
      <div class="stat"><span class="sv">${net == null ? "—" : (net > 0 ? "+" : "") + num(net)}</span><span class="sl">net kcal</span></div>
      <div class="stat"><span class="sv">${num(d.steps)}</span><span class="sl">steps${g.stepGoal ? ` / ${num(g.stepGoal)}` : ""}</span>${bar(d.steps, g.stepGoal)}</div>
      <div class="stat"><span class="sv">${num(d.activeMin)}</span><span class="sl">active min</span></div></div>
    <div class="hint" style="margin-top:6px">${esc(db.health?.error || syncedText())}</div></div>`;
}
function workoutsTodayPanel(k) {
  const { m, extra } = matchWorkouts(k), list = workoutsOn(k);
  return `<div class="panel" style="padding:14px;margin-bottom:12px"><h3 class="panel-title">Workouts <button class="btn small" id="wtAdd" style="float:right">+ Plan</button></h3>
    ${list.map(w => workoutRow(w, k, m)).join("") || `<div class="hint">No workout planned.</div>`}
    ${extra.length ? `<div class="hint" style="margin-top:6px">Also logged: ${extra.map(x => esc(exText(x))).join(", ")}</div>` : ""}</div>`;
}
function bindFitnessToday(r, k) {
  if ($("#htSetup", r)) $("#htSetup", r).onclick = () => go("settings");
  if ($("#htSync", r)) $("#htSync", r).onclick = syncNow;
  $("#wtAdd", r).onclick = () => editWorkout(k, newWorkout(), true);
  bindWorkouts(r);
}
function weekWorkoutsLine(k) {
  const { m } = matchWorkouts(k), list = workoutsOn(k);
  return list.length ? `<div class="t-meta" style="margin-top:4px">◆ ${list.map(w => `<span class="${w.done || m.has(w.id) ? "wk-done" : ""}">${esc((w.time ? w.time + " " : "") + w.name)}</span>`).join(" · ")}</div>` : "";
}
function healthChart(keys) {
  const days = db.health?.days || {}, max = Math.max(1, ...keys.flatMap(k => [days[k]?.kcalOut || 0, days[k]?.kcalIn || 0]));
  return `<div class="chart">${keys.map(k => { const d = days[k] || {};
    return `<div class="cbar" title="${esc(fmtDay(k))}: ${num(d.kcalOut)} burned, ${num(d.kcalIn)} eaten"><div class="cb-pair"><div class="cb burn" style="height:${(d.kcalOut || 0) / max * 100}%"></div><div class="cb eat" style="height:${(d.kcalIn || 0) / max * 100}%"></div></div>
      <div class="cl">${esc(parse(k).toLocaleDateString([], { weekday: "short" }))}<br>${parse(k).getDate()}</div></div>`; }).join("")}</div>
    <div class="row hint" style="gap:14px;margin-top:6px"><span><i class="dot burn"></i> Burned</span><span><i class="dot eat"></i> Eaten</span></div>`;
}
VIEWS.fitness = {
  html() {
    const tab = ui.fitTab || "week", ws = ui.fitWeek ||= weekStart(ymd(new Date())), today = ymd(new Date());
    const tabs = `<div class="tabs" style="margin-bottom:12px">${[["week", "Week plan"], ["routines", `Routines (${db.routines.length})`], ["health", "Health"]].map(([t, l]) => `<button class="tab ${tab === t ? "on" : ""}" data-ftab="${t}">${l}</button>`).join("")}</div>`;
    if (tab === "routines") return `${tabs}<div class="row" style="margin-bottom:12px"><span class="hint grow">Routines are reusable workouts you can drop into the week plan.</span><button class="btn primary" id="rtNew">+ New routine</button></div>
      <div class="recipe-grid">${db.routines.slice().sort((a, b) => a.name.localeCompare(b.name)).map(r => `<div class="panel recipe" data-rid="${r.id}"><div class="rc-name">${esc(r.name)}</div>
        <div class="t-meta"><span class="badge cat">${esc(exLabel(r.type))}</span>${r.minutes ? `<span class="badge">◷ ${r.minutes} min</span>` : ""}</div>
        <div class="hint">${esc((r.details || "").split("\n").filter(Boolean).slice(0, 3).join(" · "))}</div></div>`).join("") || `<div class="empty big">No routines yet.</div>`}</div>`;
    if (tab === "health") {
      if (!ui.health?.connected) return `${tabs}<div class="panel" style="padding:18px;max-width:640px"><h3 class="panel-title">Google Health</h3><p>Connect Google Health in Settings to see your calories, steps and logged exercises.</p><button class="btn primary" id="fhSetup">Go to Settings</button></div>`;
      const keys = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13)), days = db.health?.days || {};
      return `${tabs}<div class="day-head"><div class="day-title">Last 14 days</div><span class="hint">${esc(syncedText())}</span><button class="btn" id="fhSync">⟳ Sync now</button></div>
        ${db.health?.error ? `<div class="panel warn">${esc(db.health.error)}</div>` : ""}${(db.health?.errors || []).length ? `<div class="panel warn">Some data couldn't be read: ${esc(db.health.errors.join("; "))}</div>` : ""}
        <div class="panel" style="padding:14px;margin-bottom:12px"><h3 class="panel-title">Calories</h3>${healthChart(keys)}</div>
        <div class="panel" style="padding:14px"><table class="htable"><thead><tr><th>Day</th><th>Burned</th><th>Eaten</th><th>Net</th><th>Steps</th><th>Active min</th><th>Exercises</th></tr></thead><tbody>
        ${keys.slice().reverse().map(k => { const d = days[k] || {}, net = d.kcalIn != null && d.kcalOut != null ? d.kcalIn - d.kcalOut : null;
          return `<tr><td>${esc(parse(k).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" }))}</td><td>${num(d.kcalOut)}</td><td>${num(d.kcalIn)}</td><td>${net == null ? "—" : (net > 0 ? "+" : "") + num(net)}</td><td>${num(d.steps)}</td><td>${num(d.activeMin)}</td><td>${loggedOn(k).map(x => esc(exText(x))).join("<br>") || "—"}</td></tr>`; }).join("")}</tbody></table></div>`;
    }
    const days = weekDays(ws), planned = days.flatMap(k => workoutsOn(k).map(w => [k, w]));
    const doneN = planned.filter(([k, w]) => w.done || matchWorkouts(k).m.has(w.id)).length, mins = planned.reduce((a, [, w]) => a + (w.minutes || 0), 0);
    return `${tabs}<div class="day-head"><div class="day-title">Week of ${esc(parse(ws).toLocaleDateString([], { month: "long", day: "numeric" }))}</div>
      <button class="btn" id="fPrev">◀</button><button class="btn" id="fNow">This week</button><button class="btn" id="fNext">▶</button></div>
      <div class="hint" style="margin-bottom:4px">${doneN} of ${planned.length} workouts done · ${mins} min planned</div><div class="progress"><div style="width:${planned.length ? doneN / planned.length * 100 : 0}%"></div></div>
      <div class="fit-grid">${days.map(k => { const { m, extra } = matchWorkouts(k);
        return `<div class="fit-day ${k === today ? "today" : ""}"><div class="mh ${k === today ? "mh-today" : ""}">${esc(parse(k).toLocaleDateString([], { weekday: "short", day: "numeric" }))}</div>
          ${workoutsOn(k).map(w => { const done = w.done || m.has(w.id); return `<div class="fit-card ${done ? "done" : ""}" data-fday="${k}" data-fid="${w.id}"><div class="fc-name">${done ? "✓ " : ""}${esc(w.name)}</div><div class="hint">${esc([w.time, exLabel(w.type), w.minutes ? w.minutes + " min" : ""].filter(Boolean).join(" · "))}</div></div>`; }).join("")}
          ${extra.map(x => `<div class="fit-card logged" title="Logged in Google Health"><div class="fc-name">✓ ${esc(exLabel(x.type, x.name))}</div><div class="hint">${esc(`${x.time}${x.minutes ? " · " + x.minutes + " min" : ""}`)}</div></div>`).join("")}
          <button class="fit-add" data-fadd="${k}">+</button></div>`; }).join("")}</div>
      <div class="row" style="margin-top:12px"><button class="btn" id="fCopy">Copy last week</button><button class="btn danger" id="fClr">Clear this week</button></div>`;
  },
  mount(r) {
    $$("[data-ftab]", r).forEach(b => b.onclick = () => { ui.fitTab = b.dataset.ftab; render(); });
    const shift = n => { ui.fitWeek = addDays(ui.fitWeek, 7 * n); render(); };
    if ($("#fPrev", r)) { $("#fPrev", r).onclick = () => shift(-1); $("#fNext", r).onclick = () => shift(1); $("#fNow", r).onclick = () => { ui.fitWeek = weekStart(ymd(new Date())); render(); }; }
    $$("[data-fadd]", r).forEach(b => b.onclick = () => editWorkout(b.dataset.fadd, newWorkout(), true));
    $$("[data-fid]", r).forEach(c => c.onclick = () => editWorkout(c.dataset.fday, db.workouts[c.dataset.fday].find(w => w.id === c.dataset.fid)));
    if ($("#fCopy", r)) $("#fCopy", r).onclick = () => {
      const days = weekDays(ui.fitWeek), prev = weekDays(addDays(ui.fitWeek, -7));
      if (!prev.some(k => db.workouts[k])) return toast("Nothing planned last week.");
      if (days.some(k => db.workouts[k]) && !confirm("Replace this week's workouts with last week's?")) return;
      days.forEach((k, i) => { delete db.workouts[k]; if (db.workouts[prev[i]]) db.workouts[k] = db.workouts[prev[i]].map(w => ({ ...structuredClone(w), id: uid(), done: false, created: Date.now() })); });
      save(); render(); toast("Copied last week");
    };
    if ($("#fClr", r)) $("#fClr", r).onclick = () => { if (!confirm("Clear all workouts this week?")) return; weekDays(ui.fitWeek).forEach(k => delete db.workouts[k]); save(); render(); };
    if ($("#rtNew", r)) $("#rtNew", r).onclick = () => editRoutine({ id: uid(), name: "", type: "", minutes: null, details: "" }, true);
    $$("[data-rid]", r).forEach(c => c.onclick = () => editRoutine(routineById(c.dataset.rid)));
    if ($("#fhSync", r)) $("#fhSync", r).onclick = syncNow;
    if ($("#fhSetup", r)) $("#fhSetup", r).onclick = () => go("settings");
  }
};
const SETUP_URLS = { api: "https://console.cloud.google.com/flows/enableapi?apiid=health.googleapis.com", client: "https://console.cloud.google.com/auth/overview/personal?clientType=desktop" };
function healthSettingsHtml() {
  const st = ui.health || {}, g = db.settings;
  return `<h3 class="panel-title" style="margin-top:20px">Google Health</h3>
    ${st.connected ? `<p>Connected. ${esc(syncedText())}. Neon Planner syncs every 30 minutes while it's running.</p>
      <div class="row"><button class="btn" id="ghSync">⟳ Sync now</button><button class="btn danger" id="ghOff">Disconnect</button></div>`
    : `<p class="hint">Read-only access to your calories, food log, steps and exercises in the Google Health app. Google needs your own free Client ID for this; the README's "Connect Google Health" section has the steps.</p>
      <label class="lbl">Client ID</label><input id="ghId" class="input" value="${esc(st.clientId || "")}" placeholder="…apps.googleusercontent.com">
      <label class="lbl">Client secret</label><input id="ghSecret" type="password" class="input" placeholder="${st.hasSecret ? "Saved — leave empty to keep it" : "GOCSPX-…"}">
      <div class="row" style="margin-top:10px"><button class="btn primary" id="ghOn">Connect Google Health</button><button class="btn" id="ghApi">1. Turn on the API</button><button class="btn" id="ghClient">2. Create Client ID</button></div>`}
    <div class="grid2" style="margin-top:8px"><div><label class="lbl">Daily calorie goal (eaten)</label><input id="ghKcal" type="number" min="0" class="input" value="${g.kcalGoal || ""}" placeholder="e.g. 2200"></div>
      <div><label class="lbl">Daily step goal</label><input id="ghSteps" type="number" min="0" class="input" value="${g.stepGoal || ""}" placeholder="e.g. 8000"></div></div>`;
}
function bindHealthSettings(r) {
  $("#ghKcal", r).onchange = e => { db.settings.kcalGoal = Number(e.target.value) || null; save(); };
  $("#ghSteps", r).onchange = e => { db.settings.stepGoal = Number(e.target.value) || null; save(); };
  if ($("#ghApi", r)) { $("#ghApi", r).onclick = () => window.planner.openUrl(SETUP_URLS.api); $("#ghClient", r).onclick = () => window.planner.openUrl(SETUP_URLS.client); }
  if ($("#ghOn", r)) $("#ghOn", r).onclick = async () => {
    const b = $("#ghOn", r); b.disabled = true; b.textContent = "Waiting for Google sign-in in your browser…";
    const res = await window.planner.health.connect($("#ghId", r).value, $("#ghSecret", r).value);
    ui.health = res.status; toast(res.ok ? "Google Health connected" : res.error); render();
  };
  if ($("#ghSync", r)) $("#ghSync", r).onclick = syncNow;
  if ($("#ghOff", r)) $("#ghOff", r).onclick = async () => { if (!confirm("Disconnect Google Health? Synced data is removed from the planner.")) return; ui.health = await window.planner.health.disconnect(); db.health = null; render(); };
}
