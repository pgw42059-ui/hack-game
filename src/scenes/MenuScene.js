export default class MenuScene extends Phaser.Scene {
  constructor() {
    super({ key: 'MenuScene' });
  }

  create() {
    const { width, height } = this.scale;

    // 타이틀
    this.add.text(width / 2, height / 2 - 80, 'ROGUE KNIGHT', {
      fontSize: '48px',
      fontFamily: 'serif',
      color: '#c8a96e',
      stroke: '#000',
      strokeThickness: 4,
    }).setOrigin(0.5);

    // 부제목
    this.add.text(width / 2, height / 2 - 30, '— 기사는 다시 일어선다 —', {
      fontSize: '16px',
      fontFamily: 'serif',
      color: '#888',
    }).setOrigin(0.5);

    // 시작 버튼
    const startBtn = this.add.text(width / 2, height / 2 + 60, '[ 게임 시작 ]', {
      fontSize: '24px',
      fontFamily: 'monospace',
      color: '#fff',
    }).setOrigin(0.5).setInteractive({ cursor: 'pointer' });

    startBtn.on('pointerover', () => startBtn.setColor('#c8a96e'));
    startBtn.on('pointerout', () => startBtn.setColor('#fff'));
    startBtn.on('pointerdown', () => this.scene.start('IntroScene'));

    // 깜빡임 효과
    this.tweens.add({
      targets: startBtn,
      alpha: 0.3,
      duration: 800,
      yoyo: true,
      repeat: -1,
    });
  }
}
