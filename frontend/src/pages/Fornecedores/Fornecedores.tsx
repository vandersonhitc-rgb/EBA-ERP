import { useMemo, useState } from 'react'
import { deleteSupplier, saveSupplier, validateSupplierDraft } from '../../features/purchases/purchaseModel'
import { loadPurchaseState, PurchaseStorageError, savePurchaseState } from '../../features/purchases/purchaseStorage'
import type { PurchaseState, Supplier } from '../../features/purchases/types'
import FornecedorForm, { type SupplierDraft } from './FornecedorForm'

function readState() {
  try { return { value: loadPurchaseState(), error: '' } }
  catch (error) { return { value: { version: 1, suppliers: [], purchases: [] } as PurchaseState, error: error instanceof PurchaseStorageError ? error.message : 'Falha ao carregar fornecedores.' } }
}

function Fornecedores() {
  const [initial] = useState(readState)
  const [state, setState] = useState(initial.value)
  const [loadError] = useState(initial.error)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | Supplier['status']>('all')
  const [formSupplier, setFormSupplier] = useState<Supplier | null | false>(false)
  const [viewSupplier, setViewSupplier] = useState<Supplier | null>(null)

  const filtered = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase('pt-BR')
    return state.suppliers.filter((supplier) =>
      (statusFilter === 'all' || supplier.status === statusFilter) &&
      (!normalized || supplier.name.toLocaleLowerCase('pt-BR').includes(normalized) || supplier.document.includes(normalized.replace(/\D/g, '')) || supplier.email.toLocaleLowerCase('pt-BR').includes(normalized)),
    )
  }, [state.suppliers, query, statusFilter])

  function handleSave(draft: SupplierDraft) {
    const existing = formSupplier ? state.suppliers.filter((item) => item.id !== formSupplier.id) : state.suppliers
    const validation = validateSupplierDraft(draft, existing)
    if (!validation.supplier) return validation.error ?? 'Revise os campos do fornecedor.'
    const now = new Date().toISOString()
    const supplier: Supplier = {
      ...validation.supplier,
      id: formSupplier ? formSupplier.id : crypto.randomUUID(),
      createdAt: formSupplier ? formSupplier.createdAt : now,
      updatedAt: now,
    }
    try {
      const next = saveSupplier(state, supplier)
      savePurchaseState(next)
      setState(next)
      setError('')
      setFormSupplier(false)
      return null
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Não foi possível salvar o fornecedor.'
      setError(message)
      return message
    }
  }

  function handleDelete(supplier: Supplier) {
    const linked = state.purchases.some((purchase) => purchase.supplierId === supplier.id)
    if (linked) {
      setError('Este fornecedor possui compras vinculadas. Use Editar para inativar e preservar o histórico.')
      return
    }
    if (!window.confirm(`Excluir o fornecedor "${supplier.name}"?`)) return
    try {
      const next = deleteSupplier(state, supplier.id)
      savePurchaseState(next)
      setState(next)
      setError('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível excluir o fornecedor.')
    }
  }

  function setSupplierStatus(supplier: Supplier, status: Supplier['status']) {
    const updated = { ...supplier, status, updatedAt: new Date().toISOString() }
    try {
      const next = saveSupplier(state, updated)
      savePurchaseState(next)
      setState(next)
      setError('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível atualizar a situação.')
    }
  }

  return <section className="page-shell business-page" aria-labelledby="suppliers-title">
    <header className="page-heading business-page-heading"><div><p className="eyebrow">CADASTROS</p><h1 id="suppliers-title">Fornecedores</h1><p className="page-description">Mantenha os dados dos fornecedores vinculados às compras.</p></div><button className="button" type="button" disabled={Boolean(loadError)} onClick={() => setFormSupplier(null)}>+ Novo fornecedor</button></header>
    <div className="business-local-notice" role="note"><span className="catalog-local-dot" aria-hidden="true" />Os dados ficam salvos localmente neste navegador.</div>
    {loadError && <p className="catalog-storage-error" role="alert">{loadError}</p>}
    {error && <p className="catalog-storage-error" role="alert">{error}</p>}
    <section className="catalog-panel" aria-label="Lista de fornecedores">
      <div className="catalog-toolbar business-toolbar">
        <label className="catalog-search"><span className="visually-hidden">Pesquisar fornecedores</span><span aria-hidden="true">⌕</span><input type="search" placeholder="Pesquisar nome, CPF/CNPJ ou e-mail" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        <label className="catalog-filter"><span>Situação</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as 'all' | Supplier['status'])}><option value="all">Todas</option><option value="active">Ativos</option><option value="inactive">Inativos</option></select></label>
        <span className="catalog-count">{filtered.length} {filtered.length === 1 ? 'fornecedor' : 'fornecedores'}</span>
      </div>
      {filtered.length === 0 ? <div className="catalog-empty"><span className="empty-state-icon" aria-hidden="true">＋</span><h2>{state.suppliers.length === 0 ? 'Nenhum fornecedor cadastrado' : 'Nenhum resultado encontrado'}</h2><p>{state.suppliers.length === 0 ? 'Cadastre os fornecedores reais utilizados pelo negócio.' : 'Ajuste a pesquisa ou o filtro de situação.'}</p></div> : <>
        <div className="business-table-wrap"><table className="business-table"><thead><tr><th>Fornecedor</th><th>Tipo</th><th>CPF/CNPJ</th><th>Contato</th><th>Situação</th><th><span className="visually-hidden">Ações</span></th></tr></thead><tbody>{filtered.map((supplier) => {
          const hasPurchases = state.purchases.some((purchase) => purchase.supplierId === supplier.id)
          return <tr key={supplier.id}><td><strong>{supplier.name}</strong><small>{supplier.city}{supplier.state ? ` · ${supplier.state}` : ''}</small></td><td>{supplier.type === 'individual' ? 'Pessoa física' : 'Pessoa jurídica'}</td><td>{supplier.document || '—'}</td><td>{supplier.phone || supplier.whatsapp || supplier.email || '—'}</td><td><span className={`business-status ${supplier.status === 'active' ? 'business-active' : 'business-inactive'}`}>{supplier.status === 'active' ? 'Ativo' : 'Inativo'}</span></td><td><div className="catalog-row-actions"><button className="text-button" type="button" onClick={() => setViewSupplier(supplier)}>Ver</button><button className="text-button" type="button" onClick={() => setFormSupplier(supplier)}>Editar</button>{hasPurchases ? <button className="text-button" type="button" onClick={() => setSupplierStatus(supplier, supplier.status === 'active' ? 'inactive' : 'active')}>{supplier.status === 'active' ? 'Inativar' : 'Ativar'}</button> : <button className="text-button text-button-danger" type="button" onClick={() => handleDelete(supplier)}>Excluir</button>}</div></td></tr>
        })}</tbody></table></div>
        <div className="business-mobile-list">{filtered.map((supplier) => <article className="business-mobile-card" key={supplier.id}><header><div><h2>{supplier.name}</h2><small>{supplier.type === 'individual' ? 'Pessoa física' : 'Pessoa jurídica'} · {supplier.document || 'Sem documento'}</small></div><span className={`business-status ${supplier.status === 'active' ? 'business-active' : 'business-inactive'}`}>{supplier.status === 'active' ? 'Ativo' : 'Inativo'}</span></header><p>{supplier.phone || supplier.whatsapp || supplier.email || 'Sem contato informado'}</p><div className="catalog-row-actions"><button className="text-button" type="button" onClick={() => setViewSupplier(supplier)}>Ver</button><button className="text-button" type="button" onClick={() => setFormSupplier(supplier)}>Editar</button></div></article>)}</div>
      </>}
    </section>
    {formSupplier !== false && <FornecedorForm key={formSupplier ? formSupplier.id : 'new-supplier'} supplier={formSupplier || null} onSave={handleSave} onClose={() => setFormSupplier(false)} />}
    {viewSupplier && <SupplierDetails supplier={viewSupplier} onClose={() => setViewSupplier(null)} />}
  </section>
}

function SupplierDetails({ supplier, onClose }: { supplier: Supplier; onClose: () => void }) {
  return <div className="catalog-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="catalog-dialog-content business-details" role="dialog" aria-modal="true" aria-labelledby="supplier-details-title"><header className="catalog-dialog-header"><div><p className="eyebrow">FORNECEDOR</p><h2 id="supplier-details-title">{supplier.name}</h2></div><button className="icon-button" type="button" aria-label="Fechar detalhes" onClick={onClose}>×</button></header><dl className="business-details-grid">{[
    ['Tipo', supplier.type === 'individual' ? 'Pessoa física' : 'Pessoa jurídica'], ['CPF/CNPJ', supplier.document || '—'], ['Telefone', supplier.phone || '—'], ['WhatsApp', supplier.whatsapp || '—'], ['E-mail', supplier.email || '—'], ['CEP', supplier.postalCode || '—'], ['Endereço', [supplier.address, supplier.number, supplier.neighborhood].filter(Boolean).join(', ') || '—'], ['Cidade / UF', [supplier.city, supplier.state].filter(Boolean).join(' / ') || '—'], ['Situação', supplier.status === 'active' ? 'Ativo' : 'Inativo'], ['Observações', supplier.notes || '—'],
  ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><footer className="catalog-dialog-actions"><button className="button" type="button" onClick={onClose}>Fechar</button></footer></section></div>
}

export default Fornecedores
