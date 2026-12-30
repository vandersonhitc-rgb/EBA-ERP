import { useMemo, useState } from 'react'
import { customerCompanyContext } from '../../features/customers/customerContext'
import { saveCustomer, searchCustomers, updateCustomerStatus, validateCustomerDraft } from '../../features/customers/customerModel'
import { CustomerStorageError, loadCustomerState, saveCustomerState } from '../../features/customers/customerStorage'
import type { Customer, CustomerDraft, CustomerState } from '../../features/customers/types'
import ClienteForm from './ClienteForm'

function readState() {
  try { return { state: loadCustomerState(), error: '' } }
  catch (cause) { return { state: { version: 1, customers: [] } as CustomerState, error: cause instanceof CustomerStorageError ? cause.message : 'Falha ao carregar clientes.' } }
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' }).format(new Date(value))
}

function Clientes() {
  const [initial] = useState(readState)
  const [state, setState] = useState(initial.state)
  const [loadError] = useState(initial.error)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | Customer['status']>('all')
  const [formCustomer, setFormCustomer] = useState<Customer | null | false>(false)
  const [viewCustomer, setViewCustomer] = useState<Customer | null>(null)

  const scopedCustomers = useMemo(() => state.customers.filter((customer) => customer.companyId === customerCompanyContext.companyId), [state.customers])
  const filtered = useMemo(() => searchCustomers(scopedCustomers, query, customerCompanyContext.companyId)
    .filter((customer) => statusFilter === 'all' || customer.status === statusFilter), [scopedCustomers, query, statusFilter])

  function handleSave(draft: CustomerDraft): string | null {
    const validation = validateCustomerDraft(draft, state.customers, formCustomer ? formCustomer.id : undefined)
    if (!validation.customer) return validation.error ?? 'Revise os dados do cliente.'
    const now = new Date().toISOString()
    const customer: Customer = {
      ...validation.customer,
      id: formCustomer ? formCustomer.id : crypto.randomUUID(),
      status: formCustomer ? formCustomer.status : 'active',
      createdAt: formCustomer ? formCustomer.createdAt : now,
      updatedAt: now,
    }
    try {
      const next = saveCustomer(state, customer)
      saveCustomerState(next)
      setState(next)
      setError('')
      return null
    } catch (cause) {
      return cause instanceof Error ? cause.message : 'Não foi possível salvar o cliente.'
    }
  }

  function changeStatus(customer: Customer) {
    const nextStatus = customer.status === 'active' ? 'inactive' : 'active'
    if (nextStatus === 'inactive' && !window.confirm(`Inativar o cliente ${customer.name}? O cadastro e o histórico de vendas serão preservados.`)) return
    try {
      const next = updateCustomerStatus(state, customer.id, nextStatus, new Date().toISOString())
      saveCustomerState(next)
      setState(next)
      setError('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível atualizar a situação do cliente.')
    }
  }

  return <section className="page-shell business-page customer-page" aria-labelledby="customers-title">
    <header className="page-heading business-page-heading"><div><p className="eyebrow">CADASTROS</p><h1 id="customers-title">Clientes</h1><p className="page-description">Cadastre e consulte clientes. O histórico de vendas mantém os dados existentes no momento da venda.</p></div><button className="button" type="button" disabled={Boolean(loadError)} onClick={() => { setError(''); setFormCustomer(null) }}>+ Novo cliente</button></header>
    <div className="business-local-notice" role="note"><span className="catalog-local-dot" aria-hidden="true" />Armazenamento local neste navegador · {customerCompanyContext.label}</div>
    {loadError && <p className="catalog-storage-error" role="alert">{loadError}</p>}
    {error && <p className="catalog-storage-error" role="alert">{error}</p>}
    <section className="catalog-panel" aria-label="Lista de clientes">
      <div className="catalog-toolbar business-toolbar">
        <label className="catalog-search"><span className="visually-hidden">Pesquisar clientes</span><span aria-hidden="true">⌕</span><input type="search" placeholder="Pesquisar nome, documento ou telefone" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        <label className="catalog-filter"><span>Situação</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as 'all' | Customer['status'])}><option value="all">Todos</option><option value="active">Ativos</option><option value="inactive">Inativos</option></select></label>
        <span className="catalog-count">{filtered.length} {filtered.length === 1 ? 'cliente' : 'clientes'}</span>
      </div>
      {filtered.length === 0 ? <div className="catalog-empty"><span className="empty-state-icon" aria-hidden="true">＋</span><h2>{scopedCustomers.length === 0 ? 'Nenhum cliente cadastrado' : 'Nenhum resultado encontrado'}</h2><p>{scopedCustomers.length === 0 ? 'Cadastre clientes reais para associá-los às vendas quando necessário.' : 'Ajuste a pesquisa ou o filtro de situação.'}</p></div> : <>
        <div className="business-table-wrap"><table className="business-table"><thead><tr><th>Cliente</th><th>CPF/CNPJ</th><th>Contato</th><th>Cadastro</th><th>Situação</th><th><span className="visually-hidden">Ações</span></th></tr></thead><tbody>{filtered.map((customer) => <tr key={customer.id}><td><strong>{customer.name}</strong><small>{customer.city}{customer.state ? ` · ${customer.state}` : ''}</small></td><td>{customer.document || '—'}</td><td>{customer.phone || customer.whatsapp || customer.email || '—'}</td><td>{formatDate(customer.createdAt)}</td><td><span className={`business-status ${customer.status === 'active' ? 'business-active' : 'business-inactive'}`}>{customer.status === 'active' ? 'Ativo' : 'Inativo'}</span></td><td><div className="catalog-row-actions"><button className="text-button" type="button" onClick={() => setViewCustomer(customer)}>Ver</button><button className="text-button" type="button" onClick={() => { setError(''); setFormCustomer(customer) }}>Editar</button><button className="text-button" type="button" onClick={() => changeStatus(customer)}>{customer.status === 'active' ? 'Inativar' : 'Ativar'}</button></div></td></tr>)}</tbody></table></div>
        <div className="business-mobile-list">{filtered.map((customer) => <article className="business-mobile-card" key={customer.id}><header><div><h2>{customer.name}</h2><small>{customer.type === 'individual' ? 'Pessoa física' : 'Pessoa jurídica'} · {customer.document || 'Sem documento'}</small></div><span className={`business-status ${customer.status === 'active' ? 'business-active' : 'business-inactive'}`}>{customer.status === 'active' ? 'Ativo' : 'Inativo'}</span></header><p>{customer.phone || customer.whatsapp || customer.email || 'Sem contato informado'}</p><div className="catalog-row-actions"><button className="text-button" type="button" onClick={() => setViewCustomer(customer)}>Ver</button><button className="text-button" type="button" onClick={() => { setError(''); setFormCustomer(customer) }}>Editar</button><button className="text-button" type="button" onClick={() => changeStatus(customer)}>{customer.status === 'active' ? 'Inativar' : 'Ativar'}</button></div></article>)}</div>
      </>}
    </section>
    {formCustomer !== false && <ClienteForm key={formCustomer ? formCustomer.id : 'new-customer'} companyId={customerCompanyContext.companyId} customer={formCustomer || null} onSave={handleSave} onClose={() => setFormCustomer(false)} />}
    {viewCustomer && <CustomerDetails customer={viewCustomer} onClose={() => setViewCustomer(null)} />}
  </section>
}

function CustomerDetails({ customer, onClose }: { customer: Customer; onClose: () => void }) {
  const address = [customer.address, customer.number, customer.neighborhood].filter(Boolean).join(', ')
  return <div className="catalog-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="catalog-dialog-content business-details" role="dialog" aria-modal="true" aria-labelledby="customer-details-title"><header className="catalog-dialog-header"><div><p className="eyebrow">CLIENTE</p><h2 id="customer-details-title">{customer.name}</h2></div><button className="icon-button" type="button" aria-label="Fechar detalhes" onClick={onClose}>×</button></header><dl className="business-details-grid">{[
    ['Tipo', customer.type === 'individual' ? 'Pessoa física' : 'Pessoa jurídica'], ['CPF/CNPJ', customer.document || '—'], ['Telefone', customer.phone || '—'], ['WhatsApp', customer.whatsapp || '—'], ['E-mail', customer.email || '—'], ['CEP', customer.postalCode || '—'], ['Endereço', address || '—'], ['Cidade / UF', [customer.city, customer.state].filter(Boolean).join(' / ') || '—'], ['Cadastro', formatDate(customer.createdAt)], ['Situação', customer.status === 'active' ? 'Ativo' : 'Inativo'], ['Observações', customer.notes || '—'],
  ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><footer className="catalog-dialog-actions"><button className="button" type="button" onClick={onClose}>Fechar</button></footer></section></div>
}

export default Clientes
