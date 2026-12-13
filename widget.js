// Countdown-Widget für die iPhone-App „Scriptable“
// Zeigt die Zeit bis 28. Dezember 2026, 10:11 Uhr (MEZ) mit eurem Foto im Hintergrund.

const ZIEL = new Date("2026-12-28T10:11:00+01:00");
const TITEL = "Bis zu unserem Wiedersehen";
const FOTO_URL = "https://raw.githubusercontent.com/niebisch1/Countdown/main/foto.jpg";
const SEITE_URL = "https://niebisch1.github.io/Countdown/";
const ROT = new Color("#ff2b2b");

// Foto einmal laden und auf dem iPhone speichern, damit das Widget auch offline funktioniert
async function foto() {
  const fm = FileManager.local();
  const pfad = fm.joinPath(fm.documentsDirectory(), "countdown-foto-2026-12-14.jpg");
  if (fm.fileExists(pfad)) return fm.readImage(pfad);
  try {
    const bild = await new Request(FOTO_URL).loadImage();
    fm.writeImage(pfad, bild);
    return bild;
  } catch (e) {
    return null;
  }
}

function block(stack, zahl, label, gross) {
  const s = stack.addStack();
  s.layoutVertically();
  s.centerAlignContent();
  s.backgroundColor = new Color("#000000", 0.5);
  s.cornerRadius = 10;
  s.setPadding(6, 8, 6, 8);
  const z = s.addText(String(zahl));
  z.font = Font.boldRoundedSystemFont(gross);
  z.textColor = Color.white();
  z.centerAlignText();
  const l = s.addText(label);
  l.font = Font.mediumSystemFont(10);
  l.textColor = new Color("#c9b8ff");
  l.centerAlignText();
}

async function baueWidget() {
  const w = new ListWidget();
  w.url = SEITE_URL;
  w.setPadding(12, 12, 12, 12);

  const bild = await foto();
  if (bild) {
    w.backgroundImage = bild;
  } else {
    w.backgroundColor = new Color("#1e1b2e");
  }
  const groesse = config.widgetFamily || "medium";
  const rest = ZIEL - new Date();

  const titel = w.addText(TITEL);
  titel.font = Font.boldSystemFont(groesse === "small" ? 12 : 15);
  titel.textColor = ROT;
  titel.shadowColor = Color.black();
  titel.shadowRadius = 4;
  titel.minimumScaleFactor = 0.6;
  titel.lineLimit = 2;

  w.addSpacer();

  if (rest <= 0) {
    const t = w.addText("Sie ist zurück! 🎉");
    t.font = Font.boldSystemFont(20);
    t.textColor = Color.white();
    return w;
  }

  const tage = Math.floor(rest / 86400000);
  const std = Math.floor((rest % 86400000) / 3600000);
  const min = Math.floor((rest % 3600000) / 60000);

  const reihe = w.addStack();
  reihe.layoutHorizontally();
  reihe.spacing = 6;
  if (groesse === "small") {
    block(reihe, tage, "Tage", 26);
    block(reihe, std, "Std.", 26);
  } else {
    block(reihe, tage, "Tage", 30);
    block(reihe, String(std).padStart(2, "0"), "Stunden", 30);
    block(reihe, String(min).padStart(2, "0"), "Minuten", 30);
  }

  // iOS aktualisiert Widgets nur alle paar Minuten; wir bitten um möglichst häufige Updates
  w.refreshAfterDate = new Date(Date.now() + 60 * 1000);
  return w;
}

const widget = await baueWidget();
if (config.runsInWidget) {
  Script.setWidget(widget);
} else {
  await widget.presentMedium();
}
Script.complete();
