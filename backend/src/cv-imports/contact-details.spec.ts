import { extractContactDetails } from './contact-details.js';

const find = (text: string, urls: string[] = []) =>
  extractContactDetails(text, urls);

describe('extractContactDetails', () => {
  describe('links', () => {
    it.each([
      ['https://example.org/a?b=1#c', 'https://example.org/a?b=1#c'],
      ['www.exemple.fr/cv', 'https://www.exemple.fr/cv'],
      ['github.com/jdupont', 'https://github.com/jdupont'],
      ['GitLab.com/jdupont', 'https://gitlab.com/jdupont'],
      ['linkedin.com/in/jdupont', 'https://linkedin.com/in/jdupont'],
      ['fr.linkedin.com/in/jdupont', 'https://fr.linkedin.com/in/jdupont'],
      ['jdupont.github.io', 'https://jdupont.github.io/'],
      ['behance.net/jdupont', 'https://behance.net/jdupont'],
      ['dribbble.com/jdupont', 'https://dribbble.com/jdupont'],
    ])('lists %s apart', (written, link) => {
      expect(find(`Voir (${written}), merci.`)).toMatchObject({
        text: 'Voir (), merci.',
        links: [link],
      });
    });

    it.each([
      'Node.js, Socket.io, ASP.NET/C#, Vue.js et D3.js',
      'mon-site.fr et github.company',
      'Java/Spring, B.A.-ba, e.g. tests',
    ])('keeps %s in the text', (text) => {
      expect(find(text)).toMatchObject({ text, links: [] });
    });

    it('adds the links of the annotations and removes their visible address', () => {
      expect(
        find('Portfolio : Jdupont.dev/ et jdupont.dev/blog\nSocket.IO', [
          'https://www.jdupont.dev/',
          'https://github.com/jdupont',
          'mailto:x@example.org',
          'tel:+33612345678',
        ]),
      ).toMatchObject({
        text: 'Portfolio : et jdupont.dev/blog\nSocket.IO',
        links: ['https://www.jdupont.dev/', 'https://github.com/jdupont'],
      });
    });

    it.each([
      ['JDupont.DEV', ''],
      ['HTTPS://www.jdupont.dev/', ''],
      ['ht\ntp\ns://\nwww.\njdu\npont.dev\n/', ''],
      ['(jdupont.dev).', '().'],
      ['jdupont.dev\n/blog', '/blog'],
      ['https://jdupont.dev jdupont.dev', ''],
      ['xjdupont.dev', 'xjdupont.dev'],
      ['a.jdupont.dev', 'a.jdupont.dev'],
      ['jdupont.dev.br', 'jdupont.dev.br'],
      ['jdupont.devs', 'jdupont.devs'],
      ['jdupont\n\n.dev', 'jdupont\n\n.dev'],
    ])('removes the linked address from %j', (written, text) => {
      expect(find(written, ['https://jdupont.dev/']).text).toBe(text);
    });

    it('lists an address once, however it is written', () => {
      expect(
        find('github.com/jdupont https://www.github.com/jdupont/', [
          'https://github.com/jdupont',
        ]).links,
      ).toEqual(['https://github.com/jdupont']);
    });

    it('removes a link with credentials without listing it', () => {
      expect(
        find('Démo https://admin:secret@example.org/x ici', [
          'https://admin:secret@example.org/y',
        ]),
      ).toMatchObject({ text: 'Démo ici', links: [], email: null });
    });

    it('lists 20 links at most and removes them all', () => {
      const written = Array.from(
        { length: 25 },
        (_, index) => `github.com/p${index}`,
      );
      const { text, links } = find(`a ${written.join(' ')} b`);
      expect(text).toBe('a b');
      expect(links).toHaveLength(20);
    });

    it('does not list an endless link', () => {
      expect(find(`a https://example.org/${'x'.repeat(3000)} b`)).toMatchObject(
        { text: 'a b', links: [] },
      );
    });
  });

  describe('e-mails', () => {
    it('removes every address and keeps the first one', () => {
      expect(
        find(
          "Écrire à jean.dupont+cv@exemple.fr. Ou à zoé_o'brien@école.example.org !",
        ),
      ).toMatchObject({
        text: 'Écrire à . Ou à !',
        email: 'jean.dupont+cv@exemple.fr',
        links: [],
      });
    });

    it('reads an address cut after the @', () => {
      expect(find('jean@\nexemple.fr et zoe@ exemple.fr')).toMatchObject({
        text: 'et',
        email: 'jean@exemple.fr',
      });
    });

    it.each(['jean@github.com', 'jean@ github.com', 'jean@\ngithub.com'])(
      'does not take the known host of %j for a link',
      (written) => {
        expect(find(written)).toMatchObject({
          text: '',
          email: 'jean@github.com',
          links: [],
        });
      },
    );

    it('falls back on the first mailto link', () => {
      expect(
        find('Me contacter', [
          'mailto:%E2%80%8Bjean%40exemple.fr?subject=Stage',
          'mailto:zoe@exemple.fr',
        ]).email,
      ).toBe('jean@exemple.fr');
      expect(
        find('Me contacter', ['mailto:%', 'mailto:nobody']).email,
      ).toBeNull();
    });
  });

  describe('phones', () => {
    it.each([
      '06 12 34 56 78',
      '06.12.34.56.78',
      '06-12-34-56-78',
      '0612345678',
      '01 23 45 67 89',
      '(01) 23 45 67 89',
      '+33 6 12 34 56 78',
      '+33 (0)6 12 34 56 78',
      '+33(0)612345678',
      '0033 6 12 34 56 78',
      '+44 20 7946 0958',
      '+44 1697 73999',
      '+1 (555) 123-4567',
      '(555) 123-4567',
      '555-123-4567',
      '555.123.4567',
      '555 123 4567',
      '212-555-0198',
      '1-555-123-4567',
      '1 555.123.4567',
      '+1 555 123 4567',
      '001 555 123 4567',
      '+32 470 12 34 56',
      '020 7946 0958',
      '(020) 7946 0958',
      '0161 496 0000',
      '07911 123456',
      '07911123456',
      '0800 123 456',
      '06/12/34/56/78',
      '06\u201112\u201134\u201156\u201178',
      '06\u201312\u201334\u201356\u201378',
      '06\u201012\u201034\u201056\u201078',
      '555\u2011123\u20114567',
      '(555) 123\u20134567',
      '(+33) 6 12 34 56 78',
      '(+33)612345678',
      '(+33) (0)6 12 34 56 78',
      '(0033) 6 12 34 56 78',
      '(+44) 20 7946 0958',
      '(+1) 555 123 4567',
      '(+32) 470 12 34 56',
    ])('removes %s', (number) => {
      expect(find(`Tél : ${number}.`)).toMatchObject({
        text: 'Tél : .',
        phone: number,
      });
    });

    it.each([
      '2019-2023',
      '2018 2019 2020 2021',
      '01/09/2020 - 30/06/2023',
      '01.09.2020 30.06.2023',
      '01.09.2020 - 30.06.2023',
      '09 2019 - 12 2021',
      '09-2019 - 12-2021',
      '2019.01 - 2020.05.12',
      '2020-09-01 - 2023-06-30',
      '(01.09.2020 30.06.2023)',
      '(09 2019 - 12 2021)',
      'Promo 2024, 1500 utilisateurs, 12 000 000 €',
      'ISO 27001, ISO 9001 2015',
      '+10 000 000 utilisateurs',
      '+100 000 000',
      '+1 000 000 000 de vues',
      '00 100 000 000',
      '+33 100 000',
      '155-123-4567',
      '555-123 4567',
      '555-123-45678',
      '4-555-123-4567',
      '4.555.123.4567',
      '4 555 123 4567',
      '2019 555 123 4567',
      '2019\u20132023',
      '09/2019 \u2013 12/2021',
      '01/09/2020 \u2013 30/06/2023',
      '01.09.2020 \u2013 30.06.2023',
      '01/09/2020\u201330/06/2023',
      '09 2019 \u2013 12 2021',
      '2020\u201109\u201101 \u2013 2023\u201106\u201130',
      'TOEIC 945/990 - 09/2019',
    ])('keeps %s', (text) => {
      expect(find(text)).toMatchObject({ text, phone: null });
    });

    it.each([
      ['Austin, TX 78701', '555-123-4567'],
      ['Austin, TX 78701', '555.123.4567'],
      ['Austin, TX 78701', '1-555-123-4567'],
      ['Austin, TX 78701', '1 555-123-4567'],
    ])('removes a number after %s written %s', (before, number) => {
      expect(find(`${before} ${number}`)).toMatchObject({
        text: before,
        phone: number,
      });
    });

    it.each([
      ['Nice 06000', '06 39 98 12 34'],
      ['Nice 06000', '06.39.98.12.34'],
      ['Nice 06000', '0639981234'],
      ['Nice 06000', '06/39/98/12/34'],
      ['Nice 06000', '(01) 23 45 67 89'],
      ['Nice 06000', '+33 6 39 98 12 34'],
      ['Nice 06000', '0033 6 39 98 12 34'],
      ['Nice 06000', '07700 900456'],
      ['Boston, MA 02115', '617-555-0143'],
      ['Boston, MA 02115', '617.555.0143'],
      ['Boston, MA 02115', '617 555 0143'],
      ['Boston, MA 02115', '1-617-555-0143'],
      ['Boston, MA 02115', '1 617 555 0143'],
      ['Boston, MA 02115', '(617) 555-0143'],
      ['Boston, MA 02115', '+1 617 555 0143'],
      ['San Juan, PR 00901', '787-555-0143'],
      ['Austin, TX 78701', '555 123 4567'],
    ])('keeps the postcode of %s before %s', (before, number) => {
      expect(find(`${before} ${number}`)).toMatchObject({
        text: before,
        phone: number,
      });
    });

    it.each(['Nice 06000 -', 'Nice 06000 \u2013'])(
      'keeps the postcode and the dash of %s before a number',
      (before) => {
        expect(find(`${before} 06 39 98 12 34`)).toMatchObject({
          text: before,
          phone: '06 39 98 12 34',
        });
      },
    );

    it('removes a wrapped number written after a postcode', () => {
      expect(find('Nice 06000 06 39 98\n12 34')).toMatchObject({
        text: 'Nice 06000',
        phone: '06 39 98 12 34',
      });
    });

    it('removes two dashed numbers separated by a space', () => {
      expect(find('555-123-4567 212-555-0198')).toMatchObject({
        text: '',
        phone: '555-123-4567',
      });
    });

    it('removes a number followed by a year', () => {
      expect(find('06 12 34 56 78 2019-2023')).toMatchObject({
        text: '2019-2023',
        phone: '06 12 34 56 78',
      });
    });

    it('removes every number and keeps the first one', () => {
      expect(find('06 12 34 56 78 / +33 7 00 00 00 00')).toMatchObject({
        text: '/',
        phone: '06 12 34 56 78',
      });
    });

    it('falls back on the first tel link', () => {
      expect(
        find('Appeler', ['tel:%20abc', 'tel:+33%206%2012%2034%2056%2078'])
          .phone,
      ).toBe('+33 6 12 34 56 78');
    });
  });

  describe('phones next to other digits or symbols', () => {
    const NUMBERS = [
      '06 39 98 12 34',
      '06.39.98.12.34',
      '0639981234',
      '07700 900456',
      '020 7946 0958',
      '(555) 123-4567',
      '555-123-4567',
      '+1 555 123 4567',
      '+33 6 39 98 12 34',
      '+33 (0)6 39 98 12 34',
      '0033 6 39 98 12 34',
      '+44 7700 900456',
      '+44 20 7946 0958',
    ];
    const SPACED_AMERICAN = '555 123 4567';
    const GLUED = [
      'Bac+2',
      'Bac+3',
      'Bac+5',
      'Bac +5',
      'Bac + 5',
      'niveau +3',
      'Bac+5/6',
      'C++',
      'C++17',
      'B2',
      'M1',
      'TOEIC 945/990',
      'Permis B',
      '75011 Paris',
      '24 ans',
      '100 %',
      '3e année',
    ];
    const ALONE = ['TOEIC 945', 'Python 3', '2019 - 2023', '09 2024', '(2)'];
    const read = (written: string, urls: string[] = []) => {
      const { text, phone } = find(written, urls);
      return {
        text: text.replace(/\n+/g, '\n').replace(/^- | -(?=\n)/g, ''),
        phone,
      };
    };

    it.each([...GLUED, ...ALONE])('keeps %s before a number', (words) => {
      for (const number of NUMBERS) {
        for (const gap of [' ', ' - ', '\n']) {
          expect(read(`${words}${gap}${number}\nLangues`)).toEqual({
            text: `${words}\nLangues`,
            phone: number,
          });
        }
      }
    });

    it.each([...GLUED, ...ALONE])('keeps %s after a number', (words) => {
      for (const number of [...NUMBERS, SPACED_AMERICAN]) {
        for (const gap of [' ', ' - ', '\n']) {
          expect(read(`${number}${gap}${words}`)).toEqual({
            text: words,
            phone: number,
          });
        }
      }
    });

    it.each(GLUED)('finds a spaced American number after %s', (words) => {
      for (const gap of [' ', '\n']) {
        expect(find(`${words}${gap}${SPACED_AMERICAN}`)).toMatchObject({
          text: words,
          phone: SPACED_AMERICAN,
        });
      }
    });

    it.each(ALONE.slice(0, 3))(
      'finds a spaced American number on the line after %s',
      (words) => {
        expect(find(`${words}\n${SPACED_AMERICAN}`)).toMatchObject({
          text: words,
          phone: SPACED_AMERICAN,
        });
      },
    );

    it.each([
      ['06 39 98\n12 34', '06 39 98 12 34'],
      ['07700\n900456', '07700 900456'],
      ['555 123\n4567', '555 123 4567'],
      ['+33 6 39 98\n12 34', '+33 6 39 98 12 34'],
      ['+44 7700\n900456', '+44 7700 900456'],
    ])('keeps the words before the wrapped number %j', (written, phone) => {
      for (const words of GLUED) {
        for (const gap of [' ', '\n']) {
          expect(read(`${words}${gap}${written}\n24 ans`)).toEqual({
            text: `${words}\n24 ans`,
            phone,
          });
        }
      }
    });

    it('never starts an international number after a letter', () => {
      expect(find('Bac+1 555 123 4567')).toMatchObject({
        text: 'Bac+1',
        phone: '555 123 4567',
      });
      expect(find('Bac+33 6 39 98 12 34').phone).toBeNull();
    });

    it('does not take +7 for a country code before a national number', () => {
      expect(find('niveau +7 06 39 98 12 34')).toMatchObject({
        text: 'niveau +7',
        phone: '06 39 98 12 34',
      });
      expect(find('+7 912 345 67 89').phone).toBe('+7 912 345 67 89');
    });

    it.each([
      ['Bac+5', '06 39 98 12 34', 'tel:+33639981234'],
      ['Bac+1', '555 123 4567', 'tel:+15551234567'],
      ['Master 1', '555 123 4567', 'tel:+15551234567'],
    ])('keeps %s on the line before the linked %s', (words, number, url) => {
      expect(read(`${words}\n${number}\nLangues`, [url])).toEqual({
        text: `${words}\nLangues`,
        phone: number,
      });
    });
  });

  describe('wrapped on two lines', () => {
    it.each([
      [
        'jean-\nbaptiste.exemple@example.com',
        'jean-baptiste.exemple@example.com',
      ],
      [
        'marie.exemplaire.fictive\n@example.com',
        'marie.exemplaire.fictive@example.com',
      ],
      ['jane@exam\nple.com', 'jane@example.com'],
      ['jane@example\n.com', 'jane@example.com'],
      ['jane@example.\ncom', 'jane@example.com'],
      ['jane@example.co.\nuk', 'jane@example.co.uk'],
      ['jane@my-\ncompany.example.com', 'jane@my-company.example.com'],
      [
        '12+jane@users.noreply.\ngithub.com',
        '12+jane@users.noreply.github.com',
      ],
    ])('reads the e-mail of %j', (written, email) => {
      expect(find(`Contact :\n${written}\nLangues`)).toMatchObject({
        text: 'Contact :\n\nLangues',
        email,
        links: [],
      });
    });

    it.each([
      [
        'Disponible immédiatement.\njane@example.com',
        'Disponible immédiatement.',
      ],
      ['Contact -\njane@example.com', 'Contact -'],
      ['jane@example.com.\nLangues', '.\nLangues'],
    ])('keeps the words before or after the address of %j', (written, text) => {
      expect(find(written)).toMatchObject({ text, email: 'jane@example.com' });
    });

    it('does not take a link of the next line for the end of an address', () => {
      expect(find('jane@example.com.\ngithub.com/jane')).toMatchObject({
        text: '.',
        email: 'jane@example.com',
        links: ['https://github.com/jane'],
      });
    });

    it.each([
      ['+33 6 39 98\n12 34', '+33 6 39 98 12 34'],
      ['+33 6 39 98 12\n34', '+33 6 39 98 12 34'],
      ['+33\n6 39 98 12 34', '+33 6 39 98 12 34'],
      ['+33 (0)6 39 98\n12 34', '+33 (0)6 39 98 12 34'],
      ['0033 6 39 98\n12 34', '0033 6 39 98 12 34'],
      ['06 39 98\n12 34', '06 39 98 12 34'],
      ['06.39.98.\n12.34', '06.39.98.12.34'],
      ['07911 12\n3456', '07911 12 3456'],
      ['0612\n345678', '0612 345678'],
      ['0639\n981234', '0639 981234'],
      ['07911\n123456', '07911 123456'],
      ['07700\n900456', '07700 900456'],
      ['01632\n960983', '01632 960983'],
      ['07700-\n900456', '07700-900456'],
      ['06\n39 98 12 34', '06 39 98 12 34'],
      ['020\n7946 0958', '020 7946 0958'],
      ['+44 7700\n900456', '+44 7700 900456'],
      ['+33\n(0)6 39 98 12 34', '+33 (0)6 39 98 12 34'],
      ['+1\n555 123 4567', '+1 555 123 4567'],
      ['+1 555 123\n4567', '+1 555 123 4567'],
      ['+32 470 12\n34 56', '+32 470 12 34 56'],
      ['+44 20 7946\n0958', '+44 20 7946 0958'],
      ['+44 7700 900\n123', '+44 7700 900 123'],
      ['+44 (0)20 7946\n0958', '+44 (0)20 7946 0958'],
      ['0044 20 7946\n0958', '0044 20 7946 0958'],
      ['555-\n123-4567', '555-123-4567'],
      ['555-123-\n4567', '555-123-4567'],
      ['(555)\n123-4567', '(555) 123-4567'],
      ['(555) 123-\n4567', '(555) 123-4567'],
      ['555 123\n4567', '555 123 4567'],
      [
        '06\u201139\u201198\u2011\n12\u201134',
        '06\u201139\u201198\u201112\u201134',
      ],
      ['(+33) 6 39 98\n12 34', '(+33) 6 39 98 12 34'],
      ['(+33)\n6 39 98 12 34', '(+33) 6 39 98 12 34'],
    ])('reads the phone of %j', (written, phone) => {
      expect(find(`Phone: ${written}\nLangues`)).toMatchObject({
        text: 'Phone:\nLangues',
        phone,
      });
    });

    it.each([
      ['+33 6 12 34 56 78\n2019 - 2023', '2019 - 2023'],
      ['06 12 34 56 78\n2021', '2021'],
      ['06 12 34 56 78\n12', '12'],
      ['+44 7700 900123\n2019 - 2023', '2019 - 2023'],
      ['+44 20 7946 0958\n12', '12'],
    ])('keeps the line after the number of %j', (written, text) => {
      expect(find(written)).toMatchObject({
        text,
        phone: written.split('\n')[0],
      });
    });

    it.each([
      '+50 000 000\n2019 - 2023',
      '+33 6 39 98\n12 34 Paris',
      '+33 6 39\n98 12\n34',
      '+33 6 39 98\n12 34 56',
      '06 39 98\n12 34 56',
      '061\n2345678',
      '0612\n34567',
      '0612\n345678 Paris',
      '07911\n1234567',
      '01 09\n2020 2023',
      '0109\n2020 30',
      '01092020\n30',
      '01 2019\n123456',
      '0161\n122019',
      '0161 496\n2000',
      '09 2019\n12 2021',
      '250 000\n1500',
      '+50 000 000\n300',
      '+1 200 000\n1500',
    ])('does not join %j into a phone', (text) => {
      expect(find(text)).toMatchObject({ text, phone: null });
    });

    it.each([
      [
        'github.com/marie-fictive-\ndemo',
        'https://github.com/marie-fictive-demo',
      ],
      [
        'https://github.com/marie-fictive-\ndemo',
        'https://github.com/marie-fictive-demo',
      ],
      [
        'linkedin.com/in/jordan-\nsample-demo',
        'https://linkedin.com/in/jordan-sample-demo',
      ],
      [
        'https://linkedin.com/in/jordan-\nsample-demo',
        'https://linkedin.com/in/jordan-sample-demo',
      ],
      ['github.com/marie_\n42', 'https://github.com/marie_42'],
      ['github.com\n/marie', 'https://github.com/marie'],
      ['github.com/\nmarie', 'https://github.com/marie'],
      ['linkedin.com/in/\nmarie', 'https://linkedin.com/in/marie'],
      ['linkedin.com/in/\n42marie', 'https://linkedin.com/in/42marie'],
      [
        'www.linkedin.com/in/\nmarie-\nfictive',
        'https://www.linkedin.com/in/marie-fictive',
      ],
      ['www.marie-\nfictive.fr/cv', 'https://www.marie-fictive.fr/cv'],
      [
        'https://marie-\nfictive.github.io/cv',
        'https://marie-fictive.github.io/cv',
      ],
      [
        'marie-\nfictive-\ndemo.github.io',
        'https://marie-fictive-demo.github.io/',
      ],
      ['https://example.com/a-\nb-\nc-\nd', 'https://example.com/a-b-c-d'],
    ])('lists the link of %j whole', (written, link) => {
      expect(find(`Voir :\n${written}\nLangues`)).toMatchObject({
        text: 'Voir :\n\nLangues',
        links: [link],
      });
    });

    it.each([
      ['https://example.com/\nLangues', 'https://example.com/', 'Langues'],
      ['https://example.com/\nlangues', 'https://example.com/', 'langues'],
      [
        'https://example.com/\nmes-projets',
        'https://example.com/',
        'mes-projets',
      ],
      ['github.com/marie/\nnode.js', 'https://github.com/marie/', 'node.js'],
      ['github.com/\nLangues', 'https://github.com/', 'Langues'],
      ['github.com/\n2019-2023', 'https://github.com/', '2019-2023'],
      ['github.com/\n09/2019', 'https://github.com/', '09/2019'],
      ['Portfolio-\nmarie.github.io', 'https://marie.github.io/', 'Portfolio-'],
      [
        'https://example.com/a-\nb-\nc-\nd-\ne',
        'https://example.com/a-b-c-d-',
        'e',
      ],
      ['github.com/marie-\nDemo', 'https://github.com/marie-', 'Demo'],
      ['github.com/marie-\ndemo ici', 'https://github.com/marie-', 'demo ici'],
      ['github.com/marie/\n0612345678', 'https://github.com/marie/', ''],
    ])('stops the link of %j', (written, link, text) => {
      expect(find(written)).toMatchObject({ text, links: [link] });
    });

    it.each([
      'www.linkedin.com/in/camille-exemple/',
      'https://example.com/',
      'github.com/camille',
      'camille.github.io/',
      'jane@example.com',
      'jane@example.co',
      'jane@example.com.',
      '06 12 34 56 78',
      '07700 900456',
      '+33 6 12 34 56 78',
      '+1 555 123 4567',
    ])('keeps the heading or the skill that follows %s', (detail) => {
      for (const line of [
        'Savoir-être',
        'Savoir-faire',
        'E-commerce',
        'Node.js',
        'CI/CD',
        'C++',
        'Compétences',
        'Langues',
        '2019 - 2023',
        '2024',
      ]) {
        expect(find(`${detail}\n${line}\nFin`).text).toBe(
          detail.endsWith('.') ? `.\n${line}\nFin` : `${line}\nFin`,
        );
      }
    });

    it.each([
      ['https://github.com/', 'github.com/', 'marie'],
      ['https://www.linkedin.com/in/', 'www.linkedin.com/in/', 'langues'],
      ['https://github.com/marie-', 'GitHub.com/marie-', 'vue'],
      ['https://github.com/marie', 'github.com/marie', '/cv'],
      [
        'https://www.linkedin.com/in/camille-exemple',
        'www.linkedin.com/in/camille-exemple/',
        'Savoir-être',
      ],
    ])(
      'takes the address of the annotation %s for complete',
      (url, written, line) => {
        const { text, links } = find(`${written}\n${line}`, [url]);
        expect(text).toBe(line);
        expect(links).toHaveLength(1);
      },
    );

    it.each([
      ['jane@example.c\nom', 'jane@example.com'],
      ['jane@example.co\nm', 'jane@example.com'],
      ['jane@mail.example.c\nom', 'jane@mail.example.com'],
      ['jane@exam\nple.co\nm', 'jane@example.com'],
      ['jane@example.n\net', 'jane@example.net'],
      ['jane@example.ne\nt', 'jane@example.net'],
      ['jane@example.o\nrg', 'jane@example.org'],
      ['jane@example.or\ng', 'jane@example.org'],
      ['jane@example.e\ndu', 'jane@example.edu'],
      ['jane@example.ed\nu', 'jane@example.edu'],
      ['jane@example.i\nnfo', 'jane@example.info'],
      ['jane@example.in\nfo', 'jane@example.info'],
      ['jane@example.inf\no', 'jane@example.info'],
      ['jane@example.com.\nau', 'jane@example.com.au'],
    ])('completes the ending of %j', (written, email) => {
      expect(find(`Contact :\n${written}\nLangues`)).toMatchObject({
        text: 'Contact :\n\nLangues',
        email,
      });
    });

    it.each(['M', 'n', 'mm', 'm.', 'm ici', 'mobile', 'om'])(
      'does not complete jane@example.co with %j',
      (line) => {
        expect(find(`jane@example.co\n${line}`)).toMatchObject({
          text: line,
          email: 'jane@example.co',
        });
      },
    );

    it.each(['langues', 'node.js', 'vue.js et react'])(
      'does not take %j for the end of a complete domain',
      (line) => {
        expect(find(`jane@example.fr.\n${line}`)).toMatchObject({
          text: `.\n${line}`,
          email: 'jane@example.fr',
        });
      },
    );

    it.each([
      'Développeuse\n@marie.photo',
      'Savoir-faire\n@marie.photo',
      'Alternante\n@ Exemple\nNode.js',
      'Compétences\n@angular\nNode.js',
      'stage@Exemple\nNode.js',
    ])('does not take %j for an e-mail', (text) => {
      expect(find(text)).toMatchObject({ text, email: null });
    });

    it.each([
      ['photographie\n@marie.photo'],
      ['Design graphique\n@studio.design'],
      ['passion : dessin\n@ marie'],
      ['node.js\n@jane.codes'],
    ])('keeps the line before the handle of %j', (text) => {
      expect(find(`${text}\njane@example.com`)).toMatchObject({
        text,
        email: 'jane@example.com',
      });
    });

    it.each([
      ['jdupont\n@example.com', 'jdupont@example.com'],
      ['jean.dupont\n@example.co.uk', 'jean.dupont@example.co.uk'],
      ['marie\n@example.\nfr', 'marie@example.fr'],
      ['marie\n@exemple.c\nom', 'marie@exemple.com'],
    ])('still reads the address cut before the @ of %j', (written, email) => {
      expect(find(`Contact :\n${written}\nLangues`)).toMatchObject({
        text: 'Contact :\n\nLangues',
        email,
      });
    });

    it.each([
      ['+447700900456', '07700 900456'],
      ['+447700900456', '07700\n900456'],
      ['+447700900456', '0770\n0 900456'],
      ['+447700900456', '7700 900\n456'],
      ['+447700900456', '(07700) 900\n456'],
      ['+447700900456', '+44 (0)77\n00 900456'],
      ['+447700900456', '0044 77\n00 900456'],
      ['+44 (0)7700 900456', '077\n00 900456'],
      ['0044 7700 900456', '077\n00 900456'],
      ['+33639981234', '06 39 9\n8 12 34'],
      ['+33639981234', '6 39 98 12 34'],
      ['+33639981234', '063998123\n4'],
      ['+15551234567', '555-12\n3-4567'],
      ['+15551234567', '(555) 1\n23-4567'],
    ])('removes the visible form of tel:%s written %j', (number, written) => {
      const { text, phone } = find(`Tél : ${written}\nSavoir-être\n2024`, [
        `tel:${number}`,
      ]);
      expect(text).toBe('Tél :\nSavoir-être\n2024');
      expect(phone).not.toBeNull();
    });

    it.each([
      ['+441234', 'Réf 1234'],
      ['+447700900456', 'Réf 17700900456'],
      ['+447700900456', 'Réf 77009004567'],
      ['+15551234567', 'Réf 25551234567'],
    ])(
      'does not take other digits for the number of tel:%s',
      (number, text) => {
        expect(find(text, [`tel:${number}`]).text).toBe(text);
      },
    );

    it.each(['06 12 34 56 78', '07700-900456', '+33 6 12 34 56 78'])(
      'keeps %s apart from the handle of the next line',
      (phone) => {
        expect(find(`${phone}\n@marie.photo`)).toMatchObject({
          text: '@marie.photo',
          email: null,
          phone,
        });
      },
    );

    it('does not join two links or a link and an e-mail', () => {
      expect(
        find(
          'github.com/jane/\nlinkedin.com/in/jane-\njane@example.com\nhttps://example.com/x/\nwww.example.org',
        ),
      ).toMatchObject({
        text: '',
        email: 'jane@example.com',
        links: [
          'https://github.com/jane/',
          'https://linkedin.com/in/jane-',
          'https://example.com/x/',
          'https://www.example.org/',
        ],
      });
    });

    it.each([
      [
        'https://www.example.com/marie/projets',
        'https://www.exam\nple.com/mar\nie/pro\njets',
      ],
      [
        'https://example.com/marie/projets',
        'https://exam\nple.com/marie/pro\njets',
      ],
      ['https://www.example.com/marie/projets', 'example.com/ma\nrie/projets'],
    ])('lists a wrapped clickable link once, %s', (url, written) => {
      expect(find(`Voir :\n${written}\nLangues`, [url, url])).toMatchObject({
        text: 'Voir :\n\nLangues',
        links: [url],
      });
    });

    it('removes a wrapped mailto address and keeps the order of the text', () => {
      expect(
        find('a@example.com\nb.exam\nple@exam\nple.com', [
          'mailto:b.example@example.com',
        ]),
      ).toMatchObject({ text: '', email: 'a@example.com' });
      expect(
        find('b.exam\nple@example.com a@example.com', [
          'mailto:a@example.com',
          'mailto:b.example@example.com',
        ]),
      ).toMatchObject({ text: '', email: 'b.example@example.com' });
    });

    it('removes a wrapped tel number, compared on digits', () => {
      expect(
        find('Tél : 06 39 9\n8 12 34\nLangues', ['tel:0639981234']),
      ).toMatchObject({
        text: 'Tél :\nLangues',
        phone: '06 39 9 8 12 34',
      });
      expect(
        find('Tél : 030 12\n34 56\nLangues', ['tel:030123456']),
      ).toMatchObject({ text: 'Tél :\nLangues', phone: '030123456' });
      expect(find('Réf 1234 567', ['tel:1234567890'])).toMatchObject({
        text: 'Réf 1234 567',
      });
    });
  });

  it('reads 100 long annotations over 40,000 characters in linear time', () => {
    const address = 'a'.repeat(2000);
    const urls = [
      `https://example.org/${address}`,
      `mailto:${'a'.repeat(60)}@example.org`,
      `tel:${'1'.repeat(24)}`,
    ];
    const text = `${'a\n'.repeat(10_000)}${'1 '.repeat(10_000)}`;
    expect(() =>
      find(
        text,
        Array.from({ length: 100 }, (_, index) => urls[index % urls.length]),
      ),
    ).not.toThrow();
  });

  it('searches 40,000 characters for long near-matching links in linear time', () => {
    const name = (index: number) => `${'a'.repeat(1990)}${index}.fr`;
    const before = 'a\n'.repeat(19_000);
    const urls = Array.from({ length: 20 }, (_, i) => `https://${name(i)}`);
    expect(find(`${before}${name(0)}`, urls).text).toBe(before.trim());
  });

  it('reads 1,000,000 characters of e-mails and links in linear time', () => {
    const { email } = find('a@a.co www.a.co '.repeat(62_500));
    expect(email).toBe('a@a.co');
  });

  it.each([
    'a',
    'a.',
    'a-',
    'a-\n',
    'a.\n',
    'a\n@',
    'a@a\n',
    'a@a.\n',
    'a@a.a.\n',
    '1\n',
    '1 \n',
    '+33 \n',
    '0 1\n',
    '(555) \n',
    '1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1\n',
    'github.com/-\n',
    'https://a/-\na-\n',
    'a a@',
    'a@a.',
    "a'",
    '@',
    'www.',
    'http://',
    'github.com/.',
    `https://a.${'.'.repeat(500)}`,
    '0 ',
    '0.1-',
    '+1',
    '+1 (',
    '555 ',
    '1 555 123 ',
    '555-123-',
    '(0',
    '00 2019 ',
    'é\u0301 ',
    '0123\n',
    '0123\n456789\n',
    'github.com/\n',
    'www.a-\n',
    'https://a-\na-\n',
    'a-\na.github.io',
    'a@a.co\n',
    'a@a.c\no',
    'A\n@a.',
    '7',
    '0 7\n',
    '+44 7 7\n',
    '+5 ',
    'a+5 0\n',
    '+33 (0) ',
    'a1 555 123 ',
  ])('reads 40,000 characters of %j in linear time', (pattern) => {
    const text = pattern.repeat(Math.ceil(40_000 / pattern.length));
    expect(() =>
      find(text, ['https://example.org/', 'tel:+447777777777']),
    ).not.toThrow();
  });
});
