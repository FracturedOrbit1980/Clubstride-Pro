import { Platform, Share } from 'react-native';
import { cardOverall, cardStats, type SeasonCardStats } from './cardStats';
import { CARD_PHOTO, shieldCanvasPath } from './cardShape';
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
  const rare = (overall ?? 0) >= 75;
  const line = `${input.name} · ${input.teamName} · ${overall ?? '–'} ${(input.position ?? 'Player').slice(0, 3).toUpperCase()} · ${stats.map(stat => `${stat.key} ${stat.value ?? '–'}`).join(' ')} · ${input.season.appearances} apps ${input.season.minutes} min ${input.season.goals} goals ${input.season.assists} assists`;

  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 700;
    canvas.height = 1080;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      await Share.share({ message: line });
      return;
    }

    const cardW = 560;
    const cardH = Math.round(cardW / 0.7);
    const cardX = 70;
    const cardY = 36;

    ctx.fillStyle = '#0A1630';
    ctx.fillRect(0, 0, 700, 1080);
    ctx.save();
    ctx.shadowColor = 'rgba(2, 8, 20, 0.5)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 16;
    shieldCanvasPath(ctx, cardX, cardY + 10, cardW, cardH);
    ctx.fillStyle = palette.deep;
    ctx.fill();
    ctx.restore();

    ctx.save();
    shieldCanvasPath(ctx, cardX, cardY, cardW, cardH);
    ctx.clip();
    const foil = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
    foil.addColorStop(0, palette.bright);
    foil.addColorStop(0.45, palette.mid);
    foil.addColorStop(1, palette.deep);
    ctx.fillStyle = foil;
    ctx.fill();
    ctx.strokeStyle = rare ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.08)';
    ctx.lineWidth = rare ? 3 : 2;
    for (let i = -4; i < 18; i += 1) {
      const x = cardX + cardW * 0.28 + i * (rare ? 16 : 22);
      ctx.beginPath();
      ctx.moveTo(x, cardY + 40);
      ctx.lineTo(x + 220, cardY + cardH * 0.52);
      ctx.stroke();
    }

    const photoX = cardX + cardW * CARD_PHOTO.left;
    const photoY = cardY + cardH * CARD_PHOTO.top;
    const photoW = cardW * CARD_PHOTO.width;
    const photoH = cardH * CARD_PHOTO.height;
    ctx.save();
    ctx.beginPath();
    ctx.rect(photoX, photoY, photoW, photoH);
    ctx.clip();
    if (input.photoUrl) {
      try {
        const image = await loadImage(input.photoUrl);
        drawCover(ctx, image, photoX, photoY, photoW, photoH);
      } catch {
        drawSilhouette(ctx, photoX, photoY, photoW, photoH, palette);
      }
    } else {
      drawSilhouette(ctx, photoX, photoY, photoW, photoH, palette);
    }
    fadePhoto(ctx, photoX, photoY, photoW, photoH, palette.mid);
    ctx.restore();
    ctx.restore();

    shieldCanvasPath(ctx, cardX, cardY, cardW, cardH);
    ctx.lineWidth = rare ? 6 : 4;
    ctx.strokeStyle = palette.rim;
    ctx.stroke();
    shieldCanvasPath(ctx, cardX, cardY, cardW, cardH, 14);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.stroke();

    emboss(ctx, String(overall ?? '–'), cardX + 52, cardY + 92, palette.ink, '800 72px sans-serif', 'left', palette.tier !== 'special');
    ctx.fillStyle = palette.ink;
    ctx.font = '800 26px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText((input.position ?? 'Player').slice(0, 3).toUpperCase(), cardX + 54, cardY + 128);
    drawPennant(ctx, cardX + 54, cardY + 146);
    drawClub(ctx, cardX + 78, cardY + 214, input.teamName, palette);
    ctx.fillStyle = palette.muted;
    ctx.font = '800 16px sans-serif';
    ctx.fillText(String(input.shirtNumber), cardX + 68, cardY + 252);

    emboss(ctx, input.name.toUpperCase(), cardX + cardW / 2, cardY + cardH * 0.575, palette.ink, '800 32px sans-serif', 'center', palette.tier !== 'special');
    ctx.strokeStyle = palette.ink;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.moveTo(cardX + 48, cardY + cardH * 0.60);
    ctx.lineTo(cardX + cardW - 48, cardY + cardH * 0.60);
    ctx.stroke();
    ctx.globalAlpha = 1;

    const left = stats.filter(stat => stat.key === 'PAC' || stat.key === 'SHO' || stat.key === 'PAS');
    const right = stats.filter(stat => stat.key === 'DRI' || stat.key === 'DEF' || stat.key === 'PHY');
    left.forEach((stat, index) => drawStat(ctx, cardX + 118, cardY + cardH * 0.655 + index * 36, stat.value, stat.key, palette.ink));
    right.forEach((stat, index) => drawStat(ctx, cardX + 318, cardY + cardH * 0.655 + index * 36, stat.value, stat.key, palette.ink));
    ctx.strokeStyle = palette.ink;
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    ctx.moveTo(cardX + cardW / 2, cardY + cardH * 0.63);
    ctx.lineTo(cardX + cardW / 2, cardY + cardH * 0.76);
    ctx.stroke();
    ctx.globalAlpha = 1;
    drawMark(ctx, cardX + cardW / 2, cardY + cardH * 0.82);

    ctx.fillStyle = '#B8C6E6';
    ctx.font = '700 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${input.season.appearances} apps   ${input.season.minutes} min   ${input.season.goals} goals   ${input.season.assists} assists`, 350, cardY + cardH + 48);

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

function drawStat(ctx: CanvasRenderingContext2D, x: number, y: number, value: number | null, key: string, ink: string): void {
  ctx.fillStyle = ink;
  ctx.font = '800 28px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(String(value ?? '–'), x, y);
  ctx.font = '700 20px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(key, x + 12, y);
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const scale = Math.max(w / image.width, h / image.height);
  const dw = image.width * scale;
  const dh = image.height * scale;
  ctx.drawImage(image, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

function fadePhoto(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  mid: string,
): void {
  const left = ctx.createLinearGradient(x, y, x + w * 0.20, y);
  left.addColorStop(0, mid);
  left.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = left;
  ctx.fillRect(x, y, w * 0.20, h);

  const right = ctx.createLinearGradient(x + w * 0.80, y, x + w, y);
  right.addColorStop(0, 'rgba(0,0,0,0)');
  right.addColorStop(1, mid);
  ctx.fillStyle = right;
  ctx.fillRect(x + w * 0.80, y, w * 0.20, h);

  const top = ctx.createLinearGradient(x, y, x, y + h * 0.14);
  top.addColorStop(0, mid);
  top.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = top;
  ctx.fillRect(x, y, w, h * 0.14);

  const bottom = ctx.createLinearGradient(x, y + h * 0.50, x, y + h);
  bottom.addColorStop(0, 'rgba(0,0,0,0)');
  bottom.addColorStop(1, mid);
  ctx.fillStyle = bottom;
  ctx.fillRect(x, y + h * 0.50, w, h * 0.50);
}

function drawSilhouette(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  palette: ReturnType<typeof cardPalette>,
): void {
  ctx.fillStyle = palette.tier === 'special' ? '#D5E4FF' : '#F3E2CC';
  ctx.beginPath();
  ctx.arc(x + w * 0.52, y + h * 0.38, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = palette.tier === 'special' ? '#163868' : '#8C6239';
  ctx.beginPath();
  ctx.ellipse(x + w * 0.52, y + h * 0.78, 78, 52, 0, Math.PI, 0);
  ctx.fill();
}

function drawMark(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#22D3EE';
  ctx.beginPath();
  ctx.moveTo(x - 16, y - 8);
  ctx.lineTo(x - 6, y);
  ctx.lineTo(x - 16, y + 8);
  ctx.stroke();
  ctx.strokeStyle = '#3BE38A';
  ctx.beginPath();
  ctx.moveTo(x - 4, y - 8);
  ctx.lineTo(x + 6, y);
  ctx.lineTo(x - 4, y + 8);
  ctx.stroke();
  ctx.fillStyle = '#C8F230';
  ctx.beginPath();
  ctx.arc(x + 14, y - 8, 3.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawPennant(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ['#0A1630', '#C8F230', '#22D3EE'].forEach((color, index) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y + index * 12, 48, 12);
  });
}

function drawClub(ctx: CanvasRenderingContext2D, x: number, y: number, teamName: string, palette: ReturnType<typeof cardPalette>): void {
  const badge = teamName.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toUpperCase() ?? '').join('') || 'CS';
  ctx.beginPath();
  ctx.arc(x, y, 22, 0, Math.PI * 2);
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = palette.ink;
  ctx.font = '800 14px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(badge, x, y + 5);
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
  ctx.fillStyle = 'rgba(20, 12, 4, 0.45)';
  ctx.fillText(text, x + 2, y + 2);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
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
