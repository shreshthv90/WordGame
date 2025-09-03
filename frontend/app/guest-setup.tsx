import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';

export default function GuestSetupScreen() {
  const [guestName, setGuestName] = useState('');

  const handleContinueAsGuest = async () => {
    const name = guestName.trim();
    
    if (!name) {
      Alert.alert('Name Required', 'Please enter your name to continue');
      return;
    }

    if (name.length < 2) {
      Alert.alert('Invalid Name', 'Name must be at least 2 characters');
      return;
    }

    try {
      // Store guest information locally
      await AsyncStorage.setItem('isGuest', 'true');
      await AsyncStorage.setItem('guestName', name);
      await AsyncStorage.setItem('guestId', `guest_${Date.now()}`);
      
      console.log('Guest setup complete:', name);
      
      // Navigate to lobby
      router.replace('/guest-lobby');
    } catch (error) {
      console.error('Guest setup error:', error);
      Alert.alert('Error', 'Failed to set up guest account');
    }
  };

  const handleGoBack = () => {
    router.back();
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={handleGoBack} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#ffffff" />
        </TouchableOpacity>
        
        <Text style={styles.headerTitle}>Guest Setup</Text>
        
        <View style={styles.placeholder} />
      </View>

      {/* Content */}
      <View style={styles.content}>
        <View style={styles.welcomeSection}>
          <Ionicons name="person-add" size={64} color="#4a90e2" />
          <Text style={styles.welcomeTitle}>Play as Guest</Text>
          <Text style={styles.welcomeSubtitle}>
            Enter your name to start playing instantly
          </Text>
        </View>

        <View style={styles.inputSection}>
          <Text style={styles.inputLabel}>Your Name</Text>
          <TextInput
            style={styles.nameInput}
            placeholder="Enter your name"
            placeholderTextColor="#666666"
            value={guestName}
            onChangeText={setGuestName}
            maxLength={20}
            autoCapitalize="words"
            autoCorrect={false}
            returnKeyType="done"
            onSubmitEditing={handleContinueAsGuest}
          />
          
          <Text style={styles.inputHint}>
            This name will be visible to other players
          </Text>
        </View>

        <View style={styles.featuresList}>
          <Text style={styles.featuresTitle}>As a guest you can:</Text>
          
          <View style={styles.feature}>
            <Ionicons name="checkmark-circle" size={20} color="#4a90e2" />
            <Text style={styles.featureText}>Join and create game rooms</Text>
          </View>
          
          <View style={styles.feature}>
            <Ionicons name="checkmark-circle" size={20} color="#4a90e2" />
            <Text style={styles.featureText}>Play multiplayer word battles</Text>
          </View>
          
          <View style={styles.feature}>
            <Ionicons name="checkmark-circle" size={20} color="#4a90e2" />
            <Text style={styles.featureText}>Compete with other players</Text>
          </View>
          
          <View style={styles.featureLimited}>
            <Ionicons name="close-circle" size={20} color="#ff4444" />
            <Text style={styles.featureLimitedText}>ELO ranking (sign up required)</Text>
          </View>
        </View>

        <TouchableOpacity 
          style={[styles.continueButton, !guestName.trim() && styles.continueButtonDisabled]}
          onPress={handleContinueAsGuest}
          disabled={!guestName.trim()}
        >
          <Ionicons name="play" size={24} color="#ffffff" />
          <Text style={styles.continueButtonText}>Continue as Guest</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.signUpPrompt} onPress={() => router.back()}>
          <Text style={styles.signUpText}>
            Want to save your progress? Go back and sign in
          </Text>
        </TouchableOpacity>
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
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#333344',
  },
  backButton: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#ffffff',
  },
  placeholder: {
    width: 32,
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 32,
  },
  welcomeSection: {
    alignItems: 'center',
    marginBottom: 40,
  },
  welcomeTitle: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#ffffff',
    marginTop: 16,
  },
  welcomeSubtitle: {
    fontSize: 16,
    color: '#a0a0a0',
    textAlign: 'center',
    marginTop: 8,
  },
  inputSection: {
    marginBottom: 32,
  },
  inputLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
    marginBottom: 12,
  },
  nameInput: {
    backgroundColor: '#333344',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 16,
    fontSize: 18,
    color: '#ffffff',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  inputHint: {
    fontSize: 14,
    color: '#a0a0a0',
    marginTop: 8,
  },
  featuresList: {
    marginBottom: 32,
  },
  featuresTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
    marginBottom: 16,
  },
  feature: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  featureText: {
    fontSize: 16,
    color: '#ffffff',
    marginLeft: 12,
  },
  featureLimited: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  featureLimitedText: {
    fontSize: 16,
    color: '#a0a0a0',
    marginLeft: 12,
  },
  continueButton: {
    backgroundColor: '#4a90e2',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    borderRadius: 12,
    marginBottom: 24,
    gap: 12,
  },
  continueButtonDisabled: {
    backgroundColor: '#666666',
  },
  continueButtonText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#ffffff',
  },
  signUpPrompt: {
    alignItems: 'center',
    paddingBottom: 32,
  },
  signUpText: {
    fontSize: 14,
    color: '#4a90e2',
    textAlign: 'center',
  },
});