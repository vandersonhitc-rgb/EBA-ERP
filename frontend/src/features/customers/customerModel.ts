import type { Customer, CustomerDraft, CustomerState } from './types'

export const emptyCustomerState = (): CustomerState => ({ version: 1, customers: [] })

export function normalizeCustomerDocument(value: string) {
  return value.replace(/\D/g, '')
}

export function isValidCustomerDocument(value: string, type: Customer['type']) {
  const digits = normalizeCustomerDocument(value)
  if (!digits) return true
  const length = type === 'individual' ? 11 : 14
  if (digits.length !== length || /^(\d)\1+$/.test(digits)) return false
  const digitAt = (base: string, weights: number[]) => {
    const remainder = [...base].reduce((sum, digit, index) => sum + Number(digit) * weights[index], 0) % 11
    return remainder < 2 ? 0 : 11 - remainder
  }
  if (type === 'individual') {
    const first = digitAt(digits.slice(0, 9), [10, 9, 8, 7, 6, 5, 4, 3, 2])
    const second = digitAt(digits.slice(0, 9) + first, [11, 10, 9, 8, 7, 6, 5, 4, 3, 2])
    return first === Number(digits[9]) && second === Number(digits[10])
  }
  const first = digitAt(digits.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])
  const second = digitAt(digits.slice(0, 12) + first, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])
  return first === Number(digits[12]) && second === Number(digits[13])
}

export function validateCustomerDraft(
  draft: CustomerDraft,
  existing: Customer[],
  editingId?: string,
): { customer?: CustomerDraft; error?: string } {
  const name = draft.name.trim()
  if (!name) return { error: 'Informe o nome completo ou a razão social.' }
  if (draft.document && !isValidCustomerDocument(draft.document, draft.type)) {
    return { error: draft.type === 'individual' ? 'O CPF informado é inválido.' : 'O CNPJ informado é inválido.' }
  }
  const document = normalizeCustomerDocument(draft.document)
  if (document && existing.some((customer) => customer.id !== editingId && customer.companyId === draft.companyId && customer.document === document)) {
    return { error: 'Já existe um cliente com este CPF/CNPJ no contexto atual.' }
  }
  if (draft.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim())) return { error: 'Informe um e-mail válido.' }
  if (draft.state.trim() && !/^[a-z]{2}$/i.test(draft.state.trim())) return { error: 'Informe a sigla do estado com duas letras.' }
  return { customer: { ...draft, name, document, email: draft.email.trim(), state: draft.state.trim().toUpperCase() } }
}

export function saveCustomer(state: CustomerState, customer: Customer): CustomerState {
  const duplicate = customer.document && state.customers.some((item) => item.id !== customer.id && item.companyId === customer.companyId && item.document === customer.document)
  if (duplicate) throw new Error('Já existe um cliente com este CPF/CNPJ no contexto atual.')
  const exists = state.customers.some((item) => item.id === customer.id)
  return { ...state, customers: exists
    ? state.customers.map((item) => item.id === customer.id ? customer : item)
    : [customer, ...state.customers] }
}

export function updateCustomerStatus(state: CustomerState, customerId: string, status: Customer['status'], updatedAt: string): CustomerState {
  return { ...state, customers: state.customers.map((item) => item.id === customerId ? { ...item, status, updatedAt } : item) }
}

export function searchCustomers(customers: Customer[], query: string, companyId: string): Customer[] {
  const normalized = query.trim().toLocaleLowerCase('pt-BR')
  const digits = normalizeCustomerDocument(query)
  return customers.filter((customer) => customer.companyId === companyId && (!normalized ||
    customer.name.toLocaleLowerCase('pt-BR').includes(normalized) ||
    (digits.length > 0 && (customer.document.includes(digits) || normalizeCustomerDocument(customer.phone).includes(digits) || normalizeCustomerDocument(customer.whatsapp).includes(digits))) ||
    customer.phone.toLocaleLowerCase('pt-BR').includes(normalized) || customer.whatsapp.toLocaleLowerCase('pt-BR').includes(normalized)))
}

export function customerSnapshot(customer: Customer) {
  const { id, companyId, name, type, document, phone, whatsapp, email, postalCode, address, number, neighborhood, city, state } = customer
  return { id, companyId, name, type, document, phone, whatsapp, email, postalCode, address, number, neighborhood, city, state }
}
