export class InvalidTemplateException extends Error {
  constructor(slug: string, details: string) {
    super(`Invalid template "${slug}": ${details}`);
    this.name = 'InvalidTemplateException';
  }
}
