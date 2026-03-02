import Phaser from 'phaser';
import BootScene    from './scenes/BootScene.js';
import MenuScene    from './scenes/MenuScene.js';
import IntroScene   from './scenes/IntroScene.js';
import GameScene    from './scenes/GameScene.js';
import UIScene      from './scenes/UIScene.js';
import GameOverScene from './scenes/GameOverScene.js';
import VictoryScene from './scenes/VictoryScene.js';

const config = {
  type: Phaser.AUTO,
  width: 960,
  height: 640,
  backgroundColor: '#0a0a0a',
  scale: {
    mode: Phaser.Scale.FIT,           // 화면에 맞게 비율 유지하며 축소
    autoCenter: Phaser.Scale.CENTER_BOTH, // 세로·가로 모두 자동 중앙
  },
  physics: {
    default: 'arcade',
    arcade: {
      gravity: { y: 0 },  // 탑다운 → 중력 없음
      debug: false,
    },
  },
  scene: [BootScene, MenuScene, IntroScene, GameScene, UIScene, GameOverScene, VictoryScene],
};

window.__game = new Phaser.Game(config);
