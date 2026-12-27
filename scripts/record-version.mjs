import fs from 'fs'
import path from 'path'

const ROOT = process.cwd()
const PKG_PATH = path.join(ROOT, 'package.json')
const CHANGELOG_PATH = path.join(ROOT, 'CHANGELOG.md')

function parseArgs(argv) {
  const out = { type: 'auto', title: '', items: '' }
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i]
    const next = argv[i + 1]
    if (key === '--type' && next) {
      out.type = next.toLowerCase()
      i++
    } else if (key === '--title' && next) {
      out.title = next.trim()
      i++
    } else if (key === '--items' && next) {
      out.items = next.trim()
      i++
    }
  }
  return out
}

function inferBumpType(items) {
  const lower = items.map((s) => s.toLowerCase())
  if (lower.some((s) => s.startsWith('breaking:') || s.includes('breaking change') || /^[a-z]+!:/.test(s))) {
    return 'major'
  }
  if (lower.some((s) => s.startsWith('feat:') || s.startsWith('feature:'))) {
    return 'minor'
  }
  return 'patch'
}

function bumpVersion(current, bumpType) {
  const match = /^(\d+)\.(\d+)\.(\d+)/.exec(current.trim())
  if (!match) {
    throw new Error(`Invalid SemVer in package.json: "${current}"`)
  }
  let major = Number(match[1])
  let minor = Number(match[2])
  let patch = Number(match[3])
  if (bumpType === 'major') {
    major++
    minor = 0
    patch = 0
  } else if (bumpType === 'minor') {
    minor++
    patch = 0
  } else {
    patch++
  }
  return `${major}.${minor}.${patch}`
}

function main() {
  const args = parseArgs(process.argv.slice(2))
  const items = args.items
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean)

  if (!args.title || items.length === 0) {
    console.error(
      'Usage: node scripts/record-version.mjs --type <auto|major|minor|patch> --title "Milestone Title" --items "feat: ...; fix: ..."'
    )
    process.exit(1)
  }

  const pkg = JSON.parse(fs.readFileSync(PKG_PATH, 'utf-8'))
  const resolvedType =
    args.type === 'major' || args.type === 'minor' || args.type === 'patch'
      ? args.type
      : inferBumpType(items)
  const nextVersion = bumpVersion(pkg.version, resolvedType)
  const dateStr = new Date().toISOString().slice(0, 10)

  const entryLines = [
    `## [x] v${nextVersion} — ${dateStr} · ${args.title}`,
    ...items.map((item) => {
      const m = /^([a-z]+!?):\s*(.+)$/i.exec(item)
      return m ? `- **${m[1]}:** ${m[2]}` : `- ${item}`
    }),
    ''
  ].join('\n')

  const existing = fs.existsSync(CHANGELOG_PATH)
    ? fs.readFileSync(CHANGELOG_PATH, 'utf-8')
    : '# Changelog\n\n---\n\n'
  const marker = '---\n\n'
  const markerIdx = existing.indexOf(marker)
  const updated =
    markerIdx >= 0
      ? `${existing.slice(0, markerIdx + marker.length)}${entryLines}\n${existing.slice(markerIdx + marker.length)}`
      : `${existing.trimEnd()}\n\n${entryLines}\n`

  fs.writeFileSync(CHANGELOG_PATH, updated, 'utf-8')
  pkg.version = nextVersion
  fs.writeFileSync(PKG_PATH, `${JSON.stringify(pkg, null, 2)}\n`, 'utf-8')

  console.log(`[version:record] v${nextVersion} (${resolvedType}) recorded in CHANGELOG.md and package.json`)
}

main()
