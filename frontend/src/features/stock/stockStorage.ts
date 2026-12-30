import type { CatalogItem } from '../catalog/types'
import { applyStockMovement, emptyStockState, withStockMinimum } from './stockModel.ts'
import type { StockContext } from './stockContext'
import type { StockBalance, StockMovement, StockMovementCommand, StockState } from './types'

const STORAGE_KEY = 'eba-erp:stock:v1'

export class StockStorageError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'StockStorageError'
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isStockBalance(value: unknown): value is StockBalance {
  if (!isRecord(value)) return false
  return typeof value.companyId === 'string' && typeof value.warehouseId === 'string' &&
    typeof value.productId === 'string' && typeof value.quantity === 'string' &&
    typeof value.minimumQuantity === 'string' && typeof value.updatedAt === 'string' &&
    Number.isFinite(Number(value.quantity)) && Number(value.quantity) >= 0 &&
    Number.isFinite(Number(value.minimumQuantity)) && Number(value.minimumQuantity) >= 0
}

function isStockMovement(value: unknown): value is StockMovement {
  if (!isRecord(value)) return false
  const validBase = typeof value.id === 'string' && value.id.length > 0 &&
    typeof value.idempotencyKey === 'string' && value.idempotencyKey.length > 0 &&
    typeof value.companyId === 'string' && typeof value.warehouseId === 'string' &&
    typeof value.productId === 'string' && typeof value.productName === 'string' &&
    typeof value.productCode === 'string' && ['entry', 'exit', 'loss', 'adjustment'].includes(String(value.type)) &&
    typeof value.quantity === 'string' && Number.isFinite(Number(value.quantity)) && Number(value.quantity) > 0 &&
    typeof value.unit === 'string' && typeof value.previousBalance === 'string' &&
    Number.isFinite(Number(value.previousBalance)) && Number(value.previousBalance) >= 0 &&
    typeof value.newBalance === 'string' && Number.isFinite(Number(value.newBalance)) && Number(value.newBalance) >= 0 &&
    typeof value.occurredAt === 'string' && Number.isFinite(Date.parse(value.occurredAt)) &&
    typeof value.recordedAt === 'string' && Number.isFinite(Date.parse(value.recordedAt)) &&
    typeof value.reason === 'string' && typeof value.note === 'string'
  if (!validBase) return false
  if (value.type !== 'entry' && !String(value.reason).trim()) return false
  if (value.type === 'entry' && (
    typeof value.purchaseUnit !== 'string' ||
    typeof value.purchaseQuantity !== 'string' ||
    !Number.isFinite(Number(value.purchaseQuantity)) || Number(value.purchaseQuantity) <= 0 ||
    typeof value.purchaseCost !== 'string' ||
    !Number.isFinite(Number(value.purchaseCost)) || Number(value.purchaseCost) <= 0
  )) return false
  return true
}

export function validateStockState(value: unknown): value is StockState {
  if (!isRecord(value) || value.version !== 1 || !Array.isArray(value.balances) || !Array.isArray(value.movements)) return false
  if (!value.balances.every(isStockBalance) || !value.movements.every(isStockMovement)) return false

  const balances = value.balances as StockBalance[]
  const movements = value.movements as StockMovement[]
  const balanceKeys = balances.map((balance) => `${balance.companyId}\u0000${balance.warehouseId}\u0000${balance.productId}`)
  if (new Set(balanceKeys).size !== balanceKeys.length) return false
  if (new Set(movements.map((movement) => movement.id)).size !== movements.length) return false
  if (new Set(movements.map((movement) => movement.idempotencyKey)).size !== movements.length) return false

  const historyBalances = new Map<string, number>()
  for (const movement of [...movements].reverse()) {
    const key = `${movement.companyId}\u0000${movement.warehouseId}\u0000${movement.productId}`
    const previous = Number(movement.previousBalance)
    const quantity = Number(movement.quantity)
    const next = Number(movement.newBalance)
    const expectedPrevious = historyBalances.get(key) ?? 0
    if (Math.abs(previous - expectedPrevious) > 0.000001) return false
    if (movement.type === 'entry' && Math.abs(next - previous - quantity) > 0.000001) return false
    if ((movement.type === 'exit' || movement.type === 'loss') && Math.abs(previous - quantity - next) > 0.000001) return false
    if (movement.type === 'adjustment' && Math.abs(Math.abs(next - previous) - quantity) > 0.000001) return false
    historyBalances.set(key, next)
  }

  const hasConsistentBalances = balances.every((balance) => {
    const key = `${balance.companyId}\u0000${balance.warehouseId}\u0000${balance.productId}`
    return Math.abs(Number(balance.quantity) - (historyBalances.get(key) ?? 0)) <= 0.000001
  })
  const hasBalanceForEveryHistory = [...historyBalances.keys()].every((key) => balanceKeys.includes(key))
  return hasConsistentBalances && hasBalanceForEveryHistory
}

export function loadStockState(): StockState {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    if (stored === null) return emptyStockState()
    const parsed: unknown = JSON.parse(stored)
    if (!validateStockState(parsed)) {
      throw new StockStorageError('Os dados locais do estoque estão inconsistentes. Foram preservados sem alterações.')
    }
    return parsed
  } catch (error) {
    if (error instanceof StockStorageError) throw error
    throw new StockStorageError('Não foi possível ler ou interpretar os dados locais do estoque.')
  }
}

export function saveStockState(state: StockState): void {
  if (!validateStockState(state)) throw new StockStorageError('A operação não foi salva porque quebraria a consistência entre saldos e histórico.')
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    throw new StockStorageError('Não foi possível salvar no armazenamento local do estoque.')
  }
}

export function saveMinimumQuantity(productId: string, minimumQuantity: string, context: StockContext): StockState {
  const state = loadStockState()
  const next = withStockMinimum(state, productId, minimumQuantity, context)
  saveStockState(next)
  return next
}

export function submitStockMovement(
  product: CatalogItem,
  command: StockMovementCommand,
  context: StockContext,
): { state: StockState; duplicate: boolean } {
  const state = loadStockState()
  const result = applyStockMovement(state, product, command, context)
  if (!result.duplicate) saveStockState(result.state)
  return { state: result.state, duplicate: result.duplicate }
}

/** Apply a receipt's stock entries as one storage write; validation failure writes none of them. */
export function submitStockMovementBatch(
  entries: Array<{ product: CatalogItem; command: StockMovementCommand }>,
  context: StockContext,
): { state: StockState; results: Array<{ idempotencyKey: string; movementId: string; duplicate: boolean }> } {
  if (entries.length === 0) throw new StockStorageError('O recebimento não contém itens para movimentar.')
  let next = loadStockState()
  const results: Array<{ idempotencyKey: string; movementId: string; duplicate: boolean }> = []
  for (const entry of entries) {
    const result = applyStockMovement(next, entry.product, entry.command, context)
    next = result.state
    if (!result.movement) throw new StockStorageError('Não foi possível recuperar a movimentação idempotente do recebimento.')
    results.push({ idempotencyKey: entry.command.idempotencyKey, movementId: result.movement.id, duplicate: result.duplicate })
  }
  if (results.some((result) => !result.duplicate)) saveStockState(next)
  return { state: next, results }
}
