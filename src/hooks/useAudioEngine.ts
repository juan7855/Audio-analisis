import { useRef, useState, useCallback, useEffect } from 'react';

export interface AudioAnalysisData {
  frequencyData: Uint8Array;
  timeDomainData: Uint8Array;
  leftChannelData: Float32Array;   // time-domain float (goniometer)
  rightChannelData: Float32Array;  // time-domain float (goniometer)
  lufsInstant: number;
  lufsShort: number;
  lufsIntegrated: number;
  peak: number;
  rms: number;
  correlation: number;
}

export interface AudioEngineState {
  isLoaded: boolean;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  fileName: string;
  fileSize: string;
  sampleRate: number;
  channels: number;
  bitDepth: string;
}

const FFT_SIZE = 2048;

export function useAudioEngine() {
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const analyserLeftRef = useRef<AnalyserNode | null>(null);
  const analyserRightRef = useRef<AnalyserNode | null>(null);
  const splitterRef = useRef<ChannelSplitterNode | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const audioBufferRef = useRef<AudioBuffer | null>(null);
  const startTimeRef = useRef<number>(0);
  const offsetRef = useRef<number>(0);
  const rafRef = useRef<number>(0);
  const lufsHistoryRef = useRef<number[]>([]);
  const integratedSumRef = useRef<number>(0);
  const integratedCountRef = useRef<number>(0);

  const [state, setState] = useState<AudioEngineState>({
    isLoaded: false,
    isPlaying: false,
    currentTime: 0,
    duration: 0,
    fileName: '',
    fileSize: '',
    sampleRate: 0,
    channels: 0,
    bitDepth: '',
  });

  const [analysisData, setAnalysisData] = useState<AudioAnalysisData>({
    frequencyData: new Uint8Array(FFT_SIZE / 2),
    timeDomainData: new Uint8Array(FFT_SIZE),
    leftChannelData: new Float32Array(FFT_SIZE / 2),
    rightChannelData: new Float32Array(FFT_SIZE / 2),
    lufsInstant: -70,
    lufsShort: -70,
    lufsIntegrated: -70,
    peak: -70,
    rms: -70,
    correlation: 0,
  });

  const [volume, setVolume] = useState(1);

  const initAudioContext = useCallback(() => {
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      audioCtxRef.current = new AudioContext({ sampleRate: 48000 });
    }
  }, []);

  const computeLUFS = (buffer: Float32Array): number => {
    if (buffer.length === 0) return -70;
    let sum = 0;
    for (let i = 0; i < buffer.length; i++) {
      sum += buffer[i] * buffer[i];
    }
    const rms = Math.sqrt(sum / buffer.length);
    if (rms === 0) return -70;
    const lufs = 20 * Math.log10(rms) - 0.691;
    return Math.max(-70, Math.min(0, lufs));
  };

  const computeRMS = (buffer: Float32Array): number => {
    let sum = 0;
    for (let i = 0; i < buffer.length; i++) sum += buffer[i] * buffer[i];
    const rms = Math.sqrt(sum / buffer.length);
    if (rms === 0) return -70;
    return Math.max(-70, 20 * Math.log10(rms));
  };

  const computeCorrelation = (left: Float32Array, right: Float32Array): number => {
    if (left.length === 0 || right.length === 0) return 0;
    let num = 0, denL = 0, denR = 0;
    const len = Math.min(left.length, right.length);
    for (let i = 0; i < len; i++) {
      num += left[i] * right[i];
      denL += left[i] * left[i];
      denR += right[i] * right[i];
    }
    const den = Math.sqrt(denL * denR);
    if (den === 0) return 0;
    return Math.max(-1, Math.min(1, num / den));
  };

  const tick = useCallback(() => {
    if (!analyserRef.current || !analyserLeftRef.current || !analyserRightRef.current) return;
    if (!audioCtxRef.current) return;

    const analyser = analyserRef.current;
    const analyserLeft = analyserLeftRef.current;
    const analyserRight = analyserRightRef.current;

    const freqData = new Uint8Array(analyser.frequencyBinCount);
    const timeData = new Uint8Array(analyser.fftSize);
    const leftTime = new Float32Array(analyserLeft.fftSize);
    const rightTime = new Float32Array(analyserRight.fftSize);

    analyser.getByteFrequencyData(freqData);
    analyser.getByteTimeDomainData(timeData);
    analyserLeft.getFloatTimeDomainData(leftTime);
    analyserRight.getFloatTimeDomainData(rightTime);

    const lufsInstant = computeLUFS(leftTime);
    const lufsR = computeLUFS(rightTime);
    const lufsAvg = (lufsInstant + lufsR) / 2;

    lufsHistoryRef.current.push(lufsAvg);
    if (lufsHistoryRef.current.length > 30) lufsHistoryRef.current.shift();
    const lufsShort = lufsHistoryRef.current.reduce((a, b) => a + b, 0) / lufsHistoryRef.current.length;

    integratedSumRef.current += lufsAvg;
    integratedCountRef.current += 1;
    const lufsIntegrated = integratedSumRef.current / integratedCountRef.current;

    // Peak detection
    let peak = 0;
    for (let i = 0; i < leftTime.length; i++) {
      const v = Math.abs(leftTime[i]);
      if (v > peak) peak = v;
    }
    for (let i = 0; i < rightTime.length; i++) {
      const v = Math.abs(rightTime[i]);
      if (v > peak) peak = v;
    }
    const peakDB = peak === 0 ? -70 : Math.max(-70, 20 * Math.log10(peak));

    const allSamples = new Float32Array(leftTime.length + rightTime.length);
    allSamples.set(leftTime, 0);
    allSamples.set(rightTime, leftTime.length);
    const rms = computeRMS(allSamples);

    const correlation = computeCorrelation(leftTime, rightTime);

    const elapsed = audioCtxRef.current.currentTime - startTimeRef.current;
    const currentTime = Math.min(offsetRef.current + elapsed, audioBufferRef.current?.duration ?? 0);

    setState(prev => ({
      ...prev,
      currentTime,
    }));

    setAnalysisData({
      frequencyData: freqData,
      timeDomainData: timeData,
      leftChannelData: leftTime,
      rightChannelData: rightTime,
      lufsInstant: lufsAvg,
      lufsShort,
      lufsIntegrated,
      peak: peakDB,
      rms,
      correlation,
    });

    rafRef.current = requestAnimationFrame(tick);
  }, []);

  const loadFile = useCallback(async (file: File) => {
    initAudioContext();
    const ctx = audioCtxRef.current!;

    const arrayBuffer = await file.arrayBuffer();
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
    audioBufferRef.current = audioBuffer;

    // Stop existing
    if (sourceRef.current) {
      try { sourceRef.current.stop(); } catch {}
      cancelAnimationFrame(rafRef.current);
    }

    // Reset LUFS
    lufsHistoryRef.current = [];
    integratedSumRef.current = 0;
    integratedCountRef.current = 0;
    offsetRef.current = 0;

    // Create nodes
    const analyser = ctx.createAnalyser();
    analyser.fftSize = FFT_SIZE;
    analyser.smoothingTimeConstant = 0.75;

    const analyserLeft = ctx.createAnalyser();
    analyserLeft.fftSize = FFT_SIZE;
    analyserLeft.smoothingTimeConstant = 0.7;

    const analyserRight = ctx.createAnalyser();
    analyserRight.fftSize = FFT_SIZE;
    analyserRight.smoothingTimeConstant = 0.7;

    const splitter = ctx.createChannelSplitter(2);
    const gain = ctx.createGain();
    gain.gain.value = volume;

    // Connect
    gain.connect(analyser);
    gain.connect(splitter);
    splitter.connect(analyserLeft, 0);
    splitter.connect(analyserRight, 1);
    analyser.connect(ctx.destination);

    analyserRef.current = analyser;
    analyserLeftRef.current = analyserLeft;
    analyserRightRef.current = analyserRight;
    splitterRef.current = splitter;
    gainRef.current = gain;

    const sizeKB = (file.size / 1024).toFixed(1);
    const sizeMB = (file.size / (1024 * 1024)).toFixed(2);
    const fileSize = file.size > 1024 * 1024 ? `${sizeMB} MB` : `${sizeKB} KB`;

    setState({
      isLoaded: true,
      isPlaying: false,
      currentTime: 0,
      duration: audioBuffer.duration,
      fileName: file.name,
      fileSize,
      sampleRate: audioBuffer.sampleRate,
      channels: audioBuffer.numberOfChannels,
      bitDepth: '24-bit',
    });
  }, [volume, initAudioContext]);

  const play = useCallback(() => {
    const ctx = audioCtxRef.current;
    const buf = audioBufferRef.current;
    if (!ctx || !buf || !gainRef.current) return;

    if (ctx.state === 'suspended') ctx.resume();

    if (sourceRef.current) {
      try { sourceRef.current.stop(); } catch {}
    }

    const source = ctx.createBufferSource();
    source.buffer = buf;
    source.connect(gainRef.current);

    const startOffset = offsetRef.current;
    source.start(0, startOffset);
    startTimeRef.current = ctx.currentTime;
    sourceRef.current = source;

    source.onended = () => {
      setState(prev => {
        if (prev.isPlaying) {
          offsetRef.current = 0;
          cancelAnimationFrame(rafRef.current);
          return { ...prev, isPlaying: false, currentTime: 0 };
        }
        return prev;
      });
    };

    setState(prev => ({ ...prev, isPlaying: true }));
    rafRef.current = requestAnimationFrame(tick);
  }, [tick]);

  const pause = useCallback(() => {
    const ctx = audioCtxRef.current;
    if (!ctx) return;
    if (sourceRef.current) {
      const elapsed = ctx.currentTime - startTimeRef.current;
      offsetRef.current = Math.min(offsetRef.current + elapsed, audioBufferRef.current?.duration ?? 0);
      try { sourceRef.current.stop(); } catch {}
    }
    cancelAnimationFrame(rafRef.current);
    setState(prev => ({ ...prev, isPlaying: false }));
  }, []);

  const seek = useCallback((time: number) => {
    const wasPlaying = state.isPlaying;
    if (wasPlaying) {
      if (sourceRef.current) {
        try { sourceRef.current.stop(); } catch {}
      }
      cancelAnimationFrame(rafRef.current);
    }
    offsetRef.current = time;
    setState(prev => ({ ...prev, currentTime: time, isPlaying: false }));
    if (wasPlaying) {
      setTimeout(() => play(), 50);
    }
  }, [state.isPlaying, play]);

  const setVolumeLevel = useCallback((vol: number) => {
    setVolume(vol);
    if (gainRef.current) gainRef.current.gain.value = vol;
  }, []);

  const stop = useCallback(() => {
    if (sourceRef.current) {
      try { sourceRef.current.stop(); } catch {}
    }
    cancelAnimationFrame(rafRef.current);
    offsetRef.current = 0;
    lufsHistoryRef.current = [];
    integratedSumRef.current = 0;
    integratedCountRef.current = 0;
    setState(prev => ({ ...prev, isPlaying: false, currentTime: 0 }));
  }, []);

  useEffect(() => {
    return () => {
      cancelAnimationFrame(rafRef.current);
      if (audioCtxRef.current) audioCtxRef.current.close();
    };
  }, []);

  return {
    state,
    analysisData,
    volume,
    loadFile,
    play,
    pause,
    stop,
    seek,
    setVolumeLevel,
    analyserRef,
  };
}
