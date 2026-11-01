import NetInfo from '@react-native-community/netinfo'; import { useEffect, useState } from 'react';
export function useOnline() { const [on, setOn] = useState(true); useEffect(() => NetInfo.addEventListener(s => setOn(s.isConnected !== false && s.isInternetReachable !== false)), []); return on; }
