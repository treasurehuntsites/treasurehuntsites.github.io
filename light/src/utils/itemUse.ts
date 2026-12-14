import { CharacterAvatar, ItemCombinationRule, RewardItem, StoryPage } from './gameConfig';

export const LONG_PRESS_HOLD_MS = 350;
export const LONG_PRESS_MOVE_TOLERANCE_PX = 10;

export const normalizeItemName = (name?: string | null): string =>
    typeof name === 'string' ? name.trim().toLowerCase() : '';

export const isPointInsideRect = (
    clientX: number,
    clientY: number,
    rect: { left: number; right: number; top: number; bottom: number } | null | undefined
): boolean => {
    if (!rect || !Number.isFinite(clientX) || !Number.isFinite(clientY)) return false;
    return clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom;
};

export const collectAvailableRewardItems = (
    storyPages?: StoryPage[],
    maxPageIndex?: number,
    itemCombinations?: ItemCombinationRule[]
): RewardItem[] => {
    const byKey = new Map<string, RewardItem>();
    if (Array.isArray(storyPages) && storyPages.length > 0) {
        const limit =
            typeof maxPageIndex === 'number' && Number.isFinite(maxPageIndex)
                ? Math.min(storyPages.length - 1, Math.max(-1, Math.floor(maxPageIndex)))
                : storyPages.length - 1;
        for (let i = 0; i <= limit; i++) {
            const pg = storyPages[i];
            if (!pg || !Array.isArray(pg.rewards)) continue;
            for (const r of pg.rewards) {
                const trimmedName = typeof r?.name === 'string' ? r.name.trim() : '';
                if (!trimmedName) continue;
                const key = normalizeItemName(trimmedName);
                const existing = byKey.get(key);
                const icon = typeof r?.icon === 'string' ? r.icon.trim() : '';
                const url = typeof r?.url === 'string' ? r.url.trim() : '';
                if (!existing) byKey.set(key, { name: trimmedName, icon, url });
                else {
                    if (!existing.url && url) existing.url = url;
                    if (!existing.icon && icon) existing.icon = icon;
                }
            }
        }
    }
    if (Array.isArray(itemCombinations)) {
        for (const rule of itemCombinations) {
            const trimmedResult = typeof rule?.resultName === 'string' ? rule.resultName.trim() : '';
            if (!trimmedResult) continue;
            const key = normalizeItemName(trimmedResult);
            const existing = byKey.get(key);
            const icon = (typeof rule?.resultIcon === 'string' ? rule.resultIcon.trim() : '') || '✨';
            const url = typeof rule?.resultUrl === 'string' ? rule.resultUrl.trim() : '';
            if (!existing) byKey.set(key, { name: trimmedResult, icon, url });
            else {
                if (!existing.url && url) existing.url = url;
                if (!existing.icon && icon) existing.icon = icon;
            }
        }
    }
    return Array.from(byKey.values());
};

export const evaluateItemDropOnPage = ({
    page,
    item,
    isOverPage
}: {
    page?: StoryPage | null;
    item?: RewardItem | null;
    isOverPage: boolean;
}) => {
    if (!isOverPage) return { accepted: false, reason: 'outside_page' as const };
    if (!page || page.pageType !== 'item_use') return { accepted: false, reason: 'wrong_page_type' as const };
    const required = normalizeItemName(page.requiredItemName);
    if (!required) return { accepted: false, reason: 'missing_requirement' as const };
    const dropped = normalizeItemName(item?.name);
    if (!dropped || dropped !== required) return { accepted: false, reason: 'wrong_item' as const };
    return { accepted: true, reason: 'accepted' as const };
};

export const isValidItemCombinationRule = (rule?: Partial<ItemCombinationRule> | null): boolean => {
    if (!rule) return false;
    const a = normalizeItemName(rule.itemA);
    const b = normalizeItemName(rule.itemB);
    const res = normalizeItemName(rule.resultName);
    return Boolean(a && b && res && a !== b);
};

export const isItemCombinable = (itemName?: string | null, combinations?: ItemCombinationRule[]): boolean => {
    const norm = normalizeItemName(itemName);
    if (!norm || !Array.isArray(combinations)) return false;
    return combinations.some(
        (rule) =>
            isValidItemCombinationRule(rule) &&
            (normalizeItemName(rule.itemA) === norm || normalizeItemName(rule.itemB) === norm)
    );
};

export const canGrabInventoryItem = ({
    page,
    item,
    combinations
}: {
    page?: StoryPage | null;
    item?: RewardItem | null;
    combinations?: ItemCombinationRule[];
}): boolean => {
    const itemName = normalizeItemName(item?.name);
    if (!itemName) return false;
    if (isItemCombinable(item?.name, combinations)) return true;
    return page?.pageType === 'item_use';
};

export const hasUsedItemForPage = ({
    page,
    usedItems = [],
    solvedItemUsePageIds = [],
    inventory = []
}: {
    page?: StoryPage | null;
    usedItems?: string[];
    solvedItemUsePageIds?: string[];
    inventory?: RewardItem[];
} = {}): boolean => {
    if (!page || page.pageType !== 'item_use') return false;
    const pageId = typeof page.id === 'string' ? page.id.trim() : '';
    if (pageId && Array.isArray(solvedItemUsePageIds) && solvedItemUsePageIds.includes(pageId)) return true;
    const requiredNorm = normalizeItemName(page.requiredItemName);
    if (!requiredNorm) return false;
    const stillInInventory = Array.isArray(inventory)
        ? inventory.some((item) => normalizeItemName(item?.name) === requiredNorm)
        : false;
    if (stillInInventory) return false;
    return Array.isArray(usedItems) ? usedItems.some((u) => normalizeItemName(u) === requiredNorm) : false;
};

export const renameRequiredItemInPages = (storyPages: StoryPage[] | undefined, oldName: string, newName: string): number => {
    if (!Array.isArray(storyPages)) return 0;
    const normalizedOld = normalizeItemName(oldName);
    if (!normalizedOld) return 0;
    const nextValue = typeof newName === 'string' ? newName.trim() : '';
    let updated = 0;
    storyPages.forEach((pg) => {
        if (pg && normalizeItemName(pg.requiredItemName) === normalizedOld) {
            pg.requiredItemName = nextValue;
            updated++;
        }
    });
    return updated;
};

export const removeItemFromInventory = (inventory: RewardItem[] | undefined, itemName: string): RewardItem[] => {
    if (!Array.isArray(inventory)) return [];
    const target = normalizeItemName(itemName);
    if (!target) return [...inventory];
    return inventory.filter((entry) => normalizeItemName(entry?.name) !== target);
};

export const findMatchingCombinationRule = (
    itemNameA?: string | null,
    itemNameB?: string | null,
    combinations?: ItemCombinationRule[]
): ItemCombinationRule | null => {
    const normA = normalizeItemName(itemNameA);
    const normB = normalizeItemName(itemNameB);
    if (!normA || !normB || normA === normB || !Array.isArray(combinations)) return null;
    for (const rule of combinations) {
        if (!isValidItemCombinationRule(rule)) continue;
        const ruleA = normalizeItemName(rule.itemA);
        const ruleB = normalizeItemName(rule.itemB);
        if ((ruleA === normA && ruleB === normB) || (ruleA === normB && ruleB === normA)) {
            return rule;
        }
    }
    return null;
};

export const applyItemCombinationToInventory = ({
    inventory,
    usedItems,
    sourceItemName,
    targetItemName,
    combinations
}: {
    inventory?: RewardItem[];
    usedItems?: string[];
    sourceItemName?: string | null;
    targetItemName?: string | null;
    combinations?: ItemCombinationRule[];
}) => {
    const currentInv = Array.isArray(inventory) ? [...inventory] : [];
    const currentUsed = Array.isArray(usedItems) ? [...usedItems] : [];
    const rule = findMatchingCombinationRule(sourceItemName, targetItemName, combinations);
    if (!rule) {
        return { combined: false, rule: null, inventory: currentInv, usedItems: currentUsed, createdItem: null };
    }
    const srcNorm = normalizeItemName(sourceItemName);
    const tgtNorm = normalizeItemName(targetItemName);
    const hasSource = currentInv.some((entry) => normalizeItemName(entry?.name) === srcNorm);
    const hasTarget = currentInv.some((entry) => normalizeItemName(entry?.name) === tgtNorm);
    if (!hasSource || !hasTarget) {
        return { combined: false, rule: null, inventory: currentInv, usedItems: currentUsed, createdItem: null };
    }
    let nextInventory = removeItemFromInventory(currentInv, sourceItemName || '');
    nextInventory = removeItemFromInventory(nextInventory, targetItemName || '');
    const resultName = rule.resultName.trim();
    const resultNorm = normalizeItemName(resultName);
    const nextUsed = currentUsed.filter((u) => normalizeItemName(u) !== resultNorm);
    if (srcNorm && !nextUsed.some((u) => normalizeItemName(u) === srcNorm)) nextUsed.push(srcNorm);
    if (tgtNorm && !nextUsed.some((u) => normalizeItemName(u) === tgtNorm)) nextUsed.push(tgtNorm);
    const createdItem: RewardItem = {
        name: resultName,
        icon: (typeof rule.resultIcon === 'string' ? rule.resultIcon.trim() : '') || '✨',
        url: typeof rule.resultUrl === 'string' ? rule.resultUrl.trim() : '',
        seen: true
    };
    if (!nextInventory.some((entry) => normalizeItemName(entry?.name) === resultNorm)) {
        nextInventory.push(createdItem);
    }
    return { combined: true, rule, inventory: nextInventory, usedItems: nextUsed, createdItem };
};

export const renameItemInCombinations = (
    combinations: ItemCombinationRule[] | undefined,
    oldName: string,
    newName: string,
    options?: { includeResult?: boolean }
): number => {
    if (!Array.isArray(combinations)) return 0;
    const normalizedOld = normalizeItemName(oldName);
    if (!normalizedOld) return 0;
    const nextValue = typeof newName === 'string' ? newName.trim() : '';
    const includeResult = Boolean(options?.includeResult);
    let updated = 0;
    for (const rule of combinations) {
        if (!rule) continue;
        let changed = false;
        if (normalizeItemName(rule.itemA) === normalizedOld) {
            rule.itemA = nextValue;
            changed = true;
        }
        if (normalizeItemName(rule.itemB) === normalizedOld) {
            rule.itemB = nextValue;
            changed = true;
        }
        if (includeResult && normalizeItemName(rule.resultName) === normalizedOld) {
            rule.resultName = nextValue;
            changed = true;
        }
        if (changed) updated++;
    }
    return updated;
};

export const consumeUsedItemAndComponentsFromInventory = (
    inventory: RewardItem[] | undefined,
    usedItemName: string,
    combinations?: ItemCombinationRule[],
    visited = new Set<string>()
): { inventory: RewardItem[]; consumedNames: string[] } => {
    const currentInv = Array.isArray(inventory) ? [...inventory] : [];
    const targetNorm = normalizeItemName(usedItemName);
    if (!targetNorm || visited.has(targetNorm)) {
        return { inventory: currentInv, consumedNames: [] };
    }
    visited.add(targetNorm);
    if (currentInv.some((entry) => normalizeItemName(entry?.name) === targetNorm)) {
        return {
            inventory: removeItemFromInventory(currentInv, usedItemName),
            consumedNames: [targetNorm]
        };
    }
    if (Array.isArray(combinations)) {
        const recipe = combinations.find(
            (rule) => isValidItemCombinationRule(rule) && normalizeItemName(rule.resultName) === targetNorm
        );
        if (recipe) {
            const stepA = consumeUsedItemAndComponentsFromInventory(currentInv, recipe.itemA, combinations, visited);
            const stepB = consumeUsedItemAndComponentsFromInventory(stepA.inventory, recipe.itemB, combinations, visited);
            return {
                inventory: stepB.inventory,
                consumedNames: [...stepA.consumedNames, ...stepB.consumedNames]
            };
        }
    }
    return { inventory: currentInv, consumedNames: [targetNorm] };
};

export const formatSpeakerStoryText = ({
    content,
    avatarId = null,
    avatars = [],
    showSpeakerName = true
}: {
    content?: string;
    avatarId?: string | null;
    avatars?: CharacterAvatar[];
    showSpeakerName?: boolean;
} = {}): { html: string; avatarUrl: string | null } => {
    const escHtml = (v: unknown) =>
        String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    const escRegex = (v: unknown) => String(v).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const buildUrl = (av: CharacterAvatar) => {
        const directUrl = typeof av?.url === 'string' ? av.url.trim() : '';
        if (directUrl) return directUrl;
        const label = (typeof av?.name === 'string' ? av.name.trim() : '') || (typeof av?.id === 'string' ? av.id.trim() : '') || '?';
        const colorHex = (typeof av?.color === 'string' && av.color.trim() ? av.color.trim() : '7c3aed').replace('#', '');
        return `https://ui-avatars.com/api/?name=${encodeURIComponent(label)}&background=f1f5f9&color=${encodeURIComponent(colorHex)}`;
    };
    let text = typeof content === 'string' ? content : '';
    const list = Array.isArray(avatars) ? avatars : [];
    const shouldShowName = showSpeakerName !== false;
    let avatarUrl: string | null = null;
    if (avatarId) {
        const matched = list.find((x) => x && x.id === avatarId);
        if (matched) {
            avatarUrl = buildUrl(matched);
            const rawName = typeof matched.name === 'string' ? matched.name : '';
            if (shouldShowName && rawName.trim() !== '') {
                const rawColor = typeof matched.color === 'string' && matched.color.trim() ? matched.color.trim() : '#0891b2';
                text = `<span style="color:${escHtml(rawColor)}; font-weight:700;">${escHtml(rawName)}:</span> ` + text;
            }
        }
        return { html: text, avatarUrl };
    }
    for (const av of list) {
        const avId = typeof av?.id === 'string' ? av.id : '';
        if (!avId || !text.includes(`§${avId}`)) continue;
        avatarUrl = buildUrl(av);
        const escapedId = escRegex(avId);
        const rawName = typeof av.name === 'string' ? av.name : '';
        if (shouldShowName && rawName.trim() !== '') {
            const rawColor = typeof av.color === 'string' && av.color.trim() ? av.color.trim() : '#0891b2';
            text = text.replace(
                new RegExp(`§${escapedId}`, 'g'),
                `<span style="color:${escHtml(rawColor)}; font-weight:700;">${escHtml(rawName)}:</span>`
            );
        } else {
            text = text.replace(new RegExp(`§${escapedId}[ \\t]*`, 'g'), '');
        }
    }
    return { html: text, avatarUrl };
};
