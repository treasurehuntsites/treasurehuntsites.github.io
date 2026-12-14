import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type Auth, type User } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';
import {
    createDefaultStoryPage,
    DEFAULT_FALLBACK_BG,
    generateUuid,
    isAdminUser,
    normalizeSecretMoneyAmount,
    normalizeSecretMoneyCurrency,
    resolveAuthorizedStudioConfig,
    type AdventureConfig
} from '../utils/gameConfig';
import {
    resolveProfileMoneyCollected,
    sanitizeClaimedMoneyRewards,
    sanitizeMoneyCollected,
    type ClaimedMoneyReward,
    type PlayerProgressData
} from '../utils/playerProgress';

const _k = ['AIzaSy', 'CfVce17Yye6jyvpSSoW6jlh3ei7T0N618'].join('');
const userFallbackConfig = {
    apiKey: _k,
    authDomain: 'kalandmotor.firebaseapp.com',
    projectId: 'kalandmotor',
    storageBucket: 'kalandmotor.firebasestorage.app',
    messagingSenderId: '108860908140',
    appId: '1:108860908140:web:5fbec83f4ae7b51487ee49'
};

const resolveFirebaseConfig = () => {
    try {
        if (typeof __firebase_config !== 'undefined' && __firebase_config) {
            return JSON.parse(__firebase_config);
        }
    } catch {
        // fallback to default config
    }
    return userFallbackConfig;
};

export const firebaseConfig = resolveFirebaseConfig();
export const appId: string = typeof __app_id !== 'undefined' && __app_id ? __app_id : 'kalandmotor-v13';
export const firebaseApp: FirebaseApp = initializeApp(firebaseConfig);
export const auth: Auth = getAuth(firebaseApp);
export const db: Firestore = getFirestore(firebaseApp);
export const provider = new GoogleAuthProvider();

export const PRESET_COLORS = [
    '#7c3aed',
    '#0891b2',
    '#059669',
    '#e11d48',
    '#d97706',
    '#2563eb',
    '#ea580c',
    '#4f46e5'
];

export const LEVEL_THRESHOLDS = [
    { points: 0, name: 'Novice Adventurer' },
    { points: 30, name: 'Explorer' },
    { points: 50, name: 'Treasure Hunter' },
    { points: 100, name: 'Investigator' },
    { points: 200, name: 'Master Detective' },
    { points: 500, name: 'Adventure Master' },
    { points: 1000, name: 'Urban Legend' },
    { points: 2000, name: 'Mythic Hero' },
    { points: 5000, name: 'Titan' },
    { points: 10000, name: 'Immortal' }
];

export const getLevelData = (pts: number) => {
    let currentLvl = LEVEL_THRESHOLDS[0];
    let nextLvl: (typeof LEVEL_THRESHOLDS)[number] | null = null;
    for (let i = 0; i < LEVEL_THRESHOLDS.length; i++) {
        if (pts >= LEVEL_THRESHOLDS[i].points) {
            currentLvl = LEVEL_THRESHOLDS[i];
            nextLvl = LEVEL_THRESHOLDS[i + 1] || null;
        } else {
            break;
        }
    }
    let progress = 100;
    let pointsNeeded = 0;
    if (nextLvl) {
        const range = nextLvl.points - currentLvl.points;
        const earned = pts - currentLvl.points;
        progress = range > 0 ? Math.min(100, Math.max(0, (earned / range) * 100)) : 100;
        pointsNeeded = Math.max(0, nextLvl.points - pts);
    }
    return { current: currentLvl, next: nextLvl, progress, pointsNeeded };
};

export const createFreshDefaultConfig = (): AdventureConfig => ({
    appTitle: '',
    globalBg: '',
    liveMap: false,
    isPrivate: false,
    showSpeakerName: true,
    mapPinType: 'normal',
    tags: [],
    avatars: [],
    itemCombinations: [],
    storyPages: [createDefaultStoryPage()]
});

const loadInitialStudioConfig = (): AdventureConfig => {
    try {
        const raw = localStorage.getItem('KALAND_STUDIO_V13');
        if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object') {
                if (!Array.isArray(parsed.tags)) parsed.tags = [];
                if (!Array.isArray(parsed.avatars)) parsed.avatars = [];
                if (!Array.isArray(parsed.itemCombinations)) parsed.itemCombinations = [];
                if (typeof parsed.showSpeakerName !== 'boolean') parsed.showSpeakerName = true;
                if (!Array.isArray(parsed.storyPages) || parsed.storyPages.length === 0) {
                    parsed.storyPages = [createDefaultStoryPage()];
                }
                return parsed as AdventureConfig;
            }
        }
    } catch {
        // ignore storage errors
    }
    return createFreshDefaultConfig();
};

export const getRadarLocalStorageKey = (user: any) =>
    user && !user.isAnonymous ? `KALAND_RADAR_STATE_${user.uid}` : 'KALAND_RADAR_STATE_guest';

export const loadLocalRadarState = (user: any): { completedRadarIds: string[]; unlockedSecretMoneyIds: string[] } => {
    try {
        const raw = localStorage.getItem(getRadarLocalStorageKey(user));
        if (!raw) return { completedRadarIds: [], unlockedSecretMoneyIds: [] };
        const parsed = JSON.parse(raw);
        return {
            completedRadarIds: Array.isArray(parsed.completedRadarIds) ? parsed.completedRadarIds : [],
            unlockedSecretMoneyIds: Array.isArray(parsed.unlockedSecretMoneyIds) ? parsed.unlockedSecretMoneyIds : []
        };
    } catch {
        return { completedRadarIds: [], unlockedSecretMoneyIds: [] };
    }
};

export const saveLocalRadarState = (user: any, completedIds: string[], unlockedIds: string[]) => {
    try {
        localStorage.setItem(
            getRadarLocalStorageKey(user),
            JSON.stringify({ completedRadarIds: completedIds, unlockedSecretMoneyIds: unlockedIds })
        );
    } catch {
        // ignore storage quota errors
    }
};

export const getMoneyLocalStorageKey = (user: any) =>
    user && !user.isAnonymous ? `KALAND_MONEY_STATE_${user.uid}` : 'KALAND_MONEY_STATE_guest';

export const loadLocalMoneyState = (user: any) => {
    if (!user || user.isAnonymous) return { moneyCollected: {}, claimedMoneyRewards: {} };
    try {
        const raw = localStorage.getItem(getMoneyLocalStorageKey(user));
        if (!raw) return { moneyCollected: {}, claimedMoneyRewards: {} };
        const parsed = JSON.parse(raw);
        const claimedMoneyRewards = sanitizeClaimedMoneyRewards(parsed.claimedMoneyRewards);
        const moneyCollected = resolveProfileMoneyCollected({
            moneyCollected: parsed.moneyCollected,
            claimedMoneyRewards
        });
        return { moneyCollected, claimedMoneyRewards };
    } catch {
        return { moneyCollected: {}, claimedMoneyRewards: {} };
    }
};

export const saveLocalMoneyState = (user: any, moneyCollected: any, claimedMoneyRewards: any) => {
    if (!user || user.isAnonymous) return;
    try {
        localStorage.setItem(
            getMoneyLocalStorageKey(user),
            JSON.stringify({
                moneyCollected: sanitizeMoneyCollected(moneyCollected),
                claimedMoneyRewards: sanitizeClaimedMoneyRewards(claimedMoneyRewards)
            })
        );
    } catch {
        // ignore storage errors
    }
};

const initialGuestRadar = loadLocalRadarState(null);

export interface EngineSharedState {
    cachedLeaderboard: any[];
    publishedGamesData: any[];
    userTotalPoints: number;
    globalSolvedPages: string[];
    globalVisitedPages: string[];
    globalHintPenalties: string[];
    globalCompletedGameIds: string[];
    userNickname: string | null;
    profileLoadPromise: Promise<any> | null;
    loadedProfileUid: string | null;
    userCompletedRadarIds: string[];
    userUnlockedSecretMoneyIds: string[];
    currentPlayingGameCoords: { lat: number; lng: number } | null;
    lastRadarActivationInfo: any;
    radarActivationInFlightId: string | null;
    userMoneyCollected: Record<string, number>;
    userClaimedMoneyRewards: Record<string, ClaimedMoneyReward>;
    moneyClaimInFlightId: string | null;
    lastMoneyClaimResult: any;
    lastRewardPopupVisitKey: string | null;
    localRealObjectStates: Record<string, boolean>;

    pSimIdx: number;
    pInventory: Array<{ name: string; icon?: string; url?: string; seen?: boolean }>;
    pUsedItems: string[];
    pSolvedItemUsePageIds: string[];
    userPos: { lat: number; lng: number } | null;
    lastAutoGpsIdx: number;
    currentUser: any;
    realAuthUser: User | null;
    viewAsSession: any;
    adminStateSnapshot: any;

    cloudSaveDebounce: any;
    progressDebounce: any;
    pendingCloudProgressFlush: any;
    pCallTimerInterval: any;
    currentPortalUnsubscribe: (() => void) | null;
    pHintIdx: number;
    sortableInstance: any;
    lastUserSaveConfig: AdventureConfig | null;
    studioConfigBackup: AdventureConfig | null;
    enteredPlayerModeFrom: 'studio' | 'community' | 'map';
    adminStealthInitializedForUid: string | null;
    lastSyncedAuthUid: string | null;

    livePlayersUnsubscribe: (() => void) | null;
    leaderboardUnsubscribe: (() => void) | null;
    windowRealObjectUnsubscribe: (() => void) | null;
    studioRealObjectUnsubscribe: (() => void) | null;
    livePlayerMarkers: Record<string, any>;

    leafletMapInstance: any;
    mapMarkers: any[];
    userMapMarker: any;
    commLayers: Record<string, any>;
    currentCommLayer: 'light' | 'satellite' | 'dark';
    currentMapPinFilter: string;
    lastMapGamesSourceOverride: any[] | null;
    isMapAddMode: boolean;
    tempMapCoords: { lat: number; lng: number } | null;

    studioMapInstance: any;
    studioUserMarker: any;
    studioLayers: Record<string, any>;
    currentStudioLayer: 'light' | 'satellite' | 'dark';

    playerMapInstance: any;
    playerTargetMarker: any;
    playerUserMarker: any;
    playerLayers: Record<string, any>;
    currentPlayerLayer: 'light' | 'satellite' | 'dark';

    simMapInstance: any;
    simTargetMarker: any;

    adminPlayerNotesByUid: Record<string, { note: string; updatedAt: string; localOnly?: boolean }>;
    adminPlayerNotesOwnerUid: string | null;
    activeProfilePlayerData: any;
    activeSecretMoneyAccessGameId: string | null;
    secretMoneyAccessFilter: 'all' | 'allow' | 'block';
    isHandlingPopState: boolean;
    toastTimeout: any;
    confirmModalAction: (() => void) | null;
}

export const state: EngineSharedState = {
    cachedLeaderboard: [],
    publishedGamesData: [],
    userTotalPoints: 0,
    globalSolvedPages: [],
    globalVisitedPages: [],
    globalHintPenalties: [],
    globalCompletedGameIds: [],
    userNickname: null,
    profileLoadPromise: null,
    loadedProfileUid: null,
    userCompletedRadarIds: initialGuestRadar.completedRadarIds,
    userUnlockedSecretMoneyIds: initialGuestRadar.unlockedSecretMoneyIds,
    currentPlayingGameCoords: null,
    lastRadarActivationInfo: null,
    radarActivationInFlightId: null,
    userMoneyCollected: {},
    userClaimedMoneyRewards: {},
    moneyClaimInFlightId: null,
    lastMoneyClaimResult: null,
    lastRewardPopupVisitKey: null,
    localRealObjectStates: {},

    pSimIdx: 0,
    pInventory: [],
    pUsedItems: [],
    pSolvedItemUsePageIds: [],
    userPos: null,
    lastAutoGpsIdx: -1,
    currentUser: null,
    realAuthUser: null,
    viewAsSession: null,
    adminStateSnapshot: null,

    cloudSaveDebounce: null,
    progressDebounce: null,
    pendingCloudProgressFlush: null,
    pCallTimerInterval: null,
    currentPortalUnsubscribe: null,
    pHintIdx: 0,
    sortableInstance: null,
    lastUserSaveConfig: null,
    studioConfigBackup: null,
    enteredPlayerModeFrom: 'studio',
    adminStealthInitializedForUid: null,
    lastSyncedAuthUid: null,

    livePlayersUnsubscribe: null,
    leaderboardUnsubscribe: null,
    windowRealObjectUnsubscribe: null,
    studioRealObjectUnsubscribe: null,
    livePlayerMarkers: {},

    leafletMapInstance: null,
    mapMarkers: [],
    userMapMarker: null,
    commLayers: {},
    currentCommLayer: 'light',
    currentMapPinFilter: 'all',
    lastMapGamesSourceOverride: null,
    isMapAddMode: false,
    tempMapCoords: null,

    studioMapInstance: null,
    studioUserMarker: null,
    studioLayers: {},
    currentStudioLayer: 'light',

    playerMapInstance: null,
    playerTargetMarker: null,
    playerUserMarker: null,
    playerLayers: {},
    currentPlayerLayer: 'light',

    simMapInstance: null,
    simTargetMarker: null,

    adminPlayerNotesByUid: {},
    adminPlayerNotesOwnerUid: null,
    activeProfilePlayerData: null,
    activeSecretMoneyAccessGameId: null,
    secretMoneyAccessFilter: 'all',
    isHandlingPopState: false,
    toastTimeout: null,
    confirmModalAction: null
};

export function initEngineGlobals() {
    window.config = loadInitialStudioConfig();
    window.currentIdx = window.currentIdx || 0;
    window.currentTagFilter = null;
    window.currentAuthorFilter = null;
    window.communityTab = 'main';
    window.currentFilteredGames = [];
    window.renderedGameCount = 0;
    window.GAMES_CHUNK_SIZE = 12;
    window.adminShowProgress = false;
    window.adminStealthMode = false;
    window.pActiveTarget = null;
    window.pActiveFallbackUrl = null;
    window.pMapSeen = true;
    window.pLastMapStateStr = '';
    window.pLastPageId = null;
    window.liveMapNoticeShown = false;
    window.showToast = showToast;
    window.closeConfirmModal = closeConfirmModal;
    window.closeRewardPopup = closeRewardPopup;
}

export const isRealAdminUser = (): boolean => isAdminUser(state.realAuthUser);
export const isImpersonating = (): boolean => Boolean(state.viewAsSession && isRealAdminUser());

export const shouldHideFromLiveMap = (): boolean =>
    isImpersonating() || (isAdminUser(state.currentUser) && Boolean(window.adminStealthMode));

export const getEffectivePlayerProgress = (gameId: string): PlayerProgressData | null => {
    if (isImpersonating()) {
        return state.viewAsSession?.progressByGameId?.[gameId] || null;
    }
    try {
        const raw = localStorage.getItem(`PLAYER_PROGRESS_DATA_${gameId}`);
        return raw ? JSON.parse(raw) : null;
    } catch {
        return null;
    }
};

export const collectLocalPlayerProgressMap = () => {
    const out: Record<string, { pSimIdx: number }> = {};
    try {
        const prefix = 'PLAYER_PROGRESS_DATA_';
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (!key || !key.startsWith(prefix)) continue;
            const gameId = key.slice(prefix.length).trim();
            if (!gameId || gameId === 'local_game') continue;
            const raw = localStorage.getItem(key);
            if (!raw) continue;
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object' && typeof parsed.pSimIdx === 'number' && Number.isFinite(parsed.pSimIdx) && parsed.pSimIdx >= 0) {
                out[gameId] = { pSimIdx: parsed.pSimIdx };
            }
        }
    } catch {
        // ignore
    }
    return out;
};

export const mergeProgressMapsHelper = (primary: any, secondary: any) => {
    const out = primary && typeof primary === 'object' ? { ...primary } : {};
    if (secondary && typeof secondary === 'object') {
        Object.entries(secondary).forEach(([gid, val]: [string, any]) => {
            if (!gid || !val || typeof val !== 'object') return;
            const prev = out[gid];
            if (!prev) {
                out[gid] = val;
            } else {
                const prevMs = typeof prev.updatedAt === 'string' ? Date.parse(prev.updatedAt) : 0;
                const valMs = typeof val.updatedAt === 'string' ? Date.parse(val.updatedAt) : 0;
                if (valMs > prevMs) out[gid] = val;
                else if (!prevMs && !valMs && (val.pSimIdx || 0) >= (prev.pSimIdx || 0)) out[gid] = val;
            }
        });
    }
    return out;
};

export const ensureStudioConfigAuthorized = (): boolean => {
    const resolved = resolveAuthorizedStudioConfig({
        candidateConfig: window.config,
        backupConfig: state.studioConfigBackup,
        lastSavedConfig: state.lastUserSaveConfig,
        defaultConfigFactory: createFreshDefaultConfig,
        currentUser: state.currentUser,
        publishedGames: state.publishedGamesData
    });
    if (resolved.wasReset) {
        window.config = resolved.config;
        window.currentIdx = 0;
        state.studioConfigBackup = null;
        if (!isImpersonating()) {
            try {
                localStorage.setItem('KALAND_STUDIO_V13', JSON.stringify(window.config));
            } catch {
                // ignore
            }
        }
    }
    if (!Array.isArray(window.config.tags)) window.config.tags = [];
    if (!Array.isArray(window.config.avatars)) window.config.avatars = [];
    if (!Array.isArray(window.config.itemCombinations)) window.config.itemCombinations = [];
    if (!Array.isArray(window.config.storyPages) || window.config.storyPages.length === 0) {
        window.config.storyPages = [createDefaultStoryPage()];
    }
    return !resolved.wasReset;
};

export const sanitizeAdminPlayerNoteLocal = (note: unknown): string => {
    if (typeof note !== 'string') return '';
    return note.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, 300).trim();
};

export const resolveAdminNoteForViewerLocal = ({
    note = '',
    viewerIsAdmin = false,
    impersonating = false,
    playerId = ''
}: {
    note?: string;
    viewerIsAdmin?: boolean;
    impersonating?: boolean;
    playerId?: string;
}) => {
    const pid = typeof playerId === 'string' ? playerId.trim() : '';
    if (!viewerIsAdmin || impersonating || !pid) {
        return { visible: false, canEdit: false, note: '' };
    }
    return { visible: true, canEdit: true, note: sanitizeAdminPlayerNoteLocal(note) };
};

export const getAdminNotesStorageKey = (adminUid: string) =>
    typeof adminUid === 'string' && adminUid.trim() ? `KALAND_ADMIN_PLAYER_NOTES_${adminUid.trim()}` : '';

export const loadLocalAdminPlayerNotes = (adminUid: string) => {
    const key = getAdminNotesStorageKey(adminUid);
    if (!key) return {};
    try {
        const raw = localStorage.getItem(key);
        const parsed = raw ? JSON.parse(raw) : null;
        if (!parsed || typeof parsed !== 'object') return {};
        const out: Record<string, { note: string; updatedAt: string; localOnly?: boolean }> = {};
        Object.entries(parsed).forEach(([pid, val]: [string, any]) => {
            if (!pid || !val || typeof val !== 'object') return;
            const clean = sanitizeAdminPlayerNoteLocal(val.note);
            if (!clean) return;
            out[pid] = {
                note: clean,
                updatedAt: typeof val.updatedAt === 'string' ? val.updatedAt : '',
                localOnly: Boolean(val.localOnly)
            };
        });
        return out;
    } catch {
        return {};
    }
};

export const saveLocalAdminPlayerNotes = (adminUid: string, notesMap: any) => {
    const key = getAdminNotesStorageKey(adminUid);
    if (!key) return;
    try {
        localStorage.setItem(key, JSON.stringify(notesMap || {}));
    } catch {
        // ignore
    }
};

export const ensureAdminNotesLoadedForUid = (adminUid: string) => {
    if (!adminUid) return;
    if (state.adminPlayerNotesOwnerUid !== adminUid) {
        state.adminPlayerNotesByUid = loadLocalAdminPlayerNotes(adminUid);
        state.adminPlayerNotesOwnerUid = adminUid;
    }
};

export const showToast = (msg: string) => {
    const t = document.getElementById('toast-notification');
    if (!t) return;
    t.textContent = msg;
    t.style.opacity = '1';
    if (state.toastTimeout) clearTimeout(state.toastTimeout);
    state.toastTimeout = setTimeout(() => {
        t.style.opacity = '0';
    }, 3000);
};

export const openConfirmModal = (title: string, msg: string, icon: string, onConfirm: () => void) => {
    const modal = document.getElementById('confirm-modal');
    if (!modal) return;
    const titleEl = document.getElementById('confirm-title');
    const msgEl = document.getElementById('confirm-msg');
    const iconEl = document.getElementById('confirm-icon');
    const okBtn = document.getElementById('confirm-ok-btn');

    if (titleEl) titleEl.textContent = title;
    if (msgEl) msgEl.textContent = msg;
    if (iconEl) iconEl.className = `fas fa-${icon}`;
    state.confirmModalAction = onConfirm;
    if (okBtn) {
        okBtn.onclick = () => {
            closeConfirmModal();
            if (typeof state.confirmModalAction === 'function') {
                state.confirmModalAction();
            }
        };
    }
    modal.classList.remove('hidden');
    modal.style.display = 'flex';
    pushBackTrapState(undefined, 'confirm_modal');
};

export const closeConfirmModal = () => {
    const modal = document.getElementById('confirm-modal');
    if (modal) {
        modal.style.display = 'none';
        modal.classList.add('hidden');
    }
};

export const showRewardPopup = ({
    variant,
    title,
    bodyHtml,
    buttonLabel = 'Great!'
}: {
    variant: 'radar' | 'money';
    title: string;
    bodyHtml: string;
    buttonLabel?: string;
}) => {
    const modal = document.getElementById('reward-popup-modal');
    const card = document.getElementById('reward-popup-card');
    const iconBox = document.getElementById('reward-popup-icon-box');
    const titleEl = document.getElementById('reward-popup-title');
    const bodyEl = document.getElementById('reward-popup-body');
    const closeBtn = document.getElementById('reward-popup-close-btn');
    if (!modal || !card || !iconBox || !titleEl || !bodyEl || !closeBtn) return;

    if (variant === 'money') {
        card.className = 'glass-card p-6 md:p-8 max-w-sm w-full mx-4 text-center relative border-amber-300 shadow-2xl';
        iconBox.className = 'w-16 h-16 bg-amber-50 text-amber-600 rounded-full flex items-center justify-center mx-auto mb-4 text-2xl border border-amber-200';
        iconBox.innerHTML = '<i class="fas fa-vault"></i>';
        titleEl.className = 'text-lg md:text-xl font-bold mb-2 text-amber-700 uppercase tracking-widest';
        closeBtn.className = 'w-full py-3.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold text-xs md:text-sm uppercase tracking-wider transition-all active:scale-95 shadow-md';
    } else {
        card.className = 'glass-card p-6 md:p-8 max-w-sm w-full mx-4 text-center relative border-emerald-300 shadow-2xl';
        iconBox.className = 'w-16 h-16 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4 text-2xl border border-emerald-200';
        iconBox.innerHTML = '<i class="fas fa-satellite-dish"></i>';
        titleEl.className = 'text-lg md:text-xl font-bold mb-2 text-emerald-700 uppercase tracking-widest';
        closeBtn.className = 'w-full py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs md:text-sm uppercase tracking-wider transition-all active:scale-95 shadow-md';
    }
    titleEl.textContent = title;
    bodyEl.innerHTML = bodyHtml;
    closeBtn.textContent = buttonLabel;
    modal.classList.remove('hidden');
    modal.style.display = 'flex';
    pushBackTrapState('player', 'reward_popup');
};

export const closeRewardPopup = () => {
    const modal = document.getElementById('reward-popup-modal');
    if (modal) {
        modal.style.display = 'none';
        modal.classList.add('hidden');
    }
};

export const isFullScreenActive = (): boolean => {
    const doc = document as any;
    return Boolean(document.fullscreenElement || doc.webkitFullscreenElement || doc.mozFullScreenElement);
};

export const syncFullscreenIcon = () => {
    const icon = document.getElementById('p-nav-fullscreen-icon');
    if (!icon) return;
    if (isFullScreenActive()) {
        icon.className = 'fas fa-compress';
    } else {
        icon.className = 'fas fa-expand';
    }
};

export const enterFullScreen = (): boolean => {
    try {
        const el = document.documentElement as any;
        const req = el.requestFullscreen || el.webkitRequestFullscreen || el.mozRequestFullScreen;
        if (typeof req === 'function') {
            const res = req.call(el);
            if (res && typeof res.catch === 'function') res.catch(() => {});
            return true;
        }
    } catch {
        // ignore fullscreen blocks
    }
    return false;
};

export const exitFullScreenIfActive = () => {
    try {
        const doc = document as any;
        if (!isFullScreenActive()) return;
        const exit = document.exitFullscreen || doc.webkitExitFullscreen || doc.mozCancelFullScreen;
        if (typeof exit === 'function') {
            const res = exit.call(document);
            if (res && typeof res.catch === 'function') res.catch(() => {});
        }
    } catch {
        // ignore
    }
};

export const getCurrentViewName = (): 'player' | 'studio' | 'community' => {
    const pv = document.getElementById('player-view');
    if (pv && pv.style.display === 'flex') return 'player';
    const stu = document.getElementById('studio-view');
    if (stu && stu.style.display === 'block') return 'studio';
    return 'community';
};

export const pushBackTrapState = (viewOverride?: string, subState?: string) => {
    if (state.isHandlingPopState) return;
    const view = viewOverride || getCurrentViewName();
    try {
        window.history.pushState({ kalandTrap: true, view, subState: subState || null, ts: Date.now() }, '');
    } catch {
        // ignore sandboxed history limitations
    }
};

export const extractCoordsFromGame = (game: any): [number, number] | null => {
    if (!game || typeof game !== 'object') return null;
    if (game.mapLat != null && game.mapLng != null) {
        const lat = parseFloat(game.mapLat);
        const lng = parseFloat(game.mapLng);
        if (Number.isFinite(lat) && Number.isFinite(lng)) return [lat, lng];
    }
    if (game.config && Array.isArray(game.config.storyPages)) {
        const gpsPage = game.config.storyPages.find((p: any) => p.pageType === 'gps' && p.targetLat && p.targetLng);
        if (gpsPage) {
            const lat = parseFloat(gpsPage.targetLat);
            const lng = parseFloat(gpsPage.targetLng);
            if (Number.isFinite(lat) && Number.isFinite(lng)) return [lat, lng];
        }
    }
    return null;
};

export const resolveNormalizedTempCoords = (coords: any) => {
    if (!coords || typeof coords.lat !== 'number' || typeof coords.lng !== 'number') return null;
    if (!Number.isFinite(coords.lat) || !Number.isFinite(coords.lng)) return null;
    if (coords.lat < -90 || coords.lat > 90 || coords.lng < -180 || coords.lng > 180) return null;
    return {
        lat: coords.lat.toFixed(6),
        lng: coords.lng.toFixed(6),
        numericLat: Number(coords.lat.toFixed(6)),
        numericLng: Number(coords.lng.toFixed(6))
    };
};

export const getDistance = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
    const R = 6371e3;
    const f1 = (lat1 * Math.PI) / 180;
    const f2 = (lat2 * Math.PI) / 180;
    const df = ((lat2 - lat1) * Math.PI) / 180;
    const dl = ((lon2 - lon1) * Math.PI) / 180;
    const a =
        Math.sin(df / 2) * Math.sin(df / 2) +
        Math.cos(f1) * Math.cos(f2) * Math.sin(dl / 2) * Math.sin(dl / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

export const syncAdminStealthButtonUI = (isStealth: boolean, isVisible: boolean) => {
    const btn = document.getElementById('drawer-admin-stealth-btn');
    if (!btn) return;
    btn.classList.toggle('hidden', !isVisible);
    btn.setAttribute('aria-pressed', isStealth ? 'true' : 'false');
    if (isStealth) {
        btn.className = 'w-full py-3.5 px-4 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 font-bold text-xs uppercase tracking-wider flex items-center gap-3 transition-all';
        btn.innerHTML = '<i class="fas fa-ghost text-emerald-600"></i> Stealth Mode: ON';
    } else {
        btn.className = `${isVisible ? '' : 'hidden '}w-full py-3.5 px-4 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 font-bold text-xs uppercase tracking-wider flex items-center gap-3 transition-all`;
        btn.innerHTML = '<i class="fas fa-ghost"></i> Stealth Mode: OFF';
    }
};

export const syncViewAsAdminControlsUI = () => {
    const drawerViewAsBtn = document.getElementById('drawer-view-as-btn');
    if (drawerViewAsBtn) {
        drawerViewAsBtn.classList.toggle('hidden', !isRealAdminUser());
    }
    const banner = document.getElementById('view-as-banner');
    const bannerName = document.getElementById('view-as-banner-name');
    if (banner) {
        const active = isImpersonating();
        banner.classList.toggle('hidden', !active);
        banner.style.display = active ? 'flex' : 'none';
        if (active && bannerName) {
            bannerName.textContent = state.viewAsSession?.label || 'Guest';
        }
    }
};

export const syncEffectiveUserChrome = () => {
    const effUser = state.currentUser;
    const isLoggedIn = Boolean(effUser && !effUser.isAnonymous);
    const navIconDiv = document.getElementById('nav-login-icon');
    const navPhoto = document.getElementById('nav-user-photo') as HTMLImageElement | null;
    const navText = document.getElementById('nav-login-text');
    const drawerLoginBtn = document.getElementById('drawer-login-btn');
    const drawerLogoutBtn = document.getElementById('drawer-logout-btn');
    const pointsDisplay = document.getElementById('points-display');
    const pointsValue = document.getElementById('points-value');
    const adminPanel = document.getElementById('admin-panel');
    const addPinBtn = document.getElementById('map-add-pin-btn');
    const heroSection = document.getElementById('hero-section');

    if (isLoggedIn) {
        if (pointsValue) pointsValue.textContent = String(state.userTotalPoints);
        if (pointsDisplay) {
            pointsDisplay.classList.remove('hidden');
            const isCommVisible = document.getElementById('community-view')?.style.display !== 'none';
            const isPlayerVisible = document.getElementById('player-view')?.style.display === 'flex';
            pointsDisplay.style.display = isCommVisible && !isPlayerVisible ? 'flex' : 'none';
        }
        if (navIconDiv) navIconDiv.classList.add('hidden');
        if (navPhoto) {
            if (effUser.photoURL) {
                navPhoto.src = effUser.photoURL;
                navPhoto.classList.remove('hidden');
            } else {
                navPhoto.src = '';
                navPhoto.classList.add('hidden');
                if (navIconDiv) navIconDiv.classList.remove('hidden');
            }
        }
        if (navText) navText.textContent = 'Profile';
        if (drawerLoginBtn) drawerLoginBtn.classList.add('hidden');
        if (drawerLogoutBtn) drawerLogoutBtn.classList.remove('hidden');
        if (adminPanel) adminPanel.classList.toggle('hidden', !isAdminUser(effUser));
        if (addPinBtn) addPinBtn.classList.remove('hidden');
        if (heroSection) heroSection.classList.add('hidden');
        syncAdminStealthButtonUI(Boolean(window.adminStealthMode), isAdminUser(effUser));
    } else {
        if (pointsDisplay) {
            pointsDisplay.classList.add('hidden');
            pointsDisplay.style.display = 'none';
        }
        if (navIconDiv) navIconDiv.classList.remove('hidden');
        if (navPhoto) navPhoto.classList.add('hidden');
        if (navText) navText.textContent = 'Login';
        if (drawerLoginBtn) drawerLoginBtn.classList.remove('hidden');
        if (drawerLogoutBtn) drawerLogoutBtn.classList.add('hidden');
        if (adminPanel) adminPanel.classList.add('hidden');
        if (addPinBtn) addPinBtn.classList.add('hidden');
        if (heroSection) heroSection.classList.remove('hidden');
        syncAdminStealthButtonUI(false, false);
    }

    syncViewAsAdminControlsUI();
    if (typeof window.syncMapPinTypeOptions === 'function') window.syncMapPinTypeOptions();
};

export const hasCollectedAnyMoney = (raw: any): boolean => {
    const cleaned = sanitizeMoneyCollected(raw);
    return Object.values(cleaned).some((v) => typeof v === 'number' && v > 0);
};

export const resolveSecretMoneyAmountSafe = (val: unknown) => normalizeSecretMoneyAmount(val);
export const resolveSecretMoneyCurrencySafe = (val: unknown) => normalizeSecretMoneyCurrency(val);
export { DEFAULT_FALLBACK_BG, generateUuid };
