import { collection, doc, getDocs, onSnapshot, setDoc } from 'firebase/firestore';
import {
    appId,
    auth,
    createFreshDefaultConfig,
    db,
    ensureStudioConfigAuthorized,
    generateUuid,
    isImpersonating,
    isRealAdminUser,
    openConfirmModal,
    pushBackTrapState,
    showToast,
    state,
    syncEffectiveUserChrome
} from './engineState';
import { MACHINE_SYMBOL_LABELS } from './puzzles';
import {
    canLoadConfigInStudio,
    canManagePublishedGame,
    cloneStoryPage,
    createDefaultStoryPage,
    isAdminUser,
    normalizeSecretMoneyAccessLists,
    normalizeSecretMoneyAmount,
    normalizeSecretMoneyCurrency,
    parseImportedGameJson,
    sanitizeExportFilename
} from '../utils/gameConfig';
import {
    applyEditableSecretMoneyConfig,
    escapePinHtmlAttr,
    normalizeMapPinType,
    resolveEditableMapPinType
} from '../utils/mapPins';
import {
    collectAvailableRewardItems,
    consumeUsedItemAndComponentsFromInventory,
    formatSpeakerStoryText,
    normalizeItemName,
    renameItemInCombinations,
    renameRequiredItemInPages
} from '../utils/itemUse';
import { escapeCommunityHtml } from '../utils/playerProgress';

const PRESET_COLORS = ['#7c3aed', '#0891b2', '#059669', '#d97706', '#dc2626', '#db2777', '#4f46e5', '#0d9488'];
const DEFAULT_GALLERY_PAGE_SIZE = 10;

const MORSE_PREVIEW_DICT: Record<string, string> = {
    A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---',
    K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-',
    U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..',
    '0': '-----', '1': '.----', '2': '..---', '3': '...--', '4': '....-', '5': '.....', '6': '-....', '7': '--...', '8': '---..', '9': '----.',
    ' ': '/'
};

export interface GalleryEntry {
    url: string;
    category: string;
    labels: string[];
    sourceTitles: string[];
    primaryLabel: string;
    primarySourceTitle: string;
    usageCount: number;
}

const normalizeImageUrl = (rawUrl: unknown): string => (typeof rawUrl === 'string' ? rawUrl.trim() : '');

const isValidGalleryImageUrl = (rawUrl: unknown): boolean => {
    const url = normalizeImageUrl(rawUrl);
    if (!url) return false;
    if (/^data:image\/[a-z0-9.+-]+;base64,/i.test(url)) return true;
    if (/^data:image\/svg\+xml[,;]/i.test(url)) return true;
    if (!/^https?:\/\//i.test(url)) return false;
    try {
        const parsed = new URL(url);
        return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && Boolean(parsed.hostname);
    } catch {
        return false;
    }
};

const isGameCreatedByUser = (gameDoc: any, userUid: string): boolean => {
    if (!gameDoc || typeof gameDoc !== 'object') return false;
    if (!userUid.trim()) return false;
    const uid = userUid.trim();
    const docAuthorId = typeof gameDoc.authorId === 'string' ? gameDoc.authorId.trim() : '';
    const cfgAuthorId = typeof gameDoc.config?.authorId === 'string' ? gameDoc.config.authorId.trim() : '';
    return docAuthorId === uid || cfgAuthorId === uid;
};

const extractImagesFromConfig = (config: any, options: { gameId?: string; sourceTitle?: string } = {}) => {
    if (!config || typeof config !== 'object') return [];
    const gameId = options.gameId || config.cloudId || 'draft';
    const sourceTitle = (options.sourceTitle || config.appTitle || '').trim() || 'Untitled Adventure';
    const entries: Array<{ url: string; category: string; label: string; sourceTitle: string; gameId: string }> = [];
    const pushIfValid = (rawUrl: unknown, category: string, label: string) => {
        const url = normalizeImageUrl(rawUrl);
        if (!isValidGalleryImageUrl(url)) return;
        entries.push({ url, category, label, sourceTitle, gameId });
    };
    pushIfValid(config.globalBg, 'backgrounds', 'Cover Background');
    if (Array.isArray(config.avatars)) {
        config.avatars.forEach((av: any) => {
            if (!av || typeof av !== 'object') return;
            const name = (av.name || av.id || '').trim();
            pushIfValid(av.url, 'characters_items', name ? `Avatar: ${name}` : 'Avatar');
        });
    }
    if (Array.isArray(config.itemCombinations)) {
        config.itemCombinations.forEach((comb: any, idx: number) => {
            if (!comb || typeof comb !== 'object') return;
            const label = (comb.resultName || '').trim();
            pushIfValid(comb.resultUrl, 'characters_items', label ? `Crafted: ${label}` : `Crafted #${idx + 1}`);
        });
    }
    if (Array.isArray(config.storyPages)) {
        config.storyPages.forEach((page: any, idx: number) => {
            if (!page || typeof page !== 'object') return;
            const sceneNum = `#${idx}`;
            pushIfValid(page.pageImage, 'scenes', `Illustration (${sceneNum})`);
            pushIfValid(page.pageBg, 'backgrounds', `Page Bg (${sceneNum})`);
            pushIfValid(page.puzzleImage, 'puzzles_ar', `Puzzle (${sceneNum})`);
            pushIfValid(page.arMarkerUrl, 'puzzles_ar', `AR Target (${sceneNum})`);
            pushIfValid(page.arOverlayUrl, 'puzzles_ar', `AR Overlay (${sceneNum})`);
            if (Array.isArray(page.rewards)) {
                page.rewards.forEach((reward: any) => {
                    if (!reward || typeof reward !== 'object') return;
                    const itemName = (reward.name || '').trim();
                    pushIfValid(reward.url, 'characters_items', itemName ? `Item: ${itemName}` : `Item (${sceneNum})`);
                });
            }
        });
    }
    return entries;
};

const collectUserImageGallery = ({
    currentConfig,
    userSavesConfigs = [],
    publishedGames = [],
    userUid = ''
}: {
    currentConfig?: any;
    userSavesConfigs?: any[];
    publishedGames?: any[];
    userUid?: string;
}): GalleryEntry[] => {
    const uid = typeof userUid === 'string' ? userUid.trim() : '';
    const allEntries: Array<{ url: string; category: string; label: string; sourceTitle: string; gameId: string }> = [];
    if (currentConfig && typeof currentConfig === 'object') {
        const currentAuthor = typeof currentConfig.authorId === 'string' ? currentConfig.authorId.trim() : '';
        if (!currentAuthor || !uid || currentAuthor === uid) {
            allEntries.push(
                ...extractImagesFromConfig(currentConfig, {
                    gameId: currentConfig.cloudId || 'current-studio',
                    sourceTitle: (currentConfig.appTitle || '').trim() || 'Current Adventure'
                })
            );
        }
    }
    if (Array.isArray(userSavesConfigs)) {
        userSavesConfigs.forEach((cfg, idx) => {
            if (!cfg || typeof cfg !== 'object') return;
            const cfgAuthor = typeof cfg.authorId === 'string' ? cfg.authorId.trim() : '';
            if (!cfgAuthor || !uid || cfgAuthor === uid) {
                allEntries.push(
                    ...extractImagesFromConfig(cfg, {
                        gameId: cfg.cloudId || `saved-draft-${idx}`,
                        sourceTitle: (cfg.appTitle || '').trim() || 'Saved Draft'
                    })
                );
            }
        });
    }
    if (uid && Array.isArray(publishedGames)) {
        publishedGames
            .filter((g) => isGameCreatedByUser(g, uid))
            .sort((a, b) => (b.updatedAt ? Date.parse(b.updatedAt) || 0 : 0) - (a.updatedAt ? Date.parse(a.updatedAt) || 0 : 0))
            .forEach((game) => {
                if (!game.config || typeof game.config !== 'object') return;
                allEntries.push(
                    ...extractImagesFromConfig(game.config, {
                        gameId: game.id || game.config.cloudId || 'published',
                        sourceTitle: (game.title || game.config.appTitle || '').trim() || 'Untitled Adventure'
                    })
                );
            });
    }
    const deduped = new Map<string, GalleryEntry>();
    allEntries.forEach((entry) => {
        const existing = deduped.get(entry.url);
        if (!existing) {
            deduped.set(entry.url, {
                url: entry.url,
                category: entry.category,
                labels: [entry.label],
                sourceTitles: [entry.sourceTitle],
                primaryLabel: entry.label,
                primarySourceTitle: entry.sourceTitle,
                usageCount: 1
            });
            return;
        }
        existing.usageCount += 1;
        if (!existing.labels.includes(entry.label)) existing.labels.push(entry.label);
        if (!existing.sourceTitles.includes(entry.sourceTitle)) existing.sourceTitles.push(entry.sourceTitle);
    });
    return Array.from(deduped.values());
};

const filterGalleryImages = (items: GalleryEntry[], searchQuery = '', categoryFilter = 'all'): GalleryEntry[] => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
        if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
        if (!q) return true;
        return [item.url, ...item.sourceTitles, ...item.labels].join(' ').toLowerCase().includes(q);
    });
};

export const getPageIdxById = (id?: string | null): number | null => {
    if (!id || !Array.isArray(window.config?.storyPages)) return null;
    const idx = window.config.storyPages.findIndex((p) => p && p.id === id);
    return idx === -1 ? null : idx;
};

export const getPageIdByIdx = (idx: any): string | null => {
    if (idx === '' || idx === null || idx === undefined) return null;
    const n = parseInt(String(idx), 10);
    if (!Number.isFinite(n)) return null;
    const page = window.config?.storyPages?.[n];
    return page ? page.id : null;
};

let activeGalleryTarget: any = null;
let activeGalleryItems: GalleryEntry[] = [];
let filteredGalleryItems: GalleryEntry[] = [];
let renderedGalleryCount = 0;
let lastGalleryWheelLoadAt = 0;

export function initStudioEngine() {
    window.getPageIdxById = getPageIdxById;
    window.getPageIdByIdx = getPageIdByIdx;

    // Populate symbol dropdowns (#mSym1..4 and #slSym1..4) once
    ['mSym1', 'mSym2', 'mSym3', 'mSym4', 'slSym1', 'slSym2', 'slSym3', 'slSym4'].forEach((id) => {
        const sel = document.getElementById(id) as HTMLSelectElement | null;
        if (!sel || sel.options.length > 0) return;
        MACHINE_SYMBOL_LABELS.forEach((lbl, idx) => {
            const opt = document.createElement('option');
            opt.value = String(idx);
            opt.textContent = lbl;
            sel.appendChild(opt);
        });
    });

    const populateAvatarSelect = () => {
        const sel = document.getElementById('pageAvatarId') as HTMLSelectElement | null;
        if (!sel) return;
        const p = window.config?.storyPages?.[window.currentIdx];
        const currVal = p?.avatarId || '';
        sel.innerHTML = '<option value="">None / Inline (§id)</option>';
        (window.config?.avatars || []).forEach((av) => {
            const opt = document.createElement('option');
            opt.value = av.id;
            opt.textContent = `${av.id} — ${av.name || av.id}`;
            sel.appendChild(opt);
        });
        sel.value = currVal;
    };

    const populateSceneNavigationSelects = () => {
        const pages = window.config?.storyPages || [];
        const p = pages[window.currentIdx];
        const nextSel = document.getElementById('nextPageId') as HTMLSelectElement | null;
        const prevSel = document.getElementById('prevPageId') as HTMLSelectElement | null;
        const buildOptions = (sel: HTMLSelectElement | null, defaultLabel: string, selectedId: string | null | undefined) => {
            if (!sel) return;
            sel.innerHTML = `<option value="">${defaultLabel}</option>`;
            pages.forEach((pg, idx) => {
                const rawLabel = (pg.content || '').trim() || pg.pageType || 'Scene';
                const shortLabel = rawLabel.length > 28 ? `${rawLabel.slice(0, 28)}…` : rawLabel;
                const opt = document.createElement('option');
                opt.value = pg.id;
                opt.textContent = `#${idx}: ${shortLabel}`;
                sel.appendChild(opt);
            });
            sel.value = selectedId || '';
        };
        buildOptions(nextSel, 'Sequential (Next)', p?.nextPageId);
        buildOptions(prevSel, 'Sequential (Prev)', p?.prevPageId);
    };

    const ADMIN_PIN_OPTIONS = [
        { value: 'mystery', label: 'Mystery Quest (Admin)' },
        { value: 'money_radar', label: 'Money Radar (Admin)' },
        { value: 'secret_money', label: 'Secret Money Vault (Admin)' }
    ];

    window.syncSecretMoneyRewardFields = () => {
        const box = document.getElementById('secret-money-reward-box');
        const select = document.getElementById('mapPinTypeInput') as HTMLSelectElement | null;
        const amountInput = document.getElementById('secretMoneyAmountInput') as HTMLInputElement | null;
        const currencySelect = document.getElementById('secretMoneyCurrencySelect') as HTMLSelectElement | null;
        const summaryEl = document.getElementById('studioSecretMoneyAccessSummary');
        if (!box) return;

        const activePin = normalizeMapPinType(select ? select.value : window.config?.mapPinType);
        const showFields = isAdminUser(state.currentUser) && activePin === 'secret_money';
        box.classList.toggle('hidden', !showFields);

        if (showFields) {
            if (amountInput && document.activeElement !== amountInput) {
                const amt = normalizeSecretMoneyAmount(window.config?.secretMoneyAmount);
                amountInput.value = amt > 0 ? String(amt) : '';
            }
            if (currencySelect && document.activeElement !== currencySelect) {
                currencySelect.value = normalizeSecretMoneyCurrency(window.config?.secretMoneyCurrency);
            }
            if (summaryEl) {
                const { allowedUids, blockedUids } = normalizeSecretMoneyAccessLists(window.config);
                summaryEl.textContent =
                    allowedUids.length === 0 && blockedUids.length === 0
                        ? 'Alapértelmezett (csak Money Radar)'
                        : `Engedélyezve: ${allowedUids.length} · Tiltva: ${blockedUids.length}`;
            }
        }
    };

    window.syncMapPinTypeOptions = () => {
        const select = document.getElementById('mapPinTypeInput') as HTMLSelectElement | null;
        if (!select) return;
        const allowAdmin = isAdminUser(state.currentUser);
        if (allowAdmin) {
            ADMIN_PIN_OPTIONS.forEach(({ value, label }) => {
                if (!select.querySelector(`option[value="${value}"]`)) {
                    const opt = document.createElement('option');
                    opt.value = value;
                    opt.textContent = label;
                    select.appendChild(opt);
                }
            });
        } else {
            ADMIN_PIN_OPTIONS.forEach(({ value }) => {
                select.querySelector(`option[value="${value}"]`)?.remove();
            });
            if (select.value !== resolveEditableMapPinType(select.value, state.currentUser)) {
                select.value = 'normal';
            }
        }
        window.syncSecretMoneyRewardFields?.();
    };

    window.saveGame = async () => {
        if (isImpersonating()) return;
        const u = state.currentUser;
        if (!u || u.isAnonymous) return;
        const isCommunityPlay =
            document.getElementById('player-view')?.style.display === 'flex' && state.enteredPlayerModeFrom !== 'studio';
        if (isCommunityPlay) return;
        if (!canLoadConfigInStudio(window.config, u, state.publishedGamesData)) return;

        const ind = document.getElementById('save-indicator');
        if (ind) ind.classList.remove('hidden');
        try {
            applyEditableSecretMoneyConfig(window.config, {
                pinType: window.config.mapPinType,
                amount: window.config.secretMoneyAmount,
                currency: window.config.secretMoneyCurrency,
                user: u
            });
            state.lastUserSaveConfig = JSON.parse(JSON.stringify(window.config));
            await setDoc(doc(db, 'artifacts', appId, 'users', u.uid, 'userSaves', 'latest'), {
                config: window.config,
                updatedAt: new Date().toISOString()
            });
            if (
                window.config.cloudId &&
                canManagePublishedGame(
                    { id: window.config.cloudId, authorId: window.config.authorId, config: window.config },
                    u
                )
            ) {
                const { allowedUids, blockedUids } = normalizeSecretMoneyAccessLists(window.config);
                const isSecretPin = normalizeMapPinType(window.config.mapPinType) === 'secret_money';
                await setDoc(
                    doc(db, 'artifacts', appId, 'public', 'data', 'publishedGames', window.config.cloudId),
                    {
                        title: window.config.appTitle || 'Untitled Adventure',
                        config: window.config,
                        isPrivate: Boolean(window.config.isPrivate),
                        secretMoneyAllowedUids: isSecretPin ? allowedUids : [],
                        secretMoneyBlockedUids: isSecretPin ? blockedUids : [],
                        updatedAt: new Date().toISOString()
                    },
                    { merge: true }
                );
            }
        } catch {
            // ignore offline save errors
        }
        if (ind) setTimeout(() => ind.classList.add('hidden'), 1200);
    };

    window.autoSave = () => {
        const isStudioOpen = document.getElementById('studio-view')?.style.display === 'block';
        const isCommunityPlay =
            document.getElementById('player-view')?.style.display === 'flex' && state.enteredPlayerModeFrom !== 'studio';
        if (!isStudioOpen || isCommunityPlay) return;
        if (!canLoadConfigInStudio(window.config, state.currentUser, state.publishedGamesData)) return;

        const val = (id: string) => (document.getElementById(id) as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null)?.value;
        const checked = (id: string) => Boolean((document.getElementById(id) as HTMLInputElement | null)?.checked);

        const p = window.config.storyPages[window.currentIdx];
        if (p) {
            if (document.getElementById('pageContent')) p.content = val('pageContent') || '';
            if (document.getElementById('pageType')) p.pageType = val('pageType') || 'story';
            if (document.getElementById('pageAvatarId')) p.avatarId = val('pageAvatarId') || null;
            if (document.getElementById('pageImage')) p.pageImage = val('pageImage') || '';
            if (document.getElementById('pageBg')) p.pageBg = val('pageBg') || '';
            if (document.getElementById('nextPageId')) p.nextPageId = val('nextPageId') || null;
            if (document.getElementById('prevPageId')) p.prevPageId = val('prevPageId') || null;
            if (document.getElementById('externalUrl')) p.externalUrl = val('externalUrl') || '';
            if (document.getElementById('pagePassword')) p.password = val('pagePassword') || '';
            if (document.getElementById('allowMultiplePasswordsToggle')) p.allowMultiplePasswords = checked('allowMultiplePasswordsToggle');
            if (document.getElementById('pageHints')) p.hints = val('pageHints') || '';
            if (document.getElementById('arMarkerUrl')) p.arMarkerUrl = val('arMarkerUrl') || '';
            if (document.getElementById('arOverlayUrl')) p.arOverlayUrl = val('arOverlayUrl') || '';
            if (document.getElementById('qrText')) {
                const qr = val('qrText') || '';
                p.qrText = qr;
                p.qrCode = qr;
            }
            if (document.getElementById('targetLat')) p.targetLat = val('targetLat') || '';
            if (document.getElementById('targetLng')) p.targetLng = val('targetLng') || '';
            if (document.getElementById('targetRadius')) p.targetRadius = val('targetRadius') || '30';
            if (document.getElementById('targetUrl')) p.targetUrl = val('targetUrl') || '';
            if (document.getElementById('ringtoneUrl')) p.ringtoneUrl = val('ringtoneUrl') || '';
            if (document.getElementById('voiceUrl')) p.voiceUrl = val('voiceUrl') || '';
            if (document.getElementById('voiceDistortToggle')) p.voiceDistort = checked('voiceDistortToggle');
            if (document.getElementById('ttsText')) p.ttsText = val('ttsText') || '';
            if (document.getElementById('puzzleSizeVal')) p.puzzleSize = val('puzzleSizeVal') || '3';
            if (document.getElementById('puzzleImageVal')) p.puzzleImage = val('puzzleImageVal') || '';
            if (document.getElementById('puzzleSecret')) p.puzzleSecret = val('puzzleSecret') || '';
            if (document.getElementById('mSym1')) p.mSym1 = val('mSym1') || '0';
            if (document.getElementById('mSym2')) p.mSym2 = val('mSym2') || '1';
            if (document.getElementById('mSym3')) p.mSym3 = val('mSym3') || '2';
            if (document.getElementById('mSym4')) p.mSym4 = val('mSym4') || '3';
            if (document.getElementById('machineCode')) p.machineCode = val('machineCode') || '';
            if (document.getElementById('machineSecret')) p.machineSecret = val('machineSecret') || '';
            if (document.getElementById('slSym1')) p.slSym1 = val('slSym1') || '0';
            if (document.getElementById('slSym2')) p.slSym2 = val('slSym2') || '1';
            if (document.getElementById('slSym3')) p.slSym3 = val('slSym3') || '2';
            if (document.getElementById('slSym4')) p.slSym4 = val('slSym4') || '3';
            if (document.getElementById('slVal1')) p.slVal1 = val('slVal1') || '3';
            if (document.getElementById('slVal2')) p.slVal2 = val('slVal2') || '5';
            if (document.getElementById('slVal3')) p.slVal3 = val('slVal3') || '2';
            if (document.getElementById('slVal4')) p.slVal4 = val('slVal4') || '4';
            if (document.getElementById('slidersSecret')) p.slidersSecret = val('slidersSecret') || '';
            if (document.getElementById('pinpadCode')) p.pinpadCode = val('pinpadCode') || '';
            if (document.getElementById('pinpadSecret')) p.pinpadSecret = val('pinpadSecret') || '';
            if (document.getElementById('photoPinpadCode')) p.photoPinpadCode = val('photoPinpadCode') || '';
            if (document.getElementById('morseTextVal')) p.morseText = val('morseTextVal') || '';
            if (document.getElementById('morseSecret')) p.morseSecret = val('morseSecret') || '';
            if (document.getElementById('gridlockSize')) p.gridlockSize = val('gridlockSize') || '8';
            if (document.getElementById('gridlockSecret')) p.gridlockSecret = val('gridlockSecret') || '';
            if (document.getElementById('shadeTextVal')) p.shadeText = val('shadeTextVal') || '';
            if (document.getElementById('clockTimeVal')) p.clockTime = val('clockTimeVal') || '';
            if (document.getElementById('clockSecret')) p.clockSecret = val('clockSecret') || '';
            if (document.getElementById('isRealObjectToggle')) p.isRealObject = checked('isRealObjectToggle');
            if (document.getElementById('realObjectName')) p.realObjectName = val('realObjectName') || '';
            if (document.getElementById('realObjectMapUrl')) p.realObjectMapUrl = val('realObjectMapUrl') || '';
            if (document.getElementById('realObjectContact')) p.realObjectContact = val('realObjectContact') || '';
            if (document.getElementById('isPortalToggle')) p.isPortal = checked('isPortalToggle');
            if (document.getElementById('portalTargetId')) {
                p.portalTargetId = (val('portalTargetId') || val('portalTargetSelect') || '').trim() || null;
            } else if (document.getElementById('portalTargetSelect')) {
                p.portalTargetId = val('portalTargetSelect') || null;
            }
            if (document.getElementById('requiredItemName')) p.requiredItemName = val('requiredItemName') || '';
        }

        if (document.getElementById('adminAuthorInput') && isAdminUser(state.currentUser)) {
            window.config.authorOverride = val('adminAuthorInput') || '';
        }
        if (document.getElementById('appTitleInput')) window.config.appTitle = val('appTitleInput') || '';
        if (document.getElementById('globalBgInput')) window.config.globalBg = val('globalBgInput') || '';
        if (document.getElementById('mapPinTypeInput')) {
            applyEditableSecretMoneyConfig(window.config, {
                pinType: val('mapPinTypeInput') || 'normal',
                amount: val('secretMoneyAmountInput') ?? window.config.secretMoneyAmount,
                currency: val('secretMoneyCurrencySelect') ?? window.config.secretMoneyCurrency,
                user: state.currentUser
            });
        }
        if (document.getElementById('liveMapToggle')) window.config.liveMap = checked('liveMapToggle');
        if (document.getElementById('isPrivateToggle')) window.config.isPrivate = checked('isPrivateToggle');
        if (document.getElementById('showSpeakerNameToggle')) window.config.showSpeakerName = checked('showSpeakerNameToggle');

        window.renderPageList?.();
        window.renderAvatarQuickSelect?.();

        if (isImpersonating()) {
            window.updateSimulator?.();
            return;
        }
        try {
            localStorage.setItem('KALAND_STUDIO_V13', JSON.stringify(window.config));
        } catch {
            // ignore storage errors
        }
        window.updateSimulator?.();
        if (state.cloudSaveDebounce) clearTimeout(state.cloudSaveDebounce);
        state.cloudSaveDebounce = setTimeout(() => window.saveGame?.(), 3000);
    };

    window.updateMorsePreview = () => {
        const inp = document.getElementById('morseTextVal') as HTMLInputElement | null;
        const disp = document.getElementById('morsePreviewDisplay');
        if (!inp || !disp) return;
        const txt = (inp.value || '').toUpperCase().trim();
        disp.textContent = txt
            ? txt
                  .split('')
                  .map((c) => MORSE_PREVIEW_DICT[c] || '')
                  .filter(Boolean)
                  .join('  ')
            : 'Morse preview appears here...';
    };

    window.populatePortalGames = () => {
        const select = document.getElementById('portalTargetSelect') as HTMLSelectElement | null;
        if (!select) return;
        const currentVal = window.config?.storyPages?.[window.currentIdx]?.portalTargetId || select.value || '';
        select.innerHTML = '<option value="">Select a published game...</option>';
        const u = state.currentUser;
        if (u) {
            const myGames = state.publishedGamesData.filter((g) => g.authorId === u.uid || isAdminUser(u));
            myGames.forEach((g) => {
                if (g.id !== window.config.cloudId) {
                    const opt = document.createElement('option');
                    opt.value = g.id;
                    opt.textContent = g.title || 'Untitled Adventure';
                    select.appendChild(opt);
                }
            });
        }
        select.value = currentVal;
    };

    window.toggleConfigs = () => {
        const t = (document.getElementById('pageType') as HTMLSelectElement | null)?.value || 'story';
        const showMap: Array<[string, boolean]> = [
            ['choice-config', t === 'choice'],
            ['password-config', t === 'password'],
            ['qr-config', t === 'qr'],
            ['item-use-config', t === 'item_use'],
            ['gps-config', t === 'gps'],
            ['ar-mindar-config', t === 'ar_mindar'],
            ['call-config', t === 'call'],
            ['machine-config', t === 'machine'],
            ['pinpad-config', t === 'pinpad'],
            ['photopinpad-config', t === 'photopinpad'],
            ['morse-config', t === 'morse'],
            ['gridlock-config', t === 'gridlock'],
            ['sliders-config', t === 'sliders'],
            ['shade-config', t === 'shade'],
            ['clock-config', t === 'clock'],
            ['puzzle-config', t === 'puzzle']
        ];
        showMap.forEach(([id, visible]) => {
            document.getElementById(id)?.classList.toggle('hidden', !visible);
        });

        const isPortal = Boolean((document.getElementById('isPortalToggle') as HTMLInputElement | null)?.checked);
        document.getElementById('portal-config')?.classList.toggle('hidden', !isPortal);
        if (isPortal) window.populatePortalGames?.();

        const isRO = Boolean((document.getElementById('isRealObjectToggle') as HTMLInputElement | null)?.checked);
        document.getElementById('real-object-config')?.classList.toggle('hidden', !isRO);

        const multiPwd = Boolean((document.getElementById('allowMultiplePasswordsToggle') as HTMLInputElement | null)?.checked);
        document.getElementById('passwordMultiHelp')?.classList.toggle('hidden', !multiPwd);

        if (t === 'ar_mindar') {
            const p = window.config.storyPages[window.currentIdx];
            if (p?.rewards?.length) {
                if (!p.hiddenItems) p.hiddenItems = [];
                let changed = false;
                p.rewards.forEach((r) => {
                    if (r.name && !p.hiddenItems!.includes(r.name)) {
                        p.hiddenItems!.push(r.name);
                        changed = true;
                    }
                });
                if (changed) {
                    window.renderVisibilityToggles?.();
                    window.autoSave?.();
                }
            }
        }
        if (t === 'choice') window.renderChoiceEditor?.();
        if (t === 'item_use') window.renderItemUseEditor?.();
        if (t === 'gridlock') window.renderStudioGridlock?.();
    };

    window.renderChoiceEditor = () => {
        const p = window.config.storyPages[window.currentIdx];
        const l = document.getElementById('choicesList');
        if (!p || !l) return;
        l.innerHTML = '';
        if (!Array.isArray(p.choices)) p.choices = [];
        p.choices.forEach((c, i) => {
            const row = document.createElement('div');
            row.className = 'grid grid-cols-1 sm:grid-cols-12 gap-2 bg-white border border-slate-200 p-2.5 rounded-xl items-center';

            const txtInp = document.createElement('input');
            txtInp.type = 'text';
            txtInp.className = 'input-style !py-1.5 !px-2.5 text-xs sm:col-span-5';
            txtInp.value = c.text || '';
            txtInp.placeholder = 'Button text';
            txtInp.oninput = () => {
                p.choices![i].text = txtInp.value;
                window.autoSave?.();
            };

            const targetSel = document.createElement('select');
            targetSel.className = 'input-style !py-1.5 !px-2 text-xs sm:col-span-3';
            targetSel.innerHTML = '<option value="">Next Scene</option>';
            window.config.storyPages.forEach((pg, idx) => {
                const opt = document.createElement('option');
                opt.value = pg.id;
                opt.textContent = `#${idx}`;
                targetSel.appendChild(opt);
            });
            targetSel.value = c.targetId || '';
            targetSel.onchange = () => {
                p.choices![i].targetId = targetSel.value || null;
                window.autoSave?.();
            };

            const reqInp = document.createElement('input');
            reqInp.type = 'text';
            reqInp.className = 'input-style !py-1.5 !px-2 text-xs sm:col-span-3';
            reqInp.value = c.req || '';
            reqInp.placeholder = 'Required item';
            reqInp.oninput = () => {
                p.choices![i].req = reqInp.value;
                window.autoSave?.();
            };

            const delBtn = document.createElement('button');
            delBtn.type = 'button';
            delBtn.className = 'sm:col-span-1 text-red-500 hover:text-red-700 p-1.5 flex items-center justify-center';
            delBtn.innerHTML = '<i class="fas fa-trash-can text-xs"></i>';
            delBtn.onclick = () => {
                p.choices!.splice(i, 1);
                window.renderChoiceEditor?.();
                window.autoSave?.();
            };

            row.appendChild(txtInp);
            row.appendChild(targetSel);
            row.appendChild(reqInp);
            row.appendChild(delBtn);
            l.appendChild(row);
        });
    };

    window.addChoice = () => {
        const p = window.config.storyPages[window.currentIdx];
        if (!p) return;
        if (!p.choices) p.choices = [];
        p.choices.push({ text: 'Continue', targetId: null, req: '' });
        window.renderChoiceEditor?.();
        window.autoSave?.();
    };

    window.syncItemUseSelection = (itemName: string) => {
        const p = window.config?.storyPages?.[window.currentIdx];
        if (!p) return;
        p.requiredItemName = typeof itemName === 'string' ? itemName : '';
        const sel = document.getElementById('requiredItemName') as HTMLSelectElement | null;
        if (sel && sel.value !== p.requiredItemName) sel.value = p.requiredItemName;
        window.renderItemUseEditor?.();
        window.autoSave?.();
    };

    window.renderItemUseEditor = () => {
        const sel = document.getElementById('requiredItemName') as HTMLSelectElement | null;
        const quick = document.getElementById('itemUseQuickPick');
        const hint = document.getElementById('requiredItemNameHint');
        const p = window.config?.storyPages?.[window.currentIdx];
        if (!sel || !p) return;

        const availableItems = collectAvailableRewardItems(
            window.config?.storyPages || [],
            undefined,
            window.config?.itemCombinations || []
        );
        const currentReq = typeof p.requiredItemName === 'string' ? p.requiredItemName : '';
        const currentNorm = normalizeItemName(currentReq);

        sel.innerHTML = '<option value="">-- Select an acquired item --</option>';
        let foundMatch = false;
        availableItems.forEach((item) => {
            const opt = document.createElement('option');
            opt.value = item.name;
            opt.textContent = item.url ? item.name : `${item.icon ? `${item.icon} ` : ''}${item.name}`;
            if (currentNorm && normalizeItemName(item.name) === currentNorm) {
                foundMatch = true;
                p.requiredItemName = item.name;
            }
            sel.appendChild(opt);
        });
        if (currentReq && !foundMatch) {
            const missingOpt = document.createElement('option');
            missingOpt.value = currentReq;
            missingOpt.textContent = `${currentReq} (not in rewards)`;
            sel.appendChild(missingOpt);
        }
        sel.value = p.requiredItemName || '';

        if (quick) {
            quick.innerHTML = '';
            availableItems.forEach((item) => {
                const isSelected = Boolean(currentNorm && normalizeItemName(item.name) === currentNorm);
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = `flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition-all ${
                    isSelected
                        ? 'bg-cyan-50 border-cyan-500 text-cyan-800 shadow-xs'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                }`;
                if (item.url) {
                    const thumb = document.createElement('img');
                    thumb.src = item.url;
                    thumb.className = 'w-5 h-5 rounded object-cover shrink-0';
                    thumb.alt = item.name;
                    btn.appendChild(thumb);
                } else if (item.icon) {
                    const ico = document.createElement('span');
                    ico.textContent = item.icon;
                    btn.appendChild(ico);
                }
                const lbl = document.createElement('span');
                lbl.textContent = item.name;
                btn.appendChild(lbl);
                btn.onclick = () => window.syncItemUseSelection(isSelected ? '' : item.name);
                quick.appendChild(btn);
            });
        }
        if (hint) {
            hint.textContent =
                availableItems.length === 0
                    ? 'No rewards exist yet. Add items under Rewards Given on earlier scenes first.'
                    : 'Players long-press this item in their backpack and drop it onto this scene to continue.';
        }
    };

    const syncCombinationStatusBanner = (idx: number) => {
        const statusEl = document.querySelector(`[data-comb-status="${idx}"]`);
        const rule = window.config?.itemCombinations?.[idx];
        if (!statusEl || !rule) return;
        const a = normalizeItemName(rule.itemA);
        const b = normalizeItemName(rule.itemB);
        const res = normalizeItemName(rule.resultName);
        let msg = '';
        if (a && b && a === b) msg = 'Item 1 and Item 2 must be different items.';
        else if (a && b && !res) msg = 'Enter a result item name to activate this combination.';
        else if ((a || b) && !(a && b) && res) msg = 'Select both Item 1 and Item 2 to complete this combination.';
        statusEl.textContent = msg;
        statusEl.classList.toggle('hidden', !msg);
    };

    window.addItemCombination = () => {
        if (!Array.isArray(window.config.itemCombinations)) window.config.itemCombinations = [];
        window.config.itemCombinations.push({
            itemA: '',
            itemB: '',
            resultName: '',
            resultIcon: '✨',
            resultUrl: ''
        });
        window.renderItemCombinationsEditor?.();
        window.renderItemUseEditor?.();
        window.autoSave?.();
    };

    window.renderItemCombinationsEditor = () => {
        const list = document.getElementById('itemCombinationsList');
        const emptyHint = document.getElementById('itemCombinationsEmpty');
        if (!list) return;
        if (!Array.isArray(window.config.itemCombinations)) window.config.itemCombinations = [];
        const rules = window.config.itemCombinations;
        if (emptyHint) emptyHint.classList.toggle('hidden', rules.length > 0);
        list.innerHTML = '';

        const allItems = collectAvailableRewardItems(window.config?.storyPages || [], undefined, rules);

        const buildSelect = (idx: number, field: 'itemA' | 'itemB', selectedName: string, ownResultName: string, placeholder: string) => {
            const sel = document.createElement('select');
            sel.className = 'input-style !py-1.5 !px-2 text-xs flex-1 min-w-0';
            const emptyOpt = document.createElement('option');
            emptyOpt.value = '';
            emptyOpt.textContent = placeholder;
            sel.appendChild(emptyOpt);

            const selectedNorm = normalizeItemName(selectedName);
            const ownResultNorm = normalizeItemName(ownResultName);
            let found = false;
            allItems.forEach((item) => {
                const itemNorm = normalizeItemName(item.name);
                if (ownResultNorm && itemNorm === ownResultNorm && itemNorm !== selectedNorm) return;
                const opt = document.createElement('option');
                opt.value = item.name;
                opt.textContent = item.url ? item.name : `${item.icon ? `${item.icon} ` : ''}${item.name}`;
                if (selectedNorm && itemNorm === selectedNorm) {
                    found = true;
                    rules[idx][field] = item.name;
                }
                sel.appendChild(opt);
            });
            if (selectedName && !found) {
                const opt = document.createElement('option');
                opt.value = selectedName;
                opt.textContent = `${selectedName} (missing)`;
                sel.appendChild(opt);
            }
            sel.value = rules[idx][field] || '';
            sel.onchange = () => {
                rules[idx][field] = sel.value;
                syncCombinationStatusBanner(idx);
                window.renderItemUseEditor?.();
                window.autoSave?.();
            };
            return sel;
        };

        rules.forEach((rule, idx) => {
            const card = document.createElement('div');
            card.className = 'bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2.5';

            const topRow = document.createElement('div');
            topRow.className = 'flex items-center gap-1.5';
            const selA = buildSelect(idx, 'itemA', rule.itemA || '', rule.resultName || '', '-- Item 1 --');
            const plus = document.createElement('span');
            plus.className = 'text-cyan-700 font-bold text-xs shrink-0';
            plus.textContent = '+';
            const selB = buildSelect(idx, 'itemB', rule.itemB || '', rule.resultName || '', '-- Item 2 --');
            const delBtn = document.createElement('button');
            delBtn.type = 'button';
            delBtn.className = 'shrink-0 w-8 h-8 rounded-lg bg-white hover:bg-red-50 text-red-600 border border-slate-200 flex items-center justify-center';
            delBtn.innerHTML = '<i class="fas fa-times text-xs"></i>';
            delBtn.onclick = () => {
                rules.splice(idx, 1);
                window.renderItemCombinationsEditor?.();
                window.renderItemUseEditor?.();
                window.autoSave?.();
            };
            topRow.append(selA, plus, selB, delBtn);

            const bottomRow = document.createElement('div');
            bottomRow.className = 'flex flex-wrap sm:flex-nowrap items-center gap-1.5';
            const arrow = document.createElement('span');
            arrow.className = 'text-emerald-600 font-bold text-xs shrink-0';
            arrow.innerHTML = '<i class="fas fa-arrow-right"></i>';

            const nameInp = document.createElement('input');
            nameInp.type = 'text';
            nameInp.className = 'input-style !py-1.5 !px-2 text-xs w-full sm:w-32';
            nameInp.placeholder = 'Result name';
            nameInp.value = rule.resultName || '';
            nameInp.oninput = () => {
                const oldName = rule.resultName || '';
                rule.resultName = nameInp.value;
                if (oldName && normalizeItemName(oldName) !== normalizeItemName(nameInp.value)) {
                    renameRequiredItemInPages(window.config?.storyPages, oldName, nameInp.value);
                    renameItemInCombinations(window.config?.itemCombinations, oldName, nameInp.value, { includeResult: false });
                }
                syncCombinationStatusBanner(idx);
                window.renderItemUseEditor?.();
                window.autoSave?.();
            };
            nameInp.onchange = () => window.renderItemCombinationsEditor?.();

            const icoInp = document.createElement('input');
            icoInp.type = 'text';
            icoInp.className = 'input-style !py-1.5 !px-1 !w-10 text-center text-xs shrink-0';
            icoInp.placeholder = '✨';
            icoInp.value = rule.resultIcon || '';
            icoInp.oninput = () => {
                rule.resultIcon = icoInp.value;
                window.renderItemUseEditor?.();
                window.autoSave?.();
            };

            const urlInp = document.createElement('input');
            urlInp.type = 'url';
            urlInp.className = 'input-style !py-1.5 !px-2 text-[11px] flex-1 min-w-0';
            urlInp.placeholder = 'Image URL';
            urlInp.value = rule.resultUrl || '';
            urlInp.oninput = () => {
                rule.resultUrl = urlInp.value;
                window.renderItemUseEditor?.();
                window.autoSave?.();
            };

            const galBtn = document.createElement('button');
            galBtn.type = 'button';
            galBtn.className = 'shrink-0 w-9 h-9 rounded-lg bg-white hover:bg-violet-50 text-violet-600 border border-slate-200 flex items-center justify-center';
            galBtn.innerHTML = '<i class="fas fa-images text-xs"></i>';
            galBtn.onclick = () => window.openImageGallery?.({ type: 'combination', index: idx } as any);

            bottomRow.append(arrow, nameInp, icoInp, urlInp, galBtn);

            const statusNote = document.createElement('p');
            statusNote.className = 'hidden text-[10px] text-amber-700 font-semibold';
            statusNote.setAttribute('data-comb-status', String(idx));

            card.append(topRow, bottomRow, statusNote);
            list.appendChild(card);
            syncCombinationStatusBanner(idx);
        });
    };

    window.renderRewardsEditor = () => {
        const p = window.config.storyPages[window.currentIdx];
        const l = document.getElementById('rewardsList');
        if (!p || !l) return;
        l.innerHTML = '';
        if (!Array.isArray(p.rewards)) p.rewards = [];

        p.rewards.forEach((r, i) => {
            const row = document.createElement('div');
            row.className = 'flex gap-1.5 items-center bg-slate-50 border border-slate-200 p-2 rounded-xl';

            const nameInp = document.createElement('input');
            nameInp.type = 'text';
            nameInp.className = 'input-style !py-1.5 !px-2 text-xs w-28';
            nameInp.value = r.name || '';
            nameInp.placeholder = 'Item name';
            nameInp.oninput = () => {
                const oldName = r.name;
                r.name = nameInp.value;
                if (p.hiddenItems) {
                    const hIdx = p.hiddenItems.indexOf(oldName);
                    if (hIdx !== -1) p.hiddenItems[hIdx] = nameInp.value;
                }
                renameRequiredItemInPages(window.config?.storyPages, oldName, nameInp.value);
                renameItemInCombinations(window.config?.itemCombinations, oldName, nameInp.value);
                window.renderVisibilityToggles?.();
                window.renderItemUseEditor?.();
                window.renderItemCombinationsEditor?.();
                window.autoSave?.();
            };

            const icoInp = document.createElement('input');
            icoInp.type = 'text';
            icoInp.className = 'input-style !py-1.5 !px-1 !w-10 text-center text-xs shrink-0';
            icoInp.value = r.icon || '';
            icoInp.placeholder = '💎';
            icoInp.oninput = () => {
                r.icon = icoInp.value;
                window.renderItemUseEditor?.();
                window.renderItemCombinationsEditor?.();
                window.autoSave?.();
            };

            const urlInp = document.createElement('input');
            urlInp.type = 'url';
            urlInp.className = 'input-style !py-1.5 !px-2 text-xs flex-1 min-w-0';
            urlInp.value = r.url || '';
            urlInp.placeholder = 'Image URL';
            urlInp.oninput = () => {
                r.url = urlInp.value;
                window.renderItemUseEditor?.();
                window.renderItemCombinationsEditor?.();
                window.autoSave?.();
            };

            const galBtn = document.createElement('button');
            galBtn.type = 'button';
            galBtn.className = 'shrink-0 w-9 h-9 rounded-lg bg-white hover:bg-violet-50 text-violet-600 border border-slate-200 flex items-center justify-center';
            galBtn.innerHTML = '<i class="fas fa-images text-xs"></i>';
            galBtn.onclick = () => window.openImageGallery?.({ type: 'reward', index: i } as any);

            const delBtn = document.createElement('button');
            delBtn.type = 'button';
            delBtn.className = 'shrink-0 text-red-500 hover:text-red-700 p-1.5';
            delBtn.innerHTML = '<i class="fas fa-times text-xs"></i>';
            delBtn.onclick = () => {
                p.rewards!.splice(i, 1);
                window.renderRewardsEditor?.();
                window.renderVisibilityToggles?.();
                window.renderItemUseEditor?.();
                window.renderItemCombinationsEditor?.();
                window.autoSave?.();
            };

            row.append(nameInp, icoInp, urlInp, galBtn, delBtn);
            l.appendChild(row);
        });
    };

    window.addReward = () => {
        const p = window.config.storyPages[window.currentIdx];
        if (!p) return;
        if (!p.rewards) p.rewards = [];
        p.rewards.push({ name: 'New Item', icon: '💎', url: '', seen: false });
        window.renderRewardsEditor?.();
        window.renderVisibilityToggles?.();
        window.renderItemUseEditor?.();
        window.renderItemCombinationsEditor?.();
        window.autoSave?.();
    };

    window.renderVisibilityToggles = () => {
        const c = document.getElementById('visibilityToggles');
        const hiddenList = document.getElementById('hiddenItemsList');
        const p = window.config.storyPages[window.currentIdx];
        if (!p) return;
        if (!Array.isArray(p.hiddenItems)) p.hiddenItems = [];

        const priorItems = new Set<string>();
        window.config.storyPages.slice(0, window.currentIdx + 1).forEach((pg) => {
            pg.rewards?.forEach((r) => {
                if (r.name) priorItems.add(r.name);
            });
        });

        if (c) {
            c.innerHTML = '';
            Array.from(priorItems).forEach((name) => {
                const hide = p.hiddenItems!.includes(name);
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = `px-2.5 py-1 rounded-full text-[10px] font-bold border transition-colors ${
                    hide
                        ? 'bg-red-50 border-red-300 text-red-700'
                        : 'bg-emerald-50 border-emerald-300 text-emerald-700'
                }`;
                btn.innerHTML = `<i class="fas ${hide ? 'fa-eye-slash' : 'fa-eye'} mr-1"></i>${escapeCommunityHtml(name)}`;
                btn.onclick = () => {
                    if (hide) p.hiddenItems = p.hiddenItems!.filter((n) => n !== name);
                    else p.hiddenItems!.push(name);
                    window.renderVisibilityToggles?.();
                    window.autoSave?.();
                };
                c.appendChild(btn);
            });
        }

        if (hiddenList) {
            hiddenList.innerHTML = '';
            p.hiddenItems.forEach((hName, idx) => {
                const row = document.createElement('div');
                row.className = 'flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5';
                const inp = document.createElement('input');
                inp.type = 'text';
                inp.className = 'input-style !py-1 !px-2 text-xs flex-1';
                inp.value = hName;
                inp.placeholder = 'Item name to hide...';
                inp.oninput = () => {
                    p.hiddenItems![idx] = inp.value;
                    window.autoSave?.();
                };
                const delBtn = document.createElement('button');
                delBtn.type = 'button';
                delBtn.className = 'text-red-500 hover:text-red-700 px-1.5';
                delBtn.innerHTML = '<i class="fas fa-times text-xs"></i>';
                delBtn.onclick = () => {
                    p.hiddenItems!.splice(idx, 1);
                    window.renderVisibilityToggles?.();
                    window.autoSave?.();
                };
                row.append(inp, delBtn);
                hiddenList.appendChild(row);
            });
        }
    };

    window.addHiddenItem = () => {
        const p = window.config.storyPages[window.currentIdx];
        if (!p) return;
        if (!Array.isArray(p.hiddenItems)) p.hiddenItems = [];
        const available = collectAvailableRewardItems(window.config?.storyPages || [], undefined, window.config?.itemCombinations || []);
        const nextUnhidden = available.find((it) => !p.hiddenItems!.includes(it.name));
        p.hiddenItems.push(nextUnhidden ? nextUnhidden.name : '');
        window.renderVisibilityToggles?.();
        window.autoSave?.();
    };

    window.renderAvatarQuickSelect = () => {
        const qs = document.getElementById('avatarQuickSelect');
        if (!qs) return;
        qs.innerHTML = '';
        const p = window.config.storyPages[window.currentIdx];
        if (!p) return;
        window.config.avatars.forEach((av) => {
            const isSelected = p.avatarId === av.id;
            const b = document.createElement('button');
            b.type = 'button';
            b.className = `w-8 h-8 rounded-full border-2 overflow-hidden transition-all ${
                isSelected ? 'scale-110 ring-2 ring-violet-500 shadow-sm' : 'opacity-70 hover:opacity-100'
            }`;
            b.style.borderColor = av.color || '#7c3aed';
            const imgUrl =
                av.url ||
                `https://ui-avatars.com/api/?name=${encodeURIComponent(av.name || av.id)}&background=f1f5f9&color=${(av.color || '7c3aed').replace('#', '')}`;
            b.innerHTML = `<img src="${escapePinHtmlAttr(imgUrl)}" class="w-full h-full object-cover" alt="">`;
            b.onclick = () => {
                p.avatarId = p.avatarId === av.id ? null : av.id;
                const sel = document.getElementById('pageAvatarId') as HTMLSelectElement | null;
                if (sel) sel.value = p.avatarId || '';
                window.renderAvatarQuickSelect?.();
                window.autoSave?.();
            };
            qs.appendChild(b);
        });
    };

    window.renderAvatarAdmin = () => {
        const l = document.getElementById('avatarList');
        if (!l) return;
        l.innerHTML = '';
        window.config.avatars.forEach((av, i) => {
            const card = document.createElement('div');
            card.className = 'p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2';

            const top = document.createElement('div');
            top.className = 'flex gap-1.5 items-center';

            const idInp = document.createElement('input');
            idInp.type = 'text';
            idInp.className = 'input-style !w-14 !py-1.5 !px-2 text-xs font-bold uppercase';
            idInp.value = av.id || '';
            idInp.oninput = () => {
                av.id = idInp.value.toUpperCase();
                populateAvatarSelect();
                window.renderAvatarQuickSelect?.();
                window.autoSave?.();
            };

            const nameInp = document.createElement('input');
            nameInp.type = 'text';
            nameInp.className = 'input-style flex-1 !py-1.5 !px-2 text-xs';
            nameInp.value = av.name || '';
            nameInp.oninput = () => {
                av.name = nameInp.value;
                populateAvatarSelect();
                window.autoSave?.();
            };

            const colorInp = document.createElement('input');
            colorInp.type = 'color';
            colorInp.className = 'w-8 h-8 rounded border border-slate-200 cursor-pointer shrink-0';
            colorInp.value = av.color || '#7c3aed';
            colorInp.oninput = () => {
                av.color = colorInp.value;
                window.renderAvatarQuickSelect?.();
                window.autoSave?.();
            };

            const delBtn = document.createElement('button');
            delBtn.type = 'button';
            delBtn.className = 'text-red-500 hover:text-red-700 p-1.5 shrink-0';
            delBtn.innerHTML = '<i class="fas fa-trash text-xs"></i>';
            delBtn.onclick = () => {
                window.config.avatars.splice(i, 1);
                window.renderAvatarAdmin?.();
                populateAvatarSelect();
                window.autoSave?.();
            };

            top.append(idInp, nameInp, colorInp, delBtn);

            const mid = document.createElement('div');
            mid.className = 'flex items-center gap-1.5';
            const urlInp = document.createElement('input');
            urlInp.type = 'url';
            urlInp.className = 'input-style !py-1.5 !px-2 text-xs flex-1 min-w-0';
            urlInp.placeholder = 'Avatar image URL...';
            urlInp.value = av.url || '';
            urlInp.oninput = () => {
                av.url = urlInp.value;
                window.renderAvatarQuickSelect?.();
                window.autoSave?.();
            };

            const galBtn = document.createElement('button');
            galBtn.type = 'button';
            galBtn.className = 'shrink-0 w-9 h-9 rounded-lg bg-white hover:bg-violet-50 text-violet-600 border border-slate-200 flex items-center justify-center';
            galBtn.innerHTML = '<i class="fas fa-images text-xs"></i>';
            galBtn.onclick = () => window.openImageGallery?.({ type: 'avatar', index: i } as any);
            mid.append(urlInp, galBtn);

            const palette = document.createElement('div');
            palette.className = 'flex gap-1.5 pt-0.5';
            PRESET_COLORS.forEach((c) => {
                const sw = document.createElement('button');
                sw.type = 'button';
                sw.className = `w-4 h-4 rounded-full border ${
                    (av.color || '').toLowerCase() === c.toLowerCase() ? 'border-slate-900 scale-125' : 'border-slate-300'
                }`;
                sw.style.backgroundColor = c;
                sw.onclick = () => {
                    av.color = c;
                    window.renderAvatarAdmin?.();
                    window.autoSave?.();
                };
                palette.appendChild(sw);
            });

            card.append(top, mid, palette);
            l.appendChild(card);
        });
        populateAvatarSelect();
        window.renderAvatarQuickSelect?.();
    };

    window.addAvatar = () => {
        const inp = document.getElementById('newAvatarIdInput') as HTMLInputElement | null;
        const raw = (inp?.value || '').trim();
        const id = (raw || `AV${window.config.avatars.length + 1}`).toUpperCase();
        window.config.avatars.push({
            id,
            name: raw ? raw : `Character ${window.config.avatars.length + 1}`,
            url: '',
            color: PRESET_COLORS[window.config.avatars.length % PRESET_COLORS.length]
        });
        if (inp) inp.value = '';
        window.renderAvatarAdmin?.();
        window.autoSave?.();
    };

    // GALLERY MODAL
    const getGalleryTargetInfo = (target: any) => {
        if (typeof target === 'string') {
            const labels: Record<string, string> = {
                globalBgInput: 'Global Background URL',
                pageBg: 'Scene Background URL',
                pageImage: 'Scene Illustration URL',
                puzzleImageVal: 'Puzzle Image URL',
                arMarkerUrl: 'AR Target Image URL',
                arOverlayUrl: 'AR Floating Overlay URL'
            };
            const el = document.getElementById(target) as HTMLInputElement | null;
            return {
                label: labels[target] || 'Target field',
                currentUrl: (el?.value || '').trim()
            };
        }
        if (target?.type === 'avatar') {
            const av = window.config?.avatars?.[target.index];
            return {
                label: av ? `Avatar (${av.name || av.id})` : 'Avatar Image',
                currentUrl: (av?.url || '').trim()
            };
        }
        if (target?.type === 'reward') {
            const r = window.config?.storyPages?.[window.currentIdx]?.rewards?.[target.index];
            return {
                label: r ? `Item (${r.name})` : 'Item Image',
                currentUrl: (r?.url || '').trim()
            };
        }
        if (target?.type === 'combination') {
            const c = window.config?.itemCombinations?.[target.index];
            return {
                label: c ? `Combined Item (${c.resultName || 'Result'})` : 'Combined Item',
                currentUrl: (c?.resultUrl || '').trim()
            };
        }
        return { label: 'Target field', currentUrl: '' };
    };

    const selectStudioGalleryImage = (url: string) => {
        if (!activeGalleryTarget) return;
        if (typeof activeGalleryTarget === 'string') {
            const el = document.getElementById(activeGalleryTarget) as HTMLInputElement | null;
            if (el) el.value = url;
            window.autoSave?.();
        } else if (activeGalleryTarget.type === 'avatar') {
            const av = window.config?.avatars?.[activeGalleryTarget.index];
            if (av) {
                av.url = url;
                window.renderAvatarAdmin?.();
                window.autoSave?.();
            }
        } else if (activeGalleryTarget.type === 'reward') {
            const reward = window.config?.storyPages?.[window.currentIdx]?.rewards?.[activeGalleryTarget.index];
            if (reward) {
                reward.url = url;
                window.renderRewardsEditor?.();
                window.renderItemUseEditor?.();
                window.renderItemCombinationsEditor?.();
                window.autoSave?.();
            }
        } else if (activeGalleryTarget.type === 'combination') {
            const comb = window.config?.itemCombinations?.[activeGalleryTarget.index];
            if (comb) {
                comb.resultUrl = url;
                window.renderItemCombinationsEditor?.();
                window.renderItemUseEditor?.();
                window.autoSave?.();
            }
        }
        window.closeImageGallery?.();
        showToast('Image selected!');
    };

    const buildGalleryCard = (item: GalleryEntry, currentUrl: string) => {
        const isSelected = Boolean(currentUrl && item.url === currentUrl);
        const card = document.createElement('button');
        card.type = 'button';
        card.title = item.url;
        card.className = `group text-left bg-white rounded-xl overflow-hidden border transition-all flex flex-col hover:border-violet-500 active:scale-[0.98] shadow-xs ${
            isSelected ? 'border-violet-600 ring-2 ring-violet-500/30' : 'border-slate-200'
        }`;
        card.onclick = () => selectStudioGalleryImage(item.url);

        const thumbBox = document.createElement('div');
        thumbBox.className = 'relative w-full aspect-[4/3] shrink-0 bg-slate-100 overflow-hidden flex items-center justify-center';
        const img = document.createElement('img');
        img.src = item.url;
        img.alt = item.primaryLabel;
        img.loading = 'lazy';
        img.className = 'w-full h-full object-cover group-hover:scale-105 transition-transform duration-200';
        const fallback = document.createElement('div');
        fallback.className = 'hidden absolute inset-0 flex-col items-center justify-center bg-slate-100 text-slate-400 p-2 text-center';
        fallback.innerHTML = '<i class="fas fa-image text-xl mb-1"></i><span class="text-[9px] uppercase font-bold">Preview N/A</span>';
        img.onerror = () => {
            img.classList.add('hidden');
            fallback.classList.remove('hidden');
            fallback.classList.add('flex');
        };
        thumbBox.append(img, fallback);

        if (isSelected) {
            const badge = document.createElement('span');
            badge.className = 'absolute top-1.5 right-1.5 bg-violet-600 text-white text-[8px] font-black uppercase px-1.5 py-0.5 rounded shadow';
            badge.textContent = 'Selected';
            thumbBox.appendChild(badge);
        }

        const meta = document.createElement('div');
        meta.className = 'p-2 shrink-0 flex flex-col gap-0.5 bg-white border-t border-slate-100';
        const titleEl = document.createElement('div');
        titleEl.className = 'text-[10px] font-bold text-slate-900 truncate';
        titleEl.textContent = item.primarySourceTitle;
        const labelEl = document.createElement('div');
        labelEl.className = 'text-[9px] text-violet-600 truncate font-semibold';
        labelEl.textContent =
            item.sourceTitles.length > 1 ? `${item.primaryLabel} · +${item.sourceTitles.length - 1}` : item.primaryLabel;
        meta.append(titleEl, labelEl);

        card.append(thumbBox, meta);
        return card;
    };

    const syncGalleryFooter = () => {
        const countEl = document.getElementById('studio-gallery-count');
        const loadMoreBtn = document.getElementById('studio-gallery-load-more');
        const remaining = Math.max(0, filteredGalleryItems.length - renderedGalleryCount);
        if (countEl) {
            countEl.textContent =
                remaining > 0
                    ? `${renderedGalleryCount} / ${filteredGalleryItems.length} images`
                    : `${filteredGalleryItems.length} ${filteredGalleryItems.length === 1 ? 'image' : 'images'}`;
        }
        if (loadMoreBtn) {
            if (remaining > 0) {
                loadMoreBtn.classList.remove('hidden');
                const batch = Math.min(DEFAULT_GALLERY_PAGE_SIZE, remaining);
                loadMoreBtn.textContent = `Load More (+${batch})`;
            } else {
                loadMoreBtn.classList.add('hidden');
            }
        }
    };

    window.loadMoreStudioImageGallery = () => {
        const grid = document.getElementById('studio-gallery-grid');
        if (!grid || renderedGalleryCount >= filteredGalleryItems.length) return;
        const slice = filteredGalleryItems.slice(renderedGalleryCount, renderedGalleryCount + DEFAULT_GALLERY_PAGE_SIZE);
        const { currentUrl } = getGalleryTargetInfo(activeGalleryTarget);
        const frag = document.createDocumentFragment();
        slice.forEach((item) => frag.appendChild(buildGalleryCard(item, currentUrl)));
        grid.appendChild(frag);
        renderedGalleryCount += slice.length;
        syncGalleryFooter();
    };

    window.filterStudioImageGallery = () => {
        const grid = document.getElementById('studio-gallery-grid');
        const searchEl = document.getElementById('studio-gallery-search') as HTMLInputElement | null;
        const catEl = document.getElementById('studio-gallery-category') as HTMLSelectElement | null;
        if (!grid) return;

        if (!grid.dataset.scrollBound) {
            grid.dataset.scrollBound = '1';
            grid.addEventListener('scroll', () => {
                if (
                    renderedGalleryCount < filteredGalleryItems.length &&
                    grid.scrollTop + grid.clientHeight >= grid.scrollHeight - 140
                ) {
                    window.loadMoreStudioImageGallery?.();
                }
            });
            grid.addEventListener(
                'wheel',
                (e) => {
                    if (
                        e.deltaY > 0 &&
                        renderedGalleryCount < filteredGalleryItems.length &&
                        grid.scrollTop + grid.clientHeight >= grid.scrollHeight - 140 &&
                        Date.now() - lastGalleryWheelLoadAt > 250
                    ) {
                        lastGalleryWheelLoadAt = Date.now();
                        window.loadMoreStudioImageGallery?.();
                    }
                },
                { passive: true }
            );
        }

        filteredGalleryItems = filterGalleryImages(activeGalleryItems, searchEl?.value || '', catEl?.value || 'all');
        renderedGalleryCount = 0;
        grid.innerHTML = '';
        grid.scrollTop = 0;

        if (activeGalleryItems.length === 0) {
            grid.innerHTML =
                '<div class="col-span-full text-center py-10 px-4 text-slate-500 text-xs"><i class="fas fa-photo-film text-3xl text-slate-300 mb-3 block"></i><p class="font-bold text-slate-700 mb-1">No saved images found yet</p><p>Any image URLs added to your adventures will appear here for quick reuse.</p></div>';
            syncGalleryFooter();
            return;
        }
        if (filteredGalleryItems.length === 0) {
            grid.innerHTML =
                '<div class="col-span-full text-center py-10 px-4 text-slate-500 text-xs"><i class="fas fa-filter text-2xl text-slate-300 mb-2 block"></i><p>No images match your current search or filter.</p></div>';
            syncGalleryFooter();
            return;
        }
        window.loadMoreStudioImageGallery?.();
    };

    window.openImageGallery = async (target: any) => {
        if (document.getElementById('studio-view')?.style.display === 'block') {
            window.autoSave?.();
        }
        activeGalleryTarget = target;
        const modal = document.getElementById('studio-image-gallery-modal');
        const labelEl = document.getElementById('studio-gallery-target-label');
        const searchEl = document.getElementById('studio-gallery-search') as HTMLInputElement | null;
        const catEl = document.getElementById('studio-gallery-category') as HTMLSelectElement | null;
        if (!modal) return;

        const { label } = getGalleryTargetInfo(target);
        if (labelEl) labelEl.textContent = label;
        if (searchEl) searchEl.value = '';
        if (catEl) catEl.value = 'all';

        const uid = state.currentUser?.uid || window.config?.authorId || '';
        activeGalleryItems = collectUserImageGallery({
            currentConfig: window.config,
            userSavesConfigs: state.lastUserSaveConfig ? [state.lastUserSaveConfig] : [],
            publishedGames: state.publishedGamesData,
            userUid: uid
        });

        window.filterStudioImageGallery?.();
        modal.classList.remove('hidden');
        modal.style.display = 'flex';
        pushBackTrapState(undefined, 'image_gallery');

        if (state.publishedGamesData.length === 0 && state.currentUser && !state.currentUser.isAnonymous) {
            try {
                const snap = await getDocs(collection(db, 'artifacts', appId, 'public', 'data', 'publishedGames'));
                if (!snap.empty) {
                    state.publishedGamesData = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
                    if (modal.style.display === 'flex') {
                        activeGalleryItems = collectUserImageGallery({
                            currentConfig: window.config,
                            userSavesConfigs: state.lastUserSaveConfig ? [state.lastUserSaveConfig] : [],
                            publishedGames: state.publishedGamesData,
                            userUid: uid
                        });
                        window.filterStudioImageGallery?.();
                    }
                }
            } catch {
                // ignore
            }
        }
    };

    window.closeImageGallery = () => {
        const modal = document.getElementById('studio-image-gallery-modal');
        if (modal) {
            modal.style.display = 'none';
            modal.classList.add('hidden');
        }
        activeGalleryTarget = null;
        filteredGalleryItems = [];
        renderedGalleryCount = 0;
    };

    // STUDIO MAP PICKER
    const syncStudioMapCoordsLabel = () => {
        const el = document.getElementById('studio-map-coords');
        if (!el || !state.studioMapInstance) return;
        const c = state.studioMapInstance.getCenter();
        el.textContent = `${c.lat.toFixed(5)}, ${c.lng.toFixed(5)}`;
    };

    window.updateStudioMapUserMarker = () => {
        if (!state.studioMapInstance || !state.userPos) return;
        if (!state.studioUserMarker) {
            state.studioUserMarker = L.marker([state.userPos.lat, state.userPos.lng], {
                icon: L.divIcon({
                    className: 'user-pos-marker',
                    html: '<div class="user-pulse" style="width:16px;height:16px;background:#0891b2;border-radius:50%;border:2px solid #fff;"></div>',
                    iconSize: [16, 16],
                    iconAnchor: [8, 8]
                }),
                zIndexOffset: 1000
            }).addTo(state.studioMapInstance);
        } else {
            state.studioUserMarker.setLatLng([state.userPos.lat, state.userPos.lng]);
        }
    };

    window.openStudioMap = () => {
        const modal = document.getElementById('studio-map-modal');
        if (!modal) return;
        modal.classList.remove('hidden');
        modal.style.display = 'flex';
        pushBackTrapState('studio', 'studio_map');

        const lat = (document.getElementById('targetLat') as HTMLInputElement | null)?.value;
        const lng = (document.getElementById('targetLng') as HTMLInputElement | null)?.value;

        const initMap = (lt: number, lg: number, doZoomToUser: boolean) => {
            if (!state.studioMapInstance) {
                state.studioLayers.light = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                    maxNativeZoom: 19,
                    maxZoom: 22
                });
                state.studioLayers.satellite = L.tileLayer('https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}', {
                    maxNativeZoom: 20,
                    maxZoom: 22
                });
                state.studioLayers.dark = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                    maxNativeZoom: 19,
                    maxZoom: 22,
                    className: 'map-dark-tiles'
                });
                state.studioMapInstance = L.map('studio-map-container', {
                    layers: [state.studioLayers[state.currentStudioLayer]],
                    zoomControl: false
                });
                L.control.zoom({ position: 'topright' }).addTo(state.studioMapInstance);
                state.studioMapInstance.on('move', syncStudioMapCoordsLabel);
                state.studioMapInstance.on('click', (e: any) => state.studioMapInstance?.panTo(e.latlng));
            }
            setTimeout(() => {
                state.studioMapInstance.invalidateSize();
                if (doZoomToUser && state.userPos) {
                    state.studioMapInstance.setView([state.userPos.lat, state.userPos.lng], 17);
                } else {
                    state.studioMapInstance.setView([lt, lg], 16);
                }
                syncStudioMapCoordsLabel();
                window.updateStudioMapUserMarker?.();
            }, 100);
        };

        if (lat && lng && Number.isFinite(parseFloat(lat)) && Number.isFinite(parseFloat(lng))) {
            initMap(parseFloat(lat), parseFloat(lng), false);
        } else if (state.userPos) {
            initMap(state.userPos.lat, state.userPos.lng, true);
        } else if (navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(
                (pos) => initMap(pos.coords.latitude, pos.coords.longitude, true),
                () => initMap(47.4979, 19.0402, false)
            );
        } else {
            initMap(47.4979, 19.0402, false);
        }
    };

    window.toggleStudioMapLayer = () => {
        if (!state.studioMapInstance) return;
        const btn = document.getElementById('studio-map-layer-toggle-btn');
        state.studioMapInstance.removeLayer(state.studioLayers[state.currentStudioLayer]);
        if (state.currentStudioLayer === 'light') {
            state.currentStudioLayer = 'satellite';
            if (btn) btn.innerHTML = '<i class="fas fa-moon text-base"></i>';
        } else if (state.currentStudioLayer === 'satellite') {
            state.currentStudioLayer = 'dark';
            if (btn) btn.innerHTML = '<i class="fas fa-sun text-base"></i>';
        } else {
            state.currentStudioLayer = 'light';
            if (btn) btn.innerHTML = '<i class="fas fa-satellite text-base"></i>';
        }
        state.studioMapInstance.addLayer(state.studioLayers[state.currentStudioLayer]);
    };

    window.closeStudioMap = () => {
        const modal = document.getElementById('studio-map-modal');
        if (modal) {
            modal.style.display = 'none';
            modal.classList.add('hidden');
        }
    };

    window.confirmStudioMap = () => {
        if (state.studioMapInstance) {
            const pos = state.studioMapInstance.getCenter();
            const latEl = document.getElementById('targetLat') as HTMLInputElement | null;
            const lngEl = document.getElementById('targetLng') as HTMLInputElement | null;
            if (latEl) latEl.value = pos.lat.toFixed(6);
            if (lngEl) lngEl.value = pos.lng.toFixed(6);
            window.autoSave?.();
        }
        window.closeStudioMap?.();
    };

    // ADMIN REAL OBJECT RESET
    window.adminResetRealObject = async () => {
        const p = window.config?.storyPages?.[window.currentIdx];
        if (!p) return;
        if (!state.localRealObjectStates) state.localRealObjectStates = {};
        state.localRealObjectStates[p.id] = false;
        const statusText = document.getElementById('ro-status-text');
        if (statusText) {
            statusText.textContent = 'PRESENT';
            statusText.className = 'text-xs font-bold text-emerald-700';
        }
        if (!isImpersonating() && window.config.cloudId && state.currentUser && !state.currentUser.isAnonymous) {
            try {
                await setDoc(
                    doc(db, 'artifacts', appId, 'public', 'data', 'realObjectStates', `${window.config.cloudId}_${p.id}`),
                    {
                        isMissing: false,
                        resetBy: state.currentUser.uid,
                        resetAt: new Date().toISOString()
                    },
                    { merge: true }
                );
                showToast('Object status reset to Present.');
            } catch {
                showToast('Could not reset status.');
            }
        }
    };

    // SCENE LIST & SORTABLE
    window.renderPageList = () => {
        const l = document.getElementById('pageList');
        if (!l) return;
        l.innerHTML = '';
        const isAdmin = isAdminUser(state.currentUser);
        window.config.storyPages.forEach((p, i) => {
            const adminStatsBtn =
                isAdmin && window.adminShowProgress
                    ? `<button type="button" onclick="event.stopPropagation(); window.showPageStats('${escapePinHtmlAttr(
                          p.id
                      )}')" class="text-cyan-700 hover:text-cyan-900 ml-1" title="Show players who reached here"><i class="fas fa-users bg-cyan-50 p-1 rounded-full border border-cyan-200 text-[10px]"></i></button>`
                    : '';
            const d = document.createElement('div');
            d.className = `page-item ${i === window.currentIdx ? 'selected active' : ''}`;
            d.dataset.id = p.id;
            const rawLabel =
                (p.content || '').trim() ||
                (p.pageType === 'item_use' ? `Use Item${p.requiredItemName ? `: ${p.requiredItemName}` : ''}` : p.pageType || 'Scene');
            d.innerHTML = `<div class="flex items-center gap-2 flex-1 min-w-0 font-bold text-xs text-slate-800"><i class="fas fa-bars handle"></i><span class="truncate">#${i}: ${escapeCommunityHtml(
                rawLabel.substring(0, 22)
            )}</span>${adminStatsBtn}</div><div class="flex gap-1.5 shrink-0"><button type="button" class="text-slate-400 hover:text-slate-700 p-1" onclick="event.stopPropagation(); window.copyPage(${i})"><i class="fas fa-copy text-xs"></i></button><button type="button" class="text-red-500 hover:text-red-700 p-1" onclick="event.stopPropagation(); window.deletePage(${i})"><i class="fas fa-trash text-xs"></i></button></div>`;
            d.onclick = () => window.loadPage?.(i);
            l.appendChild(d);
        });
    };

    window.initSortable = () => {
        const el = document.getElementById('pageList');
        if (!el || typeof Sortable === 'undefined') return;
        if (state.sortableInstance) state.sortableInstance.destroy();
        state.sortableInstance = new Sortable(el, {
            handle: '.handle',
            animation: 150,
            onEnd: () => {
                const cid = window.config.storyPages[window.currentIdx]?.id;
                const domItems = Array.from(el.children) as HTMLElement[];
                window.config.storyPages = domItems
                    .map((item) => window.config.storyPages.find((p) => p.id === item.dataset.id))
                    .filter(Boolean) as any[];
                if (cid) window.currentIdx = Math.max(0, window.config.storyPages.findIndex((p) => p.id === cid));
                window.autoSave?.();
                window.renderPageList?.();
                populateSceneNavigationSelects();
            }
        });
    };

    // LOAD PAGE INTO EDITOR
    window.loadPage = (i: number) => {
        if (!window.config.storyPages[i]) return;
        window.currentIdx = i;
        const p = window.config.storyPages[i];

        const badge = document.getElementById('activePageBadge');
        if (badge) badge.textContent = `#${i}`;

        const setVal = (id: string, v: any) => {
            const el = document.getElementById(id) as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null;
            if (el) el.value = v ?? '';
        };
        const setChecked = (id: string, v: boolean) => {
            const el = document.getElementById(id) as HTMLInputElement | null;
            if (el) el.checked = Boolean(v);
        };

        setVal('pageType', p.pageType || 'story');
        populateAvatarSelect();
        setVal('pageAvatarId', p.avatarId || '');
        setVal('pageContent', p.content || '');
        setVal('pageBg', p.pageBg || '');
        setVal('pageImage', p.pageImage || '');
        populateSceneNavigationSelects();
        setVal('externalUrl', p.externalUrl || '');

        setVal('pagePassword', p.password || '');
        setChecked('allowMultiplePasswordsToggle', Boolean(p.allowMultiplePasswords));
        setVal('pageHints', p.hints || '');
        setVal('qrText', p.qrCode ?? p.qrText ?? '');

        setVal('targetLat', p.targetLat ?? '');
        setVal('targetLng', p.targetLng ?? '');
        setVal('targetRadius', p.targetRadius ?? '30');
        setVal('targetUrl', p.targetUrl || '');

        setVal('arMarkerUrl', p.arMarkerUrl || '');
        setVal('arOverlayUrl', p.arOverlayUrl || '');
        setVal('ringtoneUrl', p.ringtoneUrl || '');
        setVal('voiceUrl', p.voiceUrl || '');
        setChecked('voiceDistortToggle', Boolean(p.voiceDistort));
        setVal('ttsText', p.ttsText || '');

        setVal('mSym1', p.mSym1 ?? '0');
        setVal('mSym2', p.mSym2 ?? '1');
        setVal('mSym3', p.mSym3 ?? '2');
        setVal('mSym4', p.mSym4 ?? '3');
        setVal('machineCode', p.machineCode || '');
        setVal('machineSecret', p.machineSecret || '');

        setVal('pinpadCode', p.pinpadCode || '');
        setVal('pinpadSecret', p.pinpadSecret || '');
        setVal('photoPinpadCode', p.photoPinpadCode || '');

        setVal('morseTextVal', p.morseText || '');
        setVal('morseSecret', p.morseSecret || '');
        window.updateMorsePreview?.();

        setVal('gridlockSize', p.gridlockSize || '8');
        setVal('gridlockSecret', p.gridlockSecret || '');

        setVal('slSym1', p.slSym1 ?? '0');
        setVal('slSym2', p.slSym2 ?? '1');
        setVal('slSym3', p.slSym3 ?? '2');
        setVal('slSym4', p.slSym4 ?? '3');
        setVal('slVal1', p.slVal1 ?? '3');
        setVal('slVal2', p.slVal2 ?? '5');
        setVal('slVal3', p.slVal3 ?? '2');
        setVal('slVal4', p.slVal4 ?? '4');
        setVal('slidersSecret', p.slidersSecret || '');

        setVal('shadeTextVal', p.shadeText || '');
        setVal('clockTimeVal', p.clockTime || '12:00');
        setVal('clockSecret', p.clockSecret || '');
        setVal('puzzleSizeVal', p.puzzleSize || '3');
        setVal('puzzleImageVal', p.puzzleImage || '');
        setVal('puzzleSecret', p.puzzleSecret || '');

        setChecked('isPortalToggle', Boolean(p.isPortal));
        window.populatePortalGames?.();
        setVal('portalTargetSelect', p.portalTargetId || '');
        setVal('portalTargetId', p.portalTargetId || '');

        if (state.studioRealObjectUnsubscribe) {
            state.studioRealObjectUnsubscribe();
            state.studioRealObjectUnsubscribe = null;
        }
        setChecked('isRealObjectToggle', Boolean(p.isRealObject));
        setVal('realObjectName', p.realObjectName || '');
        setVal('realObjectMapUrl', p.realObjectMapUrl || '');
        setVal('realObjectContact', p.realObjectContact || '');

        const roAdmin = document.getElementById('ro-admin-controls');
        const roStatus = document.getElementById('ro-status-text');
        if (roAdmin && roStatus) {
            roAdmin.classList.toggle('hidden', !p.isRealObject);
            if (p.isRealObject && window.config.cloudId) {
                state.studioRealObjectUnsubscribe = onSnapshot(
                    doc(db, 'artifacts', appId, 'public', 'data', 'realObjectStates', `${window.config.cloudId}_${p.id}`),
                    (snap) => {
                        const isMissing = snap.exists() ? Boolean(snap.data()?.isMissing) : false;
                        roStatus.textContent = isMissing ? 'REPORTED MISSING' : 'PRESENT';
                        roStatus.className = isMissing ? 'text-xs font-bold text-red-600' : 'text-xs font-bold text-emerald-700';
                    }
                );
            } else {
                const isMissing = Boolean(state.localRealObjectStates?.[p.id]);
                roStatus.textContent = isMissing ? 'REPORTED MISSING' : 'PRESENT';
                roStatus.className = isMissing ? 'text-xs font-bold text-red-600' : 'text-xs font-bold text-emerald-700';
            }
        }

        window.toggleConfigs?.();
        window.renderRewardsEditor?.();
        window.renderVisibilityToggles?.();
        window.renderAvatarQuickSelect?.();
        window.renderPageList?.();
        window.updateSimulator?.();
    };

    window.addTag = (tag?: string) => {
        const inp = document.getElementById('newTagInput') as HTMLInputElement | null;
        const val = (tag || inp?.value || '').trim();
        if (val && !window.config.tags.includes(val)) {
            window.config.tags.push(val);
            window.renderTags?.();
            window.autoSave?.();
        }
        if (!tag && inp) inp.value = '';
    };

    window.renderTags = () => {
        const list = document.getElementById('tagsList');
        if (list) {
            list.innerHTML = '';
            window.config.tags.forEach((t, i) => {
                const chip = document.createElement('span');
                chip.className =
                    'bg-violet-50 text-violet-700 border border-violet-200 px-2.5 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1.5';
                chip.innerHTML = `${escapeCommunityHtml(t)} <button type="button" class="text-violet-400 hover:text-red-600"><i class="fas fa-times"></i></button>`;
                chip.querySelector('button')?.addEventListener('click', () => {
                    window.config.tags.splice(i, 1);
                    window.renderTags?.();
                    window.autoSave?.();
                });
                list.appendChild(chip);
            });
        }
        const sugg = document.getElementById('globalTagSuggestions');
        if (sugg) {
            sugg.innerHTML = '';
            Array.from(new Set(['Mystery', 'Adventure', 'Outdoor', 'Indoor', 'Team Building', 'Family'])).forEach((t) => {
                if (!window.config.tags.includes(t)) {
                    const btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = 'text-[10px] font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 px-2 py-0.5 rounded-md border border-slate-200';
                    btn.textContent = `+ ${t}`;
                    btn.onclick = () => window.addTag?.(t);
                    sugg.appendChild(btn);
                }
            });
        }
    };

    window.refreshUI = () => {
        window.syncMapPinTypeOptions?.();
        const setVal = (id: string, v: any) => {
            const el = document.getElementById(id) as HTMLInputElement | HTMLSelectElement | null;
            if (el) el.value = v ?? '';
        };
        const setChecked = (id: string, v: boolean) => {
            const el = document.getElementById(id) as HTMLInputElement | null;
            if (el) el.checked = Boolean(v);
        };
        setVal('adminAuthorInput', window.config.authorOverride || '');
        setVal('appTitleInput', window.config.appTitle || '');
        setVal('globalBgInput', window.config.globalBg || '');
        setVal('mapPinTypeInput', resolveEditableMapPinType(window.config.mapPinType, state.currentUser));
        const amt = normalizeSecretMoneyAmount(window.config.secretMoneyAmount);
        setVal('secretMoneyAmountInput', amt > 0 ? String(amt) : '');
        setVal('secretMoneyCurrencySelect', normalizeSecretMoneyCurrency(window.config.secretMoneyCurrency));
        window.syncSecretMoneyRewardFields?.();

        setChecked('liveMapToggle', Boolean(window.config.liveMap));
        setChecked('isPrivateToggle', Boolean(window.config.isPrivate));
        setChecked('showSpeakerNameToggle', window.config.showSpeakerName !== false);

        if (!Array.isArray(window.config.tags)) window.config.tags = [];
        if (!Array.isArray(window.config.avatars)) window.config.avatars = [];
        if (!Array.isArray(window.config.itemCombinations)) window.config.itemCombinations = [];
        if (!Array.isArray(window.config.storyPages) || window.config.storyPages.length === 0) {
            window.config.storyPages = [createDefaultStoryPage()];
        }

        window.renderTags?.();
        window.currentIdx = Math.min(window.currentIdx || 0, Math.max(0, window.config.storyPages.length - 1));
        window.renderAvatarAdmin?.();
        window.renderItemCombinationsEditor?.();
        window.loadPage?.(window.currentIdx);
        window.initSortable?.();
    };

    window.addPage = () => {
        window.config.storyPages.push(createDefaultStoryPage());
        window.currentIdx = window.config.storyPages.length - 1;
        window.refreshUI?.();
        window.autoSave?.();
    };

    window.copyPage = (idxArg?: number) => {
        const targetIdx = typeof idxArg === 'number' ? idxArg : window.currentIdx;
        if (document.getElementById('studio-view')?.style.display === 'block') {
            window.autoSave?.();
        }
        const cloned = cloneStoryPage(window.config?.storyPages?.[targetIdx]);
        if (!cloned) return;
        window.config.storyPages.splice(targetIdx + 1, 0, cloned);
        window.currentIdx = targetIdx + 1;
        window.refreshUI?.();
        try {
            localStorage.setItem('KALAND_STUDIO_V13', JSON.stringify(window.config));
        } catch {
            // ignore
        }
        if (state.cloudSaveDebounce) clearTimeout(state.cloudSaveDebounce);
        state.cloudSaveDebounce = setTimeout(() => window.saveGame?.(), 1000);
        showToast('Scene duplicated!');
    };

    window.deletePage = (idxArg?: number) => {
        const targetIdx = typeof idxArg === 'number' ? idxArg : window.currentIdx;
        openConfirmModal('Delete Scene?', 'Are you sure you want to delete this scene?', 'trash', () => {
            window.config.storyPages.splice(targetIdx, 1);
            if (window.config.storyPages.length === 0) window.config.storyPages.push(createDefaultStoryPage());
            if (window.currentIdx >= window.config.storyPages.length) {
                window.currentIdx = Math.max(0, window.config.storyPages.length - 1);
            } else if (window.currentIdx > targetIdx) {
                window.currentIdx--;
            }
            window.refreshUI?.();
            window.autoSave?.();
        });
    };

    window.splitTextToPages = () => {
        const p = window.config.storyPages[window.currentIdx];
        if (!p || p.pageType !== 'story') {
            showToast('Only Story Dialogue scenes can be split.');
            return;
        }
        const text = ((document.getElementById('pageContent') as HTMLTextAreaElement | null)?.value || '').trim();
        if (!text) return;
        const parts = text.split(/([.!?]+["']?(?:\s+|$))/);
        const sentences: string[] = [];
        let current = '';
        for (let i = 0; i < parts.length; i += 2) {
            current += parts[i] + (parts[i + 1] || '');
            if (i + 2 < parts.length) {
                const nextPart = parts[i + 2].trim();
                if (/^[A-ZÁÉÍÓÖŐÚÜŰ"']/.test(nextPart)) {
                    sentences.push(current.trim());
                    current = '';
                }
            }
        }
        if (current.trim()) sentences.push(current.trim());
        if (sentences.length <= 1) {
            showToast('Not enough sentences to split.');
            return;
        }
        openConfirmModal('Split Text', `Split this text into ${sentences.length} sequential scenes?`, 'cut', () => {
            p.content = sentences[0];
            p.nextPageId = null;
            p.prevPageId = null;
            for (let i = 1; i < sentences.length; i++) {
                window.config.storyPages.splice(window.currentIdx + i, 0, {
                    ...createDefaultStoryPage(),
                    content: sentences[i],
                    avatarId: p.avatarId || null,
                    pageBg: p.pageBg || ''
                });
            }
            window.refreshUI?.();
            window.autoSave?.();
            showToast('Text split into scenes!');
        });
    };

    window.newGame = () => {
        openConfirmModal('New Adventure', 'Start a fresh adventure? Unsaved draft changes will be replaced.', 'file', () => {
            window.config = createFreshDefaultConfig();
            window.currentIdx = 0;
            const tagInput = document.getElementById('newTagInput') as HTMLInputElement | null;
            if (tagInput) tagInput.value = '';
            window.refreshUI?.();
            try {
                localStorage.setItem('KALAND_STUDIO_V13', JSON.stringify(window.config));
            } catch {
                // ignore
            }
            if (state.cloudSaveDebounce) clearTimeout(state.cloudSaveDebounce);
            state.cloudSaveDebounce = setTimeout(() => window.saveGame?.(), 1000);
        });
    };

    window.importGame = () => {
        document.getElementById('kaland-import-input')?.remove();
        const input = document.createElement('input');
        input.id = 'kaland-import-input';
        input.type = 'file';
        input.accept = '.json,application/json,text/json';
        input.style.display = 'none';
        document.body.appendChild(input);
        input.onchange = (e: any) => {
            const file = e.target?.files?.[0];
            input.remove();
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (ev) => {
                try {
                    const imported = parseImportedGameJson(String(ev.target?.result ?? ''));
                    if (imported) {
                        if (state.cloudSaveDebounce) clearTimeout(state.cloudSaveDebounce);
                        window.config = imported;
                        window.currentIdx = 0;
                        window.refreshUI?.();
                        localStorage.setItem('KALAND_STUDIO_V13', JSON.stringify(window.config));
                        state.cloudSaveDebounce = setTimeout(() => window.saveGame?.(), 300);
                        showToast('Import successful!');
                    } else {
                        showToast('Invalid JSON format.');
                    }
                } catch {
                    showToast('Error importing file.');
                }
            };
            reader.onerror = () => showToast('Error reading file.');
            reader.readAsText(file);
        };
        input.click();
    };

    window.exportGame = () => {
        try {
            if (document.getElementById('studio-view')?.style.display === 'block') {
                window.autoSave?.();
            }
            const jsonPayload = JSON.stringify(window.config, null, 2);
            const blob = new Blob([jsonPayload], { type: 'application/json;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.style.display = 'none';
            a.href = url;
            a.download = sanitizeExportFilename(window.config?.appTitle);
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 10000);
            showToast('Export started!');
        } catch {
            showToast('Error exporting game.');
        }
    };

    window.publishGame = async () => {
        if (isImpersonating()) {
            showToast('Megtekintés mint módban nem publikálható.');
            return;
        }
        const u = state.currentUser;
        if (!u || u.isAnonymous) {
            showToast('Login required to publish!');
            window.login?.();
            return;
        }
        if (document.getElementById('studio-view')?.style.display === 'block') {
            window.autoSave?.();
        }
        const ind = document.getElementById('save-indicator');
        if (ind) ind.classList.remove('hidden');
        try {
            const admin = isAdminUser(u);
            const finalAuthor = admin && window.config.authorOverride ? window.config.authorOverride : state.userNickname || 'Anonymous';
            applyEditableSecretMoneyConfig(window.config, {
                pinType: window.config.mapPinType,
                amount: window.config.secretMoneyAmount,
                currency: window.config.secretMoneyCurrency,
                user: u
            });
            window.config.authorId = u.uid;
            const toggleEl = document.getElementById('isPrivateToggle') as HTMLInputElement | null;
            const isPrivate = Boolean(toggleEl ? toggleEl.checked : window.config.isPrivate);
            window.config.isPrivate = isPrivate;

            const { allowedUids, blockedUids } = normalizeSecretMoneyAccessLists(window.config);
            const isSecretPin = normalizeMapPinType(window.config.mapPinType) === 'secret_money';
            const gameData = {
                title: window.config.appTitle || 'Untitled Adventure',
                author: finalAuthor,
                authorId: u.uid,
                config: window.config,
                isPrivate,
                secretMoneyAllowedUids: isSecretPin ? allowedUids : [],
                secretMoneyBlockedUids: isSecretPin ? blockedUids : [],
                updatedAt: new Date().toISOString()
            };

            if (!window.config.cloudId) {
                const newDoc = doc(collection(db, 'artifacts', appId, 'public', 'data', 'publishedGames'));
                window.config.cloudId = newDoc.id;
                await setDoc(newDoc, gameData);
            } else {
                await setDoc(
                    doc(db, 'artifacts', appId, 'public', 'data', 'publishedGames', window.config.cloudId),
                    gameData,
                    { merge: true }
                );
            }
            window.autoSave?.();
            showToast(isPrivate ? 'Published as Private!' : 'Published successfully!');
        } catch {
            showToast('Error publishing game.');
        }
        if (ind) setTimeout(() => ind.classList.add('hidden'), 1200);
    };

    window.toggleAdminProgress = () => {
        window.adminShowProgress = !window.adminShowProgress;
        const btn = document.getElementById('admin-progress-btn');
        if (btn) {
            btn.textContent = window.adminShowProgress ? 'Stage Counts: ON' : 'Stage Counts: OFF';
            btn.className = window.adminShowProgress
                ? 'px-2.5 py-1 rounded-lg bg-cyan-600 border border-cyan-700 text-white text-[10px] font-bold uppercase'
                : 'px-2.5 py-1 rounded-lg bg-white border border-red-200 text-red-700 text-[10px] font-bold uppercase';
        }
        window.renderPageList?.();
    };

    window.showPageStats = async (pageId: string) => {
        const modal = document.getElementById('page-stats-modal');
        const list = document.getElementById('page-stats-list');
        if (!modal || !list) return;
        modal.classList.remove('hidden');
        modal.style.display = 'flex';
        pushBackTrapState(undefined, 'page_stats');
        list.innerHTML = '<div class="text-center text-slate-500 text-xs py-6">Fetching explorers...</div>';

        await window.fetchLeaderboardForStats?.();
        const players = state.cachedLeaderboard.filter(
            (p) => (p.visitedGlobal && p.visitedGlobal.includes(pageId)) || (p.solvedGlobal && p.solvedGlobal.includes(pageId))
        );
        list.innerHTML = '';
        if (players.length === 0) {
            list.innerHTML = '<div class="text-center text-slate-500 text-xs italic py-6">No explorers have reached this stage yet.</div>';
            return;
        }
        players.forEach((p) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className =
                'w-full flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-left transition-all';
            const fallback = `https://ui-avatars.com/api/?name=${encodeURIComponent(p.name || 'A')}&background=f1f5f9&color=7c3aed`;
            btn.innerHTML = `<img src="${escapePinHtmlAttr(
                p.photoURL || fallback
            )}" class="w-9 h-9 rounded-full object-cover border border-slate-200 bg-white"><span class="text-xs font-bold text-slate-900 truncate">${escapeCommunityHtml(
                p.name || 'Anonymous'
            )}</span>`;
            btn.onclick = () => {
                modal.style.display = 'none';
                modal.classList.add('hidden');
                window.showUserProfile?.(p);
            };
            list.appendChild(btn);
        });
    };

    // MOBILE SIMULATOR
    window.simReset = () => {
        window.loadPage?.(0);
    };

    window.simToggleInventory = () => {
        const inv = document.getElementById('sim-inventory-overlay');
        if (!inv) return;
        const willOpen = inv.style.display !== 'flex';
        inv.style.display = willOpen ? 'flex' : 'none';
        if (willOpen) {
            window.simRenderInventory?.();
            pushBackTrapState('studio', 'sim_inventory');
        }
    };

    window.simCloseMap = () => {
        const el = document.getElementById('sim-internal-map-screen');
        if (el) {
            el.style.display = 'none';
            el.classList.add('hidden');
        }
    };

    window.simRenderInventory = () => {
        const list = document.getElementById('sim-inv-list');
        if (!list) return;
        list.innerHTML = '';
        let currentInv: any[] = [];
        for (let i = 0; i <= window.currentIdx; i++) {
            const pg = window.config.storyPages[i];
            if (!pg) continue;
            pg.rewards?.forEach((r) => {
                if (r.name) {
                    const rNorm = normalizeItemName(r.name);
                    const isHidden = pg.hiddenItems?.some((h) => normalizeItemName(h) === rNorm);
                    if (!isHidden && !currentInv.some((it) => normalizeItemName(it.name) === rNorm)) currentInv.push(r);
                }
            });
            pg.hiddenItems?.forEach((h) => {
                const hNorm = normalizeItemName(h);
                currentInv = currentInv.filter((it) => normalizeItemName(it.name) !== hNorm);
            });
            if (i < window.currentIdx && pg.pageType === 'item_use' && pg.requiredItemName) {
                currentInv = consumeUsedItemAndComponentsFromInventory(
                    currentInv,
                    pg.requiredItemName,
                    window.config?.itemCombinations
                ).inventory;
            }
        }
        if (currentInv.length === 0) {
            list.innerHTML = '<div class="text-slate-500 text-xs mt-10 col-span-2 text-center font-bold uppercase">Backpack is empty.</div>';
            return;
        }
        currentInv.forEach((item) => {
            const card = document.createElement('div');
            card.className = 'p-item-card !p-2.5 !min-h-[84px]';
            if (item.url) {
                card.innerHTML = `<img src="${escapePinHtmlAttr(item.url)}" class="max-h-[56px] w-full object-contain rounded">`;
            } else {
                card.innerHTML = `<div class="text-3xl leading-none">${escapeCommunityHtml(item.icon || '📦')}</div><div class="text-[9px] text-slate-600 font-bold uppercase truncate w-full">${escapeCommunityHtml(
                    item.name
                )}</div>`;
            }
            list.appendChild(card);
        });
    };

    window.updateSimMapUserMarker = () => {
        if (!state.simMapInstance || !state.userPos) return;
        if (!window.simUserMarker) {
            window.simUserMarker = L.marker([state.userPos.lat, state.userPos.lng], {
                icon: L.divIcon({
                    className: 'user-pos-marker',
                    html: '<div class="user-pulse" style="width:14px;height:14px;background:#0891b2;border-radius:50%;border:2px solid #fff;"></div>',
                    iconSize: [14, 14],
                    iconAnchor: [7, 7]
                }),
                zIndexOffset: 1000
            }).addTo(state.simMapInstance);
        } else {
            window.simUserMarker.setLatLng([state.userPos.lat, state.userPos.lng]);
        }
    };

    window.simOpenMap = () => {
        let activeTarget: { lat: number; lng: number } | null = null;
        let activeFallback: string | null = null;
        let traceIdx = window.currentIdx;
        while (traceIdx >= 0) {
            const trPage = window.config.storyPages[traceIdx];
            if (trPage && trPage.pageType === 'gps') {
                if (trPage.targetLat && trPage.targetLng) {
                    activeTarget = { lat: parseFloat(String(trPage.targetLat)), lng: parseFloat(String(trPage.targetLng)) };
                }
                if (trPage.targetUrl && String(trPage.targetUrl).trim() !== '') {
                    activeFallback = String(trPage.targetUrl);
                } else if (activeTarget) {
                    activeFallback = `https://www.google.com/maps?q=${trPage.targetLat},${trPage.targetLng}`;
                }
                break;
            }
            if (trPage && trPage.prevPageId) {
                const prevIdx = getPageIdxById(trPage.prevPageId);
                traceIdx = prevIdx !== null ? prevIdx : traceIdx - 1;
            } else {
                traceIdx--;
            }
        }
        if (activeTarget && !Number.isNaN(activeTarget.lat) && !Number.isNaN(activeTarget.lng)) {
            const el = document.getElementById('sim-internal-map-screen');
            if (el) {
                el.classList.remove('hidden');
                el.style.display = 'flex';
            }
            pushBackTrapState('studio', 'sim_map');
            if (!state.simMapInstance) {
                state.simMapInstance = L.map('sim-leaflet-map', {
                    layers: [L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png')],
                    zoomControl: false
                });
                L.control.zoom({ position: 'bottomleft' }).addTo(state.simMapInstance);
            }
            setTimeout(() => state.simMapInstance.invalidateSize(), 100);
            if (!state.simTargetMarker) {
                state.simTargetMarker = L.marker([activeTarget.lat, activeTarget.lng], {
                    icon: L.divIcon({
                        className: 'custom-pin',
                        html: '<div style="width:24px;height:24px;background-color:#f43f5e;border-radius:50%;border:2px solid #fff;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 8px rgba(0,0,0,0.4);color:white;"><i class="fas fa-flag text-[10px]"></i></div>',
                        iconSize: [24, 24],
                        iconAnchor: [12, 24]
                    })
                }).addTo(state.simMapInstance);
            } else {
                state.simTargetMarker.setLatLng([activeTarget.lat, activeTarget.lng]);
            }
            if (state.userPos) {
                state.simMapInstance.fitBounds(
                    L.latLngBounds([state.userPos.lat, state.userPos.lng], [activeTarget.lat, activeTarget.lng]),
                    { padding: [20, 20], maxZoom: 17 }
                );
            } else {
                state.simMapInstance.setView([activeTarget.lat, activeTarget.lng], 16);
            }
            window.updateSimMapUserMarker?.();
        } else if (activeFallback) {
            showToast('No coordinates set; fallback link saved.');
        } else {
            showToast('No active GPS task to show.');
        }
    };

    window.simItemUseBack = () => {
        const p = window.config?.storyPages?.[window.currentIdx];
        if (!p) return;
        window.loadPage?.(getPageIdxById(p.prevPageId) ?? Math.max(0, window.currentIdx - 1));
    };

    window.simItemUseNext = () => {
        const p = window.config?.storyPages?.[window.currentIdx];
        if (!p) return;
        window.loadPage?.(getPageIdxById(p.nextPageId) ?? window.currentIdx + 1);
    };

    window.updateSimulator = () => {
        const p = window.config?.storyPages?.[window.currentIdx];
        if (!p) return;
        const isItemUsePage = p.pageType === 'item_use';
        const simViewport = document.getElementById('sim-viewport');
        const simStandardBox = document.getElementById('sim-standard-box');
        const simBg = document.getElementById('sim-bg') as HTMLImageElement | null;
        if (simBg) {
            simBg.src = p.pageBg || window.config.globalBg || '';
            simBg.style.opacity = isItemUsePage ? '1' : '';
        }
        if (simViewport) simViewport.classList.toggle('p-item-use-fullscreen', isItemUsePage);
        if (simStandardBox) simStandardBox.classList.toggle('hidden', isItemUsePage);

        const itemUseLayer = document.getElementById('sim-item-use-layer');
        if (itemUseLayer) {
            itemUseLayer.classList.toggle('hidden', !isItemUsePage);
            itemUseLayer.classList.toggle('flex', isItemUsePage);
        }
        document.getElementById('sim-item-use-back-wrap')?.classList.toggle('hidden', !isItemUsePage);
        document.getElementById('sim-gps-monitor')?.classList.toggle('hidden', p.pageType !== 'gps');

        const simItemUseIll = document.getElementById('sim-item-use-illustration') as HTMLImageElement | null;
        if (simItemUseIll) {
            if (isItemUsePage && p.pageImage) {
                simItemUseIll.src = p.pageImage;
                simItemUseIll.classList.remove('hidden');
            } else {
                simItemUseIll.classList.add('hidden');
                simItemUseIll.removeAttribute('src');
            }
        }

        const formatted = formatSpeakerStoryText({
            content: p.content || '',
            avatarId: p.avatarId,
            avatars: window.config.avatars,
            showSpeakerName: window.config.showSpeakerName !== false
        });

        const av = document.getElementById('sim-avatar-img') as HTMLImageElement | null;
        if (av) {
            if (formatted.avatarUrl) {
                av.src = formatted.avatarUrl;
                av.classList.remove('hidden');
                av.style.display = 'block';
            } else {
                av.classList.add('hidden');
                av.style.display = 'none';
            }
        }

        const simIll = document.getElementById('sim-illustration') as HTMLImageElement | null;
        if (simIll) {
            if (p.pageImage && p.pageType !== 'call' && p.pageType !== 'splash' && !isItemUsePage) {
                simIll.src = p.pageImage;
                simIll.style.display = 'block';
            } else {
                simIll.style.display = 'none';
            }
        }

        const simText = document.getElementById('sim-text');
        if (simText) {
            if (p.pageType === 'call' || isItemUsePage) {
                simText.innerHTML = '';
            } else if (p.pageType === 'splash') {
                simText.innerHTML = `<div class="text-center p-4 font-bold uppercase text-base mt-6 text-slate-900">${formatted.html}</div>`;
            } else {
                simText.innerHTML = formatted.html;
            }
        }

        const acts = document.getElementById('sim-btns');
        if (!acts) return;
        acts.innerHTML = '';
        if (isItemUsePage) return;

        if (p.hints?.trim() && p.pageType === 'password') {
            const hBtn = document.createElement('button');
            hBtn.type = 'button';
            hBtn.className = 'w-8 h-8 rounded-full border border-amber-300 bg-amber-50 text-amber-700 mx-auto mb-2 flex items-center justify-center text-xs font-bold';
            hBtn.innerHTML = '<i class="fas fa-lightbulb"></i>';
            hBtn.onclick = () => showToast(`Hint: ${p.hints!.split('\n')[0]}`);
            acts.appendChild(hBtn);
        }

        if (p.pageType === 'password') {
            acts.innerHTML +=
                '<input type="text" class="input-style !py-2 !text-sm text-center font-bold mb-2" placeholder="CODE..." disabled><button type="button" class="sim-btn opacity-75">OPEN</button>';
        } else if (p.pageType === 'qr') {
            acts.innerHTML += '<button type="button" class="sim-btn pointer-events-none">SCAN QR</button>';
        } else if (p.pageType === 'ar') {
            acts.innerHTML += '<button type="button" class="sim-btn !bg-blue-600 pointer-events-none"><i class="fas fa-camera mr-1.5"></i>START AR CAMERA</button>';
        } else if (p.pageType === 'ar_mindar') {
            acts.innerHTML += '<button type="button" class="sim-btn !bg-indigo-600 pointer-events-none"><i class="fas fa-vr-cardboard mr-1.5"></i>START AR RECOGNITION</button>';
        } else if (p.pageType === 'pinpad') {
            acts.innerHTML += '<button type="button" class="sim-btn !bg-rose-600 pointer-events-none"><i class="fas fa-th mr-1.5"></i>3D PINPAD</button>';
        } else if (p.pageType === 'machine') {
            acts.innerHTML += '<button type="button" class="sim-btn !bg-slate-700 pointer-events-none"><i class="fas fa-cogs mr-1.5"></i>CODE MACHINE</button>';
        } else if (p.pageType === 'morse') {
            acts.innerHTML += '<button type="button" class="sim-btn !bg-amber-700 pointer-events-none"><i class="fas fa-broadcast-tower mr-1.5"></i>MORSE TELEGRAPH</button>';
        } else if (p.pageType === 'gridlock') {
            acts.innerHTML += '<button type="button" class="sim-btn !bg-stone-700 pointer-events-none"><i class="fas fa-border-all mr-1.5"></i>BUTTON GRID</button>';
        } else if (p.pageType === 'photopinpad') {
            acts.innerHTML += '<button type="button" class="sim-btn !bg-stone-600 pointer-events-none"><i class="fas fa-calculator mr-1.5"></i>KEYPAD</button>';
        } else if (p.pageType === 'sliders') {
            acts.innerHTML += '<button type="button" class="sim-btn !bg-cyan-700 pointer-events-none"><i class="fas fa-sliders-h mr-1.5"></i>SLIDERS PUZZLE</button>';
        } else if (p.pageType === 'shade') {
            acts.innerHTML += '<button type="button" class="sim-btn sim-btn-secondary pointer-events-none"><i class="fas fa-pencil mr-1.5"></i>SHADE PAPER</button>';
        } else if (p.pageType === 'clock') {
            acts.innerHTML += '<button type="button" class="sim-btn !bg-teal-600 pointer-events-none"><i class="fas fa-clock mr-1.5"></i>ANALOG CLOCK</button>';
        } else if (p.pageType === 'puzzle') {
            acts.innerHTML += '<button type="button" class="sim-btn !bg-amber-600 pointer-events-none"><i class="fas fa-puzzle-piece mr-1.5"></i>PUZZLE</button>';
        } else if (p.pageType === 'call') {
            const hasTts = Boolean(p.ttsText && p.ttsText.trim());
            acts.innerHTML += `<div class="w-full py-5 bg-slate-900 border border-slate-700 rounded-xl text-center mb-2 flex flex-col items-center text-white"><p class="text-[9px] text-slate-400 mb-1 tracking-widest uppercase">Incoming Call</p><h3 class="text-base font-bold ${hasTts ? 'mb-1.5' : 'mb-4'}">${escapeCommunityHtml(
                p.content || 'Unknown'
            )}</h3>${
                hasTts ? '<p class="text-[10px] text-violet-300 mb-3 px-2 truncate max-w-full"><i class="fas fa-phone-volume mr-1"></i>TTS Ready</p>' : ''
            }<div class="flex justify-around w-full px-4"><div class="w-9 h-9 rounded-full bg-red-600 flex items-center justify-center"><i class="fas fa-phone-slash text-xs"></i></div><div class="w-9 h-9 rounded-full bg-emerald-500 flex items-center justify-center pulse-soft"><i class="fas fa-phone text-xs"></i></div></div></div>`;
        } else if (p.pageType === 'choice' && p.choices) {
            p.choices.forEach((c) => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'sim-btn mb-1.5';
                btn.style.textTransform = 'none';
                btn.textContent = c.text || 'Choice';
                btn.onclick = () => window.loadPage?.(getPageIdxById(c.targetId) ?? window.currentIdx);
                acts.appendChild(btn);
            });
        }

        const nr = document.createElement('div');
        nr.className = 'flex gap-2 w-full mt-2';
        const bB = document.createElement('button');
        bB.type = 'button';
        bB.className = 'sim-btn sim-btn-secondary flex-1';
        bB.textContent = 'Back';
        bB.onclick = () => window.loadPage?.(getPageIdxById(p.prevPageId) ?? Math.max(0, window.currentIdx - 1));
        nr.appendChild(bB);

        if (p.pageType !== 'choice') {
            const bN = document.createElement('button');
            bN.type = 'button';
            bN.className = 'sim-btn flex-1';
            bN.textContent = 'Next';
            bN.onclick = () => window.loadPage?.(getPageIdxById(p.nextPageId) ?? window.currentIdx + 1);
            nr.appendChild(bN);
        }
        acts.appendChild(nr);
    };

    // Guarded helper in case user opens Studio directly
    if (typeof window.syncViewAsAdminControlsUI === 'undefined') {
        syncEffectiveUserChrome();
        ensureStudioConfigAuthorized();
    }
    void auth;
}
