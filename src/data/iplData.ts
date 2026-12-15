import { FranchiseInfo, PlayerRole, PlayerStats, RoomMode, SeedPlayerInput, TacticalTag, TeamCode } from '../types/auction';
import { buildMoviesSeed } from './moviesData';
import { buildMotorsSeed } from './motorsData';

export const FRANCHISES: FranchiseInfo[] = [
  {
    code: 'MI',
    letter: 'M',
    city: 'Mumbai',
    name: 'Mumbai Indians',
    tagline: 'Duniya Hila Denge',
    primaryColor: '#004BA0',
    secondaryColor: '#D1AB3E',
    badgeBg: '#0B5ED7',
  },
  {
    code: 'CSK',
    letter: 'C',
    city: 'Chennai',
    name: 'Chennai Super Kings',
    tagline: 'Whistle Podu',
    primaryColor: '#FDB913',
    secondaryColor: '#0081E9',
    badgeBg: '#EAB308',
  },
  {
    code: 'RCB',
    letter: 'B',
    city: 'Bengaluru',
    name: 'Royal Challengers',
    tagline: 'Play Bold',
    primaryColor: '#EC1C24',
    secondaryColor: '#D4AF37',
    badgeBg: '#DC2626',
  },
  {
    code: 'KKR',
    letter: 'K',
    city: 'Kolkata',
    name: 'Kolkata Knight Riders',
    tagline: 'Korbo Lorbo Jeetbo',
    primaryColor: '#5B21B6',
    secondaryColor: '#EAB308',
    badgeBg: '#6D28D9',
  },
  {
    code: 'DC',
    letter: 'D',
    city: 'Delhi',
    name: 'Delhi Capitals',
    tagline: 'Roar Macha',
    primaryColor: '#0284C7',
    secondaryColor: '#EF4444',
    badgeBg: '#0284C7',
  },
  {
    code: 'PBKS',
    letter: 'P',
    city: 'Punjab',
    name: 'Punjab Kings',
    tagline: 'Sadda Punjab',
    primaryColor: '#E11D48',
    secondaryColor: '#CBD5E1',
    badgeBg: '#E11D48',
  },
  {
    code: 'RR',
    letter: 'R',
    city: 'Rajasthan',
    name: 'Rajasthan Royals',
    tagline: 'Halla Bol',
    primaryColor: '#DB2777',
    secondaryColor: '#1D4ED8',
    badgeBg: '#DB2777',
  },
  {
    code: 'SRH',
    letter: 'H',
    city: 'Hyderabad',
    name: 'Sunrisers Hyderabad',
    tagline: 'Orange Army',
    primaryColor: '#EA580C',
    secondaryColor: '#18181B',
    badgeBg: '#EA580C',
  },
  {
    code: 'GT',
    letter: 'G',
    city: 'Gujarat',
    name: 'Gujarat Titans',
    tagline: 'Aava De',
    primaryColor: '#1E3A5F',
    secondaryColor: '#D4AF37',
    badgeBg: '#1E40AF',
  },
  {
    code: 'LSG',
    letter: 'L',
    city: 'Lucknow',
    name: 'Lucknow Super Giants',
    tagline: 'Ab Apni Baari Hai',
    primaryColor: '#0D9488',
    secondaryColor: '#F97316',
    badgeBg: '#0F766E',
  },
];

export const FRANCHISE_MAP: Record<TeamCode, FranchiseInfo> = Object.fromEntries(
  FRANCHISES.map((f) => [f.code, f])
) as Record<TeamCode, FranchiseInfo>;

export const TACTICAL_TAGS: TacticalTag[] = [
  'Opener',
  'Anchor',
  'Finisher',
  'Powerplay Specialist',
  'Middle Enforcer',
  'Death Bowler',
  'Spin Spearhead',
  'All-Round Pivot',
  'Impact Sub',
];

export const MOVIE_TACTICAL_TAGS: TacticalTag[] = [
  'Showstopper Opener',
  'Tentpole Blockbuster',
  'Mass Entertainer',
  'Multiverse Crossover',
  'Critics Darling',
  'Festival Headliner',
  'Climax Thriller',
  'Musical Phenomenon',
  'Cult Classic',
];

export const MOTOR_TACTICAL_TAGS: TacticalTag[] = [
  'Garage Crown Jewel',
  'Track Day Weapon',
  'Top Speed Monster',
  'Daily Cruiser',
  'Off-Road King',
  'Weekend Superbike',
  'Vintage Collector',
  'Street Sleeper',
  'Drift Legend',
];

export const ROLE_LABELS: Record<PlayerRole, string> = {
  WK: 'Wicket-Keeper',
  BAT: 'Batsman',
  AR: 'All-Rounder',
  BOWL: 'Bowler',
};

export const MOVIE_ROLE_LABELS: Record<PlayerRole, string> = {
  WK: 'Pan-India / Epic',
  BAT: 'Action / Hero',
  AR: 'Sci-Fi / Thriller',
  BOWL: 'Drama / Cult',
};

export const MOVIE_ROLE_SHORT_LABELS: Record<PlayerRole, string> = {
  WK: 'EPIC',
  BAT: 'ACT',
  AR: 'THRL',
  BOWL: 'DRM',
};

export const MOTOR_ROLE_LABELS: Record<PlayerRole, string> = {
  WK: 'Hypercar / Exotic',
  BAT: 'Sports & Muscle',
  AR: 'SUV & Off-Road',
  BOWL: 'Superbike & Moto',
};

export const MOTOR_ROLE_SHORT_LABELS: Record<PlayerRole, string> = {
  WK: 'HYPER',
  BAT: 'SPORT',
  AR: 'SUV',
  BOWL: 'MOTO',
};

export function getRoleLabel(mode: RoomMode | undefined, role: PlayerRole): string {
  if (mode === 'movies') return MOVIE_ROLE_LABELS[role];
  if (mode === 'motors') return MOTOR_ROLE_LABELS[role];
  return ROLE_LABELS[role];
}

export function getRoleShortLabel(mode: RoomMode | undefined, role: PlayerRole): string {
  if (mode === 'movies') return MOVIE_ROLE_SHORT_LABELS[role];
  if (mode === 'motors') return MOTOR_ROLE_SHORT_LABELS[role];
  return role;
}

export function getTacticalTagsForMode(mode: RoomMode | undefined): TacticalTag[] {
  if (mode === 'movies') return MOVIE_TACTICAL_TAGS;
  if (mode === 'motors') return MOTOR_TACTICAL_TAGS;
  return TACTICAL_TAGS;
}

export interface SeatDisplayInfo {
  code: TeamCode;
  shortBadge: string;
  label: string;
  subLabel: string;
  primaryColor: string;
  badgeBg: string;
}

const STUDIO_NAMES: Record<TeamCode, { shortBadge: string; label: string; subLabel: string }> = {
  MI: { shortBadge: 'S1', label: 'Apex Pictures', subLabel: 'Studio 01' },
  CSK: { shortBadge: 'S2', label: 'Crown Studios', subLabel: 'Studio 02' },
  RCB: { shortBadge: 'S3', label: 'Crimson Reel', subLabel: 'Studio 03' },
  KKR: { shortBadge: 'S4', label: 'Noir Cinema', subLabel: 'Studio 04' },
  DC: { shortBadge: 'S5', label: 'Skyline Films', subLabel: 'Studio 05' },
  PBKS: { shortBadge: 'S6', label: 'Ruby Talkies', subLabel: 'Studio 06' },
  RR: { shortBadge: 'S7', label: 'Velvet Frame', subLabel: 'Studio 07' },
  SRH: { shortBadge: 'S8', label: 'Amber Motion', subLabel: 'Studio 08' },
  GT: { shortBadge: 'S9', label: 'Titan Pictures', subLabel: 'Studio 09' },
  LSG: { shortBadge: 'S10', label: 'Emerald Cut', subLabel: 'Studio 10' },
};

const GARAGE_NAMES: Record<TeamCode, { shortBadge: string; label: string; subLabel: string }> = {
  MI: { shortBadge: 'G1', label: 'Apex Performance', subLabel: 'Garage 01' },
  CSK: { shortBadge: 'G2', label: 'Velocity Works', subLabel: 'Garage 02' },
  RCB: { shortBadge: 'G3', label: 'Redline Speedshop', subLabel: 'Garage 03' },
  KKR: { shortBadge: 'G4', label: 'Turbo Dynamics', subLabel: 'Garage 04' },
  DC: { shortBadge: 'G5', label: 'Octane Garage', subLabel: 'Garage 05' },
  PBKS: { shortBadge: 'G6', label: 'Nitro Motosport', subLabel: 'Garage 06' },
  RR: { shortBadge: 'G7', label: 'Monaco Classics', subLabel: 'Garage 07' },
  SRH: { shortBadge: 'G8', label: 'Torque Customs', subLabel: 'Garage 08' },
  GT: { shortBadge: 'G9', label: 'Titan Supercars', subLabel: 'Garage 09' },
  LSG: { shortBadge: 'G10', label: 'Overdrive Hub', subLabel: 'Garage 10' },
};

export function getSeatInfo(teamCode: TeamCode, mode: RoomMode | undefined): SeatDisplayInfo {
  const f = FRANCHISE_MAP[teamCode];
  if (mode === 'movies') {
    const s = STUDIO_NAMES[teamCode];
    return {
      code: teamCode,
      shortBadge: s.shortBadge,
      label: s.label,
      subLabel: s.subLabel,
      primaryColor: f.primaryColor,
      badgeBg: f.badgeBg,
    };
  }
  if (mode === 'motors') {
    const g = GARAGE_NAMES[teamCode];
    return {
      code: teamCode,
      shortBadge: g.shortBadge,
      label: g.label,
      subLabel: g.subLabel,
      primaryColor: f.primaryColor,
      badgeBg: f.badgeBg,
    };
  }
  return {
    code: teamCode,
    shortBadge: f.letter,
    label: f.name,
    subLabel: f.city,
    primaryColor: f.primaryColor,
    badgeBg: f.badgeBg,
  };
}

export function getModeLabel(mode: RoomMode | undefined): string {
  if (mode === 'motors') return 'Cars & Bikes (260+ Motors)';
  if (mode === 'movies') return 'Movies Auction (345+ Films)';
  if (mode === 'mini') return 'Mini Auction 2027';
  return 'Mega Auction';
}

interface RawPlayerDef {
  key: string;
  name: string;
  role: PlayerRole;
  country: string;
  setOrder: number;
  setName: string;
  baseLakhs: number;
  retainedBy?: TeamCode;
  retainedLakhs?: number;
  stats: PlayerStats;
}

const p = (
  key: string,
  name: string,
  role: PlayerRole,
  country: string,
  setOrder: number,
  setName: string,
  baseLakhs: number,
  rating: number,
  matches: number,
  runs: number,
  batAvg: number,
  strikeRate: number,
  wickets: number,
  economy: number,
  battingStyle: string,
  bowlingStyle: string,
  specialty: string,
  retainedBy?: TeamCode,
  retainedLakhs?: number
): RawPlayerDef => ({
  key,
  name,
  role,
  country,
  setOrder,
  setName,
  baseLakhs,
  retainedBy,
  retainedLakhs,
  stats: {
    matches,
    runs,
    batAvg,
    strikeRate,
    wickets,
    economy,
    rating,
    battingStyle,
    bowlingStyle,
    specialty,
  },
});

const RAW_PLAYER_CATALOG: RawPlayerDef[] = [
  // SET 1: MARQUEE BATTERS & SUPERSTARS
  p('vkohli', 'Virat Kohli', 'BAT', 'IND', 1, 'Marquee Stars', 200, 96, 252, 8004, 38.7, 132.0, 4, 8.8, 'Right-hand', 'Right-arm medium', 'Chase Master / Opener', 'RCB', 2100),
  p('rsharma', 'Rohit Sharma', 'BAT', 'IND', 1, 'Marquee Stars', 200, 93, 257, 6628, 29.7, 131.1, 15, 8.0, 'Right-hand', 'Right-arm offbreak', 'Powerplay Captain', 'MI', 1630),
  p('jbumrah', 'Jasprit Bumrah', 'BOWL', 'IND', 1, 'Marquee Stars', 200, 98, 133, 69, 11.5, 98.0, 165, 7.3, 'Right-hand', 'Right-arm fast', 'Death & Powerplay Ace', 'MI', 1800),
  p('rashid', 'Rashid Khan', 'AR', 'AFG', 1, 'Marquee Stars', 200, 95, 121, 545, 14.3, 137.3, 149, 6.82, 'Right-hand', 'Legbreak googly', 'Middle-Overs Strike Spinner', 'GT', 1800),
  p('hklassen', 'Heinrich Klaasen', 'WK', 'SA', 1, 'Marquee Stars', 200, 94, 35, 993, 38.2, 168.3, 0, 0, 'Right-hand', 'N/A', 'Spin Destroyer / Finisher', 'SRH', 2300),
  p('skyadav', 'Suryakumar Yadav', 'BAT', 'IND', 1, 'Marquee Stars', 200, 95, 150, 3594, 32.4, 145.3, 0, 0, 'Right-hand', 'Right-arm offbreak', '360 Middle-Order Enforcer', 'MI', 1635),
  p('hpandya', 'Hardik Pandya', 'AR', 'IND', 1, 'Marquee Stars', 200, 93, 137, 2525, 28.7, 145.6, 64, 9.1, 'Right-hand', 'Right-arm fast-medium', 'Pace All-Rounder / Finisher', 'MI', 1635),
  p('pcummins', 'Pat Cummins', 'BOWL', 'AUS', 1, 'Marquee Stars', 200, 92, 58, 515, 18.4, 150.1, 63, 8.75, 'Right-hand', 'Right-arm fast', 'Tactical Pace Leader', 'SRH', 1800),
  p('npooran', 'Nicholas Pooran', 'WK', 'WI', 1, 'Marquee Stars', 200, 93, 76, 1769, 32.2, 162.3, 0, 0, 'Left-hand', 'N/A', 'Explosive Left-Hand Finisher', 'LSG', 2100),
  p('jbuttler', 'Jos Buttler', 'WK', 'ENG', 1, 'Marquee Stars', 200, 94, 107, 3582, 38.1, 147.5, 0, 0, 'Right-hand', 'N/A', 'Powerplay Centuries Specialist'),
  p('rpant', 'Rishabh Pant', 'WK', 'IND', 1, 'Marquee Stars', 200, 93, 111, 3284, 35.3, 148.9, 0, 0, 'Left-hand', 'N/A', 'Aggressive Captain-Keeper'),
  p('siyer', 'Shreyas Iyer', 'BAT', 'IND', 1, 'Marquee Stars', 200, 90, 115, 3127, 32.2, 127.5, 0, 0, 'Right-hand', 'Legbreak', 'Spin-Hitting Anchor & Captain'),
  p('klrahul', 'KL Rahul', 'WK', 'IND', 1, 'Marquee Stars', 200, 91, 132, 4683, 45.5, 134.6, 0, 0, 'Right-hand', 'N/A', 'High-Average Opener / Anchor'),
  p('mstarc', 'Mitchell Starc', 'BOWL', 'AUS', 1, 'Marquee Stars', 200, 90, 41, 104, 13.0, 96.0, 51, 8.21, 'Left-hand', 'Left-arm fast', 'New-Ball Swing & Yorker'),
  p('arshdeep', 'Arshdeep Singh', 'BOWL', 'IND', 1, 'Marquee Stars', 200, 90, 65, 29, 7.2, 74.0, 76, 9.0, 'Left-hand', 'Left-arm medium-fast', 'Left-Arm Death Specialist'),
  p('ychahal', 'Yuzvendra Chahal', 'BOWL', 'IND', 1, 'Marquee Stars', 200, 91, 160, 37, 5.3, 44.0, 205, 7.84, 'Right-hand', 'Legbreak googly', 'All-Time IPL Wicket Leader'),

  // SET 2: MARQUEE RETAINED CORES & ELITE BATTERS
  p('sgill', 'Shubman Gill', 'BAT', 'IND', 2, 'Capped Batters 1', 200, 93, 103, 3216, 37.8, 135.7, 0, 0, 'Right-hand', 'Right-arm offbreak', 'Stylish Anchor Opener', 'GT', 1650),
  p('yjaiswal', 'Yashasvi Jaiswal', 'BAT', 'IND', 2, 'Capped Batters 1', 200, 92, 52, 1607, 32.8, 150.6, 0, 0, 'Left-hand', 'Legbreak', 'Fearless Powerplay Opener', 'RR', 1800),
  p('rgaiwad', 'Ruturaj Gaikwad', 'BAT', 'IND', 2, 'Capped Batters 1', 200, 91, 66, 2380, 41.7, 136.9, 0, 0, 'Right-hand', 'Right-arm offbreak', 'Classical Top-Order Anchor', 'CSK', 1800),
  p('rpatidar', 'Rajat Patidar', 'BAT', 'IND', 2, 'Capped Batters 1', 150, 88, 27, 799, 34.7, 158.8, 0, 0, 'Right-hand', 'Right-arm offbreak', 'Middle-Overs Spin Crusher', 'RCB', 1100),
  p('tvarma', 'Tilak Varma', 'BAT', 'IND', 2, 'Capped Batters 1', 150, 89, 38, 1156, 39.9, 146.3, 0, 0, 'Left-hand', 'Right-arm offbreak', 'Composed Middle-Order Lefty', 'MI', 800),
  p('abhishek', 'Abhishek Sharma', 'AR', 'IND', 2, 'Capped Batters 1', 150, 91, 63, 1377, 25.5, 155.2, 11, 8.9, 'Left-hand', 'Slow left-arm orthodox', 'Hyper-Aggressive Opener', 'SRH', 1400),
  p('theads', 'Travis Head', 'BAT', 'AUS', 2, 'Capped Batters 1', 200, 93, 25, 772, 35.1, 173.9, 2, 9.5, 'Left-hand', 'Right-arm offbreak', 'Powerplay Blitz Opener', 'SRH', 1400),
  p('ssamson', 'Sanju Samson', 'WK', 'IND', 2, 'Capped Batters 1', 200, 91, 167, 4419, 30.7, 138.9, 0, 0, 'Right-hand', 'N/A', 'Dynamic Top-Order Keeper', 'RR', 1800),
  p('rinku', 'Rinku Singh', 'BAT', 'IND', 2, 'Capped Batters 1', 150, 89, 46, 893, 30.8, 143.3, 0, 0, 'Left-hand', 'Right-arm offbreak', 'Ice-Cold Death Finisher', 'KKR', 1300),
  p('sdube', 'Shivam Dube', 'AR', 'IND', 2, 'Capped Batters 1', 150, 89, 65, 1502, 29.5, 146.7, 5, 9.8, 'Left-hand', 'Right-arm medium', 'Six-Hitting Spin Enforcer', 'CSK', 1200),
  p('sai', 'Sai Sudharsan', 'BAT', 'IND', 2, 'Capped Batters 1', 150, 88, 25, 1034, 47.0, 139.2, 0, 0, 'Left-hand', 'Legbreak', 'High-Consistency Left-Hander', 'GT', 850),
  p('fduplessis', 'Faf du Plessis', 'BAT', 'SA', 2, 'Capped Batters 1', 200, 88, 145, 4571, 35.9, 136.4, 0, 0, 'Right-hand', 'Legbreak', 'Veteran Opener & Fielder'),
  p('dconway', 'Devon Conway', 'WK', 'NZ', 2, 'Capped Batters 1', 200, 88, 23, 924, 48.6, 141.3, 0, 0, 'Left-hand', 'N/A', 'Composed Left-Hand Opener'),
  p('psalt', 'Phil Salt', 'WK', 'ENG', 2, 'Capped Batters 1', 200, 90, 21, 653, 34.4, 175.5, 0, 0, 'Right-hand', 'N/A', 'Explosive Keeper-Opener'),
  p('jfraser', 'Jake Fraser-McGurk', 'BAT', 'AUS', 2, 'Capped Batters 1', 200, 86, 9, 330, 36.7, 234.0, 0, 0, 'Right-hand', 'N/A', 'Ultra-Aggressive Powerplay Striker'),
  p('dmiller', 'David Miller', 'BAT', 'SA', 2, 'Capped Batters 1', 150, 88, 130, 2924, 36.5, 139.2, 0, 0, 'Left-hand', 'Right-arm offbreak', 'Experienced Middle-Order Finisher'),
  p('shety', 'Shimron Hetmyer', 'BAT', 'WI', 2, 'Capped Batters 1', 150, 87, 72, 1243, 32.7, 153.1, 0, 0, 'Left-hand', 'N/A', 'Lower-Order Power Hitter', 'RR', 1100),
  p('tStubbs', 'Tristan Stubbs', 'BAT', 'SA', 2, 'Capped Batters 1', 150, 88, 18, 405, 40.5, 174.6, 4, 8.1, 'Right-hand', 'Right-arm offbreak', 'Versatile Finisher / Part-Time Spin', 'DC', 1000),
  p('dwarner', 'David Warner', 'BAT', 'AUS', 2, 'Capped Batters 1', 200, 87, 184, 6565, 40.5, 139.7, 0, 0, 'Left-hand', 'Legbreak', 'Legendary IPL Run-Scorer'),
  p('kwilliamson', 'Kane Williamson', 'BAT', 'NZ', 2, 'Capped Batters 1', 200, 85, 79, 2128, 35.5, 125.6, 0, 0, 'Right-hand', 'Right-arm offbreak', 'Calm Tactical Anchor'),
  p('rthripathi', 'Rahul Tripathi', 'BAT', 'IND', 2, 'Capped Batters 1', 75, 83, 95, 2236, 26.9, 139.3, 0, 0, 'Right-hand', 'Right-arm medium', 'Busy No.3 Attacker'),
  p('vvenkatesh', 'Venkatesh Iyer', 'AR', 'IND', 2, 'Capped Batters 1', 200, 88, 51, 1326, 31.6, 137.1, 3, 9.7, 'Left-hand', 'Right-arm medium', 'Clutch Playoff Left-Hander'),
  p('nwadhera', 'Nehal Wadhera', 'BAT', 'IND', 2, 'Capped Batters 1', 75, 81, 20, 350, 23.3, 140.0, 0, 0, 'Left-hand', 'Legbreak', 'Crisp Left-Hand Middle Batter'),
  p('angkrish', 'Angkrish Raghuvanshi', 'BAT', 'IND', 2, 'Capped Batters 1', 50, 80, 10, 163, 23.3, 155.2, 0, 0, 'Right-hand', 'Slow left-arm', 'Fearless Young Top-Order Batter'),

  // SET 3: ALL-ROUNDERS
  p('rjadeja', 'Ravindra Jadeja', 'AR', 'IND', 3, 'All-Rounders', 200, 92, 240, 2959, 27.4, 129.7, 160, 7.62, 'Left-hand', 'Slow left-arm orthodox', '3D Left-Arm All-Rounder', 'CSK', 1800),
  p('snarine', 'Sunil Narine', 'AR', 'WI', 3, 'All-Rounders', 200, 94, 177, 1534, 17.6, 165.8, 180, 6.73, 'Left-hand', 'Right-arm offbreak', 'Mystery Spin + Pinch Opener', 'KKR', 1200),
  p('arussell', 'Andre Russell', 'AR', 'WI', 3, 'All-Rounders', 200, 93, 127, 2484, 29.2, 174.9, 115, 9.3, 'Right-hand', 'Right-arm fast', 'Destructive Finisher & Death Bowler', 'KKR', 1200),
  p('apatek', 'Axar Patel', 'AR', 'IND', 3, 'All-Rounders', 200, 92, 150, 1653, 21.5, 130.9, 123, 7.28, 'Left-hand', 'Slow left-arm orthodox', 'Economical Spin & Floater', 'DC', 1650),
  p('cgreen', 'Cameron Green', 'AR', 'AUS', 3, 'All-Rounders', 200, 89, 29, 707, 41.6, 153.7, 16, 9.1, 'Right-hand', 'Right-arm fast-medium', 'Tall Top-Order Pace All-Rounder'),
  p('scurran', 'Sam Curran', 'AR', 'ENG', 3, 'All-Rounders', 200, 87, 59, 883, 25.2, 136.5, 58, 9.6, 'Left-hand', 'Left-arm medium-fast', 'Left-Arm Swing & Middle Batter'),
  p('gmaxwell', 'Glenn Maxwell', 'AR', 'AUS', 3, 'All-Rounders', 200, 88, 134, 2771, 24.7, 156.7, 37, 8.3, 'Right-hand', 'Right-arm offbreak', 'High-Impact Middle-Overs Blaster'),
  p('llivingstone', 'Liam Livingstone', 'AR', 'ENG', 3, 'All-Rounders', 200, 87, 39, 939, 28.5, 162.5, 11, 8.8, 'Right-hand', 'Legbreak / Offbreak', 'Dual-Spin Power Finisher'),
  p('mstoinis', 'Marcus Stoinis', 'AR', 'AUS', 3, 'All-Rounders', 200, 88, 96, 1866, 28.3, 142.0, 43, 9.5, 'Right-hand', 'Right-arm medium', 'Heavy-Hitting Seam All-Rounder'),
  p('mmarsh', 'Mitchell Marsh', 'AR', 'AUS', 3, 'All-Rounders', 200, 86, 42, 665, 19.6, 136.3, 37, 8.6, 'Right-hand', 'Right-arm fast-medium', 'Explosive Top-3 All-Rounder'),
  p('wsundar', 'Washington Sundar', 'AR', 'IND', 3, 'All-Rounders', 200, 84, 60, 378, 14.0, 116.3, 37, 7.55, 'Left-hand', 'Right-arm offbreak', 'Powerplay Off-Spin Specialist'),
  p('nreddy', 'Nitish Kumar Reddy', 'AR', 'IND', 3, 'All-Rounders', 150, 87, 15, 303, 33.7, 142.9, 3, 11.6, 'Right-hand', 'Right-arm medium', 'Emerging Indian Pace All-Rounder', 'SRH', 600),
  p('rparag', 'Riyan Parag', 'AR', 'IND', 3, 'All-Rounders', 150, 89, 70, 1173, 24.4, 135.1, 4, 10.1, 'Right-hand', 'Legbreak', 'Explosive No.4 & Handy Spin', 'RR', 1400),
  p('ashwin', 'Ravichandran Ashwin', 'AR', 'IND', 3, 'All-Rounders', 200, 87, 212, 800, 13.8, 118.2, 180, 7.12, 'Right-hand', 'Right-arm offbreak', 'Tactical Mastermind Spinner'),
  p('kpandya', 'Krunal Pandya', 'AR', 'IND', 3, 'All-Rounders', 200, 85, 127, 1647, 22.0, 132.8, 76, 7.36, 'Left-hand', 'Slow left-arm orthodox', 'Darting Left-Arm Control'),
  p('rtetewatia', 'Rahul Tewatia', 'AR', 'IND', 3, 'All-Rounders', 100, 84, 93, 1013, 28.9, 134.9, 32, 7.92, 'Left-hand', 'Legbreak', 'Last-Over Chase Finisher', 'GT', 400),
  p('wjack', 'Will Jacks', 'AR', 'ENG', 3, 'All-Rounders', 200, 86, 8, 230, 32.9, 175.6, 2, 10.5, 'Right-hand', 'Right-arm offbreak', 'Explosive Top-Order + Off-Spin'),
  p('mjansen', 'Marco Jansen', 'AR', 'SA', 3, 'All-Rounders', 125, 86, 21, 66, 11.0, 117.9, 20, 9.5, 'Right-hand', 'Left-arm fast', 'Extra Bounce Left-Arm Pacer'),
  p('azmat', 'Azmatullah Omarzai', 'AR', 'AFG', 3, 'All-Rounders', 150, 83, 7, 42, 10.5, 127.3, 4, 8.85, 'Right-hand', 'Right-arm fast-medium', 'Swing Bowler & Clean Striker'),
  p('rshepherd', 'Romario Shepherd', 'AR', 'WI', 3, 'All-Rounders', 150, 82, 10, 115, 28.8, 182.5, 4, 11.6, 'Right-hand', 'Right-arm fast-medium', 'Lower-Order Death Slogger'),
  p('dshanaka', 'Dasun Shanaka', 'AR', 'SL', 3, 'All-Rounders', 75, 79, 3, 26, 13.0, 100.0, 0, 0, 'Right-hand', 'Right-arm medium', 'International T20 All-Rounder'),
  p('srk', 'Shahrukh Khan', 'AR', 'IND', 3, 'All-Rounders', 100, 82, 40, 553, 20.5, 141.4, 0, 0, 'Right-hand', 'Right-arm offbreak', 'Lower-Order Six Hitter', 'GT', 400),
  p('ashutosh', 'Ashutosh Sharma', 'AR', 'IND', 3, 'All-Rounders', 50, 83, 11, 189, 27.0, 167.3, 0, 0, 'Right-hand', 'N/A', 'Fearless Death-Overs Finisher'),
  p('nsindhu', 'Nishant Sindhu', 'AR', 'IND', 3, 'All-Rounders', 30, 76, 4, 35, 17.5, 125.0, 2, 8.2, 'Left-hand', 'Slow left-arm orthodox', 'Domestic All-Round Prospect'),
  p('rbawa', 'Raj Bawa', 'AR', 'IND', 3, 'All-Rounders', 30, 75, 2, 11, 5.5, 78.6, 0, 0, 'Left-hand', 'Right-arm medium-fast', 'U19 World Cup All-Rounder'),

  // SET 4: WICKET-KEEPERS
  p('ikishan', 'Ishan Kishan', 'WK', 'IND', 4, 'Wicket-Keepers', 200, 89, 105, 2644, 28.4, 135.9, 0, 0, 'Left-hand', 'N/A', 'Attacking Left-Hand Opener'),
  p('jsharma', 'Jitesh Sharma', 'WK', 'IND', 4, 'Wicket-Keepers', 100, 84, 40, 730, 22.8, 151.1, 0, 0, 'Right-hand', 'N/A', '360 Finisher-Keeper'),
  p('djurel', 'Dhruv Jurel', 'WK', 'IND', 4, 'Wicket-Keepers', 150, 86, 27, 347, 23.1, 151.5, 0, 0, 'Right-hand', 'N/A', 'Calm Death-Overs Keeper', 'RR', 1400),
  p('qdekock', 'Quinton de Kock', 'WK', 'SA', 4, 'Wicket-Keepers', 200, 88, 107, 3157, 31.3, 134.2, 0, 0, 'Left-hand', 'N/A', 'Experienced Left-Hand Keeper-Opener'),
  p('rgurbaz', 'Rahmanullah Gurbaz', 'WK', 'AFG', 4, 'Wicket-Keepers', 200, 84, 14, 289, 22.2, 133.8, 0, 0, 'Right-hand', 'N/A', 'Fearless Afghan Opener-Keeper'),
  p('msdhoni', 'MS Dhoni', 'WK', 'IND', 4, 'Wicket-Keepers', 200, 91, 264, 5243, 39.1, 137.5, 0, 0, 'Right-hand', 'Right-arm medium', 'Iconic Finisher & Master Tactician', 'CSK', 400),
  p('psingh', 'Prabhsimran Singh', 'WK', 'IND', 4, 'Wicket-Keepers', 100, 84, 34, 756, 22.2, 146.2, 0, 0, 'Right-hand', 'N/A', 'Powerplay Blaster Keeper', 'PBKS', 400),
  p('aparel', 'Abishek Porel', 'WK', 'IND', 4, 'Wicket-Keepers', 75, 83, 18, 360, 27.7, 154.5, 0, 0, 'Left-hand', 'N/A', 'Dynamic Left-Hand Keeper', 'DC', 400),
  p('arawat', 'Anuj Rawat', 'WK', 'IND', 4, 'Wicket-Keepers', 30, 77, 24, 318, 19.9, 121.4, 0, 0, 'Left-hand', 'N/A', 'Left-Hand Backup Keeper'),
  p('ksbharat', 'KS Bharat', 'WK', 'IND', 4, 'Wicket-Keepers', 50, 77, 10, 199, 28.4, 122.1, 0, 0, 'Right-hand', 'N/A', 'Safe Glovework & Anchor'),
  p('rminz', 'Robin Minz', 'WK', 'IND', 4, 'Wicket-Keepers', 30, 75, 5, 85, 21.2, 148.0, 0, 0, 'Left-hand', 'N/A', 'Hard-Hitting Jharkhand Keeper'),
  p('jingles', 'Josh Inglis', 'WK', 'AUS', 4, 'Wicket-Keepers', 200, 85, 18, 460, 30.6, 158.0, 0, 0, 'Right-hand', 'N/A', 'Rapid Middle-Order Keeper'),
  p('ricketts', 'Ryan Rickelton', 'WK', 'SA', 4, 'Wicket-Keepers', 100, 83, 14, 390, 30.0, 152.0, 0, 0, 'Left-hand', 'N/A', 'In-Form Left-Hand Keeper-Opener'),

  // SET 5: FAST BOWLERS
  p('msiraj', 'Mohammed Siraj', 'BOWL', 'IND', 5, 'Fast Bowlers 1', 200, 89, 93, 109, 12.1, 91.6, 93, 8.65, 'Right-hand', 'Right-arm fast', 'New-Ball Seam & Aggression'),
  p('mshami', 'Mohammed Shami', 'BOWL', 'IND', 5, 'Fast Bowlers 1', 200, 91, 110, 74, 6.2, 83.1, 127, 8.44, 'Right-hand', 'Right-arm fast', 'Powerplay Seam Perfectionist'),
  p('krabada', 'Kagiso Rabada', 'BOWL', 'SA', 5, 'Fast Bowlers 1', 200, 90, 80, 206, 11.4, 103.5, 117, 8.48, 'Left-hand', 'Right-arm fast', 'Strike Pace & Bounce'),
  p('jhazlewood', 'Josh Hazlewood', 'BOWL', 'AUS', 5, 'Fast Bowlers 1', 200, 91, 27, 19, 9.5, 76.0, 35, 8.06, 'Left-hand', 'Right-arm fast-medium', 'Relentless Line & Length'),
  p('tboult', 'Trent Boult', 'BOWL', 'NZ', 5, 'Fast Bowlers 1', 200, 92, 104, 85, 10.6, 104.9, 121, 8.29, 'Right-hand', 'Left-arm fast-medium', 'First-Over Wicket Specialist'),
  p('mpathirana', 'Matheesha Pathirana', 'BOWL', 'SL', 5, 'Fast Bowlers 1', 200, 90, 20, 0, 0, 0, 34, 7.88, 'Right-hand', 'Right-arm sling-fast', 'Sling-Action Death Yorker King', 'CSK', 1300),
  p('myadav', 'Mayank Yadav', 'BOWL', 'IND', 5, 'Fast Bowlers 1', 150, 87, 4, 0, 0, 0, 7, 6.98, 'Right-hand', 'Right-arm express-fast', '155+ kmph Express Pace', 'LSG', 1100),
  p('hrana', 'Harshit Rana', 'BOWL', 'IND', 5, 'Fast Bowlers 1', 100, 87, 21, 2, 2.0, 66.7, 25, 9.05, 'Right-hand', 'Right-arm fast', 'Aggressive Middle & Death Seam', 'KKR', 400),
  p('spatil', 'Sandeep Sharma', 'BOWL', 'IND', 5, 'Fast Bowlers 1', 100, 86, 127, 54, 9.0, 75.0, 137, 7.88, 'Right-hand', 'Right-arm medium', 'Swing + Slow Yorker Craftsman', 'RR', 400),
  p('tnatarajan', 'T Natarajan', 'BOWL', 'IND', 5, 'Fast Bowlers 1', 200, 87, 61, 3, 3.0, 60.0, 67, 8.83, 'Left-hand', 'Left-arm medium-fast', 'Pinpoint Death Yorker Specialist'),
  p('hpatel', 'Harshal Patel', 'BOWL', 'IND', 5, 'Fast Bowlers 1', 200, 88, 106, 257, 9.5, 121.2, 135, 8.74, 'Right-hand', 'Right-arm medium', 'Purple Cap Slower-Ball Ace'),
  p('bkuamr', 'Bhuvneshwar Kumar', 'BOWL', 'IND', 5, 'Fast Bowlers 1', 200, 88, 176, 306, 8.7, 95.3, 181, 7.56, 'Right-hand', 'Right-arm medium-fast', 'Swing & Economy Legend'),
  p('dchahar', 'Deepak Chahar', 'BOWL', 'IND', 5, 'Fast Bowlers 1', 200, 86, 81, 80, 11.4, 131.1, 77, 7.98, 'Right-hand', 'Right-arm medium', 'Powerplay Swing Specialist'),
  p('pkrishna', 'Prasidh Krishna', 'BOWL', 'IND', 5, 'Fast Bowlers 1', 200, 87, 51, 9, 4.5, 45.0, 49, 8.92, 'Right-hand', 'Right-arm fast', 'Hit-the-Deck Seam & Bounce'),
  p('akamboj', 'Anshul Kamboj', 'BOWL', 'IND', 5, 'Fast Bowlers 1', 30, 80, 3, 2, 2.0, 100.0, 2, 11.4, 'Right-hand', 'Right-arm medium-fast', 'Hard-Length Domestic Pacer'),
  p('varora', 'Vaibhav Arora', 'BOWL', 'IND', 5, 'Fast Bowlers 1', 30, 82, 21, 6, 3.0, 60.0, 19, 9.18, 'Right-hand', 'Right-arm fast-medium', 'New-Ball Outswing Pacer'),
  p('ythakur', 'Yash Thakur', 'BOWL', 'IND', 5, 'Fast Bowlers 1', 30, 80, 19, 0, 0, 0, 24, 9.8, 'Right-hand', 'Right-arm medium-fast', '5-Wicket Haul Seam Option'),
  p('kjamieson', 'Kyle Jamieson', 'BOWL', 'NZ', 5, 'Fast Bowlers 1', 150, 82, 9, 65, 16.3, 118.2, 9, 9.6, 'Right-hand', 'Right-arm fast-medium', '6ft 8in Steep Bounce'),
  p('jarcher', 'Jofra Archer', 'BOWL', 'ENG', 5, 'Fast Bowlers 1', 200, 90, 40, 199, 14.2, 154.3, 48, 7.43, 'Right-hand', 'Right-arm express-fast', '95mph Express Strike Pacer'),
  p('anortje', 'Anrich Nortje', 'BOWL', 'SA', 5, 'Fast Bowlers 1', 200, 86, 46, 49, 9.8, 98.0, 60, 8.96, 'Right-hand', 'Right-arm express-fast', 'High-Pace Enforcer'),
  p('nellis', 'Nathan Ellis', 'BOWL', 'AUS', 5, 'Fast Bowlers 1', 125, 84, 16, 19, 6.3, 90.5, 18, 8.6, 'Right-hand', 'Right-arm fast-medium', 'Change-of-Pace Death Specialist'),
  p('mhenry', 'Matt Henry', 'BOWL', 'NZ', 5, 'Fast Bowlers 1', 150, 85, 6, 12, 6.0, 100.0, 5, 9.1, 'Right-hand', 'Right-arm fast-medium', 'Consistent Seam & Swing'),
  p('gsingh', 'Gurjapneet Singh', 'BOWL', 'IND', 5, 'Fast Bowlers 1', 30, 77, 8, 5, 5.0, 85.0, 11, 7.8, 'Right-hand', 'Left-arm fast-medium', 'Tall Tamil Nadu Left-Arm Pacer'),
  p('pyadav', 'Prince Yadav', 'BOWL', 'IND', 5, 'Fast Bowlers 1', 30, 77, 10, 8, 4.0, 92.0, 14, 7.9, 'Right-hand', 'Right-arm fast-medium', 'Skiddy Yorker Specialist'),

  // SET 6: SPINNERS
  p('klyadav', 'Kuldeep Yadav', 'BOWL', 'IND', 6, 'Spinners', 200, 92, 84, 183, 14.1, 86.3, 87, 8.13, 'Left-hand', 'Left-arm wrist-spin', 'Left-Arm Wrist-Spin Match Winner', 'DC', 1325),
  p('vchakravarthy', 'Varun Chakaravarthy', 'BOWL', 'IND', 6, 'Spinners', 200, 91, 71, 24, 6.0, 60.0, 83, 7.56, 'Right-hand', 'Legbreak / Mystery', 'Mystery Carrom & Googly Ace', 'KKR', 1200),
  p('rbishnoi', 'Ravi Bishnoi', 'BOWL', 'IND', 6, 'Spinners', 150, 88, 66, 33, 6.6, 84.6, 63, 7.77, 'Right-hand', 'Legbreak googly', 'Fast Skid Googly Spinner', 'LSG', 1100),
  p('noor', 'Noor Ahmad', 'BOWL', 'AFG', 6, 'Spinners', 200, 89, 23, 21, 7.0, 105.0, 24, 8.04, 'Right-hand', 'Left-arm wrist-spin', 'Left-Arm Chinaman Strike Weapon'),
  p('whasaranga', 'Wanindu Hasaranga', 'AR', 'SL', 6, 'Spinners', 200, 88, 26, 72, 9.0, 109.1, 35, 8.13, 'Right-hand', 'Legbreak googly', 'Wicket-Taking Leg-Spinner'),
  p('mtheekshana', 'Maheesh Theekshana', 'BOWL', 'SL', 6, 'Spinners', 200, 86, 27, 7, 7.0, 100.0, 25, 7.66, 'Right-hand', 'Right-arm offbreak', 'Powerplay Mystery Spinner'),
  p('azampa', 'Adam Zampa', 'BOWL', 'AUS', 6, 'Spinners', 200, 87, 20, 13, 6.5, 68.4, 29, 8.14, 'Right-hand', 'Legbreak', 'International T20 Leg-Spin Ace'),
  p('rsharma_s', 'Rahul Chahar', 'BOWL', 'IND', 6, 'Spinners', 100, 83, 78, 130, 10.8, 101.6, 75, 7.72, 'Right-hand', 'Legbreak', 'High-Arm-Speed Leg-Spinner'),
  p('rkishore', 'R Sai Kishore', 'BOWL', 'IND', 6, 'Spinners', 75, 83, 10, 13, 13.0, 216.7, 13, 8.32, 'Left-hand', 'Slow left-arm orthodox', 'Tall Aggressive Left-Arm Spinner'),
  p('suyash', 'Suyash Sharma', 'BOWL', 'IND', 6, 'Spinners', 30, 80, 13, 0, 0, 0, 10, 8.64, 'Right-hand', 'Legbreak googly', 'Skiddy Wrist-Spin Impact Sub'),
  p('mmarkan', 'Mayank Markande', 'BOWL', 'IND', 6, 'Spinners', 30, 80, 37, 48, 9.6, 87.3, 37, 8.88, 'Right-hand', 'Legbreak', 'Middle-Overs Googly Threat'),
  p('ksharma', 'Karn Sharma', 'BOWL', 'IND', 6, 'Spinners', 50, 79, 84, 350, 14.0, 114.4, 76, 8.38, 'Left-hand', 'Legbreak', 'Veteran Title-Winning Leggie'),
  p('mghazanfar', 'Allah Ghazanfar', 'BOWL', 'AFG', 6, 'Spinners', 75, 82, 8, 10, 5.0, 110.0, 14, 6.6, 'Right-hand', 'Right-arm offbreak', 'Teenage Afghan Mystery Spinner'),
  p('vngam', 'Vipraj Nigam', 'AR', 'IND', 6, 'Spinners', 30, 79, 12, 140, 20.0, 152.0, 16, 7.4, 'Right-hand', 'Legbreak', 'Wrist-Spin + Lower-Order Hitting'),

  // SET 7: UNCAPPED & EMERGING STARS
  p('parya', 'Priyansh Arya', 'BAT', 'IND', 7, 'Uncapped Gems', 30, 81, 14, 480, 36.9, 178.0, 0, 0, 'Left-hand', 'N/A', '6-Sixes-in-an-Over Left Opener'),
  p('skhan', 'Sarfaraz Khan', 'BAT', 'IND', 7, 'Uncapped Gems', 75, 81, 50, 585, 22.5, 130.6, 0, 0, 'Right-hand', 'Legbreak', 'Scoop & Sweep Spin Specialist'),
  p('srutherford', 'Sherfane Rutherford', 'BAT', 'WI', 7, 'Uncapped Gems', 100, 82, 10, 106, 15.1, 102.9, 1, 8.0, 'Left-hand', 'Right-arm fast-medium', 'Middle-Order Power Hitter'),
  p('shashank', 'Shashank Singh', 'BAT', 'IND', 7, 'Uncapped Gems', 100, 87, 24, 423, 38.5, 160.2, 1, 10.0, 'Right-hand', 'Right-arm medium', 'Clutch Chase Specialist', 'PBKS', 550),
  p('sthur', 'Suryansh Shedge', 'AR', 'IND', 7, 'Uncapped Gems', 30, 78, 12, 220, 31.4, 185.0, 8, 8.4, 'Right-hand', 'Right-arm medium-fast', 'Mumbai Domestic Power Finisher'),
  p('mtiwari', 'Madhav Tiwari', 'BAT', 'IND', 7, 'Uncapped Gems', 30, 75, 8, 190, 27.1, 142.0, 2, 8.2, 'Right-hand', 'Right-arm medium', 'Domestic Middle-Order Prospect'),
  p('vostwal', 'Vicky Ostwal', 'BOWL', 'IND', 7, 'Uncapped Gems', 30, 76, 10, 45, 15.0, 110.0, 12, 7.1, 'Right-hand', 'Slow left-arm orthodox', 'U19 World Cup Left-Arm Spinner'),
  p('rsmaran', 'R Smaran', 'BAT', 'IND', 7, 'Uncapped Gems', 30, 76, 9, 265, 33.1, 138.0, 0, 0, 'Left-hand', 'N/A', 'Karnataka Left-Hand Top Batter'),
  p('arao', 'Aman Rao', 'BAT', 'IND', 7, 'Uncapped Gems', 30, 75, 7, 160, 26.6, 144.0, 0, 0, 'Right-hand', 'N/A', 'Aggressive Domestic Opener'),
  p('tvijay', 'Tripurana Vijay', 'AR', 'IND', 7, 'Uncapped Gems', 30, 75, 8, 110, 22.0, 135.0, 7, 7.8, 'Right-hand', 'Right-arm offbreak', 'Handy Andhra All-Rounder'),
  p('psolanki', 'Prashant Solanki', 'BOWL', 'IND', 7, 'Uncapped Gems', 30, 76, 2, 0, 0, 0, 2, 6.33, 'Right-hand', 'Legbreak', 'Economical Leg-Spinner'),
  p('ysingh', 'Yash Dayal', 'BOWL', 'IND', 7, 'Uncapped Gems', 100, 85, 28, 0, 0, 0, 28, 9.48, 'Left-hand', 'Left-arm fast-medium', 'Death-Overs Left-Arm Swing', 'RCB', 500),
  p('mkhan', 'Mohsin Khan', 'BOWL', 'IND', 7, 'Uncapped Gems', 100, 85, 24, 25, 8.3, 89.3, 27, 8.5, 'Left-hand', 'Left-arm fast-medium', 'Tall Left-Arm Death Bowler', 'LSG', 400),
  p('abadoni', 'Ayush Badoni', 'BAT', 'IND', 7, 'Uncapped Gems', 100, 85, 42, 634, 24.4, 134.0, 2, 8.5, 'Right-hand', 'Right-arm offbreak', '360 Lower-Order Rescue Batter', 'LSG', 400),
  p('hbrar', 'Harpreet Brar', 'AR', 'IND', 7, 'Uncapped Gems', 75, 83, 41, 211, 23.4, 121.3, 25, 7.87, 'Left-hand', 'Slow left-arm orthodox', 'Big-Game Left-Arm Spinner'),
  p('skumar', 'Suyash Prabhudessai', 'BAT', 'IND', 7, 'Uncapped Gems', 30, 77, 11, 126, 15.8, 117.8, 0, 0, 'Right-hand', 'Right-arm medium', 'Athletic Utility Batter'),
  p('rsingh', 'Rasikh Salam', 'BOWL', 'IND', 7, 'Uncapped Gems', 50, 82, 11, 19, 9.5, 118.8, 10, 10.2, 'Right-hand', 'Right-arm medium-fast', 'Skiddy Death Variations Bowler'),
  p('nraja', 'Naman Dhir', 'AR', 'IND', 7, 'Uncapped Gems', 75, 82, 7, 140, 23.3, 177.2, 0, 0, 'Right-hand', 'Right-arm offbreak', 'Ultra-Clean Domestic Six Hitter'),
  p('kverma', 'Kumar Kartikeya', 'BOWL', 'IND', 7, 'Uncapped Gems', 30, 78, 12, 9, 4.5, 75.0, 10, 8.4, 'Right-hand', 'Left-arm wrist-spin', 'Dual-Action Mystery Spinner'),
  p('vvyshak', 'Vyshak Vijaykumar', 'BOWL', 'IND', 7, 'Uncapped Gems', 50, 81, 11, 15, 7.5, 107.1, 13, 9.8, 'Right-hand', 'Right-arm medium', 'Knuckle-Ball Death Specialist'),
  p('mchoudhary', 'Mukesh Choudhary', 'BOWL', 'IND', 7, 'Uncapped Gems', 50, 81, 14, 6, 3.0, 100.0, 16, 9.3, 'Left-hand', 'Left-arm medium-fast', 'Powerplay Left-Arm Swing'),
  p('sghosh', 'Swastik Chikara', 'BAT', 'IND', 7, 'Uncapped Gems', 30, 76, 12, 310, 31.0, 168.0, 0, 0, 'Right-hand', 'N/A', 'Explosive UP T20 Opener'),
  p('vsuryavanshi', 'Vaibhav Suryavanshi', 'BAT', 'IND', 7, 'Uncapped Gems', 30, 79, 8, 240, 34.3, 182.0, 0, 0, 'Left-hand', 'N/A', 'Prodigy Teenage Powerplay Striker'),
  p('amhatre', 'Ayush Mhatre', 'BAT', 'IND', 7, 'Uncapped Gems', 30, 77, 9, 255, 31.8, 149.0, 0, 0, 'Right-hand', 'N/A', 'Stylish Mumbai Top-Order Talent'),
  p('rpatel', 'Ripal Patel', 'AR', 'IND', 7, 'Uncapped Gems', 30, 76, 9, 80, 16.0, 123.1, 1, 8.5, 'Right-hand', 'Right-arm medium', 'Lower-Order Domestic Utility'),
  p('ksinha', 'Kushagra (Kumar Kushagra)', 'WK', 'IND', 7, 'Uncapped Gems', 30, 76, 4, 25, 8.3, 104.2, 0, 0, 'Right-hand', 'N/A', 'Young Keeper-Batter'),
  p('mdeshpande', 'Tushar Deshpande', 'BOWL', 'IND', 7, 'Uncapped Gems', 100, 84, 36, 21, 7.0, 80.8, 42, 9.65, 'Left-hand', 'Right-arm medium', 'Wicket-Taking Powerplay & Death Pacer'),
  p('akdeep', 'Akash Deep', 'BOWL', 'IND', 7, 'Uncapped Gems', 100, 83, 8, 19, 9.5, 111.8, 7, 10.5, 'Right-hand', 'Right-arm fast-medium', 'Test-Grade Seam & Hit-Deck Pace'),
  p('khahmed', 'Khaleel Ahmed', 'BOWL', 'IND', 7, 'Uncapped Gems', 150, 86, 57, 1, 0.5, 50.0, 74, 8.85, 'Right-hand', 'Left-arm fast-medium', 'Left-Arm New-Ball Swing Leader'),
  p('mkumar', 'Mukesh Kumar', 'BOWL', 'IND', 7, 'Uncapped Gems', 150, 85, 20, 7, 3.5, 70.0, 24, 9.76, 'Right-hand', 'Right-arm medium-fast', 'Yorker & Seam Discipline'),
  p('umalik', 'Umran Malik', 'BOWL', 'IND', 7, 'Uncapped Gems', 75, 80, 26, 23, 5.8, 79.3, 29, 9.4, 'Right-hand', 'Right-arm express-fast', '150+ kmph Pace Threat'),
  p('rhangargekar', 'Rajvardhan Hangargekar', 'AR', 'IND', 7, 'Uncapped Gems', 30, 78, 2, 0, 0, 0, 3, 10.0, 'Right-hand', 'Right-arm fast-medium', 'Tall Seam-All-Rounder'),
  p('nsheikh', 'Shaik Rasheed', 'BAT', 'IND', 7, 'Uncapped Gems', 30, 76, 6, 130, 26.0, 136.0, 0, 0, 'Right-hand', 'Legbreak', 'Composed No.3 Stroke-Maker'),
  p('mchaudhary_s', 'Siddharth Manimaran', 'BOWL', 'IND', 7, 'Uncapped Gems', 30, 77, 3, 0, 0, 0, 1, 7.89, 'Right-hand', 'Slow left-arm orthodox', 'Powerplay Left-Arm Spinner'),
];

export function buildRoomPlayerSeed(mode: RoomMode): SeedPlayerInput[] {
  if (mode === 'movies') {
    return buildMoviesSeed();
  }
  if (mode === 'motors') {
    return buildMotorsSeed();
  }
  let sortIdx = 1;

  // In Mega Auction, ALL players enter the pool as upcoming!
  // In Mini Auction, franchise cores marked with retainedBy stay retained on their teams.
  const list: SeedPlayerInput[] = RAW_PLAYER_CATALOG.map((item) => {
    const isRetained = mode === 'mini' && Boolean(item.retainedBy);
    return {
      playerKey: item.key,
      name: item.name,
      role: item.role,
      country: item.country,
      isOverseas: item.country !== 'IND',
      setOrder: item.setOrder,
      setName: item.setName,
      basePriceLakhs: item.baseLakhs,
      soldPriceLakhs: isRetained ? (item.retainedLakhs ?? item.baseLakhs) : null,
      soldToTeam: isRetained ? item.retainedBy! : null,
      status: isRetained ? 'retained' : 'upcoming',
      stats: item.stats,
      sortOrder: sortIdx++,
    };
  });

  // Sort upcoming players by setOrder then rating descending
  const retained = list.filter((x) => x.status === 'retained');
  const upcoming = list
    .filter((x) => x.status === 'upcoming')
    .sort((a, b) => {
      if (a.setOrder !== b.setOrder) return a.setOrder - b.setOrder;
      return b.stats.rating - a.stats.rating;
    })
    .map((item, idx) => ({ ...item, sortOrder: idx + 1 }));

  return [...retained, ...upcoming];
}
