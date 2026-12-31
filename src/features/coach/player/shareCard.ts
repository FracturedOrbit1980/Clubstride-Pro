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
    canvas.height = 820;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      await Share.share({ message: line });
      return;
    }
    const gradient = ctx.createLinearGradient(0, 0, 640, 820);
    gradient.addColorStop(0, '#1B4C86');
    gradient.addColorStop(0.45, '#10244F');
    gradient.addColorStop(1, '#0A1630');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 640, 820);
    ctx.strokeStyle = '#C8F230';
    ctx.lineWidth = 10;
    ctx.strokeRect(16, 16, 608, 788);
    ctx.fillStyle = '#C8F230';
    ctx.font = '800 84px sans-serif';
    ctx.fillText(String(overall ?? '–'), 48, 120);
    ctx.fillStyle = '#22D3EE';
    ctx.font = '800 28px sans-serif';
    ctx.fillText((input.position ?? 'Player').slice(0, 3).toUpperCase(), 48, 160);
    ctx.fillStyle = '#22D3EE';
    ctx.beginPath();
    ctx.arc(560, 90, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#06142B';
    ctx.font = '800 28px sans-serif';
    ctx.fillText(String(input.shirtNumber), 548, 100);
    if (input.photoUrl) {
      try {
        const image = await loadImage(input.photoUrl);
        ctx.drawImage(image, 200, 190, 240, 288);
      } catch {
        drawInitials(ctx, input.name);
      }
    } else {
      drawInitials(ctx, input.name);
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 40px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(input.name, 320, 530);
    ctx.fillStyle = '#B8C6E6';
    ctx.font = '600 22px sans-serif';
    ctx.fillText(input.teamName, 320, 564);
    stats.forEach((stat, index) => {
      const col = index % 3;
      const row = Math.floor(index / 3);
      const x = 120 + col * 200;
      const y = 630 + row * 70;
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 32px sans-serif';
      ctx.fillText(String(stat.value ?? '–'), x, y);
      ctx.fillStyle = '#B8C6E6';
      ctx.font = '800 18px sans-serif';
      ctx.fillText(stat.key, x, y + 24);
    });
    ctx.textAlign = 'left';
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.86));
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

function drawInitials(ctx: CanvasRenderingContext2D, name: string): void {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toUpperCase() ?? '').join('') || '?';
  ctx.fillStyle = '#1B2E5E';
  ctx.fillRect(200, 190, 240, 288);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 72px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(initials, 320, 350);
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
