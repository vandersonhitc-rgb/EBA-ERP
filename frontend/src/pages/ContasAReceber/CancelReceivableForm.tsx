import { useState, type FormEvent } from 'react'
import type { ReceivableAccount } from '../../features/receivables/types'

export default function CancelReceivableForm({ account, onCancel, onClose }: { account: ReceivableAccount; onCancel: (reason: string) => string | null; onClose: () => void }) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = onCancel(reason)
    if (result) setError(result)
    else onClose()
  }
  return <div className="catalog-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="catalog-dialog-content business-dialog" role="dialog" aria-modal="true" aria-labelledby="receivable-cancel-title"><header className="catalog-dialog-header"><div><p className="eyebrow">CANCELAMENTO</p><h2 id="receivable-cancel-title">Cancelar conta</h2></div><button className="icon-button" type="button" aria-label="Fechar formulário" onClick={onClose}>×</button></header><form className="catalog-form" onSubmit={submit}><p>O histórico será preservado. Conta: <strong>{account.description}</strong></p><label className="form-field"><span>Justificativa <b>*</b></span><textarea required minLength={3} maxLength={500} rows={4} value={reason} onChange={(event) => setReason(event.target.value)} /></label>{error && <p className="catalog-form-error" role="alert">{error}</p>}<footer className="catalog-dialog-actions"><button className="button button-secondary" type="button" onClick={onClose}>Voltar</button><button className="button" type="submit">Confirmar cancelamento</button></footer></form></section></div>
}
