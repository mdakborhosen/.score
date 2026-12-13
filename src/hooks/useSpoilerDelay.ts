import { useCallback, useEffect, useRef, useState } from 'react';
import type { MatchState } from '../types';

export type SpoilerDelaySeconds = 0 | 15 | 30;

const STORAGE_KEY_SPOILER_DELAY = 'cricfy-spoiler-delay-sec-v1';
const SPOILER_DELAY_EVENT = 'cricfy-spoiler-delay-changed';

export function readStoredSpoilerDelay(): SpoilerDelaySeconds {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_SPOILER_DELAY);
    const num = Number(raw);
    if (num === 15 || num === 30) return num;
  } catch {}
  return 0;
}

export function useSpoilerDelayPreference(): [
  SpoilerDelaySeconds,
  (sec: SpoilerDelaySeconds) => void,
  () => SpoilerDelaySeconds
] {
  const [delaySec, setDelaySecState] = useState<SpoilerDelaySeconds>(() => readStoredSpoilerDelay());

  useEffect(() => {
    const onCustomEvent = (e: Event) => {
      const detail = (e as CustomEvent<SpoilerDelaySeconds>).detail;
      if (detail === 0 || detail === 15 || detail === 30) {
        setDelaySecState(detail);
      }
    };
    window.addEventListener(SPOILER_DELAY_EVENT, onCustomEvent);
    return () => window.removeEventListener(SPOILER_DELAY_EVENT, onCustomEvent);
  }, []);

  const setDelaySec = useCallback((next: SpoilerDelaySeconds) => {
    setDelaySecState(next);
    try {
      localStorage.setItem(STORAGE_KEY_SPOILER_DELAY, String(next));
    } catch {}
    window.dispatchEvent(new CustomEvent<SpoilerDelaySeconds>(SPOILER_DELAY_EVENT, { detail: next }));
  }, []);

  const cycleDelaySec = useCallback((): SpoilerDelaySeconds => {
    const next: SpoilerDelaySeconds = delaySec === 0 ? 15 : delaySec === 15 ? 30 : 0;
    setDelaySec(next);
    return next;
  }, [delaySec, setDelaySec]);

  return [delaySec, setDelaySec, cycleDelaySec];
}

interface SnapshotEntry {
  ts: number;
  data: MatchState;
}

/**
 * Buffers incoming match score updates by `delaySec` seconds when streaming is active
 * so TV/YouTube broadcast delay does not get spoiled by instant API score updates.
 */
export function useDelayedMatch(
  match: MatchState,
  delaySec: SpoilerDelaySeconds,
  isDelayActive: boolean
): MatchState {
  const activeDelayMs = isDelayActive && delaySec > 0 ? delaySec * 1000 : 0;
  const queueRef = useRef<SnapshotEntry[]>([]);
  const lastMatchIdRef = useRef<string>(match.id);
  const lastSignatureRef = useRef<string>('');
  const [delayedMatch, setDelayedMatch] = useState<MatchState>(match);

  const matchSignature = [
    match.id,
    match.score,
    match.wickets,
    match.balls,
    match.liveBallEvent || '',
    (match.liveRecentBalls || []).join(','),
    match.liveStatusText || '',
    match.footballScore1 ?? 0,
    match.footballScore2 ?? 0,
    match.footballMinute || '',
    (match.footballGoals || []).length,
    match.liveStreamUrl || '',
    match.cricfyChannelName || '',
    match.team1,
    match.team2,
  ].join('|');

  useEffect(() => {
    if (lastMatchIdRef.current !== match.id || activeDelayMs === 0) {
      lastMatchIdRef.current = match.id;
      queueRef.current = [{ ts: Date.now(), data: match }];
      lastSignatureRef.current = matchSignature;
      setDelayedMatch(match);
      return;
    }

    if (queueRef.current.length === 0) {
      queueRef.current = [{ ts: Date.now() - activeDelayMs, data: match }];
      lastSignatureRef.current = matchSignature;
      setDelayedMatch(match);
      return;
    }

    if (lastSignatureRef.current !== matchSignature) {
      lastSignatureRef.current = matchSignature;
      const now = Date.now();
      queueRef.current.push({ ts: now, data: match });
      // Keep stream metadata up to date immediately even while delaying score fields
      setDelayedMatch((prev) => ({
        ...prev,
        liveStreamUrl: match.liveStreamUrl,
        cricfyChannelName: match.cricfyChannelName,
      }));
    }
  }, [match, matchSignature, activeDelayMs]);

  useEffect(() => {
    if (activeDelayMs === 0) return;

    const timer = window.setInterval(() => {
      const cutoff = Date.now() - activeDelayMs;
      const q = queueRef.current;
      if (q.length === 0) return;

      let chosenIdx = -1;
      for (let i = 0; i < q.length; i++) {
        if (q[i].ts <= cutoff) {
          chosenIdx = i;
        } else {
          break;
        }
      }

      if (chosenIdx >= 0) {
        const chosen = q[chosenIdx].data;
        queueRef.current = q.slice(chosenIdx);
        setDelayedMatch({
          ...chosen,
          liveStreamUrl: match.liveStreamUrl,
          cricfyChannelName: match.cricfyChannelName,
        });
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [activeDelayMs, match.liveStreamUrl, match.cricfyChannelName]);

  return activeDelayMs > 0 ? delayedMatch : match;
}
