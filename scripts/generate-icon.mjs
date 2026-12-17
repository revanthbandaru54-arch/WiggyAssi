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

function blendPixel(buf, idx, r, g, b, alpha) {
  const a = Math.max(0, Math.min(1, alpha))
  if (a <= 0) return
  buf[idx] = Math.round(buf[idx] * (1 - a) + r * a)
  buf[idx + 1] = Math.round(buf[idx + 1] * (1 - a) + g * a)
  buf[idx + 2] = Math.round(buf[idx + 2] * (1 - a) + b * a)
}

/**
 * Generates an original WiggyAssi Cyber-Crest logo PNG:
 * - Obsidian squircle housing (#080B12 -> #0F172A radial glow)
 * - Segmented ice-blue HUD ring (#38BDF8) + top crimson/sky energy node
 * - Stylized geometric "W" monogram with glowing vertex nodes
 */
function createWiggyAssiPng(size) {
  const raw = Buffer.alloc(size * (1 + size * 4))
  const c = (size - 1) / 2
  const half = size * 0.455
  const cornerR = size * 0.145
  const strokeW = Math.max(1.3, size * 0.056)
  const aa = Math.max(0.9, size * 0.008)

  // Normalized "W" monogram vertices in [-1, 1] space
  const pts = [
    [-0.39, -0.25],
    [-0.21, 0.27],
    [0.0, -0.06],
    [0.21, 0.27],
    [0.39, -0.25]
  ].map(([nx, ny]) => [c + nx * size * 0.52, c + ny * size * 0.52])

  for (let y = 0; y < size; y++) {
    const rowStart = y * (1 + size * 4)
    raw[rowStart] = 0
    for (let x = 0; x < size; x++) {
      const dx = Math.abs(x - c)
      const dy = Math.abs(y - c)
      const px = rowStart + 1 + x * 4

      // Rounded-square SDF for squircle badge
      const qx = Math.max(dx - (half - cornerR), 0)
      const qy = Math.max(dy - (half - cornerR), 0)
      const sdf =
        Math.hypot(qx, qy) + Math.min(Math.max(dx - (half - cornerR), dy - (half - cornerR)), 0) - cornerR

      if (sdf > aa) {
        raw[px] = 0
        raw[px + 1] = 0
        raw[px + 2] = 0
        raw[px + 3] = 0
        continue
      }

      const outerAlpha = Math.max(0, Math.min(1, 0.5 - sdf / aa))
      const rDist = Math.hypot(x - c, y - c) / (size * 0.5)

      // Deep obsidian base with soft ice-blue center radial aura
      const glow = Math.max(0, 1 - rDist * 1.15)
      raw[px] = Math.round(8 + glow * 14)
      raw[px + 1] = Math.round(11 + glow * 28)
      raw[px + 2] = Math.round(18 + glow * 52)
      raw[px + 3] = Math.round(outerAlpha * 255)

      // Outer razor-thin cyan bezel rim
      if (sdf > -Math.max(1.2, size * 0.022)) {
        blendPixel(raw, px, 56, 189, 248, 0.72)
      }

      // Segmented inner HUD ring
      const ringRadius = size * 0.355
      const ringThick = Math.max(0.8, size * 0.017)
      const distRing = Math.abs(Math.hypot(x - c, y - c) - ringRadius)
      if (distRing < ringThick + aa) {
        const angle = Math.atan2(y - c, x - c)
        // Subtle 4-quadrant HUD breaks
        const inGap =
          Math.abs(Math.sin(angle * 2)) < 0.14
        if (!inGap) {
          const ringA = Math.max(0, Math.min(1, (ringThick + aa - distRing) / aa))
          blendPixel(raw, px, 56, 189, 248, ringA * 0.85)
        }
      }

      // Top energy spark accent (red-cyan signature nod)
      const topNodeDist = Math.hypot(x - c, y - (c - ringRadius))
      const topNodeR = Math.max(1.2, size * 0.036)
      if (topNodeDist < topNodeR + aa) {
        const nodeA = Math.max(0, Math.min(1, (topNodeR + aa - topNodeDist) / aa))
        blendPixel(raw, px, 244, 63, 94, nodeA)
      }

      // Stylized "W" monogram strokes + soft bloom
      let minSeg = Infinity
      for (let i = 0; i < pts.length - 1; i++) {
        const d = distToSegment(x, y, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1])
        if (d < minSeg) minSeg = d
      }
      if (minSeg < strokeW * 1.9) {
        const bloom = Math.max(0, 1 - minSeg / (strokeW * 1.9))
        blendPixel(raw, px, 56, 189, 248, bloom * 0.45)
      }
      if (minSeg < strokeW + aa) {
        const coreA = Math.max(0, Math.min(1, (strokeW + aa - minSeg) / aa))
        blendPixel(raw, px, 224, 242, 254, coreA)
      }

      // Bright glowing nodes at the 5 "W" vertices
      const nodeR = strokeW * 1.15
      for (let i = 0; i < pts.length; i++) {
        const nd = Math.hypot(x - pts[i][0], y - pts[i][1])
        if (nd < nodeR + aa) {
          const na = Math.max(0, Math.min(1, (nodeR + aa - nd) / aa))
          blendPixel(raw, px, 56, 189, 248, na * 0.95)
        }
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
