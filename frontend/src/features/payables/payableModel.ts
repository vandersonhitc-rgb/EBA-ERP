import type { Purchase, Supplier } from '../purchases/types'
import type { PayableAccount, PayableDraft, PayablePayment, PayablePaymentDraft, PayableState, PayableStatus } from './types'

export const emptyPayableState = (): PayableState => ({ version: 1, accounts: [] })
export const payablePaymentMethods: Array<{ id: PayablePayment['method']; label: string }> = [
  { id: 'cash', label: 'Dinheiro' }, { id: 'pix', label: 'PIX' }, { id: 'debit', label: 'Cartão de débito' },
  { id: 'credit', label: 'Cartão de crédito' }, { id: 'transfer', label: 'Transferência bancária' }, { id: 'other', label: 'Outros' },
]

const toCents = (value: number) => Math.round((value + Number.EPSILON) * 100)
const fromCents = (value: number) => (value / 100).toFixed(2)
const isValidDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(`${value}T12:00:00`))
const localDate = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

export function parsePayableAmount(value: string): number {
  const input = value.trim().replace(/\s/g, '')
  if (!input) return Number.NaN
  const normalized = input.includes(',') ? input.replace(/\./g, '').replace(',', '.') : input
  return /^-?\d+(?:\.\d{0,2})?$/.test(normalized) ? Number(normalized) : Number.NaN
}

export function paidPayableAmount(account: PayableAccount): number {
  return account.payments.reduce((sum, payment) => sum + Number(payment.amount), 0)
}

export function payableBalance(account: PayableAccount): number {
  if (account.cancelledAt) return 0
  return Math.max(0, Number(account.originalAmount) - paidPayableAmount(account))
}

export function payableStatus(account: PayableAccount, today = localDate()): PayableStatus {
  if (account.cancelledAt) return 'cancelled'
  if (toCents(payableBalance(account)) <= 0) return 'paid'
  if (account.dueDate < today) return 'overdue'
  return paidPayableAmount(account) > 0 ? 'partial' : 'open'
}

export function monthlyPaidTotal(accounts: PayableAccount[], month = localDate().slice(0, 7)): number {
  return accounts.reduce((total, account) => total + account.payments.reduce((paid, payment) =>
    paid + (payment.paidAt.slice(0, 7) === month ? Number(payment.amount) : 0), 0), 0)
}

export function payableIndicators(accounts: PayableAccount[], today = localDate()) {
  const activeAccounts = accounts.filter((account) => !account.cancelledAt)
  return {
    open: activeAccounts.reduce((sum, account) => sum + payableBalance(account), 0),
    overdue: activeAccounts.filter((account) => account.dueDate < today).reduce((sum, account) => sum + payableBalance(account), 0),
    paidThisMonth: monthlyPaidTotal(accounts, today.slice(0, 7)),
    upcoming: activeAccounts.filter((account) => account.dueDate >= today).reduce((sum, account) => sum + payableBalance(account), 0),
  }
}

export function filterPayables(accounts: PayableAccount[], query: string, status: 'all' | PayableStatus, today = new Date().toLocaleDateString('en-CA')) {
  const normalized = query.trim().toLocaleLowerCase('pt-BR')
  return accounts.filter((account) => {
    const matchesStatus = status === 'all' || payableStatus(account, today) === status
    const fields = [account.description, account.supplierSnapshot?.name ?? '', account.category, account.documentNumber]
    return matchesStatus && (!normalized || fields.some((field) => field.toLocaleLowerCase('pt-BR').includes(normalized)))
  })
}

export function createManualPayables(
  state: PayableState,
  suppliers: Supplier[],
  draft: PayableDraft,
  ids: { seriesId: string; accountIds: string[]; createdAt: string },
): PayableAccount[] {
  const description = draft.description.trim()
  const category = draft.category.trim()
  if (!description) throw new Error('Informe a descrição da conta.')
  if (!category) throw new Error('Informe a categoria da despesa.')
  if (!isValidDate(draft.issueDate)) throw new Error('Informe uma data de emissão válida.')
  if (!draft.installments.length) throw new Error('Informe pelo menos uma parcela.')
  if (ids.accountIds.length !== draft.installments.length) throw new Error('Não foi possível identificar todas as parcelas.')
  const total = parsePayableAmount(draft.totalAmount)
  if (!Number.isFinite(total) || total <= 0) throw new Error('O valor total deve ser maior que zero.')
  const totalCents = toCents(total)
  const installmentCents = draft.installments.map((item, index) => {
    if (!isValidDate(item.dueDate)) throw new Error(`Informe a data de vencimento da parcela ${index + 1}.`)
    const amount = parsePayableAmount(item.amount)
    if (!Number.isFinite(amount) || amount <= 0) throw new Error(`O valor da parcela ${index + 1} deve ser maior que zero.`)
    return toCents(amount)
  })
  if (installmentCents.reduce((sum, amount) => sum + amount, 0) !== totalCents) {
    throw new Error('A soma dos valores das parcelas deve corresponder ao valor total da conta.')
  }
  const supplier = draft.supplierId ? suppliers.find((item) => item.id === draft.supplierId && item.status === 'active') : undefined
  if (draft.supplierId && !supplier) throw new Error('Selecione um fornecedor ativo ou deixe o campo sem preenchimento.')
  if (new Set(ids.accountIds).size !== ids.accountIds.length || ids.accountIds.some((id) => state.accounts.some((item) => item.id === id))) {
    throw new Error('Já existe uma conta com um dos identificadores gerados. Tente novamente.')
  }
  return draft.installments.map((installment, index) => ({
    id: ids.accountIds[index],
    seriesId: ids.seriesId,
    installmentNumber: index + 1,
    installmentCount: draft.installments.length,
    description,
    supplierId: supplier?.id ?? null,
    supplierSnapshot: supplier ? { id: supplier.id, name: supplier.name, document: supplier.document } : null,
    category,
    documentNumber: draft.documentNumber.trim(),
    issueDate: draft.issueDate,
    dueDate: installment.dueDate,
    originalAmount: fromCents(installmentCents[index]),
    observations: draft.observations.trim(),
    payments: [],
    source: { type: 'manual' },
    cancelledAt: null,
    cancellationReason: null,
    createdAt: ids.createdAt,
  }))
}

export function registerPayablePayment(state: PayableState, accountId: string, payment: PayablePaymentDraft): PayableState {
  const account = state.accounts.find((item) => item.id === accountId)
  if (!account) throw new Error('Conta a pagar não encontrada.')
  if (account.cancelledAt) throw new Error('Não é possível pagar uma conta cancelada.')
  const existing = account.payments.find((item) => item.id === payment.id)
  if (existing) {
    const same = existing.paidAt === payment.paidAt && existing.amount === payment.amount && existing.method === payment.method && existing.note === payment.note
    if (same) return state
    throw new Error('Este identificador de pagamento já foi usado com outros dados.')
  }
  if (!payablePaymentMethods.some((method) => method.id === payment.method)) throw new Error('Selecione uma forma de pagamento válida.')
  if (!Number.isFinite(Date.parse(payment.paidAt))) throw new Error('Informe uma data de pagamento válida.')
  const amount = parsePayableAmount(payment.amount)
  if (!Number.isFinite(amount) || amount <= 0 || toCents(amount) > toCents(payableBalance(account))) {
    throw new Error('O valor deve ser positivo e não pode superar o saldo pendente.')
  }
  const savedPayment: PayablePayment = { ...payment, amount: fromCents(toCents(amount)), paidAt: new Date(payment.paidAt).toISOString(), note: payment.note.trim() }
  return { ...state, accounts: state.accounts.map((item) => item.id === accountId ? { ...item, payments: [...item.payments, savedPayment] } : item) }
}

export function cancelPayable(state: PayableState, accountId: string, reason: string, cancelledAt: string): PayableState {
  const account = state.accounts.find((item) => item.id === accountId)
  if (!account) throw new Error('Conta a pagar não encontrada.')
  if (account.cancelledAt) throw new Error('Esta conta já foi cancelada.')
  const justification = reason.trim()
  if (justification.length < 3) throw new Error('Informe uma justificativa para cancelar a conta.')
  if (!Number.isFinite(Date.parse(cancelledAt))) throw new Error('Informe uma data de cancelamento válida.')
  return { ...state, accounts: state.accounts.map((item) => item.id === accountId ? { ...item, cancelledAt: new Date(cancelledAt).toISOString(), cancellationReason: justification } : item) }
}

/** Explicit idempotent import/sync. Source payment IDs prevent duplicate history entries. */
export function importPurchasePayables(state: PayableState, purchase: Purchase): { state: PayableState; added: number; addedPayments: number; alreadyImported: boolean } {
  let addedPayments = 0
  const newAccounts: PayableAccount[] = []
  const accounts = state.accounts.map((account) => {
    if (account.source.type !== 'purchase' || account.source.purchaseId !== purchase.id) return account
    const purchaseSource = account.source
    const installment = purchase.installments.find((item) => item.id === purchaseSource.installmentId)
    if (!installment) return account
    const knownIds = new Set(account.payments.flatMap((payment) => payment.sourcePurchasePaymentId ? [payment.sourcePurchasePaymentId] : []))
    const additions: PayablePayment[] = installment.payments.filter((payment) => !knownIds.has(payment.id)).map((payment) => ({
      id: `purchase-payment:${purchase.id}:${payment.id}`,
      paidAt: payment.paidAt,
      amount: payment.amount,
      method: 'other',
      note: ['Importado da compra; forma de pagamento não registrada na origem.', payment.note].filter(Boolean).join(' '),
      sourcePurchasePaymentId: payment.id,
    }))
    if (account.payments.reduce((sum, payment) => sum + Number(payment.amount), 0) + additions.reduce((sum, payment) => sum + Number(payment.amount), 0) > Number(account.originalAmount) + 0.000001) {
      throw new Error(`Os pagamentos da parcela ${installment.number} excedem o valor da conta. A sincronização foi bloqueada.`)
    }
    addedPayments += additions.length
    return additions.length ? { ...account, payments: [...account.payments, ...additions] } : account
  })
  const importedKeys = new Set(state.accounts.flatMap((account) => account.source.type === 'purchase'
    ? [`${account.source.purchaseId}\u0000${account.source.installmentId}`] : []))
  for (const installment of purchase.installments) {
    const key = `${purchase.id}\u0000${installment.id}`
    if (importedKeys.has(key)) continue
    const payments: PayablePayment[] = installment.payments.map((payment) => ({
      id: `purchase-payment:${purchase.id}:${payment.id}`,
      paidAt: payment.paidAt,
      amount: payment.amount,
      method: 'other',
      note: ['Importado da compra; forma de pagamento não registrada na origem.', payment.note].filter(Boolean).join(' '),
      sourcePurchasePaymentId: payment.id,
    }))
    if (payments.reduce((sum, payment) => sum + Number(payment.amount), 0) > Number(installment.amount) + 0.000001) {
      throw new Error(`Os pagamentos da parcela ${installment.number} excedem o valor da compra. A importação foi bloqueada.`)
    }
    newAccounts.push({
      id: `purchase:${purchase.id}:installment:${installment.id}`,
      seriesId: `purchase:${purchase.id}`,
      installmentNumber: installment.number,
      installmentCount: purchase.installments.length,
      description: purchase.installments.length > 1 ? `Compra ${purchase.number} · Parcela ${installment.number}/${purchase.installments.length}` : `Compra ${purchase.number}`,
      supplierId: purchase.supplierId,
      supplierSnapshot: { ...purchase.supplierSnapshot },
      category: 'Compras',
      documentNumber: purchase.number,
      issueDate: purchase.purchaseDate,
      dueDate: installment.dueDate,
      originalAmount: installment.amount,
      observations: 'Importada explicitamente do módulo Compras.',
      payments,
      source: { type: 'purchase', purchaseId: purchase.id, purchaseNumber: purchase.number, installmentId: installment.id },
      cancelledAt: null,
      cancellationReason: null,
      createdAt: purchase.createdAt,
    })
    importedKeys.add(key)
  }
  const newIds = new Set(newAccounts.map((account) => account.id))
  if (newIds.size !== newAccounts.length || newAccounts.some((account) => state.accounts.some((existing) => existing.id === account.id))) {
    throw new Error('A compra já possui contas vinculadas; a importação foi interrompida para evitar duplicidade.')
  }
  const added = newAccounts.length
  return { state: { ...state, accounts: [...newAccounts, ...accounts] }, added, addedPayments, alreadyImported: added === 0 && addedPayments === 0 }
}
