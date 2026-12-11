import React from 'react';
import { WorshipProvider, useWorshipStore } from '@/src/stores/useWorshipStore';
import { OperatorLayout } from '@/src/layouts/OperatorLayout';
import { EasyWorshipConsole } from '@/src/pages/EasyWorshipConsole';
import { DashboardPage } from '@/src/pages/DashboardPage';
import { LyricsLibraryPage } from '@/src/pages/LyricsLibraryPage';
import { BibleVoicePage } from '@/src/pages/BibleVoicePage';
import { AiStudioPage } from '@/src/pages/AiStudioPage';
import { MediaLibraryPage } from '@/src/pages/MediaLibraryPage';
import { WorshipPlannerPage } from '@/src/pages/WorshipPlannerPage';
import { MediaPlayerPage } from '@/src/pages/MediaPlayerPage';
import { StageDisplayPage } from '@/src/pages/StageDisplayPage';
import { RemoteControllerPage } from '@/src/pages/RemoteControllerPage';
import { SettingsPage } from '@/src/pages/SettingsPage';
import { HelpAboutPage } from '@/src/pages/HelpAboutPage';
import { ProjectorOutputView } from '@/src/pages/ProjectorOutputView';
import { StageDisplayCanvas } from '@/src/pages/StageDisplayView';
import { RemoteMobileView } from '@/src/pages/RemoteMobileView';
import { getCurrentViewMode } from '@/src/services/platform';

function MainRouter() {
  const { activePage } = useWorshipStore();

  switch (activePage) {
    case 'easyworship':
      return <EasyWorshipConsole />;
    case 'dashboard':
      return <DashboardPage />;
    case 'presentation':
      return <EasyWorshipConsole />;
    case 'lyrics':
      return <LyricsLibraryPage />;
    case 'bible':
      return <BibleVoicePage />;
    case 'ai-studio':
      return <AiStudioPage />;
    case 'media-library':
      return <MediaLibraryPage />;
    case 'worship-planner':
      return <WorshipPlannerPage />;
    case 'media-player':
      return <MediaPlayerPage />;
    case 'stage-display':
      return <StageDisplayPage />;
    case 'remote-controller':
      return <RemoteControllerPage />;
    case 'settings':
      return <SettingsPage />;
    case 'help':
      return <HelpAboutPage />;
    default:
      return <EasyWorshipConsole />;
  }
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Terjadi kesalahan antarmuka.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen gw-cosmic-bg text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl gw-glass-panel p-6 space-y-4">
            <h1 className="text-lg font-bold text-white">GENDEV WORSHIPME — Pemulihan Tampilan</h1>
            <p className="text-xs text-violet-200/80 leading-relaxed">
              Aplikasi mendeteksi gangguan tampilan ({this.state.message}). Klik tombol di bawah untuk memuat ulang secara aman.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-full gw-btn-live text-white text-xs font-semibold cursor-pointer"
            >
              Muat Ulang Aplikasi
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const viewMode = getCurrentViewMode();

  return (
    <AppErrorBoundary>
      <WorshipProvider>
        {viewMode === 'projector' ? (
          <ProjectorOutputView />
        ) : viewMode === 'stage' ? (
          <StageDisplayCanvas standalone />
        ) : viewMode === 'remote' ? (
          <RemoteMobileView />
        ) : (
          <OperatorLayout>
            <MainRouter />
          </OperatorLayout>
        )}
      </WorshipProvider>
    </AppErrorBoundary>
  );
}
