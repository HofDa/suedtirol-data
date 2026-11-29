# Südtirol in Zahlen

Zweisprachige Astro-Website zur Tourismusentwicklung in Südtirol. Die Gemeindegrenzen kommen aus dem GeoBrowser-WFS und die Nächtigungen aus der kommunalen ASTAT-Zeitreihe 1950–2025.

```sh
npm ci
npm run dev
npm run build
```

`npm run import` lädt die im Importskript referenzierte ASTAT-Ausgabe und die GeoBrowser-Gemeindegrenzen und erzeugt die Daten in `src/data/`. Alternativ akzeptiert der Befehl lokale XLSX- und GeoJSON-Dateien in dieser Reihenfolge. Die Sprachseiten und Grafiken greifen auf dieselben statischen Daten zu.
