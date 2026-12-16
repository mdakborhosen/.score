import React, { useEffect, useMemo, useState } from 'react';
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
  Pin,
  Bell,
  BellRing,
  Globe2,
  EyeOff,
  SlidersHorizontal,
  BarChart3,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  POPULAR_LEAGUES_META,
  type LeagueFixtureItem,
  type LeagueScheduleGroup,
} from '../lib/edge/leagueSchedules';
import type { LeagueStandingsResponse } from '../lib/edge/leagueStandings';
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
  pinnedLeagueIds?: string[];
  onTogglePinLeague?: (leagueId: string) => void;
  hideOffSeason?: boolean;
  onToggleHideOffSeason?: () => void;
  alertedFixtureIds?: string[];
  onToggleFixtureAlert?: (fixture: LeagueFixtureItem) => void;
  onAddCustomLeague?: (payload: {
    name: string;
    code: string;
    sport: 'cricket' | 'football';
    sourceUrlOrSlug: string;
  }) => Promise<boolean | void> | boolean | void;
  onDeleteCustomLeague?: (leagueId: string) => void;
  onOpenCustomizeModal?: () => void;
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
  pinnedLeagueIds = [],
  onTogglePinLeague,
  hideOffSeason = false,
  onToggleHideOffSeason,
  alertedFixtureIds = [],
  onToggleFixtureAlert,
  onAddCustomLeague,
  onDeleteCustomLeague,
  onOpenCustomizeModal,
}) => {
  const [sportFilter, setSportFilter] = useState<'all' | 'international' | 'cricket' | 'football'>('all');
  const [timeFilter, setTimeFilter] = useState<'all' | 'today' | '7days'>('all');
  const [selectedLeagueId, setSelectedLeagueId] = useState<string>('all_upcoming');
  const [statusFilter, setStatusFilter] = useState<'active' | 'finished' | 'standings'>('active');
  const [leagueSearch, setLeagueSearch] = useState('');
  const [showRemovedDrawer, setShowRemovedDrawer] = useState(false);
  const [showCustomForm, setShowCustomForm] = useState(false);

  // Custom league form state
  const [customName, setCustomName] = useState('');
  const [customCode, setCustomCode] = useState('');
  const [customSport, setCustomSport] = useState<'cricket' | 'football'>('football');
  const [customSource, setCustomSource] = useState('');
  const [isAddingCustom, setIsAddingCustom] = useState(false);

  // Standings state keyed by leagueId
  const [standingsByLeague, setStandingsByLeague] = useState<Record<string, LeagueStandingsResponse>>({});
  const [isStandingsLoading, setIsStandingsLoading] = useState(false);

  const removedSet = useMemo(() => new Set(removedLeagueIds), [removedLeagueIds]);
  const pinnedSet = useMemo(() => new Set(pinnedLeagueIds), [pinnedLeagueIds]);
  const alertedSet = useMemo(() => new Set(alertedFixtureIds), [alertedFixtureIds]);

  // Build full list from meta + live fetched data + custom user-added leagues
  const allMergedLeagues: LeagueScheduleGroup[] = useMemo(() => {
    const byId = new Map<string, LeagueScheduleGroup>();
    const metaIds = new Set(POPULAR_LEAGUES_META.map((m) => m.id));
    for (const lg of leagues) {
      byId.set(lg.id, lg);
    }

    const builtIn = POPULAR_LEAGUES_META.map((meta) => {
      const found = byId.get(meta.id);
      if (found) {
        return {
          ...found,
          isInternational: meta.isInternational ?? found.isInternational,
        };
      }
      return {
        id: meta.id,
        code: meta.code,
        sport: meta.sport,
        isInternational: meta.isInternational,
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

    const customOnes = leagues.filter((lg) => !metaIds.has(lg.id));
    return [...customOnes, ...builtIn];
  }, [leagues]);

  const activeLeagues = useMemo(
    () => allMergedLeagues.filter((lg) => !removedSet.has(lg.id)),
    [allMergedLeagues, removedSet]
  );

  const removedLeagues = useMemo(
    () => allMergedLeagues.filter((lg) => removedSet.has(lg.id)),
    [allMergedLeagues, removedSet]
  );

  const activeInternationalCount = useMemo(
    () => activeLeagues.filter((l) => l.isInternational).length,
    [activeLeagues]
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
    const list = activeLeagues.filter((l) => {
      if (sportFilter === 'international' && !l.isInternational) return false;
      if ((sportFilter === 'cricket' || sportFilter === 'football') && l.sport !== sportFilter) return false;
      if (hideOffSeason && l.liveCount + l.upcomingCount === 0 && !pinnedSet.has(l.id) && !l.isCustom) {
        return false;
      }
      if (!q) return true;
      return (
        l.nameBn.toLowerCase().includes(q) ||
        l.nameEn.toLowerCase().includes(q) ||
        l.code.toLowerCase().includes(q) ||
        l.descBn.toLowerCase().includes(q) ||
        l.descEn.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      const aPinned = pinnedSet.has(a.id) ? 1 : 0;
      const bPinned = pinnedSet.has(b.id) ? 1 : 0;
      if (aPinned !== bPinned) return bPinned - aPinned;
      const aCustom = a.isCustom ? 1 : 0;
      const bCustom = b.isCustom ? 1 : 0;
      if (aCustom !== bCustom) return bCustom - aCustom;
      return 0;
    });
  }, [activeLeagues, sportFilter, leagueSearch, hideOffSeason, pinnedSet]);

  const activeLeague = useMemo(() => {
    if (selectedLeagueId === 'all_upcoming') return null;
    return activeLeagues.find((l) => l.id === selectedLeagueId) || null;
  }, [activeLeagues, selectedLeagueId]);

  const loadStandingsForLeague = async (lg: LeagueScheduleGroup, force = false) => {
    if (!force && standingsByLeague[lg.id] && Date.now() - standingsByLeague[lg.id].updatedAt < 10 * 60 * 1000) {
      return;
    }
    setIsStandingsLoading(true);
    try {
      const params = new URLSearchParams({
        leagueId: lg.id,
        sport: lg.sport,
      });
      if (lg.sourceUrl) params.set('sourceUrl', lg.sourceUrl);
      if (force) params.set('refresh', '1');
      const res = await fetch(`/api/leagues/standings?${params.toString()}`);
      if (!res.ok) return;
      const data = (await res.json()) as LeagueStandingsResponse;
      if (data) {
        setStandingsByLeague((prev) => ({ ...prev, [lg.id]: data }));
      }
    } catch {
      // ignore transient errors
    } finally {
      setIsStandingsLoading(false);
    }
  };

  useEffect(() => {
    if (statusFilter === 'standings' && activeLeague) {
      loadStandingsForLeague(activeLeague, false);
    }
  }, [statusFilter, activeLeague?.id]);

  const displayedFixtures = useMemo(() => {
    if (statusFilter === 'standings') return [];

    const nowMs = Date.now();
    const todayLocal = (() => {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    })();
    const sevenDaysMs = nowMs + 7 * 24 * 60 * 60 * 1000;

    const matchesTimeFilter = (f: LeagueFixtureItem) => {
      if (timeFilter === 'all' || f.status === 'live') return true;
      const dt = new Date(f.startTimeIso);
      if (isNaN(dt.getTime())) return true;
      if (timeFilter === 'today') {
        const localDay = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
        return localDay === todayLocal;
      }
      if (timeFilter === '7days') {
        const t = dt.getTime();
        if (statusFilter === 'finished') {
          return t >= nowMs - 7 * 24 * 60 * 60 * 1000;
        }
        return t <= sevenDaysMs;
      }
      return true;
    };

    if (!activeLeague) {
      const pool = filteredLeagues.flatMap((l) => l.fixtures);
      const relevant =
        statusFilter === 'active'
          ? pool.filter((f) => (f.status === 'live' || f.status === 'upcoming') && matchesTimeFilter(f))
          : pool.filter((f) => f.status === 'finished' && matchesTimeFilter(f));

      return relevant.sort((a, b) => {
        if (a.status === 'live' && b.status !== 'live') return -1;
        if (b.status === 'live' && a.status !== 'live') return 1;
        const aPinned = pinnedSet.has(a.leagueId) ? 1 : 0;
        const bPinned = pinnedSet.has(b.leagueId) ? 1 : 0;
        if (aPinned !== bPinned && a.status !== 'live') return bPinned - aPinned;
        const ta = new Date(a.startTimeIso).getTime();
        const tb = new Date(b.startTimeIso).getTime();
        return statusFilter === 'active' ? ta - tb : tb - ta;
      });
    }

    const list = activeLeague.fixtures;
    if (statusFilter === 'finished') {
      return list.filter((f) => f.status === 'finished' && matchesTimeFilter(f));
    }
    return list.filter((f) => (f.status === 'live' || f.status === 'upcoming') && matchesTimeFilter(f));
  }, [activeLeague, filteredLeagues, statusFilter, timeFilter, pinnedSet]);

  const totalLive = filteredLeagues.reduce((acc, l) => acc + l.liveCount, 0);
  const totalUpcoming = filteredLeagues.reduce((acc, l) => acc + l.upcomingCount, 0);
  const activeStandings = activeLeague ? standingsByLeague[activeLeague.id] : undefined;

  const handleSubmitCustomLeague = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customSource.trim() || !onAddCustomLeague) return;
    setIsAddingCustom(true);
    try {
      const ok = await onAddCustomLeague({
        name: customName.trim() || customSource.trim(),
        code: customCode.trim(),
        sport: customSport,
        sourceUrlOrSlug: customSource.trim(),
      });
      if (ok !== false) {
        setCustomName('');
        setCustomCode('');
        setCustomSource('');
        setShowCustomForm(false);
      }
    } finally {
      setIsAddingCustom(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Auto-Sync Header */}
      <div className="p-3.5 rounded-2xl bg-gradient-to-r from-indigo-500/10 via-emerald-500/10 to-amber-500/10 border border-indigo-200/70 dark:border-indigo-800/50 flex flex-wrap items-center justify-between gap-2.5">
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-black text-indigo-700 dark:text-indigo-300">
            <Sparkles size={14} className="text-amber-500 shrink-0" />
            <span>
              {lang === 'bn'
                ? 'অটোমেটিক জনপ্রিয় লিগ, আন্তর্জাতিক ও পয়েন্ট টেবিল'
                : 'Automatic Leagues, International & Standings'}
            </span>
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-400">
            {lang === 'bn'
              ? `${activeLeagues.length}টি লিগ সক্রিয় • লাইভ: ${totalLive} • আসন্ন ম্যাচ: ${totalUpcoming}`
              : `${activeLeagues.length} active • Live: ${totalLive} • Upcoming: ${totalUpcoming}`}
            {lastFetchedAt && (
              <span className="ml-2 text-[10px] opacity-75">
                ({new Date(lastFetchedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})
              </span>
            )}
          </p>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {onAddCustomLeague && (
            <button
              type="button"
              onClick={() => setShowCustomForm((p) => !p)}
              className={cn(
                'h-8 px-2.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer flex items-center gap-1',
                showCustomForm
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100'
              )}
            >
              <Plus size={12} />
              <span>{lang === 'bn' ? 'কাস্টম লিগ' : 'Add League'}</span>
            </button>
          )}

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
              <RotateCcw size={12} />
              <span>
                {lang === 'bn'
                  ? `বাদ দেওয়া (${removedLeagues.length})`
                  : `Removed (${removedLeagues.length})`}
              </span>
            </button>
          )}

          {onOpenCustomizeModal && (
            <button
              type="button"
              onClick={onOpenCustomizeModal}
              className="h-8 px-2.5 rounded-xl text-[11px] font-bold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-indigo-400 transition-all cursor-pointer flex items-center gap-1"
              title={lang === 'bn' ? 'অব্যবহৃত ট্যাব হাইড ও ডেমো ক্লিনআপ' : 'Hide unused tabs & cleanup'}
            >
              <SlidersHorizontal size={12} />
              <span className="hidden sm:inline">{lang === 'bn' ? 'হাইড/ক্লিনআপ' : 'Customize'}</span>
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

      {/* Add Custom League Form */}
      {showCustomForm && onAddCustomLeague && (
        <form
          onSubmit={handleSubmitCustomLeague}
          className="p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-300/70 dark:border-emerald-700/60 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-black text-emerald-900 dark:text-emerald-200">
              {lang === 'bn'
                ? 'নতুন কাস্টম লিগ / টুর্নামেন্ট যুক্ত করুন (Cricbuzz URL / ESPN Slug / Flashscore URL)'
                : 'Add Custom League (Cricbuzz Series URL / ESPN Slug / Flashscore URL)'}
            </span>
            <button
              type="button"
              onClick={() => setShowCustomForm(false)}
              className="text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <select
              value={customSport}
              onChange={(e) => setCustomSport(e.target.value as 'cricket' | 'football')}
              className="h-9 px-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
            >
              <option value="football">{lang === 'bn' ? '⚽ ফুটবল' : '⚽ Football'}</option>
              <option value="cricket">{lang === 'bn' ? '🏏 ক্রিকেট' : '🏏 Cricket'}</option>
            </select>
            <input
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder={lang === 'bn' ? 'লিগের নাম (যেমন: স্কটিশ প্রিমিয়ার)' : 'League Name (e.g. Scottish Prem)'}
              className="h-9 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
            />
            <input
              type="text"
              value={customCode}
              onChange={(e) => setCustomCode(e.target.value)}
              placeholder={lang === 'bn' ? 'শর্ট কোড (যেমন: SPL)' : 'Short Code (e.g. SPL)'}
              className="h-9 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
            />
            <input
              type="text"
              required
              value={customSource}
              onChange={(e) => setCustomSource(e.target.value)}
              placeholder={lang === 'bn' ? 'ESPN slug (sco.1) বা Cricbuzz লিংক' : 'ESPN slug (sco.1) or Cricbuzz URL'}
              className="h-9 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-600 dark:text-slate-400">
            <span>
              {lang === 'bn'
                ? 'উদাহরণ: sco.1 (Scottish), tur.1 (Turkish), mls (USA), বা যেকোনো Cricbuzz সিরিজ / Flashscore URL'
                : 'Examples: sco.1, tur.1, usa.1, or any Cricbuzz series / Flashscore URL'}
            </span>
            <Button
              type="submit"
              size="sm"
              disabled={isAddingCustom || !customSource.trim()}
              className="h-8 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black cursor-pointer"
            >
              {isAddingCustom
                ? lang === 'bn'
                  ? 'সিডিউল আনা হচ্ছে...'
                  : 'Fetching...'
                : lang === 'bn'
                ? 'সিডিউলসহ যুক্ত করুন'
                : 'Fetch & Add League'}
            </Button>
          </div>
        </form>
      )}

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
                <span>{lg.isInternational ? '🌍' : lg.sport === 'cricket' ? '🏏' : '⚽'}</span>
                <span>{lang === 'bn' ? lg.nameBn : lg.nameEn}</span>
                <Plus size={11} className="text-emerald-600" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Category Filter + Search */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          {[
            {
              id: 'all' as const,
              label: lang === 'bn' ? `সব (${activeLeagues.length})` : `All (${activeLeagues.length})`,
            },
            {
              id: 'international' as const,
              label:
                lang === 'bn'
                  ? `🌍 আন্তর্জাতিক (${activeInternationalCount})`
                  : `🌍 International (${activeInternationalCount})`,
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
                if (selectedLeagueId !== 'all_upcoming' && tab.id !== 'all') {
                  const sel = activeLeagues.find((l) => l.id === selectedLeagueId);
                  if (
                    sel &&
                    ((tab.id === 'international' && !sel.isInternational) ||
                      ((tab.id === 'cricket' || tab.id === 'football') && sel.sport !== tab.id))
                  ) {
                    setSelectedLeagueId('all_upcoming');
                    if (statusFilter === 'standings') setStatusFilter('active');
                  }
                }
              }}
              className={cn(
                'px-2.5 py-1.5 rounded-xl text-xs font-black border transition-all cursor-pointer',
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
            placeholder={lang === 'bn' ? 'লিগ খুঁজুন (IPL, FIFA, BAN...)' : 'Search league...'}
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

      {/* Time Window & Off-Season Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          {[
            { id: 'all' as const, label: lang === 'bn' ? 'সব সময়' : 'All Dates' },
            { id: 'today' as const, label: lang === 'bn' ? 'আজকের ম্যাচ' : 'Today' },
            { id: '7days' as const, label: lang === 'bn' ? 'আগামী ৭ দিন' : 'Next 7 Days' },
          ].map((tf) => (
            <button
              key={tf.id}
              type="button"
              onClick={() => setTimeFilter(tf.id)}
              className={cn(
                'px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer',
                timeFilter === tf.id
                  ? 'bg-cyan-600 text-white border-cyan-600'
                  : 'bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-cyan-400'
              )}
            >
              {tf.label}
            </button>
          ))}
        </div>

        {onToggleHideOffSeason && (
          <button
            type="button"
            onClick={onToggleHideOffSeason}
            className={cn(
              'px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer flex items-center gap-1.5',
              hideOffSeason
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-400'
            )}
            title={lang === 'bn' ? 'যে লিগগুলোতে বর্তমানে ম্যাচ নেই সেগুলো লুকান' : 'Hide leagues with 0 live & 0 upcoming matches'}
          >
            <EyeOff size={12} />
            <span>{lang === 'bn' ? 'শুধু চলমান লিগ' : 'Active Only'}</span>
          </button>
        )}
      </div>

      {/* Popular & International Leagues Selector Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-64 overflow-y-auto pr-0.5 custom-scrollbar">
        <button
          type="button"
          onClick={() => {
            setSelectedLeagueId('all_upcoming');
            if (statusFilter === 'standings') setStatusFilter('active');
          }}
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
          const isPinned = pinnedSet.has(lg.id);
          const activeCnt = lg.liveCount + lg.upcomingCount;
          return (
            <div
              key={lg.id}
              role="button"
              tabIndex={0}
              onClick={() => {
                setSelectedLeagueId(lg.id);
                if (statusFilter !== 'standings') {
                  if (activeCnt === 0 && lg.finishedCount > 0) {
                    setStatusFilter('finished');
                  } else {
                    setStatusFilter('active');
                  }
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
                  : isPinned
                  ? 'bg-amber-50/70 dark:bg-amber-950/20 text-slate-800 dark:text-slate-100 border-amber-300 dark:border-amber-700 hover:border-amber-500'
                  : 'bg-slate-50 dark:bg-slate-800/70 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
              )}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-black uppercase tracking-wider flex items-center gap-1 min-w-0 truncate">
                  <span>{lg.isInternational ? '🌍' : lg.sport === 'cricket' ? '🏏' : '⚽'}</span>
                  <span className="truncate">{lg.code}</span>
                  {lg.isCustom && (
                    <span className="px-1 rounded bg-purple-500/20 text-[8px] font-black">CUSTOM</span>
                  )}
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
                  {onTogglePinLeague && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onTogglePinLeague(lg.id);
                      }}
                      title={lang === 'bn' ? (isPinned ? 'পিন সরান' : 'উপরে পিন করুন') : (isPinned ? 'Unpin' : 'Pin to top')}
                      className={cn(
                        'w-4 h-4 rounded-md flex items-center justify-center transition-colors cursor-pointer',
                        isPinned
                          ? 'bg-amber-500 text-white'
                          : isSelected
                          ? 'bg-white/20 hover:bg-amber-400 text-white'
                          : 'bg-slate-200/70 dark:bg-slate-700/80 text-slate-500 dark:text-slate-400 hover:bg-amber-500 hover:text-white'
                      )}
                    >
                      <Pin size={9} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (selectedLeagueId === lg.id) {
                        setSelectedLeagueId('all_upcoming');
                        if (statusFilter === 'standings') setStatusFilter('active');
                      }
                      if (lg.isCustom && onDeleteCustomLeague) {
                        onDeleteCustomLeague(lg.id);
                      } else {
                        onRemoveLeague(lg.id);
                      }
                    }}
                    title={lang === 'bn' ? 'এই লিগটি তালিকা থেকে বাদ দিন' : 'Remove this league'}
                    className={cn(
                      'w-4 h-4 rounded-md flex items-center justify-center transition-colors cursor-pointer',
                      isSelected
                        ? 'bg-white/20 hover:bg-rose-500 text-white'
                        : 'bg-slate-200/70 dark:bg-slate-700/80 text-slate-500 dark:text-slate-400 hover:bg-rose-500 hover:text-white'
                    )}
                  >
                    {lg.isCustom ? <Trash2 size={9} /> : <X size={10} />}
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

      {/* Selected League Banner + Live/Upcoming vs Results vs Standings Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200 dark:border-slate-800">
        <div className="min-w-0">
          <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
            <span>
              {activeLeague
                ? activeLeague.isInternational
                  ? '🌍'
                  : activeLeague.sport === 'cricket'
                  ? '🏏'
                  : '⚽'
                : '📅'}
            </span>
            <span className="truncate">
              {activeLeague
                ? lang === 'bn'
                  ? activeLeague.nameBn
                  : activeLeague.nameEn
                : lang === 'bn'
                ? 'সব জনপ্রিয় ও আন্তর্জাতিক ম্যাচের সময়সূচি'
                : 'All League & International Fixtures'}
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

        <div className="flex items-center gap-1.5 flex-wrap">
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
          {activeLeague && (
            <button
              type="button"
              onClick={() => setStatusFilter('standings')}
              className={cn(
                'px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition-all flex items-center gap-1',
                statusFilter === 'standings'
                  ? 'bg-amber-600 text-white border-amber-600'
                  : 'bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200 border-amber-300 dark:border-amber-700'
              )}
            >
              <BarChart3 size={12} />
              <span>{lang === 'bn' ? 'পয়েন্ট টেবিল' : 'Standings'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Standings Table View OR Fixture List */}
      {statusFilter === 'standings' && activeLeague ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
              {activeStandings?.seasonLabel
                ? `${activeStandings.seasonLabel} — ${lang === 'bn' ? 'লাইভ পয়েন্ট টেবিল' : 'Live Points Table'}`
                : lang === 'bn'
                ? 'অফিশিয়াল পয়েন্ট টেবিল'
                : 'Official Points Table'}
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isStandingsLoading}
              onClick={() => loadStandingsForLeague(activeLeague, true)}
              className="h-7 px-2.5 text-[11px] font-bold rounded-lg cursor-pointer gap-1"
            >
              <RefreshCw size={11} className={cn(isStandingsLoading && 'animate-spin')} />
              <span>{lang === 'bn' ? 'রিফ্রেশ' : 'Refresh'}</span>
            </Button>
          </div>

          {isStandingsLoading && !activeStandings ? (
            <div className="py-10 text-center space-y-2 text-slate-500">
              <RefreshCw size={22} className="mx-auto animate-spin text-amber-500" />
              <p className="text-xs font-bold">
                {lang === 'bn' ? 'পয়েন্ট টেবিল আনা হচ্ছে...' : 'Loading live points table...'}
              </p>
            </div>
          ) : !activeStandings || activeStandings.groups.length === 0 ? (
            <div className="py-8 px-4 text-center bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 space-y-2">
              <Globe2 size={24} className="mx-auto text-slate-400" />
              <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                {lang === 'bn'
                  ? 'এই টুর্নামেন্টের পয়েন্ট টেবিল এখনো প্রকাশিত হয়নি বা দ্বিপাক্ষিক সিরিজ।'
                  : 'Points table is not available yet for this competition.'}
              </p>
            </div>
          ) : (
            activeStandings.groups.map((grp, gIdx) => (
              <div
                key={`grp-${gIdx}-${grp.groupName}`}
                className="rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-white dark:bg-slate-800/80"
              >
                {activeStandings.groups.length > 1 && (
                  <div className="px-3 py-1.5 bg-slate-100 dark:bg-slate-900/70 text-[11px] font-black text-slate-700 dark:text-slate-200 border-b border-slate-200 dark:border-slate-700">
                    {grp.groupName}
                  </div>
                )}
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-900/50 text-[10px] font-black uppercase text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                        <th className="py-2 px-2.5 w-8">#</th>
                        <th className="py-2 px-2">{lang === 'bn' ? 'দল' : 'Team'}</th>
                        <th className="py-2 px-2 text-center">M</th>
                        <th className="py-2 px-2 text-center">W</th>
                        <th className="py-2 px-2 text-center">D</th>
                        <th className="py-2 px-2 text-center">L</th>
                        <th className="py-2 px-2 text-center">
                          {activeLeague.sport === 'cricket' ? 'NRR' : 'GD'}
                        </th>
                        <th className="py-2 px-2.5 text-right">Pts</th>
                      </tr>
                    </thead>
                    <tbody>
                      {grp.rows.map((r) => (
                        <tr
                          key={`${r.rank}-${r.team}`}
                          className="border-b last:border-b-0 border-slate-100 dark:border-slate-700/60 hover:bg-slate-50/70 dark:hover:bg-slate-700/30"
                        >
                          <td className="py-2 px-2.5 font-mono font-bold text-slate-500">{r.rank}</td>
                          <td className="py-2 px-2">
                            <div className="flex items-center gap-2 min-w-0">
                              {r.logo && (
                                <img
                                  src={r.logo}
                                  alt={r.team}
                                  className="w-4 h-4 object-contain shrink-0"
                                  referrerPolicy="no-referrer"
                                />
                              )}
                              <span className="font-bold text-slate-900 dark:text-white truncate max-w-[170px]">
                                {r.team}
                              </span>
                            </div>
                          </td>
                          <td className="py-2 px-2 text-center font-mono">{r.played}</td>
                          <td className="py-2 px-2 text-center font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                            {r.won}
                          </td>
                          <td className="py-2 px-2 text-center font-mono text-slate-500">{r.drawn}</td>
                          <td className="py-2 px-2 text-center font-mono text-rose-500">{r.lost}</td>
                          <td className="py-2 px-2 text-center font-mono text-[11px]">{r.nrrOrGd}</td>
                          <td className="py-2 px-2.5 text-right font-mono font-black text-indigo-600 dark:text-cyan-300">
                            {r.points}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))
          )}
        </div>
      ) : isLoading && displayedFixtures.length === 0 ? (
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
                  ? `${activeLeague.nameBn}-এর এই সময়ে কোনো আসন্ন ম্যাচ নেই (অফ-সিজন বা ফিল্টার পরিবর্তন করুন)।`
                  : 'নির্বাচিত সময়ে কোনো আসন্ন ম্যাচ পাওয়া যায়নি।'
                : 'No upcoming fixtures announced yet for the selected filter.'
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
            const isAlerted = alertedSet.has(fixture.id);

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
                <div className="pt-2 border-t border-slate-100 dark:border-slate-700/60 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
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
                          ? 'সিডিউলে রাখুন'
                          : 'Save'}
                      </span>
                    </button>

                    {fixture.status === 'upcoming' && onToggleFixtureAlert && (
                      <button
                        type="button"
                        onClick={() => onToggleFixtureAlert(fixture)}
                        className={cn(
                          'px-2.5 py-1.5 rounded-xl text-[10px] font-bold border flex items-center gap-1 transition-all cursor-pointer',
                          isAlerted
                            ? 'bg-amber-500 text-white border-amber-500 shadow-xs'
                            : 'bg-slate-50 dark:bg-slate-700/60 border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:border-amber-400'
                        )}
                        title={
                          lang === 'bn'
                            ? 'ম্যাচ শুরুর ১৫ মিনিট আগে রিমাইন্ডার পান'
                            : 'Notify 15 mins before match starts'
                        }
                      >
                        {isAlerted ? <BellRing size={11} /> : <Bell size={11} />}
                        <span>{lang === 'bn' ? (isAlerted ? 'অ্যালার্ট চালু' : 'অ্যালার্ট') : isAlerted ? 'Alert On' : 'Notify'}</span>
                      </button>
                    )}
                  </div>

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
