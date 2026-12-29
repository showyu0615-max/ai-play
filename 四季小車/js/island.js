/* 迷你台灣紙雕小島建構模組 */
(function (global) {
  'use strict';

  // 季節資訊設定（繁體中文）
  const SEASONS = {
    spring: {
      id: 'spring',
      label: '春之谷',
      sub: '櫻花與天燈',
      tag: 'SPRING',
      title: '春｜櫻花與天燈',
      desc: '暖風吹起粉紅紙瓣，祈福天燈緩緩升空',
      color: '#e89ab0',
      sky: 0xeedce4,
      fog: 0xefdce5,
      fogDensity: 0.0034,
      sunColor: 0xffe8d8,
      sunIntensity: 0.92,
      hemiSky: 0xffeef4,
      hemiGround: 0xaec491,
      seaColor: 0x7dc3d1,
      ambientTint: 0xffffff
    },
    summer: {
      id: 'summer',
      label: '夏之灣',
      sub: '海邊與燈塔',
      tag: 'SUMMER',
      title: '夏｜海邊與燈塔',
      desc: '晴空下的珊瑚沙灘，燈塔守護著南端海角',
      color: '#4da6b8',
      sky: 0xcbe8f3,
      fog: 0xcce8f2,
      fogDensity: 0.0029,
      sunColor: 0xfff1c9,
      sunIntensity: 1.05,
      hemiSky: 0xdff6ff,
      hemiGround: 0xd8c99a,
      seaColor: 0x5ab8cb,
      ambientTint: 0xffffff
    },
    autumn: {
      id: 'autumn',
      label: '秋之坡',
      sub: '芒草與茶園',
      tag: 'AUTUMN',
      title: '秋｜芒草與茶園',
      desc: '金色芒浪輕輕搖曳，層層茶園飄著清香',
      color: '#d89b48',
      sky: 0xf2dfc6,
      fog: 0xf0d9bd,
      fogDensity: 0.0036,
      sunColor: 0xffc88a,
      sunIntensity: 0.96,
      hemiSky: 0xffebd1,
      hemiGround: 0xc2ab77,
      seaColor: 0x67aebe,
      ambientTint: 0xfff4e6
    },
    winter: {
      id: 'winter',
      label: '冬之嶺',
      sub: '雪山與湯屋',
      tag: 'WINTER',
      title: '冬｜雪山與湯屋',
      desc: '細雪落在松林屋簷，露天湯屋冒起暖暖白霧',
      color: '#7ea3c4',
      sky: 0xd4e2ee,
      fog: 0xd5e2ee,
      fogDensity: 0.0040,
      sunColor: 0xdce8f8,
      sunIntensity: 0.86,
      hemiSky: 0xebf4ff,
      hemiGround: 0xaab8c9,
      seaColor: 0x5f9eb5,
      ambientTint: 0xf0f6ff
    }
  };

  // 經典台灣輪廓（x: 西負東正, z: 北負南正）
  const TAIWAN_OUTLINE = [
    [10, -56],   // 東北角三貂角
    [2, -62],    // 富貴角北端
    [-6, -57],   // 淡水河口
    [-12, -46],  // 桃園新竹
    [-19, -30],  // 苗栗
    [-25, -14],  // 台中
    [-29, 4],    // 雲林彰化
    [-27, 22],   // 台南
    [-20, 38],   // 高雄
    [-11, 52],   // 屏東
    [-2, 62],    // 恆春半島南端
    [7, 56],     // 墾丁東側
    [14, 42],    // 台東
    [22, 22],    // 花蓮南
    [27, 2],     // 花蓮北
    [26, -18],   // 蘇澳
    [20, -36],   // 宜蘭灣
    [16, -48]    // 基隆東北
  ];

  // 環島公路（依台灣形狀內縮，開起來很順暢）
  const ROAD_LOOP = [
    [3, -46],
    [-6, -41],
    [-13, -27],
    [-18, -10],
    [-20, 8],
    [-16, 26],
    [-8, 42],
    [0, 48],
    [8, 41],
    [14, 24],
    [18, 4],
    [18, -16],
    [13, -34]
  ];

  // 簡易種子亂數，讓每次打開地形都一樣好看
  function mulberry32(a) {
    return function () {
      let t = (a += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // 產生細微紙纖維材質紋理（BumpMap）
  function createPaperBumpTexture() {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);
    const rng = mulberry32(12345);
    for (let i = 0; i < 4200; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const v = Math.floor(110 + rng() * 38);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 2 + rng() * 3, 1 + rng() * 1.6);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 6);
    return tex;
  }

  // 點是否在多邊形內（Ray casting）
  function pointInPolygon(x, z, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], zi = poly[i][1];
      const xj = poly[j][0], zj = poly[j][1];
      const intersect = (zi > z) !== (zj > z) &&
        x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-9) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  // 內縮多邊形（以質心縮放）
  function scalePoly(poly, sx, sz) {
    return poly.map(([x, z]) => [x * sx, z * sz]);
  }

  // 建立水平紙雕擠出幾何體（XY 平面轉 XZ 平面）
  function createFlatExtrude(poly, depth, bevelSize) {
    const shape = new THREE.Shape();
    poly.forEach(([x, z], i) => {
      // shape 的 y 對應旋轉後的 -z
      if (i === 0) shape.moveTo(x, -z);
      else shape.lineTo(x, -z);
    });
    shape.closePath();

    const geom = new THREE.ExtrudeGeometry(shape, {
      depth: depth,
      bevelEnabled: bevelSize > 0,
      bevelThickness: bevelSize * 0.45,
      bevelSize: bevelSize,
      bevelSegments: 2,
      curveSegments: 8
    });
    // 將 Z 軸高度轉到 Y 軸朝上
    geom.rotateX(-Math.PI / 2);
    return geom;
  }

  // 四區判定：北春、南夏、西秋、東冬
  function getSeasonAt(x, z) {
    if (z < -15) return 'spring';
    if (z > 18) return 'summer';
    return x < 0 ? 'autumn' : 'winter';
  }

  // 建立台灣紙雕小島主函式
  function createIsland(scene) {
    const rng = mulberry32(20261227);
    const paperBump = createPaperBumpTexture();
    const root = new THREE.Group();
    scene.add(root);

    const obstacles = [];
    const swayItems = [];      // 芒草、棕櫚、花草搖曳
    const floatingLanterns = []; // 天燈上升
    const steamPuffs = [];     // 溫泉蒸氣
    const boats = [];          // 海上小船
    // 柔和光影下的四季色票（對比適中、溫潤紙雕質感）
    const GROUND_Y = 1.25;

    // 柔和霧面紙質材料工廠
    function paperMat(color, extra) {
      return new THREE.MeshStandardMaterial(Object.assign({
        color: color,
        flatShading: true,
        roughness: 0.88,
        metalness: 0.02,
        bumpMap: paperBump,
        bumpScale: 0.03
      }, extra || {}));
    }

    function addObstacle(x, z, r) {
      obstacles.push({ x, z, r });
    }

    // ---------- 1. 低多邊形動態海面 ----------
    const seaGeom = new THREE.PlaneGeometry(340, 340, 38, 38);
    seaGeom.rotateX(-Math.PI / 2);
    const seaPos = seaGeom.attributes.position;
    const seaBaseY = new Float32Array(seaPos.count);
    for (let i = 0; i < seaPos.count; i++) {
      const wave = Math.sin(seaPos.getX(i) * 0.14) * Math.cos(seaPos.getZ(i) * 0.14) * 0.25;
      seaBaseY[i] = wave;
      seaPos.setY(i, wave);
    }
    seaGeom.computeVertexNormals();
    const seaMat = new THREE.MeshStandardMaterial({
      color: 0x6ec1d0,
      flatShading: true,
      roughness: 0.42,
      metalness: 0.08,
      transparent: true,
      opacity: 0.94
    });
    const seaMesh = new THREE.Mesh(seaGeom, seaMat);
    seaMesh.position.y = -0.35;
    seaMesh.receiveShadow = true;
    root.add(seaMesh);

    // 白色紙雕海浪底邊
    const foamPoly = scalePoly(TAIWAN_OUTLINE, 1.11, 1.09);
    const foamMesh = new THREE.Mesh(
      createFlatExtrude(foamPoly, 0.22, 0.55),
      paperMat(0xf4f9fb, { roughness: 0.95 })
    );
    foamMesh.position.y = -0.32;
    foamMesh.receiveShadow = true;
    root.add(foamMesh);

    // ---------- 2. 多層台灣紙雕地基 ----------
    const sandPoly = scalePoly(TAIWAN_OUTLINE, 1.045, 1.035);
    const sandMesh = new THREE.Mesh(
      createFlatExtrude(sandPoly, 0.52, 0.35),
      paperMat(0xe5cfa0)
    );
    sandMesh.position.y = -0.05;
    sandMesh.receiveShadow = true;
    sandMesh.castShadow = true;
    root.add(sandMesh);

    // 基底地層（上表面約在 y = 1.08）
    const baseLandMesh = new THREE.Mesh(
      createFlatExtrude(TAIWAN_OUTLINE, 0.52, 0.22),
      paperMat(0xaec48d)
    );
    baseLandMesh.position.y = 0.46;
    baseLandMesh.receiveShadow = true;
    baseLandMesh.castShadow = true;
    root.add(baseLandMesh);

    // 四個季節的剪紙地形片（上表面嚴格控制在 GROUND_Y = 1.25 以下，絕不蓋住道路）
    function makeSeasonPatch(points, color, yOffset) {
      const mesh = new THREE.Mesh(
        createFlatExtrude(points, 0.06, 0.08),
        paperMat(color)
      );
      mesh.position.y = 1.12 + (yOffset || 0);
      mesh.receiveShadow = true;
      root.add(mesh);
    }

    // 春：北側柔和嫩粉綠
    makeSeasonPatch([
      [9, -54], [2, -60], [-5, -55], [-11, -44], [-18, -28],
      [-23, -15], [-4, -13], [11, -14], [24, -17], [19, -35], [15, -46]
    ], 0xb2d190, 0.0);

    // 夏：南側暖陽沙草
    makeSeasonPatch([
      [-26, 17], [-25, 23], [-19, 37], [-10, 50], [-2, 60],
      [6, 54], [13, 40], [21, 22], [22, 16], [5, 19], [-12, 18]
    ], 0xe2cc8c, 0.0);

    // 秋：西側麥金秋草
    makeSeasonPatch([
      [-23, -15], [-24, -12], [-27, 4], [-26, 17],
      [-10, 18], [0, 16], [-1, 0], [0, -14]
    ], 0xd4b672, 0.01);

    // 冬：東側柔和霜雪藍白
    makeSeasonPatch([
      [0, -14], [24, -17], [25, 2], [21, 20], [1, 18], [-1, 2]
    ], 0xd2e0ea, 0.01);

    // 迷你離島點綴（龜山島 / 小琉球 / 綠島）
    function addIslet(x, z, r, h, color) {
      const g = new THREE.Group();
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.85, r * 1.1, 0.65, 7),
        paperMat(0xefe1be)
      );
      base.position.y = 0.02;
      base.receiveShadow = true;
      base.castShadow = true;
      g.add(base);

      const peak = new THREE.Mesh(
        new THREE.ConeGeometry(r * 0.72, h, 6),
        paperMat(color)
      );
      peak.position.y = 0.35 + h * 0.5;
      peak.castShadow = true;
      peak.receiveShadow = true;
      g.add(peak);

      g.position.set(x, 0, z);
      root.add(g);
    }
    addIslet(33, -30, 4.2, 5.2, 0x8fb085); // 龜山島
    addIslet(-28, 49, 3.0, 2.2, 0x9ec08d); // 小琉球
    addIslet(36, 36, 3.2, 3.4, 0x85ab88);  // 綠島

    // ---------- 3. 環島公路與中央十字道路 ----------
    const roadMat = paperMat(0xebe1cc, { roughness: 0.94 });
    const roadEdgeMat = paperMat(0xbcae92, { roughness: 0.96 });

    function buildRibbonRoad(points, width, closed) {
      const vecs = points.map(([x, z]) => new THREE.Vector3(x, GROUND_Y + 0.06, z));
      const curve = new THREE.CatmullRomCurve3(vecs, closed, 'catmullrom', 0.5);
      const segs = closed ? 120 : 48;
      const pts = curve.getPoints(segs);

      const buildStrip = (w, yOff, mat) => {
        const positions = [];
        const indices = [];
        for (let i = 0; i < pts.length; i++) {
          const prev = pts[Math.max(0, i - 1)];
          const next = pts[Math.min(pts.length - 1, i + 1)];
          const tan = new THREE.Vector3().subVectors(next, prev).normalize();
          const right = new THREE.Vector3(-tan.z, 0, tan.x).multiplyScalar(w * 0.5);
          const p = pts[i];
          positions.push(p.x - right.x, p.y + yOff, p.z - right.z);
          positions.push(p.x + right.x, p.y + yOff, p.z + right.z);
          if (i < pts.length - 1) {
            const b = i * 2;
            indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
          }
        }
        const geom = new THREE.BufferGeometry();
        geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geom.setIndex(indices);
        geom.computeVertexNormals();
        const mesh = new THREE.Mesh(geom, mat);
        mesh.receiveShadow = true;
        return mesh;
      };

      root.add(buildStrip(width + 1.15, 0.0, roadEdgeMat));
      root.add(buildStrip(width, 0.045, roadMat));

      // 道路虛線（可愛紙條）
      const dashMat = paperMat(0xffffff, { roughness: 0.9 });
      const dashGeom = new THREE.BoxGeometry(0.28, 0.03, 1.35);
      for (let i = 0; i < pts.length - 2; i += 4) {
        const p = pts[i];
        const n = pts[i + 1];
        const dash = new THREE.Mesh(dashGeom, dashMat);
        dash.position.set(p.x, p.y + 0.085, p.z);
        dash.lookAt(n.x, p.y + 0.085, n.z);
        root.add(dash);
      }
      return curve;
    }

    const loopCurve = buildRibbonRoad(ROAD_LOOP, 5.2, true);
    // 中央南北道路（連接春與夏）
    buildRibbonRoad([[2, -45], [1, -22], [0, 0], [-1, 24], [0, 47]], 4.0, false);
    // 中央東西道路（連接秋與冬）
    buildRibbonRoad([[-19, 2], [-9, 1], [0, 0], [9, 1], [17, 2]], 4.0, false);

    // 起點中心小圓環（紙雕羅盤地標）
    const plaza = new THREE.Mesh(
      new THREE.CylinderGeometry(5.6, 5.9, 0.14, 16),
      paperMat(0xede6d6)
    );
    plaza.position.set(0, GROUND_Y + 0.05, 0);
    plaza.receiveShadow = true;
    root.add(plaza);

    const plazaRing = new THREE.Mesh(
      new THREE.CylinderGeometry(2.1, 2.3, 0.25, 10),
      paperMat(0xc7d2b8)
    );
    plazaRing.position.set(0, GROUND_Y + 0.18, 0);
    plazaRing.receiveShadow = true;
    plazaRing.castShadow = true;
    root.add(plazaRing);

    // 中央小紀念石碑
    const monument = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.95, 0),
      paperMat(0xf4eee1)
    );
    monument.position.set(0, GROUND_Y + 1.5, 0);
    monument.castShadow = true;
    root.add(monument);
    addObstacle(0, 0, 2.0);

    // 判斷是否太靠近道路（避免樹長在馬路上）
    const roadSamples = loopCurve.getPoints(90);
    function isNearRoad(x, z, minDist) {
      for (let i = 0; i < roadSamples.length; i++) {
        const dx = x - roadSamples[i].x;
        const dz = z - roadSamples[i].z;
        if (dx * dx + dz * dz < minDist * minDist) return true;
      }
      // 十字道路
      if (Math.abs(x) < minDist * 0.85 && z > -46 && z < 48) return true;
      if (Math.abs(z - 1) < minDist * 0.85 && x > -20 && x < 18) return true;
      return false;
    }

    // ---------- 4. 春天區：櫻花與天燈 ----------
    const sakuraColors = [0xef8fa9, 0xe87a98, 0xf5adc0, 0xec86a2];
    const trunkMat = paperMat(0x6e4f3e);

    function createSakuraTree(x, z, scale) {
      const g = new THREE.Group();
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22 * scale, 0.36 * scale, 2.3 * scale, 6),
        trunkMat
      );
      trunk.position.y = 1.15 * scale;
      trunk.castShadow = true;
      trunk.receiveShadow = true;
      g.add(trunk);

      const canopyCount = 3;
      for (let i = 0; i < canopyCount; i++) {
        const col = sakuraColors[Math.floor(rng() * sakuraColors.length)];
        const puff = new THREE.Mesh(
          new THREE.DodecahedronGeometry((1.25 - i * 0.16) * scale, 0),
          paperMat(col)
        );
        puff.position.set(
          (i === 0 ? 0 : (rng() - 0.5) * 1.4) * scale,
          (2.5 + i * 0.32) * scale,
          (i === 0 ? 0 : (rng() - 0.5) * 1.4) * scale
        );
        puff.scale.y = 0.78;
        puff.castShadow = true;
        puff.receiveShadow = true;
        g.add(puff);
      }

      g.position.set(x, GROUND_Y, z);
      root.add(g);
      swayItems.push({ obj: g, phase: rng() * Math.PI * 2, amp: 0.025, speed: 1.4 });
    }

    // 春天固定櫻花林佈置（避開道路）
    const springCoords = [
      [-10, -39], [-4, -49], [6, -52], [11, -43], [14, -27], [6, -24],
      [-7, -23], [-15, -35], [-1, -34], [8, -33], [-11, -29], [4, -41],
      [-3, -29], [10, -21], [-12, -20], [2, -55]
    ];
    springCoords.forEach(([x, z]) => {
      if (!isNearRoad(x, z, 3.6)) {
        createSakuraTree(x, z, 0.95 + rng() * 0.45);
      }
    });
    // 補幾棵貼近邊坡的裝飾櫻花
    createSakuraTree(-9, -48, 1.15);
    createSakuraTree(11, -47, 1.05);
    createSakuraTree(1, -55, 1.25);

    // 櫻花小拱門 / 鳥居（北區入口）
    function createArchGate(x, z, rotY, color) {
      const g = new THREE.Group();
      const mat = paperMat(color);
      const pillarGeom = new THREE.BoxGeometry(0.45, 5.2, 0.45);
      const pL = new THREE.Mesh(pillarGeom, mat);
      pL.position.set(-3.2, 2.6, 0);
      pL.castShadow = true;
      const pR = pL.clone();
      pR.position.x = 3.2;
      g.add(pL, pR);

      const topBeam = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.52, 0.72), mat);
      topBeam.position.set(0, 5.2, 0);
      topBeam.castShadow = true;
      g.add(topBeam);

      const subBeam = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.34, 0.4), mat);
      subBeam.position.set(0, 4.1, 0);
      subBeam.castShadow = true;
      g.add(subBeam);

      // 小裝飾牌匾
      const plaque = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.0, 0.25), paperMat(0xfcf6e8));
      plaque.position.set(0, 4.6, 0);
      g.add(plaque);

      g.position.set(x, GROUND_Y, z);
      g.rotation.y = rotY;
      root.add(g);
    }
    createArchGate(1.3, -24, 0, 0xc96055);

    // 天燈產生器（可於遊戲中按 E 多放一盞！）
    const lanternColors = [0xffcf86, 0xffb38a, 0xffe4a8, 0xff9f8e];
    function spawnLantern(x, z, startY, randomPhase) {
      const g = new THREE.Group();
      const col = lanternColors[Math.floor(Math.random() * lanternColors.length)];
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.68, 0.42, 1.15, 6),
        new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 0.78,
          flatShading: true,
          roughness: 0.65
        })
      );
      body.position.y = 0.58;
      g.add(body);

      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.68, 0.28, 6),
        paperMat(0xfff1dc)
      );
      cap.position.y = 1.28;
      g.add(cap);

      const flame = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.18, 0),
        new THREE.MeshBasicMaterial({ color: 0xfff8c4 })
      );
      flame.position.y = 0.08;
      g.add(flame);

      g.position.set(x, startY, z);
      root.add(g);

      floatingLanterns.push({
        mesh: g,
        baseX: x,
        baseZ: z,
        minY: startY,
        maxY: startY + 26 + Math.random() * 14,
        speed: 1.4 + Math.random() * 1.1,
        phase: randomPhase !== undefined ? randomPhase : Math.random() * Math.PI * 2,
        oneShot: false
      });
      return floatingLanterns[floatingLanterns.length - 1];
    }

    // 春區預先升空的 10 盞祈福天燈
    for (let i = 0; i < 10; i++) {
      const lx = -12 + rng() * 24;
      const lz = -50 + rng() * 28;
      const l = spawnLantern(lx, lz, GROUND_Y + 3 + rng() * 22, rng() * Math.PI * 2);
      l.minY = GROUND_Y + 2.5;
    }

    // 平溪小木亭（放天燈小平台）
    const lanternDeck = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6, 2.8, 0.3, 8),
      paperMat(0xb69571)
    );
    lanternDeck.position.set(-7.5, GROUND_Y + 0.15, -33);
    lanternDeck.receiveShadow = true;
    lanternDeck.castShadow = true;
    root.add(lanternDeck);

    // 櫻花花瓣粒子系統
    const petalCount = 120;
    const petalGeom = new THREE.BufferGeometry();
    const petalPos = new Float32Array(petalCount * 3);
    for (let i = 0; i < petalCount; i++) {
      petalPos[i * 3] = -24 + rng() * 48;
      petalPos[i * 3 + 1] = GROUND_Y + 1 + rng() * 18;
      petalPos[i * 3 + 2] = -58 + rng() * 42;
    }
    petalGeom.setAttribute('position', new THREE.BufferAttribute(petalPos, 3));
    const petalMat = new THREE.PointsMaterial({
      color: 0xf49bb4,
      size: 0.48,
      transparent: true,
      opacity: 0.92
    });
    const petals = new THREE.Points(petalGeom, petalMat);
    root.add(petals);

    // ---------- 5. 夏天區：海邊與燈塔 ----------
    // 鵝鑾鼻風格紅白紙雕燈塔（坐落在南端海岸高點）
    const lighthouse = new THREE.Group();
    const lhX = 0.5, lhZ = 56.2;

    const lhBase = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 3.8, 1.3, 8),
      paperMat(0xf5f1e8)
    );
    lhBase.position.y = 0.65;
    lhBase.castShadow = true;
    lhBase.receiveShadow = true;
    lighthouse.add(lhBase);

    const stripeColors = [0xfcfaf4, 0xd86b5e, 0xfcfaf4, 0xd86b5e, 0xfcfaf4];
    let curY = 1.3;
    stripeColors.forEach((col, i) => {
      const rBot = 2.0 - i * 0.16;
      const rTop = 1.84 - i * 0.16;
      const h = 2.15;
      const seg = new THREE.Mesh(
        new THREE.CylinderGeometry(rTop, rBot, h, 8),
        paperMat(col)
      );
      seg.position.y = curY + h * 0.5;
      seg.castShadow = true;
      seg.receiveShadow = true;
      lighthouse.add(seg);
      curY += h;
    });

    // 觀景台欄杆
    const deck = new THREE.Mesh(
      new THREE.CylinderGeometry(1.75, 1.6, 0.35, 8),
      paperMat(0xd86b5e)
    );
    deck.position.y = curY + 0.15;
    deck.castShadow = true;
    lighthouse.add(deck);

    // 燈室
    const lanternGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(1.05, 1.05, 1.65, 8),
      new THREE.MeshStandardMaterial({
        color: 0xfff5c0,
        emissive: 0xffe484,
        emissiveIntensity: 0.9,
        roughness: 0.2
      })
    );
    lanternGlass.position.y = curY + 1.1;
    lighthouse.add(lanternGlass);

    // 紅色尖頂屋帽
    const lhRoof = new THREE.Mesh(
      new THREE.ConeGeometry(1.5, 1.9, 8),
      paperMat(0xc95a4d)
    );
    lhRoof.position.y = curY + 2.8;
    lhRoof.castShadow = true;
    lighthouse.add(lhRoof);

    // 旋轉光束錐體
    const beamPivot = new THREE.Group();
    beamPivot.position.y = curY + 1.1;
    const beamGeom = new THREE.ConeGeometry(5.5, 28, 12, 1, true);
    beamGeom.rotateZ(Math.PI / 2);
    beamGeom.translate(14, 0, 0);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfff4bd,
      transparent: true,
      opacity: 0.17,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const beam1 = new THREE.Mesh(beamGeom, beamMat);
    const beam2 = beam1.clone();
    beam2.rotation.y = Math.PI;
    beamPivot.add(beam1, beam2);
    lighthouse.add(beamPivot);

    lighthouse.position.set(lhX, GROUND_Y, lhZ);
    root.add(lighthouse);
    addObstacle(lhX, lhZ, 3.8);

    // 棕櫚樹
    function createPalmTree(x, z, scale) {
      const g = new THREE.Group();
      const lean = (rng() - 0.5) * 0.25;
      for (let i = 0; i < 4; i++) {
        const seg = new THREE.Mesh(
          new THREE.CylinderGeometry((0.28 - i * 0.04) * scale, (0.34 - i * 0.04) * scale, 1.2 * scale, 6),
          paperMat(0xa57c56)
        );
        seg.position.set(i * lean * 0.9 * scale, (0.6 + i * 1.1) * scale, 0);
        seg.rotation.z = -lean * 0.4;
        seg.castShadow = true;
        g.add(seg);
      }
      const topX = 3.2 * lean * 0.9 * scale;
      const topY = 4.6 * scale;
      const frondMat = paperMat(0x6cae6e);
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const frond = new THREE.Mesh(
          new THREE.BoxGeometry(2.5 * scale, 0.14 * scale, 0.72 * scale),
          frondMat
        );
        frond.position.set(topX + Math.cos(ang) * 1.15 * scale, topY, Math.sin(ang) * 1.15 * scale);
        frond.rotation.y = -ang;
        frond.rotation.z = -0.35;
        frond.castShadow = true;
        g.add(frond);
      }
      g.position.set(x, GROUND_Y, z);
      root.add(g);
      swayItems.push({ obj: g, phase: rng() * Math.PI * 2, amp: 0.032, speed: 1.6 });
    }

    const palmCoords = [
      [-11, 45], [-16, 33], [11, 35], [14, 29], [-12, 26], [8, 49], [-5, 52]
    ];
    palmCoords.forEach(([x, z]) => {
      if (!isNearRoad(x, z, 3.0)) createPalmTree(x, z, 0.9 + rng() * 0.35);
    });
    createPalmTree(-7, 51, 1.05);
    createPalmTree(8.5, 49.5, 0.95);

    // 沙灘遮陽傘與衝浪板
    function createUmbrella(x, z, col1, col2) {
      const g = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.4, 5), paperMat(0x9b7a57));
      pole.position.y = 1.2;
      pole.castShadow = true;
      g.add(pole);
      const top = new THREE.Mesh(new THREE.ConeGeometry(2.0, 0.9, 8), paperMat(col1));
      top.position.y = 2.4;
      top.castShadow = true;
      g.add(top);
      const trim = new THREE.Mesh(new THREE.CylinderGeometry(2.02, 2.02, 0.14, 8), paperMat(col2));
      trim.position.y = 1.98;
      g.add(trim);
      g.position.set(x, GROUND_Y, z);
      g.rotation.z = (rng() - 0.5) * 0.18;
      root.add(g);
    }
    createUmbrella(-12.5, 34, 0xf27d72, 0xfff8ee);
    createUmbrella(-6.5, 31, 0x5ab7c9, 0xfff8ee);
    createUmbrella(9.5, 29, 0xf6c453, 0xfff8ee);

    // 海上紙摺小船
    function createPaperBoat(x, z, color) {
      const g = new THREE.Group();
      const hull = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 0.55, 2.8),
        paperMat(color)
      );
      hull.position.y = 0.28;
      hull.castShadow = true;
      g.add(hull);
      const sail = new THREE.Mesh(
        new THREE.ConeGeometry(1.05, 2.1, 3),
        paperMat(0xfffdf8)
      );
      sail.position.set(0, 1.55, -0.1);
      sail.rotation.y = Math.PI / 2;
      sail.castShadow = true;
      g.add(sail);
      g.position.set(x, -0.05, z);
      root.add(g);
      boats.push({ mesh: g, baseX: x, baseZ: z, phase: rng() * Math.PI * 2 });
    }
    createPaperBoat(-19, 55, 0xe88b76);
    createPaperBoat(18, 52, 0x6cb8c8);
    createPaperBoat(24, 34, 0xf2c566);

    // ---------- 6. 秋天區：芒草與茶園 ----------
    // 層層疊疊的紙雕梯田茶園
    const teaGreenColors = [0x6e9c58, 0x7fab61, 0x5e8b4a, 0x8cb56a];
    const terraceGroup = new THREE.Group();
    terraceGroup.position.set(-10.5, GROUND_Y, 6.5);
    for (let i = 0; i < 4; i++) {
      const rX = 6.2 - i * 1.15;
      const rZ = 4.6 - i * 0.88;
      const layer = new THREE.Mesh(
        new THREE.CylinderGeometry(rX, rX + 0.35, 0.72, 10),
        paperMat(teaGreenColors[i % teaGreenColors.length])
      );
      layer.scale.set(1, 1, rZ / rX);
      layer.position.y = 0.35 + i * 0.65;
      layer.castShadow = true;
      layer.receiveShadow = true;
      terraceGroup.add(layer);
    }
    root.add(terraceGroup);
    addObstacle(-10.5, 6.5, 4.3);

    // 第二座小茶山
    const terrace2 = new THREE.Group();
    terrace2.position.set(-9.5, GROUND_Y, -6.5);
    for (let i = 0; i < 3; i++) {
      const r = 4.8 - i * 1.1;
      const layer = new THREE.Mesh(
        new THREE.CylinderGeometry(r, r + 0.3, 0.65, 9),
        paperMat(teaGreenColors[(i + 1) % teaGreenColors.length])
      );
      layer.position.y = 0.32 + i * 0.58;
      layer.castShadow = true;
      layer.receiveShadow = true;
      terrace2.add(layer);
    }
    root.add(terrace2);
    addObstacle(-9.5, -6.5, 3.2);

    // 秋季木造小茶亭
    function createTeaPavilion(x, z) {
      const g = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.35, 3.6), paperMat(0xbfa481));
      base.position.y = 0.175;
      base.receiveShadow = true;
      g.add(base);

      const postGeom = new THREE.BoxGeometry(0.24, 2.3, 0.24);
      const postMat = paperMat(0x7c593c);
      [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]].forEach(([px, pz]) => {
        const p = new THREE.Mesh(postGeom, postMat);
        p.position.set(px, 1.3, pz);
        p.castShadow = true;
        g.add(p);
      });

      const roof = new THREE.Mesh(new THREE.ConeGeometry(3.35, 1.75, 4), paperMat(0x9a6440));
      roof.position.y = 3.25;
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      g.add(roof);

      const table = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.5, 0.65, 6), paperMat(0x8e6b4a));
      table.position.y = 0.6;
      g.add(table);

      g.position.set(x, GROUND_Y, z);
      root.add(g);
    }
    createTeaPavilion(-5.8, 12.6);

    // 搖曳的金色紙雕芒草叢
    const grassMatLight = paperMat(0xf4ead0, { roughness: 0.95 });
    const grassMatGold = paperMat(0xe5c989, { roughness: 0.95 });
    function createSilverGrass(x, z, scale) {
      const g = new THREE.Group();
      for (let i = 0; i < 3; i++) {
        const blade = new THREE.Mesh(
          new THREE.ConeGeometry(0.24 * scale, (1.8 + rng() * 0.9) * scale, 4),
          i === 0 ? grassMatLight : grassMatGold
        );
        blade.position.set((i - 1) * 0.32 * scale, 0.95 * scale, (rng() - 0.5) * 0.3);
        blade.rotation.z = (i - 1) * 0.14;
        blade.castShadow = true;
        g.add(blade);
      }
      g.position.set(x, GROUND_Y, z);
      root.add(g);
      swayItems.push({ obj: g, phase: rng() * Math.PI * 2, amp: 0.09, speed: 2.1 + rng() * 0.6 });
    }

    for (let i = 0; i < 42; i++) {
      const gx = -26 + rng() * 24;
      const gz = -13 + rng() * 29;
      if (pointInPolygon(gx, gz, scalePoly(TAIWAN_OUTLINE, 0.93, 0.93)) && !isNearRoad(gx, gz, 3.3)) {
        // 避開梯田中心
        const d1 = Math.hypot(gx + 10.5, gz - 6.5);
        const d2 = Math.hypot(gx + 9.5, gz + 6.5);
        if (d1 > 5.8 && d2 > 4.6) {
          createSilverGrass(gx, gz, 0.85 + rng() * 0.5);
        }
      }
    }

    // 幾棵暖橘楓樹點綴秋意
    const mapleColors = [0xdc7847, 0xe89e48, 0xc85c42];
    function createAutumnTree(x, z, scale) {
      const g = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2 * scale, 0.3 * scale, 2.0 * scale, 6), trunkMat);
      trunk.position.y = scale;
      trunk.castShadow = true;
      g.add(trunk);
      const col = mapleColors[Math.floor(rng() * mapleColors.length)];
      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(1.35 * scale, 0), paperMat(col));
      crown.position.y = 2.5 * scale;
      crown.castShadow = true;
      g.add(crown);
      g.position.set(x, GROUND_Y, z);
      root.add(g);
    }
    createAutumnTree(-13.5, 13.8, 1.05);
    createAutumnTree(-14.5, -1.5, 0.95);
    createAutumnTree(-4.2, -10.5, 1.1);

    // ---------- 7. 冬天區：雪山與湯屋 ----------
    // 層疊低多邊形雪山群（放在東側中段，保留環島路通行）
    function createSnowPeak(x, z, radius, height) {
      const g = new THREE.Group();
      const rock = new THREE.Mesh(
        new THREE.ConeGeometry(radius, height, 6),
        paperMat(0x7c8f9f)
      );
      rock.position.y = height * 0.5;
      rock.castShadow = true;
      rock.receiveShadow = true;
      g.add(rock);

      const snow = new THREE.Mesh(
        new THREE.ConeGeometry(radius * 0.56, height * 0.54, 6),
        paperMat(0xf7fbff, { roughness: 0.92 })
      );
      snow.position.y = height * 0.74;
      snow.castShadow = true;
      g.add(snow);

      g.position.set(x, GROUND_Y, z);
      g.rotation.y = rng() * Math.PI;
      root.add(g);
      addObstacle(x, z, radius * 0.78);
    }

    createSnowPeak(9.8, -6.5, 5.4, 12.8);
    createSnowPeak(12.2, -1.2, 3.8, 8.6);
    createSnowPeak(6.2, -9.8, 3.5, 7.6);

    // 積雪松樹
    function createSnowPine(x, z, scale) {
      const g = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * scale, 0.25 * scale, 1.4 * scale, 5), trunkMat);
      trunk.position.y = 0.7 * scale;
      trunk.castShadow = true;
      g.add(trunk);

      for (let i = 0; i < 3; i++) {
        const cone = new THREE.Mesh(
          new THREE.ConeGeometry((1.25 - i * 0.28) * scale, 1.55 * scale, 6),
          paperMat(i === 2 ? 0xeaf4fa : 0x5c7f7c)
        );
        cone.position.y = (1.6 + i * 0.95) * scale;
        cone.castShadow = true;
        g.add(cone);
      }
      g.position.set(x, GROUND_Y, z);
      root.add(g);
    }

    const pineCoords = [
      [2.8, -10.8], [13.6, 13.5], [15.8, 9.2], [5.5, 13.2],
      [23.5, -5.0], [22.8, 8.0], [22.2, -11.5], [3.5, 5.2]
    ];
    pineCoords.forEach(([x, z]) => {
      if (!isNearRoad(x, z, 3.2)) createSnowPine(x, z, 0.95 + rng() * 0.4);
    });

    // 日式／台式木造溫泉湯屋 + 露天風呂
    const onsen = new THREE.Group();
    const ox = 9.2, oz = 8.4;

    // 湯屋主屋
    const houseBody = new THREE.Mesh(new THREE.BoxGeometry(4.8, 2.8, 3.6), paperMat(0x8e6747));
    houseBody.position.set(0, 1.4, -1.0);
    houseBody.castShadow = true;
    houseBody.receiveShadow = true;
    onsen.add(houseBody);

    // 溫暖紙門窗
    const warmWindow = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 1.35, 0.16),
      new THREE.MeshStandardMaterial({
        color: 0xffdf9b,
        emissive: 0xffb85c,
        emissiveIntensity: 0.72,
        roughness: 0.7
      })
    );
    warmWindow.position.set(0, 1.25, 0.82);
    onsen.add(warmWindow);

    // 厚厚積雪屋頂
    const roofBase = new THREE.Mesh(new THREE.ConeGeometry(4.1, 2.0, 4), paperMat(0x5b4636));
    roofBase.position.set(0, 3.55, -1.0);
    roofBase.rotation.y = Math.PI / 4;
    roofBase.scale.set(1.12, 1, 0.9);
    roofBase.castShadow = true;
    onsen.add(roofBase);

    const roofSnow = new THREE.Mesh(new THREE.ConeGeometry(3.85, 1.75, 4), paperMat(0xf8fcff));
    roofSnow.position.set(0, 3.85, -1.0);
    roofSnow.rotation.y = Math.PI / 4;
    roofSnow.scale.set(1.06, 1, 0.84);
    onsen.add(roofSnow);

    // 門前暖橘小燈籠
    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xffbe76,
      emissive: 0xff9a44,
      emissiveIntensity: 0.95
    });
    [-1.7, 1.7].forEach((lx) => {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.28, 7, 7), lampMat);
      lamp.position.set(lx, 2.15, 0.98);
      onsen.add(lamp);
    });

    // 露天溫泉池（青藍發亮水面＋石頭圍邊）
    const pool = new THREE.Mesh(
      new THREE.CylinderGeometry(2.2, 2.2, 0.28, 9),
      new THREE.MeshStandardMaterial({
        color: 0x7fd1de,
        emissive: 0x2c7e8d,
        emissiveIntensity: 0.22,
        flatShading: true,
        roughness: 0.25
      })
    );
    pool.position.set(0, 0.16, 2.45);
    onsen.add(pool);

    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42 + rng() * 0.18, 0), paperMat(0x88949e));
      rock.position.set(Math.cos(ang) * 2.25, 0.28, 2.45 + Math.sin(ang) * 2.25);
      rock.castShadow = true;
      onsen.add(rock);
    }

    onsen.position.set(ox, GROUND_Y, oz);
    root.add(onsen);
    addObstacle(ox, oz - 0.6, 3.6);

    // 溫泉暖暖蒸氣球（緩緩上升變大消失）
    const steamMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.55
    });
    for (let i = 0; i < 12; i++) {
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 0), steamMat.clone());
      puff.position.set(ox + (rng() - 0.5) * 2.4, GROUND_Y + 0.6 + rng() * 4.2, oz + 2.45 + (rng() - 0.5) * 2.0);
      root.add(puff);
      steamPuffs.push({
        mesh: puff,
        baseX: ox + (rng() - 0.5) * 2.1,
        baseZ: oz + 2.45 + (rng() - 0.5) * 1.8,
        speed: 0.9 + rng() * 0.6,
        phase: rng() * 4
      });
    }

    // 冬季飄雪粒子
    const snowCount = 150;
    const snowGeom = new THREE.BufferGeometry();
    const snowPos = new Float32Array(snowCount * 3);
    for (let i = 0; i < snowCount; i++) {
      snowPos[i * 3] = -2 + rng() * 32;
      snowPos[i * 3 + 1] = GROUND_Y + 1 + rng() * 20;
      snowPos[i * 3 + 2] = -18 + rng() * 38;
    }
    snowGeom.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
    const snowMat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.42,
      transparent: true,
      opacity: 0.88
    });
    const snowPoints = new THREE.Points(snowGeom, snowMat);
    root.add(snowPoints);

    // 柔和漂浮雲朵（低多邊形剪紙雲）
    const clouds = [];
    const cloudMat = paperMat(0xffffff, { roughness: 0.98 });
    for (let i = 0; i < 7; i++) {
      const cg = new THREE.Group();
      const puffs = 3 + Math.floor(rng() * 2);
      for (let j = 0; j < puffs; j++) {
        const p = new THREE.Mesh(
          new THREE.IcosahedronGeometry(2.2 + rng() * 1.4, 0),
          cloudMat
        );
        p.position.set((j - 1.2) * 2.3, (rng() - 0.5) * 0.8, (rng() - 0.5) * 1.2);
        p.scale.y = 0.55;
        cg.add(p);
      }
      cg.position.set(-55 + rng() * 110, 24 + rng() * 10, -70 + rng() * 140);
      root.add(cg);
      clouds.push({ mesh: cg, speed: 0.8 + rng() * 0.8 });
    }

    // 邊界檢查：是否仍在小島陸上
    const landCheckPoly = scalePoly(TAIWAN_OUTLINE, 0.96, 0.96);
    function isOnLand(x, z) {
      return pointInPolygon(x, z, landCheckPoly);
    }

    // 動畫更新
    function update(dt, time) {
      // 海浪起伏
      for (let i = 0; i < seaPos.count; i++) {
        const x = seaPos.getX(i);
        const z = seaPos.getZ(i);
        seaPos.setY(i, seaBaseY[i] + Math.sin(time * 1.15 + x * 0.08 + z * 0.06) * 0.22);
      }
      seaPos.needsUpdate = true;

      // 燈塔旋轉光束
      beamPivot.rotation.y = time * 0.72;

      // 天燈緩緩升空
      for (let i = floatingLanterns.length - 1; i >= 0; i--) {
        const l = floatingLanterns[i];
        l.mesh.position.y += l.speed * dt;
        l.mesh.position.x = l.baseX + Math.sin(time * 0.7 + l.phase) * 1.4;
        l.mesh.position.z = l.baseZ + Math.cos(time * 0.6 + l.phase) * 1.1;
        l.mesh.rotation.y = time * 0.4 + l.phase;
        if (l.mesh.position.y > l.maxY) {
          if (l.oneShot) {
            root.remove(l.mesh);
            floatingLanterns.splice(i, 1);
          } else {
            l.mesh.position.y = l.minY;
          }
        }
      }

      // 芒草、棕櫚、櫻花輕輕搖曳
      for (let i = 0; i < swayItems.length; i++) {
        const s = swayItems[i];
        s.obj.rotation.z = Math.sin(time * s.speed + s.phase) * s.amp;
      }

      // 櫻花飄落
      const pp = petalGeom.attributes.position;
      for (let i = 0; i < petalCount; i++) {
        let px = pp.getX(i) + Math.sin(time + i) * 0.03;
        let py = pp.getY(i) - dt * 1.45;
        let pz = pp.getZ(i) + dt * 0.35;
        if (py < GROUND_Y) {
          py = GROUND_Y + 15 + (i % 5);
          px = -22 + ((i * 7.3) % 44);
          pz = -56 + ((i * 11.1) % 38);
        }
        pp.setXYZ(i, px, py, pz);
      }
      pp.needsUpdate = true;

      // 雪花飄落
      const sp = snowGeom.attributes.position;
      for (let i = 0; i < snowCount; i++) {
        let sx = sp.getX(i) + Math.sin(time * 0.9 + i * 0.5) * 0.02;
        let sy = sp.getY(i) - dt * 1.65;
        let sz = sp.getZ(i);
        if (sy < GROUND_Y) {
          sy = GROUND_Y + 18 + (i % 4);
        }
        sp.setXYZ(i, sx, sy, sz);
      }
      sp.needsUpdate = true;

      // 溫泉蒸氣
      for (let i = 0; i < steamPuffs.length; i++) {
        const st = steamPuffs[i];
        const life = ((time * st.speed + st.phase) % 4.0) / 4.0;
        st.mesh.position.set(
          st.baseX + Math.sin(time + st.phase) * 0.35,
          GROUND_Y + 0.4 + life * 4.5,
          st.baseZ + Math.cos(time * 0.8 + st.phase) * 0.25
        );
        const s = 0.65 + life * 1.15;
        st.mesh.scale.setScalar(s);
        st.mesh.material.opacity = (1 - life) * 0.55;
      }

      // 海上小船輕輕起伏
      for (let i = 0; i < boats.length; i++) {
        const b = boats[i];
        b.mesh.position.y = -0.05 + Math.sin(time * 1.4 + b.phase) * 0.14;
        b.mesh.rotation.z = Math.sin(time * 1.1 + b.phase) * 0.08;
      }

      // 雲朵緩慢飄過
      for (let i = 0; i < clouds.length; i++) {
        const c = clouds[i];
        c.mesh.position.x += c.speed * dt;
        if (c.mesh.position.x > 75) c.mesh.position.x = -75;
      }
    }

    // 放飛一盞玩家專屬天燈
    function releasePlayerLantern(x, z) {
      const l = spawnLantern(x, z, GROUND_Y + 2.2, Math.random() * Math.PI * 2);
      l.oneShot = true;
      l.speed = 3.2;
      l.maxY = GROUND_Y + 34;
    }

    return {
      root,
      seaMat,
      GROUND_Y,
      TAIWAN_OUTLINE,
      ROAD_LOOP,
      SEASONS,
      obstacles,
      isOnLand,
      getSeasonAt,
      releasePlayerLantern,
      update
    };
  }

  global.TaiwanIsland = {
    createIsland,
    SEASONS,
    TAIWAN_OUTLINE,
    ROAD_LOOP
  };
})(window);
