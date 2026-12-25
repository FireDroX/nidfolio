import type { ReportReason } from '#api/reports'
import { formatDelay } from '#lib/format-delay'

export type ReportLanguage = 'fr' | 'en'

const fr = {
  title: 'Signaler un contenu',
  intro: 'Aucun compte n’est nécessaire.',
  language: 'Langue',
  missingTarget:
    'Aucune page à signaler n’est indiquée. Ouvrez la page concernée, puis utilisez son lien « Signaler ».',
  portfolioTarget: 'Portfolio signalé',
  projectTarget: 'Projet signalé',
  reason: {
    label: 'Motif',
    placeholder: 'Choisissez un motif',
    required: 'Choisissez un motif.',
    options: {
      phishing: 'Hameçonnage ou vol d’identifiants',
      malware: 'Logiciel malveillant ou dangereux',
      impersonation: 'Usurpation d’identité',
      illegal: 'Contenu illégal',
      other: 'Autre raison',
    } satisfies Record<ReportReason, string>,
  },
  message: {
    label: 'Message (facultatif)',
    counter: (count: number, max: number) => `${count} / ${max} caractères`,
    tooLong: (excess: number) => `Retirez ${excess} ${excess > 1 ? 'caractères' : 'caractère'}.`,
  },
  email: {
    label: 'Votre adresse e-mail (facultatif)',
    hint: 'Elle sert seulement à vous répondre au sujet de ce signalement. Elle n’est jamais montrée à la personne signalée et elle est effacée avec le signalement, 30 jours après son traitement.',
    invalid: 'Cette adresse e-mail n’est pas acceptée. Vérifiez son format.',
  },
  privacy: 'Page de confidentialité',
  newTab: (label: string) => `${label} (nouvel onglet)`,
  check: {
    label: 'Vérification anti-robot',
    loading: 'Chargement de la vérification anti-robot…',
    failed: 'La vérification anti-robot n’a pas fonctionné. Votre saisie est conservée.',
    retry: 'Relancer la vérification',
    unfinished:
      'La vérification anti-robot n’est pas terminée. Patientez ou terminez-la, puis envoyez à nouveau.',
  },
  submit: 'Envoyer le signalement',
  sending: 'Envoi…',
  errors: {
    challengeFailed:
      'La vérification anti-robot a été refusée. Refaites-la, puis envoyez à nouveau.',
    challengeUnavailable:
      'La vérification anti-robot est indisponible pour le moment. Réessayez dans quelques instants.',
    rateLimited: (seconds?: number) =>
      seconds
        ? `Trop de signalements envoyés. Réessayez dans ${formatDelay(seconds, 'seconde')}.`
        : 'Trop de signalements envoyés. Réessayez plus tard.',
    network: 'Le serveur est injoignable. Vérifiez votre connexion, puis réessayez.',
    invalid: 'Un champ n’est pas accepté. Vérifiez votre saisie, puis réessayez.',
    server: 'Le signalement n’a pas pu être enregistré. Réessayez dans quelques instants.',
  },
  sent: 'Merci, votre signalement a été envoyé. Il sera examiné.',
  back: 'Revenir à la page signalée',
}

const en: typeof fr = {
  title: 'Report content',
  intro: 'No account is needed.',
  language: 'Language',
  missingTarget:
    'No page to report is given. Open the page concerned, then use its “Report” link.',
  portfolioTarget: 'Reported portfolio',
  projectTarget: 'Reported project',
  reason: {
    label: 'Reason',
    placeholder: 'Choose a reason',
    required: 'Choose a reason.',
    options: {
      phishing: 'Phishing or theft of credentials',
      malware: 'Malicious or dangerous software',
      impersonation: 'Impersonation',
      illegal: 'Unlawful content',
      other: 'Another reason',
    },
  },
  message: {
    label: 'Message (optional)',
    counter: (count, max) => `${count} / ${max} characters`,
    tooLong: (excess) => `Remove ${excess} ${excess > 1 ? 'characters' : 'character'}.`,
  },
  email: {
    label: 'Your e-mail address (optional)',
    hint: 'It only serves to answer you about this report. It is never shown to the person reported, and it is erased with the report, 30 days after it has been handled.',
    invalid: 'This e-mail address is not accepted. Check its format.',
  },
  privacy: 'Privacy page',
  newTab: (label) => `${label} (new tab)`,
  check: {
    label: 'Robot check',
    loading: 'Loading the robot check…',
    failed: 'The robot check did not work. What you typed is kept.',
    retry: 'Restart the check',
    unfinished: 'The robot check is not finished. Wait or complete it, then send again.',
  },
  submit: 'Send the report',
  sending: 'Sending…',
  errors: {
    challengeFailed: 'The robot check was refused. Do it again, then send again.',
    challengeUnavailable: 'The robot check is unavailable for now. Try again in a moment.',
    rateLimited: (seconds) =>
      seconds
        ? `Too many reports sent. Try again in ${formatDelay(seconds, 'second')}.`
        : 'Too many reports sent. Try again later.',
    network: 'The server cannot be reached. Check your connection, then try again.',
    invalid: 'A field is not accepted. Check what you typed, then try again.',
    server: 'The report could not be saved. Try again in a moment.',
  },
  sent: 'Thank you, your report has been sent. It will be examined.',
  back: 'Back to the reported page',
}

export type ReportTexts = typeof fr

export const reportTexts: Record<ReportLanguage, ReportTexts> = { fr, en }

export function reportLanguage(
  requested: string | null,
  preferred: readonly string[],
): ReportLanguage {
  if (requested === 'fr' || requested === 'en') {
    return requested
  }
  const first = preferred
    .map((tag) => tag.split('-')[0].toLowerCase())
    .find((language) => language === 'fr' || language === 'en')
  return first === 'en' ? 'en' : 'fr'
}
