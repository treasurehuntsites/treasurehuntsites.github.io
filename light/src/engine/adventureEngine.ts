import { initCommunityEngine } from './communityEngine';
import {
    enterFullScreen,
    initEngineGlobals,
    pushBackTrapState,
    showToast,
    state,
    syncFullscreenIcon
} from './engineState';
import { initAuth, initFirebaseAuth } from './firebaseClient';
import {
    advanceFromCurrentPage,
    awardPoints,
    cancelPlayerTaskScreen,
    initPlayerEngine,
    setupPinchZoom,
    updateGpsDisplays
} from './playerEngine';
import { initPuzzleModules } from './puzzles';
import { initStudioEngine } from './studioEngine';

let initialized = false;
let livePosIntervalId: number | null = null;
let geoWatchId: number | null = null;

const isModalOpenByDisplay = (id: string): boolean => {
    const el = document.getElementById(id);
    if (!el) return false;
    return !el.classList.contains('hidden') && el.style.display !== 'none' && window.getComputedStyle(el).display !== 'none';
};

const isOverlayScreenOpen = (id: string): boolean => {
    const el = document.getElementById(id);
    if (!el) return false;
    return !el.classList.contains('hidden') && window.getComputedStyle(el).display !== 'none';
};

export function initAdventureEngine() {
    if (initialized) return;
    initialized = true;

    initEngineGlobals();

    initPuzzleModules({
        getCurrentPage: () => window.config?.storyPages?.[state.pSimIdx],
        getInventory: () => state.pInventory,
        setInventory: (next) => {
            state.pInventory = next;
        },
        getGlobalBg: () => window.config?.globalBg || '',
        autoSave: () => {
            window.autoSave?.();
        },
        showToast,
        awardPoints,
        advanceFromCurrentPage,
        cancelPlayerTaskScreen,
        pushBackTrapState,
        enterFullScreen
    });

    initCommunityEngine();
    initStudioEngine();
    initPlayerEngine();
    setupPinchZoom();

    const params = new URLSearchParams(window.location.search);
    const deepLinkGameId = params.get('gameId');
    let deepLinkStarted = false;

    window.switchView?.('community');
    window.switchCommunityTab?.('main');

    initAuth();
    initFirebaseAuth({
        onReadyForDeepLink: (gameId) => {
            if (!gameId || deepLinkStarted) return;
            deepLinkStarted = true;
            void window.loadAndPlayPublicGame?.(gameId, { autoFullScreen: false });
        }
    });

    if (deepLinkGameId && !deepLinkStarted) {
        // Community sync runs concurrently; onReadyForDeepLink handles playing when publishedGamesData resolves.
        setTimeout(() => {
            if (!deepLinkStarted && state.publishedGamesData.some((g) => g && g.id === deepLinkGameId)) {
                deepLinkStarted = true;
                void window.loadAndPlayPublicGame?.(deepLinkGameId, { autoFullScreen: false });
            }
        }, 1200);
    }

    const commMainTab = document.getElementById('community-main-tab');
    if (commMainTab) {
        commMainTab.addEventListener('scroll', () => {
            if (commMainTab.scrollTop + commMainTab.clientHeight >= commMainTab.scrollHeight - 250) {
                if (window.renderedGameCount < window.currentFilteredGames.length) {
                    window.renderNextGamesChunk?.();
                }
            }
        });
    }

    const handleFullscreenChange = () => syncFullscreenIcon();
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);

    if (navigator.geolocation && geoWatchId === null) {
        geoWatchId = navigator.geolocation.watchPosition(
            (pos) => {
                state.userPos = { lat: pos.coords.latitude, lng: pos.coords.longitude };
                updateGpsDisplays();
                window.updateCommunityUserMarker?.();
                window.updatePlayerMapUserMarker?.();
            },
            () => {
                // ignore denied/unavailable GPS updates
            },
            { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
        );
    }

    if (livePosIntervalId === null) {
        livePosIntervalId = window.setInterval(() => {
            const pv = document.getElementById('player-view');
            if (pv && pv.style.display === 'flex' && window.config?.liveMap) {
                window.uploadLivePosition?.();
            }
        }, 10000);
    }

    const isItemUseActive = () => {
        const pv = document.getElementById('player-view');
        if (!pv || pv.style.display !== 'flex') return false;
        const p = window.config?.storyPages?.[state.pSimIdx];
        return Boolean(p && p.pageType === 'item_use');
    };

    const isPlayerActive = () => {
        const pv = document.getElementById('player-view');
        return Boolean(pv && pv.style.display === 'flex');
    };

    document.addEventListener('contextmenu', (e) => {
        const target = e.target as HTMLElement | null;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
        if (isItemUseActive() || isPlayerActive()) {
            e.preventDefault();
        }
    });

    document.addEventListener('dragstart', (e) => {
        const target = e.target as HTMLElement | null;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
        if (isItemUseActive() || isPlayerActive()) {
            e.preventDefault();
        }
    });

    document.addEventListener('selectstart', (e) => {
        const target = e.target as HTMLElement | null;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
        if (isItemUseActive()) {
            e.preventDefault();
        }
    });

    window.onpopstate = () => {
        const pinGuide = document.getElementById('pin-guide-modal');
        if (pinGuide && pinGuide.classList.contains('pg-open')) {
            window.closePinGuide?.();
            return;
        }
        if (isModalOpenByDisplay('view-as-modal')) {
            window.closeViewAsModal?.();
            return;
        }
        if (isModalOpenByDisplay('secret-money-access-modal')) {
            window.closeSecretMoneyAccessModal?.();
            return;
        }
        if (isModalOpenByDisplay('user-profile-modal')) {
            window.closeUserProfileModal?.();
            return;
        }
        if (isModalOpenByDisplay('reward-popup-modal')) {
            window.closeRewardPopup?.();
            return;
        }
        if (isModalOpenByDisplay('studio-image-gallery-modal')) {
            window.closeImageGallery?.();
            return;
        }
        if (isModalOpenByDisplay('live-map-notice-modal')) {
            const m = document.getElementById('live-map-notice-modal');
            if (m) {
                m.style.display = 'none';
                m.classList.add('hidden');
            }
            return;
        }
        if (isModalOpenByDisplay('page-stats-modal')) {
            const m = document.getElementById('page-stats-modal');
            if (m) {
                m.style.display = 'none';
                m.classList.add('hidden');
            }
            return;
        }
        if (isModalOpenByDisplay('leaderboard-modal')) {
            window.closeLeaderboard?.();
            return;
        }
        if (isModalOpenByDisplay('studio-map-modal')) {
            window.closeStudioMap?.();
            return;
        }
        if (isModalOpenByDisplay('confirm-modal')) {
            window.closeConfirmModal?.();
            return;
        }
        if (isModalOpenByDisplay('hint-modal')) {
            window.closeHintModal?.();
            return;
        }
        if (isModalOpenByDisplay('map-game-select-modal')) {
            window.closeMapGameSelectModal?.();
            return;
        }
        if (isModalOpenByDisplay('nickname-modal')) {
            const m = document.getElementById('nickname-modal');
            if (m) {
                m.style.display = 'none';
                m.classList.add('hidden');
            }
            return;
        }
        const drawer = document.getElementById('side-drawer');
        if (drawer && drawer.classList.contains('open')) {
            window.closeDrawer?.();
            return;
        }

        const zoomOverlay = document.getElementById('p-zoom-overlay');
        if (zoomOverlay && (zoomOverlay.style.display === 'flex' || window.getComputedStyle(zoomOverlay).display === 'flex')) {
            window.pCloseZoom?.();
            return;
        }
        if (isOverlayScreenOpen('p-internal-map-overlay')) {
            window.pCloseMap?.();
            return;
        }
        if (isOverlayScreenOpen('p-qr-screen')) {
            window.pStopQR?.();
            return;
        }
        if (isOverlayScreenOpen('p-mindar-screen')) {
            window.pStopMindAR?.();
            return;
        }
        if (isOverlayScreenOpen('p-pinpad-screen')) {
            window.pCancelPinpad?.();
            return;
        }
        if (isOverlayScreenOpen('p-machine-screen')) {
            window.pCancelMachine?.();
            return;
        }
        if (isOverlayScreenOpen('p-photopinpad-screen')) {
            window.pCancelPhotoPinpad?.();
            return;
        }
        if (isOverlayScreenOpen('p-morse-screen')) {
            window.pCancelMorse?.();
            return;
        }
        if (isOverlayScreenOpen('p-gridlock-screen')) {
            window.pCancelGridlock?.();
            return;
        }
        if (isOverlayScreenOpen('p-sliders-screen')) {
            window.pCancelSliders?.();
            return;
        }
        if (isOverlayScreenOpen('p-shade-screen')) {
            window.pCancelShade?.();
            return;
        }
        if (isOverlayScreenOpen('p-clock-screen')) {
            window.pCancelClock?.();
            return;
        }
        if (isOverlayScreenOpen('p-puzzle-screen')) {
            window.pCancelPuzzle?.();
            return;
        }
        if (isOverlayScreenOpen('p-ar-screen')) {
            window.pStopAR?.();
            return;
        }
        const pInv = document.getElementById('p-inventory-overlay');
        if (pInv && (pInv.style.display === 'flex' || window.getComputedStyle(pInv).display === 'flex')) {
            window.pToggleInventory?.();
            return;
        }
        const simInv = document.getElementById('sim-inventory-overlay');
        if (simInv && (simInv.style.display === 'flex' || window.getComputedStyle(simInv).display === 'flex')) {
            window.simToggleInventory?.();
            return;
        }
        if (isOverlayScreenOpen('sim-internal-map-screen')) {
            window.simCloseMap?.();
            return;
        }

        const playerView = document.getElementById('player-view');
        if (playerView && playerView.style.display === 'flex') {
            window.pTriggerExitConfirm?.();
            return;
        }
        const studioView = document.getElementById('studio-view');
        if (studioView && studioView.style.display === 'block') {
            window.switchView?.('community');
            return;
        }
        if (window.communityTab === 'map') {
            window.switchCommunityTab?.('main');
        }
    };
}
