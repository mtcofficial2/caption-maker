import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.chameleon.caption',
  appName: 'Chameleon',
  webDir: 'build',
  android: {
    allowMixedContent: false
  },
  server: {
    androidScheme: 'https',
    iosScheme: 'https'
  }
};

export default config;
