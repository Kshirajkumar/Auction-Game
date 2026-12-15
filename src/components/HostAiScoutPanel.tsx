import { useEffect, useRef, useState } from 'react';
import { Bot, Lock, Send, Shield } from 'lucide-react';
import { getPlayerUid } from '../lib/auctionActions';
import { HostAIMessage, RoomMode } from '../types/auction';

interface HostAiScoutPanelProps {
  roomId: string;
  mode?: RoomMode;
  initialUsed: number;
  initialLimit: number;
}

const IPL_QUICK_PROMPTS = [
  'Analyze my current squad balance and purse',
  'Which roles should I target in upcoming sets?',
  'Suggest my strongest Playing XI from bought players',
];

const MOVIE_QUICK_PROMPTS = [
  'Analyze my studio slate balance and remaining ₹ Cr purse',
  'Which Marvel or Pan-India films should I target next?',
  'Suggest my strongest Best 11 Movie Lineup from acquired titles',
];

export function HostAiScoutPanel({
  roomId,
  mode = 'mega',
  initialUsed,
  initialLimit,
}: HostAiScoutPanelProps) {
  const isMovies = mode === 'movies';
  const quickPrompts = isMovies ? MOVIE_QUICK_PROMPTS : IPL_QUICK_PROMPTS;
  const [messages, setMessages] = useState<HostAIMessage[]>([]);
  const [used, setUsed] = useState(initialUsed);
  const [limit, setLimit] = useState(initialLimit);
  const [input, setInput] = useState('');
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setUsed(initialUsed);
    setLimit(initialLimit);
  }, [initialUsed, initialLimit]);

  useEffect(() => {
    let active = true;
    setLoadingHistory(true);

    (async () => {
      try {
        const hostUid = getPlayerUid();
        const res = await fetch('/api/ai/host-history', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ roomId, hostUid }),
        });
        const data = await res.json();
        if (!active) return;
        if (Array.isArray(data.messages)) setMessages(data.messages);
        if (typeof data.used === 'number') setUsed(data.used);
        if (typeof data.limit === 'number') setLimit(data.limit);
      } catch {
        // ignore initial fetch error
      } finally {
        if (active) setLoadingHistory(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [roomId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const remaining = Math.max(0, limit - used);

  const sendPrompt = async (promptText: string) => {
    const clean = promptText.trim();
    if (!clean || sending || remaining <= 0) return;

    setSending(true);
    setErrorMsg(null);
    setInput('');

    const uid = getPlayerUid();
    const optimisticUser: HostAIMessage = {
      id: `temp_${Date.now()}`,
      roomId,
      uid,
      role: 'user',
      content: clean,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);

    try {
      const res = await fetch('/api/ai/host-chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ roomId, hostUid: uid, message: clean }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'AI Analyst request failed');
      }

      if (data.quota) {
        setUsed(data.quota.used);
        setLimit(data.quota.limit);
      } else {
        setUsed((prev) => prev + 1);
      }

      const aiMsg: HostAIMessage = {
        id: `ai_${Date.now()}`,
        roomId,
        uid,
        role: 'assistant',
        content: data.reply,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to contact AI Strategist');
      setMessages((prev) => prev.filter((m) => m.id !== optimisticUser.id));
      setInput(clean);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex flex-col h-[400px] sm:h-[460px] lg:h-[520px] bg-[#0C1019] rounded-xl border border-white/8 overflow-hidden">
      <div className="px-4 py-3 border-b border-white/8 bg-[#111622] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#F5B82E]/15 border border-[#F5B82E]/30 flex items-center justify-center text-[#F5B82E]">
            <Shield className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs font-semibold text-white flex items-center gap-1.5">
              <span>Host AI Strategist</span>
              <Lock className="w-3 h-3 text-[#F5B82E]" />
            </div>
            <div className="text-[11px] text-[#8E9BB0]">Private to room host only</div>
          </div>
        </div>

        <div className="text-right">
          <div
            className={`font-mono-tabular text-xs font-bold ${
              remaining === 0 ? 'text-red-400' : remaining <= 2 ? 'text-amber-400' : 'text-emerald-400'
            }`}
          >
            {remaining} / {limit} Left
          </div>
          <div className="text-[10px] text-[#8E9BB0]">Room Quota</div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {loadingHistory ? (
          <div className="text-center py-8 text-xs text-[#8E9BB0]">Loading private analyst feed...</div>
        ) : messages.length === 0 ? (
          <div className="space-y-3 py-4">
            <div className="rounded-xl bg-[#181F30] border border-white/8 p-3.5 text-xs text-[#9AA6BA] leading-relaxed">
              {isMovies
                ? 'Ask your private AI Studio Strategist about ₹6,500 Cr purse pacing, rival studio weaknesses, 8-Intl/Marvel cap planning, or optimal Best 11 Movie Lineups. Other players in this room cannot see or access this panel.'
                : 'Ask your private AI Auction Strategist about purse pacing, rival team weaknesses, overseas slot allocation, or optimal Playing XI combinations. Other players in this room cannot see or access this panel.'}
            </div>
            <div className="space-y-2">
              <div className="text-[11px] font-medium text-[#8E9BB0]">Quick Host Queries</div>
              {quickPrompts.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={remaining <= 0 || sending}
                  onClick={() => sendPrompt(q)}
                  className="w-full text-left px-3 py-2 rounded-lg bg-[#111622] border border-white/8 text-xs text-white hover:border-[#F5B82E]/50 transition-colors disabled:opacity-40"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[88%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'bg-[#F5B82E] text-[#080B11] font-medium'
                    : 'bg-[#181F30] border border-white/8 text-slate-200'
                }`}
              >
                {m.role === 'assistant' && (
                  <div className="flex items-center gap-1.5 text-[10px] font-semibold text-[#F5B82E] mb-1">
                    <Bot className="w-3 h-3" />
                    <span>Gemini Tactical Desk</span>
                  </div>
                )}
                {m.content}
              </div>
            </div>
          ))
        )}

        {sending && (
          <div className="flex justify-start">
            <div className="rounded-xl bg-[#181F30] border border-white/8 px-3.5 py-2.5 text-xs text-[#8E9BB0]">
              {isMovies ? 'Analyzing studio slates & purses...' : 'Analyzing room squads & purses...'}
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {errorMsg && (
        <div className="px-4 py-2 bg-red-500/10 border-t border-red-500/25 text-[11px] text-red-300">
          {errorMsg}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendPrompt(input);
        }}
        className="p-3 border-t border-white/8 bg-[#111622] flex items-center gap-2"
      >
        <input
          type="text"
          maxLength={600}
          disabled={remaining <= 0 || sending}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            remaining <= 0
              ? 'Host AI message quota reached (0 left)'
              : isMovies
                ? 'Ask AI Strategist about slates, targets, or Best 11...'
                : 'Ask AI Strategist about squads, targets, or XI...'
          }
          className="flex-1 h-10 px-3.5 rounded-xl bg-[#080B11] border border-white/10 text-xs text-white placeholder-[#5B677D] focus:outline-none focus:border-[#F5B82E] disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={!input.trim() || remaining <= 0 || sending}
          className="h-10 px-3.5 rounded-xl bg-[#F5B82E] text-[#080B11] font-semibold text-xs flex items-center justify-center hover:bg-[#f7c54f] disabled:opacity-40 transition-colors shrink-0"
          aria-label="Send to AI Strategist"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
