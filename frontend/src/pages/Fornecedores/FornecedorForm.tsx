import { useState, type FormEvent } from 'react'
import type { Supplier, SupplierStatus, SupplierType } from '../../features/purchases/types'

export type SupplierDraft = Omit<Supplier, 'id' | 'createdAt' | 'updatedAt'>

const emptySupplier: SupplierDraft = {
  name: '', type: 'business', document: '', phone: '', whatsapp: '', email: '',
  postalCode: '', address: '', number: '', neighborhood: '', city: '', state: '',
  notes: '', status: 'active',
}

export default function FornecedorForm({ supplier, onSave, onClose }: {
  supplier: Supplier | null
  onSave: (draft: SupplierDraft) => string | null
  onClose: () => void
}) {
  const [values, setValues] = useState<SupplierDraft>(supplier ? {
    name: supplier.name, type: supplier.type, document: supplier.document, phone: supplier.phone,
    whatsapp: supplier.whatsapp, email: supplier.email, postalCode: supplier.postalCode,
    address: supplier.address, number: supplier.number, neighborhood: supplier.neighborhood,
    city: supplier.city, state: supplier.state, notes: supplier.notes, status: supplier.status,
  } : emptySupplier)
  const [error, setError] = useState('')

  function update<K extends keyof SupplierDraft>(key: K, value: SupplierDraft[K]) {
    setValues((current) => ({ ...current, [key]: value }))
    setError('')
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const saveError = onSave({ ...values, name: values.name.trim(), document: values.document.trim() })
    if (saveError) setError(saveError)
    else onClose()
  }

  return <div className="catalog-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section className="catalog-dialog-content business-dialog supplier-dialog" role="dialog" aria-modal="true" aria-labelledby="supplier-form-title">
      <header className="catalog-dialog-header"><div><p className="eyebrow">CADASTROS</p><h2 id="supplier-form-title">{supplier ? 'Editar fornecedor' : 'Novo fornecedor'}</h2></div><button type="button" className="icon-button" aria-label="Fechar formulário" onClick={onClose}>×</button></header>
      <form className="catalog-form" onSubmit={submit}>
        <div className="business-form-grid">
          <label className="form-field business-wide"><span>Nome ou razão social <b>*</b></span><input required maxLength={160} autoFocus value={values.name} onChange={(event) => update('name', event.target.value)} /></label>
          <label className="form-field"><span>Tipo <b>*</b></span><select value={values.type} onChange={(event) => update('type', event.target.value as SupplierType)}><option value="individual">Pessoa física</option><option value="business">Pessoa jurídica</option></select></label>
          <label className="form-field"><span>{values.type === 'individual' ? 'CPF' : 'CNPJ'}</span><input inputMode="numeric" maxLength={18} placeholder={values.type === 'individual' ? 'Somente números ou formatado' : 'Somente números ou formatado'} value={values.document} onChange={(event) => update('document', event.target.value)} /></label>
          <label className="form-field"><span>Telefone</span><input type="tel" maxLength={30} value={values.phone} onChange={(event) => update('phone', event.target.value)} /></label>
          <label className="form-field"><span>WhatsApp</span><input type="tel" maxLength={30} value={values.whatsapp} onChange={(event) => update('whatsapp', event.target.value)} /></label>
          <label className="form-field"><span>E-mail</span><input type="email" maxLength={160} value={values.email} onChange={(event) => update('email', event.target.value)} /></label>
          <label className="form-field"><span>CEP</span><input inputMode="numeric" maxLength={12} value={values.postalCode} onChange={(event) => update('postalCode', event.target.value)} /></label>
          <label className="form-field"><span>Endereço</span><input maxLength={160} value={values.address} onChange={(event) => update('address', event.target.value)} /></label>
          <label className="form-field"><span>Número</span><input maxLength={30} value={values.number} onChange={(event) => update('number', event.target.value)} /></label>
          <label className="form-field"><span>Bairro</span><input maxLength={100} value={values.neighborhood} onChange={(event) => update('neighborhood', event.target.value)} /></label>
          <label className="form-field"><span>Cidade</span><input maxLength={100} value={values.city} onChange={(event) => update('city', event.target.value)} /></label>
          <label className="form-field"><span>Estado (UF)</span><input maxLength={2} autoCapitalize="characters" value={values.state} onChange={(event) => update('state', event.target.value.toUpperCase())} /></label>
          <label className="form-field"><span>Situação</span><select value={values.status} onChange={(event) => update('status', event.target.value as SupplierStatus)}><option value="active">Ativo</option><option value="inactive">Inativo</option></select></label>
          <label className="form-field business-wide"><span>Observações</span><textarea rows={3} maxLength={800} value={values.notes} onChange={(event) => update('notes', event.target.value)} /></label>
        </div>
        {error && <p className="catalog-form-error" role="alert">{error}</p>}
        <footer className="catalog-dialog-actions"><button type="button" className="button button-secondary" onClick={onClose}>Cancelar</button><button type="submit" className="button">Salvar fornecedor</button></footer>
      </form>
    </section>
  </div>
}
