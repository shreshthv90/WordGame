import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, FlatList, Alert, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { io, Socket } from 'socket.io-client';

const BACKEND_URL = Constants.expoConfig?.extra?.backendUrl || process.env.EXPO_PUBLIC_BACKEND_URL;

interface Player {
  id: string;
  name: string;
  picture?: string;
  score: number;
  ready: boolean;
  words?: string[];
}

interface Room {
  id: string;
  creator_id: string;
  players: Player[];
  max_players: number;
  timer_minutes: number;
  status: string;
  letters?: string[];
}

export default function RoomScreen() {
  const { id: roomId } = useLocalSearchParams<{ id: string }>();
  const [room, setRoom] = useState<Room | null>(null);
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [gameStarted, setGameStarted] = useState(false);
  const [timeRemaining, setTimeRemaining] = useState(0);
  const [selectedLetters, setSelectedLetters] = useState<string[]>([]);
  const [currentWord, setCurrentWord] = useState('');
  const [submittedWords, setSubmittedWords] = useState<string[]>([]);
  const [playerScore, setPlayerScore] = useState(0);
  
  const socketRef = useRef<Socket | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (roomId) {
      initializeRoom();
      initializeSocket();
    }
    
    return () => {
      if (socketRef.current) {
        socketRef.current.disconnect();
      }
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };
  }, [roomId]);

  const initializeRoom = async () => {
    try {
      // Get user profile
      const userResponse = await fetch(`${BACKEND_URL}/api/auth/me`, {
        credentials: 'include',
      });
      
      if (userResponse.ok) {
        const userData = await userResponse.json();
        setUser(userData);
      }

      // Get room data
      const roomResponse = await fetch(`${BACKEND_URL}/api/rooms/${roomId}`, {
        credentials: 'include',
      });
      
      if (roomResponse.ok) {
        const roomData = await roomResponse.json();
        setRoom(roomData);
      } else {
        Alert.alert('Error', 'Room not found');
        router.back();
      }
    } catch (error) {
      console.error('Initialize room error:', error);
      Alert.alert('Error', 'Failed to load room');
      router.back();
    } finally {
      setLoading(false);
    }
  };

  const initializeSocket = () => {
    socketRef.current = io(BACKEND_URL.replace('/api', ''));
    
    socketRef.current.on('connect', () => {
      console.log('Socket connected');
      socketRef.current?.emit('join_room_socket', { room_id: roomId });
    });

    socketRef.current.on('player_joined', (data) => {
      setRoom(prev => prev ? { ...prev, players: data.players } : null);
    });

    socketRef.current.on('game_started', (data) => {
      console.log('Game started:', data);
      setGameStarted(true);
      setTimeRemaining(data.timer_minutes * 60);
      setRoom(prev => prev ? { ...prev, letters: data.letters, status: 'playing' } : null);
      
      // Start countdown timer
      timerRef.current = setInterval(() => {
        setTimeRemaining(prev => {
          if (prev <= 1) {
            clearInterval(timerRef.current!);
            endGame();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    });

    socketRef.current.on('word_accepted', (data) => {
      if (data.player_id === user?.id) {
        setSubmittedWords(prev => [...prev, data.word]);
        setPlayerScore(data.total_score);
        setCurrentWord('');
        setSelectedLetters([]);
      }
      
      // Update room player scores
      setRoom(prev => {
        if (!prev) return null;
        return {
          ...prev,
          players: prev.players.map(p => 
            p.id === data.player_id 
              ? { ...p, score: data.total_score }
              : p
          )
        };
      });
    });

    socketRef.current.on('word_invalid', (data) => {
      Alert.alert('Invalid Word', data.reason);
    });
  };

  const toggleReady = () => {
    if (user && socketRef.current) {
      socketRef.current.emit('player_ready', {
        room_id: roomId,
        player_id: user.id
      });
      
      setRoom(prev => {
        if (!prev) return null;
        return {
          ...prev,
          players: prev.players.map(p => 
            p.id === user.id ? { ...p, ready: true } : p
          )
        };
      });
    }
  };

  const selectLetter = (letter: string, index: number) => {
    if (!gameStarted || !room?.letters) return;
    
    setSelectedLetters(prev => [...prev, letter]);
    setCurrentWord(prev => prev + letter);
  };

  const clearWord = () => {
    setSelectedLetters([]);
    setCurrentWord('');
  };

  const submitWord = () => {
    if (currentWord.length < 3) {
      Alert.alert('Invalid Word', 'Word must be at least 3 letters long');
      return;
    }
    
    if (submittedWords.includes(currentWord)) {
      Alert.alert('Invalid Word', 'You already used this word');
      return;
    }

    if (socketRef.current && user) {
      socketRef.current.emit('submit_word', {
        room_id: roomId,
        player_id: user.id,
        word: currentWord
      });
    }
  };

  const endGame = () => {
    setGameStarted(false);
    Alert.alert(
      'Game Over!', 
      `Final Score: ${playerScore}\nWords Found: ${submittedWords.length}`,
      [
        { text: 'Play Again', onPress: () => router.replace('/lobby') },
        { text: 'View Results', onPress: () => {} }
      ]
    );
  };

  const formatTime = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <Text style={styles.loadingText}>Loading room...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!room) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>Room not found</Text>
          <TouchableOpacity onPress={() => router.back()}>
            <Text style={styles.backText}>Go Back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#ffffff" />
        </TouchableOpacity>
        
        <View style={styles.roomInfo}>
          <Text style={styles.roomCode}>Room: {room.id}</Text>
          {gameStarted && (
            <Text style={styles.timer}>{formatTime(timeRemaining)}</Text>
          )}
        </View>
        
        <View style={styles.scoreInfo}>
          <Text style={styles.scoreText}>{playerScore} pts</Text>
        </View>
      </View>

      {/* Game Content */}
      {!gameStarted ? (
        // Waiting Room
        <View style={styles.waitingRoom}>
          <Text style={styles.sectionTitle}>Players ({room.players.length}/{room.max_players})</Text>
          
          <FlatList
            data={room.players}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => (
              <View style={styles.playerItem}>
                <Text style={styles.playerName}>{item.name}</Text>
                <View style={[styles.readyStatus, item.ready && styles.readyStatusReady]}>
                  <Text style={styles.readyText}>
                    {item.ready ? 'READY' : 'WAITING'}
                  </Text>
                </View>
              </View>
            )}
          />
          
          {user && !room.players.find(p => p.id === user.id)?.ready && (
            <TouchableOpacity style={styles.readyButton} onPress={toggleReady}>
              <Text style={styles.readyButtonText}>READY</Text>
            </TouchableOpacity>
          )}
          
          <Text style={styles.gameInfo}>
            Timer: {room.timer_minutes} minutes • {room.max_players} max players
          </Text>
        </View>
      ) : (
        // Game Playing
        <View style={styles.gameArea}>
          {/* Letters Grid */}
          <View style={styles.lettersContainer}>
            <Text style={styles.lettersTitle}>Available Letters</Text>
            <View style={styles.lettersGrid}>
              {room.letters?.map((letter, index) => (
                <TouchableOpacity
                  key={index}
                  style={styles.letterButton}
                  onPress={() => selectLetter(letter, index)}
                >
                  <Text style={styles.letterText}>{letter}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Current Word */}
          <View style={styles.wordInput}>
            <Text style={styles.currentWordLabel}>Current Word:</Text>
            <View style={styles.currentWordContainer}>
              <Text style={styles.currentWord}>{currentWord || 'Select letters...'}</Text>
              <TouchableOpacity style={styles.clearButton} onPress={clearWord}>
                <Ionicons name="backspace" size={20} color="#ff4444" />
              </TouchableOpacity>
            </View>
            
            <TouchableOpacity 
              style={[styles.submitButton, currentWord.length < 3 && styles.submitButtonDisabled]}
              onPress={submitWord}
              disabled={currentWord.length < 3}
            >
              <Text style={styles.submitButtonText}>SUBMIT WORD</Text>
            </TouchableOpacity>
          </View>

          {/* Submitted Words */}
          <View style={styles.submittedWordsContainer}>
            <Text style={styles.submittedWordsTitle}>Your Words ({submittedWords.length})</Text>
            <FlatList
              data={submittedWords}
              keyExtractor={(item, index) => index.toString()}
              horizontal
              showsHorizontalScrollIndicator={false}
              renderItem={({ item }) => (
                <View style={styles.submittedWord}>
                  <Text style={styles.submittedWordText}>{item}</Text>
                </View>
              )}
            />
          </View>

          {/* Players Scores */}
          <View style={styles.playersScores}>
            <Text style={styles.playersScoresTitle}>Live Scores</Text>
            <FlatList
              data={room.players.sort((a, b) => b.score - a.score)}
              keyExtractor={(item) => item.id}
              renderItem={({ item, index }) => (
                <View style={styles.playerScoreItem}>
                  <Text style={styles.playerRank}>#{index + 1}</Text>
                  <Text style={styles.playerScoreName}>{item.name}</Text>
                  <Text style={styles.playerScorePoints}>{item.score} pts</Text>
                </View>
              )}
            />
          </View>
        </View>
      )}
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
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorText: {
    color: '#ff4444',
    fontSize: 18,
    marginBottom: 16,
  },
  backText: {
    color: '#4a90e2',
    fontSize: 16,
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
  roomInfo: {
    alignItems: 'center',
  },
  roomCode: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  timer: {
    color: '#4a90e2',
    fontSize: 18,
    fontWeight: 'bold',
  },
  scoreInfo: {
    alignItems: 'center',
  },
  scoreText: {
    color: '#4a90e2',
    fontSize: 16,
    fontWeight: '600',
  },
  waitingRoom: {
    flex: 1,
    padding: 20,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#ffffff',
    marginBottom: 16,
  },
  playerItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#333344',
    padding: 16,
    borderRadius: 12,
    marginBottom: 8,
  },
  playerName: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  readyStatus: {
    backgroundColor: '#666666',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  readyStatusReady: {
    backgroundColor: '#4a90e2',
  },
  readyText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '600',
  },
  readyButton: {
    backgroundColor: '#4a90e2',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 20,
  },
  readyButtonText: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  gameInfo: {
    color: '#a0a0a0',
    textAlign: 'center',
    marginTop: 16,
  },
  gameArea: {
    flex: 1,
    padding: 20,
  },
  lettersContainer: {
    marginBottom: 24,
  },
  lettersTitle: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 12,
  },
  lettersGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'center',
  },
  letterButton: {
    width: 60,
    height: 60,
    backgroundColor: '#4a90e2',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  letterText: {
    color: '#ffffff',
    fontSize: 24,
    fontWeight: 'bold',
  },
  wordInput: {
    marginBottom: 24,
  },
  currentWordLabel: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
  },
  currentWordContainer: {
    flexDirection: 'row',
    backgroundColor: '#333344',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginBottom: 12,
  },
  currentWord: {
    flex: 1,
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '600',
  },
  clearButton: {
    padding: 4,
  },
  submitButton: {
    backgroundColor: '#4a90e2',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  submitButtonDisabled: {
    backgroundColor: '#666666',
  },
  submitButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  submittedWordsContainer: {
    marginBottom: 24,
  },
  submittedWordsTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
  },
  submittedWord: {
    backgroundColor: '#333344',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    marginRight: 8,
  },
  submittedWordText: {
    color: '#ffffff',
    fontSize: 14,
  },
  playersScores: {
    flex: 1,
  },
  playersScoresTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
  },
  playerScoreItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#333344',
    padding: 12,
    borderRadius: 8,
    marginBottom: 4,
  },
  playerRank: {
    color: '#4a90e2',
    fontSize: 14,
    fontWeight: 'bold',
    width: 30,
  },
  playerScoreName: {
    flex: 1,
    color: '#ffffff',
    fontSize: 14,
  },
  playerScorePoints: {
    color: '#4a90e2',
    fontSize: 14,
    fontWeight: '600',
  },
});