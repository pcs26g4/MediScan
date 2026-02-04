import { createContext, useContext } from 'react';

interface NavigationContextType {
  navigateToAuth: () => void;
  goBack: () => void;
}

export const NavigationContext = createContext<NavigationContextType | null>(null);

export const useAppNavigation = () => {
  const context = useContext(NavigationContext);
  if (!context) {
    throw new Error('useAppNavigation must be used within NavigationProvider');
  }
  return context;
};