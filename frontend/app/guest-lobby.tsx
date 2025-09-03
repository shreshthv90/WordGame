import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';

export default function GuestLobbyScreen() {
  const [guestName, setGuestName] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadGuestInfo();
  }, []);

  const loadGuestInfo = async () => {
    try {
      const isGuest = await AsyncStorage.getItem('isGuest');
      const name = await AsyncStorage.getItem('guestName');
      
      if (isGuest === 'true' && name) {
        setGuestName(name);
      } else {
        // Not a valid guest session, redirect back
        router.replace('/');
        return;
      }
    } catch (error) {
      console.error('Load guest info error:', error);
      router.replace('/');
    } finally {
      setLoading(false);
    }
  };

  const createRoom = (timerMinutes: number = 4) => {
    // Generate a random room code for guest games
    const roomId = Math.random().toString(36).substr(2, 6).toUpperCase();
    
    Alert.alert(
      'Room Created!', 
      `Room Code: ${roomId}\n\nShare this code with friends to join your game!`,
      [
        { text: 'Copy Code', onPress: () => copyToClipboard(roomId) },
        { text: 'Start Game', onPress: () => router.push(`/guest-room/${roomId}`) }
      ]
    );
  };

  const joinRoom = () => {
    if (!roomCode.trim()) {
      Alert.alert('Error', 'Please enter a room code');
      return;
    }

    const code = roomCode.toUpperCase().trim();
    if (code.length !== 6) {
      Alert.alert('Error', 'Room code must be 6 characters');
      return;
    }

    router.push(`/guest-room/${code}`);
  };

  const copyToClipboard = (text: string) => {
    // In a real app, you'd use Clipboard from '@react-native-clipboard/clipboard'
    Alert.alert('Room Code', `${text}\n\nShare this code with friends!`);
  };

  const goToFullVersion = () => {
    Alert.alert(
      'Sign Up for Full Features', 
      'Create an account to access:\n• ELO rankings\n• Game history\n• Leaderboards\n• Player statistics',
      [
        { text: 'Maybe Later', style: 'cancel' },
        { text: 'Sign Up', onPress: () => router.replace('/') }
      ]
    );
  };

  const exitGuestMode = async () => {
    try {
      await AsyncStorage.removeItem('isGuest');
      await AsyncStorage.removeItem('guestName');
      await AsyncStorage.removeItem('guestId');
      router.replace('/');
    } catch (error) {
      console.error('Exit guest mode error:', error);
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
          <Text style={styles.welcomeText}>Welcome, {guestName}!</Text>
          <View style={styles.guestBadge}>
            <Ionicons name="person" size={16} color="#ffffff" />
            <Text style={styles.guestBadgeText}>Guest Player</Text>
          </View>
        </View>
        
        <TouchableOpacity style={styles.exitButton} onPress={exitGuestMode}>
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

        {/* Guest Limitations */}
        <View style={styles.limitationsSection}>
          <Text style={styles.limitationsTitle}>Guest Mode Limitations</Text>
          
          <View style={styles.limitation}>
            <Ionicons name="close-circle" size={20} color="#ff4444" />
            <Text style={styles.limitationText}>No ELO ranking system</Text>
          </View>
          
          <View style={styles.limitation}>
            <Ionicons name="close-circle" size={20} color="#ff4444" />
            <Text style={styles.limitationText}>No game history saved</Text>
          </View>
          
          <View style={styles.limitation}>
            <Ionicons name="close-circle" size={20} color="#ff4444" />
            <Text style={styles.limitationText}>No leaderboard access</Text>
          </View>

          <TouchableOpacity 
            style={styles.upgradeButton}
            onPress={goToFullVersion}
          >
            <Ionicons name="arrow-up-circle" size={24} color="#4a90e2" />
            <Text style={styles.upgradeButtonText}>Upgrade to Full Version</Text>
          </TouchableOpacity>
        </View>

        {/* Game Rules */}
        <View style={styles.rulesSection}>
          <Text style={styles.rulesTitle}>How to Play</Text>
          
          <View style={styles.rule}>
            <Text style={styles.ruleNumber}>1.</Text>
            <Text style={styles.ruleText}>Use the given letters to form words (3-6 letters)</Text>
          </View>
          
          <View style={styles.rule}>
            <Text style={styles.ruleNumber}>2.</Text>
            <Text style={styles.ruleText}>Score points based on letter values</Text>
          </View>
          
          <View style={styles.rule}>
            <Text style={styles.ruleNumber}>3.</Text>
            <Text style={styles.ruleText}>Most points wins when time runs out!</Text>
          </View>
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
  guestBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#666666',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    alignSelf: 'flex-start',
    gap: 4,
  },
  guestBadgeText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '600',
  },
  exitButton: {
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
  limitationsSection: {
    backgroundColor: '#333344',
    padding: 20,
    borderRadius: 12,
    marginBottom: 32,
  },
  limitationsTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
    marginBottom: 16,
  },
  limitation: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    gap: 12,
  },
  limitationText: {
    color: '#a0a0a0',
    fontSize: 14,
  },
  upgradeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1a1a2e',
    paddingVertical: 12,
    borderRadius: 8,
    marginTop: 8,
    gap: 8,
  },
  upgradeButtonText: {
    color: '#4a90e2',
    fontSize: 16,
    fontWeight: '600',
  },
  rulesSection: {
    marginBottom: 32,
  },
  rulesTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
    marginBottom: 16,
  },
  rule: {
    flexDirection: 'row',
    marginBottom: 12,
    alignItems: 'flex-start',
  },
  ruleNumber: {
    color: '#4a90e2',
    fontSize: 16,
    fontWeight: 'bold',
    width: 24,
  },
  ruleText: {
    color: '#a0a0a0',
    fontSize: 14,
    flex: 1,
    lineHeight: 20,
  },
});