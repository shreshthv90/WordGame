import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';

const BACKEND_URL = Constants.expoConfig?.extra?.backendUrl || process.env.EXPO_PUBLIC_BACKEND_URL;

export default function AuthScreen() {
  const [loading, setLoading] = useState(true);
  const params = useLocalSearchParams();

  useEffect(() => {
    handleAuthFlow();
  }, []);

  const handleAuthFlow = async () => {
    try {
      // Get URL fragments for session ID
      if (typeof window !== 'undefined') {
        const hash = window.location.hash;
        const sessionMatch = hash.match(/session_id=([^&]+)/);
        
        if (sessionMatch) {
          const sessionId = sessionMatch[1];
          
          // Call backend to create session
          const response = await fetch(`${BACKEND_URL}/api/auth/session`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ session_id: sessionId }),
            credentials: 'include',
          });
          
          if (response.ok) {
            const data = await response.json();
            console.log('Session created:', data);
            
            // Store user authentication state
            await AsyncStorage.setItem('isAuthenticated', 'true');
            await AsyncStorage.setItem('userId', data.user_id);
            
            // Navigate to lobby
            router.replace('/lobby');
            return;
          }
        }
      }
      
      // Check if already authenticated
      const isAuth = await AsyncStorage.getItem('isAuthenticated');
      if (isAuth === 'true') {
        router.replace('/lobby');
      } else {
        router.replace('/');
      }
    } catch (error) {
      console.error('Auth error:', error);
      router.replace('/');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <ActivityIndicator size="large" color="#4a90e2" />
        <Text style={styles.text}>Authenticating...</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1a1a2e',
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  text: {
    color: '#ffffff',
    fontSize: 18,
    marginTop: 16,
  },
});