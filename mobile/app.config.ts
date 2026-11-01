import fs from 'fs'; import path from 'path'; import type { ExpoConfig } from 'expo/config';
// Only the public URL + publishable key are read from ../.env.test. Never the password or any secret.
const env = Object.fromEntries((fs.existsSync(path.join(__dirname, '../.env.test')) ? fs.readFileSync(path.join(__dirname, '../.env.test'), 'utf8') : '').split("\n").filter((l: string) => l.includes('=')).map((l: string) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]));
const config: ExpoConfig = {
  name: 'EC Booking (TEST)', slug: 'ec-booking-test', scheme: 'ecbookingtest', version: '0.1.0', orientation: 'portrait', icon: './assets/icon.png', userInterfaceStyle: 'light',
  ios: { bundleIdentifier: 'com.example.ecbooking.test', supportsTablet: false },
  android: { package: 'com.example.ecbooking.test', adaptiveIcon: { backgroundColor: '#1f4d2e', foregroundImage: './assets/android-icon-foreground.png' } },
  web: { bundler: 'metro', output: 'static', favicon: './assets/favicon.png' },
  plugins: [['expo-router', { asyncRoutes: { web: true, default: 'development' } }], 'expo-splash-screen', 'expo-web-browser'], experiments: { typedRoutes: false, tsconfigPaths: true },
  extra: { supabaseUrl: env.SUPABASE_URL, supabaseKey: env.SUPABASE_PUBLISHABLE_KEY, testMode: true, testLoginUrl: process.env.EXPO_PUBLIC_TEST_LOGIN_URL || 'http://localhost:3100/api/test-login' },
};
export default config;
