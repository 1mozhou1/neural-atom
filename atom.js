/* ============================================================
   atom.js · 全息探索视觉主角
   createAtom() —— 单一测地线球面笼（从头到尾就这一颗球）
   骨架 = 细分二十面体球面笼（戴森球式）：162 颗半透明青蓝电子
   （三层软光粒子：能量核 + 双层晕 + 羽化电子云 + 内部呼吸）
   由半透明细管连接（手写合并圆柱），无中心核心 → 空心衣壳
   缩放 = 倍率：收拢远看是颗粒球，放大走进同球看清衣壳（病毒电镜观感）
   + setReveal(t) 揭示接口（渐亮揭示）
   星尘背景 + ?atom 独立演示（滚轮驱动 reveal，供打磨）
   ============================================================ */
(function () {
  console.log('[atom] v15 · 背景参考作品集：双雾团 + 星尘上飘（删极光，光尘留）'); // 版本号（确认缓存刷新）
  var isDemo = new URLSearchParams(location.search).has('atom');

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function easeInOut(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }

  /* ---------- 大辉光贴图（halo / backGlow / flow 等柔光） ---------- */
  function makeGlowTexture() {
    var c = document.createElement('canvas');
    c.width = c.height = 128;
    var ctx = c.getContext('2d');
    var g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.3, 'rgba(226,242,255,0.55)');
    g.addColorStop(1, 'rgba(200,232,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }
  var GLOW = makeGlowTexture();

  /* ---------- 电子贴图：白核 → 青蓝 → 羽化软边（Points 软光粒子核心） ---------- */
  function makeElectronTexture() {
    var c = document.createElement('canvas');
    c.width = c.height = 128;
    var ctx = c.getContext('2d');
    var g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');        // 白核
    g.addColorStop(0.09, 'rgba(214,244,255,0.95)');  // 青白
    g.addColorStop(0.22, 'rgba(140,210,245,0.55)');  // 内晕
    g.addColorStop(0.45, 'rgba(120,200,235,0.22)');  // 外晕
    g.addColorStop(0.75, 'rgba(110,195,230,0.06)');  // 羽化边
    g.addColorStop(1, 'rgba(110,195,230,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }
  var ELEC = makeElectronTexture();

  /* ---------- 电子特效贴图：十字星芒 STAR + 能量涟漪环 RING ---------- */
  function makeStarTexture() {
    var c = document.createElement('canvas');
    c.width = c.height = 128;
    var ctx = c.getContext('2d');
    // 软发光核
    var g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.1, 'rgba(214,244,255,0.85)');
    g.addColorStop(0.3, 'rgba(140,210,245,0.28)');
    g.addColorStop(0.7, 'rgba(110,195,230,0.05)');
    g.addColorStop(1, 'rgba(110,195,230,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    // 8 道星芒尖刺：细长三角沿 8 方向，中心亮向尖端透明
    for (var i = 0; i < 8; i++) {
      ctx.save();
      ctx.translate(64, 64);
      ctx.rotate((i / 8) * Math.PI * 2);
      var lg = ctx.createLinearGradient(0, 0, 72, 0);
      lg.addColorStop(0, 'rgba(255,255,255,0.8)');
      lg.addColorStop(0.3, 'rgba(214,244,255,0.4)');
      lg.addColorStop(0.7, 'rgba(160,225,255,0.12)');
      lg.addColorStop(1, 'rgba(160,225,255,0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.moveTo(1.5, -4);
      ctx.lineTo(72, 0);
      ctx.lineTo(1.5, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    return new THREE.CanvasTexture(c);
  }
  function makeRingTexture() {
    var c = document.createElement('canvas');
    c.width = c.height = 128;
    var ctx = c.getContext('2d');
    var g = ctx.createRadialGradient(64, 64, 30, 64, 64, 64);
    g.addColorStop(0, 'rgba(190,238,255,0)');
    g.addColorStop(0.5, 'rgba(190,238,255,0)');
    g.addColorStop(0.62, 'rgba(235,249,255,0.95)');
    g.addColorStop(0.7, 'rgba(180,228,253,0.4)');
    g.addColorStop(1, 'rgba(180,228,253,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }
  var STAR = makeStarTexture();
  var RING = makeRingTexture();

  /* ---------- 星尘背景（参考作品集：深蓝黑底上缓慢上飘的蓝白星点，带左右摆动） ----------
     3D 球壳分布（相机推进有纵深），粒子缓慢上升 + 正弦 sway，越出顶部回绕底部循环 */
  function createStarfield(scene, count) {
    count = count || 90;
    var geo = new THREE.BufferGeometry();
    var pos = new Float32Array(count * 3);
    var col = new Float32Array(count * 3);
    var RNG = 60, RNG_TOP = 400;
    var parts = [];
    for (var i = 0; i < count; i++) {
      var r = RNG + Math.random() * (RNG_TOP - RNG);
      var th = Math.random() * Math.PI * 2;
      var ph = Math.acos(2 * Math.random() - 1);
      var x = r * Math.sin(ph) * Math.cos(th);
      var y = r * Math.sin(ph) * Math.sin(th);
      var z = r * Math.cos(ph);
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
      parts.push({
        bx: x, by: y, bz: z,
        spd: (Math.random() * 0.35 + 0.1) * 28,          // 上飘速度（scale 到 3D 尺度，缓慢）
        sway: Math.random() * Math.PI * 2,
        swaySpd: (Math.random() * 0.4 + 0.1) * 0.02,      // 左右摆动角速度
        swayAmp: 3 + Math.random() * 10                   // 摆动幅度
      });
      // 作品集配色：白 / 蓝紫，8% 淡粉点缀（不做爱心形状，保持全息探索风）
      var hue = Math.random();
      if (hue < 0.72) { col[i * 3] = 0.85 + Math.random() * 0.15; col[i * 3 + 1] = 0.9 + Math.random() * 0.1; col[i * 3 + 2] = 1; }        // 白
      else if (hue < 0.92) { col[i * 3] = 0.45 + Math.random() * 0.15; col[i * 3 + 1] = 0.55 + Math.random() * 0.15; col[i * 3 + 2] = 1; } // 蓝紫
      else { col[i * 3] = 1; col[i * 3 + 1] = 0.65 + Math.random() * 0.2; col[i * 3 + 2] = 0.85 + Math.random() * 0.15; }                  // 淡粉点缀
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    var mat = new THREE.PointsMaterial({
      size: 1.6, vertexColors: true, transparent: true, opacity: 0.85,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    var pts = new THREE.Points(geo, mat);
    scene.add(pts);
    // 上飘循环：独立 rAF，缓慢上升 + sway，越顶回绕（与作品集背景星点同动法）
    var last = performance.now();
    var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduced) {
      (function drift() {
        requestAnimationFrame(drift);
        var now = performance.now();
        var dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        for (var i2 = 0; i2 < count; i2++) {
          var p = parts[i2];
          p.by += p.spd * dt;
          p.sway += p.swaySpd;
          if (p.by > RNG_TOP) { p.by = -RNG_TOP; p.bx = (Math.random() * 2 - 1) * RNG_TOP; } // 越顶回到底部
          pos[i2 * 3] = p.bx + Math.sin(p.sway) * p.swayAmp;
          pos[i2 * 3 + 1] = p.by;
          pos[i2 * 3 + 2] = p.bz;
        }
        geo.attributes.position.needsUpdate = true;
      })();
    }
    return pts;
  }

  /* ============================================================
     测地线球面晶格：细分二十面体 → 球面上的节点 + 连接杆
     （戴森球式"球棍链接成的球面"）
     ============================================================ */
  function geodesicEdges(radius, detail) {
    var geo = new THREE.IcosahedronGeometry(radius, detail);
    var pos = geo.attributes.position.array;
    // PolyhedronGeometry 是非索引的：每 9 个 float 一个三角形
    var key = function (x, y, z) {
      return (x < 0 ? 'n' : 'p') + Math.round(Math.abs(x) * 1000) + ',' +
             (y < 0 ? 'n' : 'p') + Math.round(Math.abs(y) * 1000) + ',' +
             (z < 0 ? 'n' : 'p') + Math.round(Math.abs(z) * 1000);
    };
    var vmap = {}, verts = [], tris = [];
    for (var i = 0; i < pos.length; i += 3) {
      var k = key(pos[i], pos[i + 1], pos[i + 2]);
      var v;
      if (k in vmap) v = vmap[k];
      else { v = verts.length; vmap[k] = v; verts.push([pos[i], pos[i + 1], pos[i + 2]]); }
      tris.push(v);
    }
    // 去重边
    var eset = {};
    for (var t = 0; t < tris.length; t += 3) {
      var tri = [tris[t], tris[t + 1], tris[t + 2]];
      for (var q = 0; q < 3; q++) {
        var a = tri[q], b = tri[(q + 1) % 3];
        eset[a < b ? a + ',' + b : b + ',' + a] = true;
      }
    }
    var edges = [];
    for (var ek in eset) {
      var p = ek.split(',');
      edges.push([+p[0], +p[1]]);
    }
    return { verts: verts, edges: edges };
  }

  /* ============================================================
     半透明细管：把每根连接杆做成"细圆柱管"（玻璃导管质感）
     手写顶点合并成一个 BufferGeometry（纯 UMD，不引 jsm）→ 1 draw call
     ============================================================ */
  function buildTubeGeometry(verts, edges, radius, seg) {
    seg = seg || 6;
    // 手写"6 段开口圆柱"模板（seg*6 个独立三角顶点）——不依赖 CylinderGeometry 内部布局：
    // r147 UMD 的 CylinderGeometry.toNonIndexed() 不展开共享环顶点（只返回 7*2=14 个），
    // 直接用它合并会让每根管画不出完整圆柱（细管有的有、有的无）。
    // 每段两个三角形：上0/上1/下0、下0/上1/下1（y=±0.5，openEnded 无盖 = 更"管"）
    // 顶点同时生成法线（径向方向）——MeshPhongMaterial 水晶硬管需要 normal
    var vCount = seg * 6;
    var cpos = new Float32Array(vCount * 3);
    var cnor = new Float32Array(vCount * 3);
    var ci = 0;
    for (var s = 0; s < seg; s++) {
      var a0 = (s / seg) * Math.PI * 2, a1 = ((s + 1) / seg) * Math.PI * 2;
      var x0 = Math.cos(a0), z0 = Math.sin(a0);
      var x1 = Math.cos(a1), z1 = Math.sin(a1);
      var ring = [
        [x0 * radius,  0.5, z0 * radius, x0, 0, z0],
        [x1 * radius,  0.5, z1 * radius, x1, 0, z1],
        [x0 * radius, -0.5, z0 * radius, x0, 0, z0],
        [x0 * radius, -0.5, z0 * radius, x0, 0, z0],
        [x1 * radius,  0.5, z1 * radius, x1, 0, z1],
        [x1 * radius, -0.5, z1 * radius, x1, 0, z1]
      ];
      for (var i = 0; i < 6; i++) {
        cpos[ci] = ring[i][0]; cnor[ci] = ring[i][3]; ci++;
        cpos[ci] = ring[i][1]; cnor[ci] = ring[i][4]; ci++;
        cpos[ci] = ring[i][2]; cnor[ci] = ring[i][5]; ci++;
      }
    }

    var pos = new Float32Array(vCount * edges.length * 3);
    var nor = new Float32Array(vCount * edges.length * 3);
    var yAxis = new THREE.Vector3(0, 1, 0);
    var dir = new THREE.Vector3(), mid = new THREE.Vector3();
    var q = new THREE.Quaternion(), sc = new THREE.Vector3(), m = new THREE.Matrix4();

    var written = 0;
    for (var e = 0; e < edges.length; e++) {
      var a = verts[edges[e][0]], b = verts[edges[e][1]];
      dir.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      var len = dir.length();
      if (len < 1e-6) continue; // 防御退化边（正常测地线边不触发）
      dir.multiplyScalar(1 / len);
      q.setFromUnitVectors(yAxis, dir);
      sc.set(1, len, 1);
      mid.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
      m.compose(mid, q, sc);
      // 逐顶点应用矩阵（预烘焙，合并后无需再变换）；法线只用旋转部分（忽略平移与 y 缩放，法线 y 分量恒 0）
      var base = written * vCount;
      for (var v = 0; v < vCount; v++) {
        var ix = base + v, vx = cpos[v * 3], vy = cpos[v * 3 + 1], vz = cpos[v * 3 + 2];
        var nx = cnor[v * 3], ny = cnor[v * 3 + 1], nz = cnor[v * 3 + 2];
        pos[ix * 3]     = m.elements[0] * vx + m.elements[4] * vy + m.elements[8]  * vz + m.elements[12];
        pos[ix * 3 + 1] = m.elements[1] * vx + m.elements[5] * vy + m.elements[9]  * vz + m.elements[13];
        pos[ix * 3 + 2] = m.elements[2] * vx + m.elements[6] * vy + m.elements[10] * vz + m.elements[14];
        nor[ix * 3]     = m.elements[0] * nx + m.elements[4] * ny + m.elements[8]  * nz;
        nor[ix * 3 + 1] = m.elements[1] * nx + m.elements[5] * ny + m.elements[9]  * nz;
        nor[ix * 3 + 2] = m.elements[2] * nx + m.elements[6] * ny + m.elements[10] * nz;
      }
      written++;
    }
    // 截断掉退化边未写入的尾部（全 0 顶点会退化成原点碎片）
    var n3 = written * vCount * 3;
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos.subarray(0, n3)), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor.subarray(0, n3)), 3));
    // 存烘焙后的原始顶点 + 基准半径，供 updateTubeRadius 做"放大时管变细"
    geo.userData.basePos = new Float32Array(pos.subarray(0, n3));
    geo.userData.baseRad = radius;
    return geo;
  }

  /* 放大时把细管变细：每个顶点沿法线（径向）朝管轴心收缩。
     factor=1 原粗细；factor→0.35 明显变细；与淡出曲线同步 → "变细变淡最后消失" */
  function updateTubeRadius(geo, factor) {
    if (!geo || !geo.userData.basePos) return;
    if (Math.abs(factor - geo.userData.lastFactor) < 0.01) return; // 变化不大跳过，省每帧重传顶点
    geo.userData.lastFactor = factor;
    var pos = geo.attributes.position.array;
    var nor = geo.attributes.normal.array;
    var base = geo.userData.basePos;
    var disp = geo.userData.baseRad * (factor - 1);
    for (var i = 0, n = pos.length; i < n; i++) pos[i] = base[i] + nor[i] * disp;
    geo.attributes.position.needsUpdate = true;
  }

  /* ============================================================
     球面笼：三层软光电子（能量核/内晕/外云）+ 半透明细管
     三层共享同一顶点 BufferGeometry，全部 Additive 合并绘制
     ============================================================ */
  function createCageLayer(parent, radius, detail, config) {
    var g = geodesicEdges(radius, detail);
    var group = new THREE.Group();

    // 电子顶点（球面上的 162 个位置，三层共享）
    var pgeo = new THREE.BufferGeometry();
    var p = new Float32Array(g.verts.length * 3);
    for (var i = 0; i < g.verts.length; i++) {
      p[i * 3] = g.verts[i][0]; p[i * 3 + 1] = g.verts[i][1]; p[i * 3 + 2] = g.verts[i][2];
    }
    pgeo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    // 量子微抖数据：基准位置 + 球面切平面两个正交方向 + 随机相位（update 里每颗粒子错相漂移）
    var _t1 = new Float32Array(g.verts.length * 3), _t2 = new Float32Array(g.verts.length * 3), _ph = new Float32Array(g.verts.length);
    var _up = new THREE.Vector3(0, 1, 0);
    for (var _vi = 0; _vi < g.verts.length; _vi++) {
      var _pv = new THREE.Vector3(g.verts[_vi][0], g.verts[_vi][1], g.verts[_vi][2]);
      var _t1v = new THREE.Vector3().crossVectors(_pv, _up);
      if (_t1v.lengthSq() < 1e-6) _t1v.set(1, 0, 0); // 极轴点兜底
      _t1v.normalize();
      var _t2v = new THREE.Vector3().crossVectors(_pv, _t1v).normalize();
      _t1[_vi * 3] = _t1v.x; _t1[_vi * 3 + 1] = _t1v.y; _t1[_vi * 3 + 2] = _t1v.z;
      _t2[_vi * 3] = _t2v.x; _t2[_vi * 3 + 1] = _t2v.y; _t2[_vi * 3 + 2] = _t2v.z;
      _ph[_vi] = Math.random();
    }
    pgeo.userData.basePos = new Float32Array(p);
    pgeo.userData.t1 = _t1; pgeo.userData.t2 = _t2; pgeo.userData.ph = _ph;

    // 三层软光粒子：贴图白核→羽化，颜色乘上 → core 青白 / inner·outer 青蓝
    function pmat(color, size, opacity) {
      return new THREE.PointsMaterial({
        map: ELEC, color: color, size: size, sizeAttenuation: true,
        transparent: true, opacity: opacity, depthWrite: false,
        blending: THREE.AdditiveBlending
      });
    }
    var coreMat  = pmat(config.coreColor,  config.coreSize,  0);
    var innerMat = pmat(config.innerColor, config.innerSize, 0);
    var outerMat = pmat(config.outerColor, config.outerSize, 0);
    var core  = new THREE.Points(pgeo, coreMat);
    var inner = new THREE.Points(pgeo, innerMat);
    var outer = new THREE.Points(pgeo, outerMat);
    // 先加外层（additive 顺序无关，但按"外云→内晕→核"排布清晰）
    group.add(outer); group.add(inner); group.add(core);

    // ★ 电子特效层：十字星芒（每颗电子像发光小星星）+ 能量涟漪（声呐式扩散光环）
    var starMat = new THREE.PointsMaterial({
      map: STAR, color: config.coreColor, size: config.coreSize * 2.2,
      transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending
    });
    var star = new THREE.Points(pgeo, starMat);
    group.add(star);

    var rippleMatA = new THREE.PointsMaterial({
      map: RING, color: 0x8fdcff, size: 1.2,
      transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending
    });
    var rippleMatB = rippleMatA.clone();
    var rippleA = new THREE.Points(pgeo, rippleMatA);
    var rippleB = new THREE.Points(pgeo, rippleMatB);
    group.add(rippleA); group.add(rippleB);

    // 水晶硬管连接：Phong 半透明。emissive 自亮保证转到背光面也清晰可见，
    // 方向光只负责加明暗高光（水晶质感），不会因球自转让管子"消失"
    var tubeGeo = buildTubeGeometry(g.verts, g.edges, config.tubeR, 6);
    var tubeMat = new THREE.MeshPhongMaterial({
      color: config.tubeColor, emissive: 0x2a5f8a, specular: 0xffffff, shininess: 110,
      transparent: true, opacity: 0.03, depthWrite: false, side: THREE.DoubleSide
    });
    group.add(new THREE.Mesh(tubeGeo, tubeMat));

    parent.add(group);
    return {
      group: group,
      coreMat: coreMat, innerMat: innerMat, outerMat: outerMat, tubeMat: tubeMat,
      tubeGeo: tubeGeo, starMat: starMat, rippleMatA: rippleMatA, rippleMatB: rippleMatB,
      pgeo: pgeo,
      verts: g.verts, edges: g.edges, nodes: g.verts.length, links: g.edges.length
    };
  }

  /* ---------- 全息扫描带纹理（横向渐变：边缘透明 → 中心亮） ---------- */
  function makeScanTexture() {
    var c = document.createElement('canvas');
    c.width = 128; c.height = 64;
    var ctx = c.getContext('2d');
    var g = ctx.createLinearGradient(0, 0, 128, 0);
    g.addColorStop(0, 'rgba(140,220,255,0)');
    g.addColorStop(0.5, 'rgba(205,242,255,0.85)');
    g.addColorStop(1, 'rgba(140,220,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 64);
    return new THREE.CanvasTexture(c);
  }
  var SCAN_TEX = makeScanTexture();

  /* 背景目标光环：同心圆 + 十字基准线（全息标靶，垂直正对相机） */
  function createReticle(scene) {
    var g = new THREE.Group();
    var mat = new THREE.LineBasicMaterial({
      color: 0x3fa9f5, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    [10, 15, 21, 28, 36].forEach(function (r) {
      var seg = 90;
      var arr = new Float32Array((seg + 1) * 3);
      for (var i = 0; i <= seg; i++) {
        var a = i / seg * Math.PI * 2;
        arr[i * 3] = Math.cos(a) * r;
        arr[i * 3 + 1] = Math.sin(a) * r;
      }
      var lg = new THREE.BufferGeometry();
      lg.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      g.add(new THREE.Line(lg, mat));
    });
    var cross = new THREE.BufferGeometry();
    cross.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-42, 0, 0, 42, 0, 0, 0, -28, 0, 0, 28, 0]), 3));
    var cm = mat.clone(); cm.color.setHex(0x2f6db5); cm.opacity = 0;
    g.add(new THREE.LineSegments(cross, cm));
    g.position.z = -6;
    scene.add(g);
    return { group: g, mat: mat, cross: cm };
  }

  /* 外部扫描环：N 圈倾斜圆环绕住整颗球（绕不同轴进动，像工作台约束力场） */
  function createGyroRings(parent, configs) {
    var g = new THREE.Group();
    var mat = new THREE.LineBasicMaterial({
      color: 0x6fd0ff, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    configs.forEach(function (c) {
      var r = c[0], rx = c[1], ry = c[2], spin = c[3];
      var seg = 110;
      var arr = new Float32Array((seg + 1) * 3);
      for (var i = 0; i <= seg; i++) {
        var a = i / seg * Math.PI * 2;
        arr[i * 3] = Math.cos(a) * r;
        arr[i * 3 + 1] = Math.sin(a) * r;
      }
      var lg = new THREE.BufferGeometry();
      lg.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      var line = new THREE.Line(lg, mat);
      line.rotation.set(rx, ry, 0);
      line.userData.spin = spin;
      g.add(line);
    });
    parent.add(g);
    return { group: g, mat: mat };
  }

  /* 背后全息网格墙（极淡垂直网格，制造"投影台内"纵深感） */
  function createGridWall(scene) {
    var grid = new THREE.GridHelper(150, 36, 0x2f6db5, 0x1a3550);
    grid.rotation.x = Math.PI / 2; // 水平→竖直，正对相机
    grid.position.z = -30;
    var m = grid.material;
    m.transparent = true; m.opacity = 0.055; m.depthWrite = false;
    m.blending = THREE.AdditiveBlending;
    scene.add(grid);
    return grid;
  }

  /* ============================================================
     createAtom() —— 单一测地线球面笼（从头到尾就这一颗球）
     收拢远观 = 颗粒球 / 放大 = 空心衣壳，缩放即倍率
     ============================================================ */
  var CAGE_R = 15; // 球面笼半径（整颗球）
  // 电子三层参数 + 细管 + 配色（手术果实 ROOM 结界青蓝）
  // 尺寸是 Points 的 size（"相机距离 1 处"），远小于原 Sprite 的 world scale——已按视觉尺寸上调
  var ELEC_CFG = {
    coreColor: 0xd6f4ff, coreSize: 2.2,   // 能量核：青白亮核（收拢远距离也密集可见，单电子特写主角）
    innerColor: 0x59c8ef, innerSize: 3.2, // 内层晕：青蓝晕（放大后涨大饱满）
    outerColor: 0x59c8ef, outerSize: 3.0, // 外层电子云：很淡的微光晕（别糊成一片）
    tubeR: 0.26, tubeColor: 0x59c8ef      // 水晶硬管（中放大衣壳最清楚，单电子特写时变细淡出）
  };

  function createAtom(scene) {
    var group = new THREE.Group();
    group.rotation.x = -0.1; // 整体微倾
    group.rotation.y = 0.4;

    // 水晶硬管光照：只影响 Phong 管材质（电子/辉光/背景等 additive 元素不受光照）
    var dirLight = new THREE.DirectionalLight(0xbfe8ff, 2.0);
    dirLight.position.set(40, 70, 50);
    scene.add(dirLight);
    var ambLight = new THREE.AmbientLight(0x3355aa, 0.6);
    scene.add(ambLight);

    /* ===== 主球：单一测地线球面笼（无核心，空心衣壳）===== */
    // detail=3 → 162 节点 + 480 杆；每节点三层软光电子 + 细管连接
    var cage = createCageLayer(group, CAGE_R, 3, ELEC_CFG);

    // 整球外圈柔和辉光晕（包住半径 15 的球，收拢态"外圈辉光的颗粒球"）
    var halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: GLOW, color: 0x6fd0ff, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false
    }));
    halo.scale.set(45, 45, 1);
    group.add(halo);

    /* ===== 全息工作台氛围：扫描带 + 目标光环 + 外部扫描环 + 背景泛光 ===== */
    var scanMat = new THREE.MeshBasicMaterial({
      map: SCAN_TEX, color: 0x9fdcff, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
    });
    var scan = new THREE.Mesh(new THREE.PlaneGeometry(8, 110), scanMat);
    scan.position.z = 0;
    scene.add(scan);

    var reticle = createReticle(scene);

    // 外部扫描环：3 圈包住整颗球（半径 17~20.5，绕球进动）
    var gyro = createGyroRings(group, [
      [18, 1.05, 0.3, 0.14],
      [20.5, 0.45, -0.55, -0.1],
      [17, 1.45, 0.7, 0.09]
    ]);

    var backGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: GLOW, color: 0x2a63b0, transparent: true, opacity: 0.15,
      blending: THREE.AdditiveBlending, depthWrite: false
    }));
    backGlow.scale.set(130, 130, 1);
    backGlow.position.set(0, 0, -38);
    scene.add(backGlow);

    // 漂浮光尘：近景悬浮微尘，单向缓飘 + 随机微动 + 近大远小视差纵深
    // 半径 25~170（25 的近尘大而亮、170 的远尘小而暗 → 明显纵深感）
    var dustN = 260, DUST_LIM = 170;
    var dustGeo = new THREE.BufferGeometry();
    var dustPos = new Float32Array(dustN * 3);
    var dustCol = new Float32Array(dustN * 3);
    var dustDat = [];
    for (var di = 0; di < dustN; di++) {
      var rr = 25 + Math.random() * (DUST_LIM - 25);
      var dth = Math.random() * Math.PI * 2;
      var dph = Math.acos(2 * Math.random() - 1);
      var bx = rr * Math.sin(dph) * Math.cos(dth);
      var by = rr * Math.sin(dph) * Math.sin(dth);
      var bz = rr * Math.cos(dph);
      dustPos[di * 3] = bx; dustPos[di * 3 + 1] = by; dustPos[di * 3 + 2] = bz;
      // 单向速度向量（随机方向 × 慢速，非往返摆动）
      var dvx = Math.random() * 2 - 1, dvy = Math.random() * 2 - 1, dvz = Math.random() * 2 - 1;
      var dvl = Math.sqrt(dvx * dvx + dvy * dvy + dvz * dvz) || 1;
      dustDat.push({
        ph: Math.random() * 6.28, sp: 0.15 + Math.random() * 0.4,
        vx: dvx / dvl, vy: dvy / dvl, vz: dvz / dvl,
        bx: bx, by: by, bz: bz
      });
      // 每颗亮度 0.5~1 → 明暗层次，不读成均匀噪点
      var br = 0.5 + Math.random() * 0.5;
      dustCol[di * 3] = br; dustCol[di * 3 + 1] = br; dustCol[di * 3 + 2] = br;
    }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    dustGeo.setAttribute('color', new THREE.BufferAttribute(dustCol, 3));
    var dustMat = new THREE.PointsMaterial({
      map: GLOW, color: 0x9fd8ff, size: 0.7, transparent: true, opacity: 0.26,
      vertexColors: true, depthWrite: false, blending: THREE.AdditiveBlending
    });
    scene.add(new THREE.Points(dustGeo, dustMat));

    var gridWall = createGridWall(scene);

    // 细管上流动的能量光点（能量在管里流动）
    var flowN = 90;
    var flowGeo = new THREE.BufferGeometry();
    var flowPos = new Float32Array(flowN * 3);
    flowGeo.setAttribute('position', new THREE.BufferAttribute(flowPos, 3));
    var flowMat = new THREE.PointsMaterial({
      map: GLOW, color: 0xdff4ff, size: 0.7, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    var flow = new THREE.Points(flowGeo, flowMat);
    cage.group.add(flow);
    var flowData = [];
    for (var fi = 0; fi < flowN; fi++) {
      var fe = cage.edges[(fi * 13) % cage.edges.length];
      var fa = cage.verts[fe[0]], fb = cage.verts[fe[1]];
      flowData.push({ a: fa, b: fb, ph: Math.random(), sp: 0.45 + Math.random() * 0.55, rv: Math.random() < 0.3 ? -1 : 1 });
    }

    // ★ 电弧放电：8 道发光点闪电，随机在相邻电子间闪（能量在节点间跳跃）
    var ARC_N = 8, ARC_PTS = 24;
    var arcs = [];
    for (var ai = 0; ai < ARC_N; ai++) {
      var ageo = new THREE.BufferGeometry();
      var apos = new Float32Array(ARC_PTS * 3);
      ageo.setAttribute('position', new THREE.BufferAttribute(apos, 3));
      var amat = new THREE.PointsMaterial({
        map: GLOW, color: 0xdff4ff, size: 1.1, transparent: true, opacity: 0,
        depthWrite: false, blending: THREE.AdditiveBlending
      });
      cage.group.add(new THREE.Points(ageo, amat));
      arcs.push({ geo: ageo, pos: apos, mat: amat, edge: -1, t: 0, dur: 0, next: Math.random() * 3 });
    }
    // 调试钩子：window.__arc() 让全部电弧同时放电（供 CDP 截图验证棱角）
    window.__arc = function () {
      for (var _ai2 = 0; _ai2 < arcs.length; _ai2++) {
        var _ad2 = arcs[_ai2];
        _ad2.next = -1; _ad2.t = 0; _ad2.dur = 0.6;
      }
    };

    /* ===== setReveal(t)：缩放深度即揭示深度（渐亮揭示）===== */
    // 各层亮度基准（t=0 暗弱但颗粒可辨 / t=1 满亮），update 在其上做呼吸
    var _b = { core: 0.6, inner: 0.35, outer: 0.12, tube: 0.02, halo: 0.18, star: 0.14, ripple: 0.06 };
    var _reveal = 0;
    // 细管钟形曲线：收拢≈隐形(颗粒球) → 中放大峰值(水晶衣壳) → 单电子特写变细变淡最后消失
    function tubeBell(ev) {
      var p = 1 - Math.abs(ev - 0.45) / 0.45; // 峰值在 ev=0.45，ev=0 与 0.9 归零
      return Math.max(0, p);
    }
    function setReveal(t) {
      _reveal = clamp(t, 0, 1);
      var e = easeInOut(_reveal);
      // 渐亮揭示：收拢 = 密布颗粒球（管几乎隐形，电子主导），中放大 = 水晶衣壳最清楚
      _b.core  = lerp(0.6, 0.98, e);   // 单电子特写时核心最亮
      _b.inner = lerp(0.35, 0.55, e);  // 放大后电子晕更饱满
      _b.outer = lerp(0.12, 0.14, e);  // 外层微光晕收敛，别糊成一片
      var bell = tubeBell(e);
      _b.tube  = lerp(0.02, 0.45, Math.pow(bell, 1.5)); // 放大后段管子淡出，为单电子让位
      _b.halo  = lerp(0.18, 0.16, e);  // 推进到单电子时辉光收敛，别罩住特写
      _b.star   = lerp(0.14, 0.5, e);  // 星芒闪烁基准：收拢淡淡星点，放大更亮
      _b.ripple = lerp(0.06, 0.5, e);  // 能量涟漪基准：放大态电子泵出能量波
      cage.coreMat.opacity = _b.core;
      cage.innerMat.opacity = _b.inner;
      cage.outerMat.opacity = _b.outer;
      cage.tubeMat.opacity = _b.tube;
      cage.starMat.opacity = _b.star;
      // 放大后段管同时变细（配合淡出，视觉"变细变淡最后消失"）
      updateTubeRadius(cage.tubeGeo, lerp(1, 0.35, Math.pow(bell, 1.2)));
      halo.material.opacity = _b.halo;
      // 全息台氛围随揭示微调
      gyro.mat.opacity = lerp(0.2, 0.32, e);
      reticle.mat.opacity = lerp(0.09, 0.05, e);
    }
    setReveal(0);

    /* ===== update(time, dt)：自转 + 电子呼吸 + 细管流光 + 氛围 ===== */
    function update(time, dt) {
      group.rotation.y += dt * 0.05;

      // 整球辉光呼吸
      halo.material.opacity = _b.halo * (0.9 + 0.1 * Math.sin(time * 1.3));

      // 骨架自转（生命感）
      cage.group.rotation.y += dt * 0.02;

      // 电子三层错相呼吸（内部动态：像每颗电子在发光流动）
      cage.coreMat.opacity  = _b.core  * (0.9 + 0.1 * Math.sin(time * 2.1));
      cage.innerMat.opacity = _b.inner * (0.92 + 0.08 * Math.sin(time * 2.1 + 1.3));
      cage.outerMat.opacity = _b.outer * (0.94 + 0.06 * Math.sin(time * 2.1 + 2.6));

      // ★ 电子特效：星芒闪烁（每颗电子像发光小星星，各自呼吸闪）
      cage.starMat.opacity = _b.star * (0.75 + 0.25 * Math.sin(time * 2.6 + 1.7));

      // ★ 光谱渐变：电子颜色随呼吸在青白↔青蓝↔蓝紫间缓慢流动（各层错相，全息光谱感）
      var h0 = 0.56 + 0.11 * Math.sin(time * 0.5);
      cage.coreMat.color.setHSL(h0, 0.32, 0.92);
      cage.starMat.color.setHSL(h0 + 0.01, 0.34, 0.92);
      cage.innerMat.color.setHSL(h0 + 0.03 + 0.03 * Math.sin(time * 0.5 + 1.2), 0.5, 0.64);
      cage.outerMat.color.setHSL(h0 + 0.05, 0.45, 0.64);

      // ★ 量子微抖：每颗电子在球面切向做微小错相漂移（整颗球像活的量子场在呼吸扰动）
      var wob = cage.pgeo.userData;
      if (wob.basePos) {
        var ppos = cage.pgeo.attributes.position.array;
        var amp = lerp(0.7, 0.4, _reveal); // 收拢飘一点、放大稳一点（别跟管子端点脱节）
        for (var qi = 0; qi < wob.ph.length; qi++) {
          var q3 = qi * 3;
          var sx = Math.sin(time * 0.9 + wob.ph[qi] * 6.28) * amp;
          var sy = Math.cos(time * 0.7 + wob.ph[qi] * 4.7) * amp;
          ppos[q3]     = wob.basePos[q3]     + wob.t1[q3]     * sx + wob.t2[q3]     * sy;
          ppos[q3 + 1] = wob.basePos[q3 + 1] + wob.t1[q3 + 1] * sx + wob.t2[q3 + 1] * sy;
          ppos[q3 + 2] = wob.basePos[q3 + 2] + wob.t1[q3 + 2] * sx + wob.t2[q3 + 2] * sy;
        }
        cage.pgeo.attributes.position.needsUpdate = true;
      }

      // ★ 能量涟漪：两层错相扩散光环（像电子周期泵出能量波）
      var rp = (time * 0.5) % 1, rp2 = (rp + 0.5) % 1;
      cage.rippleMatA.size = lerp(1.2, 4.2, rp);
      cage.rippleMatA.opacity = (1 - rp) * _b.ripple * 0.7;
      cage.rippleMatB.size = lerp(1.2, 4.2, rp2);
      cage.rippleMatB.opacity = (1 - rp2) * _b.ripple * 0.7;

      // ★ 电弧放电：随机触发 + 锯齿折线布点 + 亮-灭包络（随揭示变强）
      for (var ai = 0; ai < arcs.length; ai++) {
        var ad = arcs[ai];
        ad.next -= dt;
        if (ad.next <= 0) {
          ad.edge = Math.floor(Math.random() * cage.edges.length);
          ad.t = 0;
          ad.dur = 0.28 + Math.random() * 0.3;
          ad.next = 1.5 + Math.random() * 4;
          var e2 = cage.edges[ad.edge];
          var ea = cage.verts[e2[0]], eb = cage.verts[e2[1]];
          var ddx = eb[0] - ea[0], ddy = eb[1] - ea[1], ddz = eb[2] - ea[2];
          var ll = Math.sqrt(ddx * ddx + ddy * ddy + ddz * ddz) || 1;
          // 垂直平面两个正交方向（闪电在垂直平面内随机偏移，中间大两端收）
          var vx = -ddy, vy = ddz, vz = -ddx;
          var vlen = Math.sqrt(vx * vx + vy * vy + vz * vz);
          if (vlen < 1e-6) { vx = 1; vy = 0; vz = 0; vlen = 1; }
          vx /= vlen; vy /= vlen; vz /= vlen;
          var ux = ddy * vz - ddz * vy, uy = ddz * vx - ddx * vz, uz = ddx * vy - ddy * vx;
          var ulen = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1;
          ux /= ulen; uy /= ulen; uz /= ulen;
          var amp = ll * 0.2;
          // 闪电棱角：先随机 3~5 个"转折点"（大幅偏移），折点间直线插值 → 锐利折线
          var K = 3 + Math.floor(Math.random() * 3);
          var kt = [0], ko1 = [0], ko2 = [0];
          for (var k = 1; k <= K; k++) {
            kt.push(kt[k - 1] + (1 - kt[k - 1]) * (0.16 + Math.random() * 0.3)); // 递增随机间距
            var envK = Math.sin(kt[k] * Math.PI);
            ko1.push((Math.random() * 2 - 1) * amp * envK);
            ko2.push((Math.random() * 2 - 1) * amp * envK * 0.45);
          }
          kt.push(1); ko1.push(0); ko2.push(0);
          var seg = ARC_PTS - 1;
          for (var pi = 0; pi < ARC_PTS; pi++) {
            var tt = pi / seg;
            var sIdx = 0;
            while (sIdx < kt.length - 2 && tt > kt[sIdx + 1]) sIdx++;
            var f = (tt - kt[sIdx]) / (kt[sIdx + 1] - kt[sIdx] || 1);
            var o1 = ko1[sIdx] + (ko1[sIdx + 1] - ko1[sIdx]) * f;
            var o2 = ko2[sIdx] + (ko2[sIdx + 1] - ko2[sIdx]) * f;
            ad.pos[pi * 3]     = ea[0] + ddx * tt + vx * o1 + ux * o2;
            ad.pos[pi * 3 + 1] = ea[1] + ddy * tt + vy * o1 + uy * o2;
            ad.pos[pi * 3 + 2] = ea[2] + ddz * tt + vz * o1 + uz * o2;
          }
          ad.geo.attributes.position.needsUpdate = true;
        }
        ad.t += dt;
        var ff2 = Math.min(1, ad.t / ad.dur);
        ad.mat.opacity = Math.pow(Math.sin(ff2 * Math.PI), 1.5) * 0.9 * Math.pow(_reveal, 1.3);
      }

      // 细管流光（整体脉动）
      cage.tubeMat.opacity = _b.tube * (0.85 + 0.15 * Math.sin(time * 2.0));

      // 全息台动效
      var sc = ((time * 0.16) % 2) - 1; // -1 → 1 往返
      scan.position.x = sc * 40;
      scanMat.opacity = Math.max(0, 0.15 * (1 - Math.abs(sc) * 1.2)) * (0.6 + 0.4 * _reveal);
      reticle.group.rotation.z += dt * 0.04;
      gyro.group.rotation.y += dt * 0.05;
      gyro.group.rotation.x = Math.sin(time * 0.07) * 0.06;
      for (var ri = 0; ri < gyro.group.children.length; ri++) {
        gyro.group.children[ri].rotation.z += dt * gyro.group.children[ri].userData.spin;
      }
      gridWall.material.opacity = 0.055 + 0.015 * Math.sin(time * 0.8);
      backGlow.material.opacity = 0.14 + 0.04 * Math.sin(time * 1.1);

      // 漂浮光尘漂移：单向线性缓飘 + 小幅随机微抖（自由漂移），越界回绕永不飘散
      var dpos2 = dustGeo.attributes.position.array;
      for (var di2 = 0; di2 < dustDat.length; di2++) {
        var d2 = dustDat[di2];
        var t3 = time * d2.sp;
        var px = d2.bx + d2.vx * t3 + Math.sin(time * 0.5 + d2.ph) * 1.2;
        var py = d2.by + d2.vy * t3 + Math.cos(time * 0.45 + d2.ph * 1.3) * 1.2;
        var pz = d2.bz + d2.vz * t3 + Math.sin(time * 0.4 + d2.ph * 0.7) * 1.2;
        dpos2[di2 * 3]     = ((px + DUST_LIM) % (DUST_LIM * 2) + DUST_LIM * 2) % (DUST_LIM * 2) - DUST_LIM;
        dpos2[di2 * 3 + 1] = ((py + DUST_LIM) % (DUST_LIM * 2) + DUST_LIM * 2) % (DUST_LIM * 2) - DUST_LIM;
        dpos2[di2 * 3 + 2] = ((pz + DUST_LIM) % (DUST_LIM * 2) + DUST_LIM * 2) % (DUST_LIM * 2) - DUST_LIM;
      }
      dustGeo.attributes.position.needsUpdate = true;

      // 细管流动能量光点（能量沿管单向流动；随管子一起淡出，不残留到单电子特写）
      flowMat.opacity = (0.95 * Math.pow(tubeBell(easeInOut(_reveal)), 1.5)) * (0.7 + 0.3 * Math.sin(time * 3.2));
      for (var f2 = 0; f2 < flowN; f2++) {
        var d2 = flowData[f2];
        d2.ph += d2.sp * dt * d2.rv;
        if (d2.ph > 1) d2.ph -= 1; else if (d2.ph < 0) d2.ph += 1;
        var t2 = d2.ph; t2 = t2 * t2 * (3 - 2 * t2);
        flowPos[f2 * 3] = d2.a[0] + (d2.b[0] - d2.a[0]) * t2;
        flowPos[f2 * 3 + 1] = d2.a[1] + (d2.b[1] - d2.a[1]) * t2;
        flowPos[f2 * 3 + 2] = d2.a[2] + (d2.b[2] - d2.a[2]) * t2;
      }
      flowGeo.attributes.position.needsUpdate = true;
    }

    return {
      group: group,
      setReveal: setReveal,
      getReveal: function () { return _reveal; },
      update: update,
      cages: { outer: cage },
      stats: { nodes: cage.nodes, links: cage.links, shellR: CAGE_R },
      flow: flow, scan: scan
    };
  }

  /* ============================================================
     ?atom 独立演示：滚轮驱动 reveal，供打磨
     window.setAtomReveal(t) 供 CDP/调试直接控制
     ============================================================ */
  function initAtomDemo() {
    document.body.classList.add('demo'); // 隐藏数据 HUD（无状态机驱动）
    var scene = new THREE.Scene();
    var camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 600);
    camera.position.set(0, 0, 80);
    camera.lookAt(0, 0, 0);
    var renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(innerWidth, innerHeight);
    document.getElementById('scene').appendChild(renderer.domElement);

    createStarfield(scene);
    var atom = createAtom(scene);
    scene.add(atom.group);

    var target = 0;
    window.addEventListener('wheel', function (e) {
      target = clamp(target + (e.deltaY > 0 ? 0.06 : -0.06), 0, 1);
    }, { passive: true });
    window.setAtomReveal = function (t) { target = clamp(t, 0, 1); };

    window.addEventListener('resize', function () {
      camera.aspect = innerWidth / innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(innerWidth, innerHeight);
    });

    var last = performance.now();
    (function loop() {
      requestAnimationFrame(loop);
      var now = performance.now();
      var dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      atom.setReveal(lerp(atom.getReveal(), target, 0.08));
      // 相机随揭示推进：同一颗球，远观 105（小颗粒球）→ 单电子特写 20（管已淡出，只剩巨大电子）
      var r = atom.getReveal();
      var ss = r * r * (3 - 2 * r); // smoothstep
      camera.position.z = lerp(105, 20, ss);
      atom.update(now / 1000, dt);
      renderer.render(scene, camera);
    })();

    console.log('[atom] ?atom 演示模式就绪 — 滚轮驱动揭示');
    return { scene: scene, camera: camera, renderer: renderer, atom: atom };
  }

  // 暴露接口
  window.createAtom = createAtom;
  window.createStarfield = createStarfield;

  if (isDemo) {
    window.__atomDemo = initAtomDemo();
  }
})();
