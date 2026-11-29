# Südtirol in Zahlen

Dreisprachige Astro-Datengeschichte (Deutsch, Italienisch, Ladinisch) zur Tourismusentwicklung in Südtirol: 13 Schritte, durch die man wischt oder tippt, und eine Ansicht zum freien Erkunden. Die Gemeindegrenzen kommen aus dem GeoBrowser-WFS und die Nächtigungen aus der kommunalen ASTAT-Zeitreihe 1950–2025.

```sh
npm ci
npm run dev
npm run build
```

`npm run import` lädt die im Importskript referenzierte ASTAT-Ausgabe und die GeoBrowser-Gemeindegrenzen und erzeugt die Daten in `src/data/`. Alternativ akzeptiert der Befehl lokale XLSX- und GeoJSON-Dateien in dieser Reihenfolge. Die Sprachseiten und Grafiken greifen auf dieselben statischen Daten zu.

## Aufbau

- `src/components/Tourism.astro`: Story-Schritte und Texte; alle Kennzahlen im Text werden beim Build aus den Daten berechnet.
- `src/tourism.ts`: Bühne (Kurve, Karte, Rangliste, Balken), Wischen und Antippen, Erkunden-Ansicht.
- `src/i18n.ts`: Sprachhilfen und ladinische Ortsnamen.
- Direktlinks: `/#crash` öffnet einen Story-Schritt, `/#erkunden-021008` (IT `#esplora-…`, LAD `#descuri-…`) die Erkunden-Ansicht.

Die ladinischen Texte (Badiot) sind ein Entwurf und sollten von einer muttersprachlichen Person geprüft werden.
