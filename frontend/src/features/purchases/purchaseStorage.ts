import type { Purchase, PurchaseInstallment, PurchaseItem, PurchaseReceipt, PurchaseState, Supplier } from './types'
import { emptyPurchaseState } from './purchaseModel'

const STORAGE_KEY = 'eba-erp:purchases:v1'

export class PurchaseStorageError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'PurchaseStorageError'
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isSupplier(value: unknown): value is Supplier {
  if (!isRecord(value)) return false
  return typeof value.id === 'string' && typeof value.name === 'string' &&
    (value.type === 'individual' || value.type === 'business') && typeof value.document === 'string' &&
    typeof value.phone === 'string' && typeof value.whatsapp === 'string' && typeof value.email === 'string' &&
    typeof value.postalCode === 'string' && typeof value.address === 'string' && typeof value.number === 'string' &&
    typeof value.neighborhood === 'string' && typeof value.city === 'string' && typeof value.state === 'string' &&
    typeof value.notes === 'string' && (value.status === 'active' || value.status === 'inactive') &&
    typeof value.createdAt === 'string' && typeof value.updatedAt === 'string'
}

function isPurchaseItem(value: unknown): value is PurchaseItem {
  if (!isRecord(value) || !isRecord(value.product)) return false
  const product = value.product
  const packageInfo = product.purchasePackage
  const validPackage = packageInfo === null || (isRecord(packageInfo) &&
    typeof packageInfo.purchaseUnit === 'string' && typeof packageInfo.contentQuantity === 'string' &&
    typeof packageInfo.packageCost === 'string')
  return typeof value.id === 'string' && typeof product.id === 'string' &&
    typeof product.name === 'string' && typeof product.code === 'string' && typeof product.category === 'string' &&
    typeof product.unit === 'string' && product.type === 'product' && typeof product.cost === 'string' &&
    (product.pricingMode === 'manual' || product.pricingMode === 'margin') &&
    typeof product.marginPercent === 'string' && typeof product.salePrice === 'string' &&
    typeof product.updatedAt === 'string' && Array.isArray(product.presentations) && validPackage && typeof value.purchaseUnit === 'string' &&
    typeof value.orderedQuantity === 'string' && Number(value.orderedQuantity) > 0 &&
    typeof value.unitCost === 'string' && Number(value.unitCost) > 0 &&
    typeof value.lineTotal === 'string' && Number.isFinite(Number(value.lineTotal))
}

function isPayment(value: unknown) {
  return isRecord(value) && typeof value.id === 'string' && typeof value.paidAt === 'string' &&
    Number.isFinite(Date.parse(value.paidAt)) && typeof value.amount === 'string' &&
    Number.isFinite(Number(value.amount)) && Number(value.amount) > 0 && typeof value.note === 'string'
}

function isInstallment(value: unknown): value is PurchaseInstallment {
  return isRecord(value) && typeof value.id === 'string' && Number.isInteger(value.number) &&
    typeof value.dueDate === 'string' && Number.isFinite(Date.parse(`${value.dueDate}T12:00:00`)) &&
    typeof value.amount === 'string' && Number.isFinite(Number(value.amount)) && Number(value.amount) > 0 &&
    Array.isArray(value.payments) && value.payments.every(isPayment) &&
    value.payments.reduce((sum: number, payment) => sum + Number((payment as { amount: string }).amount), 0) <= Number(value.amount) + 0.000001
}

function isReceiptLine(value: unknown) {
  return isRecord(value) && typeof value.purchaseItemId === 'string' && typeof value.idempotencyKey === 'string' &&
    typeof value.purchaseQuantity === 'string' && Number.isFinite(Number(value.purchaseQuantity)) &&
    Number(value.purchaseQuantity) > 0 && (value.stockMovementId === null || typeof value.stockMovementId === 'string')
}

function isReceipt(value: unknown): value is PurchaseReceipt {
  return isRecord(value) && typeof value.id === 'string' &&
    (value.status === 'pending' || value.status === 'confirmed') &&
    typeof value.receivedAt === 'string' && Number.isFinite(Date.parse(value.receivedAt)) &&
    typeof value.note === 'string' && Array.isArray(value.lines) && value.lines.length > 0 &&
    value.lines.every(isReceiptLine) &&
    (value.status === 'pending' ? value.lines.every((line) => (line as { stockMovementId: unknown }).stockMovementId === null)
      : value.lines.every((line) => typeof (line as { stockMovementId: unknown }).stockMovementId === 'string'))
}

function isPurchase(value: unknown): value is Purchase {
  if (!isRecord(value) || !isRecord(value.supplierSnapshot)) return false
  return typeof value.id === 'string' && typeof value.number === 'string' &&
    typeof value.supplierId === 'string' && typeof value.supplierSnapshot.id === 'string' &&
    typeof value.supplierSnapshot.name === 'string' && typeof value.supplierSnapshot.document === 'string' &&
    typeof value.purchaseDate === 'string' && Number.isFinite(Date.parse(`${value.purchaseDate}T12:00:00`)) &&
    Array.isArray(value.items) && value.items.length > 0 && value.items.every(isPurchaseItem) &&
    ['subtotal', 'discount', 'additionalCharges', 'freight', 'total'].every((field) =>
      typeof value[field] === 'string' && Number.isFinite(Number(value[field])) && Number(value[field]) >= 0) &&
    ['cash', 'credit', 'installments'].includes(String(value.paymentMode)) &&
    Array.isArray(value.installments) && value.installments.length > 0 && value.installments.every(isInstallment) &&
    Math.abs(value.installments.reduce((sum: number, installment) => sum + Number((installment as PurchaseInstallment).amount), 0) - Number(value.total)) <= 0.01 &&
    typeof value.notes === 'string' && Array.isArray(value.receipts) && value.receipts.every(isReceipt) &&
    value.receipts.filter((receipt) => (receipt as PurchaseReceipt).status === 'pending').length <= 1 &&
    typeof value.createdAt === 'string' && Number.isFinite(Date.parse(value.createdAt))
}

export function validatePurchaseState(value: unknown): value is PurchaseState {
  if (!isRecord(value) || value.version !== 1 || !Array.isArray(value.suppliers) || !Array.isArray(value.purchases)) return false
  if (!value.suppliers.every(isSupplier) || !value.purchases.every(isPurchase)) return false
  const suppliers = value.suppliers as Supplier[]
  const purchases = value.purchases as Purchase[]
  const supplierIds = suppliers.map((supplier) => supplier.id)
  const purchaseIds = purchases.map((purchase) => purchase.id)
  const purchaseNumbers = purchases.map((purchase) => purchase.number)
  if (new Set(supplierIds).size !== supplierIds.length || new Set(purchaseIds).size !== purchaseIds.length || new Set(purchaseNumbers).size !== purchaseNumbers.length) return false
  if (purchases.some((purchase) => !supplierIds.includes(purchase.supplierId) || purchase.supplierSnapshot.id !== purchase.supplierId)) return false
  return purchases.every((purchase) => {
    const lineIds = purchase.items.map((item) => item.id)
    if (new Set(lineIds).size !== lineIds.length) return false
    return purchase.receipts.every((receipt) => {
      const receiptLineIds = receipt.lines.map((line) => line.purchaseItemId)
      return new Set(receiptLineIds).size === receiptLineIds.length && receiptLineIds.every((id) => lineIds.includes(id))
    })
  })
}

export function loadPurchaseState(): PurchaseState {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    if (stored === null) return emptyPurchaseState()
    const parsed: unknown = JSON.parse(stored)
    if (!validatePurchaseState(parsed)) throw new PurchaseStorageError('Os dados locais de compras e fornecedores estão inconsistentes e foram preservados.')
    return parsed
  } catch (error) {
    if (error instanceof PurchaseStorageError) throw error
    throw new PurchaseStorageError('Não foi possível ler os dados locais de compras e fornecedores.')
  }
}

export function savePurchaseState(state: PurchaseState) {
  if (!validatePurchaseState(state)) throw new PurchaseStorageError('A gravação foi bloqueada para proteger a consistência dos dados de compras.')
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    throw new PurchaseStorageError('Não foi possível salvar os dados locais de compras e fornecedores.')
  }
}
