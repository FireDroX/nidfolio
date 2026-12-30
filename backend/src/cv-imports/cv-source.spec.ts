import { CvSource } from './cv-source.js';

const source = new CvSource(
  `Étudiante à l'IUT d’Orsay, Lycée Exemple - Lille (2024 - 2026)
Compétences : C++, C#, JavaScript, Django, Node.js
Je recherche une alternance. Tel 0620250000`,
  [
    'github.com/camille',
    'http://www.Example.com/Portfolio/',
    'https://example.org/a?b=1#c',
    'https://example.net:8443',
    'ftp://files.example.com',
    'mailto:camille@example.com',
    'https://user:secret@private.example.com',
    'https://exemple.com/back\\slash y',
    `https://long.example.com/${'é'.repeat(100)}`,
  ],
);

describe('CvSource', () => {
  it.each([
    'IUT',
    'Orsay',
    'etudiante',
    "l’IUT d'Orsay",
    'C++',
    'c#',
    'Node.js',
    'Lycée Exemple',
  ])('finds %j in the CV', (name) => {
    expect(source.mentions(name)).toBe(true);
  });

  it.each(['C', 'Go', 'Java', 'Script', 'Exemple Lyon', '', '—'])(
    'does not find %j in the CV',
    (name) => {
      expect(source.mentions(name)).toBe(false);
    },
  );

  it('asks for every part of a composite value', () => {
    for (const value of [
      'Lycée Exemple, Lille',
      'Lille · IUT | Orsay',
      'Lycée Exemple (Lille) – Orsay',
    ]) {
      expect(source.mentionsParts(value)).toBe(true);
    }
    for (const value of ['Lycée Exemple, Lyon', 'IUT (Paris)', ',', '']) {
      expect(source.mentionsParts(value)).toBe(false);
    }
  });

  it('knows the years written with no digit next to them', () => {
    expect(source.mentionsYears('de 2024 à 2026-01-01, 200 abonnés')).toBe(
      true,
    );
    for (const text of ['2025', '2062', 'depuis 2024, avant 2019']) {
      expect(source.mentionsYears(text)).toBe(false);
    }
  });

  it.each([
    ['https://github.com/camille', 'https://github.com/camille'],
    ['http://www.GITHUB.com/camille/', 'https://github.com/camille'],
    ['github.com/camille', 'https://github.com/camille'],
    ['https://example.com/Portfolio', 'https://www.example.com/Portfolio/'],
    ['example.org/a?b=1#c', 'https://example.org/a?b=1#c'],
    ['example.net:8443', 'https://example.net:8443/'],
  ])('proposes %j as the server read it', (address, expected) => {
    expect(source.findLink(address)).toBe(expected);
  });

  it.each([
    'https://github.com/Camille',
    'https://github.com/camille/repo',
    'https://github.com/camille?tab=repositories',
    'https://github.com/camille#top',
    'https://github.com:444/camille',
    'https://gist.github.com/camille',
    'https://someone@github.com/camille',
    'https://example.net',
    'ftp://files.example.com',
    'mailto:camille@example.com',
    'https://private.example.com',
    `https://long.example.com/${'é'.repeat(100)}`,
    'javascript:alert(1)',
    '',
    null,
    12,
  ])('never proposes %j', (address) => {
    expect(source.findLink(address)).toBeNull();
  });

  it.each([
    'Je cherche un stage',
    'À la recherche, je RECHERCHE une alternance',
    "J'aimerais trouver des missions",
    'cherche mon premier emploi',
    'Looking for an internship',
    'Seeking a junior role',
    'Envie de chercher un stage',
    'Je cherche activement un stage',
    "À la recherche d'un stage",
    'À la recherche d’un stage',
    'En recherche de stage',
    'Recherche stage de 3 mois',
    'recherche alternance',
    'Recherche d’alternance',
    'À la recherche\td’une alternance',
  ])('sees that %j asks for something', (text) => {
    expect(new CvSource(text, []).seeksSomething).toBe(true);
  });

  it.each([
    'Chercheuse en biologie',
    'Recherche documentaire',
    'un stage',
    'Stage en laboratoire de recherche',
    'Projet de recherche en IA',
    'Assistant de recherche\nStage de 6 mois',
  ])('sees no request in %j', (text) => {
    expect(new CvSource(text, []).seeksSomething).toBe(false);
  });

  it('reads words separated by a tab as two words', () => {
    const columns = new CvSource('Java\tPython', []);
    expect(columns.mentions('Java')).toBe(true);
    expect(columns.mentions('Python')).toBe(true);
    expect(columns.mentions('JavaPython')).toBe(false);
  });
});
