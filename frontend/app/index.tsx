import React, { useState, useEffect, useCallback, useRef } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  TouchableOpacity, 
  TextInput, 
  ScrollView, 
  Alert, 
  Dimensions,
  Animated,
  Platform,
  Image
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';

const BACKEND_URL = Constants.expoConfig?.extra?.backendUrl || process.env.EXPO_PUBLIC_BACKEND_URL;
const API = `${BACKEND_URL}/api`;
const WS_URL = BACKEND_URL.replace('https://', 'wss://').replace('http://', 'ws://');

const { width, height } = Dimensions.get('window');

export default function NikkisWordRushApp() {
  // Game States
  const [gameState, setGameState] = useState('menu'); // 'menu', 'lobby', 'playing', 'profile'
  const [roomCode, setRoomCode] = useState('');
  const [playerName, setPlayerName] = useState('');
  const [currentUser, setCurrentUser] = useState(null);
  const [sessionToken, setSessionToken] = useState(null);
  
  // Game Settings
  const [selectedWordLength, setSelectedWordLength] = useState(3);
  const [selectedTimerMinutes, setSelectedTimerMinutes] = useState(4);
  const [gameWordLength, setGameWordLength] = useState(3);
  const [gameTimerMinutes, setGameTimerMinutes] = useState(4);
  const [timeRemaining, setTimeRemaining] = useState(0);
  
  // UI States
  const [showRules, setShowRules] = useState(false);
  const [showSuccessAnimation, setShowSuccessAnimation] = useState(false);
  const [successWord, setSuccessWord] = useState('');
  const [showGlobalWordCelebration, setShowGlobalWordCelebration] = useState(false);
  const [globalWordData, setGlobalWordData] = useState({});
  
  // Game Data
  const [players, setPlayers] = useState([]);
  const [lettersOnTable, setLettersOnTable] = useState([]);
  const [selectedLetters, setSelectedLetters] = useState([]);
  const [currentWord, setCurrentWord] = useState('');
  const [messages, setMessages] = useState([]);
  const [gameStarted, setGameStarted] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState('disconnected');
  
  // Refs and Animations
  const wsRef = useRef(null);
  const successAnimValue = useRef(new Animated.Value(0)).current;
  const globalAnimValue = useRef(new Animated.Value(0)).current;

  // Scrabble letter scores for rules display
  const letterScores = {
    1: ['A', 'E', 'I', 'O', 'U', 'L', 'N', 'S', 'T', 'R'],
    2: ['D', 'G'],
    3: ['B', 'C', 'M', 'P'],
    4: ['F', 'H', 'V', 'W', 'Y'],
    5: ['K'],
    8: ['J', 'X'],
    10: ['Q', 'Z']
  };

  const addMessage = (text) => {
    setMessages(prev => [...prev, { text, timestamp: Date.now() }].slice(-10));
  };

  const formatTime = (seconds) => {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
  };

  const triggerSuccessAnimation = (word) => {
    setSuccessWord(word);
    setShowSuccessAnimation(true);
    
    Animated.sequence([
      Animated.timing(successAnimValue, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }),
      Animated.timing(successAnimValue, {
        toValue: 0,
        duration: 300,
        delay: 1400,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setShowSuccessAnimation(false);
    });
  };

  const triggerGlobalWordCelebration = (playerName, word, score) => {
    setGlobalWordData({ playerName, word, score });
    setShowGlobalWordCelebration(true);
    
    Animated.sequence([
      Animated.timing(globalAnimValue, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }),
      Animated.timing(globalAnimValue, {
        toValue: 0,
        duration: 300,
        delay: 2400,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setShowGlobalWordCelebration(false);
    });
  };

  // Authentication Functions
  const handleLogin = async () => {
    try {
      const redirectUrl = encodeURIComponent(BACKEND_URL + '/profile');
      const authUrl = `https://auth.emergentagent.com/?redirect=${redirectUrl}`;
      
      if (Platform.OS === 'web') {
        router.push('/auth');
      } else {
        const result = await WebBrowser.openBrowserAsync(authUrl);
        if (result.type === 'opened') {
          router.push('/auth');
        }
      }
    } catch (error) {
      console.error('Login error:', error);
      Alert.alert('Error', 'Failed to open login page');
    }
  };

  const handleLogout = async () => {
    try {
      await fetch(`${API}/auth/logout`, {
        method: 'POST',
        credentials: 'include',
      });
      setCurrentUser(null);
      setSessionToken(null);
      setPlayerName('');
      await AsyncStorage.removeItem('userSession');
    } catch (error) {
      console.error('Logout error:', error);
    }
  };

  const checkAuthStatus = async () => {
    try {
      const response = await fetch(`${API}/auth/me`, {
        credentials: 'include',
      });
      
      if (response.ok) {
        const userData = await response.json();
        setCurrentUser(userData);
        setPlayerName(userData.name);
        return userData;
      } else {
        setCurrentUser(null);
        setSessionToken(null);
        return null;
      }
    } catch (error) {
      setCurrentUser(null);
      setSessionToken(null);
      return null;
    }
  };

  // WebSocket Connection
  const connectWebSocket = useCallback((code) => {
    const wsUrl = `${WS_URL}/api/ws/${code}`;
    console.log('Connecting to WebSocket:', wsUrl);
    
    const ws = new WebSocket(wsUrl);
    
    ws.onopen = () => {
      setConnectionStatus('connected');
      console.log('Connected to WebSocket');
      addMessage('Connected to game server!');
    };
    
    ws.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data);
        handleWebSocketMessage(message);
      } catch (error) {
        console.error('Error parsing WebSocket message:', error);
      }
    };
    
    ws.onclose = () => {
      setConnectionStatus('disconnected');
      console.log('WebSocket connection closed');
      addMessage('Disconnected from game server');
    };
    
    ws.onerror = (error) => {
      console.error('WebSocket error:', error);
      setConnectionStatus('error');
      addMessage('Connection error occurred');
    };
    
    wsRef.current = ws;
  }, []);

  const handleWebSocketMessage = (message) => {
    console.log('Received message:', message);
    
    switch (message.type) {
      case 'player_joined':
        setPlayers(message.players);
        addMessage(`${message.player_name} joined the game`);
        break;
        
      case 'player_left':
        setPlayers(message.players);
        addMessage(`${message.player_name} left the game`);
        break;
        
      case 'game_state':
        setLettersOnTable(message.letters);
        setPlayers(message.players);
        setGameStarted(message.game_started);
        setGameWordLength(message.word_length || 3);
        setGameTimerMinutes(message.timer_minutes || 4);
        setTimeRemaining(message.time_remaining || 0);
        break;
        
      case 'game_started':
        setGameStarted(true);
        setGameState('playing');
        setGameTimerMinutes(message.timer_minutes || 4);
        setTimeRemaining(message.time_remaining || 0);
        addMessage('Game started! Letters will appear every 2.2 seconds.');
        break;
        
      case 'new_letter':
        setLettersOnTable(message.letters);
        addMessage(`New letter appeared: ${message.letter}`);
        break;
        
      case 'word_accepted':
        setPlayers(message.players);
        setLettersOnTable(message.letters);
        setSelectedLetters([]);
        setCurrentWord('');
        
        if (message.player === playerName) {
          triggerSuccessAnimation(message.word);
        } else {
          triggerGlobalWordCelebration(message.player, message.word, message.score);
        }
        addMessage(`${message.player} scored ${message.score} points with "${message.word}"!`);
        break;
        
      case 'word_rejected':
        addMessage(`Word "${message.word}" was rejected: ${message.reason}`);
        setSelectedLetters([]);
        setCurrentWord('');
        break;
        
      case 'timer_update':
        setTimeRemaining(message.time_remaining || 0);
        break;
        
      case 'game_ended':
        setGameStarted(false);
        const winner = message.final_scores?.reduce((prev, current) =>
          prev.score > current.score ? prev : current
        );
        const reason = message.reason === 'time_up' ? 'Time is up!' : 'Game ended!';
        
        if (winner) {
          addMessage(`${reason} Winner: ${winner.name} with ${winner.score} points!`);
        } else {
          addMessage(reason);
        }
        break;
        
      default:
        console.log('Unknown message type:', message.type);
    }
  };

  // Game Actions
  const createRoom = async () => {
    try {
      const response = await fetch(`${API}/create-room`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          word_length: selectedWordLength,
          timer_minutes: selectedTimerMinutes
        }),
      });
      
      const data = await response.json();
      setRoomCode(data.room_code);
      setGameWordLength(selectedWordLength);
      setGameTimerMinutes(selectedTimerMinutes);
      setGameState('lobby');
      
      connectWebSocket(data.room_code);
      addMessage(`Room created! Word length: ${selectedWordLength} letters, Timer: ${selectedTimerMinutes} minutes`);
    } catch (error) {
      console.error('Error creating room:', error);
      Alert.alert('Error', 'Failed to create room');
    }
  };

  const joinRoom = () => {
    if (roomCode && playerName) {
      setGameState('lobby');
      connectWebSocket(roomCode);
    }
  };

  const joinGame = () => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN && playerName) {
      wsRef.current.send(JSON.stringify({
        type: 'join',
        player_name: playerName,
        session_token: sessionToken
      }));
    }
  };

  const startGame = () => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({
        type: 'start_game'
      }));
    }
  };

  const selectLetter = (letterId, letter) => {
    if (selectedLetters.find(l => l.id === letterId)) {
      // Deselect letter
      setSelectedLetters(prev => prev.filter(l => l.id !== letterId));
      setCurrentWord(prev => {
        const letterIndex = selectedLetters.findIndex(l => l.id === letterId);
        const wordArray = prev.split('');
        wordArray.splice(letterIndex, 1);
        return wordArray.join('');
      });
    } else {
      // Select letter
      setSelectedLetters(prev => [...prev, { id: letterId, letter }]);
      setCurrentWord(prev => prev + letter);
    }
  };

  const submitWord = () => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN && currentWord.length === gameWordLength) {
      wsRef.current.send(JSON.stringify({
        type: 'submit_word',
        word: currentWord,
        selected_letter_ids: selectedLetters.map(l => l.id)
      }));
    }
  };

  const clearSelection = () => {
    setSelectedLetters([]);
    setCurrentWord('');
  };

  // Auto-join game when entering lobby
  useEffect(() => {
    if (gameState === 'lobby' && wsRef.current && playerName && connectionStatus === 'connected') {
      const timer = setTimeout(() => {
        joinGame();
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [gameState, playerName, connectionStatus]);

  // Cleanup WebSocket on unmount
  useEffect(() => {
    return () => {
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, []);

  // Check authentication on mount
  useEffect(() => {
    checkAuthStatus();
  }, []);

  // MENU SCREEN
  if (gameState === 'menu') {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar style="light" backgroundColor="#3b82f6" />
        
        <ScrollView showsVerticalScrollIndicator={false}>
          {/* Success Animation Overlay */}
          {showSuccessAnimation && (
            <Animated.View style={[
              styles.successOverlay,
              {
                opacity: successAnimValue,
                transform: [
                  {
                    scale: successAnimValue.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.5, 1],
                    }),
                  },
                ],
              },
            ]}>
              <View style={styles.successCard}>
                <Image
                  source={{ uri: 'https://customer-assets.emergentagent.com/job_wordplay-hub-2/artifacts/4qngir0x_nikki%20logo.png' }}
                  style={styles.successLogo}
                />
                <Text style={styles.successEmoji}>👍</Text>
                <Text style={styles.successText}>{successWord}!</Text>
              </View>
            </Animated.View>
          )}

          {/* Global Word Celebration Overlay */}
          {showGlobalWordCelebration && (
            <Animated.View style={[
              styles.globalCelebrationOverlay,
              {
                opacity: globalAnimValue,
                transform: [
                  {
                    translateY: globalAnimValue.interpolate({
                      inputRange: [0, 1],
                      outputRange: [-50, 0],
                    }),
                  },
                ],
              },
            ]}>
              <View style={styles.globalCelebrationCard}>
                <Image
                  source={{ uri: 'https://customer-assets.emergentagent.com/job_wordplay-hub-2/artifacts/4qngir0x_nikki%20logo.png' }}
                  style={styles.globalLogo}
                />
                <View>
                  <Text style={styles.globalPlayerName}>{globalWordData.playerName}</Text>
                  <Text style={styles.globalWordInfo}>{globalWordData.word} +{globalWordData.score}pts</Text>
                </View>
              </View>
            </Animated.View>
          )}

          {/* Header */}
          <View style={styles.header}>
            <View style={styles.titleSection}>
              <Text style={styles.title}>Nikki's Word Rush</Text>
            </View>
            
            <View style={styles.headerRight}>
              {currentUser ? (
                <TouchableOpacity onPress={() => setGameState('profile')} style={styles.profileButton}>
                  <Text style={styles.profileButtonText}>Profile</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity onPress={handleLogin} style={styles.loginHeaderButton}>
                  <Text style={styles.loginHeaderText}>Login</Text>
                </TouchableOpacity>
              )}
              
              <View style={styles.logoContainer}>
                <Image
                  source={{ uri: 'https://customer-assets.emergentagent.com/job_wordplay-hub-2/artifacts/4qngir0x_nikki%20logo.png' }}
                  style={styles.logo}
                />
              </View>
            </View>
          </View>

          {/* Player Name Input */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionDot} />
              <Text style={styles.sectionTitle}>Your Name</Text>
            </View>
            <TextInput
              placeholder="Enter your player name"
              placeholderTextColor="#6b7280"
              value={playerName}
              onChangeText={setPlayerName}
              style={styles.nameInput}
            />
          </View>

          {/* Game Settings */}
          <View style={styles.settingsContainer}>
            <View style={styles.sectionHeader}>
              <View style={[styles.sectionDot, { backgroundColor: '#3b82f6' }]} />
              <Text style={styles.sectionTitle}>Game Settings</Text>
            </View>
            
            {/* Word Length */}
            <View style={styles.settingGroup}>
              <Text style={styles.settingLabel}>Word Length:</Text>
              <View style={styles.buttonRow}>
                {[3, 4, 5, 6].map(length => (
                  <TouchableOpacity
                    key={length}
                    onPress={() => setSelectedWordLength(length)}
                    style={[
                      styles.settingButton,
                      selectedWordLength === length && styles.settingButtonSelected
                    ]}
                  >
                    <Text style={[
                      styles.settingButtonText,
                      selectedWordLength === length && styles.settingButtonTextSelected
                    ]}>
                      {length}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <Text style={styles.settingHint}>
                All words must be exactly {selectedWordLength} letters long
              </Text>
            </View>

            {/* Game Timer */}
            <View style={styles.settingGroup}>
              <Text style={styles.settingLabel}>Game Timer:</Text>
              <View style={styles.buttonRow}>
                {[2, 4, 6].map(minutes => (
                  <TouchableOpacity
                    key={minutes}
                    onPress={() => setSelectedTimerMinutes(minutes)}
                    style={[
                      styles.timerButton,
                      selectedTimerMinutes === minutes && styles.timerButtonSelected
                    ]}
                  >
                    <Text style={[
                      styles.settingButtonText,
                      selectedTimerMinutes === minutes && styles.settingButtonTextSelected
                    ]}>
                      {minutes}m
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <Text style={styles.settingHint}>
                Battle ends after {selectedTimerMinutes} minutes
              </Text>
            </View>
          </View>

          {/* Authentication Section */}
          {currentUser ? (
            <View style={styles.userSection}>
              <View style={styles.userInfo}>
                <View style={styles.userAvatar}>
                  {currentUser.picture ? (
                    <Image source={{ uri: currentUser.picture }} style={styles.avatarImage} />
                  ) : (
                    <Text style={styles.avatarEmoji}>⚔️</Text>
                  )}
                </View>
                <View>
                  <Text style={styles.userName}>{currentUser.name}</Text>
                  <Text style={styles.userElo}>ELO: {currentUser.elo_rating}</Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => setGameState('profile')}
                style={styles.profileButton}
              >
                <Text style={styles.profileButtonText}>View Profile</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity onPress={handleLogin} style={styles.loginButton}>
              <Text style={styles.loginButtonText}>🏆 Login for ELO Ranking</Text>
            </TouchableOpacity>
          )}

          {/* Action Buttons */}
          <TouchableOpacity
            onPress={createRoom}
            disabled={!playerName}
            style={[styles.primaryButton, !playerName && styles.buttonDisabled]}
          >
            <Text style={styles.primaryButtonText}>🎮 Start New Battle</Text>
          </TouchableOpacity>

          {/* Separator */}
          <View style={styles.separator}>
            <View style={styles.separatorLine} />
            <Text style={styles.separatorText}>Or Join Battle</Text>
            <View style={styles.separatorLine} />
          </View>

          {/* Join Room */}
          <View style={styles.joinSection}>
            <TextInput
              placeholder="BATTLE CODE"
              placeholderTextColor="#6b7280"
              value={roomCode}
              onChangeText={(text) => setRoomCode(text.toUpperCase())}
              style={styles.roomCodeInput}
            />
            <TouchableOpacity
              onPress={joinRoom}
              disabled={!playerName || !roomCode}
              style={[styles.joinButton, (!playerName || !roomCode) && styles.buttonDisabled]}
            >
              <Text style={styles.joinButtonText}>⚔️ Join Battle</Text>
            </TouchableOpacity>
          </View>

          {/* Rules Section */}
          <View style={styles.rulesSection}>
            <TouchableOpacity
              onPress={() => setShowRules(!showRules)}
              style={styles.rulesToggle}
            >
              <Text style={styles.rulesToggleText}>
                {showRules ? '📋 Hide' : '📋 Show'} Battle Rules & Points
              </Text>
            </TouchableOpacity>
            
            {showRules && (
              <View style={styles.rulesContent}>
                <Text style={styles.rulesTitle}>⚔️ Battle Rules</Text>
                
                <View style={styles.rulesGrid}>
                  <View style={styles.ruleCard}>
                    <Text style={styles.ruleCardTitle}>Letter Points:</Text>
                    {Object.entries(letterScores).map(([points, letters]) => (
                      <View key={points} style={styles.letterScoreRow}>
                        <Text style={styles.letterPoints}>{points}pt:</Text>
                        <Text style={styles.lettersList}>
                          {letters.slice(0, 5).join('')}
                        </Text>
                      </View>
                    ))}
                  </View>
                  
                  <View style={styles.ruleCard}>
                    <Text style={styles.ruleCardTitle}>Battle Strategy:</Text>
                    <Text style={styles.ruleText}>• First to submit valid word wins the letters</Text>
                    <Text style={styles.ruleText}>• Higher point letters = higher scores</Text>
                    <Text style={styles.ruleText}>• Battle ends when timer expires</Text>
                    <Text style={styles.ruleText}>• Most points wins the battle!</Text>
                  </View>
                </View>
              </View>
            )}
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // For other game states, we'll continue in the next parts...
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.centerContent}>
        <Text style={styles.comingSoonText}>
          {gameState === 'lobby' && 'Lobby Screen Coming Next...'}
          {gameState === 'playing' && 'Playing Screen Coming Next...'}
          {gameState === 'profile' && 'Profile Screen Coming Next...'}
        </Text>
        <TouchableOpacity 
          onPress={() => setGameState('menu')}
          style={styles.backButton}
        >
          <Text style={styles.backButtonText}>← Back to Menu</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

// Styles
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#3b82f6', // Blue gradient start
  },
  
  // Success Animation
  successOverlay: {
    position: 'absolute',
    top: 60,
    right: 16,
    zIndex: 1000,
  },
  successCard: {
    backgroundColor: '#10b981', // Green gradient
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 10,
  },
  successLogo: {
    width: 48,
    height: 48,
    borderRadius: 12,
  },
  successEmoji: {
    fontSize: 32,
  },
  successText: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  
  // Global Celebration Animation
  globalCelebrationOverlay: {
    position: 'absolute',
    top: 120,
    right: 16,
    zIndex: 1000,
  },
  globalCelebrationCard: {
    backgroundColor: '#8b5cf6', // Purple gradient
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    maxWidth: width * 0.7,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 8,
  },
  globalLogo: {
    width: 32,
    height: 32,
    borderRadius: 8,
  },
  globalPlayerName: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  globalWordInfo: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '600',
  },
  
  // Header
  header: {
    backgroundColor: '#f97316', // Orange gradient
    paddingVertical: 20, // Reduced from 32
    paddingHorizontal: 20, // Reduced from 24
    alignItems: 'center',
    marginHorizontal: 16,
    marginTop: 12, // Reduced from 16
    borderRadius: 20, // Reduced from 24
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 10,
  },
  logoContainer: {
    width: 64, // Reduced from 96
    height: 64, // Reduced from 96
    backgroundColor: '#ffffff',
    borderRadius: 16, // Reduced from 24
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12, // Reduced from 16
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 8,
  },
  logo: {
    width: 52, // Reduced from 80
    height: 52, // Reduced from 80
    borderRadius: 14, // Reduced from 20
  },
  title: {
    fontSize: 24, // Reduced from 32
    fontWeight: 'bold',
    color: '#ffffff',
    textAlign: 'center',
    marginBottom: 6, // Reduced from 8
  },
  subtitle: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 16,
    paddingVertical: 4,
    borderRadius: 20,
  },
  subtitleText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },
  
  // Sections
  section: {
    marginHorizontal: 16,
    marginTop: 16, // Reduced from 24
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8, // Reduced from 12
  },
  sectionDot: {
    width: 12,
    height: 12,
    backgroundColor: '#f97316',
    borderRadius: 6,
    marginRight: 8,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1f2937',
  },
  
  // Name Input
  nameInput: {
    backgroundColor: 'rgba(59, 130, 246, 0.1)',
    borderWidth: 3,
    borderColor: '#dbeafe',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 16,
    fontSize: 18,
    fontWeight: '600',
    color: '#1f2937',
  },
  
  // Settings
  settingsContainer: {
    backgroundColor: 'rgba(59, 130, 246, 0.1)',
    marginHorizontal: 16,
    marginTop: 16, // Reduced from 24
    borderRadius: 16,
    padding: 16,
    borderWidth: 2,
    borderColor: '#dbeafe',
  },
  settingGroup: {
    marginBottom: 12, // Reduced from 16
  },
  settingLabel: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#374151',
    marginBottom: 8, // Reduced from 12
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8, // Reduced from 12
  },
  settingButton: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderWidth: 2,
    borderColor: '#fed7aa',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 4,
  },
  settingButtonSelected: {
    backgroundColor: '#f97316',
    borderColor: '#f97316',
  },
  settingButtonText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#374151',
  },
  settingButtonTextSelected: {
    color: '#ffffff',
  },
  timerButton: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderWidth: 2,
    borderColor: '#fed7aa', // Changed from blue to orange
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 4,
  },
  timerButtonSelected: {
    backgroundColor: '#f97316', // Changed from blue to orange
    borderColor: '#f97316', // Changed from blue to orange
  },
  settingHint: {
    fontSize: 12,
    color: '#6b7280',
    textAlign: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.6)',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  
  // User Section
  userSection: {
    backgroundColor: 'rgba(147, 51, 234, 0.1)',
    marginHorizontal: 16,
    marginTop: 16, // Reduced from 24
    borderRadius: 16,
    padding: 16,
    borderWidth: 2,
    borderColor: '#e9d5ff',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  userInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  userAvatar: {
    width: 40,
    height: 40,
    backgroundColor: '#8b5cf6',
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 6,
  },
  avatarImage: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  avatarEmoji: {
    fontSize: 12,
    color: '#ffffff',
  },
  userName: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#1f2937',
  },
  userElo: {
    fontSize: 12,
    color: '#8b5cf6',
    fontWeight: '600',
  },
  profileButton: {
    backgroundColor: '#8b5cf6',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 6,
  },
  profileButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: 'bold',
  },
  
  // Login Button
  loginButton: {
    backgroundColor: '#8b5cf6',
    marginHorizontal: 16,
    marginTop: 16, // Reduced from 24
    paddingVertical: 14, // Reduced from 16
    borderRadius: 16,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 10,
  },
  loginButtonText: {
    color: '#ffffff',
    fontSize: 16, // Reduced from 18
    fontWeight: 'bold',
  },
  
  // Primary Button
  primaryButton: {
    backgroundColor: '#f97316',
    marginHorizontal: 16,
    marginTop: 16, // Reduced from 24
    paddingVertical: 14, // Reduced from 16
    borderRadius: 16,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 10,
  },
  primaryButtonText: {
    color: '#ffffff',
    fontSize: 16, // Reduced from 18
    fontWeight: 'bold',
  },
  buttonDisabled: {
    backgroundColor: '#9ca3af',
    shadowOpacity: 0.1,
    elevation: 2,
  },
  
  // Separator
  separator: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    marginTop: 16, // Reduced from 24
  },
  separatorLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#d1d5db',
  },
  separatorText: {
    backgroundColor: '#ffffff',
    paddingHorizontal: 16,
    paddingVertical: 4,
    fontSize: 12,
    fontWeight: 'bold',
    color: '#6b7280',
    borderRadius: 12,
  },
  
  // Join Section
  joinSection: {
    marginHorizontal: 16,
    marginTop: 16, // Reduced from 24
    gap: 10, // Reduced from 12
  },
  roomCodeInput: {
    backgroundColor: 'rgba(59, 130, 246, 0.1)',
    borderWidth: 3,
    borderColor: '#dbeafe',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 16,
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1f2937',
    textAlign: 'center',
  },
  joinButton: {
    backgroundColor: 'transparent',
    borderWidth: 3,
    borderColor: '#3b82f6',
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 6,
  },
  joinButtonText: {
    color: '#3b82f6',
    fontSize: 18,
    fontWeight: 'bold',
  },
  
  // Rules Section
  rulesSection: {
    marginHorizontal: 16,
    marginTop: 24,
    marginBottom: 32,
    borderTopWidth: 2,
    borderTopColor: '#e5e7eb',
    paddingTop: 16,
  },
  rulesToggle: {
    backgroundColor: '#f3f4f6',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  rulesToggleText: {
    fontSize: 14,
    color: '#6b7280',
    fontWeight: 'bold',
  },
  rulesContent: {
    marginTop: 16,
    backgroundColor: 'rgba(156, 163, 175, 0.1)',
    borderRadius: 16,
    padding: 16,
    borderWidth: 2,
    borderColor: '#e5e7eb',
  },
  rulesTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1f2937',
    textAlign: 'center',
    marginBottom: 12,
  },
  rulesGrid: {
    gap: 12,
  },
  ruleCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  ruleCardTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#1f2937',
    marginBottom: 8,
  },
  letterScoreRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  letterPoints: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#f97316',
  },
  lettersList: {
    fontSize: 12,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    color: '#374151',
  },
  ruleText: {
    fontSize: 12,
    color: '#6b7280',
    marginBottom: 4,
  },
  
  // Temporary states
  centerContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  comingSoonText: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#ffffff',
    textAlign: 'center',
    marginBottom: 24,
  },
  backButton: {
    backgroundColor: '#ffffff',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
  },
  backButtonText: {
    color: '#3b82f6',
    fontSize: 16,
    fontWeight: 'bold',
  },
});