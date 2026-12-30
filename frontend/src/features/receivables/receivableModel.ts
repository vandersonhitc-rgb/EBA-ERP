import { parseCurrencyAmount } from '../sales/salesModel'
import type { Sale } from '../sales/types'
import type { Customer } from '../customers/types'
import type { ReceivableAccount, ReceivableDraft, ReceivableReceipt, ReceivableState, ReceivableStatus, ReceiptDraft } from './types'

const cents = (value: number) => Math.round((value + Number.EPSILON) * 100)
const currency = (value: number) => (value / 100).toFixed(2)
const localDate = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const validDate = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T12:00:00`)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export const emptyReceivableState = (): ReceivableState => ({ version: 1, accounts: [] })
export const receivableMethods = [
  { id: 'cash', label: 'Dinheiro' }, { id: 'pix', label: 'PIX' }, { id: 'debit', label: 'Cartão de débito' },
  { id: 'credit', label: 'Cartão de crédito' }, { id: 'transfer', label: 'Transferência bancária' }, { id: 'other', label: 'Outros' },
] as const

export function receivedAmount(account: ReceivableAccount) {
  return account.receipts.reduce((total, receipt) => total + Number(receipt.amount), 0)
}

export function receivableBalance(account: ReceivableAccount) {
  if (account.cancelledAt) return 0
  return Math.max(0, Number(account.originalAmount) - receivedAmount(account))
}

export function receivableStatus(account: ReceivableAccount, today = localDate()): ReceivableStatus {
  if (account.cancelledAt) return 'cancelled'
  if (cents(receivableBalance(account)) <= 0) return 'received'
  if (account.dueDate < today) return 'overdue'
  return receivedAmount(account) > 0 ? 'partial' : 'open'
}

export function receivableIndicators(accounts: ReceivableAccount[], today = localDate()) {
  const active = accounts.filter((account) => !account.cancelledAt)
  return {
    open: active.reduce((sum, account) => sum + receivableBalance(account), 0),
    overdue: active.filter((account) => account.dueDate < today).reduce((sum, account) => sum + receivableBalance(account), 0),
    receivedThisMonth: accounts.reduce((sum, account) => sum + account.receipts.reduce((subtotal, receipt) =>
      subtotal + (receipt.receivedAt.slice(0, 7) === today.slice(0, 7) ? Number(receipt.amount) : 0), 0), 0),
    upcoming: active.filter((account) => account.dueDate >= today).reduce((sum, account) => sum + receivableBalance(account), 0),
  }
}

export function filterReceivables(accounts: ReceivableAccount[], options: { query: string; status: 'all' | ReceivableStatus; from: string; to: string; today?: string }) {
  const needle = options.query.trim().toLocaleLowerCase('pt-BR')
  return accounts.filter((account) => {
    const statusMatch = options.status === 'all' || receivableStatus(account, options.today) === options.status
    const periodMatch = (!options.from || account.dueDate >= options.from) && (!options.to || account.dueDate <= options.to)
    const searchable = [account.customerSnapshot?.name ?? '', account.description, account.documentNumber]
    return statusMatch && periodMatch && (!needle || searchable.some((value) => value.toLocaleLowerCase('pt-BR').includes(needle)))
  })
}

export function createManualReceivable(state: ReceivableState, customers: Customer[], draft: ReceivableDraft, id: string, createdAt: string, companyId: string): ReceivableAccount {
  const description = draft.description.trim()
  if (!description) throw new Error('Informe a descrição da conta.')
  if (!validDate(draft.issueDate) || !validDate(draft.dueDate)) throw new Error('Informe datas de emissão e vencimento válidas.')
  const amount = parseCurrencyAmount(draft.amount)
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('O valor deve ser maior que zero.')
  if (!id || state.accounts.some((account) => account.id === id)) throw new Error('Não foi possível gerar um identificador único para a conta.')
  const customer = draft.customerId ? customers.find((item) => item.id === draft.customerId && item.companyId === companyId && item.status === 'active') : undefined
  if (draft.customerId && !customer) throw new Error('Selecione um cliente ativo ou deixe o campo sem preenchimento.')
  return {
    id, description, customerId: customer?.id ?? null,
    customerSnapshot: customer ? snapshot(customer) : null,
    documentNumber: draft.documentNumber.trim(), issueDate: draft.issueDate, dueDate: draft.dueDate,
    originalAmount: currency(cents(amount)), observations: draft.observations.trim(), receipts: [],
    source: { type: 'manual' }, cancelledAt: null, cancellationReason: null, createdAt,
  }
}

function snapshot(customer: Customer) {
  const { id, companyId, name, type, document, phone, whatsapp, email, postalCode, address, number, neighborhood, city, state } = customer
  return { id, companyId, name, type, document, phone, whatsapp, email, postalCode, address, number, neighborhood, city, state }
}

export function registerReceipt(state: ReceivableState, accountId: string, draft: ReceiptDraft): ReceivableState {
  const account = state.accounts.find((item) => item.id === accountId)
  if (!account) throw new Error('Conta a receber não encontrada.')
  if (account.cancelledAt) throw new Error('Não é possível receber uma conta cancelada.')
  const duplicate = state.accounts.flatMap((item) => item.receipts).find((receipt) => receipt.id === draft.id)
  if (duplicate) {
    if (duplicate.receivedAt === draft.receivedAt && duplicate.amount === draft.amount && duplicate.method === draft.method && duplicate.note === draft.note) return state
    throw new Error('Este identificador de recebimento já foi usado com outros dados.')
  }
  if (!receivableMethods.some((method) => method.id === draft.method)) throw new Error('Selecione uma forma de recebimento válida.')
  const date = new Date(draft.receivedAt)
  if (!Number.isFinite(date.getTime())) throw new Error('Informe uma data de recebimento válida.')
  const amount = parseCurrencyAmount(draft.amount)
  if (!Number.isFinite(amount) || amount <= 0 || cents(amount) > cents(receivableBalance(account))) throw new Error('O valor deve ser positivo e não pode superar o saldo pendente.')
  const receipt: ReceivableReceipt = { ...draft, receivedAt: date.toISOString(), amount: currency(cents(amount)), note: draft.note.trim() }
  return { ...state, accounts: state.accounts.map((item) => item.id === accountId ? { ...item, receipts: [...item.receipts, receipt] } : item) }
}

export function cancelReceivable(state: ReceivableState, accountId: string, reason: string, cancelledAt: string) {
  const account = state.accounts.find((item) => item.id === accountId)
  if (!account || account.cancelledAt) throw new Error('Conta não encontrada ou já cancelada.')
  if (reason.trim().length < 3) throw new Error('Informe a justificativa do cancelamento.')
  if (!Number.isFinite(Date.parse(cancelledAt))) throw new Error('Informe a data do cancelamento.')
  return { ...state, accounts: state.accounts.map((item) => item.id === accountId ? { ...item, cancelledAt: new Date(cancelledAt).toISOString(), cancellationReason: reason.trim() } : item) }
}

/** Creates one receivable per confirmed credit sale. Deterministic source IDs make retries safe. */
export function syncConfirmedCreditSales(state: ReceivableState, sales: Sale[], companyId: string) {
  const knownSales = new Set(state.accounts.flatMap((account) => account.source.type === 'sale' ? [account.source.saleId] : []))
  const pending = sales.filter((sale) => sale.status === 'confirmed' && !knownSales.has(sale.id) && sale.payments.some((payment) => payment.method === 'store_credit') && (!sale.customer || sale.customer.companyId === companyId))
  const errors: string[] = []
  const accounts: ReceivableAccount[] = []
  for (const sale of pending) {
    if (!sale.customer) { errors.push(`Venda ${sale.number} usa crediário sem cliente associado; nenhum saldo foi criado.`); continue }
    if (!sale.creditDueDate) { errors.push(`Venda ${sale.number} não possui vencimento de crediário; cadastre o saldo manualmente para evitar atribuir um prazo incorreto.`); continue }
    const amount = sale.payments.filter((payment) => payment.method === 'store_credit').reduce((sum, payment) => sum + cents(Number(payment.amount)), 0)
    if (amount <= 0) { errors.push(`Venda ${sale.number} contém um valor de crediário inválido; nenhum saldo foi criado.`); continue }
    accounts.push({
      id: `sale:${sale.id}`, description: `Venda ${sale.number}`, customerId: sale.customer.id, customerSnapshot: { ...sale.customer },
      documentNumber: sale.number, issueDate: sale.occurredAt.slice(0, 10), dueDate: sale.creditDueDate,
      originalAmount: currency(amount), observations: 'Saldo gerado automaticamente pelo crediário no PDV.', receipts: [],
      source: { type: 'sale', saleId: sale.id, saleNumber: sale.number }, cancelledAt: null, cancellationReason: null,
      createdAt: sale.confirmedAt ?? sale.occurredAt,
    })
  }
  return { state: accounts.length ? { ...state, accounts: [...accounts, ...state.accounts] } : state, added: accounts.length, errors }
}
