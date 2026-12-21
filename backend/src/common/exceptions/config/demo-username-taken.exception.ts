export class DemoUsernameTakenException extends Error {
  constructor(username: string) {
    super(
      `The username "${username}" belongs to a real account, demo data not written`,
    );
    this.name = 'DemoUsernameTakenException';
  }
}
