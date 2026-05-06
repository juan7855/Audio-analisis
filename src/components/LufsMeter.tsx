interface Props {
  lufsInstant: number;
  lufsShort: number;
  lufsIntegrated: number;
  peak: number;
  rms: number;
}

function clampDB(db: number): number {
  return Math.max(-60, Math.min(0, db));
}

function dbToPercent(db: number): number {
  return ((db + 60) / 60) * 100;
}

function getColor(db: number): string {
  if (db > -3) return '#ff3d5a';
  if (db > -9) return '#ffb300';
  if (db > -18) return '#00ff88';
  return '#00e5ff';
}

function MeterBar({ value, label }: { value: number; label: string }) {
  const pct = dbToPercent(clampDB(value));
  const color = getColor(value);
  const isHot = value > -3;

  const segments = 40;
  return (
    <div className="flex flex-col items-center gap-1" style={{ width: 28 }}>
      <span className="mono text-[8px]" style={{ color: 'rgba(107,127,150,0.7)' }}>{label}</span>
      {/* Bar container */}
      <div
        className="relative flex flex-col-reverse overflow-hidden"
        style={{
          width: 12,
          height: 160,
          background: 'rgba(13,17,23,0.8)',
          borderRadius: 2,
          border: '1px solid rgba(26,37,53,0.8)',
          gap: 1,
        }}
      >
        {/* Segment bars */}
        {Array.from({ length: segments }).map((_, i) => {
          const segPct = ((i + 1) / segments) * 100;
          const active = pct >= segPct - (100 / segments);
          const segDb = -60 + (i / segments) * 60;
          const segColor = getColor(segDb);
          return (
            <div
              key={i}
              style={{
                width: '100%',
                height: `calc(${100 / segments}% - 1px)`,
                background: active ? segColor : 'rgba(26,37,53,0.4)',
                borderRadius: 1,
                opacity: active ? (isHot ? 1 : 0.9) : 0.25,
                boxShadow: active ? `0 0 4px ${segColor}55` : 'none',
                transition: 'background 0.05s, opacity 0.05s',
                flexShrink: 0,
              }}
            />
          );
        })}
      </div>
      {/* Value */}
      <span
        className="mono text-[8px] font-bold"
        style={{
          color,
          textShadow: `0 0 6px ${color}80`,
          animation: isHot ? 'level-flash 0.3s ease-in-out infinite' : 'none',
        }}
      >
        {value > -70 ? value.toFixed(1) : '—'}
      </span>
    </div>
  );
}

function ScaleBar() {
  const labels = [0, -6, -12, -18, -24, -36, -48, -60];
  return (
    <div
      className="flex flex-col-reverse justify-between"
      style={{ width: 28, height: 160, paddingTop: 0, paddingBottom: 0 }}
    >
      {labels.reverse().map(db => (
        <div key={db} className="flex items-center justify-end" style={{ height: 'auto' }}>
          <span
            className="mono"
            style={{
              fontSize: 7,
              color: db === 0 ? 'rgba(255,61,90,0.6)' : 'rgba(107,127,150,0.5)',
              lineHeight: 1,
            }}
          >
            {db}
          </span>
        </div>
      ))}
    </div>
  );
}

export function LufsMeter({ lufsInstant, lufsShort, lufsIntegrated, peak, rms }: Props) {
  return (
    <div className="w-full h-full flex flex-col gap-3 p-3">
      {/* Title */}
      <div className="flex items-center justify-between">
        <span className="mono text-[9px] uppercase tracking-widest" style={{ color: 'rgba(107,127,150,0.7)' }}>
          Loudness
        </span>
        <span className="mono text-[8px]" style={{ color: 'rgba(107,127,150,0.4)' }}>LUFS / dBFS</span>
      </div>

      {/* Meters row */}
      <div className="flex items-start justify-center gap-1 flex-1">
        <ScaleBar />
        <MeterBar value={lufsInstant} label="M" />
        <MeterBar value={lufsShort} label="S" />
        <MeterBar value={lufsIntegrated} label="I" />
        <MeterBar value={peak} label="PK" />
        <MeterBar value={rms} label="RMS" />
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-1">
        {[
          { label: 'Momentary', value: lufsInstant, unit: 'LUFS' },
          { label: 'Short-term', value: lufsShort, unit: 'LUFS' },
          { label: 'Integrated', value: lufsIntegrated, unit: 'LUFS' },
          { label: 'True Peak', value: peak, unit: 'dBFS' },
        ].map(({ label, value, unit }) => (
          <div
            key={label}
            className="flex flex-col gap-0.5 p-1.5 rounded"
            style={{ background: 'rgba(13,17,23,0.6)', border: '1px solid rgba(26,37,53,0.5)' }}
          >
            <span className="mono text-[7px] uppercase tracking-wider" style={{ color: 'rgba(107,127,150,0.5)' }}>
              {label}
            </span>
            <span
              className="mono text-[10px] font-bold"
              style={{ color: getColor(value), textShadow: `0 0 6px ${getColor(value)}50` }}
            >
              {value > -70 ? value.toFixed(1) : '—'} <span className="font-normal opacity-60 text-[8px]">{unit}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
