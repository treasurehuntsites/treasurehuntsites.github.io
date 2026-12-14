export function GlobalModals() {
    return (
        <>
            {/* NICKNAME MODAL */}
            <div
                id="nickname-modal"
                className="fixed inset-0 bg-slate-900/45 backdrop-blur-sm z-[13000] hidden items-center justify-center p-4"
            >
                <div className="glass-card p-6 md:p-8 max-w-sm w-full mx-4 text-center relative shadow-2xl">
                    <button
                        type="button"
                        onClick={() => {
                            const m = document.getElementById('nickname-modal');
                            if (m) m.style.display = 'none';
                        }}
                        aria-label="Close Nickname Modal"
                        className="absolute top-3 right-3 text-slate-400 hover:text-slate-800 p-2 text-lg transition-colors"
                    >
                        <i className="fas fa-times" />
                    </button>
                    <div className="w-16 h-16 bg-amber-50 text-amber-600 rounded-full flex items-center justify-center mx-auto mb-4 text-2xl border border-amber-200">
                        <i className="fas fa-trophy" />
                    </div>
                    <h3 className="text-lg md:text-xl font-bold mb-2 text-slate-900 uppercase tracking-widest">Set Nickname</h3>
                    <p className="text-slate-600 text-xs mb-6 leading-relaxed">
                        Choose a unique nickname! This name will appear on the public leaderboard when you solve puzzles.
                    </p>
                    <input
                        id="nickname-input"
                        type="text"
                        className="input-style mb-6 text-center font-bold"
                        placeholder="e.g. TreasureHunter99"
                        maxLength={20}
                    />
                    <button
                        type="button"
                        onClick={() => window.saveNickname?.()}
                        className="w-full py-3.5 bg-violet-600 hover:bg-violet-700 text-white rounded-xl font-bold text-xs md:text-sm uppercase tracking-wider transition-all active:scale-95 shadow-md"
                    >
                        SAVE AND CONTINUE
                    </button>
                </div>
            </div>

            {/* LEADERBOARD MODAL */}
            <div
                id="leaderboard-modal"
                className="fixed inset-0 bg-slate-900/45 backdrop-blur-sm z-[13000] hidden items-center justify-center p-4"
            >
                <div className="glass-card p-6 md:p-8 max-w-md w-full mx-4 flex flex-col max-h-[85vh] shadow-2xl">
                    <div className="flex justify-between items-center mb-4 pb-3 border-b border-slate-200">
                        <h3 className="font-bold text-amber-600 uppercase tracking-widest text-sm md:text-base flex items-center gap-2">
                            <i className="fas fa-trophy" /> Leaderboard
                        </h3>
                        <button
                            type="button"
                            onClick={() => window.closeLeaderboard?.()}
                            aria-label="Close Leaderboard"
                            className="text-slate-400 hover:text-slate-800 p-2 text-lg"
                        >
                            <i className="fas fa-times" />
                        </button>
                    </div>

                    <div id="lb-user-progress" className="mb-4 p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                        <div className="flex items-center gap-3">
                            <img
                                id="lb-user-avatar"
                                src={undefined}
                                alt="User"
                                className="hidden w-11 h-11 rounded-full object-cover border-2 border-violet-500 bg-white"
                            />
                            <div
                                id="lb-user-icon"
                                className="w-11 h-11 rounded-full bg-violet-100 border border-violet-200 text-violet-700 flex items-center justify-center text-base"
                            >
                                <i className="fas fa-user" />
                            </div>
                            <div className="flex-1 min-w-0">
                                <div id="lb-user-name" className="text-sm font-extrabold text-slate-900 truncate">
                                    Explorer
                                </div>
                                <div id="lb-user-level-name" className="text-[10px] font-bold text-violet-700 uppercase tracking-wider">
                                    Novice Adventurer
                                </div>
                            </div>
                            <div className="text-right">
                                <div className="text-[9px] text-slate-500 uppercase font-bold">Points</div>
                                <div id="lb-user-points" className="font-mono-num text-base font-black text-amber-600">
                                    0
                                </div>
                            </div>
                        </div>
                        <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                            <div
                                id="lb-progress-bar"
                                className="h-full bg-gradient-to-r from-violet-600 to-cyan-500 transition-all duration-500"
                                style={{ width: '0%' }}
                            />
                        </div>
                        <div id="lb-progress-text" className="text-[11px] text-slate-600 font-medium text-center" />
                    </div>

                    <div id="leaderboard-list" className="overflow-y-auto space-y-2.5 pr-1 flex-1" />
                </div>
            </div>

            {/* STUDIO MAP MODAL */}
            <div
                id="studio-map-modal"
                className="fixed inset-0 bg-slate-900/45 backdrop-blur-sm z-[13000] hidden items-center justify-center p-4"
            >
                <div className="glass-card p-5 max-w-lg w-full mx-4 flex flex-col max-h-[90vh] shadow-2xl">
                    <div className="flex justify-between items-center mb-3 pb-3 border-b border-slate-200">
                        <h3 className="font-bold text-cyan-700 uppercase tracking-widest text-sm flex items-center gap-2">
                            <i className="fas fa-map-marker-alt" /> Pick GPS Coordinates
                        </h3>
                        <button
                            type="button"
                            onClick={() => window.closeStudioMap?.()}
                            aria-label="Close Map Picker"
                            className="text-slate-400 hover:text-slate-800 p-2 text-lg"
                        >
                            <i className="fas fa-times" />
                        </button>
                    </div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                        <p className="text-xs text-slate-600">
                            Pan map or click anywhere to position the GPS pin.
                        </p>
                        <span id="studio-map-coords" className="font-mono-num text-[11px] font-bold text-cyan-700 shrink-0" />
                    </div>
                    <div className="relative w-full h-[360px] rounded-xl overflow-hidden border border-slate-300 bg-slate-100">
                        <div id="studio-map-container" className="w-full h-full z-10" />
                        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
                            <div className="w-8 h-8 rounded-full border-2 border-cyan-600 bg-cyan-500/15 flex items-center justify-center shadow-md -mt-4">
                                <i className="fas fa-map-pin text-cyan-700 text-sm" />
                            </div>
                        </div>
                        <button
                            type="button"
                            id="studio-map-layer-toggle-btn"
                            onClick={() => window.toggleStudioMapLayer?.()}
                            aria-label="Toggle map style"
                            className="absolute bottom-4 right-4 z-20 w-10 h-10 bg-white hover:bg-slate-50 text-slate-700 rounded-full flex items-center justify-center shadow-md border border-slate-200 transition-transform active:scale-95"
                            title="Switch Map Style"
                        >
                            <i className="fas fa-satellite text-base" />
                        </button>
                    </div>
                    <div className="mt-4 flex justify-end gap-2">
                        <button
                            type="button"
                            onClick={() => window.closeStudioMap?.()}
                            className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 rounded-xl font-bold text-xs uppercase tracking-wider transition-all"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={() => window.confirmStudioMap?.()}
                            className="px-6 py-2.5 bg-cyan-600 hover:bg-cyan-700 text-white rounded-xl font-bold text-xs uppercase tracking-wider shadow-sm transition-all"
                        >
                            Save Coordinates
                        </button>
                    </div>
                </div>
            </div>

            {/* CONFIRMATION MODAL */}
            <div
                id="confirm-modal"
                className="fixed inset-0 bg-slate-900/45 backdrop-blur-sm z-[13000] hidden items-center justify-center p-4"
            >
                <div className="glass-card p-6 md:p-8 max-w-sm w-full mx-4 text-center shadow-2xl">
                    <div
                        id="confirm-icon-wrap"
                        className="w-12 h-12 bg-red-50 text-red-600 rounded-full flex items-center justify-center mx-auto mb-3 text-xl border border-red-200"
                    >
                        <i id="confirm-icon" className="fas fa-exclamation-triangle" />
                    </div>
                    <h3 id="confirm-title" className="text-base md:text-lg font-bold mb-2 text-slate-900 uppercase tracking-widest">
                        Confirmation
                    </h3>
                    <p id="confirm-msg" className="text-slate-600 text-xs md:text-sm mb-6 leading-relaxed" />
                    <div className="flex gap-3">
                        <button
                            type="button"
                            onClick={() => window.closeConfirmModal?.()}
                            className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-xl font-bold text-xs md:text-sm uppercase text-slate-700 transition-all"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            id="confirm-ok-btn"
                            className="flex-1 py-3 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold text-xs md:text-sm uppercase shadow-md transition-all active:scale-95"
                        >
                            Confirm
                        </button>
                    </div>
                </div>
            </div>

            {/* HINT MODAL */}
            <div
                id="hint-modal"
                className="fixed inset-0 bg-slate-900/45 backdrop-blur-sm z-[13000] hidden items-center justify-center p-4"
            >
                <div className="glass-card p-6 md:p-8 max-w-sm w-full mx-4 text-center relative border-amber-200 shadow-2xl">
                    <div className="w-12 h-12 bg-amber-50 text-amber-600 rounded-full flex items-center justify-center mx-auto mb-4 text-xl border border-amber-200">
                        <i className="fas fa-lightbulb" />
                    </div>
                    <h3 className="text-lg font-bold mb-2 text-amber-700 uppercase tracking-widest">Hint</h3>
                    <div id="hint-confirm-view" className="hidden space-y-4">
                        <p className="text-xs text-slate-600 leading-relaxed bg-amber-50 border border-amber-200 rounded-xl p-3">
                            Need a clue? Viewing hints for this puzzle disables bonus XP points for this stage.
                        </p>
                        <div className="flex gap-3">
                            <button
                                type="button"
                                onClick={() => window.closeHintModal?.()}
                                className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-xl font-bold text-xs uppercase text-slate-700"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                id="hint-show-btn"
                                onClick={() => window.revealHint?.()}
                                className="flex-1 py-3 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-bold text-xs uppercase shadow-md"
                            >
                                Reveal Hint
                            </button>
                        </div>
                    </div>
                    <div id="hint-display-view" className="space-y-4">
                        <div
                            id="hint-text"
                            className="text-slate-800 text-sm leading-relaxed whitespace-pre-wrap bg-slate-50 border border-slate-200 p-4 rounded-xl min-h-[60px] flex items-center justify-center"
                        />
                        <div className="flex gap-3">
                            <button
                                type="button"
                                id="hint-next-btn"
                                onClick={() => window.nextHint?.()}
                                className="flex-1 py-3 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-bold text-xs md:text-sm uppercase shadow-md transition-all active:scale-95 hidden"
                            >
                                Next hint
                            </button>
                            <button
                                type="button"
                                onClick={() => window.closeHintModal?.()}
                                className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-xl font-bold text-xs md:text-sm uppercase text-slate-700 transition-all"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {/* LIVE MAP NOTICE MODAL */}
            <div
                id="live-map-notice-modal"
                className="fixed inset-0 bg-slate-900/45 backdrop-blur-sm z-[13000] hidden items-center justify-center p-4"
            >
                <div className="glass-card p-6 md:p-8 max-w-sm w-full mx-4 text-center relative border-red-200 shadow-2xl">
                    <div className="w-14 h-14 bg-red-50 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4 text-2xl border border-red-200">
                        <i className="fas fa-map-marked-alt" />
                    </div>
                    <h3 className="text-lg font-bold mb-2 text-red-700 uppercase tracking-widest">Live Map Active</h3>
                    <p className="text-slate-600 text-xs mb-6 leading-relaxed">
                        In this adventure, Live Map is enabled: while playing, your GPS coordinates are shared in real time on the map with
                        the creator and fellow explorers!
                    </p>
                    <button
                        type="button"
                        onClick={() => {
                            const m = document.getElementById('live-map-notice-modal');
                            if (m) m.style.display = 'none';
                        }}
                        className="w-full py-3 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold text-xs uppercase tracking-wider shadow-md transition-all active:scale-95"
                    >
                        Understood
                    </button>
                </div>
            </div>

            {/* MAP GAME SELECT MODAL */}
            <div
                id="map-game-select-modal"
                className="fixed inset-0 bg-slate-900/45 backdrop-blur-sm z-[13000] hidden items-center justify-center p-4"
            >
                <div className="glass-card p-6 md:p-8 max-w-md w-full mx-4 flex flex-col max-h-[82vh] shadow-2xl">
                    <div className="flex justify-between items-center mb-3 pb-3 border-b border-slate-200">
                        <div>
                            <h3 className="font-bold text-violet-700 uppercase tracking-widest text-sm flex items-center gap-2">
                                <i className="fas fa-map-pin" /> Pin to Map Location
                            </h3>
                            <p id="map-selected-coords-label" className="text-[11px] font-mono-num text-slate-500 mt-0.5" />
                        </div>
                        <button
                            type="button"
                            onClick={() => window.closeMapGameSelectModal?.()}
                            aria-label="Close Game Select"
                            className="text-slate-400 hover:text-slate-800 p-2 text-lg"
                        >
                            <i className="fas fa-times" />
                        </button>
                    </div>
                    <button
                        type="button"
                        onClick={() => window.createNewGameAtMapPoint?.()}
                        className="mb-4 w-full py-3 bg-violet-600 hover:bg-violet-700 text-white rounded-xl font-bold text-xs uppercase tracking-wider shadow-sm transition-all flex items-center justify-center gap-2"
                    >
                        <i className="fas fa-plus-circle" /> Create New Adventure Here
                    </button>
                    <div id="map-existing-games-section" className="flex flex-col flex-1 min-h-0">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                            Or link an existing published adventure:
                        </div>
                        <div id="map-game-select-list" className="overflow-y-auto space-y-2.5 pr-1 flex-1" />
                    </div>
                </div>
            </div>

            {/* PAGE STATS MODAL */}
            <div
                id="page-stats-modal"
                className="fixed inset-0 bg-slate-900/45 backdrop-blur-sm z-[13000] hidden items-center justify-center p-4"
            >
                <div className="glass-card p-6 md:p-8 max-w-sm w-full mx-4 flex flex-col max-h-[80vh] shadow-2xl">
                    <div className="flex justify-between items-center mb-4 pb-3 border-b border-slate-200">
                        <h3 className="font-bold text-cyan-700 uppercase tracking-widest text-sm flex items-center gap-2">
                            <i className="fas fa-users" /> Players at this Stage
                        </h3>
                        <button
                            type="button"
                            onClick={() => {
                                const m = document.getElementById('page-stats-modal');
                                if (m) m.style.display = 'none';
                            }}
                            aria-label="Close Page Stats"
                            className="text-slate-400 hover:text-slate-800 p-2 text-lg"
                        >
                            <i className="fas fa-times" />
                        </button>
                    </div>
                    <div id="page-stats-list" className="overflow-y-auto space-y-2 pr-1 flex-1" />
                </div>
            </div>

            {/* USER PROFILE MODAL */}
            <div
                id="user-profile-modal"
                className="fixed inset-0 bg-slate-900/45 backdrop-blur-sm z-[13000] hidden items-center justify-center p-4"
                onClick={(e) => {
                    if (e.target === e.currentTarget) window.closeUserProfileModal?.();
                }}
            >
                <div className="glass-card p-6 md:p-7 max-w-md w-full mx-4 relative shadow-2xl max-h-[90vh] flex flex-col">
                    <button
                        type="button"
                        onClick={() => window.closeUserProfileModal?.()}
                        aria-label="Close User Profile"
                        className="absolute top-3 right-3 text-slate-400 hover:text-slate-800 p-2 text-lg transition-colors"
                    >
                        <i className="fas fa-times" />
                    </button>

                    <div className="flex flex-col items-center text-center mb-4 pt-1 shrink-0">
                        <img
                            id="up-avatar"
                            src={undefined}
                            alt="Profile Avatar"
                            className="w-20 h-20 rounded-full border-4 border-violet-500 object-cover mb-3 shadow-md bg-slate-100"
                        />
                        <h3 id="up-name" className="text-xl font-extrabold text-slate-900 mb-1" />
                        <span
                            id="up-level"
                            className="px-3 py-1 bg-amber-50 text-amber-700 rounded-full text-xs font-bold uppercase tracking-widest border border-amber-200 mb-3"
                        />
                        <div className="flex flex-wrap justify-center gap-2 w-full">
                            <div id="up-points-box" className="px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl flex items-center gap-2">
                                <i className="fas fa-star text-amber-500 text-xs" />
                                <span id="up-points" className="font-mono-num font-bold text-slate-900 text-xs">
                                    0 XP
                                </span>
                            </div>
                            <div
                                id="up-money-box"
                                className="hidden px-3.5 py-2 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-2"
                            >
                                <i className="fas fa-coins text-emerald-600 text-xs" />
                                <span id="up-money-list" className="font-mono-num font-bold text-emerald-800 text-xs" />
                            </div>
                        </div>
                    </div>

                    {/* ADMIN PRIVATE NOTE */}
                    <div id="up-admin-note" className="hidden mb-4 p-3 rounded-xl bg-amber-50/80 border border-amber-200 space-y-2 text-left shrink-0">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-amber-800 flex items-center gap-1.5">
                            <i className="fas fa-shield-alt" /> Admin Player Note
                        </div>
                        <div id="up-admin-note-display" className="hidden text-xs text-slate-700 whitespace-pre-wrap bg-white p-2 rounded-lg border border-amber-100">
                            <span id="up-admin-note-text" />
                        </div>
                        <div id="up-admin-note-editor" className="space-y-2">
                            <textarea
                                id="up-admin-note-input"
                                rows={2}
                                maxLength={300}
                                className="input-style !py-1.5 !px-2.5 text-xs"
                                placeholder="Private admin note..."
                            />
                            <div className="flex gap-2 justify-end">
                                <button
                                    type="button"
                                    id="up-admin-note-clear-btn"
                                    onClick={() => window.clearAdminPlayerNote?.()}
                                    className="px-3 py-1 bg-white hover:bg-red-50 border border-slate-200 text-red-600 rounded-lg text-[10px] font-bold uppercase"
                                >
                                    Clear
                                </button>
                                <button
                                    type="button"
                                    onClick={() => window.saveAdminPlayerNote?.()}
                                    className="px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-[10px] font-bold uppercase"
                                >
                                    Save Note
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* TABS */}
                    <div className="flex gap-2 mb-3 shrink-0">
                        <button
                            type="button"
                            id="up-tab-played"
                            onClick={() => window.switchUserProfileTab?.('played')}
                            className="flex-1 py-2 rounded-xl text-xs font-bold uppercase tracking-wider bg-violet-600 text-white transition-all"
                        >
                            Adventures Played
                        </button>
                        <button
                            type="button"
                            id="up-tab-created"
                            onClick={() => window.switchUserProfileTab?.('created')}
                            className="flex-1 py-2 rounded-xl text-xs font-bold uppercase tracking-wider bg-slate-100 text-slate-700 border border-slate-200 transition-all"
                        >
                            Created Games
                        </button>
                    </div>

                    <div id="up-played-list" className="overflow-y-auto space-y-2 pr-1 flex-1 min-h-[160px]" />
                    <div id="up-created-list" className="hidden overflow-y-auto space-y-2 pr-1 flex-1 min-h-[160px]" />
                </div>
            </div>

            {/* VIEW AS PLAYER ADMIN MODAL */}
            <div
                id="view-as-modal"
                className="fixed inset-0 bg-slate-900/45 backdrop-blur-sm z-[13000] hidden items-center justify-center p-4"
            >
                <div className="glass-card p-6 md:p-8 max-w-md w-full mx-4 relative border-rose-200 shadow-2xl max-h-[85vh] flex flex-col">
                    <div className="flex items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-200">
                        <div className="flex items-center gap-2.5">
                            <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center border border-rose-200">
                                <i className="fas fa-user-secret" />
                            </div>
                            <div>
                                <h3 className="text-sm font-bold text-rose-700 uppercase tracking-wider">Megtekintés mint...</h3>
                                <p className="text-[11px] text-slate-500">Válassz vendég vagy játékos nézetet (csak olvasás)</p>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={() => window.closeViewAsModal?.()}
                            aria-label="Close View As Modal"
                            className="text-slate-400 hover:text-slate-800 p-2 text-lg transition-colors"
                        >
                            <i className="fas fa-times" />
                        </button>
                    </div>
                    <div
                        id="view-as-active-box"
                        className="hidden mb-3 p-2.5 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-2 text-xs"
                    >
                        <span className="font-bold text-rose-700">
                            Active: <span id="view-as-active-name" className="text-slate-900" />
                        </span>
                        <button
                            type="button"
                            onClick={() => window.exitViewAsMode?.()}
                            className="px-2.5 py-1 bg-rose-600 text-white rounded-lg text-[10px] font-bold uppercase"
                        >
                            Reset
                        </button>
                    </div>
                    <button
                        type="button"
                        id="view-as-guest-btn"
                        onClick={() => window.selectViewAsGuest?.()}
                        className="mb-3 w-full py-2.5 px-3 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 flex items-center justify-between"
                    >
                        <span>
                            <i className="fas fa-user-slash text-slate-500 mr-2" /> Guest / Logged Out View
                        </span>
                        <i className="fas fa-chevron-right text-slate-400 text-xs" />
                    </button>
                    <input
                        id="view-as-search"
                        type="text"
                        className="input-style !py-2.5 !px-3.5 text-xs mb-3"
                        placeholder="Keresés név vagy UID alapján..."
                        onInput={() => window.renderViewAsModalList?.()}
                    />
                    <div id="view-as-player-list" className="overflow-y-auto space-y-2 pr-1 flex-1" />
                </div>
            </div>

            {/* SECRET MONEY PLAYER ACCESS MODAL */}
            <div
                id="secret-money-access-modal"
                className="fixed inset-0 bg-slate-900/45 backdrop-blur-sm z-[13000] hidden items-center justify-center p-4"
            >
                <div className="glass-card p-6 md:p-8 max-w-md w-full mx-4 relative border-amber-200 shadow-2xl max-h-[85vh] flex flex-col">
                    <div className="flex items-center justify-between gap-3 mb-3 pb-3 border-b border-slate-200">
                        <div className="flex items-center gap-2.5">
                            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center border border-amber-200">
                                <i className="fas fa-vault" />
                            </div>
                            <div>
                                <h3 className="text-sm font-bold text-amber-700 uppercase tracking-wider">Secret Money Láthatóság</h3>
                                <p id="secret-money-access-game-title" className="text-[11px] text-slate-500 truncate max-w-[230px]">
                                    Egyedi játékos jogosultságok (Engedélyezés / Tiltás)
                                </p>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={() => window.closeSecretMoneyAccessModal?.()}
                            aria-label="Close Secret Money Access"
                            className="text-slate-400 hover:text-slate-800 p-2 text-lg transition-colors"
                        >
                            <i className="fas fa-times" />
                        </button>
                    </div>
                    <div className="flex gap-1.5 mb-3">
                        <button
                            type="button"
                            id="secret-access-tab-all"
                            onClick={() => window.setSecretMoneyAccessFilter?.('all')}
                            className="flex-1 py-1.5 rounded-lg text-[11px] font-bold bg-violet-600 text-white"
                        >
                            All
                        </button>
                        <button
                            type="button"
                            id="secret-access-tab-allow"
                            onClick={() => window.setSecretMoneyAccessFilter?.('allow')}
                            className="flex-1 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200"
                        >
                            Allow (<span id="secret-access-allow-count">0</span>)
                        </button>
                        <button
                            type="button"
                            id="secret-access-tab-block"
                            onClick={() => window.setSecretMoneyAccessFilter?.('block')}
                            className="flex-1 py-1.5 rounded-lg text-[11px] font-bold bg-red-50 text-red-700 border border-red-200"
                        >
                            Block (<span id="secret-access-block-count">0</span>)
                        </button>
                    </div>
                    <input
                        id="secret-money-access-search"
                        type="text"
                        className="input-style !py-2.5 !px-3.5 text-xs mb-3"
                        placeholder="Keresés név vagy UID alapján..."
                        onInput={() => window.renderSecretMoneyAccessList?.()}
                    />
                    <div id="secret-money-access-list" className="overflow-y-auto space-y-2 pr-1 flex-1" />
                </div>
            </div>

            {/* ACTIVE VIEW-AS IMPERSONATION BANNER */}
            <div
                id="view-as-banner"
                className="hidden fixed top-3 left-1/2 -translate-x-1/2 z-[15500] max-w-[95vw] px-4 py-2 rounded-2xl bg-white/95 border border-rose-300 shadow-lg flex items-center gap-3 backdrop-blur-md"
            >
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-700">
                    <i className="fas fa-user-secret text-rose-600" /> Megtekintés mint:{' '}
                    <span id="view-as-banner-name" className="text-slate-900 underline decoration-rose-400" />
                </span>
                <button
                    type="button"
                    onClick={() => window.exitViewAsMode?.()}
                    className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[10px] uppercase tracking-wider transition-all shrink-0"
                >
                    Kilépés
                </button>
            </div>

            {/* RADAR / SECRET MONEY REWARD POPUP MODAL */}
            <div
                id="reward-popup-modal"
                className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[13500] hidden items-center justify-center p-4"
            >
                <div
                    id="reward-popup-card"
                    className="glass-card p-6 md:p-8 max-w-sm w-full mx-4 text-center relative border-emerald-300 shadow-2xl"
                >
                    <div
                        id="reward-popup-icon-box"
                        className="w-16 h-16 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4 text-2xl border border-emerald-200"
                    >
                        <i className="fas fa-satellite-dish" />
                    </div>
                    <h3 id="reward-popup-title" className="text-lg md:text-xl font-bold mb-2 text-emerald-700 uppercase tracking-widest">
                        Money Radar Activated
                    </h3>
                    <div id="reward-popup-body" className="text-slate-700 text-xs md:text-sm mb-6 leading-relaxed space-y-2" />
                    <button
                        type="button"
                        id="reward-popup-close-btn"
                        onClick={() => window.closeRewardPopup?.()}
                        className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs md:text-sm uppercase tracking-wider transition-all active:scale-95 shadow-md"
                    >
                        Great!
                    </button>
                </div>
            </div>

            {/* STUDIO IMAGE GALLERY PICKER MODAL */}
            <div
                id="studio-image-gallery-modal"
                className="fixed inset-0 bg-slate-900/45 backdrop-blur-sm z-[14000] hidden items-center justify-center p-4"
                onClick={(e) => {
                    if (e.target === e.currentTarget) window.closeImageGallery?.();
                }}
            >
                <div className="glass-card p-5 md:p-6 max-w-3xl w-full mx-auto relative border-violet-200 shadow-2xl max-h-[88vh] flex flex-col">
                    <div className="flex items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-200">
                        <div className="flex items-center gap-2.5">
                            <div className="w-9 h-9 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center border border-violet-200">
                                <i className="fas fa-images" />
                            </div>
                            <div>
                                <h3 className="text-sm font-bold text-violet-700 uppercase tracking-wider">Saved Images Gallery</h3>
                                <p id="studio-gallery-subtitle" className="text-[11px] text-slate-500">
                                    Select a previously used image URL (<span id="studio-gallery-target-label">Target field</span>)
                                </p>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={() => window.closeImageGallery?.()}
                            aria-label="Close Gallery"
                            className="text-slate-400 hover:text-slate-800 p-2 text-lg transition-colors"
                        >
                            <i className="fas fa-times" />
                        </button>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2 mb-3">
                        <input
                            id="studio-gallery-search"
                            type="text"
                            className="input-style !py-2 !px-3.5 text-xs flex-1"
                            placeholder="Filter by adventure name, label, or URL..."
                            onInput={() => window.filterStudioImageGallery?.()}
                        />
                        <select
                            id="studio-gallery-category"
                            className="input-style !py-2 !px-3 text-xs sm:w-44"
                            onChange={() => window.filterStudioImageGallery?.()}
                        >
                            <option value="all">All Categories</option>
                            <option value="backgrounds">Backgrounds</option>
                            <option value="scenes">Illustrations</option>
                            <option value="characters_items">Characters & Items</option>
                            <option value="puzzles_ar">Puzzles & AR</option>
                        </select>
                    </div>
                    <div
                        id="studio-gallery-grid"
                        className="overflow-y-auto grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 pr-1 flex-1 min-h-[200px]"
                    />
                    <div className="mt-3 pt-3 border-t border-slate-200 flex items-center justify-between gap-3">
                        <span id="studio-gallery-count" className="text-[11px] text-slate-500 font-semibold" />
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                id="studio-gallery-load-more"
                                onClick={() => window.loadMoreStudioImageGallery?.()}
                                className="hidden px-4 py-2 bg-violet-600 hover:bg-violet-700 text-white rounded-xl font-bold text-xs uppercase tracking-wider transition-all active:scale-95 shadow-sm"
                            >
                                Load More (+10)
                            </button>
                            <button
                                type="button"
                                onClick={() => window.closeImageGallery?.()}
                                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 rounded-xl font-bold text-xs uppercase tracking-wider transition-all"
                            >
                                Cancel
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {/* POINTS FLOATING ANIMATION & TOAST */}
            <div id="points-anim-container" className="fixed inset-0 pointer-events-none z-[13500] hidden" />
            <div
                id="toast-notification"
                className="fixed bottom-24 left-1/2 -translate-x-1/2 bg-slate-900 text-white px-5 py-3 rounded-full text-xs font-bold uppercase tracking-widest shadow-xl z-[20000] transition-opacity duration-300 opacity-0 pointer-events-none"
            />
        </>
    );
}
