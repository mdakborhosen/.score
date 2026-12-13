import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  Scatter
} from 'recharts';
import { TrendingUp, BarChart2, X } from 'lucide-react';
import { MatchState, getShortTeamName } from '../types';
import { cn } from '@/lib/utils';

interface InningsComparisonChartProps {
  match: MatchState;
  lang: 'bn' | 'en';
  onClose?: () => void;
}

interface OverPoint {
  over: number;
  overLabel: string;
  inn1RunsPerOver?: number;
  inn1CumRuns?: number;
  inn1WicketsInOver?: number;
  inn1WicketDot?: number;
  inn2RunsPerOver?: number;
  inn2CumRuns?: number;
  inn2WicketsInOver?: number;
  inn2WicketDot?: number;
}

function parseScoreString(val?: string | number | null): { runs: number; wickets: number } | null {
  if (val === undefined || val === null) return null;
  const s = String(val).trim();
  if (!s) return null;
  const m = s.match(/(\d+)(?:\s*[/\-]\s*(\d+))?/);
  if (!m) return null;
  return {
    runs: parseInt(m[1], 10) || 0,
    wickets: m[2] ? parseInt(m[2], 10) || 0 : 0
  };
}

function parseTokenRunsAndWicket(tok: string): { runs: number; wicket: boolean } {
  const s = String(tok || '').trim().toUpperCase();
  if (!s || s === '|') return { runs: 0, wicket: false };
  const isWicket = /^(?:W|C|B|LBW|ST|HW|RO|RET|OUT)\b|\+W$/i.test(s) || s === 'W';
  const plusNum = s.match(/\+(\d+)/);
  if (plusNum) {
    return { runs: parseInt(plusNum[1], 10) + (s.startsWith('WD') || s.startsWith('NB') ? 1 : 0), wicket: isWicket };
  }
  if (s === 'WD' || s === 'NB') return { runs: 1, wicket: false };
  const num = parseInt(s, 10);
  if (!Number.isNaN(num)) return { runs: num, wicket: isWicket };
  return { runs: 0, wicket: isWicket };
}

export const InningsComparisonChart: React.FC<InningsComparisonChartProps> = ({
  match,
  lang,
  onClose
}) => {
  const [chartMode, setChartMode] = useState<'worm' | 'manhattan'>('worm');
  const bpo = match.format === '100' ? 5 : 6;

  const { points, inn1Label, inn2Label, hasInn1, hasInn2 } = useMemo(() => {
    const t1 = match.team1 || 'Team 1';
    const t2 = match.team2 || 'Team 2';
    const isT2Bat =
      Boolean(match.battingTeam) &&
      match.battingTeam.trim().toLowerCase() === t2.trim().toLowerCase() &&
      t1.trim().toLowerCase() !== t2.trim().toLowerCase();

    const firstTeamName = isT2Bat ? t1 : (match.battingTeam || t1);
    const secondTeamName = isT2Bat ? t2 : t2;
    const s1Short = getShortTeamName(firstTeamName, 'INN 1');
    const s2Short = getShortTeamName(secondTeamName, 'INN 2');

    // Collect Innings 1 cumulative per over
    const inn1CumMap = new Map<number, { runs: number; wkts: number }>();
    if (match.firstInningsOverScores) {
      Object.entries(match.firstInningsOverScores).forEach(([k, v]) => {
        const ovNum = Math.ceil(parseFloat(k));
        const parsed = parseScoreString(v);
        if (ovNum > 0 && parsed) {
          inn1CumMap.set(ovNum, { runs: parsed.runs, wkts: parsed.wickets });
        }
      });
    }

    // Collect Innings 2 cumulative per over
    const inn2CumMap = new Map<number, { runs: number; wkts: number }>();
    if (match.secondInningsOverScores) {
      Object.entries(match.secondInningsOverScores).forEach(([k, v]) => {
        const ovNum = Math.ceil(parseFloat(k));
        const parsed = parseScoreString(v);
        if (ovNum > 0 && parsed) {
          inn2CumMap.set(ovNum, { runs: parsed.runs, wkts: parsed.wickets });
        }
      });
    }

    // Build per-over runs & wickets for the active innings from history + liveRecentOvers
    const activeOversRuns = new Map<number, { runs: number; wkts: number; cumRuns?: number }>();
    const history = Array.isArray(match.history) ? [...match.history].reverse() : [];
    for (const ev of history) {
      if (!ev || ev.type === 'bulk_over') continue;
      const totalB = Math.max(1, ev.totalBallsAtEvent || ev.balls || 1);
      const ovIdx = Math.ceil(totalB / bpo);
      const prev = activeOversRuns.get(ovIdx) || { runs: 0, wkts: 0 };
      activeOversRuns.set(ovIdx, {
        runs: prev.runs + (ev.runs || 0),
        wkts: prev.wkts + (ev.isWicket ? 1 : 0),
        cumRuns: ev.score
      });
    }

    if (Array.isArray(match.liveRecentOvers)) {
      for (const ovObj of match.liveRecentOvers) {
        const ovNum = ovObj.overNumber;
        if (!ovNum || ovNum <= 0) continue;
        if (activeOversRuns.has(ovNum)) continue;
        let ovRuns = 0;
        let ovWkts = 0;
        for (const tok of ovObj.balls || []) {
          const parsed = parseTokenRunsAndWicket(tok);
          ovRuns += parsed.runs;
          if (parsed.wicket) ovWkts++;
        }
        activeOversRuns.set(ovNum, { runs: ovRuns, wkts: ovWkts });
      }
    }

    const activeCumMap = isT2Bat ? inn2CumMap : inn1CumMap;
    // Merge activeCumMap cumulative snapshots
    const currentOvNum = Math.max(1, Math.ceil((match.balls || 0) / bpo));
    if ((match.balls || 0) > 0 && !activeCumMap.has(currentOvNum)) {
      activeCumMap.set(currentOvNum, { runs: match.score || 0, wkts: match.wickets || 0 });
    }

    // If history gave us per-over cumulative runs, fill activeCumMap
    activeOversRuns.forEach((val, ov) => {
      if (typeof val.cumRuns === 'number' && !activeCumMap.has(ov)) {
        activeCumMap.set(ov, { runs: val.cumRuns, wkts: val.wkts });
      }
    });

    // If we only have final first-innings score without over-by-over snapshots, build a linear reference curve
    const hasInn1Explicit = inn1CumMap.size > 0;
    const firstInnFinal = parseScoreString(match.firstInningsTotalScore || match.firstInningsScore);
    if (!hasInn1Explicit && isT2Bat && firstInnFinal && firstInnFinal.runs > 0) {
      const totalOv1 = Math.max(1, parseInt(String(match.firstInningsOvers || match.maxOvers || 20), 10) || 20);
      for (let o = 1; o <= totalOv1; o++) {
        inn1CumMap.set(o, {
          runs: Math.round((firstInnFinal.runs * o) / totalOv1),
          wkts: 0
        });
      }
    }

    const maxOverSeen = Math.max(
      0,
      ...Array.from(inn1CumMap.keys()),
      ...Array.from(inn2CumMap.keys()),
      ...Array.from(activeOversRuns.keys())
    );

    const buildSeriesFromCum = (cumMap: Map<number, { runs: number; wkts: number }>) => {
      const sortedOvs = Array.from(cumMap.keys()).sort((a, b) => a - b);
      const out = new Map<number, { cum: number; rpo: number; wkts: number }>();
      let prevCum = 0;
      let prevWkt = 0;
      for (const o of sortedOvs) {
        const entry = cumMap.get(o)!;
        const deltaRuns = Math.max(0, entry.runs - prevCum);
        const deltaWkt = Math.max(0, entry.wkts - prevWkt);
        out.set(o, { cum: entry.runs, rpo: deltaRuns, wkts: deltaWkt });
        prevCum = entry.runs;
        prevWkt = entry.wkts;
      }
      return out;
    };

    const s1Series = buildSeriesFromCum(inn1CumMap);
    const s2Series = buildSeriesFromCum(inn2CumMap);

    // Overlay exact per-over runs from activeOversRuns onto active innings
    const targetActiveSeries = isT2Bat ? s2Series : s1Series;
    let runningCum = 0;
    for (let o = 1; o <= maxOverSeen; o++) {
      const exact = activeOversRuns.get(o);
      const existing = targetActiveSeries.get(o);
      if (exact && !existing) {
        runningCum += exact.runs;
        targetActiveSeries.set(o, {
          cum: exact.cumRuns ?? runningCum,
          rpo: exact.runs,
          wkts: exact.wkts
        });
      } else if (existing) {
        if (exact) {
          existing.rpo = exact.runs;
          existing.wkts = exact.wkts;
        }
        runningCum = existing.cum;
      }
    }

    const rows: OverPoint[] = [];
    for (let o = 1; o <= maxOverSeen; o++) {
      const p1 = s1Series.get(o);
      const p2 = s2Series.get(o);
      if (!p1 && !p2) continue;
      rows.push({
        over: o,
        overLabel: `${o}`,
        inn1RunsPerOver: p1?.rpo,
        inn1CumRuns: p1?.cum,
        inn1WicketsInOver: p1?.wkts,
        inn1WicketDot: p1 && p1.wkts > 0 ? (chartMode === 'worm' ? p1.cum : p1.rpo) : undefined,
        inn2RunsPerOver: p2?.rpo,
        inn2CumRuns: p2?.cum,
        inn2WicketsInOver: p2?.wkts,
        inn2WicketDot: p2 && p2.wkts > 0 ? (chartMode === 'worm' ? p2.cum : p2.rpo) : undefined
      });
    }

    return {
      points: rows,
      inn1Label: s1Short,
      inn2Label: s2Short,
      hasInn1: s1Series.size > 0,
      hasInn2: s2Series.size > 0
    };
  }, [match, bpo, chartMode]);

  return (
    <div className="rounded-2xl bg-slate-950/95 border border-slate-800 p-3.5 sm:p-4 space-y-3 text-white">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <TrendingUp size={16} className="text-emerald-400 shrink-0" />
          <div className="min-w-0">
            <h4 className="text-xs sm:text-sm font-bold text-white truncate">
              {lang === 'bn' ? 'ইনিংস তুলনামূলক চার্ট (Worm ও Manhattan)' : 'Innings Comparison (Worm & Manhattan)'}
            </h4>
            <p className="text-[11px] text-slate-400 truncate">
              {inn1Label} {hasInn2 ? `vs ${inn2Label}` : ''} · {lang === 'bn' ? 'ওভার-বাই-ওভার রান ও উইকেট' : 'Over-by-over runs & wickets'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="flex items-center p-0.5 rounded-lg bg-slate-900 border border-slate-800">
            <button
              type="button"
              onClick={() => setChartMode('worm')}
              className={cn(
                'px-2.5 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap',
                chartMode === 'worm'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-400 hover:text-white'
              )}
            >
              <TrendingUp size={12} />
              <span>{lang === 'bn' ? 'ওয়ার্ম (মোট রান)' : 'Worm'}</span>
            </button>
            <button
              type="button"
              onClick={() => setChartMode('manhattan')}
              className={cn(
                'px-2.5 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap',
                chartMode === 'manhattan'
                  ? 'bg-cyan-600 text-white'
                  : 'text-slate-400 hover:text-white'
              )}
            >
              <BarChart2 size={12} />
              <span>{lang === 'bn' ? 'ম্যানহাটন (ওভার/রান)' : 'Manhattan'}</span>
            </button>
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
      </div>

      {points.length === 0 ? (
        <div className="py-8 px-4 text-center rounded-xl bg-slate-900/60 border border-slate-800/80 text-xs text-slate-400">
          {lang === 'bn'
            ? 'ম্যাচের ওভার-বাই-ওভার ডেটা শুরু হলে এখানে ওয়ার্ম ও ম্যানহাটন চার্ট স্বয়ংক্রিয়ভাবে দেখাবে।'
            : 'Worm & Manhattan charts will appear automatically as overs progress.'}
        </div>
      ) : (
        <div className="w-full h-56 sm:h-64 font-mono tabular-nums">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={points} margin={{ top: 8, right: 12, left: -14, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" />
              <XAxis
                dataKey="overLabel"
                stroke="#94a3b8"
                fontSize={10}
                tickLine={false}
                label={{
                  value: lang === 'bn' ? 'ওভার' : 'Overs',
                  position: 'insideBottomRight',
                  offset: -2,
                  fill: '#64748b',
                  fontSize: 10
                }}
              />
              <YAxis stroke="#94a3b8" fontSize={10} tickLine={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#020617',
                  borderColor: 'rgba(148,163,184,0.25)',
                  borderRadius: '10px',
                  fontSize: '11px',
                  color: '#f8fafc'
                }}
                labelFormatter={(label) => `${lang === 'bn' ? 'ওভার' : 'Over'} ${label}`}
              />
              <Legend wrapperStyle={{ fontSize: '11px' }} />

              {chartMode === 'worm' ? (
                <>
                  {hasInn1 && (
                    <Line
                      type="monotone"
                      dataKey="inn1CumRuns"
                      name={`${inn1Label} (${lang === 'bn' ? 'মোট রান' : 'Total'})`}
                      stroke="#10b981"
                      strokeWidth={2.5}
                      dot={{ r: 2.5, fill: '#10b981' }}
                      connectNulls
                    />
                  )}
                  {hasInn2 && (
                    <Line
                      type="monotone"
                      dataKey="inn2CumRuns"
                      name={`${inn2Label} (${lang === 'bn' ? 'মোট রান' : 'Total'})`}
                      stroke="#38bdf8"
                      strokeWidth={2.5}
                      dot={{ r: 2.5, fill: '#38bdf8' }}
                      connectNulls
                    />
                  )}
                  <Scatter
                    dataKey="inn1WicketDot"
                    name={`${inn1Label} WKT`}
                    fill="#f43f5e"
                  />
                  <Scatter
                    dataKey="inn2WicketDot"
                    name={`${inn2Label} WKT`}
                    fill="#fb923c"
                  />
                </>
              ) : (
                <>
                  {hasInn1 && (
                    <Bar
                      dataKey="inn1RunsPerOver"
                      name={`${inn1Label} (${lang === 'bn' ? 'রান/ওভার' : 'Runs/Ov'})`}
                      fill="#10b981"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={22}
                    />
                  )}
                  {hasInn2 && (
                    <Bar
                      dataKey="inn2RunsPerOver"
                      name={`${inn2Label} (${lang === 'bn' ? 'রান/ওভার' : 'Runs/Ov'})`}
                      fill="#38bdf8"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={22}
                    />
                  )}
                  <Scatter
                    dataKey="inn1WicketDot"
                    name={`${inn1Label} WKT`}
                    fill="#f43f5e"
                  />
                  <Scatter
                    dataKey="inn2WicketDot"
                    name={`${inn2Label} WKT`}
                    fill="#fb923c"
                  />
                </>
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
};
