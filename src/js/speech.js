/**
 * RythuSathi Speech & Audio Service
 * Provides Voice Input (SpeechRecognition) and Voice Output (SpeechSynthesis)
 * across 8 Indian languages: English, Telugu, Hindi, Tamil, Kannada, Marathi, Urdu, Bengali.
 */

const LANG_MAP = {
  en: 'en-IN',
  te: 'te-IN',
  hi: 'hi-IN',
  ta: 'ta-IN',
  kn: 'kn-IN',
  mr: 'mr-IN',
  ur: 'ur-IN',
  bn: 'bn-IN',
};

let currentRecognition = null;
let isCurrentlySpeaking = false;

export function isSpeechRecognitionSupported() {
  return 'webkitSpeechRecognition' in window || 'SpeechRecognition' in window;
}

export function isSpeechSynthesisSupported() {
  return 'speechSynthesis' in window;
}

export function startListening({
  lang = 'en',
  onStart = () => {},
  onResult = () => {},
  onError = () => {},
  onEnd = () => {},
}) {
  if (!isSpeechRecognitionSupported()) {
    onError('not_supported');
    return null;
  }

  stopListening();

  try {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SpeechRecognition();

    recognition.lang = LANG_MAP[lang] || 'en-IN';
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      onStart();
    };

    recognition.onresult = (event) => {
      let transcript = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
      }
      const isFinal = event.results[event.results.length - 1].isFinal;
      onResult(transcript, isFinal);
    };

    recognition.onerror = (event) => {
      console.warn('Speech recognition error:', event.error);
      onError(event.error);
    };

    recognition.onend = () => {
      currentRecognition = null;
      onEnd();
    };

    recognition.start();
    currentRecognition = recognition;
    return recognition;
  } catch (err) {
    console.error('Speech recognition startup failure:', err);
    onError('init_failed');
    return null;
  }
}

export function stopListening() {
  if (currentRecognition) {
    try {
      currentRecognition.stop();
    } catch {
      // ignore
    }
    currentRecognition = null;
  }
}

export function speakText(text, lang = 'en', onStart = () => {}, onEnd = () => {}) {
  if (!isSpeechSynthesisSupported()) {
    console.warn('Speech synthesis not supported in this browser');
    onEnd();
    return;
  }

  stopSpeaking();

  if (!text || !text.trim()) {
    onEnd();
    return;
  }

  const cleanText = text
    .replace(/[#*`_~]/g, '')
    .replace(/http\S+/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  const utterance = new SpeechSynthesisUtterance(cleanText);
  const targetCode = LANG_MAP[lang] || 'en-IN';
  utterance.lang = targetCode;
  utterance.rate = 0.94;
  utterance.pitch = 1.0;

  const voices = window.speechSynthesis.getVoices();
  const shortLang = targetCode.slice(0, 2);
  const exactVoice = voices.find((v) => v.lang.toLowerCase() === targetCode.toLowerCase());
  const prefixVoice = voices.find((v) => v.lang.toLowerCase().startsWith(shortLang));
  if (exactVoice || prefixVoice) {
    utterance.voice = exactVoice || prefixVoice;
  }

  utterance.onstart = () => {
    isCurrentlySpeaking = true;
    onStart();
  };

  utterance.onend = () => {
    isCurrentlySpeaking = false;
    onEnd();
  };

  utterance.onerror = (e) => {
    console.warn('Speech synthesis error:', e);
    isCurrentlySpeaking = false;
    onEnd();
  };

  window.speechSynthesis.speak(utterance);
}

export function stopSpeaking() {
  if (isSpeechSynthesisSupported()) {
    window.speechSynthesis.cancel();
    isCurrentlySpeaking = false;
  }
}

export function isSpeaking() {
  return isCurrentlySpeaking;
}

export function announceToScreenReader(message) {
  const announcer = document.getElementById('a11yLiveAnnouncer');
  if (announcer) {
    announcer.textContent = '';
    setTimeout(() => {
      announcer.textContent = message;
    }, 50);
  }
}
