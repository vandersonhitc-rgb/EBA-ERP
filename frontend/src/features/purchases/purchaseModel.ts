import type { CatalogItem } from '../catalog/types'
import type { StockMovementCommand } from '../stock/types'
import type {
  Purchase, PurchaseDraft, PurchaseInstallment, PurchaseReceipt, PurchaseReceiptDraft,
  PurchaseState, Supplier, SupplierType,
} from './types'

export const emptyPurchaseState = (): PurchaseState => ({ version: 1, suppliers: [], purchases: [] })

export function digitsOnly(value: string) {
  return value.replace(/\D/g, '')
}

export function isValidBrazilianDocument(value: string, type: SupplierType) {
  const digits = digitsOnly(value)
  const expectedLength = type === 'individual' ? 11 : 14
  if (!digits) return true
  if (digits.length !== expectedLength || /^([0-9])\1+$/.test(digits)) return false

  const calculateDigit = (base: string, weights: number[]) => {
    const sum = [...base].reduce((total, digit, index) => total + Number(digit) * weights[index], 0)
    const remainder = sum % 11
    return remainder < 2 ? 0 : 11 - remainder
  }

  if (type === 'individual') {
    const first = calculateDigit(digits.slice(0, 9), [10, 9, 8, 7, 6, 5, 4, 3, 2])
    const second = calculateDigit(digits.slice(0, 9) + first, [11, 10, 9, 8, 7, 6, 5, 4, 3, 2])
    return first === Number(digits[9]) && second === Number(digits[10])
  }

  const first = calculateDigit(digits.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])
  const second = calculateDigit(digits.slice(0, 12) + first, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])
  return first === Number(digits[12]) && second === Number(digits[13])
}

export function validateSupplierDraft(draft: Omit<Supplier, 'id' | 'createdAt' | 'updatedAt'>, existing: Supplier[]) {
  const name = draft.name.trim()
  if (!name) return { error: 'Informe o nome ou a razão social.' }
  if (draft.document.trim() && !isValidBrazilianDocument(draft.document, draft.type)) {
    return { error: draft.type === 'individual' ? 'O CPF informado é inválido.' : 'O CNPJ informado é inválido.' }
  }
  const normalizedDocument = digitsOnly(draft.document)
  if (normalizedDocument && existing.some((supplier) => digitsOnly(supplier.document) === normalizedDocument)) {
    return { error: 'Já existe um fornecedor cadastrado com este CPF/CNPJ.' }
  }
  if (draft.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim())) {
    return { error: 'Informe um e-mail válido.' }
  }
  if (draft.state.trim() && !/^[a-z]{2}$/i.test(draft.state.trim())) {
    return { error: 'Informe a sigla do estado com duas letras.' }
  }
  return { supplier: { ...draft, name, document: normalizedDocument } }
}

export function saveSupplier(state: PurchaseState, supplier: Supplier) {
  const exists = state.suppliers.some((current) => current.id === supplier.id)
  return { ...state, suppliers: exists
    ? state.suppliers.map((current) => current.id === supplier.id ? supplier : current)
    : [supplier, ...state.suppliers] }
}

export function deleteSupplier(state: PurchaseState, supplierId: string) {
  if (state.purchases.some((purchase) => purchase.supplierId === supplierId)) {
    throw new Error('Este fornecedor possui compras vinculadas. Inative o cadastro para preservar o histórico.')
  }
  return { ...state, suppliers: state.suppliers.filter((supplier) => supplier.id !== supplierId) }
}

export function purchaseTotals(items: Array<{ quantity: string; unitCost: string }>, discount: string, additionalCharges: string, freight: string) {
  const subtotal = items.reduce((sum, item) => sum + Number(item.quantity) * Number(item.unitCost), 0)
  const safeSubtotal = Math.round((subtotal + Number.EPSILON) * 100) / 100
  const total = Math.round((safeSubtotal - Number(discount) + Number(additionalCharges) + Number(freight) + Number.EPSILON) * 100) / 100
  return { subtotal: safeSubtotal, total }
}

export function installmentAmounts(total: number, count: number) {
  if (!Number.isInteger(count) || count < 1) throw new Error('Informe uma quantidade válida de parcelas.')
  const totalCents = Math.round(total * 100)
  const baseCents = Math.floor(totalCents / count)
  const remainder = totalCents - baseCents * count
  return Array.from({ length: count }, (_, index) => (baseCents + (index < remainder ? 1 : 0)) / 100)
}

export function createPurchase(
  state: PurchaseState,
  suppliers: Supplier[],
  catalog: CatalogItem[],
  draft: PurchaseDraft,
  ids: { purchaseId: string; itemIds: string[]; installmentIds: string[]; createdAt: string },
): Purchase {
  const supplier = suppliers.find((item) => item.id === draft.supplierId && item.status === 'active')
  if (!supplier) throw new Error('Selecione um fornecedor ativo.')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.purchaseDate) || !Number.isFinite(Date.parse(`${draft.purchaseDate}T12:00:00`))) {
    throw new Error('Informe uma data de compra válida.')
  }
  if (draft.items.length === 0) throw new Error('Adicione pelo menos um produto à compra.')
  if (ids.itemIds.length !== draft.items.length) throw new Error('Não foi possível identificar todos os itens da compra.')

  const items = draft.items.map((line, index) => {
    const product = catalog.find((item) => item.id === line.productId && item.type === 'product')
    if (!product) throw new Error('Um dos produtos não está mais disponível no catálogo. Atualize a tela antes de continuar.')
    const quantity = Number(line.quantity)
    const unitCost = Number(line.unitCost)
    if (!Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(unitCost) || unitCost <= 0) {
      throw new Error(`Informe quantidade e custo unitário positivos para ${product.name}.`)
    }
    const normalizedQuantity = quantity.toFixed(6)
    const normalizedUnitCost = unitCost.toFixed(2)
    const lineTotal = Math.round((quantity * unitCost + Number.EPSILON) * 100) / 100
    return {
      id: ids.itemIds[index],
      product: {
        ...product,
        purchasePackage: product.purchasePackage ? { ...product.purchasePackage } : null,
        presentations: product.presentations.map((presentation) => ({ ...presentation })),
      },
      purchaseUnit: product.purchasePackage?.purchaseUnit ?? product.unit,
      orderedQuantity: normalizedQuantity,
      unitCost: normalizedUnitCost,
      lineTotal: lineTotal.toFixed(2),
    }
  })

  const subtotal = items.reduce((sum, item) => sum + Number(item.lineTotal), 0)
  const discount = Number(draft.discount)
  const additionalCharges = Number(draft.additionalCharges)
  const freight = Number(draft.freight)
  if (![discount, additionalCharges, freight].every((amount) => Number.isFinite(amount) && amount >= 0)) {
    throw new Error('Desconto, acréscimos e frete devem ser valores iguais ou maiores que zero.')
  }
  if (discount > subtotal) throw new Error('O desconto não pode ser maior que o subtotal dos produtos.')
  const total = Math.round((subtotal - discount + additionalCharges + freight + Number.EPSILON) * 100) / 100
  if (total <= 0) throw new Error('O total da compra deve ser maior que zero.')

  const count = draft.paymentMode === 'installments' ? draft.installments.length : 1
  if (draft.paymentMode === 'installments' && count < 2) throw new Error('Informe ao menos duas parcelas.')
  if (draft.paymentMode !== 'installments' && count !== 1) throw new Error('As modalidades à vista e a prazo usam uma parcela.')
  if (ids.installmentIds.length !== count) throw new Error('Não foi possível identificar as parcelas da compra.')
  const amounts = installmentAmounts(total, count)
  const installments: PurchaseInstallment[] = draft.installments.map((installment, index) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(installment.dueDate) || !Number.isFinite(Date.parse(`${installment.dueDate}T12:00:00`))) {
      throw new Error(`Informe a data de vencimento da parcela ${index + 1}.`)
    }
    const paid = Number(installment.paidAmount)
    if (!Number.isFinite(paid) || paid < 0 || paid > amounts[index]) {
      throw new Error(`O valor pago na parcela ${index + 1} deve estar entre zero e o valor da parcela.`)
    }
    const payments = paid > 0 ? [{
      id: `${ids.installmentIds[index]}-initial-payment`,
      paidAt: new Date(`${installment.paidAt || draft.purchaseDate}T12:00:00`).toISOString(),
      amount: paid.toFixed(2),
      note: 'Pagamento informado no registro da compra',
    }] : []
    return { id: ids.installmentIds[index], number: index + 1, dueDate: installment.dueDate, amount: amounts[index].toFixed(2), payments }
  })

  const dateKey = draft.purchaseDate.replaceAll('-', '')
  const prefix = `CMP-${dateKey}-`
  const sequence = state.purchases.filter((purchase) => purchase.number.startsWith(prefix)).length + 1
  return {
    id: ids.purchaseId,
    number: `${prefix}${String(sequence).padStart(4, '0')}`,
    supplierId: supplier.id,
    supplierSnapshot: { id: supplier.id, name: supplier.name, document: supplier.document },
    purchaseDate: draft.purchaseDate,
    items,
    subtotal: subtotal.toFixed(2),
    discount: discount.toFixed(2),
    additionalCharges: additionalCharges.toFixed(2),
    freight: freight.toFixed(2),
    total: total.toFixed(2),
    paymentMode: draft.paymentMode,
    installments,
    notes: draft.notes.trim(),
    receipts: [],
    createdAt: ids.createdAt,
  }
}

export function receivedPurchaseQuantity(purchase: Purchase, purchaseItemId: string) {
  return purchase.receipts
    .filter((receipt) => receipt.status === 'confirmed')
    .flatMap((receipt) => receipt.lines)
    .filter((line) => line.purchaseItemId === purchaseItemId)
    .reduce((total, line) => total + Number(line.purchaseQuantity), 0)
}

export function purchaseReceiptStatus(purchase: Purchase): 'pending' | 'partial' | 'received' {
  const received = purchase.items.map((item) => receivedPurchaseQuantity(purchase, item.id))
  if (received.every((quantity, index) => quantity >= Number(purchase.items[index].orderedQuantity) - 0.000001)) return 'received'
  return received.some((quantity) => quantity > 0) ? 'partial' : 'pending'
}

export function createPendingReceipt(purchase: Purchase, draft: PurchaseReceiptDraft): PurchaseReceipt {
  if (purchase.receipts.some((receipt) => receipt.status === 'pending')) {
    throw new Error('Há um recebimento pendente de confirmação. Retome esse recebimento antes de criar outro.')
  }
  if (!draft.lines.length) throw new Error('Informe ao menos uma quantidade para receber.')
  if (!Number.isFinite(Date.parse(draft.receivedAt))) throw new Error('Informe uma data de recebimento válida.')
  const seen = new Set<string>()
  const lines = draft.lines.map((line) => {
    if (seen.has(line.purchaseItemId)) throw new Error('O mesmo item foi informado mais de uma vez neste recebimento.')
    seen.add(line.purchaseItemId)
    const item = purchase.items.find((entry) => entry.id === line.purchaseItemId)
    const quantity = Number(line.purchaseQuantity)
    if (!item || !Number.isFinite(quantity) || quantity <= 0) throw new Error('Informe uma quantidade positiva para cada item recebido.')
    const remaining = Number(item.orderedQuantity) - receivedPurchaseQuantity(purchase, item.id)
    if (quantity > remaining + 0.000001) throw new Error(`A quantidade de ${item.product.name} excede o saldo pendente de ${remaining.toFixed(6)} ${item.purchaseUnit}.`)
    return {
      purchaseItemId: item.id,
      idempotencyKey: `purchase-receipt:${draft.id}:${item.id}`,
      purchaseQuantity: quantity.toFixed(6),
      stockMovementId: null,
    }
  })
  return { id: draft.id, status: 'pending', receivedAt: new Date(draft.receivedAt).toISOString(), note: draft.note.trim(), lines }
}

export function confirmPendingReceipt(purchase: Purchase, receiptId: string, movementIds: Record<string, string>): Purchase {
  const receipt = purchase.receipts.find((item) => item.id === receiptId)
  if (!receipt || receipt.status !== 'pending') throw new Error('O recebimento pendente não foi encontrado.')
  return {
    ...purchase,
    receipts: purchase.receipts.map((item) => item.id !== receiptId ? item : {
      ...item,
      status: 'confirmed',
      lines: item.lines.map((line) => {
        const movementId = movementIds[line.idempotencyKey]
        if (!movementId) throw new Error('Uma movimentação de estoque não foi confirmada. O recebimento continua pendente para recuperação.')
        return { ...line, stockMovementId: movementId }
      }),
    }),
  }
}

export function stockCommandsForReceipt(purchase: Purchase, receipt: PurchaseReceipt): Array<{ product: CatalogItem; command: StockMovementCommand }> {
  return receipt.lines.map((receiptLine) => {
    const item = purchase.items.find((entry) => entry.id === receiptLine.purchaseItemId)
    if (!item) throw new Error('Um item do recebimento não existe mais no registro da compra.')
    const purchaseCost = Math.round((Number(item.unitCost) * Number(receiptLine.purchaseQuantity) + Number.EPSILON) * 100) / 100
    if (purchaseCost <= 0) throw new Error(`O custo recebido de ${item.product.name} é menor que R$ 0,01 e não pode ser gravado no histórico de estoque.`)
    return {
      product: item.product,
      command: {
        idempotencyKey: receiptLine.idempotencyKey,
        type: 'entry',
        quantity: receiptLine.purchaseQuantity,
        unit: item.purchaseUnit,
        occurredAt: receipt.receivedAt,
        reason: '',
        note: [purchase.number, receipt.note].filter(Boolean).join(' · '),
        purchaseUnit: item.purchaseUnit,
        purchaseCost: purchaseCost.toFixed(2),
      },
    }
  })
}

export function purchasePaidAmount(purchase: Purchase) {
  return purchase.installments.reduce((sum, installment) =>
    sum + installment.payments.reduce((paid, payment) => paid + Number(payment.amount), 0), 0)
}

export function purchaseBalance(purchase: Purchase) {
  return Math.max(0, Number(purchase.total) - purchasePaidAmount(purchase))
}

export function purchasePaymentStatus(purchase: Purchase, today = new Date().toISOString().slice(0, 10)) {
  const paid = purchasePaidAmount(purchase)
  if (paid >= Number(purchase.total) - 0.005) return 'paid' as const
  if (purchase.installments.some((installment) =>
    installment.dueDate < today && installment.payments.reduce((sum, payment) => sum + Number(payment.amount), 0) < Number(installment.amount) - 0.005,
  )) return 'overdue' as const
  return paid > 0 ? 'partial' as const : 'pending' as const
}

export function addPurchasePayment(
  purchase: Purchase,
  installmentId: string,
  payment: { id: string; paidAt: string; amount: string; note: string },
): Purchase {
  const installment = purchase.installments.find((item) => item.id === installmentId)
  if (!installment) throw new Error('Parcela não encontrada.')
  const amount = Number(payment.amount)
  const paidSoFar = installment.payments.reduce((sum, entry) => sum + Number(entry.amount), 0)
  if (!Number.isFinite(amount) || amount <= 0 || amount > Number(installment.amount) - paidSoFar + 0.000001) {
    throw new Error('O pagamento deve ser positivo e não pode exceder o saldo da parcela.')
  }
  if (!Number.isFinite(Date.parse(payment.paidAt))) throw new Error('Informe uma data de pagamento válida.')
  return {
    ...purchase,
    installments: purchase.installments.map((item) => item.id === installmentId
      ? { ...item, payments: [...item.payments, { ...payment, amount: amount.toFixed(2), note: payment.note.trim(), paidAt: new Date(payment.paidAt).toISOString() }] }
      : item),
  }
}
