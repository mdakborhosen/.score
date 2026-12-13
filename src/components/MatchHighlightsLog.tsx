import React, { useMemo, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { MatchState, getShortTeamName } from '../types';
import { cn } from '@/lib/utils';

export interface HighlightMomentItem {
  id: string;
  matchId: string;
  kind:
    | 'four'
    | 'six'
    | 'wicket'
    | 'fifty'
    | 'century'
    | 'hat_trick'
    | 'five_wickets'
    | 'goal'
    | 'red_card'
    | 'review'
    | 'catch_drop'
    | 'appeal';
  overOrMinute: string;
  title: string;
  subtitle: string;
  scoreSnapshot: string;
  timestamp: number;
}

interface MatchHighlightsLogProps {
  match: MatchState;
  moments: HighlightMomentItem[];
  lang: 'bn' | 'en';
  onClose?: () => void;
}

export const MatchHighlightsLog: React.FC<MatchHighlightsLogProps> = ({
  match,
  moments,
  lang,
  onClose
}) => {
  const isFootball = match.sport === 'football';
  const [filter, setFilter] = useState<'all' | 'boundaries' | 'wickets' | 'milestones' | 'drama'>('all');
  const bpo = match.format === '100' ? 5 : 6;

  // Combine runtime-captured moments with reconstructible history / football goals & cards
  const combinedMoments = useMemo(() => {
    const map = new Map<string, HighlightMomentItem>();

    // 1. Live captured moments (highest detail: includes 50, 100, Hat-trick)
    for (const item of moments) {
      map.set(item.id, item);
    }

    if (isFootball) {
      (match.footballGoals || []).forEach((g, idx) => {
        const id = `fb-goal-${g.id || `${g.minute}-${g.player}-${idx}`}`;
        if (!map.has(id)) {
          const teamName = g.team === 'team2' ? match.team2 : match.team1;
          map.set(id, {
            id,
            matchId: match.id,
            kind: 'goal',
            overOrMinute: String(g.minute || 'LIVE'),
            title: lang === 'bn' ? `গোল! ${g.player || teamName}` : `GOAL! ${g.player || teamName}`,
            subtitle: `${getShortTeamName(teamName || 'Team', 'TM')}${g.isPenalty ? ' (P)' : ''}${g.isOwnGoal ? ' (OG)' : ''}`,
            scoreSnapshot: `${match.footballScore1 ?? 0}-${match.footballScore2 ?? 0}`,
            timestamp: idx
          });
        }
      });

      (match.footballCards || []).forEach((c, idx) => {
        if (c.type !== 'red' && c.type !== 'second_yellow') return;
        const id = `fb-rc-${c.id || `${c.minute}-${c.player}-${idx}`}`;
        if (!map.has(id)) {
          const teamName = c.team === 'team2' ? match.team2 : match.team1;
          map.set(id, {
            id,
            matchId: match.id,
            kind: 'red_card',
            overOrMinute: String(c.minute || 'LIVE'),
            title: lang === 'bn' ? `লাল কার্ড · ${c.player || teamName}` : `Red Card · ${c.player || teamName}`,
            subtitle: getShortTeamName(teamName || 'Team', 'TM'),
            scoreSnapshot: `${match.footballScore1 ?? 0}-${match.footballScore2 ?? 0}`,
            timestamp: idx
          });
        }
      });
    } else {
      // 2. Reconstruct 4s, 6s, Wickets from manual match.history
      const hist = Array.isArray(match.history) ? match.history : [];
      hist.forEach((ev, idx) => {
        if (!ev || ev.type === 'bulk_over') return;
        const pureRuns = ev.runsOnly ?? (ev.isExtra ? 0 : ev.runs);
        const isSix = !ev.isWicket && !ev.isWide && pureRuns === 6;
        const isFour = !ev.isWicket && !ev.isWide && pureRuns === 4;
        if (!ev.isWicket && !isSix && !isFour) return;

        const ballsVal = ev.totalBallsAtEvent || ev.balls || 0;
        const ovStr = `${Math.floor(ballsVal / bpo)}.${ballsVal % bpo} Ov`;
        const kind = ev.isWicket ? 'wicket' : isSix ? 'six' : 'four';
        const id = `hist-${ev.id || `${ballsVal}-${kind}-${ev.score}-${idx}`}`;

        // Avoid duplicate if live detector already saved this exact snapshot
        const dupExists = Array.from(map.values()).some(
          (m) => m.kind === kind && m.overOrMinute === ovStr && m.scoreSnapshot.startsWith(`${ev.score}/`)
        );
        if (dupExists || map.has(id)) return;

        map.set(id, {
          id,
          matchId: match.id,
          kind,
          overOrMinute: ovStr,
          title: ev.isWicket
            ? lang === 'bn'
              ? `উইকেট (${ev.wicketType || 'আউট'})`
              : `Wicket (${ev.wicketType || 'Out'})`
            : isSix
              ? lang === 'bn'
                ? 'ছক্কা (+৬ রান)'
                : 'Maximum Six (+6)'
              : lang === 'bn'
                ? 'চার (+৪ রান)'
                : 'Boundary Four (+4)',
          subtitle: ev.bowlerName ? `Bowler: ${ev.bowlerName}` : getShortTeamName(match.battingTeam || match.team1, 'BAT'),
          scoreSnapshot: `${ev.score}/${ev.wickets}`,
          timestamp: ev.timestamp || idx
        });
      });
    }

    return Array.from(map.values()).sort((a, b) => b.timestamp - a.timestamp);
  }, [moments, match, isFootball, bpo, lang]);

  const filtered = useMemo(() => {
    if (filter === 'all') return combinedMoments;
    if (filter === 'boundaries') return combinedMoments.filter((m) => m.kind === 'four' || m.kind === 'six' || m.kind === 'goal');
    if (filter === 'wickets') return combinedMoments.filter((m) => m.kind === 'wicket' || m.kind === 'hat_trick' || m.kind === 'five_wickets' || m.kind === 'red_card');
    if (filter === 'drama') return combinedMoments.filter((m) => m.kind === 'review' || m.kind === 'catch_drop' || m.kind === 'appeal');
    return combinedMoments.filter((m) => m.kind === 'fifty' || m.kind === 'century' || m.kind === 'hat_trick' || m.kind === 'five_wickets');
  }, [combinedMoments, filter]);

  const badgeTone = (kind: HighlightMomentItem['kind']) => {
    switch (kind) {
      case 'hat_trick':
      case 'five_wickets':
        return 'text-amber-300 border-amber-500/40 bg-amber-500/15';
      case 'century':
      case 'fifty':
        return 'text-emerald-300 border-emerald-500/40 bg-emerald-500/15';
      case 'wicket':
      case 'red_card':
        return 'text-rose-300 border-rose-500/40 bg-rose-500/15';
      case 'review':
        return 'text-sky-300 border-sky-500/40 bg-sky-500/15';
      case 'catch_drop':
        return 'text-orange-300 border-orange-500/40 bg-orange-500/15';
      case 'appeal':
        return 'text-violet-300 border-violet-500/40 bg-violet-500/15';
      case 'six':
      case 'goal':
        return 'text-indigo-300 border-indigo-500/40 bg-indigo-500/15';
      default:
        return 'text-cyan-300 border-cyan-500/40 bg-cyan-500/15';
    }
  };

  return (
    <div className="rounded-2xl bg-slate-950/95 border border-slate-800 p-3.5 sm:p-4 space-y-3 text-white">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles size={16} className="text-amber-400 shrink-0" />
          <div>
            <h4 className="text-xs sm:text-sm font-bold text-white">
              {lang === 'bn' ? 'ইন্সট্যান্ট হাইলাইটস ও মোমেন্ট লগ' : 'Instant Highlights & Moments Log'}
            </h4>
            <p className="text-[11px] text-slate-400">
              {isFootball
                ? (lang === 'bn' ? 'গোল ও লাল কার্ডের টাইমলাইন' : 'Goals & key match moments')
                : (lang === 'bn' ? 'সব ৪, ৬, উইকেট, ৫০, ১০০ ও হ্যাটট্রিকের টাইমলাইন' : '4s, 6s, Wickets, 50s, 100s & Hat-tricks')}
            </p>
          </div>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-white cursor-pointer"
            aria-label="Close"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {!isFootball && (
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {[
            { id: 'all' as const, label: lang === 'bn' ? `সব (${combinedMoments.length})` : `All (${combinedMoments.length})` },
            { id: 'boundaries' as const, label: lang === 'bn' ? '৪ ও ৬' : '4s & 6s' },
            { id: 'wickets' as const, label: lang === 'bn' ? 'উইকেট' : 'Wickets' },
            { id: 'milestones' as const, label: lang === 'bn' ? '৫০ / ১০০ / হ্যাটট্রিক' : '50 / 100 / Hat-trick' },
            { id: 'drama' as const, label: lang === 'bn' ? 'রিভিউ / ড্রপ / আপিল' : 'Review / Drop / Appeal' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={cn(
                'px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors whitespace-nowrap shrink-0',
                filter === tab.id
                  ? 'bg-emerald-600 border-emerald-500 text-white'
                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white'
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="py-6 px-4 text-center rounded-xl bg-slate-900/60 border border-slate-800/80 text-xs text-slate-400">
          {lang === 'bn'
            ? 'ম্যাচে ৪, ৬, উইকেট, ৫০, ১০০ বা হ্যাটট্রিক হলেই এখানে সময় ও ওভারসহ রেকর্ড হয়ে যাবে।'
            : 'Key moments (4s, 6s, Wickets, 50s, 100s, Hat-tricks, Goals) will appear here as they happen.'}
        </div>
      ) : (
        <div className="max-h-64 overflow-y-auto space-y-1.5 pr-1">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl bg-slate-900/75 border border-slate-800/90"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className={cn('px-2 py-0.5 rounded-md border font-mono text-[10px] font-bold shrink-0 tabular-nums', badgeTone(item.kind))}>
                  {item.overOrMinute}
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white truncate">{item.title}</div>
                  {item.subtitle && (
                    <div className="text-[11px] text-slate-400 truncate">{item.subtitle}</div>
                  )}
                </div>
              </div>
              <span className="font-mono text-xs font-bold text-slate-200 tabular-nums shrink-0">
                {item.scoreSnapshot}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
