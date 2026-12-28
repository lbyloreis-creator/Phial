import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Droplets,
  Minimize2,
  Maximize2,
  Pause,
  PictureInPicture2,
  Play,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { PotionOrb, type PourEvent } from './components/PotionOrb';
import {
  formatTime,
  getBreakSummary,
  TimerCard,
  type TimerStatus,
} from './components/TimerCard';
import { TinyMiniOrb } from './components/TinyMiniOrb';
import { DesktopFloatingOrb } from './components/DesktopFloatingOrb';
import { PotionShelf } from './components/PotionShelf';
import { LanternIsland } from './components/LanternIsland';
import {
  generateCustomBrew,
  pickRandomPotion,
  type PotionPalette,
  type SavedPotion,
} from './lib/potions';
import { soundEngine } from './lib/sound';
import {
  loadSavedPotions,
  loadSettings,
  savePotions,
  saveSettings,
} from './lib/storage';

type ViewTab = 'timer' | 'island' | 'shelf';
type OrbDisplaySize = 'desk' | 'tiny';

interface DocumentPictureInPictureAPI {
  requestWindow: (options?: { width?: number; height?: number }) => Promise<Window>;
  window?: Window | null;
}

function getDocPiP(): DocumentPictureInPictureAPI | null {
  if (typeof window === 'undefined') return null;
  const api = (window as unknown as { documentPictureInPicture?: DocumentPictureInPictureAPI })
    .documentPictureInPicture;
  return api && typeof api.requestWindow === 'function' ? api : null;
}

export default function App() {
  const initialSettings = useRef(loadSettings()).current;
  const isDesktopOrb =
    typeof window !== 'undefined' &&
    (Boolean(window.electronOrb?.isElectron) ||
      new URLSearchParams(window.location.search).get('desktop') === '1');

  useEffect(() => {
    if (isDesktopOrb) {
      document.documentElement.setAttribute('data-desktop-orb', 'true');
    } else {
      document.documentElement.removeAttribute('data-desktop-orb');
    }
  }, [isDesktopOrb]);

  const [view, setView] = useState<ViewTab>('timer');
  const [orbSizeMode, setOrbSizeMode] = useState<OrbDisplaySize>('desk');
  const [floatingTinyOnly, setFloatingTinyOnly] = useState(false);

  const [durationMinutes, setDurationMinutes] = useState(initialSettings.durationMinutes);
  const [muted, setMuted] = useState(initialSettings.muted);
  const [mixMode, setMixMode] = useState<'mix' | 'fresh'>(initialSettings.mixMode);

  const [status, setStatus] = useState<TimerStatus>('idle');
  const [totalSeconds, setTotalSeconds] = useState(initialSettings.durationMinutes * 60);
  const [remainingSeconds, setRemainingSeconds] = useState(initialSettings.durationMinutes * 60);

  const [palette, setPalette] = useState<PotionPalette>(() => pickRandomPotion());
  const [pourEvent, setPourEvent] = useState<PourEvent | null>(null);
  const [savedPotions, setSavedPotions] = useState<SavedPotion[]>(() => loadSavedPotions());

  // Always-on-top Picture-in-Picture state
  const [pipWindow, setPipWindow] = useState<Window | null>(null);
  const [videoPipActive, setVideoPipActive] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const pourCounterRef = useRef(1);
  const endTimeRef = useRef<number | null>(null);
  const mainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const hiddenVideoRef = useRef<HTMLVideoElement | null>(null);
  const deskImpulseRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const toastTimerRef = useRef<number | null>(null);

  const isPinned = Boolean(pipWindow) || videoPipActive || floatingTinyOnly;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4200);
  }, []);

  // Persist user preferences cleanly
  useEffect(() => {
    saveSettings({ durationMinutes, muted, mixMode });
  }, [durationMinutes, muted, mixMode]);

  useEffect(() => {
    savePotions(savedPotions);
  }, [savedPotions]);

  // Sync browser tab title while focusing
  useEffect(() => {
    if (status === 'running') {
      document.title = `${formatTime(remainingSeconds)} · Phial`;
    } else if (status === 'paused') {
      document.title = `Paused · Phial`;
    } else {
      document.title = 'Phial — Focus Potion Timer';
    }
  }, [status, remainingSeconds]);

  // Trigger a gorgeous new random color pour & swirl inside the glass orb
  const triggerPourMix = useCallback(
    (kind: 'mix' | 'complete' | 'preview', specificPalette?: PotionPalette, recordMinutes?: number) => {
      const nextPalette = specificPalette ?? generateCustomBrew(palette.id);
      const fromPalette = palette;
      pourCounterRef.current += 1;

      setPalette(nextPalette);
      setPourEvent({
        id: pourCounterRef.current,
        palette: nextPalette,
        fromPalette,
        kind,
      });

      if (kind === 'complete') {
        soundEngine.playComplete(muted);
      } else {
        soundEngine.playPour(muted);
      }

      if (kind === 'complete') {
        const entry: SavedPotion = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          palette: nextPalette,
          mixedFrom: fromPalette.name,
          durationMinutes: recordMinutes ?? durationMinutes,
          completedAt: Date.now(),
        };
        setSavedPotions((prev) => [entry, ...prev]);
      }
    },
    [palette, muted, durationMinutes]
  );

  // Accurate drift-free countdown loop
  useEffect(() => {
    if (status !== 'running') return;

    const tick = () => {
      if (!endTimeRef.current) return;
      const left = (endTimeRef.current - Date.now()) / 1000;
      if (left <= 0) {
        endTimeRef.current = null;
        setRemainingSeconds(0);
        setStatus('completed');
        const completedMins = Math.max(1, Math.round(totalSeconds / 60));
        triggerPourMix('complete', undefined, totalSeconds <= 10 ? 1 : completedMins);
      } else {
        setRemainingSeconds(left);
      }
    };

    tick();
    const id = window.setInterval(tick, 100);
    return () => window.clearInterval(id);
  }, [status, totalSeconds, triggerPourMix]);

  // Compute liquid fill level strictly tracking the running timer up to 100%
  const progress =
    totalSeconds > 0 ? Math.max(0, Math.min(1, 1 - remainingSeconds / totalSeconds)) : 0;

  let fillLevel = 0;
  if (status === 'idle') {
    if (pourEvent?.kind === 'preview') {
      fillLevel = 0.72;
    } else {
      fillLevel = mixMode === 'mix' ? 0.24 : 0.0;
    }
  } else if (status === 'running' || status === 'paused') {
    // Continuously fills upward from empty to brimming full as the timer runs
    fillLevel =
      mixMode === 'mix'
        ? 0.24 + progress * 0.74
        : Math.max(0.015, progress * 0.985);
  } else if (status === 'completed') {
    fillLevel = 0.98;
  }

  const handleDurationChange = (mins: number) => {
    setDurationMinutes(mins);
    if (status === 'idle' || status === 'completed') {
      setTotalSeconds(mins * 60);
      setRemainingSeconds(mins * 60);
      if (status === 'completed') setStatus('idle');
    }
  };

  const handleStart = (customSeconds?: number) => {
    const secs = customSeconds ?? durationMinutes * 60;
    if (status === 'completed' && mixMode === 'fresh') {
      // Pick a fresh random potion color for the new fill session
      setPalette(generateCustomBrew(palette.id));
    }
    setTotalSeconds(secs);
    setRemainingSeconds(secs);
    endTimeRef.current = Date.now() + secs * 1000;
    setStatus('running');
    soundEngine.playStart(muted);

    // Subtle slosh ripple when starting
    deskImpulseRef.current.x += 22;
  };

  const handlePauseToggle = () => {
    if (status === 'running') {
      endTimeRef.current = null;
      setStatus('paused');
    } else if (status === 'paused') {
      endTimeRef.current = Date.now() + remainingSeconds * 1000;
      setStatus('running');
      soundEngine.playStart(muted);
    }
  };

  const handleReset = () => {
    endTimeRef.current = null;
    setStatus('idle');
    setPourEvent(null);
    setTotalSeconds(durationMinutes * 60);
    setRemainingSeconds(durationMinutes * 60);
  };

  // Close active Picture-in-Picture cleanly
  const closeAllPiP = useCallback(async () => {
    if (pipWindow && !pipWindow.closed) {
      pipWindow.close();
    }
    setPipWindow(null);
    if (document.pictureInPictureElement) {
      try {
        await document.exitPictureInPicture();
      } catch {
        // Ignore safely
      }
    }
    setVideoPipActive(false);
  }, [pipWindow]);

  // Real Always-on-Top OS Floating Window via Document PiP -> Video PiP -> In-Page Tiny Orb fallback
  const handlePinToggle = useCallback(async () => {
    if (pipWindow && !pipWindow.closed) {
      pipWindow.close();
      setPipWindow(null);
      return;
    }

    if (videoPipActive && document.pictureInPictureElement) {
      try {
        await document.exitPictureInPicture();
      } catch {
        // Ignore
      }
      setVideoPipActive(false);
      return;
    }

    // 1. Try Chrome/Edge Document Picture-in-Picture (interactive tiny always-on-top glass orb!)
    const docPiP = getDocPiP();
    if (docPiP) {
      try {
        const win = await docPiP.requestWindow({ width: 148, height: 148 });
        // Copy stylesheets & fonts cleanly into floating PiP document
        document.querySelectorAll('link[rel="stylesheet"], style').forEach((node) => {
          win.document.head.appendChild(node.cloneNode(true));
        });
        win.document.title = 'Phial';
        win.document.body.style.margin = '0';
        win.document.body.style.background = '#141416';
        win.document.body.style.display = 'flex';
        win.document.body.style.alignItems = 'center';
        win.document.body.style.justifyContent = 'center';
        win.document.body.style.height = '100vh';
        win.document.body.style.overflow = 'hidden';

        win.addEventListener('pagehide', () => {
          setPipWindow(null);
        });

        setPipWindow(win);
        setFloatingTinyOnly(false);
        return;
      } catch {
        // Fall through to Video PiP or in-page tiny orb
      }
    }

    // 2. Try Canvas -> Video Picture-in-Picture (Safari / Firefox / fallback OS floating orb)
    const canvas = mainCanvasRef.current;
    const video = hiddenVideoRef.current;
    if (canvas && video && typeof canvas.captureStream === 'function' && video.requestPictureInPicture) {
      try {
        const stream = canvas.captureStream(60);
        video.srcObject = stream;
        await video.play();
        await video.requestPictureInPicture();
        setVideoPipActive(true);
        setFloatingTinyOnly(false);
        return;
      } catch {
        // Fall through cleanly to in-page draggable tiny orb
      }
    }

    // 3. Sandbox fallback: switch straight to the draggable send-button-sized floating orb
    setFloatingTinyOnly((prev) => !prev);
    showToast('Pinned as tiny floating orb. Open in its own tab for desktop always-on-top.');
  }, [pipWindow, videoPipActive, showToast]);

  // Listen for Video PiP exit event
  useEffect(() => {
    const video = hiddenVideoRef.current;
    if (!video) return;
    const onLeave = () => setVideoPipActive(false);
    video.addEventListener('leavepictureinpicture', onLeave);
    return () => video.removeEventListener('leavepictureinpicture', onLeave);
  }, []);

  const breakText = getBreakSummary(durationMinutes);
  const deskOrbSize = orbSizeMode === 'tiny' ? 76 : 228;

  // Content rendered inside real OS always-on-top Document PiP window
  const pipOrbContent = pipWindow ? (
    <div className="relative group w-full h-full flex items-center justify-center bg-[#141416] select-none">
      <PotionOrb
        size={112}
        fillLevel={fillLevel}
        palette={palette}
        pourEvent={pourEvent}
        isActive={status === 'running'}
        showProgressRing
        progress={status === 'idle' ? 0 : status === 'completed' ? 1 : progress}
        onClick={() => {
          if (status === 'idle' || status === 'completed') handleStart();
          else handlePauseToggle();
        }}
      />
      <div className="absolute bottom-2 inset-x-0 flex items-center justify-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
        <button
          type="button"
          onClick={() => {
            if (status === 'idle' || status === 'completed') handleStart();
            else handlePauseToggle();
          }}
          className="flex items-center justify-center w-7 h-7 rounded-full bg-[#242428]/90 border border-white/15 text-white hover:bg-[#ee8c91] hover:text-[#141416] transition-colors cursor-pointer"
          aria-label={status === 'running' ? 'Pause timer' : 'Start timer'}
        >
          {status === 'running' ? (
            <Pause className="w-3.5 h-3.5 fill-current" />
          ) : (
            <Play className="w-3.5 h-3.5 fill-current" />
          )}
        </button>
        <button
          type="button"
          onClick={() => triggerPourMix('preview')}
          className="flex items-center justify-center w-7 h-7 rounded-full bg-[#242428]/90 border border-white/15 text-zinc-200 hover:bg-white/20 transition-colors cursor-pointer"
          aria-label="Mix new color"
        >
          <Droplets className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  ) : null;

  if (isDesktopOrb) {
    return (
      <DesktopFloatingOrb
        fillLevel={fillLevel}
        palette={palette}
        pourEvent={pourEvent}
        status={status}
        remainingSeconds={remainingSeconds}
        durationMinutes={durationMinutes}
        progress={status === 'idle' ? 0 : status === 'completed' ? 1 : progress}
        breakText={breakText}
        onChangeDuration={handleDurationChange}
        onStart={handleStart}
        onPauseToggle={handlePauseToggle}
        onReset={handleReset}
        onMixColor={() => triggerPourMix('preview')}
      />
    );
  }

  return (
    <div className="relative min-h-screen w-full bg-[#141416] text-[#f4f4f6] flex flex-col overflow-x-hidden">
      {/* Subtle atmospheric light cast by the active potion behind the stage */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 transition-all duration-1000"
        style={{
          background: `radial-gradient(circle at 42% 48%, ${palette.glow.replace(/[\d.]+\)$/, '0.16)')} 0%, rgba(20, 20, 22, 0) 46%)`,
        }}
      />

      {/* Hidden video node supporting native Video Picture-in-Picture fallback */}
      <video ref={hiddenVideoRef} muted playsInline className="hidden" />

      {/* Minimal 3-Zone Top Bar */}
      <header className="relative z-20 flex items-center justify-between gap-8 px-6 sm:px-8 h-16 border-b border-white/[0.06] shrink-0">
        {/* Zone 1: Single wordmark */}
        <button
          type="button"
          onClick={() => {
            setFloatingTinyOnly(false);
            setView('timer');
          }}
          className="font-display text-[19px] font-semibold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ee8c91] rounded"
        >
          Phial
        </button>

        {/* Zone 2: Concise single-line nav links */}
        <nav className="flex items-center gap-6 sm:gap-7 text-[14px] font-medium">
          <button
            type="button"
            onClick={() => {
              setFloatingTinyOnly(false);
              setView('timer');
            }}
            className={`relative py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              view === 'timer' && !floatingTinyOnly
                ? 'text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Timer
            {view === 'timer' && !floatingTinyOnly && (
              <span className="absolute inset-x-0 -bottom-[19px] h-[1.5px] bg-[#ee8c91]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setFloatingTinyOnly(false);
              setView('island');
            }}
            className={`relative py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              view === 'island' && !floatingTinyOnly
                ? 'text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Island
            {view === 'island' && !floatingTinyOnly && (
              <span className="absolute inset-x-0 -bottom-[19px] h-[1.5px] bg-[#fbbf72]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setFloatingTinyOnly(false);
              setView('shelf');
            }}
            className={`relative py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              view === 'shelf' && !floatingTinyOnly
                ? 'text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Shelf
            {savedPotions.length > 0 && (
              <span className="ml-1.5 text-xs text-zinc-500 tabular-nums">
                {savedPotions.length}
              </span>
            )}
            {view === 'shelf' && !floatingTinyOnly && (
              <span className="absolute inset-x-0 -bottom-[19px] h-[1.5px] bg-[#ee8c91]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setFloatingTinyOnly((prev) => !prev)}
            className={`relative py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              floatingTinyOnly ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Tiny orb
            {floatingTinyOnly && (
              <span className="absolute inset-x-0 -bottom-[19px] h-[1.5px] bg-[#ee8c91]" />
            )}
          </button>
        </nav>

        {/* Zone 3: Single primary action */}
        <button
          type="button"
          onClick={handlePinToggle}
          className={`flex items-center gap-2 px-4 py-2 rounded-[10px] text-[13px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ee8c91] ${
            pipWindow || videoPipActive
              ? 'bg-[#ee8c91] text-[#141416] hover:bg-[#f4a0a4]'
              : 'bg-white/[0.08] text-zinc-100 hover:bg-white/[0.14]'
          }`}
        >
          <PictureInPicture2 className="w-4 h-4" strokeWidth={1.9} />
          <span>{pipWindow || videoPipActive ? 'Unpin' : 'Pin on top'}</span>
        </button>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 flex flex-col">
        {floatingTinyOnly ? (
          /* Quiet empty desk canvas when collapsed to the send-button-sized floating orb */
          <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
            <p className="text-sm text-zinc-400 max-w-sm">
              Your floating potion orb is pinned in the corner. Drag it around to swirl the liquid, or click it to open the timer.
            </p>
            <button
              type="button"
              onClick={() => setFloatingTinyOnly(false)}
              className="mt-5 px-4 py-2 rounded-[10px] text-sm font-medium text-zinc-200 bg-white/[0.07] hover:bg-white/[0.12] transition-colors cursor-pointer whitespace-nowrap"
            >
              Restore full view
            </button>
          </div>
        ) : view === 'island' ? (
          <LanternIsland muted={muted} />
        ) : view === 'shelf' ? (
          <PotionShelf
            potions={savedPotions}
            onSelect={(item) => {
              setView('timer');
              triggerPourMix('preview', item.palette);
            }}
            onClear={() => setSavedPotions([])}
          />
        ) : (
          /* Balanced, uncluttered focus stage: living glass orb + compact reference timer card */
          <div className="flex-1 flex flex-col items-center justify-center px-6 py-10 sm:py-14">
            <div className="flex flex-col md:flex-row items-center justify-center gap-10 lg:gap-16">
              {/* Living Glass Potion Orb */}
              <div className="flex flex-col items-center">
                <div
                  className="relative flex items-center justify-center transition-transform duration-300"
                  style={{ width: 248, height: 248 }}
                >
                  <PotionOrb
                    size={deskOrbSize}
                    fillLevel={fillLevel}
                    palette={palette}
                    pourEvent={pourEvent}
                    isActive={status === 'running'}
                    showProgressRing={orbSizeMode === 'tiny' || status === 'running' || status === 'paused'}
                    progress={status === 'idle' ? 0 : status === 'completed' ? 1 : progress}
                    impulseRef={deskImpulseRef}
                    externalCanvasRef={mainCanvasRef}
                    opaqueBackground={videoPipActive ? '#141416' : undefined}
                    onClick={() => {
                      deskImpulseRef.current.x += (Math.random() > 0.5 ? 1 : -1) * 34;
                      deskImpulseRef.current.y += 18;
                    }}
                    ariaLabel={`${palette.name} glass potion orb`}
                  />
                </div>

                {/* Quiet unboxed potion caption & single-line controls */}
                <p className="mt-2 text-[14px] font-medium text-zinc-200 tracking-[0.01em]">
                  {palette.name}
                </p>

                <div className="mt-3.5 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => triggerPourMix('preview')}
                    className="flex items-center gap-1.5 h-9 px-3.5 rounded-[10px] text-[13px] font-medium text-zinc-200 bg-white/[0.06] hover:bg-white/[0.11] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Droplets className="w-3.5 h-3.5 text-[#ee8c91]" />
                    <span>Pour color</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setOrbSizeMode((prev) => (prev === 'desk' ? 'tiny' : 'desk'))
                    }
                    title={orbSizeMode === 'desk' ? 'Preview tiny 76px size' : 'Restore desk size'}
                    className="flex items-center gap-1.5 h-9 px-3 rounded-[10px] text-[13px] font-medium text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.07] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {orbSizeMode === 'desk' ? (
                      <>
                        <Minimize2 className="w-3.5 h-3.5" />
                        <span>Tiny</span>
                      </>
                    ) : (
                      <>
                        <Maximize2 className="w-3.5 h-3.5" />
                        <span>Desk</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setMuted((prev) => !prev)}
                    aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
                    title={muted ? 'Unmute sounds' : 'Mute sounds'}
                    className="flex items-center justify-center w-9 h-9 rounded-[10px] text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.07] transition-colors cursor-pointer"
                  >
                    {muted ? (
                      <VolumeX className="w-4 h-4" />
                    ) : (
                      <Volume2 className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {/* Compact Matte Focus Timer Card (modeled on user's screenshot) */}
              <div className="flex flex-col items-center">
                <TimerCard
                  status={status}
                  durationMinutes={durationMinutes}
                  remainingSeconds={remainingSeconds}
                  onChangeDuration={handleDurationChange}
                  onStart={() => handleStart()}
                  onPauseToggle={handlePauseToggle}
                  onReset={handleReset}
                  onPinToggle={handlePinToggle}
                  onCloseOrShrink={() => setFloatingTinyOnly(true)}
                  isPinned={isPinned}
                  breakText={breakText}
                  fillPercent={progress * 100}
                />

                {/* Subtle quiet secondary controls under the card */}
                <div className="mt-4 flex items-center gap-3 text-[13px] text-zinc-500">
                  <button
                    type="button"
                    onClick={() => handleStart(5)}
                    className="hover:text-zinc-200 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Run 5s fill
                  </button>
                  <span aria-hidden="true" className="text-zinc-700">·</span>
                  <button
                    type="button"
                    onClick={() => setMixMode((m) => (m === 'mix' ? 'fresh' : 'mix'))}
                    className="hover:text-zinc-200 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {mixMode === 'mix' ? 'Mode: Mix colors' : 'Mode: Fresh fill'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Send-button-sized draggable always-on-top mini orb inside viewport */}
      {floatingTinyOnly && (
        <TinyMiniOrb
          orbSize={68}
          fillLevel={fillLevel}
          palette={palette}
          pourEvent={pourEvent}
          status={status}
          remainingSeconds={remainingSeconds}
          durationMinutes={durationMinutes}
          progress={status === 'idle' ? 0 : status === 'completed' ? 1 : progress}
          breakText={breakText}
          isPinned={isPinned}
          onChangeDuration={handleDurationChange}
          onStart={() => handleStart()}
          onPauseToggle={handlePauseToggle}
          onReset={handleReset}
          onPinToggle={handlePinToggle}
          onExpandFull={() => setFloatingTinyOnly(false)}
        />
      )}

      {/* Portal into real OS always-on-top Document Picture-in-Picture window */}
      {pipWindow && createPortal(pipOrbContent, pipWindow.document.body)}

      {/* Quiet bottom toast for PiP fallback notices */}
      {toast && (
        <div
          role="status"
          className="popover-in fixed bottom-6 left-1/2 -translate-x-1/2 z-[60] flex items-center gap-3 px-4 py-2.5 rounded-xl bg-[#242428]/95 border border-white/10 shadow-2xl text-[13px] text-zinc-200 max-w-[90vw]"
        >
          <span>{toast}</span>
          <button
            type="button"
            onClick={() => {
              setToast(null);
              if (pipWindow || videoPipActive) closeAllPiP();
            }}
            className="text-zinc-400 hover:text-white font-medium cursor-pointer whitespace-nowrap"
          >
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}
