import { useRef, useEffect, useCallback } from 'react';

interface Props {
  frequencyData: Uint8Array;
  isPlaying: boolean;
}

const FREQ_LABELS = ['20', '50', '100', '200', '500', '1k', '2k', '5k', '10k', '20k'];
const FREQ_VALUES = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000];

function freqToX(freq: number, width: number, sampleRate = 48000): number {
  const nyquist = sampleRate / 2;
  const logMin = Math.log10(20);
  const logMax = Math.log10(nyquist);
  const logFreq = Math.log10(Math.max(20, Math.min(freq, nyquist)));
  return ((logFreq - logMin) / (logMax - logMin)) * width;
}

export function Spectrometer({ frequencyData, isPlaying }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const peakHoldRef = useRef<Float32Array>(new Float32Array(1024));
  const peakDecayRef = useRef<Float32Array>(new Float32Array(1024));

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;
    const paddingBottom = 22;
    const drawH = H - paddingBottom;

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#080b0f';
    ctx.fillRect(0, 0, W, H);

    // dB grid lines
    const dbLevels = [0, -6, -12, -24, -36, -48, -60];
    dbLevels.forEach(db => {
      const y = drawH * (1 - (db + 80) / 80);
      ctx.strokeStyle = db === 0 ? 'rgba(255,61,90,0.3)' : 'rgba(26,37,53,0.7)';
      ctx.lineWidth = db === 0 ? 1.5 : 1;
      ctx.setLineDash(db === 0 ? [] : [3, 5]);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = 'rgba(107,127,150,0.5)';
      ctx.font = '8px Space Mono, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`${db}`, 2, y - 2);
    });

    // Freq grid
    FREQ_VALUES.forEach((freq, i) => {
      const x = freqToX(freq, W);
      ctx.strokeStyle = 'rgba(26,37,53,0.7)';
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 4]);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, drawH);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = 'rgba(107,127,150,0.55)';
      ctx.font = '8px Space Mono, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(FREQ_LABELS[i], x, H - 6);
    });

    if (frequencyData.length === 0) return;

    const binCount = frequencyData.length;
    const sampleRate = 48000;
    const nyquist = sampleRate / 2;

    // Draw spectrum
    const barW = Math.max(1, W / 200);
    const numBars = Math.floor(W / barW);

    // Smooth spectrum path
    ctx.beginPath();
    let pathStarted = false;

    const gradient = ctx.createLinearGradient(0, 0, 0, drawH);
    gradient.addColorStop(0, 'rgba(255,61,90,0.9)');
    gradient.addColorStop(0.25, 'rgba(255,179,0,0.85)');
    gradient.addColorStop(0.55, 'rgba(0,229,255,0.8)');
    gradient.addColorStop(1, 'rgba(0,229,255,0.1)');

    const fillGradient = ctx.createLinearGradient(0, 0, 0, drawH);
    fillGradient.addColorStop(0, 'rgba(255,61,90,0.25)');
    fillGradient.addColorStop(0.3, 'rgba(255,179,0,0.15)');
    fillGradient.addColorStop(0.6, 'rgba(0,229,255,0.1)');
    fillGradient.addColorStop(1, 'rgba(0,229,255,0.02)');

    const points: [number, number][] = [];

    for (let i = 0; i <= numBars; i++) {
      const logMin = Math.log10(20);
      const logMax = Math.log10(nyquist);
      const logFreq = logMin + (i / numBars) * (logMax - logMin);
      const freq = Math.pow(10, logFreq);
      const binIndex = Math.floor((freq / nyquist) * binCount);
      const clampedBin = Math.min(binIndex, binCount - 1);

      // Average nearby bins for smoothing
      let sum = 0;
      const spread = 2;
      let count = 0;
      for (let k = -spread; k <= spread; k++) {
        const bi = clampedBin + k;
        if (bi >= 0 && bi < binCount) {
          sum += frequencyData[bi];
          count++;
        }
      }
      const val = count > 0 ? sum / count : 0;

      const db = (val / 255) * 80 - 80;
      const y = drawH * (1 - (db + 80) / 80);
      const x = freqToX(freq, W);
      points.push([x, y]);

      // Peak hold
      if (isPlaying) {
        if (val > (peakHoldRef.current[i] ?? 0)) {
          peakHoldRef.current[i] = val;
          peakDecayRef.current[i] = 0;
        } else {
          peakDecayRef.current[i] = (peakDecayRef.current[i] ?? 0) + 1;
          if (peakDecayRef.current[i] > 60) {
            peakHoldRef.current[i] = Math.max(0, (peakHoldRef.current[i] ?? 0) - 1.5);
          }
        }
      }
    }

    // Filled area
    ctx.beginPath();
    ctx.moveTo(points[0][0], drawH);
    points.forEach(([x, y], i) => {
      if (i === 0) ctx.lineTo(x, y);
      else {
        const prev = points[i - 1];
        const cpx = (prev[0] + x) / 2;
        ctx.bezierCurveTo(cpx, prev[1], cpx, y, x, y);
      }
    });
    ctx.lineTo(points[points.length - 1][0], drawH);
    ctx.closePath();
    ctx.fillStyle = fillGradient;
    ctx.fill();

    // Stroke line
    ctx.beginPath();
    points.forEach(([x, y], i) => {
      if (i === 0) ctx.moveTo(x, y);
      else {
        const prev = points[i - 1];
        const cpx = (prev[0] + x) / 2;
        ctx.bezierCurveTo(cpx, prev[1], cpx, y, x, y);
      }
    });
    ctx.strokeStyle = gradient;
    ctx.lineWidth = 2;
    ctx.shadowBlur = 6;
    ctx.shadowColor = 'rgba(0,229,255,0.4)';
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Peak hold line
    ctx.strokeStyle = 'rgba(255,179,0,0.6)';
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    pathStarted = false;
    for (let i = 0; i < numBars; i++) {
      const logMin = Math.log10(20);
      const logMax = Math.log10(nyquist);
      const logFreq = logMin + (i / numBars) * (logMax - logMin);
      const freq = Math.pow(10, logFreq);
      const x = freqToX(freq, W);
      const peakVal = peakHoldRef.current[i] ?? 0;
      const db = (peakVal / 255) * 80 - 80;
      const y = drawH * (1 - (db + 80) / 80);
      if (!pathStarted) { ctx.moveTo(x, y); pathStarted = true; }
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }, [frequencyData, isPlaying]);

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

  return (
    <div ref={containerRef} className="w-full h-full">
      <canvas ref={canvasRef} style={{ width: '100%', height: '100%' }} />
    </div>
  );
}
