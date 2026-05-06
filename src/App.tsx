import { useRef, useState, useCallback, useEffect } from 'react';
import { useAudioEngine } from './hooks/useAudioEngine';
import { WaveformDisplay } from './components/WaveformDisplay';
import { Spectrometer } from './components/Spectrometer';
import { LufsMeter } from './components/LufsMeter';
import { StereoField } from './components/StereoField';
import { MiniWaveform } from './components/MiniWaveform';

// Icons as SVG components
function IconPlay({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      <polygon points="5,3 19,12 5,21" />
    </svg>
  );
}

function IconPause({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      <rect x="6" y="4" width="4" height="16" rx="1" />
      <rect x="14" y="4" width="4" height="16" rx="1" />
    </svg>
  );
}

function IconStop({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      <rect x="4" y="4" width="16" height="16" rx="2" />
    </svg>
  );
}

function IconUpload({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </svg>
  );
}

function IconVolume({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
    </svg>
  );
}

function IconWaveform({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
      <path d="M2 12 L4 8 L6 16 L8 6 L10 18 L12 4 L14 20 L16 10 L18 14 L20 12 L22 12" />
    </svg>
  );
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  const ms = Math.floor((seconds % 1) * 10);
  return `${m}:${s.toString().padStart(2, '0')}.${ms}`;
}

function formatHz(hz: number): string {
  return hz >= 1000 ? `${(hz / 1000).toFixed(1)}kHz` : `${hz}Hz`;
}

export default function App() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [audioBufferState, setAudioBufferState] = useState<AudioBuffer | null>(null);

  const {
    state,
    analysisData,
    volume,
    loadFile,
    play,
    pause,
    stop,
    seek,
    setVolumeLevel,
  } = useAudioEngine();

  const handleFile = useCallback(async (file: File) => {
    if (!file.type.startsWith('audio/') && !file.name.match(/\.(wav|mp3|aiff|flac|ogg|m4a|aac)$/i)) {
      return;
    }
    // Read buffer for waveform display
    const arrayBuffer = await file.arrayBuffer();
    const tempCtx = new AudioContext();
    const buf = await tempCtx.decodeAudioData(arrayBuffer.slice(0));
    tempCtx.close();
    setAudioBufferState(buf);
    await loadFile(file);
  }, [loadFile]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  }, [handleFile]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback(() => setIsDragging(false), []);

  const handleFileInput = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
  }, [handleFile]);

  const togglePlay = useCallback(() => {
    if (state.isPlaying) pause();
    else play();
  }, [state.isPlaying, play, pause]);

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.code === 'Space' && state.isLoaded) {
        e.preventDefault();
        togglePlay();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [state.isLoaded, togglePlay]);



  return (
    <div
      className="w-screen h-screen flex flex-col overflow-hidden grid-bg"
      style={{ background: 'var(--bg-primary)', userSelect: 'none' }}
      onDrop={handleDrop}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
    >
      {/* Global drag overlay */}
      {isDragging && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center"
          style={{
            background: 'rgba(0,229,255,0.04)',
            border: '2px solid rgba(0,229,255,0.5)',
            backdropFilter: 'blur(2px)',
          }}
        >
          <div className="flex flex-col items-center gap-3">
            <div style={{ color: 'var(--accent-cyan)', opacity: 0.8 }}>
              <IconUpload size={40} />
            </div>
            <span className="mono text-sm" style={{ color: 'var(--accent-cyan)' }}>DROP AUDIO FILE</span>
          </div>
        </div>
      )}

      {/* ── TOP BAR ── */}
      <header
        className="flex items-center justify-between px-5 shrink-0"
        style={{
          height: 48,
          borderBottom: '1px solid var(--border)',
          background: 'var(--bg-secondary)',
        }}
      >
        {/* Logo */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <div
              className="rounded-full"
              style={{ width: 8, height: 8, background: 'var(--accent-cyan)', boxShadow: '0 0 8px rgba(0,229,255,0.7)' }}
            />
            <span
              className="mono font-bold tracking-[0.25em] text-sm"
              style={{ color: 'var(--text-primary)', letterSpacing: '0.2em' }}
            >
              SONIX
            </span>
          </div>
          <span className="mono text-[9px] tracking-widest" style={{ color: 'var(--text-muted)' }}>
            AUDIO ANALYZER v1.0
          </span>
        </div>

        {/* File info */}
        {state.isLoaded ? (
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <div
                className="w-1.5 h-1.5 rounded-full"
                style={{
                  background: state.isPlaying ? 'var(--accent-green)' : 'var(--text-muted)',
                  boxShadow: state.isPlaying ? '0 0 6px rgba(0,255,136,0.7)' : 'none',
                  animation: state.isPlaying ? 'pulse-green 1.5s ease-in-out infinite' : 'none',
                }}
              />
              <span className="mono text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                {state.isPlaying ? 'PLAYING' : 'READY'}
              </span>
            </div>
            <div className="h-4 w-px" style={{ background: 'var(--border)' }} />
            <span
              className="text-xs font-medium max-w-48 truncate"
              style={{ color: 'var(--text-primary)' }}
            >
              {state.fileName}
            </span>
            <div className="flex items-center gap-3">
              {[
                { label: 'SR', value: formatHz(state.sampleRate) },
                { label: 'CH', value: state.channels === 1 ? 'MONO' : 'STEREO' },
                { label: 'SIZE', value: state.fileSize },
              ].map(({ label, value }) => (
                <div key={label} className="flex items-center gap-1">
                  <span className="mono text-[8px]" style={{ color: 'var(--text-muted)' }}>{label}</span>
                  <span className="mono text-[9px]" style={{ color: 'var(--text-secondary)' }}>{value}</span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <span className="mono text-[9px] tracking-wider" style={{ color: 'var(--text-muted)' }}>
            NO FILE LOADED
          </span>
        )}

        {/* Load button */}
        <button
          onClick={() => fileInputRef.current?.click()}
          className="flex items-center gap-2 px-3 py-1.5 rounded mono text-[10px] tracking-wider transition-all duration-200"
          style={{
            border: '1px solid var(--border-bright)',
            color: 'var(--text-secondary)',
            background: 'transparent',
            cursor: 'pointer',
          }}
          onMouseEnter={e => {
            (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--accent-cyan)';
            (e.currentTarget as HTMLButtonElement).style.color = 'var(--accent-cyan)';
          }}
          onMouseLeave={e => {
            (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--border-bright)';
            (e.currentTarget as HTMLButtonElement).style.color = 'var(--text-secondary)';
          }}
        >
          <IconUpload size={12} />
          LOAD AUDIO
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={handleFileInput}
        />
      </header>

      {/* ── MAIN CONTENT ── */}
      <main className="flex-1 flex flex-col overflow-hidden" style={{ minHeight: 0 }}>

        {/* ── ROW 1: WAVEFORM ── */}
        <section
          className="shrink-0 panel mx-3 mt-3"
          style={{ height: 130, borderRadius: 8 }}
        >
          {/* Panel header */}
          <div
            className="flex items-center justify-between px-3 shrink-0"
            style={{
              height: 28,
              borderBottom: '1px solid var(--border)',
              position: 'relative',
              zIndex: 1,
            }}
          >
            <div className="flex items-center gap-2">
              <IconWaveform size={11} />
              <span className="mono text-[9px] uppercase tracking-widest" style={{ color: 'var(--text-secondary)' }}>
                Waveform
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className="mono text-[9px]" style={{ color: 'var(--accent-cyan)', opacity: 0.7 }}>
                {state.duration > 0 ? formatTime(state.duration) : '--:--.-'}
              </span>
              <span className="mono text-[9px]" style={{ color: 'var(--text-muted)' }}>
                {state.channels > 1 ? 'L+R' : 'MONO'}
              </span>
            </div>
          </div>
          <div style={{ height: 'calc(100% - 28px)', position: 'relative', zIndex: 1 }}>
            <WaveformDisplay
              audioBuffer={audioBufferState}
              currentTime={state.currentTime}
              duration={state.duration}
              onSeek={seek}
              isPlaying={state.isPlaying}
            />
          </div>
        </section>

        {/* ── ROW 2: TRANSPORT + MINI WAVEFORM ── */}
        <section
          className="shrink-0 mx-3 mt-2 flex items-center gap-3"
          style={{ height: 60 }}
        >
          {/* Transport controls */}
          <div
            className="flex items-center gap-3 px-4 h-full rounded-lg shrink-0"
            style={{ background: 'var(--bg-panel)', border: '1px solid var(--border)' }}
          >
            {/* Stop */}
            <button
              className="btn-transport"
              style={{ width: 32, height: 32 }}
              onClick={stop}
              disabled={!state.isLoaded}
              title="Stop (reset to start)"
            >
              <IconStop size={11} />
            </button>

            {/* Play/Pause */}
            <button
              className={`btn-transport ${state.isPlaying ? 'active' : ''}`}
              style={{ width: 44, height: 44 }}
              onClick={togglePlay}
              disabled={!state.isLoaded}
              title={state.isPlaying ? 'Pause (Space)' : 'Play (Space)'}
            >
              {state.isPlaying ? <IconPause size={16} /> : <IconPlay size={16} />}
            </button>

            {/* Time display */}
            <div className="flex flex-col items-center" style={{ minWidth: 72 }}>
              <span
                className="mono font-bold"
                style={{ fontSize: 15, color: 'var(--text-primary)', letterSpacing: '0.05em' }}
              >
                {formatTime(state.currentTime)}
              </span>
              <span className="mono text-[8px]" style={{ color: 'var(--text-muted)' }}>
                / {state.duration > 0 ? formatTime(state.duration) : '--:--.-'}
              </span>
            </div>

            <div className="w-px h-6" style={{ background: 'var(--border)' }} />

            {/* Volume */}
            <div className="flex items-center gap-2">
              <IconVolume size={12} />
              <input
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={volume}
                onChange={e => setVolumeLevel(Number(e.target.value))}
                style={{ width: 60 }}
                title={`Volume: ${Math.round(volume * 100)}%`}
              />
              <span className="mono text-[8px]" style={{ color: 'var(--text-muted)', minWidth: 24 }}>
                {Math.round(volume * 100)}%
              </span>
            </div>
          </div>

          {/* Progress bar + mini waveform */}
          <div className="flex-1 h-full flex flex-col justify-between py-1 px-1">
            {/* Mini oscilloscope */}
            <div
              className="flex-1 rounded overflow-hidden"
              style={{ background: 'var(--bg-panel)', border: '1px solid var(--border)', minHeight: 0 }}
            >
              <MiniWaveform
                timeDomainData={analysisData.timeDomainData}
                isPlaying={state.isPlaying}
              />
            </div>
            {/* Seek bar */}
            <div className="mt-1">
              <input
                type="range"
                min="0"
                max={state.duration || 1}
                step="0.01"
                value={state.currentTime}
                onChange={e => seek(Number(e.target.value))}
                disabled={!state.isLoaded}
                style={{ width: '100%' }}
                title="Seek"
              />
            </div>
          </div>
        </section>

        {/* ── ROW 3: SPECTROMETER + LUFS + STEREO ── */}
        <section className="flex-1 flex gap-3 mx-3 mt-2 mb-3 overflow-hidden" style={{ minHeight: 0 }}>

          {/* SPECTROMETER — largest panel */}
          <div
            className="panel flex flex-col overflow-hidden"
            style={{ flex: '1 1 0', minWidth: 0 }}
          >
            <div
              className="flex items-center justify-between px-3 shrink-0"
              style={{ height: 28, borderBottom: '1px solid var(--border)', position: 'relative', zIndex: 1 }}
            >
              <div className="flex items-center gap-2">
                <span className="text-[9px]" style={{ color: 'var(--accent-cyan)' }}>▲</span>
                <span className="mono text-[9px] uppercase tracking-widest" style={{ color: 'var(--text-secondary)' }}>
                  Spectrum Analyzer
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span className="mono text-[8px]" style={{ color: 'var(--text-muted)' }}>FFT 2048 · LOG</span>
                <div className="flex items-center gap-1">
                  <div className="w-2 h-1 rounded" style={{ background: 'var(--accent-cyan)' }} />
                  <span className="mono text-[7px]" style={{ color: 'var(--text-muted)' }}>Spectrum</span>
                  <div className="w-2 h-px ml-1" style={{ borderTop: '1px dashed rgba(255,179,0,0.6)' }} />
                  <span className="mono text-[7px]" style={{ color: 'var(--text-muted)' }}>Peak hold</span>
                </div>
              </div>
            </div>
            <div className="flex-1 overflow-hidden" style={{ position: 'relative', zIndex: 1, minHeight: 0 }}>
              <Spectrometer
                frequencyData={analysisData.frequencyData}
                isPlaying={state.isPlaying}
              />
            </div>
          </div>

          {/* RIGHT COLUMN: LUFS + STEREO */}
          <div className="flex flex-col gap-2 shrink-0" style={{ width: 260 }}>

            {/* LUFS METER */}
            <div
              className="panel flex flex-col overflow-hidden"
              style={{ flex: '1 1 0', minHeight: 0 }}
            >
              <LufsMeter
                lufsInstant={analysisData.lufsInstant}
                lufsShort={analysisData.lufsShort}
                lufsIntegrated={analysisData.lufsIntegrated}
                peak={analysisData.peak}
                rms={analysisData.rms}
              />
            </div>

            {/* STEREO FIELD */}
            <div
              className="panel flex flex-col overflow-hidden"
              style={{ flex: '1.2 1 0', minHeight: 0 }}
            >
              <StereoField
                leftChannelData={analysisData.leftChannelData}
                rightChannelData={analysisData.rightChannelData}
                correlation={analysisData.correlation}
                isPlaying={state.isPlaying}
              />
            </div>
          </div>
        </section>
      </main>

      {/* ── BOTTOM STATUS ── */}
      <footer
        className="shrink-0 flex items-center justify-between px-5"
        style={{
          height: 24,
          borderTop: '1px solid var(--border)',
          background: 'var(--bg-secondary)',
        }}
      >
        <div className="flex items-center gap-4">
          <span className="mono text-[8px]" style={{ color: 'var(--text-muted)' }}>
            SONIX AUDIO ANALYZER
          </span>
          <span className="mono text-[8px]" style={{ color: 'var(--text-muted)' }}>
            ↑ Drop audio file anywhere · Space to play/pause
          </span>
        </div>
        <div className="flex items-center gap-3">
          {state.isLoaded && (
            <>
              <span className="mono text-[8px]" style={{ color: 'var(--text-muted)' }}>
                {state.sampleRate}Hz · {state.channels === 1 ? 'MONO' : 'STEREO'} · {state.bitDepth}
              </span>
              <div className="w-px h-3" style={{ background: 'var(--border)' }} />
            </>
          )}
          <span className="mono text-[8px]" style={{ color: 'var(--text-muted)' }}>
            WEB AUDIO API
          </span>
        </div>
      </footer>

      {/* ── EMPTY STATE OVERLAY ── */}
      {!state.isLoaded && (
        <div
          className="absolute inset-0 flex items-center justify-center pointer-events-none"
          style={{ zIndex: 10 }}
        >
          <div
            className="flex flex-col items-center gap-5 p-10 rounded-2xl pointer-events-auto"
            style={{
              background: 'rgba(8,11,15,0.85)',
              border: '1px solid rgba(26,37,53,0.9)',
              backdropFilter: 'blur(12px)',
              maxWidth: 340,
            }}
          >
            {/* Animated icon */}
            <div
              className="relative flex items-center justify-center"
              style={{ width: 72, height: 72 }}
            >
              <div
                className="absolute inset-0 rounded-full"
                style={{
                  border: '1px solid rgba(0,229,255,0.2)',
                  animation: 'pulse-cyan 2s ease-in-out infinite',
                }}
              />
              <div
                className="absolute inset-2 rounded-full"
                style={{
                  border: '1px solid rgba(0,229,255,0.15)',
                  animation: 'pulse-cyan 2s ease-in-out infinite 0.3s',
                }}
              />
              <div style={{ color: 'rgba(0,229,255,0.7)' }}>
                <IconUpload size={28} />
              </div>
            </div>

            <div className="text-center flex flex-col gap-1.5">
              <h2
                className="mono font-bold tracking-widest text-sm"
                style={{ color: 'var(--text-primary)' }}
              >
                LOAD AUDIO FILE
              </h2>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                Drag & drop or click to load a WAV, MP3, FLAC, AIFF, OGG, or AAC file
              </p>
            </div>

            <div className="flex flex-col gap-1.5 w-full">
              {['WAV', 'MP3', 'FLAC', 'AIFF', 'OGG', 'AAC'].map((fmt) => (
                <div
                  key={fmt}
                  className="hidden"
                />
              ))}
              <div className="flex flex-wrap gap-1.5 justify-center">
                {['WAV', 'MP3', 'FLAC', 'AIFF', 'OGG', 'AAC'].map((fmt) => (
                  <span
                    key={fmt}
                    className="mono text-[8px] px-2 py-0.5 rounded"
                    style={{
                      border: '1px solid var(--border-bright)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    {fmt}
                  </span>
                ))}
              </div>
            </div>

            <button
              className="w-full py-2.5 rounded-lg mono text-xs tracking-wider font-medium transition-all duration-200"
              style={{
                background: 'rgba(0,229,255,0.08)',
                border: '1px solid rgba(0,229,255,0.3)',
                color: 'var(--accent-cyan)',
                cursor: 'pointer',
              }}
              onClick={() => fileInputRef.current?.click()}
              onMouseEnter={e => {
                (e.currentTarget as HTMLButtonElement).style.background = 'rgba(0,229,255,0.14)';
                (e.currentTarget as HTMLButtonElement).style.boxShadow = '0 0 16px rgba(0,229,255,0.2)';
              }}
              onMouseLeave={e => {
                (e.currentTarget as HTMLButtonElement).style.background = 'rgba(0,229,255,0.08)';
                (e.currentTarget as HTMLButtonElement).style.boxShadow = 'none';
              }}
            >
              BROWSE FILE
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
