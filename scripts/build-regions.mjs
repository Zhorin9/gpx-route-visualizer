// Builds public/data/regions/<ISO 3166-1 numeric>.json: the first-level administrative regions of each country
// as TopoJSON with one object, "regions" (name, name_pl). Used by the map sticker's "Region" shape.
//
// Usage: npm run build:regions -- <folder with the unzipped Natural Earth files>
//   needs: ne_10m_admin_0_countries.shp and ne_10m_admin_1_states_provinces.shp
//   source: Natural Earth 10m (public domain, no attribution required)
//
// The shapefiles are not committed; the generated JSON files are.
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const mapshaper = join(root, 'node_modules', 'mapshaper', 'bin', 'mapshaper')
const outDir = join(root, 'public', 'data', 'regions')

// Natural Earth's admin-1 in these countries are provinces / departments; the regions (communities, regions)
// are in the `region` field. Dissolving by it makes "region" mean Baleares, Catalonia, Tuscany, not Barcelona.
const DISSOLVE_TO_REGIONS = ['ESP', 'ITA', 'FRA']
// Natural Earth has no ISO_N3 for these (its own code is -99); the world-atlas ids are used by the app.
const ISO_N3_FIX = { FRA: '250', NOR: '578' }
// Shares of the coastline kept by simplification; `keep-shapes` stops small islands from vanishing.
const SIMPLIFY = '25%'

const dir = resolve(process.argv[2] ?? '')
const shapefile = (part) => {
  const name = readdirSync(dir).find((f) => f.toLowerCase().endsWith('.shp') && f.toLowerCase().includes(part))
  if (!name) throw new Error(`No *${part}*.shp in ${dir}`)
  return join(dir, name)
}
const admin0 = shapefile('admin_0_countries')
const admin1 = shapefile('admin_1_states_provinces')

// mapshaper writes its log (and -info) to stderr; the output is checked by the caller, so errors are thrown here.
const mapshaperRun = (args) => {
  const run = spawnSync(process.execPath, [mapshaper, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  if (run.status !== 0) throw new Error(`mapshaper ${args[0]}…: ${run.stderr || run.stdout}`)
  return `${run.stdout}\n${run.stderr}`
}

const isoFix = Object.entries(ISO_N3_FIX).map(([adm0, iso]) => `adm0_a3=='${adm0}' ? '${iso}' : `).join('')
const regionsCase = `/^(${DISSOLVE_TO_REGIONS.join('|')})$/.test(adm0_a3)`
const prepare = [
  admin1,
  '-join', admin0, 'keys=adm0_a3,ADM0_A3', 'fields=ISO_N3',
  '-each', `ISO_N3 = ${isoFix}ISO_N3`,
  '-filter', "ISO_N3 && ISO_N3 != '-99'",
  '-each', `name = ${regionsCase} ? region : name`,
  '-each', `name_pl = ${regionsCase} ? region : (name_pl || name)`,
  '-each', "rkey = ISO_N3 + '|' + name",
  '-dissolve', 'rkey', 'copy-fields=name,name_pl,ISO_N3',
  '-filter-fields', 'name,name_pl,ISO_N3',
  '-simplify', SIMPLIFY, 'keep-shapes',
  // Layer names get a letter so mapshaper does not read "032" as a number when it looks them up.
  '-each', "CC = 'c' + ISO_N3",
  '-split', 'CC',
]

const tmp = mkdtempSync(join(tmpdir(), 'regions-'))
try {
  // One pass to list the countries (layers), one pass to write each as its own TopoJSON file.
  const info = mapshaperRun([...prepare, '-info'])
  const layers = [...info.matchAll(/^Layer:\s+(\S+)/gm)].map((m) => m[1])
  const isos = layers.map((layer) => layer.slice(1))
  if (!isos.length) throw new Error('No countries found in the Natural Earth files')

  const writes = layers.flatMap((layer) => ['-o', `target=${layer}`, 'format=topojson', 'quantization=100000', join(tmp, `${layer.slice(1)}.json`)])
  mapshaperRun([...prepare, ...writes])

  rmSync(outDir, { recursive: true, force: true })
  mkdirSync(outDir, { recursive: true })
  let written = 0
  for (const iso of isos) {
    const file = join(tmp, `${iso}.json`)
    if (!existsSync(file)) continue
    const topo = JSON.parse(readFileSync(file, 'utf8'))
    // mapshaper names the object after its layer; the app always reads "regions".
    topo.objects = { regions: topo.objects[`c${iso}`] }
    writeFileSync(join(outDir, `${iso}.json`), JSON.stringify(topo))
    written++
  }
  console.log(`Wrote ${written} country files to ${outDir}`)
} finally {
  rmSync(tmp, { recursive: true, force: true })
}
