// 타입별 기본 스탯 (데미지는 min~max 범위)
const TYPE_DEFAULTS = {
  normal: { radius:14, color:0xaa2222, hp:60,  speed:75,  minDamage:8,  maxDamage:16, detectRange:220, attackRange:28, xpValue:20 },
  fast:   { radius:9,  color:0xdd3333, hp:35,  speed:115, minDamage:5,  maxDamage:11, detectRange:270, attackRange:22, xpValue:15 },
  tank:   { radius:19, color:0x883311, hp:140, speed:42,  minDamage:14, maxDamage:26, detectRange:160, attackRange:34, xpValue:40 },
};

const BOSS_DEFAULTS = {
  radius:22, color:0x6622aa, hp:200, speed:55,
  minDamage:18, maxDamage:32, detectRange:300, attackRange:36, xpValue:200,
};

export default class Enemy {
  constructor(scene, x, y, config = {}) {
    this.scene   = scene;
    this.isBoss  = config.isBoss ?? false;
    this.type    = config.type   ?? 'normal';
    this.onDeath = config.onDeath ?? null;

    const base = this.isBoss ? BOSS_DEFAULTS : (TYPE_DEFAULTS[this.type] ?? TYPE_DEFAULTS.normal);

    this.hp          = config.hp          ?? base.hp;
    this.maxHp       = this.hp;
    this.speed       = config.speed       ?? base.speed;
    this.minDamage   = config.minDamage   ?? base.minDamage;
    this.maxDamage   = config.maxDamage   ?? base.maxDamage;
    this.attackRange = config.attackRange ?? base.attackRange;
    this.detectRange = config.detectRange ?? base.detectRange;
    this.xpValue     = config.xpValue     ?? base.xpValue;

    this.attackCooldown    = Phaser.Math.Between(0, 800);
    this.attackCooldownMax = this.isBoss ? 2000 : (this.type === 'fast' ? 1100 : 1500);
    this.stunTimer = 0;
    this.knockVx   = 0;
    this.knockVy   = 0;
    this.isAlive   = true;
    this._hpRatio  = 1;    // 캐시된 HP 비율
    this._hpDirty  = true; // 최초 1회 초기화

    // 외형
    const radius    = config.radius ?? base.radius;
    const baseColor = config.color  ?? base.color;
    this._baseColor = baseColor;
    this._radius    = radius;

    this.sprite = scene.add.circle(x, y, radius, baseColor);
    this.sprite.setDepth(3);
    scene.physics.add.existing(this.sprite);
    this.sprite.body.setCircle(radius);
    this.sprite.body.setCollideWorldBounds(true);

    // HP 바
    const barW    = this.isBoss ? 50 : Math.round(radius * 2.6);
    const barH    = this.isBoss ? 6  : 5;
    const barOffY = this.isBoss ? 32 : radius + 10;
    this._barW    = barW;
    this._barH    = barH;
    this._barOffY = barOffY;

    this.hpBarBg = scene.add.rectangle(x, y - barOffY, barW, barH, 0x330000).setDepth(10);
    this.hpBar   = scene.add.rectangle(x, y - barOffY, barW, barH, 0x22dd44).setDepth(11);

    // 라벨
    if (this.isBoss) {
      const labelText = config.bossName ? `💀 ${config.bossName}` : '💀 BOSS';
      this.typeLabel = scene.add.text(x, y - 44, labelText, {
        fontSize: '11px', fontFamily: 'serif',
        color: '#ff4444', stroke: '#000', strokeThickness: 2,
      }).setDepth(12).setOrigin(0.5);
    } else if (this.type === 'tank') {
      this.typeLabel = scene.add.text(x, y - (radius + 18), '🛡', {
        fontSize: '10px',
      }).setDepth(12).setOrigin(0.5);
    } else {
      this.typeLabel = null;
    }

    // ── 보스 패턴 시스템 ────────────────────────────────────────
    if (this.isBoss) {
      this.bossPattern      = config.bossPattern ?? null;
      this.onSummon         = config.onSummon    ?? null;
      this.bossState        = 'normal';
      this.patternTimer     = 1500; // 첫 패턴까지 약간의 유예
      this.patternStateTimer = 0;
      this._pendingAction   = null;
      this._chargeVx        = 0;
      this._chargeVy        = 0;
      this.slamPending      = null; // GameScene이 읽어서 데미지 처리
      this._slamWarning     = null;
      this._strobeEvent     = null;
      this._finalCycle      = 0;
      this.phase2           = false;
      this.phase3           = false;
      this._baseSpeed       = this.speed;
      this._baseDmgMin      = this.minDamage;
      this._baseDmgMax      = this.maxDamage;
      this._currentInterval = this.bossPattern?.interval ?? 3000;
    }
  }

  // scene 파라미터 추가 (보스 소환 패턴에 사용)
  update(player, delta, scene = null) {
    if (!this.isAlive) return;

    // ── 거리 기반 슬립 모드 (물리·콜라이더·렌더링 모두 비활성) ─────
    const _dx  = player.sprite.x - this.sprite.x;
    const _dy  = player.sprite.y - this.sprite.y;
    const _d2  = _dx * _dx + _dy * _dy;
    const _far = _d2 > 640000; // 800px 초과

    if (_far) {
      // 이미 슬립 상태면 즉시 반환
      if (!this.sprite.body.enable) return;
      // 슬립 진입
      this.sprite.body.setVelocity(0, 0);
      this.sprite.body.setEnable(false);
      if (this.wallCollider)  this.wallCollider.active  = false;
      // HP바·라벨도 숨김 (렌더러 부하 절감)
      this.sprite.setVisible(false);
      this.hpBarBg.setVisible(false);
      this.hpBar.setVisible(false);
      if (this.typeLabel) this.typeLabel.setVisible(false);
      return;
    }

    // 슬립에서 깨어남
    if (!this.sprite.body.enable) {
      this.sprite.body.setEnable(true);
      if (this.wallCollider)  this.wallCollider.active  = true;
      this.sprite.setVisible(true);
      this.hpBarBg.setVisible(true);
      this.hpBar.setVisible(true);
      if (this.typeLabel) this.typeLabel.setVisible(true);
    }

    this.attackCooldown = Math.max(0, this.attackCooldown - delta);
    this.stunTimer      = Math.max(0, this.stunTimer - delta);

    // 보스는 별도 AI (패턴 포함)
    if (this.isBoss && this.bossPattern) {
      this._updateBossAI(player, delta, scene);
      this._updateHPBar();
      return;
    }

    // ── 일반 적 AI ────────────────────────────────────────────
    const dx   = player.sprite.x - this.sprite.x;
    const dy   = player.sprite.y - this.sprite.y;
    const dist = Math.sqrt(dx * dx + dy * dy);

    const hasKnock = Math.abs(this.knockVx) > 1 || Math.abs(this.knockVy) > 1;
    if (hasKnock) {
      this.sprite.body.setVelocity(this.knockVx, this.knockVy);
      this.knockVx *= 0.82;
      this.knockVy *= 0.82;
    } else if (this.stunTimer > 0) {
      this.sprite.body.setVelocity(0, 0);
    } else if (dist < this.detectRange) {
      if (dist < this.attackRange) {
        this.sprite.body.setVelocity(0, 0);
        if (this.attackCooldown <= 0) this._attackPlayer(player);
      } else {
        this.sprite.body.setVelocity(
          (dx / dist) * this.speed,
          (dy / dist) * this.speed
        );
      }
    } else {
      this.sprite.body.setVelocity(0, 0);
    }

    this._updateHPBar();
  }

  // ════════════════════════════════════════════════════
  //  보스 AI (상태 머신)
  // ════════════════════════════════════════════════════

  _updateBossAI(player, delta, scene) {
    // 넉백은 항상 최우선
    const hasKnock = Math.abs(this.knockVx) > 1 || Math.abs(this.knockVy) > 1;
    if (hasKnock) {
      this.sprite.body.setVelocity(this.knockVx, this.knockVy);
      this.knockVx *= 0.82;
      this.knockVy *= 0.82;
      return;
    }

    if (this.bossState === 'normal') {
      this._checkPhaseTransition(scene);
      this.patternTimer += delta;

      // 기본 추적 + 공격 (일반 적과 동일)
      const dx   = player.sprite.x - this.sprite.x;
      const dy   = player.sprite.y - this.sprite.y;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (this.stunTimer > 0) {
        this.sprite.body.setVelocity(0, 0);
      } else if (dist < this.attackRange) {
        this.sprite.body.setVelocity(0, 0);
        if (this.attackCooldown <= 0) this._attackPlayer(player);
      } else {
        this.sprite.body.setVelocity(
          (dx / dist) * this.speed,
          (dy / dist) * this.speed
        );
      }

      // 패턴 발동
      if (this.patternTimer >= this._currentInterval) {
        this.patternTimer = 0;
        this._startPattern(player, scene);
      }

    } else if (this.bossState === 'telegraphing') {
      this.patternStateTimer -= delta;
      this.sprite.body.setVelocity(0, 0);

      if (this.patternStateTimer <= 0) {
        this._firePattern(player, scene);
      }

    } else if (this.bossState === 'charging') {
      this.patternStateTimer -= delta;
      this.sprite.body.setVelocity(this._chargeVx, this._chargeVy);

      if (this.patternStateTimer <= 0) {
        this._endPattern();
      }

    } else if (this.bossState === 'postcooldown') {
      this.patternStateTimer -= delta;
      this.sprite.body.setVelocity(0, 0);
      if (this.patternStateTimer <= 0) {
        this.bossState = 'normal';
      }
    }
  }

  // 패턴 시작: 전조 설정
  _startPattern(player, scene) {
    let action = this.bossPattern.type;

    // final 패턴 (무잔): HP에 따라 동적 선택
    if (action === 'final') {
      action = this._finalPatternForPhase();
      this._finalCycle++;
    }

    this._pendingAction    = action;
    this.bossState         = 'telegraphing';

    if (action === 'charge') {
      this.patternStateTimer = 600;
      // 플레이어 방향 저장
      const dx   = player.sprite.x - this.sprite.x;
      const dy   = player.sprite.y - this.sprite.y;
      const dist = Math.max(1, Math.sqrt(dx * dx + dy * dy));
      const spd  = Math.min(380, this.speed * 4.5);
      this._chargeVx = (dx / dist) * spd;
      this._chargeVy = (dy / dist) * spd;
      this._startStrobe(0xaa44ff, this._baseColor, 600);

    } else if (action === 'slam') {
      this.patternStateTimer = 800;
      // 경고 원 그리기
      this._slamWarning = scene ? scene.add.graphics().setDepth(5) : null;
      if (this._slamWarning) {
        this._slamWarning.lineStyle(3, 0xff2200, 0.8);
        this._slamWarning.strokeCircle(this.sprite.x, this.sprite.y, 150);
        this._slamWarning.fillStyle(0xff2200, 0.1);
        this._slamWarning.fillCircle(this.sprite.x, this.sprite.y, 150);
        scene.tweens.add({
          targets: this._slamWarning, alpha: 0.4,
          duration: 400, yoyo: true, repeat: 1,
        });
      }
      this._startStrobe(0xff2200, this._baseColor, 800);

    } else if (action === 'summon') {
      this.patternStateTimer = 500;
      this._startStrobe(0xff8800, this._baseColor, 500);
    }
  }

  // 전조 끝 → 실제 패턴 실행
  _firePattern(player, scene) {
    const action = this._pendingAction;
    this._pendingAction = null;

    if (action === 'charge') {
      this.bossState         = 'charging';
      this.patternStateTimer = 380;

    } else if (action === 'slam') {
      // 슬램 데미지 정보를 GameScene이 읽도록 세팅
      const dmg = Phaser.Math.Between(
        Math.round(this.minDamage * 1.4),
        Math.round(this.maxDamage * 1.4)
      );
      this.slamPending = { x: this.sprite.x, y: this.sprite.y, radius: 150, damage: dmg };
      if (this._slamWarning) {
        this._slamWarning.destroy();
        this._slamWarning = null;
      }
      // 폭발 시각 효과
      if (scene) {
        const burst = scene.add.circle(this.sprite.x, this.sprite.y, 30, 0xff4400, 0.7).setDepth(8);
        scene.tweens.add({
          targets: burst, radius: 150, alpha: 0, scaleX: 5, scaleY: 5,
          duration: 350, ease: 'Power2',
          onComplete: () => burst.destroy(),
        });
      }
      this._endPattern();

    } else if (action === 'summon') {
      this.onSummon?.();
      this._endPattern();
    }
  }

  _endPattern() {
    if (this._slamWarning) {
      this._slamWarning.destroy();
      this._slamWarning = null;
    }
    this.bossState         = 'postcooldown';
    this.patternStateTimer = 600; // 패턴 후 짧은 쿨다운
  }

  // final 패턴: HP 비율에 따라 사용할 패턴 결정
  _finalPatternForPhase() {
    const ratio = this.hp / this.maxHp;
    if (ratio > 0.66) return 'charge';
    if (ratio > 0.33) return (this._finalCycle % 2 === 0) ? 'charge' : 'slam';
    const pool = ['charge', 'slam', 'summon'];
    return pool[this._finalCycle % 3];
  }

  // 페이즈 전환 확인 (normal 상태마다 체크)
  _checkPhaseTransition(scene) {
    const ratio = this.hp / this.maxHp;

    if (!this.phase2 && ratio <= 0.5) {
      this.phase2 = true;
      this.speed        = Math.round(this._baseSpeed   * 1.4);
      this.minDamage    = Math.round(this._baseDmgMin  * 1.2);
      this.maxDamage    = Math.round(this._baseDmgMax  * 1.2);
      this._currentInterval = Math.round(this._currentInterval * 0.7);
      this._showFloatingText('— 각성 —', '#ff6600');
      this._startStrobe(0xff6600, this._baseColor, 900);
    }

    if (!this.phase3 && this.bossPattern?.type === 'final' && ratio <= 0.33) {
      this.phase3 = true;
      this.speed        = Math.round(this._baseSpeed   * 1.85);
      this._currentInterval = Math.round((this.bossPattern.interval ?? 3000) * 0.38);
      this._showFloatingText('— 진짜 힘을 보여주마 —', '#ff0000');
      this._startStrobe(0xff0000, 0x550000, 1200);
    }
  }

  // 스트로브 (색 깜빡임)
  _startStrobe(c1, c2, duration) {
    if (this._strobeEvent) { this._strobeEvent.destroy(); this._strobeEvent = null; }
    let toggle = false;
    const count = Math.floor(duration / 90);
    this._strobeEvent = this.scene.time.addEvent({
      delay: 90,
      callback: () => {
        if (!this.isAlive) return;
        toggle = !toggle;
        this.sprite.setFillStyle(toggle ? c1 : c2);
      },
      repeat: count,
    });
    this.scene.time.delayedCall(duration + 50, () => {
      if (this._strobeEvent) { this._strobeEvent.destroy(); this._strobeEvent = null; }
      if (this.isAlive) this.sprite.setFillStyle(this._baseColor);
    });
  }

  // 보스 위에 뜨는 각성 텍스트
  _showFloatingText(text, color = '#ff4444') {
    const t = this.scene.add.text(
      this.sprite.x, this.sprite.y - 60, text,
      { fontSize: '16px', fontFamily: 'serif', color, stroke: '#000', strokeThickness: 3 }
    ).setDepth(20).setOrigin(0.5);

    this.scene.tweens.add({
      targets: t, y: t.y - 45, alpha: 0,
      duration: 1800, ease: 'Power2Out',
      onComplete: () => t.destroy(),
    });
  }

  // ════════════════════════════════════════════════════
  //  피해 / 사망
  // ════════════════════════════════════════════════════

  takeDamage(amount, kbX = 0, kbY = 0) {
    if (!this.isAlive) return;
    this.hp = Math.max(0, this.hp - amount);
    this._hpDirty = true; // HP 변화 → HP바 재계산 트리거

    const kbMult   = this.type === 'tank' ? 0.5 : 1;
    this.knockVx   = kbX * kbMult;
    this.knockVy   = kbY * kbMult;
    this.stunTimer = 250;

    // 피격 플래시
    this.sprite.setFillStyle(0xffffff);
    this.scene.time.delayedCall(75, () => {
      if (this.isAlive) this.sprite.setFillStyle(this._baseColor);
    });

    if (this.hp <= 0) this._die();
  }

  _attackPlayer(player) {
    this.attackCooldown = this.attackCooldownMax;

    const dmg = Phaser.Math.Between(this.minDamage, this.maxDamage);
    const hit = player.takeDamage(dmg);

    if (hit) {
      const r     = this.isBoss ? 32 : 20;
      const color = this.isBoss ? 0xaa44ff : (this.type === 'tank' ? 0xff8833 : 0xff3333);
      const flash = this.scene.add.circle(
        this.sprite.x, this.sprite.y, r, color, 0.6
      ).setDepth(6);
      this.scene.tweens.add({
        targets: flash, alpha: 0, scaleX: 2.2, scaleY: 2.2,
        duration: 220, onComplete: () => flash.destroy(),
      });
    }
  }

  _updateHPBar() {
    const x = this.sprite.x;
    const y = this.sprite.y - this._barOffY;

    // 배경바 위치 (항상 이동)
    this.hpBarBg.setPosition(x, y);

    // HP가 바뀌었을 때만 크기·색상 재계산
    if (this._hpDirty) {
      this._hpDirty  = false;
      this._hpRatio  = this.hp / this.maxHp;
      const color    = this._hpRatio > 0.6 ? 0x22dd44
                     : this._hpRatio > 0.3 ? 0xffaa00 : 0xff3333;
      this.hpBar.setSize(this._barW * this._hpRatio, this._barH);
      this.hpBar.setFillStyle(color);
    }

    // 위치는 항상 업데이트 (적이 이동하므로)
    const barX = x - this._barW / 2 + (this._barW * this._hpRatio) / 2;
    this.hpBar.setPosition(barX, y);

    if (this.typeLabel) {
      const labelY = this.isBoss
        ? this.sprite.y - 44
        : this.sprite.y - (this._radius + 18);
      this.typeLabel.setPosition(x, labelY);
    }
  }

  _die() {
    this.isAlive = false;
    this.sprite.body.setVelocity(0, 0);

    // 보스 패턴 잔여 시각 정리
    if (this._slamWarning) { this._slamWarning.destroy(); this._slamWarning = null; }
    if (this._strobeEvent) { this._strobeEvent.destroy(); this._strobeEvent = null; }

    if (this.scene.onEnemyKilled) {
      this.scene.onEnemyKilled(this);
    }

    const targets = [this.sprite, this.hpBar, this.hpBarBg];
    if (this.typeLabel) targets.push(this.typeLabel);

    this.scene.tweens.add({
      targets,
      alpha: 0, scaleX: 2.5, scaleY: 2.5,
      duration: this.isBoss ? 600 : 320,
      ease: 'Power2',
      onComplete: () => targets.forEach(t => { if (t?.scene) t.destroy(); }),
    });

    if (this.onDeath) {
      this.scene.time.delayedCall(this.isBoss ? 700 : 350, this.onDeath);
    }
  }
}
