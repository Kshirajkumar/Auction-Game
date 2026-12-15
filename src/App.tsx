import { Component, ErrorInfo, ReactNode, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { AuctionRoomView } from './components/AuctionRoomView';
import { LobbyView } from './components/LobbyView';
import { AuthErrorDetails, auth, formatFirebaseAuthError, googleProvider } from './firebase';
import { saveDisplayName } from './lib/auctionActions';
import { TeamCode } from './types/auction';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let readable = error.message || 'An unexpected error occurred.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed?.error) {
        readable = `Database access error (${parsed.operationType ?? 'operation'}): ${parsed.error}`;
      }
    } catch {
      // plain error message
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Application ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[100dvh] stadium-backdrop flex items-center justify-center p-4 sm:p-6">
          <div className="max-w-md w-full rounded-2xl bg-[#111622] border border-red-500/30 p-6 text-center space-y-4 shadow-2xl">
            <h2 className="font-display text-2xl font-bold text-white">Something Went Wrong</h2>
            <p className="text-xs text-red-200 leading-relaxed break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl bg-[#F5B82E] text-[#080B11] text-xs font-semibold hover:bg-[#f7c54f]"
            >
              Reload Arena
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<AuthErrorDetails | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room');
    return code ? code.trim().toUpperCase() : null;
  });
  const [selectedTeam, setSelectedTeam] = useState<TeamCode | undefined>(undefined);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setUser(fbUser);
      setAuthReady(true);
      if (fbUser) {
        setAuthError(null);
      }
      if (fbUser?.displayName) {
        saveDisplayName(fbUser.displayName);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    const handlePop = () => {
      const params = new URLSearchParams(window.location.search);
      const code = params.get('room');
      setActiveRoomCode(code ? code.trim().toUpperCase() : null);
    };
    window.addEventListener('popstate', handlePop);
    return () => window.removeEventListener('popstate', handlePop);
  }, []);

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err));
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleEnterRoom = (code: string, teamCode: TeamCode) => {
    const upper = code.toUpperCase();
    setSelectedTeam(teamCode);
    setActiveRoomCode(upper);
    const url = new URL(window.location.href);
    url.searchParams.set('room', upper);
    window.history.pushState({}, '', url.toString());
  };

  const handleLeaveRoom = () => {
    setActiveRoomCode(null);
    const url = new URL(window.location.href);
    url.searchParams.delete('room');
    window.history.pushState({}, '', url.toString());
  };

  return (
    <AppErrorBoundary>
      {activeRoomCode ? (
        <AuctionRoomView
          roomCode={activeRoomCode}
          initialTeamCode={selectedTeam}
          user={user}
          authReady={authReady}
          signingIn={signingIn}
          authError={authError}
          onClearAuthError={() => setAuthError(null)}
          onSignIn={handleSignIn}
          onEnterRoom={handleEnterRoom}
          onLeaveRoom={handleLeaveRoom}
        />
      ) : (
        <LobbyView
          initialRoomCode={activeRoomCode}
          user={user}
          authReady={authReady}
          signingIn={signingIn}
          authError={authError}
          onClearAuthError={() => setAuthError(null)}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
          onEnterRoom={handleEnterRoom}
        />
      )}
    </AppErrorBoundary>
  );
}
