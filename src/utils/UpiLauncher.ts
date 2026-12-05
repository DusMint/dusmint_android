import { Linking, NativeModules, Platform } from 'react-native';

const NativeUpiLauncher = NativeModules.UpiLauncher as
  | {
      isAppInstalled: (packageName: string) => Promise<boolean>;
      launchUpiIntent: (upiUrl: string, packageName?: string | null) => Promise<boolean>;
    }
  | undefined;

export async function isUpiAppInstalled(
  packageName?: string,
  upiScheme?: string
): Promise<boolean> {
  if (Platform.OS === 'android' && packageName && NativeUpiLauncher?.isAppInstalled) {
    try {
      const installed = await NativeUpiLauncher.isAppInstalled(packageName);
      if (installed) return true;
    } catch {
      // fall through
    }
  }
  if (upiScheme) {
    try {
      return await Linking.canOpenURL(upiScheme);
    } catch {
      return false;
    }
  }
  return false;
}

export async function launchUpiApp(
  rawUpiIntentUrl: string,
  packageName?: string,
  upiScheme?: string
): Promise<void> {
  if (Platform.OS === 'android' && packageName && NativeUpiLauncher?.launchUpiIntent) {
    await NativeUpiLauncher.launchUpiIntent(rawUpiIntentUrl, packageName);
    return;
  }

  const targetUrl = upiScheme
    ? rawUpiIntentUrl.replace(/^upi:\/\/pay/, upiScheme)
    : rawUpiIntentUrl;

  try {
    await Linking.openURL(targetUrl);
  } catch {
    await Linking.openURL(rawUpiIntentUrl);
  }
}
