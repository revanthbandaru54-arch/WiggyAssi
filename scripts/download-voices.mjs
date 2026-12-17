import { execFileSync } from 'child_process'
import fs from 'fs'
import path from 'path'
import { Readable } from 'stream'
import { finished } from 'stream/promises'

const ROOT = process.cwd()
const RESOURCES_DIR = path.join(ROOT, 'resources')
const PIPER_DIR = path.join(RESOURCES_DIR, 'piper')
const VOICES_DIR = path.join(RESOURCES_DIR, 'voices')

const PIPER_ZIP_URL =
  'https://github.com/rhasspy/piper/releases/download/2023.11.14-2/piper_windows_amd64.zip'

const VOICES = [
  {
    id: 'bryce',
    character: 'Spidey',
    baseUrl:
      'https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/bryce/medium',
    prefix: 'en_US-bryce-medium',
    licenseNote: 'Permissive open-source community dataset (see MODEL_CARD)'
  },
  {
    id: 'norman',
    character: 'Dr. Doom',
    baseUrl:
      'https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/norman/medium',
    prefix: 'en_US-norman-medium',
    licenseNote: 'Public Domain LibriVox dataset (see MODEL_CARD)'
  },
  {
    id: 'john',
    character: 'J.A.R.V.I.S. Core',
    baseUrl:
      'https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/john/medium',
    prefix: 'en_US-john-medium',
    licenseNote: 'Public Domain / CC0 permissive dataset (see MODEL_CARD)'
  },
  {
    id: 'ljspeech',
    character: 'Nova',
    baseUrl:
      'https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/ljspeech/medium',
    prefix: 'en_US-ljspeech-medium',
    licenseNote: 'Public Domain LibriVox / LJSpeech corpus (see MODEL_CARD)'
  }
]

async function downloadFile(url, destPath) {
  if (fs.existsSync(destPath) && fs.statSync(destPath).size > 128) {
    console.log(`[skip] ${path.relative(ROOT, destPath)} already exists`)
    return
  }
  fs.mkdirSync(path.dirname(destPath), { recursive: true })
  console.log(`[get]  ${url}`)
  const res = await fetch(url, { redirect: 'follow' })
  if (!res.ok || !res.body) {
    throw new Error(`HTTP ${res.status} downloading ${url}`)
  }
  const tmpPath = `${destPath}.tmp`
  const fileStream = fs.createWriteStream(tmpPath)
  await finished(Readable.fromWeb(res.body).pipe(fileStream))
  fs.renameSync(tmpPath, destPath)
  console.log(`[ok]   ${path.relative(ROOT, destPath)} (${fs.statSync(destPath).size} bytes)`)
}

async function ensurePiper() {
  const piperExe = path.join(PIPER_DIR, 'piper.exe')
  if (fs.existsSync(piperExe)) {
    console.log('[skip] resources/piper/piper.exe already present')
    return
  }

  fs.mkdirSync(PIPER_DIR, { recursive: true })
  const zipPath = path.join(RESOURCES_DIR, 'piper_windows_amd64.zip')
  await downloadFile(PIPER_ZIP_URL, zipPath)

  const extractTmp = path.join(RESOURCES_DIR, '_piper_extract')
  fs.rmSync(extractTmp, { recursive: true, force: true })
  fs.mkdirSync(extractTmp, { recursive: true })

  console.log('[extract] Extracting piper_windows_amd64.zip...')
  execFileSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      `Expand-Archive -Path '${zipPath.replace(/'/g, "''")}' -DestinationPath '${extractTmp.replace(/'/g, "''")}' -Force`
    ],
    { stdio: 'inherit' }
  )

  const nestedDir = path.join(extractTmp, 'piper')
  const sourceDir = fs.existsSync(path.join(nestedDir, 'piper.exe')) ? nestedDir : extractTmp

  fs.cpSync(sourceDir, PIPER_DIR, { recursive: true, force: true })
  fs.rmSync(extractTmp, { recursive: true, force: true })
  fs.rmSync(zipPath, { force: true })

  if (!fs.existsSync(piperExe)) {
    throw new Error('piper.exe not found after extraction!')
  }
  console.log('[ok]   resources/piper/piper.exe ready')
}

async function main() {
  await ensurePiper()

  for (const voice of VOICES) {
    const dir = path.join(VOICES_DIR, voice.id)
    await downloadFile(`${voice.baseUrl}/${voice.prefix}.onnx`, path.join(dir, `${voice.prefix}.onnx`))
    await downloadFile(
      `${voice.baseUrl}/${voice.prefix}.onnx.json`,
      path.join(dir, `${voice.prefix}.onnx.json`)
    )
    await downloadFile(`${voice.baseUrl}/MODEL_CARD`, path.join(dir, 'MODEL_CARD'))
  }

  const licensesMd = [
    '# Open-Source Voice & Engine Licenses',
    '',
    'All TTS binaries and neural voice models bundled in `resources/` are strictly open-source:',
    '',
    '- **Piper TTS Engine** (`resources/piper/`): MIT License (`rhasspy/piper`).',
    ...VOICES.map(
      (v) =>
        `- **${v.character}** (\`${v.prefix}.onnx\`): ${v.licenseNote}. Full card in \`resources/voices/${v.id}/MODEL_CARD\`.`
    ),
    ''
  ].join('\n')
  fs.writeFileSync(path.join(RESOURCES_DIR, 'LICENSES.md'), licensesMd, 'utf-8')
  console.log('[ok]   All open-source voices and LICENSES.md ready!')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
