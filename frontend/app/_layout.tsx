import React, { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Platform } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';

// Keep the splash screen visible while we fetch resources
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  useEffect(() => {
    // Hide splash screen after layout is ready
    const timer = setTimeout(() => {
      SplashScreen.hideAsync();
    }, 1000);

    return () => clearTimeout(timer);
  }, []);

  return (
    <>
      <StatusBar style="light" backgroundColor="#1a1a2e" />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: 'slide_from_right',
          gestureEnabled: true,
        }}
      >
        <Stack.Screen 
          name="index" 
          options={{
            title: 'Welcome'
          }}
        />
        <Stack.Screen 
          name="auth" 
          options={{
            title: 'Authentication',
            presentation: 'modal'
          }}
        />
        <Stack.Screen 
          name="guest-setup" 
          options={{
            title: 'Guest Setup'
          }}
        />
        <Stack.Screen 
          name="guest-lobby" 
          options={{
            title: 'Guest Lobby'
          }}
        />
        <Stack.Screen 
          name="lobby" 
          options={{
            title: 'Lobby'
          }}
        />
        <Stack.Screen 
          name="leaderboard" 
          options={{
            title: 'Leaderboard'
          }}
        />
        <Stack.Screen 
          name="profile" 
          options={{
            title: 'Profile'
          }}
        />
        <Stack.Screen 
          name="room/[id]" 
          options={{
            title: 'Game Room',
            presentation: 'modal'
          }}
        />
        <Stack.Screen 
          name="guest-room/[id]" 
          options={{
            title: 'Guest Game Room',
            presentation: 'modal'
          }}
        />
      </Stack>
    </>
  );
}