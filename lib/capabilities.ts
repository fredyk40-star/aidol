export interface CapabilityReport {
  webGpu: boolean;
  microphone: boolean;
  speechRecognition: boolean;
  speechSynthesis: boolean;
  mediaRecorder: boolean;
  storageEstimate: boolean;
  offline: boolean;
}

export function detectCapabilities(): CapabilityReport {
  if (typeof window === 'undefined') {
    return {
      webGpu: false,
      microphone: false,
      speechRecognition: false,
      speechSynthesis: false,
      mediaRecorder: false,
      storageEstimate: false,
      offline: false,
    };
  }
  const nav = window.navigator as Navigator & {
    gpu?: unknown;
    storage?: { estimate?: () => Promise<unknown> };
    mediaDevices?: { getUserMedia?: unknown };
  };
  const speechRecognition =
    typeof (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition !== 'undefined' ||
    typeof (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition !== 'undefined';
  return {
    webGpu: Boolean(nav.gpu),
    microphone: Boolean(nav.mediaDevices?.getUserMedia),
    speechRecognition,
    speechSynthesis: typeof window.speechSynthesis !== 'undefined',
    mediaRecorder: typeof window.MediaRecorder !== 'undefined',
    storageEstimate: Boolean(nav.storage?.estimate),
    offline: 'serviceWorker' in nav,
  };
}

export async function estimateStorage(): Promise<{ usage: number; quota: number } | null> {
  if (typeof navigator === 'undefined' || !navigator.storage?.estimate) return null;
  const estimate = await navigator.storage.estimate();
  return { usage: estimate.usage ?? 0, quota: estimate.quota ?? 0 };
}