export function StudioMarkup() {
    return (
        <div id="studio-view" className="min-h-screen p-4 sm:p-6 bg-slate-50 text-slate-900">
            <header className="max-w-7xl mx-auto flex flex-wrap justify-between items-center gap-3 mb-6 pb-4 border-b border-slate-200 bg-white/80 backdrop-blur-md px-4 py-3 rounded-2xl border shadow-xs">
                <div className="flex items-center gap-3">
                    <button
                        type="button"
                        onClick={() => window.enterCommunityMode?.()}
                        aria-label="Back to Community"
                        className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 flex items-center justify-center text-slate-700 transition-colors"
                    >
                        <i className="fas fa-arrow-left" />
                    </button>
                    <div>
                        <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 uppercase tracking-wider">
                            Story <span className="text-violet-600">Studio</span>
                        </h1>
                        <p className="text-[11px] text-slate-500 font-medium">Scene Editor & Mobile Simulator</p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <span
                        id="save-indicator"
                        className="hidden px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold uppercase tracking-wider"
                    >
                        Saved
                    </span>
                    <button
                        type="button"
                        onClick={() => window.newGame?.()}
                        className="bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 px-3.5 py-2.5 rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-xs transition-all"
                    >
                        <i className="fas fa-file" /> New
                    </button>
                    <button
                        type="button"
                        onClick={() => window.importGame?.()}
                        className="bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 px-3.5 py-2.5 rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-xs transition-all"
                    >
                        <i className="fas fa-file-import text-amber-600" /> Import JSON
                    </button>
                    <button
                        type="button"
                        onClick={() => window.exportGame?.()}
                        className="bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 px-3.5 py-2.5 rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-xs transition-all"
                    >
                        <i className="fas fa-file-export text-emerald-600" /> Export JSON
                    </button>
                    <button
                        type="button"
                        id="publish-btn"
                        onClick={() => window.publishGame?.()}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 shadow-sm transition-all active:scale-95"
                    >
                        <i className="fas fa-cloud-upload-alt" /> Publish
                    </button>
                </div>
            </header>

            <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* LEFT COLUMN: SETTINGS, AVATARS, SCENES */}
                <div className="lg:col-span-4 space-y-5">
                    {/* ADMIN PANEL */}
                    <div id="admin-panel" className="hidden glass-card p-5 border-red-200 bg-red-50/40 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                            <h3 className="font-bold text-red-700 text-xs uppercase tracking-widest flex items-center gap-2">
                                <i className="fas fa-shield-alt" /> Admin Tools
                            </h3>
                            <button
                                type="button"
                                id="admin-progress-btn"
                                onClick={() => window.toggleAdminProgress?.()}
                                className="px-2.5 py-1 rounded-lg bg-white border border-red-200 text-red-700 text-[10px] font-bold uppercase"
                            >
                                Stage Counts: OFF
                            </button>
                        </div>
                        <div>
                            <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                                Override Author Name
                            </label>
                            <input
                                id="adminAuthorInput"
                                type="text"
                                className="input-style !py-2 !px-3 text-xs"
                                placeholder="e.g. Studio Admin"
                                onChange={() => window.autoSave?.()}
                            />
                        </div>
                    </div>

                    {/* BASIC SETTINGS */}
                    <div className="glass-card p-5 space-y-4">
                        <h3 className="font-bold text-slate-900 text-xs uppercase tracking-widest flex items-center gap-2">
                            <i className="fas fa-sliders-h text-violet-600" /> Adventure Settings
                        </h3>

                        <div>
                            <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">Adventure Title</label>
                            <input
                                id="appTitleInput"
                                type="text"
                                className="input-style !py-2.5 !px-3.5 text-sm"
                                placeholder="The Forgotten Signal..."
                                onChange={() => window.autoSave?.()}
                            />
                        </div>

                        <div>
                            <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                                Global Background URL
                            </label>
                            <div className="flex gap-2">
                                <input
                                    id="globalBgInput"
                                    type="text"
                                    className="input-style !py-2.5 !px-3.5 text-xs flex-1"
                                    placeholder="https://..."
                                    onChange={() => window.autoSave?.()}
                                />
                                <button
                                    type="button"
                                    onClick={() => window.openImageGallery?.('globalBgInput')}
                                    className="bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 px-3 rounded-xl text-xs font-bold shrink-0"
                                    title="Pick from Saved Gallery"
                                >
                                    <i className="fas fa-images" />
                                </button>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 gap-2 pt-1">
                            <label className="flex items-center justify-between p-2.5 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer">
                                <span className="text-xs font-bold text-slate-700">Live Player GPS Map</span>
                                <input
                                    id="liveMapToggle"
                                    type="checkbox"
                                    className="w-4 h-4 accent-violet-600"
                                    onChange={() => window.autoSave?.()}
                                />
                            </label>
                            <label className="flex items-center justify-between p-2.5 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer">
                                <span className="text-xs font-bold text-slate-700">Private Draft (Only Me)</span>
                                <input
                                    id="isPrivateToggle"
                                    type="checkbox"
                                    className="w-4 h-4 accent-violet-600"
                                    onChange={() => window.autoSave?.()}
                                />
                            </label>
                            <label className="flex items-center justify-between p-2.5 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer">
                                <span className="text-xs font-bold text-slate-700">Show Speaker Names</span>
                                <input
                                    id="showSpeakerNameToggle"
                                    type="checkbox"
                                    className="w-4 h-4 accent-violet-600"
                                    onChange={() => window.autoSave?.()}
                                />
                            </label>
                        </div>

                        <div>
                            <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">Map Pin Category</label>
                            <select
                                id="mapPinTypeInput"
                                className="input-style !py-2.5 !px-3 text-xs font-bold"
                                onChange={() => {
                                    window.syncSecretMoneyRewardFields?.();
                                    window.autoSave?.();
                                }}
                            >
                                <option value="normal">Standard Adventure</option>
                                <option value="virtual">Virtual Diamond</option>
                                <option value="money">Money Hunt ($)</option>
                                <option value="treasure">Real Treasure</option>
                                <option value="mystery">Mystery Quest (Admin)</option>
                                <option value="money_radar">Money Radar (Admin)</option>
                                <option value="secret_money">Secret Money Vault (Admin)</option>
                            </select>
                        </div>

                        {/* SECRET MONEY CONFIG */}
                        <div
                            id="secret-money-reward-box"
                            className="hidden bg-amber-50/70 border border-amber-200 rounded-xl p-3.5 space-y-2.5"
                        >
                            <div className="text-[10px] font-bold text-amber-800 uppercase tracking-wider flex items-center gap-1.5">
                                <i className="fas fa-vault" /> Secret Money Vault Payout
                            </div>
                            <div className="flex gap-2">
                                <input
                                    id="secretMoneyAmountInput"
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    className="input-style !py-2 !px-3 text-xs flex-1"
                                    placeholder="Amount (e.g. 50)"
                                    onChange={() => window.autoSave?.()}
                                />
                                <select
                                    id="secretMoneyCurrencySelect"
                                    className="input-style !py-2 !px-2.5 text-xs w-24 font-bold"
                                    onChange={() => window.autoSave?.()}
                                >
                                    <option value="EUR">EUR</option>
                                    <option value="USD">USD</option>
                                    <option value="GBP">GBP</option>
                                    <option value="HUF">HUF</option>
                                </select>
                            </div>
                            <button
                                type="button"
                                onClick={() => window.openSecretMoneyAccessModal?.()}
                                className="w-full py-2 bg-white hover:bg-amber-100 border border-amber-300 text-amber-800 rounded-lg text-[11px] font-bold uppercase tracking-wider transition-colors"
                            >
                                <i className="fas fa-user-shield mr-1" /> Player Visibility Overrides
                            </button>
                            <div id="studioSecretMoneyAccessSummary" className="text-[11px] font-semibold text-amber-800 text-center" />
                        </div>

                        {/* TAGS */}
                        <div className="pt-2 border-t border-slate-200">
                            <label className="block text-[10px] font-bold text-slate-600 uppercase mb-2">Tags</label>
                            <div id="tagsList" className="flex flex-wrap gap-1.5 mb-2.5" />
                            <div className="flex gap-2">
                                <input
                                    id="newTagInput"
                                    type="text"
                                    className="input-style !py-2 !px-3 text-xs flex-1"
                                    placeholder="Add tag (e.g. Budapest)..."
                                />
                                <button
                                    type="button"
                                    onClick={() => window.addTag?.()}
                                    className="bg-violet-600 hover:bg-violet-700 text-white px-3.5 py-2 rounded-xl font-bold text-xs"
                                >
                                    Add
                                </button>
                            </div>
                            <div id="globalTagSuggestions" className="flex flex-wrap gap-1.5 mt-2" />
                        </div>
                    </div>

                    {/* CHARACTERS / AVATARS */}
                    <div className="glass-card p-5 space-y-3">
                        <h3 className="font-bold text-slate-900 text-xs uppercase tracking-widest flex items-center gap-2">
                            <i className="fas fa-user-circle text-cyan-600" /> Characters
                        </h3>
                        <div className="flex gap-2">
                            <input
                                id="newAvatarIdInput"
                                type="text"
                                className="input-style !py-2 !px-3 text-xs flex-1"
                                placeholder="Short ID (e.g. hero, boss)..."
                            />
                            <button
                                type="button"
                                onClick={() => window.addAvatar?.()}
                                className="text-xs font-bold text-cyan-700 hover:text-cyan-800 bg-cyan-50 border border-cyan-200 px-3 py-2 rounded-xl shrink-0"
                            >
                                + Character
                            </button>
                        </div>
                        <div id="avatarList" className="space-y-2.5" />
                    </div>

                    {/* SCENES LIST */}
                    <div className="glass-card p-5 space-y-3">
                        <div className="flex justify-between items-center">
                            <h3 className="font-bold text-slate-900 text-xs uppercase tracking-widest flex items-center gap-2">
                                <i className="fas fa-layer-group text-emerald-600" /> Scenes
                            </h3>
                            <div className="flex gap-1.5">
                                <button
                                    type="button"
                                    onClick={() => window.addPage?.()}
                                    className="text-xs font-bold text-white bg-violet-600 hover:bg-violet-700 px-2.5 py-1 rounded-lg shadow-xs"
                                >
                                    + Scene
                                </button>
                                <button
                                    type="button"
                                    onClick={() => window.splitTextToPages?.()}
                                    className="text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 px-2.5 py-1 rounded-lg"
                                    title="Split paragraph into scenes"
                                >
                                    <i className="fas fa-cut" />
                                </button>
                            </div>
                        </div>
                        <div id="pageList" className="max-h-80 overflow-y-auto pr-1" />
                    </div>

                    {/* ITEM COMBINATIONS */}
                    <div className="glass-card p-5 space-y-3">
                        <div className="flex justify-between items-center">
                            <h3 className="font-bold text-slate-900 text-xs uppercase tracking-widest flex items-center gap-2">
                                <i className="fas fa-flask text-amber-600" /> Crafting Recipes
                            </h3>
                            <button
                                type="button"
                                onClick={() => window.addItemCombination?.()}
                                className="text-xs font-bold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 px-2.5 py-1 rounded-lg"
                            >
                                + Recipe
                            </button>
                        </div>
                        <p id="itemCombinationsEmpty" className="text-xs text-slate-500 italic">
                            No item crafting recipes configured yet.
                        </p>
                        <div id="itemCombinationsList" className="space-y-2.5" />
                    </div>
                </div>

                {/* MIDDLE COLUMN: ACTIVE PAGE EDITOR */}
                <div className="lg:col-span-5 glass-card p-5 sm:p-6 space-y-5">
                    <div className="flex justify-between items-center border-b border-slate-200 pb-4">
                        <div>
                            <h2 className="font-extrabold text-base text-slate-900 uppercase tracking-wider">
                                Scene <span id="activePageBadge" className="text-violet-600">#0</span>
                            </h2>
                        </div>
                        <div className="flex gap-2">
                            <button
                                type="button"
                                onClick={() => window.copyPage?.()}
                                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg text-xs font-bold text-slate-700"
                                title="Duplicate Scene"
                            >
                                <i className="fas fa-copy mr-1" /> Copy
                            </button>
                            <button
                                type="button"
                                onClick={() => window.deletePage?.()}
                                className="px-3 py-1.5 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg text-xs font-bold text-red-700"
                                title="Delete Scene"
                            >
                                <i className="fas fa-trash" />
                            </button>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">Scene Type</label>
                            <select
                                id="pageType"
                                className="input-style !py-2.5 !px-3 text-xs font-bold"
                                onChange={() => {
                                    window.toggleConfigs?.();
                                    window.autoSave?.();
                                }}
                            >
                                <option value="story">Story Dialogue</option>
                                <option value="choice">Choice Branch</option>
                                <option value="password">Password Lock</option>
                                <option value="gps">GPS Target</option>
                                <option value="qr">QR Code Scan</option>
                                <option value="item_use">Item Drop Zone</option>
                                <option value="splash">Splash Screen (5s)</option>
                                <option value="call">Incoming Call</option>
                                <option value="pinpad">3D Pinpad Lock</option>
                                <option value="photopinpad">Classic Digital Pinpad</option>
                                <option value="machine">Symbol Code Machine</option>
                                <option value="morse">Morse Telegraph</option>
                                <option value="gridlock">Grid Pattern Lock</option>
                                <option value="sliders">Vertical Sliders</option>
                                <option value="shade">Pencil Shade Reveal</option>
                                <option value="clock">Analog Clock</option>
                                <option value="puzzle">Photo Jigsaw Puzzle</option>
                                <option value="ar">AR Overlay Camera</option>
                                <option value="ar_mindar">AR Target Scanner</option>
                            </select>
                        </div>

                        <div>
                            <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">Speaker Avatar</label>
                            <select
                                id="pageAvatarId"
                                className="input-style !py-2.5 !px-3 text-xs font-bold"
                                onChange={() => window.autoSave?.()}
                            >
                                <option value="">None / Inline (§id)</option>
                            </select>
                            <div id="avatarQuickSelect" className="flex flex-wrap gap-1.5 mt-2" />
                        </div>
                    </div>

                    <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                            Story Text / Display Label
                        </label>
                        <textarea
                            id="pageContent"
                            rows={4}
                            className="input-style text-sm leading-relaxed"
                            placeholder="Write story text or use §id for speaker..."
                            onInput={() => window.autoSave?.()}
                        />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                                Scene Background URL
                            </label>
                            <div className="flex gap-1.5">
                                <input
                                    id="pageBg"
                                    type="text"
                                    className="input-style !py-2 !px-3 text-xs flex-1"
                                    placeholder="Inherits Global BG"
                                    onChange={() => window.autoSave?.()}
                                />
                                <button
                                    type="button"
                                    onClick={() => window.openImageGallery?.('pageBg')}
                                    className="bg-slate-100 hover:bg-slate-200 border border-slate-200 px-2.5 rounded-xl text-xs text-slate-700"
                                >
                                    <i className="fas fa-images" />
                                </button>
                            </div>
                        </div>

                        <div>
                            <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">
                                Scene Illustration URL
                            </label>
                            <div className="flex gap-1.5">
                                <input
                                    id="pageImage"
                                    type="text"
                                    className="input-style !py-2 !px-3 text-xs flex-1"
                                    placeholder="Optional foreground card..."
                                    onChange={() => window.autoSave?.()}
                                />
                                <button
                                    type="button"
                                    onClick={() => window.openImageGallery?.('pageImage')}
                                    className="bg-slate-100 hover:bg-slate-200 border border-slate-200 px-2.5 rounded-xl text-xs text-slate-700"
                                >
                                    <i className="fas fa-images" />
                                </button>
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">Next Scene</label>
                            <select
                                id="nextPageId"
                                className="input-style !py-2 !px-3 text-xs"
                                onChange={() => window.autoSave?.()}
                            />
                        </div>
                        <div>
                            <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">Previous Scene</label>
                            <select
                                id="prevPageId"
                                className="input-style !py-2 !px-3 text-xs"
                                onChange={() => window.autoSave?.()}
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">External URL (On Complete)</label>
                        <input
                            id="externalUrl"
                            type="text"
                            className="input-style !py-2 !px-3 text-xs"
                            placeholder="https://..."
                            onChange={() => window.autoSave?.()}
                        />
                    </div>

                    {/* PORTAL CONFIG */}
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
                        <label className="flex items-center justify-between cursor-pointer">
                            <span className="text-xs font-bold text-slate-800">
                                <i className="fas fa-door-open text-violet-600 mr-1.5" /> Portal to Another Adventure
                            </span>
                            <input
                                id="isPortalToggle"
                                type="checkbox"
                                className="w-4 h-4 accent-violet-600"
                                onChange={() => {
                                    window.toggleConfigs?.();
                                    window.autoSave?.();
                                }}
                            />
                        </label>
                        <div id="portal-config" className="hidden pt-2 border-t border-slate-200 space-y-2">
                            <label className="block text-[10px] font-bold text-slate-600 uppercase">Target Published Adventure</label>
                            <select
                                id="portalTargetSelect"
                                className="input-style !py-2 !px-3 text-xs font-bold"
                                onChange={(e) => {
                                    const inp = document.getElementById('portalTargetId') as HTMLInputElement | null;
                                    if (inp) inp.value = e.target.value;
                                    window.autoSave?.();
                                }}
                            />
                            <input
                                id="portalTargetId"
                                type="text"
                                className="input-style !py-2 !px-3 text-xs"
                                placeholder="Or paste Adventure Cloud ID..."
                                onChange={() => window.autoSave?.()}
                            />
                        </div>
                    </div>

                    {/* PHYSICAL / REAL OBJECT CHECKPOINT */}
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
                        <label className="flex items-center justify-between cursor-pointer">
                            <span className="text-xs font-bold text-slate-800">
                                <i className="fas fa-cube text-amber-600 mr-1.5" /> Physical Prop / Object Report
                            </span>
                            <input
                                id="isRealObjectToggle"
                                type="checkbox"
                                className="w-4 h-4 accent-amber-600"
                                onChange={() => {
                                    window.toggleConfigs?.();
                                    window.autoSave?.();
                                }}
                            />
                        </label>
                        <div id="real-object-config" className="hidden space-y-2.5 pt-2 border-t border-slate-200">
                            <input
                                id="realObjectName"
                                type="text"
                                className="input-style !py-2 !px-3 text-xs"
                                placeholder="Object name (e.g. Metal Plaque)"
                                onChange={() => window.autoSave?.()}
                            />
                            <input
                                id="realObjectMapUrl"
                                type="text"
                                className="input-style !py-2 !px-3 text-xs"
                                placeholder="Google Maps link to object..."
                                onChange={() => window.autoSave?.()}
                            />
                            <input
                                id="realObjectContact"
                                type="text"
                                className="input-style !py-2 !px-3 text-xs"
                                placeholder="Maintainer email or Discord..."
                                onChange={() => window.autoSave?.()}
                            />
                            <div id="ro-admin-controls" className="hidden flex items-center justify-between gap-2 bg-white p-2 rounded-lg border border-slate-200">
                                <span id="ro-status-text" className="text-xs font-bold text-emerald-700">
                                    PRESENT
                                </span>
                                <button
                                    type="button"
                                    onClick={() => window.adminResetRealObject?.()}
                                    className="px-2.5 py-1 bg-amber-100 hover:bg-amber-200 text-amber-900 rounded text-[11px] font-bold"
                                >
                                    Reset to Present
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* PAGE-TYPE SPECIFIC SUBPANELS */}
                    <div id="choice-config" className="hidden bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                        <div className="flex justify-between items-center">
                            <span className="text-xs font-bold text-slate-800 uppercase">Branch Choices</span>
                            <button
                                type="button"
                                onClick={() => window.addChoice?.()}
                                className="text-xs font-bold text-violet-700 bg-violet-50 border border-violet-200 px-2.5 py-1 rounded-lg"
                            >
                                + Choice
                            </button>
                        </div>
                        <div id="choicesList" className="space-y-2" />
                    </div>

                    <div id="password-config" className="hidden bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                        <label className="block text-[10px] font-bold text-slate-600 uppercase">Password Answer</label>
                        <input
                            id="pagePassword"
                            type="text"
                            className="input-style !py-2 !px-3 text-xs"
                            placeholder="Secret code..."
                            onChange={() => window.autoSave?.()}
                        />
                        <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                            <input
                                id="allowMultiplePasswordsToggle"
                                type="checkbox"
                                className="accent-violet-600"
                                onChange={() => window.autoSave?.()}
                            />
                            Allow multiple comma-separated answers
                        </label>
                        <p id="passwordMultiHelp" className="hidden text-[11px] text-slate-500">
                            Enter multiple valid answers separated by commas (e.g. code1, code2).
                        </p>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase">Hints (one per line)</label>
                        <textarea
                            id="pageHints"
                            rows={2}
                            className="input-style text-xs"
                            placeholder="Hint 1&#10;Hint 2"
                            onChange={() => window.autoSave?.()}
                        />
                    </div>

                    <div id="qr-config" className="hidden bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2">
                        <label className="block text-[10px] font-bold text-slate-600 uppercase">Expected QR Payload</label>
                        <input
                            id="qrText"
                            type="text"
                            className="input-style !py-2 !px-3 text-xs"
                            placeholder="Text encoded in QR code..."
                            onChange={() => window.autoSave?.()}
                        />
                    </div>

                    <div id="item-use-config" className="hidden bg-cyan-50/70 border border-cyan-200 rounded-xl p-4 space-y-2">
                        <label className="block text-[10px] font-bold text-cyan-800 uppercase">Required Inventory Item</label>
                        <select
                            id="requiredItemName"
                            className="input-style !py-2 !px-3 text-xs font-bold"
                            onChange={() => window.autoSave?.()}
                        >
                            <option value="">Select required item...</option>
                        </select>
                        <div id="itemUseQuickPick" className="flex flex-wrap gap-1.5" />
                        <p id="requiredItemNameHint" className="text-[11px] text-slate-600" />
                    </div>

                    <div id="gps-config" className="hidden bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                        <div className="flex justify-between items-center">
                            <span className="text-xs font-bold text-slate-800 uppercase">GPS Target Zone</span>
                            <button
                                type="button"
                                onClick={() => window.openStudioMap?.()}
                                className="px-3 py-1.5 bg-cyan-600 hover:bg-cyan-700 text-white rounded-lg text-xs font-bold shadow-xs"
                            >
                                <i className="fas fa-map-marker-alt mr-1" /> Pick on Map
                            </button>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                            <div>
                                <label className="block text-[9px] font-bold text-slate-500 uppercase">Lat</label>
                                <input
                                    id="targetLat"
                                    type="text"
                                    className="input-style !py-1.5 !px-2 text-xs"
                                    onChange={() => window.autoSave?.()}
                                />
                            </div>
                            <div>
                                <label className="block text-[9px] font-bold text-slate-500 uppercase">Lng</label>
                                <input
                                    id="targetLng"
                                    type="text"
                                    className="input-style !py-1.5 !px-2 text-xs"
                                    onChange={() => window.autoSave?.()}
                                />
                            </div>
                            <div>
                                <label className="block text-[9px] font-bold text-slate-500 uppercase">Radius (m)</label>
                                <input
                                    id="targetRadius"
                                    type="number"
                                    className="input-style !py-1.5 !px-2 text-xs"
                                    defaultValue="30"
                                    onChange={() => window.autoSave?.()}
                                />
                            </div>
                        </div>
                        <input
                            id="targetUrl"
                            type="text"
                            className="input-style !py-2 !px-3 text-xs"
                            placeholder="Fallback Google Maps URL..."
                            onChange={() => window.autoSave?.()}
                        />
                    </div>

                    <div id="ar-mindar-config" className="hidden bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5">
                        <label className="block text-[10px] font-bold text-slate-600 uppercase">AR Target Image URL</label>
                        <div className="flex gap-1.5">
                            <input
                                id="arMarkerUrl"
                                type="text"
                                className="input-style !py-2 !px-3 text-xs flex-1"
                                onChange={() => window.autoSave?.()}
                            />
                            <button
                                type="button"
                                onClick={() => window.openImageGallery?.('arMarkerUrl')}
                                className="bg-slate-100 hover:bg-slate-200 border border-slate-200 px-2.5 rounded-xl text-xs"
                            >
                                <i className="fas fa-images" />
                            </button>
                        </div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase">AR Floating Overlay URL</label>
                        <div className="flex gap-1.5">
                            <input
                                id="arOverlayUrl"
                                type="text"
                                className="input-style !py-2 !px-3 text-xs flex-1"
                                onChange={() => window.autoSave?.()}
                            />
                            <button
                                type="button"
                                onClick={() => window.openImageGallery?.('arOverlayUrl')}
                                className="bg-slate-100 hover:bg-slate-200 border border-slate-200 px-2.5 rounded-xl text-xs"
                            >
                                <i className="fas fa-images" />
                            </button>
                        </div>
                    </div>

                    <div id="call-config" className="hidden bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5">
                        <label className="block text-[10px] font-bold text-slate-600 uppercase">Ringtone Audio URL</label>
                        <input
                            id="ringtoneUrl"
                            type="text"
                            className="input-style !py-2 !px-3 text-xs"
                            onChange={() => window.autoSave?.()}
                        />
                        <label className="block text-[10px] font-bold text-slate-600 uppercase">Voice Audio URL</label>
                        <input
                            id="voiceUrl"
                            type="text"
                            className="input-style !py-2 !px-3 text-xs"
                            onChange={() => window.autoSave?.()}
                        />
                        <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                            <input
                                id="voiceDistortToggle"
                                type="checkbox"
                                className="accent-violet-600"
                                onChange={() => window.autoSave?.()}
                            />
                            Apply mysterious deep telephone filter
                        </label>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase">
                            Spoken Text (Speech Synthesis)
                        </label>
                        <textarea
                            id="ttsText"
                            rows={2}
                            className="input-style text-xs"
                            placeholder="Text read aloud when answered..."
                            onChange={() => window.autoSave?.()}
                        />
                        <button
                            type="button"
                            onClick={() => window.previewCallTts?.()}
                            className="px-3 py-1.5 bg-violet-50 hover:bg-violet-100 border border-violet-200 text-violet-700 rounded-lg text-[11px] font-bold"
                        >
                            <i className="fas fa-volume-up mr-1" /> Preview Voice
                        </button>
                    </div>

                    <div id="machine-config" className="hidden bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                        <label className="block text-[10px] font-bold text-slate-600 uppercase">4 Machine Symbols (0-11)</label>
                        <div className="grid grid-cols-4 gap-2">
                            <select id="mSym1" className="input-style !py-1.5 !px-2 text-xs" onChange={() => window.autoSave?.()} />
                            <select id="mSym2" className="input-style !py-1.5 !px-2 text-xs" onChange={() => window.autoSave?.()} />
                            <select id="mSym3" className="input-style !py-1.5 !px-2 text-xs" onChange={() => window.autoSave?.()} />
                            <select id="mSym4" className="input-style !py-1.5 !px-2 text-xs" onChange={() => window.autoSave?.()} />
                        </div>
                        <input
                            id="machineCode"
                            type="text"
                            className="input-style !py-2 !px-3 text-xs"
                            placeholder="4-digit sequence (e.g. 1 8 5 9)"
                            onChange={() => window.autoSave?.()}
                        />
                        <textarea
                            id="machineSecret"
                            rows={2}
                            className="input-style text-xs"
                            placeholder="Secret paper text revealed inside..."
                            onChange={() => window.autoSave?.()}
                        />
                    </div>

                    <div id="pinpad-config" className="hidden bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5">
                        <input
                            id="pinpadCode"
                            type="text"
                            className="input-style !py-2 !px-3 text-xs"
                            placeholder="3D Pinpad Code (digits 1-9)"
                            onChange={() => window.autoSave?.()}
                        />
                        <textarea
                            id="pinpadSecret"
                            rows={2}
                            className="input-style text-xs"
                            placeholder="Secret revealed paper note..."
                            onChange={() => window.autoSave?.()}
                        />
                    </div>

                    <div id="photopinpad-config" className="hidden bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2">
                        <input
                            id="photoPinpadCode"
                            type="text"
                            className="input-style !py-2 !px-3 text-xs"
                            placeholder="PIN Code (up to 8 digits)"
                            onChange={() => window.autoSave?.()}
                        />
                    </div>

                    <div id="morse-config" className="hidden bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2">
                        <input
                            id="morseTextVal"
                            type="text"
                            className="input-style !py-2 !px-3 text-xs"
                            placeholder="Word to tap in Morse (e.g. SOS)"
                            onInput={() => {
                                window.updateMorsePreview?.();
                                window.autoSave?.();
                            }}
                        />
                        <div
                            id="morsePreviewDisplay"
                            className="font-mono-num text-xs bg-white border border-slate-200 rounded-lg p-2 text-amber-700 font-bold tracking-widest"
                        />
                        <textarea
                            id="morseSecret"
                            rows={2}
                            className="input-style text-xs"
                            placeholder="Secret paper note..."
                            onChange={() => window.autoSave?.()}
                        />
                    </div>

                    <div id="gridlock-config" className="hidden bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                        <div className="grid grid-cols-2 gap-2">
                            <select
                                id="gridlockSize"
                                className="input-style !py-1.5 !px-2 text-xs"
                                onChange={() => window.updateGridlockSize?.()}
                            >
                                <option value="4">4x4 Grid</option>
                                <option value="5">5x5 Grid</option>
                                <option value="6">6x6 Grid</option>
                                <option value="7">7x7 Grid</option>
                                <option value="8">8x8 Grid</option>
                            </select>
                            <select
                                id="gridlockEditMode"
                                className="input-style !py-1.5 !px-2 text-xs"
                                onChange={() => window.renderStudioGridlock?.()}
                            >
                                <option value="target">Paint Target Tiles</option>
                                <option value="inactive">Paint Blocked Tiles</option>
                            </select>
                        </div>
                        <div id="studio-gridlock-editor" className="grid gap-1 w-fit mx-auto p-2 bg-slate-200 rounded-xl" />
                        <textarea
                            id="gridlockSecret"
                            rows={2}
                            className="input-style text-xs"
                            placeholder="Secret revealed paper note..."
                            onChange={() => window.autoSave?.()}
                        />
                    </div>

                    <div id="sliders-config" className="hidden bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5">
                        <div className="grid grid-cols-4 gap-2">
                            <select id="slSym1" className="input-style !py-1 !px-2 text-xs" onChange={() => window.autoSave?.()} />
                            <select id="slSym2" className="input-style !py-1 !px-2 text-xs" onChange={() => window.autoSave?.()} />
                            <select id="slSym3" className="input-style !py-1 !px-2 text-xs" onChange={() => window.autoSave?.()} />
                            <select id="slSym4" className="input-style !py-1 !px-2 text-xs" onChange={() => window.autoSave?.()} />
                        </div>
                        <div className="grid grid-cols-4 gap-2">
                            <input id="slVal1" type="number" min="1" max="5" className="input-style !py-1 !px-2 text-xs" onChange={() => window.autoSave?.()} />
                            <input id="slVal2" type="number" min="1" max="5" className="input-style !py-1 !px-2 text-xs" onChange={() => window.autoSave?.()} />
                            <input id="slVal3" type="number" min="1" max="5" className="input-style !py-1 !px-2 text-xs" onChange={() => window.autoSave?.()} />
                            <input id="slVal4" type="number" min="1" max="5" className="input-style !py-1 !px-2 text-xs" onChange={() => window.autoSave?.()} />
                        </div>
                        <textarea
                            id="slidersSecret"
                            rows={2}
                            className="input-style text-xs"
                            placeholder="Secret revealed text..."
                            onChange={() => window.autoSave?.()}
                        />
                    </div>

                    <div id="shade-config" className="hidden bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2">
                        <label className="block text-[10px] font-bold text-slate-600 uppercase">Hidden Text on Sketchpad</label>
                        <input
                            id="shadeTextVal"
                            type="text"
                            className="input-style !py-2 !px-3 text-xs"
                            placeholder="Revealed when shaded..."
                            onChange={() => window.autoSave?.()}
                        />
                    </div>

                    <div id="clock-config" className="hidden bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5">
                        <input
                            id="clockTimeVal"
                            type="text"
                            className="input-style !py-2 !px-3 text-xs"
                            placeholder="Target Time (e.g. 03:45)"
                            onChange={() => window.autoSave?.()}
                        />
                        <textarea
                            id="clockSecret"
                            rows={2}
                            className="input-style text-xs"
                            placeholder="Secret paper note..."
                            onChange={() => window.autoSave?.()}
                        />
                    </div>

                    <div id="puzzle-config" className="hidden bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5">
                        <select id="puzzleSizeVal" className="input-style !py-2 !px-3 text-xs" onChange={() => window.autoSave?.()}>
                            <option value="2">2x2</option>
                            <option value="3">3x3</option>
                            <option value="4">4x4</option>
                        </select>
                        <div className="flex gap-1.5">
                            <input
                                id="puzzleImageVal"
                                type="text"
                                className="input-style !py-2 !px-3 text-xs flex-1"
                                placeholder="Puzzle Image URL..."
                                onChange={() => window.autoSave?.()}
                            />
                            <button
                                type="button"
                                onClick={() => window.openImageGallery?.('puzzleImageVal')}
                                className="bg-slate-100 hover:bg-slate-200 border border-slate-200 px-2.5 rounded-xl text-xs"
                            >
                                <i className="fas fa-images" />
                            </button>
                        </div>
                        <textarea
                            id="puzzleSecret"
                            rows={2}
                            className="input-style text-xs"
                            placeholder="Secret paper note..."
                            onChange={() => window.autoSave?.()}
                        />
                    </div>

                    {/* REWARDS & HIDDEN ITEMS */}
                    <div className="pt-3 border-t border-slate-200 space-y-4">
                        <div>
                            <div className="flex justify-between items-center mb-2">
                                <span className="text-xs font-bold text-slate-800 uppercase">Rewards Given</span>
                                <button
                                    type="button"
                                    onClick={() => window.addReward?.()}
                                    className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg"
                                >
                                    + Item
                                </button>
                            </div>
                            <div id="rewardsList" className="space-y-2" />
                        </div>

                        <div>
                            <div className="flex justify-between items-center mb-2">
                                <span className="text-xs font-bold text-slate-800 uppercase">Hidden / Consumed Items</span>
                                <button
                                    type="button"
                                    onClick={() => window.addHiddenItem?.()}
                                    className="text-xs font-bold text-red-700 bg-red-50 border border-red-200 px-2.5 py-1 rounded-lg"
                                >
                                    + Hide Item
                                </button>
                            </div>
                            <div id="visibilityToggles" className="flex flex-wrap gap-1.5 mb-2" />
                            <div id="hiddenItemsList" className="space-y-2" />
                        </div>
                    </div>
                </div>

                {/* RIGHT COLUMN: MOBILE SIMULATOR PREVIEW */}
                <div className="lg:col-span-3">
                    <div className="sim-container">
                        <div id="sim-viewport">
                            <img id="sim-bg" src={undefined} alt="" />
                            <div
                                id="sim-gps-monitor"
                                className="hidden absolute top-2.5 left-2.5 right-2.5 z-10 bg-white/95 border border-cyan-200 rounded-xl px-3 py-1.5 flex items-center justify-between text-[11px] font-bold text-slate-800 shadow-sm"
                            >
                                <span className="flex items-center gap-1.5">
                                    <i className="fas fa-satellite-dish text-cyan-600" />
                                    <span id="sim-distance-val">GPS Active</span>
                                </span>
                                <button
                                    type="button"
                                    onClick={() => window.simOpenMap?.()}
                                    className="text-cyan-700 underline text-[10px]"
                                >
                                    Map
                                </button>
                            </div>
                            <div id="sim-overlay">
                                <div id="sim-standard-box">
                                    <div className="sim-box">
                                        <div className="flex items-start gap-2.5">
                                            <img
                                                id="sim-avatar-img"
                                                src={undefined}
                                                alt=""
                                                className="hidden w-12 h-12 rounded-full border-2 border-cyan-500 object-cover shrink-0 bg-slate-100"
                                            />
                                            <div id="sim-text" className="text-xs leading-relaxed text-slate-900 font-medium" />
                                        </div>
                                        <img id="sim-illustration" src={undefined} alt="" />
                                        <div id="sim-btns" className="mt-3 space-y-1.5" />
                                    </div>
                                </div>
                                <div id="sim-item-use-layer" className="hidden flex-col items-center justify-between flex-1 py-4">
                                    <div className="flex-1 flex items-center justify-center w-full">
                                        <img
                                            id="sim-item-use-illustration"
                                            src={undefined}
                                            alt=""
                                            className="hidden max-w-full max-h-56 rounded-xl object-contain shadow-md"
                                        />
                                    </div>
                                    <div className="flex gap-2 w-full">
                                        <div id="sim-item-use-back-wrap" className="flex-1 flex">
                                            <button
                                                type="button"
                                                onClick={() => window.simItemUseBack?.()}
                                                className="w-full py-2 bg-white border border-slate-300 text-slate-700 rounded-lg text-[10px] font-bold uppercase"
                                            >
                                                Back
                                            </button>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => window.simItemUseNext?.()}
                                            className="flex-1 py-2 bg-cyan-600 text-white rounded-lg text-[10px] font-bold uppercase"
                                        >
                                            Next
                                        </button>
                                    </div>
                                </div>
                            </div>

                            <div id="sim-inventory-overlay">
                                <div className="flex justify-between items-center mb-3 pb-2 border-b border-slate-200">
                                    <span className="font-bold text-xs uppercase text-slate-900">Simulator Backpack</span>
                                    <button
                                        type="button"
                                        onClick={() => window.simToggleInventory?.()}
                                        className="text-slate-500 hover:text-slate-900 p-1"
                                    >
                                        <i className="fas fa-times" />
                                    </button>
                                </div>
                                <div id="sim-inv-list" className="grid grid-cols-2 gap-2 overflow-y-auto" />
                            </div>

                            <div id="sim-internal-map-screen" className="hidden absolute inset-0 z-30 bg-slate-50 flex-col">
                                <div className="bg-white border-b border-slate-200 px-3 h-10 flex justify-between items-center">
                                    <span className="text-[11px] font-bold text-cyan-700 uppercase">Target Map</span>
                                    <button
                                        type="button"
                                        onClick={() => window.simCloseMap?.()}
                                        className="px-2 py-1 bg-slate-100 rounded text-[10px] font-bold text-slate-700"
                                    >
                                        Close
                                    </button>
                                </div>
                                <div id="sim-leaflet-map" className="flex-1 w-full bg-slate-100" />
                            </div>
                        </div>

                        <div className="bg-white border-t border-slate-200 h-14 px-4 flex justify-around items-center text-[10px] font-bold text-slate-600 shrink-0">
                            <button type="button" onClick={() => window.simToggleInventory?.()} className="flex flex-col items-center gap-0.5 hover:text-violet-600">
                                <i className="fas fa-briefcase text-sm" />
                                <span>Bag</span>
                            </button>
                            <button type="button" onClick={() => window.simOpenMap?.()} className="flex flex-col items-center gap-0.5 hover:text-cyan-600">
                                <i className="fas fa-map-marked-alt text-sm" />
                                <span>Map</span>
                            </button>
                            <button type="button" onClick={() => window.simReset?.()} className="flex flex-col items-center gap-0.5 hover:text-red-600">
                                <i className="fas fa-redo text-sm" />
                                <span>Reset</span>
                            </button>
                            <button type="button" onClick={() => window.togglePlayerMode?.()} className="flex flex-col items-center gap-0.5 text-emerald-600">
                                <i className="fas fa-play text-sm" />
                                <span>Test Full</span>
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {/* BOTTOM STUDIO BAR */}
            <div className="fixed bottom-0 left-0 right-0 h-16 pb-[env(safe-area-inset-bottom)] bg-white/95 backdrop-blur-md border-t border-slate-200 flex justify-around items-center z-[80] shadow-xs">
                <button
                    type="button"
                    onClick={() => window.enterCommunityMode?.()}
                    className="flex flex-col items-center gap-0.5 text-slate-500 hover:text-slate-900 text-[10px] font-bold uppercase"
                >
                    <i className="fas fa-home text-lg" /> Community
                </button>
                <button
                    type="button"
                    onClick={() => window.togglePlayerMode?.()}
                    className="flex flex-col items-center justify-center -mt-4"
                >
                    <div className="w-11 h-11 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center shadow-md border-2 border-white">
                        <i className="fas fa-play text-base" />
                    </div>
                    <span className="text-[10px] font-bold uppercase text-slate-700 mt-0.5">Test Play</span>
                </button>
                <button
                    type="button"
                    onClick={() => window.publishGame?.()}
                    className="flex flex-col items-center gap-0.5 text-violet-600 text-[10px] font-bold uppercase"
                >
                    <i className="fas fa-cloud-upload-alt text-lg" /> Publish
                </button>
            </div>
        </div>
    );
}
