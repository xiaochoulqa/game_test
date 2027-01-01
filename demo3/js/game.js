/* 云海疾走 · 三道无尽跑酷变道躲避（复用同一蛋仔角色） */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const S = window.gameSound;
  const clamp = THREE.MathUtils.clamp;
  const LANES = [-2.4, 0, 2.4];
  const GRAVITY = 26, JUMP_V = 10.4, JUMP_DUR = 2 * JUMP_V / GRAVITY;

  let renderer, scene, camera, eggy, texGlow;
  let skyU = null, hemi = null, sun = null, starU = null;
  // 天空主题随奔跑时间轮转：默认薄荷晴空（与 demo2 的蜜桃黄昏不同），渐变到暖阳/暮色/星夜再循环
  const SKY_THEMES = [
    { top: 0x3f8fb8, mid: 0x9ad9d0, bottom: 0xf0f4de, fog: 0xcfe6dc, hemi: 0xe4f6ee, sun: 0xfff2cc, star: 0.00 }, // 薄荷晴空（默认）
    { top: 0x3a7fd0, mid: 0x8ec6f0, bottom: 0xf2e6d8, fog: 0xd0dced, hemi: 0xe4eeff, sun: 0xfff0d0, star: 0.00 }, // 晴蓝云海
    { top: 0x4e86c6, mid: 0xf2be86, bottom: 0xfbe3bd, fog: 0xeed2b2, hemi: 0xffe8cc, sun: 0xffd79a, star: 0.00 }, // 蜜金午后
    { top: 0x4b4a8c, mid: 0xd47a9c, bottom: 0xf6b8a0, fog: 0xc28ba0, hemi: 0xf0c8d8, sun: 0xffb8a0, star: 0.35 }, // 玫紫暮光
    { top: 0x131a40, mid: 0x3d3878, bottom: 0x8e6490, fog: 0x48406e, hemi: 0x9ea2c8, sun: 0xc4a4c4, star: 0.98 }, // 星夜航道
  ];
  const SKY_PHASE = 40; // 每套主题驻留约 28s + 平滑过渡 12s
  let state = 'title', skinIndex = +(localStorage.getItem('skyEggySkin') || 0);
  let perf = 0, last = 0, elapsed = 0, dist = 0, speed = 11, toastTimer = 0;
  let lane = 1, px = 0, py = 0, vy = 0, grounded = true, turnYaw = 0, turnRoll = 0, swipeTipTimer = 0, airT = 0;
  let spinYaw = 0; // 当前跳跃已转角度 [0, 2π]，落地归零与转满 360° 完全等价
  let speedMile = 1; // 已播报过的速度里程碑（2× / 3× / 4× / 5×）
  let spawnTimer = 0, spawnInterval = 0.92, lastSafeLane = 1, lastRowDouble = false;
  let bgmTipTimer = 0;
  function setBgmTip(state) {
    const el = $('bgm-tip'), txt = $('bgm-tip-text');
    el.classList.remove('ready', 'error');
    if (state === 'loading') {
      txt.textContent = '背景音乐加载中…';
      el.classList.add('show');
    } else if (state === 'ready') {
      txt.textContent = '♪ 音乐已就绪';
      el.classList.add('show', 'ready');
      bgmTipTimer = 1.6;
    } else if (state === 'error') {
      txt.textContent = '背景音乐加载失败';
      el.classList.add('show', 'error');
      bgmTipTimer = 2.6;
    } else {
      el.classList.remove('show');
    }
  }
  let isTouch = window.matchMedia('(pointer:coarse)').matches;
  let stats = { score: 0, dew: 0, combo: 0 };
  let best = +(localStorage.getItem('skyEggyDashBest') || 0);
  let tiles = [], objects = [], cloudGroups = [], motes = null;

  function radialTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
  }
  function seeded(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  const _cA = new THREE.Color(), _cB = new THREE.Color();
  function applySky(elapsed) {
    if (!skyU) return;
    const N = SKY_THEMES.length;
    const pos = elapsed / SKY_PHASE;
    const idx = Math.floor(pos) % N;
    const f = pos - Math.floor(pos);
    const t = f * f * (3 - 2 * f);
    const a = SKY_THEMES[idx], b = SKY_THEMES[(idx + 1) % N];
    skyU.uTop.value.copy(_cA.setHex(a.top)).lerp(_cB.setHex(b.top), t);
    skyU.uMid.value.copy(_cA.setHex(a.mid)).lerp(_cB.setHex(b.mid), t);
    skyU.uBottom.value.copy(_cA.setHex(a.bottom)).lerp(_cB.setHex(b.bottom), t);
    scene.fog.color.copy(_cA.setHex(a.fog)).lerp(_cB.setHex(b.fog), t);
    hemi.color.copy(_cA.setHex(a.hemi)).lerp(_cB.setHex(b.hemi), t);
    sun.color.copy(_cA.setHex(a.sun)).lerp(_cB.setHex(b.sun), t);
    if (starU) starU.uOpacity.value = (a.star + (b.star - a.star) * t) * 0.95;
  }

  function init() {
    const canvas = $('scene');
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;

    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0xdfb8b8, 0.012);
    camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 500);
    camera.position.set(0, 4.6, 9.2);
    camera.lookAt(0, 1.1, -8);

    texGlow = radialTexture();
    buildScene();
    applySky(0);

    window.createEggy(renderer).then((e) => {
      eggy = e; scene.add(eggy.root);
      eggy.setVariant(skinIndex); eggy.setWaveLoop(true); eggy.playWave();
      buildSkinChips();
      $('load-text').textContent = '云道已铺开';
      setTimeout(() => { show('loading', false); show('title', true); state = 'title'; }, 300);
    });
    bindUI();
    window.addEventListener('resize', onResize);
    last = performance.now();
    requestAnimationFrame(loop);
  }

  function buildScene() {
    // 天空
    const sky = new THREE.Mesh(new THREE.SphereGeometry(320, 28, 18), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { uTop: { value: new THREE.Color(0x527fb8) }, uMid: { value: new THREE.Color(0xee9e8c) }, uBottom: { value: new THREE.Color(0xfbdcc2) } },
      vertexShader: `varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `varying vec3 vD; uniform vec3 uTop,uMid,uBottom;
        void main(){ float h=normalize(vD).y; vec3 c=h>0.0?mix(uMid,uTop,pow(clamp(h,0.0,1.0),0.7)):mix(uMid,uBottom,pow(clamp(-h,0.0,1.0),0.6));
          gl_FragColor=vec4(c,1.0); }`,
    }));
    sky.frustumCulled = false; scene.add(sky);
    skyU = sky.material.uniforms;

    // 星空（夜间主题渐显）
    const sc = 220, sp = new Float32Array(sc * 3);
    for (let i = 0; i < sc; i++) {
      const th = seeded(i * 3) * Math.PI * 2, ph = Math.acos(seeded(i * 7) * 1.7 - 0.7);
      sp[i * 3] = Math.sin(ph) * Math.cos(th) * 260;
      sp[i * 3 + 1] = Math.cos(ph) * 260;
      sp[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * 260;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    starU = { uOpacity: { value: 0 }, uTime: { value: 0 } };
    const stars = new THREE.Points(sg, new THREE.ShaderMaterial({
      uniforms: starU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying float vB; uniform float uTime;
        void main(){ vB=0.55+0.45*sin(uTime*1.8+position.x*0.3+position.z*0.2);
          gl_PointSize=2.2; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `uniform float uOpacity; varying float vB;
        void main(){ float d=length(gl_PointCoord-0.5); float a=smoothstep(0.5,0.1,d)*vB*uOpacity;
          if(a<0.01)discard; gl_FragColor=vec4(1.0,0.96,0.86,a); }`,
    }));
    stars.frustumCulled = false; scene.add(stars);

    hemi = new THREE.HemisphereLight(0xffe4cc, 0x8a7290, 0.72); scene.add(hemi);
    sun = new THREE.DirectionalLight(0xffd7a8, 1.2);
    sun.position.set(-14, 24, 10); sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024); sun.shadow.camera.left = -12; sun.shadow.camera.right = 12;
    sun.shadow.camera.top = 12; sun.shadow.camera.bottom = -12; sun.shadow.camera.far = 70;
    sun.shadow.bias = -0.0006; scene.add(sun); scene.add(sun.target);

    // 三条浮空石道（分段循环滚动）
    const tileLen = 6, tileCount = 18;
    const tileMat = new THREE.MeshStandardMaterial({ color: 0x9fd9b4, roughness: 0.9 });
    const tileHi = new THREE.MeshStandardMaterial({ color: 0xbce8c8, roughness: 0.88 });
    const sideMat = new THREE.MeshStandardMaterial({ color: 0xc59a84, roughness: 0.95, flatShading: true });
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xfff2dc, transparent: true, opacity: 0.5 });
    for (let i = 0; i < tileCount; i++) {
      const g = new THREE.Group();
      for (let l = 0; l < 3; l++) {
        const laneG = new THREE.Group();
        const cap = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.32, tileLen - 0.18), tileMat);
        cap.position.y = -0.16; cap.receiveShadow = true; laneG.add(cap);
        const top = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.05, tileLen - 0.3), tileHi);
        top.position.y = 0.015; top.receiveShadow = true; laneG.add(top);
        const under = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.6, 6), sideMat);
        under.rotation.x = Math.PI; under.position.y = -1.1; laneG.add(under);
        laneG.position.x = LANES[l];
        g.add(laneG);
      }
      // 路面分隔微光
      [-1.2, 1.2].forEach((x) => {
        const line = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.02, tileLen - 0.5), lineMat);
        line.position.set(x, 0.05, 0); g.add(line);
      });
      g.position.z = 6 - i * tileLen;
      scene.add(g); tiles.push(g);
    }
    const trackSpan = tileCount * tileLen;
    tiles._span = trackSpan;

    // 云与远景浮岛
    const cloudGeo = new THREE.SphereGeometry(1, 10, 8);
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xfff3ec, roughness: 1, transparent: true, opacity: 0.8 });
    const cloudMatP = new THREE.MeshStandardMaterial({ color: 0xf7d5d6, roughness: 1, transparent: true, opacity: 0.66 });
    for (let i = 0; i < 30; i++) {
      const cg = new THREE.Group();
      const n = 3 + Math.floor(seeded(i + 2) * 3);
      for (let j = 0; j < n; j++) {
        const m = new THREE.Mesh(cloudGeo, j % 3 === 0 ? cloudMatP : cloudMat);
        const s = 1.5 + seeded(i * 11 + j * 3) * 2.4;
        m.scale.set(s * 1.7, s * 0.55, s * 1.2);
        m.position.set((j - n / 2) * 1.5, seeded(i * 7 + j) * 0.4, (seeded(i * 5 + j) - 0.5) * 1.2);
        cg.add(m);
      }
      const side = i % 2 ? 1 : -1;
      cg.position.set(side * (10 + seeded(i * 3) * 22), -4 + seeded(i * 9) * 16, 10 - i * 5.5);
      cg.userData.baseY = cg.position.y; cg.userData.phase = seeded(i * 13) * 6.28;
      scene.add(cg); cloudGroups.push(cg);
    }
    // 漂浮微光
    const mc = 260, mp = new Float32Array(mc * 3), mph = new Float32Array(mc);
    for (let i = 0; i < mc; i++) {
      mp[i * 3] = (seeded(i * 3) - 0.5) * 28;
      mp[i * 3 + 1] = -1 + seeded(i * 7) * 12;
      mp[i * 3 + 2] = 8 - seeded(i * 11) * 110;
      mph[i] = seeded(i * 13) * 6.28;
    }
    const mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.BufferAttribute(mp, 3));
    mg.setAttribute('aPhase', new THREE.BufferAttribute(mph, 1));
    motes = new THREE.Points(mg, new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uMap: { value: texGlow } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute float aPhase; uniform float uTime; varying float vA;
        void main(){ vec3 p=position; p.y+=sin(uTime*0.8+aPhase)*0.6; vA=0.35+0.3*sin(uTime*1.8+aPhase);
          vec4 mv=modelViewMatrix*vec4(p,1.0); gl_PointSize=(1.6+1.2*sin(aPhase))*(200.0/max(1.0,-mv.z)); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform sampler2D uMap; varying float vA;
        void main(){ float a=texture2D(uMap,gl_PointCoord).a*vA; if(a<0.01)discard; gl_FragColor=vec4(1.0,0.92,0.72,a); }`,
    }));
    scene.add(motes);
  }

  function makeObject(kind, laneIdx) {
    const g = new THREE.Group();
    if (kind === 'dew') {
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0),
        new THREE.MeshStandardMaterial({ color: 0xffe8a2, roughness: 0.2, metalness: 0.12, emissive: 0xf5b23e, emissiveIntensity: 0.55 }));
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: texGlow, color: 0xffd98a, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
      halo.scale.setScalar(1.05); g.add(core, halo);
      g.userData = { kind, lane: laneIdx, y: 0.95 };
    } else if (kind === 'low') {
      // 可跳过的小石栏
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.55, 0.42),
        new THREE.MeshStandardMaterial({ color: 0xb88a76, roughness: 0.9, flatShading: true }));
      bar.position.y = 0.28; bar.castShadow = true; g.add(bar);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.09, 0.5),
        new THREE.MeshStandardMaterial({ color: 0xffe2b0, roughness: 0.7 }));
      cap.position.y = 0.58; g.add(cap);
      g.userData = { kind, lane: laneIdx, height: 0.62 };
    } else {
      // 高石柱，必须变道
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.72, 0),
        new THREE.MeshStandardMaterial({ color: 0x8e738f, roughness: 0.92, flatShading: true }));
      rock.position.y = 0.72; rock.scale.set(1, 1.35, 0.9); rock.castShadow = true; g.add(rock);
      const bud = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6),
        new THREE.MeshStandardMaterial({ color: 0xef7c9f, roughness: 0.6, emissive: 0xef7c9f, emissiveIntensity: 0.12 }));
      bud.position.y = 1.65; g.add(bud);
      g.userData = { kind, lane: laneIdx, height: 1.8 };
    }
    g.position.set(LANES[laneIdx], 0, -78);
    scene.add(g); objects.push(g);
    return g;
  }

  function spawnRow() {
    const d = dist;
    // 按时间间隔生成，5× 高速下两行障碍仍至少留 0.50s 反应/变道时间
    const interval = clamp(0.92 - d * 0.0005, 0.50, 0.92);
    const p = clamp(d / 1400, 0, 1);
    const pattern = Math.random();
    if (pattern < 0.16) {
      // 纯星露行（喘息行）
      const l = Math.floor(Math.random() * 3);
      for (let j = 0; j < 3; j++) { const o = makeObject('dew', l); o.position.z = -78 - j * 1.6; }
      lastRowDouble = false;
    } else if (pattern < 0.70 - p * 0.08 || lastRowDouble) {
      // 单障碍 + 星露：任意一侧都留 2 条道，绝不封路
      const blocked = Math.floor(Math.random() * 3);
      makeObject(Math.random() < 0.55 ? 'high' : 'low', blocked);
      const other = (blocked + 1 + Math.floor(Math.random() * 2)) % 3;
      makeObject('dew', other);
      lastSafeLane = other;
      lastRowDouble = false;
    } else {
      // 双障碍：安全道必须从上一行安全道「相邻或原地」选，最多一次变道即可通过
      const cands = [lastSafeLane - 1, lastSafeLane, lastSafeLane + 1].filter((v) => v >= 0 && v <= 2);
      const safe = cands[Math.floor(Math.random() * cands.length)];
      let lowUsed = false;
      for (let l = 0; l < 3; l++) {
        if (l === safe) { if (Math.random() < 0.6) makeObject('dew', l); }
        else {
          // 至少留一个可跳过的低栏，增加容错
          const kind = (!lowUsed && Math.random() < 0.42) ? 'low' : 'high';
          if (kind === 'low') lowUsed = true;
          makeObject(kind, l);
        }
      }
      lastSafeLane = safe;
      lastRowDouble = true;
    }
    return interval;
  }

  function clearObjects() { objects.forEach((o) => scene.remove(o)); objects = []; }
  function show(id, on) { $(id).classList.toggle('visible', !!on); }
  function showSwipeTip() {
    const tip = $('swipe-tip');
    tip.classList.add('visible'); tip.style.opacity = '1';
    swipeTipTimer = 4.5;
  }
  function hideSwipeTip() { $('swipe-tip').classList.remove('visible'); swipeTipTimer = 0; }
  function syncTouch() { $('touch').classList.toggle('visible', isTouch && state === 'playing'); }
  function toast(msg, dur) { const el = $('toast'); el.textContent = msg; el.classList.add('show'); toastTimer = dur || 1.6; }
  function flash() { const el = $('flash'); el.classList.add('show'); setTimeout(() => el.classList.remove('show'), 90); }
  function buildSkinChips() {
    ['title-skins', 'pause-skins'].forEach((id) => {
      const box = $(id); box.innerHTML = '';
      eggy.variants.forEach((v, i) => {
        const el = document.createElement('div');
        el.className = 'skin-chip' + (i === skinIndex ? ' active' : '');
        el.dataset.skin = i; el.title = v.name;
        el.onclick = () => {
          S.unlock(); S.click(); skinIndex = i; eggy.setVariant(i);
          localStorage.setItem('skyEggySkin', String(i));
          document.querySelectorAll('.skin-chip').forEach((c) => c.classList.toggle('active', +c.dataset.skin === i));
        };
        box.appendChild(el);
      });
    });
  }
  function updateHUD() {
    $('stat-score').textContent = stats.score;
    $('stat-dist').textContent = Math.floor(dist);
    $('stat-speed').textContent = (speed / 11).toFixed(1);
    $('timer').textContent = Math.floor(dist) + 'm';
  }
  function startGame() {
    S.unlock(); S.start(); clearObjects();
    stats = { score: 0, dew: 0, combo: 0 };
    elapsed = 0; dist = 0; speed = 11; spawnTimer = 0; spawnInterval = 0.92; speedMile = 1;
    const sfx = $('speed-fx'); if (sfx) sfx.style.opacity = '0';
    lastSafeLane = 1; lastRowDouble = false;
    applySky(0);
    lane = 1; px = LANES[1]; py = 0; vy = 0; grounded = true; turnYaw = 0; turnRoll = 0; airT = 0;
    spinYaw = 0;
    eggy.setWaveLoop(false); eggy.resetPose();
    eggy.root.position.set(px, py, 0); eggy.root.rotation.set(0, Math.PI, 0);
    state = 'playing';
    show('title', false); show('pause', false); show('result', false);
    $('hud').classList.add('visible');
    if (isTouch) { $('touch').classList.add('visible'); showSwipeTip(); }
    updateHUD(); toast('左右键变道 · 跳跃键起跳，空中转一圈朝你眨眼', 2.2);
  }
  function goHome() {
    S.click(); state = 'title'; clearObjects(); hideSwipeTip(); applySky(0);
    show('pause', false); show('result', false); show('title', true);
    $('hud').classList.remove('visible'); syncTouch();
    py = 0; vy = 0; grounded = true; lane = 1; px = LANES[1]; turnYaw = 0; turnRoll = 0; airT = 0;
    spinYaw = 0;
    eggy.root.position.set(px, 0, 0); eggy.root.rotation.set(0, 0, 0);
    eggy.setWaveLoop(true); eggy.playWave();
  }
  function togglePause() {
    if (state === 'playing') { state = 'paused'; S.pause(); show('pause', true); syncTouch(); S.pauseBgm(); }
    else if (state === 'paused') { state = 'playing'; S.resume(); show('pause', false); syncTouch(); S.resumeBgm(); }
  }
  function moveLane(dir) {
    if (state !== 'playing') return;
    const next = clamp(lane + dir, 0, 2);
    if (next !== lane) { lane = next; S.lane(); }
  }
  function jump() {
    if (state !== 'playing' || !grounded) return;
    vy = JUMP_V; grounded = false; airT = 0;
    spinYaw = 0; // 每次起跳从 0 单调转到 2π
    eggy.triggerJump(); eggy.pulseSquash(0.22); S.jump();
  }
  function endGame() {
    state = 'result'; clearObjects(); hideSwipeTip();
    $('hud').classList.remove('visible'); $('touch').classList.remove('visible');
    const score = stats.score + Math.floor(dist * 0.6);
    const newBest = score > best;
    if (newBest) { best = score; localStorage.setItem('skyEggyDashBest', String(best)); }
    const grade = score >= 1400 ? 'S' : score >= 850 ? 'A' : score >= 420 ? 'B' : 'C';
    $('res-kicker').textContent = '云道到此为止';
    $('res-title').textContent = newBest ? '刷新最高纪录！' : '本轮结算';
    $('grade').textContent = grade;
    $('res-score').textContent = score;
    $('res-dist').textContent = Math.floor(dist) + ' m';
    $('res-dew').textContent = stats.dew;
    $('res-best').textContent = best;
    show('result', true);
    if (newBest) S.record(); else S.over();
    const sfx = $('speed-fx'); if (sfx) sfx.style.opacity = '0';
    spinYaw = 0;
    eggy.resetPose(); eggy.root.rotation.set(0, 0, 0);
  }

  function step(dt) {
    if (!eggy) return;
    if (state === 'playing') {
      elapsed += dt;
      applySky(elapsed);
      speed = 11 + Math.min(44, elapsed * 0.22); // 1.0× → 5.0×（约 200s 达上限）
      dist += speed * dt;
      // 速度里程碑播报（2× / 3× / 4× / 5×）+ 高速时屏幕边缘速度感
      const mile = Math.floor(speed / 11 + 0.0001);
      if (mile > speedMile) {
        speedMile = mile;
        S.speedUp(mile);
        toast('速度提升 · ' + mile + '×！', 1.2);
      }
      const sfx = $('speed-fx');
      if (sfx) sfx.style.opacity = clamp((speed / 11 - 1.6) / 3.4, 0, 0.9).toFixed(2);
      // 变道插值
      px += (LANES[lane] - px) * Math.min(1, dt * 14);
      // 跳跃
      if (!grounded) {
        airT += dt;
        vy -= GRAVITY * dt; py += vy * dt;
        if (py <= 0) {
          py = 0; vy = 0; grounded = true; airT = 0;
          // 落地归零与转满 360° 朝向完全一致，避免大角度累积与任何回弹
          spinYaw = 0;
          eggy.pulseSquash(-0.18); S.land();
        }
      }
      // 石道滚动
      const dz = speed * dt;
      tiles.forEach((t) => {
        t.position.z += dz;
        if (t.position.z > 12) t.position.z -= tiles._span;
      });
      // 生成：按时间间隔，保证高速时也有足够反应距离
      spawnTimer += dt;
      if (spawnTimer >= spawnInterval) { spawnTimer -= spawnInterval; spawnInterval = spawnRow(); }
      // 物件移动与碰撞
      for (let i = objects.length - 1; i >= 0; i--) {
        const o = objects[i];
        const prevZ = o.position.z;
        o.position.z += dz;
        if (o.userData.kind === 'dew') { o.rotation.y += dt * 2.2; o.position.y = 0.95 + Math.sin(perf * 3 + o.position.z * 0.2) * 0.12; }
        else o.rotation.y += dt * 0.35;
        const dLane = Math.abs(o.position.x - px);
        // 5× 高速下做扫掠判定，避免低帧率单帧跨过碰撞窗口
        const sweptHit = Math.min(prevZ, o.position.z) <= 0.72 && Math.max(prevZ, o.position.z) >= -0.72;
        if (dLane < 0.95 && sweptHit) {
          if (o.userData.kind === 'dew') {
            stats.dew++; stats.combo++;
            stats.score += 15 + Math.min(30, stats.combo * 2);
            S.collect(stats.combo); eggy.pulseSquash(0.12);
            scene.remove(o); objects.splice(i, 1); continue;
          } else {
            const hit = o.userData.kind === 'low' ? py < o.userData.height : true;
            if (hit) { flash(); S.crash(); endGame(); return; }
          }
        }
        if (o.position.z > 11) { scene.remove(o); objects.splice(i, 1); }
      }
      updateHUD();
    } else if (state === 'title' || state === 'result') {
      // 标题/结算时石道缓慢流动
      tiles.forEach((t) => { t.position.z += 2.4 * dt; if (t.position.z > 12) t.position.z -= tiles._span; });
      py = 0; vy = 0; grounded = true;
      let diff = 0 - eggy.root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      eggy.root.rotation.set(0, eggy.root.rotation.y + diff * Math.min(1, dt * 3), 0);
    }
    if (motes) motes.material.uniforms.uTime.value = perf;
    if (starU) starU.uTime.value = perf;
    cloudGroups.forEach((c) => { c.position.y = c.userData.baseY + Math.sin(perf * 0.6 + c.userData.phase) * 0.5; });
    if (state === 'playing') {
      // 变道轻微侧倾仅作用地面；空中直接清零偏航与侧倾，彻底隔离欧拉角耦合与歪斜抽搐
      const lateral = LANES[lane] - px;
      if (grounded) {
        const targetYaw = -clamp(lateral * 0.34, -0.72, 0.72);
        const targetRoll = -clamp(lateral * 0.1, -0.22, 0.22);
        turnYaw += (targetYaw - turnYaw) * Math.min(1, dt * 12);
        turnRoll += (targetRoll - turnRoll) * Math.min(1, dt * 10);
      } else {
        turnYaw = 0; turnRoll = 0;
      }
      // 跳跃转圈：预测剩余空中帧数，令最后一帧空中帧进度精确为 1（360°）；
      // 随后 spinYaw 归零与 π + 2π 完全等价，零跳变、无回退、无帧率依赖
      if (!grounded) {
        let y = py, v = vy, k = 0;
        while (y > 0 && k < 200) { v -= GRAVITY * dt; y += v * dt; k++; }
        const u = clamp(airT / Math.max(0.001, airT + (k - 1) * dt), 0, 1);
        const ease = clamp(u + 0.45 * Math.sin(Math.PI * 2 * u) / (Math.PI * 2), 0, 1);
        spinYaw = Math.max(spinYaw, Math.PI * 2 * ease); // 帧率抖动时也只增不减
      }
      eggy.root.position.set(px, py, 0);
      eggy.root.rotation.set(0, Math.PI + turnYaw + spinYaw, turnRoll);
      eggy.update(dt, { speed: 6.5, vy, grounded, finale: false });
    } else {
      eggy.root.position.set(px, 0, 0);
      eggy.update(dt, { speed: 0, vy: 0, grounded: true, finale: false });
    }
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; perf += dt;
    if (eggy) step(dt);
    if (toastTimer > 0) { toastTimer -= dt; if (toastTimer <= 0) $('toast').classList.remove('show'); }
    if (bgmTipTimer > 0) { bgmTipTimer -= dt; if (bgmTipTimer <= 0) $('bgm-tip').classList.remove('show'); }
    if (swipeTipTimer > 0) {
      swipeTipTimer -= dt;
      if (swipeTipTimer <= 0) {
        const tip = $('swipe-tip'); tip.style.opacity = '0';
        setTimeout(() => { if (swipeTipTimer <= 0) tip.classList.remove('visible'); }, 500);
      }
    }
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  }
  function onResize() {
    camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }
  function bindUI() {
    $('btn-start').onclick = startGame;
    $('btn-again').onclick = startGame;
    $('btn-resume').onclick = togglePause;
    $('btn-restart-pause').onclick = startGame;
    $('btn-pause').onclick = togglePause;
    $('btn-home').onclick = goHome;
    $('btn-home-result').onclick = goHome;
    $('touch-left').onclick = () => moveLane(-1);
    $('touch-right').onclick = () => moveLane(1);
    $('touch-jump').onclick = jump;
    const mute = () => { S.setMuted(!S.muted); localStorage.setItem('skyEggyMute', S.muted ? '1' : '0'); syncMute(); };
    $('btn-mute').onclick = mute; $('btn-mute-title').onclick = mute;
    if (localStorage.getItem('skyEggyMute') === '1') S.setMuted(true);
    syncMute();
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') togglePause();
      if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') moveLane(-1);
      if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') moveLane(1);
      if (e.code === 'Space') { if (state === 'playing') jump(); else if (state === 'title') startGame(); }
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    });
    // 首次任意交互即解锁并循环播放 BGM（浏览器自动播放策略）
    const firstUnlock = () => { S.unlock(); window.removeEventListener('pointerdown', firstUnlock); window.removeEventListener('keydown', firstUnlock); };
    window.addEventListener('pointerdown', firstUnlock);
    window.addEventListener('keydown', firstUnlock);
    S.onBgmState(setBgmTip);
    // 触控滑动变道
    let sx = 0, sy = 0;
    window.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    window.addEventListener('touchend', (e) => {
      if (state !== 'playing') return;
      const t = e.changedTouches[0];
      const dx = t.clientX - sx, dy = t.clientY - sy;
      if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy)) moveLane(dx > 0 ? 1 : -1);
      else if (dy < -36) jump();
    }, { passive: true });
  }
  function syncMute() {
    const icon = S.muted ? '🔇' : '🔊';
    $('btn-mute').textContent = icon; $('btn-mute-title').textContent = icon;
  }
  init();
})();
