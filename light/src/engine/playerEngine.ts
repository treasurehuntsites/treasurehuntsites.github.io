import { signInAnonymously } from 'firebase/auth';
import { collection, deleteDoc, doc, getDoc, getDocs, onSnapshot, setDoc } from 'firebase/firestore';
import {
    appId,
    auth,
    createFreshDefaultConfig,
    db,
    ensureStudioConfigAuthorized,
    enterFullScreen,
    exitFullScreenIfActive,
    getDistance,
    getEffectivePlayerProgress,
    getLevelData,
    isImpersonating,
    loadLocalMoneyState,
    openConfirmModal,
    pushBackTrapState,
    saveLocalMoneyState,
    saveLocalRadarState,
    showRewardPopup,
    showToast,
    state,
    syncEffectiveUserChrome,
    syncFullscreenIcon
} from './engineState';
import { syncLocalCachedLeaderboardPlayer } from './firebaseClient';
import { getPageIdxById } from './studioEngine';
import {
    canLoadConfigInStudio,
    canManagePublishedGame,
    createDefaultStoryPage,
    isAdminUser,
    normalizeSecretMoneyAccessLists,
    prepareDuplicatedGameConfig,
    shouldSkipPlayerLogging,
    shouldSkipProgressPersistence,
    type StoryPage
} from '../utils/gameConfig';
import {
    applyItemCombinationToInventory,
    canGrabInventoryItem,
    consumeUsedItemAndComponentsFromInventory,
    evaluateItemDropOnPage,
    formatSpeakerStoryText,
    hasUsedItemForPage,
    isItemCombinable,
    isPointInsideRect,
    LONG_PRESS_HOLD_MS,
    LONG_PRESS_MOVE_TOLERANCE_PX,
    normalizeItemName,
    removeItemFromInventory
} from '../utils/itemUse';
import {
    activateMoneyRadar,
    normalizeMapPinType,
    resolveSecretMoneyVisibilityForUser,
    shouldRecordFoundDiscovery
} from '../utils/mapPins';
import {
    claimSecretMoneyReward,
    escapeCommunityHtml,
    formatMoneyAmount,
    getSecretMoneyReward,
    HIDDEN_NON_ADMIN_PLAYER_NAMES,
    isGameCompletedByPlayer,
    isTreasureGloballyFound,
    resolveTreasureFoundByUpdate,
    sanitizePlayerAvatarUrl
} from '../utils/playerProgress';

let splashTimer: any = null;
let pItemDragState: any = null;
let pSuppressInventoryClickUntil = 0;

let zoomScale = 1;
let zoomPosX = 0;
let zoomPosY = 0;
let startDist = 0;
let startX = 0;
let startY = 0;
let isZooming = false;

const openExternalLinkSafely = (url?: string | null) => {
    const clean = typeof url === 'string' ? url.trim() : '';
    if (!clean) return;
    try {
        const a = document.createElement('a');
        a.href = clean;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        a.remove();
    } catch {
        // ignore sandboxed navigation errors
    }
};

export const awardPoints = (amount: number, pageId?: string) => {
    void window.awardPoints?.(amount, pageId);
};

export const advanceFromCurrentPage = (defaultAwardPoints = 5) => {
    const pages = window.config?.storyPages || [];
    const currentPage = pages[state.pSimIdx];
    if (!currentPage) return;

    if (defaultAwardPoints > 0 && !state.globalHintPenalties.includes(currentPage.id)) {
        void window.awardPoints?.(defaultAwardPoints, currentPage.id);
    }
    if (currentPage.isPortal && currentPage.portalTargetId) {
        void window.loadAndPlayPublicGame?.(currentPage.portalTargetId);
        return;
    }
    if (currentPage.externalUrl) {
        openExternalLinkSafely(currentPage.externalUrl);
    }
    const mappedNext = getPageIdxById(currentPage.nextPageId);
    const nextIdx = mappedNext !== null ? mappedNext : state.pSimIdx + 1;
    if (nextIdx >= 0 && nextIdx < pages.length) {
        state.pSimIdx = nextIdx;
    }
    window.pUpdateUI?.();
};

export const cancelPlayerTaskScreen = (stopFn?: () => void) => {
    if (typeof stopFn === 'function') stopFn();
    const pages = window.config?.storyPages || [];
    const currPage = pages[state.pSimIdx];
    const mappedPrev = currPage ? getPageIdxById(currPage.prevPageId) : null;
    if (mappedPrev !== null && mappedPrev !== undefined && mappedPrev !== state.pSimIdx) {
        state.pSimIdx = mappedPrev;
        window.pUpdateUI?.();
        return;
    }
    if (state.pSimIdx > 0) {
        state.pSimIdx = state.pSimIdx - 1;
        window.pUpdateUI?.();
        return;
    }
    window.pTriggerExitConfirm?.();
};

export const setupPinchZoom = () => {
    const el = document.getElementById('p-zoomed-img') as HTMLImageElement | null;
    if (!el || el.dataset.pinchBound) return;
    el.dataset.pinchBound = '1';
    el.addEventListener('touchstart', (e) => {
        if (e.touches.length === 2) {
            isZooming = true;
            startDist = Math.hypot(
                e.touches[0].pageX - e.touches[1].pageX,
                e.touches[0].pageY - e.touches[1].pageY
            );
        } else if (e.touches.length === 1) {
            isZooming = false;
            startX = e.touches[0].pageX - zoomPosX;
            startY = e.touches[0].pageY - zoomPosY;
        }
    });
    el.addEventListener(
        'touchmove',
        (e) => {
            e.preventDefault();
            if (e.touches.length === 2 && isZooming && startDist > 0) {
                const dist = Math.hypot(
                    e.touches[0].pageX - e.touches[1].pageX,
                    e.touches[0].pageY - e.touches[1].pageY
                );
                zoomScale = Math.min(Math.max(1, zoomScale * (dist / startDist)), 5);
                startDist = dist;
            } else if (e.touches.length === 1 && !isZooming) {
                zoomPosX = e.touches[0].pageX - startX;
                zoomPosY = e.touches[0].pageY - startY;
            }
            el.style.transform = `translate(${zoomPosX}px, ${zoomPosY}px) scale(${zoomScale})`;
        },
        { passive: false }
    );
    el.addEventListener('touchend', () => {
        isZooming = false;
    });
};

export const updateGpsDisplays = () => {
    if (!state.userPos) return;
    window.updateUserMapMarker?.();
    window.updatePlayerMapUserMarker?.();
    window.updateStudioMapUserMarker?.();
    window.updateSimMapUserMarker?.();
    window.uploadLivePosition?.();

    const simP = window.config?.storyPages?.[window.currentIdx];
    const simDistEl = document.getElementById('sim-distance-val');
    if (simP && simP.pageType === 'gps' && simDistEl) {
        const lat = parseFloat(String(simP.targetLat ?? ''));
        const lng = parseFloat(String(simP.targetLng ?? ''));
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
            simDistEl.textContent = String(Math.round(getDistance(state.userPos.lat, state.userPos.lng, lat, lng)));
        }
    }

    const pP = window.config?.storyPages?.[state.pSimIdx];
    if (pP && pP.pageType === 'gps') {
        const lat = parseFloat(String(pP.targetLat ?? ''));
        const lng = parseFloat(String(pP.targetLng ?? ''));
        const pDistEl = document.getElementById('p-dist-val');
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
            if (pDistEl) pDistEl.textContent = 'GPS coordinates missing';
            return;
        }
        const dist = Math.round(getDistance(state.userPos.lat, state.userPos.lng, lat, lng));
        const radius = Math.max(5, parseInt(String(pP.targetRadius || '20'), 10) || 20);
        if (pDistEl) pDistEl.textContent = `${dist} m away`;

        if (dist <= radius && state.lastAutoGpsIdx !== state.pSimIdx) {
            state.lastAutoGpsIdx = state.pSimIdx;
            setTimeout(() => {
                if (pP.isPortal && pP.portalTargetId) {
                    void window.loadAndPlayPublicGame?.(pP.portalTargetId);
                    return;
                }
                const nextIdx = getPageIdxById(pP.nextPageId);
                state.pSimIdx = nextIdx !== null ? nextIdx : state.pSimIdx + 1;
                window.pUpdateUI?.();
            }, 1200);
        }
    }
};

export function initPlayerEngine() {
    const cleanupDraggedItemDom = () => {
        const draggedEl = document.getElementById('p-dragged-item');
        if (draggedEl) {
            draggedEl.style.display = 'none';
            draggedEl.classList.remove('p-drag-returning');
            draggedEl.style.left = '';
            draggedEl.style.top = '';
            draggedEl.style.transform = '';
            draggedEl.style.opacity = '';
        }
        document.getElementById('p-viewport')?.classList.remove('p-drop-target-active');
        document.getElementById('p-inventory-combine-hint')?.classList.add('hidden');
        document.querySelectorAll('#p-inv-list .p-item-card').forEach((card) => {
            card.classList.remove(
                'p-item-dragging-source',
                'p-item-combine-hover',
                'p-item-combine-success',
                'p-item-combine-invalid',
                'shake-anim'
            );
        });
    };

    const showFloatingDraggedItem = (item: { name: string; icon?: string; url?: string }) => {
        const draggedEl = document.getElementById('p-dragged-item');
        if (!draggedEl) return;
        const safeIcon = escapeCommunityHtml(item.icon || '📦');
        const safeName = escapeCommunityHtml(item.name || '');
        if (item.url) {
            draggedEl.innerHTML = `<div id="p-dragged-item-card" class="p-drag-item-card"><img src="${escapeCommunityHtml(
                item.url
            )}" alt="" draggable="false"></div>`;
        } else {
            draggedEl.innerHTML = `<div id="p-dragged-item-card" class="p-drag-item-card"><div class="text-4xl leading-none">${safeIcon}</div><div class="text-[10px] mt-1.5 text-slate-800 font-bold uppercase truncate max-w-full">${safeName}</div></div>`;
        }
        draggedEl.style.display = 'block';
        draggedEl.classList.remove('p-drag-returning');
        draggedEl.style.transform = 'translate(-50%, -50%)';
        draggedEl.style.opacity = '1';
    };

    const animateItemBackToBackpack = (draggedEl: HTMLElement | null, onDone?: () => void) => {
        const invBtn = document.getElementById('p-nav-inv-btn');
        const btnRect = invBtn?.getBoundingClientRect();
        if (!draggedEl || !btnRect || (btnRect.width === 0 && btnRect.height === 0)) {
            cleanupDraggedItemDom();
            onDone?.();
            return;
        }
        const targetX = btnRect.left + btnRect.width / 2;
        const targetY = btnRect.top + btnRect.height / 2;
        draggedEl.classList.add('p-drag-returning');
        void draggedEl.offsetWidth;
        draggedEl.style.left = `${targetX}px`;
        draggedEl.style.top = `${targetY}px`;
        draggedEl.style.transform = 'translate(-50%, -50%) scale(0.22)';
        draggedEl.style.opacity = '0.15';
        setTimeout(() => {
            cleanupDraggedItemDom();
            if (invBtn) {
                invBtn.classList.remove('p-inv-return-pulse');
                void invBtn.offsetWidth;
                invBtn.classList.add('p-inv-return-pulse');
                setTimeout(() => invBtn.classList.remove('p-inv-return-pulse'), 400);
            }
            onDone?.();
        }, 290);
    };

    const animateItemBackToSlot = (draggedEl: HTMLElement | null, sourceCardEl: HTMLElement | null, onDone?: () => void) => {
        const slotRect = sourceCardEl?.getBoundingClientRect();
        if (!draggedEl || !slotRect || (slotRect.width === 0 && slotRect.height === 0)) {
            cleanupDraggedItemDom();
            onDone?.();
            return;
        }
        draggedEl.classList.add('p-drag-returning');
        void draggedEl.offsetWidth;
        draggedEl.style.left = `${slotRect.left + slotRect.width / 2}px`;
        draggedEl.style.top = `${slotRect.top + slotRect.height / 2}px`;
        draggedEl.style.transform = 'translate(-50%, -50%) scale(0.95)';
        draggedEl.style.opacity = '0.25';
        setTimeout(() => {
            cleanupDraggedItemDom();
            onDone?.();
        }, 280);
    };

    const findInventoryCardUnderPoint = (x: number, y: number, excludeCardEl: HTMLElement) => {
        const cards = document.querySelectorAll('#p-inv-list .p-item-card');
        for (const card of Array.from(cards)) {
            if (card === excludeCardEl) continue;
            if (isPointInsideRect(x, y, card.getBoundingClientRect())) {
                return card as HTMLElement;
            }
        }
        return null;
    };

    window.pCancelActiveItemDrag = () => {
        if (!pItemDragState) {
            cleanupDraggedItemDom();
            return;
        }
        const st = pItemDragState;
        pItemDragState = null;
        const wasCombineCompleting = Boolean(st.isCombineCompleting);
        if (st.holdTimer) clearTimeout(st.holdTimer);
        if (st.returnTimer) clearTimeout(st.returnTimer);
        st.cardEl?.classList.remove('p-item-holding');
        st.detachListeners?.();
        cleanupDraggedItemDom();
        if (wasCombineCompleting) {
            window.pRenderInventory?.();
        }
    };

    const startInventoryItemPress = (e: PointerEvent, item: any, cardEl: HTMLElement) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        window.pCancelActiveItemDrag?.();

        const currentPage = window.config?.storyPages?.[state.pSimIdx];
        if (!canGrabInventoryItem({ page: currentPage, item, combinations: window.config?.itemCombinations })) {
            return;
        }

        const startXCoord = e.clientX;
        const startYCoord = e.clientY;
        const pointerId = e.pointerId;
        const combinableMode = isItemCombinable(item?.name, window.config?.itemCombinations);
        const dragState: any = {
            item,
            cardEl,
            pointerId,
            combinableMode,
            startX: startXCoord,
            startY: startYCoord,
            lastX: startXCoord,
            lastY: startYCoord,
            isDragging: false,
            isFinishing: false,
            holdTimer: null,
            returnTimer: null,
            detachListeners: null
        };
        pItemDragState = dragState;
        cardEl.classList.add('p-item-holding');

        const positionFloatingItem = (x: number, y: number) => {
            const draggedEl = document.getElementById('p-dragged-item');
            if (!draggedEl) return;
            draggedEl.style.left = `${x}px`;
            draggedEl.style.top = `${y}px`;
            if (dragState.combinableMode) {
                const hoveredCard = findInventoryCardUnderPoint(x, y, dragState.cardEl);
                document.querySelectorAll('#p-inv-list .p-item-card').forEach((c) => {
                    c.classList.toggle('p-item-combine-hover', c === hoveredCard);
                });
                document.getElementById('p-viewport')?.classList.remove('p-drop-target-active');
            } else {
                const viewportRect = document.getElementById('p-viewport')?.getBoundingClientRect();
                const over = isPointInsideRect(x, y, viewportRect);
                document.getElementById('p-viewport')?.classList.toggle('p-drop-target-active', over);
            }
        };

        const onPointerMove = (moveEvent: PointerEvent) => {
            if (pItemDragState !== dragState || dragState.isFinishing) return;
            if (pointerId != null && moveEvent.pointerId != null && moveEvent.pointerId !== pointerId) return;
            dragState.lastX = moveEvent.clientX;
            dragState.lastY = moveEvent.clientY;

            if (!dragState.isDragging) {
                const movedDist = Math.hypot(moveEvent.clientX - dragState.startX, moveEvent.clientY - dragState.startY);
                if (movedDist > LONG_PRESS_MOVE_TOLERANCE_PX) {
                    window.pCancelActiveItemDrag?.();
                }
                return;
            }
            positionFloatingItem(moveEvent.clientX, moveEvent.clientY);
        };

        const onTouchMoveLock = (touchEvent: TouchEvent) => {
            if (pItemDragState === dragState && dragState.isDragging) {
                touchEvent.preventDefault();
            }
        };

        const onPointerUp = (upEvent: PointerEvent) => {
            if (pItemDragState !== dragState || dragState.isFinishing) return;
            if (pointerId != null && upEvent.pointerId != null && upEvent.pointerId !== pointerId) return;
            if (dragState.holdTimer) {
                clearTimeout(dragState.holdTimer);
                dragState.holdTimer = null;
            }
            cardEl.classList.remove('p-item-holding');

            if (!dragState.isDragging) {
                window.pCancelActiveItemDrag?.();
                return;
            }

            dragState.isFinishing = true;
            pSuppressInventoryClickUntil = Date.now() + 500;
            dragState.detachListeners?.();
            document.getElementById('p-viewport')?.classList.remove('p-drop-target-active');

            const hasValidUpCoords =
                Number.isFinite(upEvent.clientX) &&
                Number.isFinite(upEvent.clientY) &&
                (upEvent.clientX !== 0 || upEvent.clientY !== 0 || (dragState.lastX === 0 && dragState.lastY === 0));
            const dropX = hasValidUpCoords ? upEvent.clientX : dragState.lastX;
            const dropY = hasValidUpCoords ? upEvent.clientY : dragState.lastY;
            const draggedEl = document.getElementById('p-dragged-item');
            const draggedCard = document.getElementById('p-dragged-item-card');

            if (dragState.combinableMode) {
                document.querySelectorAll('#p-inv-list .p-item-card').forEach((c) => {
                    c.classList.remove('p-item-combine-hover');
                });
                const targetCard = findInventoryCardUnderPoint(dropX, dropY, dragState.cardEl);
                if (targetCard) {
                    const targetName = targetCard.dataset.itemName || '';
                    const combineRes = applyItemCombinationToInventory({
                        inventory: state.pInventory,
                        usedItems: state.pUsedItems,
                        sourceItemName: dragState.item?.name,
                        targetItemName: targetName,
                        combinations: window.config?.itemCombinations
                    });
                    if (combineRes.combined && combineRes.createdItem) {
                        dragState.isCombineCompleting = true;
                        state.pInventory = combineRes.inventory;
                        state.pUsedItems = combineRes.usedItems;
                        window.pUpdateBadge?.();
                        window.savePlayerProgress?.();
                        if (draggedCard) draggedCard.classList.add('p-drag-item-valid');
                        targetCard.classList.add('p-item-combine-success');
                        const createdName = combineRes.createdItem.name;
                        dragState.returnTimer = setTimeout(() => {
                            if (pItemDragState === dragState) pItemDragState = null;
                            cleanupDraggedItemDom();
                            window.pRenderInventory?.();
                            const createdNorm = normalizeItemName(createdName);
                            document.querySelectorAll('#p-inv-list .p-item-card').forEach((c) => {
                                if (normalizeItemName((c as HTMLElement).dataset.itemName) === createdNorm) {
                                    c.classList.add('p-item-combined-spawn');
                                }
                            });
                            showToast(`Combined: ${createdName}`);
                        }, 180);
                        return;
                    }
                    if (draggedCard) {
                        draggedCard.classList.remove('shake-anim');
                        void draggedCard.offsetWidth;
                        draggedCard.classList.add('p-drag-item-invalid', 'shake-anim');
                    }
                    targetCard.classList.remove('shake-anim');
                    void targetCard.offsetWidth;
                    targetCard.classList.add('p-item-combine-invalid', 'shake-anim');
                    dragState.returnTimer = setTimeout(() => {
                        animateItemBackToSlot(draggedEl, dragState.cardEl, () => {
                            if (pItemDragState === dragState) pItemDragState = null;
                        });
                    }, 460);
                    return;
                }
                animateItemBackToSlot(draggedEl, dragState.cardEl, () => {
                    if (pItemDragState === dragState) pItemDragState = null;
                });
                return;
            }

            const viewportRect = document.getElementById('p-viewport')?.getBoundingClientRect();
            const isOverPage = isPointInsideRect(dropX, dropY, viewportRect);
            const activePage = window.config?.storyPages?.[state.pSimIdx];
            const dropEval = evaluateItemDropOnPage({
                page: activePage,
                item: dragState.item,
                isOverPage
            });

            if (dropEval.accepted && activePage) {
                const usedItemName = dragState.item?.name || activePage.requiredItemName || '';
                const normalizedUsed = normalizeItemName(usedItemName);
                if (normalizedUsed && !state.pUsedItems.some((u) => normalizeItemName(u) === normalizedUsed)) {
                    state.pUsedItems.push(normalizedUsed);
                }
                if (activePage.id && !state.pSolvedItemUsePageIds.includes(activePage.id)) {
                    state.pSolvedItemUsePageIds.push(activePage.id);
                }
                state.pInventory = removeItemFromInventory(state.pInventory, usedItemName);
                window.pUpdateBadge?.();
                window.savePlayerProgress?.();
                if (draggedCard) draggedCard.classList.add('p-drag-item-valid');
                dragState.returnTimer = setTimeout(() => {
                    if (pItemDragState === dragState) pItemDragState = null;
                    cleanupDraggedItemDom();
                    advanceFromCurrentPage(5);
                }, 140);
            } else if (isOverPage) {
                if (draggedCard) {
                    draggedCard.classList.remove('shake-anim');
                    void draggedCard.offsetWidth;
                    draggedCard.classList.add('p-drag-item-invalid', 'shake-anim');
                }
                dragState.returnTimer = setTimeout(() => {
                    animateItemBackToBackpack(draggedEl, () => {
                        if (pItemDragState === dragState) pItemDragState = null;
                    });
                }, 460);
            } else {
                animateItemBackToBackpack(draggedEl, () => {
                    if (pItemDragState === dragState) pItemDragState = null;
                });
            }
        };

        const onPointerCancel = () => {
            if (pItemDragState !== dragState || dragState.isFinishing) return;
            window.pCancelActiveItemDrag?.();
        };

        document.addEventListener('pointermove', onPointerMove);
        document.addEventListener('pointerup', onPointerUp);
        document.addEventListener('pointercancel', onPointerCancel);
        document.addEventListener('touchmove', onTouchMoveLock, { passive: false });

        dragState.detachListeners = () => {
            document.removeEventListener('pointermove', onPointerMove);
            document.removeEventListener('pointerup', onPointerUp);
            document.removeEventListener('pointercancel', onPointerCancel);
            document.removeEventListener('touchmove', onTouchMoveLock);
        };

        dragState.holdTimer = setTimeout(() => {
            if (pItemDragState !== dragState || dragState.isFinishing) return;
            dragState.holdTimer = null;
            dragState.isDragging = true;
            pSuppressInventoryClickUntil = Date.now() + 650;
            cardEl.classList.remove('p-item-holding');
            try {
                window.getSelection?.()?.removeAllRanges?.();
            } catch {
                // ignore
            }
            if (typeof navigator?.vibrate === 'function') {
                try {
                    navigator.vibrate(25);
                } catch {
                    // ignore
                }
            }

            dragState.item.seen = true;
            window.pUpdateBadge?.();

            const inv = document.getElementById('p-inventory-overlay');
            if (dragState.combinableMode) {
                if (inv) inv.style.display = 'flex';
                cardEl.classList.add('p-item-dragging-source');
                document.getElementById('p-inventory-combine-hint')?.classList.remove('hidden');
            } else if (inv) {
                inv.style.display = 'none';
            }

            showFloatingDraggedItem(dragState.item);
            positionFloatingItem(dragState.lastX, dragState.lastY);
        }, LONG_PRESS_HOLD_MS);
    };

    // --- PLAYER PROGRESS PERSISTENCE ---
    window.flushPendingPlayerProgress = () => {
        if (state.progressDebounce) {
            clearTimeout(state.progressDebounce);
            state.progressDebounce = null;
        }
        if (typeof state.pendingCloudProgressFlush === 'function') {
            const fn = state.pendingCloudProgressFlush;
            state.pendingCloudProgressFlush = null;
            fn();
        }
    };

    window.savePlayerProgress = () => {
        if (shouldSkipProgressPersistence(state.enteredPlayerModeFrom) || isImpersonating()) return;
        const gameId = window.config.cloudId || 'local_game';
        window.pLastMapStateStr = JSON.stringify({ t: window.pActiveTarget, u: window.pActiveFallbackUrl });
        const progData = {
            pSimIdx: state.pSimIdx,
            pInventory: state.pInventory,
            pUsedItems: state.pUsedItems,
            pSolvedItemUsePageIds: state.pSolvedItemUsePageIds,
            pHintIdx: state.pHintIdx,
            window_pMapSeen: window.pMapSeen,
            window_pLastMapStateStr: window.pLastMapStateStr
        };
        try {
            localStorage.setItem(`PLAYER_PROGRESS_DATA_${gameId}`, JSON.stringify(progData));
        } catch {
            // ignore storage errors
        }

        if (state.currentUser && !state.currentUser.isAnonymous && gameId !== 'local_game') {
            const nowIso = new Date().toISOString();
            const compactSummary = { pSimIdx: state.pSimIdx, updatedAt: nowIso };
            const userEmail = typeof state.currentUser.email === 'string' ? state.currentUser.email.trim() : '';
            const isAtLastPage =
                Array.isArray(window.config?.storyPages) &&
                window.config.storyPages.length > 0 &&
                state.pSimIdx >= window.config.storyPages.length - 1;
            syncLocalCachedLeaderboardPlayer(state.currentUser.uid, {
                ...(userEmail ? { email: userEmail } : {}),
                progressByGameId: { [gameId]: compactSummary },
                updatedAt: nowIso
            });
            const targetUid = state.currentUser.uid;
            const targetPhoto = state.currentUser.photoURL || '';
            const targetIsAdmin = isAdminUser(state.currentUser);
            const targetNickname = state.userNickname;

            const persistCloudProgress = async () => {
                state.pendingCloudProgressFlush = null;
                try {
                    await setDoc(
                        doc(db, 'artifacts', appId, 'users', targetUid, 'playerProgress', gameId),
                        { ...progData, updatedAt: nowIso },
                        { merge: true }
                    );
                } catch {
                    // ignore
                }
                try {
                    await setDoc(
                        doc(db, 'artifacts', appId, 'public', 'data', 'leaderboard', targetUid),
                        {
                            ...(userEmail ? { email: userEmail } : {}),
                            ...(targetNickname ? { name: targetNickname } : {}),
                            photoURL: targetPhoto,
                            isAdmin: targetIsAdmin,
                            progressByGameId: { [gameId]: compactSummary },
                            updatedAt: nowIso
                        },
                        { merge: true }
                    );
                } catch {
                    // ignore
                }
            };

            if (state.progressDebounce) {
                clearTimeout(state.progressDebounce);
                state.progressDebounce = null;
            }
            if (typeof state.pendingCloudProgressFlush === 'function') {
                const prevFlush = state.pendingCloudProgressFlush;
                state.pendingCloudProgressFlush = null;
                prevFlush();
            }
            if (isAtLastPage || state.pSimIdx === 0) {
                void persistCloudProgress();
            } else {
                state.pendingCloudProgressFlush = persistCloudProgress;
                state.progressDebounce = setTimeout(() => {
                    state.progressDebounce = null;
                    void persistCloudProgress();
                }, 600);
            }
        }
    };

    // --- REAL OBJECT REPORTING ---
    window.initRealObjectListener = (pageId: string) => {
        const icon = document.getElementById('ro-indicator');
        if (!icon) return;

        const applyMissingUi = (isMissing: boolean) => {
            window.currentRealObjectState = isMissing;
            if (isMissing) {
                icon.innerHTML =
                    '<span class="relative flex items-center justify-center w-6 h-6"><i class="fas fa-cube text-slate-400 text-lg"></i><i class="fas fa-ban text-red-600 text-xl absolute"></i></span>';
                icon.className = 'mb-4 inline-flex items-center gap-2 text-red-600 cursor-default';
                icon.onclick = null;
            } else {
                icon.innerHTML =
                    '<span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 hover:bg-red-50 border border-slate-200 hover:border-red-200 text-slate-600 hover:text-red-600 text-[11px] font-bold transition-colors"><i class="fas fa-cube"></i> Physical Object</span>';
                icon.className = 'mb-4 inline-flex cursor-pointer';
                icon.onclick = () => window.handleRealObjectClick?.(pageId);
            }
        };

        const gameId = window.config.cloudId;
        if (!gameId) {
            const isMissing = Boolean(window.localRealObjectStates && window.localRealObjectStates[pageId]);
            applyMissingUi(isMissing);
            return;
        }

        const docRef = doc(db, 'artifacts', appId, 'public', 'data', 'realObjectStates', `${gameId}_${pageId}`);
        state.windowRealObjectUnsubscribe = onSnapshot(
            docRef,
            (snap) => {
                const data = snap.exists() ? snap.data() : { isMissing: false };
                applyMissingUi(Boolean(data.isMissing));
            },
            () => {
                applyMissingUi(false);
            }
        );
    };

    window.handleRealObjectClick = (pageId: string) => {
        if (window.currentRealObjectState) return;
        openConfirmModal(
            'Physical Object Missing?',
            'Are you sure the physical object is not in its place? This will alert the creator and fellow players.',
            'triangle-exclamation',
            () => {
                void window.reportRealObjectMissing?.(pageId);
            }
        );
    };

    window.reportRealObjectMissing = async (pageId: string) => {
        if (!window.localRealObjectStates) window.localRealObjectStates = {};
        window.localRealObjectStates[pageId] = true;
        window.currentRealObjectState = true;

        const icon = document.getElementById('ro-indicator');
        if (icon) {
            icon.innerHTML =
                '<span class="relative flex items-center justify-center w-6 h-6"><i class="fas fa-cube text-slate-400 text-lg"></i><i class="fas fa-ban text-red-600 text-xl absolute"></i></span>';
            icon.className = 'mb-4 inline-flex items-center gap-2 text-red-600 cursor-default';
            icon.onclick = null;
        }

        const gameId = window.config.cloudId;
        if (!gameId) return;

        try {
            if (!auth.currentUser) {
                await signInAnonymously(auth);
            }
            await setDoc(
                doc(db, 'artifacts', appId, 'public', 'data', 'realObjectStates', `${gameId}_${pageId}`),
                {
                    isMissing: true,
                    reportedBy: auth.currentUser ? auth.currentUser.uid : 'anonymous',
                    reportedAt: new Date().toISOString()
                },
                { merge: true }
            );
            showToast('Reported missing object.');
        } catch {
            // silent cloud sync fallback
        }
    };

    // --- MAIN PLAYER UI RENDERING ---
    const triggerRewardModalOnce = (opts: {
        visitKey: string;
        variant: 'radar' | 'money';
        title: string;
        bodyHtml: string;
        buttonLabel?: string;
    }) => {
        if (opts.visitKey && state.lastRewardPopupVisitKey === opts.visitKey) return;
        if (opts.visitKey) state.lastRewardPopupVisitKey = opts.visitKey;
        showRewardPopup({
            variant: opts.variant,
            title: opts.title,
            bodyHtml: opts.bodyHtml,
            buttonLabel: opts.buttonLabel
        });
    };

    window.pUpdateUI = () => {
        const p: StoryPage | undefined = window.config?.storyPages?.[state.pSimIdx];
        if (!p) return;

        window.pCancelActiveItemDrag?.();
        const invOverlay = document.getElementById('p-inventory-overlay');
        if (invOverlay && invOverlay.style.display === 'flex') {
            window.pRenderInventory?.();
        }

        void window.trackPageVisit?.(p.id);
        state.lastAutoGpsIdx = -1;
        window.pStopAllAudio?.();
        if (splashTimer) {
            clearTimeout(splashTimer);
            splashTimer = null;
        }
        if (state.windowRealObjectUnsubscribe) {
            state.windowRealObjectUnsubscribe();
            state.windowRealObjectUnsubscribe = null;
        }

        const titleEl = document.getElementById('p-app-title');
        if (titleEl) titleEl.textContent = window.config?.appTitle || 'Adventure';
        const exitLabel = document.getElementById('p-exit-label');
        if (exitLabel) {
            exitLabel.textContent = state.enteredPlayerModeFrom === 'studio' ? 'Studio' : 'Exit';
        }

        document.getElementById('p-splash-screen')?.classList.add('hidden');
        document.getElementById('p-call-screen')?.classList.add('hidden');
        const contentLayer = document.getElementById('p-content-layer');
        contentLayer?.classList.remove('hidden');

        document.getElementById('p-viewport')?.classList.toggle('p-item-use-fullscreen', p.pageType === 'item_use');
        document.getElementById('p-item-use-back-wrap')?.classList.toggle('hidden', p.pageType !== 'item_use');
        if (p.pageType !== 'item_use') {
            document.getElementById('p-item-use-illustration-wrap')?.classList.add('hidden');
        }

        const roEl = document.getElementById('ro-indicator');
        if (roEl) {
            if (p.isRealObject) {
                roEl.classList.remove('hidden');
                window.initRealObjectListener?.(p.id);
            } else {
                roEl.classList.add('hidden');
                roEl.innerHTML = '';
                roEl.onclick = null;
            }
        }

        const gpsBar = document.getElementById('p-gps-bar');
        if (gpsBar) {
            gpsBar.classList.toggle('hidden', p.pageType !== 'gps');
        }

        const hintBtn = document.getElementById('p-hint-btn');
        if (hintBtn) {
            const hasHints = Boolean(p.hints && p.hints.trim());
            hintBtn.classList.toggle('hidden', !hasHints);
        }

        const endSummary = document.getElementById('p-end-summary');
        if (endSummary) {
            const isLastPage = state.pSimIdx === (window.config?.storyPages?.length || 1) - 1;
            if (isLastPage) {
                void window.markGameCompleted?.(window.config.cloudId, p.id);
                let gamePointsEarned = 0;
                (window.config?.storyPages || []).forEach((pg) => {
                    if (state.globalSolvedPages.includes(pg.id)) {
                        if (pg.pageType === 'ar_mindar' || pg.pageType === 'morse') gamePointsEarned += 15;
                        else if (
                            [
                                'password',
                                'qr',
                                'pinpad',
                                'photopinpad',
                                'sliders',
                                'shade',
                                'puzzle',
                                'machine',
                                'clock',
                                'gridlock',
                                'item_use'
                            ].includes(pg.pageType)
                        ) {
                            gamePointsEarned += 5;
                        }
                    }
                });

                const lvlData = getLevelData(state.userTotalPoints);
                const activePinType = normalizeMapPinType(window.config.mapPinType);
                const isStudioRadarPreview =
                    activePinType === 'money_radar' && shouldSkipProgressPersistence(state.enteredPlayerModeFrom);
                const configuredSecretReward = getSecretMoneyReward(window.config);
                const isStudioSecretPreview =
                    activePinType === 'secret_money' &&
                    shouldSkipProgressPersistence(state.enteredPlayerModeFrom) &&
                    configuredSecretReward;

                endSummary.innerHTML = `
                    <div class="mt-6 bg-amber-50/70 rounded-2xl p-5 border border-amber-200 shadow-sm text-center">
                        <h3 class="text-amber-700 font-extrabold uppercase tracking-widest text-sm mb-3 flex items-center justify-center gap-2">
                            <i class="fas fa-trophy text-amber-500 text-lg"></i> Adventure Completed!
                        </h3>
                        <div class="flex justify-between items-center mb-2 px-2">
                            <span class="text-slate-500 text-xs font-bold uppercase">In this game:</span>
                            <span class="text-slate-900 font-black font-mono-num text-base">+${gamePointsEarned} XP</span>
                        </div>
                        <div class="flex justify-between items-center mb-3 px-2">
                            <span class="text-slate-500 text-xs font-bold uppercase">Total XP:</span>
                            <span class="text-amber-700 font-black font-mono-num text-lg">${state.userTotalPoints}</span>
                        </div>
                        <div class="w-full bg-white rounded-full h-2.5 mb-2 border border-amber-200 overflow-hidden">
                            <div class="bg-gradient-to-r from-amber-500 to-violet-600 h-full rounded-full transition-all duration-1000" style="width: ${lvlData.progress}%"></div>
                        </div>
                        <div class="text-[11px] text-slate-600 font-bold">
                            ${
                                lvlData.next
                                    ? `${lvlData.pointsNeeded} XP needed for ${lvlData.next.name}`
                                    : 'Maximum rank reached!'
                            }
                        </div>
                    </div>
                `;
                endSummary.classList.remove('hidden');

                if (isStudioRadarPreview) {
                    triggerRewardModalOnce({
                        visitKey: `radar_preview_${p.id}`,
                        variant: 'radar',
                        title: 'Preview Mode',
                        bodyHtml: '<p class="text-slate-600 text-sm">Activating the Money Radar in Studio preview does not consume it.</p>',
                        buttonLabel: 'Got it'
                    });
                } else if (state.lastRadarActivationInfo && state.lastRadarActivationInfo.gameId === window.config.cloudId) {
                    const items = Array.isArray(state.lastRadarActivationInfo.newlyUnlockedGames)
                        ? state.lastRadarActivationInfo.newlyUnlockedGames
                        : [];
                    if (items.length === 0) {
                        triggerRewardModalOnce({
                            visitKey: `radar_${window.config.cloudId}_${p.id}`,
                            variant: 'radar',
                            title: 'Money Radar Activated!',
                            bodyHtml:
                                '<p class="text-slate-600 text-sm">There are currently no new undiscovered secret money stashes on the map.</p>',
                            buttonLabel: 'Got it'
                        });
                    } else {
                        const listItems = items
                            .map((item: any) => {
                                const distText =
                                    typeof item.distanceMeters === 'number'
                                        ? item.distanceMeters >= 1000
                                            ? `${(item.distanceMeters / 1000).toFixed(1)} km`
                                            : `${item.distanceMeters} m`
                                        : '';
                                return `<li class="flex items-center justify-between text-xs bg-slate-50 px-3 py-2.5 rounded-xl border border-amber-200"><span class="text-amber-800 font-bold truncate mr-2">🔐 ${escapeCommunityHtml(
                                    item.title
                                )}</span>${
                                    distText
                                        ? `<span class="text-emerald-700 font-mono-num font-bold text-[11px] shrink-0">${distText}</span>`
                                        : ''
                                }</li>`;
                            })
                            .join('');
                        const unlockedLabel = items.length === 1 ? '1 stash unlocked' : `${items.length} stashes unlocked`;
                        triggerRewardModalOnce({
                            visitKey: `radar_${window.config.cloudId}_${p.id}`,
                            variant: 'radar',
                            title: 'Money Radar Activated!',
                            bodyHtml: `<p class="text-amber-700 text-xs font-bold uppercase tracking-wider mb-3">${unlockedLabel}</p><ul class="space-y-2 mb-3 text-left">${listItems}</ul><p class="text-[11px] text-emerald-700 uppercase font-bold tracking-wider">Markers have been added to your community map!</p>`,
                            buttonLabel: 'Awesome!'
                        });
                    }
                }

                const showSecretClaimPopup = (claimState: any, visitKey: string) => {
                    if (!claimState) return;
                    if (claimState.isPreview && claimState.reward) {
                        triggerRewardModalOnce({
                            visitKey,
                            variant: 'money',
                            title: 'Preview Mode',
                            bodyHtml: `<p class="text-slate-600 text-sm">The reward (<span class="text-emerald-700 font-bold">${formatMoneyAmount(
                                claimState.reward.amount
                            )} ${claimState.reward.currency}</span>) is not credited in Studio preview.</p>`,
                            buttonLabel: 'Got it'
                        });
                    } else if (claimState.reason === 'claimed' && claimState.reward) {
                        triggerRewardModalOnce({
                            visitKey,
                            variant: 'money',
                            title: 'Secret Money Collected!',
                            bodyHtml: `<div class="text-emerald-600 font-black font-mono-num text-3xl my-2">+${formatMoneyAmount(
                                claimState.reward.amount
                            )} ${
                                claimState.reward.currency
                            }</div><p class="text-xs text-slate-600 uppercase font-bold tracking-wider">Added to your Money Collected balance!</p>`,
                            buttonLabel: 'Awesome!'
                        });
                    } else if (claimState.reason === 'already_claimed' && claimState.reward) {
                        triggerRewardModalOnce({
                            visitKey,
                            variant: 'money',
                            title: 'Reward Already Claimed',
                            bodyHtml: `<p class="text-slate-600 text-sm">This reward (<span class="text-emerald-700 font-bold">${formatMoneyAmount(
                                claimState.reward.amount
                            )} ${claimState.reward.currency}</span>) has already been credited to your profile.</p>`,
                            buttonLabel: 'Got it'
                        });
                    } else if (claimState.reason === 'already_found_by_other') {
                        triggerRewardModalOnce({
                            visitKey,
                            variant: 'money',
                            title: 'Already Discovered',
                            bodyHtml: '<p class="text-slate-600 text-sm">This secret money stash has already been found by another player.</p>',
                            buttonLabel: 'Close'
                        });
                    }
                };

                if (isStudioSecretPreview) {
                    showSecretClaimPopup({ isPreview: true, reward: configuredSecretReward }, `secret_preview_${p.id}`);
                } else if (state.lastMoneyClaimResult && state.lastMoneyClaimResult.gameId === window.config.cloudId) {
                    showSecretClaimPopup(state.lastMoneyClaimResult, `secret_${window.config.cloudId}_${p.id}`);
                }

                if (
                    activePinType === 'money_radar' &&
                    !shouldSkipProgressPersistence(state.enteredPlayerModeFrom) &&
                    window.config.cloudId &&
                    !state.userCompletedRadarIds.includes(window.config.cloudId) &&
                    state.radarActivationInFlightId !== window.config.cloudId
                ) {
                    const targetRadarId = window.config.cloudId;
                    state.radarActivationInFlightId = targetRadarId;
                    void (async () => {
                        try {
                            let gamesPool = state.publishedGamesData;
                            if (!Array.isArray(gamesPool) || gamesPool.length === 0) {
                                try {
                                    const snap = await getDocs(collection(db, 'artifacts', appId, 'public', 'data', 'publishedGames'));
                                    if (!snap.empty) {
                                        state.publishedGamesData = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
                                        gamesPool = state.publishedGamesData;
                                    }
                                } catch {
                                    // ignore
                                }
                            }
                            const hasFinishedCandidate = (g: any) => {
                                let parsedLocal: any = null;
                                try {
                                    const ls = localStorage.getItem(`PLAYER_PROGRESS_DATA_${g.id}`);
                                    if (ls) parsedLocal = JSON.parse(ls);
                                } catch {
                                    // ignore
                                }
                                const isRealAuth = Boolean(state.currentUser && !state.currentUser.isAnonymous);
                                const userDone = isGameCompletedByPlayer({
                                    game: g,
                                    visitedGlobal: isRealAuth ? state.globalVisitedPages : [],
                                    solvedGlobal: isRealAuth ? state.globalSolvedPages : [],
                                    completedGameIds: isRealAuth ? state.globalCompletedGameIds : [],
                                    claimedMoneyRewards: isRealAuth ? state.userClaimedMoneyRewards : {},
                                    playerProgress: parsedLocal,
                                    playerUid: isRealAuth ? state.currentUser.uid : null
                                });
                                return (
                                    userDone ||
                                    isTreasureGloballyFound({
                                        game: g,
                                        leaderboardPlayers: state.cachedLeaderboard,
                                        currentUserHasFinished: userDone
                                    })
                                );
                            };
                            const radarPages = Array.isArray(window.config.storyPages) ? window.config.storyPages : [];
                            const fallbackRadarGps = radarPages.find((pg) => pg && pg.pageType === 'gps' && pg.targetLat && pg.targetLng);
                            const radarCoords =
                                state.currentPlayingGameCoords ||
                                (fallbackRadarGps
                                    ? { lat: parseFloat(String(fallbackRadarGps.targetLat)), lng: parseFloat(String(fallbackRadarGps.targetLng)) }
                                    : null);
                            const activation = activateMoneyRadar({
                                radarGameId: targetRadarId,
                                games: gamesPool || [],
                                playerCoords: state.userPos,
                                radarCoords,
                                completedRadarIds: state.userCompletedRadarIds,
                                unlockedSecretMoneyIds: state.userUnlockedSecretMoneyIds,
                                currentUser: state.currentUser,
                                hasFinishedGame: hasFinishedCandidate,
                                maxUnlockCount: 2
                            });
                            if (!activation.alreadyCompleted && !isImpersonating()) {
                                state.userCompletedRadarIds = activation.completedRadarIds;
                                state.userUnlockedSecretMoneyIds = activation.unlockedSecretMoneyIds;
                                saveLocalRadarState(state.currentUser, state.userCompletedRadarIds, state.userUnlockedSecretMoneyIds);
                                if (state.currentUser && !state.currentUser.isAnonymous) {
                                    try {
                                        await setDoc(
                                            doc(db, 'artifacts', appId, 'users', state.currentUser.uid, 'profile', 'stats'),
                                            {
                                                completedRadarIds: state.userCompletedRadarIds,
                                                unlockedSecretMoneyIds: state.userUnlockedSecretMoneyIds
                                            },
                                            { merge: true }
                                        );
                                    } catch {
                                        // ignore
                                    }
                                    const radarUserEmail =
                                        typeof state.currentUser.email === 'string' ? state.currentUser.email.trim() : '';
                                    const radarLeaderboardPatch: any = {
                                        points: state.userTotalPoints,
                                        ...(radarUserEmail ? { email: radarUserEmail } : {}),
                                        photoURL: state.currentUser.photoURL || '',
                                        isAdmin: isAdminUser(state.currentUser),
                                        visitedGlobal: state.globalVisitedPages,
                                        solvedGlobal: state.globalSolvedPages,
                                        completedGameIds: state.globalCompletedGameIds,
                                        completedRadarIds: state.userCompletedRadarIds,
                                        unlockedSecretMoneyIds: state.userUnlockedSecretMoneyIds,
                                        updatedAt: new Date().toISOString()
                                    };
                                    if (state.userNickname) radarLeaderboardPatch.name = state.userNickname;
                                    syncLocalCachedLeaderboardPlayer(state.currentUser.uid, radarLeaderboardPatch);
                                    try {
                                        await setDoc(
                                            doc(db, 'artifacts', appId, 'public', 'data', 'leaderboard', state.currentUser.uid),
                                            radarLeaderboardPatch,
                                            { merge: true }
                                        );
                                    } catch {
                                        // ignore
                                    }
                                }
                                state.lastRadarActivationInfo = {
                                    gameId: targetRadarId,
                                    newlyUnlockedGames: activation.newlyUnlockedGames
                                };
                                const stillOnLastPage =
                                    window.config?.cloudId === targetRadarId &&
                                    state.pSimIdx === (window.config?.storyPages?.length || 0) - 1 &&
                                    document.getElementById('player-view')?.style.display === 'flex';
                                if (stillOnLastPage) {
                                    const items = activation.newlyUnlockedGames || [];
                                    if (items.length === 0) {
                                        triggerRewardModalOnce({
                                            visitKey: `radar_${targetRadarId}_${p.id}`,
                                            variant: 'radar',
                                            title: 'Money Radar Activated!',
                                            bodyHtml:
                                                '<p class="text-slate-600 text-sm">There are currently no new undiscovered secret money stashes on the map.</p>',
                                            buttonLabel: 'Got it'
                                        });
                                    } else {
                                        const listItems = items
                                            .map((item: any) => {
                                                const distText =
                                                    typeof item.distanceMeters === 'number'
                                                        ? item.distanceMeters >= 1000
                                                            ? `${(item.distanceMeters / 1000).toFixed(1)} km`
                                                            : `${item.distanceMeters} m`
                                                        : '';
                                                return `<li class="flex items-center justify-between text-xs bg-slate-50 px-3 py-2.5 rounded-xl border border-amber-200"><span class="text-amber-800 font-bold truncate mr-2">🔐 ${escapeCommunityHtml(
                                                    item.title
                                                )}</span>${
                                                    distText
                                                        ? `<span class="text-emerald-700 font-mono-num font-bold text-[11px] shrink-0">${distText}</span>`
                                                        : ''
                                                }</li>`;
                                            })
                                            .join('');
                                        const unlockedLabel =
                                            items.length === 1 ? '1 stash unlocked' : `${items.length} stashes unlocked`;
                                        triggerRewardModalOnce({
                                            visitKey: `radar_${targetRadarId}_${p.id}`,
                                            variant: 'radar',
                                            title: 'Money Radar Activated!',
                                            bodyHtml: `<p class="text-amber-700 text-xs font-bold uppercase tracking-wider mb-3">${unlockedLabel}</p><ul class="space-y-2 mb-3 text-left">${listItems}</ul><p class="text-[11px] text-emerald-700 uppercase font-bold tracking-wider">Markers have been added to your community map!</p>`,
                                            buttonLabel: 'Awesome!'
                                        });
                                    }
                                }
                                window.initCommunityMap?.();
                                window.renderCommunityGames?.();
                            }
                        } finally {
                            if (state.radarActivationInFlightId === targetRadarId) state.radarActivationInFlightId = null;
                        }
                    })();
                } else if (
                    activePinType === 'secret_money' &&
                    !shouldSkipPlayerLogging({
                        enteredPlayerModeFrom: state.enteredPlayerModeFrom,
                        config: window.config,
                        currentUser: state.currentUser,
                        publishedGames: state.publishedGamesData
                    }) &&
                    window.config.cloudId &&
                    state.currentUser &&
                    !state.currentUser.isAnonymous &&
                    state.moneyClaimInFlightId !== window.config.cloudId
                ) {
                    const targetSecretId = window.config.cloudId;
                    state.moneyClaimInFlightId = targetSecretId;
                    void (async () => {
                        try {
                            if (state.profileLoadPromise && state.loadedProfileUid === state.currentUser.uid) {
                                try {
                                    await state.profileLoadPromise;
                                } catch {
                                    // ignore
                                }
                            }
                            const localMatch = state.publishedGamesData.find((g) => g && g.id === targetSecretId);
                            let serverFoundBy = localMatch?.foundBy || null;
                            try {
                                const freshSnap = await getDoc(
                                    doc(db, 'artifacts', appId, 'public', 'data', 'publishedGames', targetSecretId)
                                );
                                if (freshSnap.exists()) {
                                    const freshData = freshSnap.data();
                                    if (freshData.foundBy) {
                                        serverFoundBy = freshData.foundBy;
                                        if (localMatch) {
                                            localMatch.foundBy = freshData.foundBy;
                                            if (freshData.foundByName) localMatch.foundByName = freshData.foundByName;
                                            if (freshData.foundByPhotoURL) localMatch.foundByPhotoURL = freshData.foundByPhotoURL;
                                            if (freshData.foundByIsAdmin !== undefined) localMatch.foundByIsAdmin = freshData.foundByIsAdmin;
                                            if (freshData.foundAt) localMatch.foundAt = freshData.foundAt;
                                        }
                                    }
                                }
                            } catch {
                                // ignore
                            }

                            const claim = claimSecretMoneyReward({
                                gameId: targetSecretId,
                                config: window.config,
                                currentUser: state.currentUser,
                                enteredPlayerModeFrom: state.enteredPlayerModeFrom,
                                existingFoundBy: serverFoundBy,
                                moneyCollected: state.userMoneyCollected,
                                claimedMoneyRewards: state.userClaimedMoneyRewards,
                                publishedGames: state.publishedGamesData
                            });

                            const foundResolution = resolveTreasureFoundByUpdate({
                                pinType: activePinType,
                                skipLogging: false,
                                cloudId: targetSecretId,
                                currentUserUid: state.currentUser.uid,
                                isAnonymous: state.currentUser.isAnonymous,
                                serverFoundBy
                            });

                            const finderIsAdmin = isAdminUser(state.currentUser);
                            const rawFinderName = !finderIsAdmin
                                ? typeof state.userNickname === 'string' && state.userNickname.trim()
                                    ? state.userNickname.trim()
                                    : typeof state.currentUser.displayName === 'string' && state.currentUser.displayName.trim()
                                      ? state.currentUser.displayName.trim()
                                      : ''
                                : '';
                            const safeFinderName =
                                rawFinderName && !(HIDDEN_NON_ADMIN_PLAYER_NAMES as readonly string[]).includes(rawFinderName.toLowerCase())
                                    ? rawFinderName
                                    : '';
                            const safeFinderPhoto = !finderIsAdmin ? sanitizePlayerAvatarUrl(state.currentUser.photoURL) : '';
                            const foundAtIso = new Date().toISOString();

                            if (foundResolution.shouldUpdateLocal && localMatch) {
                                localMatch.foundBy = foundResolution.resolvedFoundBy;
                                if (foundResolution.shouldPersistToPublishedGame) {
                                    localMatch.foundAt = foundAtIso;
                                    if (finderIsAdmin) localMatch.foundByIsAdmin = true;
                                    if (safeFinderName) localMatch.foundByName = safeFinderName;
                                    if (safeFinderPhoto) localMatch.foundByPhotoURL = safeFinderPhoto;
                                }
                            }
                            if (foundResolution.shouldPersistToPublishedGame && !isImpersonating()) {
                                const foundUpdatePayload = {
                                    foundBy: state.currentUser.uid,
                                    foundAt: foundAtIso,
                                    ...(finderIsAdmin ? { foundByIsAdmin: true } : {}),
                                    ...(safeFinderName ? { foundByName: safeFinderName } : {}),
                                    ...(safeFinderPhoto ? { foundByPhotoURL: safeFinderPhoto } : {})
                                };
                                try {
                                    await setDoc(
                                        doc(db, 'artifacts', appId, 'public', 'data', 'publishedGames', targetSecretId),
                                        foundUpdatePayload,
                                        { merge: true }
                                    );
                                } catch {
                                    // ignore
                                }
                            }

                            if (claim.claimed && claim.reward && !isImpersonating()) {
                                state.userMoneyCollected = claim.moneyCollected;
                                state.userClaimedMoneyRewards = claim.claimedMoneyRewards;
                                saveLocalMoneyState(state.currentUser, state.userMoneyCollected, state.userClaimedMoneyRewards);

                                try {
                                    await setDoc(
                                        doc(db, 'artifacts', appId, 'users', state.currentUser.uid, 'profile', 'stats'),
                                        {
                                            visitedGlobal: state.globalVisitedPages,
                                            completedGameIds: state.globalCompletedGameIds,
                                            moneyCollected: state.userMoneyCollected,
                                            claimedMoneyRewards: state.userClaimedMoneyRewards
                                        },
                                        { merge: true }
                                    );
                                } catch {
                                    // ignore
                                }

                                const claimUserEmail =
                                    typeof state.currentUser.email === 'string' ? state.currentUser.email.trim() : '';
                                const leaderboardPatch: any = {
                                    points: state.userTotalPoints,
                                    ...(claimUserEmail ? { email: claimUserEmail } : {}),
                                    photoURL: state.currentUser.photoURL || '',
                                    isAdmin: isAdminUser(state.currentUser),
                                    visitedGlobal: state.globalVisitedPages,
                                    solvedGlobal: state.globalSolvedPages,
                                    completedGameIds: state.globalCompletedGameIds,
                                    completedRadarIds: state.userCompletedRadarIds,
                                    unlockedSecretMoneyIds: state.userUnlockedSecretMoneyIds,
                                    moneyCollected: state.userMoneyCollected,
                                    claimedMoneyRewards: state.userClaimedMoneyRewards,
                                    updatedAt: new Date().toISOString()
                                };
                                if (state.userNickname) leaderboardPatch.name = state.userNickname;
                                syncLocalCachedLeaderboardPlayer(state.currentUser.uid, leaderboardPatch);
                                try {
                                    await setDoc(
                                        doc(db, 'artifacts', appId, 'public', 'data', 'leaderboard', state.currentUser.uid),
                                        leaderboardPatch,
                                        { merge: true }
                                    );
                                } catch {
                                    // ignore
                                }
                            }

                            window.initCommunityMap?.();
                            window.renderCommunityGames?.();

                            state.lastMoneyClaimResult = { gameId: targetSecretId, reason: claim.reason, reward: claim.reward };
                            const stillOnLastPage =
                                window.config?.cloudId === targetSecretId &&
                                state.pSimIdx === (window.config?.storyPages?.length || 0) - 1 &&
                                document.getElementById('player-view')?.style.display === 'flex';
                            if (stillOnLastPage) {
                                showSecretClaimPopup(state.lastMoneyClaimResult, `secret_${targetSecretId}_${p.id}`);
                            }
                        } finally {
                            if (state.moneyClaimInFlightId === targetSecretId) state.moneyClaimInFlightId = null;
                        }
                    })();
                } else if (
                    !shouldSkipPlayerLogging({
                        enteredPlayerModeFrom: state.enteredPlayerModeFrom,
                        config: window.config,
                        currentUser: state.currentUser,
                        publishedGames: state.publishedGamesData
                    }) &&
                    shouldRecordFoundDiscovery(window.config.mapPinType) &&
                    activePinType !== 'secret_money' &&
                    window.config.cloudId &&
                    state.currentUser &&
                    !state.currentUser.isAnonymous
                ) {
                    const localMatch = state.publishedGamesData.find((g) => g && g.id === window.config.cloudId);
                    if (localMatch && !localMatch.foundBy) localMatch.foundBy = state.currentUser.uid;
                    setDoc(
                        doc(db, 'artifacts', appId, 'public', 'data', 'publishedGames', window.config.cloudId),
                        { foundBy: state.currentUser.uid },
                        { merge: true }
                    ).catch(() => {});
                    window.initCommunityMap?.();
                }
            } else {
                endSummary.classList.add('hidden');
                state.lastRewardPopupVisitKey = null;
                window.closeRewardPopup?.();
            }
        }

        // Trace active GPS waypoint backward from current stage
        window.pActiveTarget = null;
        window.pActiveFallbackUrl = null;
        let traceIdx = state.pSimIdx;
        const visitedTrace = new Set<number>();
        while (traceIdx >= 0 && !visitedTrace.has(traceIdx)) {
            visitedTrace.add(traceIdx);
            const trPage = window.config?.storyPages?.[traceIdx];
            if (trPage && trPage.pageType === 'gps') {
                const tLat = parseFloat(String(trPage.targetLat ?? ''));
                const tLng = parseFloat(String(trPage.targetLng ?? ''));
                if (Number.isFinite(tLat) && Number.isFinite(tLng)) {
                    window.pActiveTarget = { lat: tLat, lng: tLng };
                }
                if (trPage.targetUrl && trPage.targetUrl.trim() !== '') {
                    window.pActiveFallbackUrl = trPage.targetUrl;
                } else if (window.pActiveTarget) {
                    window.pActiveFallbackUrl = `https://www.google.com/maps?q=${tLat},${tLng}`;
                }
                break;
            }
            if (trPage && trPage.prevPageId) {
                const prevMappedIdx = getPageIdxById(trPage.prevPageId);
                traceIdx = prevMappedIdx !== null ? prevMappedIdx : traceIdx - 1;
            } else {
                traceIdx--;
            }
        }

        const newMapStateStr = JSON.stringify({ t: window.pActiveTarget, u: window.pActiveFallbackUrl });
        if (newMapStateStr !== window.pLastMapStateStr) {
            window.pMapSeen = false;
            window.pLastMapStateStr = newMapStateStr;
        }
        if (window.pLastPageId !== p.id) {
            state.pHintIdx = 0;
            window.pLastPageId = p.id;
        }

        const hiddenItems = p.hiddenItems || [];
        if (p.rewards) {
            p.rewards.forEach((r) => {
                if (
                    r.name &&
                    !state.pUsedItems.some((u) => normalizeItemName(u) === normalizeItemName(r.name)) &&
                    !hiddenItems.some((h) => normalizeItemName(h) === normalizeItemName(r.name)) &&
                    !state.pInventory.some((i) => normalizeItemName(i.name) === normalizeItemName(r.name))
                ) {
                    state.pInventory.push({ ...r, seen: false });
                }
            });
        }

        window.pUpdateBadge?.();
        window.savePlayerProgress?.();

        if (p.pageType === 'splash') {
            const ss = document.getElementById('p-splash-screen');
            const st = document.getElementById('p-splash-text');
            if (ss && st) {
                ss.classList.remove('hidden');
                st.classList.remove('splash-text-anim');
                void st.offsetWidth;
                st.classList.add('splash-text-anim');
                st.textContent = p.content || '';
            }
            splashTimer = setTimeout(() => {
                if (p.isPortal && p.portalTargetId) {
                    void window.loadAndPlayPublicGame?.(p.portalTargetId);
                    return;
                }
                if (p.externalUrl) openExternalLinkSafely(p.externalUrl);
                const nextIdx = getPageIdxById(p.nextPageId);
                state.pSimIdx = nextIdx !== null ? nextIdx : state.pSimIdx + 1;
                window.pUpdateUI?.();
            }, 5000);
            return;
        }

        if (p.pageType === 'call') {
            document.getElementById('p-call-screen')?.classList.remove('hidden');
            const nameEl = document.getElementById('p-call-name');
            if (nameEl) nameEl.textContent = p.content || 'Unknown';
            const statusEl = document.getElementById('p-call-status');
            if (statusEl) statusEl.textContent = 'INCOMING CALL';
            const timerEl = document.getElementById('p-call-timer');
            if (timerEl) timerEl.style.display = 'none';
            document.getElementById('p-call-controls')?.classList.remove('hidden');
            document.getElementById('p-active-ui-buttons')?.classList.add('hidden');
            const hAcc = document.getElementById('p-handle-accept');
            const hDec = document.getElementById('p-handle-decline');
            if (hAcc) hAcc.style.transform = 'translateY(0px)';
            if (hDec) hDec.style.transform = 'translateY(0px)';
            const ring = document.getElementById('p-ringtone-audio') as HTMLAudioElement | null;
            if (ring) {
                ring.src = p.ringtoneUrl || 'https://cdn.pixabay.com/audio/2022/03/15/audio_73663a7587.mp3';
                ring.play().catch(() => {});
            }
            return;
        }

        const bgLayer = document.getElementById('p-bg-layer') as HTMLImageElement | null;
        if (bgLayer) {
            bgLayer.src = p.pageBg || window.config?.globalBg || '';
        }

        if (p.pageType === 'item_use') {
            contentLayer?.classList.add('hidden');
            const avImg = document.getElementById('p-avatar-img') as HTMLImageElement | null;
            if (avImg) avImg.style.display = 'none';
            const storyEl = document.getElementById('p-story-text');
            if (storyEl) storyEl.innerHTML = '';
            document.getElementById('p-page-illustration')?.classList.add('hidden');
            const bcEl = document.getElementById('p-button-container');
            if (bcEl) bcEl.innerHTML = '';

            const itemUseIllWrap = document.getElementById('p-item-use-illustration-wrap');
            const itemUseIll = document.getElementById('p-item-use-illustration') as HTMLImageElement | null;
            if (itemUseIllWrap && itemUseIll) {
                if (p.pageImage) {
                    itemUseIll.src = p.pageImage;
                    itemUseIll.onclick = () => {
                        if (Date.now() < pSuppressInventoryClickUntil || pItemDragState) return;
                        window.pOpenZoom?.(p.pageImage!);
                    };
                    itemUseIll.style.cursor = 'zoom-in';
                    itemUseIllWrap.classList.remove('hidden');
                } else {
                    itemUseIllWrap.classList.remove('hidden');
                    itemUseIll.src = p.pageBg || window.config?.globalBg || '';
                    itemUseIll.onclick = null;
                    itemUseIll.style.cursor = 'default';
                }
            }

            const hasUsedItemOnPage = hasUsedItemForPage({
                page: p,
                usedItems: state.pUsedItems,
                solvedItemUsePageIds: state.pSolvedItemUsePageIds,
                inventory: state.pInventory
            });
            document.getElementById('p-item-use-next-btn')?.classList.toggle('hidden', !hasUsedItemOnPage);
            document
                .getElementById('p-item-use-skip-btn')
                ?.classList.toggle('hidden', hasUsedItemOnPage || state.enteredPlayerModeFrom !== 'studio');
            updateGpsDisplays();
            return;
        }

        const formattedSpeaker = formatSpeakerStoryText({
            content: p.content || '',
            avatarId: p.avatarId,
            avatars: window.config?.avatars || [],
            showSpeakerName: window.config?.showSpeakerName !== false
        });
        const avImg = document.getElementById('p-avatar-img') as HTMLImageElement | null;
        if (avImg) {
            if (formattedSpeaker.avatarUrl) {
                avImg.src = formattedSpeaker.avatarUrl;
                avImg.style.display = 'block';
            } else {
                avImg.style.display = 'none';
            }
        }
        const storyTextEl = document.getElementById('p-story-text');
        if (storyTextEl) {
            storyTextEl.innerHTML = formattedSpeaker.html;
        }

        if (state.pSimIdx === 0 && window.config?.liveMap && !window.liveMapNoticeShown) {
            window.liveMapNoticeShown = true;
            const noticeModal = document.getElementById('live-map-notice-modal');
            if (noticeModal) {
                noticeModal.classList.remove('hidden');
                noticeModal.style.display = 'flex';
                pushBackTrapState('player', 'live_map_notice');
            }
        }

        const ill = document.getElementById('p-page-illustration') as HTMLImageElement | null;
        if (ill) {
            if (p.pageImage) {
                ill.src = p.pageImage;
                ill.classList.remove('hidden');
                ill.onclick = () => window.pOpenZoom?.(p.pageImage!);
                ill.style.cursor = 'zoom-in';
            } else {
                ill.classList.add('hidden');
                ill.removeAttribute('src');
            }
        }

        const bc = document.getElementById('p-button-container');
        if (!bc) return;
        bc.innerHTML = '';

        const isTaskPage = [
            'password',
            'qr',
            'machine',
            'pinpad',
            'photopinpad',
            'sliders',
            'shade',
            'clock',
            'puzzle',
            'ar_mindar',
            'morse',
            'gridlock'
        ].includes(p.pageType);

        if (isTaskPage && (!state.currentUser || state.currentUser.isAnonymous)) {
            const loginBtn = document.createElement('button');
            loginBtn.type = 'button';
            loginBtn.className = 'p-action-btn !bg-amber-600 mb-3';
            loginBtn.innerHTML = '<i class="fas fa-user-lock mr-2"></i> LOGIN TO CONTINUE';
            loginBtn.onclick = () => void window.login?.();
            bc.appendChild(loginBtn);
        } else {
            if (p.pageType === 'password') {
                const inp = document.createElement('input');
                inp.className = 'input-style !p-4 !text-xl text-center font-bold mb-3 transition-all';
                inp.placeholder = 'Enter code...';
                bc.appendChild(inp);

                const sb = document.createElement('button');
                sb.type = 'button';
                sb.className = 'p-action-btn';
                sb.textContent = 'UNLOCK';
                sb.onclick = () => {
                    const userPass = inp.value.trim().toLowerCase();
                    let isMatch = false;
                    if (p.allowMultiplePasswords) {
                        const accepted = (p.password || '')
                            .split(',')
                            .map((s) => s.trim().toLowerCase())
                            .filter((s) => s !== '');
                        isMatch = userPass !== '' && accepted.includes(userPass);
                    } else {
                        const correctPass = (p.password || '').trim().toLowerCase();
                        isMatch = correctPass !== '' && userPass === correctPass;
                    }
                    if (isMatch) {
                        advanceFromCurrentPage(5);
                    } else {
                        inp.classList.remove('shake-anim');
                        void inp.offsetWidth;
                        inp.classList.add('shake-anim', '!border-red-500', '!text-red-600');
                        setTimeout(() => inp.classList.remove('shake-anim', '!border-red-500', '!text-red-600'), 450);
                    }
                };
                bc.appendChild(sb);
            } else if (p.pageType === 'qr') {
                const b = document.createElement('button');
                b.type = 'button';
                b.className = 'p-action-btn';
                b.innerHTML = '<i class="fas fa-qrcode mr-2"></i> SCAN QR CODE';
                b.onclick = () => window.pStartQR?.();
                bc.appendChild(b);
            } else if (p.pageType === 'ar') {
                const b = document.createElement('button');
                b.type = 'button';
                b.className = 'p-action-btn !bg-blue-600';
                b.innerHTML = '<i class="fas fa-camera mr-2"></i> START AR CAMERA';
                b.onclick = () => window.pStartAR?.();
                bc.appendChild(b);
            } else if (p.pageType === 'ar_mindar') {
                const b = document.createElement('button');
                b.type = 'button';
                b.className = 'p-action-btn !bg-indigo-600';
                b.innerHTML = '<i class="fas fa-vr-cardboard mr-2"></i> START AR RECOGNITION';
                b.onclick = () => window.pStartMindAR?.(p.arMarkerUrl, p.arOverlayUrl);
                bc.appendChild(b);
            } else if (p.pageType === 'machine') {
                setTimeout(
                    () => window.pStartMachine?.(p.mSym1, p.mSym2, p.mSym3, p.mSym4, p.machineCode, p.machineSecret),
                    50
                );
            } else if (p.pageType === 'pinpad') {
                setTimeout(() => window.pStartPinpad?.(p.pinpadCode || '618', p.pinpadSecret || 'SOLVED!'), 50);
            } else if (p.pageType === 'photopinpad') {
                setTimeout(() => window.pStartPhotoPinpad?.(p.photoPinpadCode || '1234'), 50);
            } else if (p.pageType === 'morse') {
                setTimeout(() => window.pStartMorse?.(p.morseText, p.morseSecret), 50);
            } else if (p.pageType === 'gridlock') {
                setTimeout(
                    () => window.pStartGridlock?.(p.gridlockSize, p.gridlockPattern, p.gridlockInactive, p.gridlockSecret),
                    50
                );
            } else if (p.pageType === 'sliders') {
                setTimeout(
                    () =>
                        window.pStartSliders?.(
                            p.slSym1,
                            p.slSym2,
                            p.slSym3,
                            p.slSym4,
                            p.slVal1,
                            p.slVal2,
                            p.slVal3,
                            p.slVal4,
                            p.slidersSecret
                        ),
                    50
                );
            } else if (p.pageType === 'shade') {
                setTimeout(() => window.pStartShade?.(p.shadeText || '1234'), 50);
            } else if (p.pageType === 'clock') {
                setTimeout(() => window.pStartClock?.(p.clockTime || '12:00', p.clockSecret || 'SOLVED!'), 50);
            } else if (p.pageType === 'puzzle') {
                setTimeout(
                    () =>
                        window.pStartPuzzle?.(
                            parseInt(String(p.puzzleSize || '3'), 10) || 3,
                            p.puzzleImage || '',
                            p.puzzleSecret || 'SOLVED!'
                        ),
                    50
                );
            }
        }

        if (p.pageType === 'choice' && p.choices) {
            p.choices.forEach((c) => {
                if (c.req && !state.pInventory.some((i) => normalizeItemName(i.name) === normalizeItemName(c.req))) return;
                const b = document.createElement('button');
                b.type = 'button';
                b.className = 'p-action-btn';
                b.textContent = c.text || 'Continue';
                b.onclick = () => {
                    const mappedTarget = getPageIdxById(c.targetId);
                    if (mappedTarget !== null) state.pSimIdx = mappedTarget;
                    window.pUpdateUI?.();
                };
                bc.appendChild(b);
            });
        }

        const nr = document.createElement('div');
        nr.className = 'p-nav-row';

        const bB = document.createElement('button');
        bB.type = 'button';
        bB.className = 'p-action-btn btn-secondary';
        bB.textContent = 'Back';
        bB.onclick = () => {
            const mappedPrev = getPageIdxById(p.prevPageId);
            state.pSimIdx = mappedPrev !== null ? mappedPrev : Math.max(0, state.pSimIdx - 1);
            window.pUpdateUI?.();
        };
        nr.appendChild(bB);

        const isTestSkip =
            state.enteredPlayerModeFrom === 'studio' &&
            ['qr', 'gps', 'puzzle', 'ar_mindar', 'clock', 'shade', 'sliders', 'morse', 'gridlock', 'item_use'].includes(
                p.pageType
            );
        if (
            ![
                'password',
                'choice',
                'qr',
                'gps',
                'machine',
                'pinpad',
                'photopinpad',
                'sliders',
                'shade',
                'clock',
                'puzzle',
                'ar_mindar',
                'morse',
                'gridlock',
                'item_use'
            ].includes(p.pageType) ||
            isTestSkip
        ) {
            const bN = document.createElement('button');
            bN.type = 'button';
            bN.className = 'p-action-btn';
            if (isTestSkip) {
                bN.innerHTML = 'Skip (Test) <i class="fas fa-forward ml-2 text-xs"></i>';
                bN.style.background = '#4f46e5';
            } else {
                bN.textContent = 'Next';
            }
            bN.onclick = () => {
                if (isTestSkip && p.rewards && p.rewards.length > 0) {
                    p.rewards.forEach((r) => {
                        if (p.hiddenItems?.some((h) => normalizeItemName(h) === normalizeItemName(r.name))) {
                            p.hiddenItems = p.hiddenItems.filter((h) => normalizeItemName(h) !== normalizeItemName(r.name));
                            if (!state.pInventory.some((i) => normalizeItemName(i.name) === normalizeItemName(r.name))) {
                                state.pInventory.push({ ...r, seen: false });
                            }
                        }
                    });
                }
                if (p.isPortal && p.portalTargetId) {
                    void window.loadAndPlayPublicGame?.(p.portalTargetId);
                    return;
                }
                if (p.externalUrl) openExternalLinkSafely(p.externalUrl);
                const mappedNext = getPageIdxById(p.nextPageId);
                const nextIdx = mappedNext !== null ? mappedNext : state.pSimIdx + 1;
                if (nextIdx >= 0 && nextIdx < (window.config?.storyPages?.length || 0)) {
                    state.pSimIdx = nextIdx;
                }
                window.pUpdateUI?.();
            };
            nr.appendChild(bN);
        }
        bc.appendChild(nr);

        updateGpsDisplays();
    };

    window.pItemUseBack = () => {
        if (Date.now() < pSuppressInventoryClickUntil || pItemDragState) return;
        const p = window.config?.storyPages?.[state.pSimIdx];
        if (!p) return;
        const mappedPrev = getPageIdxById(p.prevPageId);
        state.pSimIdx = mappedPrev !== null ? mappedPrev : Math.max(0, state.pSimIdx - 1);
        window.pUpdateUI?.();
    };

    window.pItemUseNext = () => {
        if (Date.now() < pSuppressInventoryClickUntil || pItemDragState) return;
        const p = window.config?.storyPages?.[state.pSimIdx];
        if (!p || p.pageType !== 'item_use') return;
        if (
            !hasUsedItemForPage({
                page: p,
                usedItems: state.pUsedItems,
                solvedItemUsePageIds: state.pSolvedItemUsePageIds,
                inventory: state.pInventory
            })
        ) {
            return;
        }
        advanceFromCurrentPage(0);
    };

    window.pItemUseSkip = () => {
        if (Date.now() < pSuppressInventoryClickUntil || pItemDragState) return;
        if (state.enteredPlayerModeFrom !== 'studio') return;
        const p = window.config?.storyPages?.[state.pSimIdx];
        if (!p) return;
        if (p.rewards && p.rewards.length > 0) {
            p.rewards.forEach((r) => {
                if (p.hiddenItems?.some((h) => normalizeItemName(h) === normalizeItemName(r.name))) {
                    p.hiddenItems = p.hiddenItems.filter((h) => normalizeItemName(h) !== normalizeItemName(r.name));
                    if (!state.pInventory.some((i) => normalizeItemName(i.name) === normalizeItemName(r.name))) {
                        state.pInventory.push({ ...r, seen: false });
                    }
                }
            });
        }
        advanceFromCurrentPage(0);
    };

    // --- BACKPACK ---
    window.pToggleInventory = () => {
        window.pCancelActiveItemDrag?.();
        const inv = document.getElementById('p-inventory-overlay');
        if (!inv) return;
        const willOpen = inv.style.display !== 'flex';
        inv.style.display = willOpen ? 'flex' : 'none';
        if (willOpen) {
            window.pRenderInventory?.();
            pushBackTrapState('player', 'inventory');
        }
    };

    window.pUpdateBadge = () => {
        const hiddenItems = window.config?.storyPages?.[state.pSimIdx]?.hiddenItems || [];
        const unread = state.pInventory.filter(
            (i) => !i.seen && !hiddenItems.some((h) => normalizeItemName(h) === normalizeItemName(i.name))
        ).length;
        const invBadge = document.getElementById('p-inv-badge');
        if (invBadge) {
            invBadge.textContent = String(unread);
            invBadge.classList.toggle('hidden', unread === 0);
        }
        const mapBadge = document.getElementById('p-map-badge');
        if (mapBadge) {
            mapBadge.classList.toggle('hidden', Boolean(window.pMapSeen || !window.pActiveTarget));
        }
    };

    window.pRenderInventory = () => {
        const currentPage = window.config?.storyPages?.[state.pSimIdx];
        const hiddenItems = currentPage?.hiddenItems || [];
        const list = document.getElementById('p-inv-list');
        if (!list) return;
        list.innerHTML = '';

        const visibleItems = state.pInventory.filter(
            (item) => !hiddenItems.some((h) => normalizeItemName(h) === normalizeItemName(item.name))
        );

        if (visibleItems.length === 0) {
            list.innerHTML =
                '<div class="col-span-full text-center py-12 text-slate-400 text-xs font-bold uppercase tracking-wider">Backpack is empty</div>';
            return;
        }

        visibleItems.forEach((item) => {
            const canGrab = canGrabInventoryItem({
                page: currentPage,
                item,
                combinations: window.config?.itemCombinations
            });
            const card = document.createElement('div');
            card.className = `p-item-card${canGrab ? '' : ' p-item-non-grabbable'}${item.url ? ' p-item-has-image' : ''}`;
            card.dataset.itemName = item.name || '';
            card.draggable = false;
            card.addEventListener('contextmenu', (ev) => ev.preventDefault());
            card.addEventListener('dragstart', (ev) => ev.preventDefault());
            if (canGrab) {
                card.addEventListener('pointerdown', (ev) => startInventoryItemPress(ev, item, card));
            }
            card.onclick = () => {
                if (Date.now() < pSuppressInventoryClickUntil) return;
                item.seen = true;
                window.pUpdateBadge?.();
                if (item.url) window.pOpenZoom?.(item.url);
                window.pRenderInventory?.();
            };
            if (item.url) {
                const img = document.createElement('img');
                img.src = item.url;
                img.draggable = false;
                img.alt = item.name || '';
                card.appendChild(img);
            } else {
                card.innerHTML = `<div class="text-4xl leading-none">${escapeCommunityHtml(
                    item.icon || '📦'
                )}</div><div class="text-[10px] mt-2 text-slate-700 font-bold uppercase truncate w-full">${escapeCommunityHtml(
                    item.name || ''
                )}</div>`;
            }
            list.appendChild(card);
        });
    };

    // --- PLAYER INTERNAL MAP & LIVE GPS ---
    window.pOpenMap = () => {
        window.pMapSeen = true;
        window.pUpdateBadge?.();
        const fallbackBtn = document.getElementById('p-map-fallback-btn');
        if (fallbackBtn) {
            fallbackBtn.classList.toggle('hidden', !window.pActiveFallbackUrl);
        }
        if (window.pActiveTarget && !Number.isNaN(window.pActiveTarget.lat)) {
            const overlay = document.getElementById('p-internal-map-overlay');
            if (overlay) {
                overlay.classList.remove('hidden');
                overlay.style.display = 'flex';
            }
            pushBackTrapState('player', 'player_map');
            window.initPlayerInternalMap?.(window.pActiveTarget.lat, window.pActiveTarget.lng);
        } else if (window.pActiveFallbackUrl) {
            openExternalLinkSafely(window.pActiveFallbackUrl);
        } else {
            showToast('No active GPS target on this page.');
        }
    };

    window.pCloseMap = () => {
        const overlay = document.getElementById('p-internal-map-overlay');
        if (overlay) {
            overlay.style.display = 'none';
            overlay.classList.add('hidden');
        }
    };
    window.closePlayerInternalMap = window.pCloseMap;

    window.pOpenGoogleMapsFallback = () => {
        if (window.pActiveFallbackUrl) {
            openExternalLinkSafely(window.pActiveFallbackUrl);
        }
    };

    window.centerPlayerMapOnUser = () => {
        if (!state.playerMapInstance) return;
        if (state.userPos) {
            state.playerMapInstance.setView([state.userPos.lat, state.userPos.lng], 17);
        } else if (window.pActiveTarget) {
            state.playerMapInstance.setView([window.pActiveTarget.lat, window.pActiveTarget.lng], 16);
        } else {
            showToast('Waiting for GPS location...');
        }
    };

    window.togglePlayerMapLayer = () => {
        if (!state.playerMapInstance) return;
        const btn = document.getElementById('player-map-layer-toggle-btn');
        if (state.playerLayers[state.currentPlayerLayer]) {
            state.playerMapInstance.removeLayer(state.playerLayers[state.currentPlayerLayer]);
        }
        if (state.currentPlayerLayer === 'light') {
            state.currentPlayerLayer = 'satellite';
            if (btn) btn.innerHTML = '<i class="fas fa-moon text-base"></i>';
        } else if (state.currentPlayerLayer === 'satellite') {
            state.currentPlayerLayer = 'dark';
            if (btn) btn.innerHTML = '<i class="fas fa-sun text-base"></i>';
        } else {
            state.currentPlayerLayer = 'light';
            if (btn) btn.innerHTML = '<i class="fas fa-satellite text-base"></i>';
        }
        state.playerMapInstance.addLayer(state.playerLayers[state.currentPlayerLayer]);
    };

    window.updatePlayerMapUserMarker = () => {
        if (!state.playerMapInstance || !state.userPos || typeof L === 'undefined') return;
        if (!state.playerUserMarker) {
            state.playerUserMarker = L.marker([state.userPos.lat, state.userPos.lng], {
                icon: L.divIcon({
                    className: 'user-pos-marker',
                    html: '<div class="user-pulse" style="width:18px;height:18px;background:#0891b2;border-radius:50%;border:3px solid #fff;"></div>',
                    iconSize: [18, 18],
                    iconAnchor: [9, 9]
                }),
                zIndexOffset: 1000
            }).addTo(state.playerMapInstance);
        } else {
            state.playerUserMarker.setLatLng([state.userPos.lat, state.userPos.lng]);
        }
    };

    window.initPlayerInternalMap = (lat: number, lng: number) => {
        if (typeof L === 'undefined') return;
        if (!state.playerMapInstance) {
            state.playerLayers.dark = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                maxNativeZoom: 19,
                maxZoom: 22,
                className: 'map-dark-tiles'
            });
            state.playerLayers.light = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                maxNativeZoom: 19,
                maxZoom: 22
            });
            state.playerLayers.satellite = L.tileLayer('https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}', {
                maxNativeZoom: 20,
                maxZoom: 22
            });
            state.playerMapInstance = L.map('player-map-container', {
                layers: [state.playerLayers[state.currentPlayerLayer]],
                zoomControl: false
            });
            L.control.zoom({ position: 'bottomleft' }).addTo(state.playerMapInstance);
        }
        setTimeout(() => state.playerMapInstance?.invalidateSize(), 120);

        if (!state.playerTargetMarker) {
            state.playerTargetMarker = L.marker([lat, lng], {
                icon: L.divIcon({
                    className: 'custom-pin',
                    html: '<div style="width: 32px; height: 32px; background-color: #e11d48; border-radius: 50%; border: 3px solid #fff; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 12px rgba(0,0,0,0.28); color: white;"><i class="fas fa-flag"></i></div>',
                    iconSize: [32, 32],
                    iconAnchor: [16, 32]
                })
            }).addTo(state.playerMapInstance);
        } else {
            state.playerTargetMarker.setLatLng([lat, lng]);
        }

        if (state.userPos?.lat && state.userPos?.lng) {
            state.playerMapInstance.fitBounds(L.latLngBounds([state.userPos.lat, state.userPos.lng], [lat, lng]), {
                padding: [50, 50],
                maxZoom: 17
            });
        } else {
            state.playerMapInstance.setView([lat, lng], 16);
        }
        window.updatePlayerMapUserMarker?.();

        if (window.config?.liveMap && window.config.cloudId) {
            if (state.livePlayersUnsubscribe) {
                state.livePlayersUnsubscribe();
                state.livePlayersUnsubscribe = null;
            }
            Object.values(state.livePlayerMarkers).forEach((m) => state.playerMapInstance?.removeLayer(m));
            state.livePlayerMarkers = {};

            state.livePlayersUnsubscribe = onSnapshot(
                collection(db, 'artifacts', appId, 'public', 'data', `live_${window.config.cloudId}`),
                (snap) => {
                    const now = Date.now();
                    snap.docs.forEach((docSnap) => {
                        if (docSnap.id === (state.currentUser ? state.currentUser.uid : '')) return;
                        const pData = docSnap.data();
                        const pTime = new Date(pData.updatedAt).getTime();
                        if (now - pTime > 600000) {
                            if (state.livePlayerMarkers[docSnap.id]) {
                                state.playerMapInstance?.removeLayer(state.livePlayerMarkers[docSnap.id]);
                                delete state.livePlayerMarkers[docSnap.id];
                            }
                            return;
                        }
                        let hash = 0;
                        for (let i = 0; i < docSnap.id.length; i++) hash = docSnap.id.charCodeAt(i) + ((hash << 5) - hash);
                        const jLat = ((hash % 100) - 50) * 0.000005;
                        const jLng = (((hash >> 3) % 100) - 50) * 0.000005;
                        const displayLat = pData.lat + jLat;
                        const displayLng = pData.lng + jLng;

                        let pMark = state.livePlayerMarkers[docSnap.id];
                        if (!pMark) {
                            const safeUrl = sanitizePlayerAvatarUrl(pData.photoURL);
                            const avatar = safeUrl
                                ? `<img src="${escapeCommunityHtml(safeUrl)}" class="w-full h-full object-cover rounded-full bg-slate-100">`
                                : '<i class="fas fa-user text-slate-600"></i>';
                            const html = `<div style="position:relative;"><div style="width:32px;height:32px;border-radius:50%;border:2px solid #dc2626;background:#ffffff;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 10px rgba(220,38,38,0.35);z-index:2;position:relative;overflow:hidden;">${avatar}</div><div style="position:absolute;bottom:-6px;left:50%;transform:translateX(-50%);width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-top:8px solid #dc2626;z-index:1;"></div><div style="position:absolute;top:-22px;left:50%;transform:translateX(-50%);background:#ffffff;color:#0f172a;font-size:10px;padding:2px 6px;border-radius:6px;white-space:nowrap;border:1px solid #fca5a5;z-index:3;font-weight:bold;box-shadow:0 2px 6px rgba(15,23,42,0.18);">${escapeCommunityHtml(
                                pData.name || 'Player'
                            )}</div></div>`;
                            pMark = L.marker([displayLat, displayLng], {
                                icon: L.divIcon({
                                    className: 'live-player-marker',
                                    html,
                                    iconSize: [32, 38],
                                    iconAnchor: [16, 38]
                                })
                            }).addTo(state.playerMapInstance);
                            state.livePlayerMarkers[docSnap.id] = pMark;
                        } else {
                            pMark.setLatLng([displayLat, displayLng]);
                        }
                    });
                }
            );
        }
    };

    window.uploadLivePosition = () => {
        if (window.adminStealthMode || state.enteredPlayerModeFrom === 'studio') return;
        if (
            window.config?.liveMap &&
            window.config.cloudId &&
            state.currentUser &&
            !state.currentUser.isAnonymous &&
            document.getElementById('player-view')?.style.display === 'flex' &&
            state.userPos
        ) {
            const liveCol = `live_${window.config.cloudId}`;
            setDoc(
                doc(db, 'artifacts', appId, 'public', 'data', liveCol, state.currentUser.uid),
                {
                    lat: state.userPos.lat,
                    lng: state.userPos.lng,
                    name: state.userNickname || 'Player',
                    photoURL: state.currentUser.photoURL || '',
                    updatedAt: new Date().toISOString()
                },
                { merge: true }
            ).catch(() => {});
        }
    };

    // --- HINT MODAL & ZOOM OVERLAY ---
    const getHintsForCurrentPage = () => {
        const page = window.config?.storyPages?.[state.pSimIdx];
        if (!page) return { page: null, hints: [] as string[] };
        const hints = (page.hints || '')
            .split('\n')
            .map((h) => h.trim())
            .filter(Boolean);
        return { page, hints };
    };

    const showCurrentHintInModal = () => {
        const { page, hints } = getHintsForCurrentPage();
        if (!page || hints.length === 0) return;
        const idx = Math.min(state.pHintIdx, hints.length - 1);
        document.getElementById('hint-confirm-view')?.classList.add('hidden');
        document.getElementById('hint-display-view')?.classList.remove('hidden');
        const textEl = document.getElementById('hint-text');
        if (textEl) textEl.textContent = hints[idx];
        const nextBtn = document.getElementById('hint-next-btn');
        if (nextBtn) {
            nextBtn.classList.toggle('hidden', idx >= hints.length - 1);
        }
    };

    window.pOpenHintModal = () => {
        const { page, hints } = getHintsForCurrentPage();
        if (!page || hints.length === 0) return;

        const actualHintIdx = Math.min(state.pHintIdx, hints.length - 1);
        const isLastHint = actualHintIdx === hints.length - 1;
        const isPassword = page.pageType === 'password';
        const alreadyPenalized = state.globalHintPenalties.includes(page.id);
        const willPenalize = isLastHint && isPassword && !alreadyPenalized;

        const modal = document.getElementById('hint-modal');
        const confirmView = document.getElementById('hint-confirm-view');
        const displayView = document.getElementById('hint-display-view');
        const confirmDesc = document.querySelector('#hint-confirm-view p');

        confirmView?.classList.remove('hidden');
        displayView?.classList.add('hidden');
        if (modal) {
            modal.classList.remove('hidden');
            modal.style.display = 'flex';
        }
        pushBackTrapState('player', 'hint');

        if (confirmDesc) {
            confirmDesc.innerHTML = willPenalize
                ? '<span class="text-amber-700 font-bold uppercase"><i class="fas fa-exclamation-triangle mr-1"></i>Warning!</span><br>This is the final hint. Viewing it disables bonus XP points for solving this stage.'
                : 'Need a clue? Viewing hints for this stage disables bonus XP points when applicable.';
        }
    };
    window.openHintModal = window.pOpenHintModal;

    window.revealHint = () => {
        const { page, hints } = getHintsForCurrentPage();
        if (!page || hints.length === 0) return;
        const actualHintIdx = Math.min(state.pHintIdx, hints.length - 1);
        const isLastHint = actualHintIdx === hints.length - 1;
        if (isLastHint && page.pageType === 'password' && !state.globalHintPenalties.includes(page.id)) {
            void window.deductHintPenalty?.(page.id);
        }
        showCurrentHintInModal();
    };

    window.nextHint = () => {
        const { page, hints } = getHintsForCurrentPage();
        if (!page || hints.length === 0) return;
        if (state.pHintIdx < hints.length - 1) {
            state.pHintIdx++;
            window.savePlayerProgress?.();
        }
        if (state.pHintIdx === hints.length - 1 && page.pageType === 'password' && !state.globalHintPenalties.includes(page.id)) {
            void window.deductHintPenalty?.(page.id);
        }
        showCurrentHintInModal();
    };

    window.closeHintModal = () => {
        const modal = document.getElementById('hint-modal');
        if (modal) {
            modal.style.display = 'none';
            modal.classList.add('hidden');
        }
    };

    window.pOpenZoom = (url: string) => {
        const img = document.getElementById('p-zoomed-img') as HTMLImageElement | null;
        const overlay = document.getElementById('p-zoom-overlay');
        if (!img || !overlay) return;
        img.src = url;
        zoomScale = 1;
        zoomPosX = 0;
        zoomPosY = 0;
        img.style.transform = 'translate(0px, 0px) scale(1)';
        overlay.style.display = 'flex';
        pushBackTrapState('player', 'image_zoom');
    };

    window.pCloseZoom = () => {
        const overlay = document.getElementById('p-zoom-overlay');
        if (overlay) overlay.style.display = 'none';
    };

    // --- PLAY / EDIT / DUPLICATE / DELETE / EXIT ---
    window.loadAndPlayPublicGame = async (gameId: string, options: { autoFullScreen?: boolean } = {}) => {
        const shouldAutoFullScreen = options?.autoFullScreen !== false;
        const isComingFromStudio = document.getElementById('studio-view')?.style.display === 'block';
        const pvEl = document.getElementById('player-view');
        const startedOutsidePlayer = !pvEl || pvEl.style.display !== 'flex';
        let triggeredAutoFullScreen = false;

        const checkPublicPlayPreconditions = (gameDocData: any, gameConfig: any) => {
            const pinType = normalizeMapPinType(gameConfig?.mapPinType);
            if (!isComingFromStudio && !isAdminUser(state.currentUser)) {
                if (pinType === 'secret_money') {
                    const visibility = resolveSecretMoneyVisibilityForUser({
                        game: { id: gameId, ...(gameDocData || {}), config: gameConfig },
                        user: state.currentUser,
                        unlockedSecretMoneyIds: state.userUnlockedSecretMoneyIds
                    });
                    if (!visibility.canSee) {
                        return {
                            allowed: false,
                            requiresLogin: false,
                            message: visibility.isManuallyBlocked
                                ? 'You do not have access to this secret stash.'
                                : 'This secret money stash is still hidden! Activate a Money Radar first!'
                        };
                    }
                }
                if (pinType === 'money_radar' && state.userCompletedRadarIds.includes(gameId)) {
                    return {
                        allowed: false,
                        requiresLogin: false,
                        message: 'You have already activated and used this Money Radar!'
                    };
                }
            }
            if (gameConfig?.liveMap && (!state.currentUser || state.currentUser.isAnonymous)) {
                return {
                    allowed: false,
                    requiresLogin: true,
                    message: 'Login required for Live Multiplayer games!'
                };
            }
            return { allowed: true, requiresLogin: false, message: '' };
        };

        const cachedPublicGame = state.publishedGamesData.find((g) => g && g.id === gameId);
        if (cachedPublicGame && cachedPublicGame.config) {
            const preCheck = checkPublicPlayPreconditions(cachedPublicGame, cachedPublicGame.config);
            if (!preCheck.allowed) {
                showToast(preCheck.message);
                if (preCheck.requiresLogin) void window.login?.();
                return;
            }
        }

        if (shouldAutoFullScreen && !document.fullscreenElement) {
            triggeredAutoFullScreen = enterFullScreen();
        }

        try {
            const docSnap = await getDoc(doc(db, 'artifacts', appId, 'public', 'data', 'publishedGames', gameId));
            if (docSnap.exists()) {
                const docData = docSnap.data();
                const loadedConfig = docData.config;
                const postCheck = checkPublicPlayPreconditions(docData, loadedConfig);
                if (!postCheck.allowed) {
                    if (triggeredAutoFullScreen && startedOutsidePlayer) exitFullScreenIfActive();
                    showToast(postCheck.message);
                    if (postCheck.requiresLogin) void window.login?.();
                    return;
                }

                if (!state.studioConfigBackup) {
                    const backupSource = canLoadConfigInStudio(window.config, state.currentUser, state.publishedGamesData)
                        ? window.config
                        : canLoadConfigInStudio(state.lastUserSaveConfig, state.currentUser, state.publishedGamesData)
                          ? state.lastUserSaveConfig
                          : null;
                    state.studioConfigBackup = JSON.parse(JSON.stringify(backupSource || createFreshDefaultConfig()));
                }
                window.config = JSON.parse(JSON.stringify(loadedConfig));
                state.currentPlayingGameCoords =
                    docData.mapLat != null &&
                    docData.mapLng != null &&
                    !Number.isNaN(parseFloat(docData.mapLat)) &&
                    !Number.isNaN(parseFloat(docData.mapLng))
                        ? { lat: parseFloat(docData.mapLat), lng: parseFloat(docData.mapLng) }
                        : null;
                state.lastRadarActivationInfo = null;
                state.lastMoneyClaimResult = null;
                state.lastRewardPopupVisitKey = null;
                window.closeRewardPopup?.();

                if (state.currentUser && !state.currentUser.isAnonymous) {
                    const cachedProg = isImpersonating() ? getEffectivePlayerProgress(gameId) : null;
                    if (cachedProg) {
                        state.pSimIdx = cachedProg.pSimIdx || 0;
                        state.pInventory = cachedProg.pInventory || [];
                        state.pUsedItems = Array.isArray(cachedProg.pUsedItems) ? cachedProg.pUsedItems : [];
                        state.pSolvedItemUsePageIds = Array.isArray(cachedProg.pSolvedItemUsePageIds)
                            ? cachedProg.pSolvedItemUsePageIds
                            : [];
                        state.pHintIdx = cachedProg.pHintIdx || 0;
                    } else {
                        try {
                            const progSnap = await getDoc(
                                doc(db, 'artifacts', appId, 'users', state.currentUser.uid, 'playerProgress', gameId)
                            );
                            if (progSnap.exists()) {
                                const pData = progSnap.data();
                                state.pSimIdx = pData.pSimIdx || 0;
                                state.pInventory = pData.pInventory || [];
                                state.pUsedItems = Array.isArray(pData.pUsedItems) ? pData.pUsedItems : [];
                                state.pSolvedItemUsePageIds = Array.isArray(pData.pSolvedItemUsePageIds)
                                    ? pData.pSolvedItemUsePageIds
                                    : [];
                                state.pHintIdx = pData.pHintIdx || 0;
                            } else {
                                state.pSimIdx = 0;
                                state.pInventory = [];
                                state.pUsedItems = [];
                                state.pSolvedItemUsePageIds = [];
                                state.pHintIdx = 0;
                            }
                        } catch {
                            state.pSimIdx = 0;
                            state.pInventory = [];
                            state.pUsedItems = [];
                            state.pSolvedItemUsePageIds = [];
                            state.pHintIdx = 0;
                        }
                    }
                } else if (!isImpersonating()) {
                    const saved = localStorage.getItem(`PLAYER_PROGRESS_DATA_${gameId}`);
                    if (saved) {
                        try {
                            const parsed = JSON.parse(saved);
                            state.pSimIdx = parsed.pSimIdx || 0;
                            state.pInventory = parsed.pInventory || [];
                            state.pUsedItems = Array.isArray(parsed.pUsedItems) ? parsed.pUsedItems : [];
                            state.pSolvedItemUsePageIds = Array.isArray(parsed.pSolvedItemUsePageIds)
                                ? parsed.pSolvedItemUsePageIds
                                : [];
                            state.pHintIdx = parsed.pHintIdx || 0;
                        } catch {
                            state.pSimIdx = 0;
                            state.pInventory = [];
                            state.pUsedItems = [];
                            state.pSolvedItemUsePageIds = [];
                            state.pHintIdx = 0;
                        }
                    } else {
                        state.pSimIdx = 0;
                        state.pInventory = [];
                        state.pUsedItems = [];
                        state.pSolvedItemUsePageIds = [];
                        state.pHintIdx = 0;
                    }
                } else {
                    state.pSimIdx = 0;
                    state.pInventory = [];
                    state.pUsedItems = [];
                    state.pSolvedItemUsePageIds = [];
                    state.pHintIdx = 0;
                }

                window.config.cloudId = gameId;
                window.config.authorId = docData.authorId || window.config.authorId;

                if (pvEl?.style.display !== 'flex') {
                    state.enteredPlayerModeFrom = isComingFromStudio ? 'studio' : 'community';
                    window.togglePlayerMode?.({ autoFullScreen: shouldAutoFullScreen });
                } else {
                    window.pUpdateUI?.();
                }
            } else {
                if (triggeredAutoFullScreen && startedOutsidePlayer) exitFullScreenIfActive();
                showToast('Game not found!');
            }
        } catch {
            if (triggeredAutoFullScreen && startedOutsidePlayer) exitFullScreenIfActive();
            showToast('Error loading adventure.');
        }
    };

    window.loadAndEditPublicGame = async (gameId: string) => {
        if (isImpersonating()) {
            showToast('Editing disabled while View-As mode is active.');
            return;
        }
        if (!state.currentUser || state.currentUser.isAnonymous) {
            showToast('Login required to edit!');
            void window.login?.();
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
                window.config.storyPages = [createDefaultStoryPage()];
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
            showToast('Disabled while View-As mode is active.');
            return;
        }
        if (!state.currentUser || state.currentUser.isAnonymous) {
            showToast('Login required to duplicate!');
            void window.login?.();
            return;
        }
        const cachedGame = state.publishedGamesData.find((g) => g && g.id === gameId);
        if (cachedGame && !canManagePublishedGame(cachedGame, state.currentUser)) {
            showToast('You can only copy your own games!');
            return;
        }
        openConfirmModal('Duplicate?', 'Create a copy of this adventure in Studio?', 'copy', async () => {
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
            showToast('Disabled while View-As mode is active.');
            return;
        }
        if (!state.currentUser || state.currentUser.isAnonymous) return;
        const targetGame = state.publishedGamesData.find((g) => g && g.id === gameId);
        if (targetGame && !canManagePublishedGame(targetGame, state.currentUser)) {
            showToast('You can only delete your own games!');
            return;
        }
        openConfirmModal('Delete?', 'Are you sure you want to delete this published adventure?', 'trash', async () => {
            try {
                await deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', 'publishedGames', gameId));
                showToast('Adventure deleted.');
            } catch {
                showToast('Failed to delete adventure.');
            }
        });
    };

    window.togglePlayerMode = (options: { autoFullScreen?: boolean } = {}) => {
        const pv = document.getElementById('player-view');
        const stu = document.getElementById('studio-view');
        const comm = document.getElementById('community-view');
        if (!pv) return;

        if (pv.style.display === 'flex') {
            window.pCancelActiveItemDrag?.();
            window.flushPendingPlayerProgress?.();
            pv.style.display = 'none';
            window.pStopAllAudio?.();
            window.liveMapNoticeShown = false;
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
            if (window.config?.liveMap && window.config.cloudId && state.currentUser) {
                deleteDoc(doc(db, 'artifacts', appId, 'public', 'data', `live_${window.config.cloudId}`, state.currentUser.uid)).catch(
                    () => {}
                );
            }

            state.currentPlayingGameCoords = null;
            state.lastRadarActivationInfo = null;
            state.lastMoneyClaimResult = null;
            state.lastRewardPopupVisitKey = null;
            window.closeRewardPopup?.();

            if (state.studioConfigBackup) {
                window.config = state.studioConfigBackup;
                state.studioConfigBackup = null;
                ensureStudioConfigAuthorized();
                window.refreshUI?.();
            } else {
                ensureStudioConfigAuthorized();
            }

            const dest = state.enteredPlayerModeFrom === 'studio' ? 'studio' : 'community';
            window.switchView?.(dest);
            if (dest === 'community') {
                window.initCommunityMap?.();
                window.renderCommunityGames?.();
            }
            state.enteredPlayerModeFrom = 'studio';
            exitFullScreenIfActive();
        } else {
            if (stu && stu.style.display === 'block') {
                state.enteredPlayerModeFrom = 'studio';
            }
            if (state.enteredPlayerModeFrom === 'studio') {
                state.pSimIdx = window.currentIdx || 0;
                state.pInventory = [];
                state.pUsedItems = [];
                state.pSolvedItemUsePageIds = [];
                state.pHintIdx = 0;

                for (let i = 0; i < state.pSimIdx; i++) {
                    const pg = window.config?.storyPages?.[i];
                    if (!pg) continue;
                    if (pg.rewards) {
                        pg.rewards.forEach((r) => {
                            if (r.name) {
                                const rNorm = normalizeItemName(r.name);
                                const isHidden = pg.hiddenItems && pg.hiddenItems.some((h) => normalizeItemName(h) === rNorm);
                                if (!isHidden && !state.pInventory.some((item) => normalizeItemName(item.name) === rNorm)) {
                                    state.pInventory.push({ ...r, seen: true });
                                }
                            }
                        });
                    }
                    if (pg.hiddenItems) {
                        pg.hiddenItems.forEach((h) => {
                            const hNorm = normalizeItemName(h);
                            state.pInventory = state.pInventory.filter((item) => normalizeItemName(item.name) !== hNorm);
                        });
                    }
                    if (pg.pageType === 'item_use' && pg.requiredItemName) {
                        const consumed = consumeUsedItemAndComponentsFromInventory(
                            state.pInventory,
                            pg.requiredItemName,
                            window.config?.itemCombinations
                        );
                        consumed.consumedNames.forEach((cn) => {
                            if (cn && !state.pUsedItems.some((u) => normalizeItemName(u) === normalizeItemName(cn))) {
                                state.pUsedItems.push(cn);
                            }
                        });
                        if (pg.id && !state.pSolvedItemUsePageIds.includes(pg.id)) {
                            state.pSolvedItemUsePageIds.push(pg.id);
                        }
                        state.pInventory = consumed.inventory;
                    }
                }
            }
            pv.style.display = 'flex';
            if (stu) stu.style.display = 'none';
            if (comm) comm.style.display = 'none';
            const pd = document.getElementById('points-display');
            if (pd) pd.style.display = 'none';
            pushBackTrapState('player');
            if (options?.autoFullScreen !== false) {
                enterFullScreen();
            }
            window.pUpdateUI?.();
            syncFullscreenIcon();
        }
    };

    window.exitPlayerMode = () => {
        if (document.getElementById('player-view')?.style.display === 'flex') {
            window.togglePlayerMode?.();
        }
    };

    window.playStudioFromBottomNav = () => {
        state.enteredPlayerModeFrom = 'studio';
        window.autoSave?.();
        window.togglePlayerMode?.({ autoFullScreen: false });
    };

    window.pTriggerExitConfirm = () => {
        openConfirmModal('Exit Game', 'Are you sure you want to quit?', 'right-from-bracket', () => {
            window.togglePlayerMode?.();
        });
    };

    window.pResetGame = () => {
        openConfirmModal('Restart Game', 'Are you sure you want to restart from the beginning?', 'rotate-right', () => {
            state.pSimIdx = 0;
            state.pInventory = [];
            state.pUsedItems = [];
            state.pSolvedItemUsePageIds = [];
            state.pHintIdx = 0;
            state.lastRewardPopupVisitKey = null;
            window.pCancelActiveItemDrag?.();
            window.closeRewardPopup?.();
            window.savePlayerProgress?.();
            window.pUpdateUI?.();
        });
    };

    window.togglePlayerFullscreen = () => {
        if (!document.fullscreenElement) {
            enterFullScreen();
        } else {
            exitFullScreenIfActive();
        }
        setTimeout(() => syncFullscreenIcon(), 80);
    };

    // Guarded helper to keep effective chrome synced
    syncEffectiveUserChrome();
    void loadLocalMoneyState;
}
