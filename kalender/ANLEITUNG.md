# Unser Kalender – Anleitung

Ein gemeinsamer Kalender für zwei Personen, als App für den Home-Bildschirm (iPhone und Android):

- **Synchronisation** in Echtzeit zwischen beiden Handys (funktioniert auch offline, gleicht später ab)
- **Push-Benachrichtigung**, wenn die andere Person etwas Neues einträgt
- **Farben:** deine Termine, ihre Termine und gemeinsame Termine haben je eine eigene Farbe.
  Jede Schichtart (Früh, Spät, Nacht, Arbeit …) hat ihre eigene Farbe, Urlaub ebenfalls.
  Bei Schichten und Urlaub zeigt ein kleiner Kreis mit Anfangsbuchstaben in der Personenfarbe, wem der Eintrag gehört.
- **Schichten eintragen:** Schicht wählen, dann einfach die Tage antippen (wie ein Pinsel).
  Nochmal antippen entfernt die Schicht, „Frei / löschen“ macht den Tag frei.
- Monatsansicht und Liste, Wischen zum Monatswechsel, Ein-/Ausblenden pro Person über die farbigen Schalter oben.

## Ausprobieren ohne Einrichtung

Solange in `config.js` kein Firebase-Schlüssel steht, läuft die App im **Demo-Modus**:
Alles funktioniert, die Daten bleiben aber nur auf dem einen Gerät.
Unter ⚙︎ kannst du umschalten, welche Person du bist. Öffnest du die Seite in zwei Browser-Tabs
als unterschiedliche Personen, siehst du den Abgleich und die Hinweise auf neue Einträge.

Adresse (nach dem Übernehmen in den Branch `main`): **https://niebisch1.github.io/Countdown/kalender/**

---

## Einrichtung für echte Synchronisation und Push (ca. 20 Minuten, einmalig)

Für den Abgleich zwischen zwei Handys braucht es einen Server. Dafür wird **Firebase** von Google genutzt.
Für zwei Personen bleibt das im kostenlosen Kontingent.

### 1. Firebase-Projekt anlegen
1. https://console.firebase.google.com öffnen, mit einem Google-Konto anmelden.
2. **Projekt hinzufügen**, z. B. Name „unser-kalender“. Google Analytics kannst du ausschalten.
3. Die **Projekt-ID** notieren (steht unter dem Projektnamen, z. B. `unser-kalender-1a2b3`).

### 2. Web-App registrieren → `config.js`
1. In der Projektübersicht auf das Symbol **`</>`** (Web) klicken, Name „Kalender“, **kein** Hosting anhaken.
2. Es erscheint ein Block `const firebaseConfig = { apiKey: "...", ... }`.
3. Diese Werte in `kalender/config.js` bei `firebase: { ... }` eintragen.
   (Der `apiKey` ist kein Geheimnis – geschützt werden die Daten durch die Regeln aus Schritt 6.)

### 3. Anmeldung einrichten
1. Links **Build → Authentication → Jetzt starten**.
2. Reiter **Sign-in method** → **E-Mail/Passwort** aktivieren → Speichern.
3. Reiter **Users** → **Nutzer hinzufügen**: zwei Konten anlegen (deine E-Mail + ihre E-Mail, je mit Passwort).
4. Reiter **Einstellungen → Autorisierte Domains** → **Domain hinzufügen**: `niebisch1.github.io`
5. In `kalender/config.js` bei `members` die beiden E-Mail-Adressen und Namen eintragen
   (`a` = du, `b` = deine Freundin).

### 4. Datenbank anlegen
1. Links **Build → Firestore Database → Datenbank erstellen**.
2. Standort: **`europe-west3 (Frankfurt)`** wählen (wichtig, passt zur Push-Funktion).
3. **Im Produktionsmodus starten**.

### 5. Schlüssel für Push-Benachrichtigungen
1. Zahnrad oben links → **Projekteinstellungen → Cloud Messaging**.
2. Unten bei **Web-Konfiguration → Web-Push-Zertifikate** auf **Schlüsselpaar generieren**.
3. Den angezeigten Schlüssel in `kalender/config.js` bei `vapidKey` eintragen.

### 6. E-Mails in die Sicherheitsregeln
In `kalender/firebase/firestore.rules` die beiden Platzhalter
`'ich@example.com', 'freundin@example.com'` durch eure echten E-Mail-Adressen ersetzen (klein geschrieben).

Jetzt die geänderten Dateien (`config.js`, `firestore.rules`) auf GitHub speichern (in `main`).

### 7. Tarif „Blaze“ aktivieren (für Push nötig)
Die kleine Server-Funktion, die die Push-Nachricht verschickt, läuft nur im Tarif **Blaze** (nutzungsbasiert).
Bei zwei Personen bleibt die Nutzung weit unter dem Gratis-Kontingent, es fallen praktisch keine Kosten an.
1. Unten links **Upgrade** → **Blaze** → Zahlungsmethode hinterlegen.
2. Empfehlung: dabei ein **Budget mit Warnung bei z. B. 1 €** einrichten.

> Ohne Blaze funktionieren Kalender und Synchronisation trotzdem – nur die Push-Nachrichten fehlen
> (in der offenen App erscheint aber weiterhin ein Hinweis bei neuen Einträgen).

### 8. Regeln und Push-Funktion hochladen (im Browser, ohne Installation)
1. https://shell.cloud.google.com öffnen (gleiches Google-Konto). Es öffnet sich ein Terminal.
2. Diese Zeilen nacheinander einfügen (bei `DEINE-PROJEKT-ID` die ID aus Schritt 1 einsetzen):

```bash
git clone https://github.com/niebisch1/Countdown.git
cd Countdown/kalender/firebase
npx -y firebase-tools@latest login --no-localhost
(cd functions && npm install)
npx -y firebase-tools@latest deploy --only firestore:rules,functions --project DEINE-PROJEKT-ID
```

Beim `login` erscheint ein Link: öffnen, anmelden, den Code zurück ins Terminal kopieren.
Fragt `deploy` nach dem Aufräumen alter Container-Images, einfach Enter drücken.
Am Ende steht `Deploy complete!`.

Bei späteren Änderungen an Regeln oder Funktion: `cd Countdown && git pull`, dann den letzten Befehl erneut ausführen.

### 9. App auf beide Handys
**iPhone (ab iOS 16.4):**
1. In **Safari** https://niebisch1.github.io/Countdown/kalender/ öffnen.
2. **Teilen** (Viereck mit Pfeil) → **Zum Home-Bildschirm** → Hinzufügen.
3. Die App **vom Home-Bildschirm** öffnen und anmelden.
4. ⚙︎ → **Benachrichtigungen aktivieren** → Erlauben.

**Android:** In Chrome öffnen → Menü ⋮ → **App installieren** / **Zum Startbildschirm** → öffnen, anmelden, ⚙︎ → Benachrichtigungen aktivieren.

Fertig! Ab jetzt bekommt jeweils die andere Person eine Push-Nachricht, wenn ein neuer Eintrag dazukommt.
Wer mehrere Schichten hintereinander einträgt, löst keine Flut aus: die Nachrichten ersetzen sich gegenseitig.

---

## Anpassen

- **Namen, Farben, Schichtarten** (Name, Kürzel, Zeiten, Farbe): in der App unter ⚙︎. Gilt für beide Handys.
- Push nur für neue Einträge; Änderungen und Löschungen werden still synchronisiert.

## Fehlersuche

| Problem | Lösung |
|---|---|
| „E-Mail oder Passwort falsch“ | Konto in Firebase → Authentication → Users prüfen |
| „Konto nicht zugeordnet“ | E-Mail in `config.js` bei `members` stimmt nicht mit dem Login überein |
| Hinweis „Keine Berechtigung für die Datenbank“ | E-Mails in `firestore.rules` prüfen und Schritt 8 wiederholen |
| Login-Fehler `unauthorized-domain` | Schritt 3.4 (autorisierte Domain) fehlt |
| Keine Push-Nachricht | App auf dem iPhone vom Home-Bildschirm öffnen (nicht in Safari), in ⚙︎ aktivieren; Logs: Firebase-Konsole → Functions → `notifyPartner` |
| Neue Version erscheint nicht | App einmal ganz schließen und neu öffnen |
