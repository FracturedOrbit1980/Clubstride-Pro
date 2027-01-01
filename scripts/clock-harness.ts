import { addedSeconds, defaultHalfMinutes, displaySeconds, nextPhaseAfterBreak, periodLengthSeconds, phaseLabel } from '../src/features/coach/match/clock';
import { slotBox, slotsOverlap } from '../src/features/coach/match/formation';
import { presetsFor } from '../src/features/coach/match/formation';

async function main(): Promise<void> {
  const assert = (label: string, condition: boolean, extra?: unknown): void => {
    if (condition) console.log(`ok   ${label}`);
    else {
      console.error(`FAIL ${label}`, extra === undefined ? '' : JSON.stringify(extra));
      process.exitCode = 1;
    }
  };

  assert('U9 and 7v7 default to 20 minute halves', defaultHalfMinutes(7) === 20 && defaultHalfMinutes(5) === 20);
  assert('U11 and 11v11 default to 25 minute halves', defaultHalfMinutes(9) === 25 && defaultHalfMinutes(11) === 25);
  assert('a quarter is half of the half length', periodLengthSeconds(20, 'quarters') === 600);
  assert('the first half clock is the elapsed time', displaySeconds({ phase: 'first', shape: 'halves', halfMinutes: 25, periodIndex: 1, elapsedSeconds: 80, periodStartElapsed: 0 }) === 80);
  assert('added time past the half length still counts', addedSeconds(25 * 60 + 70, 'first', 'halves', 25, 1) === 70);
  assert('half time holds the clock at the half length', displaySeconds({ phase: 'break', shape: 'halves', halfMinutes: 25, periodIndex: 1, elapsedSeconds: 25 * 60 + 70, periodStartElapsed: 0 }) === 25 * 60);
  assert('the second half starts at the half length', displaySeconds({ phase: 'second', shape: 'halves', halfMinutes: 25, periodIndex: 2, elapsedSeconds: 25 * 60 + 70, periodStartElapsed: 25 * 60 + 70 }) === 25 * 60);
  assert('the second half keeps counting from the half length', displaySeconds({ phase: 'second', shape: 'halves', halfMinutes: 25, periodIndex: 2, elapsedSeconds: 25 * 60 + 70 + 40, periodStartElapsed: 25 * 60 + 70 }) === 25 * 60 + 40);
  assert('half time is labelled HT', phaseLabel('break', 'halves', 1) === 'HT');
  assert('full time is labelled FT', phaseLabel('full', 'halves', 2) === 'FT');
  assert('after half time the next period is the second half', nextPhaseAfterBreak('halves', 1).phase === 'second');
  assert('after the second quarter the break leads into quarter 3', nextPhaseAfterBreak('quarters', 2).periodIndex === 3);

  for (const format of [5, 7, 9, 11] as const) {
    for (const formation of presetsFor(format)) {
      const boxes = formation.slots.map(slot => slotBox(slot, 342, formation.slots, 460));
      const inside = boxes.every(box => box.left >= 0 && box.left + box.width <= 342 && box.top >= 0 && box.top + box.height <= 460);
      assert(`${format}v${format} ${formation.name} slots stay on a phone pitch`, inside, boxes);
      assert(`${format}v${format} ${formation.name} slots do not overlap`, !slotsOverlap(boxes), boxes);
    }
  }
}

export const done = main();
