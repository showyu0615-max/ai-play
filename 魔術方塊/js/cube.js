/* 魔術方塊模型：x 右、y 上、z 朝向觀看者（右手座標） */
(function (root) {
  'use strict';

  // 每一面：旋轉軸、所在層、順時針（正對該面看）時繞正軸的旋轉方向
  var FACE_INFO = {
    U: { axis: 1, layer: 1, sign: -1 },
    D: { axis: 1, layer: -1, sign: 1 },
    R: { axis: 0, layer: 1, sign: -1 },
    L: { axis: 0, layer: -1, sign: 1 },
    F: { axis: 2, layer: 1, sign: -1 },
    B: { axis: 2, layer: -1, sign: 1 }
  };
  var FACE_NORMAL = {
    U: [0, 1, 0], D: [0, -1, 0], R: [1, 0, 0], L: [-1, 0, 0], F: [0, 0, 1], B: [0, 0, -1]
  };
  // 配色：黃上、白下、綠前、藍後、橘右、紅左
  var FACE_COLOR = { U: 'yellow', D: 'white', F: 'green', B: 'blue', R: 'orange', L: 'red' };
  var COLOR_FACE = {};
  Object.keys(FACE_COLOR).forEach(function (f) { COLOR_FACE[FACE_COLOR[f]] = f; });

  function rot90(v, axis, dir) {
    var x = v[0], y = v[1], z = v[2];
    if (dir > 0) {
      if (axis === 0) return [x, -z, y];
      if (axis === 1) return [z, y, -x];
      return [-y, x, z];
    }
    if (axis === 0) return [x, z, -y];
    if (axis === 1) return [-z, y, x];
    return [y, -x, z];
  }

  function parseMove(m) {
    var face = m[0];
    var turns = 1;
    if (m.length > 1) {
      if (m[1] === "'") turns = -1;
      else if (m[1] === '2') turns = 2;
    }
    return { face: face, turns: turns };
  }

  function moveToString(mv) {
    return mv.face + (mv.turns === -1 ? "'" : mv.turns === 2 ? '2' : '');
  }

  function parseAlg(str) {
    if (!str) return [];
    return str.trim().split(/\s+/).filter(Boolean).map(parseMove);
  }

  function invertMove(mv) {
    return { face: mv.face, turns: mv.turns === 2 ? 2 : -mv.turns };
  }

  function eq(a, b) { return a[0] === b[0] && a[1] === b[1] && a[2] === b[2]; }

  function normalToFace(n) {
    for (var f in FACE_NORMAL) if (eq(FACE_NORMAL[f], n)) return f;
    return null;
  }

  function Cube() {
    this.cubies = [];
    for (var x = -1; x <= 1; x++)
      for (var y = -1; y <= 1; y++)
        for (var z = -1; z <= 1; z++) {
          if (x === 0 && y === 0 && z === 0) continue;
          var st = [];
          if (x === 1) st.push({ n: [1, 0, 0], c: FACE_COLOR.R, ln: [1, 0, 0] });
          if (x === -1) st.push({ n: [-1, 0, 0], c: FACE_COLOR.L, ln: [-1, 0, 0] });
          if (y === 1) st.push({ n: [0, 1, 0], c: FACE_COLOR.U, ln: [0, 1, 0] });
          if (y === -1) st.push({ n: [0, -1, 0], c: FACE_COLOR.D, ln: [0, -1, 0] });
          if (z === 1) st.push({ n: [0, 0, 1], c: FACE_COLOR.F, ln: [0, 0, 1] });
          if (z === -1) st.push({ n: [0, 0, -1], c: FACE_COLOR.B, ln: [0, 0, -1] });
          this.cubies.push({
            id: this.cubies.length,
            home: [x, y, z],
            pos: [x, y, z],
            st: st,
            M: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] // 欄向量：區域 x、y、z 軸在世界中的方向
          });
        }
  }

  Cube.prototype.clone = function () {
    var c = Object.create(Cube.prototype);
    c.cubies = this.cubies.map(function (q) {
      return {
        id: q.id,
        home: q.home,
        pos: q.pos.slice(),
        st: q.st.map(function (s) { return { n: s.n.slice(), c: s.c, ln: s.ln }; }),
        M: q.M.map(function (v) { return v.slice(); })
      };
    });
    return c;
  };

  // 回傳該步驟會轉動的方塊
  Cube.prototype.layerCubies = function (face) {
    var info = FACE_INFO[face];
    return this.cubies.filter(function (q) { return q.pos[info.axis] === info.layer; });
  };

  Cube.prototype.move = function (mv) {
    if (typeof mv === 'string') mv = parseMove(mv);
    var info = FACE_INFO[mv.face];
    var quarters = mv.turns === 2 ? 2 : 1;
    var dir = mv.turns === 2 ? 1 : mv.turns * info.sign;
    var layer = this.layerCubies(mv.face);
    for (var k = 0; k < quarters; k++) {
      layer.forEach(function (q) {
        q.pos = rot90(q.pos, info.axis, dir);
        q.st.forEach(function (s) { s.n = rot90(s.n, info.axis, dir); });
        q.M = q.M.map(function (v) { return rot90(v, info.axis, dir); });
      });
    }
    return this;
  };

  Cube.prototype.apply = function (alg) {
    var self = this;
    var list = typeof alg === 'string' ? parseAlg(alg) : alg;
    list.forEach(function (m) { self.move(m); });
    return this;
  };

  Cube.prototype.isSolved = function () {
    return this.cubies.every(function (q) {
      return q.st.every(function (s) { return FACE_COLOR[normalToFace(s.n)] === s.c; });
    });
  };

  // 依顏色組合找方塊
  Cube.prototype.find = function (colors) {
    var want = colors.slice().sort().join(',');
    for (var i = 0; i < this.cubies.length; i++) {
      var q = this.cubies[i];
      if (q.st.length !== colors.length) continue;
      var have = q.st.map(function (s) { return s.c; }).sort().join(',');
      if (have === want) return q;
    }
    return null;
  };

  Cube.prototype.at = function (pos) {
    for (var i = 0; i < this.cubies.length; i++) if (eq(this.cubies[i].pos, pos)) return this.cubies[i];
    return null;
  };

  // 取得某位置某方向的貼紙顏色
  Cube.prototype.colorAt = function (pos, n) {
    var q = this.at(pos);
    if (!q) return null;
    for (var i = 0; i < q.st.length; i++) if (eq(q.st[i].n, n)) return q.st[i].c;
    return null;
  };

  // 展開圖：每面 3x3 顏色（從外面正看）
  Cube.prototype.faceGrid = function (face) {
    var g = [[null, null, null], [null, null, null], [null, null, null]];
    var n = FACE_NORMAL[face];
    var self = this;
    this.cubies.forEach(function (q) {
      var p = q.pos, x = p[0], y = p[1], z = p[2], r, c;
      switch (face) {
        case 'F': if (z !== 1) return; c = x + 1; r = 1 - y; break;
        case 'B': if (z !== -1) return; c = 1 - x; r = 1 - y; break;
        case 'R': if (x !== 1) return; c = 1 - z; r = 1 - y; break;
        case 'L': if (x !== -1) return; c = z + 1; r = 1 - y; break;
        case 'U': if (y !== 1) return; c = x + 1; r = z + 1; break;
        case 'D': if (y !== -1) return; c = x + 1; r = 1 - z; break;
      }
      g[r][c] = self.colorAt(p, n);
    });
    g[1][1] = FACE_COLOR[face];
    return g;
  };

  var api = {
    Cube: Cube,
    FACE_INFO: FACE_INFO,
    FACE_NORMAL: FACE_NORMAL,
    FACE_COLOR: FACE_COLOR,
    COLOR_FACE: COLOR_FACE,
    parseMove: parseMove,
    parseAlg: parseAlg,
    moveToString: moveToString,
    invertMove: invertMove,
    normalToFace: normalToFace,
    eq: eq
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CubeModel = api;
})(typeof window !== 'undefined' ? window : globalThis);
