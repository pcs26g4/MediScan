import React from 'react';
import { View, Text } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { FeatureCard as FeatureCardType } from '../types';
import { featureCardStyles } from '../styles/featureCardStyles';
import { Colors } from '../styles/theme';

interface Props {
  feature: FeatureCardType;
}

export const FeatureCard: React.FC<Props> = ({ feature }) => {
  return (
    <View style={featureCardStyles.card}>
      <View style={featureCardStyles.iconContainer}>
        <MaterialIcons name={feature.icon as any} size={24} color={Colors.primary} />
      </View>
      <View style={featureCardStyles.textContainer}>
        <Text style={featureCardStyles.title}>{feature.title}</Text>
        <Text style={featureCardStyles.description}>{feature.description}</Text>
      </View>
    </View>
  );
};