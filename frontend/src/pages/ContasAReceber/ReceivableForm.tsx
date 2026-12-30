import { useState, type FormEvent } from 'react'
import type { Customer } from '../../features/customers/types'
import type { ReceivableDraft } from '../../features/receivables/types'

function localDate() {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export default function ReceivableForm({ customers, onSave, onClose }: { customers: Customer[]; onSave: (draft: ReceivableDraft) => string | null; onClose: () => void }) {
  const today = localDate()
  const [description, setDescription] = useState('')
  const [customerId, setCustomerId] = useState('')
  const [documentNumber, setDocumentNumber] = useState('')
  const [issueDate, setIssueDate] = useState(today)
  const [dueDate, setDueDate] = useState(today)
  const [amount, setAmount] = useState('')
  const [observations, setObservations] = useState('')
  const [error, setError] = useState('')

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = onSave({ description, customerId, documentNumber, issueDate, dueDate, amount, observations })
    if (result) setError(result)
    else onClose()
  }

  return <div className="catalog-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="catalog-dialog-content business-dialog" role="dialog" aria-modal="true" aria-labelledby="receivable-form-title"><header className="catalog-dialog-header"><div><p className="eyebrow">FINANCEIRO</p><h2 id="receivable-form-title">Nova conta a receber</h2></div><button className="icon-button" type="button" aria-label="Fechar formulário" onClick={onClose}>×</button></header><form className="catalog-form" onSubmit={submit}><div className="business-form-grid">
    <label className="form-field business-wide"><span>Descrição <b>*</b></span><input required maxLength={160} value={description} onChange={(event) => setDescription(event.target.value)} /></label>
    <label className="form-field"><span>Cliente</span><select value={customerId} onChange={(event) => setCustomerId(event.target.value)}><option value="">Sem cliente associado</option>{customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}{customer.document ? ` · ${customer.document}` : ''}</option>)}</select></label>
    <label className="form-field"><span>Número do documento</span><input maxLength={80} value={documentNumber} onChange={(event) => setDocumentNumber(event.target.value)} /></label>
    <label className="form-field"><span>Data de emissão <b>*</b></span><input required type="date" value={issueDate} onChange={(event) => setIssueDate(event.target.value)} /></label>
    <label className="form-field"><span>Data de vencimento <b>*</b></span><input required type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} /></label>
    <label className="form-field"><span>Valor total (R$) <b>*</b></span><input required inputMode="decimal" placeholder="0,00" value={amount} onChange={(event) => setAmount(event.target.value)} /></label>
    <label className="form-field business-wide"><span>Observações</span><textarea rows={3} maxLength={1000} value={observations} onChange={(event) => setObservations(event.target.value)} /></label>
  </div>{error && <p className="catalog-form-error" role="alert">{error}</p>}<footer className="catalog-dialog-actions"><button className="button button-secondary" type="button" onClick={onClose}>Cancelar</button><button className="button" type="submit">Salvar conta</button></footer></form></section></div>
}
