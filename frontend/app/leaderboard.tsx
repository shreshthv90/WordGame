import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import Constants from 'expo-constants';

const BACKEND_URL = Constants.expoConfig?.extra?.backendUrl || process.env.EXPO_PUBLIC_BACKEND_URL;

interface LeaderboardUser {
  id: string;
  name: string;
  elo_rating: number;
  games_played: number;
  games_won: number;
}

export default function LeaderboardScreen() {
  const [users, setUsers] = useState<LeaderboardUser[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadLeaderboard();
  }, []);

  const loadLeaderboard = async () => {
    try {
      const response = await fetch(`${BACKEND_URL}/api/leaderboard`, {
        credentials: 'include',
      });
      
      if (response.ok) {
        const data = await response.json();
        setUsers(data);
      }
    } catch (error) {
      console.error('Load leaderboard error:', error);
    } finally {
      setLoading(false);
    }
  };

  const renderUserItem = ({ item, index }: { item: LeaderboardUser; index: number }) => {
    const getRankIcon = (rank: number) => {
      if (rank === 0) return '👑';
      if (rank === 1) return '🥈';
      if (rank === 2) return '🥉';
      return `#${rank + 1}`;
    };

    const winRate = item.games_played > 0 ? Math.round((item.games_won / item.games_played) * 100) : 0;

    return (
      <View style={[styles.userItem, index < 3 && styles.topUserItem]}>
        <View style={styles.rankContainer}>
          <Text style={[styles.rankText, index < 3 && styles.topRankText]}>
            {getRankIcon(index)}
          </Text>
        </View>
        
        <View style={styles.userInfo}>
          <Text style={[styles.userName, index < 3 && styles.topUserName]}>
            {item.name}
          </Text>
          <Text style={styles.userStats}>
            {item.games_played} games • {winRate}% win rate
          </Text>
        </View>
        
        <View style={styles.eloContainer}>
          <Text style={[styles.eloText, index < 3 && styles.topEloText]}>
            {item.elo_rating}
          </Text>
          <Text style={styles.eloLabel}>ELO</Text>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#ffffff" />
        </TouchableOpacity>
        
        <Text style={styles.headerTitle}>Leaderboard</Text>
        
        <TouchableOpacity onPress={loadLeaderboard}>
          <Ionicons name="refresh" size={24} color="#4a90e2" />
        </TouchableOpacity>
      </View>

      {/* Content */}
      <View style={styles.content}>
        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#4a90e2" />
            <Text style={styles.loadingText}>Loading rankings...</Text>
          </View>
        ) : users.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Ionicons name="trophy-outline" size={64} color="#666666" />
            <Text style={styles.emptyText}>No players yet</Text>
            <Text style={styles.emptySubtext}>Be the first to play and claim the top spot!</Text>
          </View>
        ) : (
          <>
            <View style={styles.legendContainer}>
              <Text style={styles.legendText}>Top players ranked by ELO rating</Text>
            </View>
            
            <FlatList
              data={users}
              keyExtractor={(item) => item.id}
              renderItem={renderUserItem}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.listContainer}
            />
          </>
        )}
      </View>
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
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#ffffff',
  },
  content: {
    flex: 1,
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
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  emptyText: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: 'bold',
    marginTop: 16,
  },
  emptySubtext: {
    color: '#a0a0a0',
    fontSize: 16,
    textAlign: 'center',
    marginTop: 8,
  },
  legendContainer: {
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  legendText: {
    color: '#a0a0a0',
    fontSize: 14,
    textAlign: 'center',
  },
  listContainer: {
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  userItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#333344',
    padding: 16,
    borderRadius: 12,
    marginBottom: 8,
  },
  topUserItem: {
    backgroundColor: '#4a4a5e',
    borderWidth: 2,
    borderColor: '#4a90e2',
  },
  rankContainer: {
    width: 50,
    alignItems: 'center',
  },
  rankText: {
    color: '#a0a0a0',
    fontSize: 16,
    fontWeight: 'bold',
  },
  topRankText: {
    color: '#4a90e2',
    fontSize: 18,
  },
  userInfo: {
    flex: 1,
    marginLeft: 16,
  },
  userName: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
  topUserName: {
    color: '#4a90e2',
    fontSize: 18,
    fontWeight: 'bold',
  },
  userStats: {
    color: '#a0a0a0',
    fontSize: 14,
    marginTop: 2,
  },
  eloContainer: {
    alignItems: 'center',
  },
  eloText: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  topEloText: {
    color: '#4a90e2',
    fontSize: 20,
  },
  eloLabel: {
    color: '#a0a0a0',
    fontSize: 12,
  },
});