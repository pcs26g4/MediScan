import { StyleSheet, Dimensions } from 'react-native';
import { Colors, Spacing, BorderRadius, FontSizes } from './theme';

const { height } = Dimensions.get('window');

export const welcomeStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.primary,
  },
  scrollContainer: {
    flexGrow: 1,
    paddingHorizontal: Spacing.lg,
  },
  header: {
    alignItems: 'center',
    marginTop: height * 0.1,
    marginBottom: Spacing.xxl,
  },
  iconContainer: {
    width: 80,
    height: 80,
    borderRadius: BorderRadius.circle,
    backgroundColor: Colors.white,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  title: {
    fontSize: FontSizes.xxxl,
    fontWeight: 'bold',
    color: Colors.white,
    textAlign: 'center',
    marginBottom: Spacing.sm,
  },
  subtitle: {
    fontSize: FontSizes.lg,
    color: Colors.whiteOpacity,
    textAlign: 'center',
  },
  featuresContainer: {
    marginBottom: Spacing.xxl,
  },
  buttonContainer: {
    marginTop: 'auto',
    paddingBottom: Spacing.xl,
  },
  button: {
    backgroundColor: Colors.white,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.xl,
    borderRadius: BorderRadius.lg,
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  buttonText: {
    fontSize: FontSizes.xl,
    fontWeight: '600',
    color: Colors.primary,
  },
  disclaimer: {
    fontSize: FontSizes.sm,
    color: Colors.whiteOpacity,
    textAlign: 'center',
    lineHeight: 18,
  },
});