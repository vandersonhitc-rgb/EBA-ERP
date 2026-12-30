import { emptyCustomerState } from './customerModel'
import type { Customer, CustomerState } from './types'

const STORAGE_KEY = 'eba-erp:customers:v1'

export class CustomerStorageError extends Error {
  constructor(message: string) { super(message); this.name = 'CustomerStorageError' }
}

function isCustomer(value: unknown): value is Customer {
  if (typeof value !== 'object' || value === null) return false
  const item = value as Record<string, unknown>
  return typeof item.id === 'string' && typeof item.companyId === 'string' && typeof item.name === 'string' &&
    (item.type === 'individual' || item.type === 'business') && typeof item.document === 'string' &&
    ['phone', 'whatsapp', 'email', 'postalCode', 'address', 'number', 'neighborhood', 'city', 'state', 'notes'].every((field) => typeof item[field] === 'string') &&
    (item.status === 'active' || item.status === 'inactive') && typeof item.createdAt === 'string' && Number.isFinite(Date.parse(item.createdAt)) &&
    typeof item.updatedAt === 'string' && Number.isFinite(Date.parse(item.updatedAt))
}

export function validateCustomerState(value: unknown): value is CustomerState {
  if (typeof value !== 'object' || value === null) return false
  const state = value as Record<string, unknown>
  if (state.version !== 1 || !Array.isArray(state.customers) || !state.customers.every(isCustomer)) return false
  const customers = state.customers as Customer[]
  if (new Set(customers.map((customer) => customer.id)).size !== customers.length) return false
  const documentKeys = customers.filter((customer) => customer.document).map((customer) => `${customer.companyId}\u0000${customer.document}`)
  return new Set(documentKeys).size === documentKeys.length
}

export function loadCustomerState(): CustomerState {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    if (stored === null) return emptyCustomerState()
    const parsed: unknown = JSON.parse(stored)
    if (!validateCustomerState(parsed)) throw new CustomerStorageError('Os dados locais de clientes estão inconsistentes e foram preservados.')
    return parsed
  } catch (error) {
    if (error instanceof CustomerStorageError) throw error
    throw new CustomerStorageError('Não foi possível carregar os clientes deste navegador.')
  }
}

export function saveCustomerState(state: CustomerState) {
  if (!validateCustomerState(state)) throw new CustomerStorageError('O cadastro não foi salvo porque os dados de clientes não passaram na validação.')
  try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state)) }
  catch { throw new CustomerStorageError('Não foi possível salvar os clientes neste navegador.') }
}
