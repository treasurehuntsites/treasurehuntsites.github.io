import { collection, deleteDoc, doc, getDoc, onSnapshot, query, setDoc, updateDoc, where } from 'firebase/firestore';
import {
    appId,
    createFreshDefaultConfig,
    db,
    ensureStudioConfigAuthorized,
    exitFullScreenIfActive,
    extractCoordsFromGame,
    generateUuid,
    getDistance,
    getEffectivePlayerProgress,
    isImpersonating,
    isRealAdminUser,
    pushBackTrapState,
    resolveNormalizedTempCoords,
    showToast,
    state,
    syncEffectiveUserChrome
} from './engineState';
import {
    buildMapPinPresentation,
    cycleMapPinFilter,
    DEFAULT_FALLBACK_BG,
    escapePinHtmlAttr,
    MAP_PIN_FILTER_LABELS,
    normalizeMapPinType,
    resolveMapPinFilterView,
    resolveSecretMoneyVisibilityForUser,
    shouldShowGameOnCommunityMap
} from '../utils/mapPins';
import {
    normalizeSecretMoneyAccessLists,
    prepareDuplicatedGameConfig,
    setUserSecretMoneyAccess as updateSecretMoneyPlayerAccess
} from '../utils/gameConfig';
import {
    calculateGameProgressStats,
    canManagePublishedGame,
    canViewGameFinishers,
    escapeCommunityHtml,
    filterVisibleCommunityGames,
    getGameCardPlayers,
    isAdminUser,
    isTreasureGloballyFound,
    matchesAuthorFilter,
    normalizeAuthorName,
    sanitizePlayerAvatarUrl
} from '../utils/playerProgress';

const buildCardPlayersInnerLightHtml = (
    { completed, inProgress }: { completed: any[]; inProgress: any[] },
    options: { isSecretMoney?: boolean } = {}
) => {
    if (completed.length === 0 && inProgress.length === 0) return '';
    const renderAvatarButton = (entry: any) => {
        const isCompleted = entry.status === 'completed';
        const safeIdAttr = escapePinHtmlAttr(entry.id);
        const safeNameAttr = escapePinHtmlAttr(entry.name);
        const pctLabel = !isCompleted && entry.progressPct > 0 ? ` (${entry.progressPct}%)` : '';
        const titleText = isCompleted
            ? `Finished by ${entry.name} — View profile`
            : `In progress: ${entry.name}${pctLabel} — View profile`;
        const safeTitleAttr = escapePinHtmlAttr(titleText);
        const fallbackUrl = `https://ui-avatars.com/api/?name=${encodeURIComponent(entry.name)}&background=f1f5f9&color=6d28d9`;
        const imgSrc = escapePinHtmlAttr(entry.photoURL || fallbackUrl);
        const statusClass = isCompleted
            ? 'ring-2 ring-emerald-500/80 hover:ring-cyan-600'
            : 'opacity-55 grayscale ring-1 ring-slate-300 hover:opacity-90 hover:grayscale-0 hover:ring-cyan-500';
        return `<button type="button" data-player-id="${safeIdAttr}" data-player-status="${
            isCompleted ? 'completed' : 'in-progress'
        }" onclick="event.stopPropagation(); if (window.openCardPlayerProfile) window.openCardPlayerProfile(this.dataset.playerId);" class="card-player-profile-btn relative w-7 h-7 rounded-full bg-slate-100 overflow-hidden shadow-xs shrink-0 flex items-center justify-center hover:scale-110 transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-violet-500 ${statusClass}" title="${safeTitleAttr}" aria-label="${safeTitleAttr}"><img src="${imgSrc}" alt="${safeNameAttr}" class="w-full h-full object-cover" onerror="this.style.display='none';if(this.nextElementSibling)this.nextElementSibling.style.display='flex';"><span class="hidden w-full h-full items-center justify-center text-[10px] font-bold text-slate-600 bg-slate-200" aria-hidden="true"><i class="fas fa-user"></i></span></button>`;
    };
    let headerIcon = 'fa-flag-checkered';
    let headerText = '';
    if (completed.length > 0 && inProgress.length === 0) {
        headerText = options.isSecretMoney ? `Found by (${completed.length})` : `Completed by (${completed.length})`;
    } else if (completed.length === 0 && inProgress.length > 0) {
        headerIcon = 'fa-shoe-prints';
        headerText = `In progress (${inProgress.length})`;
    } else {
        headerText = `Completed (${completed.length}) · In progress (${inProgress.length})`;
    }
    const avatarsHtml = [...completed, ...inProgress].map(renderAvatarButton).join('');
    return `<div><div class="text-[10px] text-slate-500 uppercase font-bold mb-1.5 flex items-center gap-1.5"><i class="fas ${headerIcon} text-violet-600" aria-hidden="true"></i><span>${escapePinHtmlAttr(
        headerText
    )}</span></div><div class="flex flex-wrap items-center gap-1.5">${avatarsHtml}</div></div>`;
};

const getPermittedMapGamesWithCoords = (sourceGames: any[]) => {
    if (!Array.isArray(sourceGames)) return [];
    return sourceGames.filter((data) => {
        if (
            !shouldShowGameOnCommunityMap(data, {
                completedRadarIds: state.userCompletedRadarIds,
                unlockedSecretMoneyIds: state.userUnlockedSecretMoneyIds,
                currentUser: state.currentUser
            })
        ) {
            return false;
        }
        return extractCoordsFromGame(data) !== null;
    });
};

const syncMapPinFilterButtonUI = (activeFilter: string, availableOptions: string[] = ['all'], matchingCount = 0) => {
    const btn = document.getElementById('map-pin-filter-btn');
    if (!btn) return;
    const labelEl = document.getElementById('map-pin-filter-label');
    const label = MAP_PIN_FILTER_LABELS[activeFilter] || MAP_PIN_FILTER_LABELS.all || 'All';
    const isActive = activeFilter !== 'all';
    const hasMultiple = Array.isArray(availableOptions) && availableOptions.length > 1;
    btn.classList.toggle('hidden', !hasMultiple && !isActive);
    btn.setAttribute('data-pin-filter', activeFilter);
    btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    btn.setAttribute('title', `Filter pins: ${label}${hasMultiple ? ` (${matchingCount})` : ''}`);

    if (labelEl) {
        labelEl.textContent = hasMultiple ? `${label} (${matchingCount})` : label;
    }
    if (isActive) {
        btn.className =
            'absolute top-4 left-4 z-20 px-4 py-2.5 bg-violet-600 hover:bg-violet-700 text-white rounded-xl font-bold text-xs flex items-center gap-2 shadow-lg border border-violet-500 transition-all active:scale-95';
    } else {
        btn.className = `${
            hasMultiple ? '' : 'hidden '
        }absolute top-4 left-4 z-20 px-4 py-2.5 bg-white/95 hover:bg-white text-slate-800 rounded-xl font-bold text-xs flex items-center gap-2 shadow-lg border border-slate-200 transition-all active:scale-95`;
    }
};

export function initCommunityEngine() {
    // --- DRAWER ---
    const openDrawer = () => {
        const drawer = document.getElementById('side-drawer');
        const overlay = document.getElementById('drawer-overlay');
        if (!drawer || !overlay) return;
        drawer.classList.add('open');
        overlay.classList.add('open');
        pushBackTrapState(undefined, 'side_drawer');
    };
    const closeDrawer = () => {
        document.getElementById('side-drawer')?.classList.remove('open');
        document.getElementById('drawer-overlay')?.classList.remove('open');
    };
    window.openDrawer = openDrawer;
    window.closeDrawer = closeDrawer;
    window.toggleDrawer = () => {
        const drawer = document.getElementById('side-drawer');
        if (drawer?.classList.contains('open')) closeDrawer();
        else openDrawer();
    };

    // --- VIEW & TAB SWITCHING ---
    window.switchView = (v: 'studio' | 'community') => {
        const stu = document.getElementById('studio-view');
        const comm = document.getElementById('community-view');
        const pd = document.getElementById('points-display');
        if (!stu || !comm) return;

        if (v === 'studio') {
            if (!state.currentUser || state.currentUser.isAnonymous) {
                showToast('Login required to use the Studio!');
                window.login?.();
                return;
            }
            const pv = document.getElementById('player-view');
            if (pv && pv.style.display === 'flex' && state.enteredPlayerModeFrom !== 'studio') {
                pv.style.display = 'none';
                window.pStopAllAudio?.();
                if (state.windowRealObjectUnsubscribe) {
                    state.windowRealObjectUnsubscribe();
                    state.windowRealObjectUnsubscribe = null;
                }
                if (state.livePlayersUnsubscribe) {
                    state.livePlayersUnsubscribe();
                    state.livePlayersUnsubscribe = null;
                }
                if (state.playerMapInstance) {
                    Object.values(state.livePlayerMarkers).forEach((m) => state.playerMapInstance.removeLayer(m));
                    state.livePlayerMarkers = {};
                }
                state.currentPlayingGameCoords = null;
                state.lastRadarActivationInfo = null;
                state.lastMoneyClaimResult = null;
                state.lastRewardPopupVisitKey = null;
                window.closeRewardPopup?.();
                if (state.studioConfigBackup) {
                    window.config = state.studioConfigBackup;
                    state.studioConfigBackup = null;
                }
                state.enteredPlayerModeFrom = 'studio';
                exitFullScreenIfActive();
            }
            ensureStudioConfigAuthorized();
            stu.style.display = 'block';
            comm.style.display = 'none';
            if (pd) pd.style.display = 'none';
            window.refreshUI?.();
        } else {
            stu.style.display = 'none';
            comm.style.display = 'block';
            if (state.currentUser && !state.currentUser.isAnonymous && pd) pd.style.display = 'flex';
            window.initCommunitySync?.();
            if (window.communityTab === 'map' && state.leafletMapInstance) {
                setTimeout(() => state.leafletMapInstance.invalidateSize(), 120);
            }
        }
        pushBackTrapState(v);
    };

    window.enterStudio = () => window.switchView?.('studio');
    window.enterStudioMode = () => window.switchView?.('studio');
    window.enterCommunityMode = () => {
        window.switchView?.('community');
        window.switchCommunityTab?.('main');
    };

    window.switchCommunityTab = (tab: 'main' | 'map') => {
        window.communityTab = tab;
        const commView = document.getElementById('community-view');
        const mainTab = document.getElementById('community-main-tab');
        const mapTab = document.getElementById('community-map-tab');
        const btnMain = document.getElementById('nav-tab-main');
        const btnMap = document.getElementById('nav-tab-map');

        if (!mainTab || !mapTab) return;
        if (tab === 'main') {
            mainTab.style.display = 'block';
            mapTab.classList.add('hidden');
            mapTab.style.display = 'none';
            commView?.classList.remove('community-map-mode');
            if (btnMain) btnMain.className = 'flex flex-col items-center justify-center gap-0.5 text-violet-600 transition-colors w-16 h-full';
            if (btnMap) btnMap.className = 'flex flex-col items-center justify-center gap-0.5 text-slate-500 hover:text-slate-900 transition-colors w-16 h-full';
        } else {
            mainTab.style.display = 'none';
            mapTab.classList.remove('hidden');
            mapTab.style.display = 'block';
            commView?.classList.add('community-map-mode');
            if (btnMain) btnMain.className = 'flex flex-col items-center justify-center gap-0.5 text-slate-500 hover:text-slate-900 transition-colors w-16 h-full';
            if (btnMap) btnMap.className = 'flex flex-col items-center justify-center gap-0.5 text-violet-600 transition-colors w-16 h-full';
            if (!state.leafletMapInstance) {
                window.initCommunityMap?.();
            } else {
                setTimeout(() => state.leafletMapInstance.invalidateSize(), 100);
            }
        }
    };

    // --- COMMUNITY SYNC & GAMES FEED ---
    window.initCommunitySync = () => {
        const authUid = state.currentUser && !state.currentUser.isAnonymous ? state.currentUser.uid : null;
        if (state.currentPortalUnsubscribe && authUid === state.lastSyncedAuthUid) return;
        if (state.currentPortalUnsubscribe) {
            state.currentPortalUnsubscribe();
            state.currentPortalUnsubscribe = null;
        }
        state.lastSyncedAuthUid = authUid;

        const gamesCol = collection(db, 'artifacts', appId, 'public', 'data', 'publishedGames');
        const q = authUid && isAdminUser(state.currentUser) ? gamesCol : query(gamesCol, where('isPrivate', '!=', true));

        const handleGamesSnapshot = (snapshot: any) => {
            const nextGames: any[] = [];
            snapshot.forEach((docSnap: any) => {
                nextGames.push({ id: docSnap.id, ...docSnap.data() });
            });
            // Ensure author's own private games also appear if we used public query
            state.publishedGamesData = nextGames;
            window.renderCommunityGames?.();
            if (window.communityTab === 'map' || state.leafletMapInstance) {
                try {
                    window.initCommunityMap?.(undefined, { preserveViewport: true, useLastOverride: true });
                } catch {
                    // ignore
                }
            }
            window.populatePortalGames?.();
        };

        state.currentPortalUnsubscribe = onSnapshot(q, handleGamesSnapshot, () => {
            const list = document.getElementById('community-games-list');
            if (list && state.publishedGamesData.length === 0) {
                list.innerHTML =
                    '<div class="col-span-full text-center py-14 text-slate-500 bg-white border border-slate-200 rounded-2xl"><i class="fas fa-compass text-3xl mb-3 text-violet-500"></i><p class="text-sm font-bold text-slate-700">No published adventures loaded yet</p><p class="text-xs text-slate-500 mt-1">Sign in or open Studio to create your first adventure.</p></div>';
            }
        });
    };

    window.setTagFilter = (tag: string | null) => {
        window.currentTagFilter = window.currentTagFilter === tag ? null : tag;
        window.renderCommunityGames?.();
    };

    window.setAuthorFilter = (author: string | null) => {
        window.currentAuthorFilter = window.currentAuthorFilter === author ? null : author;
        window.renderCommunityGames?.();
    };

    window.filterByAuthorFromMap = (author: string | null) => {
        window.currentAuthorFilter = author || null;
        window.switchCommunityTab?.('main');
        window.renderCommunityGames?.();
    };

    window.renderCommunityGames = () => {
        const list = document.getElementById('community-games-list');
        const filterBar = document.getElementById('community-tags-filter-bar');
        const loadMoreWrap = document.getElementById('community-load-more-container');
        if (!list) return;

        const filteredGames = filterVisibleCommunityGames({
            games: state.publishedGamesData,
            user: state.currentUser,
            tagFilter: window.currentTagFilter,
            authorFilter: window.currentAuthorFilter,
            unlockedSecretMoneyIds: state.userUnlockedSecretMoneyIds
        });

        filteredGames.sort((a: any, b: any) => {
            const pA = parseInt(a.priority || 0, 10) || 0;
            const pB = parseInt(b.priority || 0, 10) || 0;
            if (pB !== pA) return pB - pA;
            return (Date.parse(b.updatedAt || '') || 0) - (Date.parse(a.updatedAt || '') || 0);
        });

        if (filterBar) {
            const allVisibleGames = filterVisibleCommunityGames({
                games: state.publishedGamesData,
                user: state.currentUser,
                tagFilter: null,
                authorFilter: null,
                unlockedSecretMoneyIds: state.userUnlockedSecretMoneyIds
            });
            const tagSet = new Set<string>();
            allVisibleGames.forEach((g: any) => {
                (g.config?.tags || []).forEach((t: string) => {
                    if (t && t.trim()) tagSet.add(t.trim());
                });
            });

            let barHtml = '';
            if (tagSet.size > 0 || window.currentAuthorFilter) {
                barHtml += `<button type="button" onclick="window.setTagFilter(null); if (window.currentAuthorFilter) window.setAuthorFilter(null);" class="px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                    !window.currentTagFilter && !window.currentAuthorFilter
                        ? 'bg-violet-600 text-white border-violet-600 shadow-xs'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }">All (${allVisibleGames.length})</button>`;

                if (window.currentAuthorFilter) {
                    barHtml += `<button type="button" onclick="window.setAuthorFilter(null)" class="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-cyan-50 text-cyan-800 border border-cyan-300 flex items-center gap-1.5 shadow-xs"><span>Author: ${escapeCommunityHtml(
                        window.currentAuthorFilter
                    )}</span><i class="fas fa-times text-[10px]"></i></button>`;
                }

                Array.from(tagSet)
                    .sort()
                    .forEach((tag) => {
                        const isActive = window.currentTagFilter === tag;
                        const safeTag = escapePinHtmlAttr(tag);
                        barHtml += `<button type="button" data-tag="${safeTag}" onclick="window.setTagFilter(this.getAttribute('data-tag'))" class="px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                            isActive
                                ? 'bg-violet-600 text-white border-violet-600 shadow-xs'
                                : 'bg-white text-slate-700 border-slate-200 hover:border-violet-300 hover:text-violet-700'
                        }">#${escapeCommunityHtml(tag)}</button>`;
                    });
            }
            filterBar.innerHTML = barHtml;
        }

        window.currentFilteredGames = filteredGames;
        window.renderedGameCount = 0;
        list.innerHTML = '';

        if (filteredGames.length === 0) {
            list.innerHTML =
                '<div class="col-span-full text-center py-14 bg-white border border-slate-200 rounded-2xl text-slate-500"><i class="fas fa-search text-2xl mb-2 text-slate-400"></i><p class="text-sm font-bold text-slate-700">No adventures match this filter</p></div>';
            loadMoreWrap?.classList.add('hidden');
            return;
        }

        window.renderNextGamesChunk?.();
    };

    window.renderNextGamesChunk = () => {
        const list = document.getElementById('community-games-list');
        const loadMoreWrap = document.getElementById('community-load-more-container');
        if (!list) return;
        const chunkSize = window.GAMES_CHUNK_SIZE || 12;
        const endIndex = Math.min(window.renderedGameCount + chunkSize, window.currentFilteredGames.length);
        const chunk = window.currentFilteredGames.slice(window.renderedGameCount, endIndex);

        chunk.forEach((data) => {
            const isAdmin = isAdminUser(state.currentUser);
            const canManage = canManagePublishedGame(data, state.currentUser);
            const pinType = normalizeMapPinType(data.config?.mapPinType);
            const showFinishers = canViewGameFinishers(data, state.currentUser);
            const cardPlayers = showFinishers
                ? getGameCardPlayers({
                      game: data,
                      leaderboardPlayers: state.cachedLeaderboard,
                      publishedGames: state.publishedGamesData,
                      user: state.currentUser
                  })
                : { completed: [], inProgress: [], all: [] };
            const finishersSlotHtml = showFinishers
                ? `<div class="card-finishers-slot ${
                      cardPlayers.all.length === 0 ? 'hidden' : ''
                  }" data-game-finishers-for="${escapePinHtmlAttr(data.id)}">${buildCardPlayersInnerLightHtml(cardPlayers, {
                      isSecretMoney: pinType === 'secret_money'
                  })}</div>`
                : '';

            let pinBadgeHtml = '';
            if (pinType === 'money_radar') {
                pinBadgeHtml =
                    '<span class="bg-emerald-600/95 text-amber-100 px-2 py-0.5 rounded-md text-[10px] font-bold border border-emerald-400 uppercase shadow-xs"><i class="fas fa-compass mr-1"></i>Money Radar</span>';
            } else if (pinType === 'secret_money') {
                const isHiddenAdminCard =
                    isAdmin &&
                    !resolveSecretMoneyVisibilityForUser({
                        game: data,
                        user: state.currentUser,
                        unlockedSecretMoneyIds: state.userUnlockedSecretMoneyIds
                    }).isUnlockedForUser;
                pinBadgeHtml = `<span class="bg-amber-600/95 text-white px-2 py-0.5 rounded-md text-[10px] font-bold border border-amber-400 uppercase shadow-xs">${
                    isHiddenAdminCard ? 'Hidden Secret' : 'Secret Money'
                }</span>`;
            }

            let tagsHtml =
                pinBadgeHtml +
                (data.config?.tags || [])
                    .map(
                        (t: string) =>
                            `<span class="bg-white/95 text-violet-700 px-2 py-0.5 rounded-md text-[10px] font-bold border border-violet-200 uppercase shadow-xs">${escapeCommunityHtml(
                                t
                            )}</span>`
                    )
                    .join('');
            if (data.config?.liveMap) {
                tagsHtml +=
                    '<span class="bg-red-600 text-white px-2 py-0.5 rounded-md text-[10px] font-bold border border-red-400 uppercase shadow-xs"><i class="fas fa-satellite-dish mr-1"></i>LIVE</span>';
            }

            const secretCardAccessLists =
                pinType === 'secret_money' ? normalizeSecretMoneyAccessLists(data) : { allowedUids: [], blockedUids: [] };
            const secretCardAccessHtml =
                pinType === 'secret_money' && isAdmin && !isImpersonating()
                    ? `<button type="button" data-secret-access-btn="${escapePinHtmlAttr(
                          data.id
                      )}" onclick="window.openSecretMoneyAccessModal('${escapePinHtmlAttr(
                          data.id
                      )}')" class="mt-1 w-full min-h-[38px] flex items-center justify-between gap-2 bg-amber-50 hover:bg-amber-100 px-3 py-2 rounded-xl border border-amber-200 text-amber-800 transition-colors"><span class="text-[10px] uppercase font-bold tracking-wider whitespace-nowrap flex items-center gap-1.5"><i class="fas fa-user-lock"></i> Visibility</span><span class="text-[11px] font-bold tabular-nums text-amber-900 whitespace-nowrap">+${
                          secretCardAccessLists.allowedUids.length
                      } · -${secretCardAccessLists.blockedUids.length}</span></button>`
                    : '';

            const adminHtml = isAdmin
                ? `<div class="mt-1 flex items-center justify-between bg-slate-50 p-2 rounded-xl border border-red-200"><label class="text-[10px] text-red-700 uppercase font-bold tracking-wider"><i class="fas fa-shield mr-1"></i>Priority</label><input type="number" value="${
                      data.priority || 0
                  }" class="input-style !py-1 !px-2 !text-xs w-16 text-center bg-white" onchange="window.setGamePriority('${escapePinHtmlAttr(
                      data.id
                  )}', this.value)"></div>${secretCardAccessHtml}`
                : '';

            const visibilityHtml = canManage
                ? `<div class="mt-1 flex items-center justify-between bg-slate-50 p-2 rounded-xl border ${
                      data.isPrivate ? 'border-amber-200' : 'border-slate-200'
                  }"><label class="text-[10px] ${
                      data.isPrivate ? 'text-amber-700' : 'text-slate-600'
                  } uppercase font-bold tracking-wider"><i class="fas ${
                      data.isPrivate ? 'fa-eye-slash' : 'fa-eye'
                  } mr-1"></i>${
                      data.isPrivate ? 'Private' : 'Public'
                  }</label><button type="button" onclick="window.toggleGameVisibility('${escapePinHtmlAttr(
                      data.id
                  )}', ${!data.isPrivate})" class="text-[10px] font-bold uppercase px-3 py-1 rounded-lg ${
                      data.isPrivate
                          ? 'bg-amber-100 text-amber-800 border border-amber-200'
                          : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                  }">${data.isPrivate ? 'Make Public' : 'Make Private'}</button></div>`
                : '';

            const authorName = normalizeAuthorName(data.author);
            const isAuthorActive = Boolean(
                window.currentAuthorFilter && matchesAuthorFilter(authorName, window.currentAuthorFilter)
            );
            const card = document.createElement('div');
            card.className =
                'glass-card p-4 flex flex-col gap-3 border border-slate-200 hover:border-violet-400 hover:shadow-lg transition-all group bg-white';
            const coverSrc =
                data.config?.globalBg ||
                'https://images.unsplash.com/photo-1501504905252-473c47e087f8?q=80&w=600';

            card.innerHTML = `
                <div class="relative rounded-xl h-36 overflow-hidden bg-slate-100 cursor-pointer border border-slate-200" onclick="window.loadAndPlayPublicGame('${escapePinHtmlAttr(
                    data.id
                )}')">
                    <img src="${escapePinHtmlAttr(coverSrc)}" onerror="this.src='${DEFAULT_FALLBACK_BG}'; this.className='w-full h-full object-contain p-4 bg-slate-50';" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300">
                    <div class="absolute inset-0 bg-gradient-to-t from-slate-900/45 via-transparent to-transparent"></div>
                    <div class="absolute bottom-2 left-2 right-2 flex flex-wrap gap-1">${tagsHtml}</div>
                </div>
                <div>
                    <div class="flex justify-between items-start gap-2">
                        <h3 class="font-extrabold text-base text-slate-900 truncate mb-0.5 flex-1 cursor-pointer hover:text-violet-700 transition-colors" onclick="window.loadAndPlayPublicGame('${escapePinHtmlAttr(
                            data.id
                        )}')">${escapeCommunityHtml(data.title || 'Untitled Adventure')}</h3>
                        <button type="button" onclick="window.shareGame('${escapePinHtmlAttr(
                            data.id
                        )}')" aria-label="Share adventure" class="text-slate-500 hover:text-violet-700 p-1 bg-slate-100 hover:bg-violet-50 border border-slate-200 rounded-full w-8 h-8 flex items-center justify-center shrink-0 transition-colors"><i class="fas fa-share-nodes text-xs"></i></button>
                    </div>
                    <p class="text-[10px] text-slate-500 uppercase font-bold">Created by: <button type="button" class="author-filter-btn ${
                        isAuthorActive
                            ? 'text-cyan-700 underline'
                            : 'text-cyan-700 hover:text-cyan-800 hover:underline'
                    } uppercase font-bold cursor-pointer transition-colors" title="Show games by ${escapeCommunityHtml(
                authorName
            )}">${escapeCommunityHtml(authorName)}</button></p>
                </div>
                ${finishersSlotHtml}
                <div class="flex flex-col gap-2 mt-auto">
                    <button type="button" class="bg-violet-600 hover:bg-violet-700 text-white py-3.5 rounded-xl font-bold uppercase text-xs tracking-wider flex items-center justify-center shadow-sm transition-all active:scale-95" onclick="window.loadAndPlayPublicGame('${escapePinHtmlAttr(
                        data.id
                    )}')"><i class="fas fa-play mr-2"></i> Play Now</button>
                    ${
                        canManage
                            ? `<div class="flex gap-2">
                                <button type="button" onclick="window.loadAndEditPublicGame('${escapePinHtmlAttr(
                                    data.id
                                )}')" class="flex-1 bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 py-2.5 rounded-xl font-bold uppercase text-[10px]">Edit</button>
                                <button type="button" onclick="window.duplicatePublishedGame('${escapePinHtmlAttr(
                                    data.id
                                )}')" class="flex-1 bg-cyan-50 hover:bg-cyan-100 border border-cyan-200 text-cyan-800 py-2.5 rounded-xl font-bold uppercase text-[10px]"><i class="fas fa-copy mr-1"></i>Copy</button>
                                <button type="button" onclick="window.deletePublishedGame('${escapePinHtmlAttr(
                                    data.id
                                )}')" aria-label="Delete adventure" class="bg-red-50 hover:bg-red-100 border border-red-200 text-red-600 px-3.5 py-2.5 rounded-xl"><i class="fas fa-trash"></i></button>
                               </div>`
                            : ''
                    }
                    ${visibilityHtml}
                    ${adminHtml}
                </div>
            `;

            const authorBtn = card.querySelector('.author-filter-btn');
            if (authorBtn) {
                authorBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    window.setAuthorFilter?.(authorName);
                });
            }
            list.appendChild(card);
        });

        window.renderedGameCount = endIndex;
        if (loadMoreWrap) {
            loadMoreWrap.classList.toggle('hidden', window.renderedGameCount >= window.currentFilteredGames.length);
        }
    };

    window.loadMoreGames = () => window.renderNextGamesChunk?.();

    window.shareGame = async (id: string) => {
        const shareUrl = `${window.location.origin}${window.location.pathname}?gameId=${id}`;
        try {
            if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
                await navigator.clipboard.writeText(shareUrl);
                showToast('LINK COPIED!');
                return;
            }
        } catch {
            // fallback
        }
        try {
            const el = document.createElement('textarea');
            el.value = shareUrl;
            el.setAttribute('readonly', '');
            el.style.position = 'fixed';
            el.style.opacity = '0';
            document.body.appendChild(el);
            el.focus();
            el.select();
            const ok = document.execCommand('copy');
            document.body.removeChild(el);
            showToast(ok ? 'LINK COPIED!' : 'Could not copy link.');
        } catch {
            showToast('Could not copy link.');
        }
    };

    window.setGamePriority = async (gameId: string, val: string) => {
        if (!isAdminUser(state.currentUser) || isImpersonating()) return;
        const num = parseInt(val, 10) || 0;
        try {
            await updateDoc(doc(db, 'artifacts', appId, 'public', 'data', 'publishedGames', gameId), { priority: num });
            showToast('Priority updated');
        } catch {
            showToast('Failed to update priority');
        }
    };

    window.toggleGameVisibility = async (gameId: string, nextIsPrivate: boolean) => {
        if (isImpersonating()) {
            showToast('Read-only in View-As mode.');
            return;
        }
        const game = state.publishedGamesData.find((g) => g && g.id === gameId);
        if (game && !canManagePublishedGame(game, state.currentUser)) {
            showToast('Permission denied.');
            return;
        }
        try {
            await setDoc(
                doc(db, 'artifacts', appId, 'public', 'data', 'publishedGames', gameId),
                { isPrivate: Boolean(nextIsPrivate), updatedAt: new Date().toISOString() },
                { merge: true }
            );
            showToast(nextIsPrivate ? 'Set to Private' : 'Set to Public');
        } catch {
            showToast('Error updating visibility');
        }
    };

    window.loadAndEditPublicGame = async (gameId: string) => {
        if (isImpersonating()) {
            showToast('Editing disabled in View-As mode.');
            return;
        }
        if (!state.currentUser || state.currentUser.isAnonymous) {
            showToast('Login required to edit!');
            window.login?.();
            return;
        }
        try {
            const docSnap = await getDoc(doc(db, 'artifacts', appId, 'public', 'data', 'publishedGames', gameId));
            if (!docSnap.exists()) {
                showToast('Game not found!');
                return;
            }
            const data = docSnap.data();
            if (!canManagePublishedGame({ id: gameId, ...data } as any, state.currentUser)) {
                showToast('You can only edit your own games!');
                return;
            }
            clearTimeout(state.cloudSaveDebounce);
            state.studioConfigBackup = null;
            window.config = JSON.parse(JSON.stringify(data.config || createFreshDefaultConfig()));
            window.config.cloudId = gameId;
            window.config.authorId = data.authorId || window.config.authorId || state.currentUser.uid;
            window.config.isPrivate = Boolean(data.isPrivate ?? window.config.isPrivate ?? false);
            const hydratedAccess = normalizeSecretMoneyAccessLists({ ...data, config: window.config });
            window.config.secretMoneyAllowedUids = hydratedAccess.allowedUids;
            window.config.secretMoneyBlockedUids = hydratedAccess.blockedUids;
            if (!Array.isArray(window.config.tags)) window.config.tags = [];
            if (!Array.isArray(window.config.storyPages) || window.config.storyPages.length === 0) {
                window.config.storyPages = [createFreshDefaultConfig().storyPages[0]];
            }
            window.currentIdx = 0;
            try {
                localStorage.setItem('KALAND_STUDIO_V13', JSON.stringify(window.config));
            } catch {
                // ignore
            }
            window.switchView?.('studio');
        } catch {
            showToast('Error loading game for editing.');
        }
    };

    window.duplicatePublishedGame = (gameId: string) => {
        if (isImpersonating()) {
            showToast('Disabled in View-As mode.');
            return;
        }
        if (!state.currentUser || state.currentUser.isAnonymous) {
            showToast('Login required to duplicate!');
            window.login?.();
            return;
        }
        const cachedGame = state.publishedGamesData.find((g) => g && g.id === gameId);
        if (cachedGame && !canManagePublishedGame(cachedGame, state.currentUser)) {
            showToast('You can only copy your own games!');
            return;
        }
        window.openConfirmModal?.('Duplicate?', 'Create a copy of this adventure?', 'copy', async () => {
            try {
                const docSnap = await getDoc(doc(db, 'artifacts', appId, 'public', 'data', 'publishedGames', gameId));
                if (docSnap.exists()) {
                    const docData = docSnap.data();
                    if (!canManagePublishedGame({ id: gameId, ...docData } as any, state.currentUser)) {
                        showToast('You can only copy your own games!');
                        return;
                    }
                    const duplicated = prepareDuplicatedGameConfig(docData);
                    if (!duplicated) {
                        showToast('Invalid adventure format.');
                        return;
                    }
                    clearTimeout(state.cloudSaveDebounce);
                    state.studioConfigBackup = null;
                    window.config = duplicated;
                    window.currentIdx = 0;
                    try {
                        localStorage.setItem('KALAND_STUDIO_V13', JSON.stringify(window.config));
                    } catch {
                        // ignore
                    }
                    window.switchView?.('studio');
                    window.updateSimulator?.();
                    state.cloudSaveDebounce = setTimeout(() => window.saveGame?.(), 300);
                    showToast('Adventure duplicated!');
                }
            } catch {
                showToast('Error duplicating game.');
            }
        });
    };

    window.deletePublishedGame = (gameId: string) => {
        if (isImpersonating()) {
            showToast('Disabled in View-As mode.');
            return;
        }
        if (!state.currentUser || state.currentUser.isAnonymous) return;
        const targetGame = state.publishedGamesData.find((g) => g && g.id === gameId);
        if (targetGame && !canManagePublishedGame(targetGame, state.currentUser)) {
            showToast('You can only delete your own games!');
            return;
        }
        window.openConfirmModal?.('Delete?', 'Are you sure you want to delete this adventure?', 'trash', async () => {
            try {
                await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'publishedGames', gameId));
                showToast('Deleted.');
            } catch {
                showToast('Failed to delete adventure.');
            }
        });
    };

    // --- COMMUNITY MAP ---
    window.updateUserMapMarker = () => {
        if (!state.leafletMapInstance || !state.userPos || typeof L === 'undefined') return;
        if (!state.userMapMarker) {
            state.userMapMarker = L.marker([state.userPos.lat, state.userPos.lng], {
                icon: L.divIcon({
                    className: 'user-pos-marker',
                    html: '<div class="user-pulse" style="width:18px;height:18px;background:#0891b2;border-radius:50%;border:3px solid #fff;box-shadow:0 2px 8px rgba(8,145,178,0.5);"></div>',
                    iconSize: [18, 18],
                    iconAnchor: [9, 9]
                }),
                zIndexOffset: 1000
            }).addTo(state.leafletMapInstance);
        } else {
            state.userMapMarker.setLatLng([state.userPos.lat, state.userPos.lng]);
        }
    };

    window.centerCommunityMapOnUser = () => {
        if (!state.leafletMapInstance) return;
        if (state.userPos) {
            state.leafletMapInstance.setView([state.userPos.lat, state.userPos.lng], 15, { animate: true });
        } else {
            showToast('Waiting for GPS location...');
        }
    };

    const toggleCommunityLayer = () => {
        if (!state.leafletMapInstance) return;
        const btn = document.getElementById('map-layer-toggle-btn');
        if (state.commLayers[state.currentCommLayer]) {
            state.leafletMapInstance.removeLayer(state.commLayers[state.currentCommLayer]);
        }
        if (state.currentCommLayer === 'light') {
            state.currentCommLayer = 'satellite';
            if (btn) btn.innerHTML = '<i class="fas fa-moon text-base"></i>';
        } else if (state.currentCommLayer === 'satellite') {
            state.currentCommLayer = 'dark';
            if (btn) btn.innerHTML = '<i class="fas fa-sun text-base"></i>';
        } else {
            state.currentCommLayer = 'light';
            if (btn) btn.innerHTML = '<i class="fas fa-satellite text-base"></i>';
        }
        if (state.commLayers[state.currentCommLayer]) {
            state.leafletMapInstance.addLayer(state.commLayers[state.currentCommLayer]);
        }
    };
    window.toggleCommunityMapLayer = toggleCommunityLayer;
    window.toggleMapLayer = toggleCommunityLayer;

    window.toggleMapPinFilter = () => {
        const sourceGames = Array.isArray(state.lastMapGamesSourceOverride)
            ? state.lastMapGamesSourceOverride
            : state.publishedGamesData;
        const permittedGamesWithCoords = getPermittedMapGamesWithCoords(sourceGames);
        const currentView = resolveMapPinFilterView(permittedGamesWithCoords, state.currentMapPinFilter, state.currentUser);
        const opts = currentView.availableOptions.length > 0 ? currentView.availableOptions : ['all'];
        const curIdx = opts.indexOf(currentView.activeFilter);
        state.currentMapPinFilter = opts[(curIdx + 1) % opts.length] || cycleMapPinFilter(state.currentMapPinFilter, state.currentUser);
        window.initCommunityMap?.(undefined, { preserveViewport: true, useLastOverride: true });
        const result = resolveMapPinFilterView(permittedGamesWithCoords, state.currentMapPinFilter, state.currentUser);
        const label = MAP_PIN_FILTER_LABELS[result.activeFilter] || MAP_PIN_FILTER_LABELS.all;
        if (permittedGamesWithCoords.length === 0) {
            showToast('No visible markers on the map');
        } else {
            showToast(`Filter: ${label} (${result.filteredGames.length})`);
        }
    };

    window.initCommunityMap = (gamesOverride?: any[], options: { preserveViewport?: boolean; useLastOverride?: boolean } = {}) => {
        const mapContainer = document.getElementById('community-map-container');
        if (!mapContainer || typeof L === 'undefined') return;

        if (!state.leafletMapInstance) {
            state.commLayers.light = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                attribution: '&copy; OSM',
                maxNativeZoom: 19,
                maxZoom: 22
            });
            state.commLayers.satellite = L.tileLayer('https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}', {
                attribution: '&copy; Google',
                maxNativeZoom: 20,
                maxZoom: 22
            });
            state.commLayers.dark = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                attribution: '&copy; OSM',
                maxNativeZoom: 19,
                maxZoom: 22,
                className: 'map-dark-tiles'
            });
            state.leafletMapInstance = L.map('community-map-container', {
                zoomControl: false,
                layers: [state.commLayers[state.currentCommLayer]]
            }).setView([47.4979, 19.0402], 12);
            L.control.zoom({ position: 'topright' }).addTo(state.leafletMapInstance);
            state.leafletMapInstance.on('click', () => {
                if (state.isMapAddMode) window.toggleMapAddMode?.();
            });
            state.leafletMapInstance.on('move', () => {
                if (state.isMapAddMode) window.updateCenterMarkerCoords?.();
            });
            const btn = document.getElementById('map-layer-toggle-btn');
            if (btn) btn.innerHTML = '<i class="fas fa-satellite text-base"></i>';
        }
        setTimeout(() => state.leafletMapInstance?.invalidateSize(), 120);

        state.mapMarkers.forEach((m) => state.leafletMapInstance.removeLayer(m));
        state.mapMarkers = [];
        let validCoordsCount = 0;
        const bounds = L.latLngBounds();

        if (Array.isArray(gamesOverride)) {
            state.lastMapGamesSourceOverride = gamesOverride;
        } else if (!options?.useLastOverride) {
            state.lastMapGamesSourceOverride = null;
        }
        const sourceGames = Array.isArray(gamesOverride)
            ? gamesOverride
            : options?.useLastOverride && Array.isArray(state.lastMapGamesSourceOverride)
                ? state.lastMapGamesSourceOverride
                : state.publishedGamesData;

        const permittedMapGames = getPermittedMapGamesWithCoords(sourceGames);
        const pinFilterResult = resolveMapPinFilterView(permittedMapGames, state.currentMapPinFilter, state.currentUser);
        state.currentMapPinFilter = pinFilterResult.activeFilter;
        syncMapPinFilterButtonUI(state.currentMapPinFilter, pinFilterResult.availableOptions, pinFilterResult.filteredGames.length);
        const mapGames = pinFilterResult.filteredGames;

        mapGames.forEach((game: any) => {
            const coords = extractCoordsFromGame(game);
            if (!coords) return;
            validCoordsCount++;
            const bgUrl = game.config?.globalBg || DEFAULT_FALLBACK_BG;

            let statusColor = '#ffffff';
            const parsedLocalProgress = getEffectivePlayerProgress(game.id);
            const isRealAuthUser = Boolean(state.currentUser && !state.currentUser.isAnonymous);
            const progressStats = calculateGameProgressStats({
                game,
                visitedGlobal: isRealAuthUser ? state.globalVisitedPages : [],
                solvedGlobal: isRealAuthUser ? state.globalSolvedPages : [],
                completedGameIds: isRealAuthUser ? state.globalCompletedGameIds : [],
                claimedMoneyRewards: isRealAuthUser ? state.userClaimedMoneyRewards : {},
                playerProgress: parsedLocalProgress,
                playerUid: isRealAuthUser ? state.currentUser.uid : null
            });
            const hasStarted = progressStats.started;
            const hasFinished = progressStats.finished;

            if (hasFinished) statusColor = '#16a34a';
            else if (hasStarted) statusColor = '#ea580c';

            const pinType = normalizeMapPinType(game.config?.mapPinType);
            const isGloballyFound = isTreasureGloballyFound({
                game,
                leaderboardPlayers: state.cachedLeaderboard,
                currentUserHasFinished: hasFinished
            });
            const secretAccessLists =
                pinType === 'secret_money' ? normalizeSecretMoneyAccessLists(game) : { allowedUids: [], blockedUids: [] };
            const isAdminPreviewSecret =
                pinType === 'secret_money' &&
                !resolveSecretMoneyVisibilityForUser({
                    game,
                    user: state.currentUser,
                    unlockedSecretMoneyIds: state.userUnlockedSecretMoneyIds
                }).isUnlockedForUser &&
                isAdminUser(state.currentUser);

            const { bgColor, iconHtml, isFound } = buildMapPinPresentation({
                pinType,
                bgUrl,
                isGloballyFound,
                hasFinished: Boolean(hasFinished)
            });

            const borderStyle =
                isAdminPreviewSecret && !isFound ? 'border: 3px dashed #f59e0b; opacity: 0.85;' : `border: 3px solid ${statusColor};`;
            const extraShadow =
                pinType === 'secret_money' && !isFound
                    ? 'box-shadow: 0 0 14px rgba(245, 158, 11, 0.5), 0 4px 12px rgba(15, 23, 42, 0.25);'
                    : pinType === 'money_radar'
                        ? 'box-shadow: 0 0 14px rgba(16, 185, 129, 0.5), 0 4px 12px rgba(15, 23, 42, 0.25);'
                        : 'box-shadow: 0 4px 12px rgba(15, 23, 42, 0.25);';

            const customIcon = L.divIcon({
                className: 'custom-map-pin',
                html: `<div data-pin-type="${pinType}" style="width: 38px; height: 38px; background-color: ${bgColor}; border-radius: 50%; ${borderStyle} display: flex; align-items: center; justify-content: center; ${extraShadow} overflow: visible; position: relative; z-index: 10;">${iconHtml}</div>`,
                iconSize: [38, 38],
                iconAnchor: [19, 19],
                popupAnchor: [0, -20]
            });

            const marker = L.marker(coords, { icon: customIcon }).addTo(state.leafletMapInstance);

            let pinRoleTagHtml = '';
            if (pinType === 'money_radar') {
                pinRoleTagHtml =
                    '<span class="bg-emerald-600 text-amber-100 px-2 py-0.5 rounded text-[9px] font-bold border border-emerald-400 uppercase"><i class="fas fa-compass mr-1"></i>Money Radar</span>';
            } else if (pinType === 'secret_money') {
                pinRoleTagHtml = `<span class="bg-amber-600 text-white px-2 py-0.5 rounded text-[9px] font-bold border border-amber-400 uppercase">${
                    isAdminPreviewSecret ? 'Hidden (Admin)' : 'Secret Stash'
                }</span>`;
            }

            let popupTagsHtml =
                pinRoleTagHtml +
                (game.config?.tags || [])
                    .slice(0, 3)
                    .map(
                        (t: string) =>
                            `<span class="bg-white/95 text-violet-700 px-2 py-0.5 rounded text-[9px] font-bold border border-violet-200 uppercase">${escapeCommunityHtml(
                                t
                            )}</span>`
                    )
                    .join('');
            if (game.config?.liveMap) {
                popupTagsHtml +=
                    '<span class="bg-red-600 text-white px-2 py-0.5 rounded text-[9px] font-bold border border-red-400 uppercase"><i class="fas fa-satellite-dish mr-1"></i>LIVE</span>';
            }

            const buildPopupHtml = () => {
                const canManage = canManagePublishedGame(game, state.currentUser);
                const isRealAdminMap = isAdminUser(state.currentUser) && !isImpersonating();
                const secretAccessBtnHtml =
                    pinType === 'secret_money' && isRealAdminMap
                        ? `<button type="button" data-secret-access-btn="${escapePinHtmlAttr(
                              game.id
                          )}" onclick="window.openSecretMoneyAccessModal('${escapePinHtmlAttr(
                              game.id
                          )}')" class="w-full min-h-[38px] bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 px-3 py-2 rounded-xl text-[10px] font-bold uppercase tracking-wider flex items-center justify-between gap-2 transition-colors"><span class="flex items-center gap-1.5 whitespace-nowrap"><i class="fas fa-user-lock"></i> Visibility</span><span class="tabular-nums text-[10px] text-amber-900 whitespace-nowrap">+${
                              secretAccessLists.allowedUids.length
                          } · -${secretAccessLists.blockedUids.length}</span></button>`
                        : '';

                const visibilityHtml = canManage
                    ? `<div class="flex items-center justify-between bg-slate-50 p-2 rounded-lg border ${
                          game.isPrivate ? 'border-amber-200' : 'border-slate-200'
                      }"><label class="text-[9px] ${
                          game.isPrivate ? 'text-amber-700' : 'text-slate-600'
                      } uppercase font-bold tracking-wider"><i class="fas ${
                          game.isPrivate ? 'fa-eye-slash' : 'fa-eye'
                      } mr-1"></i>${game.isPrivate ? 'Private' : 'Public'}</label><button type="button" onclick="window.toggleGameVisibility('${escapePinHtmlAttr(
                          game.id
                      )}', ${!game.isPrivate})" class="text-[9px] font-bold uppercase px-2.5 py-1 rounded ${
                          game.isPrivate ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                      }">${game.isPrivate ? 'Make Public' : 'Make Private'}</button></div>`
                    : '';

                const showFinishers = canViewGameFinishers(game, state.currentUser);
                const cardPlayers = showFinishers
                    ? getGameCardPlayers({
                          game,
                          leaderboardPlayers: state.cachedLeaderboard,
                          publishedGames: state.publishedGamesData,
                          user: state.currentUser
                      })
                    : { completed: [], inProgress: [], all: [] };
                const finishersSlotHtml = showFinishers
                    ? `<div class="card-finishers-slot ${
                          cardPlayers.all.length === 0 ? 'hidden' : ''
                      }" data-game-finishers-for="${escapePinHtmlAttr(game.id)}">${buildCardPlayersInnerLightHtml(
                          cardPlayers,
                          { isSecretMoney: pinType === 'secret_money' }
                      )}</div>`
                    : '';

                const gameAuthor = normalizeAuthorName(game.author);
                const escapedGameAuthor = escapeCommunityHtml(gameAuthor);
                return `<div class="flex flex-col gap-3" style="width: 260px;"><div class="relative rounded-xl h-32 overflow-hidden bg-slate-100 border border-slate-200 cursor-pointer group" onclick="window.loadAndPlayPublicGame('${escapePinHtmlAttr(
                    game.id
                )}')"><img src="${escapePinHtmlAttr(
                    bgUrl
                )}" onerror="this.src='${DEFAULT_FALLBACK_BG}'; this.style.padding='8px'; this.style.backgroundColor='#f8fafc'; this.style.objectFit='contain';" class="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"><div class="absolute bottom-2 left-2 flex flex-wrap gap-1 z-10">${popupTagsHtml}</div></div><div class="text-left"><div class="flex justify-between items-start gap-2"><h3 class="font-bold text-base text-slate-900 truncate flex-1 cursor-pointer hover:text-violet-700 transition-colors" onclick="window.loadAndPlayPublicGame('${escapePinHtmlAttr(
                    game.id
                )}')">${escapeCommunityHtml(game.title || 'Untitled Adventure')}</h3><button type="button" onclick="window.shareGame('${escapePinHtmlAttr(
                    game.id
                )}')" class="text-slate-500 hover:text-violet-700 p-1 bg-slate-100 border border-slate-200 rounded-full w-7 h-7 flex items-center justify-center shrink-0"><i class="fas fa-share-nodes text-[10px]"></i></button></div><p class="text-[10px] text-slate-500 uppercase font-bold mt-0.5">Created by: <button type="button" data-author="${escapePinHtmlAttr(
                    gameAuthor
                )}" onclick="window.filterByAuthorFromMap(this.getAttribute('data-author'))" class="text-cyan-700 hover:text-cyan-800 hover:underline uppercase font-bold cursor-pointer">${escapedGameAuthor}</button></p></div>${finishersSlotHtml}<div class="flex flex-col gap-2 mt-1"><button type="button" class="w-full bg-violet-600 hover:bg-violet-700 py-3 rounded-xl font-bold uppercase text-xs flex items-center justify-center shadow-sm text-white transition-colors active:scale-95" onclick="window.loadAndPlayPublicGame('${escapePinHtmlAttr(
                    game.id
                )}')"><i class="fas fa-play mr-2"></i> Play Now</button>${
                    canManage
                        ? `<div class="flex gap-2"><button type="button" onclick="window.loadAndEditPublicGame('${escapePinHtmlAttr(
                              game.id
                          )}')" class="flex-1 bg-slate-100 hover:bg-slate-200 border border-slate-200 py-2 rounded-xl font-bold uppercase text-[10px] text-slate-800">Edit</button><button type="button" onclick="window.removeMapLocation('${escapePinHtmlAttr(
                              game.id
                          )}')" class="flex-1 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 py-2 rounded-xl font-bold uppercase text-[10px]">Unpin</button><button type="button" onclick="window.deletePublishedGame('${escapePinHtmlAttr(
                              game.id
                          )}')" class="bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 px-3 py-2 rounded-xl"><i class="fas fa-trash"></i></button></div>`
                        : ''
                }${secretAccessBtnHtml}${visibilityHtml}</div></div>`;
            };

            marker.bindPopup(buildPopupHtml);
            state.mapMarkers.push(marker);
            bounds.extend(coords);
        });

        if (!state.isMapAddMode && !options?.preserveViewport) {
            if (validCoordsCount > 0) {
                setTimeout(() => {
                    if (!state.leafletMapInstance) return;
                    if (state.userPos && validCoordsCount > 0) {
                        const gamesWithDist: Array<{ coords: [number, number]; dist: number }> = [];
                        mapGames.forEach((game: any) => {
                            const c = extractCoordsFromGame(game);
                            if (c) {
                                gamesWithDist.push({
                                    coords: c,
                                    dist: getDistance(state.userPos!.lat, state.userPos!.lng, c[0], c[1])
                                });
                            }
                        });
                        gamesWithDist.sort((a, b) => a.dist - b.dist);
                        const closest = gamesWithDist.slice(0, 3);
                        const customBounds = L.latLngBounds([state.userPos.lat, state.userPos.lng]);
                        closest.forEach((g) => customBounds.extend(g.coords));
                        state.leafletMapInstance.fitBounds(customBounds, { padding: [50, 50], maxZoom: 15 });
                    } else {
                        state.leafletMapInstance.fitBounds(bounds, { padding: [40, 40], maxZoom: 14 });
                    }
                }, 150);
            } else if (state.userPos) {
                setTimeout(() => state.leafletMapInstance?.setView([state.userPos!.lat, state.userPos!.lng], 14), 150);
            }
        }
        window.updateUserMapMarker?.();
    };

    window.updateCenterMarkerCoords = () => {
        const coordEl = document.getElementById('map-center-coords');
        if (!coordEl || !state.leafletMapInstance) return;
        const center = resolveNormalizedTempCoords(state.leafletMapInstance.getCenter());
        coordEl.textContent = center ? `${center.lat}, ${center.lng} (Tap to Pin)` : 'Tap to Pin Here';
    };

    window.toggleMapAddMode = () => {
        state.isMapAddMode = !state.isMapAddMode;
        const marker = document.getElementById('map-center-marker');
        const btn = document.getElementById('map-add-pin-btn');
        const instr = document.getElementById('map-add-instruction');
        if (!marker || !btn) return;

        if (state.isMapAddMode) {
            marker.classList.remove('hidden');
            instr?.classList.remove('hidden');
            btn.innerHTML = '<i class="fas fa-times"></i> <span>Cancel Pinning</span>';
            btn.className =
                'absolute bottom-20 sm:bottom-6 left-4 z-20 px-4 py-2.5 bg-slate-700 hover:bg-slate-800 text-white rounded-xl font-bold text-xs flex items-center gap-2 shadow-lg transition-all active:scale-95';
            window.updateCenterMarkerCoords?.();
            showToast('Drag map, then tap "Tap to Pin"!');
            pushBackTrapState('community', 'map_add_mode');
        } else {
            marker.classList.add('hidden');
            instr?.classList.add('hidden');
            btn.innerHTML = '<i class="fas fa-map-pin"></i> <span id="map-add-pin-text">Place Adventure Here</span>';
            btn.className =
                'absolute bottom-20 sm:bottom-6 left-4 z-20 px-4 py-2.5 bg-violet-600 hover:bg-violet-700 text-white rounded-xl font-bold text-xs flex items-center gap-2 shadow-lg transition-all active:scale-95';
        }
    };

    window.confirmMapLocation = (e?: any) => {
        if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
        if (!state.leafletMapInstance) return;
        state.tempMapCoords = state.leafletMapInstance.getCenter();
        const coordsLabel = document.getElementById('map-selected-coords-label');
        const normalized = resolveNormalizedTempCoords(state.tempMapCoords);
        if (coordsLabel) {
            coordsLabel.textContent = normalized ? `${normalized.lat}, ${normalized.lng}` : '--';
        }
        window.renderMapGameSelectList?.();
        const modal = document.getElementById('map-game-select-modal');
        if (modal) {
            modal.classList.remove('hidden');
            modal.style.display = 'flex';
        }
        pushBackTrapState('community', 'map_game_select');
    };

    window.closeMapGameSelectModal = () => {
        const modal = document.getElementById('map-game-select-modal');
        if (modal) {
            modal.style.display = 'none';
            modal.classList.add('hidden');
        }
    };

    window.renderMapGameSelectList = () => {
        const listEl = document.getElementById('map-game-select-list');
        const sectionEl = document.getElementById('map-existing-games-section');
        if (!listEl) return;

        const manageable = state.publishedGamesData.filter((g) => canManagePublishedGame(g, state.currentUser));
        listEl.innerHTML = '';
        if (manageable.length === 0) {
            if (sectionEl) sectionEl.classList.add('hidden');
            return;
        }
        if (sectionEl) sectionEl.classList.remove('hidden');

        manageable.forEach((game: any) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className =
                'w-full text-left flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 hover:bg-violet-50 border border-slate-200 hover:border-violet-300 transition-colors';
            btn.innerHTML = `<div class="min-w-0 flex-1"><div class="text-xs font-bold text-slate-900 truncate">${escapeCommunityHtml(
                game.title || 'Untitled Adventure'
            )}</div><div class="text-[10px] text-slate-500">${
                game.mapLat != null ? 'Pinned — click to move here' : 'Unpinned'
            }</div></div><i class="fas fa-map-pin text-violet-600 text-xs shrink-0"></i>`;
            btn.onclick = () => window.assignMapLocation?.(game.id);
            listEl.appendChild(btn);
        });
    };

    window.assignMapLocation = async (gameId: string) => {
        if (!state.tempMapCoords || !state.currentUser || state.currentUser.isAnonymous || isImpersonating()) return;
        const normalized = resolveNormalizedTempCoords(state.tempMapCoords);
        if (!normalized) return;
        try {
            await setDoc(
                doc(db, 'artifacts', appId, 'public', 'data', 'publishedGames', gameId),
                { mapLat: normalized.numericLat, mapLng: normalized.numericLng, updatedAt: new Date().toISOString() },
                { merge: true }
            );
            window.closeMapGameSelectModal?.();
            if (state.isMapAddMode) window.toggleMapAddMode?.();
            showToast('Adventure pinned to map!');
        } catch {
            showToast('Failed to update map location.');
        }
    };

    window.removeMapLocation = (gameId: string) => {
        if (isImpersonating()) {
            showToast('Disabled in View-As mode.');
            return;
        }
        window.openConfirmModal?.('Remove Pin?', 'Unpin this adventure from the community map?', 'map-pin', async () => {
            try {
                await setDoc(
                    doc(db, 'artifacts', appId, 'public', 'data', 'publishedGames', gameId),
                    { mapLat: null, mapLng: null, updatedAt: new Date().toISOString() },
                    { merge: true }
                );
                showToast('Unpinned from map.');
            } catch {
                showToast('Failed to remove map pin.');
            }
        });
    };

    window.createNewGameAtMapPoint = () => {
        if (!state.currentUser || state.currentUser.isAnonymous) {
            showToast('Login required to use the Studio!');
            window.login?.();
            return;
        }
        const targetCoords = state.tempMapCoords || (state.leafletMapInstance ? state.leafletMapInstance.getCenter() : null);
        const normalized = resolveNormalizedTempCoords(targetCoords);
        if (!normalized) {
            showToast('Select a valid point on the map first!');
            return;
        }

        const applyNewGpsGame = () => {
            const base = createFreshDefaultConfig();
            base.authorId = state.currentUser.uid;
            base.storyPages = [
                {
                    id: generateUuid(),
                    content: '',
                    pageType: 'gps',
                    targetLat: normalized.lat,
                    targetLng: normalized.lng,
                    targetRadius: 30,
                    targetUrl: '',
                    avatarId: null,
                    rewards: [],
                    hiddenItems: [],
                    externalUrl: '',
                    hints: '',
                    ringtoneUrl: 'https://treasurehuntsites.github.io/darkdome/media/chirptone.wav'
                }
            ];
            clearTimeout(state.cloudSaveDebounce);
            state.studioConfigBackup = null;
            window.config = base;
            window.currentIdx = 0;
            try {
                localStorage.setItem('KALAND_STUDIO_V13', JSON.stringify(window.config));
            } catch {
                // ignore
            }
            window.closeMapGameSelectModal?.();
            if (state.isMapAddMode) window.toggleMapAddMode?.();
            window.switchView?.('studio');
            showToast(`GPS Adventure created at ${normalized.lat}, ${normalized.lng}`);
        };

        const hasExistingWork =
            (window.config?.appTitle || '').trim() !== '' ||
            (window.config?.storyPages || []).length > 1 ||
            ((window.config?.storyPages?.[0]?.content || '').trim() !== '');
        if (hasExistingWork) {
            window.openConfirmModal?.(
                'Create New Adventure?',
                'This replaces the current Studio draft with a GPS checkpoint at the selected coordinates.',
                'map-pin',
                applyNewGpsGame
            );
        } else {
            applyNewGpsGame();
        }
    };

    // --- SECRET MONEY ACCESS CONTROL MODAL ---
    window.setSecretMoneyAccessFilter = (filter: 'all' | 'allow' | 'block') => {
        state.secretMoneyAccessFilter = filter;
        const tAll = document.getElementById('secret-access-tab-all');
        const tAllow = document.getElementById('secret-access-tab-allow');
        const tBlock = document.getElementById('secret-access-tab-block');
        if (tAll && tAllow && tBlock) {
            tAll.className =
                filter === 'all'
                    ? 'flex-1 py-1.5 rounded-lg text-[11px] font-bold bg-violet-600 text-white'
                    : 'flex-1 py-1.5 rounded-lg text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200';
            tAllow.className =
                filter === 'allow'
                    ? 'flex-1 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-600 text-white'
                    : 'flex-1 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200';
            tBlock.className =
                filter === 'block'
                    ? 'flex-1 py-1.5 rounded-lg text-[11px] font-bold bg-red-600 text-white'
                    : 'flex-1 py-1.5 rounded-lg text-[11px] font-bold bg-red-50 text-red-700 border border-red-200';
        }
        window.renderSecretMoneyAccessList?.();
    };

    window.openSecretMoneyAccessModal = async (gameId?: string | null) => {
        if (!isRealAdminUser() || isImpersonating()) return;
        state.activeSecretMoneyAccessGameId = gameId || window.config?.cloudId || null;
        const game = state.activeSecretMoneyAccessGameId
            ? state.publishedGamesData.find((g) => g && g.id === state.activeSecretMoneyAccessGameId)
            : null;
        const titleEl = document.getElementById('secret-money-access-game-title');
        if (titleEl) {
            titleEl.textContent = game?.title || window.config?.appTitle || 'Studio Draft';
        }
        const modal = document.getElementById('secret-money-access-modal');
        if (modal) {
            modal.classList.remove('hidden');
            modal.style.display = 'flex';
        }
        pushBackTrapState(undefined, 'secret_money_access');
        window.setSecretMoneyAccessFilter?.('all');
    };

    window.closeSecretMoneyAccessModal = () => {
        const modal = document.getElementById('secret-money-access-modal');
        if (modal) {
            modal.style.display = 'none';
            modal.classList.add('hidden');
        }
    };

    window.renderSecretMoneyAccessList = () => {
        const listEl = document.getElementById('secret-money-access-list');
        if (!listEl) return;

        const targetGame = state.activeSecretMoneyAccessGameId
            ? state.publishedGamesData.find((g) => g && g.id === state.activeSecretMoneyAccessGameId)
            : { config: window.config };
        const lists = normalizeSecretMoneyAccessLists(targetGame || { config: window.config });
        const allowCount = document.getElementById('secret-access-allow-count');
        const blockCount = document.getElementById('secret-access-block-count');
        if (allowCount) allowCount.textContent = String(lists.allowedUids.length);
        if (blockCount) blockCount.textContent = String(lists.blockedUids.length);

        const q = (
            (document.getElementById('secret-money-access-search') as HTMLInputElement | null)?.value || ''
        )
            .trim()
            .toLowerCase();

        const candidates = state.cachedLeaderboard.filter((p) => {
            if (!p || !p.id) return false;
            const isAllowed = lists.allowedUids.includes(p.id);
            const isBlocked = lists.blockedUids.includes(p.id);
            if (state.secretMoneyAccessFilter === 'allow' && !isAllowed) return false;
            if (state.secretMoneyAccessFilter === 'block' && !isBlocked) return false;
            if (!q) return true;
            return `${p.name || ''} ${p.email || ''} ${p.id}`.toLowerCase().includes(q);
        });

        listEl.innerHTML = '';
        if (candidates.length === 0) {
            listEl.innerHTML = '<div class="text-center text-slate-500 py-4 text-xs">No players match filter.</div>';
            return;
        }
        candidates.forEach((p) => {
            const isAllowed = lists.allowedUids.includes(p.id);
            const isBlocked = lists.blockedUids.includes(p.id);
            const row = document.createElement('div');
            row.className = 'flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200';
            const av = sanitizePlayerAvatarUrl(p.photoURL);
            const avHtml = av
                ? `<img src="${escapeCommunityHtml(av)}" class="w-8 h-8 rounded-full object-cover border border-slate-200">`
                : `<div class="w-8 h-8 rounded-full bg-slate-200 flex items-center justify-center text-xs text-slate-600"><i class="fas fa-user"></i></div>`;

            row.innerHTML = `
                <div class="flex items-center gap-2.5 min-w-0 flex-1">
                    ${avHtml}
                    <div class="min-w-0 flex-1">
                        <div class="text-xs font-bold text-slate-900 truncate">${escapeCommunityHtml(p.name || 'Nameless')}</div>
                        <div class="text-[10px] text-slate-500 truncate">${escapeCommunityHtml(p.id)}</div>
                    </div>
                </div>
                <div class="flex items-center gap-1 shrink-0">
                    <button type="button" class="px-2 py-1 rounded text-[10px] font-bold uppercase ${
                        isAllowed ? 'bg-emerald-600 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-emerald-50'
                    }" onclick="window.setSecretMoneyPlayerAccess('${escapePinHtmlAttr(p.id)}', '${
                isAllowed ? 'default' : 'allow'
            }')">Allow</button>
                    <button type="button" class="px-2 py-1 rounded text-[10px] font-bold uppercase ${
                        isBlocked ? 'bg-red-600 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-red-50'
                    }" onclick="window.setSecretMoneyPlayerAccess('${escapePinHtmlAttr(p.id)}', '${
                isBlocked ? 'default' : 'block'
            }')">Block</button>
                </div>
            `;
            listEl.appendChild(row);
        });
    };

    window.setSecretMoneyPlayerAccess = async (uid: string, mode: 'allow' | 'block' | 'default') => {
        if (!isRealAdminUser() || isImpersonating() || !uid) return;
        const gameId = state.activeSecretMoneyAccessGameId;
        const game = gameId ? state.publishedGamesData.find((g) => g && g.id === gameId) : null;
        const baseLists = normalizeSecretMoneyAccessLists(game || { config: window.config });
        const nextLists = updateSecretMoneyPlayerAccess(baseLists, uid, mode);

        if (window.config && (!gameId || window.config.cloudId === gameId)) {
            window.config.secretMoneyAllowedUids = nextLists.allowedUids;
            window.config.secretMoneyBlockedUids = nextLists.blockedUids;
            window.syncSecretMoneyRewardFields?.();
            window.autoSave?.();
        }
        if (game) {
            game.secretMoneyAllowedUids = nextLists.allowedUids;
            game.secretMoneyBlockedUids = nextLists.blockedUids;
            if (game.config) {
                game.config.secretMoneyAllowedUids = nextLists.allowedUids;
                game.config.secretMoneyBlockedUids = nextLists.blockedUids;
            }
            try {
                await setDoc(
                    doc(db, 'artifacts', appId, 'public', 'data', 'publishedGames', game.id),
                    {
                        secretMoneyAllowedUids: nextLists.allowedUids,
                        secretMoneyBlockedUids: nextLists.blockedUids,
                        config: game.config || window.config
                    },
                    { merge: true }
                );
            } catch {
                showToast('Failed to save visibility rule.');
            }
        }
        window.renderSecretMoneyAccessList?.();
        window.renderCommunityGames?.();
        window.initCommunityMap?.(undefined, { preserveViewport: true, useLastOverride: true });
    };

    syncEffectiveUserChrome();
}
