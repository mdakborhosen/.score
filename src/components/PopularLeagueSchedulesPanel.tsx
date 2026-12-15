import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Clock,
  MapPin,
  RefreshCw,
  Radio,
  Play,
  BookmarkPlus,
  Check,
  Trophy,
  Sparkles,
  X,
  Plus,
  RotateCcw,
  Search,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  POPULAR_LEAGUES_META,
  type LeagueFixtureItem,
  type LeagueScheduleGroup,
} from '../lib/edge/leagueSchedules';
import { MatchCountdownBadge } from './MatchCountdown';

interface PopularLeagueSchedulesPanelProps {
  lang: 'bn' | 'en';
  leagues: LeagueScheduleGroup[];
  isLoading: boolean;
  lastFetchedAt: number | null;
  onRefresh: () => void;
  onLoadFixtureToMatch: (fixture: LeagueFixtureItem) => void;
  onSaveFixtureToSchedule: (fixture: LeagueFixtureItem) => void;
  savedScheduleKeys: Set<string>;
  removedLeagueIds: string[];
  onRemoveLeague: (leagueId: string) => void;
  onRestoreLeague: (leagueId: string) => void;
  onRestoreAllLeagues: () => void;
}

function formatLocalFixtureTime(iso: string, lang: 'bn' | 'en'): { dateStr: string; timeStr: string } {
  const d = new Date(iso);
  if (isNaN(d.getTime())) {
    return { dateStr: iso.slice(0, 10), timeStr: '--:--' };
  }
  try {
    const locale = lang === 'bn' ? 'bn-BD' : 'en-GB';
    const dateStr = d.toLocaleDateString(locale, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
    const timeStr = d.toLocaleTimeString(lang === 'bn' ? 'bn-BD' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
    return { dateStr, timeStr };
  } catch {
    return { dateStr: iso.slice(0, 10), timeStr: iso.slice(11, 16) };
  }
}

export const PopularLeagueSchedulesPanel: React.FC<PopularLeagueSchedulesPanelProps> = ({
  lang,
  leagues,
  isLoading,
  lastFetchedAt,
  onRefresh,
  onLoadFixtureToMatch,
  onSaveFixtureToSchedule,
  savedScheduleKeys,
  removedLeagueIds,
  onRemoveLeague,
  onRestoreLeague,
  onRestoreAllLeagues,
}) => {
  const [sportFilter, setSportFilter] = useState<'all' | 'cricket' | 'football'>('all');
  const [selectedLeagueId, setSelectedLeagueId] = useState<string>('all_upcoming');
  const [statusFilter, setStatusFilter] = useState<'active' | 'finished'>('active');
  const [leagueSearch, setLeagueSearch] = useState('');
  const [showRemovedDrawer, setShowRemovedDrawer] = useState(false);

  const removedSet = useMemo(() => new Set(removedLeagueIds), [removedLeagueIds]);

  // Build full list of all 31 leagues from meta + live fetched data
  const allMergedLeagues: LeagueScheduleGroup[] = useMemo(() => {
    const byId = new Map<string, LeagueScheduleGroup>();
    for (const lg of leagues) {
      byId.set(lg.id, lg);
    }
    return POPULAR_LEAGUES_META.map((meta) => {
      const found = byId.get(meta.id);
      if (found) return found;
      return {
        id: meta.id,
        code: meta.code,
        sport: meta.sport,
        nameBn: meta.nameBn,
        nameEn: meta.nameEn,
        descBn: meta.descBn,
        descEn: meta.descEn,
        seasonLabel: meta.fallbackSeries?.seasonLabel || meta.code,
        teams: meta.defaultTeams,
        fixtures: [],
        liveCount: 0,
        upcomingCount: 0,
        finishedCount: 0,
        lastUpdated: Date.now(),
      };
    });
  }, [leagues]);

  const activeLeagues = useMemo(
    () => allMergedLeagues.filter((lg) => !removedSet.has(lg.id)),
    [allMergedLeagues, removedSet]
  );

  const removedLeagues = useMemo(
    () => allMergedLeagues.filter((lg) => removedSet.has(lg.id)),
    [allMergedLeagues, removedSet]
  );

  const activeCricketCount = useMemo(
    () => activeLeagues.filter((l) => l.sport === 'cricket').length,
    [activeLeagues]
  );
  const activeFootballCount = useMemo(
    () => activeLeagues.filter((l) => l.sport === 'football').length,
    [activeLeagues]
  );

  const filteredLeagues = useMemo(() => {
    const q = leagueSearch.trim().toLowerCase();
    return activeLeagues.filter((l) => {
      if (sportFilter !== 'all' && l.sport !== sportFilter) return false;
      if (!q) return true;
      return (
        l.nameBn.toLowerCase().includes(q) ||
        l.nameEn.toLowerCase().includes(q) ||
        l.code.toLowerCase().includes(q) ||
        l.descBn.toLowerCase().includes(q) ||
        l.descEn.toLowerCase().includes(q)
      );
    });
  }, [activeLeagues, sportFilter, leagueSearch]);

  const activeLeague = useMemo(() => {
    if (selectedLeagueId === 'all_upcoming') return null;
    return activeLeagues.find((l) => l.id === selectedLeagueId) || null;
  }, [activeLeagues, selectedLeagueId]);

  const displayedFixtures = useMemo(() => {
    if (!activeLeague) {
      const pool = filteredLeagues.flatMap((l) => l.fixtures);
      const relevant =
        statusFilter === 'active'
          ? pool.filter((f) => f.status === 'live' || f.status === 'upcoming')
          : pool.filter((f) => f.status === 'finished');

      return relevant.sort((a, b) => {
        if (a.status === 'live' && b.status !== 'live') return -1;
        if (b.status === 'live' && a.status !== 'live') return 1;
        const ta = new Date(a.startTimeIso).getTime();
        const tb = new Date(b.startTimeIso).getTime();
        return statusFilter === 'active' ? ta - tb : tb - ta;
      });
    }

    const list = activeLeague.fixtures;
    if (statusFilter === 'finished') {
      return list.filter((f) => f.status === 'finished');
    }
    return list.filter((f) => f.status === 'live' || f.status === 'upcoming');
  }, [activeLeague, filteredLeagues, statusFilter]);

  const totalLive = filteredLeagues.reduce((acc, l) => acc + l.liveCount, 0);
  const totalUpcoming = filteredLeagues.reduce((acc, l) => acc + l.upcomingCount, 0);

  return (
    <div className="space-y-4">
      {/* Top Auto-Sync Header */}
      <div className="p-3.5 rounded-2xl bg-gradient-to-r from-indigo-500/10 via-emerald-500/10 to-amber-500/10 border border-indigo-200/70 dark:border-indigo-800/50 flex flex-wrap items-center justify-between gap-2.5">
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-black text-indigo-700 dark:text-indigo-300">
            <Sparkles size={14} className="text-amber-500 shrink-0" />
            <span>
              {lang === 'bn'
                ? 'অটোমেটিক জনপ্রিয় ক্রিকেট ও ফুটবল লিগ সিডিউল'
                : 'Automatic Popular Cricket & Football League Schedules'}
            </span>
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-400">
            {lang === 'bn'
              ? `${activeLeagues.length}টি লিগ সক্রিয় • লাইভ: ${totalLive} • আসন্ন ম্যাচ: ${totalUpcoming}`
              : `${activeLeagues.length} active leagues • Live: ${totalLive} • Upcoming: ${totalUpcoming}`}
            {lastFetchedAt && (
              <span className="ml-2 text-[10px] opacity-75">
                ({new Date(lastFetchedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})
              </span>
            )}
          </p>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {removedLeagues.length > 0 && (
            <button
              type="button"
              onClick={() => setShowRemovedDrawer((prev) => !prev)}
              className={cn(
                'h-8 px-2.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer flex items-center gap-1',
                showRemovedDrawer
                  ? 'bg-amber-600 text-white border-amber-600'
                  : 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200 hover:bg-amber-100'
              )}
            >
              <Plus size={12} />
              <span>
                {lang === 'bn'
                  ? `বাদ দেওয়া (${removedLeagues.length})`
                  : `Removed (${removedLeagues.length})`}
              </span>
            </button>
          )}

          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isLoading}
            onClick={onRefresh}
            className="h-8 px-3 rounded-xl text-xs font-bold border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 cursor-pointer gap-1.5"
          >
            <RefreshCw size={12} className={cn(isLoading && 'animate-spin')} />
            <span>{lang === 'bn' ? 'আপডেট' : 'Refresh'}</span>
          </Button>
        </div>
      </div>

      {/* Removed Leagues Restore Drawer */}
      {showRemovedDrawer && removedLeagues.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-amber-50/80 dark:bg-amber-950/25 border border-amber-300/70 dark:border-amber-700/60 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-black text-amber-900 dark:text-amber-200">
              {lang === 'bn'
                ? `বাদ দেওয়া লিগসমূহ (${removedLeagues.length}টি) — ক্লিক করে পুনরায় যুক্ত করুন:`
                : `Removed Leagues (${removedLeagues.length}) — Click to Restore:`}
            </span>
            <button
              type="button"
              onClick={() => {
                onRestoreAllLeagues();
                setShowRemovedDrawer(false);
              }}
              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-black flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw size={10} />
              <span>{lang === 'bn' ? 'সব ফিরিয়ে আনুন' : 'Restore All'}</span>
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {removedLeagues.map((lg) => (
              <button
                key={`removed-${lg.id}`}
                type="button"
                onClick={() => onRestoreLeague(lg.id)}
                className="px-2.5 py-1 rounded-xl bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700 text-[11px] font-bold text-slate-800 dark:text-slate-100 hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-300 flex items-center gap-1.5 cursor-pointer transition-all"
              >
                <span>{lg.sport === 'cricket' ? '🏏' : '⚽'}</span>
                <span>{lang === 'bn' ? lg.nameBn : lg.nameEn}</span>
                <Plus size={11} className="text-emerald-600" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Sport Filter + Quick Search */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          {[
            {
              id: 'all' as const,
              label: lang === 'bn' ? `সব লিগ (${activeLeagues.length})` : `All (${activeLeagues.length})`,
            },
            {
              id: 'cricket' as const,
              label: lang === 'bn' ? `🏏 ক্রিকেট (${activeCricketCount})` : `🏏 Cricket (${activeCricketCount})`,
            },
            {
              id: 'football' as const,
              label: lang === 'bn' ? `⚽ ফুটবল (${activeFootballCount})` : `⚽ Football (${activeFootballCount})`,
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setSportFilter(tab.id);
                if (
                  selectedLeagueId !== 'all_upcoming' &&
                  tab.id !== 'all' &&
                  activeLeagues.find((l) => l.id === selectedLeagueId)?.sport !== tab.id
                ) {
                  setSelectedLeagueId('all_upcoming');
                }
              }}
              className={cn(
                'px-3 py-1.5 rounded-xl text-xs font-black border transition-all cursor-pointer',
                sportFilter === tab.id
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative flex-1 min-w-[160px] max-w-xs">
          <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={leagueSearch}
            onChange={(e) => setLeagueSearch(e.target.value)}
            placeholder={lang === 'bn' ? 'লিগ খুঁজুন (IPL, BFL, Saudi...)' : 'Search league...'}
            className="w-full h-8 pl-7 pr-7 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 outline-none focus:border-indigo-500"
          />
          {leagueSearch && (
            <button
              type="button"
              onClick={() => setLeagueSearch('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X size={12} />
            </button>
          )}
        </div>
      </div>

      {/* Popular Leagues Selector Grid (Each card includes 1-click Remove button) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-64 overflow-y-auto pr-0.5 custom-scrollbar">
        <button
          type="button"
          onClick={() => setSelectedLeagueId('all_upcoming')}
          className={cn(
            'p-2.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-1',
            selectedLeagueId === 'all_upcoming'
              ? 'bg-indigo-600 text-white border-indigo-500 shadow-md'
              : 'bg-slate-50 dark:bg-slate-800/70 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
          )}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
              <Trophy size={11} />
              <span>{lang === 'bn' ? 'সব লিগ' : 'ALL'}</span>
            </span>
            <span
              className={cn(
                'text-[10px] font-mono font-black px-1.5 py-0.2 rounded',
                selectedLeagueId === 'all_upcoming'
                  ? 'bg-white/20 text-white'
                  : 'bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300'
              )}
            >
              {totalLive + totalUpcoming}
            </span>
          </div>
          <div className="text-xs font-black truncate">
            {lang === 'bn' ? 'আসন্ন সব ম্যাচ' : 'All Upcoming Matches'}
          </div>
          <div className={cn('text-[10px] truncate', selectedLeagueId === 'all_upcoming' ? 'text-white/80' : 'text-slate-500 dark:text-slate-400')}>
            {lang === 'bn' ? `${filteredLeagues.length}টি লিগ থেকে` : `From ${filteredLeagues.length} leagues`}
          </div>
        </button>

        {filteredLeagues.map((lg) => {
          const isSelected = selectedLeagueId === lg.id;
          const activeCnt = lg.liveCount + lg.upcomingCount;
          return (
            <div
              key={lg.id}
              role="button"
              tabIndex={0}
              onClick={() => {
                setSelectedLeagueId(lg.id);
                if (activeCnt === 0 && lg.finishedCount > 0) {
                  setStatusFilter('finished');
                } else {
                  setStatusFilter('active');
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setSelectedLeagueId(lg.id);
                }
              }}
              className={cn(
                'p-2.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-1 relative group',
                isSelected
                  ? lg.sport === 'cricket'
                    ? 'bg-emerald-600 text-white border-emerald-500 shadow-md'
                    : 'bg-blue-600 text-white border-blue-500 shadow-md'
                  : 'bg-slate-50 dark:bg-slate-800/70 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
              )}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-black uppercase tracking-wider flex items-center gap-1 min-w-0 truncate">
                  <span>{lg.sport === 'cricket' ? '🏏' : '⚽'}</span>
                  <span className="truncate">{lg.code}</span>
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  {lg.liveCount > 0 && (
                    <span className="px-1 py-0.2 rounded bg-rose-500 text-white text-[9px] font-black animate-pulse">
                      LIVE {lg.liveCount}
                    </span>
                  )}
                  <span
                    className={cn(
                      'text-[10px] font-mono font-bold px-1.5 py-0.2 rounded',
                      isSelected
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                    )}
                  >
                    {activeCnt > 0 ? activeCnt : lg.finishedCount > 0 ? `${lg.finishedCount}✓` : '0'}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (selectedLeagueId === lg.id) {
                        setSelectedLeagueId('all_upcoming');
                      }
                      onRemoveLeague(lg.id);
                    }}
                    title={lang === 'bn' ? 'এই লিগটি তালিকা থেকে বাদ দিন' : 'Remove this league'}
                    className={cn(
                      'w-4 h-4 rounded-md flex items-center justify-center transition-colors cursor-pointer',
                      isSelected
                        ? 'bg-white/20 hover:bg-rose-500 text-white'
                        : 'bg-slate-200/70 dark:bg-slate-700/80 text-slate-500 dark:text-slate-400 hover:bg-rose-500 hover:text-white'
                    )}
                  >
                    <X size={10} />
                  </button>
                </div>
              </div>
              <div className="text-xs font-black truncate" title={lang === 'bn' ? lg.nameBn : lg.nameEn}>
                {lang === 'bn' ? lg.nameBn : lg.nameEn}
              </div>
              <div
                className={cn(
                  'text-[10px] truncate',
                  isSelected ? 'text-white/85' : 'text-slate-500 dark:text-slate-400'
                )}
              >
                {lang === 'bn' ? lg.descBn : lg.descEn}
              </div>
            </div>
          );
        })}
      </div>

      {/* Selected League Banner + Live/Upcoming vs Results Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200 dark:border-slate-800">
        <div className="min-w-0">
          <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
            <span>{activeLeague ? (activeLeague.sport === 'cricket' ? '🏏' : '⚽') : '📅'}</span>
            <span className="truncate">
              {activeLeague
                ? lang === 'bn'
                  ? activeLeague.nameBn
                  : activeLeague.nameEn
                : lang === 'bn'
                ? 'সব জনপ্রিয় লিগের সময়সূচি'
                : 'All Popular League Fixtures'}
            </span>
          </h4>
          {activeLeague && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {lang === 'bn' ? activeLeague.descBn : activeLeague.descEn} •{' '}
              <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                {activeLeague.seasonLabel}
              </span>
            </p>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setStatusFilter('active')}
            className={cn(
              'px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition-all',
              statusFilter === 'active'
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
            )}
          >
            {lang === 'bn' ? 'লাইভ ও আসন্ন' : 'Live & Upcoming'}
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('finished')}
            className={cn(
              'px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition-all',
              statusFilter === 'finished'
                ? 'bg-slate-700 text-white border-slate-700'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
            )}
          >
            {lang === 'bn' ? 'সাম্প্রতিক ফলাফল' : 'Recent Results'}
          </button>
        </div>
      </div>

      {/* Fixture List */}
      {isLoading && displayedFixtures.length === 0 ? (
        <div className="py-10 text-center space-y-2 text-slate-500 dark:text-slate-400">
          <RefreshCw size={22} className="mx-auto animate-spin text-indigo-500" />
          <p className="text-xs font-bold">
            {lang === 'bn'
              ? 'ক্রিকেট ও ফুটবল লিগগুলোর সর্বশেষ সিডিউল আনা হচ্ছে...'
              : 'Loading automatic schedules for popular leagues...'}
          </p>
        </div>
      ) : displayedFixtures.length === 0 ? (
        <div className="py-8 px-4 text-center bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 space-y-2">
          <Calendar size={24} className="mx-auto text-slate-400" />
          <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
            {statusFilter === 'active'
              ? lang === 'bn'
                ? activeLeague
                  ? `${activeLeague.nameBn}-এর নতুন মৌসুমের আসন্ন ম্যাচের সিডিউল এখনো প্রকাশিত হয়নি (অফ-সিজন)।`
                  : 'এই মুহূর্তে কোনো আসন্ন ম্যাচ পাওয়া যায়নি।'
                : 'No upcoming fixtures announced yet for the current window.'
              : lang === 'bn'
              ? 'সাম্প্রতিক কোনো ফলাফল পাওয়া যায়নি।'
              : 'No recent results found.'}
          </p>
          {activeLeague && statusFilter === 'active' && activeLeague.finishedCount > 0 && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setStatusFilter('finished')}
              className="h-7 text-[11px] font-bold rounded-lg"
            >
              {lang === 'bn'
                ? `${activeLeague.seasonLabel}-এর ম্যাচ তালিকা দেখুন`
                : `View ${activeLeague.seasonLabel} Results`}
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2.5">
          {displayedFixtures.map((fixture) => {
            const { dateStr, timeStr } = formatLocalFixtureTime(fixture.startTimeIso, lang);
            const saveKey = `${fixture.team1.toLowerCase()}|${fixture.team2.toLowerCase()}|${fixture.date}`;
            const isSaved = savedScheduleKeys.has(saveKey);

            return (
              <div
                key={fixture.id}
                className={cn(
                  'p-3.5 rounded-2xl border bg-white dark:bg-slate-800/80 transition-all space-y-2.5 shadow-2xs',
                  fixture.status === 'live'
                    ? 'border-rose-500/50 ring-1 ring-rose-500/20'
                    : 'border-slate-200/80 dark:border-slate-700'
                )}
              >
                {/* Header line */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className={cn(
                        'px-2 py-0.5 rounded-md font-black uppercase tracking-wider',
                        fixture.sport === 'cricket'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-blue-500/15 text-blue-700 dark:text-blue-300'
                      )}
                    >
                      {fixture.sport === 'cricket' ? '🏏' : '⚽'} {fixture.leagueCode}
                    </span>
                    {fixture.matchDesc && (
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-bold">
                        {fixture.matchDesc}
                      </span>
                    )}
                    {fixture.status === 'live' ? (
                      <span className="px-2 py-0.5 rounded-md bg-rose-600 text-white font-black flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                        <span>{lang === 'bn' ? 'লাইভ' : 'LIVE'}</span>
                      </span>
                    ) : fixture.status === 'upcoming' ? (
                      <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 font-black">
                        {lang === 'bn' ? 'আসন্ন' : 'UPCOMING'}
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-md bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-bold">
                        {lang === 'bn' ? 'সমাপ্ত' : 'FINISHED'}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 font-bold">
                    <span className="flex items-center gap-1">
                      <Calendar size={11} />
                      <span>{dateStr}</span>
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock size={11} />
                      <span>{timeStr}</span>
                    </span>
                  </div>
                </div>

                {/* Teams & Scores */}
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    {fixture.team1Logo && (
                      <img
                        src={fixture.team1Logo}
                        alt={fixture.team1}
                        className="w-6 h-6 object-contain shrink-0"
                        referrerPolicy="no-referrer"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-black text-slate-900 dark:text-white truncate">
                        {fixture.team1}
                      </div>
                      {fixture.score1 && (
                        <div className="text-[11px] font-mono font-bold text-indigo-600 dark:text-cyan-300">
                          {fixture.score1}
                        </div>
                      )}
                    </div>
                  </div>

                  <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-700 text-[10px] font-black text-slate-500 dark:text-slate-300 shrink-0">
                    VS
                  </span>

                  <div className="flex items-center justify-end gap-2 flex-1 min-w-0 text-right">
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-black text-slate-900 dark:text-white truncate">
                        {fixture.team2}
                      </div>
                      {fixture.score2 && (
                        <div className="text-[11px] font-mono font-bold text-indigo-600 dark:text-cyan-300">
                          {fixture.score2}
                        </div>
                      )}
                    </div>
                    {fixture.team2Logo && (
                      <img
                        src={fixture.team2Logo}
                        alt={fixture.team2}
                        className="w-6 h-6 object-contain shrink-0"
                        referrerPolicy="no-referrer"
                      />
                    )}
                  </div>
                </div>

                {/* Status / Venue / Countdown */}
                {(fixture.venue || fixture.statusText || fixture.status === 'upcoming') && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                    <div className="flex items-center gap-2 min-w-0">
                      {fixture.venue && (
                        <span className="flex items-center gap-1 truncate">
                          <MapPin size={10} className="shrink-0" />
                          <span className="truncate">{fixture.venue}</span>
                        </span>
                      )}
                      {fixture.statusText && fixture.status !== 'upcoming' && (
                        <span className="font-semibold text-indigo-600 dark:text-indigo-300 truncate">
                          • {fixture.statusText}
                        </span>
                      )}
                    </div>

                    {fixture.status === 'upcoming' && (
                      <MatchCountdownBadge
                        startTime={fixture.startTimeIso}
                        lang={lang}
                        className="text-[10px] px-2 py-0.5"
                      />
                    )}
                  </div>
                )}

                {/* Actions */}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-700/60 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSaveFixtureToSchedule(fixture)}
                    disabled={isSaved}
                    className={cn(
                      'px-2.5 py-1.5 rounded-xl text-[10px] font-bold border flex items-center gap-1 transition-all cursor-pointer',
                      isSaved
                        ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                        : 'bg-slate-50 dark:bg-slate-700/60 border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:border-indigo-400'
                    )}
                  >
                    {isSaved ? <Check size={11} /> : <BookmarkPlus size={11} />}
                    <span>
                      {isSaved
                        ? lang === 'bn'
                          ? 'সিডিউলে সেভড'
                          : 'Saved'
                        : lang === 'bn'
                        ? 'কাস্টম সিডিউলে রাখুন'
                        : 'Save to Schedule'}
                    </span>
                  </button>

                  <Button
                    type="button"
                    size="sm"
                    onClick={() => onLoadFixtureToMatch(fixture)}
                    className={cn(
                      'h-7 px-3 rounded-xl text-[10px] font-black uppercase gap-1 cursor-pointer',
                      fixture.status === 'live'
                        ? 'bg-rose-600 hover:bg-rose-700 text-white'
                        : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                    )}
                  >
                    {fixture.liveSyncUrl ? <Radio size={11} /> : <Play size={11} />}
                    <span>
                      {fixture.status === 'live'
                        ? lang === 'bn'
                          ? 'লাইভ সিঙ্ক করুন'
                          : 'Open Live Match'
                        : lang === 'bn'
                        ? 'ম্যাচে লোড করুন'
                        : 'Load to Match'}
                    </span>
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
