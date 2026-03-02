// ── 오프닝 텍스트 컷신 ────────────────────────────────────────────────
// 5페이지, 각 2.5초 자동 전환. 스페이스/클릭으로 즉시 스킵.

const PAGES = [
  { text: '그 밤, 오니가 왔다.',            sub: '' },
  { text: '가족은\n단 한 명도 살아남지\n못했다.', sub: '' },
  { text: '나만이 살아남았다.',              sub: '' },
  { text: '반드시 복수한다.',               sub: '' },
  { text: '오니들의 아버지를 찾아\n죽일 때까지 —', sub: '검을 들었다.' },
];

const PAGE_DURATION = 2500; // ms per page

export default class IntroScene extends Phaser.Scene {
  constructor() {
    super({ key: 'IntroScene' });
  }

  create() {
    const { width, height } = this.scale;
    this._page   = 0;
    this._done   = false;
    this._timer  = 0;

    // 배경
    this.add.rectangle(width / 2, height / 2, width, height, 0x000000);

    // 메인 텍스트
    this._mainText = this.add.text(width / 2, height / 2 - 20, '', {
      fontSize: '28px',
      fontFamily: 'serif',
      color: '#e8e8e8',
      stroke: '#000',
      strokeThickness: 3,
      align: 'center',
      lineSpacing: 12,
    }).setOrigin(0.5).setAlpha(0);

    // 서브 텍스트
    this._subText = this.add.text(width / 2, height / 2 + 70, '', {
      fontSize: '15px',
      fontFamily: 'serif',
      color: '#888888',
      stroke: '#000',
      strokeThickness: 2,
    }).setOrigin(0.5).setAlpha(0);

    // 스킵 안내
    this.add.text(width - 16, height - 16, '[ SPACE / CLICK: 스킵 ]', {
      fontSize: '10px', fontFamily: 'monospace', color: '#444444',
    }).setOrigin(1, 1);

    // 인풋
    this.input.keyboard.once('keydown-SPACE', () => this._skipAll());
    this.input.once('pointerdown', () => this._skipAll());

    this._showPage(0);
  }

  update(time, delta) {
    if (this._done) return;
    this._timer += delta;
    if (this._timer >= PAGE_DURATION) {
      this._timer = 0;
      this._page++;
      if (this._page >= PAGES.length) {
        this._goToGame();
      } else {
        this._showPage(this._page);
      }
    }
  }

  _showPage(idx) {
    const p = PAGES[idx];
    this._mainText.setText(p.text).setAlpha(0);
    this._subText.setText(p.sub).setAlpha(0);

    this.tweens.add({ targets: this._mainText, alpha: 1, duration: 600, ease: 'Linear' });
    if (p.sub) {
      this.tweens.add({ targets: this._subText, alpha: 1, duration: 600, delay: 300, ease: 'Linear' });
    }
  }

  _skipAll() {
    if (this._done) return;
    this._goToGame();
  }

  _goToGame() {
    if (this._done) return;
    this._done = true;
    this.cameras.main.fadeOut(500, 0, 0, 0);
    this.time.delayedCall(500, () => {
      this.scene.start('GameScene', { floor: 1 });
    });
  }
}
