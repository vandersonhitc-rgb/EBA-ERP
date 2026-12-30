import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  addSalePresentation,
  calculateControlUnitCost,
  calculatePresentationCost,
  removeSalePresentation,
  validateCatalogDraft,
} from '../../features/catalog/catalogFormModel'
import type {
  CatalogItem,
  CatalogItemDraft,
  CatalogItemType,
  PricingMode,
  SalePresentation,
} from '../../features/catalog/types'

type CatalogItemFormProps = {
  item: CatalogItem | null
  onSave: (draft: CatalogItemDraft) => string | null
  onClose: () => void
}

type FormValues = CatalogItemDraft

const emptyForm: FormValues = {
  name: '',
  code: '',
  category: '',
  unit: '',
  type: 'product',
  cost: '',
  pricingMode: 'manual',
  marginPercent: '30',
  salePrice: '',
  purchasePackage: null,
  presentations: [],
}

function asMoney(value: string | null) {
  const amount = Number(value)
  if (value === null || value.trim() === '' || !Number.isFinite(amount)) return '—'

  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(amount)
}

function CatalogItemForm({ item, onSave, onClose }: CatalogItemFormProps) {
  const modalRef = useRef<HTMLElement>(null)
  const [values, setValues] = useState<FormValues>(item ? {
    ...item,
    purchasePackage: item.purchasePackage ?? null,
    presentations: item.presentations ?? [],
  } : emptyForm)
  const [formError, setFormError] = useState('')

  useEffect(() => {
    const modal = modalRef.current
    if (!modal) return

    const previousFocus = document.activeElement
    const focusableElements = modal.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), select:not([disabled])',
    )
    modal.querySelector<HTMLElement>('[autofocus]')?.focus()

    function handleKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
        return
      }
      if (event.key !== 'Tab' || focusableElements.length === 0) return

      const first = focusableElements[0]
      const last = focusableElements[focusableElements.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus()
    }
  }, [onClose])

  const purchasePackage = values.purchasePackage
  const controlUnitCost = purchasePackage
    ? calculateControlUnitCost(purchasePackage)
    : Number.isFinite(Number(values.cost)) && values.cost.trim() !== ''
      ? Number(values.cost).toFixed(2)
      : null

  function update<K extends keyof FormValues>(key: K, value: FormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }))
    setFormError('')
  }

  function handleTypeChange(type: CatalogItemType) {
    setValues((current) => ({
      ...current,
      type,
      purchasePackage: type === 'service' ? null : current.purchasePackage,
      presentations: type === 'service' ? [] : current.presentations,
    }))
    setFormError('')
  }

  function handlePricingModeChange(pricingMode: PricingMode) {
    update('pricingMode', pricingMode)
  }

  function handlePurchasePackageToggle(enabled: boolean) {
    update('purchasePackage', enabled
      ? { purchaseUnit: '', contentQuantity: '', packageCost: '' }
      : null)
  }

  function updatePurchasePackage(key: 'purchaseUnit' | 'contentQuantity' | 'packageCost', value: string) {
    if (!values.purchasePackage) return
    update('purchasePackage', { ...values.purchasePackage, [key]: value })
  }

  function addPresentation() {
    const presentation: SalePresentation = {
      id: crypto.randomUUID(),
      description: '',
      controlQuantity: '',
      salePrice: '',
    }
    update('presentations', addSalePresentation(values.presentations, presentation))
  }

  function updatePresentation(id: string, key: keyof Omit<SalePresentation, 'id'>, value: string) {
    update('presentations', values.presentations.map((presentation) =>
      presentation.id === id ? { ...presentation, [key]: value } : presentation,
    ))
  }

  function removePresentation(id: string) {
    update('presentations', removeSalePresentation(values.presentations, id))
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const validation = validateCatalogDraft(values)
    if (!validation.draft) {
      setFormError(validation.error ?? 'Revise os campos obrigatórios.')
      return
    }

    const saveError = onSave(validation.draft)
    if (saveError) setFormError(saveError)
  }

  return (
    <div
      className="catalog-modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        className="catalog-dialog-content"
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="catalog-dialog-title"
      >
        <div className="catalog-dialog-header">
          <div>
            <p className="eyebrow">CATÁLOGO</p>
            <h2 id="catalog-dialog-title">{item ? 'Editar cadastro' : 'Novo cadastro'}</h2>
          </div>
          <button className="icon-button" type="button" aria-label="Fechar formulário" onClick={onClose}>×</button>
        </div>

        <form className="catalog-form" onSubmit={handleSubmit}>
          <div className="catalog-form-grid">
            <label className="form-field form-field-wide">
              <span>Nome <span aria-hidden="true">*</span></span>
              <input autoFocus required maxLength={160} value={values.name} onChange={(event) => update('name', event.target.value)} />
            </label>

            <label className="form-field">
              <span>Código / SKU</span>
              <input maxLength={64} value={values.code} onChange={(event) => update('code', event.target.value)} />
            </label>

            <label className="form-field">
              <span>Tipo <span aria-hidden="true">*</span></span>
              <select value={values.type} onChange={(event) => handleTypeChange(event.target.value as CatalogItemType)}>
                <option value="product">Produto</option>
                <option value="service">Serviço</option>
              </select>
            </label>

            <label className="form-field">
              <span>Categoria <span aria-hidden="true">*</span></span>
              <input required maxLength={100} value={values.category} onChange={(event) => update('category', event.target.value)} />
            </label>

            <label className="form-field">
              <span>{values.type === 'service' ? 'Unidade de cobrança' : 'Unidade de controle'} <span aria-hidden="true">*</span></span>
              <input required maxLength={30} placeholder="Ex.: L, kg, unidade, hora" value={values.unit} onChange={(event) => update('unit', event.target.value)} />
            </label>

            {values.type === 'product' && (
              <div className="form-field form-field-wide catalog-feature-section">
                <label className="catalog-checkbox-field">
                  <input
                    type="checkbox"
                    checked={purchasePackage !== null}
                    onChange={(event) => handlePurchasePackageToggle(event.target.checked)}
                  />
                  <span>Este produto é comprado em embalagem com conversão de unidade</span>
                </label>

                {purchasePackage && (
                  <div className="catalog-form-grid catalog-nested-grid">
                    <label className="form-field">
                      <span>Unidade de compra <span aria-hidden="true">*</span></span>
                      <input required maxLength={30} placeholder="Ex.: caixa" value={purchasePackage.purchaseUnit} onChange={(event) => updatePurchasePackage('purchaseUnit', event.target.value)} />
                    </label>
                    <label className="form-field">
                      <span>Conteúdo por embalagem ({values.unit || 'unidade'}) <span aria-hidden="true">*</span></span>
                      <input required type="number" min="0.000001" step="any" inputMode="decimal" value={purchasePackage.contentQuantity} onChange={(event) => updatePurchasePackage('contentQuantity', event.target.value)} />
                    </label>
                    <label className="form-field">
                      <span>Custo total da embalagem (R$) <span aria-hidden="true">*</span></span>
                      <input required type="number" min="0.01" step="0.01" inputMode="decimal" value={purchasePackage.packageCost} onChange={(event) => updatePurchasePackage('packageCost', event.target.value)} />
                    </label>
                    <div className="catalog-calculated-cost" aria-live="polite">
                      <span>Custo calculado por {values.unit || 'unidade de controle'}</span>
                      <strong>{asMoney(controlUnitCost)}{controlUnitCost && ` / ${values.unit}`}</strong>
                    </div>
                  </div>
                )}
              </div>
            )}

            {(!purchasePackage || values.type === 'service') && (
              <label className="form-field">
                <span>{values.type === 'service' ? 'Custo estimado (R$)' : `Custo por ${values.unit || 'unidade'} (R$)`} <span aria-hidden="true">*</span></span>
                <input required type="number" min="0" step="0.01" inputMode="decimal" value={values.cost} onChange={(event) => update('cost', event.target.value)} />
              </label>
            )}

            {values.type === 'product' && values.presentations.length > 0 ? (
              <div className="form-field form-field-wide catalog-feature-section">
                <span>Unidades de venda</span>
                <p className="catalog-field-hint">Cada apresentação tem preço próprio. Informe a quantidade consumida usando a unidade de controle ({values.unit || 'unidade'}).</p>
                <div className="catalog-presentation-list">
                  {values.presentations.map((presentation, index) => {
                    const presentationCost = controlUnitCost
                      ? calculatePresentationCost(controlUnitCost, presentation.controlQuantity)
                      : null
                    return (
                      <fieldset className="catalog-presentation-card" key={presentation.id}>
                        <legend>Apresentação {index + 1}</legend>
                        <label className="form-field">
                          <span>Descrição <span aria-hidden="true">*</span></span>
                          <input required maxLength={80} placeholder="Ex.: Copo 150 ml" value={presentation.description} onChange={(event) => updatePresentation(presentation.id, 'description', event.target.value)} />
                        </label>
                        <label className="form-field">
                          <span>Quantidade consumida ({values.unit || 'unidade'}) <span aria-hidden="true">*</span></span>
                          <input required type="number" min="0.000001" step="any" inputMode="decimal" placeholder={values.unit.toUpperCase() === 'L' ? 'Ex.: 0,15 para 150 ml' : undefined} value={presentation.controlQuantity} onChange={(event) => updatePresentation(presentation.id, 'controlQuantity', event.target.value)} />
                        </label>
                        <label className="form-field">
                          <span>Preço de venda (R$) <span aria-hidden="true">*</span></span>
                          <input required type="number" min="0.01" step="0.01" inputMode="decimal" value={presentation.salePrice} onChange={(event) => updatePresentation(presentation.id, 'salePrice', event.target.value)} />
                        </label>
                        <div className="catalog-presentation-cost">
                          Custo proporcional: <strong>{asMoney(presentationCost)}</strong>
                        </div>
                        <button className="text-button text-button-danger" type="button" onClick={() => removePresentation(presentation.id)}>Remover apresentação</button>
                      </fieldset>
                    )
                  })}
                </div>
                <button className="button button-secondary" type="button" onClick={addPresentation}>+ Adicionar apresentação</button>
              </div>
            ) : values.type === 'product' ? (
              <div className="form-field form-field-wide catalog-feature-section">
                <span>Unidades de venda</span>
                <p className="catalog-field-hint">Opcional. Cadastre apresentações comerciais para calcular o custo proporcional e definir um preço por apresentação.</p>
                <button className="button button-secondary" type="button" onClick={addPresentation}>+ Adicionar apresentação</button>
              </div>
            ) : null}

            {!(values.type === 'product' && values.presentations.length > 0) && (
              <>
                <label className="form-field">
                  <span>Política de preço <span aria-hidden="true">*</span></span>
                  <select value={values.pricingMode} onChange={(event) => handlePricingModeChange(event.target.value as PricingMode)}>
                    <option value="manual">Preço manual</option>
                    <option value="margin">Calcular por margem</option>
                  </select>
                </label>

                {values.pricingMode === 'manual' ? (
                  <label className="form-field">
                    <span>Preço de venda (R$) <span aria-hidden="true">*</span></span>
                    <input required type="number" min="0" step="0.01" inputMode="decimal" value={values.salePrice} onChange={(event) => update('salePrice', event.target.value)} />
                  </label>
                ) : (
                  <label className="form-field">
                    <span>Margem desejada (%) <span aria-hidden="true">*</span></span>
                    <input required type="number" min="0" max="99.99" step="0.01" inputMode="decimal" value={values.marginPercent} onChange={(event) => update('marginPercent', event.target.value)} />
                    <small>Preço calculado = custo ÷ (1 − margem / 100)</small>
                  </label>
                )}
              </>
            )}
          </div>

          {formError && <p className="catalog-form-error" role="alert">{formError}</p>}

          <div className="catalog-dialog-actions">
            <button className="button button-secondary" type="button" onClick={onClose}>Cancelar</button>
            <button className="button" type="submit">{item ? 'Salvar alterações' : 'Salvar cadastro'}</button>
          </div>
        </form>
      </section>
    </div>
  )
}

export default CatalogItemForm
