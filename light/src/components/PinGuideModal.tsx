import { useEffect, useMemo, useState } from 'react';

interface PinBadge {
    cls: string;
    label: string;
}

interface PinItem {
    id: string;
    cat: 'public' | 'login' | 'special';
    bg: string;
    dim?: boolean;
    emblemType: 'custom' | 'virtual' | 'money' | 'treasure' | 'mystery' | 'radar' | 'secret_money' | 'found' | 'gps_blue' | 'live_player';
    title: string;
    badges: PinBadge[];
    desc: string;
    who: string;
    reward: string;
    keys: string;
}

const PG_ITEMS: PinItem[] = [
    {
        id: 'normal',
        cat: 'public',
        bg: '#7c3aed',
        emblemType: 'custom',
        title: 'Standard Adventure',
        badges: [
            { cls: 'pg-b-public', label: 'Public' },
            { cls: 'pg-b-all', label: 'Repeatable' }
        ],
        desc: 'Classic story or sightseeing trail playable by everyone. It keeps its colorful thumbnail image even after you finish it.',
        who: 'Guests & Logged-in players',
        reward: 'XP points & Badges',
        keys: 'normal story game standard purple adventure kaland'
    },
    {
        id: 'virtual',
        cat: 'public',
        bg: '#2563eb',
        emblemType: 'virtual',
        title: 'Virtual Diamond',
        badges: [
            { cls: 'pg-b-public', label: 'Public' },
            { cls: 'pg-b-first', label: 'First Finder' }
        ],
        desc: 'Playable from anywhere or on-site, featuring a digital treasure challenge. The first completer earns the global discovery mark.',
        who: 'Guests & Logged-in players',
        reward: 'XP points & Discovery status',
        keys: 'virtual diamond gyemant kek blue v'
    },
    {
        id: 'money',
        cat: 'login',
        bg: '#22c55e',
        emblemType: 'money',
        title: 'Money Hunt',
        badges: [
            { cls: 'pg-b-login', label: 'Login Required' },
            { cls: 'pg-b-first', label: 'First Finder' }
        ],
        desc: 'Real-world cash stash hidden on the map. Follow the clues, reach the physical location, and be the first to claim the prize!',
        who: 'Logged-in players only',
        reward: 'Real cash prize + XP',
        keys: 'money penz keszpenz zold green bag'
    },
    {
        id: 'treasure',
        cat: 'login',
        bg: '#22c55e',
        emblemType: 'treasure',
        title: 'Real Treasure',
        badges: [
            { cls: 'pg-b-login', label: 'Login Required' },
            { cls: 'pg-b-first', label: 'First Finder' }
        ],
        desc: 'A tangible physical artifact or collectible gift hidden in the real world. Appears on the map once you sign in.',
        who: 'Logged-in players only',
        reward: 'Physical prize / Relic + XP',
        keys: 'treasure kincs targy gyuru ring zold green'
    },
    {
        id: 'mystery',
        cat: 'login',
        bg: '#22c55e',
        emblemType: 'mystery',
        title: 'Mystery Quest',
        badges: [
            { cls: 'pg-b-login', label: 'Login Required' },
            { cls: 'pg-b-first', label: 'First Finder' }
        ],
        desc: 'Surprise adventure with an unknown reward or secret location. You only discover what awaits after solving the trail!',
        who: 'Logged-in players only',
        reward: 'Surprise / Special prize',
        keys: 'mystery rejtely kerdojel question green'
    },
    {
        id: 'money_radar',
        cat: 'special',
        bg: '#047857',
        emblemType: 'radar',
        title: 'Money Radar',
        badges: [
            { cls: 'pg-b-login', label: 'Login Required' },
            { cls: 'pg-b-radar', label: 'Detector' }
        ],
        desc: 'Special compass mission! Completing this challenge unlocks up to 2 nearby hidden Secret Money vaults directly on your map.',
        who: 'Logged-in players',
        reward: 'Reveals Secret Money pins',
        keys: 'radar detector money_radar compass'
    },
    {
        id: 'secret_money',
        cat: 'special',
        bg: '#0f172a',
        emblemType: 'secret_money',
        title: 'Secret Money Vault',
        badges: [
            { cls: 'pg-b-radar', label: 'Radar Unlock' },
            { cls: 'pg-b-first', label: 'First Finder' }
        ],
        desc: 'Hidden until you complete a nearby Money Radar or receive direct access. The first solver claims the vault payout.',
        who: 'Unlocked players only',
        reward: 'Tracked Vault Payout (EUR/USD/GBP/HUF)',
        keys: 'secret_money szef vault hidden dollar cash'
    },
    {
        id: 'found_marker',
        cat: 'special',
        bg: '#64748b',
        dim: true,
        emblemType: 'found',
        title: 'Discovered / Completed Pin',
        badges: [{ cls: 'pg-b-all', label: 'Status' }],
        desc: 'Any prize pin turns gray with a green check badge once found or completed. You can still inspect the adventure card or replay the story.',
        who: 'Visible to everyone',
        reward: 'Already claimed / Completed',
        keys: 'found kesz pipa szurke gray check discovered'
    },
    {
        id: 'gps_dot',
        cat: 'special',
        bg: 'transparent',
        emblemType: 'gps_blue',
        title: 'Your Current Location',
        badges: [{ cls: 'pg-b-all', label: 'Live GPS' }],
        desc: 'The glowing blue dot shows your real-time GPS position on both the community map and inside active adventure scenes.',
        who: 'When GPS permission is granted',
        reward: 'Navigation & Target distance',
        keys: 'gps user location dot pozicio kek'
    },
    {
        id: 'live_player',
        cat: 'special',
        bg: '#ffffff',
        emblemType: 'live_player',
        title: 'Live Co-op Explorer',
        badges: [{ cls: 'pg-b-admin', label: 'Live Map' }],
        desc: 'Other players currently exploring the same Live Map game (visible unless Stealth Mode is enabled for Admins).',
        who: 'In Live Map games',
        reward: 'Real-time radar tracking',
        keys: 'live player jatekos avatar map'
    }
];

function PinEmblem({ type }: { type: PinItem['emblemType'] }) {
    switch (type) {
        case 'custom':
            return (
                <div className="w-full h-full rounded-full flex items-center justify-center bg-gradient-to-br from-violet-600 to-indigo-700 text-white text-sm">
                    <i className="fas fa-scroll" />
                </div>
            );
        case 'virtual':
            return (
                <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                    <polygon points="3.5,4.5 8.6,4.5 12,15.2 9.8,20.2" fill="#38bdf8" />
                    <polygon points="20.5,4.5 15.4,4.5 12,15.2 14.2,20.2" fill="#ffffff" />
                    <polygon points="9.8,20.2 12,15.2 14.2,20.2 12,22" fill="#bae6fd" />
                </svg>
            );
        case 'money':
            return <span>💰</span>;
        case 'treasure':
            return <span>💍</span>;
        case 'mystery':
            return <span className="font-black text-white text-xl leading-none">?</span>;
        case 'radar':
            return (
                <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                    <circle cx="12" cy="12" r="9.5" fill="none" stroke="#fbbf24" strokeWidth="1.6" />
                    <circle cx="12" cy="12" r="6" fill="none" stroke="#6ee7b7" strokeWidth="1" strokeDasharray="2.5 2" />
                    <polygon points="12,3.2 14.2,11.6 12,10.2 9.8,11.6" fill="#fef08a" />
                    <polygon points="12,20.8 14.2,12.4 12,13.8 9.8,12.4" fill="#d97706" />
                </svg>
            );
        case 'secret_money':
            return (
                <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                    <rect x="3.5" y="4" width="17" height="15.5" rx="2.8" fill="#0f172a" stroke="#fbbf24" strokeWidth="1.8" />
                    <circle cx="12" cy="11.8" r="3.4" fill="#0f172a" stroke="#fbbf24" strokeWidth="1.4" />
                    <text x="12" y="13.6" textAnchor="middle" fontSize="6" fontWeight="900" fill="#fef08a">
                        $
                    </text>
                </svg>
            );
        case 'found':
            return (
                <>
                    <span className="grayscale opacity-80">💰</span>
                    <div className="pg-found-dot">
                        <i className="fas fa-check" />
                    </div>
                </>
            );
        case 'gps_blue':
            return (
                <div className="w-4 h-4 rounded-full bg-blue-600 border-2 border-white shadow-[0_0_0_5px_rgba(37,99,235,0.22)]" />
            );
        case 'live_player':
            return (
                <div className="w-full h-full rounded-full bg-cyan-50 border border-cyan-500 flex items-center justify-center text-cyan-700 text-sm">
                    <i className="fas fa-user" />
                </div>
            );
    }
}

export function PinGuideModal() {
    const [isOpen, setIsOpen] = useState(false);
    const [tab, setTab] = useState<'all' | 'public' | 'login' | 'special' | 'tips'>('all');
    const [query, setQuery] = useState('');

    useEffect(() => {
        window.openPinGuide = (nextTab?: string) => {
            if (nextTab === 'all' || nextTab === 'public' || nextTab === 'login' || nextTab === 'special' || nextTab === 'tips') {
                setTab(nextTab);
            }
            setIsOpen(true);
        };
        window.closePinGuide = () => setIsOpen(false);
        window.togglePinGuide = (nextTab?: string) => {
            setIsOpen((prev) => {
                if (!prev && (nextTab === 'all' || nextTab === 'public' || nextTab === 'login' || nextTab === 'special' || nextTab === 'tips')) {
                    setTab(nextTab);
                }
                return !prev;
            });
        };

        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setIsOpen(false);
        };
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('keydown', onKeyDown);
        };
    }, []);

    const filteredItems = useMemo(() => {
        const q = query.trim().toLowerCase();
        return PG_ITEMS.filter((item) => {
            const matchCat = tab === 'all' || item.cat === tab;
            const matchSearch =
                !q || [item.title, item.desc, item.who, item.reward, item.keys].join(' ').toLowerCase().includes(q);
            return matchCat && matchSearch;
        });
    }, [tab, query]);

    return (
        <div
            id="pin-guide-modal"
            className={`pg-backdrop ${isOpen ? 'pg-open' : ''}`}
            role="dialog"
            aria-modal="true"
            aria-hidden={!isOpen}
            aria-labelledby="pg-modal-title"
            onClick={(e) => {
                if (e.target === e.currentTarget) setIsOpen(false);
            }}
        >
            <div className="pg-sheet">
                <div className="pg-head">
                    <div>
                        <div className="pg-head-sub">Map Legend & Guide</div>
                        <div id="pg-modal-title" className="pg-head-title">
                            <i className="fas fa-map-signs text-cyan-600" /> Map Pin Guide
                        </div>
                    </div>
                    <button
                        type="button"
                        id="pg-close-btn"
                        className="pg-close-btn"
                        aria-label="Close Map Pin Guide"
                        onClick={() => setIsOpen(false)}
                    >
                        <i className="fas fa-times" />
                    </button>
                </div>

                <div className="pg-controls">
                    <div className="pg-search-wrap">
                        <i className="fas fa-search" aria-hidden="true" />
                        <input
                            id="pg-search-input"
                            type="text"
                            className="pg-search"
                            placeholder="Search pin types, rewards, radar, rules..."
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            autoComplete="off"
                        />
                    </div>
                    <div className="pg-tabs" role="tablist">
                        {[
                            { id: 'all', label: 'All' },
                            { id: 'public', label: 'Public' },
                            { id: 'login', label: 'Login Hunts' },
                            { id: 'special', label: 'Radar & Special' },
                            { id: 'tips', label: 'Map Tips' }
                        ].map((t) => (
                            <button
                                key={t.id}
                                type="button"
                                className={`pg-tab ${tab === t.id ? 'pg-active' : ''}`}
                                onClick={() => setTab(t.id as typeof tab)}
                            >
                                {t.label}
                            </button>
                        ))}
                    </div>
                </div>

                <div id="pg-body" className="pg-body">
                    {tab === 'tips' ? (
                        <div>
                            <div className="pg-intro">
                                <i className="fas fa-compass" />
                                <div>
                                    Every map button helps you filter active hunts, change map styles, or locate nearby quests fast.
                                </div>
                            </div>
                            <div className="pg-tips-list">
                                <div className="pg-tip">
                                    <div className="pg-tip-ic text-violet-600">
                                        <i className="fas fa-filter" />
                                    </div>
                                    <div>
                                        <strong>Filter Pins:</strong> Tap the funnel button on the map to cycle between all visible hunts,
                                        Standard stories, Virtual Diamonds, Money Hunts, or Secret Vaults.
                                    </div>
                                </div>
                                <div className="pg-tip">
                                    <div className="pg-tip-ic text-cyan-600">
                                        <i className="fas fa-layer-group" />
                                    </div>
                                    <div>
                                        <strong>Map Styles:</strong> Toggle seamlessly between clean Light Street maps, Satellite aerial view,
                                        and Dark mode anytime.
                                    </div>
                                </div>
                                <div className="pg-tip">
                                    <div className="pg-tip-ic text-amber-600">
                                        <i className="fas fa-crosshairs" />
                                    </div>
                                    <div>
                                        <strong>Locate Yourself:</strong> Tap the crosshair button to center the map on your current GPS
                                        coordinates.
                                    </div>
                                </div>
                                <div className="pg-tip">
                                    <div className="pg-tip-ic text-emerald-600">
                                        <i className="fas fa-map-pin" />
                                    </div>
                                    <div>
                                        <strong>Publish at Location:</strong> Logged-in creators can drop a pin directly on the community map to
                                        bind an adventure to a real place.
                                    </div>
                                </div>
                            </div>
                            <button type="button" className="pg-footer-btn" onClick={() => setTab('all')}>
                                <i className="fas fa-th-large" /> Back to Pin Types
                            </button>
                        </div>
                    ) : (
                        <>
                            <div className="pg-intro">
                                <i className="fas fa-circle-info" />
                                <div>
                                    Map pins tell you at a glance whether a quest is public, needs sign-in, tracks first discovery, or unlocks
                                    hidden vaults via Radar.
                                </div>
                            </div>
                            {filteredItems.length === 0 ? (
                                <div className="pg-empty">
                                    <i className="fas fa-search block text-2xl mb-2 opacity-40" />
                                    No matching pin types found.
                                </div>
                            ) : (
                                <div className="pg-grid">
                                    {filteredItems.map((item) => (
                                        <div key={item.id} className={`pg-card ${item.dim ? 'pg-card-dim' : ''}`}>
                                            <div className="pg-card-top">
                                                <div
                                                    className="pg-pin-sample"
                                                    style={{
                                                        backgroundColor: item.bg,
                                                        borderColor: item.bg === 'transparent' ? 'transparent' : '#ffffff',
                                                        boxShadow: item.bg === 'transparent' ? 'none' : undefined
                                                    }}
                                                >
                                                    <PinEmblem type={item.emblemType} />
                                                </div>
                                                <div>
                                                    <div className="pg-card-title">{item.title}</div>
                                                    <div className="pg-badges">
                                                        {item.badges.map((b, i) => (
                                                            <span key={i} className={`pg-badge ${b.cls}`}>
                                                                {b.label}
                                                            </span>
                                                        ))}
                                                    </div>
                                                </div>
                                            </div>
                                            <p className="pg-desc">{item.desc}</p>
                                            <div className="pg-meta">
                                                <div className="pg-meta-row">
                                                    <span>Visible to:</span>
                                                    <strong>{item.who}</strong>
                                                </div>
                                                <div className="pg-meta-row">
                                                    <span>Reward:</span>
                                                    <strong>{item.reward}</strong>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
