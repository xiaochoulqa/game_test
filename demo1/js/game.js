/* 云上星芽 · 主循环与玩法（20 关） */
(function () {
  'use strict';

  const D = window.EGGY_DATA;
  const S = window.gameSound;
  const LEVEL_COUNT = window.LEVEL_COUNT;

  const GRAVITY = 26;
  const MOVE_SPEED = 6.8;
  const JUMP_V = 10.4;
  const DOUBLE_JUMP_V = 9.2;
  const SPRING_V = 16.2;
  const PLAYER_R = 0.34;
  // 斜后上方跟随相机；角色朝行进方向，不再总面向镜头
  const CAM_OFFSET = new THREE.Vector3(3.2, 6.8, 9.2);
  const LOOK_AHEAD = new THREE.Vector3(0, 1.0, -2.4);
  const CAM_YAW = Math.atan2(CAM_OFFSET.x, CAM_OFFSET.z);

  const $ = (id) => document.getElementById(id);
  const canvas = $('scene');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.96;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.1, 900);
  camera.position.set(4.2, 9, 14);

  let eggy, world;
  let LEVEL = window.getLevel(1);
  let levelNum = 1;
  let state = 'loading';
  const keys = Object.create(null);
  const touchInput = { x: 0, z: 0, jumpQueued: false };

  const player = {
    pos: new THREE.Vector3(0, 0, 3),
    vel: new THREE.Vector3(),
    grounded: true,
    ground: null,
    jumpsLeft: 2,
    coyote: 0,
    jumpBuffer: 0,
    idleTime: 0,
    yaw: Math.PI,
    stun: 0,
  };
  const stats = { dews: 0, buds: 0, falls: 0, time: 0, combo: 0, comboTimer: 0, maxCombo: 0, bounces: 0 };
  let bloomed = new Set();
  let activeCheckpoint = 'P00';
  let finaleTimer = 0;
  let toastTimer = 0;
  let skinIndex = 0;
  let windringCooldown = 0, bounceLock = 0, windSfxCd = 0;

  // 存档：解锁进度与每关最佳成绩
  const SAVE_KEY = 'skyEggyProgress_v2';
  function loadProgress() {
    try {
      const p = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
      return { unlocked: Math.max(1, Math.min(LEVEL_COUNT, p.unlocked || 1)), best: p.best || {} };
    } catch (e) { return { unlocked: 1, best: {} }; }
  }
  function saveProgress() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(progress)); } catch (e) {}
  }
  let progress = loadProgress();

  function show(id, on) { $(id).classList.toggle('visible', !!on); }
  function formatTime(sec) {
    const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }
  function toast(msg, dur, icon) {
    const el = $('toast');
    if (icon) el.innerHTML = '<img class="toast-ico" src="' + icon + '" alt=""><span>' + msg + '</span>';
    else el.textContent = msg;
    el.classList.add('show');
    toastTimer = dur || 1.8;
  }
  function flash() {
    const el = $('flash');
    el.classList.add('show');
    setTimeout(() => el.classList.remove('show'), 90);
  }
  function updateHUD() {
    const B = LEVEL.bounds;
    $('zone-name').textContent = '第 ' + levelNum + ' 关 · ' + LEVEL.name;
    const badge = $('tier-badge');
    badge.textContent = LEVEL.tierInfo.label;
    badge.style.setProperty('--tier-color', LEVEL.tierInfo.color);
    $('stat-dew').textContent = stats.dews;
    $('stat-dew-total').textContent = LEVEL.dews.length;
    $('stat-bud').textContent = stats.buds;
    $('stat-bud-total').textContent = LEVEL.budPlatforms.length;
    $('timer').textContent = formatTime(stats.time);
    const pct = THREE.MathUtils.clamp((B.maxZ - player.pos.z) / Math.max(1, B.maxZ - B.minZ), 0, 1);
    $('progress-fill').style.width = (pct * 100).toFixed(1) + '%';
  }
  function buildSkinChips() {
    ['title-skins', 'pause-skins'].forEach((id) => {
      const box = $(id);
      box.innerHTML = '';
      eggy.variants.forEach((v, i) => {
        const el = document.createElement('div');
        el.className = 'skin-chip' + (i === skinIndex ? ' active' : '');
        el.dataset.skin = i;
        el.title = v.name;
        el.onclick = () => {
          S.unlock(); S.click();
          skinIndex = i;
          eggy.setVariant(i);
          document.querySelectorAll('.skin-chip').forEach((c) => c.classList.toggle('active', +c.dataset.skin === i));
        };
        box.appendChild(el);
      });
    });
  }

  function buildLevelGrid() {
    const grid = $('level-grid');
    grid.innerHTML = '';
    $('levels-sub').textContent = '已解锁 ' + progress.unlocked + ' / ' + LEVEL_COUNT + ' 关 · 由易到难';
    const legend = $('tier-legend');
    if (legend && !legend.childElementCount) {
      window.LEVEL_TIERS.forEach((t) => {
        const s = document.createElement('span');
        s.style.setProperty('--tier-color', t.color);
        s.innerHTML = '<i></i>' + t.label;
        legend.appendChild(s);
      });
    }
    for (let n = 1; n <= LEVEL_COUNT; n++) {
      const lv = window.getLevel(n);
      const unlocked = n <= progress.unlocked;
      const best = progress.best[n];
      const cell = document.createElement('div');
      cell.className = 'level-cell' + (unlocked ? '' : ' locked') + (best ? ' cleared' : '') + (n === levelNum ? ' current' : '');
      cell.style.setProperty('--tier-color', unlocked ? lv.tierInfo.color : '#c4b6ac');
      cell.title = '第 ' + n + ' 关 · ' + lv.name + ' · ' + lv.tierInfo.label;
      cell.innerHTML = '<div class="num">' + n + '</div><div class="nm">' + (unlocked ? lv.name : '未解锁') + '</div>' +
        '<div class="st">' + (best ? best.grade : '') + '</div>';
      if (unlocked) cell.onclick = () => { S.unlock(); S.click(); startLevel(n); };
      grid.appendChild(cell);
    }
  }

  function showLevels(from) {
    S.click();
    buildLevelGrid();
    state = 'levels';
    show('title', false); show('pause', false); show('result', false); show('levels', true);
    $('hud').classList.remove('visible');
    $('touch').classList.remove('visible');
    showLevels._from = from || 'title';
  }

  function loadLevel(n) {
    levelNum = THREE.MathUtils.clamp(n, 1, LEVEL_COUNT);
    LEVEL = window.getLevel(levelNum);
    if (world) { world.dispose(); world = null; }
    world = window.buildWorld(scene, renderer, LEVEL);
    resetLevel();
  }

  function resetLevel() {
    stats.dews = 0; stats.buds = 0; stats.falls = 0; stats.time = 0;
    stats.combo = 0; stats.comboTimer = 0; stats.maxCombo = 0; stats.bounces = 0;
    bloomed = new Set();
    activeCheckpoint = 'P00';
    const start = LEVEL.byId.P00;
    player.pos.set(start.x, start.y, start.z + 0.4);
    player.vel.set(0, 0, 0);
    player.grounded = true;
    player.ground = start;
    player.jumpsLeft = 2;
    player.coyote = 0.14;
    player.jumpBuffer = 0;
    player.idleTime = 0;
    player.yaw = Math.PI; // 面朝前进方向（-Z），背对镜头
    player.stun = 0;
    windringCooldown = 0; bounceLock = 0; windSfxCd = 0;
    world.crumbleControllers.forEach((c) => c.reset());
    world.lanternControllers.forEach((l) => l.reset());
    world.dewObjects.forEach((d) => { d.visible = true; d.userData.collected = false; });
    world.budControllers.forEach((b) => b.ctrl.bloomReset());
    eggy.setWaveLoop(false);
    eggy.resetPose();
    eggy.root.position.copy(player.pos);
    eggy.root.rotation.y = player.yaw;
    updateHUD();
  }

  function startLevel(n) {
    S.unlock(); S.start();
    loadLevel(n);
    state = 'playing';
    show('title', false); show('levels', false); show('pause', false); show('result', false);
    $('hud').classList.add('visible');
    if (window.matchMedia('(pointer:coarse)').matches) $('touch').classList.add('visible');
    toast('第 ' + levelNum + ' 关 · ' + LEVEL.name, 2.2);
  }
  function startGame() {
    // 从上次解锁的最新关开始，仍可经选关回到任意已解锁关卡
    startLevel(Math.min(progress.unlocked, LEVEL_COUNT));
  }
  function goHome() {
    S.click();
    state = 'title';
    show('levels', false); show('pause', false); show('result', false); show('title', true);
    $('hud').classList.remove('visible');
    $('touch').classList.remove('visible');
    loadLevel(Math.min(progress.unlocked, LEVEL_COUNT));
    eggy.setWaveLoop(true);
    eggy.playWave();
  }
  function togglePause() {
    if (state === 'playing') {
      state = 'paused';
      S.unlock(); S.pause();
      show('pause', true);
      $('touch').classList.remove('visible');
    } else if (state === 'paused') {
      state = 'playing';
      S.resume();
      show('pause', false);
      if (window.matchMedia('(pointer:coarse)').matches) $('touch').classList.add('visible');
    }
  }

  function triggerFinale() {
    if (state !== 'playing') return;
    state = 'finale';
    finaleTimer = 0;
    player.vel.set(0, 0, 0);
    eggy.resetPose();
    eggy.setWaveLoop(false);
    eggy.playWave();
    world.setGreatTreeIgnite();
    S.win();
    const summit = LEVEL.byId[LEVEL.goalId];
    const peak = player.pos.clone().add(new THREE.Vector3(0, 3, -1));
    world.particles.burst(peak, 0xffe4a3, 90, { speed: 6, life: 1.6, size: 0.9, up: 3 });
    toast('星芽之树，亮起来了！', 2.6);
    $('touch').classList.remove('visible');
  }
  function showResult() {
    state = 'result';
    const score = stats.dews * 10 + stats.buds * 35 + Math.max(0, 420 - Math.floor(stats.time) * 2) - stats.falls * 20;
    const grade = score >= 620 ? 'S' : score >= 460 ? 'A' : score >= 300 ? 'B' : 'C';
    const isLast = levelNum >= LEVEL_COUNT;
    $('res-kicker').textContent = isLast ? '全部 20 关 · 星芽盛放' : '星芽之树已点亮';
    $('res-title').textContent = isLast ? '云海花园全部通关！' : '第 ' + levelNum + ' 关完成 · ' + LEVEL.name;
    const rt = $('res-tier');
    if (rt) { rt.textContent = LEVEL.tierInfo.label; rt.style.setProperty('--tier-color', LEVEL.tierInfo.color); }
    $('grade').textContent = grade;
    $('res-dew').textContent = stats.dews + ' / ' + LEVEL.dews.length;
    $('res-bud').textContent = stats.buds + ' / ' + LEVEL.budPlatforms.length;
    $('res-time').textContent = formatTime(stats.time);
    $('res-fall').textContent = stats.falls;
    $('btn-next').style.display = isLast ? 'none' : '';
    // 解锁下一关并记录最佳成绩
    if (!isLast) progress.unlocked = Math.max(progress.unlocked, levelNum + 1);
    const rank = { S: 4, A: 3, B: 2, C: 1 };
    const prev = progress.best[levelNum];
    if (!prev || rank[grade] > rank[prev.grade]) progress.best[levelNum] = { grade, dew: stats.dews, time: stats.time };
    saveProgress();
    show('result', true);
  }

  function respawn() {
    stats.falls++;
    stats.combo = 0;
    const p = LEVEL.byId[activeCheckpoint];
    player.pos.set(p.x, p.y + 0.2, p.z);
    if (p.move) player.pos.x += Math.sin(perfTime * p.move.speed + p.move.phase) * p.move.amp * (p.move.axis === 'x' ? 1 : 0);
    player.vel.set(0, 0, 0);
    player.grounded = false;
    player.ground = null;
    player.jumpsLeft = 2;
    player.stun = 0;
    windringCooldown = 0; bounceLock = 0; windSfxCd = 0;
    world.crumbleControllers.forEach((c) => c.reset());
    S.fall();
    flash();
    toast('回到暖灯旁，再试一次～', 1.5);
  }

  // 弹板：只占平台边缘一侧，只有脚下（角色中心）落到弹板圆面内才触发，其余平台区域可安全落脚通行
  function onBouncePad(plat, g) {
    const cx = (plat.currX != null ? plat.currX : plat.x) + (g.ox || 0);
    const cz = (plat.currZ != null ? plat.currZ : plat.z) + (g.oz || 0);
    const dx = player.pos.x - cx, dz = player.pos.z - cz;
    const r = g.radius || 0.8;
    return dx * dx + dz * dz <= r * r;
  }
  function triggerBouncer(landed, bouncer) {
    const dest = LEVEL.byId[bouncer.backId];
    const tx = dest.currX != null ? dest.currX : dest.x;
    const ty = dest.currY != null ? dest.currY : dest.y;
    const tz = dest.currZ != null ? dest.currZ : dest.z;
    const T = 1.05;
    player.vel.x = (tx - player.pos.x) / T;
    player.vel.z = (tz - player.pos.z) / T;
    player.vel.y = (ty - player.pos.y + 0.5 * GRAVITY * T * T) / T;
    player.grounded = false; player.ground = null;
    player.jumpsLeft = 2;
    bounceLock = T;
    const bc = world.bouncerControllers.get(landed.id);
    if (bc) bc.pulse();
    stats.bounces++;
    eggy.triggerJump(); eggy.pulseSquash(1.1);
    world.particles.burst(player.pos.clone().add(new THREE.Vector3(0, 0.3, 0)), 0xffa86b, 28, { speed: 5, life: 0.8, size: 0.6, up: 2.4 });
    S.bouncer();
  }

  function angleLerp(a, b, t) {
    return a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
  }

  let perfTime = 0;
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.035, (now - last) / 1000);
    last = now;
    perfTime += dt;

    // 移动平台
    LEVEL.platforms.forEach((p) => {
      if (!p.move) { p.currX = p.x; p.currY = p.y; p.currZ = p.z; p.dx = 0; p.dz = 0; return; }
      const off = Math.sin(perfTime * p.move.speed + p.move.phase) * p.move.amp;
      const nx = p.move.axis === 'x' ? p.x + off : p.x;
      const nz = p.move.axis === 'z' ? p.z + off : p.z;
      p.dx = nx - (p.currX == null ? nx : p.currX);
      p.dz = nz - (p.currZ == null ? nz : p.currZ);
      p.currX = nx; p.currY = p.y; p.currZ = nz;
      const g = world.islandObjects.get(p.id);
      if (g) g.position.set(nx, p.y, nz);
    });

    if (state === 'playing') {
      stats.time += dt;
      player.stun = Math.max(0, player.stun - dt);

      // 上升气流：进入气流柱即自动托起（无需按跳），下一座高平台只能靠气流抵达
      windSfxCd = Math.max(0, windSfxCd - dt);
      for (const w of world.windControllers) {
        const p = LEVEL.byId[w.g.platformId];
        const cx = (p.currX != null ? p.currX : p.x) + w.g.ox;
        const cz = (p.currZ != null ? p.currZ : p.z) + w.g.oz;
        const py = p.currY != null ? p.currY : p.y;
        const dx = player.pos.x - cx, dz = player.pos.z - cz, dy = player.pos.y - py;
        if (dx * dx + dz * dz < w.g.radius * w.g.radius && dy > -0.25 && dy < w.g.height) {
          if (windSfxCd <= 0) {
            windSfxCd = 1.0;
            S.windUp();
          }
          player.vel.y = Math.min(9.5, Math.max(6.5, player.vel.y + w.g.force * dt));
          player.grounded = false; player.ground = null;
          player.jumpsLeft = 2;
        }
      }
      // 风圈：靠近风环即乘风加速（沿下一座岛方向推进并抬升）
      windringCooldown = Math.max(0, windringCooldown - dt);
      if (windringCooldown <= 0) {
        for (const [, r] of world.windringControllers) {
          const p = LEVEL.byId[r.g.platformId];
          const cx = p.currX != null ? p.currX : p.x;
          const cz = p.currZ != null ? p.currZ : p.z;
          const py = p.currY != null ? p.currY : p.y;
          const dx = player.pos.x - cx, dz = player.pos.z - cz, dy = player.pos.y - py;
          if (dx * dx + dz * dz <= r.g.radius * r.g.radius && dy > -0.35 && dy < 2.6) {
            player.vel.x = r.g.dirX * r.g.power;
            player.vel.z = r.g.dirZ * r.g.power;
            player.vel.y = r.g.lift;
            player.grounded = false; player.ground = null;
            player.jumpsLeft = 1;
            windringCooldown = 2.2;
            r.pulse();
            eggy.triggerJump(); eggy.pulseSquash(0.9);
            world.particles.burst(player.pos.clone().add(new THREE.Vector3(0, 0.6, 0)), 0x8ef0ff, 26, { speed: 4.8, life: 0.75, size: 0.55, up: 1.8 });
            S.windring();
            break;
          }
        }
      }
      // 旋转扫杆：碰到横杆沿切向弹开（带短暂硬直，避免连击）
      if (player.stun <= 0) {
        for (const s of world.spinnerControllers) {
          const p = LEVEL.byId[s.g.platformId];
          const cx = p.currX != null ? p.currX : p.x;
          const cz = p.currZ != null ? p.currZ : p.z;
          const py = p.currY != null ? p.currY : p.y;
          if (Math.hypot(player.pos.x - cx, player.pos.z - cz) > s.g.length + 0.65) continue;
          const dy = player.pos.y - py;
          if (dy < 0.1 || dy > s.g.height + 0.62) continue;
          const ca = Math.cos(s.angle), sa = Math.sin(s.angle);
          const rx = player.pos.x - cx, rz = player.pos.z - cz;
          const along = rx * ca - rz * sa;
          if (Math.abs(along) > s.g.length + 0.32) continue;
          const perp = rx * sa + rz * ca;
          if (Math.abs(perp) < 0.48) {
            const side = perp >= 0 ? 1 : -1;
            player.vel.x = sa * side * 7.5 + rx * 0.6;
            player.vel.z = ca * side * 7.5 + rz * 0.6;
            player.vel.y = 4.6;
            player.grounded = false; player.ground = null;
            player.stun = 0.55;
            eggy.pulseSquash(0.6);
            world.particles.burst(player.pos.clone().add(new THREE.Vector3(0, 0.4, 0)), 0xff8a7a, 22, { speed: 4.2, life: 0.7, size: 0.55, up: 1.5 });
            S.spinnerHit();
            break;
          }
        }
      }

      let ix = touchInput.x, iz = touchInput.z;
      if (keys.KeyA || keys.ArrowLeft) ix -= 1;
      if (keys.KeyD || keys.ArrowRight) ix += 1;
      if (keys.KeyW || keys.ArrowUp) iz -= 1;
      if (keys.KeyS || keys.ArrowDown) iz += 1;
      const ilen = Math.hypot(ix, iz);
      if (ilen > 1) { ix /= ilen; iz /= ilen; }
      const inputMag = Math.min(1, ilen);

      // 随移动平台移动
      if (player.grounded && player.ground && player.ground.move) {
        player.pos.x += player.ground.dx;
        player.pos.z += player.ground.dz;
      }
      const accel = player.grounded ? 34 : 20;
      const stunMul = player.stun > 0 ? 0.35 : 1;
      const tx = ix * MOVE_SPEED * stunMul, tz = iz * MOVE_SPEED * stunMul;
      const k = Math.min(1, accel * dt / MOVE_SPEED);
      if (bounceLock > 0) {
        // 弹板飞行期间不覆盖水平初速度，保证精准落回前两个平台
        bounceLock = Math.max(0, bounceLock - dt);
      } else {
        player.vel.x += (tx - player.vel.x) * k;
        player.vel.z += (tz - player.vel.z) * k;
        if (inputMag < 0.05) {
          const damp = Math.exp(-(player.grounded ? 12 : 3.5) * dt);
          player.vel.x *= damp; player.vel.z *= damp;
        }
      }

      if (player.grounded) player.coyote = 0.14;
      else player.coyote = Math.max(0, player.coyote - dt);
      if (keys.Space || touchInput.jumpQueued) {
        player.jumpBuffer = 0.15;
        touchInput.jumpQueued = false;
      } else player.jumpBuffer = Math.max(0, player.jumpBuffer - dt);

      if (player.jumpBuffer > 0) {
        if (player.grounded || player.coyote > 0) {
          player.vel.y = JUMP_V;
          player.grounded = false; player.ground = null;
          player.jumpsLeft = 1; player.coyote = 0; player.jumpBuffer = 0;
          eggy.triggerJump();
          eggy.pulseSquash(0.8);
          world.particles.burst(player.pos.clone().add(new THREE.Vector3(0, 0.1, 0)), 0xfff3dc, 10, { speed: 2.2, life: 0.5, size: 0.42, up: 0.5 });
          S.jump();
        } else if (player.jumpsLeft > 0) {
          player.vel.y = DOUBLE_JUMP_V;
          player.jumpsLeft = 0; player.jumpBuffer = 0;
          eggy.triggerJump();
          eggy.pulseSquash(0.7);
          world.particles.burst(player.pos.clone().add(new THREE.Vector3(0, 0.2, 0)), 0xffd8a8, 18, { speed: 3.6, life: 0.65, size: 0.5, up: 0.3 });
          S.doubleJump();
        }
      }

      const prevY = player.pos.y;
      const prevVY = player.vel.y;
      player.vel.y -= GRAVITY * dt;
      player.pos.addScaledVector(player.vel, dt);

      // 平台落地检测
      let landed = null;
      for (const p of LEVEL.platforms) {
        const cc = world.crumbleControllers.get(p.id);
        if (cc && cc.gone) continue;
        const dx = player.pos.x - p.currX, dz = player.pos.z - p.currZ;
        const rad = p.r + PLAYER_R;
        if (dx * dx + dz * dz > rad * rad) continue;
        if (prevY >= p.currY - 0.16 && player.pos.y <= p.currY + 0.08 && player.vel.y <= 0.2) {
          if (!landed || p.currY > landed.currY) landed = p;
        }
      }
      if (landed) {
        const impact = -prevVY;
        player.pos.y = landed.currY;
        player.vel.y = 0;
        player.grounded = true;
        player.ground = landed;
        player.jumpsLeft = 2;
        if (impact > 3) {
          eggy.pulseSquash(-Math.min(1.1, impact * 0.07));
          world.particles.burst(player.pos.clone().add(new THREE.Vector3(0, 0.06, 0)), 0xfff0db, 12, { speed: 2.6, life: 0.5, size: 0.4, up: 0.2 });
          S.land();
        }
        const crumble = world.crumbleControllers.get(landed.id);
        if (crumble && crumble.phase === 'idle') {
          crumble.trigger();
          S.crumble();
        }
        const boost = LEVEL.gadgets.find((g) => g.type === 'boost' && g.platformId === landed.id);
        const bouncer = LEVEL.gadgets.find((g) => g.type === 'bouncer' && g.platformId === landed.id);
        if (boost) {
          player.vel.x = boost.dirX * boost.power;
          player.vel.z = boost.dirZ * boost.power;
          player.vel.y = boost.lift;
          player.grounded = false; player.ground = null;
          player.jumpsLeft = 1;
          const bc = world.boostControllers.get(landed.id);
          if (bc) bc.pulse();
          eggy.triggerJump(); eggy.pulseSquash(1.0);
          world.particles.burst(player.pos.clone().add(new THREE.Vector3(0, 0.2, 0)), 0x8ef0d0, 24, { speed: 4.5, life: 0.7, size: 0.55, up: 1.6 });
          S.boost();
        } else if (bouncer && onBouncePad(landed, bouncer)) {
          triggerBouncer(landed, bouncer);
        } else if (landed.kind === 'spring') {
          player.vel.y = SPRING_V;
          player.grounded = false; player.ground = null;
          player.jumpsLeft = 1;
          const mush = world.mushroomControllers.get(landed.id);
          if (mush) mush.bounce();
          eggy.triggerJump();
          eggy.pulseSquash(1.2);
          world.particles.burst(player.pos.clone().add(new THREE.Vector3(0, 0.4, 0)), 0xff9d8f, 26, { speed: 4.2, life: 0.8, size: 0.6, up: 2.2 });
          S.spring();
        } else if ((landed.kind === 'bud' || landed.bud) && !bloomed.has(landed.id)) {
          bloomed.add(landed.id);
          stats.buds++;
          const b = world.budControllers.find((x) => x.id === landed.id);
          if (b) b.ctrl.bloom();
          world.particles.burst(new THREE.Vector3(landed.currX, landed.currY + 0.6, landed.currZ), 0xffb5ce, 34, { speed: 3.6, life: 1.1, size: 0.7, up: 2.0 });
          world.particles.burst(new THREE.Vector3(landed.currX, landed.currY + 0.6, landed.currZ), 0xffe29a, 18, { speed: 2.6, life: 1.2, size: 0.55, up: 2.4 });
          S.bloom();
          toast('花苞绽放  ✿ ' + stats.buds + ' / ' + LEVEL.budPlatforms.length, 1.5);
        } else if (landed.kind === 'checkpoint' && activeCheckpoint !== landed.id) {
          activeCheckpoint = landed.id;
          const l = world.lanternControllers.get(landed.id);
          if (l) l.lightUp();
          world.particles.burst(new THREE.Vector3(landed.currX - landed.r * 0.42, landed.currY + 1.5, landed.currZ), 0xffd28a, 24, { speed: 2.5, life: 1.0, size: 0.6, up: 1.5 });
          S.checkpoint();
          toast('暖灯已点亮 · 检查点', 1.6);
        } else if (landed.kind === 'summit') {
          triggerFinale();
        }
      } else {
        player.grounded = false;
        player.ground = null;
      }

      // 星露收集
      const pcy = player.pos.y + 0.62;
      for (const d of world.dewObjects) {
        if (d.userData.collected) continue;
        const dx = d.position.x - player.pos.x;
        const dy = d.position.y - pcy;
        const dz = d.position.z - player.pos.z;
        if (dx * dx + dy * dy + dz * dz < 1.05 * 1.05) {
          d.userData.collected = true;
          d.visible = false;
          stats.dews++;
          stats.combo++;
          stats.comboTimer = 3.2;
          stats.maxCombo = Math.max(stats.maxCombo, stats.combo);
          world.particles.burst(d.position, 0xffe29a, 16, { speed: 3.2, life: 0.75, size: 0.55, up: 1.4 });
          S.collect(stats.combo);
          if (stats.combo >= 3) {
            const ce = $('combo');
            ce.textContent = '连拾 × ' + stats.combo;
            ce.classList.add('show');
            clearTimeout(ce._t);
            ce._t = setTimeout(() => ce.classList.remove('show'), 900);
          }
        }
      }
      if (stats.comboTimer > 0) {
        stats.comboTimer -= dt;
        if (stats.comboTimer <= 0) stats.combo = 0;
      }
      if (player.pos.y < LEVEL.bounds.minY - 9) respawn();

      // 角色朝向：朝移动方向，静止时保持当前朝向，绝不自动转回面对镜头
      const speed = Math.hypot(player.vel.x, player.vel.z);
      if (speed > 0.45) {
        player.idleTime = 0;
        const moveYaw = Math.atan2(player.vel.x, player.vel.z);
        player.yaw = angleLerp(player.yaw, moveYaw, Math.min(1, dt * 9));
      } else {
        player.idleTime += dt;
      }
      updateHUD();
    } else if (state === 'finale') {
      finaleTimer += dt;
      player.yaw = angleLerp(player.yaw, CAM_YAW, Math.min(1, dt * 4));
      const summit = LEVEL.byId[LEVEL.goalId];
      if (Math.random() < dt * 14) {
        world.particles.burst(new THREE.Vector3(summit.x + (Math.random() - 0.5) * 5, summit.y + 1, summit.z - 0.6 + (Math.random() - 0.5) * 4),
          [0xffe4a3, 0xffb5ce, 0xc9b8ff][Math.floor(Math.random() * 3)], 6,
          { speed: 2.2, life: 1.8, size: 0.7, up: 3.4, spread: 0.8 });
      }
      if (finaleTimer > 2.6) showResult();
    } else if (state === 'title' || state === 'levels') {
      // 仅标题/选关展示时面向镜头
      player.yaw = angleLerp(player.yaw, CAM_YAW, Math.min(1, dt * 3));
    }

    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0) $('toast').classList.remove('show');
    }

    // 更新角色
    eggy.root.position.copy(player.pos);
    eggy.root.rotation.y = player.yaw;
    const movingSpeed = state === 'playing' ? Math.hypot(player.vel.x, player.vel.z) : 0;
    eggy.update(dt, {
      speed: movingSpeed,
      vy: player.vel.y,
      grounded: player.grounded,
      finale: state === 'finale' || state === 'result' || state === 'title' || state === 'levels',
    });

    // 相机
    const camTarget = new THREE.Vector3();
    if (state === 'title' || state === 'levels') {
      const a = Math.sin(perfTime * 0.28) * 0.5;
      camTarget.set(player.pos.x + 1.8 + a, player.pos.y + 2.7, player.pos.z + 5.8);
    } else if (state === 'finale' || state === 'result') {
      camTarget.set(player.pos.x + 4.5, player.pos.y + 4.8, player.pos.z + 8.0);
    } else {
      camTarget.copy(player.pos).add(CAM_OFFSET);
      camTarget.x += player.vel.x * 0.14;
      camTarget.z += player.vel.z * 0.14;
    }
    camera.position.lerp(camTarget, 1 - Math.exp(-(state === 'title' || state === 'levels' ? 2.5 : 4.5) * dt));
    const look = new THREE.Vector3();
    if (state === 'title' || state === 'levels') look.set(player.pos.x - 0.55, player.pos.y + 1.15, player.pos.z);
    else if (state === 'finale' || state === 'result') look.set(player.pos.x - 0.2, player.pos.y + 2.2, player.pos.z - 1.2);
    else look.copy(player.pos).add(LOOK_AHEAD);
    camera.lookAt(look);

    world.update(dt, perfTime, player.pos);
    renderer.render(scene, camera);
  }

  // 输入
  window.addEventListener('keydown', (e) => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    keys[e.code] = true;
    if (e.code === 'Escape' || e.code === 'KeyP') togglePause();
    if (e.code === 'KeyM') toggleMute();
    if (e.code === 'Enter' && state === 'title') startGame();
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });
  window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  function toggleMute() {
    S.unlock();
    S.setMuted(!S.muted);
    const icon = S.muted ? '🔇' : '🔊';
    $('btn-mute').textContent = icon;
    $('btn-mute-title').textContent = icon;
  }
  $('btn-mute').onclick = toggleMute;
  $('btn-mute-title').onclick = toggleMute;
  $('btn-start').onclick = startGame;
  $('btn-levels').onclick = () => showLevels('title');
  $('btn-levels-back').onclick = goHome;
  $('btn-pause').onclick = togglePause;
  $('btn-resume').onclick = togglePause;
  $('btn-restart-pause').onclick = () => startLevel(levelNum);
  $('btn-pause-levels').onclick = () => showLevels('pause');
  $('btn-home').onclick = goHome;
  $('btn-next').onclick = () => startLevel(Math.min(LEVEL_COUNT, levelNum + 1));
  $('btn-replay').onclick = () => startLevel(levelNum);
  $('btn-result-levels').onclick = () => showLevels('result');
  $('btn-result-home').onclick = goHome;

  // 触控摇杆
  const joy = $('joystick'), knob = $('knob');
  let joyId = null, joyBase = { x: 0, y: 0 };
  joy.addEventListener('pointerdown', (e) => {
    joyId = e.pointerId;
    try { joy.setPointerCapture(e.pointerId); } catch (_) {}
    const r = joy.getBoundingClientRect();
    joyBase = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    moveJoy(e);
  });
  joy.addEventListener('pointermove', (e) => { if (e.pointerId === joyId) moveJoy(e); });
  function moveJoy(e) {
    const dx = e.clientX - joyBase.x, dy = e.clientY - joyBase.y;
    const dist = Math.hypot(dx, dy), max = 42;
    const k = dist > max ? max / dist : 1;
    knob.style.transform = `translate(${dx * k}px,${dy * k}px)`;
    touchInput.x = (dx * k) / max;
    touchInput.z = (dy * k) / max;
  }
  function endJoy(e) {
    if (e.pointerId !== joyId) return;
    joyId = null;
    knob.style.transform = 'translate(0,0)';
    touchInput.x = 0; touchInput.z = 0;
  }
  joy.addEventListener('pointerup', endJoy);
  joy.addEventListener('pointercancel', endJoy);
  $('touch-jump').addEventListener('pointerdown', (e) => {
    e.preventDefault();
    touchInput.jumpQueued = true;
  });

  // 初始化
  Promise.all([window.createEggy(renderer)]).then(([e]) => {
    eggy = e;
    scene.add(eggy.root);
    const startAt = parseInt((location.search.match(/level=(\d+)/) || [])[1], 10);
    loadLevel(isNaN(startAt) ? 1 : startAt);
    buildSkinChips();
    $('load-text').textContent = '浮岛已苏醒';
    setTimeout(() => {
      show('loading', false);
      if (location.search.includes('play=1')) startLevel(isNaN(startAt) ? 1 : startAt);
      else { show('title', true); state = 'title'; eggy.setWaveLoop(true); eggy.playWave(); }
    }, 350);
    requestAnimationFrame(frame);
  }).catch((err) => {
    console.error(err);
    $('load-text').textContent = '加载失败：' + err.message;
  });

  // 调试钩子：仅在 URL 带 #debug 时暴露，用于自动化冒烟测试
  if (location.hash === '#debug') {
    window.__d1 = {
      startLevel,
      teleport: (x, y, z, vy) => { player.pos.set(x, y, z); player.vel.set(0, vy || 0, 0); player.grounded = false; player.ground = null; player.stun = 0; bounceLock = 0; },
      snapshot: () => ({
        state, levelNum, x: +player.pos.x.toFixed(2), y: +player.pos.y.toFixed(2), z: +player.pos.z.toFixed(2),
        grounded: player.grounded, ground: player.ground ? player.ground.id : null,
        falls: stats.falls, bounces: stats.bounces || 0, toast: $('toast').classList.contains('show') ? $('toast').textContent : '',
        gadgets: LEVEL.gadgets.map((g) => ({ type: g.type, platformId: g.platformId, ox: g.ox, oz: g.oz, radius: g.radius })),
        bouncerPlatform: (LEVEL.gadgets.find((g) => g.type === 'bouncer') || {}).platformId || null,
        backId: (LEVEL.gadgets.find((g) => g.type === 'bouncer') || {}).backId || null,
        bouncerPos: (() => {
          const g = LEVEL.gadgets.find((x) => x.type === 'bouncer');
          if (!g) return null;
          const p = LEVEL.byId[g.platformId];
          const px = p.currX != null ? p.currX : p.x, py = p.currY != null ? p.currY : p.y, pz = p.currZ != null ? p.currZ : p.z;
          return { px, py, pz, padX: +(px + g.ox).toFixed(2), padZ: +(pz + g.oz).toFixed(2), r: g.radius, pr: p.r };
        })(),
      }),
    };
  }
})();
