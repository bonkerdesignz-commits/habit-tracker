import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgbaBuffer) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0; // filter none
    rgbaBuffer.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function blendPixel(buf, width, height, x, y, r, g, b, a) {
  if (x < 0 || y < 0 || x >= width || y >= height || a <= 0) return;
  const idx = (y * width + x) * 4;
  const alpha = Math.min(1, a / 255);
  const inv = 1 - alpha;
  buf[idx] = Math.round(buf[idx] * inv + r * alpha);
  buf[idx + 1] = Math.round(buf[idx + 1] * inv + g * alpha);
  buf[idx + 2] = Math.round(buf[idx + 2] * inv + b * alpha);
  buf[idx + 3] = Math.min(255, Math.round(buf[idx + 3] + a * (1 - buf[idx + 3] / 255)));
}

function drawFocusLockGraphic(size, { transparentBg = false, monochrome = false, roundMask = false, splashScale = 1 } = {}) {
  const buf = Buffer.alloc(size * size * 4);
  const bgR = 11;
  const bgG = 12;
  const bgB = 14;
  const cx = size / 2;
  const cy = size / 2;
  const iconRadius = (size / 2) * splashScale;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const idx = (y * size + x) * 4;
      if (transparentBg) {
        buf[idx + 3] = 0;
      } else {
        if (roundMask) {
          const dist = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
          if (dist > size * 0.48) {
            buf[idx + 3] = 0;
            continue;
          }
        }
        buf[idx] = bgR;
        buf[idx + 1] = bgG;
        buf[idx + 2] = bgB;
        buf[idx + 3] = 255;
      }

      // Normalized coords relative to emblem center
      const nx = (x + 0.5 - cx) / iconRadius;
      const ny = (y + 0.5 - cy) / iconRadius;
      const dist = Math.hypot(nx, ny);

      // Outer precision focus ring (cobalt #3B82F6 or white monochrome)
      const ringDist = Math.abs(dist - 0.56);
      if (ringDist < 0.065) {
        const aa = Math.max(0, Math.min(1, (0.065 - ringDist) / 0.015));
        if (monochrome) {
          blendPixel(buf, size, size, x, y, 255, 255, 255, Math.round(255 * aa));
        } else {
          blendPixel(buf, size, size, x, y, 59, 130, 246, Math.round(255 * aa));
        }
      }

      // Lock shackle arch above center
      const shackleDist = Math.hypot(nx, ny + 0.06);
      const inShackleBand = Math.abs(shackleDist - 0.17) < 0.042 && ny < -0.04;
      const inLeftLeg = Math.abs(nx + 0.17) < 0.042 && ny >= -0.06 && ny <= 0.04;
      const inRightLeg = Math.abs(nx - 0.17) < 0.042 && ny >= -0.06 && ny <= 0.04;
      if (inShackleBand || inLeftLeg || inRightLeg) {
        blendPixel(buf, size, size, x, y, 244, 244, 245, 255);
      }

      // Lock body rounded rect below center
      const bodyLeft = -0.25;
      const bodyRight = 0.25;
      const bodyTop = 0.02;
      const bodyBottom = 0.31;
      if (nx >= bodyLeft && nx <= bodyRight && ny >= bodyTop && ny <= bodyBottom) {
        const cornerR = 0.06;
        const dx = Math.max(bodyLeft + cornerR - nx, 0, nx - (bodyRight - cornerR));
        const dy = Math.max(bodyTop + cornerR - ny, 0, ny - (bodyBottom - cornerR));
        if (Math.hypot(dx, dy) <= cornerR) {
          // Keyhole cutout
          const inKeyCircle = Math.hypot(nx, ny - 0.14) < 0.048;
          const inKeySlot = Math.abs(nx) < 0.022 && ny >= 0.14 && ny <= 0.24;
          if (!inKeyCircle && !inKeySlot) {
            blendPixel(buf, size, size, x, y, 244, 244, 245, 255);
          } else if (!transparentBg && !monochrome) {
            blendPixel(buf, size, size, x, y, 59, 130, 246, 255);
          }
        }
      }
    }
  }
  return encodePng(size, size, buf);
}

function drawSplash(width, height) {
  const buf = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    buf[i * 4] = 11;
    buf[i * 4 + 1] = 12;
    buf[i * 4 + 2] = 14;
    buf[i * 4 + 3] = 255;
  }
  const emblemSize = Math.round(Math.min(width, height) * 0.28);
  const cx = width / 2;
  const cy = height / 2;
  const r = emblemSize / 2;

  const yStart = Math.max(0, Math.floor(cy - r));
  const yEnd = Math.min(height, Math.ceil(cy + r));
  const xStart = Math.max(0, Math.floor(cx - r));
  const xEnd = Math.min(width, Math.ceil(cx + r));

  for (let y = yStart; y < yEnd; y += 1) {
    for (let x = xStart; x < xEnd; x += 1) {
      const nx = (x + 0.5 - cx) / r;
      const ny = (y + 0.5 - cy) / r;
      const dist = Math.hypot(nx, ny);
      const ringDist = Math.abs(dist - 0.56);
      if (ringDist < 0.065) {
        const aa = Math.max(0, Math.min(1, (0.065 - ringDist) / 0.015));
        blendPixel(buf, width, height, x, y, 59, 130, 246, Math.round(255 * aa));
      }
      const shackleDist = Math.hypot(nx, ny + 0.06);
      const inShackleBand = Math.abs(shackleDist - 0.17) < 0.042 && ny < -0.04;
      const inLeftLeg = Math.abs(nx + 0.17) < 0.042 && ny >= -0.06 && ny <= 0.04;
      const inRightLeg = Math.abs(nx - 0.17) < 0.042 && ny >= -0.06 && ny <= 0.04;
      if (inShackleBand || inLeftLeg || inRightLeg) {
        blendPixel(buf, width, height, x, y, 244, 244, 245, 255);
      }
      const bodyLeft = -0.25;
      const bodyRight = 0.25;
      const bodyTop = 0.02;
      const bodyBottom = 0.31;
      if (nx >= bodyLeft && nx <= bodyRight && ny >= bodyTop && ny <= bodyBottom) {
        const cornerR = 0.06;
        const dx = Math.max(bodyLeft + cornerR - nx, 0, nx - (bodyRight - cornerR));
        const dy = Math.max(bodyTop + cornerR - ny, 0, ny - (bodyBottom - cornerR));
        if (Math.hypot(dx, dy) <= cornerR) {
          const inKeyCircle = Math.hypot(nx, ny - 0.14) < 0.048;
          const inKeySlot = Math.abs(nx) < 0.022 && ny >= 0.14 && ny <= 0.24;
          if (!inKeyCircle && !inKeySlot) {
            blendPixel(buf, width, height, x, y, 244, 244, 245, 255);
          } else {
            blendPixel(buf, width, height, x, y, 59, 130, 246, 255);
          }
        }
      }
    }
  }
  return encodePng(width, height, buf);
}

function writeFile(relPath, buffer) {
  const full = path.resolve(process.cwd(), relPath);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, buffer);
}

// Android mipmap launcher icons & adaptive foregrounds
const androidMipmaps = [
  ['mipmap-mdpi', 48, 108],
  ['mipmap-hdpi', 72, 162],
  ['mipmap-xhdpi', 96, 216],
  ['mipmap-xxhdpi', 144, 324],
  ['mipmap-xxxhdpi', 192, 432],
];

for (const [dir, launcherSize, fgSize] of androidMipmaps) {
  writeFile(`android/app/src/main/res/${dir}/ic_launcher.png`, drawFocusLockGraphic(launcherSize));
  writeFile(
    `android/app/src/main/res/${dir}/ic_launcher_round.png`,
    drawFocusLockGraphic(launcherSize, { roundMask: true })
  );
  writeFile(
    `android/app/src/main/res/${dir}/ic_launcher_foreground.png`,
    drawFocusLockGraphic(fgSize, { transparentBg: true, splashScale: 0.72 })
  );
}

// Android notification small icon
writeFile(
  'android/app/src/main/res/drawable/ic_stat_focuslock.png',
  drawFocusLockGraphic(96, { transparentBg: true, monochrome: true })
);

// Android splash screens
const androidSplashes = [
  ['drawable/splash.png', 1080, 1920],
  ['drawable-port-mdpi/splash.png', 320, 480],
  ['drawable-port-hdpi/splash.png', 480, 800],
  ['drawable-port-xhdpi/splash.png', 720, 1280],
  ['drawable-port-xxhdpi/splash.png', 960, 1600],
  ['drawable-port-xxxhdpi/splash.png', 1280, 1920],
  ['drawable-land-mdpi/splash.png', 480, 320],
  ['drawable-land-hdpi/splash.png', 800, 480],
  ['drawable-land-xhdpi/splash.png', 1280, 720],
  ['drawable-land-xxhdpi/splash.png', 1600, 960],
  ['drawable-land-xxxhdpi/splash.png', 1920, 1280],
];

for (const [rel, w, h] of androidSplashes) {
  writeFile(`android/app/src/main/res/${rel}`, drawSplash(w, h));
}

// iOS 1024x1024 universal AppIcon & Splash screens
writeFile(
  'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png',
  drawFocusLockGraphic(1024)
);

const iosSplash = drawSplash(1366, 1366);
writeFile('ios/App/App/Assets.xcassets/Splash.imageset/splash-2732x2732.png', iosSplash);
writeFile('ios/App/App/Assets.xcassets/Splash.imageset/splash-2732x2732-1.png', iosSplash);
writeFile('ios/App/App/Assets.xcassets/Splash.imageset/splash-2732x2732-2.png', iosSplash);

console.log('Generated FOCUSLOCK Android & iOS icons and splash screens.');
