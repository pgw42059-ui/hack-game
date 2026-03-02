export default class GameOverScene extends Phaser.Scene {
  constructor() {
    super({ key: 'GameOverScene' });
  }

  init(data) {
    this.floorReached = data?.floor ?? 1;
  }

  create() {
    const { width, height } = this.scale;
    const cx = width / 2;
    const cy = height / 2;

    // 배경
    this.add.rectangle(cx, cy, width, height, 0x000000, 0.92);

    // GAME OVER 타이틀
    this.add.text(cx, cy - 110, 'GAME OVER', {
      fontSize: '58px', fontFamily: 'serif',
      color: '#cc1111', stroke: '#000000', strokeThickness: 8,
    }).setOrigin(0.5);

    // 서브 텍스트
    this.add.text(cx, cy - 25, `${this.floorReached}층에서 쓰러졌습니다`, {
      fontSize: '18px', fontFamily: 'monospace',
      color: '#777777', stroke: '#000000', strokeThickness: 3,
    }).setOrigin(0.5);

    // 스토리 맥락 메시지
    this.add.text(cx, cy + 10, '아직 복수는 끝나지 않았다...', {
      fontSize: '14px', fontFamily: 'serif',
      color: '#553333', stroke: '#000000', strokeThickness: 2,
    }).setOrigin(0.5);

    // 다시 도전 버튼
    const retry = this.add.text(cx, cy + 55, '[ 다시 도전 ]', {
      fontSize: '26px', fontFamily: 'monospace',
      color: '#e74c3c', stroke: '#000000', strokeThickness: 4,
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    this.tweens.add({
      targets: retry, alpha: 0.25,
      duration: 650, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
    });

    retry.on('pointerdown', () => {
      this.cameras.main.fadeOut(400, 0, 0, 0);
      this.time.delayedCall(400, () => {
        this.scene.start('GameScene', { floor: 1 });
      });
    });

    // 메인 메뉴 버튼
    const menu = this.add.text(cx, cy + 108, '[ 메인 메뉴 ]', {
      fontSize: '17px', fontFamily: 'monospace',
      color: '#555555', stroke: '#000000', strokeThickness: 2,
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    menu.on('pointerover', () => menu.setColor('#aaaaaa'));
    menu.on('pointerout',  () => menu.setColor('#555555'));
    menu.on('pointerdown', () => {
      this.cameras.main.fadeOut(400, 0, 0, 0);
      this.time.delayedCall(400, () => this.scene.start('MenuScene'));
    });

    // 페이드인
    this.cameras.main.fadeIn(600, 0, 0, 0);
  }
}
