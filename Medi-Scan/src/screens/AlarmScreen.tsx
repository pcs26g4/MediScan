import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Dimensions, Vibration, Image, Platform } from 'react-native';

import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../styles/theme';

const { width, height } = Dimensions.get('window');

interface AlarmScreenProps {
    medicine: any;
    onTake: () => void;
    onSnooze: () => void;
}

export default function AlarmScreen({ medicine, onTake, onSnooze }: AlarmScreenProps) {


    useEffect(() => {
        // Sound is now handled globally in App.tsx to avoid conflicts and provide a consistent experience.
        // We only trigger vibration here as a tactile backup.

        const playVibration = async () => {
            // Vibrate in a pattern: 1s vibrate, 1s pause, repeat
            const ONE_SECOND_IN_MS = 1000;
            Vibration.vibrate([0, ONE_SECOND_IN_MS, ONE_SECOND_IN_MS], true);
        };

        playVibration();

        return () => {
            Vibration.cancel();
        };
    }, []);

    const handleStop = async (action: 'take' | 'snooze') => {
        Vibration.cancel();
        if (action === 'take') onTake();
        else onSnooze();
    };

    return (
        <View style={styles.container}>
            <View style={styles.content}>
                <View style={styles.iconContainer}>
                    <Ionicons name="alarm" size={80} color={Colors.white} />
                </View>

                <Text style={styles.title}>Medicine Time!</Text>

                <View style={styles.medicineCard}>
                    <Text style={styles.medicineName}>{medicine?.name || 'Medicine'}</Text>
                    <Text style={styles.dosage}>{medicine?.dosage || 'Dose Due'}</Text>
                    {medicine?.instructions ? (
                        <Text style={styles.instructions}>{medicine.instructions}</Text>
                    ) : null}
                </View>

                <View style={styles.actions}>
                    <TouchableOpacity
                        style={[styles.button, styles.snoozeButton]}
                        onPress={() => handleStop('snooze')}
                    >
                        <Ionicons name="time-outline" size={24} color={Colors.text} />
                        <Text style={[styles.buttonText, styles.snoozeButtonText]}>Snooze 5m</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.button, styles.takeButton]}
                        onPress={() => handleStop('take')}
                    >
                        <Ionicons name="checkmark-circle-outline" size={24} color={Colors.white} />
                        <Text style={styles.buttonText}>Take Now</Text>
                    </TouchableOpacity>
                </View>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: Colors.primary, // Medical Teal
        zIndex: 9999, // Ensure it sits on top of everything
        justifyContent: 'center',
        alignItems: 'center',
    },
    content: {
        width: '100%',
        padding: 30,
        alignItems: 'center',
        justifyContent: 'center',
    },
    iconContainer: {
        width: 120,
        height: 120,
        borderRadius: 60,
        backgroundColor: 'rgba(255,255,255,0.2)',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 30,
        borderWidth: 2,
        borderColor: Colors.white,
    },
    title: {
        fontSize: 32,
        fontWeight: 'bold',
        color: Colors.white,
        marginBottom: 30,
        textAlign: 'center',
    },
    medicineCard: {
        backgroundColor: Colors.white,
        padding: 24,
        borderRadius: 20,
        width: '100%',
        alignItems: 'center',
        marginBottom: 40,
        elevation: 8,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 5,
    },
    medicineName: {
        fontSize: 24,
        fontWeight: 'bold',
        color: Colors.text,
        marginBottom: 8,
        textAlign: 'center',
    },
    dosage: {
        fontSize: 18,
        color: Colors.gray,
        marginBottom: 8,
    },
    instructions: {
        fontSize: 16,
        color: Colors.primary,
        fontWeight: '500',
        marginTop: 8,
    },
    actions: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        width: '100%',
        gap: 12,
        paddingHorizontal: 10,
    },
    button: {
        flex: 1,
        flexDirection: 'row',
        paddingVertical: 18,
        borderRadius: 18,
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 5,
        elevation: 6,
    },
    snoozeButton: {
        backgroundColor: Colors.white,
        elevation: 4,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.15,
        shadowRadius: 4,
    },
    snoozeButtonText: {
        color: Colors.text,
    },
    takeButton: {
        backgroundColor: '#4CAF50',
        elevation: 6,
    },
    buttonText: {
        color: Colors.white,
        fontSize: 17,
        fontWeight: '600',
        marginLeft: 10,
    },
});
