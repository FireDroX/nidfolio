import type { PortfolioStatus } from '../../portfolios/entities/portfolio.entity.js';

export class SuspensionResponseDto {
  id: number;
  username: string;
  status: PortfolioStatus;
  suspensionReason: string | null;
}
