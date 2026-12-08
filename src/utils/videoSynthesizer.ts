import type { VideoStoryboard } from '../types/siteworks';

export type VideoFormat = '16:9' | '9:16' | '1:1';

export function getCanvasDimensions(format: VideoFormat): { width: number; height: number } {
  if (format === '9:16') return { width: 540, height: 960 };
  if (format === '1:1') return { width: 720, height: 720 };
  return { width: 960, height: 540 };
}

export function drawStoryboardFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  elapsedSec: number,
  businessName: string,
  industry: string,
  storyboard: VideoStoryboard
): void {
  const duration = Math.min(5, Math.max(3, storyboard.durationSec || 4));
  const t = elapsedSec % duration;
  const scenes = storyboard.scenes.length > 0 ? storyboard.scenes : [
    { timeStart: 0, timeEnd: duration, headline: businessName, subline: industry, motion: 'zoom-pan' },
  ];

  const activeScene =
    scenes.find((s) => t >= s.timeStart && t <= s.timeEnd) ?? scenes[scenes.length - 1];
  const sceneSpan = Math.max(0.4, activeScene.timeEnd - activeScene.timeStart);
  const progress = Math.min(1, Math.max(0, (t - activeScene.timeStart) / sceneSpan));

  const primary = storyboard.palette?.primary || '#0F172A';
  const accent = storyboard.palette?.accent || '#1D4ED8';
  const highlight = storyboard.palette?.highlight || '#F59E0B';
  const textColor = storyboard.palette?.text || '#F8FAFC';

  // Background gradient with subtle kinetic pan
  const grad = ctx.createLinearGradient(0, 0, width * (0.7 + progress * 0.3), height);
  grad.addColorStop(0, primary);
  grad.addColorStop(1, '#020617');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle geometric grid lines
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1;
  const step = Math.round(width / 10);
  const offset = (elapsedSec * 24) % step;
  for (let x = -step; x < width + step; x += step) {
    ctx.beginPath();
    ctx.moveTo(x + offset, 0);
    ctx.lineTo(x + offset, height);
    ctx.stroke();
  }

  // Dynamic accent light bar
  ctx.fillStyle = accent;
  ctx.globalAlpha = 0.22;
  const barWidth = width * (0.35 + 0.25 * Math.sin(elapsedSec * 2.1));
  ctx.fillRect(0, height * 0.14, barWidth, height * 0.72);
  ctx.globalAlpha = 1;

  // Top brand kicker
  const padX = Math.round(width * 0.08);
  const padY = Math.round(height * 0.1);
  ctx.fillStyle = highlight;
  ctx.font = `600 ${Math.round(width * 0.024)}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillText(`${businessName.toUpperCase()}  ·  ${industry.toUpperCase()}`, padX, padY + 20);

  // Progress timeline bar
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(padX, height - padY, width - padX * 2, 4);
  ctx.fillStyle = highlight;
  ctx.fillRect(padX, height - padY, (width - padX * 2) * (t / duration), 4);

  // Main scene headline with smooth slide-in ease
  const ease = 1 - Math.pow(1 - Math.min(1, progress * 2.2), 3);
  const yOffset = (1 - ease) * 26;

  ctx.fillStyle = textColor;
  const headlineSize = width < height ? Math.round(width * 0.075) : Math.round(width * 0.054);
  ctx.font = `700 ${headlineSize}px "Plus Jakarta Sans", sans-serif`;

  const words = activeScene.headline.split(' ');
  const maxWidth = width - padX * 2;
  const lines: string[] = [];
  let currentLine = '';
  for (const word of words) {
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    if (ctx.measureText(testLine).width > maxWidth && currentLine) {
      lines.push(currentLine);
      currentLine = word;
    } else {
      currentLine = testLine;
    }
  }
  if (currentLine) lines.push(currentLine);

  const startTextY = height * 0.44 + yOffset;
  lines.forEach((line, idx) => {
    ctx.fillText(line, padX, startTextY + idx * (headlineSize * 1.18));
  });

  // Subline
  const subY = startTextY + lines.length * (headlineSize * 1.18) + 22;
  ctx.fillStyle = 'rgba(248,250,252,0.82)';
  const subSize = width < height ? Math.round(width * 0.038) : Math.round(width * 0.026);
  ctx.font = `500 ${subSize}px "Manrope", sans-serif`;
  ctx.fillText(activeScene.subline, padX, subY);

  // Timer readout (tabular)
  ctx.fillStyle = 'rgba(248,250,252,0.65)';
  ctx.font = `500 ${Math.round(width * 0.02)}px "JetBrains Mono", monospace`;
  ctx.fillText(`${t.toFixed(1)}s / ${duration.toFixed(1)}s`, padX, height - padY - 14);
}

export async function exportStoryboardWebm(
  format: VideoFormat,
  businessName: string,
  industry: string,
  storyboard: VideoStoryboard
): Promise<Blob> {
  const { width, height } = getCanvasDimensions(format);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable.');
  }

  const stream = canvas.captureStream(30);
  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';

  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 2_500_000 });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const durationMs = Math.min(5, Math.max(3, storyboard.durationSec || 4)) * 1000;

  return new Promise((resolve, reject) => {
    recorder.onerror = () => reject(new Error('Failed to encode WebM video clip.'));
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));

    recorder.start();
    const startTime = performance.now();

    const tick = () => {
      const elapsedMs = performance.now() - startTime;
      drawStoryboardFrame(
        ctx,
        width,
        height,
        elapsedMs / 1000,
        businessName,
        industry,
        storyboard
      );
      if (elapsedMs < durationMs) {
        requestAnimationFrame(tick);
      } else {
        recorder.stop();
      }
    };
    tick();
  });
}
