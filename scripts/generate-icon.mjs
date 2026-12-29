import fs from 'fs'
import path from 'path'
import zlib from 'zlib'

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[n] = c >>> 0
  }
  return table
})()

function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  }
  return (c ^ 0xffffffff) >>> 0
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii')
  const lenBuf = Buffer.alloc(4)
  lenBuf.writeUInt32BE(data.length, 0)
  const crcBuf = Buffer.alloc(4)
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0)
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf])
}

function distToSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax
  const vy = by - ay
  const wx = px - ax
  const wy = py - ay
  const lenSq = vx * vx + vy * vy
  const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, (wx * vx + wy * vy) / lenSq))
  const cx = ax + t * vx
  const cy = ay + t * vy
  return Math.hypot(px - cx, py - cy)
}

function lerp(a, b, t) {
  return a + (b - a) * Math.max(0, Math.min(1, t))
}

function blendPixel(buf, idx, r, g, b, alpha) {
  const a = Math.max(0, Math.min(1, alpha))
  if (a <= 0) return
  buf[idx] = Math.round(buf[idx] * (1 - a) + r * a)
  buf[idx + 1] = Math.round(buf[idx + 1] * (1 - a) + g * a)
  buf[idx + 2] = Math.round(buf[idx + 2] * (1 - a) + b * a)
}

/**
 * Generates the WiggyAssi Studio Obsidian + Luminous Crimson "W" Crest PNG:
 * - Rounded-square squircle housing with dark obsidian outer bezel (#14141C)
 * - Diagonal luminous crimson-rose gradient (#FB7185/#F43F5E -> #E11D48 -> #9F1239)
 * - Subtle top-edge specular sheen & dark bottom bevel
 * - Crisp, bold white geometric "W" monogram with soft drop shadow
 */
function createWiggyAssiPng(size) {
  const raw = Buffer.alloc(size * (1 + size * 4))
  const c = (size - 1) / 2
  const half = size * 0.455
  const cornerR = size * 0.21
  const bezelW = Math.max(1.0, size * 0.042)
  const strokeW = Math.max(1.25, size * 0.068)
  const aa = Math.max(0.85, size * 0.008)

  // Clean bold "W" vertices matching the WiggyAssi Studio header crest
  const pts = [
    [-0.43, -0.27],
    [-0.22, 0.29],
    [0.0, -0.08],
    [0.22, 0.29],
    [0.43, -0.27]
  ].map(([nx, ny]) => [c + nx * size * 0.56, c + ny * size * 0.56])

  const shadowOffY = Math.max(0.6, size * 0.022)

  for (let y = 0; y < size; y++) {
    const rowStart = y * (1 + size * 4)
    raw[rowStart] = 0
    for (let x = 0; x < size; x++) {
      const dx = Math.abs(x - c)
      const dy = Math.abs(y - c)
      const px = rowStart + 1 + x * 4

      const qx = Math.max(dx - (half - cornerR), 0)
      const qy = Math.max(dy - (half - cornerR), 0)
      const sdf =
        Math.hypot(qx, qy) +
        Math.min(Math.max(dx - (half - cornerR), dy - (half - cornerR)), 0) -
        cornerR

      if (sdf > aa) {
        raw[px] = 0
        raw[px + 1] = 0
        raw[px + 2] = 0
        raw[px + 3] = 0
        continue
      }

      const outerAlpha = Math.max(0, Math.min(1, 0.5 - sdf / aa))
      raw[px + 3] = Math.round(outerAlpha * 255)

      // Dark obsidian outer housing bezel (#14141C) with smooth vertical catchlight
      const vShade = Math.max(-1, Math.min(1, (c - y) / half))
      if (sdf > -bezelW) {
        raw[px] = 20
        raw[px + 1] = 20
        raw[px + 2] = 28
        if (sdf > -bezelW + Math.max(0.7, size * 0.014) && vShade > 0) {
          blendPixel(raw, px, 255, 255, 255, 0.16 * vShade)
        }
        continue
      }

      // Luminous diagonal crimson-rose gradient inside bezel
      const nx = x / Math.max(1, size - 1)
      const ny = y / Math.max(1, size - 1)
      const diag = Math.max(0, Math.min(1, nx * 0.55 + ny * 0.65 - 0.1))

      let r, g, b
      if (diag < 0.5) {
        const t = diag * 2
        r = lerp(251, 225, t) // #FB7185 -> #E11D48
        g = lerp(113, 29, t)
        b = lerp(133, 72, t)
      } else {
        const t = (diag - 0.5) * 2
        r = lerp(225, 159, t) // #E11D48 -> #9F1239
        g = lerp(29, 18, t)
        b = lerp(72, 57, t)
      }

      // Soft upper-left radial sheen for studio glass depth
      const sheenDist = Math.hypot(nx - 0.28, ny - 0.22)
      const sheen = Math.max(0, 1 - sheenDist * 1.9) * 0.22
      r = Math.min(255, r + (255 - r) * sheen)
      g = Math.min(255, g + (255 - g) * sheen)
      b = Math.min(255, b + (255 - b) * sheen)

      raw[px] = Math.round(r)
      raw[px + 1] = Math.round(g)
      raw[px + 2] = Math.round(b)

      // Smooth inner specular highlight along top & soft bevel along bottom (zero hard midline seam!)
      const innerEdge = -sdf - bezelW
      if (innerEdge < size * 0.045) {
        const edgeStrength = 1 - innerEdge / (size * 0.045)
        if (vShade > 0) {
          blendPixel(raw, px, 255, 255, 255, edgeStrength * vShade * 0.3)
        } else {
          blendPixel(raw, px, 40, 6, 16, edgeStrength * -vShade * 0.36)
        }
      }

      // Subtle drop shadow directly under the white "W" monogram
      let minShadow = Infinity
      for (let i = 0; i < pts.length - 1; i++) {
        const d = distToSegment(
          x,
          y - shadowOffY,
          pts[i][0],
          pts[i][1],
          pts[i + 1][0],
          pts[i + 1][1]
        )
        if (d < minShadow) minShadow = d
      }
      if (minShadow < strokeW * 1.45) {
        const sAlpha = Math.max(0, 1 - minShadow / (strokeW * 1.45)) * 0.35
        blendPixel(raw, px, 68, 6, 24, sAlpha)
      }

      // Bold, pure-white geometric "W" monogram
      let minSeg = Infinity
      for (let i = 0; i < pts.length - 1; i++) {
        const d = distToSegment(x, y, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1])
        if (d < minSeg) minSeg = d
      }
      if (minSeg < strokeW + aa) {
        const coreA = Math.max(0, Math.min(1, (strokeW + aa - minSeg) / aa))
        blendPixel(raw, px, 255, 255, 255, coreA)
      }
    }
  }

  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8
  ihdr[9] = 6

  const idat = zlib.deflateSync(raw)
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0))
  ])
}

function buildMultiResIco(pngEntries) {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(pngEntries.length, 4)

  const dirEntries = []
  let offset = 6 + pngEntries.length * 16
  for (const { size, png } of pngEntries) {
    const entry = Buffer.alloc(16)
    entry[0] = size >= 256 ? 0 : size
    entry[1] = size >= 256 ? 0 : size
    entry[2] = 0
    entry[3] = 0
    entry.writeUInt16LE(1, 4)
    entry.writeUInt16LE(32, 6)
    entry.writeUInt32LE(png.length, 8)
    entry.writeUInt32LE(offset, 12)
    dirEntries.push(entry)
    offset += png.length
  }

  return Buffer.concat([header, ...dirEntries, ...pngEntries.map((e) => e.png)])
}

const outDir = path.resolve('build')
fs.mkdirSync(outDir, { recursive: true })

const sizes = [256, 64, 48, 32, 16]
const entries = sizes.map((size) => ({ size, png: createWiggyAssiPng(size) }))

const ico = buildMultiResIco(entries)
const icoPath = path.join(outDir, 'icon.ico')
const logoPath = path.join(outDir, 'logo.png')
fs.writeFileSync(icoPath, ico)
fs.writeFileSync(logoPath, entries[0].png)
console.log(`Generated ${icoPath} (${ico.length} bytes, ${sizes.length} sizes) and ${logoPath}`)
