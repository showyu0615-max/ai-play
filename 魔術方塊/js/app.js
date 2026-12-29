(function () {
  'use strict';
  var CM = window.CubeModel, SV = window.CubeSolver, CFOP = window.CFOPSolver;
  var solveMode = 'lbl'; // 'lbl' | 'cfop'

  var COLOR_HEX = { white: '#f4f6f8', yellow: '#ffd500', green: '#00a651', blue: '#1b5cff', red: '#e3262e', orange: '#ff7a00' };
  var FACE_CN = { U: '上', D: '下', F: '前', B: '後', R: '右', L: '左' };
  var FRAME_YAW = { F: -35, R: -125, B: -215, L: -305 };
  var PITCH = -27;

  function $(s) { return document.querySelector(s); }
  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  var cube = new CM.Cube();
  var scene = $('#scene'), cubeEl = $('#cube');
  var S = 64;
  var busy = false;

  /* ---------- 建立 3D 方塊 ---------- */
  var LOCAL_FACES = [
    { n: [1, 0, 0], t: 'rotateY(90deg)' },
    { n: [-1, 0, 0], t: 'rotateY(-90deg)' },
    { n: [0, 1, 0], t: 'rotateX(90deg)' },
    { n: [0, -1, 0], t: 'rotateX(-90deg)' },
    { n: [0, 0, 1], t: '' },
    { n: [0, 0, -1], t: 'rotateY(180deg)' }
  ];
  var els = [];
  cube.cubies.forEach(function (q) {
    var c = el('div', 'cubie');
    LOCAL_FACES.forEach(function (lf) {
      var f = el('div', 'face');
      f.style.transform = lf.t + ' translateZ(calc(var(--s) / 2))';
      var st = q.st.filter(function (s) { return CM.eq(s.ln, lf.n); })[0];
      if (st) {
        var k = el('div', 'sticker');
        k.style.background = COLOR_HEX[st.c];
        f.appendChild(k);
      }
      c.appendChild(f);
    });
    cubeEl.appendChild(c);
    els[q.id] = c;
  });

  function rotMat(axis, a) {
    var c = Math.cos(a), s = Math.sin(a);
    if (axis === 0) return [[1, 0, 0], [0, c, -s], [0, s, c]];
    if (axis === 1) return [[c, 0, s], [0, 1, 0], [-s, 0, c]];
    return [[c, -s, 0], [s, c, 0], [0, 0, 1]];
  }
  function mulMV(R, v) {
    return [
      R[0][0] * v[0] + R[0][1] * v[1] + R[0][2] * v[2],
      R[1][0] * v[0] + R[1][1] * v[1] + R[1][2] * v[2],
      R[2][0] * v[0] + R[2][1] * v[1] + R[2][2] * v[2]
    ];
  }
  var SG = [1, -1, 1]; // 模型 y 朝上，CSS y 朝下
  function transformFor(q, R) {
    var cols = q.M.map(function (v) { return R ? mulMV(R, v) : v; });
    var t = R ? mulMV(R, q.pos) : q.pos;
    var a = [];
    for (var j = 0; j < 3; j++) {
      for (var i = 0; i < 3; i++) a.push((cols[j][i] * SG[i] * SG[j]).toFixed(6));
      a.push(0);
    }
    a.push((t[0] * S).toFixed(3), (-t[1] * S).toFixed(3), (t[2] * S).toFixed(3), 1);
    return 'matrix3d(' + a.join(',') + ')';
  }
  function renderAll() {
    cube.cubies.forEach(function (q) { els[q.id].style.transform = transformFor(q); });
    renderNet();
  }
  function resize() {
    var w = scene.clientWidth, h = scene.clientHeight;
    S = Math.max(34, Math.min(w, h) / 5.3);
    document.documentElement.style.setProperty('--s', S + 'px');
    renderAll();
  }
  window.addEventListener('resize', resize);

  /* ---------- 轉動動畫 ---------- */
  function animateMove(mv, dur, pre) {
    pre = pre || 0;
    return new Promise(function (resolve) {
      var info = CM.FACE_INFO[mv.face];
      var layer = cube.layerCubies(mv.face);
      var total = (mv.turns === 2 ? 2 : mv.turns) * info.sign * Math.PI / 2;
      var hl = dur >= 300;
      if (hl) layer.forEach(function (q) { els[q.id].classList.add('hl'); });
      var start = performance.now() + pre;
      function frame(now) {
        var t = Math.min(1, Math.max(0, (now - start) / dur));
        var e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        var R = rotMat(info.axis, total * e);
        layer.forEach(function (q) { els[q.id].style.transform = transformFor(q, R); });
        if (t < 1) { requestAnimationFrame(frame); return; }
        cube.move(mv);
        layer.forEach(function (q) {
          els[q.id].classList.remove('hl');
          els[q.id].style.transform = transformFor(q);
        });
        renderNet();
        resolve();
      }
      requestAnimationFrame(frame);
    });
  }

  /* ---------- 視角（拖曳旋轉） ---------- */
  var cam = { yaw: -35, pitch: PITCH, ty: -35, tp: PITCH };
  function setView(yaw, pitch) {
    var y = yaw;
    while (y - cam.yaw > 180) y -= 360;
    while (y - cam.yaw < -180) y += 360;
    cam.ty = y; cam.tp = pitch;
  }
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  (function camLoop() {
    var k = reduceMotion ? 1 : 0.08;
    cam.yaw += (cam.ty - cam.yaw) * k;
    cam.pitch += (cam.tp - cam.pitch) * k;
    cubeEl.style.transform = 'rotateX(' + cam.pitch.toFixed(3) + 'deg) rotateY(' + cam.yaw.toFixed(3) + 'deg)';
    requestAnimationFrame(camLoop);
  })();

  var drag = null;
  scene.addEventListener('pointerdown', function (e) {
    drag = { x: e.clientX, y: e.clientY };
    scene.setPointerCapture(e.pointerId);
    scene.classList.add('dragging');
  });
  scene.addEventListener('pointermove', function (e) {
    if (!drag) return;
    var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag = { x: e.clientX, y: e.clientY };
    cam.yaw += dx * 0.45;
    cam.pitch = Math.max(-85, Math.min(85, cam.pitch - dy * 0.45));
    cam.ty = cam.yaw; cam.tp = cam.pitch;
  });
  function endDrag() { drag = null; scene.classList.remove('dragging'); }
  scene.addEventListener('pointerup', endDrag);
  scene.addEventListener('pointercancel', endDrag);

  document.querySelectorAll('[data-view]').forEach(function (b) {
    b.addEventListener('click', function () {
      var v = b.getAttribute('data-view');
      if (v === 'front') setView(-35, PITCH);
      if (v === 'back') setView(145, PITCH);
      if (v === 'bottom') setView(-35, 40);
    });
  });

  /* ---------- 展開圖 ---------- */
  var netEl = $('#net');
  var NET_LAYOUT = [[null, 'U', null, null], ['L', 'F', 'R', 'B'], [null, 'D', null, null]];
  var netCells = {};
  NET_LAYOUT.forEach(function (row) {
    row.forEach(function (f) {
      var box = el('div', 'nf');
      if (f) {
        var g = el('div', 'g');
        netCells[f] = [];
        for (var i = 0; i < 9; i++) { var c = el('i'); g.appendChild(c); netCells[f].push(c); }
        box.appendChild(g);
        box.appendChild(el('span', null, FACE_CN[f] + '（' + SV.COLOR_NAME[CM.FACE_COLOR[f]] + '）'));
      }
      netEl.appendChild(box);
    });
  });
  function renderNet() {
    Object.keys(netCells).forEach(function (f) {
      var g = cube.faceGrid(f);
      for (var i = 0; i < 9; i++) netCells[f][i].style.background = COLOR_HEX[g[Math.floor(i / 3)][i % 3]];
    });
  }

  /* ---------- 手動轉面按鈕 ---------- */
  var turnsEl = $('#turns');
  ['U', 'D', 'F', 'B', 'R', 'L'].forEach(function (f) {
    var g = el('div', 'turn-group');
    var lbl = el('span', 'lbl');
    var dot = el('span', 'dot'); dot.style.background = COLOR_HEX[CM.FACE_COLOR[f]];
    lbl.appendChild(dot);
    lbl.appendChild(document.createTextNode(FACE_CN[f] + '面 ' + f));
    g.appendChild(lbl);
    var cw = el('button', null, '↻'); cw.title = FACE_CN[f] + '面順時針（' + f + '）';
    var ccw = el('button', null, '↺'); ccw.title = FACE_CN[f] + '面逆時針（' + f + "'）";
    cw.addEventListener('click', function () { manualTurn({ face: f, turns: 1 }); });
    ccw.addEventListener('click', function () { manualTurn({ face: f, turns: -1 }); });
    g.appendChild(cw); g.appendChild(ccw);
    turnsEl.appendChild(g);
  });
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var k = e.key.toUpperCase();
    if ('UDFBRL'.indexOf(k) >= 0 && k.length === 1) {
      manualTurn({ face: k, turns: e.shiftKey ? -1 : 1 });
    } else if (tut && e.key === 'ArrowRight') { e.preventDefault(); nextStep(); }
    else if (tut && e.key === 'ArrowLeft') { e.preventDefault(); prevStep(); }
  });

  var statusEl = $('#status');
  function setStatus(t) { statusEl.textContent = t; }

  async function manualTurn(mv) {
    if (busy) return;
    if (tut) { exitTutorial(); setStatus('你自己轉了方塊，所以教學先結束了。想學怎麼還原，再按一次「一步一步教我還原」就會依照現在的樣子重新教。'); }
    busy = true;
    hideDone();
    await animateMove(mv, 320);
    busy = false;
    if (cube.isSolved()) showDone();
  }

  /* ---------- 打亂 / 重置 ---------- */
  var doneBanner = $('#doneBanner');
  function showDone() { doneBanner.hidden = false; }
  function hideDone() { doneBanner.hidden = true; }

  $('#btnScramble').addEventListener('click', async function () {
    if (busy) return;
    if (tut) exitTutorial();
    hideDone();
    var faces = ['U', 'D', 'F', 'B', 'R', 'L'];
    var seq = [], last = '', before = '';
    var axisOf = { U: 1, D: 1, F: 2, B: 2, R: 0, L: 0 };
    while (seq.length < 22) {
      var f = faces[Math.floor(Math.random() * 6)];
      if (f === last) continue;
      if (axisOf[f] === axisOf[last] && axisOf[f] === axisOf[before]) continue;
      before = last; last = f;
      seq.push({ face: f, turns: [1, -1, 2][Math.floor(Math.random() * 3)] });
    }
    busy = true;
    setStatus('打亂中：' + seq.map(CM.moveToString).join(' '));
    for (var i = 0; i < seq.length; i++) await animateMove(seq[i], 110);
    busy = false;
    setStatus('打亂完成（' + seq.map(CM.moveToString).join(' ') + '）。現在按「一步一步教我還原」吧！');
  });

  $('#btnReset').addEventListener('click', function () {
    if (busy) return;
    if (tut) exitTutorial();
    cube = new CM.Cube();
    renderAll();
    hideDone();
    setView(-35, PITCH);
    setStatus('方塊已重置成還原狀態。');
  });

  /* ---------- 教學模式 ---------- */
  var tut = null;
  var playing = false;
  var T = {
    section: $('#tutorial'), stageList: $('#stageList'), stageNow: $('#stageNow'), stageGoal: $('#stageGoal'),
    subTitle: $('#subTitle'), subText: $('#subText'), hold: $('#holdHint'), formula: $('#formula'),
    faceIcon: $('#faceIcon'), count: $('#moveCount'), main: $('#moveMain'), dir: $('#moveDir'), hint: $('#moveHint'),
    prev: $('#btnPrev'), next: $('#btnNext'), replay: $('#btnReplay'), play: $('#btnPlay'), skip: $('#btnSkip'),
    speed: $('#speed'), speedVal: $('#speedVal')
  };

  function renderStageList(stages) {
    T.stageList.innerHTML = '';
    T.stageList.style.setProperty('--stages', stages.length);
    stages.forEach(function (st, i) {
      var li = el('li', null, (i + 1) + '<span class="nm">' + st.name + '</span>');
      li.title = '第 ' + (i + 1) + ' 階段：' + st.name;
      T.stageList.appendChild(li);
    });
  }
  renderStageList(SV.STAGES);

  function speed() { return +T.speed.value; }
  function updSpeed() { T.speedVal.textContent = (speed() / 1000).toFixed(2).replace(/0$/, '') + ' 秒 / 步'; }
  T.speed.addEventListener('input', updSpeed);
  updSpeed();

  document.querySelectorAll('.speed-presets button').forEach(function (b) {
    b.addEventListener('click', function () {
      T.speed.value = b.getAttribute('data-ms');
      updSpeed();
    });
  });

  document.querySelectorAll('#modeSeg button').forEach(function (b) {
    b.addEventListener('click', function () {
      if (busy) return;
      var m = b.getAttribute('data-mode');
      if (m === solveMode) return;
      solveMode = m;
      document.querySelectorAll('#modeSeg button').forEach(function (x) {
        x.classList.toggle('active', x.getAttribute('data-mode') === m);
      });
      if (m === 'cfop' && +T.speed.value > 600) { T.speed.value = 480; updSpeed(); }
      if (m === 'lbl' && +T.speed.value < 600) { T.speed.value = 1400; updSpeed(); }
      if (tut) startTutorial();
      else setStatus(m === 'cfop'
        ? '已切換為「CFOP 速解模式」（Cross → F2L → OLL → PLL），步數更少、速度更快！'
        : '已切換為「初學者模式」（一層一層 7 階段教學）。');
    });
  });

  var HINTS = {
    U: { 1: '上層往左轉（前面最上排往左移）', '-1': '上層往右轉（前面最上排往右移）' },
    D: { 1: '下層往右轉（前面最下排往右移）', '-1': '下層往左轉（前面最下排往左移）' },
    R: { 1: '右邊那一排往上推（推離自己）', '-1': '右邊那一排往下拉（拉向自己）' },
    L: { 1: '左邊那一排往下拉（拉向自己）', '-1': '左邊那一排往上推（推離自己）' },
    F: { 1: '前面像方向盤一樣往右轉', '-1': '前面像方向盤一樣往左轉' },
    B: { 1: '從前面看，後面往左轉（從後面看是順時針）', '-1': '從前面看，後面往右轉（從後面看是逆時針）' }
  };
  var VIEW_FROM = { U: '從上往下看', D: '從下往上看', F: '正對前面看', B: '繞到後面看', R: '從右邊看', L: '從左邊看' };

  function arrowSVG(turns) {
    var flip = turns === -1 ? ' transform="translate(100,0) scale(-1,1)"' : '';
    return '<svg viewBox="0 0 100 100" aria-hidden="true"><g' + flip + '>' +
      '<path d="M50 17 A33 33 0 1 1 17 50" fill="none" stroke="#fff" stroke-width="15" stroke-linecap="round"/>' +
      '<polygon points="3,55 31,55 17,32" fill="#fff" stroke="#fff" stroke-width="6" stroke-linejoin="round"/>' +
      '<path d="M50 17 A33 33 0 1 1 17 50" fill="none" stroke="#111" stroke-width="8" stroke-linecap="round"/>' +
      '<polygon points="5,54 29,54 17,34" fill="#111"/></g></svg>';
  }

  function startTutorial() {
    if (busy) return;
    if (cube.isSolved()) { setStatus('方塊現在已經是還原的狀態囉！先按「打亂」，再請我教你。'); return; }
    var engine = (solveMode === 'cfop' && CFOP) ? CFOP : SV;
    var res = engine.solve(cube);
    if (!res.solved) { setStatus('抱歉，這個狀態無法計算解法（可能方塊狀態不正確）。請按「重置」後再打亂。'); return; }
    var flat = [];
    res.steps.forEach(function (st, si) {
      st.moves.forEach(function (mv, k) { flat.push({ mv: mv, step: si, k: k }); });
    });
    tut = { steps: res.steps, flat: flat, i: 0, stages: engine.STAGES, mode: solveMode };
    renderStageList(engine.STAGES);
    hideDone();
    T.section.hidden = false;
    $('#intro').open = false;
    setStatus((solveMode === 'cfop' ? 'CFOP 速解算好了：共 ' : '解法算好了：共 ') + flat.length + ' 步，分成 ' + engine.STAGES.length + ' 個階段。按「下一步」或「自動播放」開始！');
    updateTut();
    T.section.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  }

  function exitTutorial() {
    playing = false;
    tut = null;
    T.section.hidden = true;
    updPlayBtn();
  }

  function updPlayBtn() { T.play.textContent = playing ? '暫停' : '自動播放'; }

  function updateTut() {
    if (!tut) return;
    var N = tut.flat.length, i = tut.i;
    T.prev.disabled = i === 0;
    T.replay.disabled = i === 0;
    T.next.disabled = i >= N;
    T.skip.disabled = i >= N;
    T.play.disabled = i >= N;

    var lis = T.stageList.children;
    if (i >= N) {
      for (var a = 0; a < lis.length; a++) lis[a].className = 'done';
      T.stageNow.textContent = '全部完成';
      T.stageGoal.textContent = '';
      T.subTitle.textContent = '恭喜！方塊已經完全還原了';
      var ok = cube.isSolved();
      T.subText.textContent = ok
        ? '總共轉了 ' + N + ' 步，六個面的顏色都回到原位。多練幾次，記住七個階段的公式，你就能自己還原任何打亂的方塊！'
        : '咦，方塊沒有完全還原，請按「重置」再試一次。';
      T.hold.textContent = '';
      T.formula.innerHTML = '';
      T.faceIcon.innerHTML = '<div class="grid">' + Array(10).join('<i style="background:' + COLOR_HEX.yellow + '"></i>') + '</div>';
      T.count.textContent = '第 ' + N + ' 步 / 共 ' + N + ' 步';
      T.main.textContent = ok ? '還原完成！' : '尚未還原';
      T.dir.textContent = ok ? '已檢查：六面全部正確' : '';
      T.hint.textContent = '想再挑戰一次？按「打亂」重新開始。';
      if (ok) { showDone(); setStatus('還原完成！總共 ' + N + ' 步。'); }
      if (document.getElementById('autoView').checked) setView(cam.ty + 360, PITCH);
      return;
    }

    var item = tut.flat[i];
    var st = tut.steps[item.step];
    for (var b = 0; b < lis.length; b++) {
      lis[b].className = b < st.stage ? 'done' : b === st.stage ? 'current' : '';
    }
    var stage = tut.stages[st.stage];
    T.stageNow.textContent = '第 ' + (st.stage + 1) + ' 階段（共 ' + tut.stages.length + ' 階段）：' + stage.name;
    T.stageGoal.textContent = '這個階段的目標：' + stage.goal;
    T.subTitle.textContent = st.title;
    T.subText.textContent = st.text;
    var frontColor = SV.COLOR_NAME[CM.FACE_COLOR[st.frame]];
    T.hold.textContent = '拿法：黃色中心朝上，' + frontColor + '色中心朝向你（當作「前面」）。';
    T.formula.innerHTML = '';
    st.alg.split(/\s+/).forEach(function (tok, k) {
      var s = el('span', k < item.k ? 'past' : k === item.k ? 'now' : '', tok);
      T.formula.appendChild(s);
    });

    var mv = item.mv;
    var rel = SV.relFace(mv.face, st.frame);
    var colorName = SV.COLOR_NAME[CM.FACE_COLOR[mv.face]];
    var grid = cube.faceGrid(mv.face);
    var gh = '<div class="grid">';
    grid.forEach(function (row) { row.forEach(function (c) { gh += '<i style="background:' + COLOR_HEX[c] + '"></i>'; }); });
    gh += '</div>' + arrowSVG(mv.turns === 2 ? 1 : mv.turns) + (mv.turns === 2 ? '<span class="x2">×2</span>' : '');
    T.faceIcon.innerHTML = gh;
    T.faceIcon.title = colorName + '色中心那一面（' + VIEW_FROM[rel] + '）';

    T.count.textContent = '第 ' + (i + 1) + ' 步 / 共 ' + N + ' 步';
    T.main.textContent = '轉「' + SV.REL_NAME[rel] + '」（' + colorName + '色中心那面）';
    if (mv.turns === 2) {
      T.dir.textContent = '轉半圈 180°（' + rel + '2）';
      T.hint.textContent = '同一個方向連轉兩次，往哪邊都可以。';
    } else {
      T.dir.textContent = (mv.turns === 1 ? '順時針 ↻ 90°' : '逆時針 ↺ 90°') + '（' + VIEW_FROM[rel] + '，' + rel + (mv.turns === 1 ? '' : "'") + '）';
      T.hint.textContent = HINTS[rel][mv.turns];
    }
    if (document.getElementById('autoView').checked) setView(FRAME_YAW[st.frame], PITCH);
  }

  async function nextStep(fast) {
    if (!tut || busy || tut.i >= tut.flat.length) return;
    busy = true;
    var item = tut.flat[tut.i];
    var t = tut;
    if (fast) await animateMove(item.mv, 130);
    else await animateMove(item.mv, speed(), 280);
    busy = false;
    if (tut !== t) return;
    tut.i++;
    updateTut();
  }

  async function prevStep() {
    if (!tut || busy || tut.i === 0) return;
    playing = false; updPlayBtn();
    busy = true;
    var t = tut;
    var item = tut.flat[tut.i - 1];
    await animateMove(CM.invertMove(item.mv), Math.max(400, speed() * 0.8), 200);
    busy = false;
    if (tut !== t) return;
    tut.i--;
    hideDone();
    updateTut();
  }

  async function replayStep() {
    if (!tut || busy || tut.i === 0) return;
    playing = false; updPlayBtn();
    busy = true;
    var t = tut;
    var item = tut.flat[tut.i - 1];
    await animateMove(CM.invertMove(item.mv), 160);
    await sleep(250);
    await animateMove(item.mv, speed(), 200);
    busy = false;
    if (tut !== t) return;
  }

  async function autoplay() {
    if (playing) { playing = false; updPlayBtn(); return; }
    if (!tut) return;
    playing = true; updPlayBtn();
    var t = tut;
    while (playing && tut === t && tut.i < tut.flat.length) {
      var curStep = tut.flat[tut.i].step;
      while (busy) await sleep(50);
      await nextStep();
      if (tut !== t) break;
      if (tut.i < tut.flat.length && tut.flat[tut.i].step !== curStep) await sleep(1100);
      else await sleep(120);
    }
    playing = false; updPlayBtn();
  }

  async function skipStage() {
    if (!tut || tut.i >= tut.flat.length) return;
    playing = false; updPlayBtn();
    while (busy) await sleep(50);
    var t = tut;
    var stage = tut.steps[tut.flat[tut.i].step].stage;
    while (tut === t && tut.i < tut.flat.length && tut.steps[tut.flat[tut.i].step].stage === stage) {
      await nextStep(true);
    }
  }

  $('#btnTeach').addEventListener('click', startTutorial);
  T.next.addEventListener('click', function () { playing = false; updPlayBtn(); nextStep(); });
  T.prev.addEventListener('click', prevStep);
  T.replay.addEventListener('click', replayStep);
  T.play.addEventListener('click', autoplay);
  T.skip.addEventListener('click', skipStage);
  $('#btnExit').addEventListener('click', function () { exitTutorial(); setStatus('教學已結束。隨時可以再按「一步一步教我還原」。'); });

  resize();
})();
