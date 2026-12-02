import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Mic, Square } from 'lucide-react';
import type { EventItem, PlaceFilters, PlaceItem } from '../types/thirdPlace';
import {
  describeVoiceResults,
  resolveVoiceSearch,
  type VoiceSearchResolution,
} from '../utils/thirdPlaceLogic';

interface VoiceSearchOverlayProps {
  events: EventItem[];
  places: PlaceItem[];
  placeFilters: PlaceFilters;
  onClose: () => void;
  onCompleteVoiceSearch: (query: string, tab: 'events' | 'places') => void;
}

type Phase = 'idle' | 'listening' | 'thinking' | 'answer';

interface VoiceAnswer {
  resolution: VoiceSearchResolution;
  reply: string;
}

// Fallback suggestions, also used when the browser has no speech recognition.
const SUGGESTIONS = [
  'Find chess events near me',
  'Show WFH cafes open late',
  'Find gardening workshops this weekend',
];

// Minimal typings for the Web Speech API (not in TypeScript's DOM lib).
interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognition(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function errorMessage(code: string): string | null {
  switch (code) {
    case 'aborted':
      return null;
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone access is blocked. Allow it in your browser settings, or tap a suggestion below.';
    case 'no-speech':
      return "I didn't catch that. Tap the mic and try again.";
    case 'audio-capture':
      return 'No microphone was found. Tap a suggestion below instead.';
    case 'network':
      return 'Voice search needs an internet connection. Tap a suggestion below instead.';
    default:
      return 'Something went wrong with voice search. Tap the mic to try again.';
  }
}

export function VoiceSearchOverlay({
  events,
  places,
  placeFilters,
  onClose,
  onCompleteVoiceSearch,
}: VoiceSearchOverlayProps) {
  const [isSupported] = useState(() => getSpeechRecognition() !== null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [transcript, setTranscript] = useState('');
  const [answer, setAnswer] = useState<VoiceAnswer | null>(null);
  const [notice, setNotice] = useState<string | null>(
    isSupported ? null : "Voice input isn't available in this browser. Tap a suggestion below to try it."
  );

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const transcriptRef = useRef('');
  const timersRef = useRef<number[]>([]);

  // Keep the latest props available to async callbacks.
  const latestRef = useRef({ events, places, placeFilters, onCompleteVoiceSearch });
  latestRef.current = { events, places, placeFilters, onCompleteVoiceSearch };

  const schedule = useCallback((fn: () => void, ms: number) => {
    timersRef.current.push(window.setTimeout(fn, ms));
  }, []);

  const resetActivity = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    const recognition = recognitionRef.current;
    if (recognition) {
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      recognition.abort();
      recognitionRef.current = null;
    }
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
  }, []);

  useEffect(() => resetActivity, [resetActivity]);

  const goToResults = useCallback((resolution: VoiceSearchResolution) => {
    latestRef.current.onCompleteVoiceSearch(resolution.query, resolution.tab);
  }, []);

  const speakThenAdvance = useCallback(
    (result: VoiceAnswer) => {
      const hasResults =
        result.resolution.events.length + result.resolution.places.length > 0;
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        if (hasResults) schedule(() => goToResults(result.resolution), 900);
      };

      const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
      if (synth && typeof SpeechSynthesisUtterance !== 'undefined') {
        const utterance = new SpeechSynthesisUtterance(result.reply);
        utterance.lang = 'en-US';
        utterance.rate = 1.05;
        utterance.onend = finish;
        utterance.onerror = finish;
        synth.cancel();
        synth.speak(utterance);
        // Some browsers never fire onend; don't get stuck waiting.
        schedule(finish, Math.max(4000, result.reply.length * 75));
      } else {
        schedule(finish, 2500);
      }
    },
    [goToResults, schedule]
  );

  const processTranscript = useCallback(
    (text: string) => {
      setPhase('thinking');
      schedule(() => {
        const { events: evts, places: plcs, placeFilters: filters } = latestRef.current;
        const resolution = resolveVoiceSearch(text, evts, plcs, filters);
        const result = { resolution, reply: describeVoiceResults(resolution) };
        setAnswer(result);
        setPhase('answer');
        speakThenAdvance(result);
      }, 700);
    },
    [schedule, speakThenAdvance]
  );

  const startListening = useCallback(() => {
    const Recognition = getSpeechRecognition();
    if (!Recognition) return;
    resetActivity();

    const recognition = new Recognition();
    recognition.lang = 'en-US';
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const text = Array.from(event.results)
        .map((result) => result[0]?.transcript ?? '')
        .join('')
        .trim();
      transcriptRef.current = text;
      setTranscript(text);
    };
    recognition.onerror = (event) => {
      const message = errorMessage(event.error);
      if (message) setNotice(message);
    };
    recognition.onend = () => {
      recognitionRef.current = null;
      const text = transcriptRef.current;
      if (text) {
        processTranscript(text);
      } else {
        setPhase('idle');
      }
    };

    transcriptRef.current = '';
    setTranscript('');
    setAnswer(null);
    setNotice(null);
    setPhase('listening');
    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      recognitionRef.current = null;
      setPhase('idle');
      setNotice('Tap the mic to start talking.');
    }
  }, [processTranscript, resetActivity]);

  const stopListening = useCallback(() => {
    recognitionRef.current?.stop();
  }, []);

  // Simulates someone saying a suggestion, word by word.
  const runSuggestion = useCallback(
    (sentence: string) => {
      resetActivity();
      setAnswer(null);
      if (isSupported) setNotice(null);
      setPhase('listening');
      const words = sentence.split(' ');
      words.forEach((_, index) => {
        schedule(() => {
          const partial = words.slice(0, index + 1).join(' ');
          transcriptRef.current = partial;
          setTranscript(partial);
        }, 220 * (index + 1));
      });
      schedule(() => processTranscript(sentence), 220 * words.length + 500);
    },
    [isSupported, processTranscript, resetActivity, schedule]
  );

  const isListening = phase === 'listening';
  const resultCount = answer
    ? answer.resolution.tab === 'events'
      ? answer.resolution.events.length
      : answer.resolution.places.length
    : 0;

  const statusText = isListening
    ? 'Listening…'
    : phase === 'thinking'
      ? 'Thinking…'
      : isSupported
        ? 'Tap to speak'
        : '';

  return (
    <div
      className="absolute inset-0 z-50 bg-[#131515] text-[#FFFAFB] flex flex-col justify-between p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Voice Search"
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => {
            resetActivity();
            onClose();
          }}
          aria-label="Go back"
          className="w-10 h-10 -ml-2 rounded-full bg-[#2B2C28] text-[#FFFAFB] flex items-center justify-center hover:bg-[#339989] transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <span className="text-[13px] font-semibold tracking-wider text-[#7DE2D1]">
          VOICE SEARCH
        </span>
        <div className="w-10 h-10 -mr-2" aria-hidden="true" />
      </div>

      {/* Conversation */}
      <div className="flex-1 flex flex-col justify-center gap-5 py-4" aria-live="polite">
        {(phase === 'idle' || phase === 'listening') && !transcript && !answer ? (
          <p className="text-center text-[18px] font-semibold leading-snug text-[#FFFAFB] px-2">
            What kind of spot are you in the mood for today?
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex justify-end" data-testid="voice-user-bubble">
              <div className="max-w-[82%] rounded-2xl rounded-br-sm bg-[#339989] text-[#FFFAFB] px-4 py-3 text-[14.5px] font-semibold shadow-sm">
                {transcript ? (
                  <>&ldquo;{transcript}&rdquo;</>
                ) : (
                  <span className="text-[#FFFAFB]/70 font-medium">Listening…</span>
                )}
              </div>
            </div>

            {phase === 'thinking' && (
              <div className="flex justify-start">
                <div
                  className="rounded-2xl rounded-bl-sm bg-[#2B2C28] border border-[#7DE2D1]/30 px-4 py-3.5 flex gap-1.5"
                  aria-label="Thinking"
                >
                  {[0, 150, 300].map((delay) => (
                    <span
                      key={delay}
                      className="w-2 h-2 rounded-full bg-[#7DE2D1] animate-bounce"
                      style={{ animationDelay: `${delay}ms` }}
                    />
                  ))}
                </div>
              </div>
            )}

            {phase === 'answer' && answer && (
              <>
                <div className="flex justify-start" data-testid="voice-assistant-bubble">
                  <div className="max-w-[88%] rounded-2xl rounded-bl-sm bg-[#2B2C28] border border-[#7DE2D1]/30 text-[#FFFAFB] px-4 py-3 text-[13.5px] leading-relaxed">
                    {answer.reply}
                  </div>
                </div>

                {resultCount > 0 && (
                  <div className="pt-1 flex justify-center">
                    <button
                      type="button"
                      onClick={() => {
                        resetActivity();
                        goToResults(answer.resolution);
                      }}
                      className="inline-flex items-center gap-2 px-5 min-h-[44px] rounded-xl bg-[#7DE2D1] text-[#131515] text-[14px] font-bold hover:bg-[#FFFAFB] transition-colors"
                    >
                      <span>
                        View {resultCount} {resultCount === 1 ? 'Result' : 'Results'}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {notice && (
          <p className="text-center text-[12.5px] leading-snug text-[#FFFAFB]/70 px-4">
            {notice}
          </p>
        )}

        {/* Suggestions */}
        {phase !== 'thinking' && (
          <div className="space-y-2">
            <p className="text-[11px] font-semibold text-[#FFFAFB]/55 text-center">
              Try saying
            </p>
            <div className="flex flex-wrap justify-center gap-1.5">
              {SUGGESTIONS.map((sentence) => (
                <button
                  key={sentence}
                  type="button"
                  onClick={() => runSuggestion(sentence)}
                  className="px-3 py-1.5 rounded-full text-[11.5px] font-medium border border-[#FFFAFB]/20 bg-[#2B2C28] text-[#FFFAFB]/80 hover:border-[#7DE2D1]/60 transition-colors"
                >
                  {sentence}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Mic: tap to record, tap again to stop */}
      <div className="flex flex-col items-center gap-2 pt-2 pb-28">
        <p className="h-6 text-[13px] font-semibold text-[#7DE2D1]">{statusText}</p>
        <div className="relative flex items-center justify-center w-28 h-28">
          {isListening && (
            <>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-2 rounded-full border border-[#7DE2D1]/55 tp-mic-halo-pulse"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-2 rounded-full border border-[#339989]/60 tp-mic-halo-pulse-delayed"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-1 rounded-full bg-[conic-gradient(from_0deg,rgba(125,226,209,0.55),rgba(51,153,137,0.12),rgba(125,226,209,0.55))] blur-[6px] tp-mic-halo-orbit"
              />
            </>
          )}
          <button
            type="button"
            onClick={isListening ? stopListening : startListening}
            disabled={!isSupported || phase === 'thinking'}
            aria-label={isListening ? 'Stop listening' : 'Start talking'}
            className={`relative z-10 w-20 h-20 rounded-full text-[#FFFAFB] flex items-center justify-center transition-all disabled:opacity-60 ${
              isListening
                ? 'bg-[#339989] shadow-[0_0_24px_rgba(125,226,209,0.35)]'
                : 'bg-[#339989] hover:bg-[#3fb09e]'
            }`}
          >
            {isListening && recognitionRef.current ? (
              <Square className="w-7 h-7" fill="currentColor" strokeWidth={0} />
            ) : (
              <Mic className="w-9 h-9" strokeWidth={2} />
            )}
          </button>
        </div>

      </div>
    </div>
  );
}
