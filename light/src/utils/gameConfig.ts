export interface StoryChoice {
    text: string;
    targetId?: string | null;
    req?: string;
}

export interface RewardItem {
    name: string;
    icon?: string;
    url?: string;
    seen?: boolean;
}

export interface ItemCombinationRule {
    itemA: string;
    itemB: string;
    resultName: string;
    resultIcon?: string;
    resultUrl?: string;
}

export interface CharacterAvatar {
    id: string;
    name: string;
    url?: string;
    color?: string;
}

export interface StoryPage {
    id: string;
    content?: string;
    pageType: string;
    avatarId?: string | null;
    rewards?: RewardItem[];
    hiddenItems?: string[];
    externalUrl?: string;
    hints?: string;
    ringtoneUrl?: string;
    nextPageId?: string | null;
    prevPageId?: string | null;
    choices?: StoryChoice[];
    pageBg?: string;
    pageImage?: string;
    isPortal?: boolean;
    portalTargetId?: string | null;
    targetLat?: string | number | null;
    targetLng?: string | number | null;
    targetRadius?: string | number;
    targetUrl?: string;
    password?: string;
    allowMultiplePasswords?: boolean;
    qrText?: string;
    mSym1?: string | number;
    mSym2?: string | number;
    mSym3?: string | number;
    mSym4?: string | number;
    machineCode?: string;
    machineSecret?: string;
    pinpadCode?: string;
    pinpadSecret?: string;
    photoPinpadCode?: string;
    morseText?: string;
    morseSecret?: string;
    gridlockSize?: string | number;
    gridlockPattern?: string;
    gridlockInactive?: string;
    gridlockSecret?: string;
    slSym1?: string | number;
    slSym2?: string | number;
    slSym3?: string | number;
    slSym4?: string | number;
    slVal1?: string | number;
    slVal2?: string | number;
    slVal3?: string | number;
    slVal4?: string | number;
    slidersSecret?: string;
    shadeText?: string;
    clockTime?: string;
    clockSecret?: string;
    puzzleSize?: string | number;
    puzzleImage?: string;
    puzzleSecret?: string;
    arMarkerUrl?: string;
    arOverlayUrl?: string;
    voiceUrl?: string;
    voiceDistort?: boolean;
    ttsText?: string;
    requiredItemName?: string;
    isRealObject?: boolean;
    realObjectName?: string;
    realObjectMapUrl?: string;
    realObjectContact?: string;
    [key: string]: unknown;
}

export interface AdventureConfig {
    appTitle: string;
    globalBg: string;
    liveMap: boolean;
    isPrivate: boolean;
    showSpeakerName: boolean;
    mapPinType?: string;
    tags: string[];
    avatars: CharacterAvatar[];
    itemCombinations: ItemCombinationRule[];
    storyPages: StoryPage[];
    cloudId?: string;
    authorId?: string;
    authorOverride?: string;
    secretMoneyAmount?: number;
    secretMoneyCurrency?: string;
    secretMoneyAllowedUids?: string[];
    secretMoneyBlockedUids?: string[];
    [key: string]: unknown;
}

export interface PublishedGame {
    id: string;
    title?: string;
    author?: string;
    authorId?: string;
    isPrivate?: boolean;
    mapLat?: number | string | null;
    mapLng?: number | string | null;
    foundBy?: string | null;
    foundAt?: string;
    foundByName?: string;
    foundByPhotoURL?: string;
    foundByIsAdmin?: boolean;
    updatedAt?: string;
    config?: AdventureConfig;
    [key: string]: unknown;
}

export interface AuthUserLike {
    uid?: string;
    email?: string | null;
    displayName?: string | null;
    photoURL?: string | null;
    isAnonymous?: boolean;
}

export const DEFAULT_ADMIN_EMAIL = 'jatszmabunker@gmail.com';
export const DEFAULT_FALLBACK_BG = 'https://treasurehuntsites.github.io/kalandmotor/logo.png';
export const SECRET_MONEY_CURRENCIES = ['EUR', 'USD', 'GBP', 'HUF'] as const;

export const generateUuid = (): string => {
    if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
        return globalThis.crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        const v = c === 'x' ? r : (r & 0x3) | 0x8;
        return v.toString(16);
    });
};

export const createDefaultStoryPage = (idFactory: () => string = generateUuid): StoryPage => ({
    id: idFactory(),
    content: '',
    pageType: 'story',
    avatarId: null,
    rewards: [],
    hiddenItems: [],
    externalUrl: '',
    hints: '',
    ringtoneUrl: 'https://treasurehuntsites.github.io/darkdome/media/chirptone.wav'
});

export const defaultConfigTemplate: AdventureConfig = {
    appTitle: '',
    globalBg: '',
    liveMap: false,
    isPrivate: false,
    showSpeakerName: true,
    tags: [],
    avatars: [],
    itemCombinations: [],
    storyPages: [createDefaultStoryPage()]
};

export const createFreshDefaultConfig = (idFactory: () => string = generateUuid): AdventureConfig => {
    const fresh = JSON.parse(JSON.stringify(defaultConfigTemplate)) as AdventureConfig;
    fresh.storyPages = [createDefaultStoryPage(idFactory)];
    return fresh;
};

export const regenerateConfigIdsHelper = (rawCfg: unknown, idFactory: () => string = generateUuid): AdventureConfig | null => {
    if (!rawCfg || typeof rawCfg !== 'object') return null;
    const cfg = JSON.parse(JSON.stringify(rawCfg)) as Record<string, unknown>;
    if (!Array.isArray(cfg.storyPages)) return null;

    const idMap = new Map<string, string>();
    const newPages: StoryPage[] = cfg.storyPages.map((rawPage) => {
        const page = (rawPage && typeof rawPage === 'object' ? { ...(rawPage as Record<string, unknown>) } : {}) as StoryPage;
        const newId = idFactory();
        const oldId = page.id;
        if (oldId !== undefined && oldId !== null && oldId !== '') {
            const key = String(oldId);
            if (!idMap.has(key)) idMap.set(key, newId);
        }
        page.id = newId;
        return page;
    });

    const remapRef = (ref: unknown): string | null => {
        if (ref === undefined || ref === null || ref === '') return null;
        return idMap.get(String(ref)) ?? null;
    };

    newPages.forEach((page) => {
        if ('nextPageId' in page) page.nextPageId = remapRef(page.nextPageId);
        if ('prevPageId' in page) page.prevPageId = remapRef(page.prevPageId);
        if (Array.isArray(page.choices)) {
            page.choices = page.choices.map((choice) => ({
                ...choice,
                targetId: remapRef(choice?.targetId)
            }));
        }
        if (!Array.isArray(page.rewards)) page.rewards = [];
        if (!Array.isArray(page.hiddenItems)) page.hiddenItems = [];
    });

    if (newPages.length === 0) newPages.push(createDefaultStoryPage(idFactory));

    return {
        ...cfg,
        appTitle: typeof cfg.appTitle === 'string' ? cfg.appTitle : '',
        globalBg: typeof cfg.globalBg === 'string' ? cfg.globalBg : '',
        liveMap: Boolean(cfg.liveMap),
        isPrivate: Boolean(cfg.isPrivate),
        showSpeakerName: cfg.showSpeakerName !== false,
        mapPinType: typeof cfg.mapPinType === 'string' ? cfg.mapPinType : 'normal',
        tags: Array.isArray(cfg.tags) ? cfg.tags.filter((t): t is string => typeof t === 'string') : [],
        avatars: Array.isArray(cfg.avatars) ? (cfg.avatars as CharacterAvatar[]) : [],
        itemCombinations: Array.isArray(cfg.itemCombinations) ? (cfg.itemCombinations as ItemCombinationRule[]) : [],
        storyPages: newPages
    };
};

export const parseImportedGameJson = (jsonText: string, idFactory: () => string = generateUuid): AdventureConfig | null => {
    let parsed: Record<string, unknown>;
    try {
        parsed = JSON.parse(jsonText) as Record<string, unknown>;
    } catch {
        return null;
    }
    if (!parsed || typeof parsed !== 'object') return null;
    const candidate = Array.isArray(parsed.storyPages)
        ? parsed
        : parsed.config && typeof parsed.config === 'object' && Array.isArray((parsed.config as Record<string, unknown>).storyPages)
            ? parsed.config
            : null;
    if (!candidate) return null;
    const normalized = regenerateConfigIdsHelper(candidate, idFactory);
    if (!normalized) return null;
    if (!normalized.appTitle && typeof parsed.title === 'string') {
        normalized.appTitle = parsed.title;
    }
    if (typeof parsed.isPrivate === 'boolean') {
        normalized.isPrivate = parsed.isPrivate;
    }
    delete normalized.cloudId;
    delete normalized.authorId;
    delete normalized.authorOverride;
    return normalized;
};

export const prepareDuplicatedGameConfig = (rawDocData: unknown, idFactory: () => string = generateUuid): AdventureConfig | null => {
    if (!rawDocData || typeof rawDocData !== 'object') return null;
    const docObj = rawDocData as Record<string, unknown>;
    const sourceConfig = docObj.config ?? docObj;
    const duplicated = regenerateConfigIdsHelper(sourceConfig, idFactory);
    if (!duplicated) return null;
    const baseTitle =
        (typeof duplicated.appTitle === 'string' && duplicated.appTitle.trim()) ||
        (typeof docObj.title === 'string' && docObj.title.trim()) ||
        'Untitled';
    duplicated.appTitle = `${baseTitle} (Copy)`;
    duplicated.isPrivate = Boolean(docObj.isPrivate ?? duplicated.isPrivate ?? false);
    delete duplicated.cloudId;
    delete duplicated.authorId;
    delete duplicated.authorOverride;
    return duplicated;
};

export const cloneStoryPage = (page: StoryPage | null | undefined, idFactory: () => string = generateUuid): StoryPage | null => {
    if (!page || typeof page !== 'object') return null;
    const oldId = page.id;
    const cloned = JSON.parse(JSON.stringify(page)) as StoryPage;
    const newId = idFactory();
    cloned.id = newId;
    if (oldId && cloned.nextPageId === oldId) cloned.nextPageId = newId;
    if (oldId && cloned.prevPageId === oldId) cloned.prevPageId = newId;
    if (!Array.isArray(cloned.rewards)) cloned.rewards = [];
    if (!Array.isArray(cloned.hiddenItems)) cloned.hiddenItems = [];
    return cloned;
};

export const sanitizeExportFilename = (title?: string | null): string => {
    const cleaned = (title ?? '').trim().replace(/[\\/:*?"<>|]+/g, '_').replace(/\s+/g, ' ');
    return `${cleaned || 'adventure'}.json`;
};

export const isAuthenticatedNonAnonymous = (user: AuthUserLike | null | undefined): boolean =>
    Boolean(user && !user.isAnonymous && typeof user.uid === 'string' && user.uid.trim());

export const isAdminUser = (user: AuthUserLike | null | undefined): boolean =>
    Boolean(user && !user.isAnonymous && user.email === DEFAULT_ADMIN_EMAIL);

export const canManagePublishedGame = (gameOrDoc: PublishedGame | null | undefined, user: AuthUserLike | null | undefined): boolean => {
    if (!isAuthenticatedNonAnonymous(user)) return false;
    if (user?.email === DEFAULT_ADMIN_EMAIL) return true;
    if (!gameOrDoc || typeof gameOrDoc !== 'object') return false;
    const docAuthorId = typeof gameOrDoc.authorId === 'string' ? gameOrDoc.authorId.trim() : '';
    const nestedAuthorId =
        gameOrDoc.config && typeof gameOrDoc.config === 'object' && typeof gameOrDoc.config.authorId === 'string'
            ? gameOrDoc.config.authorId.trim()
            : '';
    const ownerId = docAuthorId || nestedAuthorId;
    return Boolean(ownerId && ownerId === user?.uid);
};

export const canLoadConfigInStudio = (
    cfg: Partial<AdventureConfig> | null | undefined,
    user: AuthUserLike | null | undefined,
    games: PublishedGame[] = []
): boolean => {
    if (!cfg || typeof cfg !== 'object') return false;
    const cloudId = typeof cfg.cloudId === 'string' ? cfg.cloudId.trim() : '';
    if (!cloudId) return true;
    if (!isAuthenticatedNonAnonymous(user)) return false;
    if (user?.email === DEFAULT_ADMIN_EMAIL) return true;
    const cfgAuthorId = typeof cfg.authorId === 'string' ? cfg.authorId.trim() : '';
    if (cfgAuthorId) return cfgAuthorId === user?.uid;
    if (Array.isArray(games)) {
        const match = games.find((g) => g && g.id === cloudId);
        const matchAuthorId =
            (typeof match?.authorId === 'string' && match.authorId.trim()) ||
            (typeof match?.config?.authorId === 'string' && match.config.authorId.trim()) ||
            '';
        if (matchAuthorId) return matchAuthorId === user?.uid;
    }
    return false;
};

export const resolveAuthorizedStudioConfig = ({
    candidateConfig,
    backupConfig,
    lastSavedConfig,
    defaultConfigFactory = createFreshDefaultConfig,
    currentUser,
    publishedGames = []
}: {
    candidateConfig?: AdventureConfig | null;
    backupConfig?: AdventureConfig | null;
    lastSavedConfig?: AdventureConfig | null;
    defaultConfigFactory?: () => AdventureConfig;
    currentUser?: AuthUserLike | null;
    publishedGames?: PublishedGame[];
}): { config: AdventureConfig; wasReset: boolean } => {
    if (candidateConfig && canLoadConfigInStudio(candidateConfig, currentUser, publishedGames)) {
        return { config: candidateConfig, wasReset: false };
    }
    if (backupConfig && canLoadConfigInStudio(backupConfig, currentUser, publishedGames)) {
        return { config: JSON.parse(JSON.stringify(backupConfig)) as AdventureConfig, wasReset: true };
    }
    if (lastSavedConfig && canLoadConfigInStudio(lastSavedConfig, currentUser, publishedGames)) {
        return { config: JSON.parse(JSON.stringify(lastSavedConfig)) as AdventureConfig, wasReset: true };
    }
    return { config: defaultConfigFactory(), wasReset: true };
};

export const isOwnAdventureConfig = (cfg: Partial<AdventureConfig> | null | undefined, uid?: string | null, games: PublishedGame[] = []): boolean => {
    if (!cfg || !cfg.cloudId) return true;
    if (!uid) return false;
    if (cfg.authorId && cfg.authorId === uid) return true;
    if (Array.isArray(games)) {
        const match = games.find((g) => g && g.id === cfg.cloudId);
        if (match?.authorId && match.authorId === uid) return true;
    }
    return false;
};

export const shouldSkipPlayerLogging = ({
    enteredPlayerModeFrom,
    config,
    currentUser,
    publishedGames = []
}: {
    enteredPlayerModeFrom?: string | null;
    config?: Partial<AdventureConfig> | null;
    currentUser?: AuthUserLike | null;
    publishedGames?: PublishedGame[];
}): boolean => {
    if (enteredPlayerModeFrom === 'studio') return true;
    if (!currentUser || currentUser.isAnonymous) return true;
    const isAdmin = Boolean(currentUser.email && currentUser.email === DEFAULT_ADMIN_EMAIL);
    const isOwnGame = isOwnAdventureConfig(config, currentUser.uid, publishedGames);
    return Boolean(isOwnGame && !isAdmin);
};

export const shouldSkipProgressPersistence = (fromView?: string | null): boolean => fromView === 'studio';

export const normalizeAuthorName = (author?: string | null): string =>
    typeof author === 'string' && author.trim() ? author.trim() : 'Anonymous';

export const matchesAuthorFilter = (gameAuthor?: string | null, authorFilter?: string | null): boolean => {
    if (typeof authorFilter !== 'string' || !authorFilter.trim()) return true;
    return normalizeAuthorName(gameAuthor).toLowerCase() === normalizeAuthorName(authorFilter).toLowerCase();
};

export const toggleAuthorFilter = (currentFilter: string | null | undefined, clickedAuthor?: string | null): string | null => {
    const target = normalizeAuthorName(clickedAuthor);
    if (
        typeof currentFilter === 'string' &&
        currentFilter.trim() &&
        normalizeAuthorName(currentFilter).toLowerCase() === target.toLowerCase()
    ) {
        return null;
    }
    return target;
};

export const canViewCommunityGame = (game: PublishedGame, user: AuthUserLike | null | undefined): boolean => {
    if (!game.isPrivate) return true;
    if (user && user.email === DEFAULT_ADMIN_EMAIL) return true;
    if (user && (game.authorId === user.uid || game.author === 'Anonymous')) return true;
    return false;
};

export const normalizeSecretMoneyUidList = (raw: unknown): string[] => {
    if (!Array.isArray(raw)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of raw) {
        if (typeof item === 'string') {
            const trimmed = item.trim();
            if (trimmed && !seen.has(trimmed)) {
                seen.add(trimmed);
                out.push(trimmed);
            }
        }
    }
    return out;
};

export const normalizeSecretMoneyAccessLists = (
    gameOrConfig: unknown
): { allowedUids: string[]; blockedUids: string[] } => {
    if (!gameOrConfig || typeof gameOrConfig !== 'object') return { allowedUids: [], blockedUids: [] };
    const obj = gameOrConfig as Record<string, unknown>;
    const nested = obj.config && typeof obj.config === 'object' ? (obj.config as Record<string, unknown>) : null;
    const rawBlocked = Array.isArray(obj.secretMoneyBlockedUids)
        ? obj.secretMoneyBlockedUids
        : nested && Array.isArray(nested.secretMoneyBlockedUids)
            ? nested.secretMoneyBlockedUids
            : [];
    const rawAllowed = Array.isArray(obj.secretMoneyAllowedUids)
        ? obj.secretMoneyAllowedUids
        : nested && Array.isArray(nested.secretMoneyAllowedUids)
            ? nested.secretMoneyAllowedUids
            : [];
    const blockedUids = normalizeSecretMoneyUidList(rawBlocked);
    const blockedSet = new Set(blockedUids);
    const allowedUids = normalizeSecretMoneyUidList(rawAllowed).filter((id) => !blockedSet.has(id));
    return { allowedUids, blockedUids };
};

export const setUserSecretMoneyAccess = (
    lists: { allowedUids?: unknown; blockedUids?: unknown } | null | undefined,
    uid: string,
    mode: 'allow' | 'block' | 'default'
): { allowedUids: string[]; blockedUids: string[] } => {
    const cleanUid = typeof uid === 'string' ? uid.trim() : '';
    const allowedSet = new Set(normalizeSecretMoneyUidList(lists?.allowedUids).filter((id) => id !== cleanUid));
    const blockedSet = new Set(normalizeSecretMoneyUidList(lists?.blockedUids).filter((id) => id !== cleanUid));
    if (cleanUid) {
        if (mode === 'allow') allowedSet.add(cleanUid);
        else if (mode === 'block') blockedSet.add(cleanUid);
    }
    return { allowedUids: Array.from(allowedSet), blockedUids: Array.from(blockedSet) };
};

export const getUserSecretMoneyAccessMode = (gameOrConfig: unknown, uid: string): 'allow' | 'block' | 'default' => {
    const cleanUid = typeof uid === 'string' ? uid.trim() : '';
    if (!cleanUid) return 'default';
    const { allowedUids, blockedUids } = normalizeSecretMoneyAccessLists(gameOrConfig);
    if (blockedUids.includes(cleanUid)) return 'block';
    if (allowedUids.includes(cleanUid)) return 'allow';
    return 'default';
};

export const resolveSecretMoneyVisibilityForUser = ({
    game,
    user,
    unlockedSecretMoneyIds = []
}: {
    game: PublishedGame | null | undefined;
    user: AuthUserLike | null | undefined;
    unlockedSecretMoneyIds?: string[];
}) => {
    const uid = user && !user.isAnonymous && typeof user.uid === 'string' ? user.uid.trim() : '';
    if (!uid || !game || typeof game !== 'object') {
        return { canSee: false, mode: 'default' as const, isManuallyAllowed: false, isManuallyBlocked: false, isUnlockedForUser: false };
    }
    const mode = getUserSecretMoneyAccessMode(game, uid);
    const gameId = typeof game.id === 'string' ? game.id.trim() : typeof game.cloudId === 'string' ? String(game.cloudId).trim() : '';
    const unlockedList = Array.isArray(unlockedSecretMoneyIds) ? unlockedSecretMoneyIds : [];
    const isManuallyAllowed = mode === 'allow';
    const isManuallyBlocked = mode === 'block';
    const isUnlockedForUser = !isManuallyBlocked && (isManuallyAllowed || Boolean(gameId && unlockedList.includes(gameId)));
    if (isAdminUser(user)) {
        return { canSee: true, mode, isManuallyAllowed, isManuallyBlocked, isUnlockedForUser };
    }
    return { canSee: isUnlockedForUser, mode, isManuallyAllowed, isManuallyBlocked, isUnlockedForUser };
};

export const roundCurrencyAmount = (value: number): number => Math.round(value * 100) / 100;

export const normalizeSecretMoneyCurrency = (value: unknown): (typeof SECRET_MONEY_CURRENCIES)[number] => {
    if (typeof value === 'string') {
        const upper = value.trim().toUpperCase();
        if ((SECRET_MONEY_CURRENCIES as readonly string[]).includes(upper)) {
            return upper as (typeof SECRET_MONEY_CURRENCIES)[number];
        }
    }
    return 'EUR';
};

export const normalizeSecretMoneyAmount = (value: unknown): number => {
    if (typeof value === 'number') {
        if (!Number.isFinite(value) || value <= 0) return 0;
        return roundCurrencyAmount(value);
    }
    if (typeof value === 'string') {
        const cleaned = value.trim().replace(/\s+/g, '').replace(',', '.');
        if (!cleaned) return 0;
        const parsed = Number(cleaned);
        if (!Number.isFinite(parsed) || parsed <= 0) return 0;
        return roundCurrencyAmount(parsed);
    }
    return 0;
};

export const extractGameCoordinates = (game: PublishedGame | null | undefined): { lat: number; lng: number } | null => {
    if (!game) return null;
    if (game.mapLat != null && game.mapLng != null && game.mapLat !== '' && game.mapLng !== '') {
        const lat = Number(game.mapLat);
        const lng = Number(game.mapLng);
        if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
    }
    const pages = game.config?.storyPages;
    if (Array.isArray(pages)) {
        const gpsPage = pages.find(
            (p) => p && p.pageType === 'gps' && p.targetLat != null && p.targetLng != null && p.targetLat !== '' && p.targetLng !== ''
        );
        if (gpsPage) {
            const lat = Number(gpsPage.targetLat);
            const lng = Number(gpsPage.targetLng);
            if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
        }
    }
    return null;
};

export const sanitizeAdminPlayerNote = (note: unknown): string => {
    if (typeof note !== 'string') return '';
    return note.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, 300).trim();
};

export const resolveAdminNoteForViewer = ({
    note = '',
    viewerIsAdmin = false,
    isImpersonating = false,
    playerId = ''
}: {
    note?: string;
    viewerIsAdmin?: boolean;
    isImpersonating?: boolean;
    playerId?: string;
}) => {
    const pid = typeof playerId === 'string' ? playerId.trim() : '';
    if (!viewerIsAdmin || isImpersonating || !pid) {
        return { visible: false, canEdit: false, note: '' };
    }
    return { visible: true, canEdit: true, note: sanitizeAdminPlayerNote(note) };
};

export const resolveAdminStealthOnAuth = ({
    user,
    currentStealthMode,
    initializedForUid
}: {
    user?: AuthUserLike | null;
    currentStealthMode?: boolean;
    initializedForUid?: string | null;
}) => {
    if (!isAdminUser(user)) {
        return { adminStealthMode: false, initializedForUid: null as string | null, buttonVisible: false };
    }
    const uid = typeof user?.uid === 'string' && user.uid.trim() ? user.uid : '__admin__';
    if (initializedForUid !== uid) {
        return { adminStealthMode: true, initializedForUid: uid, buttonVisible: true };
    }
    return { adminStealthMode: Boolean(currentStealthMode), initializedForUid: uid, buttonVisible: true };
};

export const toggleAdminStealthState = ({
    user,
    currentStealthMode
}: {
    user?: AuthUserLike | null;
    currentStealthMode?: boolean;
}) => {
    if (!isAdminUser(user)) {
        return { adminStealthMode: false, initializedForUid: null as string | null, buttonVisible: false };
    }
    const uid = typeof user?.uid === 'string' && user.uid.trim() ? user.uid : '__admin__';
    return { adminStealthMode: !currentStealthMode, initializedForUid: uid, buttonVisible: true };
};
