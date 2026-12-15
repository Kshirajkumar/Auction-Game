import { useEffect, useMemo, useRef, useState } from 'react';
import { collection, doc, limit, onSnapshot, orderBy, query, Timestamp } from 'firebase/firestore';
import { motion, AnimatePresence } from 'motion/react';
import {
  Activity,
  Bot,
  Briefcase,
  Car,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Flag,
  Gavel,
  Globe,
  Home,
  ListFilter,
  ListStart,
  LogOut,
  Pause,
  Play,
  RotateCcw,
  Send,
  Settings,
  Share2,
  Shield,
  Shuffle,
  SkipForward,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { FRANCHISES, getModeLabel, getRoleLabel, getSeatInfo } from '../data/iplData';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  calcBidIncrementLabel,
  calcNextBidLakhs,
  finishAuctionToXi,
  formatLakhs,
  getSavedDisplayName,
  getSavedRoomForCode,
  joinAuctionRoom,
  leaveAuctionRoom,
  placeAuctionBid,
  resetAuctionRoom,
  resolveCurrentLot,
  saveDisplayName,
  saveRoomRef,
  sendRoomChatMessage,
  setHostNextLot,
  startAuctionRoom,
  syncRoomBots,
  updateRoomSettings,
} from '../lib/auctionActions';
import { pickBotBidder } from '../lib/botStrategy';
import { soundEngine } from '../lib/sound';
import {
  AuctionEvent,
  AuctionRoom,
  ChatMessage,
  PlayerRole,
  RoomParticipant,
  RoomPlayer,
  TeamCode,
} from '../types/auction';
import { AIEvaluationBoard } from './AIEvaluationBoard';
import { FranchiseBadge } from './FranchiseBadge';
import { HostAiScoutPanel } from './HostAiScoutPanel';
import { PlayerPoolDrawer } from './PlayerPoolDrawer';
import { PlayingXIBuilder } from './PlayingXIBuilder';

interface AuctionRoomViewProps {
  roomCode: string;
  initialTeamCode?: TeamCode;
  playerUid: string;
  onActivatePlayerUid: (uid: string) => void;
  onEnterRoom: (code: string, teamCode: TeamCode, restoredUid?: string) => void;
  onLeaveRoom: () => void;
}

type WorkspaceTab = 'activity' | 'squad' | 'community' | 'settings' | 'ai_scout';

const QUICK_REACTIONS = ['🔥', '🔨', '💰', '👏', '😮'];

function tsToMs(ts: Timestamp | string | null | undefined): number {
  if (!ts) return Date.now();
  if (typeof ts === 'string') return new Date(ts).getTime() || 0;
  if (typeof ts === 'object' && 'toMillis' in ts && typeof ts.toMillis === 'function') {
    return ts.toMillis();
  }
  return 0;
}

export function AuctionRoomView({
  roomCode,
  initialTeamCode,
  playerUid,
  onActivatePlayerUid,
  onEnterRoom,
  onLeaveRoom,
}: AuctionRoomViewProps) {
  const upperCode = roomCode.trim().toUpperCase();

  const [room, setRoom] = useState<AuctionRoom | null>(null);
  const [participants, setParticipants] = useState<RoomParticipant[]>([]);
  const [players, setPlayers] = useState<RoomPlayer[]>([]);
  const [events, setEvents] = useState<AuctionEvent[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Join prompt if arriving via invite link without existing participant seat
  const [joinName, setJoinName] = useState(() => getSavedDisplayName());
  const [joinTeam, setJoinTeam] = useState<TeamCode>(initialTeamCode ?? 'MI');
  const [joining, setJoining] = useState(false);

  // Live timer
  const [remainingMs, setRemainingMs] = useState(0);
  const lastUrgentSecRef = useRef<number | null>(null);

  // Visual overlays & modals
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('activity');
  const [expandedSquads, setExpandedSquads] = useState<Record<string, boolean>>({});
  const [showPoolDrawer, setShowPoolDrawer] = useState(false);
  const [poolInitialFilter, setPoolInitialFilter] = useState<'upcoming' | 'sold' | 'unsold' | 'retained'>('upcoming');
  const [showFinishModal, setShowFinishModal] = useState(false);
  const [showResetModal, setShowResetModal] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [bidding, setBidding] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [muted, setMuted] = useState(() => soundEngine.isMuted());
  const [chatInput, setChatInput] = useState('');

  // Resolution stamp banner
  const [stampBanner, setStampBanner] = useState<AuctionRoom['lastResolution']>(null);
  const lastResolutionStampRef = useRef<number | null>(null);
  const initialEventsLoadedRef = useRef(false);
  const seenBidEventIdsRef = useRef<Set<string>>(new Set());

  // Firestore Real-Time Room Document Subscription
  useEffect(() => {
    setLoading(true);
    setErrorMsg(null);

    const roomRef = doc(db, 'rooms', upperCode);
    const unsubRoom = onSnapshot(
      roomRef,
      (snap) => {
        if (!snap.exists()) {
          setRoom(null);
          setErrorMsg(`Room ${upperCode} was not found.`);
          setLoading(false);
          return;
        }
        const data = { ...(snap.data() as AuctionRoom), id: snap.id };
        setRoom(data);
        setErrorMsg(null);
        setLoading(false);
      },
      (err) => {
        setErrorMsg(err.message);
        setLoading(false);
      }
    );

    return () => unsubRoom();
  }, [upperCode]);

  // Subcollection Real-Time Subscriptions
  useEffect(() => {
    if (!room?.id) return;

    const unsubParticipants = onSnapshot(
      query(collection(db, 'rooms', room.id, 'participants'), limit(12)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as RoomParticipant), id: d.id }))
          .sort((a, b) => tsToMs(a.joinedAt) - tsToMs(b.joinedAt));
        setParticipants(list);

        const mine = list.find((p) => p.uid === playerUid && !p.isBot);
        if (mine) {
          setExpandedSquads((prev) => (mine.teamCode in prev ? prev : { ...prev, [mine.teamCode]: true }));
          saveRoomRef({
            code: room.code,
            teamCode: mine.teamCode,
            mode: room.mode,
            displayName: mine.displayName,
            playerId: playerUid,
            lastVisitedAt: new Date().toISOString(),
          });
        } else {
          const currentTaken = list.find((p) => p.teamCode === joinTeam && !p.isBot);
          if (currentTaken) {
            const firstAvailable = FRANCHISES.find(
              (f) => !list.some((p) => p.teamCode === f.code && !p.isBot)
            );
            if (firstAvailable) {
              setJoinTeam(firstAvailable.code);
            }
          }
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `rooms/${room.id}/participants`)
    );

    const unsubPlayers = onSnapshot(
      query(collection(db, 'rooms', room.id, 'players'), limit(500)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as RoomPlayer), id: d.id }))
          .sort((a, b) => a.sortOrder - b.sortOrder);
        setPlayers(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `rooms/${room.id}/players`)
    );

    initialEventsLoadedRef.current = false;
    seenBidEventIdsRef.current.clear();

    const unsubEvents = onSnapshot(
      query(collection(db, 'rooms', room.id, 'events'), orderBy('createdAt', 'desc'), limit(60)),
      (snap) => {
        const list = snap.docs.map((d) => ({ ...(d.data() as AuctionEvent), id: d.id }));
        if (initialEventsLoadedRef.current) {
          for (const ev of list) {
            if (ev.eventType === 'bid' && !seenBidEventIdsRef.current.has(ev.id)) {
              soundEngine.playBid();
              break;
            }
          }
        }
        for (const ev of list) {
          seenBidEventIdsRef.current.add(ev.id);
        }
        initialEventsLoadedRef.current = true;
        setEvents(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `rooms/${room.id}/events`)
    );

    const unsubChat = onSnapshot(
      query(collection(db, 'rooms', room.id, 'chat'), orderBy('createdAt', 'desc'), limit(60)),
      (snap) => {
        setChatMessages(snap.docs.map((d) => ({ ...(d.data() as ChatMessage), id: d.id })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `rooms/${room.id}/chat`)
    );

    return () => {
      unsubParticipants();
      unsubPlayers();
      unsubEvents();
      unsubChat();
    };
  }, [playerUid, room?.id]);

  const myParticipant = useMemo(
    () => participants.find((p) => p.uid === playerUid && !p.isBot),
    [participants, playerUid]
  );

  const isHost = Boolean(room && room.hostUid === playerUid);

  const currentLot = useMemo(
    () => (room?.currentLotId ? players.find((p) => p.playerKey === room.currentLotId) ?? null : null),
    [room?.currentLotId, players]
  );

  const queuedNextPlayer = useMemo(
    () =>
      room?.nextLotId
        ? players.find((p) => p.playerKey === room.nextLotId && p.status === 'upcoming') ?? null
        : null,
    [room?.nextLotId, players]
  );

  const upcomingCount = useMemo(
    () => players.filter((p) => p.status === 'upcoming').length,
    [players]
  );

  // Trigger dramatic SOLD / UNSOLD stamp + sound when lastResolution updates
  useEffect(() => {
    const res = room?.lastResolution;
    if (!res?.resolvedAtMs) return;
    if (lastResolutionStampRef.current === res.resolvedAtMs) return;
    lastResolutionStampRef.current = res.resolvedAtMs;

    setStampBanner(res);
    if (res.status === 'sold') soundEngine.playSold();
    else soundEngine.playUnsold();

    const timer = setTimeout(() => setStampBanner(null), 1900);
    return () => clearTimeout(timer);
  }, [room?.lastResolution]);

  // Synchronized countdown loop + atomic resolution trigger
  const resolvingRef = useRef<string | null>(null);
  const playersRef = useRef<RoomPlayer[]>([]);
  playersRef.current = players;

  useEffect(() => {
    if (!room || room.status !== 'live' || !room.lotEndsAtMs || !room.currentLotId) {
      setRemainingMs(0);
      return;
    }

    const interval = setInterval(() => {
      const endsAtMs = room.lotEndsAtMs!;
      const nowMs = Date.now();
      const diff = Math.max(0, endsAtMs - nowMs);
      setRemainingMs(diff);

      const secCeil = Math.ceil(diff / 1000);
      if (secCeil > 0 && secCeil <= 3 && lastUrgentSecRef.current !== secCeil) {
        lastUrgentSecRef.current = secCeil;
        soundEngine.playTickUrgent();
      } else if (secCeil > 3) {
        lastUrgentSecRef.current = null;
      }

      const graceMs = isHost ? 0 : -1600;
      if (endsAtMs - nowMs <= graceMs && resolvingRef.current !== room.currentLotId) {
        const expectedId = room.currentLotId!;
        resolvingRef.current = expectedId;
        resolveCurrentLot(room.id, expectedId, playersRef.current, false).finally(() => {
          setTimeout(() => {
            resolvingRef.current = null;
          }, 900);
        });
      }
    }, 100);

    return () => clearInterval(interval);
  }, [room?.id, room?.status, room?.lotEndsAtMs, room?.currentLotId, isHost]);

  // Practice Bot Bidding Engine (executed strictly by Host client)
  useEffect(() => {
    if (!isHost || !room || room.status !== 'live' || !currentLot) return;
    if (!participants.some((p) => p.isBot)) return;

    const delayMs = 850 + Math.floor(Math.random() * 650);
    const timer = setTimeout(async () => {
      const bot = pickBotBidder(room, currentLot, participants, players);
      if (!bot) return;
      try {
        await placeAuctionBid(room.id, bot.teamCode);
      } catch {
        // ignore race conflicts
      }
    }, delayMs);

    return () => clearTimeout(timer);
  }, [
    isHost,
    room?.id,
    room?.status,
    room?.currentLotId,
    room?.currentBidLakhs,
    room?.currentBidderTeam,
    currentLot,
    participants,
    players,
  ]);

  const handleJoinFromInvite = async () => {
    const clean = joinName.trim();
    if (!clean || !room) {
      setActionError('Enter your name first.');
      return;
    }
    saveDisplayName(clean);
    setJoining(true);
    setActionError(null);
    try {
      const joined = await joinAuctionRoom({
        roomCode: room.code,
        displayName: clean,
        teamCode: joinTeam,
        autoAssignSeat: room.mode === 'movies',
      });
      saveRoomRef({
        code: joined.code,
        teamCode: joined.teamCode,
        mode: room.mode,
        displayName: clean,
        playerId: joined.playerUid,
        lastVisitedAt: new Date().toISOString(),
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to join room');
    } finally {
      setJoining(false);
    }
  };

  const handlePlaceBid = async () => {
    if (!room || !myParticipant || !currentLot || bidding) return;
    setBidding(true);
    setActionError(null);
    try {
      await placeAuctionBid(room.id, myParticipant.teamCode);
      soundEngine.playBid();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Bid rejected');
    } finally {
      setBidding(false);
    }
  };

  const handleStartAuction = async () => {
    if (!room || !isHost) return;
    try {
      await startAuctionRoom(room.id);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to start auction');
    }
  };

  const handleToggleBots = async (nextVal: boolean) => {
    if (!room || !isHost) return;
    try {
      await syncRoomBots(room, participants, players, nextVal);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update practice bots');
    }
  };

  const handleTogglePause = async () => {
    if (!room || !isHost) return;
    const nextStatus = room.status === 'live' ? 'paused' : 'live';
    try {
      await updateRoomSettings(room, participants, { status: nextStatus });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update auction state');
    }
  };

  const handleSkipLot = async () => {
    if (!room || !isHost || !room.currentLotId) return;
    try {
      await resolveCurrentLot(room.id, room.currentLotId, players, true);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to skip lot');
    }
  };

  const handleQueueNext = async (player: RoomPlayer | null) => {
    if (!room || !isHost) return;
    setActionError(null);
    try {
      await setHostNextLot(room, player);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to queue next lot');
    }
  };

  const handleFinishAuction = async (autoTopUp: boolean) => {
    if (!room || !isHost) return;
    setFinishing(true);
    setActionError(null);
    try {
      await finishAuctionToXi(room, participants, players, autoTopUp);
      setShowFinishModal(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to finish auction');
    } finally {
      setFinishing(false);
    }
  };

  const handleResetAuction = async () => {
    if (!room || !isHost) return;
    setResetting(true);
    setActionError(null);
    try {
      await resetAuctionRoom(room, participants, players);
      setShowResetModal(false);
      setStampBanner(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to reset auction');
    } finally {
      setResetting(false);
    }
  };

  const handleUpdateSettings = async (opts: {
    bidTimerSeconds?: number;
    playingXiMaxOs?: number;
    randomOrder?: boolean;
  }) => {
    if (!room || !isHost) return;
    try {
      await updateRoomSettings(room, participants, opts);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update settings');
    }
  };

  const handleSendChat = async (content: string, msgType: 'text' | 'reaction' = 'text') => {
    if (!room || !content.trim()) return;
    const senderName = myParticipant?.displayName || joinName || 'Spectator';
    const teamCode = myParticipant?.teamCode || null;
    if (msgType === 'text') setChatInput('');
    try {
      await sendRoomChatMessage(room.id, senderName, teamCode, content, msgType);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to send message');
    }
  };

  const [leavingRoom, setLeavingRoom] = useState(false);

  const handleExitRoom = async () => {
    if (!room) {
      onLeaveRoom();
      return;
    }
    setLeavingRoom(true);
    try {
      await leaveAuctionRoom(room, participants, playerUid);
    } catch (err) {
      console.error('Failed to leave room:', err);
    } finally {
      setLeavingRoom(false);
      onLeaveRoom();
    }
  };

  const handleCopyInvite = async () => {
    if (!room) return;
    const url = `${window.location.origin}/?room=${room.code}&mode=${room.mode}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore
    }
  };

  const getShareMessage = () => {
    if (!room) return '';
    const url = `${window.location.origin}/?room=${room.code}&mode=${room.mode}`;
    if (room.mode === 'movies') {
      return `Join my Movie Auction Arena room (${room.code})! Build your dream 11 film slate & bid on 349+ blockbusters: ${url}`;
    }
    if (room.mode === 'motors') {
      return `Join my Garage Motors Auction room (${room.code})! Bid on 260+ iconic supercars, superbikes & Indian beasts: ${url}`;
    }
    return `Join my IPL Auction Arena room (${room.code})! Pick your franchise & bid live: ${url}`;
  };

  const whatsappShareUrl = room
    ? `https://wa.me/?text=${encodeURIComponent(getShareMessage())}`
    : '#';

  const handleDownloadSquad = (team: RoomParticipant) => {
    if (!room) return;
    const seat = getSeatInfo(team.teamCode, room.mode);
    const owned = players.filter(
      (p) => p.soldToTeam === team.teamCode && (p.status === 'sold' || p.status === 'retained')
    );
    const rosterType = room.mode === 'movies' ? 'Slate' : room.mode === 'motors' ? 'Garage' : 'Squad';
    const quotaType = room.mode === 'movies' ? 'Intl' : room.mode === 'motors' ? 'Exotic' : 'Overseas';
    const lines = [
      `${seat.label} (${team.displayName})`,
      `Purse Left: ₹${formatLakhs(team.purseRemainingLakhs)} | ${rosterType}: ${team.squadCount} | ${quotaType}: ${team.overseasCount}/8`,
      '--------------------------------------------------',
      ...owned.map(
        (p) =>
          `${p.role.padEnd(4)} | ${p.name}${p.isOverseas ? ` (${quotaType})` : ''} — ₹${formatLakhs(p.soldPriceLakhs ?? p.basePriceLakhs)}`
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${seat.shortBadge}_roster_${room.code}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const unifiedFeed = useMemo(() => {
    type FeedItem =
      | { kind: 'event'; ms: number; data: AuctionEvent }
      | { kind: 'chat'; ms: number; data: ChatMessage };

    const merged: FeedItem[] = [
      ...events.map((e) => ({ kind: 'event' as const, ms: tsToMs(e.createdAt), data: e })),
      ...chatMessages.map((c) => ({ kind: 'chat' as const, ms: tsToMs(c.createdAt), data: c })),
    ];
    return merged.sort((a, b) => a.ms - b.ms);
  }, [events, chatMessages]);

  if (loading) {
    return (
      <div className="min-h-[100dvh] stadium-backdrop flex items-center justify-center p-6">
        <div className="text-sm text-[#8E9BB0]">Connecting to Auction Room {upperCode}...</div>
      </div>
    );
  }

  if (errorMsg || !room) {
    return (
      <div className="min-h-[100dvh] stadium-backdrop flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-md w-full rounded-2xl bg-[#111622] border border-white/10 p-6 text-center space-y-4">
          <h2 className="font-display text-2xl font-bold text-white">Room Unavailable</h2>
          <p className="text-xs text-[#8E9BB0]">{errorMsg || 'Room not found.'}</p>
          <button
            type="button"
            onClick={onLeaveRoom}
            className="px-5 py-2.5 rounded-xl bg-[#F5B82E] text-[#080B11] text-xs font-semibold"
          >
            Back to Lobby
          </button>
        </div>
      </div>
    );
  }

  const isMovies = room.mode === 'movies';
  const isMotors = room.mode === 'motors';
  const isRandomMode = room.randomOrder !== false;
  const hasBidder = Boolean(room.currentBidderTeam);
  const nextBidLakhs = currentLot
    ? calcNextBidLakhs(room.currentBidLakhs, currentLot.basePriceLakhs, hasBidder, room.mode)
    : 0;
  const incrementLabel = currentLot
    ? calcBidIncrementLabel(room.currentBidLakhs, hasBidder, room.mode)
    : '';

  let bidDisabledReason: string | null = null;
  if (!myParticipant) bidDisabledReason = 'Join Seat Above to Bid';
  else if (room.status !== 'live' || !currentLot) bidDisabledReason = 'Bidding Paused';
  else if (room.currentBidderTeam === myParticipant.teamCode) bidDisabledReason = 'Highest Bid Held';
  else if (myParticipant.squadCount >= 25)
    bidDisabledReason = isMovies ? 'Slate Full (25/25)' : isMotors ? 'Garage Full (25/25)' : 'Squad Full (25/25)';
  else if (currentLot.isOverseas && myParticipant.overseasCount >= 8)
    bidDisabledReason = isMovies
      ? 'Max 8 Intl/Marvel Reached'
      : isMotors
        ? 'Max 8 Global Exotics Reached'
        : 'Max 8 Overseas Reached';
  else if (myParticipant.purseRemainingLakhs < nextBidLakhs) bidDisabledReason = 'Insufficient Purse';

  const timerPct =
    room.status === 'live' && room.bidTimerSeconds > 0
      ? Math.min(100, Math.max(0, (remainingMs / (room.bidTimerSeconds * 1000)) * 100))
      : 0;
  const displaySeconds = Math.ceil(remainingMs / 1000);
  const isUrgent = room.status === 'live' && displaySeconds > 0 && displaySeconds <= 3;

  const teamsUnder11 = participants.filter((p) => p.squadCount < 11);
  const totalSoldPlayers = participants.reduce((acc, p) => acc + p.squadCount, 0);

  const openPoolForQueue = () => {
    setPoolInitialFilter('upcoming');
    setShowPoolDrawer(true);
  };

  return (
    <div className="min-h-[100dvh] stadium-backdrop flex flex-col">
      {/* Compact Broadcast Room Top Bar */}
      <header className="sticky top-0 z-30 border-b border-white/8 bg-[#080B11]/92 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-mono-tabular text-sm font-bold text-[#F5B82E] tracking-wider whitespace-nowrap">
              {room.code}
            </span>
            <span className="text-[#8E9BB0]/40">|</span>
            <span className="text-[11px] font-semibold text-white whitespace-nowrap hidden sm:inline">
              {isMovies ? 'MOVIES' : isMotors ? 'MOTORS' : room.mode === 'mini' ? 'IPL MINI' : 'IPL MEGA'}
            </span>
            <span className="text-[#8E9BB0]/40 hidden sm:inline">|</span>
            <span className="font-mono-tabular text-xs text-[#9AA6BA] whitespace-nowrap">
              {participants.filter((p) => !p.isBot).length}/{participants.length || 10}
            </span>
            <a
              href={whatsappShareUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center hover:bg-emerald-500/25 transition-colors shrink-0"
              title="Share on WhatsApp"
              aria-label="Share on WhatsApp"
            >
              <Share2 className="w-3.5 h-3.5" />
            </a>
            <button
              type="button"
              onClick={handleCopyInvite}
              className="w-8 h-8 rounded-lg bg-[#181F30] border border-white/10 text-white flex items-center justify-center hover:border-white/25 transition-colors shrink-0"
              title="Copy Invite Link"
              aria-label="Copy Invite Link"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {isHost && (room.status === 'live' || room.status === 'paused') && (
              <button
                type="button"
                onClick={() => setShowFinishModal(true)}
                className="h-8 px-2.5 sm:px-3 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-xs font-semibold flex items-center gap-1.5 hover:bg-emerald-500/25 transition-colors whitespace-nowrap"
              >
                <Flag className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Finish Auction</span>
                <span className="sm:hidden">Finish</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                const next = !muted;
                soundEngine.setMuted(next);
                setMuted(next);
              }}
              className="w-8 h-8 rounded-lg bg-[#181F30] border border-white/10 text-[#F5B82E] flex items-center justify-center hover:border-white/25 transition-colors"
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            >
              {muted ? <VolumeX className="w-4 h-4 text-[#8E9BB0]" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              disabled={leavingRoom}
              onClick={handleExitRoom}
              className="h-8 px-2.5 sm:px-3 rounded-lg bg-red-500/10 border border-red-500/25 text-red-300 text-xs font-semibold flex items-center gap-1.5 hover:bg-red-500/20 transition-colors whitespace-nowrap disabled:opacity-50"
              title="Leave Room & Exit"
              aria-label="Leave Room & Exit"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{leavingRoom ? 'Leaving...' : 'Leave Room'}</span>
              <span className="sm:hidden">{leavingRoom ? '...' : 'Exit'}</span>
            </button>

            <button
              type="button"
              disabled={leavingRoom}
              onClick={handleExitRoom}
              className="w-8 h-8 rounded-lg bg-[#181F30] border border-white/10 text-white flex items-center justify-center hover:border-white/25 transition-colors"
              title="Leave Room and Return to Home"
              aria-label="Leave Room and Return to Home"
            >
              <Home className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-5 space-y-4 safe-bottom-pad">
        {actionError && (
          <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-2.5 text-xs text-red-200 flex items-center justify-between gap-3">
            <span>{actionError}</span>
            <button type="button" onClick={() => setActionError(null)} className="text-red-300 hover:text-white shrink-0">
              Dismiss
            </button>
          </div>
        )}

        {/* Inline Seat Claim Prompt if User Opened a Shared Link Without an Active Session Seat */}
        {!myParticipant && (room.status === 'waiting' || room.status === 'live' || room.status === 'paused') && (() => {
          const savedSeat = getSavedRoomForCode(room.code);
          const matchingSaved = savedSeat?.playerId
            ? participants.find((p) => p.uid === savedSeat.playerId && !p.isBot)
            : undefined;
          const savedSeatInfo = matchingSaved ? getSeatInfo(matchingSaved.teamCode, room.mode) : null;
          return (
            <div className="rounded-2xl bg-[#111622] border border-[#F5B82E]/35 p-4 sm:p-5 space-y-3 sm:space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-white">Join Room {room.code}</h3>
                  <p className="text-xs text-[#8E9BB0]">
                    {isMovies
                      ? 'Enter your name to take an open studio seat and start bidding.'
                      : 'Enter your name and claim an open or bot franchise seat to start bidding.'}
                  </p>
                </div>

                {matchingSaved && savedSeatInfo && (
                  <button
                    type="button"
                    onClick={() => {
                      saveDisplayName(matchingSaved.displayName);
                      setJoinName(matchingSaved.displayName);
                      onActivatePlayerUid(matchingSaved.uid);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 transition-colors whitespace-nowrap"
                  >
                    Resume as {matchingSaved.displayName} ({savedSeatInfo.shortBadge})
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 sm:gap-3">
                <input
                  type="text"
                  maxLength={28}
                  value={joinName}
                  onChange={(e) => setJoinName(e.target.value)}
                  placeholder="Your name"
                  className={`${isMovies ? 'sm:col-span-8' : 'sm:col-span-4'} h-10 px-3.5 rounded-xl bg-[#080B11] border border-white/12 text-xs text-white focus:outline-none focus:border-[#F5B82E]`}
                />
                {!isMovies && (
                  <select
                    value={joinTeam}
                    onChange={(e) => setJoinTeam(e.target.value as TeamCode)}
                    className="sm:col-span-5 h-10 px-3 rounded-xl bg-[#080B11] border border-white/12 text-xs text-white focus:outline-none focus:border-[#F5B82E]"
                  >
                    {FRANCHISES.map((f) => {
                      const holder = participants.find((p) => p.teamCode === f.code);
                      const takenByHuman = Boolean(holder && !holder.isBot);
                      return (
                        <option key={f.code} value={f.code} disabled={takenByHuman}>
                          {f.name} {takenByHuman ? `(Taken by ${holder?.displayName})` : holder?.isBot ? '(Take over Bot)' : '(Open)'}
                        </option>
                      );
                    })}
                  </select>
                )}
                <button
                  type="button"
                  disabled={joining}
                  onClick={handleJoinFromInvite}
                  className={`${isMovies ? 'sm:col-span-4' : 'sm:col-span-3'} h-10 rounded-xl bg-[#F5B82E] text-[#080B11] font-semibold text-xs hover:bg-[#f7c54f] disabled:opacity-50`}
                >
                  {joining ? 'Joining...' : isMovies ? 'Join Movies Room' : 'Claim Franchise'}
                </button>
              </div>
            </div>
          );
        })()}

        {/* PHASE ROUTER */}
        {room.status === 'xi_selection' ? (
          <PlayingXIBuilder
            room={room}
            participants={participants}
            players={players}
            myParticipant={myParticipant}
            isHost={isHost}
          />
        ) : room.status === 'evaluating' || room.status === 'completed' ? (
          <AIEvaluationBoard
            room={room}
            participants={participants}
            players={players}
            myParticipant={myParticipant}
            isHost={isHost}
            onEnterRoom={onEnterRoom}
            onLeaveRoom={onLeaveRoom}
          />
        ) : (
          <div className="space-y-3.5 sm:space-y-4">
            {/* Responsive Purse & Squad Ledger Strip (Mobile Scroll + Desktop 10-Col) */}
            {participants.length > 0 && room.status !== 'waiting' && (
              <>
                <div className="flex md:hidden items-center gap-2 overflow-x-auto pb-1 snap-x">
                  {participants.map((p) => {
                    const seat = getSeatInfo(p.teamCode, room.mode);
                    const isMine = p.uid === playerUid && !p.isBot;
                    const isTop = room.currentBidderTeam === p.teamCode;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setActiveTab('squad');
                          setExpandedSquads((prev) => ({ ...prev, [p.teamCode]: true }));
                        }}
                        className={`snap-start shrink-0 min-w-[102px] rounded-xl px-2.5 py-2 border text-left transition-colors ${
                          isTop
                            ? 'bg-[#F5B82E]/15 border-[#F5B82E]'
                            : isMine
                              ? 'bg-[#181F30] border-emerald-500/45'
                              : 'bg-[#111622] border-white/8'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <FranchiseBadge teamCode={p.teamCode} mode={room.mode} size="xs" />
                            <span className="text-[11px] font-bold text-white truncate">
                              {isMovies ? p.displayName.split(' ')[0] : seat.code}
                            </span>
                          </div>
                          <span className="font-mono-tabular text-[10px] text-[#8E9BB0]">{p.squadCount}</span>
                        </div>
                        <div className="font-mono-tabular text-[11px] font-semibold text-emerald-400 mt-1 truncate">
                          {formatLakhs(p.purseRemainingLakhs)}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="hidden md:grid grid-cols-5 lg:grid-cols-10 gap-2">
                  {participants.map((p) => {
                    const seat = getSeatInfo(p.teamCode, room.mode);
                    const isMine = p.uid === playerUid && !p.isBot;
                    const isTop = room.currentBidderTeam === p.teamCode;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setActiveTab('squad');
                          setExpandedSquads((prev) => ({ ...prev, [p.teamCode]: true }));
                        }}
                        className={`rounded-xl px-2.5 py-2 border text-left transition-colors ${
                          isTop
                            ? 'bg-[#F5B82E]/15 border-[#F5B82E]'
                            : isMine
                              ? 'bg-[#181F30] border-emerald-500/40'
                              : 'bg-[#111622] border-white/8 hover:border-white/20'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <FranchiseBadge teamCode={p.teamCode} mode={room.mode} size="xs" />
                            <span className="text-[11px] font-bold text-white truncate">
                              {isMovies ? p.displayName.split(' ')[0] : seat.code}
                            </span>
                          </div>
                          <span className="font-mono-tabular text-[10px] text-[#8E9BB0]">{p.squadCount}</span>
                        </div>
                        <div className="font-mono-tabular text-[11px] font-semibold text-emerald-400 mt-1 truncate">
                          {formatLakhs(p.purseRemainingLakhs)}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
              {/* Left/Primary Broadcast Stage — Sticky on Laptop */}
              <div className="lg:col-span-5 lg:sticky lg:top-[4.5rem] space-y-4">
                {room.status === 'waiting' ? (
                  <div className="rounded-2xl bg-[#111622] border border-white/10 p-4 sm:p-6 space-y-4 sm:space-y-5">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <div className="text-xs font-semibold text-[#F5B82E]">Waiting Lobby</div>
                        <h2 className="font-display text-2xl sm:text-3xl font-bold text-white mt-0.5">
                          {getModeLabel(room.mode)}
                        </h2>
                        <p className="text-xs text-[#8E9BB0] mt-1">
                          Share room code <span className="font-mono-tabular text-white font-semibold">{room.code}</span> with friends or launch with practice bots.
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {FRANCHISES.map((f) => {
                        const holder = participants.find((p) => p.teamCode === f.code);
                        const seat = getSeatInfo(f.code, room.mode);
                        return (
                          <div
                            key={f.code}
                            className={`rounded-xl px-2.5 sm:px-3 py-2 sm:py-2.5 border flex items-center gap-2 sm:gap-2.5 ${
                              holder
                                ? 'bg-[#181F30] border-white/12'
                                : 'bg-[#0C1019] border-white/5 opacity-55'
                            }`}
                          >
                            <FranchiseBadge teamCode={f.code} mode={room.mode} size="sm" />
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-semibold text-white truncate">{seat.label}</div>
                              <div className="text-[11px] text-[#8E9BB0] truncate">
                                {holder
                                  ? `${holder.displayName}${holder.isBot ? ' (Bot)' : ''}`
                                  : 'Open seat'}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {isHost ? (
                      <div className="space-y-2.5 pt-1">
                        <button
                          type="button"
                          onClick={() => handleUpdateSettings({ randomOrder: !isRandomMode })}
                          className="w-full rounded-xl px-4 py-3 bg-[#0C1019] border border-white/10 flex items-center justify-between gap-3 text-xs hover:border-white/25 transition-colors"
                        >
                          <span className="flex items-center gap-2 text-white font-medium text-left">
                            <Shuffle className="w-4 h-4 text-[#F5B82E] shrink-0" />
                            <span>Random Shuffle Mode</span>
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded font-semibold shrink-0 ${
                              isRandomMode ? 'bg-[#F5B82E] text-[#080B11]' : 'bg-white/10 text-[#8E9BB0]'
                            }`}
                          >
                            {isRandomMode ? 'ON' : 'OFF'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleToggleBots(!room.fillBots)}
                          className="w-full rounded-xl px-4 py-3 bg-[#0C1019] border border-white/10 flex items-center justify-between gap-3 text-xs hover:border-white/25 transition-colors"
                        >
                          <span className="flex items-center gap-2 text-white font-medium text-left">
                            <Bot className="w-4 h-4 text-emerald-400 shrink-0" />
                            <span>Fill Empty Seats with Practice Bots</span>
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded font-semibold shrink-0 ${
                              room.fillBots ? 'bg-emerald-500 text-[#080B11]' : 'bg-white/10 text-[#8E9BB0]'
                            }`}
                          >
                            {room.fillBots ? 'ON' : 'OFF'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={openPoolForQueue}
                          className="w-full rounded-xl px-4 py-2.5 bg-[#181F30] border border-white/10 flex items-center justify-between gap-2 text-xs text-white hover:border-[#F5B82E]/40 transition-colors"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <ListStart className="w-4 h-4 text-[#F5B82E] shrink-0" />
                            <span className="truncate">
                              {queuedNextPlayer
                                ? `Opening Pick: ${queuedNextPlayer.name}`
                                : isMovies
                                  ? 'Pick Opening Movie (Optional)'
                                  : 'Pick Opening Player (Optional)'}
                            </span>
                          </span>
                          <span className="text-[11px] text-[#F5B82E] font-semibold shrink-0">Browse</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleStartAuction}
                          className="w-full h-12 rounded-xl bg-[#F5B82E] text-[#080B11] font-bold text-sm flex items-center justify-center gap-2 hover:bg-[#f7c54f] active:scale-[0.99] transition-all"
                        >
                          <Play className="w-4 h-4 fill-current" />
                          Start Live Auction
                        </button>
                      </div>
                    ) : (
                      <div className="rounded-xl bg-[#181F30] border border-white/8 p-4 text-center text-xs text-[#9AA6BA]">
                        Waiting for the room host to start the auction...
                      </div>
                    )}
                  </div>
                ) : (
                  /* REDESIGNED BROADCAST AUCTION STAGE CARD */
                  <div className="rounded-2xl bg-[#111622] border border-white/10 overflow-hidden shadow-2xl relative">
                    <div className="h-1.5 w-full bg-[#080B11] overflow-hidden">
                      <div
                        className={`h-full transition-all duration-100 ${
                          isUrgent ? 'bg-red-500' : room.currentBidderTeam ? 'bg-[#F5B82E]' : 'bg-emerald-500'
                        }`}
                        style={{ width: `${timerPct}%` }}
                      />
                    </div>

                    <AnimatePresence>
                      {stampBanner && (
                        <motion.div
                          initial={{ opacity: 0, scale: 0.92 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 1.04 }}
                          transition={{ duration: 0.18 }}
                          className="absolute inset-0 z-20 bg-[#080B11]/94 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center"
                        >
                          {stampBanner.status === 'sold' && stampBanner.teamCode ? (
                            <>
                              <div className="inline-flex items-center gap-2 text-xs font-bold text-emerald-400 mb-2">
                                <Gavel className="w-4 h-4" />
                                <span>HAMMER DOWN</span>
                              </div>
                              <div className="font-display text-5xl font-extrabold tracking-wider text-emerald-400">
                                SOLD
                              </div>
                              <div className="text-lg font-bold text-white mt-2 break-words max-w-full">
                                {stampBanner.playerName}
                              </div>
                              <div className="mt-3 flex flex-wrap items-center justify-center gap-2.5 bg-[#181F30] border border-white/12 px-4 py-2 rounded-xl">
                                <FranchiseBadge teamCode={stampBanner.teamCode} mode={room.mode} size="sm" />
                                <span className="text-sm font-semibold text-white">
                                  {getSeatInfo(stampBanner.teamCode, room.mode).label}
                                </span>
                                <span className="font-mono-tabular text-sm font-bold text-[#F5B82E]">
                                  ₹{formatLakhs(stampBanner.priceLakhs)}
                                </span>
                              </div>
                            </>
                          ) : (
                            <>
                              <div className="font-display text-5xl font-extrabold tracking-wider text-slate-400">
                                UNSOLD
                              </div>
                              <div className="text-base font-semibold text-white mt-2 break-words max-w-full">
                                {stampBanner.playerName}
                              </div>
                              <div className="text-xs text-[#8E9BB0] mt-1">No bids received</div>
                            </>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {currentLot ? (
                      <div className="p-4 sm:p-5 space-y-4">
                        {/* Hairline Metadata Bar (Zero Pill Bloat) */}
                        <div className="flex items-center justify-between gap-3 pb-2.5 border-b border-white/8 text-[11px] sm:text-xs">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
                            <span className="font-semibold text-[#F5B82E] whitespace-nowrap">
                              {getRoleLabel(room.mode, currentLot.role)}
                            </span>
                            <span className="text-[#5B677D]">·</span>
                            <span className="text-[#CBD5E1] inline-flex items-center gap-1 whitespace-nowrap">
                              {currentLot.isOverseas && <Globe className="w-3.5 h-3.5 text-sky-400 shrink-0" />}
                              <span>
                                {isMovies
                                  ? currentLot.stats?.bowlingStyle || currentLot.country
                                  : isMotors
                                    ? currentLot.stats?.bowlingStyle || (currentLot.country === 'IND' ? 'India' : 'Import')
                                    : currentLot.country}
                              </span>
                            </span>
                            <span className="text-[#5B677D]">·</span>
                            <span className="text-[#8E9BB0] break-words">{currentLot.setName}</span>
                          </div>
                          <span className="font-mono-tabular text-[11px] text-[#8E9BB0] shrink-0 whitespace-nowrap">
                            {upcomingCount} left
                          </span>
                        </div>

                        {/* Full-Width Unwrapped Lot Headline — Never Clipped, Never Muted */}
                        <div className="space-y-1.5">
                          <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-white leading-[1.06] tracking-tight break-words">
                            {currentLot.name}
                          </h2>
                          <p className="text-xs sm:text-sm text-[#9AA6BA] leading-relaxed break-words">
                            {isMovies
                              ? `${currentLot.stats?.battingStyle ?? 'Studio'} · ${currentLot.stats?.specialty ?? ''}`
                              : isMotors
                                ? `${currentLot.stats?.battingStyle ?? 'Brand'} · ${currentLot.stats?.specialty ?? ''}`
                                : currentLot.stats?.specialty ||
                                  `${currentLot.stats?.battingStyle} · ${currentLot.stats?.bowlingStyle}`}
                          </p>
                        </div>

                        {/* Split Broadcast Bid Stage & Countdown Clock */}
                        <div className="rounded-xl bg-[#0B0F18] border border-white/8 p-3.5 sm:p-4 flex items-center justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#8E9BB0]">
                              {hasBidder ? 'Current Highest Bid' : 'Opening Base Price'}
                            </div>
                            <div
                              className={`font-mono-tabular text-2xl sm:text-3xl font-extrabold leading-none ${
                                hasBidder ? 'text-emerald-400' : 'text-white'
                              }`}
                            >
                              ₹{formatLakhs(hasBidder ? room.currentBidLakhs : currentLot.basePriceLakhs)}
                            </div>
                            {room.currentBidderTeam ? (
                              <div className="flex items-center gap-2 pt-1 min-w-0">
                                <FranchiseBadge teamCode={room.currentBidderTeam} mode={room.mode} size="xs" />
                                <span className="text-xs font-semibold text-white truncate">
                                  {getSeatInfo(room.currentBidderTeam, room.mode).label}
                                </span>
                                {room.currentBidderName && (
                                  <span className="text-[11px] text-[#8E9BB0] truncate hidden sm:inline">
                                    ({room.currentBidderName})
                                  </span>
                                )}
                              </div>
                            ) : (
                              <div className="text-[11px] text-[#8E9BB0] pt-1">
                                No bids yet — open the bidding
                              </div>
                            )}
                          </div>

                          <div
                            className={`w-14 h-14 sm:w-16 sm:h-16 rounded-xl border flex flex-col items-center justify-center shrink-0 transition-colors ${
                              room.status === 'paused'
                                ? 'bg-amber-500/10 border-amber-500/40 text-amber-300'
                                : isUrgent
                                  ? 'bg-red-500/15 border-red-500/60 text-red-400'
                                  : 'bg-[#141A29] border-white/12 text-white'
                            }`}
                          >
                            <span className="font-mono-tabular text-xl sm:text-2xl font-extrabold leading-none">
                              {room.status === 'paused' ? 'II' : displaySeconds}
                            </span>
                            <span className="text-[9px] font-semibold text-[#8E9BB0] mt-0.5 tracking-wider">
                              {room.status === 'paused' ? 'PAUSED' : 'SEC'}
                            </span>
                          </div>
                        </div>

                        {/* 4-Column Hairline Stats Strip */}
                        <div className="grid grid-cols-4 divide-x divide-white/8 rounded-xl bg-[#0B0F18] border border-white/8 py-2.5 text-center">
                          <div className="px-1">
                            <div className="text-[10px] text-[#8E9BB0]">Rating</div>
                            <div className="font-mono-tabular text-xs sm:text-sm font-bold text-[#F5B82E] mt-0.5">
                              {currentLot.stats?.rating ?? 80}
                            </div>
                          </div>
                          <div className="px-1">
                            <div className="text-[10px] text-[#8E9BB0]">
                              {isMovies ? 'Year' : isMotors ? 'Model Year' : 'Matches'}
                            </div>
                            <div className="font-mono-tabular text-xs sm:text-sm font-bold text-white mt-0.5">
                              {currentLot.stats?.matches ?? 0}
                            </div>
                          </div>
                          <div className="px-1">
                            <div className="text-[10px] text-[#8E9BB0]">
                              {isMovies ? 'Box Office' : isMotors ? 'Horsepower' : currentLot.role === 'BOWL' ? 'Wickets' : 'Runs'}
                            </div>
                            <div className="font-mono-tabular text-xs sm:text-sm font-bold text-white mt-0.5">
                              {isMovies
                                ? `₹${(currentLot.stats?.runs ?? 0).toLocaleString('en-IN')} Cr`
                                : isMotors
                                  ? `${currentLot.stats?.runs ?? 0} HP`
                                  : currentLot.role === 'BOWL'
                                    ? currentLot.stats?.wickets ?? 0
                                    : currentLot.stats?.runs ?? 0}
                            </div>
                          </div>
                          <div className="px-1">
                            <div className="text-[10px] text-[#8E9BB0]">
                              {isMovies ? 'IMDb' : isMotors ? 'Top Speed' : currentLot.role === 'BOWL' ? 'Economy' : 'Strike Rate'}
                            </div>
                            <div className="font-mono-tabular text-xs sm:text-sm font-bold text-white mt-0.5">
                              {isMovies
                                ? `${currentLot.stats?.strikeRate ?? 7.5}/10`
                                : isMotors
                                  ? `${currentLot.stats?.batAvg ?? 0} km/h`
                                  : currentLot.role === 'BOWL'
                                    ? currentLot.stats?.economy ?? 0
                                    : currentLot.stats?.strikeRate ?? 0}
                            </div>
                          </div>
                        </div>

                        {isMotors && currentLot.stats && (
                          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[#0B0F18] border border-white/6 text-[11px] text-[#8E9BB0]">
                            <span>0–100 km/h: <strong className="text-white font-mono-tabular">{currentLot.stats.strikeRate}s</strong></span>
                            <span>Engine: <strong className="text-white font-mono-tabular">{currentLot.stats.wickets > 0 ? `${currentLot.stats.wickets} cc` : 'EV / Hybrid'}</strong></span>
                            <span>Torque: <strong className="text-white font-mono-tabular">{currentLot.stats.economy} Nm</strong></span>
                          </div>
                        )}

                        {/* Up Next & Random Shuffle Status Bar */}
                        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#0B0F18] border border-white/8 text-[11px]">
                          <div className="flex items-center gap-2 min-w-0">
                            {queuedNextPlayer ? (
                              <>
                                <ListStart className="w-3.5 h-3.5 text-[#F5B82E] shrink-0" />
                                <span className="text-[#8E9BB0] shrink-0">Up Next:</span>
                                <span className="text-white font-semibold break-words">
                                  {queuedNextPlayer.name}
                                </span>
                              </>
                            ) : (
                              <>
                                <Shuffle className={`w-3.5 h-3.5 shrink-0 ${isRandomMode ? 'text-emerald-400' : 'text-[#8E9BB0]'}`} />
                                <span className="text-[#8E9BB0]">
                                  {isRandomMode
                                    ? 'Random Shuffle ON — pool shuffles after each lot'
                                    : 'Catalog Order — sequential queue'}
                                </span>
                              </>
                            )}
                          </div>

                          {isHost && (
                            <div className="flex items-center gap-1.5 shrink-0">
                              {queuedNextPlayer && (
                                <button
                                  type="button"
                                  onClick={() => handleQueueNext(null)}
                                  className="px-2 py-1 rounded bg-white/8 text-[#9AA6BA] hover:text-white text-[10px] font-medium whitespace-nowrap"
                                >
                                  Clear
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={openPoolForQueue}
                                className="px-2.5 py-1 rounded bg-[#181F30] border border-white/12 text-[#F5B82E] hover:border-[#F5B82E]/50 text-[10px] font-semibold whitespace-nowrap"
                              >
                                {queuedNextPlayer ? 'Change' : 'Pick Next'}
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Primary Bid Action Dock */}
                        <div className="flex items-center gap-2.5 pt-0.5">
                          <div className="shrink-0 text-left pr-1">
                            <div className="text-[10px] text-[#8E9BB0]">Your Purse</div>
                            <div className="font-mono-tabular text-xs sm:text-sm font-bold text-emerald-400">
                              {myParticipant ? formatLakhs(myParticipant.purseRemainingLakhs) : '—'}
                            </div>
                            {myParticipant && (
                              <div className="font-mono-tabular text-[10px] text-[#8E9BB0]">
                                {isMovies ? 'Intl' : 'OS'} {myParticipant.overseasCount}/8 · {myParticipant.squadCount}/25
                              </div>
                            )}
                          </div>

                          <button
                            type="button"
                            disabled={Boolean(bidDisabledReason) || bidding}
                            onClick={handlePlaceBid}
                            className={`flex-1 h-12 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-45 disabled:cursor-not-allowed ${
                              !hasBidder
                                ? 'bg-emerald-500 text-[#080B11] hover:bg-emerald-400'
                                : 'bg-[#F5B82E] text-[#080B11] hover:bg-[#f7c54f]'
                            }`}
                          >
                            {bidDisabledReason ? (
                              <span className="text-xs">{bidDisabledReason}</span>
                            ) : (
                              <>
                                <Gavel className="w-4 h-4 shrink-0" />
                                <span className="font-mono-tabular">
                                  BID ₹{formatLakhs(nextBidLakhs)} {hasBidder ? `(${incrementLabel})` : ''}
                                </span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setPoolInitialFilter('upcoming');
                              setShowPoolDrawer(true);
                            }}
                            className="w-12 h-12 rounded-xl bg-[#181F30] border border-white/10 text-white flex items-center justify-center hover:border-white/25 transition-colors shrink-0"
                            title={isMovies ? 'Browse Movie Pool' : 'View Player Pool'}
                            aria-label={isMovies ? 'Browse Movie Pool' : 'View Player Pool'}
                          >
                            <ListFilter className="w-5 h-5" />
                          </button>
                        </div>

                        {isHost && (
                          <div className="pt-2.5 border-t border-white/8 grid grid-cols-3 gap-2">
                            <button
                              type="button"
                              onClick={handleTogglePause}
                              className="h-9 rounded-lg bg-[#181F30] border border-white/10 text-xs font-medium text-white flex items-center justify-center gap-1.5 hover:border-white/25 whitespace-nowrap"
                            >
                              {room.status === 'paused' ? (
                                <>
                                  <Play className="w-3.5 h-3.5 text-emerald-400" /> Resume
                                </>
                              ) : (
                                <>
                                  <Pause className="w-3.5 h-3.5 text-amber-400" /> Pause
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={handleSkipLot}
                              className="h-9 rounded-lg bg-[#181F30] border border-white/10 text-xs font-medium text-white flex items-center justify-center gap-1.5 hover:border-white/25 whitespace-nowrap"
                            >
                              <SkipForward className="w-3.5 h-3.5 text-[#F5B82E]" /> Skip Lot
                            </button>

                            <button
                              type="button"
                              onClick={() => setShowFinishModal(true)}
                              className="h-9 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-xs font-semibold text-emerald-300 flex items-center justify-center gap-1.5 hover:bg-emerald-500/25 whitespace-nowrap"
                            >
                              <Flag className="w-3.5 h-3.5" /> {isMovies ? 'Best 11' : 'Pick XI'}
                            </button>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="p-10 text-center text-sm text-[#8E9BB0]">
                        {isMovies ? 'Loading next movie...' : 'Loading next player...'}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Right/Secondary Tabbed Workspace */}
              <div className="lg:col-span-7 rounded-2xl bg-[#111622] border border-white/10 overflow-hidden">
                <div className="flex items-center border-b border-white/8 bg-[#0C1019] overflow-x-auto">
                  <button
                    type="button"
                    onClick={() => setActiveTab('activity')}
                    className={`flex-1 min-w-[88px] py-3 px-3 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors whitespace-nowrap ${
                      activeTab === 'activity'
                        ? 'text-[#F5B82E] border-[#F5B82E] bg-[#111622]'
                        : 'text-[#8E9BB0] border-transparent hover:text-white'
                    }`}
                  >
                    <Activity className="w-3.5 h-3.5" />
                    <span>Activity ({events.length})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('squad')}
                    className={`flex-1 min-w-[88px] py-3 px-3 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors whitespace-nowrap ${
                      activeTab === 'squad'
                        ? 'text-[#F5B82E] border-[#F5B82E] bg-[#111622]'
                        : 'text-[#8E9BB0] border-transparent hover:text-white'
                    }`}
                  >
                    <Briefcase className="w-3.5 h-3.5" />
                    <span>{isMovies ? 'Slates' : 'Squads'} ({myParticipant?.squadCount ?? 0})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('community')}
                    className={`flex-1 min-w-[85px] py-3 px-3 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors whitespace-nowrap ${
                      activeTab === 'community'
                        ? 'text-[#F5B82E] border-[#F5B82E] bg-[#111622]'
                        : 'text-[#8E9BB0] border-transparent hover:text-white'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>Owners</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('settings')}
                    className={`flex-1 min-w-[82px] py-3 px-3 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors whitespace-nowrap ${
                      activeTab === 'settings'
                        ? 'text-[#F5B82E] border-[#F5B82E] bg-[#111622]'
                        : 'text-[#8E9BB0] border-transparent hover:text-white'
                    }`}
                  >
                    <Settings className="w-3.5 h-3.5" />
                    <span>Settings</span>
                  </button>

                  {/* HOST-ONLY AI SCOUT TAB */}
                  {isHost && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('ai_scout')}
                      className={`flex-1 min-w-[92px] py-3 px-3 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors whitespace-nowrap ${
                        activeTab === 'ai_scout'
                          ? 'text-[#F5B82E] border-[#F5B82E] bg-[#111622]'
                          : 'text-emerald-400 border-transparent hover:text-emerald-300'
                      }`}
                    >
                      <Shield className="w-3.5 h-3.5" />
                      <span>AI Scout</span>
                    </button>
                  )}
                </div>

                <div className="p-3.5 sm:p-4">
                  {/* TAB 1: ACTIVITY & LIVE CHAT */}
                  {activeTab === 'activity' && (
                    <div className="flex flex-col h-[400px] sm:h-[460px] lg:h-[540px]">
                      <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
                        {unifiedFeed.length === 0 ? (
                          <div className="py-12 text-center text-xs text-[#8E9BB0]">
                            No bids or chat messages yet. Say hello to the table!
                          </div>
                        ) : (
                          unifiedFeed.map((item) => {
                            if (item.kind === 'chat') {
                              const msg = item.data;
                              const chatSeat = msg.teamCode ? getSeatInfo(msg.teamCode, room.mode) : null;
                              if (msg.msgType === 'reaction') {
                                return (
                                  <div key={msg.id} className="flex items-center gap-2 text-xs text-[#8E9BB0]">
                                    {msg.teamCode && <FranchiseBadge teamCode={msg.teamCode} mode={room.mode} size="xs" />}
                                    <span className="text-white font-medium">{msg.senderName}</span>
                                    <span>reacted</span>
                                    <span className="text-base">{msg.content}</span>
                                  </div>
                                );
                              }
                              return (
                                <div
                                  key={msg.id}
                                  className="rounded-xl bg-[#181F30]/80 border border-white/6 px-3 py-2 text-xs"
                                >
                                  <div className="flex items-center gap-2 mb-0.5">
                                    {msg.teamCode && <FranchiseBadge teamCode={msg.teamCode} mode={room.mode} size="xs" />}
                                    <span className="font-semibold text-white">{msg.senderName}</span>
                                    {chatSeat && (
                                      <span className="text-[10px] text-[#F5B82E]">{chatSeat.shortBadge}</span>
                                    )}
                                  </div>
                                  <div className="text-slate-200 pl-7 break-words">{msg.content}</div>
                                </div>
                              );
                            }

                            const ev = item.data;
                            if (ev.eventType === 'sold' && ev.teamCode) {
                              const seat = getSeatInfo(ev.teamCode, room.mode);
                              return (
                                <div
                                  key={ev.id}
                                  className="rounded-xl bg-[#181F30] border border-emerald-500/30 p-3 space-y-1"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                      <FranchiseBadge teamCode={ev.teamCode} mode={room.mode} size="sm" />
                                      <span className="text-xs font-bold text-white truncate">
                                        {ev.actorName} · {seat.label}
                                      </span>
                                    </div>
                                    <span className="text-[11px] font-bold text-emerald-400 shrink-0">SOLD</span>
                                  </div>
                                  <div className="flex items-start justify-between gap-2 text-xs pl-9">
                                    <span className="text-sky-300 font-semibold break-words">{ev.playerName}</span>
                                    <span className="font-mono-tabular font-bold text-emerald-400 shrink-0">
                                      ₹{formatLakhs(ev.amountLakhs ?? 0)}
                                    </span>
                                  </div>
                                </div>
                              );
                            }

                            if (ev.eventType === 'unsold') {
                              return (
                                <div key={ev.id} className="flex items-start gap-2 text-xs text-[#8E9BB0] px-1">
                                  <span className="text-rose-400 font-bold shrink-0">×</span>
                                  <span className="text-white font-medium break-words">{ev.playerName}</span>
                                  <span className="shrink-0">went UNSOLD</span>
                                </div>
                              );
                            }

                            if (ev.eventType === 'bid' && ev.teamCode) {
                              const bidSeat = getSeatInfo(ev.teamCode, room.mode);
                              return (
                                <div key={ev.id} className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs px-1">
                                  <Gavel className="w-3.5 h-3.5 text-[#F5B82E] shrink-0" />
                                  <FranchiseBadge teamCode={ev.teamCode} mode={room.mode} size="xs" />
                                  <span className="text-sky-300 font-medium">{bidSeat.label}</span>
                                  <span className="text-[#8E9BB0]">bid</span>
                                  <span className="font-mono-tabular font-bold text-[#F5B82E]">
                                    ₹{formatLakhs(ev.amountLakhs ?? 0)}
                                  </span>
                                  <span className="text-[#8E9BB0]">for</span>
                                  <span className="text-white font-medium break-words">{ev.playerName}</span>
                                </div>
                              );
                            }

                            return (
                              <div key={ev.id} className="text-[11px] text-[#8E9BB0] px-1 py-0.5 break-words">
                                · {ev.message}
                              </div>
                            );
                          })
                        )}
                      </div>

                      <div className="pt-3 border-t border-white/8 space-y-2">
                        <div className="flex items-center gap-1.5 overflow-x-auto">
                          {QUICK_REACTIONS.map((emoji) => (
                            <button
                              key={emoji}
                              type="button"
                              onClick={() => handleSendChat(emoji, 'reaction')}
                              className="px-2.5 py-1 rounded-lg bg-[#181F30] border border-white/8 hover:border-white/25 text-sm transition-colors shrink-0"
                            >
                              {emoji}
                            </button>
                          ))}
                        </div>
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            handleSendChat(chatInput, 'text');
                          }}
                          className="flex items-center gap-2"
                        >
                          <input
                            type="text"
                            maxLength={240}
                            value={chatInput}
                            onChange={(e) => setChatInput(e.target.value)}
                            placeholder="Send a message to the room..."
                            className="flex-1 h-10 px-3.5 rounded-xl bg-[#080B11] border border-white/10 text-xs text-white placeholder-[#5B677D] focus:outline-none focus:border-[#F5B82E]"
                          />
                          <button
                            type="submit"
                            disabled={!chatInput.trim()}
                            className="h-10 px-3.5 rounded-xl bg-[#F5B82E] text-[#080B11] flex items-center justify-center hover:bg-[#f7c54f] disabled:opacity-40"
                            aria-label="Send message"
                          >
                            <Send className="w-4 h-4" />
                          </button>
                        </form>
                      </div>
                    </div>
                  )}

                  {/* TAB 2: SQUADS / SLATES ACCORDION */}
                  {activeTab === 'squad' && (
                    <div className="space-y-2.5 max-h-[400px] sm:max-h-[460px] lg:max-h-[540px] overflow-y-auto pr-1">
                      {participants.map((team) => {
                        const seat = getSeatInfo(team.teamCode, room.mode);
                        const isExpanded = Boolean(expandedSquads[team.teamCode]);
                        const teamPlayers = players.filter(
                          (p) =>
                            p.soldToTeam === team.teamCode &&
                            (p.status === 'sold' || p.status === 'retained')
                        );
                        const spent = Math.max(0, room.startingPurseLakhs - team.purseRemainingLakhs);
                        const grouped: Record<PlayerRole, RoomPlayer[]> = {
                          WK: teamPlayers.filter((p) => p.role === 'WK'),
                          BAT: teamPlayers.filter((p) => p.role === 'BAT'),
                          AR: teamPlayers.filter((p) => p.role === 'AR'),
                          BOWL: teamPlayers.filter((p) => p.role === 'BOWL'),
                        };

                        return (
                          <div
                            key={team.id}
                            className="rounded-xl bg-[#0C1019] border border-white/8 overflow-hidden"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedSquads((prev) => ({
                                  ...prev,
                                  [team.teamCode]: !prev[team.teamCode],
                                }))
                              }
                              className="w-full px-3.5 sm:px-4 py-3 flex items-center justify-between gap-3 hover:bg-white/[0.02]"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <FranchiseBadge teamCode={team.teamCode} mode={room.mode} size="sm" />
                                <div className="text-left min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="text-sm font-semibold text-white truncate">
                                      {team.displayName}
                                    </span>
                                    {team.isHost && (
                                      <span className="text-[10px] font-bold text-purple-300">HOST</span>
                                    )}
                                    {team.uid === playerUid && !team.isBot && (
                                      <span className="text-[10px] font-bold text-[#F5B82E]">YOU</span>
                                    )}
                                    {team.isBot && (
                                      <span className="text-[10px] font-bold text-sky-300">BOT</span>
                                    )}
                                  </div>
                                  <div className="text-[11px] text-[#8E9BB0] font-mono-tabular">
                                    {seat.label} · {team.squadCount} {isMovies ? 'films' : 'players'} · {isMovies ? 'Intl' : 'OS'} {team.overseasCount}/8
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
                                <span className="font-mono-tabular text-xs font-bold text-emerald-400">
                                  {formatLakhs(team.purseRemainingLakhs)}
                                </span>
                                {isExpanded ? (
                                  <ChevronUp className="w-4 h-4 text-[#8E9BB0]" />
                                ) : (
                                  <ChevronDown className="w-4 h-4 text-[#8E9BB0]" />
                                )}
                              </div>
                            </button>

                            {isExpanded && (
                              <div className="px-3.5 sm:px-4 pb-4 pt-2 border-t border-white/6 space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-tabular">
                                  <div className="flex items-center gap-3">
                                    <span className="text-[#8E9BB0]">
                                      {isMovies ? 'Intl:' : 'OS:'} <strong className="text-sky-400">{team.overseasCount}/8</strong>
                                    </span>
                                    <span className="text-[#8E9BB0]">
                                      Purse:{' '}
                                      <strong className="text-emerald-400">
                                        {formatLakhs(team.purseRemainingLakhs)}
                                      </strong>
                                    </span>
                                  </div>
                                  <span className="text-[#8E9BB0]">
                                    Spent: <strong className="text-[#F5B82E]">{formatLakhs(spent)}</strong>
                                  </span>
                                </div>

                                {teamPlayers.length === 0 ? (
                                  <div className="text-xs text-[#8E9BB0] py-2">
                                    {isMovies ? 'No movies acquired yet.' : 'No players acquired yet.'}
                                  </div>
                                ) : (
                                  (['WK', 'BAT', 'AR', 'BOWL'] as PlayerRole[]).map((role) => {
                                    const list = grouped[role];
                                    if (list.length === 0) return null;
                                    return (
                                      <div key={role} className="space-y-1">
                                        <div className="text-[10px] font-bold text-emerald-400 tracking-wider uppercase">
                                          {getRoleLabel(room.mode, role)} ({list.length})
                                        </div>
                                        <div className="space-y-1">
                                          {list.map((pl) => (
                                            <div
                                              key={pl.id}
                                              className="flex items-center justify-between gap-2 text-xs py-1 border-b border-white/[0.04] last:border-0"
                                            >
                                              <div className="flex items-center gap-1.5 min-w-0">
                                                <span className="text-white font-medium break-words">{pl.name}</span>
                                                {pl.isOverseas && (
                                                  <Globe className="w-3 h-3 text-sky-400 shrink-0" />
                                                )}
                                                {pl.status === 'retained' && (
                                                  <span className="text-[10px] text-[#F5B82E]">Retained</span>
                                                )}
                                              </div>
                                              <span className="font-mono-tabular font-semibold text-emerald-400 shrink-0">
                                                ₹{formatLakhs(pl.soldPriceLakhs ?? pl.basePriceLakhs)}
                                              </span>
                                            </div>
                                          ))}
                                        </div>
                                      </div>
                                    );
                                  })
                                )}

                                <div className="grid grid-cols-2 gap-2 pt-2">
                                  <button
                                    type="button"
                                    onClick={() => handleDownloadSquad(team)}
                                    className="h-9 rounded-lg bg-[#181F30] border border-white/10 text-xs font-medium text-white flex items-center justify-center gap-1.5 hover:border-white/25"
                                  >
                                    <Download className="w-3.5 h-3.5" /> Save
                                  </button>
                                  <button
                                    type="button"
                                    onClick={handleCopyInvite}
                                    className="h-9 rounded-lg bg-[#181F30] border border-white/10 text-xs font-medium text-sky-400 flex items-center justify-center gap-1.5 hover:border-white/25"
                                  >
                                    <Share2 className="w-3.5 h-3.5" /> Share
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* TAB 3: OWNERS */}
                  {activeTab === 'community' && (
                    <div className="space-y-3 max-h-[400px] sm:max-h-[460px] lg:max-h-[540px] overflow-y-auto">
                      <div className="flex items-center justify-between text-xs text-[#8E9BB0] pb-1">
                        <span>{isMovies ? 'Studio Bidders' : 'Franchise Owners'} ({participants.length}/10)</span>
                        <span>{participants.filter((p) => !p.isBot).length} human owners</span>
                      </div>

                      {participants.map((p) => {
                        const seat = getSeatInfo(p.teamCode, room.mode);
                        return (
                          <div
                            key={p.id}
                            className="rounded-xl bg-[#0C1019] border border-white/8 px-4 py-3 flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <FranchiseBadge teamCode={p.teamCode} mode={room.mode} size="sm" />
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-semibold text-white truncate">
                                    {p.displayName}
                                  </span>
                                  {p.isHost && <span className="text-[10px] font-bold text-purple-300">HOST</span>}
                                  {p.isBot && <span className="text-[10px] font-bold text-sky-300">BOT</span>}
                                </div>
                                <div className="text-[11px] text-[#8E9BB0] truncate">{seat.label}</div>
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <div className="text-[11px] font-medium text-emerald-400">
                                {p.isBot ? 'Auto-Active' : 'Joined'}
                              </div>
                              <div className="font-mono-tabular text-[11px] text-[#8E9BB0]">
                                {p.squadCount} {isMovies ? 'films' : 'players'}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* TAB 4: ROOM SETTINGS, RANDOM SHUFFLE, UP NEXT & RESET */}
                  {activeTab === 'settings' && (
                    <div className="space-y-3">
                      <div className="rounded-xl bg-[#0C1019] border border-white/8 p-4 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="text-xs font-semibold text-white">Random Shuffle Mode</div>
                          <div className="text-[11px] text-[#8E9BB0]">
                            {isHost
                              ? 'Keep shuffling upcoming pool after every sold or unsold lot'
                              : 'Controlled by host (default ON)'}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={!isHost}
                          onClick={() => handleUpdateSettings({ randomOrder: !isRandomMode })}
                          className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors disabled:opacity-50 ${
                            isRandomMode
                              ? 'bg-[#F5B82E] text-[#080B11]'
                              : 'bg-[#181F30] text-[#8E9BB0] hover:text-white'
                          }`}
                        >
                          {isRandomMode ? 'ON' : 'OFF'}
                        </button>
                      </div>

                      <div className="rounded-xl bg-[#0C1019] border border-white/8 p-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-white">Host Pick: Up Next</div>
                          <div className="text-[11px] text-[#8E9BB0] break-words">
                            {queuedNextPlayer
                              ? `Queued: ${queuedNextPlayer.name}`
                              : isRandomMode
                                ? 'Automatic random shuffle after current lot'
                                : 'Sequential catalog order'}
                          </div>
                        </div>
                        {isHost && (
                          <div className="flex items-center gap-2 shrink-0">
                            {queuedNextPlayer && (
                              <button
                                type="button"
                                onClick={() => handleQueueNext(null)}
                                className="px-3 py-1.5 rounded-lg bg-[#181F30] border border-white/12 text-xs text-[#9AA6BA] hover:text-white"
                              >
                                Clear
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={openPoolForQueue}
                              className="px-3 py-1.5 rounded-lg bg-[#F5B82E] text-[#080B11] text-xs font-semibold hover:bg-[#f7c54f]"
                            >
                              Pick from Pool
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="rounded-xl bg-[#0C1019] border border-white/8 p-4 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="text-xs font-semibold text-white">Bid Timer</div>
                          <div className="text-[11px] text-[#8E9BB0]">
                            {isHost ? 'Time allowed per bid round' : 'Only the host can change this setting'}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 bg-[#181F30] p-1 rounded-lg">
                          {[5, 8, 10, 15].map((sec) => (
                            <button
                              key={sec}
                              type="button"
                              disabled={!isHost}
                              onClick={() => handleUpdateSettings({ bidTimerSeconds: sec })}
                              className={`px-2.5 py-1 rounded text-xs font-mono-tabular font-semibold transition-colors ${
                                room.bidTimerSeconds === sec
                                  ? 'bg-[#F5B82E] text-[#080B11]'
                                  : 'text-[#8E9BB0] hover:text-white disabled:opacity-50'
                              }`}
                            >
                              {sec}s
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="rounded-xl bg-[#0C1019] border border-white/8 p-4 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="text-xs font-semibold text-white">
                            {isMovies ? 'Best 11 Intl / Marvel Limit' : 'Playing XI Overseas Limit'}
                          </div>
                          <div className="text-[11px] text-[#8E9BB0]">
                            {isMovies
                              ? 'Max Intl/Marvel movies allowed in Best 11 lineup (buy cap stays 8)'
                              : 'Max overseas players allowed in final Playing XI (buy cap stays 8)'}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 bg-[#181F30] p-1 rounded-lg">
                          {[1, 2, 3, 4, 5, 6, 7, 8].map((cap) => (
                            <button
                              key={cap}
                              type="button"
                              disabled={!isHost}
                              onClick={() => handleUpdateSettings({ playingXiMaxOs: cap })}
                              className={`px-2 py-1 rounded text-xs font-mono-tabular font-semibold transition-colors ${
                                room.playingXiMaxOs === cap
                                  ? 'bg-[#F5B82E] text-[#080B11]'
                                  : 'text-[#8E9BB0] hover:text-white disabled:opacity-50'
                              }`}
                            >
                              {cap}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="rounded-xl bg-[#0C1019] border border-white/8 p-4 flex items-center justify-between">
                        <div>
                          <div className="text-xs font-semibold text-white">Auction Mode</div>
                          <div className="text-[11px] text-[#8E9BB0]">Cannot be changed after room creation</div>
                        </div>
                        <span className="text-xs font-semibold text-[#F5B82E]">
                          {getModeLabel(room.mode)}
                        </span>
                      </div>

                      <div className="rounded-xl bg-[#0C1019] border border-white/8 p-4 flex items-center justify-between">
                        <div className="text-xs font-semibold text-white">Starting Purse</div>
                        <span className="font-mono-tabular text-xs font-bold text-emerald-400">
                          ₹{formatLakhs(room.startingPurseLakhs)}
                        </span>
                      </div>

                      {isHost && (
                        <div className="rounded-xl bg-red-500/5 border border-red-500/25 p-4 flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <div className="text-xs font-semibold text-red-200">Reset Auction Room</div>
                            <div className="text-[11px] text-[#8E9BB0]">
                              Restores all lots, purses, and squads back to start
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setShowResetModal(true)}
                            className="px-3.5 py-2 rounded-lg bg-red-500/15 border border-red-500/35 text-xs font-semibold text-red-200 hover:bg-red-500/25 flex items-center gap-1.5"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Reset Auction
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* TAB 5: HOST-ONLY AI SCOUT */}
                  {activeTab === 'ai_scout' && isHost && (
                    <HostAiScoutPanel
                      roomId={room.id}
                      initialUsed={room.hostAiMessagesUsed}
                      initialLimit={room.hostAiMessageLimit}
                      mode={room.mode}
                    />
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      <PlayerPoolDrawer
        isOpen={showPoolDrawer}
        onClose={() => setShowPoolDrawer(false)}
        players={players}
        mode={room.mode}
        isHost={isHost}
        nextLotId={room.nextLotId ?? null}
        currentLotId={room.currentLotId ?? null}
        onQueueNext={handleQueueNext}
        initialStatusFilter={poolInitialFilter}
      />

      {showFinishModal && isHost && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm sm:p-4">
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#111622] border border-white/10 p-6 space-y-4 shadow-2xl">
            <h3 className="font-display text-2xl font-bold text-white">
              {isMovies ? 'Finish Auction & Pick Best 11?' : 'Finish Auction & Pick Playing XI?'}
            </h3>
            <p className="text-xs text-[#9AA6BA] leading-relaxed">
              {isMovies
                ? 'Ending the auction transitions all studio owners to build their Best 11 Movie Lineup before AI ranks the strongest slate.'
                : 'Ending the auction now transitions all owners to the Playing XI Builder, where everyone picks their best 11 and triggers AI judging.'}
            </p>

            {teamsUnder11.length > 0 && (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 text-xs text-amber-200">
                {teamsUnder11.length} {isMovies ? 'studio(s)' : 'franchise(s)'} currently have fewer than 11 {isMovies ? 'movies' : 'players'} (
                {teamsUnder11.map((t) => getSeatInfo(t.teamCode, room.mode).shortBadge).join(', ')}). You can auto-fill their missing slots from remaining pool titles at base price so every team fields a full 11.
              </div>
            )}

            <div className="space-y-2 pt-1">
              {teamsUnder11.length > 0 && (
                <button
                  type="button"
                  disabled={finishing}
                  onClick={() => handleFinishAuction(true)}
                  className="w-full h-11 rounded-xl bg-emerald-500 text-[#080B11] font-bold text-xs hover:bg-emerald-400 disabled:opacity-50"
                >
                  {finishing
                    ? 'Preparing Slates...'
                    : isMovies
                      ? 'Auto-Fill Missing Slots to 11 & Start Lineup Phase'
                      : 'Auto-Fill Missing Slots to 11 & Start XI Phase'}
                </button>
              )}

              <button
                type="button"
                disabled={finishing || totalSoldPlayers === 0}
                onClick={() => handleFinishAuction(false)}
                className="w-full h-11 rounded-xl bg-[#F5B82E] text-[#080B11] font-bold text-xs hover:bg-[#f7c54f] disabled:opacity-45"
              >
                {finishing
                  ? 'Transitioning...'
                  : totalSoldPlayers === 0
                    ? isMovies
                      ? 'Buy or Auto-Fill Movies First'
                      : 'Buy or Auto-Fill Players First'
                    : isMovies
                      ? 'Finish Auction & Build Best 11 Lineup'
                      : 'Finish Auction & Proceed to Playing XI'}
              </button>

              <button
                type="button"
                disabled={finishing}
                onClick={() => setShowFinishModal(false)}
                className="w-full h-10 rounded-xl bg-[#181F30] text-xs font-medium text-[#8E9BB0] hover:text-white"
              >
                Keep Bidding
              </button>
            </div>
          </div>
        </div>
      )}

      {showResetModal && isHost && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm sm:p-4">
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#111622] border border-white/10 p-6 space-y-4 shadow-2xl">
            <h3 className="font-display text-2xl font-bold text-white">Reset Entire Auction?</h3>
            <p className="text-xs text-[#9AA6BA] leading-relaxed">
              This will clear all sold signings, reset every purse back to ₹{formatLakhs(room.startingPurseLakhs)}, clear Best 11 lineups, and return the room to the Waiting Lobby.
            </p>
            <div className="space-y-2 pt-1">
              <button
                type="button"
                disabled={resetting}
                onClick={handleResetAuction}
                className="w-full h-11 rounded-xl bg-red-500 text-white font-bold text-xs hover:bg-red-400 disabled:opacity-50"
              >
                {resetting ? 'Resetting Room...' : 'Confirm Full Reset'}
              </button>
              <button
                type="button"
                disabled={resetting}
                onClick={() => setShowResetModal(false)}
                className="w-full h-10 rounded-xl bg-[#181F30] text-xs font-medium text-[#8E9BB0] hover:text-white"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
