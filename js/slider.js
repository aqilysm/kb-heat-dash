/**
 * slider.js – year slider + ONI strip
 */
import { onYearChange } from './main.js';

// Approximate ONI phase from yearly extreme data (heuristic)
// phase: 'elnino' | 'neutral' | 'lanina'
const KNOWN_ELNINO = [1991,1992,1994,1997,1998,2002,2004,2006,2009,2010,2015,2016,2018,2023];
const KNOWN_LANINA = [1996,1999,2000,2001,2007,2008,2010,2011,2012,2013,2017,2020,2021,2022];

function getPhase(year) {
  if (KNOWN_ELNINO.includes(year)) return 'elnino';
  if (KNOWN_LANINA.includes(year)) return 'lanina';
  return 'neutral';
}

const PHASE_COLOR = {
  elnino:  '#f85149',
  neutral: '#4d5566',
  lanina:  '#58a6ff',
};
const PHASE_LABEL = {
  elnino:  'El Niño',
  neutral: 'Netral',
  lanina:  'La Niña',
};

export function initSlider(state) {
  const slider = document.getElementById('yearSlider');
  const strip  = document.getElementById('oniStrip');

  // Build ONI strip
  const minY = 1991, maxY = 2025;
  const cells = [];
  for (let y = minY; y <= maxY; y++) {
    const phase = getPhase(y);
    const cell  = document.createElement('div');
    cell.className = 'oni-cell';
    cell.style.background = PHASE_COLOR[phase];
    cell.dataset.tip = `${y}: ${PHASE_LABEL[phase]}`;
    cell.addEventListener('click', () => {
      slider.value = y;
      onYearChange(y);
      highlightCell(y, minY);
    });
    strip.appendChild(cell);
    cells.push({ y, cell });
  }

  function highlightCell(year, minY) {
    cells.forEach(({ y, cell }) => {
      cell.style.opacity = y === year ? '1' : '0.55';
      cell.style.transform = y === year ? 'scaleY(1.4)' : 'scaleY(1)';
      cell.style.transition = 'transform 0.15s, opacity 0.15s';
    });
  }

  highlightCell(parseInt(slider.value), minY);

  // Slider input
  slider.addEventListener('input', () => {
    const yr = parseInt(slider.value);
    onYearChange(yr);
    highlightCell(yr, minY);
  });

  // Play / Pause
  const playBtn = document.getElementById('playBtn');
  let interval = null;

  playBtn.addEventListener('click', () => {
    if (interval) {
      clearInterval(interval);
      interval = null;
      playBtn.textContent = '▶';
    } else {
      playBtn.textContent = '⏸';
      interval = setInterval(() => {
        let yr = parseInt(slider.value) + 1;
        if (yr > maxY) yr = minY;
        slider.value = yr;
        onYearChange(yr);
        highlightCell(yr, minY);
      }, 600);
    }
  });
}

