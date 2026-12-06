export type EggLanguage = 'fr' | 'en';
export type Bilingual = { fr: string; en: string };

export interface LibraryEgg {
  color: string;
  title: Bilingual;
  text: Bilingual;
  hint?: Bilingual;
  special?: 'daily' | 'counter' | 'final';
}

export const DAILY_LINES: Record<EggLanguage, readonly string[]> = {
  fr: [
    'Le meilleur moment pour réviser était hier. Le deuxième meilleur est maintenant.',
    'Une batterie à 1 % est un test de caractère.',
    'Toute prise de courant libre est un miracle local.',
    'Un bon délégué ne dit jamais « je ne sais pas ». Il dit « je me renseigne ».',
    'Le tableau blanc efface tout, sauf le marqueur indélébile.',
    'Il n’y a pas de questions bêtes. Il y a des questions posées cinq minutes avant la fin.',
    'Sauvegarde ton travail. Puis sauvegarde la sauvegarde.',
    'La pause café est une réunion de travail informelle.',
    'Si ça marche, ne touche plus à rien. Si ça ne marche pas, ne le dis à personne.',
    'Dans un travail de groupe, chacun est indispensable. Surtout la veille du rendu.',
    'Le silence d’une salle d’examen est le bruit le plus fort du monde.',
    'Ce qui n’est pas écrit dans le cahier n’a jamais existé.',
    'Un dossier bien rangé est un dossier que l’on retrouve. Une fois sur deux.',
    'Aujourd’hui, le Wi-Fi est ton ami. Demain, qui sait.',
    'Fais confiance à l’entraînement, pas à la chance. Surtout pas à la chance.',
    'Un grand voyage commence par un seul pas. Ou une seule connexion.',
  ],
  en: [
    'The best time to study was yesterday. The second best time is now.',
    'A battery at 1% is a character test.',
    'Every free power outlet is a local miracle.',
    'A good class rep never says “I don’t know”. They say “I’ll look into it”.',
    'The whiteboard erases everything, except the permanent marker.',
    'There are no stupid questions. There are questions asked five minutes before the end.',
    'Save your work. Then save the save.',
    'The coffee break is an informal work meeting.',
    'If it works, touch nothing. If it doesn’t, tell no one.',
    'In group work, everyone is essential. Especially the night before the deadline.',
    'The silence of an exam room is the loudest sound in the world.',
    'What is not written in the notebook never existed.',
    'A well-organised folder is one you can find. Half of the time.',
    'Today, the Wi-Fi is your friend. Tomorrow, who knows.',
    'Trust training, not luck. Especially not luck.',
    'A great journey begins with a single step. Or a single connection.',
  ],
};

export const LIBRARY_EGGS: LibraryEgg[] = [
  {
    color: '#e0644a',
    title: { fr: 'Traité des horaires de dernière minute', en: 'Treatise on Last-Minute Timetables' },
    text: {
      fr: 'Édition 1 : lundi, 8 h.\nÉdition 2 : lundi, 10 h.\nÉdition 3 : finalement mardi.\nÉdition 4 : voir le groupe WhatsApp.',
      en: 'Edition 1: Monday, 8 a.m.\nEdition 2: Monday, 10 a.m.\nEdition 3: actually Tuesday.\nEdition 4: see the group chat.',
    },
    hint: { fr: 'Le prochain livre parle d’un signal qui n’arrive jamais.', en: 'The next book is about a signal that never arrives.' },
  },
  {
    color: '#5a6fd6',
    title: { fr: 'Wi-Fi : mythe ou réalité ?', en: 'Wi-Fi: Myth or Reality?' },
    text: {
      fr: 'Chapitre 1 : le signal est excellent… dans la pièce d’à côté.\nChapitre 2 : la seule prise de courant est occupée.\nChapitre 3 : prier.',
      en: 'Chapter 1: the signal is excellent… in the next room.\nChapter 2: the only power outlet is taken.\nChapter 3: pray.',
    },
    hint: { fr: 'Cherche un livre qui mesure le temps de retard.', en: 'Look for a book that measures lateness.' },
  },
  {
    color: '#d99a2b',
    title: { fr: 'Algorithmique du retard', en: 'Algorithms of Lateness' },
    text: {
      fr: 'Complexité : O(n²), où n est le nombre d’embouteillages.\nPreuve : laissée en exercice au lecteur (qui est en retard).',
      en: 'Complexity: O(n²), where n is the number of traffic jams.\nProof: left as an exercise for the reader (who is running late).',
    },
    hint: { fr: 'Un dictionnaire garde la liste des excuses acceptées.', en: 'A dictionary keeps the list of accepted excuses.' },
  },
  {
    color: '#c43a8a',
    title: { fr: 'Dictionnaire des excuses recevables', en: 'Dictionary of Acceptable Excuses' },
    text: {
      fr: '« Panne de réveil » : refusée.\n« Le taxi est tombé en panne » : à documenter.\n« Mon chien a mangé mon devoir » : l’administration n’a pas de chien et demande une preuve photo.',
      en: '“My alarm broke”: refused.\n“The taxi broke down”: to be documented.\n“My dog ate my homework”: the administration has no dog and requires photo evidence.',
    },
    hint: { fr: 'Cherche un livre qui divise les lecteurs en dix types.', en: 'Look for a book that splits readers into ten types.' },
  },
  {
    color: '#2aa6a0',
    title: { fr: 'Il y a 10 types de lecteurs', en: 'There Are 10 Types of Readers' },
    text: {
      fr: 'Ceux qui comprennent le binaire.\nEt les autres.\n(10 = 2. Si tu as ri, tu as validé le module.)',
      en: 'Those who understand binary.\nAnd the others.\n(10 = 2. If you laughed, you passed the module.)',
    },
    hint: { fr: 'Le suivant change chaque jour. Reviens demain.', en: 'The next one changes every day. Come back tomorrow.' },
  },
  {
    color: '#9a6bd4',
    title: { fr: 'Almanach du lecteur patient', en: 'Almanac of the Patient Reader' },
    text: { fr: 'Citation du jour :', en: 'Quote of the day:' },
    special: 'daily',
    hint: { fr: 'Un autre livre compte tes visites.', en: 'Another book counts your visits.' },
  },
  {
    color: '#8fbf3a',
    title: { fr: 'Livre de visites', en: 'Visitors’ Book' },
    text: { fr: '', en: '' },
    special: 'counter',
    hint: { fr: 'Un délégué a écrit son mode d’emploi quelque part.', en: 'A class rep wrote their own manual somewhere.' },
  },
  {
    color: '#e0a23a',
    title: { fr: 'Le Guide du délégué', en: 'The Class Rep Handbook' },
    text: {
      fr: 'Règle n°1 : répondre « je vais voir avec l’administration ».\nRègle n°2 : relire la règle n°1.\nRègle n°3 : être aussi celui qui apporte les chaises, les rallonges et le café.',
      en: 'Rule 1: answer “I’ll check with the administration”.\nRule 2: reread rule 1.\nRule 3: also be the one who brings the chairs, the extension cords and the coffee.',
    },
    hint: { fr: 'Un chargeur de téléphone raconte sa vie plus loin.', en: 'A phone charger tells its life story further on.' },
  },
  {
    color: '#7a8a99',
    title: { fr: 'Mémoires d’un chargeur de téléphone', en: 'Memoirs of a Phone Charger' },
    text: {
      fr: '3 % à 8 h. 100 % à l’heure du départ.\n1 % pendant l’examen.\nPersonne ne me dit merci. Tout le monde me cherche.',
      en: '3% at 8 a.m. 100% at closing time.\n1% during the exam.\nNobody thanks me. Everybody looks for me.',
    },
    hint: { fr: 'On murmure qu’il existe une note parfaite. Cherche sa légende.', en: 'Rumour has it a perfect score exists. Look for its legend.' },
  },
  {
    color: '#c8a64a',
    title: { fr: 'Le 20/20 : histoire d’une légende', en: 'The Perfect Score: Story of a Legend' },
    text: {
      fr: 'Tout le monde en a entendu parler.\nUn professeur jure l’avoir vu en 1998.\nAucune photo n’existe.',
      en: 'Everyone has heard of it.\nA professor swears to have seen one in 1998.\nNo photo exists.',
    },
    hint: { fr: 'Un livre prétend te guider dans cette salle.', en: 'One book claims to guide you around this room.' },
  },
  {
    color: '#4a9a6a',
    title: { fr: 'Guide de la bibliothèque (très utile)', en: 'Guide to the Library (Very Useful)' },
    text: {
      fr: 'Vous êtes ici.\nPartout, en fait : c’est une bibliothèque.\nLa sortie est la porte par laquelle vous êtes entré (voir page 1).',
      en: 'You are here.\nEverywhere, actually: it’s a library.\nThe exit is the door you came in through (see page 1).',
    },
    hint: { fr: 'Le dernier livre est tout noir. Il ne s’ouvre que si tu as trouvé tous les autres.', en: 'The last book is all black. It only opens once you have found all the others.' },
  },
  {
    color: '#1c1c1c',
    title: { fr: 'NE PAS OUVRIR', en: 'DO NOT OPEN' },
    text: { fr: '', en: '' },
    special: 'final',
  },
];

export interface EggState {
  found: ReadonlySet<number>;
  opens: number;
  date: Date;
}

export interface EggView {
  number: number;
  total: number;
  found: number;
  title: string;
  lines: string[];
  hint: string | null;
  unlocked: boolean;
}

export function dailyIndex(date: Date, size: number): number {
  const day = Math.floor((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(2024, 0, 1)) / 86_400_000);
  return ((day % size) + size) % size;
}

export function dailyLine(date: Date, language: EggLanguage): string {
  const pool = DAILY_LINES[language];
  return pool[dailyIndex(date, pool.length)];
}

export function counterLines(opens: number, language: EggLanguage): string[] {
  const fr = language === 'fr';
  if (opens <= 1) return [fr ? 'Première ouverture. Enchanté.' : 'First opening. Pleased to meet you.'];
  if (opens === 2) return [fr ? 'Tu reviens. J’aime les lecteurs fidèles.' : 'You’re back. I like loyal readers.'];
  if (opens === 3) return [fr ? 'Troisième fois. Tu cherches quelque chose ? Moi, je ne bouge pas.' : 'Third time. Looking for something? I’m not going anywhere.'];
  if (opens < 7) return [fr ? `Ouverture n°${opens}. Tu sais que je ne change pas ?` : `Opening no. ${opens}. You know I don’t change, right?`];
  if (opens < 10) return [fr ? `${opens} ouvertures. À ce stade, on peut se tutoyer. Ah, on se tutoie déjà.` : `${opens} openings. At this point we can be on first-name terms. Oh, we already are.`];
  return [
    fr ? `Ouverture n°${opens}.` : `Opening no. ${opens}.`,
    fr ? 'Je te propose de lire un vrai cours. Ils sont sur le mur du fond.' : 'May I suggest reading an actual course? They are on the back wall.',
  ];
}

function finalLines(remaining: number, total: number, language: EggLanguage): string[] {
  const fr = language === 'fr';
  if (remaining > 0) {
    return [
      fr ? 'Je t’avais dit de ne pas ouvrir.' : 'I told you not to open it.',
      fr ? `Il te reste ${remaining} livre${remaining > 1 ? 's' : ''} mystère${remaining > 1 ? 's' : ''} à trouver avant que je m’ouvre.` : `You still have ${remaining} mystery book${remaining > 1 ? 's' : ''} to find before I open.`,
    ];
  }
  return [
    fr ? `Bravo. Tu as trouvé les ${total} livres mystères.` : `Well done. You found all ${total} mystery books.`,
    fr ? 'Cette bibliothèque a été bâtie par un délégué, beaucoup de café et trop de nuits blanches.' : 'This library was built by a class rep, a lot of coffee and too many sleepless nights.',
    fr ? 'Diplôme officieux de l’Explorateur des archives de l’ALI.' : 'Unofficial diploma of Explorer of the ALI archives.',
    fr ? 'Ctrl+Z est impossible. Garde simplement ce souvenir.' : 'Ctrl+Z is not possible. Just keep this memory.',
  ];
}

export function eggView(index: number, language: EggLanguage, state: EggState): EggView {
  const egg = LIBRARY_EGGS[index];
  const total = LIBRARY_EGGS.length;
  const others = [...state.found].filter((value) => value !== index && value >= 0 && value < total).length;
  let lines = egg.text[language] === '' ? [] : egg.text[language].split('\n');
  let unlocked = true;
  if (egg.special === 'daily') lines = [...lines, dailyLine(state.date, language)];
  else if (egg.special === 'counter') lines = counterLines(state.opens, language);
  else if (egg.special === 'final') {
    const remaining = total - 1 - others;
    unlocked = remaining <= 0;
    lines = finalLines(Math.max(0, remaining), total, language);
  }
  const found = others + (unlocked ? 1 : 0);
  return { number: index + 1, total, found, title: egg.title[language], lines, hint: egg.hint ? egg.hint[language] : null, unlocked };
}
