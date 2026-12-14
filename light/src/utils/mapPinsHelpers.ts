import {
    AuthUserLike,
    DEFAULT_FALLBACK_BG,
    PublishedGame,
    canViewCommunityGame,
    extractGameCoordinates,
    getUserSecretMoneyAccessMode,
    isAdminUser,
    isAuthenticatedNonAnonymous,
    resolveSecretMoneyVisibilityForUser
} from './gameConfig';

export {
    DEFAULT_FALLBACK_BG,
    canViewCommunityGame,
    extractGameCoordinates,
    getUserSecretMoneyAccessMode,
    isAdminUser,
    resolveSecretMoneyVisibilityForUser
};
export type { AuthUserLike, PublishedGame };

export const isAuthenticatedUserLike = (user: AuthUserLike | null | undefined): boolean => isAuthenticatedNonAnonymous(user);

export const normalizeMapPinTypeHelper = (pinType?: string | null): string =>
    pinType === 'money' ||
    pinType === 'treasure' ||
    pinType === 'virtual' ||
    pinType === 'mystery' ||
    pinType === 'money_radar' ||
    pinType === 'secret_money'
        ? pinType
        : 'normal';
