import { useEffect, useMemo, useState } from 'react';
import { Check, Globe, ListStart, Search, X } from 'lucide-react';
import { getRoleShortLabel, getSeatInfo } from '../data/iplData';
import { formatLakhs } from '../lib/auctionActions';
import { PlayerRole, RoomMode, RoomPlayer } from '../types/auction';
import { FranchiseBadge } from './FranchiseBadge';

interface PlayerPoolDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  players: RoomPlayer[];
  mode?: RoomMode;
  isHost?: boolean;
  nextLotId?: string | null;
  currentLotId?: string | null;
  onQueueNext?: (player: RoomPlayer | null) => Promise<void> | void;
  initialStatusFilter?: 'upcoming' | 'sold' | 'unsold' | 'retained';
}

export function PlayerPoolDrawer({
  isOpen,
  onClose,
  players,
  mode = 'mega',
  isHost = false,
  nextLotId = null,
  currentLotId = null,
  onQueueNext,
  initialStatusFilter,
}: PlayerPoolDrawerProps) {
  const [statusFilter, setStatusFilter] = useState<'upcoming' | 'sold' | 'unsold' | 'retained'>(
    initialStatusFilter ?? 'upcoming'
  );
  const [roleFilter, setRoleFilter] = useState<'ALL' | PlayerRole>('ALL');
  const [search, setSearch] = useState('');
  const [queuingId, setQueuingId] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && initialStatusFilter) {
      setStatusFilter(initialStatusFilter);
    }
  }, [isOpen, initialStatusFilter]);

  const isMovies = mode === 'movies';

  const queuedPlayer = useMemo(
    () => (nextLotId ? players.find((p) => p.playerKey === nextLotId) ?? null : null),
    [players, nextLotId]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return players
      .filter((p) => p.status === statusFilter)
      .filter((p) => (roleFilter === 'ALL' ? true : p.role === roleFilter))
      .filter((p) =>
        !q
          ? true
          : p.name.toLowerCase().includes(q) ||
            p.setName.toLowerCase().includes(q) ||
            (p.stats?.bowlingStyle ?? '').toLowerCase().includes(q) ||
            (p.stats?.battingStyle ?? '').toLowerCase().includes(q)
      )
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [players, statusFilter, roleFilter, search]);

  if (!isOpen) return null;

  const counts = {
    upcoming: players.filter((p) => p.status === 'upcoming').length,
    sold: players.filter((p) => p.status === 'sold').length,
    unsold: players.filter((p) => p.status === 'unsold').length,
    retained: players.filter((p) => p.status === 'retained').length,
  };

  const handleQueue = async (pl: RoomPlayer | null) => {
    if (!onQueueNext || queuingId) return;
    setQueuingId(pl ? pl.playerKey : 'clear');
    try {
      await onQueueNext(pl);
    } finally {
      setQueuingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm sm:p-4">
      <div className="w-full sm:max-w-2xl max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#111622] border border-white/10 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/8">
          <div>
            <h3 className="text-base font-semibold text-white">
              {isMovies ? 'Movie Catalog & Slate Pool' : 'Auction Player Pool'}
            </h3>
            <p className="text-xs text-[#8E9BB0]">
              {isHost
                ? isMovies
                  ? 'Browse all films or pick any upcoming title to come Up Next'
                  : 'Browse all players or pick any upcoming star to come Up Next'
                : isMovies
                  ? 'Browse upcoming movies, sold acquisitions, and unsold titles'
                  : 'Browse upcoming lots, sold signings, and unsold players'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#8E9BB0] hover:text-white hover:bg-white/5"
            aria-label={isMovies ? 'Close movie pool' : 'Close player pool'}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {queuedPlayer && (
          <div className="px-5 py-2.5 bg-[#F5B82E]/10 border-b border-[#F5B82E]/25 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <ListStart className="w-4 h-4 text-[#F5B82E] shrink-0" />
              <div className="text-xs text-white break-words">
                <span className="text-[#F5B82E] font-semibold">Up Next: </span>
                <span className="font-semibold">{queuedPlayer.name}</span>
              </div>
            </div>
            {isHost && onQueueNext && (
              <button
                type="button"
                disabled={queuingId !== null}
                onClick={() => handleQueue(null)}
                className="px-2.5 py-1 rounded-md bg-[#181F30] border border-white/15 text-[11px] font-medium text-[#9AA6BA] hover:text-white shrink-0 whitespace-nowrap"
              >
                Clear
              </button>
            )}
          </div>
        )}

        <div className="p-4 border-b border-white/8 space-y-3 bg-[#0C1019]">
          <div className="grid grid-cols-4 gap-1 bg-[#181F30] p-1 rounded-xl">
            {(['upcoming', 'sold', 'unsold', 'retained'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`py-2 px-1.5 rounded-lg text-[11px] sm:text-xs font-semibold capitalize transition-colors whitespace-nowrap ${
                  statusFilter === tab ? 'bg-[#F5B82E] text-[#080B11]' : 'text-[#8E9BB0] hover:text-white'
                }`}
              >
                {tab} ({counts[tab]})
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#5B677D] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={isMovies ? 'Search movie, industry, or era...' : 'Search player or set...'}
                className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#080B11] border border-white/10 text-xs text-white placeholder-[#5B677D] focus:outline-none focus:border-[#F5B82E]"
              />
            </div>

            <div className="flex items-center gap-1 bg-[#181F30] p-1 rounded-xl overflow-x-auto">
              {(['ALL', 'WK', 'BAT', 'AR', 'BOWL'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRoleFilter(r)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    roleFilter === r ? 'bg-white text-[#080B11]' : 'text-[#8E9BB0] hover:text-white'
                  }`}
                >
                  {r === 'ALL' ? 'ALL' : getRoleShortLabel(mode, r)}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-white/6">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#8E9BB0]">
              {isMovies ? 'No movies match this filter.' : 'No players match this filter.'}
            </div>
          ) : (
            filtered.map((pl) => {
              const isQueued = nextLotId === pl.playerKey;
              const soldSeat = pl.soldToTeam ? getSeatInfo(pl.soldToTeam, mode) : null;
              const canQueue = isHost && statusFilter === 'upcoming' && pl.playerKey !== currentLotId && Boolean(onQueueNext);

              return (
                <div key={pl.id} className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start gap-2">
                      <span className="text-sm font-semibold text-white break-words leading-snug">
                        {pl.name}
                      </span>
                      {pl.isOverseas && (
                        <Globe
                          className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5"
                          aria-label={isMovies ? 'International / Marvel' : 'Overseas'}
                        />
                      )}
                    </div>
                    <div className="text-[11px] text-[#8E9BB0] flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-0.5">
                      <span className="text-[#F5B82E] font-medium">{getRoleShortLabel(mode, pl.role)}</span>
                      <span>·</span>
                      <span>{isMovies ? pl.stats?.bowlingStyle || pl.country : pl.country}</span>
                      <span>·</span>
                      <span>{pl.setName}</span>
                      <span>·</span>
                      <span className="font-mono-tabular">
                        {isMovies ? `IMDb ${pl.stats?.strikeRate ?? 7.5}` : `RTG ${pl.stats?.rating ?? 80}`}
                      </span>
                    </div>
                  </div>

                  <div className="text-right shrink-0 flex items-center gap-2.5">
                    {pl.soldToTeam && <FranchiseBadge teamCode={pl.soldToTeam} mode={mode} size="xs" />}
                    <div>
                      <div className="font-mono-tabular text-xs font-bold text-emerald-400">
                        ₹{formatLakhs(pl.soldPriceLakhs ?? pl.basePriceLakhs)}
                      </div>
                      <div className="text-[10px] text-[#8E9BB0]">
                        {soldSeat ? `${pl.status.toUpperCase()} · ${soldSeat.shortBadge}` : 'BASE'}
                      </div>
                    </div>

                    {canQueue && (
                      <button
                        type="button"
                        disabled={queuingId !== null}
                        onClick={() => handleQueue(isQueued ? null : pl)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1 ${
                          isQueued
                            ? 'bg-[#F5B82E] text-[#080B11]'
                            : 'bg-[#181F30] border border-white/12 text-white hover:border-[#F5B82E]/50'
                        }`}
                      >
                        {isQueued ? (
                          <>
                            <Check className="w-3 h-3" />
                            Up Next
                          </>
                        ) : queuingId === pl.playerKey ? (
                          'Setting...'
                        ) : (
                          'Queue Next'
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
