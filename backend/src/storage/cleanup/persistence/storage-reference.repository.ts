export interface StorageReferenceRepository {
  withLock(operation: () => Promise<void>): Promise<boolean>;
  findNextPortfolioId(): Promise<number | null>;
  findReferences(portfolioIds: number[]): Promise<Map<number, string[]>>;
}
