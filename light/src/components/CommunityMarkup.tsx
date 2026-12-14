export function CommunityMarkup() {
    return (
        <>
            {/* SIDE DRAWER MENU */}
            <div id="drawer-overlay" onClick={() => window.closeDrawer?.()} />
            <div id="side-drawer">
                <div className="flex items-center justify-between mb-6 pb-4 border-b border-slate-200">
                    <div className="flex items-center gap-3">
                        <img
                            src="https://treasurehuntsites.github.io/kalandmotor/logo.png"
                            alt="Adventure Engine Logo"
                            className="w-8 h-8 rounded-lg shadow-sm"
                        />
                        <span className="font-extrabold text-sm tracking-wide text-slate-900 uppercase">Adventure Engine</span>
                    </div>
                    <button
                        type="button"
                        onClick={() => window.closeDrawer?.()}
                        aria-label="Close Menu"
                        className="text-slate-500 hover:text-slate-900 p-2 rounded-lg hover:bg-slate-100 transition-colors"
                    >
                        <i className="fas fa-times" />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
                    <button
                        type="button"
                        onClick={() => {
                            window.openLeaderboardModal?.();
                            window.closeDrawer?.();
                        }}
                        className="w-full py-3.5 px-4 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 font-bold text-xs uppercase tracking-wider flex items-center gap-3 transition-all"
                    >
                        <i className="fas fa-trophy text-amber-600" /> Leaderboard
                    </button>

                    <button
                        type="button"
                        onClick={() => {
                            window.openPinGuide?.('all');
                            window.closeDrawer?.();
                        }}
                        className="w-full py-3.5 px-4 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 font-bold text-xs uppercase tracking-wider flex items-center gap-3 transition-all"
                    >
                        <i className="fas fa-map-signs text-cyan-600" /> Map Pin Guide
                    </button>

                    <a
                        href="https://discord.gg/j6yV8jY6p6"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full py-3.5 px-4 rounded-xl bg-[#5865F2]/10 hover:bg-[#5865F2]/15 border border-[#5865F2]/25 text-[#4350d8] font-bold text-xs uppercase tracking-wider flex items-center gap-3 transition-all"
                    >
                        <i className="fab fa-discord text-sm" /> Discord Community
                    </a>

                    <button
                        type="button"
                        id="drawer-admin-stealth-btn"
                        aria-pressed="false"
                        onClick={() => window.toggleAdminStealthMode?.()}
                        className="hidden w-full py-3.5 px-4 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 font-bold text-xs uppercase tracking-wider flex items-center gap-3 transition-all"
                    >
                        <i className="fas fa-ghost" /> Stealth Mode: OFF
                    </button>

                    <button
                        type="button"
                        id="drawer-view-as-btn"
                        onClick={() => {
                            window.closeDrawer?.();
                            window.openViewAsModal?.();
                        }}
                        className="hidden w-full py-3.5 px-4 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-bold text-xs uppercase tracking-wider flex items-center gap-3 transition-all"
                    >
                        <i className="fas fa-user-secret" /> Megtekintés mint...
                    </button>

                    <div className="pt-4 mt-4 border-t border-slate-200 space-y-2.5">
                        <button
                            type="button"
                            id="drawer-login-btn"
                            onClick={() => {
                                window.login?.();
                                window.closeDrawer?.();
                            }}
                            className="w-full py-3.5 px-4 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-bold text-xs uppercase tracking-wider flex items-center gap-3 shadow-sm transition-all"
                        >
                            <i className="fab fa-google" /> Google Login
                        </button>

                        <button
                            type="button"
                            id="drawer-logout-btn"
                            onClick={() => {
                                window.logout?.();
                                window.closeDrawer?.();
                            }}
                            className="hidden w-full py-3.5 px-4 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 font-bold text-xs uppercase tracking-wider flex items-center gap-3 transition-all"
                        >
                            <i className="fas fa-sign-out-alt" /> Logout
                        </button>
                    </div>
                </div>

                <div className="text-center text-[10px] text-slate-400 font-mono-num uppercase pt-4 border-t border-slate-100">
                    <span id="drawer-app-version">Adventure Engine v13.0</span>
                </div>
            </div>

            {/* COMMUNITY VIEW */}
            <div id="community-view" className="min-h-screen">
                <header className="w-full bg-white/95 backdrop-blur-md border-b border-slate-200 px-3 sm:px-6 h-14 sticky top-0 z-50 pt-[env(safe-area-inset-top)] shadow-xs">
                    <div className="max-w-6xl mx-auto h-full flex justify-between items-center gap-2">
                        <div className="flex items-center gap-2.5 shrink-0">
                            <button
                                type="button"
                                onClick={() => window.openDrawer?.()}
                                aria-label="Open Navigation Menu"
                                className="text-slate-700 hover:text-slate-900 text-lg p-2 rounded-lg hover:bg-slate-100 transition-colors"
                            >
                                <i className="fas fa-bars" />
                            </button>
                            <div
                                className="flex items-center gap-2.5 cursor-pointer"
                                onClick={() => window.switchCommunityTab?.('main')}
                            >
                                <img
                                    src="https://treasurehuntsites.github.io/kalandmotor/logo.png"
                                    alt="Adventure Engine"
                                    className="w-8 h-8 rounded-lg shadow-xs"
                                />
                                <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900">
                                    ADVENTURE <span className="text-violet-600">ENGINE</span>
                                </h1>
                            </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                            <div
                                id="points-display"
                                onClick={() => window.openUserProfileModal?.()}
                                className="hidden items-center gap-1.5 bg-amber-50 hover:bg-amber-100 px-3 py-1 rounded-full border border-amber-200 cursor-pointer transition-all active:scale-95"
                                title="View My Profile"
                            >
                                <i className="fas fa-star text-amber-500 text-xs" />
                                <span id="points-value" className="font-mono-num font-bold text-slate-900 text-xs sm:text-sm">
                                    0
                                </span>
                            </div>
                            <button
                                type="button"
                                onClick={() => window.openLeaderboardModal?.()}
                                className="w-8 h-8 sm:w-auto sm:px-3 sm:py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 border border-slate-200 text-amber-600 font-bold text-xs flex items-center justify-center gap-1.5 transition-all"
                                title="Leaderboard"
                                aria-label="Leaderboard"
                            >
                                <i className="fas fa-trophy" />
                                <span className="hidden sm:inline text-slate-700">Ranks</span>
                            </button>
                        </div>
                    </div>
                </header>

                {/* MAIN LIST TAB */}
                <div id="community-main-tab" className="p-4 sm:p-6">
                    <div
                        id="community-tags-filter-bar"
                        className="max-w-6xl mx-auto mb-4 flex flex-nowrap sm:flex-wrap overflow-x-auto sm:overflow-visible no-scrollbar gap-2 items-center pb-1 [&_button]:shrink-0"
                    />
                    <div id="community-games-list" className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 pb-8">
                        <div className="col-span-full text-center py-20 text-slate-500">
                            <i className="fas fa-spinner fa-spin text-3xl mb-3 text-violet-600" />
                            <p className="text-sm font-medium">Loading adventures...</p>
                        </div>
                    </div>
                    <div id="community-load-more-container" className="max-w-6xl mx-auto text-center pb-10 hidden">
                        <button
                            type="button"
                            onClick={() => window.loadMoreGames?.()}
                            className="px-6 py-3 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 rounded-xl font-bold text-xs uppercase tracking-wider shadow-xs transition-all active:scale-95"
                        >
                            Load more adventures <i className="fas fa-chevron-down ml-1.5 text-slate-500" />
                        </button>
                    </div>

                    {/* HERO SECTION FOR GUESTS */}
                    <section id="hero-section" className="max-w-6xl mx-auto mb-12 pt-2">
                        <div className="hero-gradient border border-slate-200 rounded-3xl p-6 sm:p-10 mb-6 relative overflow-hidden shadow-sm">
                            <div className="flex flex-col md:flex-row items-center gap-8">
                                <div className="flex-1 text-center md:text-left">
                                    <span className="inline-block px-3 py-1 bg-violet-100 text-violet-700 text-[11px] font-extrabold uppercase tracking-widest rounded-lg mb-4 border border-violet-200">
                                        Interactive Mystery & Treasure Studio
                                    </span>
                                    <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-slate-900 tracking-tight mb-4 leading-[1.12]">
                                        Explore the World.
                                        <br />
                                        <span className="text-violet-600">Create Mysteries.</span>
                                    </h2>
                                    <p className="text-slate-600 text-sm sm:text-base mb-6 max-w-xl leading-relaxed mx-auto md:mx-0">
                                        Build location-based outdoor escape rooms, solve real-world treasure hunts, and link physical objects
                                        with GPS checkpoints, QR scanners, and AR overlays.
                                    </p>
                                    <div className="flex flex-wrap gap-3 justify-center md:justify-start">
                                        <button
                                            type="button"
                                            onClick={() => window.login?.()}
                                            className="px-6 py-3.5 bg-violet-600 hover:bg-violet-700 text-white rounded-xl font-bold text-xs uppercase tracking-wider shadow-md flex items-center gap-2 transition-all active:scale-95"
                                        >
                                            <i className="fab fa-google" /> Sign in with Google
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => window.switchCommunityTab?.('map')}
                                            className="px-6 py-3.5 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 rounded-xl font-bold text-xs uppercase tracking-wider shadow-xs flex items-center gap-2 transition-all active:scale-95"
                                        >
                                            <i className="fas fa-map-marked-alt text-cyan-600" /> Explore Map
                                        </button>
                                    </div>
                                </div>

                                <div className="w-full md:w-[270px] shrink-0">
                                    <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-md text-center">
                                        <div className="w-20 h-20 mx-auto mb-3 rounded-2xl bg-gradient-to-br from-violet-100 via-indigo-50 to-cyan-100 border border-slate-200 flex items-center justify-center shadow-inner">
                                            <img
                                                src="https://treasurehuntsites.github.io/kalandmotor/logo.png"
                                                alt="Adventure Crest"
                                                className="w-14 h-14 object-contain"
                                            />
                                        </div>
                                        <div className="text-xs font-extrabold uppercase tracking-widest text-slate-900 mb-1">
                                            Live Field Engine
                                        </div>
                                        <p className="text-[11px] text-slate-500 leading-relaxed mb-3">
                                            18 interactive scene modules including GPS, Morse, AR recognition, and secret vaults.
                                        </p>
                                        <div className="grid grid-cols-3 gap-1.5 text-[10px] font-bold text-slate-700">
                                            <div className="bg-slate-50 border border-slate-200 rounded-lg py-1.5">GPS</div>
                                            <div className="bg-slate-50 border border-slate-200 rounded-lg py-1.5">QR / AR</div>
                                            <div className="bg-slate-50 border border-slate-200 rounded-lg py-1.5">Puzzles</div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                            <div className="feature-card">
                                <div className="w-10 h-10 rounded-xl bg-cyan-50 border border-cyan-200 flex items-center justify-center text-cyan-700 text-lg mb-3">
                                    <i className="fas fa-satellite-dish" />
                                </div>
                                <h3 className="font-bold text-slate-900 text-sm mb-1 uppercase tracking-wide">Real-World Mechanics</h3>
                                <p className="text-xs text-slate-600 leading-relaxed">
                                    GPS distance triggers, QR codes, tactile pinpads, AR camera targets, and live multiplayer tracking.
                                </p>
                            </div>
                            <div className="feature-card">
                                <div className="w-10 h-10 rounded-xl bg-violet-50 border border-violet-200 flex items-center justify-center text-violet-700 text-lg mb-3">
                                    <i className="fas fa-tools" />
                                </div>
                                <h3 className="font-bold text-slate-900 text-sm mb-1 uppercase tracking-wide">Visual Story Studio</h3>
                                <p className="text-xs text-slate-600 leading-relaxed">
                                    Branching dialogue, inventory item crafting, drag-and-drop scene ordering, and instant mobile preview.
                                </p>
                            </div>
                            <div className="feature-card">
                                <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 text-lg mb-3">
                                    <i className="fas fa-trophy" />
                                </div>
                                <h3 className="font-bold text-slate-900 text-sm mb-1 uppercase tracking-wide">Rewards & Ranks</h3>
                                <p className="text-xs text-slate-600 leading-relaxed">
                                    Earn XP points, discover first-finder treasures, activate Money Radars, and climb the leaderboard.
                                </p>
                            </div>
                        </div>
                    </section>

                    <footer className="max-w-6xl mx-auto border-t border-slate-200 py-8 text-center text-slate-500 text-xs">
                        <div className="flex flex-col sm:flex-row justify-between items-center gap-4">
                            <div className="flex items-center gap-2">
                                <img
                                    src="https://treasurehuntsites.github.io/kalandmotor/logo.png"
                                    alt="Logo"
                                    className="w-5 h-5 rounded opacity-80"
                                />
                                <span className="font-bold text-slate-700">Adventure Engine</span> &copy; 2026
                            </div>
                            <div className="flex gap-6 font-medium">
                                <button
                                    type="button"
                                    onClick={() => window.showToast?.('Privacy: Your progress is stored securely via Google Firebase.')}
                                    className="hover:text-slate-900 transition-colors"
                                >
                                    Privacy
                                </button>
                                <button
                                    type="button"
                                    onClick={() => window.showToast?.('Terms: Fair play required for treasure hunts and cash caches.')}
                                    className="hover:text-slate-900 transition-colors"
                                >
                                    Terms
                                </button>
                                <a
                                    href="https://discord.gg/j6yV8jY6p6"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-violet-600 hover:underline font-bold"
                                >
                                    Discord Support
                                </a>
                            </div>
                        </div>
                    </footer>
                </div>

                {/* COMMUNITY MAP TAB */}
                <div id="community-map-tab" className="hidden w-full relative bg-slate-100">
                    <div id="community-map-container" className="w-full h-full z-10" />
                    <div
                        id="map-center-marker"
                        className="hidden absolute inset-0 pointer-events-none z-20 flex flex-col items-center justify-center"
                    >
                        <div className="w-10 h-10 rounded-full bg-violet-600/20 border-2 border-violet-600 flex items-center justify-center -mt-6 shadow-md">
                            <i className="fas fa-map-pin text-violet-700 text-lg" />
                        </div>
                        <button
                            type="button"
                            id="map-center-coords"
                            onClick={(e) => window.confirmMapLocation?.(e)}
                            className="pointer-events-auto mt-2 px-3.5 py-1.5 rounded-full bg-white/95 hover:bg-violet-600 hover:text-white text-slate-900 border border-violet-300 shadow-lg text-[11px] font-bold font-mono-num transition-colors"
                        >
                            Tap to Pin Here
                        </button>
                    </div>
                    <button
                        type="button"
                        onClick={() => window.centerCommunityMapOnUser?.()}
                        aria-label="Center map on my location"
                        className="absolute bottom-20 sm:bottom-6 right-4 z-20 w-11 h-11 bg-white/95 hover:bg-white text-cyan-600 rounded-full flex items-center justify-center shadow-lg border border-slate-200 transition-transform active:scale-95"
                        title="Center on me"
                    >
                        <i className="fas fa-crosshairs text-base" />
                    </button>
                    <button
                        type="button"
                        id="map-layer-toggle-btn"
                        onClick={() => window.toggleCommunityMapLayer?.()}
                        aria-label="Switch map style"
                        className="absolute bottom-[132px] sm:bottom-20 right-4 z-20 w-11 h-11 bg-white/95 hover:bg-white text-slate-700 rounded-full flex items-center justify-center shadow-lg border border-slate-200 transition-transform active:scale-95"
                        title="Switch Map Style"
                    >
                        <i className="fas fa-satellite text-base" />
                    </button>
                    <button
                        type="button"
                        id="map-pin-filter-btn"
                        onClick={() => window.toggleMapPinFilter?.()}
                        aria-label="Filter map pins"
                        className="hidden absolute top-4 left-4 z-20 px-4 py-2.5 bg-white/95 hover:bg-white text-slate-800 rounded-xl font-bold text-xs flex items-center gap-2 shadow-lg border border-slate-200 transition-all active:scale-95"
                        title="Filter Map Pins"
                    >
                        <i className="fas fa-filter text-amber-500" /> <span id="map-pin-filter-label">All</span>
                    </button>
                    <button
                        type="button"
                        id="map-pin-guide-btn"
                        onClick={() => window.openPinGuide?.('all')}
                        aria-label="Map Pin Guide"
                        className="absolute bottom-36 sm:bottom-36 right-4 z-20 px-3.5 py-2 bg-white/95 hover:bg-white text-slate-700 rounded-full font-bold text-[11px] flex items-center gap-1.5 shadow-lg border border-slate-200 transition-transform active:scale-95"
                        title="Map Pin Guide"
                    >
                        <i className="fas fa-circle-info text-cyan-600" /> <span>Pins</span>
                    </button>
                    <button
                        type="button"
                        id="map-add-pin-btn"
                        onClick={() => window.toggleMapAddMode?.()}
                        className="hidden absolute bottom-20 sm:bottom-6 left-4 z-20 px-4 py-2.5 bg-violet-600 hover:bg-violet-700 text-white rounded-xl font-bold text-xs flex items-center gap-2 shadow-lg transition-all active:scale-95"
                    >
                        <i className="fas fa-map-pin" /> <span id="map-add-pin-text">Place Adventure Here</span>
                    </button>
                    <div
                        id="map-add-instruction"
                        className="hidden absolute top-4 left-1/2 -translate-x-1/2 z-20 bg-white/95 text-slate-900 border border-violet-300 px-4 py-2 rounded-full text-xs font-bold shadow-lg whitespace-nowrap"
                    >
                        Tap anywhere on the map to place your pin!
                    </div>
                </div>

                {/* BOTTOM NAVIGATION (Compact <= 15% viewport height) */}
                <nav
                    id="community-bottom-nav"
                    className="fixed bottom-0 left-0 right-0 h-16 pb-[env(safe-area-inset-bottom)] bg-white/95 backdrop-blur-md border-t border-slate-200 flex justify-around items-center z-[90] shadow-[0_-4px_20px_rgba(15,23,42,0.05)]"
                >
                    <button
                        type="button"
                        id="nav-tab-main"
                        onClick={() => window.switchCommunityTab?.('main')}
                        className="flex flex-col items-center justify-center gap-0.5 text-violet-600 transition-colors w-16 h-full"
                    >
                        <i className="fas fa-home text-lg" />
                        <span className="text-[10px] font-bold uppercase tracking-wider">Main</span>
                    </button>

                    <button
                        type="button"
                        id="nav-tab-map"
                        onClick={() => window.switchCommunityTab?.('map')}
                        className="flex flex-col items-center justify-center gap-0.5 text-slate-500 hover:text-slate-900 transition-colors w-16 h-full"
                    >
                        <i className="fas fa-map-marked-alt text-lg" />
                        <span className="text-[10px] font-bold uppercase tracking-wider">Map</span>
                    </button>

                    <button
                        type="button"
                        id="nav-tab-studio"
                        onClick={() => window.enterStudioMode?.()}
                        className="flex flex-col items-center justify-center -mt-4 group"
                    >
                        <div className="w-11 h-11 rounded-2xl bg-violet-600 group-hover:bg-violet-700 text-white flex items-center justify-center shadow-lg border-2 border-white transition-transform group-active:scale-95">
                            <i className="fas fa-tools text-base" />
                        </div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-700 mt-0.5">Studio</span>
                    </button>

                    <button
                        type="button"
                        id="nav-tab-test"
                        onClick={() => window.playStudioFromBottomNav?.()}
                        className="flex flex-col items-center justify-center gap-0.5 text-slate-500 hover:text-emerald-600 transition-colors w-16 h-full"
                    >
                        <i className="fas fa-play text-lg" />
                        <span className="text-[10px] font-bold uppercase tracking-wider">Play</span>
                    </button>

                    <button
                        type="button"
                        id="nav-tab-login"
                        onClick={() => window.handleAuthNavClick?.()}
                        className="flex flex-col items-center justify-center gap-0.5 text-slate-500 hover:text-slate-900 transition-colors w-16 h-full"
                    >
                        <div id="nav-login-icon">
                            <i className="fas fa-user text-lg" />
                        </div>
                        <img
                            id="nav-user-photo"
                            src={undefined}
                            alt="User avatar"
                            className="hidden w-6 h-6 rounded-full border border-violet-500 object-cover"
                        />
                        <span id="nav-login-text" className="text-[10px] font-bold uppercase tracking-wider">
                            Login
                        </span>
                    </button>
                </nav>
            </div>
        </>
    );
}
