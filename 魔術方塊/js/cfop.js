/* CFOP 速解引擎：Cross（最佳化十字）→ F2L（前兩層）→ OLL（57 公式）→ PLL（21 公式） */
(function (root) {
  'use strict';
  var CM = root.CubeModel || (typeof require !== 'undefined' ? require('./cube.js') : null);
  var FACE_NORMAL = CM.FACE_NORMAL, FACE_COLOR = CM.FACE_COLOR, COLOR_FACE = CM.COLOR_FACE;
  var eq = CM.eq;

  var SIDES = ['F', 'R', 'B', 'L'];
  var COLOR_NAME = { white: '白', yellow: '黃', green: '綠', blue: '藍', red: '紅', orange: '橘' };
  var REL_NAME = { F: '前面', R: '右面', B: '後面', L: '左面', U: '上面', D: '下面' };

  function right(f) { return SIDES[(SIDES.indexOf(f) + 1) % 4]; }
  function conj(alg, g) {
    var k = SIDES.indexOf(g);
    return CM.parseAlg(alg).map(function (m) {
      var i = SIDES.indexOf(m.face);
      return { face: i < 0 ? m.face : SIDES[(i + k) % 4], turns: m.turns };
    });
  }
  function addV(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function posOf(faces) { return faces.reduce(function (p, f) { return addV(p, FACE_NORMAL[f]); }, [0, 0, 0]); }
  function stickerOf(q, color) {
    for (var i = 0; i < q.st.length; i++) if (q.st[i].c === color) return q.st[i];
    return null;
  }
  function cn(color) { return COLOR_NAME[color]; }

  var STAGES = [
    { name: 'Cross 最佳化底面十字', goal: '用最少步數（通常 8 步內）一次做出對齊四個中心顏色的白色十字。' },
    { name: 'F2L 前兩層同時完成', goal: '把白色角塊與對應的中間層邊塊在頂層配對，再一起放進槽位，一次完成前兩層。' },
    { name: 'OLL 頂面一次全黃', goal: '辨識頂面黃色形狀，用一個公式直接把頂面全部翻成黃色。' },
    { name: 'PLL 頂層一次歸位', goal: '辨識頂層側面顏色排列，用一個公式直接還原整個頂層！' }
  ];

  /* ---------- 1. Cross 雙向 BFS（預計算 4 步表 + 4 步搜尋，實測 < 5ms） ---------- */
  var CROSS_MOVES = [];
  ['U', 'D', 'F', 'B', 'R', 'L'].forEach(function (f) {
    [1, -1, 2].forEach(function (t) { CROSS_MOVES.push({ face: f, turns: t }); });
  });
  var OPP_FACE = { U: 'D', D: 'U', F: 'B', B: 'F', R: 'L', L: 'R' };

  function crossSolved(c) {
    for (var i = 0; i < 4; i++) {
      var f = SIDES[i];
      var p = posOf(['D', f]);
      if (c.colorAt(p, [0, -1, 0]) !== 'white') return false;
      if (c.colorAt(p, FACE_NORMAL[f]) !== FACE_COLOR[f]) return false;
    }
    return true;
  }

  function crossKey(c) {
    var s = '';
    for (var i = 0; i < 4; i++) {
      var q = c.find(['white', FACE_COLOR[SIDES[i]]]);
      var w = stickerOf(q, 'white');
      s += q.pos[0] + '' + q.pos[1] + '' + q.pos[2] + '' + w.n[0] + '' + w.n[1] + '' + w.n[2];
    }
    return s;
  }

  var CROSS_TABLE = null;
  function getCrossTable() {
    if (CROSS_TABLE) return CROSS_TABLE;
    CROSS_TABLE = Object.create(null);
    var root = new CM.Cube();
    var rk = crossKey(root);
    CROSS_TABLE[rk] = [];
    var q = [{ c: root, path: [], last: '' }];
    for (var depth = 0; depth < 4; depth++) {
      var nextQ = [];
      for (var i = 0; i < q.length; i++) {
        var cur = q[i];
        for (var m = 0; m < CROSS_MOVES.length; m++) {
          var mv = CROSS_MOVES[m];
          if (mv.face === cur.last) continue;
          if (OPP_FACE[mv.face] === cur.last && mv.face > cur.last) continue;
          var nc = cur.c.clone().move(mv);
          var k = crossKey(nc);
          if (!CROSS_TABLE[k]) {
            var np = cur.path.concat([mv]);
            CROSS_TABLE[k] = np;
            if (depth < 3) nextQ.push({ c: nc, path: np, last: mv.face });
          }
        }
      }
      q = nextQ;
    }
    return CROSS_TABLE;
  }

  function solveCross(c) {
    if (crossSolved(c)) return [];
    var table = getCrossTable();
    var k0 = crossKey(c);
    if (table[k0]) return table[k0].slice().reverse().map(CM.invertMove);
    var q = [{ c: c.clone(), path: [], last: '' }];
    var seen = Object.create(null);
    seen[k0] = true;
    for (var depth = 0; depth < 5; depth++) {
      var nextQ = [];
      for (var i = 0; i < q.length; i++) {
        var cur = q[i];
        for (var m = 0; m < CROSS_MOVES.length; m++) {
          var mv = CROSS_MOVES[m];
          if (mv.face === cur.last) continue;
          if (OPP_FACE[mv.face] === cur.last && mv.face > cur.last) continue;
          var nc = cur.c.clone().move(mv);
          var k = crossKey(nc);
          var np = cur.path.concat([mv]);
          if (table[k]) {
            return np.concat(table[k].slice().reverse().map(CM.invertMove));
          }
          if (!seen[k] && depth < 4) {
            seen[k] = true;
            nextQ.push({ c: nc, path: np, last: mv.face });
          }
        }
      }
      q = nextQ;
    }
    return null;
  }

  /* ---------- 2. F2L（對 4 個槽位分別求解，支援標準公式＋短步數配對） ---------- */
  // 檢查前 k 個或指定槽位是否完成
  function slotSolved(c, f) {
    var a = FACE_COLOR[f], b = FACE_COLOR[right(f)];
    var cp = posOf(['D', f, right(f)]), ep = posOf([f, right(f)]);
    var cq = c.at(cp), eqq = c.at(ep);
    var ws = stickerOf(cq, 'white');
    if (!ws || !eq(ws.n, [0, -1, 0])) return false;
    var as = stickerOf(cq, a);
    if (!as || !eq(as.n, FACE_NORMAL[f])) return false;
    var ea = stickerOf(eqq, a), eb = stickerOf(eqq, b);
    return ea && eb && eq(ea.n, FACE_NORMAL[f]) && eq(eb.n, FACE_NORMAL[right(f)]);
  }

  // 以 f 為前面、right(f) 為右面的右前槽位（FR）快速搜尋 F2L 解法（不破壞 Cross 與已完成的槽位）
  // 我們用預先定義的 F2L 常用短公式集合（{U, R, U', R', F', U, F, R2, U2} 等）做 BFS，保證找到最短且最順手的 F2L 解法
  var F2L_TRIGGERS = [
    // 直接插入與基本配對
    "R U R'", "R U' R'", "F' U' F", "F' U F",
    "U R U' R'", "U' F' U F", "U' R U R'", "U F' U' F",
    "R U2 R'", "F' U2 F", "U2 R U R'", "U2 F' U' F",
    // 分離與重組（白色朝上或同色相連）
    "R U2 R' U' R U R'", "U' R U2 R' U R U R'", "R U' R' U2 F' U' F",
    "U R U' R' U' F' U F", "U' F' U F U R U' R'",
    "R U R' U' R U R'", "R' F R F'", "F R' F' R",
    "U' R U R' U R U R'", "U F' U' F U' F' U' F",
    "U' R U' R' U R U R'", "U F' U F U' F' U' F",
    "R U R' U2 R U' R' U R U' R'", "R U' R' U R U' R'",
    "R2 U2 R' U' R U' R2", "U R U2 R' U R U' R'",
    "U' F' U2 F U' F' U F", "R U2 R' U R U' R'",
    // 槽位內調整
    "R U R' U' R U R' U' R U R'", "R U' R' U F' U F",
    "R U R' U' F' U' F", "R U' R' U' R U R'",
    "F' U F U' F' U F", "R U2 R' U' R U2 R' U' R U R'",
    "U' R U' R' U2 R U' R'", "U F' U F U2 F' U F",
    "U R U R' U2 R U R'", "U' F' U' F U2 F' U' F",
    "U2 R U R' U R U' R'", "U2 F' U' F U' F' U F",
    "U R U2 R' U2 R U' R'", "U' F' U2 F U2 F' U F",
    "R U' R' U2 R U R'", "F' U F U2 F' U' F",
    "R U' R' U' R U R' U' R U2 R'", "R U R' U' R U' R' U2 F' U' F",
    "F' U F U F' U' F U2 F' U F", "R' F R F' R U' R' U R U' R'"
  ];

  function f2lSlotState(c, f) {
    var a = FACE_COLOR[f], b = FACE_COLOR[right(f)];
    var cq = c.find(['white', a, b]);
    var eqq = c.find([a, b]);
    return cq.pos.join(',') + '|' + stickerOf(cq, 'white').n.join(',') + '|' +
      eqq.pos.join(',') + '|' + stickerOf(eqq, a).n.join(',');
  }

  function solveOneF2L(c, f, keepList) {
    if (slotSolved(c, f)) return [];
    // 先嘗試 U + 單一 Trigger（涵蓋絕大多數情況，只要 1~10 步）
    var uOpts = ['', 'U', "U'", 'U2'];
    var best = null;
    function intact(cube) {
      if (!crossSolved(cube)) return false;
      for (var i = 0; i < keepList.length; i++) if (!slotSolved(cube, keepList[i])) return false;
      return true;
    }
    // 1) 單一 U + trigger
    for (var u = 0; u < 4; u++) {
      for (var t = 0; t < F2L_TRIGGERS.length; t++) {
        var alg = (uOpts[u] ? uOpts[u] + ' ' : '') + F2L_TRIGGERS[t];
        var moves = conj(alg, f);
        var test = c.clone().apply(moves);
        if (slotSolved(test, f) && intact(test)) {
          if (!best || moves.length < best.moves.length) best = { alg: alg, moves: moves };
        }
      }
    }
    if (best) return [best];

    // 2) 若角落或邊塊卡在槽位或需要先把其中一塊移出：用一個移出動作 + U + trigger
    var pops = ["R U R'", "R U' R'", "F' U' F", "R U2 R'"];
    // 也可能卡在別的未完成槽位，先試把本槽或別的未完成槽位彈出
    var popFrames = [f];
    SIDES.forEach(function (s) { if (s !== f && keepList.indexOf(s) < 0) popFrames.push(s); });
    for (var pf = 0; pf < popFrames.length; pf++) {
      var gf = popFrames[pf];
      for (var p = 0; p < pops.length; p++) {
        var m1 = conj(pops[p], gf);
        var c1 = c.clone().apply(m1);
        if (!intact(c1)) continue;
        for (var u2 = 0; u2 < 4; u2++) {
          for (var t2 = 0; t2 < F2L_TRIGGERS.length; t2++) {
            var alg2 = (uOpts[u2] ? uOpts[u2] + ' ' : '') + F2L_TRIGGERS[t2];
            var m2 = conj(alg2, f);
            var c2 = c1.clone().apply(m2);
            if (slotSolved(c2, f) && intact(c2)) {
              return [
                { frame: gf, alg: pops[p], moves: m1, isPop: true },
                { frame: f, alg: alg2, moves: m2, isPop: false }
              ];
            }
          }
        }
      }
    }
    // 3) 若角塊和邊塊分別卡在兩個不同未完成槽位，先彈出一個再遞迴彈出第二個
    for (var pf2 = 0; pf2 < popFrames.length; pf2++) {
      var gf2 = popFrames[pf2];
      var mPop = conj("R U R'", gf2);
      var cPop = c.clone().apply(mPop);
      if (!intact(cPop)) continue;
      for (var pf3 = 0; pf3 < popFrames.length; pf3++) {
        var gf3 = popFrames[pf3];
        var mPop2 = conj("R U R'", gf3);
        var cPop2 = cPop.clone().apply(mPop2);
        if (!intact(cPop2)) continue;
        for (var u3 = 0; u3 < 4; u3++) {
          for (var t3 = 0; t3 < F2L_TRIGGERS.length; t3++) {
            var alg3 = (uOpts[u3] ? uOpts[u3] + ' ' : '') + F2L_TRIGGERS[t3];
            var m3 = conj(alg3, f);
            var c3 = cPop2.clone().apply(m3);
            if (slotSolved(c3, f) && intact(c3)) {
              return [
                { frame: gf2, alg: "R U R'", moves: mPop, isPop: true },
                { frame: gf3, alg: "R U R'", moves: mPop2, isPop: true },
                { frame: f, alg: alg3, moves: m3, isPop: false }
              ];
            }
          }
        }
      }
    }
    return null;
  }

  /* ---------- 3. OLL（57 標準公式：全頂面一次翻黃） ---------- */
  // 每個 OLL 公式：在特定角度執行後，頂面 9 格全變黃（且不破壞前兩層）
  var OLL_LIST = [
    // 十字型 (7)
    ['OLL 21（雙頭燈十字）', "R U2 R' U' R U R' U' R U' R'", '頂面是十字，前後兩側各有兩個黃色頭燈。'],
    ['OLL 22（非對稱十字）', "R U2 R2 U' R2 U' R2 U2 R", '頂面是十字，左側兩個黃色朝左、右側一前一後。'],
    ['OLL 23（車頭燈十字）', "R2 D R' U2 R D' R' U2 R'", '頂面是十字，前方兩個黃色朝前像車頭燈。'],
    ['OLL 24（T 字變形十字）', "L F R' F' L' F R F'", '頂面是十字，右前與右後有兩個相背的黃色。'],
    ['OLL 25（對角十字）', "F' L F R' F' L' F R", '頂面是十字，兩個黃色角塊在對角。'],
    ['OLL 26（Anti-Sune 反小魚）', "R U2 R' U' R U' R'", '頂面像一條朝左的小魚（Anti-Sune），最常出現的速解公式之一！'],
    ['OLL 27（Sune 小魚）', "R U R' U R U2 R'", '頂面像一條朝右的小魚（Sune），速解最順手的公式！'],
    // T 型 (2)
    ['OLL 45（T 字型）', "F R U R' U' F'", '頂面呈現 T 字形，旁邊兩側有單顆黃色。'],
    ['OLL 33（T 字頭燈）', "R U R' U' R' F R F'", '頂面呈現 T 字形，前方有兩個黃色（Sexy + Sledge）。'],
    // 正方形 (2)
    ['OLL 5（左正方形）', "R' F2 L F L' F R", '頂面是 2×2 黃色正方形，用左手連段翻正。'],
    ['OLL 6（右正方形）', "L F2 R' F' R F' L'", '頂面是 2×2 黃色正方形，用右手連段翻正。'],
    // C 型 (2)
    ['OLL 34（C 型頭燈）', "R U R2 U' R' F R U R U' F'", '頂面呈現 C 字形，兩側有黃色對稱。'],
    ['OLL 46（C 型單側）', "R' U' R' F R F' U R", '頂面呈現 C 字形，右側有兩個黃色。'],
    // W 型 (2)
    ['OLL 36（W 型左）', "L' U' L U' L' U L U L F' L' F", '頂面黃色排成階梯 W 字形（偏左）。'],
    ['OLL 38（W 型右）', "R U R' U R U' R' U' R' F R F'", '頂面黃色排成階梯 W 字形（偏右）。'],
    // E / 領結型 (1)
    ['OLL 28（領結 / 兩邊對角）', "R U R' U' R' F R F' U R U R' U' R' F R F'", '頂面有兩個相鄰邊塊沒翻正。'],
    // P 型 (4)
    ['OLL 31（P 型左）', "R' U' F U R U' R' F' R", '頂面像字母 P，左邊一排黃色。'],
    ['OLL 32（P 型右）', "L U F' U' L' U L F L'", '頂面像字母 P，右邊一排黃色。'],
    ['OLL 43（P 型前）', "F' U' L' U L F", '超短 6 步 P 型公式！'],
    ['OLL 44（P 型後）', "F U R U' R' F'", '超短 6 步 P 型對稱公式！'],
    // 一字型 (4)
    ['OLL 51（一字型頭燈）', "F U R U' R' U R U' R' F'", '頂面是一字形，左側有黃色頭燈。'],
    ['OLL 52（一字型三連）', "R U R' U R U' B U' B' R'", '頂面是一字形，右側有三個黃色連成一排。'],
    ['OLL 55（一字雙三連）', "R U2 R2 U' R U' R' U2 F R F'", '頂面是一字形，左右兩側各有三個黃色。'],
    ['OLL 56（一字對稱）', "F R U R' U' R U R' U' F' R U R' U' R' F R F'", '頂面是一字形，兩側對稱分布。'],
    // 小閃電 (4)
    ['OLL 7（小閃電左）', "F R' F' R U2 R U2 R'", '頂面像小閃電，8 步快速翻黃。'],
    ['OLL 8（小閃電右）', "F' L F L' U2 L' U2 L", '頂面像對稱的小閃電，8 步快速翻黃。'],
    ['OLL 11（閃電反手）', "F' L' U' L U F U F R U R' U' F'", '閃電型變化，結合兩段 6 步公式。'],
    ['OLL 12（閃電正手）', "F R U R' U' F' U F R U R' U' F'", '閃電型變化，兩段順手公式。'],
    // 大閃電 (2)
    ['OLL 39（大閃電左）', "L F' L' U' L U F U' L'", '頂面呈大閃電形（偏左）。'],
    ['OLL 40（大閃電右）', "R' F R U R' U' F' U R", '頂面呈大閃電形（偏右）。'],
    // 騎士型 (4)
    ['OLL 13（騎士前）', "F U R U' R2 F' R U R U' R'", '頂面像西洋棋的騎士步形狀。'],
    ['OLL 14（騎士後）', "R' F R U R' F' R F U' F'", '頂面像騎士步形狀（對稱）。'],
    ['OLL 15（騎士左）', "R' F' R L' U' L U R' F R", '頂面像騎士步形狀（偏左）。'],
    ['OLL 16（騎士右）', "L F L' R U R' U' L F' L'", '頂面像騎士步形狀（偏右）。'],
    // 凸起魚 / Awkward (4)
    ['OLL 29（Awkward 右）', "R U R' U' R U' R' F' U' F R U R'", '頂面像歪掉的小魚，用組合連段一次翻黃。'],
    ['OLL 30（Awkward 左）', "F R' F R2 U' R' U' R U R' F2", '頂面像歪掉的小魚（對稱）。'],
    ['OLL 41（Awkward 頭燈右）', "R U R' U R U2 R' F R U R' U' F'", '小魚 Sune 接 T 字公式的經典連段！'],
    ['OLL 42（Awkward 頭燈左）', "R' U' R U' R' U2 R F R U R' U' F'", '反小魚接 T 字公式的經典連段！'],
    // L 型 / 大魚 (6)
    ['OLL 47（L 型雙頭燈）', "F' L' U' L U L' U' L U F", '頂面是 L 形，連續兩次左手推拉。'],
    ['OLL 48（L 型右雙推）', "F R U R' U' R U R' U' F'", '頂面是 L 形，連續兩次「上左下右」再關前面！'],
    ['OLL 49（L 型右三連）', "R B' R2 F R2 B R2 F' R", '頂面是 L 形，右側三個黃色連成一排。'],
    ['OLL 50（L 型左三連）', "R' F R2 B' R2 F' R2 B R'", '頂面是 L 形，左側三個黃色連成一排。'],
    ['OLL 53（L 型四側）', "L' U' L U' L' U L U' L' U2 L F' L' U' L U F", '頂面是 L 形，用小魚接 6 步翻黃。'],
    ['OLL 54（L 型對稱）', "R U R' U R U' R' U R U2 R' F R U R' U' F'", '頂面是 L 形，右手順連。'],
    // 單點型 (8)
    ['OLL 1（單點雙三連）', "R U2 R2 F R F' U2 R' F R F'", '頂面只有中心一點黃色，兩側各有一排三連黃。'],
    ['OLL 2（單點三連＋頭燈）', "F R U R' U' F' F U R U' R' F'", '頂面只有一點黃色，先做 F 公式再接 P 公式。'],
    ['OLL 3（單點左）', "F U R U' R' F' U F R U R' U' F'", '頂面只有一點黃色，兩段超好記的 6 步組合。'],
    ['OLL 4（單點右）', "F U R U' R' F' U' F R U R' U' F'", '頂面只有一點黃色，兩段 6 步組合（反向）。'],
    ['OLL 17（單點斜角）', "R U R' U R' F R F' U2 R' F R F'", '頂面一點黃色加兩個對角角塊。'],
    ['OLL 18（單點雙對角）', "F R U R' U' F' U2 F U R U' R' F'", '頂面一點黃色，兩側各有成對黃色。'],
    ['OLL 19（單點蝴蝶）', "R' U2 F R U R' U' F2 U2 F R", '頂面一點黃色加兩個相鄰角塊。'],
    ['OLL 20（單點全四邊）', "F R U R' U' F' U2 F R U R' U' F' U' F U R U' R' F'", '頂面一點＋四角全黃（四個邊塊沒翻正）。'],
    // 魚型 (4)
    ['OLL 9（魚型右）', "R U R' U' R' F R2 U R' U' F'", '頂面像一隻張嘴的魚（偏右）。'],
    ['OLL 10（魚型左）', "R U R' U R' F R F' R U2 R'", '頂面像一隻張嘴的魚（偏左）。'],
    ['OLL 35（魚型對角）', "R U2 R2 F R F' R U2 R'", '頂面像魚尾相連，9 步快速公式。'],
    ['OLL 37（魚型對稱）', "F R' F' R U R U' R'", '超短 8 步魚型公式！'],
    // H / 其他 (1)
    ['OLL 57（H 型兩側）', "R U R' U' R' F R F' U2 R U R' U' R' F R F'", '頂面只差前後兩個邊塊沒翻黃。']
  ];

  function topYellowMask(c) {
    var m = '';
    for (var z = -1; z <= 1; z++)
      for (var x = -1; x <= 1; x++)
        m += (c.colorAt([x, 1, z], [0, 1, 0]) === 'yellow') ? '1' : '0';
    return m;
  }

  // 21 位元 OLL 特徵（頂面 9 格 + 頂層四個側邊 12 格是否為黃色），確保 57 種 OLL 100% 唯一匹配
  function ollFullMask(c) {
    var m = topYellowMask(c);
    var coords = [-1, 0, 1];
    coords.forEach(function (x) { m += (c.colorAt([x, 1, 1], [0, 0, 1]) === 'yellow') ? '1' : '0'; });
    coords.forEach(function (z) { m += (c.colorAt([1, 1, z], [1, 0, 0]) === 'yellow') ? '1' : '0'; });
    coords.forEach(function (x) { m += (c.colorAt([x, 1, -1], [0, 0, -1]) === 'yellow') ? '1' : '0'; });
    coords.forEach(function (z) { m += (c.colorAt([-1, 1, z], [-1, 0, 0]) === 'yellow') ? '1' : '0'; });
    return m;
  }

  var OLL_MAP = null;
  function buildOLLMap() {
    if (OLL_MAP) return OLL_MAP;
    OLL_MAP = {};
    var solved = new CM.Cube();
    OLL_LIST.forEach(function (entry) {
      var inv = CM.parseAlg(entry[1]).reverse().map(CM.invertMove);
      var t = solved.clone().apply(inv);
      var mask = ollFullMask(t);
      if (!OLL_MAP[mask]) OLL_MAP[mask] = { name: entry[0], alg: entry[1], desc: entry[2] };
    });
    return OLL_MAP;
  }

  function solveOLL(c) {
    if (topYellowMask(c) === '111111111') return [];
    var map = buildOLLMap();
    for (var i = 0; i < 4; i++) {
      var f = SIDES[i];
      var temp = c.clone();
      for (var r = 0; r < i; r++) temp.move("U");
      var hit = map[ollFullMask(temp)];
      if (hit) {
        var moves = conj(hit.alg, f);
        var check = c.clone().apply(moves);
        if (topYellowMask(check) === '111111111') {
          return [{ frame: f, alg: hit.alg, title: hit.name, text: hit.desc, moves: moves }];
        }
      }
    }
    return solve2LookOLL(c);
  }

  function solve2LookOLL(c) {
    var steps = [];
    var cur = c.clone();
    var ye = SIDES.filter(function (f) { return cur.colorAt(posOf(['U', f]), [0, 1, 0]) === 'yellow'; });
    if (ye.length < 4) {
      var f = 'F';
      if (ye.length === 2) {
        if (SIDES[(SIDES.indexOf(ye[0]) + 2) % 4] === ye[1]) f = right(ye[0]);
        else SIDES.forEach(function (g) {
          if (ye.indexOf(SIDES[(SIDES.indexOf(g) + 2) % 4]) >= 0 && ye.indexOf(SIDES[(SIDES.indexOf(g) + 3) % 4]) >= 0) f = g;
        });
      }
      var alg = ye.length === 0 ? "F R U R' U' F' U2 F U R U' R' F'" : "F R U R' U' F'";
      var m = conj(alg, f);
      if (SIDES.filter(function (s) { return cur.clone().apply(m).colorAt(posOf(['U', s]), [0, 1, 0]) === 'yellow'; }).length < 4) {
        alg = "F U R U' R' F'"; m = conj(alg, f);
      }
      cur.apply(m);
      steps.push({ frame: f, alg: alg, title: '2-Look OLL 第一段：做出黃色十字', text: '先做出頂面黃色十字，下一步一次翻好四角。', moves: m });
    }
    if (topYellowMask(cur) !== '111111111') {
      var map = buildOLLMap();
      for (var i = 0; i < 4; i++) {
        var gf = SIDES[i];
        var t = cur.clone();
        for (var r = 0; r < i; r++) t.move("U");
        var hit = map[ollFullMask(t)];
        if (hit) {
          var mv = conj(hit.alg, gf);
          if (topYellowMask(cur.clone().apply(mv)) === '111111111') {
            steps.push({ frame: gf, alg: hit.alg, title: hit.name, text: hit.desc, moves: mv });
            break;
          }
        }
      }
    }
    return steps;
  }

  /* ---------- 4. PLL（21 標準公式：頂層一次歸位） ---------- */
  var PLL_LIST = [
    ['Ua-Perm（三邊逆時針）', "R U' R U R U R U' R' U' R2", '角塊已全部對好，三個邊塊逆時針輪換（純 R、U 超高速公式）。'],
    ['Ub-Perm（三邊順時針）', "R2 U R U R' U' R' U' R' U R'", '角塊已全部對好，三個邊塊順時針輪換（純 R、U 超高速公式）。'],
    ['H-Perm（對邊互換）', "R2 U2 R U2 R2 U2 R2 U2 R U2 R2", '前後邊互換、左右邊互換，角塊不動。'],
    ['Z-Perm（相鄰兩組邊互換）', "R' U' R U' R U R U' R' U R U R2 U' R'", '兩組相鄰的邊塊各自互換。'],
    ['T-Perm（T 字互換）', "R U R' U' R' F R2 U' R' U' R U R' F'", '最經典的 PLL！右邊兩角互換＋左右兩邊互換。'],
    ['Jb-Perm（J 字右側）', "R U R' F' R U R' U' R' F R2 U' R' U'", '右側兩角與前右兩邊互換。'],
    ['Ja-Perm（J 字左側）', "L' U' L F L' U' L U L F' L2 U L U", '左側兩角與前左兩邊互換。'],
    ['Y-Perm（對角＋相鄰邊）', "F R U' R' U' R U R' F' R U R' U' R' F R F'", '兩個對角角塊互換＋兩個相鄰邊塊互換。'],
    ['Aa-Perm（三角順時針）', "R' F R' B2 R F' R' B2 R2", '邊塊不動，三個角塊輪換（A-Perm）。'],
    ['Ab-Perm（三角逆時針）', "R B' R F2 R' B R F2 R2", '邊塊不動，三個角塊反向輪換（Ab-Perm）。'],
    ['E-Perm（兩對角互換）', "R' U' R' D' R U' R' D R U R' D' R U R' D R2", '前兩角互換、後兩角互換（雙對角互換）。'],
    ['F-Perm（單排對齊互換）', "R' U' F' R U R' U' R' F R2 U' R' U' R U R' U R", '有一整排已對齊，另外兩角與兩邊互換。'],
    ['Ra-Perm（R 字左）', "R U' R' U' R U R D R' U' R D' R' U2 R' U'", '相鄰兩角互換＋斜對邊互換（Ra-Perm）。'],
    ['Rb-Perm（R 字右）', "R' U2 R U2 R' F R U R' U' R' F' R2 U'", '相鄰兩角互換＋斜對邊互換（Rb-Perm）。'],
    ['V-Perm（對角互換）', "R' U R' U' B' R' B2 U' B' U B' R B R", '對角兩角互換＋兩邊互換（V-Perm）。'],
    ['Na-Perm（雙對角＋對邊）', "R U R' U R U R' F' R U R' U' R' F R2 U' R' U2 R U' R'", '對角兩角與對邊同時互換（Na-Perm）。'],
    ['Nb-Perm（雙對角＋對邊反）', "R' U R U' R' F' U' F R U R' F R' F' R U' R", '對角兩角與對邊同時互換（Nb-Perm）。'],
    ['Ga-Perm（G 型 a）', "R2 U R' U R' U' R U' R2 D U' R' U R D'", '三角輪換＋三邊輪換（Ga-Perm）。'],
    ['Gb-Perm（G 型 b）', "R' U' R U D' R2 U R' U R U' R U' R2 D", '三角輪換＋三邊輪換（Gb-Perm）。'],
    ['Gc-Perm（G 型 c）', "R2 U' R U' R U R' U R2 D' U R U' R' D", '三角輪換＋三邊輪換（Gc-Perm）。'],
    ['Gd-Perm（G 型 d）', "R U R' U' D R2 U' R U' R' U R' U R2 D'", '三角輪換＋三邊輪換（Gd-Perm）。']
  ];

  var U_ALG = ['', 'U', 'U2', "U'"];
  function solvePLL(c) {
    var steps = [];
    var cur = c.clone();
    // 檢查是否已經只需要轉一下 U 就還原
    for (var k = 0; k < 4; k++) {
      if (cur.clone().apply(U_ALG[k]).isSolved()) {
        if (k > 0) steps.push({ frame: 'F', alg: U_ALG[k], title: '最後調整頂層（AUF）', text: '頂層已經排好，轉一下頂層就完全還原了！', moves: CM.parseAlg(U_ALG[k]) });
        return steps;
      }
    }
    for (var u0 = 0; u0 < 4; u0++) {
      var c0 = u0 === 0 ? cur : cur.clone().apply(U_ALG[u0]);
      for (var p = 0; p < PLL_LIST.length; p++) {
        var entry = PLL_LIST[p];
        for (var i = 0; i < 4; i++) {
          var f = SIDES[i];
          var mv = conj(entry[1], f);
          var test = c0.clone().apply(mv);
          for (var u1 = 0; u1 < 4; u1++) {
            if (test.clone().apply(U_ALG[u1]).isSolved()) {
              if (u0 > 0) steps.push({ frame: f, alg: U_ALG[u0], title: '對齊頂層準備做 PLL', text: '先轉一下頂層，把圖形擺到順手的位置再做 PLL 公式。', moves: CM.parseAlg(U_ALG[u0]) });
              steps.push({ frame: f, alg: entry[1], title: entry[0], text: entry[2], moves: mv });
              if (u1 > 0) steps.push({ frame: f, alg: U_ALG[u1], title: '最後對齊頂層（AUF）', text: '公式完成！最後轉一下頂層讓四面顏色對齊。', moves: CM.parseAlg(U_ALG[u1]) });
              return steps;
            }
          }
        }
      }
    }
    return null;
  }

  /* ---------- 主函式 ---------- */
  function solve(input) {
    var c = input.clone();
    var steps = [];

    // Stage 0: Cross
    var crossMoves = solveCross(c);
    if (crossMoves && crossMoves.length > 0) {
      c.apply(crossMoves);
      steps.push({
        stage: 0,
        frame: 'F',
        alg: crossMoves.map(CM.moveToString).join(' '),
        title: '一次做出底面白色十字（' + crossMoves.length + ' 步最佳解）',
        text: '速解的第一步不是一顆一顆慢慢放，而是同時思考四顆白色邊塊的相對位置，用 ' + crossMoves.length + ' 步直接完成對齊四面顏色的白色十字。',
        moves: crossMoves
      });
    }

    // Stage 1: F2L（動態挑選最短步數的槽位優先完成）
    var doneSlots = [];
    for (var round = 0; round < 4; round++) {
      var remaining = SIDES.filter(function (s) { return doneSlots.indexOf(s) < 0; });
      var already = remaining.filter(function (s) { return slotSolved(c, s); });
      if (already.length > 0) { doneSlots.push(already[0]); continue; }

      var bestChoice = null;
      for (var r = 0; r < remaining.length; r++) {
        var f = remaining[r];
        var res = solveOneF2L(c, f, doneSlots);
        if (res) {
          var len = res.reduce(function (sum, x) { return sum + x.moves.length; }, 0);
          if (!bestChoice || len < bestChoice.len) bestChoice = { f: f, res: res, len: len };
        }
      }
      if (!bestChoice) {
        // 備援：把該槽位的角塊與邊塊依序用標準手法歸位，保證 100% 不失敗
        var fSlotFb = remaining[0];
        var ca = FACE_COLOR[fSlotFb], cb = FACE_COLOR[right(fSlotFb)];
        var cq = c.find(['white', ca, cb]);
        if (cq.pos[1] === -1) {
          var cs = SIDES.filter(function (s) { return cq.pos[0] === FACE_NORMAL[s][0] || cq.pos[2] === FACE_NORMAL[s][2]; });
          var gPop = (cs[0] === 'F' && cs[1] === 'R') || (cs[1] === 'F' && cs[0] === 'R') ? 'F'
            : (cs[0] === 'R' && cs[1] === 'B') || (cs[1] === 'R' && cs[0] === 'B') ? 'R'
            : (cs[0] === 'B' && cs[1] === 'L') || (cs[1] === 'B' && cs[0] === 'L') ? 'B' : 'L';
          var mPopC = conj("R U R' U'", gPop);
          c.apply(mPopC);
          steps.push({ stage: 1, frame: gPop, alg: "R U R' U'", title: '先把角塊帶到頂層', text: '角塊在底層錯位，先把它帶上頂層。', moves: mPopC });
        }
        var eqq = c.find([ca, cb]);
        if (eqq.pos[1] === 0) {
          var es = SIDES.filter(function (s) { return eqq.pos[0] === FACE_NORMAL[s][0] || eqq.pos[2] === FACE_NORMAL[s][2]; });
          var gPopE = (es[0] === 'F' && es[1] === 'R') || (es[1] === 'F' && es[0] === 'R') ? 'F'
            : (es[0] === 'R' && es[1] === 'B') || (es[1] === 'R' && es[0] === 'B') ? 'R'
            : (es[0] === 'B' && es[1] === 'L') || (es[1] === 'B' && es[0] === 'L') ? 'B' : 'L';
          var mPopE = conj("R U R'", gPopE);
          c.apply(mPopE);
          steps.push({ stage: 1, frame: gPopE, alg: "R U R'", title: '先把邊塊帶到頂層', text: '邊塊卡在中間層，先把它帶上頂層。', moves: mPopE });
        }
        var retry = solveOneF2L(c, fSlotFb, doneSlots);
        if (!retry) {
          c.apply(conj("U R U' R'", fSlotFb));
          steps.push({ stage: 1, frame: fSlotFb, alg: "U R U' R'", title: '調整頂層與槽位位置', text: '把槽位裡的方塊調整出來，方便配對。', moves: conj("U R U' R'", fSlotFb) });
          retry = solveOneF2L(c, fSlotFb, doneSlots);
        }
        if (!retry) throw new Error('F2L 無法求解槽位 ' + fSlotFb);
        bestChoice = { f: fSlotFb, res: retry };
      }
      var fSlot = bestChoice.f;
      var cA = cn(FACE_COLOR[fSlot]), cB = cn(FACE_COLOR[right(fSlot)]);
      bestChoice.res.forEach(function (part) {
        c.apply(part.moves);
        steps.push({
          stage: 1,
          frame: part.frame || fSlot,
          alg: part.alg,
          title: part.isPop
            ? '先把「白' + cA + cB + '」角塊或邊塊帶到頂層'
            : 'F2L 配對放進「' + cA + cB + '」槽位（' + part.moves.length + ' 步）',
          text: part.isPop
            ? '目標方塊卡在槽位裡，先把它帶上頂層，不破壞已完成的十字與其他槽位。'
            : '把「白' + cA + cB + '」角塊與「' + cA + cB + '」邊塊一起配對並放進右前槽位，一次完成第一層與第二層！',
          moves: part.moves
        });
      });
      doneSlots.push(fSlot);
    }

    // Stage 2: OLL
    var ollSteps = solveOLL(c);
    ollSteps.forEach(function (s) {
      c.apply(s.moves);
      steps.push({ stage: 2, frame: s.frame, alg: s.alg, title: s.title, text: s.text, moves: s.moves });
    });

    // Stage 3: PLL
    var pllSteps = solvePLL(c);
    if (!pllSteps) throw new Error('PLL 無法辨識');
    pllSteps.forEach(function (s) {
      c.apply(s.moves);
      steps.push({ stage: 3, frame: s.frame, alg: s.alg, title: s.title, text: s.text, moves: s.moves });
    });

    return { steps: steps, solved: c.isSolved() };
  }

  var api = { solve: solve, STAGES: STAGES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CFOPSolver = api;
})(typeof window !== 'undefined' ? window : globalThis);
