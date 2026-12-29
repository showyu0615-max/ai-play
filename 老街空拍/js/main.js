(function () {
  const DURATION = 20.0; // Total 20 seconds

  const canvas = document.getElementById('scene-canvas');
  const btnReplay = document.getElementById('btn-replay');
  const btnRecord = document.getElementById('btn-record');
  const progressBar = document.getElementById('progress-fill');
  const timeLabel = document.getElementById('time-label');
  const phaseLabel = document.getElementById('phase-label');
  const recBadge = document.getElementById('rec-badge');
  const statusToast = document.getElementById('status-toast');

  function showToast(html) {
    statusToast.innerHTML = html;
    statusToast.classList.add('active');
  }
  function hideToast() {
    statusToast.classList.remove('active');
    statusToast.innerHTML = '';
  }

  if (typeof THREE === 'undefined') {
    showToast('無法載入 Three.js（lib/three.min.js），請確認整個「老街空拍」資料夾完整解壓或存在於同一目錄。');
    return;
  }

  // Renderer with fallback options for Windows dual-GPU / WebGL compatibility
  let renderer = null;
  const rendererConfigs = [
    { canvas: canvas, antialias: true, preserveDrawingBuffer: true },
    { canvas: canvas, antialias: false, preserveDrawingBuffer: true },
    { canvas: canvas }
  ];
  for (let i = 0; i < rendererConfigs.length; i++) {
    try {
      renderer = new THREE.WebGLRenderer(rendererConfigs[i]);
      break;
    } catch (err) {
      renderer = null;
    }
  }
  if (!renderer) {
    showToast('瀏覽器無法啟動 WebGL 3D 繪圖，請開啟硬體加速或改用最新版 Chrome / Edge。');
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    48,
    window.innerWidth / window.innerHeight,
    0.25,
    400
  );

  // Build the 3D Taiwanese mountain old street world
  const world = window.OldStreetWorld.buildWorld(scene);
  const { streetX, streetY, getTerrainHeight, TEAHOUSE, colliders } = world;

  // --------------------------------------------------------
  // 20-SECOND CINEMATIC DRONE FLIGHT PATH (NO WALL CLIPPING)
  // --------------------------------------------------------
  function createFlightCurves() {
    const posPoints = [];
    const lookPoints = [];

    // Act 1 (0s - 5s): Approach from over the twilight sea & coastal mist
    posPoints.push(new THREE.Vector3(-24.0, 13.5, -76.0));
    lookPoints.push(new THREE.Vector3(-4.0, 7.5, -24.0));

    posPoints.push(new THREE.Vector3(-12.0, 10.5, -50.0));
    lookPoints.push(new THREE.Vector3(streetX(-16), streetY(-16) + 2.5, -16.0));

    posPoints.push(new THREE.Vector3(streetX(-21), streetY(-21) + 2.4, -21.0));
    lookPoints.push(new THREE.Vector3(streetX(-10), streetY(-10) + 2.5, -10.0));

    // Act 2 (5s - 10s): Fly smoothly uphill through the red lanterns & stone steps
    [-15, -9, -3, 3, 8.5].forEach((z) => {
      posPoints.push(new THREE.Vector3(streetX(z), streetY(z) + 2.25, z));
      const lookZ = z + 9.0;
      lookPoints.push(new THREE.Vector3(streetX(lookZ), streetY(lookZ) + 2.6, lookZ));
    });

    // Transition out of street onto the open Teahouse terrace
    posPoints.push(new THREE.Vector3(streetX(12) + 2.0, streetY(12) + 3.8, 12.0));
    lookPoints.push(new THREE.Vector3(TEAHOUSE.x, TEAHOUSE.y + 4.5, TEAHOUSE.z));

    // Act 3 (10s - 15.5s): Full 360-degree orbit around the glowing Teahouse
    const R = TEAHOUSE.orbitRadius; // 11.2m clear radius
    const teaCenterLook = new THREE.Vector3(TEAHOUSE.x, TEAHOUSE.y + 4.6, TEAHOUSE.z);
    const startAngle = -Math.PI * 0.85;
    const orbitSteps = 8;
    for (let i = 0; i <= orbitSteps; i++) {
      const ang = startAngle + (i / orbitSteps) * Math.PI * 2.05;
      const ox = TEAHOUSE.x + Math.cos(ang) * R;
      const oz = TEAHOUSE.z + Math.sin(ang) * R;
      const oy = TEAHOUSE.y + 6.8 + Math.sin((i / orbitSteps) * Math.PI) * 1.4;
      posPoints.push(new THREE.Vector3(ox, oy, oz));
      lookPoints.push(teaCenterLook.clone());
    }

    // Act 4 (15.5s - 20s): Climb & sweep out to frame BOTH the entire mountain town AND the twilight sea
    posPoints.push(new THREE.Vector3(-4.0, 36.0, 14.0));
    lookPoints.push(new THREE.Vector3(4.0, 18.0, 0.0));

    posPoints.push(new THREE.Vector3(-24.0, 42.0, 20.0));
    lookPoints.push(new THREE.Vector3(4.0, 15.0, -14.0));

    posPoints.push(new THREE.Vector3(-34.0, 44.0, 24.0));
    lookPoints.push(new THREE.Vector3(5.0, 13.5, -18.0));

    const posCurve = new THREE.CatmullRomCurve3(posPoints, false, 'centripetal', 0.5);
    const lookCurve = new THREE.CatmullRomCurve3(lookPoints, false, 'centripetal', 0.5);
    return { posCurve, lookCurve };
  }

  const { posCurve, lookCurve } = createFlightCurves();

  // Audit camera path against all building AABBs & terrain height
  function auditCameraPath() {
    const samples = 400;
    const camRadius = 0.8;
    const issues = [];
    let minTerrainClearance = Infinity;

    for (let i = 0; i <= samples; i++) {
      const u = i / samples;
      const p = posCurve.getPointAt(u);
      const th = getTerrainHeight(p.x, p.z);
      const tClear = p.y - th;
      if (tClear < minTerrainClearance) minTerrainClearance = tClear;
      if (tClear < camRadius) {
        issues.push({ t: (u * DURATION).toFixed(2), type: 'terrain', clearance: tClear.toFixed(2) });
      }

      for (let c = 0; c < colliders.length; c++) {
        const col = colliders[c];
        const expanded = col.box.clone().expandByScalar(camRadius);
        if (expanded.containsPoint(p)) {
          issues.push({ t: (u * DURATION).toFixed(2), type: 'building', label: col.label });
        }
      }
    }

    window.__flightAudit = {
      samples,
      minTerrainClearance: Number(minTerrainClearance.toFixed(2)),
      collisionCount: issues.length,
      issues
    };
    document.body.setAttribute('data-audit', JSON.stringify(window.__flightAudit));
    if (issues.length > 0) {
      console.warn('Flight path clearance warnings:', issues);
    } else {
      console.log('Flight path audit PASSED: 0 collisions, min terrain clearance =', minTerrainClearance.toFixed(2), 'm');
    }
  }
  auditCameraPath();

  // Gentle ease-in-out at the very start & end of the 20s flight
  function mapTimeToCurveU(tSec) {
    const x = Math.max(0, Math.min(1, tSec / DURATION));
    // Blend 85% linear + 15% smoothstep for steady drone cruise with soft launch/halt
    const smooth = x * x * (3 - 2 * x);
    return x * 0.85 + smooth * 0.15;
  }

  function getPhaseText(tSec) {
    if (tSec < 5.0) return '海面進場 · 穿越薄霧';
    if (tSec < 10.2) return '老街石階 · 穿過紅燈籠';
    if (tSec < 15.6) return '月見茶樓 · 環繞取景';
    return '山城全景 · 暮色海灣';
  }

  // Playback & Recording State
  let elapsed = 0;
  let lastFrameMs = performance.now();
  let isPlaying = true;
  let isRecording = false;
  let mediaRecorder = null;
  let recordedChunks = [];
  let savedAspect = window.innerWidth / window.innerHeight;

  function applyCameraAtTime(tSec) {
    const u = mapTimeToCurveU(tSec);
    const pos = posCurve.getPointAt(u);
    const target = lookCurve.getPointAt(u);

    camera.position.copy(pos);
    camera.lookAt(target);
  }

  function updateUI(tSec) {
    const pct = Math.min(100, (tSec / DURATION) * 100);
    progressBar.style.width = pct.toFixed(2) + '%';
    timeLabel.textContent = `${tSec.toFixed(1)}s / ${DURATION.toFixed(1)}s`;
    phaseLabel.textContent = getPhaseText(tSec);
  }

  function replay() {
    if (isRecording) return;
    elapsed = 0;
    isPlaying = true;
    lastFrameMs = performance.now();
    applyCameraAtTime(0);
    updateUI(0);
  }

  function restoreViewportSize() {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  }

  function pickSupportedMimeType() {
    const candidates = [
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
      'video/mp4;codecs=avc1.42E01E',
      'video/mp4'
    ];
    for (let i = 0; i < candidates.length; i++) {
      if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(candidates[i])) {
        return candidates[i];
      }
    }
    return '';
  }

  function finishRecordingUI() {
    isRecording = false;
    btnReplay.disabled = false;
    btnRecord.disabled = false;
    btnRecord.textContent = '存成影片';
    recBadge.classList.remove('active');
    restoreViewportSize();
  }

  function startRecording1080p() {
    if (isRecording) return;
    if (typeof canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
      showToast('此瀏覽器不支援網頁錄影，請使用最新版 Chrome 或 Edge 開啟。');
      return;
    }

    hideToast();
    isRecording = true;
    btnReplay.disabled = true;
    btnRecord.disabled = true;
    btnRecord.textContent = '錄製中…';
    recBadge.classList.add('active');

    // Switch internal WebGL buffer to exact 1920x1080 (CSS keeps it fitted on screen)
    savedAspect = camera.aspect;
    renderer.setPixelRatio(1);
    renderer.setSize(1920, 1080, false);
    camera.aspect = 1920 / 1080;
    camera.updateProjectionMatrix();

    recordedChunks = [];
    const mimeType = pickSupportedMimeType();
    const stream = canvas.captureStream(30);
    const options = mimeType
      ? { mimeType, videoBitsPerSecond: 10000000 }
      : { videoBitsPerSecond: 10000000 };

    try {
      mediaRecorder = new MediaRecorder(stream, options);
    } catch (e) {
      try {
        mediaRecorder = new MediaRecorder(stream);
      } catch (e2) {
        finishRecordingUI();
        showToast('無法啟動錄影：' + e2.message);
        return;
      }
    }

    mediaRecorder.ondataavailable = function (ev) {
      if (ev.data && ev.data.size > 0) {
        recordedChunks.push(ev.data);
      }
    };

    mediaRecorder.onerror = function (ev) {
      finishRecordingUI();
      showToast('錄製過程發生錯誤，請重新嘗試。');
      console.error('MediaRecorder error:', ev);
    };

    mediaRecorder.onstop = function () {
      if (recordedChunks.length === 0) {
        finishRecordingUI();
        showToast('未擷取到影片畫面，請確認瀏覽器支援 WebM 錄影。');
        return;
      }
      const finalType = mediaRecorder.mimeType || mimeType || 'video/webm';
      const ext = finalType.includes('mp4') ? 'mp4' : 'webm';
      const filename = `台灣山城老街空拍_1920x1080.${ext}`;
      const blob = new Blob(recordedChunks, { type: finalType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);

      finishRecordingUI();
      showToast(`1920×1080 影片已產生：<a href="${url}" download="${filename}">點此下載 ${filename}</a>`);
    };

    // Start from t = 0 and record full 20 seconds
    elapsed = 0;
    isPlaying = true;
    lastFrameMs = performance.now();
    applyCameraAtTime(0);
    world.update(0);
    renderer.render(scene, camera);
    mediaRecorder.start(250);
  }

  btnReplay.addEventListener('click', replay);
  btnRecord.addEventListener('click', startRecording1080p);

  window.addEventListener('resize', () => {
    if (!isRecording) {
      restoreViewportSize();
    }
  });

  // Main animation loop
  function animate(nowMs) {
    requestAnimationFrame(animate);

    const dt = Math.min(0.05, (nowMs - lastFrameMs) / 1000);
    lastFrameMs = nowMs;

    if (isPlaying) {
      elapsed += dt;
      if (elapsed >= DURATION) {
        elapsed = DURATION;
        isPlaying = false;
        if (isRecording && mediaRecorder && mediaRecorder.state === 'recording') {
          // Render final frame before stopping recorder
          world.update(elapsed);
          applyCameraAtTime(elapsed);
          updateUI(elapsed);
          renderer.render(scene, camera);
          mediaRecorder.stop();
          return;
        }
      }
    }

    world.update(elapsed);
    applyCameraAtTime(elapsed);
    updateUI(elapsed);
    renderer.render(scene, camera);
  }

  // Expose debug helper for verification
  window.__oldStreetApp = {
    seek: (t) => {
      elapsed = Math.max(0, Math.min(DURATION, t));
      isPlaying = false;
      world.update(elapsed);
      applyCameraAtTime(elapsed);
      updateUI(elapsed);
      renderer.render(scene, camera);
    }
  };

  const urlParams = new URLSearchParams(window.location.search);
  const tParam = urlParams.get('t');
  if (tParam !== null && !Number.isNaN(parseFloat(tParam))) {
    const startT = Math.max(0, Math.min(DURATION, parseFloat(tParam)));
    elapsed = startT;
    isPlaying = false;
    world.update(elapsed);
    applyCameraAtTime(elapsed);
    updateUI(elapsed);
    renderer.render(scene, camera);
  } else {
    applyCameraAtTime(0);
    updateUI(0);
  }
  requestAnimationFrame(animate);
})();
