import React from 'react';
import { View, Text } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { welcomeStyles } from '../styles/welcomeStyles';
import { Colors } from '../styles/theme';

export const Header: React.FC = () => {
  return (
    <View style={welcomeStyles.header}>
      <View style={welcomeStyles.iconContainer}>
        <MaterialIcons name="check" size={40} color={Colors.primary} />
      </View>
      <Text style={welcomeStyles.title}>MediScan Health</Text>
      <Text style={welcomeStyles.subtitle}>Your medical records, simplified</Text>
    </View>
  );
};