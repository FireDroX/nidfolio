export class InvalidShareColourException extends Error {
  constructor() {
    super('A share image colour must be written as #rrggbb');
    this.name = 'InvalidShareColourException';
  }
}
