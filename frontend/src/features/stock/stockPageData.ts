import type { CatalogItem } from '../catalog/types'
import type { StockState } from './types'

export type StockPageData = {
  products: CatalogItem[]
  stock: StockState
  catalogError: string
  stockError: string
}

/** Read independent stores independently so a stock-store error never hides catalog items. */
export function readStockPageData(
  readCatalog: () => CatalogItem[],
  readStock: () => StockState,
): StockPageData {
  let products: CatalogItem[] = []
  let catalogError = ''
  let stock: StockState = { version: 1, balances: [], movements: [] }
  let stockError = ''

  try {
    products = readCatalog().filter((item) => item.type === 'product')
  } catch (error) {
    catalogError = error instanceof Error ? error.message : 'Não foi possível carregar os produtos do catálogo.'
  }

  try {
    stock = readStock()
  } catch (error) {
    stockError = error instanceof Error ? error.message : 'Não foi possível carregar os saldos locais do estoque.'
  }

  return { products, stock, catalogError, stockError }
}
