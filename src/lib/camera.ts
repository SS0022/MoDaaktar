/**
 * Native camera capture helper.
 *
 * On the Capacitor Android/iOS app it opens the native camera via
 * @capacitor/camera (runtime permission prompt included) and returns the
 * shot as a File, ready to feed into existing upload handlers.
 *
 * On the web/PWA it falls back to a temporary <input capture="environment">,
 * which opens the camera on mobile browsers and the file picker on desktop.
 */
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { Capacitor } from '@capacitor/core';

export async function capturePhotoAsFile(): Promise<File | null> {
  try {
    if (Capacitor.isNativePlatform()) {
      const perms = await Camera.checkPermissions();
      if (perms.camera !== 'granted' && perms.camera !== 'limited') {
        const req = await Camera.requestPermissions();
        if (req.camera !== 'granted' && req.camera !== 'limited') return null;
      }
      const photo = await Camera.getPhoto({
        resultType: CameraResultType.Uri,
        source: CameraSource.Camera,
        quality: 85,
        width: 1600,
        correctOrientation: true,
      });
      if (!photo.webPath) return null;
      const blob = await (await fetch(photo.webPath)).blob();
      return new File([blob], `photo-${Date.now()}.jpg`, { type: 'image/jpeg' });
    }

    // Web fallback: capture attribute opens the camera on mobile browsers.
    return await new Promise<File | null>((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.setAttribute('capture', 'environment');
      input.style.display = 'none';
      document.body.appendChild(input);
      const done = (value: File | null) => {
        input.remove();
        resolve(value);
      };
      input.onchange = () => done(input.files?.[0] ?? null);
      input.oncancel = () => done(null);
      input.click();
    });
  } catch {
    return null;
  }
}
