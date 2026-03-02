export const TILE = 32;

// 순수 데이터 클래스 — Phaser 의존 없음
export default class DungeonGenerator {
  constructor(mapW = 50, mapH = 50) {
    this.mapW = mapW;
    this.mapH = mapH;
    this.grid  = []; // 0 = 벽, 1 = 바닥
    this.rooms = []; // { x, y, w, h, cx, cy, type }
    this._tileMembership = null; // 타일 → 방 인덱스 빠른 조회
  }

  generate(numRooms = 8) {
    // 1. 전체를 벽으로 초기화
    this.grid = Array.from({ length: this.mapH }, () =>
      new Array(this.mapW).fill(0)
    );
    this.rooms = [];

    // 2. 방 배치 (실패해도 넘어감)
    const tries = numRooms * 8;
    for (let i = 0; i < tries && this.rooms.length < numRooms; i++) {
      this._tryPlaceRoom();
    }

    // 3. 순서대로 복도로 연결
    for (let i = 1; i < this.rooms.length; i++) {
      this._connectRooms(this.rooms[i - 1], this.rooms[i]);
    }

    // 4. 방 테마 할당
    this._assignRoomTypes();
    this._buildRoomMembership();

    return this;
  }

  // ── 방 테마 시스템 ───────────────────────────────────────

  /** 방마다 테마를 순환 할당: start → forest → village → dungeon → forest → ... */
  _assignRoomTypes() {
    const themes = ['forest', 'village', 'dungeon'];
    for (let i = 0; i < this.rooms.length; i++) {
      if (i === 0) {
        this.rooms[i].type = 'start';
      } else {
        this.rooms[i].type = themes[(i - 1) % themes.length];
      }
    }
  }

  /** 타일 좌표 → 방 인덱스 맵을 빌드 (조회 O(1)) */
  _buildRoomMembership() {
    this._tileMembership = new Map();
    for (let i = 0; i < this.rooms.length; i++) {
      const r = this.rooms[i];
      for (let ty = r.y; ty < r.y + r.h; ty++) {
        for (let tx = r.x; tx < r.x + r.w; tx++) {
          this._tileMembership.set(tx + ty * this.mapW, i);
        }
      }
    }
  }

  /** GameScene이 보스 방을 확정한 뒤 타입을 'boss'로 변경 */
  setBossRoom(roomIdx) {
    if (roomIdx < 0 || roomIdx >= this.rooms.length) return;
    this.rooms[roomIdx].type = 'boss';
    // 멤버십 맵 갱신
    const r = this.rooms[roomIdx];
    for (let ty = r.y; ty < r.y + r.h; ty++) {
      for (let tx = r.x; tx < r.x + r.w; tx++) {
        this._tileMembership.set(tx + ty * this.mapW, roomIdx);
      }
    }
  }

  /** 바닥 타일 좌표 → 방 타입 ('start'|'forest'|'village'|'dungeon'|'boss'|'corridor') */
  getRoomTypeAt(tx, ty) {
    if (!this._tileMembership) return 'corridor';
    const idx = this._tileMembership.get(tx + ty * this.mapW);
    return idx !== undefined ? this.rooms[idx].type : 'corridor';
  }

  /** 벽 타일 위치 기준으로 인접 방 중 가장 중요한 테마를 반환 */
  getWallThemeAt(tx, ty) {
    const priority = { boss:4, dungeon:3, village:2, forest:1, start:0, corridor:0 };
    let bestType = 'start';
    let bestPrio = -1;
    const dirs8 = [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]];
    for (const [dx, dy] of dirs8) {
      const nx = tx + dx, ny = ty + dy;
      if (this.isFloor(nx, ny)) {
        const t = this.getRoomTypeAt(nx, ny);
        const p = priority[t] ?? 0;
        if (p > bestPrio) { bestPrio = p; bestType = t; }
      }
    }
    return bestType;
  }

  // ── 공개 유틸 ────────────────────────────────────────────

  // 타일 좌표 → 월드 좌표 (타일 중심)
  tileToWorld(tx, ty) {
    return { x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2 };
  }

  isFloor(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= this.mapW || ty >= this.mapH) return false;
    return this.grid[ty][tx] === 1;
  }

  // ── private ──────────────────────────────────────────

  _tryPlaceRoom(maxAttempts = 80) {
    const margin = 3;
    for (let i = 0; i < maxAttempts; i++) {
      const w = _rnd(8, 15);
      const h = _rnd(8, 15);
      const x = _rnd(margin, this.mapW - w - margin);
      const y = _rnd(margin, this.mapH - h - margin);

      if (this._canPlace(x, y, w, h, margin)) {
        this._carveRect(x, y, w, h);
        this.rooms.push({ x, y, w, h, cx: x + (w >> 1), cy: y + (h >> 1), type: 'start' });
        return true;
      }
    }
    return false;
  }

  _canPlace(rx, ry, rw, rh, margin = 3) {
    for (let ty = ry - margin; ty < ry + rh + margin; ty++) {
      for (let tx = rx - margin; tx < rx + rw + margin; tx++) {
        if (tx < 0 || tx >= this.mapW || ty < 0 || ty >= this.mapH) return false;
        if (this.grid[ty][tx] === 1) return false;
      }
    }
    return true;
  }

  _carveRect(rx, ry, rw, rh) {
    for (let ty = ry; ty < ry + rh; ty++) {
      for (let tx = rx; tx < rx + rw; tx++) {
        this.grid[ty][tx] = 1;
      }
    }
  }

  // L자형 복도 (방향 랜덤)
  _connectRooms(a, b) {
    if (Math.random() < 0.5) {
      this._carveH(a.cx, b.cx, a.cy);
      this._carveV(a.cy, b.cy, b.cx);
    } else {
      this._carveV(a.cy, b.cy, a.cx);
      this._carveH(a.cx, b.cx, b.cy);
    }
  }

  // 가로 복도 (폭 3타일)
  _carveH(x1, x2, y) {
    const lo = Math.min(x1, x2);
    const hi = Math.max(x1, x2);
    for (let tx = lo; tx <= hi; tx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const ty = y + dy;
        if (ty >= 0 && ty < this.mapH && tx >= 0 && tx < this.mapW) {
          this.grid[ty][tx] = 1;
        }
      }
    }
  }

  // 세로 복도 (폭 3타일)
  _carveV(y1, y2, x) {
    const lo = Math.min(y1, y2);
    const hi = Math.max(y1, y2);
    for (let ty = lo; ty <= hi; ty++) {
      for (let dx = -1; dx <= 1; dx++) {
        const tx = x + dx;
        if (ty >= 0 && ty < this.mapH && tx >= 0 && tx < this.mapW) {
          this.grid[ty][tx] = 1;
        }
      }
    }
  }
}

const _rnd = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
