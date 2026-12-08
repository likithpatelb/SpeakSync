import { useEffect, useRef } from "react";
import type { RecordingLifecycleState } from "@/types/ws";

interface WaveformVisualizerProps {
  analyserNode: AnalyserNode | null;
  state: RecordingLifecycleState;
}

export function WaveformVisualizer({
  analyserNode,
  state,
}: WaveformVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    const barCount = 48;
    const dataArray = analyserNode
      ? new Uint8Array(analyserNode.frequencyBinCount)
      : null;

    const render = (time: number) => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      if (canvas.width !== Math.floor(rect.width * dpr) || canvas.height !== Math.floor(rect.height * dpr)) {
        canvas.width = Math.max(1, Math.floor(rect.width * dpr));
        canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      const width = rect.width;
      const height = rect.height;
      ctx.clearRect(0, 0, width, height);

      if (analyserNode && dataArray && state === "recording") {
        analyserNode.getByteFrequencyData(dataArray);
      }

      const gap = width / barCount;
      const barWidth = Math.max(2.5, gap * 0.52);

      for (let i = 0; i < barCount; i++) {
        let normalized = 0.08;
        if (state === "recording" && dataArray) {
          const bin = Math.min(
            dataArray.length - 1,
            Math.floor((i / barCount) * (dataArray.length * 0.65))
          );
          const amp = dataArray[bin] / 255;
          normalized = Math.max(0.1, amp);
        } else if (state === "paused") {
          normalized = 0.16 + 0.05 * Math.sin(i * 0.45);
        } else {
          // Subtle idle breathing wave
          normalized = 0.08 + 0.04 * Math.sin(time * 0.002 + i * 0.35);
        }

        const barH = Math.max(4, normalized * (height * 0.78));
        const x = i * gap + (gap - barWidth) / 2;
        const y = (height - barH) / 2;

        if (state === "recording") {
          ctx.fillStyle = normalized > 0.5 ? "#EF4444" : "#4F46E5";
        } else if (state === "paused") {
          ctx.fillStyle = "#F59E0B";
        } else {
          ctx.fillStyle = "rgba(148, 163, 184, 0.45)";
        }

        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barH, barWidth / 2);
        ctx.fill();
      }

      ctx.restore();
      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [analyserNode, state]);

  return (
    <canvas
      ref={canvasRef}
      className="w-full h-24 rounded-xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800"
      aria-label="Live audio waveform"
    />
  );
}
