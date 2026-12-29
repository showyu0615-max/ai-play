// 3D Taiwanese Mountain Old Street World Builder
window.OldStreetWorld = (function () {
  const T = window.OldStreetTextures;

  // Deterministic pseudo-random helper so layout is consistent
  function seededRandom(seed) {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return function () {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  // Analytical centerline of the winding stone-stepped old street
  function streetX(z) {
    return Math.sin(z * 0.065) * 3.0;
  }

  function streetY(z) {
    // Rises from y=6.0 at z=-22 to y=28.0 at z=32
    const t = Math.max(0, Math.min(1, (z + 22) / 54));
    return 6.0 + t * 22.0 + Math.sin(t * Math.PI * 3) * 0.25;
  }

  // Teahouse focal coordinates (prominent terraced spur on the right of the upper street)
  const TEAHOUSE = {
    x: 14.5,
    z: 16.5,
    y: 21.8,
    orbitRadius: 11.2
  };

  // Sculpted mountain terrain height function
  function getTerrainHeight(x, z) {
    if (z < -28) {
      // Underwater / coastal drop-off
      return Math.max(-4, -0.5 + (z + 28) * 0.15);
    }

    // Base mountain slope rising with z
    const baseSlope = 4.2 + Math.max(0, z + 26) * 0.44;
    // Natural hillside undulation
    const hillNoise =
      Math.sin(x * 0.085) * 1.8 +
      Math.cos(z * 0.075) * 1.2 +
      Math.sin((x + z) * 0.05) * 1.4;

    // Flanking ridges on far left & far right
    const sideRise = Math.pow(Math.max(0, Math.abs(x) - 24) / 25, 1.5) * 10.0;

    let h = baseSlope + hillNoise + sideRise;

    // Carve smooth terraced corridor for the main stone street (kept 1.1m below steps to prevent Z-fighting)
    const dxStreet = Math.abs(x - streetX(z));
    if (z >= -26 && z <= 36 && dxStreet < 7.5) {
      const blend = Math.max(0, 1 - dxStreet / 7.5);
      const smooth = blend * blend * (3 - 2 * blend);
      const targetH = streetY(z) - 1.15;
      h = h * (1 - smooth) + targetH * smooth;
    }

    // Carve/flatten Teahouse spur & surrounding 360-degree orbit clearance zone
    const dxTea = x - TEAHOUSE.x;
    const dzTea = z - TEAHOUSE.z;
    const distTea = Math.sqrt(dxTea * dxTea + dzTea * dzTea);
    if (distTea < 18.5) {
      const blend = Math.max(0, 1 - Math.max(0, distTea - 8.5) / 10.0);
      const smooth = blend * blend * (3 - 2 * blend);
      // Keep the plaza & orbit perimeter well below TEAHOUSE.y so terrain never clips the base
      const targetTeaH = TEAHOUSE.y - 1.1;
      h = h * (1 - smooth) + Math.min(h, targetTeaH) * smooth;
    }

    return h;
  }

  function buildWorld(scene) {
    const rand = seededRandom(20261227);
    const colliders = []; // { box: THREE.Box3, label: string }
    const animatedLanterns = [];
    const mistSprites = [];
    const flickerLights = [];

    function registerCollider(meshOrGroup, label, margin = 0) {
      meshOrGroup.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(meshOrGroup);
      if (margin !== 0) box.expandByScalar(margin);
      colliders.push({ box, label });
    }

    // Shared textures & materials with bump maps for realistic lighting
    const stonePair = T.createStoneTextures(2, 2);
    const roofPair = T.createRoofTextures(4, 3);
    const woodDarkPair = T.createWoodTextures('#3b261b', 2, 2);
    const woodWarmPair = T.createWoodTextures('#573723', 2, 2);
    const winBrightTex = T.createWindowTexture(1.0);
    const winSoftTex = T.createWindowTexture(0.75);
    const glowTex = T.createGlowTexture('rgba(255, 195, 115, 0.85)', 'rgba(255, 85, 35, 0.28)');
    const redGlowTex = T.createGlowTexture('rgba(255, 130, 75, 0.85)', 'rgba(220, 35, 25, 0.30)');
    const mistTex = T.createMistTexture();
    const foliageTex = T.createTreeFoliageTexture();

    const matRoof = new THREE.MeshStandardMaterial({
      map: roofPair.map,
      bumpMap: roofPair.bumpMap,
      bumpScale: 0.08,
      roughness: 0.72,
      metalness: 0.12
    });
    const matStone = new THREE.MeshStandardMaterial({
      map: stonePair.map,
      bumpMap: stonePair.bumpMap,
      bumpScale: 0.1,
      roughness: 0.56,
      metalness: 0.06
    });
    const matWoodDark = new THREE.MeshStandardMaterial({
      map: woodDarkPair.map,
      bumpMap: woodDarkPair.bumpMap,
      bumpScale: 0.05,
      roughness: 0.82
    });
    const matWoodWarm = new THREE.MeshStandardMaterial({
      map: woodWarmPair.map,
      bumpMap: woodWarmPair.bumpMap,
      bumpScale: 0.05,
      roughness: 0.76
    });
    const matRedPillar = new THREE.MeshStandardMaterial({
      color: 0x7c231c,
      roughness: 0.65
    });
    const matWinBright = new THREE.MeshStandardMaterial({
      map: winBrightTex,
      emissive: new THREE.Color(0xff9c40),
      emissiveMap: winBrightTex,
      emissiveIntensity: 1.45,
      roughness: 0.4
    });
    const matWinSoft = new THREE.MeshStandardMaterial({
      map: winSoftTex,
      emissive: new THREE.Color(0xff8430),
      emissiveMap: winSoftTex,
      emissiveIntensity: 1.05,
      roughness: 0.45
    });
    const matLanternRed = new THREE.MeshStandardMaterial({
      color: 0xd92b1e,
      emissive: new THREE.Color(0xff4218),
      emissiveIntensity: 1.85,
      roughness: 0.35
    });
    const matLanternGold = new THREE.MeshStandardMaterial({
      color: 0xf4a836,
      emissive: new THREE.Color(0xff9d2e),
      emissiveIntensity: 1.75,
      roughness: 0.35
    });

    // --------------------------------------------------------
    // 1. LIGHTING & FOG
    // --------------------------------------------------------
    scene.fog = new THREE.FogExp2(0x282136, 0.0082);

    const hemiLight = new THREE.HemisphereLight(0x706399, 0x2c241d, 0.85);
    scene.add(hemiLight);

    // Warm sunset directional light from over the sea (-X, -Z)
    const sunLight = new THREE.DirectionalLight(0xff9e66, 1.35);
    sunLight.position.set(-55, 28, -95);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 220;
    const d = 55;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0008;
    scene.add(sunLight);

    // Cool twilight fill from opposite mountain ridge
    const rimLight = new THREE.DirectionalLight(0x5b6ba8, 0.45);
    rimLight.position.set(45, 50, 65);
    scene.add(rimLight);

    // --------------------------------------------------------
    // 2. TWILIGHT SKY DOME (GLSL SHADER)
    // --------------------------------------------------------
    const skyGeo = new THREE.SphereGeometry(260, 48, 32);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uSunDir: { value: new THREE.Vector3(-0.45, 0.12, -0.88).normalize() }
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        varying vec3 vWorldPos;
        uniform vec3 uSunDir;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash(i);
          float b = hash(i + vec2(1.0, 0.0));
          float c = hash(i + vec2(0.0, 1.0));
          float d = hash(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p *= 2.05;
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y, -0.1, 1.0);

          vec3 zenith = vec3(0.05, 0.07, 0.17);
          vec3 midSky = vec3(0.24, 0.14, 0.28);
          vec3 horizon = vec3(0.76, 0.34, 0.24);
          vec3 lowGlow = vec3(0.98, 0.58, 0.30);

          vec3 col = mix(horizon, midSky, smoothstep(0.0, 0.28, h));
          col = mix(col, zenith, smoothstep(0.24, 0.78, h));

          // Sunset glow toward the sea
          float sunAmt = max(dot(dir, uSunDir), 0.0);
          col += lowGlow * pow(sunAmt, 5.5) * 0.6;
          col += vec3(1.0, 0.84, 0.58) * pow(sunAmt, 32.0) * 0.7;

          // Layered twilight sunset clouds
          if (h > 0.03) {
            vec2 cloudUv = dir.xz / (h + 0.16) * 1.35;
            float c = fbm(cloudUv + vec2(1.2, -0.8));
            float cloudMask = smoothstep(0.46, 0.78, c) * smoothstep(0.03, 0.18, h) * (1.0 - smoothstep(0.45, 0.85, h));
            vec3 cloudCol = mix(vec3(0.18, 0.12, 0.24), vec3(0.96, 0.52, 0.32), pow(sunAmt, 2.2) * 0.85 + 0.15);
            col = mix(col, cloudCol, cloudMask * 0.72);
          }

          // Subtle twilight stars high in the sky
          if (h > 0.30) {
            vec2 starUv = floor(dir.xz / (dir.y + 0.1) * 190.0);
            float s = hash(starUv);
            if (s > 0.9968) {
              col += vec3(0.85, 0.88, 1.0) * smoothstep(0.30, 0.65, h) * 0.55;
            }
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    scene.add(new THREE.Mesh(skyGeo, skyMat));

    // --------------------------------------------------------
    // 3. ANIMATED TWILIGHT SEA (GLSL SHADER)
    // --------------------------------------------------------
    const seaGeo = new THREE.PlaneGeometry(420, 260, 128, 64);
    seaGeo.rotateX(-Math.PI / 2);
    const seaMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: new THREE.Vector3(-0.45, 0.12, -0.88).normalize() },
        uFogColor: { value: new THREE.Color(0x282136) },
        uFogDensity: { value: 0.0082 }
      },
      vertexShader: `
        uniform float uTime;
        varying vec3 vWorldPos;
        varying float vWave;
        void main() {
          vec3 p = position;
          float w = sin(p.x * 0.12 + uTime * 1.1) * 0.18 + cos(p.z * 0.15 + uTime * 0.85) * 0.15;
          p.y += w;
          vWave = w;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        varying vec3 vWorldPos;
        varying float vWave;

        void main() {
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          // Procedural ripple normal
          float nx = sin(vWorldPos.x * 0.45 + uTime * 1.6) * 0.06 + sin(vWorldPos.z * 0.9 - uTime * 1.2) * 0.04;
          float nz = cos(vWorldPos.z * 0.55 + uTime * 1.3) * 0.06;
          vec3 normal = normalize(vec3(nx, 1.0, nz));

          float fresnel = pow(1.0 - max(dot(viewDir, normal), 0.0), 3.0);
          vec3 deepWater = vec3(0.05, 0.08, 0.16);
          vec3 skyReflect = vec3(0.38, 0.24, 0.36);
          vec3 col = mix(deepWater, skyReflect, fresnel * 0.75 + 0.15);

          // Sunset specular path on the water
          vec3 halfVec = normalize(uSunDir + viewDir);
          float spec = pow(max(dot(normal, halfVec), 0.0), 48.0);
          col += vec3(1.0, 0.62, 0.32) * spec * 1.1;

          // Exponential squared fog
          float dist = length(cameraPosition - vWorldPos);
          float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
          col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    const seaMesh = new THREE.Mesh(seaGeo, seaMat);
    seaMesh.position.set(0, 0, -145);
    scene.add(seaMesh);

    // Distant coastal headland / mountain cape silhouettes framing the bay
    function addHeadland(x, y, z, rx, ry, rz) {
      const geo = new THREE.ConeGeometry(rx, ry, 7);
      const mat = new THREE.MeshStandardMaterial({
        color: 0x1a1c28,
        roughness: 0.95
      });
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.scale.set(1, 1, rz / rx);
      scene.add(m);
    }
    addHeadland(-95, 16, -95, 45, 38, 36);
    addHeadland(110, 18, -110, 52, 42, 40);
    addHeadland(-140, 22, -145, 65, 48, 50);

    // --------------------------------------------------------
    // 4. SCULPTED MOUNTAIN TERRAIN
    // --------------------------------------------------------
    const terrW = 140;
    const terrD = 120;
    const terrGeo = new THREE.PlaneGeometry(terrW, terrD, 110, 96);
    terrGeo.rotateX(-Math.PI / 2);
    const posAttr = terrGeo.attributes.position;
    const colors = [];
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vz = posAttr.getZ(i) + 22; // shift so terrain spans z = -38 to +82
      posAttr.setZ(i, vz);
      const vy = getTerrainHeight(vx, vz);
      posAttr.setY(i, vy);

      // Vertex color: mossy dark green-brown slope, darker near rock/steps
      const n = 0.85 + 0.3 * Math.sin(vx * 0.25) * Math.cos(vz * 0.25);
      colors.push(0.11 * n, 0.15 * n, 0.10 * n);
    }
    terrGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    terrGeo.computeVertexNormals();
    const terrMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.95,
      metalness: 0.02
    });
    const terrMesh = new THREE.Mesh(terrGeo, terrMat);
    terrMesh.receiveShadow = true;
    scene.add(terrMesh);

    // --------------------------------------------------------
    // 5. STONE STAIRCASE OLD STREET (石階) + SIDE CURBS
    // --------------------------------------------------------
    const stepGroup = new THREE.Group();
    const stepCount = 104;
    const zStart = -22;
    const zEnd = 31;
    for (let i = 0; i < stepCount; i++) {
      const t = i / stepCount;
      const z = zStart + t * (zEnd - zStart);
      const x = streetX(z);
      const y = streetY(z);
      const nextZ = zStart + ((i + 1) / stepCount) * (zEnd - zStart);
      const yaw = Math.atan2(streetX(nextZ) - x, nextZ - z);

      // Deep stone step block so it embeds cleanly into the lowered corridor
      const stepGeo = new THREE.BoxGeometry(5.8, 1.4, 0.78);
      const step = new THREE.Mesh(stepGeo, matStone);
      step.position.set(x, y - 0.65, z);
      step.rotation.y = yaw;
      step.receiveShadow = true;
      step.castShadow = true;
      stepGroup.add(step);
    }
    scene.add(stepGroup);

    // Mountain foliage (crossed-plane organic tree canopies + wooden trunks)
    const matFoliageCard = new THREE.MeshStandardMaterial({
      map: foliageTex,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
      roughness: 0.88
    });
    const treeGroup = new THREE.Group();
    function addMountainFoliage() {
      for (let i = 0; i < 190; i++) {
        const tx = (rand() - 0.5) * 98;
        const tz = -26 + rand() * 82;
        if (Math.abs(tx - streetX(tz)) < 10.0) continue;
        if (Math.hypot(tx - TEAHOUSE.x, tz - TEAHOUSE.z) < 17.5) continue;

        const ty = getTerrainHeight(tx, tz);
        const rad = 1.4 + rand() * 1.6;
        const p = new THREE.Vector3(tx, ty + rad * 0.45, tz);
        let hitsHouse = false;
        for (let c = 0; c < colliders.length; c++) {
          if (colliders[c].box.clone().expandByScalar(rad + 0.4).containsPoint(p)) {
            hitsHouse = true;
            break;
          }
        }
        if (hitsHouse) continue;

        const bushGroup = new THREE.Group();
        bushGroup.position.set(tx, ty, tz);

        const trunkH = 1.0 + rand() * 0.9;
        const trunk = new THREE.Mesh(
          new THREE.CylinderGeometry(0.12, 0.2, trunkH, 6),
          matWoodDark
        );
        trunk.position.y = trunkH * 0.5;
        bushGroup.add(trunk);

        const cardW = rad * 2.2;
        const cardH = rad * 1.9;
        const cardGeo = new THREE.PlaneGeometry(cardW, cardH);
        const card1 = new THREE.Mesh(cardGeo, matFoliageCard);
        card1.position.y = trunkH + cardH * 0.36;
        card1.rotation.y = rand() * Math.PI;
        const card2 = new THREE.Mesh(cardGeo, matFoliageCard);
        card2.position.y = trunkH + cardH * 0.36;
        card2.rotation.y = card1.rotation.y + Math.PI / 2;
        bushGroup.add(card1, card2);

        treeGroup.add(bushGroup);
      }
      scene.add(treeGroup);
    }

    // Retaining stone wall under the Teahouse spur
    const teaBaseGeo = new THREE.BoxGeometry(11.5, 6.0, 11.5);
    const teaBase = new THREE.Mesh(teaBaseGeo, matStone);
    teaBase.position.set(TEAHOUSE.x, TEAHOUSE.y - 3.0, TEAHOUSE.z);
    teaBase.receiveShadow = true;
    teaBase.castShadow = true;
    scene.add(teaBase);

    // --------------------------------------------------------
    // 6. HELPER: BUILD LAYERED OLD HOUSES (一層一層的老房子)
    // --------------------------------------------------------
    function createOldHouse(opts) {
      const {
        w = 5.2,
        d = 5.4,
        floors = 2,
        floorH = 2.6,
        signText = null,
        hasBalcony = true,
        glowLevel = 1.0
      } = opts;

      const g = new THREE.Group();
      const totalH = floors * floorH;

      // Stone foundation plinth
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 2.2, d + 0.4), matStone);
      plinth.position.y = -1.1;
      plinth.receiveShadow = true;
      plinth.castShadow = true;
      g.add(plinth);

      // Main timber body
      const bodyMat = rand() > 0.45 ? matWoodDark : matWoodWarm;
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, totalH, d), bodyMat);
      body.position.y = totalH / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);

      // Glowing windows on front (+Z local) and sides
      const winMat = glowLevel > 0.85 ? matWinBright : matWinSoft;
      for (let f = 0; f < floors; f++) {
        const wy = f * floorH + floorH * 0.52;
        // Front windows
        const winCount = w > 5.0 ? 2 : 1;
        for (let wi = 0; wi < winCount; wi++) {
          const wx = winCount === 1 ? 0 : (wi === 0 ? -w * 0.24 : w * 0.24);
          const winMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 1.35), winMat);
          winMesh.position.set(wx, wy, d / 2 + 0.03);
          g.add(winMesh);
        }
        // Side window facing street
        const sideWin = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.25), winMat);
        sideWin.position.set(w / 2 + 0.03, wy, 0);
        sideWin.rotation.y = Math.PI / 2;
        g.add(sideWin);

        const sideWinL = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.25), winMat);
        sideWinL.position.set(-w / 2 - 0.03, wy, 0);
        sideWinL.rotation.y = -Math.PI / 2;
        g.add(sideWinL);
      }

      // Optional upper wooden balcony (kept cleanly below 2nd-floor window)
      if (hasBalcony && floors >= 2) {
        const balc = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.16, 0.9), matWoodWarm);
        balc.position.set(0, floorH - 0.15, d / 2 + 0.45);
        g.add(balc);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.52, 0.1), matWoodDark);
        rail.position.set(0, floorH + 0.18, d / 2 + 0.85);
        g.add(rail);
      }

      // Pitched Taiwanese mountain roof + roof ridge beam + ground-floor awning
      const roofH = 1.4;
      const roofGeo = new THREE.ConeGeometry(Math.max(w, d) * 0.8, roofH, 4);
      roofGeo.rotateY(Math.PI / 4);
      const roof = new THREE.Mesh(roofGeo, matRoof);
      roof.scale.set(w / Math.max(w, d) * 1.14, 1, d / Math.max(w, d) * 1.14);
      roof.position.y = totalH + roofH / 2 - 0.05;
      roof.castShadow = true;
      roof.receiveShadow = true;
      g.add(roof);

      // Ground-floor corrugated rain awning over shopfront
      const awning = new THREE.Mesh(new THREE.BoxGeometry(w + 0.25, 0.12, 1.05), matRoof);
      awning.position.set(0, floorH * 0.92, d / 2 + 0.5);
      awning.rotation.x = 0.22;
      awning.castShadow = true;
      g.add(awning);

      // Optional fictional shop sign
      if (signText) {
        const signTex = T.createShopSignTexture(signText, '#25150e', '#f5d48e', true);
        const signMat = new THREE.MeshStandardMaterial({
          map: signTex,
          emissive: new THREE.Color(0xffb454),
          emissiveMap: signTex,
          emissiveIntensity: 0.65,
          roughness: 0.5
        });
        const signMesh = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.7, 0.1), signMat);
        signMesh.position.set(w * 0.42, floorH * 0.95, d / 2 + 0.28);
        g.add(signMesh);
      }

      // Eave lantern hanging cleanly off the corner eave
      const lan = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), matLanternRed);
      lan.scale.set(1, 1.25, 1);
      lan.position.set(-w * 0.44, totalH - 0.35, d / 2 + 0.58);
      g.add(lan);

      return g;
    }

    // --------------------------------------------------------
    // 7. PLACE STREET-SIDE HOUSES (KEEPING CLEAR CORRIDOR!)
    // --------------------------------------------------------
    const fictionalSigns = [
      '山嵐茶屋', '暮色珈琲', '雲海芋圓', '石階菓子',
      '海風陶藝', '老街書坊', '霧山手作', '松風小築',
      '金石茶坊', '山月雜貨', '晚霞餅舖', '翠微雅集'
    ];
    let signIdx = 0;

    // Place houses along left & right of the stone staircase
    // Street corridor half-width = 3.2m. Houses are placed at offset >= 6.4m (center) so inner face >= 3.8m from streetX!
    for (let z = -17; z <= 27; z += 5.5) {
      const sx = streetX(z);
      const sy = streetY(z);

      // Left side house
      const leftDist = 6.6 + rand() * 0.9;
      const lx = sx - leftDist;
      const ly = Math.max(sy - 0.3, getTerrainHeight(lx, z) - 0.4);
      const leftHouse = createOldHouse({
        w: 4.8 + rand() * 1.0,
        d: 4.6 + rand() * 0.8,
        floors: rand() > 0.45 ? 2 : 3,
        signText: fictionalSigns[signIdx++ % fictionalSigns.length],
        glowLevel: 0.8 + rand() * 0.25
      });
      leftHouse.position.set(lx, ly, z);
      leftHouse.rotation.y = Math.PI / 2; // face toward the street
      scene.add(leftHouse);
      registerCollider(leftHouse, `street-left-${z}`, 0.3);

      // Right side house (skip near the Teahouse spur so the 360° orbit has wide clearance!)
      const rx = sx + leftDist;
      const distToTea = Math.hypot(rx - TEAHOUSE.x, z - TEAHOUSE.z);
      if (distToTea > 15.2) {
        const ry = Math.max(sy - 0.3, getTerrainHeight(rx, z) - 0.4);
        const rightHouse = createOldHouse({
          w: 4.8 + rand() * 1.0,
          d: 4.6 + rand() * 0.8,
          floors: rand() > 0.4 ? 2 : 3,
          signText: fictionalSigns[signIdx++ % fictionalSigns.length],
          glowLevel: 0.8 + rand() * 0.25
        });
        rightHouse.position.set(rx, ry, z);
        rightHouse.rotation.y = -Math.PI / 2;
        scene.add(rightHouse);
        registerCollider(rightHouse, `street-right-${z}`, 0.3);
      }
    }

    // Add outer terraced hillside houses (layers on left & right slopes for panoramic richness)
    const outerRows = [
      { xBase: -16.5, zMin: -18, zMax: 34, step: 7.2 },
      { xBase: -26.0, zMin: -12, zMax: 38, step: 8.2 },
      { xBase: 16.5, zMin: -18, zMax: -2, step: 7.2 },
      { xBase: 28.5, zMin: -10, zMax: 36, step: 8.2 }
    ];
    outerRows.forEach((row, rIdx) => {
      for (let z = row.zMin; z <= row.zMax; z += row.step) {
        const hx = row.xBase + (rand() - 0.5) * 2.2;
        const distToTea = Math.hypot(hx - TEAHOUSE.x, z - TEAHOUSE.z);
        if (distToTea < 18.5) continue; // Keep Teahouse orbit zone completely clear!

        const hy = getTerrainHeight(hx, z) - 0.4;
        const h = createOldHouse({
          w: 5.4 + rand() * 1.5,
          d: 5.0 + rand() * 1.2,
          floors: rand() > 0.5 ? 2 : 3,
          signText: rand() > 0.65 ? fictionalSigns[signIdx++ % fictionalSigns.length] : null,
          glowLevel: 0.7 + rand() * 0.3
        });
        h.position.set(hx, hy, z);
        // Face generally toward the sea (-Z) or street
        h.rotation.y = Math.PI + (rand() - 0.5) * 0.5;
        scene.add(h);
        registerCollider(h, `outer-${rIdx}-${z}`, 0.3);
      }
    });

    // --------------------------------------------------------
    // 8. THE ICONIC 3-STORY TEAHOUSE (茶樓亮著暖光)
    // --------------------------------------------------------
    const teaGroup = new THREE.Group();
    teaGroup.position.set(TEAHOUSE.x, TEAHOUSE.y, TEAHOUSE.z);

    const tierSpecs = [
      { w: 8.6, d: 8.6, h: 3.1, y: 0 },
      { w: 7.2, d: 7.2, h: 2.8, y: 3.1 },
      { w: 5.6, d: 5.6, h: 2.5, y: 5.9 }
    ];

    tierSpecs.forEach((tier, idx) => {
      // Main core
      const core = new THREE.Mesh(
        new THREE.BoxGeometry(tier.w - 0.8, tier.h, tier.d - 0.8),
        matWoodDark
      );
      core.position.y = tier.y + tier.h / 2;
      core.castShadow = true;
      core.receiveShadow = true;
      teaGroup.add(core);

      // Glowing shoji/lattice windows on all 4 sides
      const winW = tier.w - 1.6;
      const winH = tier.h * 0.62;
      const wy = tier.y + tier.h * 0.5;
      const offset = (tier.w - 0.8) / 2 + 0.03;

      [0, Math.PI / 2, Math.PI, -Math.PI / 2].forEach((rot) => {
        const wMesh = new THREE.Mesh(new THREE.PlaneGeometry(winW, winH), matWinBright);
        wMesh.position.set(Math.sin(rot) * offset, wy, Math.cos(rot) * offset);
        wMesh.rotation.y = rot;
        teaGroup.add(wMesh);
      });

      // Wrap-around veranda & red wooden pillars
      const veranda = new THREE.Mesh(
        new THREE.BoxGeometry(tier.w + 0.5, 0.2, tier.d + 0.5),
        matWoodWarm
      );
      veranda.position.y = tier.y + 0.1;
      teaGroup.add(veranda);

      const pOff = tier.w / 2;
      [
        [-pOff, -pOff], [pOff, -pOff], [-pOff, pOff], [pOff, pOff],
        [0, -pOff], [0, pOff], [-pOff, 0], [pOff, 0]
      ].forEach(([px, pz]) => {
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, tier.h, 8), matRedPillar);
        pillar.position.set(px, tier.y + tier.h / 2, pz);
        teaGroup.add(pillar);
      });

      // Tiered upturned roof
      const eaveSize = tier.w + 1.8;
      const roofH = idx === 2 ? 2.1 : 1.15;
      const tRoofGeo = new THREE.ConeGeometry(eaveSize * 0.74, roofH, 4);
      tRoofGeo.rotateY(Math.PI / 4);
      const tRoof = new THREE.Mesh(tRoofGeo, matRoof);
      tRoof.position.y = tier.y + tier.h + roofH / 2 - 0.15;
      tRoof.castShadow = true;
      teaGroup.add(tRoof);

      // Hanging lanterns cleanly below the eave rim (never poking through roof!)
      const eaveR = tier.w * 0.47;
      for (let side = 0; side < 4; side++) {
        const ang = (side * Math.PI) / 2;
        for (let k = -1; k <= 1; k++) {
          const lx = Math.sin(ang) * eaveR + Math.cos(ang) * k * (tier.w * 0.26);
          const lz = Math.cos(ang) * eaveR - Math.sin(ang) * k * (tier.w * 0.26);
          const lan = new THREE.Mesh(
            new THREE.SphereGeometry(0.21, 10, 10),
            k === 0 ? matLanternGold : matLanternRed
          );
          lan.scale.set(1, 1.22, 1);
          lan.position.set(lx, tier.y + tier.h - 0.68, lz);
          teaGroup.add(lan);

          // Soft additive halo sprite
          const sp = new THREE.Sprite(
            new THREE.SpriteMaterial({
              map: k === 0 ? glowTex : redGlowTex,
              transparent: true,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
              opacity: 0.55
            })
          );
          sp.scale.set(1.45, 1.45, 1.45);
          sp.position.copy(lan.position);
          teaGroup.add(sp);
        }
      }
    });

    // Teahouse plaque "月見茶樓" mounted cleanly on 2nd-floor balustrade above lower eave
    const teaSignTex = T.createShopSignTexture('月見茶樓', '#2a140d', '#ffd984', false);
    const teaSignMat = new THREE.MeshStandardMaterial({
      map: teaSignTex,
      emissive: new THREE.Color(0xffb84d),
      emissiveMap: teaSignTex,
      emissiveIntensity: 0.85
    });
    const teaSignFront = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.78, 0.12), teaSignMat);
    teaSignFront.position.set(0, 4.65, -3.55);
    teaSignFront.rotation.y = Math.PI;
    teaGroup.add(teaSignFront);

    const teaSignSide = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.78, 0.12), teaSignMat);
    teaSignSide.position.set(-3.55, 4.65, 0);
    teaSignSide.rotation.y = -Math.PI / 2;
    teaGroup.add(teaSignSide);

    // Warm point lights illuminating the Teahouse & plaza
    const teaLight1 = new THREE.PointLight(0xff9b42, 3.2, 28, 1.6);
    teaLight1.position.set(0, 4.2, 0);
    teaGroup.add(teaLight1);
    flickerLights.push({ light: teaLight1, base: 3.2, phase: 0.7 });

    const teaLight2 = new THREE.PointLight(0xff8438, 2.2, 22, 1.5);
    teaLight2.position.set(-5.2, 2.5, -4.2);
    teaGroup.add(teaLight2);

    scene.add(teaGroup);
    registerCollider(teaGroup, 'teahouse', 0.5);
    addMountainFoliage();

    // --------------------------------------------------------
    // 9. OVERHEAD RED LANTERN STRINGS ALONG THE STONE STEPS
    // --------------------------------------------------------
    // Drone flies at streetY(z) + 2.25m. Lanterns hang at streetY(z) + 4.85m (well above camera!)
    for (let z = -15.5; z <= 10.5; z += 3.7) {
      const sx = streetX(z);
      const sy = streetY(z);
      const stringY = sy + 4.95;

      // Thin wire across the alley
      const wireGeo = new THREE.CylinderGeometry(0.015, 0.015, 7.2, 4);
      wireGeo.rotateZ(Math.PI / 2);
      const wire = new THREE.Mesh(wireGeo, new THREE.MeshBasicMaterial({ color: 0x1a1515 }));
      wire.position.set(sx, stringY, z);
      scene.add(wire);

      // 5 swaying red lanterns per string
      for (let k = -2; k <= 2; k++) {
        const lx = sx + k * 1.25;
        const sag = (1 - (k * k) / 4) * -0.35; // gentle catenary sag
        const ly = stringY + sag - 0.25;

        const lanGroup = new THREE.Group();
        lanGroup.position.set(lx, ly, z);

        const lanMesh = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), matLanternRed);
        lanMesh.scale.set(1, 1.28, 1);
        lanGroup.add(lanMesh);

        // Top & bottom gold caps
        const capGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.06, 8);
        const capMat = new THREE.MeshBasicMaterial({ color: 0xd4a44a });
        const topCap = new THREE.Mesh(capGeo, capMat);
        topCap.position.y = 0.28;
        const botCap = new THREE.Mesh(capGeo, capMat);
        botCap.position.y = -0.28;
        lanGroup.add(topCap, botCap);

        // Warm additive halo
        const halo = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: redGlowTex,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            opacity: 0.62
          })
        );
        halo.scale.set(1.75, 1.75, 1.75);
        lanGroup.add(halo);

        scene.add(lanGroup);
        animatedLanterns.push({
          group: lanGroup,
          baseRotZ: 0,
          phase: z * 0.6 + k * 0.9
        });
      }

      // Add a warm street point light every other string
      if (Math.abs(Math.round(z)) % 2 === 1) {
        const sLight = new THREE.PointLight(0xff6b35, 1.6, 13, 1.6);
        sLight.position.set(sx, sy + 3.8, z);
        scene.add(sLight);
        flickerLights.push({ light: sLight, base: 1.6, phase: z });
      }
    }

    // --------------------------------------------------------
    // 10. COASTAL TWILIGHT MIST LAYERS (薄霧)
    // --------------------------------------------------------
    for (let i = 0; i < 42; i++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: mistTex,
          transparent: true,
          depthWrite: false,
          opacity: 0.22 + rand() * 0.18
        })
      );
      const mx = (rand() - 0.5) * 110;
      const mz = -75 + rand() * 75;
      const my = Math.max(2.5, getTerrainHeight(mx, mz) + 1.5 + rand() * 5.0);
      const sc = 16 + rand() * 20;
      sp.position.set(mx, my, mz);
      sp.scale.set(sc, sc * 0.45, 1);
      scene.add(sp);
      mistSprites.push({
        sprite: sp,
        baseX: mx,
        speed: 0.25 + rand() * 0.35,
        phase: rand() * Math.PI * 2
      });
    }

    // Update hook for subtle wind, water shimmer, lantern sway & drifting mist
    function update(elapsedSec) {
      seaMat.uniforms.uTime.value = elapsedSec;

      for (let i = 0; i < animatedLanterns.length; i++) {
        const item = animatedLanterns[i];
        item.group.rotation.z = Math.sin(elapsedSec * 1.4 + item.phase) * 0.065;
        item.group.rotation.x = Math.cos(elapsedSec * 1.1 + item.phase) * 0.04;
      }

      for (let i = 0; i < mistSprites.length; i++) {
        const m = mistSprites[i];
        m.sprite.position.x = m.baseX + Math.sin(elapsedSec * 0.18 * m.speed + m.phase) * 6.0;
      }

      for (let i = 0; i < flickerLights.length; i++) {
        const fl = flickerLights[i];
        fl.light.intensity = fl.base + Math.sin(elapsedSec * 5.2 + fl.phase) * 0.12;
      }
    }

    return {
      streetX,
      streetY,
      getTerrainHeight,
      TEAHOUSE,
      colliders,
      update
    };
  }

  return { buildWorld };
})();
