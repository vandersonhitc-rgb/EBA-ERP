import { Link } from 'react-router-dom'

function NovaVenda() {
  return (
    <section className="page-shell" aria-labelledby="page-title">
      <div className="page-heading">
        <div>
          <p className="eyebrow">PDV / VENDAS</p>
          <h1 id="page-title">Nova venda</h1>
          <p className="page-description">Inicie uma venda para registrar os itens e concluir o atendimento.</p>
        </div>
        <Link className="button button-secondary" to="/">Voltar ao dashboard</Link>
      </div>
      <div className="empty-state">
        <span className="empty-state-icon" aria-hidden="true">＋</span>
        <h2>Venda não iniciada</h2>
        <p>O fluxo de inclusão de produtos estará disponível nesta etapa do sistema.</p>
      </div>
    </section>
  )
}

export default NovaVenda
