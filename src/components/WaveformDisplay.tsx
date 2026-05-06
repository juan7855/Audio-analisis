import { useRef, useEffect, useCallback } from 'react';

interface Props {
  audioBuffer: AudioBuffer | null;
  currentTime: number;
  duration: number;
  onSeek: (time: number) => void;
  isPlaying: boolean;
}

export function WaveformDisplay({ audioBuffer, currentTime, duration, onSeek, isPlaying }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    // Background
    ctx.fillStyle = '#080b0f';
    ctx.fillRect(0, 0, W, H);

    if (!audioBuffer || duration === 0) {
      // Empty state
      ctx.strokeStyle = 'rgba(26,37,53,0.8)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, H / 2);
      ctx.lineTo(W, H / 2);
      ctx.stroke();

      ctx.fillStyle = 'rgba(107,127,150,0.3)';
      ctx.font = '11px Space Mono, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('NO AUDIO LOADED', W / 2, H / 2 + 4);
      return;
    }

    const data = audioBuffer.getChannelData(0);
    const rightData = audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : data;
    const samplesPerPixel = Math.floor(data.length / W);

    // Draw stereo waveform
    const midH = H / 2;

    // Grid lines
    ctx.strokeStyle = 'rgba(26,37,53,0.6)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const y = (H / 4) * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // Left channel (top half)
    const gradLeft = ctx.createLinearGradient(0, 0, 0, midH);
    gradLeft.addColorStop(0, 'rgba(0,229,255,0.05)');
    gradLeft.addColorStop(1, 'rgba(0,229,255,0.3)');

    // Right channel (bottom half)
    const gradRight = ctx.createLinearGradient(0, midH, 0, H);
    gradRight.addColorStop(0, 'rgba(0,229,255,0.3)');
    gradRight.addColorStop(1, 'rgba(0,229,255,0.05)');

    // Draw filled waveform
    for (let x = 0; x < W; x++) {
      const start = x * samplesPerPixel;
      let maxL = 0, minL = 0, maxR = 0, minR = 0;
      for (let s = 0; s < samplesPerPixel; s++) {
        const idx = start + s;
        if (idx < data.length) {
          if (data[idx] > maxL) maxL = data[idx];
          if (data[idx] < minL) minL = data[idx];
          if (rightData[idx] > maxR) maxR = rightData[idx];
          if (rightData[idx] < minR) minR = rightData[idx];
        }
      }

      const progress = currentTime / duration;
      const playedX = progress * W;
      const isPlayed = x <= playedX;

      const colPlayed = 'rgba(0,229,255,0.85)';
      const colUnplayed = 'rgba(0,229,255,0.25)';

      ctx.fillStyle = isPlayed ? colPlayed : colUnplayed;

      // Left top
      const topL = midH - maxL * (midH - 2);
      const botL = midH - minL * (midH - 2);
      ctx.fillRect(x, topL, 1, Math.max(1, botL - topL));

      // Right bottom
      const topR = midH + minR * (midH - 2);
      const botR = midH + maxR * (midH - 2);
      ctx.fillRect(x, topR, 1, Math.max(1, botR - topR));
    }

    // Center line
    ctx.strokeStyle = 'rgba(26,37,53,1)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, midH);
    ctx.lineTo(W, midH);
    ctx.stroke();

    // Playhead
    if (duration > 0) {
      const playX = (currentTime / duration) * W;
      ctx.strokeStyle = '#00e5ff';
      ctx.lineWidth = 1.5;
      ctx.shadowBlur = 8;
      ctx.shadowColor = '#00e5ff';
      ctx.beginPath();
      ctx.moveTo(playX, 0);
      ctx.lineTo(playX, H);
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Playhead triangle
      ctx.fillStyle = '#00e5ff';
      ctx.beginPath();
      ctx.moveTo(playX - 4, 0);
      ctx.lineTo(playX + 4, 0);
      ctx.lineTo(playX, 7);
      ctx.closePath();
      ctx.fill();
    }

    // Time labels
    const steps = 8;
    ctx.fillStyle = 'rgba(107,127,150,0.6)';
    ctx.font = '9px Space Mono, monospace';
    ctx.textAlign = 'center';
    for (let i = 0; i <= steps; i++) {
      const t = (duration / steps) * i;
      const x = (W / steps) * i;
      const min = Math.floor(t / 60);
      const sec = Math.floor(t % 60);
      const label = `${min}:${sec.toString().padStart(2, '0')}`;
      ctx.fillText(label, x, H - 2);
    }
  }, [audioBuffer, currentTime, duration, isPlaying]);

  useEffect(() => {
    draw();
  }, [draw]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ro = new ResizeObserver(() => {
      canvas.width = container.clientWidth;
      canvas.height = container.clientHeight;
      draw();
    });
    ro.observe(container);
    canvas.width = container.clientWidth;
    canvas.height = container.clientHeight;
    draw();
    return () => ro.disconnect();
  }, [draw]);

  const handleClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!audioBuffer || duration === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const ratio = x / rect.width;
    onSeek(ratio * duration);
  }, [audioBuffer, duration, onSeek]);

  return (
    <div ref={containerRef} className="w-full h-full" style={{ cursor: audioBuffer ? 'crosshair' : 'default' }}>
      <canvas
        ref={canvasRef}
        onClick={handleClick}
        style={{ width: '100%', height: '100%' }}
      />
    </div>
  );
}
