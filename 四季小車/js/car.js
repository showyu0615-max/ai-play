/* 紙雕低多邊形小車建構模組 */
(function (global) {
  'use strict';

  function createPaperCar() {
    const root = new THREE.Group();
    const bodyTilt = new THREE.Group();
    root.add(bodyTilt);

    function mat(color, extra) {
      return new THREE.MeshStandardMaterial(Object.assign({
        color: color,
        flatShading: true,
        roughness: 0.78,
        metalness: 0.05
      }, extra || {}));
    }

    // 車身下層（溫潤珊瑚紅）
    const chassis = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.85, 3.65),
      mat(0xe07b67)
    );
    chassis.position.y = 0.78;
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    bodyTilt.add(chassis);

    // 奶油白側邊飾條
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(2.16, 0.16, 3.3),
      mat(0xfaf4e8)
    );
    trim.position.y = 0.62;
    bodyTilt.add(trim);

    // 車頂座艙（奶白色可愛圓潤麵包車造型）
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.86, 0.88, 2.2),
      mat(0xfaf4e8)
    );
    cabin.position.set(0, 1.56, -0.18);
    cabin.castShadow = true;
    cabin.receiveShadow = true;
    bodyTilt.add(cabin);

    // 車窗（柔和藍灰色）
    const glassMat = mat(0x789eb2, { roughness: 0.35, metalness: 0.18 });
    const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.56, 0.1), glassMat);
    frontGlass.position.set(0, 1.58, 0.92);
    bodyTilt.add(frontGlass);

    const backGlass = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.52, 0.1), glassMat);
    backGlass.position.set(0, 1.58, -1.28);
    bodyTilt.add(backGlass);

    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.48, 1.72), glassMat);
    sideGlass.position.set(0, 1.58, -0.18);
    bodyTilt.add(sideGlass);

    // 車頂小行李箱（增加可愛旅行感）
    const rack = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 0.12, 1.1),
      mat(0x9b7959)
    );
    rack.position.set(0, 2.06, -0.35);
    rack.castShadow = true;
    bodyTilt.add(rack);

    const suitcase = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.36, 0.72),
      mat(0xe7b95c)
    );
    suitcase.position.set(0, 2.28, -0.38);
    suitcase.castShadow = true;
    bodyTilt.add(suitcase);

    // 車尾小三角旗（隨速度擺動）
    const flagPole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 1.35, 5),
      mat(0x6f5a49)
    );
    flagPole.position.set(0.75, 1.7, -1.68);
    bodyTilt.add(flagPole);

    const flag = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 0.7, 3),
      mat(0x5ab7c9)
    );
    flag.position.set(0.75, 2.22, -1.96);
    flag.rotation.x = -Math.PI / 2;
    flag.rotation.z = Math.PI / 2;
    bodyTilt.add(flag);

    // 保險桿
    const bumperMat = mat(0xede6d6);
    const fBumper = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.24, 0.3), bumperMat);
    fBumper.position.set(0, 0.45, 1.85);
    fBumper.castShadow = true;
    const rBumper = fBumper.clone();
    rBumper.position.z = -1.85;
    bodyTilt.add(fBumper, rBumper);

    // 圓圓可愛車頭燈
    const headLightMat = new THREE.MeshStandardMaterial({
      color: 0xfff8cf,
      emissive: 0xffe896,
      emissiveIntensity: 0.7
    });
    const hlGeom = new THREE.CylinderGeometry(0.22, 0.22, 0.14, 8);
    hlGeom.rotateX(Math.PI / 2);
    const hlL = new THREE.Mesh(hlGeom, headLightMat);
    hlL.position.set(-0.66, 0.85, 1.82);
    const hlR = hlL.clone();
    hlR.position.x = 0.66;
    bodyTilt.add(hlL, hlR);

    // 尾燈
    const tailMat = new THREE.MeshStandardMaterial({
      color: 0xe35d52,
      emissive: 0xc23e35,
      emissiveIntensity: 0.45
    });
    const tlGeom = new THREE.BoxGeometry(0.36, 0.18, 0.12);
    const tlL = new THREE.Mesh(tlGeom, tailMat);
    tlL.position.set(-0.68, 0.86, -1.82);
    const tlR = tlL.clone();
    tlR.position.x = 0.68;
    bodyTilt.add(tlL, tlR);

    // 四個低多邊形車輪
    const tireGeom = new THREE.CylinderGeometry(0.46, 0.46, 0.36, 10);
    tireGeom.rotateZ(Math.PI / 2);
    const tireMat = mat(0x4a4642, { roughness: 0.95 });
    const hubGeom = new THREE.CylinderGeometry(0.22, 0.22, 0.39, 6);
    hubGeom.rotateZ(Math.PI / 2);
    const hubMat = mat(0xf5efe2);

    const wheels = [];
    const frontPivots = [];
    const wheelCoords = [
      [-1.08, 0.46, 1.12, true],
      [1.08, 0.46, 1.12, true],
      [-1.08, 0.46, -1.12, false],
      [1.08, 0.46, -1.12, false]
    ];

    wheelCoords.forEach(([x, y, z, isFront]) => {
      const pivot = new THREE.Group();
      pivot.position.set(x, y, z);
      const wheel = new THREE.Mesh(tireGeom, tireMat);
      wheel.castShadow = true;
      const hub = new THREE.Mesh(hubGeom, hubMat);
      wheel.add(hub);
      pivot.add(wheel);
      root.add(pivot);
      wheels.push(wheel);
      if (isFront) frontPivots.push(pivot);
    });

    // 更新車輪旋轉、前輪轉向與車身微幅避震彈跳
    function updateVisual(speed, steerAngle, time, dt) {
      const spin = speed * dt * 2.1;
      for (let i = 0; i < wheels.length; i++) {
        wheels[i].rotation.x += spin;
      }
      for (let i = 0; i < frontPivots.length; i++) {
        frontPivots[i].rotation.y = steerAngle * 0.48;
      }
      // 行駛中的可愛輕微晃動
      const bounce = Math.abs(speed) > 0.5 ? Math.sin(time * 16) * 0.032 : Math.sin(time * 3) * 0.012;
      bodyTilt.position.y = bounce;
      bodyTilt.rotation.z = THREE.MathUtils.lerp(bodyTilt.rotation.z, -steerAngle * Math.min(Math.abs(speed) / 22, 1) * 0.075, 0.16);
      bodyTilt.rotation.x = THREE.MathUtils.lerp(bodyTilt.rotation.x, -speed * 0.0022, 0.12);
      flag.rotation.y = Math.sin(time * (4 + Math.abs(speed) * 0.8)) * 0.25;
    }

    return {
      root,
      updateVisual
    };
  }

  global.PaperCar = {
    createPaperCar
  };
})(window);
