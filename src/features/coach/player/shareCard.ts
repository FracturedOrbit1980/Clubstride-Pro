import { Platform, Share } from 'react-native';
import { cardOverall, cardStats, type SeasonCardStats } from './cardStats';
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
  const line = `${input.name} · ${input.teamName} · ${overall ?? '–'} ${(input.position ?? 'Player').slice(0, 3).toUpperCase()} · ${stats.map(stat => `${stat.key} ${stat.value ?? '–'}`).join(' ')} · ${input.season.appearances} apps ${input.season.minutes} min ${input.season.goals} goals ${input.season.assists} assists`;

  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 860;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      await Share.share({ message: line });
      return;
    }

    ctx.fillStyle = '#0A1630';
    ctx.fillRect(0, 0, 640, 860);
    ctx.save();
    ctx.translate(0, 16);
    shield(ctx, 18);
    ctx.fillStyle = 'rgba(2, 8, 20, 0.45)';
    ctx.fill();
    ctx.restore();

    shield(ctx, 8);
    const gradient = ctx.createLinearGradient(40, 20, 600, 820);
    gradient.addColorStop(0, '#2A64A8');
    gradient.addColorStop(0.38, '#163868');
    gradient.addColorStop(1, '#071226');
    ctx.fillStyle = gradient;
    ctx.fill();
    ctx.lineWidth = 12;
    ctx.strokeStyle = '#C8F230';
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.stroke();

    const foil = ctx.createLinearGradient(80, 40, 520, 280);
    foil.addColorStop(0, 'rgba(255,255,255,0)');
    foil.addColorStop(0.45, 'rgba(255,255,255,0.18)');
    foil.addColorStop(0.6, 'rgba(200,242,48,0.16)');
    foil.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.save();
    shield(ctx, 8);
    ctx.clip();
    ctx.fillStyle = foil;
    ctx.fillRect(0, 0, 640, 860);
    ctx.restore();

    emboss(ctx, String(overall ?? '–'), 56, 118, '#C8F230', '800 84px sans-serif', 'left');
    emboss(ctx, (input.position ?? 'Player').slice(0, 3).toUpperCase(), 56, 156, '#22D3EE', '800 28px sans-serif', 'left');

    ctx.fillStyle = '#22D3EE';
    ctx.beginPath();
    ctx.arc(560, 96, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#E7FBFF';
    ctx.stroke();
    emboss(ctx, String(input.shirtNumber), 560, 106, '#06142B', '800 28px sans-serif', 'center');

    if (input.photoUrl) {
      try {
        const image = await loadImage(input.photoUrl);
        roundRect(ctx, 196, 188, 248, 296, 22);
        ctx.fillStyle = '#0A1630';
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#C8F230';
        ctx.stroke();
        ctx.save();
        roundRect(ctx, 204, 196, 232, 280, 16);
        ctx.clip();
        ctx.drawImage(image, 204, 196, 232, 280);
        ctx.restore();
      } catch {
        drawInitials(ctx, input.name);
      }
    } else {
      drawInitials(ctx, input.name);
    }

    emboss(ctx, input.name, 320, 530, '#FFFFFF', '800 40px sans-serif', 'center');
    ctx.fillStyle = '#B8C6E6';
    ctx.font = '600 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(input.teamName, 320, 564);
    stats.forEach((stat, index) => {
      const col = index % 3;
      const row = Math.floor(index / 3);
      const x = 120 + col * 200;
      const y = 604 + row * 56;
      emboss(ctx, String(stat.value ?? '–'), x, y, '#FFFFFF', '800 32px sans-serif', 'center');
      ctx.fillStyle = '#B8C6E6';
      ctx.font = '800 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(stat.key, x, y + 24);
    });
    ctx.fillStyle = '#22D3EE';
    ctx.font = '700 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${input.season.appearances} apps   ${input.season.minutes} min   ${input.season.goals} goals   ${input.season.assists} assists`, 320, 728);

    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.9));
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

function shield(ctx: CanvasRenderingContext2D, inset: number): void {
  const left = 28 + inset;
  const right = 612 - inset;
  const top = 18 + inset;
  ctx.beginPath();
  ctx.moveTo(left + 28, top);
  ctx.lineTo(right - 28, top);
  ctx.quadraticCurveTo(right, top, right, top + 28);
  ctx.lineTo(right, 560);
  ctx.quadraticCurveTo(right, 650, 500, 730);
  ctx.lineTo(320, 830);
  ctx.lineTo(140, 730);
  ctx.quadraticCurveTo(left, 650, left, 560);
  ctx.lineTo(left, top + 28);
  ctx.quadraticCurveTo(left, top, left + 28, top);
  ctx.closePath();
}

function emboss(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  fill: string,
  font: string,
  align: CanvasTextAlign,
): void {
  ctx.font = font;
  ctx.textAlign = align;
  ctx.fillStyle = 'rgba(2, 8, 20, 0.75)';
  ctx.fillText(text, x + 2, y + 2);
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.fillText(text, x - 1, y - 1);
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

function drawInitials(ctx: CanvasRenderingContext2D, name: string): void {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toUpperCase() ?? '').join('') || '?';
  roundRect(ctx, 196, 188, 248, 296, 22);
  ctx.fillStyle = '#1B2E5E';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#C8F230';
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 72px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(initials, 320, 360);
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
