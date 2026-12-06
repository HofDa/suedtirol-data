# Südtirol in Zahlen

Datengeschichten über Südtirol aus offenen Daten, auf Deutsch, Italienisch und Ladinisch. Jede Geschichte besteht aus Schritten, durch die man wischt oder tippt, und einer Ansicht zum freien Erkunden.

| Seite | DE | IT | LAD |
| --- | --- | --- | --- |
| Übersicht | `/` | `/it/` | `/lld/` |
| Tourismus 1950–2025 | `/tourismus/` | `/it/turismo/` | `/lld/turism/` |
| Äpfel 2006–2025 | `/aepfel/` | `/it/mele/` | `/lld/pom/` |
| Boden & Wohnen 2006–2025 | `/boden-wohnen/` | `/it/suolo-casa/` | `/lld/tera-ciasa/` |
| Weiße Weihnachten 2002–2025 | `/weisse-weihnachten/` | `/it/bianco-natale/` | `/lld/nadel-blanch/` |
| Abwanderung 2002–2025 | `/abwanderung/` | `/it/emigrazione/` | `/lld/emigraziun/` |
| Unsichtbare Bevölkerung 1950–2026 | `/unsichtbare-bevoelkerung/` | `/it/popolazione-invisibile/` | `/lld/popolaziun-nia-vijibla/` |

```sh
npm ci
npm run dev
npm run build
```

## Daten

- `npm run import` lädt die ASTAT-Tourismuszeitreihe und die GeoBrowser-Gemeindegrenzen nach `src/data/tourism.json` und `src/data/municipalities.json`. Alternativ akzeptiert der Befehl lokale XLSX- und GeoJSON-Dateien in dieser Reihenfolge.
- `npm run import:apples` lädt über die ISTAT-SDMX-Schnittstelle Apfelfläche und -ernte für Südtirol und Italien sowie die Landwirtschaftszählung 2020 je Gemeinde nach `src/data/apples.json`. Jahre, in denen ISTAT die Vorjahreswerte unverändert wiederholt (derzeit 2020), werden als Lücke gespeichert.
- `src/data/apple-reports.json` enthält Werte aus PDF-Berichten: Sortenflächen 2009–2024 (Agrar- und Forstbericht, Tätigkeitsberichte des Apfelkonsortiums; 2020 aus dem Tätigkeitsbericht 2020/21), Auszahlungspreise des Raiffeisenverbands je Sorte für die Ernten 2008–2019 und 2022–2024, Betriebe im g.g.A.-Kontrollsystem, den Vermarktungsanteil der Genossenschaften und Exporte in Drittländer 2020–2024. Preise, Betriebe und Exporte sind von Hand aus den Tabellen übertragen; Abweichungen in den Quellen stehen im Feld `note`. Die Sortenflächen bis 2019 und ab 2022 erzeugt `scripts/parse-varieties.py`; das Skript nennt die Quell-PDFs und prüft jedes Jahr gegen die Gesamtfläche der Tabelle.

- `npm run import:land` erzeugt `src/data/land.json` aus vier Quellen: ISPRA/SNPA „Consumo di suolo“ 2026 (versiegelter Boden je Gemeinde 2006–2025, CC BY 4.0), ASTAT „Bautätigkeit und Immobilienmarkt 2024“ (astat data 01/2026, Marktwerte je Gemeinde und Halbjahresreihe 2003–2024, Quelle Agenzia del Territorio), ASTAT „Entlohnungen in der Privatwirtschaft 2024“ (astat data 10/2026, Quelle INPS) und die Einwohner je Gemeinde am 31.12.2025 aus astat info 28/2026 (PDF, braucht `pdftotext` aus poppler). Lokale Dateien in dieser Reihenfolge sind möglich: `node scripts/import-land.mjs ispra.xlsx immo.xlsx wages.xlsx population.pdf`.
- `uv run scripts/import-snow.py` erzeugt `src/data/snow.json` aus den 24 Eurac-MODIS-Aufnahmen vom 25. Dezember 2002–2025, den Hauptorten des Landes-Geokatalogs (Volkszählung 2001) und den Gemeindegrenzen. Jede Zeile enthält die Anzahl verschneiter, schneefreier und unbeobachteter Rasterzellen. Der Build verwendet die eingecheckte Auswertung.
- `npm run import:emigration` erzeugt `src/data/emigration.json` aus ISTAT-Bilanzdaten (RBD 2002–2018 sowie P2/P3 2019–2025, 2025 vorläufig, nach Staatsbürgerschaft für alle 116 Gemeinden; braucht `unzip`), ASTAT „Demografische Daten 2024“ (`astat data 02/2026`, Tab. 5.2 nach Zielland und Alter) sowie den dokumentierten Kennzahlen aus `astat info 18/2026` (AIRE 2024), der Antwort auf Landtagsanfrage 1633/26, `Arbeitsmarkt-News 10/2025`, der Südstern-Studie 2026 (Universität Innsbruck) und der ASTAT-Jugendstudie 2026.
- `npm run import:guests` erzeugt `src/data/guests.json`: Übernachtungen je Monat 1959–2025 (ASTAT, Zeitreihe zum Tourismus, astat data 06/2026, Tab. 4), Wohnbevölkerung 1970–2024 und Gemeindeflächen (ASTAT, Demografische Daten 2024, astat data 02/2026) sowie den letzten Monat aus der ASTAT-Meldung „Tourismus - August 2026“ (Codename im Skript anpassen, sobald ein neuerer Monat erscheint). Braucht vorher `npm run import` und `npm run import:land`.

## Aufbau

- `src/components/StoryPage.astro`: gemeinsames Gerüst einer Geschichte (Kopfzeile, Fortschritt, Bühne, Texte, Erkunden-Ansicht).
- `src/story.ts`: Steuerung der Schritte (Tippen, Wischen mit mitlaufendem Text, Tastatur), hochzählende Kennzahlen, Teilen, Tipp-Hinweis beim ersten Besuch, Ansichtswechsel und Direktlinks (`#<schritt>`, `#erkunden-<gemeinde>`, IT `#esplora-…`, LAD `#descuri-…`).
- `src/components/Tourism.astro` + `src/tourism.ts`, `src/components/Apples.astro` + `src/apples.ts`, `src/components/Land.astro` + `src/land.ts` usw.: die Geschichten. Alle Zahlen im Text werden beim Build aus den Daten berechnet.
- `src/components/MunicipalMap.astro`: Gemeindekarte.
- `src/components/Hub.astro`: Einstiegsseite mit Landesumriss, wechselnden Kernzahlen, Geschichten (auf dem Handy wischbar), Bedienhinweisen und Quellen. Der Umriss kommt aus `src/data/province-outline.json` (`node scripts/build-outline.mjs`).
- `src/readout.ts`: Werte aus den Grafiken ablesen (Maus: darüberfahren, Handy: gedrückt halten und fahren). Eine Grafik wird ablesbar, indem ihr Container `data-readout="x"` (Zeitreihe, mit Fadenkreuz bei Linien) oder `"xy"` (Karte, Zeilen) bekommt und ihre Elemente `data-tip-label` plus `data-tip`, `data-tip-sub` oder `data-tip-rows` tragen.
- `src/ui.ts`: gemeinsame Bedienhelfer: Lesefortschritt im Browser (Weiterlesen, Status auf der Einstiegsseite), Hinweis-Toasts, Sprachmenü und die Konfetti-Animation am Ende einer Geschichte.
- `src/components/StoryPreview.astro`: Vorschaugrafik einer Geschichte für Karten und Story-Kreise.
- `src/stories.ts`: Verzeichnis aller Geschichten mit Titel, Zeitraum, Quelle, Kernzahlen und Vorschaugrafik. Die Einstiegsseite und der Link „Nächste Geschichte“ am Ende jeder Geschichte lesen von dort.

### Neue Geschichte hinzufügen

1. Route in `src/i18n.ts` (`routes`) für DE, IT und LAD eintragen.
2. Komponente nach dem Muster von `Apples.astro` mit `StoryPage` bauen, dazu ein Skript, das `createStory` aus `src/story.ts` nutzt.
3. Seiten unter `src/pages/` anlegen und einen Eintrag in `storiesFor` in `src/stories.ts` ergänzen.
- `src/i18n.ts`: Sprachen, Routen und ladinische Ortsnamen.

Die ladinischen Texte (Badiot) sind ein Entwurf und sollten von einer muttersprachlichen Person geprüft werden.
