import Player           from '../entities/Player.js';
import Enemy            from '../entities/Enemy.js';
import DungeonGenerator, { TILE } from '../systems/DungeonGenerator.js';
import { BOSS_DATA }   from '../data/BossData.js';
import { SKILL_DATA, SKILL_POOL } from '../data/SkillData.js';
import {
  createTilesetTexture,
  getFloorTile, getWallTile,
  COLLIDABLE_FROM, NUM_TILES,
} from '../systems/TileRenderer.js';

const MAP_W = 80;
const MAP_H = 80;

// 타입별 기본 스탯 (랜덤 데미지 범위 포함)
const ENEMY_TYPES = ['normal','normal','normal','fast','fast','tank'];

const TYPE_BASE = {
  normal: { hp:60,  speed:75,  minDamage:8,  maxDamage:16, xpValue:20  },
  fast:   { hp:35,  speed:115, minDamage:5,  maxDamage:11, xpValue:15  },
  tank:   { hp:140, speed:42,  minDamage:14, maxDamage:26, xpValue:40  },
};

// 레벨업 선택지 풀
const LEVELUP_POOL = [
  { id:'hp',  icon:'❤️',  label:'HP 강화',    desc:'+25 최대 HP, 즉시 회복' },
  { id:'atk', icon:'⚔️',  label:'공격력 강화', desc:'ATK +4 ~ +8' },
  { id:'spd', icon:'💨',  label:'이동속도 강화',desc:'이동속도 +20' },
  { id:'def', icon:'🛡️',  label:'방어 강화',   desc:'무적 시간 +200ms' },
];

export default class GameScene extends Phaser.Scene {
  constructor() {
    super({ key: 'GameScene' });
  }

  init(data) {
    this.floorNumber = data?.floor ?? 1;
  }

  create() {
    // ── 물리 월드 경계 (던전 전체 크기로) ─────────────────
    this.physics.world.setBounds(0, 0, MAP_W * TILE, MAP_H * TILE);

    // ── 픽셀 아트 타일셋 텍스처 생성 (Canvas → Phaser 캐시) ─
    // 이미 존재하면 재사용 (층 이동 시 재생성 불필요)
    if (!this.textures.exists('dungeon_tileset')) createTilesetTexture(this);

    // ── 던전 생성 ─────────────────────────────────────────
    this.dungeon  = new DungeonGenerator(MAP_W, MAP_H).generate(12);
    this.bossRoom = this._identifyBossRoom();   // 내부에서 setBossRoom 호출

    // 이 층의 보스 데이터 (전체에서 사용)
    this.bossData = BOSS_DATA[Math.min(this.floorNumber, 10)] ?? BOSS_DATA[10];

    this._renderDungeon();
    this._renderBossRoom();
    this.walls = this._buildWallPhysics();

    // ── 장식 소품 (등불, 꽃잎 등) ─────────────────────────
    this._addDecorativeProps();

    // ── 안개 (Fog of War) ────────────────────────────────
    this._createFogOfWar();

    // ── 플레이어 ─────────────────────────────────────────
    const startRoom = this.dungeon.rooms[0];
    const startPos  = this.dungeon.tileToWorld(startRoom.cx, startRoom.cy);
    this.player = new Player(this, startPos.x, startPos.y);
    this.physics.add.collider(this.player.sprite, this.walls);

    // ── 이전 층 플레이어 상태 복원 ────────────────────────
    const _saved = this.registry.get('_savedPlayer');
    if (_saved) {
      const p = this.player;
      _saved.skills.forEach(id => p.applySkill(id));  // 패시브 효과 포함 재적용
      p.activeSlots = _saved.activeSlots.slice();
      p.maxHp       = _saved.maxHp;
      p.hp          = Math.min(_saved.hp, _saved.maxHp);
      p.minDamage   = _saved.minDamage;
      p.maxDamage   = _saved.maxDamage;
      p.speed       = _saved.speed;
      p.level       = _saved.level;
      p.xp          = _saved.xp;
      p.xpToNext    = _saved.xpToNext;
      p.skillPoints = _saved.skillPoints;
      this.registry.remove('_savedPlayer');
    }

    // ── 적 스폰 ───────────────────────────────────────────
    this.enemies              = [];
    this.advancing            = false;
    this._levelUpPending      = false;
    this._bossEncounterShown  = false;
    this._currentBoss         = null;
    this._spawnEnemiesInRooms();
    this._spawnBoss();

    // ── 적 처치 → 경험치 ─────────────────────────────────
    this.onEnemyKilled = (enemy) => {
      const leveled = this.player.gainXP(enemy.xpValue);
      if (leveled) this._onLevelUp();
    };

    // ── 포션 ─────────────────────────────────────────────
    this._spawnPotions();

    // ── 카메라 ───────────────────────────────────────────
    this.cameras.main
      .startFollow(this.player.sprite, true, 0.06, 0.06)
      .setZoom(2.0)
      .setBounds(0, 0, MAP_W * TILE, MAP_H * TILE);
    // ── HUD + UIScene 실행 ───────────────────────────────
    this._createHUD();

    // ── 입력 ─────────────────────────────────────────────
    this.cursors = this.input.keyboard.createCursorKeys();
    this.wasd    = this.input.keyboard.addKeys({
      up:     Phaser.Input.Keyboard.KeyCodes.W,
      down:   Phaser.Input.Keyboard.KeyCodes.S,
      left:   Phaser.Input.Keyboard.KeyCodes.A,
      right:  Phaser.Input.Keyboard.KeyCodes.D,
      attack: Phaser.Input.Keyboard.KeyCodes.SPACE,
    });
    this.attackQueued    = false;
    this._hitStopActive  = false;
    this._statPanelOpen  = false;
    this._skillTreeOpen  = false;
    this._statPanelObjs  = [];
    this._skillTreeObjs  = [];
    this._assignPanelObjs= [];

    this.input.on('pointerdown', (ptr) => {
      if (ptr.leftButtonDown()) this.attackQueued = true;
    });

    // ── C: 스탯창 / T: 스킬 트리 / 1·2·3: 슬롯 스킬 ─────────────
    this.input.keyboard.on('keydown-C', () => this._toggleStatPanel());
    this.input.keyboard.on('keydown-T', () => this._toggleSkillTree());
    this.input.keyboard.on('keydown-1', () => {
      if (!this._levelUpPending && !this._statPanelOpen && !this._skillTreeOpen)
        this.player.triggerSlot(0, this);
    });
    this.input.keyboard.on('keydown-2', () => {
      if (!this._levelUpPending && !this._statPanelOpen && !this._skillTreeOpen)
        this.player.triggerSlot(1, this);
    });
    this.input.keyboard.on('keydown-3', () => {
      if (!this._levelUpPending && !this._statPanelOpen && !this._skillTreeOpen)
        this.player.triggerSlot(2, this);
    });
    this.input.keyboard.on('keydown-ESC', () => {
      if (this._statPanelOpen) this._closeStatPanel();
      if (this._skillTreeOpen) this._closeSkillTree();
    });
  }

  update(_time, delta) {
    // 스탯창 / 스킬트리 중: 플레이어 속도 고정 후 조기 반환
    if (this._statPanelOpen || this._skillTreeOpen) {
      this.player.sprite.body.setVelocity(0, 0);
      return;
    }

    this._frameCount = (this._frameCount ?? 0) + 1;

    this.player.update(this.wasd, this.cursors, delta);

    // 피격 플래시
    if (this.player.wasHit) {
      this.player.wasHit = false;
      this._flashHitOverlay();
    }

    // 공격
    const spaceJust = Phaser.Input.Keyboard.JustDown(this.wasd.attack);
    if (spaceJust || this.attackQueued) {
      this.attackQueued = false;
      const info = this.player.performAttack();
      if (info) this._resolveAttack(info);
    }

    // 적 업데이트 (hitStop 중에는 동결)
    // 죽은 적은 60프레임마다 정리 (update()에서 isAlive 체크로 조기 반환)
    if ((this._frameCount & 63) === 0) {
      this.enemies = this.enemies.filter(e => e.isAlive);
    }
    if (!this._hitStopActive) {
      this.enemies.forEach(e => e.update(this.player, delta, this));
    }

    // 보스 슬램 판정 (Enemy가 slamPending 세팅 → GameScene이 데미지 처리)
    this._checkSlamHit();

    // 보스 등장 대사 체크
    this._checkBossEncounter();

    // 안개 해제 체크 — 3프레임마다 (플레이어 이동속도 대비 충분히 빠름)
    if ((this._frameCount % 3) === 0) this._checkRoomReveal();

    // UIScene이 GameScene.player를 직접 참조하므로 _updateHUD() 불필요
  }

  // ════════════════════════════════════════════════════
  //  던전 구조
  // ════════════════════════════════════════════════════

  _identifyBossRoom() {
    const { rooms } = this.dungeon;
    const start = rooms[0];
    let bossRoom    = rooms[1] ?? rooms[0];
    let bossRoomIdx = 1;
    let maxDist     = 0;
    for (let i = 1; i < rooms.length; i++) {
      const r    = rooms[i];
      const dist = Math.hypot(r.cx - start.cx, r.cy - start.cy);
      if (dist > maxDist) { maxDist = dist; bossRoom = r; bossRoomIdx = i; }
    }
    // 던전 생성기에 보스 방 타입 등록 → 타일 테마 반영
    this.dungeon.setBossRoom(bossRoomIdx);
    return bossRoom;
  }

  _renderDungeon() {
    // 어두운 배경 (빈 공간 = 심연)
    this.add.rectangle(
      MAP_W * TILE / 2, MAP_H * TILE / 2,
      MAP_W * TILE, MAP_H * TILE, 0x060610
    ).setDepth(0);

    // ── 타일맵 데이터 빌드 ───────────────────────────────
    const mapData = this._buildTileMapData();

    // ── Phaser Tilemap 생성 ──────────────────────────────
    this._tileMap = this.make.tilemap({
      data      : mapData,
      tileWidth : TILE,
      tileHeight: TILE,
    });

    // addTilesetImage(name, textureKey, tileW, tileH, margin, spacing)
    // gid 기본값 1 → 데이터 값 1 = 이미지 0번 칸(첫 번째 타일)
    const tileset = this._tileMap.addTilesetImage(
      'dungeon_tileset', 'dungeon_tileset', TILE, TILE, 0, 0
    );

    this._groundLayer = this._tileMap.createLayer(0, tileset, 0, 0).setDepth(1);
  }

  /** 던전 그리드 → Phaser 타일맵용 2D 인덱스 배열 */
  _buildTileMapData() {
    const { grid } = this.dungeon;
    const dirs4 = [[-1,0],[1,0],[0,-1],[0,1]];
    const data  = [];

    for (let ty = 0; ty < MAP_H; ty++) {
      const row = [];
      for (let tx = 0; tx < MAP_W; tx++) {
        if (grid[ty][tx] === 1) {
          // 바닥 — 방 테마에 따른 타일 선택
          row.push(getFloorTile(this.dungeon.getRoomTypeAt(tx, ty)));
        } else {
          // 벽 또는 공허 — 바닥에 인접한 타일만 벽 타일로
          const isBorder = dirs4.some(([dx,dy]) => this.dungeon.isFloor(tx+dx, ty+dy));
          if (isBorder) {
            row.push(getWallTile(this.dungeon.getWallThemeAt(tx, ty)));
          } else {
            row.push(-1); // 타일 없음 (배경 노출)
          }
        }
      }
      data.push(row);
    }
    return data;
  }

  _renderBossRoom() {
    // 타일맵이 이미 보스 방 바닥(BOSS_FLOOR)을 그리므로
    // 여기서는 보스 이름 텍스트 라벨만 추가
    const r    = this.bossRoom;
    const data = this.bossData;
    const pos  = this.dungeon.tileToWorld(r.cx, r.cy);
    this.add.text(pos.x, pos.y - 36, `💀 ${data.name}  ·  ${data.title}`, {
      fontSize: '10px', fontFamily: 'serif',
      color: '#ff4444', stroke: '#000', strokeThickness: 3,
    }).setDepth(3).setOrigin(0.5);
  }

  _buildWallPhysics() {
    // 타일맵의 벽 타일(인덱스 7~10)에 충돌 활성화
    this._tileMap.setCollisionBetween(COLLIDABLE_FROM, NUM_TILES);
    return this._groundLayer; // collider 첫 번째 인수로 사용
  }

  // ════════════════════════════════════════════════════
  //  장식 소품 (등불 · 등나무꽃 · 보스 오라)
  // ════════════════════════════════════════════════════

  // ════════════════════════════════════════════════════
  //  장식 소품 시스템 (등나무꽃 · 제등 · 야경 분위기)
  // ════════════════════════════════════════════════════

  _addDecorativeProps() {
    // 1. 야경 분위기 오버레이 (전 영역 — 항상 표시)
    this._addNightAtmosphere();

    // 2. 방별 소품 — 생성 직후 미방문 방은 숨김 (렌더링 비용 절감)
    this._roomPropsMap = new Map(); // roomIdx → [GameObjects]

    this.dungeon.rooms.forEach((room, idx) => {
      const before = this.children.list.length;

      switch (room.type) {
        case 'forest' : this._addForestProps(room);  break;
        case 'village': this._addVillageProps(room); break;
        case 'dungeon': this._addDungeonProps(room); break;
        case 'boss'   : this._addBossProps(room);    break;
        default: break;
      }

      // 이번 방에서 추가된 오브젝트 수집
      const added = this.children.list.slice(before);
      if (added.length > 0) {
        this._roomPropsMap.set(idx, added);
        // 시작 방(idx=0)이 아니면 즉시 숨김
        if (idx !== 0) {
          added.forEach(o => o.setVisible(false));
        }
      }
    });
  }

  /**
   * Graphics를 텍스처로 구워 Image로 교체
   * → Graphics commandBuffer 완전 제거 (매 프레임 draw명령 0개)
   * @param {Phaser.GameObjects.Graphics} g  구울 Graphics (호출 후 파괴됨)
   * @param {string} key  텍스처 키 (씬 내 유일해야 함)
   * @param {number} w    텍스처 폭 (px)
   * @param {number} h    텍스처 높이 (px)
   * @returns {Phaser.GameObjects.Image}
   */
  _bakeGraphics(g, key, w, h) {
    g.generateTexture(key, Math.ceil(w), Math.ceil(h));
    const img = this.add.image(g.x, g.y, key)
      .setDepth(g.depth)
      .setOrigin(0, 0)
      .setAlpha(g.alpha);
    g.destroy();
    return img;
  }

  /** 야경 분위기 오버레이 — 달빛 청보라 야간 필터 */
  _addNightAtmosphere() {
    // depth=1 → 타일 위에 겹치지만 소품(depth≥2)·플레이어(depth≥3) 아래
    const totalW = MAP_W * TILE;
    const totalH = MAP_H * TILE;
    const atmo   = this.add.graphics().setDepth(1);

    // 야밤 청보라 필터 — 타일만 어둡게, 소품/캐릭터는 원래 밝기 유지
    atmo.fillStyle(0x040824, 0.30);
    atmo.fillRect(0, 0, totalW, totalH);
  }

  /** 숲 방 — 대형 등나무 꽃군락 + 낙화 파티클 (배치 렌더링) */
  _addForestProps(room) {
    const rw = room.w * TILE;
    const rh = room.h * TILE;
    const rx = room.x * TILE;
    const ry = room.y * TILE;

    // 방 전체 등나무를 하나의 Graphics에 배치 (드로우 콜 최소화)
    const gw = this.add.graphics({ x: rx, y: ry }).setDepth(3);
    const wallPositions = [];
    for (let tx = room.x; tx < room.x + room.w; tx++) {
      if (this.dungeon.isFloor(tx, room.y - 1) === false)
        wallPositions.push([tx * TILE + TILE/2 - rx, room.y * TILE + TILE/2 - ry]);
      if (this.dungeon.isFloor(tx, room.y + room.h) === false)
        wallPositions.push([tx * TILE + TILE/2 - rx, (room.y + room.h - 1) * TILE + TILE/2 - ry]);
    }
    for (let ty = room.y; ty < room.y + room.h; ty++) {
      if (this.dungeon.isFloor(room.x - 1, ty) === false)
        wallPositions.push([room.x * TILE + TILE/2 - rx, ty * TILE + TILE/2 - ry]);
      if (this.dungeon.isFloor(room.x + room.w, ty) === false)
        wallPositions.push([(room.x + room.w - 1) * TILE + TILE/2 - rx, ty * TILE + TILE/2 - ry]);
    }

    const step = 3;
    wallPositions.filter((_,i) => i % step === 0).forEach(([lx, ly]) => {
      this._batchWisteria(gw, lx, ly);
    });
    // Graphics → Image 변환 (35,000+ 명령어 → Image 1개)
    this._bakeGraphics(gw, `prop_gw_${room.x}_${room.y}`, rw, rh);

    // 방 전체 꽃잎을 하나의 Graphics에 배치 → 즉시 텍스처로 변환
    const gp = this.add.graphics({ x: rx, y: ry }).setDepth(2);
    const density = Math.floor(rw * rh / 700);
    for (let i = 0; i < density; i++) {
      const lx = 8 + Math.random() * (rw - 16);
      const ly = 8 + Math.random() * (rh - 16);
      this._batchSmallPetal(gp, lx, ly);
    }
    this._bakeGraphics(gp, `prop_gp_${room.x}_${room.y}`, rw, rh);

    // 낙화 파티클 (떨어지는 꽃잎)
    this._addFallingPetals(rx + rw/2, ry + rh/2, rw, rh);
  }

  /** 등나무 꽃군락을 기존 Graphics에 배치 (lx, ly = Graphics 원점 기준 상대 좌표) */
  _batchWisteria(g, lx, ly) {
    // ── 발광 후광 ──────────────────────────────────────
    g.fillStyle(0x3010a0, 0.06); g.fillCircle(lx, ly, 32);
    g.fillStyle(0x4018b0, 0.10); g.fillCircle(lx, ly, 22);
    g.fillStyle(0x5020c0, 0.18); g.fillCircle(lx, ly, 14);

    // ── 줄기 ──────────────────────────────────────────
    g.fillStyle(0x1a3014, 0.9);
    g.fillRect(lx - 2, ly - 18, 4, 22);

    // ── 꽃이삭 (드라이핑 클러스터) ────────────────────
    const clusters = [
      { ox: 0,  baseY: -10, count: 8 },
      { ox: -8, baseY: -6,  count: 6 },
      { ox: 8,  baseY: -6,  count: 6 },
      { ox: -5, baseY: 0,   count: 5 },
      { ox: 5,  baseY: 0,   count: 5 },
    ];

    clusters.forEach(({ ox, baseY, count }) => {
      for (let i = 0; i < count; i++) {
        const r    = Math.max(1, 5 - i * 0.6);
        const yOff = i * 4.5;
        const xOff = Math.sin(i * 0.8) * 1.5;

        const pct = i / count;
        const colMid = Phaser.Display.Color.Interpolate.ColorWithColor(
          { r: 0x88, g: 0x30, b: 0xd0 },
          { r: 0x50, g: 0x10, b: 0xa8 },
          1, pct
        );

        g.fillStyle(0x4010a0, 0.9);
        g.fillCircle(lx + ox + xOff, ly + baseY + yOff, r + 1.5);
        g.fillStyle(Phaser.Display.Color.GetColor(colMid.r, colMid.g, colMid.b), 0.95);
        g.fillCircle(lx + ox + xOff, ly + baseY + yOff, r);
        if (i < 2) {
          g.fillStyle(0xc878f8, 0.6);
          g.fillCircle(lx + ox + xOff - 0.5, ly + baseY + yOff - 0.5, r * 0.5);
        }
      }
    });

    // ── 잎사귀 ──────────────────────────────────────
    g.fillStyle(0x1a3014, 0.85);
    [[-10,-8],[-12,-2],[10,-8],[12,-2],[-6,4],[6,4]].forEach(([dx, dy]) => {
      g.fillEllipse(lx + dx, ly + dy, 8, 5);
    });
    g.fillStyle(0x243e1c, 0.7);
    [[-10,-8],[10,-8],[-6,4],[6,4]].forEach(([dx, dy]) => {
      g.fillEllipse(lx + dx, ly + dy, 5, 3);
    });

    // 빛나는 이슬
    g.fillStyle(0xe0c0ff, 0.5);
    g.fillCircle(lx, ly - 10, 1.5);
  }

  /** 소형 꽃잎을 기존 Graphics에 배치 (lx, ly = 상대 좌표) */
  _batchSmallPetal(g, lx, ly) {
    const alpha = 0.7 + Math.random() * 0.3;
    const c = [0x8030b8, 0xa050d0, 0xc068e8, 0xd888f8][Math.floor(Math.random() * 4)];
    g.fillStyle(c, 0.85 * alpha);
    g.fillEllipse(lx, ly, 4 + Math.random() * 3, 3 + Math.random() * 2);
    g.fillStyle(0xf0c8ff, 0.4 * alpha);
    g.fillCircle(lx - 0.5, ly - 0.5, 1);
  }

  /** 낙화 파티클 — Phaser Particle Emitter */
  _addFallingPetals(cx, cy, areaW, areaH) {
    // 파티클용 그래픽 텍스처 생성 (작은 타원 꽃잎)
    const texKey = 'petal_tex';
    if (!this.textures.exists(texKey)) {
      const g = this.add.graphics().setVisible(false);
      g.fillStyle(0xc060e8, 1); g.fillEllipse(4, 4, 8, 5);
      g.fillStyle(0xe888ff, 0.5); g.fillCircle(3, 3, 2);
      g.generateTexture(texKey, 8, 6);
      g.destroy();
    }

    const emitter = this.add.particles(cx, cy, texKey, {
      x:         { min: -areaW / 2, max: areaW / 2 },
      y:         { min: -areaH / 2, max: areaH / 2 },
      speedX:    { min: -8, max: 8 },
      speedY:    { min: 10, max: 30 },
      angle:     { min: 0, max: 360 },
      rotate:    { min: -180, max: 180 },
      alpha:     { start: 0.8, end: 0 },
      scale:     { min: 0.5, max: 1.2 },
      lifespan:  { min: 3000, max: 6000 },
      frequency: 800,
      quantity:  1,
      gravityY:  5,
    }).setDepth(6);

    // 화면 밖에서 자동 정지하지 않도록
    emitter.setScrollFactor(1);
  }

  /** 마을 방 — 전통 제등 + 등나무 (배치 렌더링) */
  _addVillageProps(room) {
    const rx = room.x * TILE;
    const ry = room.y * TILE;

    // 모든 제등을 하나의 Graphics에 배치 (트윈도 1개)
    const gl = this.add.graphics({ x: rx, y: ry }).setDepth(4);
    const corners = [
      [room.x + 2,          room.y + 2         ],
      [room.x + room.w - 3, room.y + 2         ],
      [room.x + 2,          room.y + room.h - 3],
      [room.x + room.w - 3, room.y + room.h - 3],
    ];
    const count = 2 + Math.floor(Math.random() * 2);
    let drewLantern = false;
    for (let i = 0; i < count && i < corners.length; i++) {
      const [tx, ty] = corners[i];
      if (!this.dungeon.isFloor(tx, ty)) continue;
      const lx = tx * TILE + TILE / 2 - rx;
      const ly = ty * TILE + TILE / 2 - ry;
      this._batchLantern(gl, lx, ly);
      drewLantern = true;
    }
    const rw = room.w * TILE;
    const rh = room.h * TILE;
    const glImg = this._bakeGraphics(gl, `prop_gl_${room.x}_${room.y}`, rw, rh);
    if (drewLantern) {
      this.tweens.add({
        targets : glImg,           // Graphics 대신 Image에 트윈
        alpha   : { from: 0.80, to: 1.0 },
        duration: 800 + Math.random() * 700,
        yoyo    : true, repeat: -1,
        ease    : 'Sine.easeInOut',
      });
    }

    // 마을 벽 가장자리 등나무를 하나의 Graphics에 배치 → 텍스처 변환
    const gw = this.add.graphics({ x: rx, y: ry }).setDepth(3);
    const edgeWisteria = [
      [room.x + Math.floor(room.w / 2), room.y],
      [room.x + Math.floor(room.w / 2), room.y + room.h - 1],
    ];
    edgeWisteria.forEach(([tx, ty]) => {
      if (this.dungeon.isFloor(tx, ty)) {
        const lx = tx * TILE + TILE/2 - rx;
        const ly = ty * TILE + TILE/2 - ry;
        this._batchWisteria(gw, lx, ly);
      }
    });
    this._bakeGraphics(gw, `prop_gwv_${room.x}_${room.y}`, rw, rh);
  }

  /**
   * 전통 제등을 기존 Graphics에 배치 (lx, ly = 상대 좌표)
   * 따뜻한 호박색 광원
   */
  _batchLantern(g, lx, ly) {
    // ── 대형 주변광 (레이어드 원, 반경 70px) ───────────
    g.fillStyle(0xff8800, 0.04); g.fillCircle(lx, ly, 70);
    g.fillStyle(0xff9900, 0.07); g.fillCircle(lx, ly, 55);
    g.fillStyle(0xffaa00, 0.10); g.fillCircle(lx, ly, 42);
    g.fillStyle(0xffbb00, 0.15); g.fillCircle(lx, ly, 30);
    g.fillStyle(0xffcc22, 0.22); g.fillCircle(lx, ly, 20);
    g.fillStyle(0xffdd44, 0.35); g.fillCircle(lx, ly, 12);
    g.fillStyle(0xffee88, 0.55); g.fillCircle(lx, ly, 7);

    // ── 제등 구조체 ────────────────────────────────────
    g.fillStyle(0x774400); g.fillRect(lx - 1, ly - 22, 2, 7);
    g.fillStyle(0x995500); g.fillRect(lx - 7, ly - 15, 14, 4);
    g.fillStyle(0xbb6600); g.fillRect(lx - 6, ly - 16, 12, 2);
    g.fillStyle(0xcc7700); g.fillRect(lx - 6, ly - 11, 12, 18);
    g.fillStyle(0xffee66); g.fillRect(lx - 5, ly - 10, 10, 16);
    g.fillStyle(0xaa6600);
    g.fillRect(lx - 2, ly - 10, 1, 16); g.fillRect(lx + 1, ly - 10, 1, 16);
    g.fillRect(lx - 5, ly - 4, 10, 1); g.fillRect(lx - 5, ly + 2, 10, 1);
    g.fillStyle(0x995500); g.fillRect(lx - 7, ly + 7, 14, 4);
    g.fillStyle(0xbb6600); g.fillRect(lx - 6, ly + 11, 12, 2);
    g.fillStyle(0xee9900); g.fillRect(lx - 1, ly + 13, 2, 6);
    g.fillStyle(0xffcc44); g.fillRect(lx, ly + 13, 1, 4);
  }

  /** 던전 방 — 균열 흔적, 음산한 오라 */
  _addDungeonProps(room) {
    const cx = room.cx * TILE + TILE / 2;
    const cy = room.cy * TILE + TILE / 2;
    const g  = this.add.graphics({ x: cx, y: cy }).setDepth(3).setAlpha(0.45);

    // 미묘한 음침한 청보라 오라
    g.fillStyle(0x201040, 0.25); g.fillCircle(0, 0, 50);
    g.fillStyle(0x180c30, 0.20); g.fillCircle(0, 0, 35);
    g.fillStyle(0x100820, 0.30); g.fillCircle(0, 0, 20);
  }

  /** 보스 방 — 핏빛 오라 + 맥박 트윈 */
  _addBossProps(room) {
    const cx  = room.cx * TILE + TILE / 2;
    const cy  = room.cy * TILE + TILE / 2;
    const rad = Math.min(room.w, room.h) * TILE / 2;

    // 바닥 넓은 혈기 오라 — 오브젝트를 (cx,cy) 에 배치해 컬링 회피
    const g = this.add.graphics({ x: cx, y: cy }).setDepth(3);
    g.fillStyle(0x900020, 0.08); g.fillCircle(0, 0, rad * 1.2);
    g.fillStyle(0xaa0020, 0.12); g.fillCircle(0, 0, rad * 0.8);
    g.fillStyle(0xcc0030, 0.18); g.fillCircle(0, 0, rad * 0.5);
    g.fillStyle(0xee1040, 0.25); g.fillCircle(0, 0, rad * 0.25);

    // 주변 혈기 입자 (8방향)
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      const r     = rad * 0.65 + Math.random() * rad * 0.2;
      const size  = 6 + Math.random() * 10;
      g.fillStyle(0x800018, 0.15 + Math.random() * 0.12);
      g.fillCircle(Math.cos(angle) * r, Math.sin(angle) * r, size);
    }

    // Graphics → Image 변환 후 트윈
    const gSize = Math.ceil(rad * 2.6);
    // 보스 오라는 (cx,cy) 기준 그림 → gSize 크기 텍스처로 베이킹 불가(음수좌표)
    // 대신 Graphics를 유지하되 이미 lazy-hide로 관리됨 (작은 오브젝트)
    // 맥박 트윈 (보스 심장 박동 느낌)
    this.tweens.add({
      targets : g,
      alpha   : { from: 0.5, to: 1.0 },
      duration: 1800,
      yoyo    : true, repeat: -1,
      ease    : 'Sine.easeInOut',
    });
  }

  // ════════════════════════════════════════════════════
  //  안개 (Fog of War)
  // ════════════════════════════════════════════════════

  _createFogOfWar() {
    const { rooms } = this.dungeon;
    this._visitedRooms = new Set([0]);
    this._fogOverlays  = [];

    for (let i = 0; i < rooms.length; i++) {
      if (i === 0) { this._fogOverlays.push(null); continue; }

      const room = rooms[i];
      // Graphics를 방 원점에 배치 → 카메라가 off-screen 컬링 가능
      const g    = this.add.graphics({ x: room.x * TILE, y: room.y * TILE }).setDepth(16);
      g.fillStyle(0x000000, 0.95);
      g.fillRect(0, 0, room.w * TILE, room.h * TILE);
      this._fogOverlays.push(g);
    }
  }

  _checkRoomReveal() {
    const px = this.player.sprite.x;
    const py = this.player.sprite.y;

    this.dungeon.rooms.forEach((room, idx) => {
      if (this._visitedRooms.has(idx)) return;
      const wx = room.x * TILE, wy = room.y * TILE;
      const ww = room.w * TILE, wh = room.h * TILE;

      if (px >= wx && px <= wx + ww && py >= wy && py <= wy + wh) {
        this._visitedRooms.add(idx);

        // 안개 해제
        const overlay = this._fogOverlays[idx];
        if (overlay) {
          this.tweens.add({
            targets: overlay, alpha: 0, duration: 450, ease: 'Power2Out',
            onComplete: () => { if (overlay?.scene) overlay.destroy(); },
          });
          this._fogOverlays[idx] = null;
        }

        // 해당 방 장식 소품 표시
        const props = this._roomPropsMap?.get(idx);
        if (props) {
          props.forEach(o => { if (o?.scene) o.setVisible(true); });
        }
      }
    });
  }

  // ════════════════════════════════════════════════════
  //  스폰
  // ════════════════════════════════════════════════════

  _spawnEnemiesInRooms() {
    const { rooms } = this.dungeon;
    const fb = this.floorNumber - 1;

    for (let i = 1; i < rooms.length; i++) {
      const room = rooms[i];
      if (room === this.bossRoom) continue;

      const count = Phaser.Math.Between(3, 5 + fb);
      for (let j = 0; j < count; j++) {
        const tx  = Phaser.Math.Between(room.x + 1, room.x + room.w - 2);
        const ty  = Phaser.Math.Between(room.y + 1, room.y + room.h - 2);
        const pos = this.dungeon.tileToWorld(tx, ty);
        const type= Phaser.Utils.Array.GetRandom(ENEMY_TYPES);
        const tb  = TYPE_BASE[type];

        const enemy = new Enemy(this, pos.x, pos.y, {
          type,
          hp:        tb.hp        + fb * 15,
          speed:     tb.speed     + fb * 5,
          minDamage: tb.minDamage + fb * 2,
          maxDamage: tb.maxDamage + fb * 4,
          xpValue:   tb.xpValue   + fb * 5,
        });
        enemy.wallCollider = this.physics.add.collider(enemy.sprite, this.walls);
        this.enemies.push(enemy);
      }
    }
  }

  _spawnBoss() {
    const pos  = this.dungeon.tileToWorld(this.bossRoom.cx, this.bossRoom.cy);
    const data = this.bossData;
    const fb   = this.floorNumber - 1;

    const boss = new Enemy(this, pos.x, pos.y, {
      isBoss:      true,
      bossName:    data.name,
      color:       data.color,
      hp:          data.hp,
      speed:       data.speed,
      minDamage:   data.minDamage,
      maxDamage:   data.maxDamage,
      xpValue:     200 + fb * 50,
      bossPattern: { type: data.pattern, interval: data.patternInterval },
      onDeath:     () => {
        if (this.floorNumber >= 10) {
          this._triggerVictory();
        } else {
          this._spawnStaircase(pos.x, pos.y);
        }
      },
    });

    // 보스 소환 패턴 콜백 (boss 객체 필요하므로 생성 후 설정)
    boss.onSummon = () => this._spawnMiniMinions(boss.sprite.x, boss.sprite.y);

    boss.wallCollider = this.physics.add.collider(boss.sprite, this.walls);
    this.enemies.push(boss);
    this._currentBoss = boss;
  }

  // 보스 소환 패턴: 미니언 2~3마리 스폰
  _spawnMiniMinions(bx, by) {
    const count = Phaser.Math.Between(2, 3);
    const fb    = this.floorNumber - 1;

    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.8;
      const dist  = 55 + Math.random() * 35;
      const mx    = bx + Math.cos(angle) * dist;
      const my    = by + Math.sin(angle) * dist;

      const minion = new Enemy(this, mx, my, {
        type:      'fast',
        hp:        20 + fb * 5,
        speed:     95 + fb * 3,
        minDamage: 5  + fb,
        maxDamage: 10 + fb * 2,
        xpValue:   8,
      });
      minion.wallCollider = this.physics.add.collider(minion.sprite, this.walls);
      this.enemies.push(minion);

      // 스폰 플래시
      const flash = this.add.circle(mx, my, 18, 0xff8800, 0.7).setDepth(6);
      this.tweens.add({
        targets: flash, alpha: 0, scaleX: 3, scaleY: 3, duration: 380,
        onComplete: () => flash.destroy(),
      });
    }
  }

  _spawnPotions() {
    const { rooms } = this.dungeon;
    for (let i = 1; i < rooms.length; i++) {
      const room = rooms[i];
      if (room === this.bossRoom) continue;

      const count = Phaser.Math.Between(1, 2);
      for (let j = 0; j < count; j++) {
        const tx  = Phaser.Math.Between(room.x + 1, room.x + room.w - 2);
        const ty  = Phaser.Math.Between(room.y + 1, room.y + room.h - 2);
        const pos = this.dungeon.tileToWorld(tx, ty);

        const potion = this.add.circle(pos.x, pos.y, 8, 0x22dd66).setDepth(2);
        this.physics.add.existing(potion, true);

        const label = this.add.text(pos.x, pos.y, '+', {
          fontSize: '12px', fontFamily: 'monospace',
          color: '#ffffff', stroke: '#006622', strokeThickness: 2,
        }).setDepth(3).setOrigin(0.5);

        this.tweens.add({
          targets: [potion, label], alpha: 0.4, scaleX: 1.25, scaleY: 1.25,
          duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
        });

        this.physics.add.overlap(this.player.sprite, potion, () => {
          if (!potion.active) return;
          potion.destroy();
          label.destroy();
          const heal = 30;
          this.player.hp = Math.min(this.player.maxHp, this.player.hp + heal);
          this._showHealNumber(pos.x, pos.y - 10, heal);
        });
      }
    }
  }

  // ════════════════════════════════════════════════════
  //  보스 등장 대사
  // ════════════════════════════════════════════════════

  _checkBossEncounter() {
    if (this._bossEncounterShown || !this._currentBoss?.isAlive) return;

    const px = this.player.sprite.x;
    const py = this.player.sprite.y;
    const r  = this.bossRoom;
    const wx = r.x * TILE, wy = r.y * TILE;
    const ww = r.w * TILE, wh = r.h * TILE;

    if (px >= wx && px <= wx + ww && py >= wy && py <= wy + wh) {
      this._bossEncounterShown = true;
      this._showEncounterText(this.bossData);
    }
  }

  _showEncounterText(data) {
    const { width, height } = this.scale;
    const cx = width / 2, cy = height / 2;
    const objs = [];

    // 반투명 배경 패널
    objs.push(this.add.rectangle(cx, cy, width * 0.7, 120, 0x000000, 0.72)
      .setScrollFactor(0).setDepth(190));

    // 보스 이름
    objs.push(this.add.text(cx, cy - 38, `💀  ${data.name}  ·  ${data.title}`, {
      fontSize: '20px', fontFamily: 'serif',
      color: '#ff6666', stroke: '#000', strokeThickness: 3,
    }).setScrollFactor(0).setDepth(191).setOrigin(0.5));

    // 등장 대사 (줄바꿈 처리)
    const lines = data.encounterLine.split('\n');
    lines.forEach((line, i) => {
      objs.push(this.add.text(cx, cy - 5 + i * 22, `"${line}"`, {
        fontSize: '13px', fontFamily: 'serif',
        color: '#e8e8e8', stroke: '#000', strokeThickness: 2,
      }).setScrollFactor(0).setDepth(191).setOrigin(0.5));
    });

    // 2.8초 후 페이드아웃
    this.time.delayedCall(2800, () => {
      this.tweens.add({
        targets: objs, alpha: 0, duration: 700,
        onComplete: () => objs.forEach(o => { if (o?.scene) o.destroy(); }),
      });
    });
  }

  // ════════════════════════════════════════════════════
  //  계단 (보스 처치 후)
  // ════════════════════════════════════════════════════

  _spawnStaircase(x, y) {
    const stairs = this.add.rectangle(x, y, TILE, TILE, 0xffd700).setDepth(2);
    this.physics.add.existing(stairs, true);

    this.add.text(x, y - TILE, '▼ 다음 층', {
      fontSize: '9px', fontFamily: 'monospace',
      color: '#ffd700', stroke: '#000', strokeThickness: 2,
    }).setDepth(3).setOrigin(0.5);

    this.tweens.add({ targets: stairs, alpha: 0.3, duration: 500, yoyo: true, repeat: -1 });

    const { width, height } = this.scale;
    const msg = this.add.text(width / 2, height / 2 - 40, `${this.floorNumber}층 보스 처치!`, {
      fontSize: '26px', fontFamily: 'serif',
      color: '#ffd700', stroke: '#000', strokeThickness: 5,
    }).setScrollFactor(0).setDepth(200).setOrigin(0.5);
    const sub = this.add.text(width / 2, height / 2, '계단을 밟아 다음 층으로', {
      fontSize: '13px', fontFamily: 'monospace',
      color: '#ccc', stroke: '#000', strokeThickness: 3,
    }).setScrollFactor(0).setDepth(200).setOrigin(0.5);

    this.tweens.add({
      targets: [msg, sub], alpha: 0, delay: 1200, duration: 1000,
      onComplete: () => { msg.destroy(); sub.destroy(); },
    });

    this.physics.add.overlap(this.player.sprite, stairs, () => {
      if (!this.advancing) {
        this.advancing = true;
        this.cameras.main.fadeOut(600, 0, 0, 0);
        this.time.delayedCall(600, () => {
          // 플레이어 상태 저장
          const p = this.player;
          this.registry.set('_savedPlayer', {
            skills:      p.skills.slice(),
            activeSlots: p.activeSlots.slice(),
            hp:          p.hp,
            maxHp:       p.maxHp,
            minDamage:   p.minDamage,
            maxDamage:   p.maxDamage,
            speed:       p.speed,
            level:       p.level,
            xp:          p.xp,
            xpToNext:    p.xpToNext,
            skillPoints: p.skillPoints,
          });
          this.scene.restart({ floor: this.floorNumber + 1 });
        });
      }
    });
  }

  // ════════════════════════════════════════════════════
  //  최종 보스 클리어 → 빅토리 씬
  // ════════════════════════════════════════════════════

  _triggerVictory() {
    const { width, height } = this.scale;

    const msg = this.add.text(width / 2, height / 2 - 40,
      `${this.bossData.name}을(를) 쓰러뜨렸다!`, {
        fontSize: '26px', fontFamily: 'serif',
        color: '#ffd700', stroke: '#000', strokeThickness: 5,
      }).setScrollFactor(0).setDepth(200).setOrigin(0.5);

    const sub = this.add.text(width / 2, height / 2 + 10,
      '복수가 완성되었다.', {
        fontSize: '15px', fontFamily: 'serif',
        color: '#ffaaaa', stroke: '#000', strokeThickness: 3,
      }).setScrollFactor(0).setDepth(200).setOrigin(0.5);

    this.time.delayedCall(2000, () => {
      this.cameras.main.fadeOut(900, 0, 0, 0);
      this.time.delayedCall(900, () => {
        this.scene.start('VictoryScene', { floor: this.floorNumber });
      });
    });
  }

  // ════════════════════════════════════════════════════
  //  전투
  // ════════════════════════════════════════════════════

  // 보스 슬램 패턴 데미지 판정
  _checkSlamHit() {
    this.enemies.forEach(e => {
      if (!e.slamPending) return;
      const { x, y, radius, damage } = e.slamPending;
      e.slamPending = null;
      const dist = Phaser.Math.Distance.Between(
        x, y, this.player.sprite.x, this.player.sprite.y
      );
      if (dist <= radius) {
        const hit = this.player.takeDamage(damage);
        if (hit) {
          this._flashHitOverlay();
          this._showDamageNumber(
            this.player.sprite.x, this.player.sprite.y - 20,
            damage, false
          );
        }
      }
    });
  }

  _resolveAttack(info) {
    let hitCount = 0;
    this.enemies.forEach(enemy => {
      if (!enemy.isAlive) return;
      const dx   = enemy.sprite.x - info.x;
      const dy   = enemy.sprite.y - info.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const radius = enemy._radius ?? 14;
      if (dist > info.range + radius) return;

      const toEnemy = Math.atan2(dy, dx);
      const facing  = Math.atan2(info.facing.y, info.facing.x);
      let diff = Math.abs(toEnemy - facing);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff > Phaser.Math.DegToRad(info.angle / 2)) return;

      hitCount++;
      const kbStr = info.isHeavy ? 460 : 280;
      const kbX   = dist > 0 ? (dx / dist) * kbStr : 0;
      const kbY   = dist > 0 ? (dy / dist) * kbStr : 0;
      enemy.takeDamage(info.damage, kbX, kbY);
      this._showDamageNumber(enemy.sprite.x, enemy.sprite.y - 20, info.damage, info.isHeavy);
    });

    if (hitCount > 0) {
      this._hitStop(info.isHeavy ? 75 : 38);
    }
  }

  _hitStop(duration) {
    if (this._hitStopActive) return;
    this._hitStopActive = true;
    this.enemies.forEach(e => {
      if (e.isAlive) e.sprite.body.setVelocity(0, 0);
    });
    this.time.delayedCall(duration, () => {
      this._hitStopActive = false;
    });
  }

  // ════════════════════════════════════════════════════
  //  레벨업 알림 (비차단 배너)
  // ════════════════════════════════════════════════════

  _onLevelUp() {
    this.player.applyAutoStat();
    this.player.skillPoints++;

    const { width, height } = this.scale;
    const cx = width / 2;
    const pts = this.player.skillPoints;

    const bg = this.add.rectangle(cx, height / 2 - 100, 520, 72, 0x060a10, 0.94)
      .setScrollFactor(0).setDepth(220)
      .setStrokeStyle(1, 0xffd700, 0.8);

    const t1 = this.add.text(cx, height / 2 - 113, `⚡  LEVEL UP!  Lv.${this.player.level}`, {
      fontSize: '22px', fontFamily: 'serif',
      color: '#ffd700', stroke: '#000', strokeThickness: 4,
    }).setScrollFactor(0).setDepth(221).setOrigin(0.5);

    const t2 = this.add.text(cx, height / 2 - 88, `HP/ATK/SPD 상승  ▸  스킬 포인트 +1 (보유: ${pts}개)  ·  [T] 스킬 트리`, {
      fontSize: '11px', fontFamily: 'monospace',
      color: '#88ccff', stroke: '#000', strokeThickness: 2,
    }).setScrollFactor(0).setDepth(221).setOrigin(0.5);

    this.tweens.add({
      targets: [bg, t1, t2], alpha: 0,
      delay: 2500, duration: 500,
      onComplete: () => { bg.destroy(); t1.destroy(); t2.destroy(); },
    });
  }

  // ════════════════════════════════════════════════════
  //  스킬 트리
  // ════════════════════════════════════════════════════

  _toggleSkillTree() {
    if (this._statPanelOpen) this._closeStatPanel();
    if (this._skillTreeOpen) { this._closeSkillTree(); return; }
    this._openSkillTree();
  }

  _openSkillTree() {
    this._skillTreeOpen  = true;
    this._skillTreeObjs  = [];
    this._assignPanelObjs= [];
    const add = (o) => { this._skillTreeObjs.push(o); return o; };

    const cx = this.scale.width / 2;

    // ── 배경 패널 ─────────────────────────────────────────────
    add(this.add.rectangle(cx, 308, 700, 520, 0x050810, 0.97)
      .setScrollFactor(0).setDepth(230)
      .setStrokeStyle(1, 0x4466aa, 0.85));

    // ── 제목 ─────────────────────────────────────────────────
    add(this.add.text(cx, 56, '스  킬  트  리', {
      fontSize: '18px', fontFamily: 'serif',
      color: '#c8a96e', stroke: '#000', strokeThickness: 3,
    }).setScrollFactor(0).setDepth(231).setOrigin(0.5));

    // ── 스킬 포인트 표시 ──────────────────────────────────────
    const pts = this.player.skillPoints;
    const spColor = pts > 0 ? '#ffd700' : '#556677';
    this._skillTreeSpText = add(this.add.text(cx + 270, 56,
      pts > 0 ? `✦ SP  ${pts}` : `SP  ${pts}`, {
        fontSize: '13px', fontFamily: 'monospace',
        color: spColor, stroke: '#000', strokeThickness: 2,
      }).setScrollFactor(0).setDepth(231).setOrigin(0.5));

    // ── 닫기 힌트 ─────────────────────────────────────────────
    add(this.add.text(cx - 310, 56, '[T] / [ESC]  닫기', {
      fontSize: '9px', fontFamily: 'monospace', color: '#445566',
    }).setScrollFactor(0).setDepth(231).setOrigin(0, 0.5));

    // ── 구분선 ────────────────────────────────────────────────
    add(this.add.graphics().setScrollFactor(0).setDepth(231)
      .lineStyle(1, 0x334466, 0.6).lineBetween(cx - 330, 68, cx + 330, 68));

    // ── 브랜치 헤더 ───────────────────────────────────────────
    const bCols  = [240, 480, 720];
    const bNames = ['⚔ 공격 계열', '🛡 방어 계열', '🏃 기동 계열'];
    const bColors= ['#ff9966', '#66ccff', '#88ff88'];
    bNames.forEach((name, i) => {
      add(this.add.text(bCols[i], 82, name, {
        fontSize: '12px', fontFamily: 'serif',
        color: bColors[i], stroke: '#000', strokeThickness: 2,
      }).setScrollFactor(0).setDepth(231).setOrigin(0.5));
    });

    // ── 연결선 ────────────────────────────────────────────────
    const lg = add(this.add.graphics().setScrollFactor(0).setDepth(231));
    this._drawSkillTreeLines(lg);

    // ── 스킬 노드 ─────────────────────────────────────────────
    // Attack branch
    this._drawSkillNode(add, 'blade_rush',   240, 138);
    this._drawSkillNode(add, 'executioner',  185, 258);
    this._drawSkillNode(add, 'combo_master', 295, 258);
    this._drawSkillNode(add, 'berserk',      185, 388);
    this._drawSkillNode(add, 'storm_slash',  295, 388);
    // Defense branch
    this._drawSkillNode(add, 'iron_skin', 480, 138);
    this._drawSkillNode(add, 'vampiric',  425, 258);
    this._drawSkillNode(add, 'heal',      535, 258);
    // Mobility branch
    this._drawSkillNode(add, 'phantom', 720, 138);
    this._drawSkillNode(add, 'dash',    720, 258);

    // ── 안내 텍스트 ───────────────────────────────────────────
    add(this.add.text(cx, 466,
      '클릭으로 스킬 해금  ·  액티브 스킬 클릭 → 슬롯 배정 (1/2/3)', {
        fontSize: '9px', fontFamily: 'monospace', color: '#445566',
      }).setScrollFactor(0).setDepth(231).setOrigin(0.5));
  }

  _drawSkillTreeLines(g) {
    const p = this.player;
    const owned = (id) => p.skills.includes(id);

    // 노드 크기: nw=114, nh=60 → tier1 bottom=168, tier2 top=228, tier2 bottom=288, tier3 top=358
    const line = (id, x1, y1, x2, y2) => {
      g.lineStyle(2, owned(id) ? 0x44ff88 : 0x2a2a48, owned(id) ? 0.8 : 0.6);
      g.lineBetween(x1, y1, x2, y2);
    };

    // ── 공격 ──────────────────────────
    line('blade_rush',   240, 168, 240, 195);   // tier1 → junction
    line('blade_rush',   240, 195, 185, 195);   // horizontal to executioner
    line('blade_rush',   185, 195, 185, 228);   // → executioner top
    line('blade_rush',   240, 195, 295, 195);   // horizontal to combo_master
    line('blade_rush',   295, 195, 295, 228);   // → combo_master top
    line('executioner',  185, 288, 185, 358);   // → berserk
    line('combo_master', 295, 288, 295, 358);   // → storm_slash

    // ── 방어 ──────────────────────────
    line('iron_skin', 480, 168, 480, 195);
    line('iron_skin', 480, 195, 425, 195);
    line('iron_skin', 425, 195, 425, 228);
    line('iron_skin', 480, 195, 535, 195);
    line('iron_skin', 535, 195, 535, 228);

    // ── 기동 ──────────────────────────
    line('phantom', 720, 168, 720, 228);
  }

  _drawSkillNode(add, id, nx, ny) {
    const p   = this.player;
    const sk  = SKILL_DATA[id];
    const owned    = p.skills.includes(id);
    const reqMet   = sk.requires.every(r => p.skills.includes(r));
    const canUnlock= !owned && reqMet && p.skillPoints > 0;
    const nw = 114, nh = 60;

    let fillC, strokeC, strokeA;
    if (owned) {
      fillC = 0x0a2015; strokeC = 0x44ff88; strokeA = 1.0;
    } else if (canUnlock) {
      fillC = 0x1c1a06; strokeC = 0xffcc33; strokeA = 1.0;
    } else if (reqMet) {
      // SP 없이 요건 충족: 보통 밝기로 표시
      fillC = 0x0e0e1e; strokeC = 0x4455aa; strokeA = 0.85;
    } else {
      // 잠금: 어둡지만 카드 형태는 보이게
      fillC = 0x0c0c14; strokeC = 0x303050; strokeA = 0.8;
    }

    const rect = add(
      this.add.rectangle(nx, ny, nw, nh, fillC, 0.95)
        .setScrollFactor(0).setDepth(232)
        .setStrokeStyle(1.5, strokeC, strokeA)
    );

    // 아이콘 (왼쪽)
    add(this.add.text(nx - 38, ny, sk.icon, { fontSize: '18px' })
      .setScrollFactor(0).setDepth(233).setOrigin(0.5));

    // 이름 (우측 상단)
    const nameCol = owned     ? '#e8e8e8'
                  : canUnlock ? '#eeeea0'
                  : reqMet    ? '#6677aa'
                  :             '#484868';
    add(this.add.text(nx - 16, ny - 16, sk.name, {
      fontSize: '11px', fontFamily: 'monospace',
      color: nameCol, stroke: '#000', strokeThickness: 2,
    }).setScrollFactor(0).setDepth(233).setOrigin(0, 0.5));

    // 쿨다운 (액티브)
    if (sk.type === 'active') {
      const cdCol = owned     ? '#44aacc'
                  : canUnlock ? '#997744'
                  : reqMet    ? '#334466'
                  :             '#282840';
      add(this.add.text(nx - 16, ny - 2, `CD ${sk.cooldown / 1000}초`, {
        fontSize: '9px', fontFamily: 'monospace', color: cdCol,
      }).setScrollFactor(0).setDepth(233).setOrigin(0, 0.5));
    }

    // 효과 설명 (하단)
    const descCol = owned     ? '#999999'
                  : canUnlock ? '#777755'
                  : reqMet    ? '#445577'
                  :             '#3a3a55';
    add(this.add.text(nx - 16, ny + (sk.type === 'active' ? 12 : 4), sk.desc, {
      fontSize: '8px', fontFamily: 'monospace', color: descCol,
      wordWrap: { width: 86 },
    }).setScrollFactor(0).setDepth(233).setOrigin(0, 0));

    // 슬롯 배지 (보유 액티브)
    if (owned && sk.type === 'active') {
      const slotStr = p.activeSlots
        .map((s, i) => s === id ? `[${i + 1}]` : '')
        .filter(Boolean).join('');
      if (slotStr) {
        add(this.add.text(nx + 50, ny - 24, slotStr, {
          fontSize: '10px', fontFamily: 'monospace',
          color: '#ffd700', stroke: '#000', strokeThickness: 2,
        }).setScrollFactor(0).setDepth(234).setOrigin(0.5));
      }
    }

    // 잠금 아이콘 (요건 미달)
    if (!owned && !reqMet) {
      add(this.add.text(nx + 40, ny - 16, '🔒', { fontSize: '10px' })
        .setScrollFactor(0).setDepth(234).setOrigin(0.5));
    }

    // SP 부족 표시 (reqMet이지만 SP 없음)
    if (reqMet && !owned && p.skillPoints === 0) {
      add(this.add.text(nx - 16, ny + 20, 'SP 필요', {
        fontSize: '8px', fontFamily: 'monospace', color: '#664422',
      }).setScrollFactor(0).setDepth(234).setOrigin(0, 0.5));
    }

    // 클릭 인터랙션
    rect.setInteractive({ useHandCursor: true });
    rect.on('pointerover', () =>
      rect.setFillStyle(owned ? 0x0f3020 : (canUnlock ? 0x252210 : 0x111122)));
    rect.on('pointerout', () => rect.setFillStyle(fillC));

    if (owned && sk.type === 'active') {
      rect.on('pointerdown', () => this._showAssignPanel(id));
    } else if (canUnlock) {
      rect.on('pointerdown', () => {
        p.applySkill(id);
        p.skillPoints--;
        this._closeSkillTree();
        this._openSkillTree();
        if (sk.type === 'active') this._showAssignPanel(id);
      });
    } else if (reqMet && !owned) {
      rect.on('pointerdown', () =>
        this._showFloatingText(p.sprite.x, p.sprite.y - 40, 'SP 부족!', '#ff6644'));
    }

    // 해금 가능 시 펄스
    if (canUnlock) {
      const tw = this.tweens.add({
        targets: rect, alpha: 0.6, duration: 650, yoyo: true, repeat: -1,
      });
      add({ destroy: () => tw.stop() });
    }
  }

  _showAssignPanel(id) {
    // 이전 배정 패널 제거
    if (this._assignPanelObjs?.length) {
      this._assignPanelObjs.forEach(o => { try { o?.destroy?.(); } catch(e) {} });
    }
    this._assignPanelObjs = [];

    const sk = SKILL_DATA[id];
    const p  = this.player;
    const cx = this.scale.width / 2;
    const objs = [];
    const add  = (o) => { objs.push(o); this._skillTreeObjs.push(o); return o; };
    this._assignPanelObjs = objs;

    // 배경 스트립
    add(this.add.rectangle(cx, 496, 650, 56, 0x08101a, 0.97)
      .setScrollFactor(0).setDepth(234)
      .setStrokeStyle(1, 0x4488cc, 0.8));

    add(this.add.text(cx - 295, 488,
      `${sk.icon} ${sk.name}  →  슬롯 배정:`, {
        fontSize: '12px', fontFamily: 'monospace',
        color: '#aaddff', stroke: '#000', strokeThickness: 2,
      }).setScrollFactor(0).setDepth(235).setOrigin(0, 0.5));

    [0, 1, 2].forEach(i => {
      const curId  = p.activeSlots[i];
      const cur    = curId ? SKILL_DATA[curId] : null;
      const label  = cur ? `${cur.icon} ${cur.name}` : '비어있음';
      const isThis = curId === id;

      const btn = add(
        this.add.text(cx - 90 + i * 120, 506, `[${i + 1}] ${label}`, {
          fontSize: '11px', fontFamily: 'monospace',
          color: isThis ? '#ffd700' : '#8899bb',
          stroke: '#000', strokeThickness: 2,
        }).setScrollFactor(0).setDepth(235).setOrigin(0.5)
          .setInteractive({ useHandCursor: true })
      );
      btn.on('pointerover', () => btn.setColor('#ffffff'));
      btn.on('pointerout',  () => btn.setColor(p.activeSlots[i] === id ? '#ffd700' : '#8899bb'));
      btn.on('pointerdown', () => {
        p.assignToSlot(id, i);
        this._closeSkillTree();  // 배정 완료 → 트리 닫기 (재열기 X)
      });
    });

    // 1/2/3 키보드 배정 → 배정 후 트리 닫기
    const k1 = () => { if (this._skillTreeOpen) { p.assignToSlot(id, 0); this._closeSkillTree(); } };
    const k2 = () => { if (this._skillTreeOpen) { p.assignToSlot(id, 1); this._closeSkillTree(); } };
    const k3 = () => { if (this._skillTreeOpen) { p.assignToSlot(id, 2); this._closeSkillTree(); } };
    this.input.keyboard.once('keydown-1', k1);
    this.input.keyboard.once('keydown-2', k2);
    this.input.keyboard.once('keydown-3', k3);
    objs.push({ destroy: () => {
      this.input.keyboard.off('keydown-1', k1);
      this.input.keyboard.off('keydown-2', k2);
      this.input.keyboard.off('keydown-3', k3);
    }});
  }

  _closeSkillTree() {
    this._skillTreeObjs.forEach(o => { try { if (o?.destroy) o.destroy(); } catch(e) {} });
    this._skillTreeObjs   = [];
    this._assignPanelObjs = [];
    this._skillTreeOpen   = false;
  }

  // ════════════════════════════════════════════════════
  //  이펙트
  // ════════════════════════════════════════════════════

  _showDamageNumber(x, y, damage, isCrit) {
    const text = this.add.text(x, y, isCrit ? `${damage}!!` : `${damage}`, {
      fontSize: isCrit ? '20px' : '14px', fontFamily: 'monospace',
      color: isCrit ? '#ffd700' : '#ffffff',
      stroke: '#000000', strokeThickness: 4,
    }).setDepth(30).setOrigin(0.5);

    this.tweens.add({
      targets: text, y: y - 50, alpha: 0,
      duration: isCrit ? 900 : 650, ease: 'Power2Out',
      onComplete: () => text.destroy(),
    });
  }

  _showHealNumber(x, y, amount) {
    const text = this.add.text(x, y, `+${amount}`, {
      fontSize: '16px', fontFamily: 'monospace',
      color: '#44ff88', stroke: '#003311', strokeThickness: 3,
    }).setDepth(30).setOrigin(0.5);

    this.tweens.add({
      targets: text, y: y - 45, alpha: 0,
      duration: 850, ease: 'Power2Out',
      onComplete: () => text.destroy(),
    });
  }

  _flashHitOverlay() {
    this.registry.set('wasHit', true);
  }

  // ════════════════════════════════════════════════════
  //  HUD
  // ════════════════════════════════════════════════════

  _createHUD() {
    // UIScene이 GameScene.player를 직접 참조
    // → registry에는 이벤트 신호 + 미니맵 맵 데이터만 등록
    this.registry.set('wasHit',            false);
    this.registry.set('slotCooldownFlash', -1);
    this.registry.set('mmRooms',           this.dungeon.rooms);
    this.registry.set('mmVisited',         this._visitedRooms);
    this.registry.set('mmBossRoom',        this.bossRoom);

    this.scene.launch('UIScene');
    this.events.once('shutdown', () => {
      this.scene.stop('UIScene');
    });
  }

  // _updateHUD() 제거 — UIScene이 GameScene.player 직접 참조로 대체됨
  // (매 프레임 17+ registry.set() 호출 → 0, 배열 복사 3개 → 0)

  // ════════════════════════════════════════════════════
  //  액티브 스킬 실행
  // ════════════════════════════════════════════════════

  _flashSlotCooldown(slotIndex) {
    // UIScene에 쿨다운 플래시 신호 전달
    this.registry.set('slotCooldownFlash', slotIndex);
    this.time.delayedCall(200, () => this.registry.set('slotCooldownFlash', -1));
  }

  _executeActiveSkill(id) {
    const p = this.player;

    if (id === 'storm_slash') {
      // 주변 130px 전방향 공격
      const info = {
        x: p.sprite.x, y: p.sprite.y,
        facing: { x: 1, y: 0 },
        range: 130, angle: 360,
        damage: Math.round(Phaser.Math.Between(p.minDamage, p.maxDamage) * 1.8 * p.damageMult),
        isHeavy: true, combo: 0,
      };
      this._resolveAttack(info);
      // 시각 효과
      const burst = this.add.circle(p.sprite.x, p.sprite.y, 20, 0x88ccff, 0.7).setDepth(8);
      this.tweens.add({
        targets: burst, scaleX: 8, scaleY: 8, alpha: 0,
        duration: 400, ease: 'Power2Out',
        onComplete: () => burst.destroy(),
      });

    } else if (id === 'berserk') {
      p.damageMult   = 2;
      p.berserkTimer = 5000;
      this._showFloatingText(p.sprite.x, p.sprite.y - 30, '광전사!', '#ff4400');

    } else if (id === 'dash') {
      const dashDist = 160;
      const body     = p.sprite.body;
      const vx = body.velocity.x, vy = body.velocity.y;
      const speed = Math.sqrt(vx * vx + vy * vy);
      let dx = p.facing.x, dy = p.facing.y;
      if (speed > 10) { dx = vx / speed; dy = vy / speed; }

      // 벽 충돌 전까지만 이동 (8px 스텝으로 경로 검사)
      const step = 8;
      const steps = Math.floor(dashDist / step);
      let safeX = p.sprite.x, safeY = p.sprite.y;
      for (let s = 1; s <= steps; s++) {
        const cx = p.sprite.x + dx * step * s;
        const cy = p.sprite.y + dy * step * s;
        const tx = Math.floor(cx / TILE);
        const ty = Math.floor(cy / TILE);
        if (!this.dungeon.isFloor(tx, ty)) break;
        safeX = cx; safeY = cy;
      }
      const actualDist = Math.hypot(safeX - p.sprite.x, safeY - p.sprite.y);

      const ghostX = p.sprite.x, ghostY = p.sprite.y;
      p.sprite.body.reset(safeX, safeY);
      p.iframes = Math.max(p.iframes, 350); // 무적 강화

      // 잔상 3개 (시작→중간→끝)
      [0.25, 0.55, 0.85].forEach((t, i) => {
        const g = this.add.rectangle(
          ghostX + dx * actualDist * t,
          ghostY + dy * actualDist * t,
          20, 24, 0xffe8a0, 0.55 - i * 0.15
        ).setDepth(3);
        this.tweens.add({
          targets: g, alpha: 0, duration: 220,
          onComplete: () => g.destroy(),
        });
      });

      this._showFloatingText(ghostX, ghostY - 28, '대시!', '#ffe066');

    } else if (id === 'heal') {
      const healAmt = 40;
      p.hp = Math.min(p.maxHp, p.hp + healAmt);
      this._showHealNumber(p.sprite.x, p.sprite.y - 20, healAmt);
    }
  }

  _showFloatingText(x, y, text, color = '#ffffff') {
    const t = this.add.text(x, y, text, {
      fontSize: '18px', fontFamily: 'serif',
      color, stroke: '#000', strokeThickness: 3,
    }).setDepth(30).setOrigin(0.5);
    this.tweens.add({
      targets: t, y: y - 40, alpha: 0,
      duration: 1200, ease: 'Power2Out',
      onComplete: () => t.destroy(),
    });
  }

  // ════════════════════════════════════════════════════
  //  스탯창 (C키)
  // ════════════════════════════════════════════════════

  _toggleStatPanel() {
    if (this._skillTreeOpen) this._closeSkillTree();
    if (this._statPanelOpen) { this._closeStatPanel(); return; }
    this._openStatPanel();
  }

  _openStatPanel() {
    this._statPanelOpen = true;
    const { width, height } = this.scale;
    const p  = this.player;
    const cx = width / 2;
    const add = (o) => { this._statPanelObjs.push(o); return o; };

    // 스킬 수에 따라 패널 높이 동적 결정
    const skillRows = Math.max(1, Math.ceil(p.skills.length / 2));
    const panelH    = Math.min(height - 80, 290 + skillRows * 26 + 30);
    // 패널이 HUD (하단 64px) 위에 오도록 cy 조정
    const cy = Math.min(height / 2, height - 70 - panelH / 2);

    // 배경
    add(this.add.rectangle(cx, cy, 360, panelH, 0x0a0a18, 0.95)
      .setScrollFactor(0).setDepth(230));
    add(this.add.rectangle(cx, cy, 360, panelH, 0x334466, 0)
      .setScrollFactor(0).setDepth(230).setStrokeStyle(1, 0x4466aa, 0.8));

    // 패널 상단 기준 좌표
    const topY = cy - panelH / 2;

    // 타이틀
    add(this.add.text(cx, topY + 22, '── 스탯 ──', {
      fontSize: '16px', fontFamily: 'serif', color: '#c8a96e',
      stroke: '#000', strokeThickness: 2,
    }).setScrollFactor(0).setDepth(231).setOrigin(0.5));

    add(this.add.text(cx - 80, topY + 40, '[C] 닫기  |  [ESC] 닫기', {
      fontSize: '9px', fontFamily: 'monospace', color: '#445566',
    }).setScrollFactor(0).setDepth(231));

    // 스탯 목록
    const stats = [
      ['레벨',      `${p.level}`],
      ['HP',        `${p.hp} / ${p.maxHp}`],
      ['공격력',    `${p.minDamage} ~ ${p.maxDamage}`],
      ['이동속도',  `${p.speed}`],
      ['무적시간',  `${p.iframesDuration}ms`],
      ['피해감소',  `${Math.round(p.dmgReduction * 100)}%`],
      ['쿨다운',    `${p.attackCooldownMax}ms`],
    ];

    stats.forEach(([label, val], i) => {
      const y = topY + 62 + i * 26;
      add(this.add.text(cx - 130, y, label, {
        fontSize: '13px', fontFamily: 'monospace', color: '#889aaa',
      }).setScrollFactor(0).setDepth(231));
      add(this.add.text(cx + 130, y, val, {
        fontSize: '13px', fontFamily: 'monospace', color: '#e8e8e8',
      }).setScrollFactor(0).setDepth(231).setOrigin(1, 0));
    });

    // 구분선 (stats 7개 × 26px = 182px → topY + 62 + 182 = topY + 244)
    const divY = topY + 248;
    add(this.add.rectangle(cx, divY, 300, 1, 0x334466)
      .setScrollFactor(0).setDepth(231));

    // 보유 스킬 목록
    const skillHeaderY = divY + 16;
    add(this.add.text(cx, skillHeaderY, '── 보유 스킬 ──', {
      fontSize: '13px', fontFamily: 'serif', color: '#c8a96e',
      stroke: '#000', strokeThickness: 2,
    }).setScrollFactor(0).setDepth(231).setOrigin(0.5));

    const skillStartY = skillHeaderY + 22;

    if (p.skills.length === 0) {
      add(this.add.text(cx, skillStartY + 10, '(없음)  —  [T] 스킬 트리에서 해금', {
        fontSize: '11px', fontFamily: 'monospace', color: '#445566',
      }).setScrollFactor(0).setDepth(231).setOrigin(0.5));
    } else {
      p.skills.forEach((id, i) => {
        const sk       = SKILL_DATA[id];
        const col      = i % 2, row = Math.floor(i / 2);
        const sx       = cx - 80 + col * 160;
        const sy       = skillStartY + row * 26;
        const isActive = sk.type === 'active';
        const slotStr  = isActive
          ? p.activeSlots.map((s, si) => s === id ? `[${si+1}]` : '').filter(Boolean).join('') || ''
          : '';
        add(this.add.text(sx, sy,
          `${sk.icon} ${sk.name}${slotStr ? ' ' + slotStr : ''}`, {
            fontSize: '12px', fontFamily: 'monospace',
            color: isActive ? (slotStr ? '#ffd700' : '#aaddff') : '#cccccc',
            stroke: '#000', strokeThickness: 2,
          }).setScrollFactor(0).setDepth(231).setOrigin(0.5));
      });

      // 스킬 포인트 안내 (마지막 스킬 아래)
      const spHintY = skillStartY + skillRows * 26 + 8;
      if (p.skillPoints > 0) {
        add(this.add.text(cx, spHintY,
          `✦ 스킬 포인트 ${p.skillPoints}개  [T] 스킬 트리에서 사용`, {
            fontSize: '10px', fontFamily: 'monospace', color: '#ffd700',
          }).setScrollFactor(0).setDepth(231).setOrigin(0.5));
      } else {
        add(this.add.text(cx, spHintY, '[T] 스킬 트리  ·  [C] 닫기', {
          fontSize: '9px', fontFamily: 'monospace', color: '#445566',
        }).setScrollFactor(0).setDepth(231).setOrigin(0.5));
      }
    }
  }

  _closeStatPanel() {
    this._statPanelObjs.forEach(o => { if (o?.destroy) o.destroy(); });
    this._statPanelObjs = [];
    this._statPanelOpen = false;
  }

}
