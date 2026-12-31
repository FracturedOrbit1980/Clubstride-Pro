import { Platform } from 'react-native';

/** Web copy says device. A phone keeps the shorter word coaches already know. */
export const deviceNoun = Platform.OS === 'web' ? 'device' : 'phone';

export const onThisDevice = Platform.OS === 'web' ? 'on this device' : 'on this phone';
