import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Clock,
  Crown,
  Globe,
  Play,
  Shield,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { FRANCHISE_MAP, TACTICAL_TAGS } from '../data/iplData';
import { auth } from '../firebase';
import { formatLakhs, submitPlayingXi, updateRoomSettings } from '../lib/auctionActions';
import { buildOptimalPlayingXI } from '../lib/botStrategy';
import { soundEngine } from '../lib/sound';
import {
  AuctionRoom,
  PlayingXIEntry,
  RoomParticipant,
  RoomPlayer,
  TacticalTag,
} from '../types/auction';
import { FranchiseBadge } from './FranchiseBadge';

interface PlayingXIBuilderProps {
  room: AuctionRoom;
  participants: RoomParticipant[];
  players: RoomPlayer[];
  myParticipant: RoomParticipant | undefined;
  isHost: boolean;
}

export function PlayingXIBuilder({
  room,
  participants,
  players,
  myParticipant,
  isHost,
}: PlayingXIBuilderProps) {
  const [xiEntries, setXiEntries] = useState<PlayingXIEntry[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [updatingOs, setUpdatingOs] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const myPlayers = useMemo(() => {
    if (!myParticipant) return [];
    return players
      .filter(
        (p) =>
          p.soldToTeam === myParticipant.teamCode &&
          (p.status === 'sold' || p.status === 'retained')
      )
      .sort((a, b) => (b.stats?.rating ?? 75) - (a.stats?.rating ?? 75));
  }, [players, myParticipant]);

  const playerMap = useMemo(() => new Map(players.map((p) => [p.playerKey, p])), [players]);

  useEffect(() => {
    if (myParticipant && Array.isArray(myParticipant.playingXi) && myParticipant.playingXi.length > 0) {
      setXiEntries(myParticipant.playingXi);
    } else if (myPlayers.length > 0 && xiEntries.length === 0) {
      setXiEntries(buildOptimalPlayingXI(myPlayers, room.playingXiMaxOs));
    }
  }, [myParticipant?.id, myParticipant?.xiConfirmed, room.playingXiMaxOs, myPlayers.length]);

  // Host automatically confirms valid Playing XI for Practice Bots
  useEffect(() => {
    if (!isHost || room.status !== 'xi_selection') return;
    const unconfirmedBots = participants.filter(
      (p) => p.isBot && !p.xiConfirmed && p.squadCount > 0
    );
    if (unconfirmedBots.length === 0) return;

    const timer = setTimeout(async () => {
      for (const bot of unconfirmedBots) {
        const botOwned = players.filter(
          (pl) => pl.soldToTeam === bot.teamCode && (pl.status === 'sold' || pl.status === 'retained')
        );
        if (botOwned.length === 0) continue;
        const optimal = buildOptimalPlayingXI(botOwned, room.playingXiMaxOs);
        try {
          await submitPlayingXi(room, bot.teamCode, optimal, botOwned);
        } catch {
          // retry on next snapshot if conflict
        }
      }
    }, 800);

    return () => clearTimeout(timer);
  }, [isHost, room, participants, players]);

  const activeTeams = participants.filter((p) => p.squadCount > 0);
  const allConfirmed = activeTeams.length > 0 && activeTeams.every((p) => p.xiConfirmed);
  const targetXiCount = Math.min(11, myPlayers.length);

  const selectedIds = new Set(xiEntries.map((e) => e.playerId));
  const selectedOsCount = xiEntries.filter((e) => playerMap.get(e.playerId)?.isOverseas).length;
  const hasCaptain = xiEntries.some((e) => e.isCaptain);
  const hasViceCaptain = xiEntries.some((e) => e.isViceCaptain);

  const togglePlayer = (player: RoomPlayer) => {
    if (myParticipant?.xiConfirmed) return;
    setErrorMsg(null);

    if (selectedIds.has(player.playerKey)) {
      const next = xiEntries
        .filter((e) => e.playerId !== player.playerKey)
        .map((e, idx) => ({ ...e, battingOrder: idx + 1 }));
      setXiEntries(next);
      return;
    }

    if (xiEntries.length >= targetXiCount) {
      setErrorMsg(`Playing XI is full (${targetXiCount} players selected). Remove someone first.`);
      return;
    }

    if (player.isOverseas && selectedOsCount >= room.playingXiMaxOs) {
      setErrorMsg(
        `Overseas limit reached (${selectedOsCount}/${room.playingXiMaxOs}). Host configured max ${room.playingXiMaxOs} OS in Playing XI.`
      );
      return;
    }

    const defaultTag: TacticalTag =
      player.role === 'WK'
        ? 'Finisher'
        : player.role === 'BAT'
          ? xiEntries.length < 2
            ? 'Opener'
            : 'Anchor'
          : player.role === 'AR'
            ? 'All-Round Pivot'
            : 'Death Bowler';

    setXiEntries([
      ...xiEntries,
      {
        playerId: player.playerKey,
        battingOrder: xiEntries.length + 1,
        isCaptain: xiEntries.length === 0,
        isViceCaptain: xiEntries.length === 1,
        isWicketKeeper: player.role === 'WK' && !xiEntries.some((x) => x.isWicketKeeper),
        tacticalTag: defaultTag,
      },
    ]);
  };

  const moveOrder = (idx: number, dir: -1 | 1) => {
    if (myParticipant?.xiConfirmed) return;
    const swapIdx = idx + dir;
    if (swapIdx < 0 || swapIdx >= xiEntries.length) return;
    const copy = [...xiEntries];
    const tmp = copy[idx];
    copy[idx] = copy[swapIdx];
    copy[swapIdx] = tmp;
    setXiEntries(copy.map((item, i) => ({ ...item, battingOrder: i + 1 })));
  };

  const setRoleBadge = (playerId: string, badge: 'C' | 'VC' | 'WK') => {
    if (myParticipant?.xiConfirmed) return;
    setXiEntries((prev) =>
      prev.map((item) => {
        if (badge === 'C') {
          return {
            ...item,
            isCaptain: item.playerId === playerId,
            isViceCaptain: item.playerId === playerId ? false : item.isViceCaptain,
          };
        }
        if (badge === 'VC') {
          return {
            ...item,
            isViceCaptain: item.playerId === playerId,
            isCaptain: item.playerId === playerId ? false : item.isCaptain,
          };
        }
        return {
          ...item,
          isWicketKeeper: item.playerId === playerId,
        };
      })
    );
  };

  const setTag = (playerId: string, tag: TacticalTag) => {
    if (myParticipant?.xiConfirmed) return;
    setXiEntries((prev) =>
      prev.map((item) => (item.playerId === playerId ? { ...item, tacticalTag: tag } : item))
    );
  };

  const handleHostChangeXiOs = async (newOsLimit: number) => {
    if (!isHost) return;
    setUpdatingOs(true);
    setErrorMsg(null);
    try {
      await updateRoomSettings(room, participants, { playingXiMaxOs: newOsLimit });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update XI overseas limit');
    } finally {
      setUpdatingOs(false);
    }
  };

  const handleConfirmXI = async () => {
    if (!myParticipant) return;
    if (xiEntries.length !== targetXiCount) {
      setErrorMsg(`Please select exactly ${targetXiCount} players before confirming.`);
      return;
    }
    if (selectedOsCount > room.playingXiMaxOs) {
      setErrorMsg(`You have ${selectedOsCount} overseas players; max allowed is ${room.playingXiMaxOs}.`);
      return;
    }
    if (!hasCaptain) {
      setErrorMsg('Assign a Captain (C) to your Playing XI.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      await submitPlayingXi(room, myParticipant.teamCode, xiEntries, myPlayers);
      soundEngine.playConfirm();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to submit Playing XI');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartAIEvaluation = async () => {
    if (!isHost || !allConfirmed) return;
    setEvaluating(true);
    setErrorMsg(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('Please sign in again to run AI evaluation.');

      const res = await fetch('/api/ai/evaluate-teams', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ roomId: room.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI evaluation failed');
      soundEngine.playSold();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to run AI evaluation');
    } finally {
      setEvaluating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-[#111622] border border-white/10 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div>
          <div className="flex items-center gap-2 text-xs text-[#F5B82E] font-semibold">
            <Shield className="w-4 h-4" />
            <span>Playing XI Selection Phase</span>
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1">
            Build Your Championship Playing XI
          </h2>
          <p className="text-xs text-[#8E9BB0] mt-1">
            Select up to 11 players, arrange batting order, assign (C) / (VC) / (WK) &amp; tactical tags. Max{' '}
            <span className="text-white font-semibold">{room.playingXiMaxOs} Overseas</span> allowed in XI.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {isHost ? (
            <>
              <div className="rounded-xl bg-[#0C1019] border border-white/10 px-3 py-2 flex items-center gap-2">
                <span className="text-[11px] text-[#8E9BB0] whitespace-nowrap">Max OS in XI:</span>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((cap) => (
                    <button
                      key={cap}
                      type="button"
                      disabled={updatingOs}
                      onClick={() => handleHostChangeXiOs(cap)}
                      className={`w-7 h-7 rounded-md font-mono-tabular text-xs font-bold transition-colors ${
                        room.playingXiMaxOs === cap
                          ? 'bg-[#F5B82E] text-[#080B11]'
                          : 'bg-[#181F30] text-[#8E9BB0] hover:text-white'
                      }`}
                    >
                      {cap}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                disabled={!allConfirmed || evaluating}
                onClick={handleStartAIEvaluation}
                className="h-11 px-5 rounded-xl bg-emerald-500 text-[#080B11] font-bold text-xs flex items-center gap-2 hover:bg-emerald-400 disabled:opacity-40 transition-all whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4" />
                {evaluating
                  ? 'AI Judging Squads...'
                  : allConfirmed
                    ? 'Start AI Evaluation & Rank Teams'
                    : 'Waiting for All Owners...'}
              </button>
            </>
          ) : (
            <div className="rounded-xl bg-[#181F30] border border-white/10 px-4 py-2.5 text-xs text-[#9AA6BA]">
              {allConfirmed
                ? 'All teams confirmed! Waiting for Host to start AI ranking.'
                : `Confirmed ${activeTeams.filter((t) => t.xiConfirmed).length}/${activeTeams.length} franchises`}
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 gap-2">
        {activeTeams.map((team) => (
          <div
            key={team.id}
            className={`rounded-xl px-3 py-2.5 border flex items-center justify-between gap-2 ${
              team.xiConfirmed
                ? 'bg-emerald-500/10 border-emerald-500/35'
                : 'bg-[#111622] border-white/8'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <FranchiseBadge teamCode={team.teamCode} size="xs" />
              <span className="text-xs font-semibold text-white truncate">{team.teamCode}</span>
            </div>
            {team.xiConfirmed ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            )}
          </div>
        ))}
      </div>

      {errorMsg && (
        <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-3 text-xs text-red-200">
          {errorMsg}
        </div>
      )}

      {!myParticipant ? (
        <div className="rounded-2xl bg-[#111622] border border-white/10 p-8 text-center text-sm text-[#8E9BB0]">
          You are spectating this room. Owners are finalizing their Playing XIs.
        </div>
      ) : myPlayers.length === 0 ? (
        <div className="rounded-2xl bg-[#111622] border border-white/10 p-8 text-center text-sm text-[#8E9BB0]">
          Your franchise did not buy any players in the auction.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 rounded-2xl bg-[#111622] border border-white/10 overflow-hidden">
            <div className="px-5 py-4 border-b border-white/8 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Your Bought Squad ({myPlayers.length})
                </h3>
                <p className="text-[11px] text-[#8E9BB0]">
                  Tap players to add/remove from your Playing XI
                </p>
              </div>
              <button
                type="button"
                disabled={myParticipant.xiConfirmed}
                onClick={() => {
                  setErrorMsg(null);
                  setXiEntries(buildOptimalPlayingXI(myPlayers, room.playingXiMaxOs));
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#181F30] border border-white/10 text-xs font-medium text-[#F5B82E] hover:border-[#F5B82E]/40 disabled:opacity-40 whitespace-nowrap"
              >
                <Wand2 className="w-3.5 h-3.5" />
                Auto-Pick
              </button>
            </div>

            <div className="max-h-[560px] overflow-y-auto divide-y divide-white/6">
              {myPlayers.map((pl) => {
                const isSelected = selectedIds.has(pl.playerKey);
                const osBlocked =
                  !isSelected && pl.isOverseas && selectedOsCount >= room.playingXiMaxOs;
                return (
                  <button
                    key={pl.id}
                    type="button"
                    disabled={myParticipant.xiConfirmed || osBlocked}
                    onClick={() => togglePlayer(pl)}
                    className={`w-full text-left px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
                      isSelected
                        ? 'bg-[#F5B82E]/10'
                        : osBlocked
                          ? 'opacity-45 cursor-not-allowed'
                          : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-white truncate">{pl.name}</span>
                        {pl.isOverseas && (
                          <Globe className="w-3.5 h-3.5 text-sky-400 shrink-0" aria-label="Overseas" />
                        )}
                      </div>
                      <div className="text-[11px] text-[#8E9BB0] flex items-center gap-1.5 mt-0.5">
                        <span className="text-[#F5B82E] font-semibold">{pl.role}</span>
                        <span>·</span>
                        <span className="font-mono-tabular">RTG {pl.stats?.rating ?? 78}</span>
                        <span>·</span>
                        <span className="font-mono-tabular">
                          {pl.role === 'BOWL'
                            ? `${pl.stats?.wickets ?? 0}W · Econ ${pl.stats?.economy ?? 0}`
                            : `${pl.stats?.runs ?? 0}R · SR ${pl.stats?.strikeRate ?? 0}`}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono-tabular text-xs text-emerald-400">
                        {formatLakhs(pl.soldPriceLakhs ?? pl.basePriceLakhs)}
                      </span>
                      <span
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold ${
                          isSelected
                            ? 'bg-[#F5B82E] text-[#080B11]'
                            : osBlocked
                              ? 'bg-red-500/20 text-red-300'
                              : 'bg-white/10 text-white'
                        }`}
                      >
                        {isSelected ? 'IN XI' : osBlocked ? 'OS CAP' : '+ ADD'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-7 rounded-2xl bg-[#111622] border border-white/10 overflow-hidden">
            <div className="px-5 py-4 border-b border-white/8 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <FranchiseBadge teamCode={myParticipant.teamCode} size="sm" />
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    {FRANCHISE_MAP[myParticipant.teamCode].name} — Playing XI
                  </h3>
                  <div className="text-[11px] text-[#8E9BB0] flex items-center gap-2 font-mono-tabular">
                    <span className={xiEntries.length === targetXiCount ? 'text-emerald-400' : 'text-amber-400'}>
                      Selected: {xiEntries.length}/{targetXiCount}
                    </span>
                    <span>·</span>
                    <span className={selectedOsCount > room.playingXiMaxOs ? 'text-red-400' : 'text-sky-400'}>
                      Overseas: {selectedOsCount}/{room.playingXiMaxOs}
                    </span>
                  </div>
                </div>
              </div>

              {myParticipant.xiConfirmed ? (
                <div className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-xs font-semibold text-emerald-300">
                  <CheckCircle2 className="w-4 h-4" />
                  Confirmed &amp; Locked
                </div>
              ) : (
                <button
                  type="button"
                  disabled={submitting || xiEntries.length !== targetXiCount || !hasCaptain}
                  onClick={handleConfirmXI}
                  className="h-10 px-4 rounded-xl bg-[#F5B82E] text-[#080B11] text-xs font-bold flex items-center gap-2 hover:bg-[#f7c54f] disabled:opacity-40 transition-colors whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  {submitting ? 'Confirming...' : 'Confirm Playing XI'}
                </button>
              )}
            </div>

            <div className="divide-y divide-white/6">
              {xiEntries.length === 0 ? (
                <div className="py-12 text-center text-xs text-[#8E9BB0]">
                  Select players from your bought squad on the left to construct your Playing XI.
                </div>
              ) : (
                xiEntries.map((entry, idx) => {
                  const pl = playerMap.get(entry.playerId);
                  if (!pl) return null;
                  return (
                    <div
                      key={entry.playerId}
                      className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-6 h-6 rounded-md bg-[#181F30] border border-white/10 font-mono-tabular text-xs font-bold text-[#F5B82E] flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-semibold text-white truncate">{pl.name}</span>
                            {pl.isOverseas && <Globe className="w-3.5 h-3.5 text-sky-400 shrink-0" />}
                            {entry.isCaptain && (
                              <span className="text-[10px] font-bold text-[#F5B82E] flex items-center gap-0.5">
                                <Crown className="w-3 h-3" />C
                              </span>
                            )}
                            {entry.isViceCaptain && (
                              <span className="text-[10px] font-bold text-sky-400">VC</span>
                            )}
                            {entry.isWicketKeeper && (
                              <span className="text-[10px] font-bold text-emerald-400">WK</span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#8E9BB0]">
                            {pl.role} · {pl.stats?.specialty ?? pl.country}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={myParticipant.xiConfirmed}
                          onClick={() => setRoleBadge(pl.playerKey, 'C')}
                          className={`px-2 py-1 rounded text-[11px] font-bold transition-colors ${
                            entry.isCaptain
                              ? 'bg-[#F5B82E] text-[#080B11]'
                              : 'bg-[#181F30] text-[#8E9BB0] hover:text-white'
                          }`}
                          title="Assign Captain"
                        >
                          C
                        </button>
                        <button
                          type="button"
                          disabled={myParticipant.xiConfirmed}
                          onClick={() => setRoleBadge(pl.playerKey, 'VC')}
                          className={`px-2 py-1 rounded text-[11px] font-bold transition-colors ${
                            entry.isViceCaptain
                              ? 'bg-sky-400 text-[#080B11]'
                              : 'bg-[#181F30] text-[#8E9BB0] hover:text-white'
                          }`}
                          title="Assign Vice-Captain"
                        >
                          VC
                        </button>
                        <button
                          type="button"
                          disabled={myParticipant.xiConfirmed}
                          onClick={() => setRoleBadge(pl.playerKey, 'WK')}
                          className={`px-2 py-1 rounded text-[11px] font-bold transition-colors ${
                            entry.isWicketKeeper
                              ? 'bg-emerald-400 text-[#080B11]'
                              : 'bg-[#181F30] text-[#8E9BB0] hover:text-white'
                          }`}
                          title="Assign Wicket-Keeper"
                        >
                          WK
                        </button>

                        <select
                          disabled={myParticipant.xiConfirmed}
                          value={entry.tacticalTag}
                          onChange={(e) => setTag(pl.playerKey, e.target.value as TacticalTag)}
                          className="h-7 px-2 rounded bg-[#080B11] border border-white/12 text-[11px] text-white focus:outline-none focus:border-[#F5B82E]"
                        >
                          {TACTICAL_TAGS.map((tag) => (
                            <option key={tag} value={tag}>
                              {tag}
                            </option>
                          ))}
                        </select>

                        {!myParticipant.xiConfirmed && (
                          <div className="flex items-center gap-0.5 ml-1">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveOrder(idx, -1)}
                              className="w-7 h-7 flex items-center justify-center rounded bg-[#181F30] text-[#8E9BB0] hover:text-white disabled:opacity-30"
                              aria-label="Move up"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === xiEntries.length - 1}
                              onClick={() => moveOrder(idx, 1)}
                              className="w-7 h-7 flex items-center justify-center rounded bg-[#181F30] text-[#8E9BB0] hover:text-white disabled:opacity-30"
                              aria-label="Move down"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {!hasViceCaptain && xiEntries.length >= 2 && !myParticipant.xiConfirmed && (
              <div className="px-4 py-2.5 bg-amber-500/10 border-t border-amber-500/20 text-[11px] text-amber-300">
                Tip: Assign a Vice-Captain (VC) and Wicket-Keeper (WK) for stronger AI evaluation synergy.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
