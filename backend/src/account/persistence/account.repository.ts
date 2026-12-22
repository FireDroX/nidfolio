export interface AccountRepository {
  deleteConfirmed(userId: number, confirmation: string): Promise<number | null>;
}
