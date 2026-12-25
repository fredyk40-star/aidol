import { describe, expect, it } from 'vitest';
import { detectCapabilities } from '@/lib/capabilities';

describe('Phase 8 capabilities', () => {
  it('returns a capability report', () => {
    const report = detectCapabilities();
    expect(typeof report.webGpu).toBe('boolean');
    expect(typeof report.microphone).toBe('boolean');
    expect(typeof report.speechRecognition).toBe('boolean');
    expect(typeof report.speechSynthesis).toBe('boolean');
    expect(typeof report.mediaRecorder).toBe('boolean');
    expect(typeof report.storageEstimate).toBe('boolean');
    expect(typeof report.offline).toBe('boolean');
  });

  it('does not claim unsupported APIs', () => {
    const report = detectCapabilities();
    // jsdom does not provide these APIs by default.
    expect(report.webGpu).toBe(false);
    expect(report.microphone).toBe(false);
    expect(report.mediaRecorder).toBe(false);
  });
});