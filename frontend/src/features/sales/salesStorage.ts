import { emptySaleState } from './salesModel'
import type { CustomerSnapshot } from '../customers/types'
import type { Sale, SaleLine, SalePayment, SaleState } from './types'

const STORAGE_KEY = 'eba-erp:sales:v1'

export class SaleStorageError extends Error {
  constructor(message: string) { super(message); this.name = 'SaleStorageError' }
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null

function isSaleLine(value: unknown): value is SaleLine {
  if (!isRecord(value) || !isRecord(value.product)) return false
  const product = value.product
  const packageInfo = product.purchasePackage
  const validPackage = packageInfo === null || (isRecord(packageInfo) && typeof packageInfo.purchaseUnit === 'string' && typeof packageInfo.contentQuantity === 'string' && typeof packageInfo.packageCost === 'string')
  return typeof value.id === 'string' && typeof product.id === 'string' && product.type === 'product' &&
    typeof product.name === 'string' && typeof product.code === 'string' && typeof product.category === 'string' && typeof product.unit === 'string' &&
    typeof product.cost === 'string' && (product.pricingMode === 'manual' || product.pricingMode === 'margin') &&
    typeof product.marginPercent === 'string' && typeof product.salePrice === 'string' && typeof product.updatedAt === 'string' &&
    Array.isArray(product.presentations) && validPackage &&
    (value.presentationId === null || typeof value.presentationId === 'string') && typeof value.presentationDescription === 'string' &&
    typeof value.saleUnit === 'string' && typeof value.controlQuantity === 'string' && Number(value.controlQuantity) > 0 &&
    Number.isInteger(value.quantity) && Number(value.quantity) > 0 && typeof value.unitPrice === 'string' && Number(value.unitPrice) > 0 &&
    typeof value.lineTotal === 'string' && Number(value.lineTotal) > 0 && typeof value.idempotencyKey === 'string' &&
    (value.stockMovementId === null || typeof value.stockMovementId === 'string')
}

function isPayment(value: unknown): value is SalePayment {
  return isRecord(value) && typeof value.id === 'string' &&
    ['cash', 'pix', 'debit', 'credit', 'transfer', 'store_credit', 'other'].includes(String(value.method)) &&
    typeof value.amount === 'string' && Number(value.amount) > 0 && Number.isFinite(Number(value.amount)) &&
    Number.isInteger(value.installments) && Number(value.installments) >= 1 && Number(value.installments) <= 24
}

function isCustomerSnapshot(value: unknown): value is CustomerSnapshot {
  if (!isRecord(value)) return false
  return typeof value.id === 'string' && typeof value.companyId === 'string' && typeof value.name === 'string' &&
    (value.type === 'individual' || value.type === 'business') && typeof value.document === 'string' &&
    ['phone', 'whatsapp', 'email', 'postalCode', 'address', 'number', 'neighborhood', 'city', 'state'].every((field) => typeof value[field] === 'string')
}

function isSale(value: unknown): value is Sale {
  if (!isRecord(value)) return false
  return typeof value.id === 'string' && typeof value.number === 'string' &&
    (value.status === 'pending' || value.status === 'confirmed') && typeof value.occurredAt === 'string' && Number.isFinite(Date.parse(value.occurredAt)) &&
    Array.isArray(value.lines) && value.lines.length > 0 && value.lines.every(isSaleLine) &&
    ['subtotal', 'discount', 'total'].every((key) => typeof value[key] === 'string' && Number.isFinite(Number(value[key])) && Number(value[key]) >= 0) &&
    Array.isArray(value.payments) && value.payments.length > 0 && value.payments.every(isPayment) &&
    Math.abs(value.payments.reduce((sum: number, payment) => sum + Number((payment as SalePayment).amount), 0) - Number(value.total)) < 0.005 &&
    (!('customer' in value) || value.customer === null || isCustomerSnapshot(value.customer)) &&
    (!('creditDueDate' in value) || value.creditDueDate === null || (typeof value.creditDueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.creditDueDate) && Number.isFinite(Date.parse(`${value.creditDueDate}T12:00:00`)))) &&
    (value.status === 'pending' ? value.confirmedAt === null && value.lines.every((line) => (line as SaleLine).stockMovementId === null)
      : typeof value.confirmedAt === 'string' && Number.isFinite(Date.parse(value.confirmedAt)) && value.lines.every((line) => typeof (line as SaleLine).stockMovementId === 'string'))
}

export function validateSaleState(value: unknown): value is SaleState {
  if (!isRecord(value) || value.version !== 1 || !Array.isArray(value.sales) || !value.sales.every(isSale)) return false
  const sales = value.sales as Sale[]
  if (new Set(sales.map((sale) => sale.id)).size !== sales.length || new Set(sales.map((sale) => sale.number)).size !== sales.length) return false
  return sales.every((sale) => {
    const lineIds = sale.lines.map((line) => line.id)
    const idempotencyKeys = sale.lines.map((line) => line.idempotencyKey)
    return new Set(lineIds).size === lineIds.length && new Set(idempotencyKeys).size === idempotencyKeys.length &&
      sale.lines.every((line) => Math.abs(Number(line.unitPrice) * line.quantity - Number(line.lineTotal)) < 0.005) &&
      Math.abs(sale.lines.reduce((sum, line) => sum + Number(line.lineTotal), 0) - Number(sale.subtotal)) < 0.005 &&
      Math.abs(Number(sale.subtotal) - Number(sale.discount) - Number(sale.total)) < 0.005
  })
}

export function loadSaleState(): SaleState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw === null) return emptySaleState()
    const parsed: unknown = JSON.parse(raw)
    if (!validateSaleState(parsed)) throw new SaleStorageError('O histórico local de vendas está inconsistente e foi preservado sem alterações.')
    return parsed
  } catch (error) {
    if (error instanceof SaleStorageError) throw error
    throw new SaleStorageError('Não foi possível carregar o histórico local de vendas.')
  }
}

export function saveSaleState(state: SaleState) {
  if (!validateSaleState(state)) throw new SaleStorageError('A venda não foi salva porque os dados não passaram na validação de consistência.')
  try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state)) }
  catch { throw new SaleStorageError('Não foi possível salvar o histórico local de vendas.') }
}
