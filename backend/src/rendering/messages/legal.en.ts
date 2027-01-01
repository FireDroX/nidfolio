import { contactFact, facts, list, text } from './legal-blocks.js';
import type { LegalMessages } from './messages.interface.js';

export const LEGAL_EN: LegalMessages = {
  updated_on: 'Last updated:',
  contents_label: 'On this page',
  translation_notice:
    'This is a translation. If it differs from the French version, the French version prevails.',
  not_configured: (key) => `not configured (${key})`,
  documents: {
    legal: (details) => {
      const { appName, siteHost, publisher, host, networkProvider } = details;
      return {
        title: 'Legal notice',
        description: `Publisher, contact and host of ${appName}.`,
        sections: [
          {
            title: 'Publisher',
            blocks: [
              text(
                `${appName}, available at ${siteHost}, is published by a private individual, not as a professional activity.`,
              ),
              facts(
                { label: 'Publisher', text: publisher },
                { label: 'Publication director', text: publisher },
                contactFact(details),
              ),
            ],
          },
          {
            title: 'Hosting',
            blocks: [
              facts({ label: 'Host', text: host }),
              ...(networkProvider
                ? [
                    text(
                      `The traffic between your browser and the server goes through the company ${networkProvider}.`,
                    ),
                  ]
                : []),
            ],
          },
          {
            title: 'Intellectual property',
            blocks: [
              text(
                'The content of a portfolio (texts, images, projects) belongs to its author, not to the publisher.',
              ),
              text(
                `The name ${appName}, the design and the code of the service belong to the publisher. Third-party fonts and icons remain under their own licences.`,
              ),
            ],
          },
          {
            title: 'Liability',
            blocks: [
              text(
                'Portfolios and projects are written by their authors. The publisher removes unlawful content that is reported.',
              ),
            ],
          },
          {
            title: 'Reporting content',
            blocks: [
              text(
                'Use the “Report” link at the bottom of each portfolio and project, or write to the contact below with the address of the page and the reason for the report.',
              ),
              facts(contactFact(details)),
            ],
          },
          {
            title: 'External links',
            blocks: [
              text(
                'Portfolios and projects can lead to other websites. The publisher does not control them.',
              ),
            ],
          },
        ],
      };
    },
    privacy: (details) => {
      const {
        appName,
        publisher,
        host,
        networkProvider,
        tracksErrors,
        cvImportModel,
      } = details;
      return {
        title: 'Privacy',
        description: `The data ${appName} stores, what for, how long, and your rights.`,
        sections: [
          {
            title: 'Data controller',
            blocks: [
              text(
                `The publisher of ${appName} is the controller of your data.`,
              ),
              facts(
                { label: 'Publisher', text: publisher },
                contactFact(details),
              ),
            ],
          },
          {
            title: 'Your account',
            blocks: [
              text(
                'You sign in with GitHub. No password is created or stored. We store:',
              ),
              list(
                'the primary, verified e-mail address of your GitHub account, read at your first sign-in',
                'your GitHub numeric identifier and username',
                'the type of your account, which sets its limits, and its role',
                'the date the account was created',
                'the date you confirmed that you are at least 15 years old and accepted the terms of use, when you created your portfolio',
                'a session number, used to close all your sessions',
              ),
              facts(
                {
                  label: 'Purpose',
                  text: 'To recognise you when you sign in, to manage your account and to keep a record of your agreement.',
                },
                { label: 'Kept', text: 'Until the account is deleted.' },
              ),
              text(
                'When you sign in, GitHub sends your profile and the list of your e-mail addresses. Only the data above is stored. The GitHub access token is not kept.',
              ),
              text(
                'When you import repositories, the server sends your numeric identifier to GitHub and reads your public repositories. Only those you choose become projects.',
              ),
            ],
          },
          {
            title: 'Your portfolio',
            blocks: [
              text('We store what you type or upload:'),
              list(
                'the username, displayed name, headline, presentation, location and contact e-mail',
                'availability: type of contract sought, date and length',
                'links, background and skills',
                'projects: name, page address, description, type, source (uploaded files, link or GitHub repository), size of the files, technologies, contributors, repository and demo addresses, identifier of the imported GitHub repository, creation and change dates',
                'settings: template, appearance, main language, displayed pages, published or featured projects and their order',
                'the state of the portfolio (draft, published or suspended), creation and change dates, first publication date',
                'the profile picture and the project files, images included',
                'the date of the first click on “Copier mon lien” (“Copy my link”)',
                'the settings of the CV in PDF: title, phone number and chosen projects',
              ),
              facts(
                {
                  label: 'Purpose',
                  text: 'To display your portfolio, to make your CV in PDF and to measure the steps accounts go through.',
                },
                {
                  label: 'Kept',
                  text: 'Until you delete or replace the item, or delete your account.',
                },
              ),
              text(
                'What you publish is public, the contact e-mail included if you fill it in. On the site, a draft is visible only to you and to whoever holds a private preview address, valid for 15 minutes.',
              ),
              text(
                'The phone number of the CV appears only on the PDF CV, on your own screens and in the export of your data. It never appears on the portfolio or on a private preview. The PDF is made when you ask for it and is not kept.',
              ),
              text(
                'The profile picture is resized and stored without its metadata, GPS position included. The original file is not kept.',
              ),
              text(
                'The files of a project are stored as you upload them, with the metadata they contain.',
              ),
              text(
                'Ask people for their agreement before naming them as contributors or showing them.',
              ),
              text(
                'The sign-up, first publication and link copy dates are also used to count how many accounts reach each step, and how long it takes (median delay). The administrator sees only totals. Nothing about visitors is used.',
              ),
            ],
          },
          ...(cvImportModel
            ? [
                {
                  title: 'CV import',
                  blocks: [
                    text(
                      'From the dashboard, you can import your CV as a PDF to get a content proposal. Nothing is sent without your agreement, asked before each import.',
                    ),
                    text(
                      'The server reads the PDF file, then deletes it. The PDF is neither kept nor passed on to a third party.',
                    ),
                    text(
                      `The text of the CV is sent to Cloudflare Workers AI, a service of the company Cloudflare, where the model ${cvImportModel} processes it. Before sending it, the server removes the e-mail address, the phone number and the links it recognises. A site address written without https:// or www. can remain in the text sent. The server can also miss a contact detail written in an unusual way. The rest of the text is sent, your name and postal address included if they are in it.`,
                    ),
                    text(
                      'Cloudflare states that it does not train models on these texts and does not keep them after the answer.',
                    ),
                    text('We store, linked to your account:'),
                    list(
                      'the proposal obtained, so that you can examine it',
                      'the previous version: the content of your portfolio just before a proposal is applied, so that you can go back to it',
                      'the date of your last import, to apply the usage limit',
                    ),
                    facts(
                      {
                        label: 'Purpose',
                        text: 'To fill in your portfolio from your CV.',
                      },
                      {
                        label: 'Proposal and date kept',
                        text: 'About 24 hours, or until the next import.',
                      },
                      {
                        label: 'Previous version kept',
                        text: '7 days, or until the next import.',
                      },
                    ),
                    text(
                      'Deleting the account also erases this data. The proposal is not in the export of your data, since it is erased after about a day.',
                    ),
                    text(
                      'The number of imports and their consumption are also counted per day, for the whole service, not linked to you. These totals remain after the account is deleted.',
                    ),
                  ],
                },
              ]
            : []),
          {
            title: 'Feedback messages',
            blocks: [
              text(
                'From the dashboard, you can send the publisher a message. We store, linked to your account:',
              ),
              list(
                'the text of the message',
                'the dashboard page concerned',
                'the browser, with its version, and the system it was sent with',
                'the date of the message, its state and the date it was handled',
              ),
              facts(
                {
                  label: 'Purpose',
                  text: 'To understand what blocks you and to fix the service.',
                },
                { label: 'Kept', text: 'Until the account is deleted.' },
              ),
              text(
                'Only the administrator reads these messages, with your username, if you have a portfolio, and your e-mail address.',
              ),
            ],
          },
          {
            title: 'Moderation',
            blocks: [
              text(
                'If your portfolio is suspended, the reason is stored with it until the suspension is lifted or the account is deleted.',
              ),
              text(
                'Each suspension or lifting also writes a line in the server log: administrator identifier, portfolio identifier, date and reason. Deleting the account does not erase this line. This line serves to keep a record of the decisions. It is kept for 6 months at most.',
              ),
            ],
          },
          {
            title: 'Reports',
            blocks: [
              text(
                'Anyone can report a portfolio or a project, without an account. We store:',
              ),
              list(
                'a copy of the username, page address and title of the reported project',
                'the reason, and the message if you write one',
                'your e-mail address, if you give it',
                'the date of the report, its state and the date it was handled',
              ),
              facts(
                {
                  label: 'Purpose',
                  text: 'To examine the reported content and decide what to do.',
                },
                {
                  label: 'Kept',
                  text: 'Until 30 days after the report is handled. An open report is kept until it is handled.',
                },
              ),
              text(
                'The e-mail address is optional. It only serves to answer you about this report and is never shown to the person reported.',
              ),
              text(
                'On the report page only, the Turnstile service of the company Cloudflare tells human visitors from robots. For this, Cloudflare processes your IP address and information about your browser, under its own privacy policy.',
              ),
            ],
          },
          {
            title: 'Technical data',
            blocks: [
              text(
                'Your IP address is used to limit the number of requests sent to the application, the portfolios and the projects. For this, it is kept in memory only and erased about an hour at most after your last request.',
              ),
              text('The dashboard keeps an access log.'),
              facts(
                {
                  label: 'For each request',
                  text: 'IP address (and those passed on by a relay), date, method and requested address without what follows “?”, response status, response size and the identification of your browser.',
                },
                { label: 'Purpose', text: 'Security and diagnosing failures.' },
                {
                  label: 'Kept',
                  text: '6 months at most.',
                },
              ),
              text(
                'The software that shows the portfolios and projects does not record the IP address or the browser of their visitors.',
              ),
              text(
                'It counts the page views of each published portfolio: one number per day, keeping nothing about the visitor. These numbers serve to show authors how many times their pages were viewed. They are kept until the account is deleted.',
              ),
              text(
                'If the files of a deleted project cannot be erased, the server log keeps the public identifier of that project, to diagnose the failure. This line is kept for 6 months at most.',
              ),
              text(
                'The sharing images of your portfolio are kept in memory only, until others replace them or the server restarts.',
              ),
              ...(networkProvider
                ? [
                    text(
                      `The company ${networkProvider} relays all connections, including those of the visitors of portfolios and projects. It therefore handles their IP address and the requested pages, under its own privacy policy.`,
                    ),
                    text(
                      'The log of this relay, on the server, can also contain these IP addresses. It is used for security and diagnosing failures, and it is kept for 6 months at most.',
                    ),
                  ]
                : []),
              ...(tracksErrors
                ? [
                    text(
                      'Unexpected server errors are recorded in Bugsink, a tracking tool that the publisher hosts on the server of the service. A new report also sends its number and reason there, without its message or the e-mail address of its author.',
                    ),
                    facts(
                      {
                        label: 'For each error',
                        text: 'Type and code of the error, place in the program, pattern of the requested address without what it contains, date and version of the service. No cookie, token, e-mail address, IP address or typed content.',
                      },
                      {
                        label: 'Purpose',
                        text: 'To fix failures and handle reports.',
                      },
                      {
                        label: 'Kept',
                        text: '10,000 events at most are kept. Beyond that, events are erased, the oldest first in priority.',
                      },
                    ),
                    text(
                      'Bugsink warns the publisher on Discord, with the name of the error or the number and reason of the report, with no personal data.',
                    ),
                  ]
                : []),
            ],
          },
          {
            title: 'Cookies',
            blocks: [
              text(
                'The service sets three cookies, strictly necessary to sign in, on the domain of the application only. It sets none on portfolios.',
              ),
              facts(
                {
                  label: 'accessToken',
                  text: 'Keeps you signed in. Lasts 15 minutes.',
                },
                {
                  label: 'refreshToken',
                  text: 'Renews the sign-in. Lasts 7 days.',
                },
                {
                  label: 'oauthState',
                  text: 'Protects the sign-in with GitHub. Lasts 10 minutes.',
                },
              ),
              text('Over HTTPS, their names start with “__Host-”.'),
              text('There is no advertising and no third-party tracker.'),
            ],
          },
          {
            title: 'In your browser',
            blocks: [
              text(
                'The pages write a few things in the storage of your browser. Achievements progress stays in your browser, like project saves: the service does not send them to the server.',
              ),
              facts(
                {
                  label: 'pl-achievements:<username>',
                  text: 'For each portfolio you visit that turned achievements on: unlocked achievements, pages and projects seen, days and number of visits. The time spent during the visit is kept apart, until the tab is closed.',
                },
                {
                  label: 'pl-save:<identifier>',
                  text: 'The save of a playable project. Each project receives only its own.',
                },
                {
                  label: 'signInRedirect',
                  text: 'On the sign-in page, the page to open next. It is sent to the server with the sign-in request and erased from your browser when the tab is closed.',
                },
              ),
              text(
                'The progress and the saves stay until you clear the data of the site in your browser.',
              ),
            ],
          },
          {
            title: 'Who receives the data',
            blocks: [
              list(
                'the publisher',
                `the host of the server: ${host}`,
                'GitHub, for signing in and importing your public repositories',
                'the provider of the contact mailbox, for the e-mails you send to it',
                'Cloudflare, for the robot check of the report page',
                ...(cvImportModel
                  ? ['Cloudflare, for the analysis of the text of imported CVs']
                  : []),
                ...(networkProvider
                  ? [`${networkProvider}, which relays the connections`]
                  : []),
                ...(tracksErrors
                  ? [
                      'Discord, which passes the tracking alerts on to the publisher, with no personal data',
                    ]
                  : []),
                'anyone, for what you publish',
              ),
              text('Your data is not sold.'),
            ],
          },
          {
            title: 'Transfers outside the European Union',
            blocks: [
              text(
                'GitHub is an American company. When you sign in or import repositories, it can process your data in the United States.',
              ),
              text(
                'Cloudflare is an American company. On the report page, it can process your IP address and the information about your browser in the United States.',
              ),
              ...(cvImportModel
                ? [
                    text(
                      'When you import a CV, Cloudflare can process its text outside the European Union, notably in the United States.',
                    ),
                  ]
                : []),
              ...(networkProvider
                ? [
                    text(
                      `${networkProvider} can also process outside the European Union, notably in the United States, the IP address and the requested pages of anyone who uses the site.`,
                    ),
                  ]
                : []),
              text(
                'These transfers are covered in particular by the standard contractual clauses of the European Commission. The privacy policy of each company gives the details.',
              ),
            ],
          },
          {
            title: 'Exporting or deleting your account',
            blocks: [
              text(
                'Export: in the dashboard, which is in French, open the “Mon compte” (My account) page and choose “Télécharger mes données” (Download my data). You get a ZIP archive with the account data, your feedback messages, the portfolio and its files. The CV settings are listed with the portfolio. It holds neither the session number, nor the reason of a suspension, nor the numbers of page views, nor the logs.',
              ),
              text(
                'Delete: on the same page, choose “Supprimer mon compte” (Delete my account) and confirm with your username, or with your e-mail if you have no portfolio. The account, the feedback messages, the portfolio and their data are erased from the database at once, the files right after.',
              ),
              text(
                'If the storage does not answer at that moment, files may remain in it, but they are no longer reachable on the site. An automatic cleanup erases those more than 24 hours old, once the storage is recognised as belonging to the service. Until then, these files stay until the publisher erases them. The same applies to the files of a project or a picture you delete or replace.',
              ),
            ],
          },
          {
            title: 'Backups',
            blocks: [
              text(
                'Deleted data can remain for up to 30 days in the backups of the server, then disappears. These backups come from the server and are used only to restore the service after a failure.',
              ),
            ],
          },
          {
            title: 'Legal bases and rights',
            blocks: [
              facts(
                {
                  label: 'Account and portfolio',
                  text: 'Performance of the service you ask for, described by the terms of use.',
                },
                {
                  label: 'Security, logs, moderation and e-mails received',
                  text: 'Legitimate interest.',
                },
                {
                  label: 'Reports and robot check',
                  text: 'Legitimate interest.',
                },
                { label: 'Feedback messages', text: 'Legitimate interest.' },
                ...(cvImportModel
                  ? [
                      {
                        label: 'CV import',
                        text: 'Your consent, asked before each import. You can withdraw it at any time, with no effect on what has already been sent.',
                      },
                    ]
                  : []),
              ),
              text(
                'You have rights of access, rectification, erasure, portability, restriction and objection. To use them, write to the contact.',
              ),
              facts(contactFact(details)),
              text(
                'You can also lodge a complaint with the CNIL, the French data protection authority (www.cnil.fr).',
              ),
              text(
                'E-mails sent to the contact are used to answer you and to handle reports. They are kept for 6 months at most after the last message of the exchange.',
              ),
            ],
          },
          {
            title: 'Changes',
            blocks: [
              text(
                'When this text changes, the date shown at the top of the page changes.',
              ),
            ],
          },
        ],
      };
    },
    terms: (details) => {
      const { appName } = details;
      return {
        title: 'Terms of use',
        description: `The rules of ${appName}: content, reports, suspension and end of the service.`,
        sections: [
          {
            title: 'What the service does',
            blocks: [
              text(
                `${appName} lets you create and publish a portfolio, with web projects playable inside the page.`,
              ),
            ],
          },
          {
            title: 'Access',
            blocks: [
              text(
                'You need a GitHub account with a verified e-mail address and must be at least 15 years old.',
              ),
              text(
                'You are responsible for your account and for the accuracy of the information you give.',
              ),
            ],
          },
          {
            title: 'Your content',
            blocks: [
              text(
                'Your content remains yours. You allow the publisher to store, resize and display it, only to run the service, until you delete it.',
              ),
              text(
                'You must hold the necessary rights and have the agreement of the people you name or show.',
              ),
            ],
          },
          {
            title: 'Forbidden content',
            blocks: [
              text('The following is forbidden:'),
              list(
                'unlawful content',
                'hate, harassment and violence',
                'any sexual content involving minors',
                'phishing',
                'malware',
                'impersonation',
                'infringement of intellectual property',
                'personal data of other people without their agreement',
                'circumventing the isolation of projects or the limits of the service',
                'anything that harms the running of the service',
              ),
            ],
          },
          {
            title: 'Playable projects',
            blocks: [
              text(
                'A playable project runs in the visitor’s browser, isolated from the rest of the site. Its author answers for it.',
              ),
            ],
          },
          {
            title: 'Reporting content',
            blocks: [
              text(
                'Use the “Report” link at the bottom of each portfolio and project, or write to the contact below with the address of the page and the reason. The publisher examines the report and decides what to do. Abusive reports are not accepted.',
              ),
              facts(contactFact(details)),
            ],
          },
          {
            title: 'Suspension',
            blocks: [
              text(
                'A portfolio that does not follow these terms can be suspended. Its pages, images and projects then stop being visible at once.',
              ),
              text(
                'You can still sign in, read the reason, change your content, export your data and delete your account. You can neither publish nor create a preview.',
              ),
              text(
                'When the suspension is lifted, the portfolio is a draft again: it is up to you to publish it again. To contest a suspension, write to the contact.',
              ),
            ],
          },
          {
            title: 'Availability',
            blocks: [
              text(
                'The service is provided as is. It may change, be interrupted or stop. Keep a copy of your files; the export of your data helps.',
              ),
            ],
          },
          {
            title: 'Ending',
            blocks: [
              text(
                'You can delete your account at any time, from the “Mon compte” (My account) page.',
              ),
            ],
          },
          {
            title: 'Changes to these terms',
            blocks: [
              text(
                'These terms may change. The date shown at the top of the page is the date of the last update.',
              ),
            ],
          },
          {
            title: 'Applicable law',
            blocks: [
              text(
                'French law applies, without depriving you of the mandatory protections you have as a consumer.',
              ),
            ],
          },
        ],
      };
    },
  },
};
