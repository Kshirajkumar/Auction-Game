import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Car,
  Check,
  Clapperboard,
  Globe,
  Hash,
  Lock,
  Play,
  RefreshCw,
  ShieldCheck,
  Shuffle,
  Trash2,
  Trophy,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import { FRANCHISES, FRANCHISE_MAP, getModeLabel, getSeatInfo } from '../data/iplData';
import {
  createAuctionRoom,
  fetchPublicRooms,
  getSavedDisplayName,
  getSavedRooms,
  joinAuctionRoom,
  removeRoomRef,
  saveDisplayName,
  saveRoomRef,
} from '../lib/auctionActions';
import { AuctionRoom, RoomMode, RoomVisibility, SavedRoomRef, TeamCode } from '../types/auction';
import { FranchiseBadge } from './FranchiseBadge';

interface LobbyViewProps {
  initialRoomCode?: string | null;
  playerUid: string;
  onResetPlayerIdentity: () => void;
  onEnterRoom: (roomCode: string, teamCode: TeamCode, restoredUid?: string) => void;
}

type PublicRoomSummary = AuctionRoom & { humanCount: number; isMember: boolean };

export function LobbyView({
  initialRoomCode,
  playerUid,
  onResetPlayerIdentity,
  onEnterRoom,
}: LobbyViewProps) {
  const [activeTab, setActiveTab] = useState<'new' | 'my_rooms'>('new');
  const [step, setStep] = useState<1 | 2>(1);

  const [displayName, setDisplayName] = useState<string>(() => getSavedDisplayName());
  const [selectedTeam, setSelectedTeam] = useState<TeamCode>('MI');
  const [mode, setMode] = useState<RoomMode>(() => {
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search);
      const m = p.get('mode');
      if (m === 'motors' || m === 'movies' || m === 'mega' || m === 'mini') {
        return m as RoomMode;
      }
    }
    return 'movies';
  });
  const [bidTimer, setBidTimer] = useState<number>(8);
  const [xiMaxOs, setXiMaxOs] = useState<number>(4);
  const [fillBots, setFillBots] = useState<boolean>(true);
  const [randomOrder, setRandomOrder] = useState<boolean>(true);
  const [visibility, setVisibility] = useState<RoomVisibility>('public');
  const [playAction, setPlayAction] = useState<'host' | 'join_waiting'>('host');

  const [joinCodeInput, setJoinCodeInput] = useState<string>(initialRoomCode ?? '');
  const [myRooms, setMyRooms] = useState<SavedRoomRef[]>(() => getSavedRooms());
  const [liveRooms, setLiveRooms] = useState<PublicRoomSummary[]>([]);
  const [showLiveModal, setShowLiveModal] = useState(false);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [liveRoomsError, setLiveRoomsError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isMovies = mode === 'movies';
  const isMotors = mode === 'motors';

  const loadPublicRooms = async () => {
    setLoadingRooms(true);
    setLiveRoomsError(null);
    try {
      const rooms = await fetchPublicRooms(playerUid);
      setLiveRooms(rooms);
    } catch (err) {
      setLiveRoomsError(err instanceof Error ? err.message : 'Could not fetch live public rooms.');
    } finally {
      setLoadingRooms(false);
    }
  };

  useEffect(() => {
    loadPublicRooms();
  }, [playerUid]);

  const validateName = () => {
    const clean = displayName.trim();
    if (!clean) {
      setErrorMsg('Enter your name to continue.');
      return null;
    }
    saveDisplayName(clean);
    setErrorMsg(null);
    return clean;
  };

  const handleJoinByCode = async (code: string, team: TeamCode, autoAssignSeat = false) => {
    const cleanName = validateName();
    if (!cleanName) return;

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await joinAuctionRoom({
        roomCode: code,
        displayName: cleanName,
        teamCode: team,
        autoAssignSeat,
      });

      saveRoomRef({
        code: res.code,
        teamCode: res.teamCode,
        mode: res.mode,
        displayName: cleanName,
        playerId: res.playerUid,
        lastVisitedAt: new Date().toISOString(),
      });
      setMyRooms(getSavedRooms());
      onEnterRoom(res.code, res.teamCode, res.playerUid);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to join room');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStep1Next = () => {
    if (!validateName()) return;
    if (joinCodeInput.trim().length >= 4) {
      handleJoinByCode(joinCodeInput.trim().toUpperCase(), selectedTeam, isMovies || isMotors);
      return;
    }
    setStep(2);
  };

  const handleLaunchRoom = async () => {
    const cleanName = validateName();
    if (!cleanName) return;

    setSubmitting(true);
    setErrorMsg(null);

    try {
      if (playAction === 'join_waiting' && visibility === 'public') {
        const candidate = liveRooms.find((r) => r.mode === mode && r.status === 'waiting');
        if (candidate) {
          try {
            const joined = await joinAuctionRoom({
              roomCode: candidate.code,
              displayName: cleanName,
              teamCode: selectedTeam,
              autoAssignSeat: mode === 'movies' || mode === 'motors',
            });
            saveRoomRef({
              code: joined.code,
              teamCode: joined.teamCode,
              mode: candidate.mode,
              displayName: cleanName,
              playerId: joined.playerUid,
              lastVisitedAt: new Date().toISOString(),
            });
            setMyRooms(getSavedRooms());
            onEnterRoom(joined.code, joined.teamCode, joined.playerUid);
            return;
          } catch {
            // If selected team is taken in that room, fall through and host a fresh room
          }
        }
      }

      const created = await createAuctionRoom({
        mode,
        visibility,
        bidTimerSeconds: bidTimer,
        playingXiMaxOs: xiMaxOs,
        fillBots,
        randomOrder,
        hostName: cleanName,
        hostTeamCode: selectedTeam,
      });

      saveRoomRef({
        code: created.code,
        teamCode: created.teamCode,
        mode,
        displayName: cleanName,
        playerId: created.playerUid,
        lastVisitedAt: new Date().toISOString(),
      });
      setMyRooms(getSavedRooms());
      onEnterRoom(created.code, created.teamCode, created.playerUid);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create room');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedFranchise = FRANCHISE_MAP[selectedTeam];

  return (
    <div className="min-h-[100dvh] stadium-backdrop flex flex-col">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-white/8 bg-[#080B11]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3 sm:gap-6">
          <a
            href="/"
            className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-white whitespace-nowrap shrink-0 flex items-center gap-2"
          >
            <span>
              {isMovies ? 'MOVIE' : 'IPL'} AUCTION <span className="text-[#F5B82E]">ARENA</span>
            </span>
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#8E9BB0]">
            <a href="#features" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Rules &amp; Features
            </a>
            <a href="#how-to-play" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              How to Play
            </a>
            <button
              type="button"
              onClick={() => {
                loadPublicRooms();
                setShowLiveModal(true);
              }}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Live Rooms
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                loadPublicRooms();
                setShowLiveModal(true);
              }}
              className="md:hidden px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-[#181F30] border border-white/10 text-[#9AA6BA] hover:text-white whitespace-nowrap"
            >
              Rooms ({liveRooms.length})
            </button>

            {displayName.trim() ? (
              <button
                type="button"
                onClick={() => {
                  onResetPlayerIdentity();
                  setDisplayName('');
                  setStep(1);
                }}
                className="px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-medium bg-[#181F30] border border-white/10 text-white hover:border-[#F5B82E]/40 transition-colors flex items-center gap-1.5 whitespace-nowrap"
                title="Switch player name"
              >
                <UserIcon className="w-3.5 h-3.5 text-[#F5B82E] shrink-0" />
                <span className="max-w-[96px] sm:max-w-[140px] truncate">{displayName.trim()}</span>
                <span className="text-[10px] text-[#8E9BB0] hidden sm:inline">· Switch</span>
              </button>
            ) : (
              <span className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 whitespace-nowrap">
                No Login Required
              </span>
            )}
          </div>
        </div>
      </header>

      {/* Main Split Hero + Mode-First Room Wizard */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-5 sm:py-8 lg:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-12 items-start">
          {/* Left Hero Column — Dynamically Adapts to Movies vs IPL */}
          <div className="lg:col-span-6 space-y-4 sm:space-y-6 lg:pt-3">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] sm:text-xs text-[#8E9BB0]">
              <span className="text-[#F5B82E] font-semibold">
                {isMovies ? 'Cinema Bidding Edition' : isMotors ? 'Supercars & Superbikes Edition' : '2027 Cricket Broadcast Edition'}
              </span>
              <span aria-hidden="true">·</span>
              <span>Real-Time Multiplayer</span>
              <span aria-hidden="true">·</span>
              <span>{isMovies ? 'AI Box Office Judge' : isMotors ? 'AI Garage Power Judge' : 'AI Squad Judging'}</span>
            </div>

            {isMovies ? (
              <>
                <h1 className="font-display text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white leading-[1.03] text-balance">
                  Outbid Friends for Cinema&apos;s{' '}
                  <span className="text-[#F5B82E]">Biggest Blockbusters</span>
                </h1>

                <p className="text-sm sm:text-base text-[#9AA6BA] leading-relaxed max-w-xl">
                  Enter your name and jump straight into a live 345+ film catalog spanning Marvel Studios, 1950s–90s Golden Era classics, and pan-Indian blockbusters—then curate your Best 11 slate for AI judging.
                </p>

                <div className="grid grid-cols-3 gap-3 sm:gap-4 pt-3 border-t border-white/8">
                  <div>
                    <div className="font-mono-tabular text-xl sm:text-2xl font-bold text-white">349 Films</div>
                    <div className="text-[11px] sm:text-xs text-[#8E9BB0]">Marvel · Old &amp; Pan-India</div>
                  </div>
                  <div>
                    <div className="font-mono-tabular text-xl sm:text-2xl font-bold text-[#F5B82E]">₹6,500 Cr</div>
                    <div className="text-[11px] sm:text-xs text-[#8E9BB0]">Min ₹250 Cr Base Bid</div>
                  </div>
                  <div>
                    <div className="font-mono-tabular text-xl sm:text-2xl font-bold text-emerald-400">8 Max</div>
                    <div className="text-[11px] sm:text-xs text-[#8E9BB0]">Marvel / Intl Cap</div>
                  </div>
                </div>
              </>
            ) : isMotors ? (
              <>
                <h1 className="font-display text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white leading-[1.03] text-balance">
                  Outbid Friends for Legendary{' '}
                  <span className="text-[#F5B82E]">Cars &amp; Bikes</span>
                </h1>

                <p className="text-sm sm:text-base text-[#9AA6BA] leading-relaxed max-w-xl">
                  Enter your name and jump straight into a 260+ vehicle auction spanning Ferrari, Lamborghini, Bugatti, Kawasaki Ninja, Ducati, Hayabusa, and Indian beasts like Thar, Scorpio &amp; Bullet—then build your 11-vehicle master garage for AI power rating.
                </p>

                <div className="grid grid-cols-3 gap-3 sm:gap-4 pt-3 border-t border-white/8">
                  <div>
                    <div className="font-mono-tabular text-xl sm:text-2xl font-bold text-white">269 Motors</div>
                    <div className="text-[11px] sm:text-xs text-[#8E9BB0]">Hypercars · Bikes · Indian Beasts</div>
                  </div>
                  <div>
                    <div className="font-mono-tabular text-xl sm:text-2xl font-bold text-[#F5B82E]">₹250 Cr</div>
                    <div className="text-[11px] sm:text-xs text-[#8E9BB0]">Starting Garage Purse</div>
                  </div>
                  <div>
                    <div className="font-mono-tabular text-xl sm:text-2xl font-bold text-emerald-400">8 Max</div>
                    <div className="text-[11px] sm:text-xs text-[#8E9BB0]">Global Exotic Cap</div>
                  </div>
                </div>
              </>
            ) : (
              <>
                <h1 className="font-display text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white leading-[1.03] text-balance">
                  Command the IPL Auction Table{' '}
                  <span className="text-[#F5B82E]">With Friends</span>
                </h1>

                <p className="text-sm sm:text-base text-[#9AA6BA] leading-relaxed max-w-xl">
                  Claim one of 10 official IPL franchises, outbid rival owners in Mega or Mini 2027 auctions, build your tactical Playing XI under overseas caps, and let AI rank the championship winner.
                </p>

                <div className="grid grid-cols-3 gap-3 sm:gap-4 pt-3 border-t border-white/8">
                  <div>
                    <div className="font-mono-tabular text-xl sm:text-2xl font-bold text-white">10 Teams</div>
                    <div className="text-[11px] sm:text-xs text-[#8E9BB0]">Official IPL Franchises</div>
                  </div>
                  <div>
                    <div className="font-mono-tabular text-xl sm:text-2xl font-bold text-[#F5B82E]">130+ Stars</div>
                    <div className="text-[11px] sm:text-xs text-[#8E9BB0]">Ratings &amp; Career Stats</div>
                  </div>
                  <div>
                    <div className="font-mono-tabular text-xl sm:text-2xl font-bold text-emerald-400">8 Max</div>
                    <div className="text-[11px] sm:text-xs text-[#8E9BB0]">Overseas Buy Cap</div>
                  </div>
                </div>
              </>
            )}

            <div className="hidden lg:grid grid-cols-2 gap-3 pt-2">
              <div className="rounded-xl bg-[#111622]/90 border border-white/8 p-4">
                <div className="text-sm font-semibold text-white mb-1">
                  {isMovies ? 'Random Shuffle & Host Pick Next' : 'Real-Time Atomic Bidding'}
                </div>
                <p className="text-xs text-[#8E9BB0] leading-relaxed">
                  {isMovies
                    ? 'Catalog shuffles automatically after every sale by default, and hosts can hand-pick any title to come Up Next.'
                    : 'Synchronized countdown clock, official IPL +5L to +50L increments, and live gavel audio cues.'}
                </p>
              </div>
              <div className="rounded-xl bg-[#111622]/90 border border-white/8 p-4">
                <div className="text-sm font-semibold text-white mb-1">
                  {isMovies ? 'Best 11 Lineup & AI Verdict' : 'Playing XI & AI Judge'}
                </div>
                <p className="text-xs text-[#8E9BB0] leading-relaxed">
                  {isMovies
                    ? 'Order your 11 acquired films with Headliner & slate tags before AI ranks box-office and acclaim scores.'
                    : 'Set batting order, Captain/VC tags, custom XI overseas limits, and run AI squad rankings.'}
                </p>
              </div>
            </div>
          </div>

          {/* Right Interactive Mode-First Wizard */}
          <div id="setup-card" className="lg:col-span-6">
            <div className="rounded-2xl bg-[#111622] border border-white/10 shadow-2xl overflow-hidden">
              <div className="grid grid-cols-2 border-b border-white/8 bg-[#0C1019]">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('new');
                    setErrorMsg(null);
                  }}
                  className={`py-3 sm:py-3.5 text-xs sm:text-sm font-semibold transition-colors border-b-2 ${
                    activeTab === 'new'
                      ? 'text-[#F5B82E] border-[#F5B82E] bg-[#111622]'
                      : 'text-[#8E9BB0] border-transparent hover:text-white'
                  }`}
                >
                  New Game
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('my_rooms');
                    setMyRooms(getSavedRooms());
                    setErrorMsg(null);
                  }}
                  className={`py-3 sm:py-3.5 text-xs sm:text-sm font-semibold transition-colors border-b-2 ${
                    activeTab === 'my_rooms'
                      ? 'text-[#F5B82E] border-[#F5B82E] bg-[#111622]'
                      : 'text-[#8E9BB0] border-transparent hover:text-white'
                  }`}
                >
                  My Rooms ({myRooms.length})
                </button>
              </div>

              <div className="p-4 sm:p-6 space-y-4">
                {errorMsg && (
                  <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3.5 py-3 text-xs text-red-200 flex items-start justify-between gap-3">
                    <span>{errorMsg}</span>
                    <button type="button" onClick={() => setErrorMsg(null)} className="text-red-300 hover:text-white shrink-0">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {activeTab === 'my_rooms' ? (
                  <div className="space-y-3">
                    {myRooms.length === 0 ? (
                      <div className="text-center py-10 text-sm text-[#8E9BB0]">
                        You haven&apos;t joined any rooms yet. Select a game mode and enter your name to begin.
                      </div>
                    ) : (
                      myRooms.map((rm) => {
                        const seat = getSeatInfo(rm.teamCode, rm.mode);
                        return (
                          <div
                            key={rm.code}
                            className="flex items-center justify-between gap-3 rounded-xl bg-[#181F30] border border-white/8 px-3.5 sm:px-4 py-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <FranchiseBadge teamCode={rm.teamCode} mode={rm.mode} size="md" />
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono-tabular font-bold text-white text-sm">{rm.code}</span>
                                  <span className="text-xs text-[#F5B82E] font-medium">
                                    {rm.mode === 'movies' ? 'MOVIES' : rm.mode.toUpperCase()}
                                  </span>
                                </div>
                                <div className="text-xs text-[#8E9BB0] truncate">
                                  {rm.displayName} · {seat.label}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  saveDisplayName(rm.displayName);
                                  setDisplayName(rm.displayName);
                                  onEnterRoom(rm.code, rm.teamCode, rm.playerId);
                                }}
                                className="px-3 sm:px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#F5B82E] text-[#080B11] hover:bg-[#f7c54f] transition-colors whitespace-nowrap"
                              >
                                Rejoin
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  removeRoomRef(rm.code);
                                  setMyRooms(getSavedRooms());
                                }}
                                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#8E9BB0] hover:text-red-400 hover:bg-white/5 transition-colors"
                                aria-label="Remove saved room"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                ) : (
                  <AnimatePresence mode="wait">
                    {step === 1 && (
                      <motion.div
                        key="step1"
                        initial={{ opacity: 0, x: -12 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: 12 }}
                        transition={{ duration: 0.16 }}
                        className="space-y-4 sm:space-y-5"
                      >
                        {/* 1. MODE SELECTOR FIRST */}
                        <div>
                          <div className="flex items-center justify-between mb-2">
                            <label className="text-xs font-semibold text-white">1. Choose Game Mode</label>
                            <span className="text-[11px] font-medium text-[#F5B82E]">
                              {isMovies ? 'Cinema Catalog' : isMotors ? 'Supercars & Bikes' : 'IPL Cricket'}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            <button
                              type="button"
                              onClick={() => setMode('movies')}
                              className={`rounded-xl p-2.5 sm:p-3 border text-left transition-all ${
                                mode === 'movies'
                                  ? 'bg-[#181F30] border-[#F5B82E] ring-1 ring-[#F5B82E]/40'
                                  : 'bg-[#0C1019] border-white/8 hover:border-white/20'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-xs sm:text-sm font-bold text-white">Movies</span>
                                <Clapperboard className={`w-3.5 h-3.5 shrink-0 ${mode === 'movies' ? 'text-[#F5B82E]' : 'text-[#8E9BB0]'}`} />
                              </div>
                              <div className="text-[10px] sm:text-[11px] text-[#8E9BB0] mt-1 leading-tight">
                                349 Films · ₹6,500 Cr
                              </div>
                            </button>

                            <button
                              type="button"
                              onClick={() => setMode('motors')}
                              className={`rounded-xl p-2.5 sm:p-3 border text-left transition-all ${
                                mode === 'motors'
                                  ? 'bg-[#181F30] border-[#F5B82E] ring-1 ring-[#F5B82E]/40'
                                  : 'bg-[#0C1019] border-white/8 hover:border-white/20'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-xs sm:text-sm font-bold text-white">Cars &amp; Bikes</span>
                                <Car className={`w-3.5 h-3.5 shrink-0 ${mode === 'motors' ? 'text-[#F5B82E]' : 'text-[#8E9BB0]'}`} />
                              </div>
                              <div className="text-[10px] sm:text-[11px] text-[#8E9BB0] mt-1 leading-tight">
                                260+ Motors · ₹250 Cr
                              </div>
                            </button>

                            <button
                              type="button"
                              onClick={() => setMode('mega')}
                              className={`rounded-xl p-2.5 sm:p-3 border text-left transition-all ${
                                mode === 'mega'
                                  ? 'bg-[#181F30] border-[#F5B82E] ring-1 ring-[#F5B82E]/40'
                                  : 'bg-[#0C1019] border-white/8 hover:border-white/20'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-xs sm:text-sm font-bold text-white">IPL Mega</span>
                                {mode === 'mega' && <Check className="w-3.5 h-3.5 text-[#F5B82E] shrink-0" />}
                              </div>
                              <div className="text-[10px] sm:text-[11px] text-[#8E9BB0] mt-1 leading-tight">
                                Fresh Pool · ₹120 Cr
                              </div>
                            </button>

                            <button
                              type="button"
                              onClick={() => setMode('mini')}
                              className={`rounded-xl p-2.5 sm:p-3 border text-left transition-all ${
                                mode === 'mini'
                                  ? 'bg-[#181F30] border-[#F5B82E] ring-1 ring-[#F5B82E]/40'
                                  : 'bg-[#0C1019] border-white/8 hover:border-white/20'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-xs sm:text-sm font-bold text-white">IPL Mini</span>
                                {mode === 'mini' && <Check className="w-3.5 h-3.5 text-[#F5B82E] shrink-0" />}
                              </div>
                              <div className="text-[10px] sm:text-[11px] text-[#8E9BB0] mt-1 leading-tight">
                                Retained Cores · ₹130 Cr
                              </div>
                            </button>
                          </div>
                        </div>

                        {/* 2. PLAYER / OWNER NAME */}
                        <div>
                          <label className="block text-xs font-semibold text-white mb-1.5 sm:mb-2">
                            {isMovies ? '2. Enter your name' : isMotors ? '2. Enter your collector name' : '2. Your owner name'}
                          </label>
                          <input
                            type="text"
                            maxLength={28}
                            value={displayName}
                            onChange={(e) => setDisplayName(e.target.value)}
                            placeholder={isMovies ? 'Enter your name (e.g. Kshiraj)' : isMotors ? 'Enter your name (e.g. Kshiraj)' : 'Enter your name (e.g. Kshiraj)'}
                            className="w-full h-11 px-3.5 sm:px-4 rounded-xl bg-[#080B11] border border-white/12 text-white placeholder-[#5B677D] text-sm focus:outline-none focus:border-[#F5B82E]"
                          />
                        </div>

                        {/* 3. IPL FRANCHISE PICKER — ONLY SHOWN IN IPL MODES */}
                        {!isMovies && !isMotors ? (
                          <div>
                            <div className="flex items-center justify-between mb-2">
                              <label className="text-xs font-semibold text-white">3. Pick your IPL franchise</label>
                              <span className="text-xs font-medium text-[#F5B82E]">{selectedFranchise.name}</span>
                            </div>
                            <div className="grid grid-cols-5 gap-1.5 sm:gap-2.5">
                              {FRANCHISES.map((team) => {
                                const active = selectedTeam === team.code;
                                return (
                                  <button
                                    key={team.code}
                                    type="button"
                                    onClick={() => setSelectedTeam(team.code)}
                                    className={`flex flex-col items-center gap-1 py-2 sm:py-2.5 px-1 rounded-xl border transition-all min-h-[60px] sm:min-h-[68px] ${
                                      active
                                        ? 'bg-[#181F30] border-[#F5B82E] ring-1 ring-[#F5B82E]/50'
                                        : 'bg-[#0C1019] border-white/6 hover:border-white/20'
                                    }`}
                                  >
                                    <FranchiseBadge teamCode={team.code} size="sm" />
                                    <span
                                      className={`text-[10px] sm:text-[11px] font-medium truncate max-w-full ${
                                        active ? 'text-white' : 'text-[#8E9BB0]'
                                      }`}
                                    >
                                      {team.city}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ) : isMotors ? (
                          <div className="rounded-xl bg-[#0C1019] border border-white/8 px-3.5 py-3 text-xs text-[#9AA6BA] leading-relaxed">
                            <span className="text-white font-semibold">Garage Seating:</span> No cricket franchise needed—you&apos;ll automatically take the next open garage bidder seat with a{' '}
                            <span className="text-emerald-400 font-mono-tabular font-semibold">₹250 Cr</span> budget.
                          </div>
                        ) : (
                          <div className="rounded-xl bg-[#0C1019] border border-white/8 px-3.5 py-3 text-xs text-[#9AA6BA] leading-relaxed">
                            <span className="text-white font-semibold">Studio Seating:</span> No team grid needed—you&apos;ll automatically take the next open studio bidder seat with a{' '}
                            <span className="text-emerald-400 font-mono-tabular font-semibold">₹6,500 Cr</span> purse.
                          </div>
                        )}

                        {/* OPTIONAL INVITE CODE */}
                        <div>
                          <label className="block text-xs font-medium text-[#8E9BB0] mb-1.5">
                            Have a room code? (Leave blank to create or browse)
                          </label>
                          <div className="relative">
                            <Hash className="w-4 h-4 text-[#5B677D] absolute left-3.5 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              maxLength={8}
                              value={joinCodeInput}
                              onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                              placeholder="Enter 6-char room code (optional)"
                              className="w-full h-11 pl-10 pr-4 rounded-xl bg-[#080B11] border border-white/12 text-white font-mono-tabular uppercase placeholder:font-sans placeholder:normal-case placeholder-[#5B677D] text-sm focus:outline-none focus:border-[#F5B82E]"
                            />
                          </div>
                        </div>

                        <div className="space-y-2.5 pt-1">
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={handleStep1Next}
                            className="w-full h-12 rounded-xl bg-[#F5B82E] text-[#080B11] font-semibold text-sm flex items-center justify-center gap-2 hover:bg-[#f7c54f] active:scale-[0.99] transition-all disabled:opacity-50"
                          >
                            {joinCodeInput.trim().length >= 4 ? (
                              <>
                                Join Room {joinCodeInput.trim().toUpperCase()}
                                <ArrowRight className="w-4 h-4" />
                              </>
                            ) : (
                              <>
                                Next: Room Settings
                                <ArrowRight className="w-4 h-4" />
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              loadPublicRooms();
                              setShowLiveModal(true);
                            }}
                            className="w-full h-11 rounded-xl bg-[#181F30] border border-white/10 text-white text-xs font-medium flex items-center justify-center gap-2 hover:border-white/25 transition-colors"
                          >
                            <Users className="w-4 h-4 text-emerald-400" />
                            <span>See Live Public Rooms</span>
                            <span className="text-[#8E9BB0] font-mono-tabular">({liveRooms.length} open)</span>
                          </button>
                        </div>
                      </motion.div>
                    )}

                    {step === 2 && (
                      <motion.div
                        key="step2"
                        initial={{ opacity: 0, x: 12 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -12 }}
                        transition={{ duration: 0.16 }}
                        className="space-y-4 sm:space-y-5"
                      >
                        <div className="flex items-center justify-between">
                          <button
                            type="button"
                            onClick={() => setStep(1)}
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8E9BB0] hover:text-white min-h-[36px]"
                          >
                            <ArrowLeft className="w-4 h-4" />
                            Back
                          </button>
                          <div className="flex items-center gap-2 text-xs text-[#8E9BB0]">
                            <span className="text-[#F5B82E] font-semibold">{getModeLabel(mode)}</span>
                            <span aria-hidden="true">·</span>
                            <span className="text-white font-medium truncate max-w-[120px]">{displayName}</span>
                          </div>
                        </div>

                        <div>
                          <div className="text-xs font-medium text-[#8E9BB0] mb-2">Who can join your room?</div>
                          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                            <button
                              type="button"
                              onClick={() => setVisibility('public')}
                              className={`rounded-xl p-3 sm:p-3.5 border text-left transition-all ${
                                visibility === 'public'
                                  ? 'bg-[#181F30] border-[#F5B82E]'
                                  : 'bg-[#0C1019] border-white/8 hover:border-white/20'
                              }`}
                            >
                              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                                <Globe className="w-4 h-4 text-[#F5B82E]" />
                                Public
                              </div>
                              <div className="text-[11px] text-[#8E9BB0] mt-1">Anyone can join</div>
                            </button>

                            <button
                              type="button"
                              onClick={() => setVisibility('private')}
                              className={`rounded-xl p-3 sm:p-3.5 border text-left transition-all ${
                                visibility === 'private'
                                  ? 'bg-[#181F30] border-[#F5B82E]'
                                  : 'bg-[#0C1019] border-white/8 hover:border-white/20'
                              }`}
                            >
                              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                                <Lock className="w-4 h-4 text-[#F5B82E]" />
                                Private
                              </div>
                              <div className="text-[11px] text-[#8E9BB0] mt-1">Only friends with link</div>
                            </button>
                          </div>
                        </div>

                        <div>
                          <div className="text-xs font-medium text-[#8E9BB0] mb-2">How do you want to play?</div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <button
                              type="button"
                              onClick={() => setPlayAction('host')}
                              className={`rounded-xl p-3.5 border text-left transition-all flex items-start justify-between gap-2 ${
                                playAction === 'host'
                                  ? 'bg-[#181F30] border-[#F5B82E]'
                                  : 'bg-[#0C1019] border-white/8 hover:border-white/20'
                              }`}
                            >
                              <div>
                                <div className="text-sm font-semibold text-white">Start my own room</div>
                                <div className="text-[11px] text-[#8E9BB0] mt-0.5">
                                  Host controls · Pick Up Next &amp; AI Judge
                                </div>
                              </div>
                              {playAction === 'host' && <Check className="w-4 h-4 text-[#F5B82E] shrink-0 mt-0.5" />}
                            </button>

                            <button
                              type="button"
                              onClick={() => setPlayAction('join_waiting')}
                              className={`rounded-xl p-3.5 border text-left transition-all flex items-start justify-between gap-2 ${
                                playAction === 'join_waiting'
                                  ? 'bg-[#181F30] border-[#F5B82E]'
                                  : 'bg-[#0C1019] border-white/8 hover:border-white/20'
                              }`}
                            >
                              <div>
                                <div className="text-sm font-semibold text-white">Join waiting room</div>
                                <div className="text-[11px] text-[#8E9BB0] mt-0.5">
                                  Joins open match or starts one
                                </div>
                              </div>
                              {playAction === 'join_waiting' && <Check className="w-4 h-4 text-[#F5B82E] shrink-0 mt-0.5" />}
                            </button>
                          </div>
                        </div>

                        {/* Timer & Best 11 Cap */}
                        <div className="rounded-xl bg-[#0C1019] border border-white/8 p-3.5 sm:p-4 space-y-3.5">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <div className="text-xs font-semibold text-white">Bid Timer</div>
                              <div className="text-[11px] text-[#8E9BB0]">Countdown per bid</div>
                            </div>
                            <div className="flex items-center gap-1 bg-[#181F30] p-1 rounded-lg">
                              {[5, 8, 10, 15].map((sec) => (
                                <button
                                  key={sec}
                                  type="button"
                                  onClick={() => setBidTimer(sec)}
                                  className={`px-2.5 py-1 rounded-md text-xs font-mono-tabular font-medium transition-colors ${
                                    bidTimer === sec
                                      ? 'bg-[#F5B82E] text-[#080B11]'
                                      : 'text-[#8E9BB0] hover:text-white'
                                  }`}
                                >
                                  {sec}s
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/6">
                            <div>
                              <div className="text-xs font-semibold text-white">
                                {isMovies ? 'Best 11 Intl/Marvel Cap' : isMotors ? 'Best 11 Global Exotic Cap' : 'Playing XI Overseas Cap'}
                              </div>
                              <div className="text-[11px] text-[#8E9BB0]">
                                {isMovies ? 'Max Intl/Marvel allowed in final 11' : isMotors ? 'Max Global Exotics allowed in final 11' : 'Max OS allowed in final XI'}
                              </div>
                            </div>
                            <div className="flex items-center gap-1 bg-[#181F30] p-1 rounded-lg">
                              {[2, 3, 4, 5, 6, 8].map((osCap) => (
                                <button
                                  key={osCap}
                                  type="button"
                                  onClick={() => setXiMaxOs(osCap)}
                                  className={`px-2 py-1 rounded-md text-xs font-mono-tabular font-medium transition-colors ${
                                    xiMaxOs === osCap
                                      ? 'bg-[#F5B82E] text-[#080B11]'
                                      : 'text-[#8E9BB0] hover:text-white'
                                  }`}
                                >
                                  {osCap}
                                </button>
                              ))}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => setRandomOrder((v) => !v)}
                            className="w-full pt-2 border-t border-white/6 flex items-center justify-between gap-3 text-left"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Shuffle className={`w-4 h-4 shrink-0 ${randomOrder ? 'text-[#F5B82E]' : 'text-[#8E9BB0]'}`} />
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-white">Random Shuffle Mode</div>
                                <div className="text-[11px] text-[#8E9BB0]">
                                  Keep shuffling pool after every sold/unsold lot
                                </div>
                              </div>
                            </div>
                            <span
                              className={`text-xs font-semibold px-2.5 py-1 rounded-md shrink-0 ${
                                randomOrder ? 'bg-[#F5B82E] text-[#080B11]' : 'bg-white/10 text-[#8E9BB0]'
                              }`}
                            >
                              {randomOrder ? 'ON' : 'OFF'}
                            </span>
                          </button>
                        </div>

                        {playAction === 'host' && (
                          <button
                            type="button"
                            onClick={() => setFillBots((v) => !v)}
                            className={`w-full rounded-xl p-3.5 border text-left flex items-center justify-between gap-3 transition-colors ${
                              fillBots
                                ? 'bg-emerald-500/10 border-emerald-500/35'
                                : 'bg-[#0C1019] border-white/8'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <Bot className={`w-5 h-5 shrink-0 ${fillBots ? 'text-emerald-400' : 'text-[#8E9BB0]'}`} />
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-white">
                                  {isMovies
                                    ? 'Fill Empty Studio Seats with Practice Bots'
                                    : isMotors
                                      ? 'Fill Empty Garage Seats with Practice Bots'
                                      : 'Fill Empty Franchise Seats with Practice Bots'}
                                </div>
                                <div className="text-[11px] text-[#8E9BB0]">
                                  Friends can still join &amp; claim any bot seat anytime
                                </div>
                              </div>
                            </div>
                            <span
                              className={`text-xs font-semibold px-2.5 py-1 rounded-md shrink-0 ${
                                fillBots ? 'bg-emerald-500 text-[#080B11]' : 'bg-white/10 text-[#8E9BB0]'
                              }`}
                            >
                              {fillBots ? 'ON' : 'OFF'}
                            </span>
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={submitting}
                          onClick={handleLaunchRoom}
                          className="w-full h-12 rounded-xl bg-[#F5B82E] text-[#080B11] font-semibold text-sm flex items-center justify-center gap-2 hover:bg-[#f7c54f] active:scale-[0.99] transition-all disabled:opacity-50"
                        >
                          <Play className="w-4 h-4 fill-current" />
                          {submitting
                            ? 'Launching Room...'
                            : playAction === 'host'
                              ? 'Create Auction Room'
                              : 'Find or Create Room'}
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Features Section — Contextualized to Active Mode */}
        <section id="features" className="mt-12 sm:mt-16 pt-10 sm:pt-12 border-t border-white/8">
          <div className="mb-6 sm:mb-8">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
              {isMovies ? 'Built for High-Stakes Film Auctions' : 'Built for Authentic IPL Auctions'}
            </h2>
            <p className="text-xs sm:text-sm text-[#8E9BB0] mt-1">
              {isMovies
                ? 'Every studio purse, shuffle rule, and AI box-office judging phase synchronized live.'
                : 'Every official rule, squad cap, and tactical phase synchronized in real time.'}
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-2xl bg-[#111622] border border-white/8 p-5">
              <ShieldCheck className="w-6 h-6 text-[#F5B82E] mb-3" />
              <h3 className="text-base font-semibold text-white">
                {isMovies ? 'Strict 8-Intl/Marvel Cap' : 'Strict 8-Overseas Buy Cap'}
              </h3>
              <p className="text-xs text-[#8E9BB0] mt-1.5 leading-relaxed">
                {isMovies
                  ? 'Bidders are automatically capped at 8 Marvel/International films with ₹250 Cr minimum base valuations and a ₹6,500 Cr studio purse.'
                  : 'Franchises are automatically blocked from bidding on overseas players once 8 overseas signings are reached—and hosts configure the Playing XI overseas cap.'}
              </p>
            </div>
            <div className="rounded-2xl bg-[#111622] border border-white/8 p-5">
              <Shuffle className="w-6 h-6 text-emerald-400 mb-3" />
              <h3 className="text-base font-semibold text-white">Random Shuffle + Host Pick</h3>
              <p className="text-xs text-[#8E9BB0] mt-1.5 leading-relaxed">
                Random Shuffle Mode keeps the pool unpredictable after every hammer drop, while the Host can queue any upcoming title to appear Up Next.
              </p>
            </div>
            <div className="rounded-2xl bg-[#111622] border border-white/8 p-5">
              <Trophy className="w-6 h-6 text-sky-400 mb-3" />
              <h3 className="text-base font-semibold text-white">
                {isMovies ? 'Best 11 Slate & AI Rankings' : 'Playing XI & AI Rankings'}
              </h3>
              <p className="text-xs text-[#8E9BB0] mt-1.5 leading-relaxed">
                {isMovies
                  ? 'When the host clicks Finish Auction, every studio orders its Best 11 movies with tactical tags before AI scores and crowns the #1 slate.'
                  : 'When the host clicks Finish Auction, every team picks its best 11 with batting order & tactical tags before AI scores and ranks the championship winner.'}
              </p>
            </div>
          </div>
        </section>

        {/* How to Play Section */}
        <section id="how-to-play" className="mt-10 sm:mt-14 pt-10 sm:pt-12 border-t border-white/8 pb-10 safe-bottom-pad">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-white mb-6">How It Works</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <div className="text-xs font-mono-tabular text-[#F5B82E] mb-1">01. Pick Mode &amp; Enter Name</div>
              <h3 className="text-base font-semibold text-white">
                {isMovies ? 'Join with Name Only' : 'Claim Your Franchise'}
              </h3>
              <p className="text-xs text-[#8E9BB0] mt-1 leading-relaxed">
                {isMovies
                  ? 'Choose Movies mode, type your name, and start or join a live studio room in seconds.'
                  : 'Pick one of 10 IPL teams, choose Mega or Mini Auction, and share your room code.'}
              </p>
            </div>
            <div>
              <div className="text-xs font-mono-tabular text-[#F5B82E] mb-1">02. Outbid Rivals</div>
              <h3 className="text-base font-semibold text-white">Manage Purse &amp; Caps</h3>
              <p className="text-xs text-[#8E9BB0] mt-1 leading-relaxed">
                {isMovies
                  ? 'Bid before the countdown ends across 349 Marvel, Golden Era, and Pan-India classics without blowing your ₹6,500 Cr budget.'
                  : 'Bid before the gavel timer hits zero with official +5L to +50L increments while keeping purse for a full XI.'}
              </p>
            </div>
            <div>
              <div className="text-xs font-mono-tabular text-[#F5B82E] mb-1">03. Confirm Best 11 &amp; Win</div>
              <h3 className="text-base font-semibold text-white">AI Verdict &amp; Leaderboard</h3>
              <p className="text-xs text-[#8E9BB0] mt-1 leading-relaxed">
                {isMovies
                  ? 'Draft your Best 11 Movie Lineup with Headliner & genre tags and let AI crown the strongest box-office slate.'
                  : 'Draft your Playing XI, assign Captain, VC, and role tags, and let the AI panel crown the #1 squad.'}
              </p>
            </div>
          </div>
        </section>
      </main>

      {/* Live Public Rooms Modal */}
      {showLiveModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm sm:p-4">
          <div className="w-full sm:max-w-xl max-h-[85dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#111622] border border-white/10 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/8">
              <div>
                <h3 className="text-base font-semibold text-white">Live Public Rooms</h3>
                <p className="text-xs text-[#8E9BB0]">Jump into any open Movies or IPL auction room</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={loadPublicRooms}
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#8E9BB0] hover:text-white hover:bg-white/5"
                  aria-label="Refresh public rooms"
                >
                  <RefreshCw className={`w-4 h-4 ${loadingRooms ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => setShowLiveModal(false)}
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#8E9BB0] hover:text-white hover:bg-white/5"
                  aria-label="Close"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto space-y-3">
              {!displayName.trim() && (
                <div className="rounded-xl bg-[#0C1019] border border-[#F5B82E]/30 p-3 space-y-1.5">
                  <label className="block text-[11px] font-medium text-[#F5B82E]">
                    Enter your name first to join a room
                  </label>
                  <input
                    type="text"
                    maxLength={28}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Your name (e.g. Kshiraj)"
                    className="w-full h-10 px-3 rounded-lg bg-[#080B11] border border-white/12 text-xs text-white placeholder-[#5B677D] focus:outline-none focus:border-[#F5B82E]"
                  />
                </div>
              )}

              {liveRoomsError ? (
                <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-3 text-xs text-red-200 text-center">
                  {liveRoomsError}
                </div>
              ) : liveRooms.length === 0 ? (
                <div className="text-center py-8 text-xs text-[#8E9BB0]">
                  No public rooms are open right now. Create your own room to kick off an auction!
                </div>
              ) : (
                liveRooms.map((room) => {
                  const roomIsMovies = room.mode === 'movies';
                  return (
                    <div
                      key={room.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-[#181F30] border border-white/8 p-4"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono-tabular font-bold text-white text-sm">{room.code}</span>
                          <span className="text-xs text-[#F5B82E] font-medium">
                            {roomIsMovies ? 'MOVIES' : room.mode.toUpperCase()}
                          </span>
                          <span className="text-xs text-[#8E9BB0]">·</span>
                          <span className="text-xs text-emerald-400 font-medium capitalize">{room.status}</span>
                        </div>
                        <div className="text-xs text-[#8E9BB0] mt-1">
                          {room.humanCount}/10 Players · {room.bidTimerSeconds}s timer · Host: {room.hostName}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={submitting || !displayName.trim()}
                        onClick={() => {
                          setShowLiveModal(false);
                          handleJoinByCode(room.code, selectedTeam, roomIsMovies);
                        }}
                        className="w-full sm:w-auto px-4 py-2 rounded-lg text-xs font-semibold bg-[#F5B82E] text-[#080B11] hover:bg-[#f7c54f] disabled:opacity-40 whitespace-nowrap"
                      >
                        {room.isMember ? 'Rejoin Room' : roomIsMovies ? 'Join Room' : `Join as ${selectedTeam}`}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
