/**
 * Temporary local demonstration context. These identifiers are not company
 * records and do not claim multi-company support; replace this adapter when
 * the company and warehouse modules are available.
 */
export type StockContext = {
  companyId: string
  companyLabel: string
  warehouseId: string
  warehouseLabel: string
}

export const demoStockContext: StockContext = {
  companyId: 'eba-demo-company-context',
  companyLabel: 'Empresa de demonstração (contexto temporário)',
  warehouseId: 'eba-demo-initial-warehouse',
  warehouseLabel: 'Depósito inicial (contexto temporário)',
}
