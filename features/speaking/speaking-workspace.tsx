'use client';

import { useEffect, useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Textarea } from '@/components/ui/field';
import { logPractice } from '@/features/progress/progress-service';

const PROMPTS = [
  'Describe your favourite place to relax.',
  'Talk about a skill you want to learn.',
  'Explain how to make your favourite meal.',
  'Describe a memorable journey.',
];

export function SpeakingWorkspace() {
  const [prompt, setPrompt] = useState<string>(PROMPTS[0] ?? '');
  const [transcript, setTranscript] = useState('');
  const [recording, setRecording] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    return () => {
      if (audioUrl?.startsWith('blob:')) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  const startRecording = async () => {
    setError(null);
    if (audioUrl?.startsWith('blob:')) URL.revokeObjectURL(audioUrl);
    setAudioUrl(null);
    chunksRef.current = [];
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const url = URL.createObjectURL(blob);
        setAudioUrl(url);
        stream.getTracks().forEach((track) => track.stop());
      };
      recorder.start();
      setRecording(true);
    } catch {
      setError('Microphone access is not available in this browser.');
    }
  };

  const stopRecording = () => {
    mediaRecorderRef.current?.stop();
    setRecording(false);
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      await logPractice({
        userId: null,
        kind: 'speaking',
        title: prompt.slice(0, 200),
        durationMinutes: null,
        score: null,
        notes: transcript,
      });
      setTranscript('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save this attempt.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {error ? (
        <p role="alert" className="rounded-xl border border-danger/30 bg-danger/5 px-4 py-2.5 text-sm text-danger">
          {error}
        </p>
      ) : null}

      <Card>
        <CardHeader title="Speaking practice" description="Record yourself, review the audio and save your attempt." />
        <CardBody className="space-y-4">
          <label className="space-y-1.5 text-sm">
            <span className="block font-medium text-content">Prompt</span>
            <select
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              className="h-11 w-full rounded-xl border border-line bg-base-sunken px-3 text-content"
            >
              {PROMPTS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>

          <div className="flex flex-wrap gap-2">
            {recording ? (
              <Button size="sm" variant="danger" onClick={stopRecording}>
                Stop recording
              </Button>
            ) : (
              <Button size="sm" onClick={() => void startRecording()}>
                Start recording
              </Button>
            )}
            {recording ? <Badge tone="warning">Recording…</Badge> : null}
          </div>

          {audioUrl ? (
            <audio controls src={audioUrl} className="w-full" aria-label="Your recording" />
          ) : (
            <p className="text-sm text-content-faint">No recording yet.</p>
          )}

          <Textarea
            label="Transcript or notes (optional)"
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder="Write what you said or notes for review."
          />

          <Button size="sm" onClick={() => void handleSave()} disabled={saving}>
            {saving ? 'Saving…' : 'Save attempt'}
          </Button>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Tips" description="Practice short, clear answers." />
        <CardBody className="space-y-2 text-sm text-content-muted">
          <p>Record for 30 to 60 seconds.</p>
          <p>Listen back and note pronunciation or grammar issues.</p>
          <p>Try the same prompt again and compare.</p>
        </CardBody>
      </Card>
    </div>
  );
}