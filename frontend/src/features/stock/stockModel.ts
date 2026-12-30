import type { CatalogItem } from '../catalog/types'
import type { StockContext } from './stockContext'
import type { StockBalance, StockMovement, StockMovementCommand, StockState } from './types'

export const emptyStockState = (): StockState => ({ version: 1, balances: [], movements: [] })

const balanceKey = (companyId: string, warehouseId: string, productId: string) =>
  `${companyId}\u0000${warehouseId}\u0000${productId}`

export function findStockBalance(
  state: StockState,
  productId: string,
  context: StockContext,
): StockBalance | undefined {
  return state.balances.find((balance) =>
    balance.companyId === context.companyId &&
    balance.warehouseId === context.warehouseId &&
    balance.productId === productId,
  )
}

export function stockQuantity(state: StockState, productId: string, context: StockContext): number {
  return Number(findStockBalance(state, productId, context)?.quantity ?? '0')
}

export function withStockMinimum(
  state: StockState,
  productId: string,
  minimumQuantity: string,
  context: StockContext,
  updatedAt = new Date().toISOString(),
): StockState {
  const minimum = Number(minimumQuantity)
  if (!Number.isFinite(minimum) || minimum < 0) throw new Error('O estoque mínimo deve ser um valor válido, igual ou maior que zero.')
  const key = balanceKey(context.companyId, context.warehouseId, productId)
  const current = findStockBalance(state, productId, context)
  const nextBalance: StockBalance = {
    companyId: context.companyId,
    warehouseId: context.warehouseId,
    productId,
    quantity: current?.quantity ?? '0',
    minimumQuantity: minimum.toFixed(6),
    updatedAt,
  }
  return {
    ...state,
    balances: current
      ? state.balances.map((balance) => balanceKey(balance.companyId, balance.warehouseId, balance.productId) === key ? nextBalance : balance)
      : [...state.balances, nextBalance],
  }
}

export type ApplyMovementResult = { state: StockState; duplicate: boolean; movement?: StockMovement }

export function applyStockMovement(
  state: StockState,
  product: CatalogItem,
  command: StockMovementCommand,
  context: StockContext,
  ids: { movementId: string; recordedAt: string } = { movementId: crypto.randomUUID(), recordedAt: new Date().toISOString() },
): ApplyMovementResult {
  if (product.type !== 'product') throw new Error('Serviços não podem receber movimentações de estoque.')
  const idempotencyKey = command.idempotencyKey.trim()
  if (!idempotencyKey) throw new Error('A movimentação não possui chave de idempotência.')
  const duplicate = state.movements.find((movement) => movement.idempotencyKey === idempotencyKey)
  if (duplicate) return { state, duplicate: true, movement: duplicate }

  const previous = stockQuantity(state, product.id, context)
  const inputQuantity = Number(command.quantity)
  if (command.type !== 'adjustment' && (!Number.isFinite(inputQuantity) || inputQuantity <= 0)) {
    throw new Error('Informe uma quantidade positiva e válida.')
  }
  if (!command.occurredAt || !Number.isFinite(Date.parse(command.occurredAt))) throw new Error('Informe uma data válida para a movimentação.')

  const reason = command.reason.trim()
  if ((command.type === 'exit' || command.type === 'loss' || command.type === 'adjustment') && !reason) {
    throw new Error('Informe a justificativa da movimentação.')
  }

  let controlQuantity: number
  let purchaseUnit: string | undefined
  let purchaseQuantity: string | undefined
  let purchaseCost: string | undefined
  let next: number
  if (command.type === 'entry') {
    const unit = command.unit.trim()
    const packageInfo = product.purchasePackage
    const normalizedInputUnit = unit.toLocaleLowerCase('pt-BR')
    const controlUnit = product.unit.trim().toLocaleLowerCase('pt-BR')
    if (packageInfo) {
      if (normalizedInputUnit !== packageInfo.purchaseUnit.trim().toLocaleLowerCase('pt-BR')) {
        throw new Error(`A unidade de entrada deve ser ${packageInfo.purchaseUnit}.`)
      }
      const packageContent = Number(packageInfo.contentQuantity)
      if (!Number.isFinite(packageContent) || packageContent <= 0) throw new Error('A conversão da embalagem cadastrada é inválida.')
      controlQuantity = inputQuantity * packageContent
      purchaseUnit = packageInfo.purchaseUnit
      purchaseQuantity = inputQuantity.toFixed(6)
      const cost = Number(command.purchaseCost)
      if (!Number.isFinite(cost) || cost <= 0) throw new Error('Informe o custo total positivo desta entrada.')
      purchaseCost = cost.toFixed(2)
    } else {
      if (normalizedInputUnit !== controlUnit) throw new Error(`Informe a quantidade na unidade de controle (${product.unit}).`)
      controlQuantity = inputQuantity
      const cost = Number(command.purchaseCost)
      if (!Number.isFinite(cost) || cost <= 0) throw new Error('Informe o custo total positivo desta entrada.')
      purchaseUnit = product.unit
      purchaseQuantity = inputQuantity.toFixed(6)
      purchaseCost = cost.toFixed(2)
    }
    next = previous + controlQuantity
  } else if (command.type === 'adjustment') {
    const target = Number(command.targetBalance)
    if (!Number.isFinite(target) || target < 0) throw new Error('O saldo corrigido deve ser um valor válido, igual ou maior que zero.')
    if (target === previous) throw new Error('O saldo informado já é o saldo atual; não há ajuste a registrar.')
    next = target
    controlQuantity = Math.abs(target - previous)
  } else {
    if (command.unit.trim().toLocaleLowerCase('pt-BR') !== product.unit.trim().toLocaleLowerCase('pt-BR')) {
      throw new Error(`Informe a quantidade na unidade de controle (${product.unit}).`)
    }
    controlQuantity = inputQuantity
    next = previous - controlQuantity
    if (next < 0) throw new Error('Movimentação bloqueada: o saldo não pode ficar negativo.')
  }
  if (!Number.isFinite(controlQuantity) || !Number.isFinite(next) || controlQuantity <= 0 || next < 0) {
    throw new Error('A quantidade calculada é inválida. Revise os valores informados.')
  }

  const balanceKeyValue = balanceKey(context.companyId, context.warehouseId, product.id)
  const currentBalance = findStockBalance(state, product.id, context)
  const balance: StockBalance = {
    companyId: context.companyId,
    warehouseId: context.warehouseId,
    productId: product.id,
    quantity: next.toFixed(6),
    minimumQuantity: currentBalance?.minimumQuantity ?? '0',
    updatedAt: ids.recordedAt,
  }
  const movement: StockMovement = {
    id: ids.movementId,
    idempotencyKey,
    companyId: context.companyId,
    warehouseId: context.warehouseId,
    productId: product.id,
    productName: product.name,
    productCode: product.code,
    type: command.type,
    quantity: controlQuantity.toFixed(6),
    unit: product.unit,
    previousBalance: previous.toFixed(6),
    newBalance: next.toFixed(6),
    occurredAt: new Date(command.occurredAt).toISOString(),
    recordedAt: ids.recordedAt,
    reason,
    note: command.note.trim(),
    ...(purchaseUnit ? { purchaseUnit } : {}),
    ...(purchaseQuantity ? { purchaseQuantity } : {}),
    ...(purchaseCost ? { purchaseCost } : {}),
  }

  return {
    duplicate: false,
    movement,
    state: {
      ...state,
      balances: currentBalance
        ? state.balances.map((entry) => balanceKey(entry.companyId, entry.warehouseId, entry.productId) === balanceKeyValue ? balance : entry)
        : [...state.balances, balance],
      movements: [movement, ...state.movements],
    },
  }
}
