import { useState, type FormEvent } from 'react'
import type { CatalogItem } from '../../features/catalog/types'
import { calculateControlUnitCost } from '../../features/catalog/catalogFormModel'
import type { StockMovementCommand, StockMovementType } from '../../features/stock/types'

type StockMovementFormProps = {
  products: CatalogItem[]
  getBalance: (productId: string) => number
  onSubmit: (product: CatalogItem, command: StockMovementCommand) => { error: string | null; duplicate: boolean }
  onClose: () => void
}

function today() {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function StockMovementForm({ products, getBalance, onSubmit, onClose }: StockMovementFormProps) {
  const [type, setType] = useState<StockMovementType>('entry')
  const [productId, setProductId] = useState(products[0]?.id ?? '')
  const [quantity, setQuantity] = useState('')
  const [targetBalance, setTargetBalance] = useState('')
  const [purchaseCost, setPurchaseCost] = useState('')
  const [date, setDate] = useState(today)
  const [reason, setReason] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [idempotencyKey] = useState(() => crypto.randomUUID())
  const product = products.find((item) => item.id === productId)
  const purchaseUnit = product?.purchasePackage?.purchaseUnit ?? product?.unit ?? ''
  const entryControlQuantity = product?.purchasePackage
    ? Number(quantity) * Number(product.purchasePackage.contentQuantity)
    : Number(quantity)
  const controlUnitCost = product?.purchasePackage ? calculateControlUnitCost(product.purchasePackage) : null

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    if (!product) {
      setError('Selecione um produto cadastrado.')
      return
    }
    if (type === 'adjustment' && !reason.trim()) {
      setError('Informe uma justificativa para o ajuste.')
      return
    }
    const eventDate = new Date()
    const [year, month, day] = date.split('-').map(Number)
    eventDate.setFullYear(year, month - 1, day)
    const occurredAt = eventDate.toISOString()
    const command: StockMovementCommand = {
      idempotencyKey,
      type,
      quantity,
      unit: type === 'entry' ? purchaseUnit : product.unit,
      occurredAt,
      reason,
      note,
      ...(type === 'entry' ? { purchaseUnit, purchaseCost } : {}),
      ...(type === 'adjustment' ? { targetBalance } : {}),
    }
    const result = onSubmit(product, command)
    if (result.error) {
      setError(result.error)
      return
    }
    onClose()
  }

  const typeLabel = type === 'entry' ? 'Entrada' : type === 'exit' ? 'Saída' : type === 'loss' ? 'Perda' : 'Ajuste de saldo'

  return (
    <div className="catalog-modal-backdrop stock-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="catalog-dialog-content stock-movement-dialog" role="dialog" aria-modal="true" aria-labelledby="stock-movement-title">
        <div className="catalog-dialog-header">
          <div><p className="eyebrow">CONTROLE DE ESTOQUE</p><h2 id="stock-movement-title">Nova movimentação</h2></div>
          <button className="icon-button" type="button" aria-label="Fechar movimentação" onClick={onClose}>×</button>
        </div>

        <form className="catalog-form" onSubmit={handleSubmit}>
          <div className="stock-form-grid">
            <label className="form-field">
              <span>Tipo de movimentação <span aria-hidden="true">*</span></span>
              <select value={type} onChange={(event) => { setType(event.target.value as StockMovementType); setQuantity(''); setError('') }}>
                <option value="entry">Entrada</option>
                <option value="exit">Saída</option>
                <option value="loss">Perda</option>
                <option value="adjustment">Ajuste de saldo</option>
              </select>
            </label>
            <label className="form-field">
              <span>Produto <span aria-hidden="true">*</span></span>
              <select required value={productId} onChange={(event) => setProductId(event.target.value)}>
                <option value="" disabled>Selecione um produto</option>
                {products.map((item) => <option key={item.id} value={item.id}>{item.name}{item.code ? ` · ${item.code}` : ''}</option>)}
              </select>
            </label>

            {type === 'entry' ? <>
              <label className="form-field">
                <span>Quantidade recebida <span aria-hidden="true">*</span></span>
                <input required type="number" min="0.000001" step="any" inputMode="decimal" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
              </label>
              <label className="form-field">
                <span>Unidade de compra</span>
                <input readOnly value={purchaseUnit} aria-label="Unidade de compra do produto" />
              </label>
              {product?.purchasePackage && <div className="stock-conversion-preview" aria-live="polite">
                <span>Conversão para unidade de controle</span>
                <strong>{Number.isFinite(entryControlQuantity) && entryControlQuantity > 0 ? new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 6 }).format(entryControlQuantity) : '—'} {product.unit}</strong>
              </div>}
              <label className="form-field">
                <span>Custo total desta entrada (R$) <span aria-hidden="true">*</span></span>
                <input required type="number" min="0.01" step="0.01" inputMode="decimal" value={purchaseCost} onChange={(event) => setPurchaseCost(event.target.value)} />
                {controlUnitCost && <small>Custo cadastrado por {product?.unit}: R$ {new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(controlUnitCost))}. Informe o custo efetivo desta entrada.</small>}
              </label>
            </> : type === 'adjustment' ? <>
              <div className="stock-current-balance">Saldo atual<strong>{new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 6 }).format(product ? getBalance(product.id) : 0)} {product?.unit}</strong></div>
              <label className="form-field">
                <span>Novo saldo correto <span aria-hidden="true">*</span></span>
                <input required type="number" min="0" step="any" inputMode="decimal" value={targetBalance} onChange={(event) => setTargetBalance(event.target.value)} />
              </label>
            </> : <label className="form-field">
              <span>Quantidade em {product?.unit || 'unidade de controle'} <span aria-hidden="true">*</span></span>
              <input required type="number" min="0.000001" step="any" inputMode="decimal" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
            </label>}

            <label className="form-field">
              <span>Data <span aria-hidden="true">*</span></span>
              <input required type="date" value={date} onChange={(event) => setDate(event.target.value)} />
            </label>
            {type !== 'entry' && <label className="form-field">
              <span>{type === 'adjustment' ? 'Justificativa do ajuste' : 'Motivo'} <span aria-hidden="true">*</span></span>
              <input required maxLength={180} value={reason} onChange={(event) => setReason(event.target.value)} placeholder={type === 'adjustment' ? 'Explique a correção do saldo' : 'Informe o motivo'} />
            </label>}
            {type === 'entry' && <label className="form-field">
              <span>Observação</span>
              <input maxLength={240} value={note} onChange={(event) => setNote(event.target.value)} />
            </label>}
            {type !== 'entry' && <label className="form-field stock-field-wide">
              <span>Observação</span>
              <textarea maxLength={240} rows={3} value={note} onChange={(event) => setNote(event.target.value)} />
            </label>}
          </div>
          {error && <p className="catalog-form-error" role="alert">{error}</p>}
          <div className="catalog-dialog-actions">
            <button className="button button-secondary" type="button" onClick={onClose}>Cancelar</button>
            <button className="button" type="submit">Registrar {typeLabel.toLocaleLowerCase('pt-BR')}</button>
          </div>
        </form>
      </section>
    </div>
  )
}

export default StockMovementForm
