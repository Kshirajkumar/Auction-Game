import { useState } from 'react';
import { AlertTriangle, Check, Copy, ExternalLink, X } from 'lucide-react';
import { AuthErrorDetails, FIREBASE_AUTH_SETTINGS_URL } from '../firebase';

interface AuthErrorCardProps {
  error: AuthErrorDetails;
  onDismiss: () => void;
}

export function AuthErrorCard({ error, onDismiss }: AuthErrorCardProps) {
  const [copied, setCopied] = useState(false);

  const handleCopyDomain = async () => {
    if (!error.hostname) return;
    try {
      await navigator.clipboard.writeText(error.hostname);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard restriction
    }
  };

  return (
    <div className="rounded-xl bg-red-500/10 border border-red-500/35 p-3.5 sm:p-4 text-left space-y-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-red-200">
          <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
          <span>{error.title}</span>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="text-red-300 hover:text-white p-0.5 shrink-0"
          aria-label="Dismiss auth error"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <p className="text-[11px] sm:text-xs text-red-100/90 leading-relaxed">{error.message}</p>

      {error.isUnauthorizedDomain && error.hostname && (
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between gap-2 rounded-lg bg-[#080B11] border border-white/10 px-2.5 py-2">
            <code className="font-mono-tabular text-[11px] text-[#F5B82E] truncate">
              {error.hostname}
            </code>
            <button
              type="button"
              onClick={handleCopyDomain}
              className="px-2.5 py-1 rounded bg-[#181F30] border border-white/10 text-[11px] font-medium text-white flex items-center gap-1 hover:border-[#F5B82E]/50 shrink-0"
            >
              {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>

          <a
            href={FIREBASE_AUTH_SETTINGS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#F5B82E] hover:underline"
          >
            <span>Open Firebase Authorized Domains Settings</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      )}
    </div>
  );
}
