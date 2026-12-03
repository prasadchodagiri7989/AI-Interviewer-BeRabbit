import { useCallback, useEffect, useRef, useState } from "react";

export interface SpeechToken {
  text: string;
  start: number;
  end: number;
  isWord: boolean;
  wordIndex: number;
}

/**
 * Splits text into whitespace and non-whitespace tokens with exact character offsets
 * so SpeechSynthesisUtterance `charIndex` boundary events map 1-to-1 to rendered spans.
 */
export function tokenizeText(text: string): SpeechToken[] {
  const tokens: SpeechToken[] = [];
  const regex = /\S+|\s+/g;
  let match: RegExpExecArray | null;
  let wordCounter = 0;

  while ((match = regex.exec(text)) !== null) {
    const value = match[0];
    const isWord = !/^\s+$/.test(value);
    tokens.push({
      text: value,
      start: match.index,
      end: match.index + value.length,
      isWord,
      wordIndex: isWord ? wordCounter++ : -1,
    });
  }

  return tokens;
}

/**
 * Binary-searches word tokens to find the word index corresponding to a `charIndex`.
 */
export function findWordIndexAtCharIndex(tokens: SpeechToken[], charIndex: number): number {
  const wordTokens = tokens.filter((t) => t.isWord);
  if (wordTokens.length === 0) return -1;

  let low = 0;
  let high = wordTokens.length - 1;

  while (low <= high) {
    const mid = (low + high) >> 1;
    const token = wordTokens[mid];
    if (charIndex >= token.start && charIndex < token.end) {
      return token.wordIndex;
    }
    if (charIndex < token.start) {
      high = mid - 1;
    } else {
      low = mid + 1;
    }
  }

  // If charIndex landed on whitespace between words, snap to the next word (or last word).
  if (low < wordTokens.length) {
    return wordTokens[low].wordIndex;
  }
  return wordTokens[wordTokens.length - 1].wordIndex;
}

function selectPreferredVoice(): SpeechSynthesisVoice | undefined {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return undefined;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return undefined;

  return (
    voices.find((v) => v.lang.startsWith("en") && v.name.toLowerCase().includes("natural")) ||
    voices.find((v) => v.lang.startsWith("en") && v.localService) ||
    voices.find((v) => v.lang.startsWith("en"))
  );
}

export interface SpeechSyncState {
  isSpeaking: boolean;
  activeMessageId: string | null;
  activeWordIndex: number;
  hasWordBoundaries: boolean;
  speak: (text: string, messageId: string, options?: { rate?: number; muted?: boolean }) => void;
  cancel: () => void;
}

export function useSpeechSync(): SpeechSyncState {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [activeMessageId, setActiveMessageId] = useState<string | null>(null);
  const [activeWordIndex, setActiveWordIndex] = useState(-1);
  const [hasWordBoundaries, setHasWordBoundaries] = useState(false);

  // Monotonic session counter prevents stale utterance callbacks from mutating state.
  const sessionIdRef = useRef(0);
  // Retain reference to active utterance to prevent Chromium premature GC.
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  const cancel = useCallback(() => {
    sessionIdRef.current += 1;
    utteranceRef.current = null;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
    setActiveMessageId(null);
    setActiveWordIndex(-1);
    setHasWordBoundaries(false);
  }, []);

  const speak = useCallback(
    (text: string, messageId: string, options?: { rate?: number; muted?: boolean }) => {
      const rate = options?.rate ?? 1.0;
      const muted = options?.muted ?? false;

      sessionIdRef.current += 1;
      const mySession = sessionIdRef.current;

      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }

      setIsSpeaking(false);
      setActiveMessageId(null);
      setActiveWordIndex(-1);
      setHasWordBoundaries(false);
      utteranceRef.current = null;

      if (muted || !text.trim() || typeof window === "undefined" || !("speechSynthesis" in window)) {
        return;
      }

      const tokens = tokenizeText(text);
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = rate;
      utter.pitch = 1.0;

      const voice = selectPreferredVoice();
      if (voice) utter.voice = voice;

      utter.onstart = () => {
        if (sessionIdRef.current !== mySession) return;
        setIsSpeaking(true);
        setActiveMessageId(messageId);
        setActiveWordIndex(-1);
        setHasWordBoundaries(false);
      };

      utter.onboundary = (event: SpeechSynthesisEvent) => {
        if (sessionIdRef.current !== mySession) return;
        if (event.name && event.name !== "word") return;
        const wordIdx = findWordIndexAtCharIndex(tokens, event.charIndex);
        if (wordIdx >= 0) {
          setHasWordBoundaries(true);
          setActiveWordIndex(wordIdx);
        }
      };

      const finish = () => {
        if (sessionIdRef.current !== mySession) return;
        utteranceRef.current = null;
        setIsSpeaking(false);
        setActiveMessageId(null);
        setActiveWordIndex(-1);
        setHasWordBoundaries(false);
      };

      utter.onend = finish;
      utter.onerror = finish;

      utteranceRef.current = utter;
      window.speechSynthesis.speak(utter);
    },
    []
  );

  // Pre-warm voices list if browser loads them asynchronously
  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.getVoices();
    return () => {
      sessionIdRef.current += 1;
      window.speechSynthesis.cancel();
    };
  }, []);

  return {
    isSpeaking,
    activeMessageId,
    activeWordIndex,
    hasWordBoundaries,
    speak,
    cancel,
  };
}
