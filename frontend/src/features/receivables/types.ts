import type { CustomerSnapshot } from '../customers/types'

export type ReceivableStatus = 'open' | 'partial' | 'received' | 'overdue' | 'cancelled'
export type ReceivableMethod = 'cash' | 'pix' | 'debit' | 'credit' | 'transfer' | 'other'

export type ReceivableReceipt = {
  id: string
  receivedAt: string
  amount: string
  method: ReceivableMethod
  note: string
}

export type ReceivableSource = { type: 'manual' } | { type: 'sale'; saleId: string; saleNumber: string }

export type ReceivableAccount = {
  id: string
  description: string
  customerId: string | null
  customerSnapshot: CustomerSnapshot | null
  documentNumber: string
  issueDate: string
  dueDate: string
  originalAmount: string
  observations: string
  receipts: ReceivableReceipt[]
  source: ReceivableSource
  cancelledAt: string | null
  cancellationReason: string | null
  createdAt: string
}

export type ReceivableState = { version: 1; accounts: ReceivableAccount[] }
export type ReceivableDraft = {
  description: string
  customerId: string
  documentNumber: string
  issueDate: string
  dueDate: string
  amount: string
  observations: string
}
export type ReceiptDraft = Omit<ReceivableReceipt, 'receivedAt'> & { receivedAt: string }
