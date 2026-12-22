# ChatGPT Usage Helper

Quota zeigt die Codex-Kontingente mehrerer ChatGPT-Konten im Browser. Pro Konto erscheinen verbleibende Prozentwerte, lokale Reset-Zeiten und Countdowns. Die Zuordnung erfolgt anhand der gemeldeten Dauer von 300 oder 10.080 Minuten. Andere ChatGPT-Nachrichtenlimits und API-Kosten sind nicht enthalten. Fehlende Zeitfenster erscheinen als „Nicht verfügbar“.

Quota ist ein unabhängiges Community-Projekt. Die Anwendung läuft lokal und benötigt für Live-Daten eine Anmeldung bei OpenAI. Der optionale Link „Codex Reset“ führt zu einer externen Website. Quota übermittelt über diesen Link keine Kontodaten.

![Quota im Demomodus mit Kontoempfehlung und den Reset-Zeiten dreier Konten für die nächsten sechs Stunden](docs/zeitleiste.png)

## Start

Benötigt werden Node.js ab 22 und eine aktuelle [Codex CLI](https://developers.openai.com/codex/cli/) im PATH. Für die Webanwendung selbst sind keine npm-Abhängigkeiten erforderlich.

~~~sh
git clone https://github.com/Godelaune/chatgpt-usage-helper.git
cd chatgpt-usage-helper
node --version
npm install -g @openai/codex
codex --version
npm start
~~~

Bei bereits vorhandenem Projekt wechsle direkt in den Projektordner. Wenn die Codex CLI bereits installiert ist, kannst du die globale Installation überspringen.

Öffne [Quota](http://127.0.0.1:3210). Unter Windows funktioniert bei gesperrten PowerShell-Skripten auch npm.cmd oder direkt `node server.js`. Die Demo zeigt ausschließlich Beispieldaten.

## Anmeldung

1. Klicke auf „Konto hinzufügen“, vergib optional einen Namen und wähle „Mit ChatGPT anmelden“.
2. Schließe die Anmeldung bei OpenAI ab. Die Übersicht aktualisiert sich automatisch. Für jedes weitere Konto wiederhole den Vorgang. Falls der Browser automatisch das erste Konto wählt, öffne den Anmeldelink aus dem Dialog in einem privaten Browserfenster.
3. Bei einem entfernten Linux-Server starte die Anwendung dort und richte auf deinem Rechner einen SSH-Tunnel ein. Öffne anschließend dieselbe lokale Adresse und verwende „Mit Gerätecode verbinden“. Je nach Konto muss diese Methode in den Sicherheitseinstellungen freigeschaltet werden.

~~~sh
ssh -N -L 3210:127.0.0.1:3210 benutzer@server
~~~

Die Anmeldung autorisiert die Codex CLI für das jeweilige Konto. Sie ist kein Zugriffsschutz für das Dashboard. Das Backend nutzt den [Codex App Server](https://developers.openai.com/codex/app-server/) über stdio mit account/login/start, account/read und account/rateLimits/read. Die Oberfläche fordert alle fünf Minuten neue Werte an, solange sie aktiv ist. Nach einem Abruffehler sind alte Werte als veraltet markiert. Klicke bei abgelaufener Anmeldung in der Übersicht oder Zeitleiste auf „Erneut anmelden“. Wähle dasselbe Konto. Quota prüft die gespeicherte E-Mail-Adresse und den Workspace, sofern bekannt, bevor es die Anmeldedaten ersetzt.

## Mehrere Business-Workspaces

Eine Anmeldung verbindet jeweils einen ChatGPT-Workspace. Die installierte Codex-Schnittstelle liefert keine vollständige Liste aller Mitgliedschaften. Um mit derselben E-Mail ein weiteres Unternehmen hinzuzufügen, öffne „Konto hinzufügen“, trage den Firmennamen ein und wähle bei OpenAI den weiteren Workspace.

Falls OpenAI automatisch denselben Workspace verwendet, öffne „Mehrere Business-Workspaces?“ und gib vor der Anmeldung die ChatGPT-Workspace-ID des zweiten Unternehmens ein. Sie hat das Format einer UUID. Frage bei Bedarf den Workspace-Admin. Quota prüft die ID nach der Anmeldung. Eine unpassende Anmeldung wird verworfen. Die ID allein gewährt keinen Zugriff.

Der Tarif „team“ erscheint als „Business“. Wenn die CLI keinen Firmennamen liefert, kannst du über „Name ändern“ einen lokalen Anzeigenamen speichern. Die letzten acht Zeichen der Workspace-ID erleichtern den Vergleich. Verschiedene E-Mail-Adressen im selben Workspace bleiben eigenständige Einträge. Nur bei gleicher E-Mail und gleicher Workspace-ID erscheint ein Hinweis auf eine doppelte Verbindung.

## Lokale Daten

Nur auf einem vertrauenswürdigen Einzelbenutzersystem betreiben. Der Dienst lauscht auf 127.0.0.1 und hat keine eigene Benutzerverwaltung. Andere lokale Prozesse und Benutzer können auf das Dashboard zugreifen. Nicht öffentlich freigeben. Die CLI speichert sensible Anmeldedaten in auth.json pro Profil auf dem Server. Schütze den Profilordner und seine Sicherungen. Keine Anmeldelinks oder Gerätecodes weitergeben.

„×“ entfernt nach Bestätigung das lokale Profil mit allen zugehörigen Dateien. Das ChatGPT-Konto selbst bleibt erhalten. Der normale Codex-Profilordner wird nicht eingebunden.

| Variable | Vorgabe | Funktion |
| --- | --- | --- |
| PORT | 3210 | Lokaler HTTP-Port |
| QUOTA_HOME | ~/.quota-monitor | Eigener Datenordner außerhalb des Projekts |
| CODEX_BIN | codex | Optionaler absoluter Pfad zum Programm oder zur npm-Datei codex.js |

## Zeitleiste und Kontoauswahl

Unter „Zeitleiste · 6 Std.“ zeigt der grüne Balken, wann beide Kontingente nutzbar sind. Violette Markierungen stehen für 5-Stunden-Resets und türkise für Wochenresets. Die Prozentzahl am jeweiligen Termin ist der erwartete Wochenrest direkt danach. Der Regler verschiebt die Empfehlung minutengenau. „Zurück zu jetzt“ zeigt wieder die aktuelle Empfehlung.

Für jedes nutzbare Konto vergleicht Quota die beiden verbleibenden Prozentwerte. Es empfiehlt das Konto mit dem höchsten kleineren Wert. Bei Gleichstand zählen zuerst der größere Wochenrest und dann der frühere angezeigte Reset. Fehlende, fehlerhafte, über zehn Minuten alte oder doppelte Profile werden von der Empfehlung ausgeschlossen.

Die Vorschau nimmt keinen weiteren Verbrauch an. Ein Wochenreset setzt den Wochenrest auf 100 Prozent, ein einzelner 5-Stunden-Reset lässt ihn unverändert. Die Anzeige verwendet nur gemeldete Termine. Der nächste Beginn eines nutzungsabhängigen Zeitfensters ist vorab unbekannt. Prozentwerte verschiedener Tarife können unterschiedliche absolute Nutzungsmengen bedeuten.

## Beenden und erneut starten

Beende den Server im Terminal mit Strg+C. Beim nächsten Start genügt im Projektordner:

~~~sh
npm start
~~~

Quota speichert Anzeigename, E-Mail-Adresse, Tarif und Workspace-Daten lokal als separate JSON-Datei je Konto im Datenverzeichnis. So bleibt der Eintrag auch bei Verlust des einzelnen Profilordners sichtbar. „Lokal entfernen“ löscht auch diese Datei. Bestehende Profile werden beim Serverstart übernommen, fehlende Kontodaten beim nächsten erfolgreichen Kontoabruf ergänzt. Um den aktuellen Stand sofort abzurufen, klicke in der Übersicht auf den kreisförmigen Pfeil.

## Häufige Probleme

- **Port belegt (EADDRINUSE)** – Läuft Quota schon, öffne die vorhandene Instanz. Einen anderen Port wählst du in Linux mit `PORT=3211 npm start` oder in PowerShell mit `$env:PORT=3211; npm.cmd start`. Öffne dann http://127.0.0.1:3211.
- **CLI nicht gefunden** – Prüfe `codex --version` im selben Terminal. Starte nach der Installation gegebenenfalls das Terminal neu oder setze CODEX_BIN.
- **Anmeldung öffnet sich nicht** – Klicke im Dialog auf „OpenAI öffnen“. Lasse den Server während der gesamten Anmeldung laufen. Verwende bei einem entfernten Backend den Gerätecode.
- **Kein Wochenwert** – Quota zeigt nur die Zeitfenster, die OpenAI für dieses Konto meldet. Ein fehlender Wert bedeutet nicht, dass das Kontingent verbraucht ist.

## Tests

`npm test` prüft Zeitfenster, Empfehlungen, Sortierung sowie die Profilverwaltung und startet einen temporären Testserver auf Port 18327 mit simulierter CLI. Es werden keine echten Konten benötigt.

## Lizenz

Der eigene Code und die Dokumentation dieses Projekts sind unter [CC0 1.0 Universal](LICENSE) freigegeben. Du darfst sie ohne Namensnennung verwenden, ändern und weitergeben, auch kommerziell. Für die separat installierte Codex CLI und externe Dienste gelten deren eigene Bedingungen. Markenrechte bleiben unberührt.
