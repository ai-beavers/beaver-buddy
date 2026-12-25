import path from 'node:path';
import { app, BrowserWindow, ipcMain, powerMonitor, screen } from 'electron';
import { applySessionHardening, applyWindowHardening } from './hardening';
import { parseInjectXp, parseKeychainService, parseQuipFlags, hasMrrPollNowFlag } from './flags';
import {
  AGENT_ATTENTION_CHANNEL,
  BOUNDS_CHANGED_CHANNEL,
  EASTER_EGG_EVENT_CHANNEL,
  FORCE_WORK_CHANNEL,
  HATCH_START_CHANNEL,
  INPUT_CAPTURE_MODE_CHANNEL,
  PAUSE_CHANGED_CHANNEL,
  PET_CHANGED_CHANNEL,
  PLAY_ANIMATION_CHANNEL,
  QUIP_CHANGED_CHANNEL,
} from './ipc-channels';
import { loadOnboardingState, saveOnboardingState } from './onboarding';
import { createPauseState, isPaused, setSystemPause, toggleManualPause, type PauseState } from './pause-state';
import { createTray, formatPetLabel } from './tray';
import { configureAlwaysOnTop, fitWindowToWorkArea, getOverlayWindowBounds, getPrimaryWorkAreaInfo, onWorkAreaChanged, setCaptureMode, type CaptureMode } from './overlay-adapter';
import { XpEngine, type PetUpdate } from './xp/engine';
import { migrateIfNeeded } from './xp/migrate';
import { UsageTracker } from './usage/tracker';
import { todayTotalTokens } from './usage/totals';
import { loadDailyUsageStore, mergeTotalsIntoDailyStore, saveDailyUsageStore } from './usage/daily-store';
import { createDetectorState, detectEvents } from './quips/detectors';
import { QUIP_DISPLAY_DURATION_MS } from './quips/quip-config';
import { type QuipTrigger } from './quips/quips';
import { createSchedulerState, schedule, type SchedulerState } from './quips/scheduler';
import { xpForLevel, type Stage } from './xp/curve';
import { MrrEngine } from './mrr/mrr-engine';
import { loadSettingsState, saveSettingsState, type SettingsState } from './mrr/settings-store';
import { openSettingsWindow } from './mrr/settings-window';
import { setUnpackagedDockIcon } from './app-icon';
import { AgentHookDetector } from './agent-hooks/detector';
import {
  getAllAgentHookStatuses,
  installAgentHook,
  uninstallAgentHook,
} from './agent-hooks/multi-agent-installer';
import { mapAgentTransitionToReaction } from './agent-hooks/reaction-mapper';
import { ACHIEVEMENTS, evaluateAchievements } from './profile/achievements';
import {
  computeActiveStreak,
  formatLocalDateKey,
  loadProfile,
  recordActiveDate,
  saveProfile,
  type PetProfile,
} from './profile/profile-store';

const SMOKE_DELAY_MS = 3000;

// Enforce a single running instance. A second launch terminates immediately
// and, on Windows, asks the first instance to surface its window.
const singleInstanceLock = app.requestSingleInstanceLock();
if (!singleInstanceLock) {
  app.quit();
  process.exit(0);
}

app.on('second-instance', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  }
});

let pauseState: PauseState = createPauseState();
let mainWindow: BrowserWindow | null = null;
// Electron has no getter for ignoreMouseEvents, so we track what we set.
let ignoresMouseEvents = false;
// Current input-capture mode of the overlay; kept in sync with the
// ignoreMouseEvents state because Electron has no getter for it.
let currentCaptureMode: CaptureMode = 'hover-forward';
let quipSchedulerState: SchedulerState = createSchedulerState();
// A quip fired before did-finish-load would be dropped by webContents.send
// yet still burn the scheduler cooldown, silently suppressing the next
// visible quip. So fireQuip is a full no-op until the page has loaded;
// launch-time evolution is replayed inside the did-finish-load handler from
// the engine's getLastUpdate() — the same resend pattern as PET_CHANGED.
let rendererReadyForQuips = false;

function broadcastPaused(): void {
  mainWindow?.webContents.send(PAUSE_CHANGED_CHANNEL, isPaused(pauseState));
}

// Runs every trigger through the real scheduler (cooldown + no-immediate-
// repeat); only sends IPC when the scheduler actually picks a quip.
function fireQuip(trigger: QuipTrigger, evolvedStage?: Stage): void {
  if (!rendererReadyForQuips) return;
  const result = schedule(quipSchedulerState, trigger, Date.now(), Math.random, evolvedStage);
  quipSchedulerState = result.state;
  if (result.text) {
    mainWindow?.webContents.send(QUIP_CHANGED_CHANNEL, { text: result.text, durationMs: QUIP_DISPLAY_DURATION_MS });
  }
}

function appIconPath(): string {
  // .ico on Windows (multi-resolution, native taskbar sharpness — mirrors the
  // settings window, #59). macOS/Linux keep the opaque 1024² RGB master, no
  // baked squircle (Apple HIG / Icon Composer). Packaged .app uses
  // assets/beaver-buddy-icon.icns via electron-builder; unpackaged Dock uses
  // setUnpackagedDockIcon (masks in-process — dock.setIcon bypasses the system).
  return path.join(
    app.getAppPath(),
    'assets',
    process.platform === 'win32' ? 'icon.ico' : 'beaver-buddy-icon.png',
  );
}

function createWindow(): BrowserWindow {
  const initialBounds = getOverlayWindowBounds(screen.getPrimaryDisplay());

  const win = new BrowserWindow({
    x: initialBounds.x,
    y: initialBounds.y,
    width: initialBounds.width,
    height: initialBounds.height,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    hasShadow: false,
    focusable: false,
    resizable: false,
    backgroundColor: '#00000000',
    icon: appIconPath(),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  configureAlwaysOnTop(win);
  setCaptureMode(win, 'hover-forward');
  ignoresMouseEvents = true;

  applyWindowHardening(win);

  win.loadFile(path.join(app.getAppPath(), 'dist', 'renderer', 'index.html')).catch((error: unknown) => {
    console.error('Failed to load renderer:', error);
    app.exit(1);
  });

  win.on('closed', () => {
    mainWindow = null;
  });

  return win;
}

function printSmokeResultAndExit(win: BrowserWindow): void {
  setTimeout(() => {
    const result = {
      windowCreated: !win.isDestroyed(),
      alwaysOnTop: win.isAlwaysOnTop(),
      ignoresMouse: ignoresMouseEvents,
      // Like ignoreMouseEvents, transparency has no Electron getter — it is
      // set once at window construction and cannot change afterwards.
      transparent: true,
      paused: isPaused(pauseState),
      // Windows transparent frameless windows are enlarged by ~3px by the OS,
      // so exact equality fails. Allow a small tolerance in each dimension.
      boundsMatchWorkArea: (() => {
        const wb = win.getBounds();
        const wa = getOverlayWindowBounds(screen.getPrimaryDisplay());
        const tolerance = 4;
        return (
          Math.abs(wb.x - wa.x) <= tolerance &&
          Math.abs(wb.y - wa.y) <= tolerance &&
          Math.abs(wb.width - wa.width) <= tolerance &&
          Math.abs(wb.height - wa.height) <= tolerance
        );
      })(),
    };
    process.stdout.write(`${JSON.stringify(result)}\n`);
    app.exit(0);
  }, SMOKE_DELAY_MS);
}

app.whenReady().then(async () => {
  applySessionHardening();

  // Unpackaged only: Electron.app has no bundle icon, so set Dock manually
  // with a squircle mask. Packaged builds keep the system-masked .icns.
  setUnpackagedDockIcon(appIconPath());

  const stateDir = app.getPath('userData');

  // Hatch replay for QA: delete the onboarding-state.json file in the app's
  // userData directory and relaunch. A missing/corrupt file loads as
  // hatched:false, so the sequence plays again. Persisted at trigger time,
  // not sequence completion, to guarantee exactly-once even if the app is
  // killed mid-sequence (~6s window).
  const onboarding = loadOnboardingState(stateDir);
  const shouldHatch = !onboarding.hatched;
  if (shouldHatch) {
    await saveOnboardingState(stateDir, { hatched: true });
  }

  mainWindow = createWindow();

  // Renderer-driven input-capture switching: the overlay starts in hover-
  // forward (mousemove reaches the renderer, clicks pass through), then
  // toggles to full-capture when the cursor enters the pet or the pet is
  // grabbed. Main validates the payload and deduplicates against the
  // current mode to avoid unnecessary setIgnoreMouseEvents calls.
  ipcMain.on(INPUT_CAPTURE_MODE_CHANNEL, (event, mode: unknown) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (event.senderFrame !== mainWindow.webContents.mainFrame) return;
    if (mode === currentCaptureMode) return;
    if (mode !== 'hover-forward' && mode !== 'full-capture') return;
    setCaptureMode(mainWindow, mode);
    currentCaptureMode = mode;
    ignoresMouseEvents = mode === 'hover-forward';
  });

  // Secret easter egg signals from the renderer (strictly allowlisted).
  ipcMain.on(EASTER_EGG_EVENT_CHANNEL, (event, kind: unknown) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (event.senderFrame !== mainWindow.webContents.mainFrame) return;
    if (kind === 'angry') {
      fireQuip('angry');
    }
  });

  // Load local pet profile (custom name, active days, achievements) and durable
  // daily per-model token aggregate store.
  let profile: PetProfile = recordActiveDate(loadProfile(stateDir), formatLocalDateKey());
  await saveProfile(stateDir, profile);
  let dailyUsageStore = loadDailyUsageStore(stateDir);

  // Own local agent-hook detector (M3/P1 — no Herdr dependency, zero network).
  const agentDetector = new AgentHookDetector({ stateDir });
  agentDetector.onTransition((transition) => {
    mainWindow?.webContents.send(AGENT_ATTENTION_CHANNEL, transition.current === 'needs-attention');
    const reaction = mapAgentTransitionToReaction(transition);
    if (reaction.animation) {
      mainWindow?.webContents.send(PLAY_ANIMATION_CHANNEL, reaction.animation);
    }
    if (reaction.quipTrigger) {
      fireQuip(reaction.quipTrigger);
    }
  });
  agentDetector.start();
  app.on('will-quit', () => {
    agentDetector.stop();
  });

  let lastWorkArea = getPrimaryWorkAreaInfo();
  fitWindowToWorkArea(mainWindow, lastWorkArea);

  const unsubscribeWorkArea = onWorkAreaChanged((next) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (
      next.x === lastWorkArea.x &&
      next.y === lastWorkArea.y &&
      next.width === lastWorkArea.width &&
      next.height === lastWorkArea.height
    ) {
      return;
    }
    lastWorkArea = next;
    fitWindowToWorkArea(mainWindow, next);
    mainWindow.webContents.send(BOUNDS_CHANGED_CHANNEL, {
      width: next.width,
      height: next.height,
    });
  });

  mainWindow.on('closed', () => {
    unsubscribeWorkArea();
  });

  const keychainService = parseKeychainService(process.argv);
  const mrrPollNowOnModeSwitch = hasMrrPollNowFlag(process.argv);
  let growthSettings: SettingsState = loadSettingsState(stateDir);

  // Prime the usage tracker first so migration can read the latest,
  // cache-free lifetime-by-model totals before the engine ever loads state.
  // The tracker is created here and reused for the settings window, tray,
  // and the engine's attach below.
  let usageTracker: UsageTracker = new UsageTracker();
  usageTracker.setEnabledSources({
    claude: growthSettings.claudeEnabled,
    codex: growthSettings.codexEnabled,
    pi: growthSettings.piEnabled ?? false,
    kimi: growthSettings.kimiEnabled ?? false,
    opencode: growthSettings.opencodeEnabled ?? false,
  });
  usageTracker.refresh();
  await migrateIfNeeded(stateDir, usageTracker.getTotals());

  const xpEngine = new XpEngine(stateDir);
  xpEngine.setMode(growthSettings.mode);

  const mrrEngine = new MrrEngine({
    xpEngine,
    getMode: () => growthSettings.mode,
    getSecretStoreDir: () => stateDir,
    getKeychainService: () => keychainService,
    getConnected: () => ({ stripe: growthSettings.stripeConnected, revenuecat: growthSettings.revenuecatConnected }),
  });
  mrrEngine.start();

  // Named (not inline) so the QA-only --open-growth-settings flag below can
  // invoke the exact same code path the tray's Connect… / Settings… clicks
  // do — a native tray menu item can't be clicked via CDP, so a
  // scriptable flag is the only way to drive it, same family as --quip.
  function applyUsageEnabled(next: SettingsState): void {
    usageTracker?.setEnabledSources({
      claude: next.claudeEnabled,
      codex: next.codexEnabled,
      pi: next.piEnabled ?? false,
      kimi: next.kimiEnabled ?? false,
      opencode: next.opencodeEnabled ?? false,
    });
  }
  function openGrowthSettings(): void {
    openSettingsWindow({
      stateDir,
      keychainService,
      getSettings: () => growthSettings,
      getXpState: () => {
        const state = xpEngine.getState();
        return {
          xp: state.xp,
          level: state.level,
          stage: state.stage,
          currentLevelXp: xpForLevel(state.level),
          nextLevelXp: xpForLevel(state.level + 1),
          lastSeenByModel: xpEngine.getLastSeenByModel(),
        };
      },
      onSettingsChanged: (next) => {
        growthSettings = next;
        xpEngine.setMode(growthSettings.mode);
        applyUsageEnabled(growthSettings);
        tray.refresh();
        if (growthSettings.mode === 'mrr' && mrrPollNowOnModeSwitch) void mrrEngine.pollNow();
      },
      onForceWork: () => {
        mainWindow?.webContents.send(FORCE_WORK_CHANNEL);
      },
      onPlayAnimation: (animation) => {
        mainWindow?.webContents.send(PLAY_ANIMATION_CHANNEL, animation);
        if (animation === 'reading') {
          fireQuip('reading');
        }
      },
      getProfile: () => {
        const todayKey = formatLocalDateKey();
        return {
          petName: profile.petName,
          activeDays: profile.activeDates.length,
          streakDays: computeActiveStreak(profile.activeDates, todayKey),
          unlockedAchievements: ACHIEVEMENTS.map((def) => ({
            id: def.id,
            title: def.title,
            description: def.description,
            unlocked: Boolean(profile.unlockedAchievements[def.id]),
          })),
        };
      },
      onSavePetName: async (petName) => {
        profile = { ...profile, petName };
        await saveProfile(stateDir, profile);
        tray.tray.setToolTip(profile.petName);
        tray.refresh();
      },
      getHookStatus: () => {
        const statuses = getAllAgentHookStatuses(stateDir);
        const snap = agentDetector.getSnapshot();
        return {
          installed: statuses.claude.installed,
          aggregateState: snap.aggregateState,
          activeSessions: snap.activeCount,
          agents: {
            claude: statuses.claude.installed,
            codex: statuses.codex.installed,
            pi: statuses.pi.installed,
            kimi: statuses.kimi.installed,
            opencode: statuses.opencode.installed,
          },
        };
      },
      onToggleHooks: (enabled, agent = 'claude') => {
        if (enabled) {
          installAgentHook(agent, stateDir);
        } else {
          uninstallAgentHook(agent, stateDir);
        }
        const statuses = getAllAgentHookStatuses(stateDir);
        const snap = agentDetector.getSnapshot();
        return {
          installed: statuses.claude.installed,
          aggregateState: snap.aggregateState,
          activeSessions: snap.activeCount,
          agents: {
            claude: statuses.claude.installed,
            codex: statuses.codex.installed,
            pi: statuses.pi.installed,
            kimi: statuses.kimi.installed,
            opencode: statuses.opencode.installed,
          },
        };
      },
      getUsageSources: () => {
        usageTracker?.refresh();
        return (
          usageTracker?.getSourcesSnapshot() ?? {
            claude: { enabled: false, logsFound: false, connected: false, lifetimeTokens: 0, todayTokens: 0 },
            codex: { enabled: false, logsFound: false, connected: false, lifetimeTokens: 0, todayTokens: 0 },
            pi: { enabled: false, logsFound: false, connected: false, lifetimeTokens: 0, todayTokens: 0 },
            kimi: { enabled: false, logsFound: false, connected: false, lifetimeTokens: 0, todayTokens: 0 },
            opencode: { enabled: false, logsFound: false, connected: false, lifetimeTokens: 0, todayTokens: 0 },
          }
        );
      },
      onUsageEnabledChanged: applyUsageEnabled,
    });
  }

  const debugTrayMenu = process.argv.includes('--debug-tray-menu');
  const tray = createTray(
    {
      isPaused: () => isPaused(pauseState),
      onTogglePause: () => {
        pauseState = toggleManualPause(pauseState);
        broadcastPaused();
      },
      getPetLabel: () => `${profile.petName} · ${formatPetLabel(xpEngine.getState())}`,
      getGrowthMode: () => growthSettings.mode,
      isMrrAvailable: () => growthSettings.stripeConnected || growthSettings.revenuecatConnected,
      onSelectGrowthMode: async (mode) => {
        if (mode === 'mrr' && !(growthSettings.stripeConnected || growthSettings.revenuecatConnected)) return;
        growthSettings = { ...growthSettings, mode };
        await saveSettingsState(stateDir, growthSettings);
        xpEngine.setMode(growthSettings.mode);
        if (mode === 'mrr' && mrrPollNowOnModeSwitch) void mrrEngine.pollNow();
      },
      onOpenGrowthSettings: openGrowthSettings,
      onOpenConnect: openGrowthSettings,
    },
    debugTrayMenu ? (labels) => process.stdout.write(`TRAY_MENU: ${JSON.stringify(labels)}\n`) : undefined,
  );
  tray.tray.setToolTip(profile.petName);

  if (process.argv.includes('--open-growth-settings')) openGrowthSettings();
  function syncProfileAndDaily(totals: ReturnType<UsageTracker['getTotals']>, nowDate: Date, emitAchievementQuip: boolean): void {
    const todayKey = formatLocalDateKey(nowDate);
    const todayTokens = todayTotalTokens(totals, nowDate.getTime());

    // Durable daily per-model aggregate persistence (M4/P1 WAVE-2)
    const mergedDaily = mergeTotalsIntoDailyStore(dailyUsageStore, totals, nowDate);
    if (mergedDaily.changed) {
      dailyUsageStore = mergedDaily.store;
      void saveDailyUsageStore(stateDir, dailyUsageStore).catch((err: unknown) => {
        console.error('Failed to save daily usage store:', err);
      });
    }

    // Active-day recording + achievement evaluation (M4/P3)
    const prevProfile = profile;
    const withDate = recordActiveDate(profile, todayKey);
    const pet = xpEngine.getState();
    const evaluated = evaluateAchievements(withDate, {
      hatched: true,
      level: pet.level,
      stage: pet.stage,
      lifetimeTokens: totals.lifetime.totalTokens,
      todayTokens,
      now: nowDate,
    });
    profile = evaluated.profile;
    if (profile !== prevProfile) {
      void saveProfile(stateDir, profile).catch((err: unknown) => {
        console.error('Failed to save profile:', err);
      });
    }
    if (emitAchievementQuip && evaluated.newlyUnlocked.length > 0) {
      fireQuip('achievement');
    }
  }

  // Registered before any accrual (--inject-xp, tracker attach) so every
  // update — including a launch-time stage crossing — flows through here
  // and lands in the engine's getLastUpdate() for the resend below.
  xpEngine.onUpdate((update: PetUpdate) => {
    tray.refresh();
    mainWindow?.webContents.send(PET_CHANGED_CHANNEL, update);
    if (update.evolvingTo) {
      fireQuip('evolution', update.evolvingTo);
    }
    syncProfileAndDaily(usageTracker.getTotals(), new Date(), rendererReadyForQuips);
  });

  const injectXpAmount = parseInjectXp(process.argv);
  if (injectXpAmount !== null) {
    await xpEngine.injectXp(injectXpAmount);
  }

  usageTracker.start();
  await xpEngine.attachTracker(usageTracker);
  // Run initial daily-store merge and achievement evaluation immediately on
  // startup rather than waiting for the first 60s refresh tick.
  syncProfileAndDaily(usageTracker.getTotals(), new Date(), false);

  // codingSession/spend-tier/idle detection rides the tracker's own refresh
  // cadence via onTick (fires whether usage changed or not — idle detection
  // needs the zero-delta ticks too) rather than a second polling loop.
  let detectorState = createDetectorState();
  let lastNightOwlDate: string | null = null;
  let lastBuildFridayDate: string | null = null;
  let lastMorningDate: string | null = null;
  let lastEveningDate: string | null = null;
  usageTracker.onTick((totals) => {
    const nowMs = Date.now();
    const nowDate = new Date(nowMs);
    const todayKey = formatLocalDateKey(nowDate);
    const todayTokens = todayTotalTokens(totals, nowMs);

    syncProfileAndDaily(totals, nowDate, true);

    const result = detectEvents(detectorState, {
      nowMs,
      lifetimeTokens: totals.lifetime.totalTokens,
      todayTokens,
    });
    detectorState = result.state;
    for (const event of result.events) fireQuip(event);

    // Time-reactive easter eggs (local clock only, zero network):
    // Night-Owl (00:00–04:59), Build Fridays (Fridays), Morning (06:00–10:59),
    // Evening (18:00–22:59) — each at most once per day.
    const hour = nowDate.getHours();
    if (hour >= 0 && hour < 5 && lastNightOwlDate !== todayKey) {
      lastNightOwlDate = todayKey;
      fireQuip('nightOwl');
    } else if (nowDate.getDay() === 5 && lastBuildFridayDate !== todayKey) {
      lastBuildFridayDate = todayKey;
      fireQuip('buildFriday');
    } else if (hour >= 6 && hour < 11 && lastMorningDate !== todayKey) {
      lastMorningDate = todayKey;
      fireQuip('morning');
    } else if (hour >= 18 && hour < 23 && lastEveningDate !== todayKey) {
      lastEveningDate = todayKey;
      fireQuip('evening');
    }
  });

  // webContents.send before the renderer has finished loading (and
  // attached its onPetChanged listener) is silently dropped, so the latest
  // engine update — including any evolution launch-time accrual already
  // triggered — is (re-)sent once the page is ready to receive it.
  mainWindow.webContents.once('did-finish-load', () => {
    // Send the initial bounds explicitly so the renderer never has to infer
    // the work area from window.innerWidth/Height.
    mainWindow?.webContents.send(BOUNDS_CHANGED_CHANNEL, {
      width: lastWorkArea.width,
      height: lastWorkArea.height,
    });

    // Hatch first: the renderer suppresses the animated evolution for pet
    // updates that arrive while a hatch is active, which only works if the
    // hatch message lands before a launch-time evolving update.
    if (shouldHatch) {
      mainWindow?.webContents.send(HATCH_START_CHANNEL);
    }
    const lastUpdate = xpEngine.getLastUpdate();
    mainWindow?.webContents.send(PET_CHANGED_CHANNEL, lastUpdate);

    // Replay current coding-agent attention state so a pre-existing drop file
    // scanned before did-finish-load still displays the `!` sign immediately.
    mainWindow?.webContents.send(
      AGENT_ATTENTION_CHANNEL,
      agentDetector.getSnapshot().aggregateState === 'needs-attention',
    );

    // From here on quips reach the renderer; earlier fireQuip calls were
    // no-ops (see rendererReadyForQuips), so nothing has burned the
    // cooldown yet and each launch-time trigger below fires exactly once.
    rendererReadyForQuips = true;

    // Launch-time evolution (e.g. --inject-xp crossing a stage) emitted
    // before the page loaded: replay it here, exactly like the PET_CHANGED
    // resend above. Live evolutions after this point flow through
    // xpEngine.onUpdate as normal.
    if (lastUpdate.evolvingTo) {
      fireQuip('evolution', lastUpdate.evolvingTo);
    }

    // Scripted --quip triggers next, so a QA launch can control exactly
    // what fires (and, with two flags, demonstrate cooldown suppression)
    // without racing the automatic appStart trigger below.
    for (const trigger of parseQuipFlags(process.argv)) {
      fireQuip(trigger, trigger === 'evolution' ? xpEngine.getState().stage : undefined);
    }

    // appStart is suppressed on the hatch launch (hatch owns the first
    // impression) and, incidentally, by the cooldown if an evolution or
    // --quip trigger above already fired — same mechanism, no special-casing.
    if (!shouldHatch) {
      fireQuip('appStart');
    }
  });

  powerMonitor.on('suspend', () => {
    pauseState = setSystemPause(pauseState, true);
    broadcastPaused();
  });
  powerMonitor.on('resume', () => {
    pauseState = setSystemPause(pauseState, false);
    broadcastPaused();
  });

  if (process.argv.includes('--smoke')) {
    printSmokeResultAndExit(mainWindow);
  }
}).catch((error: unknown) => {
  console.error('Failed to start Beaver Buddy:', error);
  app.exit(1);
});
