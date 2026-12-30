import { useState, type FormEvent } from 'react'
import type { Purchase } from '../../features/purchases/types'

function localToday() {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export default function RecordPaymentForm({ purchase, onSave, onClose }: {
  purchase: Purchase
  onSave: (input: { installmentId: string; paidAt: string; amount: string; note: string; id: string }) => string | null
  onClose: () => void
}) {
  const [installmentId, setInstallmentId] = useState(purchase.installments.find((item) => item.payments.reduce((sum, payment) => sum + Number(payment.amount), 0) < Number(item.amount))?.id ?? '')
  const [date, setDate] = useState(localToday)
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [paymentId] = useState(() => crypto.randomUUID())
  const installment = purchase.installments.find((item) => item.id === installmentId)
  const paid = installment?.payments.reduce((sum, payment) => sum + Number(payment.amount), 0) ?? 0
  const remaining = Math.max(0, Number(installment?.amount ?? 0) - paid)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const localDate = new Date(`${date}T12:00:00`).toISOString()
    const result = onSave({ installmentId, paidAt: localDate, amount, note, id: paymentId })
    if (result) setError(result)
    else onClose()
  }

  return <div className="catalog-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="catalog-dialog-content business-dialog payment-dialog" role="dialog" aria-modal="true" aria-labelledby="record-payment-title"><header className="catalog-dialog-header"><div><p className="eyebrow">{purchase.number}</p><h2 id="record-payment-title">Registrar pagamento</h2></div><button className="icon-button" type="button" aria-label="Fechar pagamento" onClick={onClose}>×</button></header><form className="catalog-form" onSubmit={submit}><div className="business-form-grid"><label className="form-field business-wide"><span>Parcela</span><select required value={installmentId} onChange={(event) => { setInstallmentId(event.target.value); setAmount('') }}>{purchase.installments.map((item) => { const itemPaid = item.payments.reduce((sum, payment) => sum + Number(payment.amount), 0); const itemRemaining = Math.max(0, Number(item.amount) - itemPaid); return <option disabled={itemRemaining <= 0} key={item.id} value={item.id}>Parcela {item.number} · vencimento {item.dueDate} · saldo R$ {itemRemaining.toFixed(2)}</option> })}</select></label><div className="purchase-total-preview business-wide"><span>Saldo desta parcela</span><strong>{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(remaining)}</strong></div><label className="form-field"><span>Valor pago (R$) <b>*</b></span><input required type="number" min="0.01" max={remaining} step="0.01" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} /></label><label className="form-field"><span>Data do pagamento <b>*</b></span><input required type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label><label className="form-field business-wide"><span>Observação</span><input maxLength={200} value={note} onChange={(event) => setNote(event.target.value)} /></label></div>{error && <p className="catalog-form-error" role="alert">{error}</p>}<footer className="catalog-dialog-actions"><button type="button" className="button button-secondary" onClick={onClose}>Cancelar</button><button type="submit" className="button">Salvar pagamento</button></footer></form></section></div>
}
