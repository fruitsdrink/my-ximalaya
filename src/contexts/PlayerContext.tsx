import React, { createContext, useContext, useReducer, useEffect, useCallback, useRef } from 'react';
import TrackPlayer, {
  Event,
  State,
  Capability,
  AppKilledPlaybackBehavior,
} from 'react-native-track-player';
import * as FileSystem from 'expo-file-system';
import type { AlbumTrack, Audio as AudioType, AlbumPlaybackState } from '../types';
import {
  savePlaybackProgress,
  getPlaybackProgress,
  saveAlbumPlaybackState,
  createAudio,
  createAlbum,
  addTrackToAlbum,
  getAllAlbums,
} from '../db/repository';

interface PlayerState {
  currentAlbumId: string | null;
  currentTrack: (AlbumTrack & { audio: AudioType }) | null;
  tracks: (AlbumTrack & { audio: AudioType })[];
  isPlaying: boolean;
  position: number;
  duration: number;
}

type PlayerAction =
  | { type: 'SET_ALBUM'; albumId: string; tracks: (AlbumTrack & { audio: AudioType })[] }
  | { type: 'SET_TRACK'; track: (AlbumTrack & { audio: AudioType }) | null }
  | { type: 'SET_PLAYING'; isPlaying: boolean }
  | { type: 'SET_POSITION'; position: number }
  | { type: 'SET_DURATION'; duration: number }
  | { type: 'RESET' };

const initialState: PlayerState = {
  currentAlbumId: null,
  currentTrack: null,
  tracks: [],
  isPlaying: false,
  position: 0,
  duration: 0,
};

function playerReducer(state: PlayerState, action: PlayerAction): PlayerState {
  switch (action.type) {
    case 'SET_ALBUM':
      return { ...state, currentAlbumId: action.albumId, tracks: action.tracks };
    case 'SET_TRACK':
      return { ...state, currentTrack: action.track, position: 0, duration: 0 };
    case 'SET_PLAYING':
      return { ...state, isPlaying: action.isPlaying };
    case 'SET_POSITION':
      return { ...state, position: action.position };
    case 'SET_DURATION':
      return { ...state, duration: action.duration };
    case 'RESET':
      return initialState;
    default:
      return state;
  }
}

interface PlayerContextValue {
  state: PlayerState;
  loadAlbum: (albumId: string, tracks: (AlbumTrack & { audio: AudioType })[], playbackState: AlbumPlaybackState | null) => Promise<void>;
  playTrack: (track: AlbumTrack & { audio: AudioType }) => Promise<void>;
  play: () => Promise<void>;
  pause: () => Promise<void>;
  seekTo: (position: number) => Promise<void>;
  playNext: () => Promise<void>;
  playPrevious: () => Promise<void>;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);

let isSetup = false;

async function setupPlayer() {
  if (isSetup) return;

  try {
    await TrackPlayer.setupPlayer({
      maxCacheSize: 1024 * 10,
    });

    await TrackPlayer.updateOptions({
      android: {
        appKilledPlaybackBehavior: AppKilledPlaybackBehavior.ContinuePlayback,
      },
      capabilities: [
        Capability.Play,
        Capability.Pause,
        Capability.SkipToNext,
        Capability.SkipToPrevious,
        Capability.SeekTo,
      ],
      compactCapabilities: [
        Capability.Play,
        Capability.Pause,
        Capability.SkipToNext,
        Capability.SkipToPrevious,
      ],
      progressUpdateEventInterval: 1,
    });

    isSetup = true;
  } catch (error) {
    console.error('Failed to setup TrackPlayer:', error);
  }
}

// Development mode: Auto-create test album from Downloads folder
async function setupDevTestAlbum() {
  try {
    const existingAlbums = await getAllAlbums();
    if (existingAlbums.length > 0) {
      console.log('Albums already exist, skipping test album creation');
      return;
    }

    const downloadsPath = FileSystem.documentDirectory?.replace('Documents', 'Downloads');
    if (!downloadsPath) return;

    const testFiles = ['001.mp3', '002.mp3', '003.mp3'];
    const availableFiles: string[] = [];

    for (const file of testFiles) {
      const filePath = downloadsPath + file;
      const fileInfo = await FileSystem.getInfoAsync(filePath);
      if (fileInfo.exists) {
        availableFiles.push(file);
      }
    }

    if (availableFiles.length === 0) {
      console.log('No test files found in Downloads');
      return;
    }

    // Create test album
    const album = await createAlbum('测试专辑', null);

    // Add audio files to album
    for (const fileName of availableFiles) {
      const filePath = downloadsPath + fileName;
      const audio = await createAudio(filePath, fileName);
      await addTrackToAlbum(album.id, audio.id);
    }

    console.log(`Created test album with ${availableFiles.length} tracks`);
  } catch (error) {
    console.error('Failed to setup test album:', error);
  }
}

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(playerReducer, initialState);
  const setupRef = useRef(false);

  useEffect(() => {
    if (setupRef.current) return;
    setupRef.current = true;

    const init = async () => {
      await setupPlayer();
      await setupDevTestAlbum();
    };
    init();
  }, []);

  useEffect(() => {
    const sub = TrackPlayer.addEventListener(Event.PlaybackState, (event) => {
      dispatch({ type: 'SET_PLAYING', isPlaying: event.state === State.Playing });
    });

    const progressSub = TrackPlayer.addEventListener(Event.PlaybackProgressUpdated, (event) => {
      dispatch({ type: 'SET_POSITION', position: event.position });
      dispatch({ type: 'SET_DURATION', duration: event.duration });
    });

    const trackChangeSub = TrackPlayer.addEventListener(Event.PlaybackActiveTrackChanged, (event) => {
      if (event.index !== undefined && event.index !== null && state.tracks[event.index]) {
        const newTrack = state.tracks[event.index];
        dispatch({ type: 'SET_TRACK', track: newTrack });
      }
    });

    const remoteNextSub = TrackPlayer.addEventListener(Event.RemoteNext, () => {
      playNext();
    });

    const remotePrevSub = TrackPlayer.addEventListener(Event.RemotePrevious, () => {
      playPrevious();
    });

    const remotePlaySub = TrackPlayer.addEventListener(Event.RemotePlay, () => {
      TrackPlayer.play();
    });

    const remotePauseSub = TrackPlayer.addEventListener(Event.RemotePause, () => {
      TrackPlayer.pause();
    });

    return () => {
      sub.remove();
      progressSub.remove();
      trackChangeSub.remove();
      remoteNextSub.remove();
      remotePrevSub.remove();
      remotePlaySub.remove();
      remotePauseSub.remove();
    };
  }, [state.tracks]);

  const saveProgress = useCallback(async () => {
    if (state.currentTrack && state.position > 0) {
      await savePlaybackProgress(state.currentTrack.audio.id, state.position);
    }
  }, [state.currentTrack, state.position]);

  const playNext = useCallback(async () => {
    try {
      const currentIndex = await TrackPlayer.getActiveTrackIndex();
      const queue = await TrackPlayer.getQueue();
      if (currentIndex !== undefined && currentIndex < queue.length - 1) {
        await saveProgress();
        await TrackPlayer.skipToNext();
      }
    } catch (error) {
      console.error('playNext error:', error);
    }
  }, [saveProgress]);

  const playPrevious = useCallback(async () => {
    try {
      const position = await TrackPlayer.getProgress();
      if (position.position > 3) {
        await TrackPlayer.seekTo(0);
        return;
      }
      const currentIndex = await TrackPlayer.getActiveTrackIndex();
      if (currentIndex !== undefined && currentIndex > 0) {
        await saveProgress();
        await TrackPlayer.skipToPrevious();
      }
    } catch (error) {
      console.error('playPrevious error:', error);
    }
  }, [saveProgress]);

  const loadAlbum = useCallback(async (
    albumId: string,
    tracks: (AlbumTrack & { audio: AudioType })[],
    playbackState: AlbumPlaybackState | null
  ) => {
    dispatch({ type: 'SET_ALBUM', albumId, tracks });

    if (tracks.length === 0) return;

    try {
      await TrackPlayer.reset();

      const trackItems = tracks.map((t) => ({
        id: t.id,
        url: `file://${t.audio.filePath}`,
        title: t.audio.fileName,
        artist: albumId,
        artwork: undefined,
        duration: t.audio.duration,
      }));

      await TrackPlayer.add(trackItems);

      let startIndex = 0;
      if (playbackState?.currentTrackId) {
        const savedIndex = tracks.findIndex(t => t.id === playbackState.currentTrackId);
        if (savedIndex > 0) {
          startIndex = savedIndex;
          const progress = await getPlaybackProgress(tracks[savedIndex].audio.id);
          if (progress?.position) {
            await TrackPlayer.seekTo(progress.position);
          }
        }
      }

      await TrackPlayer.skip(startIndex);
      await TrackPlayer.play();
    } catch (error) {
      console.error('loadAlbum error:', error);
    }
  }, []);

  const playTrack = useCallback(async (track: AlbumTrack & { audio: AudioType }) => {
    if (state.currentAlbumId && state.currentTrack) {
      await saveProgress();
    }

    const index = state.tracks.findIndex(t => t.id === track.id);
    if (index >= 0) {
      try {
        await TrackPlayer.skip(index);
        await TrackPlayer.play();
        dispatch({ type: 'SET_TRACK', track });
      } catch (error) {
        console.error('playTrack error:', error);
      }
    }
  }, [state.currentAlbumId, state.currentTrack, state.tracks, saveProgress]);

  const play = useCallback(async () => {
    try {
      await TrackPlayer.play();
    } catch (error) {
      console.error('play error:', error);
    }
  }, []);

  const pause = useCallback(async () => {
    try {
      await saveProgress();
      await TrackPlayer.pause();
    } catch (error) {
      console.error('pause error:', error);
    }
  }, [saveProgress]);

  const seekTo = useCallback(async (position: number) => {
    try {
      await TrackPlayer.seekTo(position);
      dispatch({ type: 'SET_POSITION', position });
    } catch (error) {
      console.error('seekTo error:', error);
    }
  }, []);

  const value: PlayerContextValue = {
    state,
    loadAlbum,
    playTrack,
    play,
    pause,
    seekTo,
    playNext,
    playPrevious,
  };

  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>;
}

export function usePlayer(): PlayerContextValue {
  const context = useContext(PlayerContext);
  if (!context) {
    throw new Error('usePlayer must be used within PlayerProvider');
  }
  return context;
}

export { TrackPlayer };