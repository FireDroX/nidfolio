import { toCvFileName } from './cv-file-name.js';

describe('toCvFileName', () => {
  it.each([
    ['Prénom Nom', 'cv-prenom-nom.pdf'],
    ["Zoé d'Alançon-Lœuvre", 'cv-zoe-d-alancon-loeuvre.pdf'],
    ['Ada "the" <Lovelace>\r\n; x=1', 'cv-ada-the-lovelace-x-1.pdf'],
    ['Игорь Петров', 'cv-ada-l.pdf'],
    ['!!!', 'cv-ada-l.pdf'],
  ])('names the CV of %j %s', (displayName, fileName) => {
    expect(toCvFileName({ displayName, username: 'ada-l' })).toBe(fileName);
  });
});
