import test from 'node:test';
import assert from 'node:assert/strict';
import {
    activateMoneyRadar,
    buildMapPinPresentation,
    cycleMapPinFilter,
    filterPermittedMapGamesByPinType,
    isPinMarkedFound,
    isPinTypeAllowedForUser,
    normalizeMapPinType,
    shouldShowGameOnCommunityMap
} from './mapPins.ts';
import { DEFAULT_ADMIN_EMAIL } from './gameConfig.ts';

test('pin normalization, admin pin checks, and cycling enforce guest/admin permissions', () => {
    const admin = { uid: 'a1', email: DEFAULT_ADMIN_EMAIL, isAnonymous: false };
    const player = { uid: 'u1', email: 'player@test.com', isAnonymous: false };

    assert.equal(normalizeMapPinType('unknown'), 'normal');
    assert.equal(normalizeMapPinType('secret_money'), 'secret_money');
    assert.equal(isPinTypeAllowedForUser('secret_money', player), false);
    assert.equal(isPinTypeAllowedForUser('secret_money', admin), true);

    assert.equal(cycleMapPinFilter('virtual', player), 'all');
    assert.equal(cycleMapPinFilter('virtual', admin), 'mystery');

    const games = [
        { id: 'g1', config: { mapPinType: 'normal', appTitle: 'A', globalBg: '', liveMap: false, isPrivate: false, showSpeakerName: true, tags: [], avatars: [], itemCombinations: [], storyPages: [] } },
        { id: 'g2', config: { mapPinType: 'secret_money', appTitle: 'B', globalBg: '', liveMap: false, isPrivate: false, showSpeakerName: true, tags: [], avatars: [], itemCombinations: [], storyPages: [] } }
    ];
    assert.equal(filterPermittedMapGamesByPinType(games, 'secret_money', player).length, 2);
    assert.equal(filterPermittedMapGamesByPinType(games, 'secret_money', admin).length, 1);
});

test('community map visibility and found state rules match pin types', () => {
    const guest = null;
    const player = { uid: 'u1', email: 'p@test.com', isAnonymous: false };
    const gNormal = { id: 'g1', config: { mapPinType: 'normal', appTitle: '', globalBg: '', liveMap: false, isPrivate: false, showSpeakerName: true, tags: [], avatars: [], itemCombinations: [], storyPages: [] } };
    const gMoney = { id: 'g2', config: { mapPinType: 'money', appTitle: '', globalBg: '', liveMap: false, isPrivate: false, showSpeakerName: true, tags: [], avatars: [], itemCombinations: [], storyPages: [] } };
    const gRadar = { id: 'r1', config: { mapPinType: 'money_radar', appTitle: '', globalBg: '', liveMap: false, isPrivate: false, showSpeakerName: true, tags: [], avatars: [], itemCombinations: [], storyPages: [] } };

    assert.equal(shouldShowGameOnCommunityMap(gNormal, { currentUser: guest }), true);
    assert.equal(shouldShowGameOnCommunityMap(gMoney, { currentUser: guest }), false);
    assert.equal(shouldShowGameOnCommunityMap(gRadar, { completedRadarIds: ['r1'], currentUser: player }), false);
    assert.equal(isPinMarkedFound({ pinType: 'normal', isGloballyFound: true, hasFinished: true }), false);
    assert.equal(isPinMarkedFound({ pinType: 'money', isGloballyFound: true, hasFinished: false }), true);

    const pinPres = buildMapPinPresentation({ pinType: 'secret_money', isGloballyFound: true });
    assert.equal(pinPres.isFound, true);
    assert.ok(pinPres.iconHtml.includes('pin-found-badge'));
});

test('activateMoneyRadar unlocks up to N nearest eligible secret money stashes', () => {
    const player = { uid: 'u1', email: 'p@test.com', isAnonymous: false };
    const baseCfg = { appTitle: '', globalBg: '', liveMap: false, isPrivate: false, showSpeakerName: true, tags: [], avatars: [], itemCombinations: [], storyPages: [] };
    const res = activateMoneyRadar({
        radarGameId: 'radar-1',
        playerCoords: { lat: 47.5, lng: 19.05 },
        games: [
            { id: 'radar-1', mapLat: 47.5, mapLng: 19.05, config: { ...baseCfg, mapPinType: 'money_radar' } },
            { id: 'sm-far', title: 'Far', mapLat: 48.0, mapLng: 20.0, config: { ...baseCfg, mapPinType: 'secret_money' } },
            { id: 'sm-near', title: 'Near', mapLat: 47.501, mapLng: 19.051, config: { ...baseCfg, mapPinType: 'secret_money' } },
            { id: 'sm-found', title: 'Found', mapLat: 47.5005, mapLng: 19.0505, foundBy: 'someone', config: { ...baseCfg, mapPinType: 'secret_money' } }
        ],
        currentUser: player,
        maxUnlockCount: 1
    });

    assert.equal(res.alreadyCompleted, false);
    assert.deepEqual(res.completedRadarIds, ['radar-1']);
    assert.deepEqual(res.unlockedSecretMoneyIds, ['sm-near']);
    assert.equal(res.newlyUnlockedGames[0].title, 'Near');
});
