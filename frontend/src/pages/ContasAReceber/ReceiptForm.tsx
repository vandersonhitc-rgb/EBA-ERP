import { useState, type FormEvent } from 'react'
import { receivableBalance, receivableMethods } from '../../features/receivables/receivableModel'
import type { ReceivableAccount, ReceiptDraft } from '../../features/receivables/types'

function localDateTime() {
  const date = new Date()
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

export default function ReceiptForm({ account, onSave, onClose }: { account: ReceivableAccount; onSave: (draft: ReceiptDraft) => string | null; onClose: () => void }) {
  const [receivedAt, setReceivedAt] = useState(localDateTime)
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<ReceiptDraft['method']>('pix')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [id] = useState(() => crypto.randomUUID())
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = onSave({ id, receivedAt: new Date(receivedAt).toISOString(), amount, method, note })
    if (result) setError(result)
    else onClose()
  }
  return <div className="catalog-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="catalog-dialog-content business-dialog" role="dialog" aria-modal="true" aria-labelledby="receipt-form-title"><header className="catalog-dialog-header"><div><p className="eyebrow">{account.description}</p><h2 id="receipt-form-title">Registrar recebimento</h2></div><button className="icon-button" type="button" aria-label="Fechar formulário" onClick={onClose}>×</button></header><form className="catalog-form" onSubmit={submit}><p className="payable-balance-callout">Saldo pendente: <strong>{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(receivableBalance(account))}</strong></p><div className="business-form-grid">
    <label className="form-field"><span>Data e hora <b>*</b></span><input required type="datetime-local" value={receivedAt} onChange={(event) => setReceivedAt(event.target.value)} /></label>
    <label className="form-field"><span>Valor (R$) <b>*</b></span><input required inputMode="decimal" placeholder="0,00" value={amount} onChange={(event) => setAmount(event.target.value)} /></label>
    <label className="form-field"><span>Forma de recebimento <b>*</b></span><select value={method} onChange={(event) => setMethod(event.target.value as ReceiptDraft['method'])}>{receivableMethods.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
    <label className="form-field business-wide"><span>Observação</span><textarea rows={3} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} /></label>
  </div>{error && <p className="catalog-form-error" role="alert">{error}</p>}<footer className="catalog-dialog-actions"><button className="button button-secondary" type="button" onClick={onClose}>Cancelar</button><button className="button" type="submit">Confirmar recebimento</button></footer></form></section></div>
}
