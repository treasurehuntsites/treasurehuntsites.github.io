import {
    AdventureConfig,
    AuthUserLike,
    DEFAULT_ADMIN_EMAIL,
    PublishedGame,
    SECRET_MONEY_CURRENCIES,
    StoryPage,
    canLoadConfigInStudio,
    canManagePublishedGame,
    canViewCommunityGame,
    isAdminUser,
    isAuthenticatedNonAnonymous,
    matchesAuthorFilter,
    normalizeAuthorName,
    normalizeSecretMoneyAmount,
    normalizeSecretMoneyCurrency,
    resolveAdminStealthOnAuth,
    resolveAuthorizedStudioConfig,
    roundCurrencyAmount,
    shouldSkipPlayerLogging
} from './gameConfig';
import { normalizeMapPinType, shouldRecordFoundDiscovery, shouldShowGameInCommunityList } from './mapPins';

export {
    canLoadConfigInStudio,
    canManagePublishedGame,
    isAdminUser,
    matchesAuthorFilter,
    normalizeAuthorName,
    resolveAdminStealthOnAuth,
    resolveAuthorizedStudioConfig,
    shouldSkipPlayerLogging
};

export interface PlayerProgressData {
    pSimIdx: number;
    pInventory?: Array<{ name: string; icon?: string; url?: string; seen?: boolean }>;
    pUsedItems?: string[];
    pSolvedItemUsePageIds?: string[];
    pHintIdx?: number;
    updatedAt?: string;
}

export const escapeCommunityHtml = (val: unknown): string =>
    String(val ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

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
] as const;

export const getLevelData = (pts: number) => {
    let currentLvl: (typeof LEVEL_THRESHOLDS)[number] = LEVEL_THRESHOLDS[0];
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
        progress = (earned / range) * 100;
        pointsNeeded = nextLvl.points - pts;
    }
    return { current: currentLvl, next: nextLvl, progress, pointsNeeded };
};

export const mergeUniqueIds = (...lists: Array<unknown>): string[] => {
    const seen = new Set<string>();
    const result: string[] = [];
    for (const list of lists) {
        if (!Array.isArray(list)) continue;
        for (const item of list) {
            if (typeof item === 'string' && item.trim() && !seen.has(item)) {
                seen.add(item);
                result.push(item);
            }
        }
    }
    return result;
};

export const getStoryPagesFromGame = (gameOrConfig: unknown): StoryPage[] => {
    if (!gameOrConfig || typeof gameOrConfig !== 'object') return [];
    const obj = gameOrConfig as { config?: { storyPages?: unknown }; storyPages?: unknown };
    if (obj.config && Array.isArray(obj.config.storyPages)) return obj.config.storyPages as StoryPage[];
    if (Array.isArray(obj.storyPages)) return obj.storyPages as StoryPage[];
    return [];
};

export const getLastStoryPageId = (gameOrConfig: unknown): string | null => {
    const pages = getStoryPagesFromGame(gameOrConfig);
    if (pages.length === 0) return null;
    const last = pages[pages.length - 1];
    return last && typeof last.id === 'string' && last.id ? last.id : null;
};

export interface ClaimedMoneyReward {
    amount: number;
    currency: (typeof SECRET_MONEY_CURRENCIES)[number];
}

export interface LeaderboardPlayer {
    id: string;
    name?: string;
    email?: string;
    role?: string;
    isAdmin?: boolean;
    photoURL?: string;
    points?: number;
    visitedGlobal?: string[];
    solvedGlobal?: string[];
    completedGameIds?: string[];
    completedRadarIds?: string[];
    unlockedSecretMoneyIds?: string[];
    moneyCollected?: Record<string, number>;
    claimedMoneyRewards?: Record<string, ClaimedMoneyReward>;
    progressByGameId?: Record<string, { pSimIdx: number; updatedAt?: string }>;
    updatedAt?: string;
    [key: string]: unknown;
}

export const calculateGameProgressStats = (input: {
    game?: PublishedGame | AdventureConfig | null;
    visitedGlobal?: string[];
    solvedGlobal?: string[];
    completedGameIds?: string[];
    claimedMoneyRewards?: Record<string, ClaimedMoneyReward>;
    playerProgress?: { pSimIdx?: number } | null;
    playerUid?: string | null;
}) => {
    const game = input?.game;
    const pages = getStoryPagesFromGame(game);
    const visited = Array.isArray(input?.visitedGlobal) ? input.visitedGlobal : [];
    const solved = Array.isArray(input?.solvedGlobal) ? input.solvedGlobal : [];
    const completedIds = Array.isArray(input?.completedGameIds) ? input.completedGameIds : [];
    const claimedRewards = input?.claimedMoneyRewards && typeof input.claimedMoneyRewards === 'object' ? input.claimedMoneyRewards : {};
    const reachedSet = new Set([...visited, ...solved]);
    let matchedPageCount = 0;
    let firstPageVisitOrder = -1;
    pages.forEach((page) => {
        if (!page || !page.id) return;
        if (reachedSet.has(page.id)) {
            matchedPageCount++;
            const vIdx = visited.indexOf(page.id);
            if (vIdx !== -1 && (firstPageVisitOrder === -1 || vIdx < firstPageVisitOrder)) {
                firstPageVisitOrder = vIdx;
            }
        }
    });
    const gameId = game && typeof game === 'object' && 'id' in game ? (game.id as string | undefined) : undefined;
    const foundBy = game && typeof game === 'object' && 'foundBy' in game ? (game.foundBy as string | undefined) : undefined;
    const lastPageId = getLastStoryPageId(game);
    const reachedLastPage = Boolean(lastPageId && reachedSet.has(lastPageId));
    const inCompletedGames = Boolean(gameId && completedIds.includes(gameId));
    const hasClaimedReward = Boolean(gameId && Object.prototype.hasOwnProperty.call(claimedRewards, gameId));
    const isFinderOnGame = Boolean(input?.playerUid && foundBy && String(foundBy).trim() === String(input.playerUid).trim());
    const progressIdx = input?.playerProgress?.pSimIdx;
    const hasProgressAtEnd =
        pages.length > 0 && typeof progressIdx === 'number' && Number.isFinite(progressIdx) && progressIdx >= pages.length - 1;
    const hasProgressStarted = typeof progressIdx === 'number' && Number.isFinite(progressIdx) && progressIdx >= 0;
    const finished = Boolean(reachedLastPage || inCompletedGames || hasClaimedReward || isFinderOnGame || hasProgressAtEnd);
    const started = Boolean(finished || matchedPageCount > 0 || hasProgressStarted);
    const progressPct = finished ? 100 : pages.length > 0 ? Math.min(100, Math.round((matchedPageCount / pages.length) * 100)) : 0;
    return { started, finished, matchedPageCount, progressPct, firstPageVisitOrder };
};

export const isGameCompletedByPlayer = (input: Parameters<typeof calculateGameProgressStats>[0]): boolean =>
    calculateGameProgressStats(input).finished;

export const isGameCreatedByAuthUser = (game: PublishedGame | null | undefined, user: AuthUserLike | null | undefined): boolean => {
    if (!isAuthenticatedNonAnonymous(user) || !game || typeof game !== 'object') return false;
    const docAuthorId = typeof game.authorId === 'string' ? game.authorId.trim() : '';
    const nestedAuthorId =
        game.config && typeof game.config === 'object' && typeof game.config.authorId === 'string'
            ? game.config.authorId.trim()
            : '';
    const ownerId = docAuthorId || nestedAuthorId;
    return Boolean(ownerId && ownerId === user?.uid?.trim());
};

export const isSecretMoneyGame = (game: PublishedGame | null | undefined): boolean =>
    Boolean(game && typeof game === 'object' && normalizeMapPinType(game.config?.mapPinType) === 'secret_money');

export const canViewGameFinishers = (game: PublishedGame | null | undefined, user: AuthUserLike | null | undefined): boolean => {
    if (!game || typeof game !== 'object') return false;
    if (isSecretMoneyGame(game)) return true;
    if (isAdminUser(user)) return true;
    return isGameCreatedByAuthUser(game, user);
};

export const LEADERBOARD_ADMIN_PIN_TYPES = ['money_radar', 'secret_money'] as const;
export const HIDDEN_NON_ADMIN_PLAYER_NAMES = ['codex', 'kalandmotor'] as const;

export const collectAdminUidsFromPublishedGames = (
    games: PublishedGame[],
    user: AuthUserLike | null = null
): Set<string> => {
    const adminUids = new Set<string>();
    if (isAdminUser(user) && typeof user?.uid === 'string' && user.uid.trim()) {
        adminUids.add(user.uid.trim());
    }
    if (!Array.isArray(games)) return adminUids;
    games.forEach((game) => {
        if (!game || typeof game !== 'object') return;
        const pinType = normalizeMapPinType(game.config?.mapPinType);
        const hasAdminPin = (LEADERBOARD_ADMIN_PIN_TYPES as readonly string[]).includes(pinType);
        const hasAdminOverride = typeof game.config?.authorOverride === 'string' && game.config.authorOverride.trim().length > 0;
        if (!hasAdminPin && !hasAdminOverride) return;
        const docAuthorId = typeof game.authorId === 'string' ? game.authorId.trim() : '';
        const nestedAuthorId =
            game.config && typeof game.config === 'object' && typeof game.config.authorId === 'string'
                ? game.config.authorId.trim()
                : '';
        const ownerId = docAuthorId || nestedAuthorId;
        if (ownerId) adminUids.add(ownerId);
    });
    return adminUids;
};

export const isHiddenPlayerNameForNonAdmin = (player: LeaderboardPlayer | null | undefined): boolean => {
    if (!player || typeof player !== 'object') return false;
    const normalizedName = typeof player.name === 'string' ? player.name.trim().toLowerCase() : '';
    if (!normalizedName) return false;
    return (HIDDEN_NON_ADMIN_PLAYER_NAMES as readonly string[]).includes(normalizedName);
};

export const isLeaderboardPlayerAdmin = (
    player: LeaderboardPlayer | null | undefined,
    adminUids: Set<string> | null = null,
    user: AuthUserLike | null = null
): boolean => {
    if (!player || typeof player !== 'object') return false;
    if (player.isAdmin === true) return true;
    if (typeof player.role === 'string' && player.role.trim().toLowerCase() === 'admin') return true;
    if (typeof player.email === 'string' && player.email.trim().toLowerCase() === DEFAULT_ADMIN_EMAIL.toLowerCase()) return true;
    if (player.isAdmin === false) return false;
    const cleanEmail = typeof player.email === 'string' && player.email.includes('@') ? player.email.trim().toLowerCase() : '';
    if (cleanEmail && cleanEmail !== DEFAULT_ADMIN_EMAIL.toLowerCase()) return false;
    const pid = typeof player.id === 'string' ? player.id.trim() : '';
    if (!pid) return false;
    if (isAdminUser(user) && pid === user?.uid?.trim()) return true;
    if (adminUids && adminUids.has(pid)) return true;
    return false;
};

export const shouldHideLeaderboardPlayerFromViewer = (
    player: LeaderboardPlayer | null | undefined,
    { user = null, adminUids = null }: { user?: AuthUserLike | null; adminUids?: Set<string> | null } = {}
): boolean => {
    if (!player || typeof player !== 'object') return true;
    if (isAdminUser(user)) return false;
    if (isHiddenPlayerNameForNonAdmin(player)) return true;
    if (isLeaderboardPlayerAdmin(player, adminUids, user)) return true;
    return false;
};

export const filterVisibleLeaderboardPlayers = ({
    leaderboardPlayers = [],
    publishedGames = [],
    user = null
}: {
    leaderboardPlayers?: LeaderboardPlayer[];
    publishedGames?: PublishedGame[];
    user?: AuthUserLike | null;
}): LeaderboardPlayer[] => {
    if (!Array.isArray(leaderboardPlayers) || leaderboardPlayers.length === 0) return [];
    if (isAdminUser(user)) return leaderboardPlayers.filter((p) => Boolean(p && typeof p === 'object'));
    const adminUids = collectAdminUidsFromPublishedGames(publishedGames, user);
    return leaderboardPlayers.filter((player) => !shouldHideLeaderboardPlayerFromViewer(player, { user, adminUids }));
};

export const sanitizePlayerAvatarUrl = (url?: unknown): string => {
    if (typeof url !== 'string') return '';
    const trimmed = url.trim();
    if (!trimmed) return '';
    if (/^(https?:\/\/|data:image\/)/i.test(trimmed)) return trimmed;
    return '';
};

export interface ClassifiedCardPlayer {
    player: LeaderboardPlayer;
    id: string;
    name: string;
    photoURL: string;
    status: 'completed' | 'in_progress';
    progressPct: number;
    updatedAtMs: number;
}

export const getGameCardPlayers = ({
    game,
    leaderboardPlayers = [],
    publishedGames = [],
    user = null
}: {
    game: PublishedGame;
    leaderboardPlayers?: LeaderboardPlayer[];
    publishedGames?: PublishedGame[];
    user?: AuthUserLike | null;
}) => {
    if (!canViewGameFinishers(game, user)) {
        return { completed: [] as ClassifiedCardPlayer[], inProgress: [] as ClassifiedCardPlayer[], all: [] as ClassifiedCardPlayer[] };
    }
    const viewerIsAdmin = isAdminUser(user);
    const viewerIsManager = viewerIsAdmin || isGameCreatedByAuthUser(game, user);
    const isSecretMoney = isSecretMoneyGame(game);
    const includeInProgress = viewerIsManager;
    const playersList = Array.isArray(leaderboardPlayers) ? leaderboardPlayers : [];
    const adminUids = viewerIsAdmin ? null : collectAdminUidsFromPublishedGames(publishedGames, user);
    const seen = new Set<string>();
    const hiddenIds = new Set<string>();
    const completed: ClassifiedCardPlayer[] = [];
    const inProgress: ClassifiedCardPlayer[] = [];
    playersList.forEach((player) => {
        if (!player || typeof player !== 'object') return;
        const pid = typeof player.id === 'string' ? player.id.trim() : '';
        if (!pid || seen.has(pid)) return;
        if (shouldHideLeaderboardPlayerFromViewer(player, { user, adminUids })) {
            hiddenIds.add(pid);
            return;
        }
        const stats = calculateGameProgressStats({
            game,
            visitedGlobal: player.visitedGlobal,
            solvedGlobal: player.solvedGlobal,
            completedGameIds: player.completedGameIds,
            claimedMoneyRewards: player.claimedMoneyRewards,
            playerUid: pid
        });
        if (!stats.started) return;
        if (!stats.finished && !includeInProgress) return;
        seen.add(pid);
        const displayName = typeof player.name === 'string' && player.name.trim() ? player.name.trim() : 'Player';
        const parsedTime = player.updatedAt ? Date.parse(player.updatedAt) : 0;
        const updatedAtMs = Number.isFinite(parsedTime) ? parsedTime : 0;
        const entry: ClassifiedCardPlayer = {
            player,
            id: pid,
            name: displayName,
            photoURL: sanitizePlayerAvatarUrl(player.photoURL),
            status: stats.finished ? 'completed' : 'in_progress',
            progressPct: stats.progressPct,
            updatedAtMs
        };
        if (stats.finished) completed.push(entry);
        else if (includeInProgress) inProgress.push(entry);
    });
    if (isSecretMoney) {
        const foundByUid = typeof game?.foundBy === 'string' ? game.foundBy.trim() : '';
        if (foundByUid && !seen.has(foundByUid) && !hiddenIds.has(foundByUid)) {
            const foundByNameRaw = typeof game?.foundByName === 'string' ? game.foundByName.trim() : '';
            const isHiddenFinder =
                !viewerIsAdmin &&
                (game?.foundByIsAdmin === true ||
                    Boolean(adminUids && adminUids.has(foundByUid)) ||
                    (foundByNameRaw.length > 0 && (HIDDEN_NON_ADMIN_PLAYER_NAMES as readonly string[]).includes(foundByNameRaw.toLowerCase())));
            if (!isHiddenFinder) {
                seen.add(foundByUid);
                const fallbackName = foundByNameRaw || 'Player';
                const fallbackPhoto = sanitizePlayerAvatarUrl(game?.foundByPhotoURL);
                const parsedFoundAt = game?.foundAt ? Date.parse(game.foundAt) : 0;
                completed.push({
                    player: { id: foundByUid, name: fallbackName, photoURL: fallbackPhoto },
                    id: foundByUid,
                    name: fallbackName,
                    photoURL: fallbackPhoto,
                    status: 'completed',
                    progressPct: 100,
                    updatedAtMs: Number.isFinite(parsedFoundAt) ? parsedFoundAt : 0
                });
            }
        }
    }
    completed.sort((a, b) => (a.updatedAtMs !== b.updatedAtMs ? b.updatedAtMs - a.updatedAtMs : a.name.localeCompare(b.name)));
    inProgress.sort((a, b) => {
        if (a.updatedAtMs !== b.updatedAtMs) return b.updatedAtMs - a.updatedAtMs;
        if (a.progressPct !== b.progressPct) return b.progressPct - a.progressPct;
        return a.name.localeCompare(b.name);
    });
    return { completed, inProgress, all: [...completed, ...inProgress] };
};

export const getSecretMoneyReward = (config?: Partial<AdventureConfig> | null): ClaimedMoneyReward | null => {
    if (!config || normalizeMapPinType(config.mapPinType) !== 'secret_money') return null;
    const amount = normalizeSecretMoneyAmount(config.secretMoneyAmount);
    if (amount <= 0) return null;
    return { amount, currency: normalizeSecretMoneyCurrency(config.secretMoneyCurrency) };
};

export const sanitizeMoneyCollected = (raw: unknown): Record<string, number> => {
    const result: Record<string, number> = {};
    if (!raw || typeof raw !== 'object') return result;
    const rawObj = raw as Record<string, unknown>;
    SECRET_MONEY_CURRENCIES.forEach((currency) => {
        const val = normalizeSecretMoneyAmount(
            rawObj[currency] !== undefined ? rawObj[currency] : rawObj[currency.toLowerCase()]
        );
        if (val > 0) result[currency] = val;
    });
    return result;
};

export const sanitizeClaimedMoneyRewards = (raw: unknown): Record<string, ClaimedMoneyReward> => {
    const result: Record<string, ClaimedMoneyReward> = {};
    if (!raw || typeof raw !== 'object') return result;
    Object.entries(raw as Record<string, unknown>).forEach(([gameId, entry]) => {
        const cleanId = typeof gameId === 'string' ? gameId.trim() : '';
        if (!cleanId || !entry || typeof entry !== 'object') return;
        const entryObj = entry as { amount?: unknown; currency?: unknown };
        const amount = normalizeSecretMoneyAmount(entryObj.amount);
        if (amount <= 0) return;
        result[cleanId] = { amount, currency: normalizeSecretMoneyCurrency(entryObj.currency) };
    });
    return result;
};

export const mergeClaimedMoneyMaps = (
    primaryRaw: unknown,
    secondaryRaw: unknown
): Record<string, ClaimedMoneyReward> => ({
    ...sanitizeClaimedMoneyRewards(secondaryRaw),
    ...sanitizeClaimedMoneyRewards(primaryRaw)
});

export const mergeMoneyMapsMax = (firstRaw: unknown, secondRaw: unknown): Record<string, number> => {
    const first = sanitizeMoneyCollected(firstRaw);
    const second = sanitizeMoneyCollected(secondRaw);
    const result: Record<string, number> = {};
    SECRET_MONEY_CURRENCIES.forEach((currency) => {
        const maxVal = roundCurrencyAmount(Math.max(first[currency] || 0, second[currency] || 0));
        if (maxVal > 0) result[currency] = maxVal;
    });
    return result;
};

export const aggregateMoneyFromClaimedRewards = (claimedRaw: unknown): Record<string, number> => {
    const claimed = sanitizeClaimedMoneyRewards(claimedRaw);
    const totals: Record<string, number> = {};
    Object.values(claimed).forEach((reward) => {
        const next = roundCurrencyAmount((totals[reward.currency] || 0) + reward.amount);
        if (next > 0) totals[reward.currency] = next;
    });
    return totals;
};

export const resolveProfileMoneyCollected = (profile?: {
    moneyCollected?: unknown;
    claimedMoneyRewards?: unknown;
} | null): Record<string, number> => {
    if (!profile) return {};
    return mergeMoneyMapsMax(sanitizeMoneyCollected(profile.moneyCollected), aggregateMoneyFromClaimedRewards(profile.claimedMoneyRewards));
};

export const formatMoneyAmount = (amount: unknown): string => {
    const rounded = normalizeSecretMoneyAmount(amount);
    if (rounded <= 0) return '0';
    if (Math.abs(rounded - Math.round(rounded)) < 0.0001) {
        return Math.round(rounded).toLocaleString('en-US');
    }
    return rounded.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

export const formatMoneyCollectedEntries = (raw: unknown) => {
    const sanitized = sanitizeMoneyCollected(raw);
    const entries: Array<{ currency: string; amount: number; formattedAmount: string; displayText: string }> = [];
    SECRET_MONEY_CURRENCIES.forEach((currency) => {
        const amount = sanitized[currency];
        if (typeof amount === 'number' && amount > 0) {
            const formattedAmount = formatMoneyAmount(amount);
            entries.push({ currency, amount, formattedAmount, displayText: `${formattedAmount} ${currency}` });
        }
    });
    return entries;
};

export const hasCollectedAnyMoney = (raw: unknown): boolean => formatMoneyCollectedEntries(raw).length > 0;

export const claimSecretMoneyReward = (input: {
    gameId?: string;
    config?: Partial<AdventureConfig> | null;
    currentUser?: AuthUserLike | null;
    enteredPlayerModeFrom?: string | null;
    existingFoundBy?: string | null;
    moneyCollected?: Record<string, number>;
    claimedMoneyRewards?: Record<string, ClaimedMoneyReward>;
    publishedGames?: PublishedGame[];
}) => {
    const cleanGameId = typeof input.gameId === 'string' ? input.gameId.trim() : '';
    const currentClaimed = sanitizeClaimedMoneyRewards(input.claimedMoneyRewards);
    const currentMoney = resolveProfileMoneyCollected({
        moneyCollected: input.moneyCollected,
        claimedMoneyRewards: currentClaimed
    });
    const reward = getSecretMoneyReward(input.config);
    if (normalizeMapPinType(input.config?.mapPinType) !== 'secret_money') {
        return { claimed: false, reason: 'not_secret_money' as const, reward: null, moneyCollected: currentMoney, claimedMoneyRewards: currentClaimed };
    }
    if (!cleanGameId) {
        return { claimed: false, reason: 'missing_game_id' as const, reward, moneyCollected: currentMoney, claimedMoneyRewards: currentClaimed };
    }
    if (
        shouldSkipPlayerLogging({
            enteredPlayerModeFrom: input.enteredPlayerModeFrom,
            config: input.config,
            currentUser: input.currentUser,
            publishedGames: input.publishedGames
        })
    ) {
        return { claimed: false, reason: 'skipped_logging' as const, reward, moneyCollected: currentMoney, claimedMoneyRewards: currentClaimed };
    }
    if (!reward) {
        return { claimed: false, reason: 'no_reward' as const, reward: null, moneyCollected: currentMoney, claimedMoneyRewards: currentClaimed };
    }
    if (currentClaimed[cleanGameId]) {
        return {
            claimed: false,
            reason: 'already_claimed' as const,
            reward: currentClaimed[cleanGameId],
            moneyCollected: currentMoney,
            claimedMoneyRewards: currentClaimed
        };
    }
    const existingFinder = typeof input.existingFoundBy === 'string' ? input.existingFoundBy.trim() : '';
    const currentUid = typeof input.currentUser?.uid === 'string' ? input.currentUser.uid.trim() : '';
    if (existingFinder && existingFinder !== currentUid) {
        return { claimed: false, reason: 'already_found_by_other' as const, reward, moneyCollected: currentMoney, claimedMoneyRewards: currentClaimed };
    }
    const nextClaimed = { ...currentClaimed, [cleanGameId]: reward };
    const nextMoney = { ...currentMoney };
    nextMoney[reward.currency] = roundCurrencyAmount((nextMoney[reward.currency] || 0) + reward.amount);
    return { claimed: true, reason: 'claimed' as const, reward, moneyCollected: nextMoney, claimedMoneyRewards: nextClaimed };
};

export const isTreasureGloballyFound = ({
    game,
    leaderboardPlayers = [],
    currentUserHasFinished = false
}: {
    game?: PublishedGame | null;
    leaderboardPlayers?: LeaderboardPlayer[];
    currentUserHasFinished?: boolean;
}): boolean => {
    const normalized = normalizeMapPinType(game?.config?.mapPinType);
    if (!shouldRecordFoundDiscovery(normalized)) return false;
    if (normalized !== 'secret_money') {
        return Boolean(game?.foundBy);
    }
    if (Boolean(game?.foundBy) || Boolean(currentUserHasFinished)) return true;
    if (!Array.isArray(leaderboardPlayers)) return false;
    return leaderboardPlayers.some((player) => {
        if (!player || typeof player !== 'object') return false;
        return isGameCompletedByPlayer({
            game,
            visitedGlobal: player.visitedGlobal,
            solvedGlobal: player.solvedGlobal,
            completedGameIds: player.completedGameIds,
            claimedMoneyRewards: player.claimedMoneyRewards,
            playerUid: player.id || null
        });
    });
};

export const resolveTreasureFoundByUpdate = ({
    pinType,
    skipLogging,
    cloudId,
    currentUserUid,
    isAnonymous,
    serverFoundBy
}: {
    pinType?: string | null;
    skipLogging?: boolean;
    cloudId?: string | null;
    currentUserUid?: string | null;
    isAnonymous?: boolean;
    serverFoundBy?: string | null;
}) => {
    const normalized = normalizeMapPinType(pinType);
    if (!shouldRecordFoundDiscovery(normalized)) {
        return { shouldUpdateLocal: false, shouldPersistToPublishedGame: false, resolvedFoundBy: null as string | null };
    }
    if (skipLogging || !cloudId || !currentUserUid || isAnonymous) {
        return { shouldUpdateLocal: false, shouldPersistToPublishedGame: false, resolvedFoundBy: null as string | null };
    }
    const existing = typeof serverFoundBy === 'string' ? serverFoundBy.trim() : '';
    if (existing) {
        return { shouldUpdateLocal: true, shouldPersistToPublishedGame: false, resolvedFoundBy: existing };
    }
    return { shouldUpdateLocal: true, shouldPersistToPublishedGame: true, resolvedFoundBy: currentUserUid };
};

export const filterVisibleCommunityGames = ({
    games = [],
    user = null,
    tagFilter = null,
    authorFilter = null,
    unlockedSecretMoneyIds = []
}: {
    games?: PublishedGame[];
    user?: AuthUserLike | null;
    tagFilter?: string | null;
    authorFilter?: string | null;
    unlockedSecretMoneyIds?: string[];
}): PublishedGame[] => {
    if (!Array.isArray(games)) return [];
    return games.filter((game) => {
        if (!game || typeof game !== 'object') return false;
        if (!canViewCommunityGame(game, user)) return false;
        if (!shouldShowGameInCommunityList(game, { unlockedSecretMoneyIds, currentUser: user })) return false;
        if (typeof tagFilter === 'string' && tagFilter.trim()) {
            const tags = Array.isArray(game.config?.tags) ? game.config.tags : [];
            if (!tags.some((t) => typeof t === 'string' && t.trim() === tagFilter.trim())) return false;
        }
        if (typeof authorFilter === 'string' && authorFilter.trim()) {
            if (!matchesAuthorFilter(game.author, authorFilter)) return false;
        }
        return true;
    });
};

export const getPlayerProfileGames = ({
    publishedGames = [],
    playerData,
    viewerUser = null,
    playerProgressLookup
}: {
    publishedGames?: PublishedGame[];
    playerData?: LeaderboardPlayer | null;
    viewerUser?: AuthUserLike | null;
    playerProgressLookup?: (gid: string) => { pSimIdx?: number } | null;
}) => {
    const games = Array.isArray(publishedGames) ? publishedGames : [];
    const playerId = typeof playerData?.id === 'string' ? playerData.id.trim() : '';
    const playedGames: Array<{ game: PublishedGame; status: 'completed' | 'in_progress'; progressPct: number }> = [];
    const createdGames: PublishedGame[] = [];

    games.forEach((game) => {
        if (!game || typeof game !== 'object') return;
        if (!canViewCommunityGame(game, viewerUser)) return;
        const ownerId =
            (typeof game.authorId === 'string' && game.authorId.trim()) ||
            (typeof game.config?.authorId === 'string' && game.config.authorId.trim()) ||
            '';
        if (playerId && ownerId === playerId) {
            createdGames.push(game);
        }
        const stats = calculateGameProgressStats({
            game,
            visitedGlobal: playerData?.visitedGlobal,
            solvedGlobal: playerData?.solvedGlobal,
            completedGameIds: playerData?.completedGameIds,
            claimedMoneyRewards: playerData?.claimedMoneyRewards,
            playerProgress: playerProgressLookup && game.id ? playerProgressLookup(game.id) : null,
            playerUid: playerId || null
        });
        if (stats.started) {
            playedGames.push({
                game,
                status: stats.finished ? 'completed' : 'in_progress',
                progressPct: stats.progressPct
            });
        }
    });

    playedGames.sort((a, b) => {
        if (a.status !== b.status) return a.status === 'completed' ? -1 : 1;
        return b.progressPct - a.progressPct;
    });

    return { playedGames, createdGames };
};

