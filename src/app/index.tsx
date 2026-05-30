import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Modal,
  TextInput,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';

import type { Album } from '@/types';
import { getAllAlbums, createAlbum, deleteAlbum, createAudio, addTrackToAlbum } from '@/db/repository';

function getInitials(name: string): string {
  return name.charAt(0).toUpperCase();
}

export default function AlbumListScreen() {
  const router = useRouter();
  const [albums, setAlbums] = useState<Album[]>([]);
  const [isCreateModalVisible, setIsCreateModalVisible] = useState(false);
  const [newAlbumName, setNewAlbumName] = useState('');
  const [selectedCover, setSelectedCover] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const loadAlbums = useCallback(async () => {
    setIsLoading(true);
    const data = await getAllAlbums();
    setAlbums(data);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    loadAlbums();
  }, [loadAlbums]);

  const handleCreateAlbum = async () => {
    if (!newAlbumName.trim()) {
      Alert.alert('请输入专辑名称');
      return;
    }

    const album = await createAlbum(newAlbumName.trim(), selectedCover);
    setAlbums(prev => [album, ...prev]);
    setNewAlbumName('');
    setSelectedCover(null);
    setIsCreateModalVisible(false);
  };

  const handleDeleteAlbum = (album: Album) => {
    Alert.alert('删除专辑', `确定要删除"${album.name}"吗？`, [
      { text: '取消', style: 'cancel' },
      {
        text: '删除',
        style: 'destructive',
        onPress: async () => {
          await deleteAlbum(album.id);
          setAlbums(prev => prev.filter(a => a.id !== album.id));
        },
      },
    ]);
  };

  const handleAddAudio = (albumId: string) => {
    Alert.alert('添加音频', '选择导入方式', [
      {
        text: '选择文件',
        onPress: async () => {
          try {
            const result = await DocumentPicker.getDocumentAsync({
              type: 'audio/*',
              multiple: true,
            });

            if (result.canceled) return;

            for (const file of result.assets) {
              const audio = await createAudio(file.uri, file.name);
              await addTrackToAlbum(albumId, audio.id);
            }

            Alert.alert('成功', `已导入 ${result.assets.length} 个音频文件`);
          } catch (error) {
            Alert.alert('错误', '导入失败');
          }
        },
      },
      { text: '取消', style: 'cancel' },
    ]);
  };

  const renderAlbumItem = ({ item }: { item: Album }) => (
    <TouchableOpacity
      style={styles.albumItem}
      onPress={() => router.push(`/album/${item.id}`)}
      onLongPress={() => handleDeleteAlbum(item)}
    >
      <View style={styles.albumCover}>
        {item.coverUri ? (
          <Image source={{ uri: item.coverUri }} style={styles.coverImage} />
        ) : (
          <View style={[styles.coverPlaceholder, { backgroundColor: stringToColor(item.name) }]}>
            <Text style={styles.coverInitials}>{getInitials(item.name)}</Text>
          </View>
        )}
      </View>
      <Text style={styles.albumName} numberOfLines={2}>{item.name}</Text>
      <TouchableOpacity
        style={styles.addButton}
        onPress={() => handleAddAudio(item.id)}
      >
        <Text style={styles.addButtonText}>+ 添加音频</Text>
      </TouchableOpacity>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>我的专辑</Text>
        <TouchableOpacity
          style={styles.createButton}
          onPress={() => setIsCreateModalVisible(true)}
        >
          <Text style={styles.createButtonText}>+ 新建专辑</Text>
        </TouchableOpacity>
      </View>

      {isLoading ? (
        <View style={styles.loadingContainer}>
          <Text>加载中...</Text>
        </View>
      ) : albums.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyText}>还没有专辑</Text>
          <Text style={styles.emptyHint}>点击上方"新建专辑"开始</Text>
        </View>
      ) : (
        <FlatList
          data={albums}
          renderItem={renderAlbumItem}
          keyExtractor={item => item.id}
          numColumns={2}
          contentContainerStyle={styles.listContent}
          columnWrapperStyle={styles.columnWrapper}
        />
      )}

      <Modal
        visible={isCreateModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setIsCreateModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>新建专辑</Text>

            <TextInput
              style={styles.input}
              placeholder="专辑名称"
              value={newAlbumName}
              onChangeText={setNewAlbumName}
              autoFocus
            />

            <TouchableOpacity
              style={styles.coverPicker}
              onPress={async () => {
                const result = await ImagePicker.launchImageLibraryAsync({
                  mediaTypes: ImagePicker.MediaTypeOptions.Images,
                  allowsEditing: true,
                  aspect: [1, 1],
                });
                if (!result.canceled) {
                  setSelectedCover(result.assets[0].uri);
                }
              }}
            >
              {selectedCover ? (
                <Image source={{ uri: selectedCover }} style={styles.coverPreview} />
              ) : (
                <View style={styles.coverPickerPlaceholder}>
                  <Text style={styles.coverPickerHint}>选择封面（可选）</Text>
                </View>
              )}
            </TouchableOpacity>

            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => {
                  setNewAlbumName('');
                  setSelectedCover(null);
                  setIsCreateModalVisible(false);
                }}
              >
                <Text style={styles.cancelButtonText}>取消</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.confirmButton}
                onPress={handleCreateAlbum}
              >
                <Text style={styles.confirmButtonText}>创建</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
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
  title: {
    fontSize: 24,
    fontWeight: 'bold',
  },
  createButton: {
    backgroundColor: '#007AFF',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  createButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 18,
    color: '#666',
    marginBottom: 8,
  },
  emptyHint: {
    fontSize: 14,
    color: '#999',
  },
  listContent: {
    padding: 8,
  },
  columnWrapper: {
    justifyContent: 'space-between',
    paddingHorizontal: 8,
  },
  albumItem: {
    flex: 1,
    maxWidth: '48%',
    marginBottom: 16,
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  albumCover: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 8,
    overflow: 'hidden',
    marginBottom: 8,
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
    fontSize: 36,
    fontWeight: 'bold',
    color: '#fff',
  },
  albumName: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
    color: '#333',
  },
  addButton: {
    backgroundColor: '#f0f0f0',
    paddingVertical: 6,
    borderRadius: 6,
    alignItems: 'center',
  },
  addButtonText: {
    fontSize: 12,
    color: '#007AFF',
    fontWeight: '500',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 24,
    width: '100%',
    maxWidth: 400,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 20,
    textAlign: 'center',
  },
  input: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    marginBottom: 16,
  },
  coverPicker: {
    marginBottom: 20,
  },
  coverPreview: {
    width: 100,
    height: 100,
    borderRadius: 8,
    alignSelf: 'center',
  },
  coverPickerPlaceholder: {
    width: 100,
    height: 100,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#ddd',
    borderStyle: 'dashed',
    alignSelf: 'center',
    justifyContent: 'center',
    alignItems: 'center',
  },
  coverPickerHint: {
    fontSize: 12,
    color: '#999',
    textAlign: 'center',
  },
  modalButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  cancelButton: {
    flex: 1,
    paddingVertical: 12,
    marginRight: 8,
    borderRadius: 8,
    backgroundColor: '#f0f0f0',
    alignItems: 'center',
  },
  cancelButtonText: {
    fontSize: 16,
    color: '#666',
  },
  confirmButton: {
    flex: 1,
    paddingVertical: 12,
    marginLeft: 8,
    borderRadius: 8,
    backgroundColor: '#007AFF',
    alignItems: 'center',
  },
  confirmButtonText: {
    fontSize: 16,
    color: '#fff',
    fontWeight: '600',
  },
});