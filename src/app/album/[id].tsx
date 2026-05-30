import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';

import type { Album, AlbumTrack, Audio } from '@/types';
import { getAlbumById, getTracksByAlbumId, createAudio, addTrackToAlbum, getAlbumPlaybackState, getPlaybackProgress, removeTrackFromAlbum } from '@/db/repository';
import { usePlayer } from '@/contexts/PlayerContext';

function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) {
    return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function getInitials(name: string): string {
  return name.charAt(0).toUpperCase();
}

function stringToColor(str: string): string {
  const colors = [
    '#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4',
    '#FFEAA7', '#DDA0DD', '#98D8C8', '#F7DC6F',
  ];
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  return colors[Math.abs(hash) % colors.length];
}

interface TrackWithProgress extends AlbumTrack {
  audio: Audio;
  progress?: { position: number };
}

export default function AlbumDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { loadAlbum } = usePlayer();

  const [album, setAlbum] = useState<Album | null>(null);
  const [tracks, setTracks] = useState<TrackWithProgress[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [currentPlayingTrackId, setCurrentPlayingTrackId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!id) return;

    setIsLoading(true);
    const [albumData, tracksData, playbackState] = await Promise.all([
      getAlbumById(id),
      getTracksByAlbumId(id),
      getAlbumPlaybackState(id),
    ]);

    if (!albumData) {
      Alert.alert('错误', '专辑不存在');
      router.back();
      return;
    }

    setAlbum(albumData);

    const tracksWithProgress: TrackWithProgress[] = await Promise.all(
      tracksData.map(async (t) => {
        const progress = await getPlaybackProgress(t.audio.id);
        return { ...t, progress: progress ? { position: progress.position } : undefined };
      })
    );

    setTracks(tracksWithProgress);
    setCurrentPlayingTrackId(playbackState?.currentTrackId ?? null);
    setIsLoading(false);
  }, [id, router]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handlePlayTrack = async (track: TrackWithProgress) => {
    if (!album) return;
    const playbackState = await getAlbumPlaybackState(album.id);
    await loadAlbum(album.id, tracks as any, playbackState);
  };

  const handleAddAudio = async () => {
    if (!id) return;

    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: 'audio/*',
        multiple: true,
      });

      if (result.canceled) return;

      for (const file of result.assets) {
        const audio = await createAudio(file.uri, file.name);
        await addTrackToAlbum(id, audio.id);
      }

      Alert.alert('成功', `已导入 ${result.assets.length} 个音频文件`);
      loadData();
    } catch (error) {
      Alert.alert('错误', '导入失败');
    }
  };

  const handleRemoveTrack = (track: TrackWithProgress) => {
    Alert.alert('移除', `确定要从专辑中移除"${track.audio.fileName}"吗？`, [
      { text: '取消', style: 'cancel' },
      {
        text: '移除',
        style: 'destructive',
        onPress: async () => {
          await removeTrackFromAlbum(track.id);
          loadData();
        },
      },
    ]);
  };

  const renderTrackItem = ({ item, index }: { item: TrackWithProgress; index: number }) => {
    const isPlaying = currentPlayingTrackId === item.id;

    return (
      <TouchableOpacity
        style={[styles.trackItem, isPlaying && styles.trackItemPlaying]}
        onPress={() => handlePlayTrack(item)}
        onLongPress={() => handleRemoveTrack(item)}
      >
        <View style={styles.trackNumber}>
          {isPlaying ? (
            <Text style={styles.playingIcon}>▶</Text>
          ) : (
            <Text style={styles.trackIndex}>{index + 1}</Text>
          )}
        </View>
        <View style={styles.trackInfo}>
          <Text style={[styles.trackName, isPlaying && styles.trackNamePlaying]} numberOfLines={1}>
            {item.audio.fileName}
          </Text>
          {item.progress && item.progress.position > 0 && (
            <Text style={styles.trackProgress}>
              播放至 {formatDuration(item.progress.position)}
            </Text>
          )}
        </View>
        {item.audio.duration > 0 && (
          <Text style={styles.trackDuration}>{formatDuration(item.audio.duration)}</Text>
        )}
      </TouchableOpacity>
    );
  };

  if (isLoading || !album) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <Text>加载中...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Text style={styles.backButtonText}>← 返回</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={handleAddAudio} style={styles.addButton}>
          <Text style={styles.addButtonText}>+ 添加</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.albumHeader}>
        <View style={styles.coverContainer}>
          {album.coverUri ? (
            <Image source={{ uri: album.coverUri }} style={styles.coverImage} />
          ) : (
            <View style={[styles.coverPlaceholder, { backgroundColor: stringToColor(album.name) }]}>
              <Text style={styles.coverInitials}>{getInitials(album.name)}</Text>
            </View>
          )}
        </View>
        <View style={styles.albumInfo}>
          <Text style={styles.albumName}>{album.name}</Text>
          <Text style={styles.albumMeta}>{tracks.length} 集</Text>
        </View>
      </View>

      {tracks.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyText}>还没有音频</Text>
          <TouchableOpacity style={styles.emptyAddButton} onPress={handleAddAudio}>
            <Text style={styles.emptyAddButtonText}>添加音频</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={tracks}
          renderItem={renderTrackItem}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.listContent}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  backButton: {
    paddingVertical: 4,
  },
  backButtonText: {
    fontSize: 16,
    color: '#007AFF',
  },
  addButton: {
    backgroundColor: '#007AFF',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  addButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  albumHeader: {
    flexDirection: 'row',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  coverContainer: {
    width: 100,
    height: 100,
    borderRadius: 8,
    overflow: 'hidden',
  },
  coverImage: {
    width: '100%',
    height: '100%',
  },
  coverPlaceholder: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  coverInitials: {
    fontSize: 40,
    fontWeight: 'bold',
    color: '#fff',
  },
  albumInfo: {
    flex: 1,
    marginLeft: 16,
    justifyContent: 'center',
  },
  albumName: {
    fontSize: 22,
    fontWeight: 'bold',
    marginBottom: 8,
    color: '#333',
  },
  albumMeta: {
    fontSize: 14,
    color: '#666',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 16,
    color: '#666',
    marginBottom: 16,
  },
  emptyAddButton: {
    backgroundColor: '#007AFF',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  emptyAddButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  listContent: {
    paddingBottom: 100,
  },
  trackItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  trackItemPlaying: {
    backgroundColor: '#e6f2ff',
  },
  trackNumber: {
    width: 32,
    alignItems: 'center',
  },
  trackIndex: {
    fontSize: 16,
    color: '#999',
  },
  playingIcon: {
    fontSize: 14,
    color: '#007AFF',
  },
  trackInfo: {
    flex: 1,
    marginLeft: 8,
  },
  trackName: {
    fontSize: 16,
    color: '#333',
  },
  trackNamePlaying: {
    color: '#007AFF',
    fontWeight: '600',
  },
  trackProgress: {
    fontSize: 12,
    color: '#999',
    marginTop: 2,
  },
  trackDuration: {
    fontSize: 14,
    color: '#999',
    marginLeft: 8,
  },
});