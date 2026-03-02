/**
 * TileRenderer.js — 귀멸의 칼날 오마주 픽셀 아트 타일셋
 * 야밤 일본식 분위기: 달빛 아래 등나무 꽃이 피는 에도 마을
 *
 * Phaser GID 1-based 타일 인덱스:
 *  1  STONE_FLOOR  — 어두운 청석 바닥 (시작방)
 *  2  DIRT_PATH    — 흙길·복도 (따뜻한 연갈색)
 *  3  GRASS_PETAL  — 꽃잎 뒤덮인 풀밭 (숲 방)
 *  4  COBBLESTONE  — 달빛 석판 (마을 방)
 *  5  CRACK_STONE  — 균열 석재 (던전 방)
 *  6  BOSS_FLOOR   — 혈흔 석판 (보스 방)
 *  7  VINE_WALL    — 등나무 덤불 벽
 *  8  ROOF_WALL    — 기와지붕 벽
 *  9  DARK_WALL    — 어두운 석벽
 * 10  BOSS_WALL    — 혈맥 석벽
 */

export const TILE_SIZE       = 32;
export const NUM_TILES       = 10;
export const COLLIDABLE_FROM = 7;  // 7–10 이 벽

export const TILES = {
  STONE_FLOOR : 1,
  DIRT_PATH   : 2,
  GRASS_PETAL : 3,
  COBBLESTONE : 4,
  CRACK_STONE : 5,
  BOSS_FLOOR  : 6,
  VINE_WALL   : 7,
  ROOF_WALL   : 8,
  DARK_WALL   : 9,
  BOSS_WALL   : 10,
};

export function getFloorTile(roomType) {
  switch (roomType) {
    case 'forest'  : return TILES.GRASS_PETAL;
    case 'village' : return TILES.COBBLESTONE;
    case 'dungeon' : return TILES.CRACK_STONE;
    case 'boss'    : return TILES.BOSS_FLOOR;
    case 'corridor': return TILES.DIRT_PATH;
    default        : return TILES.STONE_FLOOR;
  }
}

export function getWallTile(nearbyType) {
  switch (nearbyType) {
    case 'forest' : return TILES.VINE_WALL;
    case 'village': return TILES.ROOF_WALL;
    case 'boss'   : return TILES.BOSS_WALL;
    default       : return TILES.DARK_WALL;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
//  메인 타일셋 생성 함수
// ─────────────────────────────────────────────────────────────────────────────
export function createTilesetTexture(scene) {
  const T  = TILE_SIZE;   // 32
  const cv = document.createElement('canvas');
  cv.width  = T * NUM_TILES;  // 320
  cv.height = T;              // 32
  const ctx = cv.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  const f = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
  const C = n => n * T;   // 타일 n의 X 오프셋

  // ═══════════════════════════════════════════════════════════════════════════
  //  Tile 1 — STONE FLOOR  (image index 0)
  //  청회색 석판 — 달빛에 젖은 어두운 돌바닥
  // ═══════════════════════════════════════════════════════════════════════════
  {
    const o = C(0);
    f(o, 0, T, T, '#15182a');                  // 기본 심청색

    // 바둑판식 4분할 (2×2 석판)
    f(o,    0,  15, 15, '#1a1d30');            // 좌상 석판
    f(o+17, 0,  15, 15, '#181c2e');            // 우상
    f(o,    17, 15, 15, '#161a2c');            // 좌하
    f(o+17, 17, 15, 15, '#1a1e32');            // 우하

    // 줄눈 (joint)
    f(o+15, 0, 2, T, '#0e1020'); f(o, 15, T, 2, '#0e1020');

    // 상단·좌측 하이라이트 (달빛 반사)
    f(o+1,  1,  13, 1, '#22253e'); f(o+18, 1,  13, 1, '#20233c');
    f(o+1,  1,  1, 13, '#20233c'); f(o+18, 1,  1, 13, '#1e2138');

    // 얼룩·균열 질감
    ctx.fillStyle = '#121525';
    [[5,6],[22,4],[8,22],[25,20],[11,11],[28,28]].forEach(([px,py]) => ctx.fillRect(o+px,py,2,1));
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  Tile 2 — DIRT PATH  (image index 1)
  //  복도용 흙길 — 밟힌 자국, 자갈
  // ═══════════════════════════════════════════════════════════════════════════
  {
    const o = C(1);
    f(o, 0, T, T, '#2e2018');                   // 따뜻한 흙갈색

    // 중앙 밝은 영역 (많이 밟힌 길 중심)
    f(o+4, 4, T-8, T-8, '#3a2820');
    f(o+6, 6, T-12, T-12, '#402e24');

    // 테두리 어두운 그림자
    f(o, 0, T, 2, '#1e1410'); f(o, T-2, T, 2, '#1e1410');
    f(o, 0, 2, T, '#1e1410'); f(o+T-2, 0, 2, T, '#1e1410');

    // 자갈
    ctx.fillStyle = '#4e3c2c';
    [[5,9],[13,21],[23,13],[9,27],[21,5],[28,20],[4,17],[15,7]].forEach(([px,py]) => ctx.fillRect(o+px,py,3,2));
    ctx.fillStyle = '#3a2c1c';
    [[6,10],[14,22],[24,14],[10,28]].forEach(([px,py]) => ctx.fillRect(o+px,py,1,1));

    // 발자국 (음각)
    ctx.fillStyle = '#28180e';
    ctx.fillRect(o+8, 10, 4, 6); ctx.fillRect(o+18, 18, 4, 6);
    ctx.fillStyle = '#382218';
    ctx.fillRect(o+9, 11, 2, 4); ctx.fillRect(o+19, 19, 2, 4);

    // 보라색 꽃잎 — 복도에도 흩어진 꽃잎
    ctx.fillStyle = '#5a2880';
    [[16,4],[6,24],[26,16],[12,14]].forEach(([px,py]) => ctx.fillRect(o+px,py,2,2));
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  Tile 3 — GRASS + WISTERIA PETALS  (image index 2)
  //  숲 방 바닥 — 달빛 풀밭, 등나무 꽃잎 가득
  // ═══════════════════════════════════════════════════════════════════════════
  {
    const o = C(2);
    f(o, 0, T, T, '#162618');                   // 짙은 밤 녹색

    // 풀밭 디더링 (3톤)
    for (let i = 0; i < 32; i++) {
      for (let j = 0; j < 32; j++) {
        const n = (i*7 + j*11) % 9;
        if      (n < 3) ctx.fillStyle = '#1a2e1c';
        else if (n < 5) ctx.fillStyle = '#122014';
        else            continue;
        ctx.fillRect(o+i, j, 1, 1);
      }
    }

    // 풀잎 하이라이트
    ctx.fillStyle = '#244028';
    for (let i = 0; i < 7; i++) ctx.fillRect(o+i*4+1, (i%3)*9+2, 1, 4+(i%2)*2);
    ctx.fillStyle = '#1e3822';
    for (let i = 0; i < 5; i++) ctx.fillRect(o+i*6+3, (i%4)*7+1, 1, 3);

    // 이슬 반짝임 (달빛)
    ctx.fillStyle = '#4a7860';
    [[3,3],[15,21],[27,9],[9,27]].forEach(([px,py]) => ctx.fillRect(o+px,py,1,1));

    // 등나무 꽃잎 — 3가지 보라색 톤, 크기 다양
    const petals = [
      [6, 4, '#9040c8', '#b868e8', '#7020a0'],
      [16, 18, '#8838c0', '#aa60e0', '#6818a0'],
      [24, 10, '#9848d0', '#c070f0', '#7828b0'],
      [10, 26, '#8030b8', '#a858d8', '#6010a8'],
      [20, 3, '#a048d8', '#c878f0', '#8030c0'],
      [28, 22, '#8840c8', '#b060e8', '#6820b0'],
      [2, 14, '#9038c0', '#b860e0', '#7020a8'],
      [14, 10, '#7830b0', '#a050d0', '#5810a0'],
      [4, 28, '#9040c8', '#b868e8', '#7020a0'],
      [22, 17, '#8838c0', '#aa60e0', '#6010a0'],
    ];
    petals.forEach(([px,py,c1,c2,c3]) => {
      f(o+px,   py,   3, 2, c1);       // 꽃잎 몸통
      f(o+px+1, py-1, 1, 1, c2);       // 밝은 중심
      f(o+px-1, py+1, 1, 1, c3);       // 어두운 테두리
      f(o+px+2, py+2, 2, 1, c3);       // 그림자
    });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  Tile 4 — COBBLESTONE  (image index 3)
  //  마을 석판길 — 달빛 회청색 돌길
  // ═══════════════════════════════════════════════════════════════════════════
  {
    const o = C(3);
    f(o, 0, T, T, '#1c1e28');                   // 어두운 회청 줄눈

    // 6각 느낌의 돌 블록 (엇갈린 패턴)
    const stones = [
      [1,1,14,10],[16,1,14,10],
      [1,12,9,8], [11,12,18,8],
      [1,21,14,9],[16,21,14,9],
    ];
    stones.forEach(([sx,sy,sw,sh], i) => {
      const base = i%2===0 ? '#28293c' : '#252638';
      f(o+sx, sy, sw, sh, base);
      // 상단 하이라이트 (달빛)
      f(o+sx+1, sy+1, sw-2, 1, '#363850');
      f(o+sx+1, sy+1, 1, sh-2, '#323448');
      // 하단·우측 그림자
      f(o+sx, sy+sh-1, sw, 1, '#161820');
      f(o+sx+sw-1, sy, 1, sh, '#181a24');
      // 돌 질감
      ctx.fillStyle = '#2c2e40';
      ctx.fillRect(o+sx+3, sy+4, 3, 2); ctx.fillRect(o+sx+sw-5, sy+sh-5, 3, 2);
    });

    // 보라 꽃잎 (마을 길에도 흩어진 꽃잎)
    ctx.fillStyle = '#6028a0';
    [[7,6],[21,14],[13,24],[3,20],[27,8]].forEach(([px,py]) => ctx.fillRect(o+px,py,2,2));
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  Tile 5 — CRACK STONE  (image index 4)
  //  던전 입구 균열 석재 — 어둡고 음침한 보라 석재
  // ═══════════════════════════════════════════════════════════════════════════
  {
    const o = C(4);
    f(o, 0, T, T, '#14102a');                   // 심보라 배경

    // 석재 블록
    [
      [1,1,14,13],[16,1,14,13],
      [1,15,14,15],[16,15,14,15],
    ].forEach(([sx,sy,sw,sh]) => {
      f(o+sx, sy, sw, sh, '#1c1836');
      f(o+sx+1, sy+1, sw-2, 1, '#242044');       // 하이라이트
      f(o+sx+1, sy+1, 1, sh-2, '#201c40');
      f(o+sx, sy+sh-1, sw, 1, '#0e0a20');        // 그림자
    });

    // 균열 패턴
    ctx.fillStyle = '#2a2450';
    ctx.fillRect(o+10, 0,  1, 14); ctx.fillRect(o+10, 13, 9,  1);
    ctx.fillRect(o+21, 15, 1, 17);
    ctx.fillRect(o+3,  21, 12, 1); ctx.fillRect(o+15, 21, 1,  7);
    ctx.fillRect(o+5,  7,  6,  1); ctx.fillRect(o+5,  7,  1,  5);

    // 균열 깊은 그림자
    ctx.fillStyle = '#06041a';
    ctx.fillRect(o+10, 3, 1, 8); ctx.fillRect(o+21, 18, 1, 10);

    // 이끼·습기 (녹청색)
    ctx.fillStyle = '#0c1820';
    [[4,8],[18,6],[14,22],[26,18]].forEach(([px,py]) => ctx.fillRect(o+px,py,3,2));
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  Tile 6 — BOSS FLOOR  (image index 5)
  //  보스 방 — 혈흔 체크, 핏빛 균열
  // ═══════════════════════════════════════════════════════════════════════════
  {
    const o = C(5);
    f(o, 0, T, T, '#1e0608');                   // 심흑적

    // 체크 패턴 (혈흔)
    f(o,    0, 16, 16, '#260a0c'); f(o+16, 16, 16, 16, '#260a0c');
    f(o+16, 0, 16, 16, '#1a0608'); f(o,    16, 16, 16, '#1a0608');

    // 타일 경계선
    f(o+15, 0, 1, T, '#100204'); f(o, 15, T, 1, '#100204');

    // 균열 (혈맥)
    ctx.fillStyle = '#500010';
    ctx.fillRect(o+5, 0, 1, 6); ctx.fillRect(o+5, 5, 4, 1);
    ctx.fillRect(o+22, 8, 1, 8); ctx.fillRect(o+18, 15, 5, 1);
    ctx.fillRect(o+10, 20, 1, 12);
    ctx.fillRect(o+26, 24, 5, 1); ctx.fillRect(o+25, 24, 1, 7);

    // 혈기 발광 점
    ctx.fillStyle = '#800020';
    [[5,5],[22,15],[10,20],[25,24]].forEach(([px,py]) => ctx.fillRect(o+px,py,2,2));
    ctx.fillStyle = '#b00030';
    [[5,5],[22,15]].forEach(([px,py]) => ctx.fillRect(o+px,py,1,1));
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  Tile 7 — VINE WALL  (image index 6)
  //  등나무 덤불 벽 — 어두운 녹색, 보라 꽃송이 발광
  // ═══════════════════════════════════════════════════════════════════════════
  {
    const o = C(6);
    f(o, 0, T, T, '#080e08');                    // 심야 녹흑

    // 어두운 배경 잎사귀 텍스처 (디더링)
    for (let i = 0; i < 32; i++) {
      for (let j = 0; j < 32; j++) {
        if ((i*3 + j*5) % 7 === 0) { ctx.fillStyle = '#0c160c'; ctx.fillRect(o+i, j, 1, 1); }
      }
    }

    // 굵은 덩굴 기둥 (수직·수평 십자)
    f(o+14, 0, 4, T, '#162a12');
    f(o,    14, T, 4, '#162a12');

    // 덩굴 중심 하이라이트 (약한 달빛)
    f(o+15, 0, 2, T, '#1e3818');
    f(o,    15, T, 2, '#1c3416');

    // 가지 덩굴 (분기)
    ctx.fillStyle = '#122410';
    [[4,6,10,2],[4,6,2,8],[18,5,10,2],[26,5,2,8],[5,20,9,2],[5,20,2,7],[22,21,9,2],[29,21,2,8]].forEach(([sx,sy,sw,sh]) => ctx.fillRect(o+sx,sy,sw,sh));

    // 잎사귀 (짙은 녹색 작은 타원형)
    ctx.fillStyle = '#102010';
    [[3,4,4,2],[7,16,4,2],[19,4,4,2],[26,17,4,2],[4,24,4,2],[22,24,4,2]].forEach(([sx,sy,sw,sh]) => ctx.fillRect(o+sx,sy,sw,sh));
    ctx.fillStyle = '#162816';
    [[4,4,2,2],[8,16,2,2],[20,4,2,2],[27,17,2,2]].forEach(([sx,sy,sw,sh]) => ctx.fillRect(o+sx,sy,sw,sh));

    // ── 등나무 꽃송이 (핵심 시각 요소) ──────────────────────
    // 꽃차례: 5 군집, 각 군집은 여러 겹의 보라 원
    const clusters = [[4,3],[20,3],[6,21],[22,20],[14,13]];
    clusters.forEach(([cx,cy]) => {
      // 발광 배경 후광
      ctx.fillStyle = '#1a0840'; ctx.fillRect(o+cx-3, cy-3, 9, 9);
      ctx.fillStyle = '#230a54'; ctx.fillRect(o+cx-2, cy-2, 7, 7);
      // 꽃 본체 (3겹 보라)
      f(o+cx-1, cy-1, 5, 5, '#4a1080');
      f(o+cx,   cy,   3, 3, '#6820a8');
      f(o+cx+1, cy+1, 2, 2, '#8838c8');
      // 꽃 끝 밝은 점
      ctx.fillStyle = '#c060f0'; ctx.fillRect(o+cx+1, cy+1, 1, 1);
      // 늘어지는 꽃 이삭 (아래 방향)
      f(o+cx,   cy+4, 2, 3, '#6018a0');
      f(o+cx+1, cy+4, 1, 5, '#8030c0');
      f(o+cx,   cy+4, 1, 7, '#5010a0');
    });

    // 자잘한 꽃잎 산포
    ctx.fillStyle = '#4a1070';
    [[2,10],[10,2],[18,10],[26,2],[10,22],[26,26],[2,26],[18,26]].forEach(([px,py]) => ctx.fillRect(o+px,py,2,2));
    ctx.fillStyle = '#7030b0';
    [[3,10],[11,2],[19,10],[27,2]].forEach(([px,py]) => ctx.fillRect(o+px,py,1,1));
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  Tile 8 — ROOF WALL  (image index 7)
  //  에도 기와지붕 (탑다운) — 청회색 기와 패턴
  // ═══════════════════════════════════════════════════════════════════════════
  {
    const o = C(7);
    f(o, 0, T, T, '#12141e');                    // 심야 배경

    // 가와라부키 기와 패턴 (3줄, 엇갈림)
    for (let row = 0; row < 3; row++) {
      const ry = row * 11;
      const offset = row % 2 === 1 ? 6 : 0;
      for (let col2 = -1; col2 < 4; col2++) {
        const rx = col2 * 12 - offset;
        if (rx + 11 < 0 || rx >= T) continue;
        const sx = Math.max(rx, 0);
        const ex = Math.min(rx + 10, T);
        const tw = ex - sx;
        if (tw <= 0) continue;
        // 기와 본체
        f(o+sx, ry+1, tw, 9, '#1e2030');
        // 상단 하이라이트 (달빛에 반사)
        f(o+sx+1, ry+2, Math.max(0, tw-2), 2, '#282c42');
        // 하단 그림자
        f(o+sx, ry+9, tw, 1, '#0c0e18');
        // 기와 능선
        const ridgeX = rx + 4;
        if (ridgeX >= 0 && ridgeX + 2 <= T) f(o+ridgeX, ry+1, 2, 9, '#161828');
        // 능선 중앙 반짝임
        if (ridgeX >= 0 && ridgeX + 1 < T)  f(o+ridgeX, ry+2, 1, 3, '#2a2e44');
      }
    }
    // 맨 마지막 줄 음영
    f(o, 29, T, 3, '#0a0c14');

    // 이끼 흔적 (습기)
    ctx.fillStyle = '#141e18';
    [[2,3],[14,14],[26,5],[8,25]].forEach(([px,py]) => ctx.fillRect(o+px,py,3,2));
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  Tile 9 — DARK WALL  (image index 8)
  //  던전 석벽 — 매우 어두운 청보라, 플레밍 벽돌 패턴
  // ═══════════════════════════════════════════════════════════════════════════
  {
    const o = C(8);
    f(o, 0, T, T, '#0c0a1a');                    // 심보라-흑

    // 벽돌 블록 (플레밍 본드 패턴)
    [
      [1,1,14,7],[16,1,14,7],
      [1,9,19,7],[21,9,9,7],
      [1,17,9,7],[11,17,19,7],
      [1,25,14,6],[16,25,14,6],
    ].forEach(([sx,sy,sw,sh]) => {
      f(o+sx, sy, sw, sh, '#121026');
      f(o+sx+1, sy+1, sw-2, 1, '#1a1834');      // 달빛 하이라이트
      f(o+sx, sy+sh-1, sw, 1, '#06040e');       // 그림자
    });

    // 이끼·물때
    ctx.fillStyle = '#0a1018';
    [[6,12],[22,6],[14,24],[4,18],[28,20]].forEach(([px,py]) => ctx.fillRect(o+px,py,3,2));
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  Tile 10 — BOSS WALL  (image index 9)
  //  보스 방 석벽 — 흑자, 붉은 혈맥
  // ═══════════════════════════════════════════════════════════════════════════
  {
    const o = C(9);
    f(o, 0, T, T, '#080006');                    // 자흑

    // 벽돌
    [
      [1,1,14,7],[16,1,14,7],
      [1,9,19,7],[21,9,9,7],
      [1,17,9,7],[11,17,19,7],
      [1,25,14,6],[16,25,14,6],
    ].forEach(([sx,sy,sw,sh]) => {
      f(o+sx, sy, sw, sh, '#100810');
      f(o+sx+1, sy+1, sw-2, 1, '#180c18');
      f(o+sx, sy+sh-1, sw, 1, '#040204');
    });

    // 혈맥 균열
    ctx.fillStyle = '#6a0018';
    ctx.fillRect(o+15, 0, 1, T); ctx.fillRect(o, 15, T, 1);
    ctx.fillStyle = '#500010';
    [[3,6],[14,3],[26,8],[4,22],[24,26],[28,12]].forEach(([px,py]) => ctx.fillRect(o+px,py,3,1));
    // 발광 교차점
    ctx.fillStyle = '#900028';
    [[15,14],[15,16],[14,15],[16,15]].forEach(([px,py]) => ctx.fillRect(o+px,py,1,1));
  }

  scene.textures.addCanvas('dungeon_tileset', cv);
}
