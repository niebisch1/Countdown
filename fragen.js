// Frage des Tages – für die iPhone-App „Scriptable“
// Jeden Tag eine Erinnerung, eine Frage (ein Foto) zu beantworten und der Freundin zu schicken.
//
// Die Fotos liegen im Ordner „Fragen“ in iCloud Drive → Scriptable.
// Über das Menü „Fotos hinzufügen“ kannst du sie auch direkt aus der Fotos-App übernehmen.

// ===== Einstellungen =====
const STANDARD_STUNDE = 19;   // Uhrzeit der täglichen Erinnerung (änderbar auch im Menü)
const STANDARD_MINUTE = 0;
const ZUFALL = false;         // true = Fragen in zufälliger Reihenfolge, false = nach Dateiname
const TAGE_IM_VORAUS = 30;    // so viele Tage werden die Erinnerungen im Voraus geplant
// =========================

const ORDNER_NAME = "Fragen";
const THREAD = "frage-des-tages";
const BILD_ENDUNGEN = ["jpg", "jpeg", "png", "heic", "heif", "webp"];

let fm;
try {
  fm = FileManager.iCloud();
  fm.documentsDirectory();
} catch (e) {
  fm = FileManager.local();
}
const ordner = fm.joinPath(fm.documentsDirectory(), ORDNER_NAME);
const statusPfad = fm.joinPath(fm.documentsDirectory(), "fragen-status.json");
if (!fm.fileExists(ordner)) fm.createDirectory(ordner, true);

// ---------- Hilfsfunktionen ----------

function tagSchluessel(d) {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const t = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${t}`;
}

async function ladeStatus() {
  if (fm.fileExists(statusPfad)) {
    try {
      if (!fm.isFileDownloaded(statusPfad)) await fm.downloadFileFromiCloud(statusPfad);
      return JSON.parse(fm.readString(statusPfad));
    } catch (e) {}
  }
  return {};
}

function speichereStatus(s) {
  fm.writeString(statusPfad, JSON.stringify(s, null, 2));
}

function mischen(liste) {
  for (let i = liste.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [liste[i], liste[j]] = [liste[j], liste[i]];
  }
  return liste;
}

// Liste aller Fragen-Fotos in fester Reihenfolge (neue Fotos werden hinten angehängt)
function aktualisiereReihenfolge(status) {
  const dateien = fm.listContents(ordner)
    .filter(n => !n.startsWith("."))
    .filter(n => BILD_ENDUNGEN.includes(fm.fileExtension(n).toLowerCase()))
    .sort((a, b) => a.localeCompare(b, "de", { numeric: true }));
  const alt = (status.reihenfolge || []).filter(n => dateien.includes(n));
  let neu = dateien.filter(n => !alt.includes(n));
  if (ZUFALL) neu = mischen(neu);
  status.reihenfolge = alt.concat(neu);
  status.erledigt = (status.erledigt || []).filter(n => dateien.includes(n));
  return status.reihenfolge;
}

function offeneFragen(status) {
  return status.reihenfolge.filter(n => !status.erledigt.includes(n));
}

async function ladeBild(name) {
  const pfad = fm.joinPath(ordner, name);
  if (!fm.isFileDownloaded(pfad)) await fm.downloadFileFromiCloud(pfad);
  return fm.readImage(pfad);
}

async function hinweis(titel, text) {
  const a = new Alert();
  a.title = titel;
  a.message = text;
  a.addAction("OK");
  await a.present();
}

// ---------- Erinnerungen ----------

async function planeErinnerungen(status) {
  const alte = (await Notification.allPending()).filter(n => n.threadIdentifier === THREAD);
  if (alte.length) Notification.removePending(alte.map(n => n.identifier));

  const offen = offeneFragen(status).length;
  if (offen === 0) return 0;

  const stunde = status.stunde ?? STANDARD_STUNDE;
  const minute = status.minute ?? STANDARD_MINUTE;
  const jetzt = new Date();
  const heuteErledigt = status.letzterTag === tagSchluessel(jetzt);

  let tag = new Date(jetzt);
  tag.setHours(stunde, minute, 0, 0);
  if (heuteErledigt || tag <= jetzt) tag.setDate(tag.getDate() + 1);

  const anzahl = Math.min(offen, TAGE_IM_VORAUS);
  for (let i = 0; i < anzahl; i++) {
    const n = new Notification();
    n.identifier = `${THREAD}-${i}`;
    n.threadIdentifier = THREAD;
    n.title = "💌 Frage des Tages";
    n.body = "Deine heutige Frage wartet auf dich – tippe hier, beantworte sie und schick sie deiner Freundin.";
    n.sound = "default";
    n.scriptName = Script.name();
    n.setTriggerDate(new Date(tag));
    await n.schedule();
    tag.setDate(tag.getDate() + 1);
  }
  return anzahl;
}

// ---------- Aktionen ----------

async function zeigeFrage(status) {
  const offen = offeneFragen(status);
  const gesamt = status.reihenfolge.length;
  if (gesamt === 0) {
    await hinweis("Noch keine Fragen",
      `Lege die Fotos mit den Fragen in iCloud Drive → Scriptable → ${ORDNER_NAME} oder nutze im Menü „Fotos hinzufügen“.`);
    return;
  }
  if (offen.length === 0) {
    await hinweis("🎉 Alle Fragen beantwortet!",
      `Ihr habt alle ${gesamt} Fragen geschafft. Neue Fotos im Ordner „${ORDNER_NAME}“ werden automatisch übernommen.`);
    return;
  }

  const name = offen[0];
  const nummer = status.erledigt.length + 1;
  const bild = await ladeBild(name);
  await QuickLook.present(bild, true);

  const a = new Alert();
  a.title = `Frage ${nummer} von ${gesamt}`;
  a.message = status.letzterTag === tagSchluessel(new Date())
    ? "Du hast heute schon eine Frage beantwortet – diese wäre die von morgen."
    : "Beantworte die Frage und schick sie deiner Freundin 💕";
  a.addAction("📤 Foto teilen / senden");
  a.addAction("✅ Beantwortet – erledigt");
  a.addCancelAction("Später");
  const wahl = await a.presentSheet();

  if (wahl === 0) {
    await ShareSheet.present([bild]);
    const b = new Alert();
    b.title = "Erledigt?";
    b.message = "Soll die Frage als beantwortet markiert werden?";
    b.addAction("✅ Ja, erledigt");
    b.addCancelAction("Noch nicht");
    if ((await b.presentAlert()) === 0) markiereErledigt(status, name);
  } else if (wahl === 1) {
    markiereErledigt(status, name);
  }
}

function markiereErledigt(status, name) {
  if (!status.erledigt.includes(name)) status.erledigt.push(name);
  status.letzterTag = tagSchluessel(new Date());
}

async function fotosHinzufuegen(status) {
  let anzahl = 0;
  while (true) {
    let bild;
    try {
      bild = await Photos.fromLibrary();
    } catch (e) {
      break; // Auswahl abgebrochen
    }
    const nr = String(status.reihenfolge.length + anzahl + 1).padStart(3, "0");
    const name = `frage-${nr}-${Date.now()}.jpg`;
    fm.write(fm.joinPath(ordner, name), Data.fromJPEG(bild));
    anzahl++;
    const a = new Alert();
    a.title = `${anzahl} Foto(s) hinzugefügt`;
    a.addAction("Weiteres Foto");
    a.addCancelAction("Fertig");
    if ((await a.presentAlert()) !== 0) break;
  }
  aktualisiereReihenfolge(status);
}

async function uhrzeitAendern(status) {
  const a = new Alert();
  a.title = "Uhrzeit der Erinnerung";
  a.message = "Stunde (0–23) und Minute (0–59)";
  a.addTextField("Stunde", String(status.stunde ?? STANDARD_STUNDE));
  a.addTextField("Minute", String(status.minute ?? STANDARD_MINUTE));
  a.addAction("Speichern");
  a.addCancelAction("Abbrechen");
  if ((await a.presentAlert()) !== 0) return;
  const h = parseInt(a.textFieldValue(0), 10);
  const m = parseInt(a.textFieldValue(1), 10);
  if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
    status.stunde = h;
    status.minute = m;
  } else {
    await hinweis("Ungültige Uhrzeit", "Bitte Stunde 0–23 und Minute 0–59 eingeben.");
  }
}

async function zuruecksetzen(status) {
  const a = new Alert();
  a.title = "Fortschritt zurücksetzen?";
  a.message = "Alle Fragen gelten danach wieder als offen.";
  a.addDestructiveAction("Zurücksetzen");
  a.addCancelAction("Abbrechen");
  if ((await a.presentAlert()) === 0) {
    status.erledigt = [];
    status.letzterTag = null;
    if (ZUFALL) status.reihenfolge = mischen(status.reihenfolge);
  }
}

// ---------- Ablauf ----------

const status = await ladeStatus();
aktualisiereReihenfolge(status);

if (args.notification) {
  // Über die Erinnerung geöffnet → direkt die Frage zeigen
  await zeigeFrage(status);
} else if (config.runsInApp) {
  let weiter = true;
  while (weiter) {
    const offen = offeneFragen(status).length;
    const gesamt = status.reihenfolge.length;
    const h = String(status.stunde ?? STANDARD_STUNDE).padStart(2, "0");
    const m = String(status.minute ?? STANDARD_MINUTE).padStart(2, "0");
    const menu = new Alert();
    menu.title = "💌 Frage des Tages";
    menu.message = `${gesamt - offen} von ${gesamt} Fragen beantwortet\nErinnerung täglich um ${h}:${m} Uhr`;
    menu.addAction("Heutige Frage anzeigen");
    menu.addAction("Fotos hinzufügen");
    menu.addAction("Uhrzeit ändern");
    menu.addDestructiveAction("Fortschritt zurücksetzen");
    menu.addCancelAction("Schließen");
    const wahl = await menu.presentSheet();
    if (wahl === 0) { await zeigeFrage(status); weiter = false; }
    else if (wahl === 1) await fotosHinzufuegen(status);
    else if (wahl === 2) await uhrzeitAendern(status);
    else if (wahl === 3) await zuruecksetzen(status);
    else weiter = false;
    speichereStatus(status);
    await planeErinnerungen(status);
  }
}

speichereStatus(status);
await planeErinnerungen(status);
Script.complete();
