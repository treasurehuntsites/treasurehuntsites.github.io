export function PlayerMarkup() {
    return (
        <div id="player-view">
            {/* TOP BAR */}
            <div className="bg-white/95 backdrop-blur-md border-b border-slate-200 px-3 sm:px-4 h-12 flex justify-between items-center z-30 shrink-0 shadow-xs">
                <button
                    type="button"
                    onClick={() => window.pTriggerExitConfirm?.()}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-xl text-slate-800 font-bold text-xs flex items-center gap-1.5 transition-all"
                >
                    <i className="fas fa-arrow-left" />
                    <span id="p-exit-label">Exit</span>
                </button>
                <h2 id="p-app-title" className="font-extrabold text-xs sm:text-sm text-slate-900 truncate max-w-[55%] uppercase tracking-wider" />
                <button
                    type="button"
                    onClick={() => window.pResetGame?.()}
                    className="px-3 py-1.5 bg-red-50 hover:bg-red-100 border border-red-200 rounded-xl text-red-700 font-bold text-xs flex items-center gap-1 transition-all"
                    title="Restart Adventure"
                >
                    <i className="fas fa-redo" />
                </button>
            </div>

            {/* VIEWPORT */}
            <div id="p-viewport">
                <img id="p-bg-layer" src={undefined} alt="" />

                <div id="p-gps-bar" className="hidden absolute top-3 left-3 right-3 z-20 bg-white/95 backdrop-blur-md border border-cyan-200 text-slate-900 rounded-xl px-4 py-2.5 flex items-center justify-between shadow-md">
                    <div className="flex items-center gap-2 text-xs font-bold">
                        <i className="fas fa-satellite-dish text-cyan-600 animate-pulse" />
                        <span id="p-dist-val">Searching GPS...</span>
                    </div>
                    <button
                        type="button"
                        onClick={() => window.pOpenMap?.()}
                        className="px-2.5 py-1 bg-cyan-600 hover:bg-cyan-700 text-white rounded-lg text-[10px] font-bold uppercase"
                    >
                        Map
                    </button>
                </div>

                <div id="p-ui-overlay">
                    <div id="p-content-layer" className="p-dialog-box">
                        <button
                            type="button"
                            id="p-hint-btn"
                            onClick={() => window.pOpenHintModal?.()}
                            className="hidden"
                            aria-label="Open Hint"
                            title="Hint"
                        >
                            <i className="fas fa-lightbulb" />
                        </button>
                        <img id="p-avatar-img" src={undefined} alt="" />
                        <div id="p-story-text" />
                        <img id="p-page-illustration" src={undefined} alt="" className="hidden" />
                        <div id="ro-indicator" className="hidden mb-4" />
                        <div id="p-button-container" />
                        <div id="p-end-summary" className="hidden" />
                    </div>

                    <div id="p-item-use-illustration-wrap" className="hidden flex-1 flex flex-col items-center justify-center relative py-4">
                        <img
                            id="p-item-use-illustration"
                            src={undefined}
                            alt=""
                            className="max-w-full rounded-2xl object-contain shadow-lg border border-slate-200 bg-white"
                        />
                        <p
                            id="p-item-use-hint"
                            className="mt-3 px-4 py-1.5 rounded-full bg-white/95 border border-cyan-200 text-cyan-800 text-[11px] font-bold shadow-sm"
                        >
                            Open your backpack and drag the required item onto this scene!
                        </p>
                        <div className="w-full max-w-md mt-3 flex gap-2.5">
                            <div id="p-item-use-back-wrap" className="flex-1 flex">
                                <button
                                    type="button"
                                    onClick={() => window.pItemUseBack?.()}
                                    className="p-action-btn btn-secondary flex-1"
                                >
                                    Back
                                </button>
                            </div>
                            <button
                                type="button"
                                id="p-item-use-next-btn"
                                onClick={() => window.pItemUseNext?.()}
                                className="p-action-btn flex-1 hidden"
                            >
                                Next <i className="fas fa-arrow-right ml-2" />
                            </button>
                            <button
                                type="button"
                                id="p-item-use-skip-btn"
                                onClick={() => window.pItemUseSkip?.()}
                                className="p-action-btn !bg-indigo-600 flex-1 hidden"
                            >
                                Skip (Test)
                            </button>
                        </div>
                    </div>
                </div>

                {/* BACKPACK OVERLAY */}
                <div id="p-inventory-overlay">
                    <div className="flex justify-between items-center mb-3 pb-3 border-b border-slate-200">
                        <div>
                            <h3 className="font-extrabold text-sm text-slate-900 uppercase tracking-wider flex items-center gap-2">
                                <i className="fas fa-briefcase text-violet-600" /> Backpack
                            </h3>
                            <p id="p-inventory-combine-hint" className="text-[11px] text-slate-500">
                                Tap to inspect, or hold and drag to combine or use items
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => window.pToggleInventory?.()}
                            aria-label="Close Backpack"
                            className="w-9 h-9 rounded-full bg-white border border-slate-200 text-slate-600 hover:text-slate-900 flex items-center justify-center shadow-xs"
                        >
                            <i className="fas fa-times" />
                        </button>
                    </div>
                    <div id="p-inv-list" className="grid grid-cols-2 sm:grid-cols-3 gap-3 overflow-y-auto flex-1 content-start pb-6" />
                </div>

                {/* INTERNAL PLAYER MAP OVERLAY */}
                <div id="p-internal-map-overlay" className="hidden fixed inset-0 bg-slate-50 z-[10025] flex-col">
                    <div className="bg-white border-b border-slate-200 px-4 h-12 flex justify-between items-center shadow-xs">
                        <h3 className="font-bold text-xs uppercase tracking-widest text-cyan-700 flex items-center gap-2">
                            <i className="fas fa-map-marked-alt" /> Adventure Map
                        </h3>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                id="p-map-fallback-btn"
                                onClick={() => window.pOpenGoogleMapsFallback?.()}
                                className="hidden px-2.5 py-1 bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 rounded-lg text-[10px] font-bold uppercase"
                            >
                                Google Maps
                            </button>
                            <button
                                type="button"
                                onClick={() => window.pCloseMap?.()}
                                className="px-3 py-1 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg text-xs font-bold text-slate-800"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                    <div className="relative flex-1 bg-slate-100">
                        <div id="player-map-container" className="w-full h-full z-10" />
                        <button
                            type="button"
                            onClick={() => window.centerPlayerMapOnUser?.()}
                            aria-label="Center on user"
                            className="absolute bottom-6 right-4 z-20 w-11 h-11 bg-white hover:bg-slate-50 text-cyan-600 rounded-full flex items-center justify-center shadow-lg border border-slate-200"
                        >
                            <i className="fas fa-crosshairs" />
                        </button>
                        <button
                            type="button"
                            id="player-map-layer-toggle-btn"
                            onClick={() => window.togglePlayerMapLayer?.()}
                            aria-label="Toggle player map style"
                            className="absolute bottom-20 right-4 z-20 w-11 h-11 bg-white hover:bg-slate-50 text-slate-700 rounded-full flex items-center justify-center shadow-lg border border-slate-200"
                        >
                            <i className="fas fa-satellite" />
                        </button>
                    </div>
                </div>
            </div>

            {/* PLAYER BOTTOM NAV */}
            <div className="p-bottom-nav">
                <button type="button" id="p-nav-inv-btn" onClick={() => window.pToggleInventory?.()} className="nav-item">
                    <i className="fas fa-briefcase" />
                    <span>Backpack</span>
                    <span id="p-inv-badge" className="badge hidden">
                        0
                    </span>
                </button>
                <button type="button" id="p-nav-map-btn" onClick={() => window.pOpenMap?.()} className="nav-item">
                    <i className="fas fa-map-marked-alt" />
                    <span>Map</span>
                    <span id="p-map-badge" className="badge hidden">
                        !
                    </span>
                </button>
                <button type="button" id="p-nav-fullscreen-btn" onClick={() => window.togglePlayerFullscreen?.()} className="nav-item">
                    <i id="p-nav-fullscreen-icon" className="fas fa-expand" />
                    <span>Fullscreen</span>
                </button>
            </div>

            {/* DRAGGED ITEM GHOST */}
            <div id="p-dragged-item">
                <div className="p-drag-item-card">
                    <div id="p-dragged-item-icon" className="p-item-icon !w-12 !h-12" />
                    <span id="p-dragged-item-name" className="text-[11px] font-bold uppercase tracking-wider" />
                </div>
            </div>

            {/* IMAGE ZOOM OVERLAY */}
            <div id="p-zoom-overlay" className="p-zoom-overlay">
                <button
                    type="button"
                    onClick={() => window.pCloseZoom?.()}
                    className="fixed top-4 right-4 z-[10060] w-11 h-11 rounded-full bg-white text-slate-900 shadow-lg flex items-center justify-center"
                >
                    <i className="fas fa-times text-lg" />
                </button>
                <img id="p-zoomed-img" src={undefined} alt="Zoomed scene illustration" />
            </div>

            {/* FULLSCREEN PUZZLE & CAMERA OVERLAYS */}
            <div id="p-splash-screen" className="hidden">
                <div id="p-splash-text" />
            </div>

            <div id="p-call-screen" className="hidden">
                <div className="flex flex-col items-center justify-between h-full w-full max-w-sm py-16 px-6">
                    <div className="text-center">
                        <div className="call-avatar-ring mx-auto mb-6">
                            <i className="fas fa-phone-volume text-4xl text-white" />
                        </div>
                        <h2 id="p-call-name" className="text-3xl font-extrabold text-white mb-2">
                            Unknown
                        </h2>
                        <p id="p-call-status" className="text-cyan-400 text-xs font-bold uppercase tracking-widest mb-1">
                            INCOMING CALL
                        </p>
                        <p id="p-call-timer" className="font-mono-num text-xl text-slate-300">
                            00:00
                        </p>
                    </div>
                    <div id="p-call-controls" className="flex justify-around w-full items-center">
                        <div className="flex flex-col items-center gap-2">
                            <div className="swipe-track">
                                <div id="p-handle-decline" className="swipe-handle bg-red-600 shadow-lg">
                                    <i className="fas fa-phone-slash" />
                                </div>
                            </div>
                            <span className="text-[10px] text-red-400 font-bold uppercase">Decline</span>
                        </div>
                        <div className="flex flex-col items-center gap-2">
                            <div className="swipe-track">
                                <div id="p-handle-accept" className="swipe-handle bg-emerald-500 shadow-lg">
                                    <i className="fas fa-phone" />
                                </div>
                            </div>
                            <span className="text-[10px] text-emerald-400 font-bold uppercase">Answer</span>
                        </div>
                    </div>
                    <div id="p-active-ui-buttons" className="hidden w-full flex justify-center">
                        <button
                            type="button"
                            onClick={() => window.pDeclineCall?.()}
                            className="w-16 h-16 rounded-full bg-red-600 text-white text-2xl shadow-xl flex items-center justify-center"
                        >
                            <i className="fas fa-phone-slash" />
                        </button>
                    </div>
                </div>
                <audio id="p-ringtone-audio" loop />
                <audio id="p-voice-audio" />
            </div>

            <div id="p-qr-screen" className="hidden">
                <button
                    type="button"
                    onClick={() => window.pStopQR?.()}
                    className="fixed top-4 right-4 z-[10020] w-11 h-11 rounded-full bg-white text-slate-900 shadow-lg flex items-center justify-center"
                >
                    <i className="fas fa-times" />
                </button>
                <div id="qr-reader" className="w-full max-w-sm rounded-2xl overflow-hidden border-2 border-cyan-500" />
                <p className="mt-4 text-xs text-slate-300 uppercase tracking-widest font-bold">Point camera at QR code</p>
            </div>

            <div id="p-ar-screen" className="hidden">
                <video id="ar-camera-feed" autoPlay playsInline muted />
                <div
                    id="ar-virtual-object"
                    className="fixed top-0 left-0 z-10 w-36 h-36 hidden"
                    style={{ touchAction: 'none' }}
                >
                    <div id="ar-object-content" className="w-full h-full" />
                </div>
                <div className="fixed bottom-4 left-4 right-4 z-20 bg-white/90 backdrop-blur-md p-3 rounded-2xl border border-slate-200 flex items-center gap-3 text-slate-900">
                    <div id="ar-item-selector" className="flex gap-2 overflow-x-auto flex-1" />
                    <input id="ar-size-slider" type="range" min="60" max="260" defaultValue="140" className="w-24 accent-violet-600" />
                    <button
                        type="button"
                        onClick={() => window.pStopAR?.()}
                        className="px-4 py-2 bg-red-600 text-white rounded-xl text-xs font-bold uppercase"
                    >
                        Close
                    </button>
                </div>
            </div>

            <div id="p-mindar-screen" className="hidden">
                <button
                    type="button"
                    onClick={() => window.pStopMindAR?.()}
                    className="fixed top-4 right-4 z-[10030] w-11 h-11 rounded-full bg-white text-slate-900 shadow-lg flex items-center justify-center"
                >
                    <i className="fas fa-times" />
                </button>
                <div id="ar-render-container" />
                <div id="mindar-loading-ui" className="z-20 text-center p-6">
                    <div id="mindar-loading-indicator">
                        <div className="w-12 h-12 border-4 border-cyan-400 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
                    </div>
                    <p id="mindar-status-msg" className="text-sm font-bold text-white uppercase tracking-wider" />
                    <button type="button" id="mindar-start-btn" className="hidden mt-4 px-6 py-2.5 bg-violet-600 rounded-xl font-bold text-xs">
                        Start
                    </button>
                </div>
                <div id="mindar-scanner-ui" className="hidden fixed inset-0 pointer-events-none z-20 flex items-center justify-center">
                    <div id="mindar-scanner-box" className="w-56 h-56 border-2 border-cyan-400/70 rounded-2xl flex items-center justify-center p-4">
                        <img id="mindar-target-silhouette" src={undefined} alt="" className="max-w-full max-h-full opacity-25 object-contain" />
                    </div>
                </div>
                <div id="mindar-hud" className="hidden fixed bottom-8 left-1/2 -translate-x-1/2 z-30">
                    <div id="mindar-hud-text" />
                </div>
                <div id="mindar-camera-overlay" className="hidden fixed inset-0 bg-black/80 z-40 flex items-center justify-center">
                    <button id="mindar-resume-btn" type="button" className="px-6 py-3 bg-emerald-600 text-white rounded-xl font-bold uppercase text-xs">
                        Enable Camera
                    </button>
                </div>
            </div>

            <div id="p-pinpad-screen" className="hidden">
                <button
                    type="button"
                    id="p-pinpad-close-btn"
                    onClick={() => window.pCancelPinpad?.()}
                    className="fixed top-4 right-4 z-[10025] w-11 h-11 rounded-full bg-white text-slate-900 shadow-lg flex items-center justify-center"
                >
                    <i className="fas fa-times" />
                </button>
                <div id="pinpad-container" />
                <div id="ui-overlay-pinpad" className="hidden">
                    <div id="paper-note" className="pinpad-paper hidden">
                        <h1 id="paper-text" />
                        <button type="button" onClick={() => window.pPinpadSolved?.()}>
                            Continue
                        </button>
                    </div>
                </div>
            </div>

            <div id="p-machine-screen" className="hidden">
                <button
                    type="button"
                    onClick={() => window.pCancelMachine?.()}
                    className="fixed top-4 right-4 z-[10025] w-11 h-11 rounded-full bg-white text-slate-900 shadow-lg flex items-center justify-center"
                >
                    <i className="fas fa-times" />
                </button>
                <div className="machine-panel-wrapper">
                    <div id="machine-panel-obj" className="machine-panel">
                        <div className="screw s-tl" />
                        <div className="screw s-tr" />
                        <div className="screw s-bl" />
                        <div className="screw s-br" />
                        <div id="machine-symbols-container" className="machine-symbols-row" />
                        <div className="machine-keypad-grid">
                            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                                <button
                                    key={n}
                                    type="button"
                                    className="machine-push-button"
                                    onClick={(e) => window.pMachineBtnClick?.(e, String(n))}
                                >
                                    {n}
                                </button>
                            ))}
                        </div>
                    </div>
                    <div className="machine-secret-box">
                        <div id="machine-secret-paper" className="machine-secret-paper" onClick={() => window.pMachineSolved?.()} />
                    </div>
                </div>
            </div>

            <div id="p-photopinpad-screen" className="hidden">
                <button
                    type="button"
                    onClick={() => window.pCancelPhotoPinpad?.()}
                    className="fixed top-4 right-4 z-[10025] w-11 h-11 rounded-full bg-white text-slate-900 shadow-lg flex items-center justify-center"
                >
                    <i className="fas fa-times" />
                </button>
                <div id="photo-pinpad-body" className="photo-pinpad-outer">
                    <div className="photo-pinpad-bezel">
                        <div id="photo-pinpad-display" className="photo-pinpad-display" />
                    </div>
                    <div className="photo-pinpad-grid">
                        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((n) => (
                            <button key={n} type="button" className="photo-pinpad-btn" onClick={() => window.pPhotoPinClick?.(n)}>
                                {n}
                            </button>
                        ))}
                        <button type="button" className="photo-pinpad-btn btn-clear" onClick={() => window.pPhotoPinClick?.('C')}>
                            C
                        </button>
                        <button type="button" className="photo-pinpad-btn" onClick={() => window.pPhotoPinClick?.('0')}>
                            0
                        </button>
                        <button type="button" className="photo-pinpad-btn btn-enter" onClick={() => window.pPhotoPinClick?.('#')}>
                            #
                        </button>
                    </div>
                </div>
            </div>

            <div id="p-sliders-screen" className="hidden">
                <button
                    type="button"
                    onClick={() => window.pCancelSliders?.()}
                    className="fixed top-4 right-4 z-[10025] w-11 h-11 rounded-full bg-white text-slate-900 shadow-lg flex items-center justify-center"
                >
                    <i className="fas fa-times" />
                </button>
                <div className="photo-sliders-panel">
                    <div className="photo-sliders-row">
                        {[1, 2, 3, 4].map((idx) => (
                            <div key={idx} className="photo-slider-col">
                                <div id={`sliders-sym-${idx}`} className="photo-slider-sym" />
                                <div className="photo-slider-track-wrap">
                                    <div className="slider-notches">
                                        {[1, 2, 3, 4, 5].map((n) => (
                                            <div key={n} className="slider-notch" />
                                        ))}
                                    </div>
                                    <input
                                        id={`p-sl-${idx}`}
                                        type="range"
                                        min="1"
                                        max="5"
                                        defaultValue="1"
                                        className="vertical-slider"
                                        onInput={() => window.pCheckSliders?.()}
                                    />
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
                <div id="ui-overlay-sliders" className="hidden fixed inset-0 flex items-center justify-center z-20 p-4">
                    <div id="sliders-paper-note" className="pinpad-paper hidden">
                        <h1 id="sliders-paper-text" />
                        <button type="button" onClick={() => window.pSlidersSolved?.()}>
                            Continue
                        </button>
                    </div>
                </div>
            </div>

            <div id="p-shade-screen" className="hidden">
                <button
                    type="button"
                    onClick={() => window.pCancelShade?.()}
                    className="fixed top-4 right-4 z-[10025] w-11 h-11 rounded-full bg-white text-slate-900 shadow-lg flex items-center justify-center"
                >
                    <i className="fas fa-times" />
                </button>
                <div id="shade-paper-body" className="shade-paper-body">
                    <canvas id="shading-canvas" />
                </div>
                <button
                    type="button"
                    onClick={() => window.pShadeDone?.()}
                    className="mt-6 px-8 py-3 bg-violet-600 hover:bg-violet-700 text-white rounded-xl font-bold text-xs uppercase tracking-wider shadow-lg"
                >
                    Continue
                </button>
            </div>

            <div id="p-clock-screen" className="hidden">
                <button
                    type="button"
                    onClick={() => window.pCancelClock?.()}
                    className="fixed top-4 right-4 z-[10025] w-11 h-11 rounded-full bg-white text-slate-900 shadow-lg flex items-center justify-center"
                >
                    <i className="fas fa-times" />
                </button>
                <div id="p-analog-clock" className="analog-clock mb-6">
                    <div className="clock-center" />
                    <div id="clock-hand-hour" className="clock-hand-hour" />
                    <div id="clock-hand-min" className="clock-hand-min" />
                </div>
                <button
                    type="button"
                    onClick={() => window.pCheckClock?.()}
                    className="px-8 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs uppercase tracking-wider shadow-lg"
                >
                    Set Time
                </button>
                <div id="ui-overlay-clock" className="hidden fixed inset-0 flex items-center justify-center z-20 p-4">
                    <div id="clock-paper-note" className="pinpad-paper hidden">
                        <h1 id="clock-paper-text" />
                        <button type="button" onClick={() => window.pClockSolved?.()}>
                            Continue
                        </button>
                    </div>
                </div>
            </div>

            <div id="p-puzzle-screen" className="hidden">
                <button
                    type="button"
                    onClick={() => window.pCancelPuzzle?.()}
                    className="fixed top-4 right-4 z-[10025] w-11 h-11 rounded-full bg-white text-slate-900 shadow-lg flex items-center justify-center"
                >
                    <i className="fas fa-times" />
                </button>
                <div id="p-puzzle-container" className="w-[88vw] max-w-[360px] rounded-xl overflow-hidden shadow-2xl border-4 border-slate-700" />
                <div id="ui-overlay-puzzle" className="hidden fixed inset-0 flex items-center justify-center z-20 p-4">
                    <div id="puzzle-paper-note" className="pinpad-paper hidden">
                        <h1 id="puzzle-paper-text" />
                        <button type="button" onClick={() => window.pPuzzleDone?.()}>
                            Continue
                        </button>
                    </div>
                </div>
            </div>

            <div id="p-morse-screen" className="hidden">
                <button
                    type="button"
                    onClick={() => window.pCancelMorse?.()}
                    className="fixed top-4 right-4 z-[10025] w-11 h-11 rounded-full bg-white text-slate-900 shadow-lg flex items-center justify-center"
                >
                    <i className="fas fa-times" />
                </button>
                <div className="morse-machine-panel">
                    <h3 className="text-amber-300 font-bold uppercase tracking-widest text-xs mb-6">Morse Telegraph</h3>
                    <div className="flex justify-center gap-6">
                        <button type="button" className="morse-btn" onClick={() => window.pMorseClick?.('.')}>
                            <span className="text-4xl font-black">.</span>
                            <span className="text-[10px] uppercase tracking-wider mt-1">DOT</span>
                        </button>
                        <button type="button" className="morse-btn" onClick={() => window.pMorseClick?.('-')}>
                            <span className="text-4xl font-black">-</span>
                            <span className="text-[10px] uppercase tracking-wider mt-1">DASH</span>
                        </button>
                    </div>
                </div>
                <div id="ui-overlay-morse" className="hidden fixed inset-0 flex items-center justify-center z-20 p-4">
                    <div id="morse-paper-note" className="pinpad-paper hidden">
                        <h1 id="morse-paper-text" />
                        <button type="button" onClick={() => window.pMorseSolved?.()}>
                            Continue
                        </button>
                    </div>
                </div>
            </div>

            <div id="p-gridlock-screen" className="hidden">
                <button
                    type="button"
                    onClick={() => window.pCancelGridlock?.()}
                    className="fixed top-4 right-4 z-[10025] w-11 h-11 rounded-full bg-white text-slate-900 shadow-lg flex items-center justify-center"
                >
                    <i className="fas fa-times" />
                </button>
                <div className="photo-gridlock-board">
                    <div id="player-gridlock-container" className="photo-gridlock-grid" />
                </div>
                <div id="ui-overlay-gridlock" className="hidden fixed inset-0 flex items-center justify-center z-20 p-4">
                    <div id="gridlock-paper-note" className="pinpad-paper hidden">
                        <h1 id="gridlock-paper-text" />
                        <button type="button" onClick={() => window.pGridlockSolved?.()}>
                            Continue
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
