import { Platform, Share } from 'react-native';
import { cardOverall, cardStats, type SeasonCardStats } from './cardStats';
import { cardPalette } from './cardTier';
import type { Scores } from './assessment';

export async function sharePlayerCard(input: {
  name: string;
  shirtNumber: number;
  position: string | null;
  teamName: string;
  scores: Scores;
  season: SeasonCardStats;
  photoUrl: string | null;
}): Promise<void> {
  const stats = cardStats(input.scores);
  const overall = cardOverall(stats);
  const palette = cardPalette(overall);
  const line = `${input.name} · ${input.teamName} · ${overall ?? '–'} ${(input.position ?? 'Player').slice(0, 3).toUpperCase()} · ${stats.map(stat => `${stat.key} ${stat.value ?? '–'}`).join(' ')} · ${input.season.appearances} apps ${input.season.minutes} min ${input.season.goals} goals ${input.season.assists} assists`;

  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 700;
    canvas.height = 1040;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      await Share.share({ message: line });
      return;
    }

    ctx.fillStyle = '#0A1630';
    ctx.fillRect(0, 0, 700, 1040);
    ctx.save();
    ctx.shadowColor = 'rgba(2, 8, 20, 0.55)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 18;
    roundRect(ctx, 48, 36, 604, 960, 42);
    ctx.fillStyle = palette.deep;
    ctx.fill();
    ctx.restore();

    roundRect(ctx, 40, 28, 620, 968, 44);
    const foil = ctx.createLinearGradient(40, 28, 660, 996);
    foil.addColorStop(0, palette.bright);
    foil.addColorStop(0.35, palette.mid);
    foil.addColorStop(1, palette.mid);
    ctx.fillStyle = foil;
    ctx.fill();
    paintGrain(ctx, 40, 28, 620, 968);
    const spec = ctx.createRadialGradient(230, 180, 10, 250, 210, 260);
    spec.addColorStop(0, 'rgba(255,255,255,0.42)');
    spec.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.save();
    roundRect(ctx, 40, 28, 620, 968, 44);
    ctx.clip();
    ctx.fillStyle = spec;
    ctx.fillRect(40, 28, 620, 968);
    ctx.restore();
    ctx.lineWidth = 8;
    ctx.strokeStyle = palette.rim;
    roundRect(ctx, 40, 28, 620, 968, 44);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    roundRect(ctx, 56, 44, 588, 936, 34);
    ctx.stroke();

    emboss(ctx, String(overall ?? '–'), 86, 128, palette.ink, '800 84px sans-serif', 'left', palette.tier !== 'special');
    emboss(ctx, (input.position ?? 'Player').slice(0, 3).toUpperCase(), 86, 168, palette.ink, '800 28px sans-serif', 'left', palette.tier !== 'special');
    drawPennant(ctx, 86, 188);
    drawClub(ctx, 104, 268, input.teamName, palette);

    ctx.fillStyle = palette.ribbon;
    ctx.beginPath();
    ctx.arc(600, 92, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = palette.rim;
    ctx.lineWidth = 3;
    ctx.stroke();
    emboss(ctx, String(input.shirtNumber), 600, 102, palette.ribbonInk, '800 26px sans-serif', 'center', false);

    drawRays(ctx);
    if (input.photoUrl) {
      try {
        const image = await loadImage(input.photoUrl);
        drawPortrait(ctx, image, palette);
      } catch {
        drawSilhouette(ctx, input.name, palette);
      }
    } else {
      drawSilhouette(ctx, input.name, palette);
    }

    roundRect(ctx, 78, 620, 544, 64, 10);
    ctx.fillStyle = palette.ribbon;
    ctx.fill();
    ctx.strokeStyle = palette.rim;
    ctx.lineWidth = 2;
    ctx.stroke();
    emboss(ctx, input.name, 350, 664, palette.ribbonInk, '800 36px sans-serif', 'center', false);

    ctx.fillStyle = palette.ink;
    ctx.font = '700 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(input.teamName, 350, 712);

    const left = stats.filter(stat => stat.key === 'PAC' || stat.key === 'SHO' || stat.key === 'PAS');
    const right = stats.filter(stat => stat.key === 'DRI' || stat.key === 'DEF' || stat.key === 'PHY');
    left.forEach((stat, index) => drawStat(ctx, 150, 770 + index * 52, stat.value, stat.key, palette));
    right.forEach((stat, index) => drawStat(ctx, 400, 770 + index * 52, stat.value, stat.key, palette));

    ctx.fillStyle = palette.ink;
    ctx.font = '700 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${input.season.appearances} apps   ${input.season.minutes} min   ${input.season.goals} goals   ${input.season.assists} assists`, 350, 950);

    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.92));
    if (blob) {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${input.name.replace(/\s+/g, '-').toLowerCase()}-card.jpg`;
      link.click();
      URL.revokeObjectURL(url);
      return;
    }
  }

  await Share.share({ message: line });
}

function drawStat(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  value: number | null,
  key: string,
  palette: ReturnType<typeof cardPalette>,
): void {
  emboss(ctx, String(value ?? '–'), x, y, palette.ink, '800 32px sans-serif', 'left', palette.tier !== 'special');
  ctx.fillStyle = palette.ink;
  ctx.font = '800 20px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(key, x + 52, y);
}

function drawPortrait(ctx: CanvasRenderingContext2D, image: HTMLImageElement, palette: ReturnType<typeof cardPalette>): void {
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(360, 400, 128, 156, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(image, 232, 244, 256, 312);
  const vignette = ctx.createRadialGradient(360, 390, 40, 360, 420, 170);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.38)');
  ctx.fillStyle = vignette;
  ctx.fillRect(220, 230, 280, 340);
  ctx.restore();
  ctx.beginPath();
  ctx.ellipse(360, 400, 128, 156, 0, 0, Math.PI * 2);
  ctx.lineWidth = 5;
  ctx.strokeStyle = palette.rim;
  ctx.stroke();
}

function drawSilhouette(ctx: CanvasRenderingContext2D, name: string, palette: ReturnType<typeof cardPalette>): void {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toUpperCase() ?? '').join('') || '?';
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(360, 400, 128, 156, 0, 0, Math.PI * 2);
  ctx.fillStyle = palette.deep;
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = palette.bright;
  ctx.beginPath();
  ctx.arc(360, 360, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = palette.mid;
  ctx.beginPath();
  ctx.ellipse(360, 470, 78, 52, 0, Math.PI, 0);
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.ellipse(360, 400, 128, 156, 0, 0, Math.PI * 2);
  ctx.lineWidth = 5;
  ctx.strokeStyle = palette.rim;
  ctx.stroke();
  ctx.fillStyle = palette.ink;
  ctx.font = '800 22px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(initials, 360, 530);
}

function drawRays(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.globalAlpha = 0.12;
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 10;
  for (let i = -2; i <= 2; i += 1) {
    ctx.beginPath();
    ctx.moveTo(360 + i * 18, 250);
    ctx.lineTo(360 + i * 46, 560);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPennant(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  const colors = ['#0A1630', '#C8F230', '#22D3EE'];
  colors.forEach((color, index) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y + index * 12, 52, 12);
  });
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.strokeRect(x, y, 52, 36);
}

function drawClub(ctx: CanvasRenderingContext2D, x: number, y: number, teamName: string, palette: ReturnType<typeof cardPalette>): void {
  const badge = teamName.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toUpperCase() ?? '').join('') || 'CS';
  ctx.beginPath();
  ctx.arc(x, y, 24, 0, Math.PI * 2);
  ctx.fillStyle = palette.ribbon;
  ctx.fill();
  ctx.strokeStyle = palette.rim;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = palette.ribbonInk;
  ctx.font = '800 16px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(badge, x, y + 6);
}

function paintGrain(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  ctx.save();
  roundRect(ctx, x, y, w, h, 44);
  ctx.clip();
  for (let row = y; row < y + h; row += 3) {
    ctx.fillStyle = row % 6 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.035)';
    ctx.fillRect(x, row, w, 1);
  }
  ctx.restore();
}

function emboss(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  fill: string,
  font: string,
  align: CanvasTextAlign,
  darkInk: boolean,
): void {
  ctx.font = font;
  ctx.textAlign = align;
  ctx.fillStyle = darkInk ? 'rgba(255,255,255,0.7)' : 'rgba(255,255,255,0.35)';
  ctx.fillText(text, x - 1.5, y - 1.5);
  ctx.fillStyle = 'rgba(20, 12, 4, 0.55)';
  ctx.fillText(text, x + 2, y + 2);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new window.Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('photo'));
    image.src = url;
  });
}
