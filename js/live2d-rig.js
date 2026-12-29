/**
 * live2d-rig.js - 零依賴 WebGL 關節骨架網格角色動畫引擎（Live2D 風格）
 *
 * 透過 36×48 細分連續三角網格，將無邊框透明去背角色拆解為多個獨立連動關節：
 *   1. 腰部／重心樞軸 (Waist sway)：緩慢站姿鐘擺微晃
 *   2. 胸腔／呼吸 (Chest breath)：自然吸氣擴張與微抬雙肩
 *   3. 頸部／頭部關節 (Head tilt & speaking nod)：獨立微歪頭、說話時輕微點頭韻律
 *   4. 左右髮絲與絲帶 (Hair & ribbons wind wave)：獨立行波微風飄動
 *   5. 手臂／卷軸／衣袖 (Arms & scroll float)：與呼吸錯相的溫柔浮動與袖擺波紋
 *   6. 滑鼠／觸控視線微追蹤 (Pointer gaze parallax)
 *   7. 情緒切換平滑交叉淡化 (450ms WebGL fragment crossfade，零閃爍不重建 DOM)
 *
 * 若環境不支援 WebGL，自動退回 2D Canvas 條帶波動渲染。
 * 若使用者於「換角」載入 Google Flow 影片（.mp4/.webm），則以無邊框羽化影片播放。
 */

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1e-6)));
  return t * t * (3 - 2 * t);
}

function rotatePoint(px, py, cx, cy, angle) {
  const dx = px - cx;
  const dy = py - cy;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [cx + dx * c - dy * s, cy + dx * s + dy * c];
}

const VERT_SRC = `
  attribute vec2 aPos;
  attribute vec2 aUv;
  varying vec2 vUv;
  void main() {
    vUv = aUv;
    gl_Position = vec4(aPos, 0.0, 1.0);
  }
`;

const FRAG_SRC = `
  precision mediump float;
  varying vec2 vUv;
  uniform sampler2D uTexPrev;
  uniform sampler2D uTexCurr;
  uniform float uBlend;
  uniform float uFeatherEdge;
  void main() {
    vec4 prevCol = texture2D(uTexPrev, vUv);
    vec4 currCol = texture2D(uTexCurr, vUv);
    vec4 col = mix(prevCol, currCol, uBlend);
    // 底部柔和漸隱，讓半身去背角色無縫融入畫布背景
    float bottomFade = smoothstep(1.0, 0.87, vUv.y);
    float edgeMask = 1.0;
    if (uFeatherEdge > 0.5) {
      float dx = smoothstep(0.0, 0.04, vUv.x) * smoothstep(1.0, 0.96, vUv.x);
      float dy = smoothstep(0.0, 0.04, vUv.y);
      edgeMask = dx * dy;
    }
    float alpha = col.a * bottomFade * edgeMask;
    gl_FragColor = vec4(col.rgb * alpha, alpha);
  }
`;

function compileShader(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

function createProgram(gl, vsSrc, fsSrc) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) return null;
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

/**
 * 計算任一網格節點 (u, v) ∈ [0,1]×[0,1] 在時間 t 的關節變形後位置
 */
function deformNode(u, v, t, gazeX, gazeY, speakWeight) {
  // 留一點邊距避免擺動時裁切髮絲與袖口
  const padX = 0.06;
  const padTop = 0.04;
  const padBottom = 0.01;
  let x = padX + u * (1 - padX * 2);
  let y = padTop + v * (1 - padTop - padBottom);

  // 1) 腰部重心樞軸微晃（越上方擺幅越明顯）
  const waistInfluence = smoothstep(0.98, 0.25, v);
  const waistAngle = Math.sin(t * 1.15) * 0.024 + Math.sin(t * 0.58) * 0.01;
  [x, y] = rotatePoint(x, y, 0.5, 0.96, waistAngle * waistInfluence);
  x += Math.sin(t * 1.15) * 0.008 * waistInfluence;

  // 2) 胸腔呼吸起伏與肩膀微抬
  const breath = Math.sin(t * 1.72);
  const chestRadial = Math.exp(-(((u - 0.5) * (u - 0.5)) / 0.14 + ((v - 0.55) * (v - 0.55)) / 0.09));
  const shoulderLift = smoothstep(0.84, 0.34, v) * smoothstep(0.08, 0.28, v);
  x += (u - 0.5) * breath * 0.016 * chestRadial;
  y -= breath * 0.009 * (chestRadial * 0.9 + shoulderLift * 0.55);

  // 3) 頸部／頭部關節（對齊角色臉部與頸部樞軸 0.50, 0.34）
  const headWeight = smoothstep(0.42, 0.22, v) * (1 - smoothstep(0.18, 0.42, Math.abs(u - 0.52)));
  const headTilt = Math.sin(t * 1.38 + 0.5) * 0.036 + gazeX * 0.032;
  const headNod = Math.sin(t * 2.25) * 0.004 + speakWeight * Math.sin(t * 5.8) * 0.009;
  [x, y] = rotatePoint(x, y, 0.5, 0.34, headTilt * headWeight);
  x += gazeX * 0.014 * headWeight;
  y += (gazeY * 0.009 + headNod) * headWeight;

  // 4) 左側飄逸長髮與右側碎髮獨立微風行波
  const leftHairZone = smoothstep(0.46, 0.06, u) * smoothstep(0.1, 0.24, v) * smoothstep(0.76, 0.44, v);
  const rightHairZone = smoothstep(0.56, 0.88, u) * smoothstep(0.1, 0.24, v) * smoothstep(0.68, 0.38, v);
  const hairWaveL = Math.sin(t * 2.45 - v * 6.5) * 0.018 + Math.sin(t * 3.85 - v * 9.0 + u * 5.0) * 0.007;
  const hairWaveR = Math.sin(t * 2.25 - v * 6.0 + 1.1) * 0.013 + Math.sin(t * 3.6 - v * 8.5 - u * 4.0) * 0.005;
  x += hairWaveL * leftHairZone + hairWaveR * rightHairZone;
  y += Math.abs(hairWaveL) * 0.16 * leftHairZone + Math.abs(hairWaveR) * 0.16 * rightHairZone;

  // 5) 頭頂白色髮帶飄尾獨立輕揚
  const ribbonTip = smoothstep(0.4, 0.14, v) * smoothstep(0.14, 0.42, 0.5 - u);
  x += Math.sin(t * 2.85 + u * 7.5) * 0.015 * ribbonTip;
  y += Math.cos(t * 2.2 + u * 5.5) * 0.008 * ribbonTip;

  // 6) 手臂／展開卷軸／廣袖獨立浮動（與胸腔呼吸錯相）
  const armsPhase = Math.sin(t * 1.48 - 1.1);
  const scrollHandsZone = smoothstep(0.38, 0.56, v) * smoothstep(0.86, 0.68, v) * smoothstep(0.36, 0.52, u);
  const wideSleeveLeft = smoothstep(0.46, 0.05, u) * smoothstep(0.46, 0.66, v);
  const sleeveRight = smoothstep(0.58, 0.88, u) * smoothstep(0.46, 0.68, v);
  y -= armsPhase * 0.009 * scrollHandsZone;
  x += Math.sin(t * 1.9 - v * 4.5) * 0.017 * wideSleeveLeft;
  x += Math.sin(t * 1.85 - v * 4.2 + 1.3) * 0.012 * sleeveRight;

  // 7) 視線微幅整體視差
  x += gazeX * 0.006 * waistInfluence;
  y += gazeY * 0.004 * waistInfluence;

  return [x, y];
}

export function createLive2DCharacterRig(containerEl, { initialSrc, mediaType = 'image', maxHeight = 470 } = {}) {
  if (!containerEl) {
    return { setAsset() {}, setSpeaking() {}, destroy() {} };
  }

  containerEl.innerHTML = '';
  containerEl.classList.add('frameless-character-stage');

  const canvas = document.createElement('canvas');
  canvas.className = 'frameless-rig-canvas';
  canvas.setAttribute('aria-label', '動態奇門導師角色');
  containerEl.appendChild(canvas);

  let videoEl = null;
  let currentSrc = '';
  let currentType = mediaType;
  let speakingTarget = 0;
  let speakWeight = 0;
  let gazeTargetX = 0;
  let gazeTargetY = 0;
  let gazeX = 0;
  let gazeY = 0;
  let rafId = null;
  let alive = true;
  let imgAspect = 0.75; // 預設 3:4

  // Pointer gaze tracking (global gentle response)
  const onPointerMove = (e) => {
    const cx = window.innerWidth / 2;
    const cy = window.innerHeight * 0.35;
    gazeTargetX = Math.max(-1, Math.min(1, (e.clientX - cx) / Math.max(240, cx)));
    gazeTargetY = Math.max(-1, Math.min(1, (e.clientY - cy) / Math.max(240, cy)));
  };
  const onPointerLeave = () => {
    gazeTargetX = 0;
    gazeTargetY = 0;
  };
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  document.addEventListener('pointerleave', onPointerLeave);

  // Build mesh topology (36 cols × 48 rows)
  const COLS = 36;
  const ROWS = 48;
  const vertCount = (COLS + 1) * (ROWS + 1);
  const posArr = new Float32Array(vertCount * 2);
  const uvArr = new Float32Array(vertCount * 2);
  const indices = [];

  for (let r = 0; r <= ROWS; r++) {
    for (let c = 0; c <= COLS; c++) {
      const idx = r * (COLS + 1) + c;
      uvArr[idx * 2] = c / COLS;
      uvArr[idx * 2 + 1] = r / ROWS;
    }
  }
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const a = r * (COLS + 1) + c;
      const b = a + 1;
      const d = a + (COLS + 1);
      const e = d + 1;
      indices.push(a, d, b, b, d, e);
    }
  }

  // Try WebGL first, graceful fallback to 2D Canvas
  const gl = canvas.getContext('webgl', {
    alpha: true,
    antialias: true,
    premultipliedAlpha: true
  }) || canvas.getContext('experimental-webgl', { alpha: true });

  const prog = gl ? createProgram(gl, VERT_SRC, FRAG_SRC) : null;
  let glState = null;
  let ctx2d = null;
  let imgPrev = null;
  let imgCurr = null;
  let blendStart = 0;
  let blendDuration = 460;
  let uBlend = 1;

  function sizeCanvas() {
    const parentW = containerEl.clientWidth || 380;
    const h = Math.min(maxHeight, Math.max(300, Math.round(window.innerHeight * 0.48)));
    const w = Math.min(parentW, Math.round(h * Math.max(0.72, imgAspect * 1.14)));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    if (gl && prog) {
      gl.viewport(0, 0, canvas.width, canvas.height);
    }
  }

  function createEmptyTexture() {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
    return tex;
  }

  if (gl && prog) {
    gl.useProgram(prog);
    const posBuf = gl.createBuffer();
    const uvBuf = gl.createBuffer();
    const idxBuf = gl.createBuffer();

    gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
    gl.bufferData(gl.ARRAY_BUFFER, uvArr, gl.STATIC_DRAW);
    const aUv = gl.getAttribLocation(prog, 'aUv');
    gl.enableVertexAttribArray(aUv);
    gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.bufferData(gl.ARRAY_BUFFER, posArr, gl.DYNAMIC_DRAW);
    const aPos = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);

    const texPrev = createEmptyTexture();
    const texCurr = createEmptyTexture();

    gl.uniform1i(gl.getUniformLocation(prog, 'uTexPrev'), 0);
    gl.uniform1i(gl.getUniformLocation(prog, 'uTexCurr'), 1);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    glState = {
      posBuf,
      texPrev,
      texCurr,
      uBlendLoc: gl.getUniformLocation(prog, 'uBlend'),
      uFeatherLoc: gl.getUniformLocation(prog, 'uFeatherEdge'),
      hasFirstImage: false
    };
  } else {
    ctx2d = canvas.getContext('2d');
  }

  function showVideo(src) {
    canvas.style.display = 'none';
    if (!videoEl) {
      videoEl = document.createElement('video');
      videoEl.className = 'frameless-rig-video';
      videoEl.autoplay = true;
      videoEl.loop = true;
      videoEl.muted = true;
      videoEl.playsInline = true;
      containerEl.appendChild(videoEl);
    }
    videoEl.style.display = 'block';
    if (videoEl.src !== src) videoEl.src = src;
  }

  function hideVideo() {
    if (videoEl) {
      videoEl.style.display = 'none';
      videoEl.pause();
    }
    canvas.style.display = 'block';
  }

  function uploadTexture(img) {
    if (!glState) return;
    if (!glState.hasFirstImage) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, glState.texPrev);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, glState.texCurr);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      glState.hasFirstImage = true;
      uBlend = 1;
    } else {
      // 交換指標，讓當前幀平滑淡化到新表情
      const tmp = glState.texPrev;
      glState.texPrev = glState.texCurr;
      glState.texCurr = tmp;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, glState.texPrev);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, glState.texCurr);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      blendStart = performance.now();
      uBlend = 0;
    }
  }

  function loadImageAsset(src) {
    hideVideo();
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!alive || currentSrc !== src) return;
      imgAspect = img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 0.75;
      sizeCanvas();
      if (glState) {
        uploadTexture(img);
      } else {
        imgPrev = imgCurr || img;
        imgCurr = img;
        blendStart = performance.now();
        uBlend = imgPrev === imgCurr ? 1 : 0;
      }
    };
    img.src = src;
  }

  function setAsset(src, nextType = 'image') {
    if (!src) return;
    if (src === currentSrc && nextType === currentType) return;
    currentSrc = src;
    currentType = nextType;
    if (nextType === 'video') {
      showVideo(src);
    } else {
      loadImageAsset(src);
    }
  }

  function setSpeaking(flag) {
    speakingTarget = flag ? 1 : 0;
  }

  function renderWebGL(t, now) {
    if (!glState || !glState.hasFirstImage) return;
    if (uBlend < 1) {
      uBlend = Math.min(1, (now - blendStart) / blendDuration);
      uBlend = uBlend * uBlend * (3 - 2 * uBlend);
    }

    for (let r = 0; r <= ROWS; r++) {
      const v = r / ROWS;
      for (let c = 0; c <= COLS; c++) {
        const u = c / COLS;
        const idx = r * (COLS + 1) + c;
        const [dx, dy] = deformNode(u, v, t, gazeX, gazeY, speakWeight);
        // 轉回 WebGL NDC [-1, 1]（注意 Y 軸翻轉）
        posArr[idx * 2] = dx * 2 - 1;
        posArr[idx * 2 + 1] = 1 - dy * 2;
      }
    }

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindBuffer(gl.ARRAY_BUFFER, glState.posBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, posArr);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, glState.texPrev);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, glState.texCurr);
    gl.uniform1f(glState.uBlendLoc, uBlend);
    gl.uniform1f(glState.uFeatherLoc, 1.0);
    gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
  }

  function renderCanvas2DFallback(t, now) {
    if (!ctx2d || !imgCurr) return;
    if (uBlend < 1) {
      uBlend = Math.min(1, (now - blendStart) / blendDuration);
    }
    const w = canvas.width;
    const h = canvas.height;
    ctx2d.clearRect(0, 0, w, h);

    const drawWaveImg = (img, alpha) => {
      if (!img || alpha <= 0.01) return;
      ctx2d.save();
      ctx2d.globalAlpha = alpha;
      const strips = 36;
      const sh = img.naturalHeight / strips;
      const dh = h / strips;
      for (let i = 0; i < strips; i++) {
        const v = i / strips;
        const [dx, dy] = deformNode(0.5, v, t, gazeX, gazeY, speakWeight);
        const shiftX = (dx - 0.5) * w * 1.4;
        const shiftY = (dy - (0.04 + v * 0.95)) * h;
        ctx2d.drawImage(img, 0, i * sh, img.naturalWidth, sh + 1, shiftX, i * dh + shiftY, w, dh + 1);
      }
      ctx2d.restore();
    };

    if (uBlend < 1 && imgPrev) drawWaveImg(imgPrev, 1 - uBlend);
    drawWaveImg(imgCurr, uBlend);
  }

  const startMs = performance.now();
  function frame(now) {
    if (!alive) return;
    const t = (now - startMs) * 0.001;
    gazeX += (gazeTargetX - gazeX) * 0.06;
    gazeY += (gazeTargetY - gazeY) * 0.06;
    speakWeight += (speakingTarget - speakWeight) * 0.08;

    if (currentType !== 'video') {
      if (glState) renderWebGL(t, now);
      else renderCanvas2DFallback(t, now);
    }
    rafId = requestAnimationFrame(frame);
  }

  sizeCanvas();
  window.addEventListener('resize', sizeCanvas);
  if (initialSrc) setAsset(initialSrc, mediaType);
  rafId = requestAnimationFrame(frame);

  return {
    setAsset,
    setSpeaking,
    destroy() {
      alive = false;
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', sizeCanvas);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerleave', onPointerLeave);
      if (glState && gl) {
        gl.deleteTexture(glState.texPrev);
        gl.deleteTexture(glState.texCurr);
        gl.deleteBuffer(glState.posBuf);
      }
      if (videoEl) videoEl.pause();
    }
  };
}
