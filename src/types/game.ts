export type Role = 'mafia' | 'police' | 'doctor' | 'citizen';
export type Team = 'mafia' | 'citizen';
export type RoomStatus = 'waiting' | 'playing' | 'finished';
export type GamePhase = 'lobby' | 'role_reveal' | 'night' | 'day' | 'vote' | 'result';
export type ActionType = 'mafia_kill' | 'police_check' | 'doctor_heal' | 'vote' | 'skip_vote';

export const NICKNAME_MIN = 2;
export const NICKNAME_MAX = 16;
export const MESSAGE_MAX = 300;
export const ROOM_CODE_REGEX = /^[0-9]{6}$/;

export interface RoomSettings {
  mafiaCount: number;
  policeCount: number;
  doctorCount: number;
  maxPlayers: number;
  nightDuration: number;
  dayDuration: number;
  voteDuration: number;
}

export const DEFAULT_ROOM_SETTINGS: RoomSettings = {
  mafiaCount: 1,
  policeCount: 1,
  doctorCount: 1,
  maxPlayers: 8,
  nightDuration: 30,
  dayDuration: 90,
  voteDuration: 30,
};

export interface RoomSummary {
  type?: 'night_result' | 'vote_result' | 'game_start' | 'game_end';
  headline: string;
  detail: string;
  eliminatedUid?: string;
  eliminatedNickname?: string;
  savedByDoctor?: boolean;
  round: number;
}

export interface Room {
  roomId: string;
  roomCode: string;
  hostId: string;
  status: RoomStatus;
  phase: GamePhase;
  round: number;
  matchNumber: number;
  phaseEndsAt: number;
  playerIds: string[];
  playerCount: number;
  settings: RoomSettings;
  lastSummary?: RoomSummary | null;
  winner: 'mafia' | 'citizen' | 'none';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PublicPlayer {
  uid: string;
  nickname: string;
  roomId: string;
  isAlive: boolean;
  isConnected: boolean;
  isHost: boolean;
  hasActed: boolean;
  lastReaction?: string;
  lastReactionAt?: number;
  joinedAt?: unknown;
  lastSeen?: unknown;
}

export interface InvestigationRecord {
  targetId: string;
  targetNickname: string;
  isMafia: boolean;
  round: number;
}

export interface PoliceIntel {
  intelId: string;
  roomId: string;
  matchNumber: number;
  round: number;
  policeUid: string;
  targetId: string;
  targetNickname: string;
  isMafia: boolean;
  createdAt?: unknown;
}

export interface FellowMafiaMember {
  uid: string;
  nickname: string;
}

export interface PlayerSecret {
  uid: string;
  roomId: string;
  role: Role;
  team: Team;
  fellowMafia: FellowMafiaMember[];
  investigations: InvestigationRecord[];
  updatedAt?: unknown;
}

export interface GameAction {
  actionId: string;
  roomId: string;
  matchNumber: number;
  playerId: string;
  actionType: ActionType;
  targetId: string;
  round: number;
  phase: 'night' | 'vote';
  createdAt?: unknown;
}

export interface RoomMessage {
  messageId: string;
  roomId: string;
  senderId: string;
  senderNickname: string;
  text: string;
  channel: 'public' | 'system' | 'dead';
  createdAt?: unknown;
}

export interface MafiaMessage {
  messageId: string;
  roomId: string;
  senderId: string;
  senderNickname: string;
  text: string;
  createdAt?: unknown;
}

export interface PlayerResultEntry {
  uid: string;
  nickname: string;
  role: Role;
  team: Team;
  isAlive: boolean;
  survived: boolean;
}

export interface TimelineEntry {
  round: number;
  phase: string;
  summary: string;
}

export interface GameResult {
  resultId: string;
  roomId: string;
  roomCode: string;
  winner: 'mafia' | 'citizen';
  roundsPlayed: number;
  playerResults: PlayerResultEntry[];
  timeline: TimelineEntry[];
  participantIds: string[];
  endedAt?: unknown;
}

export interface UserProfile {
  uid: string;
  nickname: string;
  activeRoomId: string;
  updatedAt?: unknown;
}

export interface RoleMeta {
  role: Role;
  title: string;
  englishTitle: string;
  team: Team;
  teamLabel: string;
  shortAbility: string;
  description: string;
  image: string;
  accentText: string;
  accentBorder: string;
}

export const ROLE_METADATA: Record<Role, RoleMeta> = {
  mafia: {
    role: 'mafia',
    title: '마피아',
    englishTitle: 'Syndicate Operative',
    team: 'mafia',
    teamLabel: '마피아 팀',
    shortAbility: '밤마다 1명을 지목해 제거합니다.',
    description: '낮에는 선량한 시민으로 위장해 토론에 참여하고, 밤이 되면 동료와 상의해 제거할 대상을 선택하세요.',
    image: '/src/assets/images/role_card_mafia_1797474379822.jpg',
    accentText: 'text-red-400',
    accentBorder: 'border-red-500/40',
  },
  police: {
    role: 'police',
    title: '경찰',
    englishTitle: 'Lead Investigator',
    team: 'citizen',
    teamLabel: '시민 팀',
    shortAbility: '밤마다 1명의 마피아 여부를 조사합니다.',
    description: '밤에 의심스러운 플레이어를 조사해 비밀 수사 기록을 확보하고, 낮 토론에서 시민들을 이끌어 마피아를 색출하세요.',
    image: '/src/assets/images/role_card_police_1797474380192.jpg',
    accentText: 'text-amber-300',
    accentBorder: 'border-amber-400/40',
  },
  doctor: {
    role: 'doctor',
    title: '의사',
    englishTitle: 'Clandestine Surgeon',
    team: 'citizen',
    teamLabel: '시민 팀',
    shortAbility: '밤마다 1명(본인 포함)을 치료해 보호합니다.',
    description: '마피아의 표적이 될 것 같은 플레이어를 밤에 치료하세요. 마피아의 공격과 일치하면 그 밤의 희생자를 구할 수 있습니다.',
    image: '/src/assets/images/role_card_doctor_1797474379479.jpg',
    accentText: 'text-sky-300',
    accentBorder: 'border-sky-400/40',
  },
  citizen: {
    role: 'citizen',
    title: '시민',
    englishTitle: 'Night Citizen',
    team: 'citizen',
    teamLabel: '시민 팀',
    shortAbility: '낮 토론과 투표로 마피아를 찾아냅니다.',
    description: '특수 능력은 없지만 날카로운 추리와 발언 분석, 그리고 결정적인 한 표로 도시를 지킬 수 있습니다.',
    image: '/src/assets/images/role_card_citizen_1797474380731.jpg',
    accentText: 'text-slate-200',
    accentBorder: 'border-slate-400/30',
  },
};

export const REACTION_EMOJIS = ['👍', '👎', '🤔', '😱', '🔍', '🔥'] as const;

export function getRecommendedRoleDistribution(playerCount: number): {
  mafiaCount: number;
  policeCount: number;
  doctorCount: number;
} {
  if (playerCount <= 5) {
    return { mafiaCount: 1, policeCount: 1, doctorCount: 1 };
  }
  if (playerCount <= 8) {
    return { mafiaCount: 2, policeCount: 1, doctorCount: 1 };
  }
  return { mafiaCount: 3, policeCount: 1, doctorCount: 1 };
}
