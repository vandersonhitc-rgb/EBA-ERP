export type CatalogItemType = 'product' | 'service'
export type PricingMode = 'manual' | 'margin'

export type PurchasePackage = {
  purchaseUnit: string
  contentQuantity: string
  packageCost: string
}

export type SalePresentation = {
  id: string
  description: string
  controlQuantity: string
  salePrice: string
}

export type CatalogItem = {
  id: string
  name: string
  code: string
  category: string
  unit: string
  type: CatalogItemType
  cost: string
  pricingMode: PricingMode
  marginPercent: string
  salePrice: string
  purchasePackage: PurchasePackage | null
  presentations: SalePresentation[]
  updatedAt: string
}

export type CatalogItemDraft = Omit<CatalogItem, 'id' | 'updatedAt'>
