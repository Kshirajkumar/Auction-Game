import { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Check,
  Globe,
  Hash,
  Lock,
  LogIn,
  LogOut,
  Play,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { FRANCHISES, FRANCHISE_MAP } from '../data/iplData';
import { AuthErrorDetails } from '../firebase';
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
import { AuthErrorCard } from './AuthErrorCard';
import { FranchiseBadge } from './FranchiseBadge';

interface LobbyViewProps {
  initialRoomCode?: string | null;
  user: User | null;
  authReady: boolean;
  signingIn: boolean;
  authError: AuthErrorDetails | null;
  onClearAuthError: () => void;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onEnterRoom: (roomCode: string, teamCode: TeamCode) => void;
}

type PublicRoomSummary = AuctionRoom & { humanCount: number; isMember: boolean };

export function LobbyView({
  initialRoomCode,
  user,
  authReady,
  signingIn,
  authError,
  onClearAuthError,
  onSignIn,
  onSignOut,
  onEnterRoom,
}: LobbyViewProps) {
  const [activeTab, setActiveTab] = useState<'new' | 'my_rooms'>('new');
  const [step, setStep] = useState<1 | 2 | 3>(1);

  const [displayName, setDisplayName] = useState<string>(() => getSavedDisplayName());
  const [selectedTeam, setSelectedTeam] = useState<TeamCode>('MI');
  const [mode, setMode] = useState<RoomMode>('mega');
  const [showMoreOptions, setShowMoreOptions] = useState(false);
  const [bidTimer, setBidTimer] = useState<number>(8);
  const [xiMaxOs, setXiMaxOs] = useState<number>(4);
  const [fillBots, setFillBots] = useState<boolean>(true);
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

  useEffect(() => {
    if (user?.displayName && !displayName.trim()) {
      setDisplayName(user.displayName.slice(0, 28));
    }
  }, [user?.displayName]);

  const loadPublicRooms = async () => {
    if (!user) return;
    setLoadingRooms(true);
    setLiveRoomsError(null);
    try {
      const rooms = await fetchPublicRooms(user.uid);
      setLiveRooms(rooms);
    } catch (err) {
      setLiveRoomsError(err instanceof Error ? err.message : 'Could not fetch live public rooms.');
    } finally {
      setLoadingRooms(false);
    }
  };

  useEffect(() => {
    if (authReady && user) {
      loadPublicRooms();
    } else {
      setLiveRooms([]);
    }
  }, [authReady, user?.uid]);

  const validateName = () => {
    const clean = displayName.trim();
    if (!clean) {
      setErrorMsg('Enter your owner name to continue.');
      return null;
    }
    saveDisplayName(clean);
    setErrorMsg(null);
    return clean;
  };

  const handleJoinByCode = async (code: string, team: TeamCode) => {
    if (!user) {
      await onSignIn();
      return;
    }
    const cleanName = validateName();
    if (!cleanName) return;

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await joinAuctionRoom({
        roomCode: code,
        displayName: cleanName,
        teamCode: team,
      });

      saveRoomRef({
        code: res.code,
        teamCode: res.teamCode,
        mode: 'mega',
        displayName: cleanName,
        lastVisitedAt: new Date().toISOString(),
      });
      setMyRooms(getSavedRooms());
      onEnterRoom(res.code, res.teamCode);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to join room');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStep1Next = () => {
    if (!validateName()) return;
    if (joinCodeInput.trim().length >= 4) {
      handleJoinByCode(joinCodeInput.trim().toUpperCase(), selectedTeam);
      return;
    }
    setStep(2);
  };

  const handleLaunchRoom = async () => {
    if (!user) {
      await onSignIn();
      return;
    }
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
            });
            saveRoomRef({
              code: joined.code,
              teamCode: joined.teamCode,
              mode: candidate.mode,
              displayName: cleanName,
              lastVisitedAt: new Date().toISOString(),
            });
            setMyRooms(getSavedRooms());
            onEnterRoom(joined.code, joined.teamCode);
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
        hostName: cleanName,
        hostTeamCode: selectedTeam,
      });

      saveRoomRef({
        code: created.code,
        teamCode: created.teamCode,
        mode,
        displayName: cleanName,
        lastVisitedAt: new Date().toISOString(),
      });
      setMyRooms(getSavedRooms());
      onEnterRoom(created.code, created.teamCode);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create room');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedFranchise = FRANCHISE_MAP[selectedTeam];

  return (
    <div className="min-h-[100dvh] stadium-backdrop flex flex-col">
      {/* 3-Zone Top Bar Contract — Mobile & Laptop Adapted */}
      <header className="sticky top-0 z-30 border-b border-white/8 bg-[#080B11]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3 sm:gap-6">
          <a
            href="/"
            className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            IPL AUCTION <span className="text-[#F5B82E]">ARENA</span>
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#8E9BB0]">
            <a href="#features" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Features
            </a>
            <a href="#how-to-play" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              How to Play
            </a>
            <button
              type="button"
              onClick={() => {
                if (user) loadPublicRooms();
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
                if (user) loadPublicRooms();
                setShowLiveModal(true);
              }}
              className="md:hidden px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-[#181F30] border border-white/10 text-[#9AA6BA] hover:text-white whitespace-nowrap"
            >
              Rooms
            </button>

            {user ? (
              <div className="flex items-center gap-2">
                <span className="hidden sm:inline text-xs text-[#9AA6BA] max-w-[140px] truncate">
                  {user.displayName || user.email}
                </span>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg text-[11px] sm:text-xs font-medium bg-[#181F30] border border-white/10 text-[#9AA6BA] hover:text-white transition-colors flex items-center gap-1.5 whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={!authReady || signingIn}
                onClick={onSignIn}
                className="px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg text-[11px] sm:text-xs font-semibold bg-[#F5B82E] text-[#080B11] hover:bg-[#f7c54f] transition-colors flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
              >
                <LogIn className="w-3.5 h-3.5 shrink-0" />
                <span className="sm:hidden">{signingIn ? 'Signing in...' : 'Sign In'}</span>
                <span className="hidden sm:inline">{signingIn ? 'Signing in...' : 'Sign In with Google'}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Split Hero + Interactive Wizard */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-5 sm:py-8 lg:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-12 items-start">
          {/* Left Hero Column */}
          <div className="lg:col-span-6 space-y-4 sm:space-y-6 lg:pt-4">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] sm:text-xs text-[#8E9BB0]">
              <span className="text-[#F5B82E] font-medium">2027 Broadcast Edition</span>
              <span aria-hidden="true">·</span>
              <span>Real-Time Multiplayer</span>
              <span aria-hidden="true">·</span>
              <span>AI Squad Judging</span>
            </div>

            <h1 className="font-display text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white leading-[1.03] text-balance">
              Command the IPL Auction Table{' '}
              <span className="text-[#F5B82E]">With Friends</span>
            </h1>

            <p className="text-sm sm:text-base text-[#9AA6BA] leading-relaxed max-w-xl">
              Outbid rival franchise owners in real time, manage your ₹120 Cr purse under strict 8-overseas squad caps, draft your best Playing XI, and let AI rank the championship contenders.
            </p>

            {/* Clean Typographic Metric Strip */}
            <div className="grid grid-cols-3 gap-3 sm:gap-4 pt-2 border-t border-white/8">
              <div>
                <div className="font-mono-tabular text-xl sm:text-2xl font-bold text-white">10</div>
                <div className="text-[11px] sm:text-xs text-[#8E9BB0]">IPL Franchises</div>
              </div>
              <div>
                <div className="font-mono-tabular text-xl sm:text-2xl font-bold text-[#F5B82E]">130+</div>
                <div className="text-[11px] sm:text-xs text-[#8E9BB0]">Rated Stars &amp; Stats</div>
              </div>
              <div>
                <div className="font-mono-tabular text-xl sm:text-2xl font-bold text-emerald-400">8 Max</div>
                <div className="text-[11px] sm:text-xs text-[#8E9BB0]">Overseas Buy Cap</div>
              </div>
            </div>

            <div className="hidden lg:grid grid-cols-2 gap-3 pt-2">
              <div className="rounded-xl bg-[#111622]/90 border border-white/8 p-4">
                <div className="text-sm font-semibold text-white mb-1">Real-Time Atomic Bidding</div>
                <p className="text-xs text-[#8E9BB0] leading-relaxed">
                  Synchronized countdown clock, official IPL +5L to +50L increments, and live gavel audio cues.
                </p>
              </div>
              <div className="rounded-xl bg-[#111622]/90 border border-white/8 p-4">
                <div className="text-sm font-semibold text-white mb-1">Playing XI &amp; AI Judge</div>
                <p className="text-xs text-[#8E9BB0] leading-relaxed">
                  Set batting order, Captain/VC tags, custom XI overseas limits, and run AI squad rankings.
                </p>
              </div>
            </div>
          </div>

          {/* Right Interactive Room Wizard */}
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
                {authError && <AuthErrorCard error={authError} onDismiss={onClearAuthError} />}

                {errorMsg && (
                  <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3.5 py-3 text-xs text-red-200 flex items-start justify-between gap-3">
                    <span>{errorMsg}</span>
                    <button type="button" onClick={() => setErrorMsg(null)} className="text-red-300 hover:text-white shrink-0">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {!authReady ? (
                  <div className="py-12 text-center text-xs text-[#8E9BB0]">Connecting to Auction Arena...</div>
                ) : !user ? (
                  <div className="py-6 sm:py-8 text-center space-y-4">
                    <div className="w-12 h-12 mx-auto rounded-2xl bg-[#F5B82E]/15 border border-[#F5B82E]/30 flex items-center justify-center text-[#F5B82E]">
                      <ShieldCheck className="w-6 h-6" />
                    </div>
                    <div className="space-y-1.5">
                      <h3 className="font-display text-2xl font-bold text-white">Sign In to Enter the Arena</h3>
                      <p className="text-xs text-[#8E9BB0] max-w-sm mx-auto leading-relaxed">
                        Sign in with Google to host live IPL auction rooms, claim a franchise seat, and unlock synchronized bidding and AI judging.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={signingIn}
                      onClick={onSignIn}
                      className="w-full max-w-xs mx-auto h-12 rounded-xl bg-[#F5B82E] text-[#080B11] font-semibold text-sm flex items-center justify-center gap-2 hover:bg-[#f7c54f] transition-colors disabled:opacity-50"
                    >
                      <LogIn className="w-4 h-4" />
                      {signingIn ? 'Opening Google Sign-In...' : 'Continue with Google'}
                    </button>
                  </div>
                ) : activeTab === 'my_rooms' ? (
                  <div className="space-y-3">
                    {myRooms.length === 0 ? (
                      <div className="text-center py-10 text-sm text-[#8E9BB0]">
                        You haven&apos;t joined any rooms yet. Start a new game or enter a room code.
                      </div>
                    ) : (
                      myRooms.map((rm) => (
                        <div
                          key={rm.code}
                          className="flex items-center justify-between gap-3 rounded-xl bg-[#181F30] border border-white/8 px-3.5 sm:px-4 py-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <FranchiseBadge teamCode={rm.teamCode} size="md" />
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-mono-tabular font-bold text-white text-sm">{rm.code}</span>
                                <span className="text-xs text-[#8E9BB0]">{rm.mode.toUpperCase()}</span>
                              </div>
                              <div className="text-xs text-[#8E9BB0] truncate">
                                {rm.displayName} · {FRANCHISE_MAP[rm.teamCode]?.city}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => onEnterRoom(rm.code, rm.teamCode)}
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
                      ))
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
                        <div>
                          <label className="block text-xs font-medium text-[#8E9BB0] mb-1.5 sm:mb-2">
                            Your owner name
                          </label>
                          <input
                            type="text"
                            maxLength={28}
                            value={displayName}
                            onChange={(e) => setDisplayName(e.target.value)}
                            placeholder="Enter your name (e.g. Kshiraj)"
                            className="w-full h-11 px-3.5 sm:px-4 rounded-xl bg-[#080B11] border border-white/12 text-white placeholder-[#5B677D] text-sm focus:outline-none focus:border-[#F5B82E]"
                          />
                        </div>

                        <div>
                          <div className="flex items-center justify-between mb-2">
                            <label className="text-xs font-medium text-[#8E9BB0]">Pick your franchise</label>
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

                        <div>
                          <label className="block text-xs font-medium text-[#8E9BB0] mb-1.5 sm:mb-2">
                            Have an invite code? (Leave blank to create or browse)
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
                                Next: Pick the Auction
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
                            <FranchiseBadge teamCode={selectedTeam} size="xs" />
                            <span className="text-white font-medium truncate max-w-[120px]">{displayName}</span>
                            <span aria-hidden="true">·</span>
                            <span>{selectedFranchise.city}</span>
                          </div>
                        </div>

                        <div>
                          <div className="text-sm font-semibold text-white mb-3">Pick the auction format</div>
                          <div className="space-y-3">
                            <button
                              type="button"
                              onClick={() => setMode('mini')}
                              className={`w-full text-left rounded-xl p-3.5 sm:p-4 border transition-all flex items-center justify-between gap-3 ${
                                mode === 'mini'
                                  ? 'bg-[#181F30] border-[#F5B82E] ring-1 ring-[#F5B82E]/40'
                                  : 'bg-[#0C1019] border-white/8 hover:border-white/20'
                              }`}
                            >
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-semibold text-white text-sm">Mini Auction 2027</span>
                                  <span className="text-[11px] font-medium text-[#F5B82E]">Official Retentions</span>
                                </div>
                                <p className="text-xs text-[#8E9BB0] mt-1">
                                  Teams keep their real retained core players.
                                </p>
                                <div className="text-xs text-emerald-400 font-mono-tabular mt-1.5">
                                  ₹130 Cr base purse · Retained cores deducted
                                </div>
                              </div>
                              {mode === 'mini' && <Check className="w-5 h-5 text-[#F5B82E] shrink-0" />}
                            </button>

                            <button
                              type="button"
                              onClick={() => setMode('mega')}
                              className={`w-full text-left rounded-xl p-3.5 sm:p-4 border transition-all flex items-center justify-between gap-3 ${
                                mode === 'mega'
                                  ? 'bg-[#181F30] border-[#F5B82E] ring-1 ring-[#F5B82E]/40'
                                  : 'bg-[#0C1019] border-white/8 hover:border-white/20'
                              }`}
                            >
                              <div>
                                <div className="font-semibold text-white text-sm">Mega Auction</div>
                                <p className="text-xs text-[#8E9BB0] mt-1">
                                  Every franchise starts fresh with zero players.
                                </p>
                                <div className="text-xs text-emerald-400 font-mono-tabular mt-1.5">
                                  ₹120 Cr purse · Full 130+ player pool
                                </div>
                              </div>
                              {mode === 'mega' && <Check className="w-5 h-5 text-[#F5B82E] shrink-0" />}
                            </button>
                          </div>
                        </div>

                        <div>
                          <button
                            type="button"
                            onClick={() => setShowMoreOptions((v) => !v)}
                            className="w-full py-2 text-xs font-medium text-[#8E9BB0] hover:text-white transition-colors"
                          >
                            {showMoreOptions ? 'Hide match & Playing XI options ▲' : 'Show match & Playing XI options ▼'}
                          </button>

                          {showMoreOptions && (
                            <div className="mt-2 rounded-xl bg-[#0C1019] border border-white/8 p-3.5 sm:p-4 space-y-4">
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

                              <div className="flex flex-wrap items-center justify-between gap-3">
                                <div>
                                  <div className="text-xs font-semibold text-white">Playing XI Overseas Cap</div>
                                  <div className="text-[11px] text-[#8E9BB0]">Max OS allowed in final XI</div>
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
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => setStep(3)}
                          className="w-full h-12 rounded-xl bg-[#F5B82E] text-[#080B11] font-semibold text-sm flex items-center justify-center gap-2 hover:bg-[#f7c54f] transition-colors"
                        >
                          Continue to Room Setup
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </motion.div>
                    )}

                    {step === 3 && (
                      <motion.div
                        key="step3"
                        initial={{ opacity: 0, x: 12 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -12 }}
                        transition={{ duration: 0.16 }}
                        className="space-y-4 sm:space-y-5"
                      >
                        <div className="flex items-center justify-between">
                          <button
                            type="button"
                            onClick={() => setStep(2)}
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8E9BB0] hover:text-white min-h-[36px]"
                          >
                            <ArrowLeft className="w-4 h-4" />
                            Back
                          </button>
                          <div className="flex items-center gap-2 text-xs text-[#8E9BB0]">
                            <span>{mode === 'mega' ? 'Mega Auction' : 'Mini Auction 2027'}</span>
                            <span aria-hidden="true">·</span>
                            <span className="text-white">{selectedFranchise.city}</span>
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
                          <div className="space-y-2.5">
                            <button
                              type="button"
                              onClick={() => setPlayAction('join_waiting')}
                              className={`w-full rounded-xl p-3.5 border text-left transition-all flex items-center justify-between gap-2 ${
                                playAction === 'join_waiting'
                                  ? 'bg-[#181F30] border-[#F5B82E]'
                                  : 'bg-[#0C1019] border-white/8 hover:border-white/20'
                              }`}
                            >
                              <div>
                                <div className="text-sm font-semibold text-white">Join a room that is waiting</div>
                                <div className="text-[11px] text-[#8E9BB0] mt-0.5">
                                  Joins an open public room or starts one if none match
                                </div>
                              </div>
                              {playAction === 'join_waiting' && <Check className="w-4 h-4 text-[#F5B82E] shrink-0" />}
                            </button>

                            <button
                              type="button"
                              onClick={() => setPlayAction('host')}
                              className={`w-full rounded-xl p-3.5 border text-left transition-all flex items-center justify-between gap-2 ${
                                playAction === 'host'
                                  ? 'bg-[#181F30] border-[#F5B82E]'
                                  : 'bg-[#0C1019] border-white/8 hover:border-white/20'
                              }`}
                            >
                              <div>
                                <div className="text-sm font-semibold text-white">Start my own room</div>
                                <div className="text-[11px] text-[#8E9BB0] mt-0.5">
                                  You are the Host · AI Strategist &amp; rules control unlocked
                                </div>
                              </div>
                              {playAction === 'host' && <Check className="w-4 h-4 text-[#F5B82E] shrink-0" />}
                            </button>
                          </div>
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
                                  Fill Empty Franchise Seats with Practice Bots
                                </div>
                                <div className="text-[11px] text-[#8E9BB0]">
                                  Humans can still join &amp; claim any bot seat anytime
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

        {/* Features Section */}
        <section id="features" className="mt-12 sm:mt-16 pt-10 sm:pt-12 border-t border-white/8">
          <div className="mb-6 sm:mb-8">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">Built for Authentic IPL Auctions</h2>
            <p className="text-xs sm:text-sm text-[#8E9BB0] mt-1">
              Every official rule, squad cap, and tactical phase synchronized in real time.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-2xl bg-[#111622] border border-white/8 p-5">
              <ShieldCheck className="w-6 h-6 text-[#F5B82E] mb-3" />
              <h3 className="text-base font-semibold text-white">Strict 8-Overseas Buy Cap</h3>
              <p className="text-xs text-[#8E9BB0] mt-1.5 leading-relaxed">
                Franchises are automatically blocked from bidding on overseas players once 8 overseas signings are reached—and hosts configure the Playing XI overseas cap.
              </p>
            </div>
            <div className="rounded-2xl bg-[#111622] border border-white/8 p-5">
              <Users className="w-6 h-6 text-emerald-400 mb-3" />
              <h3 className="text-base font-semibold text-white">Friends + Practice Bots</h3>
              <p className="text-xs text-[#8E9BB0] mt-1.5 leading-relaxed">
                Play with up to 10 real friends via shareable links, or turn on smart Practice Bots to simulate full 10-team bidding wars solo.
              </p>
            </div>
            <div className="rounded-2xl bg-[#111622] border border-white/8 p-5">
              <Trophy className="w-6 h-6 text-sky-400 mb-3" />
              <h3 className="text-base font-semibold text-white">Playing XI &amp; AI Rankings</h3>
              <p className="text-xs text-[#8E9BB0] mt-1.5 leading-relaxed">
                When the host clicks Finish Auction, every team picks its best 11 with batting order &amp; tactical tags before AI scores and ranks the championship winner.
              </p>
            </div>
          </div>
        </section>

        {/* How to Play Section */}
        <section id="how-to-play" className="mt-10 sm:mt-14 pt-10 sm:pt-12 border-t border-white/8 pb-10 safe-bottom-pad">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-white mb-6">How It Works</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <div className="text-xs font-mono-tabular text-[#F5B82E] mb-1">01. Create or Join</div>
              <h3 className="text-base font-semibold text-white">Claim Your Franchise</h3>
              <p className="text-xs text-[#8E9BB0] mt-1 leading-relaxed">
                Pick one of 10 IPL teams, choose Mega or Mini Auction, and share your room code.
              </p>
            </div>
            <div>
              <div className="text-xs font-mono-tabular text-[#F5B82E] mb-1">02. Outbid Rivals</div>
              <h3 className="text-base font-semibold text-white">Manage Purse &amp; OS Cap</h3>
              <p className="text-xs text-[#8E9BB0] mt-1 leading-relaxed">
                Bid before the gavel timer hits zero with official +5L to +50L increments while keeping purse for a full XI.
              </p>
            </div>
            <div>
              <div className="text-xs font-mono-tabular text-[#F5B82E] mb-1">03. Confirm XI &amp; Win</div>
              <h3 className="text-base font-semibold text-white">AI Championship Verdict</h3>
              <p className="text-xs text-[#8E9BB0] mt-1 leading-relaxed">
                Draft your Playing XI, assign Captain, VC, and role tags, and let the AI panel crown the #1 squad.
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
                <p className="text-xs text-[#8E9BB0]">Jump into an open auction room as {selectedFranchise.city}</p>
              </div>
              <div className="flex items-center gap-2">
                {user && (
                  <button
                    type="button"
                    onClick={loadPublicRooms}
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#8E9BB0] hover:text-white hover:bg-white/5"
                    aria-label="Refresh public rooms"
                  >
                    <RefreshCw className={`w-4 h-4 ${loadingRooms ? 'animate-spin' : ''}`} />
                  </button>
                )}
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
              {!user ? (
                <div className="text-center py-8 space-y-3">
                  <div className="text-xs text-[#8E9BB0]">Sign in with Google to browse and join live rooms.</div>
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="px-4 py-2 rounded-lg bg-[#F5B82E] text-[#080B11] text-xs font-semibold"
                  >
                    Sign In with Google
                  </button>
                </div>
              ) : liveRoomsError ? (
                <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-3 text-xs text-red-200 text-center">
                  {liveRoomsError}
                </div>
              ) : liveRooms.length === 0 ? (
                <div className="text-center py-8 text-xs text-[#8E9BB0]">
                  No public rooms are open right now. Create your own room to kick off an auction!
                </div>
              ) : (
                liveRooms.map((room) => (
                  <div
                    key={room.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-[#181F30] border border-white/8 p-4"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-tabular font-bold text-white text-sm">{room.code}</span>
                        <span className="text-xs text-[#F5B82E] font-medium">
                          {room.mode.toUpperCase()}
                        </span>
                        <span className="text-xs text-[#8E9BB0]">·</span>
                        <span className="text-xs text-emerald-400 font-medium capitalize">{room.status}</span>
                      </div>
                      <div className="text-xs text-[#8E9BB0] mt-1">
                        {room.humanCount}/10 Human Owners · {room.bidTimerSeconds}s timer · Host: {room.hostName}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => {
                        setShowLiveModal(false);
                        handleJoinByCode(room.code, selectedTeam);
                      }}
                      className="w-full sm:w-auto px-4 py-2 rounded-lg text-xs font-semibold bg-[#F5B82E] text-[#080B11] hover:bg-[#f7c54f] disabled:opacity-40 whitespace-nowrap"
                    >
                      {room.isMember ? 'Rejoin Room' : `Join as ${selectedTeam}`}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
