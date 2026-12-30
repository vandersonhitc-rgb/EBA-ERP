import { useMemo, useState } from 'react'
import { loadPurchaseState, PurchaseStorageError } from '../../features/purchases/purchaseStorage'
import type { PurchaseState } from '../../features/purchases/types'
import { cancelPayable, createManualPayables, filterPayables, importPurchasePayables, payableBalance, payableIndicators, payablePaymentMethods, payableStatus, paidPayableAmount, registerPayablePayment } from '../../features/payables/payableModel'
import { loadPayableState, PayableStorageError, savePayableState } from '../../features/payables/payableStorage'
import type { PayableAccount, PayableDraft, PayablePaymentDraft, PayableState, PayableStatus } from '../../features/payables/types'
import PayableForm from './PayableForm'
import PayablePaymentForm from './PayablePaymentForm'
import CancelPayableForm from './CancelPayableForm'

function readInitialData() {
  let state: PayableState = { version: 1, accounts: [] }
  let purchaseState: PurchaseState = { version: 1, suppliers: [], purchases: [] }
  let payableError = ''
  let purchaseError = ''
  try { state = loadPayableState() } catch (error) { payableError = error instanceof PayableStorageError ? error.message : 'Falha ao carregar contas a pagar.' }
  try { purchaseState = loadPurchaseState() } catch (error) { purchaseError = error instanceof PurchaseStorageError ? error.message : 'Falha ao carregar fornecedores e compras.' }
  return { state, purchaseState, payableError, purchaseError }
}

function money(value: number | string) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value) || 0)
}

function dateLabel(value: string) {
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' }).format(new Date(`${value}T12:00:00`))
}

const statusLabels: Record<PayableStatus, string> = {
  open: 'Em aberto', partial: 'Parcialmente pago', paid: 'Pago', overdue: 'Vencido', cancelled: 'Cancelado',
}

function ContasAPagar() {
  const [initial] = useState(readInitialData)
  const [state, setState] = useState(initial.state)
  const [purchaseState, setPurchaseState] = useState(initial.purchaseState)
  const [payableError] = useState(initial.payableError)
  const [purchaseError, setPurchaseError] = useState(initial.purchaseError)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | PayableStatus>('all')
  const [formOpen, setFormOpen] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [paymentOpen, setPaymentOpen] = useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [purchaseToImport, setPurchaseToImport] = useState('')

  const activeSuppliers = useMemo(() => purchaseState.suppliers.filter((supplier) => supplier.status === 'active'), [purchaseState.suppliers])
  const visible = useMemo(() => filterPayables(state.accounts, query, statusFilter).sort((a, b) => a.dueDate.localeCompare(b.dueDate)), [state.accounts, query, statusFilter])
  const indicators = useMemo(() => payableIndicators(state.accounts), [state.accounts])
  const selectedAccount = state.accounts.find((account) => account.id === selectedId) ?? null
  const importedPurchaseIds = useMemo(() => new Set(state.accounts.flatMap((account) => account.source.type === 'purchase' ? [account.source.purchaseId] : [])), [state.accounts])

  function handleCreate(draft: PayableDraft): string | null {
    try {
      const fresh = loadPayableState()
      const currentPurchaseState = draft.supplierId ? loadPurchaseState() : purchaseState
      const created = createManualPayables(fresh, currentPurchaseState.suppliers, draft, {
        seriesId: crypto.randomUUID(),
        accountIds: draft.installments.map(() => crypto.randomUUID()),
        createdAt: new Date().toISOString(),
      })
      const next = { ...fresh, accounts: [...created, ...fresh.accounts] }
      savePayableState(next)
      setState(next)
      setError('')
      setMessage(`${created.length === 1 ? 'Conta criada' : `${created.length} parcelas criadas`} e salvas.`)
      return null
    } catch (cause) {
      const text = cause instanceof Error ? cause.message : 'Não foi possível criar a conta.'
      setError(text)
      return text
    }
  }

  function handlePayment(accountId: string, payment: PayablePaymentDraft): string | null {
    try {
      const fresh = loadPayableState()
      const next = registerPayablePayment(fresh, accountId, payment)
      savePayableState(next)
      setState(next)
      setError('')
      setMessage('Pagamento registrado no histórico da conta.')
      return null
    } catch (cause) {
      const text = cause instanceof Error ? cause.message : 'Não foi possível registrar o pagamento.'
      setError(text)
      return text
    }
  }

  function handleCancel(accountId: string, reason: string): string | null {
    try {
      const fresh = loadPayableState()
      const next = cancelPayable(fresh, accountId, reason, new Date().toISOString())
      savePayableState(next)
      setState(next)
      setError('')
      setMessage('Conta cancelada. O registro e a justificativa foram preservados.')
      return null
    } catch (cause) {
      const text = cause instanceof Error ? cause.message : 'Não foi possível cancelar a conta.'
      setError(text)
      return text
    }
  }

  function importPurchase() {
    if (!purchaseToImport) { setError('Selecione uma compra para importar.'); return }
    try {
      const freshPurchases = loadPurchaseState()
      const purchase = freshPurchases.purchases.find((item) => item.id === purchaseToImport)
      if (!purchase) throw new Error('A compra selecionada não foi encontrada. Atualize os dados e tente novamente.')
      const freshPayables = loadPayableState()
      const result = importPurchasePayables(freshPayables, purchase)
      if (result.alreadyImported) {
        setMessage(`A compra ${purchase.number} já está sincronizada. Nenhuma conta ou pagamento foi duplicado.`)
        setError('')
        return
      }
      savePayableState(result.state)
      setState(result.state)
      setPurchaseState(freshPurchases)
      setPurchaseError('')
      setError('')
      setMessage(`${result.added} ${result.added === 1 ? 'conta importada' : 'contas importadas'} e ${result.addedPayments} ${result.addedPayments === 1 ? 'pagamento sincronizado' : 'pagamentos sincronizados'} da compra ${purchase.number}.`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível importar a compra.')
    }
  }

  const canEdit = !payableError

  return <section className="page-shell business-page payable-page" aria-labelledby="payables-title">
    <header className="page-heading business-page-heading"><div><p className="eyebrow">FINANCEIRO</p><h1 id="payables-title">Contas a Pagar</h1><p className="page-description">Acompanhe vencimentos, registre pagamentos e preserve o histórico de cada conta.</p></div><button className="button" type="button" disabled={!canEdit} onClick={() => { setError(''); setMessage(''); setFormOpen(true) }}>+ Nova conta</button></header>
    <div className="business-local-notice" role="note"><span className="catalog-local-dot" aria-hidden="true" />Armazenamento local deste navegador. Compras só são importadas após uma ação explícita; esta tela não é um backend financeiro.</div>
    {payableError && <p className="catalog-storage-error" role="alert">{payableError}</p>}
    {purchaseError && <p className="business-helper-notice" role="status">Compras e fornecedores indisponíveis: {purchaseError} Você ainda pode cadastrar contas sem fornecedor.</p>}
    {error && <p className="catalog-storage-error" role="alert">{error}</p>}
    {message && <p className="business-success-notice" role="status">{message}</p>}

    <section className="payable-import-panel catalog-panel" aria-labelledby="payable-import-title"><div><p className="eyebrow">INTEGRAÇÃO EXPLÍCITA</p><h2 id="payable-import-title">Importar parcelas de uma compra</h2><p>Compras existentes não são importadas automaticamente. Cada parcela e seus pagamentos já registrados serão trazidos uma única vez.</p></div><div className="payable-import-controls"><label className="form-field"><span>Compra registrada</span><select disabled={Boolean(purchaseError) || purchaseState.purchases.length === 0} value={purchaseToImport} onChange={(event) => setPurchaseToImport(event.target.value)}><option value="">Selecione uma compra</option>{purchaseState.purchases.map((purchase) => <option key={purchase.id} value={purchase.id}>{purchase.number} · {purchase.supplierSnapshot.name} · {money(purchase.total)}{importedPurchaseIds.has(purchase.id) ? ' · já importada' : ''}</option>)}</select></label><button className="button button-secondary" type="button" disabled={!canEdit || Boolean(purchaseError) || !purchaseToImport} onClick={importPurchase}>Importar compra</button></div></section>

    <div className="payable-indicators" aria-label="Resumo das contas"><Indicator label="Total em aberto" amount={indicators.open} tone="rose" /><Indicator label="Total vencido" amount={indicators.overdue} tone="error" /><Indicator label="Total pago no mês" amount={indicators.paidThisMonth} tone="success" /><Indicator label="Total a vencer" amount={indicators.upcoming} tone="dark" /></div>

    <section className="catalog-panel" aria-label="Lista de contas a pagar"><div className="catalog-toolbar business-toolbar"><label className="catalog-search"><span className="visually-hidden">Pesquisar contas a pagar</span><span aria-hidden="true">⌕</span><input type="search" placeholder="Pesquisar descrição, fornecedor, categoria ou documento" value={query} onChange={(event) => setQuery(event.target.value)} /></label><label className="catalog-filter"><span>Situação</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as 'all' | PayableStatus)}><option value="all">Todas</option><option value="open">Em aberto</option><option value="partial">Parcialmente pago</option><option value="paid">Pago</option><option value="overdue">Vencido</option><option value="cancelled">Cancelado</option></select></label><span className="catalog-count">{visible.length} {visible.length === 1 ? 'conta' : 'contas'}</span></div>
      {visible.length === 0 ? <div className="catalog-empty"><span className="empty-state-icon" aria-hidden="true">▤</span><h2>{state.accounts.length === 0 ? 'Nenhuma conta cadastrada' : 'Nenhuma conta encontrada'}</h2><p>{state.accounts.length === 0 ? 'Cadastre uma conta ou importe uma compra quando desejar.' : 'Ajuste a pesquisa ou o filtro de situação.'}</p></div> : <>
        <div className="business-table-wrap account-table-scroll" role="region" aria-label="Tabela de contas a pagar, role horizontalmente" tabIndex={0}><table className="business-table payable-table"><thead><tr><th>Descrição</th><th>Fornecedor</th><th>Categoria</th><th>Vencimento</th><th>Valor original</th><th>Valor pago</th><th>Saldo</th><th>Situação</th><th><span className="visually-hidden">Ações</span></th></tr></thead><tbody>{visible.map((account) => <PayableRow key={account.id} account={account} onOpen={() => setSelectedId(account.id)} />)}</tbody></table></div>
        <div className="business-mobile-list">{visible.map((account) => <PayableCard key={account.id} account={account} onOpen={() => setSelectedId(account.id)} />)}</div>
      </>}
    </section>

    {formOpen && <PayableForm suppliers={activeSuppliers} onSave={handleCreate} onClose={() => setFormOpen(false)} />}
    {selectedAccount && <PayableDetails account={selectedAccount} onPayment={() => { setError(''); setPaymentOpen(true) }} onCancel={() => { setError(''); setCancelOpen(true) }} onClose={() => setSelectedId(null)} />}
    {selectedAccount && paymentOpen && <PayablePaymentForm account={selectedAccount} onSave={(payment) => handlePayment(selectedAccount.id, payment)} onClose={() => setPaymentOpen(false)} />}
    {selectedAccount && cancelOpen && <CancelPayableForm account={selectedAccount} onCancel={(reason) => handleCancel(selectedAccount.id, reason)} onClose={() => setCancelOpen(false)} />}
  </section>
}

function Indicator({ label, amount, tone }: { label: string; amount: number; tone: string }) {
  return <article className={`payable-indicator payable-indicator-${tone}`}><span>{label}</span><strong>{money(amount)}</strong></article>
}

function PayableRow({ account, onOpen }: { account: PayableAccount; onOpen: () => void }) {
  const status = payableStatus(account)
  return <tr><td><strong>{account.description}</strong><small>{account.documentNumber || 'Sem documento'}{account.installmentCount > 1 ? ` · Parcela ${account.installmentNumber}/${account.installmentCount}` : ''}</small></td><td>{account.supplierSnapshot?.name ?? '—'}</td><td>{account.category}</td><td>{dateLabel(account.dueDate)}</td><td>{money(account.originalAmount)}</td><td>{money(paidPayableAmount(account))}</td><td>{money(payableBalance(account))}</td><td><span className={`business-status payable-status-${status}`}>{statusLabels[status]}</span></td><td><button className="text-button" type="button" onClick={onOpen}>Detalhes</button></td></tr>
}

function PayableCard({ account, onOpen }: { account: PayableAccount; onOpen: () => void }) {
  const status = payableStatus(account)
  return <article className="business-mobile-card payable-mobile-card"><header><div><h2>{account.description}</h2><small>{account.supplierSnapshot?.name ?? 'Sem fornecedor'} · {account.category}</small></div><span className={`business-status payable-status-${status}`}>{statusLabels[status]}</span></header><dl><div><dt>Vencimento</dt><dd>{dateLabel(account.dueDate)}</dd></div><div><dt>Original</dt><dd>{money(account.originalAmount)}</dd></div><div><dt>Pago</dt><dd>{money(paidPayableAmount(account))}</dd></div><div><dt>Saldo</dt><dd>{money(payableBalance(account))}</dd></div></dl><button className="text-button" type="button" onClick={onOpen}>Ver detalhes</button></article>
}

function PayableDetails({ account, onPayment, onCancel, onClose }: { account: PayableAccount; onPayment: () => void; onCancel: () => void; onClose: () => void }) {
  const status = payableStatus(account)
  const sourceLabel = account.source.type === 'purchase' ? `Compra ${account.source.purchaseNumber}` : 'Cadastro manual'
  return <div className="catalog-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="catalog-dialog-content business-details payable-details" role="dialog" aria-modal="true" aria-labelledby="payable-details-title"><header className="catalog-dialog-header"><div><p className="eyebrow">{sourceLabel}</p><h2 id="payable-details-title">{account.description}</h2></div><button className="icon-button" type="button" aria-label="Fechar detalhes" onClick={onClose}>×</button></header><div className="payable-detail-body"><dl className="business-details-grid">{[
    ['Fornecedor', account.supplierSnapshot?.name ?? '—'], ['Categoria', account.category], ['Documento', account.documentNumber || '—'], ['Emissão', dateLabel(account.issueDate)], ['Vencimento', dateLabel(account.dueDate)], ['Valor original', money(account.originalAmount)], ['Valor pago', money(paidPayableAmount(account))], ['Saldo pendente', money(payableBalance(account))], ['Situação', statusLabels[status]], ['Observações', account.observations || '—'], ...(account.cancellationReason ? [['Justificativa do cancelamento', account.cancellationReason]] : []),
  ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><section className="payable-payment-history"><h3>Histórico de pagamentos</h3>{account.payments.length === 0 ? <p>Nenhum pagamento registrado.</p> : account.payments.map((payment) => <article key={payment.id}><div><strong>{money(payment.amount)} · {payablePaymentMethods.find((method) => method.id === payment.method)?.label ?? 'Outros'}</strong><time>{new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' }).format(new Date(payment.paidAt))}</time></div><small>{payment.sourcePurchasePaymentId ? 'Importado da compra' : 'Registrado em Contas a Pagar'}{payment.note ? ` · ${payment.note}` : ''}</small></article>)}</section>{account.source.type === 'purchase' && <p className="business-helper-notice">Importação explícita/sincronizada da compra. Pagamentos existentes na origem foram copiados; registre pagamentos futuros deste compromisso em Contas a Pagar para evitar lançamentos duplicados.</p>}</div><footer className="catalog-dialog-actions payable-detail-actions">{!account.cancelledAt && payableBalance(account) > 0 && <button className="button" type="button" onClick={onPayment}>Registrar pagamento</button>}{!account.cancelledAt && <button className="button button-secondary" type="button" onClick={onCancel}>Cancelar conta</button>}<button className="button button-secondary" type="button" onClick={onClose}>Fechar</button></footer></section></div>
}

export default ContasAPagar
