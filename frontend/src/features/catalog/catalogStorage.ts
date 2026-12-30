import type { CatalogItem, PurchasePackage, SalePresentation } from './types'

// Temporary browser-only persistence for this first UI delivery.
// Replace this adapter with the Spring Boot API client when the backend exists.
const STORAGE_KEY = 'eba-erp:catalog-items:v1'

export class CatalogStorageError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'CatalogStorageError'
  }
}

function isLegacyCatalogItem(value: unknown): value is Omit<CatalogItem, 'purchasePackage' | 'presentations'> & Record<string, unknown> {
  if (typeof value !== 'object' || value === null) return false
  const item = value as Record<string, unknown>

  return (
    typeof item.id === 'string' &&
    typeof item.name === 'string' &&
    typeof item.code === 'string' &&
    typeof item.category === 'string' &&
    typeof item.unit === 'string' &&
    (item.type === 'product' || item.type === 'service') &&
    typeof item.cost === 'string' &&
    (item.pricingMode === 'manual' || item.pricingMode === 'margin') &&
    typeof item.marginPercent === 'string' &&
    typeof item.salePrice === 'string' &&
    typeof item.updatedAt === 'string'
  )
}

function isPurchasePackage(value: unknown): value is PurchasePackage {
  if (typeof value !== 'object' || value === null) return false
  const purchasePackage = value as Record<string, unknown>
  return (
    typeof purchasePackage.purchaseUnit === 'string' &&
    typeof purchasePackage.contentQuantity === 'string' &&
    typeof purchasePackage.packageCost === 'string'
  )
}

function isSalePresentation(value: unknown): value is SalePresentation {
  if (typeof value !== 'object' || value === null) return false
  const presentation = value as Record<string, unknown>
  return (
    typeof presentation.id === 'string' &&
    typeof presentation.description === 'string' &&
    typeof presentation.controlQuantity === 'string' &&
    typeof presentation.salePrice === 'string'
  )
}

export function migrateCatalogItem(value: unknown): CatalogItem {
  if (!isLegacyCatalogItem(value)) {
    throw new CatalogStorageError('Um cadastro local tem formato inválido. Os dados originais foram preservados.')
  }

  const purchasePackage = value.purchasePackage ?? null
  const presentations = value.presentations ?? []
  if (
    (purchasePackage !== null && !isPurchasePackage(purchasePackage)) ||
    !Array.isArray(presentations) ||
    !presentations.every(isSalePresentation)
  ) {
    throw new CatalogStorageError('Os novos dados de embalagem/apresentação estão inválidos. Os dados originais foram preservados.')
  }

  const isAçaíPresentationTest =
    typeof value.name === 'string' &&
    value.name.trim().toLocaleLowerCase('pt-BR') === 'açaí tradicional'.toLocaleLowerCase('pt-BR')

  const normalizedPresentations = presentations.map((presentation) =>
    isAçaíPresentationTest &&
    presentation.description === 'Copo de 250' &&
    Number(presentation.controlQuantity) === 0.25
      ? { ...presentation, description: 'Copo de 250 ml' }
      : presentation,
  )

  return { ...value, purchasePackage, presentations: normalizedPresentations } as CatalogItem
}

export function loadCatalogItems(): CatalogItem[] {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    if (stored === null) return []

    const parsed: unknown = JSON.parse(stored)
    if (!Array.isArray(parsed)) {
      throw new CatalogStorageError(
        'Os dados locais do catálogo estão em um formato inválido. Eles foram preservados para análise.',
      )
    }

    const items = parsed.map(migrateCatalogItem)
    const hasPresentationLabelCorrection = parsed.some((value) => {
      if (typeof value !== 'object' || value === null) return false
      const item = value as Record<string, unknown>
      return (
        typeof item.name === 'string' &&
        item.name.trim().toLocaleLowerCase('pt-BR') === 'açaí tradicional'.toLocaleLowerCase('pt-BR') &&
        Array.isArray(item.presentations) &&
        item.presentations.some((presentation) =>
          typeof presentation === 'object' && presentation !== null &&
          (presentation as Record<string, unknown>).description === 'Copo de 250' &&
          Number((presentation as Record<string, unknown>).controlQuantity) === 0.25,
        )
      )
    })
    if (hasPresentationLabelCorrection) {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
      } catch {
        // The corrected view remains usable if local storage is temporarily read-only.
      }
    }
    return items
  } catch (error) {
    if (error instanceof CatalogStorageError) throw error
    throw new CatalogStorageError(
      'Não foi possível ler os dados locais deste navegador. Verifique as permissões de armazenamento.',
    )
  }
}

export function saveCatalogItems(items: CatalogItem[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
  } catch {
    throw new CatalogStorageError(
      'Não foi possível salvar no armazenamento local. Verifique o espaço disponível e as permissões do navegador.',
    )
  }
}
