import React, { useState, useRef, useEffect } from 'react';
import {
  ChevronDown,
  Zap,
  Globe,
  Share2,
  Trash2,
  RefreshCw,
  ArrowLeftRight,
  Ticket,
  Clock,
  CheckCircle2,
  Radio,
  Shield,
  Pin,
  ImageDown,
  Tv
} from 'lucide-react';
import { toast } from 'sonner';
import { MatchState, getShortTeamName } from '../types';
import { exportMatchScorecardPng } from '../utils/scorecardPngExport';
import { cn } from '@/lib/utils';

interface MatchQuickActionMenuProps {
  match: MatchState;
  lang: 'bn' | 'en';
  currentSection: 'live' | 'upcoming' | 'finished';
  onUpdateMatch: (updater: (prev: MatchState) => MatchState) => void;
  onMoveSection: (section: 'live' | 'upcoming' | 'finished') => void;
  onSyncLive?: () => void;
  onShare?: () => void;
  onDelete?: () => void;
  onSwapStrike?: () => void;
  onSwitchBattingTeam?: () => void;
  onLinkBetSlip?: () => void;
  onToggleCricfyTv?: () => void;
  isProtected?: boolean;
  compact?: boolean;
}

export const MatchQuickActionMenu: React.FC<MatchQuickActionMenuProps> = ({
  match,
  lang,
  currentSection,
  onUpdateMatch,
  onMoveSection,
  onSyncLive,
  onShare,
  onDelete,
  onSwapStrike,
  onSwitchBattingTeam,
  onLinkBetSlip,
  onToggleCricfyTv,
  isProtected,
  compact = false
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen]);

  const isFootball = match.sport === 'football';
  const shortT1 = getShortTeamName(match.team1 || 'Team 1', 'T1');
  const shortT2 = getShortTeamName(match.team2 || 'Team 2', 'T2');

  const applyQuickCricketScore = (addRuns: number, isWicket = false) => {
    onUpdateMatch((prev) => {
      const bpo = prev.format === '100' ? 5 : 6;
      const nextScore = Math.max(0, (prev.score || 0) + addRuns);
      const maxW = prev.maxWickets ?? 10;
      const nextWickets = isWicket ? Math.min(maxW, (prev.wickets || 0) + 1) : (prev.wickets || 0);
      const nextBalls = (prev.balls || 0) + 1;
      const ovStr = `${Math.floor(nextBalls / bpo)}.${nextBalls % bpo}`;
      const scoreFormatted = `${nextScore}/${nextWickets} (${ovStr})`;
      const isT2Bat =
        Boolean(prev.battingTeam) &&
        prev.battingTeam.toLowerCase() === (prev.team2 || '').toLowerCase();
      const tok = isWicket ? 'W' : String(addRuns);
      return {
        ...prev,
        isUpcoming: false,
        isFinished: false,
        sectionOverride: 'live',
        score: nextScore,
        wickets: nextWickets,
        balls: nextBalls,
        liveRecentBalls: [...(prev.liveRecentBalls || []).slice(-23), tok],
        liveBallEvent: tok,
        team1Score: !isT2Bat ? scoreFormatted : prev.team1Score,
        team2Score: isT2Bat ? scoreFormatted : prev.team2Score,
      };
    });
    toast.success(
      isWicket
        ? (lang === 'bn' ? '⚡ উইকেট আপডেট হয়েছে' : '⚡ Wicket updated')
        : (lang === 'bn' ? `⚡ +${addRuns} রান আপডেট হয়েছে` : `⚡ +${addRuns} run(s) updated`)
    );
  };

  const applyQuickFormat = (fmt: '10' | '20' | '50' | 'test', maxOv: number) => {
    onUpdateMatch((prev) => ({
      ...prev,
      format: fmt,
      maxOvers: maxOv
    }));
    toast.success(
      lang === 'bn'
        ? `ফরম্যাট পরিবর্তিত: ${fmt === 'test' ? 'Test (90 Ov)' : fmt === '50' ? 'ODI (50 Ov)' : `T${fmt}`}`
        : `Format set to ${fmt === 'test' ? 'Test (90 Ov)' : fmt === '50' ? 'ODI (50 Ov)' : `T${fmt}`}`
    );
    setIsOpen(false);
  };

  const applyQuickFootballGoal = (teamNum: 1 | 2) => {
    onUpdateMatch((prev) => {
      const s1 = (prev.footballScore1 ?? 0) + (teamNum === 1 ? 1 : 0);
      const s2 = (prev.footballScore2 ?? 0) + (teamNum === 2 ? 1 : 0);
      const nextMin =
        !prev.footballMinute ||
        String(prev.footballMinute).toLowerCase() === 'upcoming' ||
        String(prev.footballMinute).toUpperCase() === 'FT'
          ? "65'"
          : prev.footballMinute;
      const nextPeriod =
        !prev.footballPeriod ||
        String(prev.footballPeriod).toLowerCase() === 'not started' ||
        String(prev.footballPeriod).toUpperCase() === 'FT'
          ? '2H'
          : prev.footballPeriod;
      return {
        ...prev,
        isUpcoming: false,
        isFinished: false,
        sectionOverride: 'live',
        footballScore1: s1,
        footballScore2: s2,
        footballMinute: nextMin,
        footballPeriod: nextPeriod,
        liveStatusText: `${prev.team1} ${s1} - ${s2} ${prev.team2} (${nextMin})`,
      };
    });
    toast.success(
      lang === 'bn'
        ? `⚽ গোল যোগ হয়েছে: ${teamNum === 1 ? shortT1 : shortT2} (+1)`
        : `⚽ Goal added for ${teamNum === 1 ? shortT1 : shortT2} (+1)`
    );
  };

  const applyQuickFootballPeriod = (p: '1H' | 'HT' | '2H' | 'FT') => {
    onUpdateMatch((prev) => {
      const curMin = String(prev.footballMinute || '');
      const needsMin =
        !curMin ||
        curMin.toLowerCase() === 'upcoming' ||
        curMin.toUpperCase() === 'FT' ||
        curMin.toUpperCase() === 'HT';
      const nextMin = p === 'HT' ? 'HT' : p === 'FT' ? 'FT' : (needsMin ? (p === '1H' ? "25'" : "70'") : curMin);
      return {
        ...prev,
        isUpcoming: false,
        isFinished: p === 'FT',
        sectionOverride: p === 'FT' ? 'finished' : 'live',
        footballPeriod: p,
        footballMinute: nextMin,
        liveStatusText: `${p} • ${prev.team1} ${prev.footballScore1 ?? 0} - ${prev.footballScore2 ?? 0} ${prev.team2}`,
      };
    });
    toast.success(lang === 'bn' ? `ম্যাচের অবস্থা: ${p}` : `Period updated to ${p}`);
    setIsOpen(false);
  };

  const applyQuickDramaEvent = (kind: 'review' | 'catch_drop' | 'appeal') => {
    const labelMap = {
      review: lang === 'bn' ? 'Review 🔍' : 'Review 🔍',
      catch_drop: lang === 'bn' ? 'Catch Drop 🧤' : 'Catch Drop 🧤',
      appeal: lang === 'bn' ? 'Appeal 🗣️' : 'Appeal 🗣️',
    };
    const label = labelMap[kind];
    onUpdateMatch((prev) => ({
      ...prev,
      liveDramaEvent: kind,
      liveDramaEventAt: Date.now(),
      liveDramaText: label,
      liveBallEvent: prev.sport === 'football' ? prev.liveBallEvent : label,
    }));
    setIsOpen(false);
  };

  return (
    <div
      ref={menuRef}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      className="relative inline-block text-left z-30"
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen((prev) => !prev);
        }}
        className={cn(
          'inline-flex items-center gap-1 rounded-xl border font-black cursor-pointer transition-all duration-200 select-none active:scale-95',
          compact ? 'px-1.5 h-6 text-[9px]' : 'px-2.5 py-1 text-[11px]',
          isOpen
            ? 'bg-cyan-500/30 border-cyan-400 text-white shadow-md shadow-cyan-500/25'
            : 'bg-slate-800/90 hover:bg-slate-700/90 border-white/15 hover:border-cyan-400/50 text-cyan-200 hover:text-white'
        )}
        title={lang === 'bn' ? 'কুইক অ্যাকশন মেনু (তাৎক্ষণিক আপডেট)' : 'Quick Action Menu (Instant Updates)'}
      >
        <Zap size={compact ? 10 : 12} className="text-amber-300 shrink-0" />
        {!compact && <span>{lang === 'bn' ? 'কুইক' : 'Actions'}</span>}
        <ChevronDown
          size={compact ? 10 : 12}
          className={cn('transition-transform duration-200', isOpen && 'rotate-180')}
        />
      </button>

      {isOpen && (
        <div
          className={cn(
            'absolute right-0 mt-1.5 w-60 rounded-2xl bg-slate-950/98 backdrop-blur-xl border border-cyan-500/35 shadow-[0_18px_45px_rgba(0,0,0,0.75)] p-2 z-50 space-y-2 origin-top-right animate-in fade-in zoom-in-95 duration-150'
          )}
        >
          {/* Section / Match Status Switcher */}
          <div>
            <div className="px-1.5 pb-1 text-[9px] font-black uppercase tracking-wider text-slate-400">
              {lang === 'bn' ? 'ম্যাচ স্ট্যাটাস পরিবর্তন' : 'Instant Match State'}
            </div>
            <div className="grid grid-cols-3 gap-1">
              <button
                type="button"
                onClick={() => {
                  onMoveSection('live');
                  setIsOpen(false);
                }}
                className={cn(
                  'py-1.5 px-1 rounded-lg text-[10px] font-black border flex items-center justify-center gap-1 cursor-pointer transition-all',
                  currentSection === 'live'
                    ? 'bg-rose-500/25 border-rose-400 text-rose-200 shadow-xs'
                    : 'bg-white/5 hover:bg-rose-500/15 border-white/10 text-slate-300 hover:text-rose-200'
                )}
              >
                <Radio size={10} />
                <span>{lang === 'bn' ? 'লাইভ' : 'Live'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onMoveSection('upcoming');
                  setIsOpen(false);
                }}
                className={cn(
                  'py-1.5 px-1 rounded-lg text-[10px] font-black border flex items-center justify-center gap-1 cursor-pointer transition-all',
                  currentSection === 'upcoming'
                    ? 'bg-amber-500/25 border-amber-400 text-amber-200 shadow-xs'
                    : 'bg-white/5 hover:bg-amber-500/15 border-white/10 text-slate-300 hover:text-amber-200'
                )}
              >
                <Clock size={10} />
                <span>{lang === 'bn' ? 'আসন্ন' : 'Upc'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onMoveSection('finished');
                  setIsOpen(false);
                }}
                className={cn(
                  'py-1.5 px-1 rounded-lg text-[10px] font-black border flex items-center justify-center gap-1 cursor-pointer transition-all',
                  currentSection === 'finished'
                    ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200 shadow-xs'
                    : 'bg-white/5 hover:bg-emerald-500/15 border-white/10 text-slate-300 hover:text-emerald-200'
                )}
              >
                <CheckCircle2 size={10} />
                <span>{lang === 'bn' ? 'সমাপ্ত' : 'Finish'}</span>
              </button>
            </div>
          </div>

          {/* Sport-specific instant updates */}
          {isFootball ? (
            <div className="pt-1.5 border-t border-white/10 space-y-1.5">
              <div className="px-1.5 text-[9px] font-black uppercase tracking-wider text-slate-400">
                {lang === 'bn' ? 'তাৎক্ষণিক গোল ও সময়' : 'Quick Goal & Period'}
              </div>
              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() => applyQuickFootballGoal(1)}
                  className="py-1 px-2 rounded-lg bg-blue-500/20 hover:bg-blue-500/35 border border-blue-400/40 text-blue-200 text-[10px] font-black cursor-pointer transition-all truncate"
                >
                  +1 ⚽ {shortT1}
                </button>
                <button
                  type="button"
                  onClick={() => applyQuickFootballGoal(2)}
                  className="py-1 px-2 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/40 text-cyan-200 text-[10px] font-black cursor-pointer transition-all truncate"
                >
                  +1 ⚽ {shortT2}
                </button>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {(['1H', 'HT', '2H', 'FT'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => applyQuickFootballPeriod(p)}
                    className={cn(
                      'py-1 rounded-md text-[10px] font-black border cursor-pointer transition-all',
                      match.footballPeriod === p
                        ? 'bg-blue-600 border-blue-400 text-white'
                        : 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-300'
                    )}
                  >
                    {p}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => applyQuickDramaEvent('review')}
                className="w-full py-1 px-2 rounded-lg bg-sky-500/15 hover:bg-sky-500/30 border border-sky-400/35 text-sky-200 text-[10px] font-black cursor-pointer transition-all"
              >
                🔍 {lang === 'bn' ? 'VAR / রিভিউ অ্যালার্ট' : 'VAR / Review Alert'}
              </button>
            </div>
          ) : (
            <div className="pt-1.5 border-t border-white/10 space-y-1.5">
              <div className="px-1.5 text-[9px] font-black uppercase tracking-wider text-slate-400">
                {lang === 'bn' ? 'কুইক স্কোর ও ফরম্যাট' : 'Quick Score & Format'}
              </div>
              <div className="grid grid-cols-5 gap-1">
                {[
                  { label: '+0', runs: 0, w: false, cls: 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-white/10' },
                  { label: '+1', runs: 1, w: false, cls: 'bg-emerald-500/15 hover:bg-emerald-500/30 text-emerald-200 border-emerald-500/30' },
                  { label: '+4', runs: 4, w: false, cls: 'bg-cyan-500/20 hover:bg-cyan-500/35 text-cyan-200 border-cyan-400/40' },
                  { label: '+6', runs: 6, w: false, cls: 'bg-indigo-500/20 hover:bg-indigo-500/35 text-indigo-200 border-indigo-400/40' },
                  { label: 'W', runs: 0, w: true, cls: 'bg-rose-500/20 hover:bg-rose-500/35 text-rose-200 border-rose-400/40' },
                ].map((btn) => (
                  <button
                    key={btn.label}
                    type="button"
                    onClick={() => applyQuickCricketScore(btn.runs, btn.w)}
                    className={cn(
                      'py-1 rounded-md text-[10px] font-mono font-black border cursor-pointer transition-all active:scale-95',
                      btn.cls
                    )}
                  >
                    {btn.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-1">
                <button
                  type="button"
                  onClick={() => applyQuickDramaEvent('review')}
                  className="py-1 px-1 rounded-md text-[9px] font-black border bg-sky-500/15 hover:bg-sky-500/30 text-sky-200 border-sky-400/35 cursor-pointer transition-all active:scale-95 truncate"
                >
                  🔍 {lang === 'bn' ? 'রিভিউ' : 'Review'}
                </button>
                <button
                  type="button"
                  onClick={() => applyQuickDramaEvent('catch_drop')}
                  className="py-1 px-1 rounded-md text-[9px] font-black border bg-orange-500/15 hover:bg-orange-500/30 text-orange-200 border-orange-400/35 cursor-pointer transition-all active:scale-95 truncate"
                >
                  🧤 {lang === 'bn' ? 'ড্রপ' : 'Drop'}
                </button>
                <button
                  type="button"
                  onClick={() => applyQuickDramaEvent('appeal')}
                  className="py-1 px-1 rounded-md text-[9px] font-black border bg-violet-500/15 hover:bg-violet-500/30 text-violet-200 border-violet-400/35 cursor-pointer transition-all active:scale-95 truncate"
                >
                  🗣️ {lang === 'bn' ? 'আপিল' : 'Appeal'}
                </button>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {([
                  { fmt: '10' as const, ov: 10, lbl: 'T10' },
                  { fmt: '20' as const, ov: 20, lbl: 'T20' },
                  { fmt: '50' as const, ov: 50, lbl: 'ODI' },
                  { fmt: 'test' as const, ov: 90, lbl: 'TEST' },
                ]).map((f) => (
                  <button
                    key={f.fmt}
                    type="button"
                    onClick={() => applyQuickFormat(f.fmt, f.ov)}
                    className={cn(
                      'py-1 rounded-md text-[9px] font-black border cursor-pointer transition-all',
                      match.format === f.fmt
                        ? 'bg-emerald-600 border-emerald-400 text-white'
                        : 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-300'
                    )}
                  >
                    {f.lbl}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Action Rows */}
          <div className="pt-1.5 border-t border-white/10 flex flex-col gap-1">
            {onSyncLive && (
              <button
                type="button"
                onClick={() => {
                  onSyncLive();
                  setIsOpen(false);
                }}
                className="w-full px-2 py-1.5 rounded-lg bg-white/5 hover:bg-cyan-500/20 text-left text-[11px] font-bold text-cyan-200 flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Globe size={12} className="text-cyan-400 shrink-0" />
                <span>{lang === 'bn' ? 'লাইভ লিংক সিঙ্ক করুন' : 'Sync Live Feed Now'}</span>
              </button>
            )}

            {!isFootball && onSwapStrike && (
              <button
                type="button"
                onClick={() => {
                  onSwapStrike();
                  setIsOpen(false);
                }}
                className="w-full px-2 py-1.5 rounded-lg bg-white/5 hover:bg-indigo-500/20 text-left text-[11px] font-bold text-indigo-200 flex items-center gap-2 cursor-pointer transition-colors"
              >
                <RefreshCw size={12} className="text-indigo-400 shrink-0" />
                <span>{lang === 'bn' ? 'স্ট্রাইক বদল করুন' : 'Swap Strike'}</span>
              </button>
            )}

            {!isFootball && onSwitchBattingTeam && (
              <button
                type="button"
                onClick={() => {
                  onSwitchBattingTeam();
                  setIsOpen(false);
                }}
                className="w-full px-2 py-1.5 rounded-lg bg-white/5 hover:bg-emerald-500/20 text-left text-[11px] font-bold text-emerald-200 flex items-center gap-2 cursor-pointer transition-colors"
              >
                <ArrowLeftRight size={12} className="text-emerald-400 shrink-0" />
                <span>{lang === 'bn' ? 'ব্যাটিং দল পরিবর্তন করুন' : 'Switch Batting Innings'}</span>
              </button>
            )}

            {onLinkBetSlip && (
              <button
                type="button"
                onClick={() => {
                  onLinkBetSlip();
                  setIsOpen(false);
                }}
                className="w-full px-2 py-1.5 rounded-lg bg-white/5 hover:bg-indigo-500/20 text-left text-[11px] font-bold text-indigo-200 flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Ticket size={12} className="text-indigo-400 shrink-0" />
                <span>{lang === 'bn' ? 'বেট স্লিপে লিংক করুন' : 'Link to Bet Slip'}</span>
              </button>
            )}

            {onToggleCricfyTv && (
              <button
                type="button"
                onClick={() => {
                  onToggleCricfyTv();
                  setIsOpen(false);
                }}
                className="w-full px-2 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-left text-[11px] font-bold text-rose-200 flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Tv size={12} className="text-rose-400 shrink-0" />
                <span>{lang === 'bn' ? '📺 Cricfy TV লাইভ ম্যাচ দেখুন' : '📺 Watch on Cricfy TV'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                const nextPinned = !match.isPinned;
                onUpdateMatch((prev) => ({ ...prev, isPinned: nextPinned }));
                toast.success(
                  nextPinned
                    ? (lang === 'bn' ? '📌 ম্যাচটি সবার উপরে পিন করা হয়েছে' : '📌 Match pinned to top')
                    : (lang === 'bn' ? 'ম্যাচ পিন সরানো হয়েছে' : 'Match unpinned')
                );
                setIsOpen(false);
              }}
              className="w-full px-2 py-1.5 rounded-lg bg-white/5 hover:bg-amber-500/20 text-left text-[11px] font-bold text-amber-200 flex items-center gap-2 cursor-pointer transition-colors"
            >
              <Pin size={12} className={cn('shrink-0', match.isPinned ? 'text-amber-400 fill-amber-400' : 'text-amber-400')} />
              <span>
                {match.isPinned
                  ? (lang === 'bn' ? 'আনপিন করুন' : 'Unpin Match')
                  : (lang === 'bn' ? 'ম্যাচ পিন করুন (সবার উপরে)' : 'Pin Match to Top')}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                exportMatchScorecardPng(match, lang);
                setIsOpen(false);
              }}
              className="w-full px-2 py-1.5 rounded-lg bg-white/5 hover:bg-cyan-500/20 text-left text-[11px] font-bold text-cyan-200 flex items-center gap-2 cursor-pointer transition-colors"
            >
              <ImageDown size={12} className="text-cyan-400 shrink-0" />
              <span>{lang === 'bn' ? 'স্কোরকার্ড PNG ইমেজ ডাউনলোড' : 'Download Scorecard PNG'}</span>
            </button>

            {onShare && (
              <button
                type="button"
                onClick={() => {
                  onShare();
                  setIsOpen(false);
                }}
                className="w-full px-2 py-1.5 rounded-lg bg-white/5 hover:bg-emerald-500/20 text-left text-[11px] font-bold text-emerald-200 flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Share2 size={12} className="text-emerald-400 shrink-0" />
                <span>{lang === 'bn' ? 'স্কোর কপি ও শেয়ার করুন' : 'Copy & Share Score'}</span>
              </button>
            )}

            {onDelete && !isProtected ? (
              <button
                type="button"
                onClick={() => {
                  onDelete();
                  setIsOpen(false);
                }}
                className="w-full px-2 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/25 text-left text-[11px] font-bold text-rose-300 flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Trash2 size={12} className="text-rose-400 shrink-0" />
                <span>{lang === 'bn' ? 'ম্যাচ ডিলিট করুন' : 'Delete Match'}</span>
              </button>
            ) : isProtected ? (
              <div className="w-full px-2 py-1 rounded-lg bg-amber-500/10 text-[10px] font-bold text-amber-300/90 flex items-center gap-1.5">
                <Shield size={11} className="text-amber-400 shrink-0" />
                <span>{lang === 'bn' ? 'সুরক্ষিত ডিফল্ট ম্যাচ' : 'Protected Default Match'}</span>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
};
