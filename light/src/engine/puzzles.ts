import { DEFAULT_FALLBACK_BG, type StoryPage } from '../utils/gameConfig';
import { escapeCommunityHtml } from '../utils/playerProgress';

export interface PuzzleEngineBridge {
    getCurrentPage: () => StoryPage | undefined;
    getInventory: () => Array<{ name: string; icon?: string; url?: string; seen?: boolean }>;
    setInventory: (next: Array<{ name: string; icon?: string; url?: string; seen?: boolean }>) => void;
    getGlobalBg: () => string;
    autoSave: () => void;
    showToast: (msg: string) => void;
    awardPoints: (amount: number, pageId?: string) => void;
    advanceFromCurrentPage: (defaultAwardPoints?: number) => void;
    cancelPlayerTaskScreen: (stopTaskFn?: () => void) => void;
    pushBackTrapState: (view: string, subState?: string) => void;
    enterFullScreen: () => boolean;
}

export const MACHINE_SYMBOLS: string[] = [
    '<circle cx="12" cy="8" r="5"></circle><line x1="12" y1="13" x2="12" y2="21"></line><line x1="8" y1="17" x2="16" y2="17"></line>',
    '<path d="M10 7 c 0 -4, 6 -4, 6 0 c 0 4, -6 5, -6 9 c 0 4, 6 4, 6 0 c 0 -4, -6 -5, -6 -9"></path>',
    '<path d="M16 5 C 10 3, 6 7, 7 13 C 8 18, 14 19, 17 15 C 19 11, 15 8, 12 11"></path><circle cx="13" cy="14" r="1.5" fill="#8c9cad" stroke="none"></circle>',
    '<circle cx="12" cy="12" r="7"></circle><circle cx="12" cy="12" r="2" fill="#8c9cad" stroke="none"></circle>',
    '<polygon points="12,4 4,18 20,18"></polygon><circle cx="12" cy="13" r="2" fill="#8c9cad" stroke="none"></circle>',
    '<rect x="6" y="6" width="12" height="12"></rect><line x1="6" y1="6" x2="18" y2="18"></line>',
    '<path d="M5 8 Q 8 4, 12 8 T 19 8 M5 12 Q 8 8, 12 12 T 19 12 M5 16 Q 8 12, 12 16 T 19 16"></path>',
    '<polygon points="12,3 15,9 22,9 16,14 18,21 12,17 6,21 8,14 2,9 9,9"></polygon>',
    '<polygon points="12,3 21,12 12,21 3,12"></polygon><line x1="12" y1="3" x2="12" y2="21"></line><line x1="3" y1="12" x2="21" y2="12"></line>',
    '<polygon points="12,3 20,7.5 20,16.5 12,21 4,16.5 4,7.5"></polygon>',
    '<path d="M8 8 C 3 8, 3 16, 8 16 C 14 16, 10 8, 16 8 C 21 8, 21 16, 16 16 C 10 16, 14 8, 8 8 Z"></path>',
    '<path d="M20 12 A 8 8 0 0 1 9 5 A 8 8 0 0 0 9 19 A 8 8 0 0 1 20 12 Z"></path>'
];

export const MACHINE_SYMBOL_LABELS: string[] = [
    '0: Key Cross',
    '1: Infinity Loop',
    '2: Spiral Eye',
    '3: Bullseye Ring',
    '4: Delta Eye',
    '5: Crossed Square',
    '6: Triple Wave',
    '7: Five Star',
    '8: Diamond Grid',
    '9: Hexagon',
    '10: Figure Eight',
    '11: Crescent Moon'
];

const MORSE_DICT: Record<string, string> = {
    A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---',
    K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-',
    U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..',
    '0': '-----', '1': '.----', '2': '..---', '3': '...--', '4': '....-', '5': '.....', '6': '-....', '7': '--...', '8': '---..', '9': '----.',
    ' ': ' '
};

const MAX_CALL_TTS_LENGTH = 1200;
const DEFAULT_CALL_PITCH_SHIFT_SEMITONES = -5.5;
const DEFAULT_DISTORTION_DRIVE = 28;
const MALE_VOICE_TOKENS = [
    'szabolcs', 'tamas', 'tamás', 'andras', 'andrás', 'bela', 'béla', 'miklos', 'miklós',
    'istvan', 'istván', 'laszlo', 'lászló', 'peter', 'péter', 'gabor', 'gábor', 'janos', 'jános',
    'ferenc', 'zoltan', 'zoltán', 'csaba', 'balazs', 'balázs', 'david', 'dávid', 'daniel',
    'george', 'arthur', 'oliver', 'mark', 'james', 'guy', 'andrew', 'brian', 'steffan', 'ryan',
    'eric', 'adam', 'alex', 'fred', 'ralph', 'bruce', 'thomas', 'paul', 'male', 'man', 'baritone', 'bass', 'deep'
];
const FEMALE_VOICE_TOKENS = [
    'noemi', 'noémi', 'tunde', 'tünde', 'eszter', 'reka', 'réka', 'anna', 'katinka', 'zita',
    'mariska', 'sara', 'sára', 'petra', 'julia', 'júlia', 'lilla', 'katalin', 'eva', 'éva',
    'zsofia', 'zsófia', 'dora', 'dóra', 'virag', 'virág', 'nikolett', 'samantha', 'victoria',
    'karen', 'moira', 'tessa', 'fiona', 'zira', 'hazel', 'susan', 'jenny', 'aria', 'ava', 'emma',
    'olivia', 'monica', 'female', 'woman', 'girl', 'google magyar', 'google us english', 'google uk english female'
];

const hasWholeVoiceToken = (text: string, token: string): boolean => {
    const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?:^|[^a-záéíóöőúüű0-9])${escaped}(?:$|[^a-záéíóöőúüű0-9])`, 'i').test(text);
};

export const sanitizeCallTtsText = (rawText: unknown): string => {
    if (typeof rawText !== 'string') return '';
    const normalized = rawText.replace(/\r\n/g, '\n').replace(/\s+/g, ' ').trim();
    if (!normalized) return '';
    return normalized.length <= MAX_CALL_TTS_LENGTH ? normalized : normalized.slice(0, MAX_CALL_TTS_LENGTH).trim();
};

const detectSpeechLanguage = (text: string): 'hu-HU' | 'en-US' => {
    const cleaned = sanitizeCallTtsText(text);
    if (!cleaned) return 'hu-HU';
    if (/[őűŐŰ]/.test(cleaned) || /[áéíóöúüÁÉÍÓÖÚÜ]/.test(cleaned)) return 'hu-HU';
    if (/\b(az|és|hogy|nem|egy|vagy|van|lesz|itt|ott|ki|mi|ne|meg)\b/i.test(cleaned)) return 'hu-HU';
    return 'en-US';
};

const buildMysteriousSpeechSettings = (rawText: unknown) => {
    const text = sanitizeCallTtsText(rawText);
    if (!text) return null;
    return { text, lang: detectSpeechLanguage(text), pitch: 0.1, rate: 0.78, volume: 1.0 };
};

const selectMysteriousVoiceIndex = (voices: SpeechSynthesisVoice[], targetLang: string): number => {
    if (!Array.isArray(voices) || voices.length === 0) return -1;
    const normalizedLang = (targetLang || 'hu-HU').toLowerCase();
    const langPrefix = normalizedLang.split('-')[0];
    let bestIdx = 0;
    let bestScore = -Infinity;
    for (let i = 0; i < voices.length; i++) {
        const v = voices[i];
        if (!v) continue;
        const vLang = (v.lang || '').toLowerCase();
        const vName = (v.name || '').toLowerCase();
        let score = 0;
        if (vLang === normalizedLang) score += 200;
        else if (vLang.startsWith(langPrefix)) score += 150;
        const isFemale = FEMALE_VOICE_TOKENS.some((token) => hasWholeVoiceToken(vName, token));
        const isMale = !isFemale && MALE_VOICE_TOKENS.some((token) => hasWholeVoiceToken(vName, token));
        if (isMale) score += 60;
        else if (isFemale) score -= 80;
        if (v.localService) score += 4;
        if (score > bestScore) {
            bestScore = score;
            bestIdx = i;
        }
    }
    return bestIdx;
};

const semitonesToPlaybackRate = (semitones = DEFAULT_CALL_PITCH_SHIFT_SEMITONES): number => {
    if (typeof semitones !== 'number' || !Number.isFinite(semitones)) {
        return semitonesToPlaybackRate(DEFAULT_CALL_PITCH_SHIFT_SEMITONES);
    }
    return Math.max(0.45, Math.min(1.5, Math.pow(2, semitones / 12)));
};

const buildWaveShaperCurve = (amount = DEFAULT_DISTORTION_DRIVE, samples = 1024): Float32Array<ArrayBuffer> => {
    const size = Math.max(16, Math.floor(samples));
    const k = typeof amount === 'number' && Number.isFinite(amount) ? Math.max(0, amount) : DEFAULT_DISTORTION_DRIVE;
    const curve = new Float32Array(new ArrayBuffer(size * 4));
    const deg = Math.PI / 180;
    for (let i = 0; i < size; i++) {
        const x = (i * 2) / size - 1;
        curve[i] = k === 0 ? x : ((3 + k) * x * 20 * deg) / (Math.PI + k * Math.abs(x));
    }
    return curve;
};

const estimateSpeechTimeoutMs = (text: string): number => {
    const cleaned = sanitizeCallTtsText(text);
    if (!cleaned) return 5000;
    return Math.max(5000, Math.min(45000, cleaned.length * 155));
};

const resolveCallPlaybackPlan = (page?: StoryPage) => {
    const voiceUrl = typeof page?.voiceUrl === 'string' ? page.voiceUrl.trim() : '';
    const ttsText = sanitizeCallTtsText(page?.ttsText);
    const distort = Boolean(page?.voiceDistort);
    const steps: Array<{ type: 'voiceUrl'; url: string; distort: boolean } | { type: 'tts'; text: string }> = [];
    if (voiceUrl) steps.push({ type: 'voiceUrl', url: voiceUrl, distort });
    if (ttsText) steps.push({ type: 'tts', text: ttsText });
    return { steps, useFallbackTimeout: steps.length === 0 };
};

export function initPuzzleModules(bridge: PuzzleEngineBridge) {
    // Expose machine symbols
    window.machineSymbols = MACHINE_SYMBOLS;

    // 3D PINPAD STATE
    let ppReqId: number | null = null;
    let ppRenderer: any = null;
    let ppScene: any = null;
    let ppCamera: any = null;
    let ppPinpadGroup: any = null;
    let ppResizeHandler: (() => void) | null = null;

    // AR STATE
    let arStream: MediaStream | null = null;
    const mindArState: { mindFileUrl: string | null; overlayWidth: number; overlayHeight: number } = {
        mindFileUrl: null,
        overlayWidth: 1.2,
        overlayHeight: 1.2
    };

    // CALL AUDIO / TTS STATE
    let pCallPlaybackSession = 0;
    let pCallAudioCtx: AudioContext | null = null;
    let pPhoneAmbianceNodes: AudioNode[] = [];
    let pActiveVoiceNodes: AudioNode[] = [];
    let pCallTtsSafetyTimeout: ReturnType<typeof setTimeout> | null = null;
    let pCallTimerInterval: ReturnType<typeof setInterval> | null = null;
    let pCallTimeSeconds = 0;
    let pCachedSpeechVoices: SpeechSynthesisVoice[] = [];
    window.pCallTimeout = null;

    const refreshSpeechVoices = () => {
        try {
            if (typeof window.speechSynthesis !== 'undefined' && window.speechSynthesis.getVoices) {
                const list = window.speechSynthesis.getVoices();
                if (Array.isArray(list) && list.length > 0) pCachedSpeechVoices = list;
            }
        } catch {
            // ignore
        }
    };
    refreshSpeechVoices();
    if (typeof window.speechSynthesis !== 'undefined' && typeof window.speechSynthesis.addEventListener === 'function') {
        window.speechSynthesis.addEventListener('voiceschanged', refreshSpeechVoices);
    }

    const ensureCallAudioContext = (): AudioContext | null => {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (!AudioCtx) return null;
        if (!pCallAudioCtx) {
            pCallAudioCtx = new AudioCtx();
        }
        if (pCallAudioCtx.state === 'suspended') {
            pCallAudioCtx.resume().catch(() => {});
        }
        return pCallAudioCtx;
    };

    const stopAudioNodeList = (list: AudioNode[]) => {
        list.forEach((node: any) => {
            try {
                if (typeof node.stop === 'function') node.stop();
            } catch {
                // ignore
            }
            try {
                if (typeof node.disconnect === 'function') node.disconnect();
            } catch {
                // ignore
            }
        });
    };

    const stopTelephoneLineAmbiance = () => {
        stopAudioNodeList(pPhoneAmbianceNodes);
        pPhoneAmbianceNodes = [];
    };

    const stopActiveVoiceBuffer = () => {
        stopAudioNodeList(pActiveVoiceNodes);
        pActiveVoiceNodes = [];
    };

    const startTelephoneLineAmbiance = () => {
        stopTelephoneLineAmbiance();
        const ctx = ensureCallAudioContext();
        if (!ctx) return;

        try {
            const now = ctx.currentTime;
            const clickOsc = ctx.createOscillator();
            const clickGain = ctx.createGain();
            clickOsc.type = 'triangle';
            clickOsc.frequency.setValueAtTime(160, now);
            clickOsc.frequency.exponentialRampToValueAtTime(55, now + 0.035);
            clickGain.gain.setValueAtTime(0.08, now);
            clickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
            clickOsc.connect(clickGain);
            clickGain.connect(ctx.destination);
            clickOsc.start(now);
            clickOsc.stop(now + 0.045);

            const bufferSize = ctx.sampleRate * 2;
            const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
            const data = noiseBuffer.getChannelData(0);
            for (let i = 0; i < bufferSize; i++) {
                data[i] = Math.random() * 2 - 1;
            }

            const noise = ctx.createBufferSource();
            noise.buffer = noiseBuffer;
            noise.loop = true;

            const lineShaper = ctx.createWaveShaper();
            lineShaper.curve = buildWaveShaperCurve(20, 512);
            lineShaper.oversample = '2x';

            const bandpass = ctx.createBiquadFilter();
            bandpass.type = 'bandpass';
            bandpass.frequency.value = 1050;
            bandpass.Q.value = 1.1;

            const noiseGain = ctx.createGain();
            noiseGain.gain.setValueAtTime(0.0001, now);
            noiseGain.gain.linearRampToValueAtTime(0.015, now + 0.12);

            const humOsc = ctx.createOscillator();
            humOsc.type = 'triangle';
            humOsc.frequency.value = 55;
            const humShaper = ctx.createWaveShaper();
            humShaper.curve = buildWaveShaperCurve(26, 512);
            const humFilter = ctx.createBiquadFilter();
            humFilter.type = 'lowpass';
            humFilter.frequency.value = 190;
            const humGain = ctx.createGain();
            humGain.gain.setValueAtTime(0.0001, now);
            humGain.gain.linearRampToValueAtTime(0.013, now + 0.12);

            noise.connect(lineShaper);
            lineShaper.connect(bandpass);
            bandpass.connect(noiseGain);
            noiseGain.connect(ctx.destination);

            humOsc.connect(humShaper);
            humShaper.connect(humFilter);
            humFilter.connect(humGain);
            humGain.connect(ctx.destination);

            noise.start(now);
            humOsc.start(now);

            pPhoneAmbianceNodes = [
                clickOsc, clickGain,
                noise, lineShaper, bandpass, noiseGain,
                humOsc, humShaper, humFilter, humGain
            ];
        } catch {
            stopTelephoneLineAmbiance();
        }
    };

    const playPitchShiftedAudioUrl = async (url: string, sessionId: number, onDone: () => void, onFallback: () => void) => {
        const ctx = ensureCallAudioContext();
        if (!ctx || typeof fetch !== 'function') {
            onFallback();
            return;
        }
        try {
            const resp = await fetch(url, { mode: 'cors' });
            if (!resp.ok) throw new Error('Audio fetch failed');
            const arrBuf = await resp.arrayBuffer();
            if (sessionId !== pCallPlaybackSession) return;
            const decoded = await ctx.decodeAudioData(arrBuf);
            if (sessionId !== pCallPlaybackSession) return;

            stopActiveVoiceBuffer();
            const source = ctx.createBufferSource();
            source.buffer = decoded;
            source.playbackRate.value = semitonesToPlaybackRate(DEFAULT_CALL_PITCH_SHIFT_SEMITONES);

            const lowShelf = ctx.createBiquadFilter();
            lowShelf.type = 'lowshelf';
            lowShelf.frequency.value = 160;
            lowShelf.gain.value = 6;

            const shaper = ctx.createWaveShaper();
            shaper.curve = buildWaveShaperCurve(DEFAULT_DISTORTION_DRIVE, 1024);
            shaper.oversample = '4x';

            const phoneBand = ctx.createBiquadFilter();
            phoneBand.type = 'lowpass';
            phoneBand.frequency.value = 2600;
            phoneBand.Q.value = 0.8;

            const outGain = ctx.createGain();
            outGain.gain.value = 1.15;

            source.connect(lowShelf);
            lowShelf.connect(shaper);
            shaper.connect(phoneBand);
            phoneBand.connect(outGain);
            outGain.connect(ctx.destination);

            pActiveVoiceNodes = [source, lowShelf, shaper, phoneBand, outGain];
            startTelephoneLineAmbiance();
            source.onended = () => {
                stopActiveVoiceBuffer();
                stopTelephoneLineAmbiance();
                if (sessionId === pCallPlaybackSession) onDone();
            };
            source.start(0);
        } catch {
            stopActiveVoiceBuffer();
            if (sessionId === pCallPlaybackSession) onFallback();
        }
    };

    const playMysteriousCallTts = (text: string, sessionId: number, onDone: () => void) => {
        if (sessionId !== pCallPlaybackSession) return;
        const settings = buildMysteriousSpeechSettings(text);
        if (!settings) {
            onDone();
            return;
        }
        if (typeof window.speechSynthesis === 'undefined' || typeof SpeechSynthesisUtterance === 'undefined') {
            startTelephoneLineAmbiance();
            window.pCallTimeout = setTimeout(() => {
                stopTelephoneLineAmbiance();
                if (sessionId === pCallPlaybackSession) onDone();
            }, 5000);
            return;
        }

        try {
            window.speechSynthesis.cancel();
        } catch {
            // ignore
        }

        let settled = false;
        const finishOnce = () => {
            if (settled) return;
            settled = true;
            stopTelephoneLineAmbiance();
            if (pCallTtsSafetyTimeout) {
                clearTimeout(pCallTtsSafetyTimeout);
                pCallTtsSafetyTimeout = null;
            }
            if (sessionId === pCallPlaybackSession) onDone();
        };

        const utterance = new SpeechSynthesisUtterance(settings.text);
        utterance.lang = settings.lang;
        utterance.pitch = settings.pitch;
        utterance.rate = settings.rate;
        utterance.volume = settings.volume;

        refreshSpeechVoices();
        const liveVoices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
        const voices = Array.isArray(liveVoices) && liveVoices.length > 0 ? liveVoices : pCachedSpeechVoices;
        const chosenIdx = selectMysteriousVoiceIndex(voices, settings.lang);
        if (chosenIdx >= 0 && voices[chosenIdx]) {
            utterance.voice = voices[chosenIdx];
        }

        const startedAt = Date.now();
        utterance.onend = finishOnce;
        utterance.onerror = () => {
            if (settled || sessionId !== pCallPlaybackSession) return;
            if (Date.now() - startedAt < 400 && !window.pCallTimeout) {
                window.pCallTimeout = setTimeout(finishOnce, 4000);
            } else {
                finishOnce();
            }
        };

        pCallTtsSafetyTimeout = setTimeout(finishOnce, estimateSpeechTimeoutMs(settings.text));
        startTelephoneLineAmbiance();

        try {
            window.speechSynthesis.speak(utterance);
        } catch {
            finishOnce();
        }
    };

    window.previewCallTts = () => {
        const inp = (document.getElementById('ttsText') || document.getElementById('callTtsText')) as HTMLTextAreaElement | null;
        const rawText = inp?.value || '';
        if (!rawText.trim()) {
            bridge.showToast('Enter text first to preview the mysterious male voice!');
            return;
        }
        window.pStopAllAudio();
        ensureCallAudioContext();
        const sessionId = ++pCallPlaybackSession;
        playMysteriousCallTts(rawText, sessionId, () => {});
    };

    window.pStopAllAudio = () => {
        pCallPlaybackSession++;
        stopActiveVoiceBuffer();
        stopTelephoneLineAmbiance();
        if (pCallTtsSafetyTimeout) {
            clearTimeout(pCallTtsSafetyTimeout);
            pCallTtsSafetyTimeout = null;
        }
        try {
            if (typeof window.speechSynthesis !== 'undefined') window.speechSynthesis.cancel();
        } catch {
            // ignore
        }
        const r = document.getElementById('p-ringtone-audio') as HTMLAudioElement | null;
        const v = (document.getElementById('p-voice-audio') || document.getElementById('p-call-voice-audio')) as HTMLAudioElement | null;
        if (r) {
            r.pause();
            r.currentTime = 0;
        }
        if (v) {
            v.pause();
            v.currentTime = 0;
            v.onended = null;
            v.onerror = null;
        }
        if (pCallTimerInterval) {
            clearInterval(pCallTimerInterval);
            pCallTimerInterval = null;
        }
        if (window.pCallTimeout) {
            clearTimeout(window.pCallTimeout);
            window.pCallTimeout = null;
        }
    };

    window.pEndCall = () => {
        window.pStopAllAudio();
        document.getElementById('p-call-screen')?.classList.add('hidden');
        bridge.advanceFromCurrentPage(0);
    };
    window.pDeclineCall = () => window.pEndCall();

    window.pAnswerCall = () => {
        ensureCallAudioContext();
        const sessionId = ++pCallPlaybackSession;
        const statusEl = document.getElementById('p-call-status');
        const timerEl = document.getElementById('p-call-timer');
        if (statusEl) statusEl.textContent = 'CONNECTED';
        if (timerEl) {
            timerEl.textContent = '00:00';
            timerEl.style.display = 'block';
        }
        document.getElementById('p-call-controls')?.classList.add('hidden');
        document.getElementById('p-active-ui-buttons')?.classList.remove('hidden');
        (document.getElementById('p-ringtone-audio') as HTMLAudioElement | null)?.pause();
        const voice = (document.getElementById('p-voice-audio') || document.getElementById('p-call-voice-audio')) as HTMLAudioElement | null;
        const p = bridge.getCurrentPage();
        if (window.pCallTimeout) {
            clearTimeout(window.pCallTimeout);
            window.pCallTimeout = null;
        }

        const plan = resolveCallPlaybackPlan(p);
        const runStep = (idx: number) => {
            if (sessionId !== pCallPlaybackSession) return;
            if (idx >= plan.steps.length) {
                window.pEndCall();
                return;
            }
            const step = plan.steps[idx];
            if (step.type === 'voiceUrl' && voice) {
                const fallbackToHtmlAudio = () => {
                    if (sessionId !== pCallPlaybackSession) return;
                    voice.src = step.url;
                    voice.onended = () => {
                        if (sessionId === pCallPlaybackSession) runStep(idx + 1);
                    };
                    voice.onerror = () => {
                        if (sessionId === pCallPlaybackSession) runStep(idx + 1);
                    };
                    voice.play().catch(() => {
                        if (sessionId !== pCallPlaybackSession) return;
                        if (idx + 1 < plan.steps.length) {
                            runStep(idx + 1);
                        } else {
                            window.pCallTimeout = setTimeout(() => {
                                if (sessionId === pCallPlaybackSession) window.pEndCall();
                            }, 5000);
                        }
                    });
                };

                if (step.distort) {
                    playPitchShiftedAudioUrl(step.url, sessionId, () => runStep(idx + 1), fallbackToHtmlAudio);
                } else {
                    fallbackToHtmlAudio();
                }
            } else if (step.type === 'tts') {
                playMysteriousCallTts(step.text, sessionId, () => runStep(idx + 1));
            } else {
                runStep(idx + 1);
            }
        };

        if (plan.useFallbackTimeout) {
            window.pCallTimeout = setTimeout(() => {
                if (sessionId === pCallPlaybackSession) window.pEndCall();
            }, 5000);
        } else {
            runStep(0);
        }

        pCallTimeSeconds = 0;
        if (pCallTimerInterval) clearInterval(pCallTimerInterval);
        pCallTimerInterval = setInterval(() => {
            pCallTimeSeconds++;
            const tEl = document.getElementById('p-call-timer');
            if (tEl) {
                tEl.textContent = `${Math.floor(pCallTimeSeconds / 60).toString().padStart(2, '0')}:${(pCallTimeSeconds % 60).toString().padStart(2, '0')}`;
            }
        }, 1000);
    };

    // Call swipe handles (.swipe-handle)
    (() => {
        let isDragging = false;
        let startY = 0;
        let targetEl: HTMLElement | null = null;
        const maxSlide = -90;
        const onMove = (e: any) => {
            if (!isDragging || !targetEl) return;
            const cY = e.touches ? e.touches[0].clientY : e.clientY;
            let diff = cY - startY;
            if (diff > 0) diff = 0;
            if (diff < maxSlide) diff = maxSlide;
            targetEl.style.transform = `translateY(${diff}px)`;
            if (diff <= maxSlide + 10) {
                isDragging = false;
                const elId = targetEl.id;
                targetEl.style.transform = 'translateY(0px)';
                targetEl = null;
                if (elId === 'p-handle-accept') window.pAnswerCall?.();
                else if (elId === 'p-handle-decline') window.pEndCall?.();
            }
        };
        const onDown = (e: any) => {
            const h = (e.target as HTMLElement | null)?.closest('.swipe-handle') as HTMLElement | null;
            if (!h) return;
            isDragging = true;
            targetEl = h;
            startY = e.touches ? e.touches[0].clientY : e.clientY;
            targetEl.style.transition = 'none';
        };
        const onUp = () => {
            if (!isDragging || !targetEl) return;
            isDragging = false;
            targetEl.style.transition = 'transform 0.3s ease-out';
            targetEl.style.transform = 'translateY(0px)';
            targetEl = null;
        };
        document.addEventListener('touchstart', onDown, { passive: true });
        document.addEventListener('touchmove', onMove, { passive: true });
        document.addEventListener('touchend', onUp);
        document.addEventListener('mousedown', onDown);
        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
    })();

    // --- 3D PINPAD ---
    window.pStartPinpad = (correctCode: string, secretText: string) => {
        if (typeof THREE === 'undefined') {
            bridge.showToast('3D engine failed to load.');
            return;
        }
        const screen = document.getElementById('p-pinpad-screen');
        const overlay = document.getElementById('ui-overlay-pinpad');
        const paperNote = document.getElementById('paper-note');
        const pt = document.getElementById('paper-text');
        const closeBtn = document.getElementById('p-pinpad-close-btn');
        const container = document.getElementById('pinpad-container');
        if (!screen || !container || !pt) return;

        screen.classList.remove('hidden');
        overlay?.classList.add('hidden');
        paperNote?.classList.add('hidden');
        bridge.pushBackTrapState('player', 'pinpad');

        pt.style.fontFamily = "'Caveat', cursive";
        pt.style.fontSize = '32px';
        pt.style.color = '#1a1a1a';
        pt.style.textAlign = 'center';
        pt.style.userSelect = 'none';
        closeBtn?.classList.remove('hidden');
        container.innerHTML = '';

        const codeStr = correctCode || '618';
        const codeLen = codeStr.length;
        const ppButtons: any[] = [];
        let ppCurrentInput = '';
        let ppIsProcessing = false;
        const ppDisplaySlots: any[] = [];
        const ppDigitTextures: Record<string, any> = {};
        let ppEmptyTexture: any = null;
        let ppStatusLight: any = null;
        let ppLastTapTime = 0;
        let ppIsFullscreenTriggered = false;

        ppScene = new THREE.Scene();
        ppScene.add(new THREE.AmbientLight(0xffffff, 0.4));
        const pLight = new THREE.PointLight(0xffffff, 0.8);
        pLight.position.set(5, 5, 10);
        ppScene.add(pLight);
        const dLight = new THREE.DirectionalLight(0xffffff, 0.5);
        dLight.position.set(-5, 5, 8);
        ppScene.add(dLight);

        ppCamera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000);
        ppRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        ppRenderer.setSize(window.innerWidth, window.innerHeight);
        ppRenderer.setPixelRatio(window.devicePixelRatio);
        container.appendChild(ppRenderer.domElement);

        const updateCam = () => {
            if (!ppCamera || !ppRenderer) return;
            ppCamera.aspect = window.innerWidth / window.innerHeight;
            ppCamera.updateProjectionMatrix();
            ppRenderer.setSize(window.innerWidth, window.innerHeight);
            ppCamera.position.set(
                0,
                0,
                Math.max(
                    10.5 / (2 * Math.tan(THREE.MathUtils.degToRad(22.5))),
                    7.5 / (2 * ppCamera.aspect * Math.tan(THREE.MathUtils.degToRad(22.5)))
                )
            );
        };
        ppResizeHandler = updateCam;
        window.addEventListener('resize', updateCam);
        updateCam();

        const ppRaycaster = new THREE.Raycaster();
        const ppMouse = new THREE.Vector2();

        const createTex = (t: number | null, c = '#0f0', bg = '#111') => {
            const cv = document.createElement('canvas');
            cv.width = 128;
            cv.height = 128;
            const ctx = cv.getContext('2d')!;
            ctx.fillStyle = bg;
            ctx.fillRect(0, 0, 128, 128);
            if (t !== null) {
                ctx.fillStyle = c;
                ctx.font = 'bold 90px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(String(t), 64, 64);
            }
            return new THREE.CanvasTexture(cv);
        };
        ppEmptyTexture = createTex(null);
        for (let i = 1; i <= 9; i++) ppDigitTextures[i] = createTex(i);

        ppPinpadGroup = new THREE.Group();
        ppPinpadGroup.add(new THREE.Mesh(new THREE.BoxGeometry(6, 9, 1), new THREE.MeshPhongMaterial({ color: 0x222222, shininess: 80 })));
        const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 1.5), new THREE.MeshPhongMaterial({ color: 0x111111 }));
        screenMesh.position.set(0, 3.2, 0.51);
        ppPinpadGroup.add(screenMesh);
        ppStatusLight = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 16), new THREE.MeshBasicMaterial({ color: 0x333333 }));
        ppStatusLight.position.set(1.9, 3.2, 0.55);
        ppPinpadGroup.add(ppStatusLight);

        const spacing = Math.min(1.0, 3.8 / codeLen);
        const startX = -((codeLen - 1) * spacing) / 2;
        for (let i = 0; i < codeLen; i++) {
            const slot = new THREE.Mesh(
                new THREE.PlaneGeometry(spacing * 0.8, spacing * 1.0),
                new THREE.MeshBasicMaterial({ map: ppEmptyTexture, transparent: true })
            );
            slot.position.set(startX + i * spacing, 3.2, 0.52);
            ppPinpadGroup.add(slot);
            ppDisplaySlots.push(slot);
        }

        for (let i = 1; i <= 9; i++) {
            const btnGrp = new THREE.Group();
            const btnMesh = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 0.8), [
                new THREE.MeshPhongMaterial({ color: 0x555555 }),
                new THREE.MeshPhongMaterial({ color: 0x555555 }),
                new THREE.MeshPhongMaterial({ color: 0x555555 }),
                new THREE.MeshPhongMaterial({ color: 0x333333 }),
                new THREE.MeshPhongMaterial({ map: createTex(i, '#000', '#eee') }),
                new THREE.MeshPhongMaterial({ color: 0x444444 })
            ]);
            btnMesh.userData = { id: i };
            btnGrp.position.set(-1.6 + ((i - 1) % 3) * 1.6, 1.2 - Math.floor((i - 1) / 3) * 1.6, 0.7);
            btnGrp.add(btnMesh);
            ppPinpadGroup.add(btnGrp);
            ppButtons.push(btnMesh);
        }
        ppScene.add(ppPinpadGroup);

        const valCode = () => {
            if (ppCurrentInput === codeStr) {
                ppStatusLight.material.color.setHex(0x00ff00);
                ppRenderer.domElement.style.opacity = '0';
                setTimeout(() => {
                    ppRenderer.domElement.style.display = 'none';
                    overlay?.classList.remove('hidden');
                    paperNote?.classList.remove('hidden');
                    pt.innerHTML = escapeCommunityHtml(secretText || 'SOLVED!').replace(/\n/g, '<br>');
                    closeBtn?.classList.add('hidden');
                }, 100);
            } else {
                ppStatusLight.material.color.setHex(0xff0000);
                const sPos = ppPinpadGroup.position.x;
                let shk = 0;
                const shkInt = setInterval(() => {
                    ppPinpadGroup.position.x = sPos + (Math.random() - 0.5) * 0.3;
                    shk++;
                    if (shk > 10) {
                        clearInterval(shkInt);
                        ppPinpadGroup.position.x = sPos;
                        ppCurrentInput = '';
                        ppDisplaySlots.forEach((s) => {
                            s.material.map = ppEmptyTexture;
                        });
                        ppStatusLight.material.color.setHex(0x333333);
                        ppIsProcessing = false;
                    }
                }, 30);
            }
        };

        const onDown = (e: any) => {
            if (ppIsProcessing) return;
            const now = Date.now();
            if (now - ppLastTapTime < 150) return;
            ppLastTapTime = now;
            if (!ppIsFullscreenTriggered) {
                bridge.enterFullScreen();
                ppIsFullscreenTriggered = true;
            }
            const rect = ppRenderer.domElement.getBoundingClientRect();
            const cX = e.touches ? e.touches[0].clientX : e.clientX;
            const cY = e.touches ? e.touches[0].clientY : e.clientY;
            ppMouse.x = ((cX - rect.left) / rect.width) * 2 - 1;
            ppMouse.y = -((cY - rect.top) / rect.height) * 2 + 1;
            ppRaycaster.setFromCamera(ppMouse, ppCamera);
            const ints = ppRaycaster.intersectObjects(ppButtons);
            if (ints.length > 0) {
                const btn = ints[0].object;
                btn.position.z = -0.4;
                setTimeout(() => (btn.position.z = 0), 100);
                if (ppCurrentInput.length < codeLen) {
                    ppCurrentInput += btn.userData.id;
                    ppDisplaySlots.forEach((s, idx) => {
                        s.material.map = idx < ppCurrentInput.length ? ppDigitTextures[ppCurrentInput[idx]] : ppEmptyTexture;
                    });
                    if (ppCurrentInput.length === codeLen) {
                        ppIsProcessing = true;
                        setTimeout(valCode, 200);
                    }
                }
            }
        };
        const onMove = (e: any) => {
            if (ppIsProcessing || !ppPinpadGroup) return;
            const rect = ppRenderer.domElement.getBoundingClientRect();
            const cX = e.touches ? e.touches[0].clientX : e.clientX;
            const cY = e.touches ? e.touches[0].clientY : e.clientY;
            ppPinpadGroup.rotation.y = THREE.MathUtils.lerp(ppPinpadGroup.rotation.y, (((cX - rect.left) / rect.width) * 2 - 1) * 0.15, 0.1);
            ppPinpadGroup.rotation.x = THREE.MathUtils.lerp(ppPinpadGroup.rotation.x, -((-((cY - rect.top) / rect.height) * 2 + 1)) * 0.15, 0.1);
        };
        ppRenderer.domElement.addEventListener('pointerdown', onDown);
        ppRenderer.domElement.addEventListener('pointermove', onMove);
        ppRenderer.domElement.addEventListener('touchstart', onDown, { passive: true });
        ppRenderer.domElement.addEventListener('touchmove', onMove, { passive: true });
        const animate = () => {
            ppReqId = requestAnimationFrame(animate);
            ppRenderer?.render(ppScene, ppCamera);
        };
        animate();
    };

    window.pStopPinpad = () => {
        if (ppReqId !== null) {
            cancelAnimationFrame(ppReqId);
            ppReqId = null;
        }
        if (ppResizeHandler) {
            window.removeEventListener('resize', ppResizeHandler);
            ppResizeHandler = null;
        }
        document.getElementById('p-pinpad-screen')?.classList.add('hidden');
        document.getElementById('ui-overlay-pinpad')?.classList.add('hidden');
        const c = document.getElementById('pinpad-container');
        if (c) c.innerHTML = '';
        ppRenderer = null;
        ppScene = null;
        ppCamera = null;
        ppPinpadGroup = null;
    };
    window.pCancelPinpad = () => bridge.cancelPlayerTaskScreen(() => window.pStopPinpad?.());
    window.pPinpadSolved = () => {
        window.pStopPinpad?.();
        bridge.advanceFromCurrentPage(5);
    };

    // --- MACHINE SYMBOL CODE LOCK ---
    window.pMachineSequence = [];
    window.pMachineCorrect = '';
    window.pMachineUnlocked = false;

    window.pStartMachine = (s1: any, s2: any, s3: any, s4: any, correctCode: string, secret: string) => {
        document.getElementById('p-machine-screen')?.classList.remove('hidden');
        bridge.pushBackTrapState('player', 'machine');
        const panel = document.getElementById('machine-panel-obj');
        panel?.classList.remove('open');
        const paper = document.getElementById('machine-secret-paper');
        if (paper) {
            paper.classList.remove('revealed');
            paper.style.pointerEvents = 'none';
            paper.innerHTML = escapeCommunityHtml(secret || 'SOLVED!').replace(/\n/g, '<br>');
        }
        window.pMachineCorrect = (correctCode || '1 8 5 9').replace(/\s+/g, '');
        window.pMachineSequence = [];
        window.pMachineUnlocked = false;

        const symCont = document.getElementById('machine-symbols-container');
        if (symCont) {
            symCont.innerHTML = `
                <svg class="machine-symbol-svg" viewBox="0 0 24 24">${MACHINE_SYMBOLS[parseInt(s1 || 0, 10) || 0]}</svg>
                <svg class="machine-symbol-svg" viewBox="0 0 24 24">${MACHINE_SYMBOLS[parseInt(s2 || 1, 10) || 0]}</svg>
                <svg class="machine-symbol-svg" viewBox="0 0 24 24">${MACHINE_SYMBOLS[parseInt(s3 || 2, 10) || 0]}</svg>
                <svg class="machine-symbol-svg" viewBox="0 0 24 24">${MACHINE_SYMBOLS[parseInt(s4 || 3, 10) || 0]}</svg>
            `;
        }
    };

    window.pMachineBtnClick = (e: any, val: string) => {
        if (window.pMachineUnlocked) return;
        const btn = e?.currentTarget as HTMLElement | null;
        if (btn) {
            btn.classList.add('flash-green');
            setTimeout(() => btn.classList.remove('flash-green'), 300);
        }
        window.pMachineSequence.push(val);
        if (window.pMachineSequence.length > 4) window.pMachineSequence.shift();

        if (window.pMachineSequence.length === 4 && window.pMachineSequence.join('') === window.pMachineCorrect) {
            window.pMachineUnlocked = true;
            setTimeout(() => {
                const btns = document.querySelectorAll('.machine-push-button');
                btns.forEach((b) => b.classList.add('flash-green'));
                setTimeout(() => {
                    document.getElementById('machine-panel-obj')?.classList.add('open');
                    setTimeout(() => {
                        const paper = document.getElementById('machine-secret-paper');
                        if (paper) {
                            paper.classList.add('revealed');
                            paper.style.pointerEvents = 'auto';
                        }
                        btns.forEach((b) => b.classList.remove('flash-green'));
                        setTimeout(() => {
                            if (!document.getElementById('p-machine-screen')?.classList.contains('hidden')) {
                                window.pMachineSolved?.();
                            }
                        }, 3000);
                    }, 800);
                }, 500);
            }, 400);
        }
    };

    window.pCancelMachine = () =>
        bridge.cancelPlayerTaskScreen(() => {
            document.getElementById('p-machine-screen')?.classList.add('hidden');
        });

    window.pMachineSolved = () => {
        document.getElementById('p-machine-screen')?.classList.add('hidden');
        bridge.advanceFromCurrentPage(5);
    };

    // --- MORSE TELEGRAPH ---
    window.updateMorsePreview = () => {
        const input = document.getElementById('morseTextVal') as HTMLInputElement | null;
        const preview = document.getElementById('morsePreviewDisplay');
        if (!input || !preview) return;
        const txt = input.value.toUpperCase();
        const out: string[] = [];
        for (let i = 0; i < txt.length; i++) {
            const char = txt[i];
            if (MORSE_DICT[char]) out.push(MORSE_DICT[char]);
        }
        preview.textContent = out.join(' ');
    };

    window.pMorseTarget = '';
    window.pMorseCurrent = '';
    window.pMorseUnlocked = false;

    window.pStartMorse = (targetText: string, secret: string) => {
        document.getElementById('p-morse-screen')?.classList.remove('hidden');
        bridge.pushBackTrapState('player', 'morse');
        document.getElementById('ui-overlay-morse')?.classList.add('hidden');
        document.getElementById('morse-paper-note')?.classList.add('hidden');

        window.pMorseUnlocked = false;
        window.pMorseCurrent = '';
        const target = (targetText || '').toUpperCase();
        const targetMorse: string[] = [];
        for (let i = 0; i < target.length; i++) {
            if (MORSE_DICT[target[i]] && target[i] !== ' ') {
                targetMorse.push(MORSE_DICT[target[i]]);
            }
        }
        window.pMorseTarget = targetMorse.join('');

        const paperText = document.getElementById('morse-paper-text');
        if (paperText) paperText.innerHTML = escapeCommunityHtml(secret || 'SOLVED!').replace(/\n/g, '<br>');
    };

    window.pMorseClick = (char: '.' | '-') => {
        if (window.pMorseUnlocked) return;
        window.pMorseCurrent += char;
        if (window.pMorseTarget && window.pMorseCurrent.length > window.pMorseTarget.length) {
            window.pMorseCurrent = window.pMorseCurrent.substring(window.pMorseCurrent.length - window.pMorseTarget.length);
        }
        if (window.pMorseTarget && window.pMorseCurrent === window.pMorseTarget) {
            window.pMorseUnlocked = true;
            setTimeout(() => {
                document.getElementById('ui-overlay-morse')?.classList.remove('hidden');
                const note = document.getElementById('morse-paper-note');
                note?.classList.remove('hidden');
                note?.classList.add('paper-reveal');
                setTimeout(() => {
                    if (!document.getElementById('p-morse-screen')?.classList.contains('hidden')) {
                        window.pMorseSolved?.();
                    }
                }, 3000);
            }, 500);
        }
    };

    window.pCancelMorse = () =>
        bridge.cancelPlayerTaskScreen(() => {
            document.getElementById('p-morse-screen')?.classList.add('hidden');
        });

    window.pMorseSolved = () => {
        document.getElementById('p-morse-screen')?.classList.add('hidden');
        bridge.advanceFromCurrentPage(15);
    };

    // --- GRIDLOCK ---
    window.updateGridlockSize = () => {
        const p = window.config?.storyPages?.[window.currentIdx];
        if (!p) return;
        const sizeEl = document.getElementById('gridlockSize') as HTMLSelectElement | null;
        const newSize = parseInt(sizeEl?.value || '8', 10) || 8;
        const newTotal = newSize * newSize;
        p.gridlockSize = newSize;

        let pat = p.gridlockPattern || '';
        pat = pat.length < newTotal ? pat.padEnd(newTotal, '0') : pat.substring(0, newTotal);
        p.gridlockPattern = pat;

        let inact = p.gridlockInactive || '';
        inact = inact.length < newTotal ? inact.padEnd(newTotal, '0') : inact.substring(0, newTotal);
        p.gridlockInactive = inact;

        bridge.autoSave();
        window.renderStudioGridlock?.();
    };

    window.renderStudioGridlock = () => {
        const p = window.config?.storyPages?.[window.currentIdx];
        if (!p) return;
        const size = parseInt(String(p.gridlockSize || 8), 10) || 8;
        const total = size * size;

        let pattern = p.gridlockPattern || '0'.repeat(total);
        let inactive = p.gridlockInactive || '0'.repeat(total);
        if (pattern.length !== total) {
            pattern = pattern.padEnd(total, '0').substring(0, total);
            p.gridlockPattern = pattern;
        }
        if (inactive.length !== total) {
            inactive = inactive.padEnd(total, '0').substring(0, total);
            p.gridlockInactive = inactive;
        }

        const container = document.getElementById('studio-gridlock-editor');
        if (!container) return;
        container.innerHTML = '';
        container.style.gridTemplateColumns = `repeat(${size}, minmax(0, 1fr))`;

        const editMode = (document.getElementById('gridlockEditMode') as HTMLSelectElement | null)?.value || 'target';

        for (let i = 0; i < total; i++) {
            const btn = document.createElement('button');
            btn.type = 'button';
            const isOn = pattern[i] === '1';
            const isInactive = inactive[i] === '1';

            if (isInactive) {
                btn.className = 'w-6 h-6 rounded-sm border bg-red-100 border-red-400 opacity-75 relative overflow-hidden';
                btn.innerHTML = '<div class="absolute inset-0 flex items-center justify-center text-[10px] text-red-600"><i class="fas fa-times"></i></div>';
            } else if (isOn) {
                btn.className = 'w-6 h-6 rounded-sm border bg-violet-600 border-violet-700 shadow-xs';
            } else {
                btn.className = 'w-6 h-6 rounded-sm border bg-white border-slate-300';
            }

            btn.onclick = () => {
                if (editMode === 'target') {
                    if (!isInactive) {
                        const newChar = isOn ? '0' : '1';
                        p.gridlockPattern = pattern.substring(0, i) + newChar + pattern.substring(i + 1);
                    } else {
                        bridge.showToast('Cannot set target on inactive button.');
                    }
                } else {
                    const newChar = isInactive ? '0' : '1';
                    p.gridlockInactive = inactive.substring(0, i) + newChar + inactive.substring(i + 1);
                    if (newChar === '1' && isOn) {
                        p.gridlockPattern = pattern.substring(0, i) + '0' + pattern.substring(i + 1);
                    }
                }
                window.renderStudioGridlock?.();
                bridge.autoSave();
            };
            container.appendChild(btn);
        }
    };

    window.pGridlockSize = 8;
    window.pGridlockCurrent = [];
    window.pGridlockTarget = '';
    window.pGridlockInactive = '';
    window.pGridlockUnlocked = false;

    window.pStartGridlock = (size: any, targetPattern: string, inactivePattern: string, secretText: string) => {
        document.getElementById('p-gridlock-screen')?.classList.remove('hidden');
        bridge.pushBackTrapState('player', 'gridlock');
        document.getElementById('ui-overlay-gridlock')?.classList.add('hidden');
        document.getElementById('gridlock-paper-note')?.classList.add('hidden');

        window.pGridlockSize = parseInt(String(size || 8), 10) || 8;
        const total = window.pGridlockSize * window.pGridlockSize;
        window.pGridlockTarget = (targetPattern || '0'.repeat(total)).padEnd(total, '0').substring(0, total);
        window.pGridlockInactive = (inactivePattern || '0'.repeat(total)).padEnd(total, '0').substring(0, total);
        window.pGridlockCurrent = Array(total).fill(false);
        window.pGridlockUnlocked = false;

        const board = document.querySelector('.photo-gridlock-board') as HTMLElement | null;
        if (board) {
            if (window.pGridlockSize <= 5) board.style.maxWidth = '240px';
            else if (window.pGridlockSize <= 7) board.style.maxWidth = '300px';
            else board.style.maxWidth = '360px';
        }

        const container = document.getElementById('player-gridlock-container');
        if (container) {
            container.innerHTML = '';
            container.style.gridTemplateColumns = `repeat(${window.pGridlockSize}, 1fr)`;
            for (let i = 0; i < total; i++) {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'photo-gridlock-btn';
                if (window.pGridlockInactive[i] === '1') {
                    btn.classList.add('inactive');
                } else {
                    btn.onclick = () => window.pGridlockClick(i);
                }
                btn.id = `p-gl-btn-${i}`;
                container.appendChild(btn);
            }
        }

        const paperText = document.getElementById('gridlock-paper-text');
        if (paperText) paperText.innerHTML = escapeCommunityHtml(secretText || 'SOLVED!').replace(/\n/g, '<br>');
    };

    window.pGridlockClick = (idx: number) => {
        if (window.pGridlockUnlocked || window.pGridlockInactive[idx] === '1') return;
        window.pGridlockCurrent[idx] = !window.pGridlockCurrent[idx];
        const btn = document.getElementById(`p-gl-btn-${idx}`);
        if (btn) btn.classList.toggle('pressed', window.pGridlockCurrent[idx]);
        window.pCheckGridlock();
    };

    window.pCheckGridlock = () => {
        const currentPatternStr = window.pGridlockCurrent.map((b: boolean) => (b ? '1' : '0')).join('');
        if (currentPatternStr === window.pGridlockTarget) {
            window.pGridlockUnlocked = true;
            setTimeout(() => {
                document.getElementById('ui-overlay-gridlock')?.classList.remove('hidden');
                const note = document.getElementById('gridlock-paper-note');
                note?.classList.remove('hidden');
                note?.classList.add('paper-reveal');
                setTimeout(() => {
                    if (!document.getElementById('p-gridlock-screen')?.classList.contains('hidden')) {
                        window.pGridlockSolved?.();
                    }
                }, 3000);
            }, 500);
        }
    };

    window.pCancelGridlock = () =>
        bridge.cancelPlayerTaskScreen(() => {
            document.getElementById('p-gridlock-screen')?.classList.add('hidden');
        });

    window.pGridlockSolved = () => {
        document.getElementById('p-gridlock-screen')?.classList.add('hidden');
        bridge.advanceFromCurrentPage(5);
    };

    // --- PHOTO PINPAD ---
    window.pPhotoPinCurrent = '';
    window.pPhotoPinCorrect = '';

    window.pStartPhotoPinpad = (correctCode: string) => {
        window.pPhotoPinCorrect = correctCode || '1234';
        window.pPhotoPinCurrent = '';
        const disp = document.getElementById('photo-pinpad-display');
        if (disp) {
            disp.textContent = '';
            disp.style.color = '#32CD32';
        }
        document.getElementById('p-photopinpad-screen')?.classList.remove('hidden');
        document.getElementById('photo-pinpad-body')?.classList.remove('shake-anim');
        bridge.pushBackTrapState('player', 'photopinpad');
    };

    window.pCancelPhotoPinpad = () =>
        bridge.cancelPlayerTaskScreen(() => {
            document.getElementById('p-photopinpad-screen')?.classList.add('hidden');
        });

    window.pPhotoPinClick = (val: string) => {
        const display = document.getElementById('photo-pinpad-display');
        const body = document.getElementById('photo-pinpad-body');
        if (!display || !body) return;

        if (val === 'C') {
            window.pPhotoPinCurrent = '';
            display.textContent = '';
            display.style.color = '#32CD32';
            return;
        }

        if (val === '#') {
            if (window.pPhotoPinCurrent === window.pPhotoPinCorrect) {
                display.style.color = '#00ff00';
                display.textContent = 'OK';
                setTimeout(() => {
                    document.getElementById('p-photopinpad-screen')?.classList.add('hidden');
                    bridge.advanceFromCurrentPage(5);
                }, 800);
            } else {
                display.style.color = '#ff0000';
                display.textContent = 'ERR';
                body.classList.remove('shake-anim');
                void body.offsetWidth;
                body.classList.add('shake-anim');
                setTimeout(() => {
                    window.pPhotoPinCurrent = '';
                    display.textContent = '';
                    display.style.color = '#32CD32';
                }, 800);
            }
            return;
        }

        if (window.pPhotoPinCurrent.length < 8) {
            window.pPhotoPinCurrent += val;
            display.textContent = window.pPhotoPinCurrent;
        }

        if (window.pPhotoPinCurrent.length === window.pPhotoPinCorrect.length) {
            window.pPhotoPinClick?.('#');
        }
    };

    // --- SHADE REVEAL ---
    let shadeDownHandler: ((e: any) => void) | null = null;
    let shadeMoveHandler: ((e: any) => void) | null = null;
    let shadeUpHandler: (() => void) | null = null;

    const cleanupShadeListeners = () => {
        const canvas = document.getElementById('shading-canvas');
        if (canvas && shadeDownHandler) canvas.removeEventListener('mousedown', shadeDownHandler);
        if (canvas && shadeMoveHandler) canvas.removeEventListener('mousemove', shadeMoveHandler);
        if (shadeUpHandler) window.removeEventListener('mouseup', shadeUpHandler);
        if (canvas && shadeDownHandler) canvas.removeEventListener('touchstart', shadeDownHandler);
        if (canvas && shadeMoveHandler) canvas.removeEventListener('touchmove', shadeMoveHandler);
        if (shadeUpHandler) window.removeEventListener('touchend', shadeUpHandler);
    };

    window.pStartShade = (rawText: string) => {
        document.getElementById('p-shade-screen')?.classList.remove('hidden');
        bridge.pushBackTrapState('player', 'shade');
        const canvas = document.getElementById('shading-canvas') as HTMLCanvasElement | null;
        const container = document.getElementById('shade-paper-body');
        if (!canvas || !container) return;

        cleanupShadeListeners();
        const w = container.clientWidth || 320;
        const h = container.clientHeight || 320;
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d')!;
        ctx.clearRect(0, 0, w, h);

        const text = rawText || '';
        let lines: string[] = [];
        if (!text.includes(' ') && text.length > 8) {
            for (let i = 0; i < text.length; i += 8) lines.push(text.slice(i, i + 8));
        } else {
            const words = text.split(' ');
            let cur = '';
            words.forEach((word) => {
                if ((cur + word).length > 12 && cur !== '') {
                    lines.push(cur.trim());
                    cur = word + ' ';
                } else {
                    cur += word + ' ';
                }
            });
            if (cur) lines.push(cur.trim());
        }
        if (lines.length === 0) lines = [text];

        const maxLen = Math.max(...lines.map((l) => l.length), 1);
        const fontSize = Math.min((w * 1.5) / maxLen, h / (lines.length + 1.5), 100);
        const tspanHtml = lines
            .map((l, i) => `<tspan x="50%" dy="${i === 0 ? -((lines.length - 1) * 0.6) : 1.2}em">${escapeCommunityHtml(l)}</tspan>`)
            .join('');

        const svgStr = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><mask id="m"><rect width="100%" height="100%" fill="white"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" font-size="${fontSize}px" font-family="'Caveat', cursive" font-weight="normal" transform="rotate(-3, ${w / 2}, ${h / 2})" fill="black">${tspanHtml}</text></mask></defs><rect width="100%" height="100%" fill="white" mask="url(#m)"/></svg>`;
        const b64 = btoa(unescape(encodeURIComponent(svgStr)));
        const maskUrl = `url(data:image/svg+xml;base64,${b64})`;
        (canvas.style as any).webkitMaskImage = maskUrl;
        canvas.style.maskImage = maskUrl;
        (canvas.style as any).webkitMaskSize = 'cover';
        canvas.style.maskSize = 'cover';

        let isDrawing = false;
        let lastX = 0;
        let lastY = 0;

        const getPos = (e: any) => {
            const rect = canvas.getBoundingClientRect();
            const clientX = e.touches ? e.touches[0].clientX : e.clientX;
            const clientY = e.touches ? e.touches[0].clientY : e.clientY;
            return { x: clientX - rect.left, y: clientY - rect.top };
        };

        shadeDownHandler = (e: any) => {
            isDrawing = true;
            const pos = getPos(e);
            lastX = pos.x;
            lastY = pos.y;
        };
        shadeMoveHandler = (e: any) => {
            if (!isDrawing) return;
            e.preventDefault();
            const { x, y } = getPos(e);
            ctx.beginPath();
            ctx.moveTo(lastX, lastY);
            ctx.lineTo(x, y);
            ctx.strokeStyle = 'rgba(60, 60, 65, 0.12)';
            ctx.lineWidth = 25;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(lastX, lastY);
            ctx.lineTo(x, y);
            ctx.strokeStyle = 'rgba(30, 30, 35, 0.25)';
            ctx.lineWidth = 8;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.stroke();

            lastX = x;
            lastY = y;
        };
        shadeUpHandler = () => {
            isDrawing = false;
        };

        canvas.addEventListener('mousedown', shadeDownHandler);
        canvas.addEventListener('mousemove', shadeMoveHandler);
        window.addEventListener('mouseup', shadeUpHandler);
        canvas.addEventListener('touchstart', shadeDownHandler, { passive: false });
        canvas.addEventListener('touchmove', shadeMoveHandler, { passive: false });
        window.addEventListener('touchend', shadeUpHandler);
    };

    window.pCancelShade = () =>
        bridge.cancelPlayerTaskScreen(() => {
            cleanupShadeListeners();
            document.getElementById('p-shade-screen')?.classList.add('hidden');
        });

    window.pShadeDone = () => {
        cleanupShadeListeners();
        document.getElementById('p-shade-screen')?.classList.add('hidden');
        bridge.advanceFromCurrentPage(5);
    };

    // --- ANALOG CLOCK ---
    let clockActiveHand: 'hour' | 'min' | null = null;
    let clockRect: DOMRect | null = null;
    let clockHourRot = 0;
    let clockMinRot = 0;
    let clockMarksGenerated = false;
    let clockInteractionSetupDone = false;

    const getClockAngle = (x: number, y: number) => {
        if (!clockRect) return 0;
        const cx = clockRect.left + clockRect.width / 2;
        const cy = clockRect.top + clockRect.height / 2;
        let angle = Math.atan2(y - cy, x - cx) * (180 / Math.PI) + 90;
        if (angle < 0) angle += 360;
        return angle;
    };

    const setupClockInteraction = () => {
        const hHand = document.getElementById('clock-hand-hour');
        const mHand = document.getElementById('clock-hand-min');
        const clock = document.getElementById('p-analog-clock');
        if (!hHand || !mHand || !clock) return;

        const onDown = (e: any) => {
            if (e.target === hHand) clockActiveHand = 'hour';
            else if (e.target === mHand) clockActiveHand = 'min';
            else return;
            e.preventDefault();
            clockRect = clock.getBoundingClientRect();
        };

        const onMove = (e: any) => {
            if (!clockActiveHand) return;
            e.preventDefault();
            const clientX = e.touches ? e.touches[0].clientX : e.clientX;
            const clientY = e.touches ? e.touches[0].clientY : e.clientY;
            const angle = getClockAngle(clientX, clientY);
            if (clockActiveHand === 'hour') {
                clockHourRot = angle;
                hHand.style.transform = `translateX(-50%) rotate(${clockHourRot}deg)`;
            } else {
                clockMinRot = angle;
                mHand.style.transform = `translateX(-50%) rotate(${clockMinRot}deg)`;
            }
        };

        const onUp = () => {
            clockActiveHand = null;
        };

        clock.addEventListener('mousedown', onDown);
        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
        clock.addEventListener('touchstart', onDown, { passive: false });
        document.addEventListener('touchmove', onMove, { passive: false });
        document.addEventListener('touchend', onUp);
    };

    const generateClockMarks = () => {
        if (clockMarksGenerated) return;
        const clock = document.getElementById('p-analog-clock');
        if (!clock) return;
        for (let i = 0; i < 60; i++) {
            const mark = document.createElement('div');
            mark.className = 'clock-mark' + (i % 5 === 0 ? ' hour-mark' : '');
            mark.style.transform = `translateX(-50%) rotate(${i * 6}deg)`;
            clock.appendChild(mark);
        }
        clockMarksGenerated = true;
    };

    window.pStartClock = (_targetTime: string, secret: string) => {
        document.getElementById('p-clock-screen')?.classList.remove('hidden');
        bridge.pushBackTrapState('player', 'clock');
        document.getElementById('ui-overlay-clock')?.classList.add('hidden');
        document.getElementById('clock-paper-note')?.classList.add('hidden');

        clockHourRot = 0;
        clockMinRot = 0;
        const hHand = document.getElementById('clock-hand-hour');
        const mHand = document.getElementById('clock-hand-min');
        const clockEl = document.getElementById('p-analog-clock');
        if (hHand) hHand.style.transform = 'translateX(-50%) rotate(0deg)';
        if (mHand) mHand.style.transform = 'translateX(-50%) rotate(0deg)';
        if (clockEl) clockEl.style.borderColor = '#2c3e50';

        const paperText = document.getElementById('clock-paper-text');
        if (paperText) paperText.innerHTML = escapeCommunityHtml(secret || 'SOLVED!').replace(/\n/g, '<br>');

        generateClockMarks();
        if (!clockInteractionSetupDone) {
            setupClockInteraction();
            clockInteractionSetupDone = true;
        }
    };

    window.pCheckClock = () => {
        const p = bridge.getCurrentPage();
        const targetTime = p?.clockTime || '12:00';
        const parts = String(targetTime).split(':').map(Number);
        const tH = Number.isFinite(parts[0]) ? parts[0] : 12;
        const tM = Number.isFinite(parts[1]) ? parts[1] : 0;
        const targetTotalMins = (tH % 12) * 60 + tM;

        let currHour = Math.floor(clockHourRot / 30);
        if (currHour === 12) currHour = 0;
        const currMin = Math.floor(clockMinRot / 6);
        const currTotalMins = currHour * 60 + currMin;
        let diff = Math.abs(currTotalMins - targetTotalMins);
        if (diff > 360) diff = 720 - diff;

        if (diff <= 5) {
            document.getElementById('ui-overlay-clock')?.classList.remove('hidden');
            const note = document.getElementById('clock-paper-note');
            note?.classList.remove('hidden');
            note?.classList.add('paper-reveal');
            setTimeout(() => {
                if (!document.getElementById('p-clock-screen')?.classList.contains('hidden')) {
                    window.pClockSolved?.();
                }
            }, 3000);
        } else {
            const clockEl = document.getElementById('p-analog-clock');
            if (clockEl) {
                clockEl.classList.add('shake-anim');
                clockEl.style.borderColor = '#ef4444';
                setTimeout(() => {
                    clockEl.classList.remove('shake-anim');
                    clockEl.style.borderColor = '#2c3e50';
                }, 400);
            }
        }
    };

    window.pCancelClock = () =>
        bridge.cancelPlayerTaskScreen(() => {
            document.getElementById('p-clock-screen')?.classList.add('hidden');
        });

    window.pClockSolved = () => {
        document.getElementById('p-clock-screen')?.classList.add('hidden');
        bridge.advanceFromCurrentPage(5);
    };

    // --- JIGSAW PHOTO PUZZLE ---
    window.pPuzzleState = [];
    window.puzzleSize = 3;
    window.pPuzzleUnlocked = false;
    window.pPuzzleSelectedIdx = -1;

    window.pStartPuzzle = (size: number, imageUrl: string, secret: string) => {
        document.getElementById('p-puzzle-screen')?.classList.remove('hidden');
        bridge.pushBackTrapState('player', 'puzzle');
        document.getElementById('ui-overlay-puzzle')?.classList.add('hidden');
        document.getElementById('puzzle-paper-note')?.classList.add('hidden');

        const container = document.getElementById('p-puzzle-container');
        if (container) {
            container.innerHTML = '';
            container.style.aspectRatio = '1/1';
            container.style.position = 'relative';
        }

        window.puzzleSize = parseInt(String(size || 3), 10) || 3;
        const total = window.puzzleSize * window.puzzleSize;
        window.pPuzzleState = Array.from({ length: total }, (_, i) => i);
        window.pPuzzleUnlocked = false;
        window.pPuzzleSelectedIdx = -1;

        for (let i = 0; i < total; i++) {
            const j = Math.floor(Math.random() * total);
            const tmp = window.pPuzzleState[i];
            window.pPuzzleState[i] = window.pPuzzleState[j];
            window.pPuzzleState[j] = tmp;
        }
        if (total >= 2 && window.pPuzzleState.every((val: number, i: number) => val === i)) {
            const tmp = window.pPuzzleState[0];
            window.pPuzzleState[0] = window.pPuzzleState[1];
            window.pPuzzleState[1] = tmp;
        }

        window.pPuzzleImageUrl = imageUrl || bridge.getGlobalBg() || DEFAULT_FALLBACK_BG;

        const paperText = document.getElementById('puzzle-paper-text');
        if (paperText) paperText.innerHTML = escapeCommunityHtml(secret || 'SOLVED!').replace(/\n/g, '<br>');

        window.pPuzzleRender();
    };

    window.pPuzzleRender = () => {
        const container = document.getElementById('p-puzzle-container');
        if (!container) return;
        container.innerHTML = '';
        const s = window.puzzleSize;
        const total = s * s;

        for (let i = 0; i < total; i++) {
            const val = window.pPuzzleState[i];
            const r = Math.floor(i / s);
            const c = i % s;
            const origR = Math.floor(val / s);
            const origC = val % s;

            const tile = document.createElement('div');
            tile.style.position = 'absolute';
            tile.style.width = `${100 / s}%`;
            tile.style.height = `${100 / s}%`;
            tile.style.left = `${c * (100 / s)}%`;
            tile.style.top = `${r * (100 / s)}%`;
            tile.style.transition = 'all 0.15s ease-out';
            tile.style.backgroundImage = `url(${window.pPuzzleImageUrl})`;
            tile.style.backgroundSize = `${s * 100}% ${s * 100}%`;
            const bgX = s > 1 ? (origC / (s - 1)) * 100 : 0;
            const bgY = s > 1 ? (origR / (s - 1)) * 100 : 0;
            tile.style.backgroundPosition = `${bgX}% ${bgY}%`;
            tile.style.cursor = 'pointer';
            tile.style.borderRadius = '4px';

            if (window.pPuzzleSelectedIdx === i) {
                tile.style.border = '3px solid #00ffcc';
                tile.style.boxShadow = 'inset 0 0 15px rgba(0,255,204,0.5), 0 0 15px rgba(0,255,204,0.8)';
                tile.style.zIndex = '10';
                tile.style.transform = 'scale(0.9)';
            } else {
                tile.style.border = '1px solid rgba(255,255,255,0.3)';
                tile.style.boxShadow = 'inset 0 0 10px rgba(0,0,0,0.6), 0 4px 6px rgba(0,0,0,0.4)';
                tile.style.zIndex = '1';
                tile.style.transform = 'scale(1)';
            }

            tile.onclick = () => window.pPuzzleClick(i);
            container.appendChild(tile);
        }
    };

    window.pPuzzleClick = (idx: number) => {
        if (window.pPuzzleUnlocked) return;
        if (window.pPuzzleSelectedIdx === -1) {
            window.pPuzzleSelectedIdx = idx;
            window.pPuzzleRender();
        } else if (window.pPuzzleSelectedIdx === idx) {
            window.pPuzzleSelectedIdx = -1;
            window.pPuzzleRender();
        } else {
            const tmp = window.pPuzzleState[idx];
            window.pPuzzleState[idx] = window.pPuzzleState[window.pPuzzleSelectedIdx];
            window.pPuzzleState[window.pPuzzleSelectedIdx] = tmp;
            window.pPuzzleSelectedIdx = -1;
            window.pPuzzleRender();
            window.pCheckPuzzle();
        }
    };

    window.pCheckPuzzle = () => {
        const solved = window.pPuzzleState.every((val: number, i: number) => val === i);
        if (solved) {
            window.pPuzzleUnlocked = true;
            setTimeout(() => {
                document.getElementById('ui-overlay-puzzle')?.classList.remove('hidden');
                const note = document.getElementById('puzzle-paper-note');
                note?.classList.remove('hidden');
                note?.classList.add('paper-reveal');
                setTimeout(() => {
                    if (!document.getElementById('p-puzzle-screen')?.classList.contains('hidden')) {
                        window.pPuzzleDone?.();
                    }
                }, 3000);
            }, 500);
        }
    };

    window.pCancelPuzzle = () =>
        bridge.cancelPlayerTaskScreen(() => {
            document.getElementById('p-puzzle-screen')?.classList.add('hidden');
        });

    window.pPuzzleDone = () => {
        document.getElementById('p-puzzle-screen')?.classList.add('hidden');
        bridge.advanceFromCurrentPage(5);
    };

    // --- VERTICAL SLIDERS ---
    window.pSlidersCorrect = [3, 5, 2, 4];
    window.pSlidersUnlocked = false;

    window.pStartSliders = (s1: any, s2: any, s3: any, s4: any, v1: any, v2: any, v3: any, v4: any, secret: string) => {
        document.getElementById('p-sliders-screen')?.classList.remove('hidden');
        bridge.pushBackTrapState('player', 'sliders');
        document.getElementById('ui-overlay-sliders')?.classList.add('hidden');
        document.getElementById('sliders-paper-note')?.classList.add('hidden');
        window.pSlidersUnlocked = false;

        const symHtml = (symIdx: any) =>
            `<svg class="machine-symbol-svg" style="stroke: #00ffcc; filter: drop-shadow(0 0 5px #00ffcc); width: 35px; height: 35px;" viewBox="0 0 24 24">${MACHINE_SYMBOLS[parseInt(symIdx || 0, 10) || 0]}</svg>`;
        const el1 = document.getElementById('sliders-sym-1');
        const el2 = document.getElementById('sliders-sym-2');
        const el3 = document.getElementById('sliders-sym-3');
        const el4 = document.getElementById('sliders-sym-4');
        if (el1) el1.innerHTML = symHtml(s1 || 0);
        if (el2) el2.innerHTML = symHtml(s2 || 1);
        if (el3) el3.innerHTML = symHtml(s3 || 2);
        if (el4) el4.innerHTML = symHtml(s4 || 3);

        window.pSlidersCorrect = [parseInt(v1 || 3, 10), parseInt(v2 || 5, 10), parseInt(v3 || 2, 10), parseInt(v4 || 4, 10)];

        [1, 2, 3, 4].forEach((i) => {
            const sl = document.getElementById(`p-sl-${i}`) as HTMLInputElement | null;
            if (sl) {
                sl.value = '1';
                sl.disabled = false;
            }
        });
        const pt = document.getElementById('sliders-paper-text');
        if (pt) pt.innerHTML = escapeCommunityHtml(secret || 'SOLVED!').replace(/\n/g, '<br>');
    };

    window.pCheckSliders = () => {
        if (window.pSlidersUnlocked) return;
        const curr = [1, 2, 3, 4].map((i) => parseInt((document.getElementById(`p-sl-${i}`) as HTMLInputElement | null)?.value || '1', 10));
        if (curr.every((val, i) => val === window.pSlidersCorrect[i])) {
            window.pSlidersUnlocked = true;
            [1, 2, 3, 4].forEach((i) => {
                const sl = document.getElementById(`p-sl-${i}`) as HTMLInputElement | null;
                if (sl) sl.disabled = true;
            });
            setTimeout(() => {
                document.getElementById('ui-overlay-sliders')?.classList.remove('hidden');
                const note = document.getElementById('sliders-paper-note');
                note?.classList.remove('hidden');
                note?.classList.add('paper-reveal');
                setTimeout(() => {
                    if (!document.getElementById('p-sliders-screen')?.classList.contains('hidden')) {
                        window.pSlidersSolved?.();
                    }
                }, 3000);
            }, 900);
        }
    };

    window.pCancelSliders = () =>
        bridge.cancelPlayerTaskScreen(() => {
            document.getElementById('p-sliders-screen')?.classList.add('hidden');
        });

    window.pSlidersSolved = () => {
        document.getElementById('p-sliders-screen')?.classList.add('hidden');
        bridge.advanceFromCurrentPage(5);
    };

    // --- AR OVERLAY CAMERA ---
    (() => {
        const arObj = document.getElementById('ar-virtual-object');
        const slider = document.getElementById('ar-size-slider') as HTMLInputElement | null;
        if (slider && arObj) {
            slider.addEventListener('input', () => {
                const s = parseInt(slider.value, 10) || 140;
                arObj.style.width = `${s}px`;
                arObj.style.height = `${s}px`;
            });
        }
        if (arObj) {
            let dragging = false;
            let offX = 0;
            let offY = 0;
            const onDown = (e: any) => {
                dragging = true;
                const cX = e.touches ? e.touches[0].clientX : e.clientX;
                const cY = e.touches ? e.touches[0].clientY : e.clientY;
                const rect = arObj.getBoundingClientRect();
                offX = cX - rect.left;
                offY = cY - rect.top;
            };
            const onMove = (e: any) => {
                if (!dragging) return;
                const cX = e.touches ? e.touches[0].clientX : e.clientX;
                const cY = e.touches ? e.touches[0].clientY : e.clientY;
                arObj.style.transform = `translate(${cX - offX}px, ${cY - offY}px)`;
            };
            const onUp = () => {
                dragging = false;
            };
            arObj.addEventListener('mousedown', onDown);
            arObj.addEventListener('touchstart', onDown, { passive: true });
            document.addEventListener('mousemove', onMove);
            document.addEventListener('touchmove', onMove, { passive: true });
            document.addEventListener('mouseup', onUp);
            document.addEventListener('touchend', onUp);
        }
    })();

    window.pStartAR = async () => {
        document.getElementById('p-ar-screen')?.classList.remove('hidden');
        bridge.pushBackTrapState('player', 'ar');
        const selector = document.getElementById('ar-item-selector');
        const vObj = document.getElementById('ar-virtual-object');
        const objContent = document.getElementById('ar-object-content');
        const sizeSlider = document.getElementById('ar-size-slider') as HTMLInputElement | null;
        const page = bridge.getCurrentPage();
        const inv = bridge.getInventory();
        const visibleInv = inv.filter((i) => !(page?.hiddenItems || []).some((h) => h.trim().toLowerCase() === i.name.trim().toLowerCase()));

        if (selector) {
            selector.innerHTML = '';
            if (visibleInv.length === 0) {
                selector.innerHTML = '<span class="text-slate-600 text-xs p-2 uppercase tracking-widest font-bold">You have no items.</span>';
            } else {
                visibleInv.forEach((item) => {
                    const btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = 'w-12 h-12 rounded-full bg-slate-100 hover:bg-violet-100 flex items-center justify-center shrink-0 border border-slate-300 transition-all';
                    btn.innerHTML = item.url
                        ? `<img src="${escapeCommunityHtml(item.url)}" class="w-8 h-8 object-contain pointer-events-none">`
                        : `<span class="text-2xl pointer-events-none">${escapeCommunityHtml(item.icon || '📦')}</span>`;
                    btn.onclick = () => {
                        if (vObj && objContent) {
                            vObj.classList.remove('hidden');
                            vObj.style.display = 'block';
                            const sliderVal = Number(sizeSlider?.value || 140);
                            objContent.innerHTML = item.url
                                ? `<img src="${escapeCommunityHtml(item.url)}" class="w-full h-full object-contain pointer-events-none">`
                                : `<span class="w-full h-full flex items-center justify-center pointer-events-none" style="font-size:${sliderVal * 0.7}px">${escapeCommunityHtml(item.icon || '📦')}</span>`;
                        }
                    };
                    selector.appendChild(btn);
                });
            }
        }
        try {
            arStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 } }, audio: false });
            const feed = document.getElementById('ar-camera-feed') as HTMLVideoElement | null;
            if (feed) feed.srcObject = arStream;
            if (vObj) {
                vObj.style.transform = `translate(${Math.max(40, window.innerWidth / 2 - 70)}px, ${Math.max(80, window.innerHeight / 2 - 70)}px)`;
                vObj.classList.add('hidden');
            }
        } catch {
            bridge.showToast('Camera error: please allow access.');
            window.pStopAR?.();
        }
    };

    window.pStopAR = () => {
        if (arStream) arStream.getTracks().forEach((t) => t.stop());
        arStream = null;
        document.getElementById('p-ar-screen')?.classList.add('hidden');
    };

    // --- MINDAR RECOGNITION ---
    window.pStartMindAR = async (markerUrl: string, overlayUrl: string) => {
        if (!markerUrl || !overlayUrl) {
            bridge.showToast('Missing target or overlay image');
            return;
        }
        const scr = document.getElementById('p-mindar-screen');
        const lUi = document.getElementById('mindar-loading-ui');
        const lInd = document.getElementById('mindar-loading-indicator');
        const sBtn = document.getElementById('mindar-start-btn');
        const sMsg = document.getElementById('mindar-status-msg');
        const sil = document.getElementById('mindar-target-silhouette') as HTMLImageElement | null;
        const arC = document.getElementById('ar-render-container');
        const hud = document.getElementById('mindar-hud');
        const scan = document.getElementById('mindar-scanner-ui');
        const ht = document.getElementById('mindar-hud-text');
        const sb = document.getElementById('mindar-scanner-box');
        if (!scr || !lUi || !lInd || !sBtn || !sMsg || !sil || !arC || !hud || !scan || !ht) return;

        if (sb) sb.style.opacity = '1';
        ht.innerText = 'Initializing camera...';
        ht.className = 'bg-slate-900/80 backdrop-blur-lg text-white px-6 py-3 rounded-2xl border border-white/10 text-sm font-bold shadow-2xl';
        scr.classList.remove('hidden');
        bridge.pushBackTrapState('player', 'mindar');
        lUi.classList.remove('hidden');
        lInd.classList.remove('hidden');
        sBtn.classList.add('hidden');
        hud.classList.add('hidden');
        scan.classList.add('hidden');
        sMsg.innerText = 'Optimizing images...';
        if (mindArState.mindFileUrl) URL.revokeObjectURL(mindArState.mindFileUrl);

        try {
            const ovlImg = new Image();
            ovlImg.crossOrigin = 'anonymous';
            await new Promise((res, rej) => {
                ovlImg.onload = res;
                ovlImg.onerror = rej;
                ovlImg.src = overlayUrl;
            });
            const aspect = ovlImg.width / ovlImg.height;
            if (aspect > 1) {
                mindArState.overlayWidth = 1.2;
                mindArState.overlayHeight = 1.2 / aspect;
            } else {
                mindArState.overlayHeight = 1.2;
                mindArState.overlayWidth = 1.2 * aspect;
            }
            const mImg = new Image();
            mImg.crossOrigin = 'anonymous';
            await new Promise((res, rej) => {
                mImg.onload = res;
                mImg.onerror = rej;
                mImg.src = markerUrl;
            });
            const canvas = document.createElement('canvas');
            let w = mImg.width;
            let h = mImg.height;
            if (w > 800 || h > 800) {
                if (w > h) {
                    h = Math.round((h * 800) / w);
                    w = 800;
                } else {
                    w = Math.round((w * 800) / h);
                    h = 800;
                }
            }
            canvas.width = w;
            canvas.height = h;
            canvas.getContext('2d')?.drawImage(mImg, 0, 0, w, h);
            const optDataUrl = canvas.toDataURL('image/jpeg', 0.8);
            sil.src = optDataUrl;

            if (!window.MINDAR?.IMAGE?.Compiler) throw new Error('AR engine failed');
            const compiler = new window.MINDAR.IMAGE.Compiler();
            const compImg = new Image();
            compImg.src = optDataUrl;
            await new Promise((r) => (compImg.onload = r));
            await compiler.compileImageTargets([compImg], (p: number) => (sMsg.innerText = `Building AI Model: ${Math.round(p)}%`));
            mindArState.mindFileUrl = URL.createObjectURL(new Blob([await compiler.exportData()]));
            lInd.classList.add('hidden');
            lUi.classList.add('hidden');
            hud.classList.remove('hidden');
            scan.classList.remove('hidden');
            arC.style.display = 'block';
            arC.innerHTML = `<a-scene mindar-image="imageTargetSrc: ${mindArState.mindFileUrl}; autoStart: true; uiLoading: no; uiScanning: no;" embedded color-space="sRGB" renderer="colorManagement: true" vr-mode-ui="enabled: false" cursor="rayOrigin: mouse;" raycaster="objects: .clickable"><a-assets><img id="ovl" src="${escapeCommunityHtml(overlayUrl)}" crossorigin="anonymous"></a-assets><a-camera position="0 0 0" look-controls="enabled: false"></a-camera><a-entity mindar-image-target="targetIndex: 0" id="mindar-target"><a-image id="mindar-overlay-img" class="clickable" src="#ovl" width="${mindArState.overlayWidth}" height="${mindArState.overlayHeight}" animation__float="property: position; from: 0 0 0; to: 0 0.1 0.1; dir: alternate; loop: true; dur: 2000;"></a-image></a-entity></a-scene>`;

            setTimeout(() => {
                arC.querySelector('.a-canvas')?.classList.add('mindar-canvas');
                arC.querySelector('video')?.classList.add('mindar-video');
            }, 500);

            const camOverlay = document.getElementById('mindar-camera-overlay');
            arC.dataset.camInt = String(
                setInterval(() => {
                    const v = document.querySelector('.mindar-video') as HTMLVideoElement | null;
                    if (!arC.innerHTML) {
                        clearInterval(Number(arC.dataset.camInt));
                        return;
                    }
                    if (v && (v.paused || v.ended)) {
                        v.setAttribute('playsinline', '');
                        v.setAttribute('autoplay', '');
                        v.muted = true;
                        const p = v.play();
                        if (p) {
                            p.then(() => camOverlay?.classList.add('hidden')).catch(() => {
                                camOverlay?.classList.remove('hidden');
                                const rBtn = document.getElementById('mindar-resume-btn');
                                if (rBtn) {
                                    rBtn.onclick = () => {
                                        v.play();
                                        camOverlay?.classList.add('hidden');
                                    };
                                }
                            });
                        }
                    } else if (v && !v.paused) {
                        camOverlay?.classList.add('hidden');
                    }
                }, 500)
            );

            setTimeout(() => {
                const t = document.getElementById('mindar-target');
                if (!t) return;
                t.addEventListener('targetFound', () => {
                    ht.innerText = 'Target found! Tap the object!';
                    ht.className = 'bg-emerald-600 text-white px-6 py-3 rounded-2xl text-sm font-bold shadow-2xl';
                    if (sb) sb.style.opacity = '0';
                });
                t.addEventListener('targetLost', () => {
                    ht.innerText = 'Scanning...';
                    ht.className = 'bg-slate-900/80 backdrop-blur text-white px-6 py-3 rounded-2xl text-sm font-bold shadow-2xl';
                    if (sb) sb.style.opacity = '1';
                });
                const imgEl = document.getElementById('mindar-overlay-img');
                if (imgEl) {
                    const handleCollect = () => {
                        if ((sb && sb.style.opacity !== '0') || imgEl.dataset.collected === 'true') return;
                        imgEl.dataset.collected = 'true';
                        ht.innerText = 'Collected!';
                        ht.className = 'bg-violet-600 text-white px-6 py-3 rounded-2xl text-sm font-bold shadow-2xl scale-110';
                        const pg = bridge.getCurrentPage();
                        const inv = [...bridge.getInventory()];
                        if (pg?.rewards?.length) {
                            pg.rewards.forEach((r) => {
                                if (pg.hiddenItems?.includes(r.name)) {
                                    pg.hiddenItems = pg.hiddenItems.filter((h) => h !== r.name);
                                    if (!inv.some((i) => i.name === r.name)) inv.push({ ...r, seen: false });
                                }
                            });
                            bridge.setInventory(inv);
                        }
                        setTimeout(() => {
                            window.pStopMindAR?.();
                            bridge.advanceFromCurrentPage(15);
                        }, 750);
                    };
                    imgEl.onclick = handleCollect;
                    imgEl.ontouchstart = handleCollect;
                    arC.onclick = handleCollect;
                    arC.ontouchstart = handleCollect;
                }
            }, 1000);
        } catch {
            sMsg.innerText = 'Error loading AR.';
            sMsg.className = 'mt-4 text-sm text-red-400 font-bold uppercase';
            lInd.querySelector('.animate-spin')?.classList.add('hidden');
        }
    };

    window.pStopMindAR = () => {
        const arContainer = document.getElementById('ar-render-container');
        if (arContainer) {
            arContainer.onclick = null;
            arContainer.ontouchstart = null;
            if (arContainer.dataset.camInt) clearInterval(Number(arContainer.dataset.camInt));
            const scene: any = arContainer.querySelector('a-scene');
            if (scene) {
                const video = document.querySelector('.mindar-video') as HTMLVideoElement | null;
                if (video?.srcObject) (video.srcObject as MediaStream).getTracks().forEach((t) => t.stop());
                try {
                    scene.systems?.['mindar-image-system']?.stop();
                } catch {
                    // ignore
                }
            }
            arContainer.innerHTML = '';
            arContainer.style.display = 'none';
        }
        document.getElementById('p-mindar-screen')?.classList.add('hidden');
        document.querySelectorAll('.mindar-video, .mindar-ui-overlay').forEach((el) => el.remove());
    };

    // --- QR CODE SCANNER ---
    window.pStartQR = () => {
        if (typeof Html5Qrcode === 'undefined') {
            bridge.showToast('QR scanner library unavailable.');
            return;
        }
        const qrScreen = document.getElementById('p-qr-screen');
        if (qrScreen) {
            qrScreen.classList.remove('hidden');
            bridge.pushBackTrapState('player', 'qr');
        }

        if (window.html5QrCode) {
            try {
                window.html5QrCode.stop();
            } catch {
                // ignore
            }
        }

        window.html5QrCode = new Html5Qrcode('qr-reader');
        const p = bridge.getCurrentPage();
        const expectedQR = ((p?.qrText || (p as any)?.qrCode || '') as string).trim().toLowerCase();

        window.html5QrCode
            .start(
                { facingMode: 'environment' },
                { fps: 10, qrbox: { width: 250, height: 250 } },
                (decodedText: string) => {
                    const scanned = decodedText.trim().toLowerCase();
                    if (expectedQR === '' || scanned === expectedQR) {
                        if (window.html5QrCode) {
                            window.html5QrCode
                                .stop()
                                .then(() => {
                                    qrScreen?.classList.add('hidden');
                                    bridge.advanceFromCurrentPage(5);
                                })
                                .catch(() => {
                                    qrScreen?.classList.add('hidden');
                                    bridge.advanceFromCurrentPage(5);
                                });
                        }
                    } else {
                        bridge.showToast('Invalid QR code!');
                    }
                },
                () => {
                    // ignore frame errors
                }
            )
            .catch(() => {
                bridge.showToast('Camera error: Please allow access!');
                window.pStopQR?.();
            });
    };

    window.pStopQR = () => {
        const qrScreen = document.getElementById('p-qr-screen');
        if (window.html5QrCode) {
            window.html5QrCode
                .stop()
                .then(() => qrScreen?.classList.add('hidden'))
                .catch(() => qrScreen?.classList.add('hidden'));
        } else {
            qrScreen?.classList.add('hidden');
        }
    };
}
