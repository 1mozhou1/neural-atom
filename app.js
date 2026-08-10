/* ============================================================
   app.js · 全息探索逻辑层
   reveal 揭示度状态机 + locked 锁定 + 手势映射 + 发现触发 + 渲染
   ?atom 演示模式由 atom.js 自理，本文件直接跳过
   ============================================================ */
(function () {
  // ?atom → atom.js 已自建演示渲染器，不重复
  if (new URLSearchParams(location.search).has('atom')) return;

  // 页面错误 → 显示到中央状态条（诊断用）
  window.addEventListener('error', function (e) {
    var st = document.getElementById('status');
    if (st) { st.classList.remove('done', 'degraded'); st.textContent = 'JS错误: ' + e.message; }
  });

  /* ===== 渲染核心（复用 neural-graph 相机/渲染器模式）===== */
  var scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x0d1626, 90, 280);
  var camera = new THREE.PerspectiveCamera(50, 1, 0.1, 600);
  var renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch (err) {
    var st0 = document.getElementById('status');
    if (st0) st0.textContent = 'WebGL 不可用: ' + err.message;
    return;
  }
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  document.getElementById('scene').appendChild(renderer.domElement);

  function onResize() {
    var w = innerWidth, h = innerHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', onResize);
  onResize();

  /* ===== 场景：星尘 + 原子（视觉主角）===== */
  createStarfield(scene);
  var atom = createAtom(scene);
  scene.add(atom.group);

  var CAM_FAR = 105, CAM_NEAR = 20; // 收拢远观颗粒球（球占约 30%，更"远处一颗小粒子"）/ 揭示推进到"单电子特写"（镜头贴近球面、管已淡出，剩下几颗巨大电子——像托尼抓住新元素）
  var camRadiusCur = CAM_FAR;
  var camRadiusTarget = CAM_FAR;

  /* ===== 探索状态机 ===== */
  var reveal = 0, revealTarget = 0;
  var locked = false, discovered = false;
  var fistsHold = 0, lockPressed = false;
  var lastSx = null, lastSy = null;
  var autoDemo = false, demoT = 0;
  var lastHandAt = performance.now();

  /* ===== 常量（调参区）===== */
  var ROT_Y = 7.0;       // sx 全宽扫过 ≈ 1.1 圈（灵敏但不过飘）
  var ROT_X = 2.2;       // sy 垂直旋转
  var DEADZONE = 0.004;
  var FISTS_HOLD = 30;   // 双拳同时保持 ~0.5s 触发 toggle
  var IDLE_RESET_MS = 6000;
  var REVEAL_EASE = 0.07;
  var DISCOVER_T = 0.995;

  /* ===== UI 引用 ===== */
  var pill = document.getElementById('statePill');
  var pillText = pill.querySelector('.ptxt');
  var pillBar = pill.querySelector('.bar i');
  var subtitle = document.getElementById('subtitle');
  var playBtn = document.getElementById('playBtn');
  var resetBtn = document.getElementById('resetBtn');
  var playIcon = document.getElementById('playIcon');

  /* ===== 全息 HUD 读数 ===== */
  var hudLattice = document.getElementById('hudLattice');
  var hudRevealEl = document.getElementById('hudReveal');
  var hudEnergy = document.getElementById('hudEnergy');
  var hudScan = document.getElementById('hudScan');
  var hudMode = document.getElementById('hudMode');
  var hudLock = document.getElementById('hudLock');
  var hudHand = document.getElementById('hudHand');
  if (hudLattice && atom.stats) hudLattice.textContent = atom.stats.nodes + ' NODES · ' + atom.stats.links + ' LINKS';

  /* ===== 发现字幕 ===== */
  function showSubtitle() {
    subtitle.classList.add('show');
    setTimeout(function () { subtitle.classList.remove('show'); }, 5200);
  }

  /* ===== 状态胶囊 ===== */
  function updatePill() {
    pill.classList.add('show');
    pillBar.style.width = Math.round(reveal * 100) + '%';
    var txt;
    if (locked) txt = '锁定 · 再握拳收拢';
    else if (discovered) txt = '已发现 · 未命名新元素';
    else if (reveal > 0.85) txt = '里面有什么…';
    else if (reveal > 0.35) txt = '放大中…';
    else txt = '收拢 · 张开手掌放大';
    pillText.textContent = txt;
  }
  function flashPill() {
    pill.classList.remove('show');
    void pill.offsetWidth;
    pill.classList.add('show');
  }

  /* ===== 手势映射 ===== */
  function updateGestures(dt, now) {
    var G = window.GESTURE;
    var anyHand = false, pinch = null, bothLocked = false, rotY = 0, rotX = 0;

    if (G && G.ready) {
      var A = G.hands[0], B = G.hands[1];
      var act = (A && A.detected) ? A : (B && B.detected ? B : null);

      if (act) {
        anyHand = true;
        // 手移 → 旋转结构
        if (act.sx != null) {
          if (lastSx == null) lastSx = act.sx;
          var dx = act.sx - lastSx;
          if (Math.abs(dx) > DEADZONE) rotY = dx * ROT_Y;
          lastSx = act.sx;
        }
        if (act.sy != null) {
          if (lastSy == null) lastSy = act.sy;
          var dy = act.sy - lastSy;
          if (Math.abs(dy) > DEADZONE) rotX = dy * ROT_X;
          lastSy = act.sy;
        }
        // 张开/捏合 → 揭示度（双检测手取均值）
        var sum = 0, cnt = 0;
        if (A && A.detected) { sum += A.pinch; cnt++; }
        if (B && B.detected) { sum += B.pinch; cnt++; }
        if (cnt) pinch = sum / cnt;
        bothLocked = !!(A && B && A.detected && B.detected && A.pinchLocked && B.pinchLocked);
      } else {
        lastSx = lastSy = null;
      }
    } else {
      lastSx = lastSy = null;
    }
    if (anyHand) lastHandAt = now;

    // 双拳 toggle（沿触发：松拳后允许再次触发）
    if (bothLocked) {
      fistsHold++;
      if (fistsHold >= FISTS_HOLD && !lockPressed) {
        lockPressed = true;
        locked = !locked;
        if (locked) revealTarget = 1;
        flashPill();
      }
    } else {
      fistsHold = 0;
      if (lockPressed) lockPressed = false;
    }

    // 揭示目标优先级：自动演示 > 锁定 > 双拳按压冻结 > 捏合驱动
    if (autoDemo) {
      revealTarget = demoCurve();
    } else if (locked) {
      revealTarget = 1;
    } else if (bothLocked) {
      revealTarget = reveal; // 切换瞬间冻结，防回弹
    } else if (pinch != null) {
      revealTarget = 1 - pinch; // 张开(0)→放大揭示；捏合(1)→收拢
    }

    // 旋转：锁定观赏时自转接管
    if (locked) {
      atom.group.rotation.y += dt * 0.07;
    } else {
      atom.group.rotation.y += rotY;
      atom.group.rotation.x = Math.max(-0.6, Math.min(0.6, atom.group.rotation.x + rotX));
    }

    // 静止 6s：缓慢回正旋转（不强行收拢，避免抢走发现）
    if (!anyHand && !autoDemo && now - lastHandAt > IDLE_RESET_MS) {
      atom.group.rotation.y += (0.4 - atom.group.rotation.y) * 0.01;
      atom.group.rotation.x += (0 - atom.group.rotation.x) * 0.01;
    }
  }

  /* ===== 自动演示曲线（无手观赏：开→锁定→收→歇）===== */
  function demoCurve() {
    var t = demoT % 17;
    if (t < 6) return t / 6;             // 0→1 张开揭示
    if (t < 10) return 1;                // 锁定欣赏
    if (t < 14) return 1 - (t - 10) / 4; // 收拢
    return 0;                            // 歇息
  }

  /* ===== 鼠标兜底（无摄像头/桌面调试）===== */
  (function mouseFallback() {
    var dragging = false, mx = 0, my = 0;
    renderer.domElement.addEventListener('mousedown', function (e) { dragging = true; mx = e.clientX; my = e.clientY; });
    window.addEventListener('mouseup', function () { dragging = false; });
    window.addEventListener('mousemove', function (e) {
      if (!dragging) return;
      var dx = e.clientX - mx, dy = e.clientY - my;
      mx = e.clientX; my = e.clientY;
      atom.group.rotation.y += dx * 0.006;
      atom.group.rotation.x = Math.max(-0.6, Math.min(0.6, atom.group.rotation.x + dy * 0.004));
      lastHandAt = performance.now();
    });
    window.addEventListener('wheel', function (e) {
      revealTarget = Math.max(0, Math.min(1, revealTarget + (e.deltaY < 0 ? 0.06 : -0.06)));
      lastHandAt = performance.now();
    }, { passive: true });
    window.addEventListener('dblclick', function () {
      locked = !locked;
      if (locked) revealTarget = 1;
      flashPill();
    });
  })();

  /* ===== 按钮 ===== */
  function setPlayIcon(on) {
    playIcon.innerHTML = on
      ? '<path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor"/>'
      : '<path d="M8 5v14l11-7z" fill="currentColor"/>';
  }
  playBtn.addEventListener('click', function () {
    autoDemo = !autoDemo;
    setPlayIcon(autoDemo);
    if (autoDemo) { locked = false; demoT = 0; }
  });
  resetBtn.addEventListener('click', function () {
    revealTarget = 0;
    locked = false;
    atom.group.rotation.y = 0.4;
    atom.group.rotation.x = -0.1;
    camRadiusTarget = CAM_FAR;
  });

  /* ===== 发现触发 ===== */
  function checkDiscovery() {
    if (!discovered && reveal >= DISCOVER_T) {
      discovered = true;
      showSubtitle();
    }
  }

  /* ===== 主循环 ===== */
  var last = performance.now();
  function loop() {
    requestAnimationFrame(loop);
    var now = performance.now();
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    if (autoDemo) demoT += dt;
    updateGestures(dt, now);

    // 揭示平滑 + 应用
    reveal += (revealTarget - reveal) * REVEAL_EASE;
    if (Math.abs(reveal - revealTarget) < 0.002) reveal = revealTarget;
    atom.setReveal(reveal);

    // 相机推进：随揭示度放大那颗原子（揭示满即拉近到骨架前）
    var rs = reveal * reveal * (3 - 2 * reveal); // smoothstep
    camRadiusTarget = CAM_FAR + (CAM_NEAR - CAM_FAR) * rs;
    camRadiusCur += (camRadiusTarget - camRadiusCur) * 0.03;
    camera.position.set(0, 0, camRadiusCur);
    camera.lookAt(0, 0, 0);

    // 发现后背景微亮（雾色渐暖蓝）
    var fogT = discovered ? 0x16284a : 0x0d1626;
    scene.fog.color.lerp(new THREE.Color(fogT), 0.02);

    atom.update(now / 1000, dt);
    updatePill();
    checkDiscovery();

    // 全息 HUD 读数
    if (hudRevealEl) hudRevealEl.textContent = (reveal * 100).toFixed(1) + '%';
    if (hudEnergy) hudEnergy.style.width = Math.round(reveal * 100) + '%';
    if (hudMode) hudMode.textContent = autoDemo ? 'AUTO' : (locked ? 'VIEW' : 'EXPLORE');
    if (hudLock) hudLock.textContent = locked ? 'ON' : 'OFF';
    if (hudHand) {
      var HG = window.GESTURE;
      hudHand.textContent = (HG && HG.ready)
        ? String((HG.hands[0] && HG.hands[0].detected ? 1 : 0) + (HG.hands[1] && HG.hands[1].detected ? 1 : 0))
        : '—';
    }
    if (hudScan) hudScan.textContent = discovered ? 'LOCKED' : (reveal > 0.8 ? 'ANALYZING' : (reveal > 0.05 ? 'SCANNING' : 'IDLE'));

    renderer.render(scene, camera);
  }
  loop();

  /* ===== 调试/验证接口 ===== */
  window.__explore = {
    get reveal() { return reveal; },
    get locked() { return locked; },
    get discovered() { return discovered; },
    setReveal: function (t) { revealTarget = Math.max(0, Math.min(1, t)); },
    atom: atom
  };

  console.log('[app] 全息探索就绪 — reveal=' + reveal + ' locked=' + locked);
})();
