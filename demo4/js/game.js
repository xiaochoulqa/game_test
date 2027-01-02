/* 星海守卫战 · 3D 竞技场生存 Roguelite
 * 玩法：自动射击 + 走位闪避 + 星闪冲刺 + 升级三选一 + 波次/Boss + 拾取，无尽波次挑战最高分。
 * 素材：蛋仔角色复用同一套骨骼网格；技能图标/按钮/光晕来自解包的蛋仔派对资源（assets/eggy）。
 */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const S = window.gameSound;
  const clamp = THREE.MathUtils.clamp;
  const TAU = Math.PI * 2;
  const ARENA_R = 16.5, PLAY_R = 15.2;
  const ICON = (n) => '../assets/eggy/icons/' + n + '.png';

  // ===================== 强化池（图标来自蛋仔派对技能图标） =====================
  const UPGRADES = [
    { id: 'liannu', name: '星弩连发', icon: 'liannu', max: 4, desc: (l) => '每次射击额外发射 +1 发星弹，形成扇形弹幕。' },
    { id: 'orbit', name: '星环护体', icon: 'orbit', max: 4, desc: (l) => '增加 1 颗环绕星珠，持续切割碰到的敌人。' },
    { id: 'flame-armor', name: '烈焰披风', icon: 'flame-armor', max: 4, desc: (l) => '灼烧身边敌人，伤害与范围随等级提升。' },
    { id: 'thunder', name: '雷霆链', icon: 'thunder', max: 4, desc: (l) => '星弹命中时概率触发连锁闪电，弹射附近敌人。' },
    { id: 'star-field', name: '星辉领域', icon: 'star-field', max: 4, desc: (l) => '拾取范围、射程与星弹飞行速度提升。' },
    { id: 'study', name: '勤学星卷', icon: 'study', max: 4, desc: (l) => '星能经验获取 +30%，升级更快。' },
    { id: 'swift', name: '唯快不破', icon: 'swift', max: 4, desc: (l) => '移动速度 +10%，射击速度 +10%。' },
    { id: 'crit', name: '暴击星芒', icon: 'crit', max: 4, desc: (l) => '暴击率 +12%，暴击伤害 +35%。' },
    { id: 'missile', name: '追踪飞弹', icon: 'missile', max: 4, desc: (l) => '定期发射追踪飞弹，命中后小范围爆炸。' },
    { id: 'meteor', name: '天降陨石', icon: 'meteor', max: 4, desc: (l) => '定期召唤陨石轰击敌群，造成范围伤害。' },
    { id: 'blast-matrix', name: '爆裂星阵', icon: 'blast-matrix', max: 4, desc: (l) => '击败敌人时引发小范围星爆（有短暂触发间隔），波及周围敌人。' },
    { id: 'frost', name: '霜冻星环', icon: 'frost', max: 4, desc: (l) => '星弹减速敌人，并对减速目标造成额外伤害。' },
    { id: 'blood', name: '嗜血星刃', icon: 'blood', max: 4, desc: (l) => '击败敌人有概率回复生命。' },
    { id: 'lucky-bag', name: '百宝福袋', icon: 'lucky-bag', max: 4, desc: (l) => '拾取范围 +35%，掉落率 +12%。' },
    { id: 'turret', name: '极光炮塔', icon: 'turret', max: 3, desc: (l) => '召唤环绕的极光炮塔，自动射击最近的敌人。' },
    { id: 'sword-shield', name: '守护剑阵', icon: 'sword-shield', max: 3, desc: (l) => '生命上限 +20，受到的伤害降低 10%。' },
    { id: 'clover', name: '四叶幸运', icon: 'clover', max: 3, desc: (l) => '暴击率 +8%，经验获取 +12%。' },
    { id: 'heal', name: '妙手回春', icon: 'heal', max: 3, desc: (l) => '生命上限 +20，并持续缓慢回复生命。' },
    { id: 'blast', name: '爆裂试炼', icon: 'blast', max: 4, desc: (l) => '星弹命中时爆炸，范围与伤害提升。' },
    { id: 'dash', name: '急速突击', icon: 'dash', max: 3, desc: (l) => '冲刺冷却 -20%，冲刺路径造成伤害。' },
    { id: 'fire', name: '火焰弹', icon: 'fire', max: 4, desc: (l) => '星弹点燃敌人，持续灼烧 2.5 秒。' },
    { id: 'heal-drone', name: '治疗无人机', icon: 'heal-drone', max: 3, desc: (l) => '定期释放治疗波，回复 20 点生命。' },
    { id: 'bomb-time', name: '暗星炸弹', icon: 'bomb-time', max: 3, desc: (l) => '定期在敌群最密集处引爆大范围炸弹。' },
  ];
  const UPG_BY_ID = {};
  UPGRADES.forEach((u) => { UPG_BY_ID[u.id] = u; });

  // ===================== 敌人定义 =====================
  const ENEMY_DEFS = {
    dust:     { name: '星尘团',   hp: 16, speed: 2.9,  r: 0.55, dmg: 20, xp: 1, score: 10, color: 0x8a6cff, emissive: 0x4a2ecc, geo: 'ico' },
    dart:     { name: '疾风兽',   hp: 10, speed: 5.1,  r: 0.46, dmg: 20, xp: 1, score: 12, color: 0xff8a5c, emissive: 0xd2452a, geo: 'cone' },
    tank:     { name: '铁甲龟',   hp: 60, speed: 1.95, r: 0.86, dmg: 40, xp: 3, score: 28, color: 0x6f8fc9, emissive: 0x2a4a8a, geo: 'dodeca' },
    caster:   { name: '幽灵灯',   hp: 24, speed: 2.35, r: 0.6,  dmg: 20, xp: 2, score: 22, color: 0x4fe0d0, emissive: 0x1a8a88, geo: 'octa' },
    splitter: { name: '裂变星泡', hp: 28, speed: 2.35, r: 0.68, dmg: 20, xp: 2, score: 26, color: 0x9be86a, emissive: 0x3a8a22, geo: 'ico' },
    shard:    { name: '裂变碎片', hp: 9,  speed: 3.7,  r: 0.36, dmg: 20, xp: 1, score: 5,  color: 0xc8ff8a, emissive: 0x5ab02a, geo: 'ico' },
    bomber:   { name: '爆裂星虫', hp: 22, speed: 3.3,  r: 0.56, dmg: 20, xp: 2, score: 30, color: 0xffb347, emissive: 0xff5a22, geo: 'dodeca' },
    charger:  { name: '狂角冲兽', hp: 42, speed: 2.3,  r: 0.8,  dmg: 40, xp: 3, score: 36, color: 0xff6b6b, emissive: 0xa01616, geo: 'ico' },
    healer:   { name: '星祝祭司', hp: 34, speed: 2.2,  r: 0.62, dmg: 20, xp: 3, score: 34, color: 0x5cf2b0, emissive: 0x127a52, geo: 'octa' },
    spiral:   { name: '幻旋眼',   hp: 30, speed: 1.95, r: 0.64, dmg: 20, xp: 3, score: 38, color: 0xffd45c, emissive: 0xa06a10, geo: 'ico' },
    elite:    { name: '星兽',     hp: 155, speed: 3.15, r: 1.05, dmg: 40, xp: 8, score: 80, color: 0xffc24d, emissive: 0xb06a10, geo: 'ico' },
    boss:     { name: '暗星领主', hp: 950, speed: 2.1, r: 2.1, dmg: 40, xp: 60, score: 500, color: 0x6a3bd6, emissive: 0x3a1a9a, geo: 'dodeca' },
  };
  const WAVE_LEN = 20;

  // ===================== 全局状态 =====================
  let renderer, scene, camera, eggy, glowTex, texGlow;
  let skyU = null, hemi = null, sun = null, playerLight = null;
  let state = 'title', skinIndex = +(localStorage.getItem('skyEggySkin') || 0);
  let keys = {}, joy = { active: false, x: 0, y: 0 };
  let perf = 0, last = 0, elapsed = 0, score = 0, kills = 0, wave = 1, waveTimer = 0, spawnTimer = 0, eliteSpawned = false;
  let toastTimer = 0, bannerTimer = 0, bgmTipTimer = 0, shake = 0, hurtFlashT = 0;
  let pendingLevels = 0, currentChoices = [];
  let best = +(localStorage.getItem('skyEggyStarBest') || 0);
  let bestWave = +(localStorage.getItem('skyEggyStarBestWave') || 0);
  let upgLv = {};
  let enemies = [], bolts = [], ebullets = [], pickups = [], missiles = [], meteors = [], fxLines = [], rings = [], turrets = [], orbs = [], particles = [];
  let auraMesh = null, orbTick = 0, auraTick = 0, missileTimer = 0, meteorTimer = 0, bombTimer = 0, droneTimer = 0, fireTimer = 0, regenAcc = 0;
  let killBlastCd = 0, bombDropCd = 0; // 爆裂星阵触发间隔 / 星爆拾取物掉落间隔
  let arenaCrystals = [], arenaRocks = [], bossRef = null;
  let dmgPool = [], dmgActive = [];

  // 玩家
  const p = {
    x: 0, z: 0, vx: 0, vz: 0, kx: 0, kz: 0, yaw: Math.PI,
    hp: 100, maxHp: 100, level: 1, xp: 0, xpNeed: 12,
    invuln: 0, dashT: 0, dashCd: 0, dashCdMax: 2.8, dashX: 0, dashZ: 1, dashDmg: 0, dashHit: null,
    // 由 recalc 计算
    moveSpeed: 7.6, fireInterval: 0.3, shots: 1, dmg: 12, crit: 0.08, critMul: 2.2, pickupR: 3.0, xpMul: 1, dropMul: 1,
    range: 12, boltSpeed: 20, dr: 0, regen: 0, orbCount: 0, auraLv: 0, thunderLv: 0, missileLv: 0, meteorLv: 0,
    killBlastLv: 0, frostLv: 0, bloodLv: 0, turretLv: 0, boltBlastR: 0, fireLv: 0, healDroneLv: 0, bombTimeLv: 0,
  };

  function xpNeed(lv) { return Math.floor(8 + lv * 4 + lv * lv * 0.55); }
  function isBossWave() { return wave % 5 === 0; }
  function formatTime(sec) {
    const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  // ===================== 资源与几何 =====================
  const GEO = {};
  function buildGeometries() {
    GEO.ico = new THREE.IcosahedronGeometry(1, 0);
    GEO.cone = new THREE.ConeGeometry(0.85, 1.9, 5);
    GEO.dodeca = new THREE.DodecahedronGeometry(1, 0);
    GEO.octa = new THREE.OctahedronGeometry(1, 0);
    GEO.eye = new THREE.SphereGeometry(1, 8, 6);
    GEO.bolt = new THREE.OctahedronGeometry(0.24, 0);
    GEO.ebullet = new THREE.SphereGeometry(1, 10, 8);
    GEO.pickup = new THREE.OctahedronGeometry(0.34, 0);
    GEO.ring = new THREE.RingGeometry(0.82, 1.0, 40);
    GEO.circle = new THREE.CircleGeometry(1, 24);
    GEO.crystal = new THREE.OctahedronGeometry(1, 0);
  }
  const MAT = {};
  function buildMaterials() {
    MAT.bolt = new THREE.MeshBasicMaterial({ color: 0x9ff0ff });
    MAT.boltCrit = new THREE.MeshBasicMaterial({ color: 0xffd75e });
    MAT.ebullet = new THREE.MeshBasicMaterial({ color: 0xff6a8a });
    MAT.ebulletBoss = new THREE.MeshBasicMaterial({ color: 0xc06bff });
    MAT.ebulletSpiral = new THREE.MeshBasicMaterial({ color: 0xffb347 });
    MAT.shadow = new THREE.MeshBasicMaterial({ color: 0x05061a, transparent: true, opacity: 0.32, depthWrite: false });
  }
  function radialCanvasTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.35, 'rgba(255,255,255,0.65)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
  }

  // ===================== 初始化 =====================
  function init() {
    renderer = new THREE.WebGLRenderer({ canvas: $('scene'), antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b0d24);
    scene.fog = new THREE.FogExp2(0x0d1030, 0.012);

    camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 400);
    camera.position.set(0, 13.5, 13.5);
    camera.lookAt(0, 0.8, -1.2);

    buildGeometries();
    buildMaterials();
    texGlow = radialCanvasTexture();

    // 光照
    hemi = new THREE.HemisphereLight(0xbfc8ff, 0x241d4a, 0.95);
    scene.add(hemi);
    sun = new THREE.DirectionalLight(0xfff0d8, 1.0);
    sun.position.set(8, 18, 10);
    scene.add(sun);
    playerLight = new THREE.PointLight(0x7be7ff, 0.85, 16, 1.6);
    playerLight.position.set(0, 4, 0);
    scene.add(playerLight);

    buildSky();
    buildArena();
    buildParticles();
    buildDmgPool();

    // 读入蛋仔光晕贴图（解包素材），失败时回退到程序化径向光斑
    new THREE.TextureLoader().load('../assets/eggy/glow-ring.png', (t) => {
      t.encoding = THREE.sRGBEncoding; glowTex = t;
    }, undefined, () => { glowTex = texGlow; });

    bindUI();
    buildSkinChips();
    syncMute();
    S.onBgmState(setBgmTip);
    updateTitleBest();

    window.createEggy(renderer).then((e) => {
      eggy = e;
      scene.add(eggy.root);
      eggy.root.position.set(0, 0, 0);
      eggy.root.rotation.y = Math.PI;
      eggy.setVariant(skinIndex);
      eggy.setWaveLoop(true);
      eggy.playWave();
      $('load-text').textContent = '星海战场已就绪';
      setTimeout(() => {
        show('loading', false);
        show('title', true);
        state = 'title';
        last = performance.now();
        requestAnimationFrame(loop);
      }, 320);
    }).catch((err) => {
      console.error(err);
      $('load-text').textContent = '加载失败：' + err.message;
    });
  }

  // ===================== 天空与竞技场 =====================
  function buildSky() {
    skyU = {
      uTop: { value: new THREE.Color(0x070920) },
      uMid: { value: new THREE.Color(0x241a5e) },
      uBottom: { value: new THREE.Color(0x5a2f86) },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: skyU,
      side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uBottom; varying vec3 vPos;' +
        'void main(){ float h = normalize(vPos).y * 0.5 + 0.5; vec3 c = mix(uBottom, uMid, smoothstep(0.0, 0.52, h)); c = mix(c, uTop, smoothstep(0.48, 1.0, h)); gl_FragColor = vec4(c, 1.0); }',
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(160, 24, 16), mat);
    scene.add(dome);

    // 星空
    const N = 650, pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const a = Math.random() * TAU, y = 0.08 + Math.random() * 0.92;
      const r = Math.sqrt(Math.max(0, 1 - y * y)) * 130;
      pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = y * 120 + 4; pos[i * 3 + 2] = Math.sin(a) * r;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xdfe6ff, size: 0.55, transparent: true, opacity: 0.9, depthWrite: false, fog: false }));
    scene.add(stars);

    // 星云光斑
    const nebCols = [0x6a4cff, 0x3ad0ff, 0xff5ca8, 0x7b5cff, 0x36d0c0];
    for (let i = 0; i < 5; i++) {
      const sm = new THREE.SpriteMaterial({ map: texGlow, color: nebCols[i], transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
      const sp = new THREE.Sprite(sm);
      const a = i / 5 * TAU + 0.5;
      sp.position.set(Math.cos(a) * 82, 24 + (i % 3) * 12, Math.sin(a) * 82);
      sp.scale.setScalar(64 + (i % 2) * 20);
      scene.add(sp);
    }
  }

  function arenaTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 1024;
    const g = c.getContext('2d');
    const cx = 512, cy = 512, R = 500;
    const bg = g.createRadialGradient(cx, cy, 30, cx, cy, R);
    bg.addColorStop(0, '#2a2f6e'); bg.addColorStop(0.55, '#1b2052'); bg.addColorStop(1, '#10143a');
    g.fillStyle = bg; g.fillRect(0, 0, 1024, 1024);
    // 星点
    for (let i = 0; i < 260; i++) {
      const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * R * 0.96;
      g.fillStyle = 'rgba(190,210,255,' + (0.15 + Math.random() * 0.45) + ')';
      g.beginPath(); g.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 1 + Math.random() * 2.2, 0, TAU); g.fill();
    }
    // 同心环与放射线
    g.strokeStyle = 'rgba(123,231,255,0.24)'; g.lineWidth = 3;
    [0.22, 0.44, 0.66, 0.86].forEach((k) => { g.beginPath(); g.arc(cx, cy, R * k, 0, TAU); g.stroke(); });
    g.strokeStyle = 'rgba(169,139,255,0.16)'; g.lineWidth = 2;
    for (let i = 0; i < 24; i++) {
      const a = i / 24 * TAU;
      g.beginPath(); g.moveTo(cx + Math.cos(a) * R * 0.22, cy + Math.sin(a) * R * 0.22);
      g.lineTo(cx + Math.cos(a) * R * 0.97, cy + Math.sin(a) * R * 0.97); g.stroke();
    }
    // 中心星核纹样
    g.save(); g.translate(cx, cy); g.rotate(Math.PI / 4);
    g.strokeStyle = 'rgba(255,209,102,0.55)'; g.lineWidth = 5;
    g.strokeRect(-70, -70, 140, 140);
    g.strokeStyle = 'rgba(123,231,255,0.5)'; g.lineWidth = 4;
    g.strokeRect(-118, -118, 236, 236);
    g.restore();
    g.strokeStyle = 'rgba(123,231,255,0.75)'; g.lineWidth = 10;
    g.beginPath(); g.arc(cx, cy, R * 0.985, 0, TAU); g.stroke();
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return t;
  }

  function buildArena() {
    const top = new THREE.Mesh(new THREE.CircleGeometry(ARENA_R, 72), new THREE.MeshStandardMaterial({
      map: arenaTexture(), roughness: 0.82, metalness: 0.15, emissive: 0x1a2266, emissiveIntensity: 0.35,
    }));
    top.rotation.x = -Math.PI / 2;
    top.position.y = 0;
    scene.add(top);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(ARENA_R * 1.01, ARENA_R * 0.78, 2.4, 48, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x191d4c, roughness: 0.9, metalness: 0.1, flatShading: true }));
    base.position.y = -1.22;
    scene.add(base);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(ARENA_R, 0.14, 10, 96),
      new THREE.MeshBasicMaterial({ color: 0x7be7ff, transparent: true, opacity: 0.85 }));
    rim.rotation.x = Math.PI / 2; rim.position.y = 0.04;
    scene.add(rim);

    // 边缘水晶柱
    const crystalCols = [0x7be7ff, 0xa98bff, 0xff8ac0, 0xffd166];
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * TAU + 0.2;
      const g = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({ color: crystalCols[i % 4], emissive: crystalCols[i % 4], emissiveIntensity: 0.65, roughness: 0.25, flatShading: true });
      const c1 = new THREE.Mesh(GEO.crystal, mat); c1.scale.set(0.42, 1.35, 0.42); c1.position.y = 1.5; g.add(c1);
      const c2 = new THREE.Mesh(GEO.crystal, mat); c2.scale.set(0.24, 0.7, 0.24); c2.position.set(0.35, 0.75, 0.1); c2.rotation.z = -0.35; g.add(c2);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: texGlow, color: crystalCols[i % 4], transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
      halo.scale.setScalar(3.2); halo.position.y = 1.6; g.add(halo);
      g.position.set(Math.cos(a) * (ARENA_R + 0.55), 0, Math.sin(a) * (ARENA_R + 0.55));
      g.userData = { baseY: 0, phase: i * 1.7 };
      scene.add(g);
      arenaCrystals.push(g);
    }
    // 远处漂浮的星岩
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * TAU + 0.1, rad = 25 + (i % 3) * 5;
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(1.1 + (i % 4) * 0.5, 0), new THREE.MeshStandardMaterial({
        color: i % 2 ? 0x3a3478 : 0x2a2f66, roughness: 0.9, flatShading: true, emissive: 0x1a1a4a, emissiveIntensity: 0.4,
      }));
      m.position.set(Math.cos(a) * rad, -3 + (i % 5) * 2.6, Math.sin(a) * rad);
      m.scale.set(1, 0.75 + (i % 3) * 0.3, 1);
      m.userData = { baseY: m.position.y, phase: i * 0.9, spin: 0.15 + (i % 3) * 0.1 };
      scene.add(m);
      arenaRocks.push(m);
    }
    // 玩家脚下光晕（解包素材贴图，加载后替换）
    const ringMat = new THREE.MeshBasicMaterial({ map: null, color: 0x7be7ff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), ringMat);
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03;
    scene.add(ring);
    p.ring = ring;
  }

  // ===================== 粒子池 =====================
  const PARTICLE_N = 220;
  function buildParticles() {
    for (let i = 0; i < PARTICLE_N; i++) {
      const mat = new THREE.SpriteMaterial({ map: texGlow, color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
      const sp = new THREE.Sprite(mat);
      sp.visible = false;
      scene.add(sp);
      particles.push({ sp, life: 0, max: 1, vx: 0, vy: 0, vz: 0, grav: 0, size: 1, grow: 0 });
    }
  }
  let particleCursor = 0;
  function spawnBurst(pos, color, count, opts = {}) {
    const speed = opts.speed || 4, life = opts.life || 0.6, size = opts.size || 0.5, up = opts.up == null ? 0.8 : opts.up;
    for (let i = 0; i < count; i++) {
      const pt = particles[particleCursor];
      particleCursor = (particleCursor + 1) % PARTICLE_N;
      const a = Math.random() * TAU, r = Math.random();
      pt.sp.position.set(pos.x + (Math.random() - 0.5) * 0.3, (pos.y || 0.6) + (Math.random() - 0.5) * 0.3, pos.z + (Math.random() - 0.5) * 0.3);
      pt.sp.material.map = glowTex || texGlow;
      pt.sp.material.color.setHex(Array.isArray(color) ? color[Math.floor(Math.random() * color.length)] : color);
      pt.sp.material.opacity = 1;
      pt.sp.material.needsUpdate = true;
      const sp = speed * (0.35 + r * 0.85);
      pt.vx = Math.cos(a) * sp; pt.vz = Math.sin(a) * sp; pt.vy = (Math.random() * 0.8 + 0.2) * up * 2;
      pt.life = pt.max = life * (0.65 + Math.random() * 0.6);
      pt.size = size * (0.6 + Math.random() * 0.7);
      pt.grow = opts.grow || 0;
      pt.grav = opts.grav == null ? 4 : opts.grav;
      pt.sp.scale.setScalar(pt.size);
      pt.sp.visible = true;
    }
  }
  function updateParticles(dt) {
    for (let i = 0; i < PARTICLE_N; i++) {
      const pt = particles[i];
      if (pt.life <= 0) continue;
      pt.life -= dt;
      if (pt.life <= 0) { pt.sp.visible = false; continue; }
      pt.vy -= pt.grav * dt;
      pt.sp.position.x += pt.vx * dt; pt.sp.position.y += pt.vy * dt; pt.sp.position.z += pt.vz * dt;
      if (pt.sp.position.y < 0.05) { pt.sp.position.y = 0.05; pt.vy *= -0.35; }
      const k = pt.life / pt.max;
      pt.sp.material.opacity = Math.min(1, k * 1.6);
      pt.sp.scale.setScalar(pt.size * (0.5 + k * 0.6 + pt.grow * (1 - k)));
    }
  }

  // ===================== 环形冲击波 / 预警圈 =====================
  function spawnRing(x, z, color, fromR, toR, dur, opacity) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: opacity == null ? 0.9 : opacity, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
    const m = new THREE.Mesh(GEO.ring, mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.07, z);
    m.scale.setScalar(Math.max(0.05, fromR));
    scene.add(m);
    rings.push({ mesh: m, t: 0, dur, fromR, toR, op: opacity == null ? 0.9 : opacity });
  }
  function updateRings(dt) {
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i]; r.t += dt;
      const k = clamp(r.t / r.dur, 0, 1);
      r.mesh.scale.setScalar(r.fromR + (r.toR - r.fromR) * k);
      r.mesh.material.opacity = r.op * (1 - k);
      if (k >= 1) { scene.remove(r.mesh); r.mesh.material.dispose(); rings.splice(i, 1); }
    }
  }

  // ===================== 敌人 =====================
  function spawnEnemy(type, w) {
    if (enemies.length > 90) return null;
    const def = ENEMY_DEFS[type];
    const isBoss = type === 'boss';
    const hpMul = isBoss ? 1 + (Math.floor(w / 5) - 1) * 0.55 : 1 + (w - 1) * 0.14;
    const a = Math.random() * TAU;
    const rad = isBoss ? ARENA_R - 2.6 : ARENA_R - 0.7 - Math.random() * 1.2;
    let x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    if (isBoss) {
      // Boss 从远侧上半弧登场，且尽量远离玩家当前位置
      let far = -1, ba = -Math.PI / 2;
      for (let i = 0; i < 13; i++) {
        const ca = -Math.PI + 0.35 + (i / 12) * (Math.PI - 0.7);
        const px = Math.cos(ca) * rad, pz = Math.sin(ca) * rad;
        const dd = (px - p.x) * (px - p.x) + (pz - p.z) * (pz - p.z);
        if (dd > far) { far = dd; ba = ca; }
      }
      x = Math.cos(ba) * rad; z = Math.sin(ba) * rad;
    } else if (z > 1.8) {
      // 近侧（镜头下方）屏幕外的弧段镜像到远端，敌人永远从可见区域入场
      z = -z;
    }

    const group = new THREE.Group();
    const body = new THREE.Group();
    group.add(body);
    const mat = new THREE.MeshStandardMaterial({
      color: def.color, emissive: def.emissive, emissiveIntensity: 0.35, roughness: 0.45, metalness: 0.18, flatShading: true,
    });
    const mesh = new THREE.Mesh(GEO[def.geo], mat);
    const r = def.r * (type === 'elite' ? 1.05 : 1);
    mesh.scale.setScalar(r);
    if (type === 'dart') mesh.scale.set(r * 0.95, r * 1.15, r * 0.95);
    body.add(mesh);

    if (isBoss) {
      // 暗星领主：核心 + 旋转星环 + 双角 + 发光核心
      mesh.scale.setScalar(r * 0.92);
      const ringMat = new THREE.MeshStandardMaterial({ color: 0x2a1a6a, emissive: 0x8a5cff, emissiveIntensity: 0.9, roughness: 0.3, metalness: 0.5, flatShading: true });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 1.35, 0.2, 8, 32), ringMat);
      ring.rotation.x = Math.PI / 2.3; body.add(ring);
      const ring2 = new THREE.Mesh(new THREE.TorusGeometry(r * 1.1, 0.12, 8, 28), ringMat);
      ring2.rotation.x = Math.PI / 2; ring2.rotation.z = 0.5; body.add(ring2);
      const hornMat = new THREE.MeshStandardMaterial({ color: 0xff7b9a, emissive: 0xff3b6a, emissiveIntensity: 0.7, roughness: 0.35, flatShading: true });
      [-1, 1].forEach((s) => {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.34, 1.5, 6), hornMat);
        horn.position.set(s * r * 0.62, r * 0.92, 0); horn.rotation.z = -s * 0.5; body.add(horn);
      });
      const core = new THREE.Mesh(GEO.ico, new THREE.MeshBasicMaterial({ color: 0xff6a9a }));
      core.scale.setScalar(r * 0.32); core.position.set(0, r * 0.05, r * 0.85); body.add(core);
      group.userData.ring = ring; group.userData.ring2 = ring2; group.userData.core = core;
    } else {
      // 眼睛
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const pupMat = new THREE.MeshBasicMaterial({ color: 0x161028 });
      [-1, 1].forEach((s) => {
        const eye = new THREE.Mesh(GEO.eye, eyeMat); eye.scale.setScalar(r * 0.24); eye.position.set(s * r * 0.3, r * 0.16, r * 0.8); body.add(eye);
        const pup = new THREE.Mesh(GEO.eye, pupMat); pup.scale.setScalar(r * 0.12); pup.position.set(s * r * 0.3, r * 0.16, r * 0.95); body.add(pup);
      });
      if (type === 'elite') {
        const crownMat = new THREE.MeshStandardMaterial({ color: 0xffe08a, emissive: 0xffb040, emissiveIntensity: 0.7, roughness: 0.3, flatShading: true });
        for (let i = 0; i < 5; i++) {
          const a2 = i / 5 * TAU;
          const spike = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.55, 5), crownMat);
          spike.position.set(Math.cos(a2) * r * 0.55, r * 0.86, Math.sin(a2) * r * 0.55);
          spike.rotation.z = -Math.cos(a2) * 0.5; spike.rotation.x = Math.sin(a2) * 0.5;
          body.add(spike);
        }
      } else if (type === 'splitter') {
        // 裂变星泡：身边两颗小泡环绕
        const orb = new THREE.Group();
        const bm = new THREE.MeshStandardMaterial({ color: 0xc8ff8a, emissive: 0x4a9a2a, emissiveIntensity: 0.5, roughness: 0.4, flatShading: true });
        for (let i = 0; i < 2; i++) {
          const b = new THREE.Mesh(GEO.ico, bm);
          b.scale.setScalar(r * 0.42);
          b.position.set(Math.cos(i * Math.PI) * r * 1.0, r * 0.15, Math.sin(i * Math.PI) * r * 1.0);
          orb.add(b);
        }
        body.add(orb); group.userData.orbit = orb;
      } else if (type === 'bomber') {
        // 爆裂星虫：浑身尖刺
        const sm = new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0xff5a22, emissiveIntensity: 0.7, roughness: 0.35, flatShading: true });
        for (let i = 0; i < 6; i++) {
          const a2 = i / 6 * TAU;
          const sp = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.36, 4), sm);
          sp.position.set(Math.cos(a2) * r * 0.95, r * 0.2 + Math.sin(a2 * 3) * 0.12, Math.sin(a2) * r * 0.95);
          sp.rotation.z = -Math.cos(a2) * 1.2; sp.rotation.x = Math.sin(a2) * 1.2;
          body.add(sp);
        }
      } else if (type === 'charger') {
        // 狂角冲兽：前额双角
        const hm = new THREE.MeshStandardMaterial({ color: 0xffe0c2, emissive: 0xff7a4a, emissiveIntensity: 0.4, roughness: 0.35, flatShading: true });
        [-1, 1].forEach((sd) => {
          const horn = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.64, 5), hm);
          horn.position.set(sd * r * 0.42, r * 0.62, r * 0.62);
          horn.rotation.x = Math.PI / 3; horn.rotation.z = -sd * 0.3;
          body.add(horn);
        });
      } else if (type === 'healer') {
        // 星祝祭司：头顶光环 + 环绕圣珠
        const hm = new THREE.MeshBasicMaterial({ color: 0x7dffb0, transparent: true, opacity: 0.85 });
        const halo = new THREE.Mesh(new THREE.TorusGeometry(r * 0.72, 0.06, 6, 24), hm);
        halo.rotation.x = Math.PI / 2; halo.position.y = r * 1.55; body.add(halo);
        const orb = new THREE.Group();
        for (let i = 0; i < 3; i++) {
          const b = new THREE.Mesh(GEO.octa, hm);
          b.scale.setScalar(r * 0.16);
          b.position.set(Math.cos(i / 3 * TAU) * r * 1.05, r * 0.35, Math.sin(i / 3 * TAU) * r * 1.05);
          orb.add(b);
        }
        body.add(orb); group.userData.orbit = orb;
      } else if (type === 'spiral') {
        // 幻旋眼：斜置星环 + 环绕光点
        const rm = new THREE.MeshBasicMaterial({ color: 0xffd45c, transparent: true, opacity: 0.8 });
        const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 1.25, 0.055, 6, 26), rm);
        ring.rotation.x = Math.PI / 2.4; body.add(ring);
        const orb = new THREE.Group();
        for (let i = 0; i < 2; i++) {
          const b = new THREE.Mesh(GEO.octa, rm);
          b.scale.setScalar(r * 0.2);
          b.position.set(Math.cos(i / 2 * TAU) * r * 1.25, 0, Math.sin(i / 2 * TAU) * r * 1.25);
          orb.add(b);
        }
        body.add(orb); group.userData.orbit = orb;
      }
    }
    // 光晕 + 阴影
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: texGlow, color: def.color, transparent: true, opacity: isBoss ? 0.5 : 0.32, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.scale.setScalar(r * (isBoss ? 4.6 : 3.9)); halo.position.y = 0.1; body.add(halo);
    const shadow = new THREE.Mesh(GEO.circle, MAT.shadow);
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.025; shadow.scale.setScalar(r * 1.2);
    group.add(shadow);

    body.position.y = r * 0.88;
    group.position.set(x, 0, z);
    scene.add(group);

    const hp = def.hp * hpMul;
    const e = {
      type, def, group, body, mesh, mat, r, x, z, hp, maxHp: hp, dead: false, flash: 0,
      speed: def.speed + (isBoss ? 0 : Math.min(0.7, (w - 1) * 0.028)),
      dmg: def.dmg, xpVal: def.xp, scoreVal: def.score,
      slowT: 0, burnT: 0, burnDps: 0, burnAcc: 0, seed: Math.random() * TAU, faceYaw: 0,
      isBoss, shootCd: 1.2 + Math.random() * 1.6,
      ringCd: 2.6, fanCd: 1.6, chargeCd: 5.5, summonCd: 6.5, tele: 0, charging: 0, recover: 0, chargeX: 0, chargeZ: 0,
      fuse: -1, healCd: 2.2 + Math.random() * 1.5, spiralA: Math.random() * TAU, waveVal: w,
      baseY: 0,
    };
    if (type === 'charger') e.chargeCd = 1.8 + Math.random() * 2.2;
    enemies.push(e);
    if (isBoss) {
      bossRef = e;
      spawnRing(x, z, 0xff5c8a, 1, r * 3.2, 0.7, 0.9);
      spawnBurst({ x, y: 1.4, z }, [0xff5c8a, 0x8a5cff, 0xffd166], 36, { speed: 6, life: 0.9, size: 0.8 });
    } else {
      spawnBurst({ x, y: 0.6, z }, def.color, 6, { speed: 2.2, life: 0.45, size: 0.45, up: 0.4 });
    }
    return e;
  }

  function countType(type) {
    let n = 0;
    for (const e of enemies) if (!e.dead && e.type === type) n++;
    return n;
  }
  function pickEnemyType(w) {
    const r = Math.random();
    if (w <= 1) return 'dust';
    if (w === 2) return r < 0.68 ? 'dust' : 'dart';
    if (w === 3) return r < 0.5 ? 'dust' : r < 0.8 ? 'dart' : 'tank';
    if (w === 4) return r < 0.42 ? 'dust' : r < 0.68 ? 'dart' : r < 0.84 ? 'tank' : 'splitter';
    if (w === 5) return r < 0.42 ? 'dust' : r < 0.68 ? 'dart' : r < 0.82 ? 'splitter' : r < 0.9 ? 'tank' : 'bomber';
    if (w === 6) return r < 0.34 ? 'dust' : r < 0.54 ? 'dart' : r < 0.68 ? 'splitter' : r < 0.84 ? 'bomber' : 'tank';
    if (w === 7) return r < 0.26 ? 'dust' : r < 0.46 ? 'dart' : r < 0.6 ? 'splitter' : r < 0.74 ? 'bomber' : r < 0.87 ? 'charger' : 'tank';
    if (w < 10) {
      return r < 0.2 ? 'dust' : r < 0.36 ? 'dart' : r < 0.48 ? 'splitter' : r < 0.6 ? 'bomber' : r < 0.72 ? 'charger' : r < 0.82 ? 'tank' : r < 0.92 ? 'caster' : 'healer';
    }
    return r < 0.15 ? 'dust' : r < 0.29 ? 'dart' : r < 0.4 ? 'splitter' : r < 0.51 ? 'bomber' : r < 0.63 ? 'charger' : r < 0.73 ? 'tank'
      : r < 0.81 ? 'caster' : r < 0.9 ? 'spiral' : 'healer';
  }

  function spawnTick(dt) {
    spawnTimer -= dt;
    if (spawnTimer > 0) return;
    const w = wave;
    const bossAlive = !!(bossRef && !bossRef.dead);
    const baseInterval = Math.max(0.55, 1.28 - w * 0.04);
    spawnTimer = baseInterval * (bossAlive ? 1.9 : 1);
    const count = 1 + Math.floor(w / 4) + (Math.random() < 0.28 ? 1 : 0);
    for (let k = 0; k < count; k++) {
      let t = pickEnemyType(w);
      if (t === 'healer' && countType('healer') >= 2) t = Math.random() < 0.5 ? 'dart' : 'dust';
      else if ((t === 'caster' || t === 'spiral') && countType(t) >= 3) t = Math.random() < 0.5 ? 'dart' : 'dust';
      else if (t === 'bomber' && countType('bomber') >= 4) t = 'dust';
      spawnEnemy(t, w);
    }
    if (w >= 4 && !eliteSpawned && waveTimer < (isBossWave() ? 999 : WAVE_LEN * 0.55)) {
      eliteSpawned = true;
      spawnEnemy('elite', w);
      toast('精英星兽出现！', 1.5, ICON('crit'));
    }
  }

  function damageEnemy(e, dmg, crit, silent) {
    if (e.dead) return;
    e.hp -= dmg;
    e.flash = 1;
    if (!silent) {
      if (crit) { S.crit(); spawnDmg({ x: e.x, y: e.body.position.y + e.r * 0.7, z: e.z }, Math.round(dmg), 'crit'); }
      else { if (Math.random() < 0.55) spawnDmg({ x: e.x, y: e.body.position.y + e.r * 0.7, z: e.z }, Math.round(dmg), ''); if (Math.random() < 0.35) S.hit(); }
    }
    if (e.isBoss && Math.random() < 0.3) S.bossHit();
    if (e.hp <= 0) {
      e.dead = true;
      onEnemyKilled(e);
    }
  }

  function onEnemyKilled(e) {
    scene.remove(e.group);
    e.mat.dispose();
    kills++;
    score += e.scoreVal;
    const col = [e.def.color, 0xffe29a, 0xffffff];
    spawnBurst({ x: e.x, y: 0.7, z: e.z }, col, e.isBoss ? 70 : e.type === 'elite' ? 26 : 10, { speed: e.isBoss ? 8 : 4, life: e.isBoss ? 1.2 : 0.6, size: e.isBoss ? 0.9 : 0.5 });
    if (e.isBoss) {
      S.explode(); shake = Math.max(shake, 0.8);
      spawnRing(e.x, e.z, 0xff7b9a, 1, 7, 0.6, 0.9);
      toast('暗星领主被击败！', 2.0, ICON('bomb-time'));
      if (waveTimer > 1.2) waveTimer = 1.2;
      bossRef = null;
      $('boss-bar').classList.remove('show');
    } else {
      S.enemyDie();
    }
    if (e.type === 'splitter' && enemies.length < 84) {
      const ang = Math.random() * TAU;
      for (let sd = -1; sd <= 1; sd += 2) {
        const sh = spawnEnemy('shard', e.waveVal);
        if (sh) {
          sh.x = clamp(e.x + Math.cos(ang) * 0.8 * sd, -ARENA_R + 1, ARENA_R - 1);
          sh.z = clamp(e.z + Math.sin(ang) * 0.8 * sd, -ARENA_R + 1, ARENA_R - 1);
          sh.group.position.set(sh.x, 0, sh.z);
        }
      }
    }
    dropLoot(e);
    // 爆裂星阵：击杀爆炸（范围随等级小幅成长，带触发间隔，避免连锁清屏）
    if (p.killBlastLv > 0 && !e.isBoss && killBlastCd <= 0) {
      killBlastCd = Math.max(0.42, 0.72 - 0.08 * (p.killBlastLv - 1)); // Lv1 0.72s → Lv4 0.48s
      const rad = 1.0 + 0.2 * p.killBlastLv, dmg = 14 + 8 * p.killBlastLv;
      spawnRing(e.x, e.z, 0xffb86b, 0.3, rad, 0.28, 0.75);
      splashDamage(e.x, e.z, rad, dmg, e);
    }
    // 嗜血星刃：击杀回血
    if (p.bloodLv > 0 && p.hp < p.maxHp && Math.random() < 0.14 + 0.06 * p.bloodLv) {
      p.hp = Math.min(p.maxHp, p.hp + 14);
      spawnDmg({ x: p.x, y: 1.8, z: p.z }, '+14', 'heal');
    }
  }

  function splashDamage(x, z, radius, dmg, exclude, silent) {
    const r2 = radius * radius;
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      if (e.dead || e === exclude) continue;
      const dx = e.x - x, dz = e.z - z;
      if (dx * dx + dz * dz < (radius + e.r) * (radius + e.r)) damageEnemy(e, dmg, false, silent);
    }
  }

  function chainLightning(from, baseDmg) {
    const hit = [from];
    const pts = [new THREE.Vector3(from.x, 1.0, from.z)];
    let cx = from.x, cz = from.z;
    const links = 2 + p.thunderLv;
    for (let k = 0; k < links; k++) {
      let best = null, bd = 5.0 * 5.0;
      for (const e of enemies) {
        if (e.dead || hit.includes(e)) continue;
        const dx = e.x - cx, dz = e.z - cz, d = dx * dx + dz * dz;
        if (d < bd) { bd = d; best = e; }
      }
      if (!best) break;
      hit.push(best);
      pts.push(new THREE.Vector3(best.x, 1.0, best.z));
      damageEnemy(best, baseDmg, false, false);
      cx = best.x; cz = best.z;
    }
    if (pts.length > 1) {
      S.thunder();
      const g = new THREE.BufferGeometry().setFromPoints(pts);
      const m = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.95 }));
      scene.add(m);
      fxLines.push({ line: m, t: 0, dur: 0.2 });
    }
  }

  function updateFxLines(dt) {
    for (let i = fxLines.length - 1; i >= 0; i--) {
      const f = fxLines[i]; f.t += dt;
      f.line.material.opacity = Math.max(0, 0.95 * (1 - f.t / f.dur));
      if (f.t >= f.dur) { scene.remove(f.line); f.line.geometry.dispose(); f.line.material.dispose(); fxLines.splice(i, 1); }
    }
  }

  // ===================== 敌人子弹 =====================
  function spawnEBullet(x, z, vx, vz, color, r) {
    const mat = color === 'boss' ? MAT.ebulletBoss : color === 'spiral' ? MAT.ebulletSpiral : MAT.ebullet;
    const m = new THREE.Mesh(GEO.ebullet, mat);
    m.scale.setScalar(r || 0.26);
    m.position.set(x, 0.9, z);
    const haloColor = color === 'boss' ? 0xc06bff : color === 'spiral' ? 0xffb347 : 0xff5c7a;
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: texGlow, color: haloColor, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.scale.setScalar((r || 0.26) * 5.2);
    m.add(halo);
    scene.add(m);
    ebullets.push({ mesh: m, x, z, vx, vz, life: 6.5, r: (r || 0.26) + 0.22 });
  }

  function updateEBullets(dt) {
    for (let i = ebullets.length - 1; i >= 0; i--) {
      const b = ebullets[i];
      b.x += b.vx * dt; b.z += b.vz * dt; b.life -= dt;
      b.mesh.position.set(b.x, 0.9, b.z);
      let gone = b.life <= 0 || b.x * b.x + b.z * b.z > (ARENA_R + 2) * (ARENA_R + 2);
      if (!gone) {
        const dx = p.x - b.x, dz = p.z - b.z;
        if (dx * dx + dz * dz < (b.r + 0.45) * (b.r + 0.45)) {
          if (p.invuln <= 0 && p.dashT <= 0) hurtPlayer(20, b.x, b.z);
          gone = true;
        }
      }
      if (gone) { scene.remove(b.mesh); ebullets.splice(i, 1); }
    }
  }

  function explodeBomber(e) {
    if (e.dead) return;
    e.dead = true;
    const rad = 2.6;
    spawnRing(e.x, e.z, 0xff6a3c, 0.4, rad, 0.42, 0.9);
    spawnBurst({ x: e.x, y: 0.7, z: e.z }, [0xffb347, 0xff5a22, 0xffe29a], 22, { speed: 6, life: 0.6, size: 0.7, up: 1.2 });
    S.explode(); shake = Math.max(shake, 0.35);
    const pdx = p.x - e.x, pdz = p.z - e.z;
    if (pdx * pdx + pdz * pdz < (rad + 0.4) * (rad + 0.4)) hurtPlayer(40, e.x, e.z);
    // 自爆波及其他敌人（同类除外）
    for (let i = enemies.length - 1; i >= 0; i--) {
      const o = enemies[i];
      if (o.dead || o === e || o.type === 'bomber' || o.isBoss) continue;
      const ox = o.x - e.x, oz = o.z - e.z;
      if (ox * ox + oz * oz < (rad + o.r) * (rad + o.r)) damageEnemy(o, 16 + e.waveVal * 2.5, false, true);
    }
    onEnemyKilled(e);
  }

  // ===================== 玩家星弹 / 飞弹 / 陨石 =====================
  function nearestEnemy(x, z, maxDist) {
    let best = null, bd = maxDist * maxDist;
    for (const e of enemies) {
      if (e.dead) continue;
      const dx = e.x - x, dz = e.z - z, d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  function fireBolts() {
    const target = nearestEnemy(p.x, p.z, p.range);
    if (!target) return;
    const baseA = Math.atan2(target.x - p.x, target.z - p.z);
    const n = p.shots;
    for (let k = 0; k < n; k++) {
      const a = baseA + (k - (n - 1) / 2) * 0.13;
      const crit = Math.random() < p.crit;
      const mesh = new THREE.Mesh(GEO.bolt, crit ? MAT.boltCrit : MAT.bolt);
      mesh.scale.setScalar(crit ? 1.45 : 1);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: texGlow, color: crit ? 0xffd75e : 0x7be7ff, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }));
      halo.scale.setScalar(crit ? 1.7 : 1.3);
      mesh.add(halo);
      mesh.position.set(p.x, 0.95, p.z);
      scene.add(mesh);
      bolts.push({
        mesh, x: p.x, z: p.z, vx: Math.sin(a) * p.boltSpeed, vz: Math.cos(a) * p.boltSpeed,
        life: p.range / p.boltSpeed + 0.25, dmg: p.dmg, crit,
      });
    }
    S.shoot();
  }

  function updateBolts(dt) {
    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i];
      b.x += b.vx * dt; b.z += b.vz * dt; b.life -= dt;
      b.mesh.position.set(b.x, 0.95, b.z);
      b.mesh.rotation.y += dt * 9;
      let remove = b.life <= 0 || b.x * b.x + b.z * b.z > (ARENA_R + 1.5) * (ARENA_R + 1.5);
      if (!remove) {
        for (const e of enemies) {
          if (e.dead) continue;
          const dx = e.x - b.x, dz = e.z - b.z, rr = e.r + 0.38;
          if (dx * dx + dz * dz < rr * rr) {
            let dmg = b.dmg;
            if (e.slowT > 0 && p.frostLv > 0) dmg *= 1 + 0.20 * p.frostLv;
            if (b.crit) dmg *= p.critMul;
            damageEnemy(e, dmg, b.crit);
            if (p.fireLv > 0) { e.burnT = 2.5; e.burnDps = Math.max(e.burnDps, 6 * p.fireLv); }
            if (p.frostLv > 0) { e.slowT = 1.5; if (Math.random() < 0.3) S.frost(); }
            if (p.thunderLv > 0 && Math.random() < 0.22 + 0.08 * p.thunderLv) chainLightning(e, dmg * 0.75);
            if (p.boltBlastR > 0) {
              spawnRing(b.x, b.z, 0x9fe8ff, 0.2, p.boltBlastR, 0.22, 0.7);
              splashDamage(b.x, b.z, p.boltBlastR, dmg * 0.6, e, true);
            }
            remove = true;
            break;
          }
        }
      }
      if (remove) { scene.remove(b.mesh); bolts.splice(i, 1); }
    }
  }

  function launchMissiles() {
    const n = p.missileLv;
    for (let k = 0; k < n; k++) {
      const target = enemies[Math.floor(Math.random() * enemies.length)];
      if (!target || target.dead) continue;
      const mesh = new THREE.Mesh(GEO.cone, new THREE.MeshBasicMaterial({ color: 0xffc46b }));
      mesh.scale.set(0.34, 0.6, 0.34);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: texGlow, color: 0xffa040, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
      halo.scale.setScalar(1.6); mesh.add(halo);
      mesh.position.set(p.x, 1.0, p.z);
      scene.add(mesh);
      missiles.push({ mesh, x: p.x, z: p.z, target, speed: 14, life: 3.2, dmg: 20 + 8 * p.missileLv, wob: Math.random() * TAU });
    }
    S.shoot();
  }

  function updateMissiles(dt) {
    for (let i = missiles.length - 1; i >= 0; i--) {
      const m = missiles[i];
      m.life -= dt;
      let tx = m.x, tz = m.z - 1;
      if (m.target && !m.target.dead) { tx = m.target.x; tz = m.target.z; }
      let dx = tx - m.x, dz = tz - m.z;
      const d = Math.hypot(dx, dz) || 1;
      m.x += dx / d * m.speed * dt; m.z += dz / d * m.speed * dt;
      m.mesh.position.set(m.x, 1.0, m.z);
      m.mesh.rotation.y = Math.atan2(dx, dz);
      m.mesh.rotation.x = Math.PI / 2;
      let boom = m.life <= 0;
      if (m.target && !m.target.dead) {
        const ddx = m.target.x - m.x, ddz = m.target.z - m.z;
        if (ddx * ddx + ddz * ddz < (m.target.r + 0.5) * (m.target.r + 0.5)) boom = true;
      }
      if (boom) {
        const rad = 1.7;
        spawnRing(m.x, m.z, 0xffb86b, 0.3, rad, 0.3, 0.85);
        spawnBurst({ x: m.x, y: 0.8, z: m.z }, [0xffc46b, 0xff7b5c], 10, { speed: 3.4, life: 0.45, size: 0.55 });
        splashDamage(m.x, m.z, rad, m.dmg, null, false);
        S.explode();
        scene.remove(m.mesh); m.mesh.material.dispose(); missiles.splice(i, 1);
      }
    }
  }

  function castMeteor() {
    const alive = enemies.filter((e) => !e.dead);
    let tx, tz;
    if (alive.length) {
      const t = alive[Math.floor(Math.random() * alive.length)];
      tx = t.x + (Math.random() - 0.5) * 1.6; tz = t.z + (Math.random() - 0.5) * 1.6;
    } else { tx = p.x + (Math.random() - 0.5) * 8; tz = p.z + (Math.random() - 0.5) * 8; }
    const rad = 2.3 + 0.15 * p.meteorLv, delay = 0.8;
    spawnRing(tx, tz, 0xff8a4c, 0.3, rad, delay, 0.7);
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.7, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffb05c }));
    m.position.set(tx + 2, 14, tz + 1);
    scene.add(m);
    meteors.push({ mesh: m, x: tx, z: tz, t: 0, delay, rad, dmg: 36 + 14 * p.meteorLv });
    S.meteor();
  }

  function updateMeteors(dt) {
    for (let i = meteors.length - 1; i >= 0; i--) {
      const mt = meteors[i]; mt.t += dt;
      const k = clamp(mt.t / mt.delay, 0, 1);
      mt.mesh.position.set(mt.x + 2 * (1 - k), 14 * (1 - k) + 0.6, mt.z + 1 * (1 - k));
      if (k >= 1) {
        spawnBurst({ x: mt.x, y: 0.6, z: mt.z }, [0xffb05c, 0xff6a4a, 0xffe29a], 26, { speed: 6, life: 0.7, size: 0.8, up: 1.6 });
        spawnRing(mt.x, mt.z, 0xff7b4c, 0.4, mt.rad, 0.35, 0.95);
        splashDamage(mt.x, mt.z, mt.rad, mt.dmg, null, false);
        shake = Math.max(shake, 0.3);
        S.explode();
        scene.remove(mt.mesh); mt.mesh.geometry.dispose(); mt.mesh.material.dispose(); meteors.splice(i, 1);
      }
    }
  }

  function castBomb() {
    const alive = enemies.filter((e) => !e.dead);
    if (!alive.length) return;
    // 找最密集点
    let best = alive[0], bestScore = -1;
    for (let i = 0; i < Math.min(alive.length, 18); i++) {
      const a = alive[i]; let s = 0;
      for (const b of alive) { const dx = a.x - b.x, dz = a.z - b.z; if (dx * dx + dz * dz < 9) s++; }
      if (s > bestScore) { bestScore = s; best = a; }
    }
    const rad = 3.2, delay = 0.55;
    spawnRing(best.x, best.z, 0xff5c8a, 0.4, rad, delay, 0.8);
    const m = new THREE.Mesh(GEO.dodeca, new THREE.MeshBasicMaterial({ color: 0xff5c8a }));
    m.scale.setScalar(0.7); m.position.set(best.x, 9, best.z);
    scene.add(m);
    meteors.push({ mesh: m, x: best.x, z: best.z, t: 0, delay, rad, dmg: 60 + 25 * p.bombTimeLv });
    S.pickupBomb();
  }

  // ===================== 环绕物：星珠 / 烈焰 / 炮塔 =====================
  function rebuildOrbs() {
    orbs.forEach((o) => scene.remove(o.mesh));
    orbs = [];
    for (let i = 0; i < p.orbCount; i++) {
      const mesh = new THREE.Mesh(GEO.octa, new THREE.MeshBasicMaterial({ color: 0xffd166 }));
      mesh.scale.setScalar(0.42);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: texGlow, color: 0xffc24d, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }));
      halo.scale.setScalar(1.7); mesh.add(halo);
      scene.add(mesh);
      orbs.push({ mesh, a: i / Math.max(1, p.orbCount) * TAU });
    }
    // 烈焰披风光环
    if (auraMesh) { scene.remove(auraMesh); auraMesh.geometry.dispose(); auraMesh.material.dispose(); auraMesh = null; }
    if (p.auraLv > 0) {
      const rad = 2.3 + 0.4 * p.auraLv;
      const mat = new THREE.MeshBasicMaterial({ color: 0xff8a4c, transparent: true, opacity: 0.3, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
      auraMesh = new THREE.Mesh(new THREE.RingGeometry(rad * 0.82, rad, 48), mat);
      auraMesh.rotation.x = -Math.PI / 2; auraMesh.position.y = 0.06;
      scene.add(auraMesh);
    }
    rebuildTurrets();
  }

  function rebuildTurrets() {
    turrets.forEach((t) => scene.remove(t.mesh));
    turrets = [];
    for (let i = 0; i < p.turretLv; i++) {
      const g = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 0.36, 10), new THREE.MeshStandardMaterial({ color: 0x4b5c9a, roughness: 0.4, metalness: 0.4, flatShading: true }));
      const gun = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.6, 6), new THREE.MeshStandardMaterial({ color: 0x9fe8ff, emissive: 0x3ab8e8, emissiveIntensity: 0.8, roughness: 0.3 }));
      gun.rotation.x = Math.PI / 2; gun.position.set(0, 0.34, 0.42);
      g.add(base, gun);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: texGlow, color: 0x7be7ff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
      halo.scale.setScalar(1.9); halo.position.y = 0.3; g.add(halo);
      scene.add(g);
      turrets.push({ mesh: g, a: i / Math.max(1, p.turretLv) * TAU + 1.2, cd: 0.3 + i * 0.25 });
    }
  }

  function updateOrbsAndAura(dt) {
    const t = perf;
    // 环绕星珠
    const orbR = 3.0;
    orbTick -= dt;
    const orbHit = orbTick <= 0;
    if (orbHit) orbTick = 0.25;
    for (const o of orbs) {
      o.a += dt * 2.5;
      const ox = p.x + Math.cos(o.a) * orbR, oz = p.z + Math.sin(o.a) * orbR;
      o.mesh.position.set(ox, 1.0 + Math.sin(t * 5 + o.a) * 0.12, oz);
      o.mesh.rotation.y += dt * 4;
      if (orbHit) {
        const dmg = 9 + 5 * p.orbCount;
        for (const e of enemies) {
          if (e.dead) continue;
          const dx = e.x - ox, dz = e.z - oz, rr = e.r + 0.62;
          if (dx * dx + dz * dz < rr * rr) damageEnemy(e, dmg, false, false);
        }
      }
    }
    // 烈焰披风
    if (auraMesh) {
      const rad = 2.3 + 0.4 * p.auraLv;
      auraMesh.scale.setScalar(1 + Math.sin(t * 3.2) * 0.035);
      auraMesh.material.opacity = 0.24 + Math.sin(t * 6) * 0.07;
      auraTick -= dt;
      if (auraTick <= 0) {
        auraTick = 0.5;
        const dmg = 6 + 3 * p.auraLv;
        for (const e of enemies) {
          if (e.dead) continue;
          const dx = e.x - p.x, dz = e.z - p.z, rr = rad + e.r;
          if (dx * dx + dz * dz < rr * rr) damageEnemy(e, dmg, false, false);
        }
      }
    }
    // 炮塔
    for (const tu of turrets) {
      tu.a += dt * 0.9;
      const tx = p.x + Math.cos(tu.a) * 2.05, tz = p.z + Math.sin(tu.a) * 2.05;
      tu.mesh.position.set(tx, 0.75 + Math.sin(t * 4 + tu.a) * 0.08, tz);
      tu.cd -= dt;
      if (tu.cd <= 0) {
        const target = nearestEnemy(tx, tz, 10.5);
        if (target) {
          tu.cd = Math.max(0.3, 0.72 - 0.08 * p.turretLv);
          const a = Math.atan2(target.x - tx, target.z - tz);
          tu.mesh.rotation.y = a;
          const dmg = 10 + 5 * p.turretLv;
          const mesh = new THREE.Mesh(GEO.bolt, MAT.bolt);
          mesh.scale.setScalar(0.8);
          mesh.position.set(tx, 0.95, tz);
          scene.add(mesh);
          bolts.push({ mesh, x: tx, z: tz, vx: Math.sin(a) * 17, vz: Math.cos(a) * 17, life: 0.85, dmg, crit: false });
          S.shoot();
        }
      }
    }
  }

  // ===================== 拾取物 =====================
  function spawnPickup(type, x, z, value) {
    if (pickups.length > 140) {
      // 合并最老的星能，避免堆积
      const old = pickups.find((q) => q.type === 'xp');
      if (old && type === 'xp') { old.value += (value || 1); return; }
    }
    let mesh;
    if (type === 'xp') {
      mesh = new THREE.Mesh(GEO.pickup, new THREE.MeshBasicMaterial({ color: value >= 5 ? 0xffd166 : 0x7be7ff }));
      mesh.scale.setScalar(value >= 5 ? 1.25 : 0.9);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: texGlow, color: value >= 5 ? 0xffd166 : 0x7be7ff, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false }));
      halo.scale.setScalar(value >= 5 ? 2.2 : 1.5); mesh.add(halo);
    } else if (type === 'heal') {
      mesh = new THREE.Mesh(GEO.ico, new THREE.MeshBasicMaterial({ color: 0x7dffb0 }));
      mesh.scale.setScalar(0.42);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: texGlow, color: 0x7dffb0, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }));
      halo.scale.setScalar(2.2); mesh.add(halo);
    } else if (type === 'magnet') {
      mesh = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.1, 8, 18), new THREE.MeshBasicMaterial({ color: 0x9fb8ff }));
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: texGlow, color: 0x9fb8ff, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }));
      halo.scale.setScalar(2.2); mesh.add(halo);
    } else {
      mesh = new THREE.Mesh(GEO.dodeca, new THREE.MeshBasicMaterial({ color: 0xff6a8a }));
      mesh.scale.setScalar(0.4);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: texGlow, color: 0xff6a8a, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
      halo.scale.setScalar(2.4); mesh.add(halo);
    }
    const ang = Math.random() * TAU, sp = 1.2 + Math.random() * 1.6;
    scene.add(mesh);
    pickups.push({ type, mesh, x, z, vx: Math.cos(ang) * sp, vz: Math.sin(ang) * sp, value: value || 1, pulled: false, age: 0, seed: Math.random() * TAU });
  }

  function dropLoot(e) {
    if (e.isBoss) {
      for (let i = 0; i < 14; i++) spawnPickup('xp', e.x + (Math.random() - 0.5) * 3, e.z + (Math.random() - 0.5) * 3, 4);
      spawnPickup('heal', e.x + 1.4, e.z, 1); spawnPickup('magnet', e.x - 1.4, e.z, 1);
      if (bombDropCd <= 0) { spawnPickup('bomb', e.x, e.z + 1.4, 1); bombDropCd = 16; }
      return;
    }
    if (e.type === 'elite') {
      for (let i = 0; i < 4; i++) spawnPickup('xp', e.x + (Math.random() - 0.5) * 1.4, e.z + (Math.random() - 0.5) * 1.4, 2);
      spawnPickup(Math.random() < 0.65 ? 'heal' : 'magnet', e.x, e.z, 1);
      return;
    }
    if (e.type === 'tank' || e.type === 'caster') {
      spawnPickup('xp', e.x, e.z, e.xpVal);
    } else {
      spawnPickup('xp', e.x, e.z, e.xpVal);
    }
    const r = Math.random();
    const healC = 0.07 * p.dropMul, magC = 0.028 * p.dropMul, bombC = 0.02 * p.dropMul;
    if (r < healC) spawnPickup('heal', e.x, e.z, 1);
    else if (r < healC + magC) spawnPickup('magnet', e.x, e.z, 1);
    else if (r < healC + magC + bombC) {
      // 星爆：有掉落间隔，且场上同时只允许存在一个
      const hasBomb = pickups.some((q) => q.type === 'bomb');
      if (bombDropCd <= 0 && !hasBomb) {
        spawnPickup('bomb', e.x, e.z, 1);
        bombDropCd = 16;
      }
    }
  }

  function updatePickups(dt) {
    const pr = p.pickupR, pr2 = pr * pr;
    for (let i = pickups.length - 1; i >= 0; i--) {
      const q = pickups[i];
      q.age += dt;
      let dx = p.x - q.x, dz = p.z - q.z;
      const d2 = dx * dx + dz * dz;
      if (!q.pulled && (d2 < pr2 || q.age > 22)) q.pulled = true;
      if (q.pulled) {
        const d = Math.sqrt(d2) || 1;
        const sp = 10 + q.age * 5;
        q.x += dx / d * sp * dt; q.z += dz / d * sp * dt;
        if (d < 0.62) {
          collectPickup(q);
          scene.remove(q.mesh);
          pickups.splice(i, 1);
          continue;
        }
      } else {
        q.x += q.vx * dt; q.z += q.vz * dt;
        q.vx *= Math.exp(-5 * dt); q.vz *= Math.exp(-5 * dt);
      }
      const rr = Math.hypot(q.x, q.z);
      if (rr > ARENA_R - 0.4) { q.x *= (ARENA_R - 0.4) / rr; q.z *= (ARENA_R - 0.4) / rr; }
      q.mesh.position.set(q.x, 0.62 + Math.sin(perf * 3 + q.seed) * 0.12, q.z);
      q.mesh.rotation.y += dt * 2.4;
    }
  }

  function collectPickup(q) {
    if (q.type === 'xp') {
      S.xp();
      gainXp(q.value);
    } else if (q.type === 'heal') {
      p.hp = Math.min(p.maxHp, p.hp + 30);
      S.heal(); spawnDmg({ x: p.x, y: 1.9, z: p.z }, '+30', 'heal');
      toast('星愈药水 · 回复生命', 1.2, ICON('heal'));
    } else if (q.type === 'magnet') {
      pickups.forEach((it) => { it.pulled = true; });
      S.pickupBomb();
      spawnRing(p.x, p.z, 0x9fb8ff, 0.5, p.pickupR + 8, 0.5, 0.7);
      toast('星磁脉冲 · 全场拾取！', 1.3, ICON('lucky-bag'));
    } else if (q.type === 'bomb') {
      // 星爆：只清除玩家周围一定范围内的敌人（不再是全场清屏）
      const rad = 7.0;
      S.explode(); shake = Math.max(shake, 0.6);
      spawnRing(p.x, p.z, 0xff7b9a, 1, rad, 0.6, 0.9);
      spawnBurst({ x: p.x, y: 1, z: p.z }, [0xff7b9a, 0xffd166, 0x9fe8ff], 40, { speed: 9, life: 0.8, size: 0.8 });
      const dmg = 70 + wave * 12;
      for (let i = enemies.length - 1; i >= 0; i--) {
        const e = enemies[i];
        if (e.dead) continue;
        const dx = e.x - p.x, dz = e.z - p.z, rr2 = rad + e.r;
        if (dx * dx + dz * dz <= rr2 * rr2) damageEnemy(e, dmg, false, true);
      }
      toast('星爆清除 · 周围敌人！', 1.4, ICON('bomb-time'));
    }
  }

  // ===================== 玩家：移动 / 冲刺 / 受伤 / 升级 =====================
  function recalc() {
    const L = (id) => upgLv[id] || 0;
    p.maxHp = 100 + 20 * L('sword-shield') + 20 * L('heal');
    p.moveSpeed = 7.6 * (1 + 0.10 * L('swift'));
    p.fireInterval = 0.30 / (1 + 0.10 * L('swift'));
    p.shots = 1 + L('liannu');
    p.dmg = 12 * (1 + 0.15 * L('blast'));
    p.crit = 0.08 + 0.12 * L('crit') + 0.08 * L('clover');
    p.critMul = 2.2 + 0.35 * L('crit');
    p.pickupR = 3.0 * (1 + 0.35 * L('lucky-bag') + 0.25 * L('star-field'));
    p.xpMul = 1 + 0.30 * L('study') + 0.12 * L('clover');
    p.dropMul = 1 + 0.12 * L('lucky-bag') + 0.12 * L('clover');
    p.range = 12 * (1 + 0.15 * L('star-field'));
    p.boltSpeed = 20 * (1 + 0.15 * L('star-field'));
    p.dr = Math.min(0.55, 0.10 * L('sword-shield'));
    p.regen = 7 * L('heal');
    p.dashCdMax = 2.6 * Math.pow(0.8, L('dash'));
    p.dashDmg = 35 * L('dash');
    p.orbCount = L('orbit');
    p.auraLv = L('flame-armor');
    p.thunderLv = L('thunder');
    p.missileLv = L('missile');
    p.meteorLv = L('meteor');
    p.killBlastLv = L('blast-matrix');
    p.frostLv = L('frost');
    p.bloodLv = L('blood');
    p.turretLv = L('turret');
    p.boltBlastR = L('blast') > 0 ? 1.1 + 0.45 * L('blast') : 0;
    p.fireLv = L('fire');
    p.healDroneLv = L('heal-drone');
    p.bombTimeLv = L('bomb-time');
  }

  function getInput() {
    let ix = 0, iz = 0;
    if (keys.KeyA || keys.ArrowLeft) ix -= 1;
    if (keys.KeyD || keys.ArrowRight) ix += 1;
    if (keys.KeyW || keys.ArrowUp) iz -= 1;
    if (keys.KeyS || keys.ArrowDown) iz += 1;
    if (joy.active) { ix += joy.x; iz += joy.y; }
    const l = Math.hypot(ix, iz);
    if (l > 1) { ix /= l; iz /= l; }
    return { x: ix, z: iz, len: Math.min(1, l) };
  }

  function tryDash() {
    if (state !== 'playing' || p.dashCd > 0) return;
    const inp = getInput();
    let dx = inp.x, dz = inp.z;
    if (Math.hypot(dx, dz) < 0.25) { dx = Math.sin(p.yaw); dz = Math.cos(p.yaw); }
    const l = Math.hypot(dx, dz) || 1;
    p.dashX = dx / l; p.dashZ = dz / l;
    p.dashT = 0.18; p.dashCd = p.dashCdMax; p.invuln = Math.max(p.invuln, 0.32);
    p.dashHit = new Set();
    eggy.triggerJump(); eggy.pulseSquash(0.9);
    S.dash();
    $('speed-fx').classList.add('on');
    spawnBurst({ x: p.x, y: 0.5, z: p.z }, [0x8feaff, 0xffffff], 16, { speed: 5, life: 0.5, size: 0.5, up: 0.6 });
  }

  function hurtPlayer(dmg, sx, sz) {
    if (state !== 'playing' || p.invuln > 0 || p.dashT > 0) return;
    const real = Math.max(10, dmg * (1 - p.dr));
    p.hp -= real; p.invuln = 1.15;
    S.hurt(); shake = Math.max(shake, 0.5);
    hurtFlashT = 0.35; $('hurt-vignette').classList.add('show');
    spawnDmg({ x: p.x, y: 1.8, z: p.z }, '-' + Math.round(real), 'player');
    const dx = p.x - sx, dz = p.z - sz, l = Math.hypot(dx, dz) || 1;
    p.kx += dx / l * 5.5; p.kz += dz / l * 5.5;
    eggy.pulseSquash(-0.3);
    if (p.hp <= 0) { p.hp = 0; endGame(); }
  }

  function gainXp(v) {
    p.xp += v * p.xpMul;
    while (p.xp >= p.xpNeed) {
      p.xp -= p.xpNeed;
      p.level++;
      p.xpNeed = xpNeed(p.level);
      pendingLevels++;
    }
    if (pendingLevels > 0 && state === 'playing') openLevelUp();
  }

  function rollChoices() {
    const pool = UPGRADES.filter((u) => (upgLv[u.id] || 0) < u.max);
    const out = [];
    while (out.length < 3 && pool.length) {
      const i = Math.floor(Math.random() * pool.length);
      out.push(pool.splice(i, 1)[0]);
    }
    return out;
  }

  function openLevelUp() {
    pendingLevels--;
    state = 'levelup';
    currentChoices = rollChoices();
    const box = $('lv-cards'); box.innerHTML = '';
    currentChoices.forEach((u, i) => {
      const lv = upgLv[u.id] || 0;
      const card = document.createElement('div');
      card.className = 'lv-card' + (lv === 0 ? ' new' : '');
      card.innerHTML =
        '<span class="key">' + (i + 1) + '</span>' +
        '<img src="' + ICON(u.icon) + '" alt="">' +
        '<h3>' + u.name + '</h3>' +
        '<span class="lv-tag">' + (lv === 0 ? '新强化' : 'Lv.' + lv + ' → Lv.' + (lv + 1)) + '</span>' +
        '<p>' + u.desc(lv + 1) + '</p>';
      card.onclick = () => chooseUpgrade(i);
      box.appendChild(card);
    });
    $('lv-title').textContent = 'Lv.' + p.level + ' 星能觉醒 · 选择一项强化';
    show('levelup', true);
    S.levelUp(); S.duckBgm(true);
    $('speed-fx').classList.remove('on');
  }

  function chooseUpgrade(i) {
    if (state !== 'levelup') return;
    const u = currentChoices[i];
    if (!u) return;
    const prevMax = p.maxHp;
    upgLv[u.id] = (upgLv[u.id] || 0) + 1;
    recalc();
    if (p.maxHp > prevMax) p.hp = Math.min(p.maxHp, p.hp + (p.maxHp - prevMax));
    rebuildOrbs();
    renderUpgStrip();
    S.select();
    toast(u.name + ' Lv.' + upgLv[u.id] + '！', 1.3, ICON(u.icon));
    show('levelup', false);
    if (pendingLevels > 0) { openLevelUp(); return; }
    S.duckBgm(false);
    state = 'playing';
    last = performance.now();
  }

  function renderUpgStrip() {
    const box = $('upg-strip'); box.innerHTML = '';
    const owned = UPGRADES.filter((u) => upgLv[u.id]);
    const maxShow = 9;
    const showCount = owned.length > 10 ? maxShow : 10;
    owned.slice(0, showCount).forEach((u) => {
      const lv = upgLv[u.id];
      const d = document.createElement('div');
      d.className = 'upg-chip';
      d.title = u.name + ' Lv.' + lv;
      d.innerHTML = '<img src="' + ICON(u.icon) + '" alt=""><b>' + lv + '</b>';
      box.appendChild(d);
    });
    if (owned.length > 10) {
      const more = document.createElement('div');
      more.className = 'upg-chip upg-more';
      more.textContent = '+' + (owned.length - showCount);
      more.title = '还有 ' + (owned.length - showCount) + ' 项强化：' + owned.slice(showCount).map((u) => u.name + ' Lv.' + upgLv[u.id]).join('、');
      box.appendChild(more);
    }
  }

  // ===================== 波次 =====================
  function startWave() {
    waveTimer = isBossWave() ? 999 : Math.max(16, WAVE_LEN - wave * 0.25);
    spawnTimer = 1.4;
    eliteSpawned = false;
    if (isBossWave()) {
      spawnEnemy('boss', wave);
      S.bossWarn();
      showBanner('第 ' + wave + ' 波', '暗星领主来袭！', true);
      spawnTimer = 3.2;
    } else {
      S.waveStart();
      const subs = ['守住星核！', '暗星军团逼近…', '爆裂星虫靠近会自爆，优先点掉！', '裂变星泡死后会分裂！', '狂角冲兽冲锋前会蓄力红圈！', '星祝祭司正在治疗同伴，先解决它！', '小心幽灵灯的扇形弹幕！', '坚持住，蛋仔！'];
      showBanner('第 ' + wave + ' 波', subs[(wave - 1) % subs.length], false);
    }
  }

  function nextWave() {
    S.waveClear();
    score += 50 + wave * 15;
    spawnBurst({ x: p.x, y: 1, z: p.z }, [0xffd166, 0x7be7ff, 0xa98bff], 26, { speed: 5, life: 0.9, size: 0.7, up: 1.4 });
    spawnPickup('xp', p.x + 1.2, p.z + 0.6, 2);
    wave++;
    startWave();
  }

  // ===================== 主流程 =====================
  function resetRun() {
    clearField();
    upgLv = {};
    p.x = 0; p.z = 0; p.vx = 0; p.vz = 0; p.kx = 0; p.kz = 0; p.yaw = Math.PI;
    p.hp = 100; p.level = 1; p.xp = 0; p.xpNeed = xpNeed(1);
    p.invuln = 0; p.dashT = 0; p.dashCd = 0; p.dashHit = null;
    recalc(); p.hp = p.maxHp;
    elapsed = 0; score = 0; kills = 0; wave = 1; waveTimer = 0; spawnTimer = 1.4; eliteSpawned = false;
    pendingLevels = 0; currentChoices = [];
    missileTimer = 2.0; meteorTimer = 3.0; bombTimer = 5.0; droneTimer = 6.0; fireTimer = 0; orbTick = 0; auraTick = 0; regenAcc = 0;
    killBlastCd = 0; bombDropCd = 0;
    shake = 0; hurtFlashT = 0;
    $('hurt-vignette').classList.remove('show');
    $('boss-bar').classList.remove('show');
    $('speed-fx').classList.remove('on');
    renderUpgStrip();
    updateHUD();
  }

  function clearField() {
    enemies.forEach((e) => { scene.remove(e.group); e.mat.dispose(); }); enemies = [];
    bolts.forEach((b) => scene.remove(b.mesh)); bolts = [];
    ebullets.forEach((b) => scene.remove(b.mesh)); ebullets = [];
    pickups.forEach((q) => scene.remove(q.mesh)); pickups = [];
    missiles.forEach((m) => scene.remove(m.mesh)); missiles = [];
    meteors.forEach((m) => scene.remove(m.mesh)); meteors = [];
    fxLines.forEach((f) => { scene.remove(f.line); f.line.geometry.dispose(); f.line.material.dispose(); }); fxLines = [];
    rings.forEach((r) => { scene.remove(r.mesh); r.mesh.material.dispose(); }); rings = [];
    orbs.forEach((o) => scene.remove(o.mesh)); orbs = [];
    turrets.forEach((t) => scene.remove(t.mesh)); turrets = [];
    if (auraMesh) { scene.remove(auraMesh); auraMesh.geometry.dispose(); auraMesh.material.dispose(); auraMesh = null; }
    bossRef = null;
  }

  function startGame() {
    S.unlock(); S.start();
    resetRun();
    rebuildOrbs();
    state = 'playing';
    show('title', false); show('pause', false); show('result', false); show('levelup', false);
    $('hud').classList.add('visible');
    syncTouch();
    eggy.setWaveLoop(false); eggy.resetPose();
    eggy.root.position.set(p.x, 0, p.z); eggy.root.rotation.y = p.yaw;
    S.duckBgm(false);
    last = performance.now();
    startWave();
  }

  function goHome() {
    S.click(); S.duckBgm(false);
    state = 'title'; clearField();
    show('pause', false); show('result', false); show('levelup', false); show('title', true);
    $('hud').classList.remove('visible'); $('touch').classList.remove('visible');
    $('speed-fx').classList.remove('on'); $('hurt-vignette').classList.remove('show');
    p.x = 0; p.z = 0; p.yaw = Math.PI;
    eggy.root.position.set(0, 0, 0); eggy.root.rotation.y = Math.PI;
    eggy.setWaveLoop(true); eggy.playWave();
    updateTitleBest();
  }

  function togglePause() {
    if (state === 'playing') {
      state = 'paused'; S.unlock(); S.pause();
      show('pause', true); $('touch').classList.remove('visible');
      $('pause-sub').textContent = '第 ' + wave + ' 波 · Lv.' + p.level + ' · 击败 ' + kills;
    } else if (state === 'paused') {
      state = 'playing'; S.resume();
      show('pause', false); syncTouch();
      last = performance.now();
    }
  }

  function endGame() {
    if (state !== 'playing') return;
    state = 'result';
    $('hud').classList.remove('visible'); $('touch').classList.remove('visible');
    $('speed-fx').classList.remove('on'); $('boss-bar').classList.remove('show');
    const newBest = score > best;
    if (newBest) { best = score; localStorage.setItem('skyEggyStarBest', String(best)); }
    if (wave > bestWave) { bestWave = wave; localStorage.setItem('skyEggyStarBestWave', String(bestWave)); }
    const grade = score >= 6000 ? 'S' : score >= 3500 ? 'A' : score >= 1800 ? 'B' : 'C';
    $('res-kicker').textContent = '星核失守 · 蛋仔被暗星军团击倒了';
    $('res-title').textContent = newBest ? '刷新最高纪录！' : '本轮结算';
    $('grade').textContent = grade;
    $('res-wave').textContent = wave;
    $('res-kills').textContent = kills;
    $('res-level').textContent = 'Lv.' + p.level;
    $('res-time').textContent = formatTime(elapsed);
    $('res-score').textContent = score;
    $('res-best').textContent = best;
    show('result', true);
    eggy.setWaveLoop(false); eggy.resetPose();
    S.gameOver(); S.duckBgm(true);
    $('speed-fx').classList.remove('on');
  }

  function showBanner(title, sub, boss) {
    const el = $('wave-banner');
    $('wave-banner-title').textContent = title;
    $('wave-banner-sub').textContent = sub || '';
    el.classList.toggle('boss', !!boss);
    el.classList.add('show');
    bannerTimer = boss ? 2.4 : 1.7;
  }

  // ===================== 每帧逻辑 =====================
  function step(dt) {
    elapsed += dt;
    waveTimer -= dt;
    if (killBlastCd > 0) killBlastCd -= dt;
    if (bombDropCd > 0) bombDropCd -= dt;
    p.invuln = Math.max(0, p.invuln - dt);
    p.dashCd = Math.max(0, p.dashCd - dt);

    // 输入与移动
    const inp = getInput();
    if (p.dashT > 0) {
      p.dashT -= dt;
      p.x += p.dashX * 26 * dt; p.z += p.dashZ * 26 * dt;
      // 冲刺路径伤害
      if (p.dashDmg > 0) {
        for (const e of enemies) {
          if (e.dead || p.dashHit.has(e)) continue;
          const dx = e.x - p.x, dz = e.z - p.z, rr = e.r + 1.15;
          if (dx * dx + dz * dz < rr * rr) { p.dashHit.add(e); damageEnemy(e, p.dashDmg, false, false); }
        }
      }
      if (Math.random() < dt * 40) spawnBurst({ x: p.x, y: 0.5, z: p.z }, 0x8feaff, 1, { speed: 1.2, life: 0.3, size: 0.45, up: 0.2 });
      if (p.dashT <= 0) $('speed-fx').classList.remove('on');
    } else {
      const sp = p.moveSpeed;
      const ax = inp.x * sp, az = inp.z * sp;
      const k = Math.min(1, dt * 14);
      p.vx += (ax - p.vx) * k; p.vz += (az - p.vz) * k;
      p.x += (p.vx + p.kx) * dt; p.z += (p.vz + p.kz) * dt;
    }
    p.kx *= Math.exp(-7 * dt); p.kz *= Math.exp(-7 * dt);
    const rr = Math.hypot(p.x, p.z);
    if (rr > PLAY_R) { p.x *= PLAY_R / rr; p.z *= PLAY_R / rr; }

    // 朝向：移动朝移动方向，静止面向最近敌人
    const spd = Math.hypot(p.vx, p.vz);
    let targetYaw = p.yaw;
    if (p.dashT > 0) targetYaw = Math.atan2(p.dashX, p.dashZ);
    else if (spd > 0.6) targetYaw = Math.atan2(p.vx, p.vz);
    else { const ne = nearestEnemy(p.x, p.z, 20); if (ne) targetYaw = Math.atan2(ne.x - p.x, ne.z - p.z); }
    let dyaw = targetYaw - p.yaw;
    while (dyaw > Math.PI) dyaw -= TAU;
    while (dyaw < -Math.PI) dyaw += TAU;
    p.yaw += dyaw * Math.min(1, dt * 12);

    // 回复
    if (p.regen > 0 && p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + p.regen * dt);
    if (p.healDroneLv > 0) {
      droneTimer -= dt;
      if (droneTimer <= 0) {
        droneTimer = Math.max(4.0, 8.5 - 1.5 * p.healDroneLv);
        if (p.hp < p.maxHp) {
          p.hp = Math.min(p.maxHp, p.hp + 20);
          spawnDmg({ x: p.x, y: 1.9, z: p.z }, '+20', 'heal');
          spawnRing(p.x, p.z, 0x7dffb0, 0.4, 2.6, 0.45, 0.8);
          S.heal();
        }
      }
    }

    // 武器计时器
    fireTimer -= dt;
    if (fireTimer <= 0) { fireTimer = p.fireInterval; fireBolts(); }
    if (p.missileLv > 0) { missileTimer -= dt; if (missileTimer <= 0) { missileTimer = Math.max(1.1, 2.6 - 0.35 * p.missileLv); launchMissiles(); } }
    if (p.meteorLv > 0) { meteorTimer -= dt; if (meteorTimer <= 0) { meteorTimer = Math.max(1.8, 4.0 - 0.4 * p.meteorLv); castMeteor(); } }
    if (p.bombTimeLv > 0) { bombTimer -= dt; if (bombTimer <= 0) { bombTimer = Math.max(6.0, 14 - 2.5 * p.bombTimeLv); castBomb(); } }

    // 波次生成与结束
    if (enemies.length < 88) spawnTick(dt);
    if (isBossWave()) {
      if (!(bossRef && !bossRef.dead) && waveTimer > 1.0 && elapsed > 2) waveTimer = Math.min(waveTimer, 1.0);
    }
    if (waveTimer <= 0) nextWave();

    updateEnemies(dt);
    updateOrbsAndAura(dt);
    updateBolts(dt);
    updateEBullets(dt);
    updateMissiles(dt);
    updateMeteors(dt);
    updatePickups(dt);
    updateFxLines(dt);

    // 清理死亡敌人
    let hasDead = false;
    for (const e of enemies) if (e.dead) { hasDead = true; break; }
    if (hasDead) enemies = enemies.filter((e) => !e.dead);

    // 角色动画
    eggy.root.position.set(p.x, 0, p.z);
    eggy.root.rotation.y = p.yaw;
    eggy.update(dt, { speed: p.dashT > 0 ? 7 : spd, vy: 0, grounded: true, finale: false });

    // 玩家光晕跟随
    if (p.ring) {
      p.ring.position.set(p.x, 0.035, p.z);
      p.ring.material.opacity = 0.42 + Math.sin(perf * 3.4) * 0.1;
      p.ring.rotation.z += dt * 0.6;
    }
    if (playerLight) playerLight.position.set(p.x, 4.2, p.z);

    updateHUD();
  }

  function updateEnemies(dt) {
    const t = perf;
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      if (e.dead) continue;
      // 状态衰减
      e.flash = Math.max(0, e.flash - dt * 5);
      e.slowT = Math.max(0, e.slowT - dt);
      if (e.burnT > 0) {
        e.burnT -= dt; e.burnAcc += dt;
        if (e.burnAcc >= 0.5) {
          e.burnAcc -= 0.5;
          damageEnemy(e, e.burnDps * 0.5, false, true);
          if (e.dead) continue;
          spawnBurst({ x: e.x, y: 0.9, z: e.z }, 0xff8a4c, 1, { speed: 0.8, life: 0.35, size: 0.4, up: 1 });
        }
      }
      const slowMul = e.slowT > 0 ? 0.62 : 1;
      const dx = p.x - e.x, dz = p.z - e.z;
      const dist = Math.hypot(dx, dz) || 1;
      const ux = dx / dist, uz = dz / dist;

      if (e.isBoss) {
        // ===== Boss AI =====
        e.ringCd -= dt; e.fanCd -= dt; e.summonCd -= dt;
        if (e.charging > 0) {
          e.charging -= dt;
          e.x += e.chargeX * 15 * dt; e.z += e.chargeZ * 15 * dt;
          if (Math.random() < dt * 50) spawnBurst({ x: e.x, y: 0.8, z: e.z }, [0xc06bff, 0xff5c8a], 2, { speed: 1.5, life: 0.4, size: 0.7, up: 0.3 });
          if (e.charging <= 0) e.chargeCd = 6.0;
        } else if (e.tele > 0) {
          e.tele -= dt;
          e.body.scale.setScalar(1 + Math.sin(t * 30) * 0.04);
          if (e.tele <= 0) {
            e.charging = 0.62; e.body.scale.setScalar(1);
            spawnRing(e.x, e.z, 0xff5c8a, 0.5, 3.4, 0.3, 0.8);
            S.bossRoar();
          }
        } else {
          e.chargeCd -= dt;
          e.x += (ux * e.speed + Math.cos(e.seed + t * 0.7) * 0.4) * slowMul * dt;
          e.z += (uz * e.speed + Math.sin(e.seed + t * 0.7) * 0.4) * slowMul * dt;
          if (e.chargeCd <= 0) {
            e.tele = 0.75; e.chargeCd = 99;
            const l = dist || 1; e.chargeX = ux; e.chargeZ = uz;
          }
        }
        if (e.ringCd <= 0) {
          e.ringCd = Math.max(1.9, 3.2 - wave * 0.03);
          const n = 12 + Math.min(10, Math.floor(wave / 5) * 2);
          const off = Math.random() * TAU;
          for (let k = 0; k < n; k++) {
            const a = off + k / n * TAU;
            spawnEBullet(e.x, e.z, Math.cos(a) * 6.2, Math.sin(a) * 6.2, 'boss', 0.28);
          }
          spawnRing(e.x, e.z, 0xc06bff, 0.6, 3.2, 0.35, 0.7);
          S.bossRoar();
        }
        if (e.fanCd <= 0) {
          e.fanCd = 2.1;
          const baseA = Math.atan2(ux, uz);
          for (let k = -2; k <= 2; k++) {
            const a = baseA + k * 0.16;
            spawnEBullet(e.x, e.z, Math.sin(a) * 7.4, Math.cos(a) * 7.4, 'boss', 0.25);
          }
        }
        if (e.summonCd <= 0) {
          e.summonCd = 9.5;
          for (let k = 0; k < 3; k++) {
            const a = Math.random() * TAU;
            const st = wave >= 15 ? (k === 0 ? 'tank' : k === 1 ? 'charger' : 'dart') : wave >= 10 ? (k === 0 ? 'tank' : 'dart') : 'dust';
            const child = spawnEnemy(st, wave);
            if (child) { child.x = e.x + Math.cos(a) * 2.6; child.z = e.z + Math.sin(a) * 2.6; }
          }
          toast('暗星领主召唤援军！', 1.2);
        }
        // Boss 环旋转
        if (e.group.userData.ring) { e.group.userData.ring.rotation.z += dt * 1.6; e.group.userData.ring2.rotation.z -= dt * 2.2; }
      } else if (e.type === 'caster') {
        // 幽灵灯：保持距离并射击，第 9 波起改为三连扇形
        if (dist < 6.2) { e.x -= ux * e.speed * slowMul * dt; e.z -= uz * e.speed * slowMul * dt; }
        else if (dist > 9.5) { e.x += ux * e.speed * slowMul * dt; e.z += uz * e.speed * slowMul * dt; }
        else { e.x += -uz * e.speed * 0.6 * slowMul * dt; e.z += ux * e.speed * 0.6 * slowMul * dt; }
        e.shootCd -= dt;
        if (e.shootCd <= 0 && dist < 14) {
          e.shootCd = 2.5;
          const baseA = Math.atan2(ux, uz);
          const n = e.waveVal >= 9 ? 3 : 1;
          for (let k = 0; k < n; k++) {
            const a = baseA + (k - (n - 1) / 2) * 0.26;
            spawnEBullet(e.x, e.z, Math.sin(a) * 6.4, Math.cos(a) * 6.4, 'normal', 0.24);
          }
        }
      } else if (e.type === 'spiral') {
        // 幻旋眼：环绕游走并喷射旋转弹幕
        const tang = e.seed > Math.PI ? 1 : -1;
        const radial = dist < 6.6 ? -1 : dist > 8.8 ? 1 : 0;
        e.x += (-uz * tang * 0.85 + ux * radial) * e.speed * slowMul * dt;
        e.z += (ux * tang * 0.85 + uz * radial) * e.speed * slowMul * dt;
        e.shootCd -= dt;
        if (e.shootCd <= 0) {
          e.shootCd = 1.7;
          e.spiralA += 0.55;
          for (let k = 0; k < 2; k++) {
            const a = e.spiralA + k * Math.PI;
            spawnEBullet(e.x, e.z, Math.cos(a) * 5.0, Math.sin(a) * 5.0, 'spiral', 0.22);
          }
        }
      } else if (e.type === 'charger') {
        // 狂角冲兽：蓄力后直线冲锋
        if (e.charging > 0) {
          e.charging -= dt;
          e.x += e.chargeX * 17 * dt; e.z += e.chargeZ * 17 * dt;
          if (Math.random() < dt * 30) spawnBurst({ x: e.x, y: 0.6, z: e.z }, [0xff6b6b, 0xffd0c2], 1, { speed: 1.4, life: 0.3, size: 0.5, up: 0.3 });
          if (e.charging <= 0) e.recover = 0.7;
        } else if (e.tele > 0) {
          e.tele -= dt;
          if (e.tele <= 0) {
            e.charging = 0.46; e.recover = 0; e.chargeX = ux; e.chargeZ = uz;
            spawnRing(e.x, e.z, 0xff6b6b, 0.4, 3.0, 0.28, 0.75);
          }
        } else if (e.recover > 0) {
          e.recover -= dt;
        } else {
          e.chargeCd -= dt;
          if (e.chargeCd <= 0 && dist < 9.5 && dist > 1.6) {
            e.tele = 0.55; e.chargeCd = 2.6 + Math.random() * 1.2;
            spawnRing(e.x, e.z, 0xff3b4a, 0.3, 1.0, 0.55, 0.8);
          } else if (dist > 1.4) {
            e.x += ux * e.speed * slowMul * dt; e.z += uz * e.speed * slowMul * dt;
          }
        }
      } else if (e.type === 'bomber') {
        // 爆裂星虫：贴近后引信倒计时自爆
        if (e.fuse >= 0) {
          e.fuse -= dt;
          if (e.fuse <= 0) { explodeBomber(e); continue; }
        } else {
          const wob = Math.sin(t * 3 + e.seed) * 0.2;
          e.x += (ux + -uz * wob) * e.speed * slowMul * dt;
          e.z += (uz + ux * wob) * e.speed * slowMul * dt;
          if (dist < 2.7) {
            e.fuse = 0.85;
            spawnRing(e.x, e.z, 0xff6a3c, 0.4, 2.6, 0.85, 0.85);
          }
        }
      } else if (e.type === 'healer') {
        // 星祝祭司：保持距离，定期治疗周围敌人
        if (dist < 7.4) { e.x -= ux * e.speed * slowMul * dt; e.z -= uz * e.speed * slowMul * dt; }
        else if (dist > 11) { e.x += ux * e.speed * slowMul * dt; e.z += uz * e.speed * slowMul * dt; }
        else { e.x += -uz * e.speed * 0.55 * slowMul * dt; e.z += ux * e.speed * 0.55 * slowMul * dt; }
        e.healCd -= dt;
        if (e.healCd <= 0) {
          e.healCd = 4.2;
          const amt = 8 + e.waveVal * 1.2;
          let healed = 0;
          for (const o of enemies) {
            if (o.dead || o === e || o.isBoss || o.hp >= o.maxHp) continue;
            const ox = o.x - e.x, oz = o.z - e.z;
            if (ox * ox + oz * oz < 6.8 * 6.8) {
              o.hp = Math.min(o.maxHp, o.hp + amt);
              healed++;
              spawnDmg({ x: o.x, y: o.body.position.y + o.r * 0.7, z: o.z }, '+' + Math.round(amt), 'heal');
              spawnRing(o.x, o.z, 0x5cf2b0, 0.3, 1.2, 0.35, 0.7);
            }
          }
          if (healed) spawnRing(e.x, e.z, 0x5cf2b0, 0.6, 6.8, 0.5, 0.55);
        }
      } else {
        const wob = Math.sin(t * 2.2 + e.seed) * 0.28;
        e.x += (ux + -uz * wob) * e.speed * slowMul * dt;
        e.z += (uz + ux * wob) * e.speed * slowMul * dt;
      }

      // 边界钳制
      const er = Math.hypot(e.x, e.z);
      const maxR = ARENA_R - e.r * 0.5;
      if (er > maxR) { e.x *= maxR / er; e.z *= maxR / er; }

      // 接触伤害
      const pdx = p.x - e.x, pdz = p.z - e.z;
      const pd = Math.hypot(pdx, pdz);
      if (pd < e.r + 0.58) hurtPlayer(e.dmg, e.x, e.z);

      // 位置与动画
      e.group.position.set(e.x, 0, e.z);
      e.group.rotation.y = Math.atan2(dx, dz);
      const bob = Math.sin(t * 4 + e.seed) * 0.08;
      e.body.position.y = e.r * 0.88 + bob;
      e.body.rotation.z = Math.sin(t * 2.5 + e.seed) * 0.06;
      if (e.tele > 0) e.body.rotation.y = Math.sin(t * 40) * 0.05; else e.body.rotation.y = 0;
      // 特殊体型：蓄力 / 冲锋 / 引信膨胀
      if (e.type === 'charger') {
        if (e.tele > 0) e.body.scale.setScalar(1 + Math.sin(t * 38) * 0.05);
        else if (e.recover > 0) e.body.scale.setScalar(0.92);
        else if (e.charging > 0) e.body.scale.setScalar(1.1);
        else e.body.scale.setScalar(1);
      } else if (e.type === 'bomber') {
        if (e.fuse >= 0) e.body.scale.setScalar(1 + (1 - clamp(e.fuse / 0.85, 0, 1)) * 0.25 + Math.sin(t * 42) * 0.04);
        else e.body.scale.setScalar(1);
      } else if (e.body.scale.x !== 1) e.body.scale.setScalar(1);
      if (e.group.userData.orbit) e.group.userData.orbit.rotation.y += dt * 2.4;
      // 受击闪白 / 灼烧 / 冰冻色调
      const baseEm = e.isBoss ? 0.4 : 0.35;
      if (e.type === 'bomber' && e.fuse >= 0) {
        e.mat.emissive.setHex(0xff2a1a);
        e.mat.emissiveIntensity = 0.6 + (1 - clamp(e.fuse / 0.85, 0, 1)) * 1.6;
      } else {
        e.mat.emissiveIntensity = baseEm + e.flash * 1.6;
        if (e.flash > 0.05) e.mat.emissive.setHex(0xffffff); else e.mat.emissive.setHex(e.def.emissive);
      }
      if (e.slowT > 0) e.mesh.material.color.setHex(0x9fd8ff); else e.mesh.material.color.setHex(e.def.color);
      e.mesh.scale.setScalar(e.r * (e.type === 'dart' ? 0.95 : 1) * (1 + e.flash * 0.12));
    }

    // 简单分离，避免叠成一团
    for (let i = 0; i < enemies.length; i++) {
      const a = enemies[i]; if (a.dead) continue;
      for (let j = i + 1; j < Math.min(enemies.length, i + 6); j++) {
        const b = enemies[j]; if (b.dead) continue;
        const dx = b.x - a.x, dz = b.z - a.z, min = a.r + b.r, d2 = dx * dx + dz * dz;
        if (d2 > 0.0001 && d2 < min * min) {
          const d = Math.sqrt(d2), push = (min - d) * 0.5, px2 = dx / d * push, pz2 = dz / d * push;
          if (!a.isBoss) { a.x -= px2; a.z -= pz2; }
          if (!b.isBoss) { b.x += px2; b.z += pz2; }
        }
      }
    }
  }

  function updateHUD() {
    const hpPct = clamp(p.hp / p.maxHp, 0, 1) * 100;
    $('hp-fill').style.width = hpPct.toFixed(1) + '%';
    $('hp-text').textContent = Math.max(0, Math.ceil(p.hp)) + ' / ' + Math.round(p.maxHp);
    $('lv-badge').textContent = 'Lv.' + p.level;
    $('xp-fill').style.width = (clamp(p.xp / p.xpNeed, 0, 1) * 100).toFixed(1) + '%';
    $('xp-text').textContent = Math.floor(p.xp) + ' / ' + p.xpNeed;
    $('wave-label').textContent = '第 ' + wave + ' 波' + (isBossWave() ? ' · BOSS' : '');
    $('wave-timer').textContent = isBossWave() ? '决战' : Math.max(0, Math.ceil(waveTimer)) + 's';
    $('stat-score').textContent = score;
    $('stat-kills').textContent = kills;
    const b = enemies.find((e) => e.isBoss && !e.dead);
    const bb = $('boss-bar');
    if (b) {
      bb.classList.add('show');
      $('boss-fill').style.width = (clamp(b.hp / b.maxHp, 0, 1) * 100).toFixed(1) + '%';
      $('boss-hp-text').textContent = Math.max(0, Math.ceil(b.hp)) + ' / ' + Math.round(b.maxHp);
    } else bb.classList.remove('show');
    // 移动端冲刺冷却
    const db = $('touch-dash'), cdEl = $('dash-cd');
    if (db) {
      if (p.dashCd > 0) { db.classList.add('cooling'); cdEl.textContent = p.dashCd.toFixed(1); }
      else { db.classList.remove('cooling'); cdEl.textContent = ''; }
    }
  }

  // ===================== 飘字 =====================
  function buildDmgPool() {
    const layer = $('damage-layer');
    for (let i = 0; i < 36; i++) {
      const el = document.createElement('div');
      el.className = 'dmg';
      el.style.opacity = '0';
      layer.appendChild(el);
      dmgPool.push({ el, active: false });
    }
  }
  function spawnDmg(pos, text, cls) {
    let slot = dmgPool.find((d) => !d.active);
    if (!slot) { slot = dmgActive.shift(); if (!slot) return; }
    slot.active = true;
    slot.el.textContent = text;
    slot.el.className = 'dmg ' + (cls || '');
    slot.el.style.opacity = '1';
    slot.x = pos.x + (Math.random() - 0.5) * 0.6;
    slot.y = pos.y + (Math.random() - 0.5) * 0.3;
    slot.z = pos.z + (Math.random() - 0.5) * 0.4;
    slot.t = 0; slot.dur = cls === 'crit' ? 0.75 : 0.62;
    slot.cls = cls || '';
    dmgActive.push(slot);
  }
  const _v = new THREE.Vector3();
  function updateDmgNumbers(dt) {
    if (!camera) return;
    camera.updateMatrixWorld();
    for (let i = dmgActive.length - 1; i >= 0; i--) {
      const d = dmgActive[i];
      d.t += dt;
      if (d.t >= d.dur) {
        d.active = false; d.el.style.opacity = '0';
        dmgActive.splice(i, 1);
        continue;
      }
      const k = d.t / d.dur;
      _v.set(d.x, d.y + k * 1.4, d.z).project(camera);
      const sx = (_v.x * 0.5 + 0.5) * window.innerWidth;
      const sy = (-_v.y * 0.5 + 0.5) * window.innerHeight;
      const sc = d.cls === 'crit' ? 1 + (1 - k) * 0.35 : 1 - k * 0.12;
      d.el.style.transform = 'translate(' + sx.toFixed(1) + 'px,' + sy.toFixed(1) + 'px) translate(-50%,-50%) scale(' + sc.toFixed(2) + ')';
      d.el.style.opacity = String(Math.min(1, (1 - k) * 2.2));
    }
  }

  // ===================== 相机与环境动画 =====================
  function updateCamera(dt) {
    if (!camera) return;
    let tx, ty, tz, lx, ly, lz;
    if (state === 'title') {
      const a = perf * 0.14;
      tx = Math.sin(a) * 15.5; ty = 10.5; tz = Math.cos(a) * 15.5;
      lx = 0; ly = 1.2; lz = 0;
      camera.position.lerp(_v.set(tx, ty, tz), 1 - Math.exp(-2.2 * dt));
      camera.lookAt(lx, ly, lz);
      return;
    }
    tx = p.x * 0.62; ty = 15.2; tz = p.z * 0.62 + 13.2;
    lx = p.x * 0.62; ly = 0.6; lz = p.z * 0.62 - 0.8;
    if (state === 'result') { ty = 16.5; tz = p.z * 0.62 + 14.5; }
    camera.position.lerp(_v.set(tx, ty, tz), 1 - Math.exp(-4.2 * dt));
    if (shake > 0.001) {
      shake = Math.max(0, shake - dt * 1.6);
      const s = shake * 0.8;
      camera.position.x += (Math.random() - 0.5) * s;
      camera.position.y += (Math.random() - 0.5) * s;
      camera.position.z += (Math.random() - 0.5) * s;
    }
    camera.lookAt(lx, ly, lz);
  }

  function updateArenaFx(dt) {
    for (const c of arenaCrystals) {
      c.rotation.y += dt * 0.35;
      c.position.y = Math.sin(perf * 1.4 + c.userData.phase) * 0.22;
    }
    for (const r of arenaRocks) {
      r.rotation.y += dt * r.userData.spin;
      r.position.y = r.userData.baseY + Math.sin(perf * 0.6 + r.userData.phase) * 0.5;
    }
    // 玩家脚下光环贴图（解包 glow-ring.png）
    if (p.ring && glowTex && p.ring.material.map !== glowTex) {
      p.ring.material.map = glowTex; p.ring.material.color.setHex(0xffffff); p.ring.material.needsUpdate = true;
      p.ring.scale.set(1, 1, 1);
    }
  }

  // ===================== 循环 =====================
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.04, Math.max(0.001, (now - last) / 1000));
    last = now; perf += dt;

    if (state === 'playing') {
      step(dt);
    } else if (state === 'title' || state === 'result') {
      if (eggy) {
        if (state === 'title') {
          eggy.root.position.set(0, 0, 0);
          let dy = Math.PI - eggy.root.rotation.y;
          while (dy > Math.PI) dy -= TAU;
          while (dy < -Math.PI) dy += TAU;
          eggy.root.rotation.y += dy * Math.min(1, dt * 3);
          eggy.update(dt, { speed: 0, vy: 0, grounded: true, finale: true });
        } else {
          eggy.update(dt, { speed: 0, vy: 0, grounded: true, finale: false });
        }
      }
    } else if (state === 'levelup' || state === 'paused') {
      if (eggy) eggy.update(0, { speed: 0, vy: 0, grounded: true, finale: false });
    }

    updateParticles(dt);
    updateRings(dt);
    updateArenaFx(dt);
    updateCamera(dt);

    // 计时器
    if (toastTimer > 0) { toastTimer -= dt; if (toastTimer <= 0) $('toast').classList.remove('show'); }
    if (bannerTimer > 0) { bannerTimer -= dt; if (bannerTimer <= 0) $('wave-banner').classList.remove('show'); }
    if (bgmTipTimer > 0) { bgmTipTimer -= dt; if (bgmTipTimer <= 0) $('bgm-tip').classList.remove('show'); }
    if (hurtFlashT > 0) { hurtFlashT -= dt; if (hurtFlashT <= 0) $('hurt-vignette').classList.remove('show'); }

    updateDmgNumbers(dt);
    renderer.render(scene, camera);
  }

  // ===================== UI 辅助 =====================
  function show(id, on) { $(id).classList.toggle('visible', !!on); }
  function toast(msg, dur, icon) {
    const el = $('toast');
    if (icon) el.innerHTML = '<img class="toast-ico" src="' + icon + '" alt=""><span>' + msg + '</span>';
    else el.textContent = msg;
    el.classList.add('show');
    toastTimer = dur || 1.6;
  }
  function setBgmTip(st) {
    const el = $('bgm-tip'), txt = $('bgm-tip-text');
    el.classList.remove('ready', 'error');
    if (st === 'loading') { txt.textContent = '背景音乐加载中…'; el.classList.add('show'); }
    else if (st === 'ready') { txt.textContent = '♪ 音乐已就绪'; el.classList.add('show', 'ready'); bgmTipTimer = 1.6; }
    else if (st === 'error') { txt.textContent = '背景音乐加载失败'; el.classList.add('show', 'error'); bgmTipTimer = 2.6; }
    else el.classList.remove('show');
  }
  function updateTitleBest() {
    const el = $('title-best');
    if (best > 0) el.textContent = '历史最高：' + best + ' 分 · 抵达第 ' + (bestWave || 1) + ' 波';
    else el.textContent = '还没有守卫记录，去创造第一个纪录吧！';
  }
  function buildSkinChips() {
    ['title-skins', 'pause-skins'].forEach((id) => {
      const box = $(id); if (!box) return; box.innerHTML = '';
      const names = ['蛋小黄', '蛋小蓝', '蛋小黑', '蛋小粉'];
      for (let i = 0; i < 4; i++) {
        const el = document.createElement('div');
        el.className = 'skin-chip' + (i === skinIndex ? ' active' : '');
        el.dataset.skin = i; el.title = names[i];
        el.onclick = () => {
          S.unlock(); S.click(); skinIndex = i;
          if (eggy) eggy.setVariant(i);
          localStorage.setItem('skyEggySkin', String(i));
          document.querySelectorAll('.skin-chip').forEach((c) => c.classList.toggle('active', +c.dataset.skin === i));
        };
        box.appendChild(el);
      }
    });
  }
  function syncMute() {
    const icon = S.muted ? '🔇' : '🎵';
    if ($('btn-mute')) $('btn-mute').textContent = icon;
    if ($('btn-mute-title')) $('btn-mute-title').textContent = icon;
  }
  function syncTouch() {
    const coarse = window.matchMedia('(pointer:coarse)').matches || ('ontouchstart' in window);
    $('touch').classList.toggle('visible', coarse && state === 'playing');
  }

  // ===================== 输入绑定 =====================
  function bindUI() {
    $('btn-start').onclick = startGame;
    $('btn-again').onclick = startGame;
    $('btn-restart-pause').onclick = startGame;
    $('btn-resume').onclick = togglePause;
    $('btn-pause').onclick = togglePause;
    $('btn-home').onclick = goHome;
    $('btn-home-result').onclick = goHome;
    const mute = () => { S.unlock(); S.setMuted(!S.muted); localStorage.setItem('skyEggyMute', S.muted ? '1' : '0'); syncMute(); };
    $('btn-mute').onclick = mute; $('btn-mute-title').onclick = mute;
    if (localStorage.getItem('skyEggyMute') === '1') S.setMuted(true);

    window.addEventListener('keydown', (e) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      keys[e.code] = true;
      if (e.code === 'Escape' || e.code === 'KeyP') { if (state === 'playing' || state === 'paused') togglePause(); }
      if (e.code === 'KeyM') mute();
      if (e.code === 'Enter' && state === 'title') startGame();
      if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        if (state === 'playing' && !e.repeat) tryDash();
      }
      if (state === 'levelup' && !e.repeat) {
        if (e.code === 'Digit1' || e.code === 'Numpad1') chooseUpgrade(0);
        else if (e.code === 'Digit2' || e.code === 'Numpad2') chooseUpgrade(1);
        else if (e.code === 'Digit3' || e.code === 'Numpad3') chooseUpgrade(2);
      }
    });
    window.addEventListener('keyup', (e) => { keys[e.code] = false; });
    window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
    window.addEventListener('resize', () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });

    // 移动端摇杆
    const pad = $('joystick'), knob = $('knob');
    let joyId = null, base = { x: 0, y: 0 };
    const onMove = (e) => {
      const dx = e.clientX - base.x, dy = e.clientY - base.y;
      const d = Math.hypot(dx, dy), max = 40, k = d > max ? max / d : 1;
      knob.style.transform = 'translate(' + (dx * k).toFixed(1) + 'px,' + (dy * k).toFixed(1) + 'px)';
      joy = { active: true, x: (dx * k) / max, y: (dy * k) / max };
    };
    pad.addEventListener('pointerdown', (e) => {
      joyId = e.pointerId;
      try { pad.setPointerCapture(e.pointerId); } catch (_) {}
      const r = pad.getBoundingClientRect();
      base = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      onMove(e);
    });
    pad.addEventListener('pointermove', (e) => { if (e.pointerId === joyId) onMove(e); });
    const endJoy = (e) => {
      if (e.pointerId !== joyId) return;
      joyId = null; knob.style.transform = 'translate(0,0)'; joy = { active: false, x: 0, y: 0 };
    };
    pad.addEventListener('pointerup', endJoy);
    pad.addEventListener('pointercancel', endJoy);
    const dashBtn = $('touch-dash');
    dashBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); S.unlock(); tryDash(); });
    dashBtn.addEventListener('contextmenu', (e) => e.preventDefault());
    // 首次交互解锁 BGM
    const firstUnlock = () => { S.unlock(); window.removeEventListener('pointerdown', firstUnlock); window.removeEventListener('keydown', firstUnlock); };
    window.addEventListener('pointerdown', firstUnlock);
    window.addEventListener('keydown', firstUnlock);
  }

  // 调试钩子：仅在 URL 带 #debug 时暴露，用于自动化冒烟测试
  if (location.hash === '#debug') {
    window.__sky = {
      start: startGame, end: endGame, next: nextWave, xp: gainXp,
      spawn: spawnEnemy, hurt: (n) => hurtPlayer(n, 0, 0), choose: chooseUpgrade,
      types: () => Object.keys(ENEMY_DEFS),
      drop: (type, x, z) => spawnPickup(type, x, z, 1),
      grant: (id) => {
        const def = UPGRADES.find((u) => u.id === id);
        if (!def) return false;
        upgLv[id] = Math.min(def.max, (upgLv[id] || 0) + 1);
        recalc(); rebuildOrbs(); renderUpgStrip(); return true;
      },
      ids: () => UPGRADES.map((u) => u.id),
      snapshot: () => ({
        state, wave, kills, score, level: p.level, xp: p.xp, xpNeed: p.xpNeed, hp: p.hp, maxHp: p.maxHp,
        enemies: enemies.length, ebullets: ebullets.length, pickups: pickups.length, boss: !!bossRef,
        upg: Object.assign({}, upgLv), choices: currentChoices.map((u) => u.id), pending: pendingLevels,
      }),
    };
  }

  // 启动
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
