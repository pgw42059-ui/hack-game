import { SKILL_DATA } from '../data/SkillData.js';

export default class Player {
  constructor(scene, x, y) {
    this.scene = scene;
    this.speed = 150;
    this.hp    = 100;
    this.maxHp = 100;

    // ── 전투 스탯 ─────────────────────────────────────────
    this.minDamage        = 18;
    this.maxDamage        = 32;
    this.attackRange      = 65;
    this.attackCooldown   = 0;
    this.attackCooldownMax= 350;

    // ── 콤보 ─────────────────────────────────────────────
    this.comboCount = 0;
    this.comboTimer = 0;

    // ── 무적 프레임 ───────────────────────────────────────
    this.iframes         = 0;
    this.iframesDuration = 700;

    // ── 경험치 / 레벨 ────────────────────────────────────
    this.xp      = 0;
    this.level   = 1;
    this.xpToNext= 100;

    // ── 스킬 (트리 시스템) ───────────────────────────────
    this.skills       = [];           // 보유 스킬 ID 목록
    this.skillPoints  = 0;            // 미사용 스킬 포인트
    this.activeSlots  = [null, null, null]; // 1·2·3 키 슬롯
    this.slotCooldowns= [0, 0, 0];    // 슬롯별 남은 쿨다운 (ms)
    this.berserkTimer = 0;            // 광전사 지속 (ms)
    this.damageMult   = 1;            // 공격력 배율
    this.dmgReduction = 0;            // 피해 감소율 (0~1)
    this._slotsChanged= true;         // 슬롯 변경 시 slotCooldownMaxes 재계산

    // ── 기타 ─────────────────────────────────────────────
    this.facing = { x: 1, y: 0 };
    this.wasHit = false;

    // ── 스프라이트 ────────────────────────────────────────
    this.sprite = scene.add.rectangle(x, y, 20, 24, 0xc8a96e);
    this.sprite.setDepth(4);
    scene.physics.add.existing(this.sprite);
    this.sprite.body.setSize(14, 18);
    this.sprite.body.setCollideWorldBounds(true);

    this.dirIndicator  = scene.add.graphics().setDepth(5);
    this.attackGraphic = scene.add.graphics().setDepth(5);

    scene.input.on('pointermove', (ptr) => {
      const world = scene.cameras.main.getWorldPoint(ptr.x, ptr.y);
      const dx = world.x - this.sprite.x;
      const dy = world.y - this.sprite.y;
      const len = Math.sqrt(dx * dx + dy * dy);
      if (len > 5) {
        this.facing.x = dx / len;
        this.facing.y = dy / len;
      }
    });
  }

  update(wasd, cursors, delta) {
    this.attackCooldown   = Math.max(0, this.attackCooldown  - delta);
    this.iframes          = Math.max(0, this.iframes         - delta);
    this.comboTimer       = Math.max(0, this.comboTimer      - delta);
    this.berserkTimer     = Math.max(0, this.berserkTimer    - delta);
    for (let i = 0; i < 3; i++) {
      this.slotCooldowns[i] = Math.max(0, this.slotCooldowns[i] - delta);
    }

    if (this.comboTimer <= 0) this.comboCount = 0;

    // 광전사 종료
    if (this.berserkTimer <= 0 && this.damageMult > 1) {
      this.damageMult = 1;
    }

    // 이동
    const body = this.sprite.body;
    const vx = this._axis(wasd.left,  wasd.right, cursors.left,  cursors.right);
    const vy = this._axis(wasd.up,    wasd.down,  cursors.up,    cursors.down);

    if (vx !== 0 && vy !== 0) {
      body.setVelocity(vx * this.speed * 0.707, vy * this.speed * 0.707);
    } else {
      body.setVelocity(vx * this.speed, vy * this.speed);
    }

    // 무적 프레임 깜빡임
    this.sprite.setAlpha(
      this.iframes > 0 && Math.sin(Date.now() / 55) > 0 ? 0.25 : 1
    );

    // 광전사 중: 붉은 색조
    if (this.berserkTimer > 0) {
      this.sprite.setFillStyle(0xff6622);
    } else if (this.iframes <= 0) {
      this.sprite.setFillStyle(0xc8a96e);
    }

    this._drawDirectionIndicator();
  }

  // ── 공격 ─────────────────────────────────────────────────────────

  performAttack() {
    if (this.attackCooldown > 0) return null;

    this.comboCount = this.comboCount >= 3 ? 1 : this.comboCount + 1;
    this.comboTimer = 900;

    const isHeavy = this.comboCount === 3;

    const rolled  = Phaser.Math.Between(this.minDamage, this.maxDamage);
    let damage    = (isHeavy ? rolled * 2 : rolled) * this.damageMult;

    // 콤보 마스터: 3콤보 피해 +60% (×2 → ×2.6)
    if (isHeavy && this.skills.includes('combo_master')) {
      damage = Math.round(damage * 1.3);
    }
    damage = Math.round(damage);

    const range    = isHeavy ? this.attackRange * 1.4 : this.attackRange;
    const arcAngle = isHeavy ? 130 : 85;

    this.attackCooldown = isHeavy
      ? this.attackCooldownMax * 1.5
      : this.attackCooldownMax;

    this._showArc(range, arcAngle, isHeavy);

    return {
      x: this.sprite.x,
      y: this.sprite.y,
      facing: { ...this.facing },
      range,
      angle: arcAngle,
      damage,
      isHeavy,
      combo: this.comboCount,
    };
  }

  // ── 피해 수신 ─────────────────────────────────────────────────────

  takeDamage(amount) {
    if (this.iframes > 0) return false;

    // 강철피부: 피해 감소
    const actual = Math.round(amount * (1 - this.dmgReduction));
    this.hp     = Math.max(0, this.hp - actual);
    this.iframes= this.iframesDuration;
    this.wasHit = true;

    // 흡혈: 피격 시 HP 회복
    if (this.skills.includes('vampiric')) {
      this.hp = Math.min(this.maxHp, this.hp + 4);
    }

    this.scene.cameras.main.shake(180, 0.012);
    if (this.hp <= 0) this._die();
    return true;
  }

  // ── 경험치 ───────────────────────────────────────────────────────

  gainXP(amount) {
    this.xp += amount;
    if (this.xp >= this.xpToNext) {
      this.xp      -= this.xpToNext;
      this.level++;
      this.xpToNext = Math.floor(100 * Math.pow(1.5, this.level - 1));
      return true;
    }
    return false;
  }

  // ── 레벨업: 자동 스탯 상승 ───────────────────────────────────────

  applyAutoStat() {
    this.maxHp     += 10;
    this.hp         = Math.min(this.hp + 10, this.maxHp);
    this.minDamage += 2;
    this.maxDamage += 3;
    this.speed     += 3;
  }

  // ── 스킬 습득 (패시브 즉시 적용, 액티브는 슬롯에 별도 배정) ───────

  applySkill(id) {
    if (this.skills.includes(id)) return;
    this.skills.push(id);

    switch (id) {
      case 'blade_rush':
        this.attackCooldownMax = Math.round(this.attackCooldownMax * 0.80);
        break;
      case 'iron_skin':
        this.dmgReduction = Math.min(0.5, this.dmgReduction + 0.12);
        break;
      case 'phantom':
        this.iframesDuration = Math.round(this.iframesDuration * 1.6);
        break;
      // executioner, vampiric, combo_master → 공격/피격 시 동적 계산
      // 액티브 스킬 → 슬롯 배정은 스킬 트리에서 별도 처리
    }
  }

  // ── 액티브 슬롯 배정 ─────────────────────────────────────────────

  assignToSlot(id, slotIndex) {
    if (!this.skills.includes(id)) return;
    if (SKILL_DATA[id]?.type !== 'active') return;
    if (slotIndex < 0 || slotIndex > 2) return;
    // 다른 슬롯에서 제거
    for (let i = 0; i < 3; i++) {
      if (this.activeSlots[i] === id) this.activeSlots[i] = null;
    }
    this.activeSlots[slotIndex] = id;
    this._slotsChanged = true; // slotCooldownMaxes 재계산 트리거
  }

  // ── 슬롯 스킬 발동 (1·2·3 키) ────────────────────────────────────

  triggerSlot(slotIndex, scene) {
    const id = this.activeSlots[slotIndex];
    if (!id) return false;
    if (this.slotCooldowns[slotIndex] > 0) {
      // 쿨다운 중 → 슬롯 레이블 빨간 플래시 피드백
      scene._flashSlotCooldown(slotIndex);
      return false;
    }
    const data = SKILL_DATA[id];
    if (!data) return false;
    this.slotCooldowns[slotIndex] = data.cooldown;
    scene._executeActiveSkill(id);
    return true;
  }

  // ── 사망 ─────────────────────────────────────────────────────────

  _die() {
    this.sprite.setFillStyle(0xff2222);
    this.scene.time.delayedCall(700, () => {
      this.scene.scene.start('GameOverScene', { floor: this.scene.floorNumber });
    });
  }

  // ── 공격 호 표시 ─────────────────────────────────────────────────

  _showArc(range, arcAngle, isHeavy) {
    const g         = this.attackGraphic;
    g.clear();
    const cx        = this.sprite.x;
    const cy        = this.sprite.y;
    const baseAngle = Math.atan2(this.facing.y, this.facing.x);
    const halfArc   = Phaser.Math.DegToRad(arcAngle / 2);
    const color     = isHeavy ? 0xffd700 : 0xaaddff;
    const alpha     = isHeavy ? 0.85 : 0.65;

    g.fillStyle(color, alpha);
    g.beginPath();
    g.moveTo(cx, cy);
    for (let i = 0; i <= 14; i++) {
      const a = baseAngle - halfArc + (halfArc * 2 * i / 14);
      g.lineTo(cx + Math.cos(a) * range, cy + Math.sin(a) * range);
    }
    g.closePath();
    g.fillPath();

    g.lineStyle(isHeavy ? 2 : 1, 0xffffff, 0.9);
    g.beginPath();
    g.moveTo(cx, cy);
    for (let i = 0; i <= 14; i++) {
      const a = baseAngle - halfArc + (halfArc * 2 * i / 14);
      g.lineTo(cx + Math.cos(a) * range, cy + Math.sin(a) * range);
    }
    g.closePath();
    g.strokePath();

    this.scene.tweens.add({
      targets: g, alpha: 0,
      duration: isHeavy ? 200 : 130,
      onComplete: () => { g.clear(); g.setAlpha(1); },
    });
  }

  _drawDirectionIndicator() {
    const g    = this.dirIndicator;
    g.clear();
    const cx   = this.sprite.x;
    const cy   = this.sprite.y;
    const dist = 17;
    const tip  = { x: cx + this.facing.x * (dist + 5), y: cy + this.facing.y * (dist + 5) };
    const perpX= -this.facing.y * 4;
    const perpY=  this.facing.x * 4;
    const base = { x: cx + this.facing.x * (dist - 4), y: cy + this.facing.y * (dist - 4) };

    g.fillStyle(0xffffff, 0.75);
    g.fillTriangle(
      tip.x, tip.y,
      base.x + perpX, base.y + perpY,
      base.x - perpX, base.y - perpY
    );
  }

  _axis(neg1, pos1, neg2, pos2) {
    const n = neg1.isDown || neg2.isDown;
    const p = pos1.isDown || pos2.isDown;
    return n && !p ? -1 : (p && !n ? 1 : 0);
  }
}
