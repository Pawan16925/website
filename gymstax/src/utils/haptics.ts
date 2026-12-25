import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Capacitor } from '@capacitor/core';

/**
 * Triggers subtle, soft tap haptic feedback for user interactions
 * (e.g. Save, Delete, Add, Collect payment, Toggle status, etc.).
 * Gracefully falls back on web browsers / unsupported devices.
 */
export async function triggerSoftHaptic(): Promise<void> {
  try {
    if (Capacitor.isNativePlatform()) {
      await Haptics.impact({ style: ImpactStyle.Light });
    } else if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(20);
    }
  } catch {
    // Graceful fallback
  }
}

/**
 * Triggers a distinct vibration / warning haptic feedback for long-press trigger
 * and destructive confirmation triggers.
 * Gracefully falls back on web browsers / unsupported devices.
 */
export async function triggerWarningHaptic(): Promise<void> {
  try {
    if (Capacitor.isNativePlatform()) {
      await Haptics.notification({ type: NotificationType.Warning });
    } else if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(80);
    }
  } catch {
    // Graceful fallback
  }
}
