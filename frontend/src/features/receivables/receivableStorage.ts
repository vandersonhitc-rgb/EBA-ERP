import { emptyReceivableState } from './receivableModel'
import type { ReceivableAccount, ReceivableReceipt, ReceivableState } from './types'

const STORAGE_KEY = 'eba-erp:receivables:v1'
export class ReceivableStorageError extends Error {
  constructor(message: string) { super(message); this.name = 'ReceivableStorageError' }
}
const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null
const dateOnly = (value: unknown) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(`${value}T12:00:00`))

function isReceipt(value: unknown): value is ReceivableReceipt {
  return record(value) && typeof value.id === 'string' && value.id.length > 0 && typeof value.receivedAt === 'string' && Number.isFinite(Date.parse(value.receivedAt)) &&
    typeof value.amount === 'string' && Number.isFinite(Number(value.amount)) && Number(value.amount) > 0 &&
    ['cash', 'pix', 'debit', 'credit', 'transfer', 'other'].includes(String(value.method)) && typeof value.note === 'string'
}

function isAccount(value: unknown): value is ReceivableAccount {
  if (!record(value)) return false
  const source = record(value.source) && (value.source.type === 'manual' || (value.source.type === 'sale' && typeof value.source.saleId === 'string' && typeof value.source.saleNumber === 'string'))
  const customer = value.customerSnapshot === null || (record(value.customerSnapshot) && typeof value.customerSnapshot.id === 'string' && typeof value.customerSnapshot.name === 'string' && typeof value.customerSnapshot.companyId === 'string')
  const cancelled = (value.cancelledAt === null && value.cancellationReason === null) || (typeof value.cancelledAt === 'string' && Number.isFinite(Date.parse(value.cancelledAt)) && typeof value.cancellationReason === 'string' && value.cancellationReason.trim().length >= 3)
  return typeof value.id === 'string' && value.id.length > 0 && typeof value.description === 'string' && value.description.trim().length > 0 &&
    (value.customerId === null || typeof value.customerId === 'string') && customer && (value.customerId === null ? value.customerSnapshot === null : record(value.customerSnapshot) && value.customerSnapshot.id === value.customerId) &&
    typeof value.documentNumber === 'string' && dateOnly(value.issueDate) && dateOnly(value.dueDate) && typeof value.originalAmount === 'string' && Number(value.originalAmount) > 0 && Number.isFinite(Number(value.originalAmount)) &&
    typeof value.observations === 'string' && Array.isArray(value.receipts) && value.receipts.every(isReceipt) && source && cancelled && typeof value.createdAt === 'string' && Number.isFinite(Date.parse(value.createdAt)) &&
    value.receipts.reduce((sum: number, receipt) => sum + Number((receipt as ReceivableReceipt).amount), 0) <= Number(value.originalAmount) + 0.000001
}

export function validateReceivableState(value: unknown): value is ReceivableState {
  if (!record(value) || value.version !== 1 || !Array.isArray(value.accounts) || !value.accounts.every(isAccount)) return false
  const accounts = value.accounts as ReceivableAccount[]
  if (new Set(accounts.map((account) => account.id)).size !== accounts.length) return false
  const saleIds = accounts.flatMap((account) => account.source.type === 'sale' ? [account.source.saleId] : [])
  const receiptIds = accounts.flatMap((account) => account.receipts.map((receipt) => receipt.id))
  return new Set(saleIds).size === saleIds.length && new Set(receiptIds).size === receiptIds.length
}

export function loadReceivableState(): ReceivableState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw === null) return emptyReceivableState()
    const parsed: unknown = JSON.parse(raw)
    if (!validateReceivableState(parsed)) throw new ReceivableStorageError('Os dados locais de Contas a Receber estão inconsistentes e foram preservados.')
    return parsed
  } catch (error) {
    if (error instanceof ReceivableStorageError) throw error
    throw new ReceivableStorageError('Não foi possível carregar Contas a Receber neste navegador.')
  }
}

export function saveReceivableState(state: ReceivableState) {
  if (!validateReceivableState(state)) throw new ReceivableStorageError('A alteração foi bloqueada para preservar a integridade das contas e recebimentos.')
  try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state)) }
  catch { throw new ReceivableStorageError('Não foi possível salvar Contas a Receber neste navegador.') }
}
