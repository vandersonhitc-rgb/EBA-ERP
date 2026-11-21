import { useNavigate } from 'react-router-dom'
import Button from '../../components/Button/Button'

function Dashboard() {
  const navigate = useNavigate()
  function handleNovaVenda() {
    navigate('/nova-venda')
  }

  return (
    <section className="page-shell" aria-labelledby="page-title">
      <div className="page-heading">
        <div>
          <p className="eyebrow">VISÃO GERAL</p>
          <h1 id="page-title">Dashboard</h1>
          <p className="page-description">Bem-vindo ao EBA ERP. Acesse o ponto de venda para iniciar um atendimento.</p>
        </div>
        <Button onClick={handleNovaVenda}>Nova venda</Button>
      </div>
      <div className="welcome-panel">
        <span className="welcome-kicker">EBA ERP</span>
        <h2>Gestão simples para o seu negócio.</h2>
        <p>Seu espaço de trabalho está pronto para continuar evoluindo.</p>
      </div>
    </section>
  )
}

export default Dashboard
