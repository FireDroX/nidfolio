export interface AiUsageDay {
  imports: number;
  neurons: number;
}

export interface AiUsageRepository {
  findDay(day: string): Promise<AiUsageDay>;
}
