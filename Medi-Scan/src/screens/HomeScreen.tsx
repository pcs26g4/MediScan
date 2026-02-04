import React, { useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Colors, Spacing, FontSizes } from '../styles/theme';

import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { Alert } from 'react-native';

interface Props {
  userInfo?: { name: string; email: string };
}

export const HomeScreen: React.FC<Props> = ({ userInfo }) => {
  const [activeTab, setActiveTab] = useState('home');

  const handleScan = () => {
    Alert.alert(
      'Scan Document',
      'Choose how you want to upload',
      [
        { text: 'Camera', onPress: () => takePhoto('scan') },
        { text: 'Gallery', onPress: () => pickImage('scan') },
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  };

  const handleBloodTest = () => {
    Alert.alert(
      'Upload Blood Test',
      'Choose how you want to upload',
      [
        { text: 'Take Photo', onPress: () => takePhoto('blood_test') },
        { text: 'Choose from Gallery', onPress: () => pickImage('blood_test') },
        { text: 'Upload PDF', onPress: pickDocument },
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  };

  const takePhoto = async (type: string) => {
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission needed', 'Camera permission is required.');
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'] as any,
        quality: 1,
        allowsEditing: true,
      });

      if (!result.canceled && result.assets[0]) {
        console.log(`Captured ${type} image:`, result.assets[0].uri);
        Alert.alert('Success', `${type} image captured! Ready for upload.`);
      }
    } catch (error) {
      console.error('Camera error:', error);
      Alert.alert('Error', 'Failed to open camera');
    }
  };

  const pickImage = async (type: string) => {
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission needed', 'Gallery permission is required.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'] as any,
        quality: 1,
        allowsEditing: true,
      });

      if (!result.canceled && result.assets[0]) {
        console.log(`Selected ${type} image:`, result.assets[0].uri);
        Alert.alert('Success', `${type} image selected! Ready for upload.`);
      }
    } catch (error) {
      console.error('Gallery error:', error);
      Alert.alert('Error', 'Failed to open gallery');
    }
  };

  const pickDocument = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: 'application/pdf',
        copyToCacheDirectory: true,
      });

      if (!result.canceled && result.assets && result.assets[0]) {
        console.log('Selected PDF:', result.assets[0].uri);
        Alert.alert('Success', 'PDF selected! Ready for upload.');
      }
    } catch (error) {
      console.error('Document picker error:', error);
      Alert.alert('Error', 'Failed to open document picker');
    }
  };

  const renderContent = () => {
    if (activeTab === 'home') {
      return (
        <ScrollView style={styles.content}>
          <View style={styles.header}>
            <Text style={styles.welcomeText}>Welcome back!</Text>
            <Text style={styles.userText}>{userInfo?.name || 'User'}</Text>
          </View>

          <View style={styles.mainActions}>
            <TouchableOpacity style={styles.actionCard} onPress={handleBloodTest}>
              <MaterialIcons name="upload" size={32} color={Colors.primary} />
              <Text style={styles.actionTitle}>Blood Test</Text>
              <Text style={styles.actionSubtitle}>Upload & analyze results</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.actionCard} onPress={handleScan}>
              <MaterialIcons name="camera-alt" size={32} color={Colors.primary} />
              <Text style={styles.actionTitle}>Scan</Text>
              <Text style={styles.actionSubtitle}>Scan medical documents</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.actionCard}>
              <MaterialIcons name="timeline" size={32} color={Colors.primary} />
              <Text style={styles.actionTitle}>Tracker</Text>
              <Text style={styles.actionSubtitle}>Track health metrics</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      );
    }

    return (
      <View style={styles.content}>
        <Text style={styles.tabContent}>{activeTab.charAt(0).toUpperCase() + activeTab.slice(1)} Screen</Text>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {renderContent()}

      <View style={styles.bottomNav}>
        <TouchableOpacity
          style={[styles.navItem, activeTab === 'home' && styles.activeNavItem]}
          onPress={() => setActiveTab('home')}
        >
          <MaterialIcons
            name="home"
            size={24}
            color={activeTab === 'home' ? Colors.primary : '#666'}
          />
          <Text style={[styles.navText, activeTab === 'home' && styles.activeNavText]}>Home</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.navItem, activeTab === 'tracker' && styles.activeNavItem]}
          onPress={() => setActiveTab('tracker')}
        >
          <MaterialIcons
            name="timeline"
            size={24}
            color={activeTab === 'tracker' ? Colors.primary : '#666'}
          />
          <Text style={[styles.navText, activeTab === 'tracker' && styles.activeNavText]}>Tracker</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.navItem, activeTab === 'bloodtest' && styles.activeNavItem]}
          onPress={() => setActiveTab('bloodtest')}
        >
          <MaterialIcons
            name="local-hospital"
            size={24}
            color={activeTab === 'bloodtest' ? Colors.primary : '#666'}
          />
          <Text style={[styles.navText, activeTab === 'bloodtest' && styles.activeNavText]}>Blood Test</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.navItem, activeTab === 'profile' && styles.activeNavItem]}
          onPress={() => setActiveTab('profile')}
        >
          <MaterialIcons
            name="person"
            size={24}
            color={activeTab === 'profile' ? Colors.primary : '#666'}
          />
          <Text style={[styles.navText, activeTab === 'profile' && styles.activeNavText]}>Profile</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#20B2AA',
  },
  content: {
    flex: 1,
    padding: Spacing.lg,
  },
  header: {
    marginBottom: Spacing.xl,
    paddingTop: Spacing.xl,
  },
  welcomeText: {
    fontSize: FontSizes.xxl,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginBottom: Spacing.xs,
  },
  userText: {
    fontSize: FontSizes.lg,
    color: 'rgba(255, 255, 255, 0.9)',
  },
  mainActions: {
    gap: Spacing.lg,
  },
  actionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: Spacing.xl,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
    marginHorizontal: 4,
  },
  actionTitle: {
    fontSize: FontSizes.lg,
    fontWeight: '600',
    color: '#2C3E50',
    marginTop: Spacing.md,
    marginBottom: Spacing.xs,
  },
  actionSubtitle: {
    fontSize: FontSizes.md,
    color: '#7F8C8D',
    textAlign: 'center',
    lineHeight: 20,
  },
  tabContent: {
    fontSize: FontSizes.xl,
    textAlign: 'center',
    color: 'rgba(255, 255, 255, 0.9)',
    marginTop: 100,
    fontWeight: '500',
  },
  bottomNav: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.sm,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 8,
  },
  navItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    borderRadius: 12,
  },
  activeNavItem: {
    backgroundColor: 'rgba(32, 178, 170, 0.1)',
  },
  navText: {
    fontSize: 11,
    color: '#95A5A6',
    marginTop: 4,
    fontWeight: '500',
  },
  activeNavText: {
    color: '#20B2AA',
    fontWeight: '600',
  },
});