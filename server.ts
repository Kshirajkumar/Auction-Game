import 'dotenv/config';
import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId: string;
}

function getFirebaseConfig(): FirebaseAppletConfig {
  const raw = fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf-8');
  return JSON.parse(raw) as FirebaseAppletConfig;
}

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Firestore REST v1 value marshaling helpers
type FsValue =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { booleanValue: boolean }
  | { nullValue: null }
  | { timestampValue: string }
  | { arrayValue: { values?: FsValue[] } }
  | { mapValue: { fields?: Record<string, FsValue> } };

function fromFsValue(val: FsValue | undefined): unknown {
  if (!val) return null;
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return val.doubleValue;
  if ('booleanValue' in val) return val.booleanValue;
  if ('nullValue' in val) return null;
  if ('timestampValue' in val) return val.timestampValue;
  if ('arrayValue' in val) return (val.arrayValue.values ?? []).map(fromFsValue);
  if ('mapValue' in val) {
    const obj: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val.mapValue.fields ?? {})) {
      obj[k] = fromFsValue(v);
    }
    return obj;
  }
  return null;
}

function fromFsDoc(doc: { name?: string; fields?: Record<string, FsValue> }): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (doc.name) {
    out.id = doc.name.split('/').pop();
  }
  for (const [k, v] of Object.entries(doc.fields ?? {})) {
    out[k] = fromFsValue(v);
  }
  return out;
}

function toFsValue(val: unknown): FsValue {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'string') return { stringValue: val };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map(toFsValue) } };
  }
  if (typeof val === 'object') {
    const fields: Record<string, FsValue> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      fields[k] = toFsValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function fsBaseUrl(cfg: FirebaseAppletConfig): string {
  return `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/${cfg.firestoreDatabaseId}/documents`;
}

async function fsGetDoc(cfg: FirebaseAppletConfig, docPath: string) {
  const res = await fetch(`${fsBaseUrl(cfg)}/${docPath}`);
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Firestore GET ${docPath} failed (${res.status}): ${txt}`);
  }
  const json = await res.json();
  return fromFsDoc(json);
}

async function fsListSubcollection(cfg: FirebaseAppletConfig, colPath: string, pageSize = 400) {
  const docs: Array<Record<string, unknown>> = [];
  let pageToken: string | undefined;

  do {
    const params = new URLSearchParams({ pageSize: String(pageSize) });
    if (pageToken) params.set('pageToken', pageToken);
    const res = await fetch(`${fsBaseUrl(cfg)}/${colPath}?${params.toString()}`);
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`Firestore LIST ${colPath} failed (${res.status}): ${txt}`);
    }
    const json = (await res.json()) as {
      documents?: Array<{ name?: string; fields?: Record<string, FsValue> }>;
      nextPageToken?: string;
    };
    for (const d of json.documents ?? []) {
      docs.push(fromFsDoc(d));
    }
    pageToken = json.nextPageToken;
  } while (pageToken && docs.length < 1000);

  return docs;
}

async function fsCommitWrites(
  cfg: FirebaseAppletConfig,
  writes: Array<Record<string, unknown>>
) {
  const url = `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/${cfg.firestoreDatabaseId}/documents:commit`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ writes }),
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Firestore COMMIT failed (${res.status}): ${txt}`);
  }
  return res.json();
}

function docFullName(cfg: FirebaseAppletConfig, docPath: string): string {
  return `projects/${cfg.projectId}/databases/${cfg.firestoreDatabaseId}/documents/${docPath}`;
}

function isValidRoomCode(roomId: unknown): roomId is string {
  return typeof roomId === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(roomId);
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Fetch private Host-Only AI chat history (verified against room.hostUid)
  app.post('/api/ai/host-history', async (req: Request, res: Response) => {
    try {
      const { roomId, hostUid } = req.body ?? {};
      if (!isValidRoomCode(roomId) || typeof hostUid !== 'string' || !hostUid) {
        res.status(400).json({ error: 'Room code and host session ID required' });
        return;
      }

      const cfg = getFirebaseConfig();
      const room = await fsGetDoc(cfg, `rooms/${roomId}`);
      if (String(room.hostUid) !== hostUid) {
        res.status(403).json({ error: 'Only the room host can access the AI Strategist.' });
        return;
      }

      const messages = await fsListSubcollection(cfg, `rooms/${roomId}/hostAiMessages`, 100);
      const sorted = messages.sort((a, b) =>
        String(a.createdAt ?? '').localeCompare(String(b.createdAt ?? ''))
      );

      const used = Number(room.hostAiMessagesUsed ?? 0);
      const limit = Number(room.hostAiMessageLimit ?? 8);

      res.json({
        messages: sorted,
        used,
        limit,
        remaining: Math.max(0, limit - used),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load host AI chat';
      res.status(msg.includes('403') || msg.includes('PERMISSION_DENIED') ? 403 : 500).json({ error: msg });
    }
  });

  // Host-only rate-limited Gemini AI Strategist Chat
  app.post('/api/ai/host-chat', async (req: Request, res: Response) => {
    try {
      const { roomId, hostUid, message } = req.body ?? {};
      if (!isValidRoomCode(roomId) || typeof hostUid !== 'string' || !hostUid || typeof message !== 'string') {
        res.status(400).json({ error: 'Missing required fields' });
        return;
      }

      const cleanMessage = message.trim().slice(0, 600);
      if (!cleanMessage) {
        res.status(400).json({ error: 'Message cannot be empty' });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({ error: 'GEMINI_API_KEY is not configured in Settings -> Secrets' });
        return;
      }

      const cfg = getFirebaseConfig();
      const [room, participants, players, history] = await Promise.all([
        fsGetDoc(cfg, `rooms/${roomId}`),
        fsListSubcollection(cfg, `rooms/${roomId}/participants`, 20),
        fsListSubcollection(cfg, `rooms/${roomId}/players`, 500),
        fsListSubcollection(cfg, `rooms/${roomId}/hostAiMessages`, 100),
      ]);

      if (String(room.hostUid) !== hostUid) {
        res.status(403).json({ error: 'Only the room host can chat with the AI Strategist.' });
        return;
      }

      const used = Number(room.hostAiMessagesUsed ?? 0);
      const limit = Number(room.hostAiMessageLimit ?? 8);
      if (used >= limit) {
        res.status(429).json({ error: `Host AI message quota reached (${used}/${limit} used)` });
        return;
      }

      const nextUsed = used + 1;
      const isMovies = String(room.mode) === 'movies';
      const roleShort = (r: unknown) => {
        if (!isMovies) return String(r ?? 'BAT');
        if (r === 'WK') return 'EPIC';
        if (r === 'BAT') return 'ACT';
        if (r === 'AR') return 'THRL';
        return 'DRM';
      };
      const motorRoleShort = (r: unknown) => {
        if (r === 'WK') return 'HYPER';
        if (r === 'BAT') return 'SPORT';
        if (r === 'AR') return 'SUV';
        return 'MOTO';
      };
      const fmtVal = (lakhs: unknown) => `₹${(Number(lakhs ?? 0) / 100).toFixed(2)}Cr`;

      const hostTeam = participants.find((p) => p.uid === hostUid);
      const currentLot = room.currentLotSnapshot as Record<string, unknown> | null;
      const isMotors = String(room.mode) === 'motors';
      const upcomingTop = players
        .filter((pl) => pl.status === 'upcoming')
        .sort((a, b) => Number(a.sortOrder ?? 0) - Number(b.sortOrder ?? 0))
        .slice(0, 12)
        .map((pl) => {
          const stats = (pl.stats ?? {}) as Record<string, unknown>;
          if (isMovies) {
            return `${pl.name} (${roleShort(pl.role)}, ${stats.bowlingStyle ?? pl.country}, Base ${fmtVal(pl.basePriceLakhs)}, BoxOffice ₹${stats.runs ?? 0}Cr, IMDb ${stats.strikeRate ?? 7.5}, Rating ${stats.rating ?? 80})`;
          }
          if (isMotors) {
            return `${pl.name} (${motorRoleShort(pl.role)}, ${stats.battingStyle ?? ''}, ${stats.runs ?? 0}HP, ${stats.batAvg ?? 0}km/h, 0-100: ${stats.strikeRate ?? 0}s, Base ₹${pl.basePriceLakhs}L, Rating ${stats.rating ?? 80})`;
          }
          return `${pl.name} (${pl.role}, ${pl.country}, Base ₹${pl.basePriceLakhs}L, Rating ${stats.rating ?? 80})`;
        });

      const teamSummaries = participants.map((p) => {
        const owned = players
          .filter((pl) => pl.soldToTeam === p.teamCode && (pl.status === 'sold' || pl.status === 'retained'))
          .map((pl) =>
            isMovies
              ? `${pl.name}(${roleShort(pl.role)}${pl.isOverseas ? '/INTL' : ''},${fmtVal(pl.soldPriceLakhs)})`
              : isMotors
                ? `${pl.name}(${motorRoleShort(pl.role)}${pl.isOverseas ? '/IMPORT' : ''},₹${pl.soldPriceLakhs}L)`
                : `${pl.name}(${pl.role}${pl.isOverseas ? '/OS' : ''},₹${pl.soldPriceLakhs}L)`
          );
        const purseCr = (Number(p.purseRemainingLakhs ?? 0) / 100).toFixed(2);
        return isMovies
          ? `${p.teamCode} [${p.displayName}${p.isHost ? ', HOST' : ''}${p.isBot ? ', BOT' : ''}]: Purse ₹${purseCr}Cr, Slate ${p.squadCount}/25, Intl/Marvel ${p.overseasCount}/8 | Films: ${owned.join(', ') || 'None'}`
          : isMotors
            ? `${p.teamCode} [${p.displayName}${p.isHost ? ', HOST' : ''}${p.isBot ? ', BOT' : ''}]: Purse ₹${purseCr}Cr, Garage ${p.squadCount}/25, Exotics ${p.overseasCount}/8 | Vehicles: ${owned.join(', ') || 'None'}`
            : `${p.teamCode} [${p.displayName}${p.isHost ? ', HOST' : ''}${p.isBot ? ', BOT' : ''}]: Purse ₹${purseCr}Cr, Squad ${p.squadCount}/25, OS ${p.overseasCount}/8 | Players: ${owned.join(', ') || 'None'}`;
      });

      const recentHistory = history
        .sort((a, b) => String(a.createdAt ?? '').localeCompare(String(b.createdAt ?? '')))
        .slice(-8)
        .map((m) => `${m.role === 'user' ? 'Host' : 'AI Scout'}: ${m.content}`)
        .join('\n');

      const systemInstruction = isMovies
        ? [
            'You are an elite Film Studio Acquisition Strategist & Box Office Director advising ONLY the Room Host.',
            'Provide sharp, concise, data-driven insights for a high-stakes Movies Auction (₹6,500 Cr studio purse, ₹250 Cr+ minimum film bids, max 8 International/Marvel buys, Pan-Indian + Marvel genre balance, Worldwide Box Office ₹Cr, IMDb ratings, and Best 11 Movie Lineup construction).',
            'Keep responses crisp and under 180 words unless detailed comparison is requested.',
          ].join(' ')
        : isMotors
          ? [
              'You are an elite Supercar, Superbike & Automotive Collector Strategist advising ONLY the Room Host.',
              'Provide sharp, concise, high-octane insights for a luxury Motors Auction (₹250 Cr garage purse, 260+ vehicles across Hypercars, Track Weapons, Superbikes, and iconic Indian beasts like Thar, Scorpio & Bullet, 0-100 times, top speeds, HP, torque, and 11-vehicle dream garage balance).',
              'Keep responses crisp and under 180 words unless detailed comparison is requested.',
            ].join(' ')
          : [
              'You are an elite IPL Cricket Auction Analyst & Tactical Director advising ONLY the Room Host.',
              'Provide sharp, concise, data-driven cricket insights using real IPL auction strategy (purse management, overseas caps, role balance, batting/bowling depth, Playing XI combinations).',
              'Keep responses crisp and under 180 words unless detailed comparison is requested.',
            ].join(' ');

      const contextBlock = [
        `Room ${room.code} | Mode: ${String(room.mode).toUpperCase()} | Status: ${room.status} | ${isMovies ? 'Best 11 Max Intl/Marvel' : 'Playing XI Max OS'}: ${room.playingXiMaxOs}`,
        `Host ${isMovies ? 'Studio Seat' : 'Franchise'}: ${hostTeam?.teamCode ?? 'N/A'}`,
        currentLot
          ? isMovies
            ? `Current Film on Hammer: ${currentLot.name} (${roleShort(currentLot.role)}, ${currentLot.country}, Base ${fmtVal(currentLot.basePriceLakhs)}, Current Bid ${fmtVal(room.currentBidLakhs)} by ${room.currentBidderTeam ?? 'None'})`
            : `Current Lot: ${currentLot.name} (${currentLot.role}, ${currentLot.country}, Base ₹${currentLot.basePriceLakhs}L, Current Bid ₹${room.currentBidLakhs}L by ${room.currentBidderTeam ?? 'None'})`
          : 'No active lot on the hammer.',
        `Upcoming ${isMovies ? 'Movies' : 'Players'} Sample: ${upcomingTop.join('; ') || 'None'}`,
        `${isMovies ? 'Studio' : 'Franchise'} Standings:\n${teamSummaries.join('\n')}`,
        recentHistory ? `Recent Conversation:\n${recentHistory}` : '',
        `Host Question: ${cleanMessage}`,
      ]
        .filter(Boolean)
        .join('\n\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: contextBlock,
        config: { systemInstruction },
      });

      const replyText = (response.text ?? 'Unable to generate tactical advice right now.').trim().slice(0, 3900);

      const nowId = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await fsCommitWrites(cfg, [
        {
          update: {
            name: docFullName(cfg, `rooms/${roomId}`),
            fields: {
              hostAiMessagesUsed: { integerValue: String(nextUsed) },
            },
          },
          updateMask: { fieldPaths: ['hostAiMessagesUsed', 'updatedAt'] },
          updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
        },
        {
          update: {
            name: docFullName(cfg, `rooms/${roomId}/hostAiMessages/u_${nowId}`),
            fields: {
              roomId: { stringValue: roomId },
              uid: { stringValue: hostUid },
              role: { stringValue: 'user' },
              content: { stringValue: cleanMessage },
            },
          },
          updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
        },
        {
          update: {
            name: docFullName(cfg, `rooms/${roomId}/hostAiMessages/a_${nowId}`),
            fields: {
              roomId: { stringValue: roomId },
              uid: { stringValue: hostUid },
              role: { stringValue: 'assistant' },
              content: { stringValue: replyText },
            },
          },
          updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
        },
      ]);

      res.json({
        reply: replyText,
        quota: {
          used: nextUsed,
          limit,
          remaining: Math.max(0, limit - nextUsed),
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI request failed';
      res.status(msg.includes('403') || msg.includes('PERMISSION_DENIED') ? 403 : 500).json({ error: msg });
    }
  });

  // Host-triggered Gemini AI Evaluation & Ranking of Confirmed Playing XIs
  app.post('/api/ai/evaluate-teams', async (req: Request, res: Response) => {
    const { roomId, hostUid } = req.body ?? {};
    if (!isValidRoomCode(roomId) || typeof hostUid !== 'string' || !hostUid) {
      res.status(400).json({ error: 'Missing roomId or host session ID' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'GEMINI_API_KEY is not configured in Settings -> Secrets' });
      return;
    }

    const cfg = getFirebaseConfig();

    try {
      const [room, participants, players] = await Promise.all([
        fsGetDoc(cfg, `rooms/${roomId}`),
        fsListSubcollection(cfg, `rooms/${roomId}/participants`, 20),
        fsListSubcollection(cfg, `rooms/${roomId}/players`, 500),
      ]);

      if (String(room.hostUid) !== hostUid) {
        res.status(403).json({ error: 'Only the room host can launch AI evaluation.' });
        return;
      }

      const isMovies = String(room.mode) === 'movies';
      const isMotors = String(room.mode) === 'motors';
      const activeTeams = participants.filter((p) => Number(p.squadCount ?? 0) > 0);
      if (activeTeams.length === 0) {
        res.status(400).json({
          error: isMovies
            ? 'No studios with acquired films to evaluate'
            : isMotors
              ? 'No garages with acquired vehicles to evaluate'
              : 'No franchises with players to evaluate',
        });
        return;
      }

      const unconfirmed = activeTeams.filter((p) => !p.xiConfirmed);
      if (unconfirmed.length > 0) {
        res.status(400).json({
          error: `Waiting for ${unconfirmed.map((u) => u.teamCode).join(', ')} to confirm their ${
            isMovies ? 'Best 11 Movie Lineup' : isMotors ? '11-Vehicle Master Fleet' : 'Playing XI'
          }`,
        });
        return;
      }

      await fsCommitWrites(cfg, [
        {
          update: {
            name: docFullName(cfg, `rooms/${roomId}`),
            fields: {
              status: { stringValue: 'evaluating' },
            },
          },
          updateMask: { fieldPaths: ['status', 'updatedAt'] },
          updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
        },
      ]);

      const playerById = new Map(players.map((pl) => [String(pl.playerKey), pl]));
      const movieRoleShort = (r: unknown) => {
        if (r === 'WK') return 'EPIC';
        if (r === 'BAT') return 'ACT';
        if (r === 'AR') return 'THRL';
        return 'DRM';
      };
      const motorRoleShort = (r: unknown) => {
        if (r === 'WK') return 'HYPER';
        if (r === 'BAT') return 'SPORT';
        if (r === 'AR') return 'SUV';
        return 'MOTO';
      };

      const teamDossiers = activeTeams.map((team) => {
        const xiEntries = Array.isArray(team.playingXi)
          ? (team.playingXi as Array<{
              playerId: string;
              battingOrder: number;
              isCaptain?: boolean;
              isViceCaptain?: boolean;
              isWicketKeeper?: boolean;
              tacticalTag?: string;
            }>)
          : [];

        const detailedXI = [...xiEntries]
          .sort((a, b) => a.battingOrder - b.battingOrder)
          .map((entry) => {
            const p = playerById.get(entry.playerId);
            if (!p) return null;
            const s = (p.stats ?? {}) as Record<string, unknown>;
            if (isMovies) {
              const badges = [
                entry.isCaptain ? 'HEADLINER' : '',
                entry.isViceCaptain ? 'CO-FEATURE' : '',
                entry.isWicketKeeper ? 'CRITICS-PICK' : '',
                entry.tacticalTag || '',
              ]
                .filter(Boolean)
                .join(', ');
              return `#${entry.battingOrder} ${p.name} [${movieRoleShort(p.role)}, ${s.bowlingStyle ?? p.country}${p.isOverseas ? ' - INTL/MARVEL' : ''}] (${badges || 'Standard'}) | Metrics: Year ${s.matches ?? 2020}, Worldwide Box Office ₹${s.runs ?? 0}Cr, Critics ${s.batAvg ?? 75}%, IMDb ${s.strikeRate ?? 7.5}/10, Studio "${s.battingStyle ?? ''}", Genre "${s.specialty ?? ''}", Rating ${s.rating ?? 78}`;
            }

            if (isMotors) {
              const badges = [
                entry.isCaptain ? 'CROWN-JEWEL' : '',
                entry.isViceCaptain ? 'TRACK-STAR' : '',
                entry.isWicketKeeper ? 'EXOTIC' : '',
                entry.tacticalTag || '',
              ]
                .filter(Boolean)
                .join(', ');
              return `#${entry.battingOrder} ${p.name} [${motorRoleShort(p.role)}, Brand: ${s.battingStyle ?? ''}, Cat: ${s.bowlingStyle ?? ''}${p.isOverseas ? ' - GLOBAL IMPORT' : ' - INDIA'}] (${badges || 'Fleet Vehicle'}) | Specs: Year ${s.matches ?? 2024}, HP ${s.runs ?? 0}, Top Speed ${s.batAvg ?? 0} km/h, 0-100 ${s.strikeRate ?? 0}s, Engine ${s.wickets ?? 0} cc, Torque ${s.economy ?? 0} Nm, Rating ${s.rating ?? 80}`;
            }

            const badges = [
              entry.isCaptain ? 'CAPTAIN' : '',
              entry.isViceCaptain ? 'VICE-CAPTAIN' : '',
              entry.isWicketKeeper ? 'WK' : '',
              entry.tacticalTag || '',
            ]
              .filter(Boolean)
              .join(', ');
            return `#${entry.battingOrder} ${p.name} [${p.role}, ${p.country}${p.isOverseas ? ' - OS' : ''}] (${badges || 'Standard'}) | Stats: Mat ${s.matches ?? 0}, Runs ${s.runs ?? 0}, Avg ${s.batAvg ?? 0}, SR ${s.strikeRate ?? 0}, Wkts ${s.wickets ?? 0}, Econ ${s.economy ?? 0}, Rating ${s.rating ?? 78}`;
          })
          .filter(Boolean);

        const purseCr = (Number(team.purseRemainingLakhs ?? 0) / 100).toFixed(2);
        return isMovies
          ? `STUDIO ${team.teamCode} (Owner: ${team.displayName}${team.isBot ? ' [BOT]' : ''}, Purse Left: ₹${purseCr} Cr, Total Films: ${team.squadCount}):\n${detailedXI.join('\n')}`
          : isMotors
            ? `GARAGE ${team.teamCode} (Owner: ${team.displayName}${team.isBot ? ' [BOT]' : ''}, Purse Left: ₹${purseCr} Cr, Total Fleet: ${team.squadCount}):\n${detailedXI.join('\n')}`
            : `FRANCHISE ${team.teamCode} (Owner: ${team.displayName}${team.isBot ? ' [BOT]' : ''}, Purse Left: ₹${purseCr} Cr, Total Squad: ${team.squadCount}):\n${detailedXI.join('\n')}`;
      });

      const prompt = isMovies
        ? [
            `Evaluate and rank all ${activeTeams.length} Studios based strictly on their confirmed Best 11 Movie Lineup, worldwide box office gross (₹ Cr), IMDb & critics scores, Marvel/International vs Pan-Indian film diversity, slot ordering (showstopper opener to climax thriller), Headliner/Co-Feature/Critics-Pick assignments, and genre tags.`,
            `Max International/Marvel Movies allowed in Best 11 for this room: ${room.playingXiMaxOs}.`,
            `Score mapping for the JSON fields: battingScore = Box Office Draw (0-100), bowlingScore = Critics & IMDb Prestige (0-100), balanceScore = Genre & Pan-India/Marvel Balance (0-100), leadershipScore = Headliner & Star Power Synergy (0-100), mvpPlayer = Blockbuster Pick film title.`,
            `Ensure every studio in the input list appears exactly once in the rankings sorted from rank 1 (best) to rank ${activeTeams.length}.`,
            teamDossiers.join('\n\n'),
          ].join('\n\n')
        : isMotors
          ? [
              `Evaluate and rank all ${activeTeams.length} Garages based strictly on their confirmed 11-Vehicle Master Fleet, horsepower, acceleration (0-100 km/h), top speed, track day vs off-road vs weekend superbike balance, Crown Jewel & Track Star synergy, and collector value.`,
              `Max Global Exotics allowed in 11-Vehicle Fleet for this room: ${room.playingXiMaxOs}.`,
              `Score mapping for the JSON fields: battingScore = Horsepower & Top Speed Firepower (0-100), bowlingScore = Track Handling & 0-100 Acceleration (0-100), balanceScore = Garage Versatility (Supercar + Superbike + Off-Road balance) (0-100), leadershipScore = Crown Jewel Status & Collector Prestige (0-100), mvpPlayer = Flagship Crown Jewel vehicle title.`,
              `Ensure every garage in the input list appears exactly once in the rankings sorted from rank 1 (best) to rank ${activeTeams.length}.`,
              teamDossiers.join('\n\n'),
            ].join('\n\n')
          : [
              `Evaluate and rank all ${activeTeams.length} IPL franchises based strictly on their confirmed Playing XI, player career stats, batting order logic, bowling options, wicketkeeping, captaincy/vice-captaincy, tactical tags, and squad balance.`,
              `Max Overseas Rule in Playing XI for this room: ${room.playingXiMaxOs}.`,
              `Ensure every franchise in the input list appears exactly once in the rankings sorted from rank 1 (best) to rank ${activeTeams.length}.`,
              teamDossiers.join('\n\n'),
            ].join('\n\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction: isMovies
            ? 'You are an authoritative Film Critics & Global Box Office Syndicate Panel judging Best 11 Movie Lineups built from a live studio auction. Score fairly, reward genuine theatrical blockbuster firepower, IMDb/critics prestige, Pan-Indian + Marvel diversity, strong Headliner/Co-Feature/Critics-Pick selections, and penalize one-dimensional slates or missing Headliner anchors. Output exact JSON matching the schema.'
            : isMotors
              ? 'You are an authoritative Global Automotive & Motorsport Concours Panel judging 11-Vehicle Master Garages built from a live motors auction. Score fairly, reward balanced supercar/superbike/off-road versatility, extreme hypercar horsepower, iconic Indian street beasts, and strong Crown Jewel selections. Output exact JSON matching the schema.'
              : 'You are an authoritative IPL Cricket Analytics Panel judging Playing XIs built from a live auction. Score fairly, reward genuine T20 tactical balance (powerplay aggression, middle-overs spin, death bowling, finishing depth, authentic batting order), and penalize missing wicketkeepers or fewer than 5 credible bowling options.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              tournamentHeadline: { type: Type.STRING },
              overallAnalysis: { type: Type.STRING },
              rankings: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    rank: { type: Type.INTEGER },
                    teamCode: { type: Type.STRING },
                    ownerName: { type: Type.STRING },
                    overallScore: { type: Type.NUMBER },
                    battingScore: { type: Type.NUMBER },
                    bowlingScore: { type: Type.NUMBER },
                    balanceScore: { type: Type.NUMBER },
                    leadershipScore: { type: Type.NUMBER },
                    mvpPlayer: { type: Type.STRING },
                    verdictTitle: { type: Type.STRING },
                    verdictSummary: { type: Type.STRING },
                    strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
                    weaknesses: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                },
              },
            },
          },
        },
      });

      const rawJson = (response.text ?? '{}')
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '');
      const evaluation = JSON.parse(rawJson);
      if (!evaluation || !Array.isArray(evaluation.rankings) || evaluation.rankings.length === 0) {
        throw new Error('AI returned an incomplete evaluation. Please retry.');
      }

      await fsCommitWrites(cfg, [
        {
          update: {
            name: docFullName(cfg, `rooms/${roomId}`),
            fields: {
              aiEvaluation: toFsValue(evaluation),
              status: { stringValue: 'completed' },
            },
          },
          updateMask: { fieldPaths: ['aiEvaluation', 'status', 'updatedAt'] },
          updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
        },
      ]);

      res.json({ evaluation });
    } catch (err) {
      try {
        await fsCommitWrites(cfg, [
          {
            update: {
              name: docFullName(cfg, `rooms/${roomId}`),
              fields: { status: { stringValue: 'xi_selection' } },
            },
            updateMask: { fieldPaths: ['status', 'updatedAt'] },
            updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
          },
        ]);
      } catch {
        // ignore rollback error
      }
      const msg = err instanceof Error ? err.message : 'AI team evaluation failed';
      res.status(msg.includes('403') || msg.includes('PERMISSION_DENIED') ? 403 : 500).json({ error: msg });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`IPL Auction Arena listening on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
