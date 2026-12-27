import fs from 'fs'
import path from 'path'

function clamp(v) {
  return Math.max(0, Math.min(255, Math.round(v)))
}

function blend(pixels, idx, r, g, b, a) {
  const alpha = Math.max(0, Math.min(1, a))
  pixels[idx] = clamp(pixels[idx] * (1 - alpha) + r * alpha)
  pixels[idx + 1] = clamp(pixels[idx + 1] * (1 - alpha) + g * alpha)
  pixels[idx + 2] = clamp(pixels[idx + 2] * (1 - alpha) + b * alpha)
}

function distToSeg(px, py, ax, ay, bx, by) {
  const vx = bx - ax
  const vy = by - ay
  const wx = px - ax
  const wy = py - ay
  const lenSq = vx * vx + vy * vy
  const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, (wx * vx + wy * vy) / lenSq))
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy))
}

function drawCyberCrest(pixels, w, h, cx, cy, size) {
  const ringR = size * 0.44
  for (let y = Math.max(0, Math.floor(cy - size)); y < Math.min(h, Math.ceil(cy + size)); y++) {
    for (let x = Math.max(0, Math.floor(cx - size)); x < Math.min(w, Math.ceil(cx + size)); x++) {
      const idx = (y * w + x) * 3
      const dist = Math.hypot(x - cx, y - cy)

      // Outer aurora halo
      if (dist < size * 0.95) {
        const g = Math.pow(1 - dist / (size * 0.95), 2.1)
        blend(pixels, idx, 56, 189, 248, g * 0.25)
      }

      // Segmented ring
      const rd = Math.abs(dist - ringR)
      if (rd < 2.2) {
        const ang = Math.atan2(y - cy, x - cx)
        if (Math.abs(Math.sin(ang * 2)) > 0.16) {
          blend(pixels, idx, 56, 189, 248, (1 - rd / 2.2) * 0.9)
        }
      }

      // Crimson top node
      const td = Math.hypot(x - cx, y - (cy - ringR))
      if (td < size * 0.08) {
        blend(pixels, idx, 244, 63, 94, 1 - td / (size * 0.08))
      }
    }
  }

  // Stylized geometric "W"
  const pts = [
    [-0.27, -0.16],
    [-0.14, 0.18],
    [0.0, -0.04],
    [0.14, 0.18],
    [0.27, -0.16]
  ].map(([nx, ny]) => [cx + nx * size, cy + ny * size])
  const stroke = Math.max(1.5, size * 0.068)

  for (let y = Math.max(0, Math.floor(cy - size * 0.5)); y < Math.min(h, Math.ceil(cy + size * 0.5)); y++) {
    for (let x = Math.max(0, Math.floor(cx - size * 0.5)); x < Math.min(w, Math.ceil(cx + size * 0.5)); x++) {
      let minD = Infinity
      for (let i = 0; i < pts.length - 1; i++) {
        minD = Math.min(minD, distToSeg(x, y, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]))
      }
      const idx = (y * w + x) * 3
      if (minD < stroke * 2.2) {
        blend(pixels, idx, 56, 189, 248, (1 - minD / (stroke * 2.2)) * 0.55)
      }
      if (minD < stroke) {
        blend(pixels, idx, 232, 245, 255, Math.min(1, (stroke - minD) * 1.4))
      }
    }
  }
}

function writeBmp24(filePath, w, h, pixelsRgb) {
  const rowSize = Math.ceil((w * 3) / 4) * 4
  const pixelBytes = rowSize * h
  const fileSize = 54 + pixelBytes
  const buf = Buffer.alloc(fileSize)

  buf.write('BM', 0, 'ascii')
  buf.writeUInt32LE(fileSize, 2)
  buf.writeUInt32LE(54, 10)
  buf.writeUInt32LE(40, 14) // BITMAPINFOHEADER
  buf.writeInt32LE(w, 18)
  buf.writeInt32LE(h, 22) // bottom-up
  buf.writeUInt16LE(1, 26)
  buf.writeUInt16LE(24, 28)
  buf.writeUInt32LE(pixelBytes, 34)

  for (let y = 0; y < h; y++) {
    const dstRow = (h - 1 - y) * rowSize + 54
    for (let x = 0; x < w; x++) {
      const src = (y * w + x) * 3
      const dst = dstRow + x * 3
      buf[dst] = pixelsRgb[src + 2] // B
      buf[dst + 1] = pixelsRgb[src + 1] // G
      buf[dst + 2] = pixelsRgb[src] // R
    }
  }

  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  fs.writeFileSync(filePath, buf)
  return fileSize
}

function generateSidebar(filePath, uninstall = false) {
  const w = 164
  const h = 314
  const px = Buffer.alloc(w * h * 3)

  for (let y = 0; y < h; y++) {
    const ny = y / h
    for (let x = 0; x < w; x++) {
      const nx = x / w
      const idx = (y * w + x) * 3
      // Deep obsidian -> indigo vertical gradient
      let r = 7 + ny * (uninstall ? 26 : 16)
      let g = 9 + ny * (uninstall ? 10 : 18)
      let b = 18 + ny * (uninstall ? 30 : 48)

      // Top radial glow
      const dTop = Math.hypot(nx - 0.5, ny - 0.3)
      if (dTop < 0.72) {
        const glow = Math.pow(1 - dTop / 0.72, 2.0)
        r += glow * (uninstall ? 65 : 28)
        g += glow * (uninstall ? 18 : 65)
        b += glow * (uninstall ? 55 : 120)
      }

      // Faint cyber dot grid
      if (x % 16 === 0 && y % 16 === 0) {
        r += 16
        g += 24
        b += 38
      }

      // Subtle right accent border stripe
      if (x >= w - 2) {
        r = uninstall ? 244 : 56
        g = uninstall ? 63 : 189
        b = uninstall ? 94 : 248
      }

      px[idx] = clamp(r)
      px[idx + 1] = clamp(g)
      px[idx + 2] = clamp(b)
    }
  }

  // Luminous horizontal telemetry bars near bottom
  for (let y = 262; y < 292; y++) {
    for (let x = 22; x < 142; x++) {
      const idx = (y * w + x) * 3
      if (y >= 268 && y <= 270 && x < 126) {
        blend(px, idx, 56, 189, 248, 0.55)
      } else if (y >= 278 && y <= 280 && x < 98) {
        blend(px, idx, 16, 185, 129, 0.55)
      }
    }
  }

  drawCyberCrest(px, w, h, w / 2, 118, 92)
  const size = writeBmp24(filePath, w, h, px)
  console.log(`Generated ${filePath} (${w}x${h}, ${size} bytes)`)
}

function generateHeader(filePath) {
  const w = 150
  const h = 57
  const px = Buffer.alloc(w * h * 3)

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 3
      const nx = x / w
      let r = 8 + nx * 14
      let g = 11 + nx * 18
      let b = 22 + nx * 38
      if (y >= h - 2) {
        r = 56
        g = 189
        b = 248
      }
      px[idx] = clamp(r)
      px[idx + 1] = clamp(g)
      px[idx + 2] = clamp(b)
    }
  }

  drawCyberCrest(px, w, h, 118, 28, 36)
  const size = writeBmp24(filePath, w, h, px)
  console.log(`Generated ${filePath} (${w}x${h}, ${size} bytes)`)
}

const outDir = path.resolve('build')
generateSidebar(path.join(outDir, 'installerSidebar.bmp'), false)
generateSidebar(path.join(outDir, 'uninstallerSidebar.bmp'), true)
generateHeader(path.join(outDir, 'installerHeader.bmp'))
