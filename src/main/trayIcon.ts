import zlib from 'zlib'
import { NativeImage, nativeImage } from 'electron'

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

function crc32(buf: Buffer): number {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  }
  return (c ^ 0xffffffff) >>> 0
}

function pngChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, 'ascii')
  const lenBuf = Buffer.alloc(4)
  lenBuf.writeUInt32BE(data.length, 0)
  const crcInput = Buffer.concat([typeBuf, data])
  const crcBuf = Buffer.alloc(4)
  crcBuf.writeUInt32BE(crc32(crcInput), 0)
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf])
}

function distToSeg(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const vx = bx - ax
  const vy = by - ay
  const lenSq = vx * vx + vy * vy
  const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / lenSq))
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy))
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * Math.max(0, Math.min(1, t))
}

/**
 * Generates the crisp 32x32 WiggyAssi Studio Obsidian-Crimson "W" Crest PNG for Windows Tray & windows.
 */
export function createJarvisPngBuffer(size = 32): Buffer {
  const raw = Buffer.alloc(size * (1 + size * 4))
  const c = (size - 1) / 2
  const half = size * 0.46
  const cornerR = size * 0.21
  const bezelW = Math.max(1.0, size * 0.044)
  const strokeW = Math.max(1.25, size * 0.072)

  const pts: Array<[number, number]> = [
    [-0.43, -0.27],
    [-0.22, 0.29],
    [0.0, -0.08],
    [0.22, 0.29],
    [0.43, -0.27]
  ].map(([nx, ny]) => [c + nx * size * 0.56, c + ny * size * 0.56])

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

      if (sdf > 0.9) {
        raw[px] = 0
        raw[px + 1] = 0
        raw[px + 2] = 0
        raw[px + 3] = 0
        continue
      }

      const a = Math.round(Math.max(0, Math.min(1, 0.6 - sdf)) * 255)
      if (sdf > -bezelW) {
        raw[px] = 20
        raw[px + 1] = 20
        raw[px + 2] = 28
        raw[px + 3] = a
        continue
      }

      const diag = Math.max(0, Math.min(1, (x / Math.max(1, size - 1)) * 0.55 + (y / Math.max(1, size - 1)) * 0.65 - 0.1))
      let r = diag < 0.5 ? lerp(251, 225, diag * 2) : lerp(225, 159, (diag - 0.5) * 2)
      let g = diag < 0.5 ? lerp(113, 29, diag * 2) : lerp(29, 18, (diag - 0.5) * 2)
      let b = diag < 0.5 ? lerp(133, 72, diag * 2) : lerp(72, 57, (diag - 0.5) * 2)

      let minSeg = Infinity
      for (let i = 0; i < pts.length - 1; i++) {
        const d = distToSeg(x, y, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1])
        if (d < minSeg) minSeg = d
      }
      if (minSeg <= strokeW) {
        const blend = Math.max(0, Math.min(1, (strokeW + 0.6 - minSeg) / 0.85))
        r = lerp(r, 255, blend)
        g = lerp(g, 255, blend)
        b = lerp(b, 255, blend)
      }

      raw[px] = Math.round(r)
      raw[px + 1] = Math.round(g)
      raw[px + 2] = Math.round(b)
      raw[px + 3] = a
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

export function createJarvisIcon(): NativeImage {
  return nativeImage.createFromBuffer(createJarvisPngBuffer(32))
}
