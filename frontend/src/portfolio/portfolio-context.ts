import { createContext } from 'react'
import type { Portfolio } from '#api/portfolio'

export interface PortfolioContextValue {
  portfolio: Portfolio | null
  setPortfolio: (portfolio: Portfolio) => void
  reload: () => Promise<Portfolio | null>
}

export const PortfolioContext = createContext<PortfolioContextValue | null>(null)
