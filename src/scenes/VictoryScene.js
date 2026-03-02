// ── 클리어 엔딩 씬 ────────────────────────────────────────────────────
// 무잔 처치 후 텍스트 엔딩 + 크레딧 → 메인 메뉴

const ENDING_LINES = [
  { speaker: '무잔',  text: '이, 이것이... 말도 안 돼.',      color: '#ff6666' },
  { speaker: '무잔',  text: '내가... 인간에게 지다니...',      color: '#ff6666' },
  { speaker: '',      text: '그림자가 스러져 사라졌다.',        color: '#888888' },
  { speaker: '주인공', text: '이것으로... 끝이다.',             color: '#e8e8e8' },
  { speaker: '주인공', text: '아버지, 어머니, 여동생.',         color: '#e8e8e8' },
  { speaker: '주인공', text: '이제 편히 쉬어라.',              color: '#aaddff' },
  { speaker: '',      text: '─── 완  결 ───',                  color: '#c8a96e' },
];

const CREDITS = [
  '── ROGUE KNIGHT ──',
  '기사는 다시 일어선다',
  '',
  'Game Design & Programming',
  '개발자',
  '',
  'Concept',
  '귀멸의 칼날 (吾峠呼世晴) 에서 영감을 받아',
  '오리지널 스토리로 제작',
  '',
  'Built with Phaser 3',
  '',
  '고마워요',
  '플레이해 주셔서 감사합니다.',
];

export default class VictoryScene extends Phaser.Scene {
  constructor() {
    super({ key: 'VictoryScene' });
  }

  init(data) {
    this.floorCleared = data?.floor ?? 10;
    this.playTime     = data?.playTime ?? '';
  }

  create() {
    const { width, height } = this.scale;

    // 검은 배경
    this.add.rectangle(width / 2, height / 2, width, height, 0x000000);

    // 별빛 효과
    this._stars = [];
    for (let i = 0; i < 60; i++) {
      const s = this.add.rectangle(
        Phaser.Math.Between(0, width),
        Phaser.Math.Between(0, height),
        2, 2, 0xffffff,
      ).setAlpha(Math.random() * 0.4 + 0.1);
      this._stars.push(s);
    }

    this._lineIdx = 0;
    this._phase   = 'dialog'; // 'dialog' → 'credits'

    // 대화 텍스트
    this._speakerText = this.add.text(width / 2, height / 2 - 40, '', {
      fontSize: '13px', fontFamily: 'monospace',
      color: '#888888', stroke: '#000', strokeThickness: 2,
    }).setOrigin(0.5).setAlpha(0);

    this._dialogText = this.add.text(width / 2, height / 2, '', {
      fontSize: '22px', fontFamily: 'serif',
      color: '#e8e8e8', stroke: '#000', strokeThickness: 3,
      align: 'center',
    }).setOrigin(0.5).setAlpha(0);

    // 클릭 안내
    this._hintText = this.add.text(width / 2, height - 28, '[ 클릭 / SPACE: 다음 ]', {
      fontSize: '10px', fontFamily: 'monospace', color: '#333333',
    }).setOrigin(0.5);

    // 크레딧 (처음엔 숨김)
    this._creditsText = this.add.text(width / 2, height + 60, CREDITS.join('\n'), {
      fontSize: '14px', fontFamily: 'serif',
      color: '#aaaaaa', stroke: '#000', strokeThickness: 2,
      align: 'center', lineSpacing: 10,
    }).setOrigin(0.5, 0).setAlpha(0);

    // 메뉴 버튼 (처음엔 숨김)
    this._menuBtn = this.add.text(width / 2, height - 40, '[ 메인 메뉴로 ]', {
      fontSize: '18px', fontFamily: 'monospace',
      color: '#c8a96e', stroke: '#000', strokeThickness: 2,
    }).setOrigin(0.5).setAlpha(0).setInteractive({ cursor: 'pointer' });
    this._menuBtn.on('pointerdown', () => {
      this.cameras.main.fadeOut(600, 0, 0, 0);
      this.time.delayedCall(600, () => this.scene.start('MenuScene'));
    });

    // 첫 라인 표시
    this.time.delayedCall(800, () => this._showNextLine());

    // 인풋
    this.input.keyboard.on('keydown-SPACE', () => this._advance());
    this.input.on('pointerdown', () => this._advance());

    // 카메라 페이드 인
    this.cameras.main.fadeIn(1000, 0, 0, 0);
  }

  _showNextLine() {
    if (this._lineIdx >= ENDING_LINES.length) {
      this._startCredits();
      return;
    }

    const line = ENDING_LINES[this._lineIdx];
    this._lineIdx++;

    this._speakerText.setAlpha(0);
    this._dialogText.setAlpha(0);

    if (line.speaker) {
      this._speakerText.setText(`— ${line.speaker} —`).setAlpha(0);
      this.tweens.add({ targets: this._speakerText, alpha: 1, duration: 400 });
    }
    this._dialogText.setText(line.text).setColor(line.color).setAlpha(0);
    this.tweens.add({ targets: this._dialogText, alpha: 1, duration: 600, delay: 200 });

    // 자동 진행 (3.5초)
    if (this._autoTimer) this._autoTimer.remove();
    this._autoTimer = this.time.delayedCall(3500, () => this._showNextLine());
  }

  _advance() {
    if (this._phase === 'dialog') {
      if (this._autoTimer) this._autoTimer.remove();
      this._showNextLine();
    }
  }

  _startCredits() {
    this._phase = 'credits';
    this._hintText.setAlpha(0);
    this._speakerText.setAlpha(0);
    this._dialogText.setAlpha(0);

    const { height } = this.scale;

    // 크레딧 스크롤
    this._creditsText.setAlpha(1).setY(height + 60);
    const scrollDist = height + 60 + this._creditsText.height + 100;
    this.tweens.add({
      targets: this._creditsText,
      y: -this._creditsText.height - 60,
      duration: scrollDist * 12,
      ease: 'Linear',
      onComplete: () => {
        this._menuBtn.setAlpha(1);
        this.tweens.add({ targets: this._menuBtn, alpha: 1, duration: 800 });
        this.tweens.add({
          targets: this._menuBtn, alpha: 0.3, duration: 700, yoyo: true, repeat: -1,
        });
      },
    });
  }
}
