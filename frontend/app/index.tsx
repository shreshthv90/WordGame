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
  const [showWinnerCelebration, setShowWinnerCelebration] = useState(false);
  const [winnerData, setWinnerData] = useState({});
  
  // Game Data
  const [players, setPlayers] = useState([]);
  const [lettersOnTable, setLettersOnTable] = useState([]);
  const [selectedLetters, setSelectedLetters] = useState([]);
  const [currentWord, setCurrentWord] = useState('');
  const [submittedWords, setSubmittedWords] = useState([]);
  const [playerScore, setPlayerScore] = useState(0);
  const [messages, setMessages] = useState([]);
  const [gameStarted, setGameStarted] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState('disconnected');
  
  // Refs and Animations
  const wsRef = useRef(null);
  const successAnimValue = useRef(new Animated.Value(0)).current;
  const globalAnimValue = useRef(new Animated.Value(0)).current;
  const winnerAnimValue = useRef(new Animated.Value(0)).current;
  const confettiAnimValues = useRef(
    Array.from({ length: 12 }, () => new Animated.Value(0))
  ).current;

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

  const triggerSuccessAnimation = (word, playerName, score) => {
    setSuccessWord(word);
    setGlobalWordData({ playerName, word, score });
    setShowSuccessAnimation(true);
    
    Animated.sequence([
      Animated.timing(successAnimValue, {
        toValue: 1,
        duration: 200, // Faster animation
        useNativeDriver: true,
      }),
      Animated.timing(successAnimValue, {
        toValue: 0,
        duration: 200,
        delay: 1800, // Shorter display time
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
      
      // Add only the current player to the room
      setPlayers([
        {
          id: '1',
          name: playerName,
          picture: null,
          elo_rating: 1200,
          ready: false
        }
      ]);
      setConnectionStatus('connected');
      
      addMessage(`Room created! Share code ${data.room_code || mockRoomCode} with friends to join.`);
      
      setGameState('lobby');
      
      connectWebSocket(data.room_code);
      addMessage(`Room created! Word length: ${selectedWordLength} letters, Timer: ${selectedTimerMinutes} minutes`);
    } catch (error) {
      console.error('Error creating room:', error);
      
      // For testing - create mock room even if API fails
      const mockRoomCode = Math.random().toString(36).substring(2, 8).toUpperCase();
      setRoomCode(mockRoomCode);
      setGameWordLength(selectedWordLength);
      setGameTimerMinutes(selectedTimerMinutes);
      
      // Add only the current player to the room
      setPlayers([
        {
          id: '1',
          name: playerName,
          picture: null,
          elo_rating: 1200,
          ready: false
        }
      ]);
      setConnectionStatus('connected');
      setGameState('lobby');
      addMessage(`Room created! Share code ${mockRoomCode} with friends to join.`);
      addMessage(`Word length: ${selectedWordLength} letters, Timer: ${selectedTimerMinutes} minutes`);
    }
  };

  const joinRoom = () => {
    if (roomCode && playerName) {
      setGameState('lobby');
      
      // Add current player to a room that already exists
      setPlayers([
        {
          id: `player-${Date.now()}-${Math.random()}`, // Unique ID to prevent key conflicts
          name: playerName,
          picture: null,
          elo_rating: 1200,
          ready: false
        }
      ]);
      setConnectionStatus('connected');
      
      connectWebSocket(roomCode);
      addMessage(`Joined room ${roomCode}! Waiting for other players...`);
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
    if (currentWord.length !== gameWordLength || !gameStarted) {
      return;
    }
    
    // Check if word already used
    if (submittedWords.includes(currentWord)) {
      Alert.alert('Word Already Used', `You already submitted "${currentWord}"`);
      return;
    }
    
    // Calculate score (like your original Scrabble-style scoring)
    const letterScores = {
      'A': 1, 'E': 1, 'I': 1, 'O': 1, 'U': 1, 'L': 1, 'N': 1, 'S': 1, 'T': 1, 'R': 1,
      'D': 2, 'G': 2,
      'B': 3, 'C': 3, 'M': 3, 'P': 3,
      'F': 4, 'H': 4, 'V': 4, 'W': 4, 'Y': 4,
      'K': 5,
      'J': 8, 'X': 8,
      'Q': 10, 'Z': 10
    };
    
    let wordScore = 0;
    for (let letter of currentWord) {
      wordScore += letterScores[letter] || 1;
    }
    
    // Length bonus (like your original)
    if (currentWord.length === 6) wordScore *= 2;
    else if (currentWord.length === 5) wordScore = Math.floor(wordScore * 1.5);
    
    // REMOVE USED LETTERS FROM TABLE (key mechanic from your original!)
    const usedLetterIds = selectedLetters.map(sel => sel.id);
    setLettersOnTable(prev => prev.filter(letter => !usedLetterIds.includes(letter.id)));
    
    // Update local state
    setSubmittedWords(prev => [...prev, currentWord]);
    setPlayerScore(prev => prev + wordScore);
    
    // Update player in players list
    setPlayers(prev => prev.map(p => 
      p.name === playerName 
        ? { ...p, score: (p.score || 0) + wordScore }
        : p
    ));
    
    // Trigger success animation
    triggerSuccessAnimation(currentWord, playerName, wordScore);
    
    // Clear selection
    setSelectedLetters([]);
    setCurrentWord('');
    
    // Add message
    addMessage(`You scored ${wordScore} points with "${currentWord}"! Letters removed from table.`);
    
    // Send to server if connected
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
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
                      outputRange: [0.8, 1],
                    }),
                  },
                ],
              },
            ]}>
              <View style={styles.successCard}>
                <View style={styles.successContent}>
                  <Text style={styles.successPlayerName}>{globalWordData.playerName}</Text>
                  <Text style={styles.successWordText}>{globalWordData.word}</Text>
                  <Text style={styles.successPoints}>+{globalWordData.score}pts</Text>
                </View>
                <Text style={styles.successEmoji}>👍</Text>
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

          {/* Authentication Section - Removed (now in header) */}

          {/* Battle Actions - Single Row */}
          <View style={styles.battleSection}>
            <TouchableOpacity
              onPress={createRoom}
              disabled={!playerName}
              style={[styles.battleButton, !playerName && styles.buttonDisabled]}
            >
              <Text style={styles.battleButtonText}>🎮 Start New Battle</Text>
            </TouchableOpacity>

            <View style={styles.orSeparator}>
              <Text style={styles.orText}>or</Text>
            </View>

            <View style={styles.joinBattleContainer}>
              <TextInput
                placeholder="CODE"
                placeholderTextColor="#6b7280"
                value={roomCode}
                onChangeText={(text) => setRoomCode(text.toUpperCase())}
                style={styles.battleCodeInput}
                maxLength={6}
              />
              <TouchableOpacity
                onPress={joinRoom}
                disabled={!playerName || !roomCode}
                style={[styles.joinBattleButton, (!playerName || !roomCode) && styles.buttonDisabled]}
              >
                <Text style={styles.joinBattleText}>⚔️ Join</Text>
              </TouchableOpacity>
            </View>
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

  // LOBBY SCREEN
  if (gameState === 'lobby') {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar style="light" backgroundColor="#3b82f6" />
        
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

        {/* Header */}
        <View style={styles.lobbyHeader}>
          <TouchableOpacity onPress={() => setGameState('menu')} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color="#ffffff" />
          </TouchableOpacity>
          
          <View style={styles.roomInfo}>
            <Text style={styles.roomCodeTitle}>Room Code</Text>
            <Text style={styles.roomCodeText}>{roomCode}</Text>
          </View>
          
          <View style={styles.connectionIndicator}>
            <View style={[
              styles.connectionDot, 
              connectionStatus === 'connected' && styles.connectionDotConnected
            ]} />
            <Text style={styles.connectionText}>
              {connectionStatus === 'connected' ? 'Live' : 'Connecting...'}
            </Text>
          </View>
        </View>

        {/* Game Settings Display */}
        <View style={styles.gameSettingsDisplay}>
          <View style={styles.settingDisplay}>
            <Text style={styles.settingDisplayLabel}>Word Length:</Text>
            <View style={styles.settingDisplayBadge}>
              <Text style={styles.settingDisplayValue}>{gameWordLength} letters</Text>
            </View>
          </View>
          
          <View style={styles.settingDisplay}>
            <Text style={styles.settingDisplayLabel}>Timer:</Text>
            <View style={styles.settingDisplayBadge}>
              <Text style={styles.settingDisplayValue}>{gameTimerMinutes} minutes</Text>
            </View>
          </View>
        </View>

        {/* Players List */}
        <View style={styles.playersSection}>
          <Text style={styles.playersSectionTitle}>
            Players ({players.length}/8)
          </Text>
          
          <ScrollView style={styles.playersList} showsVerticalScrollIndicator={false}>
            {players.map((player, index) => (
              <View key={`player-${player.id || player.name || index}-${index}`} style={styles.playerItem}>
                <View style={styles.playerLeft}>
                  <View style={styles.playerAvatar}>
                    {player.picture ? (
                      <Image source={{ uri: player.picture }} style={styles.playerAvatarImage} />
                    ) : (
                      <Text style={styles.playerAvatarText}>
                        {player.name ? player.name.charAt(0).toUpperCase() : '?'}
                      </Text>
                    )}
                  </View>
                  
                  <View style={styles.playerDetails}>
                    <Text style={styles.playerName}>
                      {player.name}
                      {player.name === playerName && ' (You)'}
                    </Text>
                    {player.elo_rating && (
                      <Text style={styles.playerElo}>ELO: {player.elo_rating}</Text>
                    )}
                  </View>
                </View>
                
                <View style={styles.playerRight}>
                  <View style={[
                    styles.readyStatus,
                    player.ready && styles.readyStatusReady
                  ]}>
                    <Text style={[
                      styles.readyText,
                      player.ready && styles.readyTextReady
                    ]}>
                      {player.ready ? 'READY' : 'WAITING'}
                    </Text>
                  </View>
                </View>
              </View>
            ))}
            
            {/* Empty slots */}
            {Array.from({ length: Math.max(0, 8 - players.length) }).map((_, index) => (
              <View key={`empty-slot-${index}-${players.length}`} style={styles.emptySlot}>
                <View style={styles.emptySlotDots}>
                  <View style={styles.emptyDot} />
                  <View style={styles.emptyDot} />
                  <View style={styles.emptyDot} />
                </View>
                <Text style={styles.emptySlotText}>Waiting for player...</Text>
              </View>
            ))}
          </ScrollView>
        </View>

        {/* Bottom Actions */}
        <View style={styles.lobbyActions}>
          {/* Ready Button */}
          {!players.find(p => p.name === playerName)?.ready && (
            <TouchableOpacity 
              style={styles.readyButton}
              onPress={() => {
                // Mark current player as ready
                setPlayers(prev => prev.map(p => 
                  p.name === playerName 
                    ? { ...p, ready: true }
                    : p
                ));
                
                addMessage('You are ready! Waiting for game to start...');
                
                // Send to server if connected
                if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
                  wsRef.current.send(JSON.stringify({
                    type: 'player_ready',
                    player_name: playerName
                  }));
                }
              }}
            >
              <Ionicons name="checkmark-circle" size={24} color="#ffffff" />
              <Text style={styles.readyButtonText}>I'm Ready!</Text>
            </TouchableOpacity>
          )}
          
          {/* Start Game Button (for room creator when ready) */}
          {players.find(p => p.name === playerName)?.ready && (
            <TouchableOpacity 
              style={styles.startGameButton}
              onPress={() => {
                // Start game with correct mechanics
                setGameStarted(true);
                setGameState('playing');
                setTimeRemaining(gameTimerMinutes * 60);
                
                // Initialize empty letters table - letters will appear every 2 seconds
                setLettersOnTable([]);
                setPlayerScore(0);
                setSubmittedWords([]);
                
                // Start letter generation timer (every 2 seconds)
                const letterTimer = setInterval(() => {
                  setLettersOnTable(prev => {
                    if (prev.length >= 20) { // Max 4 rows x 5 letters = 20 letters
                      return prev;
                    }
                    
                    const vowels = 'AEIOU';
                    const consonants = 'BCDFGHJKLMNPQRSTVWXYZ';
                    const allLetters = vowels + consonants;
                    const randomLetter = allLetters[Math.floor(Math.random() * allLetters.length)];
                    
                    const newLetter = {
                      id: `letter-${Date.now()}-${Math.random()}`,
                      letter: randomLetter,
                      timestamp: Date.now()
                    };
                    
                    addMessage(`New letter appeared: ${randomLetter}`);
                    return [...prev, newLetter];
                  });
                }, 2200); // Every 2.2 seconds like original
                
                // Start countdown timer
                const gameTimer = setInterval(() => {
                  setTimeRemaining(prev => {
                    if (prev <= 1) {
                      clearInterval(gameTimer);
                      clearInterval(letterTimer);
                      setGameStarted(false);
                      addMessage('Time is up! Game ended.');
                      return 0;
                    }
                    return prev - 1;
                  });
                }, 1000);
                
                // Update player scores
                setPlayers(prev => prev.map(p => ({
                  ...p,
                  score: 0
                })));
                
                addMessage('Battle started! Letters will appear every 2.2 seconds.');
                
                if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
                  wsRef.current.send(JSON.stringify({
                    type: 'start_game'
                  }));
                }
              }}
            >
              <Ionicons name="play" size={24} color="#ffffff" />
              <Text style={styles.startGameButtonText}>Start Battle!</Text>
            </TouchableOpacity>
          )}
          
          {/* Invite Friends */}
          <TouchableOpacity 
            style={styles.inviteButton}
            onPress={() => {
              // Copy room code or share
              Alert.alert(
                'Invite Friends',
                `Share this room code: ${roomCode}`,
                [
                  { text: 'Copy Code', onPress: () => {} },
                  { text: 'OK', style: 'cancel' }
                ]
              );
            }}
          >
            <Ionicons name="share" size={20} color="#4a90e2" />
            <Text style={styles.inviteButtonText}>Invite Friends</Text>
          </TouchableOpacity>
        </View>

        {/* Messages */}
        {messages.length > 0 && (
          <View style={styles.messagesContainer}>
            <ScrollView style={styles.messagesList} showsVerticalScrollIndicator={false}>
              {messages.slice(-3).map((message, index) => (
                <Text key={message.timestamp} style={styles.messageText}>
                  {message.text}
                </Text>
              ))}
            </ScrollView>
          </View>
        )}
      </SafeAreaView>
    );
  }

  // PLAYING SCREEN
  if (gameState === 'playing') {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar style="light" backgroundColor="#3b82f6" />
        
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

        {/* Global Word Celebration */}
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

        {/* Game Header */}
        <View style={styles.gameHeader}>
          <TouchableOpacity onPress={() => setGameState('lobby')} style={styles.gameBackButton}>
            <Ionicons name="arrow-back" size={20} color="#ffffff" />
          </TouchableOpacity>
          
          <View style={styles.gameTimer}>
            <Ionicons name="timer" size={20} color="#ffffff" />
            <Text style={styles.timerText}>{formatTime(timeRemaining)}</Text>
            <Text style={styles.wordLengthDisplay}>({gameWordLength} letters)</Text>
          </View>
          
          <View style={styles.gameScore}>
            <Text style={styles.scoreText}>{playerScore} pts</Text>
          </View>
        </View>

        {/* Letters Grid - Fixed 5x4 layout */}
        <View style={styles.lettersSection}>
          <Text style={styles.lettersSectionTitle}>
            Available Letters ({lettersOnTable.length}/20)
          </Text>
          <View style={styles.lettersGrid}>
            {/* Render 20 slots (5x4) - empty or with letters */}
            {Array.from({ length: 20 }, (_, index) => {
              const letterData = lettersOnTable[index];
              const isSelected = letterData && selectedLetters.some(sel => sel.id === letterData.id);
              
              return (
                <TouchableOpacity
                  key={`slot-${index}`}
                  style={[
                    styles.letterTile,
                    !letterData && styles.letterTileEmpty,
                    isSelected && styles.letterTileSelected
                  ]}
                  onPress={() => letterData && selectLetter(letterData.id, letterData.letter)}
                  disabled={!gameStarted || !letterData}
                >
                  <Text style={[
                    styles.letterTileText,
                    !letterData && styles.letterTileTextEmpty,
                    isSelected && styles.letterTileTextSelected
                  ]}>
                    {letterData ? letterData.letter : ''}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Current Word Display */}
        <View style={styles.currentWordSection}>
          <Text style={styles.currentWordLabel}>Current Word:</Text>
          <View style={styles.currentWordDisplay}>
            <View style={styles.currentWordContainer}>
              <Text style={styles.currentWordText}>
                {currentWord || 'Select letters to form words...'}
              </Text>
            </View>
            <TouchableOpacity 
              style={styles.clearWordButton}
              onPress={clearSelection}
            >
              <Ionicons name="backspace" size={20} color="#ff4444" />
            </TouchableOpacity>
          </View>

          {/* Word Requirements */}
          <Text style={styles.wordRequirement}>
            Must be exactly {gameWordLength} letters long
          </Text>

          {/* Submit Button */}
          <TouchableOpacity 
            style={[
              styles.submitWordButton,
              (currentWord.length !== gameWordLength || !gameStarted) && styles.submitWordButtonDisabled
            ]}
            onPress={submitWord}
            disabled={currentWord.length !== gameWordLength || !gameStarted}
          >
            <Ionicons name="send" size={20} color="#ffffff" />
            <Text style={styles.submitWordButtonText}>Submit Word</Text>
          </TouchableOpacity>
        </View>

        {/* Live Scores */}
        <View style={styles.liveScoresSection}>
          <Text style={styles.liveScoresTitle}>Live Scores</Text>
          <ScrollView 
            horizontal 
            showsHorizontalScrollIndicator={false}
            style={styles.scoresScrollView}
          >
            {players
              .sort((a, b) => (b.score || 0) - (a.score || 0))
              .map((player, index) => (
                <View 
                  key={player.id}
                  style={[
                    styles.playerScoreCard,
                    player.name === playerName && styles.currentPlayerScoreCard
                  ]}
                >
                  <View style={styles.playerScoreRank}>
                    <Text style={styles.rankNumber}>#{index + 1}</Text>
                  </View>
                  <Text style={styles.playerScoreName}>
                    {player.name}
                    {player.name === playerName && ' (You)'}
                  </Text>
                  <Text style={styles.playerScorePoints}>{player.score || 0} pts</Text>
                </View>
              ))}
          </ScrollView>
        </View>

        {/* Messages Feed */}
        {messages.length > 0 && (
          <View style={styles.gameMessagesContainer}>
            <ScrollView 
              style={styles.gameMessagesList} 
              showsVerticalScrollIndicator={false}
              ref={ref => {
                if (ref) {
                  ref.scrollToEnd({ animated: true });
                }
              }}
            >
              {messages.slice(-4).map((message, index) => (
                <Text key={message.timestamp} style={styles.gameMessageText}>
                  {message.text}
                </Text>
              ))}
            </ScrollView>
          </View>
        )}
      </SafeAreaView>
    );
  }

  // PROFILE SCREEN (placeholder)  
  if (gameState === 'profile') {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centerContent}>
          <Text style={styles.comingSoonText}>Profile Screen Coming Next...</Text>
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

  // Default fallback
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.centerContent}>
        <Text style={styles.comingSoonText}>Unknown State</Text>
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
    borderRadius: 12, // Smaller border radius
    padding: 12, // Smaller padding
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8, // Smaller gap
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 6,
    minWidth: 160, // Smaller fixed width
    maxWidth: 220,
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
  successContent: {
    flex: 1,
    alignItems: 'center',
  },
  successPlayerName: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: 'bold',
    marginBottom: 2,
  },
  successWordText: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 2,
  },
  successPoints: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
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
    paddingVertical: 12, // Further reduced
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 10,
  },
  titleSection: {
    flex: 1,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  logoContainer: {
    width: 48, // Increased from 40 (20% bigger)
    height: 48, // Increased from 40 (20% bigger)
    backgroundColor: '#ffffff',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 8,
  },
  logo: {
    width: 38, // Increased from 32 (20% bigger)
    height: 38, // Increased from 32 (20% bigger) 
    borderRadius: 12, // Slightly increased from 10
  },
  title: {
    fontSize: 20, // Reduced from 24
    fontWeight: 'bold',
    color: '#ffffff',
  },
  loginHeaderButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  loginHeaderText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },
  profileButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  profileButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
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
  
  // Battle Section (Single Row)
  battleSection: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginTop: 16,
    alignItems: 'center',
    gap: 12,
  },
  battleButton: {
    flex: 1,
    backgroundColor: '#f97316',
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 10,
  },
  battleButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  orSeparator: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  orText: {
    color: '#6b7280',
    fontSize: 14,
    fontWeight: '600',
    fontStyle: 'italic',
  },
  joinBattleContainer: {
    flex: 1,
    gap: 6,
  },
  battleCodeInput: {
    backgroundColor: 'rgba(59, 130, 246, 0.1)',
    borderWidth: 2,
    borderColor: '#dbeafe',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    fontWeight: 'bold',
    color: '#1f2937',
    textAlign: 'center',
  },
  joinBattleButton: {
    backgroundColor: 'transparent',
    borderWidth: 2,
    borderColor: '#3b82f6',
    paddingVertical: 8,
    borderRadius: 12,
    alignItems: 'center',
  },
  joinBattleText: {
    color: '#3b82f6',
    fontSize: 14,
    fontWeight: 'bold',
  },
  
  // Lobby Screen Styles
  lobbyHeader: {
    backgroundColor: '#f97316',
    paddingVertical: 16,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 10,
  },
  roomInfo: {
    alignItems: 'center',
  },
  roomCodeTitle: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: 12,
    fontWeight: '600',
  },
  roomCodeText: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: 'bold',
    letterSpacing: 2,
  },
  connectionIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  connectionDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#ff4444',
  },
  connectionDotConnected: {
    backgroundColor: '#10b981',
  },
  connectionText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '600',
  },
  gameSettingsDisplay: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginTop: 16,
    gap: 12,
  },
  settingDisplay: {
    flex: 1,
    backgroundColor: 'rgba(59, 130, 246, 0.1)',
    padding: 12,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#dbeafe',
    alignItems: 'center',
  },
  settingDisplayLabel: {
    fontSize: 12,
    color: '#6b7280',
    fontWeight: '600',
    marginBottom: 4,
  },
  settingDisplayBadge: {
    backgroundColor: '#f97316',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 8,
  },
  settingDisplayValue: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: 'bold',
  },
  playersSection: {
    flex: 1,
    marginHorizontal: 16,
    marginTop: 16,
  },
  playersSectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1f2937',
    marginBottom: 12,
  },
  playersList: {
    flex: 1,
  },
  playerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ffffff',
    padding: 16,
    borderRadius: 12,
    marginBottom: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 4,
  },
  playerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  playerAvatar: {
    width: 40,
    height: 40,
    backgroundColor: '#4a90e2',
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  playerAvatarImage: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  playerAvatarText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  playerDetails: {
    flex: 1,
  },
  playerName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1f2937',
  },
  playerElo: {
    fontSize: 12,
    color: '#6b7280',
    marginTop: 2,
  },
  playerRight: {
    alignItems: 'flex-end',
  },
  readyStatus: {
    backgroundColor: '#e5e7eb',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  readyStatusReady: {
    backgroundColor: '#10b981',
  },
  readyText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#6b7280',
  },
  readyTextReady: {
    color: '#ffffff',
  },
  emptySlot: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(156, 163, 175, 0.1)',
    padding: 16,
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 2,
    borderColor: '#e5e7eb',
    borderStyle: 'dashed',
  },
  emptySlotDots: {
    flexDirection: 'row',
    gap: 4,
    marginRight: 12,
  },
  emptyDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#d1d5db',
  },
  emptySlotText: {
    fontSize: 14,
    color: '#9ca3af',
    fontStyle: 'italic',
  },
  lobbyActions: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 8,
  },
  readyButton: {
    backgroundColor: '#10b981',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    gap: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 10,
  },
  readyButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  startGameButton: {
    backgroundColor: '#f97316',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    borderRadius: 12,
    gap: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 12,
  },
  startGameButtonText: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  inviteButton: {
    backgroundColor: 'transparent',
    borderWidth: 2,
    borderColor: '#4a90e2',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
    gap: 6,
  },
  inviteButtonText: {
    color: '#4a90e2',
    fontSize: 14,
    fontWeight: '600',
  },
  messagesContainer: {
    backgroundColor: 'rgba(75, 85, 99, 0.1)',
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 8,
    maxHeight: 60,
  },
  messagesList: {
    padding: 8,
  },
  messageText: {
    fontSize: 12,
    color: '#6b7280',
    marginBottom: 2,
  },
  
  // Playing Screen Styles
  gameHeader: {
    backgroundColor: '#f97316',
    paddingVertical: 12,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 10,
  },
  gameBackButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    padding: 8,
    borderRadius: 8,
  },
  gameTimer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  timerText: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  wordLengthDisplay: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: 12,
    fontWeight: '600',
  },
  gameScore: {
    alignItems: 'center',
  },
  scoreText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  lettersSection: {
    marginHorizontal: 16,
    marginTop: 16,
  },
  lettersSectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1f2937',
    textAlign: 'center',
    marginBottom: 12,
  },
  lettersGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
    gap: 6,
  },
  letterTile: {
    width: '18%', // 5 per row (18% x 5 + gaps = ~100%)
    aspectRatio: 1,
    backgroundColor: '#4a90e2',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 6,
    marginBottom: 6,
  },
  letterTileSelected: {
    backgroundColor: '#f97316',
    transform: [{ scale: 0.95 }],
  },
  letterTileEmpty: {
    backgroundColor: 'rgba(74, 144, 226, 0.2)',
    borderWidth: 2,
    borderColor: '#dbeafe',
    borderStyle: 'dashed',
  },
  letterTileText: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: 'bold',
  },
  letterTileTextSelected: {
    color: '#ffffff',
  },
  letterTileTextEmpty: {
    color: 'transparent',
  },
  currentWordSection: {
    marginHorizontal: 16,
    marginTop: 20,
  },
  currentWordLabel: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#1f2937',
    marginBottom: 8,
  },
  currentWordDisplay: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  currentWordContainer: {
    flex: 1,
    backgroundColor: 'rgba(59, 130, 246, 0.1)',
    borderWidth: 2,
    borderColor: '#dbeafe',
    borderRadius: 12,
    padding: 16,
    minHeight: 50,
    justifyContent: 'center',
  },
  currentWordText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1f2937',
    textAlign: 'center',
  },
  clearWordButton: {
    backgroundColor: 'rgba(255, 68, 68, 0.1)',
    padding: 12,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#fecaca',
  },
  wordRequirement: {
    fontSize: 12,
    color: '#6b7280',
    textAlign: 'center',
    marginBottom: 12,
  },
  submitWordButton: {
    backgroundColor: '#10b981',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    gap: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 10,
  },
  submitWordButtonDisabled: {
    backgroundColor: '#9ca3af',
    shadowOpacity: 0.1,
    elevation: 2,
  },
  submitWordButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  liveScoresSection: {
    marginHorizontal: 16,
    marginTop: 20,
  },
  liveScoresTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#1f2937',
    marginBottom: 8,
  },
  scoresScrollView: {
    maxHeight: 80,
  },
  playerScoreCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 12,
    marginRight: 8,
    minWidth: 120,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 4,
  },
  currentPlayerScoreCard: {
    backgroundColor: '#dbeafe',
    borderWidth: 2,
    borderColor: '#4a90e2',
  },
  playerScoreRank: {
    backgroundColor: '#f97316',
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
  },
  rankNumber: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  playerScoreName: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1f2937',
    textAlign: 'center',
    marginBottom: 2,
  },
  playerScorePoints: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#4a90e2',
  },
  gameMessagesContainer: {
    backgroundColor: 'rgba(75, 85, 99, 0.1)',
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 12,
    borderRadius: 8,
    maxHeight: 60,
  },
  gameMessagesList: {
    padding: 8,
  },
  gameMessageText: {
    fontSize: 11,
    color: '#6b7280',
    marginBottom: 2,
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