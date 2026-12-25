'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Textarea } from '@/components/ui/field';
import { EmptyState } from '@/components/ui/states';
import { detectCapabilities, estimateStorage } from '@/lib/capabilities';

export function ToolsWorkspace() {
  const caps = detectCapabilities();
  const [storage, setStorage] = useState<{ usage: number; quota: number } | null>(null);
  const [transcript, setTranscript] = useState('');
  const [listening, setListening] = useState(false);
  const [speakText, setSpeakText] = useState('');
  const [recording, setRecording] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [mindMapInput, setMindMapInput] = useState('');
  const [mindMap, setMindMap] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recognitionRef = useRef<unknown>(null);

  useEffect(() => {
    void estimateStorage().then(setStorage);
  }, []);

  const startListening = () => {
    const speechWindow = window as {
      SpeechRecognition?: new () => { start: () => void; stop: () => void; onresult: unknown; onend: unknown; lang: string; interimResults: boolean };
      webkitSpeechRecognition?: new () => { start: () => void; stop: () => void; onresult: unknown; onend: unknown; lang: string; interimResults: boolean };
    };
    const SpeechRecognition = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
    if (!SpeechRecognition) return;
    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.interimResults = true;
    recognition.onresult = (event: unknown) => {
      const results = (event as { results?: ArrayLike<unknown> }).results;
      const text = results
        ? Array.from(results)
            .map((result) => (result as { 0?: { transcript?: string } })[0]?.transcript ?? '')
            .join(' ')
        : '';
      setTranscript(text);
    };
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    recognition.start();
    setListening(true);
  };

  const stopListening = () => {
    (recognitionRef.current as { stop?: () => void } | null)?.stop?.();
    setListening(false);
  };

  const speak = () => {
    if (!window.speechSynthesis) return;
    const utterance = new SpeechSynthesisUtterance(speakText);
    utterance.lang = 'en-US';
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  };

  const startRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia) return;
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        setAudioUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((track) => track.stop());
      };
      recorder.start();
      recorderRef.current = recorder;
      setRecording(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Microphone access failed.');
    }
  };

  const stopRecording = () => {
    recorderRef.current?.stop();
    setRecording(false);
  };

  const generateMindMap = async () => {
    if (!mindMapInput.trim()) return;
    setBusy(true);
    setError(null);
    setMindMap(null);
    try {
      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          task: 'tutor',
          messages: [
            { role: 'system', content: 'Create a mind map as a nested bullet list. Do not add extra text.' },
            { role: 'user', content: mindMapInput },
          ],
        }),
      });
      if (!response.ok || !response.body) throw new Error('AI is not available.');
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let text = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const parsed = JSON.parse(line) as { type: string; text?: string };
            if (parsed.type === 'text' && parsed.text) text += parsed.text;
          } catch {
            // Ignore malformed lines.
          }
        }
      }
      setMindMap(text || 'No result returned.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Mind map generation failed.');
    } finally {
      setBusy(false);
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
        <CardHeader title="Device capabilities" />
        <CardBody className="grid gap-2 sm:grid-cols-2 text-sm">
          {Object.entries(caps).map(([key, value]) => (
            <div key={key} className="flex items-center justify-between rounded-lg border border-line px-3 py-2">
              <span className="text-content">{key}</span>
              <span className={value ? 'text-success' : 'text-content-muted'}>{value ? 'Supported' : 'Not supported'}</span>
            </div>
          ))}
          {storage ? (
            <div className="sm:col-span-2 text-xs text-content-muted">
              Storage used: {Math.round(storage.usage / 1024 / 1024)} MB of {Math.round(storage.quota / 1024 / 1024)} MB
            </div>
          ) : null}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Local AI (optional)" description="Large models are not loaded automatically." />
        <CardBody className="space-y-3 text-sm text-content-muted">
          <p>
            This build does not include a downloadable local model. Cloud AI remains available when configured.
          </p>
          <Button size="sm" disabled>
            Install local model
          </Button>
          <p className="text-xs">Installation, cancellation and removal will appear here when a model is configured.</p>
        </CardBody>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Voice to text" />
          <CardBody className="space-y-3">
            {caps.speechRecognition ? (
              <>
                <div className="flex gap-2">
                  <Button size="sm" onClick={listening ? stopListening : startListening}>
                    {listening ? 'Stop' : 'Start'}
                  </Button>
                </div>
                <Textarea label="Transcript" value={transcript} onChange={(e) => setTranscript(e.target.value)} className="min-h-24" />
              </>
            ) : (
              <EmptyState title="Not supported" description="Speech recognition is not available in this browser." />
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Text to speech" />
          <CardBody className="space-y-3">
            {caps.speechSynthesis ? (
              <>
                <Textarea label="Text" value={speakText} onChange={(e) => setSpeakText(e.target.value)} className="min-h-24" />
                <Button size="sm" onClick={speak} disabled={!speakText.trim()}>
                  Speak
                </Button>
              </>
            ) : (
              <EmptyState title="Not supported" description="Speech synthesis is not available in this browser." />
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Pronunciation practice" />
          <CardBody className="space-y-3">
            {caps.microphone && caps.mediaRecorder ? (
              <>
                <p className="text-sm text-content-muted">Record yourself, then compare with text-to-speech.</p>
                <div className="flex gap-2">
                  <Button size="sm" onClick={recording ? stopRecording : startRecording}>
                    {recording ? 'Stop recording' : 'Start recording'}
                  </Button>
                </div>
                {audioUrl ? <audio controls src={audioUrl} className="w-full" /> : null}
              </>
            ) : (
              <EmptyState title="Not supported" description="Microphone recording is not available in this browser." />
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="OCR" />
          <CardBody>
            <EmptyState title="Not supported" description="OCR is not available in this build." />
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="Mind map generator" />
        <CardBody className="space-y-3">
          <Textarea label="Source text" value={mindMapInput} onChange={(e) => setMindMapInput(e.target.value)} className="min-h-24" />
          <Button size="sm" onClick={() => void generateMindMap()} disabled={busy || !mindMapInput.trim()}>
            {busy ? 'Generating…' : 'Generate'}
          </Button>
          {mindMap ? <pre className="whitespace-pre-wrap rounded-xl border border-line bg-base-sunken p-3 text-sm text-content">{mindMap}</pre> : null}
        </CardBody>
      </Card>
    </div>
  );
}