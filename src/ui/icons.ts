const SVG_NS = 'http://www.w3.org/2000/svg';

export type IconName =
  | 'toolbox'
  | 'shield'
  | 'upload'
  | 'sun'
  | 'moon'
  | 'globe'
  | 'download'
  | 'trash'
  | 'sparkles'
  | 'check'
  | 'zip'
  | 'stop'
  | 'arrowRight'
  | 'sliders'
  | 'resize'
  | 'undo'
  | 'alert'
  | 'info'
  | 'plus'
  | 'image'
  | 'crop'
  | 'rotateLeft'
  | 'rotateRight'
  | 'flipH'
  | 'flipV'
  | 'blur'
  | 'compare'
  | 'close';

const ICON_PATHS: Record<IconName, string[]> = {
  toolbox: [
    'M3 9a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9Z',
    'M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2',
    'M3 13h18',
    'M10 13v2h4v-2',
  ],
  shield: [
    'M12 3 4 6v6c0 5 3.4 8.7 8 10 4.6-1.3 8-5 8-10V6l-8-3Z',
    'm9 12 2 2 4-4',
  ],
  upload: [
    'M12 16V4',
    'm7 9 5-5 5 5',
    'M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2',
  ],
  sun: [
    'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
    'M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41',
  ],
  moon: ['M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79Z'],
  globe: [
    'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z',
    'M2 12h20',
    'M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10Z',
  ],
  download: [
    'M12 3v12',
    'm7 10 5 5 5-5',
    'M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2',
  ],
  trash: [
    'M3 6h18',
    'M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2',
    'M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6',
  ],
  sparkles: [
    'M12 3l1.8 4.8L19 9.5l-5.2 1.7L12 16l-1.8-4.8L5 9.5l5.2-1.7L12 3Z',
    'M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15Z',
  ],
  check: ['m5 13 4 4L19 7'],
  zip: [
    'M4 4a2 2 0 0 1 2-2h8l6 6v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4Z',
    'M14 2v6h6',
    'M10 10h2M10 13h2M10 16h2',
  ],
  stop: ['M6 6h12v12H6z'],
  arrowRight: ['M5 12h14', 'm13 6 6 6-6 6'],
  sliders: [
    'M4 21v-7',
    'M4 10V3',
    'M12 21v-9',
    'M12 8V3',
    'M20 21v-5',
    'M20 12V3',
    'M2 14h4',
    'M10 8h4',
    'M18 16h4',
  ],
  resize: [
    'M15 3h6v6',
    'M9 21H3v-6',
    'M21 3l-7 7',
    'M3 21l7-7',
  ],
  undo: [
    'M3 7v6h6',
    'M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13',
  ],
  alert: [
    'M12 9v4',
    'M12 17h.01',
    'M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z',
  ],
  info: [
    'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z',
    'M12 16v-4',
    'M12 8h.01',
  ],
  plus: ['M12 5v14', 'M5 12h14'],
  image: [
    'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z',
    'M9 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z',
    'm21 15-5-5L5 21',
  ],
  crop: [
    'M6 2v14a2 2 0 0 0 2 2h14',
    'M18 22V8a2 2 0 0 0-2-2H2',
  ],
  rotateLeft: [
    'M3 12a9 9 0 1 0 3-6.7L3 8',
    'M3 3v5h5',
  ],
  rotateRight: [
    'M21 12a9 9 0 1 1-3-6.7L21 8',
    'M21 3v5h-5',
  ],
  flipH: [
    'M12 3v18',
    'M8 7 3 12l5 5V7Z',
    'M16 7l5 5-5 5V7Z',
  ],
  flipV: [
    'M3 12h18',
    'M7 8l5-5 5 5H7Z',
    'M7 16l5 5 5-5H7Z',
  ],
  blur: [
    'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z',
    'M8 12h.01',
    'M12 8h.01',
    'M12 12h.01',
    'M12 16h.01',
    'M16 12h.01',
  ],
  compare: [
    'M12 3v18',
    'M5 7H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h1',
    'M19 7h1a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-1',
    'M8 12H5',
    'M19 12h-3',
  ],
  close: [
    'M18 6 6 18',
    'M6 6l12 12',
  ],
};

export function createIcon(name: IconName, size = 18): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('icon');

  for (const d of ICON_PATHS[name]) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.appendChild(path);
  }

  return svg;
}
