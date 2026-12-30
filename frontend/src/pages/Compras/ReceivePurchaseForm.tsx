import { useState, type FormEvent } from 'react'
import type { Purchase } from '../../features/purchases/types'
import { receivedPurchaseQuantity } from '../../features/purchases/purchaseModel'

function localToday() {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export default function ReceivePurchaseForm({ purchase, onSubmit, onClose }: {
  purchase: Purchase
  onSubmit: (draft: { id: string; receivedAt: string; note: string; lines: Array<{ purchaseItemId: string; purchaseQuantity: string }> }) => string | null
  onClose: () => void
}) {
  const [date, setDate] = useState(localToday)
  const [note, setNote] = useState('')
  const [quantities, setQuantities] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [receiptId] = useState(() => crypto.randomUUID())

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const currentTime = new Date()
    const [year, month, day] = date.split('-').map(Number)
    currentTime.setFullYear(year, month - 1, day)
    const result = onSubmit({
      id: receiptId,
      receivedAt: currentTime.toISOString(),
      note,
      lines: Object.entries(quantities).filter(([, quantity]) => Number(quantity) > 0).map(([purchaseItemId, purchaseQuantity]) => ({ purchaseItemId, purchaseQuantity })),
    })
    if (result) setError(result)
    else onClose()
  }

  return <div className="catalog-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section className="catalog-dialog-content business-dialog receive-dialog" role="dialog" aria-modal="true" aria-labelledby="receive-title">
      <header className="catalog-dialog-header"><div><p className="eyebrow">{purchase.number}</p><h2 id="receive-title">Receber mercadorias</h2></div><button className="icon-button" type="button" aria-label="Fechar recebimento" onClick={onClose}>×</button></header>
      <form className="catalog-form" onSubmit={submit}>
        <p className="business-form-intro">Somente as quantidades informadas abaixo serão lançadas no estoque. O restante continuará pendente.</p>
        <div className="business-form-grid">
          <label className="form-field"><span>Data do recebimento <b>*</b></span><input required type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label>
          <label className="form-field"><span>Observação</span><input maxLength={240} value={note} onChange={(event) => setNote(event.target.value)} /></label>
          <div className="receive-lines business-wide">{purchase.items.map((item) => {
            const received = receivedPurchaseQuantity(purchase, item.id)
            const remaining = Math.max(0, Number(item.orderedQuantity) - received)
            if (remaining <= 0.000001) return null
            return <div className="receive-line" key={item.id}><div><strong>{item.product.name}</strong><small>{item.purchaseUnit} · pedido {new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 6 }).format(Number(item.orderedQuantity))} · recebido {new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 6 }).format(received)} · pendente {new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 6 }).format(remaining)}</small>{item.product.purchasePackage && <small>Conversão salva na compra: 1 {item.purchaseUnit} = {item.product.purchasePackage.contentQuantity} {item.product.unit}</small>}</div><label className="form-field"><span>Receber agora ({item.purchaseUnit})</span><input type="number" min="0" max={remaining} step="any" inputMode="decimal" value={quantities[item.id] ?? ''} onChange={(event) => { setQuantities((current) => ({ ...current, [item.id]: event.target.value })); setError('') }} /></label></div>
          })}</div>
        </div>
        {error && <p className="catalog-form-error" role="alert">{error}</p>}
        <footer className="catalog-dialog-actions"><button type="button" className="button button-secondary" onClick={onClose}>Cancelar</button><button type="submit" className="button">Confirmar recebimento</button></footer>
      </form>
    </section>
  </div>
}
