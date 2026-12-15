import React, { useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  Tv,
  Radio,
  Play,
  Maximize2,
  Minimize2,
  Volume2,
  VolumeX,
  Plus,
  Trash2,
  Eye,
  EyeOff,
  Link2,
  Check,
  X,
  Film,
  RefreshCw,
  Youtube,
  ExternalLink,
  PictureInPicture2,
  Sparkles,
  ArrowUp,
  Clock
} from 'lucide-react';
import { toast } from 'sonner';
import { MatchState, getShortTeamName, getFootballDisplayTeamName } from '../types';
import type { YouTubeLiveSuggestion } from '../lib/edge/youtubeLiveSearch';
import { cn } from '@/lib/utils';

export interface CricfyChannelPreset {
  id: string;
  name: string;
  category: 'cricket' | 'football' | 'all';
  streamUrl: string;
}

const STORAGE_KEY_CRICFY_CHANNELS = 'cricfy-tv-custom-channels-v1';
const STORAGE_KEY_CRICFY_PREFS = 'cricfy-tv-player-prefs-v1';
const STORAGE_KEY_MATCH_STREAMS = 'cricfy-tv-match-streams-v1';

interface CricfyPlayerPrefs {
  showScorebugHud: boolean;
  isMuted: boolean;
  autoPipEnabled: boolean;
  eventBannersEnabled: boolean;
  showBroadcastTicker: boolean;
}

function readCricfyPrefs(): CricfyPlayerPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_CRICFY_PREFS);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        showScorebugHud: typeof parsed?.showScorebugHud === 'boolean' ? parsed.showScorebugHud : false,
        isMuted: typeof parsed?.isMuted === 'boolean' ? parsed.isMuted : false,
        autoPipEnabled: typeof parsed?.autoPipEnabled === 'boolean' ? parsed.autoPipEnabled : true,
        eventBannersEnabled: typeof parsed?.eventBannersEnabled === 'boolean' ? parsed.eventBannersEnabled : true,
        showBroadcastTicker: typeof parsed?.showBroadcastTicker === 'boolean' ? parsed.showBroadcastTicker : true,
      };
    }
  } catch {}
  return {
    showScorebugHud: false,
    isMuted: false,
    autoPipEnabled: true,
    eventBannersEnabled: true,
    showBroadcastTicker: true,
  };
}

function getMatchStreamTeamKey(t1?: string, t2?: string): string {
  return `${(t1 || '').trim().toLowerCase()}|${(t2 || '').trim().toLowerCase()}`;
}

function readSavedMatchStream(matchId: string, t1?: string, t2?: string): { url: string; channelName?: string } | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_MATCH_STREAMS);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, { url: string; channelName?: string }>;
    if (map[matchId]?.url) return map[matchId];
    const tk = getMatchStreamTeamKey(t1, t2);
    if (tk !== '|' && map[tk]?.url) return map[tk];
  } catch {}
  return null;
}

function saveMatchStreamMemory(
  matchId: string,
  t1: string | undefined,
  t2: string | undefined,
  url?: string,
  channelName?: string
) {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_MATCH_STREAMS);
    const map: Record<string, { url: string; channelName?: string }> = raw ? JSON.parse(raw) : {};
    const tk = getMatchStreamTeamKey(t1, t2);
    if (url && url.trim()) {
      const entry = { url: url.trim(), channelName: channelName?.trim() || undefined };
      map[matchId] = entry;
      if (tk !== '|') map[tk] = entry;
    } else {
      delete map[matchId];
      if (tk !== '|') delete map[tk];
    }
    localStorage.setItem(STORAGE_KEY_MATCH_STREAMS, JSON.stringify(map));
  } catch {}
}

interface CricfyTvLivePlayerProps {
  match: MatchState;
  lang: 'bn' | 'en';
  onUpdateMatch: (updater: (prev: MatchState) => MatchState) => void;
  onClose?: () => void;
  matchesList?: MatchState[];
  onSelectMatch?: (id: string) => void;
  compactHeader?: boolean;
  onTickerVisibilityChange?: (visible: boolean) => void;
}

type StreamKind = 'graphics' | 'hls' | 'video' | 'youtube' | 'iframe';

interface YTPlayerInstance {
  destroy: () => void;
  playVideo: () => void;
  pauseVideo: () => void;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  getVideoData?: () => { video_id?: string; title?: string; isLive?: boolean };
  getIframe?: () => HTMLIFrameElement;
}

declare global {
  interface Window {
    YT?: {
      Player: new (
        element: HTMLElement | string,
        options: {
          videoId: string;
          host?: string;
          width?: string | number;
          height?: string | number;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (event: { target: YTPlayerInstance }) => void;
            onStateChange?: (event: { target: YTPlayerInstance; data: number }) => void;
            onError?: (event: { target: YTPlayerInstance; data: number }) => void;
          };
        }
      ) => YTPlayerInstance;
      PlayerState?: {
        UNSTARTED: number;
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
        CUED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<void> | null = null;
function loadYouTubeIframeApi(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.YT && window.YT.Player) return Promise.resolve();
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<void>((resolve) => {
    const existing = document.querySelector('script[src*="youtube.com/iframe_api"]');
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prevReady === 'function') prevReady();
      resolve();
    };
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      document.head.appendChild(script);
    } else {
      const checkInterval = window.setInterval(() => {
        if (window.YT && window.YT.Player) {
          window.clearInterval(checkInterval);
          resolve();
        }
      }, 100);
    }
  });
  return ytApiPromise;
}

function detectStreamKind(url?: string): StreamKind {
  const clean = (url || '').trim();
  if (!clean) return 'graphics';
  const low = clean.toLowerCase();
  if (
    low.includes('youtube.com/watch') ||
    low.includes('youtu.be/') ||
    low.includes('youtube.com/live') ||
    low.includes('youtube.com/embed') ||
    low.includes('youtube.com/shorts')
  ) {
    return 'youtube';
  }
  if (low.includes('.m3u8')) return 'hls';
  if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(low)) return 'video';
  if (/^https?:\/\//i.test(clean)) return 'iframe';
  return 'graphics';
}

function extractYouTubeVideoId(url: string): string | null {
  try {
    const u = new URL(url);
    let vid = '';
    if (u.hostname.includes('youtu.be')) {
      vid = u.pathname.replace(/^\//, '').split('/')[0] || '';
    } else if (u.pathname.includes('/live/')) {
      vid = u.pathname.split('/live/')[1]?.split('/')[0] || '';
    } else if (u.pathname.includes('/shorts/')) {
      vid = u.pathname.split('/shorts/')[1]?.split('/')[0] || '';
    } else if (u.pathname.includes('/embed/')) {
      vid = u.pathname.split('/embed/')[1]?.split('/')[0] || '';
    } else {
      vid = u.searchParams.get('v') || '';
    }
    return vid || null;
  } catch {
    return null;
  }
}

export const CricfyTvLivePlayer: React.FC<CricfyTvLivePlayerProps> = ({
  match,
  lang,
  onUpdateMatch,
  onClose,
  matchesList,
  onSelectMatch,
  compactHeader = false,
  onTickerVisibilityChange,
}) => {
  const isFootball = match.sport === 'football';
  const initialPrefs = useMemo(() => readCricfyPrefs(), []);
  const [playerMode, setPlayerMode] = useState<'graphics' | 'stream'>(
    match.liveStreamUrl?.trim() ? 'stream' : 'graphics'
  );
  const [showScorebugHud, setShowScorebugHud] = useState<boolean>(initialPrefs.showScorebugHud);
  const [isMuted, setIsMuted] = useState<boolean>(initialPrefs.isMuted);
  const [autoPipEnabled, setAutoPipEnabled] = useState<boolean>(initialPrefs.autoPipEnabled);
  const [eventBannersEnabled, setEventBannersEnabled] = useState<boolean>(initialPrefs.eventBannersEnabled);
  const [showBroadcastTicker, setShowBroadcastTicker] = useState<boolean>(initialPrefs.showBroadcastTicker);

  const onTickerVisibilityChangeRef = useRef(onTickerVisibilityChange);
  onTickerVisibilityChangeRef.current = onTickerVisibilityChange;

  useEffect(() => {
    onTickerVisibilityChangeRef.current?.(showBroadcastTicker);
  }, [showBroadcastTicker, match.id]);

  useEffect(() => {
    return () => {
      onTickerVisibilityChangeRef.current?.(false);
    };
  }, []);

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [streamUrlDraft, setStreamUrlDraft] = useState(match.liveStreamUrl || '');
  const [channelNameDraft, setChannelNameDraft] = useState(match.cricfyChannelName || '');
  const [isEditingStream, setIsEditingStream] = useState(false);

  const [ytSuggestions, setYtSuggestions] = useState<YouTubeLiveSuggestion[]>([]);
  const [ytLoading, setYtLoading] = useState(false);
  const [ytSearchPageUrl, setYtSearchPageUrl] = useState('');
  const [showYtSuggestions, setShowYtSuggestions] = useState(!match.liveStreamUrl?.trim());

  const [isScrolledOut, setIsScrolledOut] = useState(false);
  const [miniDismissed, setMiniDismissed] = useState(false);
  const [flashEvent, setFlashEvent] = useState<{
    id: number;
    kind: 'four' | 'six' | 'wicket' | 'goal';
    title: string;
    subtitle: string;
  } | null>(null);

  const [savedChannels, setSavedChannels] = useState<CricfyChannelPreset[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_CRICFY_CHANNELS);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const [isStreamBuffering, setIsStreamBuffering] = useState(false);

  const viewportSlotRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ytHostRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const ytWasBufferingRef = useRef(false);
  const ytInitialDurationRef = useRef<number | null>(null);
  const ytBaselineLagRef = useRef<number | null>(null);
  const ytLastSeekMsRef = useRef(0);
  const ytIsLiveDetectedRef = useRef(false);
  const videoWasBufferingRef = useRef(false);
  const isMutedRef = useRef(isMuted);
  isMutedRef.current = isMuted;

  const failedStreamUrlsRef = useRef<Set<string>>(new Set());
  const pendingBackupForUrlRef = useRef<string | null>(null);
  const ytSuggestionsRef = useRef<YouTubeLiveSuggestion[]>(ytSuggestions);
  ytSuggestionsRef.current = ytSuggestions;

  // Persist player preferences automatically
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY_CRICFY_PREFS,
        JSON.stringify({
          showScorebugHud,
          isMuted,
          autoPipEnabled,
          eventBannersEnabled,
          showBroadcastTicker,
        })
      );
    } catch {}
  }, [showScorebugHud, isMuted, autoPipEnabled, eventBannersEnabled, showBroadcastTicker]);

  // Reset failed-stream history when switching match, and restore remembered stream URL for the match if unset
  useEffect(() => {
    failedStreamUrlsRef.current.clear();
    pendingBackupForUrlRef.current = null;
    if (!match.liveStreamUrl?.trim()) {
      const remembered = readSavedMatchStream(match.id, match.team1, match.team2);
      if (remembered?.url) {
        onUpdateMatch((prev) => {
          if (prev.id !== match.id || prev.liveStreamUrl?.trim()) return prev;
          return {
            ...prev,
            liveStreamUrl: remembered.url,
            cricfyChannelName: remembered.channelName || prev.cricfyChannelName,
          };
        });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match.id]);

  useEffect(() => {
    setStreamUrlDraft(match.liveStreamUrl || '');
    setChannelNameDraft(match.cricfyChannelName || '');
    setStreamError(null);
    if (match.liveStreamUrl?.trim()) {
      setPlayerMode('stream');
      setShowYtSuggestions(false);
      saveMatchStreamMemory(match.id, match.team1, match.team2, match.liveStreamUrl, match.cricfyChannelName);
    } else {
      setShowYtSuggestions(true);
    }
  }, [match.id, match.team1, match.team2, match.liveStreamUrl, match.cricfyChannelName]);

  const fetchYouTubeLiveSuggestions = async (forceRefresh = false) => {
    const t1 = (match.team1 || '').trim();
    const t2 = (match.team2 || '').trim();
    const sport = match.sport === 'football' ? 'football' : 'cricket';
    const fallbackYtUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(`${t1} vs ${t2} ${sport} live match`)}&sp=EgJAAQ%253D%253D`;
    setYtSearchPageUrl(fallbackYtUrl);

    if (!t1 && !t2) return;
    setYtLoading(true);
    try {
      const res = await fetch('/api/youtube/live-suggestions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          team1: t1,
          team2: t2,
          sport,
          refresh: forceRefresh,
        }),
      });
      if (!res.ok) {
        setYtSuggestions([]);
        return;
      }
      const data = await res.json();
      if (data?.searchPageUrl) {
        setYtSearchPageUrl(data.searchPageUrl);
      }
      if (Array.isArray(data?.suggestions)) {
        setYtSuggestions(
          data.suggestions.filter((s: YouTubeLiveSuggestion) => Boolean(s?.isLive || s?.isUpcoming))
        );
      } else {
        setYtSuggestions([]);
      }
    } catch {
      setYtSuggestions([]);
    } finally {
      setYtLoading(false);
    }
  };

  useEffect(() => {
    fetchYouTubeLiveSuggestions(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match.id, match.team1, match.team2, match.sport]);

  const activeStreamUrl = (match.liveStreamUrl || '').trim();
  const streamKind = useMemo(() => {
    if (playerMode === 'graphics' || !activeStreamUrl) return 'graphics';
    return detectStreamKind(activeStreamUrl);
  }, [playerMode, activeStreamUrl]);

  const activeYouTubeVideoId = useMemo(() => {
    if (streamKind !== 'youtube') return null;
    return extractYouTubeVideoId(activeStreamUrl);
  }, [streamKind, activeStreamUrl]);

  const activeSuggestionIsLive = useMemo(() => {
    if (!activeStreamUrl) return false;
    if (activeStreamUrl.toLowerCase().includes('/live/')) return true;
    if (activeYouTubeVideoId) {
      const matched = ytSuggestions.find((s) => s.videoId === activeYouTubeVideoId);
      if (matched?.isLive) return true;
    }
    return false;
  }, [activeStreamUrl, activeYouTubeVideoId, ytSuggestions]);

  const activeSuggestionIsLiveRef = useRef(activeSuggestionIsLive);
  activeSuggestionIsLiveRef.current = activeSuggestionIsLive;

  const seekStreamToLiveEdge = (forcePlay = true, onlyIfPausedOrBehind = false) => {
    if (streamKind === 'youtube' && ytPlayerRef.current) {
      const player = ytPlayerRef.current;
      try {
        const dur = player.getDuration?.() || 0;
        const cur = player.getCurrentTime?.() || 0;
        const state = player.getPlayerState?.();
        const isLiveStream =
          ytIsLiveDetectedRef.current ||
          activeSuggestionIsLiveRef.current ||
          Boolean(player.getVideoData?.()?.isLive);
        const baseline = ytBaselineLagRef.current ?? 8;
        if (onlyIfPausedOrBehind) {
          if (
            isLiveStream &&
            dur > 0 &&
            dur - cur > baseline + 8 &&
            Date.now() - ytLastSeekMsRef.current > 8000
          ) {
            ytLastSeekMsRef.current = Date.now();
            player.seekTo(Math.max(0, dur - 2), true);
          }
          if (forcePlay && state !== 1 && state !== 3) {
            player.playVideo();
          }
          return;
        }
        if (isLiveStream && dur > 0) {
          ytLastSeekMsRef.current = Date.now();
          player.seekTo(Math.max(0, dur - 2), true);
        }
        if (forcePlay) {
          player.playVideo();
        }
      } catch {}
      return;
    }

    const video = videoRef.current;
    if ((streamKind === 'hls' || streamKind === 'video') && video) {
      try {
        let liveEdge: number | null = null;
        if (hlsRef.current && typeof hlsRef.current.liveSyncPosition === 'number') {
          liveEdge = hlsRef.current.liveSyncPosition;
        } else if (video.seekable && video.seekable.length > 0 && !Number.isFinite(video.duration)) {
          liveEdge = video.seekable.end(video.seekable.length - 1);
        }
        if (liveEdge !== null) {
          if (!onlyIfPausedOrBehind || liveEdge - video.currentTime > 3.0) {
            video.currentTime = liveEdge;
          }
        }
        if (forcePlay && (!onlyIfPausedOrBehind || video.paused)) {
          video.play().catch(() => {});
        }
      } catch {}
    }
  };

  // Mount & manage YouTube IFrame Player API with zero tap-controls & auto live-edge recovery after buffering
  useEffect(() => {
    if (streamKind !== 'youtube' || !activeYouTubeVideoId) {
      if (ytPlayerRef.current) {
        try {
          ytPlayerRef.current.destroy();
        } catch {}
        ytPlayerRef.current = null;
      }
      if (ytHostRef.current) {
        ytHostRef.current.innerHTML = '';
      }
      setIsStreamBuffering(false);
      return;
    }

    let cancelled = false;
    let syncTimer: number | null = null;
    let bufferingStartMs = 0;
    let hasPlayedOnce = false;

    ytWasBufferingRef.current = false;
    ytInitialDurationRef.current = null;
    ytBaselineLagRef.current = null;
    ytLastSeekMsRef.current = 0;
    ytIsLiveDetectedRef.current = activeSuggestionIsLiveRef.current;
    setStreamError(null);
    setIsStreamBuffering(true);

    loadYouTubeIframeApi().then(() => {
      if (cancelled || !ytHostRef.current || !window.YT?.Player) return;

      ytHostRef.current.innerHTML = '';
      const mountNode = document.createElement('div');
      mountNode.style.width = '100%';
      mountNode.style.height = '100%';
      ytHostRef.current.appendChild(mountNode);

      const inspectLiveMetrics = (player: YTPlayerInstance) => {
        const dur = player.getDuration?.() || 0;
        const cur = player.getCurrentTime?.() || 0;
        if (ytInitialDurationRef.current === null && dur > 0) {
          ytInitialDurationRef.current = dur;
        } else if (
          ytInitialDurationRef.current !== null &&
          dur - ytInitialDurationRef.current >= 1.5
        ) {
          ytIsLiveDetectedRef.current = true;
        }
        if (player.getVideoData?.()?.isLive) {
          ytIsLiveDetectedRef.current = true;
        }
        const isLive = ytIsLiveDetectedRef.current || activeSuggestionIsLiveRef.current;
        return { dur, cur, isLive };
      };

      const jumpLiveIfBehind = (player: YTPlayerInstance, extraLagSec: number, respectCooldown = true) => {
        try {
          if (respectCooldown && Date.now() - ytLastSeekMsRef.current < 12000) {
            return;
          }
          const { dur, cur, isLive } = inspectLiveMetrics(player);
          const baseline = ytBaselineLagRef.current ?? 8;
          if (isLive && dur > 0 && dur - cur > baseline + extraLagSec) {
            ytLastSeekMsRef.current = Date.now();
            player.seekTo(Math.max(0, dur - 2), true);
          }
        } catch {}
      };

      const player = new window.YT.Player(mountNode, {
        videoId: activeYouTubeVideoId,
        host: 'https://www.youtube.com',
        width: '100%',
        height: '100%',
        playerVars: {
          autoplay: 1,
          controls: 0,
          disablekb: 1,
          fs: 0,
          iv_load_policy: 3,
          modestbranding: 1,
          playsinline: 1,
          rel: 0,
          mute: isMutedRef.current ? 1 : 0,
          origin: typeof window !== 'undefined' ? window.location.origin : '',
        },
        events: {
          onReady: (ev) => {
            if (cancelled) return;
            const p = ev.target;
            ytPlayerRef.current = p;
            try {
              const iframe = p.getIframe?.();
              if (iframe) {
                iframe.style.pointerEvents = 'none';
                iframe.setAttribute('tabindex', '-1');
              }
              if (isMutedRef.current) p.mute();
              else p.unMute();
              p.playVideo();
              inspectLiveMetrics(p);
              // Fallback if browser autoplay policy blocks unmuted playback on fresh page load
              if (!isMutedRef.current) {
                window.setTimeout(() => {
                  if (cancelled) return;
                  try {
                    const st = p.getPlayerState?.();
                    if (st === -1 || st === 2 || st === 5) {
                      p.mute();
                      setIsMuted(true);
                      p.playVideo();
                    }
                  } catch {}
                }, 1600);
              }
            } catch {}
          },
          onStateChange: (ev) => {
            if (cancelled) return;
            const p = ev.target;
            const state = ev.data;
            // 3 = BUFFERING, 1 = PLAYING, 2 = PAUSED
            if (state === 3) {
              if (hasPlayedOnce) {
                ytWasBufferingRef.current = true;
                if (!bufferingStartMs) bufferingStartMs = Date.now();
                setIsStreamBuffering(true);
              }
            } else if (state === 1) {
              const bufMs = bufferingStartMs ? Date.now() - bufferingStartMs : 0;
              bufferingStartMs = 0;
              hasPlayedOnce = true;
              setIsStreamBuffering(false);
              try {
                const { dur, cur } = inspectLiveMetrics(p);
                if (ytBaselineLagRef.current === null && dur > 0) {
                  ytBaselineLagRef.current = Math.max(5, Math.min(25, dur - cur));
                }
              } catch {}
              if (ytWasBufferingRef.current) {
                ytWasBufferingRef.current = false;
                // Only jump to latest live edge if real buffering lasted >= 2.5s
                if (bufMs >= 2500) {
                  jumpLiveIfBehind(p, 4, true);
                }
              }
            } else if (state === 2) {
              // Prevent accidental pause — keep broadcast playing
              try {
                if (hasPlayedOnce) {
                  jumpLiveIfBehind(p, 6, true);
                }
                p.playVideo();
              } catch {}
            } else if (state === -1 || state === 5) {
              try {
                p.playVideo();
              } catch {}
            }
          },
          onError: () => {
            if (cancelled) return;
            setIsStreamBuffering(false);
            const switched = trySwitchToBackupStream(activeStreamUrl);
            if (!switched) {
              setStreamError(
                lang === 'bn'
                  ? 'এই ইউটিউব ভিডিওটি অ্যাপের ভেতর এম্বেড করা যাচ্ছে না। ব্যাকআপ স্ট্রিম খোঁজা হচ্ছে বা অন্য একটি সাজেশন বেছে নিন।'
                  : 'This YouTube stream cannot be embedded. Searching for backup live stream...'
              );
            }
          },
        },
      });

      ytPlayerRef.current = player;

      // Live-edge watchdog: only jumps if playback genuinely drifted far behind baseline or stalled > 7s
      syncTimer = window.setInterval(() => {
        if (cancelled || !ytPlayerRef.current || !hasPlayedOnce) return;
        const p = ytPlayerRef.current;
        try {
          const st = p.getPlayerState?.();
          const { dur, cur } = inspectLiveMetrics(p);
          if (st === 1 && ytBaselineLagRef.current === null && dur > 0) {
            ytBaselineLagRef.current = Math.max(5, Math.min(25, dur - cur));
          }
          if (st === 3 && bufferingStartMs && Date.now() - bufferingStartMs > 7000) {
            bufferingStartMs = Date.now();
            jumpLiveIfBehind(p, 2, true);
            p.playVideo();
          } else if (st === 1) {
            jumpLiveIfBehind(p, 10, true);
          } else if (st === 2) {
            jumpLiveIfBehind(p, 6, true);
            p.playVideo();
          }
        } catch {}
      }, 3000);
    });

    return () => {
      cancelled = true;
      if (syncTimer !== null) window.clearInterval(syncTimer);
      if (ytPlayerRef.current) {
        try {
          ytPlayerRef.current.destroy();
        } catch {}
        ytPlayerRef.current = null;
      }
      if (ytHostRef.current) {
        ytHostRef.current.innerHTML = '';
      }
      setIsStreamBuffering(false);
    };
  }, [streamKind, activeYouTubeVideoId, lang]);

  // Attach HLS.js or native <video> playback with low-latency live-edge catch-up after buffering
  useEffect(() => {
    const video = videoRef.current;
    if (!video || (streamKind !== 'hls' && streamKind !== 'video')) {
      hlsRef.current = null;
      return;
    }

    setStreamError(null);
    setIsStreamBuffering(true);
    videoWasBufferingRef.current = false;
    let hls: Hls | null = null;

    const snapVideoToLiveEdge = (minLagSec: number) => {
      try {
        if (hls && typeof hls.liveSyncPosition === 'number') {
          if (hls.liveSyncPosition - video.currentTime > minLagSec) {
            video.currentTime = hls.liveSyncPosition;
          }
        } else if (video.seekable && video.seekable.length > 0 && !Number.isFinite(video.duration)) {
          const liveEnd = video.seekable.end(video.seekable.length - 1);
          if (liveEnd - video.currentTime > minLagSec) {
            video.currentTime = liveEnd;
          }
        }
      } catch {}
    };

    const onWaiting = () => {
      videoWasBufferingRef.current = true;
      setIsStreamBuffering(true);
    };
    const onPlaying = () => {
      setIsStreamBuffering(false);
      if (videoWasBufferingRef.current) {
        videoWasBufferingRef.current = false;
        snapVideoToLiveEdge(1.5);
      }
    };
    const onPause = () => {
      snapVideoToLiveEdge(1.5);
      video.play().catch(() => {});
    };

    video.addEventListener('waiting', onWaiting);
    video.addEventListener('stalled', onWaiting);
    video.addEventListener('playing', onPlaying);
    video.addEventListener('pause', onPause);

    const tryPlayVideoWithUnmuteFallback = () => {
      video.play().catch((err) => {
        if (err?.name === 'NotAllowedError' && !video.muted) {
          video.muted = true;
          setIsMuted(true);
          video.play().catch(() => {});
        }
      });
    };

    if (streamKind === 'hls') {
      if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = activeStreamUrl;
        tryPlayVideoWithUnmuteFallback();
      } else if (Hls.isSupported()) {
        hls = new Hls({
          enableWorker: true,
          lowLatencyMode: true,
          liveSyncDurationCount: 2,
          liveMaxLatencyDurationCount: 4,
          maxLiveSyncPlaybackRate: 1.5,
          backBufferLength: 0,
        });
        hlsRef.current = hls;
        hls.loadSource(activeStreamUrl);
        hls.attachMedia(video);
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          tryPlayVideoWithUnmuteFallback();
        });
        hls.on(Hls.Events.ERROR, (_ev, data) => {
          if (data.fatal) {
            setIsStreamBuffering(false);
            const switched = trySwitchToBackupStream(activeStreamUrl);
            if (!switched) {
              setStreamError(
                lang === 'bn'
                  ? 'স্ট্রিমটি লোড করা যায়নি (CORS বা লিংক অফলাইন হতে পারে)। নিচের লাইভ গ্রাফিক্স মোড চালু রাখা হয়েছে।'
                  : 'Stream failed to load (CORS or offline link). You can switch to Live TV Graphics.'
              );
            }
          }
        });
      } else {
        setIsStreamBuffering(false);
        setStreamError(
          lang === 'bn'
            ? 'এই ব্রাউজারে HLS (.m3u8) সাপোর্ট নেই'
            : 'HLS playback is not supported in this browser'
        );
      }
    } else if (streamKind === 'video') {
      video.src = activeStreamUrl;
      tryPlayVideoWithUnmuteFallback();
    }

    const syncInterval = window.setInterval(() => {
      snapVideoToLiveEdge(5.0);
      if (video.paused) {
        video.play().catch(() => {});
      }
    }, 3000);

    return () => {
      window.clearInterval(syncInterval);
      video.removeEventListener('waiting', onWaiting);
      video.removeEventListener('stalled', onWaiting);
      video.removeEventListener('playing', onPlaying);
      video.removeEventListener('pause', onPause);
      if (hls) {
        hls.destroy();
      }
      hlsRef.current = null;
      setIsStreamBuffering(false);
    };
  }, [activeStreamUrl, streamKind, lang]);

  // Sync mute state on video & YouTube player
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = isMuted;
    }
    if (ytPlayerRef.current) {
      try {
        if (isMuted) ytPlayerRef.current.mute();
        else ytPlayerRef.current.unMute();
      } catch {}
    }
  }, [isMuted, streamKind]);

  // Listen to fullscreen state
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && stageRef.current) {
        await stageRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial inside restricted iframes
    }
  };

  // Derive live telemetry for TV Scorebug & Canvas Broadcast Studio
  const bpo = match.format === '100' ? 5 : 6;
  const ovStr = `${Math.floor((match.balls || 0) / bpo)}.${(match.balls || 0) % bpo}`;
  const t1Name = isFootball
    ? getFootballDisplayTeamName(match.team1, 'Home')
    : (match.team1 || 'Team 1');
  const t2Name = isFootball
    ? getFootballDisplayTeamName(match.team2, 'Away')
    : (match.team2 || 'Team 2');
  const s1 = getShortTeamName(t1Name, 'T1');
  const s2 = getShortTeamName(t2Name, 'T2');

  const lastBall = useMemo(() => {
    const rec = match.liveRecentBalls || [];
    if (rec.length > 0) return rec[rec.length - 1];
    const h0 = match.history?.[0];
    if (h0) {
      if (h0.isWicket) return 'W';
      if (h0.isWide) return `WD`;
      if (h0.isNoBall) return `NB`;
      return String(h0.runs ?? 0);
    }
    return '0';
  }, [match.liveRecentBalls, match.history]);

  // Smart Auto Backup Stream Switcher when current stream errors or is embed-blocked
  const trySwitchToBackupStream = (failedUrl: string): boolean => {
    if (!failedUrl) return false;
    failedStreamUrlsRef.current.add(failedUrl);
    const failedVid = extractYouTubeVideoId(failedUrl);
    const list = ytSuggestionsRef.current;
    const candidates = list.filter((item) => {
      if (!item.isLive) return false;
      if (item.watchUrl === failedUrl || failedStreamUrlsRef.current.has(item.watchUrl)) return false;
      if (failedVid && item.videoId === failedVid) return false;
      return true;
    });
    const backup = candidates[0];
    if (backup) {
      pendingBackupForUrlRef.current = null;
      setStreamError(null);
      setStreamUrlDraft(backup.watchUrl);
      setChannelNameDraft(backup.channelName);
      saveMatchStreamMemory(match.id, match.team1, match.team2, backup.watchUrl, backup.channelName);
      onUpdateMatch((prev) => ({
        ...prev,
        liveStreamUrl: backup.watchUrl,
        cricfyChannelName: backup.channelName,
      }));
      setPlayerMode('stream');
      setShowYtSuggestions(false);
      toast.info(
        lang === 'bn'
          ? `🔄 স্ট্রিমটি বন্ধ থাকায় ব্যাকআপ লাইভে সুইচ হয়েছে: ${backup.channelName}`
          : `🔄 Switched to backup live stream: ${backup.channelName}`
      );
      return true;
    }

    if (list.length === 0 && !ytLoading) {
      pendingBackupForUrlRef.current = failedUrl;
      fetchYouTubeLiveSuggestions(true);
    }
    return false;
  };

  useEffect(() => {
    if (pendingBackupForUrlRef.current && ytSuggestions.length > 0) {
      const failed = pendingBackupForUrlRef.current;
      pendingBackupForUrlRef.current = null;
      if (activeStreamUrl === failed) {
        trySwitchToBackupStream(failed);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ytSuggestions]);

  // Scroll-based Floating Mini-TV (PiP) detection
  useEffect(() => {
    const slot = viewportSlotRef.current;
    if (!slot || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (!entry.isIntersecting && entry.boundingClientRect.bottom < 90) {
          setIsScrolledOut(true);
        } else if (entry.isIntersecting) {
          setIsScrolledOut(false);
          setMiniDismissed(false);
        }
      },
      { threshold: 0.12 }
    );
    observer.observe(slot);
    return () => observer.disconnect();
  }, [streamKind]);

  // Event Flash Banner detector (4, 6, Wicket, Goal)
  const prevEventSnapRef = useRef<{
    matchId: string;
    score: number;
    wickets: number;
    balls: number;
    fb1: number;
    fb2: number;
    goalsCount: number;
  } | null>(null);

  useEffect(() => {
    const snap = {
      matchId: match.id,
      score: match.score || 0,
      wickets: match.wickets || 0,
      balls: match.balls || 0,
      fb1: match.footballScore1 ?? 0,
      fb2: match.footballScore2 ?? 0,
      goalsCount: (match.footballGoals || []).length,
    };

    const prev = prevEventSnapRef.current;
    prevEventSnapRef.current = snap;

    if (!prev || prev.matchId !== snap.matchId || !eventBannersEnabled) {
      if (prev && prev.matchId !== snap.matchId) setFlashEvent(null);
      return;
    }

    let nextFlash: { kind: 'four' | 'six' | 'wicket' | 'goal'; title: string; subtitle: string } | null = null;

    if (isFootball) {
      if (snap.fb1 > prev.fb1 || snap.fb2 > prev.fb2 || snap.goalsCount > prev.goalsCount) {
        const latestGoal = (match.footballGoals || [])[match.footballGoals!.length - 1];
        nextFlash = {
          kind: 'goal',
          title: '⚽ GOAL!',
          subtitle: latestGoal
            ? `${latestGoal.player} (${latestGoal.minute}) • ${s1} ${snap.fb1}-${snap.fb2} ${s2}`
            : `${s1} ${snap.fb1} - ${snap.fb2} ${s2}`,
        };
      }
    } else {
      const tok = String(match.liveBallEvent || lastBall || '').toUpperCase().trim();
      const scoreDiff = snap.score - prev.score;
      const wicketIncreased = snap.wickets > prev.wickets;
      const newBall = snap.balls !== prev.balls || scoreDiff > 0 || wicketIncreased;

      if (wicketIncreased || (newBall && (tok === 'W' || tok.includes('OUT')))) {
        nextFlash = {
          kind: 'wicket',
          title: lang === 'bn' ? '🚨 উইকেট পতন!' : '🚨 WICKET!',
          subtitle: `${getShortTeamName(match.battingTeam || t1Name, s1)} ${snap.score}/${snap.wickets} (${ovStr})`,
        };
      } else if (newBall && (tok === '6' || scoreDiff === 6)) {
        nextFlash = {
          kind: 'six',
          title: lang === 'bn' ? '🔥 ছক্কা! (+৬ রান)' : '🔥 MAXIMUM SIX!',
          subtitle: `${getShortTeamName(match.battingTeam || t1Name, s1)} ${snap.score}/${snap.wickets} (${ovStr})`,
        };
      } else if (newBall && (tok === '4' || scoreDiff === 4)) {
        nextFlash = {
          kind: 'four',
          title: lang === 'bn' ? '⚡ চার! (+৪ রান)' : '⚡ BOUNDARY 4!',
          subtitle: `${getShortTeamName(match.battingTeam || t1Name, s1)} ${snap.score}/${snap.wickets} (${ovStr})`,
        };
      }
    }

    if (nextFlash) {
      const id = Date.now();
      setFlashEvent({ id, ...nextFlash });
      const timer = window.setTimeout(() => {
        setFlashEvent((curr) => (curr?.id === id ? null : curr));
      }, 3600);
      return () => window.clearTimeout(timer);
    }
  }, [
    match.id,
    match.score,
    match.wickets,
    match.balls,
    match.liveBallEvent,
    match.footballScore1,
    match.footballScore2,
    match.footballGoals,
    match.battingTeam,
    lastBall,
    isFootball,
    eventBannersEnabled,
    lang,
    ovStr,
    s1,
    s2,
    t1Name,
  ]);

  // 16:9 Cricfy TV Live Broadcast Graphics Canvas Engine
  useEffect(() => {
    if (streamKind !== 'graphics') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const startTime = performance.now();

    const drawCricketStudio = (w: number, h: number, elapsed: number) => {
      // Deep broadcast stadium night sky & floodlights
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#030816');
      sky.addColorStop(0.45, '#071b24');
      sky.addColorStop(1, '#042f22');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Stadium floodlight cones
      [0.18, 0.82].forEach((fx, idx) => {
        const cone = ctx.createRadialGradient(w * fx, h * 0.08, 4, w * fx, h * 0.35, w * 0.45);
        cone.addColorStop(0, 'rgba(255,255,255,0.22)');
        cone.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = cone;
        ctx.fillRect(0, 0, w, h);

        // Light tower glow dot
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.arc(w * fx + Math.sin(elapsed + idx) * 2, h * 0.08, 4, 0, Math.PI * 2);
        ctx.fill();
      });

      // Stadium Outfield Oval
      ctx.save();
      ctx.translate(w * 0.5, h * 0.62);
      ctx.scale(1, 0.54);
      const turf = ctx.createRadialGradient(0, 0, w * 0.05, 0, 0, w * 0.46);
      turf.addColorStop(0, '#15803d');
      turf.addColorStop(0.7, '#065f46');
      turf.addColorStop(1, '#064e3b');
      ctx.fillStyle = turf;
      ctx.beginPath();
      ctx.arc(0, 0, w * 0.44, 0, Math.PI * 2);
      ctx.fill();

      // Boundary Rope
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 3;
      ctx.stroke();

      // 30-yard circle
      ctx.setLineDash([8, 6]);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, w * 0.24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Center Cricket Pitch Strip
      const pitchW = w * 0.095;
      const pitchH = h * 0.34;
      const px = w * 0.5 - pitchW / 2;
      const py = h * 0.44;
      ctx.fillStyle = '#d6c196';
      ctx.fillRect(px, py, pitchW, pitchH);
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(px, py + pitchH * 0.14, pitchW, pitchH * 0.72);

      // Animated Fielders around ground
      for (let i = 0; i < 9; i++) {
        const ang = (Math.PI * 2 * i) / 9 + Math.sin(elapsed * 0.7 + i) * 0.05;
        const radX = i % 2 === 0 ? w * 0.32 : w * 0.18;
        const radY = i % 2 === 0 ? h * 0.18 : h * 0.1;
        const fx = w * 0.5 + Math.cos(ang) * radX;
        const fy = h * 0.61 + Math.sin(ang) * radY;
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(fx, fy, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      // Live Ball Delivery & Shot Trajectory
      const p = (elapsed % 2.8) / 2.8;
      const tok = lastBall.toUpperCase();
      const isWkt = tok === 'W' || tok.includes('OUT');
      const isSix = tok === '6';
      const isFour = tok === '4';

      const bowlerY = py + pitchH * 0.12;
      const batterY = py + pitchH * 0.85;

      if (p < 0.45) {
        const bp = p / 0.45;
        const by = bowlerY + (batterY - bowlerY) * bp;
        const bx = w * 0.5 + Math.sin(bp * Math.PI) * 4;
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(bx, by, 4.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const sp = (p - 0.45) / 0.55;
        const shotAngle = isSix ? -0.9 : isFour ? 0.55 : 1.1;
        const maxDist = isSix ? w * 0.44 : isFour ? w * 0.41 : w * 0.15;
        const ex = w * 0.5 + Math.cos(shotAngle) * maxDist * sp;
        const ey = batterY + Math.sin(shotAngle) * maxDist * 0.48 * sp;

        if (isWkt) {
          // Stump flash on wicket
          ctx.fillStyle = `rgba(239, 68, 68, ${Math.max(0, 1 - sp) * 0.35})`;
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = '#f87171';
          ctx.font = `900 ${Math.round(w * 0.06)}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText('WICKET!', w * 0.5, h * 0.34);
        } else {
          ctx.strokeStyle = isSix ? '#f59e0b' : isFour ? '#34d399' : '#e2e8f0';
          ctx.lineWidth = isSix || isFour ? 3 : 2;
          ctx.beginPath();
          ctx.moveTo(w * 0.5, batterY);
          ctx.lineTo(ex, ey);
          ctx.stroke();

          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(ex, ey, 4.5, 0, Math.PI * 2);
          ctx.fill();

          if (isSix && sp > 0.3) {
            ctx.fillStyle = '#fbbf24';
            ctx.font = `900 ${Math.round(w * 0.055)}px system-ui, sans-serif`;
            ctx.textAlign = 'center';
            ctx.fillText('MAXIMUM SIX!', w * 0.5, h * 0.3);
          } else if (isFour && sp > 0.3) {
            ctx.fillStyle = '#34d399';
            ctx.font = `900 ${Math.round(w * 0.055)}px system-ui, sans-serif`;
            ctx.textAlign = 'center';
            ctx.fillText('BOUNDARY 4!', w * 0.5, h * 0.3);
          }
        }
      }
    };

    const drawFootballStudio = (w: number, h: number, elapsed: number) => {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#020617');
      sky.addColorStop(1, '#062c22');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      const padX = w * 0.07;
      const padY = h * 0.14;
      const pw = w - padX * 2;
      const ph = h - padY * 2;

      // Striped pitch
      const stripes = 12;
      const sw = pw / stripes;
      for (let i = 0; i < stripes; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#065f46' : '#047857';
        ctx.fillRect(padX + i * sw, padY, sw + 0.5, ph);
      }

      // Pitch Lines
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 2;
      ctx.strokeRect(padX, padY, pw, ph);
      ctx.beginPath();
      ctx.moveTo(w / 2, padY);
      ctx.lineTo(w / 2, padY + ph);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(w / 2, padY + ph / 2, ph * 0.18, 0, Math.PI * 2);
      ctx.stroke();

      // Penalty Areas
      const boxW = pw * 0.14;
      const boxH = ph * 0.52;
      ctx.strokeRect(padX, padY + (ph - boxH) / 2, boxW, boxH);
      ctx.strokeRect(padX + pw - boxW, padY + (ph - boxH) / 2, boxW, boxH);

      // Tactical Players
      for (let i = 0; i < 6; i++) {
        const hx = padX + pw * (0.14 + (i % 3) * 0.14) + Math.sin(elapsed * 1.4 + i) * 14;
        const hy = padY + ph * (0.2 + Math.floor(i / 3) * 0.55) + Math.cos(elapsed * 1.2 + i) * 10;
        ctx.fillStyle = '#3b82f6';
        ctx.beginPath();
        ctx.arc(hx, hy, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        const ax = padX + pw * (0.86 - (i % 3) * 0.14) + Math.cos(elapsed * 1.5 + i) * 14;
        const ay = padY + ph * (0.25 + Math.floor(i / 3) * 0.5) + Math.sin(elapsed * 1.3 + i) * 10;
        ctx.fillStyle = '#06b6d4';
        ctx.beginPath();
        ctx.arc(ax, ay, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
      }

      // Ball Trajectory
      const bx = w / 2 + Math.sin(elapsed * 1.9) * (pw * 0.34);
      const by = padY + ph / 2 + Math.cos(elapsed * 2.3) * (ph * 0.3);
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(bx, by, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    };

    const render = (now: number) => {
      const elapsed = Math.max(0, (now - startTime) / 1000);
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(320, rect.width || 640);
      const h = Math.max(180, rect.height || 360);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.save();
      ctx.scale(dpr, dpr);
      if (isFootball) {
        drawFootballStudio(w, h, elapsed);
      } else {
        drawCricketStudio(w, h, elapsed);
      }
      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [streamKind, isFootball, lastBall]);

  const handleSaveStreamSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUrl = streamUrlDraft.trim();
    const cleanChan = channelNameDraft.trim() || 'Cricfy TV HD';
    saveMatchStreamMemory(match.id, match.team1, match.team2, cleanUrl || undefined, cleanChan);
    onUpdateMatch((prev) => ({
      ...prev,
      liveStreamUrl: cleanUrl || undefined,
      cricfyChannelName: cleanChan,
    }));
    if (cleanUrl) {
      setPlayerMode('stream');
      setShowYtSuggestions(false);
      toast.success(
        lang === 'bn'
          ? '📺 Cricfy TV লাইভ স্ট্রিম লিংক সেভ হয়েছে!'
          : '📺 Cricfy TV live stream URL saved!'
      );
    } else {
      setPlayerMode('graphics');
      setShowYtSuggestions(true);
      toast.info(lang === 'bn' ? 'লাইভ গ্রাফিক্স মোড চালু হয়েছে' : 'Switched to Live Graphics mode');
    }
    setIsEditingStream(false);
  };

  const handleSaveChannelPreset = () => {
    const cleanUrl = streamUrlDraft.trim();
    if (!cleanUrl) {
      toast.error(lang === 'bn' ? 'প্রথমে স্ট্রিম URL লিখুন' : 'Enter a stream URL first');
      return;
    }
    const preset: CricfyChannelPreset = {
      id: `ch-${Date.now()}`,
      name: channelNameDraft.trim() || `Cricfy Ch ${savedChannels.length + 1}`,
      category: isFootball ? 'football' : 'cricket',
      streamUrl: cleanUrl,
    };
    const next = [preset, ...savedChannels.filter((c) => c.streamUrl !== cleanUrl)].slice(0, 12);
    setSavedChannels(next);
    try {
      localStorage.setItem(STORAGE_KEY_CRICFY_CHANNELS, JSON.stringify(next));
    } catch {}
    toast.success(lang === 'bn' ? `চ্যানেল "${preset.name}" সেভ হয়েছে` : `Channel "${preset.name}" saved`);
  };

  const handleDeletePreset = (id: string) => {
    const next = savedChannels.filter((c) => c.id !== id);
    setSavedChannels(next);
    try {
      localStorage.setItem(STORAGE_KEY_CRICFY_CHANNELS, JSON.stringify(next));
    } catch {}
  };

  const activeBatters = useMemo(() => {
    const isT2Bat =
      Boolean(match.battingTeam) &&
      Boolean(match.team2) &&
      match.battingTeam.toLowerCase() === match.team2.toLowerCase();
    const list =
      (match.battingStats && match.battingStats.length > 0
        ? match.battingStats
        : isT2Bat
          ? match.team2BattingStats
          : match.team1BattingStats) || [];
    const b1 =
      match.activeBatsman1Idx != null &&
      list[match.activeBatsman1Idx] &&
      !list[match.activeBatsman1Idx].isOut
        ? list[match.activeBatsman1Idx]
        : list.find((p) => !p.isOut && !p.yetToBat) || list.find((p) => !p.isOut);
    const b2 =
      match.activeBatsman2Idx != null &&
      list[match.activeBatsman2Idx] &&
      !list[match.activeBatsman2Idx].isOut &&
      list[match.activeBatsman2Idx] !== b1
        ? list[match.activeBatsman2Idx]
        : list.find((p) => !p.isOut && !p.yetToBat && p !== b1) ||
          list.find((p) => !p.isOut && p !== b1);

    const onStrikeSlot = match.onStrikeIdx;
    let striker = onStrikeSlot === 1 ? (b2 || b1) : (b1 || b2);
    if (onStrikeSlot == null && b2?.name?.includes('*') && !b1?.name?.includes('*')) {
      striker = b2;
    }
    const nonStriker = striker === b1 ? b2 : b1;
    return { b1, b2, striker, nonStriker };
  }, [
    match.battingStats,
    match.team1BattingStats,
    match.team2BattingStats,
    match.battingTeam,
    match.team2,
    match.activeBatsman1Idx,
    match.activeBatsman2Idx,
    match.onStrikeIdx,
  ]);

  const tickerMilestones = useMemo(() => {
    if (isFootball) return [];
    const raw = (match.targetMilestones || []).filter(
      (m) => Number(m.runs) > 0 || (m.entries || []).some((e) => Number(e.stake || 0) > 0)
    );
    if (raw.length === 0) return [];

    const hasSecondInn = Boolean(
      (match.target && match.target > 0) ||
      (match.firstInningsScore && String(match.firstInningsScore).trim() !== '') ||
      (match.firstInningsTotalScore !== undefined && String(match.firstInningsTotalScore).trim() !== '')
    );
    const curInn: 1 | 2 = hasSecondInn ? 2 : 1;
    const forInn = raw.filter((m) => !m.innings || m.innings === curInn);
    const pool = (forInn.length > 0 ? forInn : raw).slice().sort(
      (a, b) => Number(a.over) - Number(b.over) || Number(a.runs) - Number(b.runs)
    );

    const curScore = match.score || 0;
    const curBalls = match.balls || 0;
    const curWickets = match.wickets || 0;
    const maxWkts = match.maxWickets || 10;
    const rateMul = match.format === '100' ? 1 : bpo;

    const getScoreAt = (targetBall: number) => {
      if (targetBall >= curBalls) return curScore;
      const hist = match.history || [];
      for (let i = 0; i < hist.length; i++) {
        if (hist[i].balls <= targetBall) return hist[i].score;
      }
      return curScore;
    };

    const computed = pool.map((m) => {
      const limitBall = Math.round(Number(m.over || 0) * bpo);
      const isOverReached = curBalls >= limitBall;
      const isAllOut = curWickets >= maxWkts;
      let status: 'pending' | 'win' | 'loss' = 'pending';

      if (m.condition === 'more') {
        const eff = Number(m.runs) + 1;
        if (curScore >= eff && curBalls <= limitBall) {
          status = 'win';
        } else {
          const hist = match.history || [];
          for (let i = hist.length - 1; i >= 0; i--) {
            if (hist[i].score >= eff && hist[i].balls <= limitBall) {
              status = 'win';
              break;
            }
          }
        }
        if (status === 'pending' && (isAllOut || isOverReached)) {
          status = getScoreAt(limitBall) >= eff ? 'win' : 'loss';
        }
      } else {
        if (curScore > Number(m.runs) && curBalls <= limitBall) {
          status = 'loss';
        } else {
          const hist = match.history || [];
          for (let i = hist.length - 1; i >= 0; i--) {
            if (hist[i].score > Number(m.runs) && hist[i].balls <= limitBall) {
              status = 'loss';
              break;
            }
          }
        }
        if (status === 'pending' && (isAllOut || isOverReached)) {
          status = getScoreAt(limitBall) <= Number(m.runs) ? 'win' : 'loss';
        }
      }

      const effectiveTargetRuns = m.condition === 'more' ? Number(m.runs) + 1 : Number(m.runs);
      const remaining = effectiveTargetRuns - curScore;
      const ballsLeft = Math.max(0, limitBall - curBalls);
      const rrr = ballsLeft > 0 ? ((Math.max(0, remaining) / ballsLeft) * rateMul).toFixed(2) : '0.00';
      const diff = remaining - ballsLeft;
      const diffStr = diff > 0 ? `+${diff}` : `${diff}`;

      return {
        milestone: m,
        status,
        remaining,
        ballsLeft,
        rrr,
        diff,
        diffStr,
      };
    });

    const pending = computed.filter((c) => c.status === 'pending');
    const settled = computed.filter((c) => c.status !== 'pending');
    return [...pending, ...settled];
  }, [
    isFootball,
    match.targetMilestones,
    match.target,
    match.firstInningsScore,
    match.firstInningsTotalScore,
    match.score,
    match.balls,
    match.wickets,
    match.maxWickets,
    match.format,
    match.history,
    bpo,
  ]);

  const [tickerMilestoneIdx, setTickerMilestoneIdx] = useState(0);

  useEffect(() => {
    setTickerMilestoneIdx(0);
  }, [match.id]);

  useEffect(() => {
    if (tickerMilestones.length <= 1) {
      setTickerMilestoneIdx(0);
      return;
    }
    setTickerMilestoneIdx((prev) => prev % tickerMilestones.length);
    const timer = window.setInterval(() => {
      setTickerMilestoneIdx((prev) => (prev + 1) % tickerMilestones.length);
    }, 3500);
    return () => window.clearInterval(timer);
  }, [tickerMilestones.length]);

  const activeTickerMilestone =
    tickerMilestones.length > 0
      ? tickerMilestones[tickerMilestoneIdx % tickerMilestones.length]
      : null;

  return (
    <div className="w-full rounded-2xl bg-slate-950 border border-cyan-500/35 shadow-[0_14px_40px_rgba(0,0,0,0.6)] overflow-hidden text-white">
      {/* Top Broadcast Studio Bar */}
      {!compactHeader && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-gradient-to-r from-slate-900 via-cyan-950/50 to-slate-900 border-b border-white/10">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-rose-500 to-amber-500 flex items-center justify-center shadow-md shrink-0">
              <Tv size={14} className="text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-black tracking-wide text-white truncate">
                  Cricfy TV Live
                </span>
                <span className="px-1.5 py-0.2 rounded bg-rose-600 text-[9px] font-black tracking-wider uppercase flex items-center gap-1">
                  <Radio size={9} className="animate-pulse" />
                  <span>LIVE</span>
                </span>
              </div>
              <p className="text-[10px] text-cyan-300/80 truncate">
                {match.cricfyChannelName || (isFootball ? 'Sports Football HD' : 'Cricket Live Broadcast')} • {s1} vs {s2}
              </p>
            </div>
          </div>

          {/* Mode & Controls */}
          <div className="flex items-center gap-1 flex-wrap">
            <button
              type="button"
              onClick={() => {
                setPlayerMode('graphics');
                setShowYtSuggestions(true);
              }}
              className={cn(
                'px-2 py-1 rounded-lg text-[10px] font-black border cursor-pointer transition-all flex items-center gap-1',
                playerMode === 'graphics'
                  ? 'bg-emerald-600 border-emerald-400 text-white'
                  : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
              )}
            >
              <Film size={10} />
              <span>{lang === 'bn' ? 'টিভি গ্রাফিক্স' : 'TV Graphics'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (!activeStreamUrl) {
                  setIsEditingStream(true);
                } else {
                  setPlayerMode('stream');
                  setShowYtSuggestions(false);
                }
              }}
              className={cn(
                'px-2 py-1 rounded-lg text-[10px] font-black border cursor-pointer transition-all flex items-center gap-1',
                playerMode === 'stream' && activeStreamUrl
                  ? 'bg-rose-600 border-rose-400 text-white'
                  : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
              )}
            >
              <Play size={10} />
              <span>{lang === 'bn' ? 'লাইভ স্ট্রিম' : 'Stream'}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsEditingStream((prev) => !prev)}
              className={cn(
                'px-2 py-1 rounded-lg text-[10px] font-black border cursor-pointer transition-all flex items-center gap-1',
                isEditingStream
                  ? 'bg-cyan-600 border-cyan-400 text-white'
                  : 'bg-white/5 border-white/10 text-cyan-200 hover:bg-cyan-500/20'
              )}
              title={lang === 'bn' ? 'Cricfy TV স্ট্রিম লিংক (.m3u8 / MP4 / Embed) যোগ করুন' : 'Set Cricfy TV Stream URL'}
            >
              <Link2 size={10} />
              <span>{lang === 'bn' ? 'চ্যানেল/লিংক' : 'URL'}</span>
            </button>

            <button
              type="button"
              onClick={() => setAutoPipEnabled((prev) => !prev)}
              className={cn(
                'p-1.5 rounded-lg border cursor-pointer transition-all',
                autoPipEnabled
                  ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                  : 'bg-white/5 border-white/10 text-slate-400 hover:bg-white/10'
              )}
              title={
                autoPipEnabled
                  ? (lang === 'bn' ? 'ফ্লোটিং মিনি-টিভি (স্ক্রল PiP) চালু আছে' : 'Floating Mini-TV on scroll ON')
                  : (lang === 'bn' ? 'ফ্লোটিং মিনি-টিভি চালু করুন' : 'Enable Floating Mini-TV')
              }
            >
              <PictureInPicture2 size={12} />
            </button>

            <button
              type="button"
              onClick={() => setEventBannersEnabled((prev) => !prev)}
              className={cn(
                'p-1.5 rounded-lg border cursor-pointer transition-all',
                eventBannersEnabled
                  ? 'bg-amber-500/20 border-amber-400/45 text-amber-300'
                  : 'bg-white/5 border-white/10 text-slate-400 hover:bg-white/10'
              )}
              title={
                eventBannersEnabled
                  ? (lang === 'bn' ? '4/6/Wicket/Goal ফ্ল্যাশ ব্যানার চালু' : 'Event Flash Banners ON')
                  : (lang === 'bn' ? 'ইভেন্ট ফ্ল্যাশ ব্যানার বন্ধ' : 'Event Flash Banners OFF')
              }
            >
              <Sparkles size={12} />
            </button>

            <button
              type="button"
              onClick={() => setShowBroadcastTicker((prev) => !prev)}
              className={cn(
                'px-2 py-1 rounded-lg border text-[10px] font-bold cursor-pointer transition-all flex items-center gap-1',
                showBroadcastTicker
                  ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                  : 'bg-white/5 border-white/10 text-slate-400 hover:bg-white/10'
              )}
              title={
                showBroadcastTicker
                  ? (lang === 'bn' ? 'ব্রডকাস্ট স্কোর টিকার চালু আছে' : 'Broadcast Score Ticker ON')
                  : (lang === 'bn' ? 'ব্রডকাস্ট স্কোর টিকার চালু করুন' : 'Enable Broadcast Score Ticker')
              }
            >
              <Radio size={11} />
              <span>{lang === 'bn' ? 'টিকার' : 'Ticker'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowScorebugHud((prev) => !prev)}
              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 cursor-pointer"
              title={showScorebugHud ? 'Hide TV Scoreboard HUD' : 'Show TV Scoreboard HUD'}
            >
              {showScorebugHud ? <Eye size={12} /> : <EyeOff size={12} />}
            </button>

            {streamKind !== 'graphics' && (
              <button
                type="button"
                onClick={() => setIsMuted((prev) => !prev)}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 cursor-pointer"
                title={isMuted ? 'Unmute' : 'Mute'}
              >
                {isMuted ? <VolumeX size={12} /> : <Volume2 size={12} />}
              </button>
            )}

            <button
              type="button"
              onClick={toggleFullscreen}
              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 cursor-pointer"
              title={lang === 'bn' ? 'ফুলস্ক্রিন' : 'Fullscreen'}
            >
              {isFullscreen ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
            </button>

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 border border-rose-500/30 text-rose-300 cursor-pointer"
                title={lang === 'bn' ? 'মিনিমাইজ করুন' : 'Minimize TV View'}
              >
                <X size={12} />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Optional Match Switcher Strip when opened in Studio Mode */}
      {matchesList && matchesList.length > 1 && onSelectMatch && (
        <div
          data-no-event-swipe="true"
          onTouchStart={(e) => e.stopPropagation()}
          onTouchMove={(e) => e.stopPropagation()}
          onTouchEnd={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          onMouseUp={(e) => e.stopPropagation()}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-900/90 border-b border-white/10 overflow-x-auto no-scrollbar touch-pan-x"
        >
          <span className="text-[9px] font-black uppercase tracking-wider text-slate-400 shrink-0">
            {lang === 'bn' ? 'ম্যাচ চ্যানেল:' : 'Matches:'}
          </span>
          {matchesList.map((m) => {
            const active = m.id === match.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onSelectMatch(m.id)}
                className={cn(
                  'px-2 py-0.5 rounded-md text-[10px] font-bold border shrink-0 cursor-pointer transition-all',
                  active
                    ? 'bg-cyan-600 text-white border-cyan-400'
                    : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                )}
              >
                {m.sport === 'football' ? '⚽' : '🏏'} {getShortTeamName(m.team1, 'T1')} vs {getShortTeamName(m.team2, 'T2')}
              </button>
            );
          })}
        </div>
      )}

      {/* Stream URL & Saved Cricfy Channel Configuration Drawer */}
      {isEditingStream && (
        <form onSubmit={handleSaveStreamSettings} className="p-3 bg-slate-900/95 border-b border-cyan-500/30 space-y-2.5">
          <div className="flex items-center justify-between text-[11px] font-bold text-cyan-300">
            <span>
              {lang === 'bn'
                ? '📺 Cricfy TV লাইভ স্ট্রিম URL (.m3u8, MP4, YouTube, বা Embed লিংক):'
                : '📺 Cricfy TV Live Stream URL (.m3u8, MP4, YouTube, or Embed):'}
            </span>
            <button type="button" onClick={() => setIsEditingStream(false)} className="text-slate-400 hover:text-white cursor-pointer">
              <X size={13} />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              value={channelNameDraft}
              onChange={(e) => setChannelNameDraft(e.target.value)}
              placeholder={lang === 'bn' ? 'চ্যানেল নাম (যেমন: Cricfy Star Sports)' : 'Channel Name'}
              className="bg-slate-950 border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none focus:border-cyan-400"
            />
            <input
              type="url"
              value={streamUrlDraft}
              onChange={(e) => setStreamUrlDraft(e.target.value)}
              placeholder="https://.../live.m3u8 or YouTube / Embed URL"
              className="sm:col-span-2 bg-slate-950 border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none focus:border-cyan-400 font-mono"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1 cursor-pointer"
              >
                <Check size={12} />
                <span>{lang === 'bn' ? 'চালান ও সেভ করুন' : 'Save & Play'}</span>
              </button>
              <button
                type="button"
                onClick={handleSaveChannelPreset}
                className="px-2.5 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-500/40 text-cyan-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Plus size={12} />
                <span>{lang === 'bn' ? 'প্রিসেট সেভ' : 'Save Preset'}</span>
              </button>
              {activeStreamUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setStreamUrlDraft('');
                    saveMatchStreamMemory(match.id, match.team1, match.team2, undefined);
                    onUpdateMatch((prev) => ({ ...prev, liveStreamUrl: undefined }));
                    setPlayerMode('graphics');
                    setShowYtSuggestions(true);
                    setIsEditingStream(false);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 border border-rose-500/30 text-rose-300 text-xs font-bold cursor-pointer"
                >
                  {lang === 'bn' ? 'স্ট্রিম সরান' : 'Clear Stream'}
                </button>
              )}
            </div>
          </div>

          {savedChannels.length > 0 && (
            <div className="pt-1.5 border-t border-white/10">
              <div className="text-[10px] font-bold text-slate-400 mb-1">
                {lang === 'bn' ? 'সেভ করা চ্যানেলসমূহ:' : 'Saved Channels:'}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {savedChannels.map((ch) => (
                  <div
                    key={ch.id}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/5 border border-white/10 text-[10px]"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setStreamUrlDraft(ch.streamUrl);
                        setChannelNameDraft(ch.name);
                        saveMatchStreamMemory(match.id, match.team1, match.team2, ch.streamUrl, ch.name);
                        onUpdateMatch((prev) => ({
                          ...prev,
                          liveStreamUrl: ch.streamUrl,
                          cricfyChannelName: ch.name,
                        }));
                        setPlayerMode('stream');
                        setShowYtSuggestions(false);
                        setIsEditingStream(false);
                      }}
                      className="text-cyan-200 hover:text-white font-bold cursor-pointer"
                    >
                      📺 {ch.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePreset(ch.id)}
                      className="text-slate-400 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 size={10} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </form>
      )}

      {/* Main 16:9 Live Video / Broadcast Graphics Viewport (Supports seamless Floating Mini-TV PiP on Scroll) */}
      {(() => {
        const isFloatingMini = Boolean(
          autoPipEnabled &&
            isScrolledOut &&
            !miniDismissed &&
            !isFullscreen &&
            !compactHeader &&
            streamKind !== 'graphics'
        );

        return (
          <div ref={viewportSlotRef} className="relative w-full bg-black">
            {isFloatingMini && (
              <div className="w-full aspect-video flex flex-col items-center justify-center gap-2 bg-slate-950/95 border-y border-cyan-500/20 px-4 text-center">
                <div className="flex items-center gap-1.5 text-xs font-black text-cyan-300">
                  <PictureInPicture2 size={15} className="animate-pulse" />
                  <span>
                    {lang === 'bn'
                      ? 'ফ্লোটিং মিনি-টিভি নিচে ডান কোনায় চলছে'
                      : 'Floating Mini-TV playing in bottom corner'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => viewportSlotRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                  className="px-3 py-1 rounded-lg bg-cyan-600/30 hover:bg-cyan-600/50 border border-cyan-400/40 text-cyan-100 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <ArrowUp size={12} />
                  <span>{lang === 'bn' ? 'এখানে ফিরে আনুন' : 'Restore Here'}</span>
                </button>
              </div>
            )}

            <div
              ref={stageRef}
              className={cn(
                'bg-black overflow-hidden select-none',
                isFloatingMini
                  ? 'fixed bottom-3 right-3 z-[250] w-[235px] sm:w-[310px] aspect-video rounded-xl border-2 border-cyan-400/80 shadow-[0_18px_45px_rgba(0,0,0,0.9)]'
                  : 'relative w-full aspect-video'
              )}
            >
        {streamKind === 'graphics' ? (
          <canvas ref={canvasRef} className="w-full h-full block" />
        ) : streamKind === 'youtube' ? (
          <div
            ref={ytHostRef}
            className="w-full h-full pointer-events-none [&>iframe]:w-full [&>iframe]:h-full [&>iframe]:pointer-events-none"
          />
        ) : streamKind === 'iframe' ? (
          <iframe
            src={activeStreamUrl}
            title={`${s1} vs ${s2} Live Stream`}
            className="w-full h-full border-0"
            allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
            allowFullScreen
          />
        ) : (
          <video
            ref={videoRef}
            className="w-full h-full object-contain bg-black pointer-events-none"
            playsInline
            autoPlay
            controls={false}
            muted={isMuted}
          />
        )}

        {/* Transparent Click-Shield: prevents tapping video from revealing YouTube/native pause & seekbar overlays */}
        {(streamKind === 'youtube' || streamKind === 'hls' || streamKind === 'video') && (
          <div
            className="absolute inset-0 z-10 cursor-default"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              seekStreamToLiveEdge(true, true);
            }}
            onDoubleClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onContextMenu={(e) => e.preventDefault()}
          />
        )}

        {streamError && (
          <div className="absolute inset-x-4 top-14 z-30 rounded-xl bg-rose-950/90 border border-rose-500/50 px-3 py-2 text-xs text-rose-100 flex items-center justify-between gap-2">
            <span>{streamError}</span>
            <button
              type="button"
              onClick={() => {
                setStreamError(null);
                setPlayerMode('graphics');
              }}
              className="px-2 py-1 rounded bg-emerald-600 text-white font-black text-[10px] shrink-0 cursor-pointer"
            >
              {lang === 'bn' ? 'টিভি গ্রাফিক্স দেখুন' : 'Use TV Graphics'}
            </button>
          </div>
        )}

        {/* Mini-TV Corner Controls when Floating */}
        {isFloatingMini && (
          <div className="pointer-events-none absolute top-1.5 inset-x-1.5 flex items-center justify-between gap-1 z-30">
            <div className="px-1.5 py-0.5 rounded bg-slate-950/85 border border-white/15 text-[9px] font-black text-white flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
              <span className="font-mono">
                {isFootball
                  ? `${s1} ${match.footballScore1 ?? 0}-${match.footballScore2 ?? 0} ${s2}`
                  : `${getShortTeamName(match.battingTeam || t1Name, s1)} ${match.score}/${match.wickets}`}
              </span>
            </div>
            <div className="pointer-events-auto flex items-center gap-1">
              <button
                type="button"
                onClick={() => viewportSlotRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                className="p-1 rounded bg-slate-950/85 hover:bg-cyan-600 text-white border border-white/15 cursor-pointer"
                title={lang === 'bn' ? 'উপরে ফিরে যান' : 'Back to Player'}
              >
                <ArrowUp size={10} />
              </button>
              <button
                type="button"
                onClick={() => setIsMuted((prev) => !prev)}
                className="p-1 rounded bg-slate-950/85 hover:bg-slate-800 text-white border border-white/15 cursor-pointer"
                title={isMuted ? 'Unmute' : 'Mute'}
              >
                {isMuted ? <VolumeX size={10} /> : <Volume2 size={10} />}
              </button>
              <button
                type="button"
                onClick={() => setMiniDismissed(true)}
                className="p-1 rounded bg-rose-950/90 hover:bg-rose-600 text-rose-200 border border-rose-500/40 cursor-pointer"
                title={lang === 'bn' ? 'মিনি প্লেয়ার বন্ধ করুন' : 'Dismiss Mini-TV'}
              >
                <X size={10} />
              </button>
            </div>
          </div>
        )}

        {/* TV Event Flash Popup Banner (4 / 6 / Wicket / Goal) */}
        {flashEvent && (
          <div
            className={cn(
              'pointer-events-none absolute z-30 left-2.5 right-2.5 flex justify-center animate-bounce',
              isFloatingMini ? 'bottom-1.5' : 'bottom-3'
            )}
          >
            <div
              className={cn(
                'rounded-xl border backdrop-blur-md shadow-2xl px-3 py-1.5 flex items-center gap-2 max-w-full',
                flashEvent.kind === 'wicket'
                  ? 'bg-rose-950/92 border-rose-400 text-rose-100'
                  : flashEvent.kind === 'six'
                  ? 'bg-amber-950/92 border-amber-400 text-amber-100'
                  : flashEvent.kind === 'goal'
                  ? 'bg-blue-950/92 border-cyan-400 text-cyan-100'
                  : 'bg-emerald-950/92 border-emerald-400 text-emerald-100'
              )}
            >
              <span className={cn('font-black tracking-wide shrink-0', isFloatingMini ? 'text-[10px]' : 'text-xs sm:text-sm')}>
                {flashEvent.title}
              </span>
              {!isFloatingMini && (
                <span className="text-[10px] sm:text-xs font-mono font-bold text-white/90 truncate border-l border-white/20 pl-2">
                  {flashEvent.subtitle}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Top-Left & Top-Right Broadcast Channel Watermark */}
        {showScorebugHud && !isFloatingMini && (
          <div className="pointer-events-none absolute top-2.5 inset-x-3 flex items-center justify-between gap-2 z-20">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => seekStreamToLiveEdge(true)}
                className="pointer-events-auto flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950/80 backdrop-blur-md border border-white/15 shadow-lg cursor-pointer hover:border-rose-400/50 transition-colors"
                title={lang === 'bn' ? 'সর্বশেষ লাইভে সিঙ্ক করুন' : 'Sync to Latest Live'}
              >
                <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                <span className="text-[10px] sm:text-xs font-black tracking-wider text-white">
                  CRICFY TV
                </span>
                <span className="text-[9px] font-mono font-bold text-amber-300 border-l border-white/20 pl-1.5">
                  {isStreamBuffering
                    ? lang === 'bn'
                      ? 'সিঙ্ক হচ্ছে...'
                      : 'SYNCING...'
                    : 'HD LIVE'}
                </span>
              </button>

              {streamKind !== 'graphics' && isMuted && (
                <button
                  type="button"
                  onClick={() => {
                    setIsMuted(false);
                    seekStreamToLiveEdge(true);
                  }}
                  className="pointer-events-auto px-2 py-1 rounded-lg bg-amber-500/90 hover:bg-amber-400 text-slate-950 text-[10px] font-black flex items-center gap-1 shadow-lg cursor-pointer transition-colors"
                >
                  <VolumeX size={11} />
                  <span>{lang === 'bn' ? 'সাউন্ড চালু' : 'Unmute'}</span>
                </button>
              )}
            </div>

            {isFootball && (
              <div className="flex items-center gap-2 px-3 py-1 rounded-lg bg-slate-950/85 backdrop-blur-md border border-blue-500/35 shadow-lg font-mono text-xs sm:text-sm font-black">
                <span className="text-blue-300">{s1}</span>
                <span className="px-2 py-0.5 rounded bg-blue-600 text-white">
                  {match.footballScore1 ?? 0} - {match.footballScore2 ?? 0}
                </span>
                <span className="text-cyan-300">{s2}</span>
                <span className="text-amber-300 text-[11px] pl-1 border-l border-white/15">
                  {match.footballMinute || match.footballPeriod || 'LIVE'}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Bottom Authentic TV Broadcast Scorebug HUD */}
        {showScorebugHud && !isFloatingMini && (
          <div className="pointer-events-none absolute bottom-2.5 inset-x-2.5 sm:inset-x-4 z-20 space-y-1">
            <div className="rounded-xl bg-slate-950/88 backdrop-blur-md border border-white/15 shadow-[0_8px_25px_rgba(0,0,0,0.75)] px-3 py-2 flex flex-wrap items-center justify-between gap-2">
              {isFootball ? (
                <>
                  <div className="flex items-center gap-2 text-xs sm:text-sm font-black">
                    <span className="text-blue-300">{t1Name}</span>
                    <span className="px-2 py-0.5 rounded bg-white/10 font-mono text-white">
                      {match.footballScore1 ?? 0} : {match.footballScore2 ?? 0}
                    </span>
                    <span className="text-cyan-300">{t2Name}</span>
                  </div>
                  <div className="text-[10px] sm:text-xs font-semibold text-emerald-300 truncate max-w-full">
                    {(match.footballGoals || []).length > 0
                      ? (match.footballGoals || [])
                          .slice(-2)
                          .map((g) => `⚽ ${g.player} ${g.minute}`)
                          .join('  •  ')
                      : match.liveStatusText || (lang === 'bn' ? 'সরাসরি ম্যাচ সম্প্রচার চলছে' : 'Live Match Broadcast')}
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-2.5">
                    <div className="px-2 py-1 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 font-black text-xs sm:text-sm tracking-wide">
                      {getShortTeamName(match.battingTeam || t1Name, s1)}
                    </div>
                    <div className="font-mono font-black text-base sm:text-xl text-white">
                      {match.score}/{match.wickets}
                      <span className="text-xs sm:text-sm text-cyan-300 font-bold ml-1.5">
                        ({ovStr})
                      </span>
                    </div>
                    {match.target && match.target > 0 && (
                      <span className="text-[10px] sm:text-xs font-bold text-amber-300 bg-amber-500/15 border border-amber-400/30 px-2 py-0.5 rounded-md">
                        TGT {match.target}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3 text-[10px] sm:text-xs font-mono">
                    {activeBatters.striker && (
                      <span className="text-emerald-300 font-bold">
                        {String(activeBatters.striker.name || '').replace(/\*+$/, '').trim()}* {activeBatters.striker.runs}({activeBatters.striker.balls})
                      </span>
                    )}
                    {activeBatters.nonStriker && (
                      <span className="text-slate-300 hidden sm:inline">
                        {String(activeBatters.nonStriker.name || '').replace(/\*+$/, '').trim()} {activeBatters.nonStriker.runs}({activeBatters.nonStriker.balls})
                      </span>
                    )}
                    {match.liveBowler && (
                      <span className="text-cyan-300 border-l border-white/15 pl-2">
                        ⚾ {match.liveBowler}
                        {match.liveBowlerStats
                          ? ` ${match.liveBowlerStats.wickets}-${match.liveBowlerStats.runs}`
                          : ''}
                      </span>
                    )}
                  </div>
                </>
              )}
            </div>

            {match.liveStatusText && (
              <div className="px-3 py-1 rounded-lg bg-gradient-to-r from-cyan-950/90 via-slate-950/90 to-emerald-950/90 border border-white/10 text-[10px] sm:text-[11px] font-bold text-cyan-200 truncate">
                {match.liveStatusText}
              </div>
            )}
          </div>
        )}
        {/* Fullscreen Overlay Broadcast Ticker */}
        {showBroadcastTicker && isFullscreen && (
          <div className="pointer-events-none absolute bottom-0 inset-x-0 z-30 bg-slate-950/92 backdrop-blur-md border-t border-white/15 px-3 py-1.5 flex items-center justify-between gap-3 text-[11px] font-mono tabular-nums text-white">
            {isFootball ? (
              <>
                <div className="flex items-center gap-2 font-bold truncate">
                  <span className="text-cyan-300">{s1}</span>
                  <span className="px-1.5 py-0.5 rounded bg-blue-600 text-white font-black">
                    {match.footballScore1 ?? 0} - {match.footballScore2 ?? 0}
                  </span>
                  <span className="text-cyan-300">{s2}</span>
                  <span className="text-amber-300">{match.footballMinute || match.footballPeriod || 'LIVE'}</span>
                </div>
                <span className="text-slate-300 truncate font-sans">
                  {match.liveStatusText || ''}
                </span>
              </>
            ) : (
              <>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white font-black">
                    {getShortTeamName(match.battingTeam || t1Name, s1)}
                  </span>
                  <span className="font-black text-white">
                    {match.score}/{match.wickets} ({ovStr})
                  </span>
                  <span className="text-emerald-300">
                    CRR {(match.balls || 0) > 0 ? (((match.score || 0) / (match.balls || 1)) * bpo).toFixed(2) : '0.00'}
                  </span>
                  {match.target && match.target > 0 && (
                    <span className="text-amber-300">
                      Need {Math.max(0, match.target - (match.score || 0))} off {Math.max(0, (match.maxOvers || 20) * bpo - (match.balls || 0))}
                    </span>
                  )}
                  {activeTickerMilestone && (
                    <span
                      className={cn(
                        'px-1.5 py-0.5 rounded border text-[10px] font-bold whitespace-nowrap',
                        activeTickerMilestone.status === 'win'
                          ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                          : activeTickerMilestone.status === 'loss'
                            ? 'bg-rose-500/20 border-rose-400/40 text-rose-200'
                            : 'bg-indigo-500/20 border-indigo-400/40 text-indigo-200'
                      )}
                    >
                      🎯 {activeTickerMilestone.milestone.over}Ov:{activeTickerMilestone.milestone.runs}
                      {activeTickerMilestone.milestone.condition === 'more' ? '+' : '≤'}
                      {activeTickerMilestone.status === 'pending'
                        ? activeTickerMilestone.milestone.condition === 'more'
                          ? ` · Need ${Math.max(0, activeTickerMilestone.remaining)} (${activeTickerMilestone.ballsLeft}b)`
                          : ` · Left ${Math.max(0, activeTickerMilestone.remaining)} (${activeTickerMilestone.ballsLeft}b)`
                        : activeTickerMilestone.status === 'win'
                          ? ' ✅'
                          : ' ❌'}
                      {tickerMilestones.length > 1 ? ` [${(tickerMilestoneIdx % tickerMilestones.length) + 1}/${tickerMilestones.length}]` : ''}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 overflow-hidden">
                  {activeBatters.striker && (
                    <span className="text-emerald-200 font-sans font-semibold whitespace-nowrap hidden sm:inline">
                      {String(activeBatters.striker.name || '').replace(/\*+$/, '').trim()}* {activeBatters.striker.runs}({activeBatters.striker.balls})
                    </span>
                  )}
                  <div className="flex items-center gap-1 overflow-hidden">
                    {[...(match.liveRecentBalls || []).slice(-6)].reverse().map((b, i) => {
                      const str = String(b || '').trim();
                      const up = str.toUpperCase();
                      const isShort = str.length <= 2;
                      return (
                        <span
                          key={`fs-tk-b-${i}`}
                          className={cn(
                            'h-5 rounded-full flex items-center justify-center text-[10px] font-black whitespace-nowrap shrink-0',
                            isShort ? 'w-5' : 'px-1.5',
                            up === 'W' || up.includes('OUT')
                              ? 'bg-rose-600 text-white'
                              : up === '6'
                                ? 'bg-amber-500 text-slate-950'
                                : up === '4'
                                  ? 'bg-emerald-500 text-slate-950'
                                  : 'bg-slate-800 text-slate-200'
                          )}
                        >
                          {str}
                        </span>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>
        )}
            </div>

            {/* Docked Live Broadcast Ticker Strip directly below the video stage */}
            {showBroadcastTicker && !isFullscreen && !isFloatingMini && (
              <div className="w-full bg-slate-950 border-t border-white/10 px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-white">
                {isFootball ? (
                  <>
                    <div className="flex items-center gap-2 font-bold">
                      <span className="text-cyan-300">{s1}</span>
                      <span className="px-2 py-0.5 rounded bg-blue-600 text-white font-black">
                        {match.footballScore1 ?? 0} - {match.footballScore2 ?? 0}
                      </span>
                      <span className="text-cyan-300">{s2}</span>
                      <span className="text-amber-300 border-l border-white/15 pl-2">
                        {match.footballMinute || match.footballPeriod || 'LIVE'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-slate-300 font-sans truncate max-w-full">
                      {(match.footballGoals || []).length > 0
                        ? (match.footballGoals || [])
                            .slice(-2)
                            .map((g) => `⚽ ${g.player} ${g.minute}`)
                            .join(' · ')
                        : match.liveStatusText || (lang === 'bn' ? 'লাইভ ম্যাচ' : 'Live Match')}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white font-black">
                        {getShortTeamName(match.battingTeam || t1Name, s1)}
                      </span>
                      <span className="font-black text-white">
                        {match.score}/{match.wickets}
                        <span className="text-cyan-300 ml-1">({ovStr})</span>
                      </span>
                      <span className="text-emerald-300 font-bold">
                        CRR {(match.balls || 0) > 0 ? (((match.score || 0) / (match.balls || 1)) * bpo).toFixed(2) : '0.00'}
                      </span>
                      {match.target && match.target > 0 && (() => {
                        const remRuns = Math.max(0, match.target - (match.score || 0));
                        const remBalls = Math.max(0, (match.maxOvers || 20) * bpo - (match.balls || 0));
                        const rrr = remBalls > 0 ? ((remRuns / remBalls) * bpo).toFixed(2) : '—';
                        return (
                          <span className="text-amber-300 font-bold border-l border-white/15 pl-2">
                            {lang === 'bn'
                              ? `দরকার ${remRuns} (${remBalls} বলে) · RRR ${rrr}`
                              : `Need ${remRuns} off ${remBalls}b · RRR ${rrr}`}
                          </span>
                        );
                      })()}
                    </div>

                    <div
                      data-no-event-swipe="true"
                      onTouchStart={(e) => e.stopPropagation()}
                      onTouchMove={(e) => e.stopPropagation()}
                      onTouchEnd={(e) => e.stopPropagation()}
                      onMouseDown={(e) => e.stopPropagation()}
                      onMouseUp={(e) => e.stopPropagation()}
                      className="flex items-center gap-2 overflow-x-auto no-scrollbar max-w-full touch-pan-x"
                    >
                      {activeBatters.striker && (() => {
                        const st = activeBatters.striker;
                        const cleanName = String(st.name || '').replace(/\*+$/, '').trim();
                        const sr = st.balls > 0 ? ((st.runs / st.balls) * 100).toFixed(0) : '0';
                        return (
                          <span className="inline-flex items-center gap-1.5 text-emerald-200 font-sans font-semibold whitespace-nowrap shrink-0">
                            <span className="text-emerald-300 font-bold">{cleanName}*</span>
                            <span className="font-mono text-white font-black tabular-nums">
                              {st.runs}({st.balls})
                            </span>
                            <span className="text-[10px] font-mono text-slate-300 tabular-nums">
                              4s:{st.fours ?? 0} 6s:{st.sixes ?? 0} SR:{sr}
                            </span>
                          </span>
                        );
                      })()}
                      {match.liveBowler && (
                        <span className="text-cyan-200 font-sans whitespace-nowrap hidden sm:inline shrink-0">
                          · {match.liveBowler}
                        </span>
                      )}
                      {(match.liveRecentBalls || []).length > 0 && (
                        <div className="flex items-center gap-1 border-l border-white/15 pl-2 shrink-0">
                          {[...(match.liveRecentBalls || []).slice(-6)].reverse().map((b, i) => {
                            const str = String(b || '').trim();
                            const up = str.toUpperCase();
                            const isShort = str.length <= 2;
                            return (
                              <span
                                key={`tk-b-${i}`}
                                className={cn(
                                  'h-5 rounded-full flex items-center justify-center text-[10px] font-black whitespace-nowrap shrink-0',
                                  isShort ? 'w-5' : 'px-1.5',
                                  up === 'W' || up.includes('OUT')
                                    ? 'bg-rose-600 text-white'
                                    : up === '6'
                                      ? 'bg-amber-500 text-slate-950'
                                      : up === '4'
                                        ? 'bg-emerald-500 text-slate-950'
                                        : 'bg-slate-800 text-slate-200'
                                )}
                              >
                                {str}
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {activeTickerMilestone && (
                      <div
                        onClick={() => {
                          if (tickerMilestones.length > 1) {
                            setTickerMilestoneIdx((prev) => (prev + 1) % tickerMilestones.length);
                          }
                        }}
                        className={cn(
                          'w-full pt-1.5 mt-0.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[10px] sm:text-[11px] font-mono tabular-nums transition-colors',
                          tickerMilestones.length > 1 && 'cursor-pointer'
                        )}
                      >
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={cn(
                              'px-1.5 py-0.5 rounded font-black border whitespace-nowrap',
                              activeTickerMilestone.status === 'win'
                                ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                                : activeTickerMilestone.status === 'loss'
                                  ? 'bg-rose-500/20 border-rose-400/40 text-rose-300'
                                  : 'bg-indigo-500/25 border-indigo-400/40 text-indigo-200'
                            )}
                          >
                            🎯 {activeTickerMilestone.milestone.over} {lang === 'bn' ? 'ওভ' : 'Ov'} · {activeTickerMilestone.milestone.runs}
                            {activeTickerMilestone.milestone.condition === 'more' ? '+' : '≤'}
                          </span>
                          {activeTickerMilestone.status === 'pending' ? (
                            <>
                              <span className="text-amber-300 font-bold whitespace-nowrap">
                                {activeTickerMilestone.milestone.condition === 'more'
                                  ? lang === 'bn'
                                    ? `দরকার ${Math.max(0, activeTickerMilestone.remaining)} (${activeTickerMilestone.ballsLeft} বল)`
                                    : `Need ${Math.max(0, activeTickerMilestone.remaining)} (${activeTickerMilestone.ballsLeft}b)`
                                  : lang === 'bn'
                                    ? `সীমা বাকি ${Math.max(0, activeTickerMilestone.remaining)} (${activeTickerMilestone.ballsLeft} বল)`
                                    : `Max left ${Math.max(0, activeTickerMilestone.remaining)} (${activeTickerMilestone.ballsLeft}b)`}
                              </span>
                              <span className="text-cyan-300 font-bold whitespace-nowrap">
                                · RRR {activeTickerMilestone.rrr}
                              </span>
                              <span
                                className={cn(
                                  'font-bold whitespace-nowrap',
                                  (activeTickerMilestone.milestone.condition === 'lessOrEqual'
                                    ? activeTickerMilestone.diff >= 0
                                    : activeTickerMilestone.diff <= 0)
                                    ? 'text-emerald-300'
                                    : 'text-rose-300'
                                )}
                              >
                                · DIF {activeTickerMilestone.diffStr}
                              </span>
                            </>
                          ) : (
                            <span
                              className={cn(
                                'font-black whitespace-nowrap',
                                activeTickerMilestone.status === 'win' ? 'text-emerald-300' : 'text-rose-300'
                              )}
                            >
                              {activeTickerMilestone.status === 'win'
                                ? (lang === 'bn' ? '✅ মাইলস্টোন জয়ী' : '✅ Milestone Won')
                                : (lang === 'bn' ? '❌ মাইলস্টোন মিস' : '❌ Milestone Lost')}
                            </span>
                          )}
                        </div>

                        {tickerMilestones.length > 1 && (
                          <span className="px-1.5 py-0.5 rounded bg-white/10 border border-white/15 text-[9px] font-black text-slate-200 shrink-0">
                            {(tickerMilestoneIdx % tickerMilestones.length) + 1}/{tickerMilestones.length}
                          </span>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        );
      })()}

      {/* YouTube Live & Upcoming Schedule Suggestions Strip for Current Teams */}
      <div className="border-t border-white/10 bg-slate-900/95 px-3 py-2.5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowYtSuggestions((prev) => !prev)}
            className="flex items-center gap-1.5 text-left cursor-pointer"
          >
            <Youtube size={14} className="text-rose-500 shrink-0" />
            <span className="text-[11px] font-black text-white">
              {lang === 'bn'
                ? `ইউটিউব লাইভ ও আপকামিং সিডিউল (${s1} vs ${s2})`
                : `YouTube Live & Upcoming (${s1} vs ${s2})`}
            </span>
            {ytSuggestions.length > 0 && (
              <span className="px-1.5 py-0.2 rounded bg-rose-500/20 border border-rose-500/40 text-rose-300 font-mono text-[9px] font-black">
                {ytSuggestions.length}
              </span>
            )}
            <span className="text-[10px] font-bold text-cyan-300/80 ml-0.5">
              {showYtSuggestions
                ? lang === 'bn'
                  ? '▲ লুকান'
                  : '▲ Hide'
                : lang === 'bn'
                ? '▼ দেখুন'
                : '▼ Show'}
            </span>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                failedStreamUrlsRef.current.clear();
                setShowYtSuggestions(true);
                fetchYouTubeLiveSuggestions(true);
              }}
              disabled={ytLoading}
              className="px-2 py-1 rounded-lg bg-white/5 hover:bg-rose-500/20 border border-white/10 hover:border-rose-400/40 text-[10px] font-bold text-slate-200 flex items-center gap-1 cursor-pointer transition-all disabled:opacity-50"
              title={lang === 'bn' ? 'ইউটিউবে লাইভ বা আপকামিং সিডিউল খুঁজুন' : 'Refresh Live & Upcoming Streams'}
            >
              <RefreshCw size={10} className={cn(ytLoading && 'animate-spin')} />
              <span>{lang === 'bn' ? 'খুঁজুন' : 'Refresh'}</span>
            </button>

            {ytSearchPageUrl && (
              <a
                href={ytSearchPageUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2 py-1 rounded-lg bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/40 text-[10px] font-bold text-rose-200 flex items-center gap-1 transition-all"
                title={lang === 'bn' ? 'সরাসরি ইউটিউব সার্চ দেখুন' : 'Search on YouTube'}
              >
                <ExternalLink size={10} />
                <span>YouTube</span>
              </a>
            )}
          </div>
        </div>

        {showYtSuggestions && (
          <>
            {ytLoading && ytSuggestions.length === 0 ? (
              <div className="flex items-center gap-2 py-3 px-2 text-xs text-slate-400">
                <RefreshCw size={13} className="animate-spin text-rose-400" />
                <span>
                  {lang === 'bn'
                    ? `${t1Name} vs ${t2Name}-এর ইউটিউব লাইভ বা আপকামিং সিডিউল খোঁজা হচ্ছে...`
                    : `Searching live or upcoming scheduled streams for ${t1Name} vs ${t2Name}...`}
                </span>
              </div>
            ) : ytSuggestions.length === 0 ? (
              <div className="py-2.5 px-3 rounded-xl bg-white/[0.03] border border-rose-500/25 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-rose-500/15 border border-rose-500/35 text-rose-300 text-[10px] font-black uppercase tracking-wider shrink-0">
                    {lang === 'bn' ? 'নট ফাউন্ড' : 'Not Found'}
                  </span>
                  <span className="text-slate-400">
                    {lang === 'bn'
                      ? `${t1Name} / ${t2Name}-এর কোনো লাইভ বা আপকামিং সিডিউল ইউটিউবে পাওয়া যায়নি।`
                      : `No live or upcoming scheduled YouTube stream found for ${t1Name} / ${t2Name}.`}
                  </span>
                </div>
              </div>
            ) : (
              <div
                data-no-event-swipe="true"
                onTouchStart={(e) => e.stopPropagation()}
                onTouchMove={(e) => e.stopPropagation()}
                onTouchEnd={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
                onMouseUp={(e) => e.stopPropagation()}
                className="flex items-stretch gap-2.5 overflow-x-auto pb-1 no-scrollbar touch-pan-x"
              >
                {ytSuggestions.map((item) => {
                  const isPlayingNow =
                    playerMode === 'stream' &&
                    (activeStreamUrl.includes(item.videoId) || activeStreamUrl === item.watchUrl);

                  return (
                    <button
                      key={item.videoId}
                      type="button"
                      onClick={() => {
                        failedStreamUrlsRef.current.delete(item.watchUrl);
                        setStreamUrlDraft(item.watchUrl);
                        setChannelNameDraft(item.channelName);
                        saveMatchStreamMemory(match.id, match.team1, match.team2, item.watchUrl, item.channelName);
                        onUpdateMatch((prev) => ({
                          ...prev,
                          liveStreamUrl: item.watchUrl,
                          cricfyChannelName: item.channelName,
                        }));
                        setPlayerMode('stream');
                        setShowYtSuggestions(false);
                        toast.success(
                          lang === 'bn'
                            ? `📺 চালু হচ্ছে: ${item.title.slice(0, 40)}...`
                            : `📺 Playing: ${item.title.slice(0, 40)}...`
                        );
                      }}
                      className={cn(
                        'w-56 shrink-0 rounded-xl border text-left overflow-hidden transition-all cursor-pointer flex flex-col bg-slate-950/90 hover:border-rose-400/60 group',
                        isPlayingNow
                          ? 'border-rose-500 ring-1 ring-rose-500/50 shadow-lg shadow-rose-950/40'
                          : 'border-white/10'
                      )}
                    >
                      <div className="relative w-full aspect-video bg-slate-900 overflow-hidden">
                        <img
                          src={item.thumbnailUrl}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/30" />

                        <div className="absolute top-1.5 left-1.5 flex items-center gap-1">
                          {item.isLive ? (
                            <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[9px] font-black uppercase tracking-wider flex items-center gap-1 shadow">
                              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                              <span>LIVE</span>
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 text-[9px] font-black uppercase tracking-wider flex items-center gap-1 shadow">
                              <Clock size={9} />
                              <span>{lang === 'bn' ? 'আপকামিং' : 'UPCOMING'}</span>
                            </span>
                          )}
                          {item.viewersText && (
                            <span className="px-1.5 py-0.5 rounded bg-black/75 text-amber-200 text-[9px] font-mono">
                              {item.viewersText}
                            </span>
                          )}
                        </div>

                        <div className="absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded-md bg-rose-600/90 group-hover:bg-rose-500 text-white text-[9px] font-black flex items-center gap-1 shadow">
                          <Play size={9} />
                          <span>
                            {isPlayingNow
                              ? lang === 'bn'
                                ? 'চলছে'
                                : 'Playing'
                              : item.isUpcoming
                              ? lang === 'bn'
                                ? 'সিডিউল'
                                : 'Schedule'
                              : lang === 'bn'
                              ? 'চালান'
                              : 'Watch'}
                          </span>
                        </div>
                      </div>

                      <div className="p-2 space-y-0.5 flex-1 flex flex-col justify-between">
                        <div className="text-[11px] font-bold text-white line-clamp-2 leading-snug">
                          {item.title}
                        </div>
                        <div className="space-y-0.5">
                          {item.isUpcoming && item.scheduledText && (
                            <div className="text-[9px] font-bold text-amber-300 truncate">
                              {item.scheduledText}
                            </div>
                          )}
                          <div className="text-[10px] text-cyan-300/85 truncate font-semibold">
                            {item.channelName}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
