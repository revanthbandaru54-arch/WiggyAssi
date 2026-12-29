import fs from 'fs'
import path from 'path'

function clamp(v) {
  return Math.max(0, Math.min(255, Math.round(v)))
}

function lerp(a, b, t) {
  return a + (b - a) * Math.max(0, Math.min(1, t))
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

function drawStudioCrest(pixels, w, h, cx, cy, size) {
  const half = size * 0.44
  const cornerR = size * 0.21
  const bezelW = Math.max(1.2, size * 0.04)
  const stroke = Math.max(1.6, size * 0.068)
  const pts = [
    [-0.42, -0.26],
    [-0.21, 0.28],
    [0.0, -0.07],
    [0.21, 0.28],
    [0.42, -0.26]
  ].map(([nx, ny]) => [cx + nx * size * 0.56, cy + ny * size * 0.56])

  for (let y = Math.max(0, Math.floor(cy - size * 0.9)); y < Math.min(h, Math.ceil(cy + size * 0.9)); y++) {
    for (let x = Math.max(0, Math.floor(cx - size * 0.9)); x < Math.min(w, Math.ceil(cx + size * 0.9)); x++) {
      const idx = (y * w + x) * 3
      const dist = Math.hypot(x - cx, y - cy)
      if (dist < size * 0.9) {
        const g = Math.pow(1 - dist / (size * 0.9), 2.1)
        blend(pixels, idx, 244, 63, 94, g * 0.28)
      }

      const dx = Math.abs(x - cx)
      const dy = Math.abs(y - cy)
      const qx = Math.max(dx - (half - cornerR), 0)
      const qy = Math.max(dy - (half - cornerR), 0)
      const sdf =
        Math.hypot(qx, qy) + Math.min(Math.max(dx - (half - cornerR), dy - (half - cornerR)), 0) - cornerR

      if (sdf > 1.0) continue
      const outerA = Math.max(0, Math.min(1, 0.5 - sdf))
      if (sdf > -bezelW) {
        blend(pixels, idx, 20, 20, 28, outerA)
        continue
      }

      const nx = (x - (cx - half)) / Math.max(1, half * 2)
      const ny = (y - (cy - half)) / Math.max(1, half * 2)
      const diag = Math.max(0, Math.min(1, nx * 0.55 + ny * 0.65 - 0.1))
      const r = diag < 0.5 ? lerp(251, 225, diag * 2) : lerp(225, 159, (diag - 0.5) * 2)
      const g = diag < 0.5 ? lerp(113, 29, diag * 2) : lerp(29, 18, (diag - 0.5) * 2)
      const b = diag < 0.5 ? lerp(133, 72, diag * 2) : lerp(72, 57, (diag - 0.5) * 2)
      blend(pixels, idx, r, g, b, outerA)

      let minD = Infinity
      for (let i = 0; i < pts.length - 1; i++) {
        minD = Math.min(minD, distToSeg(x, y, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]))
      }
      if (minD < stroke + 0.8) {
        blend(pixels, idx, 255, 255, 255, Math.max(0, Math.min(1, (stroke + 0.8 - minD) / 1.0)))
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
  buf.writeUInt32LE(40, 14)
  buf.writeInt32LE(w, 18)
  buf.writeInt32LE(h, 22)
  buf.writeUInt16LE(1, 26)
  buf.writeUInt16LE(24, 28)
  buf.writeUInt32LE(pixelBytes, 34)

  for (let y = 0; y < h; y++) {
    const dstRow = (h - 1 - y) * rowSize + 54
    for (let x = 0; x < w; x++) {
      const src = (y * w + x) * 3
      const dst = dstRow + x * 3
      buf[dst] = pixelsRgb[src + 2]
      buf[dst + 1] = pixelsRgb[src + 1]
      buf[dst + 2] = pixelsRgb[src]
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
      // Obsidian-plum ambient gradient matching WiggyAssi Studio
      let r = 12 + ny * 18
      let g = 12 + ny * 10
      let b = 18 + ny * 26

      const dTop = Math.hypot(nx - 0.5, ny - 0.34)
      if (dTop < 0.78) {
        const glow = Math.pow(1 - dTop / 0.78, 2.0)
        r += glow * (uninstall ? 52 : 68)
        g += glow * 14
        b += glow * (uninstall ? 38 : 34)
      }

      if (x % 16 === 0 && y % 16 === 0) {
        r += 16
        g += 14
        b += 22
      }

      // Crisp crimson accent stripe
      if (x >= w - 2) {
        r = 244
        g = 63
        b = 94
      }

      px[idx] = clamp(r)
      px[idx + 1] = clamp(g)
      px[idx + 2] = clamp(b)
    }
  }

  // Subtle crimson + emerald status bars near bottom
  for (let y = 262; y < 292; y++) {
    for (let x = 22; x < 142; x++) {
      const idx = (y * w + x) * 3
      if (y >= 268 && y <= 270 && x < 126) {
        blend(px, idx, 244, 63, 94, 0.75)
      } else if (y >= 278 && y <= 280 && x < 98) {
        blend(px, idx, 16, 185, 129, 0.65)
      }
    }
  }

  drawStudioCrest(px, w, h, w / 2, 118, 92)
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
      let r = 12 + nx * 16
      let g = 12 + nx * 10
      let b = 18 + nx * 22
      if (y >= h - 2) {
        r = 244
        g = 63
        b = 94
      }
      px[idx] = clamp(r)
      px[idx + 1] = clamp(g)
      px[idx + 2] = clamp(b)
    }
  }

  drawStudioCrest(px, w, h, 118, 28, 38)
  const size = writeBmp24(filePath, w, h, px)
  console.log(`Generated ${filePath} (${w}x${h}, ${size} bytes)`)
}

const outDir = path.resolve('build')
generateSidebar(path.join(outDir, 'installerSidebar.bmp'), false)
generateSidebar(path.join(outDir, 'uninstallerSidebar.bmp'), true)
generateHeader(path.join(outDir, 'installerHeader.bmp'))
