import type { CatalogItem } from '../catalog/types'
import type { CustomerSnapshot } from '../customers/types'

export type SalePaymentMethod = 'cash' | 'pix' | 'debit' | 'credit' | 'transfer' | 'store_credit' | 'other'
export type SaleStatus = 'pending' | 'confirmed'

export type SalePayment = {
  id: string
  method: SalePaymentMethod
  amount: string
  installments: number
}

export type SaleLine = {
  id: string
  product: CatalogItem
  presentationId: string | null
  presentationDescription: string
  saleUnit: string
  controlQuantity: string
  quantity: number
  unitPrice: string
  lineTotal: string
  idempotencyKey: string
  stockMovementId: string | null
}

export type Sale = {
  id: string
  number: string
  status: SaleStatus
  occurredAt: string
  lines: SaleLine[]
  subtotal: string
  discount: string
  total: string
  payments: SalePayment[]
  /** Optional to preserve sales created before client association was added. */
  customer?: CustomerSnapshot | null
  /** Receivable due date for store credit; optional for older recorded sales. */
  creditDueDate?: string | null
  confirmedAt: string | null
}

export type SaleState = { version: 1; sales: Sale[] }

export type SaleDraft = {
  lines: Array<{ productId: string; presentationId: string | null; quantity: number }>
  discount: string
  payments: Array<{ method: SalePaymentMethod; amount: string; installments: number }>
  occurredAt: string
  customerId?: string | null
  creditDueDate?: string | null
}
