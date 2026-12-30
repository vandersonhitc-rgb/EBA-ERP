import { Navigate, Route, Routes } from 'react-router-dom'
import Dashboard from './pages/Dashboard/Dashboard'
import NovaVenda from './pages/NovaVenda/NovaVenda'
import MainLayout from './layouts/MainLayout/MainLayout'
import ProdutosServicos from './pages/ProdutosServicos/ProdutosServicos'
import Estoque from './pages/Estoque/Estoque'
import Compras from './pages/Compras/Compras'
import Fornecedores from './pages/Fornecedores/Fornecedores'
import Clientes from './pages/Clientes/Clientes'
import ContasAPagar from './pages/ContasAPagar/ContasAPagar'
import ContasAReceber from './pages/ContasAReceber/ContasAReceber'

function App() {
  return (
    <MainLayout>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/nova-venda" element={<NovaVenda />} />
        <Route path="/produtos-servicos" element={<ProdutosServicos />} />
        <Route path="/estoque" element={<Estoque />} />
        <Route path="/compras" element={<Compras />} />
        <Route path="/fornecedores" element={<Fornecedores />} />
        <Route path="/clientes" element={<Clientes />} />
        <Route path="/contas-a-pagar" element={<ContasAPagar />} />
        <Route path="/contas-a-receber" element={<ContasAReceber />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </MainLayout>
  )
}

export default App
