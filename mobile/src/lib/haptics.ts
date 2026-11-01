import * as H from 'expo-haptics'; import { Platform } from 'react-native';
const ok = Platform.OS !== 'web';
export const tap = () => { if (ok) H.selectionAsync().catch(() => {}); };
export const success = () => { if (ok) H.notificationAsync(H.NotificationFeedbackType.Success).catch(() => {}); };
export const warn = () => { if (ok) H.notificationAsync(H.NotificationFeedbackType.Warning).catch(() => {}); };
export const fail = () => { if (ok) H.notificationAsync(H.NotificationFeedbackType.Error).catch(() => {}); };
