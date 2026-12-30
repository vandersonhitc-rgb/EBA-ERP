import type { CatalogItem } from '../catalog/types'
import { customerSnapshot as makeCustomerSnapshot } from '../customers/customerModel'
import type { Customer } from '../customers/types'
import type { StockMovementCommand } from '../stock/types'
import type { Sale, SaleDraft, SalePaymentMethod, SaleState } from './types'

export const emptySaleState = (): SaleState => ({ version: 1, sales: [] })

export function resetPaymentsForEmptyCart(id: string) {
  return [{ id, method: 'cash' as const, amount: null, installments: 1 }]
}

export const salePaymentMethods: Array<{ id: SalePaymentMethod; label: string }> = [
  { id: 'cash', label: 'Dinheiro' }, { id: 'pix', label: 'PIX' },
  { id: 'debit', label: 'Cartão de débito' }, { id: 'credit', label: 'Cartão de crédito' },
  { id: 'transfer', label: 'Transferência bancária' }, { id: 'store_credit', label: 'Crediário' },
  { id: 'other', label: 'Outros' },
]

const cents = (value: number) => Math.round((value + Number.EPSILON) * 100)
const fromCents = (value: number) => (value / 100).toFixed(2)

/** Parse plain or Brazilian currency text (12.50, 12,50 or 1.234,50) without losing cents. */
export function parseCurrencyAmount(value: string): number {
  const raw = value.trim().replace(/\s/g, '')
  if (!raw) return Number.NaN
  const negative = raw.startsWith('-')
  const unsigned = raw.replace(/^[+-]/, '')
  let normalized: string
  if (unsigned.includes(',')) {
    if (!/^\d+(?:\.\d{3})*,\d{0,2}$/.test(unsigned)) return Number.NaN
    normalized = unsigned.replace(/\./g, '').replace(',', '.')
  } else if (/^\d{1,3}(?:\.\d{3})+$/.test(unsigned)) {
    normalized = unsigned.replace(/\./g, '')
  } else {
    if (!/^\d+(?:\.\d{0,2})?$/.test(unsigned)) return Number.NaN
    normalized = unsigned
  }
  const amount = Number(normalized)
  return Number.isFinite(amount) ? (negative ? -amount : amount) : Number.NaN
}

export function effectivePaymentAmounts(
  payments: Array<{ amount: string | null }>,
  total: string,
): number[] {
  return payments.map((payment) => parseCurrencyAmount(payment.amount ?? (payments.length === 1 ? total : '')))
}

export function salePaymentTotal(payments: Array<{ amount: string | null }>, total: string): number {
  return effectivePaymentAmounts(payments, total).reduce((sum, amount) => sum + (Number.isFinite(amount) ? amount : 0), 0)
}

export function isSalePaymentBalanced(payments: Array<{ amount: string | null }>, total: string): boolean {
  const target = parseCurrencyAmount(total)
  const amounts = effectivePaymentAmounts(payments, total)
  return Number.isFinite(target) && target > 0 && amounts.length > 0 && amounts.every((amount) => Number.isFinite(amount) && amount > 0) &&
    amounts.reduce((sum, amount) => sum + cents(amount), 0) === cents(target)
}

export function saleTotals(lines: Array<{ quantity: number; unitPrice: string }>, discount: string) {
  const subtotalCents = lines.reduce((sum, line) => sum + cents(Number(line.unitPrice) * line.quantity), 0)
  const discountValue = parseCurrencyAmount(discount)
  const discountCents = Number.isFinite(discountValue) ? cents(discountValue) : 0
  return {
    subtotal: fromCents(subtotalCents),
    discount: fromCents(discountCents),
    total: fromCents(subtotalCents - discountCents),
  }
}

export function createPendingSale(
  state: SaleState,
  catalog: CatalogItem[],
  draft: SaleDraft,
  ids: { saleId: string; lineIds: string[]; paymentIds: string[] },
  customers: Customer[] = [],
  companyId?: string,
): Sale {
  if (!Number.isFinite(Date.parse(draft.occurredAt))) throw new Error('Informe uma data e hora válidas para a venda.')
  if (!draft.lines.length) throw new Error('Adicione pelo menos um produto ao carrinho.')
  if (draft.lines.length !== ids.lineIds.length) throw new Error('Não foi possível identificar todos os itens da venda.')
  const seenLines = new Set<string>()
  const lines = draft.lines.map((entry, index) => {
    const key = `${entry.productId}\u0000${entry.presentationId ?? ''}`
    if (seenLines.has(key)) throw new Error('Remova os itens duplicados do carrinho antes de finalizar.')
    seenLines.add(key)
    const product = catalog.find((item) => item.id === entry.productId && item.type === 'product')
    if (!product) throw new Error('Um produto não está mais disponível no catálogo. Atualize a tela e tente novamente.')
    if (!Number.isInteger(entry.quantity) || entry.quantity <= 0) throw new Error(`Informe uma quantidade inteira positiva para ${product.name}.`)
    const presentation = entry.presentationId
      ? product.presentations.find((item) => item.id === entry.presentationId)
      : null
    if (entry.presentationId && !presentation) throw new Error(`A apresentação de ${product.name} não está mais disponível.`)
    if (!entry.presentationId && product.presentations.length > 0) throw new Error(`Selecione uma apresentação cadastrada para ${product.name}.`)
    const unitPrice = Number(presentation?.salePrice ?? product.salePrice)
    const controlQuantity = Number(presentation?.controlQuantity ?? '1')
    if (!Number.isFinite(unitPrice) || unitPrice <= 0) throw new Error(`O preço de venda de ${product.name} deve ser maior que zero.`)
    if (!Number.isFinite(controlQuantity) || controlQuantity <= 0) throw new Error(`A conversão de ${product.name} deve ser maior que zero.`)
    const normalizedProduct = {
      ...product,
      purchasePackage: product.purchasePackage ? { ...product.purchasePackage } : null,
      presentations: product.presentations.map((item) => ({ ...item })),
    }
    return {
      id: ids.lineIds[index],
      product: normalizedProduct,
      presentationId: presentation?.id ?? null,
      presentationDescription: presentation?.description ?? product.name,
      saleUnit: presentation ? product.unit : product.unit,
      controlQuantity: controlQuantity.toFixed(6),
      quantity: entry.quantity,
      unitPrice: fromCents(cents(unitPrice)),
      lineTotal: fromCents(cents(unitPrice) * entry.quantity),
      idempotencyKey: `sale:${ids.saleId}:${ids.lineIds[index]}`,
      stockMovementId: null,
    }
  })
  const subtotalCents = lines.reduce((sum, line) => sum + cents(Number(line.lineTotal)), 0)
  const discountValue = parseCurrencyAmount(draft.discount)
  if (!Number.isFinite(discountValue) || discountValue < 0) throw new Error('Informe um desconto válido, igual ou maior que zero.')
  const discountCents = cents(discountValue)
  if (discountCents > subtotalCents) throw new Error('O desconto não pode superar o subtotal da venda.')
  const totalCents = subtotalCents - discountCents
  if (totalCents <= 0) throw new Error('O total da venda deve ser maior que zero.')
  const customer = draft.customerId
    ? customers.find((item) => item.id === draft.customerId && item.companyId === companyId && item.status === 'active')
    : undefined
  if (draft.customerId && !customer) throw new Error('O cliente selecionado não está ativo no contexto atual. Atualize a seleção ou continue sem identificar o cliente.')
  if (!draft.payments.length || draft.payments.length !== ids.paymentIds.length) throw new Error('Informe ao menos uma forma de pagamento.')
  const payments = draft.payments.map((payment, index) => {
    if (!salePaymentMethods.some((method) => method.id === payment.method)) throw new Error('Selecione uma forma de pagamento válida.')
    const amount = parseCurrencyAmount(payment.amount)
    if (!Number.isFinite(amount) || amount <= 0) throw new Error('Cada forma de pagamento deve ter um valor maior que zero.')
    if (!Number.isInteger(payment.installments) || payment.installments < 1 || payment.installments > 24) throw new Error('O parcelamento deve ter entre 1 e 24 parcelas.')
    if (payment.method !== 'credit' && payment.installments !== 1) throw new Error('Somente cartão de crédito pode ser parcelado nesta etapa.')
    return { id: ids.paymentIds[index], method: payment.method, amount: fromCents(cents(amount)), installments: payment.installments }
  })
  if (!isSalePaymentBalanced(payments, fromCents(totalCents))) {
    throw new Error('A soma das formas de pagamento deve ser igual ao total da venda.')
  }
  const hasStoreCredit = payments.some((payment) => payment.method === 'store_credit')
  const creditDueDate = draft.creditDueDate ?? null
  if (hasStoreCredit && !customer) throw new Error('Selecione um cliente para registrar uma venda no crediário.')
  if (hasStoreCredit && (!creditDueDate || !/^\d{4}-\d{2}-\d{2}$/.test(creditDueDate) || !Number.isFinite(Date.parse(`${creditDueDate}T12:00:00`)))) {
    throw new Error('Informe um vencimento válido para o crediário.')
  }
  const occurredAt = new Date(draft.occurredAt).toISOString()
  const datePrefix = occurredAt.slice(0, 10).replaceAll('-', '')
  const numberPrefix = `VD-${datePrefix}-`
  const sequence = state.sales.filter((sale) => sale.number.startsWith(numberPrefix)).length + 1
  return {
    id: ids.saleId,
    number: `${numberPrefix}${String(sequence).padStart(4, '0')}`,
    status: 'pending',
    occurredAt,
    lines,
    subtotal: fromCents(subtotalCents),
    discount: fromCents(discountCents),
    total: fromCents(totalCents),
    payments,
    customer: customer ? makeCustomerSnapshot(customer) : null,
    creditDueDate: hasStoreCredit ? creditDueDate : null,
    confirmedAt: null,
  }
}

export function stockCommandsForSale(sale: Sale): Array<{ product: CatalogItem; command: StockMovementCommand }> {
  return sale.lines.map((line) => ({
    product: line.product,
    command: {
      idempotencyKey: line.idempotencyKey,
      type: 'exit',
      quantity: (Number(line.controlQuantity) * line.quantity).toFixed(6),
      unit: line.product.unit,
      occurredAt: sale.occurredAt,
      reason: `Venda ${sale.number}`,
      note: `${line.quantity} × ${line.presentationDescription}`,
    },
  }))
}

export function confirmPendingSale(sale: Sale, movementIds: Record<string, string>, confirmedAt = new Date().toISOString()): Sale {
  if (sale.status !== 'pending') throw new Error('Esta venda já foi confirmada.')
  return {
    ...sale,
    status: 'confirmed',
    confirmedAt,
    lines: sale.lines.map((line) => {
      const stockMovementId = movementIds[line.idempotencyKey]
      if (!stockMovementId) throw new Error('A baixa de um item não foi confirmada. A venda continua pendente para recuperação.')
      return { ...line, stockMovementId }
    }),
  }
}
