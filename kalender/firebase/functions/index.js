// Schickt eine Push-Benachrichtigung an die andere Person, sobald ein neuer Eintrag angelegt wird.
const { onDocumentCreated } = require("firebase-functions/v2/firestore");
const { setGlobalOptions } = require("firebase-functions/v2");
const { logger } = require("firebase-functions");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { getMessaging } = require("firebase-admin/messaging");

// Muss zum Standort eurer Firestore-Datenbank passen (Anleitung: europe-west3 = Frankfurt).
setGlobalOptions({ region: "europe-west3", maxInstances: 3 });

// Adresse der App (wird beim Antippen der Benachrichtigung geöffnet).
const APP_URL = "https://niebisch1.github.io/Countdown/kalender/";

initializeApp();

const WD = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
function fmt(s) {
  if (!s) return "";
  const [y, m, d] = s.split("-").map(Number);
  const wd = WD[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${wd}, ${String(d).padStart(2, "0")}.${String(m).padStart(2, "0")}.`;
}

exports.notifyPartner = onDocumentCreated("calendars/{cal}/entries/{entryId}", async (event) => {
  const e = event.data?.data();
  if (!e || !e.createdBy) return;
  const { cal, entryId } = event.params;
  const db = getFirestore();

  const [calSnap, devSnap] = await Promise.all([
    db.doc(`calendars/${cal}`).get(),
    db.collection(`calendars/${cal}/devices`).get(),
  ]);
  const names = (calSnap.exists && calSnap.data().names) || {};
  const who = names[e.createdBy] || "Dein Schatz";
  const forWhom = e.owner === "both" ? " (gemeinsam)" : e.owner !== e.createdBy ? ` für ${names[e.owner] || "dich"}` : "";

  const devices = devSnap.docs.filter((d) => d.data().person !== e.createdBy);
  if (!devices.length) return;

  let title, body, tag;
  const range = e.endDate && e.endDate !== e.date ? `${fmt(e.date)} – ${fmt(e.endDate)}` : fmt(e.date);
  if (e.type === "schicht") {
    title = `${who} hat Schichten eingetragen`;
    body = `${e.title || "Schicht"} am ${fmt(e.date)}${e.start ? ` (${e.start}–${e.end})` : ""}`;
    tag = `schicht-${e.createdBy}`; // mehrere Schichten hintereinander ersetzen sich statt zu stapeln
  } else if (e.type === "urlaub") {
    title = `🌴 ${who} hat Urlaub eingetragen${forWhom}`;
    body = `${e.title || "Urlaub"}: ${range}`;
    tag = entryId;
  } else {
    title = `📅 Neuer Termin von ${who}${forWhom}`;
    body = `${e.title || "Termin"} · ${range}${!e.allDay && e.start ? ` ${e.start}` : ""}`;
    tag = entryId;
  }

  const tokens = devices.map((d) => d.id);
  const res = await getMessaging().sendEachForMulticast({
    tokens,
    data: { title, body, tag, url: `${APP_URL}?d=${e.date}` },
    webpush: { headers: { Urgency: "high", TTL: String(3 * 24 * 3600) } },
  });

  // Abgelaufene Geräte-Tokens aufräumen
  const dead = [];
  res.responses.forEach((r, i) => {
    const code = r.error?.code || "";
    if (code.includes("registration-token-not-registered") || code.includes("invalid-registration-token") || code.includes("invalid-argument")) {
      dead.push(devices[i].ref.delete());
    } else if (r.error) {
      logger.warn("Push fehlgeschlagen", code, r.error.message);
    }
  });
  await Promise.all(dead);
  logger.info(`Push an ${res.successCount}/${tokens.length} Geräte`, { entryId });
});
