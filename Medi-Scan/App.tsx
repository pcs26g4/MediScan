import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, ScrollView, Alert, Animated, Dimensions, Keyboard, KeyboardAvoidingView, Platform, Modal, Linking, ActivityIndicator, Image, BackHandler, SafeAreaView } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as Notifications from 'expo-notifications';
import { Audio } from 'expo-av';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AuthService, ScanService, HistoryService, MedicineService, ProfileService, BASE_URL, setAuthToken } from './src/services/api';
import { Colors } from './src/styles/theme';
import { Ionicons } from '@expo/vector-icons';
import AlarmScreen from './src/screens/AlarmScreen';
import ChatScreen from './src/screens/ChatScreen';
import WelcomeScreen from './src/screens/WelcomeScreen';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import ImageViewer from 'react-native-image-zoom-viewer';

const { width } = Dimensions.get('window');

// Global notification handler - MUST be outside the component for maximum reliability
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

// --- REUSABLE COMPONENTS ---

const SearchBar = ({ value, onChangeText, placeholder, onFilterPress }: { value: string, onChangeText: (text: string) => void, placeholder: string, onFilterPress?: () => void }) => (
  <View style={styles.searchBarContainer}>
    <Ionicons name="search" size={20} color="#95A5A6" style={styles.searchIcon} />
    <TextInput
      style={styles.searchInput}
      placeholder={placeholder}
      placeholderTextColor="#95A5A6"
      value={value}
      onChangeText={onChangeText}
    />
    {onFilterPress && (
      <TouchableOpacity onPress={onFilterPress}>
        <Ionicons name="options-outline" size={24} color="#20B2AA" />
      </TouchableOpacity>
    )}
  </View>
);

const FilterChips = ({ items, selectedItem, onSelect }: { items: string[], selectedItem: string, onSelect: (item: string) => void }) => (
  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsContainer}>
    {items.map((item, index) => {
      const isSelected = item === selectedItem;
      return (
        <TouchableOpacity
          key={index}
          style={[styles.chip, isSelected && styles.chipSelected]}
          onPress={() => onSelect(item)}
        >
          <Text style={[styles.chipText, isSelected && styles.chipTextSelected]}>{item}</Text>
        </TouchableOpacity>
      );
    })}
  </ScrollView>
);

export default function App() {
  const [currentScreen, setCurrentScreen] = useState('splash');
  const [activeTab, setActiveTab] = useState('home');
  const [scanType, setScanType] = useState<'prescription' | 'blood_test'>('prescription');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [emergencyName, setEmergencyName] = useState('');
  const [emergencyEmail, setEmergencyEmail] = useState('');
  const [showEmergencyModal, setShowEmergencyModal] = useState(false);
  const [alarmToneUri, setAlarmToneUri] = useState<string | null>(null);
  const [user, setUser] = useState<any>(null);
  const [notifications, setNotifications] = useState(0);
  const [scannedMedicines, setScannedMedicines] = useState<any[]>([]);
  const [showAddMedicine, setShowAddMedicine] = useState(false);
  const [name, setName] = useState('');
  const [frequency, setFrequency] = useState('');
  const [dosage, setDosage] = useState('');
  const [duration, setDuration] = useState('');
  const [instructions, setInstructions] = useState('');
  const [reminder, setReminder] = useState('');
  const [showTimePicker, setShowTimePicker] = useState<{ type: 'edit' | 'add', index: number } | null>(null);
  const [addCustomTimes, setAddCustomTimes] = useState<string[]>(['']);
  const [showReminderOptions, setShowReminderOptions] = useState(false);
  const [selectedReminders, setSelectedReminders] = useState<string[]>([]);
  const [showFrequencyOptions, setShowFrequencyOptions] = useState(false);
  const [selectedFrequencies, setSelectedFrequencies] = useState<string[]>([]);
  const [bloodTestValues, setBloodTestValues] = useState({ rbc: '', wbc: '', hemoglobin: '', platelets: '' });
  const [bloodTestReport, setBloodTestReport] = useState<any>(null);

  // BMI State
  const [bmiHeight, setBmiHeight] = useState('');
  const [bmiWeight, setBmiWeight] = useState('');
  const [bmiAge, setBmiAge] = useState('');
  const [bmiGender, setBmiGender] = useState<'male' | 'female'>('male');
  const [bmiResult, setBmiResult] = useState<{ value: number, category: string, color: string } | null>(null);

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('All');
  const [activeHistoryFilter, setActiveHistoryFilter] = useState('All');

  const [editingMedicine, setEditingMedicine] = useState<any>(null);
  const [reviewMedicines, setReviewMedicines] = useState<any[]>([]);
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedHour, setSelectedHour] = useState(8);
  const [selectedMinute, setSelectedMinute] = useState(0);
  const [selectedPeriod, setSelectedPeriod] = useState('AM');
  const [lastCheckDate, setLastCheckDate] = useState(new Date().toDateString());
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingMessage, setProcessingMessage] = useState('Analyzing document...');
  const [showFoodModal, setShowFoodModal] = useState(false);
  const [prescriptions, setPrescriptions] = useState<{ id: number; imageUrl: string; medicines: any[]; uploadedAt: string }[]>([]);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [currentPrescriptionImage, setCurrentPrescriptionImage] = useState<string | null>(null);
  const [medicalHistory, setMedicalHistory] = useState<any[]>([]);
  const [showRatingModal, setShowRatingModal] = useState(false);
  const [userRating, setUserRating] = useState(0);
  const [profileImage, setProfileImage] = useState<string | null>(null);
  const [showProfileDetail, setShowProfileDetail] = useState(false);
  const [showPhotoOptions, setShowPhotoOptions] = useState(false);
  const [showInvalidScanModal, setShowInvalidScanModal] = useState(false);
  const [showNameEditModal, setShowNameEditModal] = useState(false);
  const [editName, setEditName] = useState('');
  const [showAlarmSoundModal, setShowAlarmSoundModal] = useState(false);

  // Cursor state for OTP input
  const [cursorVisible, setCursorVisible] = useState(true);

  // Blinking cursor effect
  useEffect(() => {
    const interval = setInterval(() => {
      setCursorVisible(v => !v);
    }, 500);
    return () => clearInterval(interval);
  }, []);
  const [tempPrescriptionPath, setTempPrescriptionPath] = useState<string | null>(null);
  const [reviewDoctorName, setReviewDoctorName] = useState('Not Provided');
  const [reviewHospitalName, setReviewHospitalName] = useState('Not Provided');
  const [patientAge, setPatientAge] = useState('');
  const [patientName, setPatientName] = useState('');
  const [showAgeModal, setShowAgeModal] = useState(false);
  const [dismissedMediaIds, setDismissedMediaIds] = useState<number[]>([]);
  const [streakHistory, setStreakHistory] = useState<{ [date: string]: number }>({});
  const [isPersistenceReady, setIsPersistenceReady] = useState(false);
  const [calendarSelectedDate, setCalendarSelectedDate] = useState(new Date());
  const [isOtpRequested, setIsOtpRequested] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [timer, setTimer] = useState(60);
  const [selectedRecord, setSelectedRecord] = useState<any>(null);
  const [highlightedMedicineId, setHighlightedMedicineId] = useState<string | null>(null);
  const [notificationHistory, setNotificationHistory] = useState<any[]>([]);
  const [showNotificationHistory, setShowNotificationHistory] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [currentAlarmMedicine, setCurrentAlarmMedicine] = useState<any>(null);
  const [alertedMedicines, setAlertedMedicines] = useState<Set<string>>(new Set());
  const [snoozedMeds, setSnoozedMeds] = useState<{ [key: string]: number }>({});
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const scannedMedicinesRef = useRef<any[]>([]);
  const currentScreenRef = useRef<string>(currentScreen);
  const alertedMedicinesRef = useRef<Set<string>>(new Set());
  const isResettingRef = useRef(false);
  const processedNotificationsRef = useRef<Set<string>>(new Set());
  const currentAlarmMedicineRef = useRef<any>(null);

  useEffect(() => {
    scannedMedicinesRef.current = scannedMedicines;
  }, [scannedMedicines]);

  useEffect(() => {
    currentScreenRef.current = currentScreen;
  }, [currentScreen]);

  useEffect(() => {
    alertedMedicinesRef.current = alertedMedicines;
  }, [alertedMedicines]);

  useEffect(() => {
    currentAlarmMedicineRef.current = currentAlarmMedicine;
  }, [currentAlarmMedicine]);



  useEffect(() => {
    registerForPushNotificationsAsync();
  }, []);

  useEffect(() => {
    if (isOtpRequested && timer > 0) {
      timerRef.current = setInterval(() => {
        setTimer((prev) => prev - 1);
      }, 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isOtpRequested, timer]);

  const startTimer = () => {
    setTimer(60);
  };

  const checkMissedDoses = async () => {
    if (isResettingRef.current) return;
    if (!scannedMedicines.length) return;

    const now = new Date();
    const currentHour = now.getHours();
    const currentMinute = now.getMinutes();
    const currentTotalMinutes = currentHour * 60 + currentMinute;

    let missedMedicine: any = null;

    for (const med of scannedMedicines) {
      if (med.completed) continue;

      const reminderTimes = med.customReminderTimes || [];
      const startIdx = med.dosesTakenToday || 0;

      for (let i = startIdx; i < reminderTimes.length; i++) {
        const timeStr = reminderTimes[i];
        if (!timeStr) continue;
        const [time, period] = timeStr.split(' ');
        let [h, m] = time.split(':').map(Number);
        if (period === 'PM' && h < 12) h += 12;
        if (period === 'AM' && h === 12) h = 0;

        const medTotalMinutes = h * 60 + m;
        const diff = currentTotalMinutes - medTotalMinutes;
        const doseKey = `${med.id}-${h}:${m}`;

        // 1. ALARM TRIGGER (At exact time or up to 1 min late)
        if (diff >= 0 && diff < 1) {
          const isSnoozed = snoozedMeds[doseKey] && (Date.now() - snoozedMeds[doseKey] < 300000); // 5 mins
          const hasNotified = alertedMedicinesRef.current.has(`${doseKey}-alarm`);

          if (!currentAlarmMedicine && currentScreen !== 'alarm' && !isSnoozed && !hasNotified) {
            console.log(`Triggering alarm fallback for ${med.name} (Dose Key: ${doseKey})`);
            setCurrentAlarmMedicine({ ...med, doseKey });

            // Mark as alarmed to prevent 10s re-triggering if dismissed
            alertedMedicinesRef.current.add(`${doseKey}-alarm`);
            setAlertedMedicines(prev => {
              const newSet = new Set(prev);
              newSet.add(`${doseKey}-alarm`);
              return newSet;
            });
          }
        }

        // 2. EMERGENCY TRIGGER (Delayed by 5 mins)
        // If 5 minutes have passed, NOT taken, and NOT already alerted -> Email
        if (diff >= 5 && diff < 10) {
          if (!alertedMedicines.has(doseKey)) {
            if (emergencyEmail) {
              console.log(`Missed dose: ${med.name}. Notifying emergency contact...`);

              // Add to alerted set
              setAlertedMedicines(prev => {
                const newSet = new Set(prev);
                newSet.add(doseKey);
                return newSet;
              });

              AuthService.notifyEmergency({
                userName: username,
                medicineName: med.name,
                emergencyEmail: emergencyEmail
              }).then(res => {
                if (res.success) {
                  Alert.alert("Emergency Alert Sent", `We've notified ${emergencyName} that you missed your dose.`);
                }
              });
            }
          }
        }
      }
    }
  };




  const parseNumericValue = (val: string): number => {
    if (!val) return 0;
    const match = val.match(/(\d+(\.\d+)?)/);
    return match ? parseFloat(match[1]) : 0;
  };

  const parseReferenceRange = (range: string): { min: number, max: number, avg: number } | null => {
    if (!range) return null;
    const parts = range.split('-').map(p => p.trim());
    if (parts.length === 2) {
      const min = parseNumericValue(parts[0]);
      const max = parseNumericValue(parts[1]);
      return { min, max, avg: (min + max) / 2 };
    }
    if (range.includes('<')) {
      const max = parseNumericValue(range.replace('<', ''));
      return { min: 0, max, avg: max / 2 };
    }
    if (range.includes('>')) {
      const min = parseNumericValue(range.replace('>', ''));
      return { min, max: min * 2, avg: min * 1.5 };
    }
    return null;
  };

  useEffect(() => {
    // Register notification categories (Snooze/Accept)
    Notifications.setNotificationCategoryAsync('medication-reminder', [
      {
        identifier: 'accept',
        buttonTitle: 'Take Now ✅',
        options: { opensAppToForeground: true },
      },
      {
        identifier: 'snooze',
        buttonTitle: 'Snooze (5m) ⏳',
        options: { opensAppToForeground: false },
      },
    ]);

    const notificationListener = Notifications.addNotificationReceivedListener(notification => {
      const identifier = notification.request.identifier;
      if (processedNotificationsRef.current.has(identifier)) return;
      processedNotificationsRef.current.add(identifier);
      // Clean up old identifiers after 10s to keep set small
      setTimeout(() => processedNotificationsRef.current.delete(identifier), 10000);

      setNotifications(prev => prev + 1);
      const newNotif = {
        id: identifier,
        title: notification.request.content.title,
        body: notification.request.content.body,
        data: notification.request.content.data, // Store data payload for navigation
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        date: new Date().toLocaleDateString()
      };
      setNotificationHistory(prev => [newNotif, ...prev]);
    });

    const responseListener = Notifications.addNotificationResponseReceivedListener(async response => {
      if (isResettingRef.current) {
        console.log('Suppressing response during reset');
        return;
      }
      const { actionIdentifier, notification } = response;
      const medicineId = notification.request.content.data.medicineId;
      const doseKey = notification.request.content.data.doseKey;
      const originalTitle = notification.request.content.title || 'Medicine Reminder';

      if (actionIdentifier === 'snooze') {
        setCurrentAlarmMedicine(null);
        if (doseKey) {
          setSnoozedMeds(prev => ({ ...prev, [String(doseKey)]: Date.now() }));
        }

        await Notifications.scheduleNotificationAsync({
          content: {
            title: `Snoozed: ${originalTitle}`,
            body: `Last reminder for: ${notification.request.content.body || 'your dose'}`,
            data: notification.request.content.data,
            categoryIdentifier: 'medication-reminder',
            priority: 'max',
            color: '#FF0000',
            sticky: true,
            // @ts-ignore
            channelId: 'medication-alarm-max',
          } as any,
          trigger: { type: 'timeInterval', seconds: 300 } as any,
        });
        await Notifications.dismissNotificationAsync(notification.request.identifier);
      } else {
        // Clear any automatic alarm screen that might have fired in foreground
        setCurrentAlarmMedicine(null);

        // If it's a "Take Now" click or a regular tap on an alarm notification
        if (actionIdentifier === 'accept' || actionIdentifier === 'expo.modules.notifications.actions.DEFAULT') {
          setActiveTab('tracker');
          setCurrentScreen('home');
          if (medicineId) {
            setHighlightedMedicineId(medicineId.toString());
            // Clear highlight after 10 seconds
            setTimeout(() => setHighlightedMedicineId(null), 10000);
          }
        } else {
          // Normal navigation for non-alarm notifications or other actions
          setActiveTab('tracker');
          setCurrentScreen('home');
        }
        Notifications.dismissNotificationAsync(notification.request.identifier);
      }
    });

    // Handle foreground notifications for Alarm Mode (using Ref to avoid stale state)
    const foregroundSub = Notifications.addNotificationReceivedListener(notification => {
      const identifier = notification.request.identifier;
      if (processedNotificationsRef.current.has(identifier)) return;
      processedNotificationsRef.current.add(identifier);
      setTimeout(() => processedNotificationsRef.current.delete(identifier), 10000);

      if (isResettingRef.current) {
        console.log('Suppressing foreground notification during reset');
        return;
      }
      if (notification.request.content.data.isAlarm) {
        const mId = notification.request.content.data.medicineId;
        const doseKey = notification.request.content.data.doseKey;
        const foundMed = scannedMedicinesRef.current.find(m => m.id === mId) || {
          id: mId,
          name: notification.request.content.title?.replace('Medicine Reminder 💊', '').trim() || 'Medicine',
          dosage: notification.request.content.body
        };

        // Only trigger AlarmScreen if not already showing or on AlarmScreen
        if (!currentAlarmMedicine && currentScreenRef.current !== 'alarm') {
          if (doseKey) {
            const suppressionKey = `${doseKey}-alarm`;
            if (alertedMedicinesRef.current.has(suppressionKey)) {
              console.log(`Suppressing foreground alarm for ${doseKey}`);
              return;
            }
            setAlertedMedicines(prev => {
              const newSet = new Set(prev);
              newSet.add(suppressionKey);
              return newSet;
            });
          }
          console.log(`Foreground Alarm triggered for ${foundMed.name}`);
          setCurrentAlarmMedicine({ ...foundMed, doseKey, firingNotificationId: notification.request.identifier });
        }
      }
    });

    return () => {
      notificationListener.remove();
      responseListener.remove();
      foregroundSub.remove();
    };
  }, []);

  const [currentMinute, setCurrentMinute] = useState(new Date().getMinutes());



  // Persistence: Save medicines and notifications whenever they change
  useEffect(() => {
    const saveData = async () => {
      if (!isPersistenceReady || !email) return;
      try {
        const storagePromises = [
          AsyncStorage.setItem('scannedMedicines', JSON.stringify(scannedMedicines)),
          AsyncStorage.setItem('notificationHistory', JSON.stringify(notificationHistory)),
          AsyncStorage.setItem('streakHistory', JSON.stringify(streakHistory)),
          AsyncStorage.setItem('dismissedMediaIds', JSON.stringify(dismissedMediaIds)),
        ];

        if (profileImage !== null) {
          storagePromises.push(AsyncStorage.setItem('profileImage', profileImage));
        } else {
          storagePromises.push(AsyncStorage.removeItem('profileImage'));
        }

        await Promise.all(storagePromises);
      } catch (err) {
        console.error('Error saving data:', err);
      }
    };
    saveData();
  }, [scannedMedicines, notificationHistory, streakHistory, dismissedMediaIds, profileImage, email, isPersistenceReady]);

  // Audio Player Logic for Alarm
  const soundObject = useRef(new Audio.Sound()).current;
  const isAudioLoading = useRef(false);

  useEffect(() => {
    let active = true;
    const playAlarm = async () => {
      if (isAudioLoading.current) return;
      isAudioLoading.current = true;
      try {
        // Stop any existing sound first
        try {
          const status = await soundObject.getStatusAsync();
          if (status.isLoaded) {
            await soundObject.stopAsync();
            await soundObject.unloadAsync();
          }
        } catch (e) { /* ignore */ }

        if (currentAlarmMedicineRef.current && active) {
          console.log('Starting alarm sound...');
          await Audio.setAudioModeAsync({
            allowsRecordingIOS: false,
            staysActiveInBackground: true,
            playsInSilentModeIOS: true,
            shouldDuckAndroid: true,
            playThroughEarpieceAndroid: false,
          });

          const uri = alarmToneUri || 'https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3';
          try {
            await soundObject.loadAsync({ uri });
          } catch (e) {
            console.log("Failed to load tone, trying default...");
            try { await soundObject.unloadAsync(); } catch (u) { }
            await soundObject.loadAsync({ uri: 'https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3' });
          }

          // Final check: Is it still active and is the medicine still supposed to alarm?
          const finalStatus = await soundObject.getStatusAsync();
          if (active && currentAlarmMedicineRef.current && finalStatus.isLoaded) {
            await soundObject.setIsLoopingAsync(true);
            await soundObject.playAsync();
          }
        } else {
          // Stop sound (already handled at start, but double check)
          console.log('Stopping alarm sound...');
        }
      } catch (error) {
        if (active) console.error('Audio playback failed', error);
      } finally {
        isAudioLoading.current = false;
      }
    };

    playAlarm();

    return () => {
      active = false;
      // Cleanup on unmount/re-run
      soundObject.unloadAsync().catch(() => { });
    };
  }, [currentAlarmMedicine, alarmToneUri]);

  const clearNotificationHistory = async () => {
    setNotificationHistory([]);
    setNotifications(0);
    await AsyncStorage.removeItem('notificationHistory');
  };

  useEffect(() => {
    registerForPushNotificationsAsync();

    const interval = setInterval(() => {
      const now = new Date();
      const today = now.toDateString();
      setCurrentMinute(now.getMinutes()); // Force UI re-render every minute

      if (today !== lastCheckDate) {
        console.log('New day detected, resetting medicines and reminders...');

        // 0. Delayed Streak Check (Check if *yesterday/lastCheckDate* was fully completed)
        const allRequired = scannedMedicines.reduce((sum, med) => sum + (med.totalDosesDaily || 1), 0);
        const allTaken = scannedMedicines.reduce((sum, med) => sum + (med.dosesTakenToday || 0), 0);

        if (allRequired > 0) {
          const dayPercentage = Math.round((allTaken / allRequired) * 100);
          console.log(`Streak progress for ${lastCheckDate}: ${dayPercentage}%`);
          setStreakHistory(prev => {
            const newHistory = { ...prev, [lastCheckDate]: dayPercentage };
            AsyncStorage.setItem('streakHistory', JSON.stringify(newHistory));
            return newHistory;
          });
        }

        // 1. Calculate reset state (days passed, reset flags)
        // We use the current closure's scannedMedicines which is fresh due to dependency array
        const resetMeds = scannedMedicines.map(m => ({
          ...m,
          daysTaken: (m.daysTaken || 0) + 1,
          dosesTakenToday: 0,
          completed: false
        })).filter(m => m.daysTaken < (m.totalDays || 1));

        // 2. Async re-schedule reminders for the new day
        // This ensures that any reminders cancelled yesterday (because they were taken) are restored.
        (async () => {
          const fullyUpdatedMeds = await Promise.all(resetMeds.map(async (m) => {
            // scheduleMedicineReminders internally cancels old IDs and returns new object array
            const newIds = await scheduleMedicineReminders(m);
            return { ...m, notificationIds: newIds };
          }));

          setScannedMedicines(fullyUpdatedMeds);
          Alert.alert("Daily Reset", "Your medicine reminders have been refreshed for today.");
        })();

        setLastCheckDate(today);
      }

      // Also check for missed doses every minute
      checkMissedDoses();
    }, 10000); // Check every 10 seconds for more reactive UI
    return () => clearInterval(interval);
  }, [lastCheckDate, scannedMedicines, emergencyEmail, emergencyName, notifications, currentAlarmMedicine, alertedMedicines]);

  const registerForPushNotificationsAsync = async () => {
    try {
      if (Platform.OS === 'android') {
        try {
          await Notifications.setNotificationChannelAsync('default', {
            name: 'default',
            importance: Notifications.AndroidImportance.MAX,
            vibrationPattern: [0, 250, 250, 250],
            lightColor: '#FF231F7C',
          });

          await Notifications.setNotificationChannelAsync('medication-alarms-v3', {
            name: 'Medication Alarms (Urgent)',
            importance: Notifications.AndroidImportance.MAX,
            vibrationPattern: [0, 500, 500, 500, 500, 500, 500, 500],
            lightColor: '#FF0000',
            showBadge: true,
            bypassDnd: true,
            lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC
          });

          await Notifications.setNotificationChannelAsync('medication-alarm-max', {
            name: 'Alarm Mode',
            importance: Notifications.AndroidImportance.MAX,
            vibrationPattern: [0, 1000, 1000, 1000],
            lightColor: '#FF0000',
            bypassDnd: true,
            lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
          });
        } catch (e) {
          console.log('Error setting notification channels:', e);
        }
      }

      if (Platform.OS === 'web') {
        return;
      }

      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;
      if (existingStatus !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }

      if (finalStatus !== 'granted') {
        Alert.alert(
          'Notifications Blocked',
          'Medicine reminders will not work unless you enable notifications in your phone settings.',
          [{ text: 'OK' }]
        );
        return;
      }

      // Explicitly get the token with Project ID to resolve "expo notification push" errors
      // This step is crucial for Expo Go and EAS builds to initialize the push service context
      try {
        // SDK 53+ FIX: Expo Go on Android DOES NOT support push tokens anymore.
        // We must strictly skip this call if in Expo Go to avoid the red box error.
        const isExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
        if (isExpoGo && Platform.OS === 'android') {
          console.log('Skipping push token fetch in Expo Go (Android) to avoid SDK 53+ error.');
          return;
        }

        const projectId = Constants?.expoConfig?.extra?.eas?.projectId || Constants?.easConfig?.projectId;
        if (projectId) {
          const tokenData = await Notifications.getExpoPushTokenAsync({ projectId });
          console.log('Push token:', tokenData.data);
        } else {
          // Fallback if projectId not found in context, though strictly expected
          const tokenData = await Notifications.getExpoPushTokenAsync();
          console.log('Push token (no projectId):', tokenData.data);
        }
      } catch (tokenError: any) {
        // Don't alert the user for this specific error if channels are set, but log it
        console.log('Error fetching push token (safe to ignore for local notifications):', tokenError);
      }

    } catch (error) {
      console.log('Error in registerForPushNotificationsAsync:', error);
    }
  };

  useEffect(() => {
    const backAction = () => {
      // 0. Handle Alarm Screen (Prevent back button dismissal if critical, or allow snooze)
      if (currentAlarmMedicine) {
        // Optional: Force user to interaction, or treat back as snooze
        // For now, let's treat back as ignore/close to avoid locking user
        setCurrentAlarmMedicine(null);
        return true;
      }
      // 1. Handle Previews and Modals first
      if (previewImage) {
        setPreviewImage(null);
        setSelectedRecord(null);
        return true;
      }
      if (showEditModal) {
        setShowEditModal(false);
        setEditingMedicine(null);
        return true;
      }
      if (showAddMedicine) {
        setShowAddMedicine(false);
        setAddCustomTimes(['']);
        return true;
      }
      if (showProfileDetail) {
        setShowProfileDetail(false);
        return true;
      }
      if (showRatingModal) {
        setShowRatingModal(false);
        return true;
      }
      if (showPhotoOptions) {
        setShowPhotoOptions(false);
        return true;
      }
      if (showFoodModal) {
        setShowFoodModal(false);
        return true;
      }

      // 2. Handle Screen Transitions
      if (currentScreen === 'scan') {
        setCurrentScreen('home');
        return true;
      }
      if (currentScreen === 'review') {
        // For review screen, we should probably warn them or just go back to scan
        setCurrentScreen('scan');
        return true;
      }
      if (currentScreen === 'history') {
        setCurrentScreen('home');
        return true;
      }
      if (currentScreen === 'chat') {
        setCurrentScreen('home');
        return true;
      }

      // 3. Handle Tab transitions in Home
      if (currentScreen === 'home') {
        if (activeTab !== 'home') {
          setActiveTab('home');
          return true;
        }
      }

      // Default: exit app
      return false;
    };

    const backHandler = BackHandler.addEventListener(
      'hardwareBackPress',
      backAction
    );

    return () => backHandler.remove();
  }, [currentScreen, activeTab, previewImage, showEditModal, showAddMedicine, showProfileDetail, showRatingModal, showPhotoOptions, showFoodModal]);

  const scheduleMedicineReminders = async (medicine: any) => {
    const medicationName = medicine.name;
    const medicationTimes = medicine.customReminderTimes || [];

    // Cancel existing notifications for this medicine
    if (medicine.notificationIds) {
      const idsToCancel = medicine.notificationIds.map((n: any) => typeof n === 'object' ? n.id : n);
      for (const id of idsToCancel) {
        try {
          await Notifications.cancelScheduledNotificationAsync(id);
        } catch (err) {
          console.log('Error cancelling notification:', err);
        }
      }
    }

    const newNotifications = [];

    for (let i = 0; i < medicationTimes.length; i++) {
      const timeStr = medicationTimes[i];
      if (!timeStr) continue;

      try {
        let hour = 0, minute = 0;
        if (timeStr.includes(' ')) {
          const [time, period] = timeStr.split(' ');
          let [h, m] = time.split(':').map(Number);
          if (period === 'PM' && h < 12) h += 12;
          if (period === 'AM' && h === 12) h = 0;
          hour = h;
          minute = m;
        } else {
          [hour, minute] = timeStr.split(':').map(Number);
        }

        // Calculate seconds from now
        const now = new Date();
        const scheduledTime = new Date();
        scheduledTime.setHours(hour, minute, 0, 0);

        // If time has already passed today, schedule for tomorrow
        if (scheduledTime.getTime() <= now.getTime()) {
          scheduledTime.setDate(scheduledTime.getDate() + 1);
        }

        const diffInSeconds = Math.floor((scheduledTime.getTime() - now.getTime()) / 1000);

        // Use timeInterval trigger to avoid immediate firing issues on Android
        // We set repeats: true and seconds: 24 * 60 * 60 (daily) 
        // BUT timeInterval with repeats must be > 60s, which is fine since it's daily.
        // HOWEVER: The first trigger for timeInterval happens after `seconds`. 
        // So we need to set the initial delay correctly.
        // Actually, Expo's `timeInterval` with `repeats: true` repeats every X seconds. 
        // It doesn't allow an "initial delay" + "repeat interval". 
        // So purely calculating diff and setting repeats:true (daily) WON'T work if diff != 86400.
        //
        // CORRECT APPROACH FOR ANDROID RELIABILITY via User Request:
        // "Calculate the difference in seconds between now and the scheduled time. Use type: 'timeInterval' ... If passed, schedule for tomorrow"
        // The user likely wants a one-off trigger for the *next* occurrence, or understands the limitation.
        // If we use `timeInterval`, it waits for X seconds then fires.
        // To make it repeat daily, we would need to re-schedule after it fires, OR use `Calendar` (but user said avoid Calendar).
        // Let's stick to the user's specific request: "Use type: 'timeInterval'". 
        // Since `repeats: true` with `timeInterval` just repeats that specific interval, 
        // we will set `repeats: false` (implied or explicit) for the *next* specific dose.
        // The app seems to have a daily reset logic (`useEffect` with `lastCheckDate`) calling `scheduleMedicineReminders` again, 
        // or we rely on the app being opened or background fetch to reschedule. 
        // GIVEN the user's specific constrained request, I will implement exactly what is asked:
        // 1. Calculate diff. 2. Schedule with timeInterval.

        const trigger = {
          type: 'timeInterval',
          seconds: diffInSeconds,
          repeats: false, // One-time trigger for the specific target time
          channelId: 'medication-alarm-max',
        };

        const id = await Notifications.scheduleNotificationAsync({
          content: {
            title: medicationName,
            body: `Time for your dose: ${medicationName} (${medicine.dosage || 'Take now'})`,
            data: { medicineId: medicine.id, isAlarm: true, time: timeStr, doseKey: `${medicine.id}-${hour}:${minute}` },
            categoryIdentifier: 'medication-reminder',
            sound: true,
            priority: Notifications.AndroidNotificationPriority.MAX,
            vibrate: [0, 250, 250, 250],
            // @ts-ignore
            channelId: 'medication-alarm-max',
          } as any,
          trigger: trigger as any,
        });

        newNotifications.push({ time: timeStr, id });
        console.log(`Scheduled via timeInterval ${medicationName} in ${diffInSeconds}s (${hour}:${minute}) ID:${id}`);
      } catch (err: any) {
        console.log('Error scheduling notification:', err);
        Alert.alert("Reminder Error", `Failed to schedule ${medicationName}: ${err.message}`);
      }
    }

    return newNotifications;
  };



  const pickAlarmTone = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: 'audio/*',
        copyToCacheDirectory: true
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const uri = result.assets[0].uri;
        console.log('Selected alarm tone:', uri);
        setAlarmToneUri(uri);
        await AsyncStorage.setItem('customAlarmTone', uri);
        Alert.alert("Success", "Alarm tone updated! It will play when your medicine reminder triggers.");
      }
    } catch (err) {
      console.error("Error picking audio:", err);
      Alert.alert("Error", "Failed to select audio file.");
    }
  };

  const handlePickProfileImage = () => {
    setShowPhotoOptions(true);
  };

  const pickFromCamera = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Camera permission is required.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.5,
    });
    if (!result.canceled && result.assets[0].uri) {
      const uri = result.assets[0].uri;
      setProfileImage(uri);
      await AsyncStorage.setItem('profileImage', uri);
      setShowPhotoOptions(false);

      // Sync to backend if logged in
      if (email) {
        try {
          const resp = await ProfileService.uploadProfileImage(email, uri);
          if (resp.success) {
            const fullUrl = resp.profile_image_url.startsWith('http') ? resp.profile_image_url : `${BASE_URL}${resp.profile_image_url}`;
            setProfileImage(fullUrl);
            await AsyncStorage.setItem('profileImage', fullUrl);

            // Sync with user state and userData in AsyncStorage
            if (user) {
              const updatedUser = { ...user, profile_image_url: resp.profile_image_url };
              setUser(updatedUser);
              await AsyncStorage.setItem('userData', JSON.stringify(updatedUser));
            }
          }
        } catch (e) {
          console.error('Failed to sync profile image:', e);
        }
      }
    }
  };

  const pickFromGallery = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Gallery permission is required.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.5,
    });
    if (!result.canceled && result.assets[0].uri) {
      const uri = result.assets[0].uri;
      setProfileImage(uri);
      await AsyncStorage.setItem('profileImage', uri);
      setShowPhotoOptions(false);

      // Sync to backend if logged in
      if (email) {
        try {
          const resp = await ProfileService.uploadProfileImage(email, uri);
          if (resp.success) {
            const fullUrl = resp.profile_image_url.startsWith('http') ? resp.profile_image_url : `${BASE_URL}${resp.profile_image_url}`;
            setProfileImage(fullUrl);
            await AsyncStorage.setItem('profileImage', fullUrl);

            // Sync with user state and userData in AsyncStorage
            if (user) {
              const updatedUser = { ...user, profile_image_url: resp.profile_image_url };
              setUser(updatedUser);
              await AsyncStorage.setItem('userData', JSON.stringify(updatedUser));
            }
          }
        } catch (e) {
          console.error('Failed to sync profile image:', e);
        }
      }
    }
  };

  const deleteProfileImage = async () => {
    setProfileImage(null);
    await AsyncStorage.removeItem('profileImage');
    setShowPhotoOptions(false);

    // Sync to backend
    if (email) {
      AuthService.updateUser(email, { profile_image_url: null }).then(updated => {
        if (updated) {
          setUser(updated);
          AsyncStorage.setItem('userData', JSON.stringify(updated));
        }
      }).catch(e => console.error(e));
    }
  };

  const confirmDeleteProfileImage = () => {
    Alert.alert('Delete Photo', 'Are you sure you want to remove your profile picture?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: deleteProfileImage,
      },
    ]);
  };



  // Helper to parse duration string like "5 days", "1 week" into number of days
  const parseDurationToDays = (durStr: string): number => {
    const dur = (durStr || '').toLowerCase();
    let totalD = 1;
    const dayMatch = dur.match(/(\d+)\s*day/);
    const weekMatch = dur.match(/(\d+)\s*week/);
    const monthMatch = dur.match(/(\d+)\s*month/);

    if (dayMatch) totalD = parseInt(dayMatch[1]);
    else if (weekMatch) totalD = parseInt(weekMatch[1]) * 7;
    else if (monthMatch) totalD = parseInt(monthMatch[1]) * 30;
    else if (dur.includes('week')) totalD = 7;
    else if (dur.includes('month')) totalD = 30;
    return totalD;
  };

  // Helper to parse frequency string like "1+0+1" into number of doses per day
  const parseFrequencyToDoses = (freqStr: string): number => {
    const freq = (freqStr || '').toLowerCase();
    let totalDoses = 1;
    const patternMatch = freq.match(/(\d+)[-+\s/]+(\d+)(?:[-+\s/]+(\d+))?(?:[-+\s/]+(\d+))?/);

    if (patternMatch) {
      totalDoses = patternMatch.slice(1).filter(Boolean).reduce((sum: number, val: string) => sum + parseInt(val), 0);
    } else if (freq.includes('4') || freq.includes('four')) totalDoses = 4;
    else if (freq.includes('3') || freq.includes('three') || freq.includes('thrice')) totalDoses = 3;
    else if (freq.includes('2') || freq.includes('two') || freq.includes('twice')) totalDoses = 2;
    else if (freq.includes('1') || freq.includes('once')) totalDoses = 1;
    else {
      const numMatch = freq.match(/(\d+)/);
      if (numMatch) totalDoses = parseInt(numMatch[1]);
    }
    return totalDoses;
  };

  const getReminderTimesFromFrequency = (freqStr: string): string[] => {
    const freq = (freqStr || '').toLowerCase();
    const patternMatch = freq.match(/(\d+)[-+\s/]+(\d+)(?:[-+\s/]+(\d+))?(?:[-+\s/]+(\d+))?/);

    if (patternMatch) {
      const doses = patternMatch.slice(1).filter(Boolean).map(Number);
      const slots = ['09:00 AM', '01:00 PM', '09:00 PM', '11:00 PM'];
      const times: string[] = [];
      doses.forEach((count, index) => {
        for (let i = 0; i < count; i++) {
          times.push(slots[index] || '09:00 AM');
        }
      });
      return times;
    }

    // Fallback for non-pattern strings
    const totalDoses = parseFrequencyToDoses(freqStr);
    if (totalDoses === 1) return ['09:00 AM'];
    if (totalDoses === 2) return ['09:00 AM', '09:00 PM'];
    if (totalDoses === 3) return ['09:00 AM', '01:00 PM', '09:00 PM'];
    if (totalDoses === 4) return ['09:00 AM', '01:00 PM', '06:00 PM', '10:00 PM'];
    return Array.from({ length: totalDoses }, () => '09:00 AM');
  };

  const fetchHistory = async (emailToFetch: string, dismissedIds?: number[], retryCount = 0) => {
    if (!emailToFetch || emailToFetch.trim() === '') {
      console.log('Skipping history fetch: empty email');
      setMedicalHistory([]);
      setScannedMedicines([]);
      setFetchError(null);
      return;
    }

    try {
      if (retryCount === 0) setFetchError(null); // Clear previous errors on first attempt

      const history = await HistoryService.getMedicalHistory(emailToFetch);
      if (history) {
        setMedicalHistory(history);

        const now = new Date();
        now.setHours(0, 0, 0, 0);

        const currentDismissedIds = dismissedIds || dismissedMediaIds;

        const allMedicines = history
          .filter((h: any) => (h.file_type === 'prescription' || h.file_type === 'manual') && h.medicines && !h.is_dismissed)
          .flatMap((h: any) => {
            const medCreatedAt = new Date(h.created_at || h.uploaded_at);
            medCreatedAt.setHours(0, 0, 0, 0);

            return (h.medicines || []).map((m: any) => {
              const totalDays = m.total_days || parseDurationToDays(m.duration) || 1;
              const diff = Math.floor((now.getTime() - medCreatedAt.getTime()) / (1000 * 60 * 60 * 24));

              if (diff >= totalDays) return null;

              let customReminderTimes = [];
              try {
                customReminderTimes = typeof m.reminder_times === 'string' ? JSON.parse(m.reminder_times) : (m.reminder_times || []);
              } catch (e) {
                console.error('Failed to parse reminder times:', e);
                customReminderTimes = [];
              }

              // Fallback: If no custom times from DB, generate defaults based on frequency
              if (!customReminderTimes || customReminderTimes.length === 0) {
                customReminderTimes = getReminderTimesFromFrequency(m.frequency);
              }

              return {
                id: m.id || (Date.now() + Math.random()).toString(),
                server_id: m.id,
                media_id: h.media_id,
                name: m.name,
                dosage: m.dosage,
                frequency: m.frequency,
                duration: m.duration,
                description: m.description,
                instructions: m.instructions || '',
                customReminderTimes: customReminderTimes,
                totalDosesDaily: customReminderTimes.length || parseFrequencyToDoses(m.frequency) || 1,
                dosesTakenToday: m.doses_taken_today || 0,
                daysTaken: diff,
                totalDays: totalDays,
                completed: m.is_active === false,
                prescriptionImageUrl: h.file_path ? (h.file_path.startsWith('/') ? `${BASE_URL}${h.file_path}` : h.file_path) : null,
                doctor_name: h.doctor_name || 'Not Provided',
                hospital_name: h.hospital_name || 'Not Provided',
                patient_name: h.patient_name || username,
                patient_age: h.patient_age
              };
            });
          })
          .filter(Boolean);

        setScannedMedicines(allMedicines);

        const latestBloodTest = history.find((h: any) => h.file_type === 'blood_test' && h.blood_test_report);
        if (latestBloodTest) {
          const report = { ...latestBloodTest.blood_test_report, file_url: latestBloodTest.file_path, pages: latestBloodTest.pages };
          setBloodTestReport(report);

          if (report.cbc_results) {
            const getVal = (key: string) => {
              const item = report.cbc_results.find((r: any) => r.test && r.test.toLowerCase().includes(key.toLowerCase()));
              return item ? item.value : '';
            };
            setBloodTestValues({
              rbc: getVal('rbc') || getVal('red blood') || '',
              wbc: getVal('wbc') || getVal('white blood') || '',
              hemoglobin: getVal('hemoglobin') || '',
              platelets: getVal('platelet') || ''
            });
          }
        }
        setFetchError(null); // Success!
      }
    } catch (e: any) {
      console.log(`History fetch attempt ${retryCount + 1} failed:`, e.message);

      const maxRetries = 2;
      if (retryCount < maxRetries) {
        console.log(`Retrying fetch in ${1000 * (retryCount + 1)}ms...`);
        setTimeout(() => fetchHistory(emailToFetch, dismissedIds, retryCount + 1), 1000 * (retryCount + 1));
      } else {
        setFetchError('Connectivity Issue: Unable to sync your medical history. Please check your internet connection or server status.');
        // Still log for technical reference but avoid blocking the entire UI with an Alert
        if (Platform.OS === 'web') {
          console.error("Connection Error", e);
        }
      }
    }
  };

  const toggleMedicineCompletion = (id: number) => {
    setScannedMedicines(medicines => {
      const medIndex = medicines.findIndex(m => m.id === id);
      if (medIndex === -1) return medicines;

      const targetMed = medicines[medIndex];
      // If already ticked, ignore
      if (targetMed.completed) return medicines;

      const newTaken = (targetMed.dosesTakenToday || 0) + 1;
      const totalDoses = targetMed.totalDosesDaily || 1;

      // Logic to cancel the specific reminder for this dose
      // We assume the doses are taken in order of time.
      if (targetMed.notificationIds && Array.isArray(targetMed.notificationIds)) {
        // Find the notification object corresponding to this dose index (0-based)
        // newTaken is now 1 (for 1st dose). So we want index 0.
        // If newTaken is 2 (2nd dose), we want index 1.
        const notificationIndex = newTaken - 1;

        // Ensure we handle both old string[] format and new object[] format
        const notifEntry = targetMed.notificationIds[notificationIndex];
        const idToCancel = typeof notifEntry === 'object' ? notifEntry.id : notifEntry;

        if (idToCancel && notificationIndex < targetMed.notificationIds.length) {
          console.log(`Skipping cancellation for dose ${newTaken} (ID: ${idToCancel}) to preserve recurring schedule`);
          // Notifications.cancelScheduledNotificationAsync(idToCancel).catch(e => console.log('Cancel error', e));
        }
      }

      // If there are more doses for today, we don't mark as fully completed yet,
      // or we leave it checked if that was the last one.

      // FIX: Removed the 10s timeout that was auto-resetting the checkmark.
      // Instead, we trust the dosesTakenToday count.

      // Update immediately
      const isFinished = newTaken >= totalDoses;
      const updatedMedicines = medicines.map(m =>
        m.id === id ? { ...m, completed: isFinished, dosesTakenToday: Math.min(newTaken, totalDoses) } : m
      );

      // Sync to backend if it's a server-synced medicine
      if (targetMed.server_id) {
        MedicineService.takeMedicine(targetMed.server_id, new Date().toDateString())
          .catch(e => console.error('Failed to sync taken dose:', e));
      }

      // Check for 100% completion for Daily Challenge
      const allDosesRequired = updatedMedicines.reduce((sum, med) => sum + (med.totalDosesDaily || 1), 0);
      const allDosesTaken = updatedMedicines.reduce((sum, med) => sum + (med.dosesTakenToday || 0), 0);

      // Streak is now updated only at the end of the day (delayed check)
      // if (allDosesTaken === allDosesRequired && allDosesRequired > 0) { ... }

      return updatedMedicines;
    });
  };

  const handleLoginSuccess = async (userData: any) => {
    setUser(userData);
    setUsername(userData.name);
    setEmail(userData.email);
    setEmergencyName(userData.emergency_contact_name || '');
    setEmergencyEmail(userData.emergency_contact_email || '');
    await AsyncStorage.setItem('userData', JSON.stringify(userData));

    // Restore profile image from backend if it exists
    if (userData.profile_image_url) {
      const url = userData.profile_image_url;
      const fullUrl = url.startsWith('http') ? url : (url.startsWith('/') ? `${BASE_URL}${url}` : `${BASE_URL}/${url}`);
      setProfileImage(fullUrl);
      await AsyncStorage.setItem('profileImage', fullUrl);
    }

    await fetchHistory(userData.email);
    setIsPersistenceReady(true);
    setCurrentScreen('home');
    setActiveTab('home');
    setIsOtpRequested(false);
  };

  const undoMedicineCompletion = (id: number) => {
    setScannedMedicines(medicines => {
      const medIndex = medicines.findIndex(m => m.id === id);
      if (medIndex === -1) return medicines;

      const targetMed = medicines[medIndex];
      // If nothing taken, nothing to undo
      if ((targetMed.dosesTakenToday || 0) <= 0) return medicines;

      const newTaken = (targetMed.dosesTakenToday || 0) - 1;
      // Just decrement and unmark completed
      const updatedMedicines = medicines.map(m =>
        m.id === id ? { ...m, completed: false, dosesTakenToday: Math.max(0, newTaken) } : m
      );

      return updatedMedicines;
    });
  };

  const startEditing = (medicine: any) => {
    const totalD = medicine.totalDosesDaily || 1;
    const existingTimes = medicine.customReminderTimes || [];
    const customReminderTimes = [...existingTimes];

    // Ensure we have slots for all daily doses, initialize empty if missing
    for (let i = 0; i < totalD; i++) {
      if (!customReminderTimes[i]) {
        customReminderTimes[i] = ''; // Force user to set time
      }
    }

    setEditingMedicine({ ...medicine, customReminderTimes });
    setShowEditModal(true);
  };

  const saveEdit = async () => {
    if (editingMedicine) {
      const updatedMed = {
        ...editingMedicine,
        totalDosesDaily: editingMedicine.customReminderTimes?.length || 1,
      };

      // Call backend if it's a server-synced medicine
      if (updatedMed.server_id) {
        MedicineService.updateMedicine(updatedMed.server_id, {
          name: updatedMed.name,
          dosage: updatedMed.dosage,
          frequency: updatedMed.frequency,
          instructions: updatedMed.instructions,
          reminder_times: JSON.stringify(updatedMed.customReminderTimes),
          total_days: updatedMed.totalDays
        }).catch(e => console.error('Failed to sync updated medicine:', e));
      }

      // Schedule new reminders and get IDs
      const newNotificationIds = await scheduleMedicineReminders(updatedMed);
      updatedMed.notificationIds = newNotificationIds;

      setScannedMedicines(prev =>
        prev.map(med => med.id === editingMedicine.id ? updatedMed : med)
      );
      setReviewMedicines(prev =>
        prev.map(med => med.id === editingMedicine.id ? updatedMed : med)
      );
      setShowEditModal(false);
      setEditingMedicine(null);
      Alert.alert("Saved", `${updatedMed.name} details updated`);
    }
  };

  const dismissPrescription = async (mediaId: number) => {
    if (mediaId == null) {
      console.warn('Attempted to dismiss prescription with null/undefined mediaId');
      return;
    }
    Alert.alert(
      "Dismiss Prescription",
      "Are you sure you want to remove this prescription card from your tracker? It will still be available in your Records.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Dismiss",
          onPress: async () => {
            try {
              if (typeof mediaId === 'string' || typeof mediaId === 'number') {
                await HistoryService.dismissPrescription(mediaId.toString());
              }
              // Filter out medicines with this media_id from active tracker
              setScannedMedicines(prev => prev.filter(m => m.media_id !== mediaId));
            } catch (error) {
              console.error('Failed to dismiss on backend:', error);
              // Fallback to local only if backend fails
              setScannedMedicines(prev => prev.filter(m => m.media_id !== mediaId));
            }
          }
        }
      ]
    );
  };

  const clearAllReminders = async () => {
    Alert.alert(
      "Reset All Reminders",
      "This will cancel ALL scheduled notifications and re-schedule them for your current medicines. Use this if you are getting ghost notifications.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Reset",
          style: "destructive",
          onPress: async () => {
            try {
              setIsProcessing(true);
              setProcessingMessage('Resetting reminders...');
              isResettingRef.current = true;

              // Silence active alarm
              setCurrentAlarmMedicine(null);

              await Notifications.cancelAllScheduledNotificationsAsync();
              console.log('All notifications cancelled.');

              const now = new Date();
              const currentTotalMinutes = now.getHours() * 60 + now.getMinutes();

              // Re-schedule for active meds
              for (const med of scannedMedicines) {
                if (!med.completed) {
                  // Mark past doses as alerted TODAY so they don't trigger fallback alarm
                  const reminderTimes = med.customReminderTimes || [];
                  for (const timeStr of reminderTimes) {
                    if (!timeStr) continue;
                    let h = 0, m = 0;
                    if (timeStr.includes(' ')) {
                      const [time, period] = timeStr.split(' ');
                      let [h_val, m_val] = time.split(':').map(Number);
                      if (period === 'PM' && h_val < 12) h_val += 12;
                      if (period === 'AM' && h_val === 12) h_val = 0;
                      h = h_val; m = m_val;
                    } else {
                      [h, m] = timeStr.split(':').map(Number);
                    }

                    if (h * 60 + m <= currentTotalMinutes) {
                      const suppressionKey = `${med.id}-${h}:${m}-alarm`;
                      alertedMedicinesRef.current.add(suppressionKey); // Update ref immediately
                      setAlertedMedicines(prev => {
                        const newSet = new Set(prev);
                        newSet.add(suppressionKey);
                        return newSet;
                      });
                    }
                  }
                  await scheduleMedicineReminders(med);
                }
              }
              Alert.alert('Success', 'All notifications have been reset and synced.');
            } catch (error: any) {
              Alert.alert('Error', 'Failed to reset reminders: ' + error.message);
            } finally {
              setIsProcessing(false);
              // Hold the reset flag for 3 more seconds to catch delayed system notifications
              setTimeout(() => {
                isResettingRef.current = false;
              }, 3000);
            }
          }
        }
      ]
    );
  };

  const deleteMedicine = (id: number) => {
    Alert.alert(
      "Delete Medicine",
      "Are you sure you want to delete this medicine? This will also stop all reminders for it.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              // Find the medicine in both lists to check if it's on server
              const medInTracker = scannedMedicines.find(m => m.id === id);
              const medInReview = reviewMedicines.find(m => m.id === id);
              const medicine = medInTracker || medInReview;

              // Cancel notifications if they exist
              if (medicine && medicine.notificationIds && Array.isArray(medicine.notificationIds)) {
                for (const notifId of medicine.notificationIds) {
                  try {
                    await Notifications.cancelScheduledNotificationAsync(notifId);
                  } catch (err) {
                    console.log('Error cancelling notification during delete:', err);
                  }
                }
              }

              // Only call backend if it has a server_id
              if (medicine && medicine.server_id) {
                await MedicineService.deleteMedicine(medicine.server_id);
              }

              // Always update local state
              setScannedMedicines(prev => prev.filter(m => m.id !== id));
              setReviewMedicines(prev => prev.filter(m => m.id !== id));
            } catch (error) {
              console.error('Failed to delete medicine:', error);
              // Fallback: still delete locally if server delete fails
              setScannedMedicines(prev => prev.filter(m => m.id !== id));
              setReviewMedicines(prev => prev.filter(m => m.id !== id));
            }
          }
        }
      ]
    );
  };

  const uploadBloodTestFile = async (uri: string, name?: string, mimeType?: string) => {
    console.log('Starting blood test upload, setting isProcessing true');
    setProcessingMessage('Analyzing blood test report...');
    setIsProcessing(true);
    isBackgroundProcessing.current = false;
    try {


      const response = await ScanService.uploadBloodTest(uri, user?.id, name, mimeType);
      console.log('Blood Test Response:', JSON.stringify(response, null, 2));

      if (response.success && response.data && response.data.cbc_results && response.data.cbc_results.length > 0) {
        setBloodTestReport({ ...response.data, file_url: response.file_url, pages: response.pages });

        const results = response.data.cbc_results;
        const getVal = (key: string) => {
          const item = results.find((r: any) => r.test && r.test.toLowerCase().includes(key.toLowerCase()));
          return item ? item.value : '';
        };

        const newValues = {
          rbc: getVal('rbc') || getVal('red blood') || '',
          wbc: getVal('wbc') || getVal('white blood') || '',
          hemoglobin: getVal('hemoglobin') || '',
          platelets: getVal('platelet') || ''
        };
        console.log('Extracted Values:', newValues);
        setBloodTestValues(newValues);

        if (isBackgroundProcessing.current) {
          Notifications.scheduleNotificationAsync({
            content: {
              title: 'Analysis Complete',
              body: 'Your blood test report is ready.',
              data: { screen: 'bloodtest' }
            },
            trigger: null
          });
        } else {
          Alert.alert('Success', 'Blood test report analyzed successfully!', [
            {
              text: 'View Results',
              onPress: () => {
                setCurrentScreen('home');
                setActiveTab('bloodtest');
              }
            }
          ]);
        }

        // Refresh history to include new report
        if (email) fetchHistory(email);
      } else {
        console.log('Response success false or no data');
        if (isBackgroundProcessing.current) {
          Notifications.scheduleNotificationAsync({
            content: {
              title: 'Analysis Failed',
              body: 'Could not detect any results in the document.',
            },
            trigger: null
          });
        } else {
          Alert.alert('Scan Result', 'Could not detect any blood test results in the document. Please ensure the image is clear.');
        }
      }
    } catch (error: any) {
      console.error('Blood test upload error:', error);
      const errorMessage = error.response?.data?.detail || error.message || 'Failed to analyze report. Please try again.';

      if (isBackgroundProcessing.current) {
        Notifications.scheduleNotificationAsync({
          content: {
            title: 'Analysis Failed',
            body: errorMessage,
          },
          trigger: null
        });
      } else {
        Alert.alert('Invalid Scan', errorMessage);
      }
    } finally {
      console.log('Blood test analysis finished, setting isProcessing false');
      setIsProcessing(false);
    }
  };


  const getCompletionPercentage = () => {
    if (scannedMedicines.length === 0) return 0;

    let totalDosesRequired = 0;
    let totalDosesTaken = 0;

    scannedMedicines.forEach(med => {
      const daily = med.totalDosesDaily || 1;
      const taken = med.dosesTakenToday || 0;
      totalDosesRequired += daily;
      // Cap taken doses per medicine for percentage calculation
      totalDosesTaken += Math.min(taken, daily);
    });

    if (totalDosesRequired === 0) return 0;
    const percentage = Math.round((totalDosesTaken / totalDosesRequired) * 100);
    return Math.min(percentage, 100);
  };

  const getProgressStyles = (percentage: number) => {
    if (percentage <= 20) return { color: '#F44336', emoji: '😔', label: 'Just starting' };
    if (percentage <= 40) return { color: '#E67E22', emoji: '☹️', label: 'Getting there' };
    if (percentage <= 60) return { color: '#F1C40F', emoji: '😐', label: 'Halfway done' };
    if (percentage <= 80) return { color: '#2ECC71', emoji: '🙂', label: 'Almost perfect' };
    return { color: '#27AE60', emoji: '😄', label: 'Perfect day!' };
  };

  const usernameRef = useRef<TextInput>(null);
  const mobileRef = useRef<TextInput>(null);
  const emailRef = useRef<TextInput>(null);
  const nameRef = useRef<TextInput>(null);
  const freqRef = useRef<TextInput>(null);
  const dosageRef = useRef<TextInput>(null);
  const durationRef = useRef<TextInput>(null);
  const instructionsRef = useRef<TextInput>(null);
  const reminderRef = useRef<TextInput>(null);
  const isBackgroundProcessing = useRef(false);

  useEffect(() => {
    const subscription = Notifications.addNotificationResponseReceivedListener(response => {
      const data = response.notification.request.content.data;
      if (data) {
        if (data.screen === 'bloodtest') {
          setCurrentScreen('home');
          setActiveTab('bloodtest');
        } else if (data.screen === 'tracker') {
          setCurrentScreen('home');
          setActiveTab('tracker');
        } else if (data.action === 'review_prescription') {
          // Ensure we are in a state where the modal can show
          // We might need to go to home first to ensure modals can overlay correctly
          setCurrentScreen('home');
          setShowAgeModal(true);
        }
      }
    });
    return () => subscription.remove();
  }, []);

  const [fadeAnim] = useState(new Animated.Value(0));
  const [scaleAnim] = useState(new Animated.Value(0.5));
  const [slideAnim] = useState(new Animated.Value(-100));
  const [pulseAnim] = useState(new Animated.Value(1));

  useEffect(() => {
    if (currentScreen === 'splash') {
      Animated.sequence([
        Animated.parallel([
          Animated.timing(fadeAnim, { toValue: 1, duration: 1000, useNativeDriver: true }),
          Animated.spring(scaleAnim, { toValue: 1, tension: 50, friction: 3, useNativeDriver: true }),
        ]),
        Animated.timing(slideAnim, { toValue: 0, duration: 800, useNativeDriver: true }),
      ]).start();

      const checkAuth = async () => {
        try {
          const storedUser = await AsyncStorage.getItem('userData');
          const storedProfileImage = await AsyncStorage.getItem('profileImage');
          if (storedProfileImage) setProfileImage(storedProfileImage);
          const storedAlarmTone = await AsyncStorage.getItem('customAlarmTone');
          if (storedAlarmTone) setAlarmToneUri(storedAlarmTone);

          const storedDismissed = await AsyncStorage.getItem('dismissedMediaIds');
          let actualDismissed: number[] = [];
          if (storedDismissed) {
            const parsed = JSON.parse(storedDismissed);
            if (Array.isArray(parsed)) {
              // Clean up any null/undefined values that might have been stored accidentally
              actualDismissed = parsed.filter(id => id !== null && id !== undefined);
              setDismissedMediaIds(actualDismissed);
            }
          }

          const storedStreak = await AsyncStorage.getItem('streakHistory');
          if (storedStreak) {
            setStreakHistory(JSON.parse(storedStreak));
          }

          if (storedUser) {
            const parsedUser = JSON.parse(storedUser);
            setUser(parsedUser);
            setUsername(parsedUser.name || '');
            setEmail(parsedUser.email || '');
            setEmergencyName(parsedUser.emergency_contact_name || '');
            setEmergencyEmail(parsedUser.emergency_contact_email || '');

            if (parsedUser.profile_image_url) {
              const url = parsedUser.profile_image_url;
              const fullUrl = url.startsWith('http') ? url : (url.startsWith('/') ? `${BASE_URL}${url}` : `${BASE_URL}/${url}`);
              setProfileImage(fullUrl);
            }

            // Re-fetch user details and history
            Promise.all([
              AuthService.login(parsedUser.email).then(freshUser => {
                setUser(freshUser);
                setUsername(freshUser.name || '');
                setEmail(freshUser.email || '');
                setEmergencyName(freshUser.emergency_contact_name || '');
                setEmergencyEmail(freshUser.emergency_contact_email || '');
                AsyncStorage.setItem('userData', JSON.stringify(freshUser));

                if (freshUser.profile_image_url) {
                  const url = freshUser.profile_image_url;
                  const fullUrl = url.startsWith('http') ? url : (url.startsWith('/') ? `${BASE_URL}${url}` : `${BASE_URL}/${url}`);
                  setProfileImage(fullUrl);
                  AsyncStorage.setItem('profileImage', fullUrl);
                } else {
                  setProfileImage('');
                  AsyncStorage.removeItem('profileImage');
                }
              }),
              fetchHistory(parsedUser.email, actualDismissed)
            ]).catch(e => console.log('Silent refresh/fetch failed', e))
              .finally(() => setIsPersistenceReady(true));

            setCurrentScreen('home');
          } else {
            setIsPersistenceReady(true); // No user, but persistence is ready (to save new data)
            setIsOtpRequested(false);
            setOtpCode('');
            setEmail('');
            setCurrentScreen('welcome');
          }
        } catch (e) {
          console.error("Auth check error:", e);
          setIsOtpRequested(false);
          setOtpCode('');
          setEmail('');
          setCurrentScreen('welcome');
        }
      };

      const splashTimeout = setTimeout(checkAuth, 2500);
      return () => clearTimeout(splashTimeout);
    }
    if (currentScreen === 'home') {
      const pulseAnimation = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, { toValue: 1.2, duration: 1000, useNativeDriver: true }),
          Animated.timing(pulseAnim, { toValue: 1, duration: 1000, useNativeDriver: true }),
        ])
      );
      pulseAnimation.start();
      return () => pulseAnimation.stop();
    }
  }, [currentScreen]);



  const handleShareApp = () => Alert.alert('Share App', 'Share MediScan with your friends!');

  const SplashScreen = () => (
    <View style={styles.splashContainer}>
      <StatusBar style="light" />
      <Animated.View style={[styles.splashContent, { opacity: fadeAnim, transform: [{ scale: scaleAnim }] }]}>
        <View style={styles.logoContainer}>
          <Ionicons name="medical" size={80} color="#FFFFFF" style={{ marginBottom: 20 }} />
          <Text style={styles.splashTitle}>MediScan</Text>
          <Text style={styles.splashSubtitle}>Health</Text>
        </View>
      </Animated.View>
      <Animated.View style={[styles.splashBottom, { transform: [{ translateY: slideAnim }] }]}>
        <Text style={styles.splashTagline}>Your medical records, simplified</Text>
        <View style={styles.loadingDots}>
          <Text style={styles.dot}>●</Text>
          <Text style={styles.dot}>●</Text>
          <Text style={styles.dot}>●</Text>
        </View>
      </Animated.View>
    </View>
  );

  const handleFinishOnboarding = () => {
    setIsOtpRequested(false);
    setOtpCode('');
    setEmail('');
    setCurrentScreen('login');
  };

  const formatReminderTime = (input: string): string | null => {
    try {
      // Normalize input
      let clean = input.toLowerCase().replace(/\./g, '').trim();

      // Match "HH:MM AM/PM" or "HH AM" patterns
      const match = clean.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/);
      if (!match) return null;

      let [_, hStr, mStr, period] = match;
      let h = parseInt(hStr, 10);
      let m = mStr ? parseInt(mStr, 10) : 0;

      // Handle AM/PM
      if (period) {
        if (period === 'pm' && h < 12) h += 12; // 1 PM -> 13
        if (period === 'am' && h === 12) h = 0; // 12 AM -> 0
      } else {
        // If no period, assume 24h checks could be needed, but usually we just prefer AM/PM explicit
        // For "8:00", we might assume AM if < 12? Or just 24h format?
        // Let's assume standard AM/PM format usually coming from backend.
        // If > 24, invalid.
      }

      if (h > 23 || m > 59) return null;

      // Convert back to 12-hour format for display: "09:00 AM"
      const displayPeriod = h >= 12 ? 'PM' : 'AM';
      let displayH = h % 12;
      if (displayH === 0) displayH = 12;

      const hh = displayH.toString().padStart(2, '0');
      const mm = m.toString().padStart(2, '0');

      return `${hh}:${mm} ${displayPeriod}`;
    } catch (e) {
      return null;
    }
  };

  const handlePick = async (source: 'camera' | 'gallery' | 'file', customMode?: 'prescription' | 'blood_test') => {
    isBackgroundProcessing.current = false;
    const currentMode = customMode || scanType;
    try {
      let result: any;
      if (source === 'camera') {
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert('Permission needed', 'Camera permission is required.');
          return;
        }
        result = await ImagePicker.launchCameraAsync({
          mediaTypes: ImagePicker.MediaTypeOptions.Images,
          allowsEditing: true,
          quality: 0.8,
        });
      } else if (source === 'gallery') {
        const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (status !== 'granted') {
          Alert.alert('Permission needed', 'Gallery permission is required.');
          return;
        }
        result = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ImagePicker.MediaTypeOptions.Images,
          allowsEditing: true,
          quality: 0.8,
        });
      } else {
        result = await DocumentPicker.getDocumentAsync({
          type: 'application/pdf',
          copyToCacheDirectory: true,
        });
      }

      if (!result.canceled && (result.assets?.[0]?.uri || result.uri)) {
        const uri = result.assets?.[0]?.uri || result.uri;
        const name = result.assets?.[0]?.name || result.assets?.[0]?.fileName || 'upload';
        const mimeType = result.assets?.[0]?.mimeType;

        if (currentMode === 'blood_test') {
          await uploadBloodTestFile(uri, name, mimeType);
        } else {
          console.log('Starting prescription scan, setting isProcessing true');
          setProcessingMessage('Analyzing prescription...');
          setIsProcessing(true);
          try {
            const response = await ScanService.analyzePrescription(uri);

            if (response.success && response.data && response.data.length > 0) {
              // Keep the URI as preview for now (the UI uses it)
              setCurrentPrescriptionImage(uri);
              setTempPrescriptionPath(response.temp_file_path);
              setReviewDoctorName(response.doctor_name);
              setReviewHospitalName(response.hospital_name);

              // Pre-fill patient details if available from the scan
              // If not available, we leave them blank (or default) and the modal will ask
              setPatientName(response.patient_name || '');
              setPatientAge(response.patient_age ? String(response.patient_age) : '');

              const newMedicines = response.data.map((med: any) => {
                const totalDoses = parseFrequencyToDoses(med.frequency);
                const totalD = parseDurationToDays(med.duration);

                let customReminderTimes: string[] = [];

                // 1. Check for specific X-X-X patterns in frequency first
                if (med.frequency) {
                  const freq = med.frequency.trim();
                  if (freq.includes('1-0-1')) customReminderTimes = ['09:00 AM', '09:00 PM'];
                  else if (freq.includes('1-1-1')) customReminderTimes = ['09:00 AM', '01:00 PM', '09:00 PM'];
                  else if (freq.includes('0-1-0')) customReminderTimes = ['01:00 PM'];
                  else if (freq.includes('1-0-0')) customReminderTimes = ['09:00 AM'];
                  else if (freq.includes('0-0-1')) customReminderTimes = ['09:00 PM'];
                  else if (freq.includes('0-1-1')) customReminderTimes = ['01:00 PM', '09:00 PM'];
                  else if (freq.includes('1-1-0')) customReminderTimes = ['09:00 AM', '01:00 PM'];
                }

                // 2. If no pattern found, try to use 'time' field from backend
                if (customReminderTimes.length === 0 && med.time && med.time.trim() !== '') {
                  const t = med.time.toLowerCase();
                  if (t.includes('morning') && t.includes('night')) customReminderTimes = ['09:00 AM', '09:00 PM'];
                  else if (t.includes('morning')) customReminderTimes = ['09:00 AM'];
                  else if (t.includes('night') || t.includes('bed')) customReminderTimes = ['09:00 PM'];
                  else if (t.includes('afternoon') || t.includes('lunch')) customReminderTimes = ['01:00 PM'];
                  else if (t.match(/\d/)) {
                    const formatted = formatReminderTime(t);
                    if (formatted) customReminderTimes = [formatted];
                  }
                }

                // Fallback to frequency-based defaults if no specific time was parsed
                if (customReminderTimes.length === 0) {
                  customReminderTimes = getReminderTimesFromFrequency(med.frequency);
                }

                return {
                  id: Date.now() + Math.random(),
                  name: med.name,
                  dosage: med.dosage || '',
                  frequency: med.frequency || '',
                  duration: med.duration || '',
                  description: med.description || '', // Map description
                  instructions: med.instructions || '',
                  prescriptionImageUrl: uri,
                  customReminderTimes,
                  completed: false,
                  dosesTakenToday: 0,
                  totalDosesDaily: totalDoses,
                  daysTaken: 0,
                  totalDays: totalD,
                  lastUpdateDate: new Date().toDateString()
                };
              });

              setReviewMedicines(newMedicines);

              if (isBackgroundProcessing.current) {
                Notifications.scheduleNotificationAsync({
                  content: {
                    title: 'Prescription Analyzed',
                    body: 'Tap to review extracted medicines.',
                    data: { action: 'review_prescription' }
                  },
                  trigger: null
                });
              } else {
                setShowAgeModal(true);
              }
            } else {
              if (isBackgroundProcessing.current) {
                Notifications.scheduleNotificationAsync({
                  content: { title: 'Analysis Failed', body: 'No medicines could be identified.' },
                  trigger: null
                });
              } else {
                Alert.alert('Scan Result', 'No medicines could be identified in the prescription. Please ensure the photo is clear and contains medicine names.');
              }
            }
          } catch (error: any) {
            if (isBackgroundProcessing.current) {
              Notifications.scheduleNotificationAsync({
                content: { title: 'Analysis Error', body: 'Failed to analyze prescription.' },
                trigger: null
              });
            } else {
              Alert.alert('Error', `Failed to analyze prescription: ${error.message || 'Unknown error'}`);
            }
          } finally {
            console.log('Prescription analysis finished, setting isProcessing false');
            setIsProcessing(false);
          }
        }
      }
    } catch (error: any) {
      setIsProcessing(false);
      if (!isBackgroundProcessing.current) {
        Alert.alert('Error', `An error occurred: ${error.message}`);
      }
    }
  };








  const handlePickAlarmTone = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: 'audio/*',
        copyToCacheDirectory: true
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const uri = result.assets[0].uri;
        setAlarmToneUri(uri);
        await AsyncStorage.setItem('customAlarmTone', uri);
        Alert.alert("Success", "Custom alarm tone selected!");
        setShowAlarmSoundModal(false);
      }
    } catch (err) {
      Alert.alert("Error", "Failed to select audio file.");
    }
  };

  const handleResetAlarmTone = async () => {
    try {
      setAlarmToneUri(null);
      await AsyncStorage.removeItem('customAlarmTone');
      Alert.alert("Success", "Alarm tone reset to default.");
      setShowAlarmSoundModal(false);
    } catch (err) {
      // ignore
    }
  };

  const ScanScreen = () => {


    return (
      <View style={styles.container}>
        <StatusBar style="light" />
        <View style={styles.scanHeader}>
          <View style={{ width: 40 }} />
          <Text style={[styles.title, { marginBottom: 0, flex: 1, textAlign: 'center' }]}>
            {scanType === 'blood_test' ? 'Upload Blood Test' : 'Scan Prescription'}
          </Text>
          <View style={{ width: 40 }} />
        </View>
        <View style={styles.scanOptions}>
          <View style={{ flexDirection: 'column', alignItems: 'center', gap: 20, width: '100%' }}>
            {[
              { icon: 'camera', text: 'Camera', type: 'camera' },
              { icon: 'images', text: 'Gallery', type: 'gallery' },
              { icon: 'document-text', text: 'Files', type: 'file' }
            ].map((s, i) => (
              <TouchableOpacity key={i} style={styles.scanOption} onPress={() => handlePick(s.type as any)}>
                <View style={styles.scanIconContainer}>
                  <Ionicons name={s.icon as any} size={30} color="#20B2AA" />
                </View>
                <Text style={styles.scanOptionText}>{s.text}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <TouchableOpacity
          style={styles.backButtonBottom}
          onPress={() => setCurrentScreen('home')}
        >
          <Text style={styles.backButtonBottomText}>Back to Home</Text>
        </TouchableOpacity>
      </View>
    );
  };

  const ReviewResultsScreen = () => {
    return (
      <View style={styles.homeContainer}>
        <StatusBar style="light" />
        <View style={styles.header}>
          <View>
            <Text style={styles.headerTitle}>Review Results</Text>
            <Text style={styles.headerSubtitle}>Medicines saved to your tracker</Text>
          </View>
        </View>

        <ScrollView style={styles.content} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 160 }}>
          {reviewMedicines.length > 0 && (
            <View style={[styles.prescriptionCard, { marginBottom: 20, padding: 15, paddingBottom: 5 }]}>
              <Text style={[styles.infoLabel, { color: '#20B2AA', fontSize: 12, marginBottom: 12 }]}>EXTRACTED DETAILS</Text>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <View style={{ flex: 1, marginRight: 10 }}>
                  <Text style={styles.infoLabel}>DOCTOR</Text>
                  <Text style={styles.infoValue}>{reviewDoctorName || 'Not Provided'}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.infoLabel}>HOSPITAL / CLINIC</Text>
                  <Text style={styles.infoValue}>{reviewHospitalName || 'Not Provided'}</Text>
                </View>
              </View>
            </View>
          )}

          <View style={[styles.prescriptionCard, { marginBottom: 20, padding: 15 }]}>
            <Text style={[styles.infoLabel, { color: '#20B2AA', fontSize: 12, marginBottom: 12 }]}>PATIENT DETAILS</Text>
            <View style={{ gap: 12 }}>
              <View>
                <Text style={styles.detailInfoLabel}>Patient Name</Text>
                <TextInput
                  style={styles.formInput}
                  value={patientName}
                  onChangeText={setPatientName}
                  placeholder="Enter patient name"
                />
              </View>
              <View>
                <Text style={styles.detailInfoLabel}>Patient Age</Text>
                <TextInput
                  style={styles.formInput}
                  value={patientAge}
                  onChangeText={(text) => setPatientAge(text.replace(/[^0-9]/g, ''))}
                  placeholder="Enter age"
                  keyboardType="number-pad"
                  maxLength={3}
                />
              </View>
            </View>
          </View>
          <View style={styles.medicineList}>
            {reviewMedicines.map((medicine) => (
              <View key={medicine.id} style={styles.medicineCard}>
                <View style={styles.medicineHeader}>
                  <Text style={styles.medicineName}>{medicine.name}</Text>
                  <View style={{ flexDirection: 'row' }}>
                    <TouchableOpacity
                      style={styles.editIconContainer}
                      onPress={() => startEditing(medicine)}
                    >
                      <Ionicons name="create-outline" size={18} color="#20B2AA" />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.editIconContainer, { marginLeft: 10 }]}
                      onPress={() => deleteMedicine(medicine.id)}
                    >
                      <Ionicons name="trash-outline" size={18} color="#FF4444" />
                    </TouchableOpacity>
                  </View>
                </View>
                {medicine.description && (
                  <View style={{ marginBottom: 8, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: '#f0f0f0' }}>
                    <Text style={{ fontSize: 13, color: '#34495E', fontStyle: 'italic', lineHeight: 18 }}>
                      "{medicine.description}"
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
                      <Ionicons name="logo-android" size={10} color="#95A5A6" style={{ marginRight: 4 }} />
                      <Text style={{ fontSize: 10, color: '#95A5A6' }}>
                        AI generated description
                      </Text>
                    </View>
                  </View>
                )}

                {['frequency', 'dosage', 'instructions'].map(field => (
                  medicine[field] ? (
                    <Text key={field} style={styles.medicineDetail}>
                      {field.charAt(0).toUpperCase() + field.slice(1)}: {medicine[field]}
                    </Text>
                  ) : null
                ))}



                <View style={{ marginTop: 10 }}>
                  <Text style={[styles.medicineDetail, { fontWeight: '600', color: '#2C3E50' }]}>Reminders:</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                    {(medicine.customReminderTimes || ['']).map((t: string, idx: number) => (
                      <TouchableOpacity
                        key={idx}
                        onPress={() => startEditing(medicine)}
                        style={{ backgroundColor: 'rgba(32, 178, 170, 0.1)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 }}
                      >
                        <Text style={{ color: '#20B2AA', fontSize: 12, fontWeight: '600' }}>{t || 'Set Time'}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              </View>
            ))}
          </View>

          <View style={{ flexDirection: 'row', gap: 15, marginTop: 30, marginBottom: 50, paddingHorizontal: 20 }}>
            <TouchableOpacity
              style={{
                flex: 1,
                height: 56,
                justifyContent: 'center',
                alignItems: 'center',
                backgroundColor: '#FFFFFF',
                borderRadius: 16,
                borderWidth: 1.5,
                borderColor: '#FF6B6B',
                flexDirection: 'row',
                gap: 8
              }}
              onPress={async () => {
                try {
                  if (tempPrescriptionPath) {
                    await ScanService.discardPrescription(tempPrescriptionPath);
                  }
                  setReviewMedicines([]);
                  setTempPrescriptionPath(null);
                  setCurrentScreen('home');
                } catch (error) {
                  console.error('Discard error:', error);
                  setReviewMedicines([]);
                  setTempPrescriptionPath(null);
                  setCurrentScreen('home');
                }
              }}
            >
              <Ionicons name="trash-outline" size={20} color="#FF6B6B" />
              <Text style={{ color: '#FF6B6B', fontSize: 16, fontWeight: '700' }}>Discard</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={{
                flex: 1,
                height: 56,
                justifyContent: 'center',
                alignItems: 'center',
                backgroundColor: '#FFFFFF',
                borderRadius: 16,
                borderWidth: 1.5,
                borderColor: '#20B2AA',
                flexDirection: 'row',
                gap: 8,
                shadowColor: '#20B2AA',
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 0.1,
                shadowRadius: 8,
                elevation: 2
              }}
              onPress={async () => {
                if (!user?.id || !tempPrescriptionPath) {
                  Alert.alert('Error', 'Missing user session or file path');
                  return;
                }

                setIsProcessing(true);
                setProcessingMessage('Saving to records...');
                try {
                  const confirmResp = await ScanService.confirmPrescription({
                    userId: user.id.toString(),
                    tempFilePath: tempPrescriptionPath,
                    doctorName: reviewDoctorName,
                    hospitalName: reviewHospitalName,
                    patientName: patientName || user.name,
                    patientAge: patientAge ? parseInt(patientAge) : undefined,
                    medicines: reviewMedicines
                  });

                  if (confirmResp.success) {
                    const finalMedicines = await Promise.all(reviewMedicines.map(async (m) => {
                      const notificationIds = await scheduleMedicineReminders(m);
                      return {
                        ...m,
                        notificationIds,
                        server_id: confirmResp.media_id,
                        media_id: confirmResp.media_id,
                        prescriptionImageUrl: confirmResp.file_url ? (confirmResp.file_url.startsWith('/') ? `${BASE_URL}${confirmResp.file_url}` : `${BASE_URL}/${confirmResp.file_url}`) : null,
                        doctor_name: reviewDoctorName,
                        hospital_name: reviewHospitalName,
                        patient_name: patientName || user?.name || username,
                        patient_age: patientAge,
                        lastUpdateDate: new Date().toISOString()
                      };
                    }));

                    setScannedMedicines(prev => [...prev, ...finalMedicines]);
                    setReviewMedicines([]);
                    setTempPrescriptionPath(null);
                    setCurrentScreen('home');
                    setActiveTab('tracker');

                    if (email) fetchHistory(email);

                    Alert.alert('Success', 'Prescription added to your tracker!');
                  }
                } catch (error: any) {
                  Alert.alert('Error', 'Failed to save: ' + (error.message || 'Unknown error'));
                } finally {
                  setIsProcessing(false);
                }
              }}
            >
              <Text style={{ color: '#20B2AA', fontSize: 16, fontWeight: '700' }}>Confirm & Add</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>

      </View >
    );
  };

  const LoginScreen = () => {
    const renderOtpBoxes = () => {
      const boxes = [];
      for (let i = 0; i < 6; i++) {
        const isActive = i === otpCode.length;
        boxes.push(
          <View key={i} style={styles.otpBox}>
            <Text style={styles.otpBoxText}>{otpCode[i] || ''}</Text>
            {isActive && cursorVisible && isOtpRequested && (
              <View style={{
                position: 'absolute',
                width: 2,
                height: 24,
                backgroundColor: '#20B2AA',
                alignSelf: 'center'
              }} />
            )}
          </View>
        );
      }
      return boxes;
    };

    if (isOtpRequested) {
      return (
        <View style={[styles.container, { backgroundColor: '#FFFFFF' }]}>
          <StatusBar style="dark" />
          <View style={styles.otpHeader}>
            <TouchableOpacity onPress={() => { setIsOtpRequested(false); setOtpCode(''); }} style={styles.otpBackButton}>
              <Ionicons name="chevron-back" size={28} color="#2C3E50" />
            </TouchableOpacity>
          </View>

          <View style={styles.otpContent}>
            <Text style={styles.otpTitle}>We just sent an Email</Text>
            <View style={styles.otpSubTitleRow}>
              <Text style={styles.otpSubtitle}>Enter the security code we sent to</Text>
              <View style={styles.otpPhoneRow}>
                <Text style={styles.otpPhoneText}>{email}</Text>
                <TouchableOpacity onPress={() => { setIsOtpRequested(false); setOtpCode(''); }}>
                  <Ionicons name="pencil" size={16} color="#20B2AA" style={{ marginLeft: 8 }} />
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.otpBoxesContainer}>
              {renderOtpBoxes()}
              <TextInput
                style={styles.hiddenInput}
                value={otpCode}
                onChangeText={setOtpCode}
                keyboardType="number-pad"
                maxLength={6}
                autoFocus
              />
            </View>

            <TouchableOpacity
              style={[styles.verifyButton, otpCode.length < 6 && { opacity: 0.7 }]}
              disabled={otpCode.length < 6 || isProcessing}
              onPress={async () => {
                try {
                  setIsProcessing(true);
                  setProcessingMessage('Verifying...');
                  const response = await AuthService.verifyOtp(email, otpCode, username);
                  if (response.success) {
                    if (response.access_token) {
                      await setAuthToken(response.access_token);
                    }
                    await handleLoginSuccess(response.user);
                  }
                } catch (error: any) {
                  Alert.alert('Verification Failed', error.response?.data?.detail || 'Invalid or expired OTP');
                } finally {
                  setIsProcessing(false);
                }
              }}
            >
              <Text style={styles.verifyButtonText}>Verify</Text>
            </TouchableOpacity>

            <View style={styles.resendContainer}>
              <Text style={styles.resendLabel}>Didn't receive code?</Text>
              {timer > 0 ? (
                <Text style={styles.resendTimer}>Resend - 00:{timer.toString().padStart(2, '0')}</Text>
              ) : (
                <TouchableOpacity onPress={async () => {
                  try {
                    setIsProcessing(true);
                    setProcessingMessage('Resending OTP...');
                    await AuthService.requestOtp(email, username);
                    setOtpCode('');
                    startTimer();
                  } catch (error: any) {
                    Alert.alert('Error', error.response?.data?.detail || 'Failed to resend OTP');
                  } finally {
                    setIsProcessing(false);
                  }
                }}>
                  <Text style={[styles.resendLink, { color: '#20B2AA', fontWeight: 'bold' }]}>Resend Now</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      );
    }

    return (
      <View style={styles.container}>
        <StatusBar style="light" />
        <View style={styles.loginHeader}>
          <Text style={styles.title}>Welcome</Text>
          <Text style={styles.subtitle}>Sign in to continue</Text>
        </View>
        <View style={styles.inputContainer}>
          <TextInput ref={usernameRef} style={styles.input} placeholder="Username" value={username} onChangeText={setUsername} placeholderTextColor="#20B2AA" returnKeyType="next" blurOnSubmit={false} onSubmitEditing={() => emailRef.current?.focus()} />
          <TextInput ref={emailRef} style={styles.input} placeholder="Email Address" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" placeholderTextColor="#20B2AA" returnKeyType="done" onSubmitEditing={() => Keyboard.dismiss()} />
        </View>
        <TouchableOpacity
          style={styles.advancedButton}
          onPress={async () => {
            if (!username.trim()) { Alert.alert('Error', 'Please enter your name'); return; }
            if (!email.trim() || !email.includes('@')) { Alert.alert('Error', 'Please enter a valid email address'); return; }

            try {
              setIsProcessing(true);
              setProcessingMessage('Sending OTP...');
              await AuthService.requestOtp(email, username);
              setOtpCode('');
              setIsOtpRequested(true);
              startTimer();
            } catch (error: any) {
              const errMsg = error.response?.data?.detail || 'Failed to send OTP';
              Alert.alert('Login Blocked', errMsg === "Forbidden" ? "The name entered does not match our records for this email." : errMsg);
            } finally {
              setIsProcessing(false);
            }
          }}
        >
          <Text style={styles.buttonText}>Get OTP</Text>
          <Text style={styles.buttonArrow}>→</Text>
        </TouchableOpacity>
      </View>
    );
  };

  const calculateStreak = () => {
    let streak = 0;
    const today = new Date();
    let checkDate = new Date(today);
    checkDate.setDate(checkDate.getDate() - 1); // Start counting from yesterday

    while (true) {
      const dateStr = checkDate.toDateString();
      if (streakHistory[dateStr] >= 100) {
        streak++;
        checkDate.setDate(checkDate.getDate() - 1);
      } else {
        break;
      }
    }
    return streak;
  };

  const renderBMICalculatorScreen = () => {
    const calculateBMI = () => {
      const h = parseFloat(bmiHeight);
      const w = parseFloat(bmiWeight);
      const a = parseFloat(bmiAge);

      if (!h || !w || !a || h <= 0 || w <= 0 || a <= 0) {
        Alert.alert("Invalid Input", "Please enter valid positive numbers for age, height (cm) and weight (kg).");
        return;
      }
      const heightInMeters = h / 100;
      const bmi = w / (heightInMeters * heightInMeters);
      let category = '';
      let color = '';

      if (bmi < 18.5) {
        category = 'Underweight';
        color = '#3498DB'; // Blue
      } else if (bmi >= 18.5 && bmi < 25) {
        category = 'Normal Weight';
        color = '#27AE60'; // Green
      } else if (bmi >= 25 && bmi < 30) {
        category = 'Overweight';
        color = '#F39C12'; // Orange
      } else {
        category = 'Obese';
        color = '#E74C3C'; // Red
      }
      setBmiResult({ value: parseFloat(bmi.toFixed(1)), category, color });
      Keyboard.dismiss();
    };

    return (
      <ScrollView style={{ flex: 1, backgroundColor: '#F4F6F6' }} contentContainerStyle={{ padding: 20, paddingBottom: 160 }}>
        <Text style={{ fontSize: 24, fontWeight: 'bold', color: '#2C3E50', marginBottom: 24, textAlign: 'center' }}>BMI Calculator</Text>

        <View style={{ backgroundColor: '#FFFFFF', padding: 20, borderRadius: 20, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 3, marginBottom: 24 }}>

          {/* Gender Selection */}
          <View style={{ marginBottom: 20 }}>
            <Text style={styles.inputLabel}>Gender</Text>
            <View style={{ flexDirection: 'row', gap: 15 }}>
              <TouchableOpacity
                style={[
                  { flex: 1, paddingVertical: 12, borderRadius: 12, borderWidth: 1, alignItems: 'center' },
                  bmiGender === 'male'
                    ? { backgroundColor: '#E8F6F3', borderColor: '#20B2AA' }
                    : { backgroundColor: '#F8F9F9', borderColor: '#EAEDED' }
                ]}
                onPress={() => setBmiGender('male')}
              >
                <Ionicons name="male" size={24} color={bmiGender === 'male' ? '#20B2AA' : '#95A5A6'} />
                <Text style={{ marginTop: 4, fontWeight: '600', color: bmiGender === 'male' ? '#20B2AA' : '#95A5A6' }}>Male</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  { flex: 1, paddingVertical: 12, borderRadius: 12, borderWidth: 1, alignItems: 'center' },
                  bmiGender === 'female'
                    ? { backgroundColor: '#E8F6F3', borderColor: '#20B2AA' }
                    : { backgroundColor: '#F8F9F9', borderColor: '#EAEDED' }
                ]}
                onPress={() => setBmiGender('female')}
              >
                <Ionicons name="female" size={24} color={bmiGender === 'female' ? '#20B2AA' : '#95A5A6'} />
                <Text style={{ marginTop: 4, fontWeight: '600', color: bmiGender === 'female' ? '#20B2AA' : '#95A5A6' }}>Female</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Age and Weight/Height Row? Maybe just list them vertically or 2 cols */}
          <View style={{ marginBottom: 20 }}>
            <Text style={styles.inputLabel}>Age (years)</Text>
            <TextInput
              style={[styles.formInput, { backgroundColor: '#F8F9F9', borderWidth: 1, borderColor: '#EAEDED' }]}
              value={bmiAge}
              onChangeText={setBmiAge}
              placeholder="e.g. 25"
              keyboardType="numeric"
              maxLength={3}
            />
          </View>

          <View style={{ marginBottom: 20 }}>
            <Text style={styles.inputLabel}>Height (cm)</Text>
            <TextInput
              style={[styles.formInput, { backgroundColor: '#F8F9F9', borderWidth: 1, borderColor: '#EAEDED' }]}
              value={bmiHeight}
              onChangeText={setBmiHeight}
              placeholder="e.g. 175"
              keyboardType="numeric"
              maxLength={3}
            />
          </View>

          <View style={{ marginBottom: 24 }}>
            <Text style={styles.inputLabel}>Weight (kg)</Text>
            <TextInput
              style={[styles.formInput, { backgroundColor: '#F8F9F9', borderWidth: 1, borderColor: '#EAEDED' }]}
              value={bmiWeight}
              onChangeText={setBmiWeight}
              placeholder="e.g. 70"
              keyboardType="numeric"
              maxLength={3}
            />
          </View>

          <TouchableOpacity
            style={[styles.verifyButton, { flexDirection: 'row', justifyContent: 'center', gap: 10 }]}
            onPress={calculateBMI}
          >
            <Ionicons name="calculator-outline" size={24} color="#FFFFFF" />
            <Text style={styles.verifyButtonText}>Calculate BMI</Text>
          </TouchableOpacity>
        </View>

        {bmiResult && (
          <View style={{ alignItems: 'center', backgroundColor: '#FFFFFF', padding: 24, borderRadius: 20, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.1, shadowRadius: 12, elevation: 5 }}>
            <Text style={{ fontSize: 16, color: '#7F8C8D', marginBottom: 8 }}>Your BMI Score</Text>
            <Text style={{ fontSize: 48, fontWeight: 'bold', color: bmiResult.color, marginBottom: 4 }}>{bmiResult.value}</Text>
            <View style={{ backgroundColor: bmiResult.color + '20', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, marginBottom: 20 }}>
              <Text style={{ fontSize: 18, fontWeight: '600', color: bmiResult.color }}>{bmiResult.category}</Text>
            </View>

            <View style={{ width: '100%', height: 10, backgroundColor: '#EAEDED', borderRadius: 5, flexDirection: 'row', overflow: 'hidden', marginBottom: 20 }}>
              <View style={{ flex: 1, backgroundColor: '#3498DB' }} />
              <View style={{ flex: 1, backgroundColor: '#27AE60' }} />
              <View style={{ flex: 1, backgroundColor: '#F39C12' }} />
              <View style={{ flex: 1, backgroundColor: '#E74C3C' }} />
            </View>

            <View style={{ flexDirection: 'row', justifyContent: 'space-between', width: '100%', marginBottom: 24 }}>
              <Text style={{ fontSize: 10, color: '#95A5A6' }}>18.5</Text>
              <Text style={{ fontSize: 10, color: '#95A5A6' }}>25.0</Text>
              <Text style={{ fontSize: 10, color: '#95A5A6' }}>30.0</Text>
            </View>

            <View style={{ padding: 16, backgroundColor: '#F8F9F9', borderRadius: 12, width: '100%' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
                <Ionicons name="information-circle-outline" size={20} color="#2C3E50" style={{ marginRight: 8 }} />
                <Text style={{ fontSize: 14, fontWeight: '600', color: '#2C3E50' }}>Health Tip</Text>
              </View>
              <Text style={{ fontSize: 14, color: '#7F8C8D', lineHeight: 20 }}>
                {bmiResult.category === 'Normal Weight'
                  ? "Great job! Keep up the balanced diet and regular exercise."
                  : "Consult with a healthcare provider for personalized advice on maintaining a healthy weight."}
              </Text>
            </View>
          </View>
        )}
      </ScrollView>
    );
  };

  const HomeContent = () => {
    const completionPercentage = getCompletionPercentage();
    const currentStreak = calculateStreak();

    return (
      <ScrollView style={styles.content} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 160 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
          <Text style={[styles.welcomeMessage, { marginBottom: 0 }]}>Hello {username}!</Text>
        </View>

        {fetchError && (
          <View style={{
            backgroundColor: '#FFEEEE',
            padding: 16,
            borderRadius: 12,
            marginBottom: 20,
            borderWidth: 1,
            borderColor: '#FFDADA',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between'
          }}>
            <View style={{ flex: 1, marginRight: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
                <Ionicons name="cloud-offline" size={18} color="#FF4444" style={{ marginRight: 6 }} />
                <Text style={{ color: '#FF4444', fontWeight: 'bold', fontSize: 14 }}>Connection Issue</Text>
              </View>
              <Text style={{ color: '#666', fontSize: 12, lineHeight: 18 }}>{fetchError}</Text>
            </View>
            <TouchableOpacity
              onPress={() => fetchHistory(email)}
              style={{
                backgroundColor: '#FF4444',
                paddingHorizontal: 12,
                paddingVertical: 8,
                borderRadius: 8,
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <Text style={{ color: '#FFF', fontWeight: 'bold', fontSize: 12 }}>Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.progressCard}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 }}>
            <Text style={[styles.progressTitle, { marginBottom: 0 }]}>Medicine Tracker</Text>
            {currentStreak > 0 && (
              <View style={{
                flexDirection: 'row',
                alignItems: 'center',
                backgroundColor: 'rgba(255, 69, 0, 0.1)',
                paddingHorizontal: 10,
                paddingVertical: 4,
                borderRadius: 12,
              }}>
                <Ionicons name="flame" size={14} color="#FF4500" style={{ marginRight: 4 }} />
                <Text style={{ color: '#FF4500', fontWeight: 'bold', fontSize: 12 }}>{currentStreak}</Text>
              </View>
            )}
          </View>

          <View style={styles.progressBarContainer}>
            <View style={[styles.continuousProgressBar, {
              width: `${completionPercentage}%`,
              backgroundColor: getProgressStyles(completionPercentage).color
            }]} />
            <View style={[styles.emojiThumb, { left: `${completionPercentage}%` }]}>
              <Text style={styles.emojiText}>{getProgressStyles(completionPercentage).emoji}</Text>
            </View>
          </View>

          <View style={styles.progressInfoRow}>
            <View>
              <Text style={styles.progressText}>
                {scannedMedicines.reduce((sum, med) => sum + Math.min(med.dosesTakenToday || 0, med.totalDosesDaily || 1), 0)}/{scannedMedicines.reduce((sum, med) => sum + (med.totalDosesDaily || 1), 0)} Doses
              </Text>
            </View>
            <View style={styles.percentageBadge}>
              <Text style={styles.percentageText}>{completionPercentage}%</Text>
            </View>
          </View>
          {completionPercentage === 100 && scannedMedicines.length > 0 && (
            <View style={{ backgroundColor: 'rgba(39, 174, 96, 0.1)', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12, marginTop: 10, flexDirection: 'row', alignItems: 'center' }}>
              <Ionicons name="checkmark-circle" size={18} color="#27AE60" style={{ marginRight: 8 }} />
              <Text style={{ color: '#27AE60', fontSize: 13, fontWeight: 'bold' }}>All set for today!</Text>
            </View>
          )}
        </View>

        <View style={styles.cardContainer}>
          {[
            {
              icon: 'camera',
              title: 'Scan',
              subtitle: 'AI-powered document scanning',
              onPress: () => { setScanType('prescription'); setCurrentScreen('scan'); },
              primary: true
            },
            {
              icon: 'water',
              title: 'Blood Test',
              subtitle: 'Upload & analyze results',
              onPress: () => { setScanType('blood_test'); setCurrentScreen('scan'); }
            },
            {
              icon: 'calculator',
              title: 'BMI Calculator',
              subtitle: 'Calculate your Body Mass Index',
              onPress: () => { setActiveTab('bmi'); }
            }
          ].map((c, i) => (
            <TouchableOpacity key={i} style={[styles.card, c.primary && styles.primaryCard]} onPress={c.onPress}>
              <View style={styles.cardContent}>
                <View style={styles.cardIconContainer}>
                  <Ionicons name={c.icon as any} size={24} color="#20B2AA" />
                </View>
                <View style={styles.cardTextContainer}>
                  <Text style={styles.cardTitle}>{c.title}</Text>
                  <Text style={styles.cardSubtitle}>{c.subtitle}</Text>
                </View>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
    );
  };

  const handleDeleteAccount = async () => {
    Alert.alert(
      "Delete Account",
      "Are you absolutely sure? This will permanently delete your profile, medical history, and all uploaded scans. This action cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete My Account",
          style: "destructive",
          onPress: async () => {
            try {
              setIsProcessing(true);
              setProcessingMessage("Deleting account...");
              await AuthService.deleteAccount(email);

              // Full cleanup
              await AsyncStorage.clear();
              setIsPersistenceReady(false);
              setUser(null);
              setUsername('');
              setEmail('');
              setProfileImage(null);
              setScannedMedicines([]);
              setMedicalHistory([]);
              setDismissedMediaIds([]);
              setStreakHistory({});
              setActiveTab('home');
              setCurrentScreen('welcome');

              Alert.alert("Deleted", "Your account has been successfully deleted.");
            } catch (error: any) {
              console.error('Prescription analysis error:', error);
              if (error.response && (error.response.status === 422 || error.response.status === 400 || error.response.status === 500)) {
                setShowInvalidScanModal(true);
              } else {
                // Fallback for network errors if strict mode isn't desired, or show modal too
                setShowInvalidScanModal(true);
              }
            } finally {
              setIsProcessing(false);
            }
          }
        }
      ]
    );
  };

  const renderBloodTestVisualization = () => {
    const normalRanges = { rbc: 5.0, wbc: 7500, hemoglobin: 14.0, platelets: 300000 }; // This was in the original bloodtest tab content

    return (
      <View style={{ paddingBottom: 160 }}>
        {bloodTestReport && (
          <View style={styles.chartContainer}>
            {bloodTestReport.file_url && (
              <TouchableOpacity
                onPress={() => {
                  setPreviewImage(bloodTestReport.file_url.startsWith('/') ? `${BASE_URL}${bloodTestReport.file_url}` : bloodTestReport.file_url);
                  setSelectedRecord(bloodTestReport);
                }}
                style={[styles.prescriptionThumbnailContainer, { height: 180, marginBottom: 20, borderRadius: 15 }]}
              >
                <Image
                  source={{ uri: bloodTestReport.file_url.startsWith('/') ? `${BASE_URL}${bloodTestReport.file_url}` : bloodTestReport.file_url }}
                  style={{ width: '100%', height: '100%', borderRadius: 15 }}
                  resizeMode="cover"
                />
                <View style={styles.thumbnailOverlay}>
                  <Ionicons name="expand" size={18} color="#FFFFFF" />
                  <Text style={[styles.thumbnailText, { marginLeft: 8 }]}>View Original Report</Text>
                </View>
              </TouchableOpacity>
            )}
            <Text style={[styles.chartTitle, { color: '#20B2AA' }]}>
              {bloodTestReport.patient_info?.report_type || 'Analysis Result'}
            </Text>

            {bloodTestReport.clinical_summary && (
              <View style={{ marginBottom: 25, backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 3 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
                  <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(32, 178, 170, 0.1)', justifyContent: 'center', alignItems: 'center', marginRight: 10 }}>
                    <Ionicons name="medical" size={18} color="#20B2AA" />
                  </View>
                  <Text style={{ fontSize: 16, fontWeight: 'bold', color: '#2C3E50' }}>Analysis Summary</Text>
                </View>
                <Text style={{ fontSize: 15, color: '#34495E', lineHeight: 24 }}>
                  {(() => {
                    const text = bloodTestReport.clinical_summary;
                    const parts = text.split(/(\bHigh\b|\bLow\b|\bNormal\b|\bhigh\b|\blow\b|\bnormal\b)/gi);

                    return parts.map((part: string, index: number) => {
                      const lower = part.toLowerCase();
                      let color = '#34495E';
                      if (lower === 'high') color = '#E74C3C';
                      else if (lower === 'low') color = '#3498DB';
                      else if (lower === 'normal') color = '#27AE60';

                      return (
                        <Text key={index} style={{ color, fontWeight: color !== '#34495E' ? '700' : '400' }}>
                          {part}
                        </Text>
                      );
                    });
                  })()}
                </Text>
              </View>
            )}

            {/* List with Status Colors */}
            <View style={{ marginBottom: 20, backgroundColor: '#FFFFFF', borderRadius: 16, padding: 10, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 3 }}>
              {bloodTestReport.cbc_results && bloodTestReport.cbc_results.map((item: any, idx: number) => {
                const val = parseNumericValue(item.value);
                const rng = parseReferenceRange(item.reference_range);
                let displayColor = '#27AE60'; // Default Green (Normal)
                const statusUpper = (item.status || '').toUpperCase();

                if (statusUpper === 'HIGH' && val && rng) {
                  const rangeWidth = rng.max - rng.min;
                  const deviation = val - rng.max;
                  const percentage = deviation / rangeWidth;
                  // If deviation is small (< 20% of range), use Orange, else Red
                  if (percentage < 0.2) displayColor = '#F39C12'; // Orange
                  else displayColor = '#E74C3C'; // Red
                } else if (statusUpper === 'LOW' && val && rng) {
                  const rangeWidth = rng.max - rng.min;
                  const deviation = rng.min - val;
                  const percentage = deviation / rangeWidth;
                  // If deviation is small, use Light Blue, else Dark Blue
                  if (percentage < 0.2) displayColor = '#5DADE2';
                  else displayColor = '#1F618D';
                } else if (statusUpper.includes('HIGH')) {
                  displayColor = '#E74C3C'; // Fallback High
                } else if (statusUpper.includes('LOW')) {
                  displayColor = '#3498DB'; // Fallback Low
                }

                return (
                  <View key={idx} style={{ paddingVertical: 12, borderBottomWidth: idx < bloodTestReport.cbc_results.length - 1 ? 1 : 0, borderBottomColor: '#f0f0f0' }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                      <View style={{ flex: 1, paddingRight: 8 }}>
                        <Text style={{ fontWeight: 'bold', color: '#2C3E50', fontSize: 15 }}>
                          {item.test}
                        </Text>
                      </View>
                      <View style={{ flexShrink: 0, paddingLeft: 4, maxWidth: '45%', alignItems: 'flex-end' }}>
                        <Text style={{ color: displayColor, fontWeight: 'bold', fontSize: 15, textAlign: 'right' }}>
                          {item.value} {item.unit}
                        </Text>
                      </View>
                    </View>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={{ fontSize: 12, color: '#7F8C8D' }}>Range: {item.reference_range || 'N/A'}</Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: displayColor, marginRight: 6 }} />
                        <Text style={{ fontSize: 12, fontWeight: '600', color: '#7F8C8D' }}>{item.status}</Text>
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>

            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <Text style={styles.chartTitle}>Detailed Breakdown</Text>
              <TouchableOpacity onPress={() => setBloodTestReport(null)}>
                <Text style={{ color: '#E74C3C', fontSize: 13, fontWeight: '600' }}>Clear Results</Text>
              </TouchableOpacity>
            </View>

            {bloodTestReport.cbc_results && bloodTestReport.cbc_results.map((item: any, idx: number) => {
              const actualValue = parseNumericValue(item.value);
              const range = parseReferenceRange(item.reference_range);

              if (!actualValue || !range) return null;

              const rangeWidthVal = range.max - range.min;
              const buffer = rangeWidthVal * 1.5 || range.max * 0.5;

              const viewMin = Math.max(0, Math.min(range.min - buffer, actualValue - buffer * 0.2));
              const viewMax = Math.max(range.max + buffer, actualValue + buffer * 0.2);
              const totalViewRange = viewMax - viewMin;

              const actualPos = ((actualValue - viewMin) / totalViewRange) * 100;
              const normalStart = ((range.min - viewMin) / totalViewRange) * 100;
              const normalWidth = ((range.max - range.min) / totalViewRange) * 100;

              const isNormal = item.status === 'NORMAL' || (actualValue >= range.min && actualValue <= range.max);

              // Determine color based on explicit status
              let statusColor = '#27AE60'; // Default Green (Normal)
              const statusUpper = (item.status || '').toUpperCase();

              if (statusUpper.includes('HIGH')) {
                statusColor = '#E74C3C'; // Red
              } else if (statusUpper.includes('LOW')) {
                statusColor = '#3498DB'; // Blue
              }

              return (
                <View key={idx} style={[styles.chartItem, { backgroundColor: '#FFFFFF', padding: 16, borderRadius: 16, marginBottom: 16, borderWidth: 1, borderColor: '#F0F0F0' }]}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 15, alignItems: 'flex-start' }}>
                    <Text style={{ fontSize: 15, fontWeight: '700', color: '#2C3E50', flex: 1, marginRight: 10 }}>{item.test}</Text>
                    <Text style={{ fontSize: 13, fontWeight: '800', color: statusColor, textAlign: 'right' }}>
                      {item.value} {item.unit}
                    </Text>
                  </View>

                  <View style={{ height: 60, justifyContent: 'center', marginHorizontal: 5, marginTop: 10 }}>
                    {/* Segmented Background Bar */}
                    <View style={{
                      flexDirection: 'row',
                      height: 16,
                      width: '100%',
                      borderRadius: 8,
                      overflow: 'hidden',
                      backgroundColor: '#F3F4F6',
                      borderWidth: 1,
                      borderColor: '#E5E7EB'
                    }}>
                      {[
                        '#27AE60', '#2ECC71', '#A9DFBF', '#F1C40F', '#F39C12',
                        '#E67E22', '#E74C3C', '#C0392B', '#922B21', '#641E16'
                      ].map((color, i) => (
                        <View key={i} style={{ flex: 1, backgroundColor: color, opacity: 0.8, borderRightWidth: i < 9 ? 1 : 0, borderRightColor: 'rgba(255,255,255,0.2)' }} />
                      ))}
                    </View>

                    {/* Normal Zone Indicator (Subtle overlay) */}
                    <View style={{
                      position: 'absolute',
                      left: `${normalStart}%`,
                      width: `${normalWidth}%`,
                      height: 24,
                      backgroundColor: 'rgba(255, 255, 255, 0.2)',
                      borderLeftWidth: 2,
                      borderRightWidth: 2,
                      borderColor: '#FFFFFF',
                      zIndex: 5,
                      top: 18,
                      borderRadius: 4
                    }} />

                    {/* Actual Value Marker (Premium Thumb) */}
                    <View style={{
                      position: 'absolute',
                      left: `${actualPos}%`,
                      transform: [{ translateX: -12 }],
                      zIndex: 20,
                      alignItems: 'center',
                      top: 16
                    }}>
                      {/* Outer Glow/Shadow */}
                      <View style={{
                        width: 24,
                        height: 24,
                        borderRadius: 12,
                        backgroundColor: '#FFFFFF',
                        justifyContent: 'center',
                        alignItems: 'center',
                        shadowColor: '#000',
                        shadowOffset: { width: 0, height: 4 },
                        shadowOpacity: 0.3,
                        shadowRadius: 5,
                        elevation: 8,
                        borderWidth: 1,
                        borderColor: '#D1D5DB'
                      }}>
                        {/* Inner Gradient Circle */}
                        <View style={{
                          width: 18,
                          height: 18,
                          borderRadius: 9,
                          backgroundColor: statusColor, // Use dynamic status color here too
                          borderWidth: 2,
                          borderColor: '#FFFFFF',
                          justifyContent: 'center',
                          alignItems: 'center'
                        }}>
                          <View style={{ width: 3, height: 3, borderRadius: 1.5, backgroundColor: 'rgba(255,255,255,0.8)' }} />
                        </View>
                      </View>
                      {/* Connecting Line */}
                      <View style={{ width: 2, height: 8, backgroundColor: statusColor, marginTop: -1 }} />
                    </View>

                    {/* Reference Labels below bar */}
                    <View style={{ position: 'absolute', left: `${normalStart}%`, top: 44 }}>
                      <Text style={{ fontSize: 9, color: '#7F8C8D', fontWeight: 'bold' }}>{range.min}</Text>
                    </View>
                    <View style={{ position: 'absolute', left: `${normalStart + normalWidth}%`, transform: [{ translateX: -10 }], top: 44 }}>
                      <Text style={{ fontSize: 9, color: '#7F8C8D', fontWeight: 'bold' }}>{range.max}</Text>
                    </View>
                  </View>

                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 15, alignItems: 'flex-end' }}>
                    <View style={{ flex: 1, marginRight: 10 }}>
                      <Text style={{ fontSize: 11, color: '#7F8C8D' }}>REFERENCE RANGE</Text>
                      <Text style={{ fontSize: 12, fontWeight: '600', color: '#2C3E50' }}>{item.reference_range} {item.unit}</Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={{ fontSize: 11, textAlign: 'right', color: '#7F8C8D' }}>STATUS</Text>
                      <Text style={{ fontSize: 12, fontWeight: '700', color: statusColor }}>{item.status}</Text>
                    </View>
                  </View>
                </View>
              );
            })}

            <View style={styles.chartLegend}>
              <View style={styles.legendItem}>
                <View style={[styles.legendColor, { backgroundColor: 'rgba(46, 204, 113, 0.15)', borderWidth: 1, borderColor: 'rgba(46, 204, 113, 0.3)' }]} />
                <Text style={styles.legendText}>Normal Zone</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: '#2ECC71', marginRight: 6 }} />
                <Text style={styles.legendText}>Your Value</Text>
              </View>
            </View>
          </View>
        )}

        {bloodTestReport ? (
          <TouchableOpacity
            style={[styles.card, { backgroundColor: '#FFFFFF', marginTop: 10, borderColor: '#20B2AA', borderWidth: 1 }]}
            onPress={() => setShowFoodModal(true)}
          >
            <View style={styles.cardContent}>
              <View style={[styles.cardIconContainer, { backgroundColor: 'rgba(32, 178, 170, 0.1)' }]}>
                <Ionicons name="restaurant" size={24} color="#20B2AA" />
              </View>
              <View style={styles.cardTextContainer}>
                <Text style={[styles.cardTitle, { color: '#20B2AA' }]}>Food Suggestions</Text>
                <Text style={styles.cardSubtitle}>Foods to help normalize your results</Text>
              </View>
              <Ionicons name="arrow-forward" size={20} color="#20B2AA" />
            </View>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[styles.card, { backgroundColor: '#F8F9FA', marginTop: 10, borderColor: '#BDC3C7', borderWidth: 1 }]}
            onPress={() => Alert.alert("Report Needed", "Please upload a blood test report first to get personalized food suggestions.")}
          >
            <View style={styles.cardContent}>
              <View style={[styles.cardIconContainer, { backgroundColor: 'rgba(189, 195, 199, 0.2)' }]}>
                <Ionicons name="restaurant-outline" size={24} color="#7F8C8D" />
              </View>
              <View style={styles.cardTextContainer}>
                <Text style={[styles.cardTitle, { color: '#7F8C8D' }]}>Food Suggestions</Text>
                <Text style={styles.cardSubtitle}>Upload a report to see suggestions</Text>
              </View>
              <Ionicons name="lock-closed-outline" size={20} color="#95A5A6" />
            </View>
          </TouchableOpacity>
        )}

        <View style={{ height: 40 }} />

      </View>
    );
  };

  const TabContent = ({ tab: activeTabName }: { tab: string }) => {
    switch (activeTabName) {
      case 'profile':
        if (showProfileDetail) {
          return (
            <View style={styles.detailContainer}>
              <View style={styles.detailHeader}>
                <TouchableOpacity onPress={() => setShowProfileDetail(false)}>
                  <Text style={styles.detailBackArrow}>←</Text>
                </TouchableOpacity>
                <Text style={styles.detailHeaderText}>Profile</Text>
              </View>

              <ScrollView showsVerticalScrollIndicator={false}>
                <View style={styles.detailAvatarSection}>
                  <TouchableOpacity style={styles.detailAvatarContainer} onPress={() => setShowPhotoOptions(true)}>
                    {profileImage ? (
                      <Image source={{ uri: profileImage }} style={styles.detailAvatar} />
                    ) : (
                      <View style={[styles.detailAvatar, { justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(32, 178, 170, 0.1)' }]}>
                        <Ionicons name="person" size={80} color="#20B2AA" />
                      </View>
                    )}
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => setShowPhotoOptions(true)}>
                    <Text style={styles.detailEditButton}>Change Photo</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.detailInfoSection}>
                  {[
                    { icon: 'person', label: 'Name', value: username, editable: true },
                    { icon: 'mail', label: 'Email', value: email, editable: false },
                  ].map((item, i) => (
                    <View key={i} style={styles.detailInfoRow}>
                      <Ionicons name={item.icon as any} size={22} color="#20B2AA" style={{ marginRight: 25 }} />
                      <View style={styles.detailInfoTextContainer}>
                        <Text style={styles.detailInfoLabel}>{item.label}</Text>
                        <Text style={styles.detailInfoValue}>{item.value}</Text>
                      </View>
                      {item.editable && (
                        <TouchableOpacity onPress={() => { setEditName(username); setShowNameEditModal(true); }}>
                          <Ionicons name="create-outline" size={20} color="#20B2AA" />
                        </TouchableOpacity>
                      )}
                    </View>
                  ))}
                </View>
              </ScrollView>
            </View>
          );
        }
        return (
          <ScrollView style={styles.content} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 160 }}>
            <View style={styles.profileHeader}>
              <View style={styles.profileAvatarContainer}>
                <View style={styles.profileAvatar}>
                  {profileImage ? (
                    <Image source={{ uri: profileImage }} style={{ width: 80, height: 80 }} />
                  ) : (
                    <Ionicons name="person" size={40} color="#20B2AA" />
                  )}
                </View>
                <TouchableOpacity style={styles.editAvatarBadge} onPress={() => setShowPhotoOptions(true)}>
                  <Ionicons name="camera" size={12} color="#FFFFFF" />
                </TouchableOpacity>
              </View>
              <Text style={styles.profileName}>{username}</Text>
              <Text style={styles.profileMobile}>{email}</Text>
            </View>
            <View style={styles.profileOptions}>
              {[
                { icon: 'person', label: 'Personal Information', onPress: () => setShowProfileDetail(true) },
                { icon: 'call', label: 'Emergency Contact', onPress: () => setShowEmergencyModal(true) },
                { icon: 'folder', label: 'My Records', onPress: () => { fetchHistory(email); setCurrentScreen('history'); } },
                { icon: 'musical-notes', label: 'Alarm Sound', onPress: () => setShowAlarmSoundModal(true) },
                { icon: 'star', label: 'Rate App', onPress: () => setShowRatingModal(true) },
                { icon: 'refresh-circle', label: 'Reset All Reminders', onPress: clearAllReminders },
                { icon: 'trash-outline', label: 'Delete Account', color: '#FF4444', onPress: handleDeleteAccount },
                { icon: 'share-social', label: 'Share MediScan' }
              ].map((opt, i) => (
                <TouchableOpacity key={i} style={styles.profileOption} onPress={opt.onPress}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                    <View style={{ marginRight: 16 }}>
                      <Ionicons name={opt.icon as any} size={20} color={opt.color || "#20B2AA"} />
                    </View>
                    <Text style={opt.color ? [styles.optionText, { color: opt.color }] : (opt.icon === 'share-social' ? [styles.optionText, { color: '#20B2AA' }] : styles.optionText)}>{opt.label}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color="#95A5A6" />
                </TouchableOpacity>
              ))}
            </View>


            <TouchableOpacity style={styles.signOutButton} onPress={() => {
              Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Sign Out', onPress: async () => {
                    try {
                      await Promise.all([
                        AsyncStorage.removeItem('userData'),
                        AsyncStorage.removeItem('profileImage'),
                        AsyncStorage.removeItem('dismissedMediaIds'),
                        AsyncStorage.removeItem('streakHistory'),
                        AsyncStorage.removeItem('scannedMedicines'),
                        AsyncStorage.removeItem('notificationHistory')
                      ]);
                      setIsPersistenceReady(false);
                      setUser(null);
                      setUsername('');
                      setEmail('');
                      setOtpCode('');
                      setIsOtpRequested(false);
                      setScannedMedicines([]);
                      setMedicalHistory([]);
                      setProfileImage(null);
                      setDismissedMediaIds([]);
                      setStreakHistory({});
                      setActiveTab('home');
                      setCurrentScreen('login');
                    } catch (e) {
                      console.error('Error during sign out:', e);
                      setCurrentScreen('login');
                    }
                  }
                }
              ]);
            }}>
              <Text style={styles.signOutText}>Sign Out</Text>
            </TouchableOpacity>
          </ScrollView>
        );

      case 'tracker':
        const completionPercentage = getCompletionPercentage();
        return (
          <ScrollView style={styles.content} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 160 }}>
            <View style={styles.trackerHeader}>
              <Text style={styles.trackerTitle}>Medicine Tracker</Text>
              <TouchableOpacity style={styles.addButton} onPress={() => setShowAddMedicine(true)}>
                <Text style={styles.addButtonText}>+ Add Medicine</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.progressCard}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 }}>
                <Text style={[styles.progressTitle, { marginBottom: 0 }]}>Daily Adherence</Text>
                {calculateStreak() > 0 && (
                  <View style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    backgroundColor: 'rgba(255, 69, 0, 0.1)',
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                    borderRadius: 12,
                  }}>

                    <Text style={{ color: '#FF4500', fontWeight: 'bold', fontSize: 12 }}>{calculateStreak()}</Text>
                  </View>
                )}
              </View>

              <View style={styles.progressBarContainer}>
                <View style={[styles.continuousProgressBar, {
                  width: `${completionPercentage}%`,
                  backgroundColor: getProgressStyles(completionPercentage).color
                }]} />
                <View style={[styles.emojiThumb, { left: `${completionPercentage}%` }]}>
                  <Text style={styles.emojiText}>{getProgressStyles(completionPercentage).emoji}</Text>
                </View>
              </View>

              <View style={styles.progressInfoRow}>
                <View>
                  <Text style={styles.progressText}>
                    {scannedMedicines.reduce((sum, med) => sum + Math.min(med.dosesTakenToday || 0, med.totalDosesDaily || 1), 0)}/{scannedMedicines.reduce((sum, med) => sum + (med.totalDosesDaily || 1), 0)} Doses
                  </Text>
                </View>
                <View style={styles.percentageBadge}>
                  <Text style={styles.percentageText}>{completionPercentage}%</Text>
                </View>
              </View>
              {completionPercentage === 100 && scannedMedicines.length > 0 && (
                <View style={{ backgroundColor: 'rgba(39, 174, 96, 0.1)', paddingVertical: 10, paddingHorizontal: 15, borderRadius: 12, marginTop: 15, flexDirection: 'row', alignItems: 'center' }}>
                  <Ionicons name="trophy" size={20} color="#27AE60" style={{ marginRight: 10 }} />
                  <Text style={{ color: '#27AE60', fontSize: 14, fontWeight: 'bold' }}>Doses completed!</Text>
                </View>
              )}
            </View>

            {/* Added Search and Filter Components */}
            <SearchBar
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search medicines..."
            />





            {
              showAddMedicine && (
                <View style={styles.addMedicineForm}>
                  <Text style={styles.formTitle}>Add Medicine</Text>
                  {(
                    [
                      { ref: nameRef, value: name, setter: setName, placeholder: 'Medicine Name', next: dosageRef },
                      { ref: dosageRef, value: dosage, setter: setDosage, placeholder: 'Dosage (e.g., 500mg)', next: instructionsRef },
                      { ref: instructionsRef, value: instructions, setter: setInstructions, placeholder: 'Instructions (e.g., After meals)', next: null },
                    ] as any[]
                  ).map((f, i) => (
                    <TextInput key={i} ref={f.ref} style={styles.formInput} placeholder={f.placeholder} value={f.value} onChangeText={f.setter} returnKeyType={f.next ? "next" : "done"} blurOnSubmit={false} onSubmitEditing={() => f.next ? f.next.current?.focus() : null} placeholderTextColor="#95A5A6" />
                  ))
                  }

                  <View style={styles.inputGroup}>
                    <Text style={[styles.inputLabel, { color: '#2C3E50', marginTop: 10 }]}>Reminder Times</Text>
                    <View style={styles.remindersList}>
                      {addCustomTimes.map((time, index) => (
                        <View key={index} style={styles.reminderRow}>
                          <TouchableOpacity
                            style={{ backgroundColor: 'rgba(32, 178, 170, 0.1)', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, flex: 1 }}
                            onPress={() => {
                              let h = 8, m = 0, p = 'AM';
                              if (time && time.trim() !== '') {
                                const [t_part, p_part] = time.split(' ');
                                [h, m] = t_part.split(':').map(Number);
                                p = p_part || 'AM';
                              } else {
                                const now = new Date();
                                h = now.getHours();
                                m = Math.floor(now.getMinutes() / 5) * 5;
                                p = h >= 12 ? 'PM' : 'AM';
                                if (h > 12) h -= 12;
                                if (h === 0) h = 12;
                              }
                              setSelectedHour(h);
                              setSelectedMinute(m);
                              setSelectedPeriod(p);
                              setShowTimePicker({ type: 'add', index });
                            }}
                          >
                            <Text style={styles.timeSelectText}>{time || 'Set Time'}</Text>
                          </TouchableOpacity>
                          {index > 0 && (
                            <TouchableOpacity
                              style={styles.removeReminder}
                              onPress={() => {
                                const newTimes = [...addCustomTimes];
                                newTimes.splice(index, 1);
                                setAddCustomTimes(newTimes);
                                const newCount = newTimes.length;
                                setFrequency(`${newCount} time${newCount !== 1 ? 's' : ''} daily`);
                              }}
                            >
                              <Text style={styles.removeReminderText}>✕</Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      ))}
                      <TouchableOpacity
                        style={styles.addReminderButton}
                        onPress={() => {
                          const newTimes = [...addCustomTimes, ''];
                          setAddCustomTimes(newTimes);
                          const newCount = newTimes.length;
                          setFrequency(`${newCount} time${newCount !== 1 ? 's' : ''} daily`);
                        }}
                      >
                        <Text style={styles.addReminderText}>+ Add Time Slot</Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  <View style={styles.formButtons}>
                    <TouchableOpacity style={styles.cancelButton} onPress={() => {
                      setShowAddMedicine(false);
                      [setName, setFrequency, setDosage, setDuration, setInstructions, setReminder].forEach(s => s(''));
                      setAddCustomTimes(['']);
                    }}>
                      <Text style={styles.cancelButtonText}>Cancel</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.saveButton} onPress={async () => {
                      if (name.trim()) {
                        setIsProcessing(true);
                        setProcessingMessage('Syncing with records...');
                        try {
                          const response = await MedicineService.addManualMedicine(email, {
                            name,
                            dosage,
                            frequency,
                            duration,
                            reminder_times: JSON.stringify(addCustomTimes),
                            total_days: parseInt(duration) || 1
                          });

                          const newMed: any = {
                            id: response.id.toString(),
                            server_id: response.id,
                            name,
                            dosage,
                            instructions,
                            customReminderTimes: addCustomTimes,
                            totalDosesDaily: addCustomTimes.length,
                            dosesTakenToday: 0,
                            daysTaken: 0,
                            totalDays: parseInt(duration) || 1,
                            completed: false,
                            patient_name: username,
                            patient_age: user?.age || '' // Assuming user object might have age, or keep empty
                          };

                          // Schedule reminders and store IDs
                          const notificationIds = await scheduleMedicineReminders(newMed);
                          newMed.notificationIds = notificationIds;

                          setScannedMedicines([...scannedMedicines, newMed]);
                          setShowAddMedicine(false);
                          Alert.alert("Saved", `${newMed.name} added successfully`);
                          [setName, setFrequency, setDosage, setDuration, setInstructions, setReminder].forEach(s => s(''));
                          setAddCustomTimes(['']);
                        } catch (error) {
                          console.error('Manual medicine save error:', error);
                          Alert.alert("Save Error", "Could not sync to cloud, but saved locally.");

                          const newMed: any = {
                            id: (Date.now() + Math.random()).toString(),
                            name,
                            dosage,
                            instructions,
                            customReminderTimes: addCustomTimes,
                            totalDosesDaily: addCustomTimes.length,
                            dosesTakenToday: 0,
                            daysTaken: 0,
                            totalDays: parseInt(duration) || 1,
                            completed: false,
                            patient_name: username,
                            patient_age: ''
                          };
                          const notificationIds = await scheduleMedicineReminders(newMed);
                          newMed.notificationIds = notificationIds;
                          setScannedMedicines([...scannedMedicines, newMed]);
                          setShowAddMedicine(false);
                          [setName, setFrequency, setDosage, setDuration, setInstructions, setReminder].forEach(s => s(''));
                          setAddCustomTimes(['']);
                        } finally {
                          setIsProcessing(false);
                        }
                      }
                    }}>
                      <Text style={styles.saveButtonText}>Save Medicine</Text>
                    </TouchableOpacity>
                  </View>
                </View >
              )
            }


            <View style={styles.medicineList}>
              {(() => {
                // Filter Logic
                const filteredMedicines = scannedMedicines.filter(medicine => {
                  const query = searchQuery.toLowerCase();
                  const d = new Date(medicine.lastUpdateDate || new Date().toISOString());
                  const day = d.getDate().toString().padStart(2, '0');
                  const month = (d.getMonth() + 1).toString().padStart(2, '0');
                  const year = d.getFullYear();
                  const shortYear = year.toString().slice(-2);

                  const dateFormats = [
                    d.toLocaleDateString(), // Default local format
                    `${day}/${month}/${year}`, // DD/MM/YYYY
                    `${month}/${day}/${year}`, // MM/DD/YYYY
                    `${day}-${month}-${year}`, // DD-MM-YYYY
                    `${month}-${day}-${year}`, // MM-DD-YYYY
                    `${day}/${month}/${shortYear}`, // DD/MM/YY
                    `${month}/${day}/${shortYear}`, // MM/DD/YY
                    `${day}-${month}-${shortYear}`, // DD-MM-YY
                    `${month}-${day}-${shortYear}`  // MM-DD-YY
                  ].join(' ').toLowerCase();

                  const matchesSearch =
                    (medicine.name && medicine.name.toLowerCase().includes(query)) ||
                    (medicine.doctor_name && medicine.doctor_name.toLowerCase().includes(query)) ||
                    (medicine.hospital_name && medicine.hospital_name.toLowerCase().includes(query)) ||
                    (medicine.patient_name && medicine.patient_name.toLowerCase().includes(query)) ||
                    (dateFormats.includes(query));

                  if (!matchesSearch) return false;

                  if (activeFilter === 'All') return true;
                  if (activeFilter === 'Active') return !medicine.completed && medicine.daysTaken < medicine.totalDays;
                  if (activeFilter === 'Completed') return medicine.completed || medicine.daysTaken >= medicine.totalDays;
                  // Simplified morning/evening dummy logic 
                  if (activeFilter === 'Morning') return true;
                  if (activeFilter === 'Evening') return true;

                  return true;
                });

                if (filteredMedicines.length === 0 && scannedMedicines.length > 0) {
                  return (
                    <View style={[styles.emptyState, { marginTop: 50 }]}>
                      <Ionicons name="search-outline" size={40} color="#BDC3C7" style={{ marginBottom: 16 }} />
                      <Text style={styles.emptyText}>No medicines found</Text>
                    </View>
                  );
                }

                if (scannedMedicines.length === 0) {
                  return (
                    <View style={styles.emptyState}>
                      <Ionicons name="medkit-outline" size={60} color="#BDC3C7" style={{ marginBottom: 20 }} />
                      <Text style={styles.emptyText}>No medicines taken yet</Text>
                      <Text style={styles.emptySubtext}>Add your first medicine to get started</Text>
                    </View>
                  );
                }

                // Group medicines by prescription image URL
                const grouped: { [key: string]: any[] } = {};
                filteredMedicines.forEach(medicine => {
                  const key = medicine.prescriptionImageUrl || 'no-image';
                  if (!grouped[key]) grouped[key] = [];
                  grouped[key].push(medicine);
                });

                return Object.entries(grouped).map(([imageUrl, medicines], groupIdx) => (
                  <View key={groupIdx} style={styles.prescriptionCard}>
                    {/* Prescription Thumbnail */}
                    {imageUrl !== 'no-image' && (
                      <TouchableOpacity
                        onPress={() => setPreviewImage(imageUrl)}
                        style={styles.prescriptionThumbnailContainer}
                      >
                        <Image
                          source={{ uri: imageUrl }}
                          style={styles.prescriptionThumbnail}
                          resizeMode="cover"
                        />
                        <View style={styles.thumbnailOverlay}>
                          <Ionicons name="camera" size={16} color="#FFFFFF" />
                          <Text style={[styles.thumbnailText, { marginLeft: 5 }]}>Tap to view</Text>
                        </View>
                      </TouchableOpacity>
                    )}

                    {/* Doctor and Hospital Info */}
                    {medicines[0] && (
                      <View style={styles.prescriptionInfo}>
                        <View style={{ marginBottom: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                          <View>
                            <Text style={styles.infoLabel}>DOCTOR</Text>
                            <Text style={styles.infoValue}>{medicines[0].doctor_name || 'Not Provided'}</Text>
                          </View>
                        </View>

                        <View>
                          <Text style={styles.infoLabel}>HOSPITAL / CLINIC</Text>
                          <Text style={styles.infoValue}>{medicines[0].hospital_name || 'Not Provided'}</Text>
                        </View>
                        <View style={{ marginTop: 4 }}>
                          <Text style={styles.infoLabel}>PATIENT</Text>
                          <Text style={[styles.infoValue, { color: '#E67E22' }]}>
                            {medicines[0].patient_name || username || 'Unknown'}{medicines[0].patient_age ? `, ${medicines[0].patient_age} yrs` : ''}
                          </Text>
                          <Text style={{ fontSize: 11, color: '#95A5A6', marginTop: 2, fontWeight: '500' }}>
                            Uploaded: {new Date(medicines[0].lastUpdateDate || new Date().toISOString()).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
                          </Text>
                        </View>
                      </View>
                    )}

                    {/* Medicines in this prescription */}
                    <View style={styles.prescriptionMedicines}>
                      {medicines.map((medicine) => {
                        // Check if the NEXT specific dose is due right now
                        let isDue = false;
                        const now = new Date();
                        const currentH = now.getHours();
                        const currentM = now.getMinutes();

                        const nextDoseIndex = medicine.dosesTakenToday || 0;
                        if (!medicine.completed && medicine.customReminderTimes && nextDoseIndex < medicine.customReminderTimes.length) {
                          const timeStr = medicine.customReminderTimes[nextDoseIndex];
                          if (timeStr) {
                            const [time, period] = timeStr.split(' ');
                            let [h, m] = time.split(':').map(Number);
                            if (period === 'PM' && h < 12) h += 12;
                            if (period === 'AM' && h === 12) h = 0;

                            // Calculate difference in minutes
                            const medicineMinutes = h * 60 + m;
                            const currentMinutes = currentH * 60 + currentM;
                            const diff = currentMinutes - medicineMinutes;

                            // Show reminder if it's currently the scheduled time or within the next 5 minutes
                            if (diff >= 0 && diff <= 5) {
                              isDue = true;
                            }
                          }
                        }

                        const isHighlighted = highlightedMedicineId && (String(highlightedMedicineId) === String(medicine.id));

                        // Visual completion: True if fully completed OR (some doses taken AND not currently due for next)
                        const isVisuallyCompleted = medicine.completed || (!isDue && (medicine.dosesTakenToday || 0) > 0);

                        return (
                          <View key={medicine.id} style={[
                            styles.medicineItem,
                            isVisuallyCompleted && styles.completedMedicineCard,
                            isDue && { borderColor: '#20B2AA', borderLeftWidth: 5, backgroundColor: 'rgba(32, 178, 170, 0.05)' },
                            isHighlighted && { borderColor: '#E67E22', borderLeftWidth: 5, backgroundColor: 'rgba(230, 126, 34, 0.1)' }
                          ]}>
                            {isDue && (
                              <View style={{ backgroundColor: '#20B2AA', paddingVertical: 4, paddingHorizontal: 12, borderRadius: 12, alignSelf: 'flex-start', marginBottom: 10, flexDirection: 'row', alignItems: 'center' }}>
                                <Ionicons name="notifications-outline" size={14} color="#FFFFFF" style={{ marginRight: 6 }} />
                                <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: 'bold' }}>Reminder: Time for your Dose!</Text>
                              </View>
                            )}
                            {isHighlighted && (
                              <View style={{ backgroundColor: '#E67E22', paddingVertical: 4, paddingHorizontal: 12, borderRadius: 12, alignSelf: 'flex-start', marginBottom: 10, flexDirection: 'row', alignItems: 'center' }}>
                                <Ionicons name="sparkles" size={14} color="#FFFFFF" style={{ marginRight: 6 }} />
                                <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: 'bold' }}>Medication Selected from Notification</Text>
                              </View>
                            )}
                            <View style={styles.medicineHeader}>
                              <TouchableOpacity
                                style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}
                                onPress={() => isVisuallyCompleted ? undoMedicineCompletion(medicine.id) : toggleMedicineCompletion(medicine.id)}
                              >
                                <View style={[styles.checkBox, isVisuallyCompleted && styles.checkedBox]}>
                                  {isVisuallyCompleted && <Ionicons name="checkmark-sharp" size={16} color="#FFFFFF" />}
                                </View>
                                <View style={{ flex: 1 }}>
                                  <Text style={[styles.medicineName, isVisuallyCompleted && styles.completedText]}>{medicine.name}</Text>
                                  <Text style={[styles.medicineDetail, { color: '#20B2AA', fontWeight: '600' }, isVisuallyCompleted && styles.completedText]}>
                                    {medicine.dosesTakenToday >= medicine.totalDosesDaily ? 'All Doses Taken' : `Dose ${medicine.dosesTakenToday + 1} of ${medicine.totalDosesDaily} today`}
                                  </Text>

                                  {/* Details Section matching Preview */}
                                  <View style={{ marginTop: 4, gap: 2 }}>
                                    {medicine.frequency ? (
                                      <Text style={[styles.medicineDetail, { color: '#7F8C8D', fontSize: 12 }, medicine.completed && styles.completedText]}>
                                        <Text style={{ fontWeight: '600' }}>Frequency: </Text>{medicine.frequency}
                                      </Text>
                                    ) : null}

                                    {medicine.dosage ? (
                                      <Text style={[styles.medicineDetail, { color: '#7F8C8D', fontSize: 12 }, medicine.completed && styles.completedText]}>
                                        <Text style={{ fontWeight: '600' }}>Dosage: </Text>{medicine.dosage}
                                      </Text>
                                    ) : null}

                                    {medicine.instructions ? (
                                      <Text style={[styles.medicineDetail, { color: '#7F8C8D', fontSize: 12, fontStyle: 'italic' }, medicine.completed && styles.completedText]}>
                                        <Text style={{ fontWeight: '600', fontStyle: 'normal' }}>Instructions: </Text>{medicine.instructions}
                                      </Text>
                                    ) : null}
                                  </View>

                                  {/* Reminders as Pills */}
                                  {medicine.customReminderTimes && medicine.customReminderTimes.length > 0 && (
                                    <View style={{ marginTop: 8 }}>
                                      <Text style={[styles.medicineDetail, { fontWeight: '600', color: '#2C3E50', marginBottom: 4 }]}>Reminders:</Text>
                                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                                        {medicine.customReminderTimes.map((t, idx) => (
                                          <View key={idx} style={{ backgroundColor: 'rgba(32, 178, 170, 0.1)', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 }}>
                                            <Text style={{ color: '#20B2AA', fontSize: 11, fontWeight: '600' }}>{t}</Text>
                                          </View>
                                        ))}
                                      </View>
                                    </View>
                                  )}

                                  {medicine.totalDays > 1 && (
                                    <Text style={[styles.medicineDetail, { color: '#95A5A6', fontSize: 11, marginTop: 4 }, medicine.completed && styles.completedText]}>
                                      Day {medicine.daysTaken + 1} of {medicine.totalDays} course
                                    </Text>
                                  )}
                                </View>
                              </TouchableOpacity>

                              {/* Undo Button */}
                              {(medicine.dosesTakenToday || 0) > 0 && (
                                <TouchableOpacity
                                  style={{ padding: 8, marginRight: 4 }}
                                  onPress={() => undoMedicineCompletion(medicine.id)}
                                >
                                  <Ionicons name="refresh-outline" size={20} color="#FFAA00" />
                                </TouchableOpacity>
                              )}

                              <View style={{ flexDirection: 'row' }}>
                                <TouchableOpacity
                                  style={styles.editIconContainer}
                                  onPress={() => startEditing(medicine)}
                                >
                                  <Ionicons name="create-outline" size={18} color="#20B2AA" />
                                </TouchableOpacity>
                                <TouchableOpacity
                                  style={[styles.editIconContainer, { marginLeft: 10 }]}
                                  onPress={() => deleteMedicine(medicine.id)}
                                >
                                  <Ionicons name="trash-outline" size={18} color="#FF4444" />
                                </TouchableOpacity>
                              </View>
                            </View>

                            <View style={{ marginTop: 10 }}>
                              {medicine.description && (
                                <View style={{ marginBottom: 8, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: 'rgba(0,0,0,0.05)' }}>
                                  <Text style={{ fontSize: 13, color: '#34495E', fontStyle: 'italic', lineHeight: 18 }}>
                                    "{medicine.description}"
                                  </Text>
                                  <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
                                    <Ionicons name="sparkles" size={10} color="#95A5A6" style={{ marginRight: 4 }} />
                                    <Text style={{ fontSize: 10, color: '#95A5A6' }}>
                                      AI generated content
                                    </Text>
                                  </View>
                                </View>
                              )}

                            </View>
                          </View>
                        );
                      })}
                    </View>

                    {imageUrl !== 'no-image' && (
                      <View style={styles.dismissCardContainer}>
                        <TouchableOpacity
                          style={styles.dismissCardButton}
                          onPress={() => dismissPrescription(medicines[0].media_id)}
                        >
                          <Ionicons name="eye-off-outline" size={16} color="#FFFFFF" style={{ marginRight: 8 }} />
                          <Text style={styles.dismissCardText}>Dismiss Prescription</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                ));
              })()
              }
            </View>
          </ScrollView >
        );

      case 'bloodtest':
        return (
          <ScrollView style={styles.content} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 100 }}>
            <View style={styles.trackerHeader}>
              <View>
                <Text style={styles.trackerTitle}>Blood Reports</Text>
                <Text style={styles.headerSubtitle}>Analyze your health trends</Text>
              </View>
            </View>
            {bloodTestReport ? renderBloodTestVisualization() : (
              <View style={styles.emptyState}>
                <Ionicons name="document-text-outline" size={48} color="#BDC3C7" style={styles.emptyIcon} />
                <Text style={styles.emptyText}>No reports yet</Text>
                <Text style={styles.emptySubtext}>Upload a blood test report to see analysis</Text>
                <TouchableOpacity
                  style={[styles.saveButton, { marginTop: 20, width: '100%' }]}
                  onPress={() => handlePick('file', 'blood_test')}
                >
                  <Text style={styles.saveButtonText}>Upload Report</Text>
                </TouchableOpacity>
              </View>
            )}
          </ScrollView>
        );
      case 'bmi':
        return renderBMICalculatorScreen();
      default:
        return (
          <View style={styles.content}>
            <Text style={styles.tabTitle}>{activeTabName.charAt(0).toUpperCase() + activeTabName.slice(1)}</Text>
            <Text style={styles.tabSubtitle}>Advanced features coming soon...</Text>
            <View style={styles.comingSoonCard}>
              <Ionicons name="rocket" size={40} color="#20B2AA" style={{ marginBottom: 16 }} />
              <Text style={styles.comingSoonText}>We're working on amazing features for this section!</Text>
            </View>
          </View>
        );
    }
  };

  const HistoryScreen = () => {
    return (
      <View style={styles.homeContainer}>
        <StatusBar style="light" />
        <View style={styles.header}>
          <View>
            <Text style={styles.headerTitle}>My Files</Text>
            <Text style={styles.headerSubtitle}>Gallery of your records</Text>
          </View>
          <TouchableOpacity
            style={styles.backButtonProfile}
            onPress={() => setCurrentScreen('home')}
          >
            <Text style={{ color: '#FFFFFF', fontWeight: 'bold' }}>Done</Text>
          </TouchableOpacity>
        </View>


        <View style={{ paddingHorizontal: 0, paddingTop: 10 }}>
          <SearchBar
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search records..."
          />
          <FilterChips
            items={['All', 'Prescription', 'Blood Test', 'Lab Report']}
            selectedItem={activeHistoryFilter}
            onSelect={setActiveHistoryFilter}
          />
        </View>

        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          {(() => {
            const filteredHistory = medicalHistory.filter(item => {
              const query = searchQuery.toLowerCase();
              // Try to find any searchable text: doctor name, hospital, report type
              const searchableText = [
                item.file_type,
                item.doctor_name,
                item.hospital_name,
                item.patient_info?.report_type,
                new Date(item.created_at).toLocaleDateString()
              ].filter(Boolean).join(' ').toLowerCase();

              const matchesSearch = searchableText.includes(query);
              if (!matchesSearch) return false;

              if (activeHistoryFilter === 'All') return true;
              if (activeHistoryFilter === 'Prescription') return item.file_type === 'prescription';
              if (activeHistoryFilter === 'Blood Test') return item.file_type === 'blood_test';
              if (activeHistoryFilter === 'Lab Report') return item.file_type === 'lab_report'; // Assuming this type might exist or be added
              return true;
            });

            if (filteredHistory.length === 0) {
              return (
                <View style={[styles.emptyState, { marginTop: 50 }]}>
                  <Ionicons name="search-outline" size={40} color="#BDC3C7" style={{ marginBottom: 16 }} />
                  <Text style={styles.emptyText}>No records found</Text>
                  <Text style={styles.emptySubtext}>Try adjusting your search or filters.</Text>
                </View>
              );
            }

            return (
              <View style={styles.historyGrid}>
                {filteredHistory.map((item, idx) => {
                  const date = new Date(item.created_at).toLocaleDateString('en-US', {
                    day: 'numeric',
                    month: 'short'
                  });
                  const isPrescription = item.file_type === 'prescription';
                  const fileUrl = item.file_path ? (item.file_path.startsWith('/') ? `${BASE_URL}${item.file_path}` : `${BASE_URL}/${item.file_path}`) : null;
                  const isPdf = item.file_path?.toLowerCase().endsWith('.pdf');

                  return (
                    <View
                      key={item.media_id || idx}
                      style={styles.gridItem}
                    >
                      <TouchableOpacity
                        style={{ flex: 1 }}
                        onPress={() => {
                          setPreviewImage(fileUrl);
                          setSelectedRecord(item);
                        }}
                      >
                        <View style={styles.gridImageContainer}>
                          {isPdf ? (
                            <View style={styles.pdfPlaceholder}>
                              <Ionicons name="document-text" size={40} color="#95A5A6" />
                              <Text style={styles.pdfText}>PDF</Text>
                            </View>
                          ) : (
                            <Image
                              source={{ uri: fileUrl || '' }}
                              style={styles.gridImage}
                              resizeMode="cover"
                            />
                          )}
                          <View style={[styles.gridTypeBadge, { backgroundColor: isPrescription ? '#20B2AA' : '#FF6B6B' }]}>
                            <Ionicons name={isPrescription ? 'medkit' : 'water'} size={12} color="#FFFFFF" />
                          </View>
                          <View style={styles.gridDateOverlay}>
                            <Text style={styles.gridDateText}>{date}</Text>
                          </View>
                        </View>
                      </TouchableOpacity>

                      <View style={[styles.gridLabel, { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingRight: 8 }]}>
                        <View style={{ flex: 1, marginRight: 4 }}>
                          <Text style={styles.gridTypeText} numberOfLines={1}>
                            {isPrescription ? (item.doctor_name && item.doctor_name !== 'Not Provided' ? `Dr. ${item.doctor_name}` : 'Prescription') : 'Blood Test'}
                          </Text>
                          {isPrescription && item.hospital_name && item.hospital_name !== 'Not Provided' ? (
                            <Text style={{ fontSize: 9, color: '#7F8C8D', marginTop: 1 }} numberOfLines={1}>{item.hospital_name}</Text>
                          ) : (
                            <Text style={{ fontSize: 10, color: '#95A5A6', marginTop: 2 }}>Click to view big</Text>
                          )}
                        </View>

                        <TouchableOpacity
                          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                          onPress={() => {
                            Alert.alert(
                              "Delete Record",
                              "Are you sure you want to delete this record?",
                              [
                                { text: "Cancel", style: "cancel" },
                                {
                                  text: "Delete",
                                  style: "destructive",
                                  onPress: async () => {
                                    try {
                                      setIsProcessing(true);
                                      await HistoryService.deleteMedicalRecord(item.media_id);
                                      // Refresh history
                                      const history = await HistoryService.getMedicalHistory(user.email);
                                      setMedicalHistory(history);
                                    } catch (error) {
                                      Alert.alert("Error", "Failed to delete record.");
                                    } finally {
                                      setIsProcessing(false);
                                    }
                                  }
                                }
                              ]
                            );
                          }}
                        >
                          <Ionicons name="trash-outline" size={18} color="#E74C3C" />
                        </TouchableOpacity>
                      </View>
                    </View>
                  );
                })}
              </View>
            );
          })()}
        </ScrollView>
      </View >
    );
  };

  const DailyChallengeScreen = () => {
    const daysInMonth = (year: number, month: number) => new Date(year, month + 1, 0).getDate();
    const firstDayOfMonth = (year: number, month: number) => new Date(year, month, 1).getDay();

    const year = calendarSelectedDate.getFullYear();
    const month = calendarSelectedDate.getMonth();
    const monthName = calendarSelectedDate.toLocaleString('default', { month: 'long' });

    const totalDays = daysInMonth(year, month);
    const startOffset = firstDayOfMonth(year, month);

    const prevMonth = () => {
      const d = new Date(calendarSelectedDate);
      d.setMonth(d.getMonth() - 1);
      setCalendarSelectedDate(d);
    };

    const nextMonth = () => {
      const d = new Date(calendarSelectedDate);
      d.setMonth(d.getMonth() + 1);
      setCalendarSelectedDate(d);
    };

    const days = [];
    for (let i = 0; i < startOffset; i++) days.push(null);
    for (let i = 1; i <= totalDays; i++) days.push(i);

    const currentStreak = calculateStreak();

    return (
      <View style={[styles.homeContainer, { backgroundColor: '#F8F9FA' }]}>
        <StatusBar style="dark" />
        <View style={[styles.header, { backgroundColor: 'transparent' }]}>
          <TouchableOpacity onPress={() => setCurrentScreen('home')}>
            <Ionicons name="arrow-back" size={24} color="#20B2AA" />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { fontSize: 20, color: '#20B2AA' }]}>Daily Challenge</Text>
          <View style={{ width: 24 }} />
        </View>

        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          {/* Trophy Section */}
          <View style={{ alignItems: 'center', marginVertical: 20 }}>
            <View style={{
              width: 110,
              height: 110,
              borderRadius: 55,
              backgroundColor: 'rgba(32, 178, 170, 0.05)',
              justifyContent: 'center',
              alignItems: 'center',
              borderWidth: 1.5,
              borderColor: 'rgba(32, 178, 170, 0.2)'
            }}>
              <Ionicons name="trophy" size={48} color="#FFD700" />
            </View>
            <View style={{ marginTop: 15, alignItems: 'center' }}>
              <Text style={{ color: '#7F8C8D', fontSize: 13, fontWeight: '600', letterSpacing: 1 }}>{year}</Text>
              <Text style={{ color: '#2C3E50', fontSize: 26, fontWeight: 'bold', marginTop: 2 }}>{monthName}</Text>
              <View style={{
                flexDirection: 'row',
                alignItems: 'center',
                backgroundColor: 'rgba(32, 178, 170, 0.1)',
                paddingHorizontal: 12,
                paddingVertical: 5,
                borderRadius: 20,
                marginTop: 10
              }}>
                <Ionicons name="flame" size={16} color="#FF4500" style={{ marginRight: 6 }} />
                <Text style={{ color: '#20B2AA', fontWeight: 'bold', fontSize: 13 }}>{currentStreak} Day Streak</Text>
              </View>
            </View>

            {/* Month Navigation */}
            <View style={{
              flexDirection: 'row',
              width: '100%',
              justifyContent: 'space-between',
              position: 'absolute',
              top: '40%',
              paddingHorizontal: 10
            }}>
              <TouchableOpacity onPress={prevMonth} style={{ padding: 10 }}>
                <Ionicons name="chevron-back" size={28} color="rgba(32, 178, 170, 0.4)" />
              </TouchableOpacity>
              <TouchableOpacity onPress={nextMonth} style={{ padding: 10 }}>
                <Ionicons name="chevron-forward" size={28} color="rgba(32, 178, 170, 0.4)" />
              </TouchableOpacity>
            </View>
          </View>

          {/* Calendar Card */}
          <View style={{
            backgroundColor: '#FFFFFF',
            borderRadius: 24,
            padding: 20,
            marginBottom: 25,
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.06,
            shadowRadius: 12,
            elevation: 4,
            borderWidth: 1,
            borderColor: '#F0F0F0'
          }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-around', marginBottom: 20 }}>
              {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
                <Text key={i} style={{ color: '#95A5A6', fontSize: 11, fontWeight: 'bold' }}>{d}</Text>
              ))}
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {days.map((day, idx) => {
                const dateStr = day ? new Date(year, month, day).toDateString() : '';
                // Ensure we never show "completed" for today in the calendar, 
                // consistent with delayed streak logic (streak only counts past days).
                const isToday = day && dateStr === new Date().toDateString();
                const progress = day ? streakHistory[dateStr] : null;
                const isCompleted = progress !== undefined && progress !== null;

                return (
                  <View key={idx} style={{
                    width: '14.28%',
                    aspectRatio: 1,
                    justifyContent: 'center',
                    alignItems: 'center',
                    marginBottom: 5
                  }}>
                    {day && (
                      <View style={[
                        { width: 34, height: 34, borderRadius: 17, justifyContent: 'center', alignItems: 'center' },
                        (isToday && !isCompleted) ? { backgroundColor: 'rgba(32, 178, 170, 0.1)', borderWidth: 1, borderColor: '#20B2AA' } : null
                      ]}>
                        {isCompleted ? (
                          <View style={{
                            width: 30,
                            height: 30,
                            borderRadius: 15,
                            backgroundColor: getProgressStyles(progress || 0).color + '20', // Subtle background
                            justifyContent: 'center',
                            alignItems: 'center',
                          }}>
                            <Text style={{ fontSize: 18 }}>{getProgressStyles(progress || 0).emoji}</Text>
                          </View>
                        ) : (
                          <Text style={{
                            color: isToday ? '#20B2AA' : '#2C3E50',
                            fontWeight: isToday ? 'bold' : '500',
                            fontSize: 14,
                            opacity: day ? 1 : 0
                          }}>{day}</Text>
                        )}
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          </View>

          {/* Action Button */}
          <TouchableOpacity style={{
            backgroundColor: '#20B2AA',
            paddingVertical: 16,
            borderRadius: 16,
            alignItems: 'center',
            marginBottom: 40,
            shadowColor: '#20B2AA',
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.2,
            shadowRadius: 8,
            elevation: 4
          }} onPress={() => setCurrentScreen('home')}>
            <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: 'bold' }}>Return to Dashboard</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>
    );
  };

  const HomeScreen = () => (
    <View style={styles.homeContainer}>
      <StatusBar style="light" />
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>MediScan</Text>
          <Text style={styles.headerSubtitle}>Dashboard</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <TouchableOpacity
            style={[styles.notificationButton, { marginRight: 15 }]}
            onPress={() => {
              setCalendarSelectedDate(new Date());
              setCurrentScreen('dailyChallenge');
            }}
          >
            <View style={styles.bellIconContainer}>
              <Ionicons name="calendar-outline" size={22} color="#20B2AA" />
            </View>
          </TouchableOpacity>
          <TouchableOpacity style={styles.notificationButton} onPress={() => {
            setShowNotificationHistory(true);
            setNotifications(0);
          }}>
            <Animated.View style={{ transform: [{ scale: notifications > 0 ? pulseAnim : 1 }] }}>
              <View style={styles.bellIconContainer}>
                <Ionicons name="notifications-outline" size={22} color="#20B2AA" />
              </View>
              {notifications > 0 && (
                <View style={styles.notificationBadge}>
                  <Text style={styles.badgeText}>{notifications}</Text>
                </View>
              )}
            </Animated.View>
          </TouchableOpacity>
        </View>
      </View>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={0}
      >
        {activeTab === 'home' ? HomeContent() : TabContent({ tab: activeTab })}
      </KeyboardAvoidingView>


      <SafeAreaView style={styles.bottomNav}>
        {[
          { key: 'home', icon: 'home', label: 'Home' },
          { key: 'tracker', icon: 'stats-chart', label: 'Tracker' },
          { key: 'bloodtest', icon: 'water', label: 'Blood' },
          { key: 'bmi', icon: 'calculator-outline', label: 'BMI' },
          { key: 'profile', icon: 'person', label: 'Profile' }
        ].map((tab) => (
          <TouchableOpacity
            key={tab.key}
            style={[styles.navItem, activeTab === tab.key && styles.activeNavItem]}
            onPress={() => setActiveTab(tab.key)}
          >
            <View style={[styles.navIconContainer, activeTab === tab.key && styles.activeNavIconContainer]}>
              <Ionicons
                name={tab.icon as any}
                style={[styles.navIcon, activeTab === tab.key && styles.activeNavIcon]}
              />
            </View>
            <Text style={[styles.navText, activeTab === tab.key && styles.activeNavText]}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        ))}
      </SafeAreaView>
    </View >
  );

  const renderGlobalModals = () => {
    console.log('Rendering global modals, isProcessing:', isProcessing);
    return (
      <>
        {/* Notification History Modal */}
        <Modal
          visible={showNotificationHistory}
          animationType="slide"
          transparent={true}
          onRequestClose={() => setShowNotificationHistory(false)}
        >
          <View style={styles.editModalOverlay}>
            <View style={[styles.editModalContent, { height: '85%', padding: 0, overflow: 'hidden' }]}>
              <View style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: 24,
                borderBottomWidth: 1,
                borderBottomColor: '#f0f0f0',
                backgroundColor: '#FFFFFF'
              }}>
                <View>
                  <Text style={{ fontSize: 22, fontWeight: 'bold', color: '#2C3E50' }}>Notifications</Text>
                  <Text style={{ fontSize: 13, color: '#7F8C8D', marginTop: 2 }}>{notificationHistory.length} messages captured</Text>
                </View>
                <TouchableOpacity
                  onPress={() => setShowNotificationHistory(false)}
                  style={{ backgroundColor: '#F8F9FA', padding: 8, borderRadius: 20 }}
                >
                  <Ionicons name="close" size={24} color="#2C3E50" />
                </TouchableOpacity>
              </View>

              {notificationHistory.length > 0 ? (
                <>
                  <ScrollView
                    contentContainerStyle={{ padding: 20 }}
                    showsVerticalScrollIndicator={false}
                  >
                    {notificationHistory.map((notif, idx) => {
                      const isSnoozed = notif.title.startsWith('Snoozed:');
                      const displayTitle = isSnoozed ? notif.title.replace('Snoozed: ', '').replace('Snoozed:', '') : notif.title;

                      const medId = notif.data?.medicineId;
                      return (
                        <TouchableOpacity
                          key={idx}
                          activeOpacity={0.7}
                          onPress={() => {
                            setShowNotificationHistory(false);
                            if (medId) {
                              setHighlightedMedicineId(medId);
                              setTimeout(() => setHighlightedMedicineId(null), 10000);
                            }
                            setActiveTab('tracker');
                            setCurrentScreen('home');
                          }}
                          style={{
                            backgroundColor: '#FFFFFF',
                            padding: 16,
                            borderRadius: 16,
                            marginBottom: 12,
                            borderWidth: 1,
                            borderColor: '#f0f0f0',
                            shadowColor: '#000',
                            shadowOffset: { width: 0, height: 2 },
                            shadowOpacity: 0.03,
                            shadowRadius: 5,
                            elevation: 1
                          }}
                        >
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6, alignItems: 'center' }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                              <View style={{ backgroundColor: isSnoozed ? 'rgba(255, 193, 7, 0.1)' : 'rgba(32, 178, 170, 0.1)', padding: 6, borderRadius: 8, marginRight: 10 }}>
                                <Ionicons name={isSnoozed ? "time" : "notifications"} size={16} color={isSnoozed ? "#FFC107" : "#20B2AA"} />
                              </View>
                              <View style={{ flex: 1 }}>
                                {isSnoozed && (
                                  <Text style={{ fontSize: 10, color: '#F39C12', fontWeight: 'bold', marginBottom: 2 }}>SNOOZED</Text>
                                )}
                                <Text style={{ fontWeight: 'bold', color: '#2C3E50', fontSize: 15 }} numberOfLines={1}>{displayTitle}</Text>
                              </View>
                            </View>
                            <Text style={{ fontSize: 11, color: '#BDC3C7', fontWeight: 'bold', marginLeft: 8 }}>{notif.time}</Text>
                          </View>
                          <Text style={{ color: '#5D6D7E', fontSize: 14, lineHeight: 20, marginLeft: 32 }}>{notif.body}</Text>
                          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 10 }}>
                            <Text style={{ fontSize: 10, color: '#BDC3C7' }}>{notif.date}</Text>
                          </View>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                  <TouchableOpacity
                    style={{
                      margin: 20,
                      padding: 16,
                      backgroundColor: '#FFEEEE',
                      borderRadius: 12,
                      alignItems: 'center',
                      borderWidth: 1,
                      borderColor: '#FFDADA'
                    }}
                    onPress={clearNotificationHistory}
                  >
                    <Text style={{ color: '#FF4444', fontWeight: 'bold' }}>Clear All Messages</Text>
                  </TouchableOpacity>
                </>
              ) : (
                <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 40 }}>
                  <View style={{
                    width: 100,
                    height: 100,
                    borderRadius: 50,
                    backgroundColor: '#F8F9FA',
                    justifyContent: 'center',
                    alignItems: 'center',
                    marginBottom: 20
                  }}>
                    <Ionicons name="notifications-off-outline" size={50} color="#D1D5DB" />
                  </View>
                  <Text style={{ fontSize: 18, color: '#2C3E50', fontWeight: 'bold' }}>Inbox is empty</Text>
                  <Text style={{ fontSize: 14, color: '#7F8C8D', textAlign: 'center', marginTop: 10, lineHeight: 20 }}>
                    When you receive medicine reminders, they will appear here for your reference.
                  </Text>
                </View>
              )}
            </View>
          </View>
        </Modal>

        {/* Image Preview Modal */}
        {previewImage && (
          <Modal
            visible={!!previewImage}
            transparent={true}
            animationType="fade"
            onRequestClose={() => { setPreviewImage(null); setSelectedRecord(null); }}
          >
            <View style={styles.imagePreviewOverlay}>
              <TouchableOpacity
                style={styles.imagePreviewClose}
                onPress={() => { setPreviewImage(null); setSelectedRecord(null); }}
              >
                <Ionicons name="close" size={28} color="#FFFFFF" />
              </TouchableOpacity>

              <View style={{ flex: 1, width: '100%', justifyContent: 'center' }}>
                <ImageViewer
                  imageUrls={
                    selectedRecord?.pages?.length > 0
                      ? selectedRecord.pages.map((p: string) => ({ url: p.startsWith('/') ? `${BASE_URL}${p}` : `${BASE_URL}/${p}` }))
                      : [{ url: previewImage || '' }]
                  }
                  enableSwipeDown={true}
                  onSwipeDown={() => { setPreviewImage(null); setSelectedRecord(null); }}
                  renderIndicator={(currentIndex, allSize) => (
                    <View style={{ position: 'absolute', top: 40, width: '100%', alignItems: 'center', zIndex: 10 }}>
                      <Text style={{ color: '#fff', fontSize: 16, fontWeight: 'bold' }}>{currentIndex} / {allSize}</Text>
                    </View>
                  )}
                  backgroundColor="transparent"
                />
              </View>

              {selectedRecord && (
                <View style={styles.previewMetadataContainer}>
                  <View style={styles.previewHeaderRow}>
                    <View>
                      <Text style={styles.previewDateText}>
                        {new Date(selectedRecord.created_at).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' })}
                      </Text>
                      <Text style={styles.previewTypeText}>
                        {selectedRecord.file_type === 'prescription' ? 'Medical Prescription' : 'Blood Test Report'}
                      </Text>
                    </View>
                    <Ionicons
                      name={selectedRecord.file_type === 'prescription' ? "document-text" : "flask"}
                      size={24}
                      color="#20B2AA"
                    />
                  </View>

                  {selectedRecord.file_type === 'prescription' && selectedRecord.medicines && selectedRecord.medicines.length > 0 && (
                    <View style={styles.previewDetailsSection}>
                      <Text style={styles.previewSectionTitle}>Extracted Medicines</Text>
                      {selectedRecord.medicines.map((med: any, i: number) => (
                        <View key={i} style={styles.previewMedItem}>
                          <View style={styles.previewMedIcon}>
                            <Ionicons name="medical" size={16} color="#20B2AA" />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.previewMedName}>{med.name}</Text>
                            <Text style={styles.previewMedInfo}>
                              {med.dosage || 'No dosage'} • {med.frequency || 'No frequency'}
                            </Text>
                          </View>
                        </View>
                      ))}
                    </View>
                  )}

                  {(selectedRecord.doctor_name || selectedRecord.hospital_name) && (
                    <View style={styles.previewInfoFooter}>
                      {selectedRecord.doctor_name && selectedRecord.doctor_name !== 'Not Provided' && (
                        <View style={styles.previewFooterRow}>
                          <Ionicons name="person-circle-outline" size={16} color="#7F8C8D" />
                          <Text style={styles.previewFooterText}>Dr. {selectedRecord.doctor_name}</Text>
                        </View>
                      )}
                      {selectedRecord.hospital_name && selectedRecord.hospital_name !== 'Not Provided' && (
                        <View style={styles.previewFooterRow}>
                          <Ionicons name="business-outline" size={16} color="#7F8C8D" />
                          <Text style={styles.previewFooterText}>{selectedRecord.hospital_name}</Text>
                        </View>
                      )}
                    </View>
                  )}
                </View>
              )}
              <Text style={styles.imagePreviewHint}>Pinch to zoom • Swipe down or tap ✕ to close</Text>
            </View>
          </Modal>
        )}

        {/* Age Prompt Modal */}
        {
          showAgeModal && (
            <Modal
              visible={showAgeModal}
              transparent={true}
              animationType="fade"
              onRequestClose={() => {
                setShowAgeModal(false);
                setCurrentScreen('review');
              }}
            >
              <View style={styles.editModalOverlay}>
                <View style={styles.editModalContent}>
                  <View style={{ alignItems: 'center', marginBottom: 20 }}>
                    <View style={[styles.scanIconContainer, { backgroundColor: 'rgba(32, 178, 170, 0.1)', width: 60, height: 60, borderRadius: 30 }]}>
                      <Ionicons name="person-outline" size={32} color="#20B2AA" />
                    </View>
                    <Text style={styles.editModalTitle}>Patient Details</Text>
                    <Text style={[styles.cardSubtitle, { textAlign: 'center' }]}>Please enter the details of the person this prescription is for.</Text>
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>Patient Name</Text>
                    <TextInput
                      style={styles.textInput}
                      placeholder="e.g. John Doe"
                      value={patientName}
                      onChangeText={setPatientName}
                    />
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>Age (Years)</Text>
                    <TextInput
                      style={[styles.textInput, { fontSize: 24, textAlign: 'center', fontWeight: 'bold' }]}
                      placeholder="e.g. 25"
                      keyboardType="number-pad"
                      value={patientAge}
                      onChangeText={setPatientAge}
                    />
                  </View>

                  <View style={[styles.editModalButtons, { marginTop: 10 }]}>
                    <TouchableOpacity
                      style={[styles.modalButton, styles.editCancelButton]}
                      onPress={() => {
                        setShowAgeModal(false);
                        setCurrentScreen('review');
                      }}
                    >
                      <Text style={styles.editCancelButtonText}>Skip</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.modalButton, styles.editSaveButton]}
                      onPress={() => {
                        setShowAgeModal(false);
                        setCurrentScreen('review');
                      }}
                    >
                      <Text style={styles.editSaveButtonText}>Confirm</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            </Modal>
          )
        }

        {/* Rating Modal */}
        {
          showRatingModal && (
            <Modal
              visible={showRatingModal}
              transparent={true}
              animationType="fade"
              onRequestClose={() => {
                setShowRatingModal(false);
                setUserRating(0);
              }}
            >
              <View style={styles.ratingModalOverlay}>
                <View style={styles.ratingModalContent}>
                  <Text style={styles.ratingModalTitle}>Rate MediScan</Text>
                  <Text style={styles.ratingModalSubtitle}>How was your experience?</Text>

                  <View style={styles.starsContainer}>
                    {[1, 2, 3, 4, 5].map((star) => (
                      <TouchableOpacity
                        key={star}
                        onPress={() => setUserRating(star)}
                        style={styles.starButton}
                      >
                        <Ionicons
                          name={userRating >= star ? "star" : "star-outline"}
                          size={30}
                          color={userRating >= star ? "#FFD700" : "#95A5A6"}
                        />
                      </TouchableOpacity>
                    ))}
                  </View>

                  <View style={styles.ratingButtons}>
                    <TouchableOpacity
                      style={[styles.ratingButton, styles.ratingCancelButton]}
                      onPress={() => {
                        setShowRatingModal(false);
                        setUserRating(0);
                      }}
                    >
                      <Text style={styles.ratingCancelText}>Cancel</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.ratingButton, styles.ratingSubmitButton, userRating === 0 && styles.disabledButton]}
                      disabled={userRating === 0}
                      onPress={() => {
                        Alert.alert('Thank You!', 'Your feedback helps us improve MediScan.');
                        setShowRatingModal(false);
                        setUserRating(0);
                      }}
                    >
                      <Text style={styles.ratingSubmitText}>Submit</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            </Modal>
          )
        }

        {
          showFrequencyOptions && (
            <Modal
              visible={showFrequencyOptions}
              transparent={true}
              animationType="slide"
              onRequestClose={() => setShowFrequencyOptions(false)}
            >
              <View style={styles.reminderModal}>
                <View style={styles.reminderContainer}>
                  <Text style={styles.reminderTitle}>Select Frequency</Text>
                  <View style={styles.reminderOptions}>
                    {['1', '2', '3'].map((option) => (
                      <TouchableOpacity
                        key={option}
                        style={styles.reminderOption}
                        onPress={() => {
                          const isSelected = selectedFrequencies.includes(option);
                          if (isSelected) {
                            setSelectedFrequencies(selectedFrequencies.filter(f => f !== option));
                          } else {
                            setSelectedFrequencies([...selectedFrequencies, option]);
                          }
                        }}
                      >
                        <View style={[styles.reminderCheckbox, selectedFrequencies.includes(option) && styles.reminderChecked]}>
                          {selectedFrequencies.includes(option) && <Ionicons name="checkmark" size={14} color="#FFFFFF" />}
                        </View>
                        <Text style={styles.reminderOptionText}>{option} time{option !== '1' ? 's' : ''} daily</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <TouchableOpacity
                    style={styles.reminderConfirm}
                    onPress={() => {
                      setFrequency(selectedFrequencies.map(f => f + ' time' + (f !== '1' ? 's' : '') + ' daily').join(', '));
                      setShowFrequencyOptions(false);
                    }}
                  >
                    <Text style={styles.reminderConfirmText}>Confirm</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.reminderCancel}
                    onPress={() => setShowFrequencyOptions(false)}
                  >
                    <Text style={styles.reminderCancelText}>Cancel</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </Modal>
          )
        }

        {
          showEditModal && editingMedicine && (
            <Modal
              visible={showEditModal}
              transparent={true}
              animationType="fade"
              onRequestClose={() => setShowEditModal(false)}
            >
              <View style={styles.editModalOverlay}>
                <View style={styles.editModalContent}>
                  <Text style={styles.editModalTitle}>Edit Medicine</Text>

                  <ScrollView style={{ maxHeight: 400 }}>
                    <View style={styles.inputGroup}>
                      <Text style={styles.inputLabel}>Medicine Name</Text>
                      <TextInput
                        style={styles.textInput}
                        value={editingMedicine.name}
                        onChangeText={(text) => setEditingMedicine({ ...editingMedicine, name: text })}
                      />
                    </View>

                    <View style={styles.inputGroup}>
                      <Text style={styles.inputLabel}>Frequency</Text>
                      <TextInput
                        style={styles.textInput}
                        value={editingMedicine.frequency}
                        onChangeText={(text) => {
                          const freqStr = text.toLowerCase();

                          // Smart Pattern Matching for 1-0-1, etc.
                          let customTimes: string[] | null = null;
                          if (freqStr.includes('1-0-1')) customTimes = ['09:00 AM', '09:00 PM'];
                          else if (freqStr.includes('1-1-1')) customTimes = ['09:00 AM', '01:00 PM', '09:00 PM'];
                          else if (freqStr.includes('0-1-0')) customTimes = ['01:00 PM'];
                          else if (freqStr.includes('1-0-0')) customTimes = ['09:00 AM'];
                          else if (freqStr.includes('0-0-1')) customTimes = ['09:00 PM'];
                          else if (freqStr.includes('0-1-1')) customTimes = ['01:00 PM', '09:00 PM'];
                          else if (freqStr.includes('1-1-0')) customTimes = ['09:00 AM', '01:00 PM'];

                          if (customTimes) {
                            setEditingMedicine({
                              ...editingMedicine,
                              frequency: text,
                              totalDosesDaily: customTimes.length,
                              customReminderTimes: customTimes
                            });
                            return;
                          }

                          let totalDoses = 1;

                          const patternMatch = freqStr.match(/(\d+)[-+\s/]+(\d+)(?:[-+\s/]+(\d+))?(?:[-+\s/]+(\d+))?/);
                          if (patternMatch) {
                            totalDoses = patternMatch.slice(1).filter(Boolean).reduce((sum: number, val: string) => sum + parseInt(val), 0);
                          } else if (freqStr.includes('4') || freqStr.includes('four')) totalDoses = 4;
                          else if (freqStr.includes('3') || freqStr.includes('three') || freqStr.includes('thrice')) totalDoses = 3;
                          else if (freqStr.includes('2') || freqStr.includes('two') || freqStr.includes('twice')) totalDoses = 2;
                          else if (freqStr.includes('1') || freqStr.includes('once')) totalDoses = 1;
                          else {
                            const numMatch = freqStr.match(/(\d+)/);
                            if (numMatch) totalDoses = parseInt(numMatch[1]);
                          }

                          let newTimes = [...(editingMedicine.customReminderTimes || [])];
                          if (newTimes.length < totalDoses) {
                            const needed = totalDoses - newTimes.length;
                            const defaultTimesMap: any = {
                              1: ['09:00 AM'],
                              2: ['09:00 AM', '09:00 PM'],
                              3: ['09:00 AM', '12:00 PM', '09:00 PM'],
                              4: ['09:00 AM', '01:00 PM', '06:00 PM', '10:00 PM']
                            };
                            const defaults = defaultTimesMap[totalDoses] || Array.from({ length: totalDoses }, () => '09:00 AM');
                            // Append from defaults if possible, otherwise just append empty
                            for (let i = 0; i < needed; i++) {
                              newTimes.push(defaults[newTimes.length] || '09:00 AM');
                            }
                          } else if (newTimes.length > totalDoses) {
                            newTimes = newTimes.slice(0, totalDoses);
                          }

                          setEditingMedicine({
                            ...editingMedicine,
                            frequency: text,
                            totalDosesDaily: totalDoses,
                            customReminderTimes: newTimes
                          });
                        }}
                        placeholder="e.g. 3 times a day"
                      />
                    </View>

                    <View style={styles.inputGroup}>
                      <Text style={styles.inputLabel}>Dosage</Text>
                      <TextInput
                        style={styles.textInput}
                        value={editingMedicine.dosage}
                        onChangeText={(text) => setEditingMedicine({ ...editingMedicine, dosage: text })}
                        placeholder="e.g. 1 tablet"
                      />
                    </View>

                    <View style={styles.inputGroup}>
                      <Text style={styles.inputLabel}>Instructions</Text>
                      <TextInput
                        style={styles.textInput}
                        value={editingMedicine.instructions}
                        onChangeText={(text) => setEditingMedicine({ ...editingMedicine, instructions: text })}
                        placeholder="e.g. after food"
                      />
                    </View>

                    <View style={styles.inputGroup}>
                      <Text style={styles.inputLabel}>Reminder Times</Text>
                      <View style={styles.remindersList}>
                        {(editingMedicine.customReminderTimes || ['08:00 AM']).map((time: string, index: number) => (
                          <View key={index} style={styles.reminderRow}>
                            <TouchableOpacity
                              style={styles.timeSelectButton}
                              onPress={() => {
                                let h = 8, m = 0, p = 'AM';
                                if (time && time.trim() !== '') {
                                  const [t_part, p_part] = time.split(' ');
                                  [h, m] = t_part.split(':').map(Number);
                                  p = p_part || 'AM';
                                } else {
                                  const now = new Date();
                                  h = now.getHours();
                                  m = Math.floor(now.getMinutes() / 5) * 5;
                                  p = h >= 12 ? 'PM' : 'AM';
                                  if (h > 12) h -= 12;
                                  if (h === 0) h = 12;
                                }
                                setSelectedHour(h);
                                setSelectedMinute(m);
                                setSelectedPeriod(p);
                                setShowTimePicker({ type: 'edit', index });
                              }}
                            >
                              <Text style={styles.timeSelectText}>{time || 'Set Time'}</Text>
                            </TouchableOpacity>
                            {index > 0 && (
                              <TouchableOpacity
                                style={styles.removeReminder}
                                onPress={() => {
                                  const newTimes = [...(editingMedicine.customReminderTimes || [])];
                                  newTimes.splice(index, 1);
                                  const newCount = newTimes.length;
                                  setEditingMedicine({
                                    ...editingMedicine,
                                    customReminderTimes: newTimes,
                                    frequency: `${newCount} time${newCount !== 1 ? 's' : ''} a day`,
                                    totalDosesDaily: newCount
                                  });
                                }}
                              >
                                <Text style={styles.removeReminderText}>✕</Text>
                              </TouchableOpacity>
                            )}
                          </View>
                        ))}
                        <TouchableOpacity
                          style={styles.addReminderButton}
                          onPress={() => {
                            const currentTimes = editingMedicine.customReminderTimes || [''];
                            const newTimes = [...currentTimes, ''];
                            const newCount = newTimes.length;
                            setEditingMedicine({
                              ...editingMedicine,
                              customReminderTimes: newTimes,
                              frequency: `${newCount} time${newCount !== 1 ? 's' : ''} a day`,
                              totalDosesDaily: newCount
                            });
                          }}
                        >
                          <Text style={styles.addReminderText}>+ Add Time Slot</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  </ScrollView>

                  <View style={styles.editModalButtons}>
                    <TouchableOpacity
                      style={[styles.modalButton, styles.editCancelButton]}
                      onPress={() => setShowEditModal(false)}
                    >
                      <Text style={styles.editCancelButtonText}>Cancel</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.modalButton, styles.editSaveButton]}
                      onPress={saveEdit}
                    >
                      <Text style={styles.editSaveButtonText}>Save Changes</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            </Modal>
          )
        }

        {
          showReminderOptions && (
            <Modal
              visible={showReminderOptions}
              transparent={true}
              animationType="slide"
              onRequestClose={() => setShowReminderOptions(false)}
            >
              <View style={styles.reminderModal}>
                <View style={styles.reminderContainer}>
                  <Text style={styles.reminderTitle}>Select Reminder Time</Text>
                  <View style={styles.reminderOptions}>
                    {['Morning', 'Afternoon', 'Evening'].map((option) => (
                      <TouchableOpacity
                        key={option}
                        style={styles.reminderOption}
                        onPress={() => {
                          const isSelected = selectedReminders.includes(option);
                          if (isSelected) {
                            setSelectedReminders(selectedReminders.filter(r => r !== option));
                          } else {
                            setSelectedReminders([...selectedReminders, option]);
                          }
                        }}
                      >
                        <View style={[styles.reminderCheckbox, selectedReminders.includes(option) && styles.reminderChecked]}>
                          {selectedReminders.includes(option) && <Ionicons name="checkmark" size={14} color="#FFFFFF" />}
                        </View>
                        <Text style={styles.reminderOptionText}>{option}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <TouchableOpacity
                    style={styles.reminderConfirm}
                    onPress={() => {
                      setReminder(selectedReminders.join(', '));
                      setShowReminderOptions(false);
                    }}
                  >
                    <Text style={styles.reminderConfirmText}>Confirm</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.reminderCancel}
                    onPress={() => setShowReminderOptions(false)}
                  >
                    <Text style={styles.reminderCancelText}>Cancel</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </Modal>
          )
        }

        {
          showTimePicker !== null && (
            <Modal
              visible={showTimePicker !== null}
              transparent={true}
              animationType="slide"
              onRequestClose={() => setShowTimePicker(null)}
            >
              <View style={styles.timePickerModal}>
                <View style={styles.timePickerContainer}>
                  <Text style={styles.timePickerTitle}>Set Reminder Time</Text>

                  <View style={styles.timePickerRow}>
                    <View style={styles.timePicker}>
                      <Text style={styles.timeLabel}>Hour</Text>
                      <ScrollView style={styles.timeScroll} showsVerticalScrollIndicator={false}>
                        {Array.from({ length: 12 }, (_, i) => i + 1).map(hour => (
                          <TouchableOpacity
                            key={hour}
                            style={[styles.timeOption, selectedHour === hour && styles.selectedTimeOption]}
                            onPress={() => setSelectedHour(hour)}
                          >
                            <Text style={[styles.timeOptionText, selectedHour === hour && styles.selectedTimeOptionText]}>
                              {hour.toString().padStart(2, '0')}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </ScrollView>
                    </View>

                    <View style={styles.timePicker}>
                      <Text style={styles.timeLabel}>Minute</Text>
                      <ScrollView style={styles.timeScroll} showsVerticalScrollIndicator={false}>
                        {Array.from({ length: 12 }, (_, i) => i * 5).map(minute => (
                          <TouchableOpacity
                            key={minute}
                            style={[styles.timeOption, selectedMinute === minute && styles.selectedTimeOption]}
                            onPress={() => setSelectedMinute(minute)}
                          >
                            <Text style={[styles.timeOptionText, selectedMinute === minute && styles.selectedTimeOptionText]}>
                              {minute.toString().padStart(2, '0')}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </ScrollView>
                    </View>

                    <View style={styles.timePicker}>
                      <Text style={styles.timeLabel}>Period</Text>
                      <ScrollView style={styles.timeScroll} showsVerticalScrollIndicator={false}>
                        {['AM', 'PM'].map(period => (
                          <TouchableOpacity
                            key={period}
                            style={[styles.timeOption, selectedPeriod === period && styles.selectedTimeOption]}
                            onPress={() => setSelectedPeriod(period)}
                          >
                            <Text style={[styles.timeOptionText, selectedPeriod === period && styles.selectedTimeOptionText]}>
                              {period}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </ScrollView>
                    </View>
                  </View>

                  <View style={styles.timePickerButtons}>
                    <TouchableOpacity
                      style={styles.timePickerCancel}
                      onPress={() => setShowTimePicker(null)}
                    >
                      <Text style={styles.timePickerCancelText}>Cancel</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.timePickerConfirm}
                      onPress={() => {
                        const timeString = `${selectedHour.toString().padStart(2, '0')}:${selectedMinute.toString().padStart(2, '0')} ${selectedPeriod}`;
                        if (showTimePicker) {
                          if (showTimePicker.type === 'edit') {
                            const newTimes = [...(editingMedicine.customReminderTimes || [])];
                            newTimes[showTimePicker.index] = timeString;
                            setEditingMedicine({ ...editingMedicine, customReminderTimes: newTimes });
                          } else {
                            const newTimes = [...addCustomTimes];
                            newTimes[showTimePicker.index] = timeString;
                            setAddCustomTimes(newTimes);
                          }
                        }
                        setShowTimePicker(null);
                      }}
                    >
                      <Text style={styles.timePickerConfirmText}>Set Time</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            </Modal>
          )
        }

        {/* Processing Modal */}
        <Modal transparent visible={isProcessing} animationType="fade">
          <View style={styles.processingOverlay}>
            <View style={styles.processingCard}>
              <ActivityIndicator size="large" color="#20B2AA" />
              <Text style={styles.processingText}>{processingMessage}</Text>
              <Text style={styles.processingSubtext}>This may take a few seconds</Text>
              {(processingMessage.toLowerCase().includes('prescription') ||
                processingMessage.toLowerCase().includes('blood') ||
                processingMessage.toLowerCase().includes('analyzing') ||
                processingMessage.toLowerCase().includes('scanning')) && (
                  <TouchableOpacity
                    style={{ marginTop: 20, paddingVertical: 8, paddingHorizontal: 16, backgroundColor: '#E0F2F1', borderRadius: 8 }}
                    onPress={() => {
                      isBackgroundProcessing.current = true;
                      setIsProcessing(false);
                    }}
                  >
                    <Text style={{ color: '#009688', fontWeight: 'bold', fontSize: 14 }}>Minimize</Text>
                  </TouchableOpacity>
                )}
            </View>
          </View>
        </Modal>
        {
          showFoodModal && (
            <Modal
              visible={showFoodModal}
              transparent={true}
              animationType="slide"
              onRequestClose={() => setShowFoodModal(false)}
            >
              <View style={styles.reminderModal}>
                <View style={[styles.reminderContainer, { maxHeight: '80%' }]}>
                  <View style={{ marginBottom: 20 }}>
                    <Text style={styles.reminderTitle}>Dietary Recommendations</Text>
                  </View>

                  <ScrollView showsVerticalScrollIndicator={false}>
                    <View style={{ marginBottom: 24, padding: 16, backgroundColor: 'rgba(32, 178, 170, 0.05)', borderRadius: 12 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
                        <Ionicons name="sparkles" size={20} color="#20B2AA" style={{ marginRight: 10 }} />
                        <Text style={{ fontSize: 16, fontWeight: 'bold', color: '#2C3E50' }}>AI Dietary Recommendations</Text>
                      </View>

                      {bloodTestReport?.dietary_advice ? (
                        (() => {
                          try {
                            let advice = bloodTestReport.dietary_advice;
                            // If it's a string, try to parse it
                            if (typeof advice === 'string') {
                              try {
                                advice = JSON.parse(advice);
                              } catch (e) {
                                // If parsing failed, treat it as a plain text string
                                return <Text style={{ fontSize: 15, color: '#34495E', lineHeight: 22 }}>{advice}</Text>;
                              }
                            }

                            // If we have an object with keys, render it nicely
                            if (advice && typeof advice === 'object' && (advice.veg || advice.non_veg)) {
                              return (
                                <View>
                                  {advice.veg && advice.veg.length > 0 && (
                                    <View style={{ marginBottom: 16 }}>
                                      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
                                        <Text style={{ fontSize: 18, marginRight: 8 }}>🥬</Text>
                                        <Text style={{ fontSize: 16, fontWeight: 'bold', color: '#27AE60' }}>Vegetarian</Text>
                                      </View>
                                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                                        {advice.veg.map((item: string, idx: number) => (
                                          <View key={idx} style={{ backgroundColor: '#E8F5E9', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 }}>
                                            <Text style={{ color: '#27AE60', fontWeight: '500' }}>{item}</Text>
                                          </View>
                                        ))}
                                      </View>
                                    </View>
                                  )}

                                  {advice.non_veg && advice.non_veg.length > 0 && (
                                    <View>
                                      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
                                        <Text style={{ fontSize: 18, marginRight: 8 }}>🍗</Text>
                                        <Text style={{ fontSize: 16, fontWeight: 'bold', color: '#C0392B' }}>Non-Vegetarian</Text>
                                      </View>
                                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                                        {advice.non_veg.map((item: string, idx: number) => (
                                          <View key={idx} style={{ backgroundColor: '#FFEBEE', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 }}>
                                            <Text style={{ color: '#C0392B', fontWeight: '500' }}>{item}</Text>
                                          </View>
                                        ))}
                                      </View>
                                    </View>
                                  )}
                                </View>
                              );
                            }

                            // If it's an object but not our expected format, don't render it directly
                            if (advice && typeof advice === 'object') {
                              return <Text style={{ fontSize: 15, color: '#34495E', lineHeight: 22 }}>{JSON.stringify(advice)}</Text>;
                            }

                            // Fallback for anything else
                            return <Text style={{ fontSize: 15, color: '#34495E', lineHeight: 22 }}>{String(advice)}</Text>;
                          } catch (e) {
                            return <Text style={{ fontSize: 15, color: '#34495E', lineHeight: 22 }}>No recommendations available.</Text>;
                          }
                        })()
                      ) : (
                        <View style={{ alignItems: 'center', paddingVertical: 20 }}>
                          <Ionicons name="checkmark-circle-outline" size={60} color="#27AE60" style={{ marginBottom: 10 }} />
                          <Text style={{ fontSize: 18, fontWeight: 'bold', color: '#2C3E50' }}>All Parameters Normal!</Text>
                          <Text style={{ textAlign: 'center', color: '#7F8C8D', marginTop: 10 }}>
                            Your blood levels are in the healthy range. Maintain a balanced diet of fruits, vegetables, and proteins to stay healthy.
                          </Text>
                        </View>
                      )}
                    </View>

                    <View style={{ marginTop: 10, padding: 12, backgroundColor: '#FFF9C4', borderRadius: 8, borderLeftWidth: 4, borderLeftColor: '#FBC02D' }}>
                      <Text style={{ fontSize: 12, color: '#7F8C8D', fontStyle: 'italic' }}>
                        <Text style={{ fontWeight: 'bold', color: '#FBC02D' }}>Disclaimer: </Text>
                        These suggestions are generated by AI for informational purposes. Please consult a qualified doctor before making significant changes to your diet.
                      </Text>
                    </View>
                  </ScrollView>

                  <TouchableOpacity
                    style={[styles.saveButton, { marginTop: 20, flex: 0, width: '100%' }]}
                    onPress={() => setShowFoodModal(false)}
                  >
                    <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '600' }}>Back</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </Modal>
          )
        }

        {
          showEmergencyModal && (
            <Modal
              visible={showEmergencyModal}
              transparent={true}
              animationType="slide"
              onRequestClose={() => setShowEmergencyModal(false)}
            >
              <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.editModalOverlay}>
                <View style={[styles.editModalContent, { maxHeight: '90%' }]}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
                    <Text style={styles.formTitle}>Emergency Contact</Text>
                    <TouchableOpacity onPress={() => setShowEmergencyModal(false)}>
                      <Ionicons name="close" size={24} color="#7F8C8D" />
                    </TouchableOpacity>
                  </View>

                  <ScrollView showsVerticalScrollIndicator={false}>
                    <View style={{ gap: 16 }}>
                      <View>
                        <Text style={[styles.detailInfoLabel, { marginBottom: 8 }]}>Contact Name</Text>
                        <TextInput
                          style={styles.formInput}
                          value={emergencyName}
                          onChangeText={setEmergencyName}
                          placeholder="e.g. Spouse, Parent"
                        />
                      </View>

                      <View>
                        <Text style={[styles.detailInfoLabel, { marginBottom: 8 }]}>Email Address</Text>
                        <TextInput
                          style={styles.formInput}
                          value={emergencyEmail}
                          onChangeText={setEmergencyEmail}
                          keyboardType="email-address"
                          placeholder="e.g. emergency@example.com"
                          autoCapitalize="none"
                        />
                      </View>

                      <TouchableOpacity
                        style={[styles.saveButton, { height: 55, justifyContent: 'center' }]}
                        onPress={async () => {
                          if (!email) return;
                          try {
                            const updated = await AuthService.updateUser(email, {
                              emergency_contact_name: emergencyName,
                              emergency_contact_email: emergencyEmail
                            });
                            setUser(updated); // Update local user
                            await AsyncStorage.setItem('userData', JSON.stringify(updated));
                            Alert.alert('Success', 'Emergency contact updated');
                            setShowEmergencyModal(false);
                          } catch (e) {
                            Alert.alert('Error', 'Failed to update contact');
                          }
                        }}
                      >
                        <Text style={styles.saveButtonText}>Save Details</Text>
                      </TouchableOpacity>
                    </View>
                  </ScrollView>
                </View>
              </KeyboardAvoidingView>
            </Modal>
          )
        }

        {
          showNameEditModal && (
            <Modal
              visible={showNameEditModal}
              transparent={true}
              animationType="slide"
              onRequestClose={() => setShowNameEditModal(false)}
            >
              <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.editModalOverlay}>
                <View style={styles.editModalContent}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
                    <Text style={styles.formTitle}>Edit Name</Text>
                    <TouchableOpacity onPress={() => setShowNameEditModal(false)}>
                      <Ionicons name="close" size={24} color="#7F8C8D" />
                    </TouchableOpacity>
                  </View>

                  <View style={{ gap: 16 }}>
                    <View>
                      <Text style={[styles.detailInfoLabel, { marginBottom: 8 }]}>Your Name</Text>
                      <TextInput
                        style={styles.formInput}
                        value={editName}
                        onChangeText={setEditName}
                        placeholder="Enter your name"
                        autoFocus
                      />
                    </View>

                    <TouchableOpacity
                      style={[styles.saveButton, { flex: 0, height: 55, justifyContent: 'center' }]}
                      onPress={async () => {
                        if (!editName.trim()) {
                          Alert.alert('Error', 'Name cannot be empty');
                          return;
                        }
                        if (!email) return;
                        try {
                          setIsProcessing(true);
                          setProcessingMessage('Updating name...');
                          const updated = await AuthService.updateUser(email, {
                            name: editName.trim()
                          });
                          setUser(updated);
                          setUsername(updated.name);
                          await AsyncStorage.setItem('userData', JSON.stringify(updated));
                          Alert.alert('Success', 'Name updated successfully');
                          setShowNameEditModal(false);
                        } catch (e) {
                          Alert.alert('Error', 'Failed to update name');
                        } finally {
                          setIsProcessing(false);
                        }
                      }}
                    >
                      <Text style={styles.saveButtonText}>Save Changes</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </KeyboardAvoidingView>
            </Modal>
          )
        }
        {
          showAlarmSoundModal && (
            <Modal
              visible={showAlarmSoundModal}
              transparent={true}
              animationType="slide"
              onRequestClose={() => setShowAlarmSoundModal(false)}
            >
              <View style={styles.reminderModal}>
                <View style={styles.reminderContainer}>
                  <Text style={styles.reminderTitle}>Alarm Sound</Text>

                  <TouchableOpacity
                    style={[styles.reminderOption, !alarmToneUri && { backgroundColor: 'rgba(32, 178, 170, 0.1)', borderColor: '#20B2AA' }]}
                    onPress={handleResetAlarmTone}
                  >
                    <View style={[styles.reminderCheckbox, !alarmToneUri && styles.reminderChecked]}>
                      {!alarmToneUri && <Ionicons name="checkmark" size={14} color="#FFFFFF" />}
                    </View>
                    <Text style={styles.reminderOptionText}>Default Sound</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.reminderOption, !!alarmToneUri && { backgroundColor: 'rgba(32, 178, 170, 0.1)', borderColor: '#20B2AA' }]}
                    onPress={handlePickAlarmTone}
                  >
                    <View style={[styles.reminderCheckbox, !!alarmToneUri && styles.reminderChecked]}>
                      {!!alarmToneUri && <Ionicons name="checkmark" size={14} color="#FFFFFF" />}
                    </View>
                    <Text style={styles.reminderOptionText}>Choose from Device...</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.reminderCancel}
                    onPress={() => setShowAlarmSoundModal(false)}
                  >
                    <Text style={styles.reminderCancelText}>Close</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </Modal>
          )
        }
      </>
    );
  };

  return (
    <View style={{ flex: 1 }}>
      <StatusBar style="auto" />

      {(() => {
        switch (currentScreen) {
          case 'splash': return SplashScreen();
          case 'scan': return ScanScreen();
          case 'login': return LoginScreen();
          case 'home': return HomeScreen();
          case 'review': return ReviewResultsScreen();
          case 'history': return HistoryScreen();
          case 'dailyChallenge': return DailyChallengeScreen();
          case 'chat': return <ChatScreen onBack={() => setCurrentScreen('home')} />;
          default: return <WelcomeScreen onFinish={handleFinishOnboarding} />;
        }
      })()}
      {renderGlobalModals()}

      {/* Chat FAB - Always visible */}
      {currentScreen !== 'chat' && currentScreen !== 'splash' && currentScreen !== 'welcome' && currentScreen !== 'login' && (
        <TouchableOpacity
          style={styles.chatFab}
          onPress={() => setCurrentScreen('chat')}
        >
          <Ionicons name="chatbubbles" size={28} color="#FFFFFF" />
        </TouchableOpacity>
      )}

      {currentAlarmMedicine && (
        <Modal
          visible={!!currentAlarmMedicine}
          animationType="slide"
          transparent={false}
          onRequestClose={() => setCurrentAlarmMedicine(null)}
        >
          <AlarmScreen
            medicine={currentAlarmMedicine}
            onTake={async () => {
              // Dismiss notification
              if (currentAlarmMedicine.firingNotificationId) {
                await Notifications.dismissNotificationAsync(currentAlarmMedicine.firingNotificationId);
              }

              // Record the dose
              toggleMedicineCompletion(currentAlarmMedicine.id);

              // Navigate to tracker and highlight instead of auto-completing
              setCurrentAlarmMedicine(null);
              setHighlightedMedicineId(currentAlarmMedicine.id);
              setActiveTab('tracker');
              setCurrentScreen('home');
              setTimeout(() => setHighlightedMedicineId(null), 10000); // 10s highlight
            }}
            onSnooze={async () => {
              // Dismiss notification
              if (currentAlarmMedicine.firingNotificationId) {
                await Notifications.dismissNotificationAsync(currentAlarmMedicine.firingNotificationId);
              }

              // Set snooze in state for foreground loop
              if (currentAlarmMedicine.doseKey) {
                setSnoozedMeds(prev => ({ ...prev, [currentAlarmMedicine.doseKey]: Date.now() }));
              }

              // Schedule background snooze
              await Notifications.scheduleNotificationAsync({
                content: {
                  title: `Snoozed: ${currentAlarmMedicine.name}`,
                  body: `Reminder in 5 minutes`,
                  data: { medicineId: currentAlarmMedicine.id, isAlarm: true, doseKey: currentAlarmMedicine.doseKey },
                  sticky: true,
                  // @ts-ignore
                  channelId: 'medication-alarm-max'
                },
                trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 300 }
              });
              setCurrentAlarmMedicine(null);
            }}
          />
        </Modal>
      )}
      {showPhotoOptions && (
        <Modal
          visible={showPhotoOptions}
          transparent={true}
          animationType="slide"
          onRequestClose={() => setShowPhotoOptions(false)}
        >
          <TouchableOpacity
            style={styles.photoModalOverlay}
            activeOpacity={1}
            onPress={() => setShowPhotoOptions(false)}
          >
            <View style={styles.photoModalContent}>
              <View style={styles.photoModalHandle} />

              <View style={styles.photoModalHeader}>
                <TouchableOpacity onPress={() => setShowPhotoOptions(false)}>
                  <Text style={styles.photoModalClose}>✕</Text>
                </TouchableOpacity>
                <Text style={styles.photoModalTitle}>Profile photo</Text>
                <TouchableOpacity onPress={deleteProfileImage}>
                  <Ionicons name="trash-outline" size={24} color="#FF4444" />
                </TouchableOpacity>
              </View>

              <View style={styles.photoOptionsList}>
                <TouchableOpacity style={styles.photoOptionRow} onPress={pickFromCamera}>
                  <View style={styles.photoOptionIconContainer}>
                    <Ionicons name="camera" size={24} color="#20B2AA" />
                  </View>
                  <Text style={styles.photoOptionText}>Camera</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.photoOptionRow} onPress={pickFromGallery}>
                  <View style={styles.photoOptionIconContainer}>
                    <Ionicons name="images" size={24} color="#20B2AA" />
                  </View>
                  <Text style={styles.photoOptionText}>Gallery</Text>
                </TouchableOpacity>

              </View>
            </View>
          </TouchableOpacity>
        </Modal>
      )}

      {/* Invalid Scan / Image Error Modal */}
      {showInvalidScanModal && (
        <Modal
          visible={showInvalidScanModal}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setShowInvalidScanModal(false)}
        >
          <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: 30 }}>
            <View style={{ backgroundColor: '#FFFFFF', borderRadius: 24, padding: 30, alignItems: 'center', width: '100%', maxWidth: 340, shadowColor: '#000', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.25, shadowRadius: 20, elevation: 10 }}>

              {/* Graphic Icon Area */}
              <View style={{ width: 100, height: 100, borderRadius: 50, backgroundColor: '#F0F3F4', justifyContent: 'center', alignItems: 'center', marginBottom: 20, position: 'relative' }}>
                <Ionicons name="document-text-outline" size={50} color="#BDC3C7" />
                <View style={{ position: 'absolute', bottom: 0, right: 0, backgroundColor: '#FFFFFF', borderRadius: 15, padding: 2 }}>
                  <Ionicons name="close-circle" size={32} color="#FF4444" />
                </View>
              </View>

              <Text style={{ fontSize: 20, fontWeight: 'bold', color: '#2C3E50', marginBottom: 12, textAlign: 'center' }}>
                Invalid Image
              </Text>

              <Text style={{ fontSize: 15, color: '#7F8C8D', textAlign: 'center', lineHeight: 22, marginBottom: 28 }}>
                invalid image please ensure your image or file is readable and try scanning again
              </Text>

              <TouchableOpacity
                style={{ backgroundColor: '#FF4444', paddingVertical: 14, paddingHorizontal: 32, borderRadius: 12, width: '100%', alignItems: 'center' }}
                onPress={() => setShowInvalidScanModal(false)}
              >
                <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: 'bold' }}>Try Again</Text>
              </TouchableOpacity>

            </View>
          </View>
        </Modal>
      )}

    </View>
  );
}

const styles = StyleSheet.create({
  bottomNav: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    paddingVertical: 10,
    paddingBottom: 20, // Extra padding for system navigation bar
    borderTopWidth: 1,
    borderTopColor: '#F0F0F0',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
  },
  splashContainer: { flex: 1, backgroundColor: '#20B2AA', justifyContent: 'center', alignItems: 'center' },
  splashContent: { alignItems: 'center' },
  logoContainer: { alignItems: 'center' },
  logoIcon: { fontSize: 80, marginBottom: 20 },
  splashTitle: { fontSize: 42, fontWeight: 'bold', color: '#FFFFFF', letterSpacing: 2 },
  splashSubtitle: { fontSize: 24, color: 'rgba(255, 255, 255, 0.8)', fontWeight: '300' },
  splashBottom: { position: 'absolute', bottom: 100, alignItems: 'center' },
  splashTagline: { fontSize: 16, color: 'rgba(255, 255, 255, 0.7)', marginBottom: 30 },
  loadingDots: { flexDirection: 'row', gap: 10 },
  dot: { fontSize: 20, color: '#FFFFFF', opacity: 0.6 },
  container: { flex: 1, backgroundColor: '#20B2AA', justifyContent: 'center', alignItems: 'center', padding: 24 },
  homeContainer: { flex: 1, backgroundColor: '#20B2AA' },
  welcomeHeader: { alignItems: 'center', marginBottom: 60 },
  welcomeIcon: { fontSize: 60, marginBottom: 20 },
  featuresList: { marginBottom: 60, gap: 20 },
  feature: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', padding: 20, borderRadius: 16, width: width * 0.85, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 3 },
  featureIcon: { fontSize: 24, marginRight: 16 },
  featureText: { color: '#2C3E50', fontSize: 16, fontWeight: '600' },
  advancedButton: { backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 18, paddingHorizontal: 36, borderRadius: 16, gap: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.1, shadowRadius: 12, elevation: 4 },
  buttonText: { fontSize: 18, fontWeight: '600', color: '#20B2AA' },
  buttonArrow: { fontSize: 18, color: '#20B2AA' },
  scanHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: 60, width: '100%', paddingHorizontal: 20 },
  backButton: { color: 'rgba(255, 255, 255, 0.9)', fontSize: 16, marginRight: 20, fontWeight: '500' },
  backButtonBottom: { backgroundColor: 'rgba(255, 255, 255, 0.2)', paddingVertical: 16, paddingHorizontal: 32, borderRadius: 16, marginTop: 'auto', marginBottom: 30, alignSelf: 'center', borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.3)' },
  backButtonBottomText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  scanOptions: { flexDirection: 'row', gap: 24 },
  scanOption: { alignItems: 'center', backgroundColor: '#FFFFFF', padding: 24, borderRadius: 20, width: '90%', shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 12, elevation: 4 },
  scanIconContainer: { backgroundColor: 'rgba(32, 178, 170, 0.1)', borderRadius: 30, width: 60, height: 60, justifyContent: 'center', alignItems: 'center', marginBottom: 16 },
  scanIcon: { fontSize: 30, color: '#20B2AA' },
  scanOptionText: { color: '#2C3E50', fontSize: 16, fontWeight: '600' },
  loginHeader: { alignItems: 'center', marginBottom: 50 },
  inputContainer: { width: '100%', marginBottom: 40, gap: 16 },
  input: { width: '100%', backgroundColor: '#FFFFFF', borderRadius: 16, paddingHorizontal: 20, paddingVertical: 16, color: '#2C3E50', fontSize: 16, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 2 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 24, paddingTop: 50, paddingBottom: 20 },
  headerTitle: { fontSize: 28, fontWeight: 'bold', color: '#FFFFFF' },
  headerSubtitle: { fontSize: 14, color: 'rgba(255, 255, 255, 0.8)' },
  notificationButton: { position: 'relative' },
  bellIconContainer: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 10, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 3 },
  bellIcon: { fontSize: 20, color: '#20B2AA' },
  notificationBadge: { position: 'absolute', top: -5, right: -5, backgroundColor: '#FF4444', borderRadius: 10, width: 20, height: 20, justifyContent: 'center', alignItems: 'center' },
  badgeText: { color: '#FFFFFF', fontSize: 12, fontWeight: 'bold' },
  content: { flex: 1, padding: 24 },
  welcomeMessage: { fontSize: 24, fontWeight: 'bold', color: '#FFFFFF', marginBottom: 24 },
  cardContainer: { gap: 20 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 18, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 12, elevation: 4 },
  cardContent: { flexDirection: 'row', alignItems: 'center' },
  cardTextContainer: { flex: 1, marginLeft: 16 },
  docIconContainer: { backgroundColor: 'rgba(32, 178, 170, 0.1)', borderRadius: 8, padding: 8 },
  docIcon: { fontSize: 20, color: '#20B2AA' },
  primaryCard: { backgroundColor: '#FFFFFF', borderWidth: 2, borderColor: 'rgba(32, 178, 170, 0.2)' },
  cardIconContainer: { backgroundColor: 'rgba(32, 178, 170, 0.1)', borderRadius: 25, width: 50, height: 50, justifyContent: 'center', alignItems: 'center', marginBottom: 16 },
  cardIcon: { fontSize: 24, color: '#20B2AA' },
  cardTitle: { fontSize: 18, fontWeight: '600', color: '#2C3E50', marginBottom: 6 },
  cardSubtitle: { fontSize: 14, color: '#7F8C8D', lineHeight: 20 },
  profileHeader: { alignItems: 'center', marginBottom: 40 },
  profileAvatarContainer: { position: 'relative', marginBottom: 16 },
  profileAvatar: { backgroundColor: '#FFFFFF', borderRadius: 40, width: 80, height: 80, justifyContent: 'center', alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 12, elevation: 4, overflow: 'hidden' },
  editAvatarBadge: { position: 'absolute', bottom: 0, right: 0, backgroundColor: '#20B2AA', width: 24, height: 24, borderRadius: 12, justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: '#FFFFFF' },
  avatarText: { fontSize: 32, fontWeight: 'bold', color: '#20B2AA' },
  profileName: { fontSize: 24, fontWeight: 'bold', color: '#FFFFFF' },
  profileMobile: { fontSize: 16, color: 'rgba(255, 255, 255, 0.7)', marginTop: 4 },
  detailContainer: { flex: 1, backgroundColor: '#FFFFFF' },
  detailHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 50, paddingBottom: 20, backgroundColor: '#20B2AA' },
  detailBackArrow: { color: '#FFFFFF', fontSize: 24, marginRight: 20 },
  detailHeaderText: { color: '#FFFFFF', fontSize: 20, fontWeight: '600' },
  detailAvatarSection: { alignItems: 'center', marginVertical: 40 },
  detailAvatarContainer: { width: 180, height: 180, borderRadius: 90, overflow: 'hidden', backgroundColor: '#F0F3F4', shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.1, shadowRadius: 12, elevation: 5 },
  detailAvatar: { width: '100%', height: '100%' },
  detailEditButton: { color: '#20B2AA', fontSize: 18, marginTop: 20, fontWeight: '600' },
  detailInfoSection: { paddingHorizontal: 20 },
  detailInfoRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 20, borderBottomWidth: 1, borderBottomColor: '#F0F3F4' },
  detailInfoIcon: { fontSize: 22, marginRight: 25, color: '#20B2AA' },
  detailInfoTextContainer: { flex: 1 },
  detailInfoLabel: { color: '#7F8C8D', fontSize: 14, marginBottom: 4, fontWeight: '500' },
  detailInfoValue: { color: '#2C3E50', fontSize: 16, fontWeight: '600' },
  profileOptions: { gap: 16 },
  profileOption: { backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', padding: 20, borderRadius: 16, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 3 },
  optionIcon: { fontSize: 20, marginRight: 16 },
  optionText: { flex: 1, color: '#2C3E50', fontSize: 16, fontWeight: '500' },
  optionArrow: { color: '#95A5A6', fontSize: 16 },
  signOutButton: { backgroundColor: '#FF4444', padding: 18, borderRadius: 16, alignItems: 'center', marginTop: 24, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.1, shadowRadius: 12, elevation: 4 },
  signOutText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  trackerHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 },
  trackerTitle: { fontSize: 24, fontWeight: 'bold', color: '#FFFFFF' },
  addButton: { backgroundColor: '#FFFFFF', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  addButtonText: { color: '#20B2AA', fontWeight: '600', fontSize: 12 },
  addMedicineForm: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20, marginBottom: 20, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 3 },
  formTitle: { fontSize: 18, fontWeight: '600', color: '#2C3E50', marginBottom: 16 },
  formInput: { backgroundColor: 'rgba(32, 178, 170, 0.1)', borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, fontSize: 16, color: '#2C3E50', marginBottom: 12, justifyContent: 'center' },
  formInputText: { fontSize: 16, color: '#2C3E50' },
  formButtons: { flexDirection: 'row', gap: 12, marginTop: 8 },
  cancelButton: { flex: 1, backgroundColor: '#95A5A6', paddingVertical: 16, borderRadius: 12, alignItems: 'center' },
  cancelButtonText: { color: '#FFFFFF', fontWeight: '600', fontSize: 16 },
  saveButton: { flex: 1, backgroundColor: '#20B2AA', paddingVertical: 16, borderRadius: 12, alignItems: 'center' },
  saveButtonText: { color: '#FFFFFF', fontWeight: 'bold', fontSize: 16 },
  medicineList: { gap: 16 },
  medicineCard: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 3 },
  medicineName: { fontSize: 18, fontWeight: '600', color: '#2C3E50', marginBottom: 8 },
  medicineDetail: { fontSize: 14, color: '#7F8C8D', marginBottom: 4 },
  emptyState: { alignItems: 'center', padding: 24, backgroundColor: '#FFFFFF', borderRadius: 20, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 12, elevation: 4 },
  emptyIcon: { fontSize: 48, marginBottom: 16 },
  emptyText: { fontSize: 18, fontWeight: '600', color: '#2C3E50', marginBottom: 8 },
  emptySubtext: { fontSize: 14, color: '#7F8C8D', textAlign: 'center' },
  editIconContainer: { padding: 8, marginLeft: 10 },
  editIcon: { fontSize: 18 },
  editModalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  editModalContent: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 20, width: '100%', maxWidth: 400, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.1, shadowRadius: 12, elevation: 5 },
  editModalTitle: { fontSize: 20, fontWeight: 'bold', color: '#2C3E50', marginBottom: 20, textAlign: 'center' },
  inputGroup: { marginBottom: 15 },
  inputLabel: { fontSize: 14, color: '#7F8C8D', marginBottom: 5, fontWeight: '500' },
  textInput: { borderBottomWidth: 1, borderBottomColor: '#E0E0E0', paddingVertical: 8, fontSize: 16, color: '#2C3E50' },
  editModalButtons: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 20, gap: 10 },
  modalButton: { flex: 1, paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
  editCancelButton: { backgroundColor: '#F8F9F9' },
  editSaveButton: { backgroundColor: '#20B2AA' },
  editCancelButtonText: { color: '#7F8C8D', fontWeight: 'bold' },
  editSaveButtonText: { color: '#FFFFFF', fontWeight: 'bold' },
  tabTitle: { fontSize: 28, fontWeight: 'bold', color: '#FFFFFF', textAlign: 'center', marginTop: 50 },
  tabSubtitle: { fontSize: 16, color: 'rgba(255, 255, 255, 0.8)', textAlign: 'center', marginTop: 12, marginBottom: 40 },
  otpHeader: { width: '100%', paddingTop: 40, paddingHorizontal: 20 },
  otpBackButton: { padding: 10, alignSelf: 'flex-start' },
  otpContent: { flex: 1, alignItems: 'center', width: '100%', paddingHorizontal: 30, paddingTop: 40 },
  otpTitle: { fontSize: 26, fontWeight: 'bold', color: '#2C3E50', marginBottom: 12 },
  otpSubTitleRow: { alignItems: 'center', marginBottom: 40 },
  otpSubtitle: { fontSize: 16, color: '#7F8C8D', textAlign: 'center' },
  otpPhoneRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  otpPhoneText: { fontSize: 16, color: '#2C3E50', fontWeight: '600' },
  otpBoxesContainer: { flexDirection: 'row', justifyContent: 'center', gap: 10, width: '100%', marginBottom: 40 },
  otpBox: { width: 45, height: 55, borderWidth: 1, borderColor: '#D5DBDB', borderRadius: 12, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F8F9F9' },
  otpBoxText: { fontSize: 22, fontWeight: 'bold', color: '#2C3E50' },
  hiddenInput: { position: 'absolute', opacity: 0, width: '100%', height: '100%' },
  verifyButton: {
    backgroundColor: '#20B2AA',
    width: '100%',
    paddingVertical: 18,
    borderRadius: 12,
    alignItems: 'center',
    shadowColor: '#20B2AA',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4
  },
  verifyButtonText: { color: '#FFFFFF', fontSize: 18, fontWeight: '600' },
  resendContainer: { marginTop: 40, alignItems: 'center' },
  resendLabel: { fontSize: 15, color: '#7F8C8D', marginBottom: 8 },
  resendTimer: { fontSize: 15, color: '#95A5A6' },
  resendLink: { fontSize: 15, color: '#20B2AA', fontWeight: 'bold' },
  comingSoonCard: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 40, alignItems: 'center', marginTop: 20, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 12, elevation: 4 },
  comingSoonIcon: { fontSize: 48, marginBottom: 16 },
  comingSoonText: { color: '#7F8C8D', fontSize: 16, textAlign: 'center', lineHeight: 22 },

  navItem: { flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 12 },
  activeNavItem: { backgroundColor: 'rgba(32, 178, 170, 0.1)' },
  navIconContainer: { backgroundColor: 'rgba(32, 178, 170, 0.1)', borderRadius: 15, width: 30, height: 30, justifyContent: 'center', alignItems: 'center', marginBottom: 6 },
  activeNavIconContainer: { backgroundColor: '#20B2AA' },
  navIcon: { fontSize: 16, color: '#95A5A6' },
  activeNavIcon: { color: '#FFFFFF' },
  navText: { fontSize: 11, color: '#95A5A6', fontWeight: '500' },
  activeNavText: { color: '#20B2AA', fontWeight: '600' },
  reminderModal: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.5)', justifyContent: 'center', alignItems: 'center' },
  reminderContainer: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 24, width: '80%' },
  reminderTitle: { fontSize: 18, fontWeight: '600', color: '#2C3E50', textAlign: 'center', marginBottom: 20 },
  reminderOptions: { gap: 12, marginBottom: 20 },
  reminderOption: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 16, backgroundColor: 'rgba(32, 178, 170, 0.1)', borderRadius: 12 },
  reminderCheckbox: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: '#20B2AA', marginRight: 12, justifyContent: 'center', alignItems: 'center' },
  reminderChecked: { backgroundColor: '#20B2AA' },
  reminderCheckMark: { color: '#FFFFFF', fontSize: 14, fontWeight: 'bold' },
  reminderOptionText: { color: '#2C3E50', fontSize: 16, fontWeight: '500' },
  reminderConfirm: { backgroundColor: '#20B2AA', paddingVertical: 12, borderRadius: 12, alignItems: 'center', marginBottom: 8 },
  reminderConfirmText: { color: '#FFFFFF', fontWeight: '600' },
  reminderCancel: { backgroundColor: '#95A5A6', paddingVertical: 12, borderRadius: 12, alignItems: 'center' },
  reminderCancelText: { color: '#FFFFFF', fontWeight: '600' },
  chartContainer: { backgroundColor: '#FFFFFF', borderRadius: 24, padding: 20, marginBottom: 24, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.05, shadowRadius: 10, elevation: 4 },
  chartTitle: { fontSize: 18, fontWeight: '700', color: '#2C3E50', marginBottom: 20, textAlign: 'center', letterSpacing: 0.5 },
  chartItem: { marginBottom: 16 },
  chartLabel: { fontSize: 14, fontWeight: '600', color: '#2C3E50', marginBottom: 8 },
  barContainer: { height: 20, backgroundColor: '#E0E0E0', borderRadius: 10, position: 'relative', marginBottom: 8 },
  normalBar: { height: 20, backgroundColor: '#95A5A6', borderRadius: 10, position: 'absolute' },
  actualBar: { height: 20, backgroundColor: '#20B2AA', borderRadius: 10, position: 'absolute', opacity: 0.8 },
  chartValues: { flexDirection: 'row', justifyContent: 'space-between' },
  normalText: { fontSize: 12, color: '#95A5A6' },
  actualText: { fontSize: 12, color: '#20B2AA', fontWeight: '600' },
  chartLegend: { flexDirection: 'row', justifyContent: 'center', gap: 20, marginTop: 16 },
  legendItem: { flexDirection: 'row', alignItems: 'center' },
  legendColor: { width: 12, height: 12, borderRadius: 6, marginRight: 6 },
  legendText: { fontSize: 12, color: '#2C3E50' },
  timePickerModal: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.5)', justifyContent: 'center', alignItems: 'center' },
  timePickerContainer: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 24, width: '90%', maxWidth: 350 },
  timePickerTitle: { fontSize: 20, fontWeight: '600', color: '#2C3E50', textAlign: 'center', marginBottom: 20 },
  timePickerRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 20 },
  timePicker: { flex: 1, alignItems: 'center', marginHorizontal: 5 },
  timeLabel: { fontSize: 14, fontWeight: '500', color: '#2C3E50', marginBottom: 8 },
  timeScroll: { height: 120, width: '100%' },
  timeOption: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, marginVertical: 2, alignItems: 'center' },
  selectedTimeOption: { backgroundColor: '#20B2AA' },
  timeOptionText: { fontSize: 16, color: '#2C3E50' },
  selectedTimeOptionText: { color: '#FFFFFF', fontWeight: '600' },
  timePickerButtons: { flexDirection: 'row', gap: 12 },
  timePickerCancel: { flex: 1, backgroundColor: '#95A5A6', paddingVertical: 12, borderRadius: 12, alignItems: 'center' },
  timePickerCancelText: { color: '#FFFFFF', fontWeight: '600' },
  timePickerConfirm: { flex: 1, backgroundColor: '#20B2AA', paddingVertical: 12, borderRadius: 12, alignItems: 'center' },
  timePickerConfirmText: { color: '#FFFFFF', fontWeight: '600' },
  progressCard: { backgroundColor: '#FFFFFF', borderRadius: 24, padding: 20, marginBottom: 20, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.1, shadowRadius: 15, elevation: 6 },
  progressTitle: { fontSize: 18, fontWeight: '700', color: '#2C3E50', marginBottom: 15 },
  progressBarContainer: { height: 8, backgroundColor: '#F0F0F0', borderRadius: 4, position: 'relative', justifyContent: 'center', marginVertical: 20, marginHorizontal: 22 },
  continuousProgressBar: { height: '100%', borderRadius: 4 },
  emojiThumb: { position: 'absolute', width: 44, height: 44, borderRadius: 22, backgroundColor: '#FFFFFF', justifyContent: 'center', alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 5, elevation: 6, transform: [{ translateX: -22 }], borderWidth: 2, borderColor: '#F0F0F0' },
  emojiText: { fontSize: 24 },
  progressInfoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 },
  progressText: { fontSize: 13, fontWeight: '600', color: '#7F8C8D' },
  percentageBadge: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, backgroundColor: 'rgba(32, 178, 170, 0.1)' },
  percentageText: { fontSize: 14, fontWeight: 'bold', color: '#20B2AA' },
  medicineHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  checkBox: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: '#20B2AA', justifyContent: 'center', alignItems: 'center' },
  checkedBox: { backgroundColor: '#20B2AA' },
  checkMark: { color: '#FFFFFF', fontSize: 16, fontWeight: 'bold' },
  completedMedicineCard: { opacity: 0.7 },
  completedText: { textDecorationLine: 'line-through', color: '#95A5A6' },
  title: { fontSize: 32, fontWeight: 'bold', color: '#FFFFFF', marginBottom: 8 },
  subtitle: { fontSize: 16, color: 'rgba(255, 255, 255, 0.9)', marginBottom: 40, textAlign: 'center', lineHeight: 22 },
  remindersList: { marginTop: 10, gap: 10 },
  reminderRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  timeSelectButton: { flex: 1, backgroundColor: 'rgba(32, 178, 170, 0.1)', paddingVertical: 12, paddingHorizontal: 16, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(32, 178, 170, 0.2)' },
  timeSelectText: { color: '#2C3E50', fontSize: 16, fontWeight: '500' },
  removeReminder: { backgroundColor: 'rgba(255, 68, 68, 0.1)', width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
  removeReminderText: { color: '#FF4444', fontSize: 18, fontWeight: 'bold' },
  addReminderButton: { backgroundColor: 'rgba(32, 178, 170, 0.1)', paddingVertical: 12, borderRadius: 12, alignItems: 'center', borderStyle: 'dashed', borderWidth: 1, borderColor: '#20B2AA', marginTop: 10 },
  addReminderText: { color: '#20B2AA', fontSize: 16, fontWeight: '600' },
  processingOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', alignItems: 'center' },
  processingCard: { backgroundColor: '#FFFFFF', borderRadius: 24, padding: 30, alignItems: 'center', width: width * 0.8, shadowColor: '#000', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.2, shadowRadius: 20, elevation: 10 },
  processingText: { fontSize: 20, fontWeight: 'bold', color: '#2C3E50', marginTop: 20, marginBottom: 8 },
  processingSubtext: { fontSize: 14, color: '#7F8C8D', textAlign: 'center' },
  // Prescription Card Styles
  prescriptionCard: { backgroundColor: '#FFFFFF', borderRadius: 20, marginBottom: 20, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.1, shadowRadius: 12, elevation: 5, overflow: 'hidden' },
  prescriptionThumbnailContainer: { width: '100%', height: 140, position: 'relative' },
  prescriptionThumbnail: { width: '100%', height: 140, backgroundColor: '#F0F0F0' },
  thumbnailOverlay: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(0,0,0,0.5)', paddingVertical: 8, alignItems: 'center' },
  thumbnailText: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
  prescriptionMedicines: { padding: 16, gap: 12 },
  medicineItem: { paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: '#F0F0F0' },
  // Image Preview Modal Styles
  imagePreviewOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.95)', justifyContent: 'center', alignItems: 'center' },
  imagePreviewClose: { position: 'absolute', top: 50, right: 20, backgroundColor: 'rgba(255,255,255,0.2)', width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center', zIndex: 10 },
  imagePreviewCloseText: { color: '#FFFFFF', fontSize: 24, fontWeight: 'bold' },
  imagePreviewFull: { width: width * 0.95, height: width * 1.3, borderRadius: 8 },
  imagePreviewHint: { position: 'absolute', bottom: 40, color: 'rgba(255,255,255,0.6)', fontSize: 14 },
  previewScrollContainer: { width: '100%', alignItems: 'center' },
  previewMetadataContainer: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 32, borderTopRightRadius: 32, padding: 24, width: '100%', marginTop: -32, shadowColor: '#000', shadowOffset: { width: 0, height: -10 }, shadowOpacity: 0.1, shadowRadius: 20, elevation: 15 },
  previewHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  previewDateText: { fontSize: 14, color: '#7F8C8D', fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  previewTypeText: { fontSize: 22, fontWeight: 'bold', color: '#2C3E50', marginTop: 4 },
  previewDetailsSection: { marginBottom: 24 },
  previewSectionTitle: { fontSize: 16, fontWeight: 'bold', color: '#2C3E50', marginBottom: 16 },
  previewMedItem: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F8F9FA', padding: 16, borderRadius: 16, marginBottom: 12 },
  previewMedIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(32, 178, 170, 0.1)', justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  previewMedName: { fontSize: 16, fontWeight: '700', color: '#2C3E50' },
  previewMedInfo: { fontSize: 13, color: '#7F8C8D', marginTop: 2 },
  previewInfoFooter: { borderTopWidth: 1, borderTopColor: '#F0F3F4', paddingTop: 20, gap: 10 },
  previewFooterRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  previewFooterText: { fontSize: 14, color: '#7F8C8D', fontWeight: '500' },
  historyGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', paddingHorizontal: 2, paddingBottom: 40 },
  gridItem: { width: (width - 64) / 2, marginBottom: 20, backgroundColor: '#FFFFFF', borderRadius: 16, overflow: 'hidden', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 6, elevation: 3 },
  gridImageContainer: { width: '100%', height: 160, backgroundColor: '#F0F3F4', position: 'relative' },
  gridImage: { width: '100%', height: '100%' },
  pdfPlaceholder: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#ECF0F1' },
  pdfIcon: { fontSize: 40, marginBottom: 4 },
  pdfText: { fontSize: 12, fontWeight: 'bold', color: '#E74C3C' },
  gridTypeBadge: { position: 'absolute', top: 8, left: 8, backgroundColor: 'rgba(255,255,255,0.9)', width: 28, height: 28, borderRadius: 14, justifyContent: 'center', alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.1, shadowRadius: 2 },
  badgeEmoji: { fontSize: 14 },
  gridDateOverlay: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(0,0,0,0.4)', paddingVertical: 4, paddingHorizontal: 8 },
  gridDateText: { color: '#FFFFFF', fontSize: 10, fontWeight: '600' },
  gridLabel: { padding: 10, alignItems: 'center' },
  gridTypeText: { fontSize: 12, fontWeight: '600', color: '#2C3E50' },
  backButtonProfile: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 10, backgroundColor: 'rgba(255, 255, 255, 0.2)' },
  ratingModalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center' },
  ratingModalContent: { backgroundColor: '#FFFFFF', borderRadius: 24, padding: 30, width: '85%', maxWidth: 400, alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.2, shadowRadius: 20, elevation: 10 },
  ratingModalTitle: { fontSize: 22, fontWeight: 'bold', color: '#2C3E50', marginBottom: 8 },
  ratingModalSubtitle: { fontSize: 16, color: '#7F8C8D', marginBottom: 24, textAlign: 'center' },
  starsContainer: { flexDirection: 'row', gap: 12, marginBottom: 30 },
  starButton: { padding: 4 },
  starIcon: { fontSize: 42, color: '#BDC3C7' },
  starSelected: { color: '#FFD700' },
  ratingButtons: { flexDirection: 'row', gap: 12, width: '100%' },
  ratingButton: { flex: 1, paddingVertical: 14, borderRadius: 12, alignItems: 'center' },
  ratingCancelButton: { backgroundColor: '#F0F3F4' },
  ratingSubmitButton: { backgroundColor: '#20B2AA' },
  ratingCancelText: { color: '#7F8C8D', fontWeight: 'bold', fontSize: 16 },
  ratingSubmitText: { color: '#FFFFFF', fontWeight: 'bold', fontSize: 16 },
  disabledButton: { opacity: 0.5 },
  photoModalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  photoModalContent: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingBottom: 40, paddingHorizontal: 24 },
  photoModalHandle: { width: 40, height: 4, backgroundColor: '#E0E0E0', borderRadius: 2, alignSelf: 'center', marginVertical: 12 },
  photoModalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 },
  photoModalTitle: { fontSize: 20, fontWeight: '600', color: '#2C3E50' },
  photoModalClose: { fontSize: 24, color: '#95A5A6' },
  photoModalDelete: { fontSize: 24, color: '#95A5A6' },
  photoOptionsList: { gap: 8 },
  photoOptionRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 16 },
  photoOptionIconContainer: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#F0F3F4', justifyContent: 'center', alignItems: 'center', marginRight: 16 },
  photoOptionIcon: { fontSize: 20 },
  photoOptionText: { fontSize: 16, color: '#2C3E50', fontWeight: '500' },
  prescriptionInfo: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4, borderBottomWidth: 1, borderBottomColor: '#F0F0F0', backgroundColor: 'rgba(32, 178, 170, 0.02)' },
  infoLabel: { fontSize: 10, color: '#95A5A6', fontWeight: 'bold', letterSpacing: 0.5, marginBottom: 2 },
  infoValue: { fontSize: 13, color: '#2C3E50', fontWeight: '600', marginBottom: 6 },
  dismissCardContainer: { borderTopWidth: 1, borderTopColor: '#F0F3F4', marginTop: 15, paddingTop: 12, alignItems: 'center' },
  dismissCardButton: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingHorizontal: 16, borderRadius: 8, backgroundColor: '#FF4444' },
  dismissCardText: { color: '#FFFFFF', fontSize: 14, fontWeight: '500' },
  chatFab: {
    position: 'absolute',
    bottom: 90,
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#20B2AA',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 4.65,
    zIndex: 9999,
    overflow: 'hidden', // Fix for square artifact
  },
  // Search & Filter Styles
  searchBarContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F8F9FA', borderRadius: 20, paddingHorizontal: 12, paddingVertical: 8, marginBottom: 12, borderWidth: 1, borderColor: '#E0E0E0' },
  searchIcon: { marginRight: 8 },
  searchInput: { flex: 1, fontSize: 14, color: '#2C3E50' },
  chipsContainer: { gap: 8, paddingBottom: 12, paddingRight: 20 },
  chip: { paddingHorizontal: 16, paddingVertical: 6, borderRadius: 20, backgroundColor: '#F0F3F4', marginRight: 8, borderWidth: 1, borderColor: '#ECF0F1' },
  chipSelected: { backgroundColor: '#20B2AA', borderColor: '#20B2AA' },
  chipText: { fontSize: 13, color: '#7F8C8D', fontWeight: '500' },
  chipTextSelected: { color: '#FFFFFF', fontWeight: '600' },
});