import { demoStockContext } from '../stock/stockContext'

/** Local demonstration scope only; this is not an implemented company account. */
export const customerCompanyContext = {
  companyId: demoStockContext.companyId,
  label: 'Contexto local de demonstração',
}
