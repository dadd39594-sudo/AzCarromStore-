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
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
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
    if (azUserHits.size > 5000) azUserHits.clear();
    azUserHits.set(key, recent);
    return true;
}

function azStr(v, max) { return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max); }
function azNumOrNull(v) { return v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v); }

function azSanitizeAi(a) {
    const x = a && typeof a === 'object' ? a : {};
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
        worldRankRecord: x.worldRankRecord ? azStr(x.worldRankRecord, 40) : null,
        countryRankRecord: x.countryRankRecord ? azStr(x.countryRankRecord, 40) : null,
        scannedUid: x.scannedUid ? azStr(x.scannedUid, 30) : null,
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
    const logo = azStr(body.logo, 2000);
    const player = {
        uid,
        name,
        username: azStr(user.data.username || '@player', 40),
        carromUid: cuid,
        logo: /^(https:\/\/|data:image\/|images\/)/i.test(logo) ? logo : '',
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

async function azHandlePlayApi(req, res, pathname) {
    if (req.method !== 'POST') { sendJson(res, 405, { ok: false, error: 'Method not allowed' }); return; }
    try {
        const auth = String(req.headers.authorization || '');
        const m = auth.match(/^Bearer\s+(\S+)$/i);
        if (!m) throw new AzHttpError(401, 'Please sign in first.');
        const claims = await azVerifyIdToken(m[1]);
        const uid = claims.sub;
        const body = await readJsonBody(req, 64 * 1024).catch(() => { throw new AzHttpError(400, 'Invalid request.'); });
        const limits = { '/api/play/join': [20, 60000], '/api/play/vip': [10, 60000], '/api/play/referral': [5, 60000], '/api/play/delete-account': [3, 300000] };
        const lim = limits[pathname];
        if (!lim) throw new AzHttpError(404, 'Not found');
        if (!azUserAllowed(uid, pathname, lim[0], lim[1])) throw new AzHttpError(429, 'Too many requests. Please wait a moment.');
        let out;
        if (pathname === '/api/play/join') out = await azPlayJoin(uid, body);
        else if (pathname === '/api/play/vip') out = await azPlayVip(uid, body);
        else if (pathname === '/api/play/referral') out = await azPlayReferral(uid);
        else out = await azPlayDeleteAccount(uid);
        sendJson(res, 200, out);
    } catch (e) {
        const status = e instanceof AzHttpError ? e.status : 500;
        if (!(e instanceof AzHttpError)) console.error('play api error:', e && e.message);
        sendJson(res, status, { ok: false, error: e instanceof AzHttpError ? e.message : 'Server error. Please try again.' });
    }
}
// ===== end AZ_V221 =====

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

    if (pathname.startsWith('/api/play/')) {
        await azHandlePlayApi(req, res, pathname);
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
