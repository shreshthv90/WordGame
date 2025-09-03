import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';

const BACKEND_URL = Constants.expoConfig?.extra?.backendUrl || process.env.EXPO_PUBLIC_BACKEND_URL;

interface UserProfile {
  id: string;
  name: string;
  email: string;
  elo_rating: number;
  games_played: number;
  games_won: number;
  total_score: number;
  created_at: string;
}

interface RecentGame {
  id: string;
  room_id: string;
  score: number;
  words_found: string[];
  finished_at: string;
}

export default function ProfileScreen() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [recentGames, setRecentGames] = useState<RecentGame[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadProfile();
  }, []);

  const loadProfile = async () => {
    try {
      const response = await fetch(`${BACKEND_URL}/api/auth/me`, {
        credentials: 'include',
      });
      
      if (response.ok) {
        const userData = await response.json();
        setUser(userData);
        
        // Load profile details including recent games
        const profileResponse = await fetch(`${BACKEND_URL}/api/profile/${userData.id}`, {
          credentials: 'include',
        });
        
        if (profileResponse.ok) {
          const profileData = await profileResponse.json();
          setUser(profileData.user);
          setRecentGames(profileData.recent_games || []);
        }
      } else {
        // Not authenticated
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

  const getWinRate = () => {
    if (!user || user.games_played === 0) return 0;
    return Math.round((user.games_won / user.games_played) * 100);
  };

  const getAverageScore = () => {
    if (!user || user.games_played === 0) return 0;
    return Math.round(user.total_score / user.games_played);
  };

  const getRank = () => {
    // Simple rank calculation based on ELO
    if (!user) return 'Unranked';
    const elo = user.elo_rating;
    if (elo >= 1600) return 'Master';
    if (elo >= 1400) return 'Expert';
    if (elo >= 1200) return 'Advanced';
    if (elo >= 1000) return 'Intermediate';
    return 'Beginner';
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#4a90e2" />
          <Text style={styles.loadingText}>Loading profile...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!user) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>Failed to load profile</Text>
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
        
        <Text style={styles.headerTitle}>Profile</Text>
        
        <TouchableOpacity onPress={logout}>
          <Ionicons name="log-out" size={24} color="#ff4444" />
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* User Info */}
        <View style={styles.userCard}>
          <View style={styles.avatarContainer}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{user.name.charAt(0).toUpperCase()}</Text>
            </View>
          </View>
          
          <Text style={styles.userName}>{user.name}</Text>
          <Text style={styles.userEmail}>{user.email}</Text>
          
          <View style={styles.rankContainer}>
            <Text style={styles.rankText}>{getRank()}</Text>
          </View>
        </View>

        {/* Stats Grid */}
        <View style={styles.statsGrid}>
          <View style={styles.statCard}>
            <Ionicons name="trophy" size={32} color="#4a90e2" />
            <Text style={styles.statValue}>{user.elo_rating}</Text>
            <Text style={styles.statLabel}>ELO Rating</Text>
          </View>
          
          <View style={styles.statCard}>
            <Ionicons name="game-controller" size={32} color="#4a90e2" />
            <Text style={styles.statValue}>{user.games_played}</Text>
            <Text style={styles.statLabel}>Games Played</Text>
          </View>
          
          <View style={styles.statCard}>
            <Ionicons name="checkmark-circle" size={32} color="#4a90e2" />
            <Text style={styles.statValue}>{getWinRate()}%</Text>
            <Text style={styles.statLabel}>Win Rate</Text>
          </View>
          
          <View style={styles.statCard}>
            <Ionicons name="bar-chart" size={32} color="#4a90e2" />
            <Text style={styles.statValue}>{getAverageScore()}</Text>
            <Text style={styles.statLabel}>Avg Score</Text>
          </View>
        </View>

        {/* Recent Games */}
        <View style={styles.recentGamesSection}>
          <Text style={styles.sectionTitle}>Recent Games</Text>
          
          {recentGames.length === 0 ? (
            <View style={styles.noGamesContainer}>
              <Ionicons name="game-controller-outline" size={48} color="#666666" />
              <Text style={styles.noGamesText}>No games played yet</Text>
              <Text style={styles.noGamesSubtext}>Start playing to see your game history!</Text>
            </View>
          ) : (
            recentGames.map((game, index) => (
              <View key={game.id} style={styles.gameCard}>
                <View style={styles.gameHeader}>
                  <Text style={styles.gameScore}>{game.score} pts</Text>
                  <Text style={styles.gameDate}>{formatDate(game.finished_at)}</Text>
                </View>
                
                <Text style={styles.gameDetails}>
                  Room: {game.room_id} • {game.words_found?.length || 0} words found
                </Text>
                
                {game.words_found && game.words_found.length > 0 && (
                  <Text style={styles.gameWords}>
                    Words: {game.words_found.slice(0, 5).join(', ')}
                    {game.words_found.length > 5 && ` +${game.words_found.length - 5} more`}
                  </Text>
                )}
              </View>
            ))
          )}
        </View>

        {/* Action Buttons */}
        <View style={styles.actionButtons}>
          <TouchableOpacity 
            style={styles.actionButton}
            onPress={() => router.push('/leaderboard')}
          >
            <Ionicons name="podium" size={24} color="#4a90e2" />
            <Text style={styles.actionButtonText}>View Leaderboard</Text>
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={styles.actionButton}
            onPress={() => router.replace('/lobby')}
          >
            <Ionicons name="play" size={24} color="#4a90e2" />
            <Text style={styles.actionButtonText}>Play Again</Text>
          </TouchableOpacity>
        </View>

        {/* Account Info */}
        <View style={styles.accountInfo}>
          <Text style={styles.accountInfoText}>
            Member since: {formatDate(user.created_at)}
          </Text>
        </View>
      </ScrollView>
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
    fontSize: 16,
    marginTop: 12,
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
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#ffffff',
  },
  content: {
    flex: 1,
  },
  userCard: {
    alignItems: 'center',
    padding: 24,
    backgroundColor: '#333344',
    margin: 20,
    borderRadius: 16,
  },
  avatarContainer: {
    marginBottom: 16,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#4a90e2',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    color: '#ffffff',
    fontSize: 32,
    fontWeight: 'bold',
  },
  userName: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#ffffff',
    marginBottom: 4,
  },
  userEmail: {
    fontSize: 16,
    color: '#a0a0a0',
    marginBottom: 12,
  },
  rankContainer: {
    backgroundColor: '#4a90e2',
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 20,
  },
  rankText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 20,
    gap: 12,
    marginBottom: 24,
  },
  statCard: {
    flex: 1,
    minWidth: '47%',
    backgroundColor: '#333344',
    padding: 20,
    borderRadius: 12,
    alignItems: 'center',
  },
  statValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#ffffff',
    marginTop: 8,
  },
  statLabel: {
    fontSize: 12,
    color: '#a0a0a0',
    marginTop: 4,
  },
  recentGamesSection: {
    paddingHorizontal: 20,
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#ffffff',
    marginBottom: 16,
  },
  noGamesContainer: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  noGamesText: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '600',
    marginTop: 12,
  },
  noGamesSubtext: {
    color: '#a0a0a0',
    fontSize: 14,
    marginTop: 4,
  },
  gameCard: {
    backgroundColor: '#333344',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
  },
  gameHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  gameScore: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#4a90e2',
  },
  gameDate: {
    fontSize: 14,
    color: '#a0a0a0',
  },
  gameDetails: {
    fontSize: 14,
    color: '#ffffff',
    marginBottom: 4,
  },
  gameWords: {
    fontSize: 12,
    color: '#a0a0a0',
    fontStyle: 'italic',
  },
  actionButtons: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    gap: 12,
    marginBottom: 24,
  },
  actionButton: {
    flex: 1,
    backgroundColor: '#333344',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  actionButtonText: {
    color: '#4a90e2',
    fontSize: 16,
    fontWeight: '600',
  },
  accountInfo: {
    paddingHorizontal: 20,
    paddingBottom: 40,
    alignItems: 'center',
  },
  accountInfoText: {
    color: '#a0a0a0',
    fontSize: 14,
  },
});