import {
    onAuthStateChanged,
    signInWithCustomToken,
    signInWithPopup,
    signOut
} from 'firebase/auth';
import {
    collection,
    deleteDoc,
    doc,
    getDoc,
    getDocs,
    onSnapshot,
    setDoc
} from 'firebase/firestore';
import {
    appId,
    auth,
    collectLocalPlayerProgressMap,
    createFreshDefaultConfig,
    db,
    ensureAdminNotesLoadedForUid,
    getLevelData,
    hasCollectedAnyMoney,
    isImpersonating,
    isRealAdminUser,
    loadLocalMoneyState,
    loadLocalRadarState,
    mergeProgressMapsHelper,
    provider,
    pushBackTrapState,
    resolveAdminNoteForViewerLocal,
    sanitizeAdminPlayerNoteLocal,
    saveLocalAdminPlayerNotes,
    saveLocalMoneyState,
    saveLocalRadarState,
    showToast,
    state,
    syncAdminStealthButtonUI,
    syncEffectiveUserChrome,
    syncViewAsAdminControlsUI
} from './engineState';
import {
    canLoadConfigInStudio,
    escapeCommunityHtml,
    filterVisibleLeaderboardPlayers,
    formatMoneyCollectedEntries,
    getPlayerProfileGames,
    isAdminUser,
    mergeClaimedMoneyMaps,
    mergeMoneyMapsMax,
    mergeUniqueIds,
    resolveAdminStealthOnAuth,
    resolveAuthorizedStudioConfig,
    resolveProfileMoneyCollected,
    sanitizeClaimedMoneyRewards,
    sanitizePlayerAvatarUrl,
    shouldSkipPlayerLogging
} from '../utils/playerProgress';

export const syncLocalCachedLeaderboardPlayer = (uid: string, patch: any) => {
    if (!uid || !Array.isArray(state.cachedLeaderboard)) return;
    const adminPatch = state.currentUser && state.currentUser.uid === uid ? { isAdmin: isAdminUser(state.currentUser) } : {};
    const existing = state.cachedLeaderboard.find((p) => p && p.id === uid);
    if (existing) {
        const mergedProgress = patch?.progressByGameId
            ? mergeProgressMapsHelper(existing.progressByGameId, patch.progressByGameId)
            : existing.progressByGameId;
        Object.assign(existing, patch, adminPatch);
        if (mergedProgress) existing.progressByGameId = mergedProgress;
    } else {
        state.cachedLeaderboard.push({ id: uid, ...patch, ...adminPatch });
    }
};

export const syncAdminPlayerNotesFromCloud = async (adminUser: any) => {
    if (!isAdminUser(adminUser) || !adminUser?.uid) return;
    const adminUid = adminUser.uid;
    ensureAdminNotesLoadedForUid(adminUid);
    try {
        const snap = await getDocs(collection(db, 'artifacts', appId, 'users', adminUid, 'adminPlayerNotes'));
        if (!isAdminUser(state.realAuthUser) || state.realAuthUser?.uid !== adminUid) return;
        const merged: Record<string, { note: string; updatedAt: string; localOnly?: boolean }> = {};
        const seenCloudIds = new Set<string>();
        snap.forEach((docSnap) => {
            seenCloudIds.add(docSnap.id);
            const data = docSnap.data();
            const clean = sanitizeAdminPlayerNoteLocal(data?.note);
            if (clean) {
                merged[docSnap.id] = {
                    note: clean,
                    updatedAt: typeof data?.updatedAt === 'string' ? data.updatedAt : ''
                };
            }
        });
        Object.entries(state.adminPlayerNotesByUid).forEach(([pid, entry]) => {
            if (!seenCloudIds.has(pid) && entry?.localOnly && entry?.note) {
                merged[pid] = entry;
            }
        });
        state.adminPlayerNotesByUid = merged;
        state.adminPlayerNotesOwnerUid = adminUid;
        saveLocalAdminPlayerNotes(adminUid, state.adminPlayerNotesByUid);
    } catch {
        // ignore network errors
    }
};

export const initAuth = async () => {
    try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
            await signInWithCustomToken(auth, __initial_auth_token);
        }
    } catch (err) {
        console.error('Auth init failed:', err);
    }
};

export const initLeaderboardSync = () => {
    if (state.leaderboardUnsubscribe) return;
    try {
        state.leaderboardUnsubscribe = onSnapshot(
            collection(db, 'artifacts', appId, 'public', 'data', 'leaderboard'),
            (snap) => {
                const raw: any[] = [];
                snap.forEach((docSnap) => raw.push({ id: docSnap.id, ...docSnap.data() }));
                state.cachedLeaderboard = raw;
                if (typeof window.renderCommunityGames === 'function' && state.publishedGamesData.length > 0) {
                    window.renderCommunityGames();
                }
                if (typeof window.initCommunityMap === 'function' && state.leafletMapInstance) {
                    window.initCommunityMap(undefined, { preserveViewport: true, useLastOverride: true });
                }
            }
        );
    } catch {
        // ignore listener failure
    }
};

export function initFirebaseAuth(callbacks: { onReadyForDeepLink?: (gameId: string) => void } = {}) {
    initLeaderboardSync();

    onAuthStateChanged(auth, async (user) => {
        try {
            state.realAuthUser = user;
            if (!isAdminUser(user)) {
                state.viewAsSession = null;
                state.adminStateSnapshot = null;
                state.adminPlayerNotesByUid = {};
                state.adminPlayerNotesOwnerUid = null;
            }
            if (isImpersonating()) {
                syncViewAsAdminControlsUI();
                return;
            }
            state.currentUser = user;
            if (isAdminUser(user) && user?.uid) {
                ensureAdminNotesLoadedForUid(user.uid);
                syncAdminPlayerNotesFromCloud(user);
            }
            const isLoggedIn = Boolean(user && !user.isAnonymous);
            syncViewAsAdminControlsUI();

            if (isLoggedIn && user) {
                if (state.loadedProfileUid !== user.uid) {
                    state.userTotalPoints = 0;
                    state.globalSolvedPages = [];
                    state.globalVisitedPages = [];
                    state.globalHintPenalties = [];
                    state.globalCompletedGameIds = [];
                    state.userNickname = null;
                    state.loadedProfileUid = user.uid;
                }
                const localRadarBackup = loadLocalRadarState(user);
                state.userCompletedRadarIds = localRadarBackup.completedRadarIds;
                state.userUnlockedSecretMoneyIds = localRadarBackup.unlockedSecretMoneyIds;
                const localMoneyBackup = loadLocalMoneyState(user);
                state.userMoneyCollected = localMoneyBackup.moneyCollected;
                state.userClaimedMoneyRewards = localMoneyBackup.claimedMoneyRewards;
                const localProgressBackup = collectLocalPlayerProgressMap();
                const profileRef = doc(db, 'artifacts', appId, 'users', user.uid, 'profile', 'stats');

                state.profileLoadPromise = getDoc(profileRef)
                    .then((snap) => {
                        const preLoadVisited = [...state.globalVisitedPages];
                        const preLoadSolved = [...state.globalSolvedPages];
                        const preLoadPenalties = [...state.globalHintPenalties];
                        const preLoadCompleted = [...state.globalCompletedGameIds];
                        let statsEmail = '';

                        if (snap.exists()) {
                            const statsData = snap.data();
                            statsEmail = typeof statsData.email === 'string' ? statsData.email.trim() : '';
                            state.userTotalPoints = Math.max(state.userTotalPoints, statsData.points || 0);
                            state.globalSolvedPages = mergeUniqueIds(statsData.solvedGlobal, preLoadSolved);
                            state.globalVisitedPages = mergeUniqueIds(statsData.visitedGlobal, preLoadVisited);
                            state.globalHintPenalties = mergeUniqueIds(statsData.hintPenaltiesGlobal, preLoadPenalties);
                            state.globalCompletedGameIds = mergeUniqueIds(statsData.completedGameIds, preLoadCompleted);
                            state.userNickname = statsData.nickname || state.userNickname || null;

                            const cloudCompletedRadars = Array.isArray(statsData.completedRadarIds) ? statsData.completedRadarIds : [];
                            const cloudUnlockedSecrets = Array.isArray(statsData.unlockedSecretMoneyIds)
                                ? statsData.unlockedSecretMoneyIds
                                : [];
                            state.userCompletedRadarIds = Array.from(
                                new Set([...cloudCompletedRadars, ...localRadarBackup.completedRadarIds])
                            );
                            state.userUnlockedSecretMoneyIds = Array.from(
                                new Set([...cloudUnlockedSecrets, ...localRadarBackup.unlockedSecretMoneyIds])
                            );
                            saveLocalRadarState(user, state.userCompletedRadarIds, state.userUnlockedSecretMoneyIds);

                            const cloudClaimedRewards = sanitizeClaimedMoneyRewards(statsData.claimedMoneyRewards);
                            state.userClaimedMoneyRewards = mergeClaimedMoneyMaps(
                                cloudClaimedRewards,
                                localMoneyBackup.claimedMoneyRewards
                            );
                            state.userMoneyCollected = resolveProfileMoneyCollected({
                                moneyCollected: mergeMoneyMapsMax(statsData.moneyCollected, localMoneyBackup.moneyCollected),
                                claimedMoneyRewards: state.userClaimedMoneyRewards
                            });
                            saveLocalMoneyState(user, state.userMoneyCollected, state.userClaimedMoneyRewards);

                            const cloudVisited = Array.isArray(statsData.visitedGlobal) ? statsData.visitedGlobal : [];
                            const cloudSolved = Array.isArray(statsData.solvedGlobal) ? statsData.solvedGlobal : [];
                            const cloudCompleted = Array.isArray(statsData.completedGameIds) ? statsData.completedGameIds : [];
                            const currentEmail = typeof user.email === 'string' ? user.email.trim() : '';
                            const needsStatsResync =
                                Boolean(currentEmail && statsEmail !== currentEmail) ||
                                Object.keys(state.userClaimedMoneyRewards).some((id) => !cloudClaimedRewards[id]) ||
                                state.globalVisitedPages.length > cloudVisited.length ||
                                state.globalSolvedPages.length > cloudSolved.length ||
                                state.globalCompletedGameIds.length > cloudCompleted.length;

                            if (needsStatsResync) {
                                setDoc(
                                    profileRef,
                                    {
                                        ...(currentEmail ? { email: currentEmail } : {}),
                                        visitedGlobal: state.globalVisitedPages,
                                        solvedGlobal: state.globalSolvedPages,
                                        completedGameIds: state.globalCompletedGameIds,
                                        moneyCollected: state.userMoneyCollected,
                                        claimedMoneyRewards: state.userClaimedMoneyRewards
                                    },
                                    { merge: true }
                                ).catch(() => {});
                            }
                        } else {
                            state.userTotalPoints = state.userTotalPoints || 0;
                            state.globalSolvedPages = mergeUniqueIds(preLoadSolved);
                            state.globalVisitedPages = mergeUniqueIds(preLoadVisited);
                            state.globalHintPenalties = mergeUniqueIds(preLoadPenalties);
                            state.globalCompletedGameIds = mergeUniqueIds(preLoadCompleted);
                            state.userNickname = state.userNickname || null;
                            const currentEmail = typeof user.email === 'string' ? user.email.trim() : '';
                            if (currentEmail) {
                                setDoc(profileRef, { email: currentEmail }, { merge: true }).catch(() => {});
                            }
                        }

                        syncEffectiveUserChrome();
                        if (state.publishedGamesData.length > 0) {
                            window.renderCommunityGames?.();
                            try {
                                window.initCommunityMap?.();
                            } catch {
                                // ignore
                            }
                        }

                        const currentEmail = typeof user.email === 'string' ? user.email.trim() : '';
                        const syncAuthLeaderboard = async () => {
                            let mergedCloudProgress = { ...localProgressBackup };
                            try {
                                const progSnap = await getDocs(
                                    collection(db, 'artifacts', appId, 'users', user.uid, 'playerProgress')
                                );
                                progSnap.forEach((docSnap) => {
                                    const pData = docSnap.data();
                                    if (pData && typeof pData.pSimIdx === 'number' && Number.isFinite(pData.pSimIdx) && pData.pSimIdx >= 0) {
                                        mergedCloudProgress = mergeProgressMapsHelper(mergedCloudProgress, {
                                            [docSnap.id]: {
                                                pSimIdx: pData.pSimIdx,
                                                ...(typeof pData.updatedAt === 'string' && pData.updatedAt.trim()
                                                    ? { updatedAt: pData.updatedAt.trim() }
                                                    : {})
                                            }
                                        });
                                    }
                                });
                            } catch {
                                // ignore
                            }
                            const hasAnyProgress = Object.keys(mergedCloudProgress).length > 0;
                            if (
                                state.userNickname ||
                                currentEmail ||
                                hasAnyProgress ||
                                state.userTotalPoints > 0 ||
                                state.globalVisitedPages.length > 0 ||
                                state.globalSolvedPages.length > 0 ||
                                state.globalCompletedGameIds.length > 0 ||
                                state.userCompletedRadarIds.length > 0 ||
                                state.userUnlockedSecretMoneyIds.length > 0 ||
                                hasCollectedAnyMoney(state.userMoneyCollected) ||
                                isAdminUser(user)
                            ) {
                                const lbPayload: any = {
                                    points: state.userTotalPoints,
                                    ...(state.userNickname ? { name: state.userNickname } : {}),
                                    ...(currentEmail ? { email: currentEmail } : {}),
                                    photoURL: user.photoURL || '',
                                    isAdmin: isAdminUser(user),
                                    solvedGlobal: state.globalSolvedPages,
                                    visitedGlobal: state.globalVisitedPages,
                                    completedGameIds: state.globalCompletedGameIds,
                                    completedRadarIds: state.userCompletedRadarIds,
                                    unlockedSecretMoneyIds: state.userUnlockedSecretMoneyIds,
                                    moneyCollected: state.userMoneyCollected,
                                    claimedMoneyRewards: state.userClaimedMoneyRewards,
                                    ...(hasAnyProgress ? { progressByGameId: mergedCloudProgress } : {}),
                                    updatedAt: new Date().toISOString()
                                };
                                syncLocalCachedLeaderboardPlayer(user.uid, lbPayload);
                                setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'leaderboard', user.uid), lbPayload, {
                                    merge: true
                                }).catch(() => {});
                            }
                        };

                        if (!state.userNickname) {
                            const nickModal = document.getElementById('nickname-modal');
                            if (nickModal) {
                                nickModal.classList.remove('hidden');
                                nickModal.style.display = 'flex';
                            }
                        }
                        syncAuthLeaderboard();
                    })
                    .catch(() => {
                        syncEffectiveUserChrome();
                    });
            } else {
                state.loadedProfileUid = null;
                state.profileLoadPromise = null;
                state.userTotalPoints = 0;
                state.globalSolvedPages = [];
                state.globalVisitedPages = [];
                state.globalHintPenalties = [];
                state.globalCompletedGameIds = [];
                state.userNickname = null;
                const guestRadarState = loadLocalRadarState(null);
                state.userCompletedRadarIds = guestRadarState.completedRadarIds;
                state.userUnlockedSecretMoneyIds = guestRadarState.unlockedSecretMoneyIds;
                state.userMoneyCollected = {};
                state.userClaimedMoneyRewards = {};
                syncEffectiveUserChrome();
                if (state.publishedGamesData.length > 0) {
                    window.renderCommunityGames?.();
                    try {
                        window.initCommunityMap?.();
                    } catch {
                        // ignore
                    }
                }
            }

            if (isLoggedIn && user) {
                const nextStealth = resolveAdminStealthOnAuth({
                    user,
                    currentStealthMode: window.adminStealthMode,
                    initializedForUid: state.adminStealthInitializedForUid
                });
                window.adminStealthMode = nextStealth.adminStealthMode;
                state.adminStealthInitializedForUid = nextStealth.initializedForUid;
                syncAdminStealthButtonUI(nextStealth.adminStealthMode, nextStealth.buttonVisible);
                if (nextStealth.adminStealthMode && window.config?.liveMap && window.config.cloudId) {
                    deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', `live_${window.config.cloudId}`, user.uid)).catch(
                        () => {}
                    );
                }

                syncEffectiveUserChrome();

                const isPlayerActive = document.getElementById('player-view')?.style.display === 'flex';
                const ref = doc(db, 'artifacts', appId, 'users', user.uid, 'userSaves', 'latest');
                const snap = await getDoc(ref);

                if (!isPlayerActive) {
                    if (snap.exists()) {
                        const savedCfg = snap.data().config;
                        const authorized = resolveAuthorizedStudioConfig({
                            candidateConfig: savedCfg,
                            backupConfig: null,
                            lastSavedConfig: null,
                            defaultConfigFactory: createFreshDefaultConfig,
                            currentUser: user,
                            publishedGames: state.publishedGamesData
                        });
                        window.config = authorized.config;
                        if (!window.config.tags) window.config.tags = [];
                        state.lastUserSaveConfig = authorized.wasReset
                            ? null
                            : JSON.parse(JSON.stringify(authorized.config));
                        try {
                            localStorage.setItem('KALAND_STUDIO_V13', JSON.stringify(window.config));
                        } catch {
                            // ignore
                        }
                        if (document.getElementById('studio-view')?.style.display === 'block') window.refreshUI?.();
                    } else {
                        window.config = createFreshDefaultConfig();
                        state.lastUserSaveConfig = null;
                        try {
                            localStorage.setItem('KALAND_STUDIO_V13', JSON.stringify(window.config));
                        } catch {
                            // ignore
                        }
                        if (document.getElementById('studio-view')?.style.display === 'block') window.refreshUI?.();
                    }
                } else {
                    if (snap.exists() && canLoadConfigInStudio(snap.data().config, user, state.publishedGamesData)) {
                        state.lastUserSaveConfig = JSON.parse(JSON.stringify(snap.data().config));
                        if (state.enteredPlayerModeFrom !== 'studio') {
                            state.studioConfigBackup = JSON.parse(JSON.stringify(state.lastUserSaveConfig));
                        }
                    }
                    window.pUpdateUI?.();
                }
            } else {
                const nextStealth = resolveAdminStealthOnAuth({
                    user,
                    currentStealthMode: window.adminStealthMode,
                    initializedForUid: state.adminStealthInitializedForUid
                });
                window.adminStealthMode = nextStealth.adminStealthMode;
                state.adminStealthInitializedForUid = nextStealth.initializedForUid;
                syncEffectiveUserChrome();
            }

            const nextAuthUid = user && !user.isAnonymous ? user.uid : null;
            if (!state.currentPortalUnsubscribe || nextAuthUid !== state.lastSyncedAuthUid) {
                window.initCommunitySync?.();
            }
            syncViewAsAdminControlsUI();

            const urlParams = new URLSearchParams(window.location.search);
            const directGameId = urlParams.get('gameId');
            if (directGameId && typeof callbacks.onReadyForDeepLink === 'function') {
                callbacks.onReadyForDeepLink(directGameId);
            }
        } catch (err) {
            console.error(err);
        }
    });

    window.saveNickname = async () => {
        if (isImpersonating()) {
            showToast('Cannot edit while View-As mode is active.');
            return;
        }
        const input = document.getElementById('nickname-input') as HTMLInputElement | null;
        const name = (input?.value || '').trim();
        if (name.length < 3) {
            showToast('Nickname must be at least 3 characters!');
            return;
        }
        const btn = document.querySelector('#nickname-modal button:last-of-type') as HTMLButtonElement | null;
        const origText = btn?.textContent || 'SAVE AND CONTINUE';
        if (btn) {
            btn.textContent = 'Checking...';
            btn.disabled = true;
        }
        try {
            const lbSnap = await getDocs(collection(db, 'artifacts', appId, 'public', 'data', 'leaderboard'));
            let isUnique = true;
            lbSnap.forEach((d) => {
                const data = d.data();
                if (data.name && data.name.toLowerCase() === name.toLowerCase() && d.id !== state.currentUser?.uid) {
                    isUnique = false;
                }
            });
            if (!isUnique) {
                showToast('This nickname is already taken!');
                if (btn) {
                    btn.textContent = origText;
                    btn.disabled = false;
                }
                return;
            }
            state.userNickname = name;
            const modal = document.getElementById('nickname-modal');
            if (modal) {
                modal.style.display = 'none';
                modal.classList.add('hidden');
            }
            const userEmail = typeof state.currentUser?.email === 'string' ? state.currentUser.email.trim() : '';
            await setDoc(
                doc(db, 'artifacts', appId, 'users', state.currentUser.uid, 'profile', 'stats'),
                { nickname: state.userNickname, ...(userEmail ? { email: userEmail } : {}) },
                { merge: true }
            );
            await setDoc(
                doc(db, 'artifacts', appId, 'public', 'data', 'leaderboard', state.currentUser.uid),
                {
                    points: state.userTotalPoints,
                    name: state.userNickname,
                    ...(userEmail ? { email: userEmail } : {}),
                    photoURL: state.currentUser.photoURL || '',
                    isAdmin: isAdminUser(state.currentUser),
                    solvedGlobal: state.globalSolvedPages,
                    visitedGlobal: state.globalVisitedPages,
                    completedGameIds: state.globalCompletedGameIds,
                    completedRadarIds: state.userCompletedRadarIds,
                    unlockedSecretMoneyIds: state.userUnlockedSecretMoneyIds,
                    moneyCollected: state.userMoneyCollected,
                    claimedMoneyRewards: state.userClaimedMoneyRewards,
                    updatedAt: new Date().toISOString()
                },
                { merge: true }
            );
            showToast('Nickname saved successfully!');
        } catch {
            showToast('Error saving nickname.');
        }
        if (btn) {
            btn.textContent = origText;
            btn.disabled = false;
        }
    };

    window.showPointAnimation = (amount: number) => {
        const container = document.getElementById('points-anim-container');
        if (!container) return;
        container.classList.remove('hidden');
        const el = document.createElement('div');
        el.className = 'absolute font-bold text-4xl left-1/2 top-1/2 transform shadow-xl pointer-events-none';
        if (amount > 0) {
            el.classList.add('text-amber-500');
            el.style.textShadow = '0 2px 16px rgba(245,158,11,0.35)';
            el.innerHTML = `+${amount}`;
        } else {
            el.classList.add('text-red-600');
            el.style.textShadow = '0 2px 16px rgba(239,68,68,0.35)';
            el.innerHTML = `${amount}`;
        }
        el.style.animation = 'floatUpPoints 1.5s ease-out forwards';
        container.appendChild(el);
        const pd = document.getElementById('points-display');
        if (pd) {
            const cls = amount > 0 ? ['scale-110', 'bg-cyan-100', 'border-cyan-400'] : ['scale-110', 'bg-red-100', 'border-red-400'];
            pd.classList.add(...cls);
            setTimeout(() => pd.classList.remove(...cls), 400);
        }
        setTimeout(() => {
            if (container.contains(el)) container.removeChild(el);
            if (container.children.length === 0) container.classList.add('hidden');
        }, 1500);
    };

    window.awardPoints = async (amount: number, pageId?: string) => {
        if (isImpersonating()) return;
        if (!state.currentUser || state.currentUser.isAnonymous || !pageId) return;
        if (
            shouldSkipPlayerLogging({
                enteredPlayerModeFrom: state.enteredPlayerModeFrom,
                config: window.config,
                currentUser: state.currentUser,
                publishedGames: state.publishedGamesData
            })
        ) {
            return;
        }
        if (state.profileLoadPromise && state.loadedProfileUid === state.currentUser.uid) {
            try {
                await state.profileLoadPromise;
            } catch {
                // ignore
            }
        }
        if (state.globalSolvedPages.includes(pageId)) return;
        state.globalSolvedPages = mergeUniqueIds(state.globalSolvedPages, [pageId]);
        state.userTotalPoints += amount;
        const pv = document.getElementById('points-value');
        if (pv) pv.textContent = String(state.userTotalPoints);
        window.showPointAnimation?.(amount);
        syncLocalCachedLeaderboardPlayer(state.currentUser.uid, {
            points: state.userTotalPoints,
            solvedGlobal: state.globalSolvedPages,
            visitedGlobal: state.globalVisitedPages,
            completedGameIds: state.globalCompletedGameIds,
            completedRadarIds: state.userCompletedRadarIds,
            unlockedSecretMoneyIds: state.userUnlockedSecretMoneyIds
        });
        try {
            const userEmail = typeof state.currentUser.email === 'string' ? state.currentUser.email.trim() : '';
            await setDoc(
                doc(db, 'artifacts', appId, 'users', state.currentUser.uid, 'profile', 'stats'),
                { points: state.userTotalPoints, solvedGlobal: state.globalSolvedPages, ...(userEmail ? { email: userEmail } : {}) },
                { merge: true }
            );
            if (state.userNickname) {
                await setDoc(
                    doc(db, 'artifacts', appId, 'public', 'data', 'leaderboard', state.currentUser.uid),
                    {
                        points: state.userTotalPoints,
                        name: state.userNickname,
                        ...(userEmail ? { email: userEmail } : {}),
                        photoURL: state.currentUser.photoURL || '',
                        isAdmin: isAdminUser(state.currentUser),
                        solvedGlobal: state.globalSolvedPages,
                        visitedGlobal: state.globalVisitedPages,
                        completedGameIds: state.globalCompletedGameIds,
                        completedRadarIds: state.userCompletedRadarIds,
                        unlockedSecretMoneyIds: state.userUnlockedSecretMoneyIds,
                        moneyCollected: state.userMoneyCollected,
                        claimedMoneyRewards: state.userClaimedMoneyRewards,
                        updatedAt: new Date().toISOString()
                    },
                    { merge: true }
                );
            }
        } catch {
            // ignore
        }
    };

    window.deductHintPenalty = async (pageId: string) => {
        if (isImpersonating()) return;
        if (!state.currentUser || state.currentUser.isAnonymous || state.globalHintPenalties.includes(pageId)) return;
        if (
            shouldSkipPlayerLogging({
                enteredPlayerModeFrom: state.enteredPlayerModeFrom,
                config: window.config,
                currentUser: state.currentUser,
                publishedGames: state.publishedGamesData
            })
        ) {
            return;
        }
        if (state.profileLoadPromise && state.loadedProfileUid === state.currentUser.uid) {
            try {
                await state.profileLoadPromise;
            } catch {
                // ignore
            }
        }
        if (state.globalHintPenalties.includes(pageId)) return;
        state.globalHintPenalties = mergeUniqueIds(state.globalHintPenalties, [pageId]);
        try {
            await setDoc(
                doc(db, 'artifacts', appId, 'users', state.currentUser.uid, 'profile', 'stats'),
                { hintPenaltiesGlobal: state.globalHintPenalties },
                { merge: true }
            );
        } catch {
            // ignore
        }
    };

    window.trackPageVisit = async (pageId?: string) => {
        if (isImpersonating()) return;
        if (!state.currentUser || state.currentUser.isAnonymous || !pageId) return;
        if (
            shouldSkipPlayerLogging({
                enteredPlayerModeFrom: state.enteredPlayerModeFrom,
                config: window.config,
                currentUser: state.currentUser,
                publishedGames: state.publishedGamesData
            })
        ) {
            return;
        }
        if (state.profileLoadPromise && state.loadedProfileUid === state.currentUser.uid) {
            try {
                await state.profileLoadPromise;
            } catch {
                // ignore
            }
        }
        if (state.globalVisitedPages.includes(pageId)) return;
        state.globalVisitedPages = mergeUniqueIds(state.globalVisitedPages, [pageId]);
        syncLocalCachedLeaderboardPlayer(state.currentUser.uid, {
            visitedGlobal: state.globalVisitedPages,
            solvedGlobal: state.globalSolvedPages,
            completedGameIds: state.globalCompletedGameIds,
            completedRadarIds: state.userCompletedRadarIds,
            unlockedSecretMoneyIds: state.userUnlockedSecretMoneyIds
        });
        try {
            const userEmail = typeof state.currentUser.email === 'string' ? state.currentUser.email.trim() : '';
            await setDoc(
                doc(db, 'artifacts', appId, 'users', state.currentUser.uid, 'profile', 'stats'),
                { visitedGlobal: state.globalVisitedPages },
                { merge: true }
            );
            if (state.userNickname) {
                await setDoc(
                    doc(db, 'artifacts', appId, 'public', 'data', 'leaderboard', state.currentUser.uid),
                    {
                        visitedGlobal: state.globalVisitedPages,
                        solvedGlobal: state.globalSolvedPages,
                        completedGameIds: state.globalCompletedGameIds,
                        completedRadarIds: state.userCompletedRadarIds,
                        unlockedSecretMoneyIds: state.userUnlockedSecretMoneyIds,
                        ...(userEmail ? { email: userEmail } : {}),
                        isAdmin: isAdminUser(state.currentUser),
                        updatedAt: new Date().toISOString()
                    },
                    { merge: true }
                );
            }
        } catch {
            // ignore
        }
    };

    window.markGameCompleted = async (gameId?: string, lastPageId?: string) => {
        if (isImpersonating()) return;
        if (!state.currentUser || state.currentUser.isAnonymous) return;
        if (
            shouldSkipPlayerLogging({
                enteredPlayerModeFrom: state.enteredPlayerModeFrom,
                config: window.config,
                currentUser: state.currentUser,
                publishedGames: state.publishedGamesData
            })
        ) {
            return;
        }
        if (state.profileLoadPromise && state.loadedProfileUid === state.currentUser.uid) {
            try {
                await state.profileLoadPromise;
            } catch {
                // ignore
            }
        }
        let changed = false;
        if (lastPageId && !state.globalVisitedPages.includes(lastPageId)) {
            state.globalVisitedPages = mergeUniqueIds(state.globalVisitedPages, [lastPageId]);
            changed = true;
        }
        if (gameId && !state.globalCompletedGameIds.includes(gameId)) {
            state.globalCompletedGameIds = mergeUniqueIds(state.globalCompletedGameIds, [gameId]);
            changed = true;
        }
        if (!changed) return;
        syncLocalCachedLeaderboardPlayer(state.currentUser.uid, {
            visitedGlobal: state.globalVisitedPages,
            solvedGlobal: state.globalSolvedPages,
            completedGameIds: state.globalCompletedGameIds,
            completedRadarIds: state.userCompletedRadarIds,
            unlockedSecretMoneyIds: state.userUnlockedSecretMoneyIds
        });
        try {
            const userEmail = typeof state.currentUser.email === 'string' ? state.currentUser.email.trim() : '';
            await setDoc(
                doc(db, 'artifacts', appId, 'users', state.currentUser.uid, 'profile', 'stats'),
                {
                    visitedGlobal: state.globalVisitedPages,
                    completedGameIds: state.globalCompletedGameIds
                },
                { merge: true }
            );
            if (state.userNickname) {
                await setDoc(
                    doc(db, 'artifacts', appId, 'public', 'data', 'leaderboard', state.currentUser.uid),
                    {
                        visitedGlobal: state.globalVisitedPages,
                        solvedGlobal: state.globalSolvedPages,
                        completedGameIds: state.globalCompletedGameIds,
                        completedRadarIds: state.userCompletedRadarIds,
                        unlockedSecretMoneyIds: state.userUnlockedSecretMoneyIds,
                        ...(userEmail ? { email: userEmail } : {}),
                        isAdmin: isAdminUser(state.currentUser),
                        updatedAt: new Date().toISOString()
                    },
                    { merge: true }
                );
            }
        } catch {
            // ignore
        }
    };

    const openLeaderboard = async () => {
        if (!state.currentUser || state.currentUser.isAnonymous) {
            showToast('Log in to view the leaderboard!');
            window.handleAuthNavClick?.();
            return;
        }
        if (!state.userNickname) {
            const nm = document.getElementById('nickname-modal');
            if (nm) {
                nm.classList.remove('hidden');
                nm.style.display = 'flex';
            }
            return;
        }
        const lbModal = document.getElementById('leaderboard-modal');
        if (lbModal) {
            lbModal.classList.remove('hidden');
            lbModal.style.display = 'flex';
        }
        pushBackTrapState(undefined, 'leaderboard');
        const lvlData = getLevelData(state.userTotalPoints);
        const nameEl = document.getElementById('lb-user-name');
        const lvlEl = document.getElementById('lb-user-level-name');
        const ptsEl = document.getElementById('lb-user-points');
        const barEl = document.getElementById('lb-progress-bar');
        const progTextEl = document.getElementById('lb-progress-text');
        const avatarEl = document.getElementById('lb-user-avatar') as HTMLImageElement | null;
        const iconEl = document.getElementById('lb-user-icon');

        if (nameEl) nameEl.textContent = state.userNickname;
        if (lvlEl) lvlEl.textContent = lvlData.current.name;
        if (ptsEl) ptsEl.textContent = String(state.userTotalPoints);
        if (barEl) setTimeout(() => { barEl.style.width = `${lvlData.progress}%`; }, 80);
        if (progTextEl) {
            progTextEl.textContent = lvlData.next
                ? `${lvlData.pointsNeeded} more points to reach next level (${lvlData.next.name})`
                : 'You have reached the maximum level!';
        }

        if (state.currentUser.photoURL && avatarEl) {
            avatarEl.src = state.currentUser.photoURL;
            avatarEl.classList.remove('hidden');
            iconEl?.classList.add('hidden');
        } else {
            avatarEl?.classList.add('hidden');
            iconEl?.classList.remove('hidden');
        }

        const listEl = document.getElementById('leaderboard-list');
        if (!listEl) return;
        listEl.innerHTML =
            '<div class="text-center text-slate-500 py-4"><i class="fas fa-spinner fa-spin text-2xl mb-2 text-violet-600"></i><br><span class="text-[10px] uppercase font-bold">Loading...</span></div>';

        try {
            const lbSnap = await getDocs(collection(db, 'artifacts', appId, 'public', 'data', 'leaderboard'));
            const rawPlayers: any[] = [];
            lbSnap.forEach((d) => rawPlayers.push({ id: d.id, ...d.data() }));
            state.cachedLeaderboard = rawPlayers;
            const players = filterVisibleLeaderboardPlayers({
                leaderboardPlayers: rawPlayers,
                publishedGames: state.publishedGamesData,
                user: state.currentUser
            });

            players.sort((a, b) => {
                if ((b.points || 0) !== (a.points || 0)) return (b.points || 0) - (a.points || 0);
                const parsedA = a.updatedAt ? Date.parse(a.updatedAt) : 0;
                const parsedB = b.updatedAt ? Date.parse(b.updatedAt) : 0;
                const timeA = Number.isFinite(parsedA) ? parsedA : 0;
                const timeB = Number.isFinite(parsedB) ? parsedB : 0;
                return timeB - timeA;
            });

            listEl.innerHTML = '';
            if (players.length === 0) {
                listEl.innerHTML = '<div class="text-center text-slate-500 py-4 text-xs">No players on the leaderboard yet.</div>';
                return;
            }
            const isAdmin = isAdminUser(state.currentUser);
            players.forEach((p, index) => {
                const isMe = p.id === state.currentUser.uid;
                const plvl = getLevelData(p.points || 0);
                let rankBadge = `<div class="w-7 h-7 rounded-full bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center text-[11px] font-bold shrink-0">${index + 1}</div>`;
                if (index === 0)
                    rankBadge = `<div class="w-7 h-7 rounded-full bg-amber-400 text-amber-950 flex items-center justify-center text-[11px] font-bold shadow-sm shrink-0"><i class="fas fa-crown"></i></div>`;
                else if (index === 1)
                    rankBadge = `<div class="w-7 h-7 rounded-full bg-slate-200 text-slate-800 flex items-center justify-center text-[11px] font-bold shadow-xs shrink-0"><i class="fas fa-medal"></i></div>`;
                else if (index === 2)
                    rankBadge = `<div class="w-7 h-7 rounded-full bg-orange-200 text-orange-900 flex items-center justify-center text-[11px] font-bold shadow-xs shrink-0"><i class="fas fa-medal"></i></div>`;

                const row = document.createElement('button');
                row.type = 'button';
                row.className = `w-full text-left flex items-center gap-3 p-2.5 rounded-xl border ${
                    isMe ? 'bg-amber-50 border-amber-300' : 'bg-white border-slate-200'
                } cursor-pointer hover:border-violet-400 transition-colors shadow-2xs`;
                row.onclick = () => window.showUserProfile?.(p);

                const timeHtml =
                    isAdmin && p.updatedAt
                        ? `<div class="text-[9px] text-slate-400 font-normal mt-0.5"><i class="fas fa-clock mr-1"></i> ${new Date(
                              p.updatedAt
                          ).toLocaleString('hu-HU')}</div>`
                        : '';
                const safePhoto = sanitizePlayerAvatarUrl(p.photoURL);
                const avatarHtml = safePhoto
                    ? `<img src="${escapeCommunityHtml(safePhoto)}" class="w-9 h-9 rounded-full bg-slate-100 border border-slate-200 object-cover shrink-0">`
                    : `<div class="w-9 h-9 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-xs text-slate-500 shrink-0"><i class="fas fa-user"></i></div>`;
                row.innerHTML = `${rankBadge}${avatarHtml}<div class="flex-1 min-w-0"><div class="text-sm font-bold truncate ${
                    isMe ? 'text-amber-700' : 'text-slate-900'
                }">${escapeCommunityHtml(p.name || 'Nameless Adventurer')}</div><div class="text-[10px] text-slate-500 font-semibold uppercase tracking-wider">${
                    plvl.current.name
                }</div></div><div class="text-right shrink-0"><div class="text-sm font-black font-mono-num text-violet-700">${
                    p.points || 0
                }</div>${timeHtml}</div>`;
                listEl.appendChild(row);
            });
        } catch (e: any) {
            listEl.innerHTML = `<div class="text-center text-red-600 py-4 text-xs font-bold">Error loading leaderboard.<br><span class="text-[10px] font-normal text-slate-500">${escapeCommunityHtml(
                e?.message || ''
            )}</span></div>`;
        }
    };

    window.openLeaderboard = openLeaderboard;
    window.openLeaderboardModal = openLeaderboard;

    window.closeLeaderboard = () => {
        const lb = document.getElementById('leaderboard-modal');
        if (lb) {
            lb.style.display = 'none';
            lb.classList.add('hidden');
        }
    };

    window.login = () => {
        if (isImpersonating()) {
            showToast('Login disabled while View-As mode is active.');
            return Promise.resolve();
        }
        return signInWithPopup(auth, provider)
            .then(() => undefined)
            .catch((err: any) => {
                showToast(err?.message || 'Sign in failed.');
            });
    };

    window.logout = () => {
        if (isImpersonating()) {
            window.exitViewAsMode?.();
            return Promise.resolve();
        }
        return signOut(auth).then(() => {
            try {
                localStorage.removeItem('KALAND_STUDIO_V13');
            } catch {
                // ignore
            }
            window.location.reload();
        });
    };

    const handleAuthAction = () => {
        if (isImpersonating()) {
            showToast('Currently in View-As mode. Exit from the top banner.');
            return;
        }
        if (state.currentUser && !state.currentUser.isAnonymous) {
            window.openConfirmModal?.('Logout', 'Are you sure you want to log out?', 'sign-out-alt', () => window.logout?.());
        } else {
            window.login?.();
        }
    };
    window.handleLoginNav = handleAuthAction;
    window.handleAuthNavClick = handleAuthAction;

    // --- USER PROFILE MODAL ---
    window.switchUserProfileTab = (tab: 'created' | 'played') => {
        const playedBtn = document.getElementById('up-tab-played');
        const createdBtn = document.getElementById('up-tab-created');
        const playedList = document.getElementById('up-played-list');
        const createdList = document.getElementById('up-created-list');
        if (!playedBtn || !createdBtn || !playedList || !createdList) return;

        if (tab === 'played') {
            playedBtn.className = 'flex-1 py-2 rounded-xl text-xs font-bold uppercase tracking-wider bg-violet-600 text-white transition-all shadow-xs';
            createdBtn.className = 'flex-1 py-2 rounded-xl text-xs font-bold uppercase tracking-wider bg-slate-100 text-slate-700 border border-slate-200 transition-all';
            playedList.classList.remove('hidden');
            createdList.classList.add('hidden');
        } else {
            createdBtn.className = 'flex-1 py-2 rounded-xl text-xs font-bold uppercase tracking-wider bg-violet-600 text-white transition-all shadow-xs';
            playedBtn.className = 'flex-1 py-2 rounded-xl text-xs font-bold uppercase tracking-wider bg-slate-100 text-slate-700 border border-slate-200 transition-all';
            createdList.classList.remove('hidden');
            playedList.classList.add('hidden');
        }
    };

    const renderUserProfileLists = (playerData: any) => {
        const playedList = document.getElementById('up-played-list');
        const createdList = document.getElementById('up-created-list');
        if (!playedList || !createdList) return;

        const targetUid = playerData?.id || '';
        const isViewingSelf = Boolean(state.currentUser && targetUid === state.currentUser.uid);
        const solvedSet = isViewingSelf
            ? state.globalSolvedPages
            : Array.isArray(playerData?.solvedGlobal)
                ? playerData.solvedGlobal
                : [];
        const visitedSet = isViewingSelf
            ? state.globalVisitedPages
            : Array.isArray(playerData?.visitedGlobal)
                ? playerData.visitedGlobal
                : [];
        const completedSet = isViewingSelf
            ? state.globalCompletedGameIds
            : Array.isArray(playerData?.completedGameIds)
                ? playerData.completedGameIds
                : [];
        const claimedRewards = isViewingSelf ? state.userClaimedMoneyRewards : playerData?.claimedMoneyRewards;

        const { playedGames, createdGames } = getPlayerProfileGames({
            publishedGames: state.publishedGamesData,
            playerData: {
                ...playerData,
                solvedGlobal: solvedSet,
                visitedGlobal: visitedSet,
                completedGameIds: completedSet,
                claimedMoneyRewards: claimedRewards
            },
            viewerUser: state.currentUser,
            playerProgressLookup: (gid: string) =>
                (isViewingSelf ? state.viewAsSession?.progressByGameId?.[gid] : playerData?.progressByGameId?.[gid]) || null
        });

        playedList.innerHTML = '';
        if (playedGames.length === 0) {
            playedList.innerHTML = '<div class="text-center text-slate-500 py-8 text-xs">No adventures played yet.</div>';
        } else {
            playedGames.forEach(({ game, status, progressPct }: any) => {
                const row = document.createElement('div');
                row.className = 'flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200';
                const statusBadge =
                    status === 'completed'
                        ? '<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-200 text-[10px] font-bold uppercase">Completed</span>'
                        : `<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200 text-[10px] font-bold uppercase">${progressPct}%</span>`;
                row.innerHTML = `<div class="min-w-0 flex-1"><div class="text-xs font-bold text-slate-900 truncate">${escapeCommunityHtml(
                    game.title || 'Untitled Adventure'
                )}</div><div class="text-[10px] text-slate-500 truncate">${escapeCommunityHtml(
                    game.author || 'Anonymous'
                )}</div></div>${statusBadge}<button type="button" class="px-3 py-1.5 bg-violet-600 hover:bg-violet-700 text-white rounded-lg text-[10px] font-bold uppercase shrink-0">Play</button>`;
                const btn = row.querySelector('button');
                if (btn) {
                    btn.onclick = () => {
                        window.closeUserProfileModal?.();
                        window.closeLeaderboard?.();
                        window.loadAndPlayPublicGame?.(game.id);
                    };
                }
                playedList.appendChild(row);
            });
        }

        createdList.innerHTML = '';
        if (createdGames.length === 0) {
            createdList.innerHTML = '<div class="text-center text-slate-500 py-8 text-xs">No published adventures yet.</div>';
        } else {
            createdGames.forEach((game: any) => {
                const row = document.createElement('div');
                row.className = 'flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200';
                row.innerHTML = `<div class="min-w-0 flex-1"><div class="text-xs font-bold text-slate-900 truncate">${escapeCommunityHtml(
                    game.title || 'Untitled Adventure'
                )}</div><div class="text-[10px] text-slate-500">${
                    game.isPrivate ? 'Private' : 'Public'
                }</div></div><button type="button" class="px-3 py-1.5 bg-violet-600 hover:bg-violet-700 text-white rounded-lg text-[10px] font-bold uppercase shrink-0">Play</button>`;
                const btn = row.querySelector('button');
                if (btn) {
                    btn.onclick = () => {
                        window.closeUserProfileModal?.();
                        window.closeLeaderboard?.();
                        window.loadAndPlayPublicGame?.(game.id);
                    };
                }
                createdList.appendChild(row);
            });
        }
    };

    const syncProfileAdminNoteUI = (playerId: string) => {
        const noteContainer = document.getElementById('up-admin-note');
        const noteDisplay = document.getElementById('up-admin-note-display');
        const noteTextEl = document.getElementById('up-admin-note-text');
        const noteInput = document.getElementById('up-admin-note-input') as HTMLTextAreaElement | null;
        const clearBtn = document.getElementById('up-admin-note-clear-btn');
        if (!noteContainer) return;

        const adminUid = state.realAuthUser?.uid || '';
        if (isRealAdminUser() && adminUid) ensureAdminNotesLoadedForUid(adminUid);
        const existingEntry = playerId ? state.adminPlayerNotesByUid[playerId] : null;
        const noteView = resolveAdminNoteForViewerLocal({
            note: existingEntry?.note || '',
            viewerIsAdmin: isRealAdminUser(),
            impersonating: isImpersonating(),
            playerId
        });
        noteContainer.classList.toggle('hidden', !noteView.visible);
        if (noteView.visible) {
            if (noteInput) noteInput.value = noteView.note;
            if (noteDisplay && noteTextEl) {
                noteTextEl.textContent = noteView.note;
                noteDisplay.classList.toggle('hidden', !noteView.note);
            }
            if (clearBtn) clearBtn.classList.toggle('hidden', !noteView.note);
        }
    };

    window.showUserProfile = async (playerData: any) => {
        if (!playerData) return;
        state.activeProfilePlayerData = playerData;
        const modal = document.getElementById('user-profile-modal');
        if (!modal) return;

        const nameEl = document.getElementById('up-name');
        const lvlEl = document.getElementById('up-level');
        const ptsEl = document.getElementById('up-points');
        const avEl = document.getElementById('up-avatar') as HTMLImageElement | null;
        const moneyBox = document.getElementById('up-money-box');
        const moneyList = document.getElementById('up-money-list');

        const displayName = playerData.name || state.userNickname || 'Adventurer';
        const pts = Number(playerData.points || 0);
        const lvl = getLevelData(pts);

        if (nameEl) nameEl.textContent = displayName;
        if (lvlEl) lvlEl.textContent = lvl.current.name;
        if (ptsEl) ptsEl.textContent = `${pts} XP`;
        if (avEl) {
            const safeUrl = sanitizePlayerAvatarUrl(playerData.photoURL);
            avEl.src =
                safeUrl ||
                `https://ui-avatars.com/api/?name=${encodeURIComponent(displayName)}&background=f1f5f9&color=6d28d9`;
        }

        const mergedMoney = resolveProfileMoneyCollected(playerData);
        const moneyEntries = formatMoneyCollectedEntries(mergedMoney);
        if (moneyBox && moneyList) {
            if (moneyEntries.length > 0) {
                moneyBox.classList.remove('hidden');
                moneyList.textContent = moneyEntries.map((e: any) => e.displayText).join(' · ');
            } else {
                moneyBox.classList.add('hidden');
                moneyList.textContent = '';
            }
        }

        syncProfileAdminNoteUI(playerData.id || '');
        window.switchUserProfileTab?.('played');
        renderUserProfileLists(playerData);

        modal.classList.remove('hidden');
        modal.style.display = 'flex';
        pushBackTrapState(undefined, 'user_profile');
    };

    window.openUserProfileModal = () => {
        if (!state.currentUser || state.currentUser.isAnonymous) {
            showToast('Login required to view profile.');
            window.login?.();
            return;
        }
        const player = state.cachedLeaderboard.find((p) => p && p.id === state.currentUser.uid) || {
            id: state.currentUser.uid,
            name: state.userNickname || state.currentUser.displayName || 'Adventurer',
            photoURL: state.currentUser.photoURL || '',
            points: state.userTotalPoints,
            solvedGlobal: state.globalSolvedPages,
            visitedGlobal: state.globalVisitedPages,
            completedGameIds: state.globalCompletedGameIds,
            moneyCollected: state.userMoneyCollected,
            claimedMoneyRewards: state.userClaimedMoneyRewards
        };
        window.showUserProfile?.(player);
    };

    window.closeUserProfileModal = () => {
        const modal = document.getElementById('user-profile-modal');
        if (modal) {
            modal.style.display = 'none';
            modal.classList.add('hidden');
        }
    };

    window.openCardPlayerProfile = (playerId: string) => {
        if (!playerId) return;
        const found = state.cachedLeaderboard.find((p) => p && p.id === playerId);
        if (found) {
            window.showUserProfile?.(found);
        } else {
            window.showUserProfile?.({ id: playerId, name: 'Adventurer', points: 0 });
        }
    };

    window.saveAdminPlayerNote = async () => {
        if (!isRealAdminUser() || isImpersonating()) return;
        const playerId = state.activeProfilePlayerData?.id;
        const adminUid = state.realAuthUser?.uid;
        if (!playerId || !adminUid) return;
        const input = document.getElementById('up-admin-note-input') as HTMLTextAreaElement | null;
        const clean = sanitizeAdminPlayerNoteLocal(input?.value || '');
        const nowIso = new Date().toISOString();
        ensureAdminNotesLoadedForUid(adminUid);
        if (clean) {
            state.adminPlayerNotesByUid[playerId] = { note: clean, updatedAt: nowIso, localOnly: true };
        } else {
            delete state.adminPlayerNotesByUid[playerId];
        }
        saveLocalAdminPlayerNotes(adminUid, state.adminPlayerNotesByUid);
        try {
            await setDoc(
                doc(db, 'artifacts', appId, 'users', adminUid, 'adminPlayerNotes', playerId),
                { note: clean, updatedAt: nowIso },
                { merge: true }
            );
            if (state.adminPlayerNotesByUid[playerId]) state.adminPlayerNotesByUid[playerId].localOnly = false;
            saveLocalAdminPlayerNotes(adminUid, state.adminPlayerNotesByUid);
            showToast('Admin note saved.');
        } catch {
            showToast('Saved locally (cloud sync failed).');
        }
        syncProfileAdminNoteUI(playerId);
    };

    window.clearAdminPlayerNote = async () => {
        const input = document.getElementById('up-admin-note-input') as HTMLTextAreaElement | null;
        if (input) input.value = '';
        await window.saveAdminPlayerNote?.();
    };

    // --- ADMIN STEALTH & VIEW-AS ---
    window.toggleAdminStealthMode = () => {
        if (!isAdminUser(state.currentUser) || isImpersonating()) return;
        window.adminStealthMode = !window.adminStealthMode;
        syncAdminStealthButtonUI(Boolean(window.adminStealthMode), true);
        if (window.adminStealthMode && window.config?.liveMap && window.config.cloudId && state.currentUser?.uid) {
            deleteDoc(
                doc(db, 'artifacts', appId, 'public', 'data', `live_${window.config.cloudId}`, state.currentUser.uid)
            ).catch(() => {});
        }
        showToast(window.adminStealthMode ? 'Stealth Mode enabled' : 'Stealth Mode disabled');
    };

    const captureAdminStateSnapshot = () => {
        if (state.adminStateSnapshot) return;
        state.adminStateSnapshot = {
            currentUser: state.realAuthUser,
            userTotalPoints: state.userTotalPoints,
            globalSolvedPages: [...state.globalSolvedPages],
            globalVisitedPages: [...state.globalVisitedPages],
            globalHintPenalties: [...state.globalHintPenalties],
            globalCompletedGameIds: [...state.globalCompletedGameIds],
            userNickname: state.userNickname,
            userCompletedRadarIds: [...state.userCompletedRadarIds],
            userUnlockedSecretMoneyIds: [...state.userUnlockedSecretMoneyIds],
            userMoneyCollected: { ...state.userMoneyCollected },
            userClaimedMoneyRewards: { ...state.userClaimedMoneyRewards },
            adminStealthMode: Boolean(window.adminStealthMode),
            studioConfig: JSON.parse(JSON.stringify(window.config))
        };
    };

    const restoreAdminStateSnapshot = () => {
        if (!state.adminStateSnapshot) return;
        const snap = state.adminStateSnapshot;
        state.adminStateSnapshot = null;
        state.viewAsSession = null;
        state.currentUser = state.realAuthUser || snap.currentUser;
        state.userTotalPoints = snap.userTotalPoints;
        state.globalSolvedPages = snap.globalSolvedPages;
        state.globalVisitedPages = snap.globalVisitedPages;
        state.globalHintPenalties = snap.globalHintPenalties;
        state.globalCompletedGameIds = snap.globalCompletedGameIds;
        state.userNickname = snap.userNickname;
        state.userCompletedRadarIds = snap.userCompletedRadarIds;
        state.userUnlockedSecretMoneyIds = snap.userUnlockedSecretMoneyIds;
        state.userMoneyCollected = snap.userMoneyCollected;
        state.userClaimedMoneyRewards = snap.userClaimedMoneyRewards;
        window.adminStealthMode = snap.adminStealthMode;
        window.config = snap.studioConfig;
    };

    const refreshAllViewsAfterViewAs = () => {
        syncEffectiveUserChrome();
        window.renderCommunityGames?.();
        if (state.leafletMapInstance) {
            window.initCommunityMap?.(undefined, { preserveViewport: true, useLastOverride: true });
        }
        if (document.getElementById('player-view')?.style.display === 'flex') {
            window.pUpdateUI?.();
        }
    };

    window.openViewAsModal = async () => {
        if (!isRealAdminUser()) return;
        const modal = document.getElementById('view-as-modal');
        if (!modal) return;
        const activeBox = document.getElementById('view-as-active-box');
        const activeName = document.getElementById('view-as-active-name');
        if (activeBox && activeName) {
            const active = isImpersonating();
            activeBox.classList.toggle('hidden', !active);
            activeName.textContent = state.viewAsSession?.label || 'Guest';
        }
        modal.classList.remove('hidden');
        modal.style.display = 'flex';
        pushBackTrapState(undefined, 'view_as_modal');

        if (state.cachedLeaderboard.length === 0) {
            try {
                const snap = await getDocs(collection(db, 'artifacts', appId, 'public', 'data', 'leaderboard'));
                state.cachedLeaderboard = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
            } catch {
                // ignore
            }
        }
        window.renderViewAsModalList?.();
    };

    window.closeViewAsModal = () => {
        const modal = document.getElementById('view-as-modal');
        if (modal) {
            modal.style.display = 'none';
            modal.classList.add('hidden');
        }
    };

    window.renderViewAsModalList = () => {
        const listEl = document.getElementById('view-as-player-list');
        if (!listEl) return;
        const q = ((document.getElementById('view-as-search') as HTMLInputElement | null)?.value || '').trim().toLowerCase();
        const filtered = state.cachedLeaderboard.filter((p) => {
            if (!p || p.id === state.realAuthUser?.uid) return false;
            if (!q) return true;
            return `${p.name || ''} ${p.email || ''} ${p.id || ''}`.toLowerCase().includes(q);
        });
        filtered.sort((a, b) => (b.points || 0) - (a.points || 0));
        listEl.innerHTML = '';
        if (filtered.length === 0) {
            listEl.innerHTML = '<div class="text-center text-slate-500 py-4 text-xs">No matching players.</div>';
            return;
        }
        filtered.forEach((p) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'w-full text-left flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 hover:bg-rose-50 border border-slate-200 hover:border-rose-300 transition-colors';
            const av = sanitizePlayerAvatarUrl(p.photoURL);
            const avHtml = av
                ? `<img src="${escapeCommunityHtml(av)}" class="w-8 h-8 rounded-full object-cover bg-white border border-slate-200">`
                : `<div class="w-8 h-8 rounded-full bg-slate-200 flex items-center justify-center text-xs text-slate-600"><i class="fas fa-user"></i></div>`;
            btn.innerHTML = `${avHtml}<div class="flex-1 min-w-0"><div class="text-xs font-bold text-slate-900 truncate">${escapeCommunityHtml(
                p.name || 'Nameless Player'
            )}</div><div class="text-[10px] text-slate-500 truncate">${escapeCommunityHtml(p.id)}</div></div><span class="text-xs font-mono-num font-bold text-violet-700">${
                p.points || 0
            } XP</span>`;
            btn.onclick = () => window.selectViewAsUser?.(p.id);
            listEl.appendChild(btn);
        });
    };

    window.selectViewAsGuest = () => {
        if (!isRealAdminUser()) return;
        captureAdminStateSnapshot();
        state.viewAsSession = { isGuest: true, label: 'Guest (Logged Out)', progressByGameId: {} };
        state.currentUser = null;
        state.userTotalPoints = 0;
        state.globalSolvedPages = [];
        state.globalVisitedPages = [];
        state.globalHintPenalties = [];
        state.globalCompletedGameIds = [];
        state.userNickname = null;
        state.userCompletedRadarIds = [];
        state.userUnlockedSecretMoneyIds = [];
        state.userMoneyCollected = {};
        state.userClaimedMoneyRewards = {};
        window.adminStealthMode = false;
        window.closeViewAsModal?.();
        refreshAllViewsAfterViewAs();
        showToast('Viewing as Guest');
    };

    window.selectViewAsUser = (uid: string) => {
        if (!isRealAdminUser()) return;
        const player = state.cachedLeaderboard.find((p) => p && p.id === uid);
        if (!player) return;
        captureAdminStateSnapshot();
        state.viewAsSession = {
            isGuest: false,
            uid,
            label: player.name || player.email || uid,
            progressByGameId: player.progressByGameId || {}
        };
        state.currentUser = {
            uid,
            email: player.email || '',
            photoURL: player.photoURL || '',
            displayName: player.name || '',
            isAnonymous: false
        };
        state.userTotalPoints = Number(player.points || 0);
        state.globalSolvedPages = Array.isArray(player.solvedGlobal) ? [...player.solvedGlobal] : [];
        state.globalVisitedPages = Array.isArray(player.visitedGlobal) ? [...player.visitedGlobal] : [];
        state.globalHintPenalties = [];
        state.globalCompletedGameIds = Array.isArray(player.completedGameIds) ? [...player.completedGameIds] : [];
        state.userNickname = player.name || null;
        state.userCompletedRadarIds = Array.isArray(player.completedRadarIds) ? [...player.completedRadarIds] : [];
        state.userUnlockedSecretMoneyIds = Array.isArray(player.unlockedSecretMoneyIds)
            ? [...player.unlockedSecretMoneyIds]
            : [];
        state.userClaimedMoneyRewards = sanitizeClaimedMoneyRewards(player.claimedMoneyRewards);
        state.userMoneyCollected = resolveProfileMoneyCollected(player);
        window.adminStealthMode = false;
        window.closeViewAsModal?.();
        refreshAllViewsAfterViewAs();
        showToast(`Viewing as ${state.viewAsSession.label}`);
    };

    const exitViewAs = () => {
        if (!isImpersonating()) return;
        restoreAdminStateSnapshot();
        refreshAllViewsAfterViewAs();
        showToast('Exited View-As mode');
    };
    window.exitViewAsMode = exitViewAs;
    window.stopViewAsUser = exitViewAs;
}
