import React, { useMemo } from 'react';
import { Gauge, Target, Flame, X } from 'lucide-react';
import { MatchState, getShortTeamName } from '../types';
import { cn } from '@/lib/utils';

interface MatchPhaseAnalyticsProps {
  match: MatchState;
  lang: 'bn' | 'en';
  onClose?: () => void;
}

interface PhaseBucket {
  key: 'pp' | 'mid' | 'death';
  title: string;
  overRange: string;
  runs: number;
  wickets: number;
  balls: number;
  fours: number;
  sixes: number;
}

function getPhaseBoundaries(maxOvers: number, format?: string): { ppEnd: number; midEnd: number } {
  if (format === '50' || maxOvers >= 40) return { ppEnd: 10, midEnd: 40 };
  if (format === '10' || maxOvers <= 12) return { ppEnd: 3, midEnd: 7 };
  if (format === '100') return { ppEnd: 5, midEnd: 15 };
  return { ppEnd: 6, midEnd: 15 };
}

function parseScoreVal(val?: string | number | null): number {
  if (val === undefined || val === null) return 0;
  const m = String(val).match(/(\d+)/);
  return m ? parseInt(m[1], 10) || 0 : 0;
}

export const MatchPhaseAnalytics: React.FC<MatchPhaseAnalyticsProps> = ({
  match,
  lang,
  onClose
}) => {
  const bpo = match.format === '100' ? 5 : 6;
  const maxOvers = match.maxOvers || (match.format === '50' ? 50 : match.format === '10' ? 10 : 20);
  const maxBalls = maxOvers * bpo;
  const ballsPlayed = Math.max(0, match.balls || 0);
  const currentScore = Math.max(0, match.score || 0);
  const crr = ballsPlayed > 0 ? (currentScore / ballsPlayed) * bpo : 0;

  const t1 = match.team1 || 'Team 1';
  const t2 = match.team2 || 'Team 2';
  const isT2Bat =
    Boolean(match.battingTeam) &&
    match.battingTeam.trim().toLowerCase() === t2.trim().toLowerCase() &&
    t1.trim().toLowerCase() !== t2.trim().toLowerCase();
  const batShort = getShortTeamName(match.battingTeam || t1, 'BAT');

  const firstInnTotal = parseScoreVal(match.firstInningsTotalScore || match.firstInningsScore);
  const targetRuns =
    match.target && match.target > 0
      ? match.target
      : isT2Bat && firstInnTotal > 0
        ? firstInnTotal + 1
        : 0;

  const isChasing = targetRuns > 0;
  const runsNeeded = Math.max(0, targetRuns - currentScore);
  const ballsRemaining = Math.max(0, maxBalls - ballsPlayed);
  const rrr = ballsRemaining > 0 ? (runsNeeded / ballsRemaining) * bpo : 0;

  const { ppEnd, midEnd } = getPhaseBoundaries(maxOvers, match.format);

  const { phases, hasDetailedPhases } = useMemo(() => {
    const pp: PhaseBucket = {
      key: 'pp',
      title: lang === 'bn' ? 'পাওয়ারপ্লে' : 'Powerplay',
      overRange: `1–${ppEnd} Ov`,
      runs: 0,
      wickets: 0,
      balls: 0,
      fours: 0,
      sixes: 0
    };
    const mid: PhaseBucket = {
      key: 'mid',
      title: lang === 'bn' ? 'মিডল ওভার' : 'Middle Overs',
      overRange: `${ppEnd + 1}–${midEnd} Ov`,
      runs: 0,
      wickets: 0,
      balls: 0,
      fours: 0,
      sixes: 0
    };
    const death: PhaseBucket = {
      key: 'death',
      title: lang === 'bn' ? 'ডেথ ওভার' : 'Death Overs',
      overRange: `${midEnd + 1}–${maxOvers} Ov`,
      runs: 0,
      wickets: 0,
      balls: 0,
      fours: 0,
      sixes: 0
    };

    const pickBucket = (overNum: number): PhaseBucket => {
      if (overNum <= ppEnd) return pp;
      if (overNum <= midEnd) return mid;
      return death;
    };

    const history = Array.isArray(match.history) ? match.history : [];
    let countedHistory = false;
    for (const ev of history) {
      if (!ev || ev.type === 'bulk_over') continue;
      countedHistory = true;
      const totalB = Math.max(1, ev.totalBallsAtEvent || ev.balls || 1);
      const ovNum = Math.ceil(totalB / bpo);
      const bucket = pickBucket(ovNum);
      bucket.runs += ev.runs || 0;
      if (ev.isWicket) bucket.wickets += 1;
      if (!ev.isWide && !ev.isNoBall) bucket.balls += 1;
      const pureRuns = ev.runsOnly ?? (ev.isExtra ? 0 : ev.runs);
      if (pureRuns === 4) bucket.fours += 1;
      if (pureRuns === 6) bucket.sixes += 1;
    }

    // Fallback to over-score snapshots if history isn't populated (e.g. synced live matches)
    const overScoreMap = isT2Bat ? match.secondInningsOverScores : match.firstInningsOverScores;
    if (!countedHistory && overScoreMap && Object.keys(overScoreMap).length > 0) {
      const sorted = Object.entries(overScoreMap)
        .map(([k, v]) => {
          const m = String(v).match(/(\d+)(?:\s*[/\-]\s*(\d+))?/);
          return {
            ov: Math.ceil(parseFloat(k)),
            runs: m ? parseInt(m[1], 10) || 0 : 0,
            wkts: m && m[2] ? parseInt(m[2], 10) || 0 : 0
          };
        })
        .filter((x) => x.ov > 0)
        .sort((a, b) => a.ov - b.ov);

      let prevR = 0;
      let prevW = 0;
      for (const item of sorted) {
        const bucket = pickBucket(item.ov);
        bucket.runs += Math.max(0, item.runs - prevR);
        bucket.wickets += Math.max(0, item.wkts - prevW);
        bucket.balls += bpo;
        prevR = item.runs;
        prevW = item.wkts;
      }
      countedHistory = sorted.length > 0;
    }

    // Fallback to liveRecentOvers when only recent overs exist
    if (!countedHistory && Array.isArray(match.liveRecentOvers) && match.liveRecentOvers.length > 0) {
      for (const ovObj of match.liveRecentOvers) {
        const ovNum = ovObj.overNumber || 0;
        if (ovNum <= 0) continue;
        const bucket = pickBucket(ovNum);
        for (const tok of ovObj.balls || []) {
          const up = String(tok || '').trim().toUpperCase();
          if (!up || up === '|') continue;
          const isW = /^(?:W|C|B|LBW|ST|HW|RO|RET)\b|\+W$/i.test(up) || up === 'W';
          if (isW) bucket.wickets += 1;
          if (!up.startsWith('WD') && !up.startsWith('NB')) bucket.balls += 1;
          const numMatch = up.match(/(\d+)/);
          const r = numMatch ? parseInt(numMatch[1], 10) : (up === 'WD' || up === 'NB' ? 1 : 0);
          bucket.runs += r;
          if (up === '4') bucket.fours += 1;
          if (up === '6') bucket.sixes += 1;
        }
      }
      countedHistory = true;
    }

    // If still empty during live powerplay, attribute current score to current phase cleanly
    if (!countedHistory && (currentScore > 0 || ballsPlayed > 0)) {
      const curOv = Math.max(1, Math.ceil(ballsPlayed / bpo));
      if (curOv <= ppEnd) {
        pp.runs = currentScore;
        pp.wickets = match.wickets || 0;
        pp.balls = ballsPlayed;
      }
    }

    return {
      phases: [pp, mid, death],
      hasDetailedPhases: countedHistory || ballsPlayed > 0
    };
  }, [match, bpo, ppEnd, midEnd, maxOvers, isT2Bat, currentScore, ballsPlayed, lang]);

  const projectedAtCrr = Math.round(crr * maxOvers);
  const projectedPlusOne = Math.round(currentScore + ((crr + 1.5) * ballsRemaining) / bpo);
  const projectedDeathSurge = Math.round(currentScore + ((crr + 3.0) * ballsRemaining) / bpo);

  const chaseTone = !isChasing
    ? 'text-emerald-300'
    : rrr <= crr
      ? 'text-emerald-300'
      : rrr - crr <= 2.0
        ? 'text-amber-300'
        : 'text-rose-300';

  return (
    <div className="rounded-2xl bg-slate-950/95 border border-slate-800 p-3.5 sm:p-4 space-y-3.5 text-white">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Gauge size={16} className="text-cyan-400 shrink-0" />
          <div className="min-w-0">
            <h4 className="text-xs sm:text-sm font-bold text-white truncate">
              {lang === 'bn'
                ? 'পাওয়ারপ্লে, ডেথ ওভার বিশ্লেষণ ও লাইভ প্রেডিক্টর'
                : 'Phase Breakdown & Live Predictor'}
            </h4>
            <p className="text-[11px] text-slate-400 truncate">
              {batShort} · {lang === 'bn' ? 'বর্তমান রান রেট ও ইনিংস প্রজেকশন' : 'Scoring phases & target pace'}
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

      {/* Live Target / Projected Score Predictor Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 font-mono tabular-nums">
        {isChasing ? (
          <>
            <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
              <div className="text-[11px] font-sans text-slate-400">
                {lang === 'bn' ? 'জয়ের জন্য প্রয়োজন' : 'Target Chase Needed'}
              </div>
              <div className="text-lg font-black text-white mt-0.5">
                {runsNeeded}{' '}
                <span className="text-xs font-semibold text-slate-400">
                  {lang === 'bn' ? `রান (${ballsRemaining} বলে)` : `runs (${ballsRemaining} balls)`}
                </span>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
              <div className="text-[11px] font-sans text-slate-400">
                {lang === 'bn' ? 'CRR বনাম RRR' : 'Current vs Required RR'}
              </div>
              <div className="text-lg font-black mt-0.5 flex items-baseline gap-2">
                <span className="text-cyan-300">{crr.toFixed(2)}</span>
                <span className="text-xs text-slate-500">vs</span>
                <span className={chaseTone}>{rrr.toFixed(2)}</span>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
              <div className="text-[11px] font-sans text-slate-400">
                {lang === 'bn' ? 'প্রয়োজনীয় গতি' : 'Required Pace'}
              </div>
              <div className="text-sm font-bold text-amber-300 mt-1">
                {ballsRemaining > 0
                  ? lang === 'bn'
                    ? `প্রতি ওভারে ${rrr.toFixed(1)} রান • প্রতি বলে ${(runsNeeded / ballsRemaining).toFixed(2)}`
                    : `${rrr.toFixed(1)} / over · ${(runsNeeded / ballsRemaining).toFixed(2)} / ball`
                  : lang === 'bn'
                    ? 'ইনিংস সমাপ্ত'
                    : 'Innings Complete'}
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
              <div className="text-[11px] font-sans text-slate-400 flex items-center gap-1">
                <Target size={12} className="text-emerald-400" />
                <span>{lang === 'bn' ? `বর্তমান গতিতে (${crr.toFixed(2)})` : `At CRR (${crr.toFixed(2)})`}</span>
              </div>
              <div className="text-xl font-black text-emerald-300 mt-0.5">
                {ballsPlayed > 0 ? projectedAtCrr : '—'}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
              <div className="text-[11px] font-sans text-slate-400">
                {lang === 'bn' ? 'গতি বাড়লে (+১.৫ RPO)' : 'Acceleration (+1.5 RPO)'}
              </div>
              <div className="text-xl font-black text-cyan-300 mt-0.5">
                {ballsPlayed > 0 ? projectedPlusOne : '—'}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
              <div className="text-[11px] font-sans text-slate-400 flex items-center gap-1">
                <Flame size={12} className="text-amber-400" />
                <span>{lang === 'bn' ? 'ডেথ সার্জ (+৩.০ RPO)' : 'Death Surge (+3.0 RPO)'}</span>
              </div>
              <div className="text-xl font-black text-amber-300 mt-0.5">
                {ballsPlayed > 0 ? projectedDeathSurge : '—'}
              </div>
            </div>
          </>
        )}
      </div>

      {/* 3-Phase Cards (Powerplay / Middle / Death) */}
      {hasDetailedPhases && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {phases.map((ph) => {
            const ovPlayed = ph.balls / bpo;
            const phaseRR = ovPlayed > 0 ? (ph.runs / ovPlayed).toFixed(2) : '0.00';
            const ovDisp = `${Math.floor(ph.balls / bpo)}.${ph.balls % bpo}`;
            const curOv = Math.ceil(ballsPlayed / bpo) || 1;
            const isCurrentPhase =
              (ph.key === 'pp' && curOv <= ppEnd) ||
              (ph.key === 'mid' && curOv > ppEnd && curOv <= midEnd) ||
              (ph.key === 'death' && curOv > midEnd);

            return (
              <div
                key={ph.key}
                className={cn(
                  'p-3 rounded-xl border transition-colors',
                  isCurrentPhase
                    ? 'bg-cyan-950/35 border-cyan-500/45'
                    : 'bg-slate-900/60 border-slate-800'
                )}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-white">{ph.title}</span>
                  <span className="font-mono text-[11px] text-slate-400">{ph.overRange}</span>
                </div>
                <div className="mt-2 flex items-baseline justify-between font-mono tabular-nums">
                  <div className="text-xl font-black text-white">
                    {ph.runs}/{ph.wickets}
                    <span className="text-xs font-semibold text-slate-400 ml-1.5">({ovDisp})</span>
                  </div>
                  <div className="text-xs font-bold text-emerald-300">RR {phaseRR}</div>
                </div>
                {(ph.fours > 0 || ph.sixes > 0) && (
                  <div className="mt-1.5 text-[11px] font-mono text-slate-400">
                    4s: <span className="text-cyan-300 font-bold">{ph.fours}</span> · 6s:{' '}
                    <span className="text-amber-300 font-bold">{ph.sixes}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
