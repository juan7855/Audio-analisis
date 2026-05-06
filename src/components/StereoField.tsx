import { useRef, useEffect, useCallback } from 'react';

interface Props {
  leftChannelData: Float32Array;
  rightChannelData: Float32Array;
  correlation: number;
  isPlaying: boolean;
}

export function StereoField({ leftChannelData, rightChannelData, correlation, isPlaying }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;
    const cx = W / 2;
    const cy = H / 2;

    // Fade trail
    if (isPlaying) {
      ctx.fillStyle = 'rgba(8,11,15,0.35)';
      ctx.fillRect(0, 0, W, H);
    } else {
      ctx.fillStyle = '#080b0f';
      ctx.fillRect(0, 0, W, H);
    }

    // Grid circles
    const radii = [0.25, 0.5, 0.75, 1.0];
    radii.forEach(r => {
      const radius = (Math.min(W, H) / 2 - 4) * r;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.strokeStyle = r === 1 ? 'rgba(36,48,68,0.8)' : 'rgba(26,37,53,0.4)';
      ctx.lineWidth = r === 1 ? 1.5 : 1;
      ctx.stroke();
    });

    // Cross hair
    const maxR = Math.min(W, H) / 2 - 4;
    ctx.strokeStyle = 'rgba(26,37,53,0.6)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 5]);
    ctx.beginPath(); ctx.moveTo(cx, 4); ctx.lineTo(cx, H - 4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(4, cy); ctx.lineTo(W - 4, cy); ctx.stroke();
    // Diagonal
    ctx.strokeStyle = 'rgba(26,37,53,0.3)';
    ctx.beginPath(); ctx.moveTo(cx - maxR * 0.7, cy - maxR * 0.7); ctx.lineTo(cx + maxR * 0.7, cy + maxR * 0.7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + maxR * 0.7, cy - maxR * 0.7); ctx.lineTo(cx - maxR * 0.7, cy + maxR * 0.7); ctx.stroke();
    ctx.setLineDash([]);

    // Labels
    ctx.fillStyle = 'rgba(107,127,150,0.4)';
    ctx.font = '8px Space Mono, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('L', 8, cy + 3);
    ctx.fillText('R', W - 8, cy + 3);
    ctx.fillText('M', cx, 10);
    ctx.fillText('S', cx, H - 4);

    if (!isPlaying || leftChannelData.length === 0) return;

    const len = Math.min(leftChannelData.length, rightChannelData.length, 512);
    const scale = maxR * 0.8;

    // Lissajous / goniometer plot
    for (let i = 0; i < len; i++) {
      const l = leftChannelData[i];
      const r = rightChannelData[i];

      // Mid-Side: x = L+R (mid), y = L-R (side)
      const mid = (l + r) * 0.707;
      const side = (l - r) * 0.707;

      const px = cx + side * scale;
      const py = cy - mid * scale;

      const intensity = Math.min(1, Math.abs(mid) + Math.abs(side));
      const alpha = Math.max(0.1, intensity * 0.8);

      const hue = 180 + side * 60;
      ctx.fillStyle = `hsla(${hue}, 80%, 70%, ${alpha})`;
      ctx.fillRect(px - 0.8, py - 0.8, 1.6, 1.6);
    }
  }, [leftChannelData, rightChannelData, correlation, isPlaying]);

  useEffect(() => {
    draw();
  }, [draw]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ro = new ResizeObserver(() => {
      const size = Math.min(container.clientWidth, container.clientHeight);
      canvas.width = size;
      canvas.height = size;
      draw();
    });
    ro.observe(container);
    const size = Math.min(container.clientWidth, container.clientHeight);
    canvas.width = size;
    canvas.height = size;
    return () => ro.disconnect();
  }, [draw]);

  const corrPct = ((correlation + 1) / 2) * 100;
  const corrColor = correlation > 0.5 ? '#00ff88' : correlation > 0 ? '#ffb300' : '#ff3d5a';

  return (
    <div className="w-full h-full flex flex-col gap-2 p-3">
      <div className="flex items-center justify-between">
        <span className="mono text-[9px] uppercase tracking-widest" style={{ color: 'rgba(107,127,150,0.7)' }}>
          Stereo Field
        </span>
        <span className="mono text-[8px]" style={{ color: 'rgba(107,127,150,0.4)' }}>Goniometer</span>
      </div>

      {/* Canvas */}
      <div ref={containerRef} className="flex-1 flex items-center justify-center">
        <canvas ref={canvasRef} style={{ borderRadius: '50%', border: '1px solid rgba(26,37,53,0.8)' }} />
      </div>

      {/* Correlation bar */}
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between">
          <span className="mono text-[8px]" style={{ color: 'rgba(107,127,150,0.5)' }}>Correlation</span>
          <span className="mono text-[9px] font-bold" style={{ color: corrColor }}>
            {isPlaying ? correlation.toFixed(2) : '—'}
          </span>
        </div>
        <div className="relative h-1.5 rounded-full overflow-hidden" style={{ background: 'rgba(26,37,53,0.8)' }}>
          {/* Center marker */}
          <div className="absolute top-0 bottom-0 w-px bg-white opacity-20" style={{ left: '50%' }} />
          {/* Bar */}
          <div
            className="absolute top-0 bottom-0 rounded-full"
            style={{
              left: '50%',
              width: `${Math.abs(corrPct - 50)}%`,
              transform: correlation < 0 ? 'translateX(-100%)' : 'none',
              background: corrColor,
              boxShadow: `0 0 6px ${corrColor}80`,
              transition: 'width 0.1s ease-out, background 0.2s',
            }}
          />
        </div>
        <div className="flex justify-between">
          <span className="mono text-[7px]" style={{ color: 'rgba(107,127,150,0.3)' }}>-1</span>
          <span className="mono text-[7px]" style={{ color: 'rgba(107,127,150,0.3)' }}>0</span>
          <span className="mono text-[7px]" style={{ color: 'rgba(107,127,150,0.3)' }}>+1</span>
        </div>
      </div>
    </div>
  );
}
