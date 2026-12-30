import { useMemo, useRef, useState } from 'react'
import { loadCatalogItems, CatalogStorageError } from '../../features/catalog/catalogStorage'
import type { CatalogItem } from '../../features/catalog/types'
import { customerCompanyContext } from '../../features/customers/customerContext'
import { CustomerStorageError, loadCustomerState } from '../../features/customers/customerStorage'
import type { Customer } from '../../features/customers/types'
import { demoStockContext } from '../../features/stock/stockContext'
import { loadStockState, StockStorageError, submitStockMovementBatch } from '../../features/stock/stockStorage'
import { stockQuantity } from '../../features/stock/stockModel.ts'
import { confirmPendingSale, createPendingSale, isSalePaymentBalanced, resetPaymentsForEmptyCart, salePaymentMethods, salePaymentTotal, saleTotals, stockCommandsForSale } from '../../features/sales/salesModel'
import { loadSaleState, SaleStorageError, saveSaleState } from '../../features/sales/salesStorage'
import type { Sale, SaleDraft, SalePaymentMethod, SaleState } from '../../features/sales/types'
import { syncConfirmedCreditSales } from '../../features/receivables/receivableModel'
import { loadReceivableState, saveReceivableState } from '../../features/receivables/receivableStorage'

type CartLine = { productId: string; presentationId: string | null; quantity: number }
type PaymentDraft = { id: string; method: SalePaymentMethod; amount: string | null; installments: number }

function readInitialData() {
  let catalog: CatalogItem[] = []
  let stock = null as ReturnType<typeof loadStockState> | null
  let sales: SaleState = { version: 1, sales: [] }
  let customers: Customer[] = []
  let customerError = ''
  const errors: string[] = []
  try { catalog = loadCatalogItems() } catch (error) { errors.push(error instanceof CatalogStorageError ? error.message : 'Falha ao carregar o catálogo.') }
  try { stock = loadStockState() } catch (error) { errors.push(error instanceof StockStorageError ? error.message : 'Falha ao carregar o estoque.') }
  try { sales = loadSaleState() } catch (error) { errors.push(error instanceof SaleStorageError ? error.message : 'Falha ao carregar as vendas.') }
  try { customers = loadCustomerState().customers } catch (error) { customerError = error instanceof CustomerStorageError ? error.message : 'Falha ao carregar clientes.' }
  return { catalog, stock, sales, customers, customerError, error: errors.join(' ') }
}

function localDateTime() {
  const date = new Date()
  const offset = date.getTimezoneOffset() * 60000
  return new Date(date.getTime() - offset).toISOString().slice(0, 16)
}

function localDate() { return localDateTime().slice(0, 10) }

function money(value: number | string) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value) || 0)
}

function paymentLabel(method: SalePaymentMethod) {
  return salePaymentMethods.find((item) => item.id === method)?.label ?? 'Outros'
}

function productPresentation(item: CatalogItem, presentationId: string | null) {
  return presentationId ? item.presentations.find((presentation) => presentation.id === presentationId) : undefined
}

function NovaVenda() {
  const [initial] = useState(readInitialData)
  const products = useMemo(() => initial.catalog.filter((item) => item.type === 'product'), [initial.catalog])
  const [stock, setStock] = useState(initial.stock)
  const [sales, setSales] = useState(initial.sales.sales)
  const [customerId, setCustomerId] = useState('')
  const [cart, setCart] = useState<CartLine[]>([])
  const [productId, setProductId] = useState('')
  const [presentationId, setPresentationId] = useState('')
  const [quantity, setQuantity] = useState(1)
  const [discount, setDiscount] = useState('0.00')
  const [occurredAt, setOccurredAt] = useState(localDateTime)
  const [creditDueDate, setCreditDueDate] = useState(localDate)
  const [payments, setPayments] = useState<PaymentDraft[]>(resetPaymentsForEmptyCart(crypto.randomUUID()))
  const [error, setError] = useState('')
  const [isProcessing, setIsProcessing] = useState(false)
  const processingRef = useRef(false)

  const selectedProduct = products.find((item) => item.id === productId)
  const selectedPresentation = selectedProduct && presentationId ? productPresentation(selectedProduct, presentationId) : undefined
  const selectedPrice = Number(selectedPresentation?.salePrice ?? selectedProduct?.salePrice ?? 0)
  const totals = useMemo(() => saleTotals(cart.map((line) => {
    const product = products.find((item) => item.id === line.productId)
    const presentation = product ? productPresentation(product, line.presentationId) : undefined
    return { quantity: line.quantity, unitPrice: presentation?.salePrice ?? product?.salePrice ?? '0' }
  }), discount), [cart, products, discount])
  const paymentTotal = salePaymentTotal(payments, totals.total)
  const canConfirm = !isProcessing && cart.length > 0 && Number(totals.total) > 0 &&
    isSalePaymentBalanced(payments, totals.total) && (!payments.some((payment) => payment.method === 'store_credit') || (Boolean(customerId) && Boolean(creditDueDate))) && !initial.error

  function availableStock(item: CatalogItem) {
    return stock ? stockQuantity(stock, item.id, demoStockContext) : 0
  }

  function addToCart() {
    if (!selectedProduct) { setError('Selecione um produto do catálogo.'); return }
    if (selectedProduct.presentations.length > 0 && !selectedPresentation) { setError('Selecione uma apresentação.'); return }
    if (selectedProduct.presentations.length === 0 && !Number.isFinite(Number(selectedProduct.salePrice))) { setError('O produto não possui preço de venda válido.'); return }
    setCart((current) => {
      const found = current.find((line) => line.productId === selectedProduct.id && line.presentationId === (selectedPresentation?.id ?? null))
      return found
        ? current.map((line) => line === found ? { ...line, quantity: line.quantity + quantity } : line)
        : [...current, { productId: selectedProduct.id, presentationId: selectedPresentation?.id ?? null, quantity }]
    })
    setError('')
    setQuantity(1)
  }

  function createDraft(): SaleDraft {
    const hasStoreCredit = payments.some((payment) => payment.method === 'store_credit')
    return { lines: cart, discount, payments: payments.map(({ method, amount, installments }) => ({ method, amount: amount ?? (payments.length === 1 ? totals.total : ''), installments })), occurredAt: new Date(occurredAt).toISOString(), customerId: customerId || null, creditDueDate: hasStoreCredit ? creditDueDate : null }
  }

  async function processSale(sale: Sale, isRecovery: boolean) {
    if (processingRef.current) return
    processingRef.current = true
    setIsProcessing(true)
    setError('')
    let stockCommitted = false
    try {
      const persisted = loadSaleState()
      const pending = sale
      if (!isRecovery) {
        const pendingState = { ...persisted, sales: [sale, ...persisted.sales] }
        saveSaleState(pendingState)
        setSales(pendingState.sales)
      }
      const result = submitStockMovementBatch(stockCommandsForSale(pending), demoStockContext)
      stockCommitted = true
      const movementIds = Object.fromEntries(result.results.map((item) => [item.idempotencyKey, item.movementId]))
      const confirmed = confirmPendingSale(pending, movementIds)
      const current = loadSaleState()
      const confirmedState = { ...current, sales: current.sales.map((item) => item.id === sale.id ? confirmed : item) }
      saveSaleState(confirmedState)
      setSales(confirmedState.sales)
      setStock(result.state)
      let receivableWarning = ''
      try {
        const receivables = loadReceivableState()
        const synchronized = syncConfirmedCreditSales(receivables, [confirmed], customerCompanyContext.companyId)
        if (synchronized.added) saveReceivableState(synchronized.state)
      } catch (receivableError) {
        const detail = receivableError instanceof Error ? ` ${receivableError.message}` : ''
        receivableWarning = ` O saldo do crediário não foi sincronizado.${detail} Contas a Receber tentará sincronizar novamente.`
      }
      if (!isRecovery) {
        setCart([])
        setDiscount('0.00')
        setPayments(resetPaymentsForEmptyCart(crypto.randomUUID()))
        setCustomerId('')
        setOccurredAt(localDateTime())
        setCreditDueDate(localDate())
      }
      setError(`Venda ${sale.number} concluída com baixa registrada no estoque.${receivableWarning}`)
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Não foi possível concluir a venda.'
      if (!isRecovery && !stockCommitted) {
        try {
          const current = loadSaleState()
          const safeState = { ...current, sales: current.sales.filter((item) => item.id !== sale.id) }
          saveSaleState(safeState)
          setSales(safeState.sales)
        } catch {
          try { setSales(loadSaleState().sales) } catch { /* Preserve the visible state if storage is unavailable. */ }
        }
      } else {
        try { setSales(loadSaleState().sales) } catch { /* Keep the recoverable pending sale visible when possible. */ }
      }
      try { setStock(loadStockState()) } catch { /* Keep prior stock view if storage is temporarily unavailable. */ }
      setError(`${message}${stockCommitted ? ' A venda permanece pendente para recuperação; tente concluí-la novamente pelo histórico.' : ''}`)
    } finally {
      processingRef.current = false
      setIsProcessing(false)
    }
  }

  function finalizeSale() {
    if (processingRef.current) return
    if (cart.length === 0 || Number(totals.total) <= 0) {
      setError('Adicione ao menos um item e informe um total maior que zero para confirmar a venda.')
      return
    }
    try {
      const currentState = loadSaleState()
      const draft = createDraft()
      const customers = customerId ? loadCustomerState().customers : initial.customers
      const sale = createPendingSale(currentState, products, draft, {
        saleId: crypto.randomUUID(),
        lineIds: draft.lines.map(() => crypto.randomUUID()),
        paymentIds: draft.payments.map(() => crypto.randomUUID()),
      }, customers, customerCompanyContext.companyId)
      void processSale(sale, false)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Revise os dados da venda.')
    }
  }

  function recoverSale(sale: Sale) {
    void processSale(sale, true)
  }

  function updatePayment(id: string, field: 'method' | 'amount' | 'installments', value: string) {
    setPayments((current) => current.map((payment) => payment.id !== id ? payment : {
      ...payment,
      [field]: field === 'installments' ? Math.max(1, Math.min(24, Number(value) || 1)) : value,
      ...(field === 'method' && value !== 'credit' ? { installments: 1 } : {}),
    }))
  }

  function addPayment() {
    setPayments((current) => [
      ...current.map((payment) => payment.amount === null ? { ...payment, amount: totals.total } : payment),
      { id: crypto.randomUUID(), method: 'pix', amount: '0.00', installments: 1 },
    ])
  }

  function removePayment(id: string) {
    setPayments((current) => {
      const remaining = current.filter((payment) => payment.id !== id)
      return remaining.length === 1 ? [{ ...remaining[0], amount: null }] : remaining
    })
  }

  function removeCartLine(line: CartLine) {
    const remaining = cart.filter((item) => item !== line)
    setCart(remaining)
    if (remaining.length === 0) {
      setDiscount('0.00')
      setPayments(resetPaymentsForEmptyCart(crypto.randomUUID()))
    }
  }

  const pendingSales = sales.filter((sale) => sale.status === 'pending')
  const confirmedSales = sales.filter((sale) => sale.status === 'confirmed')
  const activeCustomers = initial.customers.filter((customer) => customer.companyId === customerCompanyContext.companyId && customer.status === 'active')

  return <section className="page-shell sales-page" aria-labelledby="sales-title">
    <header className="page-heading sales-page-heading"><div><p className="eyebrow">PDV / VENDAS</p><h1 id="sales-title">Nova venda</h1><p className="page-description">Selecione produtos, confirme o pagamento e registre a baixa correspondente no estoque.</p></div><span className="sales-context-badge">{demoStockContext.companyLabel}</span></header>
    <div className="business-local-notice" role="note"><span className="catalog-local-dot" aria-hidden="true" /><span>Vendas e pagamentos ficam salvos localmente neste navegador. As formas de pagamento são apenas registradas; não há integração com operadoras, PIX ou módulo financeiro.</span></div>
    {initial.error && <p className="catalog-storage-error" role="alert">{initial.error}</p>}
    {initial.customerError && <p className="business-helper-notice" role="status">{initial.customerError} O PDV continua disponível para vendas sem cliente identificado.</p>}
    {error && <p className={error.startsWith('Venda ') ? 'sales-success-message' : 'catalog-storage-error'} role={error.startsWith('Venda ') ? 'status' : 'alert'}>{error}</p>}
    {!initial.error.includes('catálogo') && products.length === 0 && <p className="business-helper-notice">Nenhum produto está cadastrado no catálogo deste navegador. Cadastre produtos em Produtos e Serviços para iniciar uma venda. Serviços não são mercadorias de estoque.</p>}

    <div className="sales-workspace">
      <section className="catalog-panel sales-builder" aria-labelledby="sale-builder-title">
        <header className="sales-section-heading"><div><p className="eyebrow">VENDA ATUAL</p><h2 id="sale-builder-title">Adicionar produto</h2></div></header>
        <div className="sales-product-picker">
          <label className="form-field sales-customer-field"><span>Cliente (opcional)</span><select value={customerId} disabled={Boolean(initial.customerError)} onChange={(event) => setCustomerId(event.target.value)}><option value="">Venda sem cliente identificado</option>{activeCustomers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}{customer.document ? ` · ${customer.document}` : ''}</option>)}</select></label>
          <label className="form-field"><span>Produto</span><select value={productId} onChange={(event) => { const item = products.find((product) => product.id === event.target.value); setProductId(event.target.value); setPresentationId(item?.presentations[0]?.id ?? ''); setError('') }}><option value="">Selecione um produto</option>{products.map((item) => <option key={item.id} value={item.id}>{item.name}{item.code ? ` · ${item.code}` : ''}</option>)}</select></label>
          {selectedProduct && selectedProduct.presentations.length > 0 && <label className="form-field"><span>Apresentação</span><select value={presentationId} onChange={(event) => setPresentationId(event.target.value)}>{selectedProduct.presentations.map((presentation) => <option key={presentation.id} value={presentation.id}>{presentation.description} · {money(presentation.salePrice)}</option>)}</select></label>}
          {selectedProduct && selectedProduct.presentations.length === 0 && <div className="sales-base-price"><span>Preço por {selectedProduct.unit}</span><strong>{money(selectedProduct.salePrice)}</strong></div>}
          <label className="form-field sales-quantity-field"><span>Quantidade</span><input type="number" min="1" step="1" value={quantity} onChange={(event) => setQuantity(Math.max(1, Number(event.target.value) || 1))} /></label>
          <div className="sales-picker-summary">{selectedProduct && <span>Estoque disponível: <strong>{new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 6 }).format(availableStock(selectedProduct))} {selectedProduct.unit}</strong>{selectedPresentation && <> · Consumo: <strong>{new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 6 }).format(Number(selectedPresentation.controlQuantity) * quantity)} {selectedProduct.unit}</strong></>}</span>}</div>
          <button className="button sales-add-button" type="button" disabled={!selectedProduct || isProcessing} onClick={addToCart}>Adicionar ao carrinho · {money(selectedPrice * quantity)}</button>
        </div>
      </section>

      <section className="catalog-panel sales-cart" aria-labelledby="cart-title"><header className="sales-section-heading"><div><p className="eyebrow">ITENS DA VENDA</p><h2 id="cart-title">Carrinho <span>{cart.length}</span></h2></div></header>
        {cart.length === 0 ? <div className="catalog-empty sales-cart-empty"><span className="empty-state-icon" aria-hidden="true">＋</span><h3>Carrinho vazio</h3><p>Adicione produtos cadastrados para começar.</p></div> : <div className="sales-cart-lines">{cart.map((line) => {
          const product = products.find((item) => item.id === line.productId)
          if (!product) return null
          const presentation = productPresentation(product, line.presentationId)
          const price = Number(presentation?.salePrice ?? product.salePrice)
          return <article className="sales-cart-line" key={`${line.productId}:${line.presentationId ?? 'base'}`}><div className="sales-cart-line-heading"><div><strong>{product.name}</strong><span>{presentation?.description ?? `Unidade · ${product.unit}`} · {money(price)} cada</span></div><button type="button" className="text-button text-button-danger" aria-label={`Remover ${product.name}`} onClick={() => removeCartLine(line)}>Remover</button></div><div className="sales-cart-line-controls"><label className="form-field"><span>Quantidade</span><input type="number" min="1" step="1" value={line.quantity} onChange={(event) => setCart((current) => current.map((item) => item === line ? { ...item, quantity: Math.max(1, Number(event.target.value) || 1) } : item))} /></label><span className="sales-line-consumption">Baixa: {new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 6 }).format(Number(presentation?.controlQuantity ?? 1) * line.quantity)} {product.unit}</span><strong className="sales-line-total">{money(price * line.quantity)}</strong></div></article>
        })}</div>}
        <div className="sales-calculation"><div><span>Subtotal</span><strong>{money(totals.subtotal)}</strong></div><label className="form-field"><span>Desconto (R$)</span><input type="number" min="0" max={totals.subtotal} step="0.01" inputMode="decimal" value={discount} onChange={(event) => setDiscount(event.target.value)} /></label><div className="sales-grand-total"><span>Total</span><strong>{money(totals.total)}</strong></div></div>
      </section>
    </div>

    <section className="catalog-panel sales-checkout" aria-labelledby="payment-title"><header className="sales-section-heading"><div><p className="eyebrow">FINALIZAÇÃO</p><h2 id="payment-title">Pagamento</h2></div></header>
      <div className="sales-payment-list">{payments.map((payment, index) => <div className="sales-payment-row" key={payment.id}><label className="form-field"><span>Forma {index + 1}</span><select value={payment.method} onChange={(event) => updatePayment(payment.id, 'method', event.target.value)}>{salePaymentMethods.map((method) => <option key={method.id} value={method.id}>{method.label}</option>)}</select></label><label className="form-field"><span>Valor (R$)</span><input type="text" inputMode="decimal" autoComplete="off" maxLength={18} value={payment.amount ?? (payments.length === 1 ? totals.total : '')} onChange={(event) => updatePayment(payment.id, 'amount', event.target.value)} /></label>{payment.method === 'credit' && <label className="form-field"><span>Parcelas no cartão</span><input type="number" min="1" max="24" step="1" value={payment.installments} onChange={(event) => updatePayment(payment.id, 'installments', event.target.value)} /></label>}{payments.length > 1 && <button className="text-button text-button-danger" type="button" onClick={() => removePayment(payment.id)}>Remover</button>}</div>)}</div>
      {payments.some((payment) => payment.method === 'store_credit') && <label className="form-field sales-credit-due"><span>Vencimento do crediário</span><input required type="date" value={creditDueDate} onChange={(event) => setCreditDueDate(event.target.value)} /><small>O saldo será associado ao cliente selecionado e registrado em Contas a Receber.</small></label>}
      <div className="sales-payment-footer"><button className="button button-secondary" type="button" disabled={isProcessing} onClick={addPayment}>+ Dividir pagamento</button><label className="form-field sales-date-field"><span>Data e hora</span><input type="datetime-local" value={occurredAt} onChange={(event) => setOccurredAt(event.target.value)} /></label><span className="sales-payment-sum">Pagamentos: <strong>{money(paymentTotal)}</strong></span><button className="button sales-confirm-button" type="button" disabled={!canConfirm} onClick={finalizeSale}>{isProcessing ? 'Confirmando…' : 'Confirmar venda'}</button></div>
      <p className="business-form-intro">O saldo de estoque é revalidado na confirmação. O crediário gera uma conta a receber do cliente; cartão parcelado continua sendo apenas registrado como condição da venda.</p>
    </section>

    <section className="catalog-panel sales-history" aria-labelledby="sales-history-title"><header className="sales-section-heading"><div><p className="eyebrow">REGISTROS</p><h2 id="sales-history-title">Histórico de vendas</h2></div><span className="catalog-count">{confirmedSales.length} {confirmedSales.length === 1 ? 'venda' : 'vendas'}</span></header>
      {pendingSales.length > 0 && <div className="sales-pending-list"><h3>Vendas pendentes de recuperação</h3>{pendingSales.map((sale) => <article className="sales-pending-row" key={sale.id}><div><strong>{sale.number}</strong><span>{sale.lines.length} itens · {money(sale.total)}</span></div><button className="button" type="button" disabled={isProcessing} onClick={() => recoverSale(sale)}>Retomar baixa e concluir</button></article>)}</div>}
      {confirmedSales.length === 0 ? <div className="catalog-empty"><span className="empty-state-icon" aria-hidden="true">▤</span><h3>Nenhuma venda registrada</h3><p>As vendas confirmadas aparecerão aqui.</p></div> : <div className="sales-history-list">{confirmedSales.map((sale) => <details className="sales-history-card" key={sale.id}><summary><span><strong>{sale.number}</strong><small>{new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(sale.occurredAt))} · Cliente: {sale.customer?.name ?? 'Não identificado'} · {sale.lines.length} {sale.lines.length === 1 ? 'item' : 'itens'}</small></span><strong>{money(sale.total)}</strong></summary><div className="sales-history-detail">{sale.customer && <div className="sales-history-customer"><strong>Cliente: {sale.customer.name}</strong><span>{sale.customer.document || 'Sem documento'}{sale.customer.phone ? ` · ${sale.customer.phone}` : ''}</span><small>{[sale.customer.address, sale.customer.number, sale.customer.neighborhood, sale.customer.city, sale.customer.state].filter(Boolean).join(', ') || 'Endereço não informado'}</small></div>}<ul>{sale.lines.map((line) => <li key={line.id}><span>{line.quantity} × {line.presentationDescription}</span><strong>{money(line.lineTotal)}</strong><small>Baixa: {new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 6 }).format(Number(line.controlQuantity) * line.quantity)} {line.product.unit}</small></li>)}</ul><p><span>Subtotal {money(sale.subtotal)} · Desconto {money(sale.discount)}</span><strong>Pagamento: {sale.payments.map((payment) => `${paymentLabel(payment.method)} ${money(payment.amount)}${payment.installments > 1 ? ` (${payment.installments}x)` : ''}`).join(' · ')}</strong></p></div></details>)}</div>}
    </section>
  </section>
}

export default NovaVenda
