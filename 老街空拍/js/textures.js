// High-detail procedural textures & bump maps (100% offline & file:// safe)
window.OldStreetTextures = (function () {
  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function toTexture(canvas, repeatX, repeatY, srgb) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    if (repeatX && repeatY) tex.repeat.set(repeatX, repeatY);
    if (srgb) tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }

  // 1. Detailed Stone & Bump Map (weathered Taiwanese mountain andesite + moss)
  function createStoneTextures(repeatX = 2, repeatY = 2) {
    const c = makeCanvas(512, 512);
    const b = makeCanvas(512, 512);
    const ctx = c.getContext('2d');
    const btx = b.getContext('2d');

    ctx.fillStyle = '#252429';
    ctx.fillRect(0, 0, 512, 512);
    btx.fillStyle = '#181818';
    btx.fillRect(0, 0, 512, 512);

    const rows = 10;
    const rowH = 512 / rows;
    for (let r = 0; r < rows; r++) {
      let x = (r % 2) * -45;
      while (x < 512) {
        const w = 64 + ((r * 37 + Math.floor(x) * 13) % 62);
        const shade = 44 + ((r * 23 + Math.floor(x) * 11) % 28);
        const warm = ((r + Math.floor(x)) % 3 === 0) ? 7 : 0;

        ctx.fillStyle = `rgb(${shade + warm}, ${shade}, ${shade + 5})`;
        ctx.fillRect(x + 3, r * rowH + 3, w - 6, rowH - 6);

        const bVal = 145 + ((r * 17 + Math.floor(x) * 7) % 65);
        btx.fillStyle = `rgb(${bVal}, ${bVal}, ${bVal})`;
        btx.fillRect(x + 3, r * rowH + 3, w - 6, rowH - 6);

        // Micro-speckle grain
        for (let s = 0; s < 14; s++) {
          const sx = x + 5 + ((s * 29 + r * 13) % Math.max(8, w - 12));
          const sy = r * rowH + 5 + ((s * 17 + Math.floor(x)) % Math.max(8, rowH - 12));
          ctx.fillStyle = s % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.16)';
          ctx.fillRect(sx, sy, 3, 3);
        }

        // Damp moss along crevices
        if ((r * 11 + Math.floor(x)) % 4 === 0) {
          ctx.fillStyle = 'rgba(42, 64, 36, 0.38)';
          ctx.fillRect(x + 3, r * rowH + rowH - 10, w - 6, 7);
        }
        x += w;
      }
    }
    return {
      map: toTexture(c, repeatX, repeatY, true),
      bumpMap: toTexture(b, repeatX, repeatY, false)
    };
  }

  // 2. Detailed Dark Roof Tile & Bump Map
  function createRoofTextures(repeatX = 4, repeatY = 3) {
    const c = makeCanvas(512, 512);
    const b = makeCanvas(512, 512);
    const ctx = c.getContext('2d');
    const btx = b.getContext('2d');

    ctx.fillStyle = '#181a22';
    ctx.fillRect(0, 0, 512, 512);
    btx.fillStyle = '#404040';
    btx.fillRect(0, 0, 512, 512);

    for (let y = 0; y < 512; y += 24) {
      for (let x = 0; x < 512; x += 24) {
        const v = 26 + ((x * 7 + y * 13) % 14);
        ctx.fillStyle = `rgb(${v}, ${v + 2}, ${v + 8})`;
        ctx.fillRect(x + 1, y + 1, 22, 20);
        // Subtle specular top lip
        ctx.fillStyle = 'rgba(255,245,235,0.05)';
        ctx.fillRect(x + 2, y + 2, 20, 3);

        btx.fillStyle = '#c8c8c8';
        btx.fillRect(x + 2, y + 2, 20, 16);
        btx.fillStyle = '#303030';
        btx.fillRect(x, y + 20, 24, 4);
      }
    }
    return {
      map: toTexture(c, repeatX, repeatY, true),
      bumpMap: toTexture(b, repeatX, repeatY, false)
    };
  }

  // 3. Weathered Timber & Brick Textures + Bump
  function createWoodTextures(baseHex = '#4b3426', repeatX = 2, repeatY = 2) {
    const c = makeCanvas(512, 512);
    const b = makeCanvas(512, 512);
    const ctx = c.getContext('2d');
    const btx = b.getContext('2d');

    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 512, 512);
    btx.fillStyle = '#a0a0a0';
    btx.fillRect(0, 0, 512, 512);

    for (let x = 0; x < 512; x += 24) {
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.fillRect(x, 0, 3, 512);
      btx.fillStyle = '#252525';
      btx.fillRect(x, 0, 3, 512);

      const tint = (x % 48 === 0) ? 'rgba(255,220,180,0.06)' : 'rgba(0,0,0,0.08)';
      ctx.fillStyle = tint;
      ctx.fillRect(x + 3, 0, 21, 512);

      // Wood grain streaks
      for (let g = 0; g < 18; g++) {
        const gx = x + 4 + ((g * 7) % 18);
        ctx.fillStyle = 'rgba(15,8,4,0.12)';
        ctx.fillRect(gx, (g * 31) % 512, 1, 90);
      }
    }
    return {
      map: toTexture(c, repeatX, repeatY, true),
      bumpMap: toTexture(b, repeatX, repeatY, false)
    };
  }

  // 4. Realistic Warm Glowing Window (depth + interior curtains/warmth)
  function createWindowTexture(warmIntensity = 1.0) {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    const alpha = Math.min(1, warmIntensity);

    // Warm interior gradient (brighter in center, warmer amber near edges)
    const grad = ctx.createRadialGradient(128, 145, 12, 128, 128, 165);
    grad.addColorStop(0, `rgba(255, 236, 185, ${alpha})`);
    grad.addColorStop(0.5, `rgba(255, 172, 78, ${alpha})`);
    grad.addColorStop(1, `rgba(145, 62, 22, ${alpha})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Subtle interior silhouette (hanging lantern or shelf inside)
    ctx.fillStyle = 'rgba(70, 28, 12, 0.24)';
    ctx.fillRect(24, 185, 208, 70);
    ctx.beginPath();
    ctx.arc(175, 86, 22, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 215, 130, 0.35)';
    ctx.fill();

    // Recessed dark wooden lattice frame
    ctx.fillStyle = '#24160e';
    ctx.fillRect(0, 0, 256, 16);
    ctx.fillRect(0, 240, 256, 16);
    ctx.fillRect(0, 0, 16, 256);
    ctx.fillRect(240, 0, 16, 256);
    for (let i = 1; i < 4; i++) {
      ctx.fillRect(i * 64 - 4, 0, 8, 256);
      ctx.fillRect(0, i * 64 - 4, 256, 8);
    }
    return toTexture(c, 1, 1, true);
  }

  // 5. Original fictional Taiwanese shop sign
  function createShopSignTexture(text, bgHex = '#2a1a12', textHex = '#f5d796', vertical = true) {
    const c = makeCanvas(vertical ? 128 : 384, vertical ? 384 : 128);
    const ctx = c.getContext('2d');

    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, c.width, c.height);

    ctx.strokeStyle = textHex;
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, c.width - 16, c.height - 16);

    ctx.fillStyle = textHex;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (vertical) {
      const chars = Array.from(text);
      const fontSize = Math.min(54, Math.floor((c.height - 48) / chars.length));
      ctx.font = `bold ${fontSize}px "Noto Serif TC", "PMingLiU", "DFKai-SB", serif`;
      const startY = (c.height - (chars.length - 1) * (fontSize + 8)) / 2;
      chars.forEach((ch, idx) => {
        ctx.fillText(ch, c.width / 2, startY + idx * (fontSize + 8));
      });
    } else {
      ctx.font = `bold 52px "Noto Serif TC", "PMingLiU", "DFKai-SB", serif`;
      ctx.fillText(text, c.width / 2, c.height / 2);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
    return tex;
  }

  // 6. Radial glow sprite texture
  function createGlowTexture(innerColor = 'rgba(255, 195, 115, 0.9)', midColor = 'rgba(255, 95, 40, 0.35)') {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(128, 128, 4, 128, 128, 128);
    g.addColorStop(0, innerColor);
    g.addColorStop(0.35, midColor);
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  // 7. Soft mist / cloud puff texture
  function createMistTexture() {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 256);
    const puffs = [
      [128, 128, 115, 0.22],
      [92, 134, 80, 0.16],
      [164, 126, 82, 0.16],
      [126, 102, 74, 0.14]
    ];
    puffs.forEach(([x, y, r, a]) => {
      const g = ctx.createRadialGradient(x, y, 8, x, y, r);
      g.addColorStop(0, `rgba(215, 200, 230, ${a})`);
      g.addColorStop(0.6, `rgba(175, 165, 205, ${a * 0.45})`);
      g.addColorStop(1, 'rgba(175, 165, 205, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    });
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  // 8. Realistic lush mountain tree foliage cluster (alpha-tested billboard texture)
  function createTreeFoliageTexture() {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 256);

    // Draw organic overlapping leaf clusters with twilight shading
    for (let i = 0; i < 85; i++) {
      const ang = (i * 2.39996); // golden angle
      const rad = Math.sqrt(i / 85) * 92;
      const cx = 128 + Math.cos(ang) * rad;
      const cy = 128 + Math.sin(ang) * rad * 0.85;
      const r = 18 + (i % 7) * 3;
      const g = 34 + Math.floor((1 - cy / 256) * 24) + (i % 9);
      ctx.fillStyle = `rgb(${Math.floor(g * 0.55)}, ${g}, ${Math.floor(g * 0.52)})`;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  return {
    createStoneTextures,
    createRoofTextures,
    createWoodTextures,
    createWindowTexture,
    createShopSignTexture,
    createGlowTexture,
    createMistTexture,
    createTreeFoliageTexture
  };
})();
