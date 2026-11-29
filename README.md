# Südtirol in Zahlen

Datengeschichten über Südtirol aus offenen Daten, auf Deutsch, Italienisch und Ladinisch. Jede Geschichte besteht aus Schritten, durch die man wischt oder tippt, und einer Ansicht zum freien Erkunden.

| Seite | DE | IT | LAD |
| --- | --- | --- | --- |
| Übersicht | `/` | `/it/` | `/lld/` |
| Tourismus 1950–2025 | `/tourismus/` | `/it/turismo/` | `/lld/turism/` |
| Äpfel 2006–2025 | `/aepfel/` | `/it/mele/` | `/lld/pom/` |

```sh
npm ci
npm run dev
npm run build
```

## Daten

- `npm run import` lädt die ASTAT-Tourismuszeitreihe und die GeoBrowser-Gemeindegrenzen nach `src/data/tourism.json` und `src/data/municipalities.json`. Alternativ akzeptiert der Befehl lokale XLSX- und GeoJSON-Dateien in dieser Reihenfolge.
- `npm run import:apples` lädt über die ISTAT-SDMX-Schnittstelle Apfelfläche und -ernte für Südtirol und Italien sowie die Landwirtschaftszählung 2020 je Gemeinde nach `src/data/apples.json`. Jahre, in denen ISTAT die Vorjahreswerte unverändert wiederholt (derzeit 2020), werden als Lücke gespeichert.
- `src/data/apple-reports.json` enthält Werte aus PDF-Berichten: Sortenflächen 2009–2024 (Agrar- und Forstbericht, Tätigkeitsberichte des Apfelkonsortiums; 2020 aus dem Tätigkeitsbericht 2020/21), Auszahlungspreise des Raiffeisenverbands je Sorte für die Ernten 2008–2019 und 2022–2024, Betriebe im g.g.A.-Kontrollsystem, den Vermarktungsanteil der Genossenschaften und Exporte in Drittländer 2020–2024. Preise, Betriebe und Exporte sind von Hand aus den Tabellen übertragen; Abweichungen in den Quellen stehen im Feld `note`. Die Sortenflächen bis 2019 und ab 2022 erzeugt `scripts/parse-varieties.py`; das Skript nennt die Quell-PDFs und prüft jedes Jahr gegen die Gesamtfläche der Tabelle.

## Aufbau

- `src/components/StoryPage.astro`: gemeinsames Gerüst einer Geschichte (Kopfzeile, Fortschritt, Bühne, Texte, Erkunden-Ansicht).
- `src/story.ts`: Steuerung der Schritte (Tippen, Wischen, Tastatur), Ansichtswechsel und Direktlinks (`#<schritt>`, `#erkunden-<gemeinde>`, IT `#esplora-…`, LAD `#descuri-…`).
- `src/components/Tourism.astro` + `src/tourism.ts`, `src/components/Apples.astro` + `src/apples.ts`: die beiden Geschichten. Alle Zahlen im Text werden beim Build aus den Daten berechnet.
- `src/components/MunicipalMap.astro`: Gemeindekarte.
- `src/components/Hub.astro`: Einstiegsseite mit Landesumriss, wechselnden Kernzahlen, Geschichten (auf dem Handy wischbar), Bedienhinweisen und Quellen. Der Umriss kommt aus `src/data/province-outline.json` (`node scripts/build-outline.mjs`).
- `src/stories.ts`: Verzeichnis aller Geschichten mit Titel, Zeitraum, Quelle, Kernzahlen und Vorschaugrafik. Die Einstiegsseite und der Link „Nächste Geschichte“ am Ende jeder Geschichte lesen von dort.

### Neue Geschichte hinzufügen

1. Route in `src/i18n.ts` (`routes`) für DE, IT und LAD eintragen.
2. Komponente nach dem Muster von `Apples.astro` mit `StoryPage` bauen, dazu ein Skript, das `createStory` aus `src/story.ts` nutzt.
3. Seiten unter `src/pages/` anlegen und einen Eintrag in `storiesFor` in `src/stories.ts` ergänzen.
- `src/i18n.ts`: Sprachen, Routen und ladinische Ortsnamen.

Die ladinischen Texte (Badiot) sind ein Entwurf und sollten von einer muttersprachlichen Person geprüft werden.
