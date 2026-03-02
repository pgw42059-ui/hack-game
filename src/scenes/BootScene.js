export default class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  preload() {
    // 추후 에셋 로드 (스프라이트, 오디오 등)
    // this.load.image('knight', 'assets/sprites/knight.png');
  }

  create() {
    this.scene.start('MenuScene');
  }
}
