/* 星露雨 · 无限模式：接星露、躲乌云弹，难度渐升，每存活 60 秒 +1 命（复用同一蛋仔角色） */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const S = window.gameSound;
  const clamp = THREE.MathUtils.clamp;
  const LIFE_INTERVAL = 60, ISLAND_R = 5.2, MOVE_R = 4.2, MAX_LIFE = 3;
  // 难度随时间渐增，约 5 分钟趋于高难度上限（保持可玩）
  function difficulty(t) { return 1 - Math.exp(-t / 170); }

  let renderer, scene, camera, eggy, worldRoot, items = [], blasts = [];
  let skyU = null, hemi = null, sun = null, starU = null;
  // 天空主题随存活时间轮转：默认蜜桃黄昏，之后渐变到暮色/星夜/黎明再循环
  const SKY_THEMES = [
    { top: 0x5b8fd0, mid: 0xf0a58a, bottom: 0xfbe0c6, fog: 0xe9c4b4, hemi: 0xffe6d0, sun: 0xffd7a8, star: 0.00 }, // 蜜桃黄昏（默认）
    { top: 0x6d7ec4, mid: 0xf29eb8, bottom: 0xfde0d8, fog: 0xf0c2cc, hemi: 0xffe0e6, sun: 0xffd0c0, star: 0.06 }, // 樱粉晚霞
    { top: 0x3c3a78, mid: 0xa35f9e, bottom: 0xef9f9a, fog: 0x9e6a8f, hemi: 0xd6b8d0, sun: 0xffbba0, star: 0.42 }, // 紫罗兰暮色
    { top: 0x12183a, mid: 0x3b346e, bottom: 0x8c638f, fog: 0x46406e, hemi: 0x9aa0c8, sun: 0xc9a8c8, star: 0.95 }, // 星夜深蓝
    { top: 0x2e6f8e, mid: 0x8fd1c4, bottom: 0xf7e6c4, fog: 0xb8d8cc, hemi: 0xdff5e8, sun: 0xffe6b8, star: 0.12 }, // 极光黎明
  ];
  const SKY_PHASE = 45; // 每套主题驻留约 30s + 平滑过渡 15s
  let state = 'title', skinIndex = +(localStorage.getItem('skyEggySkin') || 0);
  let keys = {}, joy = { active: false, x: 0, y: 0 };
  let perf = 0, last = 0, elapsed = 0, spawnAcc = 0, toastTimer = 0, comboTimer = 0, nextLifeAt = LIFE_INTERVAL;
  let invuln = 0, blastAlerted = false, shakeT = 0;
  let pos = new THREE.Vector3(0, 0, 0), yaw = 0;
  let stats = { score: 0, life: MAX_LIFE, combo: 0, maxCombo: 0, dew: 0 };
  let best = +(localStorage.getItem('skyEggyDewBest') || 0);
  let dewGeo, dewMat, dewHaloMat, bombGeo, bombMat, bombHaloMat, blastGeo, blastMat, blastHaloMat, texGlow;

  function radialTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.3, 'rgba(255,255,255,0.7)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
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
    const t = f * f * (3 - 2 * f); // smoothstep 平滑过渡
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
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;

    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0xe9c4b4, 0.014);
    camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.1, 500);
    camera.position.set(0, 9.2, 12.6);
    camera.lookAt(0, 1.2, 0);

    texGlow = radialTexture();
    buildScene();
    applySky(0);
    dewGeo = new THREE.OctahedronGeometry(0.28, 0);
    dewMat = new THREE.MeshStandardMaterial({ color: 0xffe8a2, roughness: 0.2, metalness: 0.12, emissive: 0xf5b23e, emissiveIntensity: 0.55 });
    dewHaloMat = new THREE.SpriteMaterial({ map: texGlow, color: 0xffd98a, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
    bombGeo = new THREE.DodecahedronGeometry(0.3, 0);
    bombMat = new THREE.MeshStandardMaterial({ color: 0x5a4a76, roughness: 0.55, metalness: 0.1, emissive: 0x8b3b6b, emissiveIntensity: 0.35 });
    bombHaloMat = new THREE.SpriteMaterial({ map: texGlow, color: 0xc4639c, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false });
    blastGeo = new THREE.IcosahedronGeometry(0.46, 0);
    blastMat = new THREE.MeshStandardMaterial({ color: 0xff5a4a, roughness: 0.35, metalness: 0.15, emissive: 0xd92b1e, emissiveIntensity: 0.85 });
    blastHaloMat = new THREE.SpriteMaterial({ map: texGlow, color: 0xff5a48, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false });

    window.createEggy(renderer).then((e) => {
      eggy = e;
      scene.add(eggy.root);
      eggy.setVariant(skinIndex);
      eggy.setWaveLoop(true);
      eggy.playWave();
      buildSkinChips();
      $('load-text').textContent = '浮岛已苏醒';
      setTimeout(() => { show('loading', false); show('title', true); state = 'title'; }, 300);
    });
    bindUI();
    window.addEventListener('resize', onResize);
    last = performance.now();
    requestAnimationFrame(loop);
  }

  function buildScene() {
    worldRoot = new THREE.Group(); scene.add(worldRoot);
    // 天空渐变
    const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 28, 18), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color(0x5b8fd0) },
        uMid: { value: new THREE.Color(0xf0a58a) },
        uBottom: { value: new THREE.Color(0xfbe0c6) },
      },
      vertexShader: `varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `varying vec3 vD; uniform vec3 uTop,uMid,uBottom;
        void main(){ float h=normalize(vD).y; vec3 c=h>0.0?mix(uMid,uTop,pow(clamp(h,0.0,1.0),0.7)):mix(uMid,uBottom,pow(clamp(-h,0.0,1.0),0.6));
          gl_FragColor=vec4(c,1.0); }`,
    }));
    sky.frustumCulled = false; worldRoot.add(sky);
    skyU = sky.material.uniforms;

    // 星空（夜间主题渐显）
    const sc = 220, sp = new Float32Array(sc * 3);
    for (let i = 0; i < sc; i++) {
      const th = seeded(i * 3) * Math.PI * 2, ph = Math.acos(seeded(i * 7) * 1.7 - 0.7);
      sp[i * 3] = Math.sin(ph) * Math.cos(th) * 240;
      sp[i * 3 + 1] = Math.cos(ph) * 240;
      sp[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * 240;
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
    stars.frustumCulled = false; worldRoot.add(stars);

    hemi = new THREE.HemisphereLight(0xffe6d0, 0x8a7290, 0.72); worldRoot.add(hemi);
    sun = new THREE.DirectionalLight(0xffd7a8, 1.2);
    sun.position.set(-12, 22, 10); sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024); sun.shadow.camera.left = -10; sun.shadow.camera.right = 10;
    sun.shadow.camera.top = 10; sun.shadow.camera.bottom = -10; sun.shadow.camera.far = 60;
    sun.shadow.bias = -0.0006; worldRoot.add(sun);

    // 主浮岛
    const g = new THREE.Group();
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(ISLAND_R, ISLAND_R * 0.97, 0.45, 40),
      new THREE.MeshStandardMaterial({ color: 0x86cfa4, roughness: 0.9 }));
    cap.position.y = -0.22; cap.receiveShadow = true; g.add(cap);
    const lawn = new THREE.Mesh(new THREE.CylinderGeometry(ISLAND_R * 0.94, ISLAND_R * 0.94, 0.06, 40),
      new THREE.MeshStandardMaterial({ color: 0xa8e2bd, roughness: 0.88 }));
    lawn.position.y = 0.015; lawn.receiveShadow = true; g.add(lawn);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(ISLAND_R * 0.985, 0.08, 8, 48),
      new THREE.MeshStandardMaterial({ color: 0xfff2dc, roughness: 0.7 }));
    rim.rotation.x = Math.PI / 2; rim.position.y = -0.02; g.add(rim);
    const depth = ISLAND_R * 1.5;
    const rock = new THREE.Mesh(new THREE.CylinderGeometry(ISLAND_R * 0.96, ISLAND_R * 0.16, depth, 13),
      new THREE.MeshStandardMaterial({ color: 0xc08f76, roughness: 0.95, flatShading: true }));
    rock.position.y = -0.45 - depth / 2; g.add(rock);
    // 边缘花与草
    const flowerColors = [0xf47a72, 0xf7c852, 0xfff0d8, 0xf099be];
    const flowerMats = flowerColors.map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, emissive: c, emissiveIntensity: 0.08 }));
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x6dbb86, roughness: 0.9 });
    const petalGeo = new THREE.SphereGeometry(0.11, 7, 6);
    const stemGeo = new THREE.CylinderGeometry(0.022, 0.03, 0.34, 6);
    for (let i = 0; i < 22; i++) {
      const a = seeded(i * 9) * Math.PI * 2;
      const rr = ISLAND_R * (0.78 + seeded(i * 3) * 0.13);
      const f = new THREE.Group();
      const stem = new THREE.Mesh(stemGeo, stemMat); stem.position.y = 0.17; f.add(stem);
      const head = new THREE.Mesh(petalGeo, flowerMats[i % 4]); head.position.y = 0.36; f.add(head);
      for (let p = 0; p < 5; p++) {
        const pa = (p / 5) * Math.PI * 2;
        const pet = new THREE.Mesh(petalGeo, flowerMats[i % 4]);
        pet.scale.setScalar(0.72); pet.position.set(Math.cos(pa) * 0.11, 0.36, Math.sin(pa) * 0.11); f.add(pet);
      }
      f.position.set(Math.cos(a) * rr, 0.03, Math.sin(a) * rr);
      f.scale.setScalar(0.8 + seeded(i * 5) * 0.5);
      g.add(f);
    }
    worldRoot.add(g);

    // 云
    const cloudGeo = new THREE.SphereGeometry(1, 10, 8);
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xfff3ec, roughness: 1, transparent: true, opacity: 0.8 });
    const cloudMatP = new THREE.MeshStandardMaterial({ color: 0xf7d5d6, roughness: 1, transparent: true, opacity: 0.68 });
    for (let i = 0; i < 24; i++) {
      const cg = new THREE.Group();
      const n = 3 + Math.floor(seeded(i + 2) * 3);
      for (let j = 0; j < n; j++) {
        const m = new THREE.Mesh(cloudGeo, j % 3 === 0 ? cloudMatP : cloudMat);
        const s = 1.4 + seeded(i * 11 + j * 3) * 2.2;
        m.scale.set(s * 1.6, s * 0.55, s * 1.0);
        m.position.set((j - n / 2) * 1.4, seeded(i * 7 + j) * 0.4, (seeded(i * 5 + j) - 0.5) * 1.2);
        cg.add(m);
      }
      const side = i % 2 ? 1 : -1;
      cg.position.set(side * (13 + seeded(i * 3) * 20), -3 + seeded(i * 9) * 16, -18 + seeded(i * 13) * 26);
      worldRoot.add(cg);
    }
    // 远景浮岛
    for (let i = 0; i < 8; i++) {
      const fg = new THREE.Group();
      const r = 1.8 + seeded(i * 17) * 2.4;
      const fc = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.9, 0.35, 10), flowerMats[i % 4]);
      const fr = new THREE.Mesh(new THREE.ConeGeometry(r * 0.9, r * 1.3, 8), new THREE.MeshStandardMaterial({ color: 0xc08f76, roughness: 0.95, flatShading: true }));
      fr.rotation.x = Math.PI; fr.position.y = -r * 0.65 - 0.2;
      fg.add(fc, fr);
      fg.position.set((i % 2 ? 1 : -1) * (15 + seeded(i * 5) * 12), -2 + seeded(i * 9) * 9, -12 - seeded(i * 11) * 14);
      worldRoot.add(fg);
    }
  }

  function spawnItem() {
    const p = difficulty(elapsed);
    const bombChance = 0.24 + p * 0.30;
    const isBlast = elapsed >= 120 && Math.random() < 0.14;
    const isBomb = !isBlast && Math.random() < bombChance;
    const a = Math.random() * Math.PI * 2;
    const rr = Math.sqrt(Math.random()) * (ISLAND_R - 0.7);
    const g = new THREE.Group();
    const core = new THREE.Mesh(isBlast ? blastGeo : isBomb ? bombGeo : dewGeo,
      isBlast ? blastMat : isBomb ? bombMat : dewMat);
    const halo = new THREE.Sprite(isBlast ? blastHaloMat : isBomb ? bombHaloMat : dewHaloMat);
    halo.scale.setScalar(isBlast ? 1.75 : isBomb ? 1.25 : 1.05);
    g.add(core, halo);
    g.position.set(Math.cos(a) * rr, 13.5, Math.sin(a) * rr);
    g.userData = { isBomb, isBlast, blastRadius: 2.2,
      vy: 3.8 + p * 4.4 + Math.random() * 1.2, spin: (Math.random() - 0.5) * 4, phase: Math.random() * 6.28 };
    scene.add(g); items.push(g);
  }

  function spawnBlast(x, z) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.55, 32),
      new THREE.MeshBasicMaterial({ color: 0xff6a4a, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.12, z);
    scene.add(ring);
    blasts.push({ mesh: ring, t: 0 });
  }

  function clearItems() {
    items.forEach((it) => scene.remove(it));
    items = [];
    blasts.forEach((b) => { scene.remove(b.mesh); b.mesh.geometry.dispose(); b.mesh.material.dispose(); });
    blasts = [];
  }

  function show(id, on) { $(id).classList.toggle('visible', !!on); }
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
    $('stat-life').textContent = stats.life;
    $('timer').textContent = Math.floor(elapsed) + 's';
    const cycle = elapsed - (nextLifeAt - LIFE_INTERVAL);
    $('time-fill').style.width = (100 * clamp(cycle / LIFE_INTERVAL, 0, 1)).toFixed(1) + '%';
    $('life-tip').textContent = '距下次 +1 命 ' + Math.max(0, Math.ceil(nextLifeAt - elapsed)) + 's';
  }
  function startGame() {
    S.unlock(); S.start();
    clearItems();
    stats = { score: 0, life: MAX_LIFE, combo: 0, maxCombo: 0, dew: 0 };
    elapsed = 0; spawnAcc = 0; comboTimer = 0; nextLifeAt = LIFE_INTERVAL;
    invuln = 0; blastAlerted = false; shakeT = 0;
    applySky(0);
    pos.set(0, 0, 0); yaw = Math.PI;
    eggy.setWaveLoop(false); eggy.resetPose();
    eggy.root.position.copy(pos); eggy.root.rotation.y = yaw;
    state = 'playing';
    show('title', false); show('pause', false); show('result', false);
    $('hud').classList.add('visible');
    if (window.matchMedia('(pointer:coarse)').matches) $('touch').classList.add('visible');
    updateHUD();
    toast('接住星露，躲开乌云弹！每 60 秒 +1 命', 2.2);
  }
  function goHome() {
    S.click(); state = 'title';
    clearItems(); applySky(0);
    show('pause', false); show('result', false); show('title', true);
    $('hud').classList.remove('visible'); $('touch').classList.remove('visible');
    pos.set(0, 0, 0); yaw = 0; eggy.root.position.copy(pos); eggy.root.rotation.y = 0;
    eggy.setWaveLoop(true); eggy.playWave();
  }
  function togglePause() {
    if (state === 'playing') { state = 'paused'; S.unlock(); S.pause(); show('pause', true); $('touch').classList.remove('visible'); }
    else if (state === 'paused') { state = 'playing'; S.resume(); show('pause', false); if (window.matchMedia('(pointer:coarse)').matches) $('touch').classList.add('visible'); }
  }
  function endGame() {
    state = 'result';
    clearItems();
    $('hud').classList.remove('visible'); $('touch').classList.remove('visible');
    const newBest = stats.score > best;
    if (newBest) { best = stats.score; localStorage.setItem('skyEggyDewBest', String(best)); }
    const grade = stats.score >= 900 ? 'S' : stats.score >= 600 ? 'A' : stats.score >= 320 ? 'B' : 'C';
    $('res-kicker').textContent = '坚持了 ' + Math.floor(elapsed) + ' 秒 · 乌云弹把蛋仔送回了地面';
    $('res-title').textContent = newBest ? '刷新最高纪录！' : '本轮结算';
    $('grade').textContent = grade;
    $('res-score').textContent = stats.score;
    $('res-combo').textContent = stats.maxCombo;
    $('res-dew').textContent = stats.dew;
    $('res-best').textContent = best;
    show('result', true);
    eggy.resetPose(); yaw = 0; eggy.root.rotation.y = 0;
    if (newBest) S.record(); else S.over();
  }

  function step(dt) {
    if (!eggy) return;
    if (state === 'playing') {
      elapsed += dt;
      applySky(elapsed);
      // 移动输入
      let ix = (keys.d || keys.ArrowRight ? 1 : 0) - (keys.a || keys.ArrowLeft ? 1 : 0);
      let iz = (keys.s || keys.ArrowDown ? 1 : 0) - (keys.w || keys.ArrowUp ? 1 : 0);
      if (joy.active) { ix += joy.x; iz += joy.y; }
      const len = Math.hypot(ix, iz);
      const speed = 6.2;
      if (len > 0.01) {
        const mx = ix / Math.max(1, len), mz = iz / Math.max(1, len);
        pos.x += mx * speed * dt; pos.z += mz * speed * dt;
        const r = Math.hypot(pos.x, pos.z);
        if (r > MOVE_R) { pos.x *= MOVE_R / r; pos.z *= MOVE_R / r; }
        const targetYaw = Math.atan2(mx, mz);
        let diff = targetYaw - yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        yaw += diff * Math.min(1, dt * 12);
      }
      // 静止时保持当前朝向，不自动转回面对镜头（仅标题/结算面向玩家）
      invuln = Math.max(0, invuln - dt);
      if (elapsed >= 120 && !blastAlerted) {
        blastAlerted = true;
        toast('⚠️ 120 秒：范围炸弹出现！', 2.4);
      }
      // 爆炸冲击波扩散
      for (let i = blasts.length - 1; i >= 0; i--) {
        const b = blasts[i]; b.t += dt;
        b.mesh.scale.setScalar(1 + b.t * 9);
        b.mesh.material.opacity = Math.max(0, 0.85 - b.t * 1.8);
        if (b.t >= 0.5) { scene.remove(b.mesh); b.mesh.geometry.dispose(); b.mesh.material.dispose(); blasts.splice(i, 1); }
      }
      // 生成：难度随时间渐增（间隔缩短、下落加快、乌云弹增多）
      spawnAcc += dt;
      const p = difficulty(elapsed);
      const interval = 0.55 - p * 0.28;
      while (spawnAcc >= interval) { spawnAcc -= interval; spawnItem(); }
      // 每存活 60 秒 +1 条命
      if (elapsed >= nextLifeAt) {
        const survived = Math.floor(nextLifeAt);
        nextLifeAt += LIFE_INTERVAL;
        stats.life++;
        toast('存活 ' + survived + ' 秒，+1 条命 ♥', 2.0);
        S.lifeUp(); eggy.pulseSquash(0.18);
      }
      // 下落与判定
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        it.position.y -= it.userData.vy * dt;
        it.rotation.y += it.userData.spin * dt;
        it.rotation.x += it.userData.spin * 0.5 * dt;
        const d = Math.hypot(it.position.x - pos.x, it.position.z - pos.z);
        if (it.userData.isBlast) {
          if (it.position.y <= 1.15) {
            spawnBlast(it.position.x, it.position.z);
            S.explode(); shakeT = 0.32;
            if (d < it.userData.blastRadius && invuln <= 0) {
              stats.life--; stats.combo = 0; comboTimer = 0; invuln = 1.1;
              eggy.pulseSquash(-0.35); flash(); S.hurt(); shakeT = 0.45;
              toast('范围炸弹！快躲开红圈', 1.3);
              if (stats.life <= 0) { scene.remove(it); items.splice(i, 1); endGame(); return; }
            }
            scene.remove(it); items.splice(i, 1);
            updateHUD();
            continue;
          }
        } else if (it.position.y <= 1.15 && it.position.y >= -0.6 && d < 1.15) {
          if (it.userData.isBomb) {
            if (invuln > 0) { scene.remove(it); items.splice(i, 1); continue; }
            stats.life--; stats.combo = 0; comboTimer = 0; invuln = 0.8;
            eggy.pulseSquash(-0.22); flash(); S.hurt(); shakeT = 0.28;
            toast('哎呀，躲开乌云弹！', 1.2);
            if (stats.life <= 0) { endGame(); return; }
          } else {
            stats.combo++; stats.maxCombo = Math.max(stats.maxCombo, stats.combo);
            const mult = 1 + Math.min(4, Math.floor(stats.combo / 5)) * 0.5;
            stats.score += Math.round(10 * mult); stats.dew++;
            comboTimer = 2.4;
            eggy.triggerJump(); eggy.pulseSquash(0.16);
            S.collect(stats.combo);
            if (stats.combo > 0 && stats.combo % 5 === 0) { toast('连击 ×' + stats.combo + '！', 1.1); S.comboUp(); }
          }
          scene.remove(it); items.splice(i, 1);
          updateHUD();
          continue;
        }
        if (it.position.y < -2) { scene.remove(it); items.splice(i, 1); }
      }
      if (comboTimer > 0) { comboTimer -= dt; if (comboTimer <= 0) stats.combo = 0; }
      $('combo').textContent = stats.combo >= 3 ? '连击 ×' + stats.combo : '';
      $('combo').classList.toggle('show', stats.combo >= 3);
      updateHUD();
    } else if (state === 'title' || state === 'result') {
      // 待机轻摇
      yaw += (0 - yaw) * Math.min(1, dt * 3);
    }
    eggy.root.position.copy(pos);
    eggy.root.rotation.y = yaw;
    eggy.update(dt, {
      speed: state === 'playing' && (Math.abs(joy.x) + Math.abs(joy.y) > 0.1 || Object.keys(keys).some(k => keys[k])) ? 6 : 0,
      vy: 0, grounded: true, finale: false,
    });
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; perf += dt;
    if (starU) starU.uTime.value = perf;
    if (eggy) step(dt);
    // 受击 / 爆炸镜头震动
    if (shakeT > 0) {
      shakeT = Math.max(0, shakeT - dt);
      const s = shakeT * 0.9;
      camera.position.set((Math.random() - 0.5) * s, 9.2 + (Math.random() - 0.5) * s, 12.6 + (Math.random() - 0.5) * s);
    } else camera.position.set(0, 9.2, 12.6);
    if (toastTimer > 0) { toastTimer -= dt; if (toastTimer <= 0) $('toast').classList.remove('show'); }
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
    const mute = () => { S.setMuted(!S.muted); localStorage.setItem('skyEggyMute', S.muted ? '1' : '0'); syncMute(); };
    $('btn-mute').onclick = mute; $('btn-mute-title').onclick = mute;
    if (localStorage.getItem('skyEggyMute') === '1') S.setMuted(true);
    syncMute();
    window.addEventListener('keydown', (e) => {
      keys[e.key] = true;
      if (e.key === 'Escape') togglePause();
      if (e.code === 'Space' && state === 'title') startGame();
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => { keys[e.key] = false; });
    // 触控摇杆
    const pad = $('joystick'), knob = $('knob');
    const onPad = (e) => {
      const t = e.touches ? e.touches[0] : e;
      const r = pad.getBoundingClientRect();
      const dx = t.clientX - (r.left + r.width / 2), dy = t.clientY - (r.top + r.height / 2);
      const max = r.width * 0.36, d = Math.hypot(dx, dy);
      const nx = d > max ? dx / d * max : dx, ny = d > max ? dy / d * max : dy;
      knob.style.transform = `translate(${nx}px,${ny}px)`;
      joy = { active: true, x: nx / max, y: ny / max };
    };
    pad.addEventListener('touchstart', (e) => { e.preventDefault(); onPad(e); }, { passive: false });
    pad.addEventListener('touchmove', (e) => { e.preventDefault(); onPad(e); }, { passive: false });
    const endPad = () => { joy = { active: false, x: 0, y: 0 }; knob.style.transform = 'translate(0,0)'; };
    pad.addEventListener('touchend', endPad); pad.addEventListener('touchcancel', endPad);
  }
  function syncMute() {
    const icon = S.muted ? '🔇' : '🔊';
    $('btn-mute').textContent = icon; $('btn-mute-title').textContent = icon;
  }
  init();
})();
