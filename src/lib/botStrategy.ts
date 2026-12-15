import { calcNextBidLakhs } from './auctionActions';
import { AuctionRoom, PlayingXIEntry, RoomMode, RoomParticipant, RoomPlayer, TacticalTag } from '../types/auction';

export function pickBotBidder(
  room: AuctionRoom,
  lot: RoomPlayer,
  participants: RoomParticipant[],
  allPlayers: RoomPlayer[]
): RoomParticipant | null {
  if (room.status !== 'live') return null;

  const isMovies = room.mode === 'movies';
  const isMotors = room.mode === 'motors';
  const hasBidder = Boolean(room.currentBidderTeam);
  const nextBid = calcNextBidLakhs(room.currentBidLakhs, lot.basePriceLakhs, hasBidder, room.mode);

  const candidates: Array<{ bot: RoomParticipant; score: number }> = [];

  for (const p of participants) {
    if (!p.isBot) continue;
    if (p.teamCode === room.currentBidderTeam) continue;
    if (p.squadCount >= 25) continue;
    if (lot.isOverseas && p.overseasCount >= 8) continue;

    // Keep minimum reserve for up to 11 slots so bot can field a full Best 11
    const slotsToMin11 = Math.max(0, 11 - p.squadCount - 1);
    const reserveLakhs = slotsToMin11 * (isMovies ? 25000 : isMotors ? 50 : 30);
    if (p.purseRemainingLakhs - nextBid < reserveLakhs) continue;

    const owned = allPlayers.filter(
      (pl) => pl.soldToTeam === p.teamCode && (pl.status === 'sold' || pl.status === 'retained')
    );
    const roleCount = owned.filter((pl) => pl.role === lot.role).length;

    const rating = lot.stats?.rating ?? 78;
    let fairCeiling = lot.basePriceLakhs;
    let purseFactor = 1;

    if (isMovies) {
      purseFactor = Math.min(1.4, Math.max(0.55, p.purseRemainingLakhs / 350000));
      if (rating >= 96) fairCeiling = Math.max(lot.basePriceLakhs * 1.9, 85000);
      else if (rating >= 92) fairCeiling = Math.max(lot.basePriceLakhs * 1.65, 65000);
      else if (rating >= 87) fairCeiling = Math.round(lot.basePriceLakhs * 1.42);
      else if (rating >= 82) fairCeiling = Math.round(lot.basePriceLakhs * 1.24);
      else fairCeiling = Math.round(lot.basePriceLakhs * 1.1);

      if (lot.role === 'WK' && roleCount === 0) fairCeiling *= 1.25;
      else if (roleCount >= 5) fairCeiling *= 0.6;
    } else if (isMotors) {
      purseFactor = Math.min(1.4, Math.max(0.5, p.purseRemainingLakhs / 18000));
      if (rating >= 96) fairCeiling = Math.max(lot.basePriceLakhs * 1.8, 1600);
      else if (rating >= 92) fairCeiling = Math.max(lot.basePriceLakhs * 1.5, 950);
      else if (rating >= 87) fairCeiling = Math.round(lot.basePriceLakhs * 1.35);
      else if (rating >= 82) fairCeiling = Math.round(lot.basePriceLakhs * 1.2);
      else fairCeiling = Math.round(lot.basePriceLakhs * 1.1);

      if (lot.role === 'WK' && roleCount === 0) fairCeiling *= 1.3;
      else if (lot.role === 'BOWL' && roleCount === 0) fairCeiling *= 1.25;
      else if (roleCount >= 5) fairCeiling *= 0.6;
    } else {
      purseFactor = Math.min(1.45, Math.max(0.45, p.purseRemainingLakhs / 6000));
      if (rating >= 92) fairCeiling = 1600 + (rating - 92) * 240;
      else if (rating >= 87) fairCeiling = 900 + (rating - 87) * 140;
      else if (rating >= 82) fairCeiling = 380 + (rating - 82) * 95;
      else if (rating >= 78) fairCeiling = 120 + (rating - 78) * 55;
      else fairCeiling = 60;

      if (lot.role === 'WK' && roleCount === 0) fairCeiling *= 1.35;
      else if (lot.role === 'WK' && roleCount >= 3) fairCeiling *= 0.45;
      else if (roleCount >= 6) fairCeiling *= 0.5;
    }

    const seed = (p.teamCode.charCodeAt(0) * 31 + lot.name.length * 17) % 25;
    const adjustedCeiling = Math.round(fairCeiling * purseFactor * (0.88 + seed / 100));

    if (nextBid <= adjustedCeiling) {
      candidates.push({ bot: p, score: adjustedCeiling - nextBid });
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);
  const topSlice = candidates.slice(0, Math.min(3, candidates.length));
  return topSlice[Math.floor(Math.random() * topSlice.length)].bot;
}

export function buildOptimalPlayingXI(
  ownedPlayers: RoomPlayer[],
  maxOverseas: number,
  mode: RoomMode = 'mega'
): PlayingXIEntry[] {
  if (ownedPlayers.length === 0) return [];

  const isMovies = mode === 'movies';
  const targetCount = Math.min(11, ownedPlayers.length);
  const sorted = [...ownedPlayers].sort((a, b) => (b.stats?.rating ?? 75) - (a.stats?.rating ?? 75));

  const chosen: RoomPlayer[] = [];
  const chosenIds = new Set<string>();
  let osUsed = 0;

  const canPick = (pl: RoomPlayer) => {
    if (chosenIds.has(pl.playerKey)) return false;
    if (pl.isOverseas && osUsed >= maxOverseas) return false;
    return true;
  };

  const addPlayer = (pl: RoomPlayer) => {
    chosen.push(pl);
    chosenIds.add(pl.playerKey);
    if (pl.isOverseas) osUsed += 1;
  };

  const bestWk = sorted.find((pl) => pl.role === 'WK' && canPick(pl));
  if (bestWk) addPlayer(bestWk);

  const quotas: Array<{ role: RoomPlayer['role']; count: number }> = [
    { role: 'BAT', count: 3 },
    { role: 'AR', count: 2 },
    { role: 'BOWL', count: 3 },
  ];

  for (const q of quotas) {
    let have = chosen.filter((c) => c.role === q.role).length;
    for (const pl of sorted) {
      if (have >= q.count || chosen.length >= targetCount) break;
      if (pl.role === q.role && canPick(pl)) {
        addPlayer(pl);
        have += 1;
      }
    }
  }

  for (const pl of sorted) {
    if (chosen.length >= targetCount) break;
    if (canPick(pl)) {
      addPlayer(pl);
    }
  }

  if (chosen.length < targetCount) {
    for (const pl of sorted) {
      if (chosen.length >= targetCount) break;
      if (!chosenIds.has(pl.playerKey) && (!pl.isOverseas || osUsed < maxOverseas)) {
        addPlayer(pl);
      }
    }
  }

  const isMotors = mode === 'motors';
  const roleWeight: Record<RoomPlayer['role'], number> = isMovies || isMotors
    ? { WK: 1, BAT: 2, AR: 3, BOWL: 4 }
    : { BAT: 1, WK: 2, AR: 3, BOWL: 4 };

  const ordered = [...chosen].sort((a, b) => {
    const rw = roleWeight[a.role] - roleWeight[b.role];
    if (rw !== 0) return rw;
    return (b.stats?.rating ?? 80) - (a.stats?.rating ?? 80);
  });

  const byRating = [...ordered].sort((a, b) => (b.stats?.rating ?? 75) - (a.stats?.rating ?? 75));
  const captainId = byRating[0]?.playerKey;
  const viceCaptainId = byRating[1]?.playerKey ?? captainId;
  const wkPlayer = ordered.find((pl) => pl.role === 'WK') ?? ordered[0];

  const assignTag = (pl: RoomPlayer, idx: number): TacticalTag => {
    if (isMovies) {
      if (idx === 0) return 'Showstopper Opener';
      if (pl.isOverseas && pl.role === 'WK') return 'Multiverse Crossover';
      if (pl.role === 'WK') return 'Tentpole Blockbuster';
      if (pl.role === 'BAT') return 'Mass Entertainer';
      if (pl.role === 'AR') return 'Climax Thriller';
      return (pl.stats?.batAvg ?? 80) >= 90 ? 'Critics Darling' : 'Cult Classic';
    }
    if (isMotors) {
      if (idx === 0) return 'Garage Crown Jewel';
      if (pl.role === 'WK') return (pl.stats?.batAvg ?? 0) >= 400 ? 'Top Speed Monster' : 'Garage Crown Jewel';
      if (pl.role === 'BAT') return 'Track Day Weapon';
      if (pl.role === 'AR') return 'Off-Road King';
      if (pl.role === 'BOWL') return (pl.stats?.runs ?? 0) >= 150 ? 'Weekend Superbike' : 'Daily Cruiser';
      if ((pl.stats?.matches ?? 2024) < 2010) return 'Vintage Collector';
      return 'Street Sleeper';
    }
    if (idx < 2) return 'Opener';
    if (pl.role === 'BAT' && idx < 4) return 'Anchor';
    if (pl.role === 'WK' || (pl.role === 'BAT' && idx >= 4)) return 'Finisher';
    if (pl.role === 'AR') return idx <= 5 ? 'All-Round Pivot' : 'Finisher';
    const bowlStyle = (pl.stats?.bowlingStyle ?? '').toLowerCase();
    if (
      bowlStyle.includes('legbreak') ||
      bowlStyle.includes('offbreak') ||
      bowlStyle.includes('orthodox') ||
      bowlStyle.includes('wrist')
    ) {
      return 'Spin Spearhead';
    }
    return idx >= ordered.length - 2 ? 'Death Bowler' : 'Powerplay Specialist';
  };

  return ordered.map((pl, idx) => ({
    playerId: pl.playerKey,
    battingOrder: idx + 1,
    isCaptain: pl.playerKey === captainId,
    isViceCaptain: pl.playerKey === viceCaptainId && captainId !== viceCaptainId,
    isWicketKeeper: pl.playerKey === wkPlayer?.playerKey,
    tacticalTag: assignTag(pl, idx),
  }));
}
