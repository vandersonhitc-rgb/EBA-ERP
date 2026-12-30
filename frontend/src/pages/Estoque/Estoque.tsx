import { useMemo, useState } from 'react'
import { loadCatalogItems } from '../../features/catalog/catalogStorage'
import { calculateControlUnitCost } from '../../features/catalog/catalogFormModel'
import type { CatalogItem } from '../../features/catalog/types'
import { demoStockContext } from '../../features/stock/stockContext'
import { readStockPageData } from '../../features/stock/stockPageData'
import { findStockBalance, stockQuantity } from '../../features/stock/stockModel'
import { loadStockState, saveMinimumQuantity, submitStockMovement } from '../../features/stock/stockStorage'
import type { StockMovementCommand, StockMovementType, StockState } from '../../features/stock/types'
import StockMovementForm from './StockMovementForm'

type SituationFilter = 'all' | 'normal' | 'low'

function readInitialState() {
  return readStockPageData(loadCatalogItems, loadStockState)
}

function formatNumber(value: number | string) {
  const number = Number(value)
  if (!Number.isFinite(number)) return '—'
  return new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 6 }).format(number)
}

function formatMoney(value: number | null) {
  if (value === null || !Number.isFinite(value)) return '—'
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value)
}

function formatDate(value: string) {
  const date = new Date(value)
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(date)
    : '—'
}

function stockCostPerUnit(item: CatalogItem): number | null {
  const rawCost = item.purchasePackage ? calculateControlUnitCost(item.purchasePackage) : item.cost
  if (rawCost === null || rawCost.trim() === '') return null
  const cost = Number(rawCost)
  return Number.isFinite(cost) && cost >= 0 ? cost : null
}

function movementLabel(type: StockMovementType) {
  if (type === 'entry') return 'Entrada'
  if (type === 'exit') return 'Saída'
  if (type === 'loss') return 'Perda'
  return 'Ajuste'
}

function Estoque() {
  const [initial] = useState(readInitialState)
  const [products] = useState(initial.products)
  const [stock, setStock] = useState(initial.stock)
  const [catalogError] = useState(initial.catalogError)
  const [stockLoadError] = useState(initial.stockError)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [situation, setSituation] = useState<SituationFilter>('all')
  const [movementOpen, setMovementOpen] = useState(false)
  const [minimumDrafts, setMinimumDrafts] = useState<Record<string, string>>({})
  const stockAvailable = !stockLoadError

  const categories = useMemo(() => [...new Set(products.map((item) => item.category))].sort((a, b) => a.localeCompare(b, 'pt-BR')), [products])
  const rows = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('pt-BR')
    return products.filter((item) => {
      const balance = findStockBalance(stock, item.id, demoStockContext)
      const quantity = Number(balance?.quantity ?? '0')
      const minimum = Number(balance?.minimumQuantity ?? '0')
      const low = quantity <= 0 || (minimum > 0 && quantity <= minimum)
      return (!query || item.name.toLocaleLowerCase('pt-BR').includes(query) || item.code.toLocaleLowerCase('pt-BR').includes(query)) &&
        (category === 'all' || item.category === category) &&
        (!stockAvailable || situation === 'all' || (situation === 'low' ? low : !low))
    })
  }, [products, stock, search, category, situation, stockAvailable])

  const lowCount = stockAvailable ? products.filter((item) => {
    const balance = findStockBalance(stock, item.id, demoStockContext)
    const quantity = Number(balance?.quantity ?? '0')
    const minimum = Number(balance?.minimumQuantity ?? '0')
    return quantity <= 0 || (minimum > 0 && quantity <= minimum)
  }).length : null
  const hasStock = stockAvailable && products.some((item) => stockQuantity(stock, item.id, demoStockContext) > 0)
  const costsComplete = products.every((item) => stockCostPerUnit(item) !== null)
  const estimatedValue = hasStock && costsComplete
    ? products.reduce((total, item) => total + stockQuantity(stock, item.id, demoStockContext) * (stockCostPerUnit(item) ?? 0), 0)
    : null

  function handleMinimumChange(productId: string, value: string) {
    setMinimumDrafts((current) => ({ ...current, [productId]: value }))
  }

  function handleMinimumSave(product: CatalogItem) {
    const currentDraft = minimumDrafts[product.id]
    if (currentDraft === undefined) return
    try {
      const next = saveMinimumQuantity(product.id, currentDraft, demoStockContext)
      setStock(next)
      setMinimumDrafts((current) => {
        const copy = { ...current }
        delete copy[product.id]
        return copy
      })
      setError('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível atualizar o estoque mínimo.')
      setMinimumDrafts((current) => {
        const copy = { ...current }
        delete copy[product.id]
        return copy
      })
    }
  }

  function handleMovement(product: CatalogItem, command: StockMovementCommand) {
    try {
      const result = submitStockMovement(product, command, demoStockContext)
      setStock(result.state)
      setError('')
      setNotice(result.duplicate ? 'Esta movimentação já havia sido registrada; o saldo não foi alterado novamente.' : `${movementLabel(command.type)} registrada no histórico.`)
      return { error: null, duplicate: result.duplicate }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Não foi possível registrar a movimentação.'
      setError(message)
      return { error: message, duplicate: false }
    }
  }

  function productBalance(productId: string) {
    return stockQuantity(stock, productId, demoStockContext)
  }

  return (
    <section className="page-shell stock-page" aria-labelledby="stock-page-title">
      <header className="page-heading stock-page-heading">
        <div>
          <p className="eyebrow">OPERAÇÃO</p>
          <h1 id="stock-page-title">Controle de Estoque</h1>
          <p className="page-description">Acompanhe os saldos por unidade de controle e registre movimentações manuais.</p>
        </div>
        <button className="button" type="button" disabled={Boolean(catalogError || stockLoadError || error) || products.length === 0} onClick={() => { setNotice(''); setMovementOpen(true) }}>+ Nova movimentação</button>
      </header>

      <div className="stock-demo-notice" role="note">
        <span className="catalog-local-dot" aria-hidden="true" />
        <span><strong>Contexto local de demonstração.</strong> {demoStockContext.companyLabel}; {demoStockContext.warehouseLabel}. Não há cadastro multiempresa ativo.</span>
      </div>
      {catalogError && <p className="catalog-storage-error" role="alert">{catalogError}</p>}
      {stockLoadError && <p className="catalog-storage-error" role="alert">Os produtos foram carregados, mas os saldos e o histórico estão indisponíveis. Nenhuma operação de estoque foi habilitada para proteger os registros locais. Detalhe: {stockLoadError}</p>}
      {error && <p className="catalog-storage-error" role="alert">{error}</p>}
      {notice && <p className="stock-success-notice" role="status">{notice}</p>}

      <div className="stock-summary-grid" aria-label="Resumo do estoque">
        <article className="stock-summary-card"><span>Produtos controlados</span><strong>{products.length}</strong></article>
        <article className="stock-summary-card stock-summary-low"><span>Itens com estoque baixo</span><strong>{lowCount ?? '—'}</strong></article>
        <article className="stock-summary-card"><span>Valor estimado do estoque</span><strong>{formatMoney(stockAvailable ? estimatedValue : null)}</strong><small>{!stockAvailable ? 'Indisponível enquanto os saldos não puderem ser lidos.' : estimatedValue === null ? 'Disponível quando houver saldo e custos cadastrados.' : 'Estimativa baseada no custo unitário do catálogo.'}</small></article>
      </div>

      <section className="catalog-panel stock-panel" aria-labelledby="stock-list-title">
        <div className="stock-section-heading"><div><h2 id="stock-list-title">Saldos por produto</h2><p>O saldo é exibido na unidade de controle cadastrada no catálogo.</p></div></div>
        <div className="catalog-toolbar stock-toolbar">
          <label className="catalog-search"><span className="visually-hidden">Pesquisar produto por nome ou código</span><span aria-hidden="true">⌕</span><input type="search" placeholder="Pesquisar produto ou código" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
          <label className="catalog-filter"><span>Categoria</span><select value={category} onChange={(event) => setCategory(event.target.value)}><option value="all">Todas</option>{categories.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
          <label className="catalog-filter"><span>Situação</span><select value={situation} onChange={(event) => setSituation(event.target.value as SituationFilter)}><option value="all">Todas</option><option value="normal">Normal</option><option value="low">Estoque baixo</option></select></label>
          <span className="catalog-count" aria-live="polite">{rows.length} {rows.length === 1 ? 'produto' : 'produtos'}</span>
        </div>
        {products.length === 0 ? <div className="catalog-empty"><span className="empty-state-icon" aria-hidden="true">□</span><h2>Nenhum produto controlável neste armazenamento</h2><p>O estoque lê os produtos do catálogo salvo neste navegador e endereço. Confirme se abriu o mesmo perfil e origem em que os produtos foram cadastrados. Serviços não possuem estoque.</p></div> : rows.length === 0 ? <div className="catalog-empty"><h2>Nenhum produto encontrado</h2><p>Ajuste a pesquisa ou os filtros.</p></div> : <>
          <div className="stock-table-wrap">
            <table className="stock-table">
              <thead><tr><th>Produto / código</th><th>Categoria</th><th>Unidade</th><th>Saldo atual</th><th>Estoque mínimo</th><th>Situação</th></tr></thead>
              <tbody>{rows.map((product) => <StockRow key={product.id} product={product} stock={stock} stockAvailable={stockAvailable} minimumDraft={minimumDrafts[product.id]} onMinimumChange={handleMinimumChange} onMinimumSave={handleMinimumSave} />)}</tbody>
            </table>
          </div>
          <div className="stock-mobile-list">{rows.map((product) => <StockCard key={product.id} product={product} stock={stock} stockAvailable={stockAvailable} minimumDraft={minimumDrafts[product.id]} onMinimumChange={handleMinimumChange} onMinimumSave={handleMinimumSave} />)}</div>
        </>}
      </section>

      <section className="catalog-panel stock-history-panel" aria-labelledby="stock-history-title">
        <div className="stock-section-heading"><div><h2 id="stock-history-title">Histórico de movimentações</h2><p>Movimentações confirmadas são mantidas como registro permanente nesta demonstração local.</p></div><span className="catalog-count">{stock.movements.length} {stock.movements.length === 1 ? 'registro' : 'registros'}</span></div>
        {stock.movements.length === 0 ? <div className="stock-history-empty">Nenhuma movimentação registrada.</div> : <>
          <div className="stock-history-table-wrap"><table className="stock-history-table"><thead><tr><th>Data e hora</th><th>Tipo</th><th>Produto</th><th>Quantidade</th><th>Saldo anterior</th><th>Saldo posterior</th><th>Observação / motivo</th></tr></thead>
            <tbody>{stock.movements.map((movement) => <tr key={movement.id}><td>{formatDate(movement.occurredAt)}</td><td><span className={`stock-movement-badge stock-movement-${movement.type}`}>{movementLabel(movement.type)}</span></td><td>{movement.productName}<small>{movement.productCode || 'Sem código'}</small></td><td>{movement.type === 'entry' && movement.purchaseQuantity ? `${formatNumber(movement.purchaseQuantity)} ${movement.purchaseUnit} → ` : ''}{formatNumber(movement.quantity)} {movement.unit}</td><td>{formatNumber(movement.previousBalance)} {movement.unit}</td><td>{formatNumber(movement.newBalance)} {movement.unit}</td><td>{movement.reason || movement.note || '—'}{movement.note && movement.reason ? <small>{movement.note}</small> : null}{movement.type === 'entry' && movement.purchaseCost ? <small>Custo: {formatMoney(Number(movement.purchaseCost))}</small> : null}</td></tr>)}</tbody>
          </table></div>
          <div className="stock-history-mobile">{stock.movements.map((movement) => <article className="stock-history-card" key={movement.id}><div className="stock-history-card-heading"><span className={`stock-movement-badge stock-movement-${movement.type}`}>{movementLabel(movement.type)}</span><time>{formatDate(movement.occurredAt)}</time></div><h3>{movement.productName}</h3><p>{movement.type === 'entry' && movement.purchaseQuantity ? `${formatNumber(movement.purchaseQuantity)} ${movement.purchaseUnit} → ` : ''}{formatNumber(movement.quantity)} {movement.unit}</p><dl><div><dt>Saldo anterior</dt><dd>{formatNumber(movement.previousBalance)} {movement.unit}</dd></div><div><dt>Saldo posterior</dt><dd>{formatNumber(movement.newBalance)} {movement.unit}</dd></div></dl>{movement.reason && <p className="stock-history-reason">{movement.reason}</p>}{movement.note && <p className="stock-history-reason">{movement.note}</p>}{movement.purchaseCost && <p className="stock-history-reason">Custo: {formatMoney(Number(movement.purchaseCost))}</p>}</article>)}</div>
        </>}
      </section>

      {movementOpen && stockAvailable && !catalogError && <StockMovementForm products={products} getBalance={productBalance} onSubmit={handleMovement} onClose={() => setMovementOpen(false)} />}
    </section>
  )
}

type StockItemProps = {
  product: CatalogItem
  stock: StockState
  stockAvailable: boolean
  minimumDraft?: string
  onMinimumChange: (productId: string, value: string) => void
  onMinimumSave: (product: CatalogItem) => void
}

function isLowStock(quantity: number, minimum: number) {
  return quantity <= 0 || (minimum > 0 && quantity <= minimum)
}

function MinimumInput({ product, stock, value, disabled, onChange, onSave }: { product: CatalogItem; stock: StockState; value?: string; disabled: boolean; onChange: StockItemProps['onMinimumChange']; onSave: StockItemProps['onMinimumSave'] }) {
  const savedValue = findStockBalance(stock, product.id, demoStockContext)?.minimumQuantity ?? '0'
  return <input className="stock-minimum-input" type="number" min="0" step="any" inputMode="decimal" disabled={disabled} aria-label={`Estoque mínimo de ${product.name}, em ${product.unit}`} value={value ?? String(Number(savedValue))} onChange={(event) => onChange(product.id, event.target.value)} onBlur={() => onSave(product)} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }} />
}

function StockRow(props: StockItemProps) {
  const balance = findStockBalance(props.stock, props.product.id, demoStockContext)
  const quantity = Number(balance?.quantity ?? '0')
  const minimum = Number(props.minimumDraft ?? balance?.minimumQuantity ?? '0')
  const low = isLowStock(quantity, minimum)
  return <tr><td className="stock-product-cell"><strong>{props.product.name}</strong><small>{props.product.code || 'Sem código'}</small></td><td>{props.product.category}</td><td>{props.product.unit}</td><td className="stock-quantity-cell">{props.stockAvailable ? `${formatNumber(quantity)} ${props.product.unit}` : '—'}</td><td><MinimumInput product={props.product} stock={props.stock} value={props.minimumDraft} disabled={!props.stockAvailable} onChange={props.onMinimumChange} onSave={props.onMinimumSave} /></td><td><span className={`stock-status-badge ${!props.stockAvailable ? '' : low ? 'stock-status-low' : 'stock-status-normal'}`}>{props.stockAvailable ? low ? 'Estoque baixo' : 'Normal' : 'Indisponível'}</span></td></tr>
}

function StockCard(props: StockItemProps) {
  const balance = findStockBalance(props.stock, props.product.id, demoStockContext)
  const quantity = Number(balance?.quantity ?? '0')
  const minimum = Number(props.minimumDraft ?? balance?.minimumQuantity ?? '0')
  const low = isLowStock(quantity, minimum)
  return <article className="stock-product-card"><header><div><h3>{props.product.name}</h3><small>{props.product.code || 'Sem código'} · {props.product.category}</small></div><span className={`stock-status-badge ${!props.stockAvailable ? '' : low ? 'stock-status-low' : 'stock-status-normal'}`}>{props.stockAvailable ? low ? 'Estoque baixo' : 'Normal' : 'Indisponível'}</span></header><dl><div><dt>Unidade de controle</dt><dd>{props.product.unit}</dd></div><div><dt>Saldo atual</dt><dd className="stock-quantity-cell">{props.stockAvailable ? `${formatNumber(quantity)} ${props.product.unit}` : '—'}</dd></div><div><dt>Estoque mínimo</dt><dd><MinimumInput product={props.product} stock={props.stock} value={props.minimumDraft} disabled={!props.stockAvailable} onChange={props.onMinimumChange} onSave={props.onMinimumSave} /></dd></div></dl></article>
}

export default Estoque
