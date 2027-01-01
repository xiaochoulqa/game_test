/* 云上星芽 · 20 关程序化关卡生成（4 档难度，由易到难，关卡逐级加长）
 * 每关沿 -Z 延伸，含花苞、星露、弹簧蘑菇、移动平台、检查点与终点星芽之树。
 * 另含蛋仔派对式机关：加速带、塌陷平台、上升气流、旋转扫杆、风圈、弹板；弹板每关都有，数量随关卡递增。
 * 生成时对每一跳做可达性钳制，保证无论难度都能凭单跳 / 二段跳 / 弹簧通过。
 */
(function () {
  'use strict';

  function seeded(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function rnd(seed, a, b) { return a + seeded(seed) * (b - a); }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const NAMES = [
    '晨露初芽', '蒲公英坡', '露珠回廊', '风起青萍', '花间慢步',
    '风铃小径', '云桥叠影', '漂浮花舟', '铃音渡口', '云间转调',
    '星屑阶梯', '月影林梢', '萤火浮台', '星夜树冠', '流光之径',
    '破晓花田', '绯云漫谷', '霜晶之桥', '苍穹回廊', '星芽之巅',
  ];

  // 4 档难度：0 微风入门 / 1 流云进阶 / 2 星风挑战 / 3 苍穹大师
  const TIERS = [
    { key: 'easy',   label: '微风 · 入门', color: '#7bc99a' },
    { key: 'normal', label: '流云 · 进阶', color: '#6fc4be' },
    { key: 'hard',   label: '星风 · 挑战', color: '#b08ce6' },
    { key: 'master', label: '苍穹 · 大师', color: '#ef8a78' },
  ];
  // 20 关各一套独立视觉主题：天空、雾、浮岛草地/岩石、花、云、微光、昼夜强度全不同
  const THEMES = [
    // 1 晨露初芽 · 清晨嫩绿晴空
    { grass:0x76c99a, grassHi:0x9ce0b6, rim:0xf7ecd6, rock:0xb98a6e, flowers:[0xf4766a,0xf7c84b,0xfff2dc,0xf29ac0],
      skyTop:0x5aa6d8, skyMid:0xc7e3f2, skyBottom:0xfbe6cf, sun:0xffe3ad, fog:0xd9e4dd, cloudA:0xffffff, cloudB:0xf2e2d6,
      night:0.00, sunInt:1.35, hemiInt:0.88, mote:0xfff0c0 },
    // 2 蒲公英坡 · 暖黄草甸
    { grass:0xb9cf6a, grassHi:0xd8e68f, rim:0xfff4d6, rock:0xb59a6a, flowers:[0xf9d64a,0xfff6d8,0xf6a95e,0xfbf0b0],
      skyTop:0x5eb2e0, skyMid:0xbfe6f7, skyBottom:0xfdf0d4, sun:0xfff0b0, fog:0xeae6cc, cloudA:0xfffdf4, cloudB:0xf7e8c8,
      night:0.00, sunInt:1.40, hemiInt:0.90, mote:0xfff3b8 },
    // 3 露珠回廊 · 青碧薄荷
    { grass:0x5ec4b8, grassHi:0x8ee2d4, rim:0xe6f6f0, rock:0x7a9c9a, flowers:[0x7fd8f0,0xf7e89a,0xfbe9e2,0xa8e6d4],
      skyTop:0x3d9bc4, skyMid:0x9ee0e4, skyBottom:0xe8f5ec, sun:0xffebb8, fog:0xbfe4e0, cloudA:0xf6fffc, cloudB:0xd8f0ec,
      night:0.00, sunInt:1.30, hemiInt:0.90, mote:0xd6fff2 },
    // 4 风起青萍 · 青苹果与淡紫晨雾
    { grass:0x8ccf8a, grassHi:0xb4e6ae, rim:0xf4ecde, rock:0x9d8f7a, flowers:[0xc8a8e8,0xf7d06a,0xfff0dc,0x9ad8f0],
      skyTop:0x7a9fd0, skyMid:0xd9c6e4, skyBottom:0xf7e2d6, sun:0xffdfb0, fog:0xdfcfd8, cloudA:0xfbf2fb, cloudB:0xe8d8ec,
      night:0.04, sunInt:1.25, hemiInt:0.85, mote:0xf0e0ff },
    // 5 花间慢步 · 樱花粉
    { grass:0x9fd398, grassHi:0xc5e8bb, rim:0xfff0e6, rock:0xb98a86, flowers:[0xf79ab8,0xffd1e0,0xfff2dc,0xf2a0c4],
      skyTop:0x7cb0d8, skyMid:0xf5c8d6, skyBottom:0xfde9de, sun:0xffe0c0, fog:0xf0d4d8, cloudA:0xfff6f8, cloudB:0xf8dce4,
      night:0.00, sunInt:1.30, hemiInt:0.90, mote:0xffdce8 },
    // 6 风铃小径 · 晴朗蔚蓝
    { grass:0x6fc4a8, grassHi:0x98dfc4, rim:0xf4f2e2, rock:0x8ca0ad, flowers:[0x74bfe8,0xffe08a,0xfff4e6,0xf0a8c8],
      skyTop:0x3f8fd0, skyMid:0x9fd4f0, skyBottom:0xf2ede0, sun:0xffe6b0, fog:0xc2deec, cloudA:0xffffff, cloudB:0xe4f0f8,
      night:0.00, sunInt:1.35, hemiInt:0.90, mote:0xdff0ff },
    // 7 云桥叠影 · 薰衣草暮色
    { grass:0x9989cf, grassHi:0xb8a8e6, rim:0xf4dcc8, rock:0x776394, flowers:[0xc9b2f5,0xf7c266,0xef92b8,0xfae5c4],
      skyTop:0x5a5a9e, skyMid:0xb98cc4, skyBottom:0xf3c0ae, sun:0xffcaa0, fog:0xc2a0bc, cloudA:0xf6e8f4, cloudB:0xe0c4e0,
      night:0.22, sunInt:1.15, hemiInt:0.82, mote:0xe8d0ff },
    // 8 漂浮花舟 · 蜜桃夕照
    { grass:0x9fd0a0, grassHi:0xc2e4bc, rim:0xfff0d8, rock:0xc08d78, flowers:[0xffa87a,0xffd46a,0xfff0dc,0xf79ac0],
      skyTop:0x6b7fc0, skyMid:0xf2a078, skyBottom:0xfdd9b0, sun:0xffc284, fog:0xeeb49a, cloudA:0xfff0e4, cloudB:0xf8c4ac,
      night:0.08, sunInt:1.25, hemiInt:0.85, mote:0xffd8a8 },
    // 9 铃音渡口 · 湖水青
    { grass:0x66bba8, grassHi:0x8fd8c4, rim:0xe4f2e8, rock:0x688f88, flowers:[0x8fd8f0,0xf5e49a,0xfbe9e2,0xb4e6cc],
      skyTop:0x3c7f9c, skyMid:0x8fc4c0, skyBottom:0xeadfd0, sun:0xffe0a8, fog:0xb0ccc4, cloudA:0xf0faf6, cloudB:0xd0e8e0,
      night:0.12, sunInt:1.20, hemiInt:0.85, mote:0xc8fff0 },
    // 10 云间转调 · 丁香玫瑰暮云
    { grass:0xab8fca, grassHi:0xcab0e4, rim:0xf6dcc8, rock:0x85688c, flowers:[0xf09ac0,0xf7cf82,0xffe8dc,0xc4a8f0],
      skyTop:0x534c94, skyMid:0xc886b4, skyBottom:0xf4b8a8, sun:0xffb898, fog:0xc89eb4, cloudA:0xfae8f0, cloudB:0xecc0d4,
      night:0.30, sunInt:1.10, hemiInt:0.80, mote:0xffd0e8 },
    // 11 星屑阶梯 · 深靛初星
    { grass:0x6f8ec4, grassHi:0x92b0dd, rim:0xdce6f5, rock:0x4d5b82, flowers:[0xffe08a,0xa8d8f5,0xe8dcff,0xf7a8c8],
      skyTop:0x1e2a5e, skyMid:0x556096, skyBottom:0xb88ca4, sun:0xffc49c, fog:0x6a648e, cloudA:0xd8d8ee, cloudB:0xb0a8cc,
      night:0.65, sunInt:0.95, hemiInt:0.72, mote:0xfff0c0 },
    // 12 月影林梢 · 月光银蓝
    { grass:0x7fa8c8, grassHi:0xa6cbe2, rim:0xe8eef8, rock:0x5c6c8e, flowers:[0xdce8ff,0xffe8a8,0xc8b8f0,0xfff0e4],
      skyTop:0x222b5e, skyMid:0x6a72a8, skyBottom:0xc0a2ba, sun:0xe6d4c0, fog:0x8080a4, cloudA:0xdce2f4, cloudB:0xbcc0dc,
      night:0.78, sunInt:0.90, hemiInt:0.70, mote:0xe8f0ff },
    // 13 萤火浮台 · 墨绿萤火金
    { grass:0x5f9e7a, grassHi:0x84c094, rim:0xe4e8c8, rock:0x4a6658, flowers:[0xffe066,0xfff2a8,0xb8e0a0,0xffd080],
      skyTop:0x14283e, skyMid:0x2e5a68, skyBottom:0x7a8a72, sun:0xd8e0a0, fog:0x3c5c58, cloudA:0x9eb8a8, cloudB:0x7e9c8c,
      night:0.88, sunInt:0.85, hemiInt:0.68, mote:0xffe870 },
    // 14 星夜树冠 · 深蓝紫星河
    { grass:0x8776c4, grassHi:0xa898de, rim:0xded8f4, rock:0x594a86, flowers:[0xf7c266,0xef92b8,0xc9b2f5,0xfff0d0],
      skyTop:0x141a44, skyMid:0x453878, skyBottom:0x9c6292, sun:0xffb898, fog:0x544272, cloudA:0xb8a8d8, cloudB:0x9080b8,
      night:0.92, sunInt:0.85, hemiInt:0.68, mote:0xffd8f0 },
    // 15 流光之径 · 靛青极光
    { grass:0x5eb8b0, grassHi:0x8ce0d0, rim:0xd6f5ec, rock:0x3e6b70, flowers:[0x7ff0d0,0xffe08a,0xa8e0ff,0xd8b8ff],
      skyTop:0x102038, skyMid:0x1e5a68, skyBottom:0x6aa898, sun:0xa8f0d8, fog:0x2e6a68, cloudA:0x9ed8d0, cloudB:0x74b8b0,
      night:0.90, sunInt:0.90, hemiInt:0.72, mote:0x90ffe0 },
    // 16 破晓花田 · 玫瑰金破晓
    { grass:0xba9cb0, grassHi:0xd8b8c8, rim:0xfff0dc, rock:0x9e7a84, flowers:[0xff9aa8,0xffd06a,0xfff0dc,0xf2a8d0],
      skyTop:0x4a4e92, skyMid:0xd8829a, skyBottom:0xffd2ad, sun:0xffd0a0, fog:0xd69aa8, cloudA:0xfff0e8, cloudB:0xf8c0c8,
      night:0.25, sunInt:1.15, hemiInt:0.82, mote:0xffd8c0 },
    // 17 绯云漫谷 · 绯红火烧云
    { grass:0xc47f78, grassHi:0xe0a094, rim:0xffe4cc, rock:0x9a5e5c, flowers:[0xff6b6b,0xffb84d,0xffe8c8,0xf78fb0],
      skyTop:0x6a3a6e, skyMid:0xd85c6a, skyBottom:0xffb878, sun:0xffa070, fog:0xd47a78, cloudA:0xffd8c8, cloudB:0xf0a098,
      night:0.20, sunInt:1.20, hemiInt:0.80, mote:0xffc090 },
    // 18 霜晶之桥 · 冰蓝霜白
    { grass:0xa4d4e8, grassHi:0xcbe8f5, rim:0xf4faff, rock:0x7d9cb8, flowers:[0xffffff,0xb8e4ff,0xe0f4ff,0xd8ccff],
      skyTop:0x4a7ab0, skyMid:0xa8cce8, skyBottom:0xf0f6ff, sun:0xfff0d8, fog:0xc8dcec, cloudA:0xffffff, cloudB:0xe0f0fa,
      night:0.10, sunInt:1.30, hemiInt:0.95, mote:0xe8f8ff },
    // 19 苍穹回廊 · 深空紫银河
    { grass:0x7466b4, grassHi:0x9486d4, rim:0xd6ccf4, rock:0x4a3e78, flowers:[0xf7d06a,0xf090c0,0xc0a8ff,0xfff0d8],
      skyTop:0x0e1236, skyMid:0x302a68, skyBottom:0x784e88, sun:0xffc8a8, fog:0x3a3264, cloudA:0x9c90c8, cloudB:0x7468a8,
      night:0.98, sunInt:0.85, hemiInt:0.65, mote:0xe0c8ff },
    // 20 星芽之巅 · 金紫璀璨星夜
    { grass:0x9c8ad0, grassHi:0xbdaae6, rim:0xfff0c8, rock:0x6b5a96, flowers:[0xffe07a,0xff9ac0,0xd8c0ff,0xfff6dc],
      skyTop:0x161244, skyMid:0x5b3a86, skyBottom:0xd48a94, sun:0xffd898, fog:0x6e4a7e, cloudA:0xebd0e8, cloudB:0xc49cc8,
      night:0.96, sunInt:0.95, hemiInt:0.72, mote:0xffe8a0 },
  ];

  const GADGET_NAMES = { boost: '加速带', crumble: '塌陷平台', wind: '上升气流', spinner: '旋转扫杆', bouncer: '弹板', windring: '风圈' };
  const GRAVITY = 26, JUMP_V = 10.4, MOVE_SPEED = 6.8, SPRING_V = 16.2;
  function reach(v, dy) {
    const h = v * v / (2 * GRAVITY);
    if (dy > h - 0.08) return -1;
    return MOVE_SPEED * (v + Math.sqrt(v * v - 2 * GRAVITY * dy)) / GRAVITY;
  }

  function makeLevel(num) {
    const seed = num * 1000;
    const tier = Math.floor((num - 1) / 5);
    const sub = ((num - 1) % 5) / 4;
    const diff = tier + sub * 0.7;                 // 0 .. 3.7 连续难度
    const zone = tier === 0 ? 0 : tier === 1 ? 1 : tier === 2 ? 2 : (num >= 17 ? 4 : 3);
    const theme = THEMES[num - 1];
    const night = theme.night;
    const N = Math.min(28, 12 + Math.floor((num - 1) * 0.84)); // 12 .. 28 块主平台

    const gapBase = 1.05 + diff * 0.62;            // 边缘间隙 1.05 .. 3.35
    const gapVar = 0.28 + diff * 0.13;
    const rBase = 2.85 - diff * 0.27;              // 平台半径 2.85 .. 1.85
    const dyMax = 0.35 + diff * 0.34;              // 爬升上限 0.35 .. 1.6
    const springCount = 1 + (tier >= 2 ? 1 : 0) + (tier === 3 ? 1 : 0);
    const movingCount = tier === 0 ? 0 : tier === 1 ? 1 : tier === 2 ? 2 : 3;
    const budCount = 3 + tier;

    const platforms = [];
    const mainIds = [];
    let x = 0, y = 0, z = 3;

    const springIdx = new Set();
    for (let k = 0; k < springCount; k++) {
      springIdx.add(clamp(Math.floor(N * (k + 1) / (springCount + 1)) + (k % 2 ? 1 : 0), 2, N - 2));
    }
    const movingIdx = new Set();
    for (let k = 0; k < movingCount; k++) {
      movingIdx.add(clamp(Math.floor(N * (k + 1) / (movingCount + 1)), 3, N - 2));
    }
    const checkpointIdx = new Set();
    if (N >= 15) checkpointIdx.add(Math.round(N * 0.36));
    if (N >= 21) checkpointIdx.add(Math.round(N * 0.68));

    for (let i = 0; i < N; i++) {
      const id = 'P' + String(i).padStart(2, '0');
      const isStart = i === 0, isGoal = i === N - 1;
      const r = isStart || isGoal ? 3.5 : clamp(rBase + rnd(seed + i * 7, -0.35, 0.35), 1.5, 3.1);
      let kind = 'normal';
      if (isStart) kind = 'start';
      else if (isGoal) kind = 'summit';
      else if (springIdx.has(i)) kind = 'spring';
      else if (movingIdx.has(i)) kind = 'moving';
      else if (checkpointIdx.has(i)) kind = 'checkpoint';

      if (i > 0) {
        const prev = platforms[i - 1];
        let dy = rnd(seed + i * 23, -0.32, dyMax);
        if (prev.kind === 'spring') dy = rnd(seed + i * 29, 2.4, 4.0);
        dy = clamp(dy, -0.9, prev.kind === 'spring' ? 4.2 : 1.55);

        const v = prev.kind === 'spring' ? SPRING_V : JUMP_V;
        const ampPrev = prev.move ? prev.move.amp : 0;
        const ampCur = kind === 'moving' ? (0.85 + Math.min(0.85, num * 0.035)) : 0;
        const maxGap = Math.max(0.7, reach(v, dy) - 0.35 - ampPrev * 0.4 - ampCur * 0.4);
        const gap = clamp(gapBase + rnd(seed + i * 13, -gapVar, gapVar), 0.65, maxGap);

        const centerDist = prev.r + r + gap;
        const dx = clamp(rnd(seed + i * 31, -2.6 - diff * 0.3, 2.6 + diff * 0.3), -centerDist * 0.55, centerDist * 0.55);
        const dz = Math.sqrt(Math.max(6.25, centerDist * centerDist - dx * dx));
        x = clamp(prev.x + dx, -5.2, 5.2);
        y = prev.y + dy;
        z = prev.z - dz;
        const rdx = x - prev.x;
        if (Math.abs(rdx) < centerDist) z = prev.z - Math.sqrt(Math.max(6.25, centerDist * centerDist - rdx * rdx));
      }

      const p = { id, x: +x.toFixed(2), y: +y.toFixed(2), z: +z.toFixed(2), r: +r.toFixed(2), zone, kind };
      if (kind === 'moving') {
        p.move = {
          axis: seeded(seed + i * 41) < 0.55 ? 'x' : 'z',
          amp: +(0.85 + Math.min(0.85, num * 0.035)).toFixed(2),
          speed: +(0.85 + seeded(seed + i * 47) * 0.5).toFixed(2),
          phase: +(seeded(seed + i * 53) * 6.28).toFixed(2),
        };
      }
      platforms.push(p);
      mainIds.push(id);
    }

    const candidates = mainIds.slice(1, -1).filter((id) => {
      const p = platforms.find((q) => q.id === id);
      return p.kind === 'normal' || p.kind === 'checkpoint';
    });
    const budPlatforms = [];
    for (let k = 0; k < budCount && candidates.length; k++) {
      const pick = Math.floor((k + 0.5) * candidates.length / budCount);
      const id = candidates.splice(Math.min(pick, candidates.length - 1), 1)[0];
      budPlatforms.push(id);
      platforms.find((q) => q.id === id).bud = true;
    }
    const checkpoints = ['P00'].concat(platforms.filter((p) => p.kind === 'checkpoint').map((p) => p.id));

    const bonusCount = tier >= 2 ? 2 : 1;
    const bonusIds = [];
    for (let k = 0; k < bonusCount; k++) {
      const idx = 2 + Math.floor((N - 4) * (k + 0.5) / bonusCount);
      const base = platforms[Math.min(idx, N - 2)];
      const side = (k % 2 ? 1 : -1) * (base.x >= 0 ? -1 : 1);
      const bid = 'B' + k;
      platforms.push({
        id: bid, x: +(base.x + side * 4.3).toFixed(2), y: +(base.y + 0.5).toFixed(2),
        z: +(base.z - 0.4).toFixed(2), r: 1.45, zone, kind: 'bonus',
      });
      bonusIds.push(bid);
    }

    const byId = {};
    platforms.forEach((p) => { byId[p.id] = p; });

    // ===== 蛋仔派对式机关：按难度逐关解锁，挂载在不改变可达性的安全平台上 =====
    const springLanding = new Set();
    mainIds.forEach((id, i) => { if (i > 0 && byId[mainIds[i - 1]].kind === 'spring') springLanding.add(id); });
    const plain = mainIds.slice(1, -1).filter((id) => {
      const p = byId[id];
      return (p.kind === 'normal' || p.kind === 'checkpoint') && !p.bud && !springLanding.has(id);
    });
    const gadgets = [];
    let cursor = 0;
    function takePlatform(pred) {
      for (let k = 0; k < plain.length; k++) {
        const idx = (cursor + k) % plain.length;
        const id = plain[idx];
        const p = byId[id];
        if ((p.kind !== 'normal' && p.kind !== 'checkpoint') || p.gadgetLock || (pred && !pred(p))) continue;
        cursor = (idx + 1) % plain.length;
        return id;
      }
      return null;
    }
    function nextPlatform(id) {
      const idx = mainIds.indexOf(id);
      return byId[mainIds[Math.min(idx + 1, mainIds.length - 1)]];
    }
    const counts = {
      boost: num >= 2 ? 1 + (tier >= 1 ? 1 : 0) : 0,
      crumble: num >= 4 ? 1 + (tier >= 1 ? 1 : 0) + (tier === 3 ? 1 : 0) : 0,
      wind: num >= 6 ? (tier >= 2 ? 2 : 1) : 0,
      spinner: num >= 8 ? (tier >= 2 ? 2 : 1) : 0,
      bouncer: 1 + Math.floor((num - 1) / 5), // 每关都有弹板：1 → 4 个，仅数量不同
      windring: num >= 13 ? 1 : 0,
    };
    // 弹板：每关均有，均匀分布在主线中段；只贴在平台边缘一侧（不占平台正中央），踩中弹板才会把玩家弹回主线前两个平台
    const bouncerBase = mainIds.filter((id, idx) => {
      const p = byId[id];
      return idx >= 3 && idx <= mainIds.length - 4 &&
        (p.kind === 'normal' || p.kind === 'checkpoint') &&
        !p.bud && !springLanding.has(id) && !p.windLiftTarget && !p.gadgetLock;
    });
    let bouncerPool = bouncerBase.filter((id) => byId[id].r >= 1.9);
    if (bouncerPool.length < counts.bouncer) bouncerPool = bouncerBase.slice();
    for (let k = 0; k < counts.bouncer && bouncerPool.length; k++) {
      const pick = bouncerPool.splice(Math.min(Math.floor((k + 0.5) * bouncerPool.length / counts.bouncer), bouncerPool.length - 1), 1)[0];
      const idx = mainIds.indexOf(pick);
      const p = byId[pick];
      const prev = byId[mainIds[idx - 1]], next = byId[mainIds[idx + 1]];
      let tx = next.x - prev.x, tz = next.z - prev.z;
      const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
      const side = seeded(seed + 97 + idx) < 0.5 ? 1 : -1;
      const padR = +clamp((p.r - 0.5) / 2, 0.5, 0.8).toFixed(2);   // 弹板圆面半径：平台越小弹板越小
      const off = +(p.r - 0.15 - padR).toFixed(2);                 // 贴边放置，平台中心留出 ≥0.3 的安全落脚区
      p.gadgetLock = true;
      gadgets.push({
        type: 'bouncer', platformId: pick, backId: mainIds[idx - 2],
        ox: +(-tz * side * off).toFixed(2), oz: +(tx * side * off).toFixed(2),
        radius: padR, scale: +(padR / 0.8).toFixed(2),
      });
    }
    const bouncerBackIds = new Set(gadgets.filter((g) => g.type === 'bouncer').map((g) => g.backId));
    // 上升气流：进入即自动托起（无需按跳），下一座主平台抬高到只能靠气流抵达
    for (let k = 0; k < counts.wind; k++) {
      const id = takePlatform((p) => {
        const idx = mainIds.indexOf(p.id);
        if (idx >= mainIds.length - 2) return false;
        const nxt = byId[mainIds[idx + 1]];
        return !nxt.bud && !springLanding.has(nxt.id) && !nxt.gadgetLock && !bouncerBackIds.has(nxt.id) && nxt.r >= 1.6;
      });
      if (!id) break;
      const p = byId[id], nxt = nextPlatform(id);
      const dx = nxt.x - p.x, dz = nxt.z - p.z, len = Math.hypot(dx, dz) || 1;
      const off = Math.min(p.r * 0.45, 1.15);
      const lift = 4.35; // 超过二段跳极限(≈3.7)，必须借气流上升才能登上
      nxt.y = +(nxt.y + lift).toFixed(2);
      nxt.gadgetLock = true;
      nxt.windLiftTarget = true;
      const g = { type: 'wind', platformId: id,
        ox: +(dx / len * off).toFixed(2), oz: +(dz / len * off).toFixed(2),
        radius: 1.85, height: 6.8, force: +(28 + tier * 1.5).toFixed(1), lift,
        phase: +(seeded(seed + 71 + k) * 6.28).toFixed(2) };
      p.gadgetLock = true;
      gadgets.push(g);
    }
    // 风圈：立起的发光风环，穿过即沿下一岛方向乘风加速（替代原传送门）
    for (let k = 0; k < counts.windring; k++) {
      const id = takePlatform((p) => {
        const idx = mainIds.indexOf(p.id);
        return idx >= 3 && idx <= mainIds.length - 3;
      });
      if (!id) break;
      const p = byId[id], nxt = nextPlatform(id);
      const dx = nxt.x - p.x, dz = nxt.z - p.z, len = Math.hypot(dx, dz) || 1;
      const g = { type: 'windring', platformId: id,
        dirX: +(dx / len).toFixed(3), dirZ: +(dz / len).toFixed(3),
        radius: 1.3, power: +(9.6 + tier * 0.7).toFixed(2), lift: +(6.4 + tier * 0.3).toFixed(2),
        phase: +(seeded(seed + 113 + k) * 6.28).toFixed(2) };
      p.gadgetLock = true;
      gadgets.push(g);
    }
    // 旋转扫杆：绕中心旋转的横杆，高速扫过，碰到会被弹开
    for (let k = 0; k < counts.spinner; k++) {
      const id = takePlatform((p) => p.r >= 1.9);
      if (!id) break;
      const p = byId[id];
      const g = { type: 'spinner', platformId: id,
        length: +(p.r * 1.06).toFixed(2), height: 0.72,
        speed: +(2.15 + tier * 0.42 + seeded(seed + 83 + k) * 0.45).toFixed(2),
        phase: +(seeded(seed + 97 + k) * 6.28).toFixed(2) };
      p.gadgetLock = true;
      gadgets.push(g);
    }
    // 塌陷平台：踩上后短暂抖动再消失，稍后复原
    for (let k = 0; k < counts.crumble; k++) {
      const id = takePlatform((p) => p.kind === 'normal');
      if (!id) break;
      const p = byId[id];
      p.kind = 'crumble';
      p.crumble = { delay: +(1.05 - tier * 0.08).toFixed(2), respawn: 2.5 };
      p.gadgetLock = true;
      gadgets.push({ type: 'crumble', platformId: id });
    }
    // 加速带：沿下一座岛方向推进并小跳
    for (let k = 0; k < counts.boost; k++) {
      const id = takePlatform();
      if (!id) break;
      const p = byId[id], nxt = nextPlatform(id);
      const dx = nxt.x - p.x, dz = nxt.z - p.z, len = Math.hypot(dx, dz) || 1;
      const g = { type: 'boost', platformId: id, dirX: +(dx / len).toFixed(3), dirZ: +(dz / len).toFixed(3),
        power: +(8.2 + tier * 0.6).toFixed(2), lift: +(5.4 + tier * 0.25).toFixed(2) };
      p.gadgetLock = true;
      gadgets.push(g);
    }
    const gadgetTypes = [];
    gadgets.forEach((g) => { if (!gadgetTypes.includes(g.type)) gadgetTypes.push(g.type); });

    const dews = [];
    for (let i = 0; i < mainIds.length - 1; i++) {
      const A = byId[mainIds[i]], B = byId[mainIds[i + 1]];
      const isSpring = A.kind === 'spring';
      const n = isSpring ? 4 : (Math.hypot(B.x - A.x, B.z - A.z) > 5.2 ? 3 : 2);
      const lift = isSpring ? 3.0 : 1.35;
      for (let j = 0; j < n; j++) {
        const t = (j + 1) / (n + 1);
        dews.push({
          x: +(A.x + (B.x - A.x) * t).toFixed(2),
          y: +(Math.max(A.y, B.y) + 0.95 + Math.sin(t * Math.PI) * lift).toFixed(2),
          z: +(A.z + (B.z - A.z) * t).toFixed(2),
        });
      }
    }
    bonusIds.forEach((id) => {
      const P = byId[id];
      for (let j = 0; j < 2; j++) dews.push({ x: +(P.x + (j - 0.5) * 0.9).toFixed(2), y: +(P.y + 1.2 + j * 0.3).toFixed(2), z: P.z });
    });

    const xs = platforms.map((p) => p.x), ys = platforms.map((p) => p.y), zs = platforms.map((p) => p.z);
    return {
      num, name: NAMES[num - 1], tier, tierInfo: TIERS[tier], zone, night, theme,
      platforms, budPlatforms, checkpoints, dews, byId, gadgets, gadgetTypes,
      startId: 'P00', goalId: mainIds[mainIds.length - 1], mainIds, bonusIds,
      bounds: {
        minX: Math.min.apply(null, xs), maxX: Math.max.apply(null, xs),
        minY: Math.min.apply(null, ys), maxY: Math.max.apply(null, ys),
        minZ: Math.min.apply(null, zs), maxZ: Math.max.apply(null, zs),
      },
    };
  }

  const LEVELS = [];
  for (let n = 1; n <= 20; n++) LEVELS.push(makeLevel(n));

  window.LEVELS = LEVELS;
  window.LEVEL_TIERS = TIERS;
  window.LEVEL_GADGET_NAMES = GADGET_NAMES;
  window.getLevel = (n) => LEVELS[clamp(n - 1, 0, LEVELS.length - 1)];
  window.LEVEL_COUNT = LEVELS.length;
})();
