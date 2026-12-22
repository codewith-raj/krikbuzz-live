import { readdirSync, writeFileSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
const files = [
  '/',
  ...readdirSync('dist/rsc').map((f) => '/rsc/' + f),
  ...readdirSync('dist/bpl').map((f) => '/bpl/' + f),
  '/manifest.webmanifest',
  '/mark.svg',
  '/stadium.svg',
  '/icon-192.png',
  '/icon-512.png',
  ...readdirSync('dist/assets').map((f) => '/assets/' + f),
]
const src = readFileSync('scripts/sw.js', 'utf8')
const hash = createHash('sha256').update(src)
for (const f of files) hash.update(readFileSync('dist' + (f === '/' ? '/index.html' : f)))
writeFileSync(
  'dist/sw.js',
  'const cacheName="krik-' +
    hash.digest('hex').slice(0, 14) +
    '", shell=' +
    JSON.stringify(files) +
    ';\n' +
    src,
)
