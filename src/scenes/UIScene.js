import { TILE } from '../systems/DungeonGenerator.js';
import { SKILL_DATA } from '../data/SkillData.js';

const MAP_W = 80;
const MAP_H = 80;

// ── GameScene과 별도로 실행되는 HUD 전용 씬 ──────────────────────
// zoom=1 고정 카메라 → setScrollFactor 없이 정확한 화면 좌표 배치
export default class UIScene extends Phaser.Scene {
  constructor() {
    super({ key: 'UIScene' });
  }

  create() {
    const { width, height } = this.scale;

    // ── 오브 파라미터 ─────────────────────────────────────────
    const R   = 38;
    const OY  = height - 46;
    const OLX = 56;
    const ORX = width - 56;
    this._orb = { R, OY, OLX, ORX };

    // ── 하단 중앙 패널 ────────────────────────────────────────
    const panelCX = width / 2;
    const panelW  = ORX - R - (OLX + R) - 12;
    this.add.rectangle(panelCX, height - 32, panelW, 64, 0x0c0c14, 0.88).setDepth(100);
    const pg = this.add.graphics().setDepth(101);
    pg.lineStyle(1, 0x2a2a3c, 0.8);
    pg.strokeRect(OLX + R + 6, height - 64, panelW, 64);

    // ── HP 오브 (왼쪽) ────────────────────────────────────────
    this._hpOrbBg   = this.add.graphics().setDepth(102);
    this._hpOrbFill = this.add.graphics().setDepth(103);
    this._hpOrbTop  = this.add.graphics().setDepth(104);
    this._drawOrbFrame(this._hpOrbBg, OLX, OY, R, 0x150505, 0x661111);
    this._drawOrbShine(this._hpOrbTop, OLX, OY, R);

    this.add.text(OLX, OY - R - 6, 'HP', {
      fontSize: '10px', fontFamily: 'monospace',
      color: '#cc3333', stroke: '#000', strokeThickness: 2,
    }).setDepth(105).setOrigin(0.5);

    this.hudHpVal = this.add.text(OLX, OY - 8, '', {
      fontSize: '14px', fontFamily: 'monospace',
      color: '#ffbbbb', stroke: '#000', strokeThickness: 3,
    }).setDepth(106).setOrigin(0.5);

    this.hudHpMax = this.add.text(OLX, OY + 10, '', {
      fontSize: '10px', fontFamily: 'monospace',
      color: '#886666', stroke: '#000', strokeThickness: 2,
    }).setDepth(106).setOrigin(0.5);

    // ── XP 오브 (오른쪽) ─────────────────────────────────────
    this._xpOrbBg   = this.add.graphics().setDepth(102);
    this._xpOrbFill = this.add.graphics().setDepth(103);
    this._xpOrbTop  = this.add.graphics().setDepth(104);
    this._drawOrbFrame(this._xpOrbBg, ORX, OY, R, 0x050515, 0x112266);
    this._drawOrbShine(this._xpOrbTop, ORX, OY, R);

    this.add.text(ORX, OY - R - 6, 'EXP', {
      fontSize: '10px', fontFamily: 'monospace',
      color: '#3366cc', stroke: '#000', strokeThickness: 2,
    }).setDepth(105).setOrigin(0.5);

    this.hudLvVal = this.add.text(ORX, OY - 8, '', {
      fontSize: '14px', fontFamily: 'monospace',
      color: '#aaccff', stroke: '#000', strokeThickness: 3,
    }).setDepth(106).setOrigin(0.5);

    this.hudXpText = this.add.text(ORX, OY + 10, '', {
      fontSize: '10px', fontFamily: 'monospace',
      color: '#557799', stroke: '#000', strokeThickness: 2,
    }).setDepth(106).setOrigin(0.5);

    // ── 좌측 스탯 구역 텍스트 (x≈210, 구분선 x=310 왼쪽) ────────────
    const statsX = 210;
    const ms = (c) => ({ fontSize: '12px', fontFamily: 'monospace', color: c, stroke: '#000', strokeThickness: 2 });
    this.hudFloor = this.add.text(statsX, height - 57, '', ms('#777777')).setDepth(102).setOrigin(0.5);
    this.hudAtk   = this.add.text(statsX, height - 41, '', ms('#ccaa66')).setDepth(102).setOrigin(0.5);
    this.hudCombo = this.add.text(statsX, height - 25, '', ms('#e8c87a')).setDepth(102).setOrigin(0.5);

    this.add.text(panelCX, height - 9, 'WASD:이동  클릭/SPACE:공격  T:스킬트리  C:스탯  1·2·3:스킬', {
      fontSize: '8px', fontFamily: 'monospace', color: '#363636',
    }).setDepth(102).setOrigin(0.5);

    // ── 3-슬롯 액티브 스킬 HUD ───────────────────────────────
    // 중앙 패널(x 100~860) 을 stats 구역(왼쪽)과 슬롯 구역(가운데·오른쪽)으로 분할
    // stats: 중심 x=210 / 슬롯1: 380 / 슬롯2: 525 / 슬롯3: 670

    // 구분선 (stats ↔ 슬롯)
    this.add.graphics().setDepth(101)
      .lineStyle(1, 0x2a2a3c, 0.65)
      .lineBetween(310, height - 62, 310, height);

    const slotCX = [385, 525, 670];
    const barW   = 88;
    const barY   = height - 33;

    // 슬롯 구분선
    this.add.graphics().setDepth(101)
      .lineStyle(1, 0x222230, 0.5)
      .lineBetween(456, height - 62, 456, height)
      .lineBetween(600, height - 62, 600, height);

    // 슬롯 정적 요소 (배경 바, 키 레이블)
    slotCX.forEach((sx, i) => {
      // 키 레이블
      this.add.text(sx - 40, height - 50, `[${i + 1}]`, {
        fontSize: '10px', fontFamily: 'monospace',
        color: '#334466', stroke: '#000', strokeThickness: 2,
      }).setDepth(102).setOrigin(0.5);

      // 바 배경
      this.add.graphics().setDepth(102)
        .fillStyle(0x0e0e1a, 0.9)
        .fillRect(sx - barW / 2, barY - 4, barW, 7)
        .lineStyle(1, 0x2a2a3c, 0.8)
        .strokeRect(sx - barW / 2, barY - 4, barW, 7);
    });

    // 동적 텍스트 / 그래픽 (매 프레임 갱신)
    this._slotNameTexts = slotCX.map(sx =>
      this.add.text(sx + 2, height - 50, '', {
        fontSize: '12px', fontFamily: 'monospace',
        color: '#ccccff', stroke: '#000', strokeThickness: 2,
      }).setDepth(103).setOrigin(0.5)
    );
    this._slotBarFills = slotCX.map(() => this.add.graphics().setDepth(103));
    this._slotCdTexts  = slotCX.map(sx =>
      this.add.text(sx, barY + 9, '', {
        fontSize: '9px', fontFamily: 'monospace',
        color: '#556677', stroke: '#000', strokeThickness: 2,
      }).setDepth(103).setOrigin(0.5)
    );

    this._slotCX  = slotCX;
    this._slotBarW= barW;
    this._slotBarY= barY;

    // 광전사 발동 중 표시
    this.hudBerserkLabel = this.add.text(panelCX, height - 18, '', {
      fontSize: '10px', fontFamily: 'monospace',
      color: '#ff6633', stroke: '#000', strokeThickness: 2,
    }).setDepth(103).setOrigin(0.5);

    // ── 좌상단: 레벨 · 경험치 ────────────────────────────────
    this.hudLevel = this.add.text(12, 12, '', {
      fontSize: '11px', fontFamily: 'monospace',
      color: '#aaccff', stroke: '#000', strokeThickness: 2,
    }).setDepth(100);

    // ── 피격 / 저체력 오버레이 ────────────────────────────────
    this.hitOverlay = this.add.rectangle(width / 2, height / 2, width, height, 0xcc1111)
      .setDepth(199).setAlpha(0);
    this.lowHpOverlay = this.add.rectangle(width / 2, height / 2, width, height, 0x880000)
      .setDepth(198).setAlpha(0);
    this._hitOverlayTween = null;

    // ── 미니맵 ────────────────────────────────────────────────
    this._createMiniMap();
  }

  update() {
    // GameScene을 직접 참조해 registry 배열 복사 제거 (GC 압박 감소)
    if (!this._gameScene) {
      this._gameScene = this.scene.get('GameScene');
    }
    const gs = this._gameScene;
    if (!gs?.scene?.isActive() || !gs.player) return;
    this._updateHUD(gs);
    this._updateMiniMap(gs);
  }

  // ════════════════════════════════════════════════════
  //  미니맵
  // ════════════════════════════════════════════════════

  _createMiniMap() {
    const mmW = 105, mmH = 105;
    const mmX = this.scale.width - mmW - 10;
    const mmY = 10;

    this.add.rectangle(
      mmX + mmW / 2, mmY + mmH / 2, mmW + 6, mmH + 6, 0x000000, 0.7
    ).setDepth(150);

    // 방(정적) / 플레이어 도트(동적) 레이어 분리
    this.mmRoomGfx = this.add.graphics().setDepth(151); // 방 변경시만 재그리기
    this.mmDotGfx  = this.add.graphics().setDepth(152); // 매 프레임 플레이어 도트만
    this._mmX  = mmX;
    this._mmY  = mmY;
    this._mmSX = mmW / (MAP_W * TILE);
    this._mmSY = mmH / (MAP_H * TILE);
    this._mmVisitedCount = 0; // 방문 수 캐시
  }

  _updateMiniMap(gs) {
    const reg     = this.registry;
    const rooms   = reg.get('mmRooms');
    const visited = reg.get('mmVisited');
    const bossRm  = reg.get('mmBossRoom');
    // 플레이어 위치: registry 대신 GameScene.player 직접 참조
    const px      = gs.player.sprite.x;
    const py      = gs.player.sprite.y;
    if (!rooms || !visited) return;

    const sx = this._mmSX, sy = this._mmSY;
    const ox = this._mmX,  oy = this._mmY;

    // 방 레이어: 새 방이 공개될 때만 전체 재그리기
    if (visited.size !== this._mmVisitedCount) {
      this._mmVisitedCount = visited.size;
      const g = this.mmRoomGfx;
      g.clear();
      rooms.forEach((room, idx) => {
        const x = ox + room.x * TILE * sx;
        const y = oy + room.y * TILE * sy;
        const w = Math.max(3, room.w * TILE * sx);
        const h = Math.max(3, room.h * TILE * sy);

        if (!visited.has(idx)) {
          g.lineStyle(1, 0x444455, 0.55);
          g.strokeRect(x, y, w, h);
        } else if (room === bossRm) {
          g.fillStyle(0x771122, 0.95);
          g.fillRect(x, y, w, h);
        } else {
          g.fillStyle(0x3a3a5a, 0.92);
          g.fillRect(x, y, w, h);
        }
      });
    }

    // 플레이어 도트: 매 프레임 3번 draw call만 (clear + fillStyle + fillCircle)
    const dg = this.mmDotGfx;
    dg.clear();
    dg.fillStyle(0xffffff, 1);
    dg.fillCircle(ox + px * sx, oy + py * sy, 2.5);
  }

  // ════════════════════════════════════════════════════
  //  HUD 갱신 (레지스트리에서 읽기)
  // ════════════════════════════════════════════════════

  // gs = GameScene 직접 참조 — registry 배열 복사 없이 player 데이터 직접 읽기
  _updateHUD(gs) {
    const p      = gs.player;
    const reg    = this.registry;

    const hp     = p.hp;
    const maxHp  = p.maxHp;
    const xp     = p.xp;
    const xpNext = p.xpToNext;
    const level  = p.level;
    const minDmg = p.minDamage;
    const maxDmg = p.maxDamage;
    const combo  = p.comboCount;
    const cTimer = p.comboTimer;
    const floor  = gs.floorNumber;

    const { R, OY, OLX, ORX } = this._orb;

    // ── HP 오브 갱신 ─────────────────────────────────────────
    const hpRatio = maxHp > 0 ? hp / maxHp : 0;
    const hpColor = hpRatio > 0.3 ? 0xcc1111 : 0xff4400;
    this._updateOrbFill(this._hpOrbFill, OLX, OY, R, hpRatio, hpColor);
    this.hudHpVal.setText(`${hp}`);
    this.hudHpMax.setText(`/ ${maxHp}`);

    // ── XP 오브 갱신 ─────────────────────────────────────────
    const xpRatio = xpNext > 0 ? xp / xpNext : 1;
    this._updateOrbFill(this._xpOrbFill, ORX, OY, R, xpRatio, 0x2255cc);
    this.hudLvVal.setText(`Lv.${level}`);
    this.hudXpText.setText(`${xp} / ${xpNext}`);

    // ── 좌측 스탯 구역 ────────────────────────────────────────
    this.hudFloor.setText(`${floor}층`);
    this.hudAtk.setText(`ATK ${minDmg}~${maxDmg}`);
    const labels = ['', '1타', '2타', '강타!!!'];
    this.hudCombo.setText(
      combo > 0 && cTimer > 0 ? `콤보: ${labels[combo]}` : ''
    );

    // ── 좌상단: 레벨 · 경험치 ─────────────────────────────────
    this.hudLevel.setText(`Lv.${level}  EXP ${xp} / ${xpNext}`);

    // ── 피격 오버레이 (registry 이벤트 신호만 유지) ────────────
    if (reg.get('wasHit')) {
      reg.set('wasHit', false);
      this._flashHitOverlay();
    }

    // ── 저체력 맥박 오버레이 ──────────────────────────────────
    if (hpRatio < 0.3 && hp > 0) {
      this.lowHpOverlay.setAlpha((Math.sin(Date.now() / 300) * 0.5 + 0.5) * 0.18);
    } else {
      this.lowHpOverlay.setAlpha(0);
    }

    // ── 액티브 스킬 HUD ───────────────────────────────────────
    this._updateActiveSkillHUD(p, reg);
  }

  // player 직접 참조 — activeSlots/slotCooldowns 배열 복사 없음
  _updateActiveSkillHUD(p, reg) {
    const slots  = p.activeSlots;     // 원본 배열 직접 참조 (복사 없음)
    const cds    = p.slotCooldowns;   // 원본 배열 직접 참조 (복사 없음)

    // slotCooldownMaxes: 슬롯 변경 시에만 재계산 (Player._slotsChanged 플래그)
    if (p._slotsChanged) {
      p._slotsChanged = false;
      p._slotCdMaxes  = slots.map(id => id ? (SKILL_DATA[id]?.cooldown ?? 1) : 1);
    }
    const maxCds   = p._slotCdMaxes  ?? [1, 1, 1];
    const berserk  = p.berserkTimer > 0;
    const sp       = p.skillPoints;
    const flashIdx = reg.get('slotCooldownFlash') ?? -1;

    for (let i = 0; i < 3; i++) {
      const id    = slots[i];
      const cd    = cds[i]    ?? 0;
      const maxCd = maxCds[i] ?? 1;
      const ready = cd <= 0;

      const nameText = this._slotNameTexts[i];
      const fillGfx  = this._slotBarFills[i];
      const cdText   = this._slotCdTexts[i];
      const sx       = this._slotCX[i];

      if (!id) {
        nameText.setText('──').setColor('#222233');
        fillGfx.clear();
        cdText.setText('');
        continue;
      }

      const data  = SKILL_DATA[id];
      const ratio = (maxCd > 0 && !ready) ? Math.max(0, 1 - cd / maxCd) : 1;

      const nameCol = (flashIdx === i) ? '#ff4444'
                    : (ready          ? '#aaffcc' : '#667788');
      nameText
        .setText(`${data.icon} ${data.name}`)
        .setColor(nameCol);

      fillGfx.clear();
      const fillW = Math.floor(this._slotBarW * ratio);
      if (fillW > 0) {
        fillGfx
          .fillStyle(ready ? 0x33ddaa : 0x2255bb, 0.9)
          .fillRect(sx - this._slotBarW / 2, this._slotBarY - 4, fillW, 7);
      }

      if (ready) {
        cdText.setText('준비').setColor('#33ffaa');
      } else {
        cdText.setText(`${(cd / 1000).toFixed(1)}s`).setColor('#556677');
      }
    }

    // 광전사 / 스킬 포인트 표시
    if (berserk) {
      this.hudBerserkLabel.setText('⚔ 광전사 발동 중!').setColor('#ff6633');
    } else if (sp > 0) {
      this.hudBerserkLabel.setText(`✦ SP ${sp}  [T]트리`).setColor('#ffd700');
    } else {
      this.hudBerserkLabel.setText('');
    }
  }

  _flashHitOverlay() {
    if (this._hitOverlayTween) this._hitOverlayTween.stop();
    this.hitOverlay.setAlpha(0.42);
    this._hitOverlayTween = this.tweens.add({
      targets: this.hitOverlay, alpha: 0,
      duration: 320, ease: 'Power2Out',
      onComplete: () => { this._hitOverlayTween = null; },
    });
  }

  // ════════════════════════════════════════════════════
  //  오브 헬퍼
  // ════════════════════════════════════════════════════

  _drawOrbFrame(g, cx, cy, r, bgColor, rimColor) {
    g.fillStyle(0x000000, 0.55);
    g.fillCircle(cx + 2, cy + 2, r + 2);
    g.fillStyle(bgColor, 1);
    g.fillCircle(cx, cy, r);
    g.lineStyle(3, rimColor, 1);
    g.strokeCircle(cx, cy, r);
    g.lineStyle(1, rimColor, 0.35);
    g.strokeCircle(cx, cy, r - 5);
  }

  _drawOrbShine(g, cx, cy, r) {
    g.fillStyle(0xffffff, 0.13);
    g.fillEllipse(cx - r * 0.27, cy - r * 0.30, r * 0.72, r * 0.42);
    g.lineStyle(1, 0xffffff, 0.06);
    g.strokeCircle(cx, cy, r - 1);
  }

  // 스캔라인 방식 원형 액체 채우기
  // ratio가 0.5% 이상 변했을 때만 재그리기 (매 프레임 ~70회 fillRect 스킵)
  _updateOrbFill(g, cx, cy, r, ratio, fillColor) {
    const clamp = Math.min(1, Math.max(0, ratio));
    if (g._lastRatio !== undefined &&
        g._lastColor === fillColor &&
        Math.abs(g._lastRatio - clamp) < 0.005) return;
    g._lastRatio = clamp;
    g._lastColor = fillColor;

    g.clear();
    if (clamp <= 0) return;

    const innerR = r - 3;
    const fillH  = innerR * 2 * clamp;
    const topY   = cy + innerR - fillH;

    g.fillStyle(fillColor, 0.88);
    for (let y = Math.ceil(topY); y <= cy + innerR; y++) {
      const dy = y - cy;
      const dx = Math.sqrt(Math.max(0, innerR * innerR - dy * dy));
      if (dx < 1) continue;
      g.fillRect(cx - dx, y, dx * 2, 1);
    }

    // 액체 표면 하이라이트
    if (clamp > 0 && clamp < 1) {
      const wY  = Math.floor(topY);
      const wDy = wY - cy;
      const wDx = Math.sqrt(Math.max(0, innerR * innerR - wDy * wDy));
      if (wDx >= 1) {
        g.fillStyle(0xffffff, 0.22);
        g.fillRect(cx - wDx, wY, wDx * 2, 2);
      }
    }
  }

}

