# MediScan Health App

A React Native healthcare application with TypeScript, featuring a modular architecture and clean medical UI design.

## Features

- **Modular Architecture**: Separated components, screens, styles, and navigation
- **TypeScript**: Full type safety throughout the application
- **Clean Medical UI**: Trustworthy teal gradient design with rounded corners
- **Navigation**: Stack navigation between Welcome and Auth screens
- **Responsive Design**: Optimized for mobile devices

## Project Structure

```
src/
├── components/          # Reusable UI components
│   ├── Header.tsx
│   ├── FeatureCard.tsx
│   ├── ActionButton.tsx
│   └── index.ts
├── screens/            # Screen components
│   ├── WelcomeScreen.tsx
│   └── AuthScreen.tsx
├── navigation/         # Navigation configuration
│   └── AppNavigator.tsx
├── styles/            # Stylesheets and theme
│   ├── theme.ts
│   ├── welcomeStyles.ts
│   └── featureCardStyles.ts
├── types/             # TypeScript type definitions
│   └── index.ts
└── constants/         # App constants
    └── features.ts
```

## Setup Instructions

1. Install dependencies:
   ```bash
   npm install
   ```

2. Start the Expo development server:
   ```bash
   npm start
   ```

3. Scan the QR code with Expo Go app on your mobile device

## Key Components

- **WelcomeScreen**: Main onboarding screen with gradient background
- **Header**: App title and subtitle with checkmark icon
- **FeatureCard**: Reusable cards for app features
- **ActionButton**: Primary CTA button with disclaimer text

## Design Features

- Medical teal gradient background
- Circular icons with trust symbols
- Clean typography hierarchy
- Consistent spacing and border radius
- Privacy-focused messaging