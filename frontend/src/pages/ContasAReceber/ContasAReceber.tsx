import { useMemo, useState } from 'react'
import { loadCustomerState, CustomerStorageError } from '../../features/customers/customerStorage'
import { customerCompanyContext } from '../../features/customers/customerContext'
import type { Customer } from '../../features/customers/types'
import { cancelReceivable, createManualReceivable, filterReceivables, receivableBalance, receivableIndicators, receivableMethods, receivableStatus, receivedAmount, registerReceipt, syncConfirmedCreditSales } from '../../features/receivables/receivableModel'
import { loadReceivableState, ReceivableStorageError, saveReceivableState } from '../../features/receivables/receivableStorage'
import type { ReceivableAccount, ReceivableDraft, ReceivableState, ReceivableStatus, ReceiptDraft } from '../../features/receivables/types'
import { loadSaleState, SaleStorageError } from '../../features/sales/salesStorage'
import type { Sale } from '../../features/sales/types'
import CancelReceivableForm from './CancelReceivableForm'
import ReceivableForm from './ReceivableForm'
import ReceiptForm from './ReceiptForm'

function readInitial() {
  let state: ReceivableState = { version: 1, accounts: [] }
  let customers: Customer[] = []
  let sales: Sale[] = []
  let syncedCount = 0
  const errors: string[] = []
  try { state = loadReceivableState() } catch (error) { errors.push(error instanceof ReceivableStorageError ? error.message : 'Falha ao carregar contas a receber.') }
  try { customers = loadCustomerState().customers } catch (error) { errors.push(error instanceof CustomerStorageError ? error.message : 'Falha ao carregar clientes.') }
  try { sales = loadSaleState().sales } catch (error) { errors.push(error instanceof SaleStorageError ? error.message : 'Falha ao carregar vendas para sincronizar crediários.') }
  if (!errors.some((error) => error.includes('Contas a Receber'))) {
    try {
      const sync = syncConfirmedCreditSales(state, sales, customerCompanyContext.companyId)
      syncedCount = sync.added
      if (sync.errors.length) errors.push(...sync.errors)
      if (sync.added) { state = sync.state; saveReceivableState(state) }
    } catch (error) { errors.push(error instanceof Error ? `Falha na sincronização do PDV: ${error.message}` : 'Falha na sincronização do PDV.') }
  }
  return { state, customers, errors, syncedCount }
}

function money(value: number | string) { return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value) || 0) }
function dateLabel(value: string) { return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' }).format(new Date(`${value}T12:00:00`)) }
const labels: Record<ReceivableStatus, string> = { open: 'Em aberto', partial: 'Parcialmente recebido', received: 'Recebido', overdue: 'Vencido', cancelled: 'Cancelado' }

function ContasAReceber() {
  const [initial] = useState(readInitial)
  const [state, setState] = useState(initial.state)
  const [error, setError] = useState(initial.errors.join(' '))
  const [message, setMessage] = useState(initial.syncedCount ? `${initial.syncedCount} saldo(s) de crediário sincronizado(s) a partir do PDV.` : '')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<'all' | ReceivableStatus>('all')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [receiptOpen, setReceiptOpen] = useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)
  const customers = useMemo(() => initial.customers.filter((customer) => customer.companyId === customerCompanyContext.companyId && customer.status === 'active'), [initial.customers])
  const accounts = useMemo(() => filterReceivables(state.accounts, { query, status, from, to }).sort((a, b) => a.dueDate.localeCompare(b.dueDate)), [state.accounts, query, status, from, to])
  const indicators = useMemo(() => receivableIndicators(state.accounts), [state.accounts])
  const selected = state.accounts.find((account) => account.id === selectedId) ?? null
  const editable = !initial.errors.some((item) => item.includes('Contas a Receber'))

  function create(draft: ReceivableDraft): string | null {
    try {
      const fresh = loadReceivableState()
      const customerState = loadCustomerState()
      const account = createManualReceivable(fresh, customerState.customers, draft, crypto.randomUUID(), new Date().toISOString(), customerCompanyContext.companyId)
      const next = { ...fresh, accounts: [account, ...fresh.accounts] }
      saveReceivableState(next); setState(next); setError(''); setMessage('Conta a receber cadastrada.'); return null
    } catch (cause) { const text = cause instanceof Error ? cause.message : 'Não foi possível criar a conta.'; setError(text); return text }
  }

  function receive(accountId: string, draft: ReceiptDraft): string | null {
    try {
      const fresh = loadReceivableState()
      const next = registerReceipt(fresh, accountId, draft)
      saveReceivableState(next); setState(next); setError(''); setMessage('Recebimento registrado no histórico da conta.'); return null
    } catch (cause) { const text = cause instanceof Error ? cause.message : 'Não foi possível registrar o recebimento.'; setError(text); return text }
  }

  function cancel(accountId: string, reason: string): string | null {
    try {
      const fresh = loadReceivableState()
      const next = cancelReceivable(fresh, accountId, reason, new Date().toISOString())
      saveReceivableState(next); setState(next); setError(''); setMessage('Conta cancelada com justificativa; histórico mantido.'); return null
    } catch (cause) { const text = cause instanceof Error ? cause.message : 'Não foi possível cancelar a conta.'; setError(text); return text }
  }

  return <section className="page-shell business-page receivable-page" aria-labelledby="receivables-title">
    <header className="page-heading business-page-heading"><div><p className="eyebrow">FINANCEIRO</p><h1 id="receivables-title">Contas a Receber</h1><p className="page-description">Acompanhe saldos de clientes, recebimentos e vencimentos.</p></div><button className="button" type="button" disabled={!editable} onClick={() => { setError(''); setFormOpen(true) }}>+ Nova conta</button></header>
    <div className="business-local-notice" role="note"><span className="catalog-local-dot" aria-hidden="true" />Dados armazenados neste navegador · {customerCompanyContext.label}. Vendas confirmadas no crediário são sincronizadas pelo identificador da venda; não há backend nesta etapa.</div>
    {error && <p className="catalog-storage-error" role="alert">{error}</p>}{message && <p className="business-success-notice" role="status">{message}</p>}
    <div className="receivable-indicators" aria-label="Resumo das contas"><Indicator label="Total em aberto" value={indicators.open} tone="rose" /><Indicator label="Total vencido" value={indicators.overdue} tone="error" /><Indicator label="Recebido no mês" value={indicators.receivedThisMonth} tone="success" /><Indicator label="Total a vencer" value={indicators.upcoming} tone="dark" /></div>
    <section className="catalog-panel" aria-label="Lista de contas a receber"><div className="catalog-toolbar business-toolbar"><label className="catalog-search"><span className="visually-hidden">Pesquisar contas</span><span aria-hidden="true">⌕</span><input type="search" placeholder="Pesquisar cliente, descrição ou documento" value={query} onChange={(event) => setQuery(event.target.value)} /></label><label className="catalog-filter"><span>Situação</span><select value={status} onChange={(event) => setStatus(event.target.value as 'all' | ReceivableStatus)}><option value="all">Todas</option><option value="open">Em aberto</option><option value="partial">Parcialmente recebido</option><option value="received">Recebido</option><option value="overdue">Vencido</option><option value="cancelled">Cancelado</option></select></label><label className="receivable-period"><span>Vencimento de</span><input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label><label className="receivable-period"><span>até</span><input type="date" value={to} onChange={(event) => setTo(event.target.value)} /></label><span className="catalog-count">{accounts.length} {accounts.length === 1 ? 'conta' : 'contas'}</span></div>
      {accounts.length === 0 ? <div className="catalog-empty"><span className="empty-state-icon" aria-hidden="true">▤</span><h2>{state.accounts.length ? 'Nenhuma conta encontrada' : 'Nenhuma conta cadastrada'}</h2><p>{state.accounts.length ? 'Ajuste os filtros aplicados.' : 'Cadastre uma conta ou conclua uma venda no crediário.'}</p></div> : <><div className="business-table-wrap account-table-scroll" role="region" aria-label="Tabela de contas a receber, role horizontalmente" tabIndex={0}><table className="business-table receivable-table"><thead><tr><th>Descrição</th><th>Cliente</th><th>Documento</th><th>Vencimento</th><th>Valor original</th><th>Recebido</th><th>Saldo pendente</th><th>Situação</th><th>Ações</th></tr></thead><tbody>{accounts.map((account) => <ReceivableRow key={account.id} account={account} onOpen={() => setSelectedId(account.id)} />)}</tbody></table></div><div className="business-mobile-list receivable-mobile-list">{accounts.map((account) => <ReceivableCard key={account.id} account={account} onOpen={() => setSelectedId(account.id)} />)}</div></>}
    </section>
    {formOpen && <ReceivableForm customers={customers} onSave={create} onClose={() => setFormOpen(false)} />}
    {selected && <ReceivableDetails account={selected} onClose={() => setSelectedId(null)} onReceive={() => { setError(''); setReceiptOpen(true) }} onCancel={() => { setError(''); setCancelOpen(true) }} />}
    {selected && receiptOpen && <ReceiptForm account={selected} onSave={(draft) => receive(selected.id, draft)} onClose={() => setReceiptOpen(false)} />}
    {selected && cancelOpen && <CancelReceivableForm account={selected} onCancel={(reason) => cancel(selected.id, reason)} onClose={() => setCancelOpen(false)} />}
  </section>
}

function Indicator({ label, value, tone }: { label: string; value: number; tone: string }) { return <article className={`receivable-indicator receivable-indicator-${tone}`}><span>{label}</span><strong>{money(value)}</strong></article> }
function Status({ account }: { account: ReceivableAccount }) { const value = receivableStatus(account); return <span className={`business-status receivable-status-${value}`}>{labels[value]}</span> }
function ReceivableRow({ account, onOpen }: { account: ReceivableAccount; onOpen: () => void }) { return <tr><td><strong>{account.description}</strong><small>{account.source.type === 'sale' ? `PDV · ${account.source.saleNumber}` : account.documentNumber || 'Cadastro manual'}</small></td><td>{account.customerSnapshot?.name ?? '—'}</td><td>{account.documentNumber || '—'}</td><td>{dateLabel(account.dueDate)}</td><td className="receivable-money">{money(account.originalAmount)}</td><td className="receivable-money">{money(receivedAmount(account))}</td><td className="receivable-money">{money(receivableBalance(account))}</td><td><Status account={account} /></td><td className="receivable-actions"><button className="text-button" type="button" onClick={onOpen}>Detalhes</button></td></tr> }
function ReceivableCard({ account, onOpen }: { account: ReceivableAccount; onOpen: () => void }) { return <article className="business-mobile-card"><header><div><h2>{account.description}</h2><small>{account.customerSnapshot?.name ?? 'Sem cliente'} · {account.documentNumber || 'Sem documento'}</small></div><Status account={account} /></header><dl className="receivable-card-data"><div><dt>Vencimento</dt><dd>{dateLabel(account.dueDate)}</dd></div><div><dt>Original</dt><dd>{money(account.originalAmount)}</dd></div><div><dt>Recebido</dt><dd>{money(receivedAmount(account))}</dd></div><div><dt>Saldo</dt><dd>{money(receivableBalance(account))}</dd></div></dl><button className="text-button" type="button" onClick={onOpen}>Ver detalhes</button></article> }

function ReceivableDetails({ account, onClose, onReceive, onCancel }: { account: ReceivableAccount; onClose: () => void; onReceive: () => void; onCancel: () => void }) {
  return <div className="catalog-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="catalog-dialog-content business-details receivable-details" role="dialog" aria-modal="true" aria-labelledby="receivable-details-title"><header className="catalog-dialog-header"><div><p className="eyebrow">{account.source.type === 'sale' ? `Venda ${account.source.saleNumber}` : 'Cadastro manual'}</p><h2 id="receivable-details-title">{account.description}</h2></div><button className="icon-button" type="button" aria-label="Fechar detalhes" onClick={onClose}>×</button></header><div className="receivable-detail-body"><dl className="business-details-grid">{[['Cliente', account.customerSnapshot?.name ?? '—'], ['Documento', account.documentNumber || '—'], ['Emissão', dateLabel(account.issueDate)], ['Vencimento', dateLabel(account.dueDate)], ['Valor original', money(account.originalAmount)], ['Total recebido', money(receivedAmount(account))], ['Saldo pendente', money(receivableBalance(account))], ['Situação', labels[receivableStatus(account)]], ['Observações', account.observations || '—'], ...(account.cancellationReason ? [['Justificativa', account.cancellationReason]] : [])].map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl><section className="receivable-history"><h3>Histórico de recebimentos</h3>{account.receipts.length === 0 ? <p>Nenhum recebimento registrado.</p> : account.receipts.map((receipt) => <article key={receipt.id}><div><strong>{money(receipt.amount)} · {receivableMethods.find((method) => method.id === receipt.method)?.label}</strong><time>{new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(receipt.receivedAt))}</time></div>{receipt.note && <small>{receipt.note}</small>}</article>)}</section>{account.source.type === 'sale' && <p className="business-helper-notice">Conta sincronizada do crediário. Os dados do cliente e do valor refletem a venda confirmada.</p>}</div><footer className="catalog-dialog-actions receivable-detail-actions">{!account.cancelledAt && receivableBalance(account) > 0 && <button className="button" type="button" onClick={onReceive}>Registrar recebimento</button>}{!account.cancelledAt && <button className="button button-secondary" type="button" onClick={onCancel}>Cancelar conta</button>}<button className="button button-secondary" type="button" onClick={onClose}>Fechar</button></footer></section></div>
}

export default ContasAReceber
