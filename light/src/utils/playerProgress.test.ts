import test from 'node:test';
import assert from 'node:assert/strict';
import {
    calculateGameProgressStats,
    claimSecretMoneyReward,
    filterVisibleLeaderboardPlayers,
    formatMoneyAmount,
    formatMoneyCollectedEntries,
    getGameCardPlayers,
    getLevelData
} from './playerProgress.ts';
import { DEFAULT_ADMIN_EMAIL } from './gameConfig.ts';

test('getLevelData computes level and needed points accurately', () => {
    const lvl0 = getLevelData(15);
    assert.equal(lvl0.current.name, 'Novice Adventurer');
    assert.equal(lvl0.next?.name, 'Explorer');
    assert.equal(lvl0.pointsNeeded, 15);
    assert.equal(lvl0.progress, 50);

    const maxLvl = getLevelData(12000);
    assert.equal(maxLvl.current.name, 'Immortal');
    assert.equal(maxLvl.next, null);
    assert.equal(maxLvl.progress, 100);
});

test('calculateGameProgressStats and getGameCardPlayers classify finishers accurately', () => {
    const game = {
        id: 'g-1',
        authorId: 'author-1',
        config: {
            appTitle: 'Test',
            globalBg: '',
            liveMap: false,
            isPrivate: false,
            showSpeakerName: true,
            mapPinType: 'secret_money',
            tags: [],
            avatars: [],
            itemCombinations: [],
            storyPages: [
                { id: 'p1', pageType: 'story' },
                { id: 'p2', pageType: 'story' }
            ]
        }
    };

    const stats = calculateGameProgressStats({ game, visitedGlobal: ['p1', 'p2'] });
    assert.equal(stats.finished, true);
    assert.equal(stats.progressPct, 100);

    const visiblePlayers = filterVisibleLeaderboardPlayers({
        leaderboardPlayers: [
            { id: 'p-1', name: 'Alice', visitedGlobal: ['p1', 'p2'] },
            { id: 'admin-1', name: 'Kalandmotor', email: DEFAULT_ADMIN_EMAIL, isAdmin: true, visitedGlobal: ['p1', 'p2'] }
        ],
        publishedGames: [game],
        user: { uid: 'viewer', email: 'v@test.com', isAnonymous: false }
    });
    assert.equal(visiblePlayers.length, 1);
    assert.equal(visiblePlayers[0].name, 'Alice');

    const cardPlayers = getGameCardPlayers({
        game,
        leaderboardPlayers: visiblePlayers,
        publishedGames: [game],
        user: { uid: 'viewer', email: 'v@test.com', isAnonymous: false }
    });
    assert.equal(cardPlayers.completed.length, 1);
    assert.equal(cardPlayers.completed[0].name, 'Alice');
});

test('claimSecretMoneyReward and money formatters aggregate rewards cleanly', () => {
    const config = {
        cloudId: 'sm-1',
        authorId: 'creator-1',
        mapPinType: 'secret_money',
        secretMoneyAmount: 25,
        secretMoneyCurrency: 'EUR'
    };
    const claim = claimSecretMoneyReward({
        gameId: 'sm-1',
        config,
        currentUser: { uid: 'u-1', email: 'u1@test.com', isAnonymous: false },
        enteredPlayerModeFrom: 'community',
        moneyCollected: { EUR: 10 },
        claimedMoneyRewards: {}
    });
    assert.equal(claim.claimed, true);
    assert.equal(claim.moneyCollected.EUR, 35);

    const secondAttempt = claimSecretMoneyReward({
        gameId: 'sm-1',
        config,
        currentUser: { uid: 'u-1', email: 'u1@test.com', isAnonymous: false },
        enteredPlayerModeFrom: 'community',
        moneyCollected: claim.moneyCollected,
        claimedMoneyRewards: claim.claimedMoneyRewards
    });
    assert.equal(secondAttempt.claimed, false);
    assert.equal(secondAttempt.reason, 'already_claimed');

    assert.equal(formatMoneyAmount(1500), '1,500');
    assert.equal(formatMoneyCollectedEntries(claim.moneyCollected)[0].displayText, '35 EUR');
});
