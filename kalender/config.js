// ─────────────────────────────────────────────────────────────
//  Einstellungen für „Unser Kalender“
//  Solange firebase.apiKey leer ist, läuft die App im Demo-Modus:
//  Alles funktioniert, aber die Daten bleiben nur auf diesem Gerät.
//  Anleitung zum Einrichten: kalender/ANLEITUNG.md
// ─────────────────────────────────────────────────────────────

export const CONFIG = {
  // Aus der Firebase-Konsole: Projekteinstellungen → Allgemein → „Meine Apps“ → Web-App → Konfiguration
  firebase: {
    apiKey: "",
    authDomain: "",
    projectId: "",
    storageBucket: "",
    messagingSenderId: "",
    appId: "",
  },

  // Firebase-Konsole: Projekteinstellungen → Cloud Messaging → Web-Push-Zertifikate → Schlüsselpaar (öffentlicher Schlüssel)
  vapidKey: "",

  // Die beiden Personen. Die E-Mail-Adressen müssen zu den Konten passen,
  // die ihr in Firebase → Authentication anlegt (und zu firestore.rules).
  members: {
    a: { email: "ich@example.com", name: "Max" },     // ← dein Name
    b: { email: "freundin@example.com", name: "Lena" },    // ← ihr Name
  },

  // Name des gemeinsamen Kalenders in der Datenbank (nicht ändern, wenn schon Daten da sind)
  calendarId: "main",
};
