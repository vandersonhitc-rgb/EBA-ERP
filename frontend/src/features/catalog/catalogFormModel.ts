import type { CatalogItem, CatalogItemDraft, PurchasePackage, SalePresentation } from './types'

export type CatalogFormState =
  | { mode: 'closed' }
  | { mode: 'create' }
  | { mode: 'edit'; item: CatalogItem }

export type CatalogFormAction =
  | { type: 'open-create' }
  | { type: 'open-edit'; item: CatalogItem }
  | { type: 'close' }

export const closedCatalogForm: CatalogFormState = { mode: 'closed' }

export function catalogFormReducer(
  _state: CatalogFormState,
  action: CatalogFormAction,
): CatalogFormState {
  switch (action.type) {
    case 'open-create':
      return { mode: 'create' }
    case 'open-edit':
      return { mode: 'edit', item: action.item }
    case 'close':
      return closedCatalogForm
  }
}

export function calculatePriceFromMargin(cost: string, marginPercent: string): string | null {
  const costValue = Number(cost)
  const marginValue = Number(marginPercent)
  if (
    cost.trim() === '' ||
    marginPercent.trim() === '' ||
    !Number.isFinite(costValue) ||
    !Number.isFinite(marginValue) ||
    costValue < 0 ||
    marginValue < 0 ||
    marginValue >= 100
  ) {
    return null
  }

  // A demonstração usa duas casas para BRL; a regra final de arredondamento é configurável depois.
  return (costValue / (1 - marginValue / 100)).toFixed(2)
}

export function calculateControlUnitCost(purchasePackage: PurchasePackage): string | null {
  const quantity = Number(purchasePackage.contentQuantity)
  const packageCost = Number(purchasePackage.packageCost)
  if (
    !purchasePackage.purchaseUnit.trim() ||
    !Number.isFinite(quantity) ||
    !Number.isFinite(packageCost) ||
    quantity <= 0 ||
    packageCost <= 0
  ) {
    return null
  }

  return (packageCost / quantity).toFixed(6)
}

export function calculatePresentationCost(unitCost: string, controlQuantity: string): string | null {
  const cost = Number(unitCost)
  const quantity = Number(controlQuantity)
  if (
    unitCost.trim() === '' ||
    controlQuantity.trim() === '' ||
    !Number.isFinite(cost) ||
    !Number.isFinite(quantity) ||
    cost < 0 ||
    quantity <= 0
  ) {
    return null
  }

  return (cost * quantity).toFixed(6)
}

export function addSalePresentation(presentations: SalePresentation[], presentation: SalePresentation): SalePresentation[] {
  return [...presentations, presentation]
}

export function removeSalePresentation(presentations: SalePresentation[], id: string): SalePresentation[] {
  return presentations.filter((presentation) => presentation.id !== id)
}

export function upsertCatalogItem(
  items: CatalogItem[],
  item: CatalogItem,
  mode: 'create' | 'edit',
): CatalogItem[] {
  return mode === 'create'
    ? [item, ...items]
    : items.map((current) => current.id === item.id ? item : current)
}

export function validateCatalogDraft(values: CatalogItemDraft): { draft?: CatalogItemDraft; error?: string } {
  const name = values.name.trim()
  const category = values.category.trim()
  const unit = values.unit.trim()
  if (!name || !category || !unit) {
    return { error: 'Preencha nome, categoria e unidade.' }
  }

  if (values.type === 'service' && (values.purchasePackage || values.presentations.length > 0)) {
    return { error: 'Serviços não podem ter embalagem de compra nem apresentações de produto.' }
  }

  let costValue = values.cost
  if (values.purchasePackage) {
    const calculatedCost = calculateControlUnitCost(values.purchasePackage)
    if (calculatedCost === null) {
      return { error: 'Informe unidade de compra, conteúdo e custo de embalagem positivos.' }
    }
    costValue = calculatedCost
  }

  const cost = Number(costValue)
  if (costValue.trim() === '' || !Number.isFinite(cost) || cost < 0) {
    return { error: 'Informe um custo válido, igual ou maior que zero.' }
  }

  const presentations = values.presentations.map((presentation: SalePresentation) => {
    const description = presentation.description.trim()
    const presentationCost = calculatePresentationCost(cost.toString(), presentation.controlQuantity)
    const quantity = Number(presentation.controlQuantity)
    const price = Number(presentation.salePrice)
    if (!description || presentationCost === null || !Number.isFinite(price) || price <= 0) {
      return null
    }
    if (quantity <= 0) return null
    return { ...presentation, description, controlQuantity: quantity.toString(), salePrice: price.toFixed(2) }
  })

  if (presentations.some((presentation) => presentation === null)) {
    return { error: 'Cada apresentação precisa de descrição, quantidade consumida positiva e preço de venda positivo.' }
  }

  let salePrice = values.salePrice
  if (values.type === 'product' && presentations.length > 0) {
    salePrice = presentations.reduce((lowest, presentation) =>
      Number(presentation!.salePrice) < Number(lowest) ? presentation!.salePrice : lowest,
    presentations[0]!.salePrice)
  } else if (values.pricingMode === 'margin') {
    const calculated = calculatePriceFromMargin(cost.toFixed(2), values.marginPercent)
    if (calculated === null) {
      return { error: 'A margem deve ser maior ou igual a 0% e menor que 100%.' }
    }
    salePrice = calculated
  }

  const salePriceValue = Number(salePrice)
  if (
    (values.type === 'service' || presentations.length === 0) &&
    (salePrice.trim() === '' || !Number.isFinite(salePriceValue) || salePriceValue < 0)
  ) {
    return { error: 'Informe um preço de venda válido, igual ou maior que zero.' }
  }

  return {
    draft: {
      ...values,
      name,
      code: values.code.trim(),
      category,
      unit,
      purchasePackage: values.purchasePackage,
      presentations: presentations as SalePresentation[],
      cost: values.purchasePackage ? cost.toFixed(6) : cost.toFixed(2),
      salePrice: salePrice.trim() === '' ? '' : salePriceValue.toFixed(2),
    },
  }
}
