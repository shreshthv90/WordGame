import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, FlatList, TextInput, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';

const BACKEND_URL = Constants.expoConfig?.extra?.backendUrl || process.env.EXPO_PUBLIC_BACKEND_URL;

interface User {
  id: string;
  name: string;
  email: string;
  elo_rating: number;
  games_played: number;
}

export default function LobbyScreen() {
  const [user, setUser] = useState<User | null>(null);
  const [roomCode, setRoomCode] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadUserProfile();
  }, []);

  const loadUserProfile = async () => {
    try {
      const response = await fetch(`${BACKEND_URL}/api/auth/me`, {
        credentials: 'include',
      });
      
      if (response.ok) {
        const userData = await response.json();
        setUser(userData);
      } else {
        // Not authenticated, redirect to login
        await AsyncStorage.removeItem('isAuthenticated');
        router.replace('/');
      }
    } catch (error) {
      console.error('Load profile error:', error);
      router.replace('/');
    } finally {
      setLoading(false);
    }
  };

  const createRoom = async (timerMinutes: number = 4) => {
    try {
      const response = await fetch(`${BACKEND_URL}/api/rooms`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          timer_minutes: timerMinutes,
          max_players: 8,
        }),
        credentials: 'include',
      });
      
      if (response.ok) {
        const room = await response.json();
        router.push(`/room/${room.id}`);
      } else {
        Alert.alert('Error', 'Failed to create room');
      }
    } catch (error) {
      console.error('Create room error:', error);
      Alert.alert('Error', 'Failed to create room');
    }
  };

  const joinRoom = async () => {
    if (!roomCode.trim()) {
      Alert.alert('Error', 'Please enter a room code');
      return;
    }

    try {
      const response = await fetch(`${BACKEND_URL}/api/rooms/${roomCode.toUpperCase()}/join`, {
        method: 'POST',
        credentials: 'include',
      });
      
      if (response.ok) {
        router.push(`/room/${roomCode.toUpperCase()}`);
      } else {
        const error = await response.json();
        Alert.alert('Error', error.detail || 'Failed to join room');
      }
    } catch (error) {
      console.error('Join room error:', error);
      Alert.alert('Error', 'Failed to join room');
    }
  };

  const logout = async () => {
    try {
      await fetch(`${BACKEND_URL}/api/auth/logout`, {
        method: 'POST',
        credentials: 'include',
      });
      await AsyncStorage.removeItem('isAuthenticated');
      router.replace('/');
    } catch (error) {
      console.error('Logout error:', error);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <Text style={styles.loadingText}>Loading...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.userInfo}>
          <Text style={styles.welcomeText}>Welcome, {user?.name || 'Player'}!</Text>
          <View style={styles.statsRow}>
            <View style={styles.stat}>
              <Ionicons name="trophy" size={16} color="#4a90e2" />
              <Text style={styles.statText}>ELO: {user?.elo_rating || 1200}</Text>
            </View>
            <View style={styles.stat}>
              <Ionicons name="game-controller" size={16} color="#4a90e2" />
              <Text style={styles.statText}>Games: {user?.games_played || 0}</Text>
            </View>
          </View>
        </View>
        
        <TouchableOpacity style={styles.logoutButton} onPress={logout}>
          <Ionicons name="log-out" size={24} color="#ff4444" />
        </TouchableOpacity>
      </View>

      {/* Main Content */}
      <View style={styles.content}>
        <Text style={styles.sectionTitle}>Quick Play</Text>
        
        {/* Create Room Options */}
        <View style={styles.createRoomSection}>
          <Text style={styles.subsectionTitle}>Create New Game</Text>
          
          <View style={styles.timerOptions}>
            <TouchableOpacity 
              style={styles.timerButton}
              onPress={() => createRoom(2)}
            >
              <Ionicons name="timer" size={20} color="#ffffff" />
              <Text style={styles.timerButtonText}>2 min</Text>
            </TouchableOpacity>
            
            <TouchableOpacity 
              style={[styles.timerButton, styles.timerButtonDefault]}
              onPress={() => createRoom(4)}
            >
              <Ionicons name="timer" size={20} color="#ffffff" />
              <Text style={styles.timerButtonText}>4 min</Text>
            </TouchableOpacity>
            
            <TouchableOpacity 
              style={styles.timerButton}
              onPress={() => createRoom(6)}
            >
              <Ionicons name="timer" size={20} color="#ffffff" />
              <Text style={styles.timerButtonText}>6 min</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Join Room */}
        <View style={styles.joinRoomSection}>
          <Text style={styles.subsectionTitle}>Join Game</Text>
          
          <View style={styles.joinRoomRow}>
            <TextInput
              style={styles.roomCodeInput}
              placeholder="Enter room code"
              placeholderTextColor="#666666"
              value={roomCode}
              onChangeText={setRoomCode}
              maxLength={6}
              autoCapitalize="characters"
            />
            
            <TouchableOpacity 
              style={styles.joinButton}
              onPress={joinRoom}
            >
              <Text style={styles.joinButtonText}>JOIN</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Navigation buttons */}
        <View style={styles.navigationSection}>
          <TouchableOpacity 
            style={styles.navButton}
            onPress={() => router.push('/leaderboard')}
          >
            <Ionicons name="podium" size={24} color="#4a90e2" />
            <Text style={styles.navButtonText}>Leaderboard</Text>
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={styles.navButton}
            onPress={() => router.push('/profile')}
          >
            <Ionicons name="person" size={24} color="#4a90e2" />
            <Text style={styles.navButtonText}>Profile</Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1a1a2e',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: '#ffffff',
    fontSize: 18,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#333344',
  },
  userInfo: {
    flex: 1,
  },
  welcomeText: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#ffffff',
    marginBottom: 4,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 16,
  },
  stat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  statText: {
    color: '#a0a0a0',
    fontSize: 14,
  },
  logoutButton: {
    padding: 8,
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 24,
  },
  sectionTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#ffffff',
    marginBottom: 24,
  },
  createRoomSection: {
    marginBottom: 32,
  },
  subsectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#ffffff',
    marginBottom: 16,
  },
  timerOptions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  timerButton: {
    flex: 1,
    backgroundColor: '#333344',
    paddingVertical: 16,
    paddingHorizontal: 12,
    borderRadius: 12,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  timerButtonDefault: {
    backgroundColor: '#4a90e2',
  },
  timerButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  joinRoomSection: {
    marginBottom: 32,
  },
  joinRoomRow: {
    flexDirection: 'row',
    gap: 12,
  },
  roomCodeInput: {
    flex: 1,
    backgroundColor: '#333344',
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderRadius: 12,
    color: '#ffffff',
    fontSize: 16,
    textAlign: 'center',
  },
  joinButton: {
    backgroundColor: '#4a90e2',
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 12,
    justifyContent: 'center',
  },
  joinButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  navigationSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 16,
  },
  navButton: {
    flex: 1,
    backgroundColor: '#333344',
    paddingVertical: 20,
    borderRadius: 12,
    alignItems: 'center',
    gap: 8,
  },
  navButtonText: {
    color: '#4a90e2',
    fontSize: 16,
    fontWeight: '600',
  },
});