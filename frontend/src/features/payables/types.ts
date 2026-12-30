import type { Supplier } from '../purchases/types'

export type PayablePaymentMethod = 'cash' | 'pix' | 'debit' | 'credit' | 'transfer' | 'other'
export type PayableStatus = 'open' | 'partial' | 'paid' | 'overdue' | 'cancelled'
export type PayableSupplierSnapshot = Pick<Supplier, 'id' | 'name' | 'document'>

export type PayablePayment = {
  id: string
  paidAt: string
  amount: string
  method: PayablePaymentMethod
  note: string
  sourcePurchasePaymentId?: string
}

export type PayableSource =
  | { type: 'manual' }
  | { type: 'purchase'; purchaseId: string; purchaseNumber: string; installmentId: string }

export type PayableAccount = {
  id: string
  seriesId: string
  installmentNumber: number
  installmentCount: number
  description: string
  supplierId: string | null
  supplierSnapshot: PayableSupplierSnapshot | null
  category: string
  documentNumber: string
  issueDate: string
  dueDate: string
  originalAmount: string
  observations: string
  payments: PayablePayment[]
  source: PayableSource
  cancelledAt: string | null
  cancellationReason: string | null
  createdAt: string
}

export type PayableDraft = {
  description: string
  supplierId: string
  category: string
  documentNumber: string
  issueDate: string
  totalAmount: string
  installments: Array<{ dueDate: string; amount: string }>
  observations: string
}

export type PayablePaymentDraft = Omit<PayablePayment, 'sourcePurchasePaymentId'>
export type PayableState = { version: 1; accounts: PayableAccount[] }
