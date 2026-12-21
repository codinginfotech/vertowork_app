import React from 'react';
import {View, Text, TouchableOpacity, StyleSheet, ScrollView} from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import {Fonts} from '../theme';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: React.ErrorInfo | null;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = {hasError: false, error: null, errorInfo: null};
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return {hasError: true, error};
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    if (__DEV__) {
      console.error('[ErrorBoundary] Caught error:', error);
      console.error('[ErrorBoundary] Component stack:', errorInfo.componentStack);
    }
    this.setState({errorInfo});
  }

  handleReset = () => {
    this.setState({hasError: false, error: null, errorInfo: null});
  };

  render() {
    if (this.state.hasError) {
      return (
        <View style={styles.container}>
          <Icon name="alert-triangle" size={44} color="#F59E0B" style={styles.icon} />
          <Text style={styles.title}>Something went wrong</Text>
          <Text style={styles.message}>{this.state.error?.message || 'An unexpected error occurred.'}</Text>
          {__DEV__ ? (
            <ScrollView style={styles.stackBox} contentContainerStyle={{padding: 12}}>
              <Text style={styles.stack}>{this.state.errorInfo?.componentStack}</Text>
            </ScrollView>
          ) : null}
          <TouchableOpacity
            style={[styles.btn, !__DEV__ && {marginTop: 8}]}
            onPress={this.handleReset}
            accessibilityRole="button">
            <Text style={styles.btnText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  icon: {marginBottom: 16},
  title: {
    fontFamily: Fonts.family,
    fontSize: 20,
    fontWeight: '700',
    color: '#0D1B2A',
    marginBottom: 8,
    textAlign: 'center',
  },
  message: {
    fontFamily: Fonts.family,
    fontSize: 14,
    color: '#475569',
    textAlign: 'center',
    marginBottom: 16,
    lineHeight: 20,
  },
  stackBox: {
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    maxHeight: 200,
    width: '100%',
    marginBottom: 24,
  },
  stack: {fontSize: 10, color: '#64748B', fontFamily: 'monospace'},
  btn: {
    backgroundColor: '#FF6B35',
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderRadius: 12,
  },
  btnText: {color: '#FFFFFF', fontFamily: Fonts.family, fontWeight: '700', fontSize: 15},
});
