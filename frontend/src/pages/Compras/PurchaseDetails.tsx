import { useState } from 'react'
import { purchaseBalance, purchasePaidAmount, purchasePaymentStatus, purchaseReceiptStatus, receivedPurchaseQuantity } from '../../features/purchases/purchaseModel'
import type { Purchase, PurchaseReceiptDraft, Supplier } from '../../features/purchases/types'
import ReceivePurchaseForm from './ReceivePurchaseForm'
import RecordPaymentForm from './RecordPaymentForm'

function money(value: string | number) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value) || 0)
}

function quantity(value: number | string) {
  return new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 6 }).format(Number(value) || 0)
}

function dateTime(value: string) {
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value))
}

export default function PurchaseDetails({ purchase, supplier, onReceive, onResume, onSavePayment, onClose }: {
  purchase: Purchase
  supplier: Supplier | undefined
  onReceive: (draft: PurchaseReceiptDraft) => string | null
  onResume: (receiptId: string) => void
  onSavePayment: (input: { installmentId: string; paidAt: string; amount: string; note: string; id: string }) => string | null
  onClose: () => void
}) {
  const [receiving, setReceiving] = useState(false)
  const [paying, setPaying] = useState(false)
  const pendingReceipt = purchase.receipts.find((receipt) => receipt.status === 'pending')
  const receiptStatus = purchaseReceiptStatus(purchase)
  const paymentStatus = purchasePaymentStatus(purchase)
  const remainingItems = purchase.items.some((item) => Number(item.orderedQuantity) - receivedPurchaseQuantity(purchase, item.id) > 0.000001)

  return <div className="catalog-modal-backdrop purchase-details-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section className="catalog-dialog-content business-dialog purchase-details-dialog" role="dialog" aria-modal="true" aria-labelledby="purchase-details-title">
      <header className="catalog-dialog-header"><div><p className="eyebrow">DETALHES DA COMPRA</p><h2 id="purchase-details-title">{purchase.number}</h2></div><button type="button" className="icon-button" aria-label="Fechar detalhes" onClick={onClose}>×</button></header>
      <div className="purchase-details-body">
        <div className="purchase-details-overview"><div><small>Fornecedor</small><strong>{purchase.supplierSnapshot.name}</strong><span>{purchase.supplierSnapshot.document || supplier?.document || 'Sem CPF/CNPJ'}</span></div><div><small>Data da compra</small><strong>{purchase.purchaseDate}</strong></div><div><small>Recebimento</small><span className={`business-status business-${receiptStatus}`}>{receiptStatus === 'received' ? 'Recebido' : receiptStatus === 'partial' ? 'Parcial' : 'Pendente'}</span></div><div><small>Pagamento</small><span className={`business-status purchase-pay-${paymentStatus}`}>{paymentStatus === 'paid' ? 'Pago' : paymentStatus === 'partial' ? 'Parcial' : paymentStatus === 'overdue' ? 'Vencido' : 'Pendente'}</span></div></div>

        <section className="purchase-detail-section"><h3>Itens da compra</h3><div className="purchase-detail-lines">{purchase.items.map((item) => {
          const received = receivedPurchaseQuantity(purchase, item.id)
          const pending = Math.max(0, Number(item.orderedQuantity) - received)
          return <article className="purchase-detail-line" key={item.id}><div className="purchase-detail-line-title"><strong>{item.product.name}</strong><small>{item.product.code || 'Sem código'} · {item.product.category}</small></div><div><small>Pedido</small><strong>{quantity(item.orderedQuantity)} {item.purchaseUnit}</strong></div><div><small>Recebido</small><strong>{quantity(received)} {item.purchaseUnit}</strong></div><div><small>Pendente</small><strong>{quantity(pending)} {item.purchaseUnit}</strong></div><div><small>Custo unitário</small><strong>{money(item.unitCost)} / {item.purchaseUnit}</strong></div><div><small>Total do item</small><strong>{money(item.lineTotal)}</strong></div></article>
        })}</div><div className="purchase-details-totals"><span>Subtotal: {money(purchase.subtotal)}</span><span>Desconto: −{money(purchase.discount)}</span><span>Acréscimos: {money(purchase.additionalCharges)}</span><span>Frete: {money(purchase.freight)}</span><strong>Total da compra: {money(purchase.total)}</strong></div>{purchase.notes && <p className="purchase-note">{purchase.notes}</p>}</section>

        <section className="purchase-detail-section"><div className="purchase-lines-heading"><div><h3>Histórico de recebimentos</h3><p>Somente recebimentos confirmados movimentam o estoque.</p></div>{pendingReceipt ? <button className="button" type="button" onClick={() => onResume(pendingReceipt.id)}>Retomar recebimento pendente</button> : remainingItems && <button className="button" type="button" onClick={() => setReceiving(true)}>Receber mercadorias</button>}</div>
          {purchase.receipts.length === 0 ? <p className="purchase-empty-note">Nenhuma mercadoria recebida. A compra não alterou o estoque.</p> : <div className="purchase-receipt-list">{purchase.receipts.map((receipt) => <article className="purchase-receipt-card" key={receipt.id}><header><strong>{receipt.status === 'confirmed' ? 'Recebimento confirmado' : 'Recebimento pendente de confirmação'}</strong><time>{dateTime(receipt.receivedAt)}</time></header><ul>{receipt.lines.map((line) => { const item = purchase.items.find((entry) => entry.id === line.purchaseItemId); return <li key={line.idempotencyKey}>{item?.product.name ?? 'Produto'}: {quantity(line.purchaseQuantity)} {item?.purchaseUnit}{item?.product.purchasePackage ? ` → ${quantity(Number(line.purchaseQuantity) * Number(item.product.purchasePackage.contentQuantity))} ${item.product.unit}` : ''}</li> })}</ul>{receipt.note && <p>{receipt.note}</p>}</article>)}</div>}
        </section>

        <section className="purchase-detail-section"><div className="purchase-lines-heading"><div><h3>Contas a pagar</h3><p>Registro preparatório para integração futura com o financeiro.</p></div>{purchaseBalance(purchase) > 0.005 && <button className="button button-secondary" type="button" onClick={() => setPaying(true)}>Registrar pagamento</button>}</div><div className="purchase-payment-summary"><div><small>Condição</small><strong>{purchase.paymentMode === 'cash' ? 'À vista' : purchase.paymentMode === 'credit' ? 'A prazo' : 'Parcelado'}</strong></div><div><small>Total pago</small><strong>{money(purchasePaidAmount(purchase))}</strong></div><div><small>Saldo pendente</small><strong>{money(purchaseBalance(purchase))}</strong></div></div><div className="purchase-installment-details">{purchase.installments.map((installment) => { const installmentPaid = installment.payments.reduce((sum, payment) => sum + Number(payment.amount), 0); const outstanding = Math.max(0, Number(installment.amount) - installmentPaid); return <article key={installment.id}><div><strong>{purchase.installments.length > 1 ? `Parcela ${installment.number}` : 'Vencimento'}</strong><small>Vence em {installment.dueDate}</small></div><strong>{money(installment.amount)}</strong><span>Pago: {money(installmentPaid)} · Saldo: {money(outstanding)}</span>{installment.payments.map((payment) => <small key={payment.id}>Pagamento {dateTime(payment.paidAt)} · {money(payment.amount)}{payment.note ? ` · ${payment.note}` : ''}</small>)}</article> })}</div></section>
      </div>
      <footer className="catalog-dialog-actions purchase-details-footer"><button type="button" className="button button-secondary" onClick={onClose}>Fechar</button></footer>
    </section>
    {receiving && <ReceivePurchaseForm purchase={purchase} onSubmit={onReceive} onClose={() => setReceiving(false)} />}
    {paying && <RecordPaymentForm purchase={purchase} onSave={onSavePayment} onClose={() => setPaying(false)} />}
  </div>
}
