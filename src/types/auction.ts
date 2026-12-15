import { Timestamp } from 'firebase/firestore';

export type TeamCode = 'MI' | 'CSK' | 'RCB' | 'KKR' | 'DC' | 'PBKS' | 'RR' | 'SRH' | 'GT' | 'LSG';

export type PlayerRole = 'WK' | 'BAT' | 'AR' | 'BOWL';

export type RoomMode = 'mega' | 'mini' | 'movies' | 'motors';
export type RoomVisibility = 'public' | 'private';
export type RoomStatus = 'waiting' | 'live' | 'paused' | 'xi_selection' | 'evaluating' | 'completed';

export interface FranchiseInfo {
  code: TeamCode;
  letter: string;
  city: string;
  name: string;
  tagline: string;
  primaryColor: string;
  secondaryColor: string;
  badgeBg: string;
}

export interface PlayerStats {
  matches: number;
  runs: number;
  batAvg: number;
  strikeRate: number;
  wickets: number;
  economy: number;
  rating: number;
  battingStyle: string;
  bowlingStyle: string;
  specialty: string;
}

export interface SeedPlayerInput {
  playerKey: string;
  name: string;
  role: PlayerRole;
  country: string;
  isOverseas: boolean;
  setOrder: number;
  setName: string;
  basePriceLakhs: number;
  soldPriceLakhs?: number | null;
  soldToTeam?: TeamCode | null;
  status: 'upcoming' | 'retained';
  stats: PlayerStats;
  sortOrder: number;
}

export type TacticalTag =
  | 'Opener'
  | 'Anchor'
  | 'Finisher'
  | 'Powerplay Specialist'
  | 'Middle Enforcer'
  | 'Death Bowler'
  | 'Spin Spearhead'
  | 'All-Round Pivot'
  | 'Impact Sub'
  | 'Showstopper Opener'
  | 'Tentpole Blockbuster'
  | 'Mass Entertainer'
  | 'Multiverse Crossover'
  | 'Critics Darling'
  | 'Festival Headliner'
  | 'Climax Thriller'
  | 'Musical Phenomenon'
  | 'Cult Classic'
  | 'Garage Crown Jewel'
  | 'Track Day Weapon'
  | 'Top Speed Monster'
  | 'Daily Cruiser'
  | 'Off-Road King'
  | 'Weekend Superbike'
  | 'Vintage Collector'
  | 'Street Sleeper'
  | 'Drift Legend';

export interface PlayingXIEntry {
  playerId: string;
  battingOrder: number;
  isCaptain: boolean;
  isViceCaptain: boolean;
  isWicketKeeper: boolean;
  tacticalTag: TacticalTag;
}

export interface LastResolution {
  playerId: string;
  playerName: string;
  role: PlayerRole;
  country: string;
  isOverseas: boolean;
  status: 'sold' | 'unsold';
  priceLakhs: number;
  teamCode: TeamCode | null;
  bidderName: string | null;
  resolvedAtMs: number;
}

export interface AIEvaluationRanking {
  rank: number;
  teamCode: string;
  ownerName: string;
  overallScore: number;
  battingScore: number;
  bowlingScore: number;
  balanceScore: number;
  leadershipScore: number;
  mvpPlayer: string;
  verdictTitle: string;
  verdictSummary: string;
  strengths: string[];
  weaknesses: string[];
}

export interface AIEvaluationResult {
  tournamentHeadline: string;
  overallAnalysis: string;
  rankings: AIEvaluationRanking[];
}

export interface CurrentLotSnapshot {
  id: string;
  playerKey: string;
  name: string;
  role: PlayerRole;
  country: string;
  isOverseas: boolean;
  setName: string;
  basePriceLakhs: number;
  stats: PlayerStats;
}

export interface AuctionRoom {
  id: string;
  code: string;
  mode: RoomMode;
  visibility: RoomVisibility;
  status: RoomStatus;
  bidTimerSeconds: number;
  startingPurseLakhs: number;
  fillBots: boolean;
  playingXiMaxOs: number;
  randomOrder?: boolean;
  nextLotId?: string | null;
  hostUid: string;
  hostName: string;
  hostAiMessagesUsed: number;
  hostAiMessageLimit: number;
  participantUids: string[];
  currentLotId: string | null;
  currentLotSnapshot: CurrentLotSnapshot | null;
  currentBidLakhs: number;
  currentBidderTeam: TeamCode | null;
  currentBidderName: string | null;
  lotEndsAtMs: number | null;
  lastResolution: LastResolution | null;
  aiEvaluation: AIEvaluationResult | null;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface RoomParticipant {
  id: string;
  roomId: string;
  uid: string;
  displayName: string;
  teamCode: TeamCode;
  isHost: boolean;
  isBot: boolean;
  purseRemainingLakhs: number;
  squadCount: number;
  overseasCount: number;
  playingXi: PlayingXIEntry[];
  xiConfirmed: boolean;
  joinedAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface RoomPlayer {
  id: string;
  roomId: string;
  playerKey: string;
  name: string;
  role: PlayerRole;
  country: string;
  isOverseas: boolean;
  setOrder: number;
  setName: string;
  basePriceLakhs: number;
  soldPriceLakhs: number | null;
  soldToTeam: TeamCode | null;
  status: 'upcoming' | 'live' | 'sold' | 'unsold' | 'retained';
  stats: PlayerStats;
  sortOrder: number;
}

export interface AuctionEvent {
  id: string;
  roomId: string;
  eventType: 'bid' | 'sold' | 'unsold' | 'system' | 'xi_confirmed';
  uid: string;
  teamCode: TeamCode | null;
  actorName: string | null;
  playerName: string | null;
  amountLakhs: number | null;
  message: string;
  createdAt?: Timestamp;
}

export interface ChatMessage {
  id: string;
  roomId: string;
  uid: string;
  senderName: string;
  teamCode: TeamCode | null;
  content: string;
  msgType: 'text' | 'reaction';
  createdAt?: Timestamp;
}

export interface HostAIMessage {
  id: string;
  roomId: string;
  uid: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt?: string | Timestamp;
}

export interface SavedRoomRef {
  code: string;
  teamCode: TeamCode;
  mode: RoomMode;
  displayName: string;
  playerId?: string;
  lastVisitedAt: string;
}
