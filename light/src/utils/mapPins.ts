import {
    AdventureConfig,
    normalizeSecretMoneyAmount,
    normalizeSecretMoneyCurrency
} from './gameConfig';
import {
    AuthUserLike,
    DEFAULT_FALLBACK_BG,
    PublishedGame,
    canViewCommunityGame,
    extractGameCoordinates,
    getUserSecretMoneyAccessMode,
    isAdminUser,
    isAuthenticatedUserLike,
    normalizeMapPinTypeHelper,
    resolveSecretMoneyVisibilityForUser
} from './mapPinsHelpers';

export { DEFAULT_FALLBACK_BG, resolveSecretMoneyVisibilityForUser };

export const TREASURE_PIN_TYPES = ['money', 'treasure', 'virtual', 'mystery', 'secret_money'] as const;
export const ADMIN_ONLY_PIN_TYPES = ['mystery', 'money_radar', 'secret_money'] as const;
export const GUEST_VISIBLE_MAP_PIN_TYPES = ['normal', 'virtual'] as const;
export const MAP_PIN_FILTER_CYCLE = ['all', 'normal', 'money', 'treasure', 'virtual', 'mystery', 'money_radar', 'secret_money'] as const;
export const MAP_PIN_FILTER_LABELS: Record<string, string> = {
    all: 'All Pins',
    normal: 'Story',
    money: 'Money',
    treasure: 'Treasure',
    virtual: 'Virtual',
    mystery: 'Mystery',
    money_radar: 'Money Radar',
    secret_money: 'Secret Money'
};

export const normalizeMapPinType = (pinType?: string | null): string => normalizeMapPinTypeHelper(pinType);

export const isPinTypeAllowedForUser = (pinType?: string | null, user?: AuthUserLike | null): boolean => {
    const normalized = normalizeMapPinType(pinType);
    if ((ADMIN_ONLY_PIN_TYPES as readonly string[]).includes(normalized)) return isAdminUser(user);
    return true;
};

export const resolveEditableMapPinType = (pinType?: string | null, user?: AuthUserLike | null): string => {
    const normalized = normalizeMapPinType(pinType);
    return isPinTypeAllowedForUser(normalized, user) ? normalized : 'normal';
};

export const shouldRecordFoundDiscovery = (pinType?: string | null): boolean =>
    (TREASURE_PIN_TYPES as readonly string[]).includes(normalizeMapPinType(pinType));

export const isValidLatLng = (point: unknown): point is { lat: number; lng: number } =>
    Boolean(
        point &&
            typeof point === 'object' &&
            typeof (point as { lat?: unknown }).lat === 'number' &&
            typeof (point as { lng?: unknown }).lng === 'number' &&
            Number.isFinite((point as { lat: number }).lat) &&
            Number.isFinite((point as { lng: number }).lng)
    );

export const calculateDistanceMeters = (lat1: number, lng1: number, lat2: number, lng2: number): number => {
    const R = 6371e3;
    const p1 = (lat1 * Math.PI) / 180;
    const p2 = (lat2 * Math.PI) / 180;
    const dP = ((lat2 - lat1) * Math.PI) / 180;
    const dL = ((lng2 - lng1) * Math.PI) / 180;
    const a = Math.sin(dP / 2) * Math.sin(dP / 2) + Math.cos(p1) * Math.cos(p2) * Math.sin(dL / 2) * Math.sin(dL / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
};

export const shouldShowGameOnCommunityMap = (
    game: PublishedGame,
    {
        completedRadarIds = [],
        unlockedSecretMoneyIds = [],
        currentUser = null
    }: {
        completedRadarIds?: string[];
        unlockedSecretMoneyIds?: string[];
        currentUser?: AuthUserLike | null;
    } = {}
): boolean => {
    if (!canViewCommunityGame(game, currentUser)) return false;
    const pinType = normalizeMapPinType(game.config?.mapPinType);
    if (!isAuthenticatedUserLike(currentUser)) {
        return (GUEST_VISIBLE_MAP_PIN_TYPES as readonly string[]).includes(pinType);
    }
    if (pinType === 'money_radar') return !completedRadarIds.includes(game.id);
    if (pinType === 'secret_money') {
        if (isAdminUser(currentUser)) return true;
        return resolveSecretMoneyVisibilityForUser({ game, user: currentUser, unlockedSecretMoneyIds }).canSee;
    }
    return true;
};

export const shouldShowGameInCommunityList = (
    game: PublishedGame,
    {
        completedRadarIds = [],
        unlockedSecretMoneyIds = [],
        currentUser = null
    }: {
        completedRadarIds?: string[];
        unlockedSecretMoneyIds?: string[];
        currentUser?: AuthUserLike | null;
    } = {}
): boolean => {
    if (!canViewCommunityGame(game, currentUser)) return false;
    if (isAdminUser(currentUser)) return true;
    const pinType = normalizeMapPinType(game.config?.mapPinType);
    if (pinType === 'secret_money') {
        return resolveSecretMoneyVisibilityForUser({ game, user: currentUser, unlockedSecretMoneyIds }).canSee;
    }
    if (pinType === 'money_radar') return !completedRadarIds.includes(game.id);
    return true;
};

export const filterPermittedMapGamesByPinType = (
    games: PublishedGame[],
    pinFilter = 'all',
    currentUser: AuthUserLike | null = null
): PublishedGame[] => {
    if (!Array.isArray(games)) return [];
    const safeFilter = isAdminUser(currentUser) ? pinFilter : isPinTypeAllowedForUser(pinFilter, currentUser) ? pinFilter : 'all';
    if (!safeFilter || safeFilter === 'all') return games;
    return games.filter((g) => normalizeMapPinType(g?.config?.mapPinType) === safeFilter);
};

export const cycleMapPinFilter = (currentFilter = 'all', currentUser: AuthUserLike | null = null): string => {
    const allowedFilters = MAP_PIN_FILTER_CYCLE.filter((type) => type === 'all' || isPinTypeAllowedForUser(type, currentUser));
    const idx = allowedFilters.indexOf(currentFilter as (typeof MAP_PIN_FILTER_CYCLE)[number]);
    return allowedFilters[(idx + 1) % allowedFilters.length] || 'all';
};

export const resolveMapPinFilterView = (
    games: PublishedGame[],
    pinFilter = 'all',
    currentUser: AuthUserLike | null = null
): { activeFilter: string; availableOptions: string[]; filteredGames: PublishedGame[] } => {
    const safeGames = Array.isArray(games) ? games : [];
    const presentTypes = new Set<string>(safeGames.map((g) => normalizeMapPinType(g?.config?.mapPinType)));
    const availableOptions = MAP_PIN_FILTER_CYCLE.filter(
        (type) => type === 'all' || (isPinTypeAllowedForUser(type, currentUser) && presentTypes.has(type))
    );
    const activeFilter = availableOptions.includes(pinFilter as (typeof MAP_PIN_FILTER_CYCLE)[number]) ? pinFilter : 'all';
    const filteredGames = filterPermittedMapGamesByPinType(safeGames, activeFilter, currentUser);
    return { activeFilter, availableOptions, filteredGames };
};

export const applyEditableSecretMoneyConfig = (
    cfg: Partial<AdventureConfig> | null | undefined,
    {
        pinType,
        amount,
        currency,
        user
    }: { pinType?: string | null; amount?: unknown; currency?: unknown; user?: AuthUserLike | null }
) => {
    if (!cfg || typeof cfg !== 'object') return cfg;
    const resolvedType = resolveEditableMapPinType(pinType, user);
    cfg.mapPinType = resolvedType;
    if (resolvedType === 'secret_money') {
        cfg.secretMoneyAmount = normalizeSecretMoneyAmount(amount);
        cfg.secretMoneyCurrency = normalizeSecretMoneyCurrency(currency);
    } else {
        delete cfg.secretMoneyAmount;
        delete cfg.secretMoneyCurrency;
    }
    return cfg;
};

export const isPinMarkedFound = ({
    pinType,
    isGloballyFound,
    hasFinished
}: {
    pinType?: string | null;
    isGloballyFound?: boolean;
    hasFinished?: boolean;
}): boolean => {
    const normalized = normalizeMapPinType(pinType);
    if (normalized === 'normal' || normalized === 'money_radar') return false;
    return Boolean(hasFinished || isGloballyFound);
};

export const escapePinHtmlAttr = (v: unknown): string =>
    String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const FOUND_CHECK_BADGE_HTML =
    '<div class="pin-found-badge absolute -bottom-1 -right-1 bg-white rounded-full w-4 h-4 flex items-center justify-center border border-slate-400 shadow-sm"><i class="fas fa-check text-green-500 text-[10px]"></i></div>';

const renderVirtualTreasureSvg = (isFound: boolean): string => {
    if (isFound) {
        return '<svg data-pin-emblem="virtual-v" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" style="filter: grayscale(100%); opacity: 0.82;"><polygon points="3.5,4.5 8.5,4.5 12,15.5 9.8,20.5" fill="#cbd5e1"/><polygon points="20.5,4.5 15.5,4.5 12,15.5 14.2,20.5" fill="#94a3b8"/><polygon points="9.8,20.5 12,15.5 14.2,20.5 12,22" fill="#e2e8f0"/></svg>';
    }
    return '<svg data-pin-emblem="virtual-v" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" style="filter: drop-shadow(0 1px 3px rgba(15, 23, 42, 0.65));"><polygon points="3.5,4.5 8.6,4.5 12,15.2 9.8,20.2" fill="#38bdf8"/><polygon points="20.5,4.5 15.4,4.5 12,15.2 14.2,20.2" fill="#ffffff"/><polygon points="9.8,20.2 12,15.2 14.2,20.2 12,22" fill="#bae6fd"/><polygon points="6.2,4.5 8.6,4.5 12,15.2 10.6,15.2" fill="#7dd3fc" opacity="0.65"/></svg>';
};

const renderMoneyRadarSvg = (): string =>
    '<svg data-pin-emblem="money-radar" class="money-pulse" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" style="filter: drop-shadow(0 1px 4px rgba(251, 191, 36, 0.6));"><circle cx="12" cy="12" r="9.5" fill="none" stroke="#fbbf24" stroke-width="1.6"/><circle cx="12" cy="12" r="6" fill="none" stroke="#6ee7b7" stroke-width="1" stroke-dasharray="2.5 2"/><polygon points="12,3.2 14.2,11.6 12,10.2 9.8,11.6" fill="#fef08a"/><polygon points="12,20.8 14.2,12.4 12,13.8 9.8,12.4" fill="#d97706"/><circle cx="12" cy="12" r="2.2" fill="#064e3b" stroke="#fbbf24" stroke-width="1.2"/><path d="M12 6.8v10.4M13.6 9.3c0-.8-.7-1.3-1.6-1.3s-1.6.5-1.6 1.2c0 .8.8 1.1 1.6 1.3.9.2 1.7.6 1.7 1.4 0 .8-.7 1.4-1.7 1.4-.9 0-1.7-.5-1.7-1.3" fill="none" stroke="#fef08a" stroke-width="1.25" stroke-linecap="round"/></svg>';

const renderSecretMoneyVaultSvg = (isFound: boolean): string => {
    if (isFound) {
        return '<svg data-pin-emblem="secret-money" viewBox="0 0 24 24" width="21" height="21" aria-hidden="true" style="filter: grayscale(100%); opacity: 0.85;"><rect x="4" y="4.5" width="16" height="15" rx="2.5" fill="#1e293b" stroke="#cbd5e1" stroke-width="1.6"/><rect x="6.5" y="7" width="11" height="10" rx="1.2" fill="#0f172a" stroke="#94a3b8" stroke-width="1"/><circle cx="12" cy="12" r="3" fill="#334155" stroke="#cbd5e1" stroke-width="1.3"/><text x="12" y="13.7" text-anchor="middle" font-size="5.2" font-weight="900" fill="#e2e8f0">$</text></svg>';
    }
    return '<svg data-pin-emblem="secret-money" class="money-pulse" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" style="filter: drop-shadow(0 0 4px rgba(251, 191, 36, 0.7));"><rect x="3.5" y="4" width="17" height="15.5" rx="2.8" fill="#0f172a" stroke="#fbbf24" stroke-width="1.8"/><rect x="6.2" y="6.7" width="11.6" height="10.1" rx="1.2" fill="#111827" stroke="#f59e0b" stroke-width="1"/><rect x="3" y="7.5" width="1.8" height="2.4" rx="0.5" fill="#fbbf24"/><rect x="3" y="13.6" width="1.8" height="2.4" rx="0.5" fill="#fbbf24"/><circle cx="12" cy="11.8" r="3.4" fill="#0f172a" stroke="#fbbf24" stroke-width="1.4"/><text x="12" y="13.6" text-anchor="middle" font-size="5.8" font-weight="900" fill="#fef08a">$</text><rect x="6.5" y="19.5" width="2.4" height="1.5" rx="0.4" fill="#d97706"/><rect x="15.1" y="19.5" width="2.4" height="1.5" rx="0.4" fill="#d97706"/></svg>';
};

export const buildMapPinPresentation = ({
    pinType,
    bgUrl,
    isGloballyFound,
    hasFinished
}: {
    pinType?: string | null;
    bgUrl?: string | null;
    isGloballyFound?: boolean;
    hasFinished?: boolean;
}) => {
    const normalized = normalizeMapPinType(pinType);
    const isFound = isPinMarkedFound({
        pinType: normalized,
        isGloballyFound: Boolean(isGloballyFound),
        hasFinished: Boolean(hasFinished)
    });
    const safeBgUrl = escapePinHtmlAttr(bgUrl || DEFAULT_FALLBACK_BG);
    if (normalized === 'money') {
        return isFound
            ? { pinType: normalized, isFound: true, bgColor: '#64748b', iconHtml: `<div style="font-size:18px; filter: grayscale(100%);">💰</div>${FOUND_CHECK_BADGE_HTML}` }
            : { pinType: normalized, isFound: false, bgColor: '#22c55e', iconHtml: '<div style="font-size:20px;" class="money-pulse">💰</div>' };
    }
    if (normalized === 'treasure') {
        return isFound
            ? { pinType: normalized, isFound: true, bgColor: '#64748b', iconHtml: `<div style="font-size:18px; filter: grayscale(100%);">💍</div>${FOUND_CHECK_BADGE_HTML}` }
            : { pinType: normalized, isFound: false, bgColor: '#22c55e', iconHtml: '<div style="font-size:20px;" class="money-pulse">💍</div>' };
    }
    if (normalized === 'mystery') {
        return isFound
            ? { pinType: normalized, isFound: true, bgColor: '#64748b', iconHtml: `<div data-pin-emblem="mystery-q" style="font-size:19px; font-weight:900; color:#cbd5e1; line-height:1; opacity:0.85;">?</div>${FOUND_CHECK_BADGE_HTML}` }
            : { pinType: normalized, isFound: false, bgColor: '#22c55e', iconHtml: '<div data-pin-emblem="mystery-q" style="font-size:22px; font-weight:900; color:#ffffff; line-height:1; text-shadow:0 1px 3px rgba(15,23,42,0.65);" class="money-pulse">?</div>' };
    }
    if (normalized === 'money_radar') {
        return { pinType: normalized, isFound: false, bgColor: '#047857', iconHtml: renderMoneyRadarSvg() };
    }
    if (normalized === 'secret_money') {
        return isFound
            ? { pinType: normalized, isFound: true, bgColor: '#64748b', iconHtml: `${renderSecretMoneyVaultSvg(true)}${FOUND_CHECK_BADGE_HTML}` }
            : { pinType: normalized, isFound: false, bgColor: '#0f172a', iconHtml: renderSecretMoneyVaultSvg(false) };
    }
    if (normalized === 'virtual') {
        return isFound
            ? { pinType: normalized, isFound: true, bgColor: '#64748b', iconHtml: `${renderVirtualTreasureSvg(true)}${FOUND_CHECK_BADGE_HTML}` }
            : { pinType: normalized, isFound: false, bgColor: '#2563eb', iconHtml: renderVirtualTreasureSvg(false) };
    }
    const baseImg = `<img src="${safeBgUrl}" onerror="this.src='${DEFAULT_FALLBACK_BG}'; this.style.padding='4px'; this.style.backgroundColor='#f8fafc'; this.style.objectFit='contain';" style="width: 100%; height: 100%; object-fit: cover; opacity: 0.92; border-radius: 50%;">`;
    return { pinType: 'normal', isFound: false, bgColor: '#7c3aed', iconHtml: baseImg };
};

export const activateMoneyRadar = ({
    radarGameId,
    games,
    playerCoords = null,
    radarCoords = null,
    completedRadarIds = [],
    unlockedSecretMoneyIds = [],
    currentUser = null,
    hasFinishedGame,
    maxUnlockCount = 2
}: {
    radarGameId: string;
    games: PublishedGame[];
    playerCoords?: { lat: number; lng: number } | null;
    radarCoords?: { lat: number; lng: number } | null;
    completedRadarIds?: string[];
    unlockedSecretMoneyIds?: string[];
    currentUser?: AuthUserLike | null;
    hasFinishedGame?: (g: PublishedGame) => boolean;
    maxUnlockCount?: number;
}) => {
    const nextCompleted = Array.from(new Set(completedRadarIds));
    const nextUnlocked = Array.from(new Set(unlockedSecretMoneyIds));
    if (!radarGameId || nextCompleted.includes(radarGameId)) {
        return {
            alreadyCompleted: true,
            completedRadarIds: nextCompleted,
            unlockedSecretMoneyIds: nextUnlocked,
            newlyUnlockedGames: [] as Array<{ id: string; title: string; distanceMeters: number | null }>
        };
    }
    const radarGame = games.find((g) => g && g.id === radarGameId) || null;
    const referenceCoords = isValidLatLng(playerCoords)
        ? playerCoords
        : isValidLatLng(radarCoords)
            ? radarCoords
            : extractGameCoordinates(radarGame);
    const candidates = games
        .filter((game) => {
            if (!game || !game.id || game.id === radarGameId) return false;
            if (normalizeMapPinType(game.config?.mapPinType) !== 'secret_money') return false;
            if (!canViewCommunityGame(game, currentUser)) return false;
            const accessMode = currentUser && !currentUser.isAnonymous && currentUser.uid ? getUserSecretMoneyAccessMode(game, currentUser.uid) : 'default';
            if (accessMode === 'block' || accessMode === 'allow') return false;
            if (game.foundBy) return false;
            if (hasFinishedGame && hasFinishedGame(game)) return false;
            if (nextUnlocked.includes(game.id)) return false;
            return extractGameCoordinates(game) !== null;
        })
        .map((game) => {
            const coords = extractGameCoordinates(game)!;
            const distMeters = referenceCoords
                ? calculateDistanceMeters(referenceCoords.lat, referenceCoords.lng, coords.lat, coords.lng)
                : Number.POSITIVE_INFINITY;
            return { game, distMeters };
        })
        .sort((a, b) => {
            if (a.distMeters !== b.distMeters) return a.distMeters - b.distMeters;
            return a.game.id.localeCompare(b.game.id);
        });
    const selected = candidates.slice(0, Math.max(0, maxUnlockCount));
    const newlyUnlockedGames = selected.map(({ game, distMeters }) => ({
        id: game.id,
        title: (typeof game.title === 'string' && game.title.trim()) || 'Secret Money Stash',
        distanceMeters: Number.isFinite(distMeters) ? Math.round(distMeters) : null
    }));
    nextCompleted.push(radarGameId);
    selected.forEach(({ game }) => {
        if (!nextUnlocked.includes(game.id)) nextUnlocked.push(game.id);
    });
    return { alreadyCompleted: false, completedRadarIds: nextCompleted, unlockedSecretMoneyIds: nextUnlocked, newlyUnlockedGames };
};
