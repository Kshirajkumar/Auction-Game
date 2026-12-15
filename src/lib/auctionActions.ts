import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { FRANCHISES, buildRoomPlayerSeed } from '../data/iplData';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  AuctionRoom,
  PlayingXIEntry,
  RoomMode,
  RoomParticipant,
  RoomPlayer,
  RoomStatus,
  RoomVisibility,
  SavedRoomRef,
  TeamCode,
} from '../types/auction';

const SESSION_PLAYER_ID_KEY = 'ipl_auction_session_player_id_v1';
const DISPLAY_NAME_KEY = 'ipl_auction_session_name_v1';
const MY_ROOMS_KEY = 'ipl_auction_my_rooms_v1';

function createFreshPlayerUid(): string {
  const raw =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
  return `p_${raw}`;
}

export function getPlayerUid(): string {
  try {
    const existing = sessionStorage.getItem(SESSION_PLAYER_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{4,128}$/.test(existing)) {
      return existing;
    }
    const created = createFreshPlayerUid();
    sessionStorage.setItem(SESSION_PLAYER_ID_KEY, created);
    return created;
  } catch {
    return createFreshPlayerUid();
  }
}

export function setActivePlayerUid(uid: string): void {
  try {
    if (/^[a-zA-Z0-9_-]{4,128}$/.test(uid)) {
      sessionStorage.setItem(SESSION_PLAYER_ID_KEY, uid);
    }
  } catch {
    // ignore
  }
}

export function resetSessionIdentity(): string {
  const nextUid = createFreshPlayerUid();
  try {
    sessionStorage.setItem(SESSION_PLAYER_ID_KEY, nextUid);
    sessionStorage.removeItem(DISPLAY_NAME_KEY);
  } catch {
    // ignore
  }
  return nextUid;
}

export function getSavedDisplayName(): string {
  try {
    return sessionStorage.getItem(DISPLAY_NAME_KEY) || '';
  } catch {
    return '';
  }
}

export function saveDisplayName(name: string): void {
  try {
    sessionStorage.setItem(DISPLAY_NAME_KEY, name);
  } catch {
    // ignore
  }
}

export function getSavedRoomForCode(code: string): SavedRoomRef | undefined {
  const upper = code.trim().toUpperCase();
  return getSavedRooms().find((r) => r.code === upper);
}

export function getSavedRooms(): SavedRoomRef[] {
  try {
    const raw = localStorage.getItem(MY_ROOMS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveRoomRef(ref: SavedRoomRef): void {
  try {
    const existing = getSavedRooms().filter((r) => r.code !== ref.code);
    localStorage.setItem(MY_ROOMS_KEY, JSON.stringify([ref, ...existing].slice(0, 12)));
  } catch {
    // ignore
  }
}

export function removeRoomRef(code: string): void {
  try {
    localStorage.setItem(
      MY_ROOMS_KEY,
      JSON.stringify(getSavedRooms().filter((r) => r.code !== code))
    );
  } catch {
    // ignore
  }
}

export function formatLakhs(lakhs: number): string {
  if (lakhs >= 100) {
    const cr = lakhs / 100;
    if (Number.isInteger(cr)) {
      return `${cr.toLocaleString('en-IN')} Cr`;
    }
    return `${cr
      .toLocaleString('en-IN', { minimumFractionDigits: 1, maximumFractionDigits: 2 })
      .replace(/\.0+$/, '')} Cr`;
  }
  return `${lakhs} L`;
}

export function calcNextBidLakhs(
  currentBid: number,
  basePrice: number,
  hasBidder: boolean,
  mode: RoomMode = 'mega'
): number {
  if (!hasBidder) return basePrice;
  if (mode === 'movies') {
    if (currentBid < 35000) return currentBid + 1000;
    if (currentBid < 50000) return currentBid + 2000;
    if (currentBid < 80000) return currentBid + 2500;
    return currentBid + 5000;
  }
  if (mode === 'motors') {
    if (currentBid < 100) return currentBid + 5;
    if (currentBid < 500) return currentBid + 25;
    if (currentBid < 1500) return currentBid + 50;
    if (currentBid < 5000) return currentBid + 100;
    return currentBid + 200;
  }
  if (currentBid < 100) return currentBid + 5;
  if (currentBid < 200) return currentBid + 10;
  if (currentBid < 500) return currentBid + 20;
  if (currentBid < 1000) return currentBid + 25;
  return currentBid + 50;
}

export function calcBidIncrementLabel(
  currentBid: number,
  hasBidder: boolean,
  mode: RoomMode = 'mega'
): string {
  if (!hasBidder) return 'BASE';
  if (mode === 'movies') {
    if (currentBid < 35000) return '+10 Cr';
    if (currentBid < 50000) return '+20 Cr';
    if (currentBid < 80000) return '+25 Cr';
    return '+50 Cr';
  }
  if (mode === 'motors') {
    if (currentBid < 100) return '+5L';
    if (currentBid < 500) return '+25L';
    if (currentBid < 1500) return '+50L';
    if (currentBid < 5000) return '+1 Cr';
    return '+2 Cr';
  }
  if (currentBid < 100) return '+5L';
  if (currentBid < 200) return '+10L';
  if (currentBid < 500) return '+20L';
  if (currentBid < 1000) return '+25L';
  return '+50L';
}

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function makeEventId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function createAuctionRoom(params: {
  mode: RoomMode;
  visibility: RoomVisibility;
  bidTimerSeconds: number;
  playingXiMaxOs: number;
  fillBots: boolean;
  randomOrder?: boolean;
  hostName: string;
  hostTeamCode: TeamCode;
}): Promise<{ code: string; teamCode: TeamCode; playerUid: string }> {
  const uid = getPlayerUid();

  const code = generateRoomCode();
  const startingPurseLakhs =
    params.mode === 'movies' ? 650000 : params.mode === 'motors' ? 25000 : params.mode === 'mini' ? 13000 : 12000;
  const cleanName = params.hostName.trim().slice(0, 40);
  const seededPlayers = buildRoomPlayerSeed(params.mode);

  const roomRef = doc(db, 'rooms', code);
  try {
    await setDoc(roomRef, {
      code,
      mode: params.mode,
      visibility: params.visibility,
      status: 'waiting',
      bidTimerSeconds: Math.max(3, Math.min(30, params.bidTimerSeconds)),
      startingPurseLakhs,
      fillBots: params.fillBots,
      playingXiMaxOs: Math.max(1, Math.min(8, params.playingXiMaxOs)),
      randomOrder: params.randomOrder ?? true,
      nextLotId: null,
      hostUid: uid,
      hostName: cleanName,
      hostAiMessagesUsed: 0,
      hostAiMessageLimit: 8,
      participantUids: [uid],
      currentLotId: null,
      currentLotSnapshot: null,
      currentBidLakhs: 0,
      currentBidderTeam: null,
      currentBidderName: null,
      lotEndsAtMs: null,
      lastResolution: null,
      aiEvaluation: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `rooms/${code}`);
  }

  // Seed players & participants in chunked batches (<= 400 ops per batch)
  const ops: Array<(b: ReturnType<typeof writeBatch>) => void> = [];

  for (const pl of seededPlayers) {
    const pRef = doc(db, 'rooms', code, 'players', pl.playerKey);
    ops.push((b) =>
      b.set(pRef, {
        roomId: code,
        playerKey: pl.playerKey,
        name: pl.name,
        role: pl.role,
        country: pl.country,
        isOverseas: pl.isOverseas,
        setOrder: pl.setOrder,
        setName: pl.setName,
        basePriceLakhs: pl.basePriceLakhs,
        soldPriceLakhs: pl.status === 'retained' ? (pl.soldPriceLakhs ?? pl.basePriceLakhs) : null,
        soldToTeam: pl.status === 'retained' ? (pl.soldToTeam ?? null) : null,
        status: pl.status,
        stats: pl.stats,
        sortOrder: pl.sortOrder,
      })
    );
  }

  const calcRetainedForTeam = (tCode: TeamCode) => {
    const retained = seededPlayers.filter((p) => p.status === 'retained' && p.soldToTeam === tCode);
    const spent = retained.reduce((acc, p) => acc + (p.soldPriceLakhs ?? 0), 0);
    const os = retained.filter((p) => p.isOverseas).length;
    return {
      purseRemainingLakhs: Math.max(0, startingPurseLakhs - spent),
      squadCount: retained.length,
      overseasCount: os,
    };
  };

  // Host participant
  const hostStats = calcRetainedForTeam(params.hostTeamCode);
  ops.push((b) =>
    b.set(doc(db, 'rooms', code, 'participants', params.hostTeamCode), {
      roomId: code,
      uid,
      displayName: cleanName,
      teamCode: params.hostTeamCode,
      isHost: true,
      isBot: false,
      ...hostStats,
      playingXi: [],
      xiConfirmed: false,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // Optional Practice Bots
  if (params.fillBots) {
    for (const f of FRANCHISES) {
      if (f.code === params.hostTeamCode) continue;
      const botStats = calcRetainedForTeam(f.code);
      ops.push((b) =>
        b.set(doc(db, 'rooms', code, 'participants', f.code), {
          roomId: code,
          uid: `bot_${f.code.toLowerCase()}`,
          displayName: `${f.city} Bot`,
          teamCode: f.code,
          isHost: false,
          isBot: true,
          ...botStats,
          playingXi: [],
          xiConfirmed: false,
          joinedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }
  }

  // Initial system event
  const evId = makeEventId('sys');
  ops.push((b) =>
    b.set(doc(db, 'rooms', code, 'events', evId), {
      roomId: code,
      eventType: 'system',
      uid,
      teamCode: params.hostTeamCode,
      actorName: cleanName,
      playerName: null,
      amountLakhs: null,
      message: `${cleanName} opened ${params.mode.toUpperCase()} Auction room ${code}`,
      createdAt: serverTimestamp(),
    })
  );

  try {
    for (let i = 0; i < ops.length; i += 400) {
      const batch = writeBatch(db);
      for (const op of ops.slice(i, i + 400)) {
        op(batch);
      }
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `rooms/${code}`);
  }

  return { code, teamCode: params.hostTeamCode, playerUid: uid };
}

export async function joinAuctionRoom(params: {
  roomCode: string;
  displayName: string;
  teamCode: TeamCode;
  autoAssignSeat?: boolean;
}): Promise<{ code: string; teamCode: TeamCode; playerUid: string; mode: RoomMode }> {
  const uid = getPlayerUid();

  const code = params.roomCode.trim().toUpperCase();
  const cleanName = params.displayName.trim().slice(0, 40);
  const roomRef = doc(db, 'rooms', code);

  // Check if player session already owns a seat in this room
  const existingPartsSnap = await getDocs(
    query(collection(db, 'rooms', code, 'participants'), limit(12))
  );
  const existingParts = existingPartsSnap.docs.map((d) => d.data() as RoomParticipant);
  const myExisting = existingParts.find((p) => p.uid === uid && !p.isBot);

  let targetTeam: TeamCode = params.teamCode;
  if (!myExisting && params.autoAssignSeat) {
    const firstAvailable = FRANCHISES.find((f) => {
      const holder = existingParts.find((p) => p.teamCode === f.code);
      return !holder || holder.isBot;
    });
    if (firstAvailable) {
      targetTeam = firstAvailable.code;
    }
  }

  // Fetch retained stats if mini auction
  const playersSnap = await getDocs(
    query(collection(db, 'rooms', code, 'players'), limit(500))
  );
  const retainedForTeam = playersSnap.docs
    .map((d) => d.data() as RoomPlayer)
    .filter((p) => p.status === 'retained' && p.soldToTeam === targetTeam);

  const spent = retainedForTeam.reduce((acc, p) => acc + (p.soldPriceLakhs ?? 0), 0);
  const osCount = retainedForTeam.filter((p) => p.isOverseas).length;

  let joinedMode: RoomMode = 'mega';
  let finalTeam: TeamCode = myExisting ? myExisting.teamCode : targetTeam;
  try {
    await runTransaction(db, async (tx) => {
      const roomSnap = await tx.get(roomRef);
      if (!roomSnap.exists()) throw new Error(`Room ${code} not found`);
      const room = roomSnap.data() as AuctionRoom;
      joinedMode = room.mode;

      if (myExisting) {
        finalTeam = myExisting.teamCode;
        return;
      }

      if (!['waiting', 'live', 'paused'].includes(room.status)) {
        throw new Error('Auction has already moved past bidding.');
      }

      const partRef = doc(db, 'rooms', code, 'participants', targetTeam);
      const partSnap = await tx.get(partRef);

      if (partSnap.exists()) {
        const existingPart = partSnap.data() as RoomParticipant;
        if (!existingPart.isBot && existingPart.uid !== uid) {
          throw new Error(`Seat ${targetTeam} is already claimed by ${existingPart.displayName}`);
        }
        // Human replaces practice bot
        tx.update(partRef, {
          uid,
          displayName: cleanName,
          isBot: false,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(partRef, {
          roomId: code,
          uid,
          displayName: cleanName,
          teamCode: targetTeam,
          isHost: false,
          isBot: false,
          purseRemainingLakhs: Math.max(0, room.startingPurseLakhs - spent),
          squadCount: retainedForTeam.length,
          overseasCount: osCount,
          playingXi: [],
          xiConfirmed: false,
          joinedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (!room.participantUids.includes(uid)) {
        tx.update(roomRef, {
          participantUids: [...room.participantUids, uid],
          updatedAt: serverTimestamp(),
        });
      }

      const evRef = doc(db, 'rooms', code, 'events', makeEventId('join'));
      tx.set(evRef, {
        roomId: code,
        eventType: 'system',
        uid,
        teamCode: targetTeam,
        actorName: cleanName,
        playerName: null,
        amountLakhs: null,
        message: `${cleanName} joined the room`,
        createdAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (err instanceof Error && !err.message.includes('Missing or insufficient permissions')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `rooms/${code}`);
  }

  return { code, teamCode: finalTeam, playerUid: uid, mode: joinedMode };
}

export async function syncRoomBots(
  room: AuctionRoom,
  participants: RoomParticipant[],
  players: RoomPlayer[],
  fillBots: boolean
): Promise<void> {
  const uid = getPlayerUid();
  if (room.hostUid !== uid) return;

  const batch = writeBatch(db);
  batch.update(doc(db, 'rooms', room.id), {
    fillBots,
    updatedAt: serverTimestamp(),
  });

  if (fillBots) {
    const taken = new Set(participants.map((p) => p.teamCode));
    for (const f of FRANCHISES) {
      if (taken.has(f.code)) continue;
      const retained = players.filter((p) => p.status === 'retained' && p.soldToTeam === f.code);
      const spent = retained.reduce((acc, p) => acc + (p.soldPriceLakhs ?? 0), 0);
      const os = retained.filter((p) => p.isOverseas).length;

      batch.set(doc(db, 'rooms', room.id, 'participants', f.code), {
        roomId: room.id,
        uid: `bot_${f.code.toLowerCase()}`,
        displayName: `${f.city} Bot`,
        teamCode: f.code,
        isHost: false,
        isBot: true,
        purseRemainingLakhs: Math.max(0, room.startingPurseLakhs - spent),
        squadCount: retained.length,
        overseasCount: os,
        playingXi: [],
        xiConfirmed: false,
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } else {
    for (const p of participants) {
      if (p.isBot && p.squadCount === 0) {
        batch.delete(doc(db, 'rooms', room.id, 'participants', p.teamCode));
      }
    }
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `rooms/${room.id}/participants`);
  }
}

export async function startAuctionRoom(roomId: string): Promise<void> {
  const uid = getPlayerUid();

  const playersSnap = await getDocs(
    query(collection(db, 'rooms', roomId, 'players'), limit(500))
  );

  const upcomingPool = playersSnap.docs
    .map((d) => d.data() as RoomPlayer)
    .filter((p) => p.status === 'upcoming')
    .sort((a, b) => a.sortOrder - b.sortOrder);

  try {
    await runTransaction(db, async (tx) => {
      const roomRef = doc(db, 'rooms', roomId);
      const roomSnap = await tx.get(roomRef);
      if (!roomSnap.exists()) return;
      const room = roomSnap.data() as AuctionRoom;
      if (room.hostUid !== uid || room.status !== 'waiting') return;

      const queuedPick = room.nextLotId
        ? upcomingPool.find((p) => p.playerKey === room.nextLotId)
        : undefined;
      const useRandom = room.randomOrder !== false;
      const firstPlayer =
        queuedPick ??
        (upcomingPool.length > 0
          ? useRandom
            ? upcomingPool[Math.floor(Math.random() * upcomingPool.length)]
            : upcomingPool[0]
          : undefined);

      if (!firstPlayer) {
        tx.update(roomRef, {
          status: 'xi_selection',
          nextLotId: null,
          updatedAt: serverTimestamp(),
        });
        return;
      }

      tx.update(doc(db, 'rooms', roomId, 'players', firstPlayer.playerKey), {
        status: 'live',
      });

      tx.update(roomRef, {
        status: 'live',
        nextLotId: null,
        currentLotId: firstPlayer.playerKey,
        currentLotSnapshot: {
          id: firstPlayer.playerKey,
          playerKey: firstPlayer.playerKey,
          name: firstPlayer.name,
          role: firstPlayer.role,
          country: firstPlayer.country,
          isOverseas: firstPlayer.isOverseas,
          setName: firstPlayer.setName,
          basePriceLakhs: firstPlayer.basePriceLakhs,
          stats: firstPlayer.stats,
        },
        currentBidLakhs: firstPlayer.basePriceLakhs,
        currentBidderTeam: null,
        currentBidderName: null,
        lotEndsAtMs: Math.round(Date.now() + room.bidTimerSeconds * 1000),
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'rooms', roomId, 'events', makeEventId('start')), {
        roomId,
        eventType: 'system',
        uid,
        teamCode: null,
        actorName: room.hostName,
        playerName: firstPlayer.name,
        amountLakhs: firstPlayer.basePriceLakhs,
        message: `Auction started! ${firstPlayer.name} enters at ₹${formatLakhs(firstPlayer.basePriceLakhs)}`,
        createdAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `rooms/${roomId}`);
  }
}

export async function placeAuctionBid(roomId: string, teamCode: TeamCode): Promise<void> {
  const uid = getPlayerUid();

  try {
    await runTransaction(db, async (tx) => {
      const roomRef = doc(db, 'rooms', roomId);
      const partRef = doc(db, 'rooms', roomId, 'participants', teamCode);

      const [roomSnap, partSnap] = await Promise.all([tx.get(roomRef), tx.get(partRef)]);
      if (!roomSnap.exists() || !partSnap.exists()) throw new Error('Room or franchise missing');

      const room = roomSnap.data() as AuctionRoom;
      const bidder = partSnap.data() as RoomParticipant;

      if (room.status !== 'live' || !room.currentLotSnapshot) {
        throw new Error('Bidding is paused');
      }

      if (bidder.isBot && room.hostUid !== uid) {
        throw new Error('Only host can trigger bot bids');
      }
      if (!bidder.isBot && bidder.uid !== uid) {
        throw new Error('You do not own this franchise');
      }
      if (room.currentBidderTeam === teamCode) {
        throw new Error('Already holding highest bid');
      }
      if (bidder.squadCount >= 25) {
        throw new Error('Squad full (25/25)');
      }
      // STRICT 8 OVERSEAS BUYING CAP
      if (room.currentLotSnapshot.isOverseas && bidder.overseasCount >= 8) {
        throw new Error(
          room.mode === 'movies'
            ? 'Maximum 8 International/Marvel films reached'
            : 'Maximum 8 overseas players reached'
        );
      }

      const nextBid = calcNextBidLakhs(
        room.currentBidLakhs,
        room.currentLotSnapshot.basePriceLakhs,
        Boolean(room.currentBidderTeam),
        room.mode
      );

      if (bidder.purseRemainingLakhs < nextBid) {
        throw new Error('Insufficient purse remaining');
      }

      tx.update(roomRef, {
        currentBidLakhs: nextBid,
        currentBidderTeam: teamCode,
        currentBidderName: bidder.displayName,
        lotEndsAtMs: Math.round(Date.now() + room.bidTimerSeconds * 1000),
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'rooms', roomId, 'events', makeEventId('bid')), {
        roomId,
        eventType: 'bid',
        uid,
        teamCode,
        actorName: bidder.displayName,
        playerName: room.currentLotSnapshot.name,
        amountLakhs: nextBid,
        message: `${teamCode} bid ₹${formatLakhs(nextBid)} for ${room.currentLotSnapshot.name}`,
        createdAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (err instanceof Error && !err.message.includes('Missing or insufficient permissions')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `rooms/${roomId}`);
  }
}

export async function resolveCurrentLot(
  roomId: string,
  expectedLotId: string,
  allPlayers: RoomPlayer[],
  forceSkip = false
): Promise<void> {
  const uid = getPlayerUid();

  const remainingUpcoming = [...allPlayers]
    .filter((p) => p.status === 'upcoming' && p.playerKey !== expectedLotId)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  try {
    await runTransaction(db, async (tx) => {
      const roomRef = doc(db, 'rooms', roomId);
      const roomSnap = await tx.get(roomRef);
      if (!roomSnap.exists()) return;

      const room = roomSnap.data() as AuctionRoom;
      if (room.status !== 'live' || room.currentLotId !== expectedLotId || !room.currentLotSnapshot) {
        return;
      }

      if (forceSkip && room.hostUid !== uid) {
        throw new Error('Only host can skip lots');
      }
      if (!forceSkip && room.lotEndsAtMs && Date.now() < room.lotEndsAtMs - 150) {
        return;
      }

      const queuedPick = room.nextLotId
        ? remainingUpcoming.find((p) => p.playerKey === room.nextLotId)
        : undefined;
      const useRandom = room.randomOrder !== false;
      const nextUpcoming =
        queuedPick ??
        (remainingUpcoming.length > 0
          ? useRandom
            ? remainingUpcoming[Math.floor(Math.random() * remainingUpcoming.length)]
            : remainingUpcoming[0]
          : undefined);

      const lot = room.currentLotSnapshot;
      const lotRef = doc(db, 'rooms', roomId, 'players', lot.playerKey);
      const isSold = Boolean(room.currentBidderTeam) && !forceSkip;

      let winnerSnap = null;
      const winnerTeam = room.currentBidderTeam;
      if (isSold && winnerTeam) {
        winnerSnap = await tx.get(doc(db, 'rooms', roomId, 'participants', winnerTeam));
      }

      if (isSold && winnerTeam && winnerSnap?.exists()) {
        const winner = winnerSnap.data() as RoomParticipant;
        tx.update(lotRef, {
          status: 'sold',
          soldPriceLakhs: room.currentBidLakhs,
          soldToTeam: winnerTeam,
        });

        tx.update(doc(db, 'rooms', roomId, 'participants', winnerTeam), {
          purseRemainingLakhs: Math.max(0, winner.purseRemainingLakhs - room.currentBidLakhs),
          squadCount: Math.min(25, winner.squadCount + 1),
          overseasCount: Math.min(8, winner.overseasCount + (lot.isOverseas ? 1 : 0)),
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'rooms', roomId, 'events', makeEventId('sold')), {
          roomId,
          eventType: 'sold',
          uid,
          teamCode: winnerTeam,
          actorName: room.currentBidderName,
          playerName: lot.name,
          amountLakhs: room.currentBidLakhs,
          message: `${lot.name} SOLD to ${winnerTeam} for ₹${formatLakhs(room.currentBidLakhs)}`,
          createdAt: serverTimestamp(),
        });
      } else {
        tx.update(lotRef, {
          status: 'unsold',
          soldPriceLakhs: null,
          soldToTeam: null,
        });

        tx.set(doc(db, 'rooms', roomId, 'events', makeEventId('unsold')), {
          roomId,
          eventType: 'unsold',
          uid,
          teamCode: null,
          actorName: null,
          playerName: lot.name,
          amountLakhs: lot.basePriceLakhs,
          message: `${lot.name} went UNSOLD`,
          createdAt: serverTimestamp(),
        });
      }

      const resolution = {
        playerId: lot.playerKey,
        playerName: lot.name,
        role: lot.role,
        country: lot.country,
        isOverseas: lot.isOverseas,
        status: isSold ? ('sold' as const) : ('unsold' as const),
        priceLakhs: isSold ? room.currentBidLakhs : lot.basePriceLakhs,
        teamCode: isSold ? winnerTeam : null,
        bidderName: isSold ? room.currentBidderName : null,
        resolvedAtMs: Date.now(),
      };

      if (nextUpcoming) {
        tx.update(doc(db, 'rooms', roomId, 'players', nextUpcoming.playerKey), {
          status: 'live',
        });

        tx.update(roomRef, {
          nextLotId: null,
          currentLotId: nextUpcoming.playerKey,
          currentLotSnapshot: {
            id: nextUpcoming.playerKey,
            playerKey: nextUpcoming.playerKey,
            name: nextUpcoming.name,
            role: nextUpcoming.role,
            country: nextUpcoming.country,
            isOverseas: nextUpcoming.isOverseas,
            setName: nextUpcoming.setName,
            basePriceLakhs: nextUpcoming.basePriceLakhs,
            stats: nextUpcoming.stats,
          },
          currentBidLakhs: nextUpcoming.basePriceLakhs,
          currentBidderTeam: null,
          currentBidderName: null,
          lotEndsAtMs: Math.round(Date.now() + (room.bidTimerSeconds + 2) * 1000),
          lastResolution: resolution,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(roomRef, {
          status: 'xi_selection',
          nextLotId: null,
          currentLotId: null,
          currentLotSnapshot: null,
          currentBidLakhs: 0,
          currentBidderTeam: null,
          currentBidderName: null,
          lotEndsAtMs: null,
          lastResolution: resolution,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (err) {
    if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
      handleFirestoreError(err, OperationType.WRITE, `rooms/${roomId}`);
    }
  }
}

export async function updateRoomSettings(
  room: AuctionRoom,
  participants: RoomParticipant[],
  opts: {
    bidTimerSeconds?: number;
    playingXiMaxOs?: number;
    randomOrder?: boolean;
    status?: RoomStatus;
  }
): Promise<void> {
  const uid = getPlayerUid();
  if (room.hostUid !== uid) return;

  const batch = writeBatch(db);
  const patch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (typeof opts.bidTimerSeconds === 'number') {
    patch.bidTimerSeconds = Math.max(3, Math.min(30, opts.bidTimerSeconds));
  }
  if (typeof opts.playingXiMaxOs === 'number') {
    patch.playingXiMaxOs = Math.max(1, Math.min(8, opts.playingXiMaxOs));
  }
  if (typeof opts.randomOrder === 'boolean') {
    patch.randomOrder = opts.randomOrder;
  }
  if (opts.status) {
    patch.status = opts.status;
    if (opts.status === 'live' && room.status === 'paused') {
      patch.lotEndsAtMs = Math.round(Date.now() + (opts.bidTimerSeconds ?? room.bidTimerSeconds) * 1000);
    }
  }

  batch.update(doc(db, 'rooms', room.id), patch);

  if (typeof opts.randomOrder === 'boolean' && opts.randomOrder !== (room.randomOrder ?? true)) {
    batch.set(doc(db, 'rooms', room.id, 'events', makeEventId('rand')), {
      roomId: room.id,
      eventType: 'system',
      uid,
      teamCode: null,
      actorName: room.hostName,
      playerName: null,
      amountLakhs: null,
      message: opts.randomOrder
        ? 'Host turned Random Shuffle Mode ON — upcoming lots shuffle after every sale.'
        : 'Host turned Random Shuffle Mode OFF — lots follow catalog order.',
      createdAt: serverTimestamp(),
    });
  }

  if (typeof opts.playingXiMaxOs === 'number' && opts.playingXiMaxOs !== room.playingXiMaxOs) {
    for (const p of participants) {
      if (p.xiConfirmed) {
        batch.update(doc(db, 'rooms', room.id, 'participants', p.teamCode), {
          xiConfirmed: false,
          updatedAt: serverTimestamp(),
        });
      }
    }
    batch.set(doc(db, 'rooms', room.id, 'events', makeEventId('os')), {
      roomId: room.id,
      eventType: 'system',
      uid,
      teamCode: null,
      actorName: room.hostName,
      playerName: null,
      amountLakhs: null,
      message:
        room.mode === 'movies'
          ? `Host updated Best 11 Intl/Marvel limit to ${opts.playingXiMaxOs}.`
          : `Host updated Playing XI Overseas limit to ${opts.playingXiMaxOs} OS players.`,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `rooms/${room.id}`);
  }
}

export async function setHostNextLot(
  room: AuctionRoom,
  player: RoomPlayer | null
): Promise<void> {
  const uid = getPlayerUid();
  if (room.hostUid !== uid) {
    throw new Error('Only the room host can pick the next lot.');
  }
  if (player && (player.status !== 'upcoming' || player.playerKey === room.currentLotId)) {
    throw new Error('Only an upcoming item can be queued up next.');
  }

  const batch = writeBatch(db);
  batch.update(doc(db, 'rooms', room.id), {
    nextLotId: player ? player.playerKey : null,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'rooms', room.id, 'events', makeEventId('next')), {
    roomId: room.id,
    eventType: 'system',
    uid,
    teamCode: null,
    actorName: room.hostName,
    playerName: player ? player.name : null,
    amountLakhs: null,
    message: player
      ? `Host queued "${player.name}" as Up Next`
      : 'Host cleared the Up Next selection',
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `rooms/${room.id}`);
  }
}

export async function finishAuctionToXi(
  room: AuctionRoom,
  participants: RoomParticipant[],
  players: RoomPlayer[],
  autoTopUp: boolean
): Promise<void> {
  const uid = getPlayerUid();
  if (room.hostUid !== uid) return;

  const batch = writeBatch(db);

  if (room.currentLotId) {
    batch.update(doc(db, 'rooms', room.id, 'players', room.currentLotId), {
      status: 'unsold',
      soldPriceLakhs: null,
      soldToTeam: null,
    });
  }

  if (autoTopUp) {
    const pool = [...players]
      .filter((p) => (p.status === 'upcoming' || p.status === 'unsold') && p.playerKey !== room.currentLotId)
      .sort((a, b) => {
        if (a.isOverseas !== b.isOverseas) return a.isOverseas ? 1 : -1;
        return a.basePriceLakhs - b.basePriceLakhs;
      });

    const usedKeys = new Set<string>();

    for (const team of participants) {
      if (team.squadCount >= 11) continue;
      let purse = team.purseRemainingLakhs;
      let sq = team.squadCount;
      let os = team.overseasCount;

      while (sq < 11) {
        const pick = pool.find(
          (pl) =>
            !usedKeys.has(pl.playerKey) &&
            pl.basePriceLakhs <= purse &&
            (!pl.isOverseas || os < 8)
        );
        if (!pick) break;
        usedKeys.add(pick.playerKey);
        purse -= pick.basePriceLakhs;
        sq += 1;
        if (pick.isOverseas) os += 1;

        batch.update(doc(db, 'rooms', room.id, 'players', pick.playerKey), {
          status: 'sold',
          soldPriceLakhs: pick.basePriceLakhs,
          soldToTeam: team.teamCode,
        });
      }

      if (sq !== team.squadCount) {
        batch.update(doc(db, 'rooms', room.id, 'participants', team.teamCode), {
          purseRemainingLakhs: purse,
          squadCount: sq,
          overseasCount: os,
          updatedAt: serverTimestamp(),
        });
      }
    }
  }

  batch.update(doc(db, 'rooms', room.id), {
    status: 'xi_selection',
    currentLotId: null,
    currentLotSnapshot: null,
    currentBidLakhs: 0,
    currentBidderTeam: null,
    currentBidderName: null,
    lotEndsAtMs: null,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'rooms', room.id, 'events', makeEventId('finish')), {
    roomId: room.id,
    eventType: 'system',
    uid,
    teamCode: null,
    actorName: room.hostName,
    playerName: null,
    amountLakhs: null,
    message:
      room.mode === 'movies'
        ? `Host ended the movie auction! Build your Best 11 Movie Lineup (Max ${room.playingXiMaxOs} International/Marvel).`
        : `Host ended the auction! Build your Playing XI (Max ${room.playingXiMaxOs} Overseas).`,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `rooms/${room.id}`);
  }
}

export async function submitPlayingXi(
  room: AuctionRoom,
  teamCode: TeamCode,
  playingXi: PlayingXIEntry[],
  ownedPlayers: RoomPlayer[]
): Promise<void> {
  const uid = getPlayerUid();

  const expectedCount = Math.min(11, ownedPlayers.length);
  if (playingXi.length !== expectedCount) {
    throw new Error(`Select exactly ${expectedCount} players for your Playing XI`);
  }

  const ownedMap = new Map(ownedPlayers.map((p) => [p.playerKey, p]));
  let osCount = 0;
  for (const item of playingXi) {
    const found = ownedMap.get(item.playerId);
    if (!found) throw new Error('Invalid player selection for franchise');
    if (found.isOverseas) osCount += 1;
  }

  if (osCount > room.playingXiMaxOs) {
    throw new Error(`Too many overseas players (${osCount}/${room.playingXiMaxOs})`);
  }

  try {
    await runTransaction(db, async (tx) => {
      const partRef = doc(db, 'rooms', room.id, 'participants', teamCode);
      const partSnap = await tx.get(partRef);
      if (!partSnap.exists()) throw new Error('Franchise not found');
      const part = partSnap.data() as RoomParticipant;

      if (part.isBot && room.hostUid !== uid) {
        throw new Error('Unauthorized bot Playing XI update');
      }
      if (!part.isBot && part.uid !== uid) {
        throw new Error('Unauthorized Playing XI update');
      }

      tx.update(partRef, {
        playingXi,
        xiConfirmed: true,
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, 'rooms', room.id, 'events', makeEventId('xi')), {
        roomId: room.id,
        eventType: 'xi_confirmed',
        uid,
        teamCode,
        actorName: part.displayName,
        playerName: null,
        amountLakhs: null,
        message: `${teamCode} confirmed their Playing XI!`,
        createdAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (err instanceof Error && !err.message.includes('Missing or insufficient permissions')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `rooms/${room.id}/participants/${teamCode}`);
  }
}

export async function unlockPlayingXi(
  room: AuctionRoom,
  teamCode: TeamCode
): Promise<void> {
  const uid = getPlayerUid();
  if (room.status !== 'xi_selection') {
    throw new Error('Playing XI can only be edited during the selection phase.');
  }

  try {
    await runTransaction(db, async (tx) => {
      const partRef = doc(db, 'rooms', room.id, 'participants', teamCode);
      const partSnap = await tx.get(partRef);
      if (!partSnap.exists()) throw new Error('Franchise not found');
      const part = partSnap.data() as RoomParticipant;

      if (part.uid !== uid && room.hostUid !== uid) {
        throw new Error('Unauthorized Playing XI edit');
      }

      tx.update(partRef, {
        xiConfirmed: false,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (err instanceof Error && !err.message.includes('Missing or insufficient permissions')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `rooms/${room.id}/participants/${teamCode}`);
  }
}

export async function resetAuctionRoom(
  room: AuctionRoom,
  participants: RoomParticipant[],
  players: RoomPlayer[]
): Promise<void> {
  const uid = getPlayerUid();
  if (room.hostUid !== uid) {
    throw new Error('Only the room host can reset the auction.');
  }
  if (room.status === 'completed') {
    throw new Error('Completed tournament rooms are archived. Start a Rematch Room instead.');
  }

  const seedMap = new Map(buildRoomPlayerSeed(room.mode).map((s) => [s.playerKey, s]));
  const ops: Array<(b: ReturnType<typeof writeBatch>) => void> = [];

  for (const pl of players) {
    const seed = seedMap.get(pl.playerKey);
    const nextStatus = seed?.status ?? 'upcoming';
    const nextSoldPrice = seed?.status === 'retained' ? (seed.soldPriceLakhs ?? seed.basePriceLakhs) : null;
    const nextSoldTeam = seed?.status === 'retained' ? (seed.soldToTeam ?? null) : null;

    if (
      pl.status !== nextStatus ||
      pl.soldPriceLakhs !== nextSoldPrice ||
      pl.soldToTeam !== nextSoldTeam
    ) {
      ops.push((b) =>
        b.update(doc(db, 'rooms', room.id, 'players', pl.playerKey), {
          status: nextStatus,
          soldPriceLakhs: nextSoldPrice,
          soldToTeam: nextSoldTeam,
        })
      );
    }
  }

  const seededList = Array.from(seedMap.values());
  for (const team of participants) {
    const retained = seededList.filter(
      (s) => s.status === 'retained' && s.soldToTeam === team.teamCode
    );
    const spent = retained.reduce((acc, s) => acc + (s.soldPriceLakhs ?? 0), 0);
    const os = retained.filter((s) => s.isOverseas).length;

    ops.push((b) =>
      b.update(doc(db, 'rooms', room.id, 'participants', team.teamCode), {
        purseRemainingLakhs: Math.max(0, room.startingPurseLakhs - spent),
        squadCount: retained.length,
        overseasCount: os,
        playingXi: [],
        xiConfirmed: false,
        updatedAt: serverTimestamp(),
      })
    );
  }

  ops.push((b) =>
    b.update(doc(db, 'rooms', room.id), {
      status: 'waiting',
      nextLotId: null,
      currentLotId: null,
      currentLotSnapshot: null,
      currentBidLakhs: 0,
      currentBidderTeam: null,
      currentBidderName: null,
      lotEndsAtMs: null,
      lastResolution: null,
      updatedAt: serverTimestamp(),
    })
  );

  ops.push((b) =>
    b.set(doc(db, 'rooms', room.id, 'events', makeEventId('reset')), {
      roomId: room.id,
      eventType: 'system',
      uid,
      teamCode: null,
      actorName: room.hostName,
      playerName: null,
      amountLakhs: null,
      message: `${room.hostName} reset the auction room to the waiting lobby.`,
      createdAt: serverTimestamp(),
    })
  );

  try {
    for (let i = 0; i < ops.length; i += 400) {
      const batch = writeBatch(db);
      for (const op of ops.slice(i, i + 400)) {
        op(batch);
      }
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `rooms/${room.id}`);
  }
}

export async function createRematchRoom(
  prevRoom: AuctionRoom,
  hostName: string,
  hostTeamCode: TeamCode
): Promise<{ code: string; teamCode: TeamCode; playerUid: string }> {
  return createAuctionRoom({
    mode: prevRoom.mode,
    visibility: prevRoom.visibility,
    bidTimerSeconds: prevRoom.bidTimerSeconds,
    playingXiMaxOs: prevRoom.playingXiMaxOs,
    fillBots: prevRoom.fillBots,
    randomOrder: prevRoom.randomOrder ?? true,
    hostName: hostName || prevRoom.hostName,
    hostTeamCode,
  });
}

export async function sendRoomChatMessage(
  roomId: string,
  senderName: string,
  teamCode: TeamCode | null,
  content: string,
  msgType: 'text' | 'reaction' = 'text'
): Promise<void> {
  const uid = getPlayerUid();
  if (!content.trim()) return;

  const msgId = makeEventId('msg');
  try {
    await setDoc(doc(db, 'rooms', roomId, 'chat', msgId), {
      roomId,
      uid,
      senderName: senderName.slice(0, 40),
      teamCode: teamCode ?? null,
      content: content.trim().slice(0, 260),
      msgType,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `rooms/${roomId}/chat/${msgId}`);
  }
}

export async function fetchPublicRooms(currentUid: string): Promise<Array<AuctionRoom & { humanCount: number; isMember: boolean }>> {
  try {
    const q = query(
      collection(db, 'rooms'),
      where('visibility', '==', 'public'),
      limit(20)
    );
    const snap = await getDocs(q);
    const rooms = snap.docs
      .map((d) => ({ ...(d.data() as AuctionRoom), id: d.id }))
      .filter((r) => r.status === 'waiting' || r.status === 'live');

    return rooms.map((r) => ({
      ...r,
      humanCount: Array.isArray(r.participantUids) ? r.participantUids.length : 1,
      isMember: Array.isArray(r.participantUids) && r.participantUids.includes(currentUid),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'rooms');
  }
}

export async function leaveAuctionRoom(
  room: AuctionRoom,
  participants: RoomParticipant[],
  leavingUid: string
): Promise<{ roomDeleted: boolean; newHostName?: string }> {
  removeRoomRef(room.code);

  const humanParticipants = participants.filter((p) => !p.isBot && p.uid);
  const remainingHumans = humanParticipants.filter((p) => p.uid !== leavingUid);
  const currentUids = Array.isArray(room.participantUids) ? room.participantUids : [];
  const remainingUids = currentUids.filter((u) => u !== leavingUid);

  // If this was a solo room or no other humans remain, auto-delete the room immediately
  if (remainingHumans.length === 0 || remainingUids.length === 0 || currentUids.length <= 1) {
    try {
      await deleteDoc(doc(db, 'rooms', room.id));
      return { roomDeleted: true };
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `rooms/${room.id}`);
      return { roomDeleted: true };
    }
  }

  // Other humans exist in the room
  const leavingParticipant = participants.find((p) => p.uid === leavingUid);
  const isLeavingHost = room.hostUid === leavingUid;
  const leavingName = leavingParticipant?.displayName || room.hostName || 'A participant';

  try {
    const batch = writeBatch(db);

    if (isLeavingHost) {
      // Pick a random human among the remaining players
      const newHost = remainingHumans[Math.floor(Math.random() * remainingHumans.length)];
      batch.update(doc(db, 'rooms', room.id), {
        hostUid: newHost.uid,
        hostName: newHost.displayName,
        participantUids: remainingUids,
        updatedAt: serverTimestamp(),
      });

      // Promote the new host participant
      batch.update(doc(db, 'rooms', room.id, 'participants', newHost.teamCode), {
        isHost: true,
        updatedAt: serverTimestamp(),
      });

      // Downgrade leaving participant's seat to bot
      if (leavingParticipant) {
        batch.update(doc(db, 'rooms', room.id, 'participants', leavingParticipant.teamCode), {
          isHost: false,
          isBot: true,
          uid: `bot_${leavingParticipant.teamCode.toLowerCase()}`,
          displayName: `${leavingParticipant.teamCode} Bot`,
          updatedAt: serverTimestamp(),
        });
      }

      const evId = makeEventId('host_xfer');
      batch.set(doc(db, 'rooms', room.id, 'events', evId), {
        roomId: room.id,
        eventType: 'system',
        uid: leavingUid,
        teamCode: null,
        actorName: leavingName,
        playerName: null,
        amountLakhs: null,
        message: `${leavingName} left. Host role randomly passed to ${newHost.displayName}!`,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      return { roomDeleted: false, newHostName: newHost.displayName };
    } else {
      // Non-host is leaving
      batch.update(doc(db, 'rooms', room.id), {
        participantUids: remainingUids,
        updatedAt: serverTimestamp(),
      });

      if (leavingParticipant) {
        batch.update(doc(db, 'rooms', room.id, 'participants', leavingParticipant.teamCode), {
          isHost: false,
          isBot: true,
          uid: `bot_${leavingParticipant.teamCode.toLowerCase()}`,
          displayName: `${leavingParticipant.teamCode} Bot`,
          updatedAt: serverTimestamp(),
        });
      }

      const evId = makeEventId('leave');
      batch.set(doc(db, 'rooms', room.id, 'events', evId), {
        roomId: room.id,
        eventType: 'system',
        uid: leavingUid,
        teamCode: null,
        actorName: leavingName,
        playerName: null,
        amountLakhs: null,
        message: `${leavingName} left the room.`,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      return { roomDeleted: false };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `rooms/${room.id}`);
    return { roomDeleted: false };
  }
}
