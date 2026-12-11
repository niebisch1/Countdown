// Datenschicht: Firebase (Sync + Push) oder Demo-Modus (nur dieses Gerät).
// Beide Varianten bieten dieselbe Schnittstelle, damit app.js nichts davon wissen muss.

const FB_VERSION = "13.5.0";
const FB = (m) => `https://www.gstatic.com/firebasejs/${FB_VERSION}/firebase-${m}.js`;

export const DEFAULT_SETTINGS = {
  names: { a: "Person 1", b: "Person 2" },
  colors: { a: "#2f80ed", b: "#e0457b", both: "#8e5bd8", urlaub: "#2fae66" },
  shifts: [
    { id: "frueh", name: "Frühschicht", short: "F", start: "06:00", end: "14:00", color: "#f2a516" },
    { id: "spaet", name: "Spätschicht", short: "S", start: "14:00", end: "22:00", color: "#e4572e" },
    { id: "nacht", name: "Nachtschicht", short: "N", start: "22:00", end: "06:00", color: "#3d4a6b" },
    { id: "tag", name: "Arbeit", short: "A", start: "08:00", end: "16:30", color: "#139a9a" },
  ],
};

export function mergeSettings(base, data) {
  const d = data || {};
  return {
    names: { ...base.names, ...(d.names || {}) },
    colors: { ...base.colors, ...(d.colors || {}) },
    shifts: Array.isArray(d.shifts) ? d.shifts : base.shifts,
  };
}

function defaultsFromConfig(config) {
  const s = structuredClone(DEFAULT_SETTINGS);
  if (config.members?.a?.name) s.names.a = config.members.a.name;
  if (config.members?.b?.name) s.names.b = config.members.b.name;
  return s;
}

export async function createStore(config) {
  const useFirebase = !!(config.firebase && config.firebase.apiKey);
  return useFirebase ? createFirebaseStore(config) : createDemoStore(config);
}

// ───────────────────────── Firebase ─────────────────────────
async function createFirebaseStore(config) {
  const [appM, authM, fsM] = await Promise.all([import(FB("app")), import(FB("auth")), import(FB("firestore"))]);
  const app = appM.initializeApp(config.firebase);
  const auth = authM.getAuth(app);
  let db;
  try {
    db = fsM.initializeFirestore(app, {
      localCache: fsM.persistentLocalCache({ tabManager: fsM.persistentMultipleTabManager() }),
    });
  } catch {
    db = fsM.getFirestore(app);
  }
  const cal = config.calendarId || "main";
  const defaults = defaultsFromConfig(config);
  const entriesCol = fsM.collection(db, "calendars", cal, "entries");
  const calDoc = fsM.doc(db, "calendars", cal);

  let user = null;
  const unsubs = [];

  function personFor(email) {
    const e = (email || "").toLowerCase();
    for (const k of ["a", "b"]) if ((config.members?.[k]?.email || "").toLowerCase() === e) return k;
    return null;
  }

  const store = {
    mode: "firebase",
    get me() { return user?.person; },
    get user() { return user; },

    onAuth(cb) {
      authM.onAuthStateChanged(auth, (u) => {
        unsubs.splice(0).forEach((f) => f());
        if (!u) { user = null; cb(null); return; }
        const person = personFor(u.email);
        user = { email: u.email, person };
        cb(user);
        if (person) refreshPushToken().catch(() => {});
      });
    },
    login: (email, pw) => authM.signInWithEmailAndPassword(auth, email.trim(), pw),
    logout: () => authM.signOut(auth),

    onSettings(cb) {
      const un = fsM.onSnapshot(calDoc,
        (snap) => cb(mergeSettings(defaults, snap.exists() ? snap.data() : null)),
        (err) => console.error("Einstellungen:", err));
      unsubs.push(un);
    },

    onEntries(cb, onError) {
      let first = true;
      const recent = (ts) => ts?.toMillis && Date.now() - ts.toMillis() < 5 * 60 * 1000;
      const un = fsM.onSnapshot(entriesCol, (snap) => {
        const entries = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        // Nur wirklich neue Einträge der anderen Person melden (nicht beim Start / Nachladen).
        const incoming = first ? [] :
          snap.docChanges().filter((c) => c.type === "added" && c.doc.data().createdBy !== user?.person && recent(c.doc.data().createdAt))
            .map((c) => ({ id: c.doc.id, ...c.doc.data() }));
        first = false;
        cb(entries, incoming, { pending: snap.metadata.hasPendingWrites });
      }, (err) => { console.error("Einträge:", err); onError?.(err); });
      unsubs.push(un);
    },

    async saveEntry(entry) {
      const { id, ...data } = entry;
      data.updatedBy = user.person;
      data.updatedAt = fsM.serverTimestamp();
      if (id) {
        await fsM.setDoc(fsM.doc(entriesCol, id), data, { merge: true });
        return id;
      }
      data.createdBy = user.person;
      data.createdAt = fsM.serverTimestamp();
      const ref = fsM.doc(entriesCol);
      // Nicht auf den Server warten: Firestore synchronisiert im Hintergrund (auch offline).
      fsM.setDoc(ref, data).catch((e) => console.error(e));
      return ref.id;
    },
    async deleteEntry(id) { fsM.deleteDoc(fsM.doc(entriesCol, id)).catch((e) => console.error(e)); },
    async saveSettings(partial) { await fsM.setDoc(calDoc, partial, { merge: true }); },

    pushSupported() {
      return "Notification" in window && "serviceWorker" in navigator && "PushManager" in window && !!config.vapidKey;
    },
    pushEnabled() { return localStorage.getItem("uk-push") === "1" && Notification.permission === "granted"; },

    // Muss direkt aus einem Klick aufgerufen werden (iOS verlangt das für die Berechtigungsabfrage).
    async enablePush() {
      if (!("Notification" in window)) return { ok: false, reason: "unsupported" };
      const perm = await Notification.requestPermission();
      if (perm !== "granted") return { ok: false, reason: "denied" };
      if (!config.vapidKey) return { ok: false, reason: "novapid" };
      await refreshPushToken(true);
      localStorage.setItem("uk-push", "1");
      return { ok: true };
    },
    async disablePush() {
      localStorage.removeItem("uk-push");
      const token = localStorage.getItem("uk-push-token");
      if (token) {
        await fsM.deleteDoc(fsM.doc(db, "calendars", cal, "devices", token)).catch(() => {});
        try { const m = await import(FB("messaging")); await m.deleteToken(m.getMessaging(app)); } catch {}
        localStorage.removeItem("uk-push-token");
      }
    },
  };

  async function refreshPushToken(force) {
    if (!force && localStorage.getItem("uk-push") !== "1") return;
    if (!user?.person || Notification.permission !== "granted" || !config.vapidKey) return;
    const m = await import(FB("messaging"));
    if (!(await m.isSupported())) throw new Error("Push wird von diesem Browser nicht unterstützt.");
    const reg = await navigator.serviceWorker.ready;
    const token = await m.getToken(m.getMessaging(app), { vapidKey: config.vapidKey, serviceWorkerRegistration: reg });
    if (!token) throw new Error("Kein Push-Token erhalten.");
    const old = localStorage.getItem("uk-push-token");
    if (old && old !== token) await fsM.deleteDoc(fsM.doc(db, "calendars", cal, "devices", old)).catch(() => {});
    await fsM.setDoc(fsM.doc(db, "calendars", cal, "devices", token), {
      person: user.person,
      email: user.email,
      device: navigator.userAgent.slice(0, 160),
      updatedAt: fsM.serverTimestamp(),
    });
    localStorage.setItem("uk-push-token", token);
  }

  return store;
}

// ───────────────────────── Demo (lokal) ─────────────────────────
function createDemoStore(config) {
  const K = { entries: "uk-demo-entries", settings: "uk-demo-settings", me: "uk-demo-me" };
  const defaults = defaultsFromConfig(config);
  const channel = "BroadcastChannel" in window ? new BroadcastChannel("uk-demo") : null;
  const load = (k, fb) => { try { return JSON.parse(localStorage.getItem(k)) ?? fb; } catch { return fb; } };
  let me = localStorage.getItem(K.me) || "a";
  let entryCbs = [], settingsCbs = [];

  const emitEntries = (incoming = []) => { const e = load(K.entries, []); entryCbs.forEach((cb) => cb(e, incoming, {})); };
  const emitSettings = () => { const s = mergeSettings(defaults, load(K.settings, null)); settingsCbs.forEach((cb) => cb(s)); };

  channel?.addEventListener("message", (ev) => {
    if (ev.data?.kind === "entries") emitEntries((ev.data.added || []).filter((e) => e.createdBy !== me));
    if (ev.data?.kind === "settings") emitSettings();
  });

  return {
    mode: "demo",
    get me() { return me; },
    get user() { return { email: "demo", person: me }; },
    setMe(p) { me = p; localStorage.setItem(K.me, p); },
    onAuth(cb) { cb({ email: "demo", person: me }); },
    login: async () => {},
    logout: async () => {},
    onSettings(cb) { settingsCbs.push(cb); emitSettings(); },
    onEntries(cb) { entryCbs.push(cb); emitEntries(); },
    async saveEntry(entry) {
      const list = load(K.entries, []);
      const now = Date.now();
      let added = [];
      if (entry.id) {
        const i = list.findIndex((e) => e.id === entry.id);
        if (i >= 0) list[i] = { ...list[i], ...entry, updatedBy: me, updatedAt: now };
      } else {
        entry = { ...entry, id: Math.random().toString(36).slice(2, 12), createdBy: me, createdAt: now };
        list.push(entry);
        added = [entry];
      }
      localStorage.setItem(K.entries, JSON.stringify(list));
      emitEntries();
      channel?.postMessage({ kind: "entries", added });
      return entry.id;
    },
    async deleteEntry(id) {
      localStorage.setItem(K.entries, JSON.stringify(load(K.entries, []).filter((e) => e.id !== id)));
      emitEntries();
      channel?.postMessage({ kind: "entries" });
    },
    async saveSettings(partial) {
      const cur = load(K.settings, {}) || {};
      const next = { ...cur, ...partial };
      if (partial.names) next.names = { ...(cur.names || {}), ...partial.names };
      if (partial.colors) next.colors = { ...(cur.colors || {}), ...partial.colors };
      localStorage.setItem(K.settings, JSON.stringify(next));
      emitSettings();
      channel?.postMessage({ kind: "settings" });
    },
    resetDemo() { localStorage.removeItem(K.entries); localStorage.removeItem(K.settings); emitEntries(); emitSettings(); },
    pushSupported: () => false,
    pushEnabled: () => false,
    enablePush: async () => ({ ok: false, reason: "demo" }),
    disablePush: async () => {},
  };
}
