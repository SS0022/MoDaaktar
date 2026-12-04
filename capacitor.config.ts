import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.modaaktar.app',
  appName: 'MoDaaktar',
  webDir: 'dist',
  server: {
    androidScheme: 'https'
  }
};

export default config;
