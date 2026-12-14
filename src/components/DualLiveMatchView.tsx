import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Maximize2,
  RefreshCw,
  Tv,
  Star,
  Globe
} from 'lucide-react';
import {
  MatchState,
  getShortTeamName,
  getFootballDisplayTeamName
} from '../types';
import { CricfyTvLivePlayer } from './CricfyTvLivePlayer';
import { cn } from '@/lib/utils';

interface DualLiveMatchViewProps {
  matches: MatchState[];
  primaryMatchId: string;
  lang: 'bn' | 'en';
  favoriteTeams: string[];
  onSelectPrimaryMatch: (id: string) => void;
  onOpenSingleView: (id: string) => void;
  onUpdateMatchById: (id: string, updater: (prev: MatchState) => MatchState) => void;
  onFetchLiveMatch: (url?: string, isManual?: boolean, targetMatch?: { id: string; team1: string; team2: string; sport: 'cricket' | 'football' }) => void;
}

export const DualLiveMatchView: React.FC<DualLiveMatchViewProps> = ({
  matches,
  primaryMatchId,
  lang,
  favoriteTeams,
  onSelectPrimaryMatch,
  onOpenSingleView,
  onUpdateMatchById,
  onFetchLiveMatch
}) => {
  const [secondaryMatchId, setSecondaryMatchId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('score_dual_secondary_match_v1');
      if (saved && matches.some((m) => m.id === saved && saved !== primaryMatchId)) {
        return saved;
      }
    } catch {}
    const second = matches.find((m) => m.id !== primaryMatchId);
    return second?.id || matches[0]?.id || '';
  });

  const [tvOpenSlots, setTvOpenSlots] = useState<{ left: boolean; right: boolean }>({
    left: false,
    right: false
  });
  const [tickerVisibleSlots, setTickerVisibleSlots] = useState<{ left: boolean; right: boolean }>({
    left: false,
    right: false
  });

  const leftMatch = useMemo(
    () => matches.find((m) => m.id === primaryMatchId) || matches[0],
    [matches, primaryMatchId]
  );

  const rightMatch = useMemo(() => {
    const found = matches.find((m) => m.id === secondaryMatchId && m.id !== leftMatch?.id);
    if (found) return found;
    return matches.find((m) => m.id !== leftMatch?.id) || matches[0];
  }, [matches, secondaryMatchId, leftMatch?.id]);

  const handleChangeRight = (id: string) => {
    setSecondaryMatchId(id);
    try {
      localStorage.setItem('score_dual_secondary_match_v1', id);
    } catch {}
  };

  const handleSwapSides = () => {
    if (!leftMatch || !rightMatch || leftMatch.id === rightMatch.id) return;
    const prevLeft = leftMatch.id;
    const prevRight = rightMatch.id;
    onSelectPrimaryMatch(prevRight);
    handleChangeRight(prevLeft);
  };

  const favSet = useMemo(() => new Set(favoriteTeams.map((t) => t.trim().toLowerCase())), [favoriteTeams]);

  const renderPanel = (
    m: MatchState | undefined,
    slot: 'left' | 'right',
    onSelectMatchId: (id: string) => void
  ) => {
    if (!m) return null;
    const isFootball = m.sport === 'football';
    const bpo = m.format === '100' ? 5 : 6;
    const ovStr = `${Math.floor((m.balls || 0) / bpo)}.${(m.balls || 0) % bpo}`;
    const crr = (m.balls || 0) > 0 ? (((m.score || 0) / (m.balls || 1)) * bpo).toFixed(2) : '0.00';
    const t1 = isFootball ? getFootballDisplayTeamName(m.team1, 'Home') : (m.team1 || 'Team 1');
    const t2 = isFootball ? getFootballDisplayTeamName(m.team2, 'Away') : (m.team2 || 'Team 2');
    const s1 = getShortTeamName(t1, 'T1');
    const s2 = getShortTeamName(t2, 'T2');
    const isFav = favSet.has(t1.trim().toLowerCase()) || favSet.has(t2.trim().toLowerCase());
    const recentBalls = [...(m.liveRecentBalls || []).slice(-6)].reverse();
    const isTvOpen = tvOpenSlots[slot];
    const isTickerActive = isTvOpen && tickerVisibleSlots[slot];

    return (
      <div
        className={cn(
          'rounded-2xl border p-3 sm:p-4 flex flex-col gap-3 bg-slate-950/95 text-white',
          slot === 'left' ? 'border-emerald-500/40' : 'border-cyan-500/40'
        )}
      >
        {/* Selector + Actions Row */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            {isFav && <Star size={13} className="text-amber-400 fill-amber-400 shrink-0" />}
            <select
              value={m.id}
              onChange={(e) => onSelectMatchId(e.target.value)}
              className="w-full max-w-[230px] bg-slate-900 border border-slate-700/80 rounded-lg px-2 py-1.5 text-xs font-bold text-white outline-none focus:border-cyan-400 cursor-pointer truncate"
            >
              {matches.map((opt) => (
                <option key={`dual-${slot}-${opt.id}`} value={opt.id}>
                  {opt.sport === 'football' ? '⚽' : '🏏'} {opt.team1} vs {opt.team2}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() =>
                setTvOpenSlots((prev) => ({ ...prev, [slot]: !prev[slot] }))
              }
              className={cn(
                'px-2 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap',
                isTvOpen
                  ? 'bg-rose-600 border-rose-400 text-white'
                  : 'bg-slate-900 border-slate-700 text-rose-300 hover:bg-rose-500/15'
              )}
              title={lang === 'bn' ? 'Cricfy TV চালু/বন্ধ' : 'Toggle Cricfy TV'}
            >
              <Tv size={12} />
              <span>TV</span>
            </button>

            {m.liveMatchUrl && (
              <button
                type="button"
                onClick={() =>
                  onFetchLiveMatch(m.liveMatchUrl, true, {
                    id: m.id,
                    team1: m.team1,
                    team2: m.team2,
                    sport: m.sport || 'cricket'
                  })
                }
                className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-cyan-300 cursor-pointer"
                title={lang === 'bn' ? 'সিঙ্ক করুন' : 'Sync now'}
              >
                <RefreshCw size={12} />
              </button>
            )}

            <button
              type="button"
              onClick={() => onOpenSingleView(m.id)}
              className="px-2 py-1.5 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-500/40 text-emerald-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
              title={lang === 'bn' ? 'সিঙ্গেল ভিউতে খুলুন' : 'Open Single View'}
            >
              <Maximize2 size={11} />
              <span>{lang === 'bn' ? 'একক' : 'Focus'}</span>
            </button>
          </div>
        </div>

        {/* Scoreboard Summary (hidden while this pane's Broadcast Ticker displays it) */}
        {!isTickerActive && (isFootball ? (
          <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2 font-mono tabular-nums">
              <div className="text-sm font-bold text-white truncate flex-1">{t1}</div>
              <div className="px-3 py-1 rounded-lg bg-blue-600 text-white text-lg font-black shrink-0">
                {m.footballScore1 ?? 0} - {m.footballScore2 ?? 0}
              </div>
              <div className="text-sm font-bold text-white truncate flex-1 text-right">{t2}</div>
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span className="font-mono text-amber-300 font-bold">
                {m.footballMinute || m.footballPeriod || 'LIVE'}
              </span>
              <span className="truncate max-w-[200px]">{m.liveStatusText || ''}</span>
            </div>
          </div>
        ) : (
          <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 space-y-2">
            <div className="flex items-baseline justify-between gap-2 font-mono tabular-nums">
              <div className="min-w-0">
                <div className="text-xs font-sans font-bold text-slate-400 truncate">
                  {m.battingTeam || t1} <span className="text-slate-600">vs</span> {s2}
                </div>
                <div className="text-2xl font-black text-white mt-0.5">
                  {m.score}/{m.wickets}
                  <span className="text-sm font-bold text-cyan-300 ml-1.5">({ovStr})</span>
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-xs font-bold text-emerald-300">CRR {crr}</div>
                {m.target && m.target > 0 ? (
                  <div className="text-[11px] font-bold text-amber-300 mt-0.5">
                    TGT {m.target} · {lang === 'bn' ? 'প্রয়োজন' : 'Need'} {Math.max(0, m.target - (m.score || 0))}
                  </div>
                ) : m.firstInningsTotalScore || m.firstInningsScore ? (
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    1st Inn: {m.firstInningsTotalScore || m.firstInningsScore}
                  </div>
                ) : null}
              </div>
            </div>

            {m.liveStatusText && (
              <div className="text-[11px] text-cyan-200/90 font-medium truncate">
                {m.liveStatusText}
              </div>
            )}

            {recentBalls.length > 0 && (
              <div className="flex items-center gap-1.5 pt-1 border-t border-slate-800/80 overflow-x-auto no-scrollbar">
                <span className="text-[10px] text-slate-500 font-semibold shrink-0">
                  {lang === 'bn' ? 'শেষ বল:' : 'Recent:'}
                </span>
                {recentBalls.map((b, i) => {
                  const str = String(b || '').trim();
                  const up = str.toUpperCase();
                  const isW = up === 'W' || up.includes('OUT');
                  const is6 = up === '6';
                  const is4 = up === '4';
                  const isShort = str.length <= 2;
                  return (
                    <span
                      key={`dual-ball-${m.id}-${i}`}
                      className={cn(
                        'h-6 rounded-full flex items-center justify-center text-[10px] font-mono font-black shrink-0 border whitespace-nowrap',
                        isShort ? 'w-6' : 'px-2',
                        isW
                          ? 'bg-rose-600/90 border-rose-400 text-white'
                          : is6
                            ? 'bg-amber-500/90 border-amber-300 text-slate-950'
                            : is4
                              ? 'bg-emerald-500/90 border-emerald-300 text-slate-950'
                              : 'bg-slate-800 border-slate-700 text-slate-200'
                      )}
                    >
                      {str}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        ))}

        {/* Embedded Cricfy TV stream / graphics toggle per split pane */}
        {isTvOpen && (
          <CricfyTvLivePlayer
            match={m}
            lang={lang}
            onUpdateMatch={(updater) => onUpdateMatchById(m.id, updater)}
            onClose={() => setTvOpenSlots((prev) => ({ ...prev, [slot]: false }))}
            onTickerVisibilityChange={(vis) =>
              setTickerVisibleSlots((prev) => (prev[slot] === vis ? prev : { ...prev, [slot]: vis }))
            }
            compactHeader
          />
        )}

        {!m.liveMatchUrl && (
          <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
            <Globe size={11} />
            <span>{lang === 'bn' ? `${s1} vs ${s2} • ম্যানুয়াল স্কোরিং মোড` : `${s1} vs ${s2} • Manual scoring`}</span>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="w-full space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-slate-900/90 border border-slate-800 text-white">
        <div className="flex items-center gap-2 text-xs font-bold">
          <span className="text-emerald-400">
            {lang === 'bn' ? 'ডুয়াল স্প্লিট-স্ক্রিন লাইভ ভিউ (২টি ম্যাচ একসাথে)' : 'Dual Split-Screen Live View (2 Matches Side-by-Side)'}
          </span>
        </div>
        <button
          type="button"
          onClick={handleSwapSides}
          disabled={matches.length < 2}
          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-bold text-cyan-300 flex items-center gap-1 cursor-pointer disabled:opacity-40"
        >
          <ArrowLeftRight size={12} />
          <span>{lang === 'bn' ? 'পাশাপাশি বদল করুন' : 'Swap Sides'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 items-start">
        {renderPanel(leftMatch, 'left', onSelectPrimaryMatch)}
        {matches.length > 1 ? (
          renderPanel(rightMatch, 'right', handleChangeRight)
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-950/60 p-8 text-center text-xs text-slate-400">
            {lang === 'bn'
              ? 'ডুয়াল স্ক্রিনে দ্বিতীয় ম্যাচ দেখতে কমপক্ষে ২টি ম্যাচ যোগ করুন।'
              : 'Add at least 2 matches to monitor a second match side-by-side.'}
          </div>
        )}
      </div>
    </div>
  );
};
