import test from 'node:test';
import assert from 'node:assert/strict';
import {
    applyItemCombinationToInventory,
    collectAvailableRewardItems,
    consumeUsedItemAndComponentsFromInventory,
    evaluateItemDropOnPage,
    formatSpeakerStoryText,
    hasUsedItemForPage
} from './itemUse.ts';

test('collectAvailableRewardItems gathers rewards and combination outputs uniquely', () => {
    const items = collectAvailableRewardItems(
        [
            { id: 'p1', pageType: 'story', rewards: [{ name: 'Key', icon: '🔑' }] },
            { id: 'p2', pageType: 'story', rewards: [{ name: 'Rusty Blade', icon: '🗡️' }] }
        ],
        1,
        [{ itemA: 'Key', itemB: 'Rusty Blade', resultName: 'Master Key', resultIcon: '✨' }]
    );
    assert.equal(items.length, 3);
    assert.equal(items[2].name, 'Master Key');
});

test('applyItemCombinationToInventory merges recipe ingredients and marks them used', () => {
    const res = applyItemCombinationToInventory({
        inventory: [{ name: 'Battery', icon: '🔋' }, { name: 'Flashlight', icon: '🔦' }],
        usedItems: [],
        sourceItemName: 'Battery',
        targetItemName: 'Flashlight',
        combinations: [{ itemA: 'Battery', itemB: 'Flashlight', resultName: 'Working Torch', resultIcon: '💡' }]
    });
    assert.equal(res.combined, true);
    assert.equal(res.inventory.length, 1);
    assert.equal(res.inventory[0].name, 'Working Torch');
    assert.deepEqual(res.usedItems, ['battery', 'flashlight']);
});

test('evaluateItemDropOnPage, consumeUsedItemAndComponentsFromInventory, and hasUsedItemForPage work end-to-end', () => {
    const page = { id: 'door-page', pageType: 'item_use', requiredItemName: 'Master Key' };
    assert.equal(evaluateItemDropOnPage({ page, item: { name: 'Wrong' }, isOverPage: true }).reason, 'wrong_item');
    assert.equal(evaluateItemDropOnPage({ page, item: { name: 'Master Key' }, isOverPage: true }).accepted, true);

    const consumed = consumeUsedItemAndComponentsFromInventory([{ name: 'Master Key' }], 'Master Key', []);
    assert.equal(consumed.inventory.length, 0);
    assert.equal(hasUsedItemForPage({ page, usedItems: ['master key'], solvedItemUsePageIds: ['door-page'], inventory: consumed.inventory }), true);
});

test('formatSpeakerStoryText escapes HTML and injects speaker prefix cleanly', () => {
    const formatted = formatSpeakerStoryText({
        content: '§hero Hello <world>',
        avatars: [{ id: 'hero', name: 'Alex', color: '#0891b2' }],
        showSpeakerName: true
    });
    assert.ok(formatted.html.includes('Alex:'));
    assert.ok(formatted.avatarUrl?.includes('Alex'));
});
