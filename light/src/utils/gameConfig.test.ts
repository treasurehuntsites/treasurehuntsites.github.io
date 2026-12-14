import test from 'node:test';
import assert from 'node:assert/strict';
import {
    canLoadConfigInStudio,
    canManagePublishedGame,
    cloneStoryPage,
    DEFAULT_ADMIN_EMAIL,
    parseImportedGameJson,
    prepareDuplicatedGameConfig,
    regenerateConfigIdsHelper,
    resolveAdminStealthOnAuth,
    resolveAuthorizedStudioConfig,
    resolveSecretMoneyVisibilityForUser,
    sanitizeAdminPlayerNote,
    sanitizeExportFilename,
    setUserSecretMoneyAccess,
    shouldSkipPlayerLogging
} from './gameConfig.ts';

test('regenerateConfigIdsHelper remaps page IDs and choice targets consistently', () => {
    let seq = 0;
    const factory = () => `id-${++seq}`;
    const result = regenerateConfigIdsHelper(
        {
            appTitle: 'Mystery',
            storyPages: [
                { id: 'old-1', pageType: 'choice', choices: [{ text: 'Go', targetId: 'old-2' }], nextPageId: 'old-2' },
                { id: 'old-2', pageType: 'story', prevPageId: 'old-1' }
            ]
        },
        factory
    );
    assert.ok(result);
    assert.equal(result.storyPages[0].id, 'id-1');
    assert.equal(result.storyPages[1].id, 'id-2');
    assert.equal(result.storyPages[0].nextPageId, 'id-2');
    assert.equal(result.storyPages[0].choices?.[0]?.targetId, 'id-2');
    assert.equal(result.storyPages[1].prevPageId, 'id-1');
});

test('parseImportedGameJson and prepareDuplicatedGameConfig strip cloud ownership fields', () => {
    const parsed = parseImportedGameJson(
        JSON.stringify({
            title: 'Fallback Title',
            cloudId: 'cloud-123',
            authorId: 'user-1',
            storyPages: [{ id: 'p1', pageType: 'story' }]
        })
    );
    assert.ok(parsed);
    assert.equal(parsed.appTitle, 'Fallback Title');
    assert.equal(parsed.cloudId, undefined);
    assert.equal(parsed.authorId, undefined);

    const dup = prepareDuplicatedGameConfig({ title: 'Hunt', isPrivate: true, config: { storyPages: [{ id: 'p1', pageType: 'story' }] } });
    assert.ok(dup);
    assert.equal(dup.appTitle, 'Hunt (Copy)');
    assert.equal(dup.isPrivate, true);
    assert.equal(dup.cloudId, undefined);
});

test('cloneStoryPage and sanitizeExportFilename preserve safe structure', () => {
    const cloned = cloneStoryPage({ id: 'p1', pageType: 'story', nextPageId: 'p1', rewards: [{ name: 'Key' }] }, () => 'new-p1');
    assert.equal(cloned?.id, 'new-p1');
    assert.equal(cloned?.nextPageId, 'new-p1');
    assert.equal(sanitizeExportFilename('City / Quest: #1?'), 'City _ Quest_ #1_.json');
});

test('permissions & studio config authorization obey ownership and admin rules', () => {
    const admin = { uid: 'admin-1', email: DEFAULT_ADMIN_EMAIL, isAnonymous: false };
    const author = { uid: 'u-1', email: 'a@test.com', isAnonymous: false };
    const stranger = { uid: 'u-2', email: 'b@test.com', isAnonymous: false };
    const game = { id: 'g1', authorId: 'u-1', config: { cloudId: 'g1', authorId: 'u-1', appTitle: 'G1', globalBg: '', liveMap: false, isPrivate: false, showSpeakerName: true, tags: [], avatars: [], itemCombinations: [], storyPages: [] } };

    assert.equal(canManagePublishedGame(game, admin), true);
    assert.equal(canManagePublishedGame(game, author), true);
    assert.equal(canManagePublishedGame(game, stranger), false);
    assert.equal(canLoadConfigInStudio(game.config, stranger, [game]), false);

    const authRes = resolveAuthorizedStudioConfig({
        candidateConfig: game.config,
        currentUser: stranger,
        publishedGames: [game]
    });
    assert.equal(authRes.wasReset, true);
    assert.equal(authRes.config.cloudId, undefined);

    assert.equal(shouldSkipPlayerLogging({ enteredPlayerModeFrom: 'studio', config: game.config, currentUser: stranger }), true);
    assert.equal(shouldSkipPlayerLogging({ enteredPlayerModeFrom: 'community', config: game.config, currentUser: author, publishedGames: [game] }), true);
    assert.equal(shouldSkipPlayerLogging({ enteredPlayerModeFrom: 'community', config: game.config, currentUser: stranger, publishedGames: [game] }), false);
});

test('secret money access overrides and admin stealth toggle behave deterministically', () => {
    const lists = setUserSecretMoneyAccess({ allowedUids: [], blockedUids: [] }, 'u-1', 'allow');
    assert.deepEqual(lists, { allowedUids: ['u-1'], blockedUids: [] });
    const vis = resolveSecretMoneyVisibilityForUser({
        game: { id: 'sm1', secretMoneyAllowedUids: lists.allowedUids, secretMoneyBlockedUids: lists.blockedUids },
        user: { uid: 'u-1', isAnonymous: false },
        unlockedSecretMoneyIds: []
    });
    assert.equal(vis.canSee, true);

    const blocked = setUserSecretMoneyAccess(lists, 'u-1', 'block');
    const visBlocked = resolveSecretMoneyVisibilityForUser({
        game: { id: 'sm1', secretMoneyAllowedUids: blocked.allowedUids, secretMoneyBlockedUids: blocked.blockedUids },
        user: { uid: 'u-1', isAnonymous: false },
        unlockedSecretMoneyIds: ['sm1']
    });
    assert.equal(visBlocked.canSee, false);

    const stealthInit = resolveAdminStealthOnAuth({ user: { uid: 'admin', email: DEFAULT_ADMIN_EMAIL, isAnonymous: false }, initializedForUid: null });
    assert.equal(stealthInit.adminStealthMode, true);
    assert.equal(stealthInit.buttonVisible, true);
    assert.equal(sanitizeAdminPlayerNote('  Hello\r\n\r\n\r\nWorld  '), 'Hello\n\nWorld');
});
