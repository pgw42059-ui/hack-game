// ── 스킬 정의 데이터 ─────────────────────────────────────────────────
// branch: 0=공격  1=방어  2=기동
// tier:   1=루트  2=중간  3=최상위
// requires: 해금 조건 스킬 ID 배열

export const SKILL_DATA = {

  // ── Branch 0: 공격 계열 ───────────────────────────────────────────
  blade_rush: {
    name: '연속베기', type: 'passive', icon: '⚡',
    desc: '공격 쿨다운 -20%',
    lore: '쉬지 않고 칼을 휘두르는 자만이 살아남는다.',
    branch: 0, tier: 1, requires: [],
  },
  executioner: {
    name: '처형자', type: 'passive', icon: '💀',
    desc: '적 HP 30% 이하 시 피해 +60%',
    lore: '약해진 적에게 자비는 없다.',
    branch: 0, tier: 2, requires: ['blade_rush'],
  },
  combo_master: {
    name: '콤보 마스터', type: 'passive', icon: '🔥',
    desc: '3콤보 피해 +60% (×2→×2.6)',
    lore: '세 번째 검격에 모든 것을 건다.',
    branch: 0, tier: 2, requires: ['blade_rush'],
  },
  berserk: {
    name: '광전사', type: 'active', icon: '⚔️',
    desc: '5초간 공격력 2배',
    lore: '복수심이 끓어올라 몸이 불타오른다.',
    branch: 0, tier: 3, requires: ['executioner'],
    cooldown: 15000,
  },
  storm_slash: {
    name: '폭풍베기', type: 'active', icon: '🌀',
    desc: '주변 전방향 130px 공격',
    lore: '바람이 되어 모든 오니를 베어낸다.',
    branch: 0, tier: 3, requires: ['combo_master'],
    cooldown: 8000,
  },

  // ── Branch 1: 방어 계열 ───────────────────────────────────────────
  iron_skin: {
    name: '강철피부', type: 'passive', icon: '🛡',
    desc: '받는 피해 -12%',
    lore: '수천 번의 단련이 몸을 강철로 만들었다.',
    branch: 1, tier: 1, requires: [],
  },
  vampiric: {
    name: '흡혈', type: 'passive', icon: '🩸',
    desc: '피격 시 HP +4 회복',
    lore: '오니의 피를 역이용한 고대 비술.',
    branch: 1, tier: 2, requires: ['iron_skin'],
  },
  heal: {
    name: '회복', type: 'active', icon: '💚',
    desc: 'HP +40 즉시 회복',
    lore: '가족들의 목소리가 상처를 어루만진다.',
    branch: 1, tier: 2, requires: ['iron_skin'],
    cooldown: 12000,
  },

  // ── Branch 2: 기동 계열 ───────────────────────────────────────────
  phantom: {
    name: '잔영', type: 'passive', icon: '👻',
    desc: '무적 시간 +60%',
    lore: '눈 깜빡이는 사이, 이미 사라지고 없다.',
    branch: 2, tier: 1, requires: [],
  },
  dash: {
    name: '대시', type: 'active', icon: '💨',
    desc: '이동 방향으로 순간이동 (무적)',
    lore: '생사의 경계를 순간에 건넌다.',
    branch: 2, tier: 2, requires: ['phantom'],
    cooldown: 4000,
  },
};

// 스킬 ID 배열
export const SKILL_POOL = Object.keys(SKILL_DATA);
