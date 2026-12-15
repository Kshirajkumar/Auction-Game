import { useState } from 'react';
import { motion } from 'motion/react';
import {
  Award,
  ChevronDown,
  ChevronUp,
  Crown,
  Globe,
  Home,
  RotateCcw,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { FRANCHISE_MAP, getSeatInfo } from '../data/iplData';
import { createRematchRoom, saveRoomRef } from '../lib/auctionActions';
import { AuctionRoom, RoomParticipant, RoomPlayer, TeamCode } from '../types/auction';
import { FranchiseBadge } from './FranchiseBadge';

interface AIEvaluationBoardProps {
  room: AuctionRoom;
  participants: RoomParticipant[];
  players: RoomPlayer[];
  myParticipant: RoomParticipant | undefined;
  isHost: boolean;
  onEnterRoom: (code: string, teamCode: TeamCode, restoredUid?: string) => void;
  onLeaveRoom: () => void;
}

export function AIEvaluationBoard({
  room,
  participants,
  players,
  myParticipant,
  isHost,
  onEnterRoom,
  onLeaveRoom,
}: AIEvaluationBoardProps) {
  const [expandedTeam, setExpandedTeam] = useState<string | null>(null);
  const [creatingRematch, setCreatingRematch] = useState(false);
  const [rematchError, setRematchError] = useState<string | null>(null);

  const playerMap = new Map(players.map((p) => [p.playerKey, p]));
  const participantByTeam = new Map(participants.map((p) => [p.teamCode, p]));

  const handleHostRematch = async () => {
    if (!isHost || creatingRematch) return;
    setCreatingRematch(true);
    setRematchError(null);
    try {
      const hostTeam = myParticipant?.teamCode ?? 'MI';
      const hostName = myParticipant?.displayName ?? room.hostName;
      const created = await createRematchRoom(room, hostName, hostTeam);
      saveRoomRef({
        code: created.code,
        teamCode: created.teamCode,
        mode: room.mode,
        displayName: hostName,
        playerId: created.playerUid,
        lastVisitedAt: new Date().toISOString(),
      });
      onEnterRoom(created.code, created.teamCode, created.playerUid);
    } catch (err) {
      setRematchError(err instanceof Error ? err.message : 'Unable to start rematch room');
    } finally {
      setCreatingRematch(false);
    }
  };

  const isMovies = room.mode === 'movies';

  if (room.status === 'evaluating') {
    return (
      <div className="rounded-2xl bg-[#111622] border border-white/10 p-8 sm:p-12 text-center space-y-4">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-[#F5B82E]/15 border border-[#F5B82E]/35 flex items-center justify-center text-[#F5B82E]">
          <Sparkles className="w-7 h-7 animate-pulse" />
        </div>
        <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
          {isMovies ? 'AI Box Office & Critics Panel Judging Best 11...' : 'AI Analytics Panel Judging Playing XIs...'}
        </h2>
        <p className="text-xs sm:text-sm text-[#8E9BB0] max-w-md mx-auto">
          {isMovies
            ? 'Evaluating worldwide box office firepower, IMDb & critics acclaim, genre & Pan-India/Marvel balance, and Headliner strength across all studios.'
            : 'Evaluating batting depth, powerplay & death bowling, spin options, captaincy, and career stats across all franchises.'}
        </p>
      </div>
    );
  }

  const evalData = room.aiEvaluation;
  if (!evalData || !Array.isArray(evalData.rankings) || evalData.rankings.length === 0) {
    return (
      <div className="rounded-2xl bg-[#111622] border border-white/10 p-8 sm:p-10 text-center space-y-4">
        <h2 className="font-display text-2xl font-bold text-white">Auction Completed</h2>
        <p className="text-xs text-[#8E9BB0]">Evaluation results are unavailable.</p>
        <button
          type="button"
          onClick={onLeaveRoom}
          className="px-5 py-2.5 rounded-xl bg-[#F5B82E] text-[#080B11] font-semibold text-xs"
        >
          Back to Home
        </button>
      </div>
    );
  }

  const champion = evalData.rankings[0];
  const champTeamCode = champion.teamCode as TeamCode;

  return (
    <div className="space-y-5 sm:space-y-6">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-2xl bg-[#111622] border border-[#F5B82E]/40 p-4 sm:p-6 lg:p-8 shadow-2xl"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 lg:gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-bold text-[#F5B82E]">
              <Trophy className="w-4 h-4 shrink-0" />
              <span>
                {isMovies
                  ? 'AI Box Office & Critics Verdict · Rank #1 Best 11 Movie Lineup'
                  : 'AI Championship Verdict · Rank #1 Best Playing XI'}
              </span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-extrabold text-white text-balance">
              {evalData.tournamentHeadline}
            </h2>
            <p className="text-xs sm:text-sm text-[#9AA6BA] max-w-2xl leading-relaxed">
              {evalData.overallAnalysis}
            </p>
          </div>

          <div className="rounded-2xl bg-[#181F30] border border-[#F5B82E]/35 p-4 sm:p-5 w-full lg:w-auto lg:min-w-[270px] shrink-0">
            <div className="flex items-center gap-3">
              {FRANCHISE_MAP[champTeamCode] && (
                <FranchiseBadge teamCode={champTeamCode} mode={room.mode} size="lg" />
              )}
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#F5B82E]">#1 Champion</div>
                <div className="font-display text-xl sm:text-2xl font-bold text-white truncate">
                  {FRANCHISE_MAP[champTeamCode]
                    ? getSeatInfo(champTeamCode, room.mode).label
                    : champion.teamCode}
                </div>
                <div className="text-xs text-[#8E9BB0] truncate">Owner: {champion.ownerName}</div>
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-white/8 flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] text-[#8E9BB0]">Overall AI Score</div>
                <div className="font-mono-tabular text-2xl font-bold text-emerald-400">
                  {champion.overallScore}/100
                </div>
              </div>
              <div className="text-right min-w-0">
                <div className="text-[11px] text-[#8E9BB0]">{isMovies ? 'Blockbuster Pick' : 'MVP Pick'}</div>
                <div className="text-xs font-semibold text-white break-words">{champion.mvpPlayer}</div>
              </div>
            </div>
          </div>
        </div>
      </motion.div>

      {rematchError && (
        <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-3 text-xs text-red-200">
          {rematchError}
        </div>
      )}

      <div className="space-y-3">
        {evalData.rankings.map((entry) => {
          const tCode = entry.teamCode as TeamCode;
          const part = participantByTeam.get(tCode);
          const isExpanded = expandedTeam === entry.teamCode;
          const xiList = Array.isArray(part?.playingXi)
            ? [...part.playingXi].sort((a, b) => a.battingOrder - b.battingOrder)
            : [];

          return (
            <div
              key={entry.teamCode}
              className={`rounded-2xl bg-[#111622] border transition-colors overflow-hidden ${
                entry.rank === 1 ? 'border-[#F5B82E]/40' : 'border-white/8'
              }`}
            >
              <div className="p-4 sm:p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
                  <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                    <div
                      className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl font-mono-tabular text-base sm:text-lg font-extrabold flex items-center justify-center shrink-0 ${
                        entry.rank === 1
                          ? 'bg-[#F5B82E] text-[#080B11]'
                          : entry.rank === 2
                            ? 'bg-slate-300 text-[#080B11]'
                            : entry.rank === 3
                              ? 'bg-amber-700 text-white'
                              : 'bg-[#181F30] text-[#8E9BB0]'
                      }`}
                    >
                      #{entry.rank}
                    </div>

                    {FRANCHISE_MAP[tCode] && <FranchiseBadge teamCode={tCode} mode={room.mode} size="md" />}

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <h3 className="text-sm sm:text-base font-bold text-white truncate">
                          {FRANCHISE_MAP[tCode]
                            ? getSeatInfo(tCode, room.mode).label
                            : entry.teamCode}
                        </h3>
                        <span className="text-xs text-[#F5B82E] font-medium">{entry.verdictTitle}</span>
                      </div>
                      <div className="text-xs text-[#8E9BB0] flex flex-wrap items-center gap-1.5">
                        <span>{entry.ownerName}</span>
                        <span>·</span>
                        <span>MVP: {entry.mvpPlayer}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4 pt-1 sm:pt-0">
                    <div className="text-left sm:text-right">
                      <div className="font-mono-tabular text-xl sm:text-2xl font-bold text-emerald-400">
                        {entry.overallScore}
                        <span className="text-xs text-[#8E9BB0] font-normal">/100</span>
                      </div>
                    </div>

                      <button
                      type="button"
                      onClick={() => setExpandedTeam(isExpanded ? null : entry.teamCode)}
                      className="px-3 py-2 rounded-lg bg-[#181F30] border border-white/10 text-xs font-medium text-white flex items-center gap-1.5 hover:border-white/25 whitespace-nowrap"
                    >
                      <span>{isMovies ? 'View Best 11' : 'View XI'}</span>
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <p className="text-xs text-[#9AA6BA] leading-relaxed">{entry.verdictSummary}</p>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 pt-1">
                  {[
                    { label: isMovies ? 'Box Office' : 'Batting', val: entry.battingScore },
                    { label: isMovies ? 'Critics Appeal' : 'Bowling', val: entry.bowlingScore },
                    { label: isMovies ? 'Genre Balance' : 'Balance', val: entry.balanceScore },
                    { label: isMovies ? 'Star Power' : 'Leadership', val: entry.leadershipScore },
                  ].map((metric) => (
                    <div key={metric.label} className="rounded-xl bg-[#0C1019] border border-white/6 p-2.5 sm:p-3">
                      <div className="flex items-center justify-between text-[11px] mb-1.5">
                        <span className="text-[#8E9BB0]">{metric.label}</span>
                        <span className="font-mono-tabular font-bold text-white">{metric.val}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-[#F5B82E] rounded-full"
                          style={{ width: `${Math.min(100, Math.max(0, metric.val))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 text-xs">
                  <div className="rounded-xl bg-emerald-500/5 border border-emerald-500/20 p-3">
                    <div className="font-semibold text-emerald-400 mb-1 flex items-center gap-1.5">
                      <Award className="w-3.5 h-3.5" />
                      Key Strengths
                    </div>
                    <ul className="space-y-1 text-[#9AA6BA]">
                      {(entry.strengths ?? []).map((s, i) => (
                        <li key={i}>· {s}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-xl bg-amber-500/5 border border-amber-500/20 p-3">
                    <div className="font-semibold text-amber-400 mb-1">Watchouts / Gaps</div>
                    <ul className="space-y-1 text-[#9AA6BA]">
                      {(entry.weaknesses ?? []).map((w, i) => (
                        <li key={i}>· {w}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>

              {isExpanded && (
                <div className="border-t border-white/8 bg-[#0C1019] p-4">
                  <div className="text-xs font-semibold text-[#8E9BB0] mb-3">
                    {isMovies
                      ? `Submitted Best 11 Movie Lineup (${xiList.length} films)`
                      : `Submitted Playing XI (${xiList.length} players)`}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {xiList.map((item) => {
                      const pl = playerMap.get(item.playerId);
                      if (!pl) return null;
                      return (
                        <div
                          key={item.playerId}
                          className="rounded-xl bg-[#111622] border border-white/8 px-3 py-2 flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono-tabular text-[11px] text-[#F5B82E] font-bold shrink-0">
                              #{item.battingOrder}
                            </span>
                            <span className="text-xs font-semibold text-white break-words leading-snug">{pl.name}</span>
                            {pl.isOverseas && <Globe className="w-3 h-3 text-sky-400 shrink-0" />}
                            {item.isCaptain && <Crown className="w-3 h-3 text-[#F5B82E] shrink-0" />}
                          </div>
                          <span className="text-[10px] text-[#8E9BB0] shrink-0">{item.tacticalTag}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2 safe-bottom-pad">
        {isHost && (
          <button
            type="button"
            disabled={creatingRematch}
            onClick={handleHostRematch}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-emerald-500 text-[#080B11] font-bold text-sm hover:bg-emerald-400 disabled:opacity-50"
          >
            <RotateCcw className="w-4 h-4" />
            {creatingRematch ? 'Creating Rematch Room...' : 'Start Fresh Rematch Room'}
          </button>
        )}

        <button
          type="button"
          onClick={onLeaveRoom}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#F5B82E] text-[#080B11] font-semibold text-sm hover:bg-[#f7c54f]"
        >
          <Home className="w-4 h-4" />
          Return to Lobby
        </button>
      </div>
    </div>
  );
}
