Patchnotes: https://app.milanote.com/1XEy661U1lrA0r?p=0m9QVjSKVJ5

# LauChat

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

## Version 2.0

- Neuer, ruhiger Look: neutrale Flaechen, ein Akzent (Violett) und eine einstellbare Sekundaerfarbe (Standard #edc54f) fuer Logo, Benutzernamen in den Mod-Docks und Akzente in den Einstellungen (Einstellungen > Ansicht > Sekundaerfarbe).
- Pixel-Icons (icons.js) statt Linien-Symbolen; Pixel-Schrift (fonts/) fuer Titel und Dock-Ueberschriften.
- Verschenkte Subs erscheinen im Aktivitaetsfeed als eine Meldung pro Aktion.
- Eintraege in den Mod-Docks sind durch Linien getrennt; Einstellungen oeffnen immer oben.
- 2.0.2: Programm-Icon (icon.ico/icon.png) aus dem LauChat-Logo, Einstellungs-Icon als Fenster mit Zahnrad in der Sekundaerfarbe, Mod-Docks fuellen den Platz unter dem Player besser aus.
- 2.0.3: Aktivitaetsfeed-Icons farbig (Sub lila, Follow rot, Raid gruen), kein lila Punkt mehr in der Kanalliste (nur noch der rote Erwaehnungs-Punkt), Verwarnungen erscheinen in den Mod-Aktionen (auch die Bestaetigung durch den User). Fuer Verwarnungen einmal abmelden und neu anmelden.
- 2.1.0: Bausteine aus dem Figma-UI-Kit: Schalter statt Haekchen, Slider mit gefuelltem Verlauf, Tabs mit Linie, Buttons mit Hover/Gedrueckt, Tags als Pillen, Linien-Kreuze, weicher Fokusring. Neu: Einstellungen > Ansicht > Look: Basic (wie bisher) oder Glassy (leichter Glas-Effekt hinter Kanalleiste und Mod-Docks).
- 2.2.0: Neue Seitenleiste rechts neben AutoMod (Unban-Anfragen annehmen oder ablehnen, verdaechtige User, Umfragen, Vorhersagen, Kanalbelohnungen; die letzten drei nur im eigenen Kanal, so will es Twitch). Rechtsklick auf einen Namen im AutoMod oeffnet die Usercard. Der Neustarten-Button ist in der Sekundaerfarbe. Fuer die neuen Funktionen einmal abmelden und neu anmelden.
- 2.2.1: Die Seitenleiste funktioniert jetzt auch als Mod in fremden Kanaelen (Umfragen, Vorhersagen und Kanalbelohnungen sind nicht mehr auf den eigenen Kanal beschraenkt). Lehnt Twitch eine Aktion ab, steht die Fehlermeldung im Fach.
- 2.2.2: Ein Kanal in der Kanalliste blinkt in der Sekundaerfarbe, sobald dein voller Username darin geschrieben wird (nur in nicht aktiven Kanaelen, hoert auf, sobald du ihn oeffnest; bei reduzierter Bewegung statt Blinken eine feste Faerbung).
- 2.2.3: Die Seitenleiste hat jetzt denselben Abstand wie die Mod-Docks untereinander und zeigt alle 5 Icons ohne Scrollen (auch bei niedrigen Docks). Ein Klick auf ein Icon oeffnet das offizielle Twitch-Popup im Programm (Unban-Anfragen, Verdaechtige User, Umfragen, Vorhersagen, Belohnungswarteschlange) in einem eigenen Fenster.
- 2.2.4: Verdaechtige User oeffnet jetzt die richtige Twitch-Seite (low-trust-users). /poll und /endpoll sind auch fuer Mods in fremden Kanaelen erlaubt; lehnt Twitch das per API ab, oeffnet sich das Umfragen-Popup.
- 2.2.5: Das Umfragen-Icon ist aus der Seitenleiste raus (/poll im Chat bleibt). Die Twitch-Popups der Seitenleiste oeffnen im Dark Mode.
- 2.2.6: Roter Live-Punkt oben links neben dem Kanalnamen in der Kanalliste (Live-Status aller Kanaele, Abfrage alle 60 Sekunden). Der Aktivitaetsfeed zeigt jetzt mehr: Piñata (sobald Twitch sie als Chat-Hinweis liefert), Watch Streaks, Bits-Abzeichen, Prime-Upgrades und Sub-Verlaengerungen, Hype Train, Spendenaktionen, Ziele, Umfragen, Vorhersagen sowie Stream-Start und -Ende. Neue Berechtigungen (Hype Train, Spenden, Ziele): einmal abmelden und neu anmelden.
- 2.2.7: Neue Option in den Einstellungen (Mod): Schaltflaechen vor jeder Nachricht (Loeschen, Timeouts 1 m bis 2 w, Bann), optional nur beim Ueberfahren und einzeln abschaltbar. /pin Text sendet die Nachricht und pinnt sie bis zum Stream-Ende (mit Dauer, z. B. /pin 5m Text, zeitlich begrenzt). Neue Berechtigung user:write:chat: einmal abmelden und neu anmelden.
- 2.2.8: Die Mod-Schaltflaechen vor den Nachrichten sind jetzt einzeln abschaltbar (Loeschen, jeder Timeout von 1 m bis 2 w, Bann); die Option "nur beim Ueberfahren" ist entfernt.
- 2.2.9: Die Usercard (z. B. per Rechtsklick im AutoMod) und das Nachrichten-Menue oeffnen nicht mehr hinter dem Videoplayer: Ueberdeckt eines den Player, wird das Bild kurz ausgeblendet (der Ton laeuft weiter) und kommt beim Schliessen zurueck. Der Zeitstempel vor den Nachrichten ist 20 % kleiner.
- 2.3.0: Nachrichten verdaechtiger User erscheinen im Chat orange hinterlegt (per EventSub; fehlen sie im Chat, werden sie selbst eingefuegt). Die Usercard laesst sich per Rechtsklick in allen Mod-Docks oeffnen (AutoMod, Aktivitaet, Mod Actions: auf dem Moderator-Namen der Moderator, sonst der betroffene User). Der Player wird bei geoeffneter Usercard nur verkleinert statt schwarz. Seitenleiste: Zaehler fuer verdaechtige User als roter Punkt (pro User gezaehlt), Popup-Links von Unban-Anfragen und verdaechtigen Usern wieder mit ?id.
- 2.3.1: Nachrichten und Statusaenderungen verdaechtiger User erscheinen zusaetzlich orange hinterlegt in Mod Actions (Rechtsklick auf den Namen oeffnet die Usercard), weil das Twitch-Popup der Seitenleiste im Programm teils keine Nachrichten zeigt.
- 2.4.0: Neues Panel "Verdaechtige Benutzeraktivitaet" nach dem Vorbild von Twitch (Klick auf das Auge in der Seitenleiste, liegt ueber der Chat-Spalte): Reiter Eingeschraenkt / Unter Beobachtung mit Zaehler, Nachrichten mit Gruenden (Ban-Umgeher, Bans in anderen Kanaelen, manuell markiert), Filter, Info, Menue (Nutzer manuell hinzufuegen, Liste leeren, Twitch-Popup). Pro Nachricht: Usercard, Beobachten/Einschraenken/Entfernen, Loeschen, Timeout mit Dauer, Bann. Der rote Punkt an der Seitenleiste zaehlt neue Nachrichten und verschwindet beim Oeffnen. Neue Berechtigung moderator:manage:suspicious_users: einmal abmelden und neu anmelden.
- 2.5.0: Neue Usercard im Twitch-Stil (Rechtsklick auf einen Namen): grosser Kopf mit Avatar, Name, Abzeichen und Chips (Partner/Affiliate, Eingeschraenkt/Unter Beobachtung), Kennzahlen Konto erstellt / Folgt seit / Abo, Beschreibung, Moderation (Timeouts, Bannen, Entbannen), Menue mit @ erwaehnen, Twitch-Profil, Beobachten/Einschraenken/Status entfernen sowie letzte Nachrichten mit Loeschen-Knopf. Das Auge in der Seitenleiste oeffnet wieder das Twitch-Popup (Rechtsklick oder Shift+Klick: Liste in LauChat).
- 2.5.1: Rechtsklick auf einen Namen oeffnet jetzt die offizielle Twitch-Usercard (Popup, inklusive Mod-Kommentare). Shift+Rechtsklick oeffnet weiterhin die LauChat-Usercard.
- 2.6.0: Linksklick auf einen Namen oeffnet die offizielle Twitch-Usercard, Rechtsklick die LauChat-Usercard. Die Belegung ist in Einstellungen > Mod ("Klick auf einen Benutzernamen") frei waehlbar (Twitch-Usercard, LauChat-Usercard, kleines Menue, nichts). Das Auge (Verdaechtige User) ist aus der Seitenleiste entfernt; orange Markierung im Chat und Eintraege in Mod Actions bleiben.
- 2.6.1: Client-ID fest im Installer eingebaut (config.json im Repo), neue Nutzer muessen keine eigene ID mehr eintragen.
- 2.7.0: Rechtsklick auf einen Namen oeffnet ein Schnellmenue mit Timeouts (mit Grund), Bann/Entbannen und vorgefertigten Nachrichten, die per Klick in den Chat gesendet werden; alles einstellbar (Einstellungen > Mod, `{user}` wird durch den Namen ersetzt). Einstellungen lassen sich exportieren und importieren (Einstellungen > Konto). `/user <name>` oeffnet die Twitch-Usercard, in allen Mod-Docks oeffnet ein Linksklick auf den Namen die Twitch-Usercard. Karten und Menues oeffnen sich ueber dem Player, ohne ihn zu verschieben (Standbild waehrend der Anzeige). Aufgeraeumt: nicht mehr erreichbares Panel fuer verdaechtige User entfernt.
- 2.7.1: Die LauChat-Usercard ist entfernt. Namen oeffnen die Twitch-Usercard (Linksklick) oder das Schnellmenue (Rechtsklick); beides ist in Einstellungen > Mod einstellbar.
- 2.8.0: Rechtsklick in den Chat (nicht auf einen Namen) oeffnet ein eigenes Menue mit allgemeinen Nachrichten, die direkt gesendet werden; auf einer Nachricht stehen darunter deren Aktionen (kopieren, anpinnen). Die Nachrichten sind getrennt einstellbar (Einstellungen > Mod, `{channel}` wird durch den Kanalnamen ersetzt). Die Einstellungen heissen jetzt "Schnellmenue auf Namen" (Timeouts/Banns und Nachrichten) und "Chat-Menue". Die Einstellung "Mod-Docks im Full-Player-Modus" ist entfernt, die Docks sind immer an.

## Danksagung

Shoutout an [Streamline](https://www.streamlinehq.com) (streamlinehq.com) für die Pixel-Icons, die den Stil der Icons in LauChat geprägt haben.
