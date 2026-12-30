import { useState, type FormEvent } from 'react'
import type { Supplier } from '../../features/purchases/types'
import { parsePayableAmount } from '../../features/payables/payableModel'
import type { PayableDraft } from '../../features/payables/types'

function localToday() {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function distributeAmount(totalAmount: string, count: number) {
  const total = parsePayableAmount(totalAmount)
  if (!Number.isFinite(total) || total < 0) return Array.from({ length: count }, () => '0.00')
  const cents = Math.round(total * 100)
  const base = Math.floor(cents / count)
  const remainder = cents - base * count
  return Array.from({ length: count }, (_, index) => ((base + (index < remainder ? 1 : 0)) / 100).toFixed(2))
}

function nextMonth(value: string, offset: number) {
  const date = new Date(`${value}T12:00:00`)
  date.setMonth(date.getMonth() + offset)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export default function PayableForm({ suppliers, onSave, onClose }: {
  suppliers: Supplier[]
  onSave: (draft: PayableDraft) => string | null
  onClose: () => void
}) {
  const today = localToday()
  const [description, setDescription] = useState('')
  const [supplierId, setSupplierId] = useState('')
  const [category, setCategory] = useState('')
  const [documentNumber, setDocumentNumber] = useState('')
  const [issueDate, setIssueDate] = useState(today)
  const [totalAmount, setTotalAmount] = useState('')
  const [installments, setInstallments] = useState([{ dueDate: today, amount: '' }])
  const [observations, setObservations] = useState('')
  const [error, setError] = useState('')

  function changeCount(raw: string) {
    const count = Math.max(1, Math.min(60, Math.trunc(Number(raw) || 1)))
    setInstallments((current) => {
      const rows = Array.from({ length: count }, (_, index) => current[index] ?? { dueDate: nextMonth(current[0]?.dueDate || today, index), amount: '' })
      const amounts = distributeAmount(totalAmount, count)
      return rows.map((row, index) => ({ ...row, amount: amounts[index] }))
    })
  }

  function changeTotal(value: string) {
    setTotalAmount(value)
    setInstallments((current) => {
      const amounts = distributeAmount(value, current.length)
      return current.map((row, index) => ({ ...row, amount: amounts[index] }))
    })
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const saveError = onSave({ description, supplierId, category, documentNumber, issueDate, totalAmount, installments, observations })
    if (saveError) setError(saveError)
    else onClose()
  }

  const installmentSum = installments.reduce((sum, item) => sum + (Number.isFinite(parsePayableAmount(item.amount)) ? parsePayableAmount(item.amount) : 0), 0)

  return <div className="catalog-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section className="catalog-dialog-content business-dialog payable-dialog" role="dialog" aria-modal="true" aria-labelledby="payable-form-title">
      <header className="catalog-dialog-header"><div><p className="eyebrow">FINANCEIRO</p><h2 id="payable-form-title">Nova conta a pagar</h2></div><button className="icon-button" type="button" aria-label="Fechar formulário" onClick={onClose}>×</button></header>
      <form className="catalog-form" onSubmit={submit}><div className="business-form-grid">
        <label className="form-field business-wide"><span>Descrição <b>*</b></span><input required maxLength={160} value={description} onChange={(event) => setDescription(event.target.value)} /></label>
        <label className="form-field"><span>Fornecedor</span><select value={supplierId} onChange={(event) => setSupplierId(event.target.value)}><option value="">Sem fornecedor</option>{suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}{supplier.document ? ` · ${supplier.document}` : ''}</option>)}</select></label>
        <label className="form-field"><span>Categoria da despesa <b>*</b></span><input required maxLength={80} value={category} onChange={(event) => setCategory(event.target.value)} placeholder="Informe a categoria" /></label>
        <label className="form-field"><span>Número do documento</span><input maxLength={80} value={documentNumber} onChange={(event) => setDocumentNumber(event.target.value)} /></label>
        <label className="form-field"><span>Data de emissão <b>*</b></span><input required type="date" value={issueDate} onChange={(event) => setIssueDate(event.target.value)} /></label>
        <label className="form-field"><span>Valor total (R$) <b>*</b></span><input required type="text" inputMode="decimal" placeholder="0,00" value={totalAmount} onChange={(event) => changeTotal(event.target.value)} /></label>
        <label className="form-field"><span>Quantidade de parcelas</span><input type="number" min="1" max="60" step="1" value={installments.length} onChange={(event) => changeCount(event.target.value)} /></label>
        <section className="payable-installment-editor business-wide" aria-label="Vencimentos e valores das parcelas"><header><strong>Parcelas e vencimentos</strong><span>Soma: R$ {installmentSum.toFixed(2)} · Total: R$ {(parsePayableAmount(totalAmount) || 0).toFixed(2)}</span></header>{installments.map((item, index) => <div className="payable-installment-row" key={index}><strong>{installments.length > 1 ? `Parcela ${index + 1}` : 'Vencimento'}</strong><label className="form-field"><span>Vencimento <b>*</b></span><input required type="date" value={item.dueDate} onChange={(event) => setInstallments((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, dueDate: event.target.value } : row))} /></label><label className="form-field"><span>Valor (R$) <b>*</b></span><input required type="text" inputMode="decimal" value={item.amount} onChange={(event) => setInstallments((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, amount: event.target.value } : row))} /></label></div>)}</section>
        <label className="form-field business-wide"><span>Observações</span><textarea rows={3} maxLength={1000} value={observations} onChange={(event) => setObservations(event.target.value)} /></label>
      </div>{error && <p className="catalog-form-error" role="alert">{error}</p>}<footer className="catalog-dialog-actions"><button className="button button-secondary" type="button" onClick={onClose}>Cancelar</button><button className="button" type="submit">Salvar conta</button></footer></form>
    </section>
  </div>
}
