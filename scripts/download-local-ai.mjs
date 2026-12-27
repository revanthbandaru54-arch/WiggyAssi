import { execFileSync } from 'child_process'
import fs from 'fs'
import path from 'path'
import { Readable } from 'stream'
import { finished } from 'stream/promises'

const ROOT = process.cwd()
const RESOURCES_DIR = path.join(ROOT, 'resources')
const WHISPER_DIR = path.join(RESOURCES_DIR, 'whisper')
const WHISPER_MODELS_DIR = path.join(WHISPER_DIR, 'models')
const LLAMA_DIR = path.join(RESOURCES_DIR, 'llama')

const WHISPER_MODEL_NAME = 'ggml-large-v3-turbo-q5_0.bin'
const WHISPER_MODEL_URL = `https://huggingface.co/ggerganov/whisper.cpp/resolve/main/${WHISPER_MODEL_NAME}`
const MIN_WHISPER_MODEL_BYTES = 400 * 1024 * 1024

function findFileRecursive(dir, names) {
  const lowerNames = new Set(names.map((n) => n.toLowerCase()))
  const stack = [dir]
  while (stack.length > 0) {
    const cur = stack.pop()
    for (const entry of fs.readdirSync(cur, { withFileTypes: true })) {
      const full = path.join(cur, entry.name)
      if (entry.isDirectory()) {
        stack.push(full)
      } else if (lowerNames.has(entry.name.toLowerCase())) {
        return full
      }
    }
  }
  return null
}

async function fetchJson(url) {
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'wiggyassi-setup',
      Accept: 'application/vnd.github+json'
    },
    redirect: 'follow'
  })
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`)
  }
  return res.json()
}

async function downloadFile(url, destPath, minBytes = 1024) {
  if (fs.existsSync(destPath) && fs.statSync(destPath).size >= minBytes) {
    const mb = (fs.statSync(destPath).size / 1048576).toFixed(1)
    console.log(`[skip] ${path.relative(ROOT, destPath)} already exists (${mb} MB)`)
    return
  }
  fs.mkdirSync(path.dirname(destPath), { recursive: true })
  console.log(`[get]  ${url}`)
  const res = await fetch(url, {
    headers: { 'User-Agent': 'wiggyassi-setup' },
    redirect: 'follow'
  })
  if (!res.ok || !res.body) {
    throw new Error(`HTTP ${res.status} downloading ${url}`)
  }
  const totalBytes = Number(res.headers.get('content-length') || 0)
  const tmpPath = `${destPath}.tmp`
  const fileStream = fs.createWriteStream(tmpPath)

  let received = 0
  let lastLog = Date.now()
  const nodeStream = Readable.fromWeb(res.body)
  nodeStream.on('data', (chunk) => {
    received += chunk.length
    const now = Date.now()
    if (now - lastLog >= 2500) {
      lastLog = now
      const gotMb = (received / 1048576).toFixed(1)
      if (totalBytes > 0) {
        const pct = ((received / totalBytes) * 100).toFixed(1)
        const totMb = (totalBytes / 1048576).toFixed(1)
        console.log(`[prog] ${path.basename(destPath)}: ${gotMb}/${totMb} MB (${pct}%)`)
      } else {
        console.log(`[prog] ${path.basename(destPath)}: ${gotMb} MB`)
      }
    }
  })

  await finished(nodeStream.pipe(fileStream))
  const finalSize = fs.statSync(tmpPath).size
  if (finalSize < minBytes) {
    fs.rmSync(tmpPath, { force: true })
    throw new Error(`Downloaded file too small (${finalSize} bytes): ${url}`)
  }
  fs.renameSync(tmpPath, destPath)
  console.log(`[ok]   ${path.relative(ROOT, destPath)} (${(finalSize / 1048576).toFixed(1)} MB)`)
}

function extractZipToBinDir(zipPath, targetDir, exeCandidates) {
  const extractTmp = path.join(RESOURCES_DIR, `_extract_${path.basename(targetDir)}`)
  fs.rmSync(extractTmp, { recursive: true, force: true })
  fs.mkdirSync(extractTmp, { recursive: true })
  fs.mkdirSync(targetDir, { recursive: true })

  console.log(`[extract] Extracting ${path.basename(zipPath)}...`)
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

  const foundExe = findFileRecursive(extractTmp, exeCandidates)
  if (!foundExe) {
    throw new Error(`Could not locate any of [${exeCandidates.join(', ')}] in ${path.basename(zipPath)}`)
  }
  const sourceBinDir = path.dirname(foundExe)
  for (const entry of fs.readdirSync(sourceBinDir, { withFileTypes: true })) {
    if (entry.isFile() && /\.(exe|dll)$/i.test(entry.name)) {
      fs.copyFileSync(path.join(sourceBinDir, entry.name), path.join(targetDir, entry.name))
    }
  }

  fs.rmSync(extractTmp, { recursive: true, force: true })
  fs.rmSync(zipPath, { force: true })
  console.log(`[ok]   Installed ${path.basename(foundExe)} + DLLs into ${path.relative(ROOT, targetDir)}`)
}

async function ensureWhisperBinary() {
  if (fs.existsSync(path.join(WHISPER_DIR, 'whisper-cli.exe'))) {
    console.log('[skip] resources/whisper/whisper-cli.exe already present')
    return
  }

  const releases = await fetchJson('https://api.github.com/repos/ggml-org/whisper.cpp/releases?per_page=15')
  let chosen = null
  for (const release of Array.isArray(releases) ? releases : []) {
    const assets = release.assets || []
    const match =
      assets.find((a) => /^whisper-bin-x64\.zip$/i.test(a.name)) ||
      assets.find((a) => /^whisper-blas-bin-x64\.zip$/i.test(a.name)) ||
      assets.find((a) => /bin-x64\.zip$/i.test(a.name) && !/cublas|cuda|opencl/i.test(a.name))
    if (match) {
      chosen = match
      console.log(`[info] Selected whisper.cpp ${release.tag_name} -> ${match.name}`)
      break
    }
  }

  if (!chosen) {
    throw new Error('No Windows x64 zip asset found in recent whisper.cpp releases.')
  }

  const zipPath = path.join(RESOURCES_DIR, chosen.name)
  await downloadFile(chosen.browser_download_url, zipPath, 500 * 1024)
  extractZipToBinDir(zipPath, WHISPER_DIR, ['whisper-cli.exe', 'main.exe'])

  // Normalize legacy main.exe -> whisper-cli.exe if needed
  const mainExe = path.join(WHISPER_DIR, 'main.exe')
  const cliExe = path.join(WHISPER_DIR, 'whisper-cli.exe')
  if (!fs.existsSync(cliExe) && fs.existsSync(mainExe)) {
    fs.copyFileSync(mainExe, cliExe)
  }
}

async function ensureWhisperModel() {
  const modelPath = path.join(WHISPER_MODELS_DIR, WHISPER_MODEL_NAME)
  await downloadFile(WHISPER_MODEL_URL, modelPath, MIN_WHISPER_MODEL_BYTES)
}

async function ensureLlamaServer() {
  if (fs.existsSync(path.join(LLAMA_DIR, 'llama-server.exe'))) {
    console.log('[skip] resources/llama/llama-server.exe already present')
    return
  }

  const releases = await fetchJson('https://api.github.com/repos/ggml-org/llama.cpp/releases?per_page=10')
  let chosen = null
  for (const release of Array.isArray(releases) ? releases : []) {
    const assets = release.assets || []
    const match =
      assets.find((a) => /bin-win-cpu-x64\.zip$/i.test(a.name)) ||
      assets.find((a) => /bin-win-avx2-x64\.zip$/i.test(a.name))
    if (match) {
      chosen = match
      console.log(`[info] Selected llama.cpp ${release.tag_name} -> ${match.name}`)
      break
    }
  }

  if (!chosen) {
    throw new Error('No Windows x64 CPU zip asset found in recent llama.cpp releases.')
  }

  const zipPath = path.join(RESOURCES_DIR, chosen.name)
  await downloadFile(chosen.browser_download_url, zipPath, 1024 * 1024)
  extractZipToBinDir(zipPath, LLAMA_DIR, ['llama-server.exe'])
}

async function main() {
  await ensureWhisperBinary()
  await ensureWhisperModel()
  await ensureLlamaServer()
  console.log('[ok]   On-device Whisper.cpp + large-v3-turbo-q5_0 + llama.cpp server ready!')
}

main().catch((err) => {
  console.error(err.message || err)
  process.exit(1)
})
