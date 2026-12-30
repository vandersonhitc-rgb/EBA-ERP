export type StockMovementType = 'entry' | 'exit' | 'loss' | 'adjustment'

export type StockBalance = {
  companyId: string
  warehouseId: string
  productId: string
  quantity: string
  minimumQuantity: string
  updatedAt: string
}

export type StockMovement = {
  id: string
  idempotencyKey: string
  companyId: string
  warehouseId: string
  productId: string
  productName: string
  productCode: string
  type: StockMovementType
  quantity: string
  unit: string
  previousBalance: string
  newBalance: string
  occurredAt: string
  recordedAt: string
  reason: string
  note: string
  purchaseUnit?: string
  purchaseQuantity?: string
  purchaseCost?: string
}

export type StockState = {
  version: 1
  balances: StockBalance[]
  movements: StockMovement[]
}

export type StockMovementCommand = {
  idempotencyKey: string
  type: StockMovementType
  quantity: string
  unit: string
  occurredAt: string
  reason: string
  note: string
  purchaseUnit?: string
  purchaseCost?: string
  targetBalance?: string
}

