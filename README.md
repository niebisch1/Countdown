# Countdown bis 27. Dezember

Ein kleiner Countdown bis zur Ankunft am 27. Dezember 2026, 06:00 Uhr (MEZ).

## Online ansehen (GitHub Pages)

1. Dateien `index.html` und `foto.jpg` in ein GitHub-Repository hochladen.
2. Im Repository: **Settings → Pages → Source: „Deploy from a branch“**, Branch `main`, Ordner `/ (root)` → **Save**.
3. Nach ca. einer Minute ist die Seite unter https://niebisch1.github.io/Countdown/ erreichbar.

## Widget für den iPhone-Home-Bildschirm

1. Die kostenlose App **Scriptable** aus dem App Store installieren.
2. Auf dem iPhone https://raw.githubusercontent.com/niebisch1/Countdown/main/widget.js öffnen, den ganzen Text markieren und kopieren.
3. In Scriptable oben rechts auf **+** tippen, den Text einfügen, oben den Namen auf „Countdown“ ändern und **Fertig** tippen.
4. Einmal auf das Skript tippen, um es zu testen (beim ersten Mal wird das Foto geladen).
5. Auf dem Home-Bildschirm lange drücken → **+** oben links → **Scriptable** → mittlere Größe wählen → **Widget hinzufügen**.
6. Das neue Widget lange drücken → **Widget bearbeiten** → bei „Script“ **Countdown** auswählen.

Ein Tipp aufs Widget öffnet die Countdown-Seite. iOS aktualisiert Widgets nur alle paar Minuten, daher zeigt das Widget Tage, Stunden und Minuten (ohne Sekunden).

## Frage des Tages (tägliche Erinnerung)

Jeden Tag eine Erinnerung, eine Frage von einem eurer Fragen-Fotos zu beantworten und sie deiner Freundin zu schicken.

**Einrichten**

1. Auf dem iPhone https://raw.githubusercontent.com/niebisch1/Countdown/main/fragen.js öffnen, den ganzen Text kopieren.
2. In Scriptable auf **+** tippen, einfügen, Namen auf „Frage des Tages“ ändern und **Fertig** tippen.
3. Skript einmal antippen und Mitteilungen erlauben, wenn iOS fragt.
4. Fotos hinzufügen, entweder
   - im Menü **Fotos hinzufügen** (Fotos nacheinander aus der Fotos-App auswählen), oder
   - in der Dateien-App in **iCloud Drive → Scriptable → Fragen** kopieren (Reihenfolge nach Dateiname).
5. Im Menü kannst du die **Uhrzeit** der Erinnerung ändern (Standard 19:00 Uhr).

**Jeden Tag**

- Um die eingestellte Uhrzeit kommt eine Mitteilung „💌 Frage des Tages“.
- Antippen → das Foto mit der Frage öffnet sich.
- **📤 Foto teilen / senden** öffnet das Teilen-Menü (WhatsApp, iMessage, Instagram …). Danach als erledigt markieren.
- Hast du die Frage an einem Tag schon beantwortet, kommt an diesem Tag keine weitere Erinnerung.
- Nicht beantwortete Fragen bleiben offen und kommen am nächsten Tag wieder.

Die Erinnerungen werden 30 Tage im Voraus geplant und bei jedem Öffnen des Skripts erneuert. Im Skript oben kann `ZUFALL = true` gesetzt werden, damit die Fragen in zufälliger Reihenfolge kommen.
