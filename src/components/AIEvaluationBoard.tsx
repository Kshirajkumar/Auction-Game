import { useState } from 'react';
import { motion } from 'motion/react';
import { Award, ChevronDown, ChevronUp, Crown, Globe, Home, Sparkles, Trophy } from 'lucide-react';
import { FRANCHISE_MAP } from '../data/iplData';
import { AuctionRoom, RoomParticipant, RoomPlayer, TeamCode } from '../types/auction';
import { FranchiseBadge } from './FranchiseBadge';

interface AIEvaluationBoardProps {
  room: AuctionRoom;
  participants: RoomParticipant[];
  players: RoomPlayer[];
  onLeaveRoom: () => void;
}

export function AIEvaluationBoard({
  room,
  participants,
  players,
  onLeaveRoom,
}: AIEvaluationBoardProps) {
  const [expandedTeam, setExpandedTeam] = useState<string | null>(null);
  const playerMap = new Map(players.map((p) => [p.playerKey, p]));
  const participantByTeam = new Map(participants.map((p) => [p.teamCode, p]));

  if (room.status === 'evaluating') {
    return (
      <div className="rounded-2xl bg-[#111622] border border-white/10 p-12 text-center space-y-4">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-[#F5B82E]/15 border border-[#F5B82E]/35 flex items-center justify-center text-[#F5B82E]">
          <Sparkles className="w-7 h-7 animate-pulse" />
        </div>
        <h2 className="font-display text-3xl font-bold text-white">
          AI Analytics Panel Judging Playing XIs...
        </h2>
        <p className="text-sm text-[#8E9BB0] max-w-md mx-auto">
          Evaluating batting depth, powerplay &amp; death bowling, spin options, captaincy, and career stats across all franchises.
        </p>
      </div>
    );
  }

  const evalData = room.aiEvaluation;
  if (!evalData || !Array.isArray(evalData.rankings) || evalData.rankings.length === 0) {
    return (
      <div className="rounded-2xl bg-[#111622] border border-white/10 p-10 text-center space-y-3">
        <h2 className="font-display text-2xl font-bold text-white">Auction Completed</h2>
        <p className="text-xs text-[#8E9BB0]">Evaluation results are unavailable.</p>
        <button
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
    <div className="space-y-6">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-2xl bg-[#111622] border border-[#F5B82E]/40 p-6 sm:p-8 shadow-2xl"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-bold text-[#F5B82E]">
              <Trophy className="w-4 h-4" />
              <span>AI Championship Verdict · Rank #1 Best Playing XI</span>
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-white text-balance">
              {evalData.tournamentHeadline}
            </h2>
            <p className="text-sm text-[#9AA6BA] max-w-2xl leading-relaxed">
              {evalData.overallAnalysis}
            </p>
          </div>

          <div className="rounded-2xl bg-[#181F30] border border-[#F5B82E]/35 p-5 min-w-[260px] shrink-0">
            <div className="flex items-center gap-3">
              {FRANCHISE_MAP[champTeamCode] && <FranchiseBadge teamCode={champTeamCode} size="lg" />}
              <div>
                <div className="text-xs font-semibold text-[#F5B82E]">#1 Champion</div>
                <div className="font-display text-2xl font-bold text-white">
                  {FRANCHISE_MAP[champTeamCode]?.name ?? champion.teamCode}
                </div>
                <div className="text-xs text-[#8E9BB0]">Owner: {champion.ownerName}</div>
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-white/8 flex items-center justify-between">
              <div>
                <div className="text-[11px] text-[#8E9BB0]">Overall AI Score</div>
                <div className="font-mono-tabular text-2xl font-bold text-emerald-400">
                  {champion.overallScore}/100
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-[#8E9BB0]">MVP Pick</div>
                <div className="text-xs font-semibold text-white">{champion.mvpPlayer}</div>
              </div>
            </div>
          </div>
        </div>
      </motion.div>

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
              <div className="p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div
                      className={`w-10 h-10 rounded-xl font-mono-tabular text-lg font-extrabold flex items-center justify-center shrink-0 ${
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

                    {FRANCHISE_MAP[tCode] && <FranchiseBadge teamCode={tCode} size="md" />}

                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-bold text-white">
                          {FRANCHISE_MAP[tCode]?.name ?? entry.teamCode}
                        </h3>
                        <span className="text-xs text-[#F5B82E] font-medium">{entry.verdictTitle}</span>
                      </div>
                      <div className="text-xs text-[#8E9BB0] flex items-center gap-2">
                        <span>{entry.ownerName}</span>
                        <span>·</span>
                        <span>MVP: {entry.mvpPlayer}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <div className="font-mono-tabular text-2xl font-bold text-emerald-400">
                        {entry.overallScore}
                        <span className="text-xs text-[#8E9BB0] font-normal">/100</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setExpandedTeam(isExpanded ? null : entry.teamCode)}
                      className="px-3 py-2 rounded-lg bg-[#181F30] border border-white/10 text-xs font-medium text-white flex items-center gap-1.5 hover:border-white/25 whitespace-nowrap"
                    >
                      <span>View XI</span>
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <p className="text-xs text-[#9AA6BA] leading-relaxed">{entry.verdictSummary}</p>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                  {[
                    { label: 'Batting', val: entry.battingScore },
                    { label: 'Bowling', val: entry.bowlingScore },
                    { label: 'Balance', val: entry.balanceScore },
                    { label: 'Leadership', val: entry.leadershipScore },
                  ].map((metric) => (
                    <div key={metric.label} className="rounded-xl bg-[#0C1019] border border-white/6 p-3">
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

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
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
                    Submitted Playing XI ({xiList.length} players)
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
                            <span className="font-mono-tabular text-[11px] text-[#F5B82E] font-bold">
                              #{item.battingOrder}
                            </span>
                            <span className="text-xs font-semibold text-white truncate">{pl.name}</span>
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

      <div className="flex justify-center pt-4">
        <button
          onClick={onLeaveRoom}
          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#F5B82E] text-[#080B11] font-semibold text-sm hover:bg-[#f7c54f]"
        >
          <Home className="w-4 h-4" />
          Return to Lobby &amp; Start New Auction
        </button>
      </div>
    </div>
  );
}
