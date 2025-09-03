import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, StatusBar, Platform, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import Constants from 'expo-constants';

const BACKEND_URL = Constants.expoConfig?.extra?.backendUrl || process.env.EXPO_PUBLIC_BACKEND_URL;

export default function WelcomeScreen() {
  const handleLogin = async () => {
    try {
      console.log('Login button clicked');
      console.log('BACKEND_URL:', BACKEND_URL);
      
      // For web, use simple navigation to auth screen first
      if (Platform.OS === 'web') {
        console.log('Web platform detected, navigating to auth screen');
        router.push('/auth');
        return;
      }
      
      // For native mobile, use WebBrowser
      const authUrl = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(BACKEND_URL + '/profile')}`;
      console.log('Auth URL:', authUrl);
      
      const result = await WebBrowser.openBrowserAsync(authUrl);
      console.log('WebBrowser result:', result);
      
      if (result.type === 'opened') {
        router.replace('/auth');
      }
    } catch (error) {
      console.error('Login error:', error);
      alert('Login failed: ' + error.message);
    }
  };

  const handleGuestPlay = () => {
    try {
      console.log('Guest play button clicked');
      router.push('/guest-setup');
    } catch (error) {
      console.error('Guest play error:', error);
      alert('Guest play failed: ' + error.message);
    }
  };

  // Use Pressable for better web compatibility
  const ButtonComponent = Platform.OS === 'web' ? Pressable : TouchableOpacity;

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#1a1a2e" />
      
      {/* Header with game logo */}
      <View style={styles.header}>
        <View style={styles.logoContainer}>
          <Ionicons name="game-controller" size={48} color="#4a90e2" />
          <Text style={styles.title}>Nikki's Word Rush</Text>
          <Text style={styles.subtitle}>Multiplayer Word Battle Arena</Text>
        </View>
      </View>

      {/* Main content */}
      <View style={styles.content}>
        <View style={styles.featuresList}>
          <View style={styles.feature}>
            <Ionicons name="people" size={24} color="#4a90e2" />
            <Text style={styles.featureText}>Multiplayer battles (2-8 players)</Text>
          </View>
          
          <View style={styles.feature}>
            <Ionicons name="timer" size={24} color="#4a90e2" />
            <Text style={styles.featureText}>Timed challenges (2-6 minutes)</Text>
          </View>
          
          <View style={styles.feature}>
            <Ionicons name="trophy" size={24} color="#4a90e2" />
            <Text style={styles.featureText}>ELO ranking system</Text>
          </View>
          
          <View style={styles.feature}>
            <Ionicons name="library" size={24} color="#4a90e2" />
            <Text style={styles.featureText}>5,600+ word dictionary</Text>
          </View>
        </View>

        {/* Action buttons */}
        <View style={styles.buttonContainer}>
          <ButtonComponent 
            style={styles.primaryButton} 
            onPress={handleLogin}
            {...(Platform.OS === 'web' && {
              onMouseEnter: () => console.log('Hover login button'),
              onMouseLeave: () => console.log('Leave login button'),
            })}
          >
            <Ionicons name="log-in" size={24} color="#ffffff" />
            <Text style={styles.primaryButtonText}>Sign In with Google</Text>
          </ButtonComponent>
          
          <ButtonComponent 
            style={styles.secondaryButton} 
            onPress={handleGuestPlay}
            {...(Platform.OS === 'web' && {
              onMouseEnter: () => console.log('Hover guest button'),
              onMouseLeave: () => console.log('Leave guest button'),
            })}
          >
            <Ionicons name="play" size={24} color="#4a90e2" />
            <Text style={styles.secondaryButtonText}>Play as Guest</Text>
          </ButtonComponent>
        </View>

        {/* Footer info */}
        <Text style={styles.footerText}>
          Join thousands of players in fast-paced word battles!
        </Text>
      </View>
    </SafeAreaView>
  );
}
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1a1a2e',
  },
  header: {
    alignItems: 'center',
    paddingVertical: 40,
    paddingHorizontal: 20,
  },
  logoContainer: {
    alignItems: 'center',
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#ffffff',
    marginTop: 16,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 16,
    color: '#a0a0a0',
    marginTop: 8,
    textAlign: 'center',
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    justifyContent: 'space-between',
  },
  featuresList: {
    marginTop: 40,
  },
  feature: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 24,
    paddingHorizontal: 16,
  },
  featureText: {
    fontSize: 16,
    color: '#ffffff',
    marginLeft: 16,
    flex: 1,
  },
  buttonContainer: {
    paddingBottom: 40,
  },
  primaryButton: {
    backgroundColor: '#4a90e2',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 12,
    marginBottom: 16,
    elevation: 3,
    shadowColor: '#4a90e2',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  primaryButtonText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#ffffff',
    marginLeft: 12,
  },
  secondaryButton: {
    backgroundColor: 'transparent',
    borderWidth: 2,
    borderColor: '#4a90e2',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 12,
  },
  secondaryButtonText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#4a90e2',
    marginLeft: 12,
  },
  footerText: {
    fontSize: 14,
    color: '#a0a0a0',
    textAlign: 'center',
    paddingBottom: 20,
    lineHeight: 20,
  },
});