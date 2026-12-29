/* 四季小車 — 主遊戲迴圈、操控、光影過渡、迷你地圖與音效 */
(function () {
  'use strict';

  const errorBox = document.getElementById('error-box');
  const errorMsg = document.getElementById('error-msg');
  function showError(msg) {
    errorMsg.textContent = msg;
    errorBox.classList.remove('hidden');
  }

  if (typeof THREE === 'undefined' || !window.TaiwanIsland || !window.PaperCar) {
    showError('缺少必要的 3D 元件（three.min.js 或場景腳本），請確認「四季小車」資料夾內的檔案完整。');
    return;
  }

  // ---------- 1. 初始化 Three.js 場景 ----------
  const canvas = document.getElementById('game-canvas');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (err) {
    showError('瀏覽器無法啟用 WebGL 3D 繪圖，請改用較新版本的 Chrome、Edge 或 Safari。');
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.88;

  const scene = new THREE.Scene();
  const initialSeason = TaiwanIsland.SEASONS.spring;
  scene.background = new THREE.Color(initialSeason.sky);
  scene.fog = new THREE.FogExp2(initialSeason.fog, initialSeason.fogDensity);

  const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.5, 420);
  camera.position.set(0, 34, -62);

  // ---------- 2. 柔和有層次的紙雕光影 ----------
  const hemiLight = new THREE.HemisphereLight(initialSeason.hemiSky, initialSeason.hemiGround, 0.56);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(initialSeason.sunColor, 0.92);
  sunLight.position.set(42, 68, 36);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 2048;
  sunLight.shadow.mapSize.height = 2048;
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 220;
  const d = 76;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.0006;
  scene.add(sunLight);

  // 柔和補光（背光面依然看得出可愛的紙雕摺角）
  const rimLight = new THREE.DirectionalLight(0xfff5e8, 0.22);
  rimLight.position.set(-48, 28, -42);
  scene.add(rimLight);

  // ---------- 3. 建立台灣小島與小車 ----------
  const island = TaiwanIsland.createIsland(scene);
  const car = PaperCar.createPaperCar();
  scene.add(car.root);

  // 湯屋暖橘點光源（讓冬天湯屋更有溫度）
  const onsenLight = new THREE.PointLight(0xffb566, 1.35, 18);
  onsenLight.position.set(9.2, island.GROUND_Y + 3.0, 9.6);
  scene.add(onsenLight);

  // 尾氣可愛紙雲粒子池
  const puffGeom = new THREE.IcosahedronGeometry(0.28, 0);
  const puffMat = new THREE.MeshBasicMaterial({ color: 0xfffaf2, transparent: true, opacity: 0.72 });
  const puffs = [];
  let puffTimer = 0;

  function spawnExhaust(x, y, z) {
    const m = new THREE.Mesh(puffGeom, puffMat.clone());
    m.position.set(x, y, z);
    scene.add(m);
    puffs.push({ mesh: m, life: 0, maxLife: 0.75 });
  }

  // ---------- 4. 遊戲狀態 ----------
  const START_POS = { x: 1.0, z: -16.5, heading: Math.PI }; // 面向正北春天櫻花拱門
  const state = {
    started: false,
    x: START_POS.x,
    z: START_POS.z,
    heading: START_POS.heading,
    speed: 0,
    steer: 0,
    currentSeason: 'spring',
    visited: new Set(),
    completedShown: false,
    audioEnabled: true,
    bannerTimer: 0,
    hornCooldown: 0
  };

  car.root.position.set(state.x, island.GROUND_Y + 0.08, state.z);
  car.root.rotation.y = state.heading;

  // ---------- 5. 溫馨 Web Audio API 音效 ----------
  let audioCtx = null;
  function ensureAudio() {
    if (!state.audioEnabled) return null;
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      audioCtx = new AC();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  // 季節切換柔和風鈴聲
  const SEASON_CHORDS = {
    spring: [523.25, 659.25, 783.99],
    summer: [587.33, 739.99, 880.0],
    autumn: [440.0, 523.25, 659.25],
    winter: [493.88, 659.25, 987.77]
  };

  function playSeasonChime(seasonId) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const notes = SEASON_CHORDS[seasonId] || SEASON_CHORDS.spring;
    const now = ctx.currentTime;
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.09);
      gain.gain.setValueAtTime(0.0001, now + i * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.06, now + i * 0.09 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.09 + 0.85);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.9);
    });
  }

  // 可愛雙音小喇叭
  function playHorn() {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.14].forEach((offset, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(i === 0 ? 480 : 580, now + offset);
      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.075, now + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.14);
    });
  }

  // ---------- 6. HUD 元素與季節提示 ----------
  const startOverlay = document.getElementById('start-overlay');
  const startBtn = document.getElementById('start-btn');
  const hud = document.getElementById('hud');
  const seasonDot = document.getElementById('season-dot');
  const seasonLabel = document.getElementById('season-label');
  const seasonSub = document.getElementById('season-sub');
  const seasonBanner = document.getElementById('season-banner');
  const bannerTag = document.getElementById('banner-tag');
  const bannerTitle = document.getElementById('banner-title');
  const bannerDesc = document.getElementById('banner-desc');
  const speedValue = document.getElementById('speed-value');
  const completeToast = document.getElementById('complete-toast');
  const audioBtn = document.getElementById('audio-btn');
  const hornBtn = document.getElementById('horn-btn');
  const resetBtn = document.getElementById('reset-btn');
  const visitDots = Array.from(document.querySelectorAll('.visit-dot'));

  function showSeasonBanner(seasonId, playSound) {
    const info = TaiwanIsland.SEASONS[seasonId];
    if (!info) return;

    seasonDot.style.background = info.color;
    seasonDot.style.boxShadow = `0 0 0 4px ${info.color}44`;
    seasonLabel.textContent = info.label;
    seasonSub.textContent = info.sub;

    bannerTag.textContent = info.tag;
    bannerTitle.textContent = info.title;
    bannerTitle.style.color = '#3a3631';
    bannerDesc.textContent = info.desc;

    seasonBanner.classList.add('show');
    state.bannerTimer = 3.2;

    if (!state.visited.has(seasonId)) {
      state.visited.add(seasonId);
      visitDots.forEach((dot) => {
        if (dot.dataset.season === seasonId) dot.classList.add('visited');
      });
      if (state.visited.size === 4 && !state.completedShown) {
        state.completedShown = true;
        completeToast.classList.remove('hidden');
        setTimeout(() => completeToast.classList.add('hidden'), 5200);
      }
    }

    if (playSound) playSeasonChime(seasonId);
  }

  // 鳴笛＋放一盞天燈彩蛋
  function triggerHornAndLantern() {
    if (state.hornCooldown > 0) return;
    state.hornCooldown = 0.55;
    playHorn();
    island.releasePlayerLantern(state.x, state.z);
  }

  function resetCar() {
    state.x = START_POS.x;
    state.z = START_POS.z;
    state.heading = START_POS.heading;
    state.speed = 0;
    state.steer = 0;
    car.root.position.set(state.x, island.GROUND_Y + 0.08, state.z);
    car.root.rotation.y = state.heading;
  }

  // ---------- 7. 鍵盤與手機觸控輸入 ----------
  const input = { up: false, down: false, left: false, right: false, brake: false };

  function setKey(code, pressed) {
    switch (code) {
      case 'ArrowUp': case 'KeyW': input.up = pressed; break;
      case 'ArrowDown': case 'KeyS': input.down = pressed; break;
      case 'ArrowLeft': case 'KeyA': input.left = pressed; break;
      case 'ArrowRight': case 'KeyD': input.right = pressed; break;
      case 'Space': input.brake = pressed; break;
      case 'KeyR': if (pressed && state.started) resetCar(); break;
      case 'KeyE': if (pressed && state.started) triggerHornAndLantern(); break;
      case 'KeyM':
        if (pressed) toggleAudio();
        break;
      default: break;
    }
  }

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    setKey(e.code, true);
  }, { passive: false });

  window.addEventListener('keyup', (e) => setKey(e.code, false));

  function bindTouchButton(id, field) {
    const btn = document.getElementById(id);
    if (!btn) return;
    const onDown = (e) => {
      e.preventDefault();
      input[field] = true;
      btn.classList.add('active');
    };
    const onUp = (e) => {
      e.preventDefault();
      input[field] = false;
      btn.classList.remove('active');
    };
    btn.addEventListener('pointerdown', onDown);
    btn.addEventListener('pointerup', onUp);
    btn.addEventListener('pointercancel', onUp);
    btn.addEventListener('pointerleave', onUp);
  }

  bindTouchButton('btn-left', 'left');
  bindTouchButton('btn-right', 'right');
  bindTouchButton('btn-up', 'up');
  bindTouchButton('btn-down', 'down');

  const btnAction = document.getElementById('btn-action');
  if (btnAction) {
    btnAction.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      btnAction.classList.add('active');
      triggerHornAndLantern();
    });
    btnAction.addEventListener('pointerup', () => btnAction.classList.remove('active'));
    btnAction.addEventListener('pointercancel', () => btnAction.classList.remove('active'));
  }

  function toggleAudio() {
    state.audioEnabled = !state.audioEnabled;
    audioBtn.textContent = state.audioEnabled ? '🔊' : '🔇';
  }
  audioBtn.addEventListener('click', toggleAudio);
  hornBtn.addEventListener('click', triggerHornAndLantern);
  resetBtn.addEventListener('click', resetCar);

  startBtn.addEventListener('click', () => {
    if (state.started) return;
    state.started = true;
    ensureAudio();
    startOverlay.classList.add('fade-out');
    hud.classList.remove('hidden');
    setTimeout(() => startOverlay.classList.add('hidden'), 600);
    const s = island.getSeasonAt(state.x, state.z);
    state.currentSeason = s;
    showSeasonBanner(s, true);
  });

  // ---------- 8. 迷你台灣小島雷達圖 ----------
  const minimap = document.getElementById('minimap');
  const mctx = minimap.getContext('2d');
  const mw = minimap.width;
  const mh = minimap.height;

  function worldToMap(x, z) {
    return [mw * 0.5 + x * 1.48, mh * 0.5 + z * 1.15];
  }

  function drawMinimap() {
    mctx.clearRect(0, 0, mw, mh);

    // 海面背景
    mctx.fillStyle = '#c5e4ec';
    mctx.fillRect(0, 0, mw, mh);

    // 台灣輪廓
    mctx.save();
    mctx.beginPath();
    TaiwanIsland.TAIWAN_OUTLINE.forEach(([x, z], i) => {
      const [mx, my] = worldToMap(x, z);
      if (i === 0) mctx.moveTo(mx, my);
      else mctx.lineTo(mx, my);
    });
    mctx.closePath();
    mctx.fillStyle = '#efe7d2';
    mctx.fill();
    mctx.clip();

    // 四季節分區色塊
    const ySpring = worldToMap(0, -15)[1];
    const ySummer = worldToMap(0, 18)[1];
    const xMid = worldToMap(0, 0)[0];
    mctx.fillStyle = 'rgba(232, 154, 176, 0.52)';
    mctx.fillRect(0, 0, mw, ySpring);
    mctx.fillStyle = 'rgba(216, 155, 72, 0.45)';
    mctx.fillRect(0, ySpring, xMid, ySummer - ySpring);
    mctx.fillStyle = 'rgba(126, 163, 196, 0.48)';
    mctx.fillRect(xMid, ySpring, mw - xMid, ySummer - ySpring);
    mctx.fillStyle = 'rgba(77, 166, 184, 0.45)';
    mctx.fillRect(0, ySummer, mw, mh - ySummer);

    // 環島公路虛線
    mctx.beginPath();
    TaiwanIsland.ROAD_LOOP.forEach(([x, z], i) => {
      const [mx, my] = worldToMap(x, z);
      if (i === 0) mctx.moveTo(mx, my);
      else mctx.lineTo(mx, my);
    });
    mctx.closePath();
    mctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
    mctx.lineWidth = 2.4;
    mctx.stroke();
    mctx.restore();

    // 台灣邊框
    mctx.beginPath();
    TaiwanIsland.TAIWAN_OUTLINE.forEach(([x, z], i) => {
      const [mx, my] = worldToMap(x, z);
      if (i === 0) mctx.moveTo(mx, my);
      else mctx.lineTo(mx, my);
    });
    mctx.closePath();
    mctx.strokeStyle = '#ffffff';
    mctx.lineWidth = 2;
    mctx.stroke();

    // 四區小標籤
    mctx.font = 'bold 11px "PingFang TC", "Microsoft JhengHei", sans-serif';
    mctx.textAlign = 'center';
    mctx.textBaseline = 'middle';
    mctx.fillStyle = '#5c4048';
    mctx.fillText('春', mw * 0.5, 34);
    mctx.fillStyle = '#614a22';
    mctx.fillText('秋', mw * 0.34, 86);
    mctx.fillStyle = '#334d63';
    mctx.fillText('冬', mw * 0.67, 86);
    mctx.fillStyle = '#25525c';
    mctx.fillText('夏', mw * 0.5, 134);

    // 小車位置箭頭
    const [cx, cy] = worldToMap(state.x, state.z);
    mctx.save();
    mctx.translate(cx, cy);
    mctx.rotate(Math.atan2(Math.sin(state.heading), Math.cos(state.heading)));
    mctx.beginPath();
    mctx.moveTo(0, 6.5);
    mctx.lineTo(-4.8, -5.0);
    mctx.lineTo(4.8, -5.0);
    mctx.closePath();
    mctx.fillStyle = '#d95b4c';
    mctx.fill();
    mctx.strokeStyle = '#fff';
    mctx.lineWidth = 1.6;
    mctx.stroke();
    mctx.restore();
  }

  // ---------- 9. 環境氛圍平滑過渡 ----------
  const targetSky = new THREE.Color(initialSeason.sky);
  const targetFog = new THREE.Color(initialSeason.fog);
  const targetSun = new THREE.Color(initialSeason.sunColor);
  const targetHemiSky = new THREE.Color(initialSeason.hemiSky);
  const targetHemiGround = new THREE.Color(initialSeason.hemiGround);
  const targetSea = new THREE.Color(initialSeason.seaColor);

  function updateAtmosphere(dt) {
    const s = TaiwanIsland.SEASONS[state.currentSeason];
    const k = Math.min(1, dt * 1.45);
    targetSky.setHex(s.sky);
    targetFog.setHex(s.fog);
    targetSun.setHex(s.sunColor);
    targetHemiSky.setHex(s.hemiSky);
    targetHemiGround.setHex(s.hemiGround);
    targetSea.setHex(s.seaColor);

    scene.background.lerp(targetSky, k);
    scene.fog.color.lerp(targetFog, k);
    scene.fog.density = THREE.MathUtils.lerp(scene.fog.density, s.fogDensity, k);
    sunLight.color.lerp(targetSun, k);
    sunLight.intensity = THREE.MathUtils.lerp(sunLight.intensity, s.sunIntensity, k);
    hemiLight.color.lerp(targetHemiSky, k);
    hemiLight.groundColor.lerp(targetHemiGround, k);
    island.seaMat.color.lerp(targetSea, k);
  }

  // ---------- 10. 車輛物理與鏡頭追隨 ----------
  const camTargetPos = new THREE.Vector3();
  const camLookAt = new THREE.Vector3();

  function updateCarPhysics(dt, time) {
    const maxSpeed = 23.0;
    const maxRev = -9.5;
    const accel = 26.0;
    const drag = 10.5;

    if (input.up) {
      state.speed += accel * dt;
    } else if (input.down) {
      state.speed -= accel * 0.85 * dt;
    } else {
      // 自然減速
      if (state.speed > 0) state.speed = Math.max(0, state.speed - drag * dt);
      if (state.speed < 0) state.speed = Math.min(0, state.speed + drag * dt);
    }

    if (input.brake) {
      const b = 34 * dt;
      if (state.speed > 0) state.speed = Math.max(0, state.speed - b);
      else state.speed = Math.min(0, state.speed + b);
    }

    state.speed = THREE.MathUtils.clamp(state.speed, maxRev, maxSpeed);

    // 轉向
    const steerInput = (input.left ? 1 : 0) - (input.right ? 1 : 0);
    state.steer = THREE.MathUtils.lerp(state.steer, steerInput, Math.min(1, dt * 10));

    if (Math.abs(state.speed) > 0.25) {
      const dir = state.speed >= 0 ? 1 : -1;
      const turnRate = 2.15 * Math.min(1, Math.abs(state.speed) / 7.5);
      state.heading += state.steer * turnRate * dir * dt;
    }

    const fwdX = Math.sin(state.heading);
    const fwdZ = Math.cos(state.heading);
    let nextX = state.x + fwdX * state.speed * dt;
    let nextZ = state.z + fwdZ * state.speed * dt;

    // 海岸邊界防護（柔和減速並留在島上）
    if (!island.isOnLand(nextX, nextZ)) {
      state.speed *= -0.35;
      nextX = state.x - fwdX * 0.25;
      nextZ = state.z - fwdZ * 0.25;
      if (!island.isOnLand(nextX, nextZ)) {
        nextX = state.x * 0.96;
        nextZ = state.z * 0.96;
      }
    }

    // 障礙物圓形平滑推開
    const carRadius = 1.45;
    for (let i = 0; i < island.obstacles.length; i++) {
      const o = island.obstacles[i];
      const dx = nextX - o.x;
      const dz = nextZ - o.z;
      const dist = Math.hypot(dx, dz);
      const minD = o.r + carRadius;
      if (dist < minD && dist > 0.001) {
        const push = minD - dist;
        nextX += (dx / dist) * push;
        nextZ += (dz / dist) * push;
        state.speed *= 0.6;
      }
    }

    state.x = nextX;
    state.z = nextZ;

    car.root.position.set(state.x, island.GROUND_Y + 0.08, state.z);
    car.root.rotation.y = state.heading;
    car.updateVisual(state.speed, state.steer, time, dt);

    // 尾氣小紙雲
    puffTimer += dt;
    if (Math.abs(state.speed) > 2.2 && puffTimer > 0.14) {
      puffTimer = 0;
      spawnExhaust(state.x - fwdX * 2.1, island.GROUND_Y + 0.52, state.z - fwdZ * 2.1);
    }

    // 檢查季節切換
    const newSeason = island.getSeasonAt(state.x, state.z);
    if (newSeason !== state.currentSeason) {
      state.currentSeason = newSeason;
      showSeasonBanner(newSeason, true);
    }

    // 更新時速表
    speedValue.textContent = Math.round(Math.abs(state.speed) * 2.6);
  }

  function updateExhaust(dt) {
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        scene.remove(p.mesh);
        p.mesh.material.dispose();
        puffs.splice(i, 1);
      } else {
        const t = p.life / p.maxLife;
        p.mesh.position.y += dt * 1.4;
        p.mesh.scale.setScalar(0.8 + t * 1.4);
        p.mesh.material.opacity = (1 - t) * 0.65;
      }
    }
  }

  function updateCamera(dt, time) {
    if (!state.started) {
      // 標題畫面：優雅環繞俯瞰迷你台灣紙雕小島
      const ang = time * 0.16;
      const r = 74;
      camera.position.set(Math.sin(ang) * r, 46, Math.cos(ang) * r);
      camera.lookAt(0, 2, -2);
      return;
    }

    const fwdX = Math.sin(state.heading);
    const fwdZ = Math.cos(state.heading);
    const speedFactor = Math.min(Math.abs(state.speed) / 23, 1);
    const dist = 16.5 + speedFactor * 3.8;
    const height = 10.2 + speedFactor * 1.5;

    camTargetPos.set(state.x - fwdX * dist, island.GROUND_Y + height, state.z - fwdZ * dist);
    camLookAt.set(state.x + fwdX * 5.2, island.GROUND_Y + 1.8, state.z + fwdZ * 5.2);

    const smooth = 1 - Math.exp(-dt * 5.2);
    camera.position.lerp(camTargetPos, smooth);
    camera.lookAt(camLookAt);
  }

  // ---------- 11. 視窗縮放 ----------
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // ---------- 12. 主迴圈 ----------
  let lastTime = performance.now();
  let elapsed = 0;

  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - lastTime) * 0.001);
    lastTime = now;
    elapsed += dt;

    if (state.hornCooldown > 0) state.hornCooldown -= dt;
    if (state.bannerTimer > 0) {
      state.bannerTimer -= dt;
      if (state.bannerTimer <= 0) seasonBanner.classList.remove('show');
    }

    if (state.started) {
      updateCarPhysics(dt, elapsed);
      drawMinimap();
    } else {
      car.updateVisual(0, 0, elapsed, dt);
    }

    updateExhaust(dt);
    island.update(dt, elapsed);
    updateAtmosphere(dt);
    updateCamera(dt, elapsed);

    renderer.render(scene, camera);
  }

  requestAnimationFrame(animate);
})();
