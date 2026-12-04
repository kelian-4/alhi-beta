export interface LibraryEgg {
  color: string;
  title: { fr: string; en: string };
  text: { fr: string; en: string };
}

export const LIBRARY_EGGS: LibraryEgg[] = [
  {
    color: '#c43a8a',
    title: { fr: 'Réussir ses partiels sans réviser', en: 'Passing Exams Without Studying' },
    text: {
      fr: 'Chapitre 1 : page blanche.\nChapitre 2 : page blanche.\nConclusion : il fallait réviser.',
      en: 'Chapter 1: blank page.\nChapter 2: blank page.\nConclusion: you should have studied.',
    },
  },
  {
    color: '#2aa6a0',
    title: { fr: 'Le Guide du délégué', en: 'The Class Rep Handbook' },
    text: {
      fr: 'Règle n°1 : répondre « je vais voir avec l’administration ».\nRègle n°2 : voir la règle n°1.',
      en: 'Rule 1: answer “I’ll check with the administration”.\nRule 2: see rule 1.',
    },
  },
  {
    color: '#d99a2b',
    title: { fr: 'Mémoires d’un étudiant en retard', en: 'Memoirs of a Late Student' },
    text: {
      fr: 'Il arrive toujours à la seconde où la porte se ferme.\nLe cours, lui, a commencé sans lui.',
      en: 'He always arrives the second the door closes.\nThe lecture, of course, started without him.',
    },
  },
  {
    color: '#5a6fd6',
    title: { fr: 'Wi-Fi : mythe ou réalité ?', en: 'Wi-Fi: Myth or Reality?' },
    text: {
      fr: 'Erreur 404 : la connexion est introuvable.\nEssayez de vous rapprocher du routeur. Puis de prier.',
      en: 'Error 404: connection not found.\nTry moving closer to the router. Then pray.',
    },
  },
  {
    color: '#8fbf3a',
    title: { fr: 'Le 20/20 : histoire d’une légende', en: 'The Perfect Score: Story of a Legend' },
    text: {
      fr: 'Tout le monde en a entendu parler.\nPersonne n’a jamais rencontré quelqu’un qui l’a eu.',
      en: 'Everyone has heard of it.\nNobody has ever met someone who got one.',
    },
  },
  {
    color: '#e0644a',
    title: { fr: 'Introduction à la procrastination', en: 'Introduction to Procrastination' },
    text: {
      fr: 'Ce livre sera lu demain.\nOu après-demain. Le temps de finir le café.',
      en: 'This book will be read tomorrow.\nOr the day after. Right after this coffee.',
    },
  },
  {
    color: '#9a6bd4',
    title: { fr: 'Ctrl+Z pour la vie', en: 'Ctrl+Z for Life' },
    text: {
      fr: 'Annuler la dernière phrase prononcée devant la directrice : impossible.\nVersion d’essai : 3 annulations.',
      en: 'Undoing the last sentence said in front of the director: not possible.\nTrial version: 3 undos.',
    },
  },
  {
    color: '#222222',
    title: { fr: 'NE PAS OUVRIR', en: 'DO NOT OPEN' },
    text: {
      fr: 'Je t’avais dit de ne pas ouvrir.\nBravo, tu as trouvé le dernier livre. Cette bibliothèque a été bâtie par un délégué, beaucoup de café et trop de nuits blanches.',
      en: 'I told you not to open it.\nWell done, you found the last book. This library was built by a class rep, a lot of coffee and too many sleepless nights.',
    },
  },
];
