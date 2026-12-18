// AZ Carrom Store v1.3 — Instant-Hit Resilient Gemini Vision Scanner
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
    'If YES, extract ONLY these visible stats accurately and return raw JSON: ' +
    '{"isCarromProfile":true,"rejectionReason":null,"playerName":string|null,"gameUid":string|null,' +
    '"rankName":string|null,"rankTierScore":1-10,"level":number,"totalWinningsRaw":string|null,"totalWinningsNumeric":number,' +
    '"gamesWon":number|null,"gamesPlayed":number|null,"winPercentage":number|null,' +
    '"currentWinStreak":number|null,"bestWinStreak":number|null,' +
    '"worldRankRecord":string|null,"countryRankRecord":string|null}. ' +
    'IMPORTANT: For countryRankRecord, look closely at the small medal/badge icon next to "Country Rank Record:" at the bottom and read the exact rank number printed inside or beside it (e.g. "1", "2", "3", "#15") as "#2" etc., or null if not shown. Do NOT include club or daily streak.';

const FALLBACK_SEED_MODELS = ['gemini-3.5-flash-lite'];
let cachedDiscoveredModels = [];
let discoveredAt = 0;
let discoveryInFlight = null;
let lastHealthyModel = 'gemini-3.5-flash-lite';
const deadModelsUntil = new Map();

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

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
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

function scoreVisionModel(id) {
    const s = id.toLowerCase();
    const verMatch = s.match(/gemini-(\d+(?:\.\d+)?)/);
    const ver = verMatch ? parseFloat(verMatch[1]) : 0;
    let score = ver * 25;
    if (s.includes('flash-lite')) score += 300;
    else if (s.includes('flash')) score += 220;
    else if (s.includes('pro')) score += 60;
    else score += 100;
    if (s.includes('gemini-2.5')) score -= 250;
    if (s.includes('preview') || s.includes('exp')) score -= 12;
    if (s === 'gemini-3.5-flash-lite') score += 50;
    return score;
}

async function getLiveGeminiModels(apiKey, forceRefresh = false) {
    const now = Date.now();
    if (!forceRefresh && cachedDiscoveredModels.length > 0 && (now - discoveredAt) < 20 * 60 * 1000) {
        return cachedDiscoveredModels;
    }
    if (discoveryInFlight && !forceRefresh) return discoveryInFlight;

    discoveryInFlight = (async () => {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 5000);
        try {
            const resp = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=100', {
                headers: { 'x-goog-api-key': apiKey },
                signal: ctrl.signal
            });
            const data = await resp.json().catch(() => ({}));
            if (resp.ok && Array.isArray(data.models)) {
                const banned = /embedding|aqa|imagen|veo|tts|audio|live|robotics|computer-use|deep-research|learnlm|gemma|bison|gecko|image-generation|gemini-1\./i;
                const list = data.models
                    .filter(m => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
                    .map(m => String(m.name || '').replace(/^models\//, '').trim())
                    .filter(id => id.startsWith('gemini-') && !banned.test(id));
                const unique = Array.from(new Set([...list, ...FALLBACK_SEED_MODELS]));
                unique.sort((a, b) => scoreVisionModel(b) - scoreVisionModel(a));
                cachedDiscoveredModels = unique;
                discoveredAt = Date.now();
                return cachedDiscoveredModels;
            }
        } catch (e) {} finally {
            clearTimeout(timer);
            discoveryInFlight = null;
        }
        return cachedDiscoveredModels.length > 0 ? cachedDiscoveredModels : FALLBACK_SEED_MODELS;
    })();
    return discoveryInFlight;
}

async function callSingleModel(apiKey, model, parts, expectJson, timeoutMs) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);

    try {
        const genCfg = {
            temperature: 0,
            maxOutputTokens: expectJson ? 768 : 32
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
    } catch (err) {
        if (err && err.name === 'AbortError') {
            const tErr = new Error(model + ' timed out (' + Math.round(timeoutMs / 1000) + 's)');
            tErr.httpStatus = 504;
            throw tErr;
        }
        throw err;
    } finally {
        clearTimeout(timer);
    }
}

async function runFastDirectGemini(apiKey, parts, expectJson = true) {
    const errors = [];
    let had503 = false;
    let had429 = false;
    let retryCandidate = null;
    const tried = new Set();

    // STEP 1: Zero-delay direct hit on lastHealthyModel (no waiting for /models discovery!)
    const primary = lastHealthyModel || 'gemini-3.5-flash-lite';
    if ((deadModelsUntil.get(primary) || 0) <= Date.now()) {
        tried.add(primary);
        try {
            const fastRes = await callSingleModel(apiKey, primary, parts, expectJson, 12000);
            lastHealthyModel = primary;
            return fastRes;
        } catch (err) {
            const status = Number(err && err.httpStatus) || 0;
            const msg = (err && err.message) ? err.message : String(err);
            errors.push(msg);
            if (status === 401 || status === 403) {
                const authErr = new Error('API Key rejected (' + status + '). Check GEMINI_API_KEY in Render.');
                authErr.allErrors = errors;
                throw authErr;
            }
            if (status === 404 || (status === 400 && /no longer available|not found|not supported/i.test(msg))) {
                deadModelsUntil.set(primary, Date.now() + 6 * 60 * 60 * 1000);
            } else if (status === 503 || /high demand|unavailable|overloaded/i.test(msg)) {
                had503 = true;
                retryCandidate = primary;
            } else if (status === 429 || /quota|resource_exhausted|rate/i.test(msg)) {
                had429 = true;
            }
        }
    }

    // STEP 2: Fallback ONLY if primary failed — use discovered active models
    const discovered = await getLiveGeminiModels(apiKey);
    const now = Date.now();
    const backups = discovered
        .filter(m => !tried.has(m) && (deadModelsUntil.get(m) || 0) <= now)
        .slice(0, 3);

    for (const model of backups) {
        tried.add(model);
        try {
            const res = await callSingleModel(apiKey, model, parts, expectJson, 12000);
            lastHealthyModel = model;
            return res;
        } catch (err) {
            const status = Number(err && err.httpStatus) || 0;
            const msg = (err && err.message) ? err.message : String(err);
            errors.push(msg);
            if (status === 404 || (status === 400 && /no longer available|not found|not supported/i.test(msg))) {
                deadModelsUntil.set(model, Date.now() + 6 * 60 * 60 * 1000);
            } else if (status === 401 || status === 403) {
                const authErr = new Error('API Key rejected (' + status + '). Check GEMINI_API_KEY in Render.');
                authErr.allErrors = errors;
                throw authErr;
            } else if (status === 503 || /high demand|unavailable|overloaded/i.test(msg)) {
                had503 = true;
                if (!retryCandidate) retryCandidate = model;
            } else if (status === 429 || /quota|resource_exhausted|rate/i.test(msg)) {
                had429 = true;
            }
        }
    }

    // STEP 3: Fast automatic server-side retry for brief 503 spikes
    if (had503 && retryCandidate) {
        await sleep(900);
        try {
            const retryRes = await callSingleModel(apiKey, retryCandidate, parts, expectJson, 12000);
            lastHealthyModel = retryCandidate;
            return retryRes;
        } catch (retryErr) {
            errors.push('retry/' + (retryErr && retryErr.message ? retryErr.message : String(retryErr)));
        }
    }

    const summary = had503
        ? 'Google AI temporary spike (503). Tap Retry.'
        : had429
            ? 'Gemini Free Quota Limit (429). Wait 1 min and retry.'
            : (errors[0] || 'AI scan failed. Please tap Retry.');
    const finalErr = new Error(summary);
    finalErr.allErrors = errors;
    throw finalErr;
}

async function callGeminiVision(apiKey, mimeType, base64Data) {
    let parts = [
        { text: CARROM_VISION_PROMPT },
        { inlineData: { mimeType: mimeType || 'image/jpeg', data: base64Data } }
    ];
    let res;
    try {
        res = await runFastDirectGemini(apiKey, parts, true);
    } finally {
        // Keep AI stateless & wipe image buffer from server RAM immediately
        parts = null;
        base64Data = null;
    }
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

    const optInt = (v) => {
        if (v === null || v === undefined || v === '') return null;
        const n = Number(String(v).replace(/[^0-9.-]/g, ''));
        return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
    };
    const optStr = (v) => {
        if (v === null || v === undefined) return null;
        const s = String(v).trim();
        return s && s.toLowerCase() !== 'null' ? s : null;
    };
    const normRankRec = (v) => {
        const s = optStr(v);
        if (!s) return null;
        const m = s.match(/(\d+)/);
        if (m) return '#' + m[1];
        return s;
    };

    const gamesWon = optInt(parsed.gamesWon);
    const gamesPlayed = optInt(parsed.gamesPlayed);
    let winPct = optInt(parsed.winPercentage);
    if (winPct === null && gamesWon !== null && gamesPlayed && gamesPlayed > 0) {
        winPct = Math.min(100, Math.round((gamesWon / gamesPlayed) * 100));
    }

    return {
        isCarromProfile: isCarrom,
        rejectionReason: isCarrom ? null : (rejectMsg || 'Invalid Carrom Pool profile screenshot.'),
        playerName,
        gameUid,
        rankName,
        rankTierScore: inferRankScore(rankName, parsed.rankTierScore),
        level,
        totalWinningsRaw: optStr(parsed.totalWinningsRaw),
        totalWinningsNumeric: winningsNum,
        gamesWon,
        gamesPlayed,
        winPercentage: winPct,
        currentWinStreak: optInt(parsed.currentWinStreak),
        bestWinStreak: optInt(parsed.bestWinStreak),
        worldRankRecord: normRankRec(parsed.worldRankRecord),
        countryRankRecord: normRankRec(parsed.countryRankRecord),
        confidenceScore: 0.95,
        modelUsed: res.provider + '/' + res.model
    };
}

function serveStaticFile(req, res, pathname) {
    let relPath = pathname === '/' ? '/index.html' : pathname;
    try { relPath = decodeURIComponent(relPath); } catch (e) {}
    const safeRel = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '').replace(/^[/\\]+/, '');

    // AZ_V220: never serve source, build or private files
    const azRel = safeRel.replace(/\\/g, '/');
    const azLow = azRel.toLowerCase();
    const azPublic = ['play-app/privacy.html', 'play-app/terms.html', 'play-app/delete-account.html'];
    const azPrivate = ['scripts', 'play-app', 'android-play-build', 'android-build', 'android-keys', 'node_modules'].includes(azLow.split('/')[0]) ||
        azLow.split('/').some(s => s.startsWith('.') && s !== '.well-known') ||
        ['server.js', 'package.json', 'package-lock.json', 'firestore.rules'].includes(azLow);
    if (azPrivate && !azPublic.includes(azRel)) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
    }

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

// AZ_V220: in-memory rate limit for the AI scan
const azHits = new Map();
let azDay = { key: '', count: 0 };
function azAllowScan(req) {
    const now = Date.now();
    const today = new Date().toISOString().slice(0, 10);
    if (azDay.key !== today) azDay = { key: today, count: 0 };
    const xff = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    const ip = String(req.headers['cf-connecting-ip'] || xff || req.socket.remoteAddress || '?');
    const recent = (azHits.get(ip) || []).filter(t => now - t < 600000);
    if (recent.length >= 8 || azDay.count >= Number(process.env.SCAN_DAILY_LIMIT || 500)) return false;
    recent.push(now);
    if (azHits.size > 5000) azHits.clear();
    azHits.set(ip, recent);
    azDay.count++;
    return true;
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
        if (key && cachedDiscoveredModels.length === 0) {
            getLiveGeminiModels(key).catch(() => {});
        }
        sendJson(res, 200, {
            ok: true,
            version: '1.9.1',
            aiConfigured: Boolean(key),
            activeModel: lastHealthyModel,
            discoveredCount: cachedDiscoveredModels.length
        });
        return;
    }

    if ((pathname === '/api/models' || pathname === '/api/test-ai') && process.env.AZ_DIAGNOSTICS !== '1') {
        sendJson(res, 404, { ok: false, error: 'Not found' });
        return;
    }

    if (pathname === '/api/models') {
        const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
        if (!apiKey) {
            sendJson(res, 503, { ok: false, error: 'GEMINI_API_KEY missing' });
            return;
        }
        const models = await getLiveGeminiModels(apiKey, true);
        sendJson(res, 200, { ok: true, count: models.length, rankedModels: models.slice(0, 12) });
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
            const ping = await runFastDirectGemini(apiKey, [{ text: 'Reply ONLY: READY' }], false);
            sendJson(res, 200, { ok: true, model: ping.model, ms: Date.now() - t0, reply: ping.text.slice(0, 20) });
        } catch (err) {
            sendJson(res, 502, { ok: false, ms: Date.now() - t0, error: err.message, details: (err.allErrors || []).slice(0, 5) });
        }
        return;
    }

    if (pathname === '/api/scan-profile' && req.method === 'POST') {
        if (!azAllowScan(req)) {
            sendJson(res, 429, { ok: false, error: 'Too many scans. Please wait a few minutes and try again.' });
            return;
        }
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
                details: (err && Array.isArray(err.allErrors)) ? err.allErrors.slice(0, 4) : []
            });
        }
        return;
    }

    serveStaticFile(req, res, pathname);
});

server.listen(PORT, '0.0.0.0', () => {
    const key = String(process.env.GEMINI_API_KEY || '').trim();
    if (key) getLiveGeminiModels(key).catch(() => {});
    console.log('AZ Carrom Store v1.9.1 running on port ' + PORT + ' | AI Key: ' + (key ? 'CONFIGURED' : 'MISSING'));
});
