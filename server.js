// AZ Carrom Store v17.2 — Zero-Dependency Render Server & Strict Gemini Vision API Proxy
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT) || 3000;
const ROOT_DIR = __dirname;
const MAX_BODY_BYTES = 6 * 1024 * 1024; // 6 MB safety cap

const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.mjs': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.apk': 'application/vnd.android.package-archive',
    '.txt': 'text/plain; charset=utf-8',
    '.xml': 'application/xml; charset=utf-8'
};

const CARROM_VISION_PROMPT = [
    'You are a STRICT Carrom Pool (Miniclip) Game Profile Vision Verifier for AZ Carrom Arena.',
    '',
    'CRITICAL VERIFICATION STEP:',
    'First determine if this image is a REAL, UNEDITED in-game Player Profile screenshot from the mobile game "Carrom Pool: Disc Game" by Miniclip.',
    'A valid Carrom Pool profile screenshot MUST clearly show the Carrom Pool profile screen layout with player avatar, in-game name/Unique ID (e.g. Name_123456), and Carrom Pool statistics (such as Games Played, Games Won, Win Percentage, Total Winnings, Current Win Streak, Best Win Streak, Level, or League/Rank badge).',
    'REJECT IMMEDIATELY (set "isCarromProfile": false) for ANY other image: spreadsheets, schedules, tables, price lists, posters, selfies, memes, payment receipts, WhatsApp/Telegram chats, lobby/store screens without player stats, other games (Ludo, Free Fire, PUBG, 8 Ball Pool), or blurry unreadable screenshots.',
    '',
    'EXTRACTION RULES (only if isCarromProfile is true):',
    '1. Extract exact "playerName" and exact "gameUid" (preserve exact spelling, underscores, and digits like "Rakesh_198923" or "Debasish_25879").',
    '2. Extract "rankName" (League/Rank visible, e.g. Bronze, Silver, Gold, Platinum, Diamond, Master, Grandmaster, Legend, Amateur, Pro, etc.) and map "rankTierScore" from 1 (lowest) to 10 (highest).',
    '3. Extract numeric "level", exact "totalWinningsRaw" (e.g. "48.2M", "500K", "1.2B"), and integer "totalWinningsNumeric" ("48M" -> 48000000, "500K" -> 500000, "1.2B" -> 1200000000).',
    '4. Extract "gamesPlayed", "gamesWon", and "winPercentage" (0-100) if visible, else null.',
    '5. NEVER invent or guess values. Output ONLY valid raw JSON with no markdown fences.',
    '',
    'JSON SCHEMA:',
    '{',
    '  "isCarromProfile": false,',
    '  "rejectionReason": "Explain clearly why if not a Carrom Pool profile, else null",',
    '  "playerName": null,',
    '  "gameUid": null,',
    '  "rankName": null,',
    '  "rankTierScore": 1,',
    '  "level": 0,',
    '  "totalWinningsRaw": null,',
    '  "totalWinningsNumeric": 0,',
    '  "gamesPlayed": null,',
    '  "gamesWon": null,',
    '  "winPercentage": null,',
    '  "confidenceScore": 0.95',
    '}'
].join('\n');

function setCorsHeaders(res) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function sendJson(res, statusCode, payload) {
    setCorsHeaders(res);
    res.writeHead(statusCode, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store'
    });
    res.end(JSON.stringify(payload));
}

function readJsonBody(req) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        let total = 0;
        req.on('data', (chunk) => {
            total += chunk.length;
            if (total > MAX_BODY_BYTES) {
                reject(new Error('Image payload too large'));
                req.destroy();
                return;
            }
            chunks.push(chunk);
        });
        req.on('end', () => {
            try {
                const raw = Buffer.concat(chunks).toString('utf8');
                resolve(raw ? JSON.parse(raw) : {});
            } catch (e) {
                reject(new Error('Invalid JSON body'));
            }
        });
        req.on('error', reject);
    });
}

function parseWinningString(raw) {
    if (typeof raw === 'number' && Number.isFinite(raw)) return Math.max(0, Math.round(raw));
    const s = String(raw || '').trim().toUpperCase().replace(/,/g, '');
    const m = s.match(/(\d+(?:\.\d+)?)\s*([KMBT])?/);
    if (!m) return 0;
    const base = parseFloat(m[1]) || 0;
    const mult = m[2] === 'T' ? 1e12 : m[2] === 'B' ? 1e9 : m[2] === 'M' ? 1e6 : m[2] === 'K' ? 1e3 : 1;
    return Math.round(base * mult);
}

function inferRankScore(rankName, aiScore) {
    const num = Number(aiScore);
    if (Number.isFinite(num) && num >= 1 && num <= 10) return Math.round(num);
    const r = String(rankName || '').toLowerCase();
    if (/legend|grand|immortal|champion/.test(r)) return 10;
    if (/master/.test(r)) return 8;
    if (/diamond/.test(r)) return 7;
    if (/platinum/.test(r)) return 6;
    if (/gold/.test(r)) return 5;
    if (/silver/.test(r)) return 3;
    if (/bronze/.test(r)) return 2;
    return 1;
}

function extractJsonObject(text) {
    const cleaned = String(text || '')
        .replace(/```(?:json)?/gi, '')
        .replace(/```/g, '')
        .trim();
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start === -1 || end === -1 || end <= start) {
        throw new Error('AI response did not contain valid JSON');
    }
    return JSON.parse(cleaned.slice(start, end + 1));
}

function getCandidateEndpoints(apiKey) {
    const isVertexExpressKey = String(apiKey).startsWith('AQ.');
    const k = encodeURIComponent(apiKey);
    const vertexList = [
        { provider: 'vertex', model: 'gemini-2.5-flash', is25: true, url: 'https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-2.5-flash:generateContent?key=' + k },
        { provider: 'vertex', model: 'gemini-2.5-flash-lite', is25: true, url: 'https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-2.5-flash-lite:generateContent?key=' + k },
        { provider: 'vertex', model: 'gemini-2.0-flash-001', is25: false, url: 'https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-2.0-flash-001:generateContent?key=' + k },
        { provider: 'vertex', model: 'gemini-2.0-flash', is25: false, url: 'https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-2.0-flash:generateContent?key=' + k }
    ];
    const devList = [
        { provider: 'aistudio', model: 'gemini-2.5-flash', is25: true, url: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=' + k },
        { provider: 'aistudio', model: 'gemini-2.5-flash-lite', is25: true, url: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent?key=' + k },
        { provider: 'aistudio', model: 'gemini-2.0-flash', is25: false, url: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=' + k }
    ];
    return isVertexExpressKey ? [...vertexList, ...devList] : [...devList, ...vertexList];
}

async function runGeminiRequest(apiKey, parts, expectJson = true) {
    const candidates = getCandidateEndpoints(apiKey);
    const errors = [];

    for (const c of candidates) {
        const genCfg = {
            temperature: 0.1,
            maxOutputTokens: 2048
        };
        if (expectJson) genCfg.responseMimeType = 'application/json';
        if (c.is25) genCfg.thinkingConfig = { thinkingBudget: 0 };

        const bodyPayload = {
            contents: [{ role: 'user', parts }],
            generationConfig: genCfg
        };

        try {
            const resp = await fetch(c.url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(bodyPayload),
                signal: AbortSignal.timeout(22000)
            });
            const data = await resp.json().catch(() => ({}));
            if (!resp.ok) {
                const msg = (data && data.error && data.error.message) ? data.error.message : ('HTTP ' + resp.status);
                errors.push(c.provider + '/' + c.model + ': ' + msg);
                continue;
            }
            const outParts = data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts;
            const rawText = Array.isArray(outParts)
                ? outParts.filter(p => !p.thought).map(p => p.text || '').join('\n').trim()
                : '';
            if (!rawText) {
                errors.push(c.provider + '/' + c.model + ': Empty response');
                continue;
            }
            return { provider: c.provider, model: c.model, text: rawText };
        } catch (err) {
            errors.push(c.provider + '/' + c.model + ': ' + (err && err.message ? err.message : String(err)));
        }
    }
    throw new Error(errors[0] || 'All Gemini endpoints failed');
}

async function callGeminiVision(apiKey, mimeType, base64Data) {
    const parts = [
        { text: CARROM_VISION_PROMPT + '\n\nInspect the attached image strictly and return ONLY raw JSON.' },
        { inlineData: { mimeType: mimeType || 'image/jpeg', data: base64Data } }
    ];
    const res = await runGeminiRequest(apiKey, parts, true);
    const parsed = extractJsonObject(res.text);

    const winningsNum = Number(parsed.totalWinningsNumeric) > 0
        ? Math.round(Number(parsed.totalWinningsNumeric))
        : parseWinningString(parsed.totalWinningsRaw);

    const gameUid = parsed.gameUid ? String(parsed.gameUid).trim() : null;
    const playerName = parsed.playerName ? String(parsed.playerName).trim() : null;
    const rankName = parsed.rankName ? String(parsed.rankName).trim() : null;
    const level = Math.max(0, Math.round(Number(parsed.level) || 0));
    const gamesPlayed = parsed.gamesPlayed != null ? (Math.round(Number(parsed.gamesPlayed)) || 0) : null;
    const gamesWon = parsed.gamesWon != null ? (Math.round(Number(parsed.gamesWon)) || 0) : null;
    const winPercentage = parsed.winPercentage != null ? (Math.round(Number(parsed.winPercentage)) || 0) : null;

    let isCarrom = Boolean(parsed.isCarromProfile);
    let rejectMsg = parsed.rejectionReason ? String(parsed.rejectionReason).trim() : null;

    // Hard server-side sanity guard against false positives
    const hasAnyCarromStat = Boolean(gameUid || level > 0 || winningsNum > 0 || (gamesPlayed !== null && gamesPlayed > 0) || (gamesWon !== null && gamesWon > 0));
    if (isCarrom && !hasAnyCarromStat) {
        isCarrom = false;
        rejectMsg = 'Could not detect Carrom Pool Profile UID or Game Stats in this screenshot. Please upload your in-game Carrom Pool Profile screen.';
    }

    return {
        isCarromProfile: isCarrom,
        rejectionReason: isCarrom ? null : (rejectMsg || 'This is not a valid Carrom Pool in-game Profile screenshot.'),
        playerName,
        gameUid,
        rankName,
        rankTierScore: inferRankScore(rankName, parsed.rankTierScore),
        level,
        totalWinningsRaw: parsed.totalWinningsRaw ? String(parsed.totalWinningsRaw).trim() : null,
        totalWinningsNumeric: winningsNum,
        gamesPlayed,
        gamesWon,
        winPercentage,
        confidenceScore: Number(parsed.confidenceScore) || 0.9,
        modelUsed: res.provider + '/' + res.model
    };
}

function serveStaticFile(req, res, pathname) {
    let relPath = pathname === '/' ? '/index.html' : pathname;
    try { relPath = decodeURIComponent(relPath); } catch (e) {}
    const safeRel = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '').replace(/^[/\\]+/, '');

    if (
        safeRel === 'server.js' ||
        safeRel.startsWith('.git') ||
        safeRel.startsWith('android-keys') ||
        safeRel.startsWith('android-build') ||
        safeRel.endsWith('.keystore') ||
        safeRel.endsWith('.env')
    ) {
        res.writeHead(403, { 'Content-Type': 'text/plain' });
        res.end('Forbidden');
        return;
    }

    const fullPath = path.join(ROOT_DIR, safeRel);
    if (!fullPath.startsWith(ROOT_DIR)) {
        res.writeHead(403, { 'Content-Type': 'text/plain' });
        res.end('Forbidden');
        return;
    }

    fs.stat(fullPath, (err, stat) => {
        if (err || !stat.isFile()) {
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('Not Found');
            return;
        }
        const ext = path.extname(fullPath).toLowerCase();
        const mime = MIME_TYPES[ext] || 'application/octet-stream';
        const isDynamicAsset = ['.html', '.css', '.js', '.json'].includes(ext);
        const headers = {
            'Content-Type': mime,
            'Content-Length': stat.size,
            'Cache-Control': isDynamicAsset ? 'no-store, no-cache, must-revalidate' : 'public, max-age=86400'
        };
        if (ext === '.apk') {
            headers['Content-Disposition'] = 'attachment; filename="AZ-Carrom-Store.apk"';
        }
        res.writeHead(200, headers);
        if (req.method === 'HEAD') {
            res.end();
            return;
        }
        fs.createReadStream(fullPath).pipe(res);
    });
}

const server = http.createServer(async (req, res) => {
    const urlObj = new URL(req.url || '/', 'http://localhost');
    const pathname = urlObj.pathname.replace(/\/+$/, '') || '/';

    if (req.method === 'OPTIONS') {
        setCorsHeaders(res);
        res.writeHead(204);
        res.end();
        return;
    }

    if (pathname === '/api/health') {
        const key = String(process.env.GEMINI_API_KEY || '').trim();
        sendJson(res, 200, {
            ok: true,
            version: '17.2',
            aiConfigured: Boolean(key),
            keyPrefix: key ? key.slice(0, 4) : ''
        });
        return;
    }

    if (pathname === '/api/test-ai') {
        const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
        if (!apiKey) {
            sendJson(res, 503, { ok: false, error: 'GEMINI_API_KEY missing in Render Environment Variables' });
            return;
        }
        try {
            const ping = await runGeminiRequest(apiKey, [{ text: 'Reply with ONLY the word READY' }], false);
            sendJson(res, 200, { ok: true, provider: ping.provider, model: ping.model, reply: ping.text.slice(0, 40) });
        } catch (err) {
            sendJson(res, 502, { ok: false, error: err && err.message ? err.message : 'AI key test failed' });
        }
        return;
    }

    if (pathname === '/api/scan-profile' && req.method === 'POST') {
        const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
        if (!apiKey) {
            sendJson(res, 503, { ok: false, error: 'GEMINI_API_KEY is not configured in Render Environment Variables.' });
            return;
        }
        try {
            const body = await readJsonBody(req);
            const rawDataUrl = String(body.imageDataUrl || '').trim();
            const match = rawDataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
            if (!match) {
                sendJson(res, 400, { ok: false, error: 'Invalid screenshot format.' });
                return;
            }
            const profile = await callGeminiVision(apiKey, match[1], match[2]);
            sendJson(res, 200, { ok: true, profile });
        } catch (err) {
            sendJson(res, 502, { ok: false, error: err && err.message ? err.message : 'AI scan failed' });
        }
        return;
    }

    serveStaticFile(req, res, pathname);
});

server.listen(PORT, '0.0.0.0', () => {
    console.log('AZ Carrom Store v17.2 running on port ' + PORT + ' | AI Key: ' + (process.env.GEMINI_API_KEY ? 'CONFIGURED' : 'MISSING'));
});
