// ============================================================
// gesture.js — 摄像头双手手势检测封装
//   泛化自 camera-to-heart（@mediapipe/tasks-vision HandLandmarker）
//   升级 numHands:2，每只手独立状态对象，输出 window.GESTURE
//   app.js 每帧读 window.GESTURE，两模块零耦合
//
// 调试参数：
//   ?debug     幽灵手驱动（无摄像头，无头可复现揉捏路径）
//   ?nohands=1 强制纯动画（验证降级分支）
// ============================================================
(function () {
  'use strict';

  var HAND_CONNECTIONS = [
    [0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],
    [0,9],[9,10],[10,11],[11,12],[0,13],[13,14],[14,15],[15,16],
    [0,17],[17,18],[18,19],[19,20],[5,9],[9,13],[13,17]
  ];

  var debugMode = /[?&]debug/.test(location.search);
  var noHands   = /[?&]nohands=1/.test(location.search);

  var video = document.getElementById('v');
  var preview = document.getElementById('preview');
  var previewCtx = preview ? preview.getContext('2d') : null;
  var statusEl = document.getElementById('status');

  function setStatus(msg, degraded) {
    if (!statusEl) return;
    statusEl.textContent = msg;
    statusEl.classList.toggle('degraded', !!degraded);
  }
  function fadeStatus() {
    if (statusEl) setTimeout(function () { statusEl.classList.add('done'); }, 1200);
  }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  /* ---------------- 每手状态对象 ---------------- */
  function makeHand() {
    return {
      detected: false, lostFrames: 0,
      rawX: 0, rawY: 0, rawZ: 0,       // 归一化原始（x 未镜像，z 21点均值）
      sx: null, sy: null, sz: 0,       // 平滑后（x 已镜像 0~1，用于 unproject）
      velX: 0, velY: 0, handSpeed: 0,
      pinch: 0, pinchLocked: false, lockedFrames: 0,
      smoothRaw: 0, pinchOpenRef: 0.08, pinchCloseRef: 0.01,
      lastState: 0, dbFrames: 0,
      landmarks: null                  // 21 点 {x,y,z}，x 已镜像
    };
  }
  var handA = makeHand();
  var handB = makeHand();
  var HANDS = [handA, handB];
  var handLandmarker = null;   // 顶层持有，feedFrame 每帧调用

  /* ---------------- 单只手的捏合管线（泛化自 camera-to-heart 715-825） ---------------- */
  function processHand(hand, lm) {
    hand.landmarks = lm.map(function (p) { return { x: 1 - p.x, y: p.y, z: p.z }; }); // 镜像

    var palmW = Math.hypot(lm[0].x - lm[9].x, lm[0].y - lm[9].y);
    var dTip = Math.hypot(lm[4].x - lm[8].x, lm[4].y - lm[8].y);
    var dPIP = Math.hypot(lm[4].x - lm[6].x, lm[4].y - lm[6].y);
    var rawPinch = dTip * 0.7 + Math.min(dTip, dPIP) * 0.3;   // 指尖主导70% + PIP辅助30%

    // 三指弯曲软因子
    function tipDist(a, b) { return Math.hypot(lm[a].x - lm[b].x, lm[a].y - lm[b].y); }
    var curl = 0;
    if (tipDist(12, 9)  < palmW * 0.55) curl += 0.33;
    if (tipDist(16, 13) < palmW * 0.55) curl += 0.33;
    if (tipDist(20, 17) < palmW * 0.55) curl += 0.34;
    var curlBoost = 0.5 + curl * 0.5;

    // 平滑原始距离 + 自适应校准
    if (hand.smoothRaw < 0.001) { hand.smoothRaw = rawPinch; hand.pinchOpenRef = rawPinch; hand.pinchCloseRef = rawPinch * 0.35; }
    hand.smoothRaw += (rawPinch - hand.smoothRaw) * 0.25;
    if (hand.smoothRaw > hand.pinchOpenRef)  hand.pinchOpenRef  += (hand.smoothRaw - hand.pinchOpenRef) * 0.08;
    else hand.pinchOpenRef += (hand.smoothRaw - hand.pinchOpenRef) * 0.0005;
    if (hand.smoothRaw < hand.pinchCloseRef) hand.pinchCloseRef += (hand.smoothRaw - hand.pinchCloseRef) * 0.08;
    else hand.pinchCloseRef += (hand.smoothRaw - hand.pinchCloseRef) * 0.0005;
    hand.pinchOpenRef = clamp(hand.pinchOpenRef, 0.03, 0.25);
    hand.pinchCloseRef = clamp(hand.pinchCloseRef, 0.003, 0.06);
    var range = hand.pinchOpenRef - hand.pinchCloseRef;
    if (range < 0.005) range = 0.005;

    var linear = 1 - (hand.smoothRaw - hand.pinchCloseRef) / range;
    linear = clamp(linear, 0, 1);
    var rawP = Math.pow(linear, 1.6) * curlBoost;
    if (rawP < 0.05) rawP = 0;

    // 锁定状态机
    if (!hand.pinchLocked) {
      if (rawP >= 0.78) { hand.lockedFrames++; if (hand.lockedFrames >= 5) { hand.pinchLocked = true; hand.lockedFrames = 0; } }
      else hand.lockedFrames = 0;
    } else {
      if (rawP <= 0.3) { hand.lockedFrames++; if (hand.lockedFrames >= 5) { hand.pinchLocked = false; hand.lockedFrames = 0; } }
      else hand.lockedFrames = 0;
    }

    // 6帧防抖状态切换
    var newState = hand.pinchLocked ? 3 : (rawP > 0.15 ? 2 : 1);
    if (newState !== hand.lastState) { hand.dbFrames++; if (hand.dbFrames >= 6) { hand.lastState = newState; hand.dbFrames = 0; } }
    else hand.dbFrames = 0;

    // 输出 pinch（0~1 平滑）
    if (hand.pinchLocked) hand.pinch += (1.0 - hand.pinch) * 0.25;
    else if (hand.lastState >= 2) hand.pinch += (rawP - hand.pinch) * 0.3;
    else { hand.pinch *= 0.85; if (hand.pinch < 0.02) hand.pinch = 0; }

    // 掌心：可靠区[0.15,0.85] 钳位 → 镜像 → 映射到 [0,1] → 速度自适应平滑
    var rawHandX = (lm[0].x + lm[9].x) / 2;
    var rawHandY = (lm[0].y + lm[9].y) / 2;
    var hx = 1 - clamp(rawHandX, 0.15, 0.85);            // 镜像
    var hy = clamp(rawHandY, 0.15, 0.85);
    var tx = clamp((hx - 0.15) / 0.7, 0, 1);
    var ty = clamp((hy - 0.15) / 0.7, 0, 1);

    var rz = 0;
    for (var zi = 0; zi < 21; zi++) rz += lm[zi].z;
    rz /= 21;
    hand.rawZ = rz;

    if (hand.sx === null) {
      hand.sx = tx; hand.sy = ty; hand.velX = 0; hand.velY = 0; hand.handSpeed = 0; hand.sz = rz;
    } else {
      var instSpeed = Math.hypot(tx - hand.sx, ty - hand.sy);
      hand.handSpeed += (instSpeed - hand.handSpeed) * 0.3;
      var k = clamp(0.15 + hand.handSpeed * 1.2, 0.15, 0.5);
      var d = clamp(0.25 - hand.handSpeed * 0.9, 0.08, 0.25);
      if (hand.pinchLocked) { k *= 1.6; d *= 0.55; }
      hand.velX += (tx - hand.sx) * k - hand.velX * d;
      hand.velY += (ty - hand.sy) * k - hand.velY * d;
      hand.sx += hand.velX;
      hand.sy += hand.velY;
      hand.sz += (rz - hand.sz) * 0.25;
    }
    hand.lostFrames = 0;
    hand.detected = true;
  }

  /* ---------------- 丢手处理 ---------------- */
  function loseHand(hand) {
    hand.landmarks = null;
    hand.lostFrames++;
    if (hand.lostFrames <= 2 && hand.sx !== null) {   // 1~2帧：速度预测补位
      hand.sx += hand.velX; hand.sy += hand.velY;
      hand.velX *= 0.88; hand.velY *= 0.88;
      return;
    }
    if (hand.lostFrames <= 3) return;
    hand.detected = false;
    hand.pinchLocked = false; hand.lockedFrames = 0;
    hand.pinch -= 0.03; if (hand.pinch < 0) hand.pinch = 0;
    hand.dbFrames = 0; hand.lastState = 0;
  }

  /* ---------------- 双手稳定匹配（防 MediaPipe 顺序跳变） ---------------- */
  function assignHands(detections) {
    // detections: [{tx,ty,lm}]
    var used = [false, false];
    var out = [null, null];
    var pending = [];
    for (var d = 0; d < detections.length; d++) pending.push(d);
    while (pending.length) {
      var best = null, bestDist = Infinity;
      for (var pi = 0; pi < pending.length; pi++) {
        var dd = pending[pi];
        var det = detections[dd];
        for (var s = 0; s < 2; s++) {
          if (used[s]) continue;
          var slot = HANDS[s];
          var dist = slot.sx === null ? 0.25 : Math.hypot(slot.sx - det.tx, slot.sy - det.ty);
          if (dist < bestDist) { bestDist = dist; best = { d: dd, s: s }; }
        }
      }
      if (!best) break;
      used[best.s] = true;
      out[best.s] = detections[best.d].lm;
      pending.splice(pending.indexOf(best.d), 1);
    }
    return out;
  }

  function processResults(results) {
    var detections = [];
    if (results && results.landmarks) {
      for (var hd = 0; hd < results.landmarks.length; hd++) {
        var lm = results.landmarks[hd];
        var cx = clamp((lm[0].x + lm[9].x) / 2, 0.15, 0.85);
        var cy = clamp((lm[0].y + lm[9].y) / 2, 0.15, 0.85);
        detections.push({ tx: clamp((1 - cx - 0.15) / 0.7, 0, 1), ty: clamp((cy - 0.15) / 0.7, 0, 1), lm: lm });
      }
    }
    var assigned = assignHands(detections);
    for (var s = 0; s < 2; s++) {
      if (assigned[s]) processHand(HANDS[s], assigned[s]);
      else loseHand(HANDS[s]);
    }
  }

  /* ---------------- 对外输出 ---------------- */
  var GESTURE = {
    ready: false,          // MediaPipe + 摄像头就绪
    usingCamera: false,    // 摄像头流已开启
    hands: HANDS,
    get activeHands() { return this.hands.filter(function (h) { return h.detected; }); },
    _dbg: function () {
      console.log('[gesture]', HANDS.map(function (h) {
        return h.detected
          ? 'pinch=' + h.pinch.toFixed(2) + ' locked=' + h.pinchLocked +
            ' pos=(' + h.sx.toFixed(2) + ',' + h.sy.toFixed(2) + ',' + h.sz.toFixed(2) + ')'
          : 'none';
      }).join(' | '));
    }
  };
  window.GESTURE = GESTURE;

  /* ---------------- 预览小窗（镜像视频 + 双手骨架 + 捏合%） ---------------- */
  function drawPreview() {
    if (!previewCtx) return;
    var pw = 160, ph = 120;
    previewCtx.clearRect(0, 0, pw, ph);
    if (GESTURE.usingCamera && video.readyState >= 2) {
      previewCtx.save();
      previewCtx.scale(-1, 1);
      previewCtx.drawImage(video, -pw, 0, pw, ph);
      previewCtx.restore();
    }
    var anyHand = false;
    var dimmed = false;
    HANDS.forEach(function (hand) {
      if (!hand.landmarks) return;
      anyHand = true;
      if (hand.pinch > 0.8) dimmed = true;
      var lm = hand.landmarks;
      function mpx(x) { return x * pw; }
      function mpy(y) { return y * ph; }
      var r = (255 - hand.pinch * 75) | 0, g = (180 + hand.pinch * 50) | 0, b = (200 - hand.pinch * 150) | 0;
      previewCtx.strokeStyle = 'rgba(' + r + ',' + g + ',' + b + ',0.7)';
      previewCtx.lineWidth = 1;
      for (var ci = 0; ci < HAND_CONNECTIONS.length; ci++) {
        var a = lm[HAND_CONNECTIONS[ci][0]], bb = lm[HAND_CONNECTIONS[ci][1]];
        previewCtx.beginPath();
        previewCtx.moveTo(mpx(a.x), mpy(a.y));
        previewCtx.lineTo(mpx(bb.x), mpy(bb.y));
        previewCtx.stroke();
      }
      for (var li = 0; li < 21; li++) {
        previewCtx.beginPath();
        previewCtx.arc(mpx(lm[li].x), mpy(lm[li].y), 2, 0, Math.PI * 2);
        previewCtx.fillStyle = (li === 4 || li === 8) ? '#ff4081' : 'rgba(0,255,200,0.8)';
        previewCtx.fill();
      }
      previewCtx.font = '9px monospace';
      previewCtx.fillStyle = '#fff';
      previewCtx.textAlign = 'center';
      previewCtx.fillText((hand.pinch * 100 | 0) + '%', mpx(lm[8].x), mpy(lm[8].y) - 8);
    });
    if (preview) preview.classList.toggle('dimmed', dimmed);
    if (!anyHand) {
      previewCtx.font = '10px monospace';
      previewCtx.fillStyle = 'rgba(255,255,255,0.6)';
      previewCtx.textAlign = 'center';
      previewCtx.fillText(GESTURE.ready ? '未检测到手' : '模型加载中...', pw / 2, ph / 2);
    }
  }

  /* ---------------- 幽灵手（?debug，无摄像头无头驱动） ---------------- */
  function synthLandmarks(px, py, pz) {
    var lms = [];
    for (var i = 0; i < 21; i++) {
      lms.push({ x: px + (i % 5) * 0.03 - 0.06, y: py + Math.floor(i / 5) * 0.035 - 0.07, z: pz + Math.sin(i) * 0.05 });
    }
    return lms;
  }
  var __ghostStep = 0;
  function stepGhost() {
    var st = __ghostStep++;
    var t = st / 60;   // 按真实帧节奏推进（headless / 演示均可复现）
    var a = t * 0.6;

    // 手A：小振幅 Lissajous 扫星云中心（±0.12 归一化 ≈ 世界 ±15，正好覆盖星云主体）。
    // 每 4s 捏合 1.3s → 反复抓星/拖拽/释放，演示塑形成型
    handA.detected = true;
    handA.sx = 0.5 + 0.12 * Math.sin(a);
    handA.sy = 0.5 + 0.10 * Math.cos(a * 1.4);
    handA.sz = 0.08 * Math.sin(a * 0.7);
    var ph = t % 4;
    handA.pinch += ((ph < 1.3 ? 1 : 0) - handA.pinch) * 0.3;
    handA.pinchLocked = ph < 1.3;
    handA.landmarks = synthLandmarks(handA.sx, handA.sy, handA.sz);

    // 手B：t>7s 出现，仅 t 8.0~8.8s 短暂握拳 → 与手A的锁窗(8%4=0<1.3)重叠 → 双拳切模式一次
    if (t > 7) {
      handB.detected = true;
      handB.sx = 0.6 + 0.08 * Math.sin(t * 1.3);
      handB.sy = 0.5 + 0.06 * Math.cos(t * 1.7);
      handB.sz = 0;
      var bLocked = t >= 8.0 && t < 8.8;
      handB.pinch = bLocked ? 1 : 0;
      handB.pinchLocked = bLocked;
      handB.landmarks = synthLandmarks(handB.sx, handB.sy, handB.sz);
    } else {
      handB.detected = false; handB.pinchLocked = false; handB.landmarks = null; handB.pinch = 0;
    }
  }

  /* ---------------- 主循环 ---------------- */
  var _frame = 0;
  function feedFrame() {
    if (debugMode) {
      stepGhost();
    } else if (GESTURE.usingCamera && GESTURE.ready) {
      try {
        var results = handLandmarker.detectForVideo(video, performance.now());
        processResults(results);
      } catch (e) { /* 单帧检测失败忽略 */ }
    }
    drawPreview();
    if (debugMode && (++_frame % 60 === 0)) GESTURE._dbg();
    requestAnimationFrame(feedFrame);
  }

  /* ---------------- 初始化 ---------------- */
  if (noHands) {
    setStatus('已禁用手势\n纯动画模式运行中', true);
    fadeStatus();
    return;
  }
  if (debugMode) {
    GESTURE.ready = true;          // 幽灵手驱动，不需要摄像头
    setStatus('调试模式：幽灵手驱动');
    fadeStatus();
    feedFrame();
    return;
  }

  (async function initCamera() {
    // ── 摄像头权限 ──
    setStatus('请求摄像头权限...');
    try {
      var stream = await Promise.race([
        navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } }),
        new Promise(function (_, reject) { setTimeout(function () { reject(new Error('timeout')); }, 15000); })
      ]);
      video.srcObject = stream;
      await video.play();
      GESTURE.usingCamera = true;
    } catch (e) {
      setStatus(e.message === 'timeout' ? '摄像头超时\n纯动画模式运行中' : '摄像头权限未开启\n纯动画模式运行中', true);
      fadeStatus();
      return;                       // GESTURE.ready=false → app.js 纯动画
    }

    // ── 加载 MediaPipe Tasks Vision（双 CDN 兜底） ──
    setStatus('加载手势模型...');
    var CDN_LIST = [
      'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/vision_bundle.mjs',
      'https://unpkg.com/@mediapipe/tasks-vision@0.10.18/vision_bundle.mjs'
    ];
    var visionModule = null;
    for (var cdi = 0; cdi < CDN_LIST.length; cdi++) {
      try { visionModule = await import(CDN_LIST[cdi]); break; } catch (e) {}
    }
    if (!visionModule || !visionModule.HandLandmarker) {
      setStatus('手势模型加载失败\n纯动画模式运行中', true);
      GESTURE.usingCamera = false;
      fadeStatus();
      return;
    }
    var FilesetResolver = visionModule.FilesetResolver;
    var HandLandmarker = visionModule.HandLandmarker;

    var vision = null;
    try {
      vision = await FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm');
    } catch (e) {
      setStatus('手势模型加载失败\n纯动画模式运行中', true);
      GESTURE.usingCamera = false;
      fadeStatus();
      return;
    }

    var modelURL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
    var makeOpts = function (delegate) {
      return {
        baseOptions: { modelAssetPath: modelURL, delegate: delegate },
        runningMode: 'VIDEO', numHands: 2,
        minHandDetectionConfidence: 0.5, minTrackingConfidence: 0.3
      };
    };
    try { handLandmarker = await HandLandmarker.createFromOptions(vision, makeOpts('GPU')); }
    catch (e) {
      try { handLandmarker = await HandLandmarker.createFromOptions(vision, makeOpts('CPU')); }
      catch (e2) {
        setStatus('手势模型加载失败\n纯动画模式运行中', true);
        GESTURE.usingCamera = false;
        fadeStatus();
        return;
      }
    }

    GESTURE.ready = true;
    setStatus('就绪');
    fadeStatus();
    feedFrame();
  })();
})();
