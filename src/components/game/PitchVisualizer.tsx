import { useEffect, useRef } from 'react';
import type { PitchData } from '../../hooks/usePitchDetector';

interface PitchVisualizerProps {
  pitch: PitchData | null;
  isListening: boolean;
  targetMidi?: number | null;
  className?: string;
}

export const PitchVisualizer = ({ pitch, isListening, targetMidi, className }: PitchVisualizerProps) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const current = useRef({ pitch, isListening, targetMidi });
  const drawRef = useRef<() => void>(() => {});
  const frameRef = useRef<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    const grid = document.createElement('canvas');
    const gridContext = grid.getContext('2d');
    if (!gridContext) return;
    let width = 0;
    let height = 0;
    let scale = 1;
    let gridCenter: number | null = null;
    let gridTarget: number | null | undefined;
    let lastDraw = 0;
    const history: Array<{ time: number; midi: number | null }> = [];
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const nextWidth = Math.max(1, Math.round(rect.width));
      const nextHeight = Math.max(1, Math.round(rect.height));
      const nextScale = Math.min(2, window.devicePixelRatio || 1);
      if (nextWidth === width && nextHeight === height && nextScale === scale) return;
      width = nextWidth;
      height = nextHeight;
      scale = nextScale;
      canvas.width = grid.width = Math.round(width * scale);
      canvas.height = grid.height = Math.round(height * scale);
      context.setTransform(scale, 0, 0, scale, 0, 0);
      gridContext.setTransform(scale, 0, 0, scale, 0, 0);
      gridCenter = null;
      if (frameRef.current === null) frameRef.current = requestAnimationFrame(drawRef.current);
    };
    const renderGrid = (center: number, target: number | null | undefined) => {
      gridContext.fillStyle = '#201e39';
      gridContext.fillRect(0, 0, width, height);
      gridContext.font = '11px system-ui, sans-serif';
      gridContext.textAlign = 'right';
      gridContext.textBaseline = 'middle';
      const half = Math.ceil(height / 36);
      const names = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
      for (let midi = center - half; midi <= center + half; midi += 1) {
        const y = height / 2 - (midi - center) * 18;
        const isTarget = midi === target;
        if (isTarget) {
          gridContext.fillStyle = '#b6edda15';
          gridContext.fillRect(0, y - 9, width, 18);
        }
        gridContext.strokeStyle = isTarget ? '#b6edda' : midi % 12 === 0 ? '#ffffff30' : '#ffffff0c';
        gridContext.setLineDash(isTarget ? [5, 5] : []);
        gridContext.beginPath();
        gridContext.moveTo(0, y);
        gridContext.lineTo(width, y);
        gridContext.stroke();
        if ([0, 2, 4, 5, 7, 9, 11].includes(((midi % 12) + 12) % 12) || isTarget) {
          gridContext.fillStyle = isTarget ? '#b6edda' : '#ffffff65';
          gridContext.fillText(`${names[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`, width - 12, y);
        }
      }
      gridContext.setLineDash([]);
      gridCenter = center;
      gridTarget = target;
    };
    const draw = () => {
      frameRef.current = null;
      const config = current.current;
      const now = performance.now();
      if (now - lastDraw >= 32 || !config.isListening) {
        lastDraw = now;
        const center = config.targetMidi ?? 64;
        if (center !== gridCenter || gridTarget !== config.targetMidi) renderGrid(center, config.targetMidi);
        context.drawImage(grid, 0, 0, grid.width, grid.height, 0, 0, width, height);
        const value = config.pitch ? config.pitch.midi + config.pitch.cents / 100 : null;
        if (config.isListening) history.push({ time: now, midi: value });
        while (history.length && history[0].time < now - Math.max(8000, width / 0.06)) history.shift();
        const cursor = width * 0.8;
        context.strokeStyle = '#ac91ff';
        context.lineWidth = 3;
        context.lineJoin = 'round';
        context.lineCap = 'round';
        context.beginPath();
        let connected = false;
        for (const point of history) {
          const x = cursor - (now - point.time) * 0.06;
          if (point.midi === null || x < 0) { connected = false; continue; }
          const y = height / 2 - (point.midi - center) * 18;
          if (connected) context.lineTo(x, y);
          else { context.moveTo(x, y); connected = true; }
        }
        context.stroke();
        if (value !== null && config.isListening) {
          const y = height / 2 - (value - center) * 18;
          const matches = config.targetMidi !== null && config.targetMidi !== undefined && Math.abs(value - config.targetMidi) < 0.5;
          context.fillStyle = matches ? '#b6edda' : '#ac91ff';
          context.beginPath();
          context.arc(cursor, Math.max(8, Math.min(height - 8, y)), 6, 0, Math.PI * 2);
          context.fill();
        }
      }
      if (config.isListening) frameRef.current = requestAnimationFrame(draw);
    };
    drawRef.current = draw;
    resize();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize);
    observer?.observe(canvas);
    window.addEventListener('resize', resize);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', resize);
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    };
  }, []);

  useEffect(() => {
    current.current = { pitch, isListening, targetMidi };
    if (frameRef.current === null) frameRef.current = requestAnimationFrame(drawRef.current);
  }, [pitch, isListening, targetMidi]);

  return <div className={className} style={{ position: 'absolute', inset: 0 }}>
    <canvas ref={canvasRef} aria-label="实时音高轨迹，位置越高代表音高越高" role="img" style={{ width: '100%', height: '100%', display: 'block' }} />
  </div>;
};
