import React, { useState } from 'react';
import { WelcomeScreen } from '../screens/WelcomeScreen';
import { LoginScreen } from '../screens/LoginScreen';
import { HomeScreen } from '../screens/HomeScreen';
import { Alert } from 'react-native';
import { NavigationContext } from '../hooks/useAppNavigation';

interface UserInfo {
  name: string;
  email: string;
}

export const AppNavigator = () => {
  const [currentScreen, setCurrentScreen] = useState('Welcome');
  const [loggedInUser, setLoggedInUser] = useState<UserInfo | null>(null);

  const navigateToAuth = () => setCurrentScreen('Login');
  const navigateToLogin = () => setCurrentScreen('Login');
  const navigateToSignup = () => setCurrentScreen('Signup');
  const goBack = () => setCurrentScreen('Welcome');

  const handleLoginSuccess = (userInfo: UserInfo) => {
    setLoggedInUser(userInfo);
    setCurrentScreen('Home');
  };

  const navigationValue = {
    navigateToAuth,
    goBack,
  };

  const renderScreen = () => {
    if (currentScreen === 'Home') {
      return <HomeScreen userInfo={loggedInUser || undefined} />;
    }

    if (currentScreen === 'Login') {
      return (
        <LoginScreen 
          onNavigateToSignup={navigateToSignup} 
          onGoBack={goBack}
          {...({ onLoginSuccess: handleLoginSuccess } as any)}
        />
      );
    }
    return <WelcomeScreen onNavigateToAuth={navigateToAuth} />;
  };

  return (
    <NavigationContext.Provider value={navigationValue}>
      {renderScreen()}
    </NavigationContext.Provider>
  );
};