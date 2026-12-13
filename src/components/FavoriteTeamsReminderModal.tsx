import React, { useMemo, useState } from 'react';
import { Bell, BellRing, Plus, Star, Trash2, UserCheck, X } from 'lucide-react';
import { toast } from 'sonner';
import { MatchState, getFootballDisplayTeamName } from '../types';
import { formatMatchDateTimeDisplay } from './MatchCountdown';
import { cn } from '@/lib/utils';

interface FavoriteTeamsReminderModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: 'bn' | 'en';
  matches: MatchState[];
  favoriteTeams: string[];
  favoritePlayers: string[];
  remindedMatchIds: string[];
  onToggleFavoriteTeam: (team: string) => void;
  onToggleFavoritePlayer: (player: string) => void;
  onToggleMatchReminder: (matchId: string) => void;
  onSelectMatch: (matchId: string) => void;
}

export const FavoriteTeamsReminderModal: React.FC<FavoriteTeamsReminderModalProps> = ({
  isOpen,
  onClose,
  lang,
  matches,
  favoriteTeams,
  favoritePlayers,
  remindedMatchIds,
  onToggleFavoriteTeam,
  onToggleFavoritePlayer,
  onToggleMatchReminder,
  onSelectMatch
}) => {
  const [teamInput, setTeamInput] = useState('');
  const [playerInput, setPlayerInput] = useState('');

  const suggestedTeams = useMemo(() => {
    const set = new Set<string>();
    matches.forEach((m) => {
      const t1 = m.sport === 'football' ? getFootballDisplayTeamName(m.team1, 'Home') : (m.team1 || '').trim();
      const t2 = m.sport === 'football' ? getFootballDisplayTeamName(m.team2, 'Away') : (m.team2 || '').trim();
      if (t1 && t1 !== 'Team 1' && t1 !== 'Home') set.add(t1);
      if (t2 && t2 !== 'Team 2' && t2 !== 'Away') set.add(t2);
    });
    return Array.from(set).slice(0, 14);
  }, [matches]);

  const upcomingList = useMemo(
    () => matches.filter((m) => !m.isFinished && (m.isUpcoming || m.sectionOverride === 'upcoming')),
    [matches]
  );

  if (!isOpen) return null;

  const favTeamLower = new Set(favoriteTeams.map((t) => t.trim().toLowerCase()));
  const favPlayerLower = new Set(favoritePlayers.map((p) => p.trim().toLowerCase()));
  const remindedSet = new Set(remindedMatchIds);

  const handleAddTeam = () => {
    const clean = teamInput.trim();
    if (!clean) return;
    if (!favTeamLower.has(clean.toLowerCase())) {
      onToggleFavoriteTeam(clean);
      toast.success(lang === 'bn' ? `⭐ "${clean}" প্রিয় দলে যুক্ত হয়েছে` : `⭐ Added "${clean}" to favorite teams`);
    }
    setTeamInput('');
  };

  const handleAddPlayer = () => {
    const clean = playerInput.trim();
    if (!clean) return;
    if (!favPlayerLower.has(clean.toLowerCase())) {
      onToggleFavoritePlayer(clean);
      toast.success(lang === 'bn' ? `⭐ "${clean}" প্রিয় খেলোয়াড়ে যুক্ত হয়েছে` : `⭐ Added "${clean}" to favorite players`);
    }
    setPlayerInput('');
  };

  return (
    <div
      className="fixed inset-0 z-[150] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[88vh] overflow-y-auto rounded-2xl bg-slate-950 border border-slate-800 shadow-2xl p-4 sm:p-5 space-y-4 text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <BellRing size={18} className="text-amber-400 shrink-0" />
            <div>
              <h3 className="text-sm sm:text-base font-bold text-white">
                {lang === 'bn' ? 'প্রিয় দল, খেলোয়াড় ও ম্যাচ রিমাইন্ডার' : 'Favorite Teams, Players & Match Reminders'}
              </h3>
              <p className="text-[11px] text-slate-400">
                {lang === 'bn'
                  ? 'ম্যাচ শুরুর ১৫ মিনিট আগে, টস বা ম্যাচ লাইভ হলেই সাউন্ড ও ভয়েস অ্যালার্ট পাবেন'
                  : 'Get automatic voice & sound alerts 15 mins before start and when toss/match goes live'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-white cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Favorite Teams Section */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
              <Star size={13} className="fill-amber-400 text-amber-400" />
              <span>{lang === 'bn' ? `প্রিয় দল (${favoriteTeams.length})` : `Favorite Teams (${favoriteTeams.length})`}</span>
            </span>
          </div>

          <div className="flex gap-1.5">
            <input
              type="text"
              value={teamInput}
              onChange={(e) => setTeamInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleAddTeam()}
              placeholder={lang === 'bn' ? 'দলের নাম লিখুন (যেমন: Bangladesh, India)' : 'Add team name (e.g. Bangladesh, India)'}
              className="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
            />
            <button
              type="button"
              onClick={handleAddTeam}
              className="px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
            >
              <Plus size={13} />
              <span>{lang === 'bn' ? 'যুক্ত' : 'Add'}</span>
            </button>
          </div>

          {favoriteTeams.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {favoriteTeams.map((team) => (
                <button
                  key={`fav-team-${team}`}
                  type="button"
                  onClick={() => onToggleFavoriteTeam(team)}
                  className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/50 text-amber-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:bg-rose-500/20 hover:border-rose-400/50 hover:text-rose-200 transition-colors"
                  title={lang === 'bn' ? 'সরাতে ক্লিক করুন' : 'Click to remove'}
                >
                  <Star size={11} className="fill-amber-400 text-amber-400" />
                  <span>{team}</span>
                  <Trash2 size={11} className="opacity-70" />
                </button>
              ))}
            </div>
          )}

          {suggestedTeams.length > 0 && (
            <div className="space-y-1">
              <div className="text-[11px] text-slate-400">
                {lang === 'bn' ? 'তালিকার দল থেকে এক ক্লিকে ফলো করুন:' : 'Quick-follow teams from current matches:'}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {suggestedTeams.map((team) => {
                  const active = favTeamLower.has(team.toLowerCase());
                  return (
                    <button
                      key={`sug-team-${team}`}
                      type="button"
                      onClick={() => onToggleFavoriteTeam(team)}
                      className={cn(
                        'px-2 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors',
                        active
                          ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                          : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                      )}
                    >
                      <Star size={10} className={active ? 'fill-amber-400 text-amber-400' : 'text-slate-500'} />
                      <span>{team}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Favorite Players Section */}
        <div className="space-y-2 pt-3 border-t border-slate-800">
          <div className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
            <UserCheck size={13} className="text-emerald-400" />
            <span>{lang === 'bn' ? `প্রিয় খেলোয়াড় (${favoritePlayers.length})` : `Favorite Players (${favoritePlayers.length})`}</span>
          </div>
          <div className="flex gap-1.5">
            <input
              type="text"
              value={playerInput}
              onChange={(e) => setPlayerInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleAddPlayer()}
              placeholder={lang === 'bn' ? 'খেলোয়াড়ের নাম লিখুন (যেমন: Babar Azam, Litton)' : 'Add player name (e.g. Babar Azam, Kohli)'}
              className="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-emerald-400"
            />
            <button
              type="button"
              onClick={handleAddPlayer}
              className="px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
            >
              <Plus size={13} />
              <span>{lang === 'bn' ? 'যুক্ত' : 'Add'}</span>
            </button>
          </div>
          {favoritePlayers.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {favoritePlayers.map((pl) => (
                <button
                  key={`fav-player-${pl}`}
                  type="button"
                  onClick={() => onToggleFavoritePlayer(pl)}
                  className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:bg-rose-500/20 hover:border-rose-400/50 hover:text-rose-200 transition-colors"
                >
                  <span>{pl}</span>
                  <Trash2 size={11} className="opacity-70" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Upcoming Matches Reminder Toggles */}
        <div className="space-y-2 pt-3 border-t border-slate-800">
          <div className="text-xs font-bold text-cyan-300 flex items-center gap-1.5">
            <Bell size={13} className="text-cyan-400" />
            <span>{lang === 'bn' ? `আপকামিং ম্যাচ রিমাইন্ডার (${upcomingList.length})` : `Upcoming Match Reminders (${upcomingList.length})`}</span>
          </div>

          {upcomingList.length === 0 ? (
            <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 text-xs text-slate-400">
              {lang === 'bn' ? 'বর্তমানে কোনো আপকামিং ম্যাচ নেই।' : 'No upcoming matches scheduled right now.'}
            </div>
          ) : (
            <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
              {upcomingList.map((m) => {
                const isSet =
                  remindedSet.has(m.id) ||
                  favTeamLower.has((m.team1 || '').trim().toLowerCase()) ||
                  favTeamLower.has((m.team2 || '').trim().toLowerCase());
                const dt = formatMatchDateTimeDisplay(m.matchStartTime, m.matchStartTimeIso, lang, m.matchDate);
                return (
                  <div
                    key={`rem-match-${m.id}`}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-900/80 border border-slate-800"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectMatch(m.id);
                        onClose();
                      }}
                      className="text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <div className="text-xs font-bold text-white truncate">
                        {m.sport === 'football' ? '⚽' : '🏏'} {m.team1} vs {m.team2}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 truncate">
                        {dt.fullDateTimeStr}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => onToggleMatchReminder(m.id)}
                      className={cn(
                        'px-2.5 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0 transition-colors',
                        isSet
                          ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                          : 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
                      )}
                    >
                      {isSet ? <BellRing size={12} /> : <Bell size={12} />}
                      <span>{isSet ? (lang === 'bn' ? 'রিমাইন্ডার অন' : 'Active') : (lang === 'bn' ? 'অ্যালার্ট দিন' : 'Remind')}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
