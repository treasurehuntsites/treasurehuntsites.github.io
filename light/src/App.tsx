/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect } from 'react';
import { CommunityMarkup } from './components/CommunityMarkup';
import { GlobalModals } from './components/GlobalModals';
import { PinGuideModal } from './components/PinGuideModal';
import { PlayerMarkup } from './components/PlayerMarkup';
import { StudioMarkup } from './components/StudioMarkup';
import { initAdventureEngine } from './engine/adventureEngine';

export default function App() {
    useEffect(() => {
        initAdventureEngine();
    }, []);

    return (
        <div className="min-h-screen bg-slate-50 text-slate-900">
            <CommunityMarkup />
            <StudioMarkup />
            <PlayerMarkup />
            <GlobalModals />
            <PinGuideModal />
        </div>
    );
}
