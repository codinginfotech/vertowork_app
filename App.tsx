/**
 * HireHub Mobile — root component.
 *
 * @format
 */

import React, {useEffect} from 'react';
import {AppState} from 'react-native';
import {QueryClientProvider, focusManager} from '@tanstack/react-query';
import {SafeAreaProvider} from 'react-native-safe-area-context';

import AppNavigator from './src/navigation/AppNavigator';
import {ErrorBoundary} from './src/components/ErrorBoundary';
import SocketBridge from './src/components/global/SocketBridge';
import GlobalCallOverlay from './src/components/global/GlobalCallOverlay';
import {queryClient} from './src/api/queryClient';

function App() {
  // Back from the background: React Query refetches stale lists, as a browser
  // tab does on focus.
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => focusManager.setFocused(state === 'active'));
    return () => sub.remove();
  }, []);

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <SafeAreaProvider>
          <AppNavigator />
          <SocketBridge />
          <GlobalCallOverlay />
        </SafeAreaProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
