// Web Audio + Web Speech Commentary + Browser Notification utilities for .score

export type MatchChimeKind =
  | 'four'
  | 'six'
  | 'wicket'
  | 'goal'
  | 'milestone'
  | 'fifty'
  | 'century'
  | 'hat_trick'
  | 'red_card'
  | 'review'
  | 'catch_drop'
  | 'appeal'
  | 'run';

let sharedAudioCtx: AudioContext | null = null;
let autoUnlockInstalled = false;
let cachedVoices: SpeechSynthesisVoice[] = [];
let speakTimerId: number | null = null;
let lastSpokenKey = '';
let lastSpokenAt = 0;

function refreshSpeechVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  try {
    const list = window.speechSynthesis.getVoices();
    if (Array.isArray(list) && list.length > 0) {
      cachedVoices = list;
    }
    return cachedVoices;
  } catch {
    return [];
  }
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new Ctx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function installAudioAutoUnlock(): void {
  if (typeof window === 'undefined' || autoUnlockInstalled) return;
  autoUnlockInstalled = true;

  if ('speechSynthesis' in window) {
    refreshSpeechVoices();
    try {
      window.speechSynthesis.addEventListener?.('voiceschanged', refreshSpeechVoices);
    } catch {}
  }

  const unlock = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    refreshSpeechVoices();
  };

  window.addEventListener('pointerdown', unlock, { passive: true, once: false });
  window.addEventListener('touchstart', unlock, { passive: true, once: false });
  window.addEventListener('keydown', unlock, { passive: true, once: false });
}

installAudioAutoUnlock();

export function playMatchChime(kind: MatchChimeKind): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const playNote = (
      freq: number,
      startOffset: number,
      duration: number,
      type: OscillatorType = 'triangle',
      gainPeak = 0.09
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(gainPeak, now + startOffset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    if (kind === 'hat_trick') {
      // Triple-strike stadium fanfare for Hat-trick
      playNote(587.33, 0, 0.11, 'triangle', 0.1);
      playNote(783.99, 0.12, 0.11, 'triangle', 0.11);
      playNote(1046.5, 0.24, 0.16, 'triangle', 0.12);
      playNote(1318.51, 0.38, 0.34, 'sine', 0.11);
    } else if (kind === 'century') {
      // Grand 5-note championship fanfare for 100+
      playNote(523.25, 0, 0.1, 'triangle', 0.09);
      playNote(659.25, 0.09, 0.1, 'triangle', 0.09);
      playNote(783.99, 0.18, 0.12, 'triangle', 0.1);
      playNote(1046.5, 0.29, 0.18, 'sine', 0.11);
      playNote(1318.51, 0.43, 0.32, 'sine', 0.1);
    } else if (kind === 'fifty' || kind === 'milestone') {
      // Warm celebratory 3-note arpeggio for 50 / milestone
      playNote(523.25, 0, 0.11, 'triangle', 0.09);
      playNote(659.25, 0.1, 0.12, 'triangle', 0.09);
      playNote(1046.5, 0.21, 0.26, 'sine', 0.1);
    } else if (kind === 'six' || kind === 'goal') {
      playNote(523.25, 0, 0.14, 'triangle', 0.09);
      playNote(659.25, 0.09, 0.14, 'triangle', 0.09);
      playNote(783.99, 0.18, 0.22, 'triangle', 0.1);
      playNote(1046.5, 0.28, 0.3, 'sine', 0.09);
    } else if (kind === 'four') {
      playNote(587.33, 0, 0.12, 'triangle', 0.09);
      playNote(880.0, 0.1, 0.22, 'sine', 0.09);
    } else if (kind === 'wicket' || kind === 'red_card') {
      playNote(440.0, 0, 0.13, 'sawtooth', 0.065);
      playNote(311.13, 0.12, 0.26, 'sawtooth', 0.06);
    } else if (kind === 'review') {
      // Suspenseful DRS / Third Umpire / VAR sonar cadence
      playNote(587.33, 0, 0.11, 'sine', 0.08);
      playNote(783.99, 0.12, 0.11, 'sine', 0.085);
      playNote(587.33, 0.24, 0.11, 'sine', 0.08);
      playNote(880.0, 0.36, 0.24, 'triangle', 0.09);
    } else if (kind === 'catch_drop') {
      // Dramatic descending slip-drop tone
      playNote(523.25, 0, 0.11, 'triangle', 0.085);
      playNote(392.0, 0.11, 0.13, 'triangle', 0.08);
      playNote(261.63, 0.23, 0.28, 'sine', 0.085);
    } else if (kind === 'appeal') {
      // Urgent rising umpire-appeal double strike
      playNote(659.25, 0, 0.09, 'triangle', 0.085);
      playNote(880.0, 0.1, 0.11, 'triangle', 0.095);
      playNote(1046.5, 0.21, 0.22, 'sine', 0.095);
    } else {
      playNote(660, 0, 0.07, 'sine', 0.03);
    }
  } catch {
    // Audio playback ignored when blocked by browser autoplay policy
  }
}

export function speakCommentary(
  text: string,
  lang: 'bn' | 'en' = 'en',
  englishFallback?: string,
  dedupKey?: string
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text.trim()) return;

  const now = Date.now();
  const normalizedKey = (dedupKey || text).trim();
  if (normalizedKey && normalizedKey === lastSpokenKey && now - lastSpokenAt < 1800) {
    return;
  }
  lastSpokenKey = normalizedKey;
  lastSpokenAt = now;

  try {
    const synth = window.speechSynthesis;
    if (speakTimerId !== null) {
      window.clearTimeout(speakTimerId);
      speakTimerId = null;
    }

    synth.cancel();

    const doSpeak = () => {
      try {
        const voices = refreshSpeechVoices();
        let spokenText = text.trim();
        const utter = new SpeechSynthesisUtterance();

        if (lang === 'bn') {
          const bnVoice = voices.find(
            (v) =>
              v.lang.toLowerCase().startsWith('bn') ||
              v.name.toLowerCase().includes('bengali') ||
              v.name.toLowerCase().includes('bangla')
          );
          if (bnVoice) {
            utter.voice = bnVoice;
            utter.lang = bnVoice.lang;
          } else if (englishFallback && englishFallback.trim()) {
            // Device lacks a Bengali TTS voice; speak clear English fallback instead of silent failure
            const enVoice = voices.find((v) => v.lang.toLowerCase().startsWith('en'));
            if (enVoice) utter.voice = enVoice;
            utter.lang = enVoice?.lang || 'en-US';
            spokenText = englishFallback.trim();
          } else {
            utter.lang = 'bn-BD';
          }
        } else {
          const enVoice = voices.find((v) => v.lang.toLowerCase().startsWith('en'));
          if (enVoice) utter.voice = enVoice;
          utter.lang = enVoice?.lang || 'en-US';
        }

        utter.text = spokenText;
        utter.rate = 1.04;
        utter.pitch = 1.02;
        utter.volume = 0.95;
        try {
          synth.resume();
        } catch {}
        synth.speak(utter);
      } catch {
        // Ignore speech synthesis errors
      }
    };

    // Short delay prevents Chrome/Android cancel() from eating the newly queued utterance
    speakTimerId = window.setTimeout(() => {
      speakTimerId = null;
      doSpeak();
    }, 45);
  } catch {
    // Ignore speech synthesis errors
  }
}

export async function requestMatchNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  try {
    return await Notification.requestPermission();
  } catch {
    return 'default';
  }
}

export function sendMatchNotification(title: string, body: string): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  try {
    new Notification(title, { body, silent: true });
  } catch {
    // Ignore notification restrictions
  }
}

export function announceCricketBallEvent(opts: {
  runs: number;
  isWicket: boolean;
  wicketType?: string;
  isExtra?: boolean;
  extraLabel?: string;
  score: number;
  wickets: number;
  battingTeam: string;
  lang: 'bn' | 'en';
  voiceEnabled: boolean;
  soundEnabled: boolean;
  notificationsEnabled: boolean;
}): void {
  const {
    runs,
    isWicket,
    wicketType,
    isExtra,
    score,
    wickets,
    battingTeam,
    lang,
    voiceEnabled,
    soundEnabled,
    notificationsEnabled
  } = opts;

  const isFour = !isWicket && !isExtra && runs === 4;
  const isSix = !isWicket && !isExtra && runs === 6;

  if (soundEnabled) {
    if (isWicket) playMatchChime('wicket');
    else if (isSix) playMatchChime('six');
    else if (isFour) playMatchChime('four');
    else if (runs > 0) playMatchChime('run');
  }

  // Only speak aloud on major ball events (Boundary 4/6 or Wicket) so routine dots/singles stay clean
  if (!isWicket && !isSix && !isFour) {
    return;
  }

  const bnText = isWicket
    ? `উইকেট! আউট! ${wicketType ? wicketType + '।' : ''} ${battingTeam} ${score} রানে ${wickets} উইকেট।`
    : isSix
      ? `বিশাল ছক্কা! ৬ রান! ${battingTeam} ${score} রানে ${wickets} উইকেট।`
      : `দারুণ বাউন্ডারি! চার রান! ${battingTeam} ${score} রানে ${wickets} উইকেট।`;

  const enText = isWicket
    ? `Wicket! Out! ${wicketType ? wicketType + '.' : ''} ${battingTeam} is ${score} for ${wickets}.`
    : isSix
      ? `Maximum! Six runs! ${battingTeam} ${score} for ${wickets}.`
      : `Boundary! Four runs! ${battingTeam} ${score} for ${wickets}.`;

  const spokenPrimary = lang === 'bn' ? bnText : enText;

  if (voiceEnabled) {
    speakCommentary(
      spokenPrimary,
      lang,
      enText,
      `ball-${isWicket ? 'w' : isSix ? '6' : '4'}-${score}-${wickets}`
    );
  }

  if (notificationsEnabled) {
    sendMatchNotification(`${battingTeam} ${score}/${wickets}`, spokenPrimary);
  }
}

export interface CelebrationAnnouncementInput {
  type:
    | 'four'
    | 'six'
    | 'wicket'
    | 'hat_trick'
    | 'five_wickets'
    | 'ten_wickets'
    | 'milestone_runs'
    | 'goal'
    | 'red_card'
    | 'run'
    | 'dot'
    | 'extra'
    | 'over'
    | null;
  wicketType?: string;
  milestoneRuns?: number;
  milestoneScope?: 'player' | 'team';
  playerName?: string;
  teamName?: string;
  bowlerName?: string;
  totalScore?: string;
  subLabel?: string;
  eventKey?: string;
}

export function announceCelebrationEvent(opts: {
  celebration: CelebrationAnnouncementInput;
  battingTeam: string;
  lang: 'bn' | 'en';
  voiceEnabled: boolean;
  soundEnabled: boolean;
  notificationsEnabled: boolean;
}): void {
  const { celebration, battingTeam, lang, voiceEnabled, soundEnabled, notificationsEnabled } = opts;
  if (!celebration.type) return;

  const team = celebration.teamName || battingTeam || '';
  const player = celebration.playerName ? celebration.playerName.replace(/\*+$/, '').trim() : '';
  const bowler = celebration.bowlerName ? celebration.bowlerName.replace(/\*+$/, '').trim() : '';
  const scoreSummary = celebration.totalScore || '';
  const subLow = String(celebration.subLabel || '').toLowerCase();
  const hitSix = subLow.includes('ছক্কা') || subLow.includes('six');
  const hitFour = !hitSix && (subLow.includes('চার') || subLow.includes('four'));

  let chime: MatchChimeKind = 'milestone';
  let bnText = '';
  let enText = '';
  let notifTitle = '';

  switch (celebration.type) {
    case 'hat_trick': {
      chime = 'hat_trick';
      bnText = `অবিশ্বাস্য হ্যাটট্রিক! ${bowler ? `${bowler} ` : ''}টানা তিন বলে তিন উইকেট নিয়েছেন! ${team} ${scoreSummary}`;
      enText = `Hat-trick! ${bowler ? `${bowler} takes ` : ''}three wickets in three consecutive balls! ${team} ${scoreSummary}`;
      notifTitle = lang === 'bn' ? `🔥 হ্যাটট্রিক! ${bowler || team}` : `🔥 HAT-TRICK! ${bowler || team}`;
      break;
    }
    case 'ten_wickets': {
      chime = 'hat_trick';
      bnText = bowler
        ? `ঐতিহাসিক দশ উইকেট! ${bowler} দশ উইকেট পূর্ণ করেছেন! ${scoreSummary}`
        : `${team} অল-আউট! দশ উইকেট পড়েছে! স্কোর ${scoreSummary}`;
      enText = bowler
        ? `Historic ten-wicket haul for ${bowler}! ${scoreSummary}`
        : `All out! Ten wickets down for ${team}. ${scoreSummary}`;
      notifTitle = lang === 'bn' ? `🏆 ১০ উইকেট! ${bowler || team}` : `🏆 10 WICKETS! ${bowler || team}`;
      break;
    }
    case 'five_wickets': {
      chime = 'century';
      bnText = bowler
        ? `অসাধারণ! ${bowler} পাঁচ উইকেট পূর্ণ করেছেন! ${scoreSummary}`
        : `${team} পাঁচ উইকেট হারিয়েছে। স্কোর ${scoreSummary}`;
      enText = bowler
        ? `Five-wicket haul for ${bowler}! ${scoreSummary}`
        : `Five wickets down for ${team}. ${scoreSummary}`;
      notifTitle = lang === 'bn' ? `🔥 ৫ উইকেট! ${bowler || team}` : `🔥 5 WICKETS! ${bowler || team}`;
      break;
    }
    case 'milestone_runs': {
      const ms = celebration.milestoneRuns || 50;
      chime = ms >= 100 ? 'century' : 'fifty';

      const boundaryPrefixBn = hitSix ? 'ছক্কা মেরে ' : hitFour ? 'চার মেরে ' : '';
      const boundaryPrefixEn = hitSix ? 'With a massive six! ' : hitFour ? 'With a boundary four! ' : '';

      const msWordBn =
        ms === 50
          ? 'অর্ধশতক! ৫০ রান'
          : ms === 100
            ? 'দুর্দান্ত সেঞ্চুরি! ১০০ রান'
            : ms === 150
              ? 'অসাধারণ ১৫০ রান'
              : ms === 200
                ? 'ডাবল সেঞ্চুরি! ২০০ রান'
                : `${ms} রান`;

      const msWordEn =
        ms === 50
          ? 'Half century! 50 runs!'
          : ms === 100
            ? 'Magnificent Century! 100 runs!'
            : ms === 150
              ? 'Brilliant 150 runs!'
              : ms === 200
                ? 'Double Century! 200 runs!'
                : `${ms} runs milestone!`;

      const whoBn =
        celebration.milestoneScope === 'player' && player
          ? `${player} `
          : `${team} দল `;
      const whoEn =
        celebration.milestoneScope === 'player' && player
          ? `${player} reaches `
          : `${team} reaches `;

      bnText = `${boundaryPrefixBn}${whoBn}${msWordBn} পূর্ণ করেছে! ${scoreSummary}`;
      enText = `${boundaryPrefixEn}${whoEn}${msWordEn} ${scoreSummary}`;
      notifTitle =
        lang === 'bn'
          ? `🏆 ${player || team} ${ms} রান!`
          : `🏆 ${player || team} ${ms}!`;
      break;
    }
    case 'wicket': {
      chime = 'wicket';
      const wt = celebration.wicketType || '';
      bnText = `উইকেট! আউট! ${wt ? `${wt}। ` : ''}${team} ${scoreSummary}`;
      enText = `Wicket! Out! ${wt ? `${wt}. ` : ''}${team} ${scoreSummary}`;
      notifTitle = lang === 'bn' ? `🚨 উইকেট! ${wt || team}` : `🚨 WICKET! ${wt || team}`;
      break;
    }
    case 'six': {
      chime = 'six';
      bnText = `বিশাল ছক্কা! ৬ রান! ${team} ${scoreSummary}`;
      enText = `Maximum! Six runs! ${team} ${scoreSummary}`;
      notifTitle = lang === 'bn' ? '🔥 ছক্কা! ৬ রান!' : '🔥 MAXIMUM SIX!';
      break;
    }
    case 'four': {
      chime = 'four';
      bnText = `দারুণ বাউন্ডারি! ৪ রান! ${team} ${scoreSummary}`;
      enText = `Boundary! Four runs! ${team} ${scoreSummary}`;
      notifTitle = lang === 'bn' ? '⚡ বাউন্ডারি! ৪ রান!' : '⚡ BOUNDARY FOUR!';
      break;
    }
    case 'goal': {
      chime = 'goal';
      bnText = `গোল! ${team} গোল করেছে! ${player ? `${player}। ` : ''}${scoreSummary}`;
      enText = `Goal! ${team} scores! ${player ? `${player}. ` : ''}${scoreSummary}`;
      notifTitle = lang === 'bn' ? `⚽ গোল! ${team}` : `⚽ GOAL! ${team}`;
      break;
    }
    case 'red_card': {
      chime = 'red_card';
      bnText = `লাল কার্ড! ${player || team} মাঠ ছাড়ছেন।`;
      enText = `Red card! ${player || team} is sent off.`;
      notifTitle = lang === 'bn' ? `🟥 লাল কার্ড! ${player || team}` : `🟥 RED CARD! ${player || team}`;
      break;
    }
    default:
      return;
  }

  if (soundEnabled) {
    playMatchChime(chime);
  }

  if (voiceEnabled && (bnText || enText)) {
    const primary = lang === 'bn' ? bnText : enText;
    speakCommentary(primary, lang, enText, celebration.eventKey || primary);
  }

  if (notificationsEnabled && notifTitle) {
    sendMatchNotification(notifTitle, celebration.subLabel || scoreSummary || notifTitle);
  }
}

export function announceDramaEvent(opts: {
  kind: 'review' | 'catch_drop' | 'appeal';
  team?: string;
  detail?: string;
  scoreSummary?: string;
  lang: 'bn' | 'en';
  voiceEnabled: boolean;
  soundEnabled: boolean;
  notificationsEnabled: boolean;
  eventKey?: string;
}): void {
  const { kind, team, detail, scoreSummary, lang, voiceEnabled, soundEnabled, notificationsEnabled, eventKey } = opts;

  let bnText = '';
  let enText = '';
  let notifTitle = '';

  if (kind === 'review') {
    bnText = `আম্পায়ার রিভিউ! থার্ড আম্পায়ার যাচাই করছেন। ${team ? `${team} ` : ''}${scoreSummary || ''}`.trim();
    enText = `Umpire Review! Third umpire check underway. ${team ? `${team} ` : ''}${scoreSummary || ''}`.trim();
    notifTitle = lang === 'bn' ? '🔍 আম্পায়ার রিভিউ!' : '🔍 UMPIRE REVIEW!';
  } else if (kind === 'catch_drop') {
    bnText = `ক্যাচ ড্রপ! গুরুত্বপূর্ণ সুযোগ হাতছাড়া হলো! ${team ? `${team} ` : ''}${scoreSummary || ''}`.trim();
    enText = `Catch dropped! Crucial chance missed! ${team ? `${team} ` : ''}${scoreSummary || ''}`.trim();
    notifTitle = lang === 'bn' ? '🧤 ক্যাচ ড্রপ!' : '🧤 CATCH DROPPED!';
  } else if (kind === 'appeal') {
    bnText = `জোরালো আপিল! আউটের আবেদন হয়েছে! ${team ? `${team} ` : ''}${scoreSummary || ''}`.trim();
    enText = `Loud appeal! Howzat! ${team ? `${team} ` : ''}${scoreSummary || ''}`.trim();
    notifTitle = lang === 'bn' ? '🗣️ জোরালো আপিল!' : '🗣️ LOUD APPEAL!';
  }

  if (soundEnabled) {
    playMatchChime(kind);
  }

  if (voiceEnabled && (bnText || enText)) {
    const primary = lang === 'bn' ? bnText : enText;
    speakCommentary(primary, lang, enText, eventKey || `${kind}-${team || ''}-${scoreSummary || ''}`);
  }

  if (notificationsEnabled && notifTitle) {
    sendMatchNotification(notifTitle, detail || scoreSummary || notifTitle);
  }
}

