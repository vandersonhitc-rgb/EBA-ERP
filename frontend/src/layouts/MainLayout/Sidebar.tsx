import { Link, NavLink } from 'react-router-dom'

function Sidebar() {
  return (
    <aside className="sidebar">
      <Link className="brand" to="/" aria-label="EBA ERP, Dashboard">
        <span className="brand-mark" aria-hidden="true">E</span>
        <span><strong>EBA ERP</strong><small>by EBA Print &amp; Tech</small></span>
      </Link>

      <nav aria-label="Navegação principal">
        <ul>
          <li>
            <NavLink to="/" end>Dashboard</NavLink>
          </li>
          <li>
            <NavLink to="/nova-venda">PDV / Vendas</NavLink>
          </li>
          <li>
            <NavLink to="/produtos-servicos">Produtos e Serviços</NavLink>
          </li>
          <li>
            <NavLink to="/estoque">Estoque</NavLink>
          </li>
          <li>
            <NavLink to="/compras">Compras</NavLink>
          </li>
          <li>
            <NavLink to="/fornecedores">Fornecedores</NavLink>
          </li>
          <li>
            <NavLink to="/clientes">Clientes</NavLink>
          </li>
          <li>
            <NavLink to="/contas-a-pagar">Contas a Pagar</NavLink>
          </li>
          <li>
            <NavLink to="/contas-a-receber">Contas a Receber</NavLink>
          </li>
        </ul>
      </nav>
    </aside>
  )
}

export default Sidebar
