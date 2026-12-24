(function () {
    // One game per copy of this script, so several boards on a page don't share a game.
    let chessGame = null;
    /**
     * BanterChess Unified Embed Script
     * Loads dependencies, initializes game logic, and renders the board in Banter.
     */

    // --- Configuration ---
    const config = {
        boardPosition: [0, 1.1, -2],
        boardRotation: [0, 0, 0],
        boardScale: [1, 1, 1],
        scoreboardPosition: [0, 1, 0], // UI panel, relative to the board centre
        scoreboardRotation: [0, 0, 0],
        scoreboardScale: [1, 1, 1], // 1 = normal size, 2 = twice as big
        instance: window.location.href.split('?')[0], // Default to current URL without query params to avoid mismatches
        hideUI: false,
        turnCooldown: 5, // Seconds before the same person can move for the other side; 0 = off
        lockTimeout: 90, // Inactivity timeout in seconds before an idle player's seat unlocks (0 = off)
        cullDistance: 20, // Metres beyond which the game objects are disabled/hidden for performance; 0 = off
        volume: 0.4, // Sound effect volume, 0-1; 0 = no sounds
        soundNear: 2.5, // Metres from the game where sounds are at full volume
        soundFar: 10, // Metres from the game where sounds fade out completely
        hideBoard: false,
        piecesOpacity: 1.0,
        lighting: 'lit',
        addLights: false
    };

    // Helper to parse Vector3 from string - now returns array [x,y,z]
    // Names can hold formatting tags (<color=...>): show the plain name
    const cleanName = n => String(n === undefined || n === null ? '' : n).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim() || 'Player';

    const parseVector3 = (str, defaultVal) => {
        if (!str) return defaultVal;
        const s = str.trim();
        if (/\s/.test(s)) {
            const parts = s.split(/\s+/).map(Number); // (any run of spaces between the numbers)
            if (parts.length === 3 && parts.slice(0, 3).every(Number.isFinite)) return [parts[0], parts[1], parts[2]];
        } else {
            const val = parseFloat(s);
            if (!isNaN(val)) return [val, val, val];
        }
        return defaultVal;
    };

    // Parse URL params or script attributes from this script tag immediately
    // If document.currentScript is null (e.g. dynamically appended or async execution),
    // find the script tag in the document referencing Test.js or Chess.js.
    const currentScript = document.currentScript || (() => {
        const scripts = Array.from(document.querySelectorAll('script'));
        return scripts.find(s => s.src && (/Test\.js/i.test(s.src) || /Chess\.js/i.test(s.src))) || null;
    })();
    const scriptSrc = currentScript ? currentScript.src : 'https://chess.firer.at/Chess.js';

    if (currentScript) {
        const getParam = (name, defaultValue) => {
            if (!currentScript) return defaultValue;
            
            const getFromURL = (key) => {
                try {
                    const base = typeof window !== 'undefined' ? window.location.href : 'http://localhost';
                    const url = new URL(currentScript.src, base);
                    const params = new URLSearchParams(url.search);
                    if (params.has(key)) return params.get(key);
                    const lowerKey = key.toLowerCase();
                    for (const [pKey, pVal] of params.entries()) {
                        if (pKey.toLowerCase() === lowerKey) {
                            return pVal;
                        }
                    }
                } catch (e) {}
                return null;
            };

            const getFromScriptTag = (key) => {
                try {
                    if (currentScript.hasAttribute(key)) {
                        return currentScript.getAttribute(key);
                    }
                    const lowerKey = key.toLowerCase();
                    if (currentScript.hasAttribute(lowerKey)) {
                        return currentScript.getAttribute(lowerKey);
                    }
                    const datasetKey = key.replace(/-([a-z])/g, (g) => g[1].toUpperCase());
                    if (currentScript.dataset && currentScript.dataset[datasetKey] !== undefined) {
                        return currentScript.dataset[datasetKey];
                    }
                } catch (e) {}
                return null;
            };

            const keys = [name];
            const aliases = {
                boardPosition: ['position', 'board-position'],
                boardRotation: ['rotation', 'board-rotation'],
                boardScale: ['scale', 'board-scale'],
                hideUI: ['hide-ui'],
                turnCooldown: ['turn-cooldown'],
                volume: ['sound-volume'],
                soundNear: ['sound-near'],
                soundFar: ['sound-far'],
                hideBoard: ['hide-board'],
                useCustomModels: ['use-custom-models'],
                addLights: ['add-lights'],
                useAOBaking: ['use-ao-baking'],
                boardSize: ['board-size'],
                piecesOpacity: ['pieces-opacity'],
                lockTimeout: ['lock-timeout', 'seat-timeout', 'idle-timeout'],
                cullDistance: ['cull-distance', 'renderDistance', 'render-distance', 'cull-dist'],
                scoreboardPosition: ['scoreboard-position', 'ui-position', 'panel-position'],
                scoreboardRotation: ['scoreboard-rotation', 'ui-rotation', 'panel-rotation'],
                scoreboardScale: ['scoreboard-scale', 'ui-scale', 'panel-scale']
            };

            if (aliases[name]) {
                aliases[name].forEach(alias => {
                    if (!keys.includes(alias)) keys.push(alias);
                });
            }

            for (const key of keys) {
                const val = getFromURL(key);
                if (val !== null && val.trim() !== '') return val.trim(); // (an empty setting keeps the default)
            }
            for (const key of keys) {
                const val = getFromScriptTag(key);
                if (val !== null && val.trim() !== '') return val.trim(); // (an empty setting keeps the default)
            }

            return defaultValue;
        };

        config.hideBoard = getParam('hideBoard', String(config.hideBoard)) === 'true';
        config.hideUI = getParam('hideUI', String(config.hideUI)) === 'true';
        config.turnCooldown = parseFloat(getParam('turnCooldown', String(config.turnCooldown)));
        if (isNaN(config.turnCooldown)) config.turnCooldown = 5;
        config.volume = parseFloat(getParam('volume', String(config.volume)));
        if (isNaN(config.volume)) config.volume = 0.4;
        config.soundNear = parseFloat(getParam('soundNear', String(config.soundNear)));
        if (isNaN(config.soundNear)) config.soundNear = 2.5;
        config.soundFar = parseFloat(getParam('soundFar', String(config.soundFar)));
        if (isNaN(config.soundFar)) config.soundFar = 10;
        config.instance = getParam('instance', config.instance);
        config.lighting = getParam('lighting', config.lighting);
        // 'lit' is a true/false switch (a checkbox in the snippet editor); it overrides 'lighting'.
        const litParam = getParam('lit', null);
        if (litParam !== null) config.lighting = litParam === 'true' ? 'lit' : 'unlit';
        config.addLights = getParam('addLights', String(config.addLights)) !== 'false';

        const opacityStr = getParam('piecesOpacity');
        if (opacityStr) {
            const opacity = parseFloat(opacityStr);
            if (!isNaN(opacity)) {
                config.piecesOpacity = Math.max(0, Math.min(1, opacity)); // Clamp between 0 and 1
            }
        }

        config.cullDistance = parseFloat(getParam('cullDistance', String(config.cullDistance)));
        if (isNaN(config.cullDistance)) config.cullDistance = 20;
        config.lockTimeout = parseFloat(getParam('lockTimeout', String(config.lockTimeout)));
        if (isNaN(config.lockTimeout)) config.lockTimeout = 90;

        // Store as arrays for now
        config.boardScale = parseVector3(getParam('boardScale'), config.boardScale);
        config.boardPosition = parseVector3(getParam('boardPosition'), config.boardPosition);
        config.boardRotation = parseVector3(getParam('boardRotation'), config.boardRotation);

        config.scoreboardPosition = parseVector3(getParam('scoreboardPosition'), config.scoreboardPosition);
        // 0 0 0 means automatic (the panel's default spot)
        if (config.scoreboardPosition && config.scoreboardPosition.every(n => n === 0)) config.scoreboardPosition = [0, 1, 0];
        config.scoreboardRotation = parseVector3(getParam('scoreboardRotation'), config.scoreboardRotation);
        config.scoreboardScale = parseVector3(getParam('scoreboardScale'), config.scoreboardScale);
    }

    // --- Dependency Loading ---
    const loadScript = (src, globalName) => {
        return new Promise((resolve, reject) => {
            // Helper to check if the global is ready (is a function if globalName is provided)
            const isGlobalReady = () => globalName ? (typeof window[globalName] === 'function') : true;

            // Case 1: Global is already available and ready.
            if (globalName && isGlobalReady()) {
                return resolve();
            }

            // Case 2: Script tag exists but global is missing or not ready.
            if (document.querySelector(`script[src="${src}"]`)) {
                if (!globalName) return resolve(); // No global to check, assume fine.

                // Poll for the global to become available and ready
                const maxAttempts = 50; // 5 seconds (100ms * 50)
                let attempts = 0;
                const interval = setInterval(() => {
                    attempts++;
                    if (isGlobalReady()) {
                        clearInterval(interval);
                        resolve();
                    } else if (attempts >= maxAttempts) {
                        clearInterval(interval);
                        reject(new Error(`Timeout waiting for global ${globalName} to be a function from ${src}`));
                    }
                }, 100);
                return;
            }

            // Case 3: Script tag does not exist. Load it.
            const s = document.createElement('script');
            s.src = src;
            s.onload = () => {
                // If we need a global, ensure it's there (rarely needs delay after onload for standard scripts)
                if (globalName && !isGlobalReady()) { // Check if not ready after onload
                    // Fallback polling just in case
                    const interval = setInterval(() => {
                         if (isGlobalReady()) { clearInterval(interval); resolve(); }
                    }, 50);
                } else {
                    resolve();
                }
            };
            s.onerror = reject;
            document.head.appendChild(s);
        });
    };

    // Loads chess.js (1.4.0, kept in this repo at js/chess.js next to Chess.js) as an ES module
    // and exposes its Chess export globally.
    const loadChessModule = async () => {
        const src = new URL('js/chess.js', scriptSrc || window.location.href).href;
        try {
            window.Chess = (await import(src)).Chess;
        } catch (e) {
            // e.g. the host doesn't send CORS headers for module scripts: fall back to the CDN copy.
            console.warn("Couldn't import the local chess.js, using the CDN copy:", e);
            window.Chess = (await import('https://cdn.jsdelivr.net/npm/chess.js@1.4.0/+esm')).Chess;
        }
    };

    // FireRat's shared (i) info button (credits, setup guide, donate). Optional: if it doesn't
    // load within a few seconds, the panel is built without it.
    const GAME_INFO_SRC = 'https://firer.at/donate/game-info.js';
    let gameInfoPromise = null;
    const loadGameInfo = () => {
        gameInfoPromise = gameInfoPromise || new Promise((resolve) => {
            if (window.FireGameInfo) return resolve(window.FireGameInfo);
            const s = document.createElement('script');
            s.src = GAME_INFO_SRC;
            s.onload = () => resolve(window.FireGameInfo || null);
            s.onerror = () => { console.warn('Chess: no info button (game-info.js did not load)'); resolve(null); };
            setTimeout(() => resolve(window.FireGameInfo || null), 5000);
            document.head.appendChild(s);
        });
        return gameInfoPromise;
    };

    const loadDependencies = async () => {
        loadGameInfo();
        const deps = [];
        // Load chess.js using the new module loader
        deps.push(loadChessModule());
        // If you have other non-module dependencies, you can add them here using loadScript
        // deps.push(loadScript('other-dependency.js', 'OtherGlobal'));
        await Promise.all(deps);
    };

    // --- Shared internet time ---
    // Players' clocks can be minutes apart, so times saved in the game (a turn's start, a deadline) can't be
    // compared with this device's clock directly. When the game loads it asks the internet for the time
    // (firer.at first, then public time servers) and netNow() is that time, kept running on a steady clock
    // (performance.now, which changing the device's clock doesn't move). If no source answers, netNow() is
    // this device's own clock and NET_TIME.synced stays false. A time saved in the game counts as internet
    // time only if it was saved with a matching internet-time copy beside it; anything else is timed from when this device first saw
    // it, as before. Every minute the steady clock is checked against the device's clock: if they have
    // drifted apart (the clock was changed, or the device slept), the time is asked for again, and until it
    // answers the game falls back to the device's clock. One check is shared by every FireRat game on the page.
    const NET_TIME = (() => {
        const w = typeof window !== 'undefined' ? window : {};
        if (w.__firerNetTime4) return w.__firerNetTime4;
        const mono = () => (typeof performance !== 'undefined' && typeof performance.now === 'function') ? performance.now() : Date.now();
        const clock = { synced: false, source: 'device', base: null, offset: 0, mono };
        const listeners = new Set();
        clock.onChange = fn => { listeners.add(fn); };
        const changed = () => { for (const fn of listeners) { try { fn(); } catch (e) { console.error(e); } } };
        w.__firerNetTime4 = clock;
        clock.now = () => clock.synced && clock.base ? clock.base.net + (mono() - clock.base.mono) : Date.now();
        // Asks one source; returns the internet time at the steady-clock moment the answer arrived (half the
        // round trip after the server read its clock).
        const ask = async (url, read) => {
            const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
            const timer = ctrl ? setTimeout(() => ctrl.abort(), 4000) : null;
            try {
                const m0 = mono();
                const res = await fetch(url, { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined });
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const server = await read(res);
                const m1 = mono();
                if (!Number.isFinite(server)) throw new Error('no time in the answer');
                return { net: server + (m1 - m0) / 2, mono: m1, wall: Date.now() };
            } finally { if (timer) clearTimeout(timer); }
        };
        const SOURCES = [
            // firer.at (GitHub Pages): its Date header, which a game can only read if the site lets other sites
            // see it (Access-Control-Expose-Headers: Date). It doesn't yet, so this is skipped quickly for now.
            ['firer.at', 'https://firer.at/', async r => { const d = r.headers.get('date'); return d ? Date.parse(d) + 500 : NaN; }], // whole seconds: +0.5 s on average
            // Public time servers that any website may ask (no key).
            ['timeapi.io', 'https://timeapi.io/api/time/current/zone?timeZone=UTC', async r => { const j = await r.json(); return Date.parse(String(j.dateTime).slice(0, 23) + 'Z'); }],
            ['utctime.app', 'https://utctime.app/api/now', async r => { const j = await r.json(); return Number(j.unix_ms); }],
            ['timezone.io', 'https://worldtime.timezone.io/api/timezone/Etc/UTC', async r => { const j = await r.json(); return Date.parse(j.utc_datetime); }],
            ['timeapi.io (again)', 'https://timeapi.io/api/time/current/zone?timeZone=UTC', async r => { const j = await r.json(); return Date.parse(String(j.dateTime).slice(0, 23) + 'Z'); }]
        ];
        const calibrate = async () => {
            if (typeof fetch !== 'function') return false;
            for (const [name, url, read] of SOURCES) {
                try {
                    const base = await ask(url, read);
                    if (Math.abs(base.net - base.wall) > 30 * 24 * 3600 * 1000) throw new Error('implausible time');
                    clock.base = base;
                    clock.offset = base.net - base.wall;
                    clock.synced = true;
                    clock.source = name;
                    console.log(`Internet time from ${name}: this device's clock is ${Math.round(-clock.offset)} ms off`);
                    return true;
                } catch (e) { console.warn(`Internet time from ${name} failed:`, e && e.message ? e.message : e); }
            }
            console.warn("No internet time: using this device's clock");
            return false;
        };
        let checking = true; // one lookup at a time, the first one included
        let failures = 0;
        const lookup = async () => {
            checking = true;
            const was = clock.synced;
            let ok = false;
            try { ok = await calibrate(); } finally { checking = false; }
            if (ok) failures = 0;
            else {
                clock.synced = false; // the old answer (if any) is dropped only now
                // Asked again after 1, 2, 4... minutes, at most every 10, by a timer of its own.
                failures++;
                setTimeout(() => { if (!checking && !clock.synced) lookup(); }, Math.min(600000, 60000 * 2 ** (failures - 1)));
            }
            if (was || clock.synced) changed();
            return ok;
        };
        clock.ready = lookup().then(ok => { if (!ok) changed(); return ok; });
        // While it has the time, every minute: has the device's clock drifted from the steady clock?
        setInterval(() => {
            if (checking || !clock.synced) return;
            const drift = Date.now() - (clock.base.wall + (mono() - clock.base.mono));
            if (Math.abs(drift) >= 2000) lookup();
        }, 60000);
        return clock;
    })();
    // This device's steady clock (ms), for timing things locally: changing the device's clock doesn't move it.
    const steadyNow = () => NET_TIME.mono();
    const netNow = () => Math.round(NET_TIME.now());

    // A saved FEN's en passant square is kept only if it can be real: empty, on the right rank, with the pawn
    // that just moved two squares in front of it. Otherwise it is cleared, so no capture is allowed from it.
    function sanitizeEp(fen) {
        const parts = typeof fen === 'string' ? fen.trim().split(/\s+/) : [];
        if (parts.length < 4 || parts[3] === '-') return fen;
        const rows = parts[0].split('/').map(r => r.replace(/\d/g, d => '.'.repeat(+d)));
        const at = (file, rank) => (rows[8 - rank] || '')[file] || '';
        const m = /^([a-h])([36])$/.exec(parts[3]);
        let ok = false;
        if (m && rows.length === 8) {
            const file = m[1].charCodeAt(0) - 97, rank = +m[2];
            const white = parts[1] === 'w';
            ok = rank === (white ? 6 : 3) && at(file, rank) === '.' && at(file, white ? 5 : 4) === (white ? 'p' : 'P') &&
                at(file, white ? 7 : 2) === '.';
        }
        if (ok) return fen;
        parts[3] = '-';
        return parts.join(' ');
    }

    // --- Game Logic (ChessGame) ---
    class ChessGame {
        constructor() {
            this.chess = new Chess();
            this.onGameOverCallback = null;
        }
        reset() { this.chess.reset(); }
        loadFen(fen) {
            try {
                return this.chess.load(sanitizeEp(fen)) !== false; // older chess.js returns false instead of throwing
            } catch (e) {
                console.error("Failed to load FEN:", fen, e);
                return false;
            }
        }
        makeMove(move) {
            try {
                const result = this.chess.move(move);
                if (result) {
                    this.lastMoveMade = result;
                    return true;
                }
            } catch (e) { console.warn("Invalid move:", move); }
            return false;
        }
        receiveMove(move) {
            let result = null;
            try { result = this.chess.move(move); } catch (e) { console.warn("Invalid move:", move); }
            if (result && this.onMoveCallback) this.onMoveCallback(result);
        }
        getFen() { return this.chess.fen(); }
        getMoves(square) { return this.chess.moves({ square: square, verbose: true }); }
    }

    // --- Banter Board Logic ---
    const COLORS = {
        white: '#EEEEEE', black: '#333333', selected: '#76F250', valid: '#50ABF2',
        highlight: '#E3C662', whitePiece: '#D4AF37', blackPiece: '#222222'
    };

    function hexToVector4(hex) {
        let c = hex.substring(1);
        if (c.length === 3) c = c.split('').map(x => x + x).join('');
        const num = parseInt(c, 16);
        return new BS.Vector4(((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255, 1);
    }

    function withTimeout(promise, ms, desc) {
        return Promise.race([
            promise,
            new Promise((_, reject) => setTimeout(() => reject(new Error(`Timeout after ${ms}ms: ${desc || ''}`)), ms))
        ]);
    }

    const STARTING_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

    const state = {
        tiles: {}, pieces: {}, selectedSquare: null,
        boardRoot: null, boardVisuals: null, piecesRoot: null,
        listenersSetup: false, tileSize: 0.5, boardSize: 8, offset: 0,
        ui: null,
        gameState: null,
        lastSpaceState: null
    };
    state.offset = (state.boardSize * state.tileSize) / 2 - (state.tileSize / 2);

    function getLocalUser() {
        const scene = BS.BanterScene.GetInstance();
        return scene && scene.localUser ? scene.localUser : null;
    }

    function isSpaceHost() {
        const scene = BS.BanterScene.GetInstance();
        if (!scene || !scene.localUser) return false;
        if (scene.space && scene.space.owner && String(scene.space.owner.uid) === String(scene.localUser.uid)) return true;
        if (scene.space && (scene.space.isHost || scene.space.isOwner)) return true;
        const uids = Object.keys(scene.users || {}).sort();
        return uids.length > 0 && String(uids[0]) === String(scene.localUser.uid);
    }

    function isPlayerPresent(uid) {
        if (!uid) return false;
        if (String(uid) === 'ai') return true; // the AI player is always here
        const scene = BS.BanterScene.GetInstance();
        if (!scene) return false;
        if (scene.localUser && String(scene.localUser.uid) === String(uid)) return true;
        if (scene.users && scene.users[uid]) return true;
        return false;
    }

    // A seat is idle when it is that side's turn and nothing has happened for lockTimeout seconds.
    // The player waiting for their opponent is never idle.
    // lastActionTime comes from the clock of whoever wrote it, and players' clocks can be minutes apart.
    // So its age is counted on this device's clock, from when this device first saw it.
    // noteAction is called whenever a state enters the game (loaded, received or written here);
    // actionAge only reads, and counts a timestamp this device hasn't noted yet as just seen.
    // Each timestamp keeps the time it was first seen, so going back to a saved state (after a lost
    // write) doesn't restart its idle timer.
    const actionSeen = new Map(); // ts -> when this device first saw it
    // The action last accepted from the space is kept apart from that bounded list, so our own writes
    // can't push it out: going back to it after a lost write keeps its idle time.
    let acceptedAction = { ts: null, at: 0 };
    // Keyed by the write (writeId); a state saved without one by when and what it saved.
    function actionKey(gs) {
        if (!gs || !gs.lastActionTime) return null;
        return gs.writeId ? `w:${gs.writeId}|${gs.lastActionTime}` : `t:${gs.lastActionTime}|${gs.fen || ''}`;
    }
    function noteAction(gs, accepted = false) {
        const ts = actionKey(gs);
        if (!ts) return;
        if (!actionSeen.has(ts)) {
            actionSeen.set(ts, acceptedAction.ts === ts ? acceptedAction.at : steadyNow());
            if (actionSeen.size > 20) actionSeen.delete(actionSeen.keys().next().value);
        }
        if (accepted && acceptedAction.ts !== ts) acceptedAction = { ts, at: actionSeen.get(ts) };
    }
    function actionAge(gs) {
        // Internet time, when lastActionTime was saved as one (netTime matches it) and this device has it too.
        if (NET_TIME.synced && gs && gs.lastActionTime > 0 && gs.netTime === gs.lastActionTime) return Math.max(0, netNow() - gs.lastActionTime);
        const ts = actionKey(gs);
        if (ts && ts === acceptedAction.ts) return steadyNow() - acceptedAction.at;
        return actionSeen.has(ts) ? steadyNow() - actionSeen.get(ts) : 0;
    }

    function isSeatIdle(player, side) {
        if (!player || player.ai || !config.lockTimeout || config.lockTimeout <= 0) return false;
        if (!chessGame || chessGame.chess.turn() !== side) return false;
        if (!state.gameState?.lastActionTime) return false;
        return actionAge(state.gameState) > (config.lockTimeout * 1000);
    }

    // Every write is marked, so we can tell if it never came back from the space: two people writing
    // at the same moment both write the whole state, and only the last write stays. A write is built
    // on state.lastSpaceState, so it carries the writeId of the state it was built on: when it comes
    // back it settles itself and the writes of ours it was built on, but not one that was replaced
    // by someone else's state before it was built.
    const sentWrites = [];
    const LOST = {
        move: "Your move didn't go through: someone else wrote at the same moment. Make it again",
        aimove: "The AI's move didn't go through. It will move again",
        seats: "Your seat change didn't go through. Try again",
        ai: "The VS AI change didn't go through. Press VS AI again",
        reset: "The reset didn't go through. Press RESET again"
    };
    function confirmWrite(gameState) {
        const id = gameState && gameState.writeId;
        if (!id) return;
        const hit = sentWrites.find(w => w.id === id);
        // (also a write of ours whose timer has run out, showing up late: see carried)
        const settled = new Set([id, ...(hit ? hit.covers : [])]);
        for (let k = sentWrites.length - 1; k >= 0; k--) {
            if (settled.has(sentWrites[k].id)) { clearTimeout(sentWrites[k].timer); sentWrites.splice(k, 1); }
        }
        // What those writes did is no longer reported with a newer write that carried it on.
        for (const w of sentWrites) if (w.carried) w.carried = w.carried.filter(([x]) => !settled.has(x));
    }
    function saveState(boardState, kind = 'move') {
        const builtOn = boardState.writeId;
        const base = builtOn ? sentWrites.find(w => w.id === builtOn) : null;
        const writeId = Math.random().toString(36).slice(2, 10);
        boardState.writeId = writeId;
        boardState.netTime = NET_TIME.synced ? boardState.lastActionTime : null; // equal to lastActionTime when that is internet time (see actionAge)
        const entry = { id: writeId, kind, covers: base ? [builtOn, ...base.covers] : [] };
        entry.timer = setTimeout(() => {
            const k = sentWrites.indexOf(entry);
            if (k < 0) return;
            sentWrites.splice(k, 1);
            // [write id, kind] of each thing this write did that hasn't shown up: its own and those carried on to it.
            const items = [[entry.id, kind], ...(entry.carried || [])];
            const kinds = [...new Set(items.map(([, x]) => x))];
            // A newer write of ours built on this one still carries it: that one decides (reported with it if lost,
            // and not once a state that has this write shows up).
            const heir = sentWrites.find(w => w.covers.includes(entry.id));
            if (heir) { heir.carried = [...(heir.carried || []), ...items]; return; }
            showTurnNotice(kinds.map(x => LOST[x] || LOST.move).join(' / '));
            if (!sentWrites.length) reloadFromSpace(); // the board was already changed here: show the saved game again
        }, 5000);
        sentWrites.push(entry);
        noteAction(boardState);
        state.lastSpaceState = boardState;
        state.gameState = boardState;
        const stateKey = 'chess_game_' + config.instance;
        BS.BanterScene.GetInstance().SetPublicSpaceProps({ [stateKey]: JSON.stringify(boardState) });
    }
    // Applies the game state saved in the space, as the space-state listener does.
    function applySpaceState(gameState) {
        // A record with no position can't be played: go back to the last one that loaded, or the start.
        if (!gameState || typeof gameState !== 'object' || !gameState.fen) {
            console.warn("Chess: saved state has no position", gameState);
            return fallBack(gameState);
        }
        state.gameState = gameState;
        state.lastSpaceState = gameState;
        noteAction(gameState); // accepted (its idle time kept) only once it has loaded, below
        confirmWrite(gameState);
        loadLastMove(gameState);
        if (gameState.fen === 'reset') {
            chessGame.reset();
            syncBoard();
            clearSelection();
        } else if (gameState.fen && !loadSavedGame(gameState)) {
            // The saved position won't load: go back to the last one that did, or the start.
            console.warn("Chess: saved position didn't load", gameState);
            return fallBack(gameState);
        } else {
            syncBoard();
        }
        noteAction(gameState, true);
        lastGoodState = gameState;
        updateModernUI();
        checkChessAI();
    }
    let lastGoodState = null; // the last saved state that loaded here (see applySpaceState)
    function fallBack(bad) {
        if (lastGoodState && lastGoodState !== bad) return applySpaceState(lastGoodState);
        return resetToStart();
    }
    // Back to the starting position, with nothing of a lost or unloadable write kept (its move, its seats,
    // its writeId), so the next write, such as a seat change, is built on the start.
    function resetToStart() {
        const start = { fen: 'reset', whitePlayer: null, blackPlayer: null, lastMove: null, moveSquares: null, pgn: null };
        state.gameState = start;
        state.lastSpaceState = start;
        loadLastMove(start);
        chessGame.reset();
        syncBoard();
        clearSelection();
        updateModernUI();
    }
    function reloadFromSpace() {
        const s = BS.BanterScene.GetInstance().spaceState;
        const key = 'chess_game_' + config.instance;
        const val = (s.public && s.public[key]) || (s.protected && s.protected[key]);
        if (!val) return resetToStart(); // nothing saved yet (the first move was the one lost)
        let saved;
        try { saved = JSON.parse(val); } catch (e) { console.error("Chess: saved state unreadable", e); return fallBack(null); }
        applySpaceState(saved);
    }

    const SOUND_FILES = { move: 3, capture: 2, castle: 1, check: 1, promote: 1, win: 1, draw: 1, reset: 1 };
    const MUTE_KEY = 'banterGames_muted_chess';
    const sounds = { files: SOUND_FILES, cache: {}, live: false, prev: null, prevKey: null, muted: false };
    try { sounds.muted = localStorage.getItem(MUTE_KEY) === '1'; } catch (e) { }

    // The board and its panel, built whenever the player comes near (see showGame).
    async function buildBoard() {
        state.boardRoot = await new BS.GameObject("ChessBoardRoot");

        // Transform
        let rootTrans = state.boardRoot.GetComponent(BS.ComponentType.Transform);
        if (!rootTrans) rootTrans = await state.boardRoot.AddComponent(new BS.Transform());

        // Apply Config
        rootTrans.position = config.boardPosition;
        rootTrans.localEulerAngles = config.boardRotation; // Apply Rotation
        rootTrans.localScale = config.boardScale;         // Apply Scale

        // Visuals container for 3D board geometry (frame, tiles, pieces, lights)
        state.boardVisuals = await new BS.GameObject("ChessBoardVisuals");
        await state.boardVisuals.SetParent(state.boardRoot, false);
        let visTrans = await state.boardVisuals.AddComponent(new BS.Transform());
        visTrans.localPosition = new BS.Vector3(0, 0, 0);
        visTrans.localEulerAngles = new BS.Vector3(0, 0, 0);
        visTrans.localScale = new BS.Vector3(1, 1, 1);

        // Add lights if we are using a lit shader and the user has not disabled them.
        if (config.lighting === 'lit' && config.addLights) {
            const lightGO = await new BS.GameObject("BanterChess_DirectionalLight");
            await lightGO.SetParent(state.boardVisuals, false);
            let lightTrans = await lightGO.AddComponent(new BS.Transform());
            lightTrans.localPosition = new BS.Vector3(0, 5, -5); // Above and behind the board from white's perspective
            lightTrans.localEulerAngles = new BS.Vector3(45, 0, 0); // Angled down

            // Add a directional light. BS.LightType.Directional is 1.
            await lightGO.AddComponent(new BS.Light(1, new BS.Vector4(1, 1, 1, 1), 1, 0.1));
        }

        // Modern UI Panel replaces old 3D box reset/turn buttons
        await buildModernUI();

        if (!config.hideBoard) await createBoardFrame();
        await generateTiles();
    }

    async function initializeBoard() {
        console.log("Chess: Setup Started with Config:", config);

        // Refresh the seats now and then, so idle and disconnected players show up.
        setInterval(updateModernUI, 10000);

        // Networking Setup & Initial Board Sync
        setupBanterStateListeners().catch(e => console.error("Chess: could not follow the saved game", e));

        // Build the board, now or once the local player comes near
        await startGame();
    }

    // A wooden frame round the squares, a little higher than them.
    async function createBoardFrame() {
        const span = state.boardSize * state.tileSize;
        const rail = 0.18;
        const edge = span / 2 + rail / 2;
        const bars = [
            [0, edge, span + rail * 2, rail], [0, -edge, span + rail * 2, rail],
            [edge, 0, rail, span], [-edge, 0, rail, span]
        ];
        for (let i = 0; i < bars.length; i++) {
            const [x, z, w, d] = bars[i];
            await createBanterObject(`Frame_${i}`, state.boardVisuals, new BS.Vector3(x, 0.01, z),
                '#4A2C16', BS.GeometryType.BoxGeometry, { width: w, height: 0.14, depth: d });
        }
    }

    // --- The bar under the panel, which moves it ---
    // The same code is in each of the board games, and works as the one under Fire-V-Player's playlist
    // panel. A click on the bar picks the panel up and takes it along until the next click puts it down:
    // - In VR it is held by the hand that clicked, as if on the end of its pointer.
    // - On desktop an invisible screen goes up just in front of the eyes, so the cursor is always on
    //   something that says where it is. The panel stays on the cursor's line, and the scroll wheel
    //   brings it closer or sends it further.
    // Each player moves only their own copy of the panel. It stays there until they reload the world.
    const MOVE_BAR = { width: 300, height: 40, gap: 4, idle: '#9a9aa0', hover: '#d8d8de', held: '#4CAF50' };

    // What every game in the world shares for this: where the head and hands are, the invisible screen,
    // and the one drag there can be at a time.
    function moveRig() {
        if (window.__firerMoveRig3) return window.__firerMoveRig3;
        const scene = BS.BanterScene.GetInstance();
        const PN = BS.PN || BS.PropertyName;
        const wait = ms => new Promise(r => setTimeout(r, ms));
        const v3 = p => Array.isArray(p) ? p.slice() : [p.x, p.y, p.z];
        const q4 = q => Array.isArray(q) ? q.slice() : [q.x, q.y, q.z, q.w];
        const add = (a, b) => a.map((v, i) => v + b[i]);
        const sub = (a, b) => a.map((v, i) => v - b[i]);
        // Rotations in Unity's convention: Euler degrees applied Z, then X, then Y.
        const qMul = (a, b) => [
            a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
            a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
            a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
            a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]
        ];
        const qInv = q => [-q[0], -q[1], -q[2], q[3]];
        const qRotate = (q, v) => qMul(qMul(q, [v[0], v[1], v[2], 0]), qInv(q)).slice(0, 3);
        const qEuler = e => {
            const ax = (i, deg) => { const q = [0, 0, 0, Math.cos(deg * Math.PI / 360)]; q[i] = Math.sin(deg * Math.PI / 360); return q; };
            return qMul(qMul(ax(1, e[1]), ax(0, e[0])), ax(2, e[2]));
        };
        const qToEuler = q => {
            const [x, y, z, w] = q, R = 180 / Math.PI;
            const sx = Math.max(-1, Math.min(1, 2 * (w * x - y * z)));
            if (Math.abs(sx) > 1 - 1e-9) return [Math.sign(sx) * 90, 2 * Math.atan2(y, w) * R, 0];
            return [Math.asin(sx) * R, Math.atan2(2 * (w * y + x * z), 1 - 2 * (x * x + y * y)) * R, Math.atan2(2 * (w * z + x * y), 1 - 2 * (x * x + z * z)) * R];
        };
        async function setLocal(go, pos, euler) {
            if (pos) {
                if (typeof go.SetLocalPosition === 'function') await go.SetLocalPosition(new BS.Vector3(...pos));
                else go.transform.localPosition = new BS.Vector3(...pos);
            }
            if (euler) {
                if (typeof go.SetLocalEulerAngles === 'function') await go.SetLocalEulerAngles(new BS.Vector3(...euler));
                else go.transform.localEulerAngles = new BS.Vector3(...euler);
            }
        }
        const rig = window.__firerMoveRig3 = { vr: null, drag: null, endedAt: 0, start, end, v3, qRotate, qInv, qEuler, setLocal };

        // --- Where the head and hands are, in the world ---
        // Empty objects on them, whose places Unity reports. The SDK drops attachments when the player
        // leaves, so they are made again when they come back.
        const poses = {}; // head, left, right: { pos, q }
        let markers = [], gen = 0, updateHead = null;
        const headPose = () => poses.head || updateHead;
        scene.On('pose-update', e => {
            const h = e && e.detail && e.detail.head;
            if (h && h.position && h.rotation) updateHead = { pos: v3(h.position), q: q4(h.rotation) };
        });
        function dropMarkers() {
            gen++;
            if (rig.drag) end(); // any drag, the desktop one too: its timer stops and its screen goes out of sight
            for (const go of markers) { try { go.Destroy(); } catch (e) { } }
            markers = [];
            for (const k of Object.keys(poses)) delete poses[k];
        }
        async function follow(part, attach) {
            const mine = gen;
            let go = null;
            try {
                go = await new BS.GameObject(`MoveBar_${part}`).Async();
                if (gen !== mine) { go.Destroy(); return; }
                markers.push(go);
                await attach(go);
                if (gen !== mine || typeof go.WatchTransform !== 'function' || !PN) return;
                await go.WatchTransform([PN.position, PN.rotation], t => {
                    if (gen === mine && t && t.position && t.rotation) poses[part] = { pos: v3(t.position), q: q4(t.rotation) };
                });
            } catch (e) { console.warn(`Move bar: could not follow the ${part}`, e); }
        }
        async function makeMarkers() {
            dropMarkers();
            const mine = gen;
            while (!scene.localUser || scene.localUser.uid === undefined) await wait(500);
            await wait(1000); // so the SDK is ready to attach
            if (gen !== mine) return;
            const uid = scene.localUser.uid;
            const LAP = BS.LegacyAttachmentPosition || {};
            const legacy = typeof scene.LegacyAttachObject === 'function';
            if (typeof BS.AttachedObject === 'function') {
                await follow('head', async go => {
                    const attached = await go.AddComponent(new BS.AttachedObject({ uid, avatarAttachmentPoint: BS.AvatarBoneName ? BS.AvatarBoneName.HEAD : 0 }));
                    await attached.Attach(uid);
                });
            } else if (legacy && LAP.HEAD !== undefined) await follow('head', go => scene.LegacyAttachObject(go, uid, LAP.HEAD));
            if (!rig.vr || !legacy) return;
            for (const [side, part] of [['left', LAP.LEFT_HAND !== undefined ? LAP.LEFT_HAND : 2], ['right', LAP.RIGHT_HAND !== undefined ? LAP.RIGHT_HAND : 3]]) {
                if (gen !== mine) return;
                await follow(side, go => scene.LegacyAttachObject(go, uid, part));
            }
        }
        scene.On('user-left', e => { if (e && e.detail && e.detail.isLocal) dropMarkers(); });
        scene.On('user-joined', e => { if (e && e.detail && e.detail.isLocal && !markers.length) setTimeout(() => { if (!markers.length) makeMarkers(); }, 5000); });

        // Which hand clicked: the client's trigger events say so. The holding hand's next press puts the
        // panel down, wherever it points.
        let trigger = null;
        scene.On('button-pressed', e => {
            const b = e && e.detail;
            if (!b || !BS.ButtonType || b.button !== BS.ButtonType.TRIGGER) return;
            const HS = BS.HandSide || {};
            const side = b.side === 'left' || (HS.LEFT !== undefined && b.side === HS.LEFT) ? 'left'
                : b.side === 'right' || (HS.RIGHT !== undefined && b.side === HS.RIGHT) ? 'right' : null;
            if (!side) return;
            trigger = { side, at: Date.now() };
            if (rig.drag && rig.drag.hand === side && Date.now() - rig.drag.at > 400) end();
        });
        // The hand whose trigger just went down, else the one pointing most nearly at `grab`.
        function pickHand(grab, pressed, at) {
            if (pressed && at - pressed.at < 800) return poses[pressed.side] ? pressed.side : null;
            let best = null, bestDot = -2;
            for (const side of ['left', 'right']) {
                const h = poses[side];
                if (!h) continue;
                const f = qRotate(h.q, [0, 0, 1]), v = sub(grab, h.pos);
                const dot = (f[0] * v[0] + f[1] * v[1] + f[2] * v[2]) / (Math.hypot(...v) || 1);
                if (dot > bestDot) { bestDot = dot; best = side; }
            }
            return best;
        }

        // --- Dragging ---
        // `bar`: { place, toWorld, toLocal, mover, metresPerPx, dropM, showGrip } (see addMoveBar).
        let writes = Promise.resolve(); // the drag's writes still on their way
        // The panel turns to face the player (its billboard): its turn about the vertical, seen from `head`.
        const facing = (pos, head) => {
            const x = pos[0] - head[0], z = pos[2] - head[2];
            return qEuler([0, Math.hypot(x, z) > 0.05 ? Math.atan2(x, z) * 180 / Math.PI : 0, 0]);
        };
        function start(bar, e) {
            if (rig.drag) return;
            const d = rig.drag = { bar, at: Date.now(), trigger, busy: true, from: bar.place.slice() };
            bar.showGrip();
            writes = writes.then(() => begin(d, e)).catch(err => {
                console.warn('Move bar: could not pick the panel up', err);
                if (rig.drag === d) end();
            }).then(() => { d.busy = false; });
        }
        function begin(d, e) {
            if (rig.drag !== d) return;
            const { bar } = d, head = headPose();
            if (!head) { end(); return; } // not known yet
            const centre = bar.toWorld(bar.place);
            // The point on the bar that was clicked, from the panel's middle.
            const x = e && Number(e.clientX);
            const px = e && e.clientX != null && Number.isFinite(x) ? Math.max(0, Math.min(MOVE_BAR.width, x)) : MOVE_BAR.width / 2;
            d.grabOff = [(px - MOVE_BAR.width / 2) * bar.metresPerPx, -bar.dropM, 0];
            const grab = add(centre, d.bar.offset(facing(centre, head.pos), d.grabOff));
            d.hand = rig.vr ? pickHand(grab, d.trigger, d.at) : null;
            if (d.hand) {
                const h = poses[d.hand];
                d.local = qRotate(qInv(h.q), sub(grab, h.pos));
            } else {
                const v = sub(grab, head.pos), len = Math.hypot(...v);
                d.dist = len > 1e-6 ? len : 0.3;
                d.dir = len > 1e-6 ? qRotate(qInv(head.q), v.map(c => c / len)) : [0, 0, 1];
                makeScreen().catch(err => console.warn('Move bar: could not make the drag screen', err));
            }
            d.centre = centre;
            d.timer = setInterval(() => tick(d), 33);
        }
        // Puts the panel where the hand or the cursor's line has it now. One round of writes at a time.
        function tick(d) {
            const head = headPose();
            if (rig.drag !== d || d.busy || !head) return;
            let target, plane = null;
            if (d.hand) {
                const h = poses[d.hand];
                if (!h) return;
                target = add(h.pos, qRotate(h.q, d.local));
            } else {
                target = add(head.pos, qRotate(head.q, d.dir).map(c => c * d.dist));
                // The invisible screen stays just in front of the eyes, square to them.
                if (screen) plane = { pos: add(head.pos, qRotate(head.q, [0, 0, SCREEN.depth])), q: head.q, head };
            }
            // Where the panel's middle goes so that the clicked point is at `target`, once it has turned to
            // face the player from there.
            let centre = d.centre;
            // Right above or below the head (about the grab point's distance from the panel's middle, or nearer)
            // the turn to face the player swings round, so the middle has no steady place: it keeps the last one
            // across and only follows up and down.
            const across = Math.hypot(target[0] - head.pos[0], target[2] - head.pos[2]);
            const off = d.bar.offset(facing(d.centre, head.pos), d.grabOff);
            if (across <= Math.hypot(off[0], off[2]) + 0.1) centre = [d.centre[0], target[1] - off[1], d.centre[2]];
            else for (let i = 0; i < 6; i++) centre = sub(target, d.bar.offset(facing(centre, head.pos), d.grabOff));
            const jobs = [];
            if (d.failed || Math.hypot(...sub(centre, d.centre)) >= 0.002) {
                const local = d.bar.toLocal(centre);
                jobs.push(setLocal(d.bar.mover, local).then(() => {
                    d.failed = false;
                    d.centre = centre;
                    if (!d.cancelled) d.bar.place.splice(0, 3, ...local);
                }, () => { d.failed = true; }));
            }
            // The screen's place is used for the cursor only once Unity has taken it.
            if (plane) jobs.push(setLocal(screen, plane.pos, qToEuler(plane.q)).then(() => { d.plane = plane; }, () => { d.plane = null; }));
            if (!jobs.length) return;
            d.busy = true;
            writes = Promise.all(jobs).then(() => { d.busy = false; });
        }
        // Puts the panel down; with `cancel`, back where it was picked up (for when it is next built).
        function end(cancel) {
            const d = rig.drag;
            if (!d) return;
            rig.drag = null;
            rig.endedAt = Date.now();
            clearInterval(d.timer);
            d.bar.showGrip();
            if (cancel) {
                d.cancelled = true;
                d.bar.place.splice(0, 3, ...d.from);
            }
            // The screen goes out of sight after the writes still on their way, unless another drag has it.
            writes = writes.then(async () => {
                const gone = screen;
                if (!gone || (rig.drag && !rig.drag.hand)) return;
                try { await setLocal(gone, [0, -1000, 0]); } catch (e) {
                    // It can't be left in front of the eyes, catching clicks: the next drag makes a new one.
                    screen = null;
                    try { gone.Destroy(); } catch (err) { }
                }
            });
        }

        // --- The invisible screen for desktop ---
        // `px` pixels and `width` metres wide, `depth` metres from the eyes: the cursor can't leave it.
        const SCREEN = { px: 512, width: 3, depth: 0.3 };
        let screen = null, making = false;
        async function makeScreen() {
            if (screen || making) return;
            making = true;
            let go = null;
            try {
                const k = SCREEN.width / (SCREEN.px / 100); // a UI is 100 pixels per metre at scale 1
                go = await new BS.GameObject({ name: 'MoveBar_Screen', localPosition: new BS.Vector3(0, -1000, 0), localScale: new BS.Vector3(k, k, k) }).Async();
                const UI = BS.BanterUI || BS.UI;
                const ui = await go.AddComponent(new UI(new BS.Vector2(SCREEN.px, SCREEN.px), false));
                if (typeof ui.SetBackgroundColor === 'function') ui.SetBackgroundColor(new BS.Vector4(0, 0, 0, 0));
                const el = ui.CreateVisualElement();
                await el.Async();
                // All but invisible: still something for the pointer to land on.
                el.SetStyles({ width: '100%', height: '100%', backgroundColor: 'rgba(0, 0, 0, 0.01)' });
                const m = SCREEN.width / SCREEN.px;
                el.OnMouseMove(e => {
                    const d = rig.drag, p = d && d.plane;
                    const x = e ? Number(e.clientX) : NaN, y = e ? Number(e.clientY) : NaN;
                    if (!p || d.hand || !Number.isFinite(x) || !Number.isFinite(y)) return;
                    // The cursor's place in the world, then as a line from the eyes.
                    const at = add(p.pos, qRotate(p.q, [(x - SCREEN.px / 2) * m, -(y - SCREEN.px / 2) * m, 0]));
                    const v = sub(at, p.head.pos), len = Math.hypot(...v);
                    if (len > 1e-6) d.dir = qRotate(qInv(p.head.q), v.map(c => c / len));
                });
                // The next click, wherever the cursor is, puts the panel down.
                el.OnMouseDown(e => {
                    if (e && e.button) return;
                    if (rig.drag && !rig.drag.hand && Date.now() - rig.drag.at > 300) end();
                });
                if (typeof el.OnWheel === 'function') el.OnWheel(e => {
                    const d = rig.drag, dy = e ? Number(e.deltaY) : 0;
                    if (d && !d.hand && dy) d.dist = Math.max(0.4, Math.min(15, d.dist * Math.pow(1.1, -Math.sign(dy))));
                });
                screen = go;
            } catch (err) {
                if (go) { try { go.Destroy(); } catch (e) { } }
                throw err;
            } finally { making = false; }
        }

        (async () => {
            // A standalone headset is always in VR; anything else is asked.
            if (/Quest|OculusBrowser|Pico/i.test(navigator.userAgent || '')) rig.vr = true;
            else if (typeof scene.IsVR !== 'function') rig.vr = true; // an older client: follows the hands if it has them
            else rig.vr = (await Promise.race([scene.IsVR(), wait(3000)]).catch(() => true)) !== false;
            makeMarkers().catch(e => console.warn('Move bar: could not follow the player', e));
            if (!rig.vr) await makeScreen(); // now, so the first drag follows the cursor straight away
        })().catch(e => console.warn('Move bar: could not set up', e));
        return rig;
    }

    // Puts the bar under a panel.
    //   mover: the object that holds the panel and turns to face the player. The bar goes in it beside the
    //          panel, as a UI inside another UI's object doesn't show.
    //   place: [x, y, z], where the mover is in the board's root. Kept up to date as the panel is moved.
    //   scale: the mover's scale, [x, y, z];  panelHeight: the panel's height in pixels
    async function addMoveBar({ title, mover, place, scale, panelHeight }) {
        const rig = moveRig();
        const boardPos = rig.v3(config.boardPosition), boardQ = rig.qEuler(rig.v3(config.boardRotation));
        const boardScale = rig.v3(config.boardScale).map(n => n || 1);
        const drop = (panelHeight + MOVE_BAR.height) / 200 + MOVE_BAR.gap / 100; // a UI is 100 pixels per metre at scale 1
        let obj = null, rootEl = null, grip = null;
        try {
            obj = await new BS.GameObject({
                name: title + '_MoveBar',
                parent: mover,
                localPosition: new BS.Vector3(0, -drop, 0),
                localEulerAngles: new BS.Vector3(0, 0, 0),
                localScale: new BS.Vector3(1, 1, 1)
            }).Async();
            const ui = await obj.AddComponent(new BS.BanterUI(new BS.Vector2(MOVE_BAR.width, MOVE_BAR.height), false));
            if (typeof ui.SetBackgroundColor === 'function') ui.SetBackgroundColor(new BS.Vector4(0, 0, 0, 0));
            rootEl = ui.CreateVisualElement();
            await rootEl.Async();
            const clear = { backgroundColor: 'rgba(0, 0, 0, 0)' };
            // A grey pill. The bar around it is clear, but still there to point at, so it's easy to hit.
            rootEl.SetStyles({ ...clear, display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', width: '100%', height: '100%' });
            if (rootEl.parent && rootEl.parent.SetStyles) rootEl.parent.SetStyles(clear);
            grip = ui.CreateVisualElement(rootEl);
            await grip.Async();
            grip.SetStyles({ width: '230px', height: '14px', borderRadius: '7px', backgroundColor: MOVE_BAR.idle });
        } catch (err) {
            // What was made of it goes (its elements first, as for the panel), so a failed bar leaves nothing behind.
            for (const x of [grip, rootEl, obj]) { if (x) { try { x.Destroy(); } catch (e) { } } }
            throw err;
        }
        let hover = false;
        const bar = {
            mover, place,
            // In the panel's own metres (its scale only): offset() then turns them and applies the board's scale,
            // in that order, as Unity shows the panel (it turns before the board's scale is applied).
            metresPerPx: Math.abs(scale[0]) / 100,
            dropM: drop * Math.abs(scale[1]),
            offset: (q, u) => rig.qRotate(boardQ, rig.qRotate(rig.qInv(boardQ), rig.qRotate(q, u)).map((v, i) => v * boardScale[i])),
            toWorld: p => rig.qRotate(boardQ, p.map((v, i) => v * boardScale[i])).map((v, i) => v + boardPos[i]),
            toLocal: p => rig.qRotate(rig.qInv(boardQ), p.map((v, i) => v - boardPos[i])).map((v, i) => v / boardScale[i]),
            // Green while the panel is held, lighter under the pointer, else grey.
            showGrip: () => {
                const held = rig.drag && rig.drag.bar === bar;
                try { grip.SetStyles({ backgroundColor: held ? MOVE_BAR.held : hover ? MOVE_BAR.hover : MOVE_BAR.idle }); } catch (e) { }
            },
            // Before the panel is deleted. A panel still held then goes back to where it was picked up.
            remove: () => {
                if (rig.drag && rig.drag.bar === bar) rig.end(true);
                try { rootEl.Destroy(); } catch (e) { console.warn(title + ': could not delete the move bar', e); }
            }
        };
        if (typeof rootEl.OnMouseDown === 'function') {
            rootEl.OnMouseDown(e => {
                if (e && e.button) return; // the main button / trigger only
                if (Date.now() - rig.endedAt < 400) return; // the click that just put it down
                if (rig.drag) rig.end();
                else rig.start(bar, e);
            });
            rootEl.OnMouseEnter(() => { hover = true; bar.showGrip(); });
            rootEl.OnMouseLeave(() => { hover = false; bar.showGrip(); });
        }
        return bar;
    }

    // --- Modern UI Panel (BanterUI) & Game Controls ---
    // The piece a pawn promotes to: q, r, b or n. Set with the PROMOTE button.
    let promoteTo = 'q';
    const PROMOTE_NAMES = { q: 'QUEEN', r: 'ROOK', b: 'BISHOP', n: 'KNIGHT' };
    const promoteText = () => `PROMOTE: ${promoteTo.toUpperCase()}`;

    async function buildModernUI() {
        if (config.hideUI) return;

        const v3 = a => Array.isArray(a) ? new BS.Vector3(...a) : a;
        let uiPos = config.scoreboardPosition ? v3(config.scoreboardPosition) : new BS.Vector3(0, 1, 0);
        if (!uiPos || (uiPos.x === 0 && uiPos.y === 0 && uiPos.z === 0)) {
            uiPos = new BS.Vector3(0, 1, 0);
        }
        const uiRot = config.scoreboardRotation ? v3(config.scoreboardRotation) : new BS.Vector3(0, 0, 0);

        // scoreboardScale multiplies the panel's normal size, so 1 is the default and 2 is twice as big.
        const UI_BASE_SCALE = 0.24;
        const rawScale = config.scoreboardScale ? v3(config.scoreboardScale) : new BS.Vector3(1, 1, 1);
        const uiScale = new BS.Vector3(UI_BASE_SCALE * rawScale.x, UI_BASE_SCALE * rawScale.y, UI_BASE_SCALE * rawScale.z);

        // Where the panel is: its own place, or wherever this player has moved it (see addMoveBar).
        if (!state.panelPlace) state.panelPlace = [uiPos.x, uiPos.y, uiPos.z];
        // The mover holds the panel and the bar under it, and turns to face the player.
        const mover = await new BS.GameObject({
            name: "Chess_CentralUIMover",
            parent: state.boardRoot,
            localPosition: v3(state.panelPlace),
            localEulerAngles: uiRot,
            localScale: uiScale
        }).Async();
        const uiObj = await new BS.GameObject({
            name: "Chess_CentralUI",
            parent: mover,
            localPosition: new BS.Vector3(0, 0, 0),
            localEulerAngles: new BS.Vector3(0, 0, 0),
            localScale: new BS.Vector3(1, 1, 1)
        }).Async();

        let t = uiObj.GetComponent(BS.ComponentType.Transform);
        if (!t) t = await uiObj.AddComponent(new BS.Transform());

        let billboard = await mover.AddComponent(new BS.BanterBillboard({ smoothing: 1, enableXAxis: false, enableYAxis: true }));
        billboard.enableXAxis = false;

        const panel = await uiObj.AddComponent(new BS.BanterUI(new BS.Vector2(650, 270), false));
        const rootEl = state.panelRootEl = panel.CreateVisualElement();
        await rootEl.Async();

        rootEl.SetStyles({
            backgroundColor: 'rgba(15, 18, 26, 0.94)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingTop: '14px',
            paddingBottom: '14px',
            paddingLeft: '18px',
            paddingRight: '18px',
            borderRadius: '16px',
            borderWidth: '3px',
            borderColor: 'rgba(80, 95, 125, 0.85)',
            width: '100%',
            height: '100%'
        });

        if (rootEl.parent && rootEl.parent.SetStyles) {
            rootEl.parent.SetStyles({ backgroundColor: 'rgba(0, 0, 0, 0)' });
        }

        // Header Row: Title, Turn Status, Mute Button
        const headerRow = panel.CreateVisualElement(rootEl);
        await headerRow.Async();
        headerRow.SetStyles({
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%',
            marginBottom: '4px',
            backgroundColor: 'rgba(0,0,0,0)'
        });

        const title = panel.CreateLabel(undefined, headerRow);
        await title.Async();
        title.text = "CHESS";
        title.SetStyles({
            color: '#f0f0f0',
            fontSize: '26px',
            fontWeight: 'bold',
            backgroundColor: 'rgba(0,0,0,0)',
            marginRight: '10px'
        });

        const statusLabel = panel.CreateLabel(undefined, headerRow);
        await statusLabel.Async();
        statusLabel.text = turnStatusText();
        statusLabel.SetStyles({
            color: '#ffcc00',
            fontSize: '24px',
            fontWeight: 'bold',
            textAlign: 'center',
            flexGrow: '1',
            backgroundColor: 'rgba(0,0,0,0)'
        });

        // The (i) button, before the mute button.
        const gameInfo = await loadGameInfo();
        if (gameInfo) {
            try {
                const bs = config.boardScale;
                state.info = await gameInfo.attach({
                    panel, root: rootEl, header: headerRow, anchor: uiObj,
                    anchorScale: uiScale.x * (bs && bs.x ? Math.abs(bs.x) : 1),
                    mount: { parent: state.boardRoot, position: state.panelPlace, parentScale: bs && bs.x ? Math.abs(bs.x) : 1 },
                    game: 'Chess', guideUrl: 'https://chess.firer.at/'
                });
            } catch (e) { console.log('Chess: could not add the info button: ' + (e && e.message || e)); }
        }

        const muteBtn = panel.CreateButton(headerRow);
        await muteBtn.Async();
        if (muteBtn.parent && muteBtn.parent.SetStyles) {
            muteBtn.parent.SetStyles({ backgroundColor: 'rgba(0,0,0,0)', backgroundImage: 'none' });
        }
        muteBtn.text = sounds.muted ? "🔇" : "🔊";
        muteBtn.SetStyles({
            backgroundColor: '#37474f',
            color: 'white',
            fontSize: '20px',
            paddingTop: '6px',
            paddingBottom: '6px',
            paddingLeft: '14px',
            paddingRight: '14px',
            borderRadius: '8px',
            borderWidth: '0px',
            backgroundImage: 'none'
        });
        const handleMuteToggle = () => {
            sounds.muted = !sounds.muted;
            try { localStorage.setItem(MUTE_KEY, sounds.muted ? '1' : '0'); } catch (e) {}
            muteBtn.text = sounds.muted ? "🔇" : "🔊";
        };
        if (typeof muteBtn.OnClick === 'function') muteBtn.OnClick(handleMuteToggle);
        else if (typeof muteBtn.On === 'function') muteBtn.On('click', handleMuteToggle);

        // Seats Row: White & Black Player Seats
        const seatsRow = panel.CreateVisualElement(rootEl);
        await seatsRow.Async();
        seatsRow.SetStyles({
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%',
            marginTop: '6px',
            marginBottom: '6px',
            backgroundColor: 'rgba(0,0,0,0)'
        });

        const createSeatBtn = async (parent, text, color, textColor, handler) => {
            const btn = panel.CreateButton(parent);
            await btn.Async();
            if (btn.parent && btn.parent.SetStyles) {
                btn.parent.SetStyles({ backgroundColor: 'rgba(0,0,0,0)', backgroundImage: 'none' });
            }
            btn.text = text;
            btn.SetStyles({
                backgroundColor: color,
                color: textColor || 'white',
                fontSize: '20px',
                fontWeight: 'bold',
                paddingTop: '10px',
                paddingBottom: '10px',
                paddingLeft: '14px',
                paddingRight: '14px',
                borderRadius: '8px',
                borderWidth: '2px',
                borderColor: '#666666',
                backgroundImage: 'none',
                flexGrow: '1',
                marginRight: '6px',
                marginLeft: '6px'
            });
            if (typeof btn.OnClick === 'function') btn.OnClick(handler);
            else if (typeof btn.On === 'function') btn.On('click', handler);
            return btn;
        };

        const whiteSeatBtn = await createSeatBtn(seatsRow, "WHITE: [CLAIM]", '#ffffff', '#111111', () => handleWhiteSeatClick());
        const blackSeatBtn = await createSeatBtn(seatsRow, "BLACK: [CLAIM]", '#262626', '#ffffff', () => handleBlackSeatClick());

        // Actions Row: Reset Button & Notice Label
        const actionsRow = panel.CreateVisualElement(rootEl);
        await actionsRow.Async();
        actionsRow.SetStyles({
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%',
            backgroundColor: 'rgba(0,0,0,0)'
        });

        const resetBtn = panel.CreateButton(actionsRow);
        await resetBtn.Async();
        if (resetBtn.parent && resetBtn.parent.SetStyles) {
            resetBtn.parent.SetStyles({ backgroundColor: 'rgba(0,0,0,0)', backgroundImage: 'none' });
        }
        resetBtn.text = "RESET GAME";
        resetBtn.SetStyles({
            backgroundColor: '#c62828',
            color: 'white',
            fontSize: '18px',
            fontWeight: 'bold',
            paddingTop: '8px',
            paddingBottom: '8px',
            paddingLeft: '22px',
            paddingRight: '22px',
            borderRadius: '8px',
            borderWidth: '0px',
            backgroundImage: 'none',
            marginRight: '12px'
        });
        const handleResetAction = () => handleResetClick();
        if (typeof resetBtn.OnClick === 'function') resetBtn.OnClick(handleResetAction);
        else if (typeof resetBtn.On === 'function') resetBtn.On('click', handleResetAction);

        const aiBtn = panel.CreateButton(actionsRow);
        await aiBtn.Async();
        if (aiBtn.parent && aiBtn.parent.SetStyles) {
            aiBtn.parent.SetStyles({ backgroundColor: 'rgba(0,0,0,0)', backgroundImage: 'none' });
        }
        aiBtn.text = "VS AI";
        aiBtn.SetStyles({
            backgroundColor: '#6a1b9a', color: 'white', fontSize: '18px', fontWeight: 'bold',
            paddingTop: '8px', paddingBottom: '8px', paddingLeft: '18px', paddingRight: '18px',
            borderRadius: '8px', borderWidth: '0px', backgroundImage: 'none', marginRight: '12px'
        });
        const handleAIAction = () => { try { handleAIClick(); } catch (e) { console.error("Chess: AI button error", e); } };
        if (typeof aiBtn.OnClick === 'function') aiBtn.OnClick(handleAIAction);
        else if (typeof aiBtn.On === 'function') aiBtn.On('click', handleAIAction);

        // Which piece your pawns become when they reach the far rank (each player sets their own).
        const promoteBtn = panel.CreateButton(actionsRow);
        await promoteBtn.Async();
        if (promoteBtn.parent && promoteBtn.parent.SetStyles) {
            promoteBtn.parent.SetStyles({ backgroundColor: 'rgba(0,0,0,0)', backgroundImage: 'none' });
        }
        promoteBtn.text = promoteText();
        promoteBtn.SetStyles({
            backgroundColor: '#00695c', color: 'white', fontSize: '18px', fontWeight: 'bold',
            paddingTop: '8px', paddingBottom: '8px', paddingLeft: '14px', paddingRight: '14px',
            borderRadius: '8px', borderWidth: '0px', backgroundImage: 'none', marginRight: '12px'
        });
        const handlePromoteAction = () => {
            const order = ['q', 'r', 'b', 'n'];
            promoteTo = order[(order.indexOf(promoteTo) + 1) % order.length];
            promoteBtn.text = promoteText();
            showTurnNotice(`Pawns now promote to a ${PROMOTE_NAMES[promoteTo].toLowerCase()}`);
        };
        if (typeof promoteBtn.OnClick === 'function') promoteBtn.OnClick(handlePromoteAction);
        else if (typeof promoteBtn.On === 'function') promoteBtn.On('click', handlePromoteAction);

        // Notice / Feedback Label
        const noticeLabel = panel.CreateLabel(undefined, actionsRow);
        await noticeLabel.Async();
        noticeLabel.text = "";
        noticeLabel.SetStyles({
            color: '#ff7043',
            fontSize: '15px',
            textAlign: 'left',
            flexGrow: '1',
            minHeight: '20px',
            backgroundColor: 'rgba(0,0,0,0)'
        });

        state.ui = {
            obj: uiObj,
            transform: t,
            panel,
            rootEl,
            statusLabel,
            whiteSeatBtn,
            blackSeatBtn,
            resetBtn,
            aiBtn,
            muteBtn,
            noticeLabel,
            savedPos: uiPos,
            savedScale: uiScale
        };

        updateModernUI();

        // The panel works without its bar, so a bar that fails is tried again on its own (a few times, while
        // this panel is still up) rather than failing the panel.
        const panelObj = state.ui.obj;
        const addBar = async tries => {
            try {
                const bar = await addMoveBar({ title: 'Chess', mover, place: state.panelPlace, scale: [uiScale.x, uiScale.y, uiScale.z], panelHeight: 270 });
                if (!state.ui || state.ui.obj !== panelObj) { bar.remove(); return; } // the panel was deleted meanwhile
                state.moveBar = bar;
            } catch (e) {
                console.warn("Chess: could not add the bar that moves the panel", e);
                if (tries > 1) setTimeout(() => { if (state.ui && state.ui.obj === panelObj && !state.moveBar) addBar(tries - 1); }, 10000);
            }
        };
        await addBar(3);
    }

    function updateModernUI() {
        if (!state.ui || !state.ui.statusLabel || isCulled) return;

        state.ui.statusLabel.text = turnStatusText();

        const local = getLocalUser();
        const localUidStr = local && local.uid !== undefined ? String(local.uid) : null;
        const white = state.gameState?.whitePlayer;
        const black = state.gameState?.blackPlayer;
        const currentTurn = chessGame ? chessGame.chess.turn() : 'w';

        if (state.ui.whiteSeatBtn) {
            const whitePresent = white ? isPlayerPresent(white.uid) : false;
            const whiteIdle = white ? isSeatIdle(white, 'w') : false;

            if (!white) {
                state.ui.whiteSeatBtn.text = "WHITE: [CLAIM]";
                state.ui.whiteSeatBtn.SetStyles({
                    backgroundColor: '#ffffff',
                    color: '#111111',
                    borderColor: currentTurn === 'w' ? '#4CAF50' : '#888888',
                    borderWidth: currentTurn === 'w' ? '3px' : '2px'
                });
            } else if (white.ai) {
                state.ui.whiteSeatBtn.text = `WHITE: ${white.name} [TAKE]`;
                state.ui.whiteSeatBtn.SetStyles({
                    backgroundColor: '#ede7f6',
                    color: '#4a148c',
                    borderColor: currentTurn === 'w' ? '#4CAF50' : '#7e57c2',
                    borderWidth: currentTurn === 'w' ? '3px' : '2px'
                });
            } else if (localUidStr && String(white.uid) === localUidStr) {
                state.ui.whiteSeatBtn.text = `WHITE: YOU (${white.name}) [LEAVE]`;
                state.ui.whiteSeatBtn.SetStyles({
                    backgroundColor: '#e8f5e9',
                    color: '#111111',
                    borderColor: currentTurn === 'w' ? '#4CAF50' : '#2e7d32',
                    borderWidth: currentTurn === 'w' ? '3px' : '2px'
                });
            } else if (!whitePresent) {
                state.ui.whiteSeatBtn.text = "WHITE: Disconnected [RECLAIM]";
                state.ui.whiteSeatBtn.SetStyles({
                    backgroundColor: '#ffebee',
                    color: '#c62828',
                    borderColor: '#e57373',
                    borderWidth: '2px'
                });
            } else if (whiteIdle && currentTurn === 'w') {
                state.ui.whiteSeatBtn.text = `WHITE: ${white.name} (Idle) [RECLAIM]`;
                state.ui.whiteSeatBtn.SetStyles({
                    backgroundColor: '#fff8e1',
                    color: '#f57f17',
                    borderColor: '#ffb300',
                    borderWidth: '2px'
                });
            } else {
                state.ui.whiteSeatBtn.text = `WHITE: ${white.name}`;
                state.ui.whiteSeatBtn.SetStyles({
                    backgroundColor: '#eeeeee',
                    color: '#333333',
                    borderColor: currentTurn === 'w' ? '#4CAF50' : '#888888',
                    borderWidth: currentTurn === 'w' ? '3px' : '2px'
                });
            }
        }

        if (state.ui.blackSeatBtn) {
            const blackPresent = black ? isPlayerPresent(black.uid) : false;
            const blackIdle = black ? isSeatIdle(black, 'b') : false;

            if (!black) {
                state.ui.blackSeatBtn.text = "BLACK: [CLAIM]";
                state.ui.blackSeatBtn.SetStyles({
                    backgroundColor: '#262626',
                    color: '#ffffff',
                    borderColor: currentTurn === 'b' ? '#4CAF50' : '#666666',
                    borderWidth: currentTurn === 'b' ? '3px' : '2px'
                });
            } else if (black.ai) {
                state.ui.blackSeatBtn.text = `BLACK: ${black.name} [TAKE]`;
                state.ui.blackSeatBtn.SetStyles({
                    backgroundColor: '#ede7f6',
                    color: '#4a148c',
                    borderColor: currentTurn === 'b' ? '#4CAF50' : '#7e57c2',
                    borderWidth: currentTurn === 'b' ? '3px' : '2px'
                });
            } else if (localUidStr && String(black.uid) === localUidStr) {
                state.ui.blackSeatBtn.text = `BLACK: YOU (${black.name}) [LEAVE]`;
                state.ui.blackSeatBtn.SetStyles({
                    backgroundColor: '#1b3820',
                    color: '#ffffff',
                    borderColor: currentTurn === 'b' ? '#4CAF50' : '#2e7d32',
                    borderWidth: currentTurn === 'b' ? '3px' : '2px'
                });
            } else if (!blackPresent) {
                state.ui.blackSeatBtn.text = "BLACK: Disconnected [RECLAIM]";
                state.ui.blackSeatBtn.SetStyles({
                    backgroundColor: '#3e2723',
                    color: '#ffab91',
                    borderColor: '#e57373',
                    borderWidth: '2px'
                });
            } else if (blackIdle && currentTurn === 'b') {
                state.ui.blackSeatBtn.text = `BLACK: ${black.name} (Idle) [RECLAIM]`;
                state.ui.blackSeatBtn.SetStyles({
                    backgroundColor: '#3e2723',
                    color: '#ffe082',
                    borderColor: '#ffb300',
                    borderWidth: '2px'
                });
            } else {
                state.ui.blackSeatBtn.text = `BLACK: ${black.name}`;
                state.ui.blackSeatBtn.SetStyles({
                    backgroundColor: '#222222',
                    color: '#aaaaaa',
                    borderColor: currentTurn === 'b' ? '#4CAF50' : '#555555',
                    borderWidth: currentTurn === 'b' ? '3px' : '2px'
                });
            }
        }

        if (state.ui.muteBtn) {
            state.ui.muteBtn.text = sounds.muted ? "🔇" : "🔊";
        }
        if (state.ui.aiBtn) {
            const ai = (white && white.ai) || (black && black.ai);
            state.ui.aiBtn.text = ai ? `AI: ${ai.toUpperCase()}` : "VS AI";
        }
    }

    function handleWhiteSeatClick() {
        const local = getLocalUser();
        if (!local || local.uid === undefined) {
            showTurnNotice("Could not determine your user ID");
            return;
        }
        const white = state.gameState?.whitePlayer;
        const black = state.gameState?.blackPlayer;
        const localUidStr = String(local.uid);

        const whitePresent = white ? isPlayerPresent(white.uid) : false;
        const whiteIdle = white ? isSeatIdle(white, 'w') : false;

        if (!white || white.ai || !whitePresent || whiteIdle) {
            const newBlack = (black && String(black.uid) === localUidStr) ? null : black;
            updateSeats({ uid: localUidStr, name: cleanName(local.name) }, newBlack);
            showTurnNotice(white && white.ai ? "You replaced the AI on White" : "You claimed White");
        } else if (String(white.uid) === localUidStr) {
            updateSeats(null, black);
            showTurnNotice("You left White");
        } else {
            showTurnNotice(`White is taken by ${white.name}`);
        }
    }

    function handleBlackSeatClick() {
        const local = getLocalUser();
        if (!local || local.uid === undefined) {
            showTurnNotice("Could not determine your user ID");
            return;
        }
        const white = state.gameState?.whitePlayer;
        const black = state.gameState?.blackPlayer;
        const localUidStr = String(local.uid);

        const blackPresent = black ? isPlayerPresent(black.uid) : false;
        const blackIdle = black ? isSeatIdle(black, 'b') : false;

        if (!black || black.ai || !blackPresent || blackIdle) {
            const newWhite = (white && String(white.uid) === localUidStr) ? null : white;
            updateSeats(newWhite, { uid: localUidStr, name: cleanName(local.name) });
            showTurnNotice(black && black.ai ? "You replaced the AI on Black" : "You claimed Black");
        } else if (String(black.uid) === localUidStr) {
            updateSeats(white, null);
            showTurnNotice("You left Black");
        } else {
            showTurnNotice(`Black is taken by ${black.name}`);
        }
    }

    function updateSeats(whitePlayer, blackPlayer, kind = 'seats') {
        const fen = chessGame.getFen();
        const currentData = state.lastSpaceState || {};
        const newState = {
            ...currentData,
            fen: currentData.fen || fen,
            whitePlayer: whitePlayer || null,
            blackPlayer: blackPlayer || null,
            lastActionTime: netNow()
        };
        saveState(newState, kind);
        updateModernUI();
    }

    function handleResetClick() {
        const local = getLocalUser();
        const white = state.gameState?.whitePlayer;
        const black = state.gameState?.blackPlayer;
        const isGameActive = chessGame && chessGame.getFen() !== STARTING_FEN;
        const isGameOver = chessGame && (chessCheck('in_checkmate', 'isCheckmate') || chessCheck('in_draw', 'isDraw') || chessCheck('in_stalemate', 'isStalemate'));
        const isSeatClaimed = !!((white && !white.ai) || (black && !black.ai));

        if (isSeatClaimed && isGameActive && !isGameOver) {
            const localUidStr = local && local.uid !== undefined ? String(local.uid) : null;
            const isWhite = white && String(white.uid) === localUidStr;
            const isBlack = black && String(black.uid) === localUidStr;
            const isHost = isSpaceHost();
            const whitePresent = white ? isPlayerPresent(white.uid) : true;
            const blackPresent = black ? isPlayerPresent(black.uid) : true;
            const whiteIdle = white ? isSeatIdle(white, 'w') : false;
            const blackIdle = black ? isSeatIdle(black, 'b') : false;

            const hasAbandonedSeat = (!whitePresent || whiteIdle || !blackPresent || blackIdle);

            if (!isWhite && !isBlack && !isHost && !hasAbandonedSeat) {
                showTurnNotice("Only seated players or host can reset an active game!");
                return;
            }
        }

        console.log("Requesting game reset...");
        const currentData = state.lastSpaceState || {};
        const boardState = {
            ...currentData,
            fen: 'reset',
            lastMove: null,
            moveSquares: null,
            pgn: null,
            lastActionTime: netNow()
        };
        saveState(boardState, 'reset');

        console.log("Optimistically resetting local board.");
        chessGame.reset();
        syncBoard();
        clearSelection();
        showTurnNotice("Game reset");
        updateModernUI();
    }

    // Deletes an object and everything in it. The SDK's page takes only the object itself off its list and
    // keeps all its children, so without this the list would grow with every rebuild.
    function destroyTree(obj) {
        try {
            const inside = new Map(); // each object's children
            for (const o of Object.values(obj.scene.objects)) {
                const id = String(o.parent);
                if (inside.has(id)) inside.get(id).push(o);
                else inside.set(id, [o]);
            }
            const forget = parent => {
                const id = String(parent.unityId);
                const children = parent.unityId ? inside.get(id) : null;
                if (!children) return;
                inside.delete(id);
                for (const o of children) {
                    forget(o);
                    o.Destroy(true); // off the page's list only: Unity deletes it along with obj
                }
            };
            forget(obj);
        } catch (e) { console.warn("Could not clear a deleted object's children", e); }
        obj.Destroy();
    }

    // --- Deleting the board when far away ---
    // Beyond `cullDistance` metres the whole game (board, pieces, UI panel) is deleted, and it is built
    // again when the local player comes back, so a board nobody is near costs next to nothing. It is never
    // shrunk to nothing instead: the SDK drops a panel whose scale is 0. Incoming moves are still tracked
    // meanwhile, and the seats, the AI and the sounds don't need the board.
    let isCulled = true; // whether there is no board now; nothing is drawn then
    let changing = false; // one change at a time: a player may turn round while the board is being built
    let retryAt = 0;

    async function showGame() {
        try {
            await buildBoard();
            isCulled = false;
            await syncBoard();
            clearSelection(); // also tints the last move's squares
        } catch (e) {
            retryAt = steadyNow() + 10000;
            await deleteGame(); // whatever was built of it
            throw e;
        }
        updateModernUI();
    }

    async function deleteGame() {
        isCulled = true;
        // Pieces being drawn finish first, so none are left behind without their board.
        await Promise.race([Promise.allSettled([redrawing]), new Promise(r => setTimeout(r, 8000))]);
        const rootEl = state.panelRootEl;
        if (state.moveBar) state.moveBar.remove();
        state.ui = state.info = state.panelRootEl = state.moveBar = null;
        // The panel's elements go before its object: deleting only the object leaves them all in the
        // page's list of elements, which would grow with every rebuild.
        if (rootEl) {
            try { rootEl.Destroy(); } catch (e) { console.warn("Chess: could not delete the panel", e); }
            await new Promise(r => setTimeout(r, 60));
        }
        const root = state.boardRoot;
        state.boardRoot = state.boardVisuals = state.piecesRoot = state.selectedSquare = null;
        state.tiles = {};
        state.pieces = {};
        if (root) destroyTree(root);
    }

    // Metres from the local player's head to the board; null while that isn't known yet.
    function distance() {
        const head = headTracker();
        const p = head.markerPos || head.posePos;
        const bPos = config.boardPosition;
        return p ? Math.hypot(p.x - bPos.x, p.y - bPos.y, p.z - bPos.z) : null;
    }

    async function checkDistance() {
        const d = distance();
        if (changing || d === null || steadyNow() < retryAt) return;
        // Deleted past cullDistance, built again a metre inside it, so it doesn't flicker at the edge.
        const off = isCulled ? d > config.cullDistance - 1 : d > config.cullDistance;
        if (off === isCulled) return;
        changing = true;
        try { await (off ? deleteGame() : showGame()); }
        catch (e) { console.warn("Chess: could not build or delete the board", e); }
        finally { changing = false; }
    }

    // Shows the game for the first time, unless the player is far from it. Their position can take a
    // moment to arrive; if it doesn't, the game is shown anyway.
    async function startGame() {
        if (config.cullDistance > 0) {
            for (let i = 0; i < 20 && distance() === null; i++) await new Promise(r => setTimeout(r, 250));
            setInterval(checkDistance, 1000);
            if (distance() > config.cullDistance) return;
        }
        changing = true;
        try { await showGame(); }
        catch (e) {
            console.error("Chess: could not build the board", e);
            if (!(config.cullDistance > 0)) setTimeout(() => showGame().catch(err => console.error("Chess: could not build the board", err)), 10000);
        } finally { changing = false; }
    }

    async function createBanterObject(name, parent, posLocal, colorHex, geometryType, dims) {
        const obj = await new BS.GameObject({
            name: name,
            parent: parent,
            localPosition: posLocal
        }).Async();

        const geoArgs = getGeometryArgs(geometryType, dims);
        await obj.AddComponent(new BS.BanterGeometry(...geoArgs));

        const color = hexToVector4(colorHex);

        const isTile = name.startsWith("Tile_");
        
        let shader;
        let texture;

        if (config.lighting === 'lit' && !(config.hideBoard && isTile)) {
            shader = 'Standard';
            texture = "";
        } else {
            // Original unlit logic, or when board is hidden to ensure transparency
            shader = (config.hideBoard && isTile) ? 'Unlit/DiffuseTransparent' : 'Unlit/Diffuse';
            texture = (config.hideBoard && isTile) ? null : "";
        }

        // Tiles need unique material instances for dynamic color highlighting
        const cacheBust = isTile ? name : "";
        await obj.AddComponent(new BS.BanterMaterial(shader, texture, color, BS.MaterialSide.Front, false, cacheBust));

        let colSize;
        if (geometryType === BS.GeometryType.BoxGeometry) {
            colSize = new BS.Vector3(dims.width, dims.height, dims.depth);
        } else {
            const r = dims.radius || dims.radiusBottom || 0.2;
            const h = dims.height || 0.6;
            colSize = new BS.Vector3(r * 2, h, r * 2);
        }
        await obj.AddComponent(new BS.BoxCollider(true, new BS.Vector3(0, 0, 0), colSize));
        await obj.SetLayer(5); // UI Layer
        return obj;
    }

    function getGeometryArgs(type, d) {
        return [
            type, null, d.width || 1, d.height || 1, d.depth || 1, 1, 1, 1,
            d.radius || 0.5, 24, 0, 6.283185, 0, 6.283185, 8, false,
            d.radiusTop || d.radius || 0.5, d.radiusBottom || d.radius || 0.5,
            0, 1, 24, 8, 0.4, 16, 6.283185, 2, 3, 5, 5, 0, ""
        ];
    }

    async function generateTiles() {
        const size = state.tileSize;
        const letters = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
        for (let x = 0; x < 8; x++) {
            for (let z = 0; z < 8; z++) {
                const file = letters[x];
                const rank = z + 1;
                const squareId = `${file}${rank}`;
                const isWhite = (x + z) % 2 === 1;
                // Column a is on White's left. Banter's space is left-handed: looking towards -z, as White does, left is +x.
                const xPos = state.offset - (x * size);
                const zPos = -((rank - 1) * size) + state.offset;

                const tile = await createBanterObject(`Tile_${squareId}`, state.boardVisuals, new BS.Vector3(xPos, 0, zPos),
                    isWhite ? COLORS.white : COLORS.black, BS.GeometryType.BoxGeometry, { width: 0.5, height: 0.1, depth: 0.5 });

                tile.On('click', () => handleSquareClick(squareId));
                state.tiles[squareId] = tile;

                // Set initial color/transparency now that the tile is created
                setMaterialColor(tile, isWhite ? COLORS.white : COLORS.black);
            }
        }
    }

    const PIECE_MODELS = {
        'p': 'Pawn.glb', 'r': 'Rook.glb', 'n': 'Knight.glb',
        'b': 'Bishop.glb', 'q': 'Queen.glb', 'k': 'King.glb'
    };

    function getSquarePos(squareId) {
        const size = state.tileSize;
        const xIndex = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].indexOf(squareId[0]);
        const rank = parseInt(squareId[1]);
        // Column a is on White's left. Banter's space is left-handed: looking towards -z, as White does, left is +x.
        const xPos = state.offset - (xIndex * size);
        const zPos = -((rank - 1) * size) + state.offset;
        // Base raising to sit on board. 
        return new BS.Vector3(xPos, 0.15, zPos);
    }

    // HELPER: Get adjusted position for a specific piece type
    function getPiecePos(squareId, char) {
        const pos = getSquarePos(squareId);
        const type = char.toLowerCase();

        // Fine-tune Y heights per piece type
        const Y_ADJUSTMENTS = {
            'r': -0.01, // Rook
            'n': 0.04, // Knight
            'b': 0.03, // Bishop
            'q': 0.1, // Queen
            'k': 0.11  // King
        };

        if (Y_ADJUSTMENTS[type]) {
            pos.y += Y_ADJUSTMENTS[type];
        }
        return pos;
    }

    function getModelUrl(modelName) {
        try {
            // Use the captured 'currentScript' variable from the top of the IIFE
            if (scriptSrc) {
                // /Chess.js -> /models/Name.glb
                return new URL(`/models/${modelName}`, scriptSrc).href;
            }
        } catch (e) { console.error("Error resolving model URL:", e); }
        // Fallback if script tag parsing failed
        return `https://chess.firer.at/models/${modelName}`;
    }

    async function createPiece(char, squareId, parent, tries = 1) {
        try {
            console.log(`Creating piece ${char} at ${squareId}`);
            const isWhite = char === char.toUpperCase();
            const type = char.toLowerCase();
            const modelName = PIECE_MODELS[type];
            if (!modelName) {
                console.error(`No model for type ${type}`);
                return null;
            }

            const piece = await withTimeout(
                new BS.GameObject({
                    name: `Piece_${char}_${squareId}_${Math.random().toString(36).substr(2, 5)}`,
                    parent: parent,
                    localPosition: getPiecePos(squareId, char),
                    localEulerAngles: new BS.Vector3(0, isWhite ? 180 : 0, 0),
                    localScale: new BS.Vector3(1, 1, 1)
                }).Async(),
                5000,
                `GameObject ${char} on ${squareId}`
            );

            const folder = isWhite ? 'White' : 'Black';
            const url = getModelUrl(`${folder}/${modelName}`);
            console.log(`Loading GLB from: ${url}`);

            try {
                await withTimeout(
                    piece.AddComponent(new BS.BanterGLTF(url, false, false, false, false, false, false)),
                    5000,
                    `BanterGLTF ${char} on ${squareId}`
                );

                // Only add custom material if unlit or custom opacity is requested;
                // standard GLTF PBR textures/materials are already embedded inside White/ and Black/ GLBs
                if (config.lighting !== 'lit' || config.piecesOpacity < 1.0) {
                    const colorHex = isWhite ? COLORS.whitePiece : COLORS.blackPiece;
                    const colorVec4 = hexToVector4(colorHex);
                    colorVec4.w = config.piecesOpacity;
                    const isTransparent = config.piecesOpacity < 1.0;
                    const shader = isTransparent ? 'Unlit/DiffuseTransparent' : 'Unlit/Diffuse';
                    await withTimeout(
                        piece.AddComponent(new BS.BanterMaterial(shader, isTransparent ? null : '', colorVec4, BS.MaterialSide.Front, false)),
                        4000,
                        `BanterMaterial ${char} on ${squareId}`
                    );
                }
            } catch (glbErr) {
                console.error(`Failed to load GLTF for ${char}:`, glbErr);
                piece.modelFailed = tries; // made again by a later redraw (see renderBoard), up to 3 tries
            }

            // Collider for click - Stays on the main piece object for correct click handling
            await withTimeout(
                piece.AddComponent(new BS.BoxCollider(true, new BS.Vector3(0, 0.15, 0), new BS.Vector3(0.2, 0.15, 0.2))),
                4000,
                `BoxCollider ${char} on ${squareId}`
            );
            await piece.SetLayer(5); // UI layer

            piece.On('click', () => {
                const currentSq = Object.keys(state.pieces).find(key => state.pieces[key] === piece);
                console.log(`Piece clicked: ${char} at ${currentSq}`);
                if (currentSq) handleSquareClick(currentSq);
            });

            piece.pieceType = char;
            return piece;
        } catch (e) {
            console.error(`Failed to create piece ${char} at ${squareId}:`, e);
            return null;
        }
    }

    // Redraws can overlap (e.g. loading saved state on join while the first sync event
    // arrives). Two overlapping redraws both create a piece for the same empty slot and one
    // gets orphaned, so it is never hidden again (e.g. after a reset). Run one at a time,
    // and redraw once more if a new one was requested mid-run.
    let redrawing = null;
    let redrawAgain = false;
    let renderStatus = "idle";
    let lastRenderError = null;
    function syncBoard() {
        soundForState();
        redrawAgain = true;
        // While there is no board nothing is drawn; showGame draws it once it is built.
        if (!redrawing && !isCulled) {
            redrawing = (async () => {
                await null; // so `redrawing` is set before the finally below can clear it
                try {
                    while (redrawAgain && !isCulled) {
                        redrawAgain = false;
                        await renderBoard();
                        updateTurnBoard();
                    }
                } finally {
                    redrawing = null;
                }
            })();
        }
        return redrawing;
    }

    async function renderBoard() {
        console.log("Syncing board...");
        try {
            renderStatus = "starting renderBoard";
            if (!state.piecesRoot) {
                state.piecesRoot = await new BS.GameObject("PiecesContainer").Async();
                await state.piecesRoot.SetParent(state.boardVisuals, false);
                let trans = await state.piecesRoot.AddComponent(new BS.Transform());
                trans.localPosition = new BS.Vector3(0, 0, 0);
            }

            const fen = chessGame.getFen();
            const rows = fen.split(' ')[0].split('/');
            const letters = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
            const newBoardState = {};

            // 1. Map current board state based on FEN
            rows.forEach((row, rowIndex) => {
                const rank = 8 - rowIndex;
                let fileIndex = 0;
                for (let char of row) {
                    if (parseInt(char)) fileIndex += parseInt(char);
                    else {
                        newBoardState[`${letters[fileIndex]}${rank}`] = char;
                        fileIndex++;
                    }
                }
            });

            // 2. Prepare pool of available pieces from current state
            const availablePieces = {}; // char -> [GameObject]
            const retired = [];
            const retiredOn = (sq, char) => retired.find(p => p.pieceType === char && state.pieces[sq] === p);
            if (state.pieces) {
                Object.values(state.pieces).forEach(p => {
                    // A piece whose model failed to load (an invisible piece) is not reused: it is
                    // deleted below and made again, up to 3 tries.
                    if (p.modelFailed && p.modelFailed < 3) { retired.push(p); return; }
                    const type = p.pieceType;
                    if (!availablePieces[type]) availablePieces[type] = [];
                    availablePieces[type].push(p);
                });
            }

            const nextPiecesMap = {};
            const pendingSquares = [];

            // 3. PASS 1: Keep pieces in place if possible
            for (const [sq, char] of Object.entries(newBoardState)) {
                const existingPieceOnSquare = state.pieces ? state.pieces[sq] : null;
                if (existingPieceOnSquare && existingPieceOnSquare.pieceType === char && !retired.includes(existingPieceOnSquare)) {
                    // Exact match in place - LOCK IT
                    nextPiecesMap[sq] = existingPieceOnSquare;

                    // Remove from pool so it can't be stolen
                    const list = availablePieces[char];
                    if (list) {
                        const idx = list.indexOf(existingPieceOnSquare);
                        if (idx > -1) list.splice(idx, 1);
                    }
                } else {
                    // Needs a piece, try to resolve in Pass 2
                    pendingSquares.push({ sq, char });
                }
            }

            // 4. PASS 2: Match available moved pieces or schedule concurrent creation
            const piecesToCreate = [];
            for (const { sq, char } of pendingSquares) {
                if (availablePieces[char] && availablePieces[char].length > 0) {
                    const piece = availablePieces[char].pop();
                    const trans = piece.GetComponent(BS.ComponentType.Transform);
                    if (trans) trans.localPosition = getPiecePos(sq, char);
                    nextPiecesMap[sq] = piece;
                } else {
                    piecesToCreate.push({ sq, char });
                }
            }

            if (piecesToCreate.length > 0) {
                renderStatus = `creating ${piecesToCreate.length} pieces concurrently`;
                const createdResults = await Promise.all(
                    piecesToCreate.map(async ({ sq, char }) => {
                        const old = retiredOn(sq, char);
                        const piece = await createPiece(char, sq, state.piecesRoot, old ? old.modelFailed + 1 : 1);
                        return { sq, piece };
                    })
                );
                for (const { sq, piece } of createdResults) {
                    if (piece) {
                        nextPiecesMap[sq] = piece;
                    }
                }
            }

            // 5. Destroy unused pieces (captured) and the failed ones made again
            for (const p of retired) { try { p.Destroy(); } catch (e) { } }
            for (const list of Object.values(availablePieces)) {
                for (const p of list) {
                    p.Destroy();
                }
            }

            // 6. Update State
            state.pieces = nextPiecesMap;
            renderStatus = `complete (${Object.keys(nextPiecesMap).length} pieces)`;
            // A model that failed to load is tried again in a few seconds (the board is drawn again then)
            if (Object.values(nextPiecesMap).some(p => p.modelFailed && p.modelFailed < 3)) {
                setTimeout(() => { if (!isCulled) syncBoard(); }, 5000);
            }
            console.log("Board sync complete.");
        } catch (e) {
            lastRenderError = e.message + " | " + (e.stack || "");
            renderStatus = "error: " + e.message;
            console.error("renderBoard error:", e);
        }
    }

    function setMaterialColor(go, hexColor) {
        if (!go) return;
        const mat = go.GetComponent((BS.ComponentType.Material ?? BS.ComponentType.BanterMaterial));
        if (mat) {
            const newColor = hexToVector4(hexColor);
            // If board is hidden, adjust tile alpha.
            if (config.hideBoard && go.name.startsWith("Tile_")) {
                if (hexColor === COLORS.selected || hexColor === COLORS.valid || hexColor === COLORS.highlight) {
                    newColor.w = 0.5; // Make selection, valid moves and the last move semi-transparent
                } else {
                    newColor.w = 0; // Keep normal tiles fully transparent
                }
            }
            mat.color = newColor;
        } else {
            console.warn("No BanterMaterial found on", go.name);
        }
    }

    function soundAudio(file) {
        let a = sounds.cache[file];
        if (!a) {
            a = sounds.cache[file] = new Audio(new URL(`Sounds/${file}.ogg`, scriptSrc || window.location.href).href);
            a.preload = 'auto';
        }
        return a;
    }

    // `name` is a key of SOUND_FILES; ones with several takes pick one at random.
    function playSound(name, delayMs = 0) {
        if (!(config.volume > 0) || sounds.muted) return;
        const volume = config.volume * distanceGain(config.boardPosition, config.soundNear, config.soundFar);
        if (volume < 0.005) return; // too far away to hear
        const takes = sounds.files[name] || 1;
        const file = takes > 1 ? name + (1 + Math.floor(Math.random() * takes)) : name;
        setTimeout(() => {
            try {
                const audio = soundAudio(file).cloneNode();
                audio.volume = Math.min(1, volume);
                audio.play().catch(() => {});
            } catch (e) { }
        }, delayMs);
    }

    // Call after every state change; repeats of the same state are ignored.
    function soundForState() {
        let next;
        try { next = soundSnapshot(); } catch (e) { return; }
        if (!next) return;
        const key = JSON.stringify(next);
        if (key === sounds.prevKey) return;
        const prev = sounds.prev;
        sounds.prev = JSON.parse(key);
        sounds.prevKey = key;
        if (prev) { try { noteLastMove(prev, sounds.prev); } catch (e) { console.warn("Last move marker error", e); } }
        if (sounds.live && prev) {
            try { chooseSounds(prev, sounds.prev); } catch (e) { console.warn("Sound error", e); }
        }
    }

    // Call once the saved game (if any) has loaded; sounds play from then on.
    function startSounds() {
        soundForState();
        sounds.live = true;
        headTracker();
        if (config.volume > 0) {
            for (const [name, takes] of Object.entries(sounds.files)) {
                if (takes > 1) for (let i = 1; i <= takes; i++) soundAudio(name + i);
                else soundAudio(name);
            }
        }
    }

    // --- Hearing distance ---
    // Sounds fade with the local player's distance from the game: full volume within `near` metres,
    // silent from `far` metres, so people elsewhere in the world aren't disturbed. The head position
    // comes from an empty object attached to the player's head (Unity reports where it is), or from
    // pose-update until that works. All the games on a page share one tracker.
    function headTracker() {
        if (window.BanterGamesHead) return window.BanterGamesHead;
        const head = window.BanterGamesHead = { marker: null, attaching: false, markerPos: null, posePos: null };
        const scene = BS.BanterScene.GetInstance();
        scene.On('pose-update', e => {
            const h = e && e.detail && e.detail.head;
            if (h && h.position) head.posePos = h.position;
        });
        const attach = async () => {
            const uid = scene.localUser && scene.localUser.uid;
            if (!uid || head.marker || head.attaching) return;
            head.attaching = true;
            try {
                const go = await new BS.GameObject("GameSoundsHead").Async();
                head.marker = go;
                if (typeof BS.AttachedObject === 'function') {
                    const point = BS.AvatarBoneName ? BS.AvatarBoneName.HEAD : 0;
                    const attached = await go.AddComponent(new BS.AttachedObject({ uid, avatarAttachmentPoint: point }));
                    await attached.Attach(uid);
                } else if (typeof scene.LegacyAttachObject === 'function' && BS.LegacyAttachmentPosition) {
                    await scene.LegacyAttachObject(go, uid, BS.LegacyAttachmentPosition.HEAD);
                } else {
                    return; // no way to attach here: pose-update only
                }
                const PN = BS.PN || BS.PropertyName;
                if (typeof go.WatchTransform === 'function' && PN) {
                    await go.WatchTransform([PN.position], t => {
                        if (head.marker === go && t && t.position) head.markerPos = t.position;
                    });
                }
            } finally {
                head.attaching = false;
            }
        };
        const tryAttach = () => attach().catch(e => console.warn("Game sounds: could not follow the head", e));
        // The SDK drops attachments when the player leaves, so the marker is made again when they
        // come back (a moment later, so the SDK is ready).
        scene.On('user-left', e => {
            if (!(e && e.detail && e.detail.isLocal)) return;
            try { if (head.marker) head.marker.Destroy(); } catch (err) { }
            head.marker = null;
            head.markerPos = null;
        });
        scene.On('user-joined', e => {
            if (e && e.detail && e.detail.isLocal && !head.marker) setTimeout(tryAttach, 5000);
        });
        (async () => {
            while (!scene.localUser || scene.localUser.uid === undefined) await new Promise(r => setTimeout(r, 500));
            await tryAttach();
        })();
        return head;
    }

    // 0-1: how loud a sound from `centre` (a world position) is for the local player.
    function distanceGain(centre, near, far) {
        const head = headTracker();
        const p = head.markerPos || head.posePos;
        if (!p || !centre) return 1; // not known yet, so play it
        const d = Math.hypot(p.x - centre.x, p.y - centre.y, p.z - centre.z);
        if (d <= near) return 1;
        if (!(far > near) || d >= far) return 0;
        const f = 1 - (d - near) / (far - near);
        return f * f;
    }

    // Cells (of a 2D board) that differ between two boards.
    function boardDiff(a, b) {
        const out = [];
        for (let r = 0; r < b.length; r++) {
            for (let c = 0; c < b[r].length; c++) {
                const was = a[r] ? a[r][c] : undefined;
                if (was !== b[r][c]) out.push({ r, c, was, now: b[r][c] });
            }
        }
        return out;
    }

    function soundSnapshot() {
        return chessGame ? { fen: chessGame.getFen() } : null;
    }

    // The piece placement part of a FEN as 64 characters, '.' for empty squares.
    // The squares a move changes: from and to, the rook's two squares when castling, and the taken
    // pawn's square for en passant. Saved with each move (moveSquares), so the last-move tint comes
    // from the saved game rather than from guessing at the difference between two boards.
    function moveSquaresOf(m) {
        if (!m) return [];
        const out = [m.from, m.to];
        const rank = m.from[1];
        if (m.flags.includes('k')) out.push('h' + rank, 'f' + rank);
        if (m.flags.includes('q')) out.push('a' + rank, 'd' + rank);
        if (m.flags.includes('e')) out.push(m.to[0] + m.from[1]);
        return out;
    }
    // Writes with a move carry its squares and the game so far (PGN), so another client, or this one
    // after a reload, has the history that threefold repetition needs.
    function withMove(boardState) {
        boardState.moveSquares = moveSquaresOf(chessGame.lastMoveMade);
        try { boardState.pgn = chessGame.chess.pgn(); } catch (e) { boardState.pgn = null; }
        return boardState;
    }
    // Loads a saved game into chessGame: from its PGN when it has one that leads to its position,
    // else from its FEN.
    // Returns false if the saved position couldn't be loaded (the game is left as it was).
    function loadSavedGame(gameState) {
        if (gameState.fen === 'reset') { chessGame.reset(); return true; }
        if (!gameState.fen) return false;
        // A PGN that starts from a set-up position ([FEN "..."]) whose en passant square can't be real isn't
        // replayed: the saved FEN is used instead, with that square cleared (see sanitizeEp).
        // (the tag in any letter case, the last one if there are several: as chess.js reads it)
        const setup = typeof gameState.pgn === 'string' ? [...gameState.pgn.matchAll(/\[FEN\s+"([^"]*)"\]/gi)].pop() : null;
        if (gameState.pgn && !(setup && sanitizeEp(setup[1]) !== setup[1])) {
            // Tried on a spare engine first: the game only changes once the PGN is known to lead to the
            // saved position (the whole FEN: castling, en passant and move counters too).
            const replay = c => { if (typeof c.loadPgn === 'function') c.loadPgn(gameState.pgn); else c.load_pgn(gameState.pgn); };
            try {
                const t = new Chess();
                replay(t);
                if (t.fen() === gameState.fen) { chessGame.chess = t; return true; } // already restored: use it
            } catch (e) { console.warn("Chess: saved PGN didn't load, using the FEN", e); }
        }
        return chessGame.loadFen(gameState.fen); // keeps the current game if the FEN is invalid
    }

    function fenSquares(fen) {
        return fen.split(' ')[0].replace(/\d/g, d => '.'.repeat(+d)).replace(/\//g, '');
    }

    function chooseSounds(prev, next) {
        const a = fenSquares(prev.fen), b = fenSquares(next.fen);
        if (a === b) return;
        if (b === 'rnbqkbnrpppppppp' + '.'.repeat(32) + 'PPPPPPPPRNBQKBNR') return playSound('reset');
        const count = (s, re) => (s.match(re) || []).length;
        let changed = 0;
        for (let i = 0; i < 64; i++) if (a[i] !== b[i]) changed++;
        // Promoted: one colour has more pieces other than pawns and kings (counted per colour, so a
        // promotion that also captures one is still heard).
        const promoted = count(b, /[nbrq]/g) > count(a, /[nbrq]/g) || count(b, /[NBRQ]/g) > count(a, /[NBRQ]/g);
        const captured = count(b, /[^.]/g) < count(a, /[^.]/g);
        const check = chessCheck('in_check', 'isCheck') && !chessCheck('in_checkmate', 'isCheckmate');
        if (promoted) playSound('promote');
        if (captured) playSound('capture', promoted ? 200 : 0);
        if (!promoted && !captured) {
            if (changed === 4) playSound('castle');
            else if (!check) playSound('move');
        }
        if (check) playSound('check', promoted || captured || changed === 4 ? 250 : 0); // also after a capture
        if (chessCheck('in_checkmate', 'isCheckmate')) playSound('win', 350);
        else if (chessCheck('in_draw', 'isDraw') || chessCheck('in_stalemate', 'isStalemate')) playSound('draw', 350);
    }

    // --- Turn cooldown ---
    // Stops one person from taking both sides' turns by accident (a double click, or moving again
    // before the other player has had a chance). After you move, if it is now the other side's
    // turn, you must wait `turnCooldown` seconds before you can move for them. Someone playing on
    // their own can still play both sides; they just wait. Extra turns for the same side are not
    // affected. The time is only ever compared on the mover's own clock.
    const turnGuard = { lastMove: null, notice: '', noticeTimer: null, texts: [] };

    function localUid() {
        const user = BS.BanterScene.GetInstance().localUser;
        return user && user.uid !== undefined ? String(user.uid) : null;
    }

    // True (and shows a notice) if the local user has to wait before moving for `side`.
    function turnOnCooldown(side) {
        const m = turnGuard.lastMove;
        const uid = localUid();
        if (!m || !uid || !(config.turnCooldown > 0) || m.uid !== uid || m.side === side) return false;
        const left = config.turnCooldown * 1000 - (Date.now() - m.at);
        if (left <= 0) return false;
        showTurnNotice(`Other player's turn (${Math.ceil(left / 1000)}s)`);
        return true;
    }

    // Marks outgoing state as a move by the local user for `side`.
    function stampMove(data, side) {
        turnGuard.lastMove = { uid: localUid(), side, at: Date.now() };
        data.lastMove = turnGuard.lastMove;
        return data;
    }

    // Call with every state loaded from the space. A reset has no lastMove, which clears it.
    function loadLastMove(data) {
        turnGuard.lastMove = (data && data.lastMove) || null;
    }

    function showTurnNotice(text) {
        turnGuard.notice = text;
        clearTimeout(turnGuard.noticeTimer);
        turnGuard.noticeTimer = setTimeout(() => {
            turnGuard.notice = '';
            if (state.ui && state.ui.noticeLabel) state.ui.noticeLabel.text = "";
            updateTurnBoard();
        }, 3000);
        if (state.ui && state.ui.noticeLabel) state.ui.noticeLabel.text = text;
        updateTurnBoard();
    }

    function updateTurnBoard() {
        updateModernUI();
    }

    // chess.js renamed its methods (in_checkmate -> isCheckmate), so accept either.
    function chessCheck(oldName, newName) {
        const c = chessGame.chess;
        if (typeof c[newName] === 'function') return c[newName]();
        if (typeof c[oldName] === 'function') return c[oldName]();
        return false;
    }

    function turnStatusText() {
        if (!chessGame) return "";
        const toMove = chessGame.chess.turn() === 'w' ? 'White' : 'Black';
        const other = toMove === 'White' ? 'Black' : 'White';
        if (chessCheck('in_checkmate', 'isCheckmate')) return `Checkmate! ${other} wins`;
        if (chessCheck('in_draw', 'isDraw') || chessCheck('in_stalemate', 'isStalemate')) return "Draw!";
        if (chessCheck('in_check', 'isCheck')) return `${toMove}'s turn - check!`;
        return `${toMove}'s turn`;
    }

    // --- AI ---
    // Picks a move for the side to move in `chess` (a chess.js game, left as it was found).
    // Returns a verbose chess.js move or null. Plain alpha-beta search over chess.js's own move
    // list, scoring material and where the pieces stand; captures are followed to the end so it
    // doesn't stop counting in the middle of an exchange.
    //   easy: looks 1 move ahead with a lot of randomness: it blunders pieces now and then
    //   medium: looks 2 moves ahead, a little randomness
    //   hard: looks as far ahead as it can in about 1.5 seconds (usually 3-4 moves)
    // Easy and medium stop after 0.8 seconds, so they are never slow.
    // It doesn't know openings or endgame technique, so a club player will beat it.
    const ChessAI = (() => {
        const VALUE = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
        // Piece-square tables, from White's side, rank 8 first (as the board is drawn).
        const PST = {
            p: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5,
                0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
            n: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30,
                -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
            b: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10,
                -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
            r: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5,
                -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
            q: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5,
                0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
            k: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30,
                -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20]
        };
        // Worth of `piece` of `color` on `square` ('e4'), for that colour.
        const worth = (piece, color, square) => {
            const file = square.charCodeAt(0) - 97, rank = square.charCodeAt(1) - 48;
            const row = color === 'w' ? 8 - rank : rank - 1;
            return VALUE[piece] + PST[piece][row * 8 + file];
        };
        // Score change for the side making move `m`.
        const gain = m => {
            let g = worth(m.promotion || m.piece, m.color, m.to) - worth(m.piece, m.color, m.from);
            if (m.captured) {
                const other = m.color === 'w' ? 'b' : 'w';
                const at = m.flags.includes('e') ? m.to[0] + m.from[1] : m.to;
                g += worth(m.captured, other, at);
            }
            if (m.flags.includes('k')) g += 30; // castling: the rook move isn't counted, so a small bonus instead
            if (m.flags.includes('q')) g += 20;
            return g;
        };
        // Score of the whole board for White.
        const evaluate = chess => {
            let s = 0;
            const board = chess.board();
            for (let row = 0; row < 8; row++) for (let file = 0; file < 8; file++) {
                const p = board[row][file];
                if (!p) continue;
                const sq = String.fromCharCode(97 + file) + (8 - row);
                s += p.color === 'w' ? worth(p.type, 'w', sq) : -worth(p.type, 'b', sq);
            }
            return s;
        };
        const call = (chess, oldName, newName) => typeof chess[newName] === 'function' ? chess[newName]() : chess[oldName]();
        const MATE = 100000;
        // Captures first, most valuable victim by least valuable attacker; promotions too.
        const order = moves => moves.sort((a, b) =>
            ((b.captured ? 10 * VALUE[b.captured] - VALUE[b.piece] : 0) + (b.promotion ? 800 : 0)) -
            ((a.captured ? 10 * VALUE[a.captured] - VALUE[a.piece] : 0) + (a.promotion ? 800 : 0)));
        let deadline = Infinity, timedOut = false, nodes = 0;
        const tick = () => { if ((++nodes & 127) === 0 && steadyNow() > deadline) timedOut = true; return timedOut; };
        // Only captures, until things are quiet. `score` is for the side to move.
        // In check there is no standing pat: every legal evasion is searched, quiet ones too (none: mated).
        const quiesce = (chess, score, alpha, beta, depth) => {
            if (tick()) return 0;
            const inCheck = call(chess, 'in_check', 'isCheck');
            const all = chess.moves({ verbose: true });
            if (!all.length) return inCheck ? -MATE : 0; // mated, or stalemate (a draw), before standing pat
            if (!inCheck) {
                if (score >= beta) return score;
                if (score > alpha) alpha = score;
                if (depth <= 0) return score;
            } else if (depth <= 0) return score; // depth limit: no further search
            const caps = order(inCheck ? all : all.filter(m => m.captured || m.promotion));
            for (const m of caps) {
                const g = gain(m);
                chess.move(m);
                const v = -quiesce(chess, -(score + g), -beta, -alpha, depth - 1);
                chess.undo();
                if (timedOut) return 0;
                if (v >= beta) return v;
                if (v > alpha) alpha = v;
            }
            return alpha;
        };
        const search = (chess, score, depth, alpha, beta, ply) => {
            if (tick()) return 0;
            const moves = chess.moves({ verbose: true });
            if (!moves.length) return call(chess, 'in_check', 'isCheck') ? -MATE + ply : 0;
            if (call(chess, 'in_draw', 'isDraw')) return 0; // insufficient material, threefold, fifty moves
            if (depth <= 0) return quiesce(chess, score, alpha, beta, 4);
            let best = -Infinity;
            for (const m of order(moves)) {
                const g = gain(m);
                chess.move(m);
                const v = -search(chess, -(score + g), depth - 1, -beta, -alpha, ply + 1);
                chess.undo();
                if (timedOut) return 0;
                if (v > best) best = v;
                if (v > alpha) alpha = v;
                if (alpha >= beta) break;
            }
            return best;
        };
        // Every move with its score at `depth`, best first; null if time ran out. Unless `exact`,
        // only the best move's score is exact (the others are only shown to be worse), which is faster.
        const rootScores = (chess, depth, exact, first) => {
            const base = evaluate(chess) * (chess.turn() === 'w' ? 1 : -1);
            const moves = order(chess.moves({ verbose: true }));
            if (first) moves.sort((a, b) => (b.san === first ? 1 : 0) - (a.san === first ? 1 : 0));
            const out = [];
            let alpha = -Infinity;
            for (const m of moves) {
                const g = gain(m);
                chess.move(m);
                const v = -search(chess, -(base + g), depth - 1, -Infinity, exact ? Infinity : -alpha + 1, 1);
                chess.undo();
                if (timedOut) return null;
                out.push({ m, v });
                if (v > alpha) alpha = v;
            }
            return out.sort((a, b) => b.v - a.v);
        };
        const pickNoisy = (scored, noise) => {
            let best = null, bestV = -Infinity;
            for (const s of scored) {
                const v = s.v + (Math.random() * 2 - 1) * noise;
                if (v > bestV) { bestV = v; best = s.m; }
            }
            return best;
        };
        return {
            choose(chess, level) {
                const moves = chess.moves({ verbose: true });
                if (!moves.length) return null;
                if (level === 'easy' && Math.random() < 0.25) return moves[Math.floor(Math.random() * moves.length)];
                // Each level thinks for at most this long; a search cut short keeps the last full answer.
                deadline = steadyNow() + (level === 'hard' ? 1500 : 800);
                timedOut = false;
                let scored = rootScores(chess, 1, true);
                if (scored && level === 'medium') scored = rootScores(chess, 2, true) || scored;
                if (scored && level === 'hard') {
                    for (let depth = 2; depth <= 8; depth++) {
                        const r = rootScores(chess, depth, false, scored[0].m.san);
                        if (!r) break;
                        scored = r;
                        if (Math.abs(scored[0].v) > MATE / 2) break;
                    }
                }
                deadline = Infinity; timedOut = false;
                if (!scored) return order(moves)[0]; // no time even for 1 move ahead: best capture, if any
                if (level === 'easy') return pickNoisy(scored, 150);
                if (level === 'medium') return pickNoisy(scored, 25);
                return scored[0].m;
            }
        };
    })();

    // --- AI player ---
    // VS AI puts the AI in a free seat ({ uid: 'ai', name, ai: level } in whitePlayer/blackPlayer,
    // so everyone sees it), then steps through the levels, then removes it. Exactly one client plays
    // for it: the human seated opposite, or the lowest uid in the space when nobody is seated. Anyone
    // can click the AI's seat to take it over.
    const AI_LEVELS = ['easy', 'medium', 'hard'];
    const aiName = level => `AI (${level.charAt(0).toUpperCase()}${level.slice(1)})`;
    const aiSeat = level => ({ uid: 'ai', name: aiName(level), ai: level });

    function handleAIClick() {
        const local = getLocalUser();
        if (!local || local.uid === undefined) return showTurnNotice("Could not determine your user ID");
        const me = String(local.uid);
        const white = state.gameState?.whitePlayer || null;
        const black = state.gameState?.blackPlayer || null;
        const humans = [white, black].filter(p => p && !p.ai && isPlayerPresent(p.uid));
        const isGameActive = chessGame && chessGame.getFen() !== STARTING_FEN;
        if (isGameActive && humans.length && !humans.some(p => String(p.uid) === me) && !isSpaceHost()) {
            return showTurnNotice("Only the seated players can change the AI");
        }
        if ((white && white.ai) || (black && black.ai)) {
            const current = (white && white.ai) || black.ai;
            const next = AI_LEVELS[AI_LEVELS.indexOf(current) + 1];
            const seat = next ? aiSeat(next) : null;
            if (white && white.ai) updateSeats(seat, black, 'ai'); else updateSeats(white, seat, 'ai');
            return showTurnNotice(next ? `AI is now ${next}` : "AI removed");
        }
        const free = p => !p || !isPlayerPresent(p.uid);
        // Seated: the AI takes the other side. Not seated: it plays Black, so you can go first.
        if (white && String(white.uid) === me) {
            if (!free(black)) return showTurnNotice("No free seat for the AI");
            updateSeats(white, aiSeat(AI_LEVELS[0]), 'ai');
        } else if (black && String(black.uid) === me) {
            if (!free(white)) return showTurnNotice("No free seat for the AI");
            updateSeats(aiSeat(AI_LEVELS[0]), black, 'ai');
        } else if (free(black)) {
            updateSeats(white, aiSeat(AI_LEVELS[0]), 'ai');
        } else if (free(white)) {
            updateSeats(aiSeat(AI_LEVELS[0]), black, 'ai');
        } else {
            return showTurnNotice("No free seat for the AI");
        }
        showTurnNotice(`${aiName(AI_LEVELS[0])} joined`);
    }

    // The one client that plays for the AI: the first human seated, else the lowest uid here.
    function chessAIDriver() {
        const scene = BS.BanterScene.GetInstance();
        const seats = [state.gameState?.whitePlayer, state.gameState?.blackPlayer];
        const human = seats.find(p => p && !p.ai && isPlayerPresent(p.uid));
        if (human) return String(human.uid);
        const uids = Object.keys(scene.users || {}).map(String);
        const me = localUid();
        if (me && !uids.includes(me)) uids.push(me);
        return uids.sort()[0] || null;
    }

    // On the AI's turn the driver waits a moment, then thinks and plays, unless something changed
    // meanwhile. Rechecked on every state and every 2 seconds.
    const chessAI = { timer: null, pending: null, at: 0 };
    function checkChessAI() {
        if (!chessGame || !state.gameState) return;
        const side = chessGame.chess.turn();
        const seat = side === 'w' ? state.gameState.whitePlayer : state.gameState.blackPlayer;
        // Checked in this order so a human's turn costs no move generation; game over includes draws
        // (stalemate, repetition, the 50-move rule, too little material).
        if (!seat || !seat.ai || chessAIDriver() !== localUid() || chessCheck('game_over', 'isGameOver')) {
            clearTimeout(chessAI.timer);
            chessAI.timer = null;
            chessAI.pending = null;
            return;
        }
        const tag = `${chessGame.getFen()}|${seat.ai}`;
        if (chessAI.pending === tag && steadyNow() - chessAI.at < 10000) return;
        clearTimeout(chessAI.timer);
        chessAI.pending = tag;
        chessAI.at = steadyNow();
        chessAI.timer = setTimeout(() => {
            chessAI.timer = null;
            const nowSeat = chessGame.chess.turn() === 'w' ? state.gameState?.whitePlayer : state.gameState?.blackPlayer;
            if (!nowSeat || !nowSeat.ai || `${chessGame.getFen()}|${nowSeat.ai}` !== tag) return;
            if (chessAIDriver() !== localUid() || chessCheck('game_over', 'isGameOver')) return; // someone else drives the AI now, or the game ended
            try { playChessAI(side, nowSeat.ai); } catch (e) { console.error("Chess: AI move failed", e); }
        }, 600 + Math.random() * 400);
    }

    function playChessAI(side, level) {
        const fenBefore = chessGame.getFen();
        const move = ChessAI.choose(chessGame.chess, level);
        // Only play it on the position it was found for, and only while still the AI's driver.
        if (!move || chessGame.chess.turn() !== side || chessGame.getFen() !== fenBefore || chessAIDriver() !== localUid()) return;
        if (!chessGame.makeMove({ from: move.from, to: move.to, promotion: move.promotion || 'q' })) return;
        const boardState = withMove(stampMove({
            ...(state.lastSpaceState || {}),
            fen: chessGame.getFen(),
            lastActionTime: netNow()
        }, side));
        boardState.lastMove.uid = 'ai'; // not the driver's own move, so their turn cooldown doesn't apply
        saveState(boardState, 'aimove');
        syncBoard();
        clearSelection();
        updateModernUI();
    }

    function handleSquareClick(squareId) {
        const game = chessGame;
        const side = game.chess.turn();
        const local = getLocalUser();
        const localUidStr = local && local.uid !== undefined ? String(local.uid) : null;
        const white = state.gameState?.whitePlayer;
        const black = state.gameState?.blackPlayer;
        const seatToMove = side === 'w' ? white : black;
        // A drawn game (repetition, fifty moves, insufficient material) still has legal moves: stop here.
        if (chessCheck('game_over', 'isGameOver')) {
            // With hideUI there is no Reset button: a click on the board after the game ends starts a new one.
            if (config.hideUI) { handleResetClick(); return; }
            showTurnNotice("The game is over. Press Reset for a new one");
            return;
        }
        if (seatToMove && seatToMove.ai) {
            if (!chessCheck('game_over', 'isGameOver')) showTurnNotice("The AI is thinking...");
            return;
        }

        // The cooldown first: a click it refuses mustn't take an idle seat below.
        if (turnOnCooldown(side)) return;

        // Seat check: if a seat is claimed, only the seated player can move for that side.
        // If the player disconnected or is idle (>90s), another player may take over: the seat is taken by
        // their move (saved with it), not by a click that makes none, and they leave the other side's seat.
        let takeover = null; // { whitePlayer, blackPlayer, text } for the move to save
        const seatPlayer = side === 'w' ? white : black;
        if (seatPlayer) {
            const present = isPlayerPresent(seatPlayer.uid);
            const idle = isSeatIdle(seatPlayer, side);
            const name = side === 'w' ? 'White' : 'Black';
            if (!present || idle) {
                if (localUidStr && String(seatPlayer.uid) !== localUidStr) {
                    const mine = { uid: localUidStr, name: cleanName(local && local.name) };
                    const other = side === 'w' ? black : white;
                    const keepOther = other && String(other.uid) === localUidStr ? null : other;
                    takeover = side === 'w' ? { whitePlayer: mine, blackPlayer: keepOther || null } : { whitePlayer: keepOther || null, blackPlayer: mine };
                    takeover.text = `${name} was ${!present ? 'disconnected' : 'idle'} — seat taken`;
                }
            } else if (!localUidStr || String(seatPlayer.uid) !== localUidStr) {
                showTurnNotice(`It is ${seatPlayer.name}'s turn (${name})`);
                return;
            }
        }

        if (!state.selectedSquare) {
            const piece = game.chess.get(squareId);
            if (piece) {
                if (piece.color !== side) return;
                state.selectedSquare = squareId;
                if (state.tiles[squareId]) setMaterialColor(state.tiles[squareId], COLORS.selected);
                game.getMoves(squareId).forEach(m => {
                    if (state.tiles[m.to]) setMaterialColor(state.tiles[m.to], COLORS.valid);
                });
            }
            return;
        }

        const move = { from: state.selectedSquare, to: squareId, promotion: promoteTo };
        if (game.makeMove(move)) {
            const fen = game.getFen();
            const currentData = state.lastSpaceState || {};
            const boardState = withMove(stampMove({
                ...currentData,
                fen: fen,
                lastActionTime: netNow()
            }, side));
            if (takeover) {
                boardState.whitePlayer = takeover.whitePlayer;
                boardState.blackPlayer = takeover.blackPlayer;
                showTurnNotice(takeover.text);
            }
            saveState(boardState);

            console.log("Optimistically syncing local board after move.");
            syncBoard();
            clearSelection();
            updateModernUI();
        } else {
            clearSelection();
            if (game.chess.get(squareId) && game.chess.get(squareId).color === side) {
                handleSquareClick(squareId); // Retry selection
            }
        }
    }

    function clearSelection() {
        state.selectedSquare = null;
        const letters = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
        for (let x = 0; x < 8; x++) {
            for (let z = 0; z < 8; z++) {
                const id = `${letters[x]}${z + 1}`;
                const isWhite = (x + z) % 2 === 1;
                if (state.tiles[id]) setMaterialColor(state.tiles[id], isWhite ? COLORS.white : COLORS.black);
            }
        }
        for (const id of lastMoveSquares) {
            if (state.tiles[id]) setMaterialColor(state.tiles[id], COLORS.highlight);
        }
    }

    // --- Last move ---
    // The squares of the last move (both king and rook when castling) are tinted, so everyone can see
    // what just happened. Worked out by comparing each new position with the one before (see
    // soundForState), so after joining it shows from the next move. A position change also clears any
    // selection made on the old position.
    let lastMoveSquares = [];
    function noteLastMove(prev, next) {
        if (!prev.fen || !next.fen) return;
        // An explicit reset (or a game back at the start) has no move to show.
        if (next.fen === 'reset' || next.fen === STARTING_FEN) { lastMoveSquares = []; clearSelection(); return; }
        if (fenSquares(prev.fen) === fenSquares(next.fen)) return;
        const saved = state.gameState;
        if (saved && Array.isArray(saved.moveSquares) && saved.moveSquares.length && saved.fen && fenSquares(saved.fen) === fenSquares(next.fen)) {
            lastMoveSquares = saved.moveSquares.slice();
        } else {
            // An older save without the squares: show them only if one legal move leads from the old
            // position to the new one.
            lastMoveSquares = [];
            try {
                const t = new Chess(prev.fen);
                const want = fenSquares(next.fen);
                for (const m of t.moves({ verbose: true })) {
                    t.move(m);
                    const hit = fenSquares(t.fen()) === want;
                    t.undo();
                    if (hit) { lastMoveSquares = moveSquaresOf(m); break; }
                }
            } catch (e) { lastMoveSquares = []; }
        }
        clearSelection();
    }

    async function getSpaceStateValue(key) {
        const scene = BS.BanterScene.GetInstance();
        while (!scene.localUser || scene.localUser.uid === undefined) {
            await new Promise(resolve => setTimeout(resolve, 200));
        }
        const spaceState = scene.spaceState;
        // The same order as the change listener (public first: the games write there).
        if (spaceState.public && spaceState.public[key]) return spaceState.public[key];
        if (spaceState.protected && spaceState.protected[key]) return spaceState.protected[key];
        return null;
    }

    async function setupBanterStateListeners() {
        if (state.listenersSetup) return;
        state.listenersSetup = true;

        const scene = BS.BanterScene.GetInstance();
        const stateKey = 'chess_game_' + config.instance;

        // Listen for space state changes
        scene.On("space-state-changed", (e) => {
            const changes = e.detail.changes;
            // The `changes` array contains objects, so we need to check the `property` of each one.
            if (changes && changes.find(c => c.property === stateKey)) {
                const spaceState = scene.spaceState;
                const val = (spaceState.public && spaceState.public[stateKey]) || (spaceState.protected && spaceState.protected[stateKey]);
                
                if (val) {
                    try {
                        const gameState = JSON.parse(val);
                        console.log("Syncing game state from space:", gameState);
                        applySpaceState(gameState);
                    } catch (err) {
                        console.error("Error parsing game state:", err);
                    }
                }
            }
        });

        // Free seats if a seated player leaves the space
        scene.On("user-left", (e) => {
            const user = e && e.detail;
            const leftUid = user && (user.uid ?? (user.user && user.user.uid));
            if (!leftUid) return;
            // Only one of the players still here writes the change: the one with the lowest uid.
            const me = localUid();
            if (!me || me === String(leftUid)) return;
            const remaining = Object.keys(scene.users || {}).map(String).filter(u => u !== String(leftUid));
            if (!remaining.includes(me)) remaining.push(me);
            remaining.sort();
            if (remaining[0] !== me) { updateModernUI(); return; }
            const white = state.gameState?.whitePlayer;
            const black = state.gameState?.blackPlayer;
            let changed = false;
            let newWhite = white;
            let newBlack = black;
            if (white && String(white.uid) === String(leftUid)) {
                newWhite = null;
                changed = true;
            }
            if (black && String(black.uid) === String(leftUid)) {
                newBlack = null;
                changed = true;
            }
            if (changed) {
                updateSeats(newWhite, newBlack);
            }
        });

        scene.On("user-joined", () => {
            updateModernUI();
        });

        // Initial load
        const initialVal = await getSpaceStateValue(stateKey);
        if (initialVal) {
            try {
                const gameState = JSON.parse(initialVal);
                state.gameState = gameState;
                state.lastSpaceState = gameState;
                loadLastMove(gameState);
                console.log("Loaded initial game state:", gameState);
                if (gameState && gameState.fen && (gameState.fen === 'reset' || loadSavedGame(gameState))) {
                    noteAction(gameState, true);
                    lastGoodState = gameState;
                } else {
                    console.warn("Chess: saved game didn't load; starting from the start", gameState);
                    resetToStart();
                }
            } catch (err) {
                console.error("Error parsing initial game state:", err);
            }
        }
        await syncBoard();
        updateModernUI();
        startSounds();
        setInterval(checkChessAI, 2000); // a driver who left is replaced; a lost AI move is retried
        checkChessAI();
        
        // The board is now synced only through space state changes.
    }

    // --- Main Initializer ---
    let initialized = false;
    const initGame = async () => {
        if (initialized) return;
        initialized = true;
        console.log("Chess: Initializing Game...");

        await loadDependencies();
        // Initialize Game
        if (!chessGame) {
            chessGame = new ChessGame();
        }

        // Convert config arrays to BS.Vector3 now that BS is available
        config.boardPosition = new BS.Vector3(...config.boardPosition);
        config.boardRotation = new BS.Vector3(...config.boardRotation);
        config.boardScale = new BS.Vector3(...config.boardScale);
        config.scoreboardPosition = new BS.Vector3(...config.scoreboardPosition);
        config.scoreboardRotation = new BS.Vector3(...config.scoreboardRotation);
        config.scoreboardScale = new BS.Vector3(...config.scoreboardScale);

        // Note: Floor creation removed as per user request. 
        // Host spaces should provide their own ground/environment.
        await initializeBoard();
    };

    window.__chessDebug = () => ({
        fen: chessGame ? chessGame.getFen() : null,
        piecesCount: state.pieces ? Object.keys(state.pieces).length : 0,
        piecesKeys: state.pieces ? Object.keys(state.pieces) : null,
        tilesCount: state.tiles ? Object.keys(state.tiles).length : 0,
        renderStatus,
        lastRenderError,
        piecesRoot: !!state.piecesRoot,
        boardRoot: !!state.boardRoot,
        listenersSetup: state.listenersSetup,
        hasUI: !!(state.ui && state.ui.obj),
        uiPos: state.ui ? state.ui.savedPos : null,
        uiScale: state.ui ? state.ui.savedScale : null,
        isCulled: isCulled,
        whitePlayer: state.gameState?.whitePlayer,
        blackPlayer: state.gameState?.blackPlayer
    });

    // --- Check for BS availability ---
    if (window.BS) {
        initGame();
    } else {
        window.addEventListener("unity-loaded", initGame);
        window.addEventListener("bs-loaded", initGame);
    }

})();