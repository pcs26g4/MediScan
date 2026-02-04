import React, { useState, useRef } from 'react';
import { View, Text, TouchableOpacity, Animated, StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';

interface WelcomeScreenProps {
  onFinish: () => void;
}

export default function WelcomeScreen({ onFinish }: WelcomeScreenProps) {
  const [step, setStep] = useState(0);
  const fadeAnim = useRef(new Animated.Value(1)).current;

  const onboardingData = [
    {
      title: 'Scan & Organize',
      subtitle: 'Easily scan your prescriptions and blood test reports using your camera.',
      icon: 'scan-outline',
      customIcon: true
    },
    {
      title: 'Track & Get Reminded',
      subtitle: 'Set medication reminders and track your adherence with streak tracking.',
      icon: 'notifications-outline'
    },
    {
      title: 'Instant Results',
      subtitle: 'Get immediate analysis of your prescriptions and reports based on AI technology.',
      icon: 'flash-outline'
    }
  ];

  const handleNext = () => {
    if (step < 2) {
      Animated.sequence([
        Animated.timing(fadeAnim, { toValue: 0, duration: 150, useNativeDriver: true }),
        Animated.timing(fadeAnim, { toValue: 1, duration: 150, useNativeDriver: true })
      ]).start();
      setTimeout(() => setStep(step + 1), 150);
    } else {
      onFinish();
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />

      {/* Top Header */}
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', width: '100%', marginTop: 20 }}>
        {step < 2 && (
          <TouchableOpacity onPress={onFinish} style={{ padding: 8 }}>
            <Text style={{ color: '#95A5A6', fontSize: 16 }}>Skip</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* content */}
      <Animated.View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', opacity: fadeAnim }}>
        <View style={{ marginBottom: 40, alignItems: 'center' }}>
          {/* Icon Circle */}
          <View style={{ width: 120, height: 120, justifyContent: 'center', alignItems: 'center', marginBottom: 30 }}>
            <Ionicons name={onboardingData[step].icon as any} size={80} color="#20B2AA" />
          </View>

          <Text style={{ fontSize: 24, fontWeight: 'bold', color: '#2C3E50', textAlign: 'center', marginBottom: 16 }}>
            {onboardingData[step].title}
          </Text>
          <Text style={{ fontSize: 16, color: '#7F8C8D', textAlign: 'center', lineHeight: 24, paddingHorizontal: 20 }}>
            {onboardingData[step].subtitle}
          </Text>
        </View>
      </Animated.View>

      {/* Footer */}
      <View style={{ width: '100%', alignItems: 'center', marginBottom: 20 }}>
        {/* Dots */}
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 30 }}>
          {[0, 1, 2].map((i) => (
            <View
              key={i}
              style={{
                height: 6,
                width: step === i ? 24 : 6,
                borderRadius: 3,
                backgroundColor: step === i ? '#20B2AA' : '#E0E0E0'
              }}
            />
          ))}
        </View>

        {/* Button */}
        <TouchableOpacity
          style={{
            backgroundColor: '#20B2AA',
            width: '100%',
            paddingVertical: 18,
            borderRadius: 16,
            alignItems: 'center',
            shadowColor: '#20B2AA',
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.3,
            shadowRadius: 8,
            elevation: 4
          }}
          onPress={handleNext}
        >
          <Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: 'bold' }}>
            {step === 2 ? 'Get Started' : 'Next'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24
  }
});