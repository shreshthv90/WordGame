import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, FlatList, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';

interface GuestPlayer {
  id: string;
  name: string;
  score: number;
  ready: boolean;
  words?: string[];
}

export default function GuestRoomScreen() {
  const { id: roomId } = useLocalSearchParams<{ id: string }>();
  const [guestName, setGuestName] = useState('');
  const [guestId, setGuestId] = useState('');
  const [players, setPlayers] = useState<GuestPlayer[]>([]);
  const [gameStarted, setGameStarted] = useState(false);
  const [timeRemaining, setTimeRemaining] = useState(240); // 4 minutes default
  const [letters, setLetters] = useState<string[]>([]);
  const [selectedLetters, setSelectedLetters] = useState<string[]>([]);
  const [currentWord, setCurrentWord] = useState('');
  const [submittedWords, setSubmittedWords] = useState<string[]>([]);
  const [playerScore, setPlayerScore] = useState(0);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    loadGuestInfo();
    initializeRoom();
  }, [roomId]);

  // Check if all players are ready and start game
  useEffect(() => {
    if (players.length >= 2 && !gameStarted) {
      const allPlayersReady = players.every(p => p.ready);
      if (allPlayersReady) {
        console.log('All players ready, starting game in 2 seconds...');
        setTimeout(() => {
          startGame();
        }, 2000);
      }
    }
  }, [players, gameStarted]);

  const loadGuestInfo = async () => {
    try {
      const name = await AsyncStorage.getItem('guestName');
      const id = await AsyncStorage.getItem('guestId');
      
      if (name && id) {
        setGuestName(name);
        setGuestId(id);
        
        // Add current player to the room
        const currentPlayer: GuestPlayer = {
          id: id,
          name: name,
          score: 0,
          ready: false,
        };
        
        setPlayers([currentPlayer]);
      } else {
        Alert.alert('Error', 'Guest session not found');
        router.back();
      }
    } catch (error) {
      console.error('Load guest info error:', error);
      router.back();
    }
  };

  const initializeRoom = () => {
    // Simulate other players joining (in a real app, this would be through WebSocket)
    const otherPlayers: GuestPlayer[] = [
      { id: 'bot1', name: 'WordMaster', score: 0, ready: false },
      { id: 'bot2', name: 'QuickType', score: 0, ready: false },
    ];
    
    setTimeout(() => {
      setPlayers(prev => [...prev, ...otherPlayers]);
    }, 2000);

    // Auto-ready bots after 3 seconds
    setTimeout(() => {
      setPlayers(prev => prev.map(p => 
        p.id.startsWith('bot') ? { ...p, ready: true } : p
      ));
    }, 3000);
  };

  const generateGameLetters = () => {
    const vowels = 'AEIOU';
    const consonants = 'BCDFGHJKLMNPQRSTVWXYZ';
    const newLetters = [];
    
    // Generate a good mix of letters
    newLetters.push(...vowels.split('').sort(() => 0.5 - Math.random()).slice(0, 3));
    newLetters.push(...consonants.split('').sort(() => 0.5 - Math.random()).slice(0, 6));
    
    return newLetters.sort(() => 0.5 - Math.random());
  };

  const toggleReady = () => {
    if (!isReady) {
      setIsReady(true);
      setPlayers(prev => prev.map(p => 
        p.id === guestId ? { ...p, ready: true } : p
      ));
      
      // Check if all players are ready
      const allPlayersReady = players.every(p => p.ready || p.id === guestId);
      if (allPlayersReady && players.length >= 2) {
        setTimeout(() => {
          startGame();
        }, 1500);
      }
    }
  };

  const startGame = () => {
    const gameLetters = generateGameLetters();
    setLetters(gameLetters);
    setGameStarted(true);
    setTimeRemaining(240); // 4 minutes
    
    // Start countdown
    const timer = setInterval(() => {
      setTimeRemaining(prev => {
        if (prev <= 1) {
          clearInterval(timer);
          endGame();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const selectLetter = (letter: string, index: number) => {
    if (!gameStarted) return;
    
    // Check if letter is still available
    const availableLetters = [...letters];
    selectedLetters.forEach(selectedLetter => {
      const idx = availableLetters.indexOf(selectedLetter);
      if (idx > -1) availableLetters.splice(idx, 1);
    });
    
    if (availableLetters.includes(letter)) {
      setSelectedLetters(prev => [...prev, letter]);
      setCurrentWord(prev => prev + letter);
    }
  };

  const clearWord = () => {
    setSelectedLetters([]);
    setCurrentWord('');
  };

  const calculateScore = (word: string) => {
    const letterScores: { [key: string]: number } = {
      'A': 1, 'B': 3, 'C': 3, 'D': 2, 'E': 1, 'F': 4, 'G': 2, 'H': 4, 'I': 1,
      'J': 8, 'K': 5, 'L': 1, 'M': 3, 'N': 1, 'O': 1, 'P': 3, 'Q': 10, 'R': 1,
      'S': 1, 'T': 1, 'U': 1, 'V': 4, 'W': 4, 'X': 8, 'Y': 4, 'Z': 10
    };
    
    let score = 0;
    for (let letter of word) {
      score += letterScores[letter] || 1;
    }
    
    // Length bonus
    if (word.length === 6) score *= 2;
    else if (word.length === 5) score = Math.floor(score * 1.5);
    
    return score;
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
    
    // In a real app, this would validate against a dictionary
    const score = calculateScore(currentWord);
    setSubmittedWords(prev => [...prev, currentWord]);
    setPlayerScore(prev => prev + score);
    
    // Update player score in players list
    setPlayers(prev => prev.map(p => 
      p.id === guestId ? { ...p, score: playerScore + score } : p
    ));
    
    clearWord();
    
    Alert.alert('Word Accepted!', `"${currentWord}" scored ${score} points!`, 
      [{ text: 'Continue', style: 'default' }]
    );
  };

  const endGame = () => {
    setGameStarted(false);
    const finalScore = playerScore;
    const wordsFound = submittedWords.length;
    
    Alert.alert(
      'Game Over!', 
      `Final Score: ${finalScore}\nWords Found: ${wordsFound}`,
      [
        { text: 'Play Again', onPress: () => router.back() },
        { text: 'Main Menu', onPress: () => router.push('/guest-lobby') }
      ]
    );
  };

  const formatTime = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#ffffff" />
        </TouchableOpacity>
        
        <View style={styles.roomInfo}>
          <Text style={styles.roomCode}>Room: {roomId}</Text>
          {gameStarted && (
            <Text style={styles.timer}>{formatTime(timeRemaining)}</Text>
          )}
        </View>
        
        <View style={styles.scoreInfo}>
          <Text style={styles.scoreText}>{playerScore} pts</Text>
        </View>
      </View>

      {!gameStarted ? (
        // Waiting Room
        <View style={styles.waitingRoom}>
          <Text style={styles.sectionTitle}>Players ({players.length}/8)</Text>
          
          <FlatList
            data={players}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => (
              <View style={styles.playerItem}>
                <Text style={styles.playerName}>
                  {item.name} {item.id === guestId && '(You)'}
                </Text>
                <View style={[styles.readyStatus, item.ready && styles.readyStatusReady]}>
                  <Text style={styles.readyText}>
                    {item.ready ? 'READY' : 'WAITING'}
                  </Text>
                </View>
              </View>
            )}
          />
          
          {!isReady && (
            <TouchableOpacity style={styles.readyButton} onPress={toggleReady}>
              <Text style={styles.readyButtonText}>READY TO PLAY</Text>
            </TouchableOpacity>
          )}
          
          <Text style={styles.gameInfo}>
            Game starts when all players are ready!
          </Text>
        </View>
      ) : (
        // Game Playing
        <View style={styles.gameArea}>
          {/* Letters Grid */}
          <View style={styles.lettersContainer}>
            <Text style={styles.lettersTitle}>Available Letters</Text>
            <View style={styles.lettersGrid}>
              {letters.map((letter, index) => {
                const isUsed = selectedLetters.filter(l => l === letter).length >= 
                               letters.filter(l => l === letter).length;
                
                return (
                  <TouchableOpacity
                    key={index}
                    style={[styles.letterButton, isUsed && styles.letterButtonUsed]}
                    onPress={() => selectLetter(letter, index)}
                    disabled={isUsed}
                  >
                    <Text style={[styles.letterText, isUsed && styles.letterTextUsed]}>
                      {letter}
                    </Text>
                  </TouchableOpacity>
                );
              })}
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

          {/* Live Scores */}
          <View style={styles.playersScores}>
            <Text style={styles.playersScoresTitle}>Live Scores</Text>
            <FlatList
              data={players.sort((a, b) => b.score - a.score)}
              keyExtractor={(item) => item.id}
              renderItem={({ item, index }) => (
                <View style={[styles.playerScoreItem, item.id === guestId && styles.currentPlayer]}>
                  <Text style={styles.playerRank}>#{index + 1}</Text>
                  <Text style={styles.playerScoreName}>
                    {item.name} {item.id === guestId && '(You)'}
                  </Text>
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
  letterButtonUsed: {
    backgroundColor: '#666666',
  },
  letterText: {
    color: '#ffffff',
    fontSize: 24,
    fontWeight: 'bold',
  },
  letterTextUsed: {
    color: '#999999',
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
  currentPlayer: {
    backgroundColor: '#4a4a5e',
    borderWidth: 2,
    borderColor: '#4a90e2',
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