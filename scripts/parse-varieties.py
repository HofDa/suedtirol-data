"""Extract apple variety areas (ha) from the "Bestand der wichtigsten Apfel- und Birnensorten" tables.

Sources (download, then run `pdftotext -layout <file>.pdf <file>.txt` into one folder):
  afb2010_0053-0086  https://www.zobodat.at/pdf/Agrar-Forstbericht-Bozen_2010_0053-0086.pdf
  afb2013            https://www.zobodat.at/pdf/Agrar-Forstbericht-Bozen_2013_0001-0189.pdf
  afb2014            https://www.zobodat.at/pdf/Agrar-Forstbericht-Bozen_2014_0001-0155.pdf
  afb2015            https://www.zobodat.at/pdf/Agrar-Forstbericht-Bozen_2015_0001-0184.pdf
  afb2016            https://www.zobodat.at/pdf/Agrar-Forstbericht-Bozen_2016_0001-0180.pdf
  afb2017            https://www.zobodat.at/pdf/Agrar-Forstbericht-Bozen_2017_0001-0204.pdf
  afb2018            https://www.zobodat.at/pdf/Agrar-Forstbericht-Bozen_2018_0001-0198.pdf
  afb2019            https://www.zobodat.at/pdf/Agrar-Forstbericht-Bozen_2019_0001-0206.pdf
  tb2324             https://www.apfelwelt.it/smartedit/documents/content/sub/_published/suedtirolerapfelkonsortium_taetigkeitsbericht_20232024_es.pdf
  tb2425             https://www.apfelwelt.it/smartedit/documents/content/sub/_published/suedtirolerapfelkonsortium_taetigkeitsbericht_20242025.pdf

Usage: python3 scripts/parse-varieties.py <folder with .txt files>
Writes the per-year areas to stdout as JSON and checks every year against the table total on stderr.
"""
import re, json, sys
D = sys.argv[1]
SOURCES = [  # file, years in table order
    ('afb2010_0053-0086.txt', [2009, 2010]),
    ('afb2013.txt', [2013]),
    ('afb2014.txt', [2013, 2014]),
    ('afb2015.txt', [2014, 2015]),
    ('afb2016.txt', [2015, 2016]),
    ('afb2017.txt', [2016, 2017]),
    ('afb2018.txt', [2017, 2018]),
    ('afb2019.txt', [2018, 2019]),
    ('tb2324.txt', [2022, 2023]),
    ('tb2425.txt', [2023, 2024]),
]
NAMES = [
    (r'Golden Delicious', 'Golden Delicious'), (r'Gala', 'Gala'), (r'Red Delicious', 'Red Delicious'),
    (r'Granny Smith', 'Granny Smith'), (r'Fuji', 'Fuji'), (r'Cripps Pink[^0-9]*', 'Cripps Pink'),
    (r'Braeburn', 'Braeburn'), (r'Nicoter[^0-9]*', 'Kanzi'), (r'Scilate[^0-9]*', 'envy'),
    (r'Pinova', 'Pinova'), (r'Morgenduft', 'Morgenduft'), (r'Topaz', 'Topaz'),
    (r'Shinano Gold[^0-9]*', 'yello'), (r'Roho', 'Roho'), (r'Jonagold', 'Jonagold'),
    (r'Stayman Winesap', 'Stayman Winesap'), (r'Idared', 'Idared'), (r'Elstar', 'Elstar'),
    (r'Civni[^0-9]*', 'Rubens'), (r'[Aa]ndere Apfelsorten', 'andere'), (r'[Aa]lle Birnensorten', 'Birnen'),
    (r'Gesamt(?:ergebnis|fläche)', 'Gesamt'),
]
num = lambda s: float(s.replace('.', '').replace(',', '.'))
out = {}
for file, years in SOURCES:
    text = open(f'{D}/{file}', encoding='utf8').read().splitlines()
    start = next(i for i, l in enumerate(text) if 'Bestand der wichtigsten Apfel' in l)
    seen = set()
    for line in text[start:start + 60]:
        for pattern, name in NAMES:
            if name in seen: continue
            m = re.search(rf'(?<![A-Za-z]){pattern}\s+(\d[\d.]*(?:,\d+)?)\s+(\d[\d,]*)(?:\s+(\d[\d.]*(?:,\d+)?)\s+(\d[\d,]*))?', line)
            if not m: continue
            seen.add(name)
            values = [num(m.group(1))] + ([num(m.group(3))] if m.group(3) and len(years) > 1 else [])
            for year, value in zip(years, values):
                prev = out.setdefault(year, {}).get(name)
                if prev is not None and abs(prev - value) > 0.15:
                    print(f'conflict {year} {name}: {prev} vs {value} ({file})', file=sys.stderr)
                out[year][name] = value
            break
for year in sorted(out):
    row = out[year]
    parts = sum(v for k, v in row.items() if k != 'Gesamt')
    print(year, len(row), 'Gesamt', row.get('Gesamt'), 'Summe', round(parts, 1), 'Golden', row.get('Golden Delicious'), file=sys.stderr)
json.dump({str(y): out[y] for y in sorted(out)}, sys.stdout, ensure_ascii=False)
