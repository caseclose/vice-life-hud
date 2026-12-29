import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  CloudRain,
  Disc3,
  ExternalLink,
  FolderOpen,
  Headphones,
  Link2,
  Pause,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
  Timer,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { api } from '../api';
import { localizeAmbient, localizeStation, useLang } from '../i18n';
import {
  AMBIENT_CHANNELS,
  AmbientKind,
  CustomAudioSource,
  FM_STATIONS,
  FmRegion,
  FmStation,
  MusicPlatform,
  ambientSynth,
  clearMediaSession,
  parseExternalMusicLink,
  playTuneStatic,
  updateMediaSession,
} from '../radioEngine';
import { playHudSound } from '../sound';
import { HudState } from '../types';

type DeckTab = 'fm' | 'ambient' | 'custom' | 'focus';
type RegionFilter = 'all' | FmRegion;
type ActiveKind = 'none' | 'fm' | 'ambient' | 'embed' | 'local' | 'stream';
type PlaybackStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'error';

interface LocalTrack {
  id: string;
  name: string;
  url: string;
  size: number;
}

interface Props {
  soundOn: boolean;
  today: string;
  onUpdated: (state: HudState) => void;
}

const LS_CUSTOM_SOURCES = 'hud_radio_custom_sources_v1';
const LS_LAST_STATION = 'hud_radio_last_station_v1';
const LS_VOLUME = 'hud_radio_volume_v1';

function loadCustomSources(): CustomAudioSource[] {
  try {
    const raw = localStorage.getItem(LS_CUSTOM_SOURCES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: CustomAudioSource[] = [];
    const seen = new Set<string>();
    for (const item of parsed) {
      if (!item || typeof item !== 'object' || typeof item.rawUrl !== 'string') continue;
      const reparsed = parseExternalMusicLink(
        item.rawUrl,
        typeof item.title === 'string' ? item.title : undefined
      );
      if (!reparsed || seen.has(reparsed.id)) continue;
      seen.add(reparsed.id);
      valid.push(reparsed);
    }
    return valid;
  } catch {
    return [];
  }
}

function saveCustomSources(items: CustomAudioSource[]): void {
  try {
    localStorage.setItem(LS_CUSTOM_SOURCES, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}

function loadSavedStationId(): string {
  try {
    const id = localStorage.getItem(LS_LAST_STATION);
    if (id && FM_STATIONS.some((s) => s.id === id)) return id;
  } catch {
    // ignore
  }
  return 'nightride';
}

function loadSavedVolume(): number {
  try {
    const v = parseFloat(localStorage.getItem(LS_VOLUME) || '');
    if (Number.isFinite(v) && v >= 0 && v <= 1) return v;
  } catch {
    // ignore
  }
  return 0.65;
}

function formatCountdown(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

function getEmbedHeight(source: CustomAudioSource): number {
  if (source.platform === 'netease') {
    if (source.embedUrl && source.embedUrl.includes('height=66')) return 86;
    return 320;
  }
  if (source.platform === 'spotify') return 152;
  if (source.platform === 'apple') return 175;
  return 220;
}

export const RadioDock: React.FC<Props> = ({ soundOn, today, onUpdated }) => {
  const { lang, t } = useLang();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const usedFallbackRef = useRef<boolean>(false);
  const objectUrlsRef = useRef<Set<string>>(new Set());
  const playSeqRef = useRef<number>(0);
  const focusCompletedFiredRef = useRef<boolean>(false);

  const [open, setOpen] = useState(false);
  const [deckTab, setDeckTab] = useState<DeckTab>('fm');
  const [regionFilter, setRegionFilter] = useState<RegionFilter>('all');
  const [fmQuery, setFmQuery] = useState<string>('');

  // Core audio state
  const [activeKind, setActiveKind] = useState<ActiveKind>('none');
  const [status, setStatus] = useState<PlaybackStatus>('idle');
  const [statusMsg, setStatusMsg] = useState('');
  const [stationId, setStationId] = useState<string>(loadSavedStationId);
  const [ambientId, setAmbientId] = useState<AmbientKind | null>(null);
  const [volume, setVolume] = useState<number>(loadSavedVolume);
  const [muted, setMuted] = useState<boolean>(false);
  const [rainOverlay, setRainOverlay] = useState<boolean>(false);
  const [rainVol, setRainVol] = useState<number>(0.3);

  // Custom sources & embeds
  const [customSources, setCustomSources] = useState<CustomAudioSource[]>(loadCustomSources);
  const [activeEmbedSource, setActiveEmbedSource] = useState<CustomAudioSource | null>(null);
  const [activeQqSource, setActiveQqSource] = useState<CustomAudioSource | null>(null);
  const [activeStreamSource, setActiveStreamSource] = useState<CustomAudioSource | null>(null);
  const [linkInput, setLinkInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [linkErr, setLinkErr] = useState('');

  // Local device files
  const [localTracks, setLocalTracks] = useState<LocalTrack[]>([]);
  const [localIndex, setLocalIndex] = useState<number>(-1);

  // Focus Radio timer (deadline-based, never auto-logs XP!)
  const [focusPresetMin, setFocusPresetMin] = useState<25 | 45 | 60>(25);
  const [focusTargetMin, setFocusTargetMin] = useState<number>(25);
  const [focusRemainingSec, setFocusRemainingSec] = useState<number>(25 * 60);
  const [focusRunning, setFocusRunning] = useState<boolean>(false);
  const [focusDeadlineMs, setFocusDeadlineMs] = useState<number | null>(null);
  const [focusNote, setFocusNote] = useState<string>('');
  const [focusCompletedMin, setFocusCompletedMin] = useState<number | null>(null);
  const [focusLogging, setFocusLogging] = useState<boolean>(false);
  const [focusLogErr, setFocusLogErr] = useState<string>('');

  const platformLabels: Record<MusicPlatform, string> = useMemo(
    () => ({
      netease: t('NetEase', '网易云', '網易雲'),
      qq: t('QQ Music VIP', 'QQ音乐 VIP', 'QQ音楽 VIP'),
      spotify: 'Spotify',
      apple: 'Apple Music',
      stream: t('Direct Stream', '直链音频', '直接ストリーム'),
    }),
    [t]
  );

  const currentStation: FmStation = useMemo(
    () => FM_STATIONS.find((s) => s.id === stationId) || FM_STATIONS[0],
    [stationId]
  );

  const currentAmbient = useMemo(
    () => AMBIENT_CHANNELS.find((a) => a.id === ambientId) || null,
    [ambientId]
  );

  const currentLocalTrack = useMemo(
    () => (localIndex >= 0 && localIndex < localTracks.length ? localTracks[localIndex] : null),
    [localTracks, localIndex]
  );

  const regionCounts = useMemo(() => {
    const counts = { all: FM_STATIONS.length, na: 0, eu: 0, asia: 0, vice: 0 };
    for (const s of FM_STATIONS) counts[s.region] += 1;
    return counts;
  }, []);

  const visibleStations = useMemo(() => {
    const byRegion = regionFilter === 'all' ? FM_STATIONS : FM_STATIONS.filter((s) => s.region === regionFilter);
    const q = fmQuery.trim().toLowerCase();
    if (!q) return byRegion;
    return byRegion.filter((s) => {
      const en = localizeStation(s, 'en');
      const ja = localizeStation(s, 'ja');
      return `${s.freq} ${s.name} ${s.city} ${s.zh} ${s.vibe} ${en.city} ${en.tag} ${en.vibe} ${ja.city} ${ja.tag} ${ja.vibe} ${s.bitrate || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [regionFilter, fmQuery]);

  // Cleanup all audio, MediaSession handlers & object URLs on unmount
  useEffect(() => {
    return () => {
      playSeqRef.current += 1;
      ambientSynth.stop();
      ambientSynth.setRainOverlay(false, 0);
      clearMediaSession();
      if (audioRef.current) {
        try {
          audioRef.current.pause();
          audioRef.current.removeAttribute('src');
          audioRef.current.load();
        } catch {
          // ignore
        }
      }
      for (const u of objectUrlsRef.current) {
        try {
          URL.revokeObjectURL(u);
        } catch {
          // ignore
        }
      }
      objectUrlsRef.current.clear();
    };
  }, []);

  // Close drawer on Escape
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  // Sync volume & mute to <audio>, main ambient, and rain overlay
  useEffect(() => {
    const effVol = muted ? 0 : volume;
    if (audioRef.current) {
      audioRef.current.volume = effVol;
      audioRef.current.muted = muted;
    }
    if (activeKind === 'ambient' && status === 'playing') {
      ambientSynth.setVolume(effVol);
    }
    ambientSynth.setRainOverlay(rainOverlay && !muted, rainVol);
    try {
      localStorage.setItem(LS_VOLUME, String(volume));
    } catch {
      // ignore
    }
  }, [volume, muted, rainOverlay, rainVol, activeKind, status]);

  // Deadline-based Focus timer tick
  useEffect(() => {
    if (!focusRunning || focusDeadlineMs === null) return;
    const syncRemaining = () => {
      const rem = Math.max(0, Math.ceil((focusDeadlineMs - Date.now()) / 1000));
      setFocusRemainingSec(rem);
    };
    syncRemaining();
    const id = window.setInterval(syncRemaining, 500);
    const onVis = () => {
      if (document.visibilityState === 'visible') syncRemaining();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [focusRunning, focusDeadlineMs]);

  useEffect(() => {
    if (!focusRunning || focusDeadlineMs === null || focusRemainingSec > 0) return;
    if (focusCompletedFiredRef.current) return;
    focusCompletedFiredRef.current = true;
    setFocusRunning(false);
    setFocusDeadlineMs(null);
    setFocusCompletedMin(focusTargetMin);
    setFocusLogErr('');
    playHudSound('mission', soundOn);
  }, [focusRunning, focusDeadlineMs, focusRemainingSec, focusTargetMin, soundOn]);

  const stopHtmlAudio = useCallback(() => {
    playSeqRef.current += 1;
    const audio = audioRef.current;
    if (!audio) return;
    try {
      audio.pause();
    } catch {
      // ignore
    }
  }, []);

  const errAutoplay = t(
    'Browser blocked autoplay — click Play once more',
    '浏览器拦截自动播放，再点一次播放即可',
    '自動再生がブロックされました。もう一度再生を押してください'
  );
  const errStreamDown = t(
    'Stream temporarily unreachable — try another station or Offline Ambient',
    '当前电台流暂不可达，可切其他频段或开启「离线氛围」',
    'この局に接続できません。別の局または「オフライン環境音」をお試しください'
  );

  const tryFmFallback = useCallback(
    (station: FmStation) => {
      const audio = audioRef.current;
      if (!audio || usedFallbackRef.current || !station.fallbackUrl) {
        setStatus('error');
        setStatusMsg(errStreamDown);
        return;
      }
      const seq = ++playSeqRef.current;
      usedFallbackRef.current = true;
      setStatus('loading');
      setStatusMsg(
        t(
          'Primary stream busy, switching to fallback...',
          '主频段拥挤，正在自动切至备用流...',
          'メイン回線が混雑中、バックアップ局へ切替中...'
        )
      );
      audio.src = station.fallbackUrl;
      audio.volume = muted ? 0 : volume;
      audio.muted = muted;
      audio.load();
      audio
        .play()
        .then(() => {
          if (seq !== playSeqRef.current) return;
          setStatus('playing');
          setStatusMsg('');
        })
        .catch((err: any) => {
          if (seq !== playSeqRef.current) return;
          setStatus('error');
          setStatusMsg(err?.name === 'NotAllowedError' ? errAutoplay : errStreamDown);
        });
    },
    [errAutoplay, errStreamDown, muted, t, volume]
  );

  const playFmStation = useCallback(
    (station: FmStation) => {
      const seq = ++playSeqRef.current;
      setStationId(station.id);
      try {
        localStorage.setItem(LS_LAST_STATION, station.id);
      } catch {
        // ignore
      }
      ambientSynth.stop();
      setAmbientId(null);
      setActiveEmbedSource(null);
      setActiveStreamSource(null);
      setActiveKind('fm');
      setStatus('loading');
      setStatusMsg('');
      usedFallbackRef.current = false;
      playTuneStatic(soundOn && !muted);

      const audio = audioRef.current;
      if (!audio) return;
      audio.src = station.url;
      audio.volume = muted ? 0 : volume;
      audio.muted = muted;
      audio.load();
      audio
        .play()
        .then(() => {
          if (seq !== playSeqRef.current) return;
          setStatus('playing');
          setStatusMsg('');
        })
        .catch((err: any) => {
          if (seq !== playSeqRef.current) return;
          if (err?.name === 'NotAllowedError') {
            setStatus('error');
            setStatusMsg(errAutoplay);
            return;
          }
          if (!usedFallbackRef.current && station.fallbackUrl) {
            tryFmFallback(station);
            return;
          }
          setStatus('error');
          setStatusMsg(errStreamDown);
        });
    },
    [errAutoplay, errStreamDown, muted, soundOn, tryFmFallback, volume]
  );

  const playAmbient = useCallback(
    (kind: AmbientKind) => {
      if (activeKind === 'ambient' && ambientId === kind && status === 'playing') {
        playSeqRef.current += 1;
        ambientSynth.stop();
        setStatus('paused');
        return;
      }
      stopHtmlAudio();
      const seq = ++playSeqRef.current;
      setActiveEmbedSource(null);
      setActiveStreamSource(null);
      setAmbientId(kind);
      setActiveKind('ambient');
      setStatus('loading');
      setStatusMsg('');
      void (async () => {
        try {
          const ok = await ambientSynth.start(kind, muted ? 0 : volume);
          if (seq !== playSeqRef.current) return;
          if (ok) {
            setStatus('playing');
            setStatusMsg('');
          } else {
            setStatus('error');
            setStatusMsg(errAutoplay);
          }
        } catch {
          if (seq !== playSeqRef.current) return;
          setStatus('error');
          setStatusMsg(errAutoplay);
        }
      })();
    },
    [activeKind, ambientId, errAutoplay, muted, status, stopHtmlAudio, volume]
  );

  const playLocalTrackAt = useCallback(
    (index: number, tracksList?: LocalTrack[]) => {
      const list = tracksList || localTracks;
      if (index < 0 || index >= list.length) return;
      const track = list[index];
      const seq = ++playSeqRef.current;
      ambientSynth.stop();
      setAmbientId(null);
      setActiveEmbedSource(null);
      setActiveStreamSource(null);
      setLocalIndex(index);
      setActiveKind('local');
      setStatus('loading');
      setStatusMsg('');
      usedFallbackRef.current = true;

      const audio = audioRef.current;
      if (!audio) return;
      audio.src = track.url;
      audio.volume = muted ? 0 : volume;
      audio.muted = muted;
      audio.load();
      audio
        .play()
        .then(() => {
          if (seq !== playSeqRef.current) return;
          setStatus('playing');
          setStatusMsg('');
        })
        .catch((err: any) => {
          if (seq !== playSeqRef.current) return;
          setStatus('error');
          setStatusMsg(
            err?.name === 'NotAllowedError'
              ? errAutoplay
              : t(
                  'Unable to play local audio file — check format',
                  '本地音频暂无法播放，请检查文件格式',
                  'ローカル音声を再生できません。ファイル形式を確認してください'
                )
          );
        });
    },
    [errAutoplay, localTracks, muted, t, volume]
  );

  const activateCustomSource = useCallback(
    (src: CustomAudioSource) => {
      setLinkErr('');
      if (src.platform === 'qq') {
        setActiveQqSource(src);
        return;
      }
      if (src.platform === 'stream' && src.streamUrl) {
        const seq = ++playSeqRef.current;
        ambientSynth.stop();
        setAmbientId(null);
        setActiveEmbedSource(null);
        setActiveQqSource(null);
        setActiveStreamSource(src);
        setActiveKind('stream');
        setStatus('loading');
        setStatusMsg('');
        usedFallbackRef.current = true;

        const audio = audioRef.current;
        if (!audio) return;
        audio.src = src.streamUrl;
        audio.volume = muted ? 0 : volume;
        audio.muted = muted;
        audio.load();
        audio
          .play()
          .then(() => {
            if (seq !== playSeqRef.current) return;
            setStatus('playing');
            setStatusMsg('');
          })
          .catch((err: any) => {
            if (seq !== playSeqRef.current) return;
            setStatus('error');
            setStatusMsg(
              err?.name === 'NotAllowedError'
                ? errAutoplay
                : t(
                    'Direct stream failed — check CORS or open original link',
                    '直链音频暂不可播放，请检查链接是否支持跨域或改用原站打开',
                    '直接ストリームを再生できません。CORS 設定または元リンクを確認してください'
                  )
            );
          });
        return;
      }
      if (src.embedUrl) {
        stopHtmlAudio();
        ambientSynth.stop();
        setAmbientId(null);
        setActiveQqSource(null);
        setActiveStreamSource(null);
        setActiveEmbedSource(src);
        setActiveKind('embed');
        setStatus('playing');
        setStatusMsg('');
        return;
      }
      window.open(src.rawUrl, '_blank', 'noopener,noreferrer');
    },
    [errAutoplay, muted, stopHtmlAudio, t, volume]
  );

  const stopEmbed = useCallback(() => {
    setActiveEmbedSource(null);
    if (activeKind === 'embed') {
      setActiveKind('none');
      setStatus('idle');
      setStatusMsg('');
    }
  }, [activeKind]);

  const handleMediaPause = useCallback(() => {
    if (activeKind === 'ambient') {
      if (status === 'playing' || status === 'loading') {
        playSeqRef.current += 1;
        ambientSynth.stop();
        setStatus('paused');
      }
      return;
    }
    if (activeKind === 'fm' || activeKind === 'local' || activeKind === 'stream') {
      const audio = audioRef.current;
      if (!audio) return;
      if (status === 'playing' || status === 'loading') {
        playSeqRef.current += 1;
        audio.pause();
        setStatus('paused');
      }
    }
  }, [activeKind, status]);

  const handleMediaPlay = useCallback(() => {
    if (activeKind === 'ambient') {
      if (status !== 'playing' && ambientId) {
        const seq = ++playSeqRef.current;
        setStatus('loading');
        setStatusMsg('');
        void (async () => {
          try {
            const ok = await ambientSynth.start(ambientId, muted ? 0 : volume);
            if (seq !== playSeqRef.current) return;
            if (ok) {
              setStatus('playing');
              setStatusMsg('');
            } else {
              setStatus('error');
              setStatusMsg(errAutoplay);
            }
          } catch {
            if (seq !== playSeqRef.current) return;
            setStatus('error');
            setStatusMsg(errAutoplay);
          }
        })();
      }
      return;
    }
    if (activeKind === 'fm' || activeKind === 'local' || activeKind === 'stream') {
      if (status === 'playing' || status === 'loading') return;
      const audio = audioRef.current;
      if (!audio) return;
      if (!audio.src && activeKind === 'fm') {
        playFmStation(currentStation);
        return;
      }
      const seq = ++playSeqRef.current;
      setStatus('loading');
      setStatusMsg('');
      audio
        .play()
        .then(() => {
          if (seq !== playSeqRef.current) return;
          setStatus('playing');
          setStatusMsg('');
        })
        .catch((err: any) => {
          if (seq !== playSeqRef.current) return;
          if (err?.name === 'NotAllowedError') {
            setStatus('error');
            setStatusMsg(errAutoplay);
            return;
          }
          if (activeKind === 'fm') {
            tryFmFallback(currentStation);
          } else {
            setStatus('error');
            setStatusMsg(
              t('Failed to resume playback — try another channel', '音频恢复播放失败，请重试或切换频道', '再生を再開できませんでした')
            );
          }
        });
      return;
    }
    if (activeKind === 'none') {
      playFmStation(currentStation);
    }
  }, [activeKind, ambientId, currentStation, errAutoplay, muted, playFmStation, status, t, tryFmFallback, volume]);

  const togglePlayPause = useCallback(() => {
    if (activeKind === 'embed') {
      setOpen(true);
      setDeckTab('custom');
      return;
    }
    if (status === 'playing' || status === 'loading') {
      handleMediaPause();
    } else {
      handleMediaPlay();
    }
  }, [activeKind, handleMediaPause, handleMediaPlay, status]);

  const stepTrack = useCallback(
    (delta: 1 | -1) => {
      if (activeKind === 'ambient') {
        const idx = AMBIENT_CHANNELS.findIndex((a) => a.id === ambientId);
        const nextIdx = (idx + delta + AMBIENT_CHANNELS.length) % AMBIENT_CHANNELS.length;
        playAmbient(AMBIENT_CHANNELS[nextIdx].id);
        return;
      }
      if (activeKind === 'local' && localTracks.length > 0) {
        const nextIdx = (localIndex + delta + localTracks.length) % localTracks.length;
        playLocalTrackAt(nextIdx);
        return;
      }
      const idx = FM_STATIONS.findIndex((s) => s.id === stationId);
      const safeIdx = idx >= 0 ? idx : 0;
      const nextStation = FM_STATIONS[(safeIdx + delta + FM_STATIONS.length) % FM_STATIONS.length];
      playFmStation(nextStation);
    },
    [activeKind, ambientId, localIndex, localTracks.length, playAmbient, playFmStation, playLocalTrackAt, stationId]
  );

  const handleAudioPlaying = () => {
    setStatus('playing');
    setStatusMsg('');
  };
  const handleAudioWaiting = () => {
    if (activeKind === 'fm' || activeKind === 'local' || activeKind === 'stream') {
      setStatus('loading');
    }
  };
  const handleAudioPause = () => {
    if (activeKind === 'fm' || activeKind === 'local' || activeKind === 'stream') {
      setStatus((prev) => (prev === 'error' ? 'error' : 'paused'));
    }
  };
  const handleAudioEnded = () => {
    if (activeKind === 'local' && localTracks.length > 0) {
      const nextIdx = (localIndex + 1) % localTracks.length;
      playLocalTrackAt(nextIdx);
    } else {
      setStatus('paused');
    }
  };
  const handleAudioError = () => {
    if (activeKind === 'fm') {
      tryFmFallback(currentStation);
    } else if (activeKind === 'stream' || activeKind === 'local') {
      setStatus('error');
      setStatusMsg(
        t(
          'Audio failed to load — verify file format or stream URL',
          '音频加载失败，请检查文件格式或直链可用性',
          '音声の読み込みに失敗しました。形式またはURLを確認してください'
        )
      );
    }
  };

  const nowPlaying = useMemo(() => {
    if (activeKind === 'fm') {
      const loc = localizeStation(currentStation, lang);
      return {
        badge: `${currentStation.freq} FM`,
        title: currentStation.name,
        sub: `${loc.city} · ${loc.vibe}`,
        accent: currentStation.accent,
      };
    }
    if (activeKind === 'ambient' && currentAmbient) {
      const loc = localizeAmbient(currentAmbient, lang);
      return {
        badge: currentAmbient.code,
        title: loc.name,
        sub: loc.desc,
        accent: currentAmbient.accent,
      };
    }
    if (activeKind === 'embed' && activeEmbedSource) {
      return {
        badge: platformLabels[activeEmbedSource.platform],
        title: activeEmbedSource.title,
        sub: t(
          'Playing in background · persists across tabs',
          '后台保活播放中 · 切换页面不中断',
          'バックグラウンド再生中 · タブ切替でも継続'
        ),
        accent: 'var(--accent)',
      };
    }
    if (activeKind === 'stream' && activeStreamSource) {
      return {
        badge: t('STREAM', '直链', 'ストリーム'),
        title: activeStreamSource.title,
        sub: t('Custom audio stream', '自定义音频流', 'カスタム音声ストリーム'),
        accent: 'var(--primary)',
      };
    }
    if (activeKind === 'local' && currentLocalTrack) {
      return {
        badge: t(
          `LOCAL ${localIndex + 1}/${localTracks.length}`,
          `本地 ${localIndex + 1}/${localTracks.length}`,
          `ローカル ${localIndex + 1}/${localTracks.length}`
        ),
        title: currentLocalTrack.name,
        sub: t('Device local playlist', '设备本地播放列表', '端末のローカル再生リスト'),
        accent: 'var(--good)',
      };
    }
    if (rainOverlay) {
      return {
        badge: t('RAIN LAYER', '雨声叠底', '雨音レイヤー'),
        title: t('Offline rain ambiance active', '离线雨声伴随中', 'オフライン雨音を再生中'),
        sub: t(
          'Layer over any FM station or playlist anytime',
          '可随时叠加任意 FM 电台或歌单',
          '任意の FM 局やプレイリストに重ねて再生できます'
        ),
        accent: '#38bdf8',
      };
    }
    if (focusRunning || focusCompletedMin !== null) {
      return {
        badge: t('FOCUS', '专注电台', '集中タイマー'),
        title:
          focusCompletedMin !== null
            ? t(
                `Completed ${focusCompletedMin}m deep focus`,
                `已完成 ${focusCompletedMin} 分钟专注`,
                `${focusCompletedMin} 分間の集中を完了`
              )
            : t('Focus countdown running', '专注计时进行中', '集中カウントダウン実行中'),
        sub: t(
          'Tap to open timer or pair with background radio',
          '点此展开计时面板或搭配背景电台',
          'タップしてタイマーを開くか、BGM ラジオと併用'
        ),
        accent: 'var(--gold)',
      };
    }
    return {
      badge: `${currentStation.freq} FM`,
      title: t('VICE FM Standby', 'VICE FM 待机', 'VICE FM 待機中'),
      sub: t(
        'Pick any live station, offline ambient synth, or playlist to start',
        '点击任意电台、离线白噪音或歌单开启伴随播放',
        'FM 局・オフライン環境音・プレイリストを選んで再生'
      ),
      accent: 'var(--primary)',
    };
  }, [
    activeEmbedSource,
    activeKind,
    activeStreamSource,
    currentAmbient,
    currentLocalTrack,
    currentStation,
    focusCompletedMin,
    focusRunning,
    lang,
    localIndex,
    localTracks.length,
    platformLabels,
    rainOverlay,
    t,
  ]);

  useEffect(() => {
    if (activeKind === 'none') {
      clearMediaSession();
      return;
    }
    updateMediaSession({
      title: `${nowPlaying.badge} · ${nowPlaying.title}`,
      artist: nowPlaying.sub,
      album: 'VICE LIFE HUD // RADIO',
      playbackState: status === 'playing' || activeKind === 'embed' ? 'playing' : 'paused',
      onPlay: activeKind === 'embed' ? undefined : handleMediaPlay,
      onPause: activeKind === 'embed' ? undefined : handleMediaPause,
      onNext: activeKind === 'embed' ? undefined : () => stepTrack(1),
      onPrev: activeKind === 'embed' ? undefined : () => stepTrack(-1),
    });
  }, [activeKind, handleMediaPause, handleMediaPlay, nowPlaying, status, stepTrack]);

  const handleAddCustomSource = (e: React.FormEvent) => {
    e.preventDefault();
    setLinkErr('');
    const parsed = parseExternalMusicLink(linkInput, titleInput);
    if (!parsed) {
      setLinkErr(
        t(
          'No valid http/https link detected — paste a full URL or share text',
          '未识别到有效的 http/https 链接，请粘贴完整分享文本或 URL',
          '有効な http/https リンクが見つかりません。URL を貼り付けてください'
        )
      );
      return;
    }
    setCustomSources((prev) => {
      const next = [parsed, ...prev.filter((x) => x.id !== parsed.id)];
      saveCustomSources(next);
      return next;
    });
    setLinkInput('');
    setTitleInput('');
    activateCustomSource(parsed);
  };

  const handleDeleteCustomSource = (id: string) => {
    setCustomSources((prev) => {
      const next = prev.filter((x) => x.id !== id);
      saveCustomSources(next);
      return next;
    });
    if (activeEmbedSource?.id === id) stopEmbed();
    if (activeQqSource?.id === id) setActiveQqSource(null);
    if (activeStreamSource?.id === id) {
      stopHtmlAudio();
      setActiveStreamSource(null);
      setActiveKind('none');
      setStatus('idle');
    }
  };

  const handlePickLocalFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const added: LocalTrack[] = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      const url = URL.createObjectURL(f);
      objectUrlsRef.current.add(url);
      added.push({
        id: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        name: f.name.replace(/\.[^.]+$/, ''),
        url,
        size: f.size,
      });
    }
    const nextList = [...localTracks, ...added];
    const startIdx = localTracks.length;
    setLocalTracks(nextList);
    e.target.value = '';
    playLocalTrackAt(startIdx, nextList);
  };

  const handleRemoveLocalTrack = (idx: number) => {
    const target = localTracks[idx];
    if (!target) return;
    try {
      URL.revokeObjectURL(target.url);
    } catch {
      // ignore
    }
    objectUrlsRef.current.delete(target.url);

    const nextList = localTracks.filter((_, i) => i !== idx);
    setLocalTracks(nextList);
    if (activeKind === 'local') {
      if (nextList.length === 0) {
        stopHtmlAudio();
        setLocalIndex(-1);
        setActiveKind('none');
        setStatus('idle');
      } else if (idx === localIndex) {
        playLocalTrackAt(Math.min(idx, nextList.length - 1), nextList);
      } else if (idx < localIndex) {
        setLocalIndex((cur) => Math.max(0, cur - 1));
      }
    }
  };

  const handleClearLocalTracks = () => {
    for (const item of localTracks) {
      try {
        URL.revokeObjectURL(item.url);
      } catch {
        // ignore
      }
      objectUrlsRef.current.delete(item.url);
    }
    setLocalTracks([]);
    setLocalIndex(-1);
    if (activeKind === 'local') {
      stopHtmlAudio();
      setActiveKind('none');
      setStatus('idle');
    }
  };

  const selectFocusPreset = (min: 25 | 45 | 60) => {
    setFocusRunning(false);
    setFocusDeadlineMs(null);
    focusCompletedFiredRef.current = false;
    setFocusPresetMin(min);
    setFocusTargetMin(min);
    setFocusRemainingSec(min * 60);
    setFocusCompletedMin(null);
    setFocusLogErr('');
  };

  const resetFocusTimer = () => {
    setFocusRunning(false);
    setFocusDeadlineMs(null);
    focusCompletedFiredRef.current = false;
    setFocusTargetMin(focusPresetMin);
    setFocusRemainingSec(focusPresetMin * 60);
    setFocusCompletedMin(null);
    setFocusLogErr('');
  };

  const toggleFocusTimer = () => {
    if (focusRunning) {
      const rem =
        focusDeadlineMs !== null
          ? Math.max(0, Math.ceil((focusDeadlineMs - Date.now()) / 1000))
          : focusRemainingSec;
      setFocusRemainingSec(rem);
      setFocusDeadlineMs(null);
      setFocusRunning(false);
      return;
    }
    const baseSec = focusRemainingSec <= 0 ? focusPresetMin * 60 : focusRemainingSec;
    if (focusRemainingSec <= 0) {
      setFocusRemainingSec(baseSec);
      setFocusCompletedMin(null);
    }
    focusCompletedFiredRef.current = false;
    setFocusTargetMin(focusPresetMin);
    setFocusDeadlineMs(Date.now() + baseSec * 1000);
    setFocusRunning(true);
  };

  const handleConfirmFocusXp = async () => {
    if (!focusCompletedMin) return;
    setFocusLogging(true);
    setFocusLogErr('');
    try {
      const res = await api.postEvent({
        date: today,
        dim: 'craft',
        type: 'deep_work',
        value: focusCompletedMin,
        unit: 'min',
        note:
          focusNote.trim() ||
          t(
            `VICE FM Focus session (${focusCompletedMin}m)`,
            `VICE FM 专注电台 ${focusCompletedMin} 分钟深潜`,
            `VICE FM 集中セッション（${focusCompletedMin}分）`
          ),
        source: 'hud_radio_focus',
      });
      onUpdated(res.state);
      setFocusCompletedMin(null);
      setFocusRemainingSec(focusPresetMin * 60);
      setFocusNote('');
    } catch (ex: any) {
      setFocusLogErr(ex?.message || t('Save failed, please retry', '写入失败，请稍后重试', '保存に失敗しました'));
    } finally {
      setFocusLogging(false);
    }
  };

  const isPlayingOrLoading = status === 'playing' || status === 'loading';
  const isDockActive =
    isPlayingOrLoading ||
    Boolean(activeEmbedSource) ||
    focusRunning ||
    focusCompletedMin !== null ||
    rainOverlay;

  return (
    <>
      <audio
        ref={audioRef}
        preload="none"
        onPlaying={handleAudioPlaying}
        onWaiting={handleAudioWaiting}
        onPause={handleAudioPause}
        onEnded={handleAudioEnded}
        onError={handleAudioError}
        style={{ display: 'none' }}
      />

      {/* Compact Floating Trigger / Mini-Player Dock */}
      <div className={`radio-dock ${isDockActive ? 'is-active' : 'is-idle'}`}>
        {!isDockActive ? (
          <button
            type="button"
            className="radio-fab"
            onClick={() => setOpen(true)}
            aria-label={t('Open VICE FM Radio Console', '打开 VICE FM 电台控制台', 'VICE FM ラジオを開く')}
          >
            <Radio size={15} />
            <span className="radio-fab-label">VICE FM</span>
            <span className="radio-fab-dot" />
          </button>
        ) : (
          <div className="radio-mini-bar">
            <button
              type="button"
              className="radio-mini-main"
              onClick={() => {
                if (focusCompletedMin !== null) setDeckTab('focus');
                setOpen(true);
              }}
              title={t('Expand VICE FM Console', '展开 VICE FM 电台控制台', 'VICE FM パネルを展開')}
            >
              <span
                className={`radio-eq ${status === 'playing' || activeKind === 'embed' || rainOverlay ? 'playing' : ''}`}
                aria-hidden="true"
              >
                <i />
                <i />
                <i />
              </span>
              <span className="radio-mini-text">
                <span className="radio-mini-freq">{nowPlaying.badge}</span>
                <span className="radio-mini-title">
                  {status === 'loading' ? t('Buffering...', '调频缓冲中...', 'バッファ中...') : nowPlaying.title}
                </span>
              </span>
              {focusRunning && (
                <span className="pill pill-gold radio-mini-timer">
                  <Timer size={11} />
                  {formatCountdown(focusRemainingSec)}
                </span>
              )}
              {focusCompletedMin !== null && (
                <span className="pill pill-good radio-mini-timer">{t('Log +XP', '确认 +XP', '+XP 記録')}</span>
              )}
            </button>

            <div className="radio-mini-actions">
              {activeKind !== 'embed' && (
                <button
                  type="button"
                  className="btn btn-icon radio-mini-btn"
                  onClick={() => stepTrack(-1)}
                  title={t('Previous station', '上一频道', '前の局')}
                  aria-label={t('Previous station', '上一频道', '前の局')}
                >
                  <SkipBack size={13} />
                </button>
              )}
              <button
                type="button"
                className="btn btn-icon radio-mini-btn radio-mini-play"
                onClick={togglePlayPause}
                title={
                  activeKind === 'embed'
                    ? t('Open embedded player', '展开内嵌播放器', '埋込プレーヤーを開く')
                    : isPlayingOrLoading
                    ? t('Pause', '暂停', '一時停止')
                    : t('Play', '播放', '再生')
                }
                aria-label={
                  activeKind === 'embed'
                    ? t('Open embedded player', '展开内嵌播放器', '埋込プレーヤーを開く')
                    : isPlayingOrLoading
                    ? t('Pause', '暂停', '一時停止')
                    : t('Play', '播放', '再生')
                }
              >
                {activeKind === 'embed' ? (
                  <Disc3 size={14} className="spin-icon" />
                ) : isPlayingOrLoading ? (
                  <Pause size={14} />
                ) : (
                  <Play size={14} />
                )}
              </button>
              {activeKind !== 'embed' && (
                <button
                  type="button"
                  className="btn btn-icon radio-mini-btn"
                  onClick={() => stepTrack(1)}
                  title={t('Next station', '下一频道', '次の局')}
                  aria-label={t('Next station', '下一频道', '次の局')}
                >
                  <SkipForward size={13} />
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Persistent Deck Layer */}
      <div
        className={`radio-deck-layer ${open ? 'is-open' : 'is-closed'}`}
        aria-hidden={!open}
        onClick={() => open && setOpen(false)}
      >
        <div
          className={`radio-deck ${open ? 'is-open' : 'is-closed'}`}
          role={open ? 'dialog' : undefined}
          aria-modal={open || undefined}
          aria-label={t('VICE FM Radio Console', 'VICE FM 电台控制台', 'VICE FM ラジオコンソール')}
          onClick={(e) => e.stopPropagation()}
        >
          {open ? (
            <div className="radio-deck-top">
              <div className="radio-deck-head">
                <div className="radio-deck-brand">
                  <span className="radio-deck-icon">
                    <Radio size={16} />
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div className="card-title" style={{ fontSize: 15 }}>
                      {t(
                        'VICE FM // COMPANION RADIO',
                        'VICE FM // 全局伴随电台',
                        'VICE FM // コンパニオンラジオ'
                      )}
                    </div>
                    <div className="card-sub">
                      {t(
                        `Persists across tabs · ${FM_STATIONS.length} live FM stations, offline ambient synth, playlists & local audio`,
                        `切 Tab / 关抽屉不中断 · ${FM_STATIONS.length} 台全球高清直播、离线氛围、VIP 歌单与本地音频`,
                        `タブ切替でも再生継続 · ${FM_STATIONS.length}局の海外ライブFM・オフライン環境音・プレイリスト・ローカル音源`
                      )}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-icon"
                  onClick={() => setOpen(false)}
                  aria-label={t('Close radio panel', '收起电台面板', 'ラジオパネルを閉じる')}
                >
                  <X size={16} />
                </button>
              </div>

              {/* Now Playing Strip */}
              <div className="radio-now-strip">
                <div className="radio-now-left">
                  <span
                    className={`radio-eq ${status === 'playing' || activeKind === 'embed' ? 'playing' : ''}`}
                    style={{ color: nowPlaying.accent }}
                    aria-hidden="true"
                  >
                    <i />
                    <i />
                    <i />
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div className="radio-now-title-row">
                      <span className="pill pill-primary">{nowPlaying.badge}</span>
                      <span className="radio-now-title">{nowPlaying.title}</span>
                    </div>
                    <div className="radio-now-sub">
                      {statusMsg ||
                        (status === 'loading'
                          ? t('Tuning live audio stream...', '正在调频连接音频流...', 'ライブストリーム接続中...')
                          : nowPlaying.sub)}
                    </div>
                  </div>
                </div>
                <div className="radio-now-btns">
                  {activeKind === 'embed' ? (
                    <>
                      {deckTab !== 'custom' && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => setDeckTab('custom')}
                        >
                          <Disc3 size={13} />
                          <span>{t('Open Embed', '前往内嵌', '埋込へ')}</span>
                        </button>
                      )}
                      <button type="button" className="btn btn-sm" onClick={stopEmbed}>
                        <X size={13} />
                        <span>{t('Stop Embed', '停止内嵌', '停止')}</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="btn btn-icon btn-sm"
                        onClick={() => stepTrack(-1)}
                        title={t('Previous station', '上一频道', '前の局')}
                        aria-label={t('Previous station', '上一频道', '前の局')}
                      >
                        <SkipBack size={14} />
                      </button>
                      <button type="button" className="btn btn-primary btn-sm" onClick={togglePlayPause}>
                        {isPlayingOrLoading ? <Pause size={14} /> : <Play size={14} />}
                        <span>
                          {isPlayingOrLoading ? t('Pause', '暂停', '一時停止') : t('Play', '播放', '再生')}
                        </span>
                      </button>
                      <button
                        type="button"
                        className="btn btn-icon btn-sm"
                        onClick={() => stepTrack(1)}
                        title={t('Next station', '下一频道', '次の局')}
                        aria-label={t('Next station', '下一频道', '次の局')}
                      >
                        <SkipForward size={14} />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Master Volume + Rain Overlay Controls */}
              <div className="radio-controls-row">
                <div className="radio-slider-group">
                  <button
                    type="button"
                    className={`btn btn-icon btn-sm ${muted ? 'active-toggle' : ''}`}
                    onClick={() => setMuted((m) => !m)}
                    title={muted ? t('Unmute', '取消静音', 'ミュート解除') : t('Mute', '静音', 'ミュート')}
                  >
                    {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
                  </button>
                  <input
                    type="range"
                    className="radio-range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={muted ? 0 : volume}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      setVolume(v);
                      if (v > 0 && muted) setMuted(false);
                    }}
                    aria-label={t('Master volume', '主音量', 'マスター音量')}
                  />
                  <span className="radio-pct">{Math.round((muted ? 0 : volume) * 100)}%</span>
                </div>

                <div className="radio-slider-group radio-rain-group">
                  <button
                    type="button"
                    className={`btn btn-sm ${rainOverlay ? 'btn-accent' : ''}`}
                    onClick={() => setRainOverlay((r) => !r)}
                    title={t(
                      'Layer offline procedural rain over any station',
                      '在任意电台/音乐上叠加零流量离线雨声',
                      '任意のラジオや音楽に通信量ゼロの雨音を重ねて再生'
                    )}
                  >
                    <CloudRain size={13} />
                    <span>{t('Rain Layer', '雨声叠底', '雨音重ね')}</span>
                  </button>
                  {rainOverlay && (
                    <>
                      <input
                        type="range"
                        className="radio-range"
                        min={0.05}
                        max={1}
                        step={0.05}
                        value={rainVol}
                        onChange={(e) => setRainVol(parseFloat(e.target.value))}
                        aria-label={t('Rain layer volume', '雨声叠底音量', '雨音音量')}
                      />
                      <span className="radio-pct">{Math.round(rainVol * 100)}%</span>
                    </>
                  )}
                </div>
              </div>

              {/* 4 Switchable Mode Tabs */}
              <div className="radio-mode-tabs" role="tablist" aria-label={t('Radio modes', '电台功能模式', 'ラジオモード')}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={deckTab === 'fm'}
                  className={`radio-mode-tab ${deckTab === 'fm' ? 'active' : ''}`}
                  onClick={() => setDeckTab('fm')}
                >
                  <Radio size={13} />
                  <span>{t('FM Radio', 'FM 电台', 'FM ラジオ')}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={deckTab === 'ambient'}
                  className={`radio-mode-tab ${deckTab === 'ambient' ? 'active' : ''}`}
                  onClick={() => setDeckTab('ambient')}
                >
                  <Sparkles size={13} />
                  <span>{t('Offline Ambient', '离线氛围', 'オフライン環境音')}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={deckTab === 'custom'}
                  className={`radio-mode-tab ${deckTab === 'custom' ? 'active' : ''}`}
                  onClick={() => setDeckTab('custom')}
                >
                  <Headphones size={13} />
                  <span>{t('Playlists / Local', '歌单 / VIP / 本地', 'プレイリスト / ローカル')}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={deckTab === 'focus'}
                  className={`radio-mode-tab ${deckTab === 'focus' ? 'active' : ''}`}
                  onClick={() => setDeckTab('focus')}
                >
                  <Timer size={13} />
                  <span>
                    {t('Focus Timer', '专注电台', '集中タイマー')}
                    {focusRunning ? ` ${formatCountdown(focusRemainingSec)}` : ''}
                  </span>
                </button>
              </div>

              {/* TAB 1: FM Stations */}
              {deckTab === 'fm' && (
                <div className="radio-tab-body">
                  <div className="radio-region-pills">
                    <button
                      type="button"
                      className={`btn btn-sm ${regionFilter === 'all' ? 'btn-primary' : ''}`}
                      onClick={() => setRegionFilter('all')}
                    >
                      {t(`All (${regionCounts.all})`, `全部 (${regionCounts.all})`, `すべて (${regionCounts.all})`)}
                    </button>
                    <button
                      type="button"
                      className={`btn btn-sm ${regionFilter === 'na' ? 'btn-primary' : ''}`}
                      onClick={() => setRegionFilter('na')}
                    >
                      🇺🇸 {t(`North America (${regionCounts.na})`, `北美 (${regionCounts.na})`, `北米 (${regionCounts.na})`)}
                    </button>
                    <button
                      type="button"
                      className={`btn btn-sm ${regionFilter === 'eu' ? 'btn-primary' : ''}`}
                      onClick={() => setRegionFilter('eu')}
                    >
                      🇪🇺 {t(`Europe (${regionCounts.eu})`, `欧洲 (${regionCounts.eu})`, `欧州 (${regionCounts.eu})`)}
                    </button>
                    <button
                      type="button"
                      className={`btn btn-sm ${regionFilter === 'asia' ? 'btn-primary' : ''}`}
                      onClick={() => setRegionFilter('asia')}
                    >
                      🌏 {t(`APAC (${regionCounts.asia})`, `亚太 (${regionCounts.asia})`, `アジア (${regionCounts.asia})`)}
                    </button>
                    <button
                      type="button"
                      className={`btn btn-sm ${regionFilter === 'vice' ? 'btn-primary' : ''}`}
                      onClick={() => setRegionFilter('vice')}
                    >
                      🌴 Vice ({regionCounts.vice})
                    </button>
                  </div>

                  <div className="radio-fm-toolbar">
                    <div className="radio-fm-search-wrap">
                      <Search size={13} className="radio-fm-search-icon" />
                      <input
                        type="text"
                        className="input radio-fm-search"
                        value={fmQuery}
                        onChange={(e) => setFmQuery(e.target.value)}
                        placeholder={t(
                          'Search station / city / genre (Jazz, Paris, 320k, Synth...)',
                          '搜台名 / 城市 / 风格（爵士、巴黎、320k、港乐…）',
                          '局名・都市・ジャンルを検索（ジャズ、東京、320k、シンセ…）'
                        )}
                        aria-label={t('Filter stations', '筛选电台', '放送局を検索')}
                      />
                      {fmQuery && (
                        <button
                          type="button"
                          className="radio-fm-clear"
                          onClick={() => setFmQuery('')}
                          aria-label={t('Clear search', '清空筛选', '検索をクリア')}
                        >
                          <X size={12} />
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm radio-shuffle-btn"
                      onClick={() => {
                        const pool = visibleStations.length > 0 ? visibleStations : FM_STATIONS;
                        const candidates = pool.length > 1 ? pool.filter((s) => s.id !== stationId) : pool;
                        const picked = candidates[Math.floor(Math.random() * candidates.length)];
                        if (picked) playFmStation(picked);
                      }}
                      title={t(
                        'Tune a random station in current region',
                        '在当前分区随机切换一个电台',
                        '現在のカテゴリからランダム選局'
                      )}
                    >
                      <Shuffle size={13} />
                      <span>{t('Shuffle', '随机切台', 'シャッフル')}</span>
                    </button>
                  </div>

                  {visibleStations.length === 0 ? (
                    <div className="muted-gap" style={{ marginTop: 4 }}>
                      {t(
                        'No stations match your search. Clear filter or switch to All.',
                        '当前筛选下没有匹配的电台，试试清空关键词或切回「全部」。',
                        '該当する放送局が見つかりません。検索条件をクリアするか「すべて」をお試しください。'
                      )}
                    </div>
                  ) : (
                    <div className="radio-station-grid">
                      {visibleStations.map((st) => {
                        const isCur = activeKind === 'fm' && stationId === st.id;
                        const isLive = isCur && (status === 'playing' || status === 'loading');
                        const isHiRes = st.bitrate === '320k' || st.bitrate === '256k';
                        const loc = localizeStation(st, lang);
                        return (
                          <button
                            key={st.id}
                            type="button"
                            className={`radio-station-card ${isCur ? 'active' : ''}`}
                            style={{ ['--station-accent' as any]: st.accent }}
                            onClick={() => {
                              if (isLive) {
                                togglePlayPause();
                              } else {
                                playFmStation(st);
                              }
                            }}
                          >
                            <div className="radio-station-top">
                              <span className="radio-station-freq-wrap">
                                <span className="radio-station-freq">{st.freq} FM</span>
                                {st.bitrate && (
                                  <span className={`radio-bitrate ${isHiRes ? 'is-hires' : ''}`}>
                                    {st.bitrate}
                                  </span>
                                )}
                              </span>
                              <span className="pill pill-muted">{loc.tag}</span>
                            </div>
                            <div className="radio-station-name">{st.name}</div>
                            <div className="radio-station-meta">
                              <span>{loc.city}</span>
                              {isCur && (
                                <span className="radio-station-state">
                                  {status === 'loading'
                                    ? t('BUFFERING', '缓冲中', '接続中')
                                    : status === 'playing'
                                    ? 'ON AIR'
                                    : t('PAUSED', '已暂停', '一時停止')}
                                </span>
                              )}
                            </div>
                            <div className="radio-station-vibe">{loc.vibe}</div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: Offline Procedural Web Audio Ambient */}
              {deckTab === 'ambient' && (
                <div className="radio-tab-body">
                  <div className="muted-gap" style={{ marginTop: 0, marginBottom: 10 }}>
                    {t(
                      'Pure Web Audio API procedural synthesis · zero bandwidth, works offline on flights or subways. Stack with Rain Layer above.',
                      '纯 Web Audio API 实时合成，0 流量消耗、断网/地铁/高铁均可用。支持叠加顶部「雨声叠底」。',
                      '純粋な Web Audio API リアルタイム合成。通信量ゼロ・オフライン環境でも再生可能。上部の「雨音重ね」と併用できます。'
                    )}
                  </div>
                  <div className="radio-station-grid">
                    {AMBIENT_CHANNELS.map((ch) => {
                      const isCur = activeKind === 'ambient' && ambientId === ch.id;
                      const isLive = isCur && status === 'playing';
                      const loc = localizeAmbient(ch, lang);
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          className={`radio-station-card ${isCur ? 'active' : ''}`}
                          style={{ ['--station-accent' as any]: ch.accent }}
                          onClick={() => playAmbient(ch.id)}
                        >
                          <div className="radio-station-top">
                            <span className="radio-station-freq">{ch.code}</span>
                            <span className={`pill ${isLive ? 'pill-good' : 'pill-muted'}`}>
                              {isLive ? t('ACTIVE', '合成中', '再生中') : t('OFFLINE', '离线可用', 'オフライン可')}
                            </span>
                          </div>
                          <div className="radio-station-name">{loc.name}</div>
                          <div className="radio-station-vibe">{loc.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* TAB 3: Quick Music Launchers + Saved Playlists + Direct Streams */}
              {deckTab === 'custom' && (
                <div className="radio-tab-body">
                  <div className="radio-vip-bar">
                    <div className="radio-vip-head">
                      <span className="pill pill-gold">
                        {t('MUSIC QUICK LAUNCH', '双平台 VIP 快捷直达', '音楽サービス直リンク')}
                      </span>
                      <div className="radio-vip-links">
                        <a
                          className="btn btn-sm btn-primary"
                          href="https://music.163.com"
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {t('NetEase Music', '网易云音乐', '網易雲音楽')} <ExternalLink size={12} />
                        </a>
                        <a
                          className="btn btn-sm btn-accent"
                          href="https://y.qq.com"
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {t('QQ Music', 'QQ 音乐', 'QQ音楽')} <ExternalLink size={12} />
                        </a>
                      </div>
                    </div>
                    <div className="radio-vip-tip">
                      {t(
                        'Supports Spotify, Apple Music, NetEase embedded players, QQ Music quick cards, and direct MP3/stream URLs.',
                        '支持网易云 / Spotify / Apple Music 内嵌歌单、QQ 音乐快捷卡片与 MP3 音频直链收藏。',
                        'Spotify・Apple Music・網易雲音楽の埋込再生、QQ音楽カード、MP3直リンク保存に対応しています。'
                      )}
                    </div>
                  </div>

                  <form className="radio-link-form" onSubmit={handleAddCustomSource}>
                    <div className="radio-link-inputs">
                      <input
                        className="input"
                        type="text"
                        value={linkInput}
                        onChange={(e) => setLinkInput(e.target.value)}
                        placeholder={t(
                          'Paste Spotify / Apple Music / NetEase / QQ Music link or direct MP3 stream...',
                          '粘贴网易云 / QQ 音乐 / Spotify / Apple Music 链接或 MP3 直链...',
                          'Spotify / Apple Music / 網易雲 / MP3 直リンクを貼り付け...'
                        )}
                      />
                      <div className="radio-link-row2">
                        <input
                          className="input"
                          type="text"
                          value={titleInput}
                          onChange={(e) => setTitleInput(e.target.value)}
                          placeholder={t(
                            'Playlist title (optional, auto-detected)',
                            '歌单名称（可选，留空自动识别）',
                            'プレイリスト名（任意・自動判別）'
                          )}
                        />
                        <button type="submit" className="btn btn-primary">
                          <Plus size={14} /> {t('Save & Open', '收藏并打开', '保存して開く')}
                        </button>
                      </div>
                    </div>
                    {linkErr && <div className="radio-err-text">{linkErr}</div>}
                  </form>

                  {activeQqSource && (
                    <div className="radio-qq-card">
                      <div className="radio-qq-head">
                        <span className="pill pill-gold">{t('QQ Music VIP Card', 'QQ音乐 VIP 卡片', 'QQ音楽 VIP カード')}</span>
                        <button
                          type="button"
                          className="btn btn-icon btn-sm"
                          onClick={() => setActiveQqSource(null)}
                          aria-label={t('Close card', '关闭卡片', 'カードを閉じる')}
                        >
                          <X size={13} />
                        </button>
                      </div>
                      <div className="radio-qq-title">{activeQqSource.title}</div>
                      <div className="radio-qq-note">
                        {activeQqSource.note ||
                          t(
                            'QQ Music restricts third-party iframe VIP playback — click below to launch directly in QQ Music.',
                            'QQ音乐官方限制第三方 iframe 播放 VIP 完整音频，点右侧按钮直接唤起 QQ 音乐 VIP 播放',
                            'QQ音楽は外部 iframe での VIP 再生を制限しているため、下のボタンから直接開いてください。'
                          )}
                      </div>
                      <div className="radio-qq-actions">
                        <a
                          className="btn btn-primary btn-sm"
                          href={activeQqSource.rawUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {t('Launch in QQ Music', '一键唤起 QQ 音乐 VIP 播放', 'QQ音楽で再生')} <ExternalLink size={13} />
                        </a>
                      </div>
                    </div>
                  )}

                  {customSources.length > 0 && (
                    <div className="radio-saved-list">
                      <div className="field-label" style={{ marginBottom: 6 }}>
                        {t(
                          `Saved Playlists / Streams (${customSources.length})`,
                          `已收藏歌单 / 音频源（${customSources.length}）`,
                          `保存済みプレイリスト / ストリーム（${customSources.length}）`
                        )}
                      </div>
                      {customSources.map((src) => {
                        const isCur =
                          activeEmbedSource?.id === src.id ||
                          activeStreamSource?.id === src.id ||
                          activeQqSource?.id === src.id;
                        return (
                          <div key={src.id} className={`radio-saved-item ${isCur ? 'active' : ''}`}>
                            <button
                              type="button"
                              className="radio-saved-main"
                              onClick={() => activateCustomSource(src)}
                            >
                              <span className="pill pill-primary">{platformLabels[src.platform]}</span>
                              <span className="radio-saved-title">{src.title}</span>
                            </button>
                            <div className="radio-saved-actions">
                              <a
                                className="btn btn-sm"
                                href={src.rawUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={t('Open original link', '在原站打开 VIP 无损播放', '元サイトで開く')}
                              >
                                <Link2 size={12} /> {t('Source', 'VIP原站', '元サイト')}
                              </a>
                              <button
                                type="button"
                                className="btn btn-icon btn-sm"
                                onClick={() => handleDeleteCustomSource(src.id)}
                                title={t('Delete', '删除收藏', '削除')}
                                aria-label={t('Delete', '删除收藏', '削除')}
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: Focus Radio Timer */}
              {deckTab === 'focus' && (
                <div className="radio-tab-body">
                  <div className="radio-focus-panel">
                    <div className="radio-focus-presets">
                      {([25, 45, 60] as const).map((min) => (
                        <button
                          key={min}
                          type="button"
                          className={`btn btn-sm ${focusPresetMin === min ? 'btn-primary' : ''}`}
                          onClick={() => selectFocusPreset(min)}
                        >
                          {t(`${min} min`, `${min} 分钟`, `${min} 分`)}
                        </button>
                      ))}
                    </div>

                    <div className="radio-focus-clock">{formatCountdown(focusRemainingSec)}</div>

                    <div className="radio-focus-actions">
                      <button type="button" className="btn btn-primary" onClick={toggleFocusTimer}>
                        {focusRunning ? <Pause size={15} /> : <Play size={15} />}
                        <span>
                          {focusRunning
                            ? t('Pause Timer', '暂停计时', '一時停止')
                            : t('Start Focus', '开始专注', '集中を開始')}
                        </span>
                      </button>
                      <button type="button" className="btn" onClick={resetFocusTimer}>
                        <RotateCcw size={14} /> {t('Reset', '重置', 'リセット')}
                      </button>
                    </div>

                    <div style={{ width: '100%' }}>
                      <label className="field-label">
                        {t(
                          'Focus topic (optional — only saved if you confirm logging XP)',
                          '本次专注主题（可选，仅在你手动确认入账时记录）',
                          '集中テーマ（任意・完了後に手動確定した場合のみ記録）'
                        )}
                      </label>
                      <input
                        className="input"
                        type="text"
                        value={focusNote}
                        onChange={(e) => setFocusNote(e.target.value)}
                        placeholder={t(
                          'e.g., System architecture refactor / Deep writing / Debugging',
                          '例如：系统架构重构 / 深度写作 / 代码调试',
                          '例：アーキテクチャ設計 / 論文執筆 / デバッグ'
                        )}
                      />
                    </div>

                    {focusCompletedMin !== null ? (
                      <div className="radio-focus-confirm">
                        <div className="radio-focus-confirm-head">
                          <CheckCircle2 size={16} />
                          <span>
                            {t(
                              `Focus complete (${focusCompletedMin}m) · Log to CRAFT (deep_work +25 XP)?`,
                              `专注完成（${focusCompletedMin} 分钟）· 是否记入 CRAFT（deep_work +25 XP）？`,
                              `集中完了（${focusCompletedMin}分）· CRAFT（deep_work +25 XP）に記録しますか？`
                            )}
                          </span>
                        </div>
                        <div className="radio-focus-confirm-sub">
                          {t(
                            'Focus Radio never auto-farms XP — confirm only after real deep work.',
                            '专注电台绝不自动刷分；确认本段确实为有效深度推进后再写入事件流。',
                            '自動加算は行いません。実のある集中作業だった場合のみ記録してください。'
                          )}
                        </div>
                        {focusLogErr && <div className="radio-err-text">{focusLogErr}</div>}
                        <div className="radio-focus-confirm-btns">
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={focusLogging}
                            onClick={handleConfirmFocusXp}
                          >
                            {focusLogging
                              ? t('Saving...', '写入中...', '記録中...')
                              : t('Confirm & Log CRAFT (+25 XP)', '确认记入 CRAFT (+25 XP)', 'CRAFT に記録 (+25 XP)')}
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            disabled={focusLogging}
                            onClick={() => {
                              setFocusCompletedMin(null);
                              setFocusRemainingSec(focusPresetMin * 60);
                            }}
                          >
                            {t('Skip', '暂不记录', '記録しない')}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="muted-gap" style={{ width: '100%', textAlign: 'center' }}>
                        {t(
                          'Countdown keeps running in the floating mini-bar when closed; plays a chime on finish for manual CRAFT confirmation.',
                          '倒计时可在收起面板后继续在悬浮条运行；结束时会提示音效并由你手动确认是否记入 CRAFT。',
                          'パネルを閉じてもミニバーでカウント継続。終了時にサウンド通知し、手動で CRAFT に記録できます。'
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : null}

          {/* Slot 1: Persistent Embed Player Host */}
          {activeEmbedSource?.embedUrl ? (
            <div
              key="radio-embed-host"
              className={`radio-embed-host ${open && deckTab === 'custom' ? 'is-visible' : 'is-keepalive'}`}
            >
              {open && deckTab === 'custom' ? (
                <div className="radio-embed-bar">
                  <div className="radio-embed-meta">
                    <span className="pill pill-accent">{platformLabels[activeEmbedSource.platform]}</span>
                    <span className="radio-embed-title">{activeEmbedSource.title}</span>
                  </div>
                  <div className="radio-embed-btns">
                    <a
                      className="btn btn-sm btn-primary"
                      href={activeEmbedSource.rawUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {t('Open Original', 'VIP 原站打开', '元サイトで開く')} <ExternalLink size={12} />
                    </a>
                    <button type="button" className="btn btn-sm" onClick={stopEmbed}>
                      {t('Stop Embed', '停止内嵌', '停止')}
                    </button>
                  </div>
                </div>
              ) : null}
              <iframe
                key={activeEmbedSource.id}
                src={activeEmbedSource.embedUrl}
                title={activeEmbedSource.title}
                className="radio-embed-iframe"
                style={{ height: getEmbedHeight(activeEmbedSource) }}
                tabIndex={open && deckTab === 'custom' ? 0 : -1}
                allow="autoplay; encrypted-media; clipboard-write; fullscreen; picture-in-picture"
                referrerPolicy="no-referrer"
              />
            </div>
          ) : null}

          {/* Slot 2: Local Device Audio Picker */}
          {open && deckTab === 'custom' ? (
            <div className="radio-local-box">
              <div className="radio-local-head">
                <div>
                  <div className="field-label" style={{ marginBottom: 2 }}>
                    {t(
                      'Local Device Audio (decoded strictly in browser, never uploaded)',
                      '本地设备音频（纯浏览器本地解码，不上传服务器）',
                      'ローカル音声ファイル（ブラウザ内で直接再生・アップロードなし）'
                    )}
                  </div>
                  <div className="card-sub">
                    {t(
                      'Supports multi-file continuous playback: MP3 / FLAC / M4A / WAV / OGG',
                      '支持 MP3 / FLAC / M4A / WAV / OGG 多选连续播放',
                      'MP3 / FLAC / M4A / WAV / OGG 複数選択・連続再生に対応'
                    )}
                  </div>
                </div>
                <div className="radio-local-actions">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="audio/*"
                    multiple
                    onChange={handlePickLocalFiles}
                    style={{ display: 'none' }}
                  />
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <FolderOpen size={13} /> {t('Pick Audio Files', '选择本地音频', 'ファイルを選択')}
                  </button>
                  {localTracks.length > 0 && (
                    <button type="button" className="btn btn-sm" onClick={handleClearLocalTracks}>
                      {t('Clear List', '清空列表', 'リストをクリア')}
                    </button>
                  )}
                </div>
              </div>

              {localTracks.length > 0 && (
                <div className="radio-local-list">
                  {localTracks.map((tr, idx) => {
                    const isCur = activeKind === 'local' && localIndex === idx;
                    return (
                      <div key={tr.id} className={`radio-saved-item ${isCur ? 'active' : ''}`}>
                        <button
                          type="button"
                          className="radio-saved-main"
                          onClick={() => playLocalTrackAt(idx)}
                        >
                          <span className="pill pill-good">{idx + 1}</span>
                          <span className="radio-saved-title">{tr.name}</span>
                          {tr.size > 0 && <span className="card-sub">{formatFileSize(tr.size)}</span>}
                        </button>
                        <button
                          type="button"
                          className="btn btn-icon btn-sm"
                          onClick={() => handleRemoveLocalTrack(idx)}
                          aria-label={t('Remove track', '移除本地音频', 'トラックを削除')}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
};
