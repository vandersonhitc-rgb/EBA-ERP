import { emptyPayableState } from './payableModel'
import type { PayableAccount, PayablePayment, PayableState } from './types'

const STORAGE_KEY = 'eba-erp:payables:v1'

export class PayableStorageError extends Error {
  constructor(message: string) { super(message); this.name = 'PayableStorageError' }
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null
const isDate = (value: unknown) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(`${value}T12:00:00`))

function isPayment(value: unknown): value is PayablePayment {
  if (!isRecord(value)) return false
  return typeof value.id === 'string' && value.id.length > 0 && typeof value.paidAt === 'string' && Number.isFinite(Date.parse(value.paidAt)) &&
    typeof value.amount === 'string' && Number.isFinite(Number(value.amount)) && Number(value.amount) > 0 &&
    ['cash', 'pix', 'debit', 'credit', 'transfer', 'other'].includes(String(value.method)) && typeof value.note === 'string' &&
    (value.sourcePurchasePaymentId === undefined || typeof value.sourcePurchasePaymentId === 'string')
}

function isAccount(value: unknown): value is PayableAccount {
  if (!isRecord(value)) return false
  const sourceValid = isRecord(value.source) && (value.source.type === 'manual' ||
    (value.source.type === 'purchase' && typeof value.source.purchaseId === 'string' && typeof value.source.purchaseNumber === 'string' && typeof value.source.installmentId === 'string'))
  const supplierValid = value.supplierSnapshot === null || (isRecord(value.supplierSnapshot) && typeof value.supplierSnapshot.id === 'string' &&
    typeof value.supplierSnapshot.name === 'string' && typeof value.supplierSnapshot.document === 'string')
  const cancellationValid = (value.cancelledAt === null && value.cancellationReason === null) ||
    (typeof value.cancelledAt === 'string' && Number.isFinite(Date.parse(value.cancelledAt)) && typeof value.cancellationReason === 'string' && value.cancellationReason.trim().length >= 3)
  return typeof value.id === 'string' && value.id.length > 0 && typeof value.seriesId === 'string' && value.seriesId.length > 0 &&
    Number.isInteger(value.installmentNumber) && Number(value.installmentNumber) >= 1 && Number.isInteger(value.installmentCount) &&
    Number(value.installmentCount) >= Number(value.installmentNumber) && typeof value.description === 'string' && value.description.trim().length > 0 &&
    (value.supplierId === null || typeof value.supplierId === 'string') && supplierValid &&
    (value.supplierId === null ? value.supplierSnapshot === null : isRecord(value.supplierSnapshot) && value.supplierSnapshot.id === value.supplierId) &&
    typeof value.category === 'string' && value.category.trim().length > 0 && typeof value.documentNumber === 'string' &&
    isDate(value.issueDate) && isDate(value.dueDate) && typeof value.originalAmount === 'string' &&
    Number.isFinite(Number(value.originalAmount)) && Number(value.originalAmount) > 0 && typeof value.observations === 'string' &&
    Array.isArray(value.payments) && value.payments.every(isPayment) && sourceValid && cancellationValid &&
    typeof value.createdAt === 'string' && Number.isFinite(Date.parse(value.createdAt)) &&
    (value.payments as PayablePayment[]).reduce((sum, payment) => sum + Number(payment.amount), 0) <= Number(value.originalAmount) + 0.000001
}

export function validatePayableState(value: unknown): value is PayableState {
  if (!isRecord(value) || value.version !== 1 || !Array.isArray(value.accounts) || !value.accounts.every(isAccount)) return false
  const accounts = value.accounts as PayableAccount[]
  if (new Set(accounts.map((account) => account.id)).size !== accounts.length) return false
  const sourceKeys = accounts.flatMap((account) => account.source.type === 'purchase' ? [`${account.source.purchaseId}\u0000${account.source.installmentId}`] : [])
  if (new Set(sourceKeys).size !== sourceKeys.length) return false
  const paymentIds = accounts.flatMap((account) => account.payments.map((payment) => payment.id))
  if (new Set(paymentIds).size !== paymentIds.length) return false
  const sourcePaymentIds = accounts.flatMap((account) => account.payments.flatMap((payment) =>
    payment.sourcePurchasePaymentId ? [`${account.source.type === 'purchase' ? account.source.purchaseId : ''}\u0000${payment.sourcePurchasePaymentId}`] : []))
  return new Set(sourcePaymentIds).size === sourcePaymentIds.length
}

export function loadPayableState(): PayableState {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    if (stored === null) return emptyPayableState()
    const parsed: unknown = JSON.parse(stored)
    if (!validatePayableState(parsed)) throw new PayableStorageError('Os dados locais de Contas a Pagar estão inconsistentes e foram preservados.')
    return parsed
  } catch (error) {
    if (error instanceof PayableStorageError) throw error
    throw new PayableStorageError('Não foi possível carregar Contas a Pagar neste navegador.')
  }
}

export function savePayableState(state: PayableState) {
  if (!validatePayableState(state)) throw new PayableStorageError('A alteração foi bloqueada para preservar a integridade das contas e pagamentos.')
  try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state)) }
  catch { throw new PayableStorageError('Não foi possível salvar Contas a Pagar neste navegador.') }
}
