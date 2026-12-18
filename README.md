# LauChat

## Installation und Updates (GitHub)
Erstes Mal:
1. Alle Dateien dieses Ordners in dein GitHub-Repository hochladen
   (Add file -> Upload files; auch der Ordner .github muss mit).
2. Repository -> Releases -> "Create a new release":
   Tag "v1.1.0" eingeben (muss zur "version" in package.json passen), Release veröffentlichen.
3. Unter Actions läuft jetzt der Bau (ca. 5 Min.). Danach hängt im Release
   "LauChat-Setup-<Version>.exe". Diese Datei einmal installieren.

Spätere Updates:
- Geänderte Dateien in das Repository hochladen (Dateien ersetzen),
  neue Version erstellen (z. B. Tag "v1.2.0", version in package.json = 1.2.0).
- Die installierte App findet das Update selbst, lädt es und installiert es
  beim nächsten Beenden (oder per Klick in den Einstellungen).

Hinweis: Das Repository sollte öffentlich sein, sonst kann die App keine Updates laden.
Windows zeigt beim ersten Start evtl. "Der Computer wurde geschützt" (nicht signiert):
"Weitere Informationen" -> "Trotzdem ausführen".

## Anmeldung (einmal einrichten)
Twitch verlangt für jede App eine registrierte Client-ID (öffentlich, kein Geheimnis).
Trage sie einmal in die Datei `config.json` ein, dann reicht für alle Nutzer ein Klick auf "Anmelden":

    { "clientId": "DEINE_CLIENT_ID" }

Die ID bekommst du unter https://dev.twitch.tv/console/apps (Anwendung registrieren,
OAuth-Redirect-URL `http://localhost`, Kategorie "Chat Bot"). Nutze am besten die ID,
mit der du dich bisher angemeldet hast. Ohne Eintrag fragt LauChat wie bisher nach der Client-ID.

## Bedienung
- Kanalname links eintippen + Enter. Tab = Emote-/@Namen vervollständigen.
- Name anklicken = Menü (Timeout, Bann, Entbannen, Löschen). Rechtsklick auf Namen = Usercard
  (Profil, letzte Nachrichten, Mod-Aktionen).
- Tab = Emote-/@Namen-Liste öffnen, Tab/Pfeile = wählen, Enter = übernehmen.
- "Antworten" beim Hover über eine Nachricht (Twitch-Reply), Esc bricht ab.
- Rot = Erwähnung, lila = erste Nachricht, grün = Raid.
- Befehle: /timeout name [Sek|10m] [Grund], /ban, /unban, /delete <id>, /clear,
  /slow [Sek], /slowoff, /subs, /subsoff, /emoteonly, /emoteonlyoff,
  /followers [Dauer], /followersoff, /me
- Zahnrad unten links: Look, Trennlinien, Zeitstempel an/aus, Schriftgröße, Aliase, 7TV-Paints, Layout, Version/Updates, Abmelden.
- Einstellungen und Kanäle werden pro Twitch-Konto auf diesem Computer gespeichert.
- Viele Kanäle: dezente Pfeile zum Durchschalten statt Scrollleiste.
- Kanalliste, Konto-Leiste und Mod-Leiste lassen sich einzeln am Griff ⋮⋮ an jeden Rand ziehen; Größe am Rand der Leiste ziehen (Doppelklick = zurücksetzen), Mod-Leiste am Griff ◢.
- Kanäle in der Liste per Ziehen sortieren. "+" fügt einen Kanal hinzu, der Pfeil daneben lädt Emotes, Badges, Titel und die Chat-Verbindung des aktuellen Kanals neu.
- Beim Öffnen eines Kanals lädt LauChat die Nachrichten der letzten Stunde über den Dienst recent-messages.robotty.de (Drittanbieter, wie bei Chatterino).
- Tab vervollständigt Emotes und @Namen direkt im Eingabefeld (Tab/Umschalt+Tab wechselt, Esc stellt das Getippte wieder her).
- Sound bei Erwähnung (nur eigener Name, nicht bei Aliasen) in den Einstellungen, wenn LauChat nicht im Vordergrund ist oder die Erwähnung in einem anderen Kanal passiert.
- Twitch-Befehle im Eingabefeld (/help zeigt alle): /ban /unban /timeout /untimeout /delete /clear /warn /mod /unmod
  /vip /unvip /mods /vips /announce[blue|green|orange|purple] /shoutout /raid /unraid /marker /commercial /color /w
  /block /unblock /shield /shieldoff /slow /subscribers /followers /emoteonly /uniquechat (+ jeweils ...off) und /me.
  Nach einem Update mit neuen Berechtigungen einmal abmelden und neu anmelden.
- Pins: Angepinnte Nachricht steht klein unter dem Titel (nur für Mods/Streamer sichtbar, Twitch meldet Pins nicht aktiv, LauChat fragt alle 30 s).
  /pin [id] [30s-30m] (ohne ID: letzte Nachricht), /unpin, Button "Pin" an der Nachricht, Rechtsklick -> "Nachricht anpinnen".
- Umfragen/Vorhersagen (nur Streamer): /poll [60s] Frage | A | B, /endpoll, /prediction [2m] Frage | A | B,
  /lockprediction, /cancelprediction, /resolveprediction <nr>.
- Usercard: "Folgt seit" (Mods/Streamer) und Abo-Dauer in Monaten (aus den Chat-Daten, Twitch gibt kein genaues Datum).
- Mit der Maus über ein Emote fahren: vergrößerte Vorschau mit Namen.
- Shared Chat: Profilbild des Quell-Kanals vor jeder Nachricht (auch im eigenen Chat).
- Rechtsklick auf Nachrichtentext: Nachricht oder Rohdaten kopieren (hilft bei der Fehlersuche).
- Einstellungen: Hotkey zum Pausieren des Autoscrolls (solange gehalten), Keywords (gelb), Aliase (rot), eigene Usercard-Buttons (Timeouts/Bann mit Dauer und Grund).

### Ansicht: Chatting- oder Full-Player-Modus
In den Einstellungen unter **Ansicht** wechselst du zwischen zwei Modi (pro Konto gespeichert):
- **Chatting-Modus**: wie bisher, nur der Chat.
- **Full-Player-Modus**: der Stream des aktiven Kanals oben links, der Chat als Spalte rechts. Die Chat-Breite änderst du mit dem Trenner zwischen Player und Chat (Doppelklick: zurücksetzen). Darunter liegen die Mod-Docks (siehe unten).

Der Player nutzt dieselbe Twitch-Anmeldung wie die App (Turbo oder Kanal-Abo entfernt die Werbung). Die Einstellungen öffnen sich im Full-Player-Modus als Panel über der Chat-Spalte, der Stream läuft weiter. Nach dem Update einmal abmelden und neu anmelden.

### Mod-Docks unter dem Player
Nur in Kanälen, in denen du Moderator bist. Jedes Dock lässt sich in den Einstellungen einzeln abschalten; die Größen änderst du an den Trennern (Doppelklick: zurücksetzen).
- **AutoMod**: gehaltene Nachrichten mit Grund, per Knopf zulassen oder ablehnen.
- **Aktivitätsfeed**: Follower, Abos, Geschenk-Abos, Raids und Bits.
- **Mod-Aktionen**: Bans, Timeouts, Löschungen, Warnungen, Chat-Einstellungen und mehr, mit Namen des Mods.

Die Docks laufen über Twitch-EventSub und gelten für den gerade aktiven Kanal; angezeigt wird nur, was seit dem Öffnen passiert ist. **Wichtig:** Für AutoMod und Mod-Aktionen braucht die App neue Berechtigungen. Nach dem Update einmal in den Einstellungen abmelden und neu anmelden.

### Besondere Nachrichten
Ankündigungen (mit Farbe), hervorgehobene Nachrichten, Nachrichten mit Kanalbelohnung, Bits, Abos und Raids werden farbig markiert. Shoutouts erscheinen im Chat und im Aktivitätsfeed, wenn du Mod bist. Eingelöste Kanalpunkte-Belohnungen sieht nur der Streamer selbst (Twitch-Vorgabe); als Mod siehst du nur Belohnungen mit Text. Für Shoutouts und Belohnungen einmal abmelden und neu anmelden.

### 7TV und Badges
- Zero-Width-Emotes von 7TV werden über das vorherige Emote gelegt, nicht daneben angezeigt.
- 7TV-Personal-Emotes werden pro Chatter einmal bei 7TV nachgeschlagen und danach angezeigt.
- Fährst du mit der Maus über ein Badge vor dem Namen, erscheint wie bei Twitch eine Karte mit Bild und Name (bei Abos mit Monaten).
- Tab vervollständigt Emotes, Namen ohne @.

### Emotes und Einstellungen
BetterTTV- und FrankerFaceZ-Emotes (global und pro Kanal) werden zusätzlich zu 7TV angezeigt und lassen sich in den Einstellungen einzeln abschalten. Bei gleichem Namen gewinnt 7TV. Die Einstellungen sind in die Tabs Ansicht, Chat, Mod und Konto sortiert.

## Entwickeln
    npm install
    npm start

## Version 2.0

- Neuer, ruhiger Look: neutrale Flaechen, ein Akzent (Violett) und eine einstellbare Sekundaerfarbe (Standard #edc54f) fuer Logo, Benutzernamen in den Mod-Docks und Akzente in den Einstellungen (Einstellungen > Ansicht > Sekundaerfarbe).
- Pixel-Icons (icons.js) statt Linien-Symbolen; Pixel-Schrift (fonts/) fuer Titel und Dock-Ueberschriften.
- Verschenkte Subs erscheinen im Aktivitaetsfeed als eine Meldung pro Aktion.
- Eintraege in den Mod-Docks sind durch Linien getrennt; Einstellungen oeffnen immer oben.
- 2.0.2: Programm-Icon (icon.ico/icon.png) aus dem LauChat-Logo, Einstellungs-Icon als Fenster mit Zahnrad in der Sekundaerfarbe, Mod-Docks fuellen den Platz unter dem Player besser aus.
- 2.0.3: Aktivitaetsfeed-Icons farbig (Sub lila, Follow rot, Raid gruen), kein lila Punkt mehr in der Kanalliste (nur noch der rote Erwaehnungs-Punkt), Verwarnungen erscheinen in den Mod-Aktionen (auch die Bestaetigung durch den User). Fuer Verwarnungen einmal abmelden und neu anmelden.
- 2.1.0: Bausteine aus dem Figma-UI-Kit: Schalter statt Haekchen, Slider mit gefuelltem Verlauf, Tabs mit Linie, Buttons mit Hover/Gedrueckt, Tags als Pillen, Linien-Kreuze, weicher Fokusring. Neu: Einstellungen > Ansicht > Look: Basic (wie bisher) oder Glassy (leichter Glas-Effekt hinter Kanalleiste und Mod-Docks).

## Danksagung

Shoutout an [Streamline](https://www.streamlinehq.com) (streamlinehq.com) für die Pixel-Icons, die den Stil der Icons in LauChat geprägt haben.
