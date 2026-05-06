import { useRef, useEffect, useCallback } from 'react';

interface Props {
  timeDomainData: Uint8Array;
  isPlaying: boolean;
}

export function MiniWaveform({ timeDomainData, isPlaying }: Props) {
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
    ctx.fillStyle = '#080b0f';
    ctx.fillRect(0, 0, W, H);

    // Center line
    ctx.strokeStyle = 'rgba(26,37,53,0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, H / 2);
    ctx.lineTo(W, H / 2);
    ctx.stroke();

    if (!isPlaying || timeDomainData.length === 0) {
      // Idle animation dots
      const numDots = 5;
      const now = Date.now();
      for (let i = 0; i < numDots; i++) {
        const phase = (now / 600 + i / numDots) % 1;
        const x = (i / numDots) * W + W / numDots / 2;
        const y = H / 2 + Math.sin(phase * Math.PI * 2) * (H / 4);
        const alpha = 0.2 + 0.3 * Math.sin(phase * Math.PI * 2 + Math.PI / 2);
        ctx.beginPath();
        ctx.arc(x, y, 1.5, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(0,229,255,${alpha})`;
        ctx.fill();
      }
      return;
    }

    const data = timeDomainData;
    const sliceWidth = W / data.length;

    // Glow pass
    const gradient = ctx.createLinearGradient(0, 0, W, 0);
    gradient.addColorStop(0, 'rgba(0,229,255,0.1)');
    gradient.addColorStop(0.5, 'rgba(0,229,255,0.9)');
    gradient.addColorStop(1, 'rgba(0,229,255,0.1)');

    ctx.beginPath();
    for (let i = 0; i < data.length; i++) {
      const v = data[i] / 128.0;
      const y = (v * H) / 2;
      const x = i * sliceWidth;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }

    ctx.strokeStyle = gradient;
    ctx.lineWidth = 1.5;
    ctx.shadowBlur = 8;
    ctx.shadowColor = 'rgba(0,229,255,0.5)';
    ctx.stroke();
    ctx.shadowBlur = 0;
  }, [timeDomainData, isPlaying]);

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
    return () => ro.disconnect();
  }, [draw]);

  // Animation loop for idle state
  useEffect(() => {
    if (isPlaying) return;
    let raf: number;
    const animate = () => {
      draw();
      raf = requestAnimationFrame(animate);
    };
    raf = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, draw]);

  return (
    <div ref={containerRef} className="w-full h-full">
      <canvas ref={canvasRef} style={{ width: '100%', height: '100%' }} />
    </div>
  );
}
