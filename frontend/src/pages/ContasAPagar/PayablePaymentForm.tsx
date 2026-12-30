import { useState, type FormEvent } from 'react'
import { payableBalance, payablePaymentMethods } from '../../features/payables/payableModel'
import type { PayableAccount, PayablePaymentDraft } from '../../features/payables/types'

function localToday() {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export default function PayablePaymentForm({ account, onSave, onClose }: {
  account: PayableAccount
  onSave: (payment: PayablePaymentDraft) => string | null
  onClose: () => void
}) {
  const [paidAt, setPaidAt] = useState(localToday)
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<PayablePaymentDraft['method']>('cash')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [paymentId] = useState(() => crypto.randomUUID())

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = onSave({ id: paymentId, paidAt: new Date(`${paidAt}T12:00:00`).toISOString(), amount, method, note })
    if (result) setError(result)
    else onClose()
  }

  return <div className="catalog-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="catalog-dialog-content business-dialog payable-dialog" role="dialog" aria-modal="true" aria-labelledby="payable-payment-title"><header className="catalog-dialog-header"><div><p className="eyebrow">{account.description}</p><h2 id="payable-payment-title">Registrar pagamento</h2></div><button className="icon-button" type="button" aria-label="Fechar pagamento" onClick={onClose}>×</button></header><form className="catalog-form" onSubmit={submit}><p className="payable-balance-callout">Saldo pendente: <strong>{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(payableBalance(account))}</strong></p><div className="business-form-grid"><label className="form-field"><span>Data do pagamento <b>*</b></span><input required type="date" value={paidAt} onChange={(event) => setPaidAt(event.target.value)} /></label><label className="form-field"><span>Valor (R$) <b>*</b></span><input required type="text" inputMode="decimal" placeholder="0,00" value={amount} onChange={(event) => setAmount(event.target.value)} /></label><label className="form-field"><span>Forma de pagamento <b>*</b></span><select value={method} onChange={(event) => setMethod(event.target.value as PayablePaymentDraft['method'])}>{payablePaymentMethods.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label><label className="form-field business-wide"><span>Observação</span><textarea rows={3} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} /></label></div>{error && <p className="catalog-form-error" role="alert">{error}</p>}<footer className="catalog-dialog-actions"><button className="button button-secondary" type="button" onClick={onClose}>Cancelar</button><button className="button" type="submit">Confirmar pagamento</button></footer></form></section></div>
}
