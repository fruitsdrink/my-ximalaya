export interface Audio {
  id: string;
  filePath: string;
  fileName: string;
  duration: number;
  createdAt: number;
}

export interface Album {
  id: string;
  name: string;
  coverUri: string | null;
  createdAt: number;
}

export interface AlbumTrack {
  id: string;
  albumId: string;
  audioId: string;
  order: number;
}

export interface PlaybackProgress {
  audioId: string;
  position: number;
  updatedAt: number;
}

export interface AlbumPlaybackState {
  albumId: string;
  currentTrackId: string | null;
  updatedAt: number;
}

export interface AlbumWithTracks extends Album {
  tracks: (AlbumTrack & { audio: Audio })[];
  playbackState: AlbumPlaybackState | null;
}

export interface TrackWithAudio extends AlbumTrack {
  audio: Audio;
  progress?: PlaybackProgress;
}