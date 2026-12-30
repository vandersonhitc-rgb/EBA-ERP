import { useCallback, useMemo, useReducer, useState } from 'react'
import { CatalogStorageError, loadCatalogItems, saveCatalogItems } from '../../features/catalog/catalogStorage'
import { catalogFormReducer, closedCatalogForm, calculateControlUnitCost, calculatePresentationCost, upsertCatalogItem } from '../../features/catalog/catalogFormModel'
import type { CatalogItem, CatalogItemDraft, CatalogItemType } from '../../features/catalog/types'
import CatalogItemForm from './CatalogItemForm'

type TypeFilter = 'all' | CatalogItemType
type CatalogState = { items: CatalogItem[]; error: string; loadFailed: boolean }

function readCatalogState(): CatalogState {
  try {
    return { items: loadCatalogItems(), error: '', loadFailed: false }
  } catch (error) {
    return {
      items: [],
      error: error instanceof CatalogStorageError ? error.message : 'Falha ao carregar os dados locais.',
      loadFailed: true,
    }
  }
}

function asMoney(value: string | null) {
  if (value === null || value.trim() === '') return '—'
  const amount = Number(value)
  if (!Number.isFinite(amount)) return '—'

  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(amount)
}

function formatQuantity(value: string) {
  const quantity = Number(value)
  if (!Number.isFinite(quantity)) return '—'
  return new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 6 }).format(quantity)
}

function ProductsServices() {
  const [catalogState, setCatalogState] = useState(readCatalogState)
  const { items, error: storageError } = catalogState
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all')
  const [formState, dispatchForm] = useReducer(catalogFormReducer, closedCatalogForm)
  const [viewItem, setViewItem] = useState<CatalogItem | null>(null)
  const closeCatalogForm = useCallback(() => dispatchForm({ type: 'close' }), [])

  const filteredItems = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase('pt-BR')

    return items.filter((item) => {
      const matchesSearch =
        normalizedSearch === '' ||
        item.name.toLocaleLowerCase('pt-BR').includes(normalizedSearch) ||
        item.code.toLocaleLowerCase('pt-BR').includes(normalizedSearch)
      const matchesType = typeFilter === 'all' || item.type === typeFilter
      return matchesSearch && matchesType
    })
  }, [items, search, typeFilter])

  function handleSave(draft: CatalogItemDraft): string | null {
    if (formState.mode === 'closed') return 'O formulário não está mais ativo.'
    if (catalogState.loadFailed) {
      return 'Não foi possível carregar os cadastros locais. Nenhuma alteração foi salva para proteger os dados existentes.'
    }
    const item: CatalogItem = {
      ...draft,
      id: formState.mode === 'create' ? crypto.randomUUID() : formState.item.id,
      updatedAt: new Date().toISOString(),
    }
    const nextItems = upsertCatalogItem(items, item, formState.mode)

    try {
      saveCatalogItems(nextItems)
      setCatalogState({ items: nextItems, error: '', loadFailed: false })
      dispatchForm({ type: 'close' })
      return null
    } catch (error) {
      const message = error instanceof CatalogStorageError ? error.message : 'Falha ao salvar o cadastro.'
      setCatalogState((current) => ({
        ...current,
        error: message,
      }))
      return message
    }
  }

  function handleDelete(item: CatalogItem) {
    const confirmed = window.confirm(`Deseja excluir "${item.name}" deste navegador?`)
    if (!confirmed) return

    const nextItems = items.filter((current) => current.id !== item.id)
    try {
      saveCatalogItems(nextItems)
      setCatalogState({ items: nextItems, error: '', loadFailed: false })
    } catch (error) {
      setCatalogState((current) => ({
        ...current,
        error: error instanceof CatalogStorageError ? error.message : 'Falha ao excluir o cadastro.',
      }))
    }
  }

  return (
    <section className="page-shell catalog-page" aria-labelledby="catalog-page-title">
      <div className="page-heading catalog-page-heading">
        <div>
          <p className="eyebrow">CADASTROS</p>
          <h1 id="catalog-page-title">Produtos e Serviços</h1>
          <p className="page-description">Gerencie os itens disponíveis para o seu negócio.</p>
        </div>
        <button className="button" type="button" onClick={() => dispatchForm({ type: 'open-create' })}>+ Novo cadastro</button>
      </div>

      <div className="catalog-local-notice" role="note">
        <span className="catalog-local-dot" aria-hidden="true" />
        Demonstração local: os cadastros ficam salvos somente neste navegador.
      </div>

      {storageError && <p className="catalog-storage-error" role="alert">{storageError}</p>}

      <section className="catalog-panel" aria-label="Lista de produtos e serviços">
        <div className="catalog-toolbar">
          <label className="catalog-search">
            <span className="visually-hidden">Pesquisar por nome ou código</span>
            <span aria-hidden="true">⌕</span>
            <input
              type="search"
              placeholder="Pesquisar por nome ou código"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>

          <label className="catalog-filter">
            <span>Tipo</span>
            <select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value as TypeFilter)}>
              <option value="all">Todos</option>
              <option value="product">Produtos</option>
              <option value="service">Serviços</option>
            </select>
          </label>
          <span className="catalog-count" aria-live="polite">{filteredItems.length} {filteredItems.length === 1 ? 'registro' : 'registros'}</span>
        </div>

        {filteredItems.length === 0 ? (
          <div className="catalog-empty">
            <span className="empty-state-icon" aria-hidden="true">＋</span>
            <h2>{items.length === 0 ? 'Seu catálogo está vazio' : 'Nenhum resultado encontrado'}</h2>
            <p>{items.length === 0 ? 'Cadastre seu primeiro produto ou serviço para começar.' : 'Tente outro nome, código ou filtro.'}</p>
            {items.length === 0 && <button className="button" type="button" onClick={() => dispatchForm({ type: 'open-create' })}>Cadastrar primeiro item</button>}
          </div>
        ) : (
          <>
            <div className="catalog-table-wrap">
              <table className="catalog-table">
                <thead>
                  <tr><th>Produto / serviço</th><th>Categoria</th><th>Unidade</th><th>Tipo</th><th>Custo</th><th>Preço de venda</th><th><span className="visually-hidden">Ações</span></th></tr>
                </thead>
                <tbody>
                  {filteredItems.map((item) => (
                    <tr key={item.id}>
                      <td className="catalog-item-name"><span>{item.name}</span><small>{item.code ? `Código: ${item.code}` : 'Sem código'}</small></td>
                      <td>{item.category}</td>
                      <td>{item.unit}</td>
                      <td><span className={`catalog-type-badge catalog-type-${item.type}`}>{item.type === 'product' ? 'Produto' : 'Serviço'}</span></td>
                      <td>{item.purchasePackage ? <><span>{asMoney(item.cost)} / {item.unit}</span><small>{item.purchasePackage.purchaseUnit}: {item.purchasePackage.contentQuantity} {item.unit}</small></> : asMoney(item.cost)}</td>
                      <td className="catalog-price">{item.presentations.length > 0 ? <><span>A partir de {asMoney(String(Math.min(...item.presentations.map((p) => Number(p.salePrice)))))}</span><small>{item.presentations.length} apresentações</small></> : asMoney(item.salePrice)}</td>
                      <td><RowActions item={item} onView={() => setViewItem(item)} onEdit={() => dispatchForm({ type: 'open-edit', item })} onDelete={() => handleDelete(item)} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="catalog-mobile-list">
              {filteredItems.map((item) => (
                <article className="catalog-mobile-card" key={item.id}>
                  <div className="catalog-mobile-card-heading">
                    <div><span className={`catalog-type-badge catalog-type-${item.type}`}>{item.type === 'product' ? 'Produto' : 'Serviço'}</span><h2>{item.name}</h2></div>
                    <RowActions item={item} onView={() => setViewItem(item)} onEdit={() => dispatchForm({ type: 'open-edit', item })} onDelete={() => handleDelete(item)} />
                  </div>
                  <dl>
                    <div><dt>Código</dt><dd>{item.code || '—'}</dd></div>
                    <div><dt>Categoria</dt><dd>{item.category}</dd></div>
                    <div><dt>Unidade</dt><dd>{item.unit}</dd></div>
                    <div><dt>Custo</dt><dd>{asMoney(item.cost)}</dd></div>
                    <div><dt>Preço de venda</dt><dd className="catalog-price">{item.presentations.length > 0 ? `A partir de ${asMoney(String(Math.min(...item.presentations.map((presentation) => Number(presentation.salePrice)))))}` : asMoney(item.salePrice)}</dd></div>
                    {item.purchasePackage && <div><dt>Compra / conteúdo</dt><dd>{item.purchasePackage.purchaseUnit} · {item.purchasePackage.contentQuantity} {item.unit}</dd></div>}
                    {item.presentations.length > 0 && <div><dt>Apresentações</dt><dd>{item.presentations.length} cadastradas</dd></div>}
                  </dl>
                </article>
              ))}
            </div>
          </>
        )}
      </section>

      {formState.mode !== 'closed' && (
        <CatalogItemForm
          key={formState.mode === 'create' ? 'new' : formState.item.id}
          item={formState.mode === 'edit' ? formState.item : null}
          onSave={handleSave}
          onClose={closeCatalogForm}
        />
      )}
      {viewItem && <CatalogItemDetails item={viewItem} onClose={() => setViewItem(null)} />}
    </section>
  )
}

type RowActionsProps = {
  item: CatalogItem
  onView: () => void
  onEdit: () => void
  onDelete: () => void
}

function RowActions({ item, onView, onEdit, onDelete }: RowActionsProps) {
  return (
    <div className="catalog-row-actions">
      <button type="button" className="text-button" onClick={onView} aria-label={`Visualizar ${item.name}`}>Ver</button>
      <button type="button" className="text-button" onClick={onEdit} aria-label={`Editar ${item.name}`}>Editar</button>
      <button type="button" className="text-button text-button-danger" onClick={onDelete} aria-label={`Excluir ${item.name}`}>Excluir</button>
    </div>
  )
}

function CatalogItemDetails({ item, onClose }: { item: CatalogItem; onClose: () => void }) {
  const controlCost = item.purchasePackage ? calculateControlUnitCost(item.purchasePackage) : item.cost
  return (
    <div className="catalog-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="catalog-dialog-content catalog-details" role="dialog" aria-modal="true" aria-labelledby="catalog-details-title">
        <div className="catalog-dialog-header">
          <div><p className="eyebrow">DETALHES DO CADASTRO</p><h2 id="catalog-details-title">{item.name}</h2></div>
          <button className="icon-button" type="button" aria-label="Fechar detalhes" onClick={onClose}>×</button>
        </div>
        <div className="catalog-details-body">
          <dl className="catalog-details-grid catalog-details-overview">
            <div><dt>Código</dt><dd>{item.code || '—'}</dd></div>
            <div><dt>Categoria</dt><dd>{item.category}</dd></div>
            <div><dt>Tipo</dt><dd>{item.type === 'product' ? 'Produto' : 'Serviço'}</dd></div>
            <div><dt>Unidade de controle/cobrança</dt><dd>{item.unit}</dd></div>
          </dl>
          {item.purchasePackage && <section className="catalog-package-details" aria-labelledby="catalog-package-title">
            <h3 id="catalog-package-title">Embalagem e custo de controle</h3>
            <dl className="catalog-details-grid catalog-package-grid">
              <div><dt>Unidade de compra</dt><dd>{item.purchasePackage.purchaseUnit}</dd></div>
              <div><dt>Conteúdo por embalagem</dt><dd>{formatQuantity(item.purchasePackage.contentQuantity)} {item.unit}</dd></div>
              <div><dt>Custo da embalagem</dt><dd>{asMoney(item.purchasePackage.packageCost)}</dd></div>
              <div><dt>Custo por {item.unit}</dt><dd>{asMoney(controlCost)}</dd></div>
            </dl>
          </section>}
          {!item.purchasePackage && <dl className="catalog-details-grid"><div><dt>Custo</dt><dd>{asMoney(item.cost)}</dd></div></dl>}
          {item.presentations.length > 0 ? <section className="catalog-details-presentations" aria-labelledby="catalog-presentations-title">
            <h3 id="catalog-presentations-title">Apresentações de venda</h3>
            <ul>{item.presentations.map((presentation) => <li key={presentation.id}>
              <span className="catalog-presentation-description"><small>Apresentação</small><strong>{presentation.description}</strong></span>
              <span><small>Consumo</small><strong>{formatQuantity(presentation.controlQuantity)} {item.unit}</strong></span>
              <span><small>Custo proporcional</small><strong>{asMoney(controlCost ? calculatePresentationCost(controlCost, presentation.controlQuantity) : null)}</strong></span>
              <span><small>Preço de venda</small><strong className="catalog-price">{asMoney(presentation.salePrice)}</strong></span>
            </li>)}</ul>
          </section> : <dl className="catalog-details-grid"><div><dt>Preço de venda</dt><dd className="catalog-price">{asMoney(item.salePrice)}</dd></div></dl>}
        </div>
        <div className="catalog-dialog-actions"><button className="button" type="button" onClick={onClose}>Fechar</button></div>
      </section>
    </div>
  )
}

export default ProductsServices
