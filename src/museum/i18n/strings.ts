import { language, type Language } from './language';

const fr = {
  language: {
    group: 'Langue',
  },
  entry: {
    title: 'Archive ALI',
    lead: 'Un hall, une porte par promotion. Ouvrez une porte pour entrer dans la promotion : une salle par filière, puis la direction.',
    stepsDesktop: [
      'Cliquez sur « Entrer » : la souris se verrouille pour regarder autour de vous.',
      'Avancez avec <kbd>Z</kbd> <kbd>Q</kbd> <kbd>S</kbd> <kbd>D</kbd> (ou <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd>) ou les flèches.',
      'Approchez-vous d’une porte et cliquez dessus pour l’ouvrir, puis franchissez-la.',
      'Approchez-vous d’un cadre pour lire la fiche, cliquez dessus pour le voir de plus près.',
      '<kbd>Échap</kbd> libère la souris, <kbd>M</kbd> ouvre le plan de la salle.',
    ],
    stepsTouch: [
      'Glissez le doigt à gauche de l’écran pour avancer.',
      'Glissez à droite pour regarder autour de vous.',
      'Touchez une porte proche pour l’ouvrir, puis franchissez-la.',
      'Touchez un cadre proche pour lire la fiche et le voir de plus près.',
    ],
    loading: 'Préparation du hall',
    loadingButton: 'Chargement…',
    enter: 'Entrer',
    help: 'Instructions',
  },
  door: {
    back: '‹ Retour au hall',
    open: 'Cliquez pour ouvrir la porte',
    empty: 'Cette promotion ne contient encore personne à présenter.',
  },
  library: {
    name: 'Bibliothèque',
    open: 'Cliquez pour ouvrir ce livre',
    close: 'Fermer',
    course: 'Cours',
    secret: 'Livre mystère',
    secretNumber: (index: number, total: number) => `Livre mystère n°${index} sur ${total}`,
    secretsFound: (found: number, total: number) => `Secrets trouvés : ${found} sur ${total}`,
    hint: 'Indice :',
    promotion: 'Promotion',
    hours: 'Volume horaire',
    hoursValue: (hours: number) => `${hours} h`,
    supports: 'Supports de cours',
    noSupport: 'Aucun support pour le moment.',
    openSupport: (name: string) => `Ouvrir ${name}`,
  },
  hall: {
    caption: 'Hall des promotions',
  },
  room: {
    caption: (index: number, total: number, title: string) => `Salle ${index} sur ${total} · ${title}`,
    previousSign: (index: number, title: string) => `‹ Salle ${index} · ${title}`,
    nextSign: (index: number, title: string) => `Salle ${index} · ${title} ›`,
    map: 'Plan de la salle',
    expandMap: 'Agrandir le plan',
    closeMap: '✕ Fermer',
    closeMapLabel: 'Fermer le plan',
    groupPhoto: (name: string) => `Photo de groupe · ${name}`,
    works: 'Les cadres de cette salle',
    you: 'Vous êtes ici',
    rope: 'Cordon',
    mapKeys: '<kbd>M</kbd> ou <kbd>Échap</kbd> pour fermer',
  },
  artwork: {
    unknownArtist: 'Non renseigné',
  },
  card: {
    label: 'Fiche',
    more: 'Tout lire',
    less: 'Réduire',
    enterKey: 'Entrée',
    view: '⤢ Voir de plus près',
    image: (source: string) => `Image : ${source} ↗`,
  },
  aim: {
    viewNear: 'Cliquez pour voir de plus près',
  },
  viewer: {
    label: 'Vue rapprochée',
    tooFar: 'Approchez-vous du cordon devant le cadre pour le voir de plus près',
    zoomOut: 'Réduire',
    zoomIn: 'Agrandir',
    close: '✕ Fermer',
    showInfo: 'Afficher la fiche',
    hideInfo: 'Masquer la fiche',
    touchHint: 'Pincez pour agrandir · glissez pour vous déplacer · touchez deux fois pour zoomer',
    desktopHint: 'Molette pour agrandir · glissez pour vous déplacer · double-clic pour zoomer · Échap pour quitter',
  },
};

export type Strings = typeof fr;

const en: Strings = {
  language: {
    group: 'Language',
  },
  entry: {
    title: 'ALI Archive',
    lead: 'A hall, one door per class. Open a door to enter a class: one room per programme, then the administration.',
    stepsDesktop: [
      'Click “Enter”: the mouse locks so you can look around.',
      'Move with <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> (<kbd>Z</kbd> <kbd>Q</kbd> <kbd>S</kbd> <kbd>D</kbd> on a French keyboard) or the arrow keys.',
      'Walk up to a door and click it to open it, then walk through.',
      'Walk up to a frame to read the profile, click it to take a closer look.',
      '<kbd>Esc</kbd> frees the mouse, <kbd>M</kbd> opens the room map.',
    ],
    stepsTouch: [
      'Drag on the left of the screen to walk.',
      'Drag on the right to look around.',
      'Tap a nearby door to open it, then walk through.',
      'Tap a nearby frame to read the profile and take a closer look.',
    ],
    loading: 'Preparing the hall',
    loadingButton: 'Loading…',
    enter: 'Enter',
    help: 'Instructions',
  },
  door: {
    back: '‹ Back to the hall',
    open: 'Click to open the door',
    empty: 'This class has nobody to present yet.',
  },
  library: {
    name: 'Library',
    open: 'Click to open this book',
    close: 'Close',
    course: 'Course',
    secret: 'Mystery book',
    secretNumber: (index, total) => `Mystery book ${index} of ${total}`,
    secretsFound: (found, total) => `Secrets found: ${found} of ${total}`,
    hint: 'Hint:',
    promotion: 'Class',
    hours: 'Hours',
    hoursValue: (hours: number) => `${hours} h`,
    supports: 'Course materials',
    noSupport: 'No material yet.',
    openSupport: (name: string) => `Open ${name}`,
  },
  hall: {
    caption: 'Hall of the classes',
  },
  room: {
    caption: (index, total, title) => `Room ${index} of ${total} · ${title}`,
    previousSign: (index, title) => `‹ Room ${index} · ${title}`,
    nextSign: (index, title) => `Room ${index} · ${title} ›`,
    map: 'Room map',
    expandMap: 'Enlarge the map',
    closeMap: '✕ Close',
    closeMapLabel: 'Close the map',
    groupPhoto: (name) => `Group photo · ${name}`,
    works: 'Frames in this room',
    you: 'You are here',
    rope: 'Rope',
    mapKeys: '<kbd>M</kbd> or <kbd>Esc</kbd> to close',
  },
  artwork: {
    unknownArtist: 'Not provided',
  },
  card: {
    label: 'Profile',
    more: 'Read more',
    less: 'Show less',
    enterKey: 'Enter',
    view: '⤢ Take a closer look',
    image: (source) => `Image: ${source} ↗`,
  },
  aim: {
    viewNear: 'Click to take a closer look',
  },
  viewer: {
    label: 'Close-up view',
    tooFar: 'Walk up to the rope in front of the frame to take a closer look',
    zoomOut: 'Zoom out',
    zoomIn: 'Zoom in',
    close: '✕ Close',
    showInfo: 'Show the profile',
    hideInfo: 'Hide the profile',
    touchHint: 'Pinch to zoom · drag to move around · double-tap to zoom in',
    desktopHint: 'Scroll to zoom · drag to move around · double-click to zoom in · Esc to exit',
  },
};

const STRINGS: Record<Language, Strings> = { fr, en };

export function t(): Strings {
  return STRINGS[language()];
}
