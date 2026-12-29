/* 初學者一層一層（LBL）解法：白色在下、黃色在上，不轉動整顆方塊 */
(function (root) {
  'use strict';
  var CM = root.CubeModel || (typeof require !== 'undefined' ? require('./cube.js') : null);
  var FACE_NORMAL = CM.FACE_NORMAL, FACE_COLOR = CM.FACE_COLOR, COLOR_FACE = CM.COLOR_FACE;
  var eq = CM.eq;

  var SIDES = ['F', 'R', 'B', 'L'];
  var COLOR_NAME = { white: '白', yellow: '黃', green: '綠', blue: '藍', red: '紅', orange: '橘' };
  var REL_NAME = { F: '前面', R: '右面', B: '後面', L: '左面', U: '上面', D: '下面' };

  function right(f) { return SIDES[(SIDES.indexOf(f) + 1) % 4]; }
  function left(f) { return SIDES[(SIDES.indexOf(f) + 3) % 4]; }
  function opp(f) { return SIDES[(SIDES.indexOf(f) + 2) % 4]; }

  // 把「以 g 為前面」的公式換成實際面
  function conj(alg, g) {
    var k = SIDES.indexOf(g);
    return CM.parseAlg(alg).map(function (m) {
      var i = SIDES.indexOf(m.face);
      return { face: i < 0 ? m.face : SIDES[(i + k) % 4], turns: m.turns };
    });
  }
  // 實際面在 g 視角下是哪一面
  function relFace(face, g) {
    var i = SIDES.indexOf(face);
    if (i < 0) return face;
    return SIDES[(i - SIDES.indexOf(g) + 4) % 4];
  }

  function addV(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function posOf(faces) { return faces.reduce(function (p, f) { return addV(p, FACE_NORMAL[f]); }, [0, 0, 0]); }
  function sidesOfPos(p) {
    return SIDES.filter(function (f) {
      var n = FACE_NORMAL[f];
      return (n[0] && n[0] === p[0]) || (n[2] && n[2] === p[2]);
    });
  }
  function frameForPair(a, b) {
    for (var i = 0; i < 4; i++) {
      var g = SIDES[i];
      if ((g === a && right(g) === b) || (g === b && right(g) === a)) return g;
    }
    return null;
  }
  function rotU(p) { return [-p[2], p[1], p[0]]; } // U 順時針一次後的位置
  var U_ALG = ['', 'U', 'U2', "U'"];
  function uTurnsTo(from, to) {
    var p = from;
    for (var k = 0; k < 4; k++) { if (eq(p, to)) return k; p = rotU(p); }
    return -1;
  }
  function stickerOf(q, color) {
    for (var i = 0; i < q.st.length; i++) if (q.st[i].c === color) return q.st[i];
    return null;
  }
  function cn(color) { return COLOR_NAME[color]; }
  function faceDesc(face) { return cn(FACE_COLOR[face]) + '色中心'; }

  var STAGES = [
    { name: '底面白色十字', goal: '在底面（白色中心那面）做出白色十字，而且每個十字邊塊的側面顏色都要和旁邊的中心顏色一樣。' },
    { name: '白色角塊（完成第一層）', goal: '把四個白色角塊放進底面的四個角，完成整個第一層：底面全白，側面最下面一排顏色都對齊。' },
    { name: '第二層邊塊', goal: '把四個沒有黃色的邊塊放進中間層，完成下面兩層。' },
    { name: '頂面黃色十字', goal: '在頂面做出黃色十字。這時只看頂面是不是黃色，側面先不用管。' },
    { name: '對齊黃色邊塊', goal: '讓黃色十字四個邊塊的側面顏色，和下面的中心顏色對齊。' },
    { name: '黃色角塊歸位', goal: '把四個黃色角塊移到正確的位置（顏色組合對，方向可以先不對）。' },
    { name: '翻轉黃色角塊', goal: '把每個黃色角塊翻成黃色朝上，最後轉一下頂層，方塊就完全還原了！' }
  ];

  function solve(input) {
    var c = input.clone();
    var steps = [];
    var guard = 0;

    function run(stage, frame, relAlg, title, text) {
      if (++guard > 400) throw new Error('解法步驟過多');
      if (!relAlg) return;
      var moves = conj(relAlg, frame);
      c.apply(moves);
      steps.push({ stage: stage, frame: frame, alg: relAlg, title: title, text: text, moves: moves });
    }

    /* ---------- 第一階段：白色十字 ---------- */
    SIDES.forEach(function (f) {
      var col = FACE_COLOR[f];
      var nm = '白' + cn(col);
      for (var n = 0; n < 8; n++) {
        var q = c.find(['white', col]);
        var w = stickerOf(q, 'white');
        var target = posOf(['D', f]);
        if (eq(q.pos, target) && eq(w.n, [0, -1, 0])) break;
        if (q.pos[1] === -1) {
          var x = sidesOfPos(q.pos)[0];
          run(0, x, 'F2', '把「' + nm + '」邊塊從底層拿上來',
            '「' + nm + '」邊塊已經在底層，可是位置或方向不對。先把它所在的那一面轉 180°，讓它跑到頂層，等一下再放回正確位置。');
        } else if (q.pos[1] === 0) {
          var s = sidesOfPos(q.pos);
          var g = frameForPair(s[0], s[1]);
          run(0, g, "R U R'", '把「' + nm + '」邊塊從中間層移到頂層',
            '「' + nm + '」邊塊卡在中間層（右前方）。右面往上推把它帶到頂層，頂層轉開，再把右面轉回來，這樣就不會弄亂已經做好的部分。');
        } else {
          var k = uTurnsTo(q.pos, posOf(['U', f]));
          if (k > 0) {
            run(0, f, U_ALG[k], '轉頂層，讓「' + nm + '」邊塊對準' + faceDesc(f),
              '轉動頂層，把「' + nm + '」邊塊移到' + faceDesc(f) + '的正上方。現在把' + cn(col) + '色中心那面當成前面。');
            continue;
          }
          if (eq(w.n, [0, 1, 0])) {
            run(0, f, 'F2', '白色朝上：前面轉兩次放下去',
              '邊塊的白色貼紙朝上，正好在' + faceDesc(f) + '上方。把前面轉 180°，它就會落到底層，而且白色朝下。');
          } else {
            run(0, f, "U' R' F R", '白色朝前：用四步把它翻正放下去',
              '邊塊的白色貼紙朝向前面，直接轉下去白色會朝外。改用四步：頂層往右、右面往下、前面順時針、右面往上，把它翻正放進底層。');
          }
        }
      }
    });

    /* ---------- 第二階段：白色角塊 ---------- */
    SIDES.forEach(function (f) {
      var a = FACE_COLOR[f], b = FACE_COLOR[right(f)];
      var nm = '白' + cn(a) + cn(b);
      var target = posOf(['D', f, right(f)]);
      var reps = 0;
      for (var n = 0; n < 12; n++) {
        var q = c.find(['white', a, b]);
        var w = stickerOf(q, 'white');
        if (eq(q.pos, target) && eq(w.n, [0, -1, 0])) break;
        if (q.pos[1] === -1 && !eq(q.pos, target)) {
          var s = sidesOfPos(q.pos);
          var g = frameForPair(s[0], s[1]);
          run(1, g, "R U R' U'", '把「' + nm + '」角塊從底層拿上來',
            '「' + nm + '」角塊在底層的錯誤位置（右前下）。做一次「R U R\' U\'」把它帶到頂層。');
          continue;
        }
        if (q.pos[1] === 1) {
          var k = uTurnsTo(q.pos, posOf(['U', f, right(f)]));
          if (k > 0) {
            run(1, f, U_ALG[k], '轉頂層，把「' + nm + '」角塊移到目標上方',
              '這個角塊要放在' + cn(a) + '色和' + cn(b) + '色中心之間的底角。把' + cn(a) + '色那面當前面，轉動頂層，讓角塊停在右前上角（目標位置正上方）。');
            continue;
          }
        }
        reps++;
        run(1, f, "R U R' U'", '重複「R U R\' U\'」（第 ' + reps + ' 次）',
          '目標位置在右前下。反覆做：右面往上、頂層往左、右面往下、頂層往右。每做一次角塊就會換個方向，做到白色朝下、側面顏色都對齊就停（最多 5 次）。');
      }
    });

    /* ---------- 第三階段：第二層邊塊 ---------- */
    function middleSolved(f) {
      var a = FACE_COLOR[f], b = FACE_COLOR[right(f)];
      var q = c.find([a, b]);
      return eq(q.pos, posOf([f, right(f)])) && eq(stickerOf(q, a).n, FACE_NORMAL[f]);
    }
    var RIGHT_ALG = "U R U' R' U' F' U F";
    var LEFT_ALG = "U' L' U L U F U' F'";
    for (var it = 0; it < 30; it++) {
      if (SIDES.every(middleSolved)) break;
      var cand = null;
      c.cubies.forEach(function (q) {
        if (cand || q.st.length !== 2 || q.pos[1] !== 1) return;
        if (q.st.some(function (s) { return s.c === 'yellow'; })) return;
        cand = q;
      });
      if (cand) {
        var side = cand.st.filter(function (s) { return s.n[1] === 0; })[0];
        var top = cand.st.filter(function (s) { return s.n[1] === 1; })[0];
        var f0 = COLOR_FACE[side.c];
        var nm = cn(side.c) + cn(top.c);
        var k = uTurnsTo(cand.pos, posOf(['U', f0]));
        if (k > 0) {
          run(2, f0, U_ALG[k], '轉頂層，讓「' + nm + '」邊塊對準' + faceDesc(f0),
            '找到頂層一個沒有黃色的邊塊「' + nm + '」。轉動頂層，讓它側面的' + cn(side.c) + '色對齊' + cn(side.c) + '色中心（形成倒 T 字），並把這面當前面。');
          continue;
        }
        if (COLOR_FACE[top.c] === right(f0)) {
          run(2, f0, RIGHT_ALG, '往右放：右邊公式',
            '「' + nm + '」邊塊上面的顏色是' + cn(top.c) + '色，要放進右邊（' + cn(top.c) + '色那面）的中間層。先做右手的「頂層往左、R U\' R\'」，再做前面的「U\' F\' U F」。');
        } else {
          run(2, f0, LEFT_ALG, '往左放：左邊公式',
            '「' + nm + '」邊塊上面的顏色是' + cn(top.c) + '色，要放進左邊（' + cn(top.c) + '色那面）的中間層。先做左手的「頂層往右、L\' U L」，再做前面的「U F U\' F\'」。');
        }
      } else {
        var bad = SIDES.filter(function (f) { return !middleSolved(f); })[0];
        run(2, bad, RIGHT_ALG, '把放錯的中間層邊塊換出來',
          '頂層已經沒有可用的邊塊，但右前方的中間層邊塊放錯了（位置或方向不對）。先用一次右邊公式把它換到頂層，再重新放好。');
      }
    }

    /* ---------- 第四階段：黃色十字 ---------- */
    function yellowUpEdges() {
      return SIDES.filter(function (f) {
        return c.colorAt(posOf(['U', f]), [0, 1, 0]) === 'yellow';
      });
    }
    var OLL_EDGE = "F R U R' U' F'";
    for (var it4 = 0; it4 < 6; it4++) {
      var ye = yellowUpEdges();
      if (ye.length === 4) break;
      if (ye.length === 0) {
        run(3, 'F', OLL_EDGE, '黃色只有中心一點',
          '頂面只有中心是黃色（一個點）。從任何一面做一次公式 F R U R\' U\' F\'，會出現 L 形或一字形。');
      } else if (opp(ye[0]) === ye[1]) {
        var g = right(ye[0]);
        run(3, g, OLL_EDGE, '黃色一字形',
          '頂面的黃色排成一字形。把它擺成橫的（左右方向），做公式 F R U R\' U\' F\'，就會變成黃色十字。');
      } else {
        var g2 = null;
        SIDES.forEach(function (g) { if (ye.indexOf(opp(g)) >= 0 && ye.indexOf(left(g)) >= 0) g2 = g; });
        run(3, g2, OLL_EDGE, '黃色 L 形',
          '頂面的黃色排成 L 形。把 L 的兩邊放在後面和左面（像時鐘的 9 點和 12 點），做公式 F R U R\' U\' F\'。');
      }
    }

    /* ---------- 第五階段：對齊黃色邊塊 ---------- */
    function edgeMatches(cube) {
      return SIDES.filter(function (f) {
        return cube.colorAt(posOf(['U', f]), FACE_NORMAL[f]) === FACE_COLOR[f];
      });
    }
    function bestU(cube) {
      var best = 0, bestN = -1;
      for (var k = 0; k < 4; k++) {
        var t = cube.clone().apply(U_ALG[k]);
        var m = edgeMatches(t).length;
        if (m > bestN) { bestN = m; best = k; }
      }
      return { k: best, n: bestN };
    }
    var SUNE = "R U R' U R U2 R' U";
    for (var it5 = 0; it5 < 6; it5++) {
      var bu = bestU(c);
      if (bu.k > 0) {
        run(4, 'F', U_ALG[bu.k], '轉頂層，讓邊塊對上顏色',
          '轉動頂層，直到黃色十字的邊塊盡量多和下面的中心顏色對齊（至少會有兩個）。');
      }
      if (bu.n === 4) break;
      var matched = edgeMatches(c);
      var goodFrame = null;
      SIDES.forEach(function (g) {
        if (goodFrame) return;
        var t = c.clone().apply(conj(SUNE, g));
        if (bestU(t).n === 4) goodFrame = g;
      });
      if (goodFrame) {
        var names = matched.map(function (f) { return REL_NAME[relFace(f, goodFrame)]; }).join('和');
        run(4, goodFrame, SUNE, '交換黃色邊塊',
          '對好的兩個邊塊相鄰。拿方塊時讓它們在' + names + '，做公式 R U R\' U R U2 R\' U。');
      } else {
        run(4, 'F', SUNE, '對好的邊塊在對面',
          '對好的兩個邊塊在對面（不相鄰）。先從任何一面做一次公式 R U R\' U R U2 R\' U，就會變成相鄰的情況。');
      }
    }

    /* ---------- 第六階段：黃色角塊歸位 ---------- */
    function cornerCorrect(f) {
      var p = posOf(['U', f, right(f)]);
      var q = c.at(p);
      var want = ['yellow', FACE_COLOR[f], FACE_COLOR[right(f)]].sort().join(',');
      return q.st.map(function (s) { return s.c; }).sort().join(',') === want;
    }
    var NIK = "U R U' L' U R' U' L";
    for (var it6 = 0; it6 < 6; it6++) {
      var ok = SIDES.filter(cornerCorrect);
      if (ok.length === 4) break;
      if (ok.length === 0) {
        run(5, 'F', NIK, '沒有角塊在正確位置',
          '四個黃色角塊都不在正確位置（看顏色組合，例如黃綠橘角要在綠色和橘色中心之間）。從任何一面做一次公式 U R U\' L\' U R\' U\' L，就會有一個角塊歸位。');
      } else {
        run(5, ok[0], NIK, '保持正確的角塊在右前上',
          '右前上角的角塊位置已經正確（顏色組合對，方向先不管）。讓它保持在右前上，做公式 U R U\' L\' U R\' U\' L，另外三個角塊會輪流換位置。');
      }
    }

    /* ---------- 第七階段：翻轉黃色角塊 ---------- */
    function yellowUp(p) { return c.colorAt(p, [0, 1, 0]) === 'yellow'; }
    var unsolved = SIDES.filter(function (f) { return !yellowUp(posOf(['U', f, right(f)])); });
    if (unsolved.length) {
      var g7 = unsolved[0];
      var ufr = posOf(['U', g7, right(g7)]);
      var cornerNo = 1;
      for (var it7 = 0; it7 < 8; it7++) {
        var reps = 0;
        while (!yellowUp(ufr)) {
          reps += 1;
          run(6, g7, "R' D' R D", '翻轉第 ' + cornerNo + ' 個角（第 ' + reps + ' 次 R\' D\' R D）',
            '把' + faceDesc(g7) + '那面當前面，黃色沒朝上的角塊在右前上。重複「右面往下、下面往右、右面往上、下面往左」，直到這個角的黃色朝上（通常做 2 次或 4 次）。下面兩層暫時亂掉是正常的，千萬不要轉動整顆方塊！');
          if (reps > 6) throw new Error('角塊翻轉失敗');
        }
        var next = SIDES.map(function (f) { return posOf(['U', f, right(f)]); }).filter(function (p) { return !yellowUp(p); })[0];
        if (!next) break;
        cornerNo++;
        run(6, g7, U_ALG[uTurnsTo(next, ufr)], '只轉頂層，換下一個角',
          '這個角已經翻好了。現在只轉頂層（前面方向不變），把下一個黃色沒朝上的角塊移到右前上，再繼續做 R\' D\' R D。');
      }
    }
    for (var k = 0; k < 4; k++) {
      var t = c.clone().apply(U_ALG[k]);
      if (t.isSolved()) {
        if (k > 0) run(6, 'F', U_ALG[k], '最後轉頂層，完成還原！', '所有黃色都朝上了，下面兩層也回來了。最後轉一下頂層，讓每一面的顏色都對齊。');
        break;
      }
    }

    return { steps: steps, solved: c.isSolved() };
  }

  var api = {
    solve: solve, STAGES: STAGES, COLOR_NAME: COLOR_NAME, REL_NAME: REL_NAME,
    SIDES: SIDES, relFace: relFace, conj: conj
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CubeSolver = api;
})(typeof window !== 'undefined' ? window : globalThis);
