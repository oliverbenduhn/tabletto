# Changelog

Alle wichtigen Änderungen an diesem Projekt werden in dieser Datei dokumentiert.

Das Format basiert auf [Keep a Changelog](https://keepachangelog.com/de/1.0.0/),
und dieses Projekt hält sich an [Semantic Versioning](https://semver.org/lang/de/).

## [1.10.0](https://github.com/oliverbenduhn/tabletto/compare/v1.9.0...v1.10.0) (2026-12-10)


### Features

* add notes to medications ([14dc63c](https://github.com/oliverbenduhn/tabletto/commit/14dc63ced6b136e70d328a1716c67e6af9fe5bef))
* add the Tabletto Leitstand interface ([25ce378](https://github.com/oliverbenduhn/tabletto/commit/25ce37867eb260e8897a23aafa0371cd4c329a05))

## [1.9.0](https://github.com/oliverbenduhn/tabletto/compare/v1.8.3...v1.9.0) (2026-12-03)


### Features

* add medication replenishment workflow ([#22](https://github.com/oliverbenduhn/tabletto/issues/22)) ([ad8cb0f](https://github.com/oliverbenduhn/tabletto/commit/ad8cb0fab5c8200d18df3352e48c7640e709a2ca))

## [1.8.3](https://github.com/oliverbenduhn/tabletto/compare/v1.8.2...v1.8.3) (2026-11-18)


### Bug Fixes

* resolve Tabletto stock and history audit findings ([dcab8b0](https://github.com/oliverbenduhn/tabletto/commit/dcab8b0e793a44b403253af875c992972363014e))
* wrap calendar controls on narrow screens ([a715c82](https://github.com/oliverbenduhn/tabletto/commit/a715c829eebae27e8d2bf42bfc8f842cffc28dca))

## [1.8.2](https://github.com/oliverbenduhn/tabletto/compare/v1.8.1...v1.8.2) (2026-10-25)


### Bug Fixes

* resolve repository audit findings ([8d17380](https://github.com/oliverbenduhn/tabletto/commit/8d173806fc2fe2607d44db6b48b0486b9059081a))

## [Unreleased]

### Hinzugefügt

- Optionale Notizen pro Medikament beim Anlegen und Bearbeiten, sichtbar in der Detailansicht und im Datenexport enthalten.

- Nachschubliste im Dashboard mit Vorschlägen bei knappem Bestand, Rezeptstatus, optionaler Apothekenbestellung und Packungsbuchung mit Teillieferungen.

### Behoben

- Manuelle Bestandsbuchungen werden bei Antwortverlust auch nach dem Neuladen desselben Tabs nicht doppelt ausgeführt.
- Bestandsdetails bleiben bei Verlaufsfehlern nutzbar. Der Verlauf zeigt seine eigene Datenfrische; Buchungsfehler sind dem Eingabefeld zugeordnet.
- Metadaten lassen sich auch bei unverändert überfälligem Intervalltermin bearbeiten.

- Zusätzlich beim Containerbau erkannte Abhängigkeitsschwachstellen durch aktualisierte Lockfiles, Multer 2.5 und Nodemailer 10 sowie einen korrigierten CSS-Selector-Parser behoben.

- Alle Befunde des Master-Audits: idempotenter Export-/Import-Rundlauf mit Format 2.1.0, Restore alter Archive, konsistente Reichweiten und Tagesdosierungen.
- Scheduler berücksichtigt Bestandsmessungen und rechnet offene Abzüge vor Änderungen am Einnahmeplan mit dem alten Plan ab.
- Fällige Tagesabzüge werden ab einem bekannten Planbeginn auch beim ersten Scheduler-Lauf nachgeholt. Altbestände ohne Anker werden nicht rückwirkend umgebucht.
- Fehlgeschlagene Statusmails werden erneut versucht; Datenbankzugriffe und parallele Fotoänderungen sind koordiniert.
- Backup verwendet dieselbe Konfiguration wie der Server und sichert Datenbank und referenzierte Fotos unter gemeinsamer Schreibsperre.
- Speicherfehler erhalten Formulareingaben; Bruchbestände, Passwortänderung und Fotoauswahl per Tastatur sind erreichbar.
- Kalendernavigation, deutsche Leerzustände und Datumsdarstellung korrigiert; Ladefehler überschreiben keine Einstellungen.
- Aktuelle Bestände werden bei Rückkehr zur App und regelmäßig neu geladen; ältere Bestandsbewegungen sind nachladbar.

## [1.8.1](https://github.com/oliverbenduhn/tabletto/compare/v1.8.0...v1.8.1) (2026-10-25)


### Bug Fixes

* **history:** show stock movement times in local timezone ([841b63d](https://github.com/oliverbenduhn/tabletto/commit/841b63d4e8430221db3e8b3e9078cdeb04222244))

## [1.8.0](https://github.com/oliverbenduhn/tabletto/compare/v1.7.1...v1.8.0) (2026-07-17)


### Features

* **notifications:** Bestandsinfo-Testmail aus Einstellungen senden ([#11](https://github.com/oliverbenduhn/tabletto/issues/11)) ([96aa7d8](https://github.com/oliverbenduhn/tabletto/commit/96aa7d8334e00e8537fdd10998151d8926208a99))

## [1.7.1](https://github.com/oliverbenduhn/tabletto/compare/v1.7.0...v1.7.1) (2026-07-17)


### Bug Fixes

* **scheduler:** Cron-Pattern beim Start übergeben ([#9](https://github.com/oliverbenduhn/tabletto/issues/9)) ([7c1851d](https://github.com/oliverbenduhn/tabletto/commit/7c1851d1c72268174861b94942986b19bd18da97))

## [1.7.0](https://github.com/oliverbenduhn/tabletto/compare/v1.6.0...v1.7.0) (2026-07-17)


### Features

* **legal:** footer link to legal.benduhn.de ([62dd776](https://github.com/oliverbenduhn/tabletto/commit/62dd776a5e9806cc4064a56f4ac9e154e7fc4202))
* PWA-Unterstützung hinzufügen ([7973aa0](https://github.com/oliverbenduhn/tabletto/commit/7973aa00f7f52bd401671af2fcd9faa5e04dc46a))


### Bug Fixes

* **legal:** replace JSX string expression with HTML entity ([e97e478](https://github.com/oliverbenduhn/tabletto/commit/e97e478d20e635dfe41bc27309935a0102ebb146))
* **legal:** use CSS class instead of inline style object ([0225c33](https://github.com/oliverbenduhn/tabletto/commit/0225c33e15bda11b0cdc5777d16d6193fdb1b2ee))
* **release:** Tagformat und Recovery kompatibel machen ([#7](https://github.com/oliverbenduhn/tabletto/issues/7)) ([f8b1a2a](https://github.com/oliverbenduhn/tabletto/commit/f8b1a2ae852bcf0f4293b8836f87268a15d17745))

## [1.6.0](https://github.com/oliverbenduhn/tabletto/compare/tabletto-v1.5.0...tabletto-v1.6.0) (2026-07-17)


### Features

* **legal:** footer link to legal.benduhn.de ([62dd776](https://github.com/oliverbenduhn/tabletto/commit/62dd776a5e9806cc4064a56f4ac9e154e7fc4202))
* PWA-Unterstützung hinzufügen ([7973aa0](https://github.com/oliverbenduhn/tabletto/commit/7973aa00f7f52bd401671af2fcd9faa5e04dc46a))


### Bug Fixes

* **legal:** replace JSX string expression with HTML entity ([e97e478](https://github.com/oliverbenduhn/tabletto/commit/e97e478d20e635dfe41bc27309935a0102ebb146))
* **legal:** use CSS class instead of inline style object ([0225c33](https://github.com/oliverbenduhn/tabletto/commit/0225c33e15bda11b0cdc5777d16d6193fdb1b2ee))

## [Unreleased]

### Benachrichtigungen

- optionale E-Mail-Benachrichtigungen pro Benutzer (Opt-in): wöchentliche
  Bestandsinfo-Mail sonntags 18:00 sowie konsolidierte Statuswarnung bei
  Verschlechterung des Warnstatus; SMTP global über `.env`
- geschützter und rate-limitierter Testversand der aktuellen Bestandsinfo-Mail
  direkt aus den Einstellungen
- Glossar (`CONTEXT.md`) und ADR zur SMTP-Konfiguration in der
  Backend-Umgebung ergänzt

### Sicherheit und Zuverlässigkeit

- Produktionsstart ohne echtes `JWT_SECRET` unterbunden und Security-Header ergänzt
- private PWA-API-Caches entfernt und Alt-Caches beim Logout bereinigt
- Uploads auf geprüfte Bildsignaturen, Root-Containment und signierte Kurzzeit-URLs gehärtet
- Bestandsänderungen und History transaktional serialisiert
- Scheduler mit dauerhaften Idempotenzmarkern, Zeitzonenlogik und Catch-up abgesichert
- Import/Export 2.0 mit vollständiger Vorvalidierung, Intervallfeldern und Rollback repariert
- konsistentes SQLite-Online-Backup inklusive Uploads umgesetzt
- Containerstart durch reproduzierbaren nativen SQLite-Build, normalisierte
  Leserechte und entfallenes rekursives Laufzeit-`chown` repariert
- Releases an erfolgreiche CI gekoppelt, E2E-Projekte per Datenbank isoliert und
  GHCR als einzige Produktionsimage-Quelle mit signiertem Komodo-Deploy eingeführt

### UI und Qualität

- Intervallformular, irreversible Importbestätigung, Sessionablauf und Tastaturnavigation verbessert
- Kalender auf einzelne prognostizierte Leerstandsereignisse und einheitliche Statusbegriffe umgestellt
- deutsche History-Bezeichnungen, 404-Seite und lokale Systemschriften ergänzt
- Backend-, Migrations-, API-, Mandanten-, Upload- und Scheduler-Tests sowie verpflichtende CI ergänzt
- Laufzeitbasis und Abhängigkeiten auf Node.js 22, Express 5 und sichere Paketstände aktualisiert

### Dokumentation

- Dual-Target-Dokumentation für Entwickler und KI-Agenten neu strukturiert
- kompakten Projekteinstieg und versioniertes Wiki für Architektur, Datenmodell,
  API, Entwicklung, Betrieb, Tests und Sicherheit ergänzt
- kanonisches `AGENTS.md` sowie Adapter für Claude und Cursor hinzugefügt
- Installations-, Komodo- und Release-Anleitungen mit dem aktuellen Codezustand
  abgeglichen
- zuvor dokumentierte Einschränkungen bei Import/Export, Health, Scheduler,
  Backup, PWA-Cache und CI behoben und Dokumentation synchronisiert

## [1.5.0] - 2026-03-28

### Geändert
- 📦 Version auf 1.5.0 erhöht

## [1.3.0] - 2025-12-24

### Hinzugefügt
- 🧠 Benutzerpräferenzen serverseitig gespeichert (Dashboard- und Kalender-Ansicht)
- 📁 Upload-Pfad konfigurierbar über `UPLOADS_PATH` (Persistenz über Volume)
- 🗓️ Mobile Monatsansicht im Kalender
- 🏷️ Hinweis in der Listenansicht für den Tag, an dem ein Medikament leer geht

### Geändert
- 📉 Bestandsabzug läuft immer um 02:00 (unabhängig von manuellen Änderungen)
- 📆 Kalender-Monatsansicht ohne erzwungene 6-Wochen-Ansicht und ohne Fremdmonatstage
- 📋 Listenansicht zeigt Resttage relativ zum Listentag
- 🔧 Wochenansicht entfernt
- 📦 Version auf 1.3.0 erhöht

## [1.0.5] - 2025-11-27

### Hinzugefügt
- ✨ Versionsnummer wird nun im Header angezeigt (rechts neben "Tabletto")
- 🎨 Android-Style Menü mit drei Punkten im Header
- 📦 Import/Export-Funktionalität für alle Benutzerdaten
  - Export als JSON-Datei mit Datum im Dateinamen
  - Import mit Warnung vor Überschreiben bestehender Daten
  - Kompletter Backup aller Medikamente und Historie
- 🔧 Neue API-Endpunkte:
  - `GET /api/data/export` - Exportiert alle Daten
  - `POST /api/data/import` - Importiert Backup-Daten
- 📝 Root package.json für besseres Versionsmanagement
- 🤖 GitHub Actions Workflow für automatische Releases
- 📋 Script zum Synchronisieren der Versionsnummern

### Geändert
- 🎨 Menü-Button ersetzt alten Logout-Button im Header
- 📦 Version auf 1.0.5 erhöht

## [1.0.2] - 2025-11-23

### Hinzugefügt
- 🏥 Health-Check-Endpunkt bei `/health`
- 🔐 Sicherer Docker-Entrypoint mit non-root User
- 📝 Umfassende Dokumentation (CLAUDE.md, DEPLOY-KOMODO.md)
- 🐳 Docker Compose Konfigurationen für verschiedene Szenarien
- 🔧 Named Docker Volumes für stabile Persistenz

### Geändert
- 🔒 Verbesserte CORS-Konfiguration
- 📦 Vite Build-Output zu `build` statt `dist`

## [1.0.0] - 2025-11-20

### Hinzugefügt
- 🎉 Erste stabile Release-Version
- 👤 Benutzer-Authentifizierung (JWT)
- 💊 Medikamentenverwaltung (CRUD)
- 📊 Automatische Bestandsberechnung
- ⚠️ Warnsystem bei niedrigem Bestand
- 📜 Historie aller Bestandsänderungen
- 🐳 Docker Support mit Multi-Stage Build
- 📱 Responsive UI mit Tailwind CSS
- 🔐 Sichere Passwort-Verwaltung (bcrypt)
- 📈 Automatische Berechnungen:
  - Täglicher Verbrauch
  - Verbleibende Tage
  - Depletion-Datum
  - Warning-Status

---

## Versionierung

- **MAJOR** (X.0.0): Breaking Changes, Inkompatible API-Änderungen
- **MINOR** (0.X.0): Neue Features, abwärtskompatibel
- **PATCH** (0.0.X): Bugfixes, abwärtskompatibel

## Links

- [GitHub Repository](https://github.com/oliverbenduhn/tabletto)
- [Dokumentation](README.md)
- [Deployment Guide](DEPLOY-KOMODO.md)
