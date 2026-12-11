import { CONFIG } from "./config.js";
import { createStore } from "./store.js";

// ───────────────────────── Hilfsfunktionen ─────────────────────────
const $app = document.getElementById("app");
const WD = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const WD_LONG = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
const MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const TYPE_LABEL = { termin: "Termin", schicht: "Schicht", urlaub: "Urlaub" };

const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
const today = () => ymd(new Date());
const fmtShort = (s) => { const d = parse(s); return `${WD[(d.getDay() + 6) % 7]}, ${pad(d.getDate())}.${pad(d.getMonth() + 1)}.`; };
const fmtLong = (s) => { const d = parse(s); return `${WD_LONG[d.getDay()]}, ${d.getDate()}. ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = () => Math.random().toString(36).slice(2, 9);

let toastTimer;
function toast(msg, ms = 3200) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), ms);
}

// ───────────────────────── Zustand ─────────────────────────
const S = {
  store: null,
  user: null,
  settings: null,
  entries: [],
  view: localStorage.getItem("uk-view") || "month",
  cursor: (() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); })(),
  selected: today(),
  hidden: new Set(JSON.parse(localStorage.getItem("uk-hidden") || "[]")),
  paint: null, // { person, tpl }
  loadError: null,
};
const me = () => S.store?.me;
const partner = () => (me() === "a" ? "b" : "a");
const nameOf = (p) => (p === "both" ? "Gemeinsam" : S.settings.names[p] || p);
const ownerLabel = (p) => (p === "both" ? "Gemeinsam" : p === me() ? `Ich (${nameOf(p)})` : nameOf(p));
const initial = (p) => (p === "both" ? "" : (nameOf(p)[0] || "?").toUpperCase());
const shiftById = (id) => S.settings.shifts.find((t) => t.id === id);

function colorOf(e) {
  if (e.type === "urlaub") return S.settings.colors.urlaub;
  if (e.type === "schicht") return shiftById(e.shiftId)?.color || e.color || "#888";
  return S.settings.colors[e.owner] || "#888";
}
const shortOf = (e) => shiftById(e.shiftId)?.short || e.short || "?";
const titleOf = (e) => (e.type === "schicht" ? shiftById(e.shiftId)?.name || e.title : e.title) || TYPE_LABEL[e.type];
const timeOf = (e) => (e.allDay || e.type === "urlaub" ? "ganztägig" : [e.start, e.end].filter(Boolean).join(" – ") || "");

const ORDER = { urlaub: 0, schicht: 1, termin: 2 };
function entriesOn(day, all = false) {
  return S.entries
    .filter((e) => e.date && e.date <= day && (e.endDate || e.date) >= day && (all || !S.hidden.has(e.owner)))
    .sort((x, y) => ORDER[x.type] - ORDER[y.type] || (x.allDay ? -1 : 0) - (y.allDay ? -1 : 0) || (x.start || "").localeCompare(y.start || ""));
}

// ───────────────────────── Start ─────────────────────────
async function boot() {
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch((e) => console.warn("SW:", e));
  const d = new URLSearchParams(location.search).get("d");
  if (d && /^\d{4}-\d{2}-\d{2}$/.test(d)) { S.selected = d; const p = parse(d); S.cursor = new Date(p.getFullYear(), p.getMonth(), 1); }

  try {
    S.store = await createStore(CONFIG);
  } catch (e) {
    $app.innerHTML = `<div class="login"><h1>Verbindung fehlgeschlagen</h1><p class="hint">${esc(e.message)}</p><button class="btn" onclick="location.reload()">Erneut versuchen</button></div>`;
    return;
  }
  S.store.onAuth((user) => {
    S.user = user;
    S.entries = [];
    S.settings = null;
    if (!user) return renderLogin();
    if (!user.person) return renderUnknownUser();
    S.store.onSettings((s) => { S.settings = s; render(); });
    S.store.onEntries((entries, incoming) => {
      S.entries = entries;
      S.loadError = null;
      render();
      if (incoming.length) announce(incoming);
    }, (err) => { S.loadError = err; render(); });
  });
}

function announce(list) {
  const who = nameOf(list[0].createdBy);
  if (list.length === 1) toast(`${who} hat eingetragen: ${titleOf(list[0])} (${fmtShort(list[0].date)})`, 4500);
  else toast(`${who} hat ${list.length} neue Einträge gemacht`, 4500);
}

// ───────────────────────── Login ─────────────────────────
function renderLogin(errMsg = "") {
  $app.innerHTML = `
  <form class="login" id="loginForm">
    <img class="logo" src="icons/icon-192.png" alt="">
    <h1>Unser Kalender</h1>
    <p class="hint">Melde dich mit deinem Konto an.</p>
    <div class="field"><label>E-Mail</label><input class="input" name="email" type="email" autocomplete="username" required></div>
    <div class="field"><label>Passwort</label><input class="input" name="pw" type="password" autocomplete="current-password" required></div>
    <div class="err">${esc(errMsg)}</div>
    <button class="btn" type="submit">Anmelden</button>
  </form>`;
  document.getElementById("loginForm").onsubmit = async (ev) => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    const btn = ev.target.querySelector("button");
    btn.disabled = true;
    try {
      await S.store.login(f.get("email"), f.get("pw"));
    } catch (e) {
      const code = e.code || "";
      renderLogin(code.includes("invalid") || code.includes("wrong") || code.includes("not-found")
        ? "E-Mail oder Passwort falsch." : code.includes("too-many") ? "Zu viele Versuche – bitte kurz warten." : `Anmeldung fehlgeschlagen (${code || e.message}).`);
    }
  };
}

function renderUnknownUser() {
  $app.innerHTML = `<div class="login"><h1>Konto nicht zugeordnet</h1>
    <p class="hint">Das Konto <b>${esc(S.user.email)}</b> steht nicht in <code>config.js</code> unter <code>members</code>. Trage dort beide E-Mail-Adressen ein.</p>
    <button class="btn secondary" id="lo">Abmelden</button></div>`;
  document.getElementById("lo").onclick = () => S.store.logout();
}

// ───────────────────────── Hauptansicht ─────────────────────────
function render() {
  if (!S.settings) { $app.innerHTML = `<div class="loading">Lade Kalender …</div>`; return; }
  const c = S.settings.colors;
  document.documentElement.style.setProperty("--pa", c.a);
  document.documentElement.style.setProperty("--pb", c.b);
  const y = S.cursor.getFullYear(), m = S.cursor.getMonth();

  const chips = ["a", "b", "both"].map((p) => `
    <button class="chip ${S.hidden.has(p) ? "off" : ""}" data-act="toggle" data-p="${p}">
      <span class="dot" style="background:${c[p]}"></span>${esc(p === me() ? nameOf(p) + " (ich)" : nameOf(p))}
    </button>`).join("") + `<span class="chip"><span class="dot" style="background:${c.urlaub}"></span>Urlaub</span>`;

  $app.innerHTML = `
    ${S.store.mode === "demo" ? `<div class="demo-banner">Demo-Modus: Daten bleiben nur auf diesem Gerät. Einrichtung siehe ANLEITUNG.md</div>` : ""}
    ${S.loadError ? `<div class="demo-banner">Keine Berechtigung für die Datenbank – stimmen die E-Mails in firestore.rules?</div>` : ""}
    <header class="top">
      <div class="top-row">
        <button class="icon-btn" data-act="prev" aria-label="Vorheriger Monat">‹</button>
        <h1>${MONTHS[m]} ${y}</h1>
        <button class="icon-btn" data-act="next" aria-label="Nächster Monat">›</button>
      </div>
      <div class="top-row" style="margin-top:4px">
        <button class="pill-btn" data-act="today">Heute</button>
        <button class="pill-btn" data-act="view">${S.view === "month" ? "☰ Liste" : "▦ Monat"}</button>
        <span style="flex:1"></span>
        <button class="icon-btn" data-act="settings" aria-label="Einstellungen">⚙︎</button>
      </div>
      <div class="legend">${chips}</div>
    </header>
    <main id="main">${S.view === "month" ? monthHTML(y, m) : listHTML(y, m)}</main>
    ${S.paint ? paintHTML() + `<div class="paint-space"></div>` : `
      <button class="paint-btn" data-act="paint">▦ Schichten eintragen</button>
      <button class="fab" data-act="new" aria-label="Neuer Eintrag">+</button>`}
  `;
}

function evHTML(e) {
  const col = colorOf(e);
  const who = e.owner === "both" ? `<span class="who both"></span>` : `<span class="who" style="--p:${S.settings.colors[e.owner]}">${esc(initial(e.owner))}</span>`;
  if (e.type === "schicht") return `<div class="ev schicht" style="--c:${col}">${who}<span class="t">${esc(shortOf(e))}</span></div>`;
  if (e.type === "urlaub") return `<div class="ev urlaub" style="--c:${col}">${who}<span class="t">${esc(e.title || "Urlaub")}</span></div>`;
  return `<div class="ev termin" style="--c:${col}"><span class="t">${esc(e.title)}</span></div>`;
}

function monthHTML(y, m) {
  const first = new Date(y, m, 1);
  const start = addDays(ymd(first), -((first.getDay() + 6) % 7));
  const last = new Date(y, m + 1, 0);
  const cells = Math.ceil((((first.getDay() + 6) % 7) + last.getDate()) / 7) * 7;
  const t = today();
  let html = `<div class="weekdays">${WD.map((w) => `<div>${w}</div>`).join("")}</div><div class="grid">`;
  for (let i = 0; i < cells; i++) {
    const day = addDays(start, i);
    const d = parse(day);
    const list = entriesOn(day);
    const max = 4;
    const shown = list.length > max ? list.slice(0, max - 1) : list;
    html += `<button class="day ${d.getMonth() !== m ? "other" : ""} ${day === t ? "today" : ""} ${day === S.selected && !S.paint ? "sel" : ""} ${d.getDay() % 6 === 0 ? "we" : ""}" data-act="day" data-d="${day}">
      <div class="num"><span>${d.getDate()}</span></div>
      ${shown.map(evHTML).join("")}
      ${list.length > shown.length ? `<div class="more">+${list.length - shown.length} weitere</div>` : ""}
    </button>`;
  }
  return html + `</div>`;
}

function itemHTML(e) {
  const col = colorOf(e);
  const badge = e.type === "schicht" ? esc(shortOf(e)) : e.type === "urlaub" ? "🌴" : esc(initial(e.owner) || "♥");
  const range = e.endDate && e.endDate !== e.date ? ` · ${fmtShort(e.date)} – ${fmtShort(e.endDate)}` : "";
  return `<button class="item" style="--c:${col}" data-act="edit" data-id="${e.id}">
    <span class="badge">${badge}</span>
    <span class="body">
      <div class="title">${esc(titleOf(e))}<span class="owner-tag" style="--p:${e.owner === "both" ? S.settings.colors.both : S.settings.colors[e.owner]}">${esc(ownerLabel(e.owner))}</span></div>
      <div class="sub">${[TYPE_LABEL[e.type], timeOf(e)].filter(Boolean).map(esc).join(" · ")}${range}${e.note ? " · " + esc(e.note) : ""}</div>
    </span>
  </button>`;
}

function listHTML(y, m) {
  const days = new Date(y, m + 1, 0).getDate();
  const t = today();
  let html = "";
  for (let i = 1; i <= days; i++) {
    const day = ymd(new Date(y, m, i));
    // Mehrtägige Einträge nur am ersten (sichtbaren) Tag zeigen
    const list = entriesOn(day).filter((e) => !e.endDate || e.date === day || i === 1);
    if (!list.length) continue;
    html += `<div class="list-day ${day === t ? "today" : ""}">${fmtLong(day)}${day === t ? " · Heute" : ""}</div>${list.map(itemHTML).join("")}`;
  }
  return `<div class="list">${html || `<div class="empty">Keine Einträge in diesem Monat.</div>`}</div>`;
}

function paintHTML() {
  const p = S.paint;
  const persons = ["a", "b"].map((k) => `<button class="${p.person === k ? "on" : ""}" data-c style="--c:${S.settings.colors[k]}" data-act="paint-person" data-p="${k}">${esc(k === me() ? "Ich" : nameOf(k))}</button>`).join("");
  const tpls = S.settings.shifts.map((t) => `
    <button class="tpl ${p.tpl === t.id ? "on" : ""}" style="--c:${t.color}" data-act="paint-tpl" data-id="${t.id}">
      <span class="sq">${esc(t.short)}</span><span>${esc(t.name)}</span>
    </button>`).join("") + `
    <button class="tpl ${p.tpl === "frei" ? "on" : ""}" style="--c:#8a93a8" data-act="paint-tpl" data-id="frei"><span class="sq">✕</span><span>Frei / löschen</span></button>`;
  return `<div class="paint">
    <div class="paint-head"><span>Schicht wählen, dann Tage antippen</span><button class="done" data-act="paint-done">Fertig</button></div>
    <div class="seg" style="margin-bottom:8px">${persons}</div>
    <div class="tpl-row">${tpls}</div>
  </div>`;
}

// ───────────────────────── Aktionen ─────────────────────────
$app.addEventListener("click", (ev) => {
  const el = ev.target.closest("[data-act]");
  if (!el) return;
  const act = el.dataset.act;
  if (act === "prev" || act === "next") { S.cursor = new Date(S.cursor.getFullYear(), S.cursor.getMonth() + (act === "next" ? 1 : -1), 1); render(); }
  else if (act === "today") { const d = new Date(); S.cursor = new Date(d.getFullYear(), d.getMonth(), 1); S.selected = today(); render(); }
  else if (act === "view") { S.view = S.view === "month" ? "list" : "month"; localStorage.setItem("uk-view", S.view); render(); }
  else if (act === "toggle") {
    const p = el.dataset.p;
    S.hidden.has(p) ? S.hidden.delete(p) : S.hidden.add(p);
    localStorage.setItem("uk-hidden", JSON.stringify([...S.hidden]));
    render();
  }
  else if (act === "settings") openSettings();
  else if (act === "new") openEditor({ date: S.selected, type: "termin" });
  else if (act === "paint") {
    if (!S.settings.shifts.length) { toast("Lege zuerst in den Einstellungen Schichtarten an."); return; }
    S.paint = { person: me(), tpl: S.settings.shifts[0].id };
    if (S.view !== "month") S.view = "month";
    render();
  }
  else if (act === "paint-done") { S.paint = null; render(); }
  else if (act === "paint-person") { S.paint.person = el.dataset.p; render(); }
  else if (act === "paint-tpl") { S.paint.tpl = el.dataset.id; render(); }
  else if (act === "day") {
    const day = el.dataset.d;
    if (S.paint) return paintDay(day);
    S.selected = day;
    render();
    openDay(day);
  }
  else if (act === "edit") { const e = S.entries.find((x) => x.id === el.dataset.id); if (e) openEditor({ entry: e }); }
});

// Wischen zum Monatswechsel
let touchX = null, touchY = null;
$app.addEventListener("touchstart", (e) => { if (e.target.closest(".paint")) return; touchX = e.touches[0].clientX; touchY = e.touches[0].clientY; }, { passive: true });
$app.addEventListener("touchend", (e) => {
  if (touchX === null) return;
  const dx = e.changedTouches[0].clientX - touchX, dy = e.changedTouches[0].clientY - touchY;
  touchX = null;
  if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) {
    S.cursor = new Date(S.cursor.getFullYear(), S.cursor.getMonth() + (dx < 0 ? 1 : -1), 1);
    render();
  }
}, { passive: true });

function paintDay(day) {
  const { person, tpl } = S.paint;
  const existing = S.entries.filter((e) => e.type === "schicht" && e.owner === person && e.date === day);
  if (tpl === "frei") {
    existing.forEach((e) => S.store.deleteEntry(e.id));
    if (existing.length) toast(`${fmtShort(day)}: frei`, 1500);
    return;
  }
  if (existing.some((e) => e.shiftId === tpl)) {
    existing.forEach((e) => S.store.deleteEntry(e.id));
    toast(`${fmtShort(day)}: entfernt`, 1500);
    return;
  }
  existing.forEach((e) => S.store.deleteEntry(e.id));
  const t = shiftById(tpl);
  S.store.saveEntry(shiftEntry(t, person, day));
}

function shiftEntry(t, person, day, extra = {}) {
  return {
    type: "schicht", owner: person, shiftId: t.id, title: t.name, short: t.short, color: t.color,
    date: day, endDate: null, allDay: false, start: t.start || "", end: t.end || "", note: "", ...extra,
  };
}

// ───────────────────────── Dialoge ─────────────────────────
function openSheet(html, onMount) {
  const ov = document.createElement("div");
  ov.className = "overlay";
  ov.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}</div>`;
  const close = () => ov.remove();
  ov.addEventListener("click", (e) => { if (e.target === ov || e.target.closest("[data-close]")) close(); });
  document.body.appendChild(ov);
  onMount?.(ov.querySelector(".sheet"), close);
  return close;
}

function openDay(day) {
  const list = entriesOn(day, true);
  openSheet(`
    <div class="sheet-head"><h2>${fmtLong(day)}</h2><button class="icon-btn" data-close aria-label="Schließen">✕</button></div>
    ${list.length ? list.map(itemHTML).join("") : `<div class="empty" style="padding:16px">Noch nichts eingetragen.</div>`}
    <div class="row2" style="grid-template-columns:1fr 1fr 1fr;margin-top:10px">
      <button class="btn" data-new="termin">+ Termin</button>
      <button class="btn" data-new="schicht" style="background:${S.settings.shifts[0]?.color || "#f2a516"}">+ Schicht</button>
      <button class="btn" data-new="urlaub" style="background:${S.settings.colors.urlaub}">+ Urlaub</button>
    </div>`, (sheet, close) => {
    sheet.addEventListener("click", (ev) => {
      const n = ev.target.closest("[data-new]");
      const ed = ev.target.closest("[data-act=edit]");
      if (n) { close(); openEditor({ date: day, type: n.dataset.new }); }
      if (ed) { close(); const e = S.entries.find((x) => x.id === ed.dataset.id); if (e) openEditor({ entry: e }); }
    });
  });
}

function openEditor({ entry, date, type }) {
  const isNew = !entry;
  const f = entry ? { ...entry } : {
    type: type || "termin",
    owner: type === "schicht" ? me() : type === "urlaub" ? me() : "both",
    title: type === "urlaub" ? "Urlaub" : "",
    date: date || today(),
    endDate: null,
    allDay: type === "urlaub",
    start: "", end: "",
    shiftId: S.settings.shifts[0]?.id || "",
    note: "",
  };
  if (f.type === "schicht" && isNew) { const t = shiftById(f.shiftId); if (t) { f.start = t.start; f.end = t.end; } }

  openSheet(`<div id="ed"></div>`, (sheet, close) => {
    const box = sheet.querySelector("#ed");
    const draw = () => {
      const owners = (f.type === "schicht" ? ["a", "b"] : ["a", "b", "both"]).map((p) =>
        `<button type="button" class="${f.owner === p ? "on" : ""}" data-c style="--c:${S.settings.colors[p]}" data-owner="${p}">${esc(p === "both" ? "Gemeinsam" : p === me() ? "Ich" : nameOf(p))}</button>`).join("");
      const types = ["termin", "schicht", "urlaub"].map((t) => `<button type="button" class="${f.type === t ? "on" : ""}" data-type="${t}">${TYPE_LABEL[t]}</button>`).join("");
      const shiftOpts = S.settings.shifts.map((t) => `<option value="${t.id}" ${f.shiftId === t.id ? "selected" : ""}>${esc(t.short)} – ${esc(t.name)} (${esc(t.start)}–${esc(t.end)})</option>`).join("");
      box.innerHTML = `
        <div class="sheet-head"><h2>${isNew ? "Neuer Eintrag" : "Eintrag bearbeiten"}</h2><button class="icon-btn" data-close aria-label="Schließen">✕</button></div>
        <div class="field"><div class="seg">${types}</div></div>
        <div class="field"><span class="lbl">Für wen?</span><div class="seg">${owners}</div></div>
        ${f.type === "schicht" ? `
          <div class="field"><label>Schicht</label><select class="input" name="shiftId">${shiftOpts || `<option value="">Keine Schichtarten angelegt</option>`}</select></div>
        ` : `
          <div class="field"><label>Titel</label><input class="input" name="title" value="${esc(f.title)}" placeholder="${f.type === "urlaub" ? "Urlaub" : "z. B. Abendessen bei Mama"}"></div>
        `}
        <div class="row2">
          <div class="field"><label>${f.type === "schicht" ? "Datum" : "Von"}</label><input class="input" type="date" name="date" value="${esc(f.date)}"></div>
          ${f.type !== "schicht" ? `<div class="field"><label>Bis (optional)</label><input class="input" type="date" name="endDate" value="${esc(f.endDate || "")}" min="${esc(f.date)}"></div>` : "<div></div>"}
        </div>
        ${f.type === "termin" ? `<label class="switch">Ganztägig <input type="checkbox" name="allDay" ${f.allDay ? "checked" : ""}></label>` : ""}
        ${(f.type === "termin" && !f.allDay) || f.type === "schicht" ? `
          <div class="row2">
            <div class="field"><label>Beginn</label><input class="input" type="time" name="start" value="${esc(f.start)}"></div>
            <div class="field"><label>Ende</label><input class="input" type="time" name="end" value="${esc(f.end)}"></div>
          </div>` : ""}
        <div class="field"><label>Notiz</label><textarea class="input" name="note" placeholder="optional">${esc(f.note)}</textarea></div>
        <div class="err" id="err"></div>
        <button class="btn" id="save">${isNew ? "Eintragen" : "Speichern"}</button>
        ${isNew ? "" : `<button class="btn danger" id="del">Löschen</button>`}
      `;
    };
    draw();

    box.addEventListener("input", (ev) => {
      const el = ev.target;
      if (!el.name) return;
      f[el.name] = el.type === "checkbox" ? el.checked : el.value;
      if (el.name === "allDay") draw();
      if (el.name === "shiftId") { const t = shiftById(el.value); if (t) { f.start = t.start; f.end = t.end; draw(); } }
    });
    box.addEventListener("click", async (ev) => {
      const t = ev.target.closest("[data-type]");
      const o = ev.target.closest("[data-owner]");
      if (t) {
        f.type = t.dataset.type;
        if (f.type === "schicht") {
          if (f.owner === "both") f.owner = me();
          const tp = shiftById(f.shiftId) || S.settings.shifts[0];
          if (tp) { f.shiftId = tp.id; f.start = tp.start; f.end = tp.end; }
          f.endDate = null;
        }
        if (f.type === "urlaub") { f.allDay = true; if (!f.title) f.title = "Urlaub"; }
        if (f.type === "termin" && f.title === "Urlaub") f.title = "";
        draw();
      }
      if (o) { f.owner = o.dataset.owner; draw(); }
      if (ev.target.id === "save") {
        const err = box.querySelector("#err");
        if (!f.date) return (err.textContent = "Bitte ein Datum wählen.");
        if (f.type === "termin" && !f.title.trim()) return (err.textContent = "Bitte einen Titel eingeben.");
        if (f.endDate && f.endDate < f.date) return (err.textContent = "„Bis“ liegt vor „Von“.");
        if (f.type === "schicht" && !shiftById(f.shiftId)) return (err.textContent = "Bitte eine Schicht wählen.");
        let data;
        if (f.type === "schicht") {
          data = shiftEntry(shiftById(f.shiftId), f.owner, f.date, { start: f.start || "", end: f.end || "", note: f.note || "" });
        } else {
          data = {
            type: f.type, owner: f.owner, title: (f.title || "").trim() || (f.type === "urlaub" ? "Urlaub" : ""),
            date: f.date, endDate: f.endDate && f.endDate !== f.date ? f.endDate : null,
            allDay: f.type === "urlaub" ? true : !!f.allDay,
            start: f.type === "urlaub" || f.allDay ? "" : f.start || "", end: f.type === "urlaub" || f.allDay ? "" : f.end || "",
            shiftId: null, note: f.note || "",
          };
        }
        if (!isNew) data.id = entry.id;
        try {
          await S.store.saveEntry(data);
          close();
          toast(isNew ? "Eingetragen ✓" : "Gespeichert ✓", 1500);
        } catch (e) { err.textContent = "Speichern fehlgeschlagen: " + e.message; }
      }
      if (ev.target.id === "del") {
        if (!confirm("Diesen Eintrag wirklich löschen?")) return;
        await S.store.deleteEntry(entry.id);
        close();
        toast("Gelöscht", 1500);
      }
    });
  });
}

// ───────────────────────── Einstellungen ─────────────────────────
function pushSectionHTML() {
  const st = S.store;
  if (st.mode === "demo") return `<p class="hint">Push-Benachrichtigungen gibt es erst, wenn Firebase eingerichtet ist (siehe ANLEITUNG.md).</p>`;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  if (ios && !standalone) return `<p class="hint">Auf dem iPhone: zuerst in Safari auf <b>Teilen → Zum Home-Bildschirm</b> tippen und die App von dort öffnen. Dann kannst du hier Benachrichtigungen aktivieren.</p>`;
  if (!st.pushSupported()) return `<p class="hint">Dieser Browser unterstützt keine Push-Benachrichtigungen${CONFIG.vapidKey ? "" : " (oder vapidKey fehlt in config.js)"}.</p>`;
  if (st.pushEnabled()) return `<p class="hint">✓ Aktiv auf diesem Gerät. Du bekommst eine Nachricht, wenn ${esc(nameOf(partner()))} etwas einträgt.</p><button class="btn secondary" id="pushOff">Auf diesem Gerät deaktivieren</button>`;
  if ("Notification" in window && Notification.permission === "denied") return `<p class="hint">Benachrichtigungen wurden blockiert. Erlaube sie in den Geräte-Einstellungen für diese App.</p>`;
  return `<p class="hint">Bekomme eine Nachricht, wenn ${esc(nameOf(partner()))} einen neuen Eintrag macht.</p><button class="btn" id="pushOn">🔔 Benachrichtigungen aktivieren</button>`;
}

function openSettings() {
  const s = structuredClone(S.settings);
  openSheet(`<div id="st"></div>`, (sheet, close) => {
    const box = sheet.querySelector("#st");
    const draw = () => {
      box.innerHTML = `
        <div class="sheet-head"><h2>Einstellungen</h2><button class="icon-btn" data-close aria-label="Schließen">✕</button></div>

        <div class="section">Namen</div>
        <div class="row2">
          <div class="field"><label>Person 1${me() === "a" ? " (du)" : ""}</label><input class="input" data-k="names.a" value="${esc(s.names.a)}"></div>
          <div class="field"><label>Person 2${me() === "b" ? " (du)" : ""}</label><input class="input" data-k="names.b" value="${esc(s.names.b)}"></div>
        </div>

        <div class="section">Farben</div>
        ${[["a", `Termine von ${s.names.a}`], ["b", `Termine von ${s.names.b}`], ["both", "Gemeinsame Termine"], ["urlaub", "Urlaub"]].map(([k, l]) =>
          `<label class="color-row"><span>${esc(l)}</span><input type="color" data-k="colors.${k}" value="${esc(s.colors[k])}"></label>`).join("")}

        <div class="section">Schichten / Arbeitszeiten</div>
        ${s.shifts.map((t, i) => `
          <div class="tpl-edit">
            <input class="input" data-t="${i}.name" value="${esc(t.name)}" placeholder="Name">
            <input class="input" data-t="${i}.short" value="${esc(t.short)}" maxlength="3" placeholder="Kürzel" style="text-align:center">
            <input type="color" data-t="${i}.color" value="${esc(t.color)}">
            <div class="times"><input class="input" type="time" data-t="${i}.start" value="${esc(t.start)}"> – <input class="input" type="time" data-t="${i}.end" value="${esc(t.end)}"></div>
            <button class="del" data-deltpl="${i}" aria-label="Schichtart entfernen">✕</button>
          </div>`).join("")}
        <button class="btn secondary" id="addTpl">+ Schichtart hinzufügen</button>
        <button class="btn" id="saveSet">Einstellungen speichern</button>

        <div class="section">Benachrichtigungen</div>
        <div id="pushBox">${pushSectionHTML()}</div>

        <div class="section">Konto</div>
        ${S.store.mode === "demo" ? `
          <p class="hint">Zum Ausprobieren: Wer bist du auf diesem Gerät? (Öffne die Seite in einem zweiten Tab als andere Person, um den Abgleich zu testen.)</p>
          <div class="seg">${["a", "b"].map((p) => `<button class="${me() === p ? "on" : ""}" data-c style="--c:${s.colors[p]}" data-me="${p}">${esc(s.names[p])}</button>`).join("")}</div>
          <button class="btn danger" id="reset">Demo-Daten löschen</button>
        ` : `
          <p class="hint">Angemeldet als ${esc(S.user.email)} (${esc(nameOf(me()))})</p>
          <button class="btn secondary" id="logout">Abmelden</button>
        `}
      `;
    };
    draw();

    box.addEventListener("input", (ev) => {
      const el = ev.target;
      if (el.dataset.k) { const [a, b] = el.dataset.k.split("."); s[a][b] = el.value; }
      if (el.dataset.t) { const [i, k] = el.dataset.t.split("."); s.shifts[+i][k] = k === "short" ? el.value.toUpperCase() : el.value; }
    });
    box.addEventListener("click", async (ev) => {
      const id = ev.target.id;
      if (ev.target.dataset.deltpl !== undefined) {
        const i = +ev.target.dataset.deltpl;
        if (confirm(`Schichtart „${s.shifts[i].name}“ entfernen? Bereits eingetragene Schichten bleiben erhalten.`)) { s.shifts.splice(i, 1); draw(); }
      }
      if (id === "addTpl") { s.shifts.push({ id: uid(), name: "Neue Schicht", short: "X", start: "09:00", end: "17:00", color: "#7a5cff" }); draw(); }
      if (id === "saveSet") {
        if (s.shifts.some((t) => !t.name.trim() || !t.short.trim())) return toast("Jede Schicht braucht Name und Kürzel.");
        await S.store.saveSettings({ names: s.names, colors: s.colors, shifts: s.shifts });
        close();
        toast("Einstellungen gespeichert ✓", 1500);
      }
      if (id === "pushOn") {
        ev.target.disabled = true;
        try {
          const r = await S.store.enablePush();
          if (r.ok) toast("Benachrichtigungen aktiv ✓");
          else toast(r.reason === "denied" ? "Benachrichtigungen wurden nicht erlaubt." : "Benachrichtigungen nicht möglich.");
        } catch (e) { toast("Fehler: " + e.message, 5000); }
        box.querySelector("#pushBox").innerHTML = pushSectionHTML();
      }
      if (id === "pushOff") { await S.store.disablePush(); box.querySelector("#pushBox").innerHTML = pushSectionHTML(); }
      if (id === "logout") { close(); S.store.logout(); }
      if (id === "reset" && confirm("Alle Demo-Daten löschen?")) { S.store.resetDemo(); close(); }
      const m = ev.target.closest("[data-me]");
      if (m) { S.store.setMe(m.dataset.me); draw(); render(); }
    });
  });
}

boot();
