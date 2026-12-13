import React, { useMemo, useState } from 'react';
import { MessageSquareText, BarChart3, Swords, Plus, Minus, RotateCcw } from 'lucide-react';
import { MatchState, getShortTeamName, getFootballDisplayTeamName } from '../types';
import { cn } from '@/lib/utils';

interface MatchCommentaryAndH2HProps {
  match: MatchState;
  lang: 'bn' | 'en';
  onUpdateMatch: (updater: (prev: MatchState) => MatchState) => void;
  defaultTab?: 'commentary' | 'manhattan' | 'h2h';
  onClose?: () => void;
}

interface CommentaryLine {
  id: string;
  overLabel: string;
  badge: string;
  badgeTone: 'wicket' | 'six' | 'four' | 'extra' | 'dot' | 'run';
  headline: string;
  detail: string;
}

export const MatchCommentaryAndH2H: React.FC<MatchCommentaryAndH2HProps> = ({
  match,
  lang,
  onUpdateMatch,
  defaultTab,
  onClose,
}) => {
  const isFootball = match.sport === 'football';
  const [activeTab, setActiveTab] = useState<'commentary' | 'manhattan' | 'h2h'>(
    defaultTab || (isFootball ? 'h2h' : 'commentary')
  );
  const [onlyHighlights, setOnlyHighlights] = useState(false);

  const bpo = match.format === '100' ? 5 : 6;
  const t1Name = isFootball
    ? getFootballDisplayTeamName(match.team1, 'Home')
    : (match.team1 || 'Team 1');
  const t2Name = isFootball
    ? getFootballDisplayTeamName(match.team2, 'Away')
    : (match.team2 || 'Team 2');
  const s1 = getShortTeamName(t1Name, 'T1');
  const s2 = getShortTeamName(t2Name, 'T2');

  // Build Ball-by-Ball Commentary feed from match.history or liveRecentOvers / liveRecentBalls
  const commentaryFeed = useMemo<CommentaryLine[]>(() => {
    if (isFootball) {
      const items: CommentaryLine[] = [];
      const goals = [...(match.footballGoals || [])].reverse();
      goals.forEach((g, idx) => {
        items.push({
          id: `fb-g-${idx}`,
          overLabel: String(g.minute || "45'"),
          badge: '⚽',
          badgeTone: 'six',
          headline: lang === 'bn' ? `গোল! ${g.player}` : `GOAL! ${g.player}`,
          detail: `${g.team === 'team1' ? t1Name : t2Name}${g.isPenalty ? ' (P)' : ''}${g.isOwnGoal ? ' (OG)' : ''}`,
        });
      });
      const cards = [...(match.footballCards || [])].reverse();
      cards.forEach((c, idx) => {
        items.push({
          id: `fb-c-${idx}`,
          overLabel: String(c.minute || "60'"),
          badge: c.type === 'red' ? '🟥' : '🟨',
          badgeTone: c.type === 'red' ? 'wicket' : 'extra',
          headline: `${c.type === 'red' ? 'Red Card' : 'Yellow Card'} • ${c.player}`,
          detail: c.team === 'team1' ? t1Name : t2Name,
        });
      });
      if (match.liveStatusText) {
        items.push({
          id: 'fb-status',
          overLabel: String(match.footballMinute || match.footballPeriod || 'LIVE'),
          badge: 'LIVE',
          badgeTone: 'run',
          headline: match.liveStatusText,
          detail: `${t1Name} ${match.footballScore1 ?? 0} - ${match.footballScore2 ?? 0} ${t2Name}`,
        });
      }
      return items;
    }

    const lines: CommentaryLine[] = [];
    const history = Array.isArray(match.history) ? match.history : [];

    if (history.length > 0) {
      history.slice(0, 36).forEach((ev, idx) => {
        const bNum = Math.max(0, ev.totalBallsAtEvent || ev.balls || 0);
        const ovNum = bNum > 0 ? Math.floor((bNum - 1) / bpo) : 0;
        const ballInOv = bNum > 0 ? ((bNum - 1) % bpo) + 1 : 0;
        const ovLabel = `${ovNum}.${ballInOv}`;
        const bowler = ev.bowlerName || match.liveBowler || (lang === 'bn' ? 'বোলার' : 'Bowler');

        if (ev.isWicket) {
          lines.push({
            id: `h-${idx}-${ev.timestamp}`,
            overLabel: ovLabel,
            badge: 'W',
            badgeTone: 'wicket',
            headline:
              lang === 'bn'
                ? `আউট! ${ev.wicketType || 'উইকেট'} (${bowler})`
                : `WICKET! ${ev.wicketType || 'Out'} by ${bowler}`,
            detail: `${lang === 'bn' ? 'স্কোর' : 'Score'}: ${ev.score}/${ev.wickets}`,
          });
        } else if (!ev.isExtra && ev.runs === 6) {
          lines.push({
            id: `h-${idx}-${ev.timestamp}`,
            overLabel: ovLabel,
            badge: '6',
            badgeTone: 'six',
            headline:
              lang === 'bn'
                ? `বিশাল ছক্কা! ${bowler}-এর বলে ৬ রান!`
                : `MAXIMUM SIX! Smashed off ${bowler}!`,
            detail: `${lang === 'bn' ? 'স্কোর' : 'Score'}: ${ev.score}/${ev.wickets}`,
          });
        } else if (!ev.isExtra && ev.runs === 4) {
          lines.push({
            id: `h-${idx}-${ev.timestamp}`,
            overLabel: ovLabel,
            badge: '4',
            badgeTone: 'four',
            headline:
              lang === 'bn'
                ? `দারুণ চার! বাউন্ডারির বাইরে বল (${bowler})`
                : `FOUR! Crisp boundary off ${bowler}`,
            detail: `${lang === 'bn' ? 'স্কোর' : 'Score'}: ${ev.score}/${ev.wickets}`,
          });
        } else if (ev.isWide || ev.isNoBall) {
          lines.push({
            id: `h-${idx}-${ev.timestamp}`,
            overLabel: ovLabel,
            badge: ev.isWide ? 'WD' : 'NB',
            badgeTone: 'extra',
            headline:
              lang === 'bn'
                ? `${ev.isWide ? 'ওয়াইড' : 'নো বল'} — +${ev.runs} রান`
                : `${ev.isWide ? 'Wide' : 'No Ball'} — +${ev.runs} run(s)`,
            detail: `${bowler} • ${ev.score}/${ev.wickets}`,
          });
        } else if (ev.runs === 0) {
          lines.push({
            id: `h-${idx}-${ev.timestamp}`,
            overLabel: ovLabel,
            badge: '•',
            badgeTone: 'dot',
            headline:
              lang === 'bn'
                ? `ডট বল, কোনো রান নয় (${bowler})`
                : `Dot ball, tight delivery from ${bowler}`,
            detail: `${ev.score}/${ev.wickets}`,
          });
        } else {
          lines.push({
            id: `h-${idx}-${ev.timestamp}`,
            overLabel: ovLabel,
            badge: String(ev.runs),
            badgeTone: 'run',
            headline:
              lang === 'bn'
                ? `${ev.runs} রান নিলেন ব্যাটার (${bowler})`
                : `${ev.runs} run(s) taken off ${bowler}`,
            detail: `${ev.score}/${ev.wickets}`,
          });
        }
      });
    } else if (Array.isArray(match.liveRecentOvers) && match.liveRecentOvers.length > 0) {
      const oversCopy = [...match.liveRecentOvers].reverse();
      oversCopy.forEach((ov, oIdx) => {
        const balls = Array.isArray(ov.balls) ? [...ov.balls].reverse() : [];
        balls.forEach((tok, bIdx) => {
          const clean = String(tok || '').trim();
          const up = clean.toUpperCase();
          const isW = up === 'W' || up.includes('OUT');
          const isSix = up === '6';
          const isFour = up === '4';
          const isExt = up.startsWith('WD') || up.startsWith('NB');
          const isDot = clean === '0' || clean === '•' || clean === '.';
          const ovNum = ov.overNumber ?? Math.max(1, Math.floor((match.balls || 0) / bpo) - oIdx);
          const bPos = Math.max(1, balls.length - bIdx);
          lines.push({
            id: `ro-${ovNum}-${bIdx}`,
            overLabel: `${Math.max(0, ovNum - 1)}.${bPos}`,
            badge: clean || '•',
            badgeTone: isW ? 'wicket' : isSix ? 'six' : isFour ? 'four' : isExt ? 'extra' : isDot ? 'dot' : 'run',
            headline: isW
              ? (lang === 'bn' ? 'উইকেট পতন!' : 'WICKET! Crucial breakthrough')
              : isSix
                ? (lang === 'bn' ? 'চমৎকার ছক্কা (৬ রান)!' : 'MAXIMUM! 6 runs')
                : isFour
                  ? (lang === 'bn' ? 'সুন্দর চার (৪ রান)!' : 'FOUR! Boundary hit')
                  : isExt
                    ? (lang === 'bn' ? `অতিরিক্ত বল (${clean})` : `Extra delivery (${clean})`)
                    : isDot
                      ? (lang === 'bn' ? 'ডট বল' : 'Dot ball')
                      : (lang === 'bn' ? `${clean} রান` : `${clean} run(s)`),
            detail: match.liveBowler ? `${match.liveBowler}` : (match.battingTeam || s1),
          });
        });
      });
    } else if (Array.isArray(match.liveRecentBalls) && match.liveRecentBalls.length > 0) {
      [...match.liveRecentBalls].reverse().slice(0, 18).forEach((tok, idx) => {
        const clean = String(tok || '').trim();
        const up = clean.toUpperCase();
        const isW = up === 'W' || up.includes('OUT');
        const isSix = up === '6';
        const isFour = up === '4';
        const isExt = up.startsWith('WD') || up.startsWith('NB');
        const isDot = clean === '0' || clean === '•' || clean === '.';
        lines.push({
          id: `rb-${idx}`,
          overLabel: `#${match.liveRecentBalls!.length - idx}`,
          badge: clean || '•',
          badgeTone: isW ? 'wicket' : isSix ? 'six' : isFour ? 'four' : isExt ? 'extra' : isDot ? 'dot' : 'run',
          headline: isW
            ? (lang === 'bn' ? 'উইকেট!' : 'Wicket fallen!')
            : isSix
              ? (lang === 'bn' ? 'ছক্কা — ৬ রান!' : 'Six runs!')
              : isFour
                ? (lang === 'bn' ? 'চার — ৪ রান!' : 'Four runs!')
                : isDot
                  ? (lang === 'bn' ? 'ডট বল' : 'Dot ball')
                  : (lang === 'bn' ? `${clean} রান` : `${clean} run(s)`),
          detail: match.liveBowler || (match.battingTeam || s1),
        });
      });
    }

    return lines;
  }, [isFootball, match, bpo, lang, t1Name, t2Name, s1]);

  const filteredCommentary = useMemo(() => {
    if (!onlyHighlights) return commentaryFeed;
    return commentaryFeed.filter(
      (l) => l.badgeTone === 'wicket' || l.badgeTone === 'six' || l.badgeTone === 'four'
    );
  }, [commentaryFeed, onlyHighlights]);

  // Manhattan Over-by-Over Runs Bar Data
  const manhattanBars = useMemo(() => {
    if (isFootball) return [];
    const oversMap: Record<number, { runs: number; wickets: number }> = {};
    const hist = Array.isArray(match.history) ? [...match.history].reverse() : [];

    if (hist.length > 0) {
      hist.forEach((ev) => {
        const b = Math.max(1, ev.totalBallsAtEvent || ev.balls || 1);
        const ov = Math.floor((b - 1) / bpo) + 1;
        if (!oversMap[ov]) oversMap[ov] = { runs: 0, wickets: 0 };
        oversMap[ov].runs += ev.runs || 0;
        if (ev.isWicket || ev.type === 'wicket') {
          oversMap[ov].wickets += 1;
        }
      });
    } else if (Array.isArray(match.liveRecentOvers) && match.liveRecentOvers.length > 0) {
      match.liveRecentOvers.forEach((ov, idx) => {
        const ovNum = ov.overNumber || idx + 1;
        let r = 0;
        let w = 0;
        (ov.balls || []).forEach((tok) => {
          const t = String(tok || '').trim().toUpperCase();
          if (t === 'W' || t.includes('OUT')) w += 1;
          else if (/^\d+$/.test(t)) r += parseInt(t, 10);
          else if (t.startsWith('WD') || t.startsWith('NB')) {
            const m = t.match(/(\d+)/);
            r += 1 + (m ? parseInt(m[1], 10) : 0);
          }
        });
        oversMap[ovNum] = { runs: r, wickets: w };
      });
    }

    const entries = Object.entries(oversMap)
      .map(([k, v]) => ({ over: Number(k), runs: v.runs, wickets: v.wickets }))
      .sort((a, b) => a.over - b.over);

    // Fallback estimation if no per-ball history exists yet but score > 0
    if (entries.length === 0 && match.score > 0) {
      const ovTotal = Math.max(1, Math.ceil((match.balls || bpo) / bpo));
      let rem = match.score;
      for (let i = 1; i <= ovTotal; i++) {
        const val = i === ovTotal ? rem : Math.round(match.score / ovTotal);
        rem = Math.max(0, rem - val);
        entries.push({ over: i, runs: Math.max(0, val), wickets: 0 });
      }
    }

    return entries;
  }, [isFootball, match.history, match.liveRecentOvers, match.score, match.balls, bpo]);

  const maxOverRuns = useMemo(() => {
    const m = manhattanBars.reduce((mx, cur) => Math.max(mx, cur.runs), 10);
    return Math.max(10, m);
  }, [manhattanBars]);

  // Head-to-Head Stats
  const h2h = match.h2hStats || { team1Wins: 0, team2Wins: 0, draws: 0 };
  const h2hTotal = h2h.team1Wins + h2h.team2Wins + h2h.draws;
  const t1Pct = h2hTotal > 0 ? Math.round((h2h.team1Wins / h2hTotal) * 100) : 34;
  const drawPct = h2hTotal > 0 ? Math.round((h2h.draws / h2hTotal) * 100) : 32;
  const t2Pct = h2hTotal > 0 ? Math.max(0, 100 - t1Pct - drawPct) : 34;

  const updateH2H = (field: 'team1Wins' | 'team2Wins' | 'draws', delta: number) => {
    onUpdateMatch((prev) => {
      const cur = prev.h2hStats || { team1Wins: 0, team2Wins: 0, draws: 0 };
      return {
        ...prev,
        h2hStats: {
          ...cur,
          [field]: Math.max(0, (cur[field] || 0) + delta),
        },
      };
    });
  };

  return (
    <div className="w-full rounded-2xl bg-slate-950/90 border border-white/10 p-3 sm:p-4 space-y-3 text-white shadow-lg">
      {/* Header & Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
        <div className="flex items-center gap-1 flex-wrap">
          <button
            type="button"
            onClick={() => setActiveTab('commentary')}
            className={cn(
              'px-2.5 py-1.5 rounded-xl text-[11px] font-black border flex items-center gap-1.5 cursor-pointer transition-all',
              activeTab === 'commentary'
                ? 'bg-emerald-600 border-emerald-400 text-white'
                : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
            )}
          >
            <MessageSquareText size={12} />
            <span>{lang === 'bn' ? 'কমেন্ট্রি' : 'Commentary'}</span>
          </button>

          {!isFootball && (
            <button
              type="button"
              onClick={() => setActiveTab('manhattan')}
              className={cn(
                'px-2.5 py-1.5 rounded-xl text-[11px] font-black border flex items-center gap-1.5 cursor-pointer transition-all',
                activeTab === 'manhattan'
                  ? 'bg-cyan-600 border-cyan-400 text-white'
                  : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
              )}
            >
              <BarChart3 size={12} />
              <span>{lang === 'bn' ? 'ম্যানহাটন চার্ট' : 'Manhattan'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveTab('h2h')}
            className={cn(
              'px-2.5 py-1.5 rounded-xl text-[11px] font-black border flex items-center gap-1.5 cursor-pointer transition-all',
              activeTab === 'h2h'
                ? 'bg-indigo-600 border-indigo-400 text-white'
                : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
            )}
          >
            <Swords size={12} />
            <span>{lang === 'bn' ? 'হেড-টু-হেড (H2H)' : 'Head-to-Head'}</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          {activeTab === 'commentary' && !isFootball && (
            <button
              type="button"
              onClick={() => setOnlyHighlights((prev) => !prev)}
              className={cn(
                'px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer transition-all',
                onlyHighlights
                  ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                  : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
              )}
            >
              {lang === 'bn' ? 'শুধু ৪/৬/উইকেট' : '4s / 6s / W Only'}
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="text-[10px] font-bold text-slate-400 hover:text-white px-1.5 py-0.5 cursor-pointer"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: BALL-BY-BALL COMMENTARY */}
      {activeTab === 'commentary' && (
        <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
          {filteredCommentary.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400 italic">
              {lang === 'bn'
                ? 'এখনও কোনো বল বা ইভেন্ট কমেন্ট্রি তৈরি হয়নি'
                : 'No commentary events recorded yet'}
            </div>
          ) : (
            filteredCommentary.map((item) => (
              <div
                key={item.id}
                className="flex items-start gap-2.5 px-2.5 py-2 rounded-xl bg-white/[0.04] border border-white/5 hover:border-white/15 transition-colors"
              >
                <span className="font-mono text-[10px] font-bold text-slate-400 pt-1 w-9 shrink-0">
                  {item.overLabel}
                </span>
                <span
                  className={cn(
                    'w-7 h-7 rounded-lg font-mono text-xs font-black flex items-center justify-center shrink-0 border',
                    item.badgeTone === 'wicket' && 'bg-rose-500/25 border-rose-400/60 text-rose-200',
                    item.badgeTone === 'six' && 'bg-amber-500/25 border-amber-400/60 text-amber-200',
                    item.badgeTone === 'four' && 'bg-emerald-500/25 border-emerald-400/60 text-emerald-200',
                    item.badgeTone === 'extra' && 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200',
                    item.badgeTone === 'dot' && 'bg-slate-800 border-slate-700 text-slate-300',
                    item.badgeTone === 'run' && 'bg-indigo-500/20 border-indigo-400/40 text-indigo-200'
                  )}
                >
                  {item.badge}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-white leading-snug">{item.headline}</div>
                  <div className="text-[10px] font-mono text-slate-400 mt-0.5">{item.detail}</div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 2: MANHATTAN OVER-BY-OVER CHART */}
      {activeTab === 'manhattan' && !isFootball && (
        <div className="space-y-2.5">
          {manhattanBars.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400 italic">
              {lang === 'bn'
                ? 'ওভার অনুযায়ী চার্ট দেখার জন্য স্কোরিং শুরু করুন'
                : 'Start scoring to populate the Manhattan over-by-over chart'}
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between text-[10px] text-slate-400 px-1">
                <span>
                  {lang === 'bn' ? 'প্রতি ওভারে সংগৃহীত রান' : 'Runs Scored Per Over'}
                </span>
                <span className="text-rose-400 font-bold">● = Wicket</span>
              </div>
              <div className="h-44 flex items-end gap-1.5 overflow-x-auto pb-1 pt-5 px-2 rounded-xl bg-slate-900/70 border border-white/10">
                {manhattanBars.map((bar) => {
                  const pct = Math.max(8, Math.round((bar.runs / maxOverRuns) * 100));
                  return (
                    <div
                      key={`mh-ov-${bar.over}`}
                      className="flex flex-col items-center justify-end h-full min-w-[24px] flex-1 group"
                      title={`Over ${bar.over}: ${bar.runs} runs${bar.wickets ? `, ${bar.wickets} wkt` : ''}`}
                    >
                      {bar.wickets > 0 && (
                        <span className="mb-1 px-1 rounded-full bg-rose-500 text-white font-mono text-[8px] font-black leading-tight">
                          {bar.wickets}W
                        </span>
                      )}
                      <span className="text-[9px] font-mono font-bold text-slate-300 mb-0.5">
                        {bar.runs}
                      </span>
                      <div
                        style={{ height: `${pct}%` }}
                        className={cn(
                          'w-full max-w-[26px] rounded-t-md transition-all duration-300',
                          bar.wickets > 0
                            ? 'bg-gradient-to-t from-rose-600 to-rose-400'
                            : bar.runs >= 12
                              ? 'bg-gradient-to-t from-amber-600 to-amber-400'
                              : 'bg-gradient-to-t from-emerald-600 to-cyan-400'
                        )}
                      />
                      <span className="text-[9px] font-mono text-slate-400 mt-1">
                        {bar.over}
                      </span>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 3: HEAD-TO-HEAD (H2H) TRACKER */}
      {activeTab === 'h2h' && (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
              <div className="text-[10px] font-bold text-emerald-300 truncate">{s1}</div>
              <div className="text-xl font-black font-mono text-white my-0.5">{h2h.team1Wins}</div>
              <div className="flex items-center justify-center gap-1">
                <button
                  type="button"
                  onClick={() => updateH2H('team1Wins', -1)}
                  className="w-6 h-6 rounded bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                >
                  <Minus size={10} />
                </button>
                <button
                  type="button"
                  onClick={() => updateH2H('team1Wins', 1)}
                  className="w-6 h-6 rounded bg-emerald-600 hover:bg-emerald-500 flex items-center justify-center cursor-pointer"
                >
                  <Plus size={10} />
                </button>
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-slate-800/80 border border-white/10">
              <div className="text-[10px] font-bold text-slate-300">
                {lang === 'bn' ? 'ড্র / ফলাফলহীন' : 'Draw / NR'}
              </div>
              <div className="text-xl font-black font-mono text-slate-200 my-0.5">{h2h.draws}</div>
              <div className="flex items-center justify-center gap-1">
                <button
                  type="button"
                  onClick={() => updateH2H('draws', -1)}
                  className="w-6 h-6 rounded bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                >
                  <Minus size={10} />
                </button>
                <button
                  type="button"
                  onClick={() => updateH2H('draws', 1)}
                  className="w-6 h-6 rounded bg-slate-600 hover:bg-slate-500 flex items-center justify-center cursor-pointer"
                >
                  <Plus size={10} />
                </button>
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/25">
              <div className="text-[10px] font-bold text-cyan-300 truncate">{s2}</div>
              <div className="text-xl font-black font-mono text-white my-0.5">{h2h.team2Wins}</div>
              <div className="flex items-center justify-center gap-1">
                <button
                  type="button"
                  onClick={() => updateH2H('team2Wins', -1)}
                  className="w-6 h-6 rounded bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                >
                  <Minus size={10} />
                </button>
                <button
                  type="button"
                  onClick={() => updateH2H('team2Wins', 1)}
                  className="w-6 h-6 rounded bg-cyan-600 hover:bg-cyan-500 flex items-center justify-center cursor-pointer"
                >
                  <Plus size={10} />
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <div className="w-full h-2.5 rounded-full bg-slate-800 overflow-hidden flex">
              <div style={{ width: `${t1Pct}%` }} className="bg-emerald-500 h-full transition-all duration-300" />
              <div style={{ width: `${drawPct}%` }} className="bg-slate-500 h-full transition-all duration-300" />
              <div style={{ width: `${t2Pct}%` }} className="bg-cyan-500 h-full transition-all duration-300" />
            </div>
            <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
              <span>{s1} {h2hTotal > 0 ? `${t1Pct}%` : '0%'}</span>
              <button
                type="button"
                onClick={() =>
                  onUpdateMatch((prev) => ({
                    ...prev,
                    h2hStats: { team1Wins: 0, team2Wins: 0, draws: 0 },
                  }))
                }
                className="text-slate-400 hover:text-white inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw size={9} />
                <span>{lang === 'bn' ? 'রিসেট' : 'Reset'}</span>
              </button>
              <span>{s2} {h2hTotal > 0 ? `${t2Pct}%` : '0%'}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
