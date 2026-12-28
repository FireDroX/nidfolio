const MAX_IGNORED = 100;

export class RepositoryFolder {
  readonly ignored: string[] = [];
  private readonly prefix: string;

  constructor(folder: string) {
    this.prefix = folder === '' ? '' : `${folder.normalize('NFC')}/`;
  }

  within(name: string): string | null {
    const slash = name.indexOf('/');
    const path = name.slice(slash + 1);
    return slash !== -1 && path.startsWith(this.prefix)
      ? path.slice(this.prefix.length) || null
      : null;
  }

  ignore(path: string): void {
    if (this.ignored.length < MAX_IGNORED) {
      this.ignored.push(path);
    }
  }
}
