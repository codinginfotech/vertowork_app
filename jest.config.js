module.exports = {
  preset: '@react-native/jest-preset',
  setupFiles: ['<rootDir>/jest.setup.js'],
  // React Native libraries ship untranspiled ES modules.
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|@react-native-async-storage|@react-native-documents|@react-native-firebase|@react-native-google-signin|@react-navigation|@tanstack|react-native-.*|socket\.io-client|engine\.io-client|zustand)/)',
  ],
  testPathIgnorePatterns: ['/node_modules/', '/e2e/', '/.maestro/'],
};
