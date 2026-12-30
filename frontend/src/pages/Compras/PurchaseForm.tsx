import { useState, type FormEvent } from 'react'
import type { CatalogItem } from '../../features/catalog/types'
import { installmentAmounts, purchaseTotals } from '../../features/purchases/purchaseModel'
import type { PurchaseDraft, PurchaseInstallmentDraft, PurchasePaymentMode, Supplier } from '../../features/purchases/types'

function localToday() {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function money(value: number) {
  return Number.isFinite(value) ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value) : '—'
}

type LineDraft = { key: string; productId: string; quantity: string; unitCost: string }
const newLine = (): LineDraft => ({ key: crypto.randomUUID(), productId: '', quantity: '', unitCost: '' })
const scheduleDraft = (dueDate = '', paidAt = ''): PurchaseInstallmentDraft => ({ dueDate, paidAmount: '0', paidAt })

export default function PurchaseForm({ suppliers, products, onSave, onClose }: {
  suppliers: Supplier[]
  products: CatalogItem[]
  onSave: (draft: PurchaseDraft) => string | null
  onClose: () => void
}) {
  const [supplierId, setSupplierId] = useState('')
  const [purchaseDate, setPurchaseDate] = useState(localToday)
  const [lines, setLines] = useState<LineDraft[]>([newLine()])
  const [discount, setDiscount] = useState('0')
  const [additionalCharges, setAdditionalCharges] = useState('0')
  const [freight, setFreight] = useState('0')
  const [paymentMode, setPaymentMode] = useState<PurchasePaymentMode>('cash')
  const [installmentCount, setInstallmentCount] = useState(2)
  const [schedules, setSchedules] = useState<PurchaseInstallmentDraft[]>([scheduleDraft(localToday(), localToday())])
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')

  const count = paymentMode === 'installments' ? installmentCount : 1
  const computedLines = lines.map((line) => ({ ...line, product: products.find((product) => product.id === line.productId) }))
  const itemTotals = computedLines.map((line) => ({ quantity: line.quantity || '0', unitCost: line.unitCost || '0' }))
  const { subtotal } = purchaseTotals(itemTotals, '0', '0', '0')
  const numberDiscount = Number(discount) || 0
  const numberCharges = Number(additionalCharges) || 0
  const numberFreight = Number(freight) || 0
  const total = Math.round((subtotal - numberDiscount + numberCharges + numberFreight + Number.EPSILON) * 100) / 100
  const amountList = Number.isFinite(total) && total > 0 ? installmentAmounts(total, count) : Array(count).fill(0) as number[]

  function updateLine(key: string, field: 'productId' | 'quantity' | 'unitCost', value: string) {
    setLines((current) => current.map((line) => line.key === key ? { ...line, [field]: value } : line))
    setError('')
  }

  function changeMode(mode: PurchasePaymentMode) {
    setPaymentMode(mode)
    if (mode === 'cash') setSchedules([scheduleDraft(purchaseDate, purchaseDate)])
    else if (mode === 'credit') setSchedules((current) => [current[0] ? { ...current[0], dueDate: '' } : scheduleDraft('', purchaseDate)])
    else {
      setInstallmentCount(2)
      setSchedules([scheduleDraft('', purchaseDate), scheduleDraft('', purchaseDate)])
    }
  }

  function changeInstallmentCount(value: number) {
    const safeCount = Math.max(2, Math.min(60, value || 2))
    setInstallmentCount(safeCount)
    setSchedules((current) => Array.from({ length: safeCount }, (_, index) => current[index] ?? scheduleDraft('', purchaseDate)))
  }

  function updateSchedule(index: number, field: keyof PurchaseInstallmentDraft, value: string) {
    setSchedules((current) => current.map((schedule, currentIndex) => currentIndex === index ? { ...schedule, [field]: value } : schedule))
    setError('')
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const draft: PurchaseDraft = {
      supplierId,
      purchaseDate,
      items: computedLines.map(({ productId, quantity, unitCost }) => ({ productId, quantity, unitCost })),
      discount,
      additionalCharges,
      freight,
      paymentMode,
      installments: schedules.slice(0, count),
      notes,
    }
    const result = onSave(draft)
    if (result) setError(result)
    else onClose()
  }

  return <div className="catalog-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section className="catalog-dialog-content business-dialog purchase-dialog" role="dialog" aria-modal="true" aria-labelledby="purchase-form-title">
      <header className="catalog-dialog-header"><div><p className="eyebrow">COMPRAS</p><h2 id="purchase-form-title">Registrar compra</h2></div><button type="button" className="icon-button" aria-label="Fechar compra" onClick={onClose}>×</button></header>
      <form className="catalog-form" onSubmit={submit}>
        <div className="business-form-grid">
          <label className="form-field"><span>Fornecedor <b>*</b></span><select required value={supplierId} onChange={(event) => setSupplierId(event.target.value)}><option value="">Selecione um fornecedor</option>{suppliers.map((supplier) => <option value={supplier.id} key={supplier.id}>{supplier.name}</option>)}</select></label>
          <label className="form-field"><span>Data da compra <b>*</b></span><input required type="date" value={purchaseDate} onChange={(event) => { const value = event.target.value; setPurchaseDate(value); if (paymentMode === 'cash') setSchedules([scheduleDraft(value, value)]) }} /></label>

          <div className="purchase-lines business-wide">
            <div className="purchase-lines-heading"><div><h3>Produtos</h3><p>Somente produtos do catálogo; serviços não entram como mercadorias.</p></div><button className="button button-secondary" type="button" onClick={() => setLines((current) => [...current, newLine()])}>+ Adicionar produto</button></div>
            {computedLines.map((line, index) => <fieldset className="purchase-line-card" key={line.key}><legend>Item {index + 1}</legend>
              <label className="form-field purchase-product-select"><span>Produto <b>*</b></span><select required value={line.productId} onChange={(event) => updateLine(line.key, 'productId', event.target.value)}><option value="">Selecione um produto</option>{products.map((product) => <option key={product.id} value={product.id}>{product.name}{product.code ? ` · ${product.code}` : ''}</option>)}</select></label>
              <label className="form-field"><span>Quantidade comprada ({line.product?.purchasePackage?.purchaseUnit ?? line.product?.unit ?? 'unidade'}) <b>*</b></span><input required type="number" min="0.000001" step="any" inputMode="decimal" value={line.quantity} onChange={(event) => updateLine(line.key, 'quantity', event.target.value)} /></label>
              <label className="form-field"><span>Custo por {line.product?.purchasePackage?.purchaseUnit ?? line.product?.unit ?? 'unidade'} (R$) <b>*</b></span><input required type="number" min="0.01" step="0.01" inputMode="decimal" value={line.unitCost} onChange={(event) => updateLine(line.key, 'unitCost', event.target.value)} /></label>
              <div className="purchase-line-total"><span>Total do item</span><strong>{money((Number(line.quantity) || 0) * (Number(line.unitCost) || 0))}</strong></div>
              {line.product?.purchasePackage && <p className="purchase-line-hint">A entrada será recebida em {line.product.unit}; 1 {line.product.purchasePackage.purchaseUnit} contém {line.product.purchasePackage.contentQuantity} {line.product.unit} conforme o cadastro atual.</p>}
              {lines.length > 1 && <button type="button" className="text-button text-button-danger purchase-remove-line" onClick={() => setLines((current) => current.filter((item) => item.key !== line.key))}>Remover item</button>}
            </fieldset>)}
          </div>

          <label className="form-field"><span>Desconto (R$)</span><input type="number" min="0" step="0.01" inputMode="decimal" value={discount} onChange={(event) => setDiscount(event.target.value)} /></label>
          <label className="form-field"><span>Acréscimos (R$)</span><input type="number" min="0" step="0.01" inputMode="decimal" value={additionalCharges} onChange={(event) => setAdditionalCharges(event.target.value)} /></label>
          <label className="form-field"><span>Frete (R$)</span><input type="number" min="0" step="0.01" inputMode="decimal" value={freight} onChange={(event) => setFreight(event.target.value)} /></label>
          <div className="purchase-total-preview"><span>Subtotal {money(subtotal)} · Desconto −{money(numberDiscount)} · Acréscimos {money(numberCharges)} · Frete {money(numberFreight)}</span><strong>Total da compra: {money(total)}</strong></div>

          <section className="purchase-payment-section business-wide" aria-labelledby="purchase-payment-title">
            <div className="purchase-lines-heading"><div><h3 id="purchase-payment-title">Condições de pagamento</h3><p>Valores e vencimentos são salvos como contas a pagar, sem gerar lançamentos financeiros.</p></div></div>
            <div className="business-form-grid">
              <label className="form-field"><span>Condição <b>*</b></span><select value={paymentMode} onChange={(event) => changeMode(event.target.value as PurchasePaymentMode)}><option value="cash">À vista</option><option value="credit">A prazo</option><option value="installments">Parcelado</option></select></label>
              {paymentMode === 'installments' && <label className="form-field"><span>Número de parcelas <b>*</b></span><input required type="number" min="2" max="60" step="1" value={installmentCount} onChange={(event) => changeInstallmentCount(Number(event.target.value))} /></label>}
              <div className="purchase-installments business-wide">{Array.from({ length: count }, (_, index) => <fieldset className="purchase-installment-card" key={index}><legend>{paymentMode === 'installments' ? `Parcela ${index + 1} de ${count}` : paymentMode === 'cash' ? 'Pagamento à vista' : 'Vencimento a prazo'}</legend><div className="purchase-installment-grid"><label className="form-field"><span>Valor da parcela</span><input readOnly value={money(amountList[index] ?? 0)} /></label><label className="form-field"><span>Vencimento <b>*</b></span><input required type="date" value={schedules[index]?.dueDate ?? ''} onChange={(event) => updateSchedule(index, 'dueDate', event.target.value)} /></label><label className="form-field"><span>Valor pago inicialmente (R$)</span><input type="number" min="0" max={amountList[index] ?? 0} step="0.01" inputMode="decimal" value={schedules[index]?.paidAmount ?? '0'} onChange={(event) => updateSchedule(index, 'paidAmount', event.target.value)} /></label>{Number(schedules[index]?.paidAmount ?? 0) > 0 && <label className="form-field"><span>Data do pagamento</span><input type="date" value={schedules[index]?.paidAt || purchaseDate} onChange={(event) => updateSchedule(index, 'paidAt', event.target.value)} /></label>}</div></fieldset>)}</div>
            </div>
          </section>
          <label className="form-field business-wide"><span>Observações</span><textarea rows={3} maxLength={1000} value={notes} onChange={(event) => setNotes(event.target.value)} /></label>
        </div>
        {error && <p className="catalog-form-error" role="alert">{error}</p>}
        <footer className="catalog-dialog-actions"><button type="button" className="button button-secondary" onClick={onClose}>Cancelar</button><button type="submit" className="button">Salvar compra</button></footer>
      </form>
    </section>
  </div>
}
