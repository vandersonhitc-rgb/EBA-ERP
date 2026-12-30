import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { loadCatalogItems, CatalogStorageError } from '../../features/catalog/catalogStorage'
import type { CatalogItem } from '../../features/catalog/types'
import { confirmPendingReceipt, createPendingReceipt, createPurchase, purchasePaymentStatus, purchaseReceiptStatus, stockCommandsForReceipt, addPurchasePayment } from '../../features/purchases/purchaseModel'
import { loadPurchaseState, PurchaseStorageError, savePurchaseState } from '../../features/purchases/purchaseStorage'
import type { Purchase, PurchaseDraft, PurchaseReceiptDraft, PurchaseState } from '../../features/purchases/types'
import { demoStockContext } from '../../features/stock/stockContext'
import { submitStockMovementBatch } from '../../features/stock/stockStorage'
import PurchaseDetails from './PurchaseDetails'
import PurchaseForm from './PurchaseForm'

type InitialData = { state: PurchaseState; products: CatalogItem[]; purchaseError: string; catalogError: string }

function readInitialData(): InitialData {
  let state: PurchaseState = { version: 1, suppliers: [], purchases: [] }
  let products: CatalogItem[] = []
  let purchaseError = ''
  let catalogError = ''
  try { state = loadPurchaseState() } catch (error) { purchaseError = error instanceof PurchaseStorageError ? error.message : 'Não foi possível carregar compras.' }
  try { products = loadCatalogItems().filter((item) => item.type === 'product') } catch (error) { catalogError = error instanceof CatalogStorageError ? error.message : 'Não foi possível carregar produtos do catálogo.' }
  return { state, products, purchaseError, catalogError }
}

function money(value: string | number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value) || 0)
}

function dateLabel(value: string) {
  const date = new Date(`${value}T12:00:00`)
  return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' }).format(date) : '—'
}

function Compras() {
  const [initial] = useState(readInitialData)
  const [state, setState] = useState(initial.state)
  const [products] = useState(initial.products)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [receiptFilter, setReceiptFilter] = useState('all')
  const [paymentFilter, setPaymentFilter] = useState('all')
  const [formOpen, setFormOpen] = useState(false)
  const [selectedPurchaseId, setSelectedPurchaseId] = useState<string | null>(null)
  const supplierById = useMemo(() => new Map(state.suppliers.map((supplier) => [supplier.id, supplier])), [state.suppliers])
  const activeSuppliers = state.suppliers.filter((supplier) => supplier.status === 'active')
  const selectedPurchase = state.purchases.find((purchase) => purchase.id === selectedPurchaseId) ?? null
  const visible = state.purchases.filter((purchase) => {
    const queryMatch = !query.trim() || purchase.number.toLocaleLowerCase('pt-BR').includes(query.trim().toLocaleLowerCase('pt-BR')) || purchase.supplierSnapshot.name.toLocaleLowerCase('pt-BR').includes(query.trim().toLocaleLowerCase('pt-BR'))
    const receiptStatus = purchaseReceiptStatus(purchase)
    const paymentStatus = purchasePaymentStatus(purchase)
    return queryMatch && (receiptFilter === 'all' || receiptStatus === receiptFilter) && (paymentFilter === 'all' || paymentStatus === paymentFilter)
  })

  function handleCreatePurchase(draft: PurchaseDraft) {
    try {
      const now = new Date().toISOString()
      const count = draft.paymentMode === 'installments' ? draft.installments.length : 1
      const purchase = createPurchase(state, state.suppliers, products, draft, {
        purchaseId: crypto.randomUUID(),
        itemIds: draft.items.map(() => crypto.randomUUID()),
        installmentIds: Array.from({ length: count }, () => crypto.randomUUID()),
        createdAt: now,
      })
      const next = { ...state, purchases: [purchase, ...state.purchases] }
      savePurchaseState(next)
      setState(next)
      setError('')
      return null
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Não foi possível salvar a compra.'
      setError(message)
      return message
    }
  }

  function handleReceive(purchaseId: string, draft: PurchaseReceiptDraft) {
    try {
      const freshState = loadPurchaseState()
      const purchase = freshState.purchases.find((item) => item.id === purchaseId)
      if (!purchase) throw new Error('A compra não foi encontrada. Atualize a lista e tente novamente.')
      let receipt = purchase.receipts.find((item) => item.status === 'pending')
      let pendingState = freshState
      if (receipt) {
        if (receipt.id !== draft.id) throw new Error('Há outro recebimento pendente para esta compra. Retome-o para evitar duplicidade.')
      } else {
        receipt = createPendingReceipt(purchase, draft)
        const pendingPurchase = { ...purchase, receipts: [...purchase.receipts, receipt] }
        pendingState = { ...freshState, purchases: freshState.purchases.map((item) => item.id === purchaseId ? pendingPurchase : item) }
        savePurchaseState(pendingState)
        setState(pendingState)
      }

      const entries = stockCommandsForReceipt(purchase, receipt)
      const result = submitStockMovementBatch(entries, demoStockContext)
      const movementIds = Object.fromEntries(result.results.map((item) => [item.idempotencyKey, item.movementId]))
      const confirmed = confirmPendingReceipt({ ...purchase, receipts: pendingState.purchases.find((item) => item.id === purchaseId)?.receipts ?? purchase.receipts }, receipt.id, movementIds)
      const next = { ...pendingState, purchases: pendingState.purchases.map((item) => item.id === purchaseId ? confirmed : item) }
      savePurchaseState(next)
      setState(next)
      setError('')
      return null
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Não foi possível confirmar o recebimento.'
      try { setState(loadPurchaseState()) } catch { /* keep last known pending state for recovery UI */ }
      setError(message)
      return message
    }
  }

  function handleResumeReceipt(purchaseId: string, receiptId: string) {
    try {
      const freshState = loadPurchaseState()
      const purchase = freshState.purchases.find((item) => item.id === purchaseId)
      const receipt = purchase?.receipts.find((item) => item.id === receiptId && item.status === 'pending')
      if (!purchase || !receipt) throw new Error('O recebimento pendente não foi encontrado.')
      const result = submitStockMovementBatch(stockCommandsForReceipt(purchase, receipt), demoStockContext)
      const movementIds = Object.fromEntries(result.results.map((item) => [item.idempotencyKey, item.movementId]))
      const confirmed = confirmPendingReceipt(purchase, receiptId, movementIds)
      const next = { ...freshState, purchases: freshState.purchases.map((item) => item.id === purchaseId ? confirmed : item) }
      savePurchaseState(next)
      setState(next)
      setError('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível retomar o recebimento.')
    }
  }

  function handleSavePayment(purchaseId: string, input: { installmentId: string; paidAt: string; amount: string; note: string; id: string }) {
    try {
      const purchase = state.purchases.find((item) => item.id === purchaseId)
      if (!purchase) throw new Error('Compra não encontrada.')
      const updated = addPurchasePayment(purchase, input.installmentId, { id: input.id, paidAt: input.paidAt, amount: input.amount, note: input.note })
      const next = { ...state, purchases: state.purchases.map((item) => item.id === purchaseId ? updated : item) }
      savePurchaseState(next)
      setState(next)
      setError('')
      return null
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Não foi possível salvar o pagamento.'
      setError(message)
      return message
    }
  }

  const storageBlocked = Boolean(initial.purchaseError)
  return <section className="page-shell business-page" aria-labelledby="purchases-title">
    <header className="page-heading business-page-heading"><div><p className="eyebrow">OPERAÇÃO</p><h1 id="purchases-title">Compras</h1><p className="page-description">Registre compras, acompanhe recebimentos e consulte contas a pagar.</p></div><button className="button" type="button" disabled={storageBlocked || Boolean(initial.catalogError) || activeSuppliers.length === 0 || products.length === 0} onClick={() => { setError(''); setFormOpen(true) }}>+ Nova compra</button></header>
    <div className="business-local-notice" role="note"><span className="catalog-local-dot" aria-hidden="true" /><span>Registro local. Salvar uma compra não movimenta o estoque; o saldo muda somente após confirmação do recebimento.</span></div>
    {initial.purchaseError && <p className="catalog-storage-error" role="alert">{initial.purchaseError}</p>}
    {initial.catalogError && <p className="catalog-storage-error" role="alert">Os produtos não puderam ser carregados: {initial.catalogError}</p>}
    {error && <p className="catalog-storage-error" role="alert">{error}</p>}
    {!initial.purchaseError && activeSuppliers.length === 0 && <p className="business-helper-notice">Cadastre ou ative um fornecedor antes de registrar compras. <Link to="/fornecedores">Abrir fornecedores</Link></p>}
    {!initial.catalogError && products.length === 0 && <p className="business-helper-notice">Não há produtos controláveis no catálogo deste navegador. Serviços não são adicionados às compras.</p>}

    <section className="catalog-panel purchase-list-panel" aria-label="Lista de compras"><div className="catalog-toolbar business-toolbar"><label className="catalog-search"><span className="visually-hidden">Pesquisar compra ou fornecedor</span><span aria-hidden="true">⌕</span><input type="search" placeholder="Pesquisar número ou fornecedor" value={query} onChange={(event) => setQuery(event.target.value)} /></label><label className="catalog-filter"><span>Recebimento</span><select value={receiptFilter} onChange={(event) => setReceiptFilter(event.target.value)}><option value="all">Todos</option><option value="pending">Pendente</option><option value="partial">Parcial</option><option value="received">Recebido</option></select></label><label className="catalog-filter"><span>Pagamento</span><select value={paymentFilter} onChange={(event) => setPaymentFilter(event.target.value)}><option value="all">Todos</option><option value="pending">Pendente</option><option value="partial">Parcial</option><option value="paid">Pago</option><option value="overdue">Vencido</option></select></label><span className="catalog-count">{visible.length} {visible.length === 1 ? 'compra' : 'compras'}</span></div>
      {visible.length === 0 ? <div className="catalog-empty"><span className="empty-state-icon" aria-hidden="true">＋</span><h2>{state.purchases.length === 0 ? 'Nenhuma compra cadastrada' : 'Nenhuma compra encontrada'}</h2><p>{state.purchases.length === 0 ? 'As compras reais registradas aparecerão aqui.' : 'Ajuste a pesquisa ou os filtros.'}</p></div> : <>
        <div className="business-table-wrap"><table className="business-table purchases-table"><thead><tr><th>Número / data</th><th>Fornecedor</th><th>Total</th><th>Recebimento</th><th>Pagamento</th><th><span className="visually-hidden">Detalhes</span></th></tr></thead><tbody>{visible.map((purchase) => <PurchaseRow key={purchase.id} purchase={purchase} onOpen={() => setSelectedPurchaseId(purchase.id)} />)}</tbody></table></div>
        <div className="business-mobile-list">{visible.map((purchase) => <PurchaseCard key={purchase.id} purchase={purchase} onOpen={() => setSelectedPurchaseId(purchase.id)} />)}</div>
      </>}
    </section>

    {formOpen && <PurchaseForm suppliers={activeSuppliers} products={products} onSave={handleCreatePurchase} onClose={() => setFormOpen(false)} />}
    {selectedPurchase && <PurchaseDetails key={selectedPurchase.id} purchase={selectedPurchase} supplier={supplierById.get(selectedPurchase.supplierId)} onReceive={(draft) => handleReceive(selectedPurchase.id, draft)} onResume={(receiptId) => handleResumeReceipt(selectedPurchase.id, receiptId)} onSavePayment={(input) => handleSavePayment(selectedPurchase.id, input)} onClose={() => setSelectedPurchaseId(null)} />}
  </section>
}

function statusText(status: ReturnType<typeof purchaseReceiptStatus> | ReturnType<typeof purchasePaymentStatus>) {
  if (status === 'received') return 'Recebido'
  if (status === 'pending') return 'Pendente'
  if (status === 'partial') return 'Parcial'
  if (status === 'paid') return 'Pago'
  if (status === 'overdue') return 'Vencido'
  return status
}

function PurchaseRow({ purchase, onOpen }: { purchase: Purchase; onOpen: () => void }) {
  const receipt = purchaseReceiptStatus(purchase)
  const payment = purchasePaymentStatus(purchase)
  return <tr><td><strong>{purchase.number}</strong><small>{dateLabel(purchase.purchaseDate)}</small></td><td>{purchase.supplierSnapshot.name}</td><td className="purchase-money">{money(purchase.total)}</td><td><span className={`business-status business-${receipt}`}>{statusText(receipt)}</span></td><td><span className={`business-status purchase-pay-${payment}`}>{statusText(payment)}</span></td><td><button className="text-button" type="button" onClick={onOpen}>Detalhes</button></td></tr>
}

function PurchaseCard({ purchase, onOpen }: { purchase: Purchase; onOpen: () => void }) {
  const receipt = purchaseReceiptStatus(purchase)
  const payment = purchasePaymentStatus(purchase)
  return <article className="business-mobile-card purchase-mobile-card"><header><div><h2>{purchase.number}</h2><small>{dateLabel(purchase.purchaseDate)} · {purchase.supplierSnapshot.name}</small></div><strong>{money(purchase.total)}</strong></header><div className="purchase-mobile-status"><span className={`business-status business-${receipt}`}>Estoque: {statusText(receipt)}</span><span className={`business-status purchase-pay-${payment}`}>Pagamento: {statusText(payment)}</span></div><button className="text-button" type="button" onClick={onOpen}>Ver detalhes</button></article>
}

export default Compras
