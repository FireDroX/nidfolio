export interface ViewRepository {
  record(username: string, day: string): Promise<void>;
  sumSince(portfolioId: number, firstDay: string): Promise<number>;
}
