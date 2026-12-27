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
    'If YES, read every single line and badge with extreme character-by-character precision and return raw JSON only: ' +
    '{"isCarromProfile":true,"rejectionReason":null,' +
    '"playerName":string|null,' +
    '"gameUid":string|null,' +
    '"countryName":string|null,' +
    '"rankName":string|null,' +
    '"rankTierScore":1-10,' +
    '"level":number,' +
    '"totalWinningsRaw":string|null,' +
    '"totalWinningsNumeric":number,' +
    '"gamesWon":number|null,' +
    '"gamesPlayed":number|null,' +
    '"winPercentage":number|null,' +
    '"currentWinStreak":number|null,' +
    '"bestWinStreak":number|null,' +
    '"worldRankRecord":string|null,' +
    '"countryRankRecord":string|null}. ' +
    'CRITICAL OCR RULES: ' +
    '1) For gameUid ("ID: ..."), read EVERY character and digit one-by-one including underscores (e.g., "Rakesh_198923" MUST keep all 6 digits—NEVER drop or merge digits like 19923 or 19892!). ' +
    '2) For level, read the number printed inside the star badge on the right of the XP bar (e.g., 144). ' +
    '3) For gamesWon and gamesPlayed, parse "Games Won: X out of Y" as gamesWon=X, gamesPlayed=Y. ' +
    '4) For worldRankRecord, read the exact value after "World Rank Record:" (e.g., "#1549"). ' +
    '5) For countryRankRecord, ZOOM mentally into the tiny medal/badge icon directly beside "Country Rank Record:" at the bottom—Gold=1, Silver=2, Bronze=3—and read the exact digit printed inside or beside that medal (e.g., "#2", "#1", "#3", "#15", or "Top 10"). Return null ONLY if the row is absent or shows "-". ' +
    '6) For countryName, read the country from the flag icon next to the player name if clearly recognizable (e.g., "India"), otherwise null. ' +
    '7) Do NOT confuse "Daily Streak" or club name with win streak or rank.';

const FALLBACK_SEED_MODELS = ['gemini-3.5-flash-lite'];
let cachedDiscoveredModels = [];
let discoveredAt = 0;
let discoveryInFlight = null;
let lastHealthyModel = 'gemini-3.5-flash-lite';
const deadModelsUntil = new Map();

const AZ_ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'dadd39594@gmail.com').trim().toLowerCase();
const AZ_ALLOWED_ORIGINS = new Set(
    [
        'https://azcarromstore.onrender.com',
        'https://az-carrom-store.firebaseapp.com',
        'https://az-carrom-store.web.app',
        ...String(process.env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean)
    ]
);
if (process.env.NODE_ENV !== 'production') {
    AZ_ALLOWED_ORIGINS.add('http://localhost:3000');
    AZ_ALLOWED_ORIGINS.add('http://127.0.0.1:3000');
}

function setSecurityHeaders(res) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-XSS-Protection', '0');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    res.setHeader('Permissions-Policy', 'camera=(), geolocation=()');
}

function setCorsHeaders(req, res) {
    setSecurityHeaders(res);
    const origin = String((req && req.headers && req.headers.origin) || '').trim();
    if (origin && AZ_ALLOWED_ORIGINS.has(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Max-Age', '600');
}

function sendJson(res, statusCode, payload, req) {
    setCorsHeaders(req, res);
    res.writeHead(statusCode, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store'
    });
    res.end(JSON.stringify(payload));
}

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function readJsonBody(req, maxBytes = MAX_BODY_BYTES) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        let total = 0;
        req.on('data', (chunk) => {
            total += chunk.length;
            if (total > maxBytes) {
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

    const optInt = (v) => {
        if (v === null || v === undefined || v === '') return null;
        const s = String(v).trim();
        if (!s || /^(-+|n\/a|none|null|—)$/i.test(s)) return null;
        const n = Number(s.replace(/[^0-9.-]/g, ''));
        return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
    };
    const optStr = (v) => {
        if (v === null || v === undefined) return null;
        const s = String(v).trim();
        if (!s || /^(-+|n\/a|none|null|—)$/i.test(s)) return null;
        return s;
    };
    const normGameUid = (v) => {
        const s = optStr(v);
        if (!s) return null;
        return s.replace(/^id\s*[:#-]?\s*/i, '').replace(/\s+/g, '').slice(0, 30) || null;
    };
    const normRankRec = (v) => {
        const s = optStr(v);
        if (!s) return null;
        const topMatch = s.match(/top\s*#?\s*(\d[\d,]*)/i);
        if (topMatch) return 'Top ' + topMatch[1].replace(/,/g, '');
        const numMatch = s.match(/#?\s*(\d[\d,]*)\s*(?:st|nd|rd|th)?/i);
        if (numMatch) {
            const clean = numMatch[1].replace(/,/g, '');
            const n = Number(clean);
            if (Number.isFinite(n) && n > 0 && n <= 10000000) return '#' + clean;
            return null;
        }
        return s.slice(0, 40);
    };

    const winningsNum = Number(parsed.totalWinningsNumeric) > 0
        ? Math.round(Number(parsed.totalWinningsNumeric))
        : parseWinningString(parsed.totalWinningsRaw);

    const gameUid = normGameUid(parsed.gameUid || parsed.carromUid || parsed.scannedUid);
    const playerName = optStr(parsed.playerName);
    const rankName = optStr(parsed.rankName);
    const countryName = optStr(parsed.countryName);
    const level = Math.max(0, Math.min(1000, Math.round(Number(parsed.level) || 0)));

    let isCarrom = Boolean(parsed.isCarromProfile);
    let rejectMsg = parsed.rejectionReason ? String(parsed.rejectionReason).trim() : null;

    if (isCarrom && !gameUid && level === 0 && winningsNum === 0) {
        isCarrom = false;
        rejectMsg = 'Could not read Carrom Pool UID or stats. Upload a clear profile screenshot.';
    }

    const gamesWon = optInt(parsed.gamesWon);
    const gamesPlayed = optInt(parsed.gamesPlayed);
    let winPct = optInt(parsed.winPercentage);
    if (winPct === null && gamesWon !== null && gamesPlayed && gamesPlayed > 0) {
        winPct = Math.min(100, Math.round((gamesWon / gamesPlayed) * 100));
    }
    if (winPct !== null) winPct = Math.min(100, Math.max(0, winPct));

    const worldRankRecord = normRankRec(parsed.worldRankRecord ?? parsed.worldRecord ?? parsed.worldRank);
    const countryRankRecord = normRankRec(parsed.countryRankRecord ?? parsed.countryRecord ?? parsed.countryRank);

    return {
        isCarromProfile: isCarrom,
        rejectionReason: isCarrom ? null : (rejectMsg || 'Invalid Carrom Pool profile screenshot.'),
        playerName,
        gameUid,
        countryName: countryName ? countryName.slice(0, 40) : null,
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
        worldRankRecord,
        countryRankRecord,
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
    const azPrivate = ['scripts', 'play-app', 'android-play-build', 'android-build', 'android-keys', 'node_modules', 'release-out'].includes(azLow.split('/')[0]) ||
        azLow.split('/').some(s => s.startsWith('.') && s !== '.well-known') ||
        ['server.js', 'package.json', 'package-lock.json', 'firestore.rules', 'database.rules.json', 'firebase.json', '.firebaserc'].includes(azLow) ||
        azLow.endsWith('.map') || azLow.endsWith('.keystore') || azLow.endsWith('.jks') || azLow.endsWith('.env');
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
        safeRel.endsWith('.jks') ||
        safeRel.endsWith('.env')
    ) {
        res.writeHead(403, { 'Content-Type': 'text/plain' });
        res.end('Forbidden');
        return;
    }

    const fullPath = path.resolve(ROOT_DIR, safeRel);
    const rootWithSep = path.resolve(ROOT_DIR) + path.sep;
    if (fullPath !== path.resolve(ROOT_DIR) && !fullPath.startsWith(rootWithSep)) {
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
        setSecurityHeaders(res);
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

function azClientIp(req) {
    const xff = String((req.headers && req.headers['x-forwarded-for']) || '').split(',').map((s) => s.trim()).filter(Boolean);
    return String(xff[0] || (req.socket && req.socket.remoteAddress) || 'unknown').slice(0, 80);
}

function azPruneRateMap(map, windowMs, now) {
    if (map.size <= 3000) return;
    for (const [k, arr] of map.entries()) {
        const keep = arr.filter((t) => now - t < windowMs);
        if (keep.length === 0) map.delete(k);
        else map.set(k, keep);
    }
    if (map.size > 8000) {
        let drop = map.size - 5000;
        for (const k of map.keys()) {
            map.delete(k);
            if (--drop <= 0) break;
        }
    }
}

function azIpAllowed(ip, action, limit, windowMs) {
    const key = action + ':ip:' + ip;
    const now = Date.now();
    const recent = (azHits.get(key) || []).filter((t) => now - t < windowMs);
    if (recent.length >= limit) return false;
    recent.push(now);
    azHits.set(key, recent);
    azPruneRateMap(azHits, windowMs, now);
    return true;
}

function azIsSafePublicHttpsUrl(rawUrl) {
    try {
        const u = new URL(String(rawUrl || '').trim());
        if (u.protocol !== 'https:') return false;
        const h = u.hostname.toLowerCase();
        if (!h || h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal')) return false;
        if (h === '0.0.0.0' || h === '::1' || h.startsWith('[')) return false;
        if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h)) {
            const p = h.split('.').map(Number);
            if (p.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;
            if (p[0] === 10 || p[0] === 127 || p[0] === 0) return false;
            if (p[0] === 169 && p[1] === 254) return false;
            if (p[0] === 172 && p[1] >= 16 && p[1] <= 31) return false;
            if (p[0] === 192 && p[1] === 168) return false;
            if (p[0] === 100 && p[1] >= 64 && p[1] <= 127) return false;
        }
        return true;
    } catch (e) {
        return false;
    }
}

// AZ_V220: in-memory rate limit for the AI scan
const azHits = new Map();
let azDay = { key: '', count: 0 };
function azAllowScan(req) {
    const now = Date.now();
    const today = new Date().toISOString().slice(0, 10);
    if (azDay.key !== today) azDay = { key: today, count: 0 };
    if (azDay.count >= Number(process.env.SCAN_DAILY_LIMIT || 500)) return false;
    if (!azIpAllowed(azClientIp(req), 'scan', 8, 600000)) return false;
    azDay.count++;
    return true;
}

// ===== AZ_V221: secure Play-app API (zero extra npm packages) =====
const azCrypto = require('crypto');
const AZ_PLAY_PACKAGE = (process.env.PLAY_PACKAGE_NAME || 'com.azcarromstore.app').trim();
const AZ_VIP_SUB_ID = (process.env.PLAY_VIP_SUB_ID || 'az_arena_vip_weekly').trim();
const AZ_URL = {
    token: process.env.AZ_TOKEN_URL || '',
    firestore: process.env.AZ_FIRESTORE_BASE || 'https://firestore.googleapis.com/v1',
    certs: process.env.AZ_CERTS_URL || 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
    idtk: process.env.AZ_IDTK_BASE || 'https://identitytoolkit.googleapis.com/v1',
    play: process.env.AZ_PLAY_BASE || 'https://androidpublisher.googleapis.com/androidpublisher/v3'
};

function getBracketCapacityForPlayers(maxPlayers) {
    const n = Number(maxPlayers) || 8;
    if (n <= 4) return 4;
    if (n <= 8) return 8;
    if (n <= 16) return 16;
    if (n <= 32) return 32;
    return 64;
}

function buildEmptyBracketRounds(maxPlayers, existingPlayers = []) {
    const size = getBracketCapacityForPlayers(maxPlayers);
    const totalRounds = Math.round(Math.log2(size));
    const r1MatchCount = size / 2;
    const list = Array.isArray(existingPlayers) ? existingPlayers.filter(Boolean) : [];
    const rounds = [];

    for (let r = 0; r < totalRounds; r++) {
        const matchCount = size / Math.pow(2, r + 1);
        const matches = [];
        for (let m = 0; m < matchCount; m++) {
            matches.push({ id: 'r' + r + '_m' + m, p1: null, p2: null, winnerUid: '', antiCheat: {} });
        }
        rounds.push({ matches });
    }

    if (list.length > 0 && rounds.length > 0) {
        const r0 = rounds[0].matches;
        const byeCount = Math.max(0, size - list.length);
        // Smart spread Auto-BYE seeding when players < power-of-2 bracket (e.g. 48 players -> 16 Auto-BYEs in 64-tree)
        if (byeCount > 0 && list.length >= 2 && (Number(maxPlayers) === 48 || list.length >= Number(maxPlayers))) {
            const byPower = [...list].sort((a, b) => (typeof computePlayerPowerScore === 'function' ? computePlayerPowerScore(b) - computePlayerPowerScore(a) : 0));
            const byeSeeds = byPower.slice(0, Math.min(byeCount, r1MatchCount));
            const byeUidSet = new Set(byeSeeds.map(p => p.uid));
            const activePool = list.filter(p => !byeUidSet.has(p.uid));

            // Evenly distribute BYE indices across Round 1 matches
            const byeIdxSet = new Set();
            for (let k = 0; k < byeSeeds.length; k++) {
                const pos = Math.min(r1MatchCount - 1, Math.floor((k * r1MatchCount) / byeSeeds.length));
                let slot = pos;
                while (byeIdxSet.has(slot) && slot < r1MatchCount - 1) slot++;
                byeIdxSet.add(slot);
            }

            let bPtr = 0;
            let aPtr = 0;
            for (let m = 0; m < r1MatchCount; m++) {
                if (byeIdxSet.has(m) && bPtr < byeSeeds.length) {
                    const seed = byeSeeds[bPtr++];
                    r0[m].p1 = seed;
                    r0[m].p2 = null;
                    r0[m].isBye = true;
                } else {
                    if (aPtr < activePool.length) r0[m].p1 = activePool[aPtr++];
                    if (aPtr < activePool.length) r0[m].p2 = activePool[aPtr++];
                }
            }
        } else {
            for (let m = 0; m < r1MatchCount; m++) {
                r0[m].p1 = list[m * 2] || null;
                r0[m].p2 = list[m * 2 + 1] || null;
            }
        }
    }
    return rounds;
}

function seatPlayerIntoRounds(roundsInput, maxPlayers, playerObj) {
    const rounds = (Array.isArray(roundsInput) && roundsInput.length > 0)
        ? JSON.parse(JSON.stringify(roundsInput))
        : buildEmptyBracketRounds(maxPlayers, []);
    const r0 = rounds[0].matches;
    // Avoid duplicates
    for (const m of r0) {
        if ((m.p1 && m.p1.uid === playerObj.uid) || (m.p2 && m.p2.uid === playerObj.uid)) return rounds;
    }
    for (const m of r0) {
        if (!m.p1) { m.p1 = { ...playerObj, promotedAt: Date.now() }; return rounds; }
        if (!m.p2) { m.p2 = { ...playerObj, promotedAt: Date.now() }; return rounds; }
    }
    return rounds;
}

function computePlayerPowerScore(p) {
    const ai = (p && p.aiProfile) || {};
    const rankScore = Math.max(1, Math.min(10, Number(ai.rankTierScore) || 1));
    const level = Math.max(0, Number(ai.level) || 0);
    const winnings = Math.max(0, Number(ai.totalWinningsNumeric) || 0);
    const normRank = (rankScore / 10) * 50;
    const normLevel = (Math.min(level, 150) / 150) * 25;
    const normWin = (Math.min(Math.log10(Math.max(1, winnings)), 11) / 11) * 25;
    return normRank + normLevel + normWin;
}

function buildSkillMatchedRound1Order(playersList) {
    const groups = new Map();
    const fallbackPool = [];

    playersList.forEach(p => {
        const ai = p && p.aiProfile;
        const rName = ai && ai.rankName ? String(ai.rankName).trim().toLowerCase() : '';
        if (rName && rName !== 'unranked') {
            if (!groups.has(rName)) groups.set(rName, []);
            groups.get(rName).push(p);
        } else {
            fallbackPool.push(p);
        }
    });

    const ordered = [];
    let sameRankPairs = 0;
    let skillMatchedPairs = 0;

    groups.forEach((arr) => {
        arr.sort((a, b) => computePlayerPowerScore(b) - computePlayerPowerScore(a));
        while (arr.length >= 2) {
            ordered.push(arr.shift(), arr.shift());
            sameRankPairs++;
        }
        if (arr.length === 1) {
            fallbackPool.push(arr[0]);
        }
    });

    fallbackPool.sort((a, b) => computePlayerPowerScore(b) - computePlayerPowerScore(a));
    while (fallbackPool.length >= 2) {
        ordered.push(fallbackPool.shift(), fallbackPool.shift());
        skillMatchedPairs++;
    }
    if (fallbackPool.length === 1) {
        ordered.push(fallbackPool[0]);
    }

    return { ordered, sameRankPairs, skillMatchedPairs };
}

function buildUpdatedTournamentWithPlayer(tourney, playerObj, nextPendingReqs = null) {
    const players = Array.isArray(tourney.players) ? [...tourney.players] : [];
    const maxP = Number(tourney.maxPlayers) || 8;
    if (!players.some(p => p.uid === playerObj.uid)) {
        players.push(playerObj);
    }

    const updates = { players };
    if (Array.isArray(nextPendingReqs)) {
        updates.pendingRequests = nextPendingReqs;
    }

    if (players.length >= maxP) {
        const { ordered } = buildSkillMatchedRound1Order(players);
        const rounds = buildEmptyBracketRounds(maxP, ordered);
        if (rounds.length > 1) {
            rounds[0].matches.forEach((m, idx) => {
                if (m.p1 && !m.p2) {
                    m.isBye = true;
                    m.winnerUid = m.p1.uid;
                    const nextM = rounds[1].matches[Math.floor(idx / 2)];
                    if (idx % 2 === 0) nextM.p1 = { ...m.p1, promotedAt: Date.now() };
                    else nextM.p2 = { ...m.p1, promotedAt: Date.now() };
                }
            });
        }
        updates.rounds = rounds;
        updates.status = 'live';
        updates.startedAt = Date.now();
        updates.matchmakingMode = 'ai_auto_v2_0';
        return { updates, wentLive: true };
    }

    updates.rounds = seatPlayerIntoRounds(tourney.rounds, maxP, playerObj);
    updates.status = 'open';
    return { updates, wentLive: false };
}


class AzHttpError extends Error {
    constructor(status, message) { super(message); this.status = status; }
}

let azSaCache = null;
function azServiceAccount() {
    if (azSaCache) return azSaCache;
    const raw = String(process.env.FIREBASE_SERVICE_ACCOUNT || '').trim();
    if (!raw) throw new AzHttpError(503, 'Server is not configured yet.');
    let sa = null;
    try { sa = JSON.parse(raw); } catch (e) {
        try { sa = JSON.parse(Buffer.from(raw, 'base64').toString('utf8')); } catch (e2) { sa = null; }
    }
    if (!sa || !sa.client_email || !sa.private_key) throw new AzHttpError(503, 'Server is not configured correctly.');
    sa.private_key = String(sa.private_key).replace(/\\n/g, '\n');
    azSaCache = sa;
    return sa;
}
function azProjectId() { return azServiceAccount().project_id || 'az-carrom-store'; }
function azB64u(buf) { return Buffer.from(buf).toString('base64').replace(/=+$/g, '').replace(/\+/g, '-').replace(/\//g, '_'); }

const azTokenCache = new Map();
async function azGoogleToken(scope) {
    const hit = azTokenCache.get(scope);
    if (hit && hit.exp > Date.now() + 120000) return hit.token;
    const sa = azServiceAccount();
    const now = Math.floor(Date.now() / 1000);
    const uri = AZ_URL.token || sa.token_uri || 'https://oauth2.googleapis.com/token';
    const head = azB64u(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const claim = azB64u(JSON.stringify({ iss: sa.client_email, scope, aud: uri, iat: now, exp: now + 3600 }));
    const sig = azB64u(azCrypto.createSign('RSA-SHA256').update(head + '.' + claim).sign(sa.private_key));
    const resp = await fetch(uri, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'grant_type=' + encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer') + '&assertion=' + head + '.' + claim + '.' + sig
    });
    const j = await resp.json().catch(() => ({}));
    if (!resp.ok || !j.access_token) throw new AzHttpError(503, 'Server could not sign in to Google.');
    azTokenCache.set(scope, { token: j.access_token, exp: Date.now() + (Number(j.expires_in) || 3000) * 1000 });
    return j.access_token;
}
const AZ_SCOPE_CLOUD = 'https://www.googleapis.com/auth/cloud-platform';
const AZ_SCOPE_PLAY = 'https://www.googleapis.com/auth/androidpublisher';

// ---- Firestore REST helpers ----
function azToFs(v) {
    if (v === null || v === undefined) return { nullValue: null };
    if (typeof v === 'boolean') return { booleanValue: v };
    if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
    if (typeof v === 'string') return { stringValue: v };
    if (Array.isArray(v)) return { arrayValue: { values: v.map(azToFs) } };
    if (typeof v === 'object') {
        if (v.__azTs) return { timestampValue: v.__azTs };
        if (v.__azRaw) return v.__azRaw;
        const fields = {};
        Object.keys(v).forEach((k) => { if (v[k] !== undefined) fields[k] = azToFs(v[k]); });
        return { mapValue: { fields } };
    }
    return { nullValue: null };
}
function azFromFs(f) {
    if (!f || typeof f !== 'object') return null;
    if ('nullValue' in f) return null;
    if ('booleanValue' in f) return f.booleanValue;
    if ('integerValue' in f) return Number(f.integerValue);
    if ('doubleValue' in f) return Number(f.doubleValue);
    if ('stringValue' in f) return f.stringValue;
    if ('arrayValue' in f) return ((f.arrayValue && f.arrayValue.values) || []).map(azFromFs);
    if ('mapValue' in f) {
        const out = {};
        const fields = (f.mapValue && f.mapValue.fields) || {};
        Object.keys(fields).forEach((k) => { out[k] = azFromFs(fields[k]); });
        return out;
    }
    if ('timestampValue' in f) return { __azTs: f.timestampValue };
    return { __azRaw: f };
}
function azFromDoc(doc) {
    const out = {};
    const fields = (doc && doc.fields) || {};
    Object.keys(fields).forEach((k) => { out[k] = azFromFs(fields[k]); });
    return { data: out, updateTime: doc && doc.updateTime, name: doc && doc.name };
}
function azSafeDocPath(p) {
    const segs = String(p || '').split('/').filter(Boolean);
    if (!segs.length) throw new AzHttpError(400, 'Invalid document path.');
    return segs.map((seg) => {
        if (seg === '.' || seg === '..' || !/^[A-Za-z0-9_.-]{1,128}$/.test(seg)) {
            throw new AzHttpError(400, 'Invalid document path.');
        }
        return encodeURIComponent(seg);
    }).join('/');
}
function azDocName(p) { return 'projects/' + encodeURIComponent(azProjectId()) + '/databases/(default)/documents/' + azSafeDocPath(p); }

async function azFsFetch(suffix, method, body, query) {
    const token = await azGoogleToken(AZ_SCOPE_CLOUD);
    const safePath = String(suffix || '').split('/').filter(Boolean).map((seg) => {
        if (seg === 'documents:runQuery') return 'documents:runQuery';
        if (seg === 'documents:commit') return 'documents:commit';
        if (seg === '(default)') return '(default)';
        if (seg === '.' || seg === '..' || !/^[A-Za-z0-9_.-]{1,128}$/.test(seg)) {
            throw new AzHttpError(400, 'Invalid database path.');
        }
        return encodeURIComponent(seg);
    }).join('/');
    const baseUrl = new URL(AZ_URL.firestore.replace(/\/+$/, '') + '/');
    const targetUrl = new URL(safePath, baseUrl);
    if (query && typeof query === 'object') {
        if (query.pageSize && /^\d{1,4}$/.test(String(query.pageSize))) {
            targetUrl.searchParams.set('pageSize', String(query.pageSize));
        }
        if (query.pageToken) {
            targetUrl.searchParams.set('pageToken', String(query.pageToken));
        }
    }
    if (targetUrl.origin !== baseUrl.origin || !targetUrl.pathname.startsWith(baseUrl.pathname + 'projects/')) {
        throw new AzHttpError(400, 'Blocked invalid database URL.');
    }
    const resp = await fetch(targetUrl.href, {
        method,
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined
    });
    const j = await resp.json().catch(() => ({}));
    return { status: resp.status, json: j };
}
async function azFsGet(p) {
    const r = await azFsFetch(azDocName(p), 'GET');
    if (r.status === 404) return null;
    if (r.status !== 200) throw new AzHttpError(502, 'Database read failed.');
    return azFromDoc(r.json);
}
async function azFsList(collectionPath) {
    const out = [];
    let pageToken = '';
    for (let i = 0; i < 20; i++) {
        const r = await azFsFetch(azDocName(collectionPath), 'GET', null, pageToken ? { pageSize: '200', pageToken } : { pageSize: '200' });
        if (r.status !== 200) throw new AzHttpError(502, 'Database list failed.');
        (r.json.documents || []).forEach((d) => {
            const x = azFromDoc(d);
            x.id = String(d.name || '').split('/').pop();
            out.push(x);
        });
        pageToken = r.json.nextPageToken || '';
        if (!pageToken) break;
    }
    return out;
}
async function azFsQueryEq(collectionId, field, value, limit) {
    const parent = 'projects/' + azProjectId() + '/databases/(default)/documents';
    const r = await azFsFetch(parent + ':runQuery', 'POST', {
        structuredQuery: {
            from: [{ collectionId }],
            where: { fieldFilter: { field: { fieldPath: field }, op: 'EQUAL', value: azToFs(value) } },
            limit: limit || 5
        }
    });
    if (r.status !== 200 || !Array.isArray(r.json)) throw new AzHttpError(502, 'Database query failed.');
    return r.json.filter((x) => x.document).map((x) => {
        const d = azFromDoc(x.document);
        d.id = String(x.document.name || '').split('/').pop();
        return d;
    });
}
function azBuildWrite(p, fieldsObj, precond) {
    const keys = Object.keys(fieldsObj).filter((k) => fieldsObj[k] !== undefined);
    const fields = {};
    keys.forEach((k) => { fields[k] = azToFs(fieldsObj[k]); });
    const w = { update: { name: azDocName(p), fields }, updateMask: { fieldPaths: keys } };
    if (precond) w.currentDocument = precond;
    return w;
}
async function azFsCommit(writes) {
    const parent = 'projects/' + azProjectId() + '/databases/(default)/documents';
    const r = await azFsFetch(parent + ':commit', 'POST', { writes });
    if (r.status === 200) return true;
    const st = r.json && r.json.error && r.json.error.status;
    if (r.status === 409 || st === 'ABORTED' || st === 'FAILED_PRECONDITION') return false;
    throw new AzHttpError(502, 'Database write failed.');
}
async function azFsDelete(p) {
    const r = await azFsFetch(azDocName(p), 'DELETE');
    if (r.status !== 200 && r.status !== 404) throw new AzHttpError(502, 'Database delete failed.');
}
// Read-modify-write with an updateTime precondition (same safety as a transaction)
async function azFsUpdateSafe(p, mutator) {
    for (let attempt = 0; attempt < 6; attempt++) {
        const cur = await azFsGet(p);
        const changes = await mutator(cur ? cur.data : null);
        if (!changes || !Object.keys(changes).length) return { changed: false };
        const ok = await azFsCommit([azBuildWrite(p, changes, cur ? { updateTime: cur.updateTime } : { exists: false })]);
        if (ok) return { changed: true, changes };
        await new Promise((r) => setTimeout(r, 120 * (attempt + 1)));
    }
    throw new AzHttpError(409, 'Busy. Please try again.');
}

// ---- Firebase ID token verification ----
let azCertCache = { certs: null, exp: 0 };
async function azGetCerts() {
    if (azCertCache.certs && azCertCache.exp > Date.now()) return azCertCache.certs;
    const resp = await fetch(AZ_URL.certs);
    if (!resp.ok) throw new AzHttpError(503, 'Could not load Google certificates.');
    const maxAge = Number(((resp.headers.get('cache-control') || '').match(/max-age=(\d+)/) || [])[1]) || 3600;
    const certs = await resp.json();
    azCertCache = { certs, exp: Date.now() + Math.min(maxAge, 21600) * 1000 };
    return certs;
}
async function azVerifyIdToken(tok) {
    const parts = String(tok || '').split('.');
    if (parts.length !== 3) throw new AzHttpError(401, 'Please sign in again.');
    let header, payload;
    try {
        header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
        payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    } catch (e) { throw new AzHttpError(401, 'Please sign in again.'); }
    if (header.alg !== 'RS256' || !header.kid) throw new AzHttpError(401, 'Please sign in again.');
    const certs = await azGetCerts();
    const cert = certs[header.kid];
    if (!cert) throw new AzHttpError(401, 'Please sign in again.');
    const okSig = azCrypto.createVerify('RSA-SHA256').update(parts[0] + '.' + parts[1]).verify(cert, Buffer.from(parts[2], 'base64url'));
    const pid = azProjectId();
    const now = Math.floor(Date.now() / 1000);
    if (!okSig || payload.aud !== pid || payload.iss !== 'https://securetoken.google.com/' + pid ||
        !payload.sub || typeof payload.sub !== 'string' || payload.sub.length > 128 ||
        !(payload.exp > now) || !(payload.iat <= now + 300)) {
        throw new AzHttpError(401, 'Please sign in again.');
    }
    return payload;
}

// ---- small rate limiter for signed-in actions ----
const azUserHits = new Map();
function azUserAllowed(uid, action, limit, windowMs) {
    const key = action + ':' + uid;
    const now = Date.now();
    const recent = (azUserHits.get(key) || []).filter((t) => now - t < windowMs);
    if (recent.length >= limit) return false;
    recent.push(now);
    azUserHits.set(key, recent);
    azPruneRateMap(azUserHits, windowMs, now);
    return true;
}

function azRequireBearerToken(req) {
    const auth = String((req.headers && req.headers.authorization) || '');
    const m = auth.match(/^Bearer\s+(\S+)$/i);
    if (!m) throw new AzHttpError(401, 'Please sign in first.');
    return m[1];
}

function azIsAdminClaims(claims) {
    return Boolean(
        claims &&
        claims.email_verified === true &&
        typeof claims.email === 'string' &&
        claims.email.toLowerCase() === AZ_ADMIN_EMAIL
    );
}

function azRequireAdminClaims(claims) {
    if (!azIsAdminClaims(claims)) throw new AzHttpError(403, 'Admin access required.');
}

async function azFsQueryGt(collectionId, field, value, limit) {
    const parent = 'projects/' + azProjectId() + '/databases/(default)/documents';
    const r = await azFsFetch(parent + ':runQuery', 'POST', {
        structuredQuery: {
            from: [{ collectionId }],
            where: { fieldFilter: { field: { fieldPath: field }, op: 'GREATER_THAN', value: azToFs(value) } },
            limit: limit || 500
        }
    });
    if (r.status !== 200 || !Array.isArray(r.json)) throw new AzHttpError(502, 'Database query failed.');
    return r.json.filter((x) => x.document).map((x) => {
        const d = azFromDoc(x.document);
        d.id = String(x.document.name || '').split('/').pop();
        return d;
    });
}

function azSanitizeSafeImg(v, maxUrl = 500, maxData = 16000) {
    const s = String(v == null ? '' : v).trim();
    if (!s) return '';
    if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(s)) {
        return s.length <= maxData ? s : '';
    }
    if (/^(https:\/\/|images\/)/i.test(s)) return s.slice(0, maxUrl);
    return '';
}

function azPublicUserProjection(id, data) {
    const d = data || {};
    return {
        id: String(id || d.uid || ''),
        uid: String(d.uid || id || ''),
        name: String(d.name || 'Player').slice(0, 60),
        username: String(d.username || '@player').slice(0, 40),
        carromUid: String(d.carromUid || '').slice(0, 30),
        photoURL: azSanitizeSafeImg(d.photoURL, 500, 16000),
        avatarId: String(d.avatarId || '').slice(0, 40),
        frameId: String(d.frameId || '').slice(0, 40),
        aiProfile: d.aiProfile && typeof d.aiProfile === 'object' ? azSanitizeAi(d.aiProfile) : null,
        wonCups: Array.isArray(d.wonCups) ? d.wonCups.slice(0, 50) : [],
        tourneyPoints: Number(d.tourneyPoints) || 0,
        tournamentWins: Number(d.tournamentWins) || 0,
        tournamentsPlayed: Number(d.tournamentsPlayed) || 0,
        firstTourneyAt: Number(d.firstTourneyAt) || 0,
        firstWinAt: Number(d.firstWinAt) || 0,
        createdAt: Number(d.createdAt) || 0
    };
}

let azLbCache = { data: null, exp: 0 };
let azTourneyCache = { data: null, exp: 0 };
const azPlayerCache = new Map();
function azInvalidatePublicUserCaches(uid) {
    azLbCache = { data: null, exp: 0 };
    if (uid) azPlayerCache.delete(uid);
}
function azInvalidateTourneyCache() {
    azTourneyCache = { data: null, exp: 0 };
}

function azSanitizePlayerEntry(p, includeDmLink) {
    if (!p || typeof p !== 'object') return null;
    const out = {
        uid: String(p.uid || ''),
        name: String(p.name || 'Player').slice(0, 60),
        username: String(p.username || '@player').slice(0, 40),
        carromUid: String(p.carromUid || '').slice(0, 32),
        logo: azSanitizeSafeImg(p.logo, 500, 16000),
        dmPlatform: p.dmPlatform === 'telegram' ? 'telegram' : 'whatsapp',
        aiProfile: p.aiProfile && typeof p.aiProfile === 'object' ? azSanitizeAi(p.aiProfile) : null,
        joinedAt: Number(p.joinedAt) || 0
    };
    const photo = azSanitizeSafeImg(p.photoURL, 500, 16000);
    if (photo) out.photoURL = photo;
    if (p.avatarId) out.avatarId = String(p.avatarId).slice(0, 40);
    if (p.frameId) out.frameId = String(p.frameId).slice(0, 40);
    if (p.promotedAt) out.promotedAt = Number(p.promotedAt) || 0;
    if (includeDmLink) {
        if (p.dmLink && /^https:\/\/(wa\.me|t\.me)\//i.test(String(p.dmLink))) {
            out.dmLink = String(p.dmLink).slice(0, 200);
        }
        if (p.dmContactRaw) out.dmContactRaw = azStr(p.dmContactRaw, 80);
    }
    return out;
}

function azSanitizeTournamentForViewer(id, raw, viewerUid, isAdmin) {
    const t = raw || {};
    if (isAdmin) return { id, ...t };
    const rawPlayers = Array.isArray(t.players) ? t.players : [];
    const isJoined = Boolean(viewerUid && rawPlayers.some((p) => p && p.uid === viewerUid));
    const players = rawPlayers.map((p) => {
        const isSelf = Boolean(viewerUid && p && p.uid === viewerUid);
        return azSanitizePlayerEntry(p, isSelf);
    }).filter(Boolean);
    const rawPending = Array.isArray(t.pendingRequests) ? t.pendingRequests : [];
    const pendingRequestsCount = rawPending.length;
    const pendingRequests = viewerUid
        ? rawPending
            .filter((r) => r && r.uid === viewerUid)
            .map((r) => ({
                reqId: String(r.reqId || ''),
                uid: String(r.uid || ''),
                name: String(r.name || 'Player').slice(0, 60),
                username: String(r.username || '@player').slice(0, 40),
                carromUid: String(r.carromUid || '').slice(0, 32),
                logo: azSanitizeSafeImg(r.logo, 500, 16000),
                dmPlatform: r.dmPlatform === 'telegram' ? 'telegram' : 'whatsapp',
                aiProfile: r.aiProfile && typeof r.aiProfile === 'object' ? azSanitizeAi(r.aiProfile) : null,
                feeDisplay: String(r.feeDisplay || 'Free').slice(0, 40),
                paidVerified: Boolean(r.paidVerified),
                createdAt: Number(r.createdAt) || 0
            }))
        : [];
    const rounds = (Array.isArray(t.rounds) ? t.rounds : []).map((rd) => ({
        matches: (Array.isArray(rd && rd.matches) ? rd.matches : []).map((m) => {
            const p1Uid = m && m.p1 && m.p1.uid;
            const p2Uid = m && m.p2 && m.p2.uid;
            const inMatch = Boolean(viewerUid && (viewerUid === p1Uid || viewerUid === p2Uid));
            const outM = {
                id: String((m && m.id) || ''),
                p1: azSanitizePlayerEntry(m && m.p1, inMatch),
                p2: azSanitizePlayerEntry(m && m.p2, inMatch),
                winnerUid: String((m && m.winnerUid) || ''),
                isBye: Boolean(m && m.isBye)
            };
            if (m && m.claimedWinnerUid) outM.claimedWinnerUid = String(m.claimedWinnerUid);
            if (m && m.claimedBy) outM.claimedBy = String(m.claimedBy).slice(0, 60);
            if (m && m.scoreNote) outM.scoreNote = String(m.scoreNote).slice(0, 200);
            if (m && m.claimedAt) outM.claimedAt = Number(m.claimedAt) || 0;
            if (inMatch && m && m.antiCheat && typeof m.antiCheat === 'object') {
                const ac = {};
                Object.keys(m.antiCheat).forEach((k) => {
                    if (k === viewerUid) ac[k] = m.antiCheat[k];
                });
                outM.antiCheat = ac;
            }
            return outM;
        })
    }));
    const rawDesc = String(t.desc || t.description || '').slice(0, 5000);
    const rawSponsorLink = String(t.sponsorLink || t.sponsorUrl || '').trim();
    const sponsorLink = /^https?:\/\//i.test(rawSponsorLink) ? rawSponsorLink.slice(0, 500) : '';
    const prizes = (Array.isArray(t.prizes) ? t.prizes : [])
        .filter((p) => p && typeof p === 'object')
        .slice(0, 32)
        .map((p) => ({
            rank: String(p.rank || '').slice(0, 80),
            reward: String(p.reward || '').slice(0, 200)
        }));
    const lastAdv = (t.lastAdvanceEvent && typeof t.lastAdvanceEvent === 'object')
        ? {
            at: Number(t.lastAdvanceEvent.at) || 0,
            playerName: String(t.lastAdvanceEvent.playerName || '').slice(0, 60),
            roundName: String(t.lastAdvanceEvent.roundName || '').slice(0, 60)
        }
        : null;
    const out = {
        id,
        title: String(t.title || '').slice(0, 120),
        game: String(t.game || '').slice(0, 60),
        desc: rawDesc,
        description: rawDesc,
        format: String(t.format || 'Best of 5').slice(0, 60),
        startTime: String(t.startTime || '').slice(0, 80),
        endTime: String(t.endTime || '').slice(0, 80),
        schedule: String(t.schedule || '').slice(0, 160),
        bannerUrl: azSanitizeSafeImg(t.bannerUrl, 500, 16000),
        sponsorLogo: azSanitizeSafeImg(t.sponsorLogo, 500, 16000),
        sponsorName: String(t.sponsorName || '').slice(0, 100),
        sponsorLink,
        sponsorUrl: sponsorLink,
        entryFee: String(t.entryFee || 'Free').slice(0, 40),
        prizePool: String(t.prizePool || '').slice(0, 200),
        prizes,
        maxPlayers: Number(t.maxPlayers) || 8,
        status: String(t.status || 'open').slice(0, 24),
        autoJoin: Boolean(t.autoJoin === true || t.approvalMode === 'auto'),
        approvalMode: (t.autoJoin === true || t.approvalMode === 'auto') ? 'auto' : 'manual',
        matchmakingMode: String(t.matchmakingMode || '').slice(0, 40),
        createdAt: Number(t.createdAt) || 0,
        startedAt: Number(t.startedAt) || 0,
        endedAt: Number(t.endedAt) || 0,
        winner: t.winner ? azSanitizePlayerEntry(t.winner, false) : null,
        lastAdvanceEvent: lastAdv,
        rules: String(t.rules || '').slice(0, 5000),
        players,
        pendingRequests,
        pendingRequestsCount,
        rounds
    };
    if (isJoined) {
        out.contactWa = String(t.contactWa || '').slice(0, 200);
        out.contactTg = String(t.contactTg || '').slice(0, 200);
        out.contactFb = String(t.contactFb || '').slice(0, 200);
        out.contactIg = String(t.contactIg || '').slice(0, 200);
        out.contactYt = String(t.contactYt || '').slice(0, 200);
        out.contactOther = String(t.contactOther || '').slice(0, 500);
    }
    return out;
}

function azStr(v, max) { return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max); }
function azNumOrNull(v) { return v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v); }

function azSanitizeAi(a) {
    const x = a && typeof a === 'object' ? a : {};
    const wr = x.worldRankRecord ?? x.worldRecord ?? x.worldRank ?? null;
    const cr = x.countryRankRecord ?? x.countryRecord ?? x.countryRank ?? null;
    const suid = x.scannedUid ?? x.gameUid ?? x.carromUid ?? null;
    return {
        rankName: azStr(x.rankName || 'Unranked', 40),
        rankTierScore: Math.max(1, Math.min(10, Number(x.rankTierScore) || 1)),
        level: Math.max(0, Math.min(1000, Number(x.level) || 0)),
        totalWinningsRaw: azStr(x.totalWinningsRaw, 20),
        totalWinningsNumeric: Math.max(0, Math.min(1e13, Number(x.totalWinningsNumeric) || 0)),
        gamesWon: azNumOrNull(x.gamesWon),
        gamesPlayed: azNumOrNull(x.gamesPlayed),
        winPercentage: azNumOrNull(x.winPercentage),
        currentWinStreak: azNumOrNull(x.currentWinStreak),
        bestWinStreak: azNumOrNull(x.bestWinStreak),
        worldRankRecord: wr ? azStr(wr, 40) : null,
        countryRankRecord: cr ? azStr(cr, 40) : null,
        scannedUid: suid ? azStr(suid, 30) : null,
        uidMismatch: Boolean(x.uidMismatch)
    };
}

async function azPlayJoin(uid, body) {
    const tid = azStr(body.tourneyId, 100);
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(tid)) throw new AzHttpError(400, 'Invalid tournament.');
    const user = await azFsGet('users/' + uid);
    if (!user) throw new AzHttpError(400, 'Please finish creating your profile first.');
    const cuid = azStr(body.carromUid, 30);
    const name = azStr(body.name, 30);
    if (!cuid || !name) throw new AzHttpError(400, 'Please enter your Player Name and Game UID.');
    const dmLink = azStr(body.dmLink, 200);
    if (!/^https:\/\/(wa\.me|t\.me)\//i.test(dmLink)) throw new AzHttpError(400, 'Please enter a valid WhatsApp or Telegram contact.');
    const safeLogo = azSanitizeSafeImg(body.logo, 500, 16000);
    const player = {
        uid,
        name,
        username: azStr(user.data.username || '@player', 40),
        carromUid: cuid,
        logo: safeLogo,
        dmLink,
        dmPlatform: body.dmPlatform === 'telegram' ? 'telegram' : 'whatsapp',
        dmContactRaw: azStr(body.dmContactRaw, 80),
        aiProfile: azSanitizeAi(body.aiProfile),
        joinedAt: Date.now()
    };
    let result = { ok: true, already: false, wentLive: false };
    await azFsUpdateSafe('tournaments/' + tid, async (t) => {
        if (!t) throw new AzHttpError(404, 'Tournament not found.');
        const status = String(t.status || '').toLowerCase();
        if (['live', 'completed', 'finished', 'ended', 'closed', 'cancelled', 'canceled'].includes(status)) {
            throw new AzHttpError(409, 'Sorry! All slots are full and the tournament is already LIVE.');
        }
        // Strict manual approval default: only auto-seat when Admin explicitly enables autoJoin / approvalMode='auto'
        if (!(t.autoJoin === true || t.approvalMode === 'auto')) {
            throw new AzHttpError(409, 'This tournament uses Manual Approval. Please submit a join request for Admin review.');
        }
        const feeRaw = String(t.entryFee || '').replace(/,/g, '').trim();
        if (feeRaw && !/^free$/i.test(feeRaw)) {
            const feeNum = (feeRaw.match(/\d+(?:\.\d+)?/) || [0])[0];
            if (Number(feeNum) > 0) {
                throw new AzHttpError(402, 'This tournament requires a join request after payment.');
            }
        }
        const players = Array.isArray(t.players) ? t.players : [];
        if (players.some((p) => p && p.uid === uid)) { result = { ok: true, already: true, wentLive: false }; return null; }
        if (players.some((p) => p && String(p.carromUid || '').trim().toLowerCase() === cuid.toLowerCase())) {
            throw new AzHttpError(409, 'This Game UID is already registered in this tournament.');
        }
        const maxP = Number(t.maxPlayers) || 8;
        if (players.length >= maxP) throw new AzHttpError(409, 'Sorry! All slots are full and the tournament is already LIVE.');
        const reqs = (Array.isArray(t.pendingRequests) ? t.pendingRequests : []).filter((r) => r && r.uid !== uid);
        const built = buildUpdatedTournamentWithPlayer(t, player, reqs);
        result = { ok: true, already: false, wentLive: Boolean(built.wentLive) };
        return built.updates;
    });
    if (!result.already) {
        const now = Date.now();
        await azFsUpdateSafe('users/' + uid, async (u) => {
            if (!u) return null;
            const prevIds = Array.isArray(u.countedTourneyIds) ? u.countedTourneyIds.filter((x) => typeof x === 'string') : [];
            if (prevIds.includes(tid)) return null;
            const nextIds = [...prevIds.slice(-199), tid];
            const upd = {
                tournamentsPlayed: (Number(u.tournamentsPlayed) || 0) + 1,
                countedTourneyIds: nextIds,
                lastTourneyAt: now
            };
            if (!u.firstTourneyAt) upd.firstTourneyAt = now;
            return upd;
        }).catch(() => {});
        azInvalidatePublicUserCaches(uid);
    }
    return result;
}

async function azPlayVip(uid, body) {
    const token = String(body.purchaseToken || '');
    if (token.length < 20 || token.length > 4000) throw new AzHttpError(400, 'Invalid purchase.');
    const hash = azCrypto.createHash('sha256').update(token).digest('hex');
    const used = await azFsGet('vipTokens/' + hash);
    if (used && used.data.uid && used.data.uid !== uid) throw new AzHttpError(409, 'This purchase belongs to another account.');
    const playTok = await azGoogleToken(AZ_SCOPE_PLAY);
    const resp = await fetch(AZ_URL.play + '/applications/' + encodeURIComponent(AZ_PLAY_PACKAGE) + '/purchases/subscriptionsv2/tokens/' + encodeURIComponent(token), {
        headers: { Authorization: 'Bearer ' + playTok }
    });
    if (resp.status === 401 || resp.status === 403) throw new AzHttpError(503, 'VIP verification is not set up on the server yet.');
    if (!resp.ok) throw new AzHttpError(400, 'Purchase could not be verified.');
    const sub = await resp.json().catch(() => ({}));
    const okStates = ['SUBSCRIPTION_STATE_ACTIVE', 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD', 'SUBSCRIPTION_STATE_CANCELED'];
    const line = (Array.isArray(sub.lineItems) ? sub.lineItems : []).find((li) => li && li.productId === AZ_VIP_SUB_ID);
    const expiry = line ? Date.parse(line.expiryTime || '') : 0;
    if (!okStates.includes(sub.subscriptionState) || !expiry || expiry <= Date.now()) {
        throw new AzHttpError(402, 'This subscription is not active.');
    }
    await azFsUpdateSafe('users/' + uid, async (u) => {
        if (!u) throw new AzHttpError(400, 'Profile not found.');
        return { vipPass: true, vipPlan: 'weekly', vipUntil: expiry, vipPurchaseToken: token.slice(0, 120), vipUpdatedAt: Date.now() };
    });
    if (!used) {
        await azFsCommit([azBuildWrite('vipTokens/' + hash, { uid, productId: AZ_VIP_SUB_ID, createdAt: Date.now() }, { exists: false })]);
    }
    return { ok: true, vipUntil: expiry };
}

async function azPlayReferral(uid) {
    const me = await azFsGet('users/' + uid);
    if (!me) throw new AzHttpError(400, 'Profile not found.');
    const refName = azStr(me.data.referredBy, 60);
    if (!refName || me.data.referralCredited === true) return { ok: true, credited: false };
    if (!(Date.now() - (Number(me.data.createdAt) || 0) < 48 * 3600 * 1000)) return { ok: true, credited: false };
    const marked = await azFsCommit([azBuildWrite('users/' + uid, { referralCredited: true }, { updateTime: me.updateTime })]);
    if (!marked) return { ok: true, credited: false };
    const found = await azFsQueryEq('users', 'username', refName, 2);
    const ref = found.find((d) => d.id !== uid);
    if (!ref) return { ok: true, credited: false };
    await azFsUpdateSafe('users/' + ref.id, async (u) => {
        if (!u) return null;
        return { points: (Number(u.points) || 0) + 20, referralsCount: (Number(u.referralsCount) || 0) + 1 };
    });
    return { ok: true, credited: true };
}

function azScrubPlayer(node, uid) {
    if (Array.isArray(node)) return node.map((x) => azScrubPlayer(x, uid));
    if (node && typeof node === 'object' && !node.__azTs && !node.__azRaw) {
        const out = {};
        Object.keys(node).forEach((k) => { out[k] = azScrubPlayer(node[k], uid); });
        if (out.uid === uid) {
            out.name = 'Deleted Player'; out.username = ''; out.logo = ''; out.dmContactRaw = ''; out.dmLink = ''; out.carromUid = '';
            out.aiProfile = null;
        }
        return out;
    }
    return node;
}
function azHasUid(node, uid) {
    if (Array.isArray(node)) return node.some((x) => azHasUid(x, uid));
    if (node && typeof node === 'object') {
        if (node.uid === uid) return true;
        return Object.keys(node).some((k) => azHasUid(node[k], uid));
    }
    return false;
}

async function azPlayDeleteAccount(uid) {
    const list = await azFsList('tournaments');
    for (const t of list) {
        if (!azHasUid(t.data.players, uid) && !azHasUid(t.data.pendingRequests, uid) && !azHasUid(t.data.rounds, uid)) continue;
        await azFsUpdateSafe('tournaments/' + t.id, async (cur) => {
            if (!cur) return null;
            const ch = {};
            if (azHasUid(cur.pendingRequests, uid)) ch.pendingRequests = (cur.pendingRequests || []).filter((r) => !(r && r.uid === uid));
            const started = ['live', 'completed', 'finished', 'ended'].includes(String(cur.status || '').toLowerCase());
            if (azHasUid(cur.players, uid)) {
                ch.players = started ? azScrubPlayer(cur.players, uid) : (cur.players || []).filter((p) => !(p && p.uid === uid));
            }
            if (azHasUid(cur.rounds, uid)) {
                if (started) ch.rounds = azScrubPlayer(cur.rounds, uid);
                else {
                    const rounds = JSON.parse(JSON.stringify(cur.rounds));
                    rounds.forEach((rd) => (rd.matches || []).forEach((m) => {
                        if (m.p1 && m.p1.uid === uid) m.p1 = null;
                        if (m.p2 && m.p2.uid === uid) m.p2 = null;
                    }));
                    ch.rounds = rounds;
                }
            }
            return ch;
        });
    }
    await azFsDelete('users/' + uid);
    const toks = await azFsQueryEq('vipTokens', 'uid', uid, 20);
    for (const d of toks) await azFsDelete('vipTokens/' + d.id);
    const tk = await azGoogleToken(AZ_SCOPE_CLOUD);
    const resp = await fetch(AZ_URL.idtk + '/projects/' + encodeURIComponent(azProjectId()) + '/accounts:delete', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + tk, 'Content-Type': 'application/json' },
        body: JSON.stringify({ localId: uid })
    });
    if (!resp.ok) {
        const j = await resp.json().catch(() => ({}));
        const msg = j && j.error && j.error.message;
        if (!(msg && String(msg).includes('USER_NOT_FOUND'))) throw new AzHttpError(502, 'Could not remove the sign-in account. Please try again.');
    }
    return { ok: true };
}

async function azPlayJoinRequest(uid, body) {
    const tid = azStr(body.tourneyId, 100);
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(tid)) throw new AzHttpError(400, 'Invalid tournament.');
    const user = await azFsGet('users/' + uid);
    if (!user) throw new AzHttpError(400, 'Please finish creating your profile first.');
    const cuid = azStr(body.carromUid, 30);
    const name = azStr(body.name, 30);
    if (!cuid || !name) throw new AzHttpError(400, 'Please enter your Player Name and Game UID.');
    const dmLink = azStr(body.dmLink, 200);
    if (!/^https:\/\/(wa\.me|t\.me)\//i.test(dmLink)) throw new AzHttpError(400, 'Please enter a valid WhatsApp or Telegram contact.');
    const safeLogo = azSanitizeSafeImg(body.logo, 500, 16000);
    const utr = azStr(body.utr || '', 60).replace(/\s+/g, '');
    const feeDisplay = azStr(body.feeDisplay || 'Free', 40);
    const reqObj = {
        reqId: 'req_' + Date.now() + '_' + azCrypto.randomBytes(3).toString('hex'),
        uid,
        name,
        username: azStr(user.data.username || '@player', 40),
        carromUid: cuid,
        logo: safeLogo,
        dmPlatform: body.dmPlatform === 'telegram' ? 'telegram' : 'whatsapp',
        dmContactRaw: azStr(body.dmContactRaw, 80),
        dmLink,
        aiProfile: azSanitizeAi(body.aiProfile),
        feeDisplay,
        paidVerified: false, // Server NEVER trusts client-claimed payment verification
        utr,
        createdAt: Date.now()
    };
    await azFsUpdateSafe('tournaments/' + tid, async (t) => {
        if (!t) throw new AzHttpError(404, 'Tournament not found.');
        const status = String(t.status || 'open').toLowerCase();
        if (status !== 'open') throw new AzHttpError(409, 'This tournament is no longer accepting join requests.');
        const players = Array.isArray(t.players) ? t.players : [];
        if (players.some((p) => p && p.uid === uid)) throw new AzHttpError(409, 'You are already registered in this tournament.');
        const prev = (Array.isArray(t.pendingRequests) ? t.pendingRequests : []).filter((r) => r && r.uid !== uid);
        if (prev.length >= 200) throw new AzHttpError(409, 'Too many pending requests. Please try again later.');
        prev.push(reqObj);
        return { pendingRequests: prev };
    });
    return { ok: true, request: reqObj };
}

async function azPlaySubmitResult(uid, body) {
    const tid = azStr(body.tourneyId, 100);
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(tid)) throw new AzHttpError(400, 'Invalid tournament.');
    const rIdx = Number(body.rIdx);
    const mIdx = Number(body.mIdx);
    if (!Number.isInteger(rIdx) || rIdx < 0 || rIdx > 10 || !Number.isInteger(mIdx) || mIdx < 0 || mIdx > 64) {
        throw new AzHttpError(400, 'Invalid match.');
    }
    const claimedWinnerUid = azStr(body.claimedWinnerUid, 128);
    const scoreNote = azStr(body.scoreNote || '', 200);
    if (!claimedWinnerUid) throw new AzHttpError(400, 'Select a winner.');
    const user = await azFsGet('users/' + uid);
    const claimedBy = azStr((user && user.data && user.data.name) || 'Player', 40);
    await azFsUpdateSafe('tournaments/' + tid, async (t) => {
        if (!t) throw new AzHttpError(404, 'Tournament not found.');
        if (String(t.status || '').toLowerCase() !== 'live') throw new AzHttpError(409, 'Tournament is not live.');
        if (!Array.isArray(t.rounds) || !t.rounds[rIdx] || !Array.isArray(t.rounds[rIdx].matches) || !t.rounds[rIdx].matches[mIdx]) {
            throw new AzHttpError(404, 'Match not found.');
        }
        const roundsCopy = JSON.parse(JSON.stringify(t.rounds));
        const m = roundsCopy[rIdx].matches[mIdx];
        const p1Uid = m.p1 && m.p1.uid;
        const p2Uid = m.p2 && m.p2.uid;
        if (!p1Uid || !p2Uid) throw new AzHttpError(409, 'Opponent has not been assigned yet.');
        if (uid !== p1Uid && uid !== p2Uid) throw new AzHttpError(403, 'Only match participants can submit results.');
        if (m.winnerUid) throw new AzHttpError(409, 'Match winner is already finalized.');
        if (claimedWinnerUid !== p1Uid && claimedWinnerUid !== p2Uid) {
            throw new AzHttpError(400, 'Winner must be one of the match players.');
        }
        m.claimedWinnerUid = claimedWinnerUid;
        m.claimedBy = claimedBy;
        m.claimedByUid = uid;
        m.scoreNote = scoreNote;
        m.claimedAt = Date.now();
        return { rounds: roundsCopy };
    });
    return { ok: true };
}

async function azPlayFairPlayReport(uid, body) {
    const tid = azStr(body.tourneyId, 100);
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(tid)) throw new AzHttpError(400, 'Invalid tournament.');
    const rIdx = Number(body.rIdx);
    const mIdx = Number(body.mIdx);
    if (!Number.isInteger(rIdx) || rIdx < 0 || rIdx > 10 || !Number.isInteger(mIdx) || mIdx < 0 || mIdx > 64) {
        throw new AzHttpError(400, 'Invalid match.');
    }
    const status = body.status === 'fair' ? 'fair' : (body.status === 'warning' ? 'warning' : 'flagged');
    const flags = Array.isArray(body.flags) ? body.flags.slice(0, 20).map((f) => azStr(f, 80)) : [];
    const switches = Math.max(0, Math.min(1000, Math.round(Number(body.switches) || 0)));
    const durationSec = Math.max(0, Math.min(86400, Math.round(Number(body.durationSec) || 0)));
    const savedFile = azStr(body.savedFile || '', 120);
    await azFsUpdateSafe('tournaments/' + tid, async (t) => {
        if (!t) throw new AzHttpError(404, 'Tournament not found.');
        if (!Array.isArray(t.rounds) || !t.rounds[rIdx] || !Array.isArray(t.rounds[rIdx].matches) || !t.rounds[rIdx].matches[mIdx]) {
            throw new AzHttpError(404, 'Match not found.');
        }
        const roundsCopy = JSON.parse(JSON.stringify(t.rounds));
        const m = roundsCopy[rIdx].matches[mIdx];
        const p1Uid = m.p1 && m.p1.uid;
        const p2Uid = m.p2 && m.p2.uid;
        if (uid !== p1Uid && uid !== p2Uid) throw new AzHttpError(403, 'Only match participants can submit fair-play reports.');
        if (!m.antiCheat || typeof m.antiCheat !== 'object') m.antiCheat = {};
        m.antiCheat[uid] = {
            status,
            flags,
            switches,
            durationSec,
            savedFile,
            updatedAt: Date.now()
        };
        return { rounds: roundsCopy };
    });
    return { ok: true };
}

function azIstDateFromMs(ms) {
    return new Date(ms + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
}

async function azWebAdReward(uid, body) {
    const settingsDoc = await azFsGet('settings/global');
    const s = (settingsDoc && settingsDoc.data) || {};
    const defaultPts = Math.max(1, Math.min(100, Number(s.adPoints) || 10));
    const cooldownSec = Math.max(10, Math.min(3600, Number(s.adCooldownSec) || 30));
    const dailyLimit = Math.max(1, Math.min(100, Number(s.adDailyLimit) || 25));

    let awardPts = defaultPts;
    const rewardId = azStr(body.rewardId || '', 100);
    if (rewardId && /^[A-Za-z0-9_-]{1,100}$/.test(rewardId)) {
        const rewDoc = await azFsGet('rewards/' + rewardId);
        if (rewDoc && rewDoc.data && Number(rewDoc.data.adPoints) > 0) {
            awardPts = Math.max(1, Math.min(100, Math.round(Number(rewDoc.data.adPoints))));
        }
    }

    const now = Date.now();
    const todayIst = azIstDateFromMs(now);
    let result = { ok: true, pointsAdded: awardPts };

    await azFsUpdateSafe('users/' + uid, async (u) => {
        if (!u) throw new AzHttpError(404, 'Profile not found.');
        const cooldownUntil = Number(u.adCooldownUntilServer) || 0;
        if (now < cooldownUntil) {
            const waitSec = Math.ceil((cooldownUntil - now) / 1000);
            throw new AzHttpError(429, 'Please wait ' + waitSec + 's before watching the next ad.');
        }
        const isSameDay = u.dailyAdDate === todayIst;
        const usedToday = isSameDay ? (Number(u.dailyAdsWatched) || 0) : 0;
        if (usedToday >= dailyLimit) {
            throw new AzHttpError(429, 'Daily ad limit reached. Please come back tomorrow.');
        }
        const nextPoints = (Number(u.points) || 0) + awardPts;
        result = {
            ok: true,
            pointsAdded: awardPts,
            points: nextPoints,
            dailyAdsWatched: usedToday + 1,
            cooldownUntilServer: now + cooldownSec * 1000
        };
        return {
            points: nextPoints,
            adsWatched: (Number(u.adsWatched) || 0) + 1,
            dailyAdDate: todayIst,
            dailyAdsWatched: usedToday + 1,
            adCooldownUntilServer: now + cooldownSec * 1000
        };
    });
    return result;
}

async function azWebClaimReward(uid, body) {
    const rewardId = azStr(body.rewardId || '', 100);
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(rewardId)) throw new AzHttpError(400, 'Invalid reward.');
    const rewDoc = await azFsGet('rewards/' + rewardId);
    if (!rewDoc || !rewDoc.data) throw new AzHttpError(404, 'Reward not found.');
    const cost = Math.max(1, Number(rewDoc.data.pointsCost) || 100);
    const secDoc = await azFsGet('rewardSecrets/' + rewardId).catch(() => null);
    const secretLink = String((secDoc && secDoc.data && secDoc.data.secretLink) || rewDoc.data.secretLink || '');
    let result = { ok: true, alreadyClaimed: false };
    await azFsUpdateSafe('users/' + uid, async (u) => {
        if (!u) throw new AzHttpError(404, 'Profile not found.');
        const claimed = Array.isArray(u.claimedRewards) ? [...u.claimedRewards] : [];
        if (claimed.includes(rewardId)) {
            result = { ok: true, alreadyClaimed: true };
            return null;
        }
        const curPts = Number(u.points) || 0;
        if (curPts < cost) throw new AzHttpError(400, 'Not enough points to claim this reward.');
        claimed.push(rewardId);
        result = { ok: true, alreadyClaimed: false, secretLink };
        return {
            points: 0,
            claimedRewards: claimed,
            totalClaims: (Number(u.totalClaims) || 0) + 1,
            lastClaimedAt: Date.now()
        };
    });
    return result;
}

let azOrderDay = { key: '', count: 0 };
async function azWebCreateOrder(req, body, optionalClaims) {
    const today = new Date().toISOString().slice(0, 10);
    if (azOrderDay.key !== today) azOrderDay = { key: today, count: 0 };
    if (azOrderDay.count >= Number(process.env.ORDER_DAILY_LIMIT || 200)) {
        throw new AzHttpError(429, 'Order queue is temporarily full. Please try again later.');
    }
    const ip = azClientIp(req);
    if (!azIpAllowed(ip, 'order', 5, 600000)) {
        throw new AzHttpError(429, 'Too many orders from this connection. Please wait a few minutes.');
    }
    const utr = azStr(body.utr || '', 60).replace(/\s+/g, '');
    if (!/^[A-Za-z0-9]{8,40}$/.test(utr)) throw new AzHttpError(400, 'Please enter a valid UPI UTR / Reference ID.');
    const existing = await azFsQueryEq('orders', 'utr', utr, 1);
    if (existing.length > 0) throw new AzHttpError(409, 'This UTR has already been submitted.');

    const productId = azStr(body.productId || '', 100);
    let productName = azStr(body.productName || 'Item', 80);
    let price = azStr(body.price || '', 30);
    let amount = azStr(body.amount || '', 20).replace(/[^0-9.]/g, '');
    if (productId && /^[A-Za-z0-9_-]{1,100}$/.test(productId)) {
        const prodDoc = await azFsGet('products/' + productId);
        if (prodDoc && prodDoc.data && prodDoc.data.name) {
            productName = azStr(prodDoc.data.name, 80);
        }
    }

    const orderId = 'AZ' + Date.now().toString().slice(-8) + azCrypto.randomBytes(1).toString('hex').toUpperCase();
    const docId = 'ord_' + orderId;
    const orderObj = {
        orderId,
        method: 'manual_upi',
        status: 'pending',
        productId,
        productName,
        plan: azStr(body.plan || '', 40),
        price,
        amount,
        utr,
        contact: azStr(body.contact || '', 120),
        buyerName: azStr(body.buyerName || 'Guest', 60),
        buyerEmail: optionalClaims && optionalClaims.email ? azStr(optionalClaims.email, 120) : azStr(body.buyerEmail || '', 120),
        uid: optionalClaims ? optionalClaims.sub : '',
        createdAt: Date.now()
    };
    const ok = await azFsCommit([azBuildWrite('orders/' + docId, orderObj, { exists: false })]);
    if (!ok) throw new AzHttpError(409, 'Could not create order. Please retry.');
    azOrderDay.count++;
    return { ok: true, id: docId, order: orderObj };
}

async function azWebAutoPay(req, body, optionalClaims) {
    const apiUrl = String(process.env.AUTOPAY_API_URL || '').trim();
    const apiKey = String(process.env.AUTOPAY_API_KEY || '').trim();
    const merchantId = String(process.env.AUTOPAY_SECRET || '').trim();
    if (!apiUrl || !apiKey || !azIsSafePublicHttpsUrl(apiUrl)) {
        throw new AzHttpError(503, 'Auto Payment API is not configured on the server yet.');
    }
    if (!azIpAllowed(azClientIp(req), 'autopay', 6, 600000)) {
        throw new AzHttpError(429, 'Too many payment requests. Please wait a moment.');
    }
    const orderId = 'AZ' + Date.now().toString().slice(-8) + azCrypto.randomBytes(1).toString('hex').toUpperCase();
    const productId = azStr(body.productId || '', 100);
    const plan = azStr(body.plan || 'Plan', 40);
    const amount = azStr(body.amount || '0', 20).replace(/[^0-9.]/g, '') || '0';
    let productName = azStr(body.productName || 'Item', 80);
    if (productId && /^[A-Za-z0-9_-]{1,100}$/.test(productId)) {
        const prodDoc = await azFsGet('products/' + productId);
        if (prodDoc && prodDoc.data && prodDoc.data.name) productName = azStr(prodDoc.data.name, 80);
    }
    const payload = {
        order_id: orderId,
        amount,
        product_name: productName,
        plan,
        customer_name: azStr(body.buyerName || 'Customer', 60),
        customer_email: (optionalClaims && optionalClaims.email) || azStr(body.buyerEmail || '', 120),
        api_key: apiKey,
        merchant_id: merchantId,
        redirect_url: 'https://azcarromstore.onrender.com/?order=' + encodeURIComponent(orderId)
    };
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    let data = {};
    try {
        const resp = await fetch(apiUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: 'Bearer ' + apiKey
            },
            body: JSON.stringify(payload),
            signal: ctrl.signal
        });
        data = await resp.json().catch(() => ({}));
    } finally {
        clearTimeout(timer);
    }
    const payUrl = data.payment_url || data.url || data.checkout_url || (data.data && (data.data.payment_url || data.data.url));
    if (!payUrl || !azIsSafePublicHttpsUrl(payUrl)) {
        throw new AzHttpError(502, 'Gateway did not return a valid payment link.');
    }
    const orderObj = {
        orderId,
        method: 'auto_api',
        status: 'pending',
        productId,
        productName,
        plan,
        price: azStr(body.price || amount, 30),
        amount,
        buyerName: payload.customer_name,
        buyerEmail: payload.customer_email,
        uid: optionalClaims ? optionalClaims.sub : '',
        createdAt: Date.now()
    };
    await azFsCommit([azBuildWrite('orders/ord_' + orderId, orderObj, { exists: false })]);
    return { ok: true, payUrl, order: orderObj };
}

async function azWebWebhook(req, body, optionalClaims) {
    const webhookUrl = String(process.env.EMAIL_WEBHOOK_URL || '').trim();
    if (!webhookUrl || !azIsSafePublicHttpsUrl(webhookUrl)) {
        return { ok: true, skipped: true };
    }
    if (!azIpAllowed(azClientIp(req), 'webhook', 8, 600000)) {
        throw new AzHttpError(429, 'Too many notifications.');
    }
    const type = azStr(body.type || '', 40);
    const allowedTypes = new Set(['NEW_UPI_ORDER', 'REWARD_CLAIMED', 'TASK_SUBMITTED', 'NEW_POST_ALERT', 'ORDER_UPDATE']);
    if (!allowedTypes.has(type)) throw new AzHttpError(400, 'Unsupported notification type.');
    if ((type === 'NEW_POST_ALERT' || type === 'ORDER_UPDATE') && !azIsAdminClaims(optionalClaims)) {
        throw new AzHttpError(403, 'Admin access required.');
    }
    const outPayload = {
        type,
        noReply: true,
        adminEmail: AZ_ADMIN_EMAIL,
        storeName: 'AZ Carrom Store',
        subject: azStr(body.subject || ('AZ Notification: ' + type), 160),
        message: azStr(body.message || '', 1500),
        orderId: azStr(body.orderId || '', 60),
        timestamp: new Date().toISOString()
    };
    if (type === 'NEW_POST_ALERT' && Array.isArray(body.recipients)) {
        outPayload.recipients = body.recipients.map((e) => azStr(e, 120)).filter((e) => e.includes('@')).slice(0, 500);
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 10000);
    try {
        await fetch(webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(outPayload),
            signal: ctrl.signal
        });
    } catch (e) {
    } finally {
        clearTimeout(timer);
    }
    return { ok: true };
}

async function azHandlePublicApi(req, res, pathname, urlObj) {
    if (req.method !== 'GET') { sendJson(res, 405, { ok: false, error: 'Method not allowed' }, req); return; }
    try {
        if (!azIpAllowed(azClientIp(req), 'public', 60, 60000)) {
            throw new AzHttpError(429, 'Too many requests. Please slow down.');
        }
        if (pathname === '/api/public/leaderboard') {
            if (!azLbCache.data || azLbCache.exp <= Date.now()) {
                const results = await Promise.allSettled([
                    azFsQueryGt('users', 'tourneyPoints', 0, 500),
                    azFsQueryGt('users', 'tournamentWins', 0, 500)
                ]);
                const fulfilled = results.filter((r) => r.status === 'fulfilled');
                if (!fulfilled.length) {
                    const firstErr = results[0] && results[0].reason;
                    throw firstErr || new AzHttpError(502, 'Database query failed.');
                }
                const byId = new Map();
                fulfilled.forEach((r) => {
                    (Array.isArray(r.value) ? r.value : []).forEach((doc) => {
                        if (!doc || !doc.id || byId.has(doc.id)) return;
                        const proj = azPublicUserProjection(doc.id, doc.data);
                        if (proj.tourneyPoints > 0 || proj.tournamentWins > 0) {
                            byId.set(doc.id, proj);
                        }
                    });
                });
                const sorted = Array.from(byId.values()).sort((a, b) => {
                    if (b.tourneyPoints !== a.tourneyPoints) return b.tourneyPoints - a.tourneyPoints;
                    if (b.tournamentWins !== a.tournamentWins) return b.tournamentWins - a.tournamentWins;
                    if (b.tournamentsPlayed !== a.tournamentsPlayed) return b.tournamentsPlayed - a.tournamentsPlayed;
                    const aT = Number(a.firstWinAt || a.firstTourneyAt || a.createdAt || Number.MAX_SAFE_INTEGER);
                    const bT = Number(b.firstWinAt || b.firstTourneyAt || b.createdAt || Number.MAX_SAFE_INTEGER);
                    return aT - bT;
                });
                azLbCache = {
                    data: sorted,
                    exp: Date.now() + 30000
                };
            }
            sendJson(res, 200, { ok: true, users: azLbCache.data }, req);
            return;
        }
        if (pathname === '/api/public/player') {
            const uid = azStr(urlObj.searchParams.get('uid') || '', 128);
            if (!/^[A-Za-z0-9_-]{3,128}$/.test(uid)) throw new AzHttpError(400, 'Invalid player ID.');
            const hit = azPlayerCache.get(uid);
            if (hit && hit.exp > Date.now()) {
                sendJson(res, 200, { ok: true, player: hit.data }, req);
                return;
            }
            const doc = await azFsGet('users/' + uid);
            if (!doc) throw new AzHttpError(404, 'Player not found.');
            const proj = azPublicUserProjection(uid, doc.data);
            if (azPlayerCache.size > 2000) azPlayerCache.clear();
            azPlayerCache.set(uid, { data: proj, exp: Date.now() + 30000 });
            sendJson(res, 200, { ok: true, player: proj }, req);
            return;
        }
        if (pathname === '/api/public/tournaments') {
            let viewerUid = '';
            let isAdmin = false;
            const auth = String((req.headers && req.headers.authorization) || '');
            const m = auth.match(/^Bearer\s+(\S+)$/i);
            if (m) {
                try {
                    const claims = await azVerifyIdToken(m[1]);
                    viewerUid = claims.sub;
                    isAdmin = azIsAdminClaims(claims);
                } catch (e) {}
            }
            if (!azTourneyCache.data || azTourneyCache.exp <= Date.now()) {
                const rawList = await azFsList('tournaments');
                azTourneyCache = { data: rawList, exp: Date.now() + 10000 };
            }
            const out = azTourneyCache.data.map((doc) => azSanitizeTournamentForViewer(doc.id, doc.data, viewerUid, isAdmin));
            sendJson(res, 200, { ok: true, tournaments: out }, req);
            return;
        }
        throw new AzHttpError(404, 'Not found');
    } catch (e) {
        const status = e instanceof AzHttpError ? e.status : 500;
        if (status >= 500) console.error('public api error:', pathname, e && e.message);
        sendJson(res, status, { ok: false, error: e instanceof AzHttpError ? e.message : 'Server error.' }, req);
    }
}

async function azHandlePlayApi(req, res, pathname) {
    if (req.method !== 'POST') { sendJson(res, 405, { ok: false, error: 'Method not allowed' }, req); return; }
    try {
        const tok = azRequireBearerToken(req);
        const claims = await azVerifyIdToken(tok);
        const uid = claims.sub;
        const body = await readJsonBody(req, 64 * 1024).catch(() => { throw new AzHttpError(400, 'Invalid request.'); });
        const limits = {
            '/api/play/join': [20, 60000],
            '/api/play/join-request': [10, 60000],
            '/api/play/submit-result': [10, 60000],
            '/api/play/fairplay-report': [10, 60000],
            '/api/play/vip': [10, 60000],
            '/api/play/referral': [5, 60000],
            '/api/play/delete-account': [3, 300000],
            '/api/web/ad-reward': [15, 60000],
            '/api/web/claim-reward': [10, 60000]
        };
        const lim = limits[pathname];
        if (!lim) throw new AzHttpError(404, 'Not found');
        if (!azUserAllowed(uid, pathname, lim[0], lim[1])) throw new AzHttpError(429, 'Too many requests. Please wait a moment.');
        let out;
        if (pathname === '/api/play/join') { out = await azPlayJoin(uid, body); azInvalidateTourneyCache(); }
        else if (pathname === '/api/play/join-request') { out = await azPlayJoinRequest(uid, body); azInvalidateTourneyCache(); }
        else if (pathname === '/api/play/submit-result') { out = await azPlaySubmitResult(uid, body); azInvalidateTourneyCache(); }
        else if (pathname === '/api/play/fairplay-report') { out = await azPlayFairPlayReport(uid, body); azInvalidateTourneyCache(); }
        else if (pathname === '/api/play/vip') out = await azPlayVip(uid, body);
        else if (pathname === '/api/play/referral') out = await azPlayReferral(uid);
        else if (pathname === '/api/play/delete-account') {
            out = await azPlayDeleteAccount(uid);
            azInvalidatePublicUserCaches(uid);
            azInvalidateTourneyCache();
        } else if (pathname === '/api/web/ad-reward') out = await azWebAdReward(uid, body);
        else out = await azWebClaimReward(uid, body);
        sendJson(res, 200, out, req);
    } catch (e) {
        const status = e instanceof AzHttpError ? e.status : 500;
        if (!(e instanceof AzHttpError)) console.error('play api error:', e && e.message);
        sendJson(res, status, { ok: false, error: e instanceof AzHttpError ? e.message : 'Server error. Please try again.' }, req);
    }
}

async function azHandleOptionalAuthWebApi(req, res, pathname) {
    if (req.method !== 'POST') { sendJson(res, 405, { ok: false, error: 'Method not allowed' }, req); return; }
    try {
        let claims = null;
        const auth = String((req.headers && req.headers.authorization) || '');
        const m = auth.match(/^Bearer\s+(\S+)$/i);
        if (m) {
            claims = await azVerifyIdToken(m[1]);
        }
        const body = await readJsonBody(req, 64 * 1024).catch(() => { throw new AzHttpError(400, 'Invalid request.'); });
        let out;
        if (pathname === '/api/web/order') out = await azWebCreateOrder(req, body, claims);
        else if (pathname === '/api/web/auto-pay') out = await azWebAutoPay(req, body, claims);
        else if (pathname === '/api/web/webhook') out = await azWebWebhook(req, body, claims);
        else throw new AzHttpError(404, 'Not found');
        sendJson(res, 200, out, req);
    } catch (e) {
        const status = e instanceof AzHttpError ? e.status : 500;
        if (!(e instanceof AzHttpError)) console.error('web api error:', e && e.message);
        sendJson(res, status, { ok: false, error: e instanceof AzHttpError ? e.message : 'Server error. Please try again.' }, req);
    }
}
// ===== end AZ_V221 =====

const server = http.createServer(async (req, res) => {
    const urlObj = new URL(req.url || '/', 'http://localhost');
    const pathname = urlObj.pathname.replace(/\/+$/, '') || '/';

    if (req.method === 'OPTIONS') {
        setCorsHeaders(req, res);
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
            aiConfigured: Boolean(key)
        }, req);
        return;
    }

    if (pathname === '/api/models' || pathname === '/api/test-ai') {
        if (process.env.AZ_DIAGNOSTICS !== '1') {
            sendJson(res, 404, { ok: false, error: 'Not found' }, req);
            return;
        }
        try {
            const claims = await azVerifyIdToken(azRequireBearerToken(req));
            azRequireAdminClaims(claims);
        } catch (authErr) {
            sendJson(res, authErr.status || 401, { ok: false, error: authErr.message || 'Unauthorized' }, req);
            return;
        }
    }

    if (pathname === '/api/models') {
        const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
        if (!apiKey) {
            sendJson(res, 503, { ok: false, error: 'GEMINI_API_KEY missing' }, req);
            return;
        }
        const models = await getLiveGeminiModels(apiKey, true);
        sendJson(res, 200, { ok: true, count: models.length, rankedModels: models.slice(0, 12) }, req);
        return;
    }

    if (pathname === '/api/test-ai') {
        const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
        if (!apiKey) {
            sendJson(res, 503, { ok: false, error: 'GEMINI_API_KEY missing' }, req);
            return;
        }
        const t0 = Date.now();
        try {
            const ping = await runFastDirectGemini(apiKey, [{ text: 'Reply ONLY: READY' }], false);
            sendJson(res, 200, { ok: true, model: ping.model, ms: Date.now() - t0, reply: ping.text.slice(0, 20) }, req);
        } catch (err) {
            sendJson(res, 502, { ok: false, ms: Date.now() - t0, error: err.message, details: (err.allErrors || []).slice(0, 5) }, req);
        }
        return;
    }

    if (pathname.startsWith('/api/public/')) {
        await azHandlePublicApi(req, res, pathname, urlObj);
        return;
    }

    if (pathname.startsWith('/api/play/') || pathname === '/api/web/ad-reward' || pathname === '/api/web/claim-reward') {
        await azHandlePlayApi(req, res, pathname);
        return;
    }

    if (pathname === '/api/web/order' || pathname === '/api/web/auto-pay' || pathname === '/api/web/webhook') {
        await azHandleOptionalAuthWebApi(req, res, pathname);
        return;
    }

    if (pathname === '/api/scan-profile' && req.method === 'POST') {
        try {
            const claims = await azVerifyIdToken(azRequireBearerToken(req));
            if (!azUserAllowed(claims.sub, 'scan', 6, 600000) || !azAllowScan(req)) {
                sendJson(res, 429, { ok: false, error: 'Too many scans. Please wait a few minutes and try again.' }, req);
                return;
            }
        } catch (authErr) {
            sendJson(res, authErr.status || 401, { ok: false, error: authErr.message || 'Please sign in first.' }, req);
            return;
        }
        const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
        if (!apiKey) {
            sendJson(res, 503, { ok: false, error: 'GEMINI_API_KEY missing in Render' }, req);
            return;
        }
        try {
            const body = await readJsonBody(req);
            const rawDataUrl = String(body.imageDataUrl || '').trim();
            const match = rawDataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/);
            if (!match) {
                sendJson(res, 400, { ok: false, error: 'Invalid screenshot format. Upload JPG, PNG, or WEBP.' }, req);
                return;
            }
            const b64 = match[2].replace(/\s+/g, '');
            const approxBytes = Math.floor((b64.length * 3) / 4);
            if (approxBytes < 100 || approxBytes > 4 * 1024 * 1024) {
                sendJson(res, 400, { ok: false, error: 'Screenshot size must be under 4 MB.' }, req);
                return;
            }
            const mime = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
            const profile = await callGeminiVision(apiKey, mime, b64);
            sendJson(res, 200, { ok: true, profile }, req);
        } catch (err) {
            sendJson(res, 502, {
                ok: false,
                error: err && err.message ? err.message : 'AI scan failed',
                details: (err && Array.isArray(err.allErrors)) ? err.allErrors.slice(0, 4) : []
            }, req);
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
