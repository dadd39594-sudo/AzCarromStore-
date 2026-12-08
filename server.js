// AZ Carrom Store v17.0 — Zero-Dependency Render Server & Secure Gemini Vision API Proxy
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
    'You are an expert Carrom Pool Game Profile Vision Analyzer for the AZ Carrom Arena tournament matchmaking system.',
    '',
    'TASK:',
    'Analyze the uploaded image and extract exact player profile statistics from a Carrom Pool (Miniclip) in-game profile screenshot.',
    '',
    'STRICT RULES:',
    '1. First, verify whether the image is a genuine Carrom Pool in-game profile screenshot. If it is unrelated (e.g., selfie, meme, payment receipt, chat screenshot, blurry/unreadable image), set "isCarromProfile" to false and explain briefly in "rejectionReason".',
    '2. Extract the exact in-game Player Name and unique Carrom Pool Game UID (usually formatted like "Name_123456" or alphanumeric ID shown under/near the avatar). Preserve exact spelling, underscores, and digits.',
    '3. Identify the player Rank / League tier (e.g., Bronze, Silver, Gold, Platinum, Diamond, Master, Grandmaster, Legend, or league badge title visible on the profile). Map it to a numeric "rankTierScore" from 1 (lowest/unranked) to 10 (highest).',
    '4. Extract numeric "level", "totalWinningsRaw" (exact text like "48.2M", "500K", "1.2B"), and convert it accurately into an integer in "totalWinningsNumeric" (e.g., "48M" -> 48000000, "500K" -> 500000, "1.2B" -> 1200000000).',
    '5. Extract "gamesPlayed", "gamesWon", and "winPercentage" (number 0-100) if visible; otherwise set them to null.',
    '6. NEVER hallucinate or guess missing fields. Use null for any unreadable or missing value.',
    '7. Output ONLY valid raw JSON with no markdown code fences, no comments, and no extra text.',
    '',
    'REQUIRED JSON OUTPUT SCHEMA:',
    '{',
    '  "isCarromProfile": true,',
    '  "rejectionReason": null,',
    '  "playerName": "string or null",',
    '  "gameUid": "string or null",',
    '  "rankName": "string or null",',
    '  "rankTierScore": 1,',
    '  "level": 0,',
    '  "totalWinningsRaw": "string or null",',
    '  "totalWinningsNumeric": 0,',
    '  "gamesPlayed": 0,',
    '  "gamesWon": 0,',
    '  "winPercentage": 0,',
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
        .replace(/^```(?:json)?/i, '')
        .replace(/```$/i, '')
        .trim();
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start === -1 || end === -1 || end <= start) {
        throw new Error('AI did not return JSON');
    }
    return JSON.parse(cleaned.slice(start, end + 1));
}

async function callGeminiVision(apiKey, mimeType, base64Data) {
    const isVertexExpressKey = String(apiKey).startsWith('AQ.');
    const endpoints = isVertexExpressKey
        ? [
            'https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-2.5-flash:generateContent?key=' + encodeURIComponent(apiKey),
            'https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-2.0-flash:generateContent?key=' + encodeURIComponent(apiKey),
            'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=' + encodeURIComponent(apiKey)
        ]
        : [
            'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=' + encodeURIComponent(apiKey),
            'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=' + encodeURIComponent(apiKey),
            'https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-2.5-flash:generateContent?key=' + encodeURIComponent(apiKey)
        ];

    const bodyPayload = {
        contents: [
            {
                role: 'user',
                parts: [
                    { text: CARROM_VISION_PROMPT + '\n\nAnalyze this uploaded screenshot and return strict JSON only.' },
                    { inlineData: { mimeType: mimeType || 'image/jpeg', data: base64Data } }
                ]
            }
        ],
        generationConfig: {
            temperature: 0.1,
            maxOutputTokens: 512,
            responseMimeType: 'application/json'
        }
    };

    let lastErr = 'All Gemini endpoints failed';
    for (const url of endpoints) {
        try {
            const resp = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(bodyPayload)
            });
            const data = await resp.json().catch(() => ({}));
            if (!resp.ok) {
                lastErr = (data && data.error && data.error.message) ? data.error.message : ('HTTP ' + resp.status);
                continue;
            }
            const parts = data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts;
            const rawText = Array.isArray(parts) ? parts.map(p => p.text || '').join('\n') : '';
            if (!rawText) {
                lastErr = 'Empty AI response';
                continue;
            }
            const parsed = extractJsonObject(rawText);
            const winningsNum = Number(parsed.totalWinningsNumeric) > 0
                ? Math.round(Number(parsed.totalWinningsNumeric))
                : parseWinningString(parsed.totalWinningsRaw);

            return {
                isCarromProfile: Boolean(parsed.isCarromProfile),
                rejectionReason: parsed.rejectionReason || null,
                playerName: parsed.playerName ? String(parsed.playerName).trim() : null,
                gameUid: parsed.gameUid ? String(parsed.gameUid).trim() : null,
                rankName: parsed.rankName ? String(parsed.rankName).trim() : null,
                rankTierScore: inferRankScore(parsed.rankName, parsed.rankTierScore),
                level: Math.max(0, Math.round(Number(parsed.level) || 0)),
                totalWinningsRaw: parsed.totalWinningsRaw ? String(parsed.totalWinningsRaw).trim() : null,
                totalWinningsNumeric: winningsNum,
                gamesPlayed: parsed.gamesPlayed != null ? (Math.round(Number(parsed.gamesPlayed)) || 0) : null,
                gamesWon: parsed.gamesWon != null ? (Math.round(Number(parsed.gamesWon)) || 0) : null,
                winPercentage: parsed.winPercentage != null ? (Math.round(Number(parsed.winPercentage)) || 0) : null,
                confidenceScore: Number(parsed.confidenceScore) || 0.9
            };
        } catch (err) {
            lastErr = err && err.message ? err.message : String(err);
        }
    }
    throw new Error(lastErr);
}

function serveStaticFile(req, res, pathname) {
    let relPath = pathname === '/' ? '/index.html' : pathname;
    try { relPath = decodeURIComponent(relPath); } catch (e) {}
    const safeRel = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '').replace(/^[/\\]+/, '');

    // Block sensitive server/config files from public HTTP access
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
    const pathname = urlObj.pathname;

    if (req.method === 'OPTIONS') {
        setCorsHeaders(res);
        res.writeHead(204);
        res.end();
        return;
    }

    if (pathname === '/api/health') {
        sendJson(res, 200, {
            ok: true,
            version: '17.0',
            aiConfigured: Boolean((process.env.GEMINI_API_KEY || '').trim())
        });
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
    console.log('AZ Carrom Store v17.0 running on port ' + PORT + ' | AI Key: ' + (process.env.GEMINI_API_KEY ? 'CONFIGURED' : 'MISSING'));
});
