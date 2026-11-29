// Dissolves the municipal boundaries into one simplified province outline for the hub page.
import mapshaper from 'mapshaper';

await mapshaper.runCommands(
  '-i src/data/municipalities.json -dissolve -simplify 6% keep-shapes -o src/data/province-outline.json format=geojson precision=0.0001 force',
);
console.log('province-outline.json written');
