export type CustomerType = 'individual' | 'business'
export type CustomerStatus = 'active' | 'inactive'

export type Customer = {
  id: string
  companyId: string
  name: string
  type: CustomerType
  document: string
  phone: string
  whatsapp: string
  email: string
  postalCode: string
  address: string
  number: string
  neighborhood: string
  city: string
  state: string
  notes: string
  status: CustomerStatus
  createdAt: string
  updatedAt: string
}

export type CustomerSnapshot = Pick<Customer,
  'id' | 'companyId' | 'name' | 'type' | 'document' | 'phone' | 'whatsapp' | 'email' |
  'postalCode' | 'address' | 'number' | 'neighborhood' | 'city' | 'state'
>

export type CustomerDraft = Omit<Customer, 'id' | 'createdAt' | 'updatedAt' | 'status'>
export type CustomerState = { version: 1; customers: Customer[] }
