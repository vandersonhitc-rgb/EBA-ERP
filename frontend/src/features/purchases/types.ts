import type { CatalogItem } from '../catalog/types'

export type SupplierType = 'individual' | 'business'
export type SupplierStatus = 'active' | 'inactive'
export type PurchasePaymentMode = 'cash' | 'credit' | 'installments'
export type PurchaseReceiptStatus = 'pending' | 'confirmed'

export type Supplier = {
  id: string
  name: string
  type: SupplierType
  document: string
  phone: string
  whatsapp: string
  email: string
  postalCode: string
  address: string
  number: string
  neighborhood: string
  city: string
  state: string
  notes: string
  status: SupplierStatus
  createdAt: string
  updatedAt: string
}

export type PurchaseProductSnapshot = CatalogItem

export type PurchaseItem = {
  id: string
  product: PurchaseProductSnapshot
  purchaseUnit: string
  orderedQuantity: string
  unitCost: string
  lineTotal: string
}

export type PurchasePayment = {
  id: string
  paidAt: string
  amount: string
  note: string
}

export type PurchaseInstallment = {
  id: string
  number: number
  dueDate: string
  amount: string
  payments: PurchasePayment[]
}

export type PurchaseReceiptLine = {
  purchaseItemId: string
  idempotencyKey: string
  purchaseQuantity: string
  stockMovementId: string | null
}

export type PurchaseReceipt = {
  id: string
  status: PurchaseReceiptStatus
  receivedAt: string
  note: string
  lines: PurchaseReceiptLine[]
}

export type Purchase = {
  id: string
  number: string
  supplierId: string
  supplierSnapshot: { id: string; name: string; document: string }
  purchaseDate: string
  items: PurchaseItem[]
  subtotal: string
  discount: string
  additionalCharges: string
  freight: string
  total: string
  paymentMode: PurchasePaymentMode
  installments: PurchaseInstallment[]
  notes: string
  receipts: PurchaseReceipt[]
  createdAt: string
}

export type PurchaseState = {
  version: 1
  suppliers: Supplier[]
  purchases: Purchase[]
}

export type PurchaseItemDraft = { productId: string; quantity: string; unitCost: string }

export type PurchaseInstallmentDraft = {
  dueDate: string
  paidAmount: string
  paidAt: string
}

export type PurchaseDraft = {
  supplierId: string
  purchaseDate: string
  items: PurchaseItemDraft[]
  discount: string
  additionalCharges: string
  freight: string
  paymentMode: PurchasePaymentMode
  installments: PurchaseInstallmentDraft[]
  notes: string
}

export type PurchaseReceiptDraft = {
  id: string
  receivedAt: string
  note: string
  lines: Array<{ purchaseItemId: string; purchaseQuantity: string }>
}
