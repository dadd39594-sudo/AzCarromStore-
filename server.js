// AZ Carrom Store v1.2.2 — Active Gemini 3.5/3.8/4 Vision Scanner (No Deprecated 2.5 Models)
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT) || 3000;
const ROOT_DIR = __dirname;
const MAX_BODY_BYTES = 6 * 1024 * 1024;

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

const CARROM_VISION_PROMPT =
    'Check if this image is a Miniclip Carrom Pool in-game profile screenshot. ' +
    'If NOT, return {"isCarromProfile":false,"rejectionReason":"Invalid Carrom Pool profile screenshot"}. ' +
    'If YES, extract exact visible values and return ONLY raw JSON: ' +
    '{"isCarromProfile":true,"rejectionReason":null,"playerName":string|null,"gameUid":string|null,"rankName":string|null,"rankTierScore":1-10,"level":number,"totalWinningsRaw":string|null,"totalWinningsNumeric":number}.';

// Active models ONLY (gemini-2.5-* retired for new users)
const MODEL_PRIORITY = [
    'gemini-3.5-flash-lite',
    'gemini-3.8-flash',
    'gemini-4-hydrogen'
];

let lastHealthyModel = MODEL_PRIORITY[0];
const modelCooldownUntil = new Map();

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
    if (/godlike|legend|grand|immortal|champion/.test(r)) return 10;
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
        throw new Error('Invalid JSON from AI');
    }
    return JSON.parse(cleaned.slice(start, end + 1));
}

async function callSingleModel(apiKey, model, parts, expectJson, timeoutMs) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);

    try {
        const genCfg = {
            temperature: 0,
            maxOutputTokens: expectJson ? 1024 : 32
        };
        if (expectJson) genCfg.responseMimeType = 'application/json';

        const resp = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': apiKey
            },
            body: JSON.stringify({
                contents: [{ role: 'user', parts }],
                generationConfig: genCfg
            }),
            signal: ctrl.signal
        });

        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) {
            const rawMsg = (data && data.error && data.error.message) ? data.error.message : ('HTTP ' + resp.status);
            const err = new Error(model + ' (' + resp.status + '): ' + rawMsg);
            err.httpStatus = resp.status;
            throw err;
        }

        const outParts = data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts;
        const rawText = Array.isArray(outParts)
            ? outParts.filter(p => !p.thought).map(p => p.text || '').join('\n').trim()
            : '';
        if (!rawText) {
            const err = new Error(model + ': Empty response');
            err.httpStatus = 502;
            throw err;
        }

        if (expectJson) {
            const parsed = extractJsonObject(rawText);
            return { provider: 'aistudio', model, text: rawText, parsed };
        }
        return { provider: 'aistudio', model, text: rawText, parsed: null };
    } finally {
        clearTimeout(timer);
    }
}

async function runSmartGemini(apiKey, parts, expectJson = true) {
    const now = Date.now();
    const ordered = [lastHealthyModel, ...MODEL_PRIORITY.filter(m => m !== lastHealthyModel)];
    const activeList = ordered.filter(m => (modelCooldownUntil.get(m) || 0) <= now);
    const tryList = activeList.length > 0 ? activeList : ordered;

    const errors = [];
    let quotaCount = 0;

    for (const model of tryList) {
        try {
            const res = await callSingleModel(apiKey, model, parts, expectJson, 25000);
            lastHealthyModel = model;
            modelCooldownUntil.delete(model);
            return res;
        } catch (err) {
            const status = Number(err && err.httpStatus) || 0;
            const msg = (err && err.message) ? err.message : String(err);
            errors.push(msg);

            if (status === 404 || /no longer available|not found/i.test(msg)) {
                modelCooldownUntil.set(model, Date.now() + 60 * 60 * 1000);
            } else if (status === 429 || /quota|resource_exhausted|rate/i.test(msg)) {
                quotaCount++;
                modelCooldownUntil.set(model, Date.now() + 60 * 1000);
            } else if (status === 503 || /high demand|unavailable|overloaded/i.test(msg)) {
                modelCooldownUntil.set(model, Date.now() + 25 * 1000);
            } else if (status === 401 || status === 403) {
                const authErr = new Error('API Key rejected (' + status + '). Check GEMINI_API_KEY in Render.');
                authErr.allErrors = errors;
                throw authErr;
            }
        }
    }

    const summary = quotaCount > 0
        ? 'Gemini Free Quota Limit (429). Wait 1 min and retry.'
        : (errors[0] || 'AI scan failed. Please retry.');
    const finalErr = new Error(summary);
    finalErr.allErrors = errors;
    throw finalErr;
}

async function callGeminiVision(apiKey, mimeType, base64Data) {
    const parts = [
        { text: CARROM_VISION_PROMPT },
        { inlineData: { mimeType: mimeType || 'image/jpeg', data: base64Data } }
    ];
    const res = await runSmartGemini(apiKey, parts, true);
    const parsed = res.parsed;

    const winningsNum = Number(parsed.totalWinningsNumeric) > 0
        ? Math.round(Number(parsed.totalWinningsNumeric))
        : parseWinningString(parsed.totalWinningsRaw);

    const gameUid = parsed.gameUid ? String(parsed.gameUid).trim() : null;
    const playerName = parsed.playerName ? String(parsed.playerName).trim() : null;
    const rankName = parsed.rankName ? String(parsed.rankName).trim() : null;
    const level = Math.max(0, Math.round(Number(parsed.level) || 0));

    let isCarrom = Boolean(parsed.isCarromProfile);
    let rejectMsg = parsed.rejectionReason ? String(parsed.rejectionReason).trim() : null;

    if (isCarrom && !gameUid && level === 0 && winningsNum === 0) {
        isCarrom = false;
        rejectMsg = 'Could not read Carrom Pool UID or stats. Upload a clear profile screenshot.';
    }

    return {
        isCarromProfile: isCarrom,
        rejectionReason: isCarrom ? null : (rejectMsg || 'Invalid Carrom Pool profile screenshot.'),
        playerName,
        gameUid,
        rankName,
        rankTierScore: inferRankScore(rankName, parsed.rankTierScore),
        level,
        totalWinningsRaw: parsed.totalWinningsRaw ? String(parsed.totalWinningsRaw).trim() : null,
        totalWinningsNumeric: winningsNum,
        gamesPlayed: null,
        gamesWon: null,
        winPercentage: null,
        confidenceScore: 0.95,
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
            version: '1.2.2',
            aiConfigured: Boolean(key),
            keyPrefix: key ? key.slice(0, 4) : '',
            activeModel: lastHealthyModel
        });
        return;
    }

    if (pathname === '/api/models') {
        const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
        if (!apiKey) {
            sendJson(res, 503, { ok: false, error: 'GEMINI_API_KEY missing' });
            return;
        }
        try {
            const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models', {
                headers: { 'x-goog-api-key': apiKey },
                signal: AbortSignal.timeout(12000)
            });
            const d = await r.json().catch(() => ({}));
            const names = Array.isArray(d.models)
                ? d.models.filter(m => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent')).map(m => m.name)
                : [];
            sendJson(res, r.ok ? 200 : 502, { ok: r.ok, count: names.length, models: names.slice(0, 20) });
        } catch (err) {
            sendJson(res, 502, { ok: false, error: err.message });
        }
        return;
    }

    if (pathname === '/api/test-ai') {
        const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
        if (!apiKey) {
            sendJson(res, 503, { ok: false, error: 'GEMINI_API_KEY missing' });
            return;
        }
        const t0 = Date.now();
        try {
            const ping = await runSmartGemini(apiKey, [{ text: 'Reply ONLY: READY' }], false);
            sendJson(res, 200, { ok: true, model: ping.model, ms: Date.now() - t0, reply: ping.text.slice(0, 20) });
        } catch (err) {
            sendJson(res, 502, { ok: false, ms: Date.now() - t0, error: err.message, details: (err.allErrors || []).slice(0, 5) });
        }
        return;
    }

    if (pathname === '/api/scan-profile' && req.method === 'POST') {
        const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
        if (!apiKey) {
            sendJson(res, 503, { ok: false, error: 'GEMINI_API_KEY missing in Render' });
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
            sendJson(res, 502, {
                ok: false,
                error: err && err.message ? err.message : 'AI scan failed',
                details: (err && Array.isArray(err.allErrors)) ? err.allErrors.slice(0, 3) : []
            });
        }
        return;
    }

    serveStaticFile(req, res, pathname);
});

server.listen(PORT, '0.0.0.0', () => {
    console.log('AZ Carrom Store v1.2.2 running on port ' + PORT + ' | AI Key: ' + (process.env.GEMINI_API_KEY ? 'CONFIGURED' : 'MISSING'));
});
