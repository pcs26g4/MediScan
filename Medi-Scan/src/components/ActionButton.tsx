import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { welcomeStyles } from '../styles/welcomeStyles';

interface Props {
  onPress: () => void;
}

export const ActionButton: React.FC<Props> = ({ onPress }) => {
  return (
    <View style={welcomeStyles.buttonContainer}>
      <TouchableOpacity style={welcomeStyles.button} onPress={onPress}>
        <Text style={welcomeStyles.buttonText}>Get Started</Text>
      </TouchableOpacity>
      <Text style={welcomeStyles.disclaimer}>
        By continuing, you acknowledge you've read and understood this information
      </Text>
    </View>
  );
};