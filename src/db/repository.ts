import { getDatabase } from './database';
import type {
  Audio,
  Album,
  AlbumTrack,
  PlaybackProgress,
  AlbumPlaybackState,
} from '../types';

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
}

// Audio operations
export async function createAudio(
  filePath: string,
  fileName: string
): Promise<Audio> {
  const db = await getDatabase();
  const audio: Audio = {
    id: generateId(),
    filePath,
    fileName,
    duration: 0,
    createdAt: Date.now(),
  };
  await db.runAsync(
    'INSERT INTO audio (id, filePath, fileName, duration, createdAt) VALUES (?, ?, ?, ?, ?)',
    audio.id,
    audio.filePath,
    audio.fileName,
    audio.duration,
    audio.createdAt
  );
  return audio;
}

export async function getAudioById(id: string): Promise<Audio | null> {
  const db = await getDatabase();
  const result = await db.getFirstAsync<Audio>(
    'SELECT * FROM audio WHERE id = ?',
    id
  );
  return result ?? null;
}

export async function getAllAudios(): Promise<Audio[]> {
  const db = await getDatabase();
  return await db.getAllAsync<Audio>('SELECT * FROM audio ORDER BY createdAt DESC');
}

export async function updateAudioDuration(id: string, duration: number): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('UPDATE audio SET duration = ? WHERE id = ?', duration, id);
}

// Album operations
export async function createAlbum(name: string, coverUri?: string | null): Promise<Album> {
  const db = await getDatabase();
  const album: Album = {
    id: generateId(),
    name,
    coverUri: coverUri ?? null,
    createdAt: Date.now(),
  };
  await db.runAsync(
    'INSERT INTO album (id, name, coverUri, createdAt) VALUES (?, ?, ?, ?)',
    album.id,
    album.name,
    album.coverUri,
    album.createdAt
  );
  return album;
}

export async function getAlbumById(id: string): Promise<Album | null> {
  const db = await getDatabase();
  const result = await db.getFirstAsync<Album>(
    'SELECT * FROM album WHERE id = ?',
    id
  );
  return result ?? null;
}

export async function getAllAlbums(): Promise<Album[]> {
  const db = await getDatabase();
  return await db.getAllAsync<Album>('SELECT * FROM album ORDER BY createdAt DESC');
}

export async function updateAlbumCover(albumId: string, coverUri: string | null): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('UPDATE album SET coverUri = ? WHERE id = ?', coverUri, albumId);
}

export async function deleteAlbum(id: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM album WHERE id = ?', id);
}

// AlbumTrack operations
export async function addTrackToAlbum(
  albumId: string,
  audioId: string
): Promise<AlbumTrack> {
  const db = await getDatabase();

  const maxOrderResult = await db.getFirstAsync<{ maxOrder: number | null }>(
    'SELECT MAX("order") as maxOrder FROM album_track WHERE albumId = ?',
    albumId
  );
  const nextOrder = (maxOrderResult?.maxOrder ?? -1) + 1;

  const track: AlbumTrack = {
    id: generateId(),
    albumId,
    audioId,
    order: nextOrder,
  };
  await db.runAsync(
    'INSERT INTO album_track (id, albumId, audioId, "order") VALUES (?, ?, ?, ?)',
    track.id,
    track.albumId,
    track.audioId,
    track.order
  );
  return track;
}

export async function getTracksByAlbumId(albumId: string): Promise<(AlbumTrack & { audio: Audio })[]> {
  const db = await getDatabase();
  return await db.getAllAsync<AlbumTrack & { audio: Audio }>(
    `SELECT at.*, a.id as audio_id, a.filePath, a.fileName, a.duration, a.createdAt
     FROM album_track at
     JOIN audio a ON at.audioId = a.id
     WHERE at.albumId = ?
     ORDER BY at."order"`,
    albumId
  );
}

export async function removeTrackFromAlbum(trackId: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM album_track WHERE id = ?', trackId);
}

export async function getTrackByAlbumAndOrder(albumId: string, order: number): Promise<AlbumTrack | null> {
  const db = await getDatabase();
  const result = await db.getFirstAsync<AlbumTrack>(
    'SELECT * FROM album_track WHERE albumId = ? AND "order" = ?',
    albumId,
    order
  );
  return result ?? null;
}

// PlaybackProgress operations
export async function savePlaybackProgress(
  audioId: string,
  position: number
): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT INTO playback_progress (audioId, position, updatedAt) VALUES (?, ?, ?)
     ON CONFLICT(audioId) DO UPDATE SET position = ?, updatedAt = ?`,
    audioId,
    position,
    Date.now(),
    position,
    Date.now()
  );
}

export async function getPlaybackProgress(audioId: string): Promise<PlaybackProgress | null> {
  const db = await getDatabase();
  const result = await db.getFirstAsync<PlaybackProgress>(
    'SELECT * FROM playback_progress WHERE audioId = ?',
    audioId
  );
  return result ?? null;
}

// AlbumPlaybackState operations
export async function saveAlbumPlaybackState(
  albumId: string,
  currentTrackId: string | null
): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT INTO album_playback_state (albumId, currentTrackId, updatedAt) VALUES (?, ?, ?)
     ON CONFLICT(albumId) DO UPDATE SET currentTrackId = ?, updatedAt = ?`,
    albumId,
    currentTrackId,
    Date.now(),
    currentTrackId,
    Date.now()
  );
}

export async function getAlbumPlaybackState(albumId: string): Promise<AlbumPlaybackState | null> {
  const db = await getDatabase();
  const result = await db.getFirstAsync<AlbumPlaybackState>(
    'SELECT * FROM album_playback_state WHERE albumId = ?',
    albumId
  );
  return result ?? null;
}