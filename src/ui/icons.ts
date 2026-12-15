const SVG_NS = 'http://www.w3.org/2000/svg';

export type IconName =
  | 'toolbox'
  | 'upload'
  | 'sun'
  | 'moon'
  | 'globe'
  | 'download'
  | 'trash'
  | 'check'
  | 'zip'
  | 'stop'
  | 'arrowRight'
  | 'arrowLeft'
  | 'sliders'
  | 'resize'
  | 'undo'
  | 'redo'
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
  | 'close'
  | 'search'
  | 'compress'
  | 'convert'
  | 'redact'
  | 'metadataOff'
  | 'filePdf'
  | 'merge'
  | 'split'
  | 'layers'
  | 'pen'
  | 'scan'
  | 'zoomIn'
  | 'zoomOut'
  | 'eye'
  | 'arrowUp'
  | 'arrowDown'
  | 'chevronDown'
  | 'film'
  | 'music'
  | 'fileText'
  | 'folderZip'
  | 'externalLink';

const ICON_PATHS: Record<IconName, string[]> = {
  toolbox: [
    'M4 9h16v10H4z',
    'M8 9V6h8v3',
    'M4 13h16',
  ],
  upload: [
    'M12 16V4',
    'm7 9 5-5 5 5',
    'M4 17v3h16v-3',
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
    'M4 17v3h16v-3',
  ],
  trash: [
    'M3 6h18',
    'M8 6V4h8v2',
    'M19 6l-1 14H6L5 6',
  ],
  check: ['m5 13 4 4L19 7'],
  zip: [
    'M5 3h10l5 5v13H5z',
    'M14 3v5h5',
    'M10 10h2M10 13h2M10 16h2',
  ],
  stop: ['M6 6h12v12H6z'],
  arrowRight: ['M5 12h14', 'm13 6 6 6-6 6'],
  arrowLeft: ['M19 12H5', 'm11 6-6 6 6 6'],
  sliders: [
    'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3',
    'M2 14h4M10 8h4M18 16h4',
  ],
  resize: ['M15 3h6v6', 'M9 21H3v-6', 'M21 3l-7 7', 'M3 21l7-7'],
  undo: ['M3 7v6h6', 'M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13'],
  redo: ['M21 7v6h-6', 'M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3L21 13'],
  alert: [
    'M12 9v4',
    'M12 17h.01',
    'M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z',
  ],
  info: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z', 'M12 16v-4', 'M12 8h.01'],
  plus: ['M12 5v14', 'M5 12h14'],
  image: ['M4 4h16v16H4z', 'M9 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z', 'm20 15-5-5L4 20'],
  crop: ['M6 2v14a2 2 0 0 0 2 2h14', 'M18 22V8a2 2 0 0 0-2-2H2'],
  rotateLeft: ['M3 12a9 9 0 1 0 3-6.7L3 8', 'M3 3v5h5'],
  rotateRight: ['M21 12a9 9 0 1 1-3-6.7L21 8', 'M21 3v5h-5'],
  flipH: ['M12 3v18', 'M8 7 3 12l5 5V7Z', 'M16 7l5 5-5 5V7Z'],
  flipV: ['M3 12h18', 'M7 8l5-5 5 5H7Z', 'M7 16l5 5 5-5H7Z'],
  blur: [
    'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z',
    'M8 12h.01M12 8h.01M12 12h.01M12 16h.01M16 12h.01',
  ],
  compare: ['M12 3v18', 'M5 7H3v10h2', 'M19 7h2v10h-2', 'M8 12H5', 'M19 12h-3'],
  close: ['M18 6 6 18', 'M6 6l12 12'],
  search: ['M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z', 'm20 20-3.5-3.5'],
  compress: ['M4 14h6v6', 'M20 10h-6V4', 'M14 10l7-7', 'M3 21l7-7'],
  convert: ['m17 3 4 4-4 4', 'M3 7h18', 'm7 21-4-4 4-4', 'M21 17H3'],
  redact: ['M3 5h18v14H3z', 'M7 10h10v4H7z'],
  metadataOff: ['M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10Z', 'm4 4 16 16'],
  filePdf: ['M6 2h8l5 5v15H6z', 'M14 2v5h5', 'M9 13h6', 'M9 17h4'],
  merge: ['M8 6H4v12h4', 'M16 6h4v12h-4', 'M12 4v16', 'm9 9 3 3-3 3', 'm15 9-3 3 3 3'],
  split: ['M4 12h6', 'M14 12h6', 'M12 3v18', 'm7 9-3 3 3 3', 'm17 9 3 3-3 3'],
  layers: ['m12 3 9 4.5-9 4.5-9-4.5Z', 'm3 12 9 4.5 9-4.5', 'm3 16.5 9 4.5 9-4.5'],
  pen: ['M17 3a2.8 2.8 0 0 1 4 4L7.5 20.5 2 22l1.5-5.5Z', 'm15 5 4 4'],
  scan: ['M4 8V4h4', 'M16 4h4v4', 'M20 16v4h-4', 'M8 20H4v-4', 'M5 12h14'],
  zoomIn: ['M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z', 'm20 20-3.5-3.5', 'M11 8v6', 'M8 11h6'],
  zoomOut: ['M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z', 'm20 20-3.5-3.5', 'M8 11h6'],
  eye: ['M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z', 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z'],
  arrowUp: ['M12 19V5', 'm6 11 6-6 6 6'],
  arrowDown: ['M12 5v14', 'm6 13 6 6 6-6'],
  chevronDown: ['m6 9 6 6 6-6'],
  film: ['M4 4h16v16H4z', 'M8 4v16', 'M16 4v16', 'M4 9h4M16 9h4M4 15h4M16 15h4'],
  music: ['M9 18V6l11-2v12', 'M6 18a3 3 0 1 0 6 0 3 3 0 0 0-6 0Z', 'M17 16a3 3 0 1 0 6 0 3 3 0 0 0-6 0Z'],
  fileText: ['M6 2h8l5 5v15H6z', 'M14 2v5h5', 'M9 12h6', 'M9 16h6', 'M9 8h2'],
  folderZip: ['M3 7h6l2 2h10v11H3z', 'M12 11v6', 'M10 13h4'],
  externalLink: ['M15 3h6v6', 'M10 14 21 3', 'M18 13v6H5V6h6'],
};

export function createIcon(name: IconName, size = 18): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.9');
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
